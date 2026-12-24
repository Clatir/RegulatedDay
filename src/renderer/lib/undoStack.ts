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
import { editStands, inverseEdit, recordEdit, sameContentAs, setAt } from '@shared/data/merge'

/** The most changes the stack keeps (the oldest go first). */
export const UNDO_MAX = 20

/**
 * What a place's undo answers when it did not take its change back (or not all of it) and has said why itself – a file that cannot be read
 * now, a failure: the change stays on the stack (its line stays too) for another try.
 */
export const UNDO_KEPT = Symbol('undo kept')

/**
 * What a place's undo answers when it took its change back by writes the stack does not see as its own (after an `await`, by the main process):
 * the change is taken back – the message „Cofnięto: …” may say so, nothing is offered again (T2826). Without it, an undo that sent nothing of its
 * own did not take the change back.
 */
export const UNDO_DONE = Symbol('undo done')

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
  /**
   * The saves the last step of the change sent – each list as it was sent (its `after` places inside it): the next step takes back exactly
   * these entries (T2818), never a whole file (a change of another computer meanwhile stays).
   */
  sends?: EditEntry[][]
  /** The logs of the step's days up to today as the step left them (their events counted) – a later step that finds one changed writes nothing. */
  logs?: Record<string, string>
  /** The logical day the step ended in: a later step on another day writes nothing (a date may have passed – a planned change in force, a day gone by). */
  today?: string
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

const isRecord = (v: unknown): v is RawRecord => typeof v === 'object' && v != null && !Array.isArray(v)

/** The record an entry that makes one writes: its fields laid on nothing. */
export function madeBy(e: EditEntry): RawRecord {
  let rec: unknown = {}
  for (const x of e.edits) rec = setAt(rec, x.path, x.value)
  return isRecord(rec) ? rec : {}
}

/** The record `now` with the entry `e` laid on it, as the queue lays it (null – removed). */
export function laidOn(now: RawRecord | null, e: EditEntry): RawRecord | null {
  if (e.remove) return null
  let rec: unknown = e.create ? {} : (now ?? {})
  for (const x of e.edits) rec = setAt(rec, x.path, x.value)
  return isRecord(rec) ? rec : {}
}

/**
 * The entry that takes `e` back, from its file as it is now: null – nothing to write; undefined – the file does not stand as `e` left it
 * (changed since, here or on another computer – it stays as it is). Fields go back with their values after as the base (`inverseEdit` – the
 * queue still asks about a field changed in the meantime); a file `e` made goes while it has the content `e` gave it; one `e` removed comes
 * back as it was seen then (`base`) while there is none.
 */
export function entryBack(e: EditEntry, now: RawRecord | null): EditEntry | null | undefined {
  if (e.remove) return now == null ? (isRecord(e.base) ? recordEdit(e.rel, null, e.base) : null) : undefined
  if (e.create) return now != null && sameContentAs(now, madeBy(e)) ? recordEdit(e.rel, now, null) : undefined
  return editStands(e, now, null) ? inverseEdit(e, now, null) : undefined
}

/**
 * The order the entries of one save go back in: from the last to the first, but each never before the entries it goes with (`after`) –
 * a topological order of the reversed list (an entry whose owners are not placed yet waits; a place outside the list does not hold it).
 */
export function backOrder(list: readonly EditEntry[]): number[] {
  const left = list.map((_, i) => i).reverse()
  const placed = new Set<number>()
  const out: number[] = []
  while (left.length) {
    const k = left.findIndex((i) => (list[i]!.after ?? []).every((o) => placed.has(o) || o < 0 || o >= list.length || o === i))
    // A cycle cannot be sent (`after` points only back); should one come, the rest go in the reversed order.
    const at = k < 0 ? 0 : k
    const [i] = left.splice(at, 1)
    placed.add(i!)
    out.push(i!)
  }
  return out
}

