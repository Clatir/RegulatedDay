/**
 * „Zaparkuj” jak parking (D1040, D1046, D1047; T5940–T5949): one „Zaparkuj” for a block begun or not – the list „Zaparkowane”, „Zacznij” goes on with the
 * same block, the drag back onto the axis, „Odwołaj”, „Cofnij” of each, the move at 04:00 with the counter of moves, „Koniec pracy” with its note, and the
 * ends by „Zaparkuj” of the logs of before (an end for good, D714).
 */
import { describe, expect, it } from 'vitest'
import { parkedUndoEvents, clickUndoEvents } from '@shared/engine/clickUndo'
import { ranMinutes } from '@shared/engine/facts'
import { carriedDropEvents, carriedWaits, CARRIED_GONE, carryParked, carryParkDrafts, CARRY_RULE, parkedHow, parkedItems, restBlockId, restBlockOf, UNPARK_REASON } from '@shared/engine/parked'
import { moveBetweenDays } from '@shared/engine/planEdit'
import { isRestOf } from '@shared/engine/restBlock'
import { carriedChangeId, ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { closePausedEnds, timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { dayFileFrom } from '@shared/model/plan'
import { block, hhmm, Scenario } from './dsl'

const DATE = '2026-11-18'
const NEXT = '2026-11-19'

const plan = () => [block({ id: 'a', cat: 'inne', at: '10:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '12:00', min: 60 })]

/** A click at `time`: its events written (asserting it went). */
function click(s: Scenario, time: string, act: TimerAction): string[] {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (!r.ok) throw new Error(r.why)
  const before = s.events.length
  s.write(r.events, t)
  return s.events.slice(before).map((e) => e.id)
}

const shown = (s: Scenario, time: string, id: string) => {
  const st = s.state(time)
  const p = st.forecast.find((x) => x.block.id === id)
  return p ? `${hhmm(st, p.from)}–${hhmm(st, p.to)}` : null
}

describe('D1040: zaczęty blok zaparkowany czeka na liście z resztą minut', () => {
  it('„Zaparkuj” biegnącego: koniec z regułą park, na liście z resztą 40 min, bez prognozy i bez biegu', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    const st = s.state('10:30')
    expect(parkedHow(st.facts.blocks.get('a'))).toBe('begun')
    expect(parkedItems(s.contextAt(s.at('10:30')), st)).toMatchObject([{ id: 'a', how: 'begun', restMin: 40, ranMin: 20 }])
    expect(timerNow(st).fg).toBeNull()
    expect(shown(s, '10:30', 'a')).toBeNull()
  })

  it('„Zacznij” z listy: ten sam blok biegnie dalej – jeden blok, przebiegi zsumowane, prognoza z resztą', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    const ids = click(s, '11:00', { a: 'start', block: 'a' })
    expect(s.events.filter((e) => ids.includes(e.id)).map((e) => e.k)).toEqual(['block.restart'])
    const st = s.state('11:10')
    const f = st.facts.blocks.get('a')!
    expect(parkedHow(f)).toBeNull()
    expect(timerNow(st).fg?.info.id).toBe('a')
    expect(f.runs.length).toBe(2)
    expect(ranMinutes(f, st.now)).toBe(30)
    // One block: one fact, its planned end the rest after the restart (20 + 40 = 60 min of it).
    expect([...st.facts.blocks.keys()].filter((id) => id === 'a').length).toBe(1)
    expect(shown(s, '11:10', 'a')).toBe('11:10–11:40')
  })

  it('przeciągnięcie zaczętego z listy na oś: czeka zapauzowany w miejscu upuszczenia z resztą', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    click(s, '10:40', { a: 'unpark', block: 'a', place: s.at('14:00') })
    const st = s.state('10:45')
    expect(parkedHow(st.facts.blocks.get('a'))).toBeNull()
    expect(timerNow(st).paused.map((x) => x.info.id)).toEqual(['a'])
    expect(shown(s, '10:45', 'a')).toBe('14:00–14:40')
  })

  it('„Cofnij” zaparkowania: blok biegnie dalej, jakby go nie zaparkowano', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    const ids = click(s, '10:20', { a: 'park', block: 'a' })
    const t = s.at('10:21')
    const u = clickUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    const st = s.state('10:30')
    expect(parkedHow(st.facts.blocks.get('a'))).toBeNull()
    expect(timerNow(st).fg?.info.id).toBe('a')
  })

  it('„Cofnij” „Zacznij” z listy: blok wraca na listę', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    const ids = click(s, '11:00', { a: 'start', block: 'a' })
    const t = s.at('11:01')
    const u = parkedUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    expect(parkedHow(s.state('11:05').facts.blocks.get('a'))).toBe('begun')
  })

  it('„Odwołaj” z listy: zaczęty schodzi z listy, przebieg zostaje', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    click(s, '10:30', { a: 'cancel', block: 'a' })
    const st = s.state('10:35')
    expect(parkedHow(st.facts.blocks.get('a'))).toBeNull()
    expect(ranMinutes(st.facts.blocks.get('a')!, st.now)).toBe(20)
    expect(parkedItems(s.contextAt(s.at('10:35')), st)).toEqual([])
  })

  it('„Zaparkuj” bloku już zaparkowanego – odmowa, nic nie zapisane', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    click(s, '09:00', { a: 'park', block: 'b' })
    const t = s.at('09:05')
    expect(timerAction(s.contextAt(t), s.stateAt(t), { a: 'park', block: 'b' }, t)).toMatchObject({ ok: false, code: 'parked' })
  })
})

