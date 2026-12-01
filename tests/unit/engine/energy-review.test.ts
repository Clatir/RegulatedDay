/**
 * Paczka energii 1.40.0 – poprawki po przeglądzie r1 (K1 + E1–E3): każda z przypadkiem, który na kodzie sprzed nich nie przechodził.
 */
import { describe, expect, it } from 'vitest'
import { bufferMinutes } from '@shared/engine/bufferLength'
import { costEvidence } from '@shared/engine/calibration'
import { caseSummaryItems } from '@shared/engine/casesGroup'
import { activityOf } from '@shared/engine/activity'
import { computeDay } from '@shared/engine/day'
import { plannedBuffers, psychicCost } from '@shared/engine/decompress'
import { computeEnergy, energyNow, shownOf } from '@shared/engine/energy'
import { energyTrack } from '@shared/engine/energyTrack'
import { reserveMessageId, sightingOf } from '@shared/engine/game'
import { idxOf } from '@shared/engine/grid'
import { descentPlace, regenHere } from '@shared/engine/regenHere'
import { plannedEndOf, timerNow } from '@shared/engine/timer'
import { reserveCauses, type CauseBlock } from '@shared/engine/reserveCause'
import { engineView, reserveDescents } from '@shared/engineView'
import { poolPoints } from '@shared/groupSummary'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { wholeRulesDay, writtenWhole } from '@shared/model/events'
import { variantTriggers } from '@shared/engine/variants'
import { begunCosts } from '@shared/engine/costChange'
import type { Costs, Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { dayEnd } from '@shared/time/day'
import { block, Scenario, type ScenarioOptions } from './dsl'

const DATE = '2026-12-02'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const senses = (k: number): Costs => c(0, 0, k, 0)
const own = (b: PlanBlock, costs: Costs): PlanBlock => ({ ...b, costs })
/** A work block late in the day: the morning is no day without work. */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[], o: Partial<ScenarioOptions> = {}) => new Scenario({ date: DATE, plan: [...plan, LATER], wake: '06:30', settings: { transitionBufferMin: 0 }, ...o })

/** The four pools at the start of the minute `time` of the day seen the next day (the day gone by – its facts). */
function pastPoolsAt(s: Scenario, time: string): number[] {
  const ctx = s.contextAt(s.at('05:00+1') + 24 * 3600_000)
  const day = computeDay(ctx)
  const e = computeEnergy(ctx, day, { moduleOn: true })
  const k = idxOf(day.grid, s.at(time))
  return [e.series.head[k]!, e.series.emotions[k]!, e.series.senses[k]!, e.series.body[k]!].map((v) => Math.round(v * 100) / 100)
}

