/**
 * „Przesuń resztę dnia o…” (N17, D584, D672, D677, D684, D736, T2465–T2475): from the earliest selected block of a day (any kind – a begun one, a
 * session or a lecture only says where the rest starts) every block after it (D736 – `restShiftable`: flexible, fixed, protected, waiting, in the
 * background; before 1.47 only the flexible ones the push apart moves, D367) and those without an hour of their own shift by ±N minutes – rigid
 * both ways (D672, D677): every one exactly N from where the axis shows it (the breaks stay), one without an hour of its own gets one there;
 * earlier never before now nor 04:00 (one stands there, the next ones right after it). Begun, parked, cancelled blocks, sessions, lectures and
 * classes of a „zjazd” stay and one of the rest may lie on them; the buffers of decompression (N7) follow their block and are never written; a
 * group of parallel blocks goes whole. A shift that pushes work past the maximum or the approved boundary, the plan past the bedtime, blocks past
 * the day's end, or a block onto a fixed (a session, a lecture) or a protected one that stays is said (D72, D678, D684: a warning, the change is
 * written). The cases of before 1.47 where a fixed block had to stay (the warnings, the day's end) have a lecture there (it stays, it is fixed).
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { blockJson, dayRaw, type Raw } from '@shared/data/dayEdits'
import { dayContextOf, type PlanInputs } from '@shared/engine/context'
import { computeDay, type DayContext } from '@shared/engine/day'
import { atOf, idxOfLogical } from '@shared/engine/grid'
import { restTilesOf, axisStartOf, fieldsUndoOf, restOf, ruleVerdicts, shiftedDay, undoFields, type GroupDay } from '@shared/engine/groupEdit'
import { overrunOf } from '@shared/engine/rigid'
import { restOverText, restOversText, shiftedRestDay } from '@shared/engine/shiftRest'
import { horizonDay } from '@shared/engine/week'
import { plannedSpan } from '@shared/engine/blocks'
import { dayFileFrom, PLAN_MAX, type DayFile, type PlanBlock } from '@shared/model/plan'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { decompressBlockId } from '@shared/engine/decompress'
import type { SettingsChange } from '@shared/model/settings'
import { logicalMinuteOf, placeLogical } from '@shared/time/day'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday (zwykły: maximum 19:00, bedtime 22:00)
const BEFORE = '2026-10-27' // „today” for DATE as a day to come
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fixed = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { fixed: true, ...o })
/** A lecture of the layer (fixed): since D736 one of the few blocks the rest of the day never moves. */
const lecture = (id: string, at: string, min: number): PlanBlock => fixed(id, at, min, { origin: 'lecture' })
const fileOf = (date: string, plan: readonly PlanBlock[], extra: Raw = {}): Raw => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)), ...extra })

/** The day with `plan` (all of it the day's file) counted at `now`. No transition buffer unless given: the hours of the examples are exact. */
function scenario(plan: PlanBlock[], o: { date?: string; settings?: Record<string, unknown> } = {}) {
  return new Scenario({ date: o.date ?? DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0, ...o.settings } }).observe('06:30', null)
}
function dayOf(s: Scenario, now: string): GroupDay {
  const ctx = s.contextAt(s.at(now), { snapshot: { ...s.snapshot, blocks: [] } })
  return { ctx, state: computeDay(ctx) }
}
const startsOf = (raw: Raw, date = DATE) => Object.fromEntries(dayFileFrom(raw, date).blocks.map((b) => [b.id, b.startMin]))
const shownOf = (d: GroupDay, plan: readonly PlanBlock[]) => {
  const st = computeDay({ ...d.ctx, plan })
  return new Map(st.forecast.map((p) => [p.block.id, p]))
}

describe('„Przesuń resztę dnia o…” – później sztywno (D672, D736): ten blok i wszystkie po nim dokładnie o N, także stały', () => {
  // Today at 09:10: „run” runs since 09:00; a, b (75 min), c, d flexible; F fixed 12:30–13:30.
  const plan = () => [flex('run', '09:00', 30), flex('a', '10:00', 60), flex('b', '11:00', 75), fixed('F', '12:30', 60), flex('c', '13:30', 30), flex('d', '15:00', 30)]
  const today = () => dayOf(scenario(plan()).start('run', '09:00'), '09:10')

  it('„Gotowe, gdy” (D736): +30 min z zaczętego bloku – 5 bloków o 30 min (stały też, bez nakładania), zaczęty na miejscu; „Cofnij” przywraca plik dnia', () => {
    const d = today()
    // A running block's place on today's axis is now: the rest starts there.
    expect(restOf(d, ['run'], DATE)).toMatchObject({ atMin: lm('09:10'), take: ['a', 'b', 'F', 'c', 'd'] })
    const file = fileOf(DATE, plan())
    const c = shiftedRestDay(d, file, ['run'], 30, DATE)
    // b at 11:30 ends 12:45 – F with it at 13:00 (D736; before 1.47 F stayed and b lay on it); c and d 30 min later, the breaks as they were.
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('10:30'), b: lm('11:30'), F: lm('13:00'), c: lm('14:00'), d: lm('15:30') })
    expect(c.moved).toEqual(['a', 'b', 'F', 'c', 'd'])
    expect(c.over).toBeNull()
    // D701, D708: today's forecast lays each where it is written; c at its hour.
    const shown = shownOf(d, c.plan)
    const idx = (at: string) => idxOfLogical(d.state.grid, lm(at))
    expect([shown.get('b')!.from, shown.get('b')!.to, shown.get('F')!.from, shown.get('c')!.from]).toEqual([idx('11:30'), idx('12:45'), idx('13:00'), idx('14:00')])
    // „Cofnij”: the day's file as before.
    const back = undoFields(c.raw, DATE, fieldsUndoOf(file, c.raw, DATE, d.ctx.plan))
    expect(back.kept).toEqual([])
    expect(back.raw).toEqual(dayRaw(file, DATE))
  })

  it('z kilku zaznaczonych – od najwcześniejszego na osi; ze stałego – on sam i bloki po nim (D736)', () => {
    const d = today()
    expect(restOf(d, ['c', 'a'], DATE).take).toEqual(['a', 'b', 'F', 'c', 'd'])
    const fromFixed = shiftedRestDay(d, fileOf(DATE, plan()), ['F'], 15, DATE)
    expect(startsOf(fromFixed.raw)).toMatchObject({ a: lm('10:00'), b: lm('11:00'), F: lm('12:45'), c: lm('13:45'), d: lm('15:15') })
    expect(fromFixed.moved).toEqual(['F', 'c', 'd'])
  })

  it('chronione i w tle jadą (D736), sesja zostaje; blok bez własnej godziny dostaje ją (D672); grupa równoległa cała', () => {
    const p = [
      flex('a', '10:00', 60),
      flex('y', '10:00', 15, { startMin: null, anchor: 'a' }),
      flex('meal', '12:00', 30, { categoryId: 'posilek' }),
      flex('bg', '13:00', 30, { background: true }),
      { ...fixed('ses', '14:00', 60), origin: 'session' as const, categoryId: 'sesja-ny' },
      flex('r', '16:00', 60),
      flex('s', '16:00', 30, { alongside: 'r' })
    ]
    const d = dayOf(scenario(p), '08:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(c.moved).toEqual(['a', 'y', 'meal', 'bg', 'r', 's'])
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.anchor, b.alongside])).toEqual([
      ['a', lm('10:30'), null, null],
      // Where it stood (11:00, after a) + 30 – an hour of its own.
      ['y', lm('11:30'), null, null],
      ['meal', lm('12:30'), null, null],
      ['bg', lm('13:30'), null, null],
      ['ses', lm('14:00'), null, null],
      ['r', lm('16:30'), null, null],
      ['s', lm('16:30'), null, 'r']
    ])
    // It stands where a ends now.
    expect(shownOf(d, c.plan).get('y')!.from).toBe(idxOfLogical(d.state.grid, lm('11:30')))
  })

  it('nic do przesunięcia – pusto (sam wykład na końcu, dzień miniony)', () => {
    const p = [flex('a', '10:00', 60), lecture('F', '12:00', 60)]
    const d = dayOf(scenario(p), '08:00')
    expect(restOf(d, ['F'], DATE).take).toEqual([])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['F'], 30, DATE)
    expect([c.moved, c.pushed]).toEqual([[], []])
    expect(startsOf(c.raw)).toEqual({ a: lm('10:00'), F: lm('12:00') })
    expect(restOf(d, ['a'], '2026-10-29')).toEqual({ atMin: null, atIdx: null, take: [] })
    expect(shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, '2026-10-29').moved).toEqual([])
  })

  it('zawsze (ustalone ziarno; dwie kategorie z buforem przejścia, wykład i stały w środku): każdy zapisany dokładnie o N od miejsca na osi (D672, D677, D736 – stały też); ta sama kolejność', () => {
    const rnd = (seed: number) => {
      let x = seed
      return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
    }
    let jumps = 0
    let onFixed = 0
    for (let seed = 1; seed <= 120; seed++) {
      const r = rnd(seed)
      const p: PlanBlock[] = []
      let t = lm('08:00')
      for (let i = 0; i < 7; i++) {
        t += Math.floor(r() * 40)
        const min = 15 + Math.floor(r() * 60)
        // b3 a lecture (it stays), b5 fixed (it goes with the rest, D736).
        p.push({ ...flex(`b${i}`, '08:00', min, { categoryId: r() < 0.5 ? 'inne' : 'analiza', fixed: i === 3 || i === 5, ...(i === 3 ? { origin: 'lecture' as const } : {}) }), startMin: t })
        t += min
      }
      const d = dayOf(scenario(p, { settings: { transitionBufferMin: 5 } }), '08:00')
      const from = `b${Math.floor(r() * 3)}`
      const minutes = (r() < 0.5 ? 1 : -1) * (5 + Math.floor(r() * 90))
      const c = shiftedRestDay(d, fileOf(DATE, p), [from], minutes, BEFORE)
      const shown = shownOf(d, c.plan)
      const starts = startsOf(c.raw)
      const take = restOf(d, [from], BEFORE).take
      for (const id of take) {
        // Exactly N from where the axis shows it (a day to come – its plan; far from 04:00 and 03:59 here), the forecast never earlier than written.
        const axis = axisStartOf(d, id, BEFORE)!
        const now = shown.get(id)!.from
        expect(starts[id], `${seed} ${id} o N`).toBe(axis + minutes)
        expect(now, `${seed} ${id}`).toBeGreaterThanOrEqual(idxOfLogical(d.state.grid, axis + minutes))
        if (now > idxOfLogical(d.state.grid, axis + minutes)) jumps++
      }
      if (c.over?.kind === 'fixed') onFixed++
      // The rest keeps its order; the blocks that are not of it keep their hours.
      const order = take.map((id) => shown.get(id)!.from)
      expect([...order].sort((x, y) => x - y), `${seed}`).toEqual(order)
      for (const b of p) if (!take.includes(b.id)) expect(starts[b.id], `${seed} ${b.id}`).toBe(b.startMin)
    }
    // The sequence puts blocks on the lecture (said as on a fixed one) and the forecast lays them behind it (the rules are checked, not skipped).
    expect(onFixed).toBeGreaterThan(10)
    expect(jumps).toBeGreaterThan(10)
  })
})

describe('„Przesuń resztę dnia o…” – wcześniej sztywno (D677): każdy dokładnie o N, z granicą teraz / 04:00; nakładanie z ostrzeżeniem', () => {
  const plan = () => [flex('run', '09:00', 30), flex('a', '10:00', 60), flex('b', '11:00', 75), fixed('F', '12:30', 60), flex('c', '13:30', 30), flex('d', '15:00', 30)]
  const today = () => dayOf(scenario(plan()).start('run', '09:00'), '09:10')

  it('przykład spec. (D736): −45 od b – b 10:15 (na a), stały 11:45, c 12:45, d 14:15; bez ostrzeżenia', () => {
    const c = shiftedRestDay(today(), fileOf(DATE, plan()), ['b'], -45, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('10:00'), b: lm('10:15'), F: lm('11:45'), c: lm('12:45'), d: lm('14:15') })
    expect(c.moved).toEqual(['b', 'F', 'c', 'd'])
    expect(c.over).toBeNull()
  })

  it('−120 od a o 09:10: a na teraz (09:10, na trwającym), b tuż za nim; stały i c, które weszłyby na poprzedni, tuż za nim (D736 – ta sama reguła granicy); d dokładnie o 120 min', () => {
    const c = shiftedRestDay(today(), fileOf(DATE, plan()), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('09:10'), b: lm('10:10'), F: lm('11:25'), c: lm('12:25'), d: lm('13:00') })
    expect(c.moved).toEqual(['a', 'b', 'F', 'c', 'd'])
    expect(c.over).toBeNull()
  })

  it('−90 od b: b 09:30 na poprzednim (a) – dozwolone, bez ostrzeżenia (D684: tylko stały i chroniony); stały, c i d o 90 min (D736)', () => {
    const c = shiftedRestDay(today(), fileOf(DATE, plan()), ['b'], -90, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('10:00'), b: lm('09:30'), F: lm('11:00'), c: lm('12:00'), d: lm('13:30') })
    expect(c.moved).toEqual(['b', 'F', 'c', 'd'])
    expect(c.over).toBeNull()
  })

  it('na zaczęty: −60 od a o 09:10 – a na teraz, na trwającym bloku (bez ostrzeżenia, D684); b tuż za a', () => {
    const p = [flex('run', '09:00', 30), flex('a', '10:00', 60), flex('b', '11:00', 30)]
    const c = shiftedRestDay(dayOf(scenario(p).start('run', '09:00'), '09:10'), fileOf(DATE, p), ['a'], -60, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('09:10'), b: lm('10:10') })
    expect(c.over).toBeNull()
  })

  it('na chroniony (D678): „1 blok nakłada się na chroniony (12:00)” – na ten przed resztą; chroniony w reszcie jedzie z nią (D736), bez ostrzeżenia', () => {
    const p = [flex('a', '11:00', 30), flex('meal', '12:00', 30, { categoryId: 'posilek' }), flex('b', '12:45', 30)]
    const d = dayOf(scenario(p), '08:00')
    const e = shiftedRestDay(d, fileOf(DATE, p), ['b'], -30, DATE)
    expect(startsOf(e.raw)).toEqual({ a: lm('11:00'), meal: lm('12:00'), b: lm('12:15') })
    expect(e.over).toEqual({ kind: 'protected', n: 1, atMins: [lm('12:00')] })
    expect(restOverText(e.over!)).toBe('1 blok nakłada się na chroniony (12:00)')
    const l = shiftedRestDay(d, fileOf(DATE, p), ['a'], 45, DATE)
    expect(startsOf(l.raw)).toEqual({ a: lm('11:45'), meal: lm('12:45'), b: lm('13:30') })
    expect(l.over).toBeNull()
  })

  it('kolejność ostrzeżeń: stały przed chronionym; kilka – liczba mnoga', () => {
    const p = [flex('a', '10:00', 30), fixed('F', '11:00', 30), flex('meal', '12:30', 30, { categoryId: 'posilek' }), flex('x', '11:45', 30), flex('y', '13:15', 30)]
    const d = dayOf(scenario(p), '08:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['x'], -30, DATE)
    expect(startsOf(c.raw)).toMatchObject({ x: lm('11:15'), meal: lm('12:00'), y: lm('12:45') })
    // x 11:15 on F (before the rest – it stays); the meal goes with the rest (D736) – the fixed one is said.
    expect(c.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('11:00')] })
    expect(restOverText({ kind: 'protected', n: 2, atMins: [lm('12:00'), lm('13:00')] })).toBe('2 bloki nakładają się na chronione (12:00, 13:00)')
    expect(restOverText({ kind: 'fixed', n: 5, atMins: [lm('09:00'), lm('09:30')] })).toBe('5 bloków nakłada się na stałe (09:00, 09:30)')
  })

  it('nigdy później niż plan: blok, którego miejsce na osi minus N nie jest wcześniej niż jego plan, zostaje (i trzyma kolejne za sobą przy granicy)', () => {
    // a planned 09:00 not begun – at 09:20 the axis shows it now; −45: it would stand at now, later than its plan – it keeps 09:00.
    const p = [flex('a', '09:00', 30), flex('b', '10:00', 60)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:20'), fileOf(DATE, p), ['a'], -45, DATE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:00'), b: lm('09:50') })
    expect(c.moved).toEqual(['b'])
  })

  it('dzień przyszły: nie przed 04:00 – pierwszy na 04:00, kolejny tuż za nim', () => {
    const p = [flex('a', '05:00', 30), flex('b', '06:00', 30)]
    const s = scenario(p)
    // Counted the day before: no „now” in it.
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    const c = shiftedRestDay({ ctx, state: computeDay(ctx) }, fileOf(DATE, p), ['a'], -180, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('04:00'), b: lm('04:30') })
  })
})

