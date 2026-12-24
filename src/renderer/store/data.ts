/**
 * The data folder in the main window: its records as the main process sees them (the files with this computer's queued
 * edits over them), read by the model's own parsers, and the edits – every change goes as the fields it changed with the
 * values they had (spec „Edycje … trafiają najpierw do lokalnej trwałej kolejki”), so two computers changing different
 * fields never meet. Read again whenever the main process says something changed.
 */
import { create } from 'zustand'
import type { DataView, EditEntry, EditOutcome, EventIn, RawRecord } from '@shared/api'
import { marketDay } from '@shared/calendar/holidays'
import { recordEdit } from '@shared/data/merge'
import { BROKEN_WHY, classify } from '@shared/data/paths'
import { allDayFrom, type AllDayEvent } from '@shared/model/allDay'
import { attachmentFrom, type Attachment } from '@shared/model/attachment'
import { treeEdit } from '@shared/model/categoryTree'
import type { GoalsPatch } from '@shared/model/goals'
import { newId } from '@shared/model/ids'
import { lectureFrom, templateFrom, type LectureSeries, type Template } from '@shared/model/plan'
import { rdFrom, type RdFile } from '@shared/model/rd'
import { requestFrom, type RequestRecord } from '@shared/model/requests'
import { routineFrom, type Routine } from '@shared/model/routines'
import { seriesFrom, seriesPlans, typeOfDays, type Series, type SeriesPlan } from '@shared/model/series'
import { isDayTypeId } from '@shared/model/settings'
import { toast } from './ui'

interface DataState {
  view: DataView | null
  rd: RdFile
  templates: Template[]
  lectures: LectureSeries[]
  requests: RequestRecord[]
  routines: Routine[]
  /** The series (D381) – also the ended and removed ones (`archived`): their days gone by keep their occurrences. */
  series: Series[]
  /** The series as days are made from them (`PlanInputs.series`: their last days by the same files as the main process). */
  seriesPlans: SeriesPlan[]
  /** All-day events (D405), in no order (`eventsOn`, `eventsInRange` sort them). */
  allDay: AllDayEvent[]
  /** Attachments of blocks (D410) – also the removed ones (`attachmentsOfBlock` leaves them out), in no order. */
  attachments: Attachment[]
  /** Attachments whose file is not on this computer yet (`DataView.attachmentsMissing`). */
  attachmentsMissing: ReadonlySet<string>
  /** Grows with every read (the day views read their day again). */
  stamp: number
}

const empty = rdFrom(undefined)

export const useData = create<DataState>(() => ({ view: null, rd: empty, templates: [], lectures: [], requests: [], routines: [], series: [], seriesPlans: [], allDay: [], attachments: [], attachmentsMissing: new Set(), stamp: 0 }))

const isDefined = <T>(v: T | null): v is T => v != null

let lastJson = ''

/** `news`: the main process said something changed (a day's log too) – the days read again even if the view is the same. */
function apply(view: DataView, news: boolean): void {
  // The same view again (a periodic read): nothing re-renders.
  const json = JSON.stringify(view)
  if (json === lastJson && !news) return
  lastJson = json
  const rd = rdFrom(view.rd ?? undefined)
  const series = view.series.map(seriesFrom).filter(isDefined)
  const ownType = (d: string) => {
    const t = view.seriesDays[d]
    return isDayTypeId(t) ? t : null
  }
  useData.setState((s) => ({
    view,
    rd,
    templates: view.templates.map(templateFrom).filter(isDefined),
    lectures: view.lectures.map(lectureFrom).filter(isDefined),
    requests: view.requests.map(requestFrom).filter(isDefined),
    routines: view.routines.map(routineFrom).filter(isDefined),
    series,
    seriesPlans: seriesPlans(series, typeOfDays(rd.settings, ownType), marketDay),
    allDay: (view.allDay ?? []).map(allDayFrom).filter(isDefined),
    attachments: (view.attachments ?? []).map(attachmentFrom).filter(isDefined),
    attachmentsMissing: new Set(view.attachmentsMissing ?? []),
    stamp: s.stamp + 1
  }))
}

let reading: Promise<void> | null = null
let again = false
let pendingNews = false

