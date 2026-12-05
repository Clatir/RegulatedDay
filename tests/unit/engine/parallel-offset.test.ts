/**
 * D963, D965 (T5280–T5286): a block beside another with a start of its own inside it – „X” 9:00–10:00, a new block from 9:15 beside it.
 * Both run at once as a group of parallel blocks (D493: the forecast, the energy, the timer); it keeps its offset from the group's first
 * block and goes with it (moved, late). The day's file holds the offset as a pair `besideOf` + `besideMin` that counts only while it names
 * the block `alongside` names (a version that does not know it, changing `alongside`, leaves a pair that no longer counts).
 */
import { describe, expect, it } from 'vitest'
import { blockInfos, plannedSpan } from '@shared/engine/blocks'
import { computeDay, shownForecaster } from '@shared/engine/day'
import { logicalSpan } from '@shared/engine/grid'
import { besideNew, groupRootOf, leaveGroup, parallelDrop, placePatch, plannedStart } from '@shared/engine/parallel'
import { copiedDay, moveBetweenDays, stayRuleOf } from '@shared/engine/planEdit'
import { movedDays, shiftPatches } from '@shared/engine/groupEdit'
import { copyHeads, draggedDays, judgeDrag } from '@shared/engine/groupDrag'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { blockJson, dayBlocks, putBlock, takeBlock, type Raw } from '@shared/data/dayEdits'
import { besideMinOf, dayFileFrom, planBlockFrom, type PlanBlock } from '@shared/model/plan'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

const flex = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, origin: 'user' })
const beside = (b: PlanBlock, root: string, min = 0): PlanBlock => ({ ...b, alongside: root, ...(min > 0 ? { besideOf: root, besideMin: min } : {}) })

const day = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan }).observe('07:00', null)

/** Where the forecast of `plan` counted at `now` puts each block (logical minutes) and whether in the background. */
function shown(s: Scenario, now = '07:30') {
  const st = computeDay(s.contextAt(s.at(now)))
  return (id: string) => {
    const p = st.forecast.find((x) => x.block.id === id)
    return p ? { ...logicalSpan(st.grid, p.from, p.to), bg: p.bg } : null
  }
}

/** „X” 9:00–10:00, „Y” (30 min) beside it from 9:15, „C” at 10:00. */
const xy = () => [flex('x', '09:00', 60), beside(flex('y', '09:15', 30), 'x', 15), flex('c', '10:00', 30)]

describe('D963 – blok obok z własnym startem: plik dnia (T5280)', () => {
  const raw = { id: 'y', categoryId: 'inne', startMin: lm('09:15'), durationMin: 30, alongside: 'x', besideStart: lm('09:15') }

  it('para czytana tylko, gdy wskazuje ten sam blok co „obok” – inaczej blok startuje z grupą', () => {
    expect(besideMinOf(planBlockFrom({ ...raw, besideOf: 'x', besideMin: 15 })!)).toBe(15)
    // „Obok” changed by a version that does not know the pair: it no longer counts.
    expect(besideMinOf(planBlockFrom({ ...raw, alongside: 'z', besideOf: 'x', besideMin: 15 })!)).toBe(0)
    expect(besideMinOf(planBlockFrom({ ...raw, alongside: undefined, besideOf: 'x', besideMin: 15 })!)).toBe(0)
    expect(besideMinOf(planBlockFrom({ ...raw, besideOf: 'x', besideMin: -5 })!)).toBe(0)
    expect(besideMinOf(planBlockFrom({ ...raw, besideOf: 'x', besideMin: 2.5 })!)).toBe(0)
    expect(planBlockFrom(raw)).not.toHaveProperty('besideMin')
  })

  it('zapis: para, która się liczy, zostaje; blok wyjęty z grupy traci ją w pliku; nieznane pola zostają', () => {
    const y = planBlockFrom({ ...raw, besideOf: 'x', besideMin: 15 })!
    expect(blockJson(y)).toMatchObject({ alongside: 'x', besideOf: 'x', besideMin: 15, besideStart: lm('09:15') })
    const before = { ...raw, besideOf: 'x', besideMin: 15, future: 1 }
    const out = blockJson({ ...y, alongside: null }, before)
    expect(out).not.toHaveProperty('besideOf')
    expect(out).not.toHaveProperty('besideMin')
    expect(out).not.toHaveProperty('besideStart')
    expect(out.future).toBe(1)
    expect(blockJson({ ...y, alongside: null })).not.toHaveProperty('besideMin')
  })
})

