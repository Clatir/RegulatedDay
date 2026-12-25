/**
 * Removals in „Szablony” with the attachments they take (D415, D420, T841, T847, T923): a block taken out of a template
 * from a date, and a whole template. One edit: the template's change and the soft removal of its attachments (`removedAt`
 * – their files stay 30 days, then the leader deletes them, T806), each attachment laid by the queue only once the
 * template's change is (`EditEntry.after`): waiting for the folder – they wait with it; a question – they wait for your
 * answer, „theirs” takes them out with it, so a block that stays never loses its attachments. Refused while the list of
 * attachments cannot be read (`DataView.attachmentsUnread` – unknown is never „none”). „Cofnij” for 10 s brings back the
 * template as it was before the change (a change made since on another computer stays a question) and, with it, the
 * attachments.
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { defaultDayType } from '@shared/engine/createDay'
import { ATTACHMENTS_UNREAD_TEXT, attachmentUndoOf, dayKeepsBlock, removalEdits, restoreEdits, sessionAttachmentDates, templateRemovalIds, type AttachmentUndo } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, templateFor, templateFrom, versionCopy, withTemplateVersion, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { settingsOn, type SettingsChange } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { addDays, weekday } from '@shared/time/zone'
import { deepEqual, sameContentAs } from '@shared/data/merge'
import { UNDO_KEPT } from '../../lib/undoStack'
import { BROKEN_FILE_TEXT, brokenRels, editNotice, editOf, isSaved, rawRecord, readDayFiles, saveAnswer, tryUpdateRecord, trySaveWith, unreadableRels, useData, withOwner, type SendState } from '../../store/data'
import { toast, undoToast } from '../../store/ui'

/** The first day a template still makes (today is made from it already). */
const tomorrowOf = (): string => addDays(useData.getState().view?.today || logicalDayOf(Date.now()), 1)

/** What the files of the days say of the attachments a change of a template may take (`templateRemovalIds`). */
interface DaysSaid {
  makes: (date: string) => boolean
  keeps: (date: string, blockId: string) => boolean
}

/**
 * Read from the files of `dates` (with your queued edits): whether the template makes the day (D511, T1407) – its type (the file's, else the week's) and
 * the template for it (`templateFor`) – and whether the day keeps the block itself (`dayKeepsBlock`, T6660). A day whose file cannot be read now – not made
 * and kept (its attachments stay); the files not read at all (T1418) – every day so: the change is saved, the days keep their attachments, as before it,
 * and the window's log says so.
 */
async function daysSaid(templateId: string, dates: readonly string[]): Promise<DaysSaid> {
  let files: Record<string, RawRecord | null> = {}
  try {
    if (dates.length) files = await readDayFiles(dates)
  } catch (e) {
    console.warn(`szablon ${templateId}: pliki dni z załącznikami nieczytelne (${String(e)}) – załączniki dni zostają`)
  }
  const { rd, templates } = useData.getState()
  const read = new Map(dates.flatMap((date) => (date in files ? [[date, dayFileFrom(files[date] ?? null, date)] as const] : [])))
  return {
    makes: (date) => {
      const f = read.get(date)
      return f != null && templateFor(templates, f.dayType ?? defaultDayType(date, settingsOn(rd.settings, date)), weekday(date), date)?.template.id === templateId
    },
    keeps: (date, blockId) => {
      const f = read.get(date)
      return f == null || dayKeepsBlock(f, blockId)
    }
  }
}

/**
 * The template's edit (the first entry) and the soft removal of the attachments the change takes (`templateRemovalIds`
 * over the template before and after it), each going with the template's edit; what their „Cofnij” needs. A removed
 * template the move of sessions made (D511, T1412): rd.json says it is gone (`movedLayer.gone`), with the template's edit
 * too – its type's days are never made from the layer as „not come yet”. `at` – the instant written into them (D1129: one two devices write alike).
 */
