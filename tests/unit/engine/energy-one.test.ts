/**
 * Paczka energii 1.40.0 – jedna energia dziś (D688–D691):
 * - D688: dziś od teraz jedno źródło – `energyNow` (jak pasy przy osi: minione niezaczęte bloki planu jak odbyte wg planu, `assumePlan`) dla
 *   ostrzeżenia dnia, N3, N22, „Ułóż pod energię” i ich „X → Y”, koloru i linii rezerwy paska pulpitu; zejścia prowadzącego – z faktów;
 * - D689: jeden próg „równy rezerwie albo niższy” (dokładna wartość, `atOrBelowReserve`) – ostrzeżenie, obwódka, pasy, pasek kolumny, kropka;
 * - D690: ostrzeżenie i obwódka od teraz do końca osi (także po porze snu); zejście, które minęło, nie daje obwódki późniejszemu blokowi;
 * - D691: obwódka na bloku, który w minucie zejścia kosztuje w tej puli najwięcej – z przodu albo w tle; N3 z tego samego modelu.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { computeDay, type DayState } from '@shared/engine/day'
import { computeEnergy, energyNow, newDescents, shownOf, type EnergyState } from '@shared/engine/energy'
import { dayEnergy, stripRuns } from '@shared/engine/energyCurve'
import { cheapestSwap, energyOrderVariant, lowestEnergy, reserveWarned } from '@shared/engine/energyOrder'
import { energyTrack, type EnergyTrack } from '@shared/engine/energyTrack'
import { idxOf } from '@shared/engine/grid'
import { descentPlace, regenHere } from '@shared/engine/regenHere'
import { reserveCauses, type CauseBlock } from '@shared/engine/reserveCause'
import { engineView } from '@shared/engineView'
import type { Costs, Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { block, hourlyToWhole, Scenario } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const senses = (k: number): Costs => ({ head: 0, emotions: 0, senses: k, body: 0 })
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const day = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } })

interface Seen {
  ctx: ReturnType<Scenario['contextAt']>
  state: DayState
  facts: EnergyState
  now: EnergyState
  track: EnergyTrack
  rings: ReturnType<typeof reserveCauses>
}

/** „Dziś” at `now`: the day's energy (facts), today's energy from now on (`energyNow`), the lanes' track (`dayAxis`) and the rings on the plan's tiles. */
function seen(s: Scenario, now: string): Seen {
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const facts = computeEnergy(ctx, state, { moduleOn: true })
  const e = energyNow(ctx, state, facts)
  const track = energyTrack(DATE, state.grid, e)!
  const tiles: CauseBlock[] = ctx.plan.map((b) => ({ id: b.id, startMin: b.startMin!, endMin: b.startMin! + b.durationMin, background: b.background === true }))
  return { ctx, state, facts, now: e, track, rings: reserveCauses(track, tiles) }
}

