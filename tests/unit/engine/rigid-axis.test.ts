/**
 * „Sztywna oś” (D708, D701): nothing moves by itself. The forecast keeps every block of its own hour at that hour (the block before it running
 * over, a fixed block it lies on – beside it); a move of the selected blocks moves only them (the others stay, „Rozsuń” – the push apart of
 * before on a click); a block „po bloku” not moved keeps its place with its hour; a fixed start sends the flexible block in front behind it to
 * its own end; a buffer of decompression is only proposed. Each test fails on the code before 1.42 (the chain, the push, the pause, the buffer
 * laid by itself).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, type AutoEvent } from '@shared/engine/auto'
import { computeDay } from '@shared/engine/day'
import { draggedDays, judgeDrag } from '@shared/engine/groupDrag'
import { judgeGroup, movedDays, shiftedDay, type GroupDay } from '@shared/engine/groupEdit'
import { onlySelected, stayRuleOf } from '@shared/engine/planEdit'
import { blockJson } from '@shared/data/dayEdits'
import { logicalSpan } from '@shared/engine/grid'
import { overrunOf, overlapText, fixedOverlapText, overlapWords, overrunText, overrunAction } from '@shared/engine/rigid'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

const flex = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, origin: 'user' })
const fixed = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, fixed: true, origin: 'user' })

const day = (plan: PlanBlock[], settings?: Record<string, unknown>) => new Scenario({ date: DATE, plan, ...(settings ? { settings } : {}) }).observe('07:00', null)

/** Where the forecast at `now` puts block `id` (logical minutes). */
function shown(s: Scenario, now: string, id: string) {
  const st = s.state(now)
  const p = st.forecast.find((x) => x.block.id === id)!
  return logicalSpan(st.grid, p.from, p.to)
}

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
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

const groupDay = (s: Scenario, now: string): GroupDay => {
  const t = s.at(now)
  const ctx = s.contextAt(t)
  return { ctx, state: computeDay(ctx) }
}

describe('D708 p. 1 – prognoza: każdy blok w zapisanej godzinie', () => {
  it('„Przedłuż” działa jak dotąd (D708 p. 4): to, na co przedłużony blok nachodzi, idzie za nim (i dalej, póki nachodzi); wolne – na swojej godzinie', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 60), flex('c', '11:10', 30), flex('d', '13:00', 30)])
    click(s, '09:00', { a: 'start', block: 'a' })
    s.extend('a', 20, '09:50')
    expect(shown(s, '09:55', 'a')).toEqual({ startMin: lm('09:55'), endMin: lm('10:20') })
    expect(shown(s, '09:55', 'b')).toEqual({ startMin: lm('10:20'), endMin: lm('11:20') })
    expect(shown(s, '09:55', 'c')).toEqual({ startMin: lm('11:20'), endMin: lm('11:50') })
    expect(shown(s, '09:55', 'd')).toEqual({ startMin: lm('13:00'), endMin: lm('13:30') })
    expect(overrunOf(s.state('09:55'))).toBeNull()
    expect(`${overrunText('B')} · ${overrunAction(20)}`).toBe('Nachodzi na „B” · Przesuń resztę o 20 min')
  })

  it('blok zaczęty później niż w planie: następny zostaje na swojej godzinie (nie za nim)', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 30), flex('c', '10:30', 30)])
    click(s, '09:30', { a: 'start', block: 'a' })
    expect(shown(s, '09:40', 'b')).toEqual({ startMin: lm('10:00'), endMin: lm('10:30') })
    expect(shown(s, '09:40', 'c')).toEqual({ startMin: lm('10:30'), endMin: lm('11:00') })
    expect(overrunOf(s.state('09:40'))).toEqual({ block: 'a', onto: 'b', minutes: 30 })
  })

  it('bez nakładania – bez linii', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 60)])
    click(s, '09:00', { a: 'start', block: 'a' })
    expect(overrunOf(s.state('09:30'))).toBeNull()
  })

  it('D701: elastyczny zapisany na stałym stoi obok niego (nie za nim); kolejne nie spychają się za stały', () => {
    const s = day([flex('a', '11:30', 60), fixed('f', '12:00', 60, 'posilek'), flex('c', '13:00', 30)])
    expect(shown(s, '08:00', 'a')).toEqual({ startMin: lm('11:30'), endMin: lm('12:30') })
    expect(shown(s, '08:00', 'f')).toEqual({ startMin: lm('12:00'), endMin: lm('13:00') })
    expect(shown(s, '08:00', 'c')).toEqual({ startMin: lm('13:00'), endMin: lm('13:30') })
  })

  it('bufor przejścia nie przesuwa bloku o własnej godzinie (bloki innych kategorii jeden za drugim)', () => {
    const s = day([flex('a', '09:00', 60, 'inne'), flex('b', '10:00', 60, 'nauka')], { transitionBufferMin: 5 })
    expect(shown(s, '08:00', 'b')).toEqual({ startMin: lm('10:00'), endMin: lm('11:00') })
  })
})

