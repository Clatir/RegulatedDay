/**
 * „Zapisz na stałe w <źródło>” in the window of a tile's cost (D649, T3020–T3023): the source the button writes to (`costSourceOf` – the nearest by D512)
 * and its save, each with „Cofnij”:
 * - the template – D640 (`saveTemplateCost`: its version in place, from the block's day);
 * - the subcategory and the variant – the dated settings „od dziś” (`saveSettingsFrom` / `saveVariants` from today and this instant – as ✎ of the panel,
 *   D514; today's snapshot written with it): the days before today as they were; „Cofnij” – the cost before, from the same date and instant;
 * - the routine – its record (no dates, D512): the blocks begun from now on count it (`routine.cost`, D514), the runs and the energy of the days gone by as
 *   they were (their starts hold the routine's cost – `planned.routineCosts`); only the labels of past blocks not begun and today's „zakładane” (D641)
 *   say the new one, as after any change in „Rutyny” (T3023). „Cofnij” – the record as before.
 */
import type { RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { costSourceOf, sourceCosts, sourceLabel, sourceReaches, type CostSourceKind, type SourceFields } from '@shared/engine/costSource'
import type { HorizonBlock } from '@shared/engine/week'
import { plDayMonth } from '@shared/format'
import { sameCosts } from '@shared/model/blockCosts'
import type { Costs, Variant } from '@shared/model/categories'
import { changeVariant } from '@shared/model/categoryTree'
import { featureOn } from '@shared/model/features'
import { sameOwnCosts, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom, type RdFile } from '@shared/model/rd'
import { deepEqual } from '@shared/data/merge'
import type { Routine } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'
import { isSaved, saveRecord, useData, type SaveAnswer } from '../../store/data'
import { toast, undoToast } from '../../store/ui'
import { saveRoutineRecord } from '../routines/routineCost'
import { saveVariants, saveVariantsOutcome } from '../settings/categoryTreeEdits'
import { saveSettingsFrom, saveSettingsFromOutcome } from '../settings/settingsStore'
import { restoreLabel } from './CostSourceButton'
import { overriddenFrom } from './editScope'
import { tileTemplate } from './templateCost'

/** What the window of a tile knows of the source of its block's cost (D649): the kind, its name, the button's words, whether it has the cost already, the save. */
export interface TileSource {
  kind: CostSourceKind
  name: string
  label: string
  /** The source gives this cost (null – the block has no own cost: the cost the window shows is its source's) already: the button has nothing to do. */
  holds: (costs: Costs | null) => boolean
  /** A write of this cost reaches the block's day (a later dated entry does not write over it there); false – no button. Left out – always. */
  reaches?: (costs: Costs | null) => boolean
  save: (costs: Costs | null) => Promise<SaveAnswer>
  /** D656 (T3085): „Przywróć z szablonu” – the cost the template's block has of its own on the block's day and the button's words; left out – no button. */
  restore?: { costs: Costs; label: string }
}

/**
 * A block of the plan of „Dziś” as its source sees it (D656, D657): its fields and how its day got it – its block in the day's snapshot (`made`: cost, length);
 * the one way the mark of the axis and the menu's write read a block of „Dziś” (przegląd 2, uwaga 1).
 */
export const planSource = (b: PlanBlock, made: Pick<PlanBlock, 'costs' | 'durationMin'> | undefined): SourceFields => (made ? { ...b, made: { costs: made.costs, durationMin: made.durationMin } } : b)

/** A block of the columns of „Tydzień” / „3 dni” as its source sees it (D649, D656): its fields of the plan by its name, the plan's length. */
export const horizonSource = (b: HorizonBlock): SourceFields => ({
  id: b.id,
  origin: b.named.origin ?? 'user',
  sourceId: b.named.sourceId ?? null,
  categoryId: b.categoryId,
  variantId: b.named.variantId,
  routine: b.named.routine,
  ...(b.durationMin != null ? { durationMin: b.durationMin } : {}),
  ...(b.byVariant ? { byVariant: true } : {}),
  ...(b.made ? { made: b.made } : {})
})

/**
 * The source of the block of the day `date` (none – no button). `today` – the logical day of the view (the day the change is from); the settings in force
 * today at this instant (an „od dziś” change made a moment ago counts).
 */
export function tileSource(b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'categoryId' | 'variantId' | 'routine'> | null | undefined, date: string, today: string, o: { templates: readonly Template[]; routines: readonly Routine[]; rd: RdFile }): TileSource | undefined {
  // The block's cost comes from the settings of its day; the write goes from today (T3032).
  const now = settingsOn(o.rd.settings, today, Date.now()).categories
  const categories = date === today ? now : settingsOn(o.rd.settings, date).categories
  const s = costSourceOf(b, date, { templates: o.templates, routines: o.routines, categories, rd: o.rd })
  // „Rutyny” put away (D1130): no button to a routine – nor to the subcategory in its place, which is not where the cost comes from.
  if (!s || (s.kind === 'routine' && !featureOn(o.rd, 'routines'))) return undefined
  if (s.kind === 'category' || s.kind === 'variant') {
    // A subcategory or a variant not there today (one that comes from a later date) – a write „od dziś” has nothing to write to; one whose cost a later
    // dated entry writes from the block's day or before – the write would not reach the block: no button (T3032).
    const rules = now[s.categoryId]
    if (!rules || (s.kind === 'variant' && !rules.variants.some((v) => v.id === s.variantId))) return undefined
  }
  const label = sourceLabel(s.kind, s.name)
  if (s.kind === 'template') {
    const t = tileTemplate(o.templates, b, date, today)
    return t ? { kind: 'template', name: s.name, label, holds: t.holds, save: t.save, ...(t.restore ? { restore: { costs: t.restore, label: restoreLabel(s.name, t.restore) } } : {}) } : undefined
  }
  // A block without its own cost shows its source's – nothing to write (the button writes a cost, never „none” to a source).
  const holds = (costs: Costs | null) => {
    if (costs == null) return true
    const now = sourceCosts(s, categories)
    return now != null && sameCosts(now, costs)
  }
  // A later dated entry may write over some pools of the source before the block's day (przegląd 3): the write „od dziś”, laid on the settings, reaches
  // the block's day with this very cost – else no button (T3032).
  const reaches = (costs: Costs | null) => costs == null || date === today || s.kind === 'routine' || sourceReaches(o.rd.settings, s, costs, date, today, Date.now())
  const save = (costs: Costs | null): Promise<SaveAnswer> => {
    if (costs == null) return Promise.resolve(true)
    if (s.kind === 'routine') return saveRoutineCosts(s.routine.id, s.name, costs)
    if (s.kind === 'variant') return saveVariantCosts(s.categoryId, s.variantId, s.name, costs, today)
    return saveCategoryCosts(s.categoryId, s.name, costs, today)
  }
  return { kind: s.kind, name: s.name, label, holds, save, ...(s.kind === 'routine' ? {} : { reaches }) }
}

/** „od dziś”, or „od dziś do DD.MM” when a later dated entry writes the same cost from a day before (P7 – as „Zmieni N bloków”, T1336). */
function fromToday(today: string, written: Record<string, unknown>): string {
  const until = overriddenFrom(useData.getState().rd.settings, today, written)
  return until ? `od dziś do ${plDayMonth(addDays(until, -1))}` : 'od dziś'
}

/** The subcategory's cost from today and this instant (the dated settings, as Ustawienia → Kategorie). */
export async function saveCategoryCosts(categoryId: string, name: string, costs: Costs, today: string): Promise<SaveAnswer> {
  const at = Date.now()
  const written = { categories: { [categoryId]: { costs } } }
  // The cost before – read in the turn of the save, from rd.json as it is then (T517): a save queued before it is in it.
  let before: Costs | null = null
  // `ran` – the turn came (a save stopped before it – today not read – says its own reason, never „już nie ma”).
  let ran = false
  const patch = (raw: RawRecord) => {
    ran = true
    before = settingsOn(rdFrom(raw).settings, today, at).categories[categoryId]?.costs ?? null
    return before ? written : null
  }
  // The entry written stands with its „Cofnij” even when today's snapshot was not (its own toast says so).
  const saved = (await saveSettingsFromOutcome(patch, { from: today, at })).saved
  if (!ran) return false
  if (!before) {
    toast(`Nie zapisano: podkategorii „${name}” już nie ma.`, 'error', 8000)
    return false
  }
  if (!saved) return false
  // „Cofnij”: the cost before, from the same date and instant (a change made later still stands over it – the order of the settings).
  undoToast(`Zapisano na stałe w podkategorii „${name}” ${fromToday(today, written)}`, () => saveSettingsFrom({ categories: { [categoryId]: { costs: before } } }, { from: today, at }))
  return true
}

/** The variant's own cost from today and this instant (its subcategory's list of variants, written whole – `saveVariants`). */
export async function saveVariantCosts(categoryId: string, variantId: string, name: string, costs: Costs, today: string): Promise<SaveAnswer> {
  const at = Date.now()
  // The variant's cost before – read in the turn of the save (the list in force then, T517).
  let found = false
  let ran = false
  let was: Costs | null = null
  const change = (now: readonly Variant[]) => {
    ran = true
    const v = now.find((x) => x.id === variantId)
    if (!v) return null
    found = true
    was = v.costs ?? null
    return changeVariant(now, variantId, { costs })
  }
  const saved = (await saveVariantsOutcome(categoryId, change, { from: today, at })).saved
  if (!ran) return false
  if (!found) {
    toast(`Nie zapisano: wariantu „${name}” już nie ma.`, 'error', 8000)
    return false
  }
  if (!saved) return false
  // „Cofnij” (przegląd 3): a list of the variants is written whole – one written later (✎ of another variant) holds this cost too and would stand over a
  // „Cofnij” of the first instant; so it writes now, from today, the list as its turn finds it with this variant's cost back – only while it still is the
  // cost written here (one changed since stays). „Today” is the day of the „Cofnij” (past 04:00 – the next one, as `saveVariantLength`): the list of the
  // day of the save would stand under one written since.
  undoToast(`Zapisano na stałe w wariancie „${name}” ${fromToday(today, { categories: { [categoryId]: { variants: [] } } })}`, () =>
    saveVariants(
      categoryId,
      (now) => {
        const v = now.find((x) => x.id === variantId)
        return v && sameOwnCosts(v.costs ?? null, costs) ? changeVariant(now, variantId, { costs: was }) : null
      },
      { from: useData.getState().view?.today ?? today, at: Date.now() }
    )
  )
  return true
}

/** The routine's own cost (its record – no dates, D512): „Cofnij” writes the record as it was before. */
export async function saveRoutineCosts(routineId: string, name: string, costs: Costs): Promise<SaveAnswer> {
  const rel = paths.record('routine', routineId)
  const made: { before: RawRecord | null; after: RawRecord | null } = { before: null, after: null }
  // The one save of a routine's record (`saveRoutineRecord`, as „Rutyny”); what it wrote – for „Cofnij”.
  const { out, answer } = await saveRoutineRecord(routineId, { costs }, (b, a) => Object.assign(made, { before: b, after: a }))
  const { before, after } = made
  if (!before || !after) {
    // No routine's record then (removed, or not one): nothing written – said.
    if (out != null) toast(`Nie zapisano: rutyny „${name}” już nie ma.`, 'error', 8000)
    return out == null ? false : answer
  }
  // „Cofnij” only of a change that changed something.
  if (isSaved(out) && !deepEqual(before, after)) undoToast(`Zapisano na stałe w rutynie „${name}”`, () => saveRecord(rel, after, before), { redo: true })
  return answer
}
