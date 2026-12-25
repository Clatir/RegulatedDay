/**
 * D975 (UX-WSP-2, UX-TEL-5): what the phone says after a quick entry saved – „Dodano do Skrzynki: X · Cofnij” (the standing rule: a change of the plan
 * made in one move ends in a message with „Cofnij”, on the window's stack as any other – Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”). „Cofnij” = `quickUndo` of
 * the batch the save returned (the sprawa, and the block its words put on the axis, away – only while they stand as the save made them).
 */
import type { QuickAddResult } from '@shared/api'
import { TITLE_MAX } from '@shared/model/requests'
import { quickUndoText, QUICK_UNDO_ASKED } from '@shared/quickList'
import { quickSavedText, QUICK_SAID_MAX } from '@shared/quickSaid'
import { shortTitle } from '@shared/widget'
import { UNDO_DONE, UNDO_KEPT } from '@renderer/lib/undoStack'
import { closeToast, toast, undoToast } from '@renderer/store/ui'

/** T5326: the entry's sprawa was taken away already (nothing to take back – `undone` 0, nothing `kept`): no „Cofnięto”, no step done. */
export const QUICK_UNDO_NOTHING = 'Tej sprawy już nie ma – nie było czego cofnąć.'

/** „Cofnij” of the entry: taken back – `UNDO_DONE` (only when something went away); gone already – said; changed since or asked about – said, it leaves the stack; not tried (a failing call) – it stays (`UNDO_KEPT`). */
export async function undoQuickAdd(batch: string): Promise<typeof UNDO_DONE | typeof UNDO_KEPT | undefined> {
  try {
    const r = await window.rd.quickUndo(batch)
    if (r.ok && r.asked) {
      toast(QUICK_UNDO_ASKED, 'info', 6000)
      return undefined
    }
    if (r.ok && !r.kept) {
      if (r.undone > 0) return UNDO_DONE
      toast(QUICK_UNDO_NOTHING, 'info', 6000)
      return undefined
    }
    if (r.ok) {
      toast(quickUndoText(r.undone, r.kept), 'info', 6000)
      return undefined
    }
    toast(r.error ?? 'Nie cofnięto – spróbuj jeszcze raz.', 'error', 6000)
    return r.again ? UNDO_KEPT : undefined
  } catch (e) {
    toast(`Nie cofnięto: ${e instanceof Error ? e.message : String(e)}`, 'error', 6000)
    return UNDO_KEPT
  }
}

/** The red message of a link not saved yet (it stays till „×”) – one at a time (the links go in their order): untrue once another try ended. */
let unsaved: number | null = null
function closeUnsaved(): void {
  if (unsaved != null) closeToast(unsaved)
  unsaved = null
}

/**
 * D1128: what a link of the app did – the same words as after the field (`quickAddedToast`); one that waits, or had nothing to add, said too.
 * `result` null – not saved now.
 */
export function linkSaved(link: { text: string; cut: boolean }, result: QuickAddResult | null): void {
  closeUnsaved()
  if (!result?.ok) {
    unsaved = toast(`Nie zapisano jeszcze z linku: ${shortTitle(link.text, QUICK_SAID_MAX)} – spróbuję po powrocie do aplikacji.`, 'error', 0)
    return
  }
  const title = result.title ?? link.text
  if (result.asked) toast(quickSavedText(title, { asked: true, request: result.request }), 'info', 8000)
  else quickAddedToast(title, result.batch ?? null, result.request, result)
  if (link.cut) toast(LINK_CUT, 'info', 8000)
}

export const LINK_EMPTY = 'Link bez treści – nic nie dodano.'
export const LINK_CUT = `Tekst z linku był za długi – zapisano pierwsze ${TITLE_MAX} znaków.`

/** `link` – one that waited: a red message said before is about it. */
export function linkEmpty(link?: { text: string }): void {
  if (link) closeUnsaved()
  toast(LINK_EMPTY, 'info', 6000)
}

/** The message after a quick entry saved (on the axis – „Dodano na oś: … – dziś 14:30”, D1125): with „Cofnij” when there is a batch to take back, else the plain one as before. */
export function quickAddedToast(title: string, batch: string | null, request = false, placement: { placed?: string; notPlaced?: string } = {}): void {
  const text = quickSavedText(title, { request, ...placement })
  if (batch) undoToast(text, () => undoQuickAdd(batch))
  else toast(text, 'info', 3500)
}