describe('D688 – dziś od teraz jedna energia (`energyNow`)', () => {
  // Regeneracja w tle zaplanowana na 07:00, niezaczęta (pasy: zakładana), potem stały blok 10:00, który bierze bodźce.
  const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(45))
  const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-30))
  const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(45))

  it('„Wstaw regenerację tutaj” (N3) liczy jak pasy: bez ostrzeżenia na pasach – bez propozycji (z faktów byłaby przed „h”)', () => {
    const v = seen(day([P, R, H]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '08:00')
    expect(reserveWarned(v.facts)).toBe(true)
    expect(reserveWarned(v.now)).toBe(false)
    expect(regenHere(v.ctx, v.state, v.facts)).toBeNull()
  })

  it('pasek pulpitu: kolor i linia rezerwy jak pasy przy „teraz”; zejście prowadzącego zostaje z faktów', () => {
    const P2 = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(90))
    const R2 = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-60))
    const s = day([P2, R2]).checkin('06:30', FULL).ran('p', '06:30', '07:00')
    const t = s.at('07:50')
    const v = seen(s, '07:50')
    // Pasy przy „teraz”: 10 po „p”, +60 z „r” (zakładana) – 70.
    expect(v.now.shown!.senses).toBe(70)
    expect(v.facts.atReserve.senses).toBe(true)
    const view = engineView({ ctx: v.ctx, state: v.state, energy: v.facts, activity: activityOf(v.ctx.events, v.state.grid.start, t, 'pca'), now: t, name: () => 'Inne', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }, modePrefs: { sessionMode: true, classMode: true }, pending: null })
    expect(view.tone).not.toBe('rezerwa')
    expect(view.lines.some((l) => l.id.startsWith(`reserve:${DATE}:senses:`))).toBe(false)
    // The leader registers the descent of the facts (D688: the descents stay with the facts).
    expect(newDescents(v.state.grid, v.facts).map((d) => d.pool)).toEqual(['senses'])
  })

  it('„Najtańsza zamiana” (N22) i „Ułóż pod energię” liczą z energii dziś: stały blok niezaczęty przed „teraz” – zakładany, drzemka już go nie wyrównuje', () => {
    // As `cheapest-swap.test.ts` „dipDay” (a nap, „Inne”, „Analiza” 2 h before a long class – the head at the reserve before it): the swap nap ↔ „Analiza”
    // gives 19 → 28. With a fixed block 07:00–07:20 not begun before now (head −8 for the whole): the lanes count it – the nap at 08:00 still fills the head
    // to 100, but moved after „Analiza” it no longer makes up for it (19 → 20, less than the gain of 5): no swap, no order. The facts do not count it.
    const F = { ...block({ id: 'f', cat: 'inne', at: '07:00', min: 20, fixed: true, origin: 'user' }), costs: { head: 8, emotions: 0, senses: 0, body: 0 } }
    const dip = [
      block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '08:00', min: 60 }),
      block({ id: 'c', cat: 'inne', at: '09:00', min: 60 }),
      block({ id: 'e', cat: 'analiza', at: '10:00', min: 120 }),
      block({ id: 'w', cat: 'zajecia-zdalne', at: '12:00', min: 600, fixed: true })
    ]
    const at = (plan: PlanBlock[]) => {
      const s = new Scenario({ date: '2026-10-28', plan: plan.map(hourlyToWhole), wake: '06:30', settings: { transitionBufferMin: 0, reserve: 20 } }).observe('06:30', null)
      s.checkin('07:00', FULL)
      const ctx = s.contextAt(s.at('07:30'))
      const state = computeDay(ctx)
      return { ctx, state, facts: computeEnergy(ctx, state, { moduleOn: true }) }
    }
    const plain = at(dip)
    expect(cheapestSwap(plain.ctx, plain.state, plain.facts)).toMatchObject({ before: 19, after: 28 })
    const v = at([F, ...dip])
    expect(energyNow(v.ctx, v.state, v.facts).shown!.head).toBe(92)
    expect(v.facts.shown!.head).toBe(100)
    expect(cheapestSwap(v.ctx, v.state, v.facts)).toBeNull()
    expect(energyOrderVariant(v.ctx, v.state, v.facts, (b) => b.id)).toBeNull()
  })
})

describe('D689 – jeden próg: „równy rezerwie albo niższy” (dokładna wartość)', () => {
  // The lighter bar of the lanes at the reserve – `tests/web/energy-draw.test.ts` (`spansAbove`, D689).
  it('bodźce spadają dokładnie do 15 i tam stoją: ostrzeżenie, obwódka, pasek kolumny i kropka miesiąca', () => {
    const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 100, fixed: true, origin: 'user' }), senses(85))
    const v = seen(day([H]).checkin('06:30', FULL), '08:00')
    expect(reserveWarned(v.now)).toBe(true)
    expect(v.rings.get('h')?.drops.map((d) => d.pool)).toEqual(['senses'])
    expect(stripRuns(v.track).some((r) => r.pool === 'senses' && r.state === 'low')).toBe(true)
    expect(dayEnergy(v.track)).toMatchObject({ pool: 'senses', value: 15, state: 'low' })
  })
})

describe('D690 – ostrzeżenie i obwódka od teraz do końca osi', () => {
  it('zejście po porze snu: ostrzeżenie i obwódka – oba', () => {
    const N = own(block({ id: 'n', cat: 'inne', at: '23:30', min: 60, fixed: true, origin: 'user' }), senses(90))
    const v = seen(day([N]).checkin('06:30', FULL), '08:00')
    expect(v.state.bedtime.forecast).toBeLessThan(idxOf(v.state.grid, v.ctx.now) + 15 * 60 + 30)
    expect(reserveWarned(v.now)).toBe(true)
    expect(v.rings.has('n')).toBe(true)
  })

  it('zejście, które minęło, nie daje obwódki; pula wraca nad rezerwę i schodzi znów po „teraz” – obwódka na tym późniejszym bloku', () => {
    const A = own(block({ id: 'a', cat: 'inne', at: '06:30', min: 60, fixed: true, origin: 'user' }), senses(90))
    const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:30', min: 60, origin: 'user' }), senses(-60))
    const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(60))
    const v = seen(day([A, R, H]).checkin('06:30', FULL).ran('a', '06:30', '07:30').ran('r', '07:30', '08:30'), '09:00')
    expect([...v.rings.keys()]).toEqual(['h'])
    expect(v.now.drops!.map((d) => [d.pool, d.id])).toEqual([['senses', 'h']])
  })
})

