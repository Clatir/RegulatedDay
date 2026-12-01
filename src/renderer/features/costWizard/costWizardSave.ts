/**
 * The cost configurator's reads and writes (D729, D730, D732 p. 2; T3482, T3485): the draft, the scale and the hint as leaf fields of rd.json,
 * and the ONE save of the costs with its „Cofnij” (the pattern of `settings/costScale.ts` `applyCostScale`).
 *
 * CONTRACT (written first by the coordinator, T3480): the screens call only these; the implementer may add, never rename or drop without
 * telling the coordinator.
 */
import type { WizardDraft, WizardHint, WizardItem, WizardScale } from '@shared/engine/costWizard'

/** What rd.json holds of the configurator now (the window's store): none – null each. */
export interface WizardStored {
  draft: WizardDraft | null
  scale: WizardScale | null
  hint: WizardHint | null
}

const todo = (): never => {
  throw new Error('costWizardSave: not implemented yet')
}

/** The stored state read from the window's rd.json (a hook – the settings and the configurator re-render when another computer writes it). */
export function useWizardStored(): WizardStored {
  return todo()
}

/** The draft saved (T3482: the screens call it on a step change and after 1.5 s without a move); false – not saved (the toast said why). */
export async function saveDraft(_draft: WizardDraft): Promise<boolean> {
  return todo()
}

/** The scale remembered (D725) – on leaving the first step with a valid scale. */
export async function saveScale(_scale: WizardScale): Promise<boolean> {
  return todo()
}

/** The draft dropped (a new run started over it, T3486). */
export async function dropDraft(): Promise<boolean> {
  return todo()
}

/**
 * „Zapisz N wydarzeń” (D729): the rows that write – one edit (costs from the settings' „Zmiana od”, the draft removed, the hint saved);
 * the line „Zapisano koszty N wydarzeń · Cofnij”. Returns how many items were saved (0 – nothing; null – nothing sent, the toast said why).
 */
export async function applyWizard(_items: readonly WizardItem[], _draft: WizardDraft): Promise<number | null> {
  return todo()
}
