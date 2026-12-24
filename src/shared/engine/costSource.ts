/**
 * „Zapisz na stałe w <źródło>” (D649, uogólnia D640): where the cost of a day's block comes from, the nearest source by the order of a block's cost (D512 –
 * the template's own → the routine's → the variant's → the subcategory's), one button for it (T3020). A block of a template (`tileTemplateOf`) – its
 * template (D640); else a block of the kind „rutyna” with its routine – the routine; else one with a variant – the variant; else its subcategory. No button:
 * an occurrence of a series (its own question of the scope), a subcategory archived or not known now, a routine or a variant
 * in the archive that still gives the block its cost (one that gives none – the next source). Pure – the window builds the save.
 *
 * D656: the mark of a tile whose cost (a template's block – also its length) is not its source's (`sourceDiff`); D657: what „Zapisz koszty na stałe w
 * źródłach” of a selection writes (`planSourceSaves`).
 */
import { durationLabel } from '../format'
import { costsText, sameCosts, type BlockCosts, type TileCost } from '../model/blockCosts'
import type { CategoryRules, Costs } from '../model/categories'
import { costsOf, defaultMinOf } from '../model/categories'
import { changeVariant, variantsPatch } from '../model/categoryTree'
import { isSessionEntry, templateBlockIn, templateCostsOn, templateDurationOn, type PlanBlock, type Template, type TemplateVersion } from '../model/plan'
import type { RdFile } from '../model/rd'
import { categoryName } from '../model/rd'
import { routineCostApplies, routineSteps, type Routine, type RoutineVersion } from '../model/routines'
import { settingsOn, type SettingsChange } from '../model/settings'
import { templateBlockId } from './createDay'
import { versionForDay } from './templateApply'
import { tileTemplateOf, type TemplateCostTarget } from './templateCost'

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
  if (!b || b.origin === 'series') return null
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

/**
 * A write „od dziś” of `costs` to a subcategory or a variant reaches the block's day `date` (T3032, T3090): laid on the dated settings as an entry from
 * `today` at `at` (after every change of that date and instant), the source gives the block's day this very cost – a later dated entry that writes over
 * some pools of it before that day makes it false. Today and the days before it – always (the write is from now on).
 */
export function sourceReaches(settings: readonly SettingsChange[], s: Extract<CostSourceOf, { kind: 'category' | 'variant' }>, costs: Costs, date: string, today: string, at: number): boolean {
  if (date <= today) return true
  const rules = settingsOn(settings, today, at).categories[s.categoryId]
  const list = s.kind === 'variant' && rules ? changeVariant(rules.variants, s.variantId, { costs }) : null
  const patch = s.kind === 'category' ? { categories: { [s.categoryId]: { costs } } } : list ? variantsPatch(s.categoryId, list) : null
  if (!patch) return false
  const got = sourceCosts(s, settingsOn([...settings, { id: 'zapis-na-stale', from: today, at, made: Number.MAX_SAFE_INTEGER, patch }], date).categories)
  return got != null && sameCosts(got, costs)
}

/**
 * What a day's block is to its source (`costSourceOf`): its own fields and, for the length (D656), its plan's length and whether a variant set it; `made` – the
 * block as the day got it (its snapshot's: the cost – null, none of its own –, the length; a day to come – the snapshot counted from its templates now).
 * Absent – not in the snapshot (a block of your own, a copy of „Zastosuj szablon”).
 */
export type SourceFields = Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'categoryId' | 'variantId' | 'routine'> & { durationMin?: number; byVariant?: boolean; made?: { costs: Costs | null; durationMin: number } }

/** What finds the source of a day's blocks: the templates (or their index of the day – `templateIndexOn`), the routines, the day's categories, their names. */
export interface SourceLookup {
  templates: readonly Template[]
  routines: readonly Routine[]
  categories: Readonly<Record<string, CategoryRules | undefined>>
  rd: Pick<RdFile, 'categories'>
  /** The blocks of the templates on the day by the id the day gives them (`templateIndexOn`) – one map for every tile of the day. */
  index?: ReadonlyMap<string, TemplateCostTarget>
  /** The logical day now: a day after it follows its templates – what it has as they made it is never a change (T3082). Left out – none such. */
  today?: string
}

