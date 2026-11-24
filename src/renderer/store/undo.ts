/**
 * What the window's stack of „Cofnij” does (N23, D635–D639; the stack – `lib/undoStack.ts`). Ctrl+Z (`undoLast`) and a button of a change
 * (`runUndo`) run the place's own undo – the very code its button ran before the stack – and watch what it writes (`captureWrites`): a
 * change taken back whose undo wrote only edits of the window's queue, all of them saved, can be done again – Ctrl+Y / Ctrl+Shift+Z
 * (`redoLast`) or „Ponów” of the message take each file it wrote back to how the undo found it, only while it still stands as the undo left
 * it (`snapBack`); a file changed since – nothing is written and the message says so (the change leaves the stack). A change done again is
 * on the stack again and is taken back over the files the same way. One step at a time (a key pressed again while one runs takes the next
 * change at once and waits for its turn); the first starts at once, so a click does what it did before the stack.
 */
import type { EditEntry } from '@shared/api'
import { onUndoDropped, putDone, putRedone, putUndone, snapBack, takeDone, takeUndone, UNDO_KEPT, undoId, undoLabel, useUndoStack, type FileSnap, type UndoEntry, type UndoState } from '../lib/undoStack'
import { captureWrites, isSaved, recordsNow, trySaveWith, writesStarted, type WriteCapture } from './data'
import { closeToast, toast, UNDO_MS, type ToastAction } from './ui'

/** A redo whose files changed since the undo (here or on another computer): nothing is written. */
export const REDO_CHANGED_TEXT = 'Nie ponowiono – od cofnięcia to się zmieniło; zostaje tak, jak jest teraz.'
/** A change done again whose files changed since: nothing is written. */
export const UNDO_CHANGED_TEXT = 'Nie cofnięto – od ponowienia to się zmieniło; zostaje tak, jak jest teraz.'
/** A file of the step cannot be read now: nothing is written, the step stays to be tried again. */
export const STEP_UNREADABLE_TEXT = 'plik tej zmiany jest teraz nieczytelny. Spróbuj za chwilę.'

/** What going back over the files came to. */
type Fate = 'done' | 'changed' | 'unreadable' | 'failed'

/**
 * The files of `snaps` taken back from how the last step left them to how it found them – in one save, all or none: a file that does not
 * stand as it was left (or cannot be read now) – nothing written. The save starts synchronously (the step's capture takes it).
 */
