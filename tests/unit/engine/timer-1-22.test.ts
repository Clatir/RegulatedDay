/**
 * 1.22.0 – the timer (D475, D478): blocks away from the computer begin by themselves at their hour when nothing runs in
 * the foreground and nobody is at a computer, and „Zacznij” on another block while one runs swaps the two – the running
 * one pauses, not done, and stands where the clicked one stood.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, questionsOf, type AutoEvent } from '@shared/engine/auto'
import { blockAt, pausedPlaceOf } from '@shared/engine/facts'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { autoText, engineView } from '@shared/engineView'
import { computeDay } from '@shared/engine/day'
import { detectLateWake } from '@shared/engine/lateWake'
import { block, hhmm, lm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

const day = (plan: ReturnType<typeof block>[], settings?: Record<string, unknown>) => new Scenario({ date: DATE, plan, settings })

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
  return r
}

function leader(s: Scenario, time: string, write = true): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
  if (write) s.write(out, t)
  return out.filter((e) => e.autoRule !== 'boundary')
}

function barView(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }
  return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Inne obowiązki', care, modePrefs: { sessionMode: true, classMode: true }, pending: null })
}

function questions(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return questionsOf({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t })
}

const fgId = (s: Scenario, time: string) => timerNow(s.state(time)).fg?.info.id ?? null
const placedAt = (s: Scenario, time: string, id: string) => {
  const st = s.state(time)
  const p = st.forecast.find((x) => x.block.id === id)
  return p ? hhmm(st, p.from) : null
}

describe('„Zacznij” na innym bloku zamienia bloki miejscami (D478)', () => {
  const plan = () => [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '09:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })]

  it('biegnący pauzuje niedokończony i staje na miejscu klikniętego; „Dalej” idzie po planie i wraca do niego', () => {
    const s = day(plan()).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    const r = click(s, '08:20', { a: 'start', block: 'c' })
    expect(r.ok && r.events.map((e) => [e.k, e.block])).toEqual([
      ['block.pause', 'a'],
      ['block.start', 'c']
    ])
    expect(r.ok && r.events[0]!.place).toBe(s.at('10:00'))
    const fa = s.state('08:25').facts.blocks.get('a')!
    expect(fa.endedAt).toBeNull()
    expect(fgId(s, '08:25')).toBe('c')
    // „a” has 40 min left and stands at 10:00, after „b” – it never left the plan.
    expect(placedAt(s, '08:25', 'a')).toBe('10:00')
    expect(placedAt(s, '08:25', 'b')).toBe('09:00')
    click(s, '08:50', { a: 'next' })
    expect(fgId(s, '08:51')).toBe('b')
    const back = click(s, '09:50', { a: 'next' })
    expect(back.ok && back.events.map((e) => e.k)).toEqual(['block.end', 'block.resume'])
    expect(fgId(s, '09:51')).toBe('a')
  })

  it('bez miejsca w prognozie (blok zaczęty poza planem) biegnący czeka jako następny na swoim miejscu', () => {
    const s = day(plan()).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    const r = click(s, '08:20', { a: 'startNew', block: 'x', categoryId: 'inne', durationMin: 20 })
    expect(r.ok && r.events.map((e) => e.k)).toEqual(['block.pause', 'block.start'])
    expect(r.ok && 'place' in r.events[0]!).toBe(false)
    expect(placedAt(s, '08:25', 'a')).toBe('08:40')
    expect(timerNow(s.state('08:41')).next?.id).toBe('a')
  })

  it('regeneracja i blok poza komputerem dalej kończą się przy starcie innego bloku (T1130)', () => {
    const s = day([block({ id: 'r', cat: 'regeneracja', at: '08:00', min: 30 }), block({ id: 'p', cat: 'posilek', at: '09:00', min: 30 }), ...plan().slice(1)]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'r' })
    const fromRegen = click(s, '08:10', { a: 'start', block: 'b' })
    expect(fromRegen.ok && fromRegen.events.map((e) => [e.k, e.block])).toEqual([
      ['block.end', 'r'],
      ['block.start', 'b']
    ])
    click(s, '08:20', { a: 'start', block: 'p' })
    const fromMeal = click(s, '08:40', { a: 'start', block: 'c' })
    expect(fromMeal.ok && fromMeal.events.map((e) => [e.k, e.block])).toEqual([
      ['block.end', 'p'],
      ['block.start', 'c']
    ])
  })

  it('blok w chwili planowanego końca albo po nim kończy się jako skończony (T1130)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    const r = click(s, '09:05', { a: 'start', block: 'c' })
    expect(r.ok && r.events.map((e) => [e.k, e.block, e.done])).toEqual([
      ['block.end', 'a', true],
      ['block.start', 'c', undefined]
    ])
  })

  it('miejsce z pauzy nie sięga minut przed pauzą (widok minionej minuty, T1131)', () => {
    const s = day(plan()).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'start', block: 'c' })
    const fa = s.state('08:30').facts.blocks.get('a')!
    expect(pausedPlaceOf(fa)).not.toBeNull()
    expect(pausedPlaceOf(blockAt(fa, fa.runs[0]!.to))).toBeNull()
    expect(blockAt(fa, fa.runs[0]!.to).runs[0]).not.toHaveProperty('place')
  })

  it('prośba wpisana po fakcie dzieli przebieg – miejsce zostaje przy drugiej połowie (T1131)', () => {
    const s = day(plan()).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:40', { a: 'start', block: 'c' })
    s.raw({ k: 'request.start', request: 'q', at: s.at('08:10'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, splits: ['a'] }, '09:00')
    s.raw({ k: 'request.end', request: 'q', at: s.at('08:20') }, '09:00')
    const st = s.state('09:05')
    const fa = st.facts.blocks.get('a')!
    expect(fa.runs.map((r) => [hhmm(st, r.from), r.place != null])).toEqual([
      ['08:00', false],
      ['08:20', true]
    ])
    // Inside the request the block stood paused at its own place – no swap yet.
    expect(pausedPlaceOf(blockAt(fa, fa.runs[0]!.to + 1))).toBeNull()
  })

  it('praca zamieniona z projektem nie kończy pracy, póki czeka na swoim miejscu, ani po wznowieniu tam (T1132)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'projekty', at: '10:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'start', block: 'c' })
    const st = s.state('09:00')
    expect(st.ends.filter((e) => e.at <= st.now)).toEqual([])
    expect(placedAt(s, '09:00', 'a')).toBe('10:00')
    click(s, '09:00', { a: 'finish', block: 'c' })
    // Not resumed within 15 min of its place: the end of work stands where it stopped, as a block never started.
    const idle = s.state('10:30')
    expect(idle.ends.map((e) => hhmm(idle, e.at))).toEqual(['08:20'])
    expect(click(s, '10:05', { a: 'start', block: 'a', confirm: true }).ok).toBe(true)
    const later = s.state('10:30')
    expect(later.ends.filter((e) => e.at <= later.now)).toEqual([])
  })
})

describe('bloki bez komputera zaczynają się same (D475)', () => {
  const meal = (o: Partial<Parameters<typeof block>[0]> = {}) => block({ id: 'p', cat: 'posilek', at: '13:00', min: 30, ...o })
  /** A day used from 07:00, nobody at a computer from `away` (and back at `back`). */
  const used = (plan: ReturnType<typeof block>[], away = '12:50', back: string | null = null) => day(plan).observe('07:00', null).gap(away, back)

  it('o swojej godzinie, gdy nic nie biegnie i nikogo nie ma przy komputerze – na liście z „Cofnij”; kończy go powrót', () => {
    const s = used([meal()], '12:50', '13:25')
    expect(leader(s, '12:59')).toEqual([])
    // Known as away once 10 min of its time have passed without input (T1138).
    expect(leader(s, '13:09')).toEqual([])
    expect(leader(s, '13:10')).toMatchObject([{ k: 'block.start', block: 'p', at: s.at('13:00'), bg: false, how: 'auto', autoRule: 'awayStart' }])
    expect(fgId(s, '13:11')).toBe('p')
    expect(leader(s, '13:12')).toEqual([])
    const a = s.state('13:15').facts.autos.find((x) => x.rule === 'awayStart')!
    expect(autoText(a, 'Posiłek', '13:00')).toBe('Posiłek zaczęty o 13:00 (bez komputera, według planu)')
    expect(leader(s, '13:26')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('13:25'), autoRule: 'firstUse' }])
    // No exact timer on its hour – it is due only once the stretch without input is known.
    expect(nextDeadline(s.state('12:00'))).toBeNull()
  })

  it('przy komputerze (wejście trwa) nie zaczyna się; zaczyna się, gdy wejście ustaje w jego czasie', () => {
    const busy = day([meal()]).observe('07:00', null)
    for (const t of ['13:00', '13:10', '13:29', '13:45']) expect(leader(busy, t)).toEqual([])
    const s = day([meal()]).observe('07:00', null).gap('13:10', '13:40')
    expect(leader(s, '13:19')).toEqual([])
    expect(leader(s, '13:20')).toMatchObject([{ block: 'p', at: s.at('13:10') }])
    expect(leader(s, '13:41')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('13:40'), autoRule: 'firstUse' }])
  })

  it('krótka przerwa przy biurku (3 min) go nie zaczyna ani nie zużywa (T1138)', () => {
    const s = day([meal()]).observe('07:00', null).gap('13:05', '13:08')
    for (const t of ['13:09', '13:20']) expect(leader(s, t)).toEqual([])
    expect(click(s, '13:21', { a: 'start', block: 'p' }).ok).toBe(true)
  })

  it('rutyny, prośby domowe, sprawy, regeneracja i dojazd tak samo (D486); wariant przy komputerze i praca nie', () => {
    for (const cat of ['rutyny', 'prosby', 'sprawy', 'regeneracja']) expect(leader(used([block({ id: 'p', cat, at: '13:00', min: 30 })]), '13:10').map((e) => e.block)).toEqual(['p'])
    expect(leader(used([block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '13:00', min: 30 })]), '13:10').map((e) => e.block)).toEqual(['p'])
    // Stationary classes and the category without a variant end by their plan or „Tak” (D224, T1146): not by themselves.
    for (const b of [block({ id: 'p', cat: 'dojazd', variant: 'zajecia', at: '13:00', min: 90 }), block({ id: 'p', cat: 'dojazd', at: '13:00', min: 30 }), block({ id: 'p', cat: 'regeneracja', variant: 'gra', at: '13:00', min: 30 }), block({ id: 'p', cat: 'inne', at: '13:00', min: 30 })])
      expect(leader(used([b]), '13:10')).toEqual([])
  })

  it('dojazd zaczęty sam kończy powrót do komputera, najpóźniej planowany koniec (D486, T1142)', () => {
    const commute = () => block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '13:00', min: 30 })
    const back = used([commute()], '12:50', '13:20')
    expect(leader(back, '13:10').map((e) => e.autoRule)).toEqual(['awayStart'])
    expect(leader(back, '13:21')).toMatchObject([{ k: 'block.end', block: 'p', at: back.at('13:20'), autoRule: 'firstUse' }])
    const away = used([commute()], '12:50')
    leader(away, '13:10')
    expect(leader(away, '13:29')).toEqual([])
    expect(leader(away, '13:31')).toMatchObject([{ k: 'block.end', block: 'p', at: away.at('13:30'), autoRule: 'awayPlan' }])
    const a = away.state('13:32').facts.autos.find((x) => x.rule === 'awayPlan')!
    expect(autoText(a, 'Dojazd', '13:30')).toBe('Dojazd skończony o 13:30 (według planu)')
    // Back later than its planned end: it ended at its planned end.
    const late = used([commute()], '12:50', '14:00')
    leader(late, '13:10')
    expect(leader(late, '14:01')).toMatchObject([{ k: 'block.end', at: late.at('13:30'), autoRule: 'awayPlan' }])
    // The return after its planned end: a quiet question, as after a limit (T1146).
    expect(questions(late, '14:02').map((q) => q.kind)).toContain('return')
    // A commute you started yourself keeps ending by „Dalej” or „Tak” (D224).
    const clicked = used([commute()], '13:00')
    click(clicked, '13:00', { a: 'start', block: 'p' })
    expect(leader(clicked, '14:00')).toEqual([])
  })

  it('dojazd zapauzowany i wznowiony kończy się o planowanym końcu z pauzą, nie od razu (T1146)', () => {
    const s = used([block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '13:00', min: 30 })], '12:50')
    leader(s, '13:10')
    click(s, '13:10', { a: 'pause' })
    click(s, '13:35', { a: 'start', block: 'p' })
    expect(leader(s, '13:36')).toEqual([])
    expect(leader(s, '13:56')).toMatchObject([{ k: 'block.end', at: s.at('13:55'), autoRule: 'awayPlan' }])
  })

  it('także przed pierwszym użyciem komputera w dniu – poranna rutyna (D488, T1143)', () => {
    const s = day([block({ id: 'r', cat: 'rutyny', at: '07:00', min: 45 })]).observe('09:20', null)
    expect(leader(s, '09:21')).toMatchObject([{ k: 'block.start', block: 'r', at: s.at('07:00'), autoRule: 'awayStart' }])
    // Nobody at a computer until 09:20: it ended at its limit (45 + 30 min) – „Cofnij” and moving it later asks „Wstałeś później?”.
    expect(leader(s, '09:21')).toMatchObject([{ k: 'block.end', block: 'r', at: s.at('08:15'), autoRule: 'limit' }])
  })

  it('regeneracja zaczęta sama ma limit jak posiłek – długa nieobecność to nie godziny odpoczynku (T1139)', () => {
    const s = used([block({ id: 'p', cat: 'regeneracja', at: '13:00', min: 30 })], '12:50', '18:00')
    expect(leader(s, '13:10').map((e) => e.autoRule)).toEqual(['awayStart'])
    expect(leader(s, '18:01')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('14:00'), autoRule: 'limit' }])
  })

  it('gdy coś biegnie o jego godzinie – zaczyna się po tym, póki trwa jego planowany czas', () => {
    const s = used([block({ id: 'a', cat: 'inne', at: '12:00', min: 70 }), meal()], '13:10')
    click(s, '12:00', { a: 'start', block: 'a' })
    expect(leader(s, '13:00')).toEqual([])
    click(s, '13:10', { a: 'finish', block: 'a' })
    expect(leader(s, '13:20')).toMatchObject([{ block: 'p', at: s.at('13:10') }])
    // Its time over before the foreground was free: it does not begin.
    const late = used([block({ id: 'a', cat: 'inne', at: '12:00', min: 100 }), meal()], '13:40')
    click(late, '12:00', { a: 'start', block: 'a' })
    click(late, '13:40', { a: 'finish', block: 'a' })
    expect(leader(late, '13:55')).toEqual([])
  })

  it('nigdy: zakotwiczony (D194), w tle, po porze snu, w „Odcinam się”, w czasie prośby', () => {
    const anchored = used([block({ id: 'a', cat: 'inne', at: '12:00', min: 30 }), block({ id: 'p', cat: 'posilek', after: 'a', min: 30 })], '12:30')
    click(anchored, '12:00', { a: 'start', block: 'a' })
    click(anchored, '12:30', { a: 'finish', block: 'a' })
    expect(leader(anchored, '12:45')).toEqual([])
    expect(leader(used([meal({ bg: true })]), '13:15')).toEqual([])
    const night = used([block({ id: 'p', cat: 'rutyny', at: '23:30', min: 30 })], '23:00')
    expect(night.state('23:30').bedtime.effective).toBeLessThanOrEqual(night.state('23:30').now)
    expect(leader(night, '23:45')).toEqual([])
    expect(leader(used([meal()]).disconnect('12:30', null), '13:15')).toEqual([])
    expect(leader(used([meal()]).request('q', '12:55', null), '13:15')).toEqual([])
  })

  it('„Cofnij” zabiera start i jego koniec; ten blok nie zaczyna się już sam tego dnia', () => {
    const s = used([meal({ min: 60 }), block({ id: 'x', cat: 'inne', at: '15:00', min: 30 })], '13:00', '13:20')
    const [start] = leader(s, '13:10')
    expect(leader(s, '13:21')).toMatchObject([{ k: 'block.end', block: 'p', autoRule: 'firstUse' }])
    const r = click(s, '13:25', { a: 'undo', target: start!.id })
    expect(r.ok && r.events.map((e) => e.k)).toEqual(['undo', 'undo'])
    const f = s.state('13:26').facts.blocks.get('p')
    expect(f?.startedAt ?? null).toBeNull()
    expect(s.state('13:26').facts.problems).toEqual([])
    s.gap('13:30', null)
    expect(leader(s, '13:45')).toEqual([])
  })

  it('po Twoim kliknięciu na tym bloku start jest już tylko informacją (T1136)', () => {
    const s = used([meal({ min: 60 }), block({ id: 'x', cat: 'inne', at: '15:00', min: 30 })], '12:50', '13:15')
    const [start] = leader(s, '13:10')
    // Back at the computer, „Zacznij” on another block before the first use ended the meal: the click ends it.
    expect(click(s, '13:15', { a: 'start', block: 'x' }).ok).toBe(true)
    expect(click(s, '13:16', { a: 'undo', target: start!.id })).toMatchObject({ ok: false })
    expect(s.state('13:17').facts.problems).toEqual([])
  })

  it('późniejszy log innego komputera z wejściem w tej przerwie cofa start i nic nie biegnie (T1140)', () => {
    const s = used([meal()], '12:50')
    expect(leader(s, '13:10').map((e) => e.autoRule)).toEqual(['awayStart'])
    // The other computer was used all along – its log comes in late.
    s.raw({ dom: 'meta', k: 'observe.from', at: s.at('12:00'), why: 'start' }, '13:30', 'pcb')
    s.alive('13:30', 'pcb')
    const out = leader(s, '13:31')
    expect(out.map((e) => [e.k, e.autoRule])).toEqual([['undo', 'revalidate']])
    expect(s.state('13:32').facts.blocks.get('p')?.startedAt ?? null).toBeNull()
    expect(fgId(s, '13:32')).toBeNull()
  })

  it('posiłek z przodu, który limit skończył przed startem bloku stałego, nie spycha go w tło (T1135)', () => {
    const s = day([block({ id: 'p', cat: 'posilek', at: '12:00', min: 30 }), block({ id: 'f', cat: 'analiza', at: '13:30', min: 60, fixed: true })]).observe('07:00', null)
    click(s, '12:00', { a: 'start', block: 'p' })
    s.gap('12:00', '14:00')
    // The leader was not running meanwhile (the computer asleep): at 14:01 the meal ended at its limit 13:00.
    const out = leader(s, '14:01')
    expect(out.map((e) => [e.k, e.block, e.autoRule])).toEqual([
      ['block.start', 'f', 'fixedStart'],
      ['block.end', 'p', 'limit']
    ])
    expect(out[0]).toMatchObject({ bg: false, at: s.at('13:30') })
    expect(fgId(s, '14:02')).toBe('f')
  })

  it('start bez komputera przed startem stałego w tym samym przebiegu idzie pierwszy (T1137)', () => {
    const s = used([meal(), block({ id: 'f', cat: 'analiza', at: '14:15', min: 60, fixed: true })], '12:50', '14:30')
    const first = leader(s, '14:31')
    expect(first.map((e) => [e.k, e.block, e.autoRule])).toEqual([['block.start', 'p', 'awayStart']])
    // Judged with the meal in front: it ended at its limit (14:00) before 14:15 – the fixed block takes the foreground.
    const second = leader(s, '14:31')
    expect(second.map((e) => [e.k, e.block, e.autoRule])).toEqual([
      ['block.start', 'f', 'fixedStart'],
      ['block.end', 'p', 'limit']
    ])
    expect(second[0]).toMatchObject({ bg: false })
  })
})

