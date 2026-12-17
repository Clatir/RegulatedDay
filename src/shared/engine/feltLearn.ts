/**
 * D1071 (T6131–T6134): „Jak poszło?” on the bar only while it teaches something – the block's category (`feltCategoryOf`) has fewer than
 * `MIN_FELT_ANSWERS` answers given by a click (the statistics' notion and threshold, D939: a day's answer of the category with a minute given by a
 * click – `clickedFeltsOf`), or its last answer given by a click was not „jak zwykle”. A stable category gets the default without a question (the
 * close writes it, D929); the block's panel and the ritual rate it as before.
 *
 * The window: the statistics' default period – the 28 logical days before today (`periodFrom('4w')`), frozen or not – counted by the main process from
 * the folder's logs once a day / per change of the data (`FeltHistory`), and on top of it the days the bar counts live from their logs (today: a third
 * answer clicked today makes the category stable at once). From the logs only – the same on every computer and the phone. Pure.
 */
import type { FeltCost } from '../model/events'
import { dayEnd } from '../time/day'
import { addDays } from '../time/zone'
import { computeDay, type DayContext, type DayState } from './day'
import { clickedFeltsOf } from './felt'
import { countedEvents } from './freeze'
import { MIN_FELT_ANSWERS } from './stats'

/** The days of the history before today (the statistics' default period, „4 tygodnie” – `periodFrom('4w')`). */
export const FELT_HISTORY_DAYS = 28

/** A category's answers given by a click: on how many days, and the last one (the latest day, then the log's order). */
export interface FeltClicks {
  days: number
  last: FeltCost
}

/** The categories' answers given by a click in the days before today (plain data – it goes from the folder to the bar's view). */
export interface FeltHistory {
  /** The first day after the days counted: today when counted – the bar counts live only the days from it on. */
  to: string
  categories: Record<string, FeltClicks>
  /** A day of the window could not be read in full, or the engine failed on it: nothing counts as stable – the bar asks as before (cautious). */
  unsure: boolean
}

/** The first day of the history counted on `today` (the 28 days before it, as the statistics' „4 tygodnie”). */
export const feltHistoryFrom = (today: string): string => addDays(today, -FELT_HISTORY_DAYS)

/**
 * A past day's answers given by a click (`clickedFeltsOf`) counted as the statistics and the calibration count a day (`dayStats`, `daySummary`): its
 * events up to the ones `know` names (a frozen day – what its freeze names; one not frozen yet – all of them), to its end, as written.
 */
export function dayClickedFelts(ctx: DayContext, know: Readonly<Record<string, number>>): Record<string, FeltCost> {
  const counted: DayContext = { ...ctx, events: countedEvents(ctx.events, know), now: Math.max(ctx.now, dayEnd(ctx.date)), asWritten: true }
  return clickedFeltsOf(counted, computeDay(counted))
}

/** The history of the days counted (any order; each with its answers given by a click – `dayClickedFelts`); `to` – the first day after them. */
export function feltHistoryOf(days: ReadonlyArray<{ date: string; felts: Readonly<Record<string, FeltCost>> }>, to: string, unsure: boolean): FeltHistory {
  const categories: Record<string, FeltClicks> = {}
  for (const d of [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) for (const [c, last] of Object.entries(d.felts)) categories[c] = { days: (categories[c]?.days ?? 0) + 1, last }
  return { to, categories, unsure }
}

/**
 * D1071: the bar asks „Jak poszło?” of a block of `category` – fewer than `MIN_FELT_ANSWERS` days with an answer given by a click, or the last one
 * not „jak zwykle”. `live` – the days the bar has counted now (its day, the day before): each from `history.to` on counts on top of the history (an
 * earlier one is in it already). No history (not counted, the energy module off) or an unsure one – it asks, as before D1071.
 */
export function feltLearns(history: FeltHistory | null | undefined, category: string, live: ReadonlyArray<{ ctx: Pick<DayContext, 'events'>; state: DayState }>): boolean {
  if (!history || history.unsure) return true
  const h = history.categories[category]
  let days = h?.days ?? 0
  let last: FeltCost | null = h?.last ?? null
  const counted = new Set<string>()
  for (const d of [...live].sort((a, b) => (a.state.grid.date < b.state.grid.date ? -1 : 1))) {
    const date = d.state.grid.date
    if (date < history.to || counted.has(date)) continue
    counted.add(date)
    const feel = clickedFeltsOf(d.ctx, d.state)[category]
    if (feel) {
      days += 1
      last = feel
    }
  }
  return days < MIN_FELT_ANSWERS || last !== 'usual'
}
