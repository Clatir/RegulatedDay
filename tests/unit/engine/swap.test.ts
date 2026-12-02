/**
 * Zamiana miejscami (D720): reguła miejsc „para trzyma brzegi” – blok na miejscu wcześniejszym (P) zaczyna się o starcie P, blok na miejscu
 * późniejszym (Q) kończy się o końcu Q, długości bez zmian; ruszają się tylko te dwa (D708): zakotwiczony „po bloku” zostaje ze swoją godziną,
 * grupa równoległa zostaje grupą.
 */
import { describe, expect, it } from 'vitest'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { putBlock, type Raw } from '@shared/data/dayEdits'
import { computeDay } from '@shared/engine/day'
import { sameGroup, swapHintText, swappedDays, swapPatches, swapPlaces, type SwapSide } from '@shared/engine/swap'
import { block, lm, Scenario } from './dsl'

const side = (date: string, from: string, to: string, durationMin = lm(to) - lm(from)): SwapSide => ({ date, startMin: lm(from), endMin: lm(to), durationMin })
const at = (date: string, hhmm: string) => ({ date, startMin: lm(hhmm) })
const MON = '2099-01-05'
const WED = '2099-01-07'

describe('D720 – reguła miejsc (swapPlaces)', () => {
  it('sąsiednie: A 9:00–10:00, B 10:00–10:30 → B 9:00–9:30, A 9:30–10:30 (przykład z decyzji)', () => {
    expect(swapPlaces(side(MON, '09:00', '10:00'), side(MON, '10:00', '10:30'))).toEqual({ a: at(MON, '09:30'), b: at(MON, '09:00') })
  })

  it('kolejność argumentów bez znaczenia – przeciągany późniejszy na wcześniejszy daje te same miejsca', () => {
    expect(swapPlaces(side(MON, '10:00', '10:30'), side(MON, '09:00', '10:00'))).toEqual({ a: at(MON, '09:00'), b: at(MON, '09:30') })
  })

  it('z luką: A 9:00–10:00, B 12:00–12:30 → B 9:00, A 11:30 (brzegi pary trzymają: 9:00 i 12:30)', () => {
    expect(swapPlaces(side(MON, '09:00', '10:00'), side(MON, '12:00', '12:30'))).toEqual({ a: at(MON, '11:30'), b: at(MON, '09:00') })
  })

  it('z blokiem pomiędzy: A 9:00–10:00, (C 10:00–11:00), B 11:00–11:30 → B 9:00–9:30, A 10:30–11:30 – C stoi, nakładanie widać', () => {
    expect(swapPlaces(side(MON, '09:00', '10:00'), side(MON, '11:00', '11:30'))).toEqual({ a: at(MON, '10:30'), b: at(MON, '09:00') })
  })

  it('równe długości – zwykła zamiana godzin', () => {
    expect(swapPlaces(side(MON, '09:00', '10:00'), side(MON, '13:00', '14:00'))).toEqual({ a: at(MON, '13:00'), b: at(MON, '09:00') })
  })

  it('różne dni: wcześniejszy dzień to P, choćby godzina była późniejsza – każdy idzie do dnia drugiego', () => {
    // A Monday 16:00–17:00, B Wednesday 08:00–08:30: B → Monday 16:00, A → Wednesday ending 08:30 (07:30).
    expect(swapPlaces(side(MON, '16:00', '17:00'), side(WED, '08:00', '08:30'))).toEqual({ a: at(WED, '07:30'), b: at(MON, '16:00') })
    expect(swapPlaces(side(WED, '08:00', '08:30'), side(MON, '16:00', '17:00'))).toEqual({ a: at(MON, '16:00'), b: at(WED, '07:30') })
  })

  it('ten sam start (bloki nachodzące): P ma wcześniejszy koniec', () => {
    // A 9:00–9:30, B 9:00–10:00: P = A. B → 9:00 (from P's start), A → ends at 10:00 (9:30).
    expect(swapPlaces(side(MON, '09:00', '09:30'), side(MON, '09:00', '10:00'))).toEqual({ a: at(MON, '09:30'), b: at(MON, '09:00') })
  })

  it('podpis celu', () => {
    expect(swapHintText('Analiza')).toBe('⇄ Zamień z „Analiza”')
  })
})

