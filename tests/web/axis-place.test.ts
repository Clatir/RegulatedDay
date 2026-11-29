/**
 * D642 (runda 3): what „Dziś” reads of a block's place – the panel's start where the axis draws it (UX1), its end „ok. HH:MM” and the end of a
 * full group (D492) where the forecast puts them (`today/axisPlace.ts`).
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { Answer } from '@shared/model/events'
import type { Pool } from '@shared/model/categories'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { forecastEndOf, panelPlace } from '@renderer/features/today/axisPlace'
import { parallelChange } from '@renderer/features/today/dayPush'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const TODAY = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const zero = { head: 0, emotions: 0, senses: 0, body: 0 }
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const names = { rd: rdFrom({}), settings: undefined, routines: [], requests: [] } as unknown as Parameters<typeof dayAxis>[1]
function axisAt(plan: PlanBlock[], now: string) {
  const s = new Scenario({ date: TODAY, plan: [...plan, LATER], wake: '06:30', settings: { transitionBufferMin: 0 } }).checkin('06:30', FULL)
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const model = { date: TODAY, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
  return { axis: dayAxis(model, { ...names, settings: s.settings }, s.at(now), TODAY), model }
}

describe('miejsce bloku dla panelu i upuszczenia (D642)', () => {
  it('panel bloku po bloku: początek tam, gdzie oś go rysuje (10:00), koniec „ok.” z prognozy (12:00) – a 9–10, b po a 30 min, teraz 10:30', () => {
    const a: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: zero }
    const b: PlanBlock = { ...block({ id: 'b', cat: 'inne', after: 'a', min: 30, origin: 'user' }), costs: zero }
    const { axis } = axisAt([a, b], '10:30')
    expect(panelPlace(axis.items, 'b')).toEqual({ start: lm('10:00'), end: lm('12:00') })
    expect(panelPlace(axis.items, 'nie-ma')).toBeUndefined()
  })
  it('pełna grupa 9–10 (trzy bloki), teraz 11:00: koniec grupy z prognozy – blok upuszczony na nią staje o 12:00', () => {
    const g = ['g1', 'g2', 'g3'].map((id, k): PlanBlock => ({ ...block({ id, cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: zero, ...(k ? { alongside: 'g1' } : {}) }))
    const d: PlanBlock = { ...block({ id: 'd', cat: 'inne', at: '15:00', min: 30, origin: 'user' }), costs: zero }
    const { axis, model } = axisAt([...g, d], '11:00')
    expect(forecastEndOf(axis.items, 'g2')).toBe(lm('12:00'))
    expect(forecastEndOf(axis.items, 'nie-ma')).toBeNull()
    const c = parallelChange(model, 'd', 'g2', 3, (x) => forecastEndOf(axis.items, x), () => 'G', false)
    expect(c !== 'same' && c?.block.startMin).toBe(lm('12:00'))
  })
})
