/**
 * D1007 (UX-TEL-14): the focus of a sheet from the bottom that is no `Dialog` (the block's sheet, the quick entry's, the small window of a new block – a `Dialog` and the menu's sheet
 * have their own): the focus comes into it when it opens (the box itself, unless a field of it has it already – no keyboard comes up by this), Tab and Shift+Tab go round inside it (never
 * to the page under it), and when it closes the focus goes back to where it came from. A dialog standing over it (its own focus) is left alone: only the newest `aria-modal` takes the keys.
 */
import { useEffect, useState, type RefObject } from 'react'
import { FOCUSABLE_SELECTOR } from './focusable'
import { tabTarget } from './escape'

export function useDialogFocus(box: RefObject<HTMLElement | null>, enabled = true): void {
  // Read in the first render, before the box (or a field of it with `autoFocus`) takes the focus.
  const [origin] = useState(() => (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null))
  useEffect(() => {
    const b = box.current
    if (!enabled || !b) return
    if (!b.contains(document.activeElement)) b.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.defaultPrevented || !b.isConnected) return
      const active = document.activeElement
      // The focus in another dialog – a nested one or one over this – is that one's own.
      const inner = active instanceof Element ? active.closest('[role="dialog"]') : null
      if (inner && inner !== b) return
      if (!inner) {
        const modals = document.querySelectorAll('[role="dialog"][aria-modal="true"]')
        if (modals[modals.length - 1] !== b) return
      }
      const items = Array.from(b.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((x) => x.offsetParent !== null || getComputedStyle(x).position === 'fixed')
      const at = active instanceof HTMLElement && b.contains(active) ? items.indexOf(active) : -1
      const to = tabTarget(items.length, at, e.shiftKey)
      if (to == null) return
      e.preventDefault()
      ;(items[to] ?? b).focus()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      // Back to where it was – unless something else has the focus by now (a dialog opened by a pick).
      const now = document.activeElement
      if (origin?.isConnected && origin !== document.body && (!now || now === document.body || b.contains(now))) origin.focus({ preventScroll: true })
    }
  }, [enabled])
}
