/**
 * „Przyjmij zaznaczone (N)” and „Nie teraz” of „Co poprawić” (D1129): the ticked fixes go into their templates in one save with one „Cofnij” – by the very changes
 * of „Na stałe w szablonie” (`templateWithFixes`: D640, D649, D1119), from tomorrow; with a block taken out go the blocks after it on the later days
 * (`calledOff`) and its attachments, and today's file says the list is answered. All of it or none: a template changed since the list was counted refuses the
 * whole with its reason, and so does „Cofnij” over a change made after the click. A change of another computer the window has not seen yet meets the save itself: a
 * question holds what comes after it (`after`), and a template written before it has its own toast and „Cofnij”. A list answered on another device meanwhile writes
 * nothing.
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { dayRaw } from '@shared/data/dayEdits'
import { DAY_UNREADABLE, filesBack, type FileStep } from '@shared/data/filesBack'
import { paths } from '@shared/data/paths'
import { fixesFrom } from '@shared/engine/morningInput'
import { sideBAnswered, sideBSeenRaw } from '@shared/engine/morningList'
import { fromWords, stayedWords } from '@shared/engine/templatePermanent'
import { templateWithFixes, type WeekFix } from '@shared/engine/weekFixes'
import { plural } from '@shared/format'
import { ATTACHMENTS_UNREAD_TEXT, restoreEdits, type AttachmentUndo } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import type { Template } from '@shared/model/plan'
import { dayStart } from '@shared/time/day'
import { UNDO_KEPT } from '../../lib/undoStack'
import { dayFilesNow, editOf, isSaved, outcomeFate, recordsNow, trySaveWith, useData } from '../../store/data'
import { toast, undoToast } from '../../store/ui'
import { calledOff, laterFiles, type DayWithout } from '../plan/permanent'
import { templateNow } from '../plan/templateCost'
import { withAttachments } from '../templates/templateActions'

/** The list answered on another device while this one still showed it: nothing is written. */
export const FIXES_ANSWERED_TEXT = 'Na tę listę odpowiedziano już na innym urządzeniu – nic nie zapisano.'
/** „Cofnij” over a template (or a day) changed after the click: all of it stays. */
export const FIXES_CHANGED_TEXT = 'Nie cofnięto: szablon albo plan zmienił się od przyjęcia poprawek – zostają w całości.'
export const FIXES_CLOSED_TEXT = 'Poprawki z tygodnia zamknięte bez zmian w szablonie'

/** What „Cofnij” takes back: the files as the click left them (the templates first – `owners` of them), the attachments that went with the blocks taken out. */
interface Made {
  files: FileStep[]
  owners: number
  attachments: AttachmentUndo[]
}

/** One entry of the click: its file as it leaves it (an attachment – none here, `undo` of its template has it), and what of the toast stands with it. */
interface Step {
  entry: EditEntry
  made: RawRecord | null
  template?: { name: string; n: number; undo: AttachmentUndo | null }
  stayed?: readonly string[]
}

/** „Przyjęto 2 poprawki w szablonie „Roboczy” od 20.10” – the first words of its toast and of the stack's messages. */
export function fixesSavedText(n: number, templates: readonly string[], from: string, today: string): string {
  const where = templates.length === 1 ? `w szablonie „${templates[0]}”` : `w szablonach ${templates.map((t) => `„${t}”`).join(', ')}`
  return `Przyjęto ${n} ${plural(n, 'poprawkę', 'poprawki', 'poprawek')} ${where} ${fromWords(from, today)}`
}

/**
 * The click: `picked` – the fixes ticked (none – „Nie teraz”); `seen` – today's file as the card has it, used when it cannot be read now. True – written.
 */
