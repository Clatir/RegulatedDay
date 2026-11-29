/**
 * D655 „Potwierdź minione wg planu”: today's blocks of the plan the drawing assumes before now (D641, D643, D644, D647 – `pastPlanBlocksOf`, the
 * one rule of `supposedOf`; those left out of the energy, D648, too) whose planned end passed and whose place no fact in front took (their whole
 * place is assumed – a piece cut by a run, a request or „Odcinam się” is not offered: a start there would stand on the fact), taken as done by
 * their plan – „odbył się” as the ritual writes it (`happenedDrafts`: a start „według planu” at the plan's place, a done end at its end; no
 * sample of time, no note of accuracy). In front or behind as the drawing has them. „Cofnij” – `templateDoneUndo` (the same pairs of facts).
 */
import { atOf } from './grid'
import type { DayContext, DayState } from './day'
import { pastPlanBlocksOf } from './energy'
import { happenedDrafts } from './happened'
import type { TimerDraft } from './timer'

/** A block offered: its id, its place (indexes of the day's grid) and whether it ran behind. */
export interface PastToConfirm {
  id: string
  from: number
  to: number
  bg: boolean
}

/** What „Potwierdź minione wg planu” offers now, in the order of their places; empty – no button. */
export function pastToConfirm(state: DayState): PastToConfirm[] {
  const out: PastToConfirm[] = []
  for (const x of pastPlanBlocksOf(state).values()) {
    if (x.to > state.now) continue
    const whole = x.pieces.length === 1 && x.pieces[0]!.from === x.from && x.pieces[0]!.to === x.to
    if (whole) out.push({ id: x.b.id, from: x.from, to: x.to, bg: x.bg })
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to)
}

/**
 * The facts of `ids` taken as done by their plan, judged on the day as it is now (the main process, `dayAction`): only blocks offered now
 * (`pastToConfirm`), each start right before its end (the pairs „Cofnij” takes back). `taken` – written, `skipped` – asked, not offered now.
 */
export function confirmPastDrafts(ctx: Pick<DayContext, 'plan'>, state: DayState, ids: readonly string[]): { drafts: TimerDraft[]; taken: string[]; skipped: string[] } {
  const offered = new Map(pastToConfirm(state).map((x) => [x.id, x]))
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  const asked = new Set(ids)
  const drafts: TimerDraft[] = []
  const taken: string[] = []
  for (const x of offered.values()) {
    if (!asked.has(x.id)) continue
    // Behind as the drawing has it (a block of a group behind its first one too).
    drafts.push(...happenedDrafts(infos.get(x.id)!, ctx.plan, atOf(state.grid, x.from), atOf(state.grid, x.to), x.bg))
    taken.push(x.id)
  }
  return { drafts, taken, skipped: [...asked].filter((id) => !offered.has(id)) }
}
