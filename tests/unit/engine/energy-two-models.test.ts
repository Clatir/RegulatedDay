/**
 * Śledztwo 30.11 (zgłoszenie: blok „podświetlony”, że bodźce zejdą do rezerwy, a pasy energii mówią, że będzie dobrze). Dziś energia
 * liczy się dwoma modelami naraz:
 * - „energia dnia” – `computeEnergy(ctx, state)` bez opcji: pasek pulpitu (kolor rezerwy, linia „Bodźce na rezerwie…”, `engineView`),
 *   prowadzący (zejścia, nagroda), ostrzeżenie dnia „Prognoza energii na poziomie rezerwy” (`DayWarnings`), N3, N22, „Ułóż”;
 * - „rysunek” – `computeEnergy(…, { assumePlan: true })` (D641, D665): pasy „Dziś”, obwódka przyczyny N20, pasek kolumny dziś, N19, D529.
 * Minione niezaczęte bloki planu są w rysunku „zakładane”, w energii dnia – nie odbyły się. Do tego trzy różne progi (dokładnie ≤ rezerwa,
 * liczba na ekranie < rezerwa, wygładzona krzywa < rezerwa) i dwa zakresy (od teraz do pory snu, cały dzień).
 *
 * Każdy test sprawdza, że dwa miejsca ekranu mówią o tej samej puli i chwili to samo – na obecnym kodzie padają (odtworzenie, nie poprawka:
 * który model ma być jeden, rozstrzyga użytkownik).
 */
import { describe, expect, it } from 'vitest'
import { computeDay, type DayState } from '@shared/engine/day'
import { computeEnergy, type EnergyState } from '@shared/engine/energy'
import { energyTrack, type EnergyTrack } from '@shared/engine/energyTrack'
import { poolCurves, valuesAt } from '@shared/engine/energyCurve'
import { reserveWarned } from '@shared/engine/energyOrder'
import { reserveCauses, type CauseBlock } from '@shared/engine/reserveCause'
import { atOf } from '@shared/engine/grid'
import type { Costs } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { logicalMinuteOf } from '@shared/time/day'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<'head' | 'emotions' | 'senses' | 'body', [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const senses = (k: number): Costs => ({ head: 0, emotions: 0, senses: k, body: 0 })
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
const day = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } })

interface Screen {
  state: DayState
  /** Energia dnia: pasek pulpitu, prowadzący, ostrzeżenia dnia, N3, N22. */
  dayEnergy: EnergyState
  /** Rysunek: pasy „Dziś” i obwódka N20 (`dayItems.ts` `dayAxis`). */
  track: EnergyTrack
  /** Obwódki N20 kafelków (kafelki na miejscu z planu – D642). */
  rings: ReturnType<typeof reserveCauses>
  /** Liczby pasów przy „teraz” (`EnergyLanes` – `valuesAt`). */
  lanesNow: NonNullable<ReturnType<typeof valuesAt>>
  /** Najniższa liczba bodźców na pasach od „teraz” do pory snu (jak je widać). */
  lanesLowestSenses: number
}

function screen(s: Scenario, now: string): Screen {
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const dayEnergy = computeEnergy(ctx, state, { moduleOn: true })
  const track = energyTrack(DATE, state.grid, computeEnergy(ctx, state, { moduleOn: true, assumePlan: true }))!
  const tiles: CauseBlock[] = ctx.plan.map((b) => ({ id: b.id, startMin: b.startMin!, endMin: b.startMin! + b.durationMin, background: b.background === true }))
  const curves = poolCurves(track)
  const bed = logicalMinuteOf(DATE, atOf(state.grid, state.bedtime.forecast))
  let low = Number.POSITIVE_INFINITY
  for (let m = lm(now); m <= bed; m++) low = Math.min(low, valuesAt(curves, m)!.senses)
  return { state, dayEnergy, track, rings: reserveCauses(track, tiles), lanesNow: valuesAt(curves, lm(now))!, lanesLowestSenses: low }
}

