/**
 * D694: „Równolegle z „…”” of „Zaplanuj…” – the preview (`planningOf`, `planningOfGroup`, `plannedOf`) and the write (`planOnAxis` →
 * `planCase`, `planCases`) count a sprawa beside a block one way (oś = zapis): in the target's group at its start with its own length (the
 * block stays in front, the sprawa behind it), right after a full group (a group of sprawy: up to „Najwięcej bloków naraz” together, the
 * rest one after another), from now beside a begun group (nothing starts – no event of the log is written), nothing when it is beside it
 * already, nothing beside a buffer of decompression or a block past. Nothing is written before the click.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { dayContextOf, insertedBuffer, type PlanInputs } from '@shared/engine/context'
import { dayPlan } from '@shared/engine/createDay'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { logicalSpan } from '@shared/engine/grid'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { showCasesLine } from '@renderer/features/cases/groupActions'
import { besideGroupSuffix } from '@renderer/features/cases/besideText'
import { planningOfGroup } from '@renderer/features/cases/groupPlan'
import { planningOf, planOnAxis } from '@renderer/features/cases/planOnAxis'
import { plannedOf } from '@renderer/features/cases/planPreview'
import { drawnAfter } from '@renderer/features/today/dayPush'
import { BESIDE_REFUSED, planCase } from '@renderer/store/cases'
import { planCases } from '@renderer/store/casesGroup'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm, Scenario } from '../unit/engine/dsl'

// A day far ahead of the real clock; „now” is moved onto it (`vi.setSystemTime`) – today for the window and the write.
const D = '2099-03-02'
const data = useData.getState()
afterEach(() => {
  vi.useRealTimers()
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
})

const own = (id: string, at: string, min: number, o: { alongside?: string; task?: string; fixed?: boolean; costs?: PlanBlock['costs'] } = {}): PlanBlock =>
  planBlock({
    ...block({ id, cat: 'inne', at, min, origin: 'user', fixed: o.fixed === true }),
    ...(o.alongside ? { alongside: o.alongside } : {}),
    ...(o.task ? { task: o.task } : {}),
    ...(o.costs ? { costs: o.costs } : {})
  })
/** A day's file without its sessions (`DEFAULT_SESSIONS` – „nie”), the blocks yours. */
const fileOf = (date: string, blocks: readonly PlanBlock[], dayType?: string): RawRecord => ({
  schema: 1,
  date,
  ...(dayType ? { dayType } : {}),
  sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])),
  blocks: blocks.map((b) => ({ ...b }))
})
const task = (id: string, estimateMin: number, planned?: string): RawRecord => ({
  ...newTask(id, placeLogical(D, 300) - estimateMin, D, { title: `zadanie ${id}`, estimateMin, list: 'today' })!,
  ...(planned ? { day: D, block: planned, state: 'planned' } : {})
})
const NONE: PlanInputs = { changes: [], templates: [], lectures: [], series: [], routines: [] }

/** The day as the window counts it at `now` (the blocks in its file, no template), the log made by `run`; the clock moved there. */
function modelOf(blocks: readonly PlanBlock[], now: string, o: { run?: (s: Scenario) => void; date?: string; inputs?: PlanInputs; dayType?: string } = {}): DayModel {
  const date = o.date ?? D
  const sc = new Scenario({ date, plan: [...blocks] }).observe('07:00', null)
  o.run?.(sc)
  const raw = fileOf(date, blocks, o.dayType)
  const file = dayFileFrom(raw, date)
  const at = sc.at(now)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(at)
  const events = sc.events.filter((e) => e.t <= at)
  const ctx = dayContextOf(o.inputs ?? NONE, { date, events, dayFile: file, nextFile: null }, marketDay, at)
  const state = computeDay(ctx)
  return { date, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), data: { dayFile: raw, events }, dayFile: file, events, snapshot: ctx.snapshot } as unknown as DayModel
}

