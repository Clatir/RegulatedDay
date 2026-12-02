/**
 * The cost configurator (D722–D733, T3480–): a pure plan of an interview that sets the four costs of the subcategories, their variants
 * (the ways of regeneration too – variants of „Regeneracja”) and the routines. Nothing here reads files or writes: the settings window
 * gives the sources, the draft lives in rd.json (`costWizard.*` leaf fields, D732 p. 2), the one write and its „Cofnij” are the renderer's
 * (`features/costWizard/costWizardSave.ts`).
 *
 * CONTRACT (written first by the coordinator, T3480): the types and signatures below are what the screens build on – the implementer may add,
 * never rename or drop without telling the coordinator.
 */
import { COST_MAX, COST_MIN, sameCosts } from '../model/blockCosts'
import { DEFAULT_CATEGORIES, POOLS, REGEN_CATEGORY, type Category, type CategoryRules, type Costs, type Pool, type Variant } from '../model/categories'
import { categoryTree, changeVariant, type CategoryGroup, type VariantEntry } from '../model/categoryTree'
import { categoryName, type RdFile } from '../model/rd'
import { routineMinutes, type Routine } from '../model/routines'
import type { RulesSettings } from '../model/settings'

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
  /**
   * Added by the implementer (T3487): the item whose costs a variant or a routine takes while it has none of its own – a variant's subcategory
   * (`parentKey`), a routine's the first subcategory of the kind „rutyna” (as „Rutyny” shows it, `routineCostShown`); absent – none (a
   * subcategory; a routine with no such subcategory). The pools of such an item left unset take that item's `after` (T3481).
   */
  baseKey?: string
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
  /**
   * T3548: a row that writes an item without costs of its own with a base (`baseKey`, an archived one too) – the pools not in `changed` whose
   * number it takes over from its base and keeps as its own: they stop following the base. Any other row (no base – nothing to follow) – none.
   */
  copied: Pool[]
  /** „Zostaw” – shown without a tick box. */
  kept: boolean
  /** Ticked (not in `unticked`) and with a change – it is written. */
  writes: boolean
  /** The text of „Skąd”: „podkategoria”, „wariant”, „rutyna”, „regeneracja”, „było domyślne”, „„Zostaw” – Twoje”, „odznaczone”. */
  source: string
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The group the routines stand under on the list (after every group of the tree; never an id of the tree – those are `g-…` or random). */
export const ROUTINES_GROUP = 'routines'
export const ROUTINES_GROUP_NAME = 'Rutyny'

/** D732 p. 3: the typical block of an item with no length of its own – „· 1 h (domyślnie)”. */
export const DEFAULT_TYPICAL_MIN = 60

/**
 * T3283 (D697 p. 3; T3488): the typical blocks the starting costs of the whole block were counted for, where they are not 60 min – a starting
 * subcategory (its id) without a default length of its own has this one (its variants too, unless they have their own).
 */
export const STARTING_TYPICAL_MIN: Readonly<Record<string, number>> = { sesja: 180, wyklad: 90, regeneracja: 20 }

/** The keys of the items (T3480). */
export const categoryKey = (id: string): string => `c:${id}`
export const variantKey = (categoryId: string, variantId: string): string => `v:${categoryId}/${variantId}`
export const routineKey = (id: string): string => `r:${id}`

const STARTING = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]))

/**
 * The sources as the settings window has them (T3487): the subcategories of the settings in force (`settings` – of the date of the change, as
 * the save reads them) with their names and archive from rd.json, its groups and meta, the routines.
 */
export function wizardSourcesOf(settings: Pick<RulesSettings, 'categories'>, rd: Pick<RdFile, 'categories' | 'categoryGroups'>, routines: readonly Routine[]): WizardSources {
  const categories: Category[] = Object.entries(settings.categories).map(([id, rules]) => ({ ...rules, id, name: categoryName(rd, id), archived: rd.categories[id]?.archived === true }))
  return { categories, routines, groups: rd.categoryGroups, meta: rd.categories }
}

/** The typical block of a subcategory (and a variant: its own first) – its default length, else the starting one of T3283; none – 60 min, by default. */
function typicalOf(cat: Category, v?: Variant): { typicalMin: number; typicalDefault: boolean } {
  const own = v?.defaultMin ?? cat.defaultMin ?? (Object.hasOwn(STARTING_TYPICAL_MIN, cat.id) ? STARTING_TYPICAL_MIN[cat.id] : undefined)
  return own != null && own > 0 ? { typicalMin: own, typicalDefault: false } : { typicalMin: DEFAULT_TYPICAL_MIN, typicalDefault: true }
}

