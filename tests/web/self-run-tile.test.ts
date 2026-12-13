/**
 * D1046 (T5999): the tile's note of a start by itself within 5 min on the axis of „Dziś” (`dayAxis`, `marks`) – „zacznie się sam o 10:00”, after „Nie
 * zaczynaj” „nie zacznie się sam o 10:00”; not earlier, not on another day than today.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { selfStartLineId, SELF_START_SKIP } from '@shared/engine/selfRun'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { dayAxis } from '@renderer/features/plan/dayItems'
import type { DayModel } from '@renderer/store/day'
import { block, Scenario } from '../unit/engine/dsl'

const TODAY = '2026-11-25'
const names = { rd: rdFrom({}), settings: undefined, routines: [], requests: [] } as unknown as Parameters<typeof dayAxis>[1]

function marksAt(plan: PlanBlock[], now: string, o: { skip?: string; today?: string } = {}) {
  const s = new Scenario({ date: TODAY, plan, wake: '06:30' }).observe('07:00', null)
  if (o.skip) s.mark(o.skip, selfStartLineId(TODAY, 'b'), SELF_START_SKIP)
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const model = { date: TODAY, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }) } as unknown as DayModel
  return dayAxis(model, { ...names, settings: s.settings }, s.at(now), o.today ?? TODAY).items.find((i) => i.id === 'b')!.marks
}

describe('dopisek kafelka startu samoczynnego (D1046)', () => {
  const plan = [block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true, origin: 'user' })]

  it('5 min przed: „zacznie się sam o 10:00”; wcześniej i od godziny startu – nic', () => {
    expect(marksAt(plan, '09:54')).not.toContain('zacznie się sam o 10:00')
    expect(marksAt(plan, '09:55')).toContain('zacznie się sam o 10:00')
    expect(marksAt(plan, '09:59')).toContain('zacznie się sam o 10:00')
  })

  it('po „Nie zaczynaj”: „nie zacznie się sam o 10:00”', () => {
    expect(marksAt(plan, '09:57', { skip: '09:56' })).toContain('nie zacznie się sam o 10:00')
  })

  it('blok stały też; elastyczny bez „Zaczyna się sam” i dzień inny niż dziś – nic', () => {
    expect(marksAt([block({ id: 'b', cat: 'zajecia-zdalne', at: '10:00', min: 30, fixed: true, origin: 'user' })], '09:57')).toContain('zacznie się sam o 10:00')
    expect(marksAt([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, origin: 'user' })], '09:57').some((m) => m.includes('sam o'))).toBe(false)
    expect(marksAt(plan, '09:57', { today: '2026-11-24' }).some((m) => m.includes('sam o'))).toBe(false)
  })
})
