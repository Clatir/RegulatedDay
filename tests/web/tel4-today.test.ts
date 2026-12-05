// @vitest-environment jsdom
/**
 * The phone's „Dziś” (TEL4, D813): the day's side panel as a folded „Dzień” under the axis (closed, one line of summary, the cards of
 * the routines outside the fold), the block's panel as a sheet (`CompactPanel`: „×”, the backdrop, nothing on a computer),
 * the quick entry's sheet (`QuickApp` `onSaved` / `onDone`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import type { Routine } from '@shared/model/routines'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { installEscape } from '@renderer/lib/escape'
import { CompactPanel, foldSummary, SheetFooter, SidePanel } from '@renderer/features/today/TodayPage'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { QuickApp } from '@renderer/widget/QuickApp'
import { block as dslBlock, hourlyToWhole, Scenario } from '../unit/engine/dsl'

const DATE = '2026-10-21'
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }

let uninstallEscape: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  uninstallEscape = installEscape()
})
afterAll(() => uninstallEscape())

let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  ;(window as unknown as { rd: Partial<RdApi> }).rd = { quickToday: () => Promise.resolve({ today: DATE, nowMin: null }), quickCategories: () => Promise.resolve([]) }
  useData.setState({ view: { today: DATE, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
})

async function render(node: Parameters<Root['render']>[0]): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))

/** A day with a routine's block begun (its card asks for ticks) and a work block that outruns the budget (the engine warns). */
function day() {
  const routine: Routine = { id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [], archived: false }
  const s = new Scenario({ date: DATE, plan: [{ ...dslBlock({ id: 'rut', cat: 'rutyny', at: '07:00', min: 10 }), routine: 'r' }, hourlyToWhole(dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 13 * 60 })), dslBlock({ id: 'dz', cat: 'sesja', at: '21:30', min: 60, fixed: true })] }).observe('06:30', null)
  const t = s.at('07:30')
  const model = { date: DATE, state: s.stateAt(t), ctx: s.contextAt(t), energy: { warnings: [] }, dayFile: null, data: { dayFile: null } } as unknown as DayModel
  useData.setState({ routines: [routine] })
  return { model, names: { ...names, routines: [routine] } }
}
const side = (compact: boolean) => {
  const { model, names: n } = day()
  return render(createElement(SidePanel, { model, names: n, routines: true, past: false, onSelect: () => undefined, onMove: () => undefined, compact }))
}

describe('„Dzień” pod osią (D813)', () => {
  it('foldSummary: liczba ostrzeżeń w jednej linii, pełna odmiana (2–4 poza 12–14), zaparkowane', () => {
    expect(foldSummary(0, 0)).toBe('bez ostrzeżeń')
    expect(foldSummary(1, 0)).toBe('1 ostrzeżenie')
    expect(foldSummary(2, 0)).toBe('2 ostrzeżenia')
    expect(foldSummary(4, 0)).toBe('4 ostrzeżenia')
    expect(foldSummary(5, 0)).toBe('5 ostrzeżeń')
    expect(foldSummary(12, 0)).toBe('12 ostrzeżeń')
    expect(foldSummary(14, 0)).toBe('14 ostrzeżeń')
    expect(foldSummary(21, 0)).toBe('21 ostrzeżeń')
    expect(foldSummary(22, 0)).toBe('22 ostrzeżenia')
    expect(foldSummary(2, 3)).toBe('2 ostrzeżenia · zaparkowane: 3')
  })

  it('zwinięta na starcie, z podsumowaniem; dotknięcie rozwija ostrzeżenia i „Dzień w liczbach”, ponowne zwija; karty rutyn poza zwinięciem', async () => {
    await side(true)
    const fold = q('day-fold')!
    expect(fold.getAttribute('aria-expanded')).toBe('false')
    expect(q('day-fold-summary')!.textContent).toMatch(/ostrzeże/)
    expect(q('day-fold-body')).toBeNull()
    expect(q('day-warnings')).toBeNull()
    // The routine waiting for ticks stays in sight – it is a question to you, not a number of the day.
    expect(document.body.querySelector('[data-testid="routine-card"]')).not.toBeNull()
    expect(q('day-side')!.contains(document.body.querySelector('[data-testid="routine-card"]'))).toBe(false)
    await click(fold)
    expect(fold.getAttribute('aria-expanded')).toBe('true')
    expect(q('day-fold-body')!.contains(q('day-warnings'))).toBe(true)
    expect(q('day-fold-body')!.textContent).toContain('Dzień w liczbach')
    expect(q('day-fold-body')!.textContent).toContain('„+ Blok”')
    await click(fold)
    expect(q('day-fold-body')).toBeNull()
  })

  it('na komputerze panel boczny jak był: aside z kartami rutyn i ostrzeżeniami, bez zwinięcia', async () => {
    await side(false)
    expect(q('day-fold')).toBeNull()
    expect(q('day-side')!.tagName).toBe('ASIDE')
    expect(q('day-side')!.querySelector('[data-testid="routine-card"]')).not.toBeNull()
    expect(q('day-warnings')).not.toBeNull()
    expect(q('day-side')!.textContent).toContain('Przeciągnij po osi')
  })
})

