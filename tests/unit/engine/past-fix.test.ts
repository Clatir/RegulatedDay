/**
 * D1114: przeszłość poprawiana krawędzią – godziny minionego bloku (własny koniec, koniec zrobiony przez aplikację, pauza, sesja, blok niezaczęty, blok
 * dopisany wstecz), „Nie odbył się”, „Coś innego”, „Wolne” i luki „co tu było?”. Zdarzenia bloków pisze sam timer (`timerAction`), poprawki – `pastChange`;
 * każda ma „Cofnij”, które oddaje dzień jak był albo nie robi nic.
 */
import { describe, expect, it } from 'vitest'
import { dayRaw, putBlock, type Raw } from '@shared/data/dayEdits'
import { computeDay, type DayContext } from '@shared/engine/day'
import { dayPlan } from '@shared/engine/createDay'
import { computeEnergy } from '@shared/engine/energy'
import { blockEvidence } from '@shared/engine/game'
import { logicalSpan } from '@shared/engine/grid'
import { addedFields, PAST_TEXT, pastActFrom, pastChange, pastChangeBack, pastEdges, pastEndDrafts, pastGaps, pastRunDrafts, pastUndoFrom, type PastAct, type PastUndo } from '@shared/engine/pastFix'
import { ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { horizonDay, type HorizonDay } from '@shared/engine/week'
import { ROUTINE_CATEGORY } from '@shared/model/categories'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { dayEnd } from '@shared/time/day'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const own = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const PLAN = [own('a', '09:00', 90), own('b', '11:30', 30), own('c', '20:00', 30)]

/** A day whose log is written by the app's own code: the clicks by `timerAction`, the corrections by `pastChange`, each followed by its file. */
class Day {
  readonly s: Scenario
  raw: Raw | null = null
  constructor(
    readonly plan: PlanBlock[] = PLAN,
    readonly date = DATE
  ) {
    this.s = new Scenario({ date, plan })
  }
  ctx(now: string) {
    return this.ctxAt(this.s.at(now))
  }
  ctxAt(t: number) {
    const file = this.raw ? dayFileFrom(this.raw, this.date) : null
    return this.s.contextAt(t, { plan: dayPlan(this.s.snapshot, file) })
  }
  state(now: string) {
    return computeDay(this.ctx(now))
  }
  click(act: TimerAction, now: string) {
    const ctx = this.ctx(now)
    const r = timerAction(ctx, computeDay(ctx), act, ctx.now)
    if (!r.ok) throw new Error(r.why)
    this.s.write(r.events, this.s.at(now))
    return this
  }
  /** The change written, with what its „Cofnij” holds; a text – refused, nothing written. */
  change(act: PastAct, now: string | number): PastUndo | string {
    const t = typeof now === 'number' ? now : this.s.at(now)
    const ctx = this.ctxAt(t)
    const r = pastChange(ctx, computeDay(ctx), this.raw, act, t)
    if (typeof r === 'string') return r
    const n = this.s.events.length
    this.s.write(r.drafts, t)
    if (r.after) this.raw = r.after
    return { ...r.undo, day: this.date, written: this.s.events.slice(n).map((e) => e.id) }
  }
  back(u: PastUndo | string, now: string | number): string | null {
    if (typeof u === 'string') throw new Error(u)
    const t = typeof now === 'number' ? now : this.s.at(now)
    const ctx = this.ctxAt(t)
    const sent = pastUndoFrom(JSON.parse(JSON.stringify(u)))!
    const r = pastChangeBack(ctx, computeDay(ctx), this.raw, sent, t)
    if (typeof r === 'string') return r
    this.s.write(r.drafts, t)
    if (r.after) this.raw = r.after
    return null
  }
  /** „9:20–10:35 ✓” of a block as the log has it now; null – it did not run. */
  ran(id: string, now: string): string | null {
    const st = this.state(now)
    const f = st.facts.blocks.get(id)
    if (f?.startedAt == null) return null
    const clock = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
    const x = logicalSpan(st.grid, f.startedAt, f.endedAt ?? f.startedAt)
    return `${clock(x.startMin)}–${f.endedAt == null ? '' : clock(x.endMin)}`
  }
  file(id: string) {
    return this.raw ? dayFileFrom(this.raw, this.date).blocks.find((b) => b.id === id) : undefined
  }
}

const hours = (id: string, from: string, to: string): PastAct => ({ k: 'hours', block: id, startMin: lm(from), endMin: lm(to) })
/** The block `a` clicked at 9:00 and ended by „Skończyłem” at 10:30. */
const worked = (plan?: PlanBlock[]) => new Day(plan).click({ a: 'start', block: 'a' }, '09:00').click({ a: 'finish', block: 'a' }, '10:30')

describe('D1114 – godziny minionego bloku', () => {
  it('początek i koniec skończonego bloku; plan zostaje, „Cofnij” oddaje oba', () => {
    const d = worked()
    const u = d.change(hours('a', '09:20', '10:35'), '11:05')
    expect(d.ran('a', '11:05')).toBe('9:20–10:35')
    expect(pastEdges(d.state('11:05'), 'a')).toMatchObject({ startMin: lm('09:20'), endMin: lm('10:35'), planned: { startMin: lm('09:00'), endMin: lm('10:30') }, start: true, ran: true })
    expect(d.raw).toBeNull()
    // The correction says what was, so the day's proposal, the budget and the energy count it.
    expect(blockEvidence(d.ctx('11:05'), d.state('11:05'))[0]!.corrected).toEqual({ start: true, end: true })
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.ran('a', '11:06')).toBe('9:00–10:30')
    expect(d.back(u, '11:07')).toBe(PAST_TEXT.undone)
  })

  it('oba końce za starym końcem albo przed starym początkiem', () => {
    for (const [from, to] of [
      ['10:40', '11:00'],
      ['07:00', '08:00']
    ] as const) {
      const d = worked()
      const u = d.change(hours('a', from, to), '11:05')
      expect(d.ran('a', '11:05')).toBe(`${from.replace(/^0/, '')}–${to.replace(/^0/, '')}`)
      expect(d.back(u, '11:06')).toBeNull()
      expect(d.ran('a', '11:06')).toBe('9:00–10:30')
    }
  })

  it('koniec zrobiony przez aplikację: cofnięty i podany przez Ciebie, jak w rytuale', () => {
    const d = new Day().click({ a: 'start', block: 'a' }, '09:00')
    d.s.write([{ k: 'block.end', block: 'a', at: d.s.at('10:30'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], d.s.at('10:45'))
    const t = d.s.at('11:05')
    const ctx = d.ctx('11:05')
    expect(pastEndDrafts(ctx, computeDay(ctx), 'a', d.s.at('09:50'), t)!.map((e) => e.k)).toEqual(['undo', 'block.end'])
    const u = d.change(hours('a', '08:30', '08:50'), '11:05')
    expect(d.ran('a', '11:05')).toBe('8:30–8:50')
    expect(d.state('11:05').facts.blocks.get('a')!.done).toBe(true)
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.ran('a', '11:06')).toBe('9:00–10:30')
    expect(d.state('11:06').facts.blocks.get('a')!.endRule).toBe('twoQuestions')
  })

  it('blok z pauzą: początek przed pierwszą przerwą, koniec także przed pauzą – przebieg po nim znika', () => {
    const d = new Day()
      .click({ a: 'start', block: 'a' }, '09:00')
      .click({ a: 'pause' }, '09:30')
      .click({ a: 'start', block: 'a' }, '10:00')
      .click({ a: 'finish', block: 'a' }, '10:30')
    expect(pastEdges(d.state('11:05'), 'a')).toMatchObject({ latestStart: lm('09:25'), earliestEnd: lm('09:05'), latestEnd: lm('11:05') })
    expect(d.change(hours('a', '09:45', '10:30'), '11:05')).toBe('początek musi być przed pierwszą przerwą (09:30)')
    const u1 = d.change(hours('a', '09:10', '10:20'), '11:05')
    expect(d.state('11:05').facts.blocks.get('a')!.runs.map((r) => [r.from, r.to])).toEqual([
      [310, 330],
      [360, 380]
    ])
    const u2 = d.change(hours('a', '09:10', '09:20'), '11:06')
    expect(d.ran('a', '11:06')).toBe('9:10–9:20')
    expect(d.state('11:06').facts.blocks.get('a')!.runs).toHaveLength(1)
    // The first change is under the second: it goes only after it.
    expect(d.back(u1, '11:07')).toBe(PAST_TEXT.closed)
    expect(d.back(u2, '11:08')).toBeNull()
    expect(d.ran('a', '11:08')).toBe('9:10–10:20')
    expect(d.back(u1, '11:09')).toBeNull()
    expect(d.ran('a', '11:09')).toBe('9:00–10:30')
    expect(d.state('11:09').facts.blocks.get('a')!.runs).toHaveLength(2)
  })

  it('blok zaparkowany po starcie zostaje na liście „Zaparkowane” – poprawia się tylko godzina', () => {
    const d = new Day().click({ a: 'start', block: 'a' }, '09:00').click({ a: 'park', block: 'a' }, '10:00')
    expect(d.state('10:00').facts.blocks.get('a')!.parkedBegun).not.toBeNull()
    d.change(hours('a', '09:00', '09:45'), '11:05')
    expect(d.ran('a', '11:05')).toBe('9:00–9:45')
    expect(d.state('11:05').facts.blocks.get('a')!.parkedBegun).not.toBeNull()
  })

  it('zaparkowany po pauzie: koniec najwcześniej po wznowieniu – krawędź tam staje, a wpisana godzina mówi dlaczego', () => {
    const d = new Day()
      .click({ a: 'start', block: 'a' }, '09:00')
      .click({ a: 'pause' }, '09:35')
      .click({ a: 'start', block: 'a' }, '10:30')
      .click({ a: 'park', block: 'a' }, '10:50')
    const edges = pastEdges(d.state('11:05'), 'a')!
    expect(edges.earliestEnd).toBe(lm('10:35'))
    expect(d.change(hours('a', '09:00', '10:15'), '11:05')).toBe(PAST_TEXT.parked('10:30'))
    // Every end the edge offers can be written, and the block stays on the list.
    for (let end = edges.earliestEnd; end <= edges.latestEnd; end += 5) {
      const u = d.change({ k: 'hours', block: 'a', startMin: lm('09:00'), endMin: end }, '11:05')
      expect(typeof u, String(end)).toBe('object')
      expect(pastEdges(d.state('11:05'), 'a')!.endMin).toBe(end)
      expect(d.state('11:05').facts.blocks.get('a')!.parkedBegun).not.toBeNull()
    }
  })

  it('sesja: tylko koniec – początku nie da się cofnąć (D192); niezaczęta nie ma krawędzi', () => {
    const s = block({ id: 'ses', cat: 'sesja', at: '09:00', min: 90, fixed: true, origin: 'session' })
    const missed = new Day([s])
    expect(pastEdges(missed.state('11:05'), 'ses')).toBeNull()
    const d = new Day([s]).click({ a: 'start', block: 'ses' }, '09:10').click({ a: 'finish', block: 'ses' }, '10:20')
    expect(pastEdges(d.state('11:05'), 'ses')).toMatchObject({ start: false, ran: true })
    expect(d.change(hours('ses', '09:00', '10:20'), '11:05')).toBe(PAST_TEXT.session)
    expect(typeof d.change(hours('ses', '09:10', '10:00'), '11:05')).toBe('object')
    expect(d.ran('ses', '11:05')).toBe('9:10–10:00')
  })

  it('blok niezaczęty: podane godziny znaczą, że się odbył – o nich, nie o tych z planu', () => {
    const d = new Day()
    expect(pastEdges(d.state('11:05'), 'a')).toMatchObject({ startMin: lm('09:00'), endMin: lm('10:30'), ran: false, planned: { startMin: lm('09:00'), endMin: lm('10:30') } })
    const u = d.change(hours('a', '09:20', '10:30'), '11:05')
    expect(d.ran('a', '11:05')).toBe('9:20–10:30')
    expect(d.state('11:05').facts.blocks.get('a')).toMatchObject({ done: true, startHow: 'given' })
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.ran('a', '11:06')).toBeNull()
  })

  it('czego nie ma: biegnący, zapauzowany, zaparkowany, odwołany, przyszły; godzina po „teraz”, koniec przed początkiem', () => {
    const run = new Day().click({ a: 'start', block: 'a' }, '09:00')
    expect(pastEdges(run.state('09:30'), 'a')).toBeNull()
    expect(pastEdges(run.click({ a: 'pause' }, '09:30').state('11:05'), 'a')).toBeNull()
    expect(pastEdges(new Day().click({ a: 'park', block: 'a' }, '08:00').state('11:05'), 'a')).toBeNull()
    expect(pastEdges(new Day().click({ a: 'cancel', block: 'a' }, '08:00').state('11:05'), 'a')).toBeNull()
    expect(pastEdges(new Day().state('11:05'), 'c')).toBeNull()
    const d = worked()
    expect(d.change(hours('a', '09:00', '11:10'), '11:05')).toBe(PAST_TEXT.future)
    expect(d.change(hours('a', '10:00', '10:00'), '11:05')).toBe(PAST_TEXT.order)
  })

  it('dzień miniony do 04:00, także zamknięty i zamrożony – jak w rytuale; ocena zostaje', () => {
    const d = new Day([own('n', '02:00', 60)]).click({ a: 'start', block: 'n' }, '02:00').click({ a: 'finish', block: 'n' }, '03:00')
    const next = dayEnd(DATE) + 5 * 3_600_000
    d.s.write([{ k: 'ritual.close', at: next - 1000, how: 'ritual' }], next - 1000)
    expect(pastEdges(computeDay(d.ctxAt(next)), 'n')).toMatchObject({ latestEnd: 28 * 60 })
    const u = d.change({ k: 'hours', block: 'n', startMin: 26 * 60, endMin: 28 * 60 }, next)
    expect(typeof u).toBe('object')
    const f = computeDay(d.ctxAt(next)).facts.blocks.get('n')!
    expect([f.startedAt, f.endedAt]).toEqual([22 * 60, 24 * 60])
    expect(d.back(u, next + 1000)).toBeNull()
  })

  it('godziny na dzień zmiany czasu (25 h): poprawka końca nie rusza początku', () => {
    const d = new Day([own('a', '09:00', 90)], '2026-10-25').click({ a: 'start', block: 'a' }, '09:00').click({ a: 'finish', block: 'a' }, '10:30')
    d.change(hours('a', '09:00', '10:45'), '11:05')
    expect(d.ran('a', '11:05')).toBe('9:00–10:45')
  })

  it('rytuał poprawia koniec tą samą regułą – także przed ostatnią pauzą', () => {
    const d = new Day()
      .click({ a: 'start', block: 'a' }, '09:00')
      .click({ a: 'pause' }, '09:30')
      .click({ a: 'start', block: 'a' }, '10:00')
    d.s.write([{ k: 'block.end', block: 'a', at: d.s.at('11:20'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], d.s.at('11:30'))
    const ctx = d.ctx('21:00')
    const st = computeDay(ctx)
    const row = ritualRows(st, null).find((r) => r.kind === 'silent')!
    d.s.write(ritualAnswer(st, row, 'endedAt', ctx.now, d.s.at('09:20'), 'a', ctx.plan, ctx)!, ctx.now)
    expect(d.ran('a', '21:00')).toBe('9:00–9:20')
  })

  it('rytuał: „Skończył się o …” z tą samą godziną, którą zapisała aplikacja, też jest odpowiedzią – wiersz znika', () => {
    const d = new Day().click({ a: 'start', block: 'a' }, '09:00')
    d.s.write([{ k: 'block.end', block: 'a', at: d.s.at('11:20'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], d.s.at('11:30'))
    const ctx = d.ctx('21:00')
    const st = computeDay(ctx)
    const row = ritualRows(st, null).find((r) => r.kind === 'silent')!
    expect(row).toMatchObject({ answered: false })
    const drafts = ritualAnswer(st, row, 'endedAt', ctx.now, d.s.at('11:20'), 'a', ctx.plan, ctx)!
    expect(drafts.map((e) => e.k)).toEqual(['undo', 'block.end'])
    d.s.write(drafts, ctx.now)
    expect(d.ran('a', '21:00')).toBe('9:00–11:20')
    expect(ritualRows(d.state('21:01'), null).filter((r) => r.kind === 'silent' && r.items.some((i) => i.block === 'a'))).toEqual([])
  })

  it('rytuał: wiersz bloku, który skończył się sam po odejściu, liczy koniec tą samą regułą – także przed pauzą', () => {
    const d = new Day()
      .click({ a: 'start', block: 'a' }, '09:00')
      .click({ a: 'pause' }, '09:30')
      .click({ a: 'start', block: 'a' }, '10:00')
    d.s.write([{ k: 'block.end', block: 'a', at: d.s.at('13:00'), done: null, rule: 'limit', autoRule: 'limit' }], d.s.at('13:00'))
    const ctx = d.ctx('21:00')
    const st = computeDay(ctx)
    const row = ritualRows(st, null).find((r) => r.kind === 'away')!
    d.s.write(ritualAnswer(st, row, 'endedAt', ctx.now, d.s.at('09:20'), null, ctx.plan, ctx)!, ctx.now)
    expect(d.ran('a', '21:00')).toBe('9:00–9:20')
    expect(d.state('21:01').facts.blocks.get('a')!.runs).toHaveLength(1)
    expect(ritualRows(d.state('21:01'), null).find((r) => r.kind === 'away' && !('answered' in r && r.answered))).toBeUndefined()
  })
})

describe('D1114 – blok dopisany wstecz', () => {
  it('jest w planie i od razu odbyty; energia go liczy, a „Cofnij” zabiera oba', () => {
    const d = worked()
    d.s.checkin('06:40', { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] })
    const at = d.s.at('11:05')
    const before = computeEnergy(d.ctxAt(at), computeDay(d.ctxAt(at))).now!.head
    const u = d.change({ k: 'add', block: own('z', '10:35', 30, { costs: { head: 20, emotions: 0, senses: 0, body: 0 } }) }, '11:05')
    expect(d.ran('z', '11:05')).toBe('10:35–11:05')
    expect(d.state('11:05').facts.blocks.get('z')).toMatchObject({ done: true, startHow: 'plan', addedPast: true })
    expect(computeEnergy(d.ctxAt(at), computeDay(d.ctxAt(at))).now!.head).toBeLessThan(before - 15)
    expect(d.file('z')).toMatchObject({ startMin: lm('10:35'), durationMin: 30 })
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.ran('z', '11:06')).toBeNull()
    expect(d.file('z')).toBeUndefined()
    expect(d.back(u, '11:07')).toBe(PAST_TEXT.undone)
  })

  it('jego godziny w planie idą za poprawką; „Cofnij” dopisania zabiera go także po niej', () => {
    const d = worked()
    const add = d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    const fix = d.change(hours('z', '10:40', '11:00'), '11:05')
    expect(d.ran('z', '11:05')).toBe('10:40–11:00')
    expect(d.file('z')).toMatchObject({ startMin: lm('10:40'), durationMin: 20 })
    // No plan of its own to compare with: its plan is what happened.
    expect(pastEdges(d.state('11:05'), 'z')!.planned).toBeNull()
    expect(d.back(fix, '11:06')).toBeNull()
    expect([d.ran('z', '11:06'), d.file('z')!.startMin, d.file('z')!.durationMin]).toEqual(['10:35–11:05', lm('10:35'), 30])
    d.change(hours('z', '10:40', '11:00'), '11:07')
    expect(d.back(add, '11:08')).toBeNull()
    expect(d.ran('z', '11:08')).toBeNull()
    expect(d.file('z')).toBeUndefined()
  })

  it('kończy się po „teraz” – to zwykły nowy blok (odmowa); zaczęty jeszcze raz – „Cofnij” odmawia', () => {
    const d = worked()
    expect(d.change({ k: 'add', block: own('z', '10:45', 30) }, '11:05')).toBe(PAST_TEXT.notPast)
    expect(d.raw).toBeNull()
    const u = d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.s.write([{ k: 'block.restart', block: 'z', at: d.s.at('11:06') }], d.s.at('11:06'))
    expect(d.back(u, '11:07')).toBe(PAST_TEXT.closed)
  })
})

describe('T6667 – pole bloku dopisanego wstecz', () => {
  const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })
  it('energia liczy koszt zmieniony po dopisaniu; „Cofnij” oddaje poprzedni', () => {
    const d = worked()
    d.s.checkin('06:40', { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] })
    const at = d.s.at('11:05')
    const head = () => computeEnergy(d.ctxAt(at), computeDay(d.ctxAt(at))).now!.head
    d.change({ k: 'add', block: own('z', '10:35', 30, { costs: costs(5) }) }, '11:05')
    const was = head()
    const u = d.change({ k: 'fields', block: 'z', fields: { costs: costs(40) } }, '11:05')
    expect(head()).toBeLessThan(was - 15)
    expect(d.back(u, '11:05')).toBeNull()
    expect(head()).toBe(was)
  })
  it('bez zmiany – nic; koniec po „teraz” – odmowa; blok, który naprawdę biegł, i zaczęty jeszcze raz – to nie ta droga', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 25) }, '11:05')
    const n = d.s.events.length
    d.change({ k: 'fields', block: 'z', fields: { categoryId: 'inne', durationMin: 25 } }, '11:05')
    expect(d.s.events.length).toBe(n)
    expect(d.change({ k: 'fields', block: 'z', fields: { durationMin: 40 } }, '11:05')).toBe(PAST_TEXT.future)
    expect(d.change({ k: 'fields', block: 'a', fields: { name: 'X' } }, '11:05')).toBe(PAST_TEXT.gone)
    const u = d.change({ k: 'fields', block: 'z', fields: { name: 'X' } }, '11:05')
    d.s.write([{ k: 'block.restart', block: 'z', at: d.s.at('11:06') }], d.s.at('11:06'))
    expect(d.change({ k: 'fields', block: 'z', fields: { name: 'Y' } }, '11:07')).toBe(PAST_TEXT.gone)
    expect(d.back(u, '11:07')).toBe(PAST_TEXT.closed)
  })
  it('to samo pole zmienione potem jeszcze raz: „Cofnij” pierwszej odmawia, po kolei – oddaje obie', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 25) }, '11:05')
    const u1 = d.change({ k: 'fields', block: 'z', fields: { categoryId: 'trening' } }, '11:05')
    const u2 = d.change({ k: 'fields', block: 'z', fields: { categoryId: 'posilek' } }, '11:06')
    expect(d.back(u1, '11:07')).toBe(PAST_TEXT.closed)
    expect(d.back(u2, '11:07')).toBeNull()
    expect(d.back(u1, '11:08')).toBeNull()
    expect([d.file('z')!.categoryId, d.state('11:08').facts.blocks.get('z')!.planned!.categoryId]).toEqual(['inne', 'inne'])
    expect(d.back(u1, '11:09')).toBe(PAST_TEXT.undone)
  })
  it('rutyna wybrana w panelu nie zmienia mu długości: godziny są tym, co było; długość podana wprost – tak', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 25) }, '11:05')
    // What the panel sends for a routine (`pickRoutine`): its usual length with it.
    d.change({ k: 'fields', block: 'z', fields: addedFields({ routine: 'r', durationMin: 10 }) }, '11:05')
    const f = d.state('11:05').facts.blocks.get('z')!
    expect([d.file('z')!.routine, d.file('z')!.durationMin, f.endedAt! - f.startedAt!, f.planned!.routine]).toEqual(['r', 25, 25, 'r'])
    expect(addedFields({ durationMin: 10 })).toEqual({ durationMin: 10 })
    expect(addedFields({ routine: null, durationMin: 10 })).toEqual({ routine: null, durationMin: 10 })
  })
  it('koszt rutyny zmieniony po dopisaniu nie jest zmianą bloku (D512): przebieg stoi, a przepisany z innym polem niesie koszt, z którym blok był', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 25, { categoryId: ROUTINE_CATEGORY, routine: 'r' }) }, '11:05')
    const ctx: DayContext = { ...d.ctx('11:06'), routineCosts: { r: costs(30) } }
    const st = computeDay(ctx)
    expect(st.blocks.find((b) => b.id === 'z')!.routineCosts).toEqual(costs(30))
    expect(pastRunDrafts(ctx, st, ['z'], ctx.now)).toEqual([])
    const planned = (fields: Partial<PlanBlock>) => {
      const r = pastChange(ctx, st, d.raw, { k: 'fields', block: 'z', fields }, ctx.now)
      return typeof r === 'string' ? r : (r.drafts.find((e) => e.k === 'block.start') as { planned?: { routineCosts?: unknown } }).planned
    }
    expect(planned({ name: 'Poranna' })).toMatchObject({ name: 'Poranna', routineCosts: null })
    expect(planned({ routine: null })).toMatchObject({ routine: null, routineCosts: null })
  })
})