describe('zamiana – poprawki po drugim przeglądzie (T1130–T1132, T1141)', () => {
  it('miejsce to planowana godzina klikniętego, nie jego miejsce w prognozie przesunięte opóźnieniem', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 90 }), block({ id: 'b', cat: 'inne', at: '09:30', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    // D708: c stands at its hour on the axis too (before 1.42 the chain showed it at 10:30, behind b).
    expect(placedAt(s, '08:10', 'c')).toBe('10:00')
    const r = click(s, '08:20', { a: 'start', block: 'c' })
    expect(r.ok && r.events[0]!.place).toBe(s.at('10:00'))
  })

  it('zamiana praca → praca: zostawiony blok nie kończy pracy, póki czeka na swoim miejscu', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '12:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'start', block: 'c' })
    click(s, '08:50', { a: 'finish', block: 'c' })
    const st = s.state('09:30')
    expect(st.ends.filter((e) => e.at <= st.now)).toEqual([])
    expect(placedAt(s, '09:30', 'a')).toBe('12:00')
  })

  it('druga zamiana nie zabiera końca pracy wyliczonego po pierwszej', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'projekty', at: '10:00', min: 30 }), block({ id: 'd', cat: 'projekty', at: '12:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'start', block: 'c' })
    click(s, '08:50', { a: 'finish', block: 'c' })
    expect(click(s, '10:30', { a: 'start', block: 'a', confirm: true }).ok).toBe(true)
    const once = s.state('10:35')
    expect(once.ends.map((e) => hhmm(once, e.at))).toEqual(['08:20'])
    expect(click(s, '10:40', { a: 'start', block: 'd' }).ok).toBe(true)
    const twice = s.state('10:45')
    expect(twice.ends.filter((e) => e.at <= twice.now).map((e) => hhmm(twice, e.at))).toEqual(['08:20'])
  })

  it('prośba po fakcie przez chwilę zamiany zostawia miejsce przy pierwszej połowie', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:40', { a: 'start', block: 'c' })
    s.raw({ k: 'request.start', request: 'q', at: s.at('08:30'), mode: 'now', person: null, estimateMin: null, hardEndAt: null, splits: ['a'] }, '09:00')
    s.raw({ k: 'request.end', request: 'q', at: s.at('08:50') }, '09:00')
    expect(placedAt(s, '09:05', 'a')).toBe('10:00')
  })

  it('pasek: zamieniony blok czeka cicho (bez kropki), aż przyjdzie jego miejsce (T1141)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'a' })
    click(s, '08:20', { a: 'start', block: 'c' })
    click(s, '08:50', { a: 'finish', block: 'c' })
    const line = (time: string) => barView(s, time).lines.find((l) => l.id === 'paused:a')
    expect(line('08:51')).toMatchObject({ dot: false })
    expect(line('10:01')).toMatchObject({ dot: true })
  })
})