describe('przegląd r1 – para tylko przy starcie, przy którym ją zapisano (T5296)', () => {
  const raw = { id: 'y', categoryId: 'inne', startMin: lm('09:15'), durationMin: 30, alongside: 'x', besideOf: 'x', besideMin: 15, besideStart: lm('09:15') }

  it('wersja bez pary (1.54) wyjęła blok z grupy i dołączyła go znów (start grupy) – stary odstęp nie wraca', () => {
    expect(besideMinOf(planBlockFrom(raw)!)).toBe(15)
    expect(besideMinOf(planBlockFrom({ ...raw, startMin: lm('09:00') })!)).toBe(0)
    // Its first block moved there (11:00, the block with it – as 1.54 shows it): with its group, as there.
    expect(besideMinOf(planBlockFrom({ ...raw, startMin: lm('11:00') })!)).toBe(0)
    expect(besideMinOf(planBlockFrom({ ...raw, besideStart: undefined })!)).toBe(0)
  })

  it('zapis 1.55: przesunięcie pierwszego bloku przepisuje start bloku obok i znacznik – para zostaje; para, która się nie liczy, schodzi z pliku', () => {
    const first: Raw = { id: 'x', categoryId: 'inne', startMin: lm('09:00'), durationMin: 60 }
    const file: Raw = { schema: 1, date: DATE, blocks: [first, raw] }
    const x = dayFileFrom(file, DATE).blocks[0]!
    const moved = dayBlocks(putBlock(file, { ...x, startMin: lm('11:00') }))[1] as Raw
    expect([moved.startMin, moved.besideStart, besideMinOf(planBlockFrom(moved)!)]).toEqual([lm('11:15'), lm('11:15'), 15])
    const stale: Raw = { schema: 1, date: DATE, blocks: [first, { ...raw, startMin: lm('09:00') }] }
    const after = dayBlocks(putBlock(stale, { ...x, startMin: lm('11:00') }))[1] as Raw
    expect([after.startMin, 'besideOf' in after, 'besideMin' in after, 'besideStart' in after]).toEqual([lm('11:00'), false, false, false])
  })

  it('pierwszy blok grupy wyjęty z pliku: blok, który go zastępuje (najmniejszy odstęp), ciągnie resztę – odstęp od siebie (T5296)', () => {
    const pair = (id: string, at: string, min: number): Raw => ({ id, categoryId: 'inne', startMin: lm(at), durationMin: 30, alongside: 'x', besideOf: 'x', besideMin: min, besideStart: lm(at) })
    // „X” 9:00 gone; „Y” (+10) stands for it, „Z” (+30) – 20 min after „Y”.
    const file: Raw = { schema: 1, date: DATE, blocks: [pair('y', '09:10', 10), pair('z', '09:30', 30)] }
    const y = dayFileFrom(file, DATE).blocks[0]!
    const z = dayBlocks(putBlock(file, { ...y, startMin: lm('11:10') }))[1] as Raw
    expect([z.startMin, z.besideStart, besideMinOf(planBlockFrom(z)!)]).toEqual([lm('11:30'), lm('11:30'), 30])
    const plan = dayFileFrom({ ...file, blocks: [pair('y', '11:10', 10), z] }, DATE).blocks
    expect(plannedStart(plan[1]!, new Map(plan.map((b) => [b.id, b])))).toBe(lm('11:30'))
  })
})

