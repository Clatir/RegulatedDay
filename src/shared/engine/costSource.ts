/**
 * „Zapisz na stałe w <źródło>” (D649, uogólnia D640): where the cost of a day's block comes from, the nearest source by the order of a block's cost (D512 –
 * the template's own → the routine's → the variant's → the subcategory's), one button for it (T3020). A block of a template (`tileTemplateOf`) – its
 * template (D640); else a block of the kind „rutyna” with its routine – the routine; else one with a variant – the variant; else its subcategory. No button:
 * an occurrence of a series (its own question of the scope), a buffer of decompression, a subcategory archived or not known now, a routine or a variant
 * in the archive that still gives the block its cost (one that gives none – the next source). Pure – the window builds the save.
 */
import type { CategoryRules, Costs } from '../model/categories'
import { costsOf } from '../model/categories'
import type { PlanBlock, Template, TemplateVersion } from '../model/plan'
import type { RdFile } from '../model/rd'
import { categoryName } from '../model/rd'
import { routineCostApplies, type Routine } from '../model/routines'
import { tileTemplateOf } from './templateCost'

/** The source of a block's cost a button writes to (D649). */
export type CostSourceOf =
  | { kind: 'template'; name: string; template: Template; version: TemplateVersion; block: PlanBlock }
  | { kind: 'routine'; name: string; routine: Routine; categoryId: string; variantId: string | null }
  | { kind: 'variant'; name: string; categoryId: string; variantId: string }
  | { kind: 'category'; name: string; categoryId: string }

export type CostSourceKind = CostSourceOf['kind']

/**
 * The nearest source of the block's cost (T3020, P1 – one button): `settings` – the categories in force today (the change is from today), `rd` – their
 * names. A layer's block (a session, a lecture, a class of a „zjazd”) – its variant or subcategory (P2, T3021); null – no button.
 */
export function costSourceOf(
  b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'categoryId' | 'variantId' | 'routine'> | null | undefined,
  date: string,
  o: { templates: readonly Template[]; routines: readonly Routine[]; categories: Readonly<Record<string, CategoryRules | undefined>>; rd: Pick<RdFile, 'categories'> }
): CostSourceOf | null {
  if (!b || b.origin === 'series' || b.origin === 'decompress') return null
  if (b.origin === 'template') {
    const t = tileTemplateOf(o.templates, b, date)
    if (t) return { kind: 'template', name: t.template.name, ...t }
  }
  const rules = Object.hasOwn(o.categories, b.categoryId) ? o.categories[b.categoryId] : undefined
  if (!rules || o.rd.categories[b.categoryId]?.archived) return null
  // A routine or a variant in the archive that still gives the block its cost: no button (T3021 – a write to a thing archived is not what the window
  // shows; never a source the block does not use). One that gives none – the next source.
  if (b.routine && routineCostApplies(o.categories, b.categoryId)) {
    const routine = o.routines.find((r) => r.id === b.routine)
    if (routine && !routine.archived) return { kind: 'routine', name: routine.name, routine, categoryId: b.categoryId, variantId: b.variantId }
    if (routine?.costs) return null
  }
  if (b.variantId) {
    const v = rules.variants.find((x) => x.id === b.variantId)
    if (v && !v.archived) return { kind: 'variant', name: v.name, categoryId: b.categoryId, variantId: v.id }
    if (v?.costs) return null
  }
  return { kind: 'category', name: categoryName(o.rd, b.categoryId), categoryId: b.categoryId }
}

/**
 * What a source of a routine, a variant or a subcategory gives a block of it now (the block without its own cost): the routine's own, else the variant's or
 * the subcategory's (D512). The button has nothing to do when this is the cost the window shows.
 */
export function sourceCosts(s: Exclude<CostSourceOf, { kind: 'template' }>, categories: Readonly<Record<string, CategoryRules | undefined>>): Costs | null {
  const rules = categories[s.categoryId]
  if (!rules) return null
  if (s.kind === 'routine') return s.routine.costs ?? costsOf(rules, s.variantId)
  if (s.kind === 'variant') return costsOf(rules, s.variantId)
  return rules.costs
}

/** The words of the button (D649, T3022): „Zapisz na stałe w szablonie / rutynie / wariancie / podkategorii „X””. */
export const SOURCE_WHERE: Record<CostSourceKind, string> = { template: 'szablonie', routine: 'rutynie', variant: 'wariancie', category: 'podkategorii' }
export const sourceLabel = (kind: CostSourceKind, name: string): string => `Zapisz na stałe w ${SOURCE_WHERE[kind]} „${name}”`
