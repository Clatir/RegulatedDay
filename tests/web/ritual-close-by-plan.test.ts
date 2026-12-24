// @vitest-environment jsdom
/**
 * The ritual's card in the evening (D1097): „Zamknij dzień · N według planu” – the accent, Ctrl+Enter and the day's answer take the blocks „bez zapisu” by
 * their plan in the close itself, „Zamknij bez nich” beside it leaves them; the folded card names them and says what each close changes. D1096: „Niezrobione z
 * „Dziś”: N · Wszystkie jutro (N) · Pokaż ▸” on the folded card – one edit, one „Cofnij”.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloseResult, CloseUndone, DataView, EditEntry, RawRecord } from '@shared/api'
import { casesFrom, casesRitual } from '@shared/engine/cases'
import type { FeltItem } from '@shared/engine/felt'
import type { CloseOptions, RitualRow, RitualView } from '@shared/engine/ritual'
import { CONFIRM_PAST_KEPT_TEXT } from '@shared/groupText'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { CLOSE_WITHOUT_TEXT } from '@shared/widget'
import { CompactContext } from '@renderer/components/compact'
import { RitualPanel, summaryWords } from '@renderer/features/ritual/RitualPanel'
import { closedToastText } from '@renderer/features/ritual/UnclosedDays'
import { foldedLine } from '@renderer/features/ritual/ritualGroups'
import { installEscape } from '@renderer/lib/escape'
import type { DayModel } from '@renderer/store/day'
import { useData } from '@renderer/store/data'
import { closeToast, openRitualCases, useUi } from '@renderer/store/ui'

const DAY = '2026-11-13'
const NEXT = addDays(DAY, 1)
const at = (h: number, m = 0) => placeLogical(DAY, h * 60 + m)
const W = { id: 'w', kind: 'workEnd', end: 780, confirmed: false, explain: null, afterClose: false } as unknown as RitualRow
const gone = (id: string, from: number) => ({ id: `gone-${id}`, kind: 'skipped', block: id, fixed: false, from, to: from + 60, used: null, afterClose: false }) as unknown as RitualRow
const item = (id: string, from: number, to: number): FeltItem => ({ id, kind: 'block', category: 'analiza', person: null, from, to, minutes: Math.round((to - from) / 60_000), own: null, legacy: null })
const model = { date: DAY, ctx: { date: DAY, plan: [], snapshot: { settings: { sessions: [] }, blocks: [] } }, state: { facts: { blocks: new Map() }, now: 0 } } as unknown as DayModel
const names = { rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] }
const KEPT = { changes: [{ kind: 'boundary', before: 'noData', after: 'kept' }], forecast: false } as unknown as RitualView['asWritten']
const SAME = { changes: [], forecast: false } as unknown as RitualView['asWritten']

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
let view: RitualView
let records: RawRecord[] = []
let off: (() => void) | null = null
const data = useData.getState()
beforeEach(() => {
  localStorage.clear()
  records = []
  view = { rows: [W, gone('x', 600), gone('y', 700)], effects: {}, asWritten: SAME, byPlan: KEPT, closed: null, feel: { day: null, items: [item('a', at(8), at(9))] } }
  off = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  off?.()
  useUi.setState({ focus: null })
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState(data, true)
})

const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
async function mount(today = DAY) {
  const sent: EditEntry[][] = []
  const dataView = (): DataView => ({ status: 'open', today, rd: null, templates: [], lectures: [], requests: records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const publish = () => useData.setState({ view: dataView(), requests: casesFrom(records) })
  const lay = (e: EditEntry) => {
    const id = e.rel.slice('requests/'.length, -'.json'.length)
    records = records.map((r) => (r.id !== id ? r : e.edits.reduce<RawRecord>((x, ed) => ({ ...x, [ed.path[0]!]: ed.value }), r)))
  }
  const rd = {
    ritual: vi.fn(async () => view),
    casesRitual: vi.fn(async () => casesRitual(DAY, today, casesFrom(records), [])),
    closeDay: vi.fn(async (_day: string, _how: string, o?: CloseOptions): Promise<CloseResult> => ((view = { ...view, closed: { at: 900, how: 'ritual' } }), { ok: true, why: null, confirm: null, written: ['pca-1'], ...(o?.byPlan ? { confirmed: o.byPlan.length } : {}) })),
    undoClose: vi.fn(async (_day: string, _ids: string[]): Promise<CloseUndone> => ({ ok: true, why: null, confirm: null })),
    logEvents: vi.fn(async () => undefined),
    dataView: vi.fn(async () => dataView()),
    edit: vi.fn(async (entries: EditEntry[]) => (sent.push(entries), entries.forEach(lay), publish(), entries.map(() => ({ status: 'applied' as const }))))
  }
  ;(window as unknown as { rd: unknown }).rd = rd
  publish()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: false }, createElement(RitualPanel, { model, names }))))
  await flush()
  return { ...rd, sent }
}
const el = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (node: HTMLElement) => {
  await act(async () => void node.click())
  await flush()
}
const toasts = () => useUi.getState().toasts.map((t) => t.text)

describe('„Zamknij dzień · N według planu” (D1097)', () => {
  it('zwinięta karta: „2 bloki bez zapisu · 1 pozostałe …”, „Pokaż ▸”, główny przycisk z liczbą i „Zamknij bez nich”; podpowiedź przy ocenie; skutek obu zamknięć', async () => {
    await mount()
    expect(el('ritual-rest')!.textContent).toBe('2 bloki bez zapisu · 1 pozostałe wydarzenie zostanie jak zapisano')
    expect(el('ritual-unfold')!.textContent).toBe('Pokaż ▸')
    expect(el('ritual-close')!.textContent).toMatch(/^Zamknij dzień · 2 według planu/)
    expect(el('ritual-close')!.className).toContain('btn-accent')
    expect(el('ritual-close-without')!.textContent).toBe(CLOSE_WITHOUT_TEXT)
    expect(el('ritual-close-without')!.className).not.toContain('btn-accent')
    expect(el('ritual-day-hint')!.textContent).toBe('odpowiedź zamyka dzień · 2 według planu')
    expect(el('ritual-summary')!.textContent).toBe('Po zamknięciu: granica dotrzymana zamiast bez danych; bez nich: bez zmian')
  })

  it('blok bez zapisu pokazany wśród ważnych wierszy: liczba wszystkich, „pozostałe” bez niego', async () => {
    view = { ...view, effects: { 'gone-x': KEPT } }
    await mount()
    expect(el('ritual-group-important')!.textContent).toContain('Wpływa na wynik dnia · 1')
    expect(el('ritual-rest')!.textContent).toBe('2 bloki bez zapisu · 1 pozostałe wydarzenie zostanie jak zapisano')
    expect(el('ritual-close')!.textContent).toMatch(/^Zamknij dzień · 2 według planu/)
  })

  it('przycisk potwierdza pokazane bloki i zamyka jednym zapisem – jeden komunikat z liczbą i „Cofnij”', async () => {
    const rd = await mount()
    await click(el('ritual-close')!)
    expect(rd.closeDay.mock.calls).toEqual([[DAY, 'ritual', { byPlan: ['x', 'y'] }]])
    expect(toasts()).toEqual([closedToastText(DAY, 'ritual', 2)])
    expect(closedToastText(DAY, 'ritual', 2)).toMatch(/ · 2 według planu$/)
    expect(closedToastText(DAY, 'ritual')).not.toContain('według planu')
  })

  it('„Cofnij”, gdy jeden z tych bloków zmienił się od zamknięcia: zostaje, a dymek to mówi (T6397)', async () => {
    const rd = await mount()
    await click(el('ritual-close')!)
    rd.undoClose.mockResolvedValueOnce({ ok: true, why: null, confirm: null, kept: 1 })
    await act(async () => void useUi.getState().toasts.at(-1)!.action!.run())
    await flush()
    expect(rd.undoClose.mock.calls).toEqual([[DAY, ['pca-1']]])
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: CONFIRM_PAST_KEPT_TEXT, kind: 'info' })
  })

  it('„Zamknij bez nich” – zamknięcie jak dotąd', async () => {
    const rd = await mount()
    await click(el('ritual-close-without')!)
    expect(rd.closeDay.mock.calls).toEqual([[DAY, 'ritual']])
    expect(toasts()).toEqual([closedToastText(DAY, 'ritual')])
  })

  it('Ctrl+Enter i ocena robią to samo co główny przycisk', async () => {
    const rd = await mount()
    el('ritual')!.focus()
    await act(async () => void (document.activeElement ?? el('ritual')!).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true })))
    await flush()
    expect(rd.closeDay.mock.calls).toEqual([[DAY, 'ritual', { byPlan: ['x', 'y'] }]])
    act(() => root?.unmount())
    host?.remove()
    view = { ...view, closed: null }
    const again = await mount()
    await click(el('ritual-feel-day-heavier')!)
    expect(again.closeDay.mock.calls).toEqual([[DAY, 'ritual', { byPlan: ['x', 'y'] }]])
  })

  it('bez bloków bez zapisu – karta jak dotąd: „Zamknij dzień” bez liczby, bez drugiego przycisku', async () => {
    const { byPlan: _none, ...rest } = view
    view = { ...rest, rows: [W] }
    const rd = await mount()
    expect(el('ritual-close')!.textContent).toMatch(/^Zamknij dzień(Ctrl|$)/)
    expect(el('ritual-close')!.className).not.toContain('btn-accent')
    expect(el('ritual-close-without')).toBeNull()
    expect(el('ritual-unfold')!.textContent).toBe('Pokaż wszystkie wydarzenia ▸')
    expect(el('ritual-day-hint')!.textContent).toBe('odpowiedź zamyka dzień')
    await click(el('ritual-close')!)
    expect(rd.closeDay.mock.calls).toEqual([[DAY, 'ritual']])
  })

  it('słowa: ten sam skutek raz, same bloki bez zapisu bez „pozostałych”', () => {
    expect(summaryWords({ asWritten: KEPT, byPlan: KEPT })).toBe('granica dotrzymana zamiast bez danych')
    expect(summaryWords({ asWritten: SAME })).toBe('bez zmian')
    expect(foldedLine(0, 9)).toBe('9 bloków bez zapisu')
    expect(foldedLine(0, 1)).toBe('1 blok bez zapisu')
    expect(foldedLine(3, 2)).toBe('2 bloki bez zapisu · 3 pozostałe wydarzenia zostaną jak zapisano')
    expect(foldedLine(0, 0)).toBe('Nic więcej nie czeka na wybór')
  })
})

describe('„Niezrobione z „Dziś”: N · Wszystkie jutro (N)” (D1096)', () => {
  const task = (id: string, more: Record<string, unknown> = {}): RawRecord => ({ schema: 1, id, kind: 'task', title: `zadanie ${id}`, categoryId: 'inne', createdAt: Number(id.slice(1)), state: 'queued', list: 'today', listDay: DAY, listSetDay: DAY, ...more })
  const doDate = (id: string) => records.find((r) => r.id === id)!.doDate ?? null

  it('na zwiniętej karcie: jedno kliknięcie daje „Wykonać” na jutro w jednym zapisie, „Cofnij” wraca; sprawa z własną późniejszą datą zostaje', async () => {
    records = [task('t1'), task('t2'), task('t3', { doDate: '2026-11-20' })]
    const rd = await mount()
    expect(el('ritual')!.dataset.unfolded).toBe('off')
    expect(el('ritual-cases-line')!.textContent).toBe('Niezrobione z „Dziś”: 3Wszystkie jutro (2)Pokaż ▸')
    await click(el('ritual-cases-tomorrow')!)
    expect(rd.sent).toHaveLength(1)
    expect(['t1', 't2', 't3'].map(doDate)).toEqual([NEXT, NEXT, '2026-11-20'])
    expect(toasts()).toEqual(['2 sprawy na jutro'])
    // Only the one with its own date is left: nothing for the click, no line.
    expect(el('ritual-cases-line')).toBeNull()
    await act(async () => void useUi.getState().toasts[0]!.action!.run())
    await flush()
    expect(['t1', 't2', 't3'].map(doDate)).toEqual([null, null, '2026-11-20'])
    expect(el('ritual-cases-line')).not.toBeNull()
  })

  it('„Pokaż ▸” rozwija kartę na sprawach – ten sam przycisk przy ich liście', async () => {
    records = [task('t1')]
    await mount()
    await click(el('ritual-cases-show')!)
    expect(el('ritual')!.dataset.unfolded).toBe('on')
    expect(el('ritual-cases-line')).toBeNull()
    expect(el('ritual-cases-back')!.textContent).toContain('Wszystkie jutro (1)')
  })

  it('„Pokaż ▸” tej linii w pasku robi to samo: karta rozwija się na sprawach (T6398)', async () => {
    records = [task('t1')]
    await mount()
    expect(el('ritual')!.dataset.unfolded).toBe('off')
    await act(async () => openRitualCases())
    await flush()
    expect(useUi.getState()).toMatchObject({ page: 'today', day: null, focus: 'ritualCases' })
    expect(el('ritual')!.dataset.unfolded).toBe('on')
    expect(el('ritual-cases-back')!.textContent).toContain('Wszystkie jutro (1)')
  })

  it('dzień już zamknięty – linia nadal stoi; dzień minął albo nic nie zostało – bez linii', async () => {
    records = [task('t1')]
    view = { ...view, closed: { at: 900, how: 'ritual' } }
    await mount()
    expect(el('ritual-cases-line')).not.toBeNull()
    act(() => root?.unmount())
    host?.remove()
    await mount(NEXT)
    expect(el('ritual-cases-line')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    records = [task('t1', { state: 'done', list: 'done', doneAt: 1 })]
    await mount()
    expect(el('ritual-cases-line')).toBeNull()
  })
})
