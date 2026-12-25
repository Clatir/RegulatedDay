/**
 * D1114: przeszłość poprawiana krawędzią – godziny minionego bloku (własny koniec, koniec zrobiony przez aplikację, pauza, sesja, blok niezaczęty, blok
 * dopisany wstecz), „Nie odbył się”, „Coś innego”, „Wolne” i luki „co tu było?”. Zdarzenia bloków pisze sam timer (`timerAction`), poprawki – `pastChange`;
 * każda ma „Cofnij”, które oddaje dzień jak był albo nie robi nic.
 */
import { describe, expect, it } from 'vitest'
import { dayRaw, patchedBlock, putBlock, type Raw } from '@shared/data/dayEdits'
import { CLICK_UNDO_TEXT, clickUndoEvents } from '@shared/engine/clickUndo'
import { computeDay } from '@shared/engine/day'
import { dayPlan } from '@shared/engine/createDay'
import { computeEnergy } from '@shared/engine/energy'
import { blockEvidence } from '@shared/engine/game'
import { logicalSpan } from '@shared/engine/grid'
import { groupLogUndo } from '@shared/engine/groupEdit'
import { addedPast, PAST_TEXT, pastActFrom, pastChange, pastChangeBack, pastEdges, pastEndDrafts, pastGaps, pastUndoFrom, type PastAct, type PastUndo } from '@shared/engine/pastFix'
import { copiedDay } from '@shared/engine/planEdit'
import { requestAction } from '@shared/engine/requests'
import { ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { timerAction, type TimerAction, type TimerDraft } from '@shared/engine/timer'
import { horizonDay, type HorizonDay } from '@shared/engine/week'
import { ROUTINE_CATEGORY } from '@shared/model/categories'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import type { RoutineCosts } from '@shared/model/routines'
import { dayEnd } from '@shared/time/day'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const own = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const PLAN = [own('a', '09:00', 90), own('b', '11:30', 30), own('c', '20:00', 30)]

/** A day whose log is written by the app's own code: the clicks by `timerAction`, the corrections by `pastChange`, each followed by its file. */
class Day {
  readonly s: Scenario
  raw: Raw | null = null
  /** What the routines cost now, as the app knows them. */
  routines: RoutineCosts | undefined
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
    return this.s.contextAt(t, { plan: dayPlan(this.s.snapshot, file), ...(this.routines ? { routineCosts: this.routines } : {}) })
  }
  state(now: string) {
    return computeDay(this.ctx(now))
  }
  click(act: TimerAction, now: string | number) {
    const ctx = this.ctxAt(typeof now === 'number' ? now : this.s.at(now))
    const r = timerAction(ctx, computeDay(ctx), act, ctx.now)
    if (!r.ok) throw new Error(r.why)
    this.s.write(r.events, ctx.now)
    return this
  }
  /** A request written in after the fact. */
  requestAfter(from: string, to: string, now: string) {
    const r = requestAction(this.state(now), { a: 'requestAfter', request: 'p1', person: null, from: this.s.at(from), to: this.s.at(to) }, this.s.at(now))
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
  /** Its entry in the day's file changed by anything – the panel, F2, „Tydzień”, „Cofnij”, another version: nothing is written to the log. */
  edit(id: string, patch: Partial<PlanBlock>) {
    this.raw = patchedBlock(this.raw!, this.date, this.file(id)!, patch, this.routines)
    return this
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

describe('T6667 – czym był blok dopisany wstecz, mówi jego wpis w planie', () => {
  const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })
  const fact = (d: Day, now = '11:05') => d.state(now).facts.blocks.get('z')!
  it('każde pole, które niosłby start zapisany teraz: fakty mają je z wpisu, log stoi; energia jak po dopisaniu takiego od razu', () => {
    const d = worked()
    d.s.checkin('06:40', { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] })
    const at = d.s.at('11:05')
    const head = (x: Day) => computeEnergy(x.ctxAt(at), computeDay(x.ctxAt(at))).now!.head
    d.change({ k: 'add', block: own('z', '10:35', 30, { costs: costs(5) }) }, '11:05')
    const was = head(d)
    const file = d.raw
    const log = d.s.events.length
    for (const patch of [{ name: 'Siłownia' }, { categoryId: 'trening', variantId: 'ciezki' }, { costs: costs(-10) }, { bgCostPct: 30 }, { background: true }, { noEnergy: true }, { task: 't1' }, { routine: 'r' }, { requests: ['p1'] }, { fixed: true }] as Array<Partial<PlanBlock>>) {
      d.edit('z', patch)
      const { background, ...planned } = patch
      expect(fact(d).planned, JSON.stringify(patch)).toMatchObject(planned)
      if (background) expect(fact(d).runs[0]!.bg).toBe(true)
      // The same as one put in so from the start: what its start writes is what the entry says.
      const twin = worked()
      twin.change({ k: 'add', block: d.file('z')! }, '11:05')
      expect(fact(d)).toMatchObject({ planned: fact(twin).planned, runs: [{ bg: fact(twin).runs[0]!.bg }] })
    }
    expect([d.ran('z', '11:05'), d.s.events.length]).toEqual(['10:35–11:05', log])
    d.raw = file
    d.edit('z', { costs: costs(40) })
    expect(head(d)).toBeLessThan(was - 15)
    d.raw = file
    expect(head(d)).toBe(was)
  })
  it('długość to tyle, ile trwał – z krawędzi, z rytuału i mimo innej długości we wpisie; nie ma planu do porównania', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.edit('z', { startMin: lm('15:00'), durationMin: 90 })
    expect([d.ran('z', '11:05'), fact(d).planned!.durationMin, pastEdges(d.state('11:05'), 'z')!.planned]).toEqual(['10:35–11:05', 30, null])
    d.s.write([{ k: 'block.fix', block: 'z', at: d.s.at('11:05'), start: null, end: d.s.at('10:55') }], d.s.at('11:05'))
    expect([d.ran('z', '11:05'), fact(d).planned!.durationMin]).toEqual(['10:35–10:55', 20])
    expect(blockEvidence(d.ctx('11:05'), d.state('11:05')).some((x) => x.f.id === 'z' && x.givenStart)).toBe(false)
  })
  it('koszt rutyny (T6694): z chwili dopisania albo pierwszego wyboru, zapisany we wpisie; nigdy dzisiejszy ani tej drugiej, a nieznany zostaje nieznany', () => {
    const d = worked()
    d.routines = { s: costs(7) }
    d.change({ k: 'add', block: own('z', '10:35', 25, { categoryId: ROUTINE_CATEGORY, routine: 'r' }) }, '11:05')
    const now = () => {
      const ctx = d.ctx('11:06')
      // A second subcategory of the kind „rutyna”: „pies”.
      const settings = { ...ctx.snapshot.settings, categories: { ...ctx.snapshot.settings.categories, pies: ctx.snapshot.settings.categories[ROUTINE_CATEGORY]! } }
      return computeDay({ ...ctx, snapshot: { ...ctx.snapshot, settings }, routineCosts: { r: costs(30), s: costs(12) } }).facts.blocks.get('z')!.planned!
    }
    // „r” had none of its own then – so it stays, though it has one now.
    expect(now()).toMatchObject({ routine: 'r', routineCosts: null })
    d.edit('z', { name: 'Poranna' })
    d.change(hours('z', '10:40', '11:00'), '11:06')
    expect(now()).toMatchObject({ name: 'Poranna', routineCosts: null, durationMin: 20 })
    d.edit('z', { routine: 's' })
    expect(now()).toMatchObject({ routine: 's', routineCosts: costs(7) })
    d.routines = { r: costs(90), s: costs(90), q: 'unknown' }
    d.edit('z', { categoryId: 'inne' })
    expect(now()).toMatchObject({ routine: 's', routineCosts: null })
    d.edit('z', { categoryId: ROUTINE_CATEGORY, routine: 'r' })
    expect(now()).toMatchObject({ routine: 'r', routineCosts: null })
    d.edit('z', { categoryId: 'pies', routine: 's' })
    expect([now(), d.file('z')!.chosenRoutineCosts]).toMatchObject([{ routine: 's', routineCosts: costs(7) }, { r: null, s: costs(7) }])
    // Not known when it was chosen: no field, as of a start that did not know it (T1372) – not today's cost written as that of then.
    d.edit('z', { routine: 'q' })
    expect(now()).not.toHaveProperty('routineCosts')
    // A copy is another block, with the routine as it costs when it begins; a block of the plan has none noted.
    expect(copiedDay([d.file('z')!])[0]).not.toHaveProperty('chosenRoutineCosts')
    d.raw = putBlock(d.raw!, PLAN[2]!)
    d.edit('c', { categoryId: ROUTINE_CATEGORY, routine: 's' })
    expect(d.file('c')).not.toHaveProperty('chosenRoutineCosts')
  })
  it('Y4: godziny zmienione, gdy blok stoi w innej podkategorii albo z inną rutyną, zostawiają koszt z chwili dopisania – także rutyny, która tam nie liczyła', () => {
    for (const [as, meanwhile] of [
      [{ categoryId: ROUTINE_CATEGORY, routine: 'r' }, { categoryId: 'inne' }],
      [{ categoryId: ROUTINE_CATEGORY, routine: 'r' }, { routine: 's' }],
      [{ categoryId: 'inne', routine: 'r' }, { categoryId: 'trening' }]
    ] as Array<[Partial<PlanBlock>, Partial<PlanBlock>]>) {
      const d = worked()
      d.routines = { r: costs(20), s: costs(5) }
      d.change({ k: 'add', block: own('z', '10:35', 25, as) }, '11:05')
      d.routines = { r: costs(90), s: costs(90) }
      d.edit('z', meanwhile)
      const u = d.change(hours('z', '10:40', '11:00'), '11:06')
      d.edit('z', { categoryId: ROUTINE_CATEGORY, routine: 'r' })
      expect(fact(d, '11:07').planned, JSON.stringify(meanwhile)).toMatchObject({ routine: 'r', routineCosts: costs(20), durationMin: 20 })
      expect(d.back(u, '11:07')).toBeNull()
      expect(fact(d, '11:08').planned, JSON.stringify(meanwhile)).toMatchObject({ routine: 'r', routineCosts: costs(20), durationMin: 25 })
    }
  })
  it('zaczęty jeszcze raz: długość i koniec są jak przy starcie, a podkategoria nie wraca do dawnej; wyjęty z planu – jak zapisał start', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 25) }, '11:05')
    d.edit('z', { categoryId: 'trening', durationMin: 90 })
    d.s.write([{ k: 'block.restart', block: 'z', at: d.s.at('11:06') }], d.s.at('11:06'))
    expect(fact(d, '11:10').planned).toMatchObject({ categoryId: 'trening', durationMin: 25 })
    const gone = worked()
    gone.change({ k: 'add', block: own('z', '10:35', 25) }, '11:05')
    gone.edit('z', { categoryId: 'trening' })
    gone.raw = { ...gone.raw, blocks: [] }
    expect(fact(gone).planned).toMatchObject({ categoryId: 'inne', durationMin: 25 })
  })
  it('zwykły blok, który się zaczął, zostaje przy tym, z czym zaczął', () => {
    const d = worked()
    d.raw = putBlock(dayRaw(null, DATE), { ...PLAN[0]!, categoryId: 'trening' })
    expect(d.state('11:05').facts.blocks.get('a')!.planned!.categoryId).toBe('inne')
  })
})

