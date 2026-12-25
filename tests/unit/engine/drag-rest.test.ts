/**
 * D1117: the rest of the day dragged by hand – Shift while a block is held (`restDragPreview`, written by `shiftedRestDay` with the dragged block) and „Resztę
 * też o ±N min” after a plain drag (`restAfterDrag`): the blocks of „Przesuń resztę dnia o…” (D736–D739, D1082), the block dragged always among them, the
 * preview what the day shows after the drop, the button the very file the drag with Shift would write.
 */
import { describe, expect, it } from 'vitest'
import { blockJson, dayRaw, type Raw } from '@shared/data/dayEdits'
import { computeDay } from '@shared/engine/day'
import { restAfterDrag, restAlsoLabel, restBeside, restDragPreview, restGrabs, restHintText } from '@shared/engine/dragRest'
import { fieldsUndoOf, shiftedDay, undoFields, type GroupDay } from '@shared/engine/groupEdit'
import { shiftedRestDay } from '@shared/engine/shiftRest'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { logicalMinuteOf } from '@shared/time/day'
import { atOf } from '@shared/engine/grid'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28'
const BEFORE = '2026-10-27'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (plan: readonly PlanBlock[]): Raw => ({ schema: 1, date: DATE, blocks: plan.map((b) => blockJson(b)) })
const scenario = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
function dayOf(s: Scenario, now: string): GroupDay {
  const ctx = s.contextAt(s.at(now), { snapshot: { ...s.snapshot, blocks: [] } })
  return { ctx, state: computeDay(ctx) }
}
const startsOf = (raw: Raw) => Object.fromEntries(dayFileFrom(raw, DATE).blocks.map((b) => [b.id, b.startMin]))
const spans = (m: ReadonlyMap<string, { startMin: number; endMin: number }>) => Object.fromEntries([...m].map(([id, s]) => [id, s.startMin]))

// a – dragged; F fixed, lek a lecture (stays); d „po bloku” of c.
const plan = () => [flex('przed', '09:00', 30), flex('a', '10:00', 60), flex('F', '11:30', 30, { fixed: true }), flex('lek', '13:00', 60, { fixed: true, origin: 'lecture' }), flex('c', '14:30', 30), flex('d', '15:00', 15, { startMin: null, anchor: 'c' })]

describe('D1117: Shift podczas przeciągania – blok i reszta dnia o te same minuty', () => {
  it('podgląd = to, co pokaże dzień po puszczeniu, i te same bloki, co „Przesuń resztę dnia o…” (stały jedzie, wykład zostaje, blok przed – też)', () => {
    const day = dayOf(scenario(plan()), '08:00')
    const p = restDragPreview(day, ['a'], 30, DATE, 'forecast')!
    expect(spans(p.moved)).toEqual({ a: lm('10:30'), F: lm('12:00'), c: lm('15:00'), d: lm('15:30') })
    expect(p.pushed.size).toBe(0)
    expect(p.count).toBe(4)
    const menu = shiftedRestDay(day, fileOf(plan()), ['a'], 30, DATE)
    const held = shiftedRestDay(day, fileOf(plan()), ['a'], 30, DATE, undefined, undefined, [], false, ['a'])
    expect(held.raw).toEqual(menu.raw)
    const after = computeDay({ ...day.ctx, plan: held.plan })
    const shown = new Map(after.forecast.map((x) => [x.block.id, logicalMinuteOf(after.grid.date, atOf(after.grid, x.from))]))
    for (const [id, s] of p.moved) expect(shown.get(id), id).toBe(s.startMin)
    // Earlier too, a day to come as its plan.
    const ahead = { ...day, ctx: { ...day.ctx } }
    expect(spans(restDragPreview(ahead, ['a'], -15, BEFORE, 'plan')!.moved)).toEqual({ a: lm('09:45'), F: lm('11:15'), c: lm('14:15'), d: lm('14:45') })
    expect(restDragPreview(day, ['a'], 0, DATE, 'forecast')).toBeNull()
  })

  it('przeciągany dojazd (w menu zostaje – D738) jedzie z resztą i nie liczy się jako stały, na który reszta najeżdża', () => {
    const p = [flex('dj', '10:00', 30, { categoryId: 'dojazd', variantId: 'dojazd', fixed: true }), flex('x', '10:30', 60), flex('y', '11:30', 30)]
    const day = dayOf(scenario(p), '08:00')
    const menu = shiftedRestDay(day, fileOf(p), ['dj'], 30, DATE)
    expect(menu.moved).toEqual(['x', 'y'])
    const held = shiftedRestDay(day, fileOf(p), ['dj'], 30, DATE, undefined, undefined, [], false, ['dj'])
    expect(startsOf(held.raw)).toEqual({ dj: lm('10:30'), x: lm('11:00'), y: lm('12:00') })
    expect(held.moved).toEqual(['dj', 'x', 'y'])
    // Earlier the rest runs into the commute left behind – never into the one that goes with it.
    expect(shiftedRestDay(day, fileOf(p), ['dj'], -15, DATE).over).toMatchObject({ kind: 'fixed' })
    expect(shiftedRestDay(day, fileOf(p), ['dj'], -15, DATE, undefined, undefined, [], false, ['dj']).over).toBeNull()
  })

  it('zaczęty albo miniony dzień – bez reszty; blok niezaczęty po swojej godzinie (D706, D642) jedzie od swojego kafla', () => {
    const p = [flex('a', '10:00', 30), flex('b', '11:00', 30)]
    const begun = dayOf(scenario(p).ran('a', '10:00', '10:20'), '10:40')
    expect(restGrabs(begun, ['a'], DATE)).toBe(false)
    expect(restGrabs(dayOf(scenario(p), '08:00'), ['a'], '2026-10-29')).toBe(false)
    const passed: GroupDay = { ...dayOf(scenario(p), '10:40'), energy: { enabled: true } }
    expect(restGrabs(passed, ['a'], DATE)).toBe(true)
    // The tile stands at 10:00; dropped at 10:45 – 45 min for both.
    expect(startsOf(shiftedRestDay(passed, fileOf(p), ['a'], 45, DATE, undefined, undefined, [], false, ['a']).raw)).toEqual({ a: lm('10:45'), b: lm('11:45') })
  })
})