describe('doba: 25 godzin i ostatni start 03:59 (`PLAN_MAX`)', () => {
  it('doba 25-godzinna: blok w drugiej 02:30 przesuwa się od 03:00', () => {
    const LONG = '2026-10-24'
    // D708: only a block „po bloku” stands after another on the axis – b after a, at the second 02:30 (its own hour would keep the first 02:00).
    const p = [flex('a', '01:00', 150), flex('b', '02:00', 30, { startMin: null, anchor: 'a' })]
    const d = dayOf(scenario(p, { date: LONG }), '23:00')
    const c = shiftedRestDay(d, fileOf(LONG, p), ['b'], 15, LONG)
    expect(startsOf(c.raw, LONG).b).toBe(lm('03:15'))
  })

  it('za końcem doby: najpóźniejsze starty bez nakładania, ostrzeżenie „1 blok za końcem doby (04:00)”', () => {
    const p = [flex('y', '23:00', 60), flex('z', '00:30', 60)]
    const d = dayOf(scenario(p), '08:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['y'], 240, BEFORE, () => undefined)
    expect(startsOf(c.raw)).toEqual({ y: lm('03:00'), z: PLAN_MAX })
    expect(c.over).toEqual({ kind: 'dayEnd', n: 1 })
    expect(restOverText(c.over!)).toBe('1 blok za końcem doby (04:00)')
  })
})

describe('granica (D72 – ostrzeżenie, zapis)', () => {
  it('praca po maksimum: „praca kończy się po maksimum (19:00)”', () => {
    const p = [flex('a', '17:30', 60)]
    const c = shiftedRestDay(dayOf(scenario(p), '08:00'), fileOf(DATE, p), ['a'], 60, BEFORE)
    expect(startsOf(c.raw).a).toBe(lm('18:30'))
    expect(c.over).toEqual({ kind: 'max', atMin: lm('19:00') })
    expect(restOverText(c.over!)).toBe('praca kończy się po maksimum (19:00)')
  })

  it('zatwierdzona granica dziś: „koniec pracy 17:30 – po granicy 17:00”', () => {
    const p = [flex('a', '15:30', 60)]
    const d = dayOf(scenario(p).approve('17:00', '08:00'), '09:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 60, DATE)
    expect(c.over).toMatchObject({ kind: 'boundary', atMin: lm('17:00') })
    expect(restOverText(c.over!)).toMatch(/^koniec pracy 17:\d\d – po granicy 17:00$/)
  })

  it('pora snu: „plan do 22:15 – po porze snu 22:00”; wcześniej – bez ostrzeżeń granicy; kilka dni – „ostrzeżenia w 2 dniach”', () => {
    const p = [flex('p', '21:00', 45, { categoryId: 'projekty' })]
    const d = dayOf(scenario(p), '08:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['p'], 30, BEFORE)
    expect(c.over).toEqual({ kind: 'bedtime', atMin: lm('22:00'), endMin: lm('22:15') })
    expect(restOverText(c.over!)).toBe('plan do 22:15 – po porze snu 22:00')
    expect(shiftedRestDay(d, fileOf(DATE, p), ['p'], -30, BEFORE).over).toBeNull()
    expect(restOversText([c.over!])).toBe('plan do 22:15 – po porze snu 22:00')
    expect(restOversText([c.over!, { kind: 'max', atMin: lm('19:00') }])).toBe('ostrzeżenia w 2 dniach')
  })
})

describe('bufory dekompresji (N7): idą za źródłem, nigdy nie są zapisywane ani zabierane', () => {
  // D708 p. 5: a buffer is in the day only once put in („Wstaw” – written in the day's file, yours): the cases with a buffer have it written.
  const SAT = '2026-10-31' // weekend: no sessions
  const written = (source: string, min: number): PlanBlock => ({ ...flex(decompressBlockId(SAT, source), '10:00', min), startMin: null, anchor: source, origin: 'decompress' as PlanBlock['origin'], sourceId: source, categoryId: 'regeneracja', name: 'Dekompresja' })
  function bufferDay(plan: PlanBlock[], at = placeLogical('2026-10-30', lm('12:00'))) {
    const s = new Scenario({ date: SAT, dayType: 'weekend', plan })
    const changes: SettingsChange[] = [{ id: 'c1', from: SAT, at: null, made: 1, patch: { decompress: { on: true }, transitionBufferMin: 0 } }]
    const inputs: PlanInputs = { changes, templates: [], lectures: [], series: [], routines: [] }
    const file = (blocks: readonly PlanBlock[]): DayFile => ({ ...dayFileFrom({}, SAT), dayType: 'weekend', blocks: [...blocks] })
    const ctxOf = (blocks: readonly PlanBlock[]): DayContext => dayContextOf(inputs, { date: SAT, events: [], dayFile: file(blocks), nextFile: null }, marketDay, at)
    const ctx = ctxOf(plan)
    return { day: { ctx, state: computeDay(ctx) } as GroupDay, ctxOf, changes }
  }
  /** 18 of the emotions for the whole block (D695, D696 p. 9 – a buffer of 15 min, as 4 an hour over 90 min before). */
  const meeting = (o: Partial<PlanBlock> = {}): PlanBlock => ({ ...flex('meet', '10:00', 90), costs: { head: 0, emotions: 18, senses: 0, body: 0 }, ...o })
  // D712: the regeneration put in after „meet” – a block of Regeneracja as any (a buffer of a file read as one): known by its id.
  const isBuffer = (b: PlanBlock) => b.id === decompressBlockId(SAT, 'meet')

  it('+30 od spotkania: bufor (wstawiony) idzie za nowym końcem, jego zapis bez zmian; kolejny o 30 min', () => {
    const plan = [meeting(), written('meet', 15), flex('n', '13:00', 30)]
    const { day, ctxOf } = bufferDay(plan)
    const buffer = day.ctx.plan.find(isBuffer)!
    expect(buffer).toBeDefined()
    const c = shiftedRestDay(day, fileOf(SAT, plan), ['meet'], 30, '2026-10-30')
    expect(dayFileFrom(c.raw, SAT).blocks.find(isBuffer)).toMatchObject({ startMin: null, anchor: 'meet' })
    expect(startsOf(c.raw, SAT).meet).toBe(lm('10:30'))
    const after = ctxOf(dayFileFrom(c.raw, SAT).blocks)
    const st = computeDay(after)
    const at = (id: string) => st.forecast.find((p) => p.block.id === id)!
    const buf = after.plan.find(isBuffer)!
    expect(at(buf.id).from).toBe(idxOfLogical(st.grid, lm('12:00')))
    expect(at('n').from).toBe(idxOfLogical(st.grid, lm('13:30')))
  })

  it('7. wcześniej, bufor niewstawiony: nic go nie kładzie po zapisie – kolejny dokładnie o N (D708 p. 5; przed 1.42 bufor rósł i przesuwał n na 23:40)', () => {
    const plan = [meeting({ startMin: lm('22:00'), durationMin: 110, costs: { head: 0, emotions: 24, senses: 0, body: 0 } }), flex('n', '00:00', 30)]
    const { day, ctxOf, changes } = bufferDay(plan)
    const c = shiftedRestDay(day, fileOf(SAT, plan), ['meet'], -30, '2026-10-30', undefined, changes)
    const blocks = dayFileFrom(c.raw, SAT).blocks
    const after = ctxOf(blocks)
    const st = computeDay(after)
    const n = startsOf(c.raw, SAT).n!
    expect(st.forecast.find((p) => p.block.id === 'n')!.from).toBe(idxOfLogical(st.grid, n))
    expect(after.plan.some(isBuffer)).toBe(false)
    expect(n).toBe(lm('23:30'))
    expect(c.moved).toEqual(['meet', 'n'])
  })

  it('r3-2. wcześniej o 09:50: blok zakotwiczony za buforem spotkania trzyma się końca bufora – kolejny za nim (11:50)', () => {
    // meet 10:00–11:30 with its buffer put in (15), A anchored to meet stands after the buffer (11:45–12:00), M 12:00. −40 at 09:50: meet from now.
    const plan = [meeting(), written('meet', 15), flex('A', '10:00', 15, { startMin: null, anchor: 'meet' }), flex('M', '12:00', 30)]
    const { day, changes } = bufferDay(plan, placeLogical(SAT, lm('09:50')))
    const c = shiftedRestDay(day, fileOf(SAT, plan), ['meet'], -40, SAT, undefined, changes)
    // A (its hour now, D672) stands right after the buffer as the axis showed it, M after A – as the rule of the edge has it.
    const st = startsOf(c.raw, SAT)
    expect(st).toMatchObject({ meet: lm('09:50') })
    expect(st.M!).toBeGreaterThanOrEqual(st.A! + 15)
  })

  it('r1 1.47 (T3707): „po bloku” za buforem spotkania – od miejsca, w którym rysuje go oś (za buforem): dziś w tle, w dniu przyszłym', () => {
    // meet 10:00–11:30 with its buffer put in (15, to 11:45); A „po bloku” meet stands after the buffer (11:45); n 13:00. +30 from meet: A at 11:45 + 30.
    const plan = (bg: boolean) => [meeting(), written('meet', 15), flex('A', '10:00', 20, { startMin: null, anchor: 'meet', ...(bg ? { background: true } : {}) }), flex('n', '13:00', 30)]
    // Today at 08:00, A in the background (no place in the forecast – by its plan).
    const today = bufferDay(plan(true), placeLogical(SAT, lm('08:00')))
    expect(startsOf(shiftedRestDay(today.day, fileOf(SAT, plan(true)), ['meet'], 30, SAT).raw, SAT)).toMatchObject({ meet: lm('10:30'), A: lm('12:15'), n: lm('13:30') })
    // A day to come: its plan.
    const ahead = bufferDay(plan(false))
    expect(startsOf(shiftedRestDay(ahead.day, fileOf(SAT, plan(false)), ['meet'], 30, '2026-10-30').raw, SAT)).toMatchObject({ meet: lm('10:30'), A: lm('12:15'), n: lm('13:30') })
  })

  it('−60 za stałym źródłem z buforem: blok zostaje za buforem (nie zabiera go)', () => {
    const plan = [meeting({ fixed: true }), written('meet', 15), flex('n', '13:30', 30)]
    const { day } = bufferDay(plan)
    const buffer = day.ctx.plan.find(isBuffer)!
    const bufferAt = day.state.forecast.find((p) => p.block.id === buffer.id)!
    const c = shiftedRestDay(day, fileOf(SAT, plan), ['n'], -120, '2026-10-30')
    const st = computeDay({ ...day.ctx, plan: c.plan })
    // D708: n at its new hour (11:30), on the buffer – visible, not taken (before 1.42 the axis put it behind the buffer).
    expect(st.forecast.find((p) => p.block.id === 'n')!.from).toBe(idxOfLogical(st.grid, lm('11:30')))
    expect(bufferAt.to).toBeGreaterThan(idxOfLogical(st.grid, lm('11:30')))
    expect(c.plan.some((b) => b.id === buffer.id)).toBe(true)
  })
})

describe('przegląd r1 (N17)', () => {
  /** A day to come counted the day before: no „now” in it. */
  function future(p: PlanBlock[], o: { settings?: Record<string, unknown> } = {}): GroupDay {
    const s = scenario(p, o)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('1. wcześniej (D677): zakotwiczony do przesuwanego dostaje godzinę o N wcześniej, kolejne o N', () => {
    const p = [flex('s', '10:00', 60), flex('y', '10:00', 15, { startMin: null, anchor: 's' }), flex('f', '11:15', 45), flex('g', '12:00', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['s'], -30, BEFORE)
    expect(startsOf(c.raw)).toEqual({ s: lm('09:30'), y: lm('10:30'), f: lm('10:45'), g: lm('11:30') })
    expect(c.moved).toEqual(['s', 'y', 'f', 'g'])
  })

  it('2. wcześniej: blok trwający zaczęty przed swoją godziną planu nie podnosi podłogi do niej', () => {
    // „run” planned at 13:00, begun at 09:00 (runs to 10:00): „a” at 11:00 goes to 10:00, not behind 13:00.
    const p = [flex('run', '13:00', 60), flex('a', '11:00', 30)]
    const d = dayOf(scenario(p).start('run', '09:00'), '09:10')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], -60, DATE)
    expect(startsOf(c.raw).a).toBe(lm('10:00'))
    expect(c.moved).toEqual(['a'])
  })

  it('3. grupa równoległa: zaparkowany blok obok zostaje (bez nowej godziny, poza liczbą)', () => {
    const p = [flex('r', '12:00', 60), flex('s', '12:00', 30, { alongside: 'r' }), flex('t', '14:00', 30)]
    const sc = scenario(p)
    const d = dayOf(sc.raw({ k: 'block.park', block: 's', at: sc.at('08:30'), rule: 'user' }, '08:30'), '09:00')
    expect(restOf(d, ['r'], DATE).take).toEqual(['r', 't'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['r'], 30, DATE)
    expect(c.moved).toEqual(['r', 't'])
    expect(startsOf(c.raw)).toMatchObject({ r: lm('12:30'), t: lm('14:30') })
  })

  it('4. dzień przyszły: reszta według planu – blok zaplanowany przed zaznaczonym (pokazany za stałym, za nim) zostaje', () => {
    // Z (09:30) and S (10:50) both hit F (09:45–10:55): the forecast shows Z at 10:55 and S after it – Z is planned before S, not of its rest.
    const p = [flex('z', '09:30', 60), fixed('F', '09:45', 70), flex('s', '10:50', 30)]
    const d = future(p)
    expect(restOf(d, ['s'], BEFORE).take).toEqual(['s'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['s'], 30, BEFORE)
    expect(c.moved).toEqual(['s'])
    expect(startsOf(c.raw).z).toBe(lm('09:30'))
  })

  it('5. za końcem doby: starty wstecz od 03:59 po minucie, kolejność zostaje; ostrzeżenie', () => {
    const p = [flex('y', '03:00', 30), flex('z', '03:20', 30), flex('w', '03:45', 10)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['y'], 60, BEFORE)
    expect(startsOf(c.raw)).toEqual({ y: PLAN_MAX - 2, z: PLAN_MAX - 1, w: PLAN_MAX })
    expect(c.over).toEqual({ kind: 'dayEnd', n: 3 })
  })

  it('6. blok zaczęty poza planem wyznacza początek reszty (pozycja menu nie jest wyłączona)', () => {
    const p = [flex('a', '10:00', 30), flex('b', '11:00', 30)]
    const d = dayOf(scenario(p).start('x', '09:00', { min: 30 }), '09:10')
    expect(restOf(d, ['x'], DATE).take).toEqual(['a', 'b'])
    expect(ruleVerdicts(d, ['x'], DATE).rest).toEqual({ take: 2, skipped: [] })
    const c = shiftedRestDay(d, fileOf(DATE, p), ['x'], 15, DATE)
    expect(c.moved).toEqual(['a', 'b'])
  })
})

describe('przegląd r2 (N17)', () => {
  function future(p: PlanBlock[], o: { settings?: Record<string, unknown> } = {}): GroupDay {
    const s = scenario(p, o)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }
  const shownStart = (d: GroupDay, plan: readonly PlanBlock[], id: string) => shownOf(d, plan).get(id)!.from

  it('1. wcześniej (D677): pierwszy na granicy (teraz), kolejne, które by ją przekroczyły, tuż za nim – bez nakładania; zakotwiczony z godziną', () => {
    const p = [flex('s', '10:00', 60), flex('y', '10:00', 15, { startMin: null, anchor: 's' }), flex('f', '11:15', 45)]
    const d = dayOf(scenario(p), '09:50')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['s'], -30, DATE)
    expect(startsOf(c.raw)).toEqual({ s: lm('09:50'), y: lm('10:50'), f: lm('11:05') })
    expect(shownStart(d, c.plan, 'y')).toBe(idxOfLogical(d.state.grid, lm('10:50')))
  })

  it('2. początek reszty z bloku planu już skończonego: miejsce, w którym biegł (nie godzina planu)', () => {
    const p = [flex('e', '13:00', 30), flex('a', '11:00', 30)]
    const d = dayOf(scenario(p).start('e', '08:00').end('e', '08:30'), '09:00')
    expect(restOf(d, ['e'], DATE)).toMatchObject({ atMin: lm('08:00'), take: ['a'] })
  })

  it('3. dzień przyszły (D672, D736): blok reszty, który już nakładał się na stały, o N od planu – stały też, prognoza pokazuje go obok stałego (D701); bez nowego ostrzeżenia', () => {
    // b (09:40) overlaps the fixed F (09:45–10:55): shown beside it at its hour; +15 – both 15 later, b 09:55 still on F (10:00; nothing said).
    const p = [flex('a', '08:00', 30), fixed('F', '09:45', 70), flex('b', '09:40', 30)]
    const d = future(p)
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 15, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('08:15'), F: lm('10:00'), b: lm('09:55') })
    expect(shownStart(d, c.plan, 'b')).toBe(idxOfLogical(d.state.grid, lm('09:55')))
    expect(c.moved).toEqual(['a', 'b', 'F'])
    expect(c.over).toBeNull()
  })

  it('4. wcześniej w dniu przyszłym (D677): blok nakładający się w planie też o N od planu (oś dnia przyszłego to plan)', () => {
    // b planned at 11:00 under a (10:00–11:15): a −5 – both 5 min earlier, still overlapping (no new warning).
    const p = [flex('a', '10:00', 75), flex('b', '11:00', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], -5, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:55'), b: lm('10:55') })
    expect(c.moved).toEqual(['a', 'b'])
    expect(c.over).toBeNull()
  })

  it('5. wcześniej: zaparkowany blok obok pierwszego zostaje na starej godzinie, poza grupą (jak „Przesuń o”)', () => {
    const p = [flex('r', '12:00', 60), flex('s', '12:00', 30, { alongside: 'r' }), flex('t', '14:00', 30)]
    const sc = scenario(p)
    const d = dayOf(sc.raw({ k: 'block.park', block: 's', at: sc.at('08:30'), rule: 'user' }, '08:30'), '09:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['r'], -30, DATE)
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.alongside])).toEqual([
      ['r', lm('11:30'), null],
      ['s', lm('12:00'), null],
      ['t', lm('13:30'), null]
    ])
    expect(c.moved).toEqual(['r', 't'])
  })

  it('7. nic nie przesunięte (już na 03:59) – plik bez zmian, także blok szablonu nie trafia do pliku', () => {
    const p = [flex('z', '03:59', 30)]
    const s = scenario(p)
    // The block of the snapshot (a template's): not in the day's file.
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')))
    const c = shiftedRestDay({ ctx, state: computeDay(ctx) }, null, ['z'], 15, BEFORE)
    expect(c.moved).toEqual([])
    expect(c.raw).toEqual(dayRaw(null, DATE))
  })

  it('8. dzień miniony, zaznaczony tylko blok spoza planu – „miniony”', () => {
    const d = dayOf(scenario([flex('a', '10:00', 30)]).start('x', '09:00', { min: 30 }), '09:10')
    expect(ruleVerdicts(d, ['x'], '2026-10-29').rest).toEqual({ take: 0, skipped: ['miniony'] })
  })

  it('9. kolumny: `HorizonBlock.pushable` – reguła reszty dnia (D736: chroniony, stały, w tle – też)', () => {
    const p = [flex('a', '10:00', 30), flex('m', '12:00', 30, { categoryId: 'posilek' }), fixed('F', '13:00', 30), flex('bg', '14:00', 30, { background: true })]
    const h = horizonDay(future(p).ctx, 'future')
    expect(Object.fromEntries(h.blocks.map((b) => [b.id, b.pushable === true]))).toEqual({ a: true, m: true, F: true, bg: true })
  })

  it('10. za końcem doby: cofanie od 03:59 nie stawia bloku przed wykładem (stały), który zostaje przy końcu doby', () => {
    const p = [lecture('F', '03:57', 2), flex('y', '03:00', 30), flex('z', '03:30', 20), flex('w', '03:50', 5)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['y'], 60, BEFORE)
    const st = startsOf(c.raw)
    for (const id of ['y', 'z', 'w']) expect(st[id], id).toBeGreaterThan(lm('03:57'))
    expect(st.y! <= st.z! && st.z! <= st.w!).toBe(true)
    expect(st.F).toBe(lm('03:57'))
  })
})

describe('przegląd r3 (N17)', () => {
  function future(p: PlanBlock[]): GroupDay {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('1. wykład (stały) o 03:59 i blok przesunięty za niego: start najwyżej 03:59 – blok zostaje w pliku; `onUnsettled`', () => {
    const p = [lecture('F', '03:59', 1), flex('y', '03:00', 30)]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['y'], 60, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    expect(Object.keys(st).sort()).toEqual(['F', 'y'])
    expect(st.y).toBeLessThanOrEqual(PLAN_MAX)
    // D701: y at 03:59 stands beside F (an overlap on a fixed block – allowed, D672): settled (before 1.42 the axis put it behind F – unsettled).
    expect(st.y).toBe(PLAN_MAX)
    expect(unsettled).toBe(0)
  })

  it('3. wcześniej (D677, D736): blok zaplanowany pod stałym – o N od planu, stałe też, dalej na stałym (bez nowego ostrzeżenia)', () => {
    // b planned at 09:45 under F (09:30–11:00), shown behind G (11:00–11:15) at 11:15. −15 from a: every block of the rest 15 min earlier, F and G too.
    const p = [flex('a', '08:00', 30), fixed('F', '09:30', 90), fixed('G', '11:00', 15), flex('b', '09:45', 30), flex('c', '11:45', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], -15, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('07:45'), F: lm('09:15'), G: lm('10:45'), b: lm('09:30'), c: lm('11:30') })
    expect(c.moved).toEqual(['a', 'F', 'b', 'G', 'c'])
    expect(c.over).toBeNull()
  })

  it('4. na końcu doby brakuje minut: kolejność reszty zostaje tam, gdzie się da, remis – z `onUnsettled`', () => {
    // F a lecture (fixed) at 03:57 – it stays: three blocks to lay after it in two minutes (03:58, 03:59).
    const p = [lecture('F', '03:57', 2), flex('y', '03:00', 30), flex('z', '03:30', 20), flex('w', '03:50', 5)]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['y'], 60, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    expect([st.y, st.z, st.w]).toEqual([lm('03:58'), lm('03:59'), lm('03:59')])
    expect(unsettled).toBeGreaterThan(0)
    expect(c.over).toMatchObject({ kind: 'dayEnd' })
  })

  it('5. w środku dnia o pełne N: blok na starcie wykładu (zostaje; przed D736 – chronionego) – nie cofany o minutę', () => {
    const p = [flex('a', '10:30', 30), lecture('p', '11:00', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], 30, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('11:00'), p: lm('11:00') })
  })
})