describe('przegląd r1 – odstęp w minutach zegara, doba 23 h (T5298)', () => {
  it('27.03.2027: „Y” obok „X” 01:30 z odstępem do 03:10 stoi o 03:10 (40 min po „X” – godzina 02 nie istnieje), w prognozie też', () => {
    const date = '2027-03-27'
    const plan = [flex('x', '01:30', 60), beside(flex('y', '03:10', 20), 'x', 100)]
    const s = new Scenario({ date, plan }).observe('07:00', null)
    const st = computeDay(s.contextAt(s.at('07:30')))
    const byId = new Map(blockInfos(st.grid, plan, st.facts, s.contextAt(s.at('07:30')).snapshot.settings, {}).map((b) => [b.id, b]))
    const y = byId.get('y')!
    expect(y.besideMin).toBe(40)
    const span = plannedSpan(y, byId)!
    expect(logicalSpan(st.grid, span.start, span.end)).toEqual({ startMin: lm('03:10'), endMin: lm('03:30') })
    expect(shown(s)('y')).toEqual({ startMin: lm('03:10'), endMin: lm('03:30'), bg: true })
  })
})

describe('D963 – start wewnątrz bloku obok (T5281)', () => {
  it('plan: „Y” od 9:15 do 9:45, obok „X”', () => {
    const plan = xy()
    const s = day(plan)
    const st = computeDay(s.contextAt(s.at('07:30')))
    const infos = blockInfos(st.grid, plan, st.facts, s.contextAt(s.at('07:30')).snapshot.settings, {})
    const byId = new Map(infos.map((b) => [b.id, b]))
    expect(byId.get('y')).toMatchObject({ alongside: 'x', besideMin: 15 })
    const span = plannedSpan(byId.get('y')!, byId)!
    expect(logicalSpan(st.grid, span.start, span.end)).toEqual({ startMin: lm('09:15'), endMin: lm('09:45') })
    expect(plannedStart(plan[1]!, new Map(plan.map((b) => [b.id, b])))).toBe(lm('09:15'))
  })

  it('prognoza: oba trwają naraz – „Y” w tle grupy od 9:15, „C” o swojej godzinie', () => {
    const at = shown(day(xy()))
    expect(at('x')).toEqual({ startMin: lm('09:00'), endMin: lm('10:00'), bg: false })
    expect(at('y')).toEqual({ startMin: lm('09:15'), endMin: lm('09:45'), bg: true })
    expect(at('c')).toEqual({ startMin: lm('10:00'), endMin: lm('10:30'), bg: false })
  })

  it('energia: blok obok liczy się od 9:15 jako blok grupy w tle (D493) – jak blok obok bez odstępu, tylko później', () => {
    const checked = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan }).observe('07:00', null).checkin('07:30', { head: [2, 2], emotions: [2, 2], senses: [2, 2] })
    const heavy = (b: PlanBlock): PlanBlock => ({ ...b, categoryId: 'analiza' })
    const runsOf = (s: Scenario) => {
      const g = s.state('07:40').grid
      return (s.energy('07:40').runs ?? []).filter((r) => r.id === 'y').map((r) => ({ ...logicalSpan(g, r.from, r.to), bg: r.bg }))
    }
    expect(runsOf(checked([flex('x', '09:00', 60), heavy(beside(flex('y', '09:15', 30), 'x', 15))]))).toEqual([{ startMin: lm('09:15'), endMin: lm('09:45'), bg: true }])
    expect(runsOf(checked([flex('x', '09:00', 60), heavy(beside(flex('y', '09:00', 30), 'x'))]))).toEqual([{ startMin: lm('09:00'), endMin: lm('09:30'), bg: true }])
  })

  it('upuszczenie z odstępem: dołącza do grupy pierwszego bloku, start = jego start + odstęp; grupa pełna – zaraz po niej (D492)', () => {
    const plan = [flex('x', '09:00', 60), flex('n', '13:00', 30)]
    expect(parallelDrop(plan, 'n', 'x', 3, () => lm('10:00'), 15)).toEqual({ kind: 'join', root: 'x', patch: { startMin: lm('09:15'), anchor: null, alongside: 'x', besideOf: 'x', besideMin: 15 }, others: [] })
    expect(parallelDrop(plan, 'n', 'x', 1, () => lm('10:00'), 15)).toMatchObject({ kind: 'full', root: 'x', patch: { startMin: lm('10:00'), alongside: null } })
  })

  it('nowy blok obok (D953 a, D963): na bloku grupy – w grupie jej pierwszego bloku, z odstępem albo razem; grupa pełna – po niej', () => {
    const plan = [flex('x', '09:00', 60), beside(flex('b', '09:00', 30), 'x')]
    expect(besideNew(plan, 'b', 3, () => lm('10:00'))).toMatchObject({ kind: 'join', root: 'x', patch: { startMin: lm('09:00'), alongside: 'x' } })
    expect(besideNew(plan, 'b', 3, () => lm('10:00'), 30)).toMatchObject({ kind: 'join', root: 'x', patch: { startMin: lm('09:30'), alongside: 'x', besideOf: 'x', besideMin: 30 } })
    expect(besideNew(plan, 'x', 2, () => lm('10:00'), 30)).toMatchObject({ kind: 'full', root: 'x', patch: { startMin: lm('10:00'), alongside: null } })
    expect(besideNew(plan, 'nie-ma', 3, () => lm('10:00'))).toBeNull()
  })

  it('D970 (T5295): grupa, którą oś rysuje gdzie indziej (biegnie od 9:10, teraz 9:40) – od jej miejsca na osi + odstęp, nigdy przed „teraz”', () => {
    const plan = [flex('x', '09:00', 60)]
    const at = { base: lm('09:10'), nowMin: lm('09:40') }
    expect(besideNew(plan, 'x', 3, () => lm('10:00'), 0, at)).toMatchObject({ kind: 'join', patch: { startMin: lm('09:40'), alongside: 'x' } })
    expect(besideNew(plan, 'x', 3, () => lm('10:00'), 45, at)).toMatchObject({ kind: 'join', patch: { startMin: lm('09:55'), besideMin: 45 } })
  })
})