describe('D1114 – „Usuń” bloku dopisanego wstecz', () => {
  it('znika z planu razem z przebiegiem; „Cofnij” oddaje wpis pliku co do pola i przebieg', () => {
    const d = worked()
    const add = d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    // A field of a newer version in its entry comes back too.
    d.raw = { ...d.raw, blocks: (d.raw!.blocks as Raw[]).map((b) => ({ ...b, przyszle: 1 })) }
    const before = d.raw
    const u = d.change({ k: 'remove', blocks: ['z'] }, '11:06')
    expect([d.ran('z', '11:06'), d.file('z')]).toEqual([null, undefined])
    expect(d.state('11:06').blocks.map((b) => b.id)).not.toContain('z')
    // The message of the adding still stands: nothing is left of it to take back.
    expect(d.back(add, '11:06')).toBe(PAST_TEXT.undone)
    expect(d.back(u, '11:07')).toBeNull()
    expect(d.ran('z', '11:07')).toBe('10:35–11:05')
    expect(d.raw).toEqual(before)
    expect(d.state('11:07').facts.blocks.get('z')!.addedPast).toBe(true)
    expect(d.back(u, '11:08')).toBe(PAST_TEXT.undone)
    expect(d.back(add, '11:09')).toBeNull()
    expect([d.ran('z', '11:09'), d.file('z')]).toEqual([null, undefined])
  })
  it('blok, który naprawdę biegł – nie tą drogą, także razem z dopisanym (D336: przebieg zostaje); dopisany wrócił do planu inaczej – „Cofnij” odmawia', () => {
    const d = worked()
    // Its entry is in the day's file, as that of any block of yours: only what it ran tells them apart.
    d.raw = putBlock(dayRaw(null, DATE), PLAN[0]!)
    expect(d.change({ k: 'remove', blocks: ['a'] }, '11:05')).toBe(PAST_TEXT.gone)
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    expect(d.change({ k: 'remove', blocks: ['z', 'a'] }, '11:05')).toBe(PAST_TEXT.gone)
    const kept = d.raw!
    const u = d.change({ k: 'remove', blocks: ['z'] }, '11:06')
    d.raw = kept
    expect(d.back(u, '11:07')).toBe(PAST_TEXT.closed)
  })
})

