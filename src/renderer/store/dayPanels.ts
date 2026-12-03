/**
 * The panels of „Dziś” put away (D883, TELN4): on „Dziś” everything but the axis, the day's row and the cards that ask can go – a computer: the top
 * of the window (`top`: the name and the bar „Teraz”), the side menu (`menu`), the panel „Dzień” (`side`); the phone: its top (`top`: the sync line
 * and the bar „Teraz”), the strip of the pools G E B C (`pools`), the menu at the bottom (`nav`). Put away stays away until shown again – the memory
 * of this device (`localStorage`, never the data folder); other screens show everything as before (the state applies on „Dziś” only). Independent of
 * D830: the phone's scroll takes away only a top that is shown.
 */
import { create } from 'zustand'

export type DayPanel = 'top' | 'menu' | 'side' | 'pools' | 'nav'

/** A computer's panels – Ctrl+\ puts them away or brings them back together. */
export const PC_PANELS: readonly DayPanel[] = ['top', 'menu', 'side']
/** The phone's panels. */
export const PHONE_PANELS: readonly DayPanel[] = ['top', 'pools', 'nav']

const ALL: readonly DayPanel[] = ['top', 'menu', 'side', 'pools', 'nav']
export const DAY_PANELS_KEY = 'rd.dayPanels'

/** A kept value read back: the known panels, once each, in their order; anything else – none away. */
export function panelsFrom(raw: string | null): DayPanel[] {
  try {
    const v: unknown = raw == null ? [] : JSON.parse(raw)
    return Array.isArray(v) ? ALL.filter((p) => v.includes(p)) : []
  } catch {
    return []
  }
}

/** What this device keeps (storage that cannot be read – everything shown). */
export function readDayPanels(): DayPanel[] {
  try {
    return panelsFrom(localStorage.getItem(DAY_PANELS_KEY))
  } catch {
    return []
  }
}

export const useDayPanels = create<{ hidden: readonly DayPanel[] }>(() => ({ hidden: readDayPanels() }))

function keep(hidden: readonly DayPanel[]): void {
  useDayPanels.setState({ hidden })
  try {
    if (hidden.length) localStorage.setItem(DAY_PANELS_KEY, JSON.stringify(hidden))
    else localStorage.removeItem(DAY_PANELS_KEY)
  } catch {
    // No storage: the state lives until the app's end.
  }
}

/** One panel away (`true`) or back – a handle's tap, a swipe of the panel; the same state again changes nothing. */
export function setPanelHidden(panel: DayPanel, hidden: boolean): void {
  const now = useDayPanels.getState().hidden
  if (now.includes(panel) === hidden) return
  keep(hidden ? ALL.filter((p) => p === panel || now.includes(p)) : now.filter((p) => p !== panel))
}

/**
 * Ctrl+\ (D883 p. 6): any of `panels` shown – all of them go; all away – all come back. The other device's panels in the value stay as they are.
 */
export function allToggled(hidden: readonly DayPanel[], panels: readonly DayPanel[]): DayPanel[] {
  const allAway = panels.every((p) => hidden.includes(p))
  return ALL.filter((p) => (panels.includes(p) ? !allAway : hidden.includes(p)))
}

export function toggleAllPanels(panels: readonly DayPanel[]): void {
  keep(allToggled(useDayPanels.getState().hidden, panels))
}

/** The panel put away – on „Dziś” only (`onToday`); elsewhere every panel is shown. */
export function usePanelAway(panel: DayPanel, onToday: boolean): boolean {
  const away = useDayPanels((s) => s.hidden.includes(panel))
  return onToday && away
}