describe('D965 – jedzie z pierwszym blokiem (T5281, T5282)', () => {
  const raw = (blocks: PlanBlock[]): Raw => ({ schema: 1, date: DATE, blocks: blocks.map((b) => blockJson(b)) })

  it('„X” przesunięty na 11:00 – „Y” zaczyna się o 11:15 (plik dnia i plan)', () => {
    const plan = xy()
    const r = putBlock(raw(plan), { ...plan[0]!, startMin: lm('11:00') })
    expect(dayBlocks(r).map((x) => [(x as Raw).id, (x as Raw).startMin])).toEqual([
      ['x', lm('11:00')],
      ['y', lm('11:15')],
      ['c', lm('10:00')]
    ])
    const after = dayFileFrom(r, DATE).blocks
    const at = shown(day(after))
    expect(at('y')).toEqual({ startMin: lm('11:15'), endMin: lm('11:45'), bg: true })
  })

  it('„X” zaczęty później (9:10) – „Y” w prognozie o 9:25', () => {
    const s = day(xy())
    s.start('x', '09:10')
    const at = shown(s, '09:12')
    expect(at('y')).toEqual({ startMin: lm('09:25'), endMin: lm('09:55'), bg: true })
  })

  it('„Przesuń o” całej grupy – odstęp zostaje; część grupy – każdy o tyle samo, nowa grupa trzyma odstępy', () => {
    const plan = [flex('x', '09:00', 60), beside(flex('y', '09:15', 30), 'x', 15), beside(flex('z', '09:30', 30), 'x', 30)]
    const whole = shiftPatches(plan, ['x', 'y', 'z'], 60)
    expect(whole).toEqual([{ id: 'x', patch: { startMin: lm('10:00') } }])
    const part = shiftPatches(plan, ['y', 'z'], 60)
    expect(part).toEqual([
      { id: 'y', patch: { startMin: lm('10:15'), anchor: null, alongside: null } },
      { id: 'z', patch: { startMin: lm('10:30'), alongside: 'y', besideOf: 'y', besideMin: 15 } }
    ])
  })

  it('pierwszy blok wychodzi z grupy (D497): reszta zostaje na swoich godzinach – pierwszym jest ten, który zaczyna się najwcześniej', () => {
    const plan = [flex('x', '09:00', 60), beside(flex('y', '09:15', 30), 'x', 15), beside(flex('z', '09:30', 30), 'x', 30)]
    expect(leaveGroup(plan, 'x')).toEqual([
      { id: 'y', patch: { alongside: null, startMin: lm('09:15'), anchor: null } },
      { id: 'z', patch: { alongside: 'y', besideOf: 'y', besideMin: 15, startMin: lm('09:30'), anchor: null } }
    ])
    // Its place changed by hand (D497, D498): it leaves – also to another hour inside the first block (T5283).
    expect(placePatch(plan, 'y', { startMin: lm('09:30') })).toEqual({ patch: { startMin: lm('09:30'), alongside: null }, others: [] })
  })

  it('pierwszy blok usunięty z pliku: za niego stoi ten, który zaczyna się najwcześniej; reszta zostaje na swoich godzinach', () => {
    const plan = [flex('x', '09:00', 60), beside(flex('z', '09:30', 30), 'x', 30), beside(flex('y', '09:15', 30), 'x', 15)]
    const left = dayFileFrom(takeBlock(raw(plan), 'x'), DATE).blocks
    expect(groupRootOf(new Map(left.map((b) => [b.id, b])), 'z')).toBe('y')
    const at = shown(day(left))
    expect(at('y')).toEqual({ startMin: lm('09:15'), endMin: lm('09:45'), bg: false })
    expect(at('z')).toEqual({ startMin: lm('09:30'), endMin: lm('10:00'), bg: true })
  })

  it('pierwszy blok skończony: reszta zostaje razem na swoich godzinach (T5282)', () => {
    const plan = [flex('x', '07:00', 10), beside(flex('z', '07:45', 30), 'x', 45), beside(flex('y', '07:30', 30), 'x', 30)]
    const s = day(plan).ran('x', '07:00', '07:10')
    const at = shown(s, '07:20')
    expect(at('y')).toEqual({ startMin: lm('07:30'), endMin: lm('08:00'), bg: false })
    expect(at('z')).toEqual({ startMin: lm('07:45'), endMin: lm('08:15'), bg: true })
  })

  it('kopia dnia trzyma odstęp; przeniesienie bloku obok na inny dzień – bez grupy i bez pary w pliku', () => {
    const plan = xy()
    const copy = copiedDay(plan)
    expect(copy[1]).toMatchObject({ alongside: copy[0]!.id, besideOf: copy[0]!.id, besideMin: 15 })
    const moved = moveBetweenDays(raw(plan), null, plan[1]!, plan, DATE, '2026-10-29')
    const there = dayBlocks(moved.target).find((x) => (x as Raw).id === 'y') as Raw
    expect(there.alongside).toBeNull()
    expect(there).not.toHaveProperty('besideMin')
    expect(there.startMin).toBe(lm('09:15'))
  })
})

