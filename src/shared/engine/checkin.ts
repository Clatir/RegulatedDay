/**
 * The day's check-in (D73, D521, D1068, D1069 – spec „Pierwszy check-in”, „Plan poranny”): one source of what „jak zwykle” writes and of
 * whether the check-in is still to do. The card's row „Jak się czujesz?” (D1108 – „jak zwykle” set, written by „Zatwierdź”) and the bar's „jak zwykle” (desktop bar, icon's panel,
 * the main window's bar, the phone) write the very event „Zapisz” writes at eight „nie” (`checkinEvent(day, USUAL_ANSWERS)`); the questions and
 * the counting of the energy stay as they are (D521). Pure: the same on every computer.
 */
import { POOLS, type LoggedPools, type Pool } from '../model/categories'
import { isKnown, type AnyEvent, type Answer } from '../model/events'
import { derivedId } from '../model/ids'
import type { DayState } from './day'
import { atOf } from './grid'

/** The eight answers „nie” (two a pool) – what „jak zwykle” saves (D1068, D1069). */
export const USUAL_ANSWERS: LoggedPools<[Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }

/**
 * The eight questions, two a pool (D521), in the card's order – `shortSleep`: the question of a short night (D571: its hint and its „tak” beforehand). One list
 * for the card's „pytania ▸” and for what „krótko spałem” writes (D1108).
 */
export const CHECKIN_QUESTIONS: ReadonlyArray<{ pool: Pool; text: string; shortSleep?: true }> = [
  { pool: 'head', text: 'Trudno zebrać myśli?' },
  { pool: 'head', text: 'Spałem krócej niż zwykle?', shortSleep: true },
  { pool: 'emotions', text: 'Drażnią mnie pytania i rozmowy?' },
  { pool: 'emotions', text: 'Wczoraj było dużo kontaktu z ludźmi?' },
  { pool: 'senses', text: 'Potrzebuję ciemnych okularów?' },
  { pool: 'senses', text: 'Potrzebuję zatyczek?' },
  { pool: 'body', text: 'Ciało jest ciężkie, bolą mięśnie?' },
  { pool: 'body', text: 'Spałem niespokojnie?' }
]
/** The place of „Drażnią mnie pytania i rozmowy?” – its „tak” offers „mniej pytań” (spec „Cisza”). */
export const ANNOYED_Q = 2

/** The answers beforehand: „nie”, after a short night „tak” at „Spałem krócej niż zwykle?” (D571). */
export const checkinPreset = (shortNight: boolean): Answer[] => CHECKIN_QUESTIONS.map((q) => (q.shortSleep && shortNight ? 2 : 0))

/** The answers question by question as the check-in's event holds them – two a pool. */
export const checkinPools = (answers: readonly Answer[]): LoggedPools<[Answer, Answer]> =>
  Object.fromEntries(POOLS.map((p) => [p, CHECKIN_QUESTIONS.flatMap((q, i) => (q.pool === p ? [answers[i] ?? 0] : []))])) as LoggedPools<[Answer, Answer]>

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

type AutoCheckin = Extract<AnyEvent, { k: 'energy.checkinAuto' }>
/** What the accepted check-in reads of the day. */
type WorkOf = Pick<DayState, 'grid' | 'facts' | 'firstWorkStart'>

/** The check-ins accepted by themselves the day's log holds, taken back ones too (D1111). */
const autoCheckins = (events: readonly AnyEvent[]): AutoCheckin[] => events.filter((e): e is AutoCheckin => isKnown(e) && e.k === 'energy.checkinAuto')
/** … the one not taken back: a next one is written only once there is none (`acceptCheckinAt`). */
const liveAuto = (events: readonly AnyEvent[], undone: ReadonlySet<string>): AutoCheckin | null => autoCheckins(events).find((e) => !undone.has(e.id)) ?? null

/**
 * D1111: the day's check-in accepted by itself (`energy.checkinAuto`) while it counts – none once a check-in of yours does (it takes its place whole), nor while
 * the day has no work begun (T6540: its start taken back – „Zrobione automatycznie”, the ritual – long after the acceptance). `at` – the energy counts from it: the start
 * of the first work, a correction of it to a later hour too; `said` – its line's hour runs from it: the acceptance itself, which the leader may write long after
 * the start (nobody led then, the setting switched on in the middle of the day – T6541).
 */
