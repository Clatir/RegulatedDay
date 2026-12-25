/**
 * What the engine counts a day from (spec principle 10: one definition of every rule): the snapshot from the log, or –
 * before the leader wrote it (and for days to come) – the one this computer computes from the same files; the plan is
 * the snapshot with your edits. The main process (the leader's tasks) and the main window (the plan and its previews)
 * build it with this one function.
 */
import type { NamingDay } from '../blockName'
import { daySnapshotOf, isKnown, type AnyEvent, type DaySnapshot } from '../model/events'
import { LATE_WAKE_NOW, type DayFile, type LectureSeries, type PlanBlock, type Template } from '../model/plan'
import { routineCostsOf, routinesNoEnergyOf, routinesRegenAfterOf, type Routine } from '../model/routines'
import { seriesOfBlock, seriesVersionOn, type SeriesPlan } from '../model/series'
import { HOURLY_SETTINGS, settingsLackBody, settingsOn, type SettingsChange } from '../model/settings'
import { freshSteps } from '../model/steps'
import { addDays } from '../time/zone'
import { createDay, dayPlan, dayWakeMin, morningBound, movedOfTemplate, nextWakeForBedtime, snapshotEntries, type HolidayLookup } from './createDay'
import { computeDay, type DayContext, type DayState } from './day'
import { bufferRoom, isBuffer, plannedBuffers } from './decompress'
import type { DayFacts } from './facts'
import { logicalSpan } from './grid'
import { axisMoves, pushApart, withBlock } from './pushApart'
import { withSeriesOccurrences } from './series'
import { dayFrameOf, hourToSave } from './templatePermanent'
import { worsePeriodsOf } from '../model/worseDay'

export interface PlanInputs {
  changes: readonly SettingsChange[]
  templates: readonly Template[]
  lectures: readonly LectureSeries[]
  /** The series with their last days (D381, `seriesPlans`). */
  series: readonly SeriesPlan[]
  /** The routines (D512: the cost of a routine counts for its blocks – `DayContext.routineCosts`); the snapshot does not read them. */
  routines: readonly Routine[]
  /** The ids of routines whose file cannot be read now and was not read before (T1372: not known – their blocks' starts write no cost). */
  routinesUnknown?: readonly string[]
}

export interface DaySource {
  date: string
  events: readonly AnyEvent[]
  dayFile: DayFile | null
  /** The next day's file (its wake sets this day's bedtime). */
  nextFile: DayFile | null
}

/**
 * The snapshot of a day: the log's, else computed now (`fromLog` tells which). A snapshot a version without series wrote
 * gets the day's occurrences laid over it (`withSeriesOccurrences`).
 */
export function snapshotOf(inp: PlanInputs, src: DaySource, holidays: HolidayLookup, at: number | null): { snapshot: DaySnapshot; fromLog: boolean } {
  // A snapshot of an older version without the body (T1532): the body from your dated settings of the day at the instant it was made.
  const logged = daySnapshotOf(src.events, (t) => settingsOn(inp.changes, src.date, t, HOURLY_SETTINGS))
  if (logged) return { snapshot: withSourceSteps(withSeriesOccurrences(logged, inp.series, src.date, holidays), inp, src.date), fromLog: true }
  return { snapshot: createDay({ date: src.date, ...inp, dayFile: src.dayFile, holidays, at }), fromLog: false }
}

/**
 * A snapshot of the log written by a version without steps (D440, T791 – a computer not updated yet led at 04:00): its
 * blocks of the template and of the series have no field `steps`, so they take the list of their source – the template's
 * version the day was made from, the series' version of the occurrence's day – none ticked. A snapshot with the field
 * (also an empty list) is as written.
 */
function withSourceSteps(snapshot: DaySnapshot, inp: PlanInputs, date: string): DaySnapshot {
  const lacks = (b: DaySnapshot['blocks'][number]) => (b.origin === 'template' || b.origin === 'series') && b.sourceId != null && !Array.isArray((b as { steps?: unknown }).steps)
  if (!snapshot.blocks.some(lacks)) return snapshot
  const version = inp.templates.find((t) => t.id === snapshot.templateId)?.versions.find((v) => v.from === snapshot.templateFrom)
  const series = inp.series.map((p) => p.series)
  const blocks = snapshot.blocks.map((b) => {
    if (!lacks(b)) return b
    if (b.origin === 'template') return { ...b, steps: freshSteps(version?.blocks.find((x) => x.id === b.sourceId)?.steps) }
    const s = seriesOfBlock(series, b, date)
    return { ...b, steps: freshSteps(s ? seriesVersionOn(s, b.movedFrom ?? date)?.block.steps : []) }
  })
  return { ...snapshot, blocks }
}

