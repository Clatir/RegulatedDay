/**
 * The phone's sheet of a group's blocks (D1020, D1021, D1024): „Równolegle z „…”” – a row for each block (its full name, its hours, „z przodu” / „w tle”, „trwa”) in the
 * order the caller gives (D1023 – `phoneGroups`). A row is a button of a finger (≥ 44 px): a tap opens the block's panel, a hold its menu (D1022 – the sheet covers the
 * axis, so no drag); a block running in the background has „Na pierwszy plan” beside its row (D1025 – the caller gives `onFront` only to it). „×”, the grip, a tap of the
 * dark backdrop and Esc close it; the page's shortcuts wait while it is open. Phone only – the computer has no such sheet.
 */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { blockFill, categoryStrong } from '@shared/theme'
import { menuBind } from '../../components/ContextMenu'
import { useCompact } from '../../components/compact'
import { Sheet, SHEET_BACKDROP } from '../../components/sheet'
import { cx } from '../../components/ui'
import { onModal, useEscapeLayer } from '../../lib/escape'
import { DIALOG_BACKDROP } from '../../lib/outside'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { usePressGesture, type Point } from '../../lib/usePressGesture'
import { useMachine, useTheme } from '../../store/machine'

/** A row of the sheet: one block of the group. */
export interface ParallelRow {
  id: string
  /** The block's full name (never cut – it wraps). */
  name: string
  /** Its hours as the screen says them („09:00–10:30”). */
  hours: string
  /** „z przodu” / „w tle”; null – neither (a collision of two blocks in front: only the group's front block says „z przodu”). */
  state: 'front' | 'background' | null
  /** Its category's colour (the fill and the left edge, as its tile). */
  color: string
  /** It runs now – „trwa” and the ring of a running tile. */
  running: boolean
  /** A tap: the block's panel. */
  onOpen: () => void
  /** A hold (or the right button, the menu key): the block's menu at `at`. */
  onMenu: (at: Point) => void
  /** D1025: „Na pierwszy plan” – only for a block running in the background (left out: no button). */
  onFront?: () => void
}

/** What the row says after its hours. */
export const PARALLEL_STATE_TEXT: Record<'front' | 'background', string> = { front: 'z przodu', background: 'w tle' }
/** D1025: the button of a block running in the background – the words of the block's menu. */
export const FRONT_TEXT = 'Na pierwszy plan'
/** D1025 (T5643): the same action on a group's row on the axis – short, so the row keeps room for its name; its accessible name stays `FRONT_TEXT`. */
export const FRONT_SHORT_TEXT = '↑ przód'

/** The second click of the double tap that opened the sheet comes within this after it. */
const DOUBLE_TAP_MS = 500

export function ParallelSheet({ title, rows, onClose }: { title: string; rows: readonly ParallelRow[]; onClose: () => void }) {
  const compact = useCompact()
  // D1022: a finger held on a row is its menu – never a grab (`onHold` answers false: nothing moves); a finger moved first scrolls the list.
  const press = usePressGesture(compact)
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  const box = useRef<HTMLDivElement>(null)
  const mounted = useRef(performance.now())
  useEscapeLayer(true, onClose)
  // D1007: a named modal dialog – the focus comes in, circles in it and goes back.
  useDialogFocus(box)
  useEffect(() => {
    const modal = onModal()
    return () => modal.off()
  }, [])
  return createPortal(
    <div
      className={SHEET_BACKDROP}
      {...{ [DIALOG_BACKDROP]: '' }}
      data-testid="parallel-sheet"
      onClick={(e) => {
        // The second click of a double tap on „+K w tle” (the sheet came under the finger) is no tap of the backdrop – only just after the sheet came (a double tap later closes it).
        if (e.target === e.currentTarget && !(e.detail >= 2 && performance.now() - mounted.current < DOUBLE_TAP_MS)) onClose()
      }}
    >
      <Sheet title={title} aria-label={title} boxRef={box} onClose={onClose}>
        <ul ref={press.area} className="flex flex-col gap-2 pb-[env(safe-area-inset-bottom)]" aria-label={title}>
          {rows.map((r) => {
            const menu = menuBind(r.onMenu)
            const said = [r.hours, r.state ? PARALLEL_STATE_TEXT[r.state] : null, r.running ? 'trwa' : null].filter(Boolean).join(' · ')
            return (
              <li key={r.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className={cx('flex min-h-[44px] min-w-0 flex-1 flex-col justify-center rounded-[3px] border-l-[3px] px-2.5 py-1.5 text-left', r.running && 'ring-1 ring-lamp')}
                  // The fill and the edge of the block's tile: the text and the muted text on it are pairs of `contrastPairs` („… na bloku …”).
                  style={{ background: blockFill(r.color, theme, brightness), borderLeftColor: categoryStrong(r.color, theme), touchAction: 'pan-y', WebkitTouchCallout: 'none' }}
                  data-testid={`parallel-row-${r.id}`}
                  data-parallel-row={r.id}
                  data-state={r.state ?? undefined}
                  data-running={r.running ? 'true' : undefined}
                  onClick={r.onOpen}
                  onContextMenu={menu.onContextMenu}
                  onKeyDown={menu.onKeyDown}
                  onPointerDown={(e) => {
                    press.start(e, { el: e.currentTarget, axes: 'y', onHold: () => false, onMenu: r.onMenu })
                  }}
                >
                  <span className="break-words text-[15px] leading-snug text-fg">{r.name}</span>
                  <span className="num text-[12.5px] text-muted">{said}</span>
                </button>
                {r.onFront && (
                  <button type="button" className="btn shrink-0" onClick={r.onFront} data-testid={`parallel-front-${r.id}`}>
                    {FRONT_TEXT}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </Sheet>
    </div>,
    document.body
  )
}
