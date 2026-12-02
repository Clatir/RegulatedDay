/**
 * The axis of the configurator's slider (T3483, D727): not linear – the points −100, −the words…, 0, the words…, 100 stand at equal distances
 * and the last stretch on each side (the last word → ±100) is half as long, so the words the scale is made of get the room, not the range
 * nobody sets. Pure: no DOM – the row gives its width in pixels.
 *
 * A value on the axis is an integer in −100…100; near a word (6 px) it snaps to it; the keyboard moves it by 1.
 */
// Relative imports: the E2E specs use this file for the places on the axis (Playwright does not read the renderer's `@shared` alias).
import { roundHalfAway } from '../../../shared/engine/costScale'
import type { WizardScale } from '../../../shared/engine/costWizard'
import { COST_MAX, COST_MIN } from '../../../shared/model/blockCosts'

/** The radius, in pixels, in which a value snaps to a word of the scale (and to 0). */
export const SNAP_PX = 6

export interface AxisPoint {
  value: number
  /** 0…1 along the axis. */
  pos: number
  /** A word of the scale or 0 – the points the value snaps to; ±100 are the ends only. */
  snaps: boolean
}

/** The 15 points of the axis for a scale: −100, −s6 … −s1, 0, s1 … s6, 100, with their places (the end stretches half as long). */
export function axisPoints(scale: WizardScale): AxisPoint[] {
  const values = [COST_MIN, ...[...scale].reverse().map((n) => -n), 0, ...scale, COST_MAX]
  const last = values.length - 1
  // 12 stretches of one unit between the 13 snapping points and two of half a unit at the ends.
  const total = last - 1
  let at = 0
  return values.map((value, i) => {
    if (i > 0) at += i === 1 || i === last ? 0.5 : 1
    return { value, pos: at / total, snaps: i > 0 && i < last }
  })
}

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/** The place of a value on the axis, 0…1 (a value beyond −100…100 – the end; where the last word is 100, the end of the axis). */
export function posOf(value: number, scale: WizardScale): number {
  const pts = axisPoints(scale)
  const v = clamp(value, COST_MIN, COST_MAX)
  if (v >= COST_MAX) return 1
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    if (v > b.value) continue
    if (b.value === a.value) return b.pos
    return a.pos + ((v - a.value) / (b.value - a.value)) * (b.pos - a.pos)
  }
  return 1
}

/**
 * The value at a place of the axis (`pos` 0…1, the axis `widthPx` wide): the integer nearest to it, snapped to the nearest word (or 0) within
 * `SNAP_PX`, held to −100…100.
 */
export function valueAt(pos: number, scale: WizardScale, widthPx: number): number {
  const p = clamp(pos, 0, 1)
  const pts = axisPoints(scale)
  let near: AxisPoint | null = null
  let nearPx = SNAP_PX
  for (const pt of pts) {
    const px = Math.abs(pt.pos - p) * widthPx
    if (pt.snaps && px <= nearPx) {
      near = pt
      nearPx = px
    }
  }
  if (near) return near.value
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    if (p > b.pos) continue
    const t = b.pos === a.pos ? 1 : (p - a.pos) / (b.pos - a.pos)
    return clamp(roundHalfAway(a.value + t * (b.value - a.value)), COST_MIN, COST_MAX)
  }
  return COST_MAX
}

/** The keyboard step (← →): the value moved by `delta` (±1), as an integer held to −100…100. */
export const nudged = (value: number, delta: number): number => clamp(roundHalfAway(value) + delta, COST_MIN, COST_MAX)
