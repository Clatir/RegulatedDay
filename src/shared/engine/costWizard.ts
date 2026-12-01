/**
 * The cost configurator (D722–D733, T3480–): a pure plan of an interview that sets the four costs of the subcategories, their variants
 * (the ways of regeneration too – variants of „Regeneracja”) and the routines. Nothing here reads files or writes: the settings window
 * gives the sources, the draft lives in rd.json (`costWizard.*` leaf fields, D732 p. 2), the one write and its „Cofnij” are the renderer's
 * (`features/costWizard/costWizardSave.ts`).
 *
 * CONTRACT (written first by the coordinator, T3480): the types and signatures below are what the screens build on – the implementer may add,
 * never rename or drop without telling the coordinator.
 */
import type { Category, Costs, Pool } from '../model/categories'
import type { CategoryGroup } from '../model/categoryTree'
import type { Routine } from '../model/routines'

/** D725: the six numbers of the scale, ascending, 1…100 – the cost words; the regeneration words are the same numbers below 0. */
export type WizardScale = readonly [number, number, number, number, number, number]
export const DEFAULT_SCALE: WizardScale = [3, 6, 10, 15, 25, 40]
export const COST_WORDS = ['bardzo lekko', 'lekko', 'normalnie', 'ciężko', 'bardzo ciężko', 'ekstremalnie ciężko'] as const
export const REGEN_WORDS = ['regeneruje bardzo słabo', 'regeneruje słabo', 'regeneruje normalnie', 'regeneruje mocno', 'regeneruje bardzo mocno', 'regeneruje ekstremalnie'] as const
export const NEUTRAL_WORD = 'obojętne'

/**
 * A word of the scale: −6…6 (0 – „obojętne”; 1…6 – `COST_WORDS[n-1]`; −1…−6 – `REGEN_WORDS[-n-1]`). Its number: `wordValue`.
 */
export type WordStep = -6 | -5 | -4 | -3 | -2 | -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6

/** What can carry a cost (D723). `key`: `c:<categoryId>`, `v:<categoryId>/<variantId>`, `r:<routineId>`. */
export type ItemKind = 'category' | 'variant' | 'routine'

/**
 * D732 p. 4: `manual` – yours (a subcategory of yours or a built-in one whose costs differ from the starting ones; a variant or a routine
 * with costs of its own); `default` – a built-in subcategory (or a starting variant with own costs) at its starting costs; `unset` – a
 * variant or a routine without costs of its own (it costs as its subcategory).
 */
export type ItemOrigin = 'manual' | 'default' | 'unset'

export interface WizardItem {
  key: string
  kind: ItemKind
  name: string
  /** The group the list shows it under (D727: „pogrupowana po kategoriach” – the groups of the category tree; routines – „Rutyny”). */
  groupId: string
  groupName: string
  /** A variant: its subcategory's key (D723: under it, „↳”, starts from its place). */
  parentKey: string | null
  /** D724, D732 p. 3: the typical block in minutes; `typicalDefault` – none of its own, 60 min shown as „· 1 h (domyślnie)”. */
  typicalMin: number
  typicalDefault: boolean
  /** The costs a block of it has now (own, else inherited). */
  current: Costs
  origin: ItemOrigin
}

/** One answer of a pattern (D726). */
export interface PatternPick {
  key: string
  word: WordStep
}

export interface PoolPatterns {
  light: PatternPick | null
  heavy: PatternPick | null
  regen: PatternPick | null
}

/** D728: a manually set item – „Zostaw” (keep) or „Ustal od nowa” (redo); none yet – not asked. */
export type ManualChoice = 'keep' | 'redo'

/** The steps (D726–D729): 0 „Wzorce”, 1–4 the pools in `POOLS` order, 5 „Podsumowanie”. */
export type WizardStep = 0 | 1 | 2 | 3 | 4 | 5

