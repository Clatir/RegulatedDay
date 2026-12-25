/**
 * The days not closed as the morning plan's list reads them (D318, D1108): counted by the main process (each day's ritual – long), read again with the
 * window's data. A read that fails keeps the days read before and says so – the rows never vanish quietly (A6-09). „Pomiń” hides them for the day (B5, D563).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import type { UnclosedDay } from '@shared/api'
import { useData } from '../../store/data'
import { useUi } from '../../store/ui'

export interface UnclosedDays {
  /** The days waiting for a choice, the newest first as the main process gives them. */
  open: UnclosedDay[]
  /** Closed days with something after their close (a line of information). */
  later: UnclosedDay[]
  /** The last read failed: with no days – nothing is known, with some – they are from a moment ago. */
  failed: boolean
  retry: () => void
}

const NONE: UnclosedDay[] = []

/** The clicks writing now that change the days (`holdDays`). */
const useHold = create<{ n: number }>(() => ({ n: 0 }))

/** Whether such a click still writes (tests: the next one starts only after it, T6902). */
export const daysHeld = (): boolean => useHold.getState().n > 0

/**
 * A click of many writes („Zatwierdź” of the morning and its „Cofnij”): the days are read once, after all of them – not after each. The count is long (each
 * day's whole ritual) and stands in the main process before the click's next write.
 */
export async function holdDays<T>(run: () => Promise<T>): Promise<T> {
  useHold.setState((s) => ({ n: s.n + 1 }))
  try {
    return await run()
  } finally {
    useHold.setState((s) => ({ n: s.n - 1 }))
  }
}

/** `on` – today, with the ritual begun (`rd.ritualFrom`); off – nothing read, no days. */
export function useUnclosedDays(on: boolean): UnclosedDays {
  const stamp = useData((s) => s.stamp)
  const today = useData((s) => s.view?.today) ?? ''
  const skipped = useUi((u) => u.unclosedSkipped) === today
  const [days, setDays] = useState<UnclosedDay[]>(NONE)
  const [failed, setFailed] = useState(false)
  const [tick, setTick] = useState(0)
  const held = useHold((s) => s.n > 0)
  const read = on && !skipped
  // One count at a time: a change of the data during it is one more read after it, and what the count before the change found is dropped.
  const reading = useRef(false)
  const wanted = useRef<object | null>(null)
  useEffect(() => {
    const mine = {}
    const wants = read && !held
    wanted.current = wants ? mine : null
    const next = async (): Promise<void> => {
      reading.current = true
      const of = wanted.current
      try {
        const d = await window.rd.unclosedDays()
        if (wanted.current === of) (setDays(d), setFailed(false))
      } catch {
        if (wanted.current === of) setFailed(true)
      }
      reading.current = false
      if (wanted.current != null && wanted.current !== of) void next()
    }
    if (wants && !reading.current) void next()
    return () => {
      if (wanted.current === mine) wanted.current = null
    }
  }, [read, held, stamp, tick, today])
  const retry = useCallback(() => setTick((x) => x + 1), [])
  const shown = read ? days : NONE
  // The same read – the same arrays: „Zatwierdź” is held until another one comes (`useHeldBusy`).
  const open = useMemo(() => shown.filter((d) => !d.closed), [shown])
  const later = useMemo(() => shown.filter((d) => d.closed), [shown])
  return { open, later, failed: read && failed, retry }
}
