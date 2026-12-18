// A phone's page at an hour of the logical day (T6254) – the rule of the hour: `tests/helpers/testClock.ts`.
import type { Page } from '@playwright/test'
import { shiftDate } from '../../src/shared/shiftDate'

export { runDayAt, TEST_MINUTE } from '../helpers/testClock'

const pinned = new WeakSet<Page>()

/**
 * The page's wall clock at `at` from now on, flowing as the real one; before `page.goto`. Only `Date` moves (`Date.now()`, `new Date()`, `Date()`) – the
 * same `shiftDate` as the computer's test runs (ZT1): the timers, `requestAnimationFrame` and `performance.now()` stay the browser's own. Playwright's
 * `page.clock` fakes those too, and a frame of its clock is not one of the page's – a scroll set in it was not dispatched yet when the test lifted the
 * finger (the momentum in `tel4.spec.ts`, D831). The shift is counted against the browser's clock, not this process's. A page opened again in the same
 * test keeps the clock it has.
 */
export async function pinClock(page: Page, at: number): Promise<void> {
  if (pinned.has(page)) return
  pinned.add(page)
  const shift = at - (await page.evaluate(() => Date.now()))
  await page.addInitScript(shiftDate, shift)
}