/** Reads the view again (one read at a time; a change during a read reads once more after it). */
export function reloadData(news = true): Promise<void> {
  pendingNews ||= news
  if (reading) {
    again = true
    return reading
  }
  reading = (async () => {
    do {
      again = false
      const n = pendingNews
      pendingNews = false
      try {
        apply(await window.rd.dataView(), n)
      } catch {
        /* the main process is starting: the next change reads again */
      }
    } while (again)
  })().finally(() => {
    reading = null
  })
  return reading
}

export async function loadData(): Promise<void> {
  window.rd.onData(() => void reloadData(true))
  await reloadData(true)
  // The main process tells every change; a read now and then besides (often while the folder opens) never leaves the
  // window on a view it missed the news of at the start.
  const again = () => {
    const status = useData.getState().view?.status
    setTimeout(() => void reloadData(false).finally(again), status === 'open' || status === 'none' ? 30_000 : 2_000)
  }
  again()
}

/** A record of the raw view by its file (rd.json, a template …): what an edit is made against. */
export function rawRecord(rel: string): RawRecord | null {
  const v = useData.getState().view
  if (!v) return null
  if (rel === 'rd.json') return v.rd
  const [dir] = rel.split('/')
  const list = dir === 'templates' ? v.templates : dir === 'schedule' ? v.lectures : dir === 'requests' ? v.requests : dir === 'routines' ? v.routines : dir === 'series' ? v.series : dir === 'allday' ? v.allDay : dir === 'attachments' ? (v.attachments ?? null) : null
  const id = rel.slice(rel.indexOf('/') + 1).replace(/\.json$/, '')
  return list?.find((r) => r.id === id) ?? null
}

/** The edit that turns `before` into `after`: the fields that differ, each with its value before (its base). */
export function editOf(rel: string, before: RawRecord | null, after: RawRecord | null): EditEntry | null {
  return recordEdit(rel, before, after)
}

let turn: Promise<unknown> = Promise.resolve()

/**
 * Every write the window starts (a turn of `inTurn`, events of the log): a step of the stack of „Cofnij” (N23) tells by it whether
 * anything but its own saves wrote while it ran – then it cannot be done again exactly (`WriteCapture`).
 */
let writes = 0
export const writesStarted = (): number => writes

/**
 * The window's edits go one at a time, each made when its turn comes from the records as they are then (the view is read
 * again after every edit): two quick changes of one block never meet as if the second came from another computer, and
 * the second never brings back what the first changed (A6-01). Exported for what the main process writes itself (the
 * import of „zjazdy”): it goes in its turn too, after the edits sent before it.
 */
export function inTurn<T>(fn: () => Promise<T>): Promise<T> {
  writes++
  const run = turn.then(fn)
  turn = run.catch(() => undefined)
  return run
}

/**
 * What a step of the stack of „Cofnij” wrote (N23, T2810, T2818): the saves started while its code ran synchronously (`captureWrites`) –
 * theirs for sure, never another's that happened to go at the same time – each as the list of entries it sent (with their `after` places).
 * Nothing is read for it: a later step takes back exactly these entries.
 */
export interface WriteCapture {
  /** The lists its saves sent, all saved, in their order. */
  sends: EditEntry[][]
  /** Its saves (to wait for). */
  jobs: Array<Promise<unknown>>
  /** How many entries its saves sent. */
  sent: number
  /** A save of it never reached the queue (its turn threw – a file not readable, the main process refused it before its queue): the change stays to be tried again. */
  notSent: boolean
  /** An edit of it was refused, met a question, or its result is not known after the send: the change leaves the stack (T2827). */
  failed: boolean
}

let capture: WriteCapture | null = null

/**
 * Runs `fn` and gathers the saves it starts synchronously – the turn of a save is taken in the call (`trySaveWith`, `trySaveEdits` and
 * all that go through them), so a save started after an `await` is not its own (`writesStarted` tells there was one).
 */
export function captureWrites<T>(fn: () => T): { result: T; capture: WriteCapture } {
  const outer = capture
  const own: WriteCapture = { sends: [], jobs: [], sent: 0, notSent: false, failed: false }
  capture = own
  try {
    return { result: fn(), capture: own }
  } finally {
    capture = outer
  }
}

/** The records of `rels` the view has as broken (`BROKEN_WHY`): never written over by a step of the stack – it leaves the stack (T2837, T2844). */
export function brokenRels(rels: readonly string[]): string[] {
  const problems = useData.getState().view?.problems ?? []
  return rels.filter((rel) => problems.some((p) => p.startsWith(`${rel}: ${BROKEN_WHY}`)))
}

