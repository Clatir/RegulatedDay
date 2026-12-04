/**
 * The felt cost of blocks (D907–D909, T5000–T5002): the day's items to rate (blocks that ran and requests, in the order of
 * their start), a category's felt cost composed of its items' by minutes (own rating ?? the category's answer of before 1.52
 * ?? the answer of the day; mean < −0.5 lighter, > 0.5 heavier, else as usual), a day of only `cost.felt` meaning exactly
 * what it meant before, and the new events passive for an older version (no grade depends on them – no new rules version).
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { isPassive } from '@shared/engine/facts'
import { categoryFelts, feltItemName, feltItems } from '@shared/engine/felt'
import { gradeOf, lastEventsOf } from '@shared/engine/freeze'
import { namingOf } from '@shared/engine/context'
import { ritualView } from '@shared/engine/ritual'
import { compareEvents, isKnown, parseEvent, type AnyEvent, type FeltCost } from '@shared/model/events'
import { rdFrom } from '@shared/model/rd'
import { newRequest, requestFrom } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { dayEnd } from '@shared/time/day'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const GAME = { from: '2026-10-01', wizardDay: null, gameOn: true, energyOn: true }

/** „HH:MM” of minutes since midnight. */
const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

function day(): Scenario {
  const plan = [
    block({ id: 'a', cat: 'analiza', at: '08:00', min: 120 }),
    block({ id: 'b', cat: 'analiza', at: '11:00', min: 120 }),
    block({ id: 'c', cat: 'inne', at: '14:00', min: 60 }),
    block({ id: 'n', cat: 'nauka', at: '16:00', min: 60 })
  ]
  return new Scenario({ date: DATE, plan }).using('07:00', '23:59')
}

const rate = (s: Scenario, ids: string[], feel: FeltCost | null, at = '20:00') => s.raw({ k: 'block.felt', dom: 'energy', at: s.at(at), ids, feel, src: 'ritual' }, at)
const rateDay = (s: Scenario, feel: FeltCost | null, at = '20:00') => s.raw({ k: 'day.felt', dom: 'energy', at: s.at(at), feel }, at)
const old = (s: Scenario, category: string, feel: FeltCost, at = '20:00') => s.raw({ k: 'cost.felt', dom: 'energy', at: s.at(at), category, feel }, at)
const felts = (s: Scenario, at = '21:00') => {
  const t = s.at(at)
  return categoryFelts(s.contextAt(t), s.stateAt(t))
}
const items = (s: Scenario, at = '21:00') => {
  const t = s.at(at)
  return feltItems(s.contextAt(t), s.stateAt(t))
}

