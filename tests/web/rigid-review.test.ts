/**
 * „Sztywna oś” (D708, D701) w oknie – poprawki po przeglądzie r1: zaplanowanie sprawy (jednej, grupy) i „Dodaj” w „Tygodniu” na bloku stałym
 * mówi „nakłada się na stały (HH:MM)” (D701, jak „Dodaj” w „Dziś”); „Rozsuń” nic nie zapisuje, gdy ruszone bloki nie stoją już tam, gdzie je
 * postawił ruch. Każdy test pada na 3cc9a338.
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { computeDay } from '@shared/engine/day'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { newTask, requestFrom } from '@shared/model/requests'
import { placeLogical } from '@shared/time/day'
import { showCasesLine } from '@renderer/features/cases/groupActions'
import { planningOfGroup } from '@renderer/features/cases/groupPlan'
import { planningOf } from '@renderer/features/cases/planOnAxis'
import { changeDayGroup, spreadDays, SPREAD_CHANGED_TEXT } from '@renderer/features/today/groupActions'
import { addWeekBlocks } from '@renderer/features/week/weekActions'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

// Far ahead of the real clock; „today” of the window before the days used.
const TODAY = '2098-12-31'
const D1 = '2099-01-05'
const AT = placeLogical(TODAY, 5 * 60)
const flex = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number): PlanBlock => block({ id, cat: 'inne', at, min, fixed: true, origin: 'user' })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const startsOf = (raw: RawRecord | null | undefined, date: string) => Object.fromEntries(dayFileFrom(raw ?? {}, date).blocks.map((b) => [b.id, b.startMin]))

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

/** The folder behind the window: the day files change as the edits apply. */
function stub(start: Record<string, RawRecord | null>) {
  const files: Record<string, RawRecord | null> = { ...start }
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in files).map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (entries) => {
      sent.push(entries)
      return entries.map((e) => {
        const date = dateOf(e.rel)
        files[date] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
        return { status: 'applied' as const }
      })
    },
    planPushed: async () => undefined,
    logEvents: async () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: TODAY } as DataView })
  return { files, sent }
}

/** A day to come (`D1`) with a fixed block 12:00–13:00, as the window counts it. */
function dayModel(): DayModel {
  const sc = new Scenario({ date: D1, plan: [fixed('f', '12:00', 60), flex('z', '15:00', 30)] })
  const ctx = sc.contextAt(sc.at('08:00'))
  return { date: D1, ctx, state: computeDay(ctx), data: { dayFile: null }, dayFile: null } as unknown as DayModel
}
const task = (id: string, min: number) => requestFrom(newTask(id, placeLogical(TODAY, 300), TODAY, { title: id, estimateMin: min, list: 'today' })!)!

describe('6. D701 – zaplanowanie elastycznego na stały: „nakłada się na stały (HH:MM)”', () => {
  it('„Zaplanuj…” jednej sprawy 11:30 (60 min) na stałym 12:00 – fixedAt 12:00 (dymek po zapisie); obok stałego – null', () => {
    const m = dayModel()
    // Before: no word of it – `fixedAt` undefined.
    expect(planningOf(m, TODAY, task('t', 60), lm('11:30')).fixedAt).toBe(lm('12:00'))
    expect(planningOf(m, TODAY, task('t', 60), lm('10:00')).fixedAt).toBeNull()
  })

  it('grupa spraw od 11:00 (30 + 60 min) – druga leży na stałym: fixedAt 12:00; linia „Zaplanowano 2 sprawy · nakłada się na stały (12:00)”', () => {
    const m = dayModel()
    const p = planningOfGroup(m, TODAY, [task('a', 30), task('b', 60)], lm('11:00'))
    expect(p.fixedAt).toBe(lm('12:00'))
    showCasesLine('today', 'Zaplanowano', { saved: true, changed: 2, skipped: [], undo: [], fixedAt: p.fixedAt })
    expect(useGroupLine.getState().lines.today?.text).toBe('Zaplanowano 2 sprawy · nakłada się na stały (12:00)')
  })

  it('„Dodaj” w „Tygodniu” na stałym – dymek „nakłada się na stały (12:00)” po zapisie', async () => {
    stub({ [D1]: fileOf(D1, [fixed('f', '12:00', 60)]) })
    const r = await addWeekBlocks([{ date: D1, block: flex('x', '11:30', 60) }], TODAY)
    expect(r.saved).toEqual([D1])
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('nakłada się na stały (12:00)')
  })
})

describe('9. „Rozsuń” – ruszone bloki muszą stać tam, gdzie je postawił ruch', () => {
  it('„Przesuń o +15”, potem „Cofnij” ruchu: „Rozsuń” nic nie zapisuje – „Plan zmienił się…”', async () => {
    const plan = [flex('a', '11:00', 60), flex('b', '12:00', 60), flex('c', '13:00', 30)]
    const s = stub({ [TODAY]: fileOf(TODAY, plan) })
    const r = await changeDayGroup(TODAY, ['a', 'b'], { k: 'shift', minutes: 15 }, { at: AT })
    expect(r.spread?.map((d) => d.pushed.map((p) => [p.id, p.startMin]))).toEqual([[['c', lm('13:15')]]])
    expect(await r.undo!()).toEqual({ saved: true, restored: 2, kept: 0 })
    expect(startsOf(s.files[TODAY], TODAY)).toEqual({ a: lm('11:00'), b: lm('12:00'), c: lm('13:00') })
    // Before: „c” still at 13:00 – pushed to 13:15 behind blocks that are no longer there.
    expect(await spreadDays('today', r.spread!, AT)).toBe(SPREAD_CHANGED_TEXT)
    expect(startsOf(s.files[TODAY], TODAY)).toEqual({ a: lm('11:00'), b: lm('12:00'), c: lm('13:00') })
  })
})
