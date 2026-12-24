// adapted from FI src/renderer/store/ui.ts @ de81f2b
/**
 * The main window's route and its messages (toasts). A deletion's message has „Cofnij” for 10 s (spec „Usuwanie”).
 */
import { create } from 'zustand'
import { classify, historyKey } from '@shared/data/paths'
import { errorToastMessage } from '@shared/errorToast'
import { CHECKIN_ROW, picksBack, picksWithout, QUEUE_ROW, type MorningPicks } from '@shared/engine/morningList'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import type { SearchKind, SearchRecord } from '@shared/search'
import { commitActiveField } from '../lib/commit'
import { mergedUndo, registerUndo, UNDO_DONE, UNDO_KEPT, undoRunning } from '../lib/undoStack'

export type Page = 'today' | 'calendar' | 'week' | 'stats' | 'requests' | 'templates' | 'routines' | 'room' | 'history' | 'settings'

/** The menu's order (D362; one place: a new screen is one word here, its label and its view in `App.tsx`). */
export const PAGES: Page[] = ['today', 'calendar', 'week', 'stats', 'requests', 'templates', 'routines', 'room', 'history', 'settings']

/** The screen a day of „Dziś” was opened from (D2, D563): the button „← Tydzień” / „← Kalendarz” there goes back to it. */
export type DayOrigin = 'week' | 'calendar'

/**
 * What the screens of periods remember for the time of the session (D2, UX8): the week of „Tydzień”, the middle day of „3 dni”, the first day of
 * „Agenda”, the month of the calendar. `null` – the current one (it goes on with the days: „Ten tydzień” sets it back).
 */
export interface ViewMemory {
  week: string | null
  anchor: string | null
  agenda: string | null
  month: string | null
}

export const NO_MEMORY: ViewMemory = { week: null, anchor: null, agenda: null, month: null }

/** What Enter in the search (Ctrl K) selects on the screen it opens (T653): taken once by that screen; kind command: do it there. */
export type SearchPick = { kind: Exclude<SearchKind, 'screen'> } & Pick<SearchRecord, 'id' | 'date' | 'parent'>

/**
 * The button of a message. „Cofnij” is a change of the window's stack (N23, `lib/undoStack`): the message registers it (`run` – the place's
 * undo; `redo` – it writes only edits of the window's queue, so it can be done again), unless `undoId` says which change of the stack it is
 * already (the stack's own message „Ponowiono: … · Cofnij”).
 */
export interface ToastAction {
  label: string
  run: () => unknown
  redo?: boolean
  undoId?: number
  /** The change of the stack the button acts on („Ponów”, „Ponowiono · Cofnij”): off while a step runs (`useUndoOff`). */
  stack?: number
  /** „Cofnij” of a line of the bar (its own click, with its own time): no change of the window's stack, and no longer than `ms` on the phone either (T6807). */
  bar?: true
}

/**
 * D1117: a button beside „Cofnij” that goes on with the change it tells („Resztę też o +30 min”; „Od dziś” of a setting changed from Ctrl K, D1124).
 * `run`: true – written as one change with the one told (its own line has the „Cofnij” of both); a text – why nothing was written; nothing – the save
 * said it. The message, the line and their „Cofnij” stay until it is written.
 */
export interface AlsoAction {
  label: string
  run: () => Promise<boolean | string | void>
}

export interface Toast {
  id: number
  text: string
  kind: 'info' | 'error' | 'success'
  action?: ToastAction
  /** D1117: the button before „Cofnij” (a change's message only); `going` – it runs: both buttons are off. */
  also?: AlsoAction
  going?: true
  /** The change of the window's stack its „Cofnij” is (the button runs it by the stack – `runUndo`). */
  undoId?: number
  /** How long it stays (ms); 0 – until it is closed (an error, UX18). */
  ms: number
  /** When it was shown (`performance.now()`, monotonic): a message of the same action is not taken away by its neighbour (`replacedBy`). */
  at: number
}

