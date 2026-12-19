// The hour a test runs at (T6254, ZT1). CI starts at any hour and the app counts in Europe/Warsaw, so a test written by day failed at night: a
// „+ Blok” at 01:30 found no free hour left in the logical day, a flexible block whose hour had passed stood at „now” beside the next one. A test that
// needs neither pins the app's clock to an hour of the logical day the run is in – the phone's page (`pinClock`), the computer's app (`launch({ now })`)
// – and seeds the data folder at the same instant; the date and the weekday stay those of the run.
import { logicalDayOf, placeLogical } from '../../src/shared/time/day'

/** 15:00 Polish time – the hours CI ran these tests at while they passed (12–16). */
export const TEST_MINUTE = 15 * 60

/** The instant of `minute` (a logical minute: 04:00 = 240, 01:30 of the night after = 1530) of the logical day `now` is in. */
export function runDayAt(minute = TEST_MINUTE, now = Date.now()): number {
  return placeLogical(logicalDayOf(now), minute)
}

/**
 * The test's own clock beside an app launched with `launch({ now: at })` – called before the launch: the app counts its shift a moment later, so this
 * clock is never behind the app's (a change the app stamped „now” – „od dziś” – is in force by it) but ahead of it by the launch – seconds. A lower bound
 * of what the app wrote, or an instant the app must take as past, reads the app's own clock (`app.evaluate(() => Date.now())`).
 */
export function clockFrom(at: number): () => number {
  const shift = at - Date.now()
  return () => Date.now() + shift
}

/**
 * The whole run at another hour and day (ZT2, local only): the test process under `faketime` (`FAKETIME` and libfaketime in `LD_PRELOAD`). The app is
 * started without libfaketime – Electron and Chromium under it are 10–50× slower – and takes the test's clock: the computer's through RD_TEST_NOW
 * (`launch`), the phone's page through the test server's clock script (`tests/e2e-mobile/server.ts`).
 */
export function fakedRun(): boolean {
  return process.env.FAKETIME != null && (process.env.LD_PRELOAD ?? '').includes('faketime')
}
