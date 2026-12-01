/**
 * Paczka energii 1.40.0 – poprawki po przeglądzie r1 (K1 + E1–E3): każda z przypadkiem, który na kodzie sprzed nich nie przechodził.
 */
import { describe, expect, it } from 'vitest'
import { costEvidence } from '@shared/engine/calibration'
import { caseSummaryItems } from '@shared/engine/casesGroup'
import { activityOf } from '@shared/engine/activity'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, energyNow, shownOf } from '@shared/engine/energy'
import { energyTrack } from '@shared/engine/energyTrack'
import { reserveMessageId } from '@shared/engine/game'
import { idxOf } from '@shared/engine/grid'
import { regenHere } from '@shared/engine/regenHere'
import { reserveCauses, type CauseBlock } from '@shared/engine/reserveCause'
import { engineView } from '@shared/engineView'
import { poolPoints } from '@shared/groupSummary'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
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
  it('blok 60 min, który biegł 80 min (bez „Przedłuż”), to jeden blok dowodu, nie 1,33', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    s.checkin('08:00', MID).ran('a', '09:00', '10:20').signal('glasses', '10:30')
    const at = dayEnd(DATE)
    const e = costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!
    expect(e.minutes.analiza).toBe(80)
    expect(e.blocks.analiza).toBe(1)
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

describe('4 – „Zaznaczone” w „Sprawach”: prośby to jeden blok próśb', () => {
  it('trzy prośby i zadanie – energia: jeden koszt prośby i koszt zadania', () => {
    const rules = DEFAULT_SETTINGS.categories
    const req = { kind: 'request' as const, estimateMin: 10, categoryId: null }
    const task = { kind: 'task' as const, estimateMin: 30, categoryId: 'analiza' }
    const items = caseSummaryItems([req, req, req, task], rules)
    expect(items).toHaveLength(4)
    expect(items.reduce((sum, i) => sum + i.minutes, 0)).toBe(60)
    const r = rules.prosby!.costs
    const a = rules.analiza!.costs
    expect(poolPoints(items)).toEqual({ head: r.head + a.head, emotions: r.emotions + a.emotions, senses: r.senses + a.senses, body: r.body + a.body })
  })
})
