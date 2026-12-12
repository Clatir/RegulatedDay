// @vitest-environment jsdom
/**
 * P37 (przegląd rewampu 6a): the line of progress under the first row counts the time the block ran – with no pause, as the countdown does – so after „Wznów” it
 * does not jump (a block of 60 min paused 20 min: at the resume 33 %, an hour from its start 67 %, not 50 % and 75 %).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { engineView } from '@shared/engineView'
import { blockProgress } from '@renderer/widget/Bar'
import { block, Scenario } from '../unit/engine/dsl'

const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }

function view(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null })
}

function click(s: Scenario, time: string, a: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), a, t)
  expect(r.ok).toBe(true)
  if (r.ok) s.write(r.events, t)
}

const progressAt = (s: Scenario, time: string) => {
  const v = view(s, time)
  return blockProgress(v.block!.startsAt, v.block!.endsAt, s.at(time), v.block!.lengthMs)
}

describe('linia postępu a pauza (P37)', () => {
  it('po wznowieniu liczy czas biegu bez pauzy, zgodnie z odliczaniem', () => {
    const s = new Scenario({ date: '2026-10-28', plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 })] }).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    expect(progressAt(s, '08:20')).toBeCloseTo(1 / 3, 3)
    click(s, '08:20', { a: 'pause' })
    click(s, '08:40', { a: 'start', block: 'a', confirm: true })
    expect(progressAt(s, '08:40')).toBeCloseTo(1 / 3, 3)
    expect(progressAt(s, '09:00')).toBeCloseTo(2 / 3, 3)
  })

  it('przedłużenie liczy się do długości bloku', () => {
    const s = new Scenario({ date: '2026-10-28', plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 })] }).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:30', { a: 'extend', minutes: 30, confirm: true })
    expect(progressAt(s, '08:30')).toBeCloseTo(1 / 3, 3)
  })

  it('blockProgress bez długości liczy od startu do końca, z długością – po pozostałym czasie', () => {
    expect(blockProgress(0, 600_000, 300_000)).toBe(0.5)
    expect(blockProgress(0, 900_000, 600_000, 600_000)).toBeCloseTo(0.5, 5)
    expect(blockProgress(undefined, 900_000, 600_000, 600_000)).toBeNull()
  })
})
