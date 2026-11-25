/**
 * What the window's stack of „Cofnij” does (N23, D635–D639; the stack – `lib/undoStack.ts`). Ctrl+Z (`undoLast`) and a button of a change
 * (`runUndo`) run the place's own undo – the very code its button ran before the stack – and watch what it sends (`captureWrites`): a change
 * taken back whose undo wrote only edits of the window's queue, all of them saved, can be done again – Ctrl+Y / Ctrl+Shift+Z (`redoLast`) or
 * „Ponów” of the message take back exactly the entries the undo sent (`stepBack`), only while each file still stands as the undo left it,
 * the logs of its days (up to today) are as they were and the logical day is the same; else nothing is written and the message says so (the
 * change leaves the stack). A change done again is on the stack again and is taken back over the entries of the redo the same way. One step
 * at a time (T2825): while it runs the keys do nothing and the stack's buttons are off (`useUndoLock`); it starts at once, so a click does
 * what it did before the stack.
 */
import { classify } from '@shared/data/paths'
import { isPassive } from '@shared/engine/facts'
import type { AnyEvent } from '@shared/model/events'
import {
  dropped,
  EMPTY_STACK,
  nextUndoId,
  onUndoDropped,
  putDone,
  putRedone,
  putUndone,
  resetUndoStack,
  setUndoRunning,
  stepBack,
  takeDone,
  takeUndone,
  UNDO_DONE,
  UNDO_KEPT,
  undoGeneration,
  undoId,
  undoLabel,
  useUndoLock,
  useUndoStack,
  type UndoEntry,
  type UndoState
} from '../lib/undoStack'
import { useAllDayLines, dropAllDayLine } from './allDayLine'
import { BROKEN_FILE_TEXT, brokenRels, captureWrites, isSaved, recordsNow, trySaveWith, useData, writesStarted, type WriteCapture } from './data'
import { clearGroupLine, useGroupLine, type GroupView } from './groupLine'
import { closeToast, toast, UNDO_MS, useUi, type ToastAction } from './ui'
import { clearWeekPush, useWeekPush } from './weekPush'

/** A redo whose files, days or logs changed since the undo (here or on another computer): nothing is written. */
export const REDO_CHANGED_TEXT = 'Nie ponowiono – od cofnięcia to się zmieniło; zostaje tak, jak jest teraz.'
/** A change done again whose files changed since: nothing is written. */
export const UNDO_CHANGED_TEXT = 'Nie cofnięto – od ponowienia to się zmieniło; zostaje tak, jak jest teraz.'
/** A file or a log of the step cannot be read now: nothing is written, the step stays to be tried again. */
export const STEP_UNREADABLE_TEXT = 'plik tej zmiany jest teraz nieczytelny. Spróbuj za chwilę.'

/** What going back over the entries came to (`broken` – a file of it is broken: never written over, the change leaves the stack). */
type Fate = 'done' | 'changed' | 'broken' | 'unreadable' | 'failed'

/** The logical day of the window (empty – no folder open). */
const todayNow = (): string => useData.getState().view?.today ?? ''

/**
 * The events of a day's log a step must find as it left them: every kind the timer's facts are made of (not `isPassive`, T2828) but the
 * foreground's minutes (`block.fg` – they come every minute while a block runs and change no plan).
 */
const counts = (x: unknown): boolean => typeof x === 'object' && x != null && typeof (x as { k?: unknown }).k === 'string' && (x as { k: string }).k !== 'block.fg' && !isPassive(x as AnyEvent)

/** A day's log as a sign: its events that count (`counts`); null – not readable whole now. */
async function logSign(date: string): Promise<string | null> {
  try {
    const d = await window.rd.dayData(date)
    return d.complete ? String(d.events.filter(counts).length) : null
  } catch {
    return null
  }
}

/**
 * The logs of the days the step wrote, up to today (a day to come has no log yet), as the step left them, and the day it ended in – what a
 * later step must find the same (T2821). Null – a log not readable now: the step is not offered again (T2835, replaces T2829).
 */