describe('D1040: niezaczęty blok z listy', () => {
  it('zaparkowany nie ma prognozy; przeciągnięty z powrotem – ma (zaparkowanie cofnięte)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    click(s, '09:00', { a: 'park', block: 'b' })
    expect(shown(s, '09:05', 'b')).toBeNull()
    expect(parkedItems(s.contextAt(s.at('09:05')), s.state('09:05'))).toMatchObject([{ id: 'b', how: 'unstarted', restMin: 60 }])
    const ids = click(s, '09:10', { a: 'unpark', block: 'b' })
    expect(s.events.filter((e) => ids.includes(e.id))).toMatchObject([{ k: 'undo', reason: UNPARK_REASON }])
    expect(shown(s, '09:15', 'b')).toBe('12:00–13:00')
    // „Cofnij” of the drag: parked again.
    const t = s.at('09:16')
    const u = parkedUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    expect(parkedHow(s.state('09:20').facts.blocks.get('b'))).toBe('unstarted')
    expect(shown(s, '09:20', 'b')).toBeNull()
  })

  it('„Cofnij” przeciągnięcia z listy działa także po skróceniu bloku, które samo jest już cofnięte (`plan.freed` zostaje w logu, T6484)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    click(s, '09:00', { a: 'park', block: 'b' })
    const ids = click(s, '09:10', { a: 'unpark', block: 'b' })
    s.write([{ k: 'plan.freed', block: 'b', how: 'shorten', place: 720, minutes: 30 }], s.at('09:12'))
    const t = s.at('09:16')
    const u = parkedUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    expect(parkedHow(s.state('09:20').facts.blocks.get('b'))).toBe('unstarted')
  })

  it('„Zacznij” z listy: sam start – blok biegnie, poza listą (zaparkowanie zostaje w widokach przed startem)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    click(s, '09:00', { a: 'park', block: 'b' })
    const ids = click(s, '09:30', { a: 'start', block: 'b' })
    expect(s.events.filter((e) => ids.includes(e.id)).map((e) => e.k)).toEqual(['block.start'])
    const st = s.state('09:40')
    expect(st.facts.blocks.get('b')).toMatchObject({ parkedAt: expect.any(Number), startedAt: expect.any(Number) })
    expect(parkedHow(st.facts.blocks.get('b'))).toBeNull()
    expect(timerNow(st).fg?.info.id).toBe('b')
    expect(parkedItems(s.contextAt(s.at('09:40')), st)).toEqual([])
    // „Cofnij”: the start taken back – on the list again.
    const t = s.at('09:41')
    const u = parkedUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    expect(parkedHow(s.state('09:45').facts.blocks.get('b'))).toBe('unstarted')
  })

  it('„Koniec pracy” parkuje pozostałe bloki pracy – na liście z dopiskiem „przez Koniec pracy” (D1047)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.ran('a', '10:00', '11:00')
    click(s, '11:00', { a: 'workEnd' })
    expect(parkedItems(s.contextAt(s.at('11:05')), s.state('11:05'))).toMatchObject([{ id: 'b', workEnd: true }])
  })
})