export async function withAttachments(edit: EditEntry, templateId: string, before: Template | null, after: Template | null, at = Date.now()): Promise<{ entries: EditEntry[]; undo: AttachmentUndo | null }> {
  const tomorrow = tomorrowOf()
  const { attachments: known } = useData.getState()
  // The days whose own attachments may go: of a block the change takes out of them, and of a session (which the day's type decides).
  const own = new Set(templateRemovalIds(known, templateId, before, after, tomorrow))
  const dates = new Set([...sessionAttachmentDates(known, before, tomorrow), ...known.flatMap((a) => (a.owner.scope === 'day' && own.has(a.id) ? [a.owner.date] : []))])
  const { makes, keeps } = await daysSaid(templateId, [...dates].sort())
  const { view, attachments } = useData.getState()
  const removed = removalEdits(view?.attachments ?? [], templateRemovalIds(attachments, templateId, before, after, tomorrow, makes, keeps), at)
  const gone = after ? null : goneEdit(templateId, at)
  return { entries: withOwner(edit, gone ? [...removed, gone] : removed), undo: attachmentUndoOf(removed, at) }
}

/** rd.json with the change saying a template the move made is gone (T1412) – null: not one of the move's, or said already. */
function goneEdit(templateId: string, at: number): EditEntry | null {
  const raw = rawRecord(paths.settings)
  const moved = settingsOn(useData.getState().rd.settings, tomorrowOf()).movedLayer
  if (!raw || !moved?.made[templateId] || moved.gone[templateId]) return null
  // With the move's date: a layer without it is none (T1458) – laid before the move's own change, it still says so.
  const change: SettingsChange = { id: `sesje-usuniety-${templateId}`, from: moved.from, at: null, made: at, patch: { movedLayer: { from: moved.from, gone: { [templateId]: true } } } }
  const list = Array.isArray(raw.settings) ? raw.settings : []
  return editOf(paths.settings, raw, { ...raw, settings: [...list, change] })
}

/** „Cofnij”: the template back as `before` over what the change left (`after`), its attachments with it (T923). */
function undoRemoval(rel: string, after: RawRecord | null, before: RawRecord, attachments: AttachmentUndo | null): Promise<unknown> {
  return trySaveWith(() => {
    const back = editOf(rel, after, before)
    const restore = attachments ? restoreEdits(useData.getState().view?.attachments ?? [], attachments) : []
    // The template stands as before already (nothing to write): the attachments alone.
    return withOwner(back, restore)
  })
}

/** What a removal of a template's block or of a template found in its turn. */
interface Made {
  unread: boolean
  before: RawRecord | null
  after: RawRecord | null
  attachments: AttachmentUndo | null
}
const nothing = (): Made => ({ unread: false, before: null, after: null, attachments: null })

/**
 * „Usuń z szablonu” (D420): the block out of the template's version from `from` (made when it is not there yet, as every
 * change of a template), with its attachments (D415, T847): the template's own of the block when no version from tomorrow
 * on keeps it, and the days' own of its occurrences on the days that lose it (one whose file holds the block does not, T6660). True once saved („Cofnij” in a toast).
 */
export async function removeTemplateBlock(templateId: string, from: string, block: Pick<PlanBlock, 'id'>, name: string): Promise<boolean> {
  const rel = paths.record('template', templateId)
  const made = nothing()
  const out = await trySaveWith(async () => {
    if (useData.getState().view?.attachmentsUnread) {
      made.unread = true
      return []
    }
    const before = rawRecord(rel)
    const t = before ? templateFrom(before) : null
    if (!before || !t) return []
    const next = withTemplateVersion(t, from, (v) => ({ blocks: v.blocks.filter((b) => b.id !== block.id) }))
    const after = templateJson(next, before)
    const edit = editOf(rel, before, after)
    // Not in the version any more (removed meanwhile): nothing to write, nothing said.
    if (!edit) return []
    const w = await withAttachments(edit, templateId, t, next)
    Object.assign(made, { before, after, attachments: w.undo })
    return w.entries
  })
  return done(made, out, rel, `Usunięty z szablonu: ${name}`)
}