interface UiState {
  page: Page
  toasts: Toast[]
  /** The day the plan screen shows (null: today). */
  day: string | null
  /** A part of the screen to bring into view once (the bar's „Rytuał”, D318, or its „Pokaż ▸” – the ritual's sprawy, D1096; „pytania ▸” of „Jak się czujesz?” – the check-in, D1069). */
  focus: 'ritual' | 'ritualCases' | 'checkin' | null
  /** The move whose banner „Nie teraz” hid (D321): until the window starts again. */
  movedLater: string | null
  /**
   * D1108: your answers on the morning plan's list, with their day – written by „Zatwierdź” (`morningWrite`). They survive another screen and a fold of the
   * card; those written are gone (`spendMorning`), „Cofnij” brings them back (`returnMorning`); another day starts clean. `queue` – the open list „Sprawy do
   * planu”: what you changed against its own choice (D408); null – closed. `backAt` – when „Cofnij” brought answers back (`clearCheckin`).
   */
  morning: { date: string; picks: MorningPicks; queue: string[] | null; backAt?: number } | null
  /** The day whose first check-in „Pomiń” skipped here (B5, D563): until the day changes – it does not come back with a change of screen. */
  checkinSkipped: string | null
  /**
   * The answers of the check-in's questions not saved yet, with their day (B5, D563): they survive another screen; another day starts clean, a save clears them
   * (its „Cofnij” brings them back, D1108).
   * Null at a question you have not answered (D571: the form shows its answer beforehand there – „tak” after a short night).
   */
  checkinAnswers: { date: string; answers: ReadonlyArray<Answer | null> } | null
  /** The day whose morning rows of days not closed „Pomiń” hid here (B5, D563): until the day changes. */
  unclosedSkipped: string | null
  /** The new block not saved yet, with its day (D461: saved at its first committed field or when you leave it; Esc throws it away while untouched – `touched`: a field or a step changed, T1080) – it also survives going to another screen when the exchange for it is not answered (spec „Szkice”, A6-17). `ranged` – made from a range dragged over the axis: its length is yours (D662, T3098 – a change of its choice keeps it). */
  /** `plus` – made by „+ Blok” / Ctrl+N: on the phone it goes untouched when left (D845, T4641); a draft of „Więcej” of „Tydzień” or the month is saved. */
  blockDraft: { date: string; block: PlanBlock; intended: boolean; touched: boolean; ranged?: true; plus?: true } | null
  /** What the search selected for the screen it opened (null: nothing waits). */
  pick: SearchPick | null
  /** The screen of periods the day of „Dziś” was opened from (null: from the menu, the bar or the search outside them); it stays through the days of „Dziś”. */
  from: DayOrigin | null
  /** The periods of „Tydzień”, „3 dni”, „Agenda” and the calendar as you left them (the session's). */
  memory: ViewMemory
}

export const useUi = create<UiState>(() => ({ page: 'today', toasts: [], day: null, focus: null, movedLater: null, morning: null, checkinSkipped: null, checkinAnswers: null, unclosedSkipped: null, blockDraft: null, pick: null, from: null, memory: NO_MEMORY }))

type Morning = NonNullable<UiState['morning']>

/** Your answers on the morning plan's list of `date` (D1108) – none kept for that day: none yet. */
export const morningOf = (kept: UiState['morning'], date: string): Omit<Morning, 'date'> => (kept?.date === date ? kept : NO_MORNING)
const NO_MORNING: Omit<Morning, 'date'> = { picks: {}, queue: null }

const setMorning = (date: string, change: (now: Omit<Morning, 'date'>) => Partial<Morning>): void => {
  const now = morningOf(useUi.getState().morning, date)
  useUi.setState({ morning: { ...now, date, ...change(now) } })
}

/** An answer of the list changed – kept until the day changes, or it is written. */
export const setMorningPicks = (date: string, change: Partial<MorningPicks>): void => setMorning(date, ({ picks }) => ({ picks: { ...picks, ...change } }))

/** The answer of one row (D1108); null – as the card had it, no answer of yours. */
export const chooseMorning = (date: string, row: string, choice: string | null): void =>
  setMorning(date, ({ picks }) => {
    const { [row]: _was, ...rest } = picks.choice ?? {}
    return { picks: { ...picks, choice: choice == null ? rest : { ...rest, [row]: choice } } }
  })

/** The open list „Sprawy do planu” of `date` (null – closed). */
export const setMorningQueue = (date: string, queue: string[] | null): void => setMorning(date, () => ({ queue }))

