/**
 * An action of a button that saves: one at a time – a second click while the first still saves is ignored, and the
 * button is disabled until it ends (A6-04: a double click added the exception twice, the requests to two blocks).
 */
import { useEffect, useRef, useState } from 'react'
import { HOLD_MAX_MS, keyGuard, watchPresses } from './pressGuard'

/** A runner of actions that runs one only when none runs; `onBusy` hears when one starts and ends. */
export function oneAtATime(onBusy?: (busy: boolean) => void): <T>(fn: () => Promise<T>) => Promise<T | undefined> {
  let running = false
  return async (fn) => {
    if (running) return undefined
    running = true
    onBusy?.(true)
    try {
      return await fn()
    } finally {
      running = false
      onBusy?.(false)
    }
  }
}

/** [busy, run]: `run(fn)` – the action, ignored while one runs; `busy` – for the button's `disabled`. */
export function useBusy(): readonly [boolean, <T>(fn: () => Promise<T>) => Promise<T | undefined>] {
  const [busy, setBusy] = useState(false)
  const [run] = useState(() => oneAtATime(setBusy))
  return [busy, run] as const
}

/**
 * D949 (T5224): the longest a button holds after its action for the window to read what it changed (ms) – never off for good (D72). The same
 * value as the ritual's wait for its list read again (`HOLD_MAX_MS`, T5207) and `ConfirmPast`'s (T5209).
 */
export const HELD_MAX_MS = HOLD_MAX_MS

/** `keyGuard`'s one key here: one action of the card at a time. */
const CARD = 'card'

/**
 * `useBusy` that holds past its action (D949, T5224): the window reads the view again after a write, the day only after it (`useRead` on the stamp),
 * and meanwhile a card asking about it stands on the day as it was – a click in that gap would send the same again (a refusal: „already so”). An
 * action that resolves `true` (done – its card goes once the day is read again) keeps `busy` until one of `seen` (the reads the card stands on –
 * `DayModel.data`: a new read is a new object; the same read counted again is not) is other than when the action ended, or `HELD_MAX_MS`
 * passed; `false` – free at once, as `useBusy`. A click while busy or held is skipped quietly, caught by a flag before any render. Unmounted before
 * the action ends – nothing held, no timer, no state set (`close`; `open` again under `StrictMode`).
 * T5227: free again with a new read, the card is read anew – the next card (yesterday's next block) may stand where the pressed one was, so the
 * click is guarded as the ritual's rows are (`keyGuard`, T5206): none pressed in the same spot within `SETTLE_MS` after the read, nor a click of a
 * series whose press before it came no later than that; a click elsewhere and the keyboard go at once. Free by `HELD_MAX_MS` – no such moment
 * (the screen did not change).
 * T5315 (review r4): `key` – what the card shows now (the phone sheet's block, T5307): each key held on its own – an action holds the key shown at
 * its click, the card showing another key is free (unless an action runs), back on the held one – held still, till a new read or `HELD_MAX_MS`.
 */
export function useHeldBusy(seen: readonly unknown[], key = ''): readonly [boolean, (fn: () => Promise<boolean>) => Promise<boolean | undefined>] {
  const [, setTick] = useState(0)
  const latest = useRef({ seen, key })
  const [hold] = useState(() => {
    watchPresses()
    const guard = keyGuard()
    let closed = false
    let running = false
    // T5315 (review r4): the hold of each `key` (a phone sheet's block) of its own – one held stays held while the card shows another, and back.
    const held = new Map<string, { seen: readonly unknown[]; timer: ReturnType<typeof setTimeout> }>()
    const changed = () => setTick((n) => n + 1)
    const stop = (k: string) => {
      const h = held.get(k)
      if (h) clearTimeout(h.timer)
      held.delete(k)
    }
    // Free. `fresh` – a new read came (the screen is new from now: its spot – the last press, `readEnded`); after `HELD_MAX_MS` without one the
    // card is as it was – nothing new under the pointer, a click there goes at once.
    const free = (keys: readonly string[], fresh: boolean) => {
      for (const k of keys) stop(k)
      if (fresh) guard.readEnded()
      changed()
    }
    const run = async (fn: () => Promise<boolean>): Promise<boolean | undefined> => {
      const k = latest.current.key
      if (held.has(k) || closed) return undefined
      let out: boolean | undefined
      await guard.run(CARD, async () => {
        running = true
        changed()
        let done = false
        try {
          done = await fn()
          out = done
        } finally {
          running = false
          if (!closed) {
            if (done) {
              stop(k)
              held.set(k, { seen: latest.current.seen, timer: setTimeout(() => free([k], false), HELD_MAX_MS) })
            }
            changed()
          }
        }
      })
      return out
    }
    /** A render with `now`: a read other than the one a hold began on frees it. */
    const saw = (now: readonly unknown[]) => {
      const gone = [...held].filter(([, h]) => now.length !== h.seen.length || now.some((v, i) => !Object.is(v, h.seen[i]))).map(([k]) => k)
      if (gone.length) free(gone, true)
    }
    return {
      run,
      saw,
      /** Busy for `k`: an action runs (one of the card at a time), or `k`'s is held. */
      busy: (k: string) => running || held.has(k),
      open: () => void (closed = false),
      close: () => {
        closed = true
        for (const k of [...held.keys()]) stop(k)
      }
    }
  })
  // After every render: what the screen shows now (the hold compares the reads with it; a click holds the key shown).
  useEffect(() => {
    latest.current = { seen, key }
    hold.saw(seen)
  })
  useEffect(() => {
    hold.open()
    return hold.close
  }, [hold])
  return [hold.busy(key), hold.run] as const
}
