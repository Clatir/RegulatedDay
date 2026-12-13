/**
 * „Zaparkowane” – parking as a parking lot (D1040, D1046 „Długo zaparkowany”, D1047; T5940–T5949): „Zaparkuj” takes a flexible block off the axis,
 * begun or not – it is no end; the list „Zaparkowane” beside the axis (the window, the phone, „Tydzień”) holds what waits, a begun block with the rest
 * of its length (its planned length and „Przedłuż” less what ran, at least 5 min). From the list: dragged back onto the axis, „Zacznij” (a begun block
 * goes on as the same block – `block.restart`), „Przenieś na…”, „Odwołaj”. What is still parked when the day ends goes to the next day's list at 04:00
 * (`carryParked`, written by the leader – the files as „Przenieś na…” writes them, the park on the next day with a derived id) with one move more; a block
 * moved so the third time (`ASK_CANCEL_MOVES`) – the list and the ritual ask „Odwołać?”.
 *
 * How a block is parked (`parkedHow`): not begun – `block.park` in force (`parkedAt`, not cancelled); begun – its end by „Zaparkuj” of the rules
 * `PARK_LIST_FROM` (`parkedBegun`). Taken off the list: not begun – the parks undone (`undo` with `UNPARK_REASON`, every version folds it), begun – a
 * restart; „Cofnij” – those events undone again. Pure: the main process and the window write what it returns.
 */
import { dayRaw, putBlock, setCarried, setRestMoved, setStepsDone, stepsDoneIn, type Raw } from '../data/dayEdits'
import { isKnown, type AnyEvent } from '../model/events'
import { derivedId } from '../model/ids'
import { DRAG_STEP_MIN, MIN_BLOCK_MIN, planBlock, type PlanBlock } from '../model/plan'
import { durationLabel } from '../format'
import { dayStart } from '../time/day'
import type { BlockInfo } from './blocks'
import type { DayContext, DayState } from './day'
import { endShiftOf, ranMinutes, type BlockFact } from './facts'
import { NOT_BESIDE } from './parallel'
import { restBlockId } from './restBlock'
import { moveBetweenDays, onlySelected, plannedStartMin, stayRuleOf } from './planEdit'

/** D1046: a block on the list that has moved from day to day this many times (its counter of moves) – the list and the ritual ask „Odwołać?”. */
export const ASK_CANCEL_MOVES = 3
/** The rule of the park the move at 04:00 writes on the next day (T5944). */
export const CARRY_RULE = 'carry'
/** The rule of a park by „Koniec pracy” (T152): its row on the list says „przez Koniec pracy” (D1047). */
export const WORK_END_RULE = 'workEnd'
/** The reason of the undos that take a block not begun off the list (`unpark`): its parks undone, so the day folds it as never parked (T5941). */
export const UNPARK_REASON = 'unpark'
/** How many days back the leader looks for parked blocks still to move (the app off over a night or two – they come to today, T5944). */
export const CARRY_BACK_DAYS = 3

export type ParkedHow = 'unstarted' | 'begun'

/** How a block is on the list „Zaparkowane” by its facts (null – it is not): parked before it began, or begun and parked (D1040). */
export function parkedHow(f: Pick<BlockFact, 'startedAt' | 'endedAt' | 'parkedAt' | 'cancelledAt' | 'parkedBegun'> | undefined): ParkedHow | null {
  if (!f) return null
  if (f.startedAt == null) return f.parkedAt != null && f.cancelledAt == null ? 'unstarted' : null
  return f.endedAt != null && f.parkedBegun != null ? 'begun' : null
}

/** A length on the grid of 5 min, never shorter than a block may be. */
const onGrid = (min: number): number => Math.max(MIN_BLOCK_MIN, Math.ceil(min / DRAG_STEP_MIN) * DRAG_STEP_MIN)

/**
 * What waits of a parked block (minutes): not begun – its length; begun – its planned length with „Przedłuż” and shortenings less what ran, at least 5 min,
 * on the grid of 5 min (D1040: „reszta jego minut”).
 */
export function restMinOf(info: Pick<BlockInfo, 'durationMin'>, f: BlockFact | undefined): number {
  if (!f || f.startedAt == null) return info.durationMin
  const planned = f.planned?.durationMin ?? info.durationMin
  return onGrid(planned + endShiftOf(f) - ranMinutes(f, f.endedAt ?? Number.POSITIVE_INFINITY))
}

