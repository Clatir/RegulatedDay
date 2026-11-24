/**
 * What the window's stack of „Cofnij” does (N23, D635–D639; the stack – `lib/undoStack.ts`). Ctrl+Z (`undoLast`) and a button of a change
 * (`runUndo`) run the place's own undo – the very code its button ran before the stack – and watch what it sends (`captureWrites`): a change
 * taken back whose undo wrote only edits of the window's queue, all of them saved, can be done again – Ctrl+Y / Ctrl+Shift+Z (`redoLast`) or
 * „Ponów” of the message take back exactly the entries the undo sent (`stepBack`), only while each file still stands as the undo left it,
 * the logs of its days (up to today) are as they were and the logical day is the same; else nothing is written and the message says so (the
 * change leaves the stack). A change done again is on the stack again and is taken back over the entries of the redo the same way. One step
 * at a time: the first starts at once (a click does what it did before the stack), a key pressed while one runs waits for it and takes the
 * change the stack has then.
 */
import { classify } from '@shared/data/paths'
import {
  dropped,
  EMPTY_STACK,
  onUndoDropped,
  putDone,
  putRedone,
  putUndone,
  resetUndoStack,
  setUndoRunning,
  stepBack,
  takeDone,
  takeUndone,
  UNDO_KEPT,
  undoGeneration,
  undoId,
  undoLabel,
  useUndoStack,
  type UndoEntry,
  type UndoState
} from '../lib/undoStack'
import { captureWrites, isSaved, recordsNow, trySaveWith, useData, writesStarted, type WriteCapture } from './data'
import { closeToast, toast, UNDO_MS, type ToastAction } from './ui'

/** A redo whose files, days or logs changed since the undo (here or on another computer): nothing is written. */
export const REDO_CHANGED_TEXT = 'Nie ponowiono – od cofnięcia to się zmieniło; zostaje tak, jak jest teraz.'
/** A change done again whose files changed since: nothing is written. */
export const UNDO_CHANGED_TEXT = 'Nie cofnięto – od ponowienia to się zmieniło; zostaje tak, jak jest teraz.'
/** A file or a log of the step cannot be read now: nothing is written, the step stays to be tried again. */
export const STEP_UNREADABLE_TEXT = 'plik tej zmiany jest teraz nieczytelny. Spróbuj za chwilę.'

/** What going back over the entries came to. */
type Fate = 'done' | 'changed' | 'unreadable' | 'failed'

/** The logical day of the window (empty – no folder open). */
const todayNow = (): string => useData.getState().view?.today ?? ''

/**
 * The events of a day's log a step must find as it left them: what the timer and the day do to blocks (a start, an end, a pause, a park…, the
 * day frozen or made again) – never the routine ones that come every minute (presence, foreground, notices).
 */
const STEP_EVENTS: ReadonlySet<string> = new Set([
  'block.start',
  'block.end',
  'block.pause',
  'block.resume',
  'block.restart',
  'block.park',
  'block.cancel',
  'block.extend',
  'block.shorten',
  'block.fix',
  'block.confirm',
  'block.cost',
  'work.end',
  'day.create',
  'day.snapshot',
  'day.freeze'
])

/** A day's log as a sign: its events of `STEP_EVENTS` counted; null – not readable whole now. */
async function logSign(date: string): Promise<string | null> {
  try {
    const d = await window.rd.dayData(date)
    if (!d.complete) return null
    return String(d.events.filter((x) => typeof x === 'object' && x != null && STEP_EVENTS.has(String((x as { k?: unknown }).k))).length)
  } catch {
    return null
  }
}

