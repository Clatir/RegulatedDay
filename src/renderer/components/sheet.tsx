/**
 * A sheet from the bottom (TEL5, T4251): on the phone the dialogs of the main window, the search and the small windows are
 * sheets – the full width of the screen, rounded at the top, the buttons within a thumb's reach, the safe area of the home
 * indicator under them. One layout for all of them: the window (`Dialog`) and the palette take it from here.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { cx } from './ui'

/** The dark layer behind a sheet: the sheet at the bottom of it; on the phone it ends over the keyboard (`--kb-inset`, D954 – on a computer the variable is none: the whole screen). */
export const SHEET_BACKDROP = 'fixed inset-x-0 top-0 bottom-[var(--kb-inset,0px)] z-50 flex items-end justify-center scrim'

/** How far the sheet's top edge is dragged down (px) to close it, and how fast (px/ms) a flick counts. */
const SHEET_CLOSE_PX = 90
const SHEET_FLICK = 0.6

/**
 * A drag of the sheet's grip down closes it (D846, T4474 – the block's sheet and the menu's): `style` moves the sheet, `grip` goes on the
 * grip (a touch of the screen, no scrolling of the page under it). `onClose` may answer later whether the sheet really closed (false – a
 * draft asks, the save was refused: the sheet stays and goes back; its error is the panel's to say, no rejection is left unhandled, T4368).
 */
export function useSheetDrag(onClose: () => void | boolean | Promise<void | boolean>): { style: CSSProperties; grip: Record<string, unknown> } {
  const [dy, setDy] = useState(0)
  const [dragging, setDragging] = useState(false)
  const grab = useRef<{ y: number; at: number; id: number } | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const grip = {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      grab.current = { y: e.clientY, at: e.timeStamp, id: e.pointerId }
      setDragging(true)
    },
    onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
      if (grab.current?.id === e.pointerId) setDy(Math.max(0, e.clientY - grab.current.y))
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
      const g = grab.current
      // Another finger let go: the grab goes on (cleared only by its own finger – never a sheet left half dragged, T4643).
      if (!g || g.id !== e.pointerId) return
      grab.current = null
      setDragging(false)
      const d = e.clientY - g.y
      if (d > SHEET_CLOSE_PX || (d > 30 && d / Math.max(1, e.timeStamp - g.at) > SHEET_FLICK)) {
        // Closing goes through the panel's rule; a sheet that stays open goes back to its place.
        void new Promise<void | boolean>((done) => done(onClose())).then(
          (closed) => {
            if (closed === false && alive.current) setDy(0)
          },
          () => {
            if (alive.current) setDy(0)
          }
        )
      } else setDy(0)
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
      // Another finger's cancel: the grab goes on, as with its let-go (T4643, T4657).
      if (grab.current?.id !== e.pointerId) return
      grab.current = null
      setDragging(false)
      setDy(0)
    }
  }
  return { style: { transform: dy ? `translateY(${dy}px)` : undefined, transition: dragging ? 'none' : undefined }, grip }
}

/** The sheet's grip and „×” (D846): one row at the top – the grip is the drag handle, „×” closes at a touch (44 pt). */
export function SheetGrabBar({ grip, onClose, testId }: { grip: Record<string, unknown>; onClose: () => void; testId?: string }) {
  return (
    <div className="flex shrink-0 items-center">
      <div className="flex h-[44px] flex-1 touch-none items-center justify-center" {...grip} data-testid={testId ? `${testId}-grip` : undefined}>
        <span className="h-[5px] w-10 rounded-full bg-line-strong" />
      </div>
      <button type="button" className="flex h-[44px] w-[52px] shrink-0 items-center justify-center text-[22px] leading-none text-muted" aria-label="Zamknij" onClick={onClose} data-testid={testId ? `${testId}-close` : undefined}>
        ×
      </button>
    </div>
  )
}

/** The dark layer's part above a sheet that must stay: a touch there closes it, and the status bar's strip is never the only place (P-25, D846). */
export const SHEET_TOP_BACKDROP_PX = 44
const SHEET_MAX = `calc(100% - ${SHEET_TOP_BACKDROP_PX}px - env(safe-area-inset-top, 0px))`
/** The least height a sheet with `top` keeps (its grip, its title and a field over the keyboard) before it covers what stands above it. */
const SHEET_ROOM = '22rem'

export function Sheet({ title, children, actions, full, boxRef, onClose, top = 0, ...rest }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; /** The whole screen (the search, a long form). */ full?: boolean; boxRef?: React.Ref<HTMLDivElement>; /** D846: the sheet has the grip and „×”, and keeps 44 pt of the backdrop above it. */ onClose?: () => void; /** What it leaves on view above it (px from the top of the screen), as long as it has `SHEET_ROOM` itself. */ top?: number; 'data-testid'?: string; 'aria-label'?: string }) {
  const drag = useSheetDrag(() => onClose?.())
  // D1007: the sheet is a named dialog – by its own label, else by its heading.
  const titleId = useId()
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={rest['aria-label']}
      aria-labelledby={rest['aria-label'] || title == null ? undefined : titleId}
      data-testid={rest['data-testid']}
      data-sheet={full ? 'full' : 'sheet'}
      className={cx('flex w-full animate-slide-up flex-col border border-b-0 border-line-strong bg-panel outline-none', full ? 'h-full' : onClose ? 'rounded-t-xl' : 'max-h-[92%] rounded-t-xl')}
      style={onClose ? { ...drag.style, maxHeight: top > 0 ? `max(calc(100% - ${top}px), min(${SHEET_MAX}, ${SHEET_ROOM}))` : SHEET_MAX } : undefined}
    >
      {onClose && <SheetGrabBar grip={drag.grip} onClose={onClose} testId="sheet" />}
      {title != null && <h2 id={titleId} className="shrink-0 border-b border-line px-4 py-3 text-[15px] font-medium">{title}</h2>}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-scroll overscroll-contain px-4 py-3">{children}</div>
      {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">{actions}</div>}
    </div>
  )
}

/**
 * A panel that stands beside a screen on a computer (the block's panel of a template, of a routine…) is, on the phone, over the whole
 * screen it belongs to (TEL5, T4251): the nearest `relative` ancestor is the screen. On a computer – as it is.
 */
export function PhonePanel({ compact, children }: { compact: boolean; children: ReactNode }) {
  if (!compact) return <>{children}</>
  return (
    <div className="absolute inset-0 z-30 flex bg-panel [&>aside]:w-full [&>aside]:border-l-0" data-testid="phone-panel">
      {children}
    </div>
  )
}
