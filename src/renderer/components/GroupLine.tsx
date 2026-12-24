/**
 * „Zmieniono 4 bloki · najniższa energia 52 → 44 · Cofnij” (D529, T1541): the line of a view after a change of a selection – in the window,
 * with a second button when the change offers one (D708: „Nakłada się na 2 bloki · Rozsuń · Cofnij”),
 * above the view's columns, list or calendar. The window's line (`store/groupLine`) stands to the end of `UNDO_LINE_MS`; „Cofnij” takes the
 * change back once and the line goes. The view says where it stands (`className`); the look is the one of `WeekPushLine`. Over an axis scrolled down a new line
 * stays in view as long as a message in the corner would (`useFreshLine`, D1117), then it stands in its place.
 */
import { useEffect, useState } from 'react'
import { UNDO_LINE_MS } from '@shared/widget'
import { actGroupLine, alsoGroupLine, groupLineLeft, undoGroupLine, useGroupLine, type GroupLineState, type GroupView } from '../store/groupLine'
import { useUndoOff } from '../lib/undoStack'
import { UNDO_MS } from '../store/ui'
import { useWeekPush } from '../store/weekPush'
import { runUndo } from '../store/undo'
import { cx } from './ui'

/** The views with an axis of hours: the line stands over it, out of the view of a scrolled one. */
const OVER_AXIS: ReadonlySet<GroupView> = new Set(['today', 'week'])

/**
 * D1117: the classes of a line made at `at` over a scrolled axis – for `UNDO_MS` it sticks under the head of the view (the bands of „Dziś”, the days' heading of
 * „Tydzień”), so that „Rozsuń”, „Resztę też…” and „Cofnij” are where the block was just dropped; after it – none. „Tydzień” has two lines (a move of one
 * block – `store/weekPush`, a group's): only the newer sticks, or one would cover the other.
 */
export function useFreshLine(at: number | undefined, view: GroupView): string | undefined {
  const [, again] = useState(0)
  const newer = useNewestWeekLine()
  const left = at == null || !OVER_AXIS.has(view) || (view === 'week' && at < newer) ? 0 : at + UNDO_MS - Date.now()
  const fresh = left > 0
  useEffect(() => {
    if (!fresh) return
    const t = setTimeout(() => again((n) => n + 1), left)
    return () => clearTimeout(t)
  }, [at, fresh])
  if (!fresh) return undefined
  return cx('sticky', view === 'today' ? 'top-[var(--sticky-head,0px)] z-10' : 'top-[var(--line-top,0px)] z-[45]')
}

/** When the newest of the two lines over the columns was made; 0 – none stands. */
function useNewestWeekLine(): number {
  const group = useGroupLine((s) => s.lines.week?.at ?? 0)
  const move = useWeekPush((s) => (s.line ? s.line.until - UNDO_LINE_MS : 0))
  return Math.max(group, move)
}

/** „Cofnij” of the line: by the window's stack (N23 – the step Ctrl+Z takes); a change the stack no longer has – the line's undo as it is. */
async function press(view: GroupView, line: GroupLineState): Promise<void> {
  if (line.undoId != null && runUndo(line.undoId)) return
  await undoGroupLine(view)
}

export function GroupLine({ view, className }: { view: GroupView; className?: string }) {
  const line = useGroupLine((s) => s.lines[view])
  const off = useUndoOff(line?.undoId)
  const fresh = useFreshLine(line?.at, view)
  // A line whose undo is running stays whatever the time (the store takes it away when the undo ends).
  if (!line || (groupLineLeft(line) <= 0 && !line.undoing)) return null
  return (
    // The text alone is the status (a window's message: a press on it is never „elsewhere”); „Cofnij” is not – a press on it leaves what is open
    // (a menu, a new block's panel) like a press on any other button.
    // With „Resztę też…” the buttons go under the words where they do not fit beside them (the phone) – `gap-y-3.5`: 30 px high and 44 pt for a finger in both rows.
    <div className={cx('flex items-center gap-x-2 gap-y-3.5 self-start rounded-lg border border-line bg-raised px-3 py-1.5 text-[12.5px]', line.also && 'flex-wrap', fresh, className)} data-testid={`group-line-${view}`}>
      <span role="status">{line.text}</span>
      {/* D708: „Rozsuń”, „Przesuń resztę o N min” – on a click only. */}
      {line.act ? (
        <button type="button" className="btn" disabled={line.undoing} onClick={() => void actGroupLine(view)} data-testid={`group-line-${view}-act`}>
          {line.act.label}
        </button>
      ) : null}
      {/* D1117: „Resztę też o ±N min” – the rest of the day after the block moved. */}
      {line.also ? (
        <button type="button" className="btn" disabled={line.undoing || off} onClick={() => void alsoGroupLine(view)} data-testid={`group-line-${view}-also`}>
          {line.also.label}
        </button>
      ) : null}
      <button type="button" className="btn" disabled={line.undoing || off} onClick={() => void press(view, line)} data-testid={`group-line-${view}-undo`}>
        Cofnij
      </button>
    </div>
  )
}