describe('D1117: minuty podpowiedzi i przycisku – te, o które bloki naprawdę idą', () => {
  // Now 11:05: a dragged 180 min earlier stops at now, b right behind it, c behind b – or, with room, the whole 180 min.
  const at = (c: string) => [flex('a', '13:00', 60), flex('b', '14:00', 60), flex('c', c, 30)]
  const going = (c: string) => {
    const day = dayOf(scenario(at(c)), '11:05')
    const p = restDragPreview(day, ['a'], -180, DATE, 'forecast')!
    return { by: p.by, starts: spans(p.moved), beside: restBeside(day, fileOf(at(c)), ['a'], -180, DATE) }
  }

  it('wcześniej, zatrzymane na „teraz”: tyle, o ile stoi każdy z nich, nie ile przebył wskaźnik', () => {
    expect(going('15:00')).toEqual({ by: [-115, -115, -115], starts: { a: lm('11:05'), b: lm('12:05'), c: lm('13:05') }, beside: [-115, -115] })
    // A break before c is taken up first; with a long one it goes the whole way.
    expect(going('15:30')).toEqual({ by: [-115, -115, -145], starts: { a: lm('11:05'), b: lm('12:05'), c: lm('13:05') }, beside: [-115, -145] })
    expect(going('17:00')).toEqual({ by: [-115, -115, -180], starts: { a: lm('11:05'), b: lm('12:05'), c: lm('14:00') }, beside: [-115, -180] })
  })

  it('później za ostatni start doby (03:59): tyle, o ile naprawdę stoi; grupa równoległa – jak jej pierwszy blok', () => {
    const late = [flex('a', '22:00', 30), flex('b', '23:00', 30)]
    const day = dayOf(scenario(late), '12:00')
    const p = restDragPreview(day, ['a'], 330, DATE, 'forecast')!
    expect(p.by).toEqual([330, lm('03:59') - lm('23:00')])
    const both = [flex('a', '13:00', 60), flex('b', '14:00', 60), flex('r', '14:00', 60, { alongside: 'b' })]
    const g = dayOf(scenario(both), '08:00')
    expect(restBeside(g, fileOf(both), ['a'], 30, DATE)).toEqual([30, 30])
  })

  it('nic obok nie ruszy się o ani minutę – bez przycisku', () => {
    // b „po bloku” stands at the day's last start (03:59) already: later it would only get that hour of its own.
    const p = [flex('a', '03:00', 59), flex('b', '03:59', 15, { startMin: null, anchor: 'a' })]
    const day = dayOf(scenario(p), '12:00')
    expect(shiftedRestDay(day, fileOf(p), ['a'], 30, DATE).by.get('b')).toBe(0)
    expect(restBeside(day, fileOf(p), ['a'], 30, DATE)).toEqual([])
  })
})

