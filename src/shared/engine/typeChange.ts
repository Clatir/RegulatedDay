/**
 * A change of the day's type during the day (spec „Zmiana typu w trakcie dnia”). Blocks that passed stay; nothing changes
 * without your acceptance: the app proposes parking the future flexible work blocks, asks about the fixed blocks one by
 * one (keep or cancel) and proposes returning the accepted requests to the queue. A switch to a type with a later maximum
 * shows the energy now, the type planned in the morning, the change of the minimum of regeneration and the blocks of the
 * new type missing for the rest of the day (sessions of the layer, blocks parked by an earlier switch), each with its
 * cost, checked only without one.
 *
 * In the main window the switch is one dialog: the second snapshot, the parks and cancels, the new boundary and the
 * added blocks all take effect at its confirmation (T-decision: the instant of the choice is the instant of the change,
 * so no minute of work falls between them to be classified again).
 */
import { deepEqual } from '../data/merge'
import { derivedId } from '../model/ids'
import type { PoolValues } from '../model/categories'
import { compareEvents, isKnown, RULES_VERSION, type AnyEvent } from '../model/events'
import type { DayFile, PlanBlock } from '../model/plan'
import type { DayTypeId, RulesSettings } from '../model/settings'
import { logicalDayOf } from '../time/day'
import { weekday } from '../time/zone'
import { isBoundaryWork } from './blocks'
import { sessionBlock } from './createDay'
import { computeDay, settingsAtMinute, type DayContext, type DayState } from './day'
import { exchangeCost } from './exchange'
import { isRunning, lastRunEnd } from './facts'
import { atOf, idxOfLogical } from './grid'
import type { TimerDraft } from './timer'

export interface TypeChangeInput {
  ctx: DayContext
  state: DayState
  /** The pools now (shown with a switch to a later maximum), null when energy is unknown or off. */
  energyNow: PoolValues | null
  to: DayTypeId
  /**
   * The settings in force at the switch (with this day's changes „od dziś”), with the sessions of the new type's template
   * (`daySettings`, D511).
   */
  settings: RulesSettings
  /** „Dodaj bloki typu …” later in the day: the missing blocks of the type, whatever its maximum. */
  withAdd?: boolean
  /** The day's file (your changes of the day) – a session a change of type put there leaves it when the new type has none (T1415). */
  dayFile?: DayFile | null
}

export interface AddCandidate {
  block: PlanBlock
  /** Minutes beyond the boundary it would bring where it would land (sessions of the layer move the maximum: 0). */
  costMin: number
  checked: boolean
  /** A session of the layer (added by its answer „tak” for the day). */
  session: string | null
}

export interface TypeChangePlan {
  from: DayTypeId
  to: DayTypeId
  /** The type the day was planned with in the morning (its snapshot). */
  morningType: DayTypeId
  laterMax: boolean
  oldMaxMin: number
  newMaxMin: number
  /** Future flexible work blocks (proposed to park). */
  park: PlanBlock[]
  /** Future fixed blocks (each: keep or cancel). */
  fixed: PlanBlock[]
  /** Future blocks of requests from the queue (proposed to return them). */
  requests: PlanBlock[]
  /** A switch to a later maximum: the blocks of the new type missing in the plan. */
  add: AddCandidate[]
  minRegen: { before: number; after: number }
  energy: PoolValues | null
}

export interface TypeChangeChoice {
  park: readonly string[]
  cancel: readonly string[]
  returnRequests: readonly string[]
  add: readonly string[]
}

export interface TypeChangeResult {
  /** Events of the day's log, in order (drafts: kind, day and fields). */
  events: Array<Record<string, unknown>>
  /** Blocks to put into the day's file. */
  blocks: PlanBlock[]
  /** Blocks to take out of the day's file (a session of the type before the change, the new type without it – T1415). */
  drop: string[]
  /** Sessions of the layer answered „tak” for the day. */
  sessionsYes: string[]
  /** Blocks whose requests go back to the queue (the block leaves the plan with them). */
  requestBlocks: PlanBlock[]
  /** The new boundary when the approved one changes (index), for „Cofnij”. */
  boundary: { before: number; after: number } | null
}

const future = (s: DayState) => s.forecast.filter((p) => !p.running && p.from >= s.now && p.block.inPlan)

function notBegun(s: DayState, id: string): boolean {
  const f = s.facts.blocks.get(id)
  return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
}

