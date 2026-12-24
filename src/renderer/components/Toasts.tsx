// adapted from FI src/renderer/components/Toasts.tsx @ de81f2b
import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { undoOff, useUndoLock } from '../lib/undoStack'
import { alsoToast, closeToast, onPhone, useUi, type Toast } from '../store/ui'
import { runUndo } from '../store/undo'
import { swipeReached } from './PanelHandle'
import { cx } from './ui'

/**
 * A click of the message's button: a „Cofnij” of the window's stack goes by the stack (N23 – the same step as Ctrl+Z, so Ctrl+Y can do it
 * again) and the message goes – also a message of an error whose „Cofnij” is that change again (T2832); a change the stack no longer has, and
 * any other action – as it always was: the message goes, the action runs.
 */
function pressToast(t: Toast): void {
  // A button of the stack's change off (a step runs, another folder): nothing – any other button works whatever runs (T2843).
  if (undoOff(useUndoLock.getState(), t.undoId ?? t.action?.stack)) return
  if (t.undoId != null && runUndo(t.undoId)) return closeToast(t.id)
  closeToast(t.id)
  // An error's „Cofnij” whose change the stack no longer has: only closed – it never runs the place's undo outside the stack (T2845).
  if (t.kind === 'error' && t.action?.label === 'Cofnij') return
  void t.action?.run()
}

/**
 * D976: on the phone a message goes when a finger drags it aside (`SWIPE_PX` of `PanelHandle`, mostly sideways – a scroll is no swipe). Plain
 * `pointer*` events with no capture and no `preventDefault`: a tap on „Cofnij” is a click as always. `touch-action: pan-y` lets the browser
 * scroll up and down only, so the sideways move reaches us instead of being taken by it.
 */
function useSwipeAway(id: number): Pick<React.HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'> {
  const at = useRef<{ pointer: number; x: number; y: number } | null>(null)
  const end = (e: ReactPointerEvent<HTMLElement>) => {
    if (at.current?.pointer === e.pointerId) at.current = null
  }
  return {
    onPointerDown: (e) => {
      if (!onPhone() || (e.pointerType === 'mouse' && e.button !== 0)) return
      if (at.current && !e.isPrimary) return
      at.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
    },
    onPointerMove: (e) => {
      const a = at.current
      if (!a || a.pointer !== e.pointerId) return
      const dx = e.clientX - a.x
      const dy = e.clientY - a.y
      if (swipeReached('left', dx, dy) || swipeReached('right', dx, dy)) {
        at.current = null
        closeToast(id)
      }
    },
    onPointerUp: end,
    onPointerCancel: end
  }
}

function ToastRow({ t, lock }: { t: Toast; lock: { busy: boolean; since: number } }) {
  const swipe = useSwipeAway(t.id)
  return (
    <div
      // An error is announced at once (`alert`) and has „×”; one without an action and a time stays until „×” closes it (UX18, D565 P26) – the others go by themselves.
      role={t.kind === 'error' ? 'alert' : 'status'}
      className={cx(
        'pointer-events-auto max-w-[460px] animate-slide-up rounded-lg border bg-raised px-3 py-1.5 text-[12.5px]',
        t.kind === 'error' ? 'border-rose/70' : t.kind === 'success' ? 'border-accent/60' : 'border-line-strong'
      )}
      style={{ touchAction: 'pan-y' }}
      data-testid="toast"
      {...swipe}
    >
      {t.kind === 'error' && <span className="mr-2 text-rose">Błąd</span>}
      {/* D1117: „Resztę też o ±N min” – the message stays until it is written. On the phone the two buttons stand in a row of their own, under the words
          (the room between them is the first one's: „Cofnij” in a row of its own – large letters – stands under it, not indented). */}
      {t.also ? <span className="phone:block">{t.text}</span> : t.text}
      {t.also && (
        <button className="ml-3 phone:mr-5.5 phone:-ml-2.5 font-medium text-lamp hover:underline" disabled={t.going === true || undoOff(lock, t.undoId)} onClick={() => void alsoToast(t.id)} data-testid="toast-also">
          {t.also.label}
        </button>
      )}
      {t.action && (
        <button
          className={cx('ml-3 font-medium text-lamp hover:underline', t.also && 'phone:-ml-2.5')}
          disabled={t.going === true || undoOff(lock, t.undoId ?? t.action.stack)}
          onClick={() => pressToast(t)}
          data-testid="toast-action"
        >
          {t.action.label}
        </button>
      )}
      {t.kind === 'error' && (
        <button className="ml-3 px-1 text-muted hover:text-fg" aria-label="Zamknij komunikat" title="Zamknij" onClick={() => closeToast(t.id)} data-testid="toast-close">
          ×
        </button>
      )}
    </div>
  )
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  // The buttons of the stack's changes are off while a step runs and for a folder no longer open (T2825).
  const lock = useUndoLock()
  return (
    <div className="pointer-events-none fixed right-3 bottom-3 z-[60] flex flex-col items-end gap-1.5" data-toast="">
      {toasts.map((t) => (
        <ToastRow key={t.id} t={t} lock={lock} />
      ))}
    </div>
  )
}