describe('panel bloku jako arkusz (D813)', () => {
  it('na telefonie: arkusz z „×”, uchwytem i tłem; „×” i dotknięcie tła zamykają; zamknięty – nic', async () => {
    const close = vi.fn()
    await render(createElement(CompactPanel, { compact: true, open: true, onClose: close, children: createElement('aside', { 'data-testid': 'block-editor' }, 'panel') }))
    expect(q('phone-block-sheet')!.contains(q('block-editor'))).toBe(true)
    expect(q('phone-block-panel')!.contains(q('block-editor'))).toBe(true)
    expect(q('phone-sheet-grip')).not.toBeNull()
    await click(q('phone-sheet-close')!)
    expect(close).toHaveBeenCalledTimes(1)
    await click(q('phone-sheet-backdrop')!)
    expect(close).toHaveBeenCalledTimes(2)
    act(() => root!.unmount())
    host!.remove()
    await render(createElement(CompactPanel, { compact: true, open: false, onClose: close, children: createElement('aside', null, 'panel') }))
    expect(q('phone-block-sheet')).toBeNull()
  })

  /** A touch of the grip: pointer events on the element (jsdom has no capture of the pointer). */
  const point = (el: Element, type: 'pointerdown' | 'pointermove' | 'pointerup', y: number) =>
    act(async () => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientY: y, button: 0 })
      Object.defineProperty(e, 'pointerId', { value: 7 })
      el.dispatchEvent(e)
    })
  const sheet = () => q('phone-block-sheet')!.querySelector<HTMLElement>('[data-phone-sheet]')!

  it('przeciągnięcie uchwytu ponad próg, gdy zamknięcie odmówi (szkic pyta, zapis odmówiony): arkusz wraca na miejsce', async () => {
    HTMLElement.prototype.setPointerCapture ??= () => undefined
    const close = vi.fn(() => Promise.resolve(false))
    await render(createElement(CompactPanel, { compact: true, open: true, onClose: close, children: createElement('aside', null, 'panel') }))
    const grip = q('phone-sheet-grip')!
    await point(grip, 'pointerdown', 100)
    await point(grip, 'pointermove', 220)
    expect(sheet().style.transform).toBe('translateY(120px)')
    await point(grip, 'pointerup', 220)
    expect(close).toHaveBeenCalledTimes(1)
    expect(sheet().style.transform).toBe('')
  })

  it('przeciągnięcie uchwytu, gdy zamknięcie się nie udało (błąd): arkusz wraca, bez nieobsłużonego odrzucenia (przegląd TEL3, runda 3)', async () => {
    HTMLElement.prototype.setPointerCapture ??= () => undefined
    // Node's process under the window's tests (the web project has no Node types).
    const proc = (globalThis as unknown as { process: { on(e: string, f: (r: unknown) => void): void; off(e: string, f: (r: unknown) => void): void } }).process
    const unhandled: unknown[] = []
    const onUnhandled = (e: unknown) => void unhandled.push(e)
    proc.on('unhandledRejection', onUnhandled)
    try {
      const close = vi.fn(() => Promise.reject(new Error('zapis szkicu nie udał się')))
      await render(createElement(CompactPanel, { compact: true, open: true, onClose: close, children: createElement('aside', null, 'panel') }))
      const grip = q('phone-sheet-grip')!
      await point(grip, 'pointerdown', 100)
      await point(grip, 'pointermove', 220)
      await point(grip, 'pointerup', 220)
      expect(close).toHaveBeenCalledTimes(1)
      expect(sheet().style.transform).toBe('')
      // A turn of the event loop: an unhandled rejection would be reported by now.
      await new Promise((r) => setTimeout(r, 0))
      expect(unhandled).toEqual([])
    } finally {
      proc.off('unhandledRejection', onUnhandled)
    }
  })

  it('animacja wejścia nie wraca w czasie przeciągania ani po krótkim przeciągnięciu (arkusz nie miga)', async () => {
    HTMLElement.prototype.setPointerCapture ??= () => undefined
    const close = vi.fn()
    await render(createElement(CompactPanel, { compact: true, open: true, onClose: close, children: createElement('aside', null, 'panel') }))
    const grip = q('phone-sheet-grip')!
    expect(sheet().className).toContain('animate-slide-up')
    await point(grip, 'pointerdown', 100)
    await point(grip, 'pointermove', 120)
    // Dropping the class while it is dragged and putting it back would play the entry again (a blink).
    expect(sheet().className).toContain('animate-slide-up')
    await point(grip, 'pointerup', 120)
    expect(close).not.toHaveBeenCalled()
    expect(sheet().style.transform).toBe('')
    expect(sheet().className).toContain('animate-slide-up')
  })

  it('na komputerze panel stoi jak stał – bez arkusza', async () => {
    await render(createElement(CompactPanel, { compact: false, open: true, onClose: () => undefined, children: createElement('aside', { 'data-testid': 'block-editor' }, 'panel') }))
    expect(q('phone-block-sheet')).toBeNull()
    expect(q('block-editor')).not.toBeNull()
  })
})

