/**
 * A sticky head over the top of a scrolled box (the bands B+ of a computer's „Dziś”, T5717): it covers the top of the box, so what the box
 * puts in view – the focus of a tile (D1011), the axis opened at its hour (D563 P6), a drop of a sprawa (D384), the letters of the lanes – counts
 * the view as starting under it (T5850). The head tells its height to its scroll box as the custom property `--sticky-head` (inherited by all in
 * the box): a tile's `scroll-margin-top` (`STICKY_HEAD_MARGIN` – the focus stops under the head; the cards over the axis keep their own scroll), the
 * letters' `top`, and the code here.
 */
import { useLayoutEffect, type RefObject } from 'react'
import { scrollParent } from './axisScroll'

export const STICKY_HEAD_VAR = '--sticky-head'
/** D1117: the head of the days of „Tydzień” / „3 dni” in its scroll box – only what a new line of a change stands under (`GroupLine`, `useFreshLine`). */
export const LINE_TOP_VAR = '--line-top'
/** The class of a tile under a sticky head: the browser's scrolling it into view (its focus) stops under the head (none – 0). */
export const STICKY_HEAD_MARGIN = 'scroll-mt-[var(--sticky-head,0px)]'

/** The height of the sticky head over `box` (0 – none). */
export function stickyHeadPx(box: HTMLElement): number {
  return parseFloat(box.style.getPropertyValue(STICKY_HEAD_VAR)) || 0
}

/** The part of `box` on the screen not covered by its sticky head: its top under the head, its bottom. */
export function uncovered(box: HTMLElement): { top: number; bottom: number } {
  const r = box.getBoundingClientRect()
  return { top: r.top + stickyHeadPx(box), bottom: r.bottom }
}

/**
 * While `on`, `head` (sticky at the top of its scroll box) keeps its height in the box's `--sticky-head`, also as it changes (the line of the
 * cursor, the text's size, the window's width); off or gone – the property goes away. `name` – the property when it is not the view's own (`LINE_TOP_VAR`).
 */
export function useStickyHead(head: RefObject<HTMLElement | null>, on: boolean, name: string = STICKY_HEAD_VAR): void {
  useLayoutEffect(() => {
    const el = head.current
    const box = on && el ? scrollParent(el) : null
    if (!el || !box) return
    const put = () => box.style.setProperty(name, `${el.offsetHeight}px`)
    put()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(put)
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      box.style.removeProperty(name)
    }
  }, [head, on, name])
}
