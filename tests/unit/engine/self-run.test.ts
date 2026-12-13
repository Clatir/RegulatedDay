/**
 * „Zaczyna się sam” / „Kończy się sam” (D1041, D1043–D1046; T5990–T5999): the defaults keep the behaviour of 1.63 (golden scenarios: the same day with
 * the fields set to the defaults writes the same events), the new rules of a flexible block (a start at its hour – beside the block in front, D1045 –
 * and its end by the plan), a fixed block that does not start / end by itself, „Nie zaczynaj” of the day (D1046) and „Cofnij” of an end by the plan
 * (D1044: „Dalej?”, then the end after two questions – never a block running to midnight).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, questionsOf, type AutoEvent } from '@shared/engine/auto'
import { SELF_END_RULE, SELF_START_RULE, selfStartLineId, SELF_START_SKIP } from '@shared/engine/selfRun'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
import { selfStartNotices } from '@shared/engine/auto'
import { autoText, engineView } from '@shared/engineView'
import { planBlockFrom } from '@shared/model/plan'
import { seriesBlockOf } from '@shared/model/series'
import { DEFAULT_SETTINGS, settingsFrom } from '@shared/model/settings'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { questionId } from '@shared/model/ids'
import type { PlanBlock } from '@shared/model/plan'
import { block, hhmm, lm, Scenario, type ScenarioOptions } from './dsl'

const DATE = '2026-10-28'
const day = (plan: PlanBlock[], o: Partial<ScenarioOptions> = {}) => new Scenario({ date: DATE, plan, ...o }).observe('07:00', null)

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
  return r
}

/** One pass of the leader at `time` (gate = now): what it wrote. */
function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const out = autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t })
  s.write(out, t)
  return out
}

