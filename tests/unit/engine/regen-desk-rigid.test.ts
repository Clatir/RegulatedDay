/**
 * R1 (D699, D705) × sztywna oś (D701, D708): regeneracja przy komputerze z przodu i blok stały.
 * - Regeneracja nigdy nie idzie w tło obok stałego (D701 – `timer.ts` `beside` i `auto.ts` `fixedStartLists` ją wyłączają), więc `fixedBeside`
 *   i R1 nie spotykają się: „Zacznij” stałego kliknięte kończy regenerację od razu, a w jej zerze samoczynnego końca nie pisze ani komputer,
 *   przy którym jesteś (`regenEndOf`), ani prowadzący. Pada, gdyby R1 albo `fixedBeside` pisały koniec regeneracji, która już nie biegnie z przodu.
 * - Stały według planu w trakcie regeneracji czeka na jej koniec (spec „Bloki”, bez `block.fg`): w zerze koniec pisze R1, stały zaczyna się
 *   w tej chwili.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, regenEndOf, FIXED_BESIDE_RULE, REGEN_PLAN_RULE, type AutoEvent } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import { timerAction, timerNow } from '@shared/engine/timer'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
/** You are at the computer all the time (input before every zero). */
const atDesk = () => true

const day = () =>
  new Scenario({
    date: DATE,
    plan: [block({ id: 'r', cat: 'regeneracja', variant: 'gra', at: '13:00', min: 90 }), block({ id: 'w', cat: 'zajecia-zdalne', at: '14:00', min: 60, fixed: true })]
  })
    .observe('07:00', null)
    .start('r', '13:00')

function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t, present: atDesk })
  s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}

/** What the computer at which you are writes itself (R1), at `time`. */
function writer(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const e = regenEndOf({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, present: atDesk })
  const out = e ? [e] : []
  s.write(out, t)
  return out
}

describe('R1 × D701: regeneracja przy komputerze i blok stały', () => {
  it('„Zacznij” stałego o 14:00 przy biegnącej „grze” 13:00–14:30: regeneracja kończy się kliknięciem (nie idzie w tło – D701 nie dotyczy regeneracji), R1 w zerze nie pisze nic', () => {
    const s = day()
    const t = s.at('14:00')
    const r = timerAction(s.contextAt(t), s.stateAt(t), { a: 'start', block: 'w' }, t)
    expect(r.ok && r.events.map((e) => [e.k, e.block, (e as { bg?: boolean }).bg ?? null])).toEqual([
      ['block.end', 'r', null],
      ['block.start', 'w', false]
    ])
    if (r.ok) s.write(r.events, t)
    const now = timerNow(s.state('14:05'))
    expect(now.fg?.info.id).toBe('w')
    expect(now.bg).toEqual([])
    // At its zero (14:30): neither the computer at which you are (R1) nor the leader (`fixedBeside`, `regenPlan`) writes an end of it.
    expect(writer(s, '14:30')).toEqual([])
    const at = leader(s, '14:30')
    expect(at.filter((e) => e.block === 'r')).toEqual([])
    expect(at.some((e) => e.autoRule === REGEN_PLAN_RULE || e.autoRule === FIXED_BESIDE_RULE)).toBe(false)
    expect(s.state('14:32').facts.blocks.get('r')?.endedAt).toBe(s.state('14:32').facts.blocks.get('w')?.startedAt)
  })

  it('stały według planu czeka na koniec regeneracji (nic w tło); w zerze 14:30 koniec pisze R1, stały zaczyna się wtedy', () => {
    const s = day()
    expect(leader(s, '14:00').filter((e) => e.block === 'r' || e.block === 'w')).toEqual([])
    expect(timerNow(s.state('14:05')).fg?.info.id).toBe('r')
    const end = writer(s, '14:30')
    expect(end.map((e) => [e.k, e.block, e.autoRule])).toEqual([['block.end', 'r', REGEN_PLAN_RULE]])
    const after = leader(s, '14:30')
    expect(after.filter((e) => e.block === 'w').map((e) => [e.k, e.autoRule])).toEqual([['block.start', 'fixedStart']])
    expect(after.some((e) => e.autoRule === FIXED_BESIDE_RULE)).toBe(false)
  })
})
