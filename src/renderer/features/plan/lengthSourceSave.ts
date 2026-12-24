/**
 * „Zapisz długość na stałe w <źródło>” of the panel of a day's block for a source other than a template (D662, D663, T3097; the template – D649 in
 * `templateCost.ts`): the source by the order of D512 (`lengthSourceOf`), the length the block has in its day when the save runs (the field the click left
 * saves first – `afterPanelSave`), each save with „Cofnij”:
 * - the subcategory and the variant – their default length (`defaultMin`) „od dziś” in the dated settings (D662: as ✎, whatever the bar of the settings
 *   says; today's snapshot with it); „Cofnij” – a new entry at a new instant with the length before, only while it is still the one written;
 * - the routine (D663) – the steps of the day's version scaled to the length (`scaleSteps`: the largest remainders, the earlier step first), its record (no
 *   dates); „Cofnij” – the record as before; a length the steps cannot have (fewer minutes than steps, a step past 240 min) – said, nothing written.
 */
import type { RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { lengthReaches, lengthSourceOf, type CostSourceKind } from '@shared/engine/costSource'
import { durationLabel } from '@shared/format'
import { defaultMinOf, type CategoryRules } from '@shared/model/categories'
import { changeVariant } from '@shared/model/categoryTree'
import { deepEqual } from '@shared/data/merge'
import { featureOn } from '@shared/model/features'
import type { PlanBlock, Template } from '@shared/model/plan'
import { rdFrom, type RdFile } from '@shared/model/rd'
import { routineFrom, routineMinutes, routineSteps, scaleSteps, type Routine, type RoutineVersion } from '@shared/model/routines'
import { settingsOn, type SettingsChange } from '@shared/model/settings'
import { plDayMonth } from '@shared/format'
import { addDays } from '@shared/time/zone'
import { isSaved, saveRecord, storedAnswer, tryUpdateRecord, useData, type SaveAnswer, type SendState } from '../../store/data'
import { plannedDay } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { saveVariants, saveVariantsOutcome } from '../settings/categoryTreeEdits'
import { saveSettingsFrom, saveSettingsFromOutcome } from '../settings/settingsStore'
import { moveUncountedText, moveUnreadableText } from '../week/weekMove'

/** The length's button of a source other than a template: its kind, its name, the length the source gives now (none – no default yet) and the save. */
export interface LengthSource {
  kind: Exclude<CostSourceKind, 'template'>
  name: string
  /** What the source gives a block now: a routine's version's sum, a variant's or subcategory's default; undefined – no default length yet. */
  minutes: number | undefined
  save: () => Promise<SaveAnswer>
}

/**
 * D662, D663 (T3097): the length's source of the block `b` of the day `date` other than a template – null: a template's block (its button is D649's), no
 * source (a series, a buffer, a layer, a thing in the archive; a routine while „Rutyny” are put away, D1130), a length a variant set (D313, as D649), the source gives this length already, or a write „od
 * dziś” would not reach the block's day (a later dated entry writes over it – `lengthReaches`, przegląd 3). One basis: `categories` – the settings of the
 * block's day (what it got, also for `chosenLength` of the panel). `version` – the routine's version the day counts (`routineStepsOf`); `today` – the day the
 * change of the settings is from; `at` – the instant of the write (now).
 */
export function blockLengthSource(
  b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId' | 'categoryId' | 'variantId' | 'routine' | 'steps' | 'task' | 'durationMin' | 'byVariant'>,
  date: string,
  today: string,
  o: { templates: readonly Template[]; routines: readonly Routine[]; categories: Readonly<Record<string, CategoryRules | undefined>>; rd: RdFile; version?: RoutineVersion; at?: number }
): LengthSource | null {
  if (b.byVariant) return null
  const s = lengthSourceOf(b, date, o)
  if (!s || s.kind === 'template' || (s.kind === 'routine' && !featureOn(o.rd, 'routines'))) return null
  const version = o.version ?? 'normal'
  const minutes = s.kind === 'routine' ? routineMinutes(s.routine, version) : defaultMinOf(o.categories[s.categoryId], s.kind === 'variant' ? s.variantId : null)
  if (minutes === b.durationMin) return null
  if (s.kind !== 'routine' && !lengthReaches(o.rd.settings, s, b.durationMin, date, today, o.at ?? Date.now())) return null
  const length = () => dayLength(date, b.id)
  const save = async (): Promise<SaveAnswer> => {
    const n = await length()
    if (typeof n === 'string') {
      toast(`Nie zapisano: ${n}`, 'error', 8000)
      return false
    }
    if (s.kind === 'routine') return saveRoutineLength(s.routine.id, s.name, version, n)
    if (s.kind === 'variant') return saveVariantLength(s.categoryId, s.variantId, s.name, n, today)
    return saveCategoryLength(s.categoryId, s.name, n, today)
  }
  return { kind: s.kind, name: s.name, minutes, save }
}

/** The block's length in its day's plan as the day is now (read after the panel's change of it – the field the click left); a string – why not. */
async function dayLength(date: string, id: string): Promise<number | string> {
  const day = await plannedDay(date)
  if (day === 'file') return `${moveUnreadableText(date)}.`
  if (day === 'log') return `${moveUncountedText(date)}.`
  const b = day.ctx.plan.find((x) => x.id === id)
  return b ? b.durationMin : 'tego bloku nie ma już w planie.'
}

/** The toast of a write of a length: `when` – „od dziś”, „od dziś do DD.MM” (a later list of the variants, T3132), none – a routine (no dates). */
const savedText = (where: string, name: string, minutes: number, when: string | null): string => `Zapisano długość ${durationLabel(minutes)} na stałe w ${where} „${name}”${when ? ` ${when}` : ''}`

/**
 * D662 (T3132, przegląd 1): the first date after today a change of the settings writes the subcategory's list of variants (whole) with another default length
 * of the variant than `minutes` – from it on the write „od dziś” does not reach (as ✎, T1328); null – it reaches every date from today on.
 */
export function variantLengthUntil(settings: readonly SettingsChange[], today: string, categoryId: string, variantId: string, minutes: number | null): string | null {
  let first: string | null = null
  for (const ch of settings) {
    if (ch.from <= today) continue
    const cats = (ch.patch as { categories?: Record<string, { variants?: unknown }> }).categories
    const list = cats?.[categoryId]?.variants
    if (!Array.isArray(list)) continue
    const item = list.find((x): x is Record<string, unknown> => !!x && typeof x === 'object' && (x as { id?: unknown }).id === variantId)
    // A variant without the key (or not in the list) keeps the length before (as `categoryFrom`, przegląd 2): only an explicit other number or an
    // explicit null writes another one.
    if (!item || !Object.hasOwn(item, 'defaultMin')) continue
    const value = item.defaultMin === null ? null : typeof item.defaultMin === 'number' ? item.defaultMin : undefined
    if (value === undefined) continue
    if (value !== minutes && (first == null || ch.from < first)) first = ch.from
  }
  return first
}

/** „od dziś”, or „od dziś do DD.MM” when a later list of the variants holds another default length (`variantLengthUntil`). */
export function variantLengthWhen(settings: readonly SettingsChange[], today: string, categoryId: string, variantId: string, minutes: number | null): string {
  const until = variantLengthUntil(settings, today, categoryId, variantId, minutes)
  return until ? `od dziś do ${plDayMonth(addDays(until, -1))}` : 'od dziś'
}

/** The logical day of a „Cofnij” – its entry is from that day (past 04:00 – the next one, as D657). */
const todayNow = (made: string): string => useData.getState().view?.today ?? made

/** The subcategory's default length from today and this instant (D662). */
export async function saveCategoryLength(categoryId: string, name: string, minutes: number, today: string): Promise<SaveAnswer> {
  const at = Date.now()
  let ran = false
  let found = false
  let before: number | null = null
  const patch = (raw: RawRecord) => {
    ran = true
    const rules = settingsOn(rdFrom(raw).settings, today, at).categories[categoryId]
    if (!rules) return null
    found = true
    before = rules.defaultMin ?? null
    return before === minutes ? null : { categories: { [categoryId]: { defaultMin: minutes } } }
  }
  const saved = (await saveSettingsFromOutcome(patch, { from: today, at })).saved
  if (!ran) return false
  if (!found) {
    toast(`Nie zapisano: podkategorii „${name}” już nie ma.`, 'error', 8000)
    return false
  }
  if (before === minutes) return true
  if (!saved) return false
  const was = before
  // „Cofnij”: a new entry from the day of the „Cofnij” with the length before, only while the subcategory still has the one written.
  undoToast(savedText('podkategorii', name, minutes, 'od dziś'), () => {
    const day = todayNow(today)
    return saveSettingsFrom(
      (raw) => {
        const now = settingsOn(rdFrom(raw).settings, day, Date.now()).categories[categoryId]
        return now?.defaultMin === minutes ? { categories: { [categoryId]: { defaultMin: was } } } : null
      },
      { from: day, at: Date.now() }
    )
  })
  return true
}

/** The variant's default length from today and this instant (D662; the list of its subcategory written whole – `saveVariants`). */
export async function saveVariantLength(categoryId: string, variantId: string, name: string, minutes: number, today: string): Promise<SaveAnswer> {
  const at = Date.now()
  let ran = false
  let found = false
  let was: number | null = null
  const saved = (
    await saveVariantsOutcome(
      categoryId,
      (now) => {
        ran = true
        const v = now.find((x) => x.id === variantId)
        if (!v) return null
        found = true
        was = v.defaultMin ?? null
        return changeVariant(now, variantId, { defaultMin: minutes })
      },
      { from: today, at }
    )
  ).saved
  if (!ran) return false
  if (!found) {
    toast(`Nie zapisano: wariantu „${name}” już nie ma.`, 'error', 8000)
    return false
  }
  if (was === minutes) return true
  if (!saved) return false
  const before = was
  // A later list of the variants with another length writes over it from its date (as ✎, T1328): the toast says until when.
  const when = variantLengthWhen(useData.getState().rd.settings, today, categoryId, variantId, minutes)
  undoToast(savedText('wariancie', name, minutes, when), () =>
    saveVariants(
      categoryId,
      (now) => {
        const v = now.find((x) => x.id === variantId)
        return v && v.defaultMin === minutes ? changeVariant(now, variantId, { defaultMin: before }) : null
      },
      { from: todayNow(today), at: Date.now() }
    )
  )
  return true
}

/**
 * D663 (T3130, T3131): the steps of the routine's version scaled to `minutes` in its record as it is in the turn of the save (other fields stay); the worse
 * days' version empty – the usual one (what a block counts). „Cofnij” – the record as before.
 */
export async function saveRoutineLength(routineId: string, name: string, version: RoutineVersion, minutes: number): Promise<SaveAnswer> {
  const rel = paths.record('routine', routineId)
  const state: SendState = { afterSend: false }
  const made: { before: RawRecord | null; after: RawRecord | null; why: string | null; gone: boolean } = { before: null, after: null, why: null, gone: false }
  const out = await tryUpdateRecord(
    rel,
    (raw) => {
      const r = routineFrom(raw)
      if (!r) {
        made.gone = true
        return raw
      }
      const key: RoutineVersion = version === 'worse' && r.worse.length ? 'worse' : 'normal'
      const scaled = scaleSteps(routineSteps(r, version), minutes)
      if (typeof scaled === 'string') {
        made.why = scaled
        return raw
      }
      // Over the steps of the file: only their minutes change (a field this version does not know stays, przegląd 1); a step it cannot read – as it is.
      const byId = new Map(scaled.map((s) => [s.id, s.min]))
      const rawSteps = Array.isArray(raw[key]) ? (raw[key] as unknown[]) : []
      const steps = rawSteps.map((x) => (x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && byId.has((x as { id: string }).id) ? { ...(x as Record<string, unknown>), min: byId.get((x as { id: string }).id) } : x))
      const after = { ...raw, [key]: steps }
      made.before = raw
      made.after = after
      return after
    },
    state
  )
  if (made.why) {
    toast(`Nie zapisano: ${made.why}`, 'error', 8000)
    return false
  }
  if (made.gone || (out != null && !made.before && !made.after)) {
    if (out != null) toast(`Nie zapisano: rutyny „${name}” już nie ma.`, 'error', 8000)
    return false
  }
  const { before, after } = made
  if (isSaved(out) && before && after && !deepEqual(before, after)) undoToast(`${savedText('rutynie', name, minutes, null)} – kroki proporcjonalnie`, () => saveRecord(rel, after, before), { redo: true })
  return storedAnswer(out, state)
}
