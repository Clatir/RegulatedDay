// @vitest-environment jsdom
// D954, D962 (T5240–T5243): the keyboard's height in `--kb-inset` on <html> – from the native plugin's events when the app has the plugin, else from the
// page's visual viewport (a web part on an old shell, D833; the browser). The sheets that rest on it are checked by `tests/e2e-mobile/belka-klawiatura.spec.ts`.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyInset, KB_ATTR, KB_INSET_VAR, KB_MIN_PX, pageScale, useKeyboardInset, viewportInset, viewportSource, type KeyboardSource } from '@renderer/lib/useKeyboardInset'

const root = document.documentElement
const inset = () => root.style.getPropertyValue(KB_INSET_VAR)

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

describe('viewportInset', () => {
  it('wysokość klawiatury = reszta układu pod widoczną częścią; mała zmiana albo powiększenie palcami – nic', () => {
    expect(viewportInset({ height: 508, offsetTop: 0, scale: 1 }, 844)).toBe(336)
    // The page scrolled by the system: the keyboard's top is where the visible part ends.
    expect(viewportInset({ height: 400, offsetTop: 108, scale: 1 }, 844)).toBe(336)
    expect(viewportInset({ height: 844 - (KB_MIN_PX - 1), offsetTop: 0, scale: 1 }, 844)).toBe(0)
    expect(viewportInset({ height: 508, offsetTop: 0, scale: 2 }, 844)).toBe(0)
  })
})

/** „Rozmiar tekstu” 130 % (`textSize.ts`): układ 300 px CSS na ekranie 390 pt – `initial-scale` 1,3 przez `viewport`. */
function withPageScale(layoutWidth: number, screenWidth: number): void {
  Object.defineProperty(window, 'innerWidth', { value: layoutWidth, configurable: true })
  Object.defineProperty(window.screen, 'width', { value: screenWidth, configurable: true })
}
const restoreScale = () => {
  Reflect.deleteProperty(window, 'innerWidth')
  Reflect.deleteProperty(window.screen, 'width')
}

describe('skala strony (rozmiar tekstu 115 / 130 %, review r1 p. 1)', () => {
  afterEach(restoreScale)
  it('pageScale = szerokość ekranu ÷ szerokość układu; bez ekranu albo poza rozsądkiem – 1', () => {
    withPageScale(300, 390)
    expect(pageScale()).toBeCloseTo(1.3, 5)
    withPageScale(390, 390)
    expect(pageScale()).toBe(1)
    withPageScale(390, 0)
    expect(pageScale()).toBe(1)
    withPageScale(100, 390)
    expect(pageScale()).toBe(1)
  })
  it('zapas visualViewport: skala strony 1,3 to nie powiększenie palcami – klawiatura w px CSS; prawdziwe powiększenie nadal nic', () => {
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 1.3 }, 768, 1.3)).toBe(258)
    // The page says its scale relative to the layout (1) – the same.
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 1 }, 768, 1.3)).toBe(258)
    expect(viewportInset({ height: 510, offsetTop: 0, scale: 2.6 }, 768, 1.3)).toBe(0)
  })
})

describe('applyInset', () => {
  afterEach(() => applyInset(root, 0))
  it('wpisuje zmienną i znacznik, zdejmuje je przy 0; powtórzenie nie jest zmianą', () => {
    expect(applyInset(root, 336)).toBe(true)
    expect(inset()).toBe('336px')
    expect(root.hasAttribute(KB_ATTR)).toBe(true)
    expect(applyInset(root, 336)).toBe(false)
    expect(applyInset(root, 0)).toBe(true)
    expect(inset()).toBe('')
    expect(root.hasAttribute(KB_ATTR)).toBe(false)
  })
})

describe('useKeyboardInset', () => {
  let tree: Root | null = null
  let host: HTMLElement
  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
  })
  afterEach(() => {
    act(() => tree?.unmount())
    tree = null
    host.remove()
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'visualViewport')
  })
  const mount = (source?: KeyboardSource | null) => {
    const Probe = () => (useKeyboardInset(source), null)
    act(() => {
      tree = createRoot(host)
      tree.render(createElement(Probe))
    })
  }

  it('wtyczka: zdarzenia dają wysokość, zejście klawiatury ją zdejmuje, odmontowanie sprzątą', () => {
    let push: (px: number) => void = () => undefined
    const stop = vi.fn()
    mount({ subscribe: (cb) => ((push = cb), stop) })
    act(() => push(336))
    expect(inset()).toBe('336px')
    act(() => push(0))
    expect(inset()).toBe('')
    act(() => push(291))
    expect(inset()).toBe('291px')
    act(() => tree?.unmount())
    tree = null
    expect(stop).toHaveBeenCalled()
    expect(inset()).toBe('')
  })

  it('bez wtyczki: zapasowo visualViewport (zmiana wysokości = klawiatura)', () => {
    const vv = new EventTarget() as EventTarget & { height: number; offsetTop: number; scale: number }
    Object.assign(vv, { height: window.innerHeight, offsetTop: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    mount(null)
    expect(inset()).toBe('')
    vv.height = window.innerHeight - 336
    act(() => void vv.dispatchEvent(new Event('resize')))
    expect(inset()).toBe('336px')
    vv.height = window.innerHeight
    act(() => void vv.dispatchEvent(new Event('resize')))
    expect(inset()).toBe('')
  })

  it('pole z kursorem trafia w widok przewijania, w którym stoi, gdy arkusz zjedzie nad klawiaturę', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (cb(0), 1))
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    const scroll = vi.fn()
    input.scrollIntoView = scroll
    let push: (px: number) => void = () => undefined
    mount({ subscribe: (cb) => ((push = cb), () => undefined) })
    act(() => push(336))
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' })
    // The same height said again (the plugin's „Did” after „Will”) – no second scroll.
    act(() => push(336))
    expect(scroll).toHaveBeenCalledTimes(1)
    input.remove()
  })

  it('bez wtyczki przy rozmiarze tekstu 130 %: wysokość z visualViewport nie jest zerem', () => {
    withPageScale(300, 390)
    const vv = new EventTarget() as EventTarget & { height: number; offsetTop: number; scale: number }
    Object.assign(vv, { height: window.innerHeight - 258, offsetTop: 0, scale: 1.3 })
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    mount(null)
    expect(inset()).toBe('258px')
    restoreScale()
  })

  it('brak visualViewport i brak wtyczki – nic nie robi', () => {
    Object.defineProperty(window, 'visualViewport', { value: null, configurable: true })
    expect(viewportSource()).toBeNull()
    mount(null)
    expect(inset()).toBe('')
  })
})