/** Your answers on the list as they stand at the click „Zatwierdź” – what its „Cofnij” brings back (`returnMorning`). */
export interface MorningKept {
  picks: MorningPicks
  queue: string[] | null
  answers: ReadonlyArray<Answer | null> | null
}
export function keptMorning(date: string): MorningKept {
  const { morning, checkinAnswers } = useUi.getState()
  const { picks, queue } = morningOf(morning, date)
  return { picks, queue, answers: checkinAnswers?.date === date ? checkinAnswers.answers : null }
}

/** The answers of `rows` are written: a question that comes back that day has „bez zmian” chosen – never your answer of before (D1108). */
export function spendMorning(date: string, rows: readonly string[]): void {
  if (rows.includes(CHECKIN_ROW)) setCheckinAnswers(date, null)
  setMorning(date, ({ picks, queue }) => ({ picks: picksWithout(picks, rows), queue: rows.includes(QUEUE_ROW) ? null : queue }))
}

/** „Cofnij” took `rows` back: they stand on the list again with your answers of the click (`kept`); an answer you gave since stays. */
export function returnMorning(date: string, rows: readonly string[], kept: MorningKept): void {
  if (rows.includes(CHECKIN_ROW) && kept.answers && useUi.getState().checkinAnswers?.date !== date) setCheckinAnswers(date, kept.answers)
  setMorning(date, ({ picks, queue }) => ({ picks: picksBack(picks, kept.picks, rows), queue: queue ?? (rows.includes(QUEUE_ROW) ? kept.queue : null), backAt: Date.now() }))
}

/** „Pomiń” of the first check-in of `date` (B5, D563). */
export function skipCheckin(date: string): void {
  useUi.setState({ checkinSkipped: date })
}

/** The check-in's answers of `date` as they stand (null: nothing to keep – a save, or the draft of another day is replaced at the first answer). */
export function setCheckinAnswers(date: string, answers: ReadonlyArray<Answer | null> | null): void {
  if (answers) useUi.setState({ checkinAnswers: { date, answers } })
  else if (useUi.getState().checkinAnswers?.date === date) useUi.setState({ checkinAnswers: null })
}

/**
 * The day has its check-in, made `at` (the bar's, another device's): its answers here are done with – were it ever back (a check-in undone), its row comes
 * clean. But not those „Cofnij” brought back after it (`returnMorning`): the day read before that „Cofnij” may still show the check-in it took back.
 */
export function clearCheckin(date: string, at: number): void {
  const { picks, backAt } = morningOf(useUi.getState().morning, date)
  if (backAt != null && at <= backAt) return
  setCheckinAnswers(date, null)
  if (picks.choice?.[CHECKIN_ROW] != null || picks.fewer) setMorningPicks(date, picksWithout(picks, [CHECKIN_ROW]))
}

/** „Pomiń” of the morning rows of days not closed, on `date` – the logical day it is today (B5, D563). */
export function skipUnclosed(date: string): void {
  useUi.setState({ unclosedSkipped: date })
}

/**
 * The day's new block (null: none) – clearing touches only that day's draft. `intended` (D461, T1045): made on purpose – a range
 * dragged over the axis, „+ Blok”, Ctrl+N, „Więcej” of „Tydzień”: it is saved when left even untouched; one from a bare click of the
 * axis is thrown away then (a changed field saves it at once, so a draft that is left is untouched, but for the steps).
 */
export function setBlockDraft(date: string, block: PlanBlock | null, intended = false, ranged = false, plus = false): void {
  if (block) useUi.setState({ blockDraft: { date, block, intended, touched: false, ...(ranged ? { ranged: true as const } : {}), ...(plus ? { plus: true as const } : {}) } })
  else if (useUi.getState().blockDraft?.date === date) useUi.setState({ blockDraft: null })
}

/**
 * The day's draft of block `id` saved (the plan has its block): that draft goes – only it, as the store holds it now. The day's
 * effect that calls this may run late, with the draft of the render before: a new one made meanwhile (Ctrl+N right after) stays.
 */
export function dropSavedDraft(date: string, id: string): void {
  const d = useUi.getState().blockDraft
  if (d?.date === date && d.block.id === id) useUi.setState({ blockDraft: null })
}