describe('T6672 – „Cofnij” oddaje to, co zmieniła ta zmiana', () => {
  it('X1: wpis planu z inną godziną niż przebieg – „Nie odbył się”, „Usuń” i „Coś innego” oddają przebieg, który był', () => {
    for (const act of [{ k: 'off', block: 'z' }, { k: 'remove', blocks: ['z'] }, { k: 'instead', block: 'z', with: own('y', '11:00', 60) }] as PastAct[]) {
      const d = worked()
      d.change({ k: 'add', block: own('z', '11:00', 60) }, '12:05')
      d.edit('z', { startMin: lm('10:00') })
      const before = d.raw
      const u = d.change(act, '12:05')
      expect(d.ran('z', '12:05')).toBeNull()
      expect(d.back(u, '12:06')).toBeNull()
      expect([d.ran('z', '12:06'), d.raw]).toEqual(['11:00–12:00', before])
    }
  })
  it('X6: plik dnia z blokami jako mapą po id – „Cofnij” godzin oddaje wpis i przebieg', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.raw = { ...d.raw, blocks: Object.fromEntries((d.raw!.blocks as Raw[]).map((b) => [b.id, b])) }
    const u = d.change(hours('z', '10:40', '11:00'), '11:05')
    expect(d.file('z')).toMatchObject({ startMin: lm('10:40'), durationMin: 20 })
    expect(d.back(u, '11:06')).toBeNull()
    expect([d.ran('z', '11:06'), d.file('z')!.startMin, d.file('z')!.durationMin]).toEqual(['10:35–11:05', lm('10:35'), 30])
  })
  it('znak „zrobiony” z rytuału zostaje przy poprawce godzin i przy jej „Cofnij”', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.s.write([{ k: 'block.mark', block: 'z', at: d.s.at('11:05'), done: false }], d.s.at('11:05'))
    const done = () => d.state('11:07').facts.blocks.get('z')!.done
    expect(done()).toBe(false)
    const u = d.change(hours('z', '10:40', '11:00'), '11:06')
    expect([done(), d.ran('z', '11:07')]).toEqual([false, '10:40–11:00'])
    expect(d.back(u, '11:07')).toBeNull()
    expect([done(), d.ran('z', '11:07')]).toEqual([false, '10:35–11:05'])
  })
  it('godziny we wpisie zmienione od tamtej pory inaczej – odmowa; inne pole – zostaje', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    const u = d.change(hours('z', '10:40', '11:00'), '11:05')
    d.edit('z', { durationMin: 90 })
    expect(d.back(u, '11:06')).toBe(PAST_TEXT.closed)
    d.edit('z', { durationMin: 20, name: 'Bieg' })
    expect(d.back(u, '11:07')).toBeNull()
    expect([d.ran('z', '11:07'), d.file('z')!.name]).toEqual(['10:35–11:05', 'Bieg'])
  })
})

