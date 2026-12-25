/**
 * Przeciąganie grupy (D531) in the window – the write of a drag of a selected block of a selection of two and more: „Dziś” and the columns of
 * „Tydzień” and „3 dni” (`dragDayGroup`), the axis of „Szablony” (`dragTemplateGroup`). Every day the drag touches is read and counted in the
 * turn of the write (A6-01) and judged and laid by `engine/groupDrag.ts` there: ONE edit of all the days (the halves that bring blocks to other
 * days first – T952), the pushed starts in it (D367; today the bar's marker of variants only, T1541); with Ctrl – the group's copy (D513 for each:
 * the sprawy of a block copied as new ones going with the day, its attachments' files copied in the background). What it did says the line of the
 * view („Przeniesiono 3 bloki · 1 został – już trwa · najniższa energia 52 → 44 · Cofnij”, `GroupLine`). Its „Cofnij”: within a day the one of
 * „Przesuń o” of the menu (only the fields the drag set, a block changed since stays – T1763); to other days every day that still stands as the
 * drag left it – the days of a block moved between them together or not at all (D417); it says how many blocks changed since stay (`keptText`,
 * D313). Two blocks of the columns swapped (D720, `dragDaySwap`) go the same way – each to its own place. Without a DOM (tests in `tests/web`).
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { blockCopy } from '@shared/engine/copy'
import { copyKeyOf, draggedDays, judgeDrag, stayWordOf, type DragDelta, type DragJudged, type DragKey, type DragMove, type DragPreview, type DragStay, type DragStayWhy, type GroupDragged } from '@shared/engine/groupDrag'
import { mayMoveBetween } from '@shared/engine/calendarViews'
import { swappedDays } from '@shared/engine/swap'
import { fieldsUndoOf, groupEnergy, judgeGroup, undoFields, type EnergyChange, type FieldsUndo, type GroupDay } from '@shared/engine/groupEdit'
import { groupLineText, keptText, VERB } from '@shared/groupText'
import { attachmentFrom, attachmentRel, attachmentsOfBlock, type BlockPlace } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import { newId } from '@shared/model/ids'
import { patchedPlace, templateFrom, withTemplateVersion, type PlanBlock } from '@shared/model/plan'
import { seriesOfBlock } from '@shared/model/series'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { copyAttachments, removeAttachments } from '../../store/attachments'
import { change, DAY_UNREADABLE, type CaseUndoFile } from '../../store/cases'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { editOf, outcomeFate, rawRecord, readDayFiles, trySaveWith, useData, type SendState } from '../../store/data'
import { countedDay, dayTypeNow, type DayModel } from '../../store/day'
import { takeBackDays, type DayEdit } from '../../store/dayUndo'
import { showGroupLine, UNDO_FAILED_TEXT, UndoNotDone, undoneWith, type GroupAnswer, type GroupUndo, type GroupView } from '../../store/groupLine'
import { toast, undoToast, type AlsoAction } from '../../store/ui'
import { dayPlace } from '../attachments/attachView'
import { changeTemplateGroup, type TemplateGroupTarget } from '../templates/templateGroup'
import { sampleDay, templateDayOf, versionFrom } from '../templates/templateDay'
import { templateGroupCopy, templateShift, type TemplateDay } from '../templates/templatePush'
import { axisSources } from '../templates/sessionChoices'
import { onUnsettled } from '../today/dayPush'
import { daySpread, energyOptions, joinedOverlap, spreadDays, type DayIds, type DaySpread } from '../today/groupActions'
import { overlapWords, SPREAD_LABEL } from '@shared/engine/rigid'
import { MOVE_BEGUN_TEXT, moveUncountedText, moveUnreadableText, movingOf, statusOf, type WeekMoveStatus } from '../week/weekMove'
import { MOVE_GONE_TEXT } from '../../store/weekPush'
import { dayAsked, MOVE_ASKED_TEXT, moveAskedText, moveFate, moveFateSaid, unrunAfter } from '../today/dayActions'
import { runOffText } from '@shared/engine/moveAhead'
import { undoUnreadableText } from '../week/weekActions'
import { unwrittenDaysText } from './groupRun'
import { restAlso } from './restDrag'
import { restBeside } from '@shared/engine/dragRest'
import { stands } from './blockCopy'

/** What a group's drag came to: written or not, how many blocks went (were copied), which stayed and why, the pushed, the energy, „Cofnij”. */
export interface GroupDragDone {
  status: WeekMoveStatus
  moved: number
  stayed: DragStay[]
  pushed: number
  energy?: EnergyChange
  /** The words of the line (said by the line when something went, else by a message). */
  text: string
  undo: (() => Promise<GroupAnswer>) | null
  /** D708: what „Rozsuń” writes on a click (the days the move wrote with blocks under the moved ones). */
  spread?: DaySpread[]
  /** D708: what the moved blocks lie on (the words of the line after its text); absent – nothing. */
  lies?: string
  /** D720, D706 (T3454): the begun block gone by a swap moved (its run leaves the day after the write); absent – none. */
  begun?: DragKey
  /** D1117: „Resztę też o ±N min” after a group moved within its days – the rest of each of them; absent – nothing more to move. */
  also?: AlsoAction
}

/** A drag of a group of blocks of days: the view whose line says it, the selected blocks, the difference, Ctrl held; the days the view shows. */
export interface DayGroupDrag {
  view: Extract<GroupView, 'today' | 'week'>
  keys: readonly DragKey[]
  delta: DragDelta
  copy: boolean
  /** The days the view shows (a block that would go to another one stays); left out – any. */
  inView?: (date: string) => boolean
  /** The window's clock (tests); left out – now. „Today” is counted from it at the write. */
  at?: number
  /**
   * D720: not a shift by `delta` – two blocks swapping places (`places`: each from its day to the day it goes to, at its new start – the rule of the
   * places the view counted, `swapPlaces`); `text` – the words („Zamieniono: A ↔ B”). `keys` – the two blocks.
   */
  swap?: { places: readonly DragMove[]; text: string }
}

