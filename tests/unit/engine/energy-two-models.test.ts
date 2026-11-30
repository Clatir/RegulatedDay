/**
 * Śledztwo 30.11 (zgłoszenie: blok „podświetlony”, że bodźce zejdą do rezerwy, a pasy energii mówią, że będzie dobrze). Do 1.40.0 dziś energia
 * liczyła się dwoma modelami naraz („energia dnia” – `computeEnergy` bez opcji – dla paska pulpitu, ostrzeżenia dnia, N3, N22, „Ułóż”;
 * „rysunek” – `assumePlan`, D641, D665 – dla pasów, obwódki N20, paska kolumny), z trzema progami (dokładnie ≤ rezerwa, liczba na ekranie
 * < rezerwa, wygładzona krzywa < rezerwa) i dwoma zakresami (od teraz do pory snu, cały dzień).
 *
 * D688: dziś od teraz jedna energia – `energyNow` (jak pasy: minione niezaczęte bloki jak odbyte wg planu) dla ostrzeżenia, N3, N22, „Ułóż”,
 * koloru i linii rezerwy paska pulpitu; zejścia prowadzącego, gra, oceny – dalej z faktów. D689: jeden próg „równy rezerwie albo niższy”
 * (dokładna wartość, `atOrBelowReserve`). D690: ostrzeżenie i obwódka – od teraz do końca osi. Koszty – koszt całego bloku (D695, K1):
 * liczby przeliczone tak, by spadki były te same co w odtworzeniu (30 min × 30/h × 3 = 45 → koszt całości 45).
 *
 * Każdy test sprawdza, że dwa miejsca ekranu mówią o tej samej puli i chwili to samo (na kodzie sprzed 1.40.0 padały).
 */
import { describe, expect, it } from 'vitest'
import { computeDay, type DayState } from '@shared/engine/day'
import { computeEnergy, energyNow, type EnergyState } from '@shared/engine/energy'
import { energyTrack, type EnergyTrack } from '@shared/engine/energyTrack'
import { atOrBelowReserve, poolCurves, valuesAt } from '@shared/engine/energyCurve'
import { reserveWarned } from '@shared/engine/energyOrder'
import { reserveCauses, type CauseBlock } from '@shared/engine/reserveCause'
import type { Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const senses = (k: number): Costs => ({ head: 0, emotions: 0, senses: k, body: 0 })
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const day = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } })

interface Screen {
  state: DayState
  /** Energia dziś od teraz (D688, `energyNow`): pasek pulpitu (kolor, linia rezerwy), ostrzeżenie dnia, N3, N22, „Ułóż”. */
  dayEnergy: EnergyState
  /** Energia z faktów: prowadzący (zejścia, nagroda), gra, oceny. */
  facts: EnergyState
  /** Rysunek: pasy „Dziś” i obwódka N20 (`dayItems.ts` `dayAxis`). */
  track: EnergyTrack
  /** Obwódki N20 kafelków (kafelki na miejscu z planu – D642). */
  rings: ReturnType<typeof reserveCauses>
  /** Liczby pasów przy „teraz” (`EnergyLanes` – `valuesAt`). */
  lanesNow: NonNullable<ReturnType<typeof valuesAt>>
  /** Najniższa liczba bodźców na pasach od „teraz” do końca osi (jak je widać; D690). */
  lanesLowestSenses: number
}

function screen(s: Scenario, now: string): Screen {
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const facts = computeEnergy(ctx, state, { moduleOn: true })
  const dayEnergy = energyNow(ctx, state, facts)
  // The lanes of „Dziś” (`dayItems.ts` `dayAxis`): the drawing of today.
  const track = energyTrack(DATE, state.grid, computeEnergy(ctx, state, { moduleOn: true, assumePlan: true }))!
  const tiles: CauseBlock[] = ctx.plan.map((b) => ({ id: b.id, startMin: b.startMin!, endMin: b.startMin! + b.durationMin, background: b.background === true }))
  const curves = poolCurves(track)
  const last = track.samples.at(-1)!.at
  let low = Number.POSITIVE_INFINITY
  for (let m = lm(now); m <= last; m++) low = Math.min(low, valuesAt(curves, m)!.senses)
  return { state, dayEnergy, facts, track, rings: reserveCauses(track, tiles), lanesNow: valuesAt(curves, lm(now))!, lanesLowestSenses: low }
}

