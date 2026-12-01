/**
 * The places „Zaplanuj…” offers (D659): up to three nearest gaps of the next 7 days (today from now) that hold the sprawa – or the whole
 * group one after another – as „Rozłóż w luki” finds a gap and a start in it (D624: the grid of 5 min, from now and the wake to the maximum,
 * nothing else moved); the least harm to the day's lowest energy first, then the nearest; a day full or unreadable gives none.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { dayContextOf, type PlanInputs } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { GapCase } from '@shared/engine/gapFill'
import { bestSlots, dayPlaces, findGapSlots, placeSlot, slotDates, slotsSettled, SLOT_DAYS, withoutBlocks, type GapSlot, type SlotDay } from '@shared/engine/gapSlots'
import { newUserBlock } from '@shared/engine/planEdit'
import { lowestBefore } from '@shared/engine/trialEnergy'
import type { Answer } from '@shared/model/events'
import type { Pool } from '@shared/model/categories'
import { dayFileFrom, type DayFile, type PlanBlock } from '@shared/model/plan'
import type { SettingsChange } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { block, lm, Scenario } from './dsl'

const MON = '2026-11-30' // a Monday
const TUE = '2026-12-01'
const WED = '2026-12-02'
const THU = '2026-12-03'
const ZERO: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }

const own = (id: string, at: string, min: number, cat = 'inne', more: Partial<Parameters<typeof block>[0]> = {}) => block({ id, cat, at, min, origin: 'user', ...more })
/** A task of `min` minutes in `cat` (as `caseBlock` makes it). */
const task = (id: string, min: number, cat = 'inne'): GapCase => ({ id, block: (startMin) => newUserBlock(cat, startMin, min, undefined, { task: id }) })

/**
 * `date` counted at the instant `now` (another day's minute – a day to come is counted before it begins): `plan` yours (buffer of transition
 * 0), the wake 6:00, the maximum 19:00; `events` – the day's log; `energy` – the module (off: no energy known, no harm).
 */
function dayOf(date: string, plan: PlanBlock[], now: number, o: { events?: (s: Scenario) => Scenario; energy?: boolean } = {}): SlotDay {
  const s = new Scenario({ date, plan, settings: { transitionBufferMin: 0 } }).observe('06:00', null)
  o.events?.(s)
  const ctx = s.contextAt(now)
  const state = computeDay(ctx)
  return { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: o.energy === true }) }
}

/** The day full from the wake to the maximum (one block of yours 6:00–19:00). */
const full = (date: string, now: number) => dayOf(date, [own(`full-${date}`, '06:00', 780)], now)

/** The days of a search from `today`: the ones given, the others full. */
const daysFrom = (today: string, now: number, given: Record<string, SlotDay | null>) => {
  const asked: string[] = []
  const read = (date: string) => (asked.push(date), date in given ? given[date]! : full(date, now))
  return { read, asked, dates: slotDates(today) }
}

const brief = (s: GapSlot) => [s.date, s.startMin]