/** A block on the list „Zaparkowane” of a day. */
export interface ParkedItem {
  id: string
  info: BlockInfo
  /** Its entry in the day's plan (null – a begun block outside the plan: „Pracuję”, „Przerwa”). */
  block: PlanBlock | null
  how: ParkedHow
  /** What waits of it (`restMinOf`). */
  restMin: number
  /** Minutes it ran (a begun block). */
  ranMin: number
  /** Its counter of moves (spec „Licznik przeniesień”). */
  moves: number
  /** Parked by „Koniec pracy” (D1047 – „przez Koniec pracy”). */
  workEnd: boolean
  /** Came from an earlier day at 04:00 (T5944). */
  carried: boolean
  /** D1046: moved from day to day the third time or more – „Odwołać?”. */
  askCancel: boolean
  /** When it was parked (index of the grid). */
  at: number
}

/**
 * The list „Zaparkowane” of a day (D1040): its blocks parked now, in the order they were parked – not one the day's file takes off the day (moved to
 * another day, cancelled for it – `ctx.gone`), nor a begun one whose rest went to another day (`ctx.restMoved`). A begun block of the plan taken off it
 * after its start has no rest to wait (as the ritual's row of before, T3390); one begun outside the plan („Pracuję”, „Przerwa”) has.
 */
export function parkedItems(ctx: Pick<DayContext, 'plan' | 'gone' | 'restMoved'>, state: Pick<DayState, 'blocks' | 'facts'>): ParkedItem[] {
  const gone = new Set(ctx.gone ?? [])
  const restMoved = new Set(ctx.restMoved ?? [])
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  const plan = new Map(ctx.plan.map((b) => [b.id, b]))
  const out: ParkedItem[] = []
  for (const [id, f] of state.facts.blocks) {
    const how = parkedHow(f)
    const info = infos.get(id)
    if (!how || !info || gone.has(id)) continue
    if (how === 'unstarted' && !info.inPlan) continue
    const fromPlan = f.planned?.requests !== undefined
    if (how === 'begun' && (restMoved.has(id) || (!info.inPlan && fromPlan))) continue
    const block = plan.get(id) ?? null
    const moves = block?.moves ?? 0
    out.push({
      id,
      info,
      block,
      how,
      restMin: restMinOf(info, f),
      ranMin: how === 'begun' ? ranMinutes(f, f.endedAt ?? Number.POSITIVE_INFINITY) : 0,
      moves,
      // D1047, D1048: parked by „Koniec pracy” (a begun one – its paused end by it or by the close of the day).
      workEnd: how === 'unstarted' ? f.goneRule === WORK_END_RULE : f.endRule === WORK_END_RULE,
      carried: how === 'unstarted' && f.goneRule === CARRY_RULE,
      askCancel: moves >= ASK_CANCEL_MOVES,
      at: (how === 'begun' ? f.parkedBegun : f.parkedAt) ?? 0
    })
  }
  return out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
}

/** The parks of a block in force (not undone) – what taking it off the list undoes (`UNPARK_REASON`). */
export function liveParkIds(events: readonly AnyEvent[], undone: ReadonlySet<string>, block: string): string[] {
  return events.filter((e) => isKnown(e) && e.k === 'block.park' && (e as { block?: unknown }).block === block && !undone.has(e.id)).map((e) => e.id)
}

export { restBlockId }

/** The id of the park the move at 04:00 writes on the next day (T5944) – two leaders write the same event. */
export const carryParkId = (toDate: string, fromDate: string, block: string): string => derivedId(toDate, 'block.park', CARRY_RULE, fromDate, block)

/** The instant the move at 04:00 parks a block at on its new day: that day's start. */
export const carryAt = (toDate: string): number => dayStart(toDate)

/**
 * The rest of a begun parked block as a block of another day (T5943): its entry (a block outside the plan – made from what its start wrote), with the rest's
 * length, its planned hour (09:00 without one), no anchor nor group, the day it came from and one move more – a new id (`restBlockId`): the begun block
 * stays on its day with its runs. `at` – the logical minute it was dropped at („Tydzień”, D1047); none – its planned hour.
 */
