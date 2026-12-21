/**
 * „Cofnij” of the calendar's line after a change of the type of days (D529): each day's edit taken back – its fields (the type, and what
 * a type that is no „zjazd” took away with it) to their values before – only while the day still stands as the change left it (the one rule
 * of the lines of „Tydzień” and of the free days, `takeBackDays`); a day changed since, here or on another computer, stays as it is and is said.
 * The toasts over edits of days (one day's type, „Skopiuj ten dzień do…”) take them back by the same rule (`undoDaysToast`).
 */
import { keptText } from '@shared/groupText'
import { UNDO_KEPT } from '../../lib/undoStack'
import { isSaved, readDayFiles, trySaveWith } from '../../store/data'
import { takeBackDays, undoUnreadableText, type DayEdit } from '../../store/dayUndo'
import { toast } from '../../store/ui'

/** What one „Cofnij” of edits of days came to. */
interface DaysTakenBack {
  /** The write went through (also when it wrote nothing). */
  saved: boolean
  /** The days changed since: they stayed as they are. */
  kept: number
  /** The days whose file cannot be read now: nothing was written at all. */
  unreadable: string[]
}

/**
 * The days back as before the change, in one write started at once (a step of the stack holds it). A day that cannot be read now is not
 * „changed since”: nothing is written and the change waits.
 */
async function takeBackDayEdits(days: readonly DayEdit[]): Promise<DaysTakenBack> {
  const r: DaysTakenBack = { saved: false, kept: 0, unreadable: [] }
  const out = await trySaveWith(async () => {
    const t = takeBackDays(days, await readDayFiles(days.map((d) => d.date)))
    r.kept = t.changed.length
    r.unreadable = t.unreadable
    return r.unreadable.length ? [] : t.back.map((x) => x.edit)
  })
  r.saved = isSaved(out)
  return r
}

/**
 * The days back as before the change. The words about the days that stayed (none – nothing to say). Throws when the write did not go
 * through or a day cannot be read now (nothing is written then) – the line stays for another try.
 */
export async function undoDayEdits(days: readonly DayEdit[]): Promise<string | void> {
  const r = await takeBackDayEdits(days)
  if (r.unreadable.length || !r.saved) throw new Error('not saved')
  return r.kept ? keptText(r.kept, 'day') : undefined
}

/**
 * „Cofnij” of a toast over edits of days (spec N23, as the line's `undoDayEdits`): a day changed since stays and is said (`keptText`); a day
 * that cannot be read now – nothing is written, said (`undoUnreadableText`), and `UNDO_KEPT`: the change stays on the stack for another try
 * (the toast is gone). `unsaved` – the words when the write did not go through (else its own toast is all there is).
 */
export async function undoDaysToast(days: readonly DayEdit[], unsaved?: string): Promise<typeof UNDO_KEPT | undefined> {
  const r = await takeBackDayEdits(days)
  if (r.unreadable.length) {
    toast(undoUnreadableText(r.unreadable), 'error', 6000)
    return UNDO_KEPT
  }
  if (!r.saved) {
    if (unsaved) toast(unsaved, 'error', 8000)
    return undefined
  }
  if (r.kept) toast(keptText(r.kept, 'day'), 'info', 6000)
  return undefined
}