describe('D659 – miejsca „Zaplanuj…”: najbliższe luki w 7 dniach', () => {
  it('przykład z decyzji: „dziś 15:40”, „jutro 9:00”, „cz 13:30” – dziś od teraz (15:37 → 15:40), środa pełna pominięta, dalej nie szuka', async () => {
    const now = placeLogical(MON, lm('15:37'))
    const today = dayOf(MON, [own('a', '08:00', 450), own('c', '16:40', 140)], now, { events: (s) => s.start('a', '08:00').end('a', '15:30') })
    const tue = dayOf(TUE, [own('x', '06:00', 180), own('y', '10:00', 540)], now)
    const thu = dayOf(THU, [own('p', '06:00', 450), own('q', '14:30', 270)], now)
    const d = daysFrom(MON, now, { [MON]: today, [TUE]: tue, [THU]: thu })
    const r = await findGapSlots(d.dates, d.read, () => [task('t', 60)])
    expect(r.slots.map(brief)).toEqual([
      [MON, lm('15:40')],
      [TUE, lm('09:00')],
      [THU, lm('13:30')]
    ])
    expect(r.slots.map((s) => s.endMin)).toEqual([lm('16:40'), lm('10:00'), lm('14:30')])
    // Three places that harm nothing: the days after Thursday are not read.
    expect(d.asked).toEqual([MON, TUE, WED, THU])
    expect(r.unread).toBe(0)
  })

  it('7 dni, dziś pierwszy', () => {
    expect(SLOT_DAYS).toBe(7)
    expect(slotDates(MON)).toEqual([MON, TUE, WED, THU, '2026-12-04', '2026-12-05', '2026-12-06'])
  })

  it('jedna luka – jedno miejsce (pierwszy start, który mieści sprawę); kilka luk dnia – każda swoje, po godzinie', () => {
    const now = placeLogical(MON, lm('05:30'))
    const day = dayOf(MON, [own('a', '06:00', 240), own('b', '10:30', 90), own('c', '12:45', 375)], now)
    expect(Array.from(dayPlaces(day, [task('t', 30)])).map((p) => [p.startMin, p.endMin])).toEqual([
      [lm('10:00'), lm('10:30')],
      [lm('12:00'), lm('12:30')]
    ])
    // 45 minutes: only the second gap (12:00–12:45).
    expect(Array.from(dayPlaces(day, [task('t', 45)])).map((p) => p.startMin)).toEqual([lm('12:00')])
  })

  it('dziś od teraz: luka już zaczęta liczy się od teraz zaokrąglonego w górę do 5 min (10:02 → 10:05)', async () => {
    const now = placeLogical(MON, lm('10:02'))
    const today = dayOf(MON, [own('a', '08:00', 120), own('b', '11:00', 480)], now, { events: (s) => s.start('a', '08:00').end('a', '10:00') })
    const d = daysFrom(MON, now, { [MON]: today })
    const r = await findGapSlots(d.dates, d.read, () => [task('t', 30)])
    expect(r.slots.map(brief)[0]).toEqual([MON, lm('10:05')])
  })

  it('grupa mieści się cała jedna za drugą: 30 + 45 min nie w luce 60 min, tak w luce 90 min (start – pierwszej sprawy, koniec – ostatniej)', () => {
    const now = placeLogical(MON, lm('05:30'))
    const day = dayOf(MON, [own('a', '06:00', 240), own('b', '11:00', 60), own('c', '13:30', 330)], now)
    const group = [task('g1', 30), task('g2', 45)]
    expect(Array.from(dayPlaces(day, group)).map((p) => [p.startMin, p.endMin])).toEqual([[lm('12:00'), lm('13:15')]])
    // One of them alone fits in the first gap too.
    expect(Array.from(dayPlaces(day, [task('g2', 45)])).map((p) => p.startMin)).toEqual([lm('10:00'), lm('12:00')])
  })

  it('mniej niż 3 luki w 7 dniach – tyle miejsc, ile jest; żadnej – żadnego', async () => {
    const now = placeLogical(MON, lm('08:00'))
    const thu = dayOf(THU, [own('p', '06:00', 450), own('q', '14:30', 270)], now)
    const d = daysFrom(MON, now, { [MON]: full(MON, now), [THU]: thu })
    const r = await findGapSlots(d.dates, d.read, () => [task('t', 60)])
    expect(r.slots.map(brief)).toEqual([[THU, lm('13:30')]])
    expect(d.asked).toEqual(d.dates)
    const none = daysFrom(MON, now, {})
    expect((await findGapSlots(none.dates, none.read, () => [task('t', 60)])).slots).toEqual([])
  })

  it('dzień nieczytelny pominięty i policzony; kolejne dni dalej szukane', async () => {
    const now = placeLogical(MON, lm('08:00'))
    const tue = dayOf(TUE, [own('x', '06:00', 180), own('y', '10:00', 540)], now)
    const d = daysFrom(MON, now, { [MON]: null, [TUE]: tue })
    const r = await findGapSlots(d.dates, d.read, () => [task('t', 60)])
    expect(r.slots.map(brief)).toEqual([[TUE, lm('09:00')]])
    expect(r.unread).toBe(1)
  })

  it('bez spraw – żadnego miejsca; zatrzymane (`alive` false) – nic więcej nie czyta', async () => {
    const now = placeLogical(MON, lm('08:00'))
    const d = daysFrom(MON, now, {})
    expect((await findGapSlots(d.dates, d.read, () => [])).slots).toEqual([])
    const e = daysFrom(MON, now, {})
    expect(await findGapSlots(e.dates, e.read, () => [task('t', 30)], { alive: () => false })).toEqual({ slots: [], unread: 0 })
    expect(e.asked).toEqual([])
  })

  it('własny stary blok sprawy (planowanej od nowa) nie zajmuje miejsca: bez niego luka 10:00–11:00 mieści 60 min', () => {
    const now = placeLogical(MON, lm('05:30'))
    const day = dayOf(MON, [own('a', '06:00', 240), own('old', '10:00', 30), own('c', '11:00', 480)], now)
    expect(Array.from(dayPlaces(day, [task('t', 60)]))).toEqual([])
    const free = withoutBlocks(day, new Set(['old']))
    expect(Array.from(dayPlaces(free, [task('t', 60)])).map((p) => p.startMin)).toEqual([lm('10:00')])
    // No such block in the plan – the very day.
    expect(withoutBlocks(day, new Set(['nope']))).toBe(day)
  })
})