describe('przegląd r4 (N17)', () => {
  function future(p: PlanBlock[]): GroupDay {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('1. dziś późno w nocy (03:50): ogon na 03:59 nigdy przed teraz – za mało minut: `onUnsettled`', () => {
    const p = Array.from({ length: 12 }, (_, k) => flex(`b${k}`, `03:${String(51 + Math.min(k, 8)).padStart(2, '0')}`, 5))
    const d = dayOf(scenario(p), '03:50')
    let unsettled = 0
    const c = shiftedRestDay(d, fileOf(DATE, p), ['b0'], 10, DATE, () => unsettled++)
    const st = startsOf(c.raw)
    for (const b of p) expect(st[b.id], b.id).toBeGreaterThanOrEqual(lm('03:50'))
    expect(unsettled).toBeGreaterThan(0)
  })

  it('2. ogon za blokiem zakotwiczonym do głowy przed ogonem: nigdy przed nim (jego klucz – start kotwicy + długość)', () => {
    // H 02:30–02:57 with A (5 min) anchored to it; T1–T3 after. +60: H 03:30–03:57, A at 03:57 – the tail laid after A's key, not at it.
    const p = [flex('H', '02:30', 27), flex('A', '02:30', 5, { startMin: null, anchor: 'H' }), flex('T1', '03:05', 30), flex('T2', '03:35', 10), flex('T3', '03:45', 10)]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['H'], 60, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    expect(st.H).toBe(lm('03:30'))
    for (const id of ['T1', 'T2', 'T3']) expect(st[id], id).toBeGreaterThan(lm('03:57'))
    expect(unsettled).toBeGreaterThan(0)
  })

  it('3. wcześniej: trwający blok zakotwiczony do przesuwanego – nie jest reszty; zapauzowany idzie za kotwicą – kolejny o N, na nim (bez ostrzeżenia, D684)', () => {
    // Running: y anchored to s runs since 09:50 (to 10:20); s 11:00 −90 – not before it.
    const p = [flex('s', '11:00', 60), flex('y', '11:00', 30, { startMin: null, anchor: 's' })]
    const run = dayOf(scenario(p).start('y', '09:50'), '10:00')
    const yRun = run.state.forecast.find((x) => x.block.id === 'y')!
    const c = shiftedRestDay(run, fileOf(DATE, p), ['s'], -90, DATE)
    // D708: s at its new hour (now, 10:00) beside the running y – the rest is not laid behind y (before 1.42: at y's end).
    expect(shownOf(run, c.plan).get('s')!.from).toBe(idxOfLogical(run.state.grid, lm('10:00')))
    expect(yRun.to).toBeGreaterThan(idxOfLogical(run.state.grid, lm('10:00')))
    // Paused: the day shows the rest of y after its anchor – it goes with s; f behind it, not behind y's old place (12:00).
    const q = [...p, flex('f', '12:30', 30)]
    const paused = dayOf(scenario(q).start('y', '09:00').pause('y', '09:10'), '10:00')
    const e = shiftedRestDay(paused, fileOf(DATE, q), ['s'], -90, DATE)
    // s at now (10:00, the floor), y after it (11:00–11:20), f exactly 90 earlier (11:00) – on y, which goes with s: allowed, not said.
    expect(startsOf(e.raw)).toMatchObject({ s: lm('10:00'), f: lm('11:00') })
    expect(e.over).toBeNull()
  })

  it('4. później: ogon nigdy wcześniej niż przed zmianą (dwa bloki na 03:59 zostają, remis – `onUnsettled`)', () => {
    const p = [flex('x', '03:00', 30), flex('y', '03:59', 10), flex('z', '03:59', 10)]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['x'], 15, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    expect([st.y, st.z]).toEqual([PLAN_MAX, PLAN_MAX])
    expect(st.x).toBe(lm('03:15'))
    expect(unsettled).toBeGreaterThan(0)
  })
})

describe('D672, D677, D736 – sztywno: każdy blok reszty dokładnie o X od swojego miejsca na osi (scenariusze użytkownika)', () => {
  // Today at 08:00: a, b with breaks, F fixed 11:30–12:30, y without an hour of its own („po bloku” F), c, d with breaks.
  const plan = () => [
    flex('a', '09:00', 30),
    flex('b', '10:00', 60),
    fixed('F', '11:30', 60),
    flex('y', '11:30', 20, { startMin: null, anchor: 'F' }),
    flex('c', '13:30', 30),
    flex('d', '15:00', 45)
  ]

  it('scenariusz użytkownika: +45 od a – każdy blok +45 (stały F też, D736), przerwy zostają, y dostaje godzinę (miejsce + 45); bez nakładania', () => {
    const d = dayOf(scenario(plan()), '08:00')
    const file = fileOf(DATE, plan())
    // Where the axis shows each before: y right after F.
    const was = new Map(['a', 'b', 'F', 'y', 'c', 'd'].map((id) => [id, axisStartOf(d, id, DATE)!]))
    expect(was.get('y')).toBe(lm('12:30'))
    const c = shiftedRestDay(d, file, ['a'], 45, DATE)
    const blocks = dayFileFrom(c.raw, DATE).blocks
    expect(blocks.map((b) => [b.id, b.startMin, b.anchor])).toEqual([
      ['a', lm('09:45'), null],
      // b 10:45–11:45 – F with it at 12:15 (before 1.47 F stayed and b lay on it).
      ['b', lm('10:45'), null],
      ['F', lm('12:15'), null],
      ['y', lm('13:15'), null],
      ['c', lm('14:15'), null],
      ['d', lm('15:45'), null]
    ])
    // Every block exactly 45 later than the axis showed it – the breaks between them the same.
    for (const [id, at] of was) expect(startsOf(c.raw)[id], id).toBe(at + 45)
    expect(c.moved).toEqual(['a', 'b', 'F', 'y', 'c', 'd'])
    expect(c.over).toBeNull()
    // „Cofnij”: the day's file as before (y „po bloku” F again).
    const back = undoFields(c.raw, DATE, fieldsUndoOf(file, c.raw, DATE, d.ctx.plan))
    expect(back.kept).toEqual([])
    expect(back.raw).toEqual(dayRaw(file, DATE))
  })

  it('dzień przyszły: od planu – ten sam wynik; ze stałego F – on sam (D736), y (bez własnej godziny) i dalsze', () => {
    const s = scenario(plan())
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    const d: GroupDay = { ctx, state: computeDay(ctx) }
    expect(startsOf(shiftedRestDay(d, fileOf(DATE, plan()), ['a'], 45, BEFORE).raw)).toEqual({ a: lm('09:45'), b: lm('10:45'), F: lm('12:15'), y: lm('13:15'), c: lm('14:15'), d: lm('15:45') })
    const fromF = shiftedRestDay(d, fileOf(DATE, plan()), ['F'], 15, BEFORE)
    expect(startsOf(fromF.raw)).toEqual({ a: lm('09:00'), b: lm('10:00'), F: lm('11:45'), y: lm('12:45'), c: lm('13:45'), d: lm('15:15') })
    expect(fromF.moved).toEqual(['F', 'y', 'c', 'd'])
    expect(fromF.over).toBeNull()
    const only = [fixed('F', '11:30', 60), flex('y', '11:30', 20, { startMin: null, anchor: 'F' })]
    const o = scenario(only)
    const octx = o.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...o.snapshot, blocks: [] } })
    expect(ruleVerdicts({ ctx: octx, state: computeDay(octx) }, ['F'], BEFORE).rest).toEqual({ take: 2, skipped: [] })
  })

  it('scenariusz użytkownika – wcześniej (D677, D736): −45 od a o 09:20 – a zostaje (nie później niż plan), b przycięty do granicy tuż za a, stały F i y (z godziną) tuż za poprzednim, c i d dokładnie −45', () => {
    const d = dayOf(scenario(plan()), '09:20')
    const file = fileOf(DATE, plan())
    const was = new Map(['b', 'y', 'c', 'd'].map((id) => [id, axisStartOf(d, id, DATE)!]))
    const c = shiftedRestDay(d, file, ['a'], -45, DATE)
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.anchor])).toEqual([
      // a's place on the axis is now (09:20, due): 45 earlier is before now – at now it would be later than its plan, so it keeps 09:00.
      ['a', lm('09:00'), null],
      // b would be 09:15 – before now and a's place: right after a (09:50).
      ['b', lm('09:50'), null],
      // F would be 10:45 – on b (to 10:50): right after it, as the next ones at the floor (D677, the same rule for a fixed block – D736).
      ['F', lm('10:50'), null],
      // y without an hour of its own: 12:30 − 45 = 11:45 – on F (to 11:50): right after it, an hour of its own.
      ['y', lm('11:50'), null],
      ['c', lm('12:45'), null],
      ['d', lm('14:15'), null]
    ])
    // The breaks between c and d stay (each exactly 45 earlier).
    for (const id of ['c', 'd']) expect(startsOf(c.raw)[id], id).toBe(was.get(id)! - 45)
    expect(c.moved).toEqual(['b', 'F', 'y', 'c', 'd'])
    expect(c.over).toBeNull()
    const back = undoFields(c.raw, DATE, fieldsUndoOf(file, c.raw, DATE, d.ctx.plan))
    expect(back.kept).toEqual([])
    expect(back.raw).toEqual(dayRaw(file, DATE))
  })

  it('kolumny: blok bez własnej godziny (elastyczny, z przodu) też się przesuwa, stały też (D736) – `HorizonBlock.pushable`', () => {
    const s = scenario(plan())
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    const h = horizonDay(ctx, 'future')
    expect(Object.fromEntries(h.blocks.map((b) => [b.id, b.pushable === true]))).toMatchObject({ y: true, F: true, a: true })
  })

  it('grupa równoległa, której pierwszy blok jest bez własnej godziny: jedzie cała, pierwszy dostaje godzinę', () => {
    const p = [flex('a', '10:00', 60), flex('r', '10:00', 30, { startMin: null, anchor: 'a' }), flex('s', '11:00', 20, { alongside: 'r' })]
    const d = dayOf(scenario(p), '08:00')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.anchor, b.alongside])).toEqual([
      ['a', lm('10:30'), null, null],
      ['r', lm('11:30'), null, null],
      ['s', lm('11:30'), null, 'r']
    ])
    expect(c.moved).toEqual(['a', 'r', 's'])
  })

  it('ostrzeżenie: jedno w linii – za końcem doby przed stałym, stały przed maksimum; liczba i godziny stałych', () => {
    // The evening of the E2E with F a lecture (fixed, it stays – D736): b 19:30–20:45 on F 20:30, the work past the maximum (19:00) too – the fixed block is said.
    const p = [flex('a', '18:00', 60), flex('b', '19:00', 75), lecture('F', '20:30', 60), flex('c', '21:30', 30), flex('d', '23:00', 30)]
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    const c = shiftedRestDay({ ctx, state: computeDay(ctx) }, fileOf(DATE, p), ['a'], 30, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('18:30'), b: lm('19:30'), F: lm('20:30'), c: lm('22:00'), d: lm('23:30') })
    expect(c.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('20:30')] })
    // Past the day's end first (the blocks would leave the day): y on G (03:20) and both past 04:00 – the day's end is said.
    const q = [flex('y', '02:00', 60), lecture('G', '03:20', 10), flex('z', '03:35', 20)]
    const o = scenario(q)
    const octx = o.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...o.snapshot, blocks: [] } })
    expect(shiftedRestDay({ ctx: octx, state: computeDay(octx) }, fileOf(DATE, q), ['y'], 30, BEFORE).over).toMatchObject({ kind: 'dayEnd' })
    expect(restOverText({ kind: 'fixed', n: 2, atMins: [lm('12:30'), lm('15:00')] })).toBe('2 bloki nakładają się na stałe (12:30, 15:00)')
    expect(restOverText({ kind: 'fixed', n: 5, atMins: [lm('12:30')] })).toBe('5 bloków nakłada się na stały (12:30)')
  })
})

