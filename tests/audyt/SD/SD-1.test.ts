// SD-1: two fixed blocks of one parallel group with the same start get two block.start each in one leader pass
// (fixedStartLists: a list per fixed block, each with groupAutoStarts of the other); „Cofnij” of one start revives the other.
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, selfEndSeenMarks } from '@shared/engine/auto'
import { timerAction } from '@shared/engine/timer'
import { block, Scenario } from '../../unit/engine/dsl'

function leader(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const inp = { ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }
  const out = autoActions(inp)
  s.write([...selfEndSeenMarks(inp), ...out], t)
  return out
}

const day = () => {
  const lec = block({ id: 'lec', cat: 'inne', at: '10:00', min: 60, fixed: true })
  const meal = { ...block({ id: 'meal', cat: 'posilek', at: '10:00', min: 30, fixed: true }), alongside: 'lec' }
  return new Scenario({ date: '2026-10-28', plan: [lec, meal] }).observe('07:00', null)
}

describe('SD-1 dwa bloki stałe jednej grupy z tym samym startem', () => {
  it('SD-1: jeden przebieg lidera daje każdemu blokowi jeden block.start, bez problemów dnia', () => {
    const s = day()
    const out = leader(s, '10:00')
    const starts = out.filter((e) => e.k === 'block.start').map((e) => e.block)
    expect(starts.filter((b) => b === 'lec')).toHaveLength(1)
    expect(starts.filter((b) => b === 'meal')).toHaveLength(1)
    expect(s.state('10:05').facts.problems).toEqual([])
  })

  it('SD-1: „Cofnij” startu posiłku z listy – posiłek nie jest zaczęty i nie ma dwóch przebiegów z przodu', () => {
    const s = day()
    leader(s, '10:00')
    const st = s.state('10:05')
    const start = st.facts.autos.find((x) => x.k === 'block.start' && x.block === 'meal')!
    const t = s.at('10:05')
    const r = timerAction(s.contextAt(t), st, { a: 'undo', target: start.id }, t)
    expect(r.ok).toBe(true)
    if (r.ok) s.write(r.events, t)
    const after = s.state('10:06').facts.blocks
    // On 1.69.2: meal still begun at 10:00 – the stale fixedStart (bg:false) revives – and both lec and meal run in front.
    expect(after.get('meal')?.startedAt ?? null).toBeNull()
    const fronts = ['lec', 'meal'].filter((id) => after.get(id)?.runs.at(-1)?.bg === false && after.get(id)?.endedAt == null)
    expect(fronts.length).toBeLessThanOrEqual(1)
  })
})
