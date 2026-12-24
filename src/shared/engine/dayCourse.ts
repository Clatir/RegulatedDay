/**
 * „Przebieg dnia” of the energy lanes B+ (D1031, T5690–T5697): the four pools G · E · B · C read at the moments of the day – now, the end of work,
 * the end of the day, the check-in, 12:00, the lowest forecast – and sampled from the check-in to the end of the day for the chart of the hover, and
 * `courseAt` – the pools at any minute (the cursor on the axis of the window, the end of a held block on the phone).
 *
 * One curve with the lanes beside the axis (1.24, D500): the course reads the very track „Dziś” draws (`dayAxis(...).energy` – the day's energy today
 * from now on, D688; from the assumed check-in a day to come and today before its own, T903, T2430) through the same smoothed curve (`poolCurves`,
 * `curveAt`) and the one rounding of the screen (`onScreen`), so a number of B+ never differs from the lanes'; „na rezerwie albo niżej” by the exact
 * value (D689, `atOrBelowReserve`). Pure: the instant of now is an input (no clock read here) – the window counts nothing new and asks the main
 * process for nothing.
 */
import { POOLS, type Pool } from '../model/categories'
import { logicalMinuteOf } from '../time/day'
import type { DayState } from './day'
import type { EnergyState } from './energy'
import { atOrBelowReserve, curveAt, energySpan, onScreen, poolCurves, type Curve, type OnScreen } from './energyCurve'
import type { EnergyTrack } from './energyTrack'
import { atOf, idxOf } from './grid'

/** The row „12:00” of the table of the hover (logical minute). */
export const NOON_MIN = 12 * 60
/** Two values of the curve this close are one (the cubic of a level segment may differ from its ends in the last bit). */
const SAME = 1e-9

/** Gone by, today or to come – which minutes are „było” and which „prognoza” (T5696). */
export type CourseWhen = 'past' | 'today' | 'future'

/** A pool at a minute: its number on the screen (`onScreen`), its exact value, „było” (`past`) or „prognoza”, at the reserve or below it (D689). */
export interface CourseValue {
  value: OnScreen
  exact: number
  past: boolean
  low: boolean
}

/** A pool at a moment of the day (logical minute `at`). */
export interface CourseMoment extends CourseValue {
  at: number
}

/** A point of the chart: the smoothed curve's value at `at`, not rounded (the drawing's), „było” or „prognoza”. */
export interface CoursePoint {
  at: number
  value: number
  past: boolean
}

/** The course of one pool. */
export interface PoolCourse {
  /** Now (today only – the line „teraz” of the axis). */
  now: CourseMoment | null
  /** The check-in you gave (null – the curve from the assumed one, T903, T2430). */
  checkIn: CourseMoment | null
  /** 12:00 – null before the chart's start (the check-in after noon). */
  noon: CourseMoment | null
  /** The end of work (`forecastWorkEnd`) – the full marker, „po pracy N”; null: a day without work, the end gone by, a day gone by (T5692). */
  afterWork: CourseMoment | null
  /** The end of the day – the bedtime (`bedtime.forecast`, the axis' „pora snu”), the empty marker (T5691); a bedtime past the curve – the curve's end (T5725). */
  dayEnd: CourseMoment | null
  /** The lowest from now (another day – from the chart's start) to the end of the curve (D690, T5693); its first minute. */
  min: CourseMoment | null
  /** The reserve – the same 0–100 as the values. */
  reserve: number
  /** The chart from `from` to `to` (T5694): the point at now is the last „było”, the forecast goes on from it. */
  points: CoursePoint[]
}

