// CZ-3: a time that does not exist on the day (27→28.03.2027, 02:00–02:59) typed for a block is refused with a message (spec „Dzień i czas”,
// T422) – only the ritual's DayTime checks it; the quick capture „@2:30” takes it in silence and the block lands at 03:00.
import { describe, expect, it } from 'vitest'
import { parseQuickWords } from '@shared/quickDates'
import { notPlacedBefore } from '@shared/quickSaid'
import { logicalMinuteOf, placeLogical, resolveLogical } from '@shared/time/day'

const DATE = '2027-03-27'

describe('CZ-3', () => {
  it('CZ-3: „@2:30” on 27.03.2027 is the skipped hour – the quick capture says why it was not put (no silent move to 03:00)', () => {
    const at = placeLogical(DATE, 600)
    const q = parseQuickWords('Raport @2:30', DATE, [], logicalMinuteOf(DATE, at))
    expect(q.startMin).toBe(1590)
    expect(q.doDate).toBe(DATE)
    // The minute does not exist on the day; placed anyway it is 03:00.
    expect(resolveLogical(DATE, 1590).ok).toBe(false)
    expect(placeLogical(DATE, 1590)).toBe(placeLogical(DATE, 1620))
    // Typed, it must be refused with a message – the capture's own reasons have none for it.
    expect(notPlacedBefore(DATE, q.startMin!, at)).not.toBeNull()
  })
})