/**
 * The blocks of the templates (not archived, not a session's entry) of the version that makes the day `date`, by the id the day gives each (`templateBlockId`):
 * the template a day's block comes from in one look-up – the rule of `tileTemplateOf` (T3082).
 */
export function templateIndexOn(templates: readonly Template[], date: string): Map<string, TemplateCostTarget> {
  const out = new Map<string, TemplateCostTarget>()
  for (const template of templates) {
    if (template.archived) continue
    const version = versionForDay(template, date)
    if (!version) continue
    for (const block of version.blocks) if (!isSessionEntry(block) && templateBlockIn(block, date)) out.set(templateBlockId(date, template.id, block.id), { template, version, block })
  }
  return out
}

/** `costSourceOf` through the day's index of the templates when there is one. */
function sourceOn(b: SourceFields | null, date: string, o: SourceLookup): CostSourceOf | null {
  if (!b) return null
  if (!o.index || b.origin !== 'template') return costSourceOf(b, date, o)
  const t = b.sourceId ? o.index.get(b.id) : undefined
  if (t && t.block.id === b.sourceId) return { kind: 'template', name: t.template.name, ...t }
  return costSourceOf(b, date, { ...o, templates: [] })
}

/** The cost the source gives the block on its day (D656): the template's block's of that day (none – the block's base: routine, variant, subcategory), else the base. */
export function sourceGives(s: CostSourceOf, cost: Pick<BlockCosts, 'base'>, date: string): Costs {
  return s.kind === 'template' ? (templateCostsOn(s.block, date) ?? cost.base) : cost.base
}

/**
 * D656: what a tile has that its source does not give it – `cost` (what the source gives), `durationMin` (the template's length of the day); `costLater` /
 * `lengthLater` – the day has it as it got it from the template: the template changed after the day was made (not a change of the day).
 */
export interface SourceDiff {
  source: CostSourceOf
  /** The source gives this cost on the block's day; absent – the tile has it. */
  cost?: Costs
  costLater?: true
  /** The template gives this length on the block's day; absent – the day's block has it (or no template). */
  durationMin?: number
  lengthLater?: true
}

/** The cost the day got from its snapshot (`made`; its own none – the block's base); undefined – not in the snapshot. */
const madeCosts = (b: SourceFields, cost: Pick<BlockCosts, 'base'>): Costs | undefined => (b.made ? (b.made.costs ?? cost.base) : undefined)

/**
 * D656 (T3080, T3081): a tile whose cost – or, for a template's block, length – differs from its source (the nearest by D649); null – no mark: the tile's
 * cost may not be changed there (`edit` false – a block ended, taken off, passed, a day gone by), no source (a series, a buffer, outside the plan, a thing in
 * the archive) or nothing differs. The cost compares what counts (`costs`) with what the source gives (`sourceGives`); the length – the plan's with the
 * template's of that day; a length a variant set (D313) never (as D649).
 */
export function sourceDiff(b: SourceFields | null | undefined, cost: Pick<TileCost, 'costs' | 'base' | 'own' | 'edit'> | null | undefined, date: string, o: SourceLookup): SourceDiff | null {
  if (!b || !cost?.edit) return null
  const source = sourceOn(b, date, o)
  if (!source) return null
  const gives = sourceGives(source, cost, date)
  // A routine, a variant, a subcategory give a block without its own cost what it counts (`base`): only an own cost differs from them.
  const differs = (source.kind === 'template' || cost.own) && !sameCosts(cost.costs, gives)
  const length = source.kind === 'template' && b.durationMin != null && !b.byVariant ? templateDurationOn(source.block, date) : null
  const lengthDiffers = length != null && length !== b.durationMin
  // As the day got it from the template (przegląd 1, uwaga 1): the template changed after the day was made. A day to come follows its templates – there it is
  // only a view counted before their change (uwaga 5): no mark.
  const made = madeCosts(b, cost)
  const costLater = source.kind === 'template' && made != null && sameCosts(cost.costs, made)
  // Another source (a session of the template, a template in the archive, a block gone from its version): an own cost the day got with the block (its snapshot's)
  // is not a change of the day – no mark (przegląd 3, uwaga 1).
  const fromSnapshot = source.kind !== 'template' && cost.own && b.made?.costs != null && sameCosts(cost.costs, b.made.costs)
  const lengthLater = b.made != null && b.made.durationMin === b.durationMin
  const ahead = o.today != null && date > o.today
  const out: SourceDiff = {
    source,
    ...(differs && !fromSnapshot && !(ahead && costLater) ? { cost: gives, ...(costLater ? { costLater: true as const } : {}) } : {}),
    ...(lengthDiffers && !(ahead && lengthLater) ? { durationMin: length, ...(lengthLater ? { lengthLater: true as const } : {}) } : {})
  }
  return out.cost || out.durationMin != null ? out : null
}

