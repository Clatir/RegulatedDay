/**
 * D501, rule A: the cost of a begun block changed in the window of its tile – `block.cost` in the day's log from its minute on. The engine
 * counts the block by its start (`block.start.planned`) up to that minute and by the new cost from it to the block's end; the minutes gone by
 * stay as they were counted, the log counted again gives the same, the last change wins, a block behind (D38 – its share) and a block of a
 * parallel group (D476: behind – nothing, in front – its cost) follow the same rule. The tile says what the engine counts now (`begunCosts`).
 */
import { describe, expect, it } from 'vitest'
import { costEvidence } from '@shared/engine/calibration'
import { computeDay } from '@shared/engine/day'
import { begunCosts } from '@shared/engine/costChange'
import { computeEnergy } from '@shared/engine/energy'
import { isPassive } from '@shared/engine/facts'
import type { Costs, Pool } from '@shared/model/categories'
import { isKnown, parseEvent, type AnyEvent, type Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { lm, Scenario, block } from './dsl'

const DATE = '2026-10-21'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
/** A work block late in the day: the morning is not a day without work. */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
/**
 * A day before 1.40.0 (rules 25): `block.cost` is a cost an hour from its minute (D501) – a block begun so still counts so (D695); the cost of
 * the whole block changed while it runs (D696 p. 2) – `koszt-calosci.test.ts`.
 */
const sc = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan: [...plan, LATER], settings: { transitionBufferMin: 0 }, v: 25 })
const A = () => block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })
const HIGH: Costs = { head: 5, emotions: 0, senses: -1, body: 2 }

/** The change written as the window writes it (`block.cost`, the timer's domain – T1300) at the instant of `time`. */
function change(s: Scenario, id: string, time: string, costs: Costs | null, k = 'block.cost'): Scenario {
  const t = s.at(time)
  return s.write([{ k, dom: k === 'block.cost' ? 'timer' : 'energy', block: id, at: t, costs }], t)
}
const now = (s: Scenario, time: string) => s.energy(time).now!
/** The state at the start of the minute `time` as the engine counts it at `at` (the past, then the forecast). */
const seriesAt = (s: Scenario, at: string, time: string) => {
  const e = s.energy(at)
  const k = lm(time) - 4 * 60
  return { head: e.series.head[k], emotions: e.series.emotions[k], senses: e.series.senses[k], body: e.series.body[k] }
}