/**
 * What leaving the screen or the day does to a new block not saved yet (D461): the screen with a new block (the plan of „Dziś”, the small
 * window of „Tydzień”) hands in its save (the block is written as it stands, like when you click elsewhere), the change of view
 * calls them all first – the view changes at once, the save goes on with what the screen knew. The answer takes the hand-in away.
 */
const leaveDrafts = new Set<() => void>()

export function onLeaveBlockDraft(fn: () => void): () => void {
  leaveDrafts.add(fn)
  return () => void leaveDrafts.delete(fn)
}

function leaveBlockDrafts(): void {
  for (const fn of [...leaveDrafts]) fn()
}

/**
 * A field of the day's new block changed (the latest draft, never one read at the render before) – a draft touched is intended, and
 * touched (Esc no longer throws it away, T1080) unless the change is empty (leaving saves the draft as it stands).
 */
export function patchBlockDraft(date: string, patch: Partial<PlanBlock>): void {
  const d = useUi.getState().blockDraft
  // The rest of the draft stays (`ranged` – D662, przegląd 3).
  if (d?.date === date) useUi.setState({ blockDraft: { ...d, block: { ...d.block, ...patch }, intended: true, touched: d.touched || Object.keys(patch).length > 0 } })
}

export function setMovedLater(key: string): void {
  useUi.setState({ movedLater: key })
}

/** Remembers a period of a screen (`null` – the current one again). */
export function setMemory(patch: Partial<ViewMemory>): void {
  useUi.setState((s) => ({ memory: { ...s.memory, ...patch } }))
}

/**
 * Where a day of „Dziś” opened now comes from (D2): the screen of periods it is opened on; from „Dziś” itself it stays what it was (the arrows
 * and „Dziś” of its heading); from any other place – nowhere. Other screens have no origin. `here` false – the call is not from the screen
 * (the search, Ctrl K): no way back is offered for a jump from another screen.
 */
function originOf(target: Page, here: boolean): DayOrigin | null {
  if (target !== 'today') return null
  const { page, from } = useUi.getState()
  // On „Dziś” itself the way back stays whoever asks (the search too); `here` false only keeps a jump from another screen from offering one.
  if (page === 'today') return from
  return here && (page === 'week' || page === 'calendar') ? page : null
}

/** Every change of view first commits the active field (spec „Zatwierdzanie przed przejściem”). */
export function navigate(page: Page): void {
  commitActiveField()
  leaveBlockDrafts()
  useUi.setState({ page, pick: null, from: null })
}

/** Today's ritual brought into view (the bar's „Rytuał”, D318). */
export function openRitual(): void {
  commitActiveField()
  leaveBlockDrafts()
  useUi.setState({ page: 'today', day: null, focus: 'ritual', pick: null, from: null })
}

/** The bar's „Pokaż ▸” of „Niezrobione z „Dziś”: N” (D1096): the same card, unfolded on its sprawy (the card takes `focus`, the screen brings them into view). */
export function openRitualCases(): void {
  openRitual()
  useUi.setState({ focus: 'ritualCases' })
}

/**
 * The bar's „pytania ▸” of „Jak się czujesz?” (D1069): „Dziś” with the morning plan's check-in in view and unfolded to its questions (the card takes
 * `focus` – it opens on the check-in's step; the screen brings it into view).
 */
export function openCheckin(): void {
  commitActiveField()
  leaveBlockDrafts()
  useUi.setState({ page: 'today', day: null, focus: 'checkin', pick: null, from: null })
}

/** The plan of a day (a click in the calendar opens it, D295); null: today. Commits the active field first. */
export function openDay(day: string | null, here = true): void {
  commitActiveField()
  leaveBlockDrafts()
  useUi.setState({ page: 'today', day, pick: null, from: originOf('today', here) })
}

/** The search's Enter (T653): the screen (and the day of „Dziś”) with what to select there; a hand-made move drops it. */
export function openPick(target: { page: Page; day?: string | null }, pick: SearchPick, here = true): void {
  commitActiveField()
  leaveBlockDrafts()
  useUi.setState({ page: target.page, ...(target.day !== undefined ? { day: target.day } : {}), pick, from: originOf(target.page, here) })
}

