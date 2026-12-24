/**
 * „Zaczyna i kończy się sam” (D1083 – one switch; before it „Zaczyna się sam” / „Kończy się sam”, D1041, D1043–D1046; T5990–T5999, T6250): the
 * defaults keep the behaviour of 1.63 (golden scenarios: the same day with the switch set to the default writes the same events), the rules of a
 * flexible block set „tak” (a start at its hour – beside the block in front, D1045 – and its end by the plan), a block set „nie”, „Nie zaczynaj” of
 * the day (D1046) and „Cofnij” of an end by the plan (D1044: „Dalej?”, then the end after two questions – never a block running to midnight).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions, nextDeadline, questionsOf, selfEndSeenMarks, type AutoEvent } from '@shared/engine/auto'
import { SELF_END_RULE, SELF_START_RULE, selfStartLineId, SELF_START_SKIP } from '@shared/engine/selfRun'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
import { selfStartNotices } from '@shared/engine/auto'
import { autoText, engineView } from '@shared/engineView'
import { planBlock, planBlockFrom } from '@shared/model/plan'
import { sessionBlock, templateDayBlocks } from '@shared/engine/createDay'
import { occurrenceBlock } from '@shared/engine/series'
import { detectLateWake } from '@shared/engine/lateWake'
import { computeDay } from '@shared/engine/day'
import { seriesBlockFrom, seriesBlockOf } from '@shared/model/series'
import { DEFAULT_SETTINGS, settingsFrom } from '@shared/model/settings'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { questionId } from '@shared/model/ids'
import { ritualActivity, ritualRows } from '@shared/engine/ritual'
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

/**
 * One pass of the leader at `time` (gate = now): what it wrote – with its record of ends by the plan still off past their instant (`selfend.seen`,
 * T6074; written as the data folder's pass writes it, not in the returned list).
 */
function leader(s: Scenario, time: string): AutoEvent[] {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const inp = { ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t }
  const out = autoActions(inp)
  s.write([...selfEndSeenMarks(inp), ...out], t)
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

  it('„Dalej?” bloku w tle: odpowiedzi „Skończyłem” i „Przedłuż +15” (D1100)', () => {
    const s = lecture()
    click(s, '09:30', { a: 'start', block: 'a' })
    sweep(s, '09:31', '11:01')
    click(s, '11:05', { a: 'undo', target: autoEnd(s, '11:02', 'L')!.id })
    const q = questions(s, '11:06').find((x) => x.block === 'L')!
    expect(q.answers.map((a) => a.id)).toEqual(['finish', 'extend'])
    expect(q.answers.map((a) => a.label)).toEqual(['Skończyłem', 'Przedłuż +15'])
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
    expect(golden([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true, autoStart: true })])).toEqual(plain)
    expect(golden([block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true })], { settings: { categories: { 'zajecia-zdalne': { autoStart: true } } } })).toEqual(plain)
  })

  it('blok stały w tle obok elastycznego (D701): oba zdarzenia i koniec według planu', () => {
    const plan = (o: { autoStart?: boolean } = {}) => [block({ id: 'a', cat: 'inne', at: '09:30', min: 150 }), block({ id: 'L', cat: 'wyklad', at: '10:00', min: 60, fixed: true, ...o })]
    const plain = golden(plan(), { start: ['a', '09:30'] })
    expect(plain).toContain('11:00 block.end L plan')
    expect(golden(plan({ autoStart: true }), { start: ['a', '09:30'] })).toEqual(plain)
  })

  it('sesja: czeka na „Zacznij”, kończy się według planu (D1083: tylko domyślnie – żadna wartość własna tego nie daje)', () => {
    const plan = (o: { autoStart?: boolean } = {}) => [block({ id: 's', cat: 'sesja', at: '10:00', min: 60, fixed: true, ...o })]
    const s = day(plan())
    sweep(s, '09:58', '10:10')
    expect(fact(s, '10:11', 's')).toBeNull()
    expect(timerNow(s.state('10:11')).waiting.map((b) => b.id)).toEqual(['s'])
    const plain = golden(plan(), { start: ['s', '10:05'] })
    expect(plain).toContain('11:00 block.end s plan')
    // A file of 1.64–1.68 with „Zaczyna się sam: nie” and „Kończy się sam: tak” reads as „nie” (T6250) – no end by the plan then.
    const legacy = planBlockFrom({ ...plan()[0], autoStart: false, autoEnd: true })!
    expect(legacy.autoStart).toBe(false)
    expect(golden([legacy], { start: ['s', '10:05'] })).not.toContain('11:00 block.end s plan')
  })

  it('elastyczny przy komputerze: „Dalej?” i koniec po dwóch pytaniach, nic samo się nie zaczyna', () => {
    const plan = (o: { autoStart?: boolean } = {}) => [block({ id: 'a', cat: 'inne', at: '10:00', min: 30, ...o })]
    // Nobody at the computer from 10:40: „Dalej?” not seen – the idle threshold ends it (D231).
    const plain = golden(plan(), { start: ['a', '10:00'], to: '12:30', gap: '10:40' })
    expect(plain.some((l) => l.includes('block.start a'))).toBe(false)
    expect(plain.some((l) => l.endsWith(' a idle'))).toBe(true)
    expect(golden(plan({ autoStart: false }), { start: ['a', '10:00'], to: '12:30', gap: '10:40' })).toEqual(plain)
    expect(golden(plan(), { start: ['a', '10:00'], to: '12:30', gap: '10:40', settings: { categories: { inne: { autoStart: false } } } })).toEqual(plain)
  })

  it('pomocnik ekranów: autoOf (jedna wartość – start i koniec razem, własna / z podkategorii) i categoryAutoDefaults', () => {
    const inne = DEFAULT_SETTINGS.categories.inne!
    const sesja = DEFAULT_SETTINGS.categories.sesja!
    expect(autoOf({ fixed: true }, inne)).toEqual({ start: true, end: true, own: false })
    expect(autoOf({ fixed: false }, inne)).toEqual({ start: false, end: false, own: false })
    expect(autoOf({ fixed: true }, sesja)).toEqual({ start: false, end: true, own: false })
    expect(autoOf({ fixed: false, autoStart: true }, inne)).toEqual({ start: true, end: true, own: true })
    expect(autoOf({ fixed: false, autoStart: null }, { ...inne, autoStart: true })).toEqual({ start: true, end: true, own: false })
    // D1083: „nie” – neither (a fixed block too: no end by the plan).
    expect(autoOf({ fixed: true, autoStart: false }, inne)).toEqual({ start: false, end: false, own: true })
    expect(autoOf({ fixed: true }, { ...sesja, autoStart: false })).toEqual({ start: false, end: false, own: false })
    expect(autoOf({ fixed: true, autoStart: true }, sesja)).toEqual({ start: true, end: true, own: true })
    expect(categoryAutoDefaults(inne)).toEqual({ start: false, end: false })
    expect(categoryAutoDefaults(inne, true)).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults(sesja)).toEqual({ start: false, end: true })
    expect(categoryAutoDefaults({ ...inne, autoStart: true })).toEqual({ start: true, end: true })
    expect(categoryAutoDefaults({ ...inne, autoStart: false }, true)).toEqual({ start: false, end: false })
  })

  it('pola w plikach: blok dnia, seria, ustawienia (null – znów domyślnie; nieznane – pominięte)', () => {
    const base = { id: 'x', categoryId: 'inne', startMin: 600, durationMin: 30 }
    expect(planBlockFrom({ ...base, autoStart: true, autoEnd: true })).toMatchObject({ autoStart: true })
    expect('autoEnd' in planBlockFrom({ ...base, autoStart: true, autoEnd: true })!).toBe(false)
    const none = planBlockFrom({ ...base, autoStart: null, autoEnd: 'tak' })!
    expect('autoStart' in none || 'autoEnd' in none).toBe(false)
    expect(seriesBlockOf({ ...base, fixed: false, autoStart: false } as never)).toMatchObject({ autoStart: false })
    const on = settingsFrom({ categories: { inne: { autoStart: true } } })
    expect(on.categories.inne).toMatchObject({ autoStart: true })
    // A later change without the field keeps it; null makes it „domyślnie” again.
    expect(settingsFrom({ categories: { inne: { costs: { head: 1 } } } }, on).categories.inne!.autoStart).toBe(true)
    expect('autoStart' in settingsFrom({ categories: { inne: { autoStart: null } } }, on).categories.inne!).toBe(false)
    // The settings in force as a day's snapshot holds them (written whole, read again – `whole`): the switch goes with them.
    const off = settingsFrom({ categories: { inne: { autoStart: false } } })
    expect(settingsFrom(JSON.parse(JSON.stringify(off)), DEFAULT_SETTINGS, { whole: true }).categories.inne).toMatchObject({ autoStart: false })
  })

  it('T6250 – pliki 1.64–1.68 z dwoma polami: „Kończy się sam: nie” to „nie”, sam „Kończy się sam: tak” – jak podkategoria', () => {
    const base = { id: 'x', categoryId: 'inne', startMin: 600, durationMin: 30 }
    // Own value of a block: `autoStart` wins; else `autoEnd: false` alone is „nie”; else none.
    expect(planBlockFrom({ ...base, autoStart: true, autoEnd: false })).toMatchObject({ autoStart: true })
    expect(planBlockFrom({ ...base, autoStart: false, autoEnd: true })).toMatchObject({ autoStart: false })
    expect(planBlockFrom({ ...base, autoEnd: false })).toMatchObject({ autoStart: false })
    expect('autoStart' in planBlockFrom({ ...base, autoEnd: true })!).toBe(false)
    expect('autoStart' in planBlockFrom({ ...base, autoStart: null, autoEnd: true })!).toBe(false)
    expect(planBlockFrom({ ...base, autoStart: null, autoEnd: false })).toMatchObject({ autoStart: false })
    // A series' block reads it the same way (a session's entry – below, with the copies).
    expect(seriesBlockFrom({ ...base, autoEnd: false })).toMatchObject({ autoStart: false })
    expect('autoStart' in seriesBlockFrom({ ...base, autoEnd: true })!).toBe(false)
    // A subcategory: `autoEnd: false` alone is „nie”; `autoEnd: true` alone keeps the one before.
    expect(settingsFrom({ categories: { inne: { autoEnd: false } } }).categories.inne).toMatchObject({ autoStart: false })
    expect('autoStart' in settingsFrom({ categories: { inne: { autoEnd: true } } }).categories.inne!).toBe(false)
    const on = settingsFrom({ categories: { inne: { autoStart: true } } })
    expect(settingsFrom({ categories: { inne: { autoEnd: true } } }, on).categories.inne!.autoStart).toBe(true)
    expect(settingsFrom({ categories: { inne: { autoStart: true, autoEnd: false } } }).categories.inne).toMatchObject({ autoStart: true })
    // A flexible block of such a file with „Kończy się sam: tak” alone: as its subcategory – no start, no end by itself („Dalej?”).
    const s = day([planBlockFrom({ ...base, startMin: lm('10:00'), autoEnd: true })!])
    click(s, '10:00', { a: 'start', block: 'x' })
    sweep(s, '10:01', '10:31')
    expect(fact(s, '10:32', 'x')?.end).toBeNull()
    expect(questions(s, '10:32').find((q) => q.block === 'x')?.kind).toBe('next')
  })
})