describe('D1048: „Koniec pracy” i zamknięcie dnia parkują zapauzowany blok pracy', () => {
  it('„Koniec pracy” przy zapauzowanym bloku – na liście z resztą i dopiskiem „przez Koniec pracy”; „Zacznij” – ten sam blok', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'pause' })
    const ids = click(s, '10:30', { a: 'workEnd' })
    const st = s.state('10:35')
    expect(parkedHow(st.facts.blocks.get('a'))).toBe('begun')
    expect(parkedItems(s.contextAt(s.at('10:35')), st)).toMatchObject([
      { id: 'a', how: 'begun', restMin: 40, workEnd: true },
      { id: 'b', how: 'unstarted', workEnd: true }
    ])
    // „Cofnij” of the click: the block paused again, nothing parked.
    const t = s.at('10:31')
    const u = clickUndoEvents(s.stateAt(t), s.events, ids, t)
    if (typeof u === 'string') throw new Error(u)
    s.write(u, t)
    expect(parkedHow(s.state('10:40').facts.blocks.get('a'))).toBeNull()
    expect(timerNow(s.state('10:40')).paused.map((x) => x.info.id)).toEqual(['a'])
  })

  it('zamknięcie dnia parkuje zapauzowany blok pracy (na liście, przejdzie o 04:00)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'pause' })
    const t = s.at('21:00')
    s.write(closePausedEnds(s.stateAt(t), t), t)
    const st = s.state('21:05')
    expect(parkedItems(s.contextAt(s.at('21:05')), st).find((x) => x.id === 'a')).toMatchObject({ how: 'begun', restMin: 40, workEnd: true })
  })

  it('log sprzed 1.64 (wersja 29): koniec zapauzowanego przez „Koniec pracy” zostaje końcem', () => {
    const s = new Scenario({ date: DATE, plan: plan(), v: 29 }).using('07:00', '23:59')
    s.start('a', '10:00')
    s.raw({ k: 'block.end', block: 'a', at: s.at('10:30'), done: false, rule: 'workEnd', autoRule: 'workEnd' }, '10:30')
    expect(parkedHow(s.state('10:35').facts.blocks.get('a'))).toBeNull()
  })
})

describe('D714 zostaje dla starych logów: koniec przez „Zaparkuj” starszej wersji to koniec', () => {
  it('blok zaparkowany w trakcie przez wersję 29 – nie na liście, wiersz rytuału „Zostaw”', () => {
    const s = new Scenario({ date: DATE, plan: plan(), v: 29 }).using('07:00', '23:59')
    s.start('a', '10:00')
    s.raw({ k: 'block.end', block: 'a', at: s.at('10:20'), done: false, rule: 'park' }, '10:20')
    const st = s.state('20:00')
    expect(parkedHow(st.facts.blocks.get('a'))).toBeNull()
    expect(parkedItems(s.contextAt(s.at('20:00')), st)).toEqual([])
    const rows = ritualRows(st, null)
    expect(rows.find((r) => r.kind === 'parkedBegun')).toMatchObject({ block: 'a' })
    expect(rows.some((r) => r.kind === 'parked')).toBe(false)
    // „Zacznij” of such an end: over, as before.
    expect(timerAction(s.contextAt(s.at('20:00')), st, { a: 'start', block: 'a' }, s.at('20:00'))).toMatchObject({ ok: false })
  })
})

describe('D1040: rytuał – wiersz każdego zaparkowanego', () => {
  it('zaczęty zaparkowany: „zaparkowany · reszta 40 min”, „Nie będzie” go odwołuje, „Jutro” zamyka wiersz', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    click(s, '11:00', { a: 'park', block: 'b' })
    const t = s.at('21:00')
    const st = s.stateAt(t)
    const all = ritualRows(st, null, [], [], plan())
    const rows = all.filter((r) => r.kind === 'parked')
    expect(rows).toMatchObject([{ block: 'a', how: 'begun', restMin: 40 }, { block: 'b', how: 'unstarted', restMin: 60 }])
    // T5954: the time of parking (an index of the grid) – the row's place among the ritual's rows.
    expect(rows.map((r) => (r.kind === 'parked' ? r.at : null))).toEqual([s.at('10:20'), s.at('11:00')].map((x) => Math.round((x - st.grid.start) / 60_000)))
    expect(all.some((r) => r.kind === 'parkedBegun')).toBe(false)
    s.write(ritualAnswer(st, rows[0]!, 'drop', t)!, t)
    s.write(ritualAnswer(st, rows[1]!, 'tomorrow', t)!, t)
    const after = ritualRows(s.state('21:05'), null, [], [], plan()).filter((r) => r.kind === 'parked')
    expect(after.map((r) => [r.block, r.answered])).toEqual([['b', true]])
    expect(ritualAnswer(st, rows[1]!, 'other', t)).toBeNull()
  })
})

