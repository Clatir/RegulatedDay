/**
 * D648: „Nie licz do energii” in the window of a tile's cost (`saveTileNoEnergy`, no DOM) – the same path as its cost: a block not begun – its own
 * switch in the day's file (the rest of the block as it was), a toast with „Cofnij” (the switch as it was); a begun block, a day gone by – refused;
 * a block of a series asks its scope once a window, „To i następne” / „Cała seria” – the series' change.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, EventIn, RawRecord, RdApi, SeriesResult } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { newSeries } from '@shared/engine/series'
import type { AnyEvent } from '@shared/model/events'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { COST_DAY_GONE_TEXT, NO_ENERGY_BEGUN_TEXT, NO_ENERGY_CHANGED_TEXT, NO_ENERGY_OFF_TEXT, NO_ENERGY_ON_TEXT, saveTileNoEnergy, saveTileRegenAfter, type CostAsk, type CostTarget } from '@renderer/features/plan/costSave'
import { askScope } from '@renderer/features/series/scopeAsk'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { block, lm } from '../unit/engine/dsl'

vi.mock('@shared/engine/day', async (orig) => {
  const m = await orig<typeof import('@shared/engine/day')>()
  return { ...m, computeDay: vi.fn(m.computeDay) }
})
vi.mock('@renderer/features/series/scopeAsk', () => ({ askScope: vi.fn() }))

// Far ahead of the real clock; the window's clock is 05:00 of „today”.
const TODAY = '2098-12-31'
const D1 = '2099-01-05'
const AT = placeLogical(TODAY, 5 * 60)
const own: PlanBlock['costs'] = { head: 4, emotions: 0, senses: -2, body: 0 }
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (date: string, plan: PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const names = () => ({ rd: rdFrom({}), settings: DEFAULT_SETTINGS, routines: [], requests: [] })
const target = (date: string, blockId: string, ofSeries = false): CostTarget => ({ date, blockId, names: names(), ofSeries })

let n = 0
/** An event of today's log at the wall time `time`. */
const ev = (k: string, time: string, o: Record<string, unknown>): AnyEvent => {
  const t = placeLogical(TODAY, lm(time))
  return { id: `pca-${n}`, c: 'pca', n: n++, t, l: t, v: 13, day: TODAY, dom: 'timer', k, at: t, ...o } as unknown as AnyEvent
}
const started = (id: string, time: string) => ev('block.start', time, { block: id, bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'click' })
const ended = (id: string, time: string) => ev('block.end', time, { block: id, done: true, rule: null })

const data = useData.getState()
beforeEach(() => vi.mocked(askScope).mockReset())
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
})

function stub(start: Record<string, RawRecord | null>, o: { unreadable?: string[]; events?: Record<string, AnyEvent[]>; series?: SeriesResult } = {}) {
  const files: Record<string, RawRecord | null> = { ...start }
  const sent: EditEntry[][] = []
  const logged: EventIn[] = []
  const changed: unknown[][] = []
  const reads = { dayData: 0, dayFiles: 0 }
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => {
      reads.dayFiles++
      return Object.fromEntries(dates.filter((d) => !o.unreadable?.includes(d)).map((d) => [d, files[d] ?? null]))
    },
    dayData: async (date) => {
      reads.dayData++
      // A file that cannot be read now: `unknown` (as the hub says it).
      const unknown = o.unreadable?.includes(date) === true
      return { date, dayFile: unknown ? null : (files[date] ?? null), nextFile: null, prevFile: null, events: o.events?.[date] ?? [], complete: !unknown, unknown, away: false } as DayData
    },
    edit: async (entries) => {
      sent.push(entries)
      return entries.map((e) => {
        const date = dateOf(e.rel)
        files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status: 'applied' as const }
      })
    },
    logEvents: async (events) => void logged.push(...events),
    seriesChange: async (...args: unknown[]) => {
      changed.push(args)
      return o.series ?? { ok: true, error: null, code: null, seriesId: 's1', outcomes: [], undo: [] }
    },
    dataView: async () => ({ today: TODAY }) as DataView
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  return { files, sent, logged, changed, reads }
}
const blockOf = (file: RawRecord | null | undefined, date: string, id: string) => dayFileFrom(file ?? { schema: 1, date }, date).blocks.find((b) => b.id === id)


