// CZ-2: the quick capture „@HH:MM” of the current minute must still stand (D603, `notPlacedBefore`: „the current one still stands”) –
// also in the middle of that minute, not only at its first millisecond.
import { describe, expect, it } from 'vitest'
import { notPlacedBefore } from '@shared/quickSaid'
import { placeLogical } from '@shared/time/day'

describe('CZ-2', () => {
  it('CZ-2: „@10:00” typed at 10:00:30 still stands (the current minute)', () => {
    const today = '2026-12-21'
    const at = placeLogical(today, 600) + 30_000
    expect(notPlacedBefore(today, 600, at)).toBeNull()
  })

  it('CZ-2: at 10:00:00 sharp it stands (as the existing tests have it)', () => {
    const today = '2026-12-21'
    expect(notPlacedBefore(today, 600, placeLogical(today, 600))).toBeNull()
  })
})