describe('przegląd 1.39.0 r1 (D678): ostrzeżenie o nakładaniu', () => {
  const future = (p: PlanBlock[]): GroupDay => {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('1. chroniony „po bloku” reszty jedzie z resztą i dostaje godzinę (D736, D672) – bez fałszywego ostrzeżenia', () => {
    // A 10:00–11:00, the meal P after A (11:00–11:30, protected – of the rest since D736: an hour of its own where it stood ± N), B 11:30.
    const p = [flex('A', '10:00', 60), flex('P', '10:00', 30, { categoryId: 'posilek', startMin: null, anchor: 'A' }), flex('B', '11:30', 30)]
    const d = future(p)
    expect(restOf(d, ['A'], BEFORE).take).toEqual(['A', 'P', 'B'])
    const l = shiftedRestDay(d, fileOf(DATE, p), ['A'], 30, BEFORE)
    expect(startsOf(l.raw)).toEqual({ A: lm('10:30'), P: lm('11:30'), B: lm('12:00') })
    expect(l.over).toBeNull()
    const e = shiftedRestDay(d, fileOf(DATE, p), ['A'], -30, BEFORE)
    expect(startsOf(e.raw)).toEqual({ A: lm('09:30'), P: lm('10:30'), B: lm('11:00') })
    expect(e.over).toBeNull()
  })

  it('2. nowe nakładanie przy zdjętym innym (ta sama liczba) – ostrzeżenie o nowym: liczba i godzina z nowych par', () => {
    // F and G lectures (fixed, they stay – D736). a 09:45 lies on F (10:00–10:30); −30: a 09:15 leaves F, c 11:20 → 10:50 lies on G (10:45–11:00).
    const p = [flex('a', '09:45', 30), lecture('F', '10:00', 30), lecture('G', '10:45', 15), flex('c', '11:20', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], -30, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:15'), F: lm('10:00'), G: lm('10:45'), c: lm('10:50') })
    expect(c.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('10:45')] })
  })
})

describe('T1720 – pozycja „Przesuń resztę dnia o…” według silnika (`ruleVerdicts`)', () => {
  it('ile bloków przesunie z zaznaczonych (D736: stały też); nic – 0; dzień miniony – „miniony”', () => {
    const p = [flex('a', '10:00', 60), flex('b', '11:00', 60), fixed('F', '12:00', 60), lecture('L', '13:30', 60)]
    const d = dayOf(scenario(p), '08:00')
    expect(ruleVerdicts(d, ['a'], DATE).rest).toEqual({ take: 3, skipped: [] })
    expect(ruleVerdicts(d, ['F'], DATE).rest).toEqual({ take: 1, skipped: [] })
    expect(ruleVerdicts(d, ['L'], DATE).rest).toEqual({ take: 0, skipped: [] })
    expect(ruleVerdicts(d, ['a', 'b'], '2026-10-29').rest).toEqual({ take: 0, skipped: ['miniony', 'miniony'] })
  })
})

describe('D736 – reszta dnia przesuwa każdy blok (stały, chroniony, w tle, czekający, „po bloku”); zostają sesje, wykłady, zajęcia zjazdu, zaczęte i zdjęte', () => {
  // Today at 09:10: „run” runs since 09:00; a, b (75 min), c, d flexible; F fixed 12:30–13:30 (the example of the spec).
  const plan = () => [flex('run', '09:00', 30), flex('a', '10:00', 60), flex('b', '11:00', 75), fixed('F', '12:30', 60), flex('c', '13:30', 30), flex('d', '15:00', 30)]
  const today = () => dayOf(scenario(plan()).start('run', '09:00'), '09:10')
  /** A user's sleep: a protected life block of the kind „inne” (T3715) – here 23:00 for 8 h, past midnight and past the day's end (04:00). */
  const SLEEP = { categories: { sen: { ...DEFAULT_SETTINGS.categories.posilek!, kind: 'other', name: 'Sen' } } }

  it('stały +30 z trwającego: jedzie z resztą o dokładnie 30 min (przerwy zostają), dalej stały; bez ostrzeżenia o nakładaniu', () => {
    const d = today()
    expect(restOf(d, ['run'], DATE).take).toEqual(['a', 'b', 'F', 'c', 'd'])
    const c = shiftedRestDay(d, fileOf(DATE, plan()), ['run'], 30, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('10:30'), b: lm('11:30'), F: lm('13:00'), c: lm('14:00'), d: lm('15:30') })
    expect(c.moved).toEqual(['a', 'b', 'F', 'c', 'd'])
    expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'F')?.fixed).toBe(true)
    expect(c.over).toBeNull()
    // The example of the spec with a lecture in place of F: it stays, b lies on it – said as on a fixed block (as before D736).
    const lec = plan().map((b) => (b.id === 'F' ? { ...b, origin: 'lecture' as const } : b))
    const l = shiftedRestDay(dayOf(scenario(lec).start('run', '09:00'), '09:10'), fileOf(DATE, lec), ['run'], 30, DATE)
    expect(startsOf(l.raw)).toEqual({ run: lm('09:00'), a: lm('10:30'), b: lm('11:30'), F: lm('12:30'), c: lm('14:00'), d: lm('15:30') })
    expect(l.moved).toEqual(['a', 'b', 'c', 'd'])
    expect(restOverText(l.over!)).toBe('1 blok nakłada się na stały (12:30)')
  })

  it('stały −30: też o 30 wcześniej; zaznaczony stały – on sam i reszta po nim', () => {
    const c = shiftedRestDay(today(), fileOf(DATE, plan()), ['a'], -30, DATE)
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('09:30'), b: lm('10:30'), F: lm('12:00'), c: lm('13:00'), d: lm('14:30') })
    expect(c.moved).toEqual(['a', 'b', 'F', 'c', 'd'])
    expect(c.over).toBeNull()
    const f = shiftedRestDay(today(), fileOf(DATE, plan()), ['F'], -30, DATE)
    // F 12:00 lies on b (before the rest, flexible) – allowed, not said (D684).
    expect(startsOf(f.raw)).toEqual({ run: lm('09:00'), a: lm('10:00'), b: lm('11:00'), F: lm('12:00'), c: lm('13:00'), d: lm('14:30') })
    expect(f.moved).toEqual(['F', 'c', 'd'])
    expect(f.over).toBeNull()
  })

  it('chronione (posiłek, regeneracja) i w tle jadą o N; czekający na „Zacznij” (blok sesji) zostaje (T3706)', () => {
    const p = [
      flex('a', '10:00', 60),
      flex('meal', '12:00', 30, { categoryId: 'posilek' }),
      flex('regen', '13:00', 30, { categoryId: 'regeneracja' }),
      flex('bg', '14:00', 30, { background: true }),
      // A block of a category of the kind „sesja”, fixed and yours: it waits for „Zacznij” (`waits`) – a trading session, it never moves.
      fixed('wait', '15:00', 60, { categoryId: 'sesja' })
    ]
    const d = dayOf(scenario(p), '08:00')
    expect(d.state.blocks.find((b) => b.id === 'wait')?.waits).toBe(true)
    const later = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(startsOf(later.raw)).toEqual({ a: lm('10:30'), meal: lm('12:30'), regen: lm('13:30'), bg: lm('14:30'), wait: lm('15:00') })
    expect(later.moved).toEqual(['a', 'meal', 'regen', 'bg'])
    expect(later.over).toBeNull()
    const earlier = shiftedRestDay(d, fileOf(DATE, p), ['a'], -30, DATE)
    expect(startsOf(earlier.raw)).toEqual({ a: lm('09:30'), meal: lm('11:30'), regen: lm('12:30'), bg: lm('13:30'), wait: lm('15:00') })
    expect(earlier.over).toBeNull()
  })

  it('sen przez północ i koniec doby: jeden wpis w pliku swojego dnia, o N; daleko później – najwyżej 03:59, bez dubla i bez ostrzeżenia o porze snu', () => {
    // a – a request at home (life, not protected, no work): before the bedtime (22:00) after the shift as well.
    const p = [flex('a', '20:00', 30, { categoryId: 'prosby' }), flex('sleep', '23:00', 480, { categoryId: 'sen' })]
    const d = dayOf(scenario(p, { settings: SLEEP }), '08:00')
    expect(d.state.blocks.find((b) => b.id === 'sleep')?.protectedLife).toBe(true)
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    const sleeps = (r: Raw) => dayFileFrom(r, DATE).blocks.filter((b) => b.id === 'sleep')
    expect(sleeps(c.raw)).toHaveLength(1)
    expect(startsOf(c.raw)).toEqual({ a: lm('20:30'), sleep: lm('23:30') })
    expect(c.moved).toEqual(['a', 'sleep'])
    // The day's forecast: the sleep 23:30 – 07:30 of the next morning, in one piece (its length as planned).
    const shown = shownOf(d, c.plan).get('sleep')!
    expect([shown.from, shown.to - shown.from]).toEqual([idxOfLogical(d.state.grid, lm('23:30')), 480])
    // A sleep past the bedtime by nature: its end is no „plan do … po porze snu” (no warning the rest of before had not).
    expect(c.over).toBeNull()
    expect(shiftedRestDay(d, fileOf(DATE, p), ['a'], -30, DATE).over).toBeNull()
    // Far later: never past 03:59 (a later start would leave the day's file) – one entry still, the order kept.
    const far = shiftedRestDay(d, fileOf(DATE, p), ['a'], 300, DATE, () => undefined)
    expect(sleeps(far.raw)).toHaveLength(1)
    expect(startsOf(far.raw)).toEqual({ a: lm('01:00'), sleep: PLAN_MAX })
  })

  it('zostają: sesja, wykład, zajęcia zjazdu, blok zaczęty (zapauzowany), zaparkowany i odwołany', () => {
    const p = [
      flex('a', '10:00', 30),
      fixed('ses', '11:00', 60, { origin: 'session', categoryId: 'sesja' }),
      fixed('lec', '12:30', 60, { origin: 'lecture' }),
      fixed('zj', '14:00', 60, { origin: 'zjazd' }),
      flex('begun', '15:30', 30),
      flex('parked', '16:30', 30),
      flex('gone', '17:30', 30),
      flex('z', '18:30', 30),
      flex('meal', '19:30', 30, { categoryId: 'posilek' })
    ]
    const sc = scenario(p).start('begun', '08:00').pause('begun', '08:05')
    sc.raw({ k: 'block.park', block: 'parked', at: sc.at('08:10'), rule: 'user' }, '08:10')
    sc.raw({ k: 'block.cancel', block: 'gone', at: sc.at('08:15'), rule: 'user' }, '08:15')
    const d = dayOf(sc, '08:30')
    expect(restOf(d, ['a'], DATE).take).toEqual(['a', 'z', 'meal'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(startsOf(c.raw)).toEqual({ a: lm('10:30'), ses: lm('11:00'), lec: lm('12:30'), zj: lm('14:00'), begun: lm('15:30'), parked: lm('16:30'), gone: lm('17:30'), z: lm('19:00'), meal: lm('20:00') })
    expect(c.moved).toEqual(['a', 'z', 'meal'])
    // A block of the rest lying on a session or a lecture – the warning of a fixed block, as before (D678; no new words).
    const e = shiftedRestDay(d, fileOf(DATE, p), ['a'], 45, DATE)
    expect(e.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('11:00')] })
  })

  it('D739 p. 2 (odbiór 1.47.0-PR.2): wykład kategorii „Wykład online (nagrywanie)” (zaczyna się w tle) – blok reszty na nim: ostrzeżenie jak przy stałym; zwykły blok w tle – bez', () => {
    const s = (p: PlanBlock[]) => {
      const sc = scenario(p)
      const ctx = sc.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...sc.snapshot, blocks: [] } })
      return { ctx, state: computeDay(ctx) } satisfies GroupDay
    }
    for (const lec of [flex('wy', '14:00', 60, { categoryId: 'wyklad' }), fixed('wy', '14:00', 60, { categoryId: 'wyklad', origin: 'lecture' })]) {
      const p = [flex('a', '13:00', 60), lec]
      const c = shiftedRestDay(s(p), fileOf(DATE, p), ['a'], 45, BEFORE)
      expect(startsOf(c.raw), lec.origin).toEqual({ a: lm('13:45'), wy: lm('14:00') })
      expect(c.over, lec.origin).toEqual({ kind: 'fixed', n: 1, atMins: [lm('14:00')] })
      expect(restOverText(c.over!)).toBe('1 blok nakłada się na stały (14:00)')
      // Today the same.
      expect(shiftedRestDay(dayOf(scenario(p), '08:00'), fileOf(DATE, p), ['a'], 45, DATE).over, lec.origin).toEqual({ kind: 'fixed', n: 1, atMins: [lm('14:00')] })
    }
    // A flexible block planned in the background moves with the rest and is no block that stays: lying beside it is no overlap (as before).
    const q = [flex('a', '13:00', 60), flex('b', '15:00', 60), flex('m', '14:00', 60, { background: true })]
    expect(shiftedRestDay(s(q), fileOf(DATE, q), ['b'], -45, BEFORE).over).toBeNull()
  })

  it('w tle przy granicy „Wcześniej” stoi najwyżej na niej, ale nie trzyma kolejnych za sobą (nie zajmuje pierwszego planu)', () => {
    const p = [flex('run', '09:00', 30), flex('a', '10:00', 60), flex('m', '10:00', 60, { background: true }), flex('b', '11:00', 30)]
    const d = dayOf(scenario(p).start('run', '09:00'), '09:10')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], -120, DATE)
    // a at now (09:10), m in the background at now too (not before it), b right after a (10:10) – not behind m.
    expect(startsOf(c.raw)).toEqual({ run: lm('09:00'), a: lm('09:10'), m: lm('09:10'), b: lm('10:10') })
  })

  it('„Nachodzi na „X” · Przesuń resztę o N min”: także na stały; przycisk przesuwa też stały za blokiem', () => {
    // a 09:00 (60) begun late at 09:20 – runs to 10:20: onto the flexible b (10:00), the fixed F after it (11:00).
    const p = [flex('a', '09:00', 60), flex('b', '10:00', 30), fixed('F', '11:00', 60), flex('c', '12:30', 30)]
    const d = dayOf(scenario(p).start('a', '09:20'), '09:30')
    const o = overrunOf(d.state)
    expect(o).toEqual({ block: 'a', onto: 'b', minutes: 20 })
    const c = shiftedRestDay(d, fileOf(DATE, p), [o!.onto], o!.minutes, DATE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:00'), b: lm('10:20'), F: lm('11:20'), c: lm('12:50') })
    // Running straight into a fixed block: the line names it, its button moves it and the rest.
    const q = [flex('a', '09:00', 60), fixed('F', '10:00', 60), flex('c', '11:30', 30)]
    const e = dayOf(scenario(q).start('a', '09:20'), '09:30')
    expect(overrunOf(e.state)).toEqual({ block: 'a', onto: 'F', minutes: 20 })
    const f = shiftedRestDay(e, fileOf(DATE, q), ['F'], 20, DATE)
    expect(startsOf(f.raw)).toEqual({ a: lm('09:00'), F: lm('10:20'), c: lm('11:50') })
  })

  it('kolumny i menu: blok stały, chroniony i w tle – `HorizonBlock.pushable`; sesja (też czekający blok sesji, T3706), wykład, zjazd – nie; sam stały włącza pozycję', () => {
    const p = [
      flex('a', '10:00', 30),
      flex('m', '12:00', 30, { categoryId: 'posilek' }),
      fixed('F', '13:00', 30),
      flex('bg', '14:00', 30, { background: true }),
      fixed('wait', '15:00', 60, { categoryId: 'sesja' }),
      fixed('ses', '16:30', 60, { origin: 'session', categoryId: 'sesja' }),
      fixed('lec', '18:00', 60, { origin: 'lecture' }),
      fixed('zj', '19:30', 60, { origin: 'zjazd' })
    ]
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    const h = horizonDay(ctx, 'future')
    expect(Object.fromEntries(h.blocks.map((b) => [b.id, b.pushable === true]))).toEqual({ a: true, m: true, F: true, bg: true, wait: false, ses: false, lec: false, zj: false })
    // The menu of the columns on these flags (`restLeftIn`): `tests/web/group-menu.test.ts`. The engine's verdict (the menu of „Dziś”): from F – F, bg.
    const day: GroupDay = { ctx, state: computeDay(ctx) }
    expect(ruleVerdicts(day, ['F'], BEFORE).rest).toEqual({ take: 2, skipped: [] })
    expect(ruleVerdicts(day, ['lec'], BEFORE).rest).toEqual({ take: 0, skipped: [] })
  })
})