/** A change of the day's settings (`day.snapshot`) an older version wrote without the body (≤ 1.26, T1532). */
const lacksBody = (e: AnyEvent): boolean => isKnown(e) && e.k === 'day.snapshot' && settingsLackBody(e.settings)

export function dayContextOf(inp: PlanInputs, src: DaySource, holidays: HolidayLookup, at: number): DayContext {
  const { snapshot } = snapshotOf(inp, src, holidays, at)
  const nextDate = addDays(src.date, 1)
  const base = dayPlan(snapshot, src.dayFile)
  const nextWakeMin = nextWakeForBedtime(null, src.nextFile, inp.changes, nextDate)
  const routineCosts = routineCostsOf(inp.routines, inp.routinesUnknown)
  // D712: no buffer of decompression of its own any more – the plan is the file's (a buffer a file holds is read as a block of Regeneracja).
  const plan = base
  const regenAfter = routinesRegenAfterOf(inp.routines)
  const gone = goneOf(src.dayFile)
  const byId = new Map(plan.map((b) => [b.id, b]))
  // D1119: one kept for good since the day was made is no change any more – the template has it there now, only the snapshot does not.
  const movedBlocks = movedOfTemplate(snapshot, src.dayFile).filter((id) => byId.has(id) && hourToSave(inp.templates, byId.get(id)!, plan, dayFrameOf(snapshot, src.dayFile, src.date), src.date))
  return {
    date: src.date,
    snapshot,
    plan,
    wakeMin: dayWakeMin(snapshot, src.dayFile),
    nextWakeMin,
    events: src.events,
    now: at,
    routineCosts,
    // D648: the routines not counted in the energy while their blocks are not begun in the background.
    ...(routinesNoEnergyOf(inp.routines).length ? { routinesNoEnergy: routinesNoEnergyOf(inp.routines) } : {}),
    // D711: „Regeneracja po bloku” of the routines (their blocks without one of their own).
    ...(Object.keys(regenAfter).length ? { routinesRegenAfter: regenAfter } : {}),
    // Only for a change of the day's settings an older version wrote without the body (T1532): the context goes to the helper process
    // as a copy, and the list of changes is no part of a day otherwise.
    ...(src.events.some(lacksBody) ? { changes: inp.changes } : {}),
    // „Gorszy dzień” (D587): the proposal of the boundary earlier in each period of its mark (a period taken back too, T2543).
    ...(src.dayFile?.worseDay ? { worseDays: worsePeriodsOf(src.dayFile.worseDay) } : {}),
    // D1113 (T6567): the wake was set by „Wstałem teraz” – you slept until it, also through the hours the wake moves nothing of.
    ...(src.dayFile?.asked.lateWake === LATE_WAKE_NOW ? sleptOf(morningBound(snapshot, src.dayFile), dayWakeMin(snapshot, src.dayFile)) : {}),
    // Review xhigh r4: the blocks the file takes off the day (`ritualRows` – a begun block taken off has no row of the rest not done).
    ...(gone.size ? { gone: [...gone] } : {}),
    // D1040 (T5943): the begun parked blocks whose rest went to another day – off the list „Zaparkowane” and the ritual.
    ...(src.dayFile?.restMoved ? { restMoved: Object.keys(src.dayFile.restMoved) } : {}),
    // D1051 (T5951): where the move at 04:00 took the day's parked blocks – the ritual after 04:00 keeps their rows.
    ...(src.dayFile?.carried ? { carried: src.dayFile.carried } : {}),
    // D1119: the template's blocks the day has at another hour than the template – „Zapisz godzinę na stałe w szablonie”.
    ...(movedBlocks.length ? { movedBlocks } : {})
  }
}

const sleptOf = (bound: number, wakeMin: number): Pick<DayContext, 'sleptFrom'> => (bound < wakeMin ? { sleptFrom: bound } : {})

/** The ids a day's file cancels or moves to another day. */
const goneOf = (file: DayFile | null): ReadonlySet<string> => new Set([...(file?.cancelled ?? []), ...Object.keys(file?.movedTo ?? {})])

/** A buffer of decompression the app proposes after block `source` (D708 p. 5): the buffer as „Wstaw” would put it. */
export interface BufferProposal {
  source: string
  buffer: PlanBlock
}

