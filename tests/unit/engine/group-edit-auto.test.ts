/**
 * D1058: „Zaczyna się sam” / „Kończy się sam” w zmianie grupowej („Zmień N bloków”) – `GroupAction` `autoStart` / `autoEnd` jako działanie na polach bloku:
 * które bloki bierze (zaczęty nie ma „Zaczyna się sam”; koniec można ustawić także trwającemu, nie skończonemu ani zdjętemu), łatka pola, zapis dnia,
 * jedno „Cofnij” i reguły pozycji menu.
 */
import { describe, expect, it } from 'vitest'
import { blockJson, type Raw } from '@shared/data/dayEdits'
import { computeDay } from '@shared/engine/day'
import { fieldDay, fieldPatch, fieldsUndoIn, fieldsUndoOf, isFieldAction, judgeGroup, ruleVerdicts, undoFields, type GroupDay } from '@shared/engine/groupEdit'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (plan: readonly PlanBlock[]): Raw => ({ schema: 1, date: DATE, blocks: plan.map((b) => blockJson(b)) })
const scenario = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
const dayOf = (s: Scenario, now: string): GroupDay => {
  const ctx = s.contextAt(s.at(now))
  return { ctx, state: computeDay(ctx) }
}
const skipsOf = (j: { skipped: Array<{ id: string; why: string }> }) => Object.fromEntries(j.skipped.map((x) => [x.id, x.why]))

describe('D1058: judgeGroup / fieldPatch', () => {
  it('to działanie na polach bloku, jego łatka to samo pole (null – „jak podkategoria”)', () => {
    expect(isFieldAction({ k: 'autoStart', value: true })).toBe(true)
    expect(isFieldAction({ k: 'autoEnd', value: null })).toBe(true)
    expect(fieldPatch({ k: 'autoStart', value: true })).toEqual({ autoStart: true })
    expect(fieldPatch({ k: 'autoEnd', value: false })).toEqual({ autoEnd: false })
    expect(fieldPatch({ k: 'autoEnd', value: null })).toEqual({ autoEnd: null })
  })

  it('„Zaczyna się sam”: zaczęty pominięty („zaczęty”), reszta zmieniona; blok, który już ma wartość (też brak = null) – bez zmiany', () => {
    const plan = [flex('run', '09:00', 60), flex('a', '11:00', 30), flex('b', '12:00', 30, { autoStart: true }), flex('c', '13:00', 30, { autoStart: null })]
    const day = dayOf(scenario(plan).start('run', '09:00'), '09:10')
    const yes = judgeGroup(day, ['run', 'a', 'b', 'c'], { k: 'autoStart', value: true }, DATE)
    expect(yes.take).toEqual(['a', 'c'])
    expect(yes.same).toEqual(['b'])
    expect(skipsOf(yes)).toEqual({ run: 'zaczęty' })
    const back = judgeGroup(day, ['a', 'b', 'c'], { k: 'autoStart', value: null }, DATE)
    expect(back.take).toEqual(['b'])
    expect(back.same).toEqual(['a', 'c'])
  })

  it('„Kończy się sam”: trwający blok też (jak panel), skończony i zdjęty – pominięte z powodem', () => {
    const plan = [flex('run', '07:00', 60), flex('done', '08:00', 30), flex('park', '13:00', 30), flex('a', '14:00', 30)]
    const s = scenario(plan).start('run', '07:00').ran('done', '08:00', '08:30').raw({ k: 'block.park', block: 'park', at: scenario(plan).at('08:40'), rule: 'user' }, '08:40')
    const j = judgeGroup(dayOf(s, '08:50'), ['run', 'done', 'park', 'a'], { k: 'autoEnd', value: true }, DATE)
    expect(j.take).toEqual(['run', 'a'])
    expect(skipsOf(j)).toEqual({ done: 'skończony', park: 'zdjęty' })
  })
})

describe('D1058: zapis dnia i jedno „Cofnij”', () => {
  const plan = [flex('a', '10:00', 30), flex('b', '11:00', 30, { autoEnd: true })]

  it('zapisuje pole w pliku; null zdejmuje własną wartość; „Cofnij” przywraca poprzednie wartości jednym zapisem', () => {
    const before = fileOf(plan)
    const day = dayOf(scenario(plan), '08:00')
    const c = fieldDay(day, before, ['a', 'b'], { k: 'autoStart', value: true })
    expect(c.begun).toEqual([])
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.autoStart, b.autoEnd])).toEqual([
      ['a', true, undefined],
      ['b', true, true]
    ])
    const items = fieldsUndoOf(before, c.raw, DATE, plan)
    expect(items.map((u) => u.id)).toEqual(['a', 'b'])
    const u = undoFields(c.raw, DATE, items)
    expect(u.restored).toEqual(['a', 'b'])
    expect(dayFileFrom(u.raw, DATE).blocks.map((b) => [b.id, b.autoStart, b.autoEnd])).toEqual([
      ['a', undefined, undefined],
      ['b', undefined, true]
    ])
    const reset = fieldDay(day, c.raw, ['b'], { k: 'autoEnd', value: null })
    expect(dayFileFrom(reset.raw, DATE).blocks.find((b) => b.id === 'b')!.autoEnd).toBeUndefined()
  })

  it('„Kończy się sam” trwającego bloku to zapis planu, nie zdarzenie dziennika (tylko koszt zaczętego nim jest)', () => {
    const run = [flex('run', '07:00', 60)]
    const day = dayOf(scenario(run).start('run', '07:00'), '07:10')
    const c = fieldDay(day, fileOf(run), ['run'], { k: 'autoEnd', value: true })
    expect(c.begun).toEqual([])
    expect(dayFileFrom(c.raw, DATE).blocks[0]!.autoEnd).toBe(true)
    const cost = fieldDay(day, fileOf(run), ['run'], { k: 'cost', costs: { head: 4, emotions: 1, senses: 1, body: 0 } })
    expect(cost.begun.map((b) => b.id)).toEqual(['run'])
  })

  it('lista bloków (szablon): zmienione pola obu działań są w „Cofnij”', () => {
    const was = [flex('a', '10:00', 30)]
    const now = [{ ...was[0]!, autoStart: true, autoEnd: false }]
    expect(fieldsUndoIn(was, now)).toEqual([{ id: 'a', before: { autoStart: undefined, autoEnd: undefined }, after: { autoStart: true, autoEnd: false } }])
  })
})