describe('przegląd 1.47.0 r1 (D736, T3705–T3711)', () => {
  const future = (p: PlanBlock[], o: { settings?: Record<string, unknown> } = {}): GroupDay => {
    const s = scenario(p, o)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('1. dziś blok w tle, którego plan już minął (także stały porzucony przez prognozę), niezaczęty – jedzie jak każdy niezaczęty (T6241 zastępuje T3705, D736); w tle nadchodzący jedzie', () => {
    // Now 14:00: X ran 09:00–10:00; R in the background 11:00–11:45 and Fb (fixed, in the background) 10:30–11:00 never begun; S in the background 13:30–15:00; Z 16:00.
    // The axis draws R and Fb at their plan's place (dimmed – passed, not begun): the rest moves them from there.
    const p = [flex('X', '09:00', 60), flex('R', '11:00', 45, { background: true }), fixed('Fb', '10:30', 30, { background: true }), flex('S', '13:30', 90, { background: true }), flex('Z', '16:00', 30)]
    const d = dayOf(scenario(p).ran('X', '09:00', '10:00'), '14:00')
    expect(restOf(d, ['X'], DATE).take).toEqual(['Fb', 'R', 'S', 'Z'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['X'], 180, DATE)
    expect(startsOf(c.raw)).toEqual({ X: lm('09:00'), R: lm('14:00'), Fb: lm('13:30'), S: lm('16:30'), Z: lm('19:00') })
  })

  it('2. zostają też: Twój blok sesji (czekający na „Zacznij” i elastyczny), blok kategorii „wykład”, „Dojazd, zajęcia stacjonarne” w zwykły dzień (dojazd i „Zajęcia”, D738), sesja obok przesuwanego bloku (D737, T3706)', () => {
    const p = [
      flex('a', '09:00', 30),
      fixed('w', '10:00', 60, { categoryId: 'sesja' }),
      flex('s2', '11:30', 30, { categoryId: 'sesja' }),
      flex('wy', '12:30', 60, { categoryId: 'wyklad' }),
      flex('dj', '14:00', 30, { categoryId: 'dojazd', variantId: 'dojazd' }),
      flex('zaj', '14:30', 90, { categoryId: 'dojazd', variantId: 'zajecia' }),
      flex('r', '17:00', 60),
      flex('rs', '17:00', 30, { categoryId: 'sesja', alongside: 'r' }),
      flex('z', '18:30', 30)
    ]
    const d = dayOf(scenario(p), '08:00')
    expect(restOf(d, ['a'], DATE).take).toEqual(['a', 'r', 'z'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.alongside])).toEqual([
      ['a', lm('09:30'), null],
      ['w', lm('10:00'), null],
      ['s2', lm('11:30'), null],
      ['wy', lm('12:30'), null],
      ['dj', lm('14:00'), null],
      ['zaj', lm('14:30'), null],
      ['r', lm('17:30'), null],
      // The session beside r stays at its hour, out of the group (as „Przesuń o” leaves a block of a group).
      ['rs', lm('17:00'), null],
      ['z', lm('19:00'), null]
    ])
    // Running straight into your session block: no line „Nachodzi na” (its button would not move it).
    const q = [flex('x', '09:00', 60), fixed('w', '10:00', 60, { categoryId: 'sesja' })]
    expect(overrunOf(dayOf(scenario(q).start('x', '09:20'), '09:30').state)).toBeNull()
  })

  it('2. zajęcia zdalne zostają w dzień zjazdu (D359) i w każdy inny (D739, T3718)', () => {
    const p = [flex('a', '09:00', 30), flex('zz', '10:00', 90, { categoryId: 'zajecia-zdalne' })]
    const zjazd = new Scenario({ date: DATE, dayType: 'zjazd-zdalny', plan: p, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
    const onZjazd = shiftedRestDay(dayOf(zjazd, '08:00'), fileOf(DATE, p, { dayType: 'zjazd-zdalny' }), ['a'], 30, DATE)
    expect(startsOf(onZjazd.raw)).toEqual({ a: lm('09:30'), zz: lm('10:00') })
    const plain = shiftedRestDay(dayOf(scenario(p), '08:00'), fileOf(DATE, p), ['a'], 30, DATE)
    expect(startsOf(plain.raw)).toEqual({ a: lm('09:30'), zz: lm('10:00') })
  })

  it('4. ogon na 03:59, którego pierwszy jest w tle (bez miejsca w prognozie): nigdy przed wykładem, który zostaje przy końcu doby – `onUnsettled` (T3708)', () => {
    const p = [lecture('L', '03:57', 2), flex('m', '03:00', 10, { background: true }), flex('y', '03:10', 10), flex('z', '03:20', 10)]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['m'], 60, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    for (const id of ['m', 'y', 'z']) expect(st[id], id).toBeGreaterThan(lm('03:57'))
    expect(st.L).toBe(lm('03:57'))
    expect(unsettled).toBeGreaterThan(0)
  })

  it('5. kolumny dziś: `pushable` dla bloku, który reszta weźmie – także niezaczęty w tle po planie i stały porzucony przez prognozę (T3709; T6241 zastępuje T3705)', () => {
    const p = [flex('R', '11:00', 45, { background: true }), fixed('F', '10:00', 60), flex('S', '13:30', 90, { background: true }), flex('Z', '16:00', 30)]
    const d = dayOf(scenario(p), '14:00')
    const h = horizonDay(d.ctx, 'today')
    expect(Object.fromEntries(h.blocks.map((b) => [b.id, b.pushable === true]))).toEqual({ R: true, F: true, S: true, Z: true })
    // One rule with „Dziś” (`restIn`): from F (10:00, never begun) the rest takes every one of them.
    expect(restOf(d, ['F'], DATE).take).toEqual(['F', 'R', 'S', 'Z'])
  })

  it('6. koniec doby i pora snu: bez snu, posiłku i regeneracji reszty – chroniona kategoria inna niż życie liczy się (T3715, wcześniej T3710)', () => {
    // „Projekty” protected by you: its block after the bedtime is said; a regeneration after it – not.
    const p = [flex('p', '21:00', 45, { categoryId: 'projekty' })]
    const c = shiftedRestDay(future(p, { settings: { categories: { projekty: { protected: true } } } }), fileOf(DATE, p), ['p'], 30, BEFORE)
    expect(c.over).toEqual({ kind: 'bedtime', atMin: lm('22:00'), endMin: lm('22:15') })
    const q = [flex('g', '21:45', 30, { categoryId: 'regeneracja' })]
    expect(shiftedRestDay(future(q), fileOf(DATE, q), ['g'], 30, BEFORE).over).toBeNull()
  })

  it('7. bufor dekompresji i regeneracja wstawiona po bloku z własną godziną (zmieniony bufor, zdjęta kotwica) jadą o N razem ze swoim blokiem (T3713, zastępuje T3711)', () => {
    const p = [
      flex('meet', '10:00', 60),
      flex(decompressBlockId(DATE, 'meet'), '11:00', 15, { categoryId: 'regeneracja' }),
      flex('dz', '12:00', 15, { categoryId: 'regeneracja', origin: 'decompress', sourceId: 'meet' }),
      flex('n', '13:00', 30)
    ]
    const d = future(p)
    expect(d.state.blocks.find((b) => b.id === decompressBlockId(DATE, 'meet'))?.restAfter).toBe(true)
    expect(d.state.blocks.find((b) => b.id === 'dz')?.decompress).toBeDefined()
    expect(restOf(d, ['meet'], BEFORE).take).toEqual(['meet', decompressBlockId(DATE, 'meet'), 'dz', 'n'])
    const c = shiftedRestDay(d, fileOf(DATE, p), ['meet'], 30, BEFORE)
    // Each 30 later with meet – the breaks stay, nothing of the rest lies on them (no „nakłada się na chroniony”).
    expect(startsOf(c.raw)).toEqual({ meet: lm('10:30'), [decompressBlockId(DATE, 'meet')]: lm('11:30'), dz: lm('12:30'), n: lm('13:30') })
    expect(c.over).toBeNull()
  })
})

describe('przegląd 1.47.0 r2 (D736–D738, T3713–T3717)', () => {
  const future = (p: PlanBlock[], o: { date?: string; before?: string; settings?: Record<string, unknown>; dayType?: 'zjazd-stacjonarny' } = {}): GroupDay => {
    const date = o.date ?? DATE
    const s = new Scenario({ date, plan: p, wake: '06:30', ...(o.dayType ? { dayType: o.dayType } : {}), settings: { transitionBufferMin: 0, ...o.settings } }).observe('06:30', null)
    const ctx = s.contextAt(placeLogical(o.before ?? BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }
  /** The regeneration put in after `source` (D712 – a buffer of decompression of before 1.42 read so): „po bloku” it, `min` long. */
  const buffer = (source: string, min: number, date = DATE): PlanBlock => flex(decompressBlockId(date, source), '10:00', min, { startMin: null, anchor: source, categoryId: 'regeneracja' })

  it('1. „Wcześniej” – blok „po bloku” za buforem: „nigdy później niż plan” liczy od miejsca za buforem (T3714)', () => {
    // meet 10:00–11:30, its buffer to 11:45, A after meet stands at 11:45; −5 from A: A 11:40 (before: it kept 11:45 – its plan was 11:30).
    const p = [flex('meet', '10:00', 90), buffer('meet', 15), flex('A', '10:00', 20, { startMin: null, anchor: 'meet' }), flex('n', '13:00', 30)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['A'], -5, BEFORE)
    expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'A')).toMatchObject({ startMin: lm('11:40'), anchor: null })
    expect(startsOf(c.raw).n).toBe(lm('12:55'))
  })

  it('1. „Później” na końcu doby – blok „po bloku” za buforem nigdy wcześniej, niż stał (za buforem), T3714', () => {
    // meet 02:00–03:42, its buffer to 03:57, A after meet at 03:57 (1 min), B–E at 03:59. +2 from A: all at 03:59 – laid back, A not before 03:57.
    const p = [flex('meet', '02:00', 102), buffer('meet', 15), flex('A', '02:00', 1, { startMin: null, anchor: 'meet' }), ...['B', 'C', 'D', 'E'].map((id) => flex(id, '03:59', 1))]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['A'], 2, BEFORE, () => undefined)
    expect(startsOf(c.raw).A).toBe(lm('03:57'))
  })

  it('3. koniec doby i pora snu: rutyna i Twoja chroniona kategoria się liczą; sen (chroniona kategoria życia rodzaju „inne”), posiłek (też niechroniony) i regeneracja – nie (D737, T3715)', () => {
    const routine = [flex('r', '21:00', 45, { categoryId: 'rutyny' })]
    expect(shiftedRestDay(future(routine), fileOf(DATE, routine), ['r'], 30, BEFORE).over).toEqual({ kind: 'bedtime', atMin: lm('22:00'), endMin: lm('22:15') })
    const meal = [flex('m', '21:00', 45, { categoryId: 'posilek' })]
    expect(shiftedRestDay(future(meal, { settings: { categories: { posilek: { protected: false } } } }), fileOf(DATE, meal), ['m'], 30, BEFORE).over).toBeNull()
    const sleep = [flex('s', '21:30', 480, { categoryId: 'sen' })]
    const SEN = { categories: { sen: { ...DEFAULT_SETTINGS.categories.posilek!, kind: 'other', name: 'Sen' } } }
    expect(shiftedRestDay(future(sleep, { settings: SEN }), fileOf(DATE, sleep), ['s'], 30, BEFORE).over).toBeNull()
  })

  it('4. sesja obok przesuwanego „po bloku” za buforem zostaje tam, gdzie stała grupa (za buforem), poza grupą (T3716)', () => {
    // meet 10:00–11:00, buffer to 11:15, r after meet (11:15), rs (a session) beside r. +30 from meet: r 11:45, rs stays at 11:15.
    const p = [flex('meet', '10:00', 60), buffer('meet', 15), flex('r', '10:00', 30, { startMin: null, anchor: 'meet' }), flex('rs', '10:00', 30, { startMin: null, categoryId: 'sesja', alongside: 'r' })]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['meet'], 30, BEFORE)
    expect(dayFileFrom(c.raw, DATE).blocks.filter((b) => b.id === 'r' || b.id === 'rs').map((b) => [b.id, b.startMin, b.anchor, b.alongside])).toEqual([
      ['r', lm('11:45'), null, null],
      ['rs', lm('11:15'), null, null]
    ])
  })

  it('5. dzień zjazdu stacjonarnego: „Dojazd, zajęcia stacjonarne / Zajęcia” zostaje (D738)', () => {
    const p = [flex('a', '08:00', 30), flex('zaj', '09:00', 90, { categoryId: 'dojazd', variantId: 'zajecia' }), flex('z', '11:00', 30)]
    const c = shiftedRestDay(future(p, { dayType: 'zjazd-stacjonarny' }), fileOf(DATE, p, { dayType: 'zjazd-stacjonarny' }), ['a'], 30, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('08:30'), zaj: lm('09:00'), z: lm('11:30') })
  })

  it('6. doba 25-godzinna: zaznaczony „po bloku” za buforem w drugim 02:xx należy do swojej reszty (T3717)', () => {
    const LONG = '2026-10-24'
    // meet 01:50–02:50 (the first 02:xx), its buffer 15 min to the second 02:05, A after meet there.
    const p = [flex('meet', '01:50', 60), buffer('meet', 15, LONG), flex('A', '01:50', 20, { startMin: null, anchor: 'meet' })]
    const d = future(p, { date: LONG, before: '2026-10-23' })
    expect(restOf(d, ['A'], '2026-10-23').take).toEqual(['A'])
    const c = shiftedRestDay(d, fileOf(LONG, p), ['A'], 15, '2026-10-23')
    expect(c.moved).toEqual(['A'])
    // From the minute of its own number (03:00 – the doubled hour has none), as a block shown in the second 02:30 (above): 03:15, its hour.
    expect(dayFileFrom(c.raw, LONG).blocks.find((b) => b.id === 'A')).toMatchObject({ startMin: lm('03:15'), anchor: null })
  })

  it('7. „Przesuń o” (T3707): niezaznaczony „po bloku” za buforem dostaje godzinę tam, gdzie stał – koniec bloku + bufor', () => {
    const p = [flex('M', '10:00', 90), buffer('M', 15), flex('U', '10:00', 20, { startMin: null, anchor: 'M' })]
    const c = shiftedDay(future(p), fileOf(DATE, p), ['M'], 30, BEFORE)
    expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'U')).toMatchObject({ startMin: lm('11:45'), anchor: null })
  })

  it('A. blok, który zostaje poza grupą za buforem po 03:59, nie znika z pliku dnia – najwyżej 03:59 (T3720)', () => {
    // meet 02:30–03:50, its buffer to 04:05, r after meet there (past the last start), rs (a session) beside r. −5 from meet.
    const p = [flex('meet', '02:30', 80), buffer('meet', 15), flex('r', '02:30', 20, { startMin: null, anchor: 'meet' }), flex('rs', '02:30', 20, { startMin: null, categoryId: 'sesja', alongside: 'r' })]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['meet'], -5, BEFORE)
    const rs = dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'rs')
    expect(rs).toMatchObject({ startMin: PLAN_MAX, alongside: null })
  })
})