describe('jedna energia na ekranie „Dziś” – ostrzeżenie dnia i pasy', () => {
  // Przypadek ze zgłoszenia (dane 30.11 przepisane na sztuczne): regeneracja zaplanowana w tle, niezaczęta (D647 – w rysunku „zakładana”),
  // potem blok, który bierze bodźce. Pasy liczą regenerację, ostrzeżenie dnia – nie.
  const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(45))
  const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-30))
  const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(45))

  it('ostrzeżenie „Prognoza energii na poziomie rezerwy” (bodźce) jest wtedy, gdy pasy schodzą do rezerwy', () => {
    const v = screen(day([P, R, H]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '08:00')
    // Pasy: 100 − 45 (p) + 30 (r, zakładana) − 45 (h) = 40 – nad rezerwą 15.
    expect(v.lanesLowestSenses).toBe(40)
    // Z faktów (bez r) byłoby 55 − 45 = 10 – ostrzeżenie, N3 i N22 mówiłyby o rezerwie, której pasy nie pokazują; dziś od teraz liczą jak pasy (D688).
    expect(v.facts.forecast!.reserveAt.senses).not.toBeNull()
    expect(v.dayEnergy.forecast!.reserveAt.senses).toBeNull()
    expect(reserveWarned(v.dayEnergy)).toBe(atOrBelowReserve(v.lanesLowestSenses, v.track.reserve))
  })

  it('liczba bodźców przy „teraz” na pasach jest liczbą energii dziś (pasek pulpitu)', () => {
    const v = screen(day([P, R, H]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '08:00')
    expect(v.lanesNow.senses).toBe(85)
    expect(v.dayEnergy.shown!.senses).toBe(v.lanesNow.senses)
  })
})

describe('jedna energia na ekranie – pasek pulpitu i pasy „teraz”', () => {
  it('pasek pulpitu ma kolor rezerwy i „Bodźce na rezerwie…” tylko wtedy, gdy pasy przy „teraz” są poniżej rezerwy (regeneracja w tle niezaczęta)', () => {
    const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(90))
    const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-60))
    const v = screen(day([P, R]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '07:50')
    // Pasy: 10 po p, +60 z r (zakładana) = 70.
    expect(v.lanesNow.senses).toBe(70)
    // Z faktów: 10 – zejście prowadzącego zostaje (D688); kolor i linia paska – jak pasy.
    expect(v.facts.atReserve.senses).toBe(true)
    expect(v.dayEnergy.atReserve.senses).toBe(atOrBelowReserve(v.lanesNow.senses, v.track.reserve))
  })

  it('odwrotnie: stały blok niezaczęty w przeszłości – pasy i obwódka „zakładane” poniżej rezerwy, pasek pulpitu bez rezerwy', () => {
    const F = own(block({ id: 'f', cat: 'inne', at: '06:30', min: 60, fixed: true, origin: 'user' }), senses(90))
    const v = screen(day([F]).checkin('06:30', FULL), '08:00')
    expect(v.lanesNow.senses).toBe(10)
    // D690: zejście, które już minęło (07:27, przed „teraz”), nie daje obwódki – ani bloku, który je spowodował.
    expect(v.rings.size).toBe(0)
    expect(v.dayEnergy.atReserve.senses).toBe(atOrBelowReserve(v.lanesNow.senses, v.track.reserve))
  })
})

describe('jeden próg rezerwy – ostrzeżenie dnia i obwódka N20', () => {
  it('bodźce spadają dokładnie do 15 (rezerwa): ostrzeżenie jest wtedy i tylko wtedy, gdy jest obwódka', () => {
    // Bez bloków zakładanych (wszystko w przyszłości): oba modele dają tę samą krzywą – różnił je tylko próg.
    // Koszt całości 85 przez 100 min: 100 → 15,0 dokładnie.
    const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 100, fixed: true, origin: 'user' }), senses(85))
    const v = screen(day([H]).checkin('06:30', FULL), '08:00')
    expect(v.lanesLowestSenses).toBe(15)
    // D689: „równy rezerwie albo niższy” – i ostrzeżenie, i obwódka.
    expect(reserveWarned(v.dayEnergy)).toBe(true)
    expect(reserveWarned(v.dayEnergy)).toBe(v.rings.has('h'))
  })
})