/** A snapshot event as the engine would read it (for counting what the switch makes of the day). */
function simSnapshot(ctx: DayContext, at: number, to: DayTypeId, settings: RulesSettings, max: number | null, minRegen: number | null): AnyEvent {
  return { id: 'sim-type', c: '~sim', n: 0, t: at, l: at, v: RULES_VERSION, day: ctx.date, dom: 'timer', k: 'day.snapshot', at, dayType: to, settings, reason: 'type', max, minRegen } as AnyEvent
}

function simPark(ctx: DayContext, at: number, ids: readonly string[], kind: 'block.park' | 'block.cancel', n0: number): AnyEvent[] {
  return ids.map((block, i) => ({ id: `sim-${kind}-${i}`, c: '~sim', n: n0 + i, t: at, l: at, v: RULES_VERSION, day: ctx.date, dom: 'timer', k: kind, block, at, rule: 'type' }) as AnyEvent)
}

/** The block a session of `settings` makes on the day for `type` (its template's, the layer's by the type's answer), null – none. */
function givenBlock(ctx: DayContext, settings: RulesSettings, type: string, sessionId: string): PlanBlock | null {
  const def = settings.sessions.find((d) => d.id === sessionId)
  if (!def) return null
  const layer = settings.dayTypes[type as DayTypeId]?.sessions[weekday(ctx.date) - 1] ?? 'no'
  if (!def.block && layer === 'no') return null
  return sessionBlock(def, ctx.date, ctx.snapshot.holidays)
}

/** The blocks of the new type missing for the rest of the day (a switch to a later maximum). */
function missingBlocks(inp: TypeChangeInput): Array<{ block: PlanBlock; session: string | null; ask: boolean }> {
  const { ctx, state, to, settings } = inp
  const date = ctx.date
  const out: Array<{ block: PlanBlock; session: string | null; ask: boolean }> = []
  const nowMin = state.now
  // Sessions of the new type on this weekday – its template's (D511, „pytaj” unchecked) and the layer's (asked ones
  // unchecked). One the plan has by its id is not missing (T1415): a change of type moves it to the new type's place by itself
  // (`sessionMoves`).
  const layer = settings.dayTypes[to].sessions[weekday(date) - 1] ?? 'no'
  for (const def of settings.sessions) {
    if (!def.block && layer === 'no') continue
    const b = sessionBlock(def, date, ctx.snapshot.holidays)
    if (!b || ctx.plan.some((x) => x.id === b.id)) continue
    if (idxOfLogical(state.grid, b.startMin! + b.durationMin) <= nowMin) continue
    // Into the day's file (when „tak” alone does not bring it) as placed by the type (T1451).
    out.push({ block: { ...b, byType: to }, session: def.id, ask: def.ask ?? layer === 'ask' })
  }
  // Blocks parked today by an earlier switch: back as copies (the parked one stays parked in the log).
  for (const [id, f] of state.facts.blocks) {
    if (f.parkedAt == null || f.goneRule !== 'type') continue
    const b = ctx.plan.find((x) => x.id === id)
    if (!b || b.startMin == null || idxOfLogical(state.grid, b.startMin + b.durationMin) <= nowMin) continue
    out.push({ block: { ...b, id: derivedId(date, 'back', id) }, session: null, ask: false })
  }
  return out
}

export function planTypeChange(inp: TypeChangeInput): TypeChangePlan {
  const { ctx, state, to, settings } = inp
  const now = settingsAtMinute(ctx.snapshot, state.facts, state.now + 1)
  const from = now.dayType as DayTypeId
  const oldMaxMin = now.params.maxMin
  const newMaxMin = settings.dayTypes[to].maxMin
  const laterMax = newMaxMin > oldMaxMin
  const fut = future(state).filter((p) => notBegun(state, p.block.id))
  const planOf = (id: string) => ctx.plan.find((b) => b.id === id)
  const park = fut.filter((p) => isBoundaryWork(p.block) && !p.block.fixed && !p.block.waits).map((p) => planOf(p.block.id)).filter((b): b is PlanBlock => !!b)
  const fixed = fut.filter((p) => p.block.fixed || (p.block.waits && p.block.start != null)).map((p) => planOf(p.block.id)).filter((b): b is PlanBlock => !!b)
  const requests = fut.map((p) => planOf(p.block.id)).filter((b): b is PlanBlock => !!b && b.requests.length > 0)
  const before = lastTypeMin(state) ?? now.params.minRegenMin
  const after = to === 'regeneracyjny' ? regenMinimum(inp, before, park.map((b) => b.id)) : settings.dayTypes[to].minRegenMin
  let add: AddCandidate[] = []
  if (laterMax || inp.withAdd) {
    const at = atOf(state.grid, state.now)
    const simCtx: DayContext = { ...ctx, events: [...ctx.events, simSnapshot(ctx, at, to, settings, atOf(state.grid, idxOfLogical(state.grid, newMaxMin)), null)] }
    const simState = computeDay(simCtx)
    add = missingBlocks(inp).map((m) => {
      const costMin = m.session ? 0 : exchangeCost(simCtx, simState, m.block).beyondMin
      return { block: m.block, costMin, checked: !m.ask && costMin === 0, session: m.session }
    })
  }
  return { from, to, morningType: ctx.snapshot.dayType, laterMax, oldMaxMin, newMaxMin, park, fixed, requests, add, minRegen: { before, after }, energy: inp.energyNow }
}

