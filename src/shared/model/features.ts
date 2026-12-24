/**
 * „Czego nie używasz?” (D1130, Ustawienia → Moduły): whole functions of the application you can put away. One switched off is gone from every
 * place that shows it – its page, its row of the morning plan with what „Zatwierdź” writes for it, the bars' lines and buttons, the menus, Ctrl K.
 * Nothing else changes: its data and events stay as they are and count where they counted (the day's engine, the energy, the game never read
 * this map), so a switch is no event of the log and no rule of the day. Shared by the computers (rd.json `general.features`, beside the modules
 * of D94), all on at the start; an older version leaves the field alone. Only the views ask – `featureOn`, `usedRoutines`, in the window `store/features.ts`.
 */
import type { RdFile } from './rd'

export type FeatureId = 'goals' | 'sideB' | 'room' | 'stats' | 'matrix' | 'routines' | 'assess'

/** In the order of the list in the settings. */
export const FEATURES: readonly FeatureId[] = ['goals', 'sideB', 'room', 'stats', 'matrix', 'routines', 'assess']

/** The title of the list (the settings, Ctrl K). */
export const FEATURES_TITLE = 'Czego nie używasz?'
export const FEATURES_NOTE = 'Dane zostają. Po włączeniu wszystko wraca.'

/** A function's name, and what of it goes away – `quoted`: a name the list shows in quotes (words of a row or a button, not of a page). */
export const FEATURE_INFO: Record<FeatureId, { name: string; quoted?: true; gone: string }> = {
  goals: { name: 'Cele miesiąca', gone: 'krok w planie porannym i pasek w „Tygodniu”' },
  sideB: { name: 'Strona B tygodnia', quoted: true, gone: 'krok w poniedziałek rano' },
  room: { name: 'Pokój', gone: 'strona w menu' },
  stats: { name: 'Statystyki', gone: 'strona w menu' },
  matrix: { name: 'Macierz', gone: 'widok w „Sprawach”' },
  routines: { name: 'Rutyny', gone: 'strona w menu, kroki do odhaczania i pytania o nie' },
  assess: { name: 'Ocena puli', quoted: true, gone: 'przycisk pod „⋯” na pasku' }
}

/** The name as the list and the messages write it. */
export const featureLabel = (id: FeatureId): string => (FEATURE_INFO[id].quoted ? `„${FEATURE_INFO[id].name}”` : FEATURE_INFO[id].name)

export type Features = Record<FeatureId, boolean>

export const ALL_FEATURES: Features = { goals: true, sideB: true, room: true, stats: true, matrix: true, routines: true, assess: true }

/** The map as read: only what the file says „false” of is away (a broken or missing entry – shown). */
export function featuresFrom(v: unknown): Features {
  const r = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  return Object.fromEntries(FEATURES.map((id) => [id, r[id] !== false])) as Features
}

/**
 * The routines a card or a list of them shows: undefined – „Rutyny” are put away (their blocks stay, with their names, costs and own steps). Not for what
 * shows or writes a block's steps: that takes the whole list and `away` (`model/routineSteps.ts`).
 */
export const usedRoutines = <T>(rd: Pick<RdFile, 'general'>, routines: T): T | undefined => (featureOn(rd, 'routines') ? routines : undefined)

/** Whether you use the function `id` – the one question of every place that shows it. */
export const featureOn = (rd: Pick<RdFile, 'general'>, id: FeatureId): boolean => rd.general.features[id]
