/**
 * D1010 (UX-PC-16): a computer's window narrower than `NARROW_WINDOW_PX` – the block's panel of „Dziś” goes over the axis instead of beside it.
 * Not the phone (`useCompact`): the phone has its own sheets. Follows the window as it is resized.
 */
import { useSyncExternalStore } from 'react'
import { NARROW_WINDOW_PX } from './ui'

const QUERY = `(max-width: ${NARROW_WINDOW_PX - 1}px)`

function subscribe(onChange: () => void): () => void {
  const list = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null
  list?.addEventListener('change', onChange)
  return () => list?.removeEventListener('change', onChange)
}

const narrow = (): boolean => (typeof window.matchMedia === 'function' ? window.matchMedia(QUERY).matches : false)

export function useNarrowWindow(): boolean {
  return useSyncExternalStore(subscribe, narrow, () => false)
}