/**
 * „Usuń” of a template (D420): as a removal of all its blocks – the record goes with the template's own attachments of
 * every block and the days' own of its blocks from tomorrow (today, made from it already, keeps them, and so does a day whose file holds the block). True once saved
 * („Cofnij” in a toast).
 */
export async function removeTemplate(templateId: string, name: string): Promise<boolean> {
  const rel = paths.record('template', templateId)
  const made = nothing()
  const out = await trySaveWith(async () => {
    if (useData.getState().view?.attachmentsUnread) {
      made.unread = true
      return []
    }
    const before = rawRecord(rel)
    const edit = before ? editOf(rel, before, null) : null
    if (!before || !edit) return []
    const w = await withAttachments(edit, templateId, templateFrom(before), null)
    Object.assign(made, { before, attachments: w.undo })
    return w.entries
  })
  return done(made, out, rel, `Usunięty szablon: ${name}`)
}

/**
 * After the edit: refused for the list – said; the template's change (the first entry – a record of an attachment that met
 * a question is not it, T931) saved – „Cofnij” for the template and its attachments.
 */
function done(made: Made, out: Awaited<ReturnType<typeof trySaveWith>>, rel: string, text: string): boolean {
  if (made.unread) {
    toast(ATTACHMENTS_UNREAD_TEXT, 'error', 8000)
    return false
  }
  const { before, after, attachments } = made
  if (!before || !out || !isSaved(out.slice(0, 1))) return false
  undoToast(text, () => undoRemoval(rel, after, before, attachments), { redo: true })
  return true
}

/**
 * The block just made on the axis of a template whose panel opens with the cursor in „Nazwa” (D431, T1027): kept while it is
 * selected and its panel has not shown yet (its save may come later than the selection); once shown, or another block picked,
 * forgotten – coming back to it later does not put the cursor there again.
 */
export function freshAfter(fresh: string | null, selected: string | null, shown: string | null): string | null {
  return fresh != null && selected === fresh && shown !== fresh ? fresh : null
}

/** What a version holds without its date: blocks, budget, limit and the move of the layer of sessions. */
const bodyOf = (v: TemplateVersion) => ({ blocks: v.blocks, budgetMin: v.budgetMin, maxMin: v.maxMin, sessionsMoved: v.sessionsMoved ?? null })

/** A version nothing needs: empty with nothing in force before it (`before` – the version before it, none), or what the one in force before it is. */
function needless(v: TemplateVersion, before: TemplateVersion | undefined): boolean {
  // The one before as a copy of it from this date would be (D640: without the steps of cost that end by then – `versionCopy`).
  return deepEqual(bodyOf(versionCopy(v, v.from)), before ? bodyOf(versionCopy(before, v.from)) : { blocks: [], budgetMin: null, maxMin: null, sessionsMoved: null })
}

/** The words of a „Cofnij” of the line „Przesunięto N bloków” that came after the template changed or went (D638, N23). */
export const TEMPLATE_CHANGED_TEXT = 'Szablon zmienił się od tej zmiany – zostaje tak, jak jest.'
/** The words of a „Cofnij” of that line while the template cannot be read now (not broken): it is tried again (T2842, T2844). */
export const TEMPLATE_UNREADABLE_TEXT = 'Nie cofnięto – szablonu nie da się teraz odczytać. Spróbuj za chwilę.'

/**
 * „Cofnij” of the template's line „Przesunięto N bloków” from the window's stack (D367, D372, D638): the template as before the push – written
 * only while the template stands as the push left it (what the line itself is shown by: the same template from `after`); removed or changed
 * since – nothing written, the message says so; not readable now (the view's problems) – nothing written, the error offers „Cofnij” again
 * (the same change of the stack) and the change stays (`UNDO_KEPT`). The line's own button (shown only then) does what it always did. The save
 * starts at once (N23).
 */
