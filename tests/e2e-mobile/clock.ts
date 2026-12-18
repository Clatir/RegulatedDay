// The hour a phone's test runs at (T6254). CI starts at any hour and the app counts in Europe/Warsaw, so a test written by day failed at night: a
// „+ Blok” at 01:30 found no free hour left in the logical day, a flexible block whose hour had passed stood at „now” beside the next one. A test that
// needs neither pins the page's clock to an hour of the logical day the run is in and seeds the data folder at the same instant (`seedDrive`'s `now`);
// the date and the weekday stay those of the run.
import type { Page } from '@playwright/test'
import { logicalDayOf, placeLogical } from '../../src/shared/time/day'

/** 15:00 Polish time – the hours CI ran these tests at while they passed (12–16). */
export const TEST_MINUTE = 15 * 60

/** The instant of `minute` (a logical minute: 04:00 = 240, 01:30 of the night after = 1530) of the logical day `now` is in. */
export function runDayAt(minute = TEST_MINUTE, now = Date.now()): number {
  return placeLogical(logicalDayOf(now), minute)
}

const pinned = new WeakSet<Page>()

/**
 * The page's wall clock at `at` from now on, flowing as the real one; before `page.goto`. Only `Date` moves (`Date.now()`, `new Date()`, `Date()`):
 * the timers, `requestAnimationFrame` and `performance.now()` stay the browser's own. Playwright's `page.clock` fakes those too, and a frame of its
 * clock is not one of the page's – a scroll set in it was not dispatched yet when the test lifted the finger (the momentum in `tel4.spec.ts`, D831).
 * The shift is counted against the browser's clock, not this process's. A page opened again in the same test keeps the clock it has.
 */
export async function pinClock(page: Page, at: number): Promise<void> {
  if (pinned.has(page)) return
  pinned.add(page)
  const shift = at - (await page.evaluate(() => Date.now()))
  await page.addInitScript((shift: number) => {
    const Real = Date
    const now = () => Real.now() + shift
    function Shifted(this: unknown, ...args: ConstructorParameters<DateConstructor>): Date | string {
      if (!new.target) return new Real(now()).toString()
      return args.length ? new Real(...args) : new Real(now())
    }
    Shifted.prototype = Real.prototype
    Object.assign(Shifted, { now, parse: Real.parse, UTC: Real.UTC })
    globalThis.Date = Shifted as unknown as DateConstructor
  }, shift)
}
