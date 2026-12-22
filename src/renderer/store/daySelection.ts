/**
 * The blocks selected on the axis of „Dziś” (D527, D1081): the screen publishes them while it is open, the palette (Ctrl K) reads them – its
 * actions on a block go to the block selected (the one whose panel is open is selected too). Nothing in the data folder; gone with the screen.
 */
import { create } from 'zustand'

export interface DaySelection {
  /** The day shown, null – the screen is not open. */
  date: string | null
  ids: readonly string[]
  /**
   * The block whose panel is open (null – none): drawn in spite of an unchecked calendar (D427), so never „ukryty” in a line of „Dziś” said
   * away from the screen (D428 – „Rozsuń”, `spreadDays`).
   */
  open: string | null
}

const NONE: DaySelection = { date: null, ids: [], open: null }

export const useDaySelection = create<DaySelection>(() => NONE)

/** The screen's selection as it is now (the same ids – no new state, no render of the palette). */
export function publishDaySelection(date: string, ids: readonly string[], open: string | null = null): void {
  const s = useDaySelection.getState()
  if (s.date === date && s.open === open && s.ids.length === ids.length && s.ids.every((id, i) => id === ids[i])) return
  useDaySelection.setState({ date, ids: [...ids], open })
}

/** The block of `date` whose panel „Dziś” has open now (null – none, or another day shown). */
export const openBlockOf = (date: string): string | null => {
  const s = useDaySelection.getState()
  return s.date === date ? s.open : null
}

export const clearDaySelection = (): void => useDaySelection.setState(NONE)