describe('jedna energia na ekranie „Dziś” – ostrzeżenie dnia i pasy', () => {
  // Przypadek ze zgłoszenia (dane 30.11 przepisane na sztuczne): regeneracja zaplanowana w tle, niezaczęta (D647 – w rysunku „zakładana”),
  // potem blok, który bierze bodźce. Pasy liczą regenerację, ostrzeżenie dnia – nie.
  const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(30))
  const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-15))
  const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(15))

  it('ostrzeżenie „Prognoza energii na poziomie rezerwy” (bodźce) jest wtedy, gdy pasy schodzą do rezerwy', () => {
    const v = screen(day([P, R, H]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '08:00')
    // Pasy: 100 − 45 (p) + 30 (r, zakładana) − 45 (h) = 40 – nad rezerwą 15.
    expect(v.lanesLowestSenses).toBe(40)
    // Energia dnia: bez r – 55 − 45 = 10, więc ostrzeżenie, N3 i N22 mówią o rezerwie, której pasy nie pokazują.
    expect(v.dayEnergy.forecast!.reserveAt.senses).not.toBeNull()
    expect(reserveWarned(v.dayEnergy)).toBe(v.lanesLowestSenses < v.track.reserve)
  })

  it('liczba bodźców przy „teraz” na pasach jest liczbą energii dnia (pasek pulpitu, prowadzący)', () => {
    const v = screen(day([P, R, H]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '08:00')
    expect(v.lanesNow.senses).toBe(85)
    expect(v.dayEnergy.shown!.senses).toBe(v.lanesNow.senses)
  })
})

describe('jedna energia na ekranie – pasek pulpitu i pasy „teraz”', () => {
  it('pasek pulpitu ma kolor rezerwy i „Bodźce na rezerwie…” tylko wtedy, gdy pasy przy „teraz” są poniżej rezerwy (regeneracja w tle niezaczęta)', () => {
    const P = own(block({ id: 'p', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), senses(60))
    const R = own(block({ id: 'r', cat: 'regeneracja', at: '07:00', min: 40, bg: true, origin: 'user' }), senses(-30))
    const v = screen(day([P, R]).checkin('06:30', FULL).ran('p', '06:30', '07:00'), '07:50')
    // Pasy: 10 po p, +60 z r (zakładana) = 70.
    expect(v.lanesNow.senses).toBe(70)
    // Energia dnia: 10 – pula na rezerwie, pasek w kolorze rezerwy, linia komunikatu, zejście prowadzącego.
    expect(v.dayEnergy.atReserve.senses).toBe(v.lanesNow.senses < v.track.reserve)
  })

  it('odwrotnie: stały blok niezaczęty w przeszłości – pasy i obwódka „zakładane” poniżej rezerwy, pasek pulpitu bez rezerwy', () => {
    const F = own(block({ id: 'f', cat: 'inne', at: '06:30', min: 60, fixed: true, origin: 'user' }), senses(30))
    const v = screen(day([F]).checkin('06:30', FULL), '08:00')
    expect(v.lanesNow.senses).toBe(10)
    expect(v.rings.get('f')?.drops.map((d) => d.pool)).toEqual(['senses'])
    expect(v.dayEnergy.atReserve.senses).toBe(v.lanesNow.senses < v.track.reserve)
  })
})

describe('jeden próg rezerwy – ostrzeżenie dnia i obwódka N20', () => {
  it('bodźce spadają dokładnie do 15 (rezerwa): ostrzeżenie jest wtedy i tylko wtedy, gdy jest obwódka', () => {
    // Bez bloków zakładanych (wszystko w przyszłości): oba modele dają tę samą krzywą – różni je tylko próg.
    // 17 na godzinę przez 100 min = 85 jednostek: 100 → 15,0 dokładnie.
    const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 100, fixed: true, origin: 'user' }), senses(17))
    const v = screen(day([H]).checkin('06:30', FULL), '08:00')
    expect(v.lanesLowestSenses).toBe(15)
    // Energia dnia: „na poziomie rezerwy” = dokładnie ≤ 15 → ostrzeżenie; N20: liczba na ekranie < 15 → bez obwódki.
    expect(reserveWarned(v.dayEnergy)).toBe(v.rings.has('h'))
  })
})
