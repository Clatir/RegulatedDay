/**
 * D693: w 1.39.0 samoczynny koniec regeneracji przy komputerze (D667, D686, D687, D692) jest wyłączony (`REGEN_AUTO_END`) – regeneracja przy
 * komputerze po zerze pyta „Dalej?” i nie kończy się sama, a „jednym ciągiem przy komputerze” traktuje ją jak każdy blok przy komputerze
 * (jak przed 1.39.0). Reguła za przełącznikiem – `regen-desk-end.test.ts` (włącza go dla siebie).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, questionsOf, REGEN_PLAN_RULE, type AutoEvent } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import { REGEN_AUTO_END } from '@shared/engine/regenAutoEnd'
import { timerNow } from '@shared/engine/timer'
import type { PlanBlock } from '@shared/model/plan'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const gra = (id: string, at: string, min = 30) => block({ id, cat: 'regeneracja', variant: 'gra', at, min })
const inne = (id: string, at: string, min = 30) => block({ id, cat: 'inne', at, min })

function day(plan: PlanBlock[] = [gra('r', '14:00'), inne('w', '15:00')], settings: Record<string, unknown> = {}): Scenario {
  return new Scenario({ date: DATE, plan, settings }).observe('07:00', null).start('r', '14:00')
}

function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
  s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}

function asksNext(s: Scenario, time: string): boolean {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  return questionsOf({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t }).some((q) => q.kind === 'next')
}

describe('D693: samoczynny koniec regeneracji przy komputerze wyłączony w 1.39.0', () => {
  it('przełącznik domyślnie wyłączony', () => {
    expect(REGEN_AUTO_END).toBe(false)
  })

  it('po zerze: „Dalej?” jak przed 1.39.0, bez końca `regenPlan` – regeneracja biegnie dalej', () => {
    const s = day()
    expect(leader(s, '14:30').filter((e) => e.autoRule === REGEN_PLAN_RULE)).toEqual([])
    expect(asksNext(s, '14:30')).toBe(true)
    expect(leader(s, '14:35').filter((e) => e.autoRule === REGEN_PLAN_RULE)).toEqual([])
    expect(timerNow(s.state('14:36')).fg?.info.id).toBe('r')
    // The leader's deadlines as before: the planned end, then 10 min after it.
    const t = s.at('14:31')
    expect(nextDeadline(s.stateAt(t), t, s.contextAt(t).events)).toBe(s.at('14:40'))
  })

  it('„jednym ciągiem przy komputerze” (D570): regeneracja jak każdy blok przy komputerze – koniec i start następnego o zerze', () => {
    const s = day([gra('r', '14:00'), inne('w', '14:30')], { deskChain: true })
    expect(leader(s, '14:30').map((e) => `${e.autoRule} ${e.k} ${e.block}`)).toEqual(['deskChain block.end r', 'deskChain block.start w'])
  })
})
