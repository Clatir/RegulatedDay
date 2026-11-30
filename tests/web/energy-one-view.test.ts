/**
 * D688 w oknie: ostrzeżenie dnia („Prognoza energii na poziomie rezerwy”) i klucz propozycji przy nim (N22, N3 – `cheapestSwapKeyOf`) liczą dziś od
 * teraz tak jak pasy energii (`energyNow` – minione niezaczęte bloki jak odbyte wg planu), nie z samych faktów.
 */
import { describe, expect, it } from 'vitest'
import { dayWarningTexts } from '@renderer/features/today/DayWarnings'
import { cheapestSwapKeyOf } from '@renderer/features/today/dayActions'
import type { DayModel } from '@renderer/store/day'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { Costs, Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const senses = (k: number): Costs => ({ head: 0, emotions: 0, senses: k, body: 0 })
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })

/** „Dziś” at 08:00: „p” ran 06:30–07:00 (bodźce −45), the regeneration „r” in the background 07:00–07:40 not begun (+30 on the lanes), „h” fixed 10:00 (−45). */
function model(withRegen: boolean): DayModel {
  const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(45))
  const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-30))
  const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(45))
  const s = new Scenario({ date: DATE, plan: withRegen ? [P, R, H] : [P, H], wake: '06:30', settings: { transitionBufferMin: 0 } }).checkin('06:30', FULL).ran('p', '06:30', '07:00')
  const ctx = s.contextAt(s.at('08:00'))
  const state = computeDay(ctx)
  return { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }), dayFile: null } as unknown as DayModel
}

describe('D688 – ostrzeżenie dnia i klucz N22/N3 z energii dziś', () => {
  it('regeneracja w tle niezaczęta (pasy: bodźce 40, nad rezerwą) – bez ostrzeżenia i bez szukania propozycji, choć z faktów bodźce schodzą do 10', () => {
    const m = model(true)
    expect(m.energy.warnings).toEqual(['prognoza energii na poziomie rezerwy'])
    expect(dayWarningTexts(m)).toEqual([])
    expect(cheapestSwapKeyOf(m)).toBeNull()
  })

  it('bez tej regeneracji pasy też schodzą do rezerwy – ostrzeżenie jest, klucz liczony', () => {
    const m = model(false)
    expect(dayWarningTexts(m)).toEqual(['Prognoza energii na poziomie rezerwy'])
    expect(cheapestSwapKeyOf(m)).not.toBeNull()
  })
})
