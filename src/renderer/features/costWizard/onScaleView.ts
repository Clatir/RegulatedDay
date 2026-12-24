/**
 * „Pokaż na skali” without the DOM (1.46.0, D734, D735, T3561): what the window „Na skali: <nazwa>” shows – the list of the other events (the target's
 * row is the window's top), the numbers of every row (always the number it has now, the change over it), the choice of where a block's own numbers go,
 * and the item key a block takes its cost from. The plan of the save itself is `shared/engine/onScale.ts` / `onScaleSave.ts`.
 */
import { categoryKey, newDraft, routineKey, variantKey, wordOf, type WizardDraft, type WizardHint, type WizardItem, type WizardScale } from '@shared/engine/costWizard'
import { excludedKeys, type BlockChoice, type OnScaleTarget, type OnScaleValues } from '@shared/engine/onScale'
import { costNumber } from '@shared/model/blockCosts'
import { POOLS, type CategoryRules, type Costs, type Pool } from '@shared/model/categories'
import { routineCostApplies, type Routine } from '@shared/model/routines'
import { isPattern, type RowView } from './wizardView'

/** Nothing changed yet. */
export const NO_VALUES: OnScaleValues = Object.freeze({ self: Object.freeze({}), others: Object.freeze({}) }) as OnScaleValues

/** The title of the window: „Na skali: Praca głęboka”. */
export const onScaleTitle = (name: string): string => `Na skali: ${name.trim() || 'bez nazwy'}`

/** The button that opens the window (one text in every place that has the four fields). */
export const ON_SCALE_TEXT = 'Pokaż na skali'

/** The choice of a block's own numbers – the first one. */
export const BLOCK_ONLY_TEXT = 'Tylko ten blok'

/** The list under the target: every item but those the window leaves out (`excludedKeys` – the one rule of the list and of the save, T3575). */
export function otherItems(target: OnScaleTarget, items: readonly WizardItem[]): WizardItem[] {
  const out = excludedKeys(target, items)
  return items.filter((i) => !out.has(i.key))
}

/** The number the window has set for an item in a pool (the target's row is `row`); none – null. */
export function pickedValue(values: OnScaleValues, row: Pick<WizardItem, 'key'>, key: string, pool: Pool): number | null {
  const v = key === row.key ? values.self[pool] : Object.hasOwn(values.others, key) ? values.others[key]![pool] : undefined
  return v ?? null
}

/** The number a row shows: the one set; an event without a cost of its own follows its base's number set in this window (T3481); else the cost it has now. */
export function shownScale(row: Pick<WizardItem, 'key'>, values: OnScaleValues, it: WizardItem, pool: Pool, follow: FollowedSource | null = null): number {
  const own = pickedValue(values, row, it.key, pool)
  if (own != null) return own
  const inherited = it.origin === 'unset' && it.baseKey ? pickedValue(values, row, it.baseKey, pool) : null
  // T3601: a block's numbers going to its source (`follow`) are the numbers of every event that costs as the source – the pools the plan really writes (T3615).
  const viaSource = inherited == null && follow != null && it.origin === 'unset' && it.baseKey === follow.key ? (follow.pools[pool] ?? null) : null
  return inherited ?? viaSource ?? it.current[pool]
}

/** The draft the shared list functions (`visibleItems`, `patternTicks`) read: the scale, the patterns of the last run (the ticks), the numbers set in this window. */
export function scaleDraft(scale: WizardScale, hint: WizardHint | null, row: Pick<WizardItem, 'key'>, values: OnScaleValues, now: string): WizardDraft {
  const draft = newDraft(scale, hint, now)
  const picks: WizardDraft['values'] = { ...values.others }
  if (Object.keys(values.self).length) picks[row.key] = values.self
  return { ...draft, values: picks }
}

/** The base an event without a cost of its own follows, by the key of the base: a block of a variant or a routine – „jak wariant”. */
const BASE_WORD: Record<string, string> = { c: 'podkategoria', v: 'wariant', r: 'rutyna' }

/** What a row of the window says: the dot at the number it has (or was moved to), the dashed circle where it was, the words. */
export function scaleRowView(row: Pick<WizardItem, 'key'>, values: OnScaleValues, it: WizardItem, pool: Pool, draft: Pick<WizardDraft, 'scale' | 'patterns'>, follow: FollowedSource | null = null, routinesOn = true): RowView {
  const now = it.current[pool]
  const shown = shownScale(row, values, it, pool, follow)
  const parts = [wordOf(draft.scale, shown)]
  // „jak rutyna” is not said while „Rutyny” are put away (D1130).
  if (it.origin === 'unset' && pickedValue(values, row, it.key, pool) == null && (routinesOn || !it.baseKey?.startsWith('r'))) parts.push(`jak ${BASE_WORD[it.baseKey?.slice(0, 1) ?? 'c'] ?? 'podkategoria'}`)
  if (shown !== now) parts.push(`było ${costNumber(now)}`)
  return { kind: 'set', value: shown, ghost: shown !== now ? now : null, pattern: isPattern(draft.patterns[pool], it.key), text: parts.join(' · ') }
}

/** The number a row is set to in a pool is not the one it has now. */
const moved = (row: WizardItem, values: OnScaleValues, it: WizardItem, pool: Pool): boolean => pickedValue(values, row, it.key, pool) != null && shownScale(row, values, it, pool) !== it.current[pool]

/** How many events (the target too) have a number of this pool set to another than they have now – the tab's counter. */
export function poolChanges(row: WizardItem, items: readonly WizardItem[], values: OnScaleValues, pool: Pool): number {
  return [row, ...items].filter((it) => moved(row, values, it, pool)).length
}