describe('nativeKeyboard (wtyczka w aplikacji)', () => {
  afterEach(() => {
    vi.resetModules()
    vi.doUnmock('@capacitor/core')
    vi.doUnmock('@capacitor/keyboard')
  })
  async function load(native: boolean, available: boolean) {
    const handles: Array<{ event: string; cb: (e: { keyboardHeight: number }) => void; remove: ReturnType<typeof vi.fn> }> = []
    const setAccessoryBarVisible = vi.fn<(o: { isVisible: boolean }) => Promise<void>>(async () => undefined)
    vi.doMock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native, isPluginAvailable: () => available } }))
    vi.doMock('@capacitor/keyboard', () => ({
      Keyboard: {
        setAccessoryBarVisible,
        addListener: (event: string, cb: (e: { keyboardHeight: number }) => void) => {
          const remove = vi.fn(async () => undefined)
          handles.push({ event, cb, remove })
          return Promise.resolve({ remove })
        }
      }
    }))
    const { nativeKeyboard, startKeyboard } = await import('../../src/mobile/keyboard')
    return { source: nativeKeyboard(), handles, setAccessoryBarVisible, startKeyboard }
  }

  it('poza telefonem albo na powłoce bez wtyczki (D833) – brak źródła, hak czyta visualViewport', async () => {
    expect((await load(false, true)).source).toBeNull()
    expect((await load(true, false)).source).toBeNull()
  })

  it('z wtyczką przy rozmiarze tekstu 130 %: punkty iOS → px CSS przez rozmiar tekstu (336 pt = 258 px), bez zgadywania z ekranu', async () => {
    const { source, handles } = await load(true, true)
    const { useTextSize } = await import('../../src/mobile/textSize')
    const seen: number[] = []
    source!.subscribe((px) => seen.push(Math.round(px)))
    useTextSize.setState({ size: 1.3 })
    handles[0]!.cb({ keyboardHeight: 336 })
    useTextSize.setState({ size: 1 })
    handles[1]!.cb({ keyboardHeight: 336 })
    expect(seen).toEqual([258, 336])
  })

  it('z wtyczką: „Will/Did show” dają wysokość, „Will/Did hide” – 0; zdjęcie nasłuchu', async () => {
    const { source, handles, setAccessoryBarVisible } = await load(true, true)
    const seen: number[] = []
    const stop = source!.subscribe((px) => seen.push(px))
    // Not here – at the start (`startKeyboard`), before the shell: the fields of the connecting screen have the bar too.
    expect(setAccessoryBarVisible).not.toHaveBeenCalled()
    expect(handles.map((h) => h.event)).toEqual(['keyboardWillShow', 'keyboardDidShow', 'keyboardWillHide', 'keyboardDidHide'])
    handles[0]!.cb({ keyboardHeight: 336 })
    handles[1]!.cb({ keyboardHeight: 336 })
    handles[2]!.cb({ keyboardHeight: 0 })
    expect(seen).toEqual([336, 336, 0])
    stop()
    await Promise.resolve()
    await Promise.resolve()
    expect(handles.every((h) => h.remove.mock.calls.length === 1)).toBe(true)
  })

  it('pasek formularza systemu (◀ ▶ ✓) wraca przy starcie, nie przy montażu powłoki (review r1 p. 6); poza telefonem i bez wtyczki – nic', async () => {
    const a = await load(true, true)
    a.startKeyboard()
    expect(a.setAccessoryBarVisible).toHaveBeenCalledTimes(1)
    expect(a.setAccessoryBarVisible).toHaveBeenCalledWith({ isVisible: true })
    const b = await load(false, true)
    b.startKeyboard()
    expect(b.setAccessoryBarVisible).not.toHaveBeenCalled()
    const c = await load(true, false)
    c.startKeyboard()
    expect(c.setAccessoryBarVisible).not.toHaveBeenCalled()
  })

  it('odmowa wtyczki trafia do dziennika, nie jest połykana po cichu', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { startKeyboard, setAccessoryBarVisible } = await load(true, true)
    setAccessoryBarVisible.mockRejectedValueOnce(new Error('odmowa'))
    startKeyboard()
    await new Promise((r) => setTimeout(r, 0))
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('klawiatura'), expect.any(Error))
    warn.mockRestore()
  })
})
