/**
 * The end of a block (D464): next to every start hour a field „Koniec”. Typing it changes the length (the start stays), a
 * new length changes the end; an end at or before the start is the next day's („+1 dzień”). Pure – the field is
 * `EndField` in the window, the rules of the examples are in `tests/unit/block-end.test.ts`.
 */
import { clock, durationLabel, logicalClock, parseLogicalTime, type Parsed } from './format'
import { MAX_BLOCK_MIN, MIN_BLOCK_MIN } from './model/plan'
import { skippedHourOf } from './time/day'

const MINUTES_IN_DAY = 1440

/** The end of a block: its start and length (logical minutes; 1440 and more – after midnight of the day's date). */
export const endOf = (startMin: number, durationMin: number): number => startMin + durationMin

/** The length that ends at `endMin` when it starts at `startMin`: an end at or before the start is the next day's. */
export function lengthTo(startMin: number, endMin: number): number {
  let end = endMin
  while (end <= startMin) end += MINUTES_IN_DAY
  return end - startMin
}

/**
 * An end typed (D464): „9:30”, „0:15” (the night after, as every hour), or with „+1” – the next day's. Answers the end as
 * logical minutes after `startMin` (the next day's one past 1440); refused when it makes the block shorter than 5 min or
 * longer than 24 h (the limits of the dragging and of the field „Długość”), with the message the field shows.
 */
export function parseEnd(text: string, startMin: number): Parsed<number> {
  const typed = parseLogicalTime(text)
  if (!typed.ok) return typed
  let end = typed.value
  if (/\+1$/.test(text.trim()) && end < MINUTES_IN_DAY) end += MINUTES_IN_DAY
  end = startMin + lengthTo(startMin, end)
  const length = end - startMin
  if (length < MIN_BLOCK_MIN) return { ok: false, message: `Blok trwa najkrócej ${durationLabel(MIN_BLOCK_MIN)}.` }
  if (length > MAX_BLOCK_MIN) return { ok: false, message: `Najdłużej ${durationLabel(MAX_BLOCK_MIN)}.` }
  return { ok: true, value: end }
}

/** „+1 dzień” when the block ends on a later date than it starts on (after midnight of the day it starts on); null otherwise. */
export function nextDayNote(startMin: number, endMin: number): string | null {
  return Math.floor(endMin / MINUTES_IN_DAY) > Math.floor(startMin / MINUTES_IN_DAY) ? '+1 dzień' : null
}

/** The end of a block that follows another („po bloku”): not known by itself – the forecast's one, „ok. 14:30”; null – no forecast. */
export function forecastEndText(endMin: number | null | undefined): string | null {
  return endMin == null ? null : `ok. ${logicalClock(endMin)}`
}

/** „Zakończ o…” (D700): the entry of the menu of a running tile of „Dziś” and the button of its panel. */
export const END_AT_LABEL = 'Zakończ o…'

/** The line after „Zakończ o…” (D706): „Zakończono o 10:15” (with „Cofnij” beside it). */
export const endAtLineText = (minutes: number): string => `Zakończono o ${clock(minutes % MINUTES_IN_DAY)}`

/** Where the field of „Zakończ o…” may go (logical minutes): from the block's start to now; `initial` – what it shows first. */
export interface EndAtRange {
  from: number
  to: number
  initial: number
  /** A fixed block: its planned end (an end after it is written at it – as „Skończyłem”); null – none. */
  cap?: number | null
  /** Where it stood paused (logical minutes, from the pause to the resume): an end in one is written at its pause. */
  gaps?: ReadonlyArray<{ from: number; to: number }>
}

/** The end „Zakończ o…” writes for the minute typed (review r1 – the line says it): in a pause – the pause's start; a fixed block – at most its planned end. */
export function endAtWritten(range: Pick<EndAtRange, 'cap' | 'gaps'>, minute: number): number {
  const m = range.cap != null ? Math.min(minute, range.cap) : minute
  const gap = range.gaps?.find((g) => g.from < m && m <= g.to)
  return gap ? gap.from : m
}

/**
 * The field of „Zakończ o…” (D700): the hour typed („10:15”, „1015”) between the running block's start and now (logical minutes, both ends
 * allowed); anything else – the message the field shows („Wpisz godzinę od 9:00 do 10:40.”). `date` – the block's day: an hour its clock
 * skips is refused with the message of every field of a day's time (T422, CZ-3).
 */
export function parseEndAt(text: string, range: Pick<EndAtRange, 'from' | 'to'>, date?: string): Parsed<number> {
  const typed = parseLogicalTime(text)
  const span = `Wpisz godzinę od ${clock(range.from % MINUTES_IN_DAY)} do ${clock(range.to % MINUTES_IN_DAY)}.`
  if (!typed.ok) return { ok: false, message: span }
  // A logical minute of the night after (00:00–03:59 is +1440) and one of the day before – as the field's range has it.
  const at = typed.value
  if (at < range.from || at > range.to) return { ok: false, message: span }
  const skipped = date != null ? skippedHourOf(date, at) : null
  if (skipped) return { ok: false, message: skipped }
  return { ok: true, value: at }
}