/** The key of a record in „Historia” (`kind/id`, as the list there has it) for the file `rel`; null – not a record with a history (a folder, a log). */
export function historyKeyOfRel(rel: string): string | null {
  const c = classify(rel)
  if (!c || c.conflict || c.kind === 'log' || c.kind === 'presence' || c.kind === 'grades') return null
  const k = historyKey(c)
  return `${k.kind}/${k.id}`
}

/** „Historia” of one record (the file `rel`): the screen with that record chosen – used once, as a pick of the search (UX3, A9). */
export function openHistoryOf(rel: string): void {
  const id = historyKeyOfRel(rel)
  if (id) openPick({ page: 'history' }, { kind: 'history', id })
}

/** The waiting pick if accept takes it – and it is gone then, so it is used once. */
export function takePick(accept: (p: SearchPick) => boolean): SearchPick | null {
  const p = useUi.getState().pick
  if (!p || !accept(p)) return null
  useUi.setState({ pick: null })
  return p
}

/**
 * The waiting pick the screen takes (`accept`), when what it points at is there (`found`). One that points at nothing – a record
 * gone meanwhile – is dropped with `missing` said, never left waiting to fire after a later sync (T653).
 */
export function takeFoundPick(accept: (p: SearchPick) => boolean, found: (p: SearchPick) => boolean, missing: string): SearchPick | null {
  const p = takePick(accept)
  if (!p) return null
  if (found(p)) return p
  toast(missing)
  return null
}

let nextToast = 1
const timers = new Map<number, ReturnType<typeof setTimeout>>()

export function closeToast(id: number): void {
  clearTimeout(timers.get(id))
  timers.delete(id)
  useUi.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}

/** The most messages standing at once. */
const TOASTS_MAX = 4

/** T5203: the same words of a red toast reach main.log at most once in this time (ms). */
const ERROR_TRACE_MS = 1000
/** When each words of a red toast were said to the console last. */
const errorTraced = new Map<string, number>()

/**
 * T5203: a red toast said to the window's console with its mark and the screen – the main process writes it to main.log (`errorToastLine`);
 * the words masked (T5208, `errorToastMessage`). The monotonic clock: a wall clock put back an hour would keep the trace quiet that long.
 */
function traceError(text: string): void {
  const now = performance.now()
  const last = errorTraced.get(text)
  if (last != null && now - last < ERROR_TRACE_MS) return
  if (errorTraced.size > 50) for (const [k, at] of errorTraced) if (now - at >= ERROR_TRACE_MS) errorTraced.delete(k)
  errorTraced.set(text, now)
  console.warn(errorToastMessage(useUi.getState().page, text))
}

/** An error without an action stays until „×” closes it (UX18); `ms` 0. */
const pinned = (t: Pick<Toast, 'kind' | 'ms' | 'action'>): boolean => t.kind === 'error' && t.ms === 0 && !t.action
/** What the limit may take away: an ordinary message without an action – never an error that stays (only „×” closes it) nor a „Cofnij” (it has its 10 s). */
const droppable = (t: Toast): boolean => !t.action && !pinned(t)

/** A message with „Cofnij” of a change (a red one with „Cofnij” is the retry of a step, not a change – D976 leaves it). */
const isUndoToast = (action: Toast['action'] | undefined, kind: Toast['kind']): boolean => action?.label === 'Cofnij' && kind !== 'error'
/** T5324: messages shown within this time (ms) are of one action (a warning and the „Cofnij” of the same save) – they stay together. */
export const SAME_ACTION_MS = 1000
/**
 * D976: what a new message takes the place of. A new „Cofnij” – the „Cofnij” standing (always); on the phone (one message at a time) a new
 * „Cofnij” or a new ordinary message (no button, not red) also takes an ordinary message without a button – but never one of the same action
 * (younger than `SAME_ACTION_MS`: the warning D701 said just before the „Cofnij”), a red error that waits for „×”, nor a „Cofnij” (an ordinary
 * message does not take a change's button away).
 */
function replacedBy(add: { action?: Toast['action']; kind: Toast['kind'] }, t: Toast, now: number): boolean {
  const undo = isUndoToast(add.action, add.kind)
  if (undo && isUndoToast(t.action, t.kind)) return true
  if (!onPhone() || !(undo || (!add.action && add.kind !== 'error'))) return false
  return t.kind !== 'error' && droppable(t) && now - t.at >= SAME_ACTION_MS
}

