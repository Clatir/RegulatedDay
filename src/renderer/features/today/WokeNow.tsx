/**
 * D1113: „Wstałem teraz” in the window – beside the field „pobudka” of today (the computer's heading, the phone's row of controls) and in Ctrl K, only
 * while the engine offers it (`wokeNow`: until 12:00, later than planned, nothing begun by hand). One click and one „Cofnij”, both judged and written by
 * the main process on the day as it is then (`window.rd.wokeNow` – the bar's „⋯” clicks the very same).
 */
import { useMemo } from 'react'
import { wokeNow, wokeNowHint, type WokeNow } from '@shared/engine/wokeNow'
import { WOKE_NOW_LABEL } from '@shared/widget'
import { useBusy } from '../../lib/busy'
import type { DayModel } from '../../store/day'
import { sayWokeNow } from './morningChange'

/** What „Wstałem teraz” would do on the day as counted now; null – not offered. */
export const wokeNowOf = (model: DayModel): WokeNow | null => wokeNow(model.ctx, model.state, model.dayFile)

/** The same for the page of the day: asked once, because on the phone the row of controls makes room for the button (T6573). */
export const useWokeNow = (model: DayModel, isToday: boolean): WokeNow | null => useMemo(() => (isToday ? wokeNowOf(model) : null), [model, isToday])

export function WokeNowButton({ model, offer }: { model: DayModel; offer: WokeNow }) {
  const [busy, run] = useBusy()
  return (
    <button type="button" className="btn h-[26px]" disabled={busy} title={wokeNowHint(offer)} onClick={() => void run(() => sayWokeNow(model.date))} data-testid="day-woke-now">
      {WOKE_NOW_LABEL}
    </button>
  )
}