export interface DayCourse {
  date: string
  when: CourseWhen
  /** Counted from the assumed check-in (a day to come, today before its own – T903, T2430): the window says „przyjęte”, as the lanes do. */
  assumed: boolean
  /** The check-in it counts from accepted itself (D1111). */
  accepted?: true
  /** The logical minute of now (today only). */
  now: number | null
  /** The chart's span (logical minutes): the check-in (assumed – the wake) to the end of the day, now and the lowest within it (T5694). */
  from: number
  to: number
  reserve: number
  pools: Record<Pool, PoolCourse>
  /** The lowest forecast of the four pools (the strip „Teraz”: „Bodźce 15 o 17:30”, in ochre when `low`) – a tie: the order G · E · B · C. */
  lowest: (CourseMoment & { pool: Pool }) | null
  /** „Do końca pracy”: today, while the end of work is still ahead – its minute and the minutes left (real minutes, T5692). */
  workEnd: { at: number; leftMin: number } | null
  /** The smoothed curves the values are read from (`courseAt`). */
  curves: Readonly<Record<Pool, Curve>>
}

/** What the window already has for a counted day – a `DayModel` fits (`day`), and what `dayAxis` gets (`now`, `today`). */
export interface DayCourseInput {
  day: {
    date: string
    state: Pick<DayState, 'grid' | 'now' | 'wake' | 'bedtime' | 'forecastWorkEnd' | 'noWorkDay'>
    energy: Pick<EnergyState, 'known' | 'checkinAt' | 'accepted'>
  }
  /** The curve the lanes of „Dziś” draw: `dayAxis(...).energy` (null – the module off, a day gone by without a check-in: no course). */
  track: EnergyTrack | null
  /** The instant of now (ms) as `dayAxis` gets it – today; null: another day (today without it – the day's own now, `state.now`). */
  now: number | null
  /** Today's logical date (`logicalDayOf`). */
  today: string
}

/**
 * The course of the day (T5690), or null – no curve to read (the module off, a day gone by without a check-in, no span): as the lanes, which then
 * draw nothing.
 */
export function dayCourse(input: DayCourseInput): DayCourse | null {
  const { day, track, today } = input
  const span = energySpan(track)
  if (!track || !span) return null
  const { date, state, energy } = day
  const g = state.grid
  const curves = poolCurves(track)
  const reserve = track.reserve
  const lmOf = (idx: number) => logicalMinuteOf(date, atOf(g, idx))
  const within = (m: number) => Math.min(Math.max(m, span[0]), span[1])
  const when: CourseWhen = date < today ? 'past' : date > today ? 'future' : 'today'
  // Now as the axis puts its line „teraz” (`dayAxis`: the instant rounded to the minute, within the day).
  let nowIdx: number | null = null
  if (when === 'today') {
    const idx = input.now != null ? idxOf(g, input.now) : Math.min(state.now, g.length)
    if (idx >= 0 && idx <= g.length) nowIdx = idx
  }
  const nowAt = nowIdx != null ? lmOf(nowIdx) : null
  const course = { when, now: nowAt, reserve, curves }
  const moment = (p: Pool, at: number | null): CourseMoment | null => {
    const v = at == null ? null : valueAt(course, p, at)
    return v && { at: at!, ...v }
  }
  const assumed = track.assumed === true
  const checkInAt = !assumed && energy.known && energy.checkinAt != null ? lmOf(energy.checkinAt) : null
  const from = within(checkInAt ?? lmOf(state.wake))
  // T5725: a bedtime past the curve's end (the grid's last minute – the curve of the lanes stops a little before it) is read at that end – the empty marker stays.
  const dayEndAt = Math.min(lmOf(state.bedtime.forecast), Math.floor(span[1]))
  const workIdx = state.noWorkDay ? null : state.forecastWorkEnd
  const workAhead = workIdx != null && (when === 'future' || (nowIdx != null && workIdx > nowIdx))
  const workAt = workAhead ? lmOf(workIdx!) : null
  const minFrom = Math.ceil(Math.max(nowAt ?? from, span[0]))
  const mins = Object.fromEntries(POOLS.map((p) => [p, lowestOf(course, p, minFrom, Math.floor(span[1]))])) as Record<Pool, CourseMoment | null>
  const to = Math.max(from, within(Math.max(dayEndAt, nowAt ?? -Infinity, ...POOLS.map((p) => mins[p]?.at ?? -Infinity))))
  const pools = Object.fromEntries(
    POOLS.map((p) => {
      const atNoon = NOON_MIN >= from ? moment(p, NOON_MIN) : null
      const min = mins[p]
      const marks = [from, to, nowAt, checkInAt, atNoon?.at ?? null, workAt, dayEndAt, min?.at ?? null, ...curves[p].t]
      const times = [...new Set(marks.filter((m): m is number => m != null && m >= from && m <= to))].sort((a, b) => a - b)
      const points = times.map((at) => ({ at, value: curveAt(curves[p], at)!, past: pastAt(course, at) }))
      const pc: PoolCourse = { now: moment(p, nowAt), checkIn: moment(p, checkInAt), noon: atNoon, afterWork: moment(p, workAt), dayEnd: moment(p, dayEndAt), min, reserve, points }
      return [p, pc]
    })
  ) as Record<Pool, PoolCourse>
  let lowest: DayCourse['lowest'] = null
  for (const p of POOLS) {
    const m = mins[p]
    if (m && (!lowest || m.exact < lowest.exact - SAME)) lowest = { pool: p, ...m }
  }
  const workEnd = when === 'today' && workAt != null ? { at: workAt, leftMin: workIdx! - nowIdx! } : null
  return { date, when, assumed, ...(checkInAt != null && energy.accepted ? { accepted: true as const } : {}), now: nowAt, from, to, reserve, pools, lowest, workEnd, curves }
}

