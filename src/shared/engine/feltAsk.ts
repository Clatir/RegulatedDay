/**
 * Ocena z biegu (D911, T5060–T5062): which blocks of a day are rated on the run – the bar's line „Jak poszło: <nazwa>?” and the row „Jak poszło?” of
 * the block's panel – and which one the bar asks of now. Pure – from the day's facts; the answers themselves are `felt.ts` (`ownFelts`).
 */
import type { DayState } from './day'
import { compareOrder, ranMinutes, type BlockFact } from './facts'

/**
 * A block rated on the run (T5060): begun and ended – „Skończyłem”, „Dalej”, an end by itself (the plan, an absence, …), never parked (`rule: 'park'`)
 * nor cancelled –, run for at least a minute, of a category; never a buffer of decompression (it starts and ends by itself after its block – D403 –
 * and would take its block's question away at once).
 */
export function feltRated(state: Pick<DayState, 'blocks' | 'facts' | 'now'>, id: string): boolean {
  const f = state.facts.blocks.get(id)
  return !!f && ratedFact(state, f)
}

function ratedFact(state: Pick<DayState, 'blocks' | 'now'>, f: BlockFact): boolean {
  if (f.startedAt == null || f.endedAt == null || f.endRule === 'park') return false
  if (ranMinutes(f, state.now) < 1) return false
  const info = state.blocks.find((b) => b.id === f.id)
  if (info?.decompress) return false
  return !!(f.planned?.categoryId || info?.categoryId)
}

/**
 * The block the bar asks „Jak poszło?” of (D911): the day's block rated on the run (`feltRated`) that ended last – by the minute it stopped, then by
 * the order of the log; null – none. The end of the next such block takes its place: never two questions at once. A park, a block of less than a
 * minute or a buffer takes nothing away.
 */
export function feltAskOf(state: Pick<DayState, 'blocks' | 'facts' | 'now'>): string | null {
  let last: BlockFact | null = null
  for (const f of state.facts.blocks.values()) {
    if (!ratedFact(state, f)) continue
    if (!last || f.endedAt! > last.endedAt! || (f.endedAt === last.endedAt && f.endOrder && last.endOrder && compareOrder(f.endOrder, last.endOrder) > 0)) last = f
  }
  return last?.id ?? null
}
