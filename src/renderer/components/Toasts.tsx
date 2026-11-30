// adapted from FI src/renderer/components/Toasts.tsx @ de81f2b
import { undoOff, useUndoLock } from '../lib/undoStack'
import { closeToast, useUi, type Toast } from '../store/ui'
import { runUndo } from '../store/undo'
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

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  // The buttons of the stack's changes are off while a step runs and for a folder no longer open (T2825).
  const lock = useUndoLock()
  return (
    <div className="pointer-events-none fixed right-3 bottom-3 z-[60] flex flex-col items-end gap-1.5" data-toast="">
      {toasts.map((t) => (
        <div
          key={t.id}
          // An error is announced at once (`alert`) and has „×”; one without an action and a time (no refusal of a field) stays until „×” closes it (UX18, D565 P26) – the others go by themselves.
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={cx(
            'pointer-events-auto max-w-[460px] animate-slide-up rounded border bg-raised px-3 py-1.5 text-[12.5px]',
            t.kind === 'error' ? 'border-rose/70' : t.kind === 'success' ? 'border-sea/60' : 'border-line-strong'
          )}
        >
          {t.kind === 'error' && <span className="mr-2 text-rose">Błąd</span>}
          {t.text}
          {t.action && (
            <button
              className="ml-3 font-medium text-lamp hover:underline"
              disabled={undoOff(lock, t.undoId ?? t.action.stack)}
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
      ))}
    </div>
  )
}
