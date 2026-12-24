/**
 * „Gorszy dzień” in the morning plan (D570, D587, N4): the button in the card's header – always, while the card stands (today), whatever
 * the step; accepted, in its place the mark „Gorszy dzień” with „Cofnij” (taken back – the button again). The proposal „Gorszy dzień?” is a row of the
 * card's list (`morningList.ts`, D1108) – only with the setting on (off by default, D570) and with a check-in worse in at least two
 * pools. Writes – `worseDayActions.ts`; one at a time with the card's other writes („Zatwierdź”, „Cofnij zatwierdzenie”): the card's
 * `busy` (T2546; own only where none is given).
 */
import { worseDayActive } from '@shared/model/worseDay'
import { withoutAway } from '../../lib/awayWords'
import { useBusy } from '../../lib/busy'
import type { DayModel } from '../../store/day'
import { useFeatures } from '../../store/features'
import { acceptWorseDay, undoWorseDay } from './worseDayActions'

/** The busy state of the card's writes (`useBusy`): one for every button of the card that writes. */
type Busy = ReturnType<typeof useBusy>

/** The header's part: „Gorszy dzień” (accept) – or, accepted, the mark „Gorszy dzień” with „Cofnij”. */
export function WorseDayHead({ model, busy: shared }: { model: DayModel; busy?: Busy }) {
  const own = useBusy()
  const on = useFeatures()
  const [busy, run] = shared ?? own
  const seen = model.data.dayFile
  if (worseDayActive(model.dayFile?.worseDay))
    return (
      <span className="flex items-center gap-1.5" data-testid="worse-day-mark">
        <span className="text-[12.5px] font-medium text-lamp">Gorszy dzień</span>
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => undoWorseDay(model.date, seen))} data-testid="worse-day-undo">
          Cofnij
        </button>
      </span>
    )
  return (
    <button type="button" className="btn" disabled={busy} title={withoutAway('Rutyny dnia w wersji na gorsze dni i wcześniejsza granica pracy – jedno „Cofnij”.', on)} onClick={() => void run(() => acceptWorseDay(model.date, seen))} data-testid="worse-day">
      Gorszy dzień
    </button>
  )
}
