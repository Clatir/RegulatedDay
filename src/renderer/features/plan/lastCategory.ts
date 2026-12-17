/**
 * The category a new block starts with (D371, D1077): the one of the block added last – from the small window of „Tydzień”, from the panel of a
 * new block, from „+ Blok”, Ctrl+N and the axis of „Dziś” (one memory for all of them; „used” = the block is saved) – remembered by this computer
 * in the window's own storage (nothing in the data folder: it is a habit of this window, not data). Storage that cannot be read or written is
 * no memory, never an error.
 */
import { newBlockMin } from '@shared/engine/planEdit'
import { categoryOptions, type Names } from './blockView'

const KEY = 'rd.newBlockCategory'

/** The category remembered, null when none (or the storage is not there). */
export function lastNewBlockCategory(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** Remembers the category of a block just added (only once it is saved – „used” means a block written). */
export function rememberNewBlockCategory(categoryId: string): void {
  try {
    localStorage.setItem(KEY, categoryId)
  } catch {
    // No storage: the next block starts with „Inne” again.
  }
}

/** The category to start with: the remembered one if it can still be chosen (not archived or gone), else „Inne”, else the first. */
export function startCategory(remembered: string | null, available: readonly string[], fallback = 'inne'): string {
  if (remembered != null && available.includes(remembered)) return remembered
  return available.includes(fallback) ? fallback : (available[0] ?? fallback)
}

/**
 * D662 (T3099), D1077: the subcategory a new block starts with (the one remembered, `startCategory`) and the length it gives – its default (60 min
 * without one). Shared by the window of „Tydzień” / „3 dni” / the month, by „Dziś” („+ Blok”, Ctrl+N, the axis, the column of hours) and by „Szablony”.
 * `noSession` – „Szablony” (T6198): a block of a template becomes a session only through `templateBlockPatch` (D511, with the session's data), so a
 * remembered category of sessions falls back to „Inne” there; the days keep it (a block of a session category in a day is an ordinary block).
 */
export function newBlockStart(names: Pick<Names, 'rd' | 'settings'>, o: { noSession?: boolean } = {}): { categoryId: string; length: number } {
  const available = categoryOptions(names)
    .map((x) => x.value)
    .filter((id) => !o.noSession || names.settings.categories[id]?.kind !== 'session')
  const categoryId = startCategory(lastNewBlockCategory(), available)
  return { categoryId, length: newBlockMin(names.settings.categories, categoryId) }
}