/**
 * The words of the mark (its `title` and `aria-label`, T3080, T3084): „Zmieniony – koszt inny niż w podkategorii „Analiza” (3 · 1 · 1 · 0)”; the template changed
 * after the day was made – „Zmieniony – koszt w szablonie „X” zmieniony po utworzeniu dnia (teraz 2 · 1 · 1 · 0)” (the day did not change it). `routinesOn`
 * false – „Rutyny” are put away (D1130): the mark stays, its words name no routine.
 */
export function sourceDiffText(d: SourceDiff, routinesOn = true): string {
  if (d.source.kind === 'routine' && !routinesOn && d.cost) return `Zmieniony – własny koszt bloku (bez niego ${costsText(d.cost)})`
  const where = `${SOURCE_WHERE[d.source.kind]} „${d.source.name}”`
  const cost = d.cost ? [d.costLater ? `koszt w ${where} zmieniony po utworzeniu dnia (teraz ${costsText(d.cost)})` : `koszt inny niż w ${where} (${costsText(d.cost)})`] : []
  const at = d.cost ? 'nim' : where
  const length = d.durationMin != null ? [d.lengthLater ? `długość w ${at} zmieniona po utworzeniu dnia (teraz ${durationLabel(d.durationMin)})` : `długość inna niż w ${at} (${durationLabel(d.durationMin)})`] : []
  return `Zmieniony – ${[...cost, ...length].join(', ')}`
}

/** Why a block of the selection gives nothing to its source (D657, T3087) – the words of the line („pominięto 2: bez zmiany, różne koszty”). */
export type SourceSkipWhy = 'bez źródła' | 'z ukrytej rutyny' | 'bez zmiany' | 'bez zmiany w dniu' | 'bez własnego kosztu' | 'bez kosztu' | 'różne koszty' | 'późniejsza zmiana' | 'miniony' | 'skończony' | 'zdjęty' | 'nie do zmiany'

/** A block of the selection for „Zapisz koszty na stałe w źródłach” (D657): its key in the view, its day, its fields, the tile's cost and where it is in its day. */
export interface SourceBlock {
  key: string
  date: string
  /** Its block of the plan; null – begun outside the plan (no source). */
  block: SourceFields | null
  cost: Pick<TileCost, 'costs' | 'base' | 'own' | 'edit'> | null | undefined
  /** Where the block is in its day (the menu's `MenuState`): why a tile that may not be changed is left („skończony”, „zdjęty”, „miniony”). */
  state: 'open' | 'begun' | 'past' | 'off'
}

/**
 * One write of „Zapisz koszty na stałe w źródłach”: the source (`target` – its key), the cost, the day it is from (a template's – the earliest of its blocks), the
 * blocks; `place` – where the line says it went (`key` – one place per template, routine, variant, subcategory; `text` – „w szablonie „X””, „w wariancie „Krótka”
 * (Analiza)”: a variant with its subcategory – two of one name are two places, przegląd 2).
 */
export interface SourceSave {
  target: string
  source: CostSourceOf
  costs: Costs
  date: string
  keys: string[]
  place: { key: string; text: string }
}