describe('D708 p. 2, 3 – „Przesuń o…” i przeciągnięcie ruszają tylko zaznaczone', () => {
  it('„Przesuń o +30”: zaznaczony jedzie, niezaznaczony stoi – nakładanie i „Rozsuń” (rozsunięcie sprzed 1.42 na kliknięcie)', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 60), flex('c', '12:00', 30)])
    const g = groupDay(s, '08:00')
    const c = shiftedDay(g, null, ['a'], 30, DATE)
    const plan = new Map(c.plan.map((b) => [b.id, b.startMin]))
    expect(plan.get('a')).toBe(lm('09:30'))
    // Before 1.42: b pushed to 10:30 in the same write.
    expect(plan.get('b')).toBe(lm('10:00'))
    expect(c.pushed).toEqual([])
    expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'b')).toBeUndefined()
    expect(c.overlap).toEqual({ blocks: ['b'], fixedAt: null })
    expect(overlapWords(c.overlap)).toBe(overlapText(1))
    expect(overlapText(2)).toBe('Nakłada się na 2 bloki')
    // „Rozsuń”: the push apart of before – b behind a.
    expect(c.spread?.map((p) => [p.id, p.startMin])).toEqual([['b', lm('10:30')]])
  })

  it('dwa zaznaczone przesunięte o tyle samo, sąsiad nieruszony; na stały – „nakłada się na stały (12:00)”', () => {
    const s = day([flex('a', '09:00', 30), flex('b', '10:00', 30), flex('n', '11:00', 30), fixed('f', '12:00', 60)])
    const g = groupDay(s, '08:00')
    const c = shiftedDay(g, null, ['a', 'b'], 120, DATE)
    const at = new Map(c.plan.map((b) => [b.id, b.startMin]))
    expect([at.get('a'), at.get('b'), at.get('n'), at.get('f')]).toEqual([lm('11:00'), lm('12:00'), lm('11:00'), lm('12:00')])
    expect(c.overlap).toEqual({ blocks: ['n'], fixedAt: lm('12:00') })
    expect(overlapWords(c.overlap)).toBe(`Nakłada się na 1 blok · ${fixedOverlapText(lm('12:00'))}`)
    expect(fixedOverlapText(lm('12:00'))).toBe('nakłada się na stały (12:00)')
  })

  it('kotwica przesunięta: blok „po bloku”, którego nie zaznaczono, zostaje na swoim miejscu – kotwica zamienia się w godzinę', () => {
    const s = day([flex('a', '09:00', 60), block({ id: 'p', cat: 'inne', after: 'a', min: 30, origin: 'user' })])
    const g = groupDay(s, '08:00')
    const c = shiftedDay(g, null, ['a'], 60, DATE)
    const p = c.plan.find((b) => b.id === 'p')!
    // Before 1.42: p stayed anchored to a and went with it (11:00).
    expect(p.anchor).toBeNull()
    expect(p.startMin).toBe(lm('10:00'))
    expect(dayFileFrom(c.raw, DATE).blocks.find((b) => b.id === 'p')).toMatchObject({ anchor: null, startMin: lm('10:00') })
  })

  it('pierwszy blok grupy równoległej przesunięty: pozostałe zostają grupą na swojej godzinie (nowy pierwszy)', () => {
    const s = day([flex('a', '09:00', 60), { ...block({ id: 'b', cat: 'inne', at: '09:00', min: 30, origin: 'user' }), alongside: 'a' }, { ...block({ id: 'c', cat: 'inne', at: '09:00', min: 30, origin: 'user' }), alongside: 'a' }])
    const g = groupDay(s, '08:00')
    const c = shiftedDay(g, null, ['a'], 120, DATE)
    const by = new Map(c.plan.map((b) => [b.id, b]))
    expect(by.get('a')).toMatchObject({ startMin: lm('11:00'), alongside: null })
    expect(by.get('b')).toMatchObject({ startMin: lm('09:00'), alongside: null })
    expect(by.get('c')).toMatchObject({ startMin: lm('09:00'), alongside: 'b' })
  })

  it('przeciągnięcie grupy na inny dzień: bloki dnia docelowego stoją (nic nie zapisane w nich), „Rozsuń” je przesunie', () => {
    const next = '2026-10-29'
    const src = day([flex('a', '09:00', 60)])
    const dst = new Scenario({ date: next, plan: [flex('x', '09:30', 60)] }).observe('07:00', null)
    const days = new Map([
      [DATE, groupDay(src, '08:00')],
      [next, groupDay(dst, '08:00')]
    ])
    const judged = judgeDrag(days, [{ date: DATE, id: 'a' }], { days: 1, minutes: 0 }, DATE)
    const d = draggedDays({ days, raws: new Map() }, judged, DATE)
    const target = d.days.find((x) => x.date === next)!
    expect(target.pushed).toEqual([])
    expect(target.plan.find((b) => b.id === 'x')?.startMin).toBe(lm('09:30'))
    expect(target.overlap).toEqual({ blocks: ['x'], fixedAt: null })
    expect(target.spread?.map((p) => [p.id, p.startMin])).toEqual([['x', lm('10:00')]])
  })
})

