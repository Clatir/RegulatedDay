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
 *   (`SAME_SPOT_PX` each way, a finger or a pen `TOUCH_SPOT_PX`) as the action let go – only there: a click elsewhere (the next row on purpose)
 *   and the keyboard go at once (no change to the look). Every key let go in the last `SETTLE_MS` counts, not only the last one; so does the
 *   end of a read of the list an action waited for (`ReadWaiters.listen` → `readEnded` – the spot of the last press before it): a read longer
 *   than `HOLD_MAX_MS` brings the new list after the key was let go. The second (third…) click of a series (a double click, `detail` > 1)
 *   whose press before it came before a key was let go or such a read ended begins nothing at all. The place is that of the last
 *   `pointerdown` in the window, `keydown` makes it none (`watchPresses`). The question of „Zamknij dzień” comes up where its button was:
 *   `useSettled` – no click for `SETTLE_MS` after it is shown (and no second click of a series – the screen checks `detail`).
 * - `sayRefused`: a refusal with the code `gone` (the row is not there any more), `itemGone` (the row is, its item answered is not – D945) or
 *   `closed` (the day is closed) in a grey toast that goes by itself; any other – as before (red).
 */
import { useEffect, useState } from 'react'
import type { ResultCode } from '@shared/engine/timer'
import { toast } from '../../store/ui'

/** T5206: after a key is let go no press in the same spot begins anything for this long (ms); the question of the close – after it is shown. */
export const SETTLE_MS = 400
/** T5206: „the same spot” – at most this far from the press of the action let go, each way (px). */
export const SAME_SPOT_PX = 8
/** The same for a finger or a pen – a tap lands less exactly than a mouse (px). */
export const TOUCH_SPOT_PX = 24
/** T5207: the longest a wait for the list read again holds (ms) – a read that never answers never leaves a row grey for good (D72). */
export const HOLD_MAX_MS = 5000

/** The clock of the guards (monotonic); tests put their own in its place. */
export const guardClock = { now: (): number => performance.now() }

/** A press in the window: its point (`clientX`, `clientY`). */
export interface Spot {
  x: number
  y: number
  /** A finger or a pen (`pointerType` not `mouse`): „the same spot” reaches `TOUCH_SPOT_PX`. */
  touch?: boolean
  /** The second (third…) click of a series (`click`'s `detail` > 1 – a double click): when the press before it came (`guardClock`). */
  seriesFrom?: number
}

/** The place of the last press in the window: a `pointerdown` – its point; a `keydown` – none (the keyboard); no press yet – none. */
export const guardPointer: { last: Spot | null } = { last: null }

let watching = false
/**
 * Listens to the presses of the window for `guardPointer` – once for the window's life (capture: a handler that stops the event does not hide
 * it; the window hears a click before the screen does). A click of a series (`detail` > 1) gets the time of the press before its own.
 */
export function watchPresses(): void {
  if (watching || typeof window === 'undefined') return
  watching = true
  let pressedAt: number | null = null
  let before: number | null = null
  window.addEventListener(
    'pointerdown',
    (e) => {
      before = pressedAt
      pressedAt = guardClock.now()
      guardPointer.last = { x: e.clientX, y: e.clientY, ...(e.pointerType && e.pointerType !== 'mouse' ? { touch: true } : {}) }
    },
    true
  )
  window.addEventListener(
    'click',
    (e) => {
      const last = guardPointer.last
      if (last && e.detail > 1 && before != null) guardPointer.last = { ...last, seriesFrom: before }
    },
    true
  )
  window.addEventListener('keydown', () => void (guardPointer.last = null), true)
}

/** `here` within reach of `then` – the reach of the press now: a finger or a pen `TOUCH_SPOT_PX`, the mouse `SAME_SPOT_PX`. */
function sameSpot(here: Spot | null, then: Spot | null): boolean {
  if (here == null || then == null) return false
  const reach = here.touch ? TOUCH_SPOT_PX : SAME_SPOT_PX
  return Math.abs(here.x - then.x) <= reach && Math.abs(here.y - then.y) <= reach
}

