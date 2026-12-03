/**
 * The day's budget line (`day-summary`, „budżet pracy … · minimum regeneracji … · pula projektów …”) compared before and after
 * a change that must not touch it (an all-day event, T725, T2885, T4360). Two things move it with the clock alone:
 * - the project pool shrinks minute by minute (past planned blocks count as done, D641), so a minute between two looks may take
 *   it down by one or two;
 * - late in the logical day the hard end is beyond reach and the line has no pool at all (`daySummaryParts`): with the seed of
 *   `seedAwake` (bedtime 03:59, minimum 1 h 30 min) from about 02:00 to 04:00 – and the pool's last minutes may end between two looks.
 * Everything else is the same text.
 */

/** The pool of the line in minutes, null when the line has none. */
export function poolMin(text: string): number | null {
  const m = /pula projektów (?:(\d+) h)?\s*(?:(\d+) min)?/.exec(text)
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : null
}

/** The line without its pool part. */
export function withoutPool(text: string): string {
  return text.replace(/\s*·\s*pula projektów[^·]*/, '')
}

/** The line `now` is the line `before` give or take the clock: the pool at most 2 min less, or gone after its last 2 min. */
export function budgetKept(before: string, now: string): boolean {
  if (withoutPool(now) !== withoutPool(before)) return false
  const was = poolMin(before)
  const is = poolMin(now)
  if (was == null) return is == null
  const drop = is == null ? was : was - is
  return drop >= 0 && drop <= 2
}