describe('1 – linia i powiadomienie rezerwy paska: zejścia (minuty, id) z energii dnia, kolor z energii dziś (D688)', () => {
  it('stały blok niezaczęty przed „teraz” (zakładany) przyspiesza zejście na pasach – id linii to zejście prowadzącego i gry', () => {
    const F = own(block({ id: 'f', cat: 'inne', at: '06:30', min: 30, fixed: true, origin: 'user' }), senses(50))
    const P = own(block({ id: 'p', cat: 'inne', at: '07:00', min: 60, origin: 'user' }), senses(90))
    const s = sc([F, P]).checkin('06:30', FULL).ran('p', '07:00', '08:00')
    const t = s.at('08:10')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    const facts = computeEnergy(ctx, state, { moduleOn: true })
    const drawn = energyNow(ctx, state, facts)
    const fact = facts.descents.find((d) => d.pool === 'senses')!
    expect(drawn.descents.find((d) => d.pool === 'senses')!.at).toBeLessThan(fact.at)
    const view = engineView({ ctx, state, energy: facts, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Inne', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }, modePrefs: { sessionMode: true, classMode: true }, pending: null })
    expect(view.lines.filter((l) => l.id.startsWith('reserve:')).map((l) => l.id)).toEqual([reserveMessageId(DATE, 'senses', fact.at)])
  })
})

describe('2, 3, 5, 6 – koszt całości w dniu aktualizacji i na krawędziach (D695–D697)', () => {
  it('2: dzień aktualizacji – blok niezaczęty liczy koszt całości z nowej tabeli, nie liczbę „na godzinę” z migawki 1.39', () => {
    const s = sc([block({ id: 'a', cat: 'analiza', at: '11:30', min: 60 }), block({ id: 'n', cat: 'nauka', at: '13:00', min: 30 })], { v: 25 }).checkin('11:30', MID).start('a', '11:30')
    s.opts.v = 26
    s.raw({ k: 'water.drink', at: s.at('12:00') }, '12:00').end('a', '12:30').ran('n', '13:00', '13:30')
    // n – nauka: 3 · 0 · 1 · 0 an hour in 1.39's snapshot, its whole now 9 · 0 · 3 · 0 (D697 p. 3).
    expect(pastPoolsAt(s, '13:30')).toEqual([47, 62, 59, 65])
  })

  it('3: blok zaczęty przez 1.39 i „Koszt bloku” po aktualizacji – nowa liczba to koszt całego bloku: reszta na minuty planu, mniej niż zużyte – różnica od razu', () => {
    const change = (head: number) => {
      const s = sc([block({ id: 'a', cat: 'analiza', at: '11:30', min: 60 })], { v: 25 }).checkin('11:30', MID).start('a', '11:30')
      s.opts.v = 26
      s.write([{ k: 'block.cost', block: 'a', at: s.at('12:00'), costs: c(head, 0, 0, 0) }], s.at('12:00'))
      return s.end('a', '12:30')
    }
    // 11:30–12:00 an hour (3 an hour × 3 – 4,5 in 30 min), then the whole 12: 7,5 over the 30 min left of its plan.
    const more = change(12)
    expect(pastPoolsAt(more, '12:00')[0]).toBe(60.5)
    expect(pastPoolsAt(more, '12:30')[0]).toBe(53)
    // The whole 3 below the 4,5 spent: 1,5 back at once, nothing more.
    const less = change(3)
    expect(pastPoolsAt(less, '12:00')[0]).toBe(62)
    expect(pastPoolsAt(less, '12:30')[0]).toBe(62)
  })

  it('5: stały blok zaczęty po swoim oknie – koszt równo przez planowaną długość od startu, nie cały w pierwszej minucie', () => {
    const F = { ...block({ id: 'f', cat: 'analiza', at: '09:00', min: 60, fixed: true, origin: 'user' }), costs: c(12, 0, 0, 0) }
    const s = sc([F]).checkin('08:00', MID).start('f', '10:30').end('f', '11:30')
    expect(pastPoolsAt(s, '10:31')[0]).toBe(64.8)
    expect(pastPoolsAt(s, '11:00')[0]).toBe(59)
    expect(pastPoolsAt(s, '11:30')[0]).toBe(53)
  })

  it('6: blok zaczęty, zapauzowany i niezakończony w dniu minionym – reszta schodzi na końcu jego ostatniego przebiegu (krzywa się nie zmienia po fakcie)', () => {
    const A = { ...block({ id: 'a', cat: 'analiza', at: '09:00', min: 60, origin: 'user' }), costs: c(12, 0, 0, 0) }
    const s = sc([A]).checkin('08:00', MID).start('a', '09:00').pause('a', '09:30')
    expect(pastPoolsAt(s, '09:30')[0]).toBe(53)
    expect(pastPoolsAt(s, '23:00')[0]).toBe(53)
  })
})

describe('7 – najniższa energia od teraz do końca osi, jak ostrzeżenie (D690)', () => {
  it('zejście po porze snu: „Wstaw regenerację tutaj” liczy najniższą do końca osi – propozycja przed blokiem', () => {
    const N = own(block({ id: 'n', cat: 'inne', at: '23:30', min: 60, fixed: true, origin: 'user' }), senses(90))
    const s = sc([N]).checkin('06:30', FULL)
    const ctx = s.contextAt(s.at('08:00'))
    const state = computeDay(ctx)
    const facts = computeEnergy(ctx, state, { moduleOn: true })
    expect(state.bedtime.forecast).toBeLessThan(idxOf(state.grid, s.at('23:30')))
    // 100 − 3 („later” 20:00, analiza) − 90 („n” after the bedtime) = 7.
    expect(shownOf(facts.forecast!.min.senses * 2000)).toBe(7)
    const r = regenHere(ctx, state, facts)
    expect(r).toMatchObject({ pool: 'senses', beforeId: 'n', before: 7 })
    expect(r!.after).toBeGreaterThan(7)
  })
})

describe('8 – kalibracja: blok to jedna całość (D695)', () => {
  it('blok 60 min, który biegł 80 min (bez „Przedłuż”), to jeden blok dowodu, nie 1,33; zakończony po 30 min – jeden; stały późno w oknie – udział z reszty okna; zaczęty przed check-inem – udział po nim', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    s.checkin('08:00', MID).ran('a', '09:00', '10:20').signal('glasses', '10:30')
    const at = dayEnd(DATE)
    const e = costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!
    expect(e.minutes.analiza).toBe(80)
    expect(e.blocks.analiza).toBe(1)
    // Ended after 30 min: the energy spends the whole by its end – one block (przegląd r3).
    const short = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    short.checkin('08:00', MID).ran('a', '09:00', '09:30').signal('glasses', '10:30')
    expect(costEvidence({ ...short.contextAt(at), now: at, asWritten: true }, short.stateAt(at, { asWritten: true }), true)!.blocks.analiza).toBe(1)
    // A fixed block begun late in its window (09:00–10:00 from 09:30) spreads over the rest of the window (`fixedEndOf`): 20 of its 30 min so far.
    const late = new Scenario({ date: DATE, plan: [block({ id: 'f', cat: 'analiza', at: '09:00', min: 60, fixed: true })], settings: { transitionBufferMin: 0 } })
    late.checkin('08:00', MID).start('f', '09:30').signal('glasses', '09:50')
    const lateAt = late.at('09:50')
    expect(costEvidence({ ...late.contextAt(lateAt), now: lateAt, asWritten: true }, late.stateAt(lateAt, { asWritten: true }), true)!.blocks.analiza).toBe(20 / 30)
    const early = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '08:30', min: 60 })], settings: { transitionBufferMin: 0 } })
    early.checkin('09:00', MID).ran('a', '08:30', '09:30').signal('glasses', '10:30')
    expect(costEvidence({ ...early.contextAt(at), now: at, asWritten: true }, early.stateAt(at, { asWritten: true }), true)!.blocks.analiza).toBe(0.5)
  })
})

