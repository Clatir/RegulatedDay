/**
 * The rest of a begun parked block as a block of another day (D1040, T5943): its id, and whether a block of a day's plan is such a rest of a given block
 * (T5957) – what „Sprawy” (`cases.ts`), the steps of a task (`steps.ts`) and the window's own blocks of a sprawa (`gapSlots`) follow, as `scheduledOf`
 * follows `DayFile.restMoved`. Apart from `parked.ts` so these readers do not take in the engine of the list.
 */
import { derivedId } from '../model/ids'
import type { PlanBlock } from '../model/plan'

/** The id of the block the rest of a begun parked block becomes on another day (T5943) – the same on every computer. */
export const restBlockId = (fromDate: string, id: string): string => derivedId('parked.rest', fromDate, id)

/**
 * `b` is the rest of the block `block` (T5957): its id derived from the day it came from (`movedFrom`) and `block` – the rest moved once; or of the rest
 * of `block` from `day` (the day the record planned it on – the rest moved on again from where it went). A block merely moved keeps its own id: never a rest.
 */
export function isRestOf(b: Pick<PlanBlock, 'id' | 'movedFrom'>, block: string | null, day: string | null = null): boolean {
  if (!b.movedFrom || !block) return false
  return b.id === restBlockId(b.movedFrom, block) || (day != null && b.id === restBlockId(b.movedFrom, restBlockId(day, block)))
}