/**
 * The four pools at a logical minute (T5695) – the cursor on the axis of the window, the end of a held block on the phone: „było” up to now,
 * „prognoza” after it (a day gone by – all „było”, a day to come – all „prognoza”). Null outside the curve: before the check-in you gave (the energy
 * is unknown then – no marker, no caption) and past its end (the end of the axis); after the end of the day – the forecast, as far as the curve goes.
 */
export function courseAt(course: Pick<DayCourse, 'when' | 'now' | 'reserve' | 'curves'>, minute: number): Record<Pool, CourseValue> | null {
  const out = {} as Record<Pool, CourseValue>
  for (const p of POOLS) {
    const v = valueAt(course, p, minute)
    if (!v) return null
    out[p] = v
  }
  return out
}

/** „Było” or „prognoza” at a minute (T5694, T5696): today – up to now and now itself; a day gone by – each; a day to come – none. */
export function pastAt(course: Pick<DayCourse, 'when' | 'now'>, minute: number): boolean {
  return course.when === 'past' || (course.when === 'today' && course.now != null && minute <= course.now)
}

/** A pool at a minute of its curve; null outside it. */
function valueAt(course: Pick<DayCourse, 'when' | 'now' | 'reserve' | 'curves'>, p: Pool, minute: number): CourseValue | null {
  const v = curveAt(course.curves[p], minute)
  return v == null ? null : { value: onScreen(v), exact: v, past: pastAt(course, minute), low: atOrBelowReserve(v, course.reserve) }
}

/**
 * The lowest value of a pool's curve over the whole minutes [from, to] and its first minute (T5693): a later minute only when lower by more than
 * `SAME` – a level stretch at the minimum keeps its start.
 */
function lowestOf(course: Pick<DayCourse, 'when' | 'now' | 'reserve' | 'curves'>, p: Pool, from: number, to: number): CourseMoment | null {
  let at: number | null = null
  let low = Number.POSITIVE_INFINITY
  for (let m = from; m <= to; m++) {
    const v = curveAt(course.curves[p], m)
    if (v == null) continue
    if (at == null || v < low - SAME) at = m
    low = Math.min(low, v)
  }
  return at == null ? null : { at, value: onScreen(low), exact: low, past: pastAt(course, at), low: atOrBelowReserve(low, course.reserve) }
}
