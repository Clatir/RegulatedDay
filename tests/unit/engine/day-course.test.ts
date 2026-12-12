/**
 * Pasy energii B+ (D1031, T5690–T5697): „przebieg dnia” – `dayCourse` (stany puli w chwilach dnia, próbki wykresu dymku, najniższa prognoza, „Do końca
 * pracy”) i `courseAt` (kursor na osi, koniec przytrzymanego bloku). Liczby z tej samej krzywej co pasy przy osi 1.24 – tor liczony tu regułą `dayAxis`
 * (`lanesTrack`); to samo z prawdziwym `dayAxis` okna – `tests/web/day-course-axis.test.ts`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computeDay, type DayContext, type DayState } from '@shared/engine/day'
import { courseAt, dayCourse, NOON_MIN, pastAt } from '@shared/engine/dayCourse'
import { computeEnergy, energyNow, type EnergyState } from '@shared/engine/energy'
import { curveAt, poolCurves, valuesAt } from '@shared/engine/energyCurve'
import { assumedEnergy, energyTrack, type EnergyTrack } from '@shared/engine/energyTrack'
import { atOf, idxOf } from '@shared/engine/grid'
import { POOLS, type Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { logicalMinuteOf } from '@shared/time/day'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-12-11'
const DAY_MS = 24 * 60 * 60_000
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const cost = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })

// The day of the mock-up (piątek 11.12, typ zwykły – pora snu 22:00, rezerwa 15): the last work block ends 17:30 and takes the senses down to the reserve.
const PLAN = [
  own(block({ id: 'raport', cat: 'inne', at: '09:00', min: 180, origin: 'user' }), cost(30, 5, 20, 0)),
  own(block({ id: 'przeglad', cat: 'inne', at: '13:30', min: 90, origin: 'user' }), cost(14, 0, 10, 1)),
  own(block({ id: 'sesja', cat: 'inne', at: '15:30', min: 120, fixed: true, origin: 'user' }), cost(10, 4, 55, 0)),
  own(block({ id: 'drzemka', cat: 'regeneracja', at: '19:00', min: 60, origin: 'user' }), cost(-10, -4, -20, -10))
]
const scenario = (plan: PlanBlock[] = PLAN) => new Scenario({ date: DATE, plan, wake: '07:00', settings: { transitionBufferMin: 0 } })
/** Today at 14:20 as in the mock-up: the check-in 08:20, „raport” done, „przegląd” running since 13:30. */
const today1420 = (plan: PlanBlock[] = PLAN) => scenario(plan).checkin('08:20', FULL).ran('raport', '09:00', '12:00').start('przeglad', '13:30')

/**
 * The track the lanes of „Dziś” draw – the rule of `dayAxis` (`dayItems.ts`): today or a day to come without its own check-in – from the assumed one
 * (T2430; today the plan's blocks not begun before now as run by the plan, D641); today with it – the energy of today from now on (D688); else the day's.
 */
function lanesTrack(ctx: DayContext, state: DayState, energy: EnergyState, today: string): EnergyTrack | null {
  const live = ctx.date === today && energy.enabled
  if (ctx.date >= today && !energy.known && energy.enabled) return assumedEnergy(ctx, state, true, live)
  return energyTrack(ctx.date, state.grid, live && energy.known ? energyNow(ctx, state, energy) : energy)
}

/**
 * „Dziś” of `s` counted at the instant `t` with `today` as the window's day: the model (`useDay`), the lanes' track and the course from what the window
 * has – as `TodayPage` passes them (`isToday ? now : null`). `nowAt` – the line „teraz” of the axis (`dayAxis`: the instant to the minute).
 */
function screen(s: Scenario, t: number, today = DATE, moduleOn = true) {
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn })
  const model = { date: DATE, state, energy }
  const now = today === DATE ? t : null
  const track = lanesTrack(ctx, state, energy, today)
  const nowAt = logicalMinuteOf(DATE, atOf(state.grid, idxOf(state.grid, t)))
  return { ctx, state, energy, model, track, nowAt, course: dayCourse({ day: model, track, now, today }) }
}
const at = (s: Scenario, hhmm: string) => screen(s, s.at(hhmm))

afterEach(() => vi.restoreAllMocks())