describe('9 – pula na rezerwie „teraz”: obwódka na bloku najdroższym w tej minucie (D690, D691)', () => {
  it('stały blok trwa, bodźce zeszły do rezerwy przed chwilą – ostrzeżenie i obwódka na nim', () => {
    const A = own(block({ id: 'a', cat: 'inne', at: '07:00', min: 90, fixed: true, origin: 'user' }), senses(100))
    const s = sc([A]).checkin('06:30', FULL).start('a', '07:00')
    const ctx = s.contextAt(s.at('08:20'))
    const state = computeDay(ctx)
    const e = energyNow(ctx, state, computeEnergy(ctx, state, { moduleOn: true }))
    expect(e.forecast!.reserveAt.senses).toBe(state.now)
    expect(e.drops).toEqual([{ pool: 'senses', at: state.now, id: 'a' }])
    const tiles: CauseBlock[] = [{ id: 'a', startMin: 7 * 60, endMin: 8 * 60 + 30 }]
    expect([...reserveCauses(energyTrack(DATE, state.grid, e), tiles).keys()]).toEqual(['a'])
  })
})

describe('10 – energia dziś: jawna flaga `assumedPlan`', () => {
  it('energia policzona z `assumePlan` jest już energią dziś – `energyNow` jej nie liczy drugi raz', () => {
    const s = sc([own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(30))]).checkin('06:30', FULL)
    const ctx = s.contextAt(s.at('08:00'))
    const state = computeDay(ctx)
    const drawn = computeEnergy(ctx, state, { moduleOn: true, assumePlan: true })
    expect(drawn.assumedPlan).toBe(true)
    expect(computeEnergy(ctx, state, { moduleOn: true }).assumedPlan).toBeUndefined()
    expect(energyNow(ctx, state, drawn)).toBe(drawn)
  })
})

