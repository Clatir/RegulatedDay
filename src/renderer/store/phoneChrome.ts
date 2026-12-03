/**
 * The phone's top (D827, D830) – memory only, never written: the app starts with the bar „Teraz” folded to one line and everything shown.
 * `barOpen` – the bar unfolded by a tap of its line, until its „Zwiń” or the app's end. `hidden` – the sync line and the bar went away
 * while the content scrolled down (`useScrollAway` in the phone's shell sets it); the unfolded bar never goes away. A computer never
 * reads it: its window has no fold and no scroll-away.
 */
import { create } from 'zustand'

export interface PhoneChrome {
  barOpen: boolean
  hidden: boolean
}

export const usePhoneChrome = create<PhoneChrome>(() => ({ barOpen: false, hidden: false }))

/** The line tapped (true) or „Zwiń” (false); the unfolded bar is always on view. */
export function setBarOpen(open: boolean): void {
  usePhoneChrome.setState(open ? { barOpen: true, hidden: false } : { barOpen: false })
}

/** The scroll's verdict: away or back – never away while the bar is unfolded. */
export function setChromeHidden(hidden: boolean): void {
  const s = usePhoneChrome.getState()
  const next = hidden && !s.barOpen
  if (s.hidden !== next) usePhoneChrome.setState({ hidden: next })
}
