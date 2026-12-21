/**
 * „Równolegle z „…”” of „Zaplanuj…” (D694): a sprawa (a group of sprawy) planned beside a block of the day – as a block dropped onto it
 * (D492): in its group from the group's start with its own length (a group begun – from now, waiting for its „Zacznij”), a full group – right
 * after it. The facts of the day the rule needs (`BesideSpec`) are counted here once on the window's day, the preview (`planningOf`,
 * `planningOfGroup`) places the new blocks with them and the write (`planCase`, `planCases` – `casePlan`) gets the very same: oś = zapis.
 * Without a DOM.
 */
import type { DayContext, DayState } from '@shared/engine/day'
import type { BesideSpec } from '@shared/engine/parallel'
import { ownLogicalMinuteOf } from '@shared/time/day'
import type { DayModel } from '../../store/day'
import { axisEndOf } from '../today/dayPush'

/** What the window asks for: the block chosen and „Najwięcej bloków naraz” (`rd.general.parallelMax`). */
export interface BesideAsk {
  target: string
  max: number
}

/**
 * What a planning beside a block comes to (D694): `join` – in the group of `root`, `full` – right after it (the note `parallelFullText`),
 * `same` – the sprawa is beside it already (nothing changes), `refused` – no place beside it (a buffer of decompression, a block past, not in
 * the plan, its group's start not known): nothing is planned.
 */
export type BesideOutcome = { kind: 'join' | 'full'; root: string } | { kind: 'same' } | { kind: 'refused' }

/** The minute „now” of a planning beside a begun group (D694): the logical minute of `date` at `now`, whole (the second pass of a doubled hour – 03:00, CZ-1). */
export const besideNowMin = (date: string, now: number): number => Math.floor(ownLogicalMinuteOf(date, now))

/**
 * The facts of `model`'s day a planning beside `ask.target` needs (D694), as „Dziś” has them: the ends of the blocks on the axis of `day`
 * (the day the planning counts on – without the sprawy's own blocks of before, `axisEndOf`), begun by the day's log, and past – ended,
 * parked or cancelled before it began, not begun with its place on the axis over by now (today), every block of a day gone by – the
 * blocks „Dziś” dims (`dayAxis`), never a target of a drop either.
 */
export function besideSpecOf(model: Pick<DayModel, 'date' | 'ctx' | 'state'>, day: { ctx: DayContext; state: DayState }, today: string, ask: BesideAsk): BesideSpec {
  const isToday = model.date === today
  const endOf = axisEndOf(day, isToday)
  const facts = model.state.facts.blocks
  const nowMin = besideNowMin(model.date, model.ctx.now)
  return {
    target: ask.target,
    max: ask.max,
    endOf,
    begun: (id) => facts.get(id)?.startedAt != null,
    past: (id) => {
      if (model.date < today) return true
      const f = facts.get(id)
      if (f?.endedAt != null) return true
      if (f?.startedAt != null) return false
      if (f?.parkedAt != null || f?.cancelledAt != null) return true
      if (!isToday) return false
      const end = endOf(id)
      return end != null && end <= nowMin
    }
  }
}
