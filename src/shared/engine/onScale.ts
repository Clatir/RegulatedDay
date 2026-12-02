/**
 * „Pokaż na skali” (1.46.0, D734 p. 1, D735 p. 3; T3560–): one event on the scale of the others – the configurator for one event. The event on top,
 * under it the other events of the pool (tabs G·E·B·C) with the sliders of the configurator (D727); ONE save „Zapisz N wydarzeń · Cofnij”. A block
 * (of a day, a template, a series): its own numbers go – at the save's choice – to „tylko ten blok” (its own cost) or to its source (subcategory /
 * variant / routine, every block of it without its own cost).
 *
 * CONTRACT (written first by the coordinator, T3560): the screens build on these; the implementer may add, never rename or drop without telling.
 */
import type { Costs, Pool } from '../model/categories'
import type { WizardItem } from './costWizard'

/** What the dialog was opened from. */
export type OnScaleTarget =
  | { kind: 'item'; key: string }
  | {
      kind: 'block'
      /** Where the block lies: a day's file, a template's version, a series. */
      where: 'day' | 'template' | 'series'
      /** The day (`where: 'day'`), the template's id / the series' id otherwise. */
      ref: string
      /** The template's version date (`where: 'template'`); null otherwise. */
      version: string | null
      blockId: string
      name: string
      /** The item key the block takes its cost from (variant, else subcategory; the routine's when it has a routine with costs). */
      sourceKey: string
      /** The block's costs now, and whether they are its own. */
      costs: Costs
      own: boolean
      typicalMin: number
    }
  /** A form not saved yet (a new block, a new subcategory): the event's numbers go back to the form (`onPick`), the others are written. */
  | { kind: 'form'; name: string; costs: Costs; sourceKey: string | null; typicalMin: number }

/** D734: where a block's own numbers go. */
export type BlockChoice = 'block' | 'source'

/** The numbers of the dialog: the target's (`self`), the others' (item key → pool → number) – as the configurator's draft values. */
export interface OnScaleValues {
  self: Partial<Record<Pool, number>>
  others: Record<string, Partial<Record<Pool, number>>>
}

const todo = (): never => {
  throw new Error('onScale: not implemented yet')
}

/** The target's row as the list shows it on top (name, typical length, current costs); for an item – the item of the list. */
export function targetRow(_target: OnScaleTarget, _items: readonly WizardItem[]): WizardItem {
  return todo()
}

/** How many events a save writes (the button „Zapisz N wydarzeń”): the target when its numbers differ, plus every other with a change. */
export function onScaleCount(_target: OnScaleTarget, _items: readonly WizardItem[], _values: OnScaleValues): number {
  return todo()
}
