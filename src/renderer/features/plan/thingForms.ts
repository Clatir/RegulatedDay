/**
 * The forms of the windows „+ Nowa…” (D463) and ✎ (D514) of a block's panel – a routine's, a variant's, a subcategory's – and the steps as
 * they are saved: plain data shared by the windows (`NewThingDialogs`, `EditThingDialogs`) and what an edit changes (`editChanges`), so
 * that no module without a component imports one (T1338).
 */
import type { Costs } from '@shared/model/categories'
import type { RoutineStep } from '@shared/model/routines'

/** `costs` (D512, D514): the routine's own cost (of the whole block, D695), null – „jak podkategoria”; left out – not in the form (the window of a new routine). */
export type RoutineForm = { name: string; normal: RoutineStep[]; worse: RoutineStep[]; costs?: Costs | null }

/** The place: one of the three, or `VARIANT_PLACE_SAME` (`settings/categoryFields`) – „miejsce jak podkategoria”. */
export type VariantForm = { name: string; same: boolean; costs: Costs; place: string; /** D662: its own default length; null – its subcategory's. */ defaultMin: number | null }

export type CategoryForm = {
  name: string
  /** Its category of the tree (D510). */
  group: string
  cls: 'work' | 'life' | 'free'
  place: 'computer' | 'passive' | 'away'
  color: string | null
  calendar: string
  costs: Costs
  flags: Record<string, boolean>
  /** D662: the default length of its new blocks; null – none. */
  defaultMin: number | null
  /** D1041–D1043: its „Zaczyna się sam” / „Kończy się sam” – true / false; null or left out – „domyślnie”. */
  autoStart?: boolean | null
  autoEnd?: boolean | null
}

/** The steps as they are saved: a step without a name falls out. */
export const cleanSteps = (steps: readonly RoutineStep[]): RoutineStep[] => steps.filter((s) => s.name.trim()).map((s) => ({ ...s, name: s.name.trim() }))
