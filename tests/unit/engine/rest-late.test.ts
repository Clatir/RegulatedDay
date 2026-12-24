/**
 * D1115: one rule and one number of „Nachodzi na „X” · Przesuń resztę o N min” for „Dziś” and every bar (`overrunOn`), also for a block that runs past its
 * planned end – the case the bar said only „<nazwa> trwa dłużej niż plan” of (D668); never both lines. What the button moves goes from the planned hours.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { computeDay } from '@shared/engine/day'
import { overrunOn, type GroupDay } from '@shared/engine/groupEdit'
import { restLate } from '@shared/engine/restLate'
import { requestAction, type RequestAction } from '@shared/engine/requests'
import { LATE_FROM_MIN, overrunOf } from '@shared/engine/rigid'
import { timerAction, type TimerAction } from '@shared/engine/timer'
import { engineView, type EngineInput } from '@shared/engineView'
import { blockJson } from '@shared/data/dayEdits'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { newTask, requestFrom } from '@shared/model/requests'
import { block, lm, Scenario } from './dsl'

const DATE = '2026-10-28'
const flex = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, origin: 'user' })
const day = (plan: PlanBlock[]) => new Scenario({ date: DATE, plan }).observe('07:00', null)
const NAMES: Record<string, string> = { inne: 'Sprawy', posilek: 'Obiad' }

function click(s: Scenario, time: string, act: TimerAction | RequestAction) {
  const t = s.at(time)
  const r = act.a === 'requestNow' || act.a === 'requestEnd' || act.a === 'requestAfter' ? requestAction(s.stateAt(t), act, t) : timerAction(s.contextAt(t), s.stateAt(t), act, t)
  expect(r.ok, JSON.stringify(r)).toBe(true)
  if (r.ok) s.write(r.events, t)
}
const groupDay = (s: Scenario, now: string, energy = false): GroupDay => {
  const ctx = s.contextAt(s.at(now))
  return { ctx, state: computeDay(ctx), ...(energy ? { energy: { enabled: true } } : {}) }
}
const lines = (s: Scenario, time: string, more: Partial<EngineInput> = {}) => {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 0, solitudeAfterMin: 0 }, modePrefs: { sessionMode: true, classMode: true }, pending: null, ...more }).lines
}
const said = (s: Scenario, time: string) => lines(s, time).flatMap((l) => (/^(overlap|overrun):/.test(l.id) ? [l.id] : []))
const minutes = (s: Scenario, time: string) => overrunOn(groupDay(s, time), DATE)?.minutes ?? null
const fileOf = (plan: readonly PlanBlock[]) => ({ schema: 1, date: DATE, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: object) => Object.fromEntries(dayFileFrom(raw as Record<string, unknown>, DATE).blocks.map((b) => [b.id, b.startMin]))

describe('D1115 – jedna reguła i jedna liczba', () => {
  it('zaczęty 20 min później: 20 min także po godzinie następnego bloku i dalej, gdy trwa po swoim końcu – minuta w minutę', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 60), flex('c', '11:00', 30)])
    click(s, '09:20', { a: 'start', block: 'a' })
    expect(['09:30', '10:05', '10:19', '10:20', '10:25', '10:40'].map((t) => minutes(s, t))).toEqual([20, 20, 20, 20, 25, 40])
    expect(overrunOf(s.state('10:25'))).toEqual({ block: 'a', onto: 'b', minutes: 25 })
  })

  it('zaczęty punktualnie i przeciągnięty: od 5 min (każdy blok kończy się minutę czy dwie po czasie)', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '10:00', 60)])
    click(s, '09:00', { a: 'start', block: 'a' })
    expect(LATE_FROM_MIN).toBe(5)
    expect(['09:59', '10:00', '10:04', '10:05', '10:30'].map((t) => minutes(s, t))).toEqual([null, null, null, 5, 30])
  })

  it('następny dopiero za godzinę: nic, póki trwający do niego nie dojdzie; po „Przedłuż” bloki idą za nim (D708 p. 4) – nic, póki przedłużenie trwa', () => {
    const s = day([flex('a', '09:00', 60), flex('b', '11:00', 60)])
    click(s, '09:00', { a: 'start', block: 'a' })
    expect(['10:15', '10:59', '11:04', '11:06'].map((t) => minutes(s, t))).toEqual([null, null, null, 6])
    const e = day([flex('a', '09:00', 60), flex('b', '10:00', 60)])
    click(e, '09:00', { a: 'start', block: 'a' })
    e.extend('a', 20, '09:50')
    expect(['09:55', '10:10', '10:19', '10:26'].map((t) => minutes(e, t))).toEqual([null, null, null, 26])
  })

  it('blok, który miał ruszyć przed tym biegiem, i sesja po nim – nie są blokiem, na który nachodzi', () => {
    const s = day([flex('x', '08:00', 30), flex('a', '09:00', 60), flex('b', '12:00', 60)])
    click(s, '09:00', { a: 'start', block: 'a' })
    expect(minutes(s, '10:30')).toBeNull()
    const n = day([flex('a', '09:00', 60), { ...block({ id: 'se', cat: 'sesja', at: '10:00', min: 60, fixed: true }), origin: 'session' }])
    click(n, '09:20', { a: 'start', block: 'a' })
    expect(minutes(n, '09:30')).toBeNull()
  })
})

describe('D1115 – linia paska', () => {
  it('zamiast „trwa dłużej niż plan”, nigdy obie: próbka co minutę przez cały przeciągnięty blok', () => {
    // A meal has no „Dalej?”: 15 min past its end the bar said „trwa dłużej niż plan” (D668).
    for (const plan of [
      [flex('a', '12:00', 30, 'posilek'), flex('b', '12:30', 60)],
      [flex('a', '12:00', 30, 'posilek'), flex('b', '12:52', 60)],
      [flex('a', '12:00', 60), flex('b', '13:00', 60)]
    ]) {
      const s = day(plan)
      click(s, '12:00', { a: 'start', block: 'a' })
      const seen = new Set<string>()
      for (let m = lm('12:01'); m < lm('13:40'); m += 3) {
        const at = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
        const now = said(s, at)
        expect(now.length, at).toBeLessThanOrEqual(1)
        const n = minutes(s, at)
        // The bar says it exactly when „Dziś” does and by the same minutes.
        const line = lines(s, at).find((l) => l.id.startsWith('overlap:'))
        expect(line?.actions[0]?.value ?? null, at).toBe(n != null && n >= 5 ? n : null)
        now.forEach((id) => seen.add(id))
      }
      expect(seen.has('overlap:b')).toBe(true)
      // The next one 22 min after the end: first the old line, then this one in its place.
      expect(seen.has('overrun:a')).toBe(plan[1]!.startMin === lm('12:52'))
    }
  })

  it('słowa i przycisk te same co w „Dziś”, bez kropki; pod 5 min – bez linii; w ciszy nocnej – bez linii', () => {
    const s = day([flex('a', '12:00', 60), flex('b', '13:00', 30, 'posilek')])
    click(s, '12:15', { a: 'start', block: 'a' })
    expect(lines(s, '12:20').find((l) => l.id === 'overlap:b')).toEqual({ id: 'overlap:b', text: 'Nachodzi na „Obiad”', actions: [{ id: 'shift', label: 'Przesuń resztę o 15 min', value: 15 }], dot: false })
    const few = day([flex('a', '12:00', 60), flex('b', '13:00', 30, 'posilek')])
    click(few, '12:04', { a: 'start', block: 'a' })
    expect(minutes(few, '12:20')).toBe(4)
    expect(said(few, '12:20')).toEqual([])
    const night = day([flex('a', '23:00', 30, 'posilek'), flex('b', '23:30', 30)])
    click(night, '23:20', { a: 'start', block: 'a' })
    expect(minutes(night, '23:40')).toBe(20)
    expect(said(night, '23:40')).toEqual([])
  })

  it('stoi po pytaniach dnia („Przerwa?”, blok czekający po skończonym), a przed rutyną i zadaniem do odhaczenia', () => {
    const steps = [{ id: 'woda', name: 'woda', min: 2 }]
    const routines = [{ id: 'r', name: 'Poranek', normal: steps, worse: [], archived: false }]
    const task = requestFrom({ ...newTask('z', 1, DATE, { title: 'Zadzwonić' })!, state: 'planned', day: DATE, block: 'tb' })!
    const s = day([
      { ...block({ id: 'rut', cat: 'rutyny', at: '07:00', min: 10 }), routine: 'r' },
      { ...flex('tb', '08:00', 60), task: 'z' },
      block({ id: 'po', cat: 'inne', after: 'tb', min: 15, origin: 'user' }),
      flex('a', '09:15', 60),
      flex('b', '10:15', 30)
    ])
    click(s, '08:00', { a: 'start', block: 'tb' })
    click(s, '09:30', { a: 'start', block: 'a' })
    const at = lines(s, '09:45', { care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 0 }, routines, cases: [task] }).map((l) => l.id.split(':')[0])
    expect(at).toEqual(['break', 'anchor', 'overlap', 'routine', 'task'])
  })

  it('tryb sesji jej nie chowa (jak linii, w której miejscu stoi)', () => {
    const s = day([block({ id: 'a', cat: 'sesja', at: '12:00', min: 60, origin: 'user' }), flex('b', '13:00', 30)])
    click(s, '12:15', { a: 'start', block: 'a' })
    expect(said(s, '12:20')).toEqual(['overlap:b'])
  })
})

/** Every minute from `from` to `to`, on the day as it is then: the minutes, the bar's lines and what the button leaves. */
function sampled(s: Scenario, plan: readonly PlanBlock[], from: string, to: string, energy: boolean) {
  const out: Array<{ at: string; onto: string | null; minutes: number | null; lines: string[] }> = []
  for (let m = lm(from); m <= lm(to); m += 3) {
    const at = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    const g = groupDay(s, at, energy)
    const o = overrunOn(g, DATE)
    out.push({ at, onto: o?.onto ?? null, minutes: o?.minutes ?? null, lines: lines(s, at, { energy: energy ? ({ enabled: true, state: null } as unknown as EngineInput['energy']) : null }).flatMap((l) => (/^(overlap|overrun):/.test(l.id) ? [l.id] : [])) })
    if (!o) continue
    // One click makes it all up: nothing left to run into, and no moved block stands before now.
    const r = restLate(g, fileOf(plan), { onto: o.onto, from: plan.find((b) => b.id === o.onto)!.startMin, minutes: o.minutes })!
    const ctx = { ...g.ctx, plan: dayFileFrom(r.after, DATE).blocks }
    expect(overrunOn({ ...g, ctx, state: computeDay(ctx) }, DATE), at).toBeNull()
    for (const id of r.moved) expect(ctx.plan.find((b) => b.id === id)!.startMin, `${at} ${id}`).toBeGreaterThanOrEqual(m)
  }
  return out
}