describe('D963 – timer grupy (T5285)', () => {
  function click(s: Scenario, time: string, act: TimerAction) {
    const t = s.at(time)
    const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }

  it('„Zacznij” na „X” o 9:00 nie zaczyna „Y” sprzed jego godziny; „Zacznij” na „Y” o 9:15 – dołącza do biegnącej grupy', () => {
    const s = day(xy())
    const r = click(s, '09:00', { a: 'start', block: 'x' })
    expect(r.ok && r.events.filter((e) => e.k === 'block.start').map((e) => e.block)).toEqual(['x'])
    const y = click(s, '09:15', { a: 'start', block: 'y' })
    expect(y.ok && y.events.filter((e) => e.k === 'block.start').map((e) => e.block)).toEqual(['y'])
    const t = timerNow(s.state('09:16'))
    expect([t.fg?.info.id, ...t.bg.map((b) => b.info.id)].sort()).toEqual(['x', 'y'])
  })

  it('D970: „Zacznij” na „X” o 9:20 (po planowanej godzinie „Y”) nie zaczyna „Y” – jego godzina to start grupy + odstęp, 9:35, jak w prognozie', () => {
    const s = day(xy())
    const r = click(s, '09:20', { a: 'start', block: 'x' })
    expect(r.ok && r.events.filter((e) => e.k === 'block.start').map((e) => e.block)).toEqual(['x'])
    expect(shown(s, '09:21')('y')).toEqual({ startMin: lm('09:35'), endMin: lm('10:05'), bg: true })
  })
})

