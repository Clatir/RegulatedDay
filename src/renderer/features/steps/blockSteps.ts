/**
 * A change of the list „Kroki” of a block of a day, as the panel of „Dziś” makes it (SNT5, D440, D401, D404). A new block
 * before „Dodaj”: its draft (nothing is saved). A block of a series asks the scope as every change of it does – „Tylko to”
 * is this day's block, „To i następne” and „Cała seria” the series with the whole list (the ticks stay the day's, T786);
 * any other block – the day's own (a block of a task: its task too, T792). A tick is never asked (`tickBlockStep`).
 * The scope is asked once for the open panel (T798): the first change of the list picks it (`scope.current`), the next changes
 * of that block keep it until the screen resets it (the panel closed, another block selected). It is kept at once when the
 * question is answered (D443) – before the save, so a quick second change never asks again; a refusal of the scope by the
 * series (it ended, it is gone) takes it back – the next change asks again – a refusal of the change itself, a failed send
 * or a question keeps it; „Anuluj” keeps nothing. „Cofnij” only for a removal (D443): the series API says it when its text is not empty.
 */
import type { RawRecord, SeriesScope } from '@shared/api'
import type { PlanBlock } from '@shared/model/plan'
import { seriesOfBlock, seriesVersionOn, type Series } from '@shared/model/series'
import { ownStepsChanged, routineUnread } from '@shared/model/routineSteps'
import type { StepOp } from '@shared/model/steps'
import { useData, type SaveAnswer } from '../../store/data'
import { featureNow } from '../../store/features'
import { toast } from '../../store/ui'
import { changeBlockSteps, changeSeriesSteps, routinesNow } from '../../store/steps'
import { blockName, type Names } from '../plan/blockView'
import { askScope } from '../series/scopeAsk'
import { occurrenceRuleText } from '../series/seriesForm'
import { stepsAnswer } from './stepsUi'

/**
 * Whether the next change of the list of `b` asks the scope by itself (a block of a series, its scope not picked yet for the
 * panel) – `StepsEditor.removeAsks`: Del then asks no question of its own (D462). A new block's draft never asks.
 */
export function stepsAskScope(o: { date: string; series: readonly Series[]; scope: { current: SeriesScope | null } }, b: PlanBlock, isDraft: boolean, routineList = false): boolean {
  return !isDraft && !routineList && o.scope.current == null && seriesOfBlock(o.series, b, o.date) != null && !seriesOnHiddenRoutine(o.series, b, o.date)
}

/**
 * „Rutyny” put away (D1130) and the series of `b` takes its steps from its routine (it has no list of its own): a change of the day's list is the day's own
 * then, never asked about – as with „Rutyny” shown (T1102): a list of its own written into the series would no longer follow the routine on its other days.
 */
function seriesOnHiddenRoutine(list: readonly Series[], b: PlanBlock, date: string): boolean {
  if (featureNow('routines')) return false
  const s = seriesOfBlock(list, b, date)
  const of = s ? seriesVersionOn(s, b.movedFrom ?? date)?.block : undefined
  return !!of?.routine && !of.steps.length && useData.getState().routines.some((r) => r.id === of.routine && r.normal.length > 0)
}

/**
 * `routineList` – the list shown is the block's routine's (D473): its change is the day's own (T1102 – the routine's steps are
 * not the series', so no scope is asked; the routine's list with the change becomes the day's block's own).
 */
export async function saveBlockSteps(
  o: { date: string; today: string; raw: RawRecord | null | undefined; series: readonly Series[]; names: Names; patchDraft: (steps: PlanBlock['steps']) => void; scope: { current: SeriesScope | null } },
  b: PlanBlock,
  op: StepOp,
  isDraft: boolean,
  routineList = false
): Promise<SaveAnswer> {
  if (isDraft) {
    const next = ownStepsChanged(b, op, routinesNow())
    if ('error' in next) {
      toast(next.error, 'error', 6000)
      return false
    }
    o.patchDraft(next.steps)
    return true
  }
  if (routineList || seriesOnHiddenRoutine(o.series, b, o.date)) return stepsAnswer(op, await changeBlockSteps(o.date, b, op, o.raw))
  const of = seriesOfBlock(o.series, b, o.date)
  // The occurrence's steps may be its routine's, and the routine is not known now (T6892): said before the scope is asked – no scope could be written.
  const now = routinesNow()
  const why = of ? routineUnread(b, now, now.away !== false || !b.steps.length) : null
  if (why) {
    toast(why, 'error', 6000)
    return false
  }
  const scope = of ? (o.scope.current ?? (await askScope('change', blockName(b, o.names), occurrenceRuleText(of, o.date, o.today)))) : 'only'
  if (!scope) return false
  if (of) o.scope.current = scope
  if (scope === 'only') return stepsAnswer(op, await changeBlockSteps(o.date, b, op, o.raw))
  const { answer, refused } = await changeSeriesSteps({ date: o.date, blockId: b.id }, scope, op, op.op === 'remove' ? 'Krok usunięty' : '')
  // The series refused the scope picked (it ended, it is gone – `ended`, `notFound`): the scope goes, the next change asks
  // again; a refusal of the change itself (`invalid`), a send that failed or a question keeps it (D443).
  if (refused && o.scope.current === scope) o.scope.current = null
  return answer
}