describe('D1114 – „Nie odbył się”, „Coś innego”, „Wolne”', () => {
  it('„Nie odbył się”: przebieg znika, blok planu jest odwołany; „Cofnij” oddaje przebieg z pauzą', () => {
    const d = new Day()
      .click({ a: 'start', block: 'a' }, '09:00')
      .click({ a: 'pause' }, '09:30')
      .click({ a: 'start', block: 'a' }, '10:00')
      .click({ a: 'finish', block: 'a' }, '10:30')
    const u = d.change({ k: 'off', block: 'a' }, '11:05')
    expect(d.ran('a', '11:05')).toBeNull()
    expect(d.state('11:05').facts.blocks.get('a')!.cancelledAt).not.toBeNull()
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.state('11:06').facts.blocks.get('a')).toMatchObject({ cancelledAt: null, done: true })
    expect(d.state('11:06').facts.blocks.get('a')!.runs).toHaveLength(2)
  })

  it('„Coś innego”: tamten się nie odbył, ten tak – jedno „Cofnij” obu', () => {
    const d = new Day()
    const u = d.change({ k: 'instead', block: 'a', with: own('z', '09:00', 90) }, '11:05')
    expect([d.ran('a', '11:05'), d.ran('z', '11:05')]).toEqual([null, '9:00–10:30'])
    expect(d.state('11:05').facts.blocks.get('a')!.cancelledAt).not.toBeNull()
    expect(d.back(u, '11:06')).toBeNull()
    expect(d.state('11:06').facts.blocks.get('a')?.cancelledAt ?? null).toBeNull()
    expect(d.file('z')).toBeUndefined()
  })

  it('Twoja późniejsza zmiana bloku odmawia „Cofnij” całości; zdarzenie samej aplikacji – nie', () => {
    const d = worked()
    const u = d.change(hours('a', '09:20', '10:35'), '11:05')
    // An end by the leader of another computer that had not seen yours yet, laid in the log after the correction – of this very block – and a rating.
    d.s.write([{ k: 'block.end', block: 'a', at: d.s.at('10:45'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }, { k: 'block.felt', block: 'a', at: d.s.at('11:05'), felt: 'planned', autoRule: 'dayFelt' }], d.s.at('11:06'))
    expect(d.back(u, '11:07')).toBeNull()
    const again = d.change(hours('a', '09:20', '10:35'), '11:08')
    d.s.write([{ k: 'block.restart', block: 'a', at: d.s.at('11:09') }], d.s.at('11:09'))
    expect(d.back(again, '11:10')).toBe(PAST_TEXT.closed)
  })
})