describe('D1117: „Resztę też o ±N min” po zwykłym przeciągnięciu', () => {
  const dragged = (day: GroupDay, file: Raw, id: string, minutes: number) => shiftedDay(day, file, [id], minutes, DATE).raw

  it('ten sam plik, co przeciągnięcie z Shiftem (także blok „po bloku” przeciągniętego), a „Cofnij” z obu – plik sprzed przeciągnięcia', () => {
    const p = [...plan(), flex('po', '11:00', 15, { startMin: null, anchor: 'a' })]
    const day = dayOf(scenario(p), '08:00')
    const file = fileOf(p)
    const moved = dragged(day, file, 'a', 30)
    // A plain drag leaves the follower where it stood, with an hour of its own (D708).
    expect(startsOf(moved)).toMatchObject({ a: lm('10:30'), po: lm('11:00') })
    expect(restBeside(day, file, ['a'], 30, DATE)).toEqual([30, 30, 30, 30])
    const both = restAfterDrag(day, file, moved, ['a'], 30, DATE)
    expect(both.raw).toEqual(shiftedRestDay(day, file, ['a'], 30, DATE, undefined, undefined, [], false, ['a']).raw)
    expect(startsOf(both.raw)).toMatchObject({ przed: lm('09:00'), a: lm('10:30'), po: lm('11:30'), F: lm('12:00'), lek: lm('13:00'), c: lm('15:00') })
    const back = undoFields(both.raw, DATE, fieldsUndoOf(file, both.raw, DATE, day.ctx.plan))
    expect(back.kept).toEqual([])
    expect(back.raw).toEqual(dayRaw(file, DATE))
  })

  it('blok zaczął się tam, gdzie go upuszczono, zanim kliknięto – zostaje, reszta jedzie', () => {
    const p = [flex('a', '10:00', 30), flex('b', '11:00', 30)]
    const file = fileOf(p)
    const before = dayOf(scenario(p), '09:50')
    const moved = dragged(before, file, 'a', -5)
    const begun = dayOf(scenario(p).start('a', '09:55'), '09:55')
    const both = restAfterDrag(begun, file, moved, ['a'], -5, DATE)
    expect(startsOf(both.raw)).toEqual({ a: lm('09:55'), b: lm('10:55') })
    expect(both.moved).toEqual(['b', 'a'])
  })

  it('nie ma czego przesunąć (ostatni blok, zaczęty, 0 min) – bez przycisku', () => {
    const day = dayOf(scenario(plan()), '08:00')
    expect(restBeside(day, fileOf(plan()), ['c'], 30, DATE)).toEqual([30])
    const last = [flex('a', '10:00', 30), flex('b', '11:00', 30)]
    const d2 = dayOf(scenario(last), '08:00')
    expect(restBeside(d2, fileOf(last), ['b'], 30, DATE)).toEqual([])
    expect(restBeside(d2, fileOf(last), ['a'], 0, DATE)).toEqual([])
    expect(restBeside(dayOf(scenario(last).ran('a', '10:00', '10:20'), '10:40'), fileOf(last), ['a'], 60, DATE)).toEqual([])
    const alone = restAfterDrag(d2, fileOf(last), dragged(d2, fileOf(last), 'b', 30), ['b'], 30, DATE)
    expect(alone.moved).toEqual([])
    expect(startsOf(alone.raw)).toEqual({ a: lm('10:00'), b: lm('11:30') })
  })

  it('słowa: minuty ze znakiem, liczba bloków z tym trzymanym; bloki idące o różne minuty – od najmniejszych do największych', () => {
    expect(restAlsoLabel([30, 30])).toBe('Resztę też o +30 min')
    expect(restAlsoLabel([-15])).toBe('Resztę też o −15 min')
    expect(restAlsoLabel([-145, -115, 0, -115])).toBe('Resztę też o −115 do −145 min')
    expect(restHintText([30, 30, 30, 30], 4)).toBe('Z resztą dnia +30 min · 4 bloki')
    expect(restHintText([-5], 1)).toBe('Z resztą dnia −5 min · 1 blok')
  })
})
