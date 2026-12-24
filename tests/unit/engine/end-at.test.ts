/**
 * „Zakończ o…” (D700, D706) and the run of a moved block taken off the day (D706) – the engine's half:
 *
 * - `finishAt`: the running block (in front or behind) ends at an hour from its start to now, done; its runs are cut there (a stretch begun after it –
 *   a resume, a move to the background – is gone); nothing begins, nothing moves (the gap stays); the energy counts the block to that minute and the rest
 *   of its whole cost as the step at its end (T3271) – the facts before „teraz” change. `undoFinishAt` – its „Cofnij”.
 * - `unrun` / `rerun`: a begun block (ended or paused) moved to now or later – every event of its run undone (the energy as without it), and back.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { END_AT_BEFORE_START, END_AT_RULE, RERUN_BEGUN, UNRUN_RUNNING, timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import type { Costs, Pool } from '@shared/model/categories'
import { RULES_VERSION, type Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { block, Scenario } from './dsl'

const DATE = '2026-12-02'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const own = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
/** A work block late in the day: the morning is no day without work. */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan: [...plan, LATER], settings: { transitionBufferMin: 0 } }).observe('07:00', null)

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
  return r
}

/** The four pools at the start of the minute `time`, as the engine counts the day at `at`. */
function poolsAt(s: Scenario, at: string, time: string): number[] {
  const ctx = s.contextAt(s.at(at))
  const day = computeDay(ctx)
  const e = computeEnergy(ctx, day, { moduleOn: true })
  const k = idxOf(day.grid, s.at(time))
  return [e.series.head[k]!, e.series.emotions[k]!, e.series.senses[k]!, e.series.body[k]!]
}

const fact = (s: Scenario, time: string, id: string) => s.stateAt(s.at(time)).facts.blocks.get(id)

describe('„Zakończ o…” (D700): koniec biegnącego bloku o godzinie z przeszłości', () => {
  it('blok zapisany jako zrobiony z tym końcem; nic nie zaczyna się ani nie przesuwa (luka zostaje)', () => {
    const s = sc([own('a', '10:00', 60), own('b', '11:00', 60)])
    click(s, '10:00', { a: 'start', block: 'a' })
    expect(click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('10:15') })).toMatchObject({ ok: true })
    const f = fact(s, '10:41', 'a')!
    expect(f).toMatchObject({ endedAt: f.startedAt! + 15, done: true, finished: true, endRule: END_AT_RULE })
    expect(f.runs).toEqual([expect.objectContaining({ from: f.startedAt, to: f.startedAt! + 15 })])
    const st = s.stateAt(s.at('10:41'))
    expect(timerNow(st).fg).toBeNull()
    expect(st.facts.blocks.get('b')?.startedAt ?? null).toBeNull()
    // „b” stands at its hour (D708 – nothing moves).
    expect(st.forecast.find((p) => p.block.id === 'b')).toMatchObject({ from: idxOf(st.grid, s.at('11:00')) })
  })

  it('przebiegi po wybranej godzinie znikają: przejście w tło (stały) i wznowienie po pauzie', () => {
    const s = sc([own('a', '10:00', 60), block({ id: 'f', cat: 'analiza', at: '10:20', min: 30, fixed: true })])
    click(s, '10:00', { a: 'start', block: 'a' })
    // The fixed block at 10:20 sends „a” to the background (D701): a new run of „a” from 10:20.
    s.fg('a', true, '10:20').start('f', '10:20')
    click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('10:10') })
    const f = fact(s, '10:41', 'a')!
    expect(f.endedAt).toBe(f.startedAt! + 10)
    expect(f.runs.map((r) => [r.from - f.startedAt!, r.to - f.startedAt!])).toEqual([[0, 10]])

    const p = sc([own('a', '10:00', 60)])
    click(p, '10:00', { a: 'start', block: 'a' })
    p.pause('a', '10:10').resume('a', '10:20')
    click(p, '10:40', { a: 'finishAt', block: 'a', to: p.at('10:25') })
    const g = fact(p, '10:41', 'a')!
    expect(g.runs.map((r) => [r.from - g.startedAt!, r.to - g.startedAt!])).toEqual([
      [0, 10],
      [20, 25]
    ])
    expect(g.endedAt).toBe(g.startedAt! + 25)
  })

  it('godzina przed startem – odmowa; po „teraz” – koniec teraz; blok niebiegnący – powód', () => {
    const s = sc([own('a', '10:00', 60), own('b', '11:00', 60)])
    click(s, '10:00', { a: 'start', block: 'a' })
    expect(click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('09:55') })).toMatchObject({ ok: false, why: END_AT_BEFORE_START })
    expect(click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('10:50') }).ok).toBe(true)
    const f = fact(s, '10:41', 'a')!
    expect(f.endedAt).toBe(f.startedAt! + 40)
    expect(click(s, '10:42', { a: 'finishAt', block: 'a', to: s.at('10:20') })).toMatchObject({ ok: false, code: 'alreadyOver' })
    expect(click(s, '10:42', { a: 'finishAt', block: 'b', to: s.at('10:20') })).toMatchObject({ ok: false })
  })

  it('„Cofnij”: blok biegnie dalej; gdy po kliknięciu zaczął się inny blok – odmowa', () => {
    const s = sc([own('a', '10:00', 60), own('b', '11:00', 60)])
    click(s, '10:00', { a: 'start', block: 'a' })
    click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('10:15') })
    expect(click(s, '10:41', { a: 'undoFinishAt', block: 'a' }).ok).toBe(true)
    const f = fact(s, '10:42', 'a')!
    expect(f.endedAt).toBeNull()
    expect(timerNow(s.stateAt(s.at('10:42'))).fg?.info.id).toBe('a')

    const t = sc([own('a', '10:00', 60), own('b', '11:00', 60)])
    click(t, '10:00', { a: 'start', block: 'a' })
    click(t, '10:40', { a: 'finishAt', block: 'a', to: t.at('10:15') })
    click(t, '10:45', { a: 'start', block: 'b' })
    // Final (`clickGone`): „Cofnij” leaves the stack; a refusal without the code (the log not read) stays for another try.
    expect(click(t, '10:46', { a: 'undoFinishAt', block: 'a' })).toMatchObject({ ok: false, code: 'clickGone' })
    expect(click(t, '10:47', { a: 'undoFinishAt', block: 'b' })).toMatchObject({ ok: false, code: 'clickGone' })
  })

  it('energia: blok kończy się w wybranej minucie – reszta kosztu całości schodkiem w niej, fakty przed „teraz” się zmieniają', () => {
    const s = sc([own('a', '10:00', 60, { costs: c(12, 0, 0, 0) })]).checkin('08:00', MID).start('a', '10:00')
    // Running at 10:40: 40 of 60 min spent (8 of 12).
    expect(poolsAt(s, '10:40', '10:40')).toEqual([57, 65, 65, 65])
    click(s, '10:40', { a: 'finishAt', block: 'a', to: s.at('10:15') })
    // Counted again: 15 min of it (3), then the rest (9) at its end – the whole 12 by 10:15; nothing after it.
    expect(poolsAt(s, '10:41', '10:14')).toEqual([62.2, 65, 65, 65])
    expect(poolsAt(s, '10:41', '10:15')).toEqual([53, 65, 65, 65])
    expect(poolsAt(s, '10:41', '10:40')).toEqual([53, 65, 65, 65])
    expect(poolsAt(s, '10:41', '11:00')).toEqual([53, 65, 65, 65])
  })
})

