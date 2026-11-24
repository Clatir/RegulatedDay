/**
 * Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z in the main window (N23, D635–D639; before it UX19, D565 P29): the window's stack of „Cofnij”
 * (`lib/undoStack.ts`, `store/undo.ts`). Ctrl+Z takes back the newest change of this window's session not taken back – a message of the
 * corner, a line of a page (group, „Przesunięto N bloków”, an all-day event, a template), also after its line or message is gone; Ctrl+Y and
 * Ctrl+Shift+Z do again the change taken back last. Not covered (T2071): „Cofnij zatwierdzenie” of the morning plan's card (a state, not the
 * last change) and the automatic actions of the bar. The keys are the page's only while the focus is not in a text field (its own undo and
 * redo) and no dialog or menu is open; nothing to take – the key is left alone.
 */
import { useEffect } from 'react'
import { canRedo, canUndo, redoLast, undoLast } from '../store/undo'
import { isEditable } from './deleteKey'
import { modalOpen } from './escape'

/**
 * Which step of the stack the key asks for: Ctrl+Z – undo; Ctrl+Y, Ctrl+Shift+Z – redo; null – none. The letter the layout gives (QWERTZ has Z
 * where QWERTY has Y – T2824); a layout without Latin letters – the physical key.
 */
export function undoKeyOf(e: Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey' | 'code' | 'key'>): 'undo' | 'redo' | null {
  if (!e.ctrlKey || e.altKey || e.metaKey) return null
  const latin = typeof e.key === 'string' && /^[a-z]$/i.test(e.key)
  const letter = latin ? e.key.toLowerCase() : e.code === 'KeyZ' ? 'z' : e.code === 'KeyY' ? 'y' : null
  if (letter === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (letter === 'y' && !e.shiftKey) return 'redo'
  return null
}

/** The keys' handler: true – it took a step of the stack (the event is taken). */
export function undoKey(e: KeyboardEvent): boolean {
  const step = undoKeyOf(e)
  if (!step || e.defaultPrevented) return false
  if (modalOpen() || isEditable(e.target)) return false
  if (!(step === 'undo' ? canUndo() : canRedo())) return false
  e.preventDefault()
  // A held key is one press (the first); the repeats are taken so that they do not take the next change too.
  if (!e.repeat) void (step === 'undo' ? undoLast() : redoLast())
  return true
}

/** The window's one listener of Ctrl+Z / Ctrl+Y (`App`). */
export function useUndoKey(): void {
  useEffect(() => {
    window.addEventListener('keydown', undoKey)
    return () => window.removeEventListener('keydown', undoKey)
  }, [])
}