/** The records of `rels` the view cannot read now (a problem that is not `BROKEN_WHY`): a step waits for them – the change stays (T2844). */
export function unreadableRels(rels: readonly string[]): string[] {
  const problems = useData.getState().view?.problems ?? []
  return rels.filter((rel) => problems.some((p) => p.startsWith(`${rel}:`) && !p.startsWith(`${rel}: ${BROKEN_WHY}`)))
}

/**
 * The records of `rels` as the window has them now (the files with the queued edits over them): days from `dayFiles`, the rest from the
 * view. A file missing from the answer cannot be read now (never „no file” – that is null).
 */
export async function recordsNow(rels: readonly string[]): Promise<Map<string, RawRecord | null>> {
  const out = new Map<string, RawRecord | null>()
  const days = new Map<string, string>()
  // A record the view has as not readable now (or broken) is not „no file” (rd.json then is null in the view, T2831; `brokenRels`); nor is an
  // attachment while the list of attachments cannot be read (T2838).
  const view = useData.getState().view
  const broken = new Set([...brokenRels(rels), ...unreadableRels(rels)])
  for (const rel of rels) {
    const c = classify(rel)
    if (broken.has(rel) || (view?.attachmentsUnread && c?.kind === 'attachment')) continue
    if (c?.kind === 'day' && c.date) days.set(c.date, rel)
    else out.set(rel, rawRecord(rel))
  }
  if (days.size) {
    const files = await readDayFiles([...days.keys()])
    for (const [date, rel] of days) if (date in files) out.set(rel, files[date] ?? null)
  }
  return out
}

/** What a broken file is said with (never written over – restored from the history). */
export const BROKEN_FILE_TEXT = 'Plik jest uszkodzony i nie jest nadpisywany – przywróć go z historii.'

/** A routine's cost saved, its `routine.cost` not written (T1446): today's begun block of it counts the cost it had. */
export const ROUTINE_COST_KEPT_TEXT = 'Koszt rutyny zapisany, ale zaczęty blok liczy na razie dotychczasowy – zmień koszt jeszcze raz, żeby blok zaczął liczyć nowy.'

/** What the window says after edits that did not simply apply (spec „nic nie udaje sukcesu”); null – nothing. */
export function editNotice(out: readonly EditOutcome[]): { text: string; kind: 'info' | 'error' } | null {
  if (out.some((o) => o.status === 'changedElsewhere')) return { text: 'Tego rekordu nie usunięto – w tym czasie zmieniono go na innym komputerze. Odpowiedz na pytanie u góry okna.', kind: 'info' }
  if (out.some((o) => o.status === 'conflict' || o.status === 'removedElsewhere')) return { text: 'Ta zmiana spotkała się ze zmianą z innego komputera – odpowiedz na pytanie u góry okna.', kind: 'info' }
  if (out.some((o) => o.status === 'broken')) return { text: BROKEN_FILE_TEXT, kind: 'error' }
  if (out.some((o) => o.routineCostKept)) return { text: ROUTINE_COST_KEPT_TEXT, kind: 'error' }
  return null
}

/** The call of the main process that writes the edits of a save (`window.rd.edit`, or one that writes more with them in one step). */
export type EditSender = (list: EditEntry[]) => Promise<EditOutcome[]>

/**
 * Filled in by a save for a caller that must tell „not sent” from „sent, the result not known”: `afterSend` is set once the
 * main process answered the edit (the queue took it) – a failure after that (the view read again, the notice) may hide a
 * write; one before it (the main process refused the edit before its queue) wrote nothing.
 */
export interface SendState {
  afterSend: boolean
  /**
   * T3360: the caller says a question and a fate not known itself (one word of its own – a move of a begun block, D706): no notice of a question here and
   * no „Nie zapisano: odpowiedź zapisu jest niepełna…”; the errors (a broken file) are said as ever.
   */
  saysPending?: boolean
}

/**
 * The entries that change something, in their order – `after` (places of the entries an entry goes with, T923) follows
 * them to their places in the list sent (one with nothing to write – none).
 */
