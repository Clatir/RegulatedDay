/**
 * The felt cost of blocks and of the day (D907–D911; T5000–T5002): the answers as the log has them, the day's items to rate
 * (`feltItems`) and a category's felt cost composed of its items' by minutes (`categoryFelts` – what the calibration and the
 * statistics count). 1.53.0 (D928, D929, D932; T5141–T5146): the default „jak zwykle” where nobody rated (`DEFAULT_FELT`, `feltDefault`),
 * the day's default „jak zwykle” of a day closed by the ritual without your answer (`DayAnswer.byDefault`; never in place of a click, T5147, T5160), the
 * minutes of each category's answer given by a click and by that default (`categoryFeltsOf`). An answer undone („Cofnij” of the close) is none. Pure.
 */
import { personName } from '../model/rd'
import { REQUEST_CATEGORY } from '../model/categories'
import { compareEvents, isKnown, type AnyEvent, type FeltCost, type FeltSource, type LogEvent } from '../model/events'
import { nameById, type Names, type NamingDay } from '../blockName'
import type { DayContext, DayState } from './day'
import { OPEN, ranMinutes, undoneIds, type BlockFact } from './facts'
import { atOf } from './grid'

/** What counts where nobody rated (D928): „jak zwykle” – the day's question untouched, a block without any answer to take. */
export const DEFAULT_FELT: FeltCost = 'usual'

/** A block's (or request's) own felt cost: the last `block.felt` naming it; `feel` null – taken off (no rating of its own). */
export interface OwnFelt {
  feel: FeltCost | null
  /** When it was given (the event's `at`). */
  at: number
  src: FeltSource | null
}

/** The value of a felt cost in the composition (T5001): lighter −1, as usual 0, heavier +1. */
export const FELT_VALUE: Readonly<Record<FeltCost, number>> = { lighter: -1, usual: 0, heavier: 1 }

/** Known events not undone, in the log's full order (the last answer wins; one undone – as never written, `undoneIds` as the facts, T5141). */
function ordered(events: readonly AnyEvent[]) {
  const undone = undoneIds(events)
  return events.filter((e): e is LogEvent => isKnown(e) && !undone.has(e.id)).sort(compareEvents)
}

/** Every id's own felt cost (T5000): the last `block.felt` naming it, null feel included – an id never named is absent. */
export function ownFelts(events: readonly AnyEvent[]): Map<string, OwnFelt> {
  const out = new Map<string, OwnFelt>()
  for (const e of ordered(events)) if (e.k === 'block.felt') for (const id of e.ids) out.set(id, { feel: e.feel, at: e.at, src: e.src ?? null })
  return out
}

/** The answer to „Jak minął dzień?” that counts (D909, D929): `byDefault` – the default „jak zwykle” of a day closed by the ritual without your answer. */
export interface DayAnswer {
  feel: FeltCost
  byDefault: boolean
}

/**
 * The answers of „Jak minął dzień?” in the log (not undone): the last one you gave (null feel – taken off; null – never), whether the close wrote its
 * default line (`written` – 1.52's reading only) and whether a close of the ritual with the energy module on stands (`marked`, `ritual.close` `felt`).
 */
function dayAnswers(events: readonly AnyEvent[]): { clicked: FeltCost | null; written: boolean; marked: boolean } {
  let clicked: FeltCost | null = null
  let written = false
  let marked = false
  for (const e of ordered(events)) {
    if (e.k === 'ritual.close') {
      if (e.felt === true) marked = true
    } else if (e.k === 'day.felt') {
      if (e.byDefault === true) written = true
      else clicked = e.feel
    }
  }
  return { clicked, written, marked }
}

/** The answer to „Jak minął dzień?” you gave (D909, D933): the last `day.felt` of a click not undone; null – none or taken off. */
export const clickedDayFelt = (events: readonly AnyEvent[]): FeltCost | null => dayAnswers(events).clicked

