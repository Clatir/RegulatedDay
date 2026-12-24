/**
 * The files of the morning plan's „Zatwierdź” taken back (D1108, D1109) – one rule for the window's „Cofnij” and the bar's: all of them or none, each while its
 * fields stand as the click left them.
 */
import type { EditEntry, RawRecord } from '../api'
import { dayRaw } from './dayEdits'
import { editStands, inverseEdit, recordEdit } from './merge'
import { classify } from './paths'

/** Why nothing is written when a day's file cannot be read now (never taken for a day without a file). */
export const DAY_UNREADABLE = 'Pliku dnia nie da się teraz odczytać – nic nie zapisano, spróbuj za chwilę.'
/** Why a „Cofnij” leaves what the plan has: its fields changed since. */
export const PLAN_CHANGED_TEXT = 'Plan zmienił się od tej zmiany – zostaje tak, jak jest teraz.'

export interface FileStep {
  rel: string
  entry: EditEntry
  /** The file as the click left it. */
  made: RawRecord | null
}

/** The day of a day's file; null – another record. */
export const dateOfFile = (rel: string): string | null => {
  const c = classify(rel)
  return c?.kind === 'day' && c.date ? c.date : null
}

/**
 * The inverses of `files` over the files as they are now (`found`; null – not readable, a file missing in it too): all of them, or why none – `changed` (a field
 * of the click is another now: it stays for good), `unreadable` (worth another try). A day's file the click made (none before) that holds more by now keeps
 * the rest – only the click's fields go.
 */
export function filesBack(files: readonly FileStep[], found: ReadonlyMap<string, RawRecord | null> | null): EditEntry[] | 'changed' | 'unreadable' {
  const back: EditEntry[] = []
  for (const f of files) {
    if (!found?.has(f.rel)) return 'unreadable'
    const date = dateOfFile(f.rel)
    const now = found.get(f.rel) ?? null
    const fields = f.entry.create && date != null && now ? recordEdit(f.rel, dayRaw(null, date), f.made) : null
    const e = editStands(f.entry, now, f.made) ? f.entry : fields && editStands(fields, now, f.made) ? fields : null
    const inverse = e && inverseEdit(e, now, f.made)
    if (!inverse) return 'changed'
    back.push(inverse)
  }
  return back
}
