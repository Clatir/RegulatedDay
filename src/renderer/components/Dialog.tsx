/**
 * A dialog of the main window: over the page, closed by Esc (one order of Esc – a field's edit first, then the dialog)
 * and by its own buttons. The main window's dialogs open only on your click (never by themselves, D229). Tab stays inside
 * it, the focus goes back where it was when it closes, and the pages' shortcuts wait meanwhile (A6-21).
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { onModal, tabTarget, topModal, useEscapeLayer } from '../lib/escape'
import { openerNow, restoreFocus, stepTabAfterOwnKeys, tabStops } from '../lib/useDialogFocus'
import { DIALOG_BACKDROP } from '../lib/outside'
import { FieldFocusContext, useCompact } from './compact'
import { Sheet, SHEET_BACKDROP } from './sheet'
import { cx } from './ui'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Dialog({
  title,
  children,
  actions,
  onClose,
  wide,
  xwide,
  keepOnBackdrop,
  centered,
  typing,
  ...rest
}: {
  title: ReactNode
  children: ReactNode
  actions?: ReactNode
  onClose: () => void
  wide?: boolean
  /** The widest (the list of the sliders of „Pokaż na skali”, D734). */
  xwide?: boolean
  /** A press on the dark backdrop does not close it (a window with work not saved, T3599); Esc and its own buttons still do. */
  keepOnBackdrop?: boolean
  /** In the middle of the screen, not at its top (D463: the window of a new thing made from a list). */
  centered?: boolean
  /**
   * The window's purpose is typing a text (a new thing's name, D872): on the phone its first field takes the cursor – the keyboard comes up.
   * Without it the phone focuses the window (or its `data-autofocus` button) – no keyboard at every opening; a computer – always the first field.
   */
  typing?: boolean
  'data-testid'?: string
}) {
  useEscapeLayer(true, onClose)
  // The phone (TEL5, T4251): the dialog is a sheet from the bottom, the whole width of the screen.
  const compact = useCompact()
  const fieldsFocus = !compact || typing === true
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The phone: also the button just tapped (WebKit focuses none by a tap – T5534).
    const before = compact ? openerNow() : document.activeElement instanceof HTMLElement ? document.activeElement : null
    const modal = onModal()
    // The first field (or the box) takes the focus, so keys go to the dialog – on the phone a field only in a window for typing (D872).
    const first = box.current?.querySelector<HTMLElement>(fieldsFocus ? 'input, textarea, select, button[data-autofocus]' : 'button[data-autofocus]')
    ;(first ?? box.current)?.focus()
    // Tab of the whole document while this is the newest dialog: also with the focus gone to the body (a button that
    // went away or was disabled), it comes back in – never to the page under the overlay.
    const onKey = (e: KeyboardEvent) => {
      const b = box.current
      if (e.key !== 'Tab' || e.defaultPrevented || !b || topModal() !== modal.id) return
      // The phone (WebKit skips buttons on Tab – T5534): every step the app's own, after the focused field's keys; a computer – the browser's in the middle.
      if (compact) return stepTabAfterOwnKeys(e, b, () => tabStops(b, FOCUSABLE))
      const items = Array.from(b.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null)
      const active = document.activeElement
      const index = active instanceof HTMLElement && b.contains(active) ? items.indexOf(active) : -1
      const to = tabTarget(items.length, index, e.shiftKey)
      if (to == null) return
      e.preventDefault()
      ;(items[to] ?? b).focus()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      modal.off()
      if (before?.isConnected) {
        if (compact) restoreFocus(before)
        else before.focus()
      }
    }
  }, [])
  if (compact)
    return (
      <div className={SHEET_BACKDROP} onMouseDown={(e) => e.target === e.currentTarget && !keepOnBackdrop && onClose()} {...{ [DIALOG_BACKDROP]: '' }}>
        <Sheet title={title} actions={actions} boxRef={box} data-testid={rest['data-testid']}>
          <FieldFocusContext.Provider value={fieldsFocus}>{children}</FieldFocusContext.Provider>
        </Sheet>
      </div>
    )
  return (
    // The overlay is the dialog's own (`DIALOG_BACKDROP`): a press on it is never a click „elsewhere” of the part below.
    <div
      className={cx('fixed inset-0 z-50 flex justify-center overflow-y-auto bg-black/50 px-4 py-10', centered ? 'items-center' : 'items-start')}
      onMouseDown={(e) => e.target === e.currentTarget && !keepOnBackdrop && onClose()}
      {...{ [DIALOG_BACKDROP]: '' }}
    >
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        data-testid={rest['data-testid']}
        className={cx('flex w-full animate-fade-in flex-col rounded-lg border border-line-strong bg-panel outline-none', xwide ? 'max-w-[1120px]' : wide ? 'max-w-[760px]' : 'max-w-[520px]')}
      >
        <h2 className="border-b border-line px-4 py-2.5 text-[14px] font-medium">{title}</h2>
        <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto px-4 py-3">{children}</div>
        {actions && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-2.5">{actions}</div>}
      </div>
    </div>
  )
}