export function sentEntries(made: ReadonlyArray<EditEntry | null>): EditEntry[] {
  const place = new Map<number, number>()
  const out: EditEntry[] = []
  made.forEach((e, i) => {
    if (!e) return
    place.set(i, out.length)
    // The entry itself when nothing moves (callers compare what they made with what was sent).
    if (!e.after) return void out.push(e)
    const after = e.after.map((x) => place.get(x)).filter((x): x is number => x != null && x < out.length)
    if (after.length === e.after.length && after.every((x, k) => x === e.after![k])) return void out.push(e)
    const { after: _a, ...rest } = e
    out.push(after.length ? { ...rest, after } : rest)
  })
  return out
}

/**
 * `owner` and the entries that go with it (T923, T930): laid by the queue only once `owner` is – a question about it keeps
 * them waiting, „theirs” takes them out with it. No owner (nothing to write) – they go on their own.
 */
export function withOwner(owner: EditEntry | null, deps: readonly EditEntry[]): EditEntry[] {
  return owner ? [owner, ...deps.map((e) => ({ ...e, after: [0] }))] : [...deps]
}

/**
 * The data folder and the day `tree.change` went (or is going) to the log from this window (T1391, T1421): one a day in a folder is all an
 * older version needs – another folder chosen in the same session of the window is another log.
 */
let treeNoted: string | null = null

/** For the tests: a window that has written no `tree.change` yet. */
export function resetTreeNoted(): void {
  treeNoted = null
}

/**
 * `tree.change` in today's log (T1313, T1391), at most once a day in a folder: an older version on another computer, which shows no tree,
 * takes it for an unknown event of the timer (`unknownTimerEvents` reads today's log of every computer) and installs the new version without
 * the 24 h. Only that hint, never waited for (T1422): the edits after it go on while the log answers; a failure is never said (the change
 * itself is saved) and the next change of the tree tries again.
 */
function noteTreeChange(): void {
  const view = useData.getState().view
  if (!view?.today) return
  const key = JSON.stringify([view.folder, view.today])
  if (treeNoted === key) return
  // Taken at once: a change of the tree while the log still answers writes no second event.
  treeNoted = key
  const day = view.today
  void (async () => {
    try {
      await window.rd.logEvents([{ k: 'tree.change', day }])
    } catch {
      // Only a hint for an older version: the next change tries again.
      if (treeNoted === key) treeNoted = null
    }
  })()
}

/**
 * Sends edits made by `make` (in its turn); null when nothing could be sent – the toast said why. Every save of the window goes here, so a
 * change of the tree of categories written (or waiting for the folder) writes `tree.change` here – whichever way it was made (`treeEdit`).
 * `via` – the call of the main process that writes them (`edit`; one that writes more with them in one step – `applyTemplateDays`).
 */
async function send(
  make: () => Promise<ReadonlyArray<EditEntry | null>> | ReadonlyArray<EditEntry | null>,
  state?: SendState,
  via: EditSender = (list) => window.rd.edit(list),
  cap: WriteCapture | null = null
): Promise<EditOutcome[] | null> {
  let list: EditEntry[]
  let out: EditOutcome[]
  try {
    list = sentEntries(await make())
    if (!list.length) return []
    out = await via(list)
  } catch (e) {
    // Never reached the queue (its turn threw – a file not readable, the main process refused it before its queue): nothing written.
    if (cap) cap.notSent = true
    toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    return null
  }
  // The queue took it: what it answered stands – for the place, the stack and its step alike (T2840, T2846).
  if (state) state.afterSend = true
  // An answer that is not an outcome of each entry: what became of them is not known (T670) – never „saved”, never „not sent”.
  if (!Array.isArray(out) || out.length !== list.length) {
    if (cap) cap.failed = true
    if (!state?.saysPending) toast('Nie zapisano: odpowiedź zapisu jest niepełna – sprawdź, czy zmiana jest na miejscu.', 'error', 8000)
    return null
  }
  // A step of the stack of „Cofnij”: the entries it sent, as sent – only when every one of them is saved.
  if (cap) {
    cap.sent += list.length
    if (list.some((_, i) => outcomeFate(out[i]) !== 'saved')) cap.failed = true
    else cap.sends.push(list)
  }
  try {
    await reloadData()
    // A question the caller says itself (T3360) – its notice not twice; an error always (T3361: also beside a question – a broken file, a routine's cost).
    const notice = editNotice(state?.saysPending ? out.filter((o) => o.status !== 'conflict' && o.status !== 'removedElsewhere' && o.status !== 'changedElsewhere') : out)
    if (notice) toast(notice.text, notice.kind, 8000)
    // After the view is read again: the hint for an older version never holds the change back on the screen, nor the next edit.
    if (list.some((e, i) => treeEdit(e) && outcomeSaved(out[i]))) noteTreeChange()
  } catch (e) {
    // What comes after the answer (the view read again, its notice) never makes a saved edit „not saved”: only noted.
    console.warn('po zapisie:', e)
  }
  return out
}

