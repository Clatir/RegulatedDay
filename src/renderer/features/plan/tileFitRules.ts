/**
 * D1005 (UX-TEL-12): the phone's tile of the axis at a „Rozmiar tekstu” of 115 / 130 % – the name comes first. What stands beside it gives way: the hours line only
 * when it fits whole, the cost's bars only when the name still fits beside them (else no cost on the tile – the numbers are in the block's panel). A pure rule over
 * the measured widths (px); `TileFit` measures and puts the answer on the tile (`data-fit-hours`, `data-fit-bars`).
 */

/** What one wrapped line of a name loses at its end (a word that does not fit goes down whole). */
export const WRAP_SLACK_PX = 16

/** Does a text `textW` px wide in one line fit `lines` lines of `width` px (the words wrap – each line but the last may be that much shorter)? */
export function fitsLines(textW: number, width: number, lines: number): boolean {
  if (width <= 0) return false
  return textW <= width * lines - WRAP_SLACK_PX * (lines - 1)
}

export interface TileFitInput {
  /** The tile's inner width (its padding off). */
  rowW: number
  /** The name's natural width in one line. */
  nameW: number
  /** What stands beside the name in its row (a mark, the badges) with the gaps. */
  others: number
  /** How many lines the name has (1 – a low tile, 2). */
  lines: number
  /** The hours line's natural width; null – the tile has none. */
  hoursW: number | null
  /** The bars' room beside a text; null – the tile has no cost bars. */
  barsRoom: number | null
}

export interface TileFitResult {
  hours: boolean
  bars: boolean
}

export function tileFit(i: TileFitInput): TileFitResult {
  const hours = i.hoursW != null && i.hoursW <= i.rowW
  if (i.barsRoom == null) return { hours, bars: false }
  // A tile with the hours line has the bars at its bottom corner, beside that line; a lower one – at the name's last line.
  const bars = i.hoursW != null ? !hours || i.hoursW <= i.rowW - i.barsRoom : fitsLines(i.nameW, i.rowW - i.others - i.barsRoom, i.lines)
  return { hours, bars }
}
