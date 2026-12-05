/**
 * The card's writes not read back yet (D912; T5115, T5116): a rating, a ✓ or a close stands for the card from the press until a read of the
 * ritual begun after its end – a second press reads it, not the view of before (a toggle takes off what it has just written; a ✓ or a close
 * still going is not sent again). A write that did not get written is dropped at once.
 */
import { useRef, useState } from 'react'
import { liveWrites, type Write } from './ritualCard'

export interface Writes<T> {
  /** The write of `key` still standing over the view read, if any. */
  live: (key: string) => Write<T> | undefined
  /** A write of `keys` begins: they show `value` from now on. Its token. */
  start: (keys: readonly string[], value: T) => number
  /** The write `token` ended: written – it stands until a read of the ritual begun from now on; not written – dropped. */
  end: (token: number, written: boolean) => void
}

/** `read` – which read of the ritual gave the view shown; `begun` – how many reads have begun so far. */
export function useWrites<T>(read: number, begun: () => number): Writes<T> {
  // The writes live in a ref (a second key in the same turn sees the first at once); a change draws the card again.
  const writes = useRef<ReadonlyMap<string, Write<T>>>(new Map())
  const tokens = useRef(0)
  const [, redraw] = useState(0)
  const set = (next: ReadonlyMap<string, Write<T>>) => {
    writes.current = next
    redraw((x) => x + 1)
  }
  return {
    live: (key) => liveWrites(writes.current, read).get(key),
    start: (keys, value) => {
      const token = ++tokens.current
      const next = liveWrites(writes.current, read)
      for (const k of keys) next.set(k, { value, after: null, token })
      set(next)
      return token
    },
    end: (token, written) => {
      const at = begun()
      const next = new Map<string, Write<T>>()
      for (const [k, w] of writes.current) {
        if (w.token !== token) next.set(k, w)
        else if (written) next.set(k, { ...w, after: at })
      }
      set(next)
    }
  }
}
