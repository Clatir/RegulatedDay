/**
 * The phone's top (D827, D830) – memory only, never written: the app starts with the bar „Teraz” folded to one line and everything shown.
 * `barOpen` – the bar unfolded by a tap of its line, until its „Zwiń” or the app's end. `hidden` – the sync line and the bar went away
 * while the content scrolled down (`useScrollAway` in the phone's shell sets it – the unfolded bar holds it while the window is in front;
 * under „Więcej” or „Telefon” the sync line goes away with their scroll). A computer never reads it: its window has no fold and no
 * scroll-away.
 */
import { create } from 'zustand'

export interface PhoneChrome {
  barOpen: boolean
  hidden: boolean
  /** How many times the window was left for „Więcej” or the phone's settings (D871): a pick mode and the selection end with each. */
  left: number
}

export const usePhoneChrome = create<PhoneChrome>(() => ({ barOpen: false, hidden: false, left: 0 }))

/** The window left for another tab of the phone (D871, T4647 – the shell calls it): the screens' pick mode ends, their selection is cleared. */
export function leaveWindow(): void {
  usePhoneChrome.setState((s) => ({ left: s.left + 1 }))
}

/** The line tapped (true) or „Zwiń” (false); the unfolded bar is always on view. */
export function setBarOpen(open: boolean): void {
  usePhoneChrome.setState(open ? { barOpen: true, hidden: false } : { barOpen: false })
}

/** The scroll's verdict: away or back (what holds it – the unfolded bar, a sheet – `useScrollAway` decides). */
export function setChromeHidden(hidden: boolean): void {
  if (usePhoneChrome.getState().hidden !== hidden) usePhoneChrome.setState({ hidden })
}