describe('D1114 – luki „co tu było?”', () => {
  const at = (d: Day, now: string, spans: Array<[string, string]>, today = true) => pastGaps(d.state(now), spans.map(([a, b]) => ({ startMin: lm(a), endMin: lm(b) })), today).map((g) => [g.startMin, g.endMin])
  const TILES: Array<[string, string]> = [
    ['09:00', '10:30'],
    ['20:00', '20:30']
  ]
  it('między kafelkami i od ostatniego do „teraz”, od 15 min; nie przed pierwszym', () => {
    const d = worked()
    expect(at(d, '11:05', TILES)).toEqual([[lm('10:30'), lm('11:05')]])
    expect(at(d, '10:40', TILES)).toEqual([])
    expect(at(d, '13:00', [['09:00', '10:30'], ['11:00', '11:30'], ['11:20', '12:50']])).toEqual([[lm('10:30'), lm('11:00')]])
  })
  it('dzień, w którym nic nie zaczęto, nie pyta – brak danych to brak danych', () => {
    expect(at(new Day(), '13:00', TILES)).toEqual([])
  })
  it('„Wolne”, prośba i „Odcinam się” wypełniają lukę; „Cofnij” ją oddaje', () => {
    const d = worked()
    const u = d.change({ k: 'free', startMin: lm('10:30'), endMin: lm('11:05') }, '11:05')
    expect(at(d, '11:05', TILES)).toEqual([])
    expect(at(d, '12:00', TILES)).toEqual([[lm('11:05'), lm('12:00')]])
    expect(d.back(u, '11:06')).toBeNull()
    expect(at(d, '11:06', TILES)).toEqual([[lm('10:30'), lm('11:06')]])
    const r = worked()
    r.s.request('r1', '10:30', '11:00')
    expect(at(r, '11:10', TILES)).toEqual([])
    const o = worked()
    o.s.disconnect('10:30', null)
    expect(at(o, '11:30', TILES)).toEqual([])
  })
  it('dzień miniony: tylko między kafelkami; dziś po zamknięciu dnia – do zamknięcia', () => {
    const d = worked()
    const spans: Array<[string, string]> = [['09:00', '10:30'], ['12:00', '12:30']]
    expect(pastGaps(computeDay(d.ctxAt(dayEnd(DATE) + 3_600_000)), spans.map(([a, b]) => ({ startMin: lm(a), endMin: lm(b) })), false)).toEqual([{ startMin: lm('10:30'), endMin: lm('12:00') }])
    d.s.write([{ k: 'ritual.close', at: d.s.at('13:00'), how: 'ritual' }], d.s.at('13:00'))
    expect(at(d, '15:00', spans)).toEqual([[lm('10:30'), lm('12:00')], [lm('12:30'), lm('13:00')]])
  })
})

