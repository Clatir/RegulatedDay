/**
 * What „Tydzień” writes (D366, D371): the blocks added to the days of the week from the small window of a new block.
 */
import type { EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { putBlock } from '@shared/data/dayEdits'
import { editStands } from '@shared/data/merge'
import { isPastAdd } from '@shared/engine/pastFix'
import { plDateWithWeekday } from '@shared/format'
import { ownLogicalMinuteOf } from '@shared/time/day'
import { addPast } from '../../store/past'
import { fixedOverlapText } from '@shared/engine/rigid'
import type { PlanBlock } from '@shared/model/plan'
import { registerUndo, UNDO_KEPT } from '../../lib/undoStack'
import { isSaved, readDayFiles, trySaveWith, withOwner } from '../../store/data'
import { takeBackDays, undoUnreadableText } from '../../store/dayUndo'
import { countedDay } from '../../store/day'
import { toast, undoToast, type AlsoAction } from '../../store/ui'
import { hiddenBlocksAmong } from '../calendars/calendarFilter'
import { dropWeekPushDays, showWeekPush, useWeekPush, weekPushGoing, type WeekPush, type WeekPushedDay } from '../../store/weekPush'
import { dayFileEdit, newBlocksToast, withPushed, type PushedStart } from '../today/dayActions'
import { addChange, moveOverlap, pushedStarts } from '../today/dayPush'
import { weekPushLineText } from './weekText'

/** The toast for days whose files cannot be read now: named, with what was done about the rest. */
export function unreadableText(dates: readonly string[]): string {
  return dates.length === 1
    ? `Nie dodano bloku w dniu ${plDateWithWeekday(dates[0]!)} – plik tego dnia jest teraz nieczytelny. Spróbuj za chwilę.`
    : `Nie dodano bloków w dniach: ${dates.map(plDateWithWeekday).join(', ')} – ich pliki są teraz nieczytelne. Spróbuj za chwilę.`
}

/** The toast for days whose edit was sent but whose outcome is not known (the answer did not come back). */
export function unknownText(dates: readonly string[]): string {
  return `Nie wiadomo, czy blok trafił do ${dates.length === 1 ? 'dnia' : 'dni'}: ${dates.map(plDateWithWeekday).join(', ')}. Sprawdź tydzień – nic nie zostanie dodane ponownie.`
}

/**
 * What became of each day asked for (D371): `saved` – written or waiting for the folder; `pending` – the edit was sent and
 * is in the plan, waiting for your answer to a question (a change from another computer met it), or its outcome is not known
 * (the answer did not come back: `unknown`) – never to be added again, it would make a second block; `failed` – nothing was
 * written (a file that could not be read, a file that is broken, the edit refused before it was sent): the window keeps
 * them, to add again. The dates in the order asked.
 */
export interface WeekAdds {
  saved: string[]
  pending: string[]
  failed: string[]
  unknown: boolean
}

/**
 * The outcomes of the edits sent (`out`, in the order of `sent`; null – the call failed) put by day. `made` – the edits
 * were made and handed over (a failure before that wrote nothing: every day stays to add again).
 */
export function weekAdds(dates: readonly string[], sent: readonly string[], out: readonly EditOutcome[] | null, made: boolean): WeekAdds {
  const saved = new Set<string>()
  const pending = new Set<string>()
  let unknown = false
  if (out == null) {
    // The call failed: before the edits left, nothing was written; after, it may have been.
    if (made) {
      sent.forEach((d) => pending.add(d))
      unknown = sent.length > 0
    }
  } else {
    sent.forEach((d, i) => {
      const status = out[i]?.status
      if (status === 'applied' || status === 'waiting') saved.add(d)
      else if (status === 'conflict' || status === 'removedElsewhere' || status === 'changedElsewhere') pending.add(d)
    })
  }
  return { saved: dates.filter((d) => saved.has(d)), pending: dates.filter((d) => pending.has(d)), failed: dates.filter((d) => !saved.has(d) && !pending.has(d)), unknown }
}

/** The outcome of `addWeekBlocks`: what became of each day, and the line to keep (null: nothing was pushed apart). */
export interface WeekAdded extends WeekAdds {
  push: WeekPush | null
}

/**
 * The starts of the blocks a block put in `date` pushes apart (D367, as „Dodaj” in „Dziś” counts them): the day as the
 * engine has it now – its logs from `dayData`, its plan from `base`, the very file the edit is made on (two reads of one day
 * may differ; the counted starts always belong to the file they are written over). The energy is not counted (`pushApart`
 * does not use it). A day that cannot be counted now (its logs not read whole, the bridge fails) pushes nothing – the block is
 * added as before the pushing, never refused (D72). `fixedAt` – the start of a fixed block the new one lies on (D701: it stays beside it, said
 * after the save; null – none).
 */
async function pushedFor(date: string, base: RawRecord | null, block: PlanBlock, today: string): Promise<{ starts: PushedStart[]; fixedAt: number | null }> {
  const model = await countedDay(date, base)
  if (!model) return { starts: [], fixedAt: null }
  const c = addChange(model, block, true)
  // D582: the buffer of decompression it is laid on – taken in the same edit, a block of work told so after the save.
  // D583 (T2485): with the blocks the buffers of the day after it push – as in „Dziś”.
  const starts = pushedStarts(model.ctx.plan, c)
  return { starts, fixedAt: moveOverlap(model, c, date === today ? 'forecast' : 'plan').fixedAt }
}


/**
 * Each block put into the plan of its day – the day's own file as it is when this turn comes (made when the day has none
 * yet, as „Dodaj” in „Dziś” does for another day), all the days in one go: one read of the files, one write, in the queue
 * of the window's edits. A day whose file cannot be read now, or whose file the edit cannot be made on, is not written over
 * (its edit would go on a file never seen) – the toast names it; the others are saved.
 *
 * D400: a day from `today` on pushes the flexible blocks after the new one apart (`pushApart`, as in „Dziś”; a day gone is
 * history – only the block), each day in its own edit, all in the one write. What was written comes back as `push` (null:
 * nothing pushed) for the line „Przesunięto N bloków w K dniach · Cofnij”; today's pushing is told to the bar for the marker
 * of variants only (no line of its own – the one „Cofnij” is the window's).
 *
 * D1114: a block wholly before now goes its own way – in the plan and done at once (`addPast`), pushing nothing; the others as ever.
 */
export async function addWeekBlocks(entries: ReadonlyArray<{ date: string; block: PlanBlock }>, today: string): Promise<WeekAdded> {
  const past = await pastOf(entries, today)
  if (!past.length) return addPlanned(entries, today)
  const made = new Set<string>()
  for (const e of past) if (await addPast(e.date, { k: 'add', block: e.block })) made.add(e.date)
  const rest = entries.filter((e) => !past.includes(e))
  const r: WeekAdded = rest.length ? await addPlanned(rest, today) : { saved: [], pending: [], failed: [], unknown: false, push: null }
  // The others have the week's line then, which knows nothing of these: theirs is said apart.
  if (r.push) newBlocksToast(past.filter((e) => made.has(e.date)).map((e) => ({ date: e.date, id: e.block.id })))
  const ours = new Set(past.map((e) => e.date))
  const of = (list: readonly string[], ok: boolean) => entries.map((e) => e.date).filter((d) => (ours.has(d) ? made.has(d) === ok : list.includes(d)))
  return { ...r, saved: of(r.saved, true), failed: of(r.failed, false) }
}

/** Those of the entries that lie wholly before now, judged on their days as they are; a day that cannot be counted now – none of it (added as a plan). */
async function pastOf(entries: ReadonlyArray<{ date: string; block: PlanBlock }>, today: string): Promise<Array<{ date: string; block: PlanBlock }>> {
  const now = ownLogicalMinuteOf(today, Date.now())
  const over = entries.filter((e) => today && (e.date < today || (e.date === today && e.block.startMin != null && e.block.startMin + e.block.durationMin <= now)))
  if (!over.length) return []
  const files = await readDayFiles(over.map((e) => e.date)).catch(() => ({}) as Record<string, RawRecord | null>)
  const judged = await Promise.all(
    over.map(async (e) => {
      const model = e.date in files ? await countedDay(e.date, files[e.date] ?? null) : null
      return model && isPastAdd(model.ctx, model.state, e.block) ? e : null
    })
  )
  return judged.flatMap((e) => (e ? [e] : []))
}

/** `addWeekBlocks` of blocks still to come (or of a day that could not be counted). */
async function addPlanned(entries: ReadonlyArray<{ date: string; block: PlanBlock }>, today: string): Promise<WeekAdded> {
  const dates = entries.map((e) => e.date)
  const unreadable: string[] = []
  // The dates of the edits sent, in their order: what the main process answers goes by it.
  const sent: string[] = []
  const written = new Map<string, WeekPushedDay>()
  const onFixed = new Map<string, number>()
  let made = false
  const out = await trySaveWith(async () => {
    const files = await window.rd.dayFiles(dates)
    // The days to come counted at once (their reads go side by side – this turn holds the window's other edits back). Without
    // a known today nothing is told gone or to come: the blocks are added alone.
    const counted = await Promise.all(entries.map((e) => (today && e.date >= today && e.date in files ? pushedFor(e.date, files[e.date] ?? null, e.block, today) : { starts: [], fixedAt: null })))
    const edits: EditEntry[] = []
    for (const [i, e] of entries.entries()) {
      if (!(e.date in files)) {
        unreadable.push(e.date)
        continue
      }
      try {
        const { starts, fixedAt } = counted[i]!
        if (fixedAt != null) onFixed.set(e.date, Math.min(onFixed.get(e.date) ?? fixedAt, fixedAt))
        let after: RawRecord | null = null
        const edit = dayFileEdit(e.date, files[e.date] ?? null, (raw) => (after = withPushed(raw, e.date, (r) => putBlock(r, e.block), starts)))
        if (edit) {
          edits.push(edit)
          sent.push(e.date)
          written.set(e.date, { date: e.date, entry: edit, made: edit.create ? after : null, moved: starts.length, hidden: hiddenBlocksAmong(starts.map((s) => s.block)) })
        }
      } catch {
        // A file the edit cannot be made on (a broken one): this day is left as an unreadable one, the others go on.
        unreadable.push(e.date)
      }
    }
    made = true
    return edits
  })
  if (unreadable.length) toast(unreadableText(unreadable), 'error', 6000)
  const r = weekAdds(dates, sent, out, made)
  if (r.unknown) toast(unknownText(r.pending), 'error', 8000)
  // D701: a block put onto a fixed one stays beside it – said once for the days saved, as „Dodaj” of „Dziś” says it (more than one day saved –
  // each with its date and the earliest fixed start there).
  const onDays = r.saved.filter((d) => onFixed.has(d))
  if (onDays.length) toast(r.saved.length === 1 ? fixedOverlapText(onFixed.get(onDays[0]!)!) : onDays.map((d) => `${plDateWithWeekday(d)}: ${fixedOverlapText(onFixed.get(d)!)}`).join(' · '), 'info')
  const days = r.saved.flatMap((d) => written.get(d) ?? [])
  const mine = days.find((d) => d.date === today && d.moved > 0)
  if (!days.some((d) => d.moved > 0)) return { ...r, push: null }
  if (mine) {
    try {
      await window.rd.planPushed(mine.date, mine.moved, mine.entry, mine.made, false)
    } catch {
      // The plan is saved; only the bar's marker is missing (the main process is closing).
    }
  }
  return { ...r, push: { days } }
}

/** Whether a day still stands as „Dodaj” left it (`now`: its file as it is; null – none): `editStands`. */
export const weekPushStands = (d: WeekPushedDay, now: RawRecord | null): boolean => editStands(d.entry, now, d.made)

/**
 * Whether the line still has something to take back (`files`: the days as they are now, null – not read yet): a day that
 * stands, or one whose file cannot be read now (it is left out of `files`; „Cofnij” judges it when it is clicked).
 */
export function weekPushStanding(push: WeekPush, files: Readonly<Record<string, RawRecord | null>> | null): boolean {
  const stands = (d: WeekPushedDay) => !(d.date in files!) || weekPushStands(d, files![d.date] ?? null)
  // D417: a move goes back only with both its days as it left them (`undoWeekPush`) – one changed, nothing to take back.
  return files == null || (push.move ? push.days.every(stands) : push.days.some(stands))
}

export { undoUnreadableText }

/** What „Cofnij” did: the days by their dates. */
export interface WeekUndone {
  /** Every edit of the write went through (nothing is claimed when one did not). */
  saved: boolean
  /** Taken back (their edits applied or waiting for the folder) – also when others of the write did not go through. */
  undone: string[]
  /** Changed since „Dodaj” – left as they are. */
  changed: string[]
  /** Their files cannot be read now – left, to take back later. */
  unreadable: string[]
}

/**
 * „Cofnij” of the line (D400): in one write, each day that still stands as „Dodaj” left it goes back to how it was (the
 * block put in is taken off, the pushed ones return – `inverseEdit`); a day changed since stays as it is, a day whose file
 * cannot be read now is not touched – each says so in its toast, only when the whole write went through (else the write's own
 * toast is all there is). A write of which only some edits went through (a question about a day) – those days are `undone`.
 */
export async function undoWeekPush(push: WeekPush): Promise<WeekUndone> {
  const r: WeekUndone = { saved: false, undone: [], changed: [], unreadable: [] }
  // The dates of the edits sent, in their order: what the main process answers goes by it.
  const sent: string[] = []
  const out = await trySaveWith(async () => {
    const files = await readDayFiles(push.days.map((d) => d.date))
    const back: EditEntry[] = []
    // D417: a block moved between two days goes back to both or to none – one day alone would leave it on neither day
    // or on both. A day not readable now: nothing is done, the line stays; one changed since: both stay as they are.
    if (push.move) {
      r.unreadable = push.days.filter((d) => !(d.date in files)).map((d) => d.date)
      if (r.unreadable.length) return []
      if (!push.days.every((d) => weekPushStands(d, files[d.date] ?? null))) {
        r.changed = push.days.map((d) => d.date)
        return []
      }
    }
    const t = takeBackDays(push.days, files)
    r.unreadable.push(...t.unreadable)
    r.changed.push(...t.changed)
    for (const x of t.back) {
      back.push(x.edit)
      sent.push(x.date)
    }
    // A move back (T953): the source's half that brings the block back is the owner, the target's that takes it off goes
    // with it – a question about the source keeps the block on the target, „theirs” leaves it there; never on neither day.
    if (push.move) {
      const i = sent.indexOf(push.move.from)
      if (i > 0) {
        back.unshift(...back.splice(i, 1))
        sent.unshift(...sent.splice(i, 1))
      }
      return i >= 0 ? withOwner(back[0]!, back.slice(1)) : back
    }
    return back
  })
  out?.forEach((o, i) => {
    if (o.status === 'applied' || o.status === 'waiting') r.undone.push(sent[i]!)
  })
  r.saved = isSaved(out)
  // A move goes back whole: a half waiting for your answer about the other is not undone yet (the line stays).
  if (push.move && !r.saved) r.undone = []
  if (!r.saved) return r
  if (r.changed.length) toast('Część planu zmieniła się od przesunięcia – zostaje tak, jak jest teraz.', 'info', 6000)
  if (r.unreadable.length) toast(undoUnreadableText(r.unreadable), 'error', 6000)
  return r
}

/**
 * A move of „Przenieś na…” said (D424, T964): the words of the line of „Tydzień” („Przeniesiono: <nazwa> na <dzień> · <nazwa>
 * został – …”) in a toast with its „Cofnij” – both days back, or none (`undoWeekPush`). Days still to take back (not readable now) – `UNDO_KEPT`:
 * the change stays on the stack for another try, over the days its tries left (as the line, `showWeekLine`; N23). `also` – „Resztę też o ±N min” (D1117).
 */
export function tellMoved(push: WeekPush, text = weekPushLineText(push), also?: AlsoAction): void {
  let left = push
  undoToast(
    text,
    async () => {
      const r = await undoWeekPush(left)
      left = daysLeft(left, r)
      return left.days.length ? UNDO_KEPT : undefined
    },
    { redo: true, ...(also ? { also } : {}) }
  )
}

/**
 * „Cofnij” of the line kept in the window: the days taken back leave it (also when other days of the write did not go
 * through – a second click never speaks of them), the ones changed since too, when the write went through; what did not
 * go through, and a day that could not be read, stays – for another try.
 */
export async function undoWeekLine(): Promise<void> {
  const line = useWeekPush.getState().line
  if (!line) return
  const r = await undoWeekPush(line.push)
  dropWeekPushDays(line.seq, r.saved ? [...r.undone, ...r.changed] : r.undone)
}

/** The days of `push` still to take back after „Cofnij” answered `r`: those taken back and – when the write went through – changed since leave. */
const daysLeft = (push: WeekPush, r: WeekUndone): WeekPush => {
  const gone = r.saved ? [...r.undone, ...r.changed] : r.undone
  return { ...push, days: push.days.filter((d) => !gone.includes(d.date)) }
}

/**
 * The line „Przesunięto N bloków w K dniach · Cofnij” (D400) shown and its change on the window's stack (N23): its undo is the line's – while
 * the line stands, over its days as they are left; after it, over the days the stack's own tries left. Days still to take back (not readable
 * now, a question) – `UNDO_KEPT`, the change stays. It writes only edits of the queue: Ctrl+Y can do it again.
 */
export function showWeekLine(push: WeekPush, now = Date.now()): void {
  let which = 0
  let left = push
  const undoId = registerUndo({
    text: weekPushLineText(push),
    at: now,
    redo: true,
    undo: async () => {
      // D1117: its other button is writing – the change goes into the one it makes.
      if (weekPushGoing(which)) return UNDO_KEPT
      const line = useWeekPush.getState().line
      const from = line?.seq === which ? line.push : left
      const r = await undoWeekPush(from)
      dropWeekPushDays(which, r.saved ? [...r.undone, ...r.changed] : r.undone)
      left = daysLeft(from, r)
      return left.days.length ? UNDO_KEPT : undefined
    }
  })
  which = showWeekPush(push, now, undoId)
}
