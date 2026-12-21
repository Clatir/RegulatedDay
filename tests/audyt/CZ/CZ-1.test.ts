// CZ-1 – the part NOT fixed (1.69.2 review; fixed: „now” of every start proposed or compared with now – `ownLogicalMinuteOf`, the second pass of
// the doubled hour is 03:00: „+ Blok”, Ctrl+N, „Zaplanuj…”, „Tydzień”, free places, drops on the axis, the quick capture, the templates' „od teraz”
// and „minione”; tests in tests/unit/time.test.ts, tests/web/night-new-block.test.ts, tests/unit/wlasnosci/cz-czas.test.ts).
// What stays: a minute of the plan (`startMin`, a typed hour) cannot name the SECOND 02:xx of the autumn night – the model of logical minutes has no
// place for it (spec „Dzień i czas”: the doubled hour typed means the first, „z wyborem drugiej” – the block's fields have no such choice; T422).
// Its fix is a change of the data format (an additive field of the block, e.g. `startPick: 'second'`, read by `placeLogical` / `idxOfLogical`) and a
// new choice in the fields – a decision for the main session. Until then these tests fail by design.
import { describe, expect, it } from 'vitest'
import { parseEndAt } from '@shared/blockEnd'
import { placeLogical, resolveLogical } from '@shared/time/day'

const DATE = '2026-10-24'
const second = (min: number): number => {
  const r = resolveLogical(DATE, min)
  return r.ok ? r.other! : 0
}

describe('CZ-1 (niepoprawione): druga 02:xx nocy 24/25.10.2026 w minutach planu', () => {
  it('„Zakończ o…” bloku zaczętego o drugiej 02:10, wpisane 02:20 o drugiej 02:30 – koniec godzinę przed startem (pole liczy minuty, nie chwile)', () => {
    const start = second(1570)
    const p = parseEndAt('2:20', { from: 1570, to: 1590 }, DATE)
    expect(p.ok).toBe(true)
    // The end the timer is asked for (`endBlockAt` – `placeLogical`): the FIRST 02:20 – before the block began.
    if (p.ok) expect(placeLogical(DATE, p.value)).toBeGreaterThanOrEqual(start)
  })

  it('żadna minuta planu nie stawia bloku o drugiej 02:40 (model nie ma wyboru „druga”)', () => {
    const target = second(1600)
    const found = Array.from({ length: 1440 }, (_, i) => 240 + i).some((m) => placeLogical(DATE, m) === target)
    expect(found).toBe(true)
  })
})