export async function answerFixes(date: string, picked: readonly WeekFix[], seen: RawRecord | null): Promise<boolean> {
  const from = fixesFrom(date)
  const rel = paths.day(date)
  let answered = false
  let unread = false
  let steps: Step[] = []
  const out = await trySaveWith(async () => {
    answered = unread = false
    steps = []
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    if (sideBAnswered(before)) {
      answered = true
      return []
    }
    const gone = picked.filter((f) => f.kind === 'remove').map((f) => ({ templateId: f.template, blockId: f.block }))
    if (gone.length && useData.getState().view?.attachmentsUnread) {
      unread = true
      return []
    }
    // The day's own instant (04:00) into the attachments, not the click's: the same answer on two devices writes the same.
    const at = dayStart(date)
    // The templates first, each after the ones before it; what goes with a block taken out – once its template stands; the answer – once they all do.
    const attachments: Step[] = []
    const taken: number[] = []
    // The later days with their files, each as the blocks taken out so far leave it.
    const files = gone.length ? await laterFiles(from, date) : new Map<string, RawRecord>()
    const days = new Map<string, DayWithout>()
    const without = (t: Template, blockId: string) => {
      const { change, days: changed } = calledOff(t, blockId, from, files)
      if (typeof change !== 'string' && change.template !== t)
        for (const d of changed) {
          const was = days.get(d.date)
          days.set(d.date, was ? { ...d, before: was.before, stayed: [...was.stayed, ...d.stayed] } : d)
          files.set(d.date, d.after!)
        }
      return change
    }
    for (const id of new Set(picked.map((f) => f.template))) {
      const { raw, tpl } = templateNow(id)
      const r = templateWithFixes(tpl, picked.filter((f) => f.template === id), from, without)
      if (typeof r === 'string') throw new Error(r)
      const made = templateJson(r.template, raw)
      const edit = r.template === tpl ? null : editOf(paths.record('template', id), raw, made)
      if (!edit) continue
      const { entries, undo } = await withAttachments(edit, id, tpl, r.template, at)
      const i = steps.length
      if (gone.some((g) => g.templateId === id)) taken.push(i)
      steps.push({ entry: i ? { ...edit, after: steps.map((_, k) => k) } : edit, made, template: { name: tpl.name, n: r.done.length, undo }, stayed: r.stayed })
      attachments.push(...entries.slice(1).map((e) => ({ entry: { ...e, after: [i] }, made: null })))
    }
    const owners = steps.map((_, k) => k)
    const later: Step[] = []
    for (const d of days.values()) {
      const entry = d.after ? editOf(paths.day(d.date), d.before, d.after) : null
      if (entry) later.push({ entry: taken.length ? { ...entry, after: taken } : entry, made: d.after!, stayed: d.stayed })
    }
    const seenRaw = sideBSeenRaw(dayRaw(before, date))
    const own = editOf(rel, before, seenRaw)!
    steps.push(...later, { entry: owners.length ? { ...own, after: owners } : own, made: seenRaw }, ...attachments)
    return steps.map((s) => s.entry)
  })
  if (answered) toast(FIXES_ANSWERED_TEXT, 'info', 6000)
  if (unread) toast(ATTACHMENTS_UNREAD_TEXT, 'error', 8000)
  if (answered || unread || !out) return false
  // All of it – or, a question about the second template met on the way (said by the save), the first one with what went with it: never written without a word.
  const stands: boolean[] = []
  for (const [i, s] of steps.entries()) stands.push(outcomeFate(out[i]) === 'saved' && (s.entry.after ?? []).every((k) => stands[k]))
  const laid = steps.filter((_, i) => stands[i])
  const templates = laid.flatMap((s) => s.template ?? [])
  const whole = isSaved(out)
  if (!whole && !templates.length) return false
  const n = templates.reduce((sum, t) => sum + t.n, 0)
  const stayed = new Set(laid.flatMap((s) => s.stayed ?? []))
  const text = n ? `${fixesSavedText(n, templates.map((t) => t.name), from, date)}${stayedWords(stayed.size)}` : picked.length ? 'Szablon ma już te poprawki' : FIXES_CLOSED_TEXT
  const files = laid.flatMap((s) => (s.made ? [{ rel: s.entry.rel, entry: s.entry, made: s.made }] : []))
  undoToast(text, () => undoFixes({ files, owners: templates.length, attachments: templates.flatMap((t) => t.undo ?? []) }), { redo: true })
  return whole
}

/** „Cofnij”: the templates, the later days and today's answer as before the click, with the attachments – all of it, or none (said); not readable now – another try. */
async function undoFixes(made: Made): Promise<unknown> {
  let fate: 'stood' | 'changed' | 'unreadable' = 'stood'
  const saved = trySaveWith(async () => {
    const back = filesBack(made.files, await recordsNow(made.files.map((f) => f.rel)).catch(() => null))
    fate = typeof back === 'string' ? back : 'stood'
    if (typeof back === 'string') return []
    const restored = made.attachments.flatMap((u) => restoreEdits(useData.getState().view?.attachments ?? [], u))
    // The templates first here too, each after the ones before it; the rest – once they all stand.
    const before = (i: number) => Array.from({ length: Math.min(i, Math.max(made.owners, 1)) }, (_, k) => k)
    return [...back, ...restored].map(({ after: _own, ...e }, i) => (i ? { ...e, after: before(i) } : e))
  })
  const out = await saved
  if ((fate as string) === 'changed') return void toast(FIXES_CHANGED_TEXT, 'info', 6000)
  if ((fate as string) === 'unreadable') return (toast(DAY_UNREADABLE, 'error', 6000), UNDO_KEPT)
  return isSaved(out) ? undefined : UNDO_KEPT
}