describe('D1041, D1045 – elastyczny „Zaczyna i kończy się sam”', () => {
  const auto = (o: { autoStart?: boolean } = {}) => block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true, ...o })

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

  it('„tak” zaczęty kliknięciem przed swoją godziną: kończy się według planu (od startu), bez „Dalej?”', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    click(s, '09:55', { a: 'start', block: 'b' })
    sweep(s, '09:56', '10:40')
    expect(s.state('10:41').facts.autos.some((a) => a.block === 'b' && a.k === 'block.start')).toBe(false)
    expect(fact(s, '10:41', 'b')).toMatchObject({ start: '09:55', end: '10:25', rule: SELF_END_RULE })
  })

  it('„Cofnij” końca według planu (autoEnd): blok biegnie dalej i pyta „Dalej?” (D1044)', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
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
  it('stały „nie” (D1083): czeka na „Zacznij” jak sesja; zaczęty nie kończy się według planu – pyta „Dalej?”', () => {
    const s = day([block({ id: 'w', cat: 'inne', at: '10:00', min: 60, fixed: true, autoStart: false })])
    sweep(s, '09:58', '10:10')
    expect(fact(s, '10:11', 'w')).toBeNull()
    expect(timerNow(s.state('10:11')).waiting.map((b) => b.id)).toEqual(['w'])
    click(s, '10:12', { a: 'start', block: 'w' })
    sweep(s, '10:13', '11:12')
    expect(fact(s, '11:13', 'w')?.end).toBeNull()
    expect(questions(s, '11:13').find((x) => x.block === 'w')?.kind).toBe('next')
  })

  it('stały „nie”: bez końca według planu – „Dalej?”, „Przedłuż” później niż 30 min po końcu – biegnie dalej', () => {
    const s = day([block({ id: 'w', cat: 'inne', at: '10:00', min: 60, fixed: true, autoStart: false })])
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

  it('sesja „tak”: zaczyna się sama o początku okna (jak blok stały)', () => {
    const s = day([block({ id: 's', cat: 'sesja', at: '10:00', min: 60, fixed: true, autoStart: true })])
    sweep(s, '09:58', '11:02')
    expect(fact(s, '11:03', 's')).toMatchObject({ start: '10:00', end: '11:00', rule: 'plan' })
  })
})

describe('D1043 – „nie” ustawione wyłącza samoczynne reguły rodzaju bloku', () => {
  it('bez komputera z godziną (D475): „nie” – nie zaczyna się przy nieobecności', () => {
    const away = (o: { autoStart?: boolean } = {}) => {
      const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, ...o })]).gap('12:01', '12:20')
      sweep(s, '11:58', '12:25')
      return fact(s, '12:26', 'm')?.start ?? null
    }
    expect(away()).toBe('12:01')
    expect(away({ autoStart: false })).toBeNull()
  })

  it('elastyczny obok stałego (D701): „nie” – zamiast fixedBeside pyta „Dalej?” w tle', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 90, autoStart: false }), block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 90, fixed: true })], { settings: { categories: { inne: { autoStart: false } } } })
    click(s, '09:00', { a: 'start', block: 'a' })
    sweep(s, '09:01', '10:32')
    expect(fact(s, '10:33', 'a')?.end).toBeNull()
    expect(questions(s, '10:33').find((x) => x.block === 'a')).toMatchObject({ kind: 'next', behind: true })
  })
})

describe('D1043 – grupa równoległa i regeneracja przy komputerze', () => {
  const beside = (b: PlanBlock, root: string): PlanBlock => ({ ...b, alongside: root })

  it('blok grupy w tle (D499): domyślnie groupPlan; „nie” – pyta „Dalej?” w tle', () => {
    const run = (o: { autoStart?: boolean } = {}) => {
      const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30, ...o }), 'a')])
      click(s, '08:00', { a: 'start', block: 'a' })
      sweep(s, '08:01', '08:31')
      return s
    }
    expect(fact(run(), '08:32', 'c')).toMatchObject({ end: '08:30', rule: 'groupPlan' })
    const off = run({ autoStart: false })
    expect(fact(off, '08:32', 'c')?.end).toBeNull()
    expect(questions(off, '08:32').find((q) => q.block === 'c')).toMatchObject({ kind: 'next', behind: true, answers: [{ id: 'finish' }, { id: 'extend' }] })
  })

  it('elastyczny członek grupy z „Zaczyna i kończy się sam”: zaczyna całą grupę o swojej godzinie', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60, autoStart: true }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30 }), 'a')])
    sweep(s, '07:58', '08:01')
    expect(running(s, '08:02')).toEqual({ fg: 'a', bg: ['c'] })
  })

  it('regeneracja przy komputerze (D667): domyślnie kończy się sama; „nie” – „Dalej?” jak przed 1.39', () => {
    const run = (o: { autoStart?: boolean } = {}) => {
      const s = day([block({ id: 'r', cat: 'regeneracja', variant: 'gra', at: '14:00', min: 30, ...o })])
      click(s, '14:00', { a: 'start', block: 'r' })
      const t = s.at('14:30')
      const ctx = s.contextAt(t)
      const state = s.stateAt(t)
      s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t, present: () => true }), t)
      return s
    }
    expect(fact(run(), '14:31', 'r')).toMatchObject({ end: '14:30', rule: 'regenPlan' })
    const off = run({ autoStart: false })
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

