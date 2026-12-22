// RD-pc04 (odbiór maszynowy): E8f.1 – the bar's view (engineView – the same view the bar, the panel and the desktop bar draw) after an
// absence at lunch during a work block: the question with „Posiłek”, then the answer. No app: the engine of src/shared over the unit DSL.
import { expect, test } from '@playwright/test'
import { activityOf } from '../../../../src/shared/engine/activity'
import { answerEvents, autoActions, questionsOf } from '../../../../src/shared/engine/auto'
import { timerAction, timerNow, type TimerAction } from '../../../../src/shared/engine/timer'
import { engineView } from '../../../../src/shared/engineView'
import { block, lm, Scenario } from '../../../unit/engine/dsl'

const DATE = '2026-10-28'
const care = { waterOn: true, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }
const NAMES: Record<string, string> = { inne: 'Inne obowiązki', posilek: 'Posiłek' }

function view(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null })
}
function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
}
function leader(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }), t)
}

test('E8f.1 „Posiłek” na pytanie o nieobecność: przycisk w pasku, koniec pracy w chwili odejścia, obiad odhaczony, „Posiłek zjedzony do …” z „Cofnij”', () => {
  const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '12:00', min: 180 }), block({ id: 'obiad', cat: 'posilek', at: '13:00', min: 30 })] }).observe('11:00', null)
  click(s, '12:00', { a: 'start', block: 'a' })
  // Away from 12:30 to 13:15 (45 min > the 30 min of the question).
  s.gap('12:30', '13:15')
  leader(s, '13:16')
  const v = view(s, '13:17')
  const lines = [v.question, ...v.lines].filter(Boolean)
  console.log('[ANN]', 'linie paska po powrocie', JSON.stringify(lines.map((l) => ({ id: l!.id, text: l!.text, actions: l!.actions.map((a) => a.label), dot: l!.dot }))))
  const absence = lines.find((l) => l!.id.startsWith('absence'))
  expect(absence, 'linia pytania o nieobecność').toBeTruthy()
  const meal = absence!.actions.find((a) => a.label === 'Posiłek')
  expect(meal, 'przycisk „Posiłek”').toBeTruthy()
  // The answer as the bar sends it.
  const t = s.at('13:18')
  const q = questionsOf({ ctx: s.contextAt(t), state: s.stateAt(t), activity: activityOf(s.contextAt(t).events, s.stateAt(t).grid.start, t, 'pca'), now: t }).find((x) => x.kind === 'absence')!
  s.write(answerEvents(s.stateAt(t), q, meal!.id, t)!, t)
  const st = s.state('13:19')
  expect(st.facts.blocks.get('a')!.endedAt).toBe(lm('12:30') - 240)
  const lunch = st.facts.blocks.get('obiad')!
  expect([lunch.startedAt, lunch.endedAt]).toEqual([lm('12:30') - 240, lm('13:15') - 240])
  expect(timerNow(st).fg).toBeNull()
  const after = view(s, '13:19')
  const autos = [...after.autos.items, ...after.autos.groups.flatMap((g) => g.items)]
  console.log('[ANN]', 'zrobione automatycznie', JSON.stringify(autos))
  const done = autos.find((a) => a.text.startsWith('Posiłek zjedzony do 13:15'))
  expect(done, '„Posiłek zjedzony do 13:15 …”').toBeTruthy()
  expect(done!.undo).toBe(true)
})
