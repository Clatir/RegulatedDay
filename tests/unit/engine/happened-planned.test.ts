/**
 * D674 (na D670, D655): „Odbył się wg planu” także dla minionego niezaczętego bloku, którego czas częściowo (albo cały) zajął inny zapis – gdy to
 * nakładanie było w planie (inny blok biegł w swoim planowanym czasie, który w planie nachodził na ten blok: blok stały w godzinach elastycznego,
 * blok obok w grupie), a nie gdy wynika z przesunięcia (blok przeciągnięty, zaczęty wcześniej albo później, prośba, „Odcinam się”). Przycisk
 * „Potwierdź minione wg planu” (`pastToConfirm`, rysunek D665) bez zmian. Kolizje: po „Odbył się wg planu” „Odwołaj” i „Zaparkuj” odmawiają,
 * „Cofnij” przywraca blok do niezaczętych; blok zaparkowany albo odwołany nie dostaje tej pozycji.
 */
import { describe, expect, it } from 'vitest'
import { confirmPastDrafts, pastHappened, pastToConfirm } from '@shared/engine/confirmPast'
import { computeDay } from '@shared/engine/day'
import { supposedOf } from '@shared/engine/energy'
import { groupLogDrafts } from '@shared/engine/groupEdit'
import { simEvents } from '@shared/engine/sim'
import { ALREADY_OVER, timerAction } from '@shared/engine/timer'
import { templateDoneUndo } from '@shared/engine/templateApply'
import type { PlanBlock } from '@shared/model/plan'
import { block, Scenario } from './dsl'

const DATE = '2026-11-30'
const own = (id: string, cat: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), ...o })
const fixed = (id: string, at: string, min: number) => own(id, 'analiza', at, min, { fixed: true })
const sc = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)

function dayAt(s: Scenario, now: string) {
  const ctx = s.contextAt(s.at(now))
  return { ctx, state: computeDay(ctx) }
}
const ids = (s: Scenario, now: string) => pastHappened(dayAt(s, now).state).map((x) => x.id)

describe('D674 – nakładanie z planu, nie z przesunięcia', () => {
  it('stały blok w swoich godzinach na części elastycznego (w planie nachodziły): „Odbył się wg planu” jest; przycisk D655 – nie', () => {
    const s = sc([own('b', 'inne', '10:00', 60), fixed('f', '10:30', 60)]).ran('f', '10:30', '11:30')
    const { ctx, state } = dayAt(s, '12:00')
    expect(pastToConfirm(state).map((x) => x.id)).toEqual([])
    expect(pastHappened(state)).toEqual([{ id: 'b', from: expect.any(Number), to: expect.any(Number), bg: false }])
    const d = confirmPastDrafts(ctx, state, ['b'])
    expect(d.taken).toEqual(['b'])
    // Its plan's place, 10:00–11:00 (UTC 09:00–10:00 on this day).
    expect(d.drafts.map((e) => [e.k, e.block, new Date(e.at).toISOString().slice(11, 16)])).toEqual([
      ['block.start', 'b', '09:00'],
      ['block.end', 'b', '10:00']
    ])
  })

  it('cały czas zajęty planowo: blok stały w tych samych godzinach i blok obok w grupie (w tle, ze swoją grupą)', () => {
    expect(ids(sc([own('b', 'inne', '10:00', 60), fixed('f', '10:00', 60)]).ran('f', '10:00', '11:00'), '12:00')).toEqual(['b'])
    const g = sc([own('g', 'inne', '10:00', 60), { ...own('m', 'inne', '10:00', 60), alongside: 'g' }]).ran('g', '10:00', '11:00')
    const { ctx, state } = dayAt(g, '12:00')
    expect(pastHappened(state)).toEqual([expect.objectContaining({ id: 'm', bg: true })])
    expect(confirmPastDrafts(ctx, state, ['m']).drafts[0]).toMatchObject({ k: 'block.start', block: 'm', bg: true, group: 'g', how: 'plan' })
  })

  it('blok grupy zajęty w całości nie bierze przodu grupy: drugi blok obok – z przodu jak w rysunku (D665); zajęty – w tle (T3195)', () => {
    // „r” (the group's first) parked before its hour; „m1” (30 min) and „m2” (60 min) beside it; the fixed „f” ran in its hours over m1 whole.
    const plan = [own('r', 'inne', '10:00', 60), { ...own('m1', 'inne', '10:00', 30), alongside: 'r' }, { ...own('m2', 'inne', '10:00', 60), alongside: 'r' }, fixed('f', '10:00', 30)]
    const s = sc(plan).raw({ k: 'block.park', block: 'r', at: sc(plan).at('07:00'), rule: 'user' }, '07:00').ran('f', '10:00', '10:30')
    const { ctx, state } = dayAt(s, '12:00')
    expect(supposedOf(state).get('m2')?.bg).toBe(false)
    expect(supposedOf(state).has('m1')).toBe(false)
    const offered = new Map(pastHappened(state).map((x) => [x.id, x.bg]))
    expect([offered.get('m1'), offered.get('m2')]).toEqual([true, false])
    expect(confirmPastDrafts(ctx, state, ['m2']).drafts[0]).toMatchObject({ k: 'block.start', block: 'm2', bg: false })
  })

  it('przesunięcie – nie: blok przeciągnięty na jego czas, zaczęty później (poza swoim planem), prośba, „Odcinam się”', () => {
    // „a” 09:00–10:00 ran to 10:20 – onto „b” 10:00–11:00.
    expect(ids(sc([own('a', 'inne', '09:00', 60), own('b', 'inne', '10:00', 60)]).ran('a', '09:00', '10:20'), '12:00')).toEqual([])
    // „a” planned 09:00 begun late at 10:30 – onto „b”.
    expect(ids(sc([own('a', 'inne', '09:00', 60), own('b', 'inne', '10:00', 60)]).ran('a', '10:30', '10:50'), '12:00')).toEqual([])
    // A fixed block planned beside „b” in part, run longer than its plan – the minutes past its plan are a shift.
    expect(ids(sc([own('b', 'inne', '10:00', 60), fixed('f', '09:30', 60)]).ran('f', '09:30', '10:45'), '12:00')).toEqual([])
    expect(ids(sc([own('b', 'inne', '10:00', 60)]).request('q', '10:10', '10:20'), '12:00')).toEqual([])
    expect(ids(sc([own('b', 'inne', '10:00', 60)]).disconnect('10:10', '10:20'), '12:00')).toEqual([])
  })

  it('bez nakładania – jak przycisk D655 (te same bloki, ta sama kolejność)', () => {
    const s = sc([own('a', 'inne', '08:00', 60), own('b', 'inne', '09:00', 60), own('c', 'inne', '13:00', 60)])
    const { state } = dayAt(s, '12:00')
    expect(pastHappened(state)).toEqual(pastToConfirm(state))
    expect(pastHappened(state).map((x) => x.id)).toEqual(['a', 'b'])
  })
})