/** The minimum a change of type fixed today (the last one), null when none did. */
function lastTypeMin(state: DayState): number | null {
  return [...state.facts.snapshots].reverse().find((s) => s.reason === 'type')?.minRegen ?? null
}

/**
 * The minimum of regeneration from a switch to a regeneration day (spec): the larger of the minimum in force before and
 * the smaller of the regeneration day's minimum and the regeneration that can still be collected – collected so far plus
 * what the plan makes regeneration until the bedtime, counted once, at the switch.
 */
function regenMinimum(inp: TypeChangeInput, before: number, parked: readonly string[]): number {
  const { ctx, state, settings } = inp
  const at = atOf(state.grid, state.now)
  const sim = computeDay({ ...ctx, events: [...ctx.events, simSnapshot(ctx, at, 'regeneracyjny', settings, null, null), ...simPark(ctx, at, parked, 'block.park', 1)] })
  let toCome = 0
  for (let k = sim.now; k < Math.min(sim.rest.length, sim.bedtime.forecast); k++) if (sim.rest[k]) toCome++
  const collectible = sim.regen.towardMinMin + toCome
  return Math.max(before, Math.min(settings.dayTypes.regeneracyjny.minRegenMin, collectible))
}

/**
 * The sessions of the plan a change of type moves by itself (T1415): a future one, not begun and not cancelled now, that stands
 * where its session is in the settings in force (hour, length and category – a session you moved stays yours; one an answer
 * „tak” brought too, whatever the layer of the type says – T1459) follows the type:
 * - the new type gives it elsewhere: there, into the day's file, with what you changed on it today (`placedAs`), marked as
 *   placed by the type (`byType`, T1451) – unless that place is over already: then it stays (T1452, as `missingBlocks` skips
 *   a session gone by);
 * - the new type gives none: one the day's file holds by a change of type (`byType`) goes back – to the morning's place (its
 *   snapshot's) with your changes of the day, out of the file when it is the morning's as it was, out of it when the morning
 *   had none; the morning's place over – it stays. Your own block of a session (no mark) and the snapshot's stay (keep /
 *   cancel as every fixed block).
 */
function sessionMoves(inp: TypeChangeInput, cancel: readonly string[]): { put: PlanBlock[]; drop: string[] } {
  const { ctx, state, to, settings } = inp
  const now = settingsAtMinute(ctx.snapshot, state.facts, state.now + 1)
  const over = (b: PlanBlock) => b.startMin == null || idxOfLogical(state.grid, b.startMin + b.durationMin) <= state.now
  const put: PlanBlock[] = []
  const drop: string[] = []
  for (const b of ctx.plan) {
    if (b.origin !== 'session' || !b.sourceId || b.startMin == null || cancel.includes(b.id) || !notBegun(state, b.id) || over(b)) continue
    const def = now.settings.sessions.find((d) => d.id === b.sourceId)
    const was = def ? sessionBlock(def, ctx.date, ctx.snapshot.holidays) : null
    if (!was || !samePlace(b, was)) continue
    const next = givenBlock(ctx, settings, to, b.sourceId)
    if (next) {
      if (!samePlace(b, next) && !over(next)) put.push({ ...placedAs(b, next), byType: to })
      continue
    }
    if (!inp.dayFile?.blocks.some((x) => x.id === b.id && x.byType)) continue
    const morning = ctx.snapshot.blocks.find((x) => x.id === b.id)
    if (!morning) {
      drop.push(b.id)
      continue
    }
    if (over(morning)) continue
    const { byType: _t, ...back } = placedAs(b, morning)
    if (deepEqual(back, morning)) drop.push(b.id)
    else put.push(back)
  }
  return { put, drop }
}