describe('D659 – kolejność według energii', () => {
  const slot = (date: string, at: string, drop: number): GapSlot => ({ date, startMin: lm(at), endMin: lm(at) + 30, lowest: null, drop })

  it('najpierw najmniejsza szkoda dla najniższej energii dnia, potem wcześniejszy dzień, potem wcześniejsza godzina; najwyżej 3', () => {
    const slots = [slot(MON, '10:00', 3), slot(MON, '16:00', 1), slot(TUE, '09:00', 0), slot(MON, '12:00', 0), slot(WED, '08:00', 0)]
    expect(bestSlots(slots).map((s) => [s.date, s.startMin, s.drop])).toEqual([
      [MON, lm('12:00'), 0],
      [TUE, lm('09:00'), 0],
      [WED, lm('08:00'), 0]
    ])
    expect(bestSlots(slots.slice(0, 2)).map((s) => s.drop)).toEqual([1, 3])
    expect(slotsSettled(slots)).toBe(true)
    expect(slotsSettled(slots.slice(0, 4))).toBe(false)
  })

  it('miejsce przed drogą pracą obniża najniższą energię dnia – wcześniejsze, a idzie po miejscu po regeneracji, które jej nie rusza', async () => {
    // Check-in 6:30 (all 100), now 6:45: analiza 7:00–9:00, a gap 9:00–10:00, analiza 10:00–14:00 (the lowest at 14:00), regeneration
    // 14:00–18:00 (−30 for the whole block – D695), a gap 18:00–19:00. An hour of analiza at 9:00 lowers the lowest; at 18:00 – after the
    // regeneration – it does not.
    const now = placeLogical(MON, lm('06:45'))
    const regen = { ...own('r', '14:00', 240, 'regeneracja', { fixed: true }), costs: { head: -30, emotions: -30, senses: -30, body: -30 } }
    const plan = [own('a', '07:00', 120, 'analiza'), own('b', '10:00', 240, 'analiza'), regen]
    const today = dayOf(MON, plan, now, { energy: true, events: (s) => s.checkin('06:30', ZERO) })
    const places = Array.from(dayPlaces(today, [task('t', 60, 'analiza')]))
    expect(places.map((p) => p.startMin)).toEqual([lm('09:00'), lm('18:00')])
    const [early, late] = places.map((p) => placeSlot(today, p))
    expect(early!.lowest).not.toBeNull()
    expect(early!.drop).toBeGreaterThan(0)
    expect(late!.drop).toBe(0)
    expect(late!.lowest!.after).toBe(late!.lowest!.before)
    const d = daysFrom(MON, now, { [MON]: today })
    const r = await findGapSlots(d.dates, d.read, () => [task('t', 60, 'analiza')], { n: 2 })
    expect(r.slots.map(brief)[0]).toEqual([MON, lm('18:00')])
  })

  it('bez modułu energii – bez szkody, po godzinie (energia nieznana: `lowest` null)', () => {
    const now = placeLogical(MON, lm('06:45'))
    const plan = [own('a', '07:00', 120, 'analiza'), own('b', '10:00', 240, 'analiza'), own('r', '14:00', 240, 'regeneracja', { fixed: true })]
    const today = dayOf(MON, plan, now, { events: (s) => s.checkin('06:30', ZERO) })
    const slots = Array.from(dayPlaces(today, [task('t', 60, 'analiza')])).map((p) => placeSlot(today, p))
    expect(slots.map((s) => [s.lowest, s.drop])).toEqual([
      [null, 0],
      [null, 0]
    ])
  })
})