/** The folder behind the window: the day's file as the edits lay it, every edit sent, the log's begun blocks (`begun`). */
function folder(records: RawRecord[], date: string, day: RawRecord, begun: string[] = []) {
  const state = { days: { [date]: day } as Record<string, RawRecord>, sent: [] as EditEntry[][] }
  const files = (dates: string[]) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d]!]))
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => files(dates),
    caseDays: async (dates) => {
      const known = dates.filter((d) => d in state.days)
      return { files: files(known), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, begun])) }
    },
    edit: async (entries) => {
      state.sent.push(entries)
      for (const e of entries) {
        if (e.rel !== paths.day(date)) continue
        let out: unknown = state.days[date]
        for (const f of e.edits) out = setAt(out, f.path, f.value)
        state.days[date] = out as RawRecord
      }
      return entries.map(() => ({ status: 'applied' as const }))
    },
    dataView: async () => ({ status: 'open', requests: records }) as unknown as DataView,
    planPushed: async () => undefined
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { status: 'open', requests: records } as unknown as DataView, rd: rdFrom({}), requests: records.map((r) => requestFrom(r)!) })
  return state
}

/** The fields of a new block the rule sets (its id is its own in the preview and in the write). */
const placed = (b: PlanBlock | undefined) => (b ? { task: b.task, startMin: b.startMin, durationMin: b.durationMin, anchor: b.anchor, alongside: b.alongside } : null)
const writtenOf = (state: { days: Record<string, RawRecord> }, date: string, taskId: string) => dayFileFrom(state.days[date]!, date).blocks.find((b) => b.task === taskId)

/** Where the forecast of `date` with the file as written puts block `id` (logical minutes) and whether in the background – the day after the write. */
function shownAfterWrite(model: DayModel, raw: RawRecord, id: string) {
  const ctx = dayContextOf(NONE, { date: model.date, events: model.events, dayFile: dayFileFrom(raw, model.date), nextFile: null }, marketDay, model.ctx.now)
  const st = computeDay(ctx)
  const p = st.forecast.find((x) => x.block.id === id)
  return p ? { ...logicalSpan(st.grid, p.from, p.to), bg: p.bg } : null
}