export async function undoTemplatePush(rel: string, made: { before: RawRecord; after: RawRecord }): Promise<typeof UNDO_KEPT | undefined> {
  let fate: 'ok' | 'changed' | 'broken' | 'unreadable' = 'ok'
  const out = await trySaveWith(() => {
    const now = rawRecord(rel)
    if (brokenRels([rel]).length) fate = 'broken'
    else if (unreadableRels([rel]).length) fate = 'unreadable'
    else {
      const t = now ? templateFrom(now) : null
      fate = t == null || !deepEqual(t, templateFrom(made.after)) ? 'changed' : 'ok'
    }
    return fate === 'ok' ? [editOf(rel, made.after, made.before)] : []
  })
  if (!out) return undefined
  const verdict = fate as 'ok' | 'changed' | 'broken' | 'unreadable'
  if (verdict === 'changed') toast(TEMPLATE_CHANGED_TEXT, 'info', 6000)
  // Broken: never written over – the change leaves the stack with the word (T2844).
  if (verdict === 'broken') toast(BROKEN_FILE_TEXT, 'error', 8000)
  if (verdict !== 'unreadable') return undefined
  toast(TEMPLATE_UNREADABLE_TEXT, 'error', 10_000, { label: 'Cofnij', run: () => undoTemplatePush(rel, made) })
  return UNDO_KEPT
}

/**
 * „Cofnij” of „Dodano blok” (D563 P2) – the inverse of the add (`made`: the template's record before it and right after it, as the page made it).
 * The template as it still stands as the add left it (`sameContentAs`: the main process stamps `updatedAt` and `updatedBy` on what it writes):
 * written back as it was before. Changed since (the name typed in the panel, another field, a second add): one rule on the template as it is now –
 * the block out by its id from every version that has it (also the ones copied later), and each version that lost it out as well when it is
 * needless now (`needless`: empty with nothing in force before it, or what the one in force before it is – blocks, budget, limit) and was not needless
 * before the add (or was not there): no version stays that would take the days with an empty plan, and one that was empty before the add stays (a
 * template without a version makes no day). A version that did not lose the block is left as it is. A block gone already says there is nothing to
 * take back, a record that cannot be read – that; a question (the queue's notice) or a refusal that the save said itself – nothing more.
 */
export async function undoAddedBlock(templateId: string, blockId: string, made: { before: RawRecord; after: RawRecord }): Promise<void> {
  const rel = paths.record('template', templateId)
  const state: SendState = { afterSend: false }
  let read = false
  let found = false
  const out = await tryUpdateRecord(
    rel,
    (raw) => {
      const t = templateFrom(raw)
      if (!t) return raw
      read = true
      if (sameContentAs(raw, made.after)) {
        found = true
        return made.before
      }
      if (!t.versions.some((v) => v.blocks.some((b) => b.id === blockId))) return raw
      found = true
      // The versions as they were before the add: one that was needless then stays, whatever it is now.
      const was = templateFrom(made.before)?.versions ?? []
      const wasNeedless = (date: string): boolean => {
        const i = was.findIndex((v) => v.from === date)
        return i >= 0 && needless(was[i]!, was[i - 1])
      }
      const kept: TemplateVersion[] = []
      for (const v of t.versions) {
        if (!v.blocks.some((b) => b.id === blockId)) {
          kept.push(v)
          continue
        }
        const now = { ...v, blocks: v.blocks.filter((b) => b.id !== blockId) }
        if (!needless(now, kept.at(-1)) || wasNeedless(v.from)) kept.push(now)
      }
      return templateJson({ ...t, versions: kept }, raw)
    },
    state
  )
  if (!read) return void toast('Nie cofnięto – szablonu nie da się teraz odczytać (może go już nie ma).', 'error', 8000)
  if (!found) return void toast('Tego bloku już nie ma w szablonie – nie ma czego cofać.', 'info', 6000)
  // A question is the queue's (its notice, the banner); nothing sent was said by the save itself; the rest of a refusal says so here.
  if (saveAnswer(out, state) === false && out != null && !editNotice(out)) toast('Nie cofnięto – zapis się nie udał.', 'error', 8000)
}
