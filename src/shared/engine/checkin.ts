/**
 * The day's check-in (D73, D521, D1068, D1069 – spec „Pierwszy check-in”, „Plan poranny”): one source of what „jak zwykle” writes and of
 * whether the check-in is still to do. The window's row „Czuję się jak zwykle · Zapisz” and the bar's „jak zwykle” (desktop bar, icon's panel,
 * the main window's bar, the phone) write the very event „Zapisz” writes at eight „nie” (`checkinEvent(day, USUAL_ANSWERS)`); the questions and
 * the counting of the energy stay as they are (D521). Pure: the same on every computer.
 */
import type { LoggedPools } from '../model/categories'
import { isKnown, type AnyEvent, type Answer } from '../model/events'
import type { DayState } from './day'

/** The eight answers „nie” (two a pool) – what „jak zwykle” saves (D1068, D1069). */
export const USUAL_ANSWERS: LoggedPools<[Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }

/** The check-in's event as the window and the bar write it (`at` – the writer's clock: the folder's `userEvents` and the bar's write give it). */
export const checkinEvent = (day: string, answers: LoggedPools<[Answer, Answer]>) => ({ k: 'energy.checkin' as const, day, answers })

/**
 * „Pomiń” of the morning's check-in (the window writes it as `question.answer` through the timer's `mark`; its toast's „Cofnij” – `unmark`):
 * the step counts as done for the reminder, the bar's line and the card (`checkinOpen`) on every computer, read from the day's facts (an
 * undone one is none). The window skips it at once too, in its own state (D563 B5).
 */
export const checkinSkipId = (date: string): string => `checkinSkip:${date}`

/** The day has a check-in that counts: one not taken back by „Cofnij” (`undo` – the bar's „Check-in: jak zwykle · Cofnij”, D1069). */
export function checkedIn(events: readonly AnyEvent[], undone: ReadonlySet<string>): boolean {
  return events.some((e) => isKnown(e) && e.k === 'energy.checkin' && !undone.has(e.id))
}

/**
 * The check-in is still to do (D1069 – the bar's line „Jak się czujesz?”, the window's card): the energy module on, no check-in of the day that
 * counts and no „Pomiń” (a „Pomiń” taken back by its „Cofnij” – `unmark`, an `undo` – is none).
 */
export function checkinDue(events: readonly AnyEvent[], state: DayState, energyOn: boolean): boolean {
  return energyOn && !checkedIn(events, state.facts.undone) && !state.facts.answers.has(checkinSkipId(state.grid.date))
}

/** The bar's line of the check-in (D1069): its words and its two answers – „jak zwykle” writes it at once, „pytania ▸” opens the card's questions. */
export const CHECKIN_LINE_TEXT = 'Jak się czujesz?'
export const CHECKIN_USUAL_LABEL = 'jak zwykle'
export const CHECKIN_QUESTIONS_LABEL = 'pytania ▸'
/** The bar's line after „jak zwykle”, with „Cofnij” for `CLICK_UNDO_MS` (as „Dzień zamknięty · …”, D1067). */
export const CHECKIN_USUAL_DONE_TEXT = 'Check-in: jak zwykle'
/** The window's row of the card (D1068): „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸”. */
export const CHECKIN_ROW_TEXT = 'Czuję się jak zwykle'
export const CHECKIN_DIFFERENT_TEXT = 'Coś jest inaczej ▸'

/**
 * The answers of the bar's line (D1069): „jak zwykle” and „pytania ▸”; after a short night (D571 – the card shows the questions with „tak” beforehand,
 * no row) only „pytania ▸”.
 */
export function checkinActions(shortNight: boolean): Array<{ id: 'usual' | 'questions'; label: string }> {
  return [...(shortNight ? [] : [{ id: 'usual' as const, label: CHECKIN_USUAL_LABEL }]), { id: 'questions', label: CHECKIN_QUESTIONS_LABEL }]
}

/** The page the bar's „pytania ▸” opens the main window on (`showMain`): „Dziś” with the check-in's questions unfolded and in view. */
export const CHECKIN_PAGE = 'checkin'

/** What the bar's „jak zwykle” (or its „Cofnij”) did (D1069): written – the ids of its events (the line's „Cofnij” takes them back); refused – why. */
export interface CheckinWriteResult {
  ok: boolean
  why: string | null
  written: string[]
  /** Why, for the bar: `done` – the day has its check-in (or „Pomiń”) already; `gone` – no check-in waits (another day, the energy off). */
  code?: 'done' | 'gone'
}

/** The bar's refusals of „jak zwykle” (D1069): said in the bar, the line goes with the next view. */
export const CHECKIN_DONE_TEXT = 'check-in tego dnia jest już zapisany'
export const CHECKIN_SKIPPED_DAY_TEXT = 'pytania o objawy są dziś pominięte'
export const CHECKIN_GONE_TEXT = 'check-in tego dnia już nie czeka'
