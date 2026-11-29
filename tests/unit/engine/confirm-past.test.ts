/**
 * D655 „Potwierdź minione wg planu”: today's blocks of the plan assumed before now (the drawing's rule – `supposedOf`, with those left out of the
 * energy too) whose planned end passed and whose whole place no fact took – each taken as done by its plan with the very facts of the ritual's
 * „odbył się” (a start „według planu”, a done end; no sample of time, no note), its „Cofnij” – that of „Dodaj jako zrealizowane”. A block with
 * „Nie licz do energii” confirmed so stays out of the energy (T: the only start that keeps D648).
 */
import { describe, expect, it } from 'vitest'
import { blockEvidence } from '@shared/engine/game'
import { timeSamples } from '@shared/engine/calibration'
import { confirmPastDrafts, pastToConfirm } from '@shared/engine/confirmPast'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { ritualActivity, ritualAnswer, ritualRows } from '@shared/engine/ritual'
import { simEvents } from '@shared/engine/sim'
import { templateDoneUndo } from '@shared/engine/templateApply'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number) => ({ head, emotions: 0, senses: 0, body: 0 })
const own = (id: string, cat: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), ...o })
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0, categories: { rutyny: { startsInBackground: true } } } }).checkin('06:30', FULL)

/** The day at `now` and its context. */
function dayAt(s: Scenario, now: string) {
  const ctx = s.contextAt(s.at(now))
  return { ctx, state: computeDay(ctx) }
}

/** The day with `drafts` written at `now` (as the main process lays them – `simEvents`). */
function withDrafts(s: Scenario, now: string, drafts: Parameters<typeof simEvents>[1]) {
  const { ctx } = dayAt(s, now)
  const c = { ...ctx, events: [...ctx.events, ...simEvents(ctx, drafts, ctx.now, { c: 'pca', n: 1000 })] }
  return { ctx: c, state: computeDay(c) }
}

describe('D655 – co „Potwierdź minione wg planu” proponuje', () => {
  it('minione zakładane: z przodu, w tle (D647), stały bez startu (D646), „Nie licz do energii” (D648); bez: przez „teraz”, zaczętych, z faktem z przodu', () => {
    const plan = [
      own('a', 'inne', '08:00', 60),
      own('r', 'rutyny', '07:00', 30, { costs: costs(5) }),
      own('f', 'analiza', '10:00', 30, { fixed: true }),
      own('n', 'inne', '10:30', 30, { noEnergy: true }),
      own('x', 'inne', '11:00', 60),
      own('now', 'inne', '11:30', 60),
      own('b', 'inne', '09:00', 60),
      LATER
    ]
    // „x” was taken by a run of „b” begun late (11:00–11:20), „b” itself began – neither is offered.
    const s = sc(plan).ran('b', '11:00', '11:20')
    const { state } = dayAt(s, '12:00')
    expect(pastToConfirm(state).map((x) => [x.id, x.bg])).toEqual([
      ['r', true],
      ['a', false],
      ['f', false],
      ['n', false]
    ])
  })
})

