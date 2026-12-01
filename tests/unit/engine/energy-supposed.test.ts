/**
 * D641: the drawing of today's energy counts the blocks of the plan not begun whose planned start is past as if they ran by the plan
 * (`computeEnergy(…, { assumePlan: true })`) – at their place in the plan, the flexible ones too (never moved to now), once (their part of the
 * forecast goes); what the log says wins (begun, cancelled, parked, another block run in the meantime). Without the option nothing changes
 * – the leader, the game, the grades and the warnings count as before.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, newDescents, supposedOf } from '@shared/engine/energy'
import { costTrial, trialLowest } from '@shared/engine/trialEnergy'
import { dragPreview, judgeDrag } from '@shared/engine/groupDrag'
import { groupEnergy, judgeGroup, shiftedDay } from '@shared/engine/groupEdit'
import { columnEnergy } from '@shared/engine/energyTrack'
import { reserveCauses } from '@shared/engine/reserveCause'
import { horizonDay } from '@shared/engine/week'
import { idxOf } from '@shared/engine/grid'
import { POOLS, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number, emotions: number, senses: number, body: number) => ({ head, emotions, senses, body })
/** The case of the report: 06:30–07:30 (5 · 0 · 5 · 5 an hour) and 07:30–08:30 (10 · 25 · 0 · −10), nobody began them. */
const A: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(15, 0, 15, 15) }
const B: PlanBlock = { ...block({ id: 'b', cat: 'inne', at: '07:30', min: 60, origin: 'user' }), costs: costs(30, 75, 0, -30) }
/** A work block late in the day: the morning is not a day without work (where time without a block is regeneration). */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })

const sc = (plan: PlanBlock[] = [A, B, LATER]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } })
const headAt = (s: Scenario, now: string, at: string, assumePlan = true) => {
  const { day, energy } = s.energyWithDay(now, { assumePlan })
  return energy.series.head[idxOf(day.grid, s.at(at))]
}
/** The runs of a block the drawing counts from, in minutes of the grid (`m`). */
const runsOf = (s: Scenario, now: string, id: string) =>
  s
    .energy(now, { assumePlan: true })
    .runs!.filter((r) => r.id === id)
    .map((r) => ({ from: r.from, to: r.to, forecast: r.forecast, supposed: r.supposed === true }))
/** A minute of the grid: from 04:00 (an ordinary day). */
const m = (hhmm: string) => lm(hhmm) - 240

