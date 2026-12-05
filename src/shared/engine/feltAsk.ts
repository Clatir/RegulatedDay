/**
 * Ocena z biegu (D911, T5060–T5062, T5065–T5067): which blocks of a day are rated on the run – the bar's line „Jak poszło: <nazwa>?” and the row
 * „Jak poszło?” of the block's panel – and which one the bar asks of now. Pure – from the day's facts; the answers themselves are `felt.ts` (`ownFelts`).
 */
import type { DayState } from './day'
import { compareOrder, ranMinutes, type BlockFact } from './facts'
import { feltCategoryOf } from './felt'
import { atOf } from './grid'

type FeltDay = Pick<DayState, 'blocks' | 'facts' | 'now' | 'grid'>

/** The ends of the blocks the app writes itself after an absence (`auto.ts` `absenceWhat`): a meal or a regeneration over it. */
const ABSENCE_ENDS: ReadonlySet<string> = new Set(['absenceMeal', 'absenceRegen'])

/**
 * A block rated on the run (T5060): begun and ended – „Skończyłem”, „Dalej”, an end by itself (the plan, an absence, …), never parked (`rule: 'park'`)
 * nor cancelled –, run for at least a minute, of a category (`feltCategoryOf`, T5151); never a buffer of decompression begun by 1.42 (its start's `planned.decompress` – a buffer
 * the plan put in by itself then; one a file holds is a block of Regeneracja as any since D712, `planBlockFrom`). The block's panel rates such a block
 * also when „odbył się” wrote it (`startHow: 'plan'`).
 */
export function feltRated(state: Pick<FeltDay, 'blocks' | 'facts' | 'now'>, id: string): boolean {
  const f = state.facts.blocks.get(id)
  return !!f && ratedFact(state, f)
}

function ratedFact(state: Pick<FeltDay, 'blocks' | 'now'>, f: BlockFact): boolean {
  if (f.startedAt == null || f.endedAt == null || f.endRule === 'park') return false
  if (ranMinutes(f, state.now) < 1 || f.planned?.decompress) return false
  return feltCategoryOf(state, f) != null
}

/**
 * The block the bar asks „Jak poszło?” of (D911): the day's block rated on the run (`feltRated`) that ended last – by the minute it stopped, then by
 * the order of the log; null – none. Never one „odbył się” wrote by its plan (`startHow: 'plan'` – „Potwierdź minione wg planu”, „Odbył się wg planu”,
 * a template's blocks gone by as done; T5065) nor one the app wrote itself after an absence (its end `absenceMeal` / `absenceRegen` – the answer
 * „posiłek” / „regeneracja”, T5071): it neither asks nor takes the question of a block you ended before you left. `from` (an instant): only a block
 * ended at or after it – the day before's block ended after 04:00 on today's bar (T5067). The end of the next such block takes its place: never two
 * questions at once. A park, a block of less than a minute or a buffer takes nothing away. The block's panel rates all of them (`feltRated`).
 */
export function feltAskFact(state: FeltDay, from?: number): BlockFact | null {
  let last: BlockFact | null = null
  for (const f of state.facts.blocks.values()) {
    if (!ratedFact(state, f) || f.startHow === 'plan' || ABSENCE_ENDS.has(f.endRule ?? '')) continue
    if (from != null && atOf(state.grid, f.endedAt!) < from) continue
    if (!last || f.endedAt! > last.endedAt! || (f.endedAt === last.endedAt && f.endOrder && last.endOrder && compareOrder(f.endOrder, last.endOrder) > 0)) last = f
  }
  return last
}

/** The id of the block the bar asks „Jak poszło?” of on its day (`feltAskFact`); null – none. */
export const feltAskOf = (state: FeltDay): string | null => feltAskFact(state)?.id ?? null

/** The instant block fact `f` (ended) of the day `state` stopped – a question of the day before and one of today compare by it. */
export const feltEndAt = (state: Pick<FeltDay, 'grid'>, f: BlockFact): number => atOf(state.grid, f.endedAt!)

/**
 * D930 (T5170): the instant the bar's question of block fact `f` (ended) could first stand – its 10 min (`FELT_LINE_MS`) count from it: the end's own
 * instant (with its seconds; a block through 04:00 – past the grid's last minute), or the instant the end was written when later (an end told after
 * it – „Skończył się o …”, an end by the plan written after a sleep): never gone before it could be seen. From the log alone – the same after a restart
 * of the app and on every computer.
 */
export function feltAskedAt(state: Pick<FeltDay, 'grid'>, f: BlockFact): number {
  const o = f.endOrder
  // `EventOrder.instant` = at + l − t (`orderOf`): the end's write instant `t` back from it.
  return Math.max(feltEndAt(state, f), o ? Math.max(o.at, o.at + o.l - o.instant) : 0)
}
