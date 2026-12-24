/**
 * The first check-in's state across screens (B5, D563): „Pomiń” and the answers given but not saved live in `useUi` per day (as the
 * other answers of the morning plan's list, D1108), so a trip to another screen does not lose them; another day starts clean.
 */
import type { ShortNight } from '@shared/engine/shortNight'
import type { Answer } from '@shared/model/events'

/** Your answers of a check-in, question by question; null – not answered by you yet (the form shows its answer beforehand). */
export type OwnAnswers = ReadonlyArray<Answer | null>

/**
 * The check-in shows: it is due (`needCheckin`) and „Pomiń” did not skip this very day – here (the window's state) or in the day's
 * log (`skippedInLog` – the facts' answer `checkinSkipId`, not undone; UX13: after a restart and on another computer it is not
 * asked again).
 */
export function checkinOpen(needCheckin: boolean, skippedDay: string | null, date: string, skippedInLog = false): boolean {
  return needCheckin && skippedDay !== date && !skippedInLog
}

/** Your eight answers of `date`: those kept for that day, else none yet. */
export function checkinAnswersOf(kept: { date: string; answers: OwnAnswers } | null, date: string): OwnAnswers {
  return kept?.date === date ? kept.answers : [null, null, null, null, null, null, null, null]
}

const clockOf = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

/** The line of the check-in's row after a short night (D571): „Wczoraj przy komputerze do 01:40 (pora snu 23:00)”. */
export function shortNightNote(n: ShortNight): string {
  return `Wczoraj przy komputerze do ${clockOf(n.lastInput)} (pora snu ${clockOf(n.bedtime)})`
}