describe('D1058: reguły pozycji menu (`ruleVerdicts`)', () => {
  it('start – bez zaczętych, koniec – bez skończonych i zdjętych; każda jak `judgeGroup` swojego działania', () => {
    const plan = [flex('run', '07:00', 60), flex('done', '08:00', 30), flex('a', '14:00', 30)]
    const s = scenario(plan).start('run', '07:00').ran('done', '08:00', '08:30')
    const day = dayOf(s, '08:50')
    const ids = ['run', 'done', 'a', 'nic']
    const v = ruleVerdicts(day, ids, DATE)
    const verdict = (k: 'autoStart' | 'autoEnd') => {
      const j = judgeGroup(day, ids, { k, value: true }, DATE)
      return { take: j.take.length + j.same.length, skipped: j.skipped.map((x) => x.why).sort() }
    }
    expect({ take: v.autoStart!.take, skipped: [...v.autoStart!.skipped].sort() }).toEqual(verdict('autoStart'))
    expect({ take: v.autoEnd!.take, skipped: [...v.autoEnd!.skipped].sort() }).toEqual(verdict('autoEnd'))
    expect(v.autoStart).toMatchObject({ take: 1 })
    expect(v.autoEnd).toMatchObject({ take: 2 })
  })
})

describe('D1041: blok, który zaczyna się sam, kończy się sam – „Kończy się sam” ≠ „tak” jest pomijane', () => {
  const fixedBlock = (id: string, at: string, o: Partial<PlanBlock> = {}) => flex(id, at, 30, { fixed: true, ...o })
  const plan = [fixedBlock('fx', '10:00'), flex('own', '11:00', 30, { autoStart: true }), fixedBlock('nostart', '12:00', { autoStart: false }), flex('plain', '13:00', 30)]
  const day = () => dayOf(scenario(plan), '08:00')

  it('„Nie” i „Jak podkategoria” pomijają bloki, które zaczynają się same (stały, własny start „tak”); „Tak”, blok z własnym startem „nie” i elastyczny – biorą', () => {
    const no = judgeGroup(day(), ['fx', 'own', 'nostart', 'plain'], { k: 'autoEnd', value: false }, DATE)
    expect(skipsOf(no)).toEqual({ fx: 'zaczyna się sam', own: 'zaczyna się sam' })
    expect(no.take).toEqual(['nostart', 'plain'])
    const inherit = judgeGroup(day(), ['fx', 'own', 'nostart', 'plain'], { k: 'autoEnd', value: null }, DATE)
    expect(skipsOf(inherit)).toEqual({ fx: 'zaczyna się sam', own: 'zaczyna się sam' })
    const yes = judgeGroup(day(), ['fx', 'own', 'nostart', 'plain'], { k: 'autoEnd', value: true }, DATE)
    expect(yes.skipped).toEqual([])
    expect(yes.take).toEqual(['fx', 'own', 'nostart', 'plain'])
  })

  it('wartość startu z podkategorii liczy się tak samo (sesja – nie zaczyna się sama, więc koniec można wyłączyć)', () => {
    const sesja = [fixedBlock('s', '10:00', { categoryId: 'sesja' })]
    const j = judgeGroup(dayOf(scenario(sesja), '08:00'), ['s'], { k: 'autoEnd', value: false }, DATE)
    expect(j.skipped).toEqual([])
    expect(j.take).toEqual(['s'])
  })

  it('pozycja menu „Kończy się sam”: bierze, gdy któryś blok może zostać wyłączony; nie bierze, gdy wszystkie zaczynają się same', () => {
    const v = ruleVerdicts(day(), ['fx', 'own', 'nostart', 'plain'], DATE)
    expect(v.autoEnd).toMatchObject({ take: 2 })
    expect([...v.autoEnd!.skipped].sort()).toEqual(['zaczyna się sam', 'zaczyna się sam'])
    const all = ruleVerdicts(day(), ['fx', 'own'], DATE)
    expect(all.autoEnd).toEqual({ take: 0, skipped: ['zaczyna się sam', 'zaczyna się sam'] })
  })
})