async function stepLogs(sends: ReadonlyArray<readonly { rel: string }[]>): Promise<{ logs: Record<string, string>; today: string } | null> {
  const today = todayNow()
  const dates = new Set<string>()
  for (const e of sends.flat()) {
    const c = classify(e.rel)
    if (c?.kind === 'day' && c.date && today && c.date <= today) dates.add(c.date)
  }
  const logs: Record<string, string> = {}
  for (const d of [...dates].sort()) {
    const sign = await logSign(d)
    if (sign == null) return null
    logs[d] = sign
  }
  return { logs, today }
}

/**
 * The entries of the last step of `e` taken back – in one save, all or none: another logical day, a log of its days changed (a block started
 * since), a file that does not stand as the step left it – nothing written (`changed`); a file or a log not readable now – nothing written
 * (`unreadable`). The save starts synchronously (the step's capture takes it).
 */
function goBack(e: UndoEntry, redo: boolean): Promise<Fate> {
  let fate: Fate = 'done'
  const sends = e.sends ?? []
  const saved = trySaveWith(async () => {
    if (todayNow() !== (e.today ?? '')) {
      fate = 'changed'
      return []
    }
    for (const [d, sign] of Object.entries(e.logs ?? {})) {
      const now = await logSign(d)
      if (now == null || now !== sign) {
        fate = now == null ? 'unreadable' : 'changed'
        return []
      }
    }
    const rels = [...new Set(sends.flat().map((x) => x.rel))]
    // A file the view has as broken: never written over – the step leaves the stack with the word (T2837, T2844); one not readable now is left
    // out by `recordsNow` – `unreadable`, the change stays.
    if (brokenRels(rels).length) {
      fate = 'broken'
      return []
    }
    const back = stepBack(sends, await recordsNow(rels))
    if (back === 'changed' || back === 'unreadable') {
      fate = back
      return []
    }
    return back
  })
  return saved.then((out) => {
    if (fate === 'changed') toast(redo ? REDO_CHANGED_TEXT : UNDO_CHANGED_TEXT, 'info', 6000)
    else if (fate === 'broken') toast(BROKEN_FILE_TEXT, 'error', 8000)
    else if (fate === 'unreadable') toast(`${redo ? 'Nie ponowiono' : 'Nie cofnięto'} – ${STEP_UNREADABLE_TEXT}`, 'error', 6000)
    else if (!isSaved(out)) return 'failed'
    return fate
  })
}

/** Its message of the stack („Cofnięto · Ponów”, „Ponowiono · Cofnij”) goes when the change moves on. */
function closeOffer(e: UndoEntry): void {
  if (e.toast != null) closeToast(e.toast)
}

/** The messages of an error with „Cofnij” of the change `id` (a try that could not read a file): they go when it is tried again or leaves (T2845). */
function closeRetries(id: number): void {
  for (const t of useUi.getState().toasts) if (t.kind === 'error' && t.undoId === id) closeToast(t.id)
}

let lastSaid: number | null = null

/** A message of the stack: one at a time – the one before goes (what it offered is still Ctrl+Z / Ctrl+Y away). */
function say(text: string, ms: number, action?: ToastAction): number {
  if (lastSaid != null) closeToast(lastSaid)
  lastSaid = toast(text, 'info', ms, action)
  return lastSaid
}

/** The changes that left the stack (the oldest past the limit, what could be done again after a new change): their offers go. */
onUndoDropped((gone) => gone.forEach(closeOffer))

/** The stack changed by `fn`; changes it drops (past the limit) take their messages with them. */
function setStack(fn: (s: UndoState) => UndoState): void {
  const before = useUndoStack.getState()
  const after = fn(before)
  useUndoStack.setState(after)
  dropped(before, after)
}

/** The data folder's epoch: another folder opened – a step of the one before writes nothing more on the stack (T2822). */
let epoch = 0

/**
 * The stack gone – another data folder is open: its changes are not the files of this one (T2822). Their messages and the lines of the window
 * go, their buttons are off for good (`useUndoLock.since`).
 */
