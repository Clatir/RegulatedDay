/**
 * The look of a block's tile in the columns of „Tydzień” and „3 dni” (D1030, 6a): the panel's ground, a 1 px line, the category's stripe 4 px on the left;
 * the running block on the accent's soft ground with the accent's edge; a block taken off or not begun on a day gone by – on the hover's ground
 * (never a dimmed text: the colours stay on the contrast pairs of the panel and the hover). The ground and the line are the page's variables, so the brightness
 * of the dark mode dims them (`themeVars`); the stripe is the category's own colour in the mode (`categoryStrong`, its dim edge `blockEdgeDim`).
 */
import { blockEdgeDim, categoryStrong, type Theme } from '@shared/theme'

export interface TileLook {
  background: string
  /** The edge on the top, the right and the bottom. */
  border: string
  /** The stripe on the left (4 px). */
  stripe: string
}

export function tileLook(color: string, theme: Theme, state: { dim: boolean; running: boolean }): TileLook {
  if (state.running) return { background: 'var(--color-accent-soft)', border: 'var(--color-accent)', stripe: categoryStrong(color, theme) }
  if (state.dim) return { background: 'var(--color-hover)', border: 'var(--color-line)', stripe: blockEdgeDim(color, theme) }
  return { background: 'var(--color-panel)', border: 'var(--color-line)', stripe: categoryStrong(color, theme) }
}