describe('saveTileNoEnergy – jeden blok (D648)', () => {
  it('blok niezaczęty: przełącznik w pliku dnia, reszta bloku bez zmian; „Cofnij” w dymku przywraca stan sprzed (bez pola)', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('x', '11:00', 60, { note: 'notatka', costs: own })]) })
    expect(await saveTileNoEnergy(target(D1, 'x'), true, { at: AT })).toBe(true)
    expect(blockOf(s.files[D1], D1, 'x')).toMatchObject({ noEnergy: true, note: 'notatka', costs: own, startMin: lm('11:00') })
    expect(s.logged).toEqual([])
    const t = useUi.getState().toasts.at(-1)!
    expect(t.text).toBe(NO_ENERGY_ON_TEXT)
    expect(t.action?.label).toBe('Cofnij')
    await t.action!.run()
    expect(blockOf(s.files[D1], D1, 'x')!.noEnergy ?? null).toBeNull()
    expect(blockOf(s.files[D1], D1, 'x')).toMatchObject({ note: 'notatka', costs: own })
    // „Cofnij” says nothing more (no toast of its own with „Cofnij”).
    expect(useUi.getState().toasts.filter((x) => x.action?.label === 'Cofnij')).toHaveLength(1)
  })

  it('„licz” (false) zapisuje się jawnie – wygrywa z rutyną i podkategorią; „Cofnij” wraca do true', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('x', '11:00', 60, { noEnergy: true })]) })
    expect(await saveTileNoEnergy(target(D1, 'x'), false, { at: AT })).toBe(true)
    expect(blockOf(s.files[D1], D1, 'x')!.noEnergy).toBe(false)
    expect(useUi.getState().toasts.at(-1)!.text).toBe(NO_ENERGY_OFF_TEXT)
    await useUi.getState().toasts.at(-1)!.action!.run()
    expect(blockOf(s.files[D1], D1, 'x')!.noEnergy).toBe(true)
  })

  it('„Cofnij” po zmianie przełącznika w międzyczasie (inne okno, inny komputer) – nic nie zmienia, dymek mówi dlaczego', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('x', '11:00', 60)]) })
    expect(await saveTileNoEnergy(target(D1, 'x'), true, { at: AT })).toBe(true)
    const undo = useUi.getState().toasts.at(-1)!.action!
    // Another change of the switch since: the block counts again by its own switch.
    s.files[D1] = fileOf(D1, [flex('x', '11:00', 60, { noEnergy: false })])
    expect(await undo.run()).toBe(false)
    expect(blockOf(s.files[D1], D1, 'x')!.noEnergy).toBe(false)
    expect(useUi.getState().toasts.at(-1)!.text).toBe(NO_ENERGY_CHANGED_TEXT)
  })

  it('blok zaczęty i dzień miniony – odmowa, nic nie zapisane', async () => {
    const s = stub({ [TODAY]: fileOf(TODAY, [flex('o', '04:30', 60)]) }, { events: { [TODAY]: [started('o', '04:30')] } })
    expect(await saveTileNoEnergy(target(TODAY, 'o'), true, { at: AT })).toBe(false)
    expect(s.sent).toEqual([])
    expect(useUi.getState().toasts.at(-1)?.text).toContain(NO_ENERGY_BEGUN_TEXT)
    const past = stub({ '2098-12-30': fileOf('2098-12-30', [flex('p', '11:00', 60)]) })
    expect(await saveTileNoEnergy(target('2098-12-30', 'p'), true, { at: AT })).toBe(false)
    expect(past.sent).toEqual([])
    expect(useUi.getState().toasts.at(-1)?.text).toContain(COST_DAY_GONE_TEXT)
  })
})