describe('D490: dojazd przed pierwszym użyciem i granica; „Tak” cofa starty poranka', () => {
  it('dojazd zaczyna się sam także przed pierwszym użyciem, ale granicę zatwierdza dopiero blok przy komputerze (T1149)', () => {
    const s = day([block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '07:30', min: 30 }), block({ id: 'a', cat: 'inne', at: '10:00', min: 60 })]).observe('09:20', null)
    expect(leader(s, '09:21')).toMatchObject([{ k: 'block.start', block: 'p', at: s.at('07:30'), autoRule: 'awayStart' }])
    expect(leader(s, '09:21')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('08:00'), autoRule: 'awayPlan' }])
    expect(s.state('09:22').boundary.approvedAt).toBeNull()
    expect(leader(s, '09:23', false).filter((e) => e.autoRule === 'boundary')).toEqual([])
    click(s, '10:00', { a: 'start', block: 'a' })
    const st = s.state('10:01')
    expect(hhmm(st, st.boundary.approvedAt)).toBe('10:00')
  })

  it('dojazd i zajęcia zaczęte Twoim kliknięciem zatwierdzają granicę jak dotąd – dzień zajęć stacjonarnych też (T1149)', () => {
    const s = day([block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '08:00', min: 30 }), block({ id: 'a', cat: 'inne', at: '09:00', min: 60 })]).observe('07:00', null)
    click(s, '08:00', { a: 'start', block: 'p' })
    const st = s.state('08:20')
    expect(hhmm(st, st.boundary.approvedAt)).toBe('08:00')
    const classes = new Scenario({ date: DATE, dayType: 'zjazd-stacjonarny', plan: [block({ id: 'z', cat: 'dojazd', variant: 'zajecia', at: '09:00', min: 120, fixed: true })] }).observe('07:00', null)
    leader(classes, '09:00')
    expect(classes.state('09:30').boundary.approvedAt).not.toBeNull()
  })

  it('dojazd zaczęty sam: „Cofnij” końca według planu – kończy go powrót, nie biegnie bez końca (T1151)', () => {
    const s = day([block({ id: 'p', cat: 'dojazd', variant: 'dojazd', at: '13:00', min: 30 })]).observe('07:00', null).gap('12:50', '13:40')
    leader(s, '13:10')
    const [end] = leader(s, '13:31')
    expect(end).toMatchObject({ autoRule: 'awayPlan' })
    expect(click(s, '13:32', { a: 'undo', target: end!.id }).ok).toBe(true)
    expect(leader(s, '13:41')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('13:40'), autoRule: 'firstUse' }])
  })

  it('prośby domowe zaczęte same mają limit jak posiłek (T1152)', () => {
    const s = day([block({ id: 'p', cat: 'prosby', at: '13:00', min: 30 })]).observe('07:00', null).gap('12:50', '18:00')
    leader(s, '13:10')
    expect(leader(s, '18:01')).toMatchObject([{ k: 'block.end', block: 'p', at: s.at('14:00'), autoRule: 'limit' }])
  })

  it('„Wstałeś później?” po przesunięciu rutyny: śniadanie zaczęte samo we śnie idzie z „Cofnij” jego startu (T1150)', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'po', cat: 'posilek', at: '07:30', min: 30 }), block({ id: 'ob', cat: 'posilek', at: '08:30', min: 20 })]
    const s = day(plan).observe('09:20', null)
    // The app wrote the morning by itself while you slept: the routine, then breakfast; the second meal you start yourself.
    for (let i = 0; i < 6; i++) leader(s, '09:21')
    const autoStart = (id: string) => s.state('09:22').facts.autos.find((a) => a.rule === 'awayStart' && a.block === id)!
    expect(autoStart('ru')).toBeDefined()
    expect(autoStart('po')).toBeDefined()
    expect(click(s, '09:25', { a: 'undo', target: autoStart('ru').id }).ok).toBe(true)
    const t = s.at('09:30')
    const moved = plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('09:30') } : b))
    const ctx = s.contextAt(t, { plan: moved })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.delayMin).toBe(210)
    expect(lw.shifts.find((x) => x.block.id === 'po')).toMatchObject({ toStartMin: lm('11:00'), undo: autoStart('po').id })
  })

  it('„Tak” liczy pracę bez cofanych startów, cofa też dojazd zaczęty we śnie; pierwszy blok odwołany – następny (T1150, T1153)', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'po', cat: 'posilek', at: '07:00', min: 60 }), block({ id: 'dj', cat: 'dojazd', variant: 'dojazd', at: '09:00', min: 30 }), block({ id: 'na', cat: 'inne', at: '11:00', min: 240 })]
    const s = day(plan, { transitionBufferMin: 0 }).observe('09:20', null)
    s.approve('15:15', '05:00')
    for (let i = 0; i < 8; i++) leader(s, '09:21')
    const start = (id: string) => s.state('09:22').facts.autos.find((a) => a.rule === 'awayStart' && a.block === id)
    expect(start('dj')).toBeDefined()
    click(s, '09:25', { a: 'undo', target: start('ru')!.id })
    const moved = plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('09:30') } : b))
    const ctx = s.contextAt(s.at('09:30'), { plan: moved })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.shifts.map((x) => [x.block.id, x.undo != null])).toEqual([
      ['po', true],
      ['dj', true]
    ])
    // The meal and the commute come again at their new hours; D708: the duties stay at their hour (11:00–15:00, nothing pushes them) – they
    // still fit before 15:15 (before 1.42 the chain pushed them past it: shortened or parked).
    expect(lw.shortens.map((x) => x.block.id).concat(lw.parks.map((b) => b.id))).not.toContain('na')
    // The day's first block cancelled for the day: the next one is the first.
    const noRu = s.contextAt(s.at('09:30'), { plan: moved.filter((b) => b.id !== 'ru').map((b) => (b.id === 'po' ? { ...b, startMin: lm('09:30') } : b)) })
    expect(detectLateWake(noRu, computeDay(noRu), null)?.first.id).toBe('po')
  })

  it('rutyna przesunięta za blok stały: pytanie pada, a minięty blok stały jest do potwierdzenia (T1153)', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'st', cat: 'inne', at: '07:00', min: 30, fixed: true })]
    const s = day(plan)
    const ctx = s.contextAt(s.at('08:10'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('08:00') } : b)) })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.passed.map((b) => b.id)).toEqual(['st'])
  })

  it('blok zaczęty Twoim kliknięciem zostaje w propozycji bez zmian (T1150)', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'po', cat: 'posilek', at: '07:30', min: 30 })]
    const s = day(plan).observe('07:20', null)
    click(s, '07:30', { a: 'start', block: 'po' })
    const ctx = s.contextAt(s.at('07:40'), { plan: plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('07:00') } : b)) })
    expect(detectLateWake(ctx, computeDay(ctx), null)!.shifts).toEqual([])
  })
})