/** The blocks of a series among the moved ones (D529: changed as „Tylko to” – the line's note). */
function seriesIn(days: ReadonlyMap<string, GroupDay>, keys: readonly DragKey[]): boolean {
  const list = useData.getState().series
  return keys.some((k) => {
    const b = days.get(k.date)?.ctx.plan.find((x) => x.id === k.id)
    return b != null && seriesOfBlock(list, b, k.date) != null
  })
}

/** The words of the line (D531): „Przeniesiono 3 bloki · 1 został – już trwa · najniższa energia 52 → 44”; with Ctrl – „Skopiowano …”. */
export function dragLineText(o: { copy: boolean; moved: number; stayed: readonly DragStayWhy[]; energy?: EnergyChange | null; series?: boolean }): string {
  return groupLineText({ verb: o.copy ? VERB.copied : VERB.moved, n: o.moved, stayed: o.stayed, energy: o.energy ? { from: o.energy.before, to: o.energy.after } : null, series: o.series === true })
}

/** The days a drag reads: those of the selection and those it would take blocks to (only those the view shows and not gone by). */
function datesOf(keys: readonly DragKey[], delta: DragDelta, today: string, inView?: (date: string) => boolean): string[] {
  const out = new Set<string>()
  for (const k of keys) {
    out.add(k.date)
    const to = addDays(k.date, delta.days)
    if (to >= today && (!inView || inView(to))) out.add(to)
  }
  return [...out].sort()
}

/** Every day read and counted in the turn of the write; a day that cannot be read (or a source that cannot be counted) – why not (the toast says it). */
export async function countedAll(dates: readonly string[], sources: ReadonlySet<string>, at: number): Promise<{ files: Record<string, RawRecord | null>; days: Map<string, DayModel> }> {
  const files = await readDayFiles(dates)
  for (const d of dates) if (!(d in files)) throw new Error(moveUnreadableText(d))
  // With the module (D642): the drag starts where today's tiles stand.
  const counted = await Promise.all(dates.map((d) => countedDay(d, files[d] ?? null, at, true)))
  const days = new Map<string, DayModel>()
  dates.forEach((d, i) => {
    const c = counted[i]
    if (c) days.set(d, c)
    else if (sources.has(d)) throw new Error(moveUncountedText(d))
  })
  return { files, days }
}

/** The pushing of today told to the bar for the marker of variants only (T1541: the line with its „Cofnij” is the window's). */
async function tellBar(today: string, day: { date: string; pushed: readonly unknown[] } | undefined, entry: EditEntry | null, made: RawRecord | null): Promise<void> {
  if (!day || day.date !== today || !day.pushed.length || !entry) return
  try {
    await window.rd.planPushed(today, day.pushed.length, entry, made, false)
  } catch {
    // The plan is saved; only the bar's marker is missing (the main process is closing).
  }
}

/** The energy of today when the drag touches it (D529: the lowest before and after), else none. */
function energyOf(days: ReadonlyMap<string, GroupDay>, d: GroupDragged, today: string): EnergyChange | null {
  const t = days.get(today)
  const after = d.days.find((x) => x.date === today)
  return t && after ? groupEnergy(t, { plan: after.plan }, energyOptions()) : null
}

/**
 * The line of the view and what is said: something went – the line with „Cofnij”; nothing – a message only. A copy's „Cofnij” waits for the
 * copies of the files first: it is not done again (Ctrl+Y, N23).
 */
function tell(view: GroupView, done: GroupDragDone, copy: boolean): GroupDragDone {
  if (done.status !== 'saved') return done
  const spread = done.spread
  if (done.undo) showGroupLine(view, { text: done.text, undo: done.undo, redo: !copy, ...(spread?.length ? { act: { label: SPREAD_LABEL, run: () => spreadDays(view, spread) } } : {}), ...(done.also ? { also: done.also } : {}) })
  else if (done.stayed.length) toast(done.text, 'info')
  return done
}

/**
 * A group of blocks of days dragged (D531): within a day („Dziś”, a column) or to other days („Tydzień”, „3 dni”), with Ctrl – copied. The line
 * of `view` says it, with its one „Cofnij”.
 */
export function dragDayGroup(o: DayGroupDrag): Promise<GroupDragDone> {
  return (o.copy ? copyGroup(o) : moveGroup(o)).then((done) => tell(o.view, done, o.copy))
}

/** What a move made in its turn. */
interface MoveMade {
  /** The logical day of the turn of the write (T1773). */
  today: string
  stayed: DragStay[]
  dragged: GroupDragged | null
  whole: DayEdit[]
  /** Within a day: the fields the drag set on each day's blocks (its „Cofnij” is the one of „Przesuń o”); to other days – none. */
  fields: Array<{ date: string; undo: FieldsUndo[] }> | null
  energy: EnergyChange | null
  series: boolean
  /** D720, D706: the begun block gone by of a swap (its run leaves the day once the write is saved). */
  begun?: DragKey | null
  /** D1117: within its days – the blocks moved by days, when the rest of any of them has something to move by the same minutes; `by` – how far it goes (`restBeside`). */
  rest?: { days: DayIds[]; by: number[] }
}

