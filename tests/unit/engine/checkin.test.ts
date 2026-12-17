/**
 * The day's check-in (D1068, D1069; spec „Pierwszy check-in”): „jak zwykle” is the event „Zapisz” writes at eight „nie” (`USUAL_ANSWERS`,
 * `checkinEvent`), whether it is still to do (`checkinDue` – the bar's line „Jak się czujesz?” and the card), and a check-in taken back by the bar's
 * „Cofnij” (`undo`, rules 31) is none – no anchor of the energy, no first check-in of „Gorszy dzień”.
 */
import { describe, expect, it } from 'vitest'
import { checkinActions, checkinDue, checkinEvent, checkinSkipId, checkedIn, USUAL_ANSWERS } from '@shared/engine/checkin'
import { checkinStates } from '@shared/engine/energy'
import { dayCheckin } from '@shared/engine/worseDay'
import type { Pool } from '@shared/model/categories'
import { RULES_VERSION, type Answer } from '@shared/model/events'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday
const WORSE: Record<Pool, [Answer, Answer]> = { head: [2, 2], emotions: [2, 2], senses: [0, 0], body: [0, 0] }

function day(): Scenario {
  return new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '09:00', min: 60 })] }).observe('06:00', null)
}

/** The id of the day's check-in written at `time` (the first one by the log's order). */
const checkinId = (s: Scenario, time: string) => s.contextAt(s.at(time)).events.find((e) => e.k === 'energy.checkin')!.id
const undo = (s: Scenario, target: string, time: string) => s.raw({ k: 'undo', at: s.at(time), target, reason: 'user' }, time)

describe('„jak zwykle” – osiem „nie” (D1068, D1069)', () => {
  it('to samo zdarzenie co „Zapisz” przy ośmiu „nie”: każda pula 100', () => {
    expect(checkinEvent(DATE, USUAL_ANSWERS)).toEqual({ k: 'energy.checkin', day: DATE, answers: { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] } })
    expect(checkinStates(USUAL_ANSWERS)).toEqual({ head: 100, emotions: 100, senses: 100, body: 100 })
  })

  it('odpowiedzi linii paska: „jak zwykle · pytania ▸”, po krótkiej nocy tylko „pytania ▸”', () => {
    expect(checkinActions(false)).toEqual([{ id: 'usual', label: 'jak zwykle' }, { id: 'questions', label: 'pytania ▸' }])
    expect(checkinActions(true)).toEqual([{ id: 'questions', label: 'pytania ▸' }])
  })
})

describe('check-in do zrobienia (checkinDue)', () => {
  it('moduł energii włączony, brak check-inu, brak „Pomiń”', () => {
    const s = day()
    const at = s.at('06:30')
    expect(checkinDue(s.contextAt(at).events, s.stateAt(at), true)).toBe(true)
    expect(checkinDue(s.contextAt(at).events, s.stateAt(at), false)).toBe(false)
    s.raw({ k: 'question.answer', at: s.at('06:31'), question: checkinSkipId(DATE), answer: 'skip', value: null }, '06:31')
    const later = s.at('06:32')
    expect(checkinDue(s.contextAt(later).events, s.stateAt(later), true)).toBe(false)
  })

  it('po check-inie nie; po jego „Cofnij” znów tak', () => {
    const s = day().checkin('06:35', USUAL_ANSWERS)
    const at = s.at('06:36')
    expect(checkedIn(s.contextAt(at).events, s.stateAt(at).facts.undone)).toBe(true)
    expect(checkinDue(s.contextAt(at).events, s.stateAt(at), true)).toBe(false)
    undo(s, checkinId(s, '06:36'), '06:37')
    const later = s.at('06:38')
    expect(checkedIn(s.contextAt(later).events, s.stateAt(later).facts.undone)).toBe(false)
    expect(checkinDue(s.contextAt(later).events, s.stateAt(later), true)).toBe(true)
  })
})

describe('check-in cofnięty to brak check-inu (D1069, zasady 31)', () => {
  it('energia znów „nieznana”; kolejny check-in liczy się od swojej chwili', () => {
    expect(RULES_VERSION).toBeGreaterThanOrEqual(31)
    const s = day().checkin('06:35', USUAL_ANSWERS)
    expect(s.energy('06:40')).toMatchObject({ known: true, checkinAt: expect.any(Number) })
    undo(s, checkinId(s, '06:40'), '06:41')
    const gone = s.energy('06:45')
    expect(gone.known).toBe(false)
    expect(gone.checkinAt).toBeNull()
    s.checkin('06:50', WORSE)
    const again = s.energy('06:55')
    expect(again.known).toBe(true)
    expect(again.checkinAt).toBe(s.energy('06:55').checkinAt)
    // From the later check-in's answers (head 4 → 25), never from the one taken back (all 100).
    expect(again.now?.head).toBe(25)
    const plain = day().checkin('06:50', WORSE).energy('06:55')
    expect(again.checkinAt).toBe(plain.checkinAt)
    expect(again.now).toEqual(plain.now)
  })

  it('„Gorszy dzień” czyta pierwszy check-in, który się liczy – nie cofnięty', () => {
    const s = day().checkin('06:35', USUAL_ANSWERS)
    undo(s, checkinId(s, '06:40'), '06:41')
    s.checkin('06:50', WORSE)
    expect(dayCheckin(s.contextAt(s.at('06:55')).events)).toEqual(WORSE)
  })
})