/** The plan with `blocks` in place of its blocks of the same ids and without `drop` (the snapshot's of that id comes back). */
function planWith(ctx: DayContext, blocks: readonly PlanBlock[], drop: readonly string[] = [], without: readonly string[] = []): PlanBlock[] {
  const ids = new Set([...blocks.map((b) => b.id), ...drop, ...without])
  const back = drop.map((id) => ctx.snapshot.blocks.find((b) => b.id === id)).filter((b): b is PlanBlock => !!b)
  return [...ctx.plan.filter((b) => !ids.has(b.id)), ...back, ...blocks]
}

export function applyTypeChange(inp: TypeChangeInput, plan: TypeChangePlan, choice: TypeChangeChoice): TypeChangeResult {
  const { ctx, state, to, settings } = inp
  const g = state.grid
  const at = atOf(g, state.now)
  const day = ctx.date
  const buffer = settings.boundaryBufferMin
  const events: Array<Record<string, unknown>> = []
  const added = plan.add.filter((a) => choice.add.includes(a.block.id))
  // The sessions of the plan that follow the type move with it (T1415): put where the new type has them, or out of the file.
  const moves = sessionMoves(inp, choice.cancel)
  const blocks = [...added.filter((a) => !byAnswer(ctx, a)).map((a) => a.block), ...moves.put]
  const sessionsYes = added.filter((a) => a.session).map((a) => a.session!)
  const requestBlocks = plan.requests.filter((b) => choice.returnRequests.includes(b.id))
  const parked = plan.park.filter((b) => choice.park.includes(b.id)).map((b) => b.id)
  const cancelled = plan.fixed.filter((b) => choice.cancel.includes(b.id)).map((b) => b.id)
  for (const block of parked) events.push({ k: 'block.park', day, block, at, rule: 'type' })
  for (const block of cancelled) events.push({ k: 'block.cancel', day, block, at, rule: 'type' })

  // The maximum from now: the new type's; on a switch to an earlier (or the same) one the running work block and the
  // kept fixed work blocks move it to their end plus the buffer, never beyond the maximum before the switch – a session the
  // switch moves at its new place (one out of the file at the snapshot's, if it has one).
  const oldMax = state.boundary.max
  let max = idxOfLogical(g, plan.newMaxMin)
  if (!plan.laterMax) {
    const moved = new Map<string, PlanBlock | undefined>([...moves.put.map((b) => [b.id, b] as const), ...moves.drop.map((id) => [id, ctx.snapshot.blocks.find((b) => b.id === id)] as const)])
    let ext = Number.NEGATIVE_INFINITY
    for (const p of state.forecast) {
      if (!isBoundaryWork(p.block)) continue
      const kept = p.running || (p.block.fixed && !cancelled.includes(p.block.id) && notBegun(state, p.block.id) && p.from >= state.now)
      if (!kept) continue
      if (!p.running && moved.has(p.block.id)) {
        const b = moved.get(p.block.id)
        if (b?.startMin != null) ext = Math.max(ext, idxOfLogical(g, b.startMin + b.durationMin) + buffer)
        continue
      }
      ext = Math.max(ext, p.to + buffer)
    }
    max = Math.max(max, Math.min(oldMax, ext))
  }
  const minRegen = to === 'regeneracyjny' ? plan.minRegen.after : null
  events.push({ k: 'day.snapshot', day, at, dayType: to, reason: 'type', max: atOf(g, max), minRegen })

  // The boundary: an approved one is kept within the new maximum (not before now); on a switch to a later maximum it is
  // counted again as the new type's proposal, no further than the boundary this type already had today, and approved
  // at once (without cost and without an exception). Not approved: it stays a proposal of the engine.
  let boundary: TypeChangeResult['boundary'] = null
  const approved = state.boundary.approved
  if (approved != null) {
    let next: number
    if (!plan.laterMax) next = Math.max(state.now, Math.min(approved, max))
    else {
      const simEvents: AnyEvent[] = [...ctx.events, ...simPark(ctx, at, parked, 'block.park', 1), ...simPark(ctx, at, cancelled, 'block.cancel', 100), simSnapshot(ctx, at, to, settings, atOf(g, max), minRegen)]
      // In place of the blocks of the same ids (T1415): a moved session is counted once.
      const simPlan = planWith(ctx, blocks, moves.drop, requestBlocks.map((b) => b.id))
      const sim = computeDay({ ...ctx, plan: simPlan, events: simEvents, now: at + 60_000 })
      next = Math.max(state.now, sim.boundary.proposal ?? approved)
      const cap = morningBoundary(state, to, ctx.snapshot.dayType)
      if (cap != null) next = Math.min(next, cap)
    }
    if (next !== approved) {
      events.push({ k: 'boundary.approve', day, at, boundary: atOf(g, next), auto: false })
      boundary = { before: approved, after: next }
    }
  }

  // A switch to a regeneration day confirms the end of work (spec: the real end of the last work block) when no work
  // block runs and none stays.
  if (to === 'regeneracyjny') {
    const runningWork = state.forecast.some((p) => p.running && isBoundaryWork(p.block))
    const staying = state.forecast.some((p) => !p.running && isBoundaryWork(p.block) && p.from >= state.now && !parked.includes(p.block.id) && !cancelled.includes(p.block.id) && notBegun(state, p.block.id))
    let lastEnd: number | null = null
    for (const b of state.blocks) {
      if (!isBoundaryWork(b)) continue
      const f = state.facts.blocks.get(b.id)
      const stop = f ? lastRunEnd(f) : null
      if (stop != null) lastEnd = Math.max(lastEnd ?? 0, stop)
    }
    if (!runningWork && !staying && lastEnd != null) {
      events.push({ k: 'work.end', day, at, end: atOf(g, lastEnd) })
      // A paused work block ends there, not done – as „Koniec pracy” ends it.
      for (const b of state.blocks) {
        const f = state.facts.blocks.get(b.id)
        if (isBoundaryWork(b) && !b.fixed && !b.rules.afterWorkAsProject && f?.startedAt != null && f.endedAt == null && !isRunning(f)) events.push({ k: 'block.end', day, block: b.id, at, done: false, rule: 'type' })
      }
    }
  }
  return { events, blocks, drop: moves.drop, sessionsYes, requestBlocks, boundary }
}

