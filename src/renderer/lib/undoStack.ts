/**
 * The window's stack of „Cofnij” (N23, D635–D639): every place that offers „Cofnij” – a message of the corner, the line of a group change, of
 * „Przesunięto N bloków”, of an all-day event, of a template – registers its change here when it shows it (its words, its instant, its undo – the
 * very code its button runs). Ctrl+Z takes back the newest change not taken back (its line may be gone by then), Ctrl+Y / Ctrl+Shift+Z do again
 * the last one taken back; a new change empties what could be done again (the usual rule of a stack). The stack is the window's session only
 * (gone with the window or a reload, never on the disk) and holds at most `UNDO_MAX` changes – the oldest go.
 *
 * This file is the stack itself (pure, and one store for the window); what an undo and a redo do – the writes they make, what they say – is
 * `store/undo.ts`.
 */
import { create } from 'zustand'
import type { EditEntry, RawRecord } from '@shared/api'
import { editStands, inverseEdit, recordEdit, sameContentAs } from '@shared/data/merge'

/** The most changes the stack keeps (the oldest go first). */
export const UNDO_MAX = 20

/**
 * What a place's undo answers when it did not take its change back (or not all of it) and has said why itself – a file that cannot be read
 * now, a failure: the change stays on the stack (its line stays too) for another try.
 */
export const UNDO_KEPT = Symbol('undo kept')

/**
 * One file as a step of the stack found it and left it: an undo (or a redo) goes back over it from `after` to `before` – only while the
 * file still stands as `after` (`snapBack`). Null – no file.
 */
export interface FileSnap {
  rel: string
  before: RawRecord | null
  after: RawRecord | null
}

/** A change of the stack. */
export interface UndoEntry {
  id: number
  /** Its words – the text of its line or message (`undoLabel` makes the short one of the stack's messages). */
  text: string
  /** The instant it was made (ms): the newest is taken back first. */
  at: number
  /**
   * The place's own „Cofnij” (the change as it was made): the code its button runs (`UNDO_KEPT` – not taken back, it stays). Absent after a
   * redo – then the change is taken back over the files the redo left (`snaps`).
   */
  undo?: () => unknown
  /** The place's „Cofnij” writes only edits of the window's queue (no timer, no call of its own): once taken back it can be done again. */
  redo: boolean
  /** The files the last step of the change wrote, as it found and left them – what the next step goes back over. */
  snaps?: FileSnap[]
  /** The message of the stack that offers this change's next step (its „Ponów” / „Cofnij”): it goes when the change moves on. */
  toast?: number
}

export interface UndoState {
  /** The changes that can be taken back, the oldest first. */
  done: UndoEntry[]
  /** The changes taken back that can be done again, the one taken back last – last. */
  undone: UndoEntry[]
}

export const EMPTY_STACK: UndoState = { done: [], undone: [] }

/** A new change: on top of the stack, the oldest past `UNDO_MAX` dropped; what could be done again is gone (a new change ends it). */
export function pushChange(s: UndoState, e: UndoEntry): UndoState {
  return { done: [...s.done, e].slice(-UNDO_MAX), undone: [] }
}

/** The change taken off the stack to be taken back: `id`, or the newest (null – none such). */
export function takeDone(s: UndoState, id?: number): { state: UndoState; entry: UndoEntry } | null {
  const i = id == null ? s.done.length - 1 : s.done.findIndex((e) => e.id === id)
  if (i < 0) return null
  return { state: { ...s, done: s.done.filter((_, k) => k !== i) }, entry: s.done[i]! }
}

/** The change taken off what can be done again: `id`, or the one taken back last (null – none such). */
export function takeUndone(s: UndoState, id?: number): { state: UndoState; entry: UndoEntry } | null {
  const i = id == null ? s.undone.length - 1 : s.undone.findIndex((e) => e.id === id)
  if (i < 0) return null
  return { state: { ...s, undone: s.undone.filter((_, k) => k !== i) }, entry: s.undone[i]! }
}