/** The tab: „Głowa”, with „· 2” when two events were moved in the pool. */
export const tabText = (name: string, changes: number): string => (changes > 0 ? `${name} · ${changes}` : name)

/** A number set (or taken back – `null`) on an event in a pool; the change of the target (`key` of its row) goes to `self`. */
export function withScaleValue(values: OnScaleValues, row: Pick<WizardItem, 'key'>, key: string, pool: Pool, value: number | null): OnScaleValues {
  const put = (own: Partial<Record<Pool, number>>): Partial<Record<Pool, number>> => {
    const { [pool]: _was, ...rest } = own
    return value == null ? rest : { ...rest, [pool]: value }
  }
  if (key === row.key) return { ...values, self: put(values.self) }
  const next = put(Object.hasOwn(values.others, key) ? values.others[key]! : {})
  const { [key]: _gone, ...others } = values.others
  return { ...values, others: Object.keys(next).length ? { ...others, [key]: next } : others }
}

/** The target's numbers differ from what it has now (a block's choice and a form's `onPick` are about them). */
export function selfChanged(row: WizardItem, values: OnScaleValues): boolean {
  return POOLS.some((p) => values.self[p] != null && values.self[p] !== row.current[p])
}

/** The costs the form gets back with „Zapisz”: what it had, the pools moved over it. */
export function formCosts(row: WizardItem, values: OnScaleValues): Costs {
  const out = { ...row.current }
  for (const p of POOLS) if (values.self[p] != null) out[p] = values.self[p]!
  return out
}

// --- the choice of a block's own numbers (D734) ---

const SOURCE_WORD: Record<string, string> = { c: 'Podkategoria', v: 'Wariant', r: 'Rutyna' }

/** „Podkategoria Praca – wszystkie bloki bez własnego kosztu” (a variant, a routine likewise). */
export const sourceChoiceText = (item: Pick<WizardItem, 'key' | 'name'>): string => `${SOURCE_WORD[item.key.slice(0, 1)] ?? 'Źródło'} ${item.name} – wszystkie bloki bez własnego kosztu`

/** The item a block takes its cost from, when the list has it (an archived one is not there – the choice is not offered). */
export const sourceItem = (target: OnScaleTarget, items: readonly WizardItem[]): WizardItem | null => (target.kind === 'block' ? (items.find((i) => i.key === target.sourceKey) ?? null) : null)

/** The choice at first (T3590): „Tylko ten blok” for a block with a cost of its own, else its source – the numbers set are for the blocks that take them. */
export const defaultChoice = (target: OnScaleTarget): BlockChoice => (target.kind === 'block' && !target.own ? 'source' : 'block')

/** Whether the window asks where the numbers go: a block target whose numbers were moved, and a source to choose. */
export const asksChoice = (target: OnScaleTarget, items: readonly WizardItem[], row: WizardItem, values: OnScaleValues): boolean => sourceItem(target, items) != null && selfChanged(row, values)

/**
 * What is saved: with no source to choose, the block alone; with the choice hidden (`asks` false – the numbers are back where they were, T3600) the default one,
 * never a choice made before it went.
 */
export const savedChoice = (target: OnScaleTarget, items: readonly WizardItem[], chosen: BlockChoice, asks: boolean): BlockChoice => (sourceItem(target, items) ? (asks ? chosen : defaultChoice(target)) : 'block')

/** T3601, T3615: the source a block's numbers go to and the pools the save really writes there. */
export interface FollowedSource {
  key: string
  pools: Partial<Record<Pool, number>>
}

/**
 * T3601, T3615: with the saved choice 'source' the events costing as the source follow the block's numbers – only the pools the plan writes (`onScalePlan`: a pool at the
 * block's number now is no change, a number is rounded and kept in the range): `self` – the plan's four numbers of the target, `row` – the target's row. None – null.
 */
export function followedSource(target: OnScaleTarget, saving: BlockChoice, self: Costs, row: Pick<WizardItem, 'current'>): FollowedSource | null {
  if (target.kind !== 'block' || saving !== 'source') return null
  const pools: Partial<Record<Pool, number>> = {}
  for (const p of POOLS) if (self[p] !== row.current[p]) pools[p] = self[p]
  return { key: target.sourceKey, pools }
}

/** T3616: the item the calibration's mark of the target's row is read for – an item itself; a block – its source; a form – the item it edits, else the base of a new block (`base`); a new thing – none (what the calibration knows). */
export const feltKeyOf = (target: OnScaleTarget): string | null => (target.kind === 'item' ? target.key : target.kind === 'block' ? target.sourceKey : (target.sourceKey ?? target.base ?? null))

// --- the item key a block takes its cost from ---

/**
 * T3560: the item whose cost the block has when it has none of its own (D512): its routine's when the routine has a cost (of a block of the routine's
 * kind), else its variant's when the variant has one, else its subcategory's.
 */
export function blockSourceKey(b: { categoryId: string; variantId: string | null; routine: string | null }, categories: Readonly<Record<string, CategoryRules | undefined>>, routines: readonly Routine[]): string {
  if (b.routine && routineCostApplies(categories, b.categoryId)) {
    const r = routines.find((x) => x.id === b.routine)
    if (r?.costs) return routineKey(r.id)
  }
  if (b.variantId && categories[b.categoryId]?.variants.find((v) => v.id === b.variantId)?.costs) return variantKey(b.categoryId, b.variantId)
  return categoryKey(b.categoryId)
}