describe('przegląd r1 – grupa z odstępem przeniesiona na inny dzień (D970, T5293)', () => {
  const NEXT = '2026-10-29'
  const fileOf = (date: string, plan: readonly PlanBlock[]): Raw => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
  const groupDay = (s: Scenario, now: string) => {
    const ctx = s.contextAt(s.at(now))
    return { ctx, state: computeDay(ctx) }
  }
  const pairOf = (raw: Raw, date: string, id: string) => {
    const b = dayFileFrom(raw, date).blocks.find((x) => x.id === id)!
    return [b.startMin, b.alongside, besideMinOf(b)]
  }

  it('„Przenieś na dzień” całej grupy: blok obok jedzie z pierwszym i trzyma odstęp', () => {
    const plan = xy()
    const src = groupDay(day(plan), '07:30')
    const m = movedDays({ from: src, to: null, fromRaw: fileOf(DATE, plan), toRaw: null, take: ['x', 'y'], toDate: NEXT, stay: stayRuleOf(src.state.facts, src.ctx.snapshot.settings) })
    expect(pairOf(m.target, NEXT, 'x')).toEqual([lm('09:00'), null, 0])
    expect(pairOf(m.target, NEXT, 'y')).toEqual([lm('09:15'), 'x', 15])
  })

  it('przeciągnięcie całej grupy na inny dzień: to samo', () => {
    const plan = xy()
    const days = new Map([
      [DATE, groupDay(day(plan), '07:30')],
      [NEXT, groupDay(new Scenario({ date: NEXT, plan: [] }).observe('07:00', null), '07:30')]
    ])
    const judged = judgeDrag(days, [{ date: DATE, id: 'x' }, { date: DATE, id: 'y' }], { days: 1, minutes: 60 }, DATE)
    const d = draggedDays({ days, raws: new Map([[DATE, fileOf(DATE, plan)]]) }, judged, DATE)
    const target = d.days.find((x) => x.date === NEXT)!
    expect(pairOf(target.after!, NEXT, 'x')).toEqual([lm('10:00'), null, 0])
    expect(pairOf(target.after!, NEXT, 'y')).toEqual([lm('10:15'), 'x', 15])
  })

  it('blok obok upuszczony na blok innego dnia (D492) – razem z nim, bez starego odstępu', () => {
    const plan = xy()
    const other = [flex('t', '13:00', 60)]
    const moved = moveBetweenDays(fileOf(DATE, plan), fileOf(NEXT, other), plan[1]!, plan, DATE, NEXT, true, { startMin: lm('13:00'), alongside: 't' })
    expect(pairOf(moved.target, NEXT, 'y')).toEqual([lm('13:00'), 't', 0])
  })
})

