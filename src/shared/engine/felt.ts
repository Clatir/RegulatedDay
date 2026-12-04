/**
 * The felt cost of blocks and of the day (D907–D911; T5000–T5001): the answers as the log has them. Pure – no day counted here;
 * the composition of a category's felt cost from its blocks (by minutes) builds on these.
 */
import { compareEvents, isKnown, type AnyEvent, type FeltCost, type FeltSource } from '../model/events'

/** A block's (or request's) own felt cost: the last `block.felt` naming it; `feel` null – taken off (no rating of its own). */
export interface OwnFelt {
  feel: FeltCost | null
  /** When it was given (the event's `at`). */
  at: number
  src: FeltSource | null
}

/** The value of a felt cost in the composition (T5001): lighter −1, as usual 0, heavier +1. */
export const FELT_VALUE: Readonly<Record<FeltCost, number>> = { lighter: -1, usual: 0, heavier: 1 }

/** Known events in the log's full order (the last answer wins). */
function ordered(events: readonly AnyEvent[]) {
  return events.filter(isKnown).sort(compareEvents)
}

/** Every id's own felt cost (T5000): the last `block.felt` naming it, null feel included – an id never named is absent. */
export function ownFelts(events: readonly AnyEvent[]): Map<string, OwnFelt> {
  const out = new Map<string, OwnFelt>()
  for (const e of ordered(events)) if (e.k === 'block.felt') for (const id of e.ids) out.set(id, { feel: e.feel, at: e.at, src: e.src ?? null })
  return out
}

/** The answer to „Jak minął dzień?” (D909): the last `day.felt`, null – none or taken off. */
export function dayFelt(events: readonly AnyEvent[]): FeltCost | null {
  let feel: FeltCost | null = null
  for (const e of ordered(events)) if (e.k === 'day.felt') feel = e.feel
  return feel
}