describe('D1043 – pola idą z każdą kopią bloku (T6000, T6001)', () => {
  it('blok wersji szablonu → blok dnia; wpis sesji szablonu → blok sesji; wystąpienie serii → blok dnia', () => {
    const version = { from: '2026-10-01', blocks: [planBlock({ id: 'x', categoryId: 'inne', startMin: lm('10:00'), durationMin: 30, autoStart: true }), planBlock({ id: 'y', categoryId: 'inne', startMin: lm('11:00'), durationMin: 30 })], budgetMin: null, maxMin: null }
    const [x, y] = templateDayBlocks('t', version, DATE, () => null)
    expect(x!.autoStart).toBe(true)
    expect('autoStart' in y!).toBe(false)
    const def = new Scenario({ date: DATE, plan: [] }).settings.sessions.find((s) => s.id === 'ny')!
    const session = sessionBlock({ ...def, block: { categoryId: 'sesja', autoStart: false, autoEnd: false } } as never, DATE, [])!
    expect(session.autoStart).toBe(false)
    // A session's entry of 1.64–1.68 with „Kończy się sam: nie” alone (T6250).
    expect(sessionBlock({ ...def, block: { categoryId: 'sesja', autoEnd: false } } as never, DATE, [])!.autoStart).toBe(false)
    const occurrence = occurrenceBlock({ root: 'r' }, seriesBlockOf({ ...planBlock({ id: 'z', categoryId: 'inne', durationMin: 30, autoStart: false }), startMin: lm('12:00') }), DATE)
    expect(occurrence.autoStart).toBe(false)
  })

  it('zaczęty blok zdjęty potem z planu kończy się dalej sam według własnego „Zaczyna i kończy się sam” (start zapisał pole i jego lustro, T6251)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    click(s, '10:00', { a: 'start', block: 'a' })
    expect(s.state('10:01').facts.blocks.get('a')!.planned).toMatchObject({ autoStart: true })
    ;(s.opts as { plan: PlanBlock[] }).plan = []
    sweep(s, '10:01', '10:31')
    expect(fact(s, '10:32', 'a')).toMatchObject({ end: '10:30', rule: SELF_END_RULE })
  })
})

/** One pass of the leader at instant `t` (ms; gate = now), with `hold` – the blocks whose „Przedłuż” waits for its second click. */
function leaderAt(s: Scenario, t: number, hold?: ReadonlySet<string>): AutoEvent[] {
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  const inp = { ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: t, ...(hold ? { hold } : {}) }
  const out = autoActions(inp)
  s.write([...selfEndSeenMarks(inp), ...out], t)
  return out
}

describe('D1053 – elastyczny blok w tle bez „Zaczyna i kończy się sam” pyta „Dalej?” po planowanym końcu', () => {
  const plan = () => [block({ id: 'a', cat: 'inne', at: '09:00', min: 180 }), block({ id: 'b', cat: 'inne', at: '09:30', min: 30, bg: true })]

  it('zaplanowany w tle: „<nazwa> – Dalej? · Skończyłem · Przedłuż +15”, bez odpowiedzi koniec po dwóch pytaniach', () => {
    const s = day(plan())
    click(s, '09:00', { a: 'start', block: 'a' })
    click(s, '09:30', { a: 'start', block: 'b' })
    sweep(s, '09:31', '10:00')
    expect(running(s, '10:01')).toEqual({ fg: 'a', bg: ['b'] })
    const q = questions(s, '10:01').find((x) => x.block === 'b')
    expect(q).toMatchObject({ kind: 'next', behind: true, answers: [{ id: 'finish', label: 'Skończyłem' }, { id: 'extend', label: 'Przedłuż +15' }] })
    s.seen(q!.id, '10:01')
    sweep(s, '10:01', '11:10', 2)
    expect(fact(s, '11:11', 'b')).toMatchObject({ end: '10:01', rule: 'twoQuestions', bg: true })
    expect(running(s, '11:11')).toEqual({ fg: 'a', bg: [] })
  })

  it('wysłany do tła kliknięciem: tak samo', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 180 }), block({ id: 'b', cat: 'inne', at: '09:30', min: 30 })])
    click(s, '09:30', { a: 'start', block: 'b' })
    // Sent behind (`block.fg` – „Do tła”), another block begun in front.
    s.fg('b', true, '09:31')
    click(s, '09:32', { a: 'start', block: 'a' })
    expect(running(s, '09:33')).toEqual({ fg: 'a', bg: ['b'] })
    sweep(s, '09:33', '10:01')
    expect(running(s, '10:02').bg).toContain('b')
    expect(questions(s, '10:02').find((x) => x.block === 'b')).toMatchObject({ kind: 'next', behind: true })
  })

  it('starszy log (start zapisany przez wersję < 30): jak dotąd – bez pytań, biegnie dalej', () => {
    const s = day(plan(), { v: 29 })
    click(s, '09:00', { a: 'start', block: 'a' })
    click(s, '09:30', { a: 'start', block: 'b' })
    sweep(s, '09:31', '10:30', 2)
    expect(questions(s, '10:31').some((x) => x.block === 'b')).toBe(false)
    expect(fact(s, '10:31', 'b')?.end).toBeNull()
  })
})

describe('przegląd r1 – reguły końca i startu (T6002–T6012)', () => {
  it('#1 „Cofnij” końca autoEnd, pauza przez blok stały, wznowiony po planowanym końcu: pyta „Dalej?” i kończy się (nie biegnie do północy)', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'zajecia-zdalne', at: '11:00', min: 60, fixed: true })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:31')
    click(s, '10:32', { a: 'undo', target: autoEnd(s, '10:32', 'b')!.id })
    sweep(s, '10:33', '12:12', 3)
    expect(fact(s, '12:13', 'w')?.end).not.toBeNull()
    expect(click(s, '12:30', { a: 'start', block: 'b' }).ok).toBe(true)
    sweep(s, '12:31', '12:33')
    const q = questions(s, '12:33').find((x) => x.block === 'b')
    expect(q?.kind).toBe('next')
    s.seen(q!.id, '12:33')
    sweep(s, '12:33', '13:40', 2)
    expect(fact(s, '13:41', 'b')).toMatchObject({ rule: 'twoQuestions' })
  })

  it('#2 regeneracja przy komputerze zaczęta sama w tle (D1045): kończy się sama o planowanym końcu', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '14:00', min: 120 }), block({ id: 'r', cat: 'regeneracja', variant: 'gra', at: '14:30', min: 30, autoStart: true })])
    click(s, '14:00', { a: 'start', block: 'a' })
    sweep(s, '14:29', '15:01')
    expect(fact(s, '15:02', 'r')).toMatchObject({ start: '14:30', end: '15:00', rule: SELF_END_RULE, bg: true })
  })

  it('#3 blok bez komputera w tle („Kolacja” obok „Obiadu”) po „Cofnij” końca: kończy się przy powrocie', () => {
    const s = day([block({ id: 'o', cat: 'posilek', at: '12:00', min: 60 }), block({ id: 'k', cat: 'posilek', at: '12:30', min: 30, autoStart: true })])
    click(s, '12:00', { a: 'start', block: 'o' })
    sweep(s, '12:29', '13:00')
    expect(fact(s, '13:01', 'k')).toMatchObject({ start: '12:30', end: '13:00', rule: SELF_END_RULE, bg: true })
    click(s, '13:02', { a: 'undo', target: autoEnd(s, '13:02', 'k')!.id })
    expect(running(s, '13:03').bg).toContain('k')
    s.gap('13:03', '13:30')
    sweep(s, '13:03', '13:40')
    expect(fact(s, '13:41', 'k')).toMatchObject({ end: '13:30', rule: 'firstUse' })
  })

  it('#4 koniec progiem bezczynności bloku w tle nie cofa się do wcześniejszej nieobecności (przed planowanym końcem)', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '09:00', min: 240 }), block({ id: 'w', cat: 'analiza', at: '09:30', min: 60, bg: true })])
    click(s, '09:00', { a: 'start', block: 'a' })
    click(s, '09:30', { a: 'start', block: 'w' })
    // An absence through the question's threshold (30 min) back before its planned end (10:30), then none from 10:35.
    s.gap('09:35', '10:10')
    s.gap('10:35', null)
    sweep(s, '09:31', '12:00', 2)
    const f = fact(s, '12:01', 'w')
    expect(f?.rule).toBe('idle')
    expect(f!.end).toBe('10:35')
  })

  it('#6 koniec według planu z przodu w chwili zera odliczania (sekundy kliknięcia) – „jednym ciągiem” go nie przegrywa', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true }), block({ id: 'n', cat: 'inne', at: '10:30', min: 30 })], { settings: { deskChain: true } })
    const t0 = s.at('10:00') + 20_000
    const r0 = timerAction(s.contextAt(t0), s.stateAt(t0), { a: 'start', block: 'b' }, t0)
    if (r0.ok) s.write(r0.events, t0)
    const early = leaderAt(s, s.at('10:30') + 5_000)
    expect(early.some((e) => e.k === 'block.end')).toBe(false)
    const out = leaderAt(s, s.at('10:30') + 20_000)
    expect(out.map((e) => `${e.k} ${String(e.block)} ${e.autoRule}`)).toEqual(['block.end b deskChain', 'block.start n deskChain'])
  })

  it('#7 „Przedłuż” czeka na drugie kliknięcie (hold): bez końca według planu', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:29')
    expect(leaderAt(s, s.at('10:31'), new Set(['b'])).some((e) => e.k === 'block.end')).toBe(false)
    expect(leaderAt(s, s.at('10:32')).some((e) => e.k === 'block.end' && e.block === 'b')).toBe(true)
  })

  it('#8 praca po zatwierdzonej granicy: „Zaczyna i kończy się sam” czeka na „Zacznij” (koszt do potwierdzenia)', () => {
    const s = day([block({ id: 'w', cat: 'inne', at: '11:00', min: 30, autoStart: true })])
    s.approve('10:00', '08:00')
    sweep(s, '10:58', '11:05')
    expect(fact(s, '11:06', 'w')).toBeNull()
  })

  it('#9 „Zaczyna i kończy się sam” włączony po planowanym końcu biegnącego bloku: koniec nie wcześniej niż wtedy', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30 })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:39')
    expect(fact(s, '10:40', 'b')?.end).toBeNull()
    ;(s.opts as { plan: PlanBlock[] }).plan = [block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })]
    sweep(s, '10:40', '10:45')
    expect(fact(s, '10:46', 'b')).toMatchObject({ end: '10:40', rule: SELF_END_RULE })
  })

  it('#10 start samoczynny w czasie zakończonej prośby: od jej końca', () => {
    const s = day([block({ id: 'b', cat: 'inne', at: '10:00', min: 30, autoStart: true })])
    s.request('rq', '09:55', '10:10')
    sweep(s, '10:11', '10:13')
    expect(fact(s, '10:14', 'b')?.start).toBe('10:10')
  })
})

