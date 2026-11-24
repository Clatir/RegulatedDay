/**
 * The lines of all-day events (D406) on the window's stack of „Cofnij” (N23): „Usunięto „…” · Cofnij” and „Typ dnia „Wolne” na K dniach ·
 * Cofnij” are changes Ctrl+Z reaches after their line is gone too. One undo for the line's button and the stack (`undoAllDayLine`): a removal
 * – the record written again (only while none of its id is there); „Wolne” – the days that still stand as it left them (`undoFreeDays`), a
 * day not readable now stays to take back. Both write only edits of the queue: Ctrl+Y can do them again.
 */
import { allDayRemovedText } from '@shared/model/allDay'
import { registerUndo, UNDO_KEPT } from '../../lib/undoStack'
import { allDayRel, restoreAllDay } from '../../store/allDay'
import { dropAllDayLine, narrowFreeLine, showAllDayLine, useAllDayLines, type AllDayLinePage, type AllDayLineWhat } from '../../store/allDayLine'
import { rawRecord } from '../../store/data'
import { freeLineText } from './allDayView'
import { undoFreeDays } from './freeDays'

/** The words of a line (and of its change on the stack). */
export const allDayLineText = (what: AllDayLineWhat): string => (what.kind === 'removed' ? allDayRemovedText(what.title) : freeLineText(what.change.days.length))

/**
 * „Cofnij” of the line `which` (`what` – as it was shown; while the line stands, its days as they are left on it): what is still to take back
 * after it – null: nothing (the line is gone). The save starts at once (the stack's step sees it).
 */
export async function undoAllDayLine(which: number, what: AllDayLineWhat): Promise<AllDayLineWhat | null> {
  if (what.kind === 'removed') {
    // A record of its id there already (brought back elsewhere): nothing more to take back.
    const back = await restoreAllDay(what.raw)
    if (!back && rawRecord(allDayRel(String(what.raw.id))) == null) return what
    dropAllDayLine(which)
    return null
  }
  const line = useAllDayLines.getState().lines.find((l) => l.seq === which)
  const change = line?.kind === 'free' ? line.change : what.change
  const r = await undoFreeDays(change)
  const left = r.saved ? r.unreadable : change.days.map((d) => d.date).filter((d) => !r.undone.includes(d))
  if (left.length) {
    narrowFreeLine(which, left)
    return { kind: 'free', change: { days: change.days.filter((d) => left.includes(d.date)) } }
  }
  dropAllDayLine(which)
  return null
}

/** A line on top of `page` and its change on the window's stack; returns which line it is. */
export function showAllDayChange(page: AllDayLinePage, what: AllDayLineWhat, now = Date.now()): number {
  let which = 0
  let left: AllDayLineWhat = what
  const undoId = registerUndo({
    text: allDayLineText(what),
    at: now,
    redo: true,
    undo: async () => {
      const rest = await undoAllDayLine(which, left)
      if (!rest) return undefined
      left = rest
      return UNDO_KEPT
    }
  })
  which = showAllDayLine(page, what, now, undoId)
  return which
}
