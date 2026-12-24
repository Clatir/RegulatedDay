/**
 * The days „Sprawy” look at, read and followed (T760, T766, T6050) – one way for the main window's lists (`store/cases.ts`) and for the main process's morning
 * plan of the bar (D1109): the same files and logs give the same sprawy.
 */
import type { CaseDays } from '../api'
import { dayFileFrom } from '../model/plan'
import type { RequestRecord } from '../model/requests'
import { caseDaysToFollow, caseItems, type CaseItem, type GoneOf } from './cases'

/** How many times the days of „zaplanowane” follow a move to another day (each turn – one read of the days found). */
const CASE_DAYS_HOPS = 8

/**
 * The days of „zaplanowane” (`dates` – `scheduledDays`) and then, turn by turn, the days their blocks went to (`movedTo`) or the rests of their begun blocks
 * (`restMoved`, D1040) – `caseDaysToFollow`, T6050 – so a sprawa followed to another day has its hour there and its block parked there is seen. A day that
 * cannot be read stays out (the sprawa – as far as it is known).
 */
export async function followedCaseDays(read: (dates: string[]) => Promise<CaseDays>, records: readonly RequestRecord[], dates: readonly string[]): Promise<CaseDays> {
  const out = await read([...dates])
  const asked = new Set(dates)
  for (let hop = 0; hop < CASE_DAYS_HOPS; hop++) {
    const more = caseDaysToFollow(records, out.files).filter((d) => !asked.has(d))
    if (!more.length) break
    for (const d of more) asked.add(d)
    const next = await read(more)
    Object.assign(out.files, next.files)
    Object.assign(out.gone, next.gone)
    Object.assign(out.begun, next.begun)
    if (next.started) out.started = { ...out.started, ...next.started }
    if (next.broken?.length) out.broken = [...(out.broken ?? []), ...next.broken]
  }
  return out
}

/** The days' files and the blocks gone in their logs as `scheduledOf` reads them; unknown where not read. */
export function readersOf(days: CaseDays | null): { fileOf: (date: string) => ReturnType<typeof dayFileFrom> | null | undefined; goneOf: GoneOf } {
  return {
    fileOf: (d) => (days == null || !(d in days.files) ? undefined : days.files[d] ? dayFileFrom(days.files[d], d) : null),
    goneOf: (d) => (days?.gone[d] ? new Set(days.gone[d]) : undefined)
  }
}

/** The sprawy as the lists of `today` read them from the days read (`days` null – not read yet: „zaplanowane” as the records say). */
export function itemsOfDays(requests: readonly RequestRecord[], today: string, days: CaseDays | null): CaseItem[] {
  const { fileOf, goneOf } = readersOf(days)
  return caseItems(requests, today, fileOf, goneOf)
}