describe('przegląd 1.47.0 r3 (D739, T3719, T3722)', () => {
  const future = (p: PlanBlock[]): GroupDay => {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('C. blok reszty położony na elastycznym dojeździe, który zostaje – ostrzeżenie jak przy stałym (D739, T3719)', () => {
    const p = [flex('a', '13:00', 60), flex('dj', '14:00', 30, { categoryId: 'dojazd', variantId: 'dojazd' })]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], 45, BEFORE)
    expect(startsOf(c.raw)).toEqual({ a: lm('13:45'), dj: lm('14:00') })
    expect(c.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('14:00')] })
    expect(restOverText(c.over!)).toBe('1 blok nakłada się na stały (14:00)')
  })

  it('„Nachodzi na” nie wskazuje bufora ani regeneracji po bloku z własną godziną – tylko blok za nimi (T3722)', () => {
    // a 09:00–10:00 begun at 09:20 (to 10:20); its regeneration put in at its own hour 10:00 (15 min); n 10:30 – nothing the line moves runs into.
    const p = [flex('a', '09:00', 60), flex(decompressBlockId(DATE, 'a'), '10:00', 15, { categoryId: 'regeneracja' }), flex('n', '10:30', 30)]
    const d = dayOf(scenario(p).start('a', '09:20'), '09:30')
    expect(d.state.blocks.find((b) => b.id === decompressBlockId(DATE, 'a'))?.restAfter).toBe(true)
    expect(overrunOf(d.state)).toBeNull()
  })
})

describe('przegląd 1.47.0 r4 (D739, T3723, D742)', () => {
  const future = (p: PlanBlock[]): GroupDay => {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })

  it('1. blok spoza planu, który biegnie (np. „Pracuję”) – nakładanie na zaczęty bez ostrzeżenia, nie „na stały” (T3723)', () => {
    const p = [flex('z', '11:30', 30)]
    const d = dayOf(scenario(p).start('x', '10:00', { min: 60 }), '10:10')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['z'], -60, DATE)
    expect(startsOf(c.raw).z).toBe(lm('10:30'))
    expect(c.over).toBeNull()
  })

  it('4. „Wcześniej”: blok reszty, który zostaje (nie później niż plan) – dojazd „po bloku” niego dalej za nim (D742), kolejny blok za dojazdem (D743)', () => {
    // a 09:00 not begun – at 09:20 the axis shows it now (to 09:50); −45: it keeps its place, dj after it (shown 09:50–10:20) – z 10:15 goes behind dj, 10:20.
    const p = [flex('a', '09:00', 30), dojazd('dj', '09:00', 30, { startMin: null, anchor: 'a' }), flex('z', '11:00', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:20'), fileOf(DATE, p), ['a'], -45, DATE)
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.startMin, b.anchor])).toEqual([
      ['a', lm('09:00'), null],
      ['dj', null, 'a'],
      ['z', lm('10:20'), null]
    ])
  })
})

describe('przegląd 1.47.0 r5 (T3730)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })

  it('3. blok zaczęty poza planem (posiłek, chroniony) – nakładanie na zaczęty bez ostrzeżenia (T3730)', () => {
    const p = [flex('z', '13:00', 30)]
    const d = dayOf(scenario(p).start('m', '12:00', { cat: 'posilek', min: 30 }), '12:05')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['z'], -45, DATE)
    expect(startsOf(c.raw).z).toBe(lm('12:15'))
    expect(c.over).toBeNull()
  })
})

describe('D742 – zostający rodzaj „po bloku” bloku reszty jedzie z kotwicą, bez zapisu (T3739)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })
  const future = (p: PlanBlock[]): GroupDay => {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }
  /** Where the plan after the change has a block (its span's start, a logical minute). */
  const startIn = (d: GroupDay, plan: readonly PlanBlock[], id: string): number => {
    const st = computeDay({ ...d.ctx, plan: [...plan] })
    const byId = new Map(st.blocks.map((b) => [b.id, b]))
    return logicalMinuteOf(st.grid.date, atOf(st.grid, plannedSpan(byId.get(id)!, byId)!.start))
  }

  it('dojazd „po bloku” a: „+30” i „−30” od a – jedzie za a (kotwica), plik dla niego bez zmian, nie w „Przesunięto”; bez ostrzeżenia', () => {
    const p = [flex('a', '09:00', 30), dojazd('dj', '09:00', 30, { startMin: null, anchor: 'a' }), flex('z', '11:00', 30)]
    for (const [d, today] of [[dayOf(scenario(p), '08:00'), DATE], [future(p), BEFORE]] as const) {
      for (const minutes of [30, -30]) {
        const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], minutes, today)
        expect(c.moved, `${today} ${minutes}`).toEqual(['a', 'z'])
        expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'dj'), `${today} ${minutes}`).toMatchObject({ startMin: null, anchor: 'a' })
        expect(startIn(d, c.plan, 'dj'), `${today} ${minutes}`).toBe(lm('09:30') + minutes)
        expect(c.over, `${today} ${minutes}`).toBeNull()
      }
    }
  })

  it('łańcuch przez regenerację po bloku i przez blok w tle – dojazd jedzie z nimi, bez zapisu', () => {
    const regen = decompressBlockId(DATE, 'praca')
    const p = [flex('praca', '09:00', 60), flex(regen, '09:00', 15, { startMin: null, anchor: 'praca', categoryId: 'regeneracja' }), dojazd('dj', '09:00', 30, { startMin: null, anchor: regen }), flex('pranie', '13:00', 60, { background: true }), dojazd('D', '13:00', 30, { startMin: null, anchor: 'pranie' })]
    const d = future(p)
    const c = shiftedRestDay(d, fileOf(DATE, p), ['praca'], 30, BEFORE)
    const file = new Map(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b]))
    expect(file.get('dj')).toMatchObject({ startMin: null, anchor: regen })
    expect(file.get('D')).toMatchObject({ startMin: null, anchor: 'pranie' })
    expect(startIn(d, c.plan, 'dj')).toBe(lm('10:45'))
    expect(startIn(d, c.plan, 'D')).toBe(lm('14:30'))
  })

  it('łańcuch przez zaparkowany dojazd: dojazd za nim jedzie z łańcuchem (kotwica), nie wraca do prognozy, bez ostrzeżenia', () => {
    const p = [flex('praca', '09:00', 60), dojazd('dj1', '09:00', 30, { startMin: null, anchor: 'praca' }), dojazd('dj2', '09:00', 30, { startMin: null, anchor: 'dj1' }), flex('z', '13:00', 30)]
    const sc = scenario(p)
    sc.raw({ k: 'block.park', block: 'dj1', at: sc.at('08:00'), rule: 'user' }, '08:00')
    const d = dayOf(sc, '08:10')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['praca'], 30, DATE)
    const file = new Map(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b]))
    expect(file.get('dj1')).toMatchObject({ startMin: null, anchor: 'praca' })
    expect(file.get('dj2')).toMatchObject({ startMin: null, anchor: 'dj1' })
    expect(startIn(d, c.plan, 'dj2')).toBe(lm('11:00'))
    expect(shownOf(d, c.plan).has('dj2')).toBe(false)
    expect(c.over).toBeNull()
  })

  it('„Wcześniej” – tuż za przyciętym a: następny blok reszty staje za dojazdem, który jedzie z a (granica – długość a i jego jeźdźców, T3740); bez ostrzeżenia', () => {
    // Today at 09:10: a 10:00 (60), dj after a (11:00–11:30), B 11:30 (30). −120: a at now (09:10), dj with it at 10:10, B right after dj – 10:40.
    const p = [flex('a', '10:00', 60), dojazd('dj', '10:00', 30, { startMin: null, anchor: 'a' }), flex('B', '11:30', 30)]
    const d = dayOf(scenario(p), '09:10')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:10'), dj: null, B: lm('10:40') })
    expect(startIn(d, c.plan, 'dj')).toBe(lm('10:10'))
    expect(c.over).toBeNull()
  })

  it('ogon na 03:59: dojazd, który jedzie za głową przed ogonem, nie podnosi podłogi jako zostający', () => {
    // a 03:00–03:50, dj after a; ten blocks from 03:20. +40: a 03:40, dj with it (04:30); the ten laid back to 03:50–03:59 – they all fit.
    const tail = Array.from({ length: 10 }, (_, k) => flex(`b${k}`, `03:${20 + k}`, 1))
    const p = [flex('a', '03:00', 50), dojazd('dj', '03:00', 5, { startMin: null, anchor: 'a' }), ...tail]
    let unsettled = 0
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], 40, BEFORE, () => unsettled++)
    const st = startsOf(c.raw)
    expect(st.dj).toBeNull()
    expect(tail.map((b) => st[b.id])).toEqual(Array.from({ length: 10 }, (_, k) => lm('03:50') + k))
    expect(unsettled).toBe(0)
  })
})

