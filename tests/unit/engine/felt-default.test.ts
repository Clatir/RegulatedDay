/**
 * The default answer „jak zwykle” (1.53.0: D928, D929, D932–D934; T5141–T5146): the answer of the day as the log has it – given by a click
 * or written by „Zamknij dzień” for the question left untouched (`byDefault`), an undone one is none; what a block without its own rating shows
 * and counts (its category's answer of before 1.52, else the day's, else as usual); the close writing the default (and its „Cofnij” taking it
 * back); the minutes of each category's answer given by a click and by the default – the statistics show both, the calibration weighs a day
 * only the default gave by half; the line still read by 1.52 as a plain answer of the day.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_FELT_WEIGHT, feltCountsOf } from '@shared/engine/calibration'
import { lastEventsOf } from '@shared/engine/freeze'
import { byDefaultOnly, categoryFelts, categoryFeltsOf, dayAnswer, dayFelt, DEFAULT_FELT, feltDefault, ownFelts } from '@shared/engine/felt'
import { closeEvents, closeFeltDraft, closeUndoEvents, ritualView } from '@shared/engine/ritual'
import { dayStats, statsOf } from '@shared/engine/stats'
import { FELT_COSTS, parseEvent, type FeltCost } from '@shared/model/events'
import { dayEnd } from '@shared/time/day'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'

function day(): Scenario {
  const plan = [
    block({ id: 'a', cat: 'analiza', at: '08:00', min: 120 }),
    block({ id: 'b', cat: 'analiza', at: '11:00', min: 120 }),
    block({ id: 'c', cat: 'inne', at: '14:00', min: 60 })
  ]
  return new Scenario({ date: DATE, plan }).using('07:00', '23:59')
}

const rate = (s: Scenario, ids: string[], feel: FeltCost | null, at = '20:00', src = 'ritual') => s.raw({ k: 'block.felt', dom: 'energy', at: s.at(at), ids, feel, src }, at)
const rateDay = (s: Scenario, feel: FeltCost | null, at = '20:00') => s.raw({ k: 'day.felt', dom: 'energy', at: s.at(at), feel }, at)
const closeDefault = (s: Scenario, at = '21:00') => s.raw({ k: 'day.felt', dom: 'energy', at: s.at(at), feel: 'usual', byDefault: true }, at)
const old = (s: Scenario, category: string, feel: FeltCost, at = '20:00') => s.raw({ k: 'cost.felt', dom: 'energy', at: s.at(at), category, feel }, at)
const lastId = (s: Scenario) => s.events.at(-1)!.id
const undo = (s: Scenario, target: string, at = '21:30') => s.raw({ k: 'undo', at: s.at(at), target, reason: 'close' }, at)
const of = (s: Scenario, at = '22:00') => {
  const t = s.at(at)
  return { ctx: s.contextAt(t), state: s.stateAt(t), t }
}

describe('odpowiedź dnia z logu (D909, D929)', () => {
  it('kliknięta albo zapisana domyślnie przy zamknięciu; zdjęta (null) – żadna', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    expect(dayAnswer(s.events)).toBeNull()
    rateDay(s, 'heavier', '20:00')
    expect(dayAnswer(s.events)).toEqual({ feel: 'heavier', byDefault: false })
    rateDay(s, null, '20:01')
    expect(dayAnswer(s.events)).toBeNull()
    closeDefault(s, '21:00')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    expect(dayFelt(s.events)).toBe('usual')
  })

  it('cofnięta („Cofnij” zamknięcia) się nie liczy – wraca odpowiedź sprzed niej; cofnięcie cofnięcia – znowu jest', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    closeDefault(s, '21:00')
    const id = lastId(s)
    undo(s, id, '21:30')
    expect(dayAnswer(s.events)).toBeNull()
    expect(categoryFelts(of(s).ctx, of(s).state)).toEqual({})
    s.raw({ k: 'undo', at: s.at('21:40'), target: lastId(s), reason: 'user' }, '21:40')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
  })

  it('ocena bloku cofnięta – jak nigdy niezapisana (ta sama reguła co fakty)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rate(s, ['a'], 'lighter', '20:00')
    rate(s, ['a'], 'heavier', '20:01')
    undo(s, lastId(s), '20:02')
    expect(ownFelts(s.events).get('a')).toMatchObject({ feel: 'lighter' })
  })
})

describe('co pokazuje blok bez własnej oceny (D928)', () => {
  it('ocena kategorii sprzed 1.52, inaczej odpowiedź dnia, inaczej „jak zwykle”', () => {
    expect(DEFAULT_FELT).toBe('usual')
    expect(feltDefault(null, null)).toBe('usual')
    expect(feltDefault(null, 'heavier')).toBe('heavier')
    expect(feltDefault('lighter', 'heavier')).toBe('lighter')
  })
})

describe('„Zamknij dzień” zapisuje domyślne „jak zwykle” (D929)', () => {
  it('nieruszona odpowiedź dnia: day.felt „jak zwykle” z byDefault, energii, przed ritual.close – ta sama chwila', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const { ctx, state, t } = of(s)
    expect(closeFeltDraft(ctx, state, t)).toEqual({ k: 'day.felt', dom: 'energy', at: t, feel: 'usual', byDefault: true })
    const out = closeEvents(state, 'ritual', t, ctx)
    expect(out.map((e) => e.k)).toEqual(['work.end', 'day.felt', 'ritual.close'])
    expect(out[1]).toMatchObject({ feel: 'usual', byDefault: true, at: t })
  })

  it('odpowiedź kliknięta albo już zapisana – nic; zdjęta – domyślna (karta pokazuje ją jako domyślną)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rateDay(s, 'lighter', '20:00')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toBeNull()
    rateDay(s, null, '20:01')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toMatchObject({ feel: 'usual', byDefault: true })
    closeDefault(s, '20:30')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toBeNull()
  })

  it('dzień bez bloków do oceny – nic; bez modułu energii (bez kontekstu) i inne zamknięcia niż rytuał – nic', () => {
    const empty = day()
    expect(closeFeltDraft(of(empty).ctx, of(empty).state, of(empty).t)).toBeNull()
    const s = day()
    s.ran('a', '08:00', '09:00')
    const { ctx, state, t } = of(s)
    expect(closeEvents(state, 'ritual', t).map((e) => e.k)).not.toContain('day.felt')
    for (const how of ['asWritten', 'free', 'unknown'] as const) expect(closeEvents(state, how, t, ctx).map((e) => e.k)).not.toContain('day.felt')
  })

  it('„Cofnij” zamknięcia cofa też domyślne „jak zwykle” (ta sama chwila i komputer); obcy day.felt – odmowa', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const t = s.at('22:00')
    s.write(closeEvents(of(s).state, 'ritual', t, of(s).ctx), t)
    const written = s.events.slice(-3)
    expect(written.map((e) => e.k)).toEqual(['work.end', 'day.felt', 'ritual.close'])
    const after = of(s, '22:05')
    const undos = closeUndoEvents(after.state, after.ctx.events, written.map((e) => e.id), after.t)
    expect(undos).toEqual(written.map((e) => ({ k: 'undo', at: after.t, target: e.id, reason: 'close' })))
    // A day.felt clicked at the same instant is not the close's.
    s.raw({ k: 'day.felt', dom: 'energy', at: t, feel: 'heavier' }, '22:00')
    const clicked = lastId(s)
    const later = of(s, '22:06')
    expect(closeUndoEvents(later.state, later.ctx.events, [...written.map((e) => e.id), clicked], later.t)).toBe('to nie są zdarzenia tego zamknięcia')
  })

  it('widok rytuału: odpowiedź dnia to tylko kliknięta – domyślna z zamknięcia jest „bez odpowiedzi”', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    closeDefault(s, '21:00')
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBeNull()
    rateDay(s, 'usual', '21:10')
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBe('usual')
  })
})

describe('kliknięte i domyślne w ocenie kategorii (D932)', () => {
  it('minuty z kliknięć (własna, sprzed 1.52, dzień kliknięty) i z domyślnego dnia; sama domyślna – byDefaultOnly', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('b', '11:00', '11:30')
    s.ran('c', '14:00', '15:00')
    rate(s, ['a'], 'heavier', '20:00')
    closeDefault(s, '21:00')
    const r = categoryFeltsOf(of(s).ctx, of(s).state)
    // a heavier 60 (own), b usual 30 (the default day): +60 / 90 – heavier.
    expect(r.felt).toEqual({ analiza: 'heavier', inne: 'usual' })
    expect(r.minutes).toEqual({ analiza: { clicked: 60, byDefault: 30 }, inne: { clicked: 0, byDefault: 60 } })
    expect(byDefaultOnly(r.minutes.analiza)).toBe(false)
    expect(byDefaultOnly(r.minutes.inne)).toBe(true)
    // The same answer of the day clicked – every minute clicked.
    rateDay(s, 'usual', '21:10')
    expect(categoryFeltsOf(of(s).ctx, of(s).state).minutes).toEqual({ analiza: { clicked: 90, byDefault: 0 }, inne: { clicked: 60, byDefault: 0 } })
  })

  it('odpowiedź kategorii sprzed 1.52 to kliknięcie; kategoria z samą starą odpowiedzią – bez minut, nie domyślna', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    old(s, 'analiza', 'lighter', '20:00')
    old(s, 'nauka', 'heavier', '20:00')
    closeDefault(s, '21:00')
    const r = categoryFeltsOf(of(s).ctx, of(s).state)
    expect(r.felt).toEqual({ analiza: 'lighter', nauka: 'heavier' })
    expect(r.minutes).toEqual({ analiza: { clicked: 60, byDefault: 0 } })
    expect(byDefaultOnly(r.minutes.nauka)).toBe(false)
    // `categoryFelts` – the same answers as before.
    expect(categoryFelts(of(s).ctx, of(s).state)).toEqual(r.felt)
  })

  it('Statystyki: odpowiedzi kategorii klikiem i domyślne – osobno, razem w „Odpowiedzi”', () => {
    const counted = (s: Scenario) => {
      const end = dayEnd(DATE)
      return dayStats({ ...s.contextAt(end), now: end }, lastEventsOf(s.events), { energy: true, projects: true, requests: true })
    }
    const a = day()
    a.ran('a', '08:00', '09:00')
    a.ran('c', '14:00', '15:00')
    rate(a, ['c'], 'heavier', '20:00')
    closeDefault(a, '21:00')
    const d = counted(a)
    expect(d.felt).toEqual({ analiza: 'usual', inne: 'heavier' })
    expect(d.feltMinutes).toEqual({ analiza: { clicked: 0, byDefault: 60 }, inne: { clicked: 60, byDefault: 0 } })
    const b = day()
    b.ran('a', '08:00', '09:00')
    rateDay(b, 'heavier', '20:00')
    const rows = statsOf('all', [d, counted(b)], 0).energy.felt
    // „inne” 1 of 1 heavier before „analiza” 1 of 2 (the share first, as before).
    expect(rows.map((r) => [r.category, r.answers, r.clicked, r.byDefault, r.heavier])).toEqual([
      ['inne', 1, 1, 0, 1],
      ['analiza', 2, 1, 1, 1]
    ])
  })

  it('kalibracja: dzień, który dała sama domyślna, waży połowę (D934); liczy, ile takich dni', () => {
    expect(DEFAULT_FELT_WEIGHT).toBe(0.5)
    const counts = feltCountsOf([
      { felt: { analiza: 'usual', inne: 'heavier' }, feltMinutes: { analiza: { clicked: 0, byDefault: 60 }, inne: { clicked: 60, byDefault: 0 } } },
      { felt: { analiza: 'usual' }, feltMinutes: { analiza: { clicked: 30, byDefault: 90 } } },
      // A day of before 1.52 (only `cost.felt`, no minutes) – a click.
      { felt: { analiza: 'heavier' }, feltMinutes: {} }
    ])
    expect(counts).toEqual({ analiza: { lighter: 0, usual: 1.5, heavier: 1, byDefault: 1 }, inne: { lighter: 0, usual: 0, heavier: 1 } })
  })
})

describe('zgodność z 1.52 (D929)', () => {
  const base = { id: 'pca-1', c: 'pca', n: 1, t: 1, l: 1, v: 30, day: DATE, dom: 'energy' }
  /** The rule of `day.felt` fields in 1.52.0 (`NEEDS` of `model/events.ts` then) – frozen here: a later change of the rule must keep this. */
  const NEEDS_152: Record<string, (v: unknown) => boolean> = {
    at: (v) => typeof v === 'number' && Number.isFinite(v),
    feel: (v) => v === null || (FELT_COSTS as readonly unknown[]).includes(v)
  }
  const line = { ...base, k: 'day.felt', at: 1, feel: 'usual', byDefault: true }

  it('1.52 przyjmuje domyślne „jak zwykle” jako zwykłe day.felt: dodatkowe pole nie łamie żadnego jego warunku', () => {
    const raw = JSON.parse(JSON.stringify(line)) as Record<string, unknown>
    expect(Object.entries(NEEDS_152).every(([field, check]) => check(raw[field]))).toBe(true)
    // The fields 1.52 reads mean what they meant: the answer „jak zwykle”.
    expect(raw.feel).toBe('usual')
  })

  it('ta wersja czyta byDefault; złe pole odrzuca', () => {
    expect(parseEvent(JSON.stringify(line))).toMatchObject({ ok: true, event: { k: 'day.felt', byDefault: true } })
    expect(parseEvent(JSON.stringify({ ...line, byDefault: 'tak' }))).toMatchObject({ ok: false, why: 'pole byDefault' })
    expect(parseEvent(JSON.stringify({ ...line, byDefault: undefined }))).toMatchObject({ ok: true })
  })
})