describe('D1054 – zapowiedź i „Nie zaczynaj” każdego startu samoczynnego (T6013–T6015)', () => {
  const beside = (b: PlanBlock, root: string, min = 0): PlanBlock => ({ ...b, alongside: root, ...(min > 0 ? { besideOf: root, besideMin: min } : {}) })
  const skip = (s: Scenario, time: string, id: string) => click(s, time, { a: 'mark', question: selfStartLineId(DATE, id), answer: SELF_START_SKIP })

  it('#5 bez komputera: „Nie zaczynaj” – nie zaczyna się też przy nieobecności (awayStart)', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    skip(s, '11:57', 'm')
    s.gap('12:01', '12:25')
    sweep(s, '11:58', '12:25')
    expect(fact(s, '12:26', 'm')).toBeNull()
  })

  it('#5 obok biegnącej grupy (besideStart): „Nie zaczynaj” – czeka na „Zacznij”; zapowiedź 5 min przed jego godziną', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30 }), 'a', 15)])
    click(s, '08:00', { a: 'start', block: 'a' })
    expect(selfStartNotices(s.state('08:09'), s.at('08:09'), s.events)).toEqual([])
    expect(selfStartNotices(s.state('08:10'), s.at('08:10'), s.events)).toEqual([{ block: 'c', at: s.at('08:15'), skipped: false }])
    skip(s, '08:11', 'c')
    expect(selfStartNotices(s.state('08:12'), s.at('08:12'), s.events)).toEqual([{ block: 'c', at: s.at('08:15'), skipped: true }])
    sweep(s, '08:12', '08:20')
    expect(fact(s, '08:21', 'c')).toBeNull()
  })

  it('start grupy (groupStart): zapowiedź reszty grupy bloku, który zacznie się sam; „Nie zaczynaj” jednego – grupa bez niego', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60, autoStart: true }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30 }), 'a'), beside(block({ id: 'd', cat: 'inne', at: '08:00', min: 30 }), 'a')])
    expect(selfStartNotices(s.state('07:56'), s.at('07:56'), s.events).map((n) => n.block)).toEqual(['a', 'c', 'd'])
    skip(s, '07:57', 'd')
    expect(selfStartNotices(s.state('07:58'), s.at('07:58'), s.events).find((n) => n.block === 'd')).toEqual({ block: 'd', at: s.at('08:00'), skipped: true })
    sweep(s, '07:58', '08:02')
    expect(running(s, '08:03')).toEqual({ fg: 'a', bg: ['c'] })
    // Its own „Zacznij” later still begins it.
    expect(click(s, '08:05', { a: 'start', block: 'd' }).ok).toBe(true)
  })

  it('pasek: linia zapowiedzi bloku grupy i bloku obok grupy (ten sam identyfikator i „Nie zaczynaj”)', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60, autoStart: true }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30 }), 'a')])
    const t = s.at('07:56')
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const v = engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: () => 'X', care: { waterOn: false, waterEveryMin: 45, breakAfterMin: 90, solitudeAfterMin: 30 }, modePrefs: { sessionMode: true, classMode: true }, pending: null })
    expect(v.lines.find((l) => l.id === selfStartLineId(DATE, 'c'))).toMatchObject({ text: 'X – zacznie się sam o 08:00', actions: [{ id: SELF_START_SKIP, label: 'Nie zaczynaj' }] })
  })
})