/**
 * A step taken back: the saves of `sends` from the last to the first, the entries of each in their order with their places `after` (an owner
 * first – a question about it holds the entries that go with it, as in the save itself: a move between days, attachments with their block –
 * T923, T953); `files` – the step's files as they are now (absent – not readable now). Every entry stands or nothing is written: `changed`,
 * `unreadable`; else the list to send (null – an entry with nothing to write; `sentEntries` drops it and follows the places).
 */
export function stepBack(sends: ReadonlyArray<readonly EditEntry[]>, files: ReadonlyMap<string, RawRecord | null>): Array<EditEntry | null> | 'changed' | 'unreadable' {
  const state = new Map(files)
  const out: Array<EditEntry | null> = []
  for (const list of [...sends].reverse()) {
    const start = out.length
    // Within one save from its last entry to its first (two entries of one file go back in the opposite order, T2830), each after the entries it
    // goes with (`after` – a chain: a day, its task, the task that follows it; T2836).
    const ranked = backOrder(list)
    const place = new Map(ranked.map((i, k) => [i, start + k]))
    for (const i of ranked) {
      const e = list[i]!
      if (!state.has(e.rel)) return 'unreadable'
      const now = state.get(e.rel) ?? null
      const back = entryBack(e, now)
      if (back === undefined) return 'changed'
      if (back) state.set(e.rel, laidOn(now, back))
      out.push(back && e.after ? { ...back, after: e.after.map((x) => place.get(x)!) } : back)
    }
  }
  return out
}

/** The window's stack (the session of the window – nothing on the disk). */
export const useUndoStack = create<UndoState>(() => EMPTY_STACK)

let nextId = 1

/**
 * The lock of the stack (T2825): while a step runs (`busy`) the keys do nothing and the buttons of the stack's changes are off; a change made
 * before another data folder was opened (`id < since`) is off for good.
 */
export const useUndoLock = create<{ busy: boolean; since: number }>(() => ({ busy: false, since: 0 }))

/** Whether the button of the stack's change `id` is off now (a step runs, or the change is of another folder). */
export const undoOff = (s: { busy: boolean; since: number }, id: number | undefined): boolean => id != null && (s.busy || id < s.since)

/** Hook: the button of the change `id` off (`undoOff`). */
export const useUndoOff = (id: number | undefined): boolean => useUndoLock((s) => undoOff(s, id))

/** The id the next change gets (the first of a new folder). */
export const nextUndoId = (): number => nextId

/** Grows with every new change of the stack: a step during which one came does not offer its own change again (T2819). */
let generation = 0
export const undoGeneration = (): number => generation

/** The change whose step runs now (`store/undo.ts`): a message of an error with „Cofnij” it shows is that change, never a new one (T2820). */
let running: number | null = null
export const undoRunning = (): number | null => running
export function setUndoRunning(id: number | null): void {
  running = id
}

/** A new id of a change of the stack. */
export const undoId = (): number => nextId++

/**
 * A place shows „Cofnij” of a change: the change goes on top of the window's stack. `undo` – the code of its button (it also takes its line
 * or message away); `redo` – it writes only edits of the window's queue, so it can be done again. Returns its id: the button runs it by it
 * (`runUndo`).
 */
export function registerUndo(e: { text: string; at?: number; undo: () => unknown; redo?: boolean }): number {
  const id = undoId()
  generation++
  const before = useUndoStack.getState()
  const next = pushChange(before, { id, text: e.text, at: e.at ?? Date.now(), undo: e.undo, redo: e.redo === true })
  useUndoStack.setState(next)
  dropped(before, next)
  return id
}

/**
 * D1117: the change `id` went into a newer one of the stack, whose „Cofnij” takes back both („Resztę też o +30 min” after a drag) – it leaves the stack, so
 * that one Ctrl+Z is one step. Nothing is written.
 */
export function mergedUndo(id: number | undefined): void {
  if (id == null) return
  const before = useUndoStack.getState()
  const next = { done: before.done.filter((e) => e.id !== id), undone: before.undone.filter((e) => e.id !== id) }
  useUndoStack.setState(next)
  dropped(before, next)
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
