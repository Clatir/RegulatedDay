// The finger's area of a control on the phone (D898): its box and, on „Gęsta”, the reach of its pseudo-element (`phone.css` – a button that looks 30 px high
// takes a finger over and under it, out to 44 pt).
import type { Locator, Page } from '@playwright/test'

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

/** Every animation that ends has ended and its last frame is drawn. A sheet slides in for 160 ms, and WebKit then finds under a point what stands there a moment later than the box it gives. */
export async function still(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

/** The points of a finger 44 high on `l` (its middle, 21 over it and 21 under it) that another element takes: where, what is there and its box – none, when all are `l`'s. */
export const missedTouch = (l: Locator): Promise<string[]> =>
  l.evaluate((e) => {
    const r = e.getBoundingClientRect()
    const box = (x: Element) => {
      const b = x.getBoundingClientRect()
      return `${b.top.toFixed(2)}–${b.bottom.toFixed(2)}`
    }
    return [-21, 0, 21].flatMap((dy) => {
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2 + dy)
      if (e.contains(at)) return []
      return [`${dy}: ${at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nic'} „${(at?.textContent ?? '').slice(0, 20)}” ${at ? box(at) : ''} zamiast „${e.textContent}” ${box(e)}`]
    })
  })
