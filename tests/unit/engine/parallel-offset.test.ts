/**
 * D963, D965 (T5280–T5286): a block beside another with a start of its own inside it – „X” 9:00–10:00, a new block from 9:15 beside it.
 * Both run at once as a group of parallel blocks (D493: the forecast, the energy, the timer); it keeps its offset from the group's first
 * block and goes with it (moved, late). The day's file holds the offset as a pair `besideOf` + `besideMin` that counts only while it names
 * the block `alongside` names (a version that does not know it, changing `alongside`, leaves a pair that no longer counts).
 */
import { describe, expect, it } from 'vitest'
import { blockInfos, plannedSpan } from '@shared/engine/blocks'
import { computeDay, shownForecaster } from '@shared/engine/day'
import { idxOf, logicalSpan } from '@shared/engine/grid'
import { viewAt } from '@shared/engine/facts'
import { besideNew, groupRootOf, leaveGroup, parallelDrop, placePatch, plannedStart } from '@shared/engine/parallel'
import { copiedDay, moveBetweenDays, stayRuleOf } from '@shared/engine/planEdit'
import { movedDays, patchedDay, shiftPatches } from '@shared/engine/groupEdit'
import { copyHeads, draggedDays, judgeDrag } from '@shared/engine/groupDrag'
import { groupStarts, timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, type AutoEvent } from '@shared/engine/auto'
import { autoText, engineView } from '@shared/engineView'
import { blockJson, dayBlocks, putBlock, takeBlock, type Raw } from '@shared/data/dayEdits'
import { besideMinOf, dayFileFrom, planBlockFrom, templateFrom, type PlanBlock } from '@shared/model/plan'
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

  it('przegląd r2: pierwszy blok spoza pliku (z szablonu – nie usunięty) – zapis „Y” nie przepisuje „Z”; gdy go naprawdę nie ma, „Z” liczy się od zastępcy i tak', () => {
    const pair = (id: string, at: string, min: number): Raw => ({ id, categoryId: 'inne', startMin: lm(at), durationMin: 30, alongside: 'x', besideOf: 'x', besideMin: min, besideStart: lm(at) })
    const file: Raw = { schema: 1, date: DATE, blocks: [pair('y', '09:10', 10), pair('z', '09:30', 30)] }
    const y = dayFileFrom(file, DATE).blocks[0]!
    const z = dayBlocks(putBlock(file, { ...y, startMin: lm('11:10') }))[1] as Raw
    expect(z).toEqual(pair('z', '09:30', 30))
    // „X” gone from the plan: „Y” (+10) stands for it, „Z” (+30) – 20 min after „Y”, by the engine.
    const plan = dayFileFrom({ ...file, blocks: [pair('y', '11:10', 10), z] }, DATE).blocks
    expect(plannedStart(plan[1]!, new Map(plan.map((b) => [b.id, b])))).toBe(lm('11:30'))
  })

  it('przegląd r2: 1.54 przesunęła pierwszy blok dokładnie o odstęp (start „Y” = znacznik) – „Y” ma start pierwszego: para się nie liczy', () => {
    const first: Raw = { id: 'x', categoryId: 'inne', startMin: lm('09:15'), durationMin: 60 }
    const file = dayFileFrom({ schema: 1, date: DATE, blocks: [first, raw] }, DATE)
    expect(besideMinOf(file.blocks[1]!)).toBe(0)
    // Its first block elsewhere – the pair counts.
    expect(besideMinOf(dayFileFrom({ schema: 1, date: DATE, blocks: [{ ...first, startMin: lm('09:00') }, raw] }, DATE).blocks[1]!)).toBe(15)
  })

  it('przegląd r2: szablon – przesunięcie całej grupy pisze tylko pierwszy blok (bez lustra startów): pierwszy o odstęp później, para „Y” zostaje', () => {
    // The version's file: „X” moved 9:00 → 9:15 with its group (`shiftPatches` – the first block only), „Y” as it was written (9:15, the pair).
    const t = templateFrom({ id: 't', name: 'T', dayType: 'zwykly', versions: { '2026-01-01': { blocks: [{ id: 'x', categoryId: 'inne', startMin: lm('09:15'), durationMin: 60 }, raw] } } })!
    const y = t.versions[0]!.blocks.find((b) => b.id === 'y')!
    expect(besideMinOf(y)).toBe(15)
    expect(plannedStart(y, new Map(t.versions[0]!.blocks.map((b) => [b.id, b])))).toBe(lm('09:30'))
  })

  it('przegląd r2: 1.55 pisze blokowi obok z pierwszym w pliku start pierwszego + odstęp (nigdy start pierwszego) – para zostaje', () => {
    const first: Raw = { id: 'x', categoryId: 'inne', startMin: lm('09:00'), durationMin: 60 }
    const y = planBlockFrom({ ...raw, startMin: lm('09:00'), besideStart: lm('09:00') })!
    // The draft drawn where the axis has the group (it began 8:45): 9:00 – the file gets 9:15.
    const out = dayBlocks(putBlock({ schema: 1, date: DATE, blocks: [first] }, { ...y, besideOf: 'x', besideMin: 15 }))[1] as Raw
    expect([out.startMin, out.besideStart]).toEqual([lm('09:15'), lm('09:15')])
    expect(besideMinOf(dayFileFrom({ schema: 1, date: DATE, blocks: [first, out] }, DATE).blocks[1]!)).toBe(15)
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

describe('przegląd r2 – blok z odstępem dołącza o swojej godzinie (D970, T5285, T5299)', () => {
  function click(s: Scenario, time: string, act: TimerAction) {
    const t = s.at(time)
    const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }
  /** The leader's pass at `time` (written into the log). */
  function leader(s: Scenario, time: string): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  const running = (s: Scenario, time: string) => {
    const t = timerNow(s.state(time))
    return [t.fg?.info.id, ...t.bg.map((b) => b.info.id)].filter(Boolean).sort()
  }

  it('grupa biegnie: o 9:15 (start „X” 9:00 + 15) „Y” zaczyna się sam w tle grupy; „Cofnij” – nie wraca', () => {
    const s = day(xy())
    click(s, '09:00', { a: 'start', block: 'x' })
    expect(leader(s, '09:14').filter((e) => e.block === 'y')).toEqual([])
    const out = leader(s, '09:15').filter((e) => e.block === 'y')
    expect(out).toMatchObject([{ k: 'block.start', bg: true, how: 'auto', group: 'x', autoRule: 'besideStart', at: s.at('09:15') }])
    expect(running(s, '09:16')).toEqual(['x', 'y'])
    expect(autoText(s.state('09:16').facts.autos.find((a) => a.block === 'y')!, 'Y', '09:15')).toBe('Y zaczęty o 09:15 (w grupie, o swojej godzinie)')
    const undo = click(s, '09:17', { a: 'undo', target: out[0]!.id })
    expect(undo.ok).toBe(true)
    expect(leader(s, '09:18').filter((e) => e.block === 'y')).toEqual([])
    expect(running(s, '09:18')).toEqual(['x'])
  })

  it('grupa zaczęta później (9:20) – „Y” o 9:35; grupa nie biegnie – nic', () => {
    const s = day(xy())
    expect(leader(s, '09:16').filter((e) => e.block === 'y')).toEqual([])
    click(s, '09:20', { a: 'start', block: 'x' })
    expect(leader(s, '09:34').filter((e) => e.block === 'y')).toEqual([])
    expect(leader(s, '09:35').filter((e) => e.block === 'y')).toMatchObject([{ k: 'block.start', at: s.at('09:35') }])
  })

  it('pierwszy blok odwołany, grupę zaczął inny blok (9:00) – „Z” (+30) liczy od niego: dołącza o 9:30 (prowadzący i „Zacznij” innego bloku grupy)', () => {
    const plan = [flex('x', '09:00', 60), beside(flex('w', '09:00', 60), 'x'), beside(flex('v', '09:00', 60), 'x'), beside(flex('z', '09:30', 30), 'x', 30)]
    const s = day(plan)
    s.raw({ k: 'block.cancel', block: 'x', at: s.at('08:00'), rule: 'user' }, '08:00')
    click(s, '09:00', { a: 'start', block: 'w' })
    expect(running(s, '09:01')).toEqual(['v', 'w'])
    expect(leader(s, '09:30').filter((e) => e.block === 'z')).toMatchObject([{ k: 'block.start', at: s.at('09:30') }])
    // The same base for a click of a block of the group running behind (`groupStarts`).
    const t = s.at('09:31')
    const fresh = day(plan)
    fresh.raw({ k: 'block.cancel', block: 'x', at: fresh.at('08:00'), rule: 'user' }, '08:00')
    click(fresh, '09:00', { a: 'start', block: 'w' })
    const starts = groupStarts(fresh.contextAt(t), fresh.stateAt(t), 'v', t, 'click', true).filter((e) => e.k === 'block.start').map((e) => e.block)
    expect(starts).toContain('z')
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

  it('przegląd r2: okno „Y” po luce się liczy – „C” (120 min), który by na nie wszedł, przeskakuje je jak blok stały (grupa nie biegnie i biegnie)', () => {
    const long = () => [flex('x', '09:00', 30), beside(flex('y', '11:00', 30), 'x', 120), flex('c', '09:30', 120)]
    expect(chainAt(day(long()), '07:30')('c')).toEqual({ startMin: lm('11:30'), endMin: lm('13:30') })
    const s = day(long())
    s.start('x', '09:00')
    expect(chainAt(s, '09:10')('c')).toEqual({ startMin: lm('11:30'), endMin: lm('13:30') })
  })
})

describe('przegląd r3 – plik dnia: lustro i pierwszy blok, którego nie ma (T5300, T5304)', () => {
  const pair = (id: string, at: string, min: number): Raw => ({ id, categoryId: 'inne', startMin: lm(at), durationMin: 30, alongside: 'x', besideOf: 'x', besideMin: min, besideStart: lm(at) })
  const first: Raw = { id: 'x', categoryId: 'inne', startMin: lm('09:00'), durationMin: 60 }

  it('T5300: pierwszy blok przesunięty później dokładnie o odstęp bloku obok (9:00 → 9:15) – „Y” jedzie z nim: 9:30, para zostaje', () => {
    const file: Raw = { schema: 1, date: DATE, blocks: [first, pair('y', '09:15', 15)] }
    const x = dayFileFrom(file, DATE).blocks[0]!
    const r = putBlock(file, { ...x, startMin: lm('09:15') })
    const y = dayBlocks(r)[1] as Raw
    expect([y.startMin, y.besideStart]).toEqual([lm('09:30'), lm('09:30')])
    expect(besideMinOf(dayFileFrom(r, DATE).blocks[1]!)).toBe(15)
  })

  it('T5304: pierwszy blok odwołany albo przeniesiony (w pliku) – „Przesuń o” całej grupy na 11:10: zastępca „Y” stoi o 11:10, „Z” 20 min po nim', () => {
    for (const gone of [{ cancelled: { x: true } }, { movedTo: { x: '2026-10-29' } }]) {
      const file: Raw = { schema: 1, date: DATE, blocks: [first, pair('y', '09:10', 10), pair('z', '09:30', 30)], ...gone }
      // As `dayPlan` has the day: the block cancelled or moved away is no block of it.
      const planOf = (r: Raw) => dayFileFrom(r, DATE).blocks.filter((b) => b.id !== 'x')
      const plan = planOf(file)
      const patches = shiftPatches(plan, ['y', 'z'], 120)
      expect(patches).toEqual([{ id: 'y', patch: { startMin: lm('11:10') } }])
      const after = planOf(patchedDay(file, DATE, plan, patches))
      const map = new Map(after.map((b) => [b.id, b]))
      expect([plannedStart(map.get('y')!, map), plannedStart(map.get('z')!, map)]).toEqual([lm('11:10'), lm('11:30')])
    }
  })

  it('T5304: zastępca na starcie odwołanego pierwszego bloku z pliku – para się liczy (to nie lustro 1.54)', () => {
    const file: Raw = { schema: 1, date: DATE, blocks: [first, pair('y', '09:00', 10), pair('z', '09:20', 30)], cancelled: { x: true } }
    const plan = dayFileFrom(file, DATE).blocks.filter((b) => b.id !== 'x')
    const map = new Map(plan.map((b) => [b.id, b]))
    expect(besideMinOf(map.get('y')!)).toBe(10)
    expect(plannedStart(map.get('z')!, map)).toBe(lm('09:20'))
  })
})

describe('przegląd r3 – blok obok o swojej godzinie: przebieg prowadzącego (T5301–T5303, T5305)', () => {
  function click(s: Scenario, time: string, act: TimerAction, plan?: PlanBlock[]) {
    const t = s.at(time)
    const extra = plan ? { plan } : {}
    const r = timerAction(s.contextAt(t, extra), s.stateAt(t, extra), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }
  function leader(s: Scenario, time: string): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  const starts = (out: AutoEvent[], id: string) => out.filter((e) => e.k === 'block.start' && e.block === id)

  it('T5301 a: stały „X” 9:00–9:20, „Y” +30 – przebieg o 9:30 kończy „X” (o 9:20) i nie zaczyna „Y” po końcu grupy; następny też nie', () => {
    const s = day([block({ id: 'x', cat: 'inne', at: '09:00', min: 20, fixed: true, origin: 'user' }), beside(flex('y', '09:30', 30), 'x', 30)])
    click(s, '09:00', { a: 'start', block: 'x' })
    const out = leader(s, '09:30')
    expect(out.filter((e) => e.block === 'x' && e.k === 'block.end').map((e) => e.at)).toEqual([s.at('09:20')])
    expect(starts(out, 'y')).toEqual([])
    expect(starts(leader(s, '09:31'), 'y')).toEqual([])
  })

  it('T5301 b: stały „Y” (+15), „X” kliknięty 9:10, pierwszy przebieg o 9:30 – jeden start „Y” (`fixedStart`), nie dwa', () => {
    const s = day([flex('x', '09:00', 60), beside(block({ id: 'y', cat: 'inne', at: '09:15', min: 30, fixed: true, origin: 'user' }), 'x', 15)])
    click(s, '09:10', { a: 'start', block: 'x' })
    const out = starts(leader(s, '09:30'), 'y')
    expect(out.map((e) => e.autoRule)).toEqual(['fixedStart'])
    expect(starts(leader(s, '09:31'), 'y')).toEqual([])
  })

  it('T5302: „Cofnij” startu „Y” – po pauzie i wznowieniu grupy (nowy bieg) „Y” nie zaczyna się znów sam', () => {
    const s = day(xy())
    click(s, '09:00', { a: 'start', block: 'x' })
    const out = starts(leader(s, '09:15'), 'y')
    expect(out).toHaveLength(1)
    expect(click(s, '09:17', { a: 'undo', target: out[0]!.id }).ok).toBe(true)
    s.pause('x', '09:30').resume('x', '09:40')
    expect(starts(leader(s, '09:41'), 'y')).toEqual([])
    expect(timerNow(s.state('09:42')).bg.map((b) => b.info.id)).toEqual([])
  })

  it('T5302 (odbiór 1.55.0-OS.4): „Cofnij” startu „Y”, „Pauza” i „Wznów” „X” kliknięciem – wznowienie nie zaczyna „Y” z grupą; własne „Zacznij” „Y” – tak', () => {
    const s = day(xy())
    click(s, '09:00', { a: 'start', block: 'x' })
    const out = starts(leader(s, '09:15'), 'y')
    expect(out).toHaveLength(1)
    expect(click(s, '09:17', { a: 'undo', target: out[0]!.id }).ok).toBe(true)
    expect(click(s, '09:30', { a: 'pause' }).ok).toBe(true)
    const resumed = click(s, '09:40', { a: 'start', block: 'x' })
    expect(resumed.ok && resumed.events.filter((e) => e.block === 'y')).toEqual([])
    expect(starts(leader(s, '09:41'), 'y')).toEqual([])
    expect(timerNow(s.state('09:42')).bg.map((b) => b.info.id)).toEqual([])
    // Its own click begins it – as before.
    const own = click(s, '09:45', { a: 'start', block: 'y' })
    expect(own.ok && own.events.filter((e) => e.k === 'block.start').map((e) => e.block)).toEqual(['y'])
  })

  it('T5303: „X” biegnie sam od 9:00 (bez grupy przy starcie); „Y” dodany obok od 9:30 – o 9:30 zaczyna się sam w grupie „X”', () => {
    const x = flex('x', '09:00', 60)
    const s = day([x, beside(flex('y', '09:30', 30), 'x', 30)])
    click(s, '09:00', { a: 'start', block: 'x' }, [x])
    expect(s.state('09:01').facts.blocks.get('x')?.group).toBeNull()
    expect(nextDeadline(s.state('09:10'), s.at('09:10'), s.events)).toBe(s.at('09:30'))
    expect(starts(leader(s, '09:29'), 'y')).toEqual([])
    expect(starts(leader(s, '09:30'), 'y')).toMatchObject([{ bg: true, how: 'auto', group: 'x', autoRule: 'besideStart', at: s.at('09:30') }])
  })

  it('T5305: pierwszy stały poza oknem, „Start” na „Z” (+30) o 9:00 z „W” (+0) przed nim w planie – baza 8:30 jak przy kliknięciu: „U” (+45) o 9:15', () => {
    const plan = [block({ id: 'x', cat: 'inne', at: '11:00', min: 60, fixed: true, origin: 'user' }), beside(flex('w', '11:00', 60), 'x'), beside(flex('z', '11:30', 60), 'x', 30), beside(flex('u', '11:45', 30), 'x', 45)]
    const s = day(plan)
    const r = click(s, '09:00', { a: 'start', block: 'z' })
    expect(r.ok && r.events.filter((e) => e.k === 'block.start').map((e) => e.block)).toEqual(['z', 'w'])
    expect(starts(leader(s, '09:14'), 'u')).toEqual([])
    expect(starts(leader(s, '09:15'), 'u')).toMatchObject([{ at: s.at('09:15'), autoRule: 'besideStart' }])
  })
})

describe('przegląd r3 – testy reguły `besideStart` z r2 (D970, T5299)', () => {
  const planned = (s: Scenario, id: string) => {
    const p = s.opts.plan.find((b) => b.id === id)!
    return { categoryId: p.categoryId, variantId: p.variantId, durationMin: p.durationMin, fixed: p.fixed, costs: p.costs, bgCostPct: p.bgCostPct }
  }

  it('granica: praca zaczęta przez `besideStart` przy posiłku nie zatwierdza granicy (jak start grupy, T1260); ta sama zaczęta kliknięciem – zatwierdza', () => {
    const plan = [flex('p', '13:00', 30, 'posilek'), beside(flex('w', '13:10', 30), 'p', 10)]
    const run = (how: 'auto' | 'click') => {
      const s = day(plan)
      s.start('p', '13:00')
      const t = s.at('13:10')
      s.write([{ k: 'block.start', block: 'w', at: t, bg: true, planned: planned(s, 'w'), confirmUntil: null, how, ...(how === 'auto' ? { group: 'p', autoRule: 'besideStart', id: 'auto-beside-w' } : {}) }], t)
      return s.state('13:15').boundary.approvedAt
    }
    expect(run('auto')).toBeNull()
    expect(run('click')).not.toBeNull()
  })

  it('`nextDeadline`: grupa biegnie od 9:00 – następny termin to godzina „Y” (9:15)', () => {
    const s = day(xy())
    const t = s.at('09:00')
    const r = timerAction(s.contextAt(t), s.stateAt(t), { a: 'start', block: 'x' }, t)
    if (r.ok) s.write(r.events, t)
    expect(nextDeadline(s.state('09:05'), s.at('09:05'), s.events)).toBe(s.at('09:15'))
  })
})

describe('przegląd r3 – pierwszy blok zaczęty sam to głowa grupy jak zaczęty z nią (D970, T5308)', () => {
  /** „X” 9:00–10:00, „Y” obok od 9:30 (+30, 60 min), „Z” spoza grupy (12:00). */
  const plan = () => [flex('x', '09:00', 60), beside(flex('y', '09:30', 60), 'x', 30), flex('z', '12:00', 30)]
  function click(s: Scenario, time: string, act: TimerAction, only?: PlanBlock[]) {
    const t = s.at(time)
    const extra = only ? { plan: only } : {}
    const r = timerAction(s.contextAt(t, extra), s.stateAt(t, extra), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }
  function leader(s: Scenario, time: string): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  /** The group begun with „X” (its click knows „Y”), and „X” begun alone (the plan without „Y” then): „Y” begins by itself at 9:30 in both. */
  const both = () =>
    [false, true].map((alone) => {
      const s = day(plan())
      click(s, '09:00', { a: 'start', block: 'x' }, alone ? [plan()[0]!] : undefined)
      expect(leader(s, '09:30').filter((e) => e.block === 'y').map((e) => e.autoRule)).toEqual(['besideStart'])
      return s
    })
  const shape = (events: ReadonlyArray<Record<string, unknown>>) => events.map((e) => [e.k, e.block, e.at, e.bg ?? null, e.done ?? null, e.autoRule ?? null])
  const running = (s: Scenario, time: string) => {
    const t = timerNow(s.state(time))
    return { fg: t.fg?.info.id ?? null, bg: t.bg.map((b) => b.info.id).sort() }
  }
  const bar = (s: Scenario, time: string) => {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }
    const v = engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Blok', care, modePrefs: { sessionMode: true, classMode: true }, pending: null })
    return v.background.map((b) => [b.id, b.group ?? false])
  }

  it('pasek o 9:35: „Y” w tle grupy z przodu („+1 w tle”), „Na pierwszy plan” go przyjmuje – jak w grupie zaczętej razem', () => {
    const [together, alone] = both()
    expect(bar(alone!, '09:35')).toEqual(bar(together!, '09:35'))
    expect(bar(alone!, '09:35')).toEqual([['y', true]])
    const a = click(together!, '09:36', { a: 'front', block: 'y' })
    const b = click(alone!, '09:36', { a: 'front', block: 'y' })
    expect([a.ok, b.ok]).toEqual([true, true])
    expect(b.ok && shape(b.events)).toEqual(a.ok && shape(a.events))
  })

  it('a: „Pauza” o 9:40 i wznowienie o 9:50 – „X” i „Y” jak w grupie zaczętej razem (przód pauzuje, „Y” przejmuje przód – `groupFront`)', () => {
    const [together, alone] = both()
    for (const [time, act] of [['09:40', { a: 'pause' }], ['09:50', { a: 'start', block: 'x' }]] as const) {
      const a = click(together!, time, act)
      const b = click(alone!, time, act)
      expect(b.ok && shape(b.events)).toEqual(a.ok && shape(a.events))
      expect(shape(leader(alone!, time))).toEqual(shape(leader(together!, time)))
      expect(running(alone!, time)).toEqual(running(together!, time))
    }
    expect(running(alone!, '09:51')).toEqual({ fg: 'x', bg: ['y'] })
  })

  it('b: „Start” bloku spoza grupy o 9:45 – „X” i „Y” jak w grupie zaczętej razem (D493, D499)', () => {
    const [together, alone] = both()
    const a = click(together!, '09:45', { a: 'start', block: 'z' })
    const b = click(alone!, '09:45', { a: 'start', block: 'z' })
    expect(b.ok && shape(b.events)).toEqual(a.ok && shape(a.events))
    expect(b.ok && b.events.filter((e) => e.k === 'block.pause').map((e) => e.block).sort()).toEqual(['x', 'y'])
    expect(running(alone!, '09:46')).toEqual(running(together!, '09:46'))
  })

  it('c: „X” kończy się o 9:50 („Skończyłem: X”, „Dalej”) – „Y” jak blok grupy po końcu przodu: „Dalej” nic nie zaczyna, „Y” przejmuje przód', () => {
    for (const act of [{ a: 'next' }, { a: 'finish', block: 'x' }] as const) {
      const [together, alone] = both()
      const a = click(together!, '09:50', act)
      const b = click(alone!, '09:50', act)
      expect(b.ok && shape(b.events)).toEqual(a.ok && shape(a.events))
      expect(b.ok && b.events.filter((e) => e.k === 'block.start')).toEqual([])
      for (const time of ['09:51', '09:52', '10:30', '10:31']) {
        expect(shape(leader(alone!, time))).toEqual(shape(leader(together!, time)))
        expect(running(alone!, time)).toEqual(running(together!, time))
      }
      expect(alone!.state('09:51').facts.blocks.get('x')?.group).toBe('x')
    }
  })
})

describe('przegląd r4 – blok obok o swojej godzinie: koniec grupy, „Odcinam się”, prośba (T5309, T5310)', () => {
  function click(s: Scenario, time: string, act: TimerAction) {
    const t = s.at(time)
    const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }
  function leader(s: Scenario, time: string, gate = time): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: s.at(gate) })
    s.write(out, t)
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  const starts = (out: AutoEvent[], id: string) => out.filter((e) => e.k === 'block.start' && e.block === id)
  const fixedX = (min: number) => block({ id: 'x', cat: 'inne', at: '09:00', min, fixed: true, origin: 'user' })

  it('T5309: stały „X” 9:00–9:20 z przodu, „Y” +25 – o 9:25 „X” czeka na koniec o 9:20 (zapis o 9:30): „Y” się nie zaczyna, po końcu też nie', () => {
    const s = day([fixedX(20), beside(flex('y', '09:25', 30), 'x', 25)])
    click(s, '09:00', { a: 'start', block: 'x' })
    expect(starts(leader(s, '09:25'), 'y')).toEqual([])
    const out = leader(s, '09:30')
    expect(out.filter((e) => e.block === 'x' && e.k === 'block.end').map((e) => e.at)).toEqual([s.at('09:20')])
    expect(starts(out, 'y')).toEqual([])
    expect(starts(leader(s, '09:31'), 'y')).toEqual([])
  })

  it('T5309: ten sam stały „X” przedłużony o 9:22 do 9:35 – „Y” zaczyna się o 9:25', () => {
    const s = day([fixedX(20), beside(flex('y', '09:25', 30), 'x', 25)])
    click(s, '09:00', { a: 'start', block: 'x' })
    expect(click(s, '09:22', { a: 'extend', block: 'x', minutes: 15, confirm: true }).ok).toBe(true)
    expect(starts(leader(s, '09:25'), 'y')).toMatchObject([{ at: s.at('09:25'), autoRule: 'besideStart' }])
  })

  it('T5309: zamknięcie aplikacji o 9:20 przy biegnącym „X”, koniec jeszcze przed bramką – „Y” (+30) się nie zaczyna; potem „X” kończy się o 9:20, „Y” dalej nie', () => {
    const s = new Scenario({ date: DATE, plan: [flex('x', '09:00', 60), beside(flex('y', '09:30', 30), 'x', 30)] }).observe('07:00', '09:20')
    click(s, '09:00', { a: 'start', block: 'x' })
    s.observe('09:35', null)
    expect(starts(leader(s, '09:36', '09:34'), 'y')).toEqual([])
    const out = leader(s, '09:37')
    expect(out.filter((e) => e.block === 'x' && e.k === 'block.end').map((e) => [e.autoRule, e.at])).toEqual([['shutdown', s.at('09:20')]])
    expect(starts(out, 'y')).toEqual([])
    expect(starts(leader(s, '09:38'), 'y')).toEqual([])
  })

  it('T5310: „Odcinam się” o 9:10 (stały „X” biegnie dalej) – „Y” (+30) nie zaczyna się o 9:30; po „Wracam” o 9:40 – od tej chwili', () => {
    const s = day([fixedX(60), beside(flex('y', '09:30', 30), 'x', 30)])
    click(s, '09:00', { a: 'start', block: 'x' })
    expect(click(s, '09:10', { a: 'cutOff' }).ok).toBe(true)
    expect(starts(leader(s, '09:30'), 'y')).toEqual([])
    expect(nextDeadline(s.state('09:31'), s.at('09:31'), s.events)).not.toBe(s.at('09:30'))
    click(s, '09:40', { a: 'back' })
    expect(starts(leader(s, '09:40'), 'y')).toMatchObject([{ at: s.at('09:40'), autoRule: 'besideStart' }])
  })

  it('T5310: prośba od 9:20 – „Y” (+30) czeka; prośba skończona o 9:45 – od tej chwili', () => {
    const s = day([fixedX(60), beside(flex('y', '09:30', 30), 'x', 30)])
    click(s, '09:00', { a: 'start', block: 'x' })
    s.request('r', '09:20', null)
    expect(starts(leader(s, '09:30'), 'y')).toEqual([])
    s.raw({ k: 'request.end', request: 'r', at: s.at('09:45') }, '09:45')
    expect(starts(leader(s, '09:45'), 'y')).toMatchObject([{ at: s.at('09:45'), autoRule: 'besideStart' }])
  })
})

describe('przegląd r4 – głowa zaczęta sama: każdy start w jej grupie i „Zacznij” bloku grupy (T5311, T5312)', () => {
  /** „X” 9:00–10:00, „Y” obok od 9:30 (+30, 60 min), „Z” spoza grupy (12:00). */
  const plan = () => [flex('x', '09:00', 60), beside(flex('y', '09:30', 60), 'x', 30), flex('z', '12:00', 30)]
  function click(s: Scenario, time: string, act: TimerAction, only?: PlanBlock[]) {
    const t = s.at(time)
    const extra = only ? { plan: only } : {}
    const r = timerAction(s.contextAt(t, extra), s.stateAt(t, extra), act, t)
    if (r.ok) s.write(r.events, t)
    return r
  }
  function leader(s: Scenario, time: string): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    return out.filter((e) => e.autoRule !== 'boundary')
  }
  /** The group begun with „X” (its click knows „Y”), and „X” begun alone (the plan without „Y” then). */
  const both = () =>
    [false, true].map((alone) => {
      const s = day(plan())
      click(s, '09:00', { a: 'start', block: 'x' }, alone ? [plan()[0]!] : undefined)
      return s
    })
  const shape = (events: ReadonlyArray<Record<string, unknown>>) => events.map((e) => [e.k, e.block, e.at, e.bg ?? null, e.done ?? null, e.group ?? null, e.autoRule ?? null])
  const running = (s: Scenario, time: string) => {
    const t = timerNow(s.state(time))
    return { fg: t.fg?.info.id ?? null, bg: t.bg.map((b) => b.info.id).sort() }
  }
  const same = (pair: Scenario[], time: string, act: TimerAction) => {
    const a = click(pair[0]!, time, act)
    const b = click(pair[1]!, time, act)
    expect(b.ok && shape(b.events)).toEqual(a.ok && shape(a.events))
    return b
  }

  it('T5312 a: „Start” na „Y” o 9:10 (przed jego godziną) przy biegnącym „X” – jak w grupie zaczętej razem: „X” w tło, „Y” z przodu, bez zamiany (D478)', () => {
    const pair = both()
    const r = same(pair, '09:10', { a: 'start', block: 'y' })
    expect(r.ok && r.events.map((e) => [e.k, e.block])).toEqual([
      ['block.fg', 'x'],
      ['block.start', 'y']
    ])
    expect(running(pair[1]!, '09:11')).toEqual(running(pair[0]!, '09:11'))
    expect(pair[1]!.state('09:11').facts.blocks.get('x')?.group).toBe('x')
  })

  it('T5311 b: „X” zapauzowany o 9:20, wznowiony kliknięciem o 9:40 (zaczyna „Y”), „Start” „Z” o 9:45 – pauzuje „X” i „Y”, jak w grupie zaczętej razem', () => {
    const pair = both()
    same(pair, '09:20', { a: 'pause' })
    expect(pair.map((s) => leader(s, '09:30').filter((e) => e.block === 'y'))).toEqual([[], []])
    const r = same(pair, '09:40', { a: 'start', block: 'x' })
    expect(r.ok && r.events.filter((e) => e.k === 'block.start').map((e) => [e.block, e.group])).toEqual([['y', 'x']])
    const z = same(pair, '09:45', { a: 'start', block: 'z' })
    expect(z.ok && z.events.filter((e) => e.k === 'block.pause').map((e) => e.block).sort()).toEqual(['x', 'y'])
    expect(running(pair[1]!, '09:46')).toEqual(running(pair[0]!, '09:46'))
  })

  it('T5312 c: stały „W” grupy o swojej godzinie (9:30) przy głowie „X” zaczętej samej z przodu – dołącza z tyłu, „X” zostaje z przodu (T1209), nie idzie w tło (D701)', () => {
    const x = flex('x', '09:00', 60)
    const s = day([x, beside(block({ id: 'w', cat: 'inne', at: '09:30', min: 20, fixed: true, origin: 'user' }), 'x', 30)])
    click(s, '09:00', { a: 'start', block: 'x' }, [x])
    expect(shape(leader(s, '09:30').filter((e) => e.block === 'x' || e.block === 'w'))).toEqual([['block.start', 'w', s.at('09:30'), true, null, 'x', 'fixedStart']])
    expect(running(s, '09:31')).toEqual({ fg: 'x', bg: ['w'] })
    expect(s.state('09:31').facts.blocks.get('x')?.group).toBe('x')
  })
})

describe('przegląd r4 – grupa głowy od chwili awansu, nie wstecz (T5313)', () => {
  function leader(s: Scenario, time: string): AutoEvent[] {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
    s.write(out, t)
    return out
  }

  it('widok minuty przed startem „Y” (9:20) – „X” bez grupy; po nim (9:31) – głowa grupy', () => {
    const x = flex('x', '09:00', 60)
    const s = day([x, beside(flex('y', '09:30', 30), 'x', 30)])
    const t = s.at('09:00')
    const r = timerAction(s.contextAt(t, { plan: [x] }), s.stateAt(t, { plan: [x] }), { a: 'start', block: 'x' }, t)
    if (r.ok) s.write(r.events, t)
    leader(s, '09:30')
    const st = s.state('09:35')
    expect(st.facts.blocks.get('x')?.group).toBe('x')
    expect(viewAt(st.facts, idxOf(st.grid, s.at('09:20'))).blocks.get('x')?.group).toBeNull()
    expect(viewAt(st.facts, idxOf(st.grid, s.at('09:31'))).blocks.get('x')?.group).toBe('x')
  })
})