describe('przegląd r1 – kopie części grupy z odstępami (T5286)', () => {
  it('pierwszy blok grupy niekopiowany: głową kopii jest ta, która zaczyna się najwcześniej – nie pierwsza w planie', () => {
    const list = [
      { key: 'x', of: 'z', copy: 'kz', start: lm('09:30') },
      { key: 'x', of: 'y', copy: 'ky', start: lm('09:15') }
    ]
    expect([...copyHeads(list)]).toEqual([['kz', 'ky']])
    // The first block copied – it is the head (it starts first).
    expect([...copyHeads([...list, { key: 'x', of: 'x', copy: 'kx', start: lm('09:00') }])]).toEqual([
      ['kz', 'kx'],
      ['ky', 'kx']
    ])
  })

  it('Ctrl + przeciągnięcie „Z” i „Y” (bez „X”) na inny dzień: kopie trzymają swoje godziny, „Z” obok „Y” po 15 min', () => {
    const NEXT = '2026-10-29'
    const plan = [flex('x', '09:00', 60), beside(flex('z', '09:30', 30), 'x', 30), beside(flex('y', '09:15', 30), 'x', 15)]
    const groupDay = (s: Scenario) => {
      const ctx = s.contextAt(s.at('07:30'))
      return { ctx, state: computeDay(ctx) }
    }
    const days = new Map([
      [DATE, groupDay(day(plan))],
      [NEXT, groupDay(new Scenario({ date: NEXT, plan: [] }).observe('07:00', null))]
    ])
    const judged = judgeDrag(days, [{ date: DATE, id: 'z' }, { date: DATE, id: 'y' }], { days: 1, minutes: 0 }, DATE, { copy: true })
    const d = draggedDays({ days, raws: new Map() }, judged, DATE, { copy: (b, startMin) => ({ ...b, id: `k-${b.id}`, startMin, alongside: null, besideOf: undefined, besideMin: undefined }) })
    const there = dayFileFrom(d.days.find((x) => x.date === NEXT)!.after!, NEXT).blocks
    const at = (id: string) => there.find((b) => b.id === id)!
    expect([at('k-y').startMin, at('k-y').alongside]).toEqual([lm('09:15'), null])
    expect([at('k-z').startMin, at('k-z').alongside, besideMinOf(at('k-z'))]).toEqual([lm('09:30'), 'k-y', 15])
  })
})

describe('przegląd r1 – blok z odstępem nie trzyma łańcucha poza swoim czasem (T5294)', () => {
  /** „X” 9:00–9:30, „Y” obok od 11:00 (odstęp 120), „C” 9:30 i „D” „po bloku” „C”: łańcuch rozsuwania (D367, `chain`). */
  const plan = () => [flex('x', '09:00', 30), beside(flex('y', '11:00', 30), 'x', 120), flex('c', '09:30', 30), block({ id: 'd', cat: 'inne', after: 'c', min: 30, origin: 'user' })]

  function chainAt(s: Scenario, now: string) {
    const ctx = s.contextAt(s.at(now))
    const st = computeDay(ctx)
    const placed = shownForecaster(ctx, st, true)(st.blocks)
    return (id: string) => {
      const p = placed.find((x) => x.block.id === id)!
      return logicalSpan(st.grid, p.from, p.to)
    }
  }

  it('grupa nie biegnie: „C” zaraz po „X” (9:30), nie za „Y” (11:30)', () => {
    const at = chainAt(day(plan()), '07:30')
    expect(at('y')).toEqual({ startMin: lm('11:00'), endMin: lm('11:30') })
    expect(at('c')).toEqual({ startMin: lm('09:30'), endMin: lm('10:00') })
    expect(at('d')).toEqual({ startMin: lm('10:00'), endMin: lm('10:30') })
  })

  it('pierwszy blok biegnie: to samo', () => {
    const s = day(plan())
    s.start('x', '09:00')
    const at = chainAt(s, '09:10')
    expect(at('y')).toEqual({ startMin: lm('11:00'), endMin: lm('11:30') })
    expect(at('c')).toEqual({ startMin: lm('09:30'), endMin: lm('10:00') })
  })

  it('odstęp w czasie pierwszego bloku (nachodzą na siebie) – grupa trzyma łańcuch do końca najdłuższego, jak dotąd', () => {
    const s = day([flex('x', '09:00', 30), beside(flex('y', '09:20', 30), 'x', 20), flex('c', '09:30', 30)])
    expect(chainAt(s, '07:30')('c')).toEqual({ startMin: lm('09:50'), endMin: lm('10:20') })
  })
})
