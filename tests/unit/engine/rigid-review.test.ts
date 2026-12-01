/**
 * „Sztywna oś” (D708, D701, D707) – poprawki po przeglądzie r1: wstawiony blok liczony w łańcuchu na swojej godzinie (obok stałego, nie za
 * nim), stały pod biegnącym liczy się w minutach dnia w pełni, „Rozłóż w luki” i miejsca „Zaplanuj…” szukają luk na osi, którą widać, bufor
 * „Wstaw” dziś liczony z prognozy na żywo, elastyczny po swoim końcu przy starcie stałego nie kończy się sam. Każdy test pada na 3cc9a338.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { activityOf } from '@shared/engine/activity'
import { autoActions, type AutoEvent } from '@shared/engine/auto'
import { dayContextOf, insertedBuffer, type PlanInputs } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { fillDayGaps, freeGaps, type GapCase } from '@shared/engine/gapFill'
import { logicalSpan } from '@shared/engine/grid'
import { newUserBlock } from '@shared/engine/planEdit'
import { pushApart } from '@shared/engine/pushApart'
import { timerNow } from '@shared/engine/timer'
import { dayFileFrom, type DayFile, type PlanBlock } from '@shared/model/plan'
import type { SettingsChange } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

const flex = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, fixed: true, origin: 'user' })

const day = (plan: PlanBlock[], settings?: Record<string, unknown>) => new Scenario({ date: DATE, plan, ...(settings ? { settings } : {}) }).observe('07:00', null)

function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
  s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}

describe('1. wstawianie: wstawiony blok w łańcuchu na swojej godzinie (D701 – obok stałego)', () => {
  it('„Dodaj” X 11:30–12:30 przy stałym 12–13: Y 13:00 zostaje (nie za stałym ani za X)', () => {
    const s = day([fixed('f', '12:00', 60, 'posilek'), flex('y', '13:00', 30)])
    const t = s.at('08:00')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    const x = flex('x', '11:30', 60)
    // Before: X jumped behind the fixed block in the chain (13:00–14:00), Y pushed behind it to 14:00.
    expect(pushApart(ctx, state, [...ctx.plan, x], 'x')).toEqual([])
  })
})

describe('2. minuty dnia: stały pod biegnącym liczy się w pełni (D701)', () => {
  it('regeneracja biegnie przez start stałego bloku pracy: jego 60 min liczy się w budżecie pracy prognozy', () => {
    const s = day([flex('r', '08:00', 120, 'regeneracja'), fixed('w', '09:00', 60, 'inne')])
    s.start('r', '08:00')
    // Before: 0 – the fixed block's minutes were cut out under the running regeneration (as a flexible block waiting for its turn).
    expect(s.state('08:30').budget.forecastMin).toBe(60)
  })

  it('elastyczny czekający pod biegnącym – nadal tylko poza nim', () => {
    const s = day([flex('r', '08:00', 120, 'regeneracja'), flex('w', '09:00', 90, 'inne')])
    s.start('r', '08:00')
    expect(s.state('08:30').budget.forecastMin).toBe(30)
  })
})

describe('3. „Rozłóż w luki” i miejsca „Zaplanuj…” – luki osi, którą widać', () => {
  const task = (id: string, min: number): GapCase => ({ id, block: (startMin) => newUserBlock('inne', startMin, min, undefined, { task: id }) })
  // A flexible block lying on a fixed one: the axis shows it at its hour (11:30–12:30), beside the fixed block – the chain would jump it to 13:00.
  const lying = () => {
    const s = new Scenario({ date: '2026-11-18', plan: [fixed('f', '12:00', 60, 'posilek'), flex('a', '11:30', 60)], settings: { transitionBufferMin: 0 } }).observe('07:00', null)
    const ctx = s.contextAt(s.at('11:00'))
    return { ctx, state: computeDay(ctx) }
  }

  it('sprawa 60 min nie staje na bloku widocznym na osi (11:00–12:00 leżałaby na „a”) – idzie za stały', () => {
    const { ctx, state } = lying()
    // Before: the chain's gap 11:00–12:00 – the sprawa at 11:00, over „a” as the axis shows it.
    expect(fillDayGaps(ctx, state, [task('t', 60)]).placed.map((x) => [x.id, x.startMin])).toEqual([['t', lm('13:00')]])
  })

  it('pierwsza luka „Zaplanuj…” kończy się na początku „a” (11:30), nie na stałym', () => {
    const { ctx, state } = lying()
    const first = freeGaps(ctx, state)[0]!
    expect(logicalSpan(state.grid, first.from, first.to)).toEqual({ startMin: lm('11:00'), endMin: lm('11:30') })
  })
})

describe('4. „Wstaw” bufora dziś – z prognozy na żywo, nie z osi planu', () => {
  const SAT = '2026-10-31'
  const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true } } }]
  const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
  const meet: PlanBlock = { ...block({ id: 'meet', cat: 'inne', at: '10:00', min: 90, origin: 'user' }), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
  const plan = [meet, block({ id: 'next', cat: 'inne', at: '11:30', min: 60, origin: 'user' })]
  const file: DayFile = { ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: plan }

  it('spotkanie zaczęte o 10:30 biegnie do 12:00: bufor 12:00–12:15, „next” na 12:15', () => {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '10:30')
    const t = placeLogical(SAT, lm('10:45'))
    const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= t), dayFile: file, nextFile: null }, marketDay, t)
    const r = insertedBuffer(ctx, changes, file, 'meet', computeDay(ctx))!
    // D712: an ordinary block of Regeneracja.
    expect(r.buffer).toMatchObject({ origin: 'user', categoryId: 'regeneracja', anchor: 'meet', durationMin: 15 })
    // Before: 11:45 – the plan's axis (the meeting ending at 11:30), under the meeting still running on the axis of today.
    // D712: a block of Regeneracja as any – the transition buffer (5 min) after it too (a buffer of decompression had none).
    expect(r.starts).toEqual([{ id: 'next', startMin: lm('12:20') }])
  })
})

describe('7. D701 – elastyczny już po swoim planowanym końcu, gdy zaczyna się stały', () => {
  it('pauzuje jak przed 1.42 (D350, T3346 – zastępuje T3322: w tle biegłby bez końca); nic nie kończy się samo', () => {
    const s = day([flex('a', '08:00', 60), fixed('w', '09:15', 60, 'zajecia-zdalne')])
    s.start('a', '08:00')
    expect(leader(s, '09:15').map((e) => [e.k, e.block])).toEqual([
      ['block.pause', 'a'],
      ['block.start', 'w']
    ])
    // Before r1: ended at once, done, at 09:00 – before the fixed start (a wrong time).
    expect(leader(s, '09:16').filter((e) => e.block === 'a')).toEqual([])
    expect(leader(s, '10:30').filter((e) => e.block === 'a' && e.k === 'block.end')).toEqual([])
    const t = timerNow(s.state('10:31'))
    expect(t.bg.map((x) => x.info.id)).not.toContain('a')
    expect(t.paused.map((x) => x.info.id)).toContain('a')
  })
})

describe('przegląd r2 – rozsuwanie według osi sztywnej, przypięta grupa, koniec obok stałego, bufor przed stałym', () => {
  it('„Dodaj” x 13:00: blok wcześniejszy leżący na stałym (b 11:30–12:30 na 12–13) zostaje – nie idzie za x', () => {
    const s = day([fixed('f', '12:00', 60, 'posilek'), flex('b', '11:30', 60)], { transitionBufferMin: 0 })
    const ctx = s.contextAt(s.at('08:00'))
    // Before: the chain showed b behind the fixed block (13:00) – „after” x's place, planned before it: lifted behind x (13:30).
    expect(pushApart(ctx, computeDay(ctx), [...ctx.plan, flex('x', '13:00', 30)], 'x')).toEqual([])
  })

  it('grupa spraw: wcześniej postawiony blok grupy (`placed`) leżący na stałym nie spycha kolejnych za stały', () => {
    const s = day([fixed('f', '12:00', 60, 'posilek'), flex('y', '13:00', 30)], { transitionBufferMin: 0 })
    const ctx = s.contextAt(s.at('08:00'))
    const plan = [...ctx.plan, flex('a', '11:00', 30), flex('b', '11:30', 60), flex('c', '12:30', 30)]
    // Before: b (placed, not pinned) jumped behind the fixed block in the chain (13:00–14:00) – y pushed to 14:00.
    expect(pushApart(ctx, computeDay(ctx), plan, 'c', { placed: new Set(['a', 'b']) })).toEqual([])
  })

  it('grupa: blok rozsuwany wpadający na postawiony blok grupy idzie za niego (przypięty – bez przesuwania w prawo)', () => {
    const s = day([flex('p', '10:00', 60)], { transitionBufferMin: 0 })
    const ctx = s.contextAt(s.at('08:00'))
    // The group: x at 09:30 (the lead), q at 10:30 (placed). p is pushed behind x (10:30) – onto q: it goes behind q.
    const plan = [...ctx.plan, flex('x', '09:30', 60), flex('q', '10:30', 30)]
    expect(pushApart(ctx, computeDay(ctx), plan, 'x', { placed: new Set(['q']) }).map((p) => [p.id, p.startMin])).toEqual([['p', lm('11:00')]])
  })

  it('D701: elastyczny kończący się dokładnie w chwili startu stałego – koniec o swoim planowanym końcu (zrobiony)', () => {
    const s = day([flex('a', '08:00', 60), fixed('w', '09:00', 60, 'zajecia-zdalne')])
    s.start('a', '08:00')
    leader(s, '09:00')
    // Before: no end at all – the planned end equal to the start behind counted as „past it”.
    expect(leader(s, '09:01')).toEqual(expect.arrayContaining([expect.objectContaining({ k: 'block.end', block: 'a', autoRule: 'fixedBeside', at: s.at('09:00'), done: true })]))
  })

  it('„Wstaw” bufora dziś przed stałym: długość przycięta do miejsca przed nim (jak bufor planu)', () => {
    const SAT = '2026-10-31'
    const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true } } }]
    const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
    const meet: PlanBlock = { ...block({ id: 'meet', cat: 'inne', at: '10:00', min: 90, origin: 'user' }), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
    const plan = [meet, block({ id: 'f', cat: 'inne', at: '12:10', min: 30, fixed: true, origin: 'user' })]
    const file: DayFile = { ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: plan }
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '10:30')
    const t = placeLogical(SAT, lm('10:45'))
    const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= t), dayFile: file, nextFile: null }, marketDay, t)
    // The meeting ends at 12:00: 10 min before the fixed block. Before: 15 min – over the fixed block's start.
    expect(insertedBuffer(ctx, changes, file, 'meet', computeDay(ctx))?.buffer.durationMin).toBe(10)
  })
})

describe('przegląd r3 – rozsuwanie: przesuwa się to, na co wstawiony (albo przesunięty) nachodzi na osi sztywnej', () => {
  const pushed = (plan: PlanBlock[], now: string, x: PlanBlock, events?: (s: Scenario) => Scenario) => {
    const s = day(plan, { transitionBufferMin: 0 })
    events?.(s)
    const ctx = s.contextAt(s.at(now))
    return pushApart(ctx, computeDay(ctx), [...ctx.plan, x], x.id).map((p) => [p.id, p.startMin])
  }

  it('(A) b na stałym przed wstawionym: y 13:30 pod x 13:00–14:00 idzie za x', () => {
    // Before: b jumped behind the fixed block in the chain (13:00–14:00) – y's place there the same before and after: not moved.
    expect(pushed([fixed('f', '12:00', 60, 'posilek'), flex('b', '11:30', 60), flex('y', '13:30', 30)], '08:00', flex('x', '13:00', 60))).toEqual([['y', lm('14:00')]])
  })

  it('(C) bloki na sobie: c 11:45 pod x 11:30–12:00 idzie za x (i za a, na którym leży)', () => {
    expect(pushed([flex('a', '10:00', 120), flex('b', '11:00', 60), flex('c', '11:45', 30)], '08:00', flex('x', '11:30', 30))).toEqual([['c', lm('12:00')]])
  })

  it('(D) zaległe przy „teraz” (a 09:00, c 09:30 o 10:00): d 11:15 pod x 11:00–11:30 idzie za x', () => {
    expect(pushed([flex('a', '09:00', 60), flex('c', '09:30', 30), flex('d', '11:15', 30)], '10:00', flex('x', '11:00', 30))).toEqual([['d', lm('11:30')]])
  })

  it('blok „po bloku” leżący na stałym stoi przy liczeniu (nie przeskakuje go) – blok za stałym, którego nic nie dotyka, stoi', () => {
    // z after a (11:00–12:00) lies on the fixed f (11:30–12:30); y at 12:45 – where the chain would have z jump to. x at 09:00 touches nothing.
    const plan = [flex('a', '10:00', 60), block({ id: 'z', cat: 'inne', after: 'a', min: 60, origin: 'user' }), fixed('f', '11:30', 60, 'posilek'), flex('y', '12:45', 30)]
    expect(pushed(plan, '08:00', flex('x', '09:00', 30))).toEqual([])
  })

  it('blok za wstawionym, na który nic nie nachodzi (leży na innym), stoi', () => {
    expect(pushed([flex('a', '10:00', 180), flex('c', '12:30', 30)], '08:00', flex('x', '11:30', 15))).toEqual([])
  })

  it('D701: blok na biegnącym stałym nie czeka pod nim – nie jest „po” wstawionym (w 09:30 zostaje przy x 09:45)', () => {
    // Before: under the running fixed block w counted by the chain's place (10:00) – after x, planned before it: pushed behind x.
    expect(pushed([fixed('f', '09:00', 60, 'zajecia-zdalne'), flex('w', '09:30', 30)], '09:40', flex('x', '09:45', 15), (s) => s.start('f', '09:00'))).toEqual([])
  })
})

describe('przegląd r3 – „Wstaw” bufora dziś: stały biegnący i pora snu', () => {
  const SAT = '2026-10-31'
  const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true } } }]
  const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
  const meet = (at: string): PlanBlock => ({ ...block({ id: 'meet', cat: 'inne', at, min: 90, origin: 'user' }), costs: { head: 0, emotions: 18, senses: 0, body: 0 } })
  const insert = (plan: PlanBlock[], s: Scenario, now: string) => {
    const file: DayFile = { ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: plan }
    const t = placeLogical(SAT, lm(now))
    const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= t), dayFile: file, nextFile: null }, marketDay, t)
    return insertedBuffer(ctx, changes, file, 'meet', computeDay(ctx))
  }

  it('stały, który już biegnie (zaczął się przed buforem), nie skraca bufora', () => {
    const plan = [meet('10:00'), block({ id: 'f', cat: 'inne', at: '11:45', min: 90, fixed: true, origin: 'user' })]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '10:30')
    // The fixed start sends the meeting behind (D701); the meeting ends at 12:00 beside the running fixed block.
    leader(s, '11:45')
    // Before: the running fixed block (11:45–13:15) counted as the next fixed one – no room, no buffer.
    expect(insert(plan, s, '11:50')?.buffer.durationMin).toBe(15)
  })

  it('pora snu: bufor przycięty do miejsca przed nią', () => {
    // A weekend: bedtime 24:00. The meeting 22:00–23:30 begun at 22:20 ends at 23:50 – 10 min before the bedtime.
    const plan = [meet('22:00')]
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null).start('meet', '22:20')
    expect(insert(plan, s, '22:30')?.buffer.durationMin).toBe(10)
  })
})

describe('przegląd r4 – „Wstaw” bufora dziś na stałym, który już się zaczął wg planu', () => {
  it('niezaczęty stały od 12:15 przez miejsce bufora (12:30 – spotkanie zaległe od teraz) – nie ma miejsca: bez bufora', () => {
    const SAT = '2026-10-31'
    const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true } } }]
    const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
    const meet: PlanBlock = { ...block({ id: 'meet', cat: 'inne', at: '10:00', min: 90, origin: 'user' }), costs: { head: 0, emotions: 18, senses: 0, body: 0 } }
    const plan = [meet, block({ id: 'f', cat: 'inne', at: '12:15', min: 75, fixed: true, origin: 'user' })]
    const file: DayFile = { ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: plan }
    // The meeting not begun at 11:00: the axis shows it from now to 12:30 – its buffer after it, on the fixed block begun by its plan at 12:15.
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan }).observe('07:00', null)
    const t = placeLogical(SAT, lm('11:00'))
    const ctx = dayContextOf(inputs, { date: SAT, events: s.events.filter((e) => e.t <= t), dayFile: file, nextFile: null }, marketDay, t)
    // Before: the fixed block starting before the buffer skipped – a buffer of 15 min laid on it.
    expect(insertedBuffer(ctx, changes, file, 'meet', computeDay(ctx))).toBeNull()
  })
})