/** D941: a row answered already (a second click, another device). */
export const ROW_GONE_TEXT = 'Tego wiersza nie ma już na liście – nic nie trzeba robić.'
/** D945: an item of a row („Bez odpowiedzi na »Dalej?«”) settled already, the row still there. */
export const ITEM_GONE_TEXT = 'Ta pozycja jest już rozstrzygnięta – nic nie trzeba robić.'
/** D942: the day closed already. */
export const DAY_CLOSED_TEXT = 'Ten dzień jest już zamknięty.'

export interface KeyGuard {
  /**
   * The action `fn` for `key` – nothing (answered at once) while another action of the same key runs; when pressed in the same spot as an
   * action let go or as the last press before a read of the list ended, less than `SETTLE_MS` after (T5206); or as a click of a series whose
   * press before it came before either. The key is let go when `fn` ends, also by throwing.
   */
  run(key: string, fn: () => Promise<unknown>): Promise<void>
  busy(key: string): boolean
  /** The list an action waited for was read again (`ReadWaiters.listen`): it is new from now – where the pointer last pressed, it may hold another row. */
  readEnded(): void
}

/**
 * One action at a time for a key (no React); `onChange` hears the keys held after each change; `now` – a monotonic clock in ms; `where` – the
 * place of the press that starts an action (null – the keyboard, or none known).
 */
export function keyGuard(onChange?: (held: ReadonlySet<string>) => void, now: () => number = () => guardClock.now(), where: () => Spot | null = () => guardPointer.last): KeyGuard {
  const held = new Set<string>()
  // Every moment the list became new in the last `SETTLE_MS` (a key let go, a read ended) and the spot it is guarded at; the last one – kept
  // longer, for a click of a series begun before it.
  let moments: Array<{ at: number; spot: Spot | null }> = []
  let lastMoment = Number.NEGATIVE_INFINITY
  const changed = () => onChange?.(new Set(held))
  const settle = (spot: Spot | null) => {
    const at = now()
    moments = [...moments.filter((m) => at - m.at < SETTLE_MS), { at, spot }]
    lastMoment = at
  }
  const refused = (here: Spot | null): boolean => {
    if (here?.seriesFrom != null && here.seriesFrom <= lastMoment) return true
    const at = now()
    return moments.some((m) => at - m.at < SETTLE_MS && sameSpot(here, m.spot))
  }
  return {
    busy: (key) => held.has(key),
    readEnded: () => settle(where()),
    async run(key, fn) {
      const here = where()
      if (held.has(key) || refused(here)) return
      held.add(key)
      changed()
      try {
        await fn()
      } finally {
        held.delete(key)
        settle(here)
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

/**
 * `busy` – the keys held now, for the screen to draw; `run` – as `keyGuard`, stable for the life of the component; `reads` – the reads of the
 * list its actions wait for (their ends guard the spot under the pointer, `readEnded`).
 */
export function useKeyGuard(reads?: ReadWaiters): { busy: ReadonlySet<string>; run: KeyGuard['run'] } {
  const [busy, setBusy] = useState<ReadonlySet<string>>(NONE)
  const [guard] = useState(() => {
    watchPresses()
    return keyGuard(setBusy)
  })
  useEffect(() => reads?.listen(guard.readEnded), [reads, guard])
  return { busy, run: guard.run }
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
 * A refusal of the ritual or of the morning's list said (D941, D942, D945): a row or its item gone, or a day closed already – a grey toast that
 * goes by itself; any other with `otherwise` in red (none – nothing said), as before.
 */
export function sayRefused(r: { why: string | null; code?: ResultCode }, otherwise: string | null = r.why): void {
  if (r.code === 'gone') toast(ROW_GONE_TEXT, 'info')
  else if (r.code === 'itemGone') toast(ITEM_GONE_TEXT, 'info')
  else if (r.code === 'closed') toast(DAY_CLOSED_TEXT, 'info')
  else if (otherwise) toast(otherwise, 'error')
}