/**
 * „Dodaj bloki typu …” later in the day (spec): the chosen missing blocks of the day's type now; an approved boundary is
 * counted again as that type's proposal with them, without cost, no further than the boundary the type already had.
 */
export function addTypeBlocks(inp: TypeChangeInput, plan: TypeChangePlan, add: readonly string[]): TypeChangeResult {
  const { ctx, state } = inp
  const g = state.grid
  const at = atOf(g, state.now)
  const added = plan.add.filter((a) => add.includes(a.block.id))
  const blocks = added.filter((a) => !byAnswer(ctx, a)).map((a) => a.block)
  const sessionsYes = added.filter((a) => a.session).map((a) => a.session!)
  const events: Array<Record<string, unknown>> = []
  let boundary: TypeChangeResult['boundary'] = null
  const approved = state.boundary.approved
  if (approved != null && added.length) {
    const sessions = added.filter((a) => byAnswer(ctx, a)).map((a) => a.block)
    const sim = computeDay({ ...ctx, plan: planWith(ctx, [...blocks, ...sessions]), now: at + 60_000 })
    let next = Math.max(state.now, sim.boundary.proposal ?? approved)
    const cap = morningBoundary(state, inp.to, ctx.snapshot.dayType)
    if (cap != null) next = Math.min(next, cap)
    if (next !== approved) {
      events.push({ k: 'boundary.approve', day: ctx.date, at, boundary: atOf(g, next), auto: false })
      boundary = { before: approved, after: next }
    }
  }
  return { events, blocks, drop: [], sessionsYes, requestBlocks: [], boundary }
}

/**
 * A session the answer „tak” brings to the day by itself: one of the day's snapshot (`dayPlan`) that makes the very same
 * block. One of the new type's template only, or kept there otherwise (D511 – another hour, category, name), goes into the
 * day's file as a block, with its answer – the file's block wins over the snapshot's of the same id.
 */
function byAnswer(ctx: DayContext, a: AddCandidate): boolean {
  if (a.session == null) return false
  const def = ctx.snapshot.settings.sessions.find((d) => d.id === a.session)
  const own = def ? sessionBlock(def, ctx.date, ctx.snapshot.holidays) : null
  return own != null && sameBlock(own, a.block)
}

/** Two blocks of one session are the same block of the day: hour, length, category, variant, name and costs. */
function sameBlock(a: PlanBlock, b: PlanBlock): boolean {
  return samePlace(a, b) && a.variantId === b.variantId && a.name === b.name && JSON.stringify(a.costs) === JSON.stringify(b.costs)
}

