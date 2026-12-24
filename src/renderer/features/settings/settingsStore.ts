/**
 * Saving the shared settings (spec „Każda zmiana ustawienia czytanego przez silnik albo grę działa domyślnie od jutra.
 * „Od dziś” dopisuje do dnia nową migawkę z chwilą zmiany”): a change of rd.json „settings” from the date chosen on the
 * settings screen; „od dziś” also writes the day's snapshot (the engine counts the rest of today by it). The modules and
 * the other shared settings without a date work at once; a module's change is noted in today's log (its rewards of that
 * day count neither way).
 */
import { create } from 'zustand'
import type { RawRecord } from '@shared/api'
import { featureOn, type FeatureId } from '@shared/model/features'
import { newId } from '@shared/model/ids'
import { DEFAULT_GENERAL, type ModuleId } from '@shared/model/rd'
import type { DayTypeId } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'
import { isSaved, logEvents, saveRd, trySaveRd, useData } from '../../store/data'
import { countDay, dayTypeNow, dayUsable } from '../../store/day'
import { toast } from '../../store/ui'

export type FromMode = 'tomorrow' | 'today' | 'date'

export const useSettingsFrom = create<{ mode: FromMode; date: string | null }>(() => ({ mode: 'tomorrow', date: null }))

/** Back to „od jutra” – when you leave the settings and when the logical day changes (T513, A7-13). */
export function resetSettingsFrom(): void {
  useSettingsFrom.setState({ mode: 'tomorrow', date: null })
}

/** „Od daty” takes only a day after today; false: refused (said by the caller), the date stays as it was (A7-13). */
export function setFromDate(d: string, today: string): boolean {
  if (!(d > today)) return false
  useSettingsFrom.setState({ date: d })
  return true
}

/** The date (and instant for „od dziś”) a change made now applies from. */
export function changeFrom(today: string): { from: string; at: number | null } {
  const { mode, date } = useSettingsFrom.getState()
  if (mode === 'today') return { from: today, at: Date.now() }
  if (mode === 'date' && date && date > today) return { from: date, at: null }
  return { from: addDays(today, 1), at: null }
}

/**
 * A change of the dated shared settings: `patch` nested like RulesSettings (lists whole); true once saved. „Od dziś”
 * keeps today's type (its last snapshot's) in the day's new snapshot – read at the change itself, so the screen never
 * counts the day only to know it (A7-08); a day that cannot be read now saves nothing „od dziś” (never a guessed type,
 * A7-09).
 */
export async function saveSettings(patch: Record<string, unknown>): Promise<boolean> {
  const today = useData.getState().view?.today
  if (!today) return false
  return saveSettingsFrom(patch, changeFrom(today))
}

/**
 * A change's patch: made before, or made in the turn of the save from rd.json as it is then (T517 – a list written whole, as a subcategory's
 * variants, made from the record of that moment; null – nothing to change, nothing saved).
 */
export type SettingsPatch = Record<string, unknown> | ((raw: RawRecord) => Record<string, unknown> | null)

/** Today cannot be read now: a change „od dziś” is not saved (never a guessed type, A7-09). */
export const TODAY_UNREAD_TEXT = 'Nie da się teraz odczytać dzisiejszego dnia – zmiana „od dziś” nie została zapisana. Spróbuj za chwilę albo wybierz „od jutra”.'

/** As `saveSettings`, from a date (and instant) chosen before – e.g. the „Cofnij” of a change made from that date. */
export async function saveSettingsFrom(patch: SettingsPatch, f: { from: string; at: number | null }): Promise<boolean> {
  const r = await saveSettingsFromOutcome(patch, f)
  return r.saved && r.snapshot
}

/** What became of a dated change: `saved` – its entry of rd.json; `snapshot` – today's snapshot of a change „od dziś” (true without one). */
export interface SettingsOutcome {
  saved: boolean
  snapshot: boolean
}

/** As `saveSettingsFrom`, the entry and today's snapshot told apart (D649: a „Cofnij” stands whenever the entry was written). */
export async function saveSettingsFromOutcome(patch: SettingsPatch, f: { from: string; at: number | null }): Promise<SettingsOutcome> {
  const today = useData.getState().view?.today
  if (!today) return { saved: false, snapshot: false }
  const { from, at } = f
  let todayType: DayTypeId = 'zwykly'
  if (at != null) {
    const type = await todayTypeNow(today)
    if (!type) {
      toast(TODAY_UNREAD_TEXT, 'error', 8000)
      return { saved: false, snapshot: false }
    }
    todayType = type
  }
  return saveSettingsChangeOutcome(patch, todayType, today, from, at)
}

