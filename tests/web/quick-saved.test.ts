// @vitest-environment jsdom
/**
 * D985 (UX-PC-14): the window „Do Skrzynki” of a computer says the words of the field under it while nothing else is said there –
 * „!jutro – termin · @pt – dzień · 30m – czas” – and after Enter „✓ W Skrzynce” for the half second before it hides (the main process
 * hides it, `QuickWindow.closeSoon`). The phone's sheet stays as it was (D847: it closes at once, `onSaved`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuickAddResult, RdApi } from '@shared/api'
import { QuickApp } from '@renderer/widget/QuickApp'
import { CompactContext } from '@renderer/components/compact'
import { QUICK_SAVED_MS, QUICK_SAVED_SPARE_MS } from '@shared/quickName'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
let shown: (() => void) | null = null
let answer: QuickAddResult

beforeEach(() => {
  answer = { ok: true, error: null, id: 'x', title: 'Kupić chleb' }
  const api: Partial<RdApi> = {
    quickAdd: vi.fn(() => Promise.resolve(answer)),
    quickClose: vi.fn(),
    quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }),
    quickCategories: () => Promise.resolve([]),
    onQuickShown: (fn: () => void) => {
      shown = fn
      return () => void (shown = null)
    }
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  shown = null
  delete (window as unknown as { rd?: unknown }).rd
})

async function render(compact = false, onSaved?: (t: string) => void): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const app = createElement(QuickApp, onSaved ? { onSaved } : {})
  await act(async () => root!.render(compact ? createElement(CompactContext.Provider, { value: true }, app) : app))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
async function type(text: string): Promise<void> {
  const input = q('quick-title') as HTMLInputElement
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  await act(async () => {
    set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const enter = () => act(async () => void q('quick-title')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))

describe('D985: okno „Do Skrzynki” komputera', () => {
  it('pusta linia pod polem mówi słowa: „!jutro – termin · @pt – dzień · 30m – czas” (szara)', async () => {
    await render()
    const hint = q('quick-hint')!
    expect(hint.textContent).toBe('!jutro – termin · @pt – dzień · 30m – czas')
    expect(hint.className).toContain('text-muted')
  })

  it('po Enter „✓ W Skrzynce” w miejscu linii pod polem; pole puste; następne otwarcie okna – znowu podpowiedź', async () => {
    await render()
    await type('Kupić chleb')
    await enter()
    expect(window.rd.quickAdd).toHaveBeenCalledWith('Kupić chleb')
    expect(q('quick-saved')!.textContent).toBe('✓ W Skrzynce')
    expect(q('quick-hint')).toBeNull()
    expect((q('quick-title') as HTMLInputElement).value).toBe('')
    await act(async () => shown?.())
    expect(q('quick-saved')).toBeNull()
    expect(q('quick-hint')).not.toBeNull()
  })

  it('pół sekundy „✓ W Skrzynce” jest tylko do oglądania: pole puste i tylko do odczytu – pisanie, Enter i wklejenie nic nie zapisują (klawisze dla programu pod spodem)', async () => {
    await render()
    await type('Kupić chleb')
    await enter()
    const input = q('quick-title') as HTMLInputElement
    expect(input.readOnly).toBe(true)
    // „ok” + Enter meant for the program below: no second task.
    await type('ok')
    await enter()
    expect(window.rd.quickAdd).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('')
    expect(q('quick-saved')!.textContent).toBe('✓ W Skrzynce')
    // A pasted list is not asked about either.
    const paste = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'Jeden\nDwa\nTrzy' } })
    await act(async () => void input.dispatchEvent(paste))
    expect(q('quick-paste')).toBeNull()
    expect(input.value).toBe('')
    // Shown again (your shortcut): the field takes the keys.
    await act(async () => shown?.())
    expect(input.readOnly).toBe(false)
    await type('Mleko')
    await enter()
    expect(window.rd.quickAdd).toHaveBeenLastCalledWith('Mleko')
  })

  it('okienko schowane (utrata fokusu) – „✓” i tylko do odczytu znikają od razu: pierwsze litery po skrócie nie przepadają', async () => {
    await render()
    await type('Kupić chleb')
    await enter()
    const input = q('quick-title') as HTMLInputElement
    expect(input.readOnly).toBe(true)
    await act(async () => void window.dispatchEvent(new Event('blur')))
    // Before `onQuickShown` of the next opening comes: the field takes the keys already.
    expect(input.readOnly).toBe(false)
    expect(q('quick-saved')).toBeNull()
    await type('Mleko')
    expect(input.value).toBe('Mleko')
  })

  it('licznik to tylko zapas: schowanie spóźnione (proces główny zajęty) – pole dalej tylko do odczytu i „✓” stoi; po pół sekundy i zapasie znikają same, także bez `blur`', async () => {
    await render()
    await type('Kupić chleb')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await enter()
      const input = q('quick-title') as HTMLInputElement
      expect(QUICK_SAVED_MS + QUICK_SAVED_SPARE_MS).toBe(1500)
      // The half second over, the window not hidden yet: still only to be seen – „ok” + Enter for the program below save nothing.
      await act(async () => void vi.advanceTimersByTime(QUICK_SAVED_MS))
      expect(input.readOnly).toBe(true)
      expect(q('quick-saved')!.textContent).toBe('✓ W Skrzynce')
      await type('ok')
      await enter()
      expect(window.rd.quickAdd).toHaveBeenCalledTimes(1)
      await act(async () => void vi.advanceTimersByTime(400))
      expect(input.readOnly).toBe(true)
      expect(q('quick-saved')!.textContent).toBe('✓ W Skrzynce')
      // Hidden with no `blur` (the E2E's emulated focus): gone after the spare.
      await act(async () => void vi.advanceTimersByTime(QUICK_SAVED_MS + QUICK_SAVED_SPARE_MS - 900 - 1))
      expect(input.readOnly).toBe(true)
      await act(async () => void vi.advanceTimersByTime(1))
      expect(input.readOnly).toBe(false)
      expect(q('quick-saved')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('okienko schowane (Esc, klik obok), zanim zapis odpowiedział – „✓” nie staje w schowanym oknie: następne otwarcie bez niego i nie tylko do odczytu', async () => {
    let reply: (r: QuickAddResult) => void = () => {}
    window.rd.quickAdd = vi.fn(() => new Promise<QuickAddResult>((res) => (reply = res)))
    await render()
    await type('Kupić chleb')
    await enter()
    const input = q('quick-title') as HTMLInputElement
    // The window hides: the page loses the focus (its blur comes now – nothing to clear yet).
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    try {
      await act(async () => void window.dispatchEvent(new Event('blur')))
      await act(async () => reply(answer))
      expect(input.value).toBe('')
      expect(q('quick-saved')).toBeNull()
      expect(input.readOnly).toBe(false)
      await type('Mleko')
      expect(input.value).toBe('Mleko')
    } finally {
      focus.mockRestore()
    }
  })

  it('okno znowu z fokusem (pokazane ponownie) – nigdy tylko do odczytu, także zanim przyjdzie `onQuickShown`', async () => {
    await render()
    await type('Kupić chleb')
    await enter()
    const input = q('quick-title') as HTMLInputElement
    expect(input.readOnly).toBe(true)
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(input.readOnly).toBe(false)
    expect(q('quick-saved')).toBeNull()
  })

  it('odmowa – powód pod polem, bez „✓”; pytanie kolejki (asked) – jego zdanie, bez „✓”', async () => {
    answer = { ok: false, error: 'Brak folderu danych.', id: null, title: null }
    await render()
    await type('Kupić chleb')
    await enter()
    expect(q('quick-error')!.textContent).toBe('Brak folderu danych.')
    expect(q('quick-saved')).toBeNull()
    answer = { ok: true, error: null, id: 'y', title: 'Kupić chleb', asked: true }
    await type('Kupić chleb')
    await enter()
    expect(q('quick-asked')).not.toBeNull()
    expect(q('quick-saved')).toBeNull()
  })

  it('telefon (arkusz): bez podpowiedzi słów i bez „✓” – arkusz zamyka się od razu (onSaved)', async () => {
    const saved = vi.fn()
    await render(true, saved)
    expect(q('quick-hint')).toBeNull()
    await type('Kupić chleb')
    await enter()
    expect(saved).toHaveBeenCalledWith('Kupić chleb')
    expect(q('quick-saved')).toBeNull()
  })
})