describe('D655 – fakty jak „odbył się” rytuału', () => {
  const plan = [own('a', 'inne', '08:00', 60), own('r', 'rutyny', '07:00', 30, { costs: costs(5) }), own('f', 'analiza', '10:00', 30, { fixed: true }), LATER]

  it('te same zdarzenia co odpowiedź „odbył się” w rytuale (start „według planu” na miejscu z planu, koniec „zrobione”), w tle – w tle', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const d = confirmPastDrafts(ctx, state, ['a', 'r', 'f'])
    expect(d.taken).toEqual(['r', 'a', 'f'])
    expect(d.skipped).toEqual([])
    const rows = ritualRows(state, ritualActivity(ctx, state)).filter((x) => x.kind === 'skipped')
    const ritual = ['r', 'a', 'f'].flatMap((id) => ritualAnswer(state, rows.find((x) => x.kind === 'skipped' && x.block === id)!, 'happened', ctx.now, null, null, ctx.plan)!)
    expect(d.drafts).toEqual(ritual)
    expect(d.drafts.filter((e) => e.k === 'block.start').map((e) => [e.block, e.how, e.bg])).toEqual([
      ['r', 'plan', true],
      ['a', 'plan', false],
      ['f', 'plan', false]
    ])
  })

  it('gra, kalibracja, próbki czasu: jak po rytuale – bez próbki czasu i bez nuty trafności (czasy z planu, nie od Ciebie)', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const confirmed = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a', 'f']).drafts)
    const rows = ritualRows(state, ritualActivity(ctx, state))
    const happened = ['a', 'f'].flatMap((id) => ritualAnswer(state, rows.find((x) => x.kind === 'skipped' && x.block === id)!, 'happened', ctx.now, null, null, ctx.plan)!)
    const ritual = withDrafts(s, '12:00', happened)
    // Done, by the plan's times – no sample of time either way.
    expect(confirmed.state.facts.blocks.get('a')).toMatchObject({ startedAt: idxOf(confirmed.state.grid, s.at('08:00')), endedAt: idxOf(confirmed.state.grid, s.at('09:00')), done: true, startHow: 'plan' })
    expect(timeSamples(confirmed.ctx, confirmed.state)).toEqual([])
    expect(timeSamples(confirmed.ctx, confirmed.state)).toEqual(timeSamples(ritual.ctx, ritual.state))
    const evidence = (x: { ctx: typeof ctx; state: typeof state }) => blockEvidence(x.ctx, x.state).map((e) => ({ id: e.f.id, start: e.givenStart, end: e.givenEnd }))
    expect(evidence(confirmed)).toEqual(evidence(ritual))
    expect(evidence(confirmed).every((e) => !e.start && !e.end)).toBe(true)
  })

  it('„Cofnij”: undo obu faktów każdego bloku; blok zmieniony od tego czasu zostaje', () => {
    const s = sc(plan)
    const { ctx, state } = dayAt(s, '12:00')
    const written = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a', 'f']).drafts)
    const ids = written.ctx.events.filter((e) => e.c === 'pca' && e.n >= 1000).map((e) => e.id)
    const u = templateDoneUndo(written.state.facts, written.ctx.events, ids, 'pca', written.ctx.now)
    expect(typeof u).toBe('object')
    if (typeof u === 'string') return
    expect(u.undone.sort()).toEqual(['a', 'f'])
    expect(u.drafts.filter((e) => e.k === 'undo')).toHaveLength(4)
  })
})

describe('D655 – „Nie licz do energii” po potwierdzeniu wg planu', () => {
  it('blok „nie licz” potwierdzony wg planu dalej nie liczy się do energii; ten sam bez przełącznika – liczy się', () => {
    const run = (noEnergy: boolean) => {
      const s = sc([own('a', 'inne', '08:00', 60, { costs: costs(10), ...(noEnergy ? { noEnergy: true } : {}) }), LATER])
      const { ctx, state } = dayAt(s, '12:00')
      const done = withDrafts(s, '12:00', confirmPastDrafts(ctx, state, ['a']).drafts)
      expect(done.state.facts.blocks.get('a')!.startedAt).not.toBeNull()
      expect(done.state.blocks.find((b) => b.id === 'a')!.noEnergy === true).toBe(noEnergy)
      const e = computeEnergy(done.ctx, done.state, { moduleOn: true })
      return e.series.head[idxOf(done.state.grid, s.at('09:00'))]
    }
    expect(run(true)).toBe(100)
    expect(run(false)).toBe(70)
  })

  it('blok „nie licz” zaczęty kliknięciem (nie wg planu) liczy się z faktów jak dotąd', () => {
    const s = sc([own('a', 'inne', '08:00', 60, { costs: costs(10), noEnergy: true }), LATER]).ran('a', '08:00', '09:00')
    const { ctx, state } = dayAt(s, '12:00')
    expect(state.blocks.find((b) => b.id === 'a')!.noEnergy).toBeUndefined()
    expect(computeEnergy(ctx, state, { moduleOn: true }).series.head[idxOf(state.grid, s.at('09:00'))]).toBe(70)
    expect(lm('09:00')).toBe(9 * 60)
  })
})
