/**
 * D1058, D1083: „Zaczyna i kończy się sam” w zmianie grupowej („Zmień N bloków”) – jedno działanie `GroupAction` `autoStart` na polu bloku: które bloki
 * bierze (także trwający – zmienia mu tylko koniec, jak panel; nie skończony ani zdjęty), łatka pola, zapis dnia z lustrem `autoEnd` (T6251), jedno
 * „Cofnij” i reguła pozycji menu.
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

describe('D1058, D1083: judgeGroup / fieldPatch', () => {
  it('to działanie na polu bloku, jego łatka to samo pole (null – „jak podkategoria”)', () => {
    expect(isFieldAction({ k: 'autoStart', value: true })).toBe(true)
    expect(fieldPatch({ k: 'autoStart', value: true })).toEqual({ autoStart: true })
    expect(fieldPatch({ k: 'autoStart', value: false })).toEqual({ autoStart: false })
    expect(fieldPatch({ k: 'autoStart', value: null })).toEqual({ autoStart: null })
  })

  it('trwający blok też (zmienia tylko koniec, jak panel), skończony i zdjęty – pominięte z powodem; blok, który już ma wartość (też brak = null) – bez zmiany', () => {
    const plan = [flex('run', '07:00', 60), flex('done', '08:00', 30), flex('park', '13:00', 30), flex('a', '14:00', 30), flex('b', '15:00', 30, { autoStart: true }), flex('c', '16:00', 30, { autoStart: null })]
    const s = scenario(plan).start('run', '07:00').ran('done', '08:00', '08:30').raw({ k: 'block.park', block: 'park', at: scenario(plan).at('08:40'), rule: 'user' }, '08:40')
    const day = dayOf(s, '08:50')
    const yes = judgeGroup(day, ['run', 'done', 'park', 'a', 'b', 'c'], { k: 'autoStart', value: true }, DATE)
    expect(yes.take).toEqual(['run', 'a', 'c'])
    expect(yes.same).toEqual(['b'])
    expect(skipsOf(yes)).toEqual({ done: 'skończony', park: 'zdjęty' })
    const back = judgeGroup(day, ['a', 'b', 'c'], { k: 'autoStart', value: null }, DATE)
    expect(back.take).toEqual(['b'])
    expect(back.same).toEqual(['a', 'c'])
  })

  it('stały i sesja też (jedna wartość: „nie” wyłącza też ich koniec według planu)', () => {
    const plan = [flex('fx', '10:00', 30, { fixed: true }), flex('s', '11:00', 30, { fixed: true, categoryId: 'sesja' }), flex('own', '12:00', 30, { autoStart: true })]
    const no = judgeGroup(dayOf(scenario(plan), '08:00'), ['fx', 's', 'own'], { k: 'autoStart', value: false }, DATE)
    expect(no.skipped).toEqual([])
    expect(no.take).toEqual(['fx', 's', 'own'])
  })
})

describe('D1058, D1083: zapis dnia i jedno „Cofnij”', () => {
  const plan = [flex('a', '10:00', 30), flex('b', '11:00', 30, { autoStart: false })]

  it('zapisuje pole z lustrem w pliku; null zdejmuje własną wartość; „Cofnij” przywraca poprzednie wartości jednym zapisem', () => {
    const before = fileOf(plan)
    const day = dayOf(scenario(plan), '08:00')
    const c = fieldDay(day, before, ['a', 'b'], { k: 'autoStart', value: true })
    expect(c.begun).toEqual([])
    expect(dayFileFrom(c.raw, DATE).blocks.map((b) => [b.id, b.autoStart])).toEqual([
      ['a', true],
      ['b', true]
    ])
    // T6251: the mirror an older version reads.
    expect((c.raw.blocks as Raw[]).map((b) => [b.autoStart, b.autoEnd])).toEqual([
      [true, true],
      [true, true]
    ])
    const items = fieldsUndoOf(before, c.raw, DATE, plan)
    expect(items.map((u) => u.id)).toEqual(['a', 'b'])
    const u = undoFields(c.raw, DATE, items)
    expect(u.restored).toEqual(['a', 'b'])
    expect(dayFileFrom(u.raw, DATE).blocks.map((b) => [b.id, b.autoStart])).toEqual([
      ['a', undefined],
      ['b', false]
    ])
    expect((u.raw.blocks as Raw[]).find((b) => b.id === 'b')).toMatchObject({ autoStart: false, autoEnd: false })
    const reset = fieldDay(day, c.raw, ['b'], { k: 'autoStart', value: null })
    expect(dayFileFrom(reset.raw, DATE).blocks.find((b) => b.id === 'b')!.autoStart).toBeUndefined()
    expect((reset.raw.blocks as Raw[]).find((b) => b.id === 'b')).toMatchObject({ autoStart: null, autoEnd: null })
  })

  it('trwający blok: zapis planu, nie zdarzenie dziennika (tylko koszt zaczętego nim jest)', () => {
    const run = [flex('run', '07:00', 60)]
    const day = dayOf(scenario(run).start('run', '07:00'), '07:10')
    const c = fieldDay(day, fileOf(run), ['run'], { k: 'autoStart', value: true })
    expect(c.begun).toEqual([])
    expect(dayFileFrom(c.raw, DATE).blocks[0]!.autoStart).toBe(true)
    const cost = fieldDay(day, fileOf(run), ['run'], { k: 'cost', costs: { head: 4, emotions: 1, senses: 1, body: 0 } })
    expect(cost.begun.map((b) => b.id)).toEqual(['run'])
  })

  it('lista bloków (szablon): zmienione pole jest w „Cofnij”', () => {
    const was = [flex('a', '10:00', 30)]
    const now = [{ ...was[0]!, autoStart: true }]
    expect(fieldsUndoIn(was, now)).toEqual([{ id: 'a', before: { autoStart: undefined }, after: { autoStart: true } }])
  })
})

describe('D1058, D1083: reguła pozycji menu (`ruleVerdicts`)', () => {
  it('jedna pozycja – bez skończonych i zdjętych, jak `judgeGroup` jej działania; osobnej pozycji końca nie ma', () => {
    const plan = [flex('run', '07:00', 60), flex('done', '08:00', 30), flex('a', '14:00', 30)]
    const s = scenario(plan).start('run', '07:00').ran('done', '08:00', '08:30')
    const day = dayOf(s, '08:50')
    const ids = ['run', 'done', 'a', 'nic']
    const v = ruleVerdicts(day, ids, DATE)
    const j = judgeGroup(day, ids, { k: 'autoStart', value: true }, DATE)
    expect({ take: v.autoStart!.take, skipped: [...v.autoStart!.skipped].sort() }).toEqual({ take: j.take.length + j.same.length, skipped: j.skipped.map((x) => x.why).sort() })
    expect(v.autoStart).toMatchObject({ take: 2 })
    expect('autoEnd' in v).toBe(false)
  })
})