describe('jedna sprawa: podgląd = zapis (D694)', () => {
  const X = own('X', '10:00', 60)
  const C = own('C', '11:00', 30)

  it('join: obok X od startu grupy, własna długość; X zostaje na pierwszym planie, sprawa w tle; C bez zmian', async () => {
    const m = modelOf([X, C], '08:00')
    const f = folder([task('t1', 30)], D, fileOf(D, [X, C]))
    const r = requestFrom(task('t1', 30))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ kind: 'join', root: 'X' })
    expect(placed(p.block)).toEqual({ task: 't1', startMin: lm('10:00'), durationMin: 30, anchor: null, alongside: 'X' })
    expect(p.pushed).toEqual([])
    // The axis draws it where the forecast puts it: at X's place.
    expect(drawnAfter(m, p.after, 'forecast').get(p.block.id)).toEqual({ startMin: lm('10:00'), endMin: lm('10:30') })
    expect(plannedOf(m, D, [r], lm('15:00'), { group: false, beside: { target: 'X', max: 3 } })).toMatchObject({ pushed: 0, beside: { refused: false, root: 'X', join: ['t1'] } })
    // Nothing written before the click (the preview only counts).
    expect(f.sent).toEqual([])
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'X', max: 3 })
    expect(res.saved).toBe(true)
    expect(res.beside).toEqual({ kind: 'join', root: 'X' })
    const w = writtenOf(f, D, 't1')
    expect(placed(w)).toEqual(placed(p.block))
    expect(shownAfterWrite(m, f.days[D]!, w!.id)).toEqual({ startMin: lm('10:00'), endMin: lm('10:30'), bg: true })
    expect(shownAfterWrite(m, f.days[D]!, 'X')?.bg).toBe(false)
    expect(dayFileFrom(f.days[D]!, D).blocks.find((b) => b.id === 'C')?.startMin).toBe(lm('11:00'))
  })

  it('full: grupa X + Y pełna (2) – sprawa zaraz po grupie, C rozsunięte; podgląd i plik te same godziny', async () => {
    const Y = own('Y', '10:00', 45, { alongside: 'X' })
    const m = modelOf([X, Y, C], '08:00')
    const r = requestFrom(task('t1', 30))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'Y', max: 2 })
    expect(p.beside).toEqual({ kind: 'full', root: 'X' })
    expect(placed(p.block)).toEqual({ task: 't1', startMin: lm('11:00'), durationMin: 30, anchor: null, alongside: null })
    expect(p.pushed.map((x) => [x.block.id, x.startMin])).toEqual([['C', lm('11:30')]])
    const f = folder([task('t1', 30)], D, fileOf(D, [X, Y, C]))
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'Y', max: 2 })
    expect(res.saved && res.moved).toBe(1)
    expect(res.beside).toEqual({ kind: 'full', root: 'X' })
    expect(placed(writtenOf(f, D, 't1'))).toEqual(placed(p.block))
    expect(dayFileFrom(f.days[D]!, D).blocks.find((b) => b.id === 'C')?.startMin).toBe(lm('11:30'))
  })

  it('cel zaczęty: obok od teraz (10:05, nie od startu z planu 11:00), czeka na „Zacznij” – zapis bez żadnego wpisu logu', async () => {
    const X11 = own('X', '11:00', 60)
    const m = modelOf([X11, C], '10:05', { run: (s) => void s.start('X', '09:30') })
    const r = requestFrom(task('t1', 30))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ kind: 'join', root: 'X' })
    expect(placed(p.block)).toMatchObject({ startMin: lm('10:05'), alongside: 'X' })
    expect(drawnAfter(m, p.after, 'forecast').get(p.block.id)).toEqual({ startMin: lm('10:05'), endMin: lm('10:35') })
    const f = folder([task('t1', 30)], D, fileOf(D, [X11, C]), ['X'])
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'X', max: 3 })
    expect(res.saved).toBe(true)
    const w = writtenOf(f, D, 't1')
    expect(placed(w)).toEqual(placed(p.block))
    // Only the day's file and the record – no start of anything (the stub has no other door: a start would throw).
    expect(f.sent.flat().map((e) => e.rel).sort()).toEqual([paths.day(D), paths.record('request', 't1')].sort())
    expect(shownAfterWrite(m, f.days[D]!, w!.id)).toEqual({ startMin: lm('10:05'), endMin: lm('10:35'), bg: true })
  })

  it('same: stary blok sprawy już w grupie X – podgląd bez cienia, zapis nic nie zmienia', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '08:00')
    const r = requestFrom(task('t1', 30, 'old'))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ kind: 'same' })
    expect(p.pushed).toEqual([])
    expect(plannedOf(m, D, [r], lm('15:00'), { group: false, beside: { target: 'X', max: 3 } })).toMatchObject({ blocks: [], pushed: 0, beside: { refused: false, same: ['t1'] } })
    const before = fileOf(D, [X, old, C])
    const f = folder([task('t1', 30, 'old')], D, before)
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'X', max: 3 })
    expect(res).toMatchObject({ saved: true, block: null, beside: { kind: 'same' } })
    expect(f.days[D]).toEqual(before)
    expect(f.sent.flat()).toEqual([])
  })

  it('już w grupie X, inna długość (wpisana 45 min): blok sprawy zostaje w grupie z nową długością – podgląd = plik, rekord bez zmian', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '08:00')
    const f = folder([task('t1', 30, 'old')], D, fileOf(D, [X, old, C]))
    const r = requestFrom(task('t1', 30, 'old'))!
    const p = planningOf(m, D, r, lm('15:00'), 45, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ kind: 'join', root: 'X' })
    expect(p.block).toMatchObject({ id: 'old', startMin: lm('10:00'), durationMin: 45, alongside: 'X' })
    expect(plannedOf(m, D, [r], lm('15:00'), { group: false, lengthMin: 45, beside: { target: 'X', max: 3 } })).toMatchObject({ beside: { refused: false, root: 'X', join: ['t1'], same: [] } })
    expect(f.sent).toEqual([])
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), 45, false, { target: 'X', max: 3 })
    expect(res).toMatchObject({ saved: true, beside: { kind: 'join', root: 'X' } })
    const mine = dayFileFrom(f.days[D]!, D).blocks.filter((b) => b.task === 't1')
    expect(mine.map((b) => ({ id: b.id, ...placed(b) }))).toEqual([{ id: 'old', ...placed(p.block) }])
    // Only the day's file: the record says „zaplanowane” in the same block.
    expect(f.sent.flat().map((e) => e.rel)).toEqual([paths.day(D)])
    expect(shownAfterWrite(m, f.days[D]!, 'old')).toEqual({ startMin: lm('10:00'), endMin: lm('10:45'), bg: true })
  })

  it('odmowa: blok miniony (skończony; niezaczęty po swoim czasie; dzień miniony) – podgląd „refused”, zapis nic nie pisze', async () => {
    const F = own('F', '08:00', 60, { fixed: true })
    const m = modelOf([X, F, C], '11:30', { run: (s) => void s.ran('X', '10:00', '11:00') })
    const r = requestFrom(task('t1', 30))!
    for (const target of ['X', 'F']) {
      const p = planningOf(m, D, r, lm('15:00'), undefined, { target, max: 3 })
      expect(p.beside).toEqual({ kind: 'refused' })
      expect(plannedOf(m, D, [r], lm('15:00'), { group: false, beside: { target, max: 3 } })).toMatchObject({ blocks: [], beside: { refused: true } })
    }
    // C (not begun, still to come) – a place beside it.
    expect(planningOf(m, D, r, lm('15:00'), undefined, { target: 'C', max: 3 }).beside).toEqual({ kind: 'join', root: 'C' })
    // A day gone by: every block is history.
    expect(planningOf(m, addDays(D, 1), r, lm('15:00'), undefined, { target: 'C', max: 3 }).beside).toEqual({ kind: 'refused' })
    const f = folder([task('t1', 30)], D, fileOf(D, [X, F, C]))
    const spec = planningOf(m, D, r, lm('15:00'), undefined, { target: 'X', max: 3 }).spec!
    const res = await planCase('t1', D, lm('15:00'), { push: { blocks: [], planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: spec })
    expect(res).toMatchObject({ saved: false, error: BESIDE_REFUSED })
    expect(f.sent.flat()).toEqual([])
  })

  it('przegląd: stary blok sprawy w grupie skończonego X, inna długość – odmowa w podglądzie i w zapisie, blok bez zmian', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '11:30', { run: (s) => void s.ran('X', '10:00', '11:00') })
    const r = requestFrom(task('t1', 30, 'old'))!
    const p = planningOf(m, D, r, lm('15:00'), 45, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ kind: 'refused' })
    expect(plannedOf(m, D, [r], lm('15:00'), { group: false, lengthMin: 45, beside: { target: 'X', max: 3 } })).toMatchObject({ blocks: [], beside: { refused: true } })
    const before = fileOf(D, [X, old, C])
    const f = folder([task('t1', 30, 'old')], D, before)
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), 45, false, { target: 'X', max: 3 })
    expect(res).toMatchObject({ saved: false, error: BESIDE_REFUSED })
    expect(f.days[D]).toEqual(before)
  })

  it('przegląd: grupa zaczęta przez blok obok (Y), nie cel ani pierwszy – sprawa obok od teraz, podgląd = plik', async () => {
    const X11 = own('X', '11:00', 60)
    const Y = own('Y', '11:00', 30, { alongside: 'X' })
    const m = modelOf([X11, Y, C], '10:20', { run: (s) => void s.start('Y', '10:00') })
    const r = requestFrom(task('t1', 30))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'X', max: 3 })
    expect(placed(p.block)).toMatchObject({ startMin: lm('10:20'), alongside: 'X' })
    const f = folder([task('t1', 30)], D, fileOf(D, [X11, Y, C]), ['Y'])
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'X', max: 3 })
    expect(res.saved).toBe(true)
    expect(placed(writtenOf(f, D, 't1'))).toEqual(placed(p.block))
  })

  it('odmowa: bufor dekompresji – w podglądzie i w zapisie', async () => {
    const SAT = '2026-10-31'
    const inputs: PlanInputs = { ...NONE, changes: [{ id: 'c1', from: '2026-10-01', at: null, made: 1, patch: { decompress: { on: true } } }] }
    const meet = own('meet', '10:00', 90, { costs: { head: 0, emotions: 4, senses: 0, body: 0 } })
    // D708 p. 5: no buffer lays itself – the one after „meet” is in the day once put in („Wstaw” writes it in the day's file).
    const proposed = modelOf([meet], '08:00', { date: SAT, inputs, dayType: 'weekend' })
    const put = insertedBuffer(proposed.ctx, inputs.changes, proposed.dayFile, 'meet')!.buffer
    const m = modelOf([meet, put], '08:00', { date: SAT, inputs, dayType: 'weekend' })
    const buffer = m.ctx.plan.find((b) => b.origin === 'decompress')
    expect(buffer).toBeDefined()
    const r = { ...requestFrom(task('t1', 30))!, day: null, block: null }
    const p = planningOf(m, SAT, r, lm('15:00'), undefined, { target: buffer!.id, max: 3 })
    expect(p.beside).toEqual({ kind: 'refused' })
    const f = folder([task('t1', 30)], SAT, fileOf(SAT, [meet, put], 'weekend'))
    const res = await planCase('t1', SAT, lm('15:00'), { push: { blocks: [], planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(res).toMatchObject({ saved: false, error: BESIDE_REFUSED })
    expect(f.sent.flat()).toEqual([])
  })
})

describe('grupa spraw: podgląd = zapis (D694)', () => {
  const X = own('X', '10:00', 60)
  const C = own('C', '12:00', 30)
  const records = () => [task('t1', 90), task('t2', 15), task('t3', 30)]

  it('do limitu w grupie (t1 obok X), reszta po grupie jedna po drugiej (t2 11:30, t3 11:45) – te same godziny w pliku', async () => {
    const m = modelOf([X, C], '08:00')
    const rs = records().map((x) => requestFrom(x)!)
    const p = planningOfGroup(m, D, rs, lm('15:00'), false, { target: 'X', max: 2 })
    expect(p.beside).toEqual({ refused: false, root: 'X', join: ['t1'], full: ['t2', 't3'], same: [] })
    expect(p.blocks.map(placed)).toEqual([
      { task: 't1', startMin: lm('10:00'), durationMin: 90, anchor: null, alongside: 'X' },
      { task: 't2', startMin: lm('11:30'), durationMin: 15, anchor: null, alongside: null },
      { task: 't3', startMin: lm('11:45'), durationMin: 30, anchor: null, alongside: null }
    ])
    expect(plannedOf(m, D, rs, lm('15:00'), { group: true, beside: { target: 'X', max: 2 } })?.beside).toEqual(p.beside)
    const f = folder(records(), D, fileOf(D, [X, C]))
    const r = await planCases(['t1', 't2', 't3'], D, lm('15:00'), { push: { blocks: p.pushed, planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r.saved).toBe(true)
    expect(r.beside).toEqual({ root: 'X', join: ['t1'], full: ['t2', 't3'] })
    expect(['t1', 't2', 't3'].map((id) => placed(writtenOf(f, D, id)))).toEqual(p.blocks.map(placed))
  })

  it('grupa zaczęta: obok od teraz – podgląd i plik', async () => {
    const m = modelOf([X, C], '10:20', { run: (s) => void s.start('X', '10:00') })
    const rs = records().slice(0, 2).map((x) => requestFrom(x)!)
    const p = planningOfGroup(m, D, rs, lm('15:00'), false, { target: 'X', max: 3 })
    expect(p.blocks.map((b) => [b.task, b.startMin, b.alongside])).toEqual([
      ['t1', lm('10:20'), 'X'],
      ['t2', lm('10:20'), 'X']
    ])
    const f = folder(records(), D, fileOf(D, [X, C]), ['X'])
    const r = await planCases(['t1', 't2'], D, lm('15:00'), { push: { blocks: p.pushed, planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r.saved).toBe(true)
    expect(['t1', 't2'].map((id) => placed(writtenOf(f, D, id)))).toEqual(p.blocks.map(placed))
    expect(f.sent.flat().every((e) => e.rel === paths.day(D) || e.rel.startsWith('requests/'))).toBe(true)
  })

  it('same w grupie: sprawa już obok X zostaje („bez zmiany”), liczy się do limitu; reszta jak zwykle', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '08:00')
    const recs = [task('t1', 30, 'old'), task('t2', 15), task('t3', 30)]
    const rs = recs.map((x) => requestFrom(x)!)
    const p = planningOfGroup(m, D, rs, lm('15:00'), false, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ refused: false, root: 'X', join: ['t2'], full: ['t3'], same: ['t1'] })
    const f = folder(recs, D, fileOf(D, [X, old, C]))
    const r = await planCases(['t1', 't2', 't3'], D, lm('15:00'), { push: { blocks: p.pushed, planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r.saved).toBe(true)
    expect(r.skipped).toEqual([{ id: 't1', reason: 'bez zmiany' }])
    expect(r.beside).toEqual({ root: 'X', join: ['t2'], full: ['t3'] })
    const after = dayFileFrom(f.days[D]!, D).blocks
    expect(after.find((b) => b.id === 'old')).toMatchObject({ alongside: 'X' })
    expect(['t2', 't3'].map((id) => placed(writtenOf(f, D, id)))).toEqual(p.blocks.map(placed))
  })

  it('sprawa przy X z inną długością (szacunek 75, blok 30): zostaje w grupie z nową długością, nie „bez zmiany”; koniec grupy liczy nową', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '08:00')
    const recs = [task('t1', 75, 'old'), task('t2', 15), task('t3', 30)]
    const rs = recs.map((x) => requestFrom(x)!)
    const p = planningOfGroup(m, D, rs, lm('15:00'), false, { target: 'X', max: 3 })
    expect(p.beside).toEqual({ refused: false, root: 'X', join: ['t1', 't2'], full: ['t3'], same: [] })
    expect(p.blocks.map((b) => [b.id === 'old' ? 'old' : 'new', ...Object.values(placed(b)!)])).toEqual([
      ['old', 't1', lm('10:00'), 75, null, 'X'],
      ['new', 't2', lm('10:00'), 15, null, 'X'],
      ['new', 't3', lm('11:15'), 30, null, null]
    ])
    const f = folder(recs, D, fileOf(D, [X, old, C]))
    const r = await planCases(['t1', 't2', 't3'], D, lm('15:00'), { push: { blocks: p.pushed, planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r.saved).toBe(true)
    expect(r.skipped).toEqual([])
    expect(r.beside).toEqual({ root: 'X', join: ['t1', 't2'], full: ['t3'] })
    expect(writtenOf(f, D, 't1')?.id).toBe('old')
    expect(['t1', 't2', 't3'].map((id) => placed(writtenOf(f, D, id)))).toEqual(p.blocks.map(placed))
  })

  it('przegląd: sprawa przy skończonym X z inną długością – cała grupa odmówiona (podgląd i zapis)', async () => {
    const old = own('old', '10:00', 30, { alongside: 'X', task: 't1' })
    const m = modelOf([X, old, C], '11:30', { run: (s) => void s.ran('X', '10:00', '11:00') })
    // Only the sprawa beside X (a new one would be refused by `besidePlace` anyway).
    const recs = [task('t1', 75, 'old')]
    const p = planningOfGroup(m, D, recs.map((x) => requestFrom(x)!), lm('15:00'), false, { target: 'X', max: 3 })
    expect(p.beside?.refused).toBe(true)
    expect(p.blocks).toEqual([])
    const before = fileOf(D, [X, old, C])
    const f = folder(recs, D, before)
    const r = await planCases(['t1'], D, lm('15:00'), { push: { blocks: [], planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r).toMatchObject({ saved: false, error: BESIDE_REFUSED })
    expect(f.days[D]).toEqual(before)
  })

  it('odmowa celu (miniony) – podgląd bez bloków, zapis nic nie pisze', async () => {
    const m = modelOf([X, C], '11:30', { run: (s) => void s.ran('X', '10:00', '11:00') })
    const rs = records().map((x) => requestFrom(x)!)
    const p = planningOfGroup(m, D, rs, lm('15:00'), false, { target: 'X', max: 3 })
    expect(p.beside?.refused).toBe(true)
    expect(p.blocks).toEqual([])
    const f = folder(records(), D, fileOf(D, [X, C]))
    const r = await planCases(['t1', 't2', 't3'], D, lm('15:00'), { push: { blocks: [], planOf: (file) => dayPlan(m.ctx.snapshot, file) }, beside: p.spec! })
    expect(r).toMatchObject({ saved: false, error: BESIDE_REFUSED, changed: 0 })
    expect(f.sent.flat()).toEqual([])
  })
})

describe('D694 × D701: „obok” po pełnej grupie na stałym – jeden dymek / jedna linia z „nakłada się na stały”', () => {
  // X + Y – a full group (2), a fixed block F right after it: a sprawa beside Y stands right after the group, on F (D701 – beside it).
  const X = own('X', '10:00', 60)
  const Y = own('Y', '10:00', 45, { alongside: 'X' })
  const F = own('F', '11:00', 60, { fixed: true })
  const C2 = own('C', '12:00', 30)

  it('jedna sprawa: fixedAt 11:00 i jeden dymek „Zaplanowano „…” po „…” – Najwyżej 2 bloki naraz · nakłada się na stały (11:00)”', async () => {
    const m = modelOf([X, Y, F], '08:00')
    const r = requestFrom(task('t1', 30))!
    const p = planningOf(m, D, r, lm('15:00'), undefined, { target: 'Y', max: 2 })
    expect(p.beside).toEqual({ kind: 'full', root: 'X' })
    expect(p.block.startMin).toBe(lm('11:00'))
    expect(p.fixedAt).toBe(lm('11:00'))
    // In its group (beside X, also fixed) – no overlap of its own.
    const Xf = own('X', '10:00', 60, { fixed: true })
    expect(planningOf(modelOf([Xf, C2], '08:00'), D, r, lm('15:00'), undefined, { target: 'X', max: 3 }).fixedAt).toBeNull()
    folder([task('t1', 30)], D, fileOf(D, [X, Y, F]))
    const res = await planOnAxis(m, D, r, 'zadanie t1', lm('15:00'), undefined, false, { target: 'Y', max: 2 })
    expect(res.saved).toBe(true)
    const toasts = useUi.getState().toasts.map((t) => t.text)
    expect(toasts).toHaveLength(1)
    expect(toasts[0]).toMatch(/^Zaplanowano „zadanie t1” po „.+” – Najwyżej 2 bloki naraz · nakłada się na stały \(11:00\)$/)
  })

  it('grupa spraw: fixedAt 11:00; linia „Zaplanowano 2 sprawy: 1 równolegle z „Y”, 1 po „Y” – Najwyżej 3 bloki naraz · nakłada się na stały (11:00)”', () => {
    const m = modelOf([X, Y, F], '08:00')
    const p = planningOfGroup(m, D, [task('t1', 30), task('t2', 30)].map((x) => requestFrom(x)!), lm('15:00'), false, { target: 'Y', max: 3 })
    expect(p.beside).toMatchObject({ join: ['t1'], full: ['t2'] })
    expect(p.fixedAt).toBe(lm('11:00'))
    showCasesLine('cases', 'Zaplanowano', { saved: true, changed: 2, skipped: [], undo: [], fixedAt: p.fixedAt }, null, besideGroupSuffix(p.beside!, 'Y', 3))
    expect(useGroupLine.getState().lines.cases?.text).toBe('Zaplanowano 2 sprawy: 1 równolegle z „Y”, 1 po „Y” – Najwyżej 3 bloki naraz · nakłada się na stały (11:00)')
    useGroupLine.setState({ lines: {} })
  })
})
