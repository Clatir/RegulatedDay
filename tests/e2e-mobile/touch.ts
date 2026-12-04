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
