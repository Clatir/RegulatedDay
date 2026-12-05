/**
 * „Tego wiersza już nie ma” (D940–D942): the ritual and the morning's list of days not closed show the day as it was a moment ago – they are
 * read again only after the main process answers. A second click on the same thing (a double click, an impatient repeat) – or the same done
 * on another device – met what the first one had already done, and its refusal came up as an error that stays (red), though nothing was
 * wrong and there was nothing for you to put right (D72).
 *
 * - `keyGuard` / `useKeyGuard` (T5202): one action at a time for a key (a row, the close, a day of the list) – told at once from a ref, not
 *   from the state (the second click of a double click comes before the next render); the row is grey and takes no clicks while it holds
 *   (the screen draws `busy`). It holds until the list is read again (`ReadWaiters`), not only until the answer.
 * - `ReadWaiters` / `useReadWaiters` (T5204): a read done again that can be awaited – at most `HOLD_MAX_MS` (T5207).
 * - T5206: once a key is let go the list is new – the row answered goes and the next one moves under the pointer with its buttons in the same
 *   places; a repeated click would answer it quietly. For `SETTLE_MS` after a key is let go the guard begins nothing pressed in the same spot
 *   (`SAME_SPOT_PX` each way) as the action let go – only there: a click elsewhere (the next row on purpose) and the keyboard go at once (no
 *   change to the look). The place is that of the last `pointerdown` in the window, `keydown` makes it none (`watchPresses`). The question of
 *   „Zamknij dzień” comes up where its button was: `useSettled` – no click for `SETTLE_MS` after it is shown.
 * - `sayRefused`: a refusal with the code `gone` (the row is not there any more) or `closed` (the day is closed) in a grey toast that goes by
 *   itself; any other – as before (red).
 */
import { useEffect, useState } from 'react'
import type { ResultCode } from '@shared/engine/timer'
import { toast } from '../../store/ui'

/** T5206: after a key is let go no press in the same spot begins anything for this long (ms); the question of the close – after it is shown. */
export const SETTLE_MS = 400
/** T5206: „the same spot” – at most this far from the press of the action let go, each way (px). */
export const SAME_SPOT_PX = 8
/** T5207: the longest a wait for the list read again holds (ms) – a read that never answers never leaves a row grey for good (D72). */
export const HOLD_MAX_MS = 5000

/** The clock of the guards (monotonic); tests put their own in its place. */
export const guardClock = { now: (): number => performance.now() }

/** A point of the window (its `clientX`, `clientY`). */
export interface Spot {
  x: number
  y: number
}

/** The place of the last press in the window: a `pointerdown` – its point; a `keydown` – none (the keyboard); no press yet – none. */
export const guardPointer: { last: Spot | null } = { last: null }

let watching = false
/** Listens to the presses of the window for `guardPointer` – once for the window's life (capture: a handler that stops the event does not hide it). */
export function watchPresses(): void {
  if (watching || typeof window === 'undefined') return
  watching = true
  window.addEventListener('pointerdown', (e) => void (guardPointer.last = { x: e.clientX, y: e.clientY }), true)
  window.addEventListener('keydown', () => void (guardPointer.last = null), true)
}

const sameSpot = (a: Spot | null, b: Spot | null): boolean => a != null && b != null && Math.abs(a.x - b.x) <= SAME_SPOT_PX && Math.abs(a.y - b.y) <= SAME_SPOT_PX

/** D941: a row answered already (a second click, another device). */
export const ROW_GONE_TEXT = 'Tego wiersza nie ma już na liście – nic nie trzeba robić.'
/** D942: the day closed already. */
export const DAY_CLOSED_TEXT = 'Ten dzień jest już zamknięty.'

export interface KeyGuard {
  /**
   * The action `fn` for `key` – nothing (answered at once) while another action of the same key runs, or when pressed in the same spot as the
   * action let go last, less than `SETTLE_MS` after (T5206); the key is let go when `fn` ends, also by throwing.
   */
  run(key: string, fn: () => Promise<unknown>): Promise<void>
  busy(key: string): boolean
}

/**
 * One action at a time for a key (no React); `onChange` hears the keys held after each change; `now` – a monotonic clock in ms; `where` – the
 * place of the press that starts an action (null – the keyboard, or none known).
 */
export function keyGuard(onChange?: (held: ReadonlySet<string>) => void, now: () => number = () => guardClock.now(), where: () => Spot | null = () => guardPointer.last): KeyGuard {
  const held = new Set<string>()
  let letGo = Number.NEGATIVE_INFINITY
  let letGoAt: Spot | null = null
  const changed = () => onChange?.(new Set(held))
  return {
    busy: (key) => held.has(key),
    async run(key, fn) {
      const here = where()
      if (held.has(key) || (now() - letGo < SETTLE_MS && sameSpot(here, letGoAt))) return
      held.add(key)
      changed()
      try {
        await fn()
      } finally {
        held.delete(key)
        letGo = now()
        letGoAt = here
        changed()
      }
    }
  }
}

/**
 * T5206: a button that comes up where the click that showed it was (the question of „Zamknij dzień” over rows without a choice) – `shown()`
 * when it is shown, `ready()` – a click on it counts: not for `SETTLE_MS` after (the second click of a double click never answers a question
 * not read). Stable for the life of the component.
 */
export function useSettled(): { shown: () => void; ready: () => boolean } {
  const [settled] = useState(() => {
    let at = Number.NEGATIVE_INFINITY
    return {
      shown: () => void (at = guardClock.now()),
      ready: () => guardClock.now() - at >= SETTLE_MS
    }
  })
  return settled
}

const NONE: ReadonlySet<string> = new Set()

/** `busy` – the keys held now, for the screen to draw; `run` – as `keyGuard`, stable for the life of the component. */
export function useKeyGuard(): { busy: ReadonlySet<string>; run: KeyGuard['run'] } {
  const [busy, setBusy] = useState<ReadonlySet<string>>(NONE)
  const [guard] = useState(() => {
    watchPresses()
    return keyGuard(setBusy)
  })
  return { busy, run: guard.run }
}

/**
 * The waiters of a read done again (T5204): `wait()` answers once a read begun after it ended (read or failed); a read dropped for a newer
 * one (the data changed while it ran) hands its waiters to the next. Closed (unmounted) – every waiter goes, a new one answers at once. A
 * read that never answers lets its waiters go after `HOLD_MAX_MS` (T5207) – the key held on it goes with them.
 */
export class ReadWaiters {
  private waiting: Array<() => void> = []
  private closed = false

  /** A wait for the next read begun (the caller starts it) – at most `HOLD_MAX_MS`; its timer goes when it answers. */
  wait(): Promise<void> {
    if (this.closed) return Promise.resolve()
    return new Promise((resolve) => {
      const go = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(go, HOLD_MAX_MS)
      this.waiting.push(go)
    })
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