describe('D706 (przegląd r1): korekty rytuału schodzą z przebiegiem', () => {
  it('`block.fix` i `block.mark` bloku dostają korektę razem z jego startem i końcem', () => {
    const s = sc([own('a', '09:00', 60), own('b', '14:00', 60)]).start('a', '09:00').end('a', '10:00')
    s.raw({ k: 'block.fix', block: 'a', at: s.at('10:30'), start: s.at('09:10'), end: null }, '10:30').raw({ k: 'block.mark', block: 'a', at: s.at('10:31'), done: false }, '10:31')
    const ids = s.contextAt(s.at('10:32')).events.filter((e) => (e as { block?: string }).block === 'a').map((e) => e.id)
    expect(ids).toHaveLength(4)
    const r = click(s, '11:00', { a: 'unrun', block: 'a' })
    expect(r.ok && r.events.map((e) => e.target)).toEqual(ids)
  })
})

describe('wersja reguł (D700)', () => {
  it('28: starsza wersja (27) zwinęłaby „Zakończ o…” bez przycinania przebiegów – ustępuje prowadzenia', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(28)
  })
})

describe('D706: przebieg przeniesionego bloku znika z dnia („unrun”), „Cofnij” go przywraca („rerun”)', () => {
  it('skończony blok: bez przebiegu – niezaczęty, energia jak bez niego; „Cofnij” – przebieg wraca', () => {
    const plan = [own('a', '09:00', 60, { costs: c(12, 0, 0, 0) }), own('b', '14:00', 60)]
    const s = sc(plan).checkin('08:00', MID).start('a', '09:00').end('a', '10:00')
    const without = sc(plan).checkin('08:00', MID)
    expect(poolsAt(s, '11:00', '10:30')).toEqual([53, 65, 65, 65])
    expect(click(s, '11:00', { a: 'unrun', block: 'a' }).ok).toBe(true)
    expect(fact(s, '11:01', 'a')?.startedAt ?? null).toBeNull()
    expect(poolsAt(s, '11:01', '10:30')).toEqual(poolsAt(without, '11:01', '10:30'))
    expect(click(s, '11:05', { a: 'rerun', block: 'a' }).ok).toBe(true)
    const back = fact(s, '11:06', 'a')!
    expect(back).toMatchObject({ done: true })
    expect(back.endedAt! - back.startedAt!).toBe(60)
    expect(poolsAt(s, '11:06', '10:30')).toEqual([53, 65, 65, 65])
    // Moved again and back again: the newest undos only.
    expect(click(s, '11:10', { a: 'unrun', block: 'a' }).ok).toBe(true)
    expect(fact(s, '11:11', 'a')?.startedAt ?? null).toBeNull()
    expect(click(s, '11:12', { a: 'rerun', block: 'a' }).ok).toBe(true)
    expect(fact(s, '11:13', 'a')?.endedAt).not.toBeNull()
  })

  it('zaczęty (zapauzowany) – też; biegnący – odmowa; po nowym starcie „Cofnij” – odmowa', () => {
    const s = sc([own('a', '09:00', 60), own('b', '14:00', 60)])
    click(s, '09:00', { a: 'start', block: 'a' })
    expect(click(s, '09:20', { a: 'unrun', block: 'a' })).toMatchObject({ ok: false, why: UNRUN_RUNNING, code: 'running' })
    s.pause('a', '09:30')
    expect(click(s, '10:00', { a: 'unrun', block: 'a' }).ok).toBe(true)
    expect(fact(s, '10:01', 'a')?.startedAt ?? null).toBeNull()
    click(s, '10:05', { a: 'start', block: 'a' })
    expect(click(s, '10:06', { a: 'rerun', block: 'a' })).toMatchObject({ ok: false, why: RERUN_BEGUN })
    expect(click(s, '10:06', { a: 'unrun', block: 'b' })).toMatchObject({ ok: false, code: 'notBegun' })
  })
})