describe('elementy dnia do oceny (D907)', () => {
  it('bloki, które biegły, i prośby – w kolejności startu, z chwilami, minutami i własną oceną; niezaczęty i bez minut – nie', () => {
    const s = day()
    s.raw({ k: 'request.start', request: 'r1', at: s.at('07:30'), mode: 'now', person: 'p1', estimateMin: null, hardEndAt: null }, '07:30')
    s.raw({ k: 'request.end', request: 'r1', at: s.at('07:50') }, '07:50')
    s.ran('a', '08:00', '09:00')
    // Started and ended in the same minute: nothing ran.
    s.ran('b', '11:00', '11:00')
    // Runs still at 21:00.
    s.start('n', '16:00')
    rate(s, ['a', 'r1'], 'heavier', '20:00')
    const out = items(s)
    expect(out.map((x) => [x.id, x.kind, x.category, x.minutes, x.person])).toEqual([
      ['r1', 'request', 'prosby', 20, 'p1'],
      ['a', 'block', 'analiza', 60, null],
      ['n', 'block', 'nauka', 300, null]
    ])
    expect(out[0]).toMatchObject({ from: s.at('07:30'), to: s.at('07:50'), own: { feel: 'heavier', at: s.at('20:00'), src: 'ritual' } })
    expect(out[1]).toMatchObject({ from: s.at('08:00'), to: s.at('09:00') })
    // Running: no end yet, no rating of its own.
    expect(out[2]).toMatchObject({ from: s.at('16:00'), to: null, own: null })
  })

  it('blok zapauzowany kończy się końcem ostatniego biegu; minuty bez przerwy', () => {
    const s = day()
    s.start('a', '08:00').pause('a', '08:30').resume('a', '09:00').pause('a', '09:20')
    expect(items(s)).toEqual([expect.objectContaining({ id: 'a', from: s.at('08:00'), to: s.at('09:20'), minutes: 50 })])
  })

  it('nazwa elementu jak na innych ekranach: blok – nazwa z planu, prośba – „Prośba: osoba – treść”', () => {
    const s = day()
    s.raw({ k: 'request.start', request: 'r1', at: s.at('07:30'), mode: 'now', person: 'p1', estimateMin: null, hardEndAt: null }, '07:30')
    s.raw({ k: 'request.end', request: 'r1', at: s.at('07:50') }, '07:50')
    s.raw({ k: 'request.start', request: 'r2', at: s.at('10:00'), mode: 'urgent', person: null, estimateMin: null, hardEndAt: null }, '10:00')
    s.raw({ k: 'request.end', request: 'r2', at: s.at('10:10') }, '10:10')
    s.ran('a', '08:00', '09:00')
    const t = s.at('21:00')
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const rd = rdFrom({ people: [{ id: 'p1', name: 'Mama' }, { id: 'p2', name: 'Tata' }] })
    const r2 = requestFrom(newRequest('r2', 1, { person: 'p2', estimateMin: 15, note: 'kupić mleko' }))!
    const names = { rd, settings: DEFAULT_SETTINGS, routines: [], requests: [r2] }
    const naming = namingOf(ctx, state.facts)
    expect(feltItems(ctx, state).map((x) => feltItemName(x, naming, names))).toEqual(['Prośba: Mama', 'Analiza', 'Prośba: Tata – kupić mleko'])
  })
})