describe('4 – „Zaznaczone” w „Sprawach”: każda prośba to blok próśb (jak planowanie grupy, przegląd r2)', () => {
  it('trzy prośby i zadanie – energia: trzy koszty prośby i koszt zadania', () => {
    const rules = DEFAULT_SETTINGS.categories
    const req = { kind: 'request' as const, estimateMin: 10, categoryId: null }
    const task = { kind: 'task' as const, estimateMin: 30, categoryId: 'analiza' }
    const items = caseSummaryItems([req, req, req, task], rules)
    expect(items).toHaveLength(4)
    expect(items.reduce((sum, i) => sum + i.minutes, 0)).toBe(60)
    const r = rules.prosby!.costs
    const a = rules.analiza!.costs
    expect(poolPoints(items)).toEqual({ head: 3 * r.head + a.head, emotions: 3 * r.emotions + a.emotions, senses: 3 * r.senses + a.senses, body: 3 * r.body + a.body })
  })
})

describe('przegląd r2', () => {
  it('B: stały blok zaczęty dziś po swoim oknie – prognoza i timer kończą go po planowanej długości od startu, energia równo przez nią', () => {
    const F = { ...block({ id: 'f', cat: 'analiza', at: '09:00', min: 60, fixed: true, origin: 'user' }), costs: c(12, 0, 0, 0) }
    const s = sc([F]).checkin('08:00', MID).start('f', '10:30')
    const ctx = s.contextAt(s.at('10:45'))
    const state = computeDay(ctx)
    const end = idxOf(state.grid, s.at('11:30'))
    expect(state.forecast.find((p) => p.block.id === 'f')!.to).toBe(end)
    expect(plannedEndOf(state, state.blocks.find((b) => b.id === 'f')!, state.facts.blocks.get('f')!)).toBe(end)
    const e = computeEnergy(ctx, state, { moduleOn: true })
    expect(e.series.head[idxOf(state.grid, s.at('11:00'))]).toBe(59)
    expect(e.series.head[end]).toBe(53)
  })

  it('E: kolor rezerwy z zakładanego bloku, fakty bez zejścia – linia z pierwszego zejścia rysunku, z jego id', () => {
    const F = own(block({ id: 'f', cat: 'inne', at: '06:30', min: 30, fixed: true, origin: 'user' }), senses(90))
    const s = sc([F]).checkin('06:30', FULL)
    const t = s.at('07:30')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    const facts = computeEnergy(ctx, state, { moduleOn: true })
    const drawn = energyNow(ctx, state, facts)
    expect(facts.descents).toEqual([])
    expect(drawn.atReserve.senses).toBe(true)
    const first = drawn.descents.find((d) => d.pool === 'senses' && d.message)!
    expect(reserveDescents(state, ctx.events, facts, drawn)).toEqual([{ ...first, lineAt: first.at }])
    const view = engineView({ ctx, state, energy: facts, drawn, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Inne', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }, modePrefs: { sessionMode: true, classMode: true }, pending: null })
    expect(view.tone).toBe('rezerwa')
    expect(view.lines.filter((l) => l.id.startsWith('reserve:')).map((l) => l.id)).toEqual([reserveMessageId(DATE, 'senses', first.at)])
  })

  it('F: pula na rezerwie „teraz” wraca nad nią i schodzi znów – oba zejścia: obwódka teraz i na późniejszym bloku, N3 przed późniejszym', () => {
    const A = own(block({ id: 'a', cat: 'inne', at: '07:00', min: 90, fixed: true, origin: 'user' }), senses(100))
    const R = own(block({ id: 'r', cat: 'regeneracja', at: '08:30', min: 60, fixed: true, origin: 'user' }), senses(-60))
    const H = own(block({ id: 'h', cat: 'inne', at: '10:00', min: 60, fixed: true, origin: 'user' }), senses(60))
    const s = sc([A, R, H]).checkin('06:30', FULL).start('a', '07:00')
    const ctx = s.contextAt(s.at('08:20'))
    const state = computeDay(ctx)
    const e = energyNow(ctx, state, computeEnergy(ctx, state, { moduleOn: true }))
    expect(e.drops!.map((d) => [d.pool, d.at === state.now, d.id])).toEqual([
      ['senses', true, 'a'],
      ['senses', false, 'h']
    ])
    const tiles: CauseBlock[] = [
      { id: 'a', startMin: 7 * 60, endMin: 8 * 60 + 30 },
      { id: 'r', startMin: 8 * 60 + 30, endMin: 9 * 60 + 30 },
      { id: 'h', startMin: 10 * 60, endMin: 11 * 60 }
    ]
    expect([...reserveCauses(energyTrack(DATE, state.grid, e), tiles).keys()].sort()).toEqual(['a', 'h'])
    expect(descentPlace(state, e)?.placed.block.id).toBe('h')
  })

  it('G: bufor dekompresji w dniu aktualizacji (migawka 1.39) – długość z kosztu całości, jak energia', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 }, v: 25 })
    // D708 p. 5: the buffer is proposed („Bufor po … · Wstaw”), never laid by itself – its length is the proposal's (`plannedBuffers`).
    const plan = plannedBuffers({ date: DATE, snapshot: s.snapshot, plan: s.opts.plan, nextWakeMin: 6 * 60, events: [], changes: [{ id: 'c1', from: DATE, at: null, made: 1, patch: { decompress: { on: true } } }], gone: new Set() })
    const buffer = plan.find((b) => b.decompress != null)!
    // analiza: 3 · 1 · 1 · 0 an hour in the snapshot of 1.39 – its whole now 9 · 3 · 3 · 0 (D697 p. 3).
    expect(buffer.durationMin).toBe(bufferMinutes(psychicCost(DEFAULT_SETTINGS.categories.analiza!.costs)))
    expect(buffer.durationMin).not.toBe(bufferMinutes(psychicCost(s.snapshot.settings.categories.analiza!.costs)))
  })
})

