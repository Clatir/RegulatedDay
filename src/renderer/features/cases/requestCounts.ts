/**
 * The counter of requests in „Sprawy” (UX-PC-8, D999; D979 on the phone): one line on both screens – „Prośby – dziś: 0 · w tym tygodniu:
 * 3 (1 h) · Ania: 3 (1 h)” (a count of 0 has no minutes; the person without one says „bez osoby”, D1003). The words come from here only.
 */
import { durationLabel } from '@shared/format'
import { NO_PERSON_WORD } from '@shared/model/rd'

/** The word that says whose counts they are (the phone shows it too – D979). */
export const REQUESTS_WORD = 'Prośby'

export interface RequestCount {
  count: number
  minutes: number
}

export interface RequestCountersShape {
  today: RequestCount
  week: RequestCount
  byPerson: Record<string, RequestCount>
}

/** A count with its minutes in brackets (no minutes at 0). */
export function countText(x: RequestCount): string {
  return x.count === 0 ? '0' : `${x.count} (${durationLabel(x.minutes)})`
}

/** The people's order: by name (Polish), the request without a person last. */
export function peopleOrder(byPerson: Record<string, RequestCount>, nameOf: (id: string) => string): Array<[string, RequestCount]> {
  return Object.entries(byPerson).sort(([a], [b]) => (a === '?' ? 1 : b === '?' ? -1 : nameOf(a).localeCompare(nameOf(b), 'pl')))
}

/** The whole line of the counter (the phone and the computer). */
export function countersLine(c: RequestCountersShape, nameOf: (id: string) => string): string {
  const people = peopleOrder(c.byPerson, nameOf).map(([id, x]) => `${id === '?' ? NO_PERSON_WORD : nameOf(id)}: ${countText(x)}`)
  return [`${REQUESTS_WORD} – dziś: ${countText(c.today)}`, `w tym tygodniu: ${countText(c.week)}`, ...people].join(' · ')
}