describe('ocena kategorii z ocen bloków według minut (D908, T5001)', () => {
  /** „a” heavier for `a` minutes, „b” lighter for `b` minutes – both analysis. */
  function mixed(a: number, b: number): FeltCost | undefined {
    const s = day()
    s.ran('a', '08:00', hm(8 * 60 + a))
    s.ran('b', '11:00', hm(11 * 60 + b))
    rate(s, ['a'], 'heavier')
    rate(s, ['b'], 'lighter')
    return felts(s).analiza
  }

  it('średnia ważona minutami; dokładnie ±0,5 – jak zwykle', () => {
    expect(mixed(100, 30)).toBe('heavier')
    expect(mixed(90, 30)).toBe('usual')
    expect(mixed(60, 60)).toBe('usual')
    expect(mixed(30, 90)).toBe('usual')
    expect(mixed(30, 100)).toBe('lighter')
  })

  it('ostatnia ocena w kolejności logu wygrywa – także po ocenie hurtem', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('c', '14:00', '15:00')
    rate(s, ['a', 'c'], 'heavier', '20:00')
    rate(s, ['c'], 'lighter', '20:01')
    expect(felts(s)).toEqual({ analiza: 'heavier', inne: 'lighter' })
  })

  it('kategoria bez żadnej oceny nie ma odpowiedzi', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('c', '14:00', '15:00')
    rate(s, ['a'], 'lighter')
    expect(felts(s)).toEqual({ analiza: 'lighter' })
  })

  it('„Jak minął dzień?” liczy się tylko za bloki bez własnej oceny (D909)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('b', '11:00', '12:00')
    s.ran('c', '14:00', '14:30')
    rate(s, ['a'], 'lighter')
    expect(felts(s)).toEqual({ analiza: 'lighter' })
    rateDay(s, 'heavier', '20:30')
    // a lighter (own), b heavier (the day's): 0 – as usual; c only the day's.
    expect(felts(s)).toEqual({ analiza: 'usual', inne: 'heavier' })
  })

  it('null zdejmuje ocenę: blok wraca do odpowiedzi dnia, dzień bez odpowiedzi – element pominięty', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rate(s, ['a'], 'heavier', '20:00')
    rateDay(s, 'lighter', '20:01')
    expect(felts(s)).toEqual({ analiza: 'heavier' })
    rate(s, ['a'], null, '20:02')
    expect(items(s)[0]!.own).toMatchObject({ feel: null })
    expect(felts(s)).toEqual({ analiza: 'lighter' })
    rateDay(s, null, '20:03')
    expect(felts(s)).toEqual({})
  })

  it('stara ocena kategorii (cost.felt) przed odpowiedzią dnia; blok oceniony osobno zostaje przy swojej', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('b', '11:00', '12:00')
    s.ran('c', '14:00', '15:00')
    // An older computer's ritual answered for the category.
    old(s, 'analiza', 'lighter', '20:00')
    rateDay(s, 'heavier', '20:01')
    expect(felts(s)).toEqual({ analiza: 'lighter', inne: 'heavier' })
    rate(s, ['b'], 'heavier', '20:02')
    // a lighter (the category's), b heavier (own): as usual.
    expect(felts(s)).toEqual({ analiza: 'usual', inne: 'heavier' })
  })

  it('element niesie starą odpowiedź swojej kategorii (legacy – ostatnia cost.felt), żeby karta ją pokazała; prośby – kategorii „Prośby domowe”', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('c', '14:00', '15:00')
    s.request('r1', '16:00', '16:20')
    old(s, 'analiza', 'heavier', '20:00')
    old(s, 'analiza', 'lighter', '20:01')
    old(s, 'prosby', 'usual', '20:02')
    rate(s, ['a'], 'heavier', '20:03')
    expect(items(s).map((x) => [x.id, x.legacy, x.own?.feel ?? null])).toEqual([
      ['a', 'lighter', 'heavier'],
      ['c', null, null],
      ['r1', 'usual', null]
    ])
  })

  it('prośby: własna ocena prośby składa się w kategorii „Prośby domowe”', () => {
    const s = day()
    s.request('r1', '07:30', '07:50')
    s.request('r2', '10:00', '10:40', 'urgent')
    rate(s, ['r1'], 'lighter')
    rateDay(s, 'heavier')
    // r1 lighter 20 min, r2 heavier (the day's) 40 min: +20 / 60 – as usual.
    expect(felts(s)).toEqual({ prosby: 'usual' })
    rate(s, ['r2'], 'usual', '20:05')
    expect(felts(s)).toEqual({ prosby: 'usual' })
    rate(s, ['r2'], 'lighter', '20:06')
    expect(felts(s)).toEqual({ prosby: 'lighter' })
  })
})

describe('stare dni nie zmieniają znaczenia', () => {
  /** What every reader of `cost.felt` counted before 1.52: the day's last answer of each category. */
  const before = (events: readonly AnyEvent[]): Record<string, FeltCost> => {
    const out: Record<string, FeltCost> = {}
    for (const e of events.filter(isKnown).sort(compareEvents)) if (e.k === 'cost.felt') out[e.category] = e.feel
    return out
  }

  it('dzień z samymi cost.felt daje dokładnie te same odpowiedzi kategorii co przed zmianą', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('b', '11:00', '11:30')
    s.ran('c', '14:00', '15:00')
    old(s, 'analiza', 'heavier', '20:00')
    old(s, 'analiza', 'usual', '20:01')
    old(s, 'inne', 'lighter', '20:02')
    // A category without a block that ran keeps its answer.
    old(s, 'nauka', 'heavier', '20:03')
    expect(felts(s)).toEqual(before(s.events))
    expect(felts(s)).toEqual({ analiza: 'usual', inne: 'lighter', nauka: 'heavier' })
  })

  it('dzień bez bloków z samymi cost.felt – te same odpowiedzi', () => {
    const s = day()
    old(s, 'analiza', 'lighter')
    old(s, 'inne', 'heavier')
    expect(felts(s)).toEqual(before(s.events))
  })
})