describe('przegląd r1 #11 – start „Zaczyna i kończy się sam” bez komputera to start sam (T6012)', () => {
  it('dojazd zaczęty sam kończy się przy wcześniejszym powrocie (jak awayStart)', () => {
    const s = day([block({ id: 'k', cat: 'dojazd', variant: 'dojazd', at: '08:00', min: 30, autoStart: true })])
    s.gap('07:55', '08:20')
    sweep(s, '07:58', '08:32')
    expect(fact(s, '08:33', 'k')).toMatchObject({ start: '08:00', end: '08:20', rule: 'firstUse' })
  })

  it('praca bez komputera zaczęta sama nie zatwierdza granicy (T1149); zatwierdza ją pierwsza praca przy komputerze', () => {
    const s = day([block({ id: 'k', cat: 'dojazd', variant: 'dojazd', at: '08:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'inne', at: '09:00', min: 60 })])
    s.gap('07:55', '08:40')
    sweep(s, '07:58', '08:58', 2)
    click(s, '09:00', { a: 'start', block: 'w' })
    sweep(s, '09:00', '09:04')
    const st = s.state('09:05')
    expect(hhmm(st, st.boundary.approvedAt)).toBe('09:00')
  })
})

describe('„Wstałeś później?” – start „Zaczyna i kończy się sam” bez komputera we śnie (T6017)', () => {
  it('posiłek zaczęty sam o 07:30, gdy spałeś: „Tak” przesuwa go z „Cofnij” startu (jak awayStart, T1150)', () => {
    const plan = [block({ id: 'ru', cat: 'rutyny', at: '06:00', min: 45 }), block({ id: 'po', cat: 'posilek', at: '07:30', min: 30, autoStart: true })]
    const s = new Scenario({ date: DATE, plan }).observe('05:00', null).gap('05:00', '09:20')
    sweep(s, '05:58', '08:10', 2)
    const start = (id: string) => s.state('09:22').facts.autos.find((a) => a.k === 'block.start' && a.block === id && !s.state('09:22').facts.undone.has(a.id))
    expect(start('po')?.rule).toBe(SELF_START_RULE)
    expect(click(s, '09:25', { a: 'undo', target: start('ru')!.id }).ok).toBe(true)
    const moved = plan.map((b) => (b.id === 'ru' ? { ...b, startMin: lm('09:30') } : b))
    const ctx = s.contextAt(s.at('09:30'), { plan: moved })
    const lw = detectLateWake(ctx, computeDay(ctx), null)!
    expect(lw.shifts.find((x) => x.block.id === 'po')).toMatchObject({ undo: start('po')!.id })
  })
})

describe('przegląd r2 – reguły końca i zapowiedzi (T6019)', () => {
  const beside = (b: PlanBlock, root: string, min = 0): PlanBlock => ({ ...b, alongside: root, ...(min > 0 ? { besideOf: root, besideMin: min } : {}) })

  it('#1 blok stały z przodu przeniesiony w tło 5 min po planowanym końcu (w 10 min bez reakcji): kończy się o planowanym końcu, jak w 1.63', () => {
    const s = day([block({ id: 'F', cat: 'inne', at: '10:00', min: 60, fixed: true }), block({ id: 'b', cat: 'inne', at: '11:00', min: 60 })])
    sweep(s, '09:58', '11:04')
    expect(running(s, '11:04').fg).toBe('F')
    expect(click(s, '11:05', { a: 'start', block: 'b' }).ok).toBe(true)
    expect(running(s, '11:05')).toEqual({ fg: 'b', bg: ['F'] })
    sweep(s, '11:05', '11:08')
    // Its end at the planned end (its run behind began at the click – the minutes before it in front stay, as in 1.63).
    const end = autoEnd(s, '11:09', 'F')
    expect([end?.rule, hhmm(s.state('11:09'), end?.at ?? null)]).toEqual(['plan', '11:00'])
    expect(fact(s, '11:09', 'F')).toMatchObject({ end: '11:05', rule: 'plan' })
  })

  it('#2 bierny blok wznowiony po planowanym końcu („Cofnij” końca, pauza przez blok stały): pyta „Dalej?” od wznowienia, nie kończy się od razu', () => {
    const s = day([block({ id: 'b', cat: 'zajecia-zdalne', at: '10:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'inne', at: '11:00', min: 60, fixed: true })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:31')
    click(s, '10:32', { a: 'undo', target: autoEnd(s, '10:32', 'b')!.id })
    sweep(s, '10:33', '12:12', 3)
    expect(fact(s, '12:13', 'w')?.end).not.toBeNull()
    expect(click(s, '12:30', { a: 'start', block: 'b' }).ok).toBe(true)
    sweep(s, '12:31', '12:40')
    expect(running(s, '12:41').fg).toBe('b')
    expect(questions(s, '12:41').filter((x) => x.block === 'b').map((x) => [x.kind, x.askedAt])).toEqual([['next', s.at('12:30')]])
  })

  it('#2 sprawy bez komputera wznowione po planowanym końcu („Cofnij” końca, pauza przez blok stały): kończy je powrót po wznowieniu, nie powrót sprzed niego', () => {
    const s = day([block({ id: 'm', cat: 'sprawy', at: '10:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'inne', at: '11:00', min: 60, fixed: true })])
    click(s, '10:00', { a: 'start', block: 'm' })
    s.gap('10:01', '10:40')
    sweep(s, '10:01', '10:31')
    click(s, '10:41', { a: 'undo', target: autoEnd(s, '10:41', 'm')!.id })
    sweep(s, '10:42', '12:12', 3)
    expect(fact(s, '12:13', 'w')?.end).not.toBeNull()
    expect(click(s, '12:30', { a: 'start', block: 'm' }).ok).toBe(true)
    s.gap('12:31', '13:10')
    sweep(s, '12:31', '13:15')
    expect(fact(s, '13:16', 'm')).toMatchObject({ end: '13:10', rule: 'firstUse' })
  })

  it('#3 (T6069) „Zaczyna i kończy się sam” bloku stałego włączony przed planowanym końcem: koniec o planowanym końcu, nie po 10 min bez reakcji', () => {
    const s = day([block({ id: 'F', cat: 'inne', at: '10:00', min: 30, fixed: true, autoStart: false })])
    click(s, '10:00', { a: 'start', block: 'F' })
    sweep(s, '10:01', '10:09')
    expect(running(s, '10:09').fg).toBe('F')
    ;(s.opts as { plan: PlanBlock[] }).plan = [block({ id: 'F', cat: 'inne', at: '10:00', min: 30, fixed: true, autoStart: true })]
    sweep(s, '10:10', '10:45')
    expect(fact(s, '10:46', 'F')).toMatchObject({ end: '10:30', rule: 'fixedNoReaction' })
  })

  it('#3 (T6069) „Zaczyna i kończy się sam” włączony przed planowanym końcem, komputer uśpiony przez koniec: koniec o planowanym końcu, nie przy wybudzeniu', () => {
    // At the computer, no work (no absence ends it, D256).
    const s = day([block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '10:00', min: 30 })])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:09')
    ;(s.opts as { plan: PlanBlock[] }).plan = [block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '10:00', min: 30, autoStart: true })]
    sweep(s, '10:10', '10:20')
    s.write([{ dom: 'meta', k: 'observe.to', at: s.at('10:20'), why: 'suspend' }], s.at('10:20'), 'pca')
    s.write([{ dom: 'meta', k: 'observe.from', at: s.at('14:00'), why: 'wake' }], s.at('14:00'), 'pca')
    sweep(s, '14:00', '14:03')
    expect(fact(s, '14:04', 'b')).toMatchObject({ end: '10:30', rule: SELF_END_RULE })
  })

  it('#4 posiłek „jednym ciągiem” z „Zaczyna i kończy się sam”: w minucie planowanego końca wygrywa koniec według planu (sekundy kliknięcia)', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })], { settings: { awayChain: true } })
    const t0 = s.at('12:00') + 20_000
    const r0 = timerAction(s.contextAt(t0), s.stateAt(t0), { a: 'start', block: 'm' }, t0)
    if (r0.ok) s.write(r0.events, t0)
    s.gap('12:01', '13:00')
    sweep(s, '12:01', '12:29')
    expect(leaderAt(s, s.at('12:30') + 5_000).some((e) => e.k === 'block.end')).toBe(false)
    expect(leaderAt(s, s.at('12:30') + 25_000).map((e) => `${e.k} ${String(e.block)} ${e.autoRule}`)).toEqual([`block.end m ${SELF_END_RULE}`])
  })

  it('#4 „Cofnij” końca „jednym ciągiem” posiłku z „Zaczyna i kończy się sam”: „Zaczyna i kończy się sam” nie kończy go zaraz znowu', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })], { settings: { awayChain: true } })
    click(s, '12:00', { a: 'start', block: 'm' })
    s.gap('12:01', '13:00')
    sweep(s, '12:01', '12:29')
    // „Przedłuż” waits for its second click here (`hold`): no end by the plan – the chain ends it.
    const [end] = leaderAt(s, s.at('12:30') + 5_000, new Set(['m']))
    expect(end).toMatchObject({ k: 'block.end', autoRule: 'awayChain' })
    expect(click(s, '12:31', { a: 'undo', target: end!.id }).ok).toBe(true)
    expect(leaderAt(s, s.at('12:32')).some((e) => e.k === 'block.end')).toBe(false)
  })

  it('#5 zapowiedź bloku obok grupy, która już biegnie: godzina od startu grupy, nie z planu', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), beside(block({ id: 'c', cat: 'inne', at: '08:00', min: 30, autoStart: true }), 'a', 15)])
    click(s, '08:12', { a: 'start', block: 'a' })
    expect(selfStartNotices(s.state('08:13'), s.at('08:13'), s.events)).toEqual([])
    expect(selfStartNotices(s.state('08:23'), s.at('08:23'), s.events)).toEqual([{ block: 'c', at: s.at('08:27'), skipped: false }])
  })

  it('#6 „Zacznij” bloku grupy, której blok ma „Nie zaczynaj”: bez pytania o koszt tego bloku', () => {
    const s = day([block({ id: 'a', cat: 'posilek', at: '11:00', min: 30 }), beside(block({ id: 'c', cat: 'inne', at: '11:00', min: 30 }), 'a')])
    s.approve('10:00', '08:00')
    expect(click(s, '10:50', { a: 'mark', question: selfStartLineId(DATE, 'c'), answer: SELF_START_SKIP }).ok).toBe(true)
    const r = click(s, '11:00', { a: 'start', block: 'a' })
    expect(r.ok).toBe(true)
    expect(running(s, '11:01')).toEqual({ fg: 'a', bg: [] })
  })
})

