/**
 * The panels of „Dziś” put away (D883, TELN4): on „Dziś” everything but the axis, the day's row and the cards that ask can go – a computer: the top
 * of the window (`top`: the name and the bar „Teraz”), the side menu (`menu`), the panel „Dzień” (`side`); the phone: its top (`top`: the sync line
 * and the bar „Teraz”), the strip of the pools G E B C (`pools`), the menu at the bottom (`nav`). Put away stays away until shown again – the memory
 * of this device (`localStorage`, never the data folder); other screens show everything as before (the state applies on „Dziś” only). Independent of
 * D830: the phone's scroll takes away only a top that is shown.
 */
import { create } from 'zustand'
import { commitActiveField } from '../lib/commit'
import { setChromeHidden } from './phoneChrome'

export type DayPanel = 'top' | 'menu' | 'side' | 'pools' | 'nav'

/** A computer's panels – Ctrl+\ puts them away or brings them back together. */
export const PC_PANELS: readonly DayPanel[] = ['top', 'menu', 'side']
/** The phone's panels. */
export const PHONE_PANELS: readonly DayPanel[] = ['top', 'pools', 'nav']

const ALL: readonly DayPanel[] = ['top', 'menu', 'side', 'pools', 'nav']
export const DAY_PANELS_KEY = 'rd.dayPanels'

/** The id of a panel's element – its handles' `aria-controls`; `data-day-panel` marks the panel and what stands in its place away (T4692). */
export const panelId = (panel: DayPanel): string => `day-panel-${panel}`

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

/**
 * `hidden` – the panels away; `focus` – the panel whose handle takes the focus once it is drawn as the panel is now (a toggle by the keyboard: the
 * handle that did it is gone – T4693).
 */
export const useDayPanels = create<{ hidden: readonly DayPanel[]; focus: DayPanel | null }>(() => ({ hidden: readDayPanels(), focus: null }))

function keep(hidden: readonly DayPanel[]): void {
  // A panel goes away: the field being edited commits first (T4691 – an iPhone's tap of a handle leaves the focus in the field).
  if (hidden.some((p) => !useDayPanels.getState().hidden.includes(p))) commitActiveField()
  useDayPanels.setState({ hidden, focus: null })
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
 * Ctrl+\ (D883 p. 6): any of `onView` shown – all of `panels` go; all of them away – all of `panels` come back. `onView` – the panels drawn now (the
 * panel „Dzień” replaced by a block's panel is not – T4694); the other device's panels in the value stay as they are.
 */
export function allToggled(hidden: readonly DayPanel[], panels: readonly DayPanel[], onView: readonly DayPanel[] = panels): DayPanel[] {
  const allAway = onView.every((p) => hidden.includes(p))
  return ALL.filter((p) => (panels.includes(p) ? !allAway : hidden.includes(p)))
}

export function toggleAllPanels(panels: readonly DayPanel[], onView: readonly DayPanel[] = panels): void {
  keep(allToggled(useDayPanels.getState().hidden, panels, onView))
}

/** The phone's focus mode (D900): the panels a double tap of the day's row puts away and brings back together – the strip of the pools stays as it is. */
export const PHONE_FOCUS: readonly DayPanel[] = ['top', 'nav']

/**
 * D900: both of `panels` shown – both go; any of them away (both, or one) – both come back. The other panels in the value stay as they are.
 * Unlike Ctrl+\ (`allToggled`), one away and the other shown brings both back – the mode is left, never entered half.
 */
export function focusToggled(hidden: readonly DayPanel[], panels: readonly DayPanel[] = PHONE_FOCUS): DayPanel[] {
  const shown = panels.every((p) => !hidden.includes(p))
  return ALL.filter((p) => (panels.includes(p) ? shown : hidden.includes(p)))
}

/** The double tap of the phone's day row (D900): the top and the menu away or back; the top back is shown, not folded by a scroll (D830, as its icon). */
export function togglePhoneFocus(): void {
  const next = focusToggled(useDayPanels.getState().hidden)
  if (!next.includes('top')) setChromeHidden(false)
  keep(next)
}

/** After a toggle by the keyboard: the focus to the handle of `panel` as it is drawn now (its other handle, or the rail). */
export function focusHandleOf(panel: DayPanel): void {
  useDayPanels.setState({ focus: panel })
}

/** The panel put away – on „Dziś” only (`onToday`); elsewhere every panel is shown. */
export function usePanelAway(panel: DayPanel, onToday: boolean): boolean {
  const away = useDayPanels((s) => s.hidden.includes(panel))
  return onToday && away
}