describe('D1115 – blok wznowiony, gdy godzina następnego minęła w czasie przerwy', () => {
  // „a” 9:00–10:00 held from 9:50 on, 10 min of it left; each its own way.
  const held: Array<[string, string, (s: Scenario) => void]> = [
    ['„Pauza” i „Wznów”', '10:15', (s) => (click(s, '09:50', { a: 'pause' }), click(s, '10:15', { a: 'start', block: 'a' }))],
    ['prośba „Zrobione teraz” i jej „Koniec”', '10:25', (s) => (click(s, '09:50', { a: 'requestNow', request: 'r1', person: null }), click(s, '10:25', { a: 'requestEnd', request: 'r1' }))],
    ['„Pauza”, inny blok i „Wznów”', '10:20', (s) => (click(s, '09:50', { a: 'pause' }), click(s, '09:51', { a: 'start', block: 'd' }), click(s, '10:20', { a: 'start', block: 'a' }))]
  ]
  for (const energy of [false, true])
    for (const [name, back, hold] of held)
      it(`${name} (moduł energii ${energy ? 'włączony' : 'wyłączony'}): minuty od godziny z planu, linia stoi cały czas – także po końcu bloku i po końcu następnego w planie; klik nie zostawia nakładania`, () => {
        const plan = [flex('a', '09:00', 60, 'posilek'), flex('b', '10:00', 60), flex('c', '11:30', 30), flex('d', '14:00', 60)]
        const s = day(plan)
        click(s, '09:00', { a: 'start', block: 'a' })
        hold(s)
        const end = lm(back) + 10
        const seen = sampled(s, plan, back, '12:00', energy)
        expect(seen.length).toBeGreaterThan(30)
        for (const x of seen) expect(x, x.at).toEqual({ at: x.at, onto: 'b', minutes: Math.max(end, lm(x.at)) - lm('10:00'), lines: ['overlap:b'] })
      })

  it('klik zaraz po wznowieniu: następny staje na końcu trwającego, reszta tak samo później – przerwy z planu zostają', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 20), flex('c', '10:20', 60), flex('d', '12:00', 30)]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    click(s, '09:50', { a: 'requestNow', request: 'r1', person: null })
    click(s, '10:25', { a: 'requestEnd', request: 'r1' })
    for (const energy of [false, true]) {
      const g = groupDay(s, '10:26', energy)
      expect(overrunOn(g, DATE)).toEqual({ block: 'a', onto: 'b', minutes: 35 })
      const r = restLate(g, fileOf(plan), { onto: 'b', from: lm('10:00'), minutes: 35 })!
      expect(startsOf(r.after)).toEqual({ a: lm('09:00'), b: lm('10:35'), c: lm('10:55'), d: lm('12:35') })
    }
  })

  it('blok, który oś rysuje na jego godzinie z planu (przerwa w zapisie), idzie z resztą, choć pierwszy z niej czeka od teraz', () => {
    // All of „b” went under the request (it waits from now, 10:59); „c” was only partly taken – its tile stands at 10:35, before now.
    const plan = [flex('a', '09:00', 20), flex('b', '09:50', 45), flex('c', '10:35', 60), flex('d', '12:05', 20)]
    const s = day(plan)
    click(s, '09:20', { a: 'start', block: 'a' })
    click(s, '10:10', { a: 'requestNow', request: 'r1', person: null })
    click(s, '10:45', { a: 'requestEnd', request: 'r1' })
    click(s, '10:53', { a: 'pause' })
    click(s, '10:56', { a: 'start', block: 'a' })
    for (const energy of [false, true]) {
      const g = groupDay(s, '10:59', energy)
      expect(overrunOn(g, DATE)).toEqual({ block: 'a', onto: 'b', minutes: 69 })
      const r = restLate(g, fileOf(plan), { onto: 'b', from: lm('09:50'), minutes: 69 })!
      expect(startsOf(r.after)).toEqual({ a: lm('09:00'), b: lm('10:59'), c: lm('11:44'), d: lm('13:14') })
    }
  })

  it('blok „po bloku” zrobionego już wcześniej czeka od teraz, przed następnym – nie idzie z resztą, choć w planie jest za nią', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:05', 30), flex('u', '12:00', 30), block({ id: 'po', cat: 'inne', after: 'u', min: 10, origin: 'user' })]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    click(s, '09:20', { a: 'pause' })
    click(s, '09:21', { a: 'start', block: 'u' })
    click(s, '09:50', { a: 'finish', block: 'u' })
    click(s, '09:50', { a: 'start', block: 'a' })
    for (const energy of [false, true]) {
      const g = groupDay(s, '09:54', energy)
      expect(overrunOn(g, DATE)).toEqual({ block: 'a', onto: 'b', minutes: 25 })
      expect(restLate(g, fileOf(plan), { onto: 'b', from: lm('10:05'), minutes: 25 })!.moved).toEqual(['b'])
    }
  })

  it('przedłużony i znowu po swoim końcu: linia stoi także wtedy, gdy prognoza stawia czekający dopiero za najbliższym stałym', () => {
    const plan = [flex('a', '09:00', 20), flex('b', '09:20', 10), block({ id: 'f', cat: 'inne', at: '10:35', min: 60, fixed: true, origin: 'user' })]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    s.extend('a', 20, '09:15')
    expect(['09:30', '09:39', '10:24', '10:27', '10:33'].map((t) => minutes(s, t))).toEqual([null, null, 64, 67, 73])
    for (const x of sampled(s, plan, '10:00', '10:33', false)) expect(x.lines, x.at).toEqual(['overlap:b'])
  })
})