describe('stopka arkusza bloku i „⋯” (D966, ZP-4.4)', () => {
  it('telefon: przyklejona stopka pod przewijaną treścią (nie na niej) i „⋯” w nagłówku – woła `onMore`', async () => {
    const more = vi.fn()
    const footer = createElement('button', { 'data-testid': 'block-timer-start' }, 'Start')
    await render(createElement(CompactPanel, { compact: true, open: true, onClose: () => undefined, footer, onMore: more, children: createElement('aside', { 'data-testid': 'block-editor' }, 'panel') }))
    const foot = q('phone-sheet-footer')!
    expect(foot.contains(q('block-timer-start'))).toBe(true)
    // Its own row after the panel's (which scrolls) – never over the last fields.
    expect(q('phone-block-panel')!.contains(foot)).toBe(false)
    expect(q('phone-block-panel')!.compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(foot.className).toContain('shrink-0')
    const dots = q('phone-sheet-more')!
    expect(dots.getAttribute('aria-label')).toBe('Więcej działań')
    await click(dots)
    expect(more).toHaveBeenCalledTimes(1)
  })

  it('bez stopki i „⋯” (szkic, komputer) – arkusz jak był', async () => {
    await render(createElement(CompactPanel, { compact: true, open: true, onClose: () => undefined, children: createElement('aside', null, 'panel') }))
    expect(q('phone-sheet-footer')).toBeNull()
    expect(q('phone-sheet-more')).toBeNull()
    act(() => root!.unmount())
    host!.remove()
    await render(createElement(CompactPanel, { compact: false, open: true, onClose: () => undefined, footer: createElement('span', null, 'x'), onMore: () => undefined, children: createElement('aside', { 'data-testid': 'block-editor' }, 'panel') }))
    expect(q('phone-sheet-footer')).toBeNull()
    expect(q('phone-sheet-more')).toBeNull()
  })
})

describe('przegląd r1 – czynność główna stopki raz naraz (T5291)', () => {
  it('podwójne dotknięcie „Start” – jedno kliknięcie timera; przycisk wyłączony, póki trwa', async () => {
    let done: (ok: boolean) => void = () => undefined
    const onMain = vi.fn(() => new Promise<boolean>((r) => (done = r)))
    const onMove = vi.fn()
    await render(createElement(SheetFooter, { block: 'a', main: { kind: 'start', label: 'Start' }, seen: [{}], onMain, onMove }))
    const start = q('block-timer-start') as HTMLButtonElement
    await click(start)
    await click(start)
    expect(onMain).toHaveBeenCalledTimes(1)
    expect(start.disabled).toBe(true)
    // Not written (the cost asked, a refusal) – free at once.
    await act(async () => done(false))
    expect(start.disabled).toBe(false)
    await click(q('block-move')!)
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(q('block-move')!.textContent).toBe('Przenieś na dzień…')
  })

  it('„Skończyłem: …” – test id `block-finish`; bez czynności głównej – samo „Przenieś na dzień…”', async () => {
    await render(createElement(SheetFooter, { block: 'a', main: { kind: 'finish', label: 'Skończyłem: A' }, seen: [{}], onMain: () => Promise.resolve(true), onMove: () => undefined }))
    expect(q('block-finish')!.textContent).toBe('Skończyłem: A')
    act(() => root!.unmount())
    host!.remove()
    await render(createElement(SheetFooter, { block: 'a', main: null, seen: [{}], onMain: () => Promise.resolve(true), onMove: () => undefined }))
    expect(q('block-timer-start')).toBeNull()
    expect(q('block-move')).not.toBeNull()
  })
})

describe('przegląd r2 – stopka trzyma „Start” do nowego odczytu dnia (D949, T5224, T5291)', () => {
  it('start zapisany – przycisk wyłączony, póki dzień się nie przeczyta (to samo `data`); nowy odczyt – znowu czynny', async () => {
    const read = {}
    const onMain = vi.fn(() => Promise.resolve(true))
    const props = { block: 'a', main: { kind: 'start' as const, label: 'Start' }, onMain, onMove: () => undefined }
    await render(createElement(SheetFooter, { ...props, seen: [read] }))
    const start = q('block-timer-start') as HTMLButtonElement
    await click(start)
    expect(onMain).toHaveBeenCalledTimes(1)
    // The day counted again on the same read – still the day as it was: held, a tap does nothing.
    await act(async () => root!.render(createElement(SheetFooter, { ...props, seen: [read] })))
    expect(start.disabled).toBe(true)
    await click(start)
    expect(onMain).toHaveBeenCalledTimes(1)
    // A new read of the day – free.
    await act(async () => root!.render(createElement(SheetFooter, { ...props, seen: [{}] })))
    expect(start.disabled).toBe(false)
  })
})

describe('przegląd r3 – wstrzymanie stopki należy do bloku (T5307)', () => {
  it('„Start” na „A” zapisany; arkusz „B” na tym samym odczycie dnia – główna czynność „B” czynna, dotknięcie działa', async () => {
    const read = {}
    const onMain = vi.fn(() => Promise.resolve(true))
    const props = { main: { kind: 'start' as const, label: 'Start' }, seen: [read], onMain, onMove: () => undefined }
    await render(createElement(SheetFooter, { ...props, block: 'a' }))
    await click(q('block-timer-start')!)
    expect((q('block-timer-start') as HTMLButtonElement).disabled).toBe(true)
    await act(async () => root!.render(createElement(SheetFooter, { ...props, block: 'b' })))
    const b = q('block-timer-start') as HTMLButtonElement
    expect(b.disabled).toBe(false)
    await click(b)
    expect(onMain).toHaveBeenCalledTimes(2)
  })
})

describe('przegląd r4 – wstrzymanie każdego bloku osobno, bez nowej stopki (T5315)', () => {
  it('„Start” na „A”, potem „B” i znów „A” na tym samym odczycie dnia – „A” dalej wstrzymane, „B” nie; nowy odczyt – „A” czynne', async () => {
    const read = {}
    const onMain = vi.fn(() => Promise.resolve(true))
    const props = { main: { kind: 'start' as const, label: 'Start' }, onMain, onMove: () => undefined }
    const show = (block: string, seen: unknown[]) => act(async () => root!.render(createElement(SheetFooter, { ...props, block, seen })))
    await render(createElement(SheetFooter, { ...props, block: 'a', seen: [read] }))
    await click(q('block-timer-start')!)
    await show('b', [read])
    expect((q('block-timer-start') as HTMLButtonElement).disabled).toBe(false)
    await show('a', [read])
    const a = q('block-timer-start') as HTMLButtonElement
    expect(a.disabled).toBe(true)
    await click(a)
    expect(onMain).toHaveBeenCalledTimes(1)
    await show('a', [{}])
    expect((q('block-timer-start') as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('szybki wpis w arkuszu (QuickApp)', () => {
  const type = async (text: string) => {
    const input = q('quick-title') as HTMLInputElement
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    await act(async () => {
      set.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const enter = (el: Element) => act(async () => void el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })))

  it('Enter zapisuje tytuł przez quickAdd i woła onSaved; Esc woła onDone, a nie quickClose', async () => {
    const quickAdd = vi.fn(async (title: string) => ({ ok: true as const, id: 'x', title, asked: false }))
    const quickClose = vi.fn()
    Object.assign(window.rd, { quickAdd, quickClose, onQuickShown: () => () => undefined })
    const saved = vi.fn()
    const done = vi.fn()
    await render(createElement(QuickApp, { onSaved: saved, onDone: done }))
    await type('Kupić baterie')
    await enter(q('quick-title')!)
    expect(quickAdd).toHaveBeenCalledWith('Kupić baterie')
    expect(saved).toHaveBeenCalledWith('Kupić baterie')
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(done).toHaveBeenCalledTimes(1)
    expect(quickClose).not.toHaveBeenCalled()
  })

  it('odmowa albo pytanie kolejki nie zamyka arkusza (onSaved nie woła się)', async () => {
    const answers = [{ ok: false as const, error: 'Brak folderu.', id: null, title: null }, { ok: true as const, id: 'x', title: 'Tytuł', asked: true }]
    Object.assign(window.rd, { quickAdd: vi.fn(async () => answers.shift()!), quickClose: vi.fn(), onQuickShown: () => () => undefined })
    const saved = vi.fn()
    await render(createElement(QuickApp, { onSaved: saved, onDone: () => undefined }))
    await type('Tytuł')
    await enter(q('quick-title')!)
    expect(q('quick-error')!.textContent).toBe('Brak folderu.')
    await enter(q('quick-title')!)
    expect(q('quick-asked')).not.toBeNull()
    expect(saved).not.toHaveBeenCalled()
  })

  it('bez onSaved i onDone okno komputerów jak było: Esc woła quickClose', async () => {
    const quickClose = vi.fn()
    Object.assign(window.rd, { quickClose, onQuickShown: () => () => undefined })
    await render(createElement(QuickApp))
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(quickClose).toHaveBeenCalledTimes(1)
  })
})
