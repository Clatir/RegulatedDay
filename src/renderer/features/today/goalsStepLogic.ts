/**
 * The logic of the morning's row „Cele na <miesiąc>” (D356, D360, D1108): when it stands and which numbers its fields start with. A goal blocks nothing
 * (D72); „Zatwierdź” writes what the row says – „nie teraz” (the day's `asked`, it asks next time), the numbers, or „pomiń w tym miesiącu”.
 */
import { GOAL_AREAS, goalRange, previousMonth, type GoalArea, type GoalsPatch, type MonthGoals } from '@shared/model/goals'
import type { GoalValues } from '../week/GoalFields'

// When the row stands: shared with the bar's „Zatwierdź” (D1109).
export { goalsStepOpen } from '@shared/engine/morningInput'

/** The month before's goals taken over for `month`: a number above the new month's range is cut to it (29–31 days of regeneration). */
export function suggestedGoals(month: string, previous: Partial<Record<GoalArea, number | null>> | null | undefined): GoalValues {
  const out: GoalValues = { study: null, regen: null, trading: null }
  for (const area of GOAL_AREAS) {
    const v = previous?.[area]
    if (v != null) out[area] = Math.min(Math.max(v, goalRange(area, month)[0]), goalRange(area, month)[1])
  }
  return out
}

/** The same from the goals of every month as the window holds them (`rd.goals`): no count of a month's progress is needed. */
export const suggestedGoalsOf = (month: string, goals: Readonly<Record<string, MonthGoals>>): GoalValues => suggestedGoals(month, goals[previousMonth(month)])

/** The numbers that are set (an empty field is no goal). */
export function stepPatch(values: GoalValues): GoalsPatch {
  const patch: GoalsPatch = {}
  for (const a of GOAL_AREAS) if (values[a] != null) patch[a] = values[a]
  return patch
}
