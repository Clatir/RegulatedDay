/**
 * The guard of a click that would meet a screen changed under it (T5206; moved from `features/ritual/answerGuard.ts` for `lib/busy.ts`, T5227 – `lib`
 * never imports from `features`): where and when the window was last pressed (`watchPresses`, `guardPointer`, `guardClock`), and `keyGuard` – one
 * action at a time for a key, and no action pressed in the same spot within `SETTLE_MS` after the screen became new (a key let go, a read ended),
 * nor a click of a series whose press before it came no later than that. The rules and their reasons – `answerGuard.ts` (its header) and `rytual.md`.
 */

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
  /** When it was pressed (`guardClock`) – none: now. */
  at?: number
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
      guardPointer.last = { x: e.clientX, y: e.clientY, at: pressedAt, ...(e.pointerType && e.pointerType !== 'mouse' ? { touch: true } : {}) }
    },
    true
  )
  window.addEventListener(
    'click',
    (e) => {
      const last = guardPointer.last
      if (!last) return
      // A click with no press of its own (a screen reader, voice control, `element.click()`) is no part of a series.
      const { seriesFrom: _, ...press } = last
      guardPointer.last = e.detail > 1 && before != null ? { ...press, seriesFrom: before } : press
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

export interface KeyGuard {
  /**
   * The action `fn` for `key` – nothing (answered at once) while another action of the same key runs; when pressed in the same spot as an
   * action let go or as the last press before a read of the list ended, less than `SETTLE_MS` after (T5206); or as a click of a series whose
   * press before it came no later than either – each only for a press begun after it. The key is let go when `fn` ends, also by throwing.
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
  // The moments the list became new (a key let go, a read ended) and the spot each is guarded at – the last few seconds (a press held down
  // is judged by when it began) and always the last one.
  let moments: Array<{ at: number; spot: Spot | null }> = []
  const changed = () => onChange?.(new Set(held))
  const settle = (spot: Spot | null) => {
    const at = now()
    moments = [...moments.filter((m) => at - m.at < HOLD_MAX_MS), { at, spot }]
  }
  // A click is judged by when it was pressed: only a moment before that press counts (a press begun before the list changed is meant).
  const refused = (here: Spot | null): boolean => {
    const pressed = here?.at ?? now()
    return moments.some(
      (m) => m.at <= pressed && ((here?.seriesFrom != null && here.seriesFrom <= m.at) || (pressed - m.at < SETTLE_MS && sameSpot(here, m.spot)))
    )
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
