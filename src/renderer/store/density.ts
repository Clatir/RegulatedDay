/**
 * The phone's „Gęstość” (D898, D899): dense (the default – 28–32 px controls with a 44 pt touch area around them, an axis of 44 px an hour, the strip
 * of the pools 34 px) or normal (the sizes of 1.48.0). The phone's shell feeds the choice (`src/mobile/density.ts`: kept on the phone, also `html[data-density]`
 * for the style sheet); the screens read it through `useDense()` / `usePpm()` – true only inside the phone's window (`CompactContext`), so a computer is
 * never dense. The store starts „normal”: a computer and every test of the computers' screens stay as they were.
 */
import { create } from 'zustand'
import { useCompact } from '../components/compact'

export type Density = 'dense' | 'normal'

export const useDensity = create<{ density: Density }>(() => ({ density: 'normal' }))

/** Pixels per minute of an axis: 66 px an hour on a computer and on the phone's „Zwykła”. */
export const PPM_NORMAL = 1.1
/** The phone's „Gęsta” axis: 44 px an hour. */
export const PPM_DENSE = 44 / 60

/** The phone's window with „Gęsta” on. */
export function useDense(): boolean {
  const compact = useCompact()
  return useDensity((s) => s.density) === 'dense' && compact
}

/** The scale of the axis for this window (one scale for the tiles, the drags, the drops, the scroll to the hour and the lanes). */
export function usePpm(): number {
  return useDense() ? PPM_DENSE : PPM_NORMAL
}