async function moveGroup(o: DayGroupDrag): Promise<GroupDragDone> {
  const state: SendState = { afterSend: false }
  let made: MoveMade | null = null
  // T3360 (D706 – a swap with a begun block gone by): a day with a question waiting – refused before the write, said.
  let asked: string | null = null
  const out = await trySaveWith(async () => {
    made = null
    asked = null
    // „Today” and the days read – counted in the turn of the write (T1773: the edits before it may cross 04:00).
    const at = o.at ?? Date.now()
    const today = logicalDayOf(at)
    const dates = o.swap ? [...new Set(o.swap.places.flatMap((m) => [m.date, m.to]))].sort() : datesOf(o.keys, o.delta, today, o.inView)
    const { files, days } = await countedAll(dates, new Set(o.keys.map((k) => k.date)), at)
    const raws = new Map(dates.map((d) => [d, files[d] ?? null]))
    const sw = o.swap ? swapJudged(days, o.swap.places, today, at) : null
    const judged = sw ? sw.judged : judgeDrag(days, o.keys, o.delta, today, o.inView ? { inView: o.inView } : {})
    if (!judged.take.length) {
      made = { today, stayed: judged.stayed, dragged: null, whole: [], fields: null, energy: null, series: false }
      return []
    }
    // D706 (T3454, as its own move – T3360): a begun block gone by among the swapped – never with a question about one of the days waiting; its fate it
    // says itself (`saysPending`).
    const begun = sw?.begun ?? null
    if (begun && dayAsked(dates)) {
      asked = dayAsked([begun.date]) ? MOVE_ASKED_TEXT : moveAskedText(dates.find((x) => dayAsked([x])))
      return []
    }
    if (begun) state.saysPending = true
    const d = o.swap ? swappedDays({ days, raws }, judged.take, today, { onUnsettled, ...(begun ? { unrun: begun.id } : {}) }) : draggedDays({ days, raws }, judged, today, { onUnsettled })
    // Within its day the drag is „Przesuń o” by the difference (the same count – `shiftedDay`): the same „Cofnij” – the fields it set (D529).
    const within = judged.take.every((m) => m.to === m.date)
    const fields = within ? d.days.map((x) => ({ date: x.date, undo: fieldsUndoOf(x.before, x.after, x.date, days.get(x.date)!.ctx.plan) })) : null
    // ONE edit: the halves that bring the blocks first (the owners, T952), the rest laid only once they are.
    const owners: EditEntry[] = []
    const rest: EditEntry[] = []
    for (const s of d.stages) {
      const e = editOf(paths.day(s.date), s.before, s.after)
      if (e) (s.owner ? owners : rest).push(e)
    }
    const after = owners.map((_, i) => i)
    // What „Cofnij” takes back: each day's whole change (T968).
    const whole = d.days.flatMap((x): DayEdit[] => {
      const e = editOf(paths.day(x.date), x.before, x.after)
      return e ? [{ date: x.date, entry: e, made: e.create ? x.after : null }] : []
    })
    // D1117: a drag by the minutes within the days – „Resztę też o ±N min”, when the blocks after them have where to go.
    const by = o.delta.minutes
    const ids = within && !o.swap && by !== 0 ? dayIdsOf(judged.take) : []
    const beside = ids.flatMap((x) => restBeside(days.get(x.date)!, raws.get(x.date) ?? null, x.ids, by, today))
    const more = beside.length ? { rest: { days: ids, by: beside } } : {}
    made = { today, ...more, stayed: judged.stayed, dragged: d, whole, fields, energy: o.swap ? null : energyOf(days, d, today), series: !o.swap && seriesIn(days, [...judged.take, ...judged.along]), begun }
    return [...owners, ...rest.map((e) => (after.length ? { ...e, after } : e))]
  }, state)
  const m = made as MoveMade | null
  const stayed = m?.stayed ?? []
  const base = { stayed, pushed: 0, undo: null }
  const refused = asked as string | null
  if (refused) {
    toast(refused, 'info', 8000)
    return { status: 'failed', moved: 0, text: o.swap?.text ?? '', ...base }
  }
  // D706: a begun block – only a write saved into the files (`moveFate` 'saved', T3361) takes its run off; anything else – said once, no line.
  if (m?.begun) {
    const fate = moveFate(out, state)
    if (fate !== 'saved') {
      moveFateSaid(fate)
      return { status: fate === 'refused' ? 'failed' : fate === 'empty' ? 'saved' : 'pending', moved: 0, text: o.swap?.text ?? '', ...base }
    }
  }
  const status = statusOf(out, state)
  if (status !== 'saved' || !m || !m.dragged) return { status, moved: 0, text: dragLineText({ copy: false, moved: 0, stayed: stayed.map((s) => s.why) }), ...base }
  const d = m.dragged
  const today = m.today
  const todayDay = d.days.find((x) => x.date === today)
  const todayEdit = m.whole.find((x) => x.date === today)
  await tellBar(today, todayDay, todayEdit?.entry ?? null, todayEdit?.made ?? null)
  const pushed = d.days.reduce((n, x) => n + x.pushed.length, 0)
  const moved = d.moved.length
  // D708: the moved blocks lie on others – said in the line, „Rozsuń” pushes them apart on a click.
  const overlap = joinedOverlap(d.days.map((x) => x.overlap))
  const lies = overlapWords(overlap)
  const text = o.swap ? o.swap.text : dragLineText({ copy: false, moved, stayed: stayed.map((s) => s.why), energy: m.energy, series: m.series })
  const done: GroupDragDone = { status, moved, stayed, pushed, text: lies ? `${text} · ${lies}` : text, undo: null, ...(lies ? { lies } : {}) }
  const spread = overlap?.blocks.length ? d.days.flatMap((x) => (x.spread?.length ? [daySpread(x.date, x.plan, x.spread, d.moved, x.after)] : [])) : []
  if (spread.length) done.spread = spread
  if (m.energy) done.energy = m.energy
  const fields = m.fields
  if (fields) done.undo = shiftedUndo(fields)
  else if (m.whole.length) done.undo = undoDays(m.whole, d.links, new Set(d.sources), countsOf(d, o.keys))
  if (m.begun) done.begun = m.begun
  if (m.rest) done.also = restAlso(o.view, m.rest.days, o.delta.minutes, m.whole, m.rest.by)
  return done
}