/** A save in its turn – one of the step of the stack that started it synchronously (`captureWrites`), if any. */
function sendInTurn(make: () => Promise<ReadonlyArray<EditEntry | null>> | ReadonlyArray<EditEntry | null>, state?: SendState, via?: EditSender): Promise<EditOutcome[] | null> {
  const cap = capture
  const run = inTurn(() => send(make, state, via, cap))
  cap?.jobs.push(run)
  return run
}

/**
 * Saves edits; what met a change on another computer stays a question (the banner shows it), what waits for the folder
 * is saved later – nothing pretends a success (spec „nic nie udaje sukcesu”).
 */
export async function saveEdits(entries: ReadonlyArray<EditEntry | null>): Promise<EditOutcome[]> {
  return (await trySaveEdits(entries)) ?? []
}

/** As `saveEdits`, but null when nothing could be sent (the toast said why): for a caller that must know it saved. */
export function trySaveEdits(entries: ReadonlyArray<EditEntry | null>): Promise<EditOutcome[] | null> {
  return sendInTurn(() => entries)
}

/**
 * Edits made in their turn by `make` – from the records (`rawRecord`) and the days' files (`dayFilesNow`) as they are
 * then – and saved; null when nothing could be sent.
 */
export function trySaveWith(make: () => Promise<ReadonlyArray<EditEntry | null>> | ReadonlyArray<EditEntry | null>, state?: SendState, via?: EditSender): Promise<EditOutcome[] | null> {
  return sendInTurn(make, state, via)
}

/** The most days one `dayFiles` answers (the main process reads no more at once): a longer list goes in these portions. */
export const DAY_FILES_MAX = 62

/** The files of `dates` as `window.rd.dayFiles` gives them, read in portions of `DAY_FILES_MAX`; a day missing from the answer cannot be read now. */
export async function readDayFiles(dates: readonly string[]): Promise<Record<string, RawRecord | null>> {
  const out: Record<string, RawRecord | null> = {}
  for (let i = 0; i < dates.length; i += DAY_FILES_MAX) Object.assign(out, await window.rd.dayFiles(dates.slice(i, i + DAY_FILES_MAX)))
  return out
}

/**
 * The days' files as this computer sees them now (the folder's with the edits still queued); a file that cannot be read
 * now is the one the window saw (`seen`) – its edit waits until it can be read, as the day says.
 */
export async function dayFilesNow(dates: readonly string[], seen: (date: string) => RawRecord | null): Promise<Record<string, RawRecord | null>> {
  const files = await readDayFiles(dates)
  return Object.fromEntries(dates.map((d) => [d, d in files ? (files[d] ?? null) : seen(d)]))
}

/**
 * What became of one edit (T931): `saved` – written, or waiting for the folder; `asked` – it met a change on another computer and became a
 * question (your answer may still write it); `refused` – nothing was written and nothing will be (a broken file; no answer for it).
 */
export type OutcomeFate = 'saved' | 'asked' | 'refused'
export function outcomeFate(o: EditOutcome | undefined): OutcomeFate {
  const s = o?.status
  return s === 'applied' || s === 'waiting' ? 'saved' : s === 'conflict' || s === 'removedElsewhere' || s === 'changedElsewhere' ? 'asked' : 'refused'
}

/** One edit saved – written, or waiting for the folder; no answer for it is no save. */
const outcomeSaved = (o: EditOutcome | undefined): boolean => outcomeFate(o) === 'saved'

/** Saved – written, or waiting for the folder – never a question, a broken file or an error. */
export const isSaved = (out: readonly EditOutcome[] | null): boolean => out != null && out.every(outcomeSaved)

/**
 * What became of a save that a field has to know (the note's editor puts the shown text back only when it was refused for good):
 * `true` – written or waiting for the folder; `'asked'` – met a change on another computer and became a question (your answer
 * may still write it, as `pending` of the multi-day „Dodaj”), or the result is not known after the send (`SendState`); `false` –
 * nothing was written and nothing will be (not sent,
 * a broken file, no record).
 */
