/**
 * The lines of all-day events on top of „Dziś” and „Tydzień” (D406): „Usunięto „…” · Cofnij” and „Typ dnia „Wolne” na K
 * dniach · Cofnij”, 15 minutes (`store/allDayLine`). „Cofnij” of a removal brings the record back (only while none of its id
 * is there); of „Wolne” – the days that still stand as it left them (`undoAllDayLine`: a day not readable now stays on the line). Each line
 * is a change of the window's stack of „Cofnij” (N23, `allDayUndo.ts`): the button runs it by the stack.
 */
import { useBusy } from '../../lib/busy'
import { linesOf, useAllDayLines, type AllDayLine, type AllDayLinePage } from '../../store/allDayLine'
import { useUndoOff } from '../../lib/undoStack'
import { runUndo } from '../../store/undo'
import { allDayLineText, undoAllDayLine } from './allDayUndo'

export function AllDayLines({ page }: { page: AllDayLinePage }) {
  const lines = useAllDayLines((s) => s.lines)
  const mine = linesOf(lines, page)
  if (!mine.length) return null
  return (
    <div className="flex flex-col items-start gap-1" data-testid={`allday-lines-${page}`}>
      {mine.map((l) => (
        <LineView key={l.seq} line={l} />
      ))}
    </div>
  )
}

function LineView({ line }: { line: AllDayLine }) {
  const [busy, run] = useBusy()
  const off = useUndoOff(line.undoId)
  // By the window's stack (N23 – the step Ctrl+Z takes); a change the stack no longer has – the line's undo as it is.
  const undo = () =>
    run(async () => {
      if (line.undoId != null && runUndo(line.undoId)) return
      await undoAllDayLine(line.seq, line)
    })
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-1.5 text-[12.5px]" role="status" data-testid={line.kind === 'removed' ? 'allday-removed' : 'allday-free-set'}>
      <span>{allDayLineText(line)}</span>
      <button type="button" className="btn" disabled={busy || off} onClick={() => void undo()} data-testid="allday-line-undo">
        Cofnij
      </button>
    </div>
  )
}
