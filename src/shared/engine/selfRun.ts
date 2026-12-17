/**
 * „Zaczyna i kończy się sam” (D1083; before it two switches – D1041, D1043–D1046; T5990–T5999): the names of the rules a block starts and ends by itself by, the
 * day's „Nie zaczynaj” (D1046) and the ends by the plan you took back by „Cofnij” (D1044). Pure, without the timer – `blocks.ts`, `auto.ts`,
 * `timer.ts` and the bar's view read it.
 */
import type { AnyEvent } from '../model/events'
import { isKnown } from '../model/events'
import type { BlockFact } from './facts'
import { atOf, type Grid } from './grid'

/** A flexible block set to start by itself at its hour (D1083, D1045) – in front, or beside the block in front, behind it (a fixed one and a session set so – `fixedStart`). */
export const SELF_START_RULE = 'autoStart'
/** A block that is not fixed and ends by itself at its planned end (D1083) – done, „według planu”, in front or behind. */
export const SELF_END_RULE = 'autoEnd'

/**
 * The ends by the plan (the end by itself): a fixed block and a session (`plan`, `fixedNoReaction`), a flexible block beside a fixed one (D701,
 * `fixedBeside`), a block of a group behind (D499, `groupPlan`) and a block set to end by itself (`autoEnd`). Your „Cofnij” of one turns the block
 * into one that asks „Dalej?” (D1044, `planEndTakenBack`).
 */
export const PLAN_END_RULES: ReadonlySet<string> = new Set(['plan', 'fixedNoReaction', 'fixedBeside', 'groupPlan', SELF_END_RULE])

/**
 * T5998: the rules version from which your „Cofnij” of an end by the plan makes the block ask „Dalej?” (D1044) – an undo written by an older
 * version leaves the block as that version did (running on with no end of its own): the past days keep what they had.
 */
export const SELF_RULES_FROM = 30

/** How long before an automatic start the bar and the tile tell it (D1046). */
export const SELF_START_NOTICE_MIN = 5

/**
 * The id of the bar's line of a block's automatic start (D1046) and of the day's answer „Nie zaczynaj” to it (`question.answer`, written by
 * the timer's `mark`, taken back by `unmark`): one a day and block – the block moved later the same day stays without its start by itself.
 */
export const selfStartLineId = (date: string, block: string): string => `autoStart:${date}:${block}`
/** The answer „Nie zaczynaj” (D1046). */
export const SELF_START_SKIP = 'skip'

/** „Nie zaczynaj” of the block given today (D1046) – its automatic start is off for the day. */
export function selfStartSkipped(answers: ReadonlyMap<string, { answer: string }>, date: string, block: string): boolean {
  return answers.get(selfStartLineId(date, block))?.answer === SELF_START_SKIP
}

/** An end by the plan you took back (D1044): its instant (ms – as the end wrote it) and the instant of your „Cofnij” (ms). */
export interface TakenBackEnd {
  endAt: number
  undoAt: number
}

const takenCache = new WeakMap<readonly unknown[], { undone: ReadonlySet<string>; byBlock: Map<string, TakenBackEnd[]> }>()

/**
 * D1044 (T5995): the ends by the plan (`PLAN_END_RULES`) of each block that you took back by „Cofnij” (an `undo` with the reason „user”, of the
 * rules version `SELF_RULES_FROM` or later, not undone itself) – by block, once per log. A leader's check, an answer or „Przedłuż” (which takes the
 * end back with its own reason and moves the planned end) is no „Cofnij”.
 */