describe('D641 – minione niezaczęte bloki planu w rysunku energii', () => {
  it('o 07:50 bez startów: głowa 75 jak z przebiegami w logu; bez opcji – 100 jak dotąd', () => {
    const s = sc().checkin('06:30', FULL)
    expect(s.energy('07:50').now!.head).toBe(100)
    const e = s.energy('07:50', { assumePlan: true })
    const ran = sc().checkin('06:30', FULL).ran('a', '06:30', '07:30').start('b', '07:30').energy('07:50')
    expect(ran.now!.head).toBe(75)
    expect(e.now).toEqual(ran.now)
  })

  it('blok przez „teraz” liczy się raz: krzywa do końca planowanego odcinka jak z przebiegami w logu, jego odcinek prognozy znika', () => {
    const s = sc().checkin('06:30', FULL)
    const { day, energy } = s.energyWithDay('07:50', { assumePlan: true })
    const ran = sc().checkin('06:30', FULL).ran('a', '06:30', '07:30').start('b', '07:30').energyWithDay('07:50')
    const to = idxOf(day.grid, s.at('08:30'))
    for (const p of POOLS) expect(Array.from(energy.series[p].slice(0, to + 1))).toEqual(Array.from(ran.energy.series[p].slice(0, to + 1)))
    // 15 + 30 of the head, never more.
    expect(energy.series.head[to]).toBe(55)
    // Each block once, at its plan's place – a, b, and never a part of the forecast at now.
    expect(runsOf(s, '07:50', 'a')).toEqual([{ from: m('06:30'), to: m('07:30'), forecast: false, supposed: true }])
    expect(runsOf(s, '07:50', 'b')).toEqual([{ from: m('07:30'), to: m('08:30'), forecast: false, supposed: true }])
    expect(energy.supposed).toEqual([{ from: idxOf(day.grid, s.at('06:30')), to: idxOf(day.grid, s.at('07:50')) }])
  })

  it('bez opcji nic się nie zmienia: przebiegi bez zakładanych, bez zakresu, prognoza, ostrzeżenia i zejścia do zapisu jak dotąd', () => {
    const heavy: PlanBlock = { ...block({ id: 'h', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(90, 0, 0, 0) }
    const s = sc([heavy, LATER]).checkin('06:30', FULL)
    const { day, energy } = s.energyWithDay('07:50')
    expect(energy.supposed).toBeUndefined()
    expect(energy.runs!.some((r) => r.supposed)).toBe(false)
    // The forecast runs the heavy block from now: no descent yet, the warning of the forecast.
    expect(newDescents(day.grid, energy)).toEqual([])
    expect(energy.warnings).toEqual(['prognoza energii na poziomie rezerwy'])
    // With the option the drawing counts it at 06:30 – the curve goes down before now.
    const drawn = s.energyWithDay('07:50', { assumePlan: true }).energy
    expect(drawn.series.head[idxOf(day.grid, s.at('07:30'))]).toBe(10)
  })

  it('fakty wygrywają: blok zaczęty liczy się z logu (start 07:40, nie plan 07:30), odwołany i zaparkowany przed startem – wcale', () => {
    const begun = sc().checkin('06:30', FULL).start('b', '07:40')
    // a assumed 06:30–07:30 (−15), b from the log 07:40–07:50 (−5).
    expect(begun.energy('07:50', { assumePlan: true }).now!.head).toBe(80)
    expect(runsOf(begun, '07:50', 'b').every((r) => !r.supposed)).toBe(true)
    const cancelled = sc().checkin('06:30', FULL)
    cancelled.raw({ k: 'block.cancel', block: 'a', at: cancelled.at('06:20'), rule: 'user' }, '06:20')
    // b assumed 07:30–07:50: −10.
    expect(cancelled.energy('07:50', { assumePlan: true }).now!.head).toBe(90)
    expect(runsOf(cancelled, '07:50', 'a')).toEqual([])
    const parked = sc().checkin('06:30', FULL)
    parked.raw({ k: 'block.park', block: 'a', at: parked.at('06:20'), rule: 'user' }, '06:20')
    expect(parked.energy('07:50', { assumePlan: true }).now!.head).toBe(90)
  })

  it('inny blok przebiegnięty w czasie planu zakładanego wygrywa swoje minuty – zakładany liczy się tylko w pozostałych', () => {
    const free: PlanBlock = { ...block({ id: 'x', cat: 'inne', at: '12:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const s = sc([A, B, free, LATER]).checkin('06:30', FULL).ran('x', '06:30', '07:00')
    // a only 07:00–07:30 – there its whole 15 (D695: the cost of the block, whatever the minutes it has).
    expect(headAt(s, '07:50', '07:30')).toBe(85)
    expect(runsOf(s, '07:50', 'a')).toEqual([{ from: m('07:00'), to: m('07:30'), forecast: false, supposed: true }])
  })

  it('stały blok z przeszłości bez startu liczy się według planu (prognoza go już nie ma); stały przez „teraz” – raz, od swojego startu', () => {
    const fixed: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '06:30', min: 60, fixed: true, origin: 'user' }), costs: costs(30, 0, 0, 0) }
    const s = sc([fixed, LATER]).checkin('06:30', FULL)
    expect(s.energy('09:00').now!.head).toBe(100)
    expect(headAt(s, '09:00', '07:30')).toBe(70)
    // D665: 07:30–09:00 as after „Potwierdź minione wg planu” – free time after a block that ran costs nothing (D696 p. 5).
    expect(s.energy('09:00', { assumePlan: true }).now!.head).toBe(70)
    const { day, energy } = s.energyWithDay('09:00', { assumePlan: true })
    // The range of the assumed: from its start to its end (before now).
    expect(energy.supposed).toEqual([{ from: idxOf(day.grid, s.at('06:30')), to: idxOf(day.grid, s.at('07:30')) }])
    const through: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '07:30', min: 60, fixed: true, origin: 'user' }), costs: costs(30, 0, 0, 0) }
    const t = sc([through, LATER]).checkin('06:30', FULL)
    // Without the option the forecast has it from now – its whole cost in the minutes left of it (D696 p. 1): 08:30 is 100 − 30 as well.
    expect(headAt(t, '07:50', '08:30', false)).toBe(70)
    expect(headAt(t, '07:50', '08:30')).toBe(70)
    expect(runsOf(t, '07:50', 'f')).toEqual([{ from: m('07:30'), to: m('08:30'), forecast: false, supposed: true }])
  })

  it('zakres zakładanego zaczyna się najwcześniej od check-inu', () => {
    const s = sc().checkin('07:00', FULL)
    const { day, energy } = s.energyWithDay('07:50', { assumePlan: true })
    expect(energy.supposed).toEqual([{ from: idxOf(day.grid, s.at('07:00')), to: idxOf(day.grid, s.at('07:50')) }])
    // Before the check-in there is no energy: a counted from 07:00 only (−7,5), b 07:30–07:50 (−10).
    expect(energy.now!.head).toBe(82.5)
  })

  it('zakotwiczony liczy się po swojej kotwicy według planu; kotwica odwołana – nie (prognoza też go nie ma)', () => {
    const C: PlanBlock = { ...block({ id: 'c', cat: 'inne', after: 'a', min: 30, origin: 'user' }), costs: costs(45, 0, 0, 0) }
    const s = sc([A, C, LATER]).checkin('06:30', FULL)
    // a 06:30–07:30 (−15), c 07:30–07:50 of its 07:30–08:00 (−30).
    expect(s.energy('07:50', { assumePlan: true }).now!.head).toBe(55)
    expect(runsOf(s, '07:50', 'c')).toEqual([{ from: m('07:30'), to: m('08:00'), forecast: false, supposed: true }])
    const gone = sc([A, C, LATER]).checkin('06:30', FULL)
    gone.raw({ k: 'block.cancel', block: 'a', at: gone.at('06:20'), rule: 'user' }, '06:20')
    expect(gone.energy('07:50', { assumePlan: true }).now!.head).toBe(100)
    expect(gone.energy('07:50', { assumePlan: true }).supposed).toBeUndefined()
  })

  it('tło planu: stały w tle i elastyczny w tle – pełny koszt (D651, D647); blok obok w grupie – też pełny (D696 p. 3)', () => {
    const W: PlanBlock = { ...block({ id: 'w', cat: 'inne', at: '06:30', min: 60, fixed: true, bg: true, origin: 'user' }), costs: costs(60, 0, 0, 0) }
    // a −15, w in the background whole: −60 (D651).
    expect(headAt(sc([A, W, LATER]).checkin('06:30', FULL), '07:50', '07:30')).toBe(25)
    const V: PlanBlock = { ...block({ id: 'v', cat: 'inne', at: '06:30', min: 60, bg: true, origin: 'user' }), costs: costs(60, 0, 0, 0) }
    // D647: a −15, v whole beside it: 20 an hour × 3 = −60.
    expect(headAt(sc([A, V, LATER]).checkin('06:30', FULL), '07:50', '07:30')).toBe(25)
    // The fixed background alone counts whole (D651), but marks nothing as assumed (its front is nothing – the log's free time).
    const alone = sc([W, LATER]).checkin('06:30', FULL)
    expect(headAt(alone, '07:50', '07:30')).toBe(40)
    expect(alone.energy('07:50', { assumePlan: true }).supposed).toBeUndefined()
    // A group of two: g beside a – behind it, its whole cost (D696 p. 3; before 1.40.0 nothing, D476); in front a: 100 − 15 − 30.
    const G: PlanBlock = { ...block({ id: 'g', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), alongside: 'a', costs: costs(30, 0, 0, 0) }
    const grouped = sc([A, G, LATER]).checkin('06:30', FULL)
    expect(headAt(grouped, '07:50', '07:30')).toBe(55)
    expect(runsOf(grouped, '07:50', 'g')).toEqual([{ from: m('06:30'), to: m('07:30'), forecast: false, supposed: true }])
  })
})

