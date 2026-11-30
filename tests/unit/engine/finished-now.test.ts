/**
 * 1.39.0 „Skończyłem: <nazwa>” (D666, D668): every block running in front has the button in the bar's row (not only a session – it took the
 * session's „Skończyłem”), the name cut as in „Dalej: <nazwa>”; it ends that block now, done, before its planned end and after it, beginning
 * nothing and parking nothing – the time it frees is the known gap's line. 15 min past the planned end of the block in front the bar has a quiet
 * line „<nazwa> trwa dłużej niż plan · Skończyłem: <nazwa>” – never beside an open „Dalej?” (that one asks already).
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { computeDay } from '@shared/engine/day'
import { gapNow } from '@shared/engine/gaps'
import { ALREADY_OVER, SHOWN_PAUSED, timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { engineView, OVERRUN_LINE_MIN, overrunText } from '@shared/engineView'
import { finishedLabel, finishedLineText } from '@shared/widget'
import { block, Scenario } from './dsl'

const DATE = '2026-11-30'
const care = { waterOn: false, waterEveryMin: 45, breakAfterMin: 0, solitudeAfterMin: 0 }
const NAMES: Record<string, string> = { inne: 'Inne obowiązki', sesja: 'Sesja tradingowa', posilek: 'Posiłek', regeneracja: 'Regeneracja' }

function view(s: Scenario, time: string) {
  const t = s.at(time)
  const ctx = s.contextAt(t)
  const state = s.stateAt(t)
  return engineView({ ctx, state, energy: null, activity: activityOf(ctx.events, state.grid.start, t, 'pca'), now: t, name: (b) => NAMES[b.categoryId] ?? b.categoryId, care, modePrefs: { sessionMode: true, classMode: true }, pending: null })
}

function click(s: Scenario, time: string, act: TimerAction) {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  if (r.ok) s.write(r.events, t)
  return r
}

const flex = (id: string, at: string, min: number, cat = 'inne') => block({ id, cat, at, min, origin: 'user' })

describe('„Skończyłem: <nazwa>” w wierszu paska (D666)', () => {
  it('każdy blok na pierwszym planie – nie tylko sesja; bez bloku z przodu i w ciszy nocnej – nie', () => {
    const s = new Scenario({ date: DATE, plan: [flex('a', '10:00', 60), flex('b', '11:00', 60)] }).observe('07:00', null)
    expect(view(s, '09:50').buttons.finished).toBe(false)
    click(s, '10:00', { a: 'start', block: 'a' })
    expect(view(s, '10:20')).toMatchObject({ block: { name: 'Inne obowiązki' }, buttons: { finished: true, next: true } })
    expect(finishedLabel('Inne obowiązki')).toBe('Skończyłem: Inne obowiązki')
    expect(finishedLabel(null)).toBe('Skończyłem')
    expect(finishedLineText('Inne obowiązki')).toBe('Skończono: Inne obowiązki')
  })

  it('kończy blok z przodu przed planowanym końcem i po nim – zrobiony, nic nie zaczyna i nic nie parkuje', () => {
    const s = new Scenario({ date: DATE, plan: [flex('a', '10:00', 60), flex('b', '11:00', 60), flex('c', '12:00', 60)] }).observe('07:00', null)
    click(s, '10:00', { a: 'start', block: 'a' })
    expect(click(s, '10:30', { a: 'finish', block: 'a' }).ok).toBe(true)
    const st = s.stateAt(s.at('10:31'))
    expect(st.facts.blocks.get('a')).toMatchObject({ endedAt: st.facts.blocks.get('a')!.startedAt! + 30, done: true, finished: true })
    expect(timerNow(st).fg).toBeNull()
    for (const id of ['b', 'c']) expect(st.facts.blocks.get(id)?.startedAt ?? null, id).toBeNull()
    expect([...st.facts.blocks.values()].some((f) => f.parkedAt != null)).toBe(false)
    // After the planned end too (no „Dalej?” answered): the block ends at the click, done.
    click(s, '11:00', { a: 'start', block: 'b' })
    expect(click(s, '12:20', { a: 'finish', block: 'b' }).ok).toBe(true)
    const late = s.stateAt(s.at('12:21'))
    expect(late.facts.blocks.get('b')).toMatchObject({ done: true, finished: true })
    expect(late.facts.blocks.get('b')!.endedAt! - late.facts.blocks.get('b')!.startedAt!).toBe(80)
    expect(late.facts.blocks.get('c')?.startedAt ?? null).toBeNull()
  })

  it('zwolniony czas to znana linia luki („Luka 30 min” przed blokiem o swojej godzinie)', () => {
    const s = new Scenario({ date: DATE, plan: [flex('a', '10:00', 60), flex('b', '11:00', 60)] }).observe('07:00', null)
    click(s, '10:00', { a: 'start', block: 'a' })
    click(s, '10:30', { a: 'finish', block: 'a' })
    const t = s.at('10:30')
    const ctx = s.contextAt(t)
    expect(gapNow(ctx, computeDay(ctx))).toMatchObject({ block: 'b', minutes: 30 })
  })

  it('blok, który skończył się w międzyczasie albo stoi w pauzie, nie kończy się drugi raz – powód z kodem', () => {
    const s = new Scenario({ date: DATE, plan: [flex('a', '10:00', 60), flex('b', '11:00', 60)] }).observe('07:00', null)
    click(s, '10:00', { a: 'start', block: 'a' })
    click(s, '10:20', { a: 'finish', block: 'a' })
    expect(click(s, '10:21', { a: 'finish', block: 'a' })).toMatchObject({ ok: false, why: ALREADY_OVER, code: 'alreadyOver' })
    click(s, '11:00', { a: 'start', block: 'b' })
    click(s, '11:10', { a: 'pause' })
    expect(click(s, '11:11', { a: 'finish', block: 'b' })).toMatchObject({ ok: false, why: SHOWN_PAUSED, code: 'moved' })
  })
})

describe('cicha linia po 15 min przekroczenia (D668)', () => {
  it('blok z przodu bez „Dalej?” (posiłek): od 15 min po planowanym końcu „<nazwa> trwa dłużej niż plan · Skończyłem: <nazwa>”, bez kropki', () => {
    const s = new Scenario({ date: DATE, plan: [flex('m', '12:00', 30, 'posilek')] }).observe('07:00', null)
    click(s, '12:00', { a: 'start', block: 'm' })
    expect(OVERRUN_LINE_MIN).toBe(15)
    expect(view(s, '12:44').lines.find((l) => l.id === 'overrun:m')).toBeUndefined()
    const v = view(s, '12:45')
    expect(v.question).toBeNull()
    expect(v.lines.find((l) => l.id === 'overrun:m')).toEqual({ id: 'overrun:m', text: 'Posiłek trwa dłużej niż plan', actions: [{ id: 'finish', label: 'Skończyłem: Posiłek' }], dot: false })
    expect(overrunText('Posiłek')).toBe('Posiłek trwa dłużej niż plan')
    expect(v.dot).toBe(false)
  })

  it('przy otwartym „Dalej?” linii nie ma (bez dublowania); w ciszy nocnej też nie', () => {
    const s = new Scenario({ date: DATE, plan: [flex('a', '10:00', 60)] }).observe('07:00', null)
    click(s, '10:00', { a: 'start', block: 'a' })
    const v = view(s, '11:20')
    expect(v.question?.text).toBe('Dalej?')
    expect(v.lines.some((l) => l.id.startsWith('overrun:'))).toBe(false)
    const n = new Scenario({ date: DATE, plan: [flex('m', '23:00', 30, 'posilek')] }).observe('07:00', null)
    click(n, '23:00', { a: 'start', block: 'm' })
    const night = view(n, '00:10+1')
    expect(night.night).toBe(true)
    expect(night.lines.some((l) => l.id.startsWith('overrun:'))).toBe(false)
    expect(night.buttons.finished).toBe(false)
  })
})