function goBack(snaps: readonly FileSnap[], redo: boolean): Promise<Fate> {
  let fate: Fate = 'done'
  const saved = trySaveWith(async () => {
    const now = await recordsNow(snaps.map((s) => s.rel))
    if (snaps.some((s) => !now.has(s.rel))) {
      fate = 'unreadable'
      return []
    }
    const back: EditEntry[] = []
    for (const s of snaps) {
      const e = snapBack(s, now.get(s.rel) ?? null)
      if (e === undefined) {
        fate = 'changed'
        return []
      }
      if (e) back.push(e)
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

const setStack = (fn: (s: UndoState) => UndoState): void => useUndoStack.setState(fn(useUndoStack.getState()))

/** The changes whose step runs now (taken off the stack): their buttons do nothing meanwhile. */
const active = new Set<number>()

/** The saves a step started, ended (whatever became of them). */
const settled = (cap: WriteCapture) => Promise.allSettled(cap.jobs)

/**
 * A change taken back: the place's undo (or, after a redo, the files gone back over), its writes watched. Not taken back (the undo threw, or
 * says part of it is still to be done – `UNDO_KEPT`; a file not readable now) – back on the stack; an edit that met a question or was refused, or
 * nothing written at all (the undo found the change changed since and said so itself) – off the stack; else it can be done again when the undo
 * wrote only its own saved edits of the queue (a place that writes otherwise – the timer, the main process – cannot). `byKey` – the key, not
 * the button: the message „Cofnięto: … · Ponów” says what was taken back (its line may be gone).
 */
async function undoStep(e: UndoEntry, byKey: boolean): Promise<void> {
  closeOffer(e)
  const start = writesStarted()
  let cap: WriteCapture | null = null
  let kept = false
  try {
    const run = captureWrites(() => (e.undo ? e.undo() : goBack(e.snaps ?? [], false)))
    cap = run.capture
    const answer = await run.result
    kept = e.undo ? answer === UNDO_KEPT : answer === 'unreadable'
  } catch {
    // The place's undo threw (it said why, or `undoGroupLine` did): the change stays to be tried again.
    kept = true
  }
  if (cap) await settled(cap)
  if (kept || !cap) {
    // Part of it written now (the rest left for the next try): what a later undo writes is not all of the change – it is not done again.
    const redo = e.redo && (cap?.sent ?? 0) === 0
    setStack((s) => putDone(s, { ...e, redo, toast: undefined }))
    return
  }
  if (cap.failed || cap.sent === 0) return
  const others = writesStarted() - start - cap.jobs.length
  const again = (e.undo ? e.redo && others === 0 : true) && !cap.blind && cap.snaps.length > 0
  if (!again) {
    if (byKey) say(`Cofnięto: ${undoLabel(e.text)}`, 6000)
    return
  }
  const id = e.id
  const offer = byKey ? say(`Cofnięto: ${undoLabel(e.text)}`, UNDO_MS, { label: 'Ponów', run: () => void runRedo(id) }) : undefined
  setStack((s) => putUndone(s, { id, text: e.text, at: e.at, redo: true, snaps: cap.snaps, toast: offer }))
}

/**
 * A change taken back done again: its files back to how its undo found them, while they stand as it left them. Done – on top of the stack
 * again (the message „Ponowiono: … · Cofnij” takes it back); changed since or refused – off the stack; a file not readable now – it stays to be
 * done again.
 */
async function redoStep(e: UndoEntry): Promise<void> {
  closeOffer(e)
  const run = captureWrites(() => goBack(e.snaps ?? [], true))
  const fate = await run.result
  await settled(run.capture)
  if (fate === 'unreadable') {
    setStack((s) => putUndone(s, { ...e, toast: undefined }))
    return
  }
  const cap = run.capture
  if (fate !== 'done' || cap.failed || cap.blind || !cap.snaps.length) return
  const id = undoId()
  const offer = say(`Ponowiono: ${undoLabel(e.text)}`, UNDO_MS, { label: 'Cofnij', run: () => void runUndo(id), undoId: id })
  setStack((s) => putRedone(s, { id, text: e.text, at: Date.now(), redo: true, snaps: cap.snaps, toast: offer }))
}

/** Ctrl+Z: the newest change not taken back, taken back; false – the stack has none (the key is left alone). */
export function undoLast(): boolean {
  const t = takeDone(useUndoStack.getState())
  if (!t) return false
  useUndoStack.setState(t.state)
  void step(t.entry.id, () => undoStep(t.entry, true))
  return true
}

/** The step of the change `id`, in its turn; its buttons know it runs (`active`). */
function step(id: number, job: () => Promise<void>): Promise<void> {
  active.add(id)
  return serial(() => job().finally(() => void active.delete(id)))
}

/** Ctrl+Y / Ctrl+Shift+Z: the change taken back last, done again; false – none. */
export function redoLast(): boolean {
  const t = takeUndone(useUndoStack.getState())
  if (!t) return false
  useUndoStack.setState(t.state)
  void step(t.entry.id, () => redoStep(t.entry))
  return true
}

/** Whether Ctrl+Z / Ctrl+Y has a change to take (else the key is the browser's). */
export const canUndo = (): boolean => useUndoStack.getState().done.length > 0
export const canRedo = (): boolean => useUndoStack.getState().undone.length > 0

/**
 * The button „Cofnij” of the change `id` (its message, its line): the same step as Ctrl+Z, without its message (the button's line or message
 * is the answer). Its step running already (Ctrl+Z took it) or taken back – nothing. False – the stack no longer has it (past `UNDO_MAX`):
 * the caller runs the place's undo as it is.
 */
export function runUndo(id: number): Promise<boolean> {
  const t = takeDone(useUndoStack.getState(), id)
  if (!t) return Promise.resolve(active.has(id) || useUndoStack.getState().undone.some((e) => e.id === id))
  useUndoStack.setState(t.state)
  return step(id, () => undoStep(t.entry, false)).then(() => true)
}

/** „Ponów” of the message „Cofnięto: …”: that change done again (nothing, when it can no longer be). */
export function runRedo(id: number): Promise<void> {
  const t = takeUndone(useUndoStack.getState(), id)
  if (!t) return Promise.resolve()
  useUndoStack.setState(t.state)
  return step(id, () => redoStep(t.entry))
}

/** For the tests: the steps run so far ended. */
export const undoSettled = (): Promise<void> => tail