export function planEndsTakenBack(events: readonly AnyEvent[], undone: ReadonlySet<string>): ReadonlyMap<string, readonly TakenBackEnd[]> {
  const known = takenCache.get(events)
  if (known && known.undone === undone) return known.byBlock
  const byId = new Map<string, { block: string; at: number }>()
  for (const e of events) {
    const x = e as { id: string; k?: unknown; block?: unknown; at?: unknown; autoRule?: unknown }
    if (x.k === 'block.end' && typeof x.block === 'string' && typeof x.at === 'number' && typeof x.autoRule === 'string' && PLAN_END_RULES.has(x.autoRule)) byId.set(x.id, { block: x.block, at: x.at })
  }
  const byBlock = new Map<string, TakenBackEnd[]>()
  if (byId.size)
    for (const e of events) {
      if (!isKnown(e) || e.k !== 'undo' || undone.has(e.id)) continue
      const u = e as unknown as { target?: unknown; reason?: unknown; at: number; v: number }
      if (u.reason !== 'user' || typeof u.target !== 'string' || !(u.v >= SELF_RULES_FROM)) continue
      const end = byId.get(u.target)
      if (!end) continue
      byBlock.set(end.block, [...(byBlock.get(end.block) ?? []), { endAt: end.at, undoAt: u.at }])
    }
  takenCache.set(events, { undone, byBlock })
  return byBlock
}

/**
 * T6019 (review r2 #1): where the block's present stretch began (a minute of the grid) – its last run, and the runs before it a switch front / behind
 * (`block.fg`) cut off it (no gap between them, the other place): a block sent behind or brought to the front runs on; a pause and its resume, a
 * restart – a new stretch.
 */
export function stretchFrom(f: Pick<BlockFact, 'runs' | 'startedAt'>): number {
  const runs = f.runs
  let i = runs.length - 1
  if (i < 0) return f.startedAt ?? 0
  while (i > 0 && runs[i]!.from === runs[i - 1]!.to && runs[i]!.bg !== runs[i - 1]!.bg) i--
  return runs[i]!.from
}

/**
 * T6002 (review r1 #1): the block's planned end lies before its present stretch (`stretchFrom`) – one resumed past it (your „Cofnij” of its end, then
 * a pause by a fixed start): no end by the plan in it (it would be before the stretch), it asks „Dalej?” as one whose end you took back. A start of the
 * rules `SELF_RULES_FROM` on – an older one keeps what it had. T6019: a switch front / behind is no new stretch (a fixed block sent behind within its
 * 10 min without a reaction still ends at its planned end).
 */
export function pastPlanRun(tb: { readonly fact: Pick<BlockFact, 'startV' | 'runs' | 'startedAt'>; readonly plannedEnd: number }): boolean {
  return (tb.fact.startV ?? 0) >= SELF_RULES_FROM && tb.plannedEnd < stretchFrom(tb.fact)
}

/**
 * T6019 (review r2 #2): the one rule of a block running past its end by the plan – the instant (ms) from which it runs on: your „Cofnij” of that end in
 * its present stretch (`planEndTakenBack`), or – begun past it (`pastPlanRun`) – the stretch's start; null – its end by the plan stands. Every rule
 * that ends it or asks reads it (its end by the plan, its end behind, „Dalej?”, the idle threshold, the return, „Skończyłem”, „Przedłuż”).
 */
export function planEndOff(
  events: readonly AnyEvent[] | undefined,
  undone: ReadonlySet<string>,
  grid: Grid,
  tb: { readonly info: { readonly id: string }; readonly fact: Pick<BlockFact, 'startV' | 'runs' | 'startedAt'>; readonly plannedEnd: number }
): number | null {
  const from = atOf(grid, stretchFrom(tb.fact))
  const back = planEndTakenBack(events, undone, tb.info.id, from)
  if (back != null) return back
  return pastPlanRun(tb) ? from : null
}

/**
 * D1044: the instant (ms) you took back an end by the plan of the block's run that began at `runFrom` (ms) – the latest of them; null – none. An end
 * of an earlier run (a session begun again, a block resumed after its pause) says nothing of this one.
 */
export function planEndTakenBack(events: readonly AnyEvent[] | undefined, undone: ReadonlySet<string>, block: string, runFrom: number): number | null {
  if (!events) return null
  let at: number | null = null
  for (const x of planEndsTakenBack(events, undone).get(block) ?? []) if (x.endAt >= runFrom && (at == null || x.undoAt > at)) at = x.undoAt
  return at
}