/**
 * A message. An identical one standing (the same text and kind, F7) is not shown twice: it stays and its time starts again. One with
 * an action („Cofnij”) is never merged – two operations with the same words each keep their own `run`. An error without an action
 * (UX18, D565 P26) has no time: it stays until „×” closes it, whatever `ms` says (the argument only keeps the callers as they are); an
 * error with an action keeps its time (the window of the „Cofnij”). A refused value of a field is no message of the corner (D959): its
 * words stand under the field only. One message at a time (D976, `replacedBy`). The limit `TOASTS_MAX` is for
 * ordinary messages without an action: past it the oldest of them goes; an error that stays and a message with an action are never dropped
 * (the stack is longer then, for a while).
 */
export function toast(text: string, kind: Toast['kind'] = 'info', ms = 5000, action?: Toast['action'], also?: AlsoAction): number {
  if (kind === 'error') traceError(text)
  return showToast(text, kind, ms, action, false, also)
}

/**
 * A red toast whose words name things without quotes – blocks by their names, a folder by its path: its trace in main.log says `trace`
 * instead (masked as any, T5208), the toast itself `text`. Otherwise `toast(text, 'error', ms)`.
 */
export function tracedToast(text: string, trace: string, ms = 5000): number {
  traceError(trace)
  return showToast(text, 'error', ms)
}

/**
 * T5325 (D981): the refusal of a field said as the commit of a closing of its window refuses it (`sayRefusedWhileClosing`, `lib/closing`) – D959 puts
 * the words under the field, which goes with the window: the same words once as a red message with a time (6 s), not one that waits for „×” – nothing
 * the person could still act on stays.
 */
export function goneFieldToast(text: string, ms = 6000): number {
  traceError(text)
  return showToast(text, 'error', ms, undefined, true)
}

/** `toast` without its trace. `timed` – a red message without a button that has its time anyway (`goneFieldToast`). */
function showToast(text: string, kind: Toast['kind'], ms: number, action?: Toast['action'], timed = false, also?: AlsoAction): number {
  const same = action ? undefined : useUi.getState().toasts.find((t) => t.text === text && t.kind === kind && !t.action)
  const keeps = (kind === 'error' && !action && !timed) || (same != null && pinned(same))
  const id = same?.id ?? nextToast++
  // The phone keeps a „Cofnij” longer (D862, T4600): a finger needs more time than a mouse.
  if (action?.label === 'Cofnij' && !action.bar && ms > 0 && onPhone()) ms = Math.max(ms, UNDO_PHONE_MS)
  const time = keeps ? 0 : ms
  clearTimeout(timers.get(id))
  timers.delete(id)
  // An identical message shown again is of the action that shows it now: its age starts again (`at`) – the „Cofnij” of this action does not take it away;
  // and, as a new one, it takes the place of the others (on the phone one message at a time – `replacedBy`).
  if (same) {
    const now = performance.now()
    const standing = useUi.getState().toasts
    const rest = standing.filter((t) => t.id === id || !replacedBy({ action, kind }, t, now))
    for (const t of standing) {
      if (rest.includes(t)) continue
      clearTimeout(timers.get(t.id))
      timers.delete(t.id)
    }
    useUi.setState({ toasts: rest.map((t) => (t.id === id ? { ...t, ms: time, at: now } : t)) })
  } else {
    // An error with „Cofnij” (an undo that could not read a file – „Spróbuj za chwilę”) is the change of the step that shows it, never a new one –
    // also outside a step (T2820, T2847): its button runs the change the stack keeps, or nothing.
    const undoId = action?.label === 'Cofnij' && !action.bar ? (action.undoId ?? (kind === 'error' ? (undoRunning() ?? undefined) : undoOf(id, text, action))) : undefined
    // D976: one message at a time. A new „Cofnij” takes the place of the „Cofnij” standing (its change stays on the window's stack: Ctrl+Z, „⋯ → Cofnij
    // ostatnią zmianę”); on the phone a new „Cofnij” or a new ordinary message (no button, not red) takes the ordinary messages without a button too –
    // but those younger than `SAME_ACTION_MS` stay (they are of the same action: the warning D701 said just before the „Cofnij”). A red error that
    // waits for „×” (`pinned`), an error with „Cofnij” (the retry of a step) and, for an ordinary message, a „Cofnij” stay – nothing the person has not read is taken away.
    const standing = useUi.getState().toasts
    const now = performance.now()
    const all = standing.filter((t) => !replacedBy({ action, kind }, t, now))
    for (const t of standing) {
      if (all.includes(t)) continue
      clearTimeout(timers.get(t.id))
      timers.delete(t.id)
    }
    for (let out = all.findIndex(droppable); all.length >= TOASTS_MAX && out >= 0; out = all.findIndex(droppable)) {
      const [gone] = all.splice(out, 1)
      clearTimeout(timers.get(gone!.id))
      timers.delete(gone!.id)
    }
    useUi.setState({ toasts: [...all, { id, text, kind, ms: time, at: now, action, ...(also ? { also } : {}), ...(undoId != null ? { undoId } : {}) }] })
  }
  if (!keeps)
    timers.set(
      id,
      setTimeout(() => closeToast(id), ms)
    )
  return id
}