describe('D1051: rytuał po 04:00 – wiersz bloku, który już przeszedł', () => {
  it('zostaje odpowiedziany („Jutro”) z `carried`; „Nie będzie” / „Inny dzień” – zmiana pod własnym id, wiersz znika', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    click(s, '11:00', { a: 'park', block: 'b' })
    const rest = restBlockId(DATE, 'a')
    const carried = { a: { to: NEXT, block: rest, restMin: 40, moves: 1, workEnd: false }, b: { to: NEXT, block: 'b', restMin: 60, moves: 3, workEnd: true } }
    // The day as its file says after the move: b moved away, a's rest gone.
    const t = s.at('23:30')
    const st = s.stateAt(t)
    const rows = ritualRows(st, null, ['b'], ['a'], plan(), carried).filter((r) => r.kind === 'parked')
    expect(rows).toMatchObject([
      { block: 'a', how: 'begun', restMin: 40, moves: 1, answered: true, askCancel: false, carried: true, carriedTo: NEXT, carriedBlock: rest },
      { block: 'b', how: 'unstarted', restMin: 60, moves: 3, answered: true, askCancel: true, workEnd: true, carried: true, carriedTo: NEXT, carriedBlock: 'b' }
    ])
    expect(ritualAnswer(st, rows[0]!, 'tomorrow', t)).toEqual([])
    const drop = ritualAnswer(st, rows[1]!, 'drop', t)!
    expect(drop).toMatchObject([{ k: 'question.answer', question: carriedChangeId(DATE, 'b'), answer: 'drop' }])
    s.write(drop, t)
    s.write(ritualAnswer(st, rows[0]!, 'other', t)!, t)
    expect(ritualRows(s.state('23:35'), null, ['b'], ['a'], plan(), carried).some((r) => r.kind === 'parked')).toBe(false)
  })

  it('„Nie będzie” odwołuje blok w nowym dniu, póki tam czeka (niezaczęty, nie odwołany, nie przeniesiony dalej)', () => {
    const n = new Scenario({ date: NEXT, plan: [block({ id: 'b', cat: 'inne', at: '12:00', min: 60 })] }).using('07:00', '23:59')
    click(n, '04:30', { a: 'park', block: 'b' })
    const t = n.at('09:00')
    const ctx = n.contextAt(t)
    expect(carriedDropEvents(ctx, n.stateAt(t), 'b', t)).toEqual([{ k: 'block.cancel', block: 'b', at: t, rule: 'ritual' }])
    expect(carriedDropEvents({ ...ctx, gone: ['b'] }, n.stateAt(t), 'b', t)).toBe(CARRIED_GONE)
    expect(carriedDropEvents(ctx, n.stateAt(t), 'x', t)).toBe(CARRIED_GONE)
    n.start('b', '09:10')
    expect(carriedDropEvents(n.contextAt(n.at('09:20')), n.state('09:20'), 'b', n.at('09:20'))).toBe(CARRIED_GONE)
  })

  it('T5959: czeka = jest na liście „Zaparkowane” nowego dnia – zdjęty z listy na oś: odmowa; zaczęty i znowu zaparkowany: odwołanie', () => {
    const n = new Scenario({ date: NEXT, plan: [block({ id: 'b', cat: 'inne', at: '12:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '13:00', min: 60 })] }).using('07:00', '23:59')
    click(n, '04:30', { a: 'park', block: 'b' })
    click(n, '04:30', { a: 'park', block: 'c' })
    // b back on the axis from the list (the window's drag – `unpark`), c begun there and parked again.
    click(n, '08:00', { a: 'unpark', block: 'b' })
    n.start('c', '09:00')
    click(n, '09:20', { a: 'park', block: 'c' })
    const t = n.at('09:30')
    expect(carriedWaits(n.contextAt(t), n.stateAt(t), 'b')).toBe(false)
    expect(carriedDropEvents(n.contextAt(t), n.stateAt(t), 'b', t)).toBe(CARRIED_GONE)
    expect(carriedWaits(n.contextAt(t), n.stateAt(t), 'c')).toBe(true)
    expect(carriedDropEvents(n.contextAt(t), n.stateAt(t), 'c', t)).toEqual([{ k: 'block.cancel', block: 'c', at: t, rule: 'ritual' }])
  })

  it('T5955: blok już odwołany „Nie będzie” rytuału (pierwsza próba tej odpowiedzi) – nic więcej do zapisania; odwołany inaczej – odmowa', () => {
    const n = new Scenario({ date: NEXT, plan: [block({ id: 'b', cat: 'inne', at: '12:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '13:00', min: 60 })] }).using('07:00', '23:59')
    const t = n.at('09:00')
    n.write([{ k: 'block.cancel', block: 'b', at: t, rule: 'ritual' }, { k: 'block.cancel', block: 'c', at: t, rule: 'user' }], t)
    const u = n.at('09:05')
    expect(carriedDropEvents(n.contextAt(u), n.stateAt(u), 'b', u)).toEqual([])
    expect(carriedDropEvents(n.contextAt(u), n.stateAt(u), 'c', u)).toBe(CARRIED_GONE)
  })

  it('T6052: zaczęty i znowu zaparkowany w nowym dniu, odwołany „Nie będzie” (pierwsza próba) – ponowienie bez odmowy; to odwołanie cofnięte – znowu odwołanie', () => {
    const n = new Scenario({ date: NEXT, plan: [block({ id: 'b', cat: 'inne', at: '12:00', min: 60 })] }).using('07:00', '23:59')
    click(n, '04:30', { a: 'park', block: 'b' })
    n.start('b', '09:00')
    click(n, '09:20', { a: 'park', block: 'b' })
    const t = n.at('09:30')
    const first = carriedDropEvents(n.contextAt(t), n.stateAt(t), 'b', t)
    expect(first).toEqual([{ k: 'block.cancel', block: 'b', at: t, rule: 'ritual' }])
    n.write([{ ...(first as Array<Record<string, unknown>>)[0]!, id: 'cancel1' }], t)
    const u = n.at('09:35')
    // The begun block cancelled leaves no `cancelledAt` (only its place on the list goes) – the retry still writes nothing more.
    expect(n.stateAt(u).facts.blocks.get('b')!.cancelledAt).toBeNull()
    expect(carriedDropEvents(n.contextAt(u), n.stateAt(u), 'b', u)).toEqual([])
    // That cancel undone („Cofnij”): the block waits on the list again – the answer cancels it again.
    const v = n.at('09:40')
    n.write([{ k: 'undo', at: v, target: 'cancel1', reason: 'user' }], v)
    const w = n.at('09:45')
    expect(carriedDropEvents(n.contextAt(w), n.stateAt(w), 'b', w)).toEqual([{ k: 'block.cancel', block: 'b', at: w, rule: 'ritual' }])
  })

  it('T6054: po tamtym odwołaniu blok znowu na liście (zaczęty jeszcze raz i zaparkowany) – ponowienie odwołuje go znowu, nie odpowiada „nic”', () => {
    const n = new Scenario({ date: NEXT, plan: [block({ id: 'b', cat: 'inne', at: '12:00', min: 60 })] }).using('07:00', '23:59')
    click(n, '04:30', { a: 'park', block: 'b' })
    n.start('b', '09:00')
    click(n, '09:20', { a: 'park', block: 'b' })
    const t = n.at('09:30')
    n.write([{ ...(carriedDropEvents(n.contextAt(t), n.stateAt(t), 'b', t) as Array<Record<string, unknown>>)[0]!, id: 'cancel1' }], t)
    // Another computer, its log not seen yet, began it again from the list and parked it (a pause of sync): its events after the cancel – back on the list.
    n.write([{ k: 'block.restart', block: 'b', at: n.at('10:00') }], n.at('10:00'), 'pcb')
    n.write([{ k: 'block.end', block: 'b', at: n.at('10:10'), done: false, rule: 'park' }], n.at('10:10'), 'pcb')
    const u = n.at('10:15')
    expect(carriedWaits(n.contextAt(u), n.stateAt(u), 'b')).toBe(true)
    expect(carriedDropEvents(n.contextAt(u), n.stateAt(u), 'b', u)).toEqual([{ k: 'block.cancel', block: 'b', at: u, rule: 'ritual' }])
  })
})

describe('D1040, D1046: przejście o 04:00 na jutrzejszą listę', () => {
  it('niezaczęty – przeniesiony z tym samym id, licznik +1, parkowany jutro; zaczęty – reszta jako blok jutra', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    click(s, '11:00', { a: 'park', block: 'b' })
    const t = s.at('23:00')
    const r = carryParked(s.contextAt(t), s.stateAt(t), null, null, NEXT)!
    expect(r.moved).toEqual(['a', 'b'])
    const source = dayFileFrom(r.source, DATE)
    const target = dayFileFrom(r.target, NEXT)
    expect(source.movedTo).toEqual({ b: NEXT })
    expect(source.restMoved).toEqual({ a: NEXT })
    const rest = target.blocks.find((x) => x.id === restBlockId(DATE, 'a'))
    expect(rest).toMatchObject({ durationMin: 40, movedFrom: DATE, moves: 1, categoryId: 'inne', restOf: 'a' })
    expect(target.blocks.find((x) => x.id === 'b')).toMatchObject({ movedFrom: DATE, moves: 1 })
    const drafts = carryParkDrafts(r, NEXT, new Set())
    expect(drafts.map((d) => [d.block, d.rule])).toEqual([
      [restBlockId(DATE, 'a'), CARRY_RULE],
      ['b', CARRY_RULE]
    ])
    // Written once: the events there already are not written again.
    expect(carryParkDrafts(r, NEXT, new Set(drafts.map((d) => d.id)))).toEqual([])
    // The day after the move: nothing more on its list (moved, the rest gone with it).
    const moved = s.contextAt(t, { gone: ['b'], restMoved: ['a'] })
    expect(parkedItems(moved, s.stateAt(t))).toEqual([])
  })

  it('T6053: reszta przenoszona dalej niezaczęta (04:00 znowu, „Przenieś na…”) i reszta reszty – dalej reszta bloku „a” (`restOf`)', () => {
    const s = new Scenario({ date: DATE, plan: plan() }).using('07:00', '23:59')
    s.start('a', '10:00')
    click(s, '10:20', { a: 'park', block: 'a' })
    const t = s.at('23:00')
    const r = carryParked(s.contextAt(t), s.stateAt(t), null, null, NEXT)!
    const rest = dayFileFrom(r.target, NEXT).blocks.find((x) => x.id === restBlockId(DATE, 'a'))!
    // On: NEXT → the day after, unstarted (its id stays, `movedFrom` the day it just left).
    const DAY3 = '2026-11-20'
    const on = dayFileFrom(moveBetweenDays(r.target, null, rest, [rest], NEXT, DAY3).target, DAY3).blocks.find((x) => x.id === rest.id)!
    expect(on).toMatchObject({ movedFrom: NEXT, restOf: 'a' })
    expect(isRestOf(on, 'a', null)).toBe(true)
    // A merely moved block of its own id – never.
    expect(isRestOf({ ...on, id: 'inny', restOf: undefined }, 'a', DATE)).toBe(false)
    // The rest of that rest (begun on DAY3, parked, moved on): still the rest of „a”.
    const again = restBlockOf({ id: on.id, info: s.stateAt(t).blocks.find((b) => b.id === 'a')!, block: on, restMin: 20, moves: on.moves }, [on], DAY3)
    expect(again).toMatchObject({ restOf: 'a', movedFrom: DAY3 })
    expect(isRestOf(again, 'a', DATE)).toBe(true)
  })

  it('T6055: reszta starszej reszty bez `restOf` (`restOf` nazywa tę resztę) – dalej reszta bloku po wyliczonym id', () => {
    const r1 = restBlockId(DATE, 'a')
    const r2 = { id: restBlockId(NEXT, r1), movedFrom: NEXT, restOf: r1 }
    expect(isRestOf(r2, 'a', DATE)).toBe(true)
    expect(isRestOf(r2, r1, null)).toBe(true)
    expect(isRestOf(r2, 'b', DATE)).toBe(false)
  })

  it('trzecie przeniesienie – „Odwołać?” na liście i w rytuale (D1046)', () => {
    const p = [{ ...block({ id: 'c', cat: 'inne', at: '10:00', min: 30 }), moves: 3 }]
    const s = new Scenario({ date: NEXT, plan: p }).using('07:00', '23:59')
    s.raw({ k: 'block.park', block: 'c', at: s.at('04:00'), rule: CARRY_RULE }, '04:00')
    expect(parkedItems(s.contextAt(s.at('09:00')), s.state('09:00'))).toMatchObject([{ id: 'c', carried: true, askCancel: true, moves: 3 }])
    expect(ritualRows(s.state('21:00'), null, [], [], p).find((r) => r.kind === 'parked')).toMatchObject({ askCancel: true })
  })
})
