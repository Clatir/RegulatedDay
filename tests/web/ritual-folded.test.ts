// @vitest-environment jsdom
/**
 * The ritual on one screen (D1063–D1067; T6084–T6087): the card starts folded – what the close changes, the rows that change the day's outcome,
 * „Jak minął dzień?” whose answer closes the day, and „N pozostałych wydarzeń zostanie jak zapisano · Pokaż wszystkie wydarzenia ▸”. Unfolded – every
 * row in its group („Wpływa na wynik dnia”, „Czas i nieobecności”, „Zaparkowane i niezrobione”, „Prośby”), with „Zgadza się na wszystkie (N)” /
 * „Wszystkie jutro (N)”. The phone: the same card, the answers one under another.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloseResult, EventIn } from '@shared/api'
import type { FeltItem } from '@shared/engine/felt'
import type { RitualRow, RitualView } from '@shared/engine/ritual'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel } from '@renderer/features/ritual/RitualPanel'
import { bulkChoice, bulkLabel, changesOutcome, groupOf, restLine } from '@renderer/features/ritual/ritualGroups'
import { guardClock, HOLD_MAX_MS, SETTLE_MS } from '@renderer/features/ritual/answerGuard'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
const at = (h: number, m = 0) => placeLogical(DAY, h * 60 + m)
const W = { id: 'w', kind: 'workEnd', end: 780, confirmed: false, explain: null, afterClose: false } as unknown as RitualRow
const S = { id: 's', kind: 'rest', from: 800, to: 900, marked: [], answered: false, noWork: false, afterClose: false } as unknown as RitualRow
const SILENT = { id: 'q', kind: 'silent', items: [], extraMin: 70, explainMin: 0, answered: false, afterClose: false } as unknown as RitualRow
const AWAY = { id: 'a', kind: 'away', block: 'x', rule: 'limit', start: 600, end: 690, plannedEnd: 660, question: 'q', answered: false, afterClose: false } as unknown as RitualRow
const P = (id: string, atIdx: number) => ({ id, kind: 'parked', block: id, how: 'unstarted', restMin: 25, moves: 0, askCancel: false, workEnd: false, answered: false, at: atIdx, afterClose: false }) as unknown as RitualRow
const block = (id: string, from: number, to: number): FeltItem => ({ id, kind: 'block', category: 'analiza', person: null, from, to, minutes: Math.round((to - from) / 60_000), own: null, legacy: null })
const ITEMS = [block('a', at(8), at(9)), block('b', at(10), at(11))]
const model = {
  date: DAY,
  ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } },
  state: { facts: { blocks: new Map() }, now: 0 }
} as unknown as DayModel
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const BOUNDARY = { changes: [{ kind: 'boundary', before: 'noData', after: 'broken' }], forecast: false } as unknown as RitualView['asWritten']

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
let view: RitualView
let off: (() => void) | null = null
const data = useData.getState()
beforeEach(() => {
  view = { rows: [W, S, SILENT], effects: { q: BOUNDARY }, asWritten: BOUNDARY, closed: null, feel: { day: null, items: ITEMS } }
  off = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  off?.()
  useUi.setState({ toasts: [] })
  useData.setState(data, true)
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(compact = false) {
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => ({ back: [], questions: [], someday: null })),
    ritualAnswer: vi.fn(async (_day: string, id: string, ..._rest: unknown[]) => {
      view = { ...view, rows: view.rows.map((r) => (r.id === id ? ({ ...r, answered: true, confirmed: true } as unknown as RitualRow) : r)), effects: Object.fromEntries(Object.entries(view.effects).filter(([k]) => k !== id)) }
      return { ok: true, why: null, confirm: null }
    }),
    closeDay: vi.fn(async (): Promise<CloseResult> => ((view = { ...view, closed: { at: 900, how: 'ritual' } }), { ok: true, why: null, confirm: null, written: ['pca-1'] })),
    logEvents: vi.fn(async (events: EventIn[]) => {
      for (const e of events as unknown as Array<{ k: string; feel: 'lighter' | 'usual' | 'heavier' | null }>) if (e.k === 'day.felt') view = { ...view, feel: { ...view.feel, day: e.feel } }
    }),
    dataView: vi.fn(async () => Promise.reject(new Error('no folder')))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(RitualPanel, { model, names }))))
  await flush()
  return rd
}
const el = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const rowIds = () => [...document.querySelectorAll<HTMLElement>('[data-ritual-row]')].map((x) => x.dataset.row)
const click = async (node: HTMLElement) => {
  await act(async () => void node.click())
  await flush()
}

describe('rytuał na jednym ekranie (D1063, D1064)', () => {
  it('zwinięty: skutek zamknięcia, tylko wiersz zmieniający wynik, „Jak minął dzień?”, liczba reszty i „Pokaż wszystkie wydarzenia ▸”', async () => {
    await mount()
    expect(el('ritual')!.dataset.unfolded).toBe('off')
    expect(el('ritual-summary')!.textContent).toBe('Po zamknięciu: granica niedotrzymana zamiast bez danych')
    expect(rowIds()).toEqual(['q'])
    expect(el('ritual-group-important')!.textContent).toContain('Wpływa na wynik dnia · 1')
    expect(el('ritual-day')).not.toBeNull()
    expect(el('ritual-rest')!.textContent).toBe('2 pozostałe wydarzenia zostaną jak zapisano')
    expect(el('ritual-unfold')!.textContent).toBe('Pokaż wszystkie wydarzenia ▸')
    // The blocks' list and the groups are under the unfolding.
    expect(el('ritual-feel')).toBeNull()
    expect(el('ritual-group-time')).toBeNull()
  })

  it('rozwinięcie: grupy po kolei, wiersz zmieniający wynik pierwszy; „Zwiń ▴” wraca', async () => {
    await mount()
    await click(el('ritual-unfold')!)
    expect(el('ritual')!.dataset.unfolded).toBe('on')
    expect([...document.querySelectorAll<HTMLElement>('[data-testid^="ritual-group-"]:not([data-testid^="ritual-group-all"])')].map((g) => g.dataset.testid)).toEqual(['ritual-group-important', 'ritual-group-time'])
    expect(rowIds()).toEqual(['q', 'w', 's'])
    expect(el('ritual-feel')).not.toBeNull()
    await click(el('ritual-fold')!)
    expect(rowIds()).toEqual(['q'])
  })

  it('T6085: wiersz zmieniający wynik po odpowiedzi zostaje na swoim miejscu (nie skacze do grupy)', async () => {
    await mount()
    await click(el('ritual-silent-ok')!)
    expect(rowIds()).toEqual(['q'])
    expect(el('ritual-silent-ok')).toBeNull()
    expect(el('ritual-rest')!.textContent).toBe('2 pozostałe wydarzenia zostaną jak zapisano')
  })

  it('bez wierszy zmieniających wynik: sama ocena i „Nic więcej…” albo liczba reszty; bez oceny (moduł energii wyłączony) – „Zamknij dzień” wyróżnione', async () => {
    view = { ...view, rows: [], effects: {}, asWritten: { changes: [], forecast: false } }
    await mount()
    expect(el('ritual-summary')!.textContent).toBe('Po zamknięciu: bez zmian')
    expect(el('ritual-rest')!.textContent).toBe('Nic więcej nie czeka na wybór')
    expect(el('ritual-close')!.className).not.toContain('btn-accent')
    act(() => root?.unmount())
    useData.setState({ rd: { ...rdFrom({}), general: { ...rdFrom({}).general, modules: { ...rdFrom({}).general.modules, energy: false } } } })
    await mount()
    expect(el('ritual-day')).toBeNull()
    expect(el('ritual-close')!.className).toContain('btn-accent')
  })

  it('dzień zamknięty: ocena tylko się zmienia, bez skutku, bez liczby reszty i bez „Zamknij dzień”', async () => {
    view = { ...view, closed: { at: 21 * 60, how: 'ritual' } }
    const rd = await mount()
    expect(el('ritual-summary')).toBeNull()
    expect(el('ritual-rest')!.textContent).toBe('')
    expect(el('ritual-close')).toBeNull()
    await click(el('ritual-feel-day-lighter')!)
    expect(rd.closeDay).not.toHaveBeenCalled()
  })

  it('telefon: odpowiedzi jedna pod drugą, bez cyfr; komputer – w rzędzie z cyframi', async () => {
    await mount(true)
    expect(el('ritual-feel-day-usual')!.parentElement!.className).toContain('flex-col')
    expect(el('ritual-day')!.querySelector('.kbd')).toBeNull()
    act(() => root?.unmount())
    await mount(false)
    expect(el('ritual-feel-day-usual')!.parentElement!.className).not.toContain('flex-col')
    expect(el('ritual-feel-day-usual')!.textContent).toBe('Jak zwykle2')
  })

  it('D1085: odpowiedzi mają zwykły rozmiar przycisku – bez własnej wysokości i tekstu, na komputerze szerokie jak napis', async () => {
    const own = /(^|\s)(h-\[|text-\[|font-medium|flex-1)/
    await mount(false)
    for (const k of ['lighter', 'usual', 'heavier']) {
      const b = el(`ritual-feel-day-${k}`)!
      expect(b.className.split(/\s+/)).toContain('btn')
      expect(b.className).not.toMatch(own)
      expect(b.className).not.toContain('w-full')
    }
    act(() => root?.unmount())
    // The phone: full width, the height of the phone's rules (44 pt), not one of its own.
    await mount(true)
    for (const k of ['lighter', 'usual', 'heavier']) {
      const b = el(`ritual-feel-day-${k}`)!
      expect(b.className).not.toMatch(own)
      expect(b.className).toContain('w-full')
    }
  })
})

describe('drugie kliknięcie po zamknięciu odpowiedzią (przegląd xhigh)', () => {
  const series = (node: HTMLElement, detail: number) => act(async () => void node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail })))
  it('dwuklik „Lżej”: jedno zamknięcie, odpowiedź zostaje (drugi klik nie zdejmuje); później klik na zamkniętym dniu już zdejmuje', async () => {
    const real = guardClock.now
    let clock = 1_000
    guardClock.now = () => clock
    try {
      const rd = await mount()
      await series(el('ritual-feel-day-lighter')!, 1)
      await flush()
      await flush()
      expect(rd.closeDay).toHaveBeenCalledTimes(1)
      expect(el('ritual-day-hint')!.textContent).toBe('dzień zamknięty – odpowiedź można zmienić')
      // The second click of the double click lands on the closed card's same button.
      clock += 200
      await series(el('ritual-feel-day-lighter')!, 2)
      await flush()
      expect(rd.logEvents).toHaveBeenCalledTimes(1)
      expect(view.feel.day).toBe('lighter')
      // A while later, a click of its own: the closed day's answer taken off, as ever.
      clock += Math.max(SETTLE_MS, HOLD_MAX_MS)
      await series(el('ritual-feel-day-lighter')!, 1)
      await flush()
      expect(rd.logEvents).toHaveBeenCalledTimes(2)
      expect(view.feel.day).toBeNull()
    } finally {
      guardClock.now = real
    }
  })
})

describe('fokus po rozwinięciu i zwinięciu (D912, T5123)', () => {
  it('przycisk znika – fokus na drugim przycisku, klawisze dalej działają', async () => {
    await mount()
    el('ritual-unfold')!.focus()
    await click(el('ritual-unfold')!)
    expect(document.activeElement).toBe(el('ritual-fold'))
    await click(el('ritual-fold')!)
    expect(document.activeElement).toBe(el('ritual-unfold'))
  })
})

describe('grupy po rozwinięciu (D1065)', () => {
  it('„Zgadza się na wszystkie (N)” – ✓ każdego wiersza grupy po kolei (wg godziny), jeden odczyt na końcu', async () => {
    view = { ...view, rows: [W, S, AWAY], effects: {}, asWritten: { changes: [], forecast: false } }
    const rd = await mount()
    await click(el('ritual-unfold')!)
    expect(el('ritual-group-all-time')!.textContent).toBe('Zgadza się na wszystkie (3)')
    const reads = rd.ritual.mock.calls.length
    await click(el('ritual-group-all-time')!)
    expect(rd.ritualAnswer.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['a', 'ok'],
      ['w', 'ok'],
      ['s', 'ok']
    ])
    expect(rd.ritual.mock.calls.length - reads).toBe(1)
    expect(el('ritual-group-all-time')).toBeNull()
  })

  it('„Wszystkie jutro (N)” zaparkowanych – odpowiedź tomorrow; odmowa – czerwony dymek, reszta zapisana', async () => {
    view = { ...view, rows: [P('p1', 600), P('p2', 640)], effects: {}, asWritten: { changes: [], forecast: false } }
    const rd = await mount()
    rd.ritualAnswer.mockImplementationOnce(async () => ({ ok: false, why: 'coś', confirm: null }) as never)
    await click(el('ritual-unfold')!)
    await click(el('ritual-group-all-parked')!)
    expect(rd.ritualAnswer.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      ['p1', 'tomorrow'],
      ['p2', 'tomorrow']
    ])
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ kind: 'error', text: 'Nie zapisano: 1 wiersz zostanie jak zapisano.' })
  })

  it('odmowa „gone” (wiersz odpowiedziany gdzie indziej) – bez czerwonego dymka; „closed” – szary', async () => {
    view = { ...view, rows: [W, S, AWAY], effects: {}, asWritten: { changes: [], forecast: false } }
    const rd = await mount()
    rd.ritualAnswer.mockImplementationOnce(async () => ({ ok: false, why: 'tego wiersza już nie ma', confirm: null, code: 'gone' }) as never)
    rd.ritualAnswer.mockImplementationOnce(async () => ({ ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed' }) as never)
    await click(el('ritual-unfold')!)
    await click(el('ritual-group-all-time')!)
    expect(rd.ritualAnswer).toHaveBeenCalledTimes(3)
    const toasts = useUi.getState().toasts
    expect(toasts.filter((t) => t.kind === 'error')).toEqual([])
    expect(toasts.map((t) => t.kind)).toEqual(['info'])
  })

  it('jeden wiersz z ✓ w grupie – bez przycisku grupy', async () => {
    view = { ...view, rows: [W], effects: {}, asWritten: { changes: [], forecast: false } }
    await mount()
    await click(el('ritual-unfold')!)
    expect(el('ritual-group-all-time')).toBeNull()
  })
})

describe('ritualGroups – czyste reguły (D1064, D1065)', () => {
  it('changesOutcome: tylko wiersz bez wyboru, którego ✓ coś zmienia', () => {
    expect(changesOutcome(SILENT, BOUNDARY)).toBe(true)
    expect(changesOutcome(SILENT, { changes: [], forecast: false })).toBe(false)
    expect(changesOutcome(SILENT, undefined)).toBe(false)
    expect(changesOutcome({ ...SILENT, answered: true } as RitualRow, BOUNDARY)).toBe(false)
  })
  it('groupOf, bulkChoice, bulkLabel, restLine', () => {
    expect([W, S, SILENT, AWAY, P('p', 1)].map(groupOf)).toEqual(['time', 'time', 'time', 'time', 'parked'])
    expect(groupOf({ id: 'r', kind: 'person', request: 'r', from: 1, to: 2 } as RitualRow)).toBe('person')
    expect([W, S, AWAY, P('p', 1)].map(bulkChoice)).toEqual(['ok', 'ok', 'ok', 'tomorrow'])
    expect(bulkChoice({ ...W, confirmed: true } as RitualRow)).toBeNull()
    expect(bulkChoice({ id: 'b', kind: 'boundary', proposal: 1, approved: null } as unknown as RitualRow)).toBeNull()
    expect(bulkLabel([P('p', 1), P('r', 2)])).toBe('Wszystkie jutro (2)')
    expect(bulkLabel([W, P('p', 1)])).toBe('Zgadza się na wszystkie (2)')
    expect([0, 1, 2, 5].map(restLine)).toEqual(['Nic więcej nie czeka na wybór', '1 pozostałe wydarzenie zostanie jak zapisano', '2 pozostałe wydarzenia zostaną jak zapisano', '5 pozostałych wydarzeń zostanie jak zapisano'])
  })
})
