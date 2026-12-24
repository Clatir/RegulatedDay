/**
 * Ctrl+C / Ctrl+V of blocks (D707) – the keys of a screen with a selection of blocks („Dziś”, „Tydzień”, „3 dni”, „Szablony” – D1103): heard only while `enabled`, with the
 * focus where the screen's selection hears its keys (`when`), never in a field, with a dialog or a menu open (as Ctrl+A, `useSelection`), never with
 * a text selected on the page (its Ctrl+C copies the text).
 *
 * Ctrl+C: the screen's selected blocks (`copy` – none: the key is the page's) go into the app's clipboard (`useBlockClip`); the system's clipboard gets
 * their text too (the `copy` event right after the key, else `navigator.clipboard`) – so Ctrl+V knows whether something newer was copied since
 * (a link copied in a browser – the paste is the page's own: the attachments of the open block, `AttachmentsSection`). Ctrl+V: the `paste` event
 * right after the key (taken before anything of the page – capture on the window) pastes the blocks when the system's clipboard still holds their
 * text (or it could not be told); no `paste` event (the focus on no field – Chromium may send none) – the blocks are pasted all the same.
 * The listener is put on in the commit (a layout effect), not after the paint: a day shown anew („Dziś” mounts its view for each day) hears the key as soon as it is on view (T6265).
 */
import { useLayoutEffect, useRef } from 'react'
import { isEditable } from './deleteKey'
import { modalOpen } from './escape'
import { markBlockClip as mark, setBlockClip, useBlockClip } from '../store/blockClip'
import type { ClipKey } from '@shared/engine/blockPaste'

export interface BlockClipboardOptions {
  enabled: boolean
  /** The focus is where the screen's selection hears its keys (Ctrl+C). */
  when: (e: KeyboardEvent) => boolean
  /** Where Ctrl+V is heard (default `when`) – the whole page of the view: after a click on „→” of the day the focus stays on that button. */
  pasteWhen?: (e: KeyboardEvent) => boolean
  /** The blocks selected now with the text of the system's clipboard; null – nothing selected (the key is the page's). */
  copy: () => { keys: ClipKey[]; text: string } | null
  /** Paste the blocks of the clipboard (the screen picks the day). */
  paste: (keys: readonly ClipKey[]) => void
  /** Said after a copy (the screen's message). */
  copied?: (n: number) => void
}

const textSelected = (): boolean => {
  const s = typeof window.getSelection === 'function' ? window.getSelection() : null
  return s != null && !s.isCollapsed && s.toString().length > 0
}

export function useBlockClipboard(o: BlockClipboardOptions): void {
  const ref = useRef(o)
  ref.current = o
  useLayoutEffect(() => {
    if (!o.enabled) return
    let pending: 'copy' | 'paste' | null = null
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return
      if (e.code !== 'KeyC' && e.code !== 'KeyV') return
      if (modalOpen() || isEditable(e.target)) return
      if (!(e.code === 'KeyV' && ref.current.pasteWhen ? ref.current.pasteWhen(e) : ref.current.when(e))) return
      if (e.code === 'KeyC') {
        if (textSelected()) return
        const c = ref.current.copy()
        if (!c || !c.keys.length) return
        setBlockClip(c.keys, c.text)
        ref.current.copied?.(c.keys.length)
        pending = 'copy'
        // No `copy` event came (nothing selected on the page): the system's clipboard by the API, as far as it lets.
        setTimeout(() => {
          if (pending !== 'copy') return
          pending = null
          void navigator.clipboard
            ?.writeText(c.text)
            .then(() => mark(c.text))
            .catch(() => undefined)
        }, 0)
        return
      }
      const clip = useBlockClip.getState().clip
      if (!clip) return
      pending = 'paste'
      setTimeout(() => {
        if (pending !== 'paste') return
        pending = null
        ref.current.paste(clip.keys)
      }, 0)
    }
    const onCopy = (e: ClipboardEvent) => {
      if (pending !== 'copy') return
      pending = null
      const clip = useBlockClip.getState().clip
      if (!clip || !e.clipboardData) return
      e.clipboardData.setData('text/plain', clip.text)
      e.preventDefault()
      mark(clip.text)
    }
    const onPaste = (e: ClipboardEvent) => {
      if (pending !== 'paste') return
      pending = null
      const clip = useBlockClip.getState().clip
      if (!clip) return
      // Something newer in the system's clipboard (copied elsewhere since): the page's paste, not the blocks.
      if (clip.marked && (e.clipboardData?.getData('text/plain') ?? '') !== clip.text) return
      e.preventDefault()
      e.stopPropagation()
      ref.current.paste(clip.keys)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('copy', onCopy, true)
    window.addEventListener('paste', onPaste, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('copy', onCopy, true)
      window.removeEventListener('paste', onPaste, true)
    }
  }, [o.enabled])
}

/** The focus is in the element `testId` of the page (or on no element): Ctrl+V of a view's page. */
export const focusIn = (e: KeyboardEvent, testId: string): boolean => {
  const t = e.target
  return t === document.body || t === document.documentElement || (t instanceof Element && t.closest(`[data-testid="${testId}"]`) != null)
}
