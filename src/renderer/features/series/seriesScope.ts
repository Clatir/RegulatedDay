/**
 * A change of a block's fields and the scope of its series (D401, D501): a block of a series whose change touches what the series keeps
 * asks „Tylko to · To i następne · Cała seria” – the fields of the panel and the cost on the tile in „Dziś”, „3 dni” and „Tydzień” alike,
 * one question and one code. The tile's window asks once while it is open (`picked` – its scope for the next changes).
 */
import type { SeriesScope } from '@shared/api'
import type { Series } from '@shared/model/series'
import { seriesOfBlock } from '@shared/model/series'
import type { PlanBlock } from '@shared/model/plan'
import type { SaveAnswer } from '../../store/data'
import { askScope } from './scopeAsk'
import { changeSeries, changeSeriesWith } from './seriesActions'
import { occurrenceRuleText, seriesBlockPatch, touchesSeries } from './seriesForm'

export interface ScopeOf {
  series: readonly Series[]
  block: PlanBlock
  date: string
  today: string
  name: string
  patch: Partial<PlanBlock>
  /** The scope already picked (the tile's open window): not asked again. */
  picked?: SeriesScope | null
  /**
   * D1078: the scope of the panel (`usePanelScope`) – the first answer holds until the panel closes (or shows another block), for every field and for the steps
   * (`saveBlockSteps` has the same box); asked when empty, filled by the answer. `picked` (the tile's window) goes first.
   */
  remember?: { current: SeriesScope | null }
  /** The block has begun (T3386): a change of its „Regeneracja po bloku” alone is its own, never the series' (as a begun block's cost). */
  begun?: boolean
}

/** The scope of a change: `'only'` – a block of no series or a change the series does not keep; else the scope picked (asked when not given); null – the question closed. */
export async function changeScope(o: ScopeOf): Promise<SeriesScope | null> {
  const of = seriesOfBlock(o.series, o.block, o.date)
  if (!of || !touchesSeries(o.patch)) return 'only'
  if (o.begun && Object.keys(o.patch).every((k) => k === 'regenAfter')) return 'only'
  const held = o.picked ?? o.remember?.current ?? null
  if (held) return held
  const asked = await askScope('change', o.name, occurrenceRuleText(of, o.date, o.today))
  if (asked && o.remember) o.remember.current = asked
  return asked
}

/** „To i następne” or „Cała seria”: the series' change (what of the patch the series keeps), said with „Cofnij”. */
export function changeInSeries(date: string, blockId: string, scope: Exclude<SeriesScope, 'only'>, patch: Partial<PlanBlock>): Promise<SaveAnswer> {
  return changeSeries({ date, blockId }, scope, { block: seriesBlockPatch(patch) }, 'Seria zmieniona')
}

/**
 * The scope first: „To i następne” and „Cała seria” are saved here (the series' change, its answer); the question closed – false, nothing
 * changes; „Tylko to”, a block of no series or a change the series does not keep – `'only'`: the caller makes the day's own edit.
 */
export async function seriesFirst(o: ScopeOf): Promise<SaveAnswer | 'only'> {
  const scope = await changeScope(o)
  if (!scope) return false
  if (scope === 'only') return 'only'
  const { answer, result } = await changeSeriesWith({ date: o.date, blockId: o.block.id }, scope, { block: seriesBlockPatch(o.patch) }, 'Seria zmieniona')
  // The series refused the scope held (it ended, it is gone): the scope goes, the next change asks again (as the steps' – `saveBlockSteps`).
  if (o.remember && o.remember.current === scope && (result?.code === 'ended' || result?.code === 'notFound')) o.remember.current = null
  return answer
}