/** D732 p. 4: a starting subcategory at its starting costs – „domyślne”; any other – yours. */
const categoryOrigin = (cat: Category): ItemOrigin => {
  const start = STARTING.get(cat.id)
  return start && sameCosts(start.costs, cat.costs) ? 'default' : 'manual'
}

/** D732 p. 4: a variant without costs of its own – unset; a starting one at its starting costs – „domyślne”; any other with costs – yours. */
const variantOrigin = (categoryId: string, v: Variant): ItemOrigin => {
  if (!v.costs) return 'unset'
  const start = STARTING.get(categoryId)?.variants.find((x) => x.id === v.id)?.costs
  return start && sameCosts(start, v.costs) ? 'default' : 'manual'
}

const NO_COSTS: Costs = Object.freeze({ head: 0, emotions: 0, senses: 0, body: 0 })

/** The items in list order: by group (tree order), each subcategory followed by its variants; then the routines. Archived – none. */
export function wizardItems(src: WizardSources): WizardItem[] {
  const live = src.categories.filter((c) => !c.archived)
  const byId = new Map(live.map((c) => [c.id, c]))
  const rules: Record<string, CategoryRules> = Object.fromEntries(live.map((c) => [c.id, c]))
  const out: WizardItem[] = []
  for (const { group, categories } of categoryTree({ categoryGroups: src.groups, categories: src.meta }, rules)) {
    for (const id of categories) {
      const cat = byId.get(id)!
      const key = categoryKey(id)
      out.push({ key, kind: 'category', name: cat.name, groupId: group.id, groupName: group.name, parentKey: null, ...typicalOf(cat), current: cat.costs, origin: categoryOrigin(cat) })
      for (const v of cat.variants) {
        if (v.archived) continue
        out.push({ key: variantKey(id, v.id), kind: 'variant', name: v.name, groupId: group.id, groupName: group.name, parentKey: key, ...typicalOf(cat, v), current: v.costs ?? cat.costs, origin: variantOrigin(id, v), baseKey: key })
      }
    }
  }
  // A routine without a cost of its own costs as the first subcategory of the kind „rutyna” (`routineCostShown`; an archived one too – it still counts).
  const base = src.categories.find((c) => c.kind === 'routine')
  const routines = src.routines.filter((r) => !r.archived).sort((a, b) => a.name.localeCompare(b.name, 'pl') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const r of routines) {
    const min = routineMinutes(r, 'normal')
    out.push({
      key: routineKey(r.id),
      kind: 'routine',
      name: r.name,
      groupId: ROUTINES_GROUP,
      groupName: ROUTINES_GROUP_NAME,
      parentKey: null,
      // D732 p. 3: the steps of the usual version; none – 60 min by default.
      ...(r.normal.length && min > 0 ? { typicalMin: min, typicalDefault: false } : { typicalMin: DEFAULT_TYPICAL_MIN, typicalDefault: true }),
      current: r.costs ?? base?.costs ?? NO_COSTS,
      origin: r.costs ? 'manual' : 'unset',
      ...(base ? { baseKey: categoryKey(base.id) } : {})
    })
  }
  return out
}

/** The text of a word (−6…6). */
export const wordText = (word: WordStep): string => (word === 0 ? NEUTRAL_WORD : word > 0 ? COST_WORDS[word - 1]! : REGEN_WORDS[-word - 1]!)

/** The number of a word on a scale (0 for 0). */
export function wordValue(scale: WizardScale, word: WordStep): number {
  if (word === 0) return 0
  return word > 0 ? scale[word - 1]! : -scale[-word - 1]!
}

const REGEN_PREFIX = 'regeneruje '

