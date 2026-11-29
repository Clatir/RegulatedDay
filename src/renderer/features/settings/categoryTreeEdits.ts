/**
 * Saving a change of the tree of categories (D510) – the window's API for „Kategorie” in the settings and the quick edits of a block's
 * panel. The categories (groups) and the place of a subcategory are rd.json's and work at once (`saveTree` with a function of
 * `model/categoryTree.ts`: `addGroupRaw`, `updateGroupRaw`, `setCategoryGroupRaw`, `removeGroupRaw`), each made from the record as it is in
 * the turn of the save (T517); „Cofnij” turns the edit over (`undoTree`). A subcategory's variants are dated settings (`saveVariants` with
 * `addVariant`, `changeVariant`, `archiveVariant`): the list is made in the turn of the save from the settings in force from the change's
 * date – „od kiedy” of the screen, or the date given (the quick edits: from today, D514).
 *
 * `tree.change` for an older version (T1313) is not written here: the window's one way of saving (`store/data.ts`) writes it, once a day,
 * after any save that wrote a change of the tree (T1391).
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { editStands, inverseEdit } from '@shared/data/merge'
import type { Variant } from '@shared/model/categories'
import { variantsPatch, type VariantEntry } from '@shared/model/categoryTree'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { rawRecord, saveAnswer, trySaveWith, useData, type SendState } from '../../store/data'
import { saveCalendars } from './calendarEdits'
import { changeFrom, saveSettingsFrom, saveSettingsFromOutcome, type SettingsOutcome } from './settingsStore'

/**
 * rd.json changed by a function of the tree, in its turn – the save of rd.json's own lists (`saveCalendars`: an unreadable rd.json sends
 * nothing and says so); `entry` – what was sent (for „Cofnij”), null when nothing changed or nothing was sent.
 */
export const saveTree = saveCalendars

/**
 * How a „Cofnij” went: done, the file changed since (it stays as it is), rd.json unreadable now, a question (it met a change on another
 * computer – the banner asks, the window said so; or the result is not known after the send, T1420), or nothing was saved.
 */
export type TreeUndo = 'undone' | 'changed' | 'unreadable' | 'asked' | 'failed'

/**
 * „Cofnij” of a change of the tree (a group removed with its subcategories moved or archived): the edit turned over (`inverseEdit`), only
 * while rd.json still stands as the change left it – a field changed since (on another computer) is never overwritten.
 */
export async function undoTree(entry: EditEntry): Promise<TreeUndo> {
  let problem: 'changed' | 'unreadable' | null = null
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(() => {
    const now = rawRecord('rd.json')
    problem = null
    if (!now) problem = 'unreadable'
    else if (!editStands(entry, now, null)) problem = 'changed'
    return problem || !now ? [] : [inverseEdit(entry, now, null)]
  }, state)
  if (problem) return problem
  const answer = saveAnswer(out, state)
  return answer === true ? 'undone' : answer === 'asked' ? 'asked' : 'failed'
}

/**
 * A change of a subcategory's variants (dated settings): `change` gets the variants in force from the change's date (`f`; left out – „od
 * kiedy” of the settings screen) as rd.json is in the turn of the save and gives the list to write (null – nothing, nothing saved). True once
 * saved; „od dziś” writes the day's snapshot too (`saveSettingsFrom`).
 */
export async function saveVariants(categoryId: string, change: (now: readonly Variant[]) => VariantEntry[] | null, f?: { from: string; at: number | null }): Promise<boolean> {
  const r = await saveVariantsOutcome(categoryId, change, f)
  return r.saved && r.snapshot
}

/** The patch of a change of a subcategory's variants, made in the turn of the save from rd.json as it is then (null – nothing to change). */
const variantsChange =
  (categoryId: string, change: (now: readonly Variant[]) => VariantEntry[] | null, when: { from: string; at: number | null }) =>
  (raw: RawRecord): Record<string, unknown> | null => {
    const rules = settingsOn(rdFrom(raw).settings, when.from, when.at).categories[categoryId]
    const list = rules ? change(rules.variants) : null
    return list ? variantsPatch(categoryId, list) : null
  }

/** As `saveVariants`, the entry and today's snapshot told apart (`saveSettingsFromOutcome`, D649). */
export async function saveVariantsOutcome(categoryId: string, change: (now: readonly Variant[]) => VariantEntry[] | null, f?: { from: string; at: number | null }): Promise<SettingsOutcome> {
  const today = useData.getState().view?.today
  if (!today) return { saved: false, snapshot: false }
  const when = f ?? changeFrom(today)
  return saveSettingsFromOutcome(variantsChange(categoryId, change, when), when)
}
