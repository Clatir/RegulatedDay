// The finger's area of a control on the phone (D898): its box and, on „Gęsta”, the reach of its pseudo-element (`phone.css` – a button that looks 30 px high
// takes a finger over and under it, out to 44 pt).
import type { Locator } from '@playwright/test'

/** The height of the area a finger takes on the control: its own, plus what its `::after` reaches over and under it. */
export const touchHeight = (loc: Locator): Promise<number> =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el, '::after')
    if (s.content === 'none' || s.position !== 'absolute') return r.height
    const px = (v: string) => (v === 'auto' ? 0 : parseFloat(v) || 0)
    return r.height + Math.max(0, -px(s.top)) + Math.max(0, -px(s.bottom))
  })

/**
 * A finger's tap on `l`, right at every „Rozmiar tekstu”. The text of 115 and 130 % scales the whole page, and Playwright's WebKit sends a touch without that scale: it lands beside a small
 * button (`tel4.spec.ts`; an iPhone gives the page its own coordinates). There the element gets a click instead – the event the app takes from a finger's tap too.
 */
export async function press(l: Locator, o?: { position: { x: number; y: number } }): Promise<void> {
  const page = l.page()
  const webkit = page.context().browser()?.browserType().name() === 'webkit'
  const scaled = webkit && (await page.evaluate(() => window.innerWidth)) !== page.viewportSize()!.width
  await (scaled ? l.click(o) : l.tap(o))
}