export function restBlockOf(item: Pick<ParkedItem, 'id' | 'info' | 'block' | 'restMin' | 'moves'>, plan: readonly PlanBlock[], fromDate: string, at?: number): PlanBlock {
  const base: PlanBlock =
    item.block ??
    planBlock({ id: item.id, categoryId: item.info.categoryId, variantId: item.info.variantId, durationMin: item.info.durationMin, startMin: item.info.start, origin: 'user' })
  const start = at ?? (item.block ? (plannedStartMin(item.block, plan) ?? item.info.start ?? 9 * 60) : (item.info.start ?? 9 * 60))
  const origin = base.origin === 'session' || base.origin === 'lecture' || base.origin === 'zjazd' || base.origin === 'template' || base.origin === 'decompress' ? 'user' : base.origin
  const { byType: _type, session: _session, ...rest } = base
  // T6053: the begun block it is the rest of – the first of a chain (a rest's rest keeps its `restOf`), so it is known on every day it moves to after.
  return { ...rest, ...NOT_BESIDE, id: restBlockId(fromDate, item.id), restOf: base.restOf ?? item.id, durationMin: item.restMin, startMin: start, anchor: null, fixed: false, movedFrom: fromDate, moves: item.moves + 1, origin, byVariant: false }
}

/**
 * „Przenieś na…” / „Inny dzień” of a begun parked block (T5943): the source notes where its rest went (`restMoved`), the target takes the rest as a block
 * of its own (`restBlockOf`, at minute `at` or its planned hour) with the ticks of its steps.
 */
export function moveRest(fromRaw: Raw | null, toRaw: Raw | null, item: Pick<ParkedItem, 'id' | 'info' | 'block' | 'restMin' | 'moves'>, plan: readonly PlanBlock[], fromDate: string, toDate: string, at?: number): { source: Raw; target: Raw; block: PlanBlock } {
  const block = restBlockOf(item, plan, fromDate, at)
  const source = setRestMoved(dayRaw(fromRaw, fromDate), item.id, toDate)
  const target = setStepsDone(putBlock(dayRaw(toRaw, toDate), block), block.id, stepsDoneIn(fromRaw, item.id))
  return { source, target, block }
}

/** What the move at 04:00 writes (T5944): the two files and the blocks to park on the new day (each with its derived id – `carryParkId`). */
export interface CarryPlan {
  source: Raw
  target: Raw
  parks: Array<{ id: string; block: string }>
  /** The blocks moved (their ids on the source day). */
  moved: string[]
}

/**
 * The move at 04:00 (D1040, T5944): every block still on the list of `ctx`'s day goes to the list of `toDate` – one not begun as „Przenieś na…” moves it
 * (its id stays, one move more; the blocks anchored to it stay on its day – D708 p. 3), the rest of a begun one as a block of its own (`moveRest`) – each
 * parked there by an event of a derived id (`carryParkId`). Null – nothing to move.
 */
export function carryParked(ctx: DayContext, state: DayState, fromRaw: Raw | null, toRaw: Raw | null, toDate: string): CarryPlan | null {
  const items = parkedItems(ctx, state)
  if (!items.length) return null
  const fromDate = ctx.date
  let source = dayRaw(fromRaw, fromDate)
  let target = dayRaw(toRaw, toDate)
  const parks: CarryPlan['parks'] = []
  const stay = stayRuleOf(state.facts, ctx.snapshot.settings)
  for (const it of items) {
    if (it.how === 'begun') {
      const r = moveRest(source, target, it, ctx.plan, fromDate, toDate)
      // D1051 (T5951): where it went – the ritual after 04:00 keeps its row.
      source = setCarried(r.source, it.id, { to: toDate, block: r.block.id, restMin: it.restMin, moves: it.moves + 1, workEnd: it.workEnd })
      target = r.target
      parks.push({ id: carryParkId(toDate, fromDate, r.block.id), block: r.block.id })
      continue
    }
    if (!it.block) continue
    const two = moveBetweenDays(source, target, it.block, ctx.plan, fromDate, toDate, true, { stay: onlySelected(stay, ctx.plan, new Set([it.id])) })
    source = setCarried(two.source, it.id, { to: toDate, block: it.id, restMin: it.restMin, moves: it.moves + 1, workEnd: it.workEnd })
    target = two.target
    parks.push({ id: carryParkId(toDate, fromDate, it.id), block: it.id })
  }
  return parks.length ? { source, target, parks, moved: items.map((x) => x.id) } : null
}