/** Where a write goes, for the line (`SourceSave.place`). */
export function sourcePlace(s: CostSourceOf, rd: Pick<RdFile, 'categories'>): { key: string; text: string } {
  const text = `w ${SOURCE_WHERE[s.kind]} „${s.name}”`
  if (s.kind === 'template') return { key: `template|${s.template.id}`, text }
  if (s.kind === 'variant') return { key: sourceTargetKey(s), text: `${text} (${categoryName(rd, s.categoryId)})` }
  return { key: sourceTargetKey(s), text }
}

/**
 * What the source gives the block on its day as the records are in the turn (przegląd 2, uwaga 3 – never the view's base from the moment of the menu): a
 * subcategory, a variant, a routine – `sourceCosts` on the day's categories (the routine's record of the turn); a template – its block's cost of the day, none –
 * the block's own base (its routine, variant, subcategory then). `base` – the view's, when the day's categories do not know the block's.
 */
function givesIn(s: CostSourceOf, b: SourceFields, categories: Readonly<Record<string, CategoryRules | undefined>>, routines: readonly Routine[], date: string, base: Costs): Costs {
  if (s.kind !== 'template') return sourceCosts(s, categories) ?? base
  return templateCostsOn(s.block, date) ?? baseIn(b, categories, routines, base)
}

/** A block's base (D512) on the day's categories: its routine's own cost (a block of the kind „rutyna”), else its variant's or subcategory's. */
function baseIn(b: SourceFields, categories: Readonly<Record<string, CategoryRules | undefined>>, routines: readonly Routine[], base: Costs): Costs {
  const rules = categories[b.categoryId]
  if (!rules) return base
  const routine = b.routine && routineCostApplies(categories, b.categoryId) ? routines.find((r) => r.id === b.routine)?.costs : null
  return routine ?? costsOf(rules, b.variantId)
}

/** The key of what a write changes (T3088): a template's block in the version of the day, a routine, a variant, a subcategory. */
export function sourceTargetKey(s: CostSourceOf): string {
  switch (s.kind) {
    case 'template':
      return `template|${s.template.id}|${s.version.from}|${s.block.id}`
    case 'routine':
      return `routine|${s.routine.id}`
    case 'variant':
      return `variant|${s.categoryId}|${s.variantId}`
    case 'category':
      return `category|${s.categoryId}`
  }
}

/** What a selection's blocks are read with for D657: the lookup without one day's categories, the categories of a day, the dated settings, today and the instant. */
export type SourceSavesFrom = Omit<SourceLookup, 'categories' | 'index'> & {
  /** The categories of a day: of the block's day – its source; of today (`at`) – what is there to write to. */
  categoriesOn: (date: string) => Readonly<Record<string, CategoryRules | undefined>>
  settings: readonly SettingsChange[]
  today: string
  at: number
  /** „Rutyny” are put away (D1130). */
  noRoutines?: true
}

/**
 * D657 (T3087–T3090): what „Zapisz koszty na stałe w źródłach” writes for the blocks of a selection – each block's own cost that is not its source's
 * (the manual changes; a template's block – only one whose cost is not what the day got from the template, `made`: a template changed after the day was made,
 * or a block not in the snapshot, is left – „bez zmiany w dniu”, a write would take the template's change back), one write per
 * source (`sourceTargetKey`; the blocks of one source with the same cost – one write, a template's from the earliest of their days; with different costs –
 * every block of it left, „różne koszty”), a subcategory or a variant only while it is there today and where the write „od dziś” reaches the block's day
 * (`sourceReaches`; a source none of whose blocks it reaches is not written – „późniejsza zmiana”). A tile with no cost told – „bez kosztu”; one whose cost
 * may not be changed (D501) – left by where it is: „zdjęty”, „skończony”, „miniony”, else „nie do zmiany”.
 */