/** The day's buffers in the plans of `ctx` (`plannedBuffers`) – its proposals or one of them (`only`). */
const bufferPlanOf = (ctx: DayContext, changes: readonly SettingsChange[], file: DayFile | null, only?: string): readonly PlanBlock[] =>
  plannedBuffers({ date: ctx.date, snapshot: ctx.snapshot, plan: ctx.plan, nextWakeMin: ctx.nextWakeMin, events: ctx.events, routineCosts: ctx.routineCosts, changes, gone: goneOf(file), now: ctx.now, ...(ctx.routinesRegenAfter ? { routineModes: ctx.routinesRegenAfter } : {}) }, only)

/**
 * The buffers of decompression the app proposes on the day (D708 p. 5: „Bufor po „X” · Wstaw” – none puts itself in): each block that would
 * have one by the rules of before (T2450, `plannedBuffers` – its moment not passed today, a place before the next fixed block), in the plan's
 * order of the buffers; a block with a buffer written already – none.
 */
export function bufferProposals(ctx: DayContext, changes: readonly SettingsChange[], file: DayFile | null): BufferProposal[] {
  const laid = bufferPlanOf(ctx, changes, file)
  if (laid === ctx.plan) return []
  const have = new Set(ctx.plan.map((b) => b.id))
  return laid.filter((b) => isBuffer(b) && b.decompress != null && !have.has(b.id) && b.sourceId != null).map((b) => ({ source: b.sourceId!, buffer: b }))
}

/**
 * „Wstaw” of the proposal after `source` (D708 p. 5, as any insertion – D367): the buffer as the day's file takes it (yours – without the plan's
 * cost, D582: its length as laid) and the flexible blocks it moves later with their new starts (logical minutes). Null – no such proposal now.
 * `live` – today's state: the buffer's place and the starts from the forecast now (the block's real end – begun late, „Przedłuż”; `pushApart`
 * of the buffer, as every insertion), its length cut to the room before the next fixed block not running in the foreground and the bedtime
 * (`bufferRoom`, as the plan's buffers; no room – null); without it (a day to come) – from the plan's axis (`plannedBuffers`).
 */
export function insertedBuffer(ctx: DayContext, changes: readonly SettingsChange[], file: DayFile | null, source: string, live?: DayState): { buffer: PlanBlock; starts: Array<{ id: string; startMin: number }> } | null {
  const laid = bufferPlanOf(ctx, changes, file, source)
  const have = new Map(ctx.plan.map((b) => [b.id, b]))
  const buffer = laid.find((b) => isBuffer(b) && b.decompress != null && b.sourceId === source && !have.has(b.id))
  if (!buffer) return null
  // D712: an ordinary block of Regeneracja after its block („po bloku”), its way as N3 chooses one – named, coloured and counted as any.
  const { decompress: _counted, ...counted } = buffer
  const yours: PlanBlock = { ...counted, origin: 'user', name: null, sourceId: null }
  // D712: as any insertion of a block of Regeneracja on every day – its place from the day as counted (today live, another day by its plan) and the
  // blocks it moves by `pushApart` (D713: no transition after it – it is the break itself, `BlockInfo.restAfter`).
  const st = live ?? computeDay(ctx)
  const at = axisMoves(ctx, st, withBlock(ctx.plan, yours), 'forecast').get(yours.id)
  if (!at) return null
  // The room ends at the start of the first fixed block (or one waiting for „Zacznij”) in the foreground not running now – not begun, or paused
  // and coming back – that is not over at the buffer's start (one already on its place: no room, as `fixedFrom` of the forecast), and at the
  // bedtime (as the plan laid it). One running now leaves the buffer beside it (D701).
  const fixedAt = Math.min(
    ...st.forecast
      .filter((p) => !p.bg && !p.running && (p.block.fixed || p.block.waits))
      .map((p) => logicalSpan(st.grid, p.from, p.to))
      .filter((x) => x.endMin > at.startMin)
      .map((x) => x.startMin)
  )
  const until = Math.min(fixedAt, _counted?.untilMin ?? Number.POSITIVE_INFINITY)
  const length = until < at.startMin + yours.durationMin ? bufferRoom(yours.durationMin, until - at.startMin) : yours.durationMin
  if (!length) return null
  const put = length === yours.durationMin ? yours : { ...yours, durationMin: length }
  return { buffer: put, starts: pushApart(ctx, st, withBlock(ctx.plan, put), put.id, { shown: true }).map((p) => ({ id: p.id, startMin: p.startMin })) }
}

/** What names the day's blocks (`nameById`): its plan, its snapshot's entries, what each start wrote. */
export function namingOf(ctx: Pick<DayContext, 'date' | 'plan' | 'snapshot'>, facts: Pick<DayFacts, 'blocks'>): NamingDay {
  return { plan: ctx.plan, snapshotBlock: snapshotEntries(ctx.snapshot, ctx.date), planned: (id) => facts.blocks.get(id)?.planned }
}
