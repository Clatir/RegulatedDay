/**
 * Pasy energii B+ (D1031, T5690): `dayCourse` z tego, co okno już ma – model dnia (`useDay`) i tor pasów `dayAxis(...).energy` – mówi o „teraz” to samo,
 * co pasy przy osi 1.24 (liczby przy linii „teraz”) i co oś (linia „teraz”, „pora snu”); dzień przyszły – z przyjętego check-inu, jak pasy. Reguły
 * przebiegu – `tests/unit/engine/day-course.test.ts`.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { courseAt, dayCourse } from '@shared/engine/dayCourse'
import { computeEnergy } from '@shared/engine/energy'
import { poolCurves, valuesAt } from '@shared/engine/energyCurve'
import { POOLS, type Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { dayAxis } from '@renderer/features/plan/dayItems'
import type { DayModel } from '@renderer/store/day'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-12-11'
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const PLAN = [
  own(block({ id: 'raport', cat: 'inne', at: '09:00', min: 180, origin: 'user' }), { head: 30, emotions: 5, senses: 20, body: 0 }),
  // Not begun before now: the lanes count it by its plan (D641) – B+ too, through the same track.
  own(block({ id: 'mail', cat: 'inne', at: '12:30', min: 30, origin: 'user' }), { head: 6, emotions: 8, senses: 4, body: 0 }),
  own(block({ id: 'przeglad', cat: 'inne', at: '13:30', min: 90, origin: 'user' }), { head: 14, emotions: 0, senses: 10, body: 1 }),
  own(block({ id: 'sesja', cat: 'inne', at: '15:30', min: 120, fixed: true, origin: 'user' }), { head: 10, emotions: 4, senses: 55, body: 0 })
]
const scenario = () => new Scenario({ date: DATE, plan: PLAN, wake: '07:00', settings: { transitionBufferMin: 0 } })

/** „Dziś” as `TodayPage` counts it: `dayAxis(model, names, isToday ? now : null, today)` and the course from the same. */
function page(s: Scenario, t: number, today: string) {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const model = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
  const now = today === DATE ? t : null
  const axis = dayAxis(model, { rd: rdFrom({}), settings: s.settings, routines: [], requests: [] }, now, today)
  return { axis, course: dayCourse({ day: model, track: axis.energy, now, today }) }
}

describe('B+ i pasy przy osi 1.24 – jedna krzywa', () => {
  it('liczby „teraz” = liczby pasów przy linii „teraz”; „teraz” i koniec dnia = linie osi', () => {
    const s = scenario().checkin('08:20', FULL).ran('raport', '09:00', '12:00').start('przeglad', '13:30')
    const { axis, course } = page(s, s.at('14:20') + 25_000, DATE)
    const nowLine = axis.markers.find((m) => m.now)!
    const lanes = valuesAt(poolCurves(axis.energy), nowLine.at)!
    expect(course!.now).toBe(nowLine.at)
    for (const p of POOLS) expect(course!.pools[p].now!.value).toBe(lanes[p])
    expect(course!.pools.head.dayEnd!.at).toBe(axis.markers.find((m) => m.label.startsWith('pora snu'))!.at)
    expect(course!.lowest).toMatchObject({ pool: 'senses', at: lm('17:30'), low: true })
  })

  it('kursor na osi: te same liczby co dymek pasów w tej minucie', () => {
    const s = scenario().checkin('08:20', FULL).ran('raport', '09:00', '12:00').start('przeglad', '13:30')
    const { axis, course } = page(s, s.at('14:20'), DATE)
    const curves = poolCurves(axis.energy)
    for (const m of [lm('12:45'), lm('17:30'), lm('20:00')]) {
      const lanes = valuesAt(curves, m)!
      for (const p of POOLS) expect(courseAt(course!, m)![p].value).toBe(lanes[p])
    }
  })

  it('dzień przyszły – z przyjętego check-inu, jak pasy (`assumed`)', () => {
    const s = scenario()
    const { axis, course } = page(s, s.at('10:00') - 24 * 60 * 60_000, '2026-12-10')
    expect(axis.energy!.assumed).toBe(true)
    expect(course).toMatchObject({ when: 'future', assumed: true, now: null })
  })
})