/** The blocks of a drag by their days. */
function dayIdsOf(take: readonly DragKey[]): DayIds[] {
  const by = new Map<string, string[]>()
  for (const k of take) by.set(k.date, [...(by.get(k.date) ?? []), k.id])
  return [...by].map(([date, ids]) => ({ date, ids }))
}

/**
 * D720: the two blocks of a swap judged in the turn of the write – each still dragged by its body (`movingOf`: in its day's plan, not begun nor taken
 * off, of its own hour, not passed; one gone by of today – not begun, to now or later), its day and the day it goes to not gone by (D417). Anything else
 * refuses the whole swap: nothing is written, the toast says why („Nie zapisano: …”).
 */
function swapJudged(days: ReadonlyMap<string, DayModel>, places: readonly DragMove[], today: string, at: number): { judged: DragJudged; begun: DragKey | null } {
  const begun: DragKey[] = []
  for (const m of places) {
    const day = days.get(m.date)
    if (!day) throw new Error(MOVE_GONE_TEXT)
    if (!mayMoveBetween(m.date, m.to, today)) throw new Error(SWAP_PAST_TEXT)
    // D706 (T3454): a begun block gone by too – to now or later (`movingOf`: a running one never).
    movingOf(day, m.id, today, { to: m.to, startMin: m.startMin, at })
    if (day.state.facts.blocks.get(m.id)?.startedAt != null) begun.push({ date: m.date, id: m.id })
  }
  // Two blocks gone by never swap (the one going to the earlier place goes before now): never two runs to take off.
  if (begun.length > 1) throw new Error(MOVE_BEGUN_TEXT)
  return { judged: { take: [...places], along: [], stayed: [], delta: { days: 0, minutes: 0 } }, begun: begun[0] ?? null }
}

/** D720: a swap refused in its turn – a day of it has gone by meanwhile (D417). */
export const SWAP_PAST_TEXT = 'dni minionych nie zmieniasz przeciąganiem'

/**
 * D720: two blocks of the columns of „Tydzień” / „3 dni” swapping places (`a`, `b` – each from its day to the day it goes to at its new start, the rule
 * of the places counted by the view) – the way of a group's drag (`moveGroup`): every day read and counted in the turn of the write, both blocks judged
 * there (`swapJudged`), ONE edit of both days (`swappedDays`: within a day – the fields of the two; between days – each as „Przenieś na…” moves one, the
 * halves that bring first), one „Cofnij”. Said as „Dziś” says a swap (`saveSwap`): nothing under them – the toast „Zamieniono: A ↔ B · Cofnij”; lying
 * on other blocks – the line of the view with „Rozsuń” (D708). No energy on trial while it is held (T3456); T3457.
 */
export async function dragDaySwap(o: { view: Extract<GroupView, 'today' | 'week'>; a: DragMove; b: DragMove; text: string; at?: number }): Promise<GroupDragDone> {
  const done = await moveGroup({ view: o.view, keys: [o.a, o.b], delta: { days: 0, minutes: 0 }, copy: false, swap: { places: [o.a, o.b], text: o.text }, ...(o.at != null ? { at: o.at } : {}) })
  if (done.status !== 'saved' || !done.undo) return done
  // D706 (T3454): a begun block gone by among them – its run off the day (`unrunAfter`, as its own move): the line „Zamieniono: A ↔ B · przebieg zdjęty z
  // dnia · Cofnij” – the run back first, then both blocks; the run refused – the swap goes back.
  if (done.begun) {
    const back = done.undo
    const spread = done.spread
    await unrunAfter({
      view: o.view,
      date: done.begun.date,
      id: done.begun.id,
      text: (ran) => [runOffText(o.text, ran), ...(done.lies ? [done.lies] : [])].join(' · '),
      ...(spread?.length ? { act: { label: SPREAD_LABEL, run: () => spreadDays(o.view, spread) } } : {}),
      back,
      refused: back
    })
    return done
  }
  if (done.lies) return tell(o.view, done, false)
  undoToast(done.text, toastUndo(done.undo), { redo: true })
  return done
}

/** The undo of a line said in a toast instead (D720): what it answers said as the line says it (`undoGroupChange`); not taken back – the stack keeps it. */
function toastUndo(undo: GroupUndo): () => Promise<typeof UNDO_KEPT | typeof UNDO_DONE | undefined> {
  return async () => {
    let a: GroupAnswer
    try {
      a = await undo()
    } catch (e) {
      if (!(e instanceof UndoNotDone)) toast(UNDO_FAILED_TEXT, 'error')
      return UNDO_KEPT
    }
    if (a === UNDO_DONE) return UNDO_DONE
    if (typeof a === 'object' && a) {
      toast(a.text)
      return UNDO_DONE
    }
    if (a) toast(a)
    return undefined
  }
}