/**
 * A change back among those that can be taken back – its undo did not take it back (it failed, or part of it is still to be done) – in its
 * place by its instant (newer changes made meanwhile stay above it); past `UNDO_MAX` the oldest go.
 */
export function putDone(s: UndoState, e: UndoEntry): UndoState {
  const done = [...s.done]
  let i = done.length
  while (i > 0 && done[i - 1]!.at > e.at) i--
  done.splice(i, 0, e)
  return { ...s, done: done.slice(-UNDO_MAX) }
}

/** A change done again: on top of the stack, and what could be done again stays (a redo is no new change). */
export function putRedone(s: UndoState, e: UndoEntry): UndoState {
  return { ...s, done: [...s.done, e].slice(-UNDO_MAX) }
}

/** A change taken back that can be done again: the last of them; past `UNDO_MAX` the oldest go. */
export function putUndone(s: UndoState, e: UndoEntry): UndoState {
  return { ...s, undone: [...s.undone, e].slice(-UNDO_MAX) }
}

/**
 * The words of a change in the stack's messages („Cofnięto: <opis>”): its text up to the first „ · ” (the rest is detail – energy, what
 * was skipped), without a closing full stop, at most 80 characters.
 */
export function undoLabel(text: string): string {
  const head = text.split(' · ')[0]!.trim().replace(/\.$/, '')
  return head.length > 80 ? `${head.slice(0, 79).trimEnd()}…` : head
}

/**
 * The edit that takes the file of `s` back from `after` to `before`, from the file as it is now: null – nothing to write (the same
 * content); undefined – it does not stand as `after` any more (changed since, here or on another computer – it stays as it is). A field
 * edit carries its values after as the base (`inverseEdit`), so the queue still asks about a field changed in the meantime.
 */
export function snapBack(s: FileSnap, now: RawRecord | null): EditEntry | null | undefined {
  if (s.after == null) return now == null ? (s.before ? recordEdit(s.rel, null, s.before) : null) : undefined
  if (now == null) return undefined
  if (s.before == null) return sameContentAs(now, s.after) ? recordEdit(s.rel, now, null) : undefined
  const e = recordEdit(s.rel, s.before, s.after)
  if (!e) return null
  return editStands(e, now, null) ? inverseEdit(e, now, null) : undefined
}

/** The window's stack (the session of the window – nothing on the disk). */
export const useUndoStack = create<UndoState>(() => EMPTY_STACK)

let nextId = 1

/** A new id of a change of the stack. */
export const undoId = (): number => nextId++

/**
 * A place shows „Cofnij” of a change: the change goes on top of the window's stack. `undo` – the code of its button (it also takes its line
 * or message away); `redo` – it writes only edits of the window's queue, so it can be done again. Returns its id: the button runs it by it
 * (`runUndo`).
 */
export function registerUndo(e: { text: string; at?: number; undo: () => unknown; redo?: boolean }): number {
  const id = undoId()
  const before = useUndoStack.getState()
  const next = pushChange(before, { id, text: e.text, at: e.at ?? Date.now(), undo: e.undo, redo: e.redo === true })
  useUndoStack.setState(next)
  dropped(before, next)
  return id
}

/** Hears the changes that left the stack's offers (their messages „Ponów” go with them) – `store/undo.ts`. */
let onDropped: ((gone: UndoEntry[]) => void) | null = null

export function onUndoDropped(fn: ((gone: UndoEntry[]) => void) | null): void {
  onDropped = fn
}

/** The changes of `before` that `after` has in neither list. */
export function dropped(before: UndoState, after: UndoState): void {
  if (!onDropped) return
  const kept = new Set([...after.done, ...after.undone].map((e) => e.id))
  const gone = [...before.done, ...before.undone].filter((e) => !kept.has(e.id))
  if (gone.length) onDropped(gone)
}

/** For the tests: an empty stack. */
export function resetUndoStack(): void {
  useUndoStack.setState(EMPTY_STACK)
}