describe('przegląd r3', () => {
  it('E: dzień aktualizacji – z przodu naraz blok 1.39 (kafelek 2 głowy) i nowy stały (4): przodem droższy z liczb kafelków – stały; elastyczny 1.39 pauzuje', () => {
    const A = { ...block({ id: 'a', cat: 'inne', at: '11:00', min: 90, origin: 'user' }), costs: c(2, 0, 0, 0) }
    const F = { ...block({ id: 'f', cat: 'inne', at: '12:00', min: 30, fixed: true, origin: 'user' }), costs: c(4, 0, 0, 0) }
    const s = new Scenario({ date: DATE, plan: [A, F], wake: '06:30', settings: { transitionBufferMin: 0 }, v: 25 }).checkin('10:00', MID).start('a', '11:00')
    s.opts.v = 26
    s.raw({ k: 'water.drink', at: s.at('11:30') }, '11:30')
    const ctx = s.contextAt(s.at('11:40'))
    const state = computeDay(ctx)
    const e = computeEnergy(ctx, state, { moduleOn: true })
    const head = (t: string) => e.series.head[idxOf(state.grid, s.at(t))]!
    // 12:00–12:15: only „f” spends (4 over 30 min – 2), „a” (2 as its tile says, never × 3 × its hours) waits under it.
    expect(head('12:00') - head('12:15')).toBeCloseTo(2, 1)
  })

  it('E: dwa zejścia tej samej puli z tym samym blokiem („teraz” i później) – jedna przyczyna', () => {
    const samples = []
    for (let m = 9 * 60; m <= 12 * 60; m += 10) samples.push({ at: m, head: 90, emotions: 90, senses: m < 10 * 60 ? 10 : m < 11 * 60 ? 40 : 10, body: 90 })
    const track = { samples, reserve: 15, runs: [{ id: 'a', startMin: 9 * 60, endMin: 12 * 60, background: false, forecast: false }], drops: [{ pool: 'senses' as const, at: 9 * 60 + 30, id: 'a' }, { pool: 'senses' as const, at: 11 * 60, id: 'a' }] }
    const causes = reserveCauses(track, [{ id: 'a', startMin: 9 * 60, endMin: 12 * 60 }])
    expect(causes.get('a')!.drops.map((d) => d.pool)).toEqual(['senses'])
  })
})