/** The park events of a move at 04:00 (`carryParked`) as the leader writes them on the new day – those not in its log yet (`have`). */
export function carryParkDrafts(plan: Pick<CarryPlan, 'parks'>, toDate: string, have: ReadonlySet<string>): Array<{ id: string; day: string; k: 'block.park'; block: string; at: number; rule: string }> {
  return plan.parks.filter((p) => !have.has(p.id)).map((p) => ({ id: p.id, day: toDate, k: 'block.park' as const, block: p.block, at: carryAt(toDate), rule: CARRY_RULE }))
}

/** D1051: what refuses „Nie będzie” of a carried row – its block is no longer waiting on its new day (begun, cancelled, moved on, removed). */
export const CARRIED_GONE = 'ten blok już nie czeka w swoim nowym dniu'

/**
 * D1051 (T5951): „Nie będzie” of a ritual row the move at 04:00 took already – the cancel of the block on its new day (`ctx`, `state` – that day's; `block` –
 * its id there, `DayFile.carried`), as the row's „Nie będzie” before 04:00 would have cancelled it; `CARRIED_GONE` when it waits there no more. T5955: one
 * cancelled there by a ritual's „Nie będzie” already (this answer's first try, whose change of the row was not written) and not waiting again (T6054) –
 * nothing more to write: a cancel of it with `RITUAL_CANCEL_RULE` in force in that day's log (T6052 – by the event, as the cancel of a begun block parked again leaves no `cancelledAt`). Waits = on
 * that day's list „Zaparkowane” (`carriedWaits` – the rule of the window's „Inny dzień” too, T5959).
 */
export function carriedDropEvents(ctx: Pick<DayContext, 'plan' | 'gone' | 'restMoved' | 'events'>, state: Pick<DayState, 'blocks' | 'facts'>, block: string, at: number): Array<{ k: 'block.cancel'; block: string; at: number; rule: string }> | string {
  // T6054: waiting on the list first – a block back on it after that cancel (begun again and parked) is cancelled again, never answered while it waits.
  if (carriedWaits(ctx, state, block)) return [{ k: 'block.cancel', block, at, rule: RITUAL_CANCEL_RULE }]
  const cancelled = ctx.events.some((e) => isKnown(e) && e.k === 'block.cancel' && e.block === block && e.rule === RITUAL_CANCEL_RULE && !state.facts.undone.has(e.id))
  return cancelled ? [] : CARRIED_GONE
}

/**
 * D1051 (T5959): the block a carried ritual row names still waits on its new day – on that day's list „Zaparkowane” (`parkedItems`: parked there, begun or
 * not, not moved on nor cancelled). One rule for „Nie będzie” (`carriedDropEvents`) and „Inny dzień” (the window's `moveCarried`).
 */
export const carriedWaits = (ctx: Pick<DayContext, 'plan' | 'gone' | 'restMoved'>, state: Pick<DayState, 'blocks' | 'facts'>, block: string): boolean => parkedItems(ctx, state).some((x) => x.id === block)

/** The rule of a cancel by a ritual's „Nie będzie” (`ritualAnswer`, `carriedDropEvents`). */
export const RITUAL_CANCEL_RULE = 'ritual'

/** D1046: the question of a block moved from day to day the third time (the list's row and the ritual's). */
export const ASK_CANCEL_TEXT = 'Odwołać?'

/**
 * The words of a block of the list after its name (D1040, D1046, D1047 – the list of „Dziś”, the phone's, „Tydzień”, the ritual): what waits of it, parked by
 * „Koniec pracy”, how many times it moved from day to day („reszta 25 min · przez Koniec pracy · przeniesiony 2×”).
 */
export function parkedDetail(it: Pick<ParkedItem, 'restMin' | 'workEnd' | 'moves'>): string {
  return [`reszta ${durationLabel(it.restMin)}`, ...(it.workEnd ? ['przez Koniec pracy'] : []), ...(it.moves > 0 ? [`przeniesiony ${it.moves}×`] : [])].join(' · ')
}
