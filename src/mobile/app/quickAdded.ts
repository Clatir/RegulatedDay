/**
 * D975 (UX-WSP-2, UX-TEL-5): what the phone says after a quick entry saved – „Dodano do Skrzynki: X · Cofnij” (the standing rule: a change of the plan
 * made in one move ends in a message with „Cofnij”, on the window's stack as any other – Ctrl+Z, „⋯ → Cofnij ostatnią zmianę”). „Cofnij” = `quickUndo` of
 * the batch the save returned (the sprawa, and the block its words put on the axis, away – only while they stand as the save made them).
 */
import { quickUndoText, QUICK_UNDO_ASKED } from '@shared/quickList'
import { quickSavedText } from '@shared/quickSaid'
import { UNDO_DONE, UNDO_KEPT } from '@renderer/lib/undoStack'
import { toast, undoToast } from '@renderer/store/ui'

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

/** The message after a quick entry saved: with „Cofnij” when there is a batch to take back, else the plain one as before. */
export function quickAddedToast(title: string, batch: string | null, request = false): void {
  const text = quickSavedText(title, { request })
  if (batch) undoToast(text, () => undoQuickAdd(batch))
  else toast(text, 'info', 3500)
}