describe('T6693 – blok, o którym mówisz po fakcie, nie zaczyna się w chwili zapisu', () => {
  // „Analiza” from 9:00, ended by „Zakończ o… 10:30” clicked at 10:35; then the morning is put right.
  const finished = () => new Day([...PLAN, own('t', '08:00', 30)]).click({ a: 'start', block: 'a' }, '09:00').click({ a: 'finishAt', block: 'a', to: new Day().s.at('10:30') }, '10:35')
  const later: Array<[string, (d: Day) => void]> = [
    ['dopisany wstecz', (d) => void d.change({ k: 'add', block: own('z', '08:00', 30) }, '10:36')],
    ['jego godziny', (d) => (d.change({ k: 'add', block: own('z', '08:00', 30) }, '10:36'), void d.change(hours('z', '08:10', '08:40'), '10:37'))],
    ['godziny bloku planu, o którym nic nie wiadomo', (d) => void d.change(hours('t', '08:10', '08:40'), '10:36')]
  ]
  it.each(later)('X5: %s – „Cofnij” „Zakończ o…” dalej działa', (_what, act) => {
    const d = finished()
    act(d)
    d.click({ a: 'undoFinishAt', block: 'a' }, '10:40')
    expect(d.ran('a', '10:40')).toBe('9:00–')
  })
  it.each(later)('X5: %s – „Cofnij” kliknięcia paska i zaparkowania z menu dalej działa', (_what, act) => {
    const d = new Day([...PLAN, own('t', '08:00', 30)]).click({ a: 'start', block: 'a' }, '09:00')
    const n = d.s.events.length
    d.click({ a: 'park', block: 'a' }, '10:35')
    const ids = d.s.events.slice(n).map((e) => e.id)
    act(d)
    const ctx = d.ctx('10:40')
    expect(clickUndoEvents(computeDay(ctx), ctx.events, ids, ctx.now)).toEqual([expect.objectContaining({ k: 'undo', target: ids[0] })])
    expect(groupLogUndo(computeDay(ctx), ctx.events, ids, ctx.now)).toMatchObject({ restored: ['a'], kept: [] })
  })

  /** Every end of „Analiza” that has a „Cofnij”: its click at `at` (the end at `end`), and that „Cofnij” judged at 11:00 – what it writes, null: refused. */
  const taken = (d: Day, r: TimerDraft[] | string) => (typeof r === 'string' ? null : r.map((x) => String((x as { target?: unknown }).target)))
  const timer = (act: TimerAction) => (d: Day) => {
    const ctx = d.ctx('11:00')
    const r = timerAction(ctx, computeDay(ctx), act, ctx.now)
    return taken(d, r.ok ? r.events : r.why)
  }
  const ENDS: Array<[string, (end: number) => [TimerAction, number], (d: Day, ids: string[]) => string[] | null]> = [
    ['„Zakończ o…”', (end) => [{ a: 'finishAt', block: 'a', to: end }, end + 5 * 60_000], timer({ a: 'undoFinishAt', block: 'a' })],
    ['„Usuń” biegnącego', (end) => [{ a: 'removeBegun', block: 'a' }, end], timer({ a: 'undoRemove', block: 'a' })],
    ['ostatni krok', (end) => [{ a: 'stepsFinish', block: 'a' }, end], timer({ a: 'undoStepsFinish', block: 'a' })],
    ['kliknięcie paska', (end) => [{ a: 'park', block: 'a' }, end], (d, ids) => ((ctx) => taken(d, clickUndoEvents(computeDay(ctx), ctx.events, ids, ctx.now)))(d.ctx('11:00'))],
    ['zaparkowanie z menu', (end) => [{ a: 'park', block: 'a' }, end], (d, ids) => {
      const ctx = d.ctx('11:00')
      const r = groupLogUndo(computeDay(ctx), ctx.events, ids, ctx.now)
      if (typeof r === 'string') throw new Error(r)
      return r.kept.length ? null : taken(d, r.drafts)
    }]
  ]
  /** What is said or done after it, and whether it stands in the way: „Analiza” would run on from its end beside it. */
  const SINCE: Array<[string, (d: Day) => unknown, boolean]> = [
    ['dopisany od samego końca', (d) => d.change({ k: 'add', block: own('z', '10:31', 20) }, '10:55'), true],
    ['dopisany od minuty, w której kliknięto', (d) => d.change({ k: 'add', block: own('z', '10:30', 20) }, '10:55'), true],
    ['dopisany w poprzek końca', (d) => d.change({ k: 'add', block: own('z', '10:20', 15) }, '10:55'), true],
    ['dopisany przed końcem', (d) => d.change({ k: 'add', block: own('z', '10:10', 20) }, '10:55'), false],
    ['dopisany przed końcem, potem przesunięty za niego', (d) => (d.change({ k: 'add', block: own('z', '08:00', 30) }, '10:55'), d.change(hours('z', '10:35', '10:50'), '10:56')), true],
    ['zaczęty naprawdę, a jego początek przesunięty przed koniec', (d) => d.click({ a: 'start', block: 'b' }, '10:36').click({ a: 'finish', block: 'b' }, '10:46').change(hours('b', '10:20', '10:46'), '10:50'), true],
    ['wcześniejszy, z końcem przesuniętym za ten', (d) => d.change(hours('t', '08:00', '10:45'), '10:50'), true],
    ['wcześniejszy, skończony przez aplikację, z końcem przesuniętym za ten', (d) => {
      const end = d.s.events.find((e) => e.k === 'block.end')!
      Object.assign(end, { autoRule: 'plan' })
      return d.change(hours('t', '08:00', '10:45'), '10:50')
    }, true],
    ['wcześniejszy, z godzinami poprawionymi przed nim', (d) => d.change(hours('t', '08:10', '08:40'), '10:50'), false],
    ['koniec poprawiony na wcześniejszy i z powrotem, a przed nim dopisany blok', (d) => (d.change(hours('a', '09:00', '10:00'), '10:50'), d.change(hours('a', '09:00', '10:30'), '10:51'), d.change({ k: 'add', block: own('z', '10:05', 20) }, '10:55')), false],
    ['koniec poprawiony na późniejszy', (d) => d.change(hours('a', '09:00', '10:40'), '10:50'), false],
    ['prośba wpisana po fakcie przed końcem', (d) => d.requestAfter('08:35', '08:45', '10:50'), false],
    ['prośba wpisana po fakcie w środku bloku', (d) => d.requestAfter('10:10', '10:20', '10:50'), false],
    ['prośba wpisana po fakcie za końcem', (d) => d.requestAfter('10:35', '10:45', '10:50'), true],
    ['koniec poprawiony na wcześniejszy, a w luce dopisany blok', (d) => (d.change(hours('a', '09:00', '10:00'), '10:50'), d.change({ k: 'add', block: own('z', '10:05', 20) }, '10:55')), true]
  ]
  describe.each(ENDS)('B1, B4: „Cofnij” końca (%s)', (end, click, judge) => {
    it.each(SINCE)('%s', (what, act, stands) => {
      // The minute of the end is its rounded instant: :07 and :27 – 10:30, :40 – 10:31.
      for (const s of [7, 27, 40]) {
        const d = new Day([...PLAN, own('t', '08:00', 30)]).click({ a: 'start', block: 't' }, '08:00').click({ a: 'finish', block: 't' }, '08:30').click({ a: 'start', block: 'a' }, '09:00')
        const n = d.s.events.length
        d.click(...click(d.s.at('10:30') + s * 1000))
        const ids = d.s.events.slice(n).map((e) => e.id)
        const r = act(d)
        expect(typeof r, String(r)).not.toBe('string')
        // The bar's „Cofnij” is refused anyway once the block itself has changed.
        const refused = stands || (end === 'kliknięcie paska' && what.startsWith('koniec poprawiony'))
        expect(judge(d, ids), `:${s}`).toEqual(refused ? null : ids)
      }
    })
  })

  /** Y2: „W tle” runs behind from 9:30, „Obok” in front from 10:05 with „Analiza” paused – past its end already when that is clicked (10:30). */
  const AT_END: Array<[string, (d: Day) => unknown, boolean]> = [
    ['koniec bloku w tle poprawiony na wcześniejszy, wciąż za tym', (d) => d.click({ a: 'finish', block: 'w' }, '10:50').change(hours('w', '09:30', '10:45'), '10:56'), false],
    ['koniec bloku w tle zrobiony przez aplikację, poprawiony', (d) => {
      d.s.write([{ k: 'block.end', block: 'w', at: d.s.at('10:50'), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], d.s.at('10:52'))
      return d.change(hours('w', '09:30', '10:45'), '10:56')
    }, false],
    ['dopisany w tle w poprzek końca', (d) => d.change({ k: 'add', block: own('z', '10:20', 30, { background: true }) }, '10:55'), false],
    ['dopisany w tle, zmieniony na pierwszy plan', (d) => (d.change({ k: 'add', block: own('z', '10:20', 30, { background: true }) }, '10:55'), d.edit('z', { background: null })), true],
    ['zaczęty w tle naprawdę po nim', (d) => d.click({ a: 'start', block: 'v' }, '10:40'), true]
  ]
  describe.each(ENDS)('Y2: „Cofnij” końca (%s), gdy inny blok biegł dalej w tle', (_end, click, judge) => {
    it.each(AT_END)('%s', (_what, act, stands) => {
      const d = new Day([...PLAN, own('w', '09:30', 60, { background: true }), own('v', '10:40', 30, { background: true })]).click({ a: 'start', block: 'a' }, '09:00').click({ a: 'start', block: 'w' }, '09:30')
      const n = d.s.events.length
      d.click(...click(d.s.at('10:30')))
      const ids = d.s.events.slice(n).map((e) => e.id)
      const r = act(d)
      expect(typeof r, String(r)).not.toBe('string')
      expect(judge(d, ids)).toEqual(stands ? null : ids)
    })
  })
  it('Y2: blok na pierwszym planie, który biegł dalej już w chwili „Usuń” zatrzymanego: poprawka jego końca nie stoi na drodze „Cofnij”', () => {
    const d = new Day().click({ a: 'start', block: 'a' }, '09:00').click({ a: 'pause' }, '10:00').click({ a: 'start', block: 'b' }, '10:05').click({ a: 'removeBegun', block: 'a' }, '10:30').click({ a: 'finish', block: 'b' }, '10:50')
    d.change(hours('b', '10:05', '10:45'), '10:56')
    d.click({ a: 'undoRemove', block: 'a' }, '11:00')
    expect(d.state('11:00').facts.blocks.get('a')!.endedAt).toBeNull()
  })
  it('„Dalej” po oknie bloku stałego: koniec o 10:30, następny o 10:50 – blok dopisany pomiędzy odmawia „Cofnij”', () => {
    const d = new Day([own('a', '09:00', 90, { fixed: true }), own('b', '11:00', 30)]).click({ a: 'start', block: 'a' }, '09:00')
    const n = d.s.events.length
    d.click({ a: 'next' }, '10:50')
    const ids = d.s.events.slice(n).map((e) => e.id)
    expect([d.ran('a', '10:51'), d.ran('b', '10:51')]).toEqual(['9:00–10:30', '10:50–'])
    const judged = () => ((ctx) => clickUndoEvents(computeDay(ctx), ctx.events, ids, ctx.now))(d.ctx('10:55'))
    expect(judged()).toHaveLength(ids.length)
    d.change({ k: 'add', block: own('z', '10:30', 20) }, '10:55')
    expect(judged()).toBe(CLICK_UNDO_TEXT.later)
  })
  it('„Zakończ o…”, potem godziny bloku poprawione tak, że jego koniec podano od nowa – „Cofnij” tamtego kliknięcia nie cofa poprawki', () => {
    const d = new Day([...PLAN, own('t', '08:00', 30)]).click({ a: 'start', block: 't' }, '08:00').click({ a: 'finish', block: 't' }, '08:30').click({ a: 'start', block: 'a' }, '09:00')
    d.click({ a: 'finishAt', block: 'a', to: d.s.at('10:30') }, '10:35').requestAfter('10:10', '10:15', '10:40')
    expect(d.change(hours('t', '09:15', '09:35'), '10:45')).not.toBeTypeOf('string')
    expect(d.change(hours('a', '09:00', '09:05'), '10:50')).not.toBeTypeOf('string')
    expect(() => d.click({ a: 'undoFinishAt', block: 'a' }, '10:55')).toThrow('nie skończył się przez „Zakończ o…”')
  })
  it('dopisany, zanim zdjęto z planu blok stały po jego oknie – „Cofnij” zdjęcia oddaje dzień, jak był przed nim', () => {
    const d = new Day([own('a', '09:00', 90, { fixed: true })]).click({ a: 'start', block: 'a' }, '09:00')
    d.change({ k: 'add', block: own('z', '10:30', 15) }, '10:50')
    d.click({ a: 'removeBegun', block: 'a' }, '10:55')
    expect(d.ran('a', '10:56')).toBe('9:00–10:30')
    d.click({ a: 'undoRemove', block: 'a' }, '10:56')
    expect(d.ran('a', '10:56')).toBe('9:00–')
  })
  it('blok, który aplikacja zaczęła o 10:29, a zapisała po „Usuń” z 10:30 – zaczął się przed nim (G1): „Cofnij” działa; zaczęty o 10:31 – nie', () => {
    for (const [at, ok] of [['10:29', true], ['10:31', false]] as const) {
      const d = new Day([PLAN[0]!, own('b', '10:29', 60, { background: true })]).click({ a: 'start', block: 'a' }, '09:00').click({ a: 'removeBegun', block: 'a' }, '10:30')
      d.s.write([{ k: 'block.start', block: 'b', at: d.s.at(at), bg: true, how: 'plan', autoRule: 'plan', confirmUntil: null, planned: { categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, bgCostPct: null } }], d.s.at('10:32'))
      const undo = () => d.click({ a: 'undoRemove', block: 'a' }, '10:33')
      if (ok) expect(undo).not.toThrow()
      else expect(undo).toThrow('zaczął się inny blok')
    }
  })
  /** „Analiza” with „b” behind it, ended by „Zakończ o… 10:30”. */
  const beside = () => {
    const d = new Day([PLAN[0]!, own('b', '09:30', 90, { background: true })]).click({ a: 'start', block: 'a' }, '09:00').click({ a: 'start', block: 'b', confirm: true }, '09:30')
    return d.click({ a: 'finishAt', block: 'a', to: d.s.at('10:30') }, '10:35')
  }
  it('blok z tła na pierwszym planie po „Zakończ o…” – „Cofnij” odmawia', () => {
    const d = beside()
    d.s.write([{ k: 'block.fg', block: 'b', at: d.s.at('10:36'), bg: false }], d.s.at('10:36'))
    expect(() => d.click({ a: 'undoFinishAt', block: 'a' }, '10:40')).toThrow('zaczął się inny blok')
  })
  it('blok z tła skończony po „Zakończ o…”, a jego koniec cofnięty – „Cofnij” po kolei działa', () => {
    const d = beside()
    d.click({ a: 'finish', block: 'b' }, '10:36').click({ a: 'undoClick', ids: [d.s.events.at(-1)!.id] }, '10:37').click({ a: 'undoFinishAt', block: 'a' }, '10:38')
    expect([d.ran('a', '10:40'), d.ran('b', '10:40')]).toEqual(['9:00–', '9:30–'])
  })
})

describe('B3 – blok dopisany wstecz, przecięty prośbą wpisaną po fakcie', () => {
  /** „z” 10:35–11:05 with a request 10:45–10:50 in its middle. */
  const cut = () => {
    const d = worked()
    const add = d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.requestAfter('10:45', '10:50', '11:06')
    expect(d.state('11:06').facts.blocks.get('z')!.runs).toHaveLength(2)
    return { d, add }
  }
  it('krawędzie i pola jak przed prośbą: początek sięga za nią, wpis idzie za godzinami, „Cofnij” oddaje oba', () => {
    const { d } = cut()
    expect(addedPast(d.state('11:06').facts.blocks.get('z'))).toBe(true)
    expect(pastEdges(d.state('11:06'), 'z')).toMatchObject({ startMin: lm('10:35'), endMin: lm('11:05'), planned: null, latestStart: lm('11:00') })
    d.edit('z', { categoryId: 'trening' })
    const u = d.change(hours('z', '10:55', '11:05'), '11:07')
    expect([d.ran('z', '11:07'), d.file('z')!.startMin, d.file('z')!.durationMin]).toEqual(['10:55–11:05', lm('10:55'), 10])
    expect(d.state('11:07').facts.blocks.get('z')!.planned).toMatchObject({ categoryId: 'trening', durationMin: 10 })
    expect(d.back(u, '11:08')).toBeNull()
    expect([d.ran('z', '11:08'), d.file('z')!.durationMin, d.state('11:08').facts.blocks.get('z')!.planned!.durationMin]).toEqual(['10:35–11:05', 30, 30])
  })
  it('„Usuń” zdejmuje go z planu z przebiegiem, „Cofnij” oddaje z polami zmienionymi później; „Cofnij” dopisania też działa', () => {
    const { d, add } = cut()
    d.edit('z', { categoryId: 'trening', name: 'Bieg' })
    const u = d.change({ k: 'remove', blocks: ['z'] }, '11:07')
    expect([d.ran('z', '11:07'), d.file('z')]).toEqual([null, undefined])
    expect(d.back(u, '11:08')).toBeNull()
    expect([d.ran('z', '11:08'), d.state('11:08').facts.blocks.get('z')!.planned!.name, d.file('z')!.categoryId]).toEqual(['10:35–11:05', 'Bieg', 'trening'])
    expect(d.back(add, '11:09')).toBeNull()
    expect([d.ran('z', '11:09'), d.file('z')]).toEqual([null, undefined])
  })
  it('prośba na cały blok, a potem „Usuń”', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.requestAfter('10:35', '11:05', '11:06')
    expect(d.state('11:06').facts.blocks.get('z')).toMatchObject({ runs: [], planned: { durationMin: 30 } })
    expect(typeof d.change({ k: 'remove', blocks: ['z'] }, '11:07')).toBe('object')
    expect(d.file('z')).toBeUndefined()
  })
  it('wznowiony po dopisaniu – nie jest już tylko dopisany', () => {
    const { d } = cut()
    d.s.write([{ k: 'block.restart', block: 'z', at: d.s.at('11:08') }, { k: 'block.end', block: 'z', at: d.s.at('11:12'), done: true, rule: null }], d.s.at('11:12'))
    expect(addedPast(d.state('11:13').facts.blocks.get('z'))).toBe(false)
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
    // Only what was changed of them (T6669).
    for (const x of [{ startMin: 540 }, { endMin: 600 }, { durationMin: 45 }, { startMin: 540, durationMin: null }]) expect(pastActFrom(JSON.parse(JSON.stringify({ k: 'hours', block: 'a', ...x })))).toEqual({ k: 'hours', block: 'a', ...x })
    expect(pastActFrom({ k: 'hours', block: 'a', durationMin: '45' })).toBeNull()
    expect(pastActFrom({ k: 'add', block: { id: 'z' } })).toBeNull()
    const z = own('z', '09:00', 30)
    expect(pastActFrom(JSON.parse(JSON.stringify({ k: 'add', block: z })))).toMatchObject({ k: 'add', block: { id: 'z', startMin: 540, durationMin: 30 } })
    expect(pastActFrom({ k: 'inne' })).toBeNull()
    expect(pastActFrom({ k: 'remove', blocks: ['z', 7] })).toEqual({ k: 'remove', blocks: ['z'] })
    expect(pastActFrom({ k: 'remove', blocks: [] })).toBeNull()
    expect(pastUndoFrom({ day: 'x' })).toBeNull()
  })
  it('blok z pliku nieznający pól tej wersji zostaje z nimi po poprawce', () => {
    const d = worked()
    d.change({ k: 'add', block: own('z', '10:35', 30) }, '11:05')
    d.raw = putBlock(dayRaw({ ...d.raw, przyszle: 1 }, DATE), d.file('z')!)
    d.change(hours('z', '10:40', '11:00'), '11:05')
    expect(d.raw).toMatchObject({ przyszle: 1 })
  })
})
