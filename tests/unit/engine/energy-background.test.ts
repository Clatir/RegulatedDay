/**
 * D647: in the drawing of the energy (`assumePlan`) a flexible block planned in the background (`startsInBackground` of its category – the forecast never
 * runs one not begun) counts at its plan's place at its whole cost, beside the block in front too; before now assumed (its parts yield to the log), from
 * now on and on a day to come – the drawing's forecast. In its minutes with nothing in front no „gra, film” is added. Without the option – as before.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { assumedCheckin, columnEnergy } from '@shared/engine/energyTrack'
import { idxOf } from '@shared/engine/grid'
import { POOLS, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { lowestEnergy, reserveWarned } from '@shared/engine/energyOrder'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number, emotions: number, senses: number, body: number) => ({ head, emotions, senses, body })
/** The categories as the user has them: routines, regeneration and meals start in the background. */
const BACKGROUND = { categories: { rutyny: { startsInBackground: true }, regeneracja: { startsInBackground: true }, posilek: { startsInBackground: true } } }
const sc = (plan: PlanBlock[], date = DATE) => new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0, ...BACKGROUND } })
const own = (id: string, cat: string, at: string, min: number, c: ReturnType<typeof costs>): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), costs: c })
/** A work block late in the day: the morning is not a day without work (where time without a block is regeneration). */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })

/** The day at `now` without a check-in (the assumed one at 04:00, as the lanes before it – T2430), its energy with the option or without. */
function assumedAt(s: Scenario, now: string, assumePlan: boolean) {
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  const e = computeEnergy({ ...ctx, events: [...ctx.events, assumedCheckin(ctx, state.grid)] }, state, { moduleOn: true, assumePlan })
  return { state, e, at: (hhmm: string) => idxOf(state.grid, s.at(hhmm)) }
}