/** Today's type now (its last snapshot's, or the day's own); null when the day cannot be read now. */
export async function todayTypeNow(today: string): Promise<DayTypeId | null> {
  try {
    const data = await window.rd.dayData(today)
    if (!dayUsable(data)) return null
    const { rd, templates, lectures, seriesPlans, routines, view } = useData.getState()
    return dayTypeNow(countDay(today, data, { changes: rd.settings, templates, lectures, series: seriesPlans, routines }, Date.now(), rd.general.modules.energy, view?.calibration === true))
  } catch {
    return null
  }
}

/**
 * A change of the dated shared settings from `from` (with `at` – „od dziś”, from that instant): true once saved. „Od
 * dziś” also writes today's snapshot – only after the change itself was saved.
 */
export async function saveSettingsChange(patch: SettingsPatch, todayType: DayTypeId, today: string, from: string, at: number | null): Promise<boolean> {
  const r = await saveSettingsChangeOutcome(patch, todayType, today, from, at)
  return r.saved && r.snapshot
}

/** As `saveSettingsChange`, the entry and today's snapshot told apart. */
export async function saveSettingsChangeOutcome(patch: SettingsPatch, todayType: DayTypeId, today: string, from: string, at: number | null): Promise<SettingsOutcome> {
  const made = Date.now()
  let changed = false
  const out = await trySaveRd((raw) => {
    const p = typeof patch === 'function' ? patch(raw) : patch
    if (!p) return raw
    changed = true
    return withSettingsChange(raw, p, from, at, made)
  })
  if (!changed || !isSaved(out)) return { saved: false, snapshot: false }
  // „Od dziś”: the rest of today counts by the new settings (the main process fills them in at the instant).
  return { saved: true, snapshot: at == null || (await logEvents([{ k: 'day.snapshot', day: today, at, dayType: todayType, reason: 'today' }])) }
}

/** rd.json with one more dated change of the settings (the one way a change is written – also a save of several records, D567). */
export function withSettingsChange(raw: RawRecord, patch: Record<string, unknown>, from: string, at: number | null, made = Date.now()): RawRecord {
  const list = Array.isArray(raw.settings) ? raw.settings : []
  return { ...raw, settings: [...list, { id: newId(), from, at, made, patch }] }
}

/** A shared setting without a date (it works at once). */
export async function saveGeneral(patch: Record<string, unknown>): Promise<void> {
  await saveRd((raw) => {
    const g = raw.general && typeof raw.general === 'object' ? (raw.general as Record<string, unknown>) : {}
    return { ...raw, general: { ...g, ...patch } }
  })
}

/** A module on or off: at once, noted in today's log (energy by its own event, which the energy engine reads). */
export async function setModule(m: ModuleId, on: boolean): Promise<boolean> {
  const state = useData.getState()
  const today = state.view?.today
  const was = state.rd.general.modules[m] ?? DEFAULT_GENERAL.modules[m]
  if (was === on) return false
  const out = await trySaveRd((raw) => {
    const g = raw.general && typeof raw.general === 'object' ? (raw.general as Record<string, unknown>) : {}
    const modules = g.modules && typeof g.modules === 'object' ? (g.modules as Record<string, unknown>) : {}
    return { ...raw, general: { ...g, modules: { ...modules, [m]: on } } }
  })
  // The day's log notes only a change that was saved (A7-12).
  if (today && isSaved(out)) await logEvents([m === 'energy' ? { k: 'energy.module', day: today, on, was } : { k: 'module.set', day: today, module: m, on, was }])
  return isSaved(out)
}

/**
 * A function of „Czego nie używasz?” shown or put away (D1130): at once, on every device – no event of the log (nothing of the day reads it), its
 * data untouched. False – it is so already, or it was not saved.
 */
export async function setFeature(id: FeatureId, on: boolean): Promise<boolean> {
  if (featureOn(useData.getState().rd, id) === on) return false
  return isSaved(
    await trySaveRd((raw) => {
      const g = raw.general && typeof raw.general === 'object' ? (raw.general as Record<string, unknown>) : {}
      const features = g.features && typeof g.features === 'object' ? (g.features as Record<string, unknown>) : {}
      return { ...raw, general: { ...g, features: { ...features, [id]: on } } }
    })
  )
}