/**
 * „Cofnij” of a drag within its day (T1763) – the one of „Przesuń o” (`groupActions.ts` `undoEditDays`, one rule – T1772): each block whose fields
 * still stand as the drag left them gets them back (one edit of the days' files), one changed since stays (D313, counted – `keptText`); a day's
 * file gone since – all of it stays. It remembers what it did: a day taken back (saved) is counted once and never sent again; one whose entry met a
 * question waits for your answer – not counted, never sent again (said beside: `unwrittenDaysText`); one refused or not readable now is left for
 * the next „Cofnij”, which does only it – this one throws `UndoNotDone` (the save or the toast said why: the line stays).
 */
function shiftedUndo(items: ReadonlyArray<{ date: string; undo: readonly FieldsUndo[] }>): () => Promise<string | void> {
  const left = new Map(items.map((i) => [i.date, i]))
  let kept = 0
  let waiting = 0
  return async () => {
    const todo = [...left.values()]
    const state: SendState = { afterSend: false }
    const sent: string[] = []
    const counts = new Map<string, number>()
    const notRead: string[] = []
    const out = await trySaveWith(async () => {
      sent.length = 0
      counts.clear()
      notRead.length = 0
      const files = await readDayFiles(todo.map((i) => i.date))
      const entries: EditEntry[] = []
      for (const i of todo) {
        // A day that cannot be read now: left for the next „Cofnij”.
        if (!(i.date in files)) {
          notRead.push(i.date)
          continue
        }
        const now = files[i.date] ?? null
        const u = now ? undoFields(now, i.date, i.undo) : null
        counts.set(i.date, u ? u.kept.length : i.undo.length)
        const e = now && u ? editOf(paths.day(i.date), now, u.raw) : null
        if (e) {
          entries.push(e)
          sent.push(i.date)
        }
      }
      return entries
    }, state)
    for (const i of todo) {
      const n = counts.get(i.date)
      if (n == null) continue
      // A day with nothing to write is done, whatever became of the others' send.
      const k = sent.indexOf(i.date)
      const fate = k < 0 ? 'saved' : out == null ? (state.afterSend ? 'asked' : 'refused') : outcomeFate(out[k])
      if (fate === 'refused') continue
      left.delete(i.date)
      if (fate === 'asked') waiting++
      else kept += n
    }
    if (out != null && notRead.length) toast(undoUnreadableText(notRead), 'error', 6000)
    if (left.size) throw new UndoNotDone()
    const said = [...(kept ? [keptText(kept)] : []), ...unwrittenDaysText({ waitingDays: waiting })]
    return said.length ? said.join(' · ') : undefined
  }
}

/** How many blocks of the drag each day holds (the line's count of what stays when that day changed since). */
function countsOf(d: GroupDragged, keys: readonly DragKey[]): Map<string, number> {
  const out = new Map<string, number>()
  const moved = new Set(d.moved)
  for (const k of keys) if (moved.has(k.id)) out.set(k.date, (out.get(k.date) ?? 0) + 1)
  return out
}

/**
 * „Cofnij” of a drag to other days (D531): from the days' files as they are now, each day that still stands as the drag left it goes back
 * (`takeBackDays`); the days of a block moved between them (`links`) go back together or not at all (D417) – one changed since leaves the rest of
 * them as they are (counted: `keptText`). The days the blocks came from go first (`sources`: their half brings the blocks back – the owner, T953).
 * It remembers what it did (T1780, the rule of T1772): a day taken back (saved) is never sent again; one whose entry met a question waits for your
 * answer – not counted, never sent again; one refused, or of a group with a day not readable now, is left for the next „Cofnij”, which does only
 * those – this one throws `UndoNotDone` (the save or the toast said why: the line stays).
 */
function undoDays(days: readonly DayEdit[], links: readonly string[][], sources: ReadonlySet<string>, counts: ReadonlyMap<string, number>): () => Promise<string | void> {
  const left = new Map(days.map((d) => [d.date, d]))
  let kept = 0
  let waiting = 0
  return async () => {
    const todo = [...left.values()]
    const state: SendState = { afterSend: false }
    const sent: string[] = []
    const stays: string[] = []
    const notRead: string[] = []
    const out = await trySaveWith(async () => {
      sent.length = 0
      stays.length = 0
      notRead.length = 0
      const files = await readDayFiles(todo.map((d) => d.date))
      const t = takeBackDays(todo, files)
      notRead.push(...t.unreadable)
      const changed = new Set(t.changed)
      // The days still to take back of each group of linked days: a day not readable – the group waits; one changed since – the group stays.
      const back = new Map(t.back.map((x) => [x.date, x.edit]))
      const first: EditEntry[] = []
      const then: EditEntry[] = []
      for (const l of links) {
        const open = l.filter((d) => left.has(d))
        if (!open.length || open.some((d) => notRead.includes(d))) continue
        if (open.some((d) => changed.has(d))) {
          stays.push(...open)
          continue
        }
        for (const d of open) {
          const e = back.get(d)
          if (!e) continue
          ;(sources.has(d) ? first : then).push(e)
          sent.push(d)
        }
      }
      // Sources first (sent in that order too): the others laid only once they are.
      const order = [...sent.filter((d) => sources.has(d)), ...sent.filter((d) => !sources.has(d))]
      sent.splice(0, sent.length, ...order)
      const after = first.map((_, i) => i)
      return [...first, ...then.map((e) => (after.length ? { ...e, after } : e))]
    }, state)
    if (out == null && !state.afterSend) throw new UndoNotDone()
    // A group changed since stays as it is – its blocks counted once.
    for (const d of stays) {
      left.delete(d)
      kept += counts.get(d) ?? 0
    }
    sent.forEach((d, k) => {
      const fate = out == null ? 'asked' : outcomeFate(out[k])
      if (fate === 'refused') return
      left.delete(d)
      if (fate === 'asked') waiting++
    })
    if (notRead.length) toast(undoUnreadableText(notRead), 'error', 6000)
    if (left.size) throw new UndoNotDone()
    const said = [...(kept ? [keptText(kept)] : []), ...unwrittenDaysText({ waitingDays: waiting })]
    return said.length ? said.join(' · ') : undefined
  }
}