describe('„jednym ciągiem” z „Zaczyna i kończy się sam” i zapowiedź (T6041, T6060–T6062)', () => {
  const beside = (b: PlanBlock, root: string, min = 0): PlanBlock => ({ ...b, alongside: root, ...(min > 0 ? { besideOf: root, besideMin: min } : {}) })
  const chainDay = () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'regeneracja', at: '12:30', min: 60 })], { settings: { awayChain: true } })
    s.gap('11:50', '14:00')
    return s
  }
  it('T6041 „jednym ciągiem”: koniec „Zaczyna i kończy się sam” bloku poza komputerem zaczyna następny od razu, jak koniec „jednym ciągiem”', () => {
    const s = chainDay()
    const log = sweep(s, '11:55', '12:45')
    // D1083: it starts by itself at its hour too (before D1083 „Kończy się sam” alone – the absence's start at 12:10).
    expect(log.filter((l) => !l.includes('boundary'))).toEqual([`12:00 block.start m ${SELF_START_RULE}`, `12:30 block.end m ${SELF_END_RULE}`, '12:32 block.start w awayStart'])
    expect(fact(s, '12:46', 'w')?.start).toBe('12:30')
    // D555, T1965 (decision 13.12): as after the chain's own end – no question after the return.
    expect(questions(s, '14:01').filter((q) => q.kind === 'return' && q.block === 'm')).toEqual([])
  })

  it('T6061 „Cofnij” końca „Zaczyna i kończy się sam”, który otworzył ciąg: blok zaczęty po nim wraca z nim (T1970)', () => {
    const s = chainDay()
    sweep(s, '11:55', '12:45')
    const end = autoEnd(s, '12:46', 'm')!
    const next = s.state('12:46').facts.autos.find((a) => a.k === 'block.start' && a.block === 'w')!
    const r = click(s, '12:46', { a: 'undo', target: end.id })
    expect(r.ok && r.events.map((e) => (e as { target?: string }).target)).toEqual(expect.arrayContaining([end.id, next.id]))
  })

  it('T6060 koniec „Zaczyna i kończy się sam” bloku poza komputerem w tle nie jest końcem ciągu: następny czeka swoje 10 min', () => {
    const s = day(
      [block({ id: 'a', cat: 'inne', at: '12:00', min: 60, autoStart: true }), block({ id: 'k', cat: 'posilek', at: '12:30', min: 30, autoStart: true }), block({ id: 'w', cat: 'regeneracja', at: '13:00', min: 60 })],
      { settings: { awayChain: true } }
    )
    click(s, '12:00', { a: 'start', block: 'a' })
    s.gap('13:00', '14:00')
    const log = sweep(s, '12:01', '13:15').filter((l) => l.includes(' w '))
    expect(log).toEqual(['13:10 block.start w awayStart'])
  })

  it('T6062 grupa zaczęta przed oknem jej bloku stałego: zapowiedź bloku stałego zostaje (zaczyna się o swojej godzinie, T1209)', () => {
    const s = day([block({ id: 'a', cat: 'analiza', at: '08:00', min: 120 }), beside(block({ id: 'F', cat: 'inne', at: '08:00', min: 30, fixed: true }), 'a')])
    click(s, '07:40', { a: 'start', block: 'a' })
    expect(running(s, '07:41').bg).toEqual([])
    expect(selfStartNotices(s.state('07:56'), s.at('07:56'), s.events)).toEqual([{ block: 'F', at: s.at('08:00'), skipped: false }])
    sweep(s, '07:57', '08:01')
    expect(running(s, '08:02').bg).toEqual(['F'])
  })
})

describe('ponowna ocena końca „Zaczyna i kończy się sam” bez komputera (T6063)', () => {
  it('log innego komputera pokazuje wcześniejszy powrót: koniec „Zaczyna i kończy się sam” ustępuje końcowi przy powrocie, jak koniec „jednym ciągiem”', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    s.gap('11:50', '14:00')
    sweep(s, '11:55', '12:33')
    expect(fact(s, '12:34', 'm')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
    // The other computer's log comes later: you used it at 12:20.
    s.observe('12:20', '12:21', 'pcb').using('12:20', '12:21', 'pcb')
    const out = sweep(s, '12:34', '12:36')
    expect(out).toEqual(['12:34 undo  revalidate', '12:34 block.end m firstUse'])
    expect(fact(s, '12:37', 'm')).toMatchObject({ end: '12:20', rule: 'firstUse' })
  })

  it('bez wcześniejszego powrotu koniec „Zaczyna i kończy się sam” zostaje (późniejszy powrót niczego nie przesuwa)', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    s.gap('11:50', '14:00')
    sweep(s, '11:55', '12:33')
    s.observe('12:40', '12:41', 'pcb').using('12:40', '12:41', 'pcb')
    expect(sweep(s, '12:34', '12:45')).toEqual([])
    expect(fact(s, '12:46', 'm')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
  })
})

