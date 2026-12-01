/**
 * D715 (2): a flexible block of the day before still running behind (no end – nothing ends by itself; it holds the bar no more): the morning plan asks
 * „„X” biegnie w tle od wczoraj HH:MM · Skończyłem o planowanym końcu · Zostaw”. „Skończyłem…” – its end that day at its planned end; „Zostaw” – nothing,
 * the question asked once (today's `asked`).
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { behindAskKey, behindQuestions, behindText } from '@shared/engine/morning'
import { timerAction } from '@shared/engine/timer'
import { placeLogical } from '@shared/time/day'
import { block, Scenario } from './dsl'

const Y = '2026-11-30'
const plan = [
  { ...block({ id: 'w', cat: 'inne', at: '20:00', min: 15 }), origin: 'user' as const },
  { ...block({ id: 'f', cat: 'inne', at: '18:00', min: 60, fixed: true }), origin: 'user' as const },
  { ...block({ id: 'e', cat: 'inne', at: '17:00', min: 30 }), origin: 'user' as const }
]
const scenario = () => new Scenario({ date: Y, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
// The day before counted the next morning (09:00 of the day after).
const NEXT = placeLogical('2026-12-01', 9 * 60)

describe('D715 (2): blok w tle z poprzedniego dnia bez końca – pytanie planu porannego', () => {
  it('elastyczny w tle bez końca – pytanie z godziną startu i planowanym końcem (start + długość)', () => {
    const s = scenario().start('w', '19:15', { bg: true })
    const qs = behindQuestions(computeDay(s.contextAt(NEXT)), {})
    expect(qs).toEqual([{ day: Y, block: 'w', behind: true, from: 19 * 60 + 15, end: 19 * 60 + 30 }])
    expect(behindText('Pranie', qs[0]!.from)).toBe('„Pranie” biegnie w tle od wczoraj 19:15')
  })
  it('„Zostaw” (odpowiedź w `asked` dnia) – bez pytania; blok z przodu, skończony, stały – bez pytania', () => {
    const s = scenario().start('w', '19:15', { bg: true })
    expect(behindQuestions(computeDay(s.contextAt(NEXT)), { [behindAskKey(Y, 'w')]: 'keep' })).toEqual([])
    expect(behindQuestions(computeDay(scenario().start('w', '19:15').contextAt(NEXT)), {})).toEqual([])
    expect(behindQuestions(computeDay(scenario().start('w', '19:15', { bg: true }).end('w', '19:40').contextAt(NEXT)), {})).toEqual([])
    expect(behindQuestions(computeDay(scenario().start('f', '18:00', { bg: true }).contextAt(NEXT)), {})).toEqual([])
  })
  it('„Skończyłem o planowanym końcu” – koniec tamtego dnia o planowanym końcu („Zakończ o…” z datą dnia bloku), blok zrobiony', () => {
    const s = scenario().start('w', '19:15', { bg: true })
    const ctx = s.contextAt(NEXT)
    const st = computeDay(ctx)
    const q = behindQuestions(st, {})[0]!
    const r = timerAction(ctx, st, { a: 'finishAt', block: q.block, to: placeLogical(Y, q.end) }, NEXT)
    expect(r.ok && r.events).toEqual([expect.objectContaining({ k: 'block.end', block: 'w', at: placeLogical(Y, 19 * 60 + 30), done: true })])
  })
  it('przegląd xhigh r4: blok z przodu z wczoraj – pytanie dopiero, gdy dziś coś się zaczęło; słowa bez „w tle”', () => {
    const st = computeDay(scenario().start('w', '23:30').contextAt(NEXT))
    expect(behindQuestions(st, {})).toEqual([])
    const qs = behindQuestions(st, {}, true)
    expect(qs).toEqual([{ day: Y, block: 'w', behind: false, from: 23 * 60 + 30, end: 23 * 60 + 45 }])
    expect(behindText('Pisanie', qs[0]!.from, qs[0]!.behind)).toBe('„Pisanie” biegnie od wczoraj 23:30')
  })
  it('zaczęty po planowanym końcu – koniec nie przed startem', () => {
    const s = scenario().start('e', '19:00', { bg: true })
    const q = behindQuestions(computeDay(s.contextAt(NEXT)), {})[0]!
    expect(q.end).toBeGreaterThanOrEqual(q.from)
  })
})