describe('przykład z makiety (check-in 08:20, teraz 14:20, koniec pracy 17:30, koniec dnia 22:00)', () => {
  const { course } = at(today1420(), '14:20')

  it('chwile tabelki dymku: check-in, 12:00, teraz, najniższa prognoza, koniec pracy, koniec dnia', () => {
    const c = course!
    expect(c.when).toBe('today')
    expect(c.assumed).toBe(false)
    expect(c.now).toBe(lm('14:20'))
    const b = c.pools.senses
    expect(b.checkIn).toMatchObject({ at: lm('08:20'), value: 100, past: true, low: false })
    expect(b.noon).toMatchObject({ at: NOON_MIN, value: 80, past: true })
    expect(b.now).toMatchObject({ at: lm('14:20'), past: true, low: false })
    // „Bodźce 15 o 17:30” – po pracy, na rezerwie (D689: dokładnie 15 ≤ 15).
    expect(b.afterWork).toMatchObject({ at: lm('17:30'), value: 15, exact: 15, past: false, low: true })
    expect(b.min).toMatchObject({ at: lm('17:30'), value: 15, past: false, low: true })
    // 22:00 – pora snu typu zwykłego; drzemka 19:00–20:00 oddała 20.
    expect(b.dayEnd).toMatchObject({ at: lm('22:00'), value: 35, past: false, low: false })
    expect(b.reserve).toBe(15)
  })

  it('pas „Teraz”: najniższa prognoza spośród pul (Bodźce 15 o 17:30, na rezerwie) i „Do końca pracy” 3 h 10', () => {
    expect(course!.lowest).toMatchObject({ pool: 'senses', at: lm('17:30'), value: 15, low: true })
    expect(course!.workEnd).toEqual({ at: lm('17:30'), leftMin: 190 })
  })

  it('wykres od check-inu do końca dnia', () => {
    expect(course!.from).toBe(lm('08:20'))
    expect(course!.to).toBe(lm('22:00'))
    for (const p of POOLS) {
      const pts = course!.pools[p].points
      expect(pts[0]!.at).toBe(lm('08:20'))
      expect(pts.at(-1)!.at).toBe(lm('22:00'))
      // Each moment of the table is a point of the chart.
      for (const m of [NOON_MIN, lm('14:20'), lm('17:30')]) expect(pts.some((x) => x.at === m)).toBe(true)
    }
  })
})

describe('zgodność z pasami 1.24 i silnikiem', () => {
  it('„teraz” = liczby pasów przy linii „teraz” (`valuesAt` toru pasów) = energia dziś od teraz (`energyNow`)', () => {
    const v = at(today1420(), '14:20')
    const lanes = valuesAt(poolCurves(v.track), v.nowAt)!
    const engine = energyNow(v.ctx, v.state, v.energy).shown!
    expect(v.course!.now).toBe(v.nowAt)
    for (const p of POOLS) {
      expect(v.course!.pools[p].now!.value).toBe(lanes[p])
      expect(v.course!.pools[p].now!.value).toBe(engine[p])
    }
  })

  it('koniec pracy jak „Koniec pracy (prognoza)” w „Dzień w liczbach”, koniec dnia jak „Pora snu” tamże', () => {
    const v = at(today1420(), '14:20')
    const lmOf = (idx: number) => logicalMinuteOf(DATE, atOf(v.state.grid, idx))
    expect(v.course!.workEnd!.at).toBe(lmOf(v.state.forecastWorkEnd!))
    expect(v.course!.pools.head.dayEnd!.at).toBe(lmOf(v.state.bedtime.forecast))
  })

  it('T5725: pora snu za końcem krzywej (koniec siatki, 03:59) – koniec dnia przycięty do końca krzywej, nie null', () => {
    const v = at(today1420(), '14:20')
    const g = v.state.grid
    const lmOf = (idx: number) => logicalMinuteOf(DATE, atOf(g, idx))
    const late = { ...v.model, state: { ...v.state, bedtime: { ...v.state.bedtime, forecast: g.length - 1 } } }
    const curves = poolCurves(v.track)
    const curveEnd = Math.min(...POOLS.map((p) => curves[p].t.at(-1)!))
    // The curve of the lanes ends before the grid does – the bedtime at the grid's end lies past it.
    expect(lmOf(g.length - 1)).toBeGreaterThan(curveEnd)
    const c = dayCourse({ day: late, track: v.track, now: v.ctx.now, today: DATE })!
    for (const p of POOLS) {
      const end = c.pools[p].dayEnd
      expect(end).not.toBeNull()
      expect(end!.at).toBe(Math.floor(curveEnd))
      expect(end!.exact).toBe(curveAt(curves[p], Math.floor(curveEnd)))
      expect(c.pools[p].points.at(-1)!.at).toBe(c.to)
    }
    expect(c.to).toBeLessThanOrEqual(curveEnd)
  })

  it('najniższa prognoza jak „najniższa energia” silnika dziś (`forecast.min`, od teraz do końca osi – D690)', () => {
    const v = at(today1420(), '14:20')
    const min = energyNow(v.ctx, v.state, v.energy).forecast!.min
    for (const p of POOLS) expect(v.course!.pools[p].min!.value).toBe(Math.round(min[p]))
  })
})