export function planSourceSaves(blocks: readonly SourceBlock[], o: SourceSavesFrom): { saves: SourceSave[]; skipped: Array<{ key: string; why: SourceSkipWhy }> } {
  const skipped: Array<{ key: string; why: SourceSkipWhy }> = []
  const byTarget = new Map<string, { source: CostSourceOf; items: Array<{ key: string; date: string; costs: Costs }> }>()
  const now = o.categoriesOn(o.today)
  const indexes = new Map<string, Map<string, TemplateCostTarget>>()
  const indexOf = (date: string) => indexes.get(date) ?? indexes.set(date, templateIndexOn(o.templates, date)).get(date)!
  for (const x of blocks) {
    const cost = x.cost
    if (!cost) {
      skipped.push({ key: x.key, why: 'bez kosztu' })
      continue
    }
    if (!cost.edit) {
      skipped.push({ key: x.key, why: x.state === 'off' ? 'zdjęty' : x.state === 'begun' ? 'skończony' : x.state === 'past' ? 'miniony' : 'nie do zmiany' })
      continue
    }
    const categories = o.categoriesOn(x.date)
    const source = sourceOn(x.block, x.date, { ...o, categories, index: indexOf(x.date) })
    // A subcategory or a variant not there today: a write „od dziś” has nothing to write to (as the window's button, T3032).
    const rules = source && source.kind !== 'template' && source.kind !== 'routine' ? now[source.categoryId] : undefined
    const gone = source?.kind === 'category' ? !rules : source?.kind === 'variant' ? !rules?.variants.some((v) => v.id === source.variantId) : false
    if (!source || gone) {
      skipped.push({ key: x.key, why: 'bez źródła' })
      continue
    }
    // „Rutyny” put away (D1130): nothing is written to a routine you do not see – the source is there, and the reason says so.
    if (source.kind === 'routine' && o.noRoutines) {
      skipped.push({ key: x.key, why: 'z ukrytej rutyny' })
      continue
    }
    // The source as the records are now (a write made since the menu opened – nothing to write, przegląd 2).
    const block = x.block!
    if (sameCosts(cost.costs, givesIn(source, block, categories, o.routines, x.date, cost.base))) {
      skipped.push({ key: x.key, why: 'bez zmiany' })
      continue
    }
    // A template's block set back to „Jak …” in the day: no own cost to write (przegląd 2, uwaga 5).
    if (source.kind === 'template' && !cost.own) {
      skipped.push({ key: x.key, why: 'bez własnego kosztu' })
      continue
    }
    // A template's block: a manual change is a cost other than the one the day got from it (przegląd 1, uwaga 1) – not one the template changed since.
    const made = source.kind === 'template' && block.made ? (block.made.costs ?? baseIn(block, categories, o.routines, cost.base)) : undefined
    if (source.kind === 'template' && (made == null || sameCosts(cost.costs, made))) {
      skipped.push({ key: x.key, why: 'bez zmiany w dniu' })
      continue
    }
    // Any other source: an own cost the day got with the block (a session of the template, a template in the archive) is not a change of the day (przegląd 3).
    if (source.kind !== 'template' && cost.own && block.made?.costs != null && sameCosts(cost.costs, block.made.costs)) {
      skipped.push({ key: x.key, why: 'bez zmiany w dniu' })
      continue
    }
    if (!cost.own) {
      skipped.push({ key: x.key, why: 'bez zmiany' })
      continue
    }
    const target = sourceTargetKey(source)
    const at = byTarget.get(target) ?? byTarget.set(target, { source, items: [] }).get(target)!
    at.items.push({ key: x.key, date: x.date, costs: cost.costs })
  }
  const saves: SourceSave[] = []
  for (const [target, { source, items }] of byTarget) {
    const costs = items[0]!.costs
    if (items.some((it) => !sameCosts(it.costs, costs))) {
      for (const it of items) skipped.push({ key: it.key, why: 'różne koszty' })
      continue
    }
    const reached = source.kind === 'category' || source.kind === 'variant' ? items.filter((it) => sourceReaches(o.settings, source, costs, it.date, o.today, o.at)) : items
    for (const it of items) if (!reached.includes(it)) skipped.push({ key: it.key, why: 'późniejsza zmiana' })
    if (!reached.length) continue
    const date = reached.map((it) => it.date).reduce((a, b) => (b < a ? b : a))
    saves.push({ target, source, costs, date, keys: reached.map((it) => it.key), place: sourcePlace(source, o.rd) })
  }
  return { saves, skipped }
}