describe('D701 – elastyczny biegnący, gdy zaczyna się stały', () => {
  it('biegnie dalej w tle obok stałego (bez pauzy) i kończy się sam o swoim planowanym końcu', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'zajecia-zdalne')])
    click(s, '08:00', { a: 'start', block: 'a' })
    const out = leader(s, '09:00')
    // Before 1.42: ['block.pause', 'a'] – the pause of D350.
    expect(out.map((e) => [e.k, e.block, e.autoRule])).toEqual([
      ['block.fg', 'a', 'fixedStart'],
      ['block.start', 'w', 'fixedStart']
    ])
    const t = timerNow(s.state('09:05'))
    expect(t.fg?.info.id).toBe('w')
    expect(t.bg.map((x) => x.info.id)).toEqual(['a'])
    expect(t.paused).toEqual([])
    expect(leader(s, '09:59')).toEqual([])
    const end = leader(s, '10:00')
    expect(end).toEqual(expect.arrayContaining([expect.objectContaining({ k: 'block.end', block: 'a', autoRule: 'fixedBeside', at: s.at('10:00'), done: true })]))
  })

  it('„Cofnij” startu stałego przywraca elastyczny na pierwszy plan (para jak w D350)', () => {
    const s = day([flex('a', '08:00', 120), fixed('w', '09:00', 60, 'zajecia-zdalne')])
    click(s, '08:00', { a: 'start', block: 'a' })
    leader(s, '09:00')
    const st = s.state('09:05')
    const start = st.facts.autos.find((x) => x.k === 'block.start' && x.block === 'w')!
    const r = click(s, '09:06', { a: 'undo', target: start.id })
    expect(r.ok && r.events.length).toBe(2)
    expect(timerNow(s.state('09:07')).fg?.info.id).toBe('a')
  })
})

