/**
 * „Tego wiersza już nie ma” (D940–D942): the ritual and the morning's list of days not closed show the day as it was a moment ago – they are
 * read again only after the main process answers. A second click on the same thing (a double click, an impatient repeat) – or the same done
 * on another device – met what the first one had already done, and its refusal came up as an error that stays (red), though nothing was
 * wrong and there was nothing for you to put right (D72).
 *
 * - `keyGuard` / `useKeyGuard` (T5202): one action at a time for a key (a row, the close, a day of the list) – told at once from a ref, not
 *   from the state (the second click of a double click comes before the next render); the row is grey and takes no clicks while it holds
 *   (the screen draws `busy`). It holds until the list is read again (`ReadWaiters`), not only until the answer.
 * - `ReadWaiters` / `useReadWaiters` (T5204): a read done again that can be awaited.
 * - `sayRefused`: a refusal with the code `gone` (the row is not there any more) or `closed` (the day is closed) in a grey toast that goes by
 *   itself; any other – as before (red).
 */
import { useEffect, useState } from 'react'
import type { ResultCode } from '@shared/engine/timer'
import { toast } from '../../store/ui'

/** D941: a row answered already (a second click, another device). */
export const ROW_GONE_TEXT = 'Tego wiersza nie ma już na liście – nic nie trzeba robić.'
/** D942: the day closed already. */
export const DAY_CLOSED_TEXT = 'Ten dzień jest już zamknięty.'

export interface KeyGuard {
  /** The action `fn` for `key` – nothing (answered at once) while another action of the same key runs; the key is let go when `fn` ends, also by throwing. */
  run(key: string, fn: () => Promise<unknown>): Promise<void>
  busy(key: string): boolean
}

/** One action at a time for a key (no React); `onChange` hears the keys held after each change. */
export function keyGuard(onChange?: (held: ReadonlySet<string>) => void): KeyGuard {
  const held = new Set<string>()
  const changed = () => onChange?.(new Set(held))
  return {
    busy: (key) => held.has(key),
    async run(key, fn) {
      if (held.has(key)) return
      held.add(key)
      changed()
      try {
        await fn()
      } finally {
        held.delete(key)
        changed()
      }
    }
  }
}

const NONE: ReadonlySet<string> = new Set()

/** `busy` – the keys held now, for the screen to draw; `run` – as `keyGuard`, stable for the life of the component. */
export function useKeyGuard(): { busy: ReadonlySet<string>; run: KeyGuard['run'] } {
  const [busy, setBusy] = useState<ReadonlySet<string>>(NONE)
  const [guard] = useState(() => keyGuard(setBusy))
  return { busy, run: guard.run }
}

/**
 * The waiters of a read done again (T5204): `wait()` answers once a read begun after it ended (read or failed); a read dropped for a newer
 * one (the data changed while it ran) hands its waiters to the next. Closed (unmounted) – every waiter goes, a new one answers at once.
 */
export class ReadWaiters {
  private waiting: Array<() => void> = []
  private closed = false

  /** A wait for the next read begun (the caller starts it). */
  wait(): Promise<void> {
    if (this.closed) return Promise.resolve()
    return new Promise((resolve) => this.waiting.push(resolve))
  }

  /** A read begins: it takes everyone waiting now. `end` – it ended (they go); `drop` – a newer read took its place (they wait for that one). */
  begin(): { end: () => void; drop: () => void } {
    const mine = this.waiting.splice(0)
    let open = true
    const settle = (all: Array<() => void>) => {
      for (const go of all) go()
    }
    return {
      end: () => {
        if (!open) return
        open = false
        settle(mine)
      },
      drop: () => {
        if (!open) return
        open = false
        if (this.closed) settle(mine)
        else this.waiting.push(...mine)
      }
    }
  }

  open(): void {
    this.closed = false
  }

  close(): void {
    this.closed = true
    const all = this.waiting.splice(0)
    for (const go of all) go()
  }
}

/** `ReadWaiters` for the life of a component (open while mounted). */
export function useReadWaiters(): ReadWaiters {
  const [waiters] = useState(() => new ReadWaiters())
  useEffect(() => {
    waiters.open()
    return () => waiters.close()
  }, [waiters])
  return waiters
}

/**
 * A refusal of the ritual or of the morning's list said (D941, D942): a row gone or a day closed already – a grey toast that goes by itself;
 * any other with `otherwise` in red (none – nothing said), as before.
 */
export function sayRefused(r: { why: string | null; code?: ResultCode }, otherwise: string | null = r.why): void {
  if (r.code === 'gone') toast(ROW_GONE_TEXT, 'info')
  else if (r.code === 'closed') toast(DAY_CLOSED_TEXT, 'info')
  else if (otherwise) toast(otherwise, 'error')
}