describe('ciągłość w chwili teraz', () => {
  it('ostatni punkt „było” stoi w „teraz” z wartością „teraz”; prognoza idzie dalej od niego', () => {
    const { course } = at(today1420(), '14:20')
    for (const p of POOLS) {
      const pts = course!.pools[p].points
      for (let i = 1; i < pts.length; i++) expect(pts[i]!.at).toBeGreaterThan(pts[i - 1]!.at)
      const k = pts.findIndex((x) => !x.past)
      expect(pts[k - 1]).toEqual({ at: lm('14:20'), value: course!.pools[p].now!.exact, past: true })
      expect(pts.slice(0, k).every((x) => x.past)).toBe(true)
      expect(pts.slice(k).every((x) => !x.past && x.at > lm('14:20'))).toBe(true)
      // The forecast is the same curve on both sides of now: a minute later is a step of the curve, not a jump.
      expect(Math.abs(curveAt(course!.curves[p], lm('14:20') + 1)! - course!.pools[p].now!.exact)).toBeLessThan(1)
    }
  })

  it('„teraz” między próbkami toru (14:23) też jest punktem wykresu', () => {
    const { course } = at(today1420(), '14:23')
    const pts = course!.pools.senses.points
    expect(pts.some((x) => x.at === lm('14:23') && x.past)).toBe(true)
    expect(pts.find((x) => x.at > lm('14:23'))!.past).toBe(false)
  })
})

describe('courseAt – stan w dowolnej minucie (kursor na osi, koniec przytrzymanego bloku)', () => {
  const { course } = at(today1420(), '14:20')

  it('koniec „Sesji” 17:30 – prognoza, bodźce na rezerwie; 12:00 – było', () => {
    expect(courseAt(course!, lm('17:30'))!.senses).toMatchObject({ value: 15, past: false, low: true })
    expect(courseAt(course!, NOON_MIN)!.senses).toMatchObject({ value: 80, past: true, low: false })
    expect(courseAt(course!, lm('14:20'))!.head.past).toBe(true)
    expect(courseAt(course!, lm('14:21'))!.head.past).toBe(false)
  })

  it('przed check-inem – nic (energia nieznana); po końcu dnia – prognoza do końca osi; za osią – nic', () => {
    expect(courseAt(course!, lm('08:00'))).toBeNull()
    expect(courseAt(course!, lm('08:20'))).not.toBeNull()
    expect(courseAt(course!, lm('23:30'))!.senses).toMatchObject({ value: 35, past: false })
    expect(courseAt(course!, lm('04:00+1') + 1)).toBeNull()
  })

  it('te same liczby co pasy przy osi w tej minucie', () => {
    const curves = poolCurves(at(today1420(), '14:20').track)
    for (const m of [lm('10:00'), lm('16:45'), lm('21:10')]) {
      const lanes = valuesAt(curves, m)!
      for (const p of POOLS) expect(courseAt(course!, m)![p].value).toBe(lanes[p])
    }
  })
})

describe('po końcu pracy i najniższa po porze snu', () => {
  it('koniec pracy minął: bez „po pracy” i bez „Do końca pracy”; najniższa od teraz', () => {
    const s = today1420().end('przeglad', '15:00').ran('sesja', '15:30', '17:30')
    const { course } = at(s, '18:00')
    expect(course!.workEnd).toBeNull()
    for (const p of POOLS) expect(course!.pools[p].afterWork).toBeNull()
    expect(course!.lowest).toMatchObject({ pool: 'senses', at: lm('18:00'), value: 15, past: true, low: true })
  })

  it('dzień bez pracy: bez „po pracy” i bez „Do końca pracy”', () => {
    const { course } = at(scenario([PLAN[3]!]).checkin('08:20', FULL), '10:00')
    expect(course!.workEnd).toBeNull()
    expect(course!.pools.head.afterWork).toBeNull()
  })

  it('D690: blok po porze snu schodzi niżej – najniższa prognoza po 22:00, wykres sięga do niej', () => {
    const late = own(block({ id: 'noc', cat: 'inne', at: '22:30', min: 60, origin: 'user' }), cost(50, 0, 0, 0))
    const { course } = at(today1420([...PLAN, late]), '14:20')
    // Głowa: 100 − 30 − 14 − 10 + 10 = 56 przed nocą, 6 o 23:30 (nad zerem – bez podłogi).
    expect(course!.pools.head.min).toMatchObject({ at: lm('23:30'), value: 6, low: true })
    expect(course!.lowest!.pool).toBe('head')
    expect(course!.to).toBe(lm('23:30'))
    expect(course!.pools.head.dayEnd!.at).toBe(lm('22:00'))
    expect(course!.pools.head.points.at(-1)!.at).toBe(lm('23:30'))
  })
})