export type SaveAnswer = boolean | 'asked'
export function saveAnswer(out: readonly EditOutcome[] | null, state?: SendState): SaveAnswer {
  // No answer: nothing was sent (refused), or it was and the result is not known (the folder may have it).
  if (out == null) return state?.afterSend === true ? 'asked' : false
  if (out.some((o) => outcomeFate(o) === 'refused')) return false
  return isSaved(out) ? true : 'asked'
}
/** As `saveAnswer`, and something was written: an edit of a record that is gone (an empty answer) is refused. */
export const storedAnswer = (out: readonly EditOutcome[] | null, state?: SendState): SaveAnswer => (out != null && out.length === 0 ? false : saveAnswer(out, state))

/** rd.json changed by `fn` (made when there is none yet – the defaults are never written unless you change something). */
export async function saveRd(fn: (raw: RawRecord) => RawRecord): Promise<EditOutcome[]> {
  return (await trySaveRd(fn)) ?? []
}

/** As `saveRd`, null when nothing could be sent. */
export function trySaveRd(fn: (raw: RawRecord) => RawRecord): Promise<EditOutcome[] | null> {
  return trySaveWith(() => {
    const before = rawRecord('rd.json')
    return [editOf('rd.json', before, fn(before ? { ...before } : { schema: 1 }))]
  })
}

/**
 * A change of a month's goals (D356) – the numbers (null: no goal) or the morning's step skipped – in its turn, made by
 * the main process from rd.json as it is then; null when nothing could be sent (the toast said why).
 */
export function trySaveGoals(month: string, patch: GoalsPatch): Promise<EditOutcome[] | null> {
  return inTurn(async () => {
    try {
      const out = await window.rd.setGoals(month, patch)
      await reloadData()
      const notice = editNotice(out)
      if (notice) toast(notice.text, notice.kind, 8000)
      return out
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
      return null
    }
  })
}

/** A record changed by `fn` from what it is in its turn (a record gone by then is not made again); null: not sent. */
export function tryUpdateRecord(rel: string, fn: (raw: RawRecord) => RawRecord | null, state?: SendState): Promise<EditOutcome[] | null> {
  return trySaveWith(() => {
    const before = rawRecord(rel)
    return before ? [editOf(rel, before, fn({ ...before }))] : []
  }, state)
}

/**
 * A record removed in its turn – after the edits sent before it – with what it was then (for „Cofnij”, never missing a
 * change still queued ahead of the removal); `saved` false: not removed (the toast said why) or gone already.
 */
export async function tryRemoveRecord(rel: string): Promise<{ saved: boolean; before: RawRecord | null }> {
  let before: RawRecord | null = null
  const out = await trySaveWith(() => {
    before = rawRecord(rel)
    return before ? [editOf(rel, before, null)] : []
  })
  return { saved: before != null && isSaved(out), before }
}

/** As `tryUpdateRecord`, [] when nothing could be sent. */
export async function updateRecord(rel: string, fn: (raw: RawRecord) => RawRecord | null): Promise<EditOutcome[]> {
  return (await tryUpdateRecord(rel, fn)) ?? []
}

/** A new person of the list (spec „Słowniki: … z „+ dodaj””); answers its id. */
export async function addPerson(name: string): Promise<string | null> {
  const n = name.trim().slice(0, 60)
  if (!n) return null
  const id = newId()
  await saveRd((raw) => ({ ...raw, people: [...(Array.isArray(raw.people) ? raw.people : []), { id, name: n, archived: false }] }))
  return id
}

/** One record changed from `before` to `after` (null: removed / new). */
export function saveRecord(rel: string, before: RawRecord | null, after: RawRecord | null): Promise<EditOutcome[]> {
  return saveEdits([editOf(rel, before, after)])
}

/** Actions written to a day's log (approval of the boundary, an exception, a check-in …). */
export async function logEvents(events: EventIn[]): Promise<boolean> {
  return (await logEventIds(events)) !== null
}

/** As `logEvents`, with the ids of the events written (for a „Cofnij” of them); null – not written (said). */
export async function logEventIds(events: EventIn[]): Promise<string[] | null> {
  writes++
  try {
    const ids = await window.rd.logEvents(events)
    await reloadData()
    return ids ?? []
  } catch (e) {
    toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    return null
  }
}