describe('zgodność ze starszą wersją (T5002)', () => {
  it('nowe zdarzenia są bierne i nieznane starszemu parserowi nie psują dnia ani oceny', () => {
    const s = day()
    s.presence('07:00')
    s.ran('a', '08:00', '09:00')
    s.ran('c', '14:00', '15:00')
    const plain = [...s.events]
    rate(s, ['a'], 'heavier', '20:00')
    rateDay(s, 'lighter', '20:01')
    const added = s.events.slice(plain.length)
    expect(added.every(isKnown)).toBe(true)
    expect(added.every(isPassive)).toBe(true)
    // As an older version reads them: unknown kinds (no rule of their fields), the energy's domain – passive as well.
    const older = added.map((e) => ({ id: e.id, c: e.c, n: e.n, t: e.t, l: e.l, v: e.v, day: e.day, dom: e.dom, k: e.k, unknown: true as const, raw: e as unknown as Record<string, unknown> }))
    expect(older.every(isPassive)).toBe(true)
    const end = dayEnd(DATE)
    const ctx = (events: AnyEvent[]) => ({ ...s.contextAt(end), now: end, events })
    const known = (events: AnyEvent[]) => lastEventsOf(events)
    // The grade (what a freeze stores) is the same with the new events, known or not: no new rules version (T5002).
    const base = gradeOf(ctx(plain), known(plain), GAME)
    expect(gradeOf(ctx([...plain, ...added]), known([...plain, ...added]), GAME)).toEqual(base)
    expect(gradeOf(ctx([...plain, ...older]), known([...plain, ...older]), GAME)).toEqual(base)
    expect(computeDay(ctx([...plain, ...older])).facts.problems).toEqual(computeDay(ctx(plain)).facts.problems)
    // Unknown to an older parser, the composition reads nothing of them – only what that version knew.
    const t = s.at('21:00')
    expect(categoryFelts({ ...s.contextAt(t), events: [...plain, ...older] }, s.stateAt(t))).toEqual({})
  })

  it('zapisane linie: parser czyta block.felt i day.felt, złe pola odrzuca', () => {
    const base = { id: 'pca-1', c: 'pca', n: 1, t: 1, l: 1, v: 30, day: DATE, dom: 'energy' }
    expect(parseEvent(JSON.stringify({ ...base, k: 'block.felt', at: 1, ids: ['a'], feel: null, src: 'bar' }))).toMatchObject({ ok: true, event: { k: 'block.felt' } })
    expect(parseEvent(JSON.stringify({ ...base, k: 'day.felt', at: 1, feel: 'usual' }))).toMatchObject({ ok: true, event: { k: 'day.felt' } })
    expect(parseEvent(JSON.stringify({ ...base, k: 'block.felt', at: 1, ids: [], feel: 'usual' }))).toMatchObject({ ok: false })
    expect(parseEvent(JSON.stringify({ ...base, k: 'day.felt', at: 1, feel: 'bardzo' }))).toMatchObject({ ok: false })
  })
})

describe('widok rytuału (D907)', () => {
  it('odpowiedź dnia i elementy z własnymi ocenami; bez starych wierszy kategorii (T5106)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rate(s, ['a'], 'lighter', '20:00')
    rateDay(s, 'heavier', '20:01')
    const v = ritualView(s.contextAt(s.at('21:00')), s.at('21:00'))
    expect(v.feel.day).toBe('heavier')
    expect(v.feel.items).toEqual([expect.objectContaining({ id: 'a', kind: 'block', category: 'analiza', minutes: 60, own: expect.objectContaining({ feel: 'lighter' }) })])
    expect('felt' in v).toBe(false)
  })
})