describe('przegląd r4 – „Zaczyna i kończy się sam” włączony po starcie, ponowna ocena i ciąg (T6064–T6069)', () => {
  it('T6064, T6074 bramka: koniec włączony po terminie nigdy za bramką (przebieg o 10:50 z bramką 10:40 – koniec 10:40)', () => {
    const b = block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '10:00', min: 30 })
    const s = day([b])
    click(s, '10:00', { a: 'start', block: 'b' })
    // The pass at 10:35 saw it past its planned end (and the sync's latency, T6076) with „Zaczyna i kończy się sam” off; switched on at 10:37.
    sweep(s, '10:01', '10:36')
    ;(s.opts as { plan: PlanBlock[] }).plan = [{ ...b, autoStart: true }]
    const t = s.at('10:50')
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    s.write(autoActions({ ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: s.at('10:40') }), t)
    expect(fact(s, '10:51', 'b')).toMatchObject({ end: '10:40', rule: SELF_END_RULE })
  })

  it('T6064 włączony przed startem bloku: koniec o planowanym końcu jak zawsze (nie przy przebiegu)', () => {
    const s = day([block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '10:00', min: 30, autoStart: true })])
    click(s, '10:00', { a: 'start', block: 'b' })
    s.write([{ dom: 'meta', k: 'observe.to', at: s.at('10:20'), why: 'suspend' }], s.at('10:20'), 'pca')
    s.write([{ dom: 'meta', k: 'observe.from', at: s.at('14:00'), why: 'wake' }], s.at('14:00'), 'pca')
    sweep(s, '10:01', '10:19')
    sweep(s, '14:00', '14:03')
    expect(fact(s, '14:04', 'b')).toMatchObject({ end: '10:30', rule: SELF_END_RULE })
  })

  it('T6065 koniec „Zaczyna i kończy się sam” cofnięty przez ponowną ocenę, potem „Cofnij” końca przy powrocie: blok kończy się znowu według planu (nie biegnie do północy)', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    s.gap('11:50', '14:00')
    sweep(s, '11:55', '12:33')
    s.observe('12:20', '12:21', 'pcb').using('12:20', '12:21', 'pcb')
    sweep(s, '12:34', '12:36')
    const use = s.state('12:37').facts.autos.find((a) => a.block === 'm' && a.rule === 'firstUse')!
    expect(fact(s, '12:37', 'm')).toMatchObject({ end: '12:20', rule: 'firstUse' })
    // „Cofnij” of the end at the return (you were not back): the end by the plan holds again – at its planned end, under its next id.
    expect(click(s, '12:37', { a: 'undo', target: use.id }).ok).toBe(true)
    expect(sweep(s, '12:37', '12:40')).toEqual([`12:37 block.end m ${SELF_END_RULE}`])
    sweep(s, '12:41', '14:30', 5)
    expect(fact(s, '14:31', 'm')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
  })

  it('T6066 „Cofnij” końca „Zaczyna i kończy się sam” bloku poza komputerem w tle: nie cofa bloku zaczętego potem samoczynnie (to nie był koniec ciągu)', () => {
    // As T6060: the meal began by itself beside the block in front, ends behind; the regeneration begins after its 10 min, ends at the return.
    const s = day(
      [block({ id: 'a', cat: 'inne', at: '12:00', min: 60, autoStart: true }), block({ id: 'k', cat: 'posilek', at: '12:30', min: 30, autoStart: true }), block({ id: 'w', cat: 'regeneracja', at: '13:00', min: 60 })],
      { settings: { awayChain: true } }
    )
    click(s, '12:00', { a: 'start', block: 'a' })
    s.gap('13:00', '13:50')
    const log = sweep(s, '12:01', '13:55').filter((l) => l.includes(' k ') || l.includes(' w '))
    expect(log).toEqual([`12:30 block.start k ${SELF_START_RULE}`, `13:00 block.end k ${SELF_END_RULE}`, '13:10 block.start w awayStart', '13:51 block.end w firstUse'])
    expect(fact(s, '13:56', 'k')).toMatchObject({ end: '13:00', bg: true })
    const end = autoEnd(s, '13:56', 'k')!
    const r = click(s, '13:56', { a: 'undo', target: end.id })
    expect(r.ok && r.events.map((e) => (e as { target?: string }).target)).toEqual([end.id])
  })

  it('T6067 ponowna ocena końca „Zaczyna i kończy się sam” bez komputera: wcześniejszy limit (bez pauz) go nie zastępuje – tylko powrót', () => {
    const s = day([block({ id: 'm', cat: 'sprawy', at: '10:00', min: 30, autoStart: true })])
    click(s, '10:00', { a: 'start', block: 'm' })
    // Paused 45 min, then resumed: its planned end 11:15 with the pause; the limit (start + 30 + 30 min, D259) 11:00.
    expect(click(s, '10:05', { a: 'pause' }).ok).toBe(true)
    expect(click(s, '10:50', { a: 'start', block: 'm' }).ok).toBe(true)
    expect(running(s, '10:51').fg).toBe('m')
    s.gap('10:51', '12:00')
    sweep(s, '10:51', '11:20')
    expect(fact(s, '11:21', 'm')).toMatchObject({ end: '11:15', rule: SELF_END_RULE })
    // The return at 12:00 – after the limit: the usual rules would say „limit” at 11:00; the end by the plan stays.
    expect(sweep(s, '11:21', '12:10').filter((l) => l.includes(' m ') || l.includes('revalidate'))).toEqual([])
    expect(fact(s, '12:11', 'm')).toMatchObject({ end: '11:15', rule: SELF_END_RULE })
  })

  it('T6068 „jednym ciągiem”: koniec „Zaczyna i kończy się sam” dojazdu nie zaczyna następnego od razu (jak jego koniec według planu, D553)', () => {
    const s = day([block({ id: 'd', cat: 'dojazd', variant: 'dojazd', at: '12:00', min: 30, autoStart: true }), block({ id: 'w', cat: 'regeneracja', at: '12:30', min: 60 })], {
      settings: { awayChain: true },
    })
    click(s, '12:00', { a: 'start', block: 'd' })
    s.gap('12:01', '14:00')
    const log = sweep(s, '12:01', '12:45').filter((l) => l.includes(' d ') || l.includes(' w '))
    expect(log).toEqual([`12:30 block.end d ${SELF_END_RULE}`, '12:40 block.start w awayStart'])
  })
})

describe('przegląd końcowy – koniec włączony po starcie, wyczerpane id, pytanie po powrocie (T6070, T6071, T6073)', () => {
  const beside = (b: PlanBlock, root: string, min = 0): PlanBlock => ({ ...b, alongside: root, ...(min > 0 ? { besideOf: root, besideMin: min } : {}) })
  /** One pass of the leader at `time` with its gate at `gateAt`. */
  const leaderGate = (s: Scenario, time: string, gateAt: string) => {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const inp = { ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: s.at(gateAt) }
    const out = autoActions(inp)
    s.write([...selfEndSeenMarks(inp), ...out], t)
    return out
  }
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const ritual = (s: Scenario, time: string) => {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const st = s.stateAt(t)
    return ritualRows(st, ritualActivity(ctx, st), ctx.gone)
  }
  const returnOf = (s: Scenario, time: string, id: string) => questions(s, time).filter((q) => q.kind === 'return' && q.block === id).map((q) => q.answers.map((a) => a.label))
  const awayRow = (s: Scenario, time: string, id: string) => ritual(s, time).filter((r) => r.kind === 'away' && (r as { block: string }).block === id).length

  it('T6070 blok obok grupy o godzinie między planowanym końcem a końcem włączonym po starcie: zaczyna się – grupa wtedy biegła', () => {
    const a = block({ id: 'a', cat: 'analiza', at: '10:00', min: 30 })
    const c = beside(block({ id: 'c', cat: 'inne', at: '10:00', min: 30, autoStart: true }), 'a', 40)
    const s = day([a, c])
    click(s, '10:00', { a: 'start', block: 'a' })
    // The pass at 10:35 saw it past its planned end (and the sync's latency, T6076) with „Zaczyna i kończy się sam” off (T6074); no leader's pass 10:37–10:44
    // (the leading handed over); „Zaczyna i kończy się sam” switched on at 10:42.
    sweep(s, '10:01', '10:36')
    ;(s.opts as { plan: PlanBlock[] }).plan = [{ ...a, autoStart: true }, c]
    const out = leaderGate(s, '10:45', '10:45')
    // The end at this pass (switched on late – T6074); the block beside begins at its hour 10:40, when the group still ran.
    expect(out.filter((e) => e.block === 'a' || e.block === 'c').map((e) => [e.k, e.block, e.at, e.autoRule])).toEqual([
      ['block.end', 'a', s.at('10:45'), SELF_END_RULE],
      ['block.start', 'c', s.at('10:40'), 'besideStart'],
    ])
  })

  it('T6071 wszystkie id końca „Zaczyna i kończy się sam” cofnięte: blok kończą zwykłe reguły bez komputera (nie biegnie do północy)', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    s.gap('11:50', '14:00')
    sweep(s, '11:55', '12:33')
    // Five times: another computer's log shows an earlier return (T6063), you take back the end at it (T6065) – each id of the end by the plan once
    // (after 12:10: the stretch that began it by itself stays without input, T1140).
    for (const [i, use] of ['12:12', '12:15', '12:18', '12:21', '12:24'].entries()) {
      const t = lm('12:40') + i * 5
      s.observe(use, clock(lm(use) + 1), 'pcb').using(use, clock(lm(use) + 1), 'pcb')
      sweep(s, clock(t), clock(t + 1))
      const end = s.state(clock(t + 2)).facts.autos.find((a) => a.block === 'm' && a.rule === 'firstUse' && !s.state(clock(t + 2)).facts.undone.has(a.id))!
      expect(hhmm(s.state(clock(t + 2)), end.at)).toBe(use)
      expect(click(s, clock(t + 2), { a: 'undo', target: end.id }).ok).toBe(true)
      sweep(s, clock(t + 2), clock(t + 4))
    }
    expect(fact(s, '13:05', 'm')?.end).toBeNull()
    // The return at 14:00, after its limit (start + 30 + 30 min, D259): the limit ends it.
    sweep(s, '13:05', '14:05', 5)
    expect(fact(s, '14:06', 'm')).toMatchObject({ end: '13:00', rule: 'limit' })
  })

  it('T6073 (D1057) koniec „Zaczyna i kończy się sam” bloku poza komputerem przy wyłączonym „jednym ciągiem”: bez pytania po powrocie i bez wiersza rytuału – w tle też', () => {
    const s = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })])
    s.gap('11:50', '14:00')
    sweep(s, '11:55', '12:33')
    expect(fact(s, '12:34', 'm')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
    expect(returnOf(s, '14:01', 'm')).toEqual([])
    expect(awayRow(s, '14:01', 'm')).toBe(0)
    // Behind (as T6060): the meal begun by itself beside the block in front ends behind.
    const b = day([block({ id: 'a', cat: 'inne', at: '12:00', min: 60, autoStart: true }), block({ id: 'k', cat: 'posilek', at: '12:30', min: 30, autoStart: true })])
    click(b, '12:00', { a: 'start', block: 'a' })
    b.gap('13:00', '14:00')
    sweep(b, '12:01', '13:05')
    expect(fact(b, '13:06', 'k')).toMatchObject({ end: '13:00', rule: SELF_END_RULE, bg: true })
    expect(returnOf(b, '14:01', 'k')).toEqual([])
    expect(awayRow(b, '14:01', 'k')).toBe(0)
    // „Jednym ciągiem” on (D1056, T6044): neither.
    const c = day([block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, autoStart: true })], { settings: { awayChain: true } })
    c.gap('11:50', '14:00')
    sweep(c, '11:55', '12:33')
    expect(returnOf(c, '14:01', 'm')).toEqual([])
    expect(awayRow(c, '14:01', 'm')).toBe(0)
  })

  it('T6073 dojazd z „Zaczyna i kończy się sam”: pytanie po powrocie i wiersz rytuału, jak jego koniec według planu (awayPlan, D553) – z „jednym ciągiem” i bez', () => {
    for (const awayChain of [false, true]) {
      const d = day([block({ id: 'd', cat: 'dojazd', variant: 'dojazd', at: '12:00', min: 30, autoStart: true })], { settings: { awayChain } })
      click(d, '12:00', { a: 'start', block: 'd' })
      d.gap('12:01', '14:00')
      sweep(d, '12:01', '12:33')
      expect(fact(d, '12:34', 'd')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
      expect(returnOf(d, '14:01', 'd')).toEqual([['Tak zostaje', 'Skończył się o …']])
      expect(awayRow(d, '14:01', 'd')).toBe(1)
    }
  })
})

