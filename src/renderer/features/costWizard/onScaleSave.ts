/**
 * „Pokaż na skali” – the reads and the ONE save (1.46.0, D734, T3560–): the pattern of `costWizardSave.ts` `applyWizard`, with the block's own cost
 * in the same edit (a day's file, a template's version, a series), and the calibration's felt costs for the marks on the axes (D734 p. 2, D735 p. 4).
 *
 * CONTRACT (written first by the coordinator, T3560): the screens call only these; the implementer may add, never rename or drop without telling.
 */
import type { Costs, Pool } from '@shared/model/categories'
import type { WizardItem } from '@shared/engine/costWizard'
import type { BlockChoice, OnScaleTarget, OnScaleValues } from '@shared/engine/onScale'

const todo = (): never => {
  throw new Error('onScaleSave: not implemented yet')
}

/**
 * „Zapisz N wydarzeń”: one edit – the others (subcategories, variants, routines; from the settings' „Zmiana od”) and the target: an item – as the others;
 * a block – `choice` 'block' its own cost in its file, 'source' its source item; a form – nothing (the dialog gives `self` to the form's `onPick`).
 * The line „Zapisano koszty N wydarzeń · Cofnij”. Returns how many were saved (0 – nothing; null – nothing sent, a toast said why).
 */
export async function applyOnScale(_target: OnScaleTarget, _items: readonly WizardItem[], _values: OnScaleValues, _choice: BlockChoice): Promise<number | null> {
  return todo()
}

/** D734 p. 2, D735 p. 4: what an event actually cost by the check-ins – per pool, with the number of blocks it is from. */
export interface FeltCost {
  /** The estimate per pool (a whole number −100…100); absent – no estimate for the pool. */
  costs: Partial<Costs>
  /** The blocks with a check-in after them that the estimate is from. */
  blocks: number
}

/** D735 p. 4: a mark only from this many blocks; fewer – „za mało danych (n/5)”. */
export const FELT_MIN_BLOCKS = 5

/** The felt costs by item key (`c:`/`v:` – routines have none: the calibration keys no routine), read once a window opens (a hook; none yet – an empty map). */
export function useFeltCosts(): ReadonlyMap<string, FeltCost> {
  return todo()
}

/** The mark of a row's axis: the number, or the text „za mało danych (3/5)”; none – null. */
export function feltMark(_felt: ReadonlyMap<string, FeltCost>, _key: string, _pool: Pool): { value: number | null; title: string } | null {
  return todo()
}
