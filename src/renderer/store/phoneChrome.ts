/**
 * The phone's top (D827, D830) – memory only, never written: the app starts with the line of the bar „Teraz” and everything shown.
 * `now` – the sheet „Teraz” opened by a tap of the line (D1127, `app/PhoneNow.tsx`); one sheet at a time, so whatever opens another one closes it. `hidden` – the sync line and
 * the bar went away while the content scrolled down (`useScrollAway` in the phone's shell sets it – an open sheet holds it; under „Więcej” or „Telefon” the sync line goes away
 * with their scroll). A computer never reads it: its window has no sheet and no scroll-away.
 */
import { create } from 'zustand'
import { TITLE_MAX } from '@shared/model/requests'

export interface PhoneChrome {
  /** The sheet „Teraz” open – `steps`: the line of the routine whose „Kroki ▸” asked for it; null – closed. */
  now: { steps: string | null } | null
  hidden: boolean
  /** What is typed in the sheet's field „Do Skrzynki” – it survives the sheet's closing (D847, as `usePhoneTab.quickText` of „Dodaj”), until it is saved; `quickAsRequest` (D1122) goes with it. */
  quickText: string
  quickAsRequest: boolean
  /** How many times the window was left for „Więcej” or the phone's settings (D871): a pick mode and the selection end with each. */
  left: number
}

export const usePhoneChrome = create<PhoneChrome>(() => ({ now: null, hidden: false, quickText: '', quickAsRequest: false, left: 0 }))

/** The window left for another tab of the phone (D871, T4647 – the shell calls it): the screens' pick mode ends, their selection is cleared, its sheet „Teraz” closes. */
export function leaveWindow(): void {
  usePhoneChrome.setState((s) => ({ left: s.left + 1, now: null }))
}

/** The line tapped – the sheet „Teraz” opens (D1127), the line on view over it; `steps` – on the steps of that routine („Kroki ▸” of the row under the line). */
export function openNow(steps: string | null = null): void {
  usePhoneChrome.setState({ now: { steps }, hidden: false })
}

export function closeNow(): void {
  if (usePhoneChrome.getState().now) usePhoneChrome.setState({ now: null })
}

/** The field of the sheet opened: with the text left in it, an empty one as a task's – or as a request's (`request` – „+ Prośba do kolejki”). */
export function openNowField(request: boolean): void {
  usePhoneChrome.setState((s) => ({ quickAsRequest: request || (s.quickAsRequest && !!s.quickText.trim()) }))
}

/** Its title saved (also after the sheet was closed): only that text goes, never one typed meanwhile. */
export function nowFieldSaved(title: string): void {
  if (usePhoneChrome.getState().quickText.slice(0, TITLE_MAX) === title) usePhoneChrome.setState({ quickText: '', quickAsRequest: false })
}

/** The scroll's verdict: away or back (what holds it – a sheet – `useScrollAway` decides). */
export function setChromeHidden(hidden: boolean): void {
  if (usePhoneChrome.getState().hidden !== hidden) usePhoneChrome.setState({ hidden })
}