describe('zmiana kosztu zaczętego bloku (D501, block.cost)', () => {
  it('przed zmianą – koszt ze startu, od minuty zmiany do końca bloku – nowy', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', HIGH).end('a', '10:00')
    // 3·1·1·0 for 30 min, then 5·0·−1·2 for 30 min: a cost k takes 3·k an hour.
    expect(now(s, '10:00')).toEqual({ head: 65 - 4.5 - 7.5, emotions: 65 - 1.5 - 0, senses: 65 - 1.5 + 1.5, body: 65 - 0 - 3 })
  })

  it('minione minuty zostają policzone po starym koszcie: stan w chwili zmiany się nie zmienia, zmienia się prognoza', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    const before = now(s, '09:30')
    const forecast = seriesAt(s, '09:30', '10:00')
    change(s, 'a', '09:30', HIGH)
    expect(now(s, '09:30')).toEqual(before)
    // The forecast of the rest of the block (to its planned end, 10:00) – by the new cost.
    expect(seriesAt(s, '09:30', '10:00')).not.toEqual(forecast)
    expect(seriesAt(s, '09:30', '10:00')).toEqual({ head: 53, emotions: 63.5, senses: 65, body: 62 })
  })

  it('przeliczenie od nowa daje to samo: stan każdej minuty liczony później jest tym, który był liczony wtedy', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', HIGH)
    const then = ['09:30', '09:45', '10:00'].map((t) => now(s, t))
    s.end('a', '10:00')
    const later = ['09:30', '09:45', '10:00'].map((t) => seriesAt(s, '12:00', t))
    expect(later).toEqual(then)
    // The minutes before the change – as without it.
    const plain = sc([A()]).checkin('08:00', MID).start('a', '09:00').end('a', '10:00')
    expect(seriesAt(s, '12:00', '09:30')).toEqual(seriesAt(plain, '12:00', '09:30'))
    expect(seriesAt(s, '12:00', '09:31')).not.toEqual(seriesAt(plain, '12:00', '09:31'))
  })

  it('wiele zmian: każda od swojej minuty; null wraca do kosztu kategorii; w jednej minucie wygrywa późniejsza w logu', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:20', HIGH)
    change(s, 'a', '09:40', null).end('a', '10:00')
    expect(now(s, '10:00')).toEqual({ head: 65 - 3 - 5 - 3, emotions: 65 - 1 - 0 - 1, senses: 65 - 1 + 1 - 1, body: 65 - 0 - 2 - 0 })
    const same = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(same, 'a', '09:30', { head: 1, emotions: 1, senses: 1, body: 1 })
    change(same, 'a', '09:30', HIGH).end('a', '10:00')
    expect(now(same, '10:00')).toEqual({ head: 53, emotions: 63.5, senses: 65, body: 62 })
  })

  it('własny koszt ze startu też zastępuje zmiana od swojej minuty', () => {
    const s = sc([{ ...A(), costs: { head: 0, emotions: 0, senses: 0, body: -2 } }]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', null).end('a', '10:00')
    expect(now(s, '10:00')).toEqual({ head: 65 - 4.5, emotions: 65 - 1.5, senses: 65 - 1.5, body: 65 + 3 })
  })

  it('blok w tle: nowy koszt w pełni (D650 – udział tła już nie działa)', () => {
    const lecture = block({ id: 'w', cat: 'wyklad', at: '09:00', min: 60, fixed: true, origin: 'lecture' })
    const s = sc([A(), lecture]).checkin('08:00', MID).start('a', '09:00').start('w', '09:00', { bg: true })
    change(s, 'w', '09:30', { head: 4, emotions: 2, senses: 0, body: 1 }).end('a', '10:00').end('w', '10:00')
    // a 3·1·1·0 an hour in front; w 1·0·1·0 for 30 min, then 4·2·0·1, each whole.
    expect(now(s, '10:00')).toEqual({ head: 65 - 9 - 1.5 - 6, emotions: 65 - 3 - 0 - 3, senses: 65 - 3 - 1.5 - 0, body: 65 - 0 - 0 - 1.5 })
  })

  it('grupa równoległa (dzień sprzed 1.40.0): blok w tle grupy nic nie kosztuje także po zmianie, a po przejęciu przodu – nowy koszt (D476)', () => {
    const plan = [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), block({ id: 'b', cat: 'analiza', at: '08:00', min: 120 })]
    const planned = (id: string) => ({ categoryId: 'analiza', variantId: null, durationMin: id === 'a' ? 60 : 120, fixed: false, costs: null, bgCostPct: null })
    const group = () => {
      const s = new Scenario({ date: DATE, plan: [...plan, LATER], settings: { transitionBufferMin: 0 }, v: 25 }).observe('07:00', null).checkin('07:30', MID)
      const t = s.at('08:00')
      return s.write(['a', 'b'].map((id) => ({ k: 'block.start', block: id, at: t, bg: id !== 'a', planned: planned(id), confirmUntil: null, how: 'click', group: 'a' })), t)
    }
    const plain = group()
    const changed = change(group(), 'b', '08:10', { head: 5, emotions: 5, senses: 5, body: 5 })
    // Behind its group's front: nothing, before and after the change.
    expect(now(changed, '08:25')).toEqual(now(plain, '08:25'))
    plain.end('a', '08:30')
    changed.end('a', '08:30')
    // In front from 08:30: 5·5·5 instead of 3·1·1.
    const d = (x: Scenario) => now(x, '09:00')
    expect(d(changed).head).toBe(d(plain).head - 3 * (5 - 3) * 0.5)
    expect(d(changed).emotions).toBe(d(plain).emotions - 3 * (5 - 1) * 0.5)
    // The block in front of the group changed: from the minute of the change.
    const front = change(group(), 'a', '08:15', { head: 0, emotions: 0, senses: 0, body: 0 })
    expect(now(front, '08:30').head).toBe(now(group(), '08:30').head + 3 * 3 * 0.25)
  })

  it('kafelek mówi koszt, którym silnik liczy teraz (begunCosts): ze startu, po zmianie – nowy, „Jak kategoria” – koszt kategorii', () => {
    const s = sc([{ ...A(), costs: HIGH }]).checkin('08:00', MID).start('a', '09:00')
    // The plan changed after the start: the engine still counts the start's cost – so does the tile.
    s.opts.plan[0] = { ...s.opts.plan[0]!, costs: { head: 1, emotions: 1, senses: 1, body: 1 } }
    const tile = (time: string) => {
      const ctx = s.contextAt(s.at(time))
      const day = computeDay(ctx)
      return begunCosts(ctx, day, day.blocks.find((b) => b.id === 'a')!)
    }
    expect(tile('09:10')).toEqual({ costs: HIGH, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: true, hourly: true })
    change(s, 'a', '09:20', null)
    expect(tile('09:20')).toEqual({ costs: { head: 3, emotions: 1, senses: 1, body: 0 }, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: false, hourly: true })
    change(s, 'a', '09:30', { head: 2, emotions: 2, senses: 2, body: 2 })
    expect(tile('09:30').costs).toEqual({ head: 2, emotions: 2, senses: 2, body: 2 })
  })

  it('kalibracja: minuty po zmianie na własny koszt nie są dowodem dla kategorii, po „Jak kategoria” – znów są', () => {
    // A day of the whole cost (D695: a block begun before it is no evidence).
    const s = new Scenario({ date: DATE, plan: [A(), LATER], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:20', HIGH)
    change(s, 'a', '09:40', null).end('a', '10:00')
    const ctx = s.contextAt(s.at('10:30'))
    expect(costEvidence(ctx, computeDay(ctx), true)!.minutes).toEqual({ analiza: 40 })
  })

  it('zdarzenie: znane z polem block, at i costs (−100…100 albo null); bierne dla silnika dnia; nieznany rodzaj timera nic nie psuje', () => {
    const line = (o: Record<string, unknown>) => JSON.stringify({ id: 'x', c: 'pca', n: 1, t: 1, l: 1, v: 13, day: DATE, dom: 'timer', at: 1, ...o })
    expect(parseEvent(line({ k: 'block.cost', block: 'a', costs: HIGH }))).toMatchObject({ ok: true })
    expect(parseEvent(line({ k: 'block.cost', block: 'a', costs: null }))).toMatchObject({ ok: true })
    expect(parseEvent(line({ k: 'block.cost', block: 'a', costs: { head: 101, emotions: 0, senses: 0 } }))).toEqual({ ok: false, why: 'pole costs' })
    expect(parseEvent(line({ k: 'block.cost', block: 'a', costs: { head: 100, emotions: -100, senses: 0 } }))).toMatchObject({ ok: true })
    expect(parseEvent(line({ k: 'block.cost', block: 'a', costs: { head: 1.5, emotions: 0, senses: 0 } }))).toEqual({ ok: false, why: 'pole costs' })
    expect(parseEvent(line({ k: 'block.cost', costs: null }))).toEqual({ ok: false, why: 'pole block' })
    const parsed = parseEvent(line({ k: 'block.cost', block: 'a', costs: null }))
    // The timer's domain, but no fact of the timer: the day engine never counts it (no stale segments, T416).
    expect(parsed.ok && isPassive(parsed.event)).toBe(true)
    // As a version before it reads it: an unknown event of the timer, kept and skipped – the day and the energy as without it.
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00').end('a', '10:00')
    const ctx = s.contextAt(s.at('10:00'))
    const unknown = { ...ctx.events[0]!, id: 'pcb-1', c: 'pcb', k: 'block.later', dom: 'timer', block: 'a', costs: HIGH, unknown: true, raw: {} } as unknown as AnyEvent
    expect(isKnown(unknown)).toBe(false)
    const withUnknown = { ...ctx, events: [...ctx.events, unknown] }
    const day = computeDay(withUnknown)
    const plain = computeDay(ctx)
    expect(computeEnergy(withUnknown, day).now).toEqual(now(s, '10:00'))
    expect([day.boundary, day.workEnd, day.bedtime, day.facts.blocks.get('a')]).toEqual([plain.boundary, plain.workEnd, plain.bedtime, plain.facts.blocks.get('a')])
  })

  it('zmiana z pierwszych wersji 1.24 (energy.cost, dziedzina energii) liczy się tak samo', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', HIGH, 'energy.cost').end('a', '10:00')
    expect(now(s, '10:00')).toEqual({ head: 53, emotions: 63.5, senses: 65, body: 62 })
  })

  it('zmiana należy do startu, po którym ją zapisano: start cofnięty („Cofnij”) i ponowny – blok kosztuje znów jak w planie', () => {
    const s = sc([A()]).checkin('08:00', MID)
    const t = s.at('09:00')
    s.write([{ id: 'auto-start', k: 'block.start', block: 'a', at: t, bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'auto', autoRule: 'awayStart' }], t)
    change(s, 'a', '09:10', HIGH)
    // The start taken back – and the block begun again later: the change of the first start never reaches it.
    s.write([{ k: 'undo', at: s.at('09:20'), target: 'auto-start' }], s.at('09:20'))
    s.start('a', '09:30').end('a', '10:00')
    const plain = sc([A()]).checkin('08:00', MID).start('a', '09:30').end('a', '10:00')
    expect(now(s, '10:00')).toEqual(now(plain, '10:00'))
    // A change after the new start counts.
    const again = sc([A()]).checkin('08:00', MID)
    again.write([{ id: 'auto-start', k: 'block.start', block: 'a', at: t, bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, fixed: false, costs: null, bgCostPct: null }, confirmUntil: null, how: 'auto', autoRule: 'awayStart' }], t)
    again.write([{ k: 'undo', at: again.at('09:20'), target: 'auto-start' }], again.at('09:20'))
    again.start('a', '09:30')
    change(again, 'a', '09:30', HIGH).end('a', '10:00')
    expect(now(again, '10:00')).toEqual({ head: 65 - 7.5, emotions: 65, senses: 65 + 1.5, body: 65 - 3 })
  })
})