describe('D695 – dzień miniony po staremu: zdarzenie 1.40 dopisane po jego końcu nie przełącza go na koszt całości', () => {
  /** A day 1.39 wrote all day: „a” (analiza, 3 · 1 · 1 · 0 an hour) ran 09:00–09:30; „b” planned 11:00–11:30, never begun that day. */
  const day = () =>
    new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 30 }), block({ id: 'b', cat: 'analiza', at: '11:00', min: 30 })], wake: '06:30', settings: { transitionBufferMin: 0 }, v: 25 })
      .checkin('08:00', MID)
      .ran('a', '09:00', '09:30')
  /** The day as counted the day after it (its history). */
  const series = (s: Scenario) => {
    const ctx = s.contextAt(s.at('03:59') + 6 * 3_600_000)
    const state = computeDay(ctx)
    return { state, e: computeEnergy(ctx, state, { moduleOn: true }) }
  }
  /** The morning after: 1.40 writes to the day gone by (its ritual) – instant `t` past the day's end. */
  const morning = (s: Scenario) => s.at('03:59') + 5 * 3_600_000

  it('odpowiedź rytuału zapisana rano następnego dnia (reguły 26) – krzywa dnia bez zmian', () => {
    const before = series(day()).e
    const s = day()
    s.opts.v = 26
    s.write([{ k: 'question.answer', question: `ritual:${DATE}`, answer: 'done', at: morning(s) }], morning(s))
    const after = series(s).e
    expect(Array.from(after.series.head)).toEqual(Array.from(before.series.head))
    expect(after.descents).toEqual(before.descents)
    // „a” as that day counted it: an hour – 3 an hour is 4,5 points over its 30 min (never the whole 9 of the new table).
    const { state } = series(s)
    expect(after.series.head[idxOf(state.grid, s.at('09:00'))]! - after.series.head[idxOf(state.grid, s.at('09:30'))]!).toBe(4.5)
  })

  it('„odbył się” bloku potwierdzony rano następnego dnia (reguły 26) – blok i dzień po staremu (na godzinę), kafelek tak samo', () => {
    const s = day()
    s.opts.v = 26
    s.write([{ k: 'block.start', block: 'b', at: s.at('11:00'), bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 30, tag: null, fixed: false }, confirmUntil: null, how: 'plan' }, { k: 'block.end', block: 'b', at: s.at('11:30'), done: true, rule: null }], morning(s))
    const { state, e } = series(s)
    const head = (t: string) => e.series.head[idxOf(state.grid, s.at(t))]!
    expect(head('09:00') - head('09:30')).toBe(4.5)
    // „b” – 3 an hour for its 30 min: 4,5, as the day's rules count it (never the whole 9 of the new table).
    expect(head('11:00') - head('11:30')).toBe(4.5)
    // Its tile says the same rules – the number an hour of the day's snapshot (never the whole of the new table).
    const ctx = s.contextAt(s.at('03:59') + 6 * 3_600_000)
    expect(begunCosts(ctx, state, state.blocks.find((b) => b.id === 'b')!).costs).toEqual({ head: 3, emotions: 1, senses: 1, body: 0 })
  })
})