describe('saveTileNoEnergy – blok serii pyta o zakres jak koszt (D648)', () => {
  const seriesBlock = { categoryId: 'inne', variantId: null, startMin: 11 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: null, steps: [] }
  const ofSeries = (id: string, time: string) => flex(id, time, 60, { origin: 'series', sourceId: 's1' })
  const withSeries = () => useData.setState({ series: [newSeries('s1', seriesBlock, '2098-12-01', { kind: 'daily' }, 'ask', { until: null, count: null })] })

  it('„Tylko to” – ten dzień; „To i następne” – zmiana serii (raz na okienko), bez zmiany dnia', async () => {
    const s = stub({ [D1]: fileOf(D1, [ofSeries('o', '11:00')]) })
    withSeries()
    vi.mocked(askScope).mockResolvedValueOnce('only')
    expect(await saveTileNoEnergy(target(D1, 'o', true), true, { at: AT })).toBe(true)
    expect(blockOf(s.files[D1], D1, 'o')!.noEnergy).toBe(true)
    expect(s.changed).toEqual([])
    const ask: CostAsk = { scope: null }
    vi.mocked(askScope).mockResolvedValueOnce('following')
    expect(await saveTileNoEnergy(target(D1, 'o', true), false, { at: AT, ask })).toBe(true)
    expect(await saveTileNoEnergy(target(D1, 'o', true), true, { at: AT, ask })).toBe(true)
    expect(askScope).toHaveBeenCalledTimes(2)
    expect(s.changed).toEqual([
      [{ date: D1, blockId: 'o' }, 'following', { block: { noEnergy: false } }],
      [{ date: D1, blockId: 'o' }, 'following', { block: { noEnergy: true } }]
    ])
    // Closed question – nothing.
    vi.mocked(askScope).mockResolvedValueOnce(null)
    expect(await saveTileNoEnergy(target(D1, 'o', true), false, { at: AT })).toBe(false)
    expect(blockOf(s.files[D1], D1, 'o')!.noEnergy).toBe(true)
  })
})

describe('saveTileRegenAfter – blok skończony albo miniony dziś (przegląd xhigh r3)', () => {
  // D713: „Regeneracja po bloku” also of a block begun – its proposal comes after its end; never the gate of the cost (`costEditable`).
  const NOON = placeLogical(TODAY, 12 * 60)
  const seriesBlock = { categoryId: 'inne', variantId: null, startMin: 9 * 60, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: null, steps: [] }

  it('blok skończony dziś – „nigdy” zapisane w pliku dnia', async () => {
    const s = stub({ [TODAY]: fileOf(TODAY, [flex('x', '09:00', 60)]) }, { events: { [TODAY]: [started('x', '09:00'), ended('x', '10:00')] } })
    expect(await saveTileRegenAfter(target(TODAY, 'x'), 'never', { at: NOON })).toBe(true)
    expect(blockOf(s.files[TODAY], TODAY, 'x')!.regenAfter).toBe('never')
  })
  it('niezaczęty, którego czas minął – też', async () => {
    const s = stub({ [TODAY]: fileOf(TODAY, [flex('p', '09:00', 60)]) })
    expect(await saveTileRegenAfter(target(TODAY, 'p'), 'always', { at: NOON })).toBe(true)
    expect(blockOf(s.files[TODAY], TODAY, 'p')!.regenAfter).toBe('always')
  })
  it('wystąpienie serii skończone dziś – sam przełącznik bez pytania (blok dnia)', async () => {
    const s = stub({ [TODAY]: fileOf(TODAY, [flex('o', '09:00', 60, { origin: 'series', sourceId: 's1' })]) }, { events: { [TODAY]: [started('o', '09:00'), ended('o', '10:00')] } })
    useData.setState({ series: [newSeries('s1', seriesBlock, '2098-12-01', { kind: 'daily' }, 'ask', { until: null, count: null })] })
    expect(await saveTileRegenAfter(target(TODAY, 'o', true), 'never', { at: NOON })).toBe(true)
    expect(askScope).not.toHaveBeenCalled()
    expect(blockOf(s.files[TODAY], TODAY, 'o')!.regenAfter).toBe('never')
    expect(s.changed).toEqual([])
  })
  it('dzień miniony i blok, którego już nie ma – odmowa jak dotąd', async () => {
    const D0 = '2098-12-30'
    stub({ [D0]: fileOf(D0, [flex('x', '09:00', 60)]), [TODAY]: fileOf(TODAY, []) })
    expect(await saveTileRegenAfter(target(D0, 'x'), 'never', { at: NOON })).toBe(false)
    expect(await saveTileRegenAfter(target(TODAY, 'x'), 'never', { at: NOON })).toBe(false)
  })
})