describe('D641 – krzywa kolumny i przyjęty check-in', () => {
  const ctxAt = (s: Scenario, now: string) => {
    const ctx = s.contextAt(s.at(now))
    return { ctx, state: computeDay(ctx) }
  }

  it('kolumna dnia dzisiejszego z paskiem niesie zakres zakładanego (minuty osi), także przed check-inem; kropka miesiąca, dzień miniony i przyszły – nie', () => {
    const s = sc().checkin('06:30', FULL)
    const { ctx, state } = ctxAt(s, '07:50')
    const today = columnEnergy(ctx, state, 'today', true, true)!
    expect(today.supposed).toEqual([{ from: lm('06:30'), to: lm('07:50') }])
    expect(today.runs!.find((r) => r.id === 'a')).toMatchObject({ startMin: lm('06:30'), endMin: lm('07:30'), forecast: false, supposed: true, planStartMin: lm('06:30'), planEndMin: lm('07:30') })
    // The month's dot (no strip): from the facts.
    expect(columnEnergy(ctx, state, 'today', true)!.supposed).toBeUndefined()
    expect(columnEnergy(ctx, state, 'past', true, true)!.supposed).toBeUndefined()
    // A day to come (seen today at 07:50): nothing of it is past – nothing assumed.
    const fut = new Scenario({ date: '2026-11-26', plan: [A, B, LATER], wake: '06:30', settings: { transitionBufferMin: 0 } })
    const futCtx = fut.contextAt(s.at('07:50'))
    expect(columnEnergy(futCtx, computeDay(futCtx), 'future', true, true)!.supposed).toBeUndefined()
    // Before the check-in: from the assumed one (T2430) – the plan's past too.
    const before = ctxAt(sc(), '07:50')
    const assumed = columnEnergy(before.ctx, before.state, 'today', true, true)!
    expect(assumed.assumed).toBe(true)
    expect(assumed.supposed).toEqual([{ from: lm('06:30'), to: lm('07:50') }])
    const at = assumed.samples.find((x) => x.at === lm('07:50'))!
    expect(at.head).toBe(75)
  })
})