/**
 * D662, D663 (T3097): where a day's block's length goes „na stałe” – the nearest source by the order of D512: a template's block (D649 – its block of the
 * version of the day, `tileTemplateOf`), a block of the kind „rutyna” with its routine and no steps of its own (D663 – the routine's steps, scaled), a
 * variant (its default length, D662), the subcategory. None: a series, a buffer, a layer's block (a session, a lecture, a class of a „zjazd” – their length
 * is the layer's), a thing in the archive (as T3021); a block of a routine with steps of its own, or a routine with no steps in the day's version
 * (`version`, the usual one left out) – the next source (its steps are its own, D473; no steps – nothing to spread the length on, przegląd 3).
 */
export function lengthSourceOf(
  b: (Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'categoryId' | 'variantId' | 'routine'> & { steps?: readonly unknown[]; task?: string | null }) | null | undefined,
  date: string,
  o: { templates: readonly Template[]; routines: readonly Routine[]; categories: Readonly<Record<string, CategoryRules | undefined>>; rd: Pick<RdFile, 'categories'>; version?: RoutineVersion }
): CostSourceOf | null {
  if (!b || b.origin === 'series' || b.origin === 'lecture' || b.origin === 'zjazd' || b.origin === 'session') return null
  if (b.origin === 'template') {
    const t = tileTemplateOf(o.templates, b, date)
    if (t) return { kind: 'template', name: t.template.name, ...t }
  }
  const rules = Object.hasOwn(o.categories, b.categoryId) ? o.categories[b.categoryId] : undefined
  // A session (also one of a template's entries) lasts its window.
  if (!rules || o.rd.categories[b.categoryId]?.archived || rules.kind === 'session') return null
  // A routine's steps are the block's only when it has none of its own and is no task's (`routineStepsOf`, przegląd 2).
  if (b.routine && routineCostApplies(o.categories, b.categoryId) && !b.steps?.length && !b.task) {
    const routine = o.routines.find((r) => r.id === b.routine)
    if (routine?.archived) return null
    if (routine && routineSteps(routine, o.version ?? 'normal').length) return { kind: 'routine', name: routine.name, routine, categoryId: b.categoryId, variantId: b.variantId }
  }
  if (b.variantId) {
    const v = rules.variants.find((x) => x.id === b.variantId)
    // In the archive: one with its own length gives it still – no button (as T3021); one without – the subcategory (przegląd 2, as `costSourceOf`).
    if (v?.archived && v.defaultMin != null) return null
    if (v && !v.archived) return { kind: 'variant', name: v.name, categoryId: b.categoryId, variantId: v.id }
  }
  return { kind: 'category', name: categoryName(o.rd, b.categoryId), categoryId: b.categoryId }
}

/**
 * D662 (przegląd 3, the mirror of `sourceReaches`, T3032): a write „od dziś” of the default length `minutes` to a subcategory or a variant reaches the block's day
 * `date` – laid on the dated settings as an entry from `today` at `at`, the source gives that day this very length; a later dated entry that writes over it
 * before that day makes it false. Today and the days before it – always (the write is from now on).
 */
export function lengthReaches(settings: readonly SettingsChange[], s: Extract<CostSourceOf, { kind: 'category' | 'variant' }>, minutes: number, date: string, today: string, at: number): boolean {
  if (date <= today) return true
  const rules = settingsOn(settings, today, at).categories[s.categoryId]
  const list = s.kind === 'variant' && rules ? changeVariant(rules.variants, s.variantId, { defaultMin: minutes }) : null
  const patch = s.kind === 'category' ? { categories: { [s.categoryId]: { defaultMin: minutes } } } : list ? variantsPatch(s.categoryId, list) : null
  if (!patch) return false
  const day = settingsOn([...settings, { id: 'zapis-na-stale', from: today, at, made: Number.MAX_SAFE_INTEGER, patch }], date).categories[s.categoryId]
  return defaultMinOf(day, s.kind === 'variant' ? s.variantId : null) === minutes
}

/** The words of the length's button (D649, D662): „Zapisz długość na stałe w szablonie / rutynie / wariancie / podkategorii „X””. */
export const lengthSourceLabel = (kind: CostSourceKind, name: string): string => `Zapisz długość na stałe w ${SOURCE_WHERE[kind]} „${name}”`
