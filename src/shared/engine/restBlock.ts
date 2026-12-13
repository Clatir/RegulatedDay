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
 * `b` is the rest of the block `block` (T5957, T6053): its `restOf` names it (`restBlockOf` – any number of moves and rests after); a rest without the field
 * (written by a test or an older build) – its id derived from `block` and the day it came from (`movedFrom`), or from `day` (the day the record planned it on –
 * the rest moved on unstarted), or the rest of that rest. A block merely moved keeps its own id and has no `restOf`: never a rest.
 */
export function isRestOf(b: Pick<PlanBlock, 'id' | 'movedFrom' | 'restOf'>, block: string | null, day: string | null = null): boolean {
  if (!block) return false
  // T6055: `restOf` may name an older rest written without the field (the first of the chain it knew) – the derived ids then.
  if (b.restOf === block) return true
  const ids = [b.movedFrom && restBlockId(b.movedFrom, block), day && restBlockId(day, block), b.movedFrom && day && restBlockId(b.movedFrom, restBlockId(day, block))]
  return ids.includes(b.id)
}