describe('kolizje „Odbył się wg planu” z innymi działaniami', () => {
  it('po zapisie: „Odwołaj” i „Zaparkuj” odmawiają (także z menu – pominięty „zaczęty” / „skończony”); „Cofnij” przywraca blok do niezaczętych', () => {
    const s = sc([own('a', 'inne', '08:00', 60), own('c', 'inne', '13:00', 60)])
    const t = s.at('12:00')
    const { ctx, state } = dayAt(s, '12:00')
    const drafts = confirmPastDrafts(ctx, state, ['a']).drafts
    const events = simEvents(ctx, drafts, t, { c: 'pca', n: 1000 })
    for (const e of events) s.events.push(e)
    const after = dayAt(s, '12:01')
    expect(after.state.facts.blocks.get('a')).toMatchObject({ finished: true })
    expect(timerAction(after.ctx, after.state, { a: 'cancel', block: 'a' }, s.at('12:01'))).toMatchObject({ ok: false, why: 'ten blok już się zaczął' })
    expect(timerAction(after.ctx, after.state, { a: 'park', block: 'a' }, s.at('12:01'))).toMatchObject({ ok: false, why: ALREADY_OVER })
    // From the menu: „Odwołaj” – „zaczęty”, „Zaparkuj” (it takes a running block, D682) – „skończony”.
    for (const [kind, why] of [['cancel', 'zaczęty'], ['park', 'skończony']] as const) expect(groupLogDrafts(after.ctx, after.state, kind, ['a'], s.at('12:01'))).toMatchObject({ drafts: [], taken: [], skipped: [{ id: 'a', why }] })
    expect(pastHappened(after.state)).toEqual([])
    // „Cofnij”: the two facts undone – the block is not begun again and offered again.
    const u = templateDoneUndo(after.state.facts, after.ctx.events, events.map((e) => e.id), 'pca', s.at('12:02'))
    if (typeof u === 'string') throw new Error(u)
    for (const e of simEvents(after.ctx, u.drafts, s.at('12:02'), { c: 'pca', n: 2000 })) s.events.push(e)
    const back = dayAt(s, '12:03')
    expect(back.state.facts.blocks.get('a')?.startedAt ?? null).toBeNull()
    expect(pastHappened(back.state).map((x) => x.id)).toEqual(['a'])
  })

  it('blok zaparkowany albo odwołany przed swoją godziną – bez „Odbył się wg planu”', () => {
    const s = sc([own('a', 'inne', '08:00', 60), own('b', 'inne', '09:00', 60), own('c', 'inne', '13:00', 60)])
    s.raw({ k: 'block.park', block: 'a', at: s.at('07:00'), rule: 'user' }, '07:00')
    s.raw({ k: 'block.cancel', block: 'b', at: s.at('07:00'), rule: 'user' }, '07:00')
    const { ctx, state } = dayAt(s, '12:00')
    expect(pastHappened(state)).toEqual([])
    expect(confirmPastDrafts(ctx, state, ['a', 'b'])).toMatchObject({ drafts: [], taken: [], skipped: ['a', 'b'] })
  })
})
