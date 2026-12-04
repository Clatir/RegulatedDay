/**
 * D900 (T4904): a double tap of an element's empty part, told by the pointer's own events – `dblclick` of iOS is unreliable (WebKit often gives
 * none for a double tap of what is no control). A tap is a press lifted within `TAP_MOVE_PX` of where it went down (a finger that moved scrolls
 * or swipes); two taps within `DOUBLE_TAP_MS` and `DOUBLE_TAP_SLOP_PX` of one another are a double tap; a third begins anew. A press on a control
 * inside the element (a button, a field, a link) is that control's – it is no tap of the element and breaks a pair. The element should have
 * `touch-action: manipulation` (no zoom by a double tap). Any pointer: a mouse's double click does the same.
 */
import { useRef, type PointerEvent as ReactPointerEvent } from 'react'

export const DOUBLE_TAP_MS = 300
export const DOUBLE_TAP_SLOP_PX = 24
/** A press that moved further than this from where it went down is no tap. */
export const TAP_MOVE_PX = 10

/** What is inside the element but its own (a press there is no tap of the element). */
const CONTROL = 'button, a, input, select, textarea, label, [role="button"], [contenteditable="true"]'

export interface Tap {
  x: number
  y: number
  at: number
}

/** The next state after a `tap`: `last` – the tap that waits for its pair; `double` – this one made the pair. */
export function tapStep(last: Tap | null, tap: Tap): { last: Tap | null; double: boolean } {
  if (last && tap.at - last.at <= DOUBLE_TAP_MS && Math.hypot(tap.x - last.x, tap.y - last.y) <= DOUBLE_TAP_SLOP_PX) return { last: null, double: true }
  return { last: tap, double: false }
}

export interface DoubleTapHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
  onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void
}

/** The handlers of an element whose double tap does `onDouble`. */
export function useDoubleTap(onDouble: () => void): DoubleTapHandlers {
  const down = useRef<{ id: number; x: number; y: number } | null>(null)
  const last = useRef<Tap | null>(null)
  const act = useRef(onDouble)
  act.current = onDouble
  const own = (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as Element | null
    const control = target?.closest?.(CONTROL)
    return !control || !e.currentTarget.contains(control)
  }
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (!own(e)) {
        down.current = null
        last.current = null
        return
      }
      down.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    },
    onPointerUp: (e) => {
      const d = down.current
      down.current = null
      if (!d || d.id !== e.pointerId) return
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_MOVE_PX) {
        last.current = null
        return
      }
      const step = tapStep(last.current, { x: e.clientX, y: e.clientY, at: e.timeStamp })
      last.current = step.last
      if (step.double) act.current()
    },
    onPointerCancel: () => {
      down.current = null
      last.current = null
    }
  }
}