/** What a copy made in its turn. */
interface CopyMade {
  /** The logical day of the turn of the write. */
  today: string
  stayed: DragStay[]
  dragged: GroupDragged | null
  energy: EnergyChange | null
  /** The attachments each copy sees of its original (their ids) and where the copy is. */
  files: Array<{ date: string; blockId: string; ids: string[] }>
}

/**
 * Ctrl held (D531, D513 for each): every block the drag takes copied to its new place – a new block of yours, the sprawy it is for copied as new
 * ones (going with the day that holds the copy, T923), the originals where they are; the flexible blocks after the copies pushed apart (D367). One
 * edit (`change`); the attachments' files of each copy in the background; „Cofnij” – each day back while it stands as the copy left it.
 */
async function copyGroup(o: DayGroupDrag): Promise<GroupDragDone> {
  let made: CopyMade | null = null
  const r = await change(async (put) => {
    made = null
    const at = o.at ?? Date.now()
    const today = logicalDayOf(at)
    const dates = datesOf(o.keys, o.delta, today, o.inView)
    const { files, days } = await countedAll(dates, new Set(o.keys.map((k) => k.date)), at)
    const raws = new Map(dates.map((d) => [d, files[d] ?? null]))
    const judged = judgeDrag(days, o.keys, o.delta, today, { copy: true, ...(o.inView ? { inView: o.inView } : {}) })
    if (!judged.take.length) {
      made = { today, stayed: judged.stayed, dragged: null, energy: null, files: [] }
      return null
    }
    const cases: Array<{ id: string; raw: RawRecord; date: string }> = []
    const d = draggedDays({ days, raws }, judged, today, {
      onUnsettled,
      copy: (b, startMin, date) => {
        const c = blockCopy(b, startMin, { date, at, caseOf: (id) => rawRecord(paths.record('request', id)) })
        cases.push(...c.cases.map((x) => ({ ...x, date })))
        return c.block
      }
    })
    for (const x of d.days) put(paths.day(x.date), x.before, x.after)
    // A new sprawa goes with the day that holds its block (T923): a question about the day keeps it waiting, „theirs” takes it out.
    for (const c of cases) put(paths.record('request', c.id), null, c.raw, paths.day(c.date))
    const { attachments, templates } = useData.getState()
    const placeOf = (date: string): BlockPlace => {
      const day = days.get(date)!
      return dayPlace(date, day.snapshot.templateId, templates, dayTypeNow(day))
    }
    made = {
      today,
      stayed: judged.stayed,
      dragged: d,
      energy: energyOf(days, d, today),
      files: d.copies.map((c) => {
        const from = judged.take.find((m) => m.id === c.of.id && m.to === c.date)!.date
        return { date: c.date, blockId: c.block.id, ids: attachmentsOfBlock(attachments, c.of, placeOf(from)).map((a) => a.id) }
      })
    }
    return null
  })
  const m = made as CopyMade | null
  const stayed = m?.stayed ?? []
  const status: WeekMoveStatus = r.saved ? 'saved' : statusOf(r.outcomes, r.sent ?? { afterSend: false })
  const base = { stayed, pushed: 0, undo: null }
  if (!r.saved || !m || !m.dragged) return { status: r.saved && m ? 'saved' : status, moved: 0, text: dragLineText({ copy: true, moved: 0, stayed: stayed.map((s) => s.why) }), ...base }
  const d = m.dragged
  const today = m.today
  const todayDay = d.days.find((x) => x.date === today)
  const u = r.undo.find((x) => x.rel === paths.day(today))
  const entry = u ? editOf(u.rel, u.before, u.after) : null
  await tellBar(today, todayDay, entry, entry?.create ? u!.after : null)
  // The copies of the attachments go on after the save (the window is free at once); a failure says itself.
  const copies = Promise.all(m.files.map((f) => (f.ids.length ? copyAttachments({ scope: 'day', date: f.date, blockId: f.blockId }, f.ids).then((a) => a.added, (): string[] => []) : Promise.resolve([] as string[])))).then((x) => x.flat())
  const moved = d.copies.length
  const pushed = d.days.reduce((n, x) => n + x.pushed.length, 0)
  const counts = new Map<string, number>()
  for (const c of d.copies) counts.set(paths.day(c.date), (counts.get(paths.day(c.date)) ?? 0) + 1)
  // D708 (as the paste of D707): the copies stand at their hours – what they lie on is said, no „Rozsuń”.
  const lies = overlapWords(joinedOverlap(d.days.map((x) => x.overlap)))
  const text = dragLineText({ copy: true, moved, stayed: stayed.map((s) => s.why), energy: m.energy })
  const done: GroupDragDone = { status: 'saved', moved, stayed, pushed, text: lies ? `${text} · ${lies}` : text, undo: () => undoCopies(r.undo, counts, copies) }
  if (m.energy) done.energy = m.energy
  return done
}

/**
 * „Cofnij” of a group's copy: the copies of the files come to their end first; then each day's file that stands as the copy left it goes back,
 * with the new sprawy going with it (T923); a day changed since stays with its copies (counted – `keptText`). The copies of the attachments of
 * the copies taken back go to the bin (D410). A day that cannot be read now – nothing is taken back (throws: the line stays).
 */
