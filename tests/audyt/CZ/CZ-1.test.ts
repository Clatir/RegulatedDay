// CZ-1: on the night the clock goes back (24→25.10.2026), at 02:30 of the SECOND 02:xx, „+ Blok” / Ctrl+N / „Zaplanuj…” (`nextFreeStart`)
// must not put a block in the past (D1087: never before now) – the logical minute 1590 is placed at the FIRST 02:30, an hour ago.
import { describe, expect, it } from 'vitest'
import { nextFreeStart } from '../../../src/renderer/features/cases/casesUi'
import { logicalMinuteOf, placeLogical, resolveLogical } from '@shared/time/day'
import { Scenario } from '../../unit/engine/dsl'

const DATE = '2026-10-24'

describe('CZ-1', () => {
  it('CZ-1: the second 02:30 has the same logical minute as the first, and the minute is placed at the first', () => {
    const r = resolveLogical(DATE, 1590)
    expect(r.ok && r.ambiguous).toBe(true)
    const second = r.ok ? r.other! : 0
    expect(logicalMinuteOf(DATE, second)).toBe(1590)
    expect(placeLogical(DATE, 1590)).toBe(second - 60 * 60_000)
  })

  it('CZ-1: nextFreeStart at 02:30 of the second 02:xx gives a start before now', () => {
    const r = resolveLogical(DATE, 1590)
    const now = r.ok ? r.other! : 0
    const s = new Scenario({ date: DATE, plan: [] })
    const state = s.stateAt(now)
    const w = { isToday: true, nowMin: logicalMinuteOf(DATE, now), wakeMin: state.snapshot?.wakeMin ?? 420 }
    const start = nextFreeStart(state, w, 60)
    expect(placeLogical(DATE, start)).toBeGreaterThanOrEqual(now)
  })
})