/** The word of a number: exact – its word; between two – „normalnie–ciężko” (both words, „regeneruje …–…” below 0); beyond the last – the last. */
export function wordOf(scale: WizardScale, value: number): string {
  if (value === 0) return NEUTRAL_WORD
  const words = value > 0 ? COST_WORDS : REGEN_WORDS
  const a = Math.abs(value)
  for (let i = 0; i < scale.length; i++) {
    if (a === scale[i]) return words[i]!
    if (a > scale[i]!) continue
    // Between 0 and the first word – the first word; between two words – both (below 0 one „regeneruje” in front).
    if (i === 0) return words[0]!
    return value > 0 ? `${words[i - 1]}–${words[i]}` : `${REGEN_PREFIX}${words[i - 1]!.slice(REGEN_PREFIX.length)}–${words[i]!.slice(REGEN_PREFIX.length)}`
  }
  return words[words.length - 1]!
}

/** A scale typed on the first step: six integers 1…100, strictly ascending – else null (the field shows it wrong, the scale stays). */
export function scaleFrom(v: unknown): WizardScale | null {
  if (!Array.isArray(v) || v.length !== 6) return null
  for (let i = 0; i < 6; i++) {
    const x: unknown = v[i]
    if (typeof x !== 'number' || !Number.isInteger(x) || x < 1 || x > COST_MAX) return null
    if (i > 0 && !(x > (v[i - 1] as number))) return null
  }
  return [...v] as unknown as WizardScale
}

const emptyPatterns = (): Record<Pool, PoolPatterns> => Object.fromEntries(POOLS.map((p) => [p, { light: null, heavy: null, regen: null }])) as Record<Pool, PoolPatterns>
const copyPatterns = (p: Record<Pool, PoolPatterns>): Record<Pool, PoolPatterns> =>
  Object.fromEntries(POOLS.map((pool) => [pool, { light: p[pool].light && { ...p[pool].light }, heavy: p[pool].heavy && { ...p[pool].heavy }, regen: p[pool].regen && { ...p[pool].regen } }])) as Record<Pool, PoolPatterns>

/**
 * A new draft: the scale given, the patterns of the hint (D730 – „wzorce jak ostatnio”), no numbers, no choices. T3502: the hint's places are
 * never numbers of the run (they would write over a cost changed by hand since) – only marks on the axis (`hintValue`).
 */
export function newDraft(scale: WizardScale, hint: WizardHint | null, now: string): WizardDraft {
  return { v: 1, begun: now, step: 0, scale: [...scale] as unknown as WizardScale, patterns: hint ? copyPatterns(hint.patterns) : emptyPatterns(), values: {}, choices: {}, unticked: [] }
}

/**
 * T3502: the mark of the last run's place of an item in a pool (`items` – the list, for the cost it has now): the hint's number; none, an item
 * not on the list, or the number it has now (the mark would say nothing) – null.
 */
export function hintValue(hint: WizardHint | null, key: string, pool: Pool, items: readonly WizardItem[]): number | null {
  if (!hint || !Object.hasOwn(hint.values, key)) return null
  const v = hint.values[key]![pool]
  const it = items.find((x) => x.key === key)
  return v == null || !it || it.current[pool] === v ? null : v
}

const isTime = (v: unknown): v is string => typeof v === 'string' && v !== '' && Number.isFinite(Date.parse(v))
const isWord = (v: unknown): v is WordStep => typeof v === 'number' && Number.isInteger(v) && v >= -6 && v <= 6
const isCost = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= COST_MIN && v <= COST_MAX

const pickFrom = (v: unknown): PatternPick | null => (isPlain(v) && typeof v.key === 'string' && v.key !== '' && isWord(v.word) ? { key: v.key, word: v.word } : null)

/** The patterns as read: each pool, each of the three – a pick or none (a bad one is none). */
function patternsFrom(v: unknown): Record<Pool, PoolPatterns> {
  const r = isPlain(v) ? v : {}
  return Object.fromEntries(
    POOLS.map((pool) => {
      const p = isPlain(r[pool]) ? (r[pool] as Record<string, unknown>) : {}
      return [pool, { light: pickFrom(p.light), heavy: pickFrom(p.heavy), regen: pickFrom(p.regen) }]
    })
  ) as Record<Pool, PoolPatterns>
}

/** The numbers as read: every key (also one this computer's list has not – T3482), the pools with an integer −100…100; an item with none – left out. */
function valuesFrom(v: unknown): WizardDraft['values'] {
  if (!isPlain(v)) return {}
  // `Object.fromEntries`: a key such as „__proto__” is a key, never the prototype.
  return Object.fromEntries(
    Object.entries(v).flatMap(([key, x]) => {
      if (!isPlain(x)) return []
      const pools = Object.fromEntries(POOLS.flatMap((p) => (isCost(x[p]) ? [[p, x[p]]] : []))) as Partial<Record<Pool, number>>
      return Object.keys(pools).length ? [[key, pools]] : []
    })
  )
}