describe('D641 po przeglądzie – fakty, zakresy, kolumny (D642), przyczyna', () => {
  const ctxAt = (s: Scenario, now: string) => {
    const ctx = s.contextAt(s.at(now))
    return { ctx, state: computeDay(ctx) }
  }

  it('blok, któremu log zabrał wszystkie minuty przed teraz, zostaje w prognozie (przy „teraz”); tak samo zakotwiczony za dłuższą kotwicą', () => {
    const a: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(30, 0, 0, 0) }
    const x: PlanBlock = { ...block({ id: 'x', cat: 'inne', at: '12:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const c: PlanBlock = { ...block({ id: 'c', cat: 'inne', at: '07:30', min: 10, origin: 'user' }), costs: costs(15, 0, 0, 0) }
    const s = sc([a, x, c, LATER]).checkin('06:30', FULL).ran('x', '06:30', '07:30')
    // c is assumed (07:30–07:40: −15); a – none of its minutes left before now – runs where the forecast puts it, from now.
    expect(s.energy('07:50', { assumePlan: true }).now!.head).toBe(85)
    expect(runsOf(s, '07:50', 'a')).toEqual([{ from: m('07:50'), to: m('08:50'), forecast: true, supposed: false }])
    expect(supposedOf(s.state('07:50')).has('a')).toBe(false)
    const { day, energy } = s.energyWithDay('07:50', { assumePlan: true })
    expect(energy.supposed).toEqual([{ from: idxOf(day.grid, s.at('07:30')), to: idxOf(day.grid, s.at('07:40')) }])
    // Without the option and with it a counts the same after now: 30 of the head from 07:50 to 08:50 (D665: the free time before it as after
    // „Potwierdź minione wg planu” of c – the drawing may stand higher, never a different cost of a).
    expect(headAt(s, '07:50', '07:50')! - headAt(s, '07:50', '08:50')!).toBe(30)
    // D708: without the option c (its hour passed, not begun) stands at now too, beside a – both due (before 1.42 the chain put it after a): 30 + 15.
    expect(headAt(s, '07:50', '07:50', false)! - headAt(s, '07:50', '08:50', false)!).toBe(45)
    // Anchored after a block that ran longer than planned (k 06:30–07:00 ran to 07:45): its plan's place (07:00–07:30) is the log's – the forecast.
    const k: PlanBlock = { ...block({ id: 'k', cat: 'inne', at: '06:30', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const d: PlanBlock = { ...block({ id: 'd', cat: 'inne', after: 'k', min: 30, origin: 'user' }), costs: costs(45, 0, 0, 0) }
    const t = sc([k, d, c, LATER]).checkin('06:30', FULL).ran('k', '06:30', '07:45')
    expect(supposedOf(t.state('07:50')).has('d')).toBe(false)
    expect(runsOf(t, '07:50', 'd').every((r) => r.forecast && !r.supposed)).toBe(true)
  })

  it('zakres zakładanego to lista: minuty biegu z logu między dwoma zakładanymi nie są zakładane', () => {
    const a: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '08:00', min: 60, origin: 'user' }), costs: costs(15, 0, 0, 0) }
    const b: PlanBlock = { ...block({ id: 'b', cat: 'inne', at: '10:00', min: 60, origin: 'user' }), costs: costs(15, 0, 0, 0) }
    const x: PlanBlock = { ...block({ id: 'x', cat: 'inne', at: '13:00', min: 60, origin: 'user' }), costs: costs(15, 0, 0, 0) }
    const s = sc([a, b, x, LATER]).checkin('06:30', FULL).ran('x', '09:00', '10:00')
    const { day, energy } = s.energyWithDay('11:30', { assumePlan: true })
    const i = (hhmm: string) => idxOf(day.grid, s.at(hhmm))
    expect(energy.supposed).toEqual([
      { from: i('08:00'), to: i('09:00') },
      { from: i('10:00'), to: i('11:00') }
    ])
  })

  it('D642: kafelek kolumny dziś stoi tam, gdzie energia go liczy – minione niezaczęte na miejscu planu, zaczęty – z faktów, przyszły – jak dotąd', () => {
    const F: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '09:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
    const { ctx, state } = ctxAt(sc([A, B, F, LATER]).checkin('06:30', FULL), '07:50')
    const tiles = horizonDay(ctx, 'today', null, { assumePlan: true }).blocks
    const tile = (id: string) => tiles.find((t) => t.id === id)!
    // a and b at their plan's place (the forecast had them at 07:50 and 08:50); what they are stays the forecast's (planned, movable).
    expect(tile('a')).toMatchObject({ startMin: lm('06:30'), endMin: lm('07:30'), state: 'planned', movable: true, supposed: true })
    expect(tile('b')).toMatchObject({ startMin: lm('07:30'), endMin: lm('08:30'), state: 'planned', movable: true, supposed: true })
    // f – its hour to come: where the forecast puts it (after a and b there).
    const fc = state.forecast.find((p) => p.block.id === 'f')!
    expect(tile('f').startMin).toBe(lm('04:00') + fc.from)
    // Begun: where it ran.
    const begun = ctxAt(sc([A, B, F, LATER]).checkin('06:30', FULL).start('b', '07:40'), '07:50')
    expect(horizonDay(begun.ctx, 'today', null, { assumePlan: true }).blocks.find((t) => t.id === 'b')!.startMin).toBe(lm('07:40'))
  })

  it('kropka miesiąca dziś z faktów, pasek kolumny z zakładanymi (`assumePlan`)', () => {
    const { ctx } = ctxAt(sc().checkin('06:30', FULL), '07:50')
    const strip = horizonDay(ctx, 'today', null, { assumePlan: true }).energy!
    expect(strip.supposed).toEqual([{ from: lm('06:30'), to: lm('07:50') }])
    const month = horizonDay(ctx, 'today', null, { costs: false }).energy!
    expect(month.supposed).toBeUndefined()
    expect(month.samples.find((x) => x.at === lm('07:50'))!.head).toBe(100)
  })

  it('przyczyna w zakładanym kawałku poza kafelkiem: godziny planu bloku, nie kawałka', () => {
    const samples = [lm('06:30'), lm('07:00'), lm('07:30'), lm('08:00')].map((at, k) => ({ at, head: [60, 40, 10, 10][k]!, emotions: 90, senses: 90, body: 90 }))
    const track = { samples, reserve: 15, runs: [{ id: 'a', startMin: lm('07:00'), endMin: lm('07:30'), background: false, forecast: false, supposed: true as const, planStartMin: lm('06:30'), planEndMin: lm('07:30') }] }
    const drop = reserveCauses(track, [{ id: 'a', startMin: lm('09:00'), endMin: lm('10:00') }]).get('a')!.drops[0]!
    expect(drop).toMatchObject({ pool: 'head', supposed: true, runs: { startMin: lm('06:30'), endMin: lm('07:30'), forecast: false } })
    // At its plan's place (D642) – nothing to tell of the place.
    expect(reserveCauses(track, [{ id: 'a', startMin: lm('06:30'), endMin: lm('07:30') }]).get('a')!.drops[0]!.runs).toBeUndefined()
  })
})

describe('D642 po przeglądzie 2 – miejsce z prognozy dla logiki, widoki bez krzywej, bufor, moduł', () => {
  const ctxAt = (s: Scenario, now: string) => {
    const ctx = s.contextAt(s.at(now))
    return { ctx, state: computeDay(ctx) }
  }

  it('kafelek przesunięty niesie miejsce z prognozy (`forecastAt`); „Agenda” i miesiąc (bez paska) – kafelki z prognozy, bez „zakładany”', () => {
    const { ctx } = ctxAt(sc().checkin('06:30', FULL), '07:50')
    const strip = horizonDay(ctx, 'today', null, { assumePlan: true }).blocks.find((t) => t.id === 'a')!
    expect(strip).toMatchObject({ startMin: lm('06:30'), endMin: lm('07:30'), forecastAt: { startMin: lm('07:50'), endMin: lm('08:50') } })
    for (const opts of [{ curve: false }, { costs: false }, {}]) {
      const a = horizonDay(ctx, 'today', null, opts).blocks.find((t) => t.id === 'a')!
      expect(a).toMatchObject({ startMin: lm('07:50'), endMin: lm('08:50') })
      expect(a.supposed).toBeUndefined()
      expect(a.forecastAt).toBeUndefined()
    }
    // The module off: the tiles stay where the forecast puts them, the curve none.
    const off = horizonDay(ctx, 'today', null, { assumePlan: true, moduleOn: false })
    expect(off.blocks.find((t) => t.id === 'a')).toMatchObject({ startMin: lm('07:50') })
    expect(off.energy).toBeNull()
  })

  it('blok po buforze dekompresji, którego nie ma (odwołany): stoi zaraz po kotwicy, jak w prognozie – 10:00–10:45, bez dziury', () => {
    const a: PlanBlock = { ...block({ id: 'a', cat: 'inne', at: '09:00', min: 60, origin: 'user' }), costs: costs(15, 0, 0, 0) }
    const buf: PlanBlock = { ...block({ id: 'dk', cat: 'inne', after: 'a', min: 15, origin: 'decompress', source: 'a' }), costs: costs(-5, 0, 0, 0) }
    const b: PlanBlock = { ...block({ id: 'b', cat: 'inne', after: 'a', min: 45, origin: 'user' }), costs: costs(5, 0, 0, 0) }
    const s = sc([a, buf, b, LATER]).checkin('06:30', FULL)
    s.raw({ k: 'block.cancel', block: 'dk', at: s.at('08:00'), rule: 'user' }, '08:00')
    const sup = supposedOf(s.state('11:30'))
    expect(sup.has('dk')).toBe(false)
    expect(sup.get('b')).toMatchObject({ from: m('10:00'), to: m('10:45') })
    // With the buffer in place: after it (10:15).
    const kept = sc([a, buf, b, LATER]).checkin('06:30', FULL)
    expect(supposedOf(kept.state('11:30')).get('b')).toMatchObject({ from: m('10:15'), to: m('11:00') })
  })

  it('D643: niezaczęta sesja po swoim oknie liczy się według planu; po „Zacznij” albo odwołaniu – fakty', () => {
    const ny: PlanBlock = { ...block({ id: 'ny', cat: 'sesja', at: '09:00', min: 120, fixed: true, origin: 'session', source: 'ny' }), costs: costs(60, 0, 0, 0) }
    const s = sc([ny, LATER]).checkin('06:30', FULL)
    // 60 for the whole session; D665 – 11:00–12:00 as after „Potwierdź minione wg planu” (free time after a block that ran: nothing, D696 p. 5).
    expect(s.energy('12:00').now!.head).toBe(100)
    expect(headAt(s, '12:00', '11:00')).toBe(40)
    expect(s.energy('12:00', { assumePlan: true }).now!.head).toBe(40)
    expect(supposedOf(s.state('12:00')).has('ny')).toBe(true)
    const begun = sc([ny, LATER]).checkin('06:30', FULL).start('ny', '10:00').end('ny', '10:30')
    expect(begun.energy('12:00', { assumePlan: true }).now!.head).toBe(begun.energy('12:00').now!.head)
    const cancelled = sc([ny, LATER]).checkin('06:30', FULL)
    cancelled.raw({ k: 'block.cancel', block: 'ny', at: cancelled.at('08:00'), rule: 'user' }, '08:00')
    expect(cancelled.energy('12:00', { assumePlan: true }).now!.head).toBe(100)
  })
})

describe('D645 – energia na żywo (N19) dziś liczy jak pasy', () => {
  it('przed i po liczą miniony niezaczęty blok na miejscu planu (regeneracja 06:30–07:30, stały ciężki 08:00–09:00, teraz 07:50)', () => {
    const r: PlanBlock = { ...block({ id: 'r', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(-90, 0, 0, 0) }
    const h: PlanBlock = { ...block({ id: 'h', cat: 'inne', at: '08:00', min: 60, fixed: true, origin: 'user' }), costs: costs(90, 0, 0, 0) }
    const s = sc([r, h, LATER]).checkin('06:30', { ...FULL, head: [2, 1] })
    const ctx = s.contextAt(s.at('07:50'))
    const state = computeDay(ctx)
    const day = { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) }
    // As the lanes draw it: r ran by its plan (45 → 100), h takes 90 – 10, the block at 20:00 („Analiza”, 9 – D695, D697 p. 3) – the lowest from now is 1.
    // (The forecast alone puts r after h: 0.)
    expect(trialLowest(day, {})).toMatchObject({ before: 1, after: 1, pool: 'head', assumed: false })
    // r's cost changed in its tile's window: −30 for the block – 45 → 75 by 07:30, h takes it to 0.
    expect(trialLowest(day, costTrial(day, 'r', costs(-30, 0, 0, 0))!)).toMatchObject({ before: 1, after: 0 })
  })
})

describe('D642 po przeglądzie 3 – przesunięcie i przeciąganie zaznaczenia od miejsca kafelka, linie jak podpis', () => {
  /** Teraz 10:00: s w planie 08:00–09:00 niezaczęty (kafelek na miejscu planu), t o 13:00. */
  const S: PlanBlock = { ...block({ id: 's', cat: 'inne', at: '08:00', min: 60, origin: 'user' }), costs: costs(0, 0, 0, 0) }
  const T: PlanBlock = { ...block({ id: 't', cat: 'inne', at: '13:00', min: 30, origin: 'user' }), costs: costs(0, 0, 0, 0) }
  const dayAt = (moduleOn = true) => {
    const s = sc([S, T, LATER]).checkin('06:30', FULL)
    const ctx = s.contextAt(s.at('10:00'))
    const state = computeDay(ctx)
    return { ctx, state, energy: computeEnergy(ctx, state, { moduleOn }) }
  }

  it('przeciągnięcie zaznaczenia o 30 min: s z miejsca kafelka (08:00) na 08:30, duch tam; t 13:30; bez modułu – od prognozy (10:00)', () => {
    const day = dayAt()
    const j = judgeDrag(new Map([[DATE, day]]), [{ date: DATE, id: 's' }, { date: DATE, id: 't' }], { days: 0, minutes: 30 }, DATE)
    expect(j.take.map((m) => [m.id, m.startMin])).toEqual([
      ['s', lm('08:30')],
      ['t', lm('13:30')]
    ])
    const p = dragPreview(day, ['s', 't'], 30, DATE, { axis: 'forecast' })!
    expect(p.plan!.find((b) => b.id === 's')!.startMin).toBe(lm('08:30'))
    // The ghost where the axis will draw it: still assumed – at its plan's place.
    expect(p.moved.get('s')).toEqual({ startMin: lm('08:30'), endMin: lm('09:30') })
    const off = dayAt(false)
    expect(judgeDrag(new Map([[DATE, off]]), [{ date: DATE, id: 's' }], { days: 0, minutes: 30 }, DATE).take[0]!.startMin).toBe(lm('10:30'))
  })

  it('„Przesuń o” 30 min: s zapisany na 08:30 (od miejsca kafelka)', () => {
    const day = dayAt()
    const judged = judgeGroup(day, ['s', 't'], { k: 'shift', minutes: 30 }, DATE)
    expect(judged.take).toEqual(['s', 't'])
    const done = shiftedDay(day, null, judged.take, 30, DATE)
    expect(done.plan.find((b) => b.id === 's')!.startMin).toBe(lm('08:30'))
    expect(done.plan.find((b) => b.id === 't')!.startMin).toBe(lm('13:30'))
  })

  it('linia po zmianie (D529 `groupEnergy`) dziś liczy jak podpis N19 – minione niezaczęte według planu (T2574)', () => {
    const r: PlanBlock = { ...block({ id: 'r', cat: 'inne', at: '06:30', min: 60, origin: 'user' }), costs: costs(-90, 0, 0, 0) }
    const h: PlanBlock = { ...block({ id: 'h', cat: 'inne', at: '08:00', min: 60, fixed: true, origin: 'user' }), costs: costs(90, 0, 0, 0) }
    const s = sc([r, h, LATER]).checkin('06:30', { ...FULL, head: [2, 1] })
    const ctx = s.contextAt(s.at('07:50'))
    const state = computeDay(ctx)
    const day = { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) }
    // r's cost −90 → −30 (assumed at 06:30–07:30: 45 → 75 instead of 100; h takes it to 0). Without the plan assumed both would say 0 – no line.
    const plan = ctx.plan.map((b) => (b.id === 'r' ? { ...b, costs: costs(-30, 0, 0, 0) } : b))
    const t = trialLowest(day, { plan })!
    expect(t).toMatchObject({ before: 1, after: 0 })
    expect(groupEnergy(day, { plan }, { moduleOn: true })).toEqual({ before: t.before, after: t.after })
  })

  it('D646: stały miniony niezaczęty – zakładany; zaczęty albo „odbył się” (rytuał: start `how: plan`) – fakt, nie zakładany', () => {
    const F: PlanBlock = { ...block({ id: 'f', cat: 'inne', at: '07:00', min: 60, fixed: true, origin: 'user' }), costs: costs(30, 0, 0, 0) }
    const open = sc([F, LATER]).checkin('06:30', FULL)
    expect(supposedOf(open.state('10:00')).has('f')).toBe(true)
    const ran = sc([F, LATER]).checkin('06:30', FULL).ran('f', '07:00', '08:00')
    expect(supposedOf(ran.state('10:00')).has('f')).toBe(false)
    const told = sc([F, LATER]).checkin('06:30', FULL)
    told.raw({ k: 'block.start', block: 'f', at: told.at('07:00'), bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: true, costs: costs(30, 0, 0, 0) }, confirmUntil: null, how: 'plan' }, '09:00')
    told.raw({ k: 'block.end', block: 'f', at: told.at('08:00'), done: true, rule: null }, '09:00')
    expect(supposedOf(told.state('10:00')).has('f')).toBe(false)
    // As the log has it: 07:00–08:00 at 10 an hour – the same with the option and without.
    expect(told.energy('10:00', { assumePlan: true }).now!.head).toBe(told.energy('10:00').now!.head)
  })
})

describe('D642 po przeglądzie 3 – kolumna dziś: moduł dnia z logu', () => {
  it('moduł wyłączony w logu dnia przy ustawieniu „włączony”: bez paska, kafelki z prognozy, bez „zakładany”', () => {
    const s = sc().checkin('06:30', FULL).module(false, '07:00')
    const ctx = s.contextAt(s.at('07:50'))
    const d = horizonDay(ctx, 'today', null, { assumePlan: true, moduleOn: true })
    expect(d.energy).toBeNull()
    const a = d.blocks.find((t) => t.id === 'a')!
    expect(a).toMatchObject({ startMin: lm('07:50') })
    expect(a.supposed).toBeUndefined()
    // On again: at the plan's place.
    const on = sc().checkin('06:30', FULL).module(false, '07:00').module(true, '07:10')
    expect(horizonDay(on.contextAt(on.at('07:50')), 'today', null, { assumePlan: true, moduleOn: true }).blocks.find((t) => t.id === 'a')).toMatchObject({ startMin: lm('06:30'), supposed: true })
  })
})