/** Two blocks of one session at one place of the day (T1415): hour, length and category – what a type's template sets. */
function samePlace(a: PlanBlock, b: PlanBlock): boolean {
  return a.startMin === b.startMin && a.durationMin === b.durationMin && a.categoryId === b.categoryId
}

/**
 * A session at the place the new type's template gives it (T1415): its hour, length and category from there (with the
 * template's variant when the category changes), everything you changed on it today – name, note, costs, steps – as it is.
 */
function placedAs(b: PlanBlock, next: PlanBlock): PlanBlock {
  return { ...b, startMin: next.startMin, durationMin: next.durationMin, categoryId: next.categoryId, variantId: next.categoryId === b.categoryId ? b.variantId : next.variantId }
}

/** The boundary approved before the first change of type, when the day was planned with `to` (the cap of a return to it). */
function morningBoundary(state: DayState, to: DayTypeId, morningType: DayTypeId): number | null {
  if (to !== morningType) return null
  const firstSwitch = state.facts.snapshots.find((s) => s.reason === 'type')?.at ?? Number.POSITIVE_INFINITY
  let found: number | null = null
  for (const a of state.facts.approvals) if (a.at < firstSwitch) found = a.boundary
  return found
}

/** Why the „Cofnij” of a change of type is refused (the day said otherwise). */
export const TYPE_UNDO_TEXT = {
  frozen: 'ten dzień jest już zamrożony',
  past: 'ten dzień już minął – jego typ nie zmienia się wstecz',
  gone: 'tych zmian nie ma już w logu dnia',
  foreign: 'to nie są zdarzenia zmiany typu dnia',
  later: 'typ albo ustawienia dnia zmieniły się od tamtej pory'
} as const

type TypeLogged = AnyEvent & { k: string; rule?: unknown; reason?: unknown; block?: unknown }

/** The kinds a change of type writes (`applyTypeChange`) – only these are taken back by its „Cofnij”. */
function ofTypeChange(e: TypeLogged): boolean {
  if (e.k === 'block.park' || e.k === 'block.cancel' || e.k === 'block.end') return e.rule === 'type'
  if (e.k === 'day.snapshot') return e.reason === 'type'
  return e.k === 'boundary.approve' || e.k === 'work.end'
}

/**
 * „Cofnij” of a change of type (D1104): an „undo” of each event it wrote (`ids`, of this computer), judged on the day as it stands – refused
 * on a frozen day or one gone by, and once a later snapshot (another type, settings „od dziś”) stands on it. Undone already – nothing to
 * write. The end of a paused block that was begun again since stays.
 */
export function typeChangeUndo(state: DayState, events: readonly AnyEvent[], ids: readonly string[], computer: string, at: number): TimerDraft[] | string {
  if (state.facts.frozen) return TYPE_UNDO_TEXT.frozen
  const byId = new Map<string, TypeLogged>()
  for (const e of events) if (isKnown(e)) byId.set(e.id, e as TypeLogged)
  const found = [...new Set(ids)].map((id) => byId.get(id))
  if (!found.length || found.some((e) => !e)) return TYPE_UNDO_TEXT.gone
  const list = found as TypeLogged[]
  const snapshot = list.find((e) => e.k === 'day.snapshot')
  if (!snapshot || !list.every((e) => e.c === computer && ofTypeChange(e))) return TYPE_UNDO_TEXT.foreign
  const left = list.filter((e) => !state.facts.undone.has(e.id))
  if (!left.length) return []
  if (state.grid.date !== logicalDayOf(at)) return TYPE_UNDO_TEXT.past
  const listed = new Set(list.map((e) => e.id))
  const since = (e: TypeLogged, x: AnyEvent) => isKnown(x) && !listed.has(x.id) && !state.facts.undone.has(x.id) && compareEvents(x, e) > 0
  if (events.some((x) => x.k === 'day.snapshot' && since(snapshot, x))) return TYPE_UNDO_TEXT.later
  const begins = new Set(['block.start', 'block.resume', 'block.restart', 'request.start'])
  const begunAgain = (e: TypeLogged) => e.k === 'block.end' && events.some((x) => begins.has(x.k) && (x as TypeLogged).block === e.block && since(e, x))
  return left.filter((e) => !begunAgain(e)).map((e): TimerDraft => ({ k: 'undo', at, target: e.id, reason: 'user' }))
}
