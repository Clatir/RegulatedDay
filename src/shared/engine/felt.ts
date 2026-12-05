/**
 * The felt cost of blocks and of the day (D907–D911; T5000–T5002): the answers as the log has them, the day's items to rate
 * (`feltItems`) and a category's felt cost composed of its items' by minutes (`categoryFelts` – what the calibration and the
 * statistics count). Pure.
 */
import { personName } from '../model/rd'
import { REQUEST_CATEGORY } from '../model/categories'
import { compareEvents, isKnown, type AnyEvent, type FeltCost, type FeltSource } from '../model/events'
import { nameById, type Names, type NamingDay } from '../blockName'
import type { DayContext, DayState } from './day'
import { OPEN, ranMinutes } from './facts'
import { atOf } from './grid'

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

/**
 * A block or a request of the day to rate (D907, D908): one that ran (minutes > 0), in the order of its start. Instants, not
 * minutes of the grid; named by `feltItemName` (the window names it as its other screens do).
 */
export interface FeltItem {
  /** The block's id or the request's. */
  id: string
  kind: 'block' | 'request'
  /** The category its rating counts in: the block's as its start wrote it, a request's – „Prośby domowe” (`REQUEST_CATEGORY`). */
  category: string
  /** A request's person (an id of rd.json; null – nobody named); a block – null. */
  person: string | null
  /** Its first start (an instant). */
  from: number
  /** The end of its last run (an instant); null – it runs now. */
  to: number | null
  /** The minutes it ran (a block's runs, a request's span), up to now. */
  minutes: number
  /** Its own rating (the last `block.felt` naming it, null feel – taken off); null – never rated. */
  own: OwnFelt | null
  /**
   * Its category's answer of the ritual before 1.52 (the last `cost.felt` of `category`, D319) – what counts for it without a rating of its
   * own (T5001); the card says it beside the item. null – none.
   */
  legacy: FeltCost | null
}

/**
 * The items of the day to rate (D907): the blocks that ran (begun, with a category, minutes > 0) and the requests (now, urgent,
 * after the fact – facts of their own) with minutes, in the order of their start (blocks before requests in the same minute),
 * each with its own rating.
 */
export function feltItems(ctx: Pick<DayContext, 'events'>, state: DayState): FeltItem[] {
  const own = ownFelts(ctx.events)
  const legacy = categoryAnswers(ctx.events)
  const g = state.grid
  // A running block of a day counted to its end runs at most to the day's end.
  const now = Math.min(state.now, g.length)
  const out: Array<{ idx: number; item: FeltItem }> = []
  for (const b of state.facts.blocks.values()) {
    const category = b.planned?.categoryId
    if (b.startedAt == null || !category) continue
    const minutes = ranMinutes(b, now)
    if (minutes <= 0) continue
    const last = b.runs.at(-1)
    const to = !last || last.to === OPEN ? null : atOf(g, last.to)
    out.push({ idx: b.startedAt, item: { id: b.id, kind: 'block', category, person: null, from: atOf(g, b.startedAt), to, minutes, own: own.get(b.id) ?? null, legacy: legacy.get(category) ?? null } })
  }
  for (const r of state.facts.requests) {
    const minutes = Math.max(0, Math.min(r.to, now) - r.from)
    if (minutes <= 0) continue
    out.push({ idx: r.from, item: { id: r.id, kind: 'request', category: REQUEST_CATEGORY, person: r.person, from: atOf(g, r.from), to: r.to === OPEN ? null : atOf(g, r.to), minutes, own: own.get(r.id) ?? null, legacy: legacy.get(REQUEST_CATEGORY) ?? null } })
  }
  return out.sort((a, b) => a.idx - b.idx).map((x) => x.item)
}

/**
 * An item's name as the other screens say it: a block by its id (`nameById` – also one taken out of the plan after it began), a
 * request „Prośba: <osoba>” with its note when „Sprawy” have it (D671, as `blockName` and the CSV).
 */
export function feltItemName(item: Pick<FeltItem, 'id' | 'kind' | 'person'>, day: NamingDay, n: Names): string {
  if (item.kind === 'block') return nameById(item.id, day, n)
  const rec = n.requests.find((x) => x.id === item.id)
  const note = (rec?.note ?? '').replace(/\s+/g, ' ').trim()
  return `Prośba: ${personName(n.rd, item.person ?? rec?.person ?? null)}${note ? ` – ${note}` : ''}`
}

/** The category's answers of the ritual before 1.52 (`cost.felt`, D319): the last one of each category in the log's order. */
function categoryAnswers(events: readonly AnyEvent[]): Map<string, FeltCost> {
  const out = new Map<string, FeltCost>()
  for (const e of ordered(events)) if (e.k === 'cost.felt') out.set(e.category, e.feel)
  return out
}

/**
 * The felt cost of each category of the day (D908, D909; T5001) – what the calibration and the statistics count: an item's rating is
 * its own (not null) ?? its category's answer of before 1.52 (`cost.felt`) ?? the answer of the day (`day.felt`); an item without
 * any is left out. The category's: the mean of its items' values (`FELT_VALUE`) weighed by their minutes – below −0.5 lighter, above
 * 0.5 heavier, else as usual (exactly ±0.5 – as usual). A category with an answer of before 1.52 and no item keeps that answer, so
 * a day of only `cost.felt` means exactly what it meant before.
 */
export function categoryFelts(ctx: Pick<DayContext, 'events'>, state: DayState): Record<string, FeltCost> {
  const legacy = categoryAnswers(ctx.events)
  const day = dayFelt(ctx.events)
  // Integer sums (values −1/0/+1 × whole minutes): the thresholds compare exactly.
  const sums = new Map<string, { value: number; minutes: number }>()
  for (const x of feltItems(ctx, state)) {
    const feel = x.own?.feel ?? legacy.get(x.category) ?? day
    if (feel == null) continue
    const s = sums.get(x.category) ?? { value: 0, minutes: 0 }
    s.value += FELT_VALUE[feel] * x.minutes
    s.minutes += x.minutes
    sums.set(x.category, s)
  }
  const out: Record<string, FeltCost> = {}
  for (const [category, feel] of legacy) out[category] = feel
  for (const [category, s] of sums) out[category] = 2 * s.value < -s.minutes ? 'lighter' : 2 * s.value > s.minutes ? 'heavier' : 'usual'
  return out
}