/**
 * The change of the message `id` on the window's stack (N23): its undo – what a click did before the stack: the message goes, the place's
 * undo runs (its promise waited for; `UNDO_KEPT` – not taken back, the change stays; `UNDO_DONE` – taken back by writes of its own; any other
 * answer is the place's own).
 */
function undoOf(id: number, text: string, action: ToastAction): number {
  return registerUndo({
    text,
    redo: action.redo,
    undo: async () => {
      // D1117: its other button is writing – the change goes into the one it makes.
      if (useUi.getState().toasts.some((t) => t.id === id && t.going)) return UNDO_KEPT
      closeToast(id)
      const answer = await action.run()
      return answer === UNDO_KEPT || answer === UNDO_DONE ? answer : undefined
    }
  })
}

/** How long a deletion can be undone (spec „Usuwanie”). */
export const UNDO_MS = 10_000
/** The same on the phone (D862, T4600): 20 s – the main window of the phone has `html[data-phone]` (`PhoneApp.mount`). */
export const UNDO_PHONE_MS = 20_000
export const onPhone = (): boolean => typeof document !== 'undefined' && document.documentElement?.dataset?.phone !== undefined

/**
 * A deletion done: its message with „Cofnij” for 10 s – and the change on the window's stack (Ctrl+Z, N23). `redo` – its undo writes only edits
 * of the window's queue, started at once (or returns its promise): once taken back, Ctrl+Y can do it again. `also` – the button before „Cofnij” (D1117).
 */
export function undoToast(text: string, undo: () => unknown, opts: { redo?: boolean; also?: AlsoAction } = {}): number {
  return toast(text, 'info', UNDO_MS, { label: 'Cofnij', run: undo, ...(opts.redo ? { redo: true } : {}) }, opts.also)
}

/** The text said when the second button of a message or a line fails (it threw). */
export const ACT_FAILED_TEXT = 'Nie udało się zapisać zmiany'

/** D1117: `also` run, what it did not write said; true – written: what told the change before gives way to the line of both. */
export async function ranAlso(also: AlsoAction): Promise<boolean> {
  try {
    const r = await also.run()
    if (typeof r === 'string') toast(r)
    return r === true
  } catch {
    toast(ACT_FAILED_TEXT, 'error')
    return false
  }
}

/** The button before „Cofnij” of the message `id` pressed (D1117): written – the message and its change of the stack go; not – both stay for a whole term. */
export async function alsoToast(id: number): Promise<void> {
  const t = useUi.getState().toasts.find((x) => x.id === id)
  if (!t?.also || t.going) return
  const put = (going: boolean) => useUi.setState((s) => ({ toasts: s.toasts.map((x) => (x.id === id ? { ...x, going: going ? true : undefined } : x)) }))
  clearTimeout(timers.get(id))
  timers.delete(id)
  put(true)
  const done = await ranAlso(t.also)
  if (done) {
    mergedUndo(t.undoId)
    return closeToast(id)
  }
  put(false)
  if (useUi.getState().toasts.some((x) => x.id === id)) timers.set(id, setTimeout(() => closeToast(id), t.ms))
}