export function clearUndo(): void {
  epoch++
  const before = useUndoStack.getState()
  resetUndoStack()
  dropped(before, EMPTY_STACK)
  if (lastSaid != null) closeToast(lastSaid)
  lastSaid = null
  useUndoLock.setState({ since: nextUndoId() })
  for (const t of useUi.getState().toasts) if (t.undoId != null || t.action?.stack != null) closeToast(t.id)
  for (const view of Object.keys(useGroupLine.getState().lines) as GroupView[]) clearGroupLine(view)
  const push = useWeekPush.getState().line
  if (push) clearWeekPush(push.seq)
  for (const l of useAllDayLines.getState().lines) dropAllDayLine(l.seq)
}

let folder: string | undefined
useData.subscribe((s) => {
  const f = s.view?.folder
  if (f == null) return
  if (folder != null && f !== folder) clearUndo()
  folder = f
})

/** The change whose step runs now (taken off the stack): its button does nothing meanwhile. */
const active = new Set<number>()
let current: Promise<void> = Promise.resolve()

/** The saves a step started, ended (whatever became of them). */
const settled = (cap: WriteCapture) => Promise.allSettled(cap.jobs)

/** The step of `e` (taken off the stack), at once: the stack locked until it ends (T2825). */
function begin(e: UndoEntry, job: () => Promise<void>): void {
  active.add(e.id)
  useUndoLock.setState({ busy: true })
  current = job()
    .catch(() => undefined)
    .finally(() => {
      active.delete(e.id)
      useUndoLock.setState({ busy: false })
    })
}

/**
 * A change taken back: the place's undo (or, after a redo, the redo's entries gone back over), its writes watched. Not taken back – the undo
 * threw, says part of it is still to be done (`UNDO_KEPT`), a save of it never reached the queue, a file not readable now – back on the stack
 * (not done again, when part of it was written); an edit refused, met a question or its result unknown – off the stack (T2827); taken back
 * only when its own saves wrote it, all saved, or the place says so (`UNDO_DONE` – by writes of its own: then never done again, T2826);
 * nothing of that – off the stack without a word of the stack (the place said why). It can be done again when the undo wrote only its own saved
 * edits of the queue and no new change came meanwhile. `byKey` – the key, not the button: the message „Cofnięto: … · Ponów” says what was taken
 * back (its line may be gone). A step of a folder that is no longer open writes nothing on the stack.
 */
async function undoStep(e: UndoEntry, byKey: boolean): Promise<void> {
  closeOffer(e)
  closeRetries(e.id)
  const start = writesStarted()
  const gen = undoGeneration()
  const ep = epoch
  let cap: WriteCapture | null = null
  let answer: unknown
  let threw = false
  setUndoRunning(e.id)
  try {
    const run = captureWrites(() => (e.undo ? e.undo() : goBack(e, false)))
    cap = run.capture
    answer = await run.result
  } catch {
    // The place's undo threw (it said why, or `undoGroupLine` did): the change stays to be tried again.
    threw = true
  } finally {
    if (cap) await settled(cap)
    setUndoRunning(null)
  }
  if (ep !== epoch) return
  const sent = cap?.sent ?? 0
  const kept = !cap?.failed && (threw || !cap || cap.notSent || (e.undo ? answer === UNDO_KEPT : answer === 'unreadable'))
  if (kept) {
    // Part of it written now: what a later undo writes is not all of the change – it is not done again.
    const redo = e.redo && sent === 0
    setStack((s) => putDone(s, { ...e, redo, toast: undefined }))
    return
  }
  // Off the stack from here on: its messages of an error with „Cofnij” go with it.
  closeRetries(e.id)
  // An edit refused, met a question or its result unknown: off the stack, whatever the place answered (the banner asks, T2841).
  if (!cap || cap.failed) return
  const own = sent > 0 && cap.sends.length > 0
  if (!own && answer !== UNDO_DONE) return
  const label = `Cofnięto: ${undoLabel(e.text)}`
  const others = writesStarted() - start - cap.jobs.length
  const again = own && answer !== UNDO_DONE && (e.undo ? e.redo && others === 0 : true) && gen === undoGeneration()
  if (!again) {
    if (byKey) say(label, 6000)
    return
  }
  const logs = await stepLogs(cap.sends)
  if (ep !== epoch) return
  // A new change meanwhile, or a log of its days not readable now: taken back, not offered again (T2819, T2835).
  if (gen !== undoGeneration() || !logs) {
    if (byKey) say(label, 6000)
    return
  }
  const id = e.id
  const sends = cap.sends
  const offer = byKey ? say(label, UNDO_MS, { label: 'Ponów', run: () => void runRedo(id), stack: id }) : undefined
  setStack((s) => putUndone(s, { id, text: e.text, at: e.at, redo: true, sends, ...logs, toast: offer }))
}

