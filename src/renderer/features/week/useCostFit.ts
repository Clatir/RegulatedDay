/**
 * D996 (the phone's „Tydzień · 3 dni”): a tile of the columns whose four cost numbers do not fit its width says the cost as four small bars of the pools
 * (`TileCostBars`, as „Dziś”, D973) – the numbers are in the block's panel. The numbers are drawn first and measured: wider than the tile's inside – bars;
 * the width they needed is kept, so a tile that grows (a rotation, a smaller text) gets the numbers back. Other cost – measured anew. A computer never.
 */
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** The label's room at the tile's edges (its `right-px` and a pixel of air). */
const EDGE_PX = 2

/** Whether the cost label of the tile in `tile` has to be the bars: only while `on` (the phone, a tile that has the label in its corner); `key` – what the label says (the cost, its marks, its form): a change shows the numbers once more and measures anew. */
export function useCostBars(tile: RefObject<HTMLElement | null>, on: boolean, key: string): boolean {
  const [bars, setBars] = useState(false)
  // The width the numbers took when they were last on the screen (0 – not measured since the cost changed).
  const need = useRef({ key, px: 0 })
  // What the tile shows now – a state set to what it is already would still draw the tile once more.
  const shown = useRef(false)
  const show = (on: boolean) => {
    if (shown.current === on) return
    shown.current = on
    setBars(on)
  }
  useLayoutEffect(() => {
    const box = tile.current
    if (!on || !box) {
      show(false)
      return
    }
    if (need.current.key !== key) {
      // Another cost: the numbers have to be on the screen to be measured – the bars drawn now do not say their width.
      need.current = { key, px: 0 }
      if (shown.current) {
        show(false)
        return
      }
    }
    const check = () => {
      const label = box.querySelector<HTMLElement>('[data-cost-of]')
      if (label) need.current.px = label.scrollWidth
      if (!need.current.px) return
      show(need.current.px + EDGE_PX > box.clientWidth)
    }
    check()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(check)
    watch.observe(box)
    return () => watch.disconnect()
  }, [on, key, bars])
  return bars
}
