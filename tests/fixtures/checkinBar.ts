/**
 * The day of the E2E `checkin-bar.spec.ts` (D1069): its morning plan's reminder came about 30 min before `now`, so the line „Jak się czujesz?” stands
 * while the test runs. The wake an hour before now (04:00–12:00), the reminder 1 min – 2 h after it (the settings' range), a work block an hour later
 * (a boundary to approve). Whole minutes only: a day's `wakeMin` and the reminder's minutes are integers – a fraction is no wake, the day keeps its
 * template's and the line comes hours later (T6119). Checked at many hours by `tests/fs/checkin-bar-seed.test.ts` (the E2E pins the app's clock at 10:00 – ZT1).
 */
import { logicalMinuteOf } from '../../src/shared/time/day'

/** The hours it serves (logical minutes): from 04:05, until 16:50 (the latest wake 12:00, its reminder 2 h after it, the line 3 h). */
export const CHECKIN_BAR_FROM = 4 * 60 + 5
export const CHECKIN_BAR_TO = 16 * 60 + 50

export interface CheckinBarPlan {
  /** Now – the whole logical minute. */
  nowMin: number
  /** The day's wake (a whole logical minute). */
  wakeMin: number
  /** The setting „po pobudce” of the morning plan's reminder. */
  afterWake: number
  /** The work block's start (a logical minute on the grid of 5). */
  at: number
}

export function checkinBarPlan(today: string, now: number): CheckinBarPlan {
  const nowMin = Math.floor(logicalMinuteOf(today, now))
  const wakeMin = Math.min(12 * 60, Math.max(4 * 60, nowMin - 60))
  // The reminder about 30 min before now (at least 1 min after the wake, at most 2 h).
  const afterWake = Math.min(120, Math.max(1, nowMin - 30 - wakeMin))
  return { nowMin, wakeMin, afterWake, at: Math.ceil((nowMin + 60) / 5) * 5 }
}
