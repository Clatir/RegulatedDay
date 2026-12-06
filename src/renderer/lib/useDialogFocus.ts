/**
 * D1007 (UX-TEL-14): the focus of a sheet from the bottom that is no `Dialog` (the block's sheet, the quick entry's, the small window of a new block – a `Dialog` and the menu's sheet
 * have their own): the focus comes into it when it opens (the box itself, unless a field of it has it already – no keyboard comes up by this), Tab and Shift+Tab go round inside it (never
 * to the page under it), and when it closes the focus goes back to where it came from. A dialog standing over it (its own focus) is left alone: only the newest `aria-modal` takes the keys.
 * T5534: every Tab is the app's own step (`stepTabAfterOwnKeys` – WebKit skips buttons on Tab, its step left the sheet), after the focused field's own keys; where it
 * came from is also the button last pressed (`openerNow` – WebKit focuses no button by a click or a tap: the focus was on the body, nothing to go back to).
 */
import { useEffect, useState, type RefObject } from 'react'
import { FOCUSABLE_SELECTOR } from './focusable'
import { tabStep } from './escape'

/** The element last pressed (its focusable part) and when – the opener of a sheet where a press focuses no button (WebKit). */
let lastPress: { el: HTMLElement; at: number } | null = null
let watching = false
const PRESS_FRESH_MS = 1500

function watchPresses(): void {
  if (watching || typeof document === 'undefined') return
  watching = true
  document.addEventListener(
    'pointerdown',
    (e) => {
      const el = e.target instanceof Element ? e.target.closest(FOCUSABLE_SELECTOR) : null
      lastPress = el instanceof HTMLElement ? { el, at: Date.now() } : null
    },
    true
  )
}

/** Where the focus goes back when a sheet or a phone's window closes: the focused element, else the one pressed a moment ago (T5534). */
export function openerNow(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const active = document.activeElement
  if (active instanceof HTMLElement && active !== document.body) return active
  return lastPress && lastPress.el.isConnected && Date.now() - lastPress.at < PRESS_FRESH_MS ? lastPress.el : null
}

watchPresses()

/** The stop after (Shift: before) an element that is none of them, round. */
function stepFrom(items: readonly HTMLElement[], from: HTMLElement, shift: boolean): number {
  const after = (x: HTMLElement) => !from.contains(x) && (from.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  if (!shift) {
    const i = items.findIndex(after)
    return i < 0 ? (items.length ? 0 : -1) : i
  }
  for (let i = items.length - 1; i >= 0; i--) if (!after(items[i]!) && !from.contains(items[i]!)) return i
  return items.length - 1
}

const EDITABLE = '[contenteditable="true"], [contenteditable=""]'

/**
 * The stops of Tab inside `box`, close to the browser's own order (T5534): no `tabindex="-1"` (a roving group's other members, a mark kept from Tab), of a
 * group of radios only the checked one (or the first reachable – also for Shift+Tab, where a browser takes the last), a text being edited (the note) one stop – what is inside it (its task boxes) is the text's own.
 */
export function tabStops(box: HTMLElement, selector: string = FOCUSABLE_SELECTOR): HTMLElement[] {
  const all = Array.from(box.querySelectorAll<HTMLElement>(`${selector}, ${EDITABLE}`))
  const reachable = all.filter((x) => {
    if (x.getAttribute('tabindex') === '-1' || x.closest('[inert]')) return false
    const style = getComputedStyle(x)
    if ((x.offsetParent === null && style.position !== 'fixed') || style.visibility === 'hidden') return false
    const root = x.parentElement?.closest(EDITABLE)
    return !(root && box.contains(root))
  })
  return reachable.filter((x) => {
    if (!(x instanceof HTMLInputElement && x.type === 'radio' && x.name)) return true
    const group = reachable.filter((r): r is HTMLInputElement => r instanceof HTMLInputElement && r.type === 'radio' && r.name === x.name)
    const checked = group.find((r) => r.checked)
    return checked ? checked === x : group[0] === x
  })
}

/** True while the focus goes back to where a sheet or a phone's window came from (a tile's hint opens for the keyboard, not for this – T5534). */
let restoring = false
export const focusRestoring = (): boolean => restoring

/** Gives `el` the focus back after a sheet or a phone's window, without scrolling; its focus handlers see `focusRestoring()`. */
export function restoreFocus(el: HTMLElement): void {
  restoring = true
  try {
    el.focus({ preventScroll: true })
  } finally {
    restoring = false
  }
}

/**
 * The app's own step of Tab inside `box` (T5534), done after the keys of the element that has the focus: a field that takes Tab itself (the note's list goes a level
 * deeper) says so by `preventDefault` and keeps it. Called in the capture phase (a sheet's own handlers may stop the event before the document's bubbling); the step
 * is a listener of the event's target, the last of its own – so a field's own Tab must be a native listener of the focused element itself (ProseMirror's is), not React's
 * `onKeyDown` (it comes later, from the root). An event stopped in capture before its target is no step (and the browser's own Tab goes) – nothing does that today.
 */
export function stepTabAfterOwnKeys(e: KeyboardEvent, box: HTMLElement, items: () => HTMLElement[]): void {
  // Ctrl / Alt / Cmd+Tab is the system's (another tab, another app).
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const target: EventTarget = e.target ?? document
  const late = (ev: Event) => {
    if (ev !== e) return
    target.removeEventListener('keydown', late)
    if (e.defaultPrevented) return
    e.preventDefault()
    const list = items()
    const active = document.activeElement
    const inBox = active instanceof HTMLElement && box.contains(active)
    const at = inBox ? list.indexOf(active) : -1
    const to = at < 0 && inBox && active !== box ? stepFrom(list, active, e.shiftKey) : tabStep(list.length, at, e.shiftKey)
    ;(list[to] ?? box).focus()
  }
  target.addEventListener('keydown', late)
  // Stopped on its way (never at the target): the listener goes with the event.
  setTimeout(() => target.removeEventListener('keydown', late), 0)
}

export function useDialogFocus(box: RefObject<HTMLElement | null>, enabled = true): void {
  // Read in the first render, before the box (or a field of it with `autoFocus`) takes the focus.
  const [origin] = useState(openerNow)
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
      stepTabAfterOwnKeys(e, b, () => tabStops(b))
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      // Back to where it was – unless something else has the focus by now (a dialog opened by a pick).
      const now = document.activeElement
      if (origin?.isConnected && origin !== document.body && (!now || now === document.body || b.contains(now))) restoreFocus(origin)
    }
  }, [enabled])
}