describe('dzień inny niż dziś', () => {
  it('przeszły: wszystko „było”, bez „teraz”, bez „po pracy”; najniższa – najniższy stan dnia', () => {
    const s = today1420().end('przeglad', '15:00').ran('sesja', '15:30', '17:30').ran('drzemka', '19:00', '20:00')
    const { course } = screen(s, s.at('10:00+1'), '2026-12-12')
    expect(course!.when).toBe('past')
    expect(course!.now).toBeNull()
    expect(course!.workEnd).toBeNull()
    for (const p of POOLS) {
      expect(course!.pools[p].now).toBeNull()
      expect(course!.pools[p].afterWork).toBeNull()
      expect(course!.pools[p].points.every((x) => x.past)).toBe(true)
    }
    expect(course!.pools.senses.checkIn).toMatchObject({ at: lm('08:20'), value: 100, past: true })
    expect(course!.lowest).toMatchObject({ pool: 'senses', at: lm('17:30'), value: 15, past: true, low: true })
    expect(courseAt(course!, lm('21:00'))!.senses).toMatchObject({ value: 35, past: true })
    expect(pastAt(course!, lm('23:00'))).toBe(true)
  })

  it('przeszły bez check-inu – brak przebiegu (jak pasy)', () => {
    const s = scenario()
    expect(screen(s, s.at('10:00+1'), '2026-12-12').course).toBeNull()
  })

  it('przyszły: wszystko prognoza z planu od przyjętego check-inu, wykres od pobudki, „po pracy” z planu', () => {
    const s = scenario()
    const { course } = screen(s, s.at('10:00') - DAY_MS, '2026-12-10')
    expect(course!.when).toBe('future')
    expect(course!.assumed).toBe(true)
    expect(course!.now).toBeNull()
    expect(course!.from).toBe(lm('07:00'))
    expect(course!.workEnd).toBeNull()
    const b = course!.pools.senses
    expect(b.checkIn).toBeNull()
    expect(b.now).toBeNull()
    expect(b.afterWork).toMatchObject({ at: lm('17:30'), value: 15, past: false, low: true })
    expect(b.points.every((x) => !x.past)).toBe(true)
    expect(course!.lowest).toMatchObject({ pool: 'senses', at: lm('17:30'), value: 15 })
  })

  it('dziś przed check-inem: przyjęty check-in, wykres od pobudki, „teraz” jest', () => {
    const { course } = at(scenario(), '07:30')
    expect(course!.assumed).toBe(true)
    expect(course!.pools.head.checkIn).toBeNull()
    expect(course!.from).toBe(lm('07:00'))
    expect(course!.pools.head.now).toMatchObject({ at: lm('07:30'), value: 100, past: true })
  })
})

describe('energia wyłączona albo nieznana', () => {
  it('moduł energii wyłączony – null (pasy też nic nie rysują)', () => {
    const v = screen(today1420(), today1420().at('14:20'), DATE, false)
    expect(v.track).toBeNull()
    expect(v.course).toBeNull()
  })

  it('bez toru – null', () => {
    const v = at(today1420(), '14:20')
    expect(dayCourse({ day: v.model, track: null, now: today1420().at('14:20'), today: DATE })).toBeNull()
  })
})

describe('wolne zegary – czas tylko z wejścia', () => {
  it('dayCourse i courseAt nie czytają zegara', () => {
    const v = at(today1420(), '14:20')
    const clock = () => {
      throw new Error('zegar')
    }
    vi.spyOn(Date, 'now').mockImplementation(clock)
    const course = dayCourse({ day: v.model, track: v.track, now: today1420().at('14:20'), today: DATE })
    expect(course!.now).toBe(lm('14:20'))
    expect(courseAt(course!, lm('17:30'))!.senses.value).toBe(15)
  })

  it('ten sam dzień z inną chwilą „teraz” – inne „było / prognoza”', () => {
    const v = at(today1420(), '14:20')
    const later = dayCourse({ day: v.model, track: v.track, now: today1420().at('14:40'), today: DATE })!
    expect(later.now).toBe(lm('14:40'))
    expect(later.pools.head.points.filter((x) => x.past).at(-1)!.at).toBe(lm('14:40'))
  })
})