/** A draft read from rd.json, validated (unknown keys of items kept – the item may be on the other computer's list only); bad – null. */
export function draftFrom(v: unknown): WizardDraft | null {
  if (!isPlain(v) || v.v !== 1 || !isTime(v.begun)) return null
  const scale = scaleFrom(v.scale)
  if (!scale) return null
  const step = typeof v.step === 'number' && Number.isInteger(v.step) && v.step >= 0 && v.step <= 5 ? (v.step as WizardStep) : 0
  const choices = isPlain(v.choices) ? Object.fromEntries(Object.entries(v.choices).filter((e): e is [string, ManualChoice] => e[1] === 'keep' || e[1] === 'redo')) : {}
  const unticked = Array.isArray(v.unticked) ? [...new Set(v.unticked.filter((k): k is string => typeof k === 'string'))] : []
  return { v: 1, begun: v.begun, step, scale, patterns: patternsFrom(v.patterns), values: valuesFrom(v.values), choices, unticked }
}

/** The hint read from rd.json (`saved` – a time, else none). */
export function hintFrom(v: unknown): WizardHint | null {
  if (!isPlain(v) || !isTime(v.saved)) return null
  return { saved: v.saved, patterns: patternsFrom(v.patterns), values: valuesFrom(v.values) }
}

/** „Zostaw” (D728): the item stays as it is – no number of the run (nor of a pattern) counts for it. */
const keptIn = (draft: WizardDraft, key: string): boolean => Object.hasOwn(draft.choices, key) && draft.choices[key] === 'keep'

/** The number the run gives an item in a pool – its own (the draft's, else a pattern's); a kept item – none. */
export function ownValue(draft: WizardDraft, key: string, pool: Pool): number | null {
  if (keptIn(draft, key)) return null
  const v = Object.hasOwn(draft.values, key) ? draft.values[key]![pool] : undefined
  if (v != null) return v
  const p = draft.patterns[pool]
  for (const pick of [p.light, p.heavy, p.regen]) if (pick && pick.key === key) return wordValue(draft.scale, pick.word)
  return null
}

/**
 * The number a row shows for a pool: the draft's; else a pattern's (D726 – a pattern sets its item); else for a variant without one its
 * subcategory's draft number (D723 – starts from its place); else none (unset – the row shows the current number as „było”).
 * A kept item („Zostaw”, D728) – none: it stays as it is (T3489).
 */
export function shownValue(items: readonly WizardItem[], draft: WizardDraft, key: string, pool: Pool): number | null {
  const own = ownValue(draft, key, pool)
  if (own != null || keptIn(draft, key)) return own
  const it = items.find((x) => x.key === key)
  return it?.kind === 'variant' && it.origin === 'unset' && it.parentKey ? ownValue(draft, it.parentKey, pool) : null
}

/** The tab counter (D727): items with a number in the pool / all items. A „Zostaw” is an answer for every pool (T3484) – it counts (T3490). */
export function poolCount(items: readonly WizardItem[], draft: WizardDraft, pool: Pool): { set: number; all: number } {
  return { set: items.filter((it) => keptIn(draft, it.key) || ownValue(draft, it.key, pool) != null).length, all: items.length }
}

const SOURCE_KEPT = '„Zostaw” – Twoje'
const inCost = (v: number): number => Math.max(COST_MIN, Math.min(COST_MAX, Math.round(v)))

/**
 * The summary (D729): a row for every item with a number in some pool or a „Zostaw”; `after` – the pools set, the rest as now (a variant or
 * routine without costs of its own: the rest from its subcategory's `after`, T3481).
 */