describe('D1114 – kolumny „Tygodnia” i „3 dni” z tych samych reguł', () => {
  const past = (x: HorizonDay) => Object.fromEntries(x.blocks.filter((b) => b.past).map((b) => [b.id, b.past]))
  it('dziś: krawędzie i luki jak na osi dnia; dzień do przodu, „Agenda” i miesiąc – bez nich', () => {
    const d = worked()
    const ctx = d.ctx('12:30')
    const st = computeDay(ctx)
    const day = horizonDay(ctx, 'today', null, { assumePlan: true })
    expect(past(day)).toEqual({ a: pastEdges(st, 'a'), b: pastEdges(st, 'b') })
    expect(past(day).a).toMatchObject({ startMin: lm('09:00'), endMin: lm('10:30'), ran: true })
    expect(day.gaps).toEqual([{ startMin: lm('10:30'), endMin: lm('11:30') }, { startMin: lm('12:00'), endMin: lm('12:30') }])
    for (const none of [horizonDay(ctx, 'today', null, { curve: false }), horizonDay({ ...ctx, now: d.s.at('04:00') - 86_400_000 }, 'future')]) {
      expect(past(none)).toEqual({})
      expect(none.gaps).toBeUndefined()
    }
  })
  it('dzień miniony, także zamrożony: poprawka z „dziś” jest na jego osi; dzień bez śladu ma krawędzie bloków planu, a nie pyta', () => {
    const d = worked()
    const after = dayEnd(DATE) + 3_600_000
    const know: Record<string, number> = {}
    for (const e of d.s.events) know[e.c] = Math.max(know[e.c] ?? -1, e.n)
    d.change(hours('a', '09:20', '10:35'), after)
    const day = horizonDay(d.ctxAt(after), 'past', { know, grade: {} })
    expect(past(day).a).toMatchObject({ startMin: lm('09:20'), endMin: lm('10:35'), planned: { startMin: lm('09:00'), endMin: lm('10:30') } })
    expect(day.gaps?.[0]).toEqual({ startMin: lm('10:35'), endMin: lm('11:30') })
    const quiet = new Day()
    const none = horizonDay(quiet.ctxAt(after), 'past')
    expect(past(none).a).toEqual(pastEdges(computeDay(quiet.ctxAt(after)), 'a'))
    expect(past(none).a).toMatchObject({ ran: false })
    expect(none.gaps).toBeUndefined()
  })
})

