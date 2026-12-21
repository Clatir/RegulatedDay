/**
 * „Tego wiersza już nie ma” (D946, D947, D942): the ritual and the morning's list of days not closed show the day as it was a moment ago –
 * they are read again only after the main process answers. A second click on the same thing (a double click, an impatient repeat) – or the
 * same done on another device – met what the first one had already done, and its refusal came up as an error that stays (red), though
 * nothing was wrong and there was nothing for you to put right (D72).
 *
 * - `keyGuard` / `useKeyGuard` (T5202): one action at a time for a key (a row, the close, a day of the list) – told at once from a ref, not
 *   from the state (the second click of a double click comes before the next render); a click on a key held is skipped quietly – the row
 *   looks as ever (D946; `busy` – for `aria-busy` only). It holds until the list is read again (`ReadWaiters`), not only until the answer.
 * - `ReadWaiters` / `useReadWaiters` (T5204): a read done again that can be awaited – at most `HOLD_MAX_MS` (T5207).
 * - T5206: once a key is let go the list is new – the row answered goes and the next one moves under the pointer with its buttons in the same
 *   places; a repeated click would answer it quietly. A click is judged by when it was pressed: pressed within `SETTLE_MS` after a key was let
 *   go, in the same spot (`SAME_SPOT_PX` each way, a finger or a pen `TOUCH_SPOT_PX`) as the action let go, it begins nothing – only there: a
 *   click elsewhere (the next row on purpose) and the keyboard go at once (no change to the look). Every key let go counts, not only the last
 *   one; so does the end of a read of the list an action waited for (`ReadWaiters.listen` → `readEnded` – the spot of the last press before
 *   it): a read longer than `HOLD_MAX_MS` brings the new list after the key was let go. A press begun before such a moment is meant (only its
 *   key's own hold stops it). The second (third…) click of a series (a double click, `detail` > 1) whose press before it came no later than
 *   such a moment begins nothing at all. The place is that of the last `pointerdown` in the window, `keydown` makes it none (`watchPresses`).
 *   A button that comes up where the click that showed it was – the question of „Zamknij dzień”, „Zapisz” of a time in place of „Pracowałem
 *   do …”: `useSettled` – no click for `SETTLE_MS` after it is shown, nor a click of a series begun before.
 * - `sayRefused`: a refusal with the code `gone` (the row is not there any more) – nothing said, the list is read again (D947; the main
 *   process's log keeps its line); `itemGone` (the row is, its item answered is not – D945) or `closed` (the day is closed, D942) in a grey
 *   toast that goes by itself; any other – as before (red).
 */
import { useEffect, useState } from 'react'
import type { ResultCode } from '@shared/engine/timer'
import { guardClock, guardPointer, HOLD_MAX_MS, keyGuard, type KeyGuard, SETTLE_MS, watchPresses } from '../../lib/pressGuard'
import { toast } from '../../store/ui'

// The pure guard lives in `lib/pressGuard.ts` (T5227: `useHeldBusy` uses it too); the ritual's screens and tests take it from here as before.
export { guardClock, guardPointer, HOLD_MAX_MS, keyGuard, type KeyGuard, SAME_SPOT_PX, SETTLE_MS, type Spot, TOUCH_SPOT_PX, watchPresses } from '../../lib/pressGuard'

/** D945: an item of a row („Bez odpowiedzi na »Dalej?«”) settled already, the row still there. */
export const ITEM_GONE_TEXT = 'Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.'
/** D942: the day closed already. */
export const DAY_CLOSED_TEXT = 'Ten dzień jest już zamknięty.'

/**
 * T5206: a button that comes up where the click that showed it was (the question of „Zamknij dzień” over rows without a choice, „Zapisz” of
 * a time in place of „Pracowałem do …”) – `shown()` when it is shown, `ready()` – a click on it counts: not for `SETTLE_MS` after, nor a
 * click of a series whose press before it was no later than that (the second click of a double click never answers what was not read).
 * Stable for the life of the component.
 */
export function useSettled(): { shown: () => void; ready: () => boolean } {
  const [settled] = useState(() => {
    watchPresses()
    let at = Number.NEGATIVE_INFINITY
    return {
      shown: () => void (at = guardClock.now()),
      ready: () => {
        const from = guardPointer.last?.seriesFrom
        return guardClock.now() - at >= SETTLE_MS && !(from != null && from <= at)
      }
    }
  })
  return settled
}

const NONE: ReadonlySet<string> = new Set()

/**
 * `busy` – the keys held now, for the screen to draw; `run` – as `keyGuard`, stable for the life of the component; `held` – whether a key is
 * held this moment, told from the guard itself (a click that comes before the next render – an action of the list that waits for another's
 * key, DZ-2); `reads` – the reads of the list its actions wait for (their ends guard the spot under the pointer, `readEnded`).
 */
export function useKeyGuard(reads?: ReadWaiters): { busy: ReadonlySet<string>; run: KeyGuard['run']; held: KeyGuard['busy'] } {
  const [busy, setBusy] = useState<ReadonlySet<string>>(NONE)
  const [guard] = useState(() => {
    watchPresses()
    return keyGuard(setBusy)
  })
  useEffect(() => reads?.listen(guard.readEnded), [reads, guard])
  return { busy, run: guard.run, held: guard.busy }
}

/**
 * The waiters of a read done again (T5204): `wait()` answers once a read begun after it ended (read or failed); a read dropped for a newer
 * one (the data changed while it ran) hands its waiters to the next. Closed (unmounted) – every waiter goes, a new one answers at once. A
 * read that never answers lets its waiters go after `HOLD_MAX_MS` (T5207) – the key held on it goes with them; when it does end, `listen`
 * still hears it (the list is new only then).
 */
export class ReadWaiters {
  private waiting: Array<() => void> = []
  private closed = false
  private heard = new Set<() => void>()

  /** `fn` hears the end of every read someone waited for (the list an action waited for is new now); the answer stops it. */
  listen(fn: () => void): () => void {
    this.heard.add(fn)
    return () => void this.heard.delete(fn)
  }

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
        if (mine.length) for (const fn of this.heard) fn()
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
 * A refusal of the ritual or of the morning's list said: a row gone – nothing (D947: the list read again says it); its item gone or a day
 * closed already – a grey toast that goes by itself (D945, D942); any other with `otherwise` in red (none – nothing said), as before.
 */
export function sayRefused(r: { why: string | null; code?: ResultCode }, otherwise: string | null = r.why): void {
  if (r.code === 'gone') return
  if (r.code === 'itemGone') toast(ITEM_GONE_TEXT, 'info')
  else if (r.code === 'closed') toast(DAY_CLOSED_TEXT, 'info')
  else if (otherwise) toast(otherwise, 'error')
}