describe('D659 – dzień bez starego bloku sprawy (przegląd r1)', () => {
  /** A Saturday (maximum 16:00) with the buffers of decompression on, as the window counts it (`dayContextOf`) – `plan` is the day's file. */
  function bufferDay(plan: PlanBlock[]) {
    const date = '2026-10-31'
    const s = new Scenario({ date, dayType: 'weekend', plan })
    const changes: SettingsChange[] = [{ id: 'c1', from: date, at: null, made: 1, patch: { decompress: { on: true }, transitionBufferMin: 0 } }]
    const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
    const fileOf = (blocks: PlanBlock[]): DayFile => ({ ...dayFileFrom({}, date), dayType: 'weekend', blocks })
    const dayWith = (blocks: PlanBlock[]): SlotDay => {
      const ctx = dayContextOf(inputs, { date, events: [], dayFile: fileOf(blocks), nextFile: null }, marketDay, s.at('08:00'))
      const state = computeDay(ctx)
      return { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }), laying: { changes, file: fileOf(blocks) } }
    }
    return dayWith
  }
  const ids = (plan: readonly PlanBlock[]) => plan.map((b) => b.id).sort()

  it('bufory dekompresji włączone: bez starego ciężkiego bloku znika też jego bufor – plan jak dnia, w którego pliku go nie ma', () => {
    const rest = [own('a', '08:00', 120), own('x', '12:00', 240)]
    const old = own('old', '10:00', 60, 'analiza')
    const dayWith = bufferDay([...rest, old])
    const day = dayWith([...rest, old])
    // D708 p. 5: no buffer puts itself in – the old block has none in the day (before 1.42: its buffer, anchored to it).
    expect(day.ctx.plan.some((b) => b.anchor === 'old')).toBe(false)
    const free = withoutBlocks(day, new Set(['old']))
    expect(free.ctx.plan.some((b) => b.anchor === 'old' || b.sourceId === 'old')).toBe(false)
    expect(ids(free.ctx.plan)).toEqual(ids(dayWith(rest).ctx.plan))
  })

  it('bez układania buforów: blok zakotwiczony do wyjętego wychodzi razem z nim (jak `dayPlan`, kaskadowo)', () => {
    const now = placeLogical(MON, lm('05:30'))
    const plan = [own('old', '10:00', 30), { ...own('after', '10:30', 15), startMin: null, anchor: 'old' }, { ...own('next', '11:00', 15), startMin: null, anchor: 'after' }, own('z', '12:00', 60)]
    const free = withoutBlocks(dayOf(MON, plan, now), new Set(['old']))
    expect(ids(free.ctx.plan)).toEqual(['z'])
  })

  it('„przed” w energii miejsca – z dnia, jaki jest (ta sama liczba co linia po „Zaplanuj”), nie z dnia bez starego bloku', () => {
    const now = placeLogical(MON, lm('06:45'))
    const plan = [own('a', '07:00', 120, 'analiza'), own('old', '09:00', 60, 'analiza'), own('b', '10:00', 240, 'analiza'), own('r', '14:00', 240, 'regeneracja', { fixed: true })]
    const day = dayOf(MON, plan, now, { energy: true, events: (s) => s.checkin('06:30', ZERO) })
    const free = withoutBlocks(day, new Set(['old']))
    // Without the old block the day's lowest is higher – the two „before” differ.
    expect(lowestBefore(free)!.value).toBeGreaterThan(lowestBefore(day)!.value)
    const place = Array.from(dayPlaces(free, [task('t', 60, 'analiza')]))[0]!
    expect(place.startMin).toBe(lm('09:00'))
    const slot = placeSlot(free, place)
    expect(slot.lowest!.before).toBe(lowestBefore(day)!.value)
    // The sprawa where its old block was: the day's lowest as it is – no harm.
    expect(slot.lowest!.after).toBe(slot.lowest!.before)
    expect(slot.drop).toBe(0)
  })
})