describe('T-e3 – dzień całkiem miniony zachowuje obwódkę swojego zejścia (historia dnia)', () => {
  /** „Dziś” of the day `s` seen the next day (its now past its end): the facts are its whole history. */
  function past(s: Scenario): Seen {
    const ctx = s.contextAt(s.at('03:59') + 2 * 3_600_000)
    const state = computeDay(ctx)
    const facts = computeEnergy(ctx, state, { moduleOn: true })
    const track = energyTrack(DATE, state.grid, facts)!
    const tiles: CauseBlock[] = ctx.plan.map((b) => ({ id: b.id, startMin: b.startMin!, endMin: b.startMin! + b.durationMin, background: b.background === true }))
    return { ctx, state, facts, now: energyNow(ctx, state, facts), track, rings: reserveCauses(track, tiles) }
  }

  it('pierwsze zejście dnia – obwódka na bloku, w którym nastąpiło; późniejsze zejście po regeneracji – bez obwódki', () => {
    const A = own(block({ id: 'a', cat: 'inne', at: '09:00', min: 60, fixed: true, origin: 'user' }), senses(90))
    const R = own(block({ id: 'r', cat: 'regeneracja', at: '10:00', min: 60, origin: 'user' }), senses(-60))
    const H = own(block({ id: 'h', cat: 'inne', at: '14:00', min: 60, fixed: true, origin: 'user' }), senses(60))
    const v = past(day([A, R, H]).checkin('06:30', FULL).ran('a', '09:00', '10:00').ran('r', '10:00', '11:00').ran('h', '14:00', '15:00'))
    expect(v.now).toBe(v.facts)
    expect([...v.rings.keys()]).toEqual(['a'])
  })

  it('blok wg D691: w tle droższy w minucie zejścia – obwódka na nim, nie na bloku z przodu', () => {
    const F = own(block({ id: 'f', cat: 'inne', at: '10:00', min: 120, fixed: true, origin: 'user' }), senses(30))
    const B = own(block({ id: 'b', cat: 'inne', at: '10:00', min: 60, fixed: true, bg: true, origin: 'user' }), senses(80))
    const v = past(day([F, B]).checkin('06:30', FULL).ran('f', '10:00', '12:00').ran('b', '10:00', '11:00', { bg: true }))
    expect([...v.rings.keys()]).toEqual(['b'])
  })
})

describe('D691 – obwódka na bloku, który w minucie zejścia kosztuje w tej puli najwięcej (z przodu albo w tle)', () => {
  // Front „f” 10:00–12:00 (bodźce 30 za cały blok – 0,25 na minutę), w tle stały „b” 10:00–11:00 (bodźce 80 – 1,33 na minutę): bodźce schodzą do 15 około 10:54.
  const F = own(block({ id: 'f', cat: 'inne', at: '10:00', min: 120, fixed: true, origin: 'user' }), senses(30))
  const B = own(block({ id: 'b', cat: 'inne', at: '10:00', min: 60, fixed: true, bg: true, origin: 'user' }), senses(80))

  it('blok w tle droższy w tej minucie – obwódka na nim, nie na bloku z przodu; N3 stawia regenerację przed nim (ten sam model)', () => {
    const v = seen(day([F, B]).checkin('06:30', FULL), '08:00')
    expect([...v.rings.keys()]).toEqual(['b'])
    expect(v.rings.get('b')!.drops.map((d) => d.pool)).toEqual(['senses'])
    expect(descentPlace(v.state, v.now)?.placed.block.id).toBe('b')
  })

  it('blok z przodu droższy – obwódka z przodu', () => {
    const F2 = own(F, senses(240))
    const B2 = own(B, senses(20))
    const v = seen(day([F2, B2]).checkin('06:30', FULL), '08:00')
    expect([...v.rings.keys()]).toEqual(['f'])
  })
})
