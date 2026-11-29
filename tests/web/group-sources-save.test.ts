/**
 * D657 – the save of the sources in the window's turn (przegląd 3, uwagi 4–6): nothing written though the plan had writes – the toast says why (a record gone);
 * a change of the settings the turn finds (the records changed since the menu) – today's type read in the turn, the snapshot after it; „Cofnij” – the entry and
 * the snapshot of the logical day of the undo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EventIn, RawRecord } from '@shared/api'
import type { SourceBlock } from '@shared/engine/costSource'
import type { Costs } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import type { Routine } from '@shared/model/routines'
import { saveGroupSources } from '@renderer/features/plan/groupSources'
import { todayTypeNow } from '@renderer/features/settings/settingsStore'
import { useData } from '@renderer/store/data'
import { undoGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'

const { sent, logged, before } = vi.hoisted(() => ({ sent: [] as EditEntry[][], logged: [] as EventIn[], before: { run: null as null | (() => void) } }))
vi.mock('@renderer/store/data', async (orig) => ({
  ...(await orig<typeof import('@renderer/store/data')>()),
  editOf: (rel: string, b: RawRecord | null, a: RawRecord | null) => ({ rel, before: b, after: a }),
  trySaveWith: vi.fn(async (make: () => Promise<unknown[]> | unknown[]) => {
    // What changes between the menu and the turn of the save (the records of the view).
    before.run?.()
    before.run = null
    const list = ((await make()) as Array<EditEntry | null>).filter((e): e is EditEntry => e != null)
    sent.push(list)
    return list.map(() => ({ status: 'applied' }))
  }),
  logEvents: vi.fn(async (events: EventIn[]) => {
    logged.push(...events)
    return true
  })
}))
vi.mock('@renderer/features/settings/settingsStore', async (orig) => ({ ...(await orig<typeof import('@renderer/features/settings/settingsStore')>()), todayTypeNow: vi.fn(async () => 'zwykly') }))

const TODAY = '2026-11-18'
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const routine: Routine = { id: 'r1', name: 'Poranek', normal: [], worse: [], archived: false, costs: C(2) }
/** rd.json with the subcategory „Analiza” at `costs` from long ago. */
const rdRaw = (costs: Costs): RawRecord => ({ schema: 1, settings: [{ id: 's', from: '2026-01-01', at: null, made: 1, patch: { categories: { analiza: { costs } } } }] })
const view = (o: { today?: string; rd?: RawRecord; routines?: RawRecord[] } = {}) => ({ today: o.today ?? TODAY, rd: o.rd ?? rdRaw(C(3)), routines: o.routines ?? [], templates: [], problems: [], computers: [] }) as unknown as DataView
const analiza = (costs: Costs): SourceBlock => ({ key: 'k', date: TODAY, block: { id: 'k', origin: 'user', sourceId: null, categoryId: 'analiza', variantId: null, routine: null }, cost: { costs, base: C(3), own: true, edit: true }, state: 'open' })

beforeEach(() => {
  sent.length = 0
  logged.length = 0
  before.run = null
  vi.mocked(todayTypeNow).mockClear()
  useUi.setState({ toasts: [] })
  useData.setState({ rd: rdFrom(rdRaw(C(3))), templates: [], routines: [routine], view: view() })
})
afterEach(() => useData.setState({ view: null }))

describe('zapis źródeł (D657, przegląd 3)', () => {
  it('uwaga 4: plan miał zapis, a tura nie mogła go zrobić (rekordu rutyny już nie ma) – dymek „Nie zapisano: …”', async () => {
    // The view still knows the routine, its record is gone (removed on another computer).
    const pick: SourceBlock = { key: 'r', date: TODAY, block: { id: 'r', origin: 'user', sourceId: null, categoryId: 'rutyny', variantId: null, routine: 'r1' }, cost: { costs: C(6), base: C(2), own: true, edit: true }, state: 'open' }
    expect(await saveGroupSources('today', [pick])).toEqual({ saved: 0 })
    expect(sent).toEqual([[]])
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: 'Nie zapisano: rutyny „Poranek” już nie ma.', kind: 'error' })
  })

  it('uwaga 5: zapis ustawień, którego nie było przy kliknięciu (rekordy zmienione przed turą) – typ dnia w turze, wpis i migawka', async () => {
    // At the click the subcategory has the block's 5·1·1·0 (nothing to write); before the turn – 3·1·1·0 again (a „Cofnij” elsewhere).
    useData.setState({ rd: rdFrom(rdRaw(C(5))), view: view({ rd: rdRaw(C(5)) }) })
    before.run = () => useData.setState({ rd: rdFrom(rdRaw(C(3))), view: view({ rd: rdRaw(C(3)) }) })
    expect(await saveGroupSources('today', [analiza(C(5))])).toEqual({ saved: 1 })
    expect(todayTypeNow).toHaveBeenCalledWith(TODAY)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json'])
    expect(logged).toMatchObject([{ k: 'day.snapshot', day: TODAY, reason: 'today' }])
  })

  it('uwaga 6: „Cofnij” po 04:00 – wpis ustawień i migawka dnia, który jest wtedy', async () => {
    expect(await saveGroupSources('today', [analiza(C(5))])).toEqual({ saved: 1 })
    const next = '2026-11-19'
    // The view after the first write and past 04:00.
    const written = (sent[0]![0] as unknown as { after: RawRecord }).after
    useData.setState({ rd: rdFrom(written), view: view({ today: next, rd: written }) })
    logged.length = 0
    await undoGroupLine('today')
    const undo = (sent.at(-1)![0] as unknown as { after: { settings: Array<{ from: string; patch: unknown }> } }).after
    expect(undo.settings.at(-1)).toMatchObject({ from: next, patch: { categories: { analiza: { costs: C(3) } } } })
    expect(todayTypeNow).toHaveBeenLastCalledWith(next)
    expect(logged).toMatchObject([{ k: 'day.snapshot', day: next, reason: 'today' }])
  })
})
