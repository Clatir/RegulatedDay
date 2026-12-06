/**
 * D1005 (UX-TEL-12): the effect of `tileFit` on a phone's tile – at a „Rozmiar tekstu” of 115 / 130 % it measures the tile's name, hours line and bars and puts what must give
 * way on the tile (`data-fit-hours="off"`, `data-fit-bars="off"`; `phone.css` hides them). Renders nothing visible; at 100 % it clears the marks – the tile is as it was.
 */
import { useLayoutEffect, useRef } from 'react'
import { textScaled } from '../../lib/textScaled'
import { BARS_ROOM_PX } from './TileCostBars'
import { tileFit } from './tileFitRules'

/** The natural single-line width of `el`'s text: a copy of it in the same font, never wrapped. */
function naturalWidth(el: HTMLElement): number {
  const cs = getComputedStyle(el)
  const probe = document.createElement('span')
  probe.textContent = el.textContent
  Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'nowrap', fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, letterSpacing: cs.letterSpacing, fontVariantNumeric: cs.fontVariantNumeric })
  el.parentElement!.append(probe)
  const w = probe.getBoundingClientRect().width
  probe.remove()
  return w
}

export function TileFit({ lines }: { lines: 1 | 2 }) {
  const mark = useRef<HTMLSpanElement>(null)
  const measure = useRef<() => void>(() => undefined)
  /** What the measure depends on, as it was measured last (the size of the text on or off, the tile's words, its marks, the lines): an unchanged tile is not measured again at a render of the axis. */
  const measured = useRef('')
  measure.current = () => {
    const tile = mark.current?.closest<HTMLElement>('[data-tile-id]')
    if (!tile) return
    if (!textScaled()) {
      tile.removeAttribute('data-fit-hours')
      tile.removeAttribute('data-fit-bars')
      return
    }
    const name = tile.querySelector<HTMLElement>('[data-tile-name]')
    const row = name?.parentElement
    if (!name || !row) return
    const cs = getComputedStyle(tile)
    const rowW = tile.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0
    const beside = [...row.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c !== name && c.offsetWidth > 0)
    const others = beside.reduce((sum, c) => sum + c.offsetWidth + gap, 0)
    const hours = tile.querySelector<HTMLElement>('[data-tile-hours]')
    const bars = tile.querySelector<HTMLElement>('[data-place="bars"]')
    const out = tileFit({ rowW, nameW: naturalWidth(name), others, lines, hoursW: hours ? naturalWidth(hours) : null, barsRoom: bars ? Math.max(BARS_ROOM_PX, bars.offsetWidth + 6) : null })
    if (hours) tile.setAttribute('data-fit-hours', out.hours ? 'on' : 'off')
    else tile.removeAttribute('data-fit-hours')
    if (bars) tile.setAttribute('data-fit-bars', out.bars ? 'on' : 'off')
    else tile.removeAttribute('data-fit-bars')
  }
  // Once per tile: the tile's width changing (the size of the text, a turn) measures again.
  useLayoutEffect(() => {
    const tile = mark.current?.closest<HTMLElement>('[data-tile-id]')
    if (!tile || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(() => measure.current())
    watch.observe(tile)
    return () => watch.disconnect()
  }, [])
  // At a render: only when the tile's words or marks changed.
  useLayoutEffect(() => {
    const tile = mark.current?.closest<HTMLElement>('[data-tile-id]')
    if (!tile) return
    const sig = `${textScaled() ? 1 : 0}|${lines}|${tile.textContent}|${tile.querySelector('[data-place="bars"]')?.childElementCount ?? -1}`
    if (sig === measured.current) return
    measured.current = sig
    measure.current()
  })
  return <span ref={mark} hidden />
}