describe('przegląd r4', () => {
  it('1: widzenie linii puli (z rysunku) przed zejściem z faktów – okno reakcji od zejścia, nie od widzenia', () => {
    const s = sc([]).checkin('06:30', FULL).seen(reserveMessageId(DATE, 'senses', 60), '07:00')
    const state = s.stateAt(s.at('09:00'))
    const at = idxOf(state.grid, s.at('08:00'))
    const d = { pool: 'senses' as const, at, recorded: true, silent: false, message: true }
    expect(sightingOf(state, s.events)(d).seenAt).toBe(at)
    // Its own line seen – that sighting.
    const own = sc([]).checkin('06:30', FULL).seen(reserveMessageId(DATE, 'senses', at), '08:10')
    const st = own.stateAt(own.at('09:00'))
    expect(sightingOf(st, own.events)(d).seenAt).toBe(idxOf(st.grid, own.at('08:10')))
  })

  it('4: linia przemapowana na wcześniejszą minutę puli – zejście zachowuje własną minutę (wiek powiadomienia), linia – minutę widzianej', () => {
    const s = sc([own(block({ id: 'a', cat: 'inne', at: '07:00', min: 60, fixed: true, origin: 'user' }), senses(95))]).checkin('06:30', FULL).start('a', '07:00')
    s.seen(reserveMessageId(DATE, 'senses', 10), '07:05')
    const ctx = s.contextAt(s.at('08:10'))
    const state = computeDay(ctx)
    const facts = computeEnergy(ctx, state, { moduleOn: true })
    const fact = facts.descents.find((d) => d.pool === 'senses' && d.message)!
    const [d] = reserveDescents(state, ctx.events, facts, facts)
    expect(d!.at).toBe(fact.at)
    expect(d!.lineAt).toBe(10)
  })

  it('3: kalibracja – dzień aktualizacji: blok zaczęty przez 1.39 jest dowodem (koszt całości jak każdy blok dnia); dzień bez nowych reguł – żadnych', () => {
    const day = (update: boolean) => {
      const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 }, v: 25 }).checkin('08:00', MID).start('a', '09:00')
      if (update) s.opts.v = 26
      s.end('a', '10:00').signal('glasses', '10:30')
      const at = dayEnd(DATE)
      return costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!
    }
    expect(day(true).blocks.analiza).toBe(1)
    expect(day(false).blocks).toEqual({})
  })

  it('5: kalibracja – blok zaczęty, zapauzowany i niezakończony w dniu minionym: energia wydała całość – jeden blok', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).start('a', '09:00').pause('a', '09:30').signal('glasses', '10:00')
    const at = dayEnd(DATE)
    expect(costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!.blocks.analiza).toBe(1)
  })

  it('6: znacznik „po zerze” stałego bloku zaczętego po oknie – zero po planowanej długości od startu (`fixedEndOf`)', () => {
    const F = block({ id: 'f', cat: 'analiza', at: '09:00', min: 60, fixed: true, origin: 'user' })
    const s = sc([F]).checkin('08:00', MID).start('f', '10:30')
    expect(variantTriggers(s.stateAt(s.at('11:00')), null).time.map((x) => x.id)).toEqual([])
    const st = s.stateAt(s.at('11:40'))
    expect(variantTriggers(st, null).time.map((x) => x.id)).toEqual([`overrun:f:${idxOf(st.grid, s.at('11:30'))}`])
  })

  it('7: `writtenWhole` – zdarzenia zmyślone (`~…`) i zapisane po końcu dnia się nie liczą; `wholeRulesDay`', () => {
    const until = dayEnd(DATE)
    expect(writtenWhole({ v: 26, c: 'pca', t: until - 1 }, until)).toBe(true)
    expect(writtenWhole({ v: 26, c: '~sim', t: until - 1 }, until)).toBe(false)
    expect(writtenWhole({ v: 26, c: '~group', t: until - 1 }, until)).toBe(false)
    expect(writtenWhole({ v: 26, c: 'pca', t: until }, until)).toBe(false)
    expect(wholeRulesDay([{ v: 25, c: 'pca', t: 0 }, { v: 26, c: '~sim', t: 1 }], until)).toBe(false)
    expect(wholeRulesDay([{ v: 25, c: 'pca', t: 0 }, { v: 26, c: 'pca', t: 1 }], until)).toBe(true)
    expect(wholeRulesDay([{ v: 0, c: '', t: 0 }], until)).toBe(true)
  })
})
