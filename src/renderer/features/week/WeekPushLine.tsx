/**
 * „Przesunięto N bloków w K dniach · Cofnij” on top of „Tydzień” (D400): the window's line (`store/weekPush`) – it outlives the
 * page and stands to the end of `UNDO_LINE_MS` from the save – while a day of the batch still stands as it left it, or its
 * file cannot be read now (it is judged when „Cofnij” is clicked); „Cofnij” takes back those that stand, in one write
 * (`undoWeekLine`: what did not go through stays in the line).
 */
import { useMemo } from 'react'
import { UNDO_LINE_MS } from '@shared/widget'
import { useBusy } from '../../lib/busy'
import { useDayFiles } from '../../store/day'
import { useUndoOff } from '../../lib/undoStack'
import { runUndo } from '../../store/undo'
import { pressWeekPush, useWeekPush, weekPushLeft, type WeekPushLine as Line } from '../../store/weekPush'
import { undoWeekLine, weekPushStanding } from './weekActions'
import { weekPushLineText } from './weekText'
import { useFreshLine } from '../../components/GroupLine'
import { cx } from '../../components/ui'

export function WeekPushLine() {
  const line = useWeekPush((s) => s.line)
  // Without a line nothing is read: the days of a line are only asked for while it is there.
  return line && (weekPushLeft(line) > 0 || line.going) ? <WeekPushShown key={line.seq} line={line} /> : null
}

/** „Cofnij” of the line: by the window's stack (N23); a change the stack no longer has – the line's undo as it is. */
async function press(line: Line): Promise<void> {
  if (line.undoId != null && runUndo(line.undoId)) return
  await undoWeekLine()
}

export function WeekPushShown({ line }: { line: Line }) {
  const dates = useMemo(() => line.push.days.map((d) => d.date), [line.push])
  // Only the read of these very days counts (after the line is replaced or trimmed the old read is not it).
  const files = useDayFiles(dates, true)
  const [undoing, run] = useBusy()
  const busy = undoing || line.going === true
  const off = useUndoOff(line.undoId)
  const fresh = useFreshLine(line.until - UNDO_LINE_MS, 'week')
  if (!weekPushStanding(line.push, files)) return null
  return (
    <div className={cx('flex items-center gap-x-2 gap-y-3.5 self-start rounded-lg border border-line bg-raised px-3 py-1.5 text-[12.5px]', line.push.also && 'flex-wrap', fresh)} role="status" data-testid="week-pushed">
      <span>{weekPushLineText(line.push)}</span>
      {/* D708: „Rozsuń” – the push apart of before on a click; the line stays for the move's „Cofnij” alone. */}
      {line.push.act ? (
        <button type="button" className="btn" disabled={busy} onClick={() => void pressWeekPush(line.seq, 'act')} data-testid="week-pushed-act">
          {line.push.act.label}
        </button>
      ) : null}
      {line.push.also ? (
        <button type="button" className="btn" disabled={busy || off} onClick={() => void pressWeekPush(line.seq, 'also')} data-testid="week-pushed-also">
          {line.push.also.label}
        </button>
      ) : null}
      <button type="button" className="btn" disabled={busy || off} onClick={() => void run(() => press(line))} data-testid="week-pushed-undo">
        Cofnij
      </button>
    </div>
  )
}