describe('D1115 – co przesuwa przycisk', () => {
  it('blok przeciągnięty o 25 min: następny staje od teraz, reszta 25 min później – przerwy z planu zostają, także gdy kilka czeka naraz', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 15), flex('c', '10:15', 45), flex('d', '11:15', 30)]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    for (const energy of [false, true]) {
      const g = groupDay(s, '10:25', energy)
      expect(overrunOn(g, DATE)).toEqual({ block: 'a', onto: 'b', minutes: 25 })
      const r = restLate(g, fileOf(plan), { onto: 'b', from: lm('10:00'), minutes: 25 })!
      expect(startsOf(r.after)).toEqual({ a: lm('09:00'), b: lm('10:25'), c: lm('10:40'), d: lm('11:40') })
      expect(r.text).toBe('Przesunięto 3 bloki')
    }
  })

  it('niezaczęty blok sprzed trwającego nie rusza się; po kliknięciu nie ma na co nachodzić', () => {
    const plan = [flex('x', '08:00', 30), flex('a', '09:00', 60), flex('b', '10:00', 60)]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    const r = restLate(groupDay(s, '10:10'), fileOf(plan), { onto: 'b', from: lm('10:00'), minutes: 10 })!
    expect(r.moved).toEqual(['b'])
    const after = new Scenario({ date: DATE, plan: dayFileFrom(r.after, DATE).blocks }).observe('07:00', null)
    click(after, '09:00', { a: 'start', block: 'a' })
    expect(minutes(after, '10:10')).toBeNull()
  })

  it('linia mówiła o czymś innym niż teraz (inny blok, blok już przesunięty) albo bez liczby – nic', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 60)]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    const g = groupDay(s, '10:10')
    const shown = { onto: 'b', from: lm('10:00'), minutes: 10 }
    expect(restLate(g, fileOf(plan), shown)).not.toBeNull()
    expect(restLate(g, fileOf(plan), { ...shown, onto: 'c' })).toBeNull()
    expect(restLate(g, fileOf(plan), { ...shown, from: lm('09:50') })).toBeNull()
    expect(restLate(g, fileOf(plan), { ...shown, minutes: 0 })).toBeNull()
    expect(restLate(g, fileOf(plan), { ...shown, minutes: 1.5 })).toBeNull()
  })

  it('ostrzeżenie jak w „Dziś”, gdy reszta przechodzi za granicę', () => {
    const plan = [flex('a', '09:00', 60), flex('b', '10:00', 60), flex('c', '03:30+1', 20)]
    const s = day(plan)
    click(s, '09:00', { a: 'start', block: 'a' })
    const r = restLate(groupDay(s, '10:40'), fileOf(plan), { onto: 'b', from: lm('10:00'), minutes: 40 })!
    expect(r.text).toMatch(/^Przesunięto 2 bloki · .+/)
  })
})