export async function undoCopies(undo: readonly CaseUndoFile[], counts: ReadonlyMap<string, number>, files: Promise<string[]>): Promise<GroupAnswer> {
  const added = await files.catch((): string[] => [])
  let kept = 0
  const back = new Set<string>()
  const days = undo.filter((u) => counts.has(u.rel))
  const r = await change(async (put) => {
    kept = 0
    back.clear()
    const dates = days.map((u) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(u.rel)![1]!)
    const read = await window.rd.dayFiles(dates)
    if (dates.some((d) => !(d in read))) return DAY_UNREADABLE
    days.forEach((u, i) => {
      const now = read[dates[i]!] ?? null
      if (stands(now, u.after)) {
        put(u.rel, now, u.before)
        back.add(u.rel)
      } else kept += counts.get(u.rel) ?? 0
    })
    for (const u of undo) {
      if (counts.has(u.rel) || !u.owner || !back.has(u.owner)) continue
      const was = rawRecord(u.rel)
      if (stands(was, u.after)) put(u.rel, was, u.before, u.owner)
    }
    return null
  })
  if (!r.saved) throw new UndoNotDone()
  // Only the copies of the days taken back: the others' blocks stay with their files.
  const live = added.filter((id) => {
    const raw = rawRecord(attachmentRel(id))
    const a = raw ? attachmentFrom(raw) : null
    return a != null && a.removedAt == null && a.owner.scope === 'day' && back.has(paths.day(a.owner.date))
  })
  if (live.length) await removeAttachments(live)
  // Written after waiting for the copies of the files: the stack says „Cofnięto” only by this word (N23, T2826) – also when part stayed (T2839).
  const words = kept ? keptText(kept) : undefined
  return back.size ? undoneWith(words) : words
}

/**
 * A group of blocks of a template's version dragged on its axis (D531, D372 – only within the version: a difference of time): moved – „Przesuń o”
 * of the menu by the difference (`changeTemplateGroup`: the template read in the turn of the write, one change of the version with the push apart);
 * with Ctrl – copied (`templateGroupCopy`, one change of the template, the copies of the attachments the template's own). The line of the page says
 * it („Przeniesiono 3 bloki · 1 został – sesja · Cofnij”).
 */
export async function dragTemplateGroup(t: TemplateGroupTarget, ids: readonly string[], minutes: number, copy: boolean): Promise<GroupDragDone> {
  const done = copy ? await copyTemplateGroup(t, ids, minutes) : await moveTemplateGroup(t, ids, minutes)
  return tell('template', done, copy)
}

async function moveTemplateGroup(t: TemplateGroupTarget, ids: readonly string[], minutes: number): Promise<GroupDragDone> {
  const g = await changeTemplateGroup(t, ids, { k: 'shift', minutes })
  const stayed = g.skipped.map((s): DragStay => ({ date: '', id: s.id, why: stayWordOf(s.why) }))
  const text = dragLineText({ copy: false, moved: g.changed, stayed: stayed.map((s) => s.why) })
  const undo = g.undo
  return {
    status: g.status,
    moved: g.changed,
    stayed,
    pushed: g.pushed,
    text,
    undo: undo
      ? async () => {
          const u = await undo()
          if (!u.saved) throw new UndoNotDone()
          // What stayed (changed since), the days whose taking back waits for your answer – as the menu's „Cofnij” says it (`sayGroupDone`).
          const said = [...(u.kept ? [keptText(u.kept)] : []), ...unwrittenDaysText({ waitingDays: u.waitingDays })]
          return said.length ? said.join(' · ') : undefined
        }
      : null
  }
}

/** The day a version makes now and the ids of its blocks in the day and back (a session – by its entry, D511). */
function templateNow(t: TemplateGroupTarget) {
  const raw = rawRecord(paths.record('template', t.templateId))
  const tpl = raw ? templateFrom(raw) : null
  if (!raw || !tpl) return null
  const v0 = versionFrom(tpl, t.from)
  const { rd, lectures, routines } = useData.getState()
  const day = templateDayOf(tpl, v0, sampleDay(tpl, t.from), { changes: rd.settings, lectures, routines })
  const toVersion = axisSources(day.ctx.plan, v0.blocks, day.ctx.date)
  const toDay = new Map([...toVersion].map(([dayId, of]) => [of, dayId]))
  return { raw, tpl, v0, day, toVersion, toDay }
}