describe('D647 – bloki w tle w rysunku energii', () => {
  it('rutyna w tle 06:35–07:30 (5·0·5·5), bez check-inu, teraz 07:35: głowa na jej końcu 100 − 5 = 95 (koszt całości, D695); bez opcji – 100', () => {
    const s = sc([own('r', 'rutyny', '06:35', 55, costs(5, 0, 5, 5)), LATER])
    const { state, e, at } = assumedAt(s, '07:35', true)
    expect(state.blocks.find((b) => b.id === 'r')!.bg).toBe(true)
    expect(e.series.head[at('07:30')]).toBe(95)
    expect(e.series.senses[at('07:30')]).toBe(95)
    expect(e.series.emotions[at('07:35')]).toBe(100)
    // D665: the 5 min after it as after „Potwierdź minione wg planu” – free time after a block that ran costs nothing (D696 p. 5).
    expect(e.series.head[at('07:35')]).toBe(95)
    // Assumed before now: dashed – its run is the drawing's assumption.
    expect(e.supposed).toEqual([{ from: at('06:35'), to: at('07:30') }])
    expect(e.runs!.filter((r) => r.id === 'r')).toEqual([{ id: 'r', from: at('06:35'), to: at('07:30'), bg: true, forecast: false, supposed: true, plan: { from: at('06:35'), to: at('07:30') } }])
    const plain = assumedAt(s, '07:35', false).e
    expect(plain.series.head[at('07:35')]).toBe(100)
    expect(plain.runs!.some((r) => r.id === 'r')).toBe(false)
  })

  it('dzień ze zrzutu (14:30): regeneracje w tle podnoszą pule, bodźce nie spadają do 0 – jak te same bloki przebiegnięte po kolei z przodu', () => {
    // Top down as the tiles of the report; regeneration, routines and meals in the background, the others in front (life – no switches).
    const plan: PlanBlock[] = [
      own('b1', 'rutyny', '06:35', 55, costs(5, 0, 5, 5)),
      own('b2', 'sprawy', '07:30', 45, costs(5, -10, 5, -10)),
      own('b3', 'regeneracja', '08:15', 30, costs(-5, -5, -5, 0)),
      own('b4', 'sprawy', '08:45', 60, costs(10, -10, 10, -10)),
      own('b5', 'regeneracja', '09:45', 30, costs(-10, -10, -10, -10)),
      own('b6', 'sprawy', '10:15', 60, costs(10, -10, 10, -10)),
      own('b7', 'regeneracja', '11:15', 45, costs(-30, -30, -30, -20)),
      own('b8', 'rutyny', '12:00', 30, costs(5, 0, 5, 5)),
      own('b9', 'sprawy', '12:30', 60, costs(10, 25, 0, -10)),
      own('b10', 'posilek', '13:30', 45, costs(-5, 5, -5, 0)),
      own('b11', 'sprawy', '14:15', 60, costs(10, 5, 20, -10))
    ]
    const s = sc(plan).checkin('06:30', FULL)
    const ctx = s.contextAt(s.at('14:30'))
    const state = computeDay(ctx)
    const drawn = computeEnergy(ctx, state, { moduleOn: true, assumePlan: true })
    // The truth of the costs: the same blocks begun in front one after another by the plan (whole costs), the last one running now.
    const ran = sc(plan.map((b) => ({ ...b, background: false }))).checkin('06:30', FULL)
    for (const b of plan.slice(0, -1)) ran.ran(b.id, `${String(Math.floor(b.startMin! / 60)).padStart(2, '0')}:${String(b.startMin! % 60).padStart(2, '0')}`, `${String(Math.floor((b.startMin! + b.durationMin) / 60)).padStart(2, '0')}:${String((b.startMin! + b.durationMin) % 60).padStart(2, '0')}`)
    ran.start('b11', '14:15')
    const truth = ran.energy('14:30')
    expect(drawn.now).toEqual(truth.now)
    expect(drawn.now!.senses).toBeGreaterThan(0)
    // Without the option the blocks of the plan before now count nowhere (D641 is the drawing's only): the day's own energy as before.
    const plain = computeEnergy(ctx, state, { moduleOn: true })
    for (const p of POOLS) expect(plain.now![p]).toBe(100)
  })

  it('blok w tle obok bloku z przodu: oba w pełnym koszcie, sumują się (inne 5 + regeneracja −2 → −3 za tę godzinę)', () => {
    const s = sc([own('a', 'inne', '06:30', 60, costs(5, 0, 0, 0)), own('g', 'regeneracja', '06:30', 60, costs(-2, 0, 0, 0)), LATER]).checkin('06:30', FULL)
    const { day, energy } = s.energyWithDay('07:50', { assumePlan: true })
    expect(energy.series.head[idxOf(day.grid, s.at('07:30'))]).toBe(97)
    expect(s.energy('07:50').series.head[idxOf(day.grid, s.at('07:30'))]).toBe(100)
  })

  it('przed „teraz” blok w tle sumuje się z blokiem z logu z przodu (mógł biec obok), ustępuje tylko prośbie i „Odcinam się”', () => {
    const plan = [own('g', 'regeneracja', '06:30', 60, costs(-10, 0, 0, 0)), own('x', 'inne', '12:00', 30, costs(0, 0, 0, 0)), LATER]
    const s = sc(plan).checkin('06:30', { ...FULL, head: [1, 1] }).ran('x', '06:30', '07:00')
    const { day, energy } = s.energyWithDay('07:50', { assumePlan: true })
    // 65 and +10 for its whole hour – beside x too.
    expect(energy.series.head[idxOf(day.grid, s.at('07:30'))]).toBe(75)
    expect(energy.runs!.filter((r) => r.id === 'g').map((r) => [r.from, r.to])).toEqual([[idxOf(day.grid, s.at('06:30')), idxOf(day.grid, s.at('07:30'))]])
    // „Odcinam się” 06:30–07:00 breaks it: only 07:00–07:30 („cisza” of the break on its own).
    const d = sc(plan).checkin('06:30', { ...FULL, head: [1, 1] }).disconnect('06:30', '07:00')
    const dd = d.energyWithDay('07:50', { assumePlan: true })
    expect(dd.energy.runs!.filter((r) => r.id === 'g').map((r) => [r.from, r.to])).toEqual([[idxOf(dd.day.grid, d.at('07:00')), idxOf(dd.day.grid, d.at('07:30'))]])
  })

  it('blok w tle przez „teraz”: blok z logu z przodu nie zabiera mu minut (regeneracja 07:00–08:00, x z przodu 07:00–07:40, teraz 07:40) – 08:00: 65', () => {
    const plan = [own('g', 'regeneracja', '07:00', 60, costs(-10, 0, 0, 0)), own('x', 'inne', '12:00', 40, costs(10, 0, 0, 0)), LATER]
    const s = sc(plan).checkin('06:30', { ...FULL, head: [1, 1] }).ran('x', '07:00', '07:40')
    const { day, energy } = s.energyWithDay('07:40', { assumePlan: true })
    const i = (hhmm: string) => idxOf(day.grid, s.at(hhmm))
    // 07:00–07:40: x its whole 10, g 40 of its 60 min (−10 whole): 61,67; 07:40–08:00: g alone, the rest of its +10 – 65.
    expect(energy.series.head[i('07:40')]).toBeCloseTo(65 - 10 + 10 * (40 / 60), 2)
    expect(energy.series.head[i('08:00')]).toBe(65)
  })

  it('blok w tle, któremu prośba zabrała wszystkie minuty przed „teraz”, liczy się od „teraz” – prognoza rysunku, bez przerywania', () => {
    const plan = [own('g', 'regeneracja', '07:00', 60, costs(-10, 0, 0, 0)), LATER]
    const s = sc(plan).checkin('06:30', { ...FULL, head: [1, 1] }).request('r', '07:00', '07:40')
    const { day, energy } = s.energyWithDay('07:40', { assumePlan: true })
    const i = (hhmm: string) => idxOf(day.grid, s.at(hhmm))
    expect(energy.runs!.filter((r) => r.id === 'g')).toEqual([{ id: 'g', from: i('07:40'), to: i('08:00'), bg: true, forecast: true }])
    expect(energy.supposed).toBeUndefined()
    // The request without a block costs nothing (D697 p. 1), then g +10.
    expect(energy.series.head[i('08:00')]).toBe(75)
  })

  it('blok z przodu biegnący teraz nie kasuje bloku w tle po „teraz” – pełny koszt sumuje się (a 09:00–11:00 zaczęty, g w tle 10:00–11:00)', () => {
    const plan = [own('a', 'inne', '09:00', 120, costs(30, 0, 0, 0)), own('g', 'regeneracja', '10:00', 60, costs(-10, 0, 0, 0)), LATER]
    const running = sc(plan).checkin('06:30', FULL).start('a', '09:00')
    const { day, energy } = running.energyWithDay('09:30', { assumePlan: true })
    const at11 = idxOf(day.grid, running.at('11:00'))
    // a −30 over its two hours, g +10 beside it in the second: 80 – as with a not begun (assumed at its plan's place).
    expect(energy.series.head[at11]).toBe(80)
    const open = sc(plan).checkin('06:30', FULL)
    expect(open.energyWithDay('09:30', { assumePlan: true }).energy.series.head[at11]).toBe(80)
  })

  it('blok w tle po „teraz” dziś i w dniu przyszłym liczy się w krzywej rysunku (prognoza rysunku, bez przerywania)', () => {
    const plan = [own('a', 'inne', '09:00', 60, costs(30, 0, 0, 0)), own('g', 'regeneracja', '10:00', 60, costs(-30, 0, 0, 0)), LATER]
    // Today at 08:00: g is ahead – counted, not assumed.
    const today = sc(plan).checkin('06:30', FULL)
    const { day, energy } = today.energyWithDay('08:00', { assumePlan: true })
    const i = (hhmm: string) => idxOf(day.grid, today.at(hhmm))
    expect(energy.series.head[i('10:00')]).toBe(70)
    expect(energy.series.head[i('11:00')]).toBe(100)
    expect(energy.runs!.find((r) => r.id === 'g')).toMatchObject({ bg: true, forecast: true })
    expect(energy.runs!.find((r) => r.id === 'g')!.supposed).toBeUndefined()
    expect(energy.supposed).toBeUndefined()
    // D652: the energy of the day counts it too, without the option (its forecast, the warnings, „Ułóż”).
    expect(today.energy('08:00').series.head[i('11:00')]).toBe(100)
    // A day to come (its column from the assumed check-in): the same.
    const NEXT = '2026-11-26'
    const next = sc(plan, NEXT)
    const ctx = next.contextAt(today.at('20:00'))
    const state = computeDay(ctx)
    const track = columnEnergy(ctx, state, 'future', true, true)!
    expect(track.samples.find((x) => x.at === lm('11:00'))!.head).toBe(100)
    expect(track.samples.find((x) => x.at === lm('10:00'))!.head).toBe(70)
    expect(track.supposed).toBeUndefined()
    // The dot of the month (no strip): the forecast of the energy – with it too (D652).
    expect(columnEnergy(ctx, state, 'future', true)!.samples.find((x) => x.at === lm('11:00'))!.head).toBe(100)
  })
})