/**
 * A change taken back done again: the undo's entries taken back while their files, days and logs stand as the undo left them. Done – on top
 * of the stack again (the message „Ponowiono: … · Cofnij” takes it back); changed since, refused or met a question – off the stack; a file or a
 * log not readable now – it stays to be done again.
 */
async function redoStep(e: UndoEntry): Promise<void> {
  closeOffer(e)
  closeRetries(e.id)
  const ep = epoch
  const run = captureWrites(() => goBack(e, true))
  const fate = await run.result
  await settled(run.capture)
  if (ep !== epoch) return
  const cap = run.capture
  if (fate === 'unreadable' || cap.notSent) {
    setStack((s) => putUndone(s, { ...e, toast: undefined }))
    return
  }
  if (fate !== 'done' || cap.failed || !cap.sends.length) return
  const logs = await stepLogs(cap.sends)
  if (ep !== epoch) return
  const label = `Ponowiono: ${undoLabel(e.text)}`
  // A log of its days not readable now: done again, not offered to take back (T2835).
  if (!logs) return void say(label, 6000)
  const id = undoId()
  const sends = cap.sends
  const offer = say(label, UNDO_MS, { label: 'Cofnij', run: () => void runUndo(id), undoId: id, stack: id })
  setStack((s) => putRedone(s, { id, text: e.text, at: Date.now(), redo: true, sends, ...logs, toast: offer }))
}

const busy = (): boolean => useUndoLock.getState().busy

/** Ctrl+Z: the newest change not taken back, taken back. True – the key is the stack's (also while a step runs: then it does nothing). */
export function undoLast(): boolean {
  if (busy()) return true
  const t = takeDone(useUndoStack.getState())
  if (!t) return false
  useUndoStack.setState(t.state)
  begin(t.entry, () => undoStep(t.entry, true))
  return true
}

/** Ctrl+Y / Ctrl+Shift+Z: the change taken back last, done again. True – the key is the stack's (a step running – nothing). */
export function redoLast(): boolean {
  if (busy()) return true
  const t = takeUndone(useUndoStack.getState())
  if (!t) return false
  useUndoStack.setState(t.state)
  begin(t.entry, () => redoStep(t.entry))
  return true
}

/** Whether Ctrl+Z / Ctrl+Y is the stack's: a change to take, or a step running (the key is taken and does nothing). */
export const canUndo = (): boolean => busy() || useUndoStack.getState().done.length > 0
export const canRedo = (): boolean => busy() || useUndoStack.getState().undone.length > 0

/**
 * The button „Cofnij” of the change `id` (its message, its line): the same step as Ctrl+Z, without its message (the button's line or message
 * is the answer). True – the stack's: started, or nothing to do (a step runs, it is taken back already, it is of another folder). False – the
 * stack no longer has it (past `UNDO_MAX`): the caller runs the place's undo as it is.
 */
export function runUndo(id: number): boolean {
  if (busy() || active.has(id) || id < useUndoLock.getState().since) return true
  const t = takeDone(useUndoStack.getState(), id)
  if (!t) return useUndoStack.getState().undone.some((e) => e.id === id)
  useUndoStack.setState(t.state)
  begin(t.entry, () => undoStep(t.entry, false))
  return true
}

/** „Ponów” of the message „Cofnięto: …”: that change done again (nothing, when it can no longer be or a step runs). */
export function runRedo(id: number): void {
  if (busy()) return
  const t = takeUndone(useUndoStack.getState(), id)
  if (!t) return
  useUndoStack.setState(t.state)
  begin(t.entry, () => redoStep(t.entry))
}

/** For the tests: the step running now ended. */
export const undoSettled = (): Promise<void> => current