const DATE = '2099-01-05'
const flex = (id: string, at: string | null, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', ...(at ? { at } : {}), min, origin: 'user' }), ...o })
function day(plan: PlanBlock[]) {
  const s = new Scenario({ date: DATE, plan }).observe('07:00', null)
  const ctx = s.contextAt(s.at('06:00'))
  return { ctx, state: computeDay(ctx) }
}

describe('D720 – zapis zamiany w jednym dniu (swapPatches, D708 p. 3)', () => {
  it('oba bloki na nowych startach; zakotwiczony „po bloku” jednego zostaje tam, gdzie stoi, z godziną', () => {
    const plan = [flex('a', '09:00', 60), flex('z', null, 30, { anchor: 'a' }), flex('b', '12:00', 30)]
    const patches = swapPatches(plan, [{ id: 'a', startMin: lm('11:30') }, { id: 'b', startMin: lm('09:00') }], (id) => (id === 'z' ? lm('10:00') : null))
    expect(patches).toEqual([
      { id: 'a', patch: { startMin: lm('11:30') } },
      { id: 'b', patch: { startMin: lm('09:00') } },
      { id: 'z', patch: { anchor: null, startMin: lm('10:00') } }
    ])
  })

  it('pierwszy blok grupy równoległej wychodzi z niej – reszta zostaje grupą (następny jest pierwszym); blok minięty „po bloku” – kotwica staje się godziną', () => {
    const plan = [flex('a', '09:00', 60), flex('e', '09:00', 45, { alongside: 'a' }), flex('k', '08:00', 30), flex('b', null, 30, { anchor: 'k' })]
    const patches = swapPatches(plan, [{ id: 'a', startMin: lm('08:00') }, { id: 'b', startMin: lm('09:00') }], () => null)
    expect(patches).toEqual([
      { id: 'a', patch: { startMin: lm('08:00'), alongside: null } },
      { id: 'b', patch: { startMin: lm('09:00'), anchor: null } },
      { id: 'e', patch: { alongside: null, startMin: lm('09:00'), anchor: null } }
    ])
  })

  it('dwa bloki jednej grupy nie są parą zamiany (T3452)', () => {
    const plan = [flex('a', '09:00', 60), flex('e', '09:00', 45, { alongside: 'a' }), flex('b', '12:00', 30)]
    expect(sameGroup(plan, 'a', 'e')).toBe(true)
    expect(sameGroup(plan, 'e', 'a')).toBe(true)
    expect(sameGroup(plan, 'a', 'b')).toBe(false)
  })

  it('swappedDays w jednym dniu: jeden wpis pliku dnia, oba starty; to, na czym leżą, i „Rozsuń” – jak po ruchu (D708)', () => {
    const plan = [flex('a', '09:00', 60), flex('c', '10:00', 60), flex('b', '11:00', 30)]
    const d = day(plan)
    const raw: Raw = plan.reduce<Raw>((r, b) => putBlock(r, b), { schema: 1, date: DATE })
    const out = swappedDays({ days: new Map([[DATE, d]]), raws: new Map([[DATE, raw]]) }, [
      { date: DATE, id: 'a', to: DATE, startMin: lm('10:30') },
      { date: DATE, id: 'b', to: DATE, startMin: lm('09:00') }
    ], '2099-01-01')
    expect(out.stages).toHaveLength(1)
    expect(out.links).toEqual([[DATE]])
    const starts = Object.fromEntries(dayFileFrom(out.days[0]!.after, DATE).blocks.map((b) => [b.id, b.startMin]))
    expect(starts).toEqual({ a: lm('10:30'), c: lm('10:00'), b: lm('09:00') })
    // „a” 10:30–11:30 lies on „c” (10:00–11:00): said after the swap, as after any move (D708 p. 2).
    expect(out.days[0]!.overlap?.blocks).toEqual(['c'])
    expect(out.moved.sort()).toEqual(['a', 'b'])
  })

  it('swappedDays między dniami: blok każdego dnia w drugim (jak „Przenieś na…”), dzień źródłowy i docelowy związane jednym „Cofnij”', () => {
    const mon = [flex('a', '09:00', 60)]
    const wed = [flex('b', '12:00', 30)]
    const sMon = new Scenario({ date: MON, plan: mon }).observe('07:00', null)
    const sWed = new Scenario({ date: WED, plan: wed }).observe('07:00', null)
    const cMon = sMon.contextAt(sMon.at('06:00'))
    const cWed = sWed.contextAt(sWed.at('06:00'))
    const days = new Map([
      [MON, { ctx: cMon, state: computeDay(cMon) }],
      [WED, { ctx: cWed, state: computeDay(cWed) }]
    ])
    const raws = new Map<string, Raw | null>([
      [MON, mon.reduce<Raw>((r, b) => putBlock(r, b), { schema: 1, date: MON })],
      [WED, wed.reduce<Raw>((r, b) => putBlock(r, b), { schema: 1, date: WED })]
    ])
    const out = swappedDays({ days, raws }, [
      { date: MON, id: 'a', to: WED, startMin: lm('11:30') },
      { date: WED, id: 'b', to: MON, startMin: lm('09:00') }
    ], '2099-01-01')
    const blocksOf = (date: string) => Object.fromEntries(dayFileFrom(out.days.find((x) => x.date === date)!.after, date).blocks.filter((b) => !dayFileFrom(out.days.find((x) => x.date === date)!.after, date).movedTo?.[b.id]).map((b) => [b.id, b.startMin]))
    expect(blocksOf(MON)).toEqual({ b: lm('09:00') })
    expect(blocksOf(WED)).toEqual({ a: lm('11:30') })
    expect(out.links).toEqual([[MON, WED]])
  })
})