/**
 * „Zamknij dzień” wrote its default line „jak zwykle” (D929, T5142): a `day.felt` `byDefault` not undone – for 1.52 on another computer (it reads the
 * last `day.felt`), so the close writes it once; what counts here is `dayAnswer` (T5160).
 */
export const dayDefaultWritten = (events: readonly AnyEvent[]): boolean => dayAnswers(events).written

/** A close of the ritual with the energy module on stands (`ritual.close` `felt`, not undone – T5160): the day's default counts. */
export const dayDefaultCounts = (events: readonly AnyEvent[]): boolean => dayAnswers(events).marked

/**
 * A day closed without the default's marker (T5166, T5175): closed (`facts.closed`) while no close of the ritual with the energy module on stands
 * (`dayDefaultCounts`) – the morning's closes, a close with the module off or without items to rate, a day closed by 1.52. Nothing counts there
 * without an answer, so no „jak zwykle” is shown chosen (`feltShownDefault`).
 */
export const noDayDefault = (closed: boolean, events: readonly AnyEvent[]): boolean => closed && !dayDefaultCounts(events)

/**
 * The answer to „Jak minął dzień?” that counts (D909, D929; T5147, T5160): the one you gave – a default never takes its place, wherever it stands in
 * the log's order (a click going while the close wrote, one of another computer). Without it (never given, or taken off – also after the close) the
 * default „jak zwykle” (`byDefault`) exactly while a close of the ritual with the energy module on stands (`ritual.close` `felt`, not undone) –
 * the card shows „domyślnie” then; „Cofnij” of the close, the morning's closes, a close with the module off and the days closed by 1.52 – none
 * (D929: as they were). One rule of the engine: the window writes nothing for it.
 */
export function dayAnswer(events: readonly AnyEvent[]): DayAnswer | null {
  const a = dayAnswers(events)
  if (a.clicked != null) return { feel: a.clicked, byDefault: false }
  return a.marked ? { feel: DEFAULT_FELT, byDefault: true } : null
}

/** The answer of the day that counts (D909): clicked or the default of a day closed by the ritual; null – none. */
export function dayFelt(events: readonly AnyEvent[]): FeltCost | null {
  return dayAnswer(events)?.feel ?? null
}

/**
 * What a block or a request without its own rating counts as where the day's default counts (D928, as `categoryFelts` composes it): its
 * category's answer of before 1.52, else the answer of the day (`day` – the one that counts, `dayFelt`), else „jak zwykle” – counted only as the
 * day's default of a day closed by the ritual with its marker (`dayAnswer`, D929, T5160). What is shown chosen – `feltShownDefault` (T5175: on a
 * day closed without the marker not this).
 */
export const feltDefault = (legacy: FeltCost | null, day: FeltCost | null): FeltCost => legacy ?? day ?? DEFAULT_FELT

/**
 * What an item without its own rating shows chosen with „domyślnie” (D928; T5166, T5175) – one rule of the ritual's card, the block's panel and the
 * bar's question: `feltDefault`; on a day closed without the default's marker (`noDefault`, `noDayDefault`) only what counts there – its category's
 * answer of before 1.52, else the day's answer you gave (`day`); null – nothing shown chosen, no „domyślnie”.
 */
export const feltShownDefault = (legacy: FeltCost | null, day: FeltCost | null, noDefault: boolean): FeltCost | null => (noDefault ? (legacy ?? day) : feltDefault(legacy, day))

/**
 * The category a begun block's rating counts in (T5151) – one rule for the bar's question and the block's panel (`feltAsk.ts` `feltRated`), the
 * ritual's list (`feltItems`) and the default they show (`blockFeltDefault`): the block's as its start wrote it (`planned.categoryId`), else its
 * plan's; null – none (no rating).
 */
export function feltCategoryOf(state: Pick<DayState, 'blocks'>, f: Pick<BlockFact, 'id' | 'planned'>): string | null {
  return f.planned?.categoryId || state.blocks.find((b) => b.id === f.id)?.categoryId || null
}

