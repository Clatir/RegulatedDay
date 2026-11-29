/**
 * The places „Zaplanuj…” offers (D659): under the fields of the day and the hour, up to three buttons with the nearest gaps a sprawa – or a
 * whole group, one after another – fits in, from now on today and on the days after it (`SLOT_DAYS` with today). A gap and a start in it are
 * those of „Rozłóż w luki” (D624 – `freeGaps`, `fillDayGaps` within one gap: the grid of 5 min, from now and the wake to the maximum and the
 * bedtime, standing where the forecast shows it with nothing else moved); each gap gives one place – its first start that holds them all.
 * The places go by energy: the least harm to the day's lowest energy first (`trialLowest` – the number of the line „najniższa energia
 * 52 → 44”, D529, N19; harm = before − after, never below 0: a place that does not lower it harms nothing), then the nearest. A day that
 * cannot be read is left out. No DOM and no reads: the window gives the days (`findGapSlots`) and shows the places.
 */
import { computeDay } from './day'
import { computeEnergy } from './energy'
import { replanned } from './context'
import { fillDayGaps, freeGaps, planWithPut, type GapCase, type GapLaying } from './gapFill'
import { idxOfLogical } from './grid'
import { lowestBefore, trialLowest, type TrialDay, type TrialLowest } from './trialEnergy'
import { PLAN_MIN, type PlanBlock } from '../model/plan'
import { addDays } from '../time/zone'

/** How many places are offered (D659). */
export const SLOT_COUNT = 3

/** How many days are looked through, today the first (D659: „w 7 dniach”). */
export const SLOT_DAYS = 7

/**
 * A day the places are looked for on: as the window counts it (`TrialDay`), and how its plan is laid (the buffers of decompression);
 * `asIs` – the day as it is, when this one is it without the sprawy's old blocks (`withoutBlocks`): the energy „before” is its own.
 */
export interface SlotDay extends TrialDay {
  laying?: GapLaying
  asIs?: TrialDay
  /** No place starts before this logical minute (today: the minute now rounded up – a start that has just gone by is no place). */
  fromMin?: number
}

/** A place before its energy is counted: the day, the first start and the end of the sprawy put there, and the day's plan with them. */
export interface GapPlace {
  date: string
  startMin: number
  endMin: number
  plan: readonly PlanBlock[]
}

/** A place offered: its day, start and end (logical minutes), the lowest energy before and with it (null – none known) and its harm. */
export interface GapSlot {
  date: string
  startMin: number
  endMin: number
  lowest: TrialLowest | null
  /** How much lower the day's lowest energy is with the sprawy there (as shown; 0 – not lower, or no energy known). */
  drop: number
}

/** The days looked through: `today` and the ones after it. */
export const slotDates = (today: string, days = SLOT_DAYS): string[] => Array.from({ length: days }, (_, i) => addDays(today, i))

/**
 * `plan` without the blocks `ids` and every block anchored to one of them, one after another (as `dayPlan` drops a block anchored to one that
 * left): the plan of a day whose file has them no more – the search of D659 (`withoutBlocks`) and the plan after „Zaplanuj” (D658, T3070).
 */
export function withoutAnchored(plan: readonly PlanBlock[], ids: ReadonlySet<string>): PlanBlock[] {
  const gone = new Set(ids)
  let out = plan.filter((b) => !gone.has(b.id))
  for (let more = gone.size > 0; more; ) {
    more = false
    out = out.filter((b) => {
      if (b.anchor == null || !gone.has(b.anchor)) return true
      gone.add(b.id)
      more = true
      return false
    })
  }
  return out
}

/**
 * `day` without the blocks `ids` (the sprawy's own blocks of before that planning them again takes out – `ownTakenBlock`), counted again,
 * as the day whose file has them no more: the blocks anchored to them go too (as `dayPlan` drops them, one after another), and with
 * `laying` the buffers of decompression are laid again without them (`replanned` – an old block's buffer goes with it). The day as it is
 * stays in `asIs` (the energy „before” of the line after „Zaplanuj”). None of them in its plan – the day as it is.
 */
export function withoutBlocks(day: SlotDay, ids: ReadonlySet<string>): SlotDay {
  if (!ids.size || !day.ctx.plan.some((b) => ids.has(b.id))) return day
  const keep = (plan: readonly PlanBlock[]): PlanBlock[] => withoutAnchored(plan, ids)
  const base = keep(day.ctx.basePlan ?? day.ctx.plan)
  const plan = day.laying ? replanned(day.ctx, base, day.laying.changes, day.laying.file) : keep(day.ctx.plan)
  const { basePlan: _was, ...rest } = day.ctx
  const ctx = { ...rest, plan, ...(plan !== base ? { basePlan: base } : {}) }
  const state = computeDay(ctx)
  return { ...day, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: day.energy.enabled }), asIs: day.asIs ?? { ctx: day.ctx, state: day.state, energy: day.energy } }
}