export function summaryRows(items: readonly WizardItem[], draft: WizardDraft): SummaryRow[] {
  const byKey = new Map(items.map((it) => [it.key, it]))
  const unticked = new Set(draft.unticked)
  const memo = new Map<string, SummaryRow | null>()
  const nameOf = (it: WizardItem): string => {
    const parent = it.parentKey ? byKey.get(it.parentKey) : undefined
    return parent ? `${parent.name} · ${it.name}` : it.name
  }
  const sourceOf = (it: WizardItem, off: boolean): string => {
    if (off) return 'odznaczone'
    if (it.origin === 'default') return 'było domyślne'
    if (it.kind === 'variant') return it.parentKey === categoryKey(REGEN_CATEGORY) ? 'regeneracja' : 'wariant'
    return it.kind === 'routine' ? 'rutyna' : 'podkategoria'
  }
  // What an item costs after the save: a row that writes – its `after`; any other (none, unticked, „Zostaw”, no change) – as now.
  const written = (it: WizardItem): Costs => {
    const r = rowOf(it)
    return r?.writes ? r.after : it.current
  }
  const rowOf = (it: WizardItem): SummaryRow | null => {
    if (memo.has(it.key)) return memo.get(it.key)!
    let row: SummaryRow | null = null
    if (keptIn(draft, it.key)) row = { key: it.key, name: nameOf(it), kind: it.kind, before: it.current, after: it.current, changed: [], copied: [], kept: true, writes: false, source: SOURCE_KEPT }
    else {
      const own = Object.fromEntries(POOLS.map((p) => [p, ownValue(draft, it.key, p)])) as Record<Pool, number | null>
      if (POOLS.some((p) => own[p] != null)) {
        // T3481: without costs of its own the item takes four numbers on the save – the pools left unset from its base's `after`.
        const base = it.origin === 'unset' && it.baseKey ? byKey.get(it.baseKey) : undefined
        const rest = base ? written(base) : it.current
        const after = Object.fromEntries(POOLS.map((p) => [p, own[p] != null ? inCost(own[p]) : rest[p]])) as unknown as Costs
        // T3536: what changes is told against what it would cost after the save without a row of its own – an item without costs of its own
        // costs then its base's `after` (a variant left at 3 under a subcategory going 3 → 10 is written, one at the subcategory's 10 is not).
        const changed = POOLS.filter((p) => after[p] !== rest[p])
        const off = unticked.has(it.key)
        const writes = !off && changed.length > 0
        // T3548 (r4): an item with a base follows it – also an archived one (`wizardItems`: a routine still costs as it); none (no subcategory of the
        // kind „rutyna”) – nothing to follow, nothing copied.
        const copied = writes && it.origin === 'unset' && it.baseKey ? POOLS.filter((p) => !changed.includes(p)) : []
        row = { key: it.key, name: nameOf(it), kind: it.kind, before: it.current, after, changed, copied, kept: false, writes, source: sourceOf(it, off) }
      }
    }
    memo.set(it.key, row)
    return row
  }
  return items.map(rowOf).filter((r): r is SummaryRow => r != null)
}

/** D733 „drabinka”: the rows' items of one pool from the lightest (most regenerating) to the heaviest by `after` (a tie – the list's order). */
export function ladder(rows: readonly SummaryRow[], pool: Pool): SummaryRow[] {
  return [...rows].sort((a, b) => a.after[pool] - b.after[pool])
}

// The one save and its „Cofnij” (T3485) – pure; the window reads the records and writes (`features/costWizard/costWizardSave.ts`).

/** An item the save wrote (T3487): its own costs before (null – none: a variant or a routine „jak podkategoria”) and as written. */
export interface WizardSaved {
  key: string
  kind: ItemKind
  /** The subcategory (of a variant too) or the routine. */
  id: string
  /** A variant's id. */
  sub?: string
  name: string
  before: Costs | null
  after: Costs
}

/** What a save (or its „Cofnij”) writes: one dated change of the settings (null – none) and the routines' costs (null – none of its own). */
export interface WizardWrite {
  settingsPatch: Record<string, unknown> | null
  routines: Array<{ id: string; costs: Costs | null }>
}

/** The item's ids from its key (`c:`, `v:<c>/<v>`, `r:`); null – no key of an item. */
function idsOf(key: string): { id: string; sub?: string } | null {
  if (key.startsWith('c:')) return { id: key.slice(2) }
  if (key.startsWith('r:')) return { id: key.slice(2) }
  if (!key.startsWith('v:')) return null
  const at = key.indexOf('/', 2)
  return at < 0 ? null : { id: key.slice(2, at), sub: key.slice(at + 1) }
}

