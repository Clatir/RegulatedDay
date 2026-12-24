/**
 * D1110: how a day not closed ended, as its row of the morning plan reads it (`dayEndOf`): clear – its end of work confirmed, or no work at all – and what
 * „Zatwierdź” may then close „jak zapisano” without asking; not clear – an end the app only worked out, work still running, time to explain after the approved
 * boundary. And the close with what the row said: the end it named (`end`), the time given with it (`until`), taken back whole (`closeUndoEvents`).
 */
import { describe, expect, it } from 'vitest'
import type { AnyEvent } from '@shared/model/events'
import { CLOSE_END_CHANGED, CLOSE_UNTIL_REFUSED, closeDayDrafts, closeUndoEvents, ritualView, type CloseOptions } from '@shared/engine/ritual'
import { block, hhmm, Scenario } from './dsl'

const DATE = '2026-10-28'
const work = () => new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '10:00', min: 60 })] })
/** The day's end as the row has it, read at 23:00 – after everything of the day. */
const end = (s: Scenario) => {
  const t = s.at('23:00')
  const e = ritualView(s.contextAt(t), t).end!
  return { clear: e.clear, at: e.at == null ? null : hhmm(s.stateAt(t), e.at), noWork: e.noWork }
}
/** A block ended by itself after two questions without an answer, as the leader writes it. */
const silentEnd = (s: Scenario, id: string, at: string, written: string) => s.write([{ id: `auto-${id}`, k: 'block.end', block: id, at: s.at(at), done: null, rule: 'twoQuestions', autoRule: 'twoQuestions' }], s.at(written))
/** Work to 11:00 that ended by itself, the computer used on to 12:30. */
const silent = () => silentEnd(work().using('07:00', '12:30').ran('a', '08:00', '09:00').start('b', '10:00'), 'b', '11:00', '12:00')

describe('koniec pracy niezamkniętego dnia (`dayEndOf`)', () => {
  it('potwierdzony kliknięciem – jasny, z godziną; ten sam dzień bez kliknięcia – do pytania, z godziną wyliczoną', () => {
    const s = work().ran('a', '08:00', '09:00').ran('b', '10:00', '11:00')
    expect(end(s)).toEqual({ clear: false, at: '11:00', noWork: false })
    s.workEnd('11:05', '11:00')
    expect(end(s)).toEqual({ clear: true, at: '11:00', noWork: false })
  })

  it('praca dalej po potwierdzonym końcu – już nie jasny', () => {
    const s = work().ran('a', '08:00', '09:00').workEnd('09:05', '09:00').ran('b', '10:00', '11:00')
    expect(end(s)).toMatchObject({ clear: false, at: '11:00' })
  })

  it('blok pracy wciąż trwa (bez końca) – do pytania', () => {
    expect(end(work().start('b', '10:00'))).toMatchObject({ clear: false })
  })

  it('czas do wyjaśnienia po zatwierdzonej granicy – do pytania (zamknięty „jak zapisano” byłby bez danych)', () => {
    const s = silent().approve('11:15', '07:30')
    expect(end(s).clear).toBe(false)
  })

  it('dzień bez pracy – jasny, bez godziny', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'o', cat: 'posilek', at: '12:00', min: 30 })] }).using('07:00', '12:00')
    expect(end(s)).toEqual({ clear: true, at: null, noWork: true })
  })
})

describe('zamknięcie z tym, co mówił wiersz (`closeDayDrafts`, D1108, D1110)', () => {
  const close = (s: Scenario, o: CloseOptions) => {
    const t = s.at('23:00')
    const ctx = s.contextAt(t)
    return { t, ...closeDayDrafts(ctx, s.stateAt(t), 'asWritten', t, true, o) }
  }
  const kinds = (r: { drafts: ReadonlyArray<{ k: string }> }) => r.drafts.map((d) => d.k)

  it('ta sama godzina końca, którą pokazał wiersz – zamyka; inna (zmieniona od pokazania) – odmowa, nic do zapisu', () => {
    const s = work().ran('a', '08:00', '09:00').ran('b', '10:00', '11:00').workEnd('11:05', '11:00')
    const at = ritualView(s.contextAt(s.at('23:00')), s.at('23:00')).end!.at
    expect(kinds(close(s, { end: at }))).toContain('ritual.close')
    expect(close(s, { end: at! + 30 })).toMatchObject({ drafts: [], refused: CLOSE_END_CHANGED })
    expect(close(s, { end: null })).toMatchObject({ drafts: [], refused: CLOSE_END_CHANGED })
    // Not given (the ritual, an older window) – as always.
    expect(close(s, {}).refused).toBeUndefined()
  })

  it('„pracowałem do 12:00”: jednym zapisem odpowiedź na czas do wyjaśnienia, koniec pracy o 12:00 i zamknięcie; „Cofnij” cofa wszystkie', () => {
    const s = silent()
    const r = close(s, { until: { choice: 'workedUntil', at: s.at('12:00') } })
    expect(kinds(r)).toEqual(expect.arrayContaining(['question.answer', 'work.end', 'ritual.close']))
    const before = s.events.length
    s.write(r.drafts as unknown as Array<Record<string, unknown>>, r.t)
    const after = s.stateAt(r.t + 60_000)
    expect(after.facts.closed).not.toBeNull()
    expect(ritualView(s.contextAt(r.t + 60_000), r.t + 60_000).end).toMatchObject({ clear: true })
    expect(hhmm(after, ritualView(s.contextAt(r.t + 60_000), r.t + 60_000).end!.at!)).toBe('12:00')
    const written = s.events.slice(before) as unknown as AnyEvent[]
    const undo = closeUndoEvents(after, s.events as unknown as AnyEvent[], written.map((e) => e.id), r.t + 60_000)
    expect(Array.isArray(undo)).toBe(true)
    expect((undo as unknown as Array<{ target: string }>).map((u) => u.target).sort()).toEqual(written.map((e) => e.id).sort())
  })

  it('godzina, której dzień już nie przyjmie (poza czasem do wyjaśnienia) – odmowa, dzień zostaje otwarty', () => {
    const s = silent()
    expect(close(s, { until: { choice: 'workedUntil', at: s.at('10:30') } })).toMatchObject({ drafts: [], refused: CLOSE_UNTIL_REFUSED })
  })
})
