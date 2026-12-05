/**
 * D958: the phone's „Dziś” hides the strip of all-day events while the day has none; „+ Wydarzenie całodniowe” of the day's „⋯” asks the strip (`AllDayBar`)
 * for the card of a new event on that day. A request counts once (`seq`): a strip that mounts later does not open a card for an old one.
 */
import { create } from 'zustand'

interface AllDayAskState {
  ask: { date: string; seq: number } | null
}

export const useAllDayAsk = create<AllDayAskState>(() => ({ ask: null }))

/** The card of a new all-day event on `date`. */
export const askAllDay = (date: string): void => useAllDayAsk.setState((s) => ({ ask: { date, seq: (s.ask?.seq ?? 0) + 1 } }))
