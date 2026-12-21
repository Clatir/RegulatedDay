// CO-1: „Cofnij” of a single „Zaplanuj” of a sprawa when the day's file changed meanwhile must not undo only the record
// (D313: what changed meanwhile stays whole; N23). Planning wrote the day's file and the record in one change.
import { describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { newTask, requestFrom } from '@shared/model/requests'
import { logicalDayOf } from '@shared/time/day'
import { planCase, undoCase } from '@renderer/store/cases'
import { useData } from '@renderer/store/data'

const TODAY = logicalDayOf(Date.now())
function stub(records: RawRecord[], days: Record<string, RawRecord | null> = {}) {
  const sent: EditEntry[][] = []
  const state = { records: [...records], days: { ...days } }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: state.records, routines: [], series: [], seriesDays: {} }) as unknown as DataView
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d] ?? null])),
    caseDays: async (dates) => {
      const known = dates.filter((d) => d in state.days)
      return { files: Object.fromEntries(known.map((d) => [d, state.days[d] ?? null])), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, []])) }
    },
    edit: async (entries) => (sent.push(entries), entries.map(() => ({ status: 'applied' as const }))),
    dataView: async () => view()
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: view(), requests: state.records.map((r) => requestFrom(r)!) })
  const set = (rel: string, v: RawRecord | null) => {
    if (rel.startsWith('days/')) state.days[rel.slice(10, 20)] = v
    else state.records = [...state.records.filter((r) => paths.record('request', String(r.id)) !== rel), ...(v ? [v] : [])]
    useData.setState({ view: view(), requests: state.records.map((r) => requestFrom(r)!) })
  }
  return { sent, set }
}

describe('CO-1', () => {
  it('CO-1: Zaplanuj, then another block of that day renamed, then Cofnij – the record is not undone alone', async () => {
    const t = newTask('t1', Date.now(), TODAY, { title: 'Zadzwonić' })!
    const other = { id: 'x', categoryId: 'inne', startMin: 480, durationMin: 60, origin: 'user' }
    const { sent, set } = stub([t], { [TODAY]: { schema: 1, date: TODAY, blocks: [other] } })
    const r = await planCase('t1', TODAY, 600)
    expect(r.saved).toBe(true)
    expect(r.undo.map((u) => u.rel).sort()).toEqual([paths.day(TODAY), paths.record('request', 't1')].sort())
    for (const u of r.undo) set(u.rel, u.after)
    const day = r.undo.find((u) => u.rel === paths.day(TODAY))!.after!
    expect((day.blocks as RawRecord[]).some((b) => b.task === 't1')).toBe(true)
    // Another block of the day renamed in the panel (no „Cofnij”, the stack keeps the plan change on top).
    set(paths.day(TODAY), { ...day, blocks: (day.blocks as RawRecord[]).map((b) => (b.id === 'x' ? { ...b, name: 'Inny' } : b)) })
    await undoCase(r.undo)
    const second = (sent[1] ?? []).map((e) => e.rel)
    // Either both files go back or neither: never the record alone while its block stays on the day with `task: t1`.
    const recordOnly = second.includes(paths.record('request', 't1')) && !second.includes(paths.day(TODAY))
    expect(recordOnly).toBe(false)
  })
})