async function copyTemplateGroup(t: TemplateGroupTarget, ids: readonly string[], minutes: number): Promise<GroupDragDone> {
  const rel = paths.record('template', t.templateId)
  type Made = { stayed: DragStay[]; puts: Array<{ block: PlanBlock; of: PlanBlock }>; pushed: number }
  let made: Made | null = null
  const r = await change((write) => {
    made = null
    const n = templateNow(t)
    if (!n) return 'Tego szablonu już nie ma.'
    const j = judgeGroup(n.day, ids.map((id) => n.toDay.get(id) ?? id), { k: 'shift', minutes }, '')
    // A copy takes no anchored block (as on a day, T1756): it stays – „zakotwiczony”.
    const stayed = [...j.skipped.map((s): DragStay => ({ date: '', id: n.toVersion.get(s.id) ?? s.id, why: stayWordOf(s.why) })), ...j.along.map((id): DragStay => ({ date: '', id: n.toVersion.get(id) ?? id, why: 'zakotwiczony' }))]
    if (!j.take.length) {
      made = { stayed, puts: [], pushed: 0 }
      return null
    }
    const c = templateGroupCopy(n.day, j.take, minutes, () => newId(10))
    const patches = new Map<string, Partial<PlanBlock>>()
    for (const p of c.patches) patches.set(p.id, { ...patches.get(p.id), ...p.patch })
    const next = withTemplateVersion(n.tpl, t.from, (v) => ({ blocks: [...v.blocks.map((b) => (patches.has(b.id) ? patchedPlace(b, patches.get(b.id)!, n.day.ctx.date) : b)), ...c.puts.map((p) => p.block)] }))
    write(rel, n.raw, templateJson(next, n.raw))
    const byId = new Map(n.v0.blocks.map((b) => [b.id, b]))
    made = { stayed, puts: c.puts.flatMap((p) => (byId.has(p.of) ? [{ block: p.block, of: byId.get(p.of)! }] : [])), pushed: c.pushed }
    return null
  })
  const m = made as Made | null
  const stayed = m?.stayed ?? []
  if (!r.saved || !m || !m.puts.length) return { status: r.saved ? 'saved' : statusOf(r.outcomes, r.sent ?? { afterSend: false }), moved: 0, stayed, pushed: 0, text: dragLineText({ copy: true, moved: 0, stayed: stayed.map((s) => s.why) }), undo: null }
  const { attachments } = useData.getState()
  const place: BlockPlace = { scope: 'template', templateId: t.templateId }
  const files = Promise.all(
    m.puts.map((p) => {
      const seen = attachmentsOfBlock(attachments, p.of, place).map((a) => a.id)
      return seen.length ? copyAttachments({ scope: 'template', templateId: t.templateId, blockId: p.block.id }, seen).then((a) => a.added, (): string[] => []) : Promise.resolve([] as string[])
    })
  ).then((x) => x.flat())
  const undo = r.undo
  const moved = m.puts.length
  return {
    status: 'saved',
    moved,
    stayed,
    pushed: m.pushed,
    text: dragLineText({ copy: true, moved, stayed: stayed.map((s) => s.why) }),
    undo: async () => {
      const added = await files.catch((): string[] => [])
      let back = false
      const u = await change((put) => {
        back = false
        const own = undo.find((x) => x.rel === rel)
        if (!own) return null
        const now = rawRecord(rel)
        if (!stands(now, own.after)) return null
        put(rel, now, own.before)
        back = true
        return null
      })
      if (!u.saved) throw new UndoNotDone()
      if (!back) return keptText(moved)
      const live = added.filter((id) => {
        const raw = rawRecord(attachmentRel(id))
        return raw != null && attachmentFrom(raw)?.removedAt == null
      })
      if (live.length) await removeAttachments(live)
    }
  }
}

/**
 * The preview of a group dragged on the axis of a version (D531): the blocks of the version the drag takes at their new places, what they push
 * apart, the copies (Ctrl) – by the ids in the version, the same count as the write (`templateShift`, `templateGroupCopy`). Null – nothing moves.
 */
export function templateDragPreview(day: TemplateDay, toVersion: ReadonlyMap<string, string>, ids: readonly string[], minutes: number, copy: boolean): DragPreview | null {
  const toDay = new Map([...toVersion].map(([dayId, of]) => [of, dayId]))
  const j = judgeGroup(day, ids.map((id) => toDay.get(id) ?? id), { k: 'shift', minutes }, '')
  if (!j.take.length) return null
  if (copy) {
    const c = templateGroupCopy(day, j.take, minutes, copyKeyOf)
    return { moved: new Map(), pushed: c.preview, copies: c.copies }
  }
  // The blocks the drag takes and the selected ones anchored to them (D721: one not selected stays at its hour), by their ids in the version.
  const going = new Set([...j.take, ...j.along])
  const moved = new Set(day.ctx.plan.filter((b) => going.has(b.id)).map((b) => toVersion.get(b.id) ?? b.id))
  const s = templateShift(day, j.take, minutes, { preview: true, along: j.along })
  const out: DragPreview = { moved: new Map(), pushed: new Map(), copies: new Map() }
  for (const [id, span] of s.preview ?? []) (moved.has(id) ? out.moved : out.pushed).set(id, span)
  return out
}

/**
 * The days of a group dragged in the columns (D531), counted for its places while it is held: `dates` read and counted now; a day that cannot be
 * read or counted is left out (its blocks have no place shown). The same count the drop is judged on (`judgeDrag`).
 */
export async function countDragDays(dates: readonly string[], at = Date.now()): Promise<Map<string, DayModel>> {
  const files = await readDayFiles(dates)
  const readable = dates.filter((d) => d in files)
  const counted = await Promise.all(readable.map((d) => countedDay(d, files[d] ?? null, at, true)))
  return new Map(readable.flatMap((d, i) => (counted[i] ? [[d, counted[i]!] as const] : [])))
}

/**
 * Where the selected blocks of a group dragged in the columns would go (D531) – the judgement of the drop (`judgeDrag` on the days counted,
 * `countDragDays`): each block the drag takes at its new start in its new day, each anchored one that follows in its new day (`startMin` null –
 * its place is its anchor's end: where the columns show it plus the minutes). Both go – their tiles are dimmed while it is held.
 */
export function dragGoing(days: ReadonlyMap<string, GroupDay>, keys: readonly DragKey[], delta: DragDelta, today: string, o: { inView?: (date: string) => boolean; copy?: boolean } = {}): { judged: DragJudged; places: Array<DragKey & { to: string; startMin: number | null }> } {
  const judged = judgeDrag(days, keys, delta, today, o)
  const places = [...judged.take.map((m) => ({ date: m.date, id: m.id, to: m.to, startMin: m.startMin as number | null })), ...judged.along.map((a) => ({ ...a, to: addDays(a.date, delta.days), startMin: null }))]
  return { judged, places }
}
