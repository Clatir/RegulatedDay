/**
 * The blocks selected on the axis of „Dziś” (D527, D1081): the screen publishes them while it is open, the palette (Ctrl K) reads them – its
 * actions on a block go to the block selected (the one whose panel is open is selected too). Nothing in the data folder; gone with the screen.
 */
import { create } from 'zustand'

export interface DaySelection {
  /** The day shown, null – the screen is not open. */
  date: string | null
  ids: readonly string[]
}

const NONE: DaySelection = { date: null, ids: [] }

export const useDaySelection = create<DaySelection>(() => NONE)

/** The screen's selection as it is now (the same ids – no new state, no render of the palette). */
export function publishDaySelection(date: string, ids: readonly string[]): void {
  const s = useDaySelection.getState()
  if (s.date === date && s.ids.length === ids.length && s.ids.every((id, i) => id === ids[i])) return
  useDaySelection.setState({ date, ids: [...ids] })
}

export const clearDaySelection = (): void => useDaySelection.setState(NONE)
