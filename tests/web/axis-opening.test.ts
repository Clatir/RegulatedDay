// @vitest-environment jsdom
/**
 * The axis of „Dziś” put at its hour when the page opens (D563, P6; `useAxisOpening`): „teraz” a third of the way down, never past a card that asks
 * you something – also one that comes late; put for the day chosen, not again when only today turns over; followed while the content over it changes,
 * until a card brought into view (the ritual, the check-in) or your first action ends it; the card then followed in its stead (SNT6.3). Positions are given to the stubbed `getBoundingClientRect` by `data-top`.
 */
import { act, createElement, StrictMode, useRef } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { useAxisOpening, type PlacedDay, type ShowCard } from '@renderer/features/today/axisOpening'
import { useDensity } from '@renderer/store/density'

type Observer = { cb: () => void; disconnected: boolean }
const observers: Observer[] = []
class FakeObserver {
  rec: Observer
  constructor(cb: () => void) {
    this.rec = { cb, disconnected: false }
    observers.push(this.rec)
  }
  observe(): void {}
  disconnect(): void {
    this.rec.disconnected = true
  }
}

let writes: number[] = []
let top = 0
let root: Root | null = null
let host: HTMLElement | null = null
let stopRitual: ShowCard | null = null

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  writes = []
  top = 0
  observers.length = 0
  vi.stubGlobal('ResizeObserver', FakeObserver)
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', { get: () => top, set: (v: number) => void ((top = v), writes.push(v)), configurable: true })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { get: () => 600, configurable: true })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    // A child stands where the page's scroll leaves it.
    const at = (this as HTMLElement).dataset?.top
    const y = at == null ? 0 : Number(at) - top
    return { top: y, bottom: y, left: 0, right: 0, width: 0, height: 0, x: 0, y, toJSON: () => ({}) }
  })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  stopRitual = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { scrollTop?: number }).scrollTop
  delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight
})

