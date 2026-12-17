/**
 * „Zatwierdź” of the morning plan (D1076): one click – the answer „bez zmian” to every card of the plan not answered yet (`morningKeep`) and the
 * boundary's approval; one „Cofnij” (the toast, the window's stack – Ctrl+Z) takes back all that click wrote. The header's button, the card's and the
 * palette's „Zatwierdź plan” (Ctrl K) call this one function with the answer of `morningKeep`.
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { editStands, inverseEdit } from '@shared/data/merge'
import { atOf } from '@shared/engine/grid'
import type { MorningKeep } from '@shared/engine/morningKeep'
import { plural } from '@shared/format'
import { dayFilesNow, isSaved, logEvents, trySaveWith } from '../../store/data'
import type { DayModel } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { dayFileEdit, PLAN_CHANGED_TEXT } from './dayActions'

/** The event that approves the boundary at its proposal – the plan with it (one for the header's button and the card's, D8); null – nothing to approve. */
export function approveEvents(model: DayModel): Parameters<typeof logEvents>[0] | null {
  const s = model.state
  if (s.boundary.approved != null || s.boundary.proposal == null) return null
  return [{ k: 'boundary.approve', day: model.date, boundary: atOf(s.grid, s.boundary.proposal), auto: false, plan: model.ctx.plan.map((b) => b.id) }]
}

/** „Zatwierdź” stands (D1076): the boundary to approve, or – a day without one (no work) – cards to answer „bez zmian”; never once the plan is approved. */
export const approveShown = (model: DayModel, keep: Pick<MorningKeep, 'parts'> | null): boolean => model.state.boundary.approved == null && (approveEvents(model) != null || (keep?.parts.length ?? 0) > 0)

/** The toast after a click that answered cards (a bare approval says nothing – the card's „Cofnij zatwierdzenie” takes it back, as before). */
export function approvedText(cards: number, approved: boolean): string {
  const words = `${cards} ${plural(cards, 'karta', 'karty', 'kart')} bez zmian`
  return approved ? `Plan zatwierdzony · ${words}` : words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * The click: the answers first – today's file and the days ahead (the holidays) as one save in the window's turn, each over its file as it is then;
 * refused or not sent – nothing more (no approval without its answers, the save said why). Then the approval (`approveEvents`). Answers written –
 * the toast with „Cofnij”: the approval taken back (`undoApproval`, as „Cofnij zatwierdzenie”), then every file while it stands as the click left it
 * (changed since – it stays, and the toast says so). True – what the click had to write is written.
 */
export async function approveMorning(model: DayModel, keep: MorningKeep): Promise<boolean> {
  const date = model.date
  const approve = approveEvents(model)
  const files: Array<{ date: string; entry: EditEntry; made: RawRecord }> = []
  // The cards it answered – one answered meanwhile keeps its answer (`morningKeep`'s `files`): not written, not counted, not in „Cofnij”.
  let cards = 0
  if (keep.files.length) {
    const out = await trySaveWith(async () => {
      const now = await dayFilesNow(
        keep.files.map((f) => f.date),
        (d) => (d === date ? model.data.dayFile : null)
      )
      files.length = 0
      cards = 0
      for (const f of keep.files) {
        const before = now[f.date] ?? null
        const made = f.edit(before)
        if (!made.cards) continue
        const entry = dayFileEdit(f.date, before, () => made.raw)
        if (!entry) continue
        files.push({ date: f.date, entry, made: made.raw })
        cards += made.cards
      }
      return files.map((f) => f.entry)
    })
    if (!isSaved(out)) return false
  }
  const approved = approve ? await logEvents(approve) : false
  if (cards && files.length) undoToast(approvedText(cards, approved), () => undoApproveMorning(date, approved, files))
  return approve ? approved : true
}

async function undoApproveMorning(date: string, approved: boolean, files: ReadonlyArray<{ date: string; entry: EditEntry; made: RawRecord }>): Promise<void> {
  if (approved)
    try {
      const r = await window.rd.timer({ a: 'undoApproval', day: date })
      if (!r.ok) toast(`Nie cofnięto zatwierdzenia: ${r.why ?? 'granica nie jest zatwierdzona'}`, 'info')
    } catch (e) {
      toast(`Nie cofnięto zatwierdzenia: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    }
  let stood = true
  const out = await trySaveWith(async () => {
    const now = await dayFilesNow(
      files.map((f) => f.date),
      () => null
    )
    return files.map((f) => {
      const n = now[f.date] ?? null
      if (!editStands(f.entry, n, f.made)) return ((stood = false), null)
      return inverseEdit(f.entry, n, f.made)
    })
  })
  if (isSaved(out) && !stood) toast(PLAN_CHANGED_TEXT, 'info', 6000)
}