describe('przegląd 1.47.0 r10 – jeźdźcy: bloki „po bloku” bloku reszty, który się ruszył, należą do reszty (T3740)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })
  const future = (p: PlanBlock[]): GroupDay => {
    const s = scenario(p)
    const ctx = s.contextAt(placeLogical(BEFORE, lm('12:00')), { snapshot: { ...s.snapshot, blocks: [] } })
    return { ctx, state: computeDay(ctx) }
  }

  it('kotwica się nie rusza („Wcześniej”, zaległy a zostaje) – kolejny blok reszty staje za tym, co oś pokazuje po niej (dojazd), nie na nim; bez ostrzeżenia (D743)', () => {
    // Now 09:20: a 09:00 (30) due – shown 09:20–09:50, −40 keeps its place; dj after a (shown 09:50–10:20); B 10:30 → 09:50, held behind dj: 10:20.
    const p = [flex('a', '09:00', 30), dojazd('dj', '09:00', 30, { startMin: null, anchor: 'a' }), flex('B', '10:30', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:20'), fileOf(DATE, p), ['a'], -40, DATE)
    expect(startsOf(c.raw)).toEqual({ a: lm('09:00'), dj: null, B: lm('10:20') })
    expect(c.over).toBeNull()
  })

  it('kotwica się nie rusza – kolejny blok nie staje na jej regeneracji (pokazanej po niej), bez „nakłada się na chroniony” (D743)', () => {
    // Now 09:05: a 09:00 (30) due – shown 09:05–09:35, its regeneration 09:35–09:50; B 10:00 −40 → 09:20, held behind the regeneration: 09:50.
    const regen = decompressBlockId(DATE, 'a')
    const p = [flex('a', '09:00', 30), flex(regen, '09:00', 15, { startMin: null, anchor: 'a', categoryId: 'regeneracja' }), flex('B', '10:00', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:05'), fileOf(DATE, p), ['a'], -40, DATE)
    expect(startsOf(c.raw).B).toBe(lm('09:50'))
    expect(c.over).toBeNull()
  })

  it('jeździec w reszcie: dojazd jadący z a na wykład – „nakłada się na stały”; jadący za 04:00 – „za końcem doby”', () => {
    const p = [flex('a', '09:00', 30), dojazd('dj', '09:00', 30, { startMin: null, anchor: 'a' }), lecture('L', '10:15', 60)]
    const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], 30, BEFORE)
    expect(c.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('10:15')] })
    const q = [flex('a', '03:00', 30), dojazd('dj', '03:00', 30, { startMin: null, anchor: 'a' })]
    const e = shiftedRestDay(future(q), fileOf(DATE, q), ['a'], 10, BEFORE)
    expect(e.over).toEqual({ kind: 'dayEnd', n: 1 })
  })

  it('łańcuch kończy blok zaczęty: dojazd za zaczętym (po bloku a) nie jest jeźdźcem – bez ostrzeżenia, gdy w planie trafia na wykład', () => {
    // Now 09:40: a 10:00 (30); X after a, begun at 09:30 (runs); dj after X; L 11:40. +30 from a: in the plan X 11:00, dj 11:30 – on L, but dj goes with no block of the rest.
    const p = [flex('a', '10:00', 30), flex('X', '10:00', 30, { startMin: null, anchor: 'a' }), dojazd('dj', '10:00', 30, { startMin: null, anchor: 'X' }), lecture('L', '11:40', 60)]
    const d = dayOf(scenario(p).start('X', '09:30'), '09:40')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], 30, DATE)
    expect(startsOf(c.raw).a).toBe(lm('10:30'))
    expect(c.over).toBeNull()
  })

  it('łańcuch kończy blok zaczęty: dojazd za zaczętym (po bloku a) nie jest jeźdźcem – „Wcześniej” granica za a bez niego', () => {
    // Now 09:40: a 10:00 (30); X after a, begun at 09:30 (runs to 10:00); dj (60) after X – shown 10:00–11:00; B 11:00. −120: a at now (09:40),
    // B right after a (10:10) – dj goes with no block of the rest, it holds nothing (as a rider it would put B at 10:40).
    const p = [flex('a', '10:00', 30), flex('X', '10:00', 30, { startMin: null, anchor: 'a' }), dojazd('dj', '10:00', 60, { startMin: null, anchor: 'X' }), flex('B', '11:00', 30)]
    const d = dayOf(scenario(p).start('X', '09:30'), '09:40')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:40'), B: lm('10:10') })
  })

  it('regeneracja po przesuniętym bloku jedzie z nim (jeździec): bez fałszywego ostrzeżenia względem swojego bloku; na wykład – „nakłada się na stały”', () => {
    const regen = decompressBlockId(DATE, 'a')
    const p = [flex('a', '10:00', 60), flex(regen, '10:00', 15, { startMin: null, anchor: 'a', categoryId: 'regeneracja' }), flex('z', '13:00', 30)]
    for (const minutes of [30, -30]) {
      const c = shiftedRestDay(future(p), fileOf(DATE, p), ['a'], minutes, BEFORE)
      expect(c.over, `${minutes}`).toBeNull()
    }
    const q = [flex('a', '09:00', 60), flex(regen, '09:00', 15, { startMin: null, anchor: 'a', categoryId: 'regeneracja' }), lecture('L', '10:20', 60)]
    const e = shiftedRestDay(future(q), fileOf(DATE, q), ['a'], 15, BEFORE)
    expect(e.over).toEqual({ kind: 'fixed', n: 1, atMins: [lm('10:20')] })
  })
})

describe('przegląd 1.47.0 r11 – jeźdźcy tak, jak pokazuje ich dzień (T3741–T3743)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })
  const parkedChain = (p: PlanBlock[], now: string) => {
    const sc = scenario(p)
    sc.raw({ k: 'block.park', block: 'dj1', at: sc.at('08:00'), rule: 'user' }, '08:00')
    return dayOf(sc, now)
  }

  it('1. jeździec za zaparkowanym blokiem w łańcuchu (dzień go nie pokazuje) – nie w ostrzeżeniach, choć w planie trafia na wykład (T3741)', () => {
    const p = [flex('praca', '09:00', 60), dojazd('dj1', '09:00', 30, { startMin: null, anchor: 'praca' }), dojazd('dj2', '09:00', 30, { startMin: null, anchor: 'dj1' }), lecture('L', '11:00', 60)]
    const c = shiftedRestDay(parkedChain(p, '08:10'), fileOf(DATE, p), ['praca'], 30, DATE)
    expect(c.over).toBeNull()
  })

  it('2. „Wcześniej” – granica bez jeźdźców, których dzień nie pokazuje (za zaparkowanym), i bez długości zdjętego bloku (T3741)', () => {
    const p = [flex('praca', '10:00', 60), dojazd('dj1', '10:00', 30, { startMin: null, anchor: 'praca' }), dojazd('dj2', '10:00', 30, { startMin: null, anchor: 'dj1' }), flex('B', '11:30', 30)]
    const c = shiftedRestDay(parkedChain(p, '09:10'), fileOf(DATE, p), ['praca'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ praca: lm('09:10'), B: lm('10:10') })
  })

  it('4. blok obok jeźdźca jedzie z nim – granica „Wcześniej” za najdłuższym z jego grupy (T3743)', () => {
    // Now 09:10: a 10:00 (60), dj after a (30), S (45) beside dj, B 11:45. −120: a 09:10, dj and S at 10:10 (S to 10:55) – B behind S: 10:55.
    const p = [flex('a', '10:00', 60), dojazd('dj', '10:00', 30, { startMin: null, anchor: 'a' }), flex('S', '10:00', 45, { startMin: null, alongside: 'dj' }), flex('B', '11:45', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:10'), fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:10'), B: lm('10:55') })
    expect(c.over).toBeNull()
  })
})

describe('przegląd 1.47.0 r12 (T3744, T3745)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })
  const regenOf = (id: string): PlanBlock => flex(decompressBlockId(DATE, id), '09:00', 15, { startMin: null, anchor: id, categoryId: 'regeneracja' })

  it('1a. dziś: regeneracja po spóźnionym bloku (prognoza ≠ plan) nie leży „na sobie” – „Później o 5” bez ostrzeżenia (T3744)', () => {
    const p = [flex('a', '09:00', 30), regenOf('a'), flex('z', '13:00', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:20'), fileOf(DATE, p), ['a'], 5, DATE)
    expect(startsOf(c.raw).a).toBe(lm('09:25'))
    expect(c.over).toBeNull()
  })

  it('1b. dziś: blok biegnie 09:00–10:00 jeszcze o 10:40, a 10:00 z regeneracją – „+15” bez ostrzeżenia (T3744)', () => {
    const p = [flex('R', '09:00', 60), flex('a', '10:00', 30), regenOf('a'), flex('z', '13:00', 30)]
    const c = shiftedRestDay(dayOf(scenario(p).start('R', '09:00'), '10:40'), fileOf(DATE, p), ['a'], 15, DATE)
    expect(c.over).toBeNull()
  })

  it('4. blok, który nazywa „obok” blok spoza planu, jedzie za swoją kotwicą – jeździec: granica „Wcześniej” za nim (T3745)', () => {
    // Now 09:10: a 10:00 (60), dj (30) after a naming a group's block gone from the plan; B 11:30. −120: a 09:10, dj with it (10:10–10:40), B 10:40.
    const p = [flex('a', '10:00', 60), dojazd('dj', '10:00', 30, { startMin: null, anchor: 'a', alongside: 'ghost' }), flex('B', '11:30', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:10'), fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:10'), B: lm('10:40') })
  })

  it('5. dzień przyszły (według planu): jeździec zaparkowany sam – bez granicy „Wcześniej” i bez ostrzeżeń (T3745)', () => {
    // dj1 parked in the day's log, the day judged by its plan (`today` – the day before): by the plan dj1 would stand after praca.
    const run = (p: PlanBlock[], minutes: number) => {
      const s = scenario(p)
      s.raw({ k: 'block.park', block: 'dj1', at: s.at('04:30'), rule: 'user' }, '04:30')
      const ctx = s.contextAt(s.at('04:40'), { snapshot: { ...s.snapshot, blocks: [] } })
      const d: GroupDay = { ctx, state: computeDay(ctx) }
      expect(d.state.facts.blocks.get('dj1')?.parkedAt).toBeTypeOf('number')
      return shiftedRestDay(d, fileOf(DATE, p), ['praca'], minutes, BEFORE)
    }
    // −120: praca at 04:00 (the floor); B (06:30) right after praca's 60 min – 05:00, not behind the parked dj1 (06:00).
    const e = run([flex('praca', '05:00', 60), dojazd('dj1', '05:00', 60, { startMin: null, anchor: 'praca' }), flex('B', '06:30', 30)], -120)
    expect(startsOf(e.raw)).toMatchObject({ praca: lm('04:00'), B: lm('05:00') })
    // +30: by the plan the parked dj1 would lie on the lecture – no warning.
    const l = run([flex('praca', '09:00', 60), dojazd('dj1', '09:00', 30, { startMin: null, anchor: 'praca' }), lecture('L', '10:45', 60)], 30)
    expect(l.over).toBeNull()
  })
})

describe('przegląd 1.47.0 r13 (D743, T3746, T3747)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })

  it('1. „Wcześniej”: grupa, która zostaje bez przycięcia, też trzyma granicę za sobą i za swoimi następcami – Y nie staje na X (D743)', () => {
    // Now 09:20: a 09:00 (30) due (09:20–09:50), its regeneration (09:50–10:05), X after a (10:05–10:35, of the rest – it stays: no earlier than its
    // plan), Y 10:45 (60). −15 from a: Y would be 10:30 – on X – it goes to X's end, 10:35.
    const regen = decompressBlockId(DATE, 'a')
    const p = [flex('a', '09:00', 30), flex(regen, '09:00', 15, { startMin: null, anchor: 'a', categoryId: 'regeneracja' }), flex('X', '09:00', 30, { startMin: null, anchor: 'a' }), flex('Y', '10:45', 60)]
    const d = dayOf(scenario(p), '09:20')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['a'], -15, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:00'), X: null, Y: lm('10:35') })
    expect(c.moved).toEqual(['Y'])
    const after = shownOf(d, c.plan)
    expect(after.get('Y')!.from).toBeGreaterThanOrEqual(after.get('X')!.to)
    expect(c.over).toBeNull()
  })

  it('1b. grupa, która zostaje bez przycięcia (pokazana później niż plan – za przedłużonym blokiem), trzyma granicę na swoim końcu: Y nie wchodzi na X (D743)', () => {
    // Now 09:20: R 09:00 runs, extended by 30 (to 10:30): X 10:00 shows at 10:30–11:00; Y 11:00 (60). −15 from X: X 10:15 is no earlier than its plan –
    // it stays (not clamped: the floor is now); Y would be 10:45 – on X – it stays at 11:00.
    const p = [flex('R', '09:00', 60), flex('X', '10:00', 30), flex('Y', '11:00', 60)]
    const d = dayOf(scenario(p).start('R', '09:00').extend('R', 30, '09:10'), '09:20')
    expect(axisStartOf(d, 'X', DATE)).toBe(lm('10:30'))
    const c = shiftedRestDay(d, fileOf(DATE, p), ['X'], -15, DATE)
    expect(startsOf(c.raw)).toMatchObject({ X: lm('10:00'), Y: lm('11:00') })
  })

  it('2. stały F za dojazdem spóźnionego a zostaje na swojej godzinie – granica za dojazdem (D743)', () => {
    // Now 10:00: a 09:00 (30) – shown 10:00–10:30, dj after a (10:30–11:00), F fixed 11:00 (60). −40: F would be 10:20 – held behind dj: 11:00, its plan.
    const p = [flex('a', '09:00', 30), dojazd('dj', '09:00', 30, { startMin: null, anchor: 'a' }), fixed('F', '11:00', 60)]
    const c = shiftedRestDay(dayOf(scenario(p), '10:00'), fileOf(DATE, p), ['a'], -40, DATE)
    expect(startsOf(c.raw).F).toBe(lm('11:00'))
    expect(c.over).toBeNull()
  })

  it('3. dzień przyszły: jeździec za zaparkowanym blokiem (bez długości zdjętego) nie trzyma granicy – jak dziś (T3746)', () => {
    // praca −120 – at 04:00 (the floor), to 05:00; B 07:00 −120 – 05:00, right there (counting dj2 after the parked dj1 by the plan it would wait to 06:30).
    const p = [flex('praca', '05:00', 60), dojazd('dj1', '05:00', 60, { startMin: null, anchor: 'praca' }), dojazd('dj2', '05:00', 30, { startMin: null, anchor: 'dj1' }), flex('B', '07:00', 30)]
    const s = scenario(p)
    s.raw({ k: 'block.park', block: 'dj1', at: s.at('04:30'), rule: 'user' }, '04:30')
    const ctx = s.contextAt(s.at('04:40'), { snapshot: { ...s.snapshot, blocks: [] } })
    const c = shiftedRestDay({ ctx, state: computeDay(ctx) }, fileOf(DATE, p), ['praca'], -120, BEFORE)
    expect(startsOf(c.raw)).toMatchObject({ praca: lm('04:00'), B: lm('05:00') })
  })

  it('4. blok obok jeźdźca, który nazywa „obok” blok spoza planu – grupa według `groupRootOf` (pierwszy obok niego): granica za najdłuższym (T3747)', () => {
    // dj after a names a block gone (`ghost`) – it is the group's first; S2 (45) names it too – beside dj. −120: a 09:10, dj and S2 10:10 (to 10:55), B 10:55.
    const p = [flex('a', '10:00', 60), dojazd('dj', '10:00', 30, { startMin: null, anchor: 'a', alongside: 'ghost' }), flex('S2', '10:00', 45, { startMin: null, alongside: 'ghost' }), flex('B', '11:45', 30)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:10'), fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:10'), B: lm('10:55') })
  })
})