/**
 * What a block without its own rating shows and counts (D928) – the one rule of the bar's question (`engineView`) and the block's panel
 * (`blockFelt.tsx`): its category's answer of before 1.52 (`categoryAnswers`), else the day's answer that counts (`dayFelt`), else „jak zwykle” –
 * not on a day `closed` without the default's marker (T5175, `feltShownDefault`: null there without the first two, as the ritual's card).
 */
export function blockFeltDefault(events: readonly AnyEvent[], category: string | null, closed: boolean): FeltCost | null {
  // One pass over the day's answers (`dayFelt` and `noDayDefault` of the same `dayAnswers`).
  const a = dayAnswers(events)
  const day = a.clicked ?? (a.marked ? DEFAULT_FELT : null)
  return feltShownDefault(category ? (categoryAnswers(events).get(category) ?? null) : null, day, closed && !a.marked)
}

/**
 * A block or a request of the day to rate (D907, D908): one that ran (minutes > 0), in the order of its start. Instants, not
 * minutes of the grid; named by `feltItemName` (the window names it as its other screens do).
 */
export interface FeltItem {
  /** The block's id or the request's. */
  id: string
  kind: 'block' | 'request'
  /** The category its rating counts in: a block's – `feltCategoryOf` (as its start wrote it, else its plan's), a request's – „Prośby domowe” (`REQUEST_CATEGORY`). */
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
    const category = feltCategoryOf(state, b)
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
export function categoryAnswers(events: readonly AnyEvent[]): Map<string, FeltCost> {
  const out = new Map<string, FeltCost>()
  for (const e of ordered(events)) if (e.k === 'cost.felt') out.set(e.category, e.feel)
  return out
}

/**
 * The minutes of a category's answer by where it came from (D932, T5144): `clicked` – an item's own rating, its category's answer of before
 * 1.52, an answer of the day you gave; `byDefault` – the day's default „jak zwykle” of a day closed by the ritual without your answer (D929, `dayAnswer`).
 */
export interface FeltMinutes {
  clicked: number
  byDefault: number
}

/** A category's answer only the default of the close gave (D932, D934): no minute of it clicked. Without minutes (only an answer of before 1.52) – clicked. */
export const byDefaultOnly = (m: FeltMinutes | undefined): boolean => m != null && m.clicked === 0 && m.byDefault > 0

/** What a day only the default „jak zwykle” of the close gave weighs (D934, D939): half of a clicked one – in the calibration and the statistics. */
export const DEFAULT_FELT_WEIGHT = 0.5

/** The weight of a category's answer of a day (D934, D939): `DEFAULT_FELT_WEIGHT` when only the default gave it (`byDefaultOnly`), else 1. */
export const feltWeight = (m: FeltMinutes | undefined): number => (byDefaultOnly(m) ? DEFAULT_FELT_WEIGHT : 1)

/**
 * The felt cost of each category of the day (D908, D909; T5001) – what the calibration and the statistics count: an item's rating is
 * its own (not null) ?? its category's answer of before 1.52 (`cost.felt`) ?? the answer of the day (`day.felt`); an item without
 * any is left out. The category's: the mean of its items' values (`FELT_VALUE`) weighed by their minutes – below −0.5 lighter, above
 * 0.5 heavier, else as usual (exactly ±0.5 – as usual). A category with an answer of before 1.52 and no item keeps that answer, so
 * a day of only `cost.felt` means exactly what it meant before. `minutes` (D932) – of each category composed of items, its minutes given by
 * a click and by the day's default; a category of only an answer of before 1.52 has none.
 */
export function categoryFeltsOf(ctx: Pick<DayContext, 'events'>, state: DayState): { felt: Record<string, FeltCost>; minutes: Record<string, FeltMinutes> } {
  const legacy = categoryAnswers(ctx.events)
  const day = dayAnswer(ctx.events)
  // Integer sums (values −1/0/+1 × whole minutes): the thresholds compare exactly.
  const sums = new Map<string, { value: number; minutes: number; byDefault: number }>()
  for (const x of feltItems(ctx, state)) {
    // Given by a click: its own rating, its category's answer of before 1.52; else the day's answer (clicked, or the close's default).
    const given = x.own?.feel ?? legacy.get(x.category) ?? null
    const feel = given ?? day?.feel
    if (feel == null) continue
    const s = sums.get(x.category) ?? { value: 0, minutes: 0, byDefault: 0 }
    s.value += FELT_VALUE[feel] * x.minutes
    s.minutes += x.minutes
    if (given == null && day?.byDefault) s.byDefault += x.minutes
    sums.set(x.category, s)
  }
  const felt: Record<string, FeltCost> = {}
  const minutes: Record<string, FeltMinutes> = {}
  for (const [category, feel] of legacy) felt[category] = feel
  for (const [category, s] of sums) {
    felt[category] = 2 * s.value < -s.minutes ? 'lighter' : 2 * s.value > s.minutes ? 'heavier' : 'usual'
    minutes[category] = { clicked: s.minutes - s.byDefault, byDefault: s.byDefault }
  }
  return { felt, minutes }
}

/** The felt cost of each category of the day (`categoryFeltsOf` without the minutes). */
export function categoryFelts(ctx: Pick<DayContext, 'events'>, state: DayState): Record<string, FeltCost> {
  return categoryFeltsOf(ctx, state).felt
}

/**
 * D1071 (T6131): the categories of the day with an answer given by a click – the statistics' rule (`categoryFeltsOf` with a minute given by a click:
 * not `byDefaultOnly`, D932, D939) – each with its last answer given by a click in the log's order: an item's own rating (its last `block.felt`; one
 * taken off – none), its category's answer of before 1.52 (`cost.felt`), or the day's answer you gave (`day.felt`) where an item of the category takes
 * it (no rating of its own, no answer of before 1.52 – as `categoryFeltsOf` composes it). A day only the close's default gave – no category.
 */
export function clickedFeltsOf(ctx: Pick<DayContext, 'events'>, state: DayState): Record<string, FeltCost> {
  const { felt, minutes } = categoryFeltsOf(ctx, state)
  const want = new Set(Object.keys(felt).filter((c) => !byDefaultOnly(minutes[c])))
  if (!want.size) return {}
  const items = feltItems(ctx, state)
  const categoryOf = new Map(items.map((x) => [x.id, x.category]))
  // Each answer given by a click with its place in the log's order (the last one of each kind counts, as `ownFelts`, `categoryAnswers`, `dayAnswer`).
  const own = new Map<string, { feel: FeltCost | null; i: number }>()
  const legacy = new Map<string, { feel: FeltCost; i: number }>()
  let day: { feel: FeltCost; i: number } | null = null
  ordered(ctx.events).forEach((e, i) => {
    if (e.k === 'block.felt') for (const id of e.ids) own.set(id, { feel: e.feel, i })
    else if (e.k === 'cost.felt') legacy.set(e.category, { feel: e.feel, i })
    else if (e.k === 'day.felt' && e.byDefault !== true) day = e.feel == null ? null : { feel: e.feel, i }
  })
  const last = new Map<string, { feel: FeltCost; i: number }>()
  const take = (category: string | undefined, a: { feel: FeltCost | null; i: number } | null | undefined) => {
    if (!category || !want.has(category) || a?.feel == null) return
    const was = last.get(category)
    if (!was || a.i > was.i) last.set(category, { feel: a.feel, i: a.i })
  }
  for (const [id, a] of own) take(categoryOf.get(id), a)
  for (const [category, a] of legacy) take(category, a)
  // The day's answer counts for a category whose item takes it – no rating of its own, no answer of before 1.52 of its category.
  const dayAnswered = day as { feel: FeltCost; i: number } | null
  if (dayAnswered) for (const x of items) if (own.get(x.id)?.feel == null && !legacy.has(x.category)) take(x.category, dayAnswered)
  const out: Record<string, FeltCost> = {}
  for (const [category, a] of last) out[category] = a.feel
  return out
}
