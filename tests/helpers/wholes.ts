// The narrow-width promise of the wholes (D1031): no clock, range, number with its unit or pool with its value is cut between
// two lines, and the page does not scroll sideways. For Playwright (phone at 390 px, a narrow window).
import type { Page } from '@playwright/test'

/** The elements marked as a whole (`[data-whole]`, `.num`) with more than one box on the page – their texts; none = the promise holds. */
export function brokenWholes(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-whole], .num'))
      .filter((el) => el.getClientRects().length > 1)
      .map((el) => el.textContent ?? '')
  )
}

/** True when the page is wider than its window (a sideways scroll bar would appear). */
export function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const root = document.documentElement
    return Math.max(root.scrollWidth, document.body?.scrollWidth ?? 0) > root.clientWidth
  })
}