describe('D708 – „Przenieś na…”, kopia z Ctrl, „Zacznij” stałego (poprawki zgodności)', () => {
  const NEXT = '2026-10-29'
  const fileOf = (date: string, plan: readonly PlanBlock[]) => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })

  it('„Przenieś na…”: tylko wybrane – blok „po bloku” zostaje w swoim dniu z godziną, dzień docelowy bez rozsuwania („Rozsuń” na kliknięcie)', () => {
    const src = [flex('a', '09:00', 60), block({ id: 'p', cat: 'inne', after: 'a', min: 30, origin: 'user' })]
    const dst = [flex('x', '09:30', 60)]
    const from = groupDay(day(src), '08:00')
    const to = groupDay(new Scenario({ date: NEXT, plan: dst }).observe('07:00', null), '08:00')
    const j = judgeGroup(from, ['a'], { k: 'moveTo', date: NEXT }, DATE)
    // Before 1.42: p went along (D424).
    expect(j.take).toEqual(['a'])
    const stay = onlySelected(stayRuleOf(from.state.facts, from.ctx.snapshot.settings), from.ctx.plan, new Set(['a']))
    const m = movedDays({ from, to, fromRaw: fileOf(DATE, src), toRaw: fileOf(NEXT, dst), take: j.take, toDate: NEXT, stay, today: DATE })
    expect(m.moved).toEqual(['a'])
    expect(dayFileFrom(m.source, DATE).blocks.find((b) => b.id === 'p')).toMatchObject({ anchor: null, startMin: lm('10:00') })
    // Before 1.42: x pushed behind a in the same write.
    expect(m.pushed).toEqual([])
    expect(dayFileFrom(m.target, NEXT).blocks.find((b) => b.id === 'x')?.startMin).toBe(lm('09:30'))
    expect(m.overlap).toEqual({ blocks: ['x'], fixedAt: null })
    expect(m.spread?.map((p) => [p.id, p.startMin])).toEqual([['x', lm('10:00')]])
  })

  it('przeciągnięcie na inny dzień: niezaznaczony „po bloku” zostaje w swoim dniu z godziną (D708 p. 3)', () => {
    const src = [flex('a', '09:00', 60), block({ id: 'p', cat: 'inne', after: 'a', min: 30, origin: 'user' })]
    const days = new Map([
      [DATE, groupDay(day(src), '08:00')],
      [NEXT, groupDay(new Scenario({ date: NEXT, plan: [] }).observe('07:00', null), '08:00')]
    ])
    const judged = judgeDrag(days, [{ date: DATE, id: 'a' }], { days: 1, minutes: 0 }, DATE)
    const d = draggedDays({ days, raws: new Map([[DATE, fileOf(DATE, src)]]) }, judged, DATE)
    expect(d.moved).toEqual(['a'])
    const source = d.days.find((x) => x.date === DATE)!
    expect(dayFileFrom(source.after, DATE).blocks.find((b) => b.id === 'p')).toMatchObject({ anchor: null, startMin: lm('10:00') })
  })

  it('kopia grupy z Ctrl stoi na swoich godzinach – nic nie rozsunięte (jak wklejanie D707), ostrzeżenie o nakładaniu', () => {
    const plan = [flex('a', '09:00', 30), flex('b', '11:00', 60)]
    const g = groupDay(day(plan), '08:00')
    const days = new Map([[DATE, g]])
    const judged = judgeDrag(days, [{ date: DATE, id: 'a' }], { days: 0, minutes: 120 }, DATE, { copy: true })
    const d = draggedDays({ days, raws: new Map([[DATE, fileOf(DATE, plan)]]) }, judged, DATE, { copy: (b, startMin) => ({ ...b, id: `k-${b.id}`, startMin }) })
    const one = d.days[0]!
    // Before 1.42: b pushed behind the copy (11:30).
    expect(one.pushed).toEqual([])
    expect(dayFileFrom(one.after, DATE).blocks.find((b) => b.id === 'b')?.startMin).toBe(lm('11:00'))
    expect(dayFileFrom(one.after, DATE).blocks.find((b) => b.id === 'k-a')?.startMin).toBe(lm('11:00'))
    expect(one.overlap).toEqual({ blocks: ['b'], fixedAt: null })
  })

  it('„Zacznij” stałego (kliknięte) przy biegnącym elastycznym: elastyczny w tło do swojego końca (D701), bez pauzy', () => {
    const s = day([flex('a', '08:00', 120), block({ id: 'w', cat: 'zajecia-zdalne', at: '09:00', min: 60, fixed: true, origin: 'user' })])
    click(s, '08:00', { a: 'start', block: 'a' })
    const r = click(s, '08:55', { a: 'start', block: 'w' })
    // Before 1.42: ['block.pause', 'a'].
    expect(r.ok && r.events.map((e) => [e.k, (e as { block?: string }).block])).toEqual([
      ['block.fg', 'a'],
      ['block.start', 'w']
    ])
    const t = timerNow(s.state('09:00'))
    expect([t.fg?.info.id, t.bg.map((x) => x.info.id), t.paused]).toEqual(['w', ['a'], []])
    expect(leader(s, '10:00')).toEqual(expect.arrayContaining([expect.objectContaining({ k: 'block.end', block: 'a', autoRule: 'fixedBeside', at: s.at('10:00') })]))
  })
})