describe('przegląd 1.47.0 r14 (T3748–T3751)', () => {
  const dojazd = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => flex(id, at, min, { categoryId: 'dojazd', variantId: 'dojazd', ...o })

  it('1. dziś: dojazd obok odwołanego bloku „po bloku” reszty – stoi tam, gdzie kładzie go prognoza, nie według planu przez zdjęty blok: bez fałszywego „na stały” (T3748)', () => {
    // Now 09:10: a 10:00 (60), P (30) after a – cancelled, S a commute (30) beside P, B 11:30 (60), C 12:30 (60). −120 from a: a 09:10, B 10:10, C 11:10.
    // By its plan S would follow a through P (10:10–10:40, under B); the forecast lays it after C.
    const p = [flex('a', '10:00', 60), flex('P', '10:00', 30, { startMin: null, anchor: 'a' }), dojazd('S', '10:00', 30, { startMin: null, alongside: 'P' }), flex('B', '11:30', 60), flex('C', '12:30', 60)]
    const sc = scenario(p)
    sc.raw({ k: 'block.cancel', block: 'P', at: sc.at('08:00'), rule: 'click' }, '08:00')
    const c = shiftedRestDay(dayOf(sc, '09:10'), fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:10'), B: lm('10:10'), C: lm('11:10') })
    expect(c.over).toBeNull()
  })

  it('2. „Wcześniej”: grupa, która zostaje, trzyma granicę także za blokiem swojej grupy spoza reszty i za tym, co po nim – B nie wchodzi na z (D743, T3749)', () => {
    // Now 09:20: p 09:00 (30) due – shown 09:20–09:50; dj a commute (60) beside p – it stays with the group (09:20–10:20); z a commute after dj
    // (10:20–10:50); B 11:30. −60: p keeps its place; B would be 10:30 – on z – it goes to z's end, 10:50.
    const p = [flex('p', '09:00', 30), dojazd('dj', '09:00', 60, { startMin: null, alongside: 'p' }), dojazd('z', '09:00', 30, { startMin: null, anchor: 'dj' }), flex('B', '11:30', 30)]
    const d = dayOf(scenario(p), '09:20')
    const c = shiftedRestDay(d, fileOf(DATE, p), ['p'], -60, DATE)
    expect(startsOf(c.raw)).toMatchObject({ p: lm('09:00'), B: lm('10:50') })
    const after = shownOf(d, c.plan)
    expect(after.get('B')!.from).toBeGreaterThanOrEqual(after.get('z')!.to)
    expect(c.over).toBeNull()
  })

  it('3. plik z innego komputera: dojazd obok bloku, którego start czeka na niego (`placedAfter`) – bez grupy, jedzie za swoją kotwicą jak w `blockInfos` (T3750)', () => {
    // x (60) after a names r beside it, r (30) waits for x: the day shows x after a, r after x. −120 at 09:10: a 09:10, x 10:10–11:10, r 11:10–11:40 – B
    // (12:00) behind them, 11:40; no warning (before: the chain went round x and r, B at 10:10 on x – „na stały”).
    const p = [flex('a', '10:00', 60), dojazd('x', '10:00', 60, { startMin: null, anchor: 'a', alongside: 'r' }), dojazd('r', '10:00', 30, { startMin: null, anchor: 'x' }), flex('B', '12:00', 60)]
    const c = shiftedRestDay(dayOf(scenario(p), '09:10'), fileOf(DATE, p), ['a'], -120, DATE)
    expect(startsOf(c.raw)).toMatchObject({ a: lm('09:10'), B: lm('11:40') })
    expect(c.over).toBeNull()
  })
})

describe('T6089 (D642): dziś reszta liczy bloki tam, gdzie rysuje je oś – niezaczęty po swojej godzinie na miejscu z planu, nie na „teraz”', () => {
  // A day as the axis of „Dziś” draws it with the module on: nothing begun by hand, the blocks whose hour passed stand at their plan's place.
  const ses = (id: string, at: string, min: number): PlanBlock => fixed(id, at, min, { origin: 'session', categoryId: 'sesja' })
  const plan = () => [
    flex('por', '06:35', 55),
    flex('roz', '08:30', 20),
    flex('n1', '08:55', 60),
    flex('med', '09:55', 20),
    flex('n2', '10:15', 55),
    flex('reg', '11:10', 45),
    ses('ny', '12:45', 30),
    flex('dd', '13:20', 30),
    flex('ict', '14:00', 60),
    flex('kol', '18:45', 35)
  ]
  /** The day with the module on (`energy.enabled` – the axis draws the assumed blocks at their plan's place, `assumedDrawn`). */
  const drawnDay = (now: string): GroupDay => ({ ...dayOf(scenario(plan()), now), energy: { enabled: true } })
  const startsAt = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([id, at]) => [id, lm(at)]))
  const STAY = { por: '06:35', roz: '08:30', ny: '12:45' }

  it('10:00, +60 z bloku, którego godzina minęła: on i wszystkie po nim dokładnie o 60 min, bloki sprzed niego i sesja zostają – kolejność jak była', () => {
    const d = drawnDay('10:00')
    // Before: the forecast held por, roz, n1, med at now – the rest started at 10:00, took por and roz too and put all four at 11:00.
    expect(restOf(d, ['n1'], DATE)).toMatchObject({ atMin: lm('08:55'), take: ['n1', 'med', 'n2', 'reg', 'dd', 'ict', 'kol'] })
    const c = shiftedRestDay(d, fileOf(DATE, plan()), ['n1'], 60, DATE)
    expect(startsOf(c.raw)).toEqual(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15', reg: '12:10', dd: '14:20', ict: '15:00', kol: '19:45' }))
    expect(c.moved).toEqual(['n1', 'med', 'n2', 'reg', 'dd', 'ict', 'kol'])
  })

  it('wieczorem (20:14), cały dzień niezaczęty: +60 z „n1” nie zbija dnia w jedną minutę – każdy blok reszty 60 min po swoim miejscu', () => {
    const c = shiftedRestDay(drawnDay('20:14'), fileOf(DATE, plan()), ['n1'], 60, DATE)
    expect(startsOf(c.raw)).toEqual(startsAt({ ...STAY, n1: '09:55', med: '10:55', n2: '11:15', reg: '12:10', dd: '14:20', ict: '15:00', kol: '19:45' }))
  })

  it('10:00, +60 z bloku przed sobą („ict”): bloki po swojej godzinie stoją przed nim na osi – zostają', () => {
    const d = drawnDay('10:00')
    expect(restOf(d, ['ict'], DATE).take).toEqual(['ict', 'kol'])
    const c = shiftedRestDay(d, fileOf(DATE, plan()), ['ict'], 60, DATE)
    expect(startsOf(c.raw)).toEqual(startsAt({ ...STAY, n1: '08:55', med: '09:55', n2: '10:15', reg: '11:10', dd: '13:20', ict: '15:00', kol: '19:45' }))
  })

  it('10:00, −30 z „n1”: bloki po swojej godzinie zostają (nigdy przed teraz) i trzymają następne za sobą (D743), dalsze dokładnie o 30 min wcześniej', () => {
    const c = shiftedRestDay(drawnDay('10:00'), fileOf(DATE, plan()), ['n1'], -30, DATE)
    // med keeps its place (09:55–10:15) and holds the next ones behind it (D743): n2 and reg stay too; dd, ict, kol exactly 30 min earlier.
    expect(startsOf(c.raw)).toEqual(startsAt({ ...STAY, n1: '08:55', med: '09:55', n2: '10:15', reg: '11:10', dd: '12:50', ict: '13:30', kol: '18:15' }))
  })

  describe('zgłoszony układ (odwzorowany na syntetykach): blok trwa od 10:35, następny po swojej godzinie stoi na osi o 11:15', () => {
    // run 10:46 (60) begun 10:35, paused, resumed 11:28; k 10:55 (15) and n2 11:15 (55) not begun – the axis draws them at their plan's place; the
    // forecast holds n2 at now. Before: n2 went to 12:28 (now + 60, +73 from its tile) onto reg at 13:10 – the order of the day broken.
    const p = () => [flex('run', '10:46', 60), flex('k', '10:55', 15), flex('n2', '11:15', 55), flex('reg', '12:10', 45), ses('ny', '12:45', 30), flex('dd', '14:20', 30), flex('kol', '19:45', 35)]
    const at1128 = (): GroupDay => ({ ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36').resume('run', '11:28'), '11:28'), energy: { enabled: true } })
    const AFTER = { n2: '12:15', reg: '13:10', ny: '12:45', dd: '15:20', kol: '20:45' }

    it('+60 z bloku po swojej godzinie („n2”): on i dalsze dokładnie o 60 min – 12:15, styka się z następnym jak przedtem', () => {
      const c = shiftedRestDay(at1128(), fileOf(DATE, p()), ['n2'], 60, DATE)
      expect(startsOf(c.raw)).toEqual(startsAt({ run: '10:46', k: '10:55', ...AFTER }))
      expect(c.moved).toEqual(['n2', 'reg', 'dd', 'kol'])
    })

    it('+60 z trwającego bloku: bloki narysowane pod nim (po jego starcie) są po nim – też dokładnie o 60 min, trwający zostaje', () => {
      const d = at1128()
      expect(restOf(d, ['run'], DATE)).toMatchObject({ atMin: lm('11:28'), take: ['k', 'n2', 'reg', 'dd', 'kol'] })
      const c = shiftedRestDay(d, fileOf(DATE, p()), ['run'], 60, DATE)
      expect(startsOf(c.raw)).toEqual(startsAt({ run: '10:46', k: '11:55', ...AFTER }))
    })
  })

  it('linia „Nachodzi na…” liczy minuty od miejsca kafla – jedno „Przesuń resztę o N min” usuwa nakładanie', () => {
    const p = () => [flex('run', '10:46', 60), flex('k', '10:55', 15), flex('n2', '11:15', 55), flex('kol', '19:45', 35)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36').resume('run', '11:28'), '11:28'), energy: { enabled: true } }
    const o = overrunOf(d.state, restTilesOf(d, DATE))!
    // run ends 12:27 (59 min left of 60). k's tile (10:55–11:10) ended before now – no block run runs into; n2's stands at 11:15: 72 min (from
    // now, as the forecast holds it, it would be 59 – n2 left 13 min under run).
    expect(o).toEqual({ block: 'run', onto: 'n2', minutes: 72 })
    const c = shiftedRestDay(d, fileOf(DATE, p()), [o.onto], o.minutes, DATE)
    expect(startsOf(c.raw)).toMatchObject(startsAt({ k: '10:55', n2: '12:27', kol: '20:57' }))
    expect(overrunOf(computeDay({ ...d.ctx, plan: c.plan }), restTilesOf({ ...d, ctx: { ...d.ctx, plan: c.plan }, state: computeDay({ ...d.ctx, plan: c.plan }) }, DATE))).toBeNull()
  })

  it('zaznaczony zapauzowany czeka w innym miejscu (D478): reszta od tego miejsca – blok po swojej godzinie sprzed niego zostaje', () => {
    const p = () => [flex('a', '09:00', 60), flex('x', '09:30', 30), flex('b', '11:00', 30), flex('c', '13:00', 30)]
    const sc = scenario(p()).start('a', '09:00')
    sc.raw({ k: 'block.pause', block: 'a', at: sc.at('09:05'), place: sc.at('13:00') }, '09:05')
    const d: GroupDay = { ...dayOf(sc, '10:00'), energy: { enabled: true } }
    const placed = shownOf(d, d.ctx.plan).get('a')
    // Only where the day shows the paused block away from where it began (else the case does not arise).
    expect(placed && !placed.running && placed.from > idxOfLogical(d.state.grid, lm('10:00'))).toBe(true)
    expect(restOf(d, ['a'], DATE)).toMatchObject({ atMin: lm('13:00'), take: ['c'] })
  })

  it('zaznaczony zapauzowany tam, gdzie zaczął: bloki narysowane pod jego kaflem i po nim należą do reszty', () => {
    const p = () => [flex('run', '10:46', 60), flex('k', '10:55', 15), flex('n2', '11:15', 55), flex('reg', '12:10', 45)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36'), '11:28'), energy: { enabled: true } }
    expect(restOf(d, ['run'], DATE).take).toEqual(['k', 'n2', 'reg'])
  })

  it('blok „po bloku” bloku ruszanego z miejsca kafla zostaje tuż za nim – bez dziury', () => {
    // 10:30: a 10:00 (60) not begun – its tile at 10:00, the forecast holds it at 10:30 and y after it at 11:30.
    const p = () => [flex('a', '10:00', 60), flex('y', '10:00', 30, { startMin: null, anchor: 'a' }), flex('z', '13:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()), '10:30'), energy: { enabled: true } }
    const c = shiftedRestDay(d, fileOf(DATE, p()), ['a'], 60, DATE)
    expect(startsOf(c.raw)).toEqual(startsAt({ a: '11:00', y: '12:00', z: '14:00' }))
  })

  it('zaznaczony zapauzowany, a prognoza trzyma go za wcześniejszym niezaczętym blokiem: reszta i tak od teraz – blok między teraz a nim też jedzie', () => {
    const p = () => [flex('early', '08:00', 60), flex('run', '10:46', 60), flex('k', '10:55', 15), flex('n2', '11:15', 55), flex('reg', '12:10', 45), flex('late', '14:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36'), '11:28'), energy: { enabled: true } }
    expect(restOf(d, ['run'], DATE).take).toEqual(['k', 'n2', 'reg', 'late'])
    const c = shiftedRestDay(d, fileOf(DATE, p()), ['run'], 60, DATE)
    expect(startsOf(c.raw)).toMatchObject(startsAt({ early: '08:00', k: '11:55', n2: '12:15', reg: '13:10', late: '15:00' }))
  })

  it('blok „po bloku” trwającego bloku stoi za jego końcem (prognoza) – nie jedzie z kafla pod nim w przeszłość', () => {
    // 13:00: run (60) began 10:35, paused, resumed now – ends 13:59; y after it: the forecast shows it 13:59–14:29.
    const p = () => [flex('run', '10:46', 60), flex('y', '10:46', 30, { startMin: null, anchor: 'run' }), flex('late', '16:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36').resume('run', '13:00'), '13:00'), energy: { enabled: true } }
    const c = shiftedRestDay(d, fileOf(DATE, p()), ['run'], 60, DATE)
    expect(startsOf(c.raw)).toMatchObject(startsAt({ y: '14:59', late: '17:00' }))
  })

  it('„Wcześniej”: blok „po bloku” zakładanego bloku trzyma następny za sobą tam, gdzie pokazuje go dzień (D743)', () => {
    // 10:30: a 10:00 (60) not begun – the forecast holds it 10:30–11:30, y after it 11:30–12:00; z 12:00 stays behind y.
    const p = () => [flex('a', '10:00', 60), flex('y', '10:00', 30, { startMin: null, anchor: 'a' }), flex('z', '12:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()), '10:30'), energy: { enabled: true } }
    const c = shiftedRestDay(d, fileOf(DATE, p()), ['a'], -30, DATE)
    expect(startsOf(c.raw).z).toBe(lm('12:00'))
  })

  it('stały w tle w toku okna, narysowany przed zaznaczonym – zostaje, jak blok z przodu sprzed niego', () => {
    const p = () => [fixed('fb', '08:00', 240, { background: true }), flex('fg', '08:10', 20), flex('n1', '08:55', 60), flex('late', '14:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()), '10:00'), energy: { enabled: true } }
    expect(restOf(d, ['n1'], DATE).take).toEqual(['n1', 'late'])
  })

  it('blok „po bloku” za wykładem jadącym z kotwicą (D742) – też tuż za nim; przy N mniejszym niż spóźnienie kotwicy nie cofa się', () => {
    const p = () => [flex('a', '10:00', 60), { ...lecture('b', '10:00', 20), startMin: null, anchor: 'a' }, flex('y', '10:00', 30, { startMin: null, anchor: 'b' }), flex('z', '15:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()), '10:30'), energy: { enabled: true } }
    // a 11:00–12:00, b rides 12:00–12:20, y right after it.
    expect(startsOf(shiftedRestDay(d, fileOf(DATE, p()), ['a'], 60, DATE).raw)).toMatchObject(startsAt({ a: '11:00', y: '12:20', z: '16:00' }))
    const q = () => [flex('a', '10:00', 60), flex('y', '10:00', 30, { startMin: null, anchor: 'a' })]
    const e: GroupDay = { ...dayOf(scenario(q()), '10:30'), energy: { enabled: true } }
    // +15: a's tile 10:15 – still before now, the forecast holds it 10:30–11:30; y stays where it stood (11:30), not 15 min under a.
    expect(startsOf(shiftedRestDay(e, fileOf(DATE, q()), ['a'], 15, DATE).raw)).toMatchObject(startsAt({ a: '10:15', y: '11:30' }))
  })

  it('w tle: blok w toku według planu zostaje przy regule planu (T3701) – nie jedzie spod trwającego zaznaczonego', () => {
    const p = () => [flex('bgall', '08:00', 720, { background: true }), flex('run', '10:40', 60), flex('after', '13:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35'), '11:00'), energy: { enabled: true } }
    expect(restOf(d, ['run'], DATE).take).toEqual(['after'])
  })

  it('pod trwającym zaznaczonym: blok, którego kafel zaczyna się przed jego startem, ale sięga za teraz, też jedzie; stały, którego okno minęło, zostaje (T3705)', () => {
    const p = () => [fixed('f', '09:00', 20), flex('long', '10:00', 120), flex('run', '10:40', 30), flex('after', '13:00', 30)]
    const d: GroupDay = { ...dayOf(scenario(p()).start('run', '10:35').pause('run', '10:36').resume('run', '11:00'), '11:00'), energy: { enabled: true } }
    const take = restOf(d, ['run'], DATE).take
    expect(take).toContain('after')
    expect(take).not.toContain('f')
    expect(restTilesOf(d, DATE).has('long')).toBe(true)
    expect(take).toContain('long')
  })

  it('bez modułu energii oś rysuje prognozę – reszta jak dotąd, od „teraz”', () => {
    const d = dayOf(scenario(plan()), '10:00')
    expect(restOf(d, ['n1'], DATE).atMin).toBe(lm('10:00'))
  })
})