describe('„Zaczyna i kończy się sam” włączony po starcie – tylko z przebiegu, który widział go wyłączonego po terminie (T6074)', () => {
  /** One pass of the leader at `time` with its gate at `gateAt`. */
  const leaderGate = (s: Scenario, time: string, gateAt: string) => {
    const t = s.at(time)
    const ctx = s.contextAt(t)
    const state = s.stateAt(t)
    const inp = { ctx, state, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, gate: s.at(gateAt) }
    const out = [...selfEndSeenMarks(inp), ...autoActions(inp)]
    s.write(out, t)
    return out
  }
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const atDesk = (on = false) => block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '10:00', min: 30, ...(on ? { autoStart: true } : {}) })

  it('włączony przed terminem, uśpienie przez koniec, pierwszy przebieg po ustaleniu (Settle) o 14:06: koniec o planowanym końcu, nie 14:06', () => {
    const s = day([atDesk()])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:08')
    ;(s.opts as { plan: PlanBlock[] }).plan = [atDesk(true)]
    sweep(s, '10:09', '10:19')
    s.write([{ dom: 'meta', k: 'observe.to', at: s.at('10:20'), why: 'suspend' }], s.at('10:20'), 'pca')
    s.write([{ dom: 'meta', k: 'observe.from', at: s.at('14:00'), why: 'resume' }], s.at('14:00'), 'pca')
    // Writes held until settled (≥ 3 min after OneDrive, 60 s of quiet): the leader's first pass at 14:06.
    sweep(s, '14:06', '14:08')
    expect(fact(s, '14:09', 'b')).toMatchObject({ end: '10:30', rule: SELF_END_RULE })
  })

  it('włączony przed terminem, bramka stoi na obecności drugiego komputera 10:25–10:35: koniec o planowanym końcu, nie 10:35', () => {
    const s = day([atDesk()])
    click(s, '10:00', { a: 'start', block: 'b' })
    sweep(s, '10:01', '10:08')
    ;(s.opts as { plan: PlanBlock[] }).plan = [atDesk(true)]
    sweep(s, '10:09', '10:24')
    for (let m = lm('10:25'); m < lm('10:35'); m++) leaderGate(s, clock(m), '10:25')
    leaderGate(s, '10:35', '10:35')
    expect(fact(s, '10:36', 'b')).toMatchObject({ end: '10:30', rule: SELF_END_RULE })
  })

  it('włączony na telefonie o 13:15 dla posiłku 12:00–12:30, komputery uśpione (prowadzi telefon): koniec 13:15 – czas po planowanym końcu zostaje', () => {
    const meal = (on = false) => block({ id: 'm', cat: 'posilek', at: '12:00', min: 30, ...(on ? { autoStart: true } : {}) })
    const s = day([meal()])
    click(s, '12:00', { a: 'start', block: 'm' })
    s.write([{ dom: 'meta', k: 'observe.to', at: s.at('12:05'), why: 'suspend' }], s.at('12:05'), 'pca')
    // The phone leads (it is never in the activity): its passes saw the meal past its planned end with „Zaczyna i kończy się sam” off.
    sweep(s, '12:06', '13:14')
    expect(fact(s, '13:15', 'm')?.end).toBeNull()
    ;(s.opts as { plan: PlanBlock[] }).plan = [meal(true)]
    sweep(s, '13:15', '13:17')
    expect(fact(s, '13:18', 'm')).toMatchObject({ end: '13:15', rule: SELF_END_RULE })
  })

  it('blok grupy w tle z „nie” zdjętym (groupPlan): przed terminem przy stojącej bramce – o planowanym końcu; po terminie – przy przebiegu', () => {
    const plan = (off: boolean) => [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), { ...block({ id: 'c', cat: 'inne', at: '08:00', min: 30, ...(off ? { autoStart: false } : {}) }), alongside: 'a' }]
    const before = day(plan(true))
    click(before, '08:00', { a: 'start', block: 'a' })
    sweep(before, '08:01', '08:19')
    ;(before.opts as { plan: PlanBlock[] }).plan = plan(false)
    sweep(before, '08:20', '08:24')
    for (let m = lm('08:25'); m < lm('08:35'); m++) leaderGate(before, clock(m), '08:25')
    leaderGate(before, '08:35', '08:35')
    expect(fact(before, '08:36', 'c')).toMatchObject({ end: '08:30', rule: 'groupPlan' })
    const after = day(plan(true))
    click(after, '08:00', { a: 'start', block: 'a' })
    sweep(after, '08:01', '08:39')
    ;(after.opts as { plan: PlanBlock[] }).plan = plan(false)
    sweep(after, '08:40', '08:42')
    expect(fact(after, '08:43', 'c')).toMatchObject({ end: '08:40', rule: 'groupPlan' })
  })
})

describe('„Zaczyna i kończy się sam” włączony na innym urządzeniu – zapas na synchronizację planu (T6076)', () => {
  const atDesk = (on = false) => block({ id: 'b', cat: 'sprawy', variant: 'przy-komputerze', at: '12:00', min: 30, ...(on ? { autoStart: true } : {}) })

  it('włączony na telefonie o 12:28, plik dnia dociera do prowadzącego o 12:33: koniec o planowanym końcu 12:30, nie 12:33', () => {
    const s = day([atDesk()])
    click(s, '12:00', { a: 'start', block: 'b' })
    // The leader's copy of the day's file still says „nie” up to 12:32.
    sweep(s, '12:01', '12:32')
    ;(s.opts as { plan: PlanBlock[] }).plan = [atDesk(true)]
    sweep(s, '12:33', '12:35')
    expect(fact(s, '12:36', 'b')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
  })

  it('domyślne „Zaczyna i kończy się sam” podkategorii zmienione w Ustawieniach na innym urządzeniu przed 12:30, dociera o 12:33: koniec 12:30', () => {
    const s = day([atDesk()])
    click(s, '12:00', { a: 'start', block: 'b' })
    sweep(s, '12:01', '12:32')
    const held = s as unknown as { snapshot: typeof s.snapshot }
    held.snapshot = { ...s.snapshot, settings: settingsFrom({ categories: { sprawy: { autoStart: true } } }, s.snapshot.settings) }
    sweep(s, '12:33', '12:35')
    expect(fact(s, '12:36', 'b')).toMatchObject({ end: '12:30', rule: SELF_END_RULE })
  })

  it('włączony 10 min po planowanym końcu (po zapasie): koniec przy przebiegu, który go widzi – czas po planowanym końcu zostaje', () => {
    const s = day([atDesk()])
    click(s, '12:00', { a: 'start', block: 'b' })
    sweep(s, '12:01', '12:39')
    ;(s.opts as { plan: PlanBlock[] }).plan = [atDesk(true)]
    sweep(s, '12:40', '12:42')
    expect(fact(s, '12:43', 'b')).toMatchObject({ end: '12:40', rule: SELF_END_RULE })
  })
})