/**
 * The logs of the days the step wrote, up to today (a day to come has no log yet), as the step left them, and the day it ended in – what a
 * later step must find the same (T2821). Null – a log not readable now: the step cannot be gone back over exactly.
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
    const back = stepBack(sends, await recordsNow([...new Set(sends.flat().map((x) => x.rel))]))
    if (back === 'changed' || back === 'unreadable') {
      fate = back
      return []
    }
    return back
  })
  return saved.then((out) => {
    if (fate === 'changed') toast(redo ? REDO_CHANGED_TEXT : UNDO_CHANGED_TEXT, 'info', 6000)
    else if (fate === 'unreadable') toast(`${redo ? 'Nie ponowiono' : 'Nie cofnięto'} – ${STEP_UNREADABLE_TEXT}`, 'error', 6000)
    else if (!isSaved(out)) return 'failed'
    return fate
  })
}

let tail: Promise<void> = Promise.resolve()
let steps = 0

/** One step of the stack at a time: the first at once (a click does what it did), the next after it. */
function serial(job: () => Promise<void>): Promise<void> {
  steps++
  const run = steps === 1 ? job() : tail.then(job)
  const done = run.catch(() => undefined).finally(() => void steps--)
  tail = done
  return run
}

/** Its message of the stack („Cofnięto · Ponów”, „Ponowiono · Cofnij”) goes when the change moves on. */
function closeOffer(e: UndoEntry): void {
  if (e.toast != null) closeToast(e.toast)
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

/** The stack and its messages gone – another data folder is open: its changes are not the files of this one (T2822). */
export function clearUndo(): void {
  const before = useUndoStack.getState()
  resetUndoStack()
  dropped(before, EMPTY_STACK)
  if (lastSaid != null) closeToast(lastSaid)
  lastSaid = null
}

let folder: string | undefined
useData.subscribe((s) => {
  const f = s.view?.folder
  if (f == null) return
  if (folder != null && f !== folder) clearUndo()
  folder = f
})

/** The changes whose step runs now (taken off the stack): their buttons do nothing meanwhile. */
const active = new Set<number>()

/** The saves a step started, ended (whatever became of them). */
const settled = (cap: WriteCapture) => Promise.allSettled(cap.jobs)

/**
 * A change taken back: the place's undo (or, after a redo, the redo's entries gone back over), its writes watched. Not taken back – the undo
 * threw, says part of it is still to be done (`UNDO_KEPT`), an edit was not sent or was refused, a file not readable now – back on the stack
 * (not done again, when part of it was written); an edit met a question – off the stack (the banner asks); nothing written at all (the undo found the change changed since and said so) – off the stack;
 * written only by saves it started later (after an `await`) – taken back, not done again; else it can be done again when the undo wrote only
 * its own saved edits of the queue, no new change came meanwhile and the logs of its days can be read. `byKey` – the key, not the button: the
 * message „Cofnięto: … · Ponów” says what was taken back (its line may be gone).
 */
async function undoStep(e: UndoEntry, byKey: boolean): Promise<void> {
  closeOffer(e)
  const start = writesStarted()
  const gen = undoGeneration()
  let cap: WriteCapture | null = null
  let kept = false
  setUndoRunning(e.id)
  try {
    const run = captureWrites(() => (e.undo ? e.undo() : goBack(e, false)))
    cap = run.capture
    const answer = await run.result
    kept = e.undo ? answer === UNDO_KEPT : answer === 'unreadable'
  } catch {
    // The place's undo threw (it said why, or `undoGroupLine` did): the change stays to be tried again.
    kept = true
  } finally {
    if (cap) await settled(cap)
    setUndoRunning(null)
  }
  const sent = cap?.sent ?? 0
  if (kept || !cap || cap.failed) {
    // Part of it written now: what a later undo writes is not all of the change – it is not done again.
    const redo = e.redo && sent === 0
    setStack((s) => putDone(s, { ...e, redo, toast: undefined }))
    return
  }
  // A question about an edit of it: the banner asks, your answer decides it – the change leaves the stack.
  if (cap.asked) return
  const others = writesStarted() - start - cap.jobs.length
  if (sent === 0 && others === 0) return
  const label = `Cofnięto: ${undoLabel(e.text)}`
  const fresh = () => gen === undoGeneration()
  const again = (e.undo ? e.redo && others === 0 : true) && cap.sends.length > 0 && fresh()
  const logs = again ? await stepLogs(cap.sends) : null
  if (!logs || !fresh()) {
    if (byKey) say(label, 6000)
    return
  }
  const id = e.id
  const sends = cap.sends
  const offer = byKey ? say(label, UNDO_MS, { label: 'Ponów', run: () => void runRedo(id) }) : undefined
  setStack((s) => putUndone(s, { id, text: e.text, at: e.at, redo: true, sends, ...logs, toast: offer }))
}

/**
 * A change taken back done again: the undo's entries taken back while their files, days and logs stand as the undo left them. Done – on top
 * of the stack again (the message „Ponowiono: … · Cofnij” takes it back); changed since or refused – off the stack; a file not readable now –
 * it stays to be done again.
 */
async function redoStep(e: UndoEntry): Promise<void> {
  closeOffer(e)
  const run = captureWrites(() => goBack(e, true))
  const fate = await run.result
  await settled(run.capture)
  if (fate === 'unreadable') {
    setStack((s) => putUndone(s, { ...e, toast: undefined }))
    return
  }
  const cap = run.capture
  if (fate !== 'done' || cap.failed || cap.asked || !cap.sends.length) return
  const label = `Ponowiono: ${undoLabel(e.text)}`
  const logs = await stepLogs(cap.sends)
  // Done, but the logs of its days cannot be read now: it cannot be taken back exactly – said, not offered.
  if (!logs) return void say(label, 6000)
  const id = undoId()
  const sends = cap.sends
  const offer = say(label, UNDO_MS, { label: 'Cofnij', run: () => void runUndo(id), undoId: id })
  setStack((s) => putRedone(s, { id, text: e.text, at: Date.now(), redo: true, sends, ...logs, toast: offer }))
}

/** The step of the change `e` (taken off the stack), in its turn; its buttons know it runs (`active`). */
async function stepOf(e: UndoEntry, job: () => Promise<void>): Promise<void> {
  active.add(e.id)
  try {
    await job()
  } finally {
    active.delete(e.id)
  }
}

/**
 * Ctrl+Z: the newest change not taken back, taken back – when its turn comes (a step running – after it, the change the stack has then, T2823);
 * false – nothing runs and the stack is empty (the key is left alone).
 */
export function undoLast(): boolean {
  if (!canUndo()) return false
  void serial(async () => {
    const t = takeDone(useUndoStack.getState())
    if (!t) return
    useUndoStack.setState(t.state)
    await stepOf(t.entry, () => undoStep(t.entry, true))
  })
  return true
}

/** Ctrl+Y / Ctrl+Shift+Z: the change taken back last, done again – when its turn comes (a step running – the one it takes back, too); false – none. */
export function redoLast(): boolean {
  if (!canRedo()) return false
  void serial(async () => {
    const t = takeUndone(useUndoStack.getState())
    if (!t) return
    useUndoStack.setState(t.state)
    await stepOf(t.entry, () => redoStep(t.entry))
  })
  return true
}

/** Whether Ctrl+Z / Ctrl+Y has a change to take – or a step runs, after which it may (else the key is the browser's). */
export const canUndo = (): boolean => steps > 0 || useUndoStack.getState().done.length > 0
export const canRedo = (): boolean => steps > 0 || useUndoStack.getState().undone.length > 0

/**
 * The button „Cofnij” of the change `id` (its message, its line): the same step as Ctrl+Z, without its message (the button's line or message
 * is the answer). Its step running already (Ctrl+Z took it) or taken back – nothing. False – the stack no longer has it (past `UNDO_MAX`, another
 * folder): the caller runs the place's undo as it is.
 */
export function runUndo(id: number): Promise<boolean> {
  const t = takeDone(useUndoStack.getState(), id)
  if (!t) return Promise.resolve(active.has(id) || useUndoStack.getState().undone.some((e) => e.id === id))
  useUndoStack.setState(t.state)
  return serial(() => stepOf(t.entry, () => undoStep(t.entry, false))).then(() => true)
}

/** „Ponów” of the message „Cofnięto: …”: that change done again (nothing, when it can no longer be). */
export function runRedo(id: number): Promise<void> {
  const t = takeUndone(useUndoStack.getState(), id)
  if (!t) return Promise.resolve()
  useUndoStack.setState(t.state)
  return serial(() => stepOf(t.entry, () => redoStep(t.entry)))
}

/** For the tests: the steps run so far ended. */
export const undoSettled = (): Promise<void> => tail