/** The patch of the dated settings: subcategories' costs; a subcategory's variants – the list whole (`changeVariant`: its other fields stay, null gives a cost up). */
function patchOf(settings: Pick<RulesSettings, 'categories'>, costs: ReadonlyMap<string, Costs>, variants: ReadonlyMap<string, ReadonlyMap<string, Costs | null>>): Record<string, unknown> | null {
  const cats: Record<string, Record<string, unknown>> = {}
  for (const [id, c] of costs) cats[id] = { costs: { ...c } }
  for (const [id, by] of variants) {
    let list: ReadonlyArray<Variant | VariantEntry> = settings.categories[id]?.variants ?? []
    let touched = false
    for (const [vid, c] of by) {
      const next = changeVariant(list, vid, { costs: c })
      if (!next) continue
      list = next
      touched = true
    }
    if (touched) cats[id] = { ...cats[id], variants: list }
  }
  return Object.keys(cats).length ? { categories: cats } : null
}

/**
 * The save (T3485): the rows that write – the subcategories and variants as one dated change of `settings` (those in force from the change's
 * date, read in the save's turn), the routines' costs; `saved` – what each wrote, for „Cofnij”. An item no longer in `settings` – left out.
 */
export function wizardWrite(rows: readonly SummaryRow[], settings: Pick<RulesSettings, 'categories'>, routines: readonly Routine[]): { write: WizardWrite; saved: WizardSaved[] } {
  const saved: WizardSaved[] = []
  const costs = new Map<string, Costs>()
  const variants = new Map<string, Map<string, Costs | null>>()
  const write: WizardWrite = { settingsPatch: null, routines: [] }
  for (const r of rows) {
    if (!r.writes) continue
    const ids = idsOf(r.key)
    if (!ids) continue
    const after = { ...r.after }
    if (r.kind === 'category') {
      const rules = settings.categories[ids.id]
      if (!rules) continue
      costs.set(ids.id, after)
      saved.push({ key: r.key, kind: r.kind, id: ids.id, name: r.name, before: rules.costs, after })
    } else if (r.kind === 'variant') {
      const v = settings.categories[ids.id]?.variants.find((x) => x.id === ids.sub)
      if (!v) continue
      variants.set(ids.id, (variants.get(ids.id) ?? new Map<string, Costs | null>()).set(ids.sub!, after))
      saved.push({ key: r.key, kind: r.kind, id: ids.id, sub: ids.sub!, name: r.name, before: v.costs ?? null, after })
    } else {
      const routine = routines.find((x) => x.id === ids.id)
      if (!routine) continue
      write.routines.push({ id: ids.id, costs: after })
      saved.push({ key: r.key, kind: r.kind, id: ids.id, name: r.name, before: routine.costs ?? null, after })
    }
  }
  write.settingsPatch = patchOf(settings, costs, variants)
  return { write, saved }
}

/**
 * „Cofnij” (T3485, as `costScaleUndo`): each item back to its `before` while it still stands at `after` (`now` – the settings in force from the
 * change's date and the routines, read in its turn); a variant or a routine without costs of its own before – without again (null). The rest –
 * `kept` (changed meanwhile, said by the line).
 */
export function wizardUndo(now: { settings: Pick<RulesSettings, 'categories'>; routines: readonly Routine[] }, saved: readonly WizardSaved[]): { write: WizardWrite; restored: WizardSaved[]; kept: WizardSaved[] } {
  const restored: WizardSaved[] = []
  const kept: WizardSaved[] = []
  const costs = new Map<string, Costs>()
  const variants = new Map<string, Map<string, Costs | null>>()
  const write: WizardWrite = { settingsPatch: null, routines: [] }
  for (const it of saved) {
    const current =
      it.kind === 'category'
        ? now.settings.categories[it.id]?.costs
        : it.kind === 'variant'
          ? now.settings.categories[it.id]?.variants.find((v) => v.id === it.sub)?.costs
          : now.routines.find((r) => r.id === it.id)?.costs
    if (!current || !sameCosts(current, it.after)) {
      kept.push(it)
      continue
    }
    restored.push(it)
    if (it.kind === 'category') costs.set(it.id, it.before ?? current)
    else if (it.kind === 'variant') variants.set(it.id, (variants.get(it.id) ?? new Map<string, Costs | null>()).set(it.sub!, it.before))
    else write.routines.push({ id: it.id, costs: it.before })
  }
  write.settingsPatch = patchOf(now.settings, costs, variants)
  return { write, restored, kept }
}