describe('D1114 – przez most', () => {
  it('przyjmuje tylko znane działania; blok czyta jak plik dnia', () => {
    expect(pastActFrom({ k: 'hours', block: 'a', startMin: 540, endMin: 600 })).toEqual({ k: 'hours', block: 'a', startMin: 540, endMin: 600 })
    expect(pastActFrom({ k: 'hours', block: 'a', startMin: '9', endMin: 600 })).toBeNull()
    expect(pastActFrom({ k: 'add', block: { id: 'z' } })).toBeNull()
    const z = own('z', '09:00', 30)
    expect(pastActFrom(JSON.parse(JSON.stringify({ k: 'add', block: z })))).toMatchObject({ k: 'add', block: { id: 'z', startMin: 540, durationMin: 30 } })
    expect(pastActFrom({ k: 'inne' })).toBeNull()
    // T6667: fields of the panel only – never what the block is, where it came from, nor its group.
    expect(pastActFrom({ k: 'fields', block: 'z', fields: { categoryId: 'trening', variantId: null, id: 'x', origin: 'session', alongside: 'a' } })).toEqual({ k: 'fields', block: 'z', fields: { categoryId: 'trening', variantId: null } })
    expect(pastActFrom({ k: 'fields', block: 'z', fields: { origin: 'session' } })).toBeNull()
    expect(pastActFrom({ k: 'remove', blocks: ['z', 7] })).toEqual({ k: 'remove', blocks: ['z'] })
    expect(pastActFrom({ k: 'remove', blocks: [] })).toBeNull()
    expect(pastUndoFrom({ day: 'x' })).toBeNull()
    const edit = { path: ['blocks', '#z', 'categoryId'], base: 'inne', value: 'trening' }
    expect(pastUndoFrom({ day: DATE, written: ['e1'], blocks: ['z'], added: [], edits: [edit, { path: ['sessions', 'ny'], base: 'no', value: 'yes' }, { path: 'blocks' }] })).toEqual({ day: DATE, written: ['e1'], blocks: ['z'], added: [], edits: [edit] })
  })
  it('blok z pliku nieznający pól tej wersji zostaje z nimi po poprawce', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.raw = putBlock(dayRaw({ ...d.raw, przyszle: 1 }, DATE), d.file('z')!)
    d.change(hours('z', '10:40', '11:00'), '11:05')
    expect(d.raw).toMatchObject({ przyszle: 1 })
  })
})
