/**
 * The words and the „Cofnij” of a day closed: „piątek 13.11.2026”, the toast after the ritual's „Zamknij dzień” (D563 P1) – one source for the ritual and for
 * the rows of the morning plan's list (D1108; the morning's closes go into the one „Cofnij” of „Zatwierdź” – `morningApprove.ts`).
 */
import { plDate, WEEKDAY_NAMES } from '@shared/format'
import { CONFIRM_PAST_KEPT_TEXT } from '@shared/groupText'
import type { CloseHow } from '@shared/model/events'
import { weekday } from '@shared/time/zone'
import { byPlanText } from '@shared/widget'
import { toast, undoToast } from '../../store/ui'

const CLOSED_AS: Record<CloseHow, string> = { asWritten: 'jak zapisano', free: 'wolny', unknown: 'bez danych', ritual: 'po rytuale' }

/** A day by its name: „piątek 13.11.2026”. */
export const dayTitle = (date: string): string => `${WEEKDAY_NAMES[weekday(date) - 1]} ${plDate(date)}`

/** The toast after a close of the ritual (D563): „Zamknięto piątek 13.11.2026: po rytuale”; with blocks taken by their plan (D1097) – „… · 9 według planu”. */
export const closedToastText = (date: string, how: CloseHow, byPlan = 0): string => `Zamknięto ${dayTitle(date)}: ${CLOSED_AS[how]}${byPlan > 0 ? ` · ${byPlanText(byPlan)}` : ''}`

/**
 * The toast with „Cofnij” after a close (D468, D563 P1): „Cofnij” undoes the events of that close
 * (`written`, T1081) through `run`, which says a refusal and reads the day again; a block it took „według planu” and changed since stays – said, as the
 * „Cofnij” of the confirmation alone says it (T6397). Nothing written – no toast.
 */
export function offerUndo(date: string, how: CloseHow, written: readonly string[], run: (what: () => Promise<{ ok: boolean; why: string | null }>) => unknown, byPlan = 0): void {
  const undo = async () => {
    const r = await window.rd.undoClose(date, [...written])
    if (r.ok && r.kept) toast(CONFIRM_PAST_KEPT_TEXT, 'info', 6000)
    return r
  }
  if (written.length) undoToast(closedToastText(date, how, byPlan), () => run(undo))
}