function Harness({ chosen, placed, card }: { chosen: string | null; placed: PlacedDay; card: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  stopRitual = useAxisOpening(ref, chosen, placed)
  return createElement(
    'div',
    { ref, 'data-testid': 'box' },
    createElement(
      'div',
      null,
      card ? createElement('section', { 'data-prompt-card': 'true', 'data-top': 120 }) : null,
      createElement('div', { 'data-testid': 'timeline-axis', 'data-top': 200 }),
      createElement('div', { 'data-testid': 'marker-teraz', 'data-top': 1500 })
    )
  )
}

async function render(chosen: string | null, placed: PlacedDay, card = false): Promise<void> {
  if (!host) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  await act(async () => root!.render(createElement(Harness, { chosen, placed, card })))
}
const fresh = (): PlacedDay => ({ current: undefined })

describe('oś „Dziś” po otwarciu (D563, P6)', () => {
  it('„teraz” na 1/3 widocznej wysokości', async () => {
    await render(null, fresh())
    expect(writes).toEqual([1300])
  })

  it('nie wychodzi ponad górę karty-prośby', async () => {
    await render(null, fresh(), true)
    expect(writes).toEqual([120])
  })

  it('karta-prośba, która przyjdzie później (zmiana rozmiaru treści), przycina przewinięcie, póki nic nie zrobiłeś', async () => {
    const placed = fresh()
    await render(null, placed)
    expect(writes).toEqual([1300])
    await render(null, placed, true)
    // The same mounted view: the card is in the DOM now and the content changed its size.
    await act(async () => observers.at(-1)!.cb())
    expect(writes.at(-1)).toBe(120)
  })

  const remount = async (chosen: string | null, placed: PlacedDay): Promise<void> => {
    act(() => root!.unmount())
    host!.remove()
    host = null
    top = 0
    await render(chosen, placed)
  }

  it('widok zdjęty, zanim cokolwiek zrobiłeś (folder chwilowo niedostępny i powrót): oś ustawia się od nowa i znowu śledzi', async () => {
    const placed = fresh()
    await render(null, placed)
    expect(writes).toEqual([1300])
    await remount(null, placed)
    expect(writes).toEqual([1300, 1300])
    expect(observers.at(-1)!.disconnected).toBe(false)
  })

  it('widok zdjęty po Twoim działaniu (np. zmiana doby logicznej): bez nowego ustawienia osi, wraca ostatnie przewinięcie starego pudła', async () => {
    const placed = fresh()
    await render(null, placed)
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    top = 777
    await remount(null, placed)
    expect(writes.at(-1)).toBe(777)
    expect(writes).not.toContain(1300 + 1)
    // No second opening: only the restore was written after the first 1300.
    expect(writes).toEqual([1300, 777])
  })

  it('inny wybrany dzień – oś ustawia się od nowa', async () => {
    const placed = fresh()
    await render(null, placed)
    await render('2026-11-19', placed)
    expect(writes).toEqual([1300, 1300])
  })

  it('StrictMode (efekt dwa razy): oś ustawiona i śledzona', async () => {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const placed = fresh()
    await act(async () => root!.render(createElement(StrictMode, null, createElement(Harness, { chosen: null, placed, card: false }))))
    expect(writes).toEqual([1300, 1300])
    expect(observers.at(-1)!.disconnected).toBe(false)
  })

  it('przewinięcie z kodu (scrollIntoView po Ctrl K) kończy śledzenie', async () => {
    await render(null, fresh())
    top = 42
    host!.querySelector('[data-testid="box"]')!.dispatchEvent(new Event('scroll'))
    expect(observers.at(-1)!.disconnected).toBe(true)
  })

  it('koniec śledzenia (przewinięcie rytuału): zmiana rozmiaru nie cofa jego przewinięcia', async () => {
    await render(null, fresh())
    const n = writes.length
    stopRitual!()
    expect(observers.at(-1)!.disconnected).toBe(true)
    await act(async () => observers.at(-1)!.cb())
    expect(writes).toHaveLength(n)
  })

  it('karta przywołana (rytuał, check-in – SNT6.3): u góry widoku i trzymana tam, póki treść nad nią rośnie; Twoje działanie i odmontowanie kończą', async () => {
    // jsdom has no scrollIntoView: the card's top becomes the page's scroll (`block: 'start'`).
    const into = vi.fn(function (this: HTMLElement) {
      top = Number(this.dataset.top)
      writes.push(top)
    })
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: into, configurable: true, writable: true })
    try {
      await render(null, fresh(), true)
      const card = host!.querySelector<HTMLElement>('[data-prompt-card]')!
      stopRitual!(card)
      expect(into).toHaveBeenCalledWith({ block: 'start' })
      expect(top).toBe(120)
      // A view mounted anew from another screen: the morning plan over the card grows after the scroll – the card stays at the top.
      card.dataset.top = '470'
      await act(async () => observers.at(-1)!.cb())
      expect(top).toBe(470)
      expect(observers.at(-1)!.disconnected).toBe(false)
      // Your first action ends it: a later change of the content scrolls nothing.
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      expect(observers.at(-1)!.disconnected).toBe(true)
      card.dataset.top = '900'
      const n = writes.length
      await act(async () => observers.at(-1)!.cb())
      expect(writes).toHaveLength(n)
      // A card brought in again, then the view taken down: its following ends with it.
      stopRitual!(card)
      const following = observers.at(-1)!
      expect(following.disconnected).toBe(false)
      act(() => root!.unmount())
      root = null
      expect(following.disconnected).toBe(true)
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('karta przywołana na swojej części (sprawy rytuału, T6398): karta u góry, a gdy część się wczyta – ona', async () => {
    const into = vi.fn(function (this: HTMLElement) {
      top = Number(this.dataset.top)
    })
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: into, configurable: true, writable: true })
    try {
      await render(null, fresh(), true)
      const card = host!.querySelector<HTMLElement>('[data-prompt-card]')!
      stopRitual!(card, '[data-part]')
      expect(top).toBe(120)
      const part = document.createElement('div')
      part.dataset.part = ''
      part.dataset.top = '320'
      card.append(part)
      await act(async () => observers.at(-1)!.cb())
      expect(top).toBe(320)
      expect(observers.at(-1)!.disconnected).toBe(false)
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
    }
  })

  it('klik poza przewijanym pudłem (panel bloku, nagłówek, menu) kończy śledzenie', async () => {
    await render(null, fresh())
    const n = writes.length
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(observers.at(-1)!.disconnected).toBe(true)
    await act(async () => observers.at(-1)!.cb())
    expect(writes).toHaveLength(n)
  })

  // D898: the hour before the wake is counted in the hours of this window's axis – 66 px an hour, the phone's „Gęsta” 44.
  it('przyklejone pasy B+ nad osią (`--sticky-head` pudła): „teraz” na 1/3 części pod nimi, godzina przed pobudką tuż pod nimi (T5850)', async () => {
    const open = async (marker: 'teraz' | 'pobudka') => {
      const Box = () => {
        const ref = useRef<HTMLDivElement>(null)
        useAxisOpening(ref, null, { current: undefined })
        return createElement(
          'div',
          { ref, style: { '--sticky-head': '138px' } },
          createElement('div', null, createElement('div', { 'data-testid': 'timeline-axis', 'data-top': 200 }), createElement('div', { 'data-testid': `marker-${marker}`, 'data-top': marker === 'teraz' ? 1500 : 1000 }))
        )
      }
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      writes = []
      top = 0
      await act(async () => root!.render(createElement(Box)))
      act(() => root!.unmount())
      host.remove()
      root = host = null
    }
    await open('teraz')
    // 1500 − 138 − (600 − 138) / 3 – „teraz” 154 px pod pasami.
    expect(writes).toEqual([1500 - 138 - 154])
    await open('pobudka')
    expect(writes).toEqual([1000 - 66 - 138])
  })

  it('pobudka bez „teraz”: godzina przed nią w skali okna – 66 px na komputerze i w „Zwykłej”, 44 px na telefonie „Gęsta”', async () => {
    const wake = (density: 'dense' | 'normal', compact: boolean) => {
      useDensity.setState({ density })
      const Wake = () => {
        const ref = useRef<HTMLDivElement>(null)
        useAxisOpening(ref, null, { current: undefined })
        return createElement('div', { ref }, createElement('div', null, createElement('div', { 'data-testid': 'timeline-axis', 'data-top': 200 }), createElement('div', { 'data-testid': 'marker-pobudka', 'data-top': 1000 })))
      }
      host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      writes = []
      top = 0
      return act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Wake))))
    }
    const done = () => {
      act(() => root!.unmount())
      host!.remove()
    }
    await wake('normal', true)
    expect(writes).toEqual([1000 - 66])
    done()
    await wake('dense', true)
    expect(writes).toEqual([1000 - 44])
    done()
    await wake('dense', false)
    expect(writes).toEqual([1000 - 66])
    done()
    root = host = null
    useDensity.setState({ density: 'normal' })
  })
})
