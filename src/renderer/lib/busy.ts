/**
 * An action of a button that saves: one at a time – a second click while the first still saves is ignored, and the
 * button is disabled until it ends (A6-04: a double click added the exception twice, the requests to two blocks).
 */
import { useEffect, useRef, useState } from 'react'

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

/** D949: the longest a button holds after its action for the window to read what it changed (ms) – never off for good (D72; as T5207, T5209). */
export const HELD_MAX_MS = 5000

/**
 * `useBusy` that holds past its action (D949): the window reads the view again after a write, the day only after it (`useRead` on the stamp), and
 * meanwhile a card asking about it stands on the day as it was – a click in that gap would send the same again (a refusal: „already so”). An
 * action that resolves `true` (done – its card goes once the day is read again) keeps `busy` until one of `seen` (the reads the card stands on –
 * `DayModel.data`: a new read is a new object; the same read counted again is not) is other than when the action ended, or `HELD_MAX_MS`
 * passed; `false` – free at once, as `useBusy`. A click while busy or held is skipped quietly, caught by a flag before any render.
 */
export function useHeldBusy(seen: readonly unknown[]): readonly [boolean, (fn: () => Promise<boolean>) => Promise<boolean | undefined>] {
  const [busy, setBusy] = useState(false)
  const latest = useRef(seen)
  const [hold] = useState(() => {
    let running = false
    let held: { seen: readonly unknown[]; timer: ReturnType<typeof setTimeout> } | null = null
    const close = () => {
      if (held) clearTimeout(held.timer)
      held = null
    }
    const free = () => {
      close()
      setBusy(false)
    }
    const run = async (fn: () => Promise<boolean>): Promise<boolean | undefined> => {
      if (running || held) return undefined
      running = true
      setBusy(true)
      let done = false
      try {
        done = await fn()
        return done
      } finally {
        running = false
        if (done) held = { seen: latest.current, timer: setTimeout(free, HELD_MAX_MS) }
        else setBusy(false)
      }
    }
    /** A render with `now`: a read other than the one the hold began on frees the button. */
    const saw = (now: readonly unknown[]) => {
      if (held && (now.length !== held.seen.length || now.some((v, i) => !Object.is(v, held!.seen[i])))) free()
    }
    return { run, saw, close }
  })
  // After every render: what the screen shows now (the hold compares the reads with it).
  useEffect(() => {
    latest.current = seen
    hold.saw(seen)
  })
  useEffect(() => hold.close, [hold])
  return [busy, hold.run] as const
}