/**
 * The places of `day` for `cases` (in their order, one after another), in the order of time: in each free gap (`freeGaps`) the sprawy put
 * by „Rozłóż w luki” within that gap alone – a gap that does not hold every one of them gives none. Lazy: a gap is tried when its place is
 * asked for.
 */
export function* dayPlaces(day: SlotDay, cases: readonly GapCase[]): Generator<GapPlace> {
  if (!cases.length) return
  // No gap shorter than the longest sprawa can hold them (each needs its whole length in it): not tried.
  const longest = Math.max(...cases.map((c) => c.block(PLAN_MIN).durationMin))
  const notBefore = day.fromMin != null ? idxOfLogical(day.state.grid, day.fromMin) : Number.NEGATIVE_INFINITY
  for (const free of freeGaps(day.ctx, day.state, day.laying)) {
    const gap = { from: Math.max(free.from, notBefore), to: free.to }
    if (gap.to - gap.from < longest) continue
    const r = fillDayGaps(day.ctx, day.state, cases, day.laying, gap)
    if (r.skipped.length || !r.placed.length) continue
    yield {
      date: day.ctx.date,
      startMin: Math.min(...r.placed.map((p) => p.startMin)),
      endMin: Math.max(...r.placed.map((p) => p.startMin + p.block.durationMin)),
      plan: planWithPut(
        day.ctx,
        r.placed.map((p) => p.block),
        day.laying
      )
    }
  }
}

/**
 * The place with its energy: the day's lowest before and with the sprawy there (`trialLowest`, now – as the line after the change says it:
 * „before” of the day as it is – `asIs`, with the sprawy's old blocks –, „after” of the day with them moved there).
 */
export function placeSlot(day: SlotDay, place: GapPlace): GapSlot {
  const trial = trialLowest(day, { plan: place.plan })
  const asIs = trial && day.asIs ? lowestBefore(day.asIs) : null
  const lowest = trial && asIs ? { ...trial, before: asIs.value, beforePool: asIs.pool } : trial
  return { date: place.date, startMin: place.startMin, endMin: place.endMin, lowest, drop: lowest ? Math.max(0, lowest.before - lowest.after) : 0 }
}

/** The places offered: the least harm first, then the earlier day, then the earlier start; at most `n`. */
export function bestSlots(slots: readonly GapSlot[], n = SLOT_COUNT): GapSlot[] {
  return [...slots].sort((a, b) => a.drop - b.drop || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.startMin - b.startMin).slice(0, n)
}

/** Places found in the order of time: `n` of them harm nothing – no later place can come before them (the search may stop). */
export const slotsSettled = (slots: readonly GapSlot[], n = SLOT_COUNT): boolean => slots.filter((s) => s.drop === 0).length >= n

/** What the search found: the places offered and how many days of `dates` could not be read (left out). */
export interface SlotsFound {
  slots: GapSlot[]
  unread: number
}

/**
 * The places of „Zaplanuj…” (D659) on `dates` (in order – `slotDates`): each day read (`read`; null – it cannot be read now, left out),
 * its places in the order of time with their energy, until `n` places harm nothing (`slotsSettled`) or the days end. `casesOf` – the sprawy
 * as blocks of that day (its categories); `pause` – between two counts (the window's turn – the search never holds it long); `alive` false
 * – stopped (the window closed), what was found is given.
 */
export async function findGapSlots(
  dates: readonly string[],
  read: (date: string) => SlotDay | null | Promise<SlotDay | null>,
  casesOf: (day: SlotDay) => readonly GapCase[],
  o: { n?: number; pause?: () => Promise<void>; alive?: () => boolean } = {}
): Promise<SlotsFound> {
  const n = o.n ?? SLOT_COUNT
  const alive = o.alive ?? (() => true)
  const found: GapSlot[] = []
  let unread = 0
  for (const date of dates) {
    if (!alive() || slotsSettled(found, n)) break
    const day = await read(date)
    if (!day) {
      unread++
      continue
    }
    const cases = casesOf(day)
    for (const place of dayPlaces(day, cases)) {
      if (!alive() || slotsSettled(found, n)) break
      found.push(placeSlot(day, place))
      if (o.pause) await o.pause()
    }
  }
  return { slots: bestSlots(found, n), unread }
}