/** The leader every `step` minutes from `from` to `to` (both included): the log of what it wrote, „HH:MM k block rule”. */
function sweep(s: Scenario, from: string, to: string, step = 1): string[] {
  const log: string[] = []
  for (let m = lm(from); m <= lm(to); m += step) {
    const h = Math.floor(m / 60) % 24
    const time = `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    for (const e of leader(s, time)) if (e.autoRule !== 'boundary') log.push(`${time} ${e.k} ${String(e.block ?? '')} ${e.autoRule}`)
  }
  return log
}

const running = (s: Scenario, time: string) => {
  const t = timerNow(s.state(time))
  return { fg: t.fg?.info.id ?? null, bg: t.bg.map((b) => b.info.id) }
}

function fact(s: Scenario, time: string, id: string) {
  const st = s.state(time)
  const f = st.facts.blocks.get(id)
  return f ? { start: hhmm(st, f.startedAt), end: hhmm(st, f.endedAt), rule: f.endRule, bg: f.runs.at(-1)?.bg ?? null } : null
}

function questions(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return questionsOf({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t })
}

const autoEnd = (s: Scenario, time: string, id: string) => s.state(time).facts.autos.find((a) => a.block === id && a.k === 'block.end')

describe('D1044 – „Cofnij” samoczynnego końca: pytania „Dalej?”, nigdy do północy', () => {
  // The lecture recorded 10:00–11:00 runs behind a flexible block; its end by the plan at 11:00 taken back at 11:05 (the bug of 13.12: it ran on
  // to midnight with no end – the rule `plan` gives the same id again, the undone one).
  const lecture = () => day([block({ id: 'a', cat: 'inne', at: '09:30', min: 150 }), block({ id: 'L', cat: 'wyklad', at: '10:00', min: 60, fixed: true })])

  it('blok stały w tle: po „Cofnij” końca pyta „Dalej?”, bez odpowiedzi kończy się po dwóch pytaniach (nie biegnie do północy)', () => {
    const s = lecture()
    click(s, '09:30', { a: 'start', block: 'a' })
    sweep(s, '09:31', '11:01')
    const end = autoEnd(s, '11:02', 'L')
    expect(end?.rule).toBe('plan')
    expect(click(s, '11:05', { a: 'undo', target: end!.id }).ok).toBe(true)
    expect(running(s, '11:06').bg).toContain('L')
    // „Dalej?” of the block behind – its first ask at its planned end.
    const q = questions(s, '11:06').find((x) => x.block === 'L')
    expect(q?.kind).toBe('next')
    expect(q?.id).toBe(questionId(DATE, 'next', 'L', s.state('11:06').facts.blocks.get('L')!.startedAt! + 60))
    s.seen(q!.id, '11:06')
    sweep(s, '11:06', '12:30', 2)
    // A passive block counts its asks from their asking (D239): ends after the second, never before your „Cofnij”.
    expect(fact(s, '12:31', 'L')).toEqual({ start: '10:00', end: '11:05', rule: 'twoQuestions', bg: true })
    expect(running(s, '23:00').bg).not.toContain('L')
  })

  it('„Dalej?” bloku w tle: odpowiedzi „Skończyłem” i „Przedłuż”', () => {
    const s = lecture()
    click(s, '09:30', { a: 'start', block: 'a' })
    sweep(s, '09:31', '11:01')
    click(s, '11:05', { a: 'undo', target: autoEnd(s, '11:02', 'L')!.id })
    const q = questions(s, '11:06').find((x) => x.block === 'L')!
    expect(q.answers.map((a) => a.id)).toEqual(['finish', 'extend'])
    expect(q.answers.map((a) => a.label)).toEqual(['Skończyłem', 'Przedłuż'])
    // „Skończyłem” – the timer's „finish” of that block behind.
    expect(click(s, '11:07', { a: 'finish', block: 'L' }).ok).toBe(true)
    expect(fact(s, '11:08', 'L')?.end).toBe('11:07')
    expect(questions(s, '11:08').some((x) => x.block === 'L')).toBe(false)
  })

  it('blok stały z przodu: po „Cofnij” końca (10 min bez reakcji) – „Dalej?” i koniec po dwóch pytaniach', () => {
    const s = day([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true })])
    sweep(s, '09:58', '11:12')
    const end = autoEnd(s, '11:12', 'w')
    expect(end?.rule).toBe('fixedNoReaction')
    click(s, '11:13', { a: 'undo', target: end!.id })
    expect(running(s, '11:14').fg).toBe('w')
    const q = questions(s, '11:14').find((x) => x.block === 'w')
    expect(q?.kind).toBe('next')
    s.seen(q!.id, '11:14')
    sweep(s, '11:14', '12:20', 2)
    // Zajęcia zdalne are passive: the end after the two asks, at your „Cofnij”.
    expect(fact(s, '12:21', 'w')).toMatchObject({ end: '11:13', rule: 'twoQuestions' })
  })

  it('elastyczny obok stałego (D701, fixedBeside): „Cofnij” końca – pytania, potem koniec', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 90 }), block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 90, fixed: true })])
    click(s, '09:00', { a: 'start', block: 'a' })
    sweep(s, '09:01', '10:31')
    const end = autoEnd(s, '10:31', 'a')
    expect(end?.rule).toBe('fixedBeside')
    click(s, '10:32', { a: 'undo', target: end!.id })
    const q = questions(s, '10:33').find((x) => x.block === 'a')
    expect(q?.kind).toBe('next')
    s.seen(q!.id, '10:33')
    sweep(s, '10:33', '11:40', 2)
    // An active block: the end at the later of your last reaction („Cofnij”) and the first ask seen.
    expect(fact(s, '11:41', 'a')).toMatchObject({ end: '10:33', rule: 'twoQuestions' })
  })

  it('starszy log (cofnięcie zapisane przez wersję < 30): jak dotąd – blok biegnie dalej bez pytań', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:30', min: 150 }), block({ id: 'L', cat: 'wyklad', at: '10:00', min: 60, fixed: true })], { v: 29 })
    click(s, '09:30', { a: 'start', block: 'a' })
    sweep(s, '09:31', '11:01')
    click(s, '11:05', { a: 'undo', target: autoEnd(s, '11:02', 'L')!.id })
    expect(questions(s, '11:06').some((x) => x.block === 'L')).toBe(false)
    sweep(s, '11:06', '12:30', 4)
    expect(fact(s, '12:31', 'L')?.end).toBeNull()
  })

  it('„Przedłuż” po końcu według planu to nie „Cofnij”: koniec według planu po przedłużeniu', () => {
    const s = lecture()
    click(s, '09:30', { a: 'start', block: 'a' })
    sweep(s, '09:31', '11:01')
    expect(click(s, '11:05', { a: 'extend', block: 'L', minutes: 15 }).ok).toBe(true)
    expect(questions(s, '11:06').some((x) => x.block === 'L')).toBe(false)
    sweep(s, '11:06', '11:20')
    expect(fact(s, '11:21', 'L')).toMatchObject({ end: '11:15', rule: 'plan' })
  })
})

/** What the leader writes in a day (sweep), without the ids – the golden log of 1.63 the defaults must keep. */
const golden = (plan: PlanBlock[], o: { start?: [string, string]; to?: string; settings?: Record<string, unknown>; gap?: string } = {}) => {
  const s = day(plan, o.settings ? { settings: o.settings } : {})
  if (o.gap) s.gap(o.gap, null)
  if (o.start) click(s, o.start[1], { a: 'start', block: o.start[0] })
  return sweep(s, '07:00', o.to ?? '13:00', 2)
}

describe('D1043 – domyślnie jak dotąd (złote scenariusze: bez pól i z polami równymi domyślnym – te same zdarzenia)', () => {
  it('blok stały z przodu: sam się zaczyna i kończy (fixedStart, fixedNoReaction)', () => {
    const plain = golden([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true })])
    expect(plain).toContain('10:00 block.start w fixedStart')
    expect(plain).toContain('11:10 block.end w fixedNoReaction')
    expect(golden([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true, autoStart: true, autoEnd: true })])).toEqual(plain)
    expect(golden([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true })], { settings: { categories: { 'zajecia-zdalne': { autoStart: true, autoEnd: true } } } })).toEqual(plain)
  })

  it('blok stały w tle obok elastycznego (D701): oba zdarzenia i koniec według planu', () => {
    const plan = (o: { autoStart?: boolean; autoEnd?: boolean } = {}) => [block({ id: 'a', cat: 'inne', at: '09:30', min: 150 }), block({ id: 'L', cat: 'wyklad', at: '10:00', min: 60, fixed: true, ...o })]
    const plain = golden(plan(), { start: ['a', '09:30'] })
    expect(plain).toContain('11:00 block.end L plan')
    expect(golden(plan({ autoStart: true, autoEnd: true }), { start: ['a', '09:30'] })).toEqual(plain)
  })

  it('sesja: czeka na „Zacznij”, kończy się według planu', () => {
    const plan = (o: { autoStart?: boolean; autoEnd?: boolean } = {}) => [block({ id: 's', cat: 'sesja', at: '10:00', min: 60, fixed: true, ...o })]
    const s = day(plan())
    sweep(s, '09:58', '10:10')
    expect(fact(s, '10:11', 's')).toBeNull()
    expect(timerNow(s.state('10:11')).waiting.map((b) => b.id)).toEqual(['s'])
    const plain = golden(plan(), { start: ['s', '10:05'] })
    expect(plain).toContain('11:00 block.end s plan')
    expect(golden(plan({ autoStart: false, autoEnd: true }), { start: ['s', '10:05'] })).toEqual(plain)
  })

  it('elastyczny przy komputerze: „Dalej?” i koniec po dwóch pytaniach, nic samo się nie zaczyna', () => {
    const plan = (o: { autoStart?: boolean; autoEnd?: boolean } = {}) => [block({ id: 'a', cat: 'inne', at: '10:00', min: 30, ...o })]
    // Nobody at the computer from 10:40: „Dalej?” not seen – the idle threshold ends it (D231).
    const plain = golden(plan(), { start: ['a', '10:00'], to: '12:30', gap: '10:40' })
    expect(plain.some((l) => l.includes('block.start a'))).toBe(false)
    expect(plain.some((l) => l.endsWith(' a idle'))).toBe(true)
    expect(golden(plan({ autoStart: false, autoEnd: false }), { start: ['a', '10:00'], to: '12:30', gap: '10:40' })).toEqual(plain)
    expect(golden(plan(), { start: ['a', '10:00'], to: '12:30', gap: '10:40', settings: { categories: { inne: { autoStart: false, autoEnd: false } } } })).toEqual(plain)
  })

  it('pomocnik ekranów: autoOf (start włącza koniec, własne / z podkategorii) i categoryAutoDefaults', () => {
    const inne = DEFAULT_SETTINGS.categories.inne!
    const sesja = DEFAULT_SETTINGS.categories.sesja!
    expect(autoOf({ fixed: true }, inne)).toEqual({ start: true, end: true, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: false }, inne)).toEqual({ start: false, end: false, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: true }, sesja)).toEqual({ start: false, end: true, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: false, autoStart: true, autoEnd: false }, inne)).toEqual({ start: true, end: true, startOwn: true, endOwn: true })
    expect(autoOf({ fixed: false, autoEnd: true }, inne)).toEqual({ start: false, end: true, startOwn: false, endOwn: true })
    expect(autoOf({ fixed: false, autoStart: null }, { ...inne, autoStart: true })).toEqual({ start: true, end: true, startOwn: false, endOwn: false })
    expect(autoOf({ fixed: true, autoStart: false }, inne)).toEqual({ start: false, end: true, startOwn: true, endOwn: false })
    expect(categoryAutoDefaults(inne)).toEqual({ start: false, end: false })
    expect(categoryAutoDefaults(inne, true)).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults(sesja)).toEqual({ start: false, end: true })
    expect(categoryAutoDefaults({ ...inne, autoStart: true })).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults({ ...inne, autoEnd: true })).toEqual({ start: false, end: true })
  })

  it('pola w plikach: blok dnia, seria, ustawienia (null – znów domyślnie; nieznane – pominięte)', () => {
    const base = { id: 'x', categoryId: 'inne', startMin: 600, durationMin: 30 }
    expect(planBlockFrom({ ...base, autoStart: true, autoEnd: false })).toMatchObject({ autoStart: true, autoEnd: false })
    const none = planBlockFrom({ ...base, autoStart: null, autoEnd: 'tak' })!
    expect('autoStart' in none || 'autoEnd' in none).toBe(false)
    expect(seriesBlockOf({ ...base, fixed: false, autoStart: false } as never)).toMatchObject({ autoStart: false })
    const on = settingsFrom({ categories: { inne: { autoStart: true } } })
    expect(on.categories.inne).toMatchObject({ autoStart: true })
    // A later change without the field keeps it; null makes it „domyślnie” again.
    expect(settingsFrom({ categories: { inne: { costs: { head: 1 } } } }, on).categories.inne!.autoStart).toBe(true)
    expect('autoStart' in settingsFrom({ categories: { inne: { autoStart: null } } }, on).categories.inne!).toBe(false)
  })
})

describe('D1041, D1045 – elastyczny „Zaczyna się sam” / „Kończy się sam”', () => {
  const auto = (o: { autoEnd?: boolean } = {}) => block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true, ...o })

  it('nic nie biegnie: zaczyna się o swojej godzinie z przodu i kończy według planu (zrobiony)', () => {
    const s = day([auto()])
    const log = sweep(s, '09:50', '10:40')
    expect(log).toEqual([`10:00 block.start b ${SELF_START_RULE}`, `10:30 block.end b ${SELF_END_RULE}`])
    expect(fact(s, '10:41', 'b')).toEqual({ start: '10:00', end: '10:30', rule: SELF_END_RULE, bg: false })
    expect(s.state('10:41').facts.blocks.get('b')!.done).toBe(true)
    expect(questions(s, '10:31').some((q) => q.block === 'b')).toBe(false)
  })

  it('blok z przodu biegnie: zaczyna się obok, w tle – blok z przodu biegnie dalej (D1045); w tle kończy się według planu', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 120 }), auto()])
    click(s, '09:00', { a: 'start', block: 'a' })
    sweep(s, '09:50', '10:40')
    expect(running(s, '10:05')).toEqual({ fg: 'a', bg: ['b'] })
    expect(fact(s, '10:41', 'b')).toEqual({ start: '10:00', end: '10:30', rule: SELF_END_RULE, bg: true })
    expect(running(s, '10:41')).toEqual({ fg: 'a', bg: [] })
    // Nothing paused, nothing sent behind.
    expect(s.state('10:41').facts.blocks.get('a')!.runs).toHaveLength(1)
  })

  it('„Cofnij” startu samoczynnego: blok nie zaczęty i nie zaczyna się sam ponownie', () => {
    const s = day([auto()])
    sweep(s, '09:58', '10:01')
    const start = s.state('10:02').facts.autos.find((a) => a.block === 'b' && a.k === 'block.start')!
    expect(autoText(start, 'B', '10:00')).toBe('B zaczęty o 10:00 (sam, według planu)')
    expect(click(s, '10:03', { a: 'undo', target: start.id }).ok).toBe(true)
    sweep(s, '10:03', '10:40')
    expect(fact(s, '10:41', 'b')?.start ?? null).toBeNull()
  })

  it('tylko „Kończy się sam”: zaczęty kliknięciem kończy się według planu, bez „Dalej?”', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoEnd: true })])
    sweep(s, '09:58', '10:04')
    expect(fact(s, '10:05', 'b')).toBeNull()
    click(s, '10:05', { a: 'start', block: 'b' })
    sweep(s, '10:06', '10:40')
    expect(fact(s, '10:41', 'b')).toMatchObject({ start: '10:05', end: '10:35', rule: SELF_END_RULE })
  })

  it('„Cofnij” końca według planu (autoEnd): blok biegnie dalej i pyta „Dalej?” (D1044)', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoEnd: true })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:31')
    const end = autoEnd(s, '10:32', 'b')!
    click(s, '10:33', { a: 'undo', target: end.id })
    const q = questions(s, '10:34').find((x) => x.block === 'b')
    expect(q?.kind).toBe('next')
    expect(q?.behind).toBeUndefined()
    s.seen(q!.id, '10:34')
    sweep(s, '10:34', '11:40', 2)
    expect(fact(s, '11:41', 'b')).toMatchObject({ end: '10:34', rule: 'twoQuestions' })
  })

  it('zakotwiczony: zaczyna się sam po końcu swojego bloku (miejsce prognozy)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 60 }), block({ id: 'b', cat: 'inne', after: 'a', min: 30, autoStart: true })])
    click(s, '09:00', { a: 'start', block: 'a' })
    sweep(s, '09:30', '09:39')
    expect(fact(s, '09:40', 'b')).toBeNull()
    click(s, '09:40', { a: 'finish', block: 'a' })
    sweep(s, '09:40', '09:45')
    expect(fact(s, '09:46', 'b')).toMatchObject({ start: '09:40', bg: false })
  })

  it('następny termin prowadzącego: godzina startu samoczynnego', () => {
    const s = day([auto()])
    expect(nextDeadline(s.state('09:00'), s.at('09:00'), s.events)).toBe(s.at('10:00'))
  })
})

describe('D1043 – blok stały i sesja z własnymi ustawieniami', () => {
  it('stały „Zaczyna się sam: nie”: czeka na „Zacznij” jak sesja; zaczęty kończy się według planu', () => {
    const s = day([block({ id: 'w', cat: 'inne', at: '10:00', min: 60, fixed: true, autoStart: false })])
    sweep(s, '09:58', '10:10')
    expect(fact(s, '10:11', 'w')).toBeNull()
    expect(timerNow(s.state('10:11')).waiting.map((b) => b.id)).toEqual(['w'])
    click(s, '10:12', { a: 'start', block: 'w' })
    sweep(s, '10:13', '11:12')
    expect(fact(s, '11:13', 'w')).toMatchObject({ end: '11:00', rule: 'fixedNoReaction' })
  })

  it('stały bez obu („nie” / „nie”): bez końca według planu – „Dalej?”, koniec po dwóch pytaniach', () => {
    const s = day([block({ id: 'w', cat: 'inne', at: '10:00', min: 60, fixed: true, autoStart: false, autoEnd: false })])
    click(s, '10:00', { a: 'start', block: 'w' })
    sweep(s, '10:01', '11:20')
    expect(fact(s, '11:21', 'w')?.end).toBeNull()
    const q = questions(s, '11:21').find((x) => x.block === 'w')!
    expect(q.kind).toBe('next')
    s.seen(q.id, '11:21')
    // „Przedłuż” later than 30 min after the planned end – it runs on by your word.
    expect(click(s, '11:45', { a: 'extend', minutes: 15 }).ok).toBe(true)
    expect(fact(s, '11:46', 'w')?.end).toBeNull()
  })

  it('sesja „Zaczyna się sam: tak”: zaczyna się sama o początku okna (jak blok stały)', () => {
    const s = day([block({ id: 's', cat: 'sesja', at: '10:00', min: 60, fixed: true, autoStart: true })])
    sweep(s, '09:58', '11:02')
    expect(fact(s, '11:03', 's')).toMatchObject({ start: '10:00', end: '11:00', rule: 'plan' })
  })
})

describe('D1043 – „nie” ustawione wyłącza samoczynne reguły rodzaju bloku', () => {
  it('bez komputera z godziną (D475): „Zaczyna się sam: nie” – nie zaczyna się przy nieobecności', () => {
    const away = (o: { autoStart?: boolean } = {}) => {
      const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, ...o })]).gap('12:01', '12:20')
      sweep(s, '11:58', '12:25')
      return fact(s, '12:26', 'm')?.start ?? null
    }
    expect(away()).toBe('12:01')
    expect(away({ autoStart: false })).toBeNull()
  })

  it('elastyczny obok stałego (D701): „Kończy się sam: nie” – zamiast fixedBeside pyta „Dalej?” w tle', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 90, autoEnd: false }), block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 90, fixed: true })], { settings: { categories: { inne: { autoEnd: false } } } })
    click(s, '09:00', { a: 'start', block: 'a' })
    sweep(s, '09:01', '10:32')
    expect(fact(s, '10:33', 'a')?.end).toBeNull()
    expect(questions(s, '10:33').find((x) => x.block === 'a')).toMatchObject({ kind: 'next', behind: true })
  })
})

describe('D1043 – grupa równoległa i regeneracja przy komputerze', () => {
  const beside = (b: PlanBlock, root: string): PlanBlock => ({ ...b, alongside: root })

  it('blok grupy w tle (D499): domyślnie groupPlan; „Kończy się sam: nie” – pyta „Dalej?” w tle', () => {
    const run = (o: { autoEnd?: boolean } = {}) => {
      const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30, ...o }), 'a')])
      click(s, '08:00', { a: 'start', block: 'a' })
      sweep(s, '08:01', '08:31')
      return s
    }
    expect(fact(run(), '08:32', 'c')).toMatchObject({ end: '08:30', rule: 'groupPlan' })
    const off = run({ autoEnd: false })
    expect(fact(off, '08:32', 'c')?.end).toBeNull()
    expect(questions(off, '08:32').find((q) => q.block === 'c')).toMatchObject({ kind: 'next', behind: true, answers: [{ id: 'finish' }, { id: 'extend' }] })
  })

  it('elastyczny członek grupy z „Zaczyna się sam”: zaczyna całą grupę o swojej godzinie', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60, autoStart: true }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30 }), 'a')])
    sweep(s, '07:58', '08:01')
    expect(running(s, '08:02')).toEqual({ fg: 'a', bg: ['c'] })
  })

  it('regeneracja przy komputerze (D667): domyślnie kończy się sama; „Kończy się sam: nie” – „Dalej?” jak przed 1.39', () => {
    const run = (o: { autoEnd?: boolean } = {}) => {
      const s = day([block({ id: 'r', cat: 'regeneracja', variant: 'gra', at: '14:00', min: 30, ...o })])
      click(s, '14:00', { a: 'start', block: 'r' })
      const t = s.at('14:30')
      const ctx = s.contextAt(t)
      const state = s.stateAt(t)
      s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t, present: () => true }), t)
      return s
    }
    expect(fact(run(), '14:31', 'r')).toMatchObject({ end: '14:30', rule: 'regenPlan' })
    const off = run({ autoEnd: false })
    expect(fact(off, '14:31', 'r')?.end).toBeNull()
    expect(questions(off, '14:31').find((q) => q.block === 'r')?.kind).toBe('next')
  })
})

describe('D1046 – zapowiedź startu samoczynnego i „Nie zaczynaj”', () => {
  const view = (s: Scenario, time: string) => {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'Analiza', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }, modePrefs: { sessionMode: true, classMode: true }, pending: null })
  }
  const line = (s: Scenario, time: string) => view(s, time).lines.find((l) => l.id === selfStartLineId(DATE, 'b'))

  it('5 min przed startem: cicha linia „zacznie się sam o 10:00 · Nie zaczynaj” (bez kropki), nie wcześniej', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    expect(line(s, '09:54')).toBeUndefined()
    expect(line(s, '09:55')).toEqual({ id: selfStartLineId(DATE, 'b'), text: 'Analiza – zacznie się sam o 10:00', actions: [{ id: SELF_START_SKIP, label: 'Nie zaczynaj' }], dot: false, at: s.at('10:00') })
    expect(view(s, '09:55').dot).toBe(false)
    expect(selfStartNotices(s.state('09:57'), s.at('09:57'))).toEqual([{ block: 'b', at: s.at('10:00'), skipped: false }])
  })

  it('blok stały też (fixedStart); sesja czekająca na „Zacznij” – nie', () => {
    const s = day([block({ id: 'b', cat: 'zajecia-zdalne', at: '10:00', min: 30, fixed: true }), block({ id: 's', cat: 'sesja', at: '10:00', min: 30, fixed: true })])
    expect(selfStartNotices(s.state('09:56'), s.at('09:56')).map((n) => n.block)).toEqual(['b'])
  })

  it('„Nie zaczynaj”: start samoczynny wyłączony na dziś (zdarzenie z „Cofnij”); stały czeka wtedy na „Zacznij”', () => {
    const s = day([block({ id: 'b', cat: 'zajecia-zdalne', at: '10:00', min: 30, fixed: true })])
    expect(click(s, '09:57', { a: 'mark', question: selfStartLineId(DATE, 'b'), answer: SELF_START_SKIP }).ok).toBe(true)
    expect(line(s, '09:58')).toMatchObject({ text: 'Analiza – nie zacznie się sam o 10:00', actions: [{ id: 'unskip', label: 'Cofnij' }] })
    sweep(s, '09:58', '10:05')
    expect(fact(s, '10:06', 'b')).toBeNull()
    expect(timerNow(s.state('10:06')).waiting.map((b) => b.id)).toEqual(['b'])
    // Its „Cofnij”: the start by itself again – within its window, from its hour.
    expect(click(s, '10:07', { a: 'unmark', question: selfStartLineId(DATE, 'b') }).ok).toBe(true)
    sweep(s, '10:07', '10:09')
    expect(fact(s, '10:10', 'b')?.start).toBe('10:00')
  })

  it('elastyczny „Nie zaczynaj”: nie zaczyna się sam', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    click(s, '09:56', { a: 'mark', question: selfStartLineId(DATE, 'b'), answer: SELF_START_SKIP })
    sweep(s, '09:57', '10:20')
    expect(fact(s, '10:21', 'b')).toBeNull()
  })
})
