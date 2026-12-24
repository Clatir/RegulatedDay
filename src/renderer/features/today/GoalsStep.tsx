/**
 * The fields of the morning's row „Cele na <miesiąc>” („ustaw ▸”, D356, D360, D1108), unfolded under it: the numbers start as the month before's (from the
 * window's own data, clamped to this month's range) – change, clear or take them as they are; „Zatwierdź” writes them. The goals can be set on „Tydzień” at
 * any moment; nothing is blocked by them (D72).
 */
import { previousMonth, type GoalArea, type GoalsPatch } from '@shared/model/goals'
import { useData } from '../../store/data'
import { GoalFields } from '../week/GoalFields'
import { monthName } from '../week/weekText'
import { suggestedGoalsOf } from './goalsStepLogic'

/** `own` – the numbers you changed (null – cleared); the rest the month before's. */
export function GoalsStep({ month, own, onChange }: { month: string; own: GoalsPatch; onChange: (own: GoalsPatch) => void }) {
  const goals = useData((s) => s.rd.goals)
  const suggested = suggestedGoalsOf(month, goals)
  const values = { ...suggested, ...own }
  const taken = (Object.keys(suggested) as GoalArea[]).some((a) => suggested[a] != null && !(a in own))
  return (
    <div className="flex flex-col gap-2.5" data-testid="goals-step">
      <span className="text-[12px] text-muted">liczba na miesiąc – nic nie blokuje; w „Tydzień” ustawisz je w każdej chwili</span>
      <GoalFields month={month} values={values} onChange={(area, v) => onChange({ ...own, [area]: v })} prefix="goals-step" />
      {taken && (
        <span className="text-[12px] text-muted" data-testid="goals-step-previous">
          Liczby z poprzedniego miesiąca ({monthName(previousMonth(month))}) – zmień je, wyczyść albo zostaw.
        </span>
      )}
    </div>
  )
}