export function acceptedCheckin(events: readonly AnyEvent[], day: WorkOf): { id: string; at: number; said: number } | null {
  if (day.firstWorkStart == null || checkedIn(events, day.facts.undone)) return null
  const e = liveAuto(events, day.facts.undone)
  if (!e) return null
  const at = Math.max(e.at, atOf(day.grid, day.firstWorkStart))
  return { id: e.id, at, said: Math.max(at, e.t) }
}

/**
 * The check-in is still to do (D1069 – the bar's line „Jak się czujesz?”, the window's card): the energy module on, no check-in of the day that
 * counts and no „Pomiń” (a „Pomiń” taken back by its „Cofnij” – `unmark`, an `undo` – is none) – nor one accepted by itself (D1111: it asks no more, „Zmień”
 * still answers it – `checkinOpen`).
 */
export function checkinDue(events: readonly AnyEvent[], state: DayState, energyOn: boolean): boolean {
  return checkinOpen(events, state, energyOn) && acceptedCheckin(events, state) == null
}

/** A check-in of yours may still be written: none counts, none skipped – one accepted by itself gives way to it (D1111). */
export function checkinOpen(events: readonly AnyEvent[], state: DayState, energyOn: boolean): boolean {
  return energyOn && !checkedIn(events, state.facts.undone) && !state.facts.answers.has(checkinSkipId(state.grid.date))
}

/**
 * D1111 (the setting on – the caller's): when the check-in „jak zwykle” accepts itself – at the start of the day's first block of work, while it is still to do; null
 * – nothing to accept (no work begun, answered, skipped or accepted already). The caller holds it back after a short night (the app asks on).
 */
export function acceptCheckinAt(events: readonly AnyEvent[], state: DayState): number | null {
  return state.firstWorkStart == null || !checkinDue(events, state, true) ? null : atOf(state.grid, state.firstWorkStart)
}

/** The accepted check-in's event as the leader writes it (D1111) – its id of the day and of how many were taken back before it: every leader writes the same one. */
export const acceptedCheckinEvent = (events: readonly AnyEvent[], day: string, at: number) => ({ id: derivedId(day, 'energy.checkinAuto', autoCheckins(events).length), k: 'energy.checkinAuto' as const, day, at, answers: USUAL_ANSWERS })

/**
 * T6540: the accepted check-in whose work was taken back (no work of the day begun any more) – the leader takes it back too, so the next first start accepts anew only
 * with the setting still on; null – none.
 */
export const strandedCheckin = (events: readonly AnyEvent[], day: WorkOf): AutoCheckin | null => (day.firstWorkStart == null ? liveAuto(events, day.facts.undone) : null)

/** D1111: the line in the bar and the row of the morning plan's card, with their button. */
export const CHECKIN_ACCEPTED_TEXT = 'Check-in przyjęty: jak zwykle'
/** … in the header of the folded card and in the hint of the energy's bands. */
export const CHECKIN_ACCEPTED_SHORT = 'check-in przyjęty'
export const CHECKIN_CHANGE_LABEL = 'Zmień'
/** … how long it stands in the bar from the acceptance (the card has it all day). */
export const CHECKIN_ACCEPTED_LINE_MIN = 60
export const checkinAcceptedLineId = (date: string): string => `checkinAuto:${date}`

/** The bar's line of the check-in (D1069): its words and its two answers – „jak zwykle” writes it at once, „pytania ▸” opens the card's questions. */
export const CHECKIN_LINE_TEXT = 'Jak się czujesz?'
export const CHECKIN_USUAL_LABEL = 'jak zwykle'
export const CHECKIN_QUESTIONS_LABEL = 'pytania ▸'
/** The bar's line after „jak zwykle”, with „Cofnij” for `CLICK_UNDO_MS` (as „Dzień zamknięty · …”, D1067). */
export const CHECKIN_USUAL_DONE_TEXT = 'Check-in: jak zwykle'
/** The answer between them on the card's row (D1108): „Spałem krócej niż zwykle?” – tak, the rest „nie”. */
export const CHECKIN_SHORT_LABEL = 'krótko spałem'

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