describe('D650–D652 – jedna zasada dla bloków w tle', () => {
  it('D652: prognoza energii dnia i ostrzeżenie o rezerwie widzą regenerację w tle (bez opcji rysunku) – „Ułóż” i „Najtańsza zamiana” liczą to samo', () => {
    const heavy = own('h', 'inne', '09:00', 120, costs(60, 0, 0, 0))
    const lone = sc([heavy, LATER]).checkin('06:30', { ...FULL, head: [1, 1] })
    // 65 − 60: the forecast at 5 – the warning of the reserve.
    expect(lone.energy('08:00').warnings).toEqual(['prognoza energii na poziomie rezerwy'])
    expect(reserveWarned(lone.energy('08:00'))).toBe(true)
    const helped = sc([heavy, own('g', 'regeneracja', '09:00', 120, costs(-60, 0, 0, 0)), LATER]).checkin('06:30', { ...FULL, head: [1, 1] })
    const e = helped.energy('08:00')
    expect(e.warnings).toEqual([])
    expect(reserveWarned(e)).toBe(false)
    // The lowest: after the block at 20:00 („Analiza”, 9 for the whole block – D695, the starting cost D697 p. 3).
    expect(lowestEnergy(e)).toBe(56 * 2000)
  })

  it('D650: start bloku w tle według planu nie zmienia krzywej – zakładany i zaczęty liczą się tak samo (pełny koszt)', () => {
    const r = own('r', 'rutyny', '06:35', 55, costs(5, 0, 5, 5))
    const assumed = sc([r, LATER]).checkin('06:30', FULL)
    const begun = sc([r, LATER]).checkin('06:30', FULL).ran('r', '06:35', '07:30', { bg: true })
    const a = assumed.energyWithDay('07:35', { assumePlan: true })
    const b = begun.energyWithDay('07:35', { assumePlan: true })
    const at = idxOf(a.day.grid, assumed.at('07:30'))
    for (const p of POOLS) expect(a.energy.series[p][at]).toBe(b.energy.series[p][at])
    expect(b.energy.series.head[at]).toBe(100 - 5)
  })
})