/** The draft (D730): saved as it goes, resumed from the settings; on save it becomes the hint of the next run (`WizardHint`). */
export interface WizardDraft {
  v: 1
  /** ISO time it was begun. */
  begun: string
  step: WizardStep
  scale: WizardScale
  patterns: Record<Pool, PoolPatterns>
  /** The numbers set: item key → pool → integer −100…100. A pool absent – unset in this run (D727: stays as it is). */
  values: Record<string, Partial<Record<Pool, number>>>
  choices: Record<string, ManualChoice>
  /** Summary rows unticked (D729) – item keys. */
  unticked: string[]
}

/** What the next run starts from (D730): the patterns and the places of the last saved run. */
export interface WizardHint {
  saved: string
  patterns: Record<Pool, PoolPatterns>
  values: Record<string, Partial<Record<Pool, number>>>
}

export interface WizardSources {
  categories: readonly Category[]
  routines: readonly Routine[]
  groups: readonly CategoryGroup[]
  /** rd.json's meta of the subcategories (names, groups) – the `TreeSource.categories` of the tree. */
  meta: Readonly<Record<string, { name?: string; group?: string; archived?: boolean } | undefined>>
}

/** One row of the summary (D729). */
export interface SummaryRow {
  key: string
  name: string
  kind: ItemKind
  before: Costs
  after: Costs
  /** Pools whose number changes. */
  changed: Pool[]
  /** „Zostaw” – shown without a tick box. */
  kept: boolean
  /** Ticked (not in `unticked`) and with a change – it is written. */
  writes: boolean
  /** The text of „Skąd”: „podkategoria”, „wariant”, „rutyna”, „regeneracja”, „było domyślne”, „„Zostaw” – Twoje”, „odznaczone”. */
  source: string
}

const todo = (): never => {
  throw new Error('costWizard: not implemented yet')
}

/** The items in list order: by group (tree order), each subcategory followed by its variants; then the routines. Archived – none. */
export function wizardItems(_src: WizardSources): WizardItem[] {
  return todo()
}

/** The number of a word on a scale (0 for 0). */
export function wordValue(_scale: WizardScale, _word: WordStep): number {
  return todo()
}

/** The word of a number: exact – its word; between two – „normalnie–ciężko” (both words, „regeneruje …–…” below 0); beyond the last – the last. */
export function wordOf(_scale: WizardScale, _value: number): string {
  return todo()
}

/** A scale typed on the first step: six integers 1…100, strictly ascending – else null (the field shows it wrong, the scale stays). */
export function scaleFrom(_v: unknown): WizardScale | null {
  return todo()
}

/** A new draft: the scale given, the patterns and values of the hint (D730), no choices. */
export function newDraft(_scale: WizardScale, _hint: WizardHint | null, _now: string): WizardDraft {
  return todo()
}

/** A draft read from rd.json, validated (unknown keys of items kept – the item may be on the other computer's list only); bad – null. */
export function draftFrom(_v: unknown): WizardDraft | null {
  return todo()
}

export function hintFrom(_v: unknown): WizardHint | null {
  return todo()
}

/**
 * The number a row shows for a pool: the draft's; else a pattern's (D726 – a pattern sets its item); else for a variant without one its
 * subcategory's draft number (D723 – starts from its place); else none (unset – the row shows the current number as „było”).
 */
export function shownValue(_items: readonly WizardItem[], _draft: WizardDraft, _key: string, _pool: Pool): number | null {
  return todo()
}

/** The tab counter (D727): items with a number in the pool / all items. */
export function poolCount(_items: readonly WizardItem[], _draft: WizardDraft, _pool: Pool): { set: number; all: number } {
  return todo()
}

/**
 * The summary (D729): a row for every item with a number in some pool or a „Zostaw”; `after` – the pools set, the rest as now (a variant or
 * routine without costs of its own: the rest from its subcategory's `after`, T3481).
 */
export function summaryRows(_items: readonly WizardItem[], _draft: WizardDraft): SummaryRow[] {
  return todo()
}

/** D733 „drabinka”: the rows' items of one pool from the lightest (most regenerating) to the heaviest by `after`. */
export function ladder(_rows: readonly SummaryRow[], _pool: Pool): SummaryRow[] {
  return todo()
}
