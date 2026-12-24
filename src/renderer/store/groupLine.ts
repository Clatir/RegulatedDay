/**
 * The line after a change of a selection – „Zmieniono 4 bloki · najniższa energia 52 → 44 · Cofnij” (D529, D530, D531, T1541: a line
 * of the window, never of the desktop bar). One for each view (a line of „Tydzień” does not replace the one of „Sprawy”), kept in the
 * window like `weekPush`: it outlives a change of the page and stands to the end of `UNDO_LINE_MS` from the change; the store ends it
 * itself. The next group change of the view replaces it. „Cofnij” runs the undo once (a second click while it runs does nothing), the
 * line is gone after it, and what the undo says (what it left because it changed since, D313) goes to the window's messages. Each line is a
 * change of the window's stack of „Cofnij” (N23): Ctrl+Z reaches it after its line is gone too, the button runs it by the stack.
 */
import { create } from 'zustand'
import { UNDO_LINE_MS } from '@shared/widget'
import { mergedUndo, registerUndo, UNDO_DONE, UNDO_KEPT } from '../lib/undoStack'
import { ACT_FAILED_TEXT, ranAlso, toast, type AlsoAction } from './ui'

/**
 * The views that have a line: the bar of „Dziś”'s page, the page of a template, the columns of „Tydzień” and „3 dni”, „Sprawy”, „Kalendarz”,
 * and the settings („Przelicz koszty ×N”, D567 – in „Kategorie”).
 */
export type GroupView = 'today' | 'template' | 'week' | 'cases' | 'calendar' | 'settings'

/**
 * What an undo of a line answers: words to say in the window's corner (e.g. „2 bloki zmienione od tego czasu – zostały”); `UNDO_DONE` – taken
 * back by writes after an `await` or of the main process (the stack's message „Cofnięto” may say so, N23, T2839); both – `{ text, done }`.
 */
export type GroupAnswer = string | void | typeof UNDO_DONE | { text: string; done: typeof UNDO_DONE }

/** Takes the change back (`GroupAnswer`). */
export type GroupUndo = () => GroupAnswer | Promise<GroupAnswer>

/** The answer of an undo that took (some of) its change back by writes of its own: `UNDO_DONE`, with its words if any. */
export const undoneWith = (text: string | undefined): GroupAnswer => (text ? { text, done: UNDO_DONE } : UNDO_DONE)

/** The words of an answer to say, and whether it says `UNDO_DONE`. */
function answerOf(a: GroupAnswer): { text: string | null; done: boolean } {
  if (a === UNDO_DONE) return { text: null, done: true }
  if (typeof a === 'object' && a) return { text: a.text, done: true }
  return { text: a || null, done: false }
}

/**
 * A second button of the line beside „Cofnij” (D708): „Rozsuń” – the push apart of before on a click, „Przesuń resztę o N min”. It runs once (the
 * line goes when it starts – what it writes says itself, with its own line); it may say why it wrote nothing (`string`).
 */
export interface GroupAct {
  label: string
  run: () => Promise<boolean | string | void> | string | void
}

export interface GroupLineState {
  /** Which line it is (a newer one is another). */
  seq: number
  view: GroupView
  text: string
  undo: GroupUndo
  act?: GroupAct
  /** D1117: „Resztę też o ±N min” – the line stays until it is written; then the line of both takes its place. */
  also?: AlsoAction
  /** The instant the change was made (ms, the window's clock): „Ctrl+Z” takes the newest change first. It stays when `until` moves on after a failed undo. */
  at: number
  /** The instant it ends (ms, the window's clock). */
  until: number
  /** The undo is running – „Cofnij” does nothing meanwhile. */
  undoing: boolean
  /** Its change on the window's stack (`runUndo`). */
  undoId?: number
}

export const useGroupLine = create<{ lines: Partial<Record<GroupView, GroupLineState>> }>(() => ({ lines: {} }))

let seq = 0
const endings = new Map<GroupView, ReturnType<typeof setTimeout>>()

/** The text said when an undo fails (it threw): the line stays, „Cofnij” may be tried again. */
export const UNDO_FAILED_TEXT = 'Nie udało się cofnąć zmiany'

/**
 * What an undo throws when it did not take the change back (or not all of it) and has said why itself (a toast of the save, a file that cannot be
 * read now): the line stays for another try, without a second message.
 */
export class UndoNotDone extends Error {}

/**
 * The end of the line `which` of `view` at `until` (the window's clock): the timer counts what is left from now, not a whole
 * `UNDO_LINE_MS` (a line made at `now` in the past ends at its own end). A line whose undo is running is not taken away under it –
 * `undoGroupLine` ends it when the undo does.
 */
function arm(view: GroupView, which: number, until: number): void {
  const old = endings.get(view)
  if (old) clearTimeout(old)
  endings.set(
    view,
    setTimeout(
      () => {
        const line = useGroupLine.getState().lines[view]
        if (line?.seq === which && !line.undoing) clearGroupLine(view, which)
      },
      Math.max(0, until - Date.now())
    )
  )
}

/**
 * The line of a group change in `view` from `now`; it replaces the line the view had and ends by itself `UNDO_LINE_MS` after `now`. Returns its
 * `seq`. The change goes on the window's stack (N23); `redo` – its undo writes only edits of the window's queue, started at once (it may read in
 * the save's turn, never before it), so Ctrl+Y can do it again.
 */
export function showGroupLine(view: GroupView, line: { text: string; undo: GroupUndo; redo?: boolean; act?: GroupAct; also?: AlsoAction }, now = Date.now()): number {
  const which = ++seq
  const until = now + UNDO_LINE_MS
  arm(view, which, until)
  const undoId = registerUndo({ text: line.text, at: now, redo: line.redo, undo: () => undoGroupChange(view, which, line.undo) })
  useGroupLine.setState((s) => ({ lines: { ...s.lines, [view]: { seq: which, view, text: line.text, undo: line.undo, ...(line.act ? { act: line.act } : {}), ...(line.also ? { also: line.also } : {}), at: now, until, undoing: false, undoId } } }))
  return which
}

/**
 * The second button of the line of `view` (D708): the line goes, then its action runs once; its words (why nothing was written) go to the
 * window's messages. No line, or one whose undo runs – nothing.
 */
export async function actGroupLine(view: GroupView): Promise<void> {
  const line = useGroupLine.getState().lines[view]
  if (!line?.act || line.undoing) return
  clearGroupLine(view, line.seq)
  let said: boolean | string | void
  try {
    said = await line.act.run()
  } catch {
    toast(ACT_FAILED_TEXT, 'error')
    return
  }
  if (typeof said === 'string') toast(said)
}

/**
 * „Resztę też o ±N min” of the line of `view` (D1117): the line stands with its buttons off while it is written (its „Cofnij” too – the change goes into the
 * one being made). Written – the new line (or nothing) stands in its place and its change leaves the stack: one „Cofnij” of both. Not written – the line as
 * it was, for a whole `UNDO_LINE_MS` when its term has passed meanwhile.
 */
export async function alsoGroupLine(view: GroupView): Promise<void> {
  const line = useGroupLine.getState().lines[view]
  if (!line?.also || line.undoing) return
  useGroupLine.setState((s) => ({ lines: { ...s.lines, [view]: { ...line, undoing: true } } }))
  const done = await ranAlso(line.also)
  if (done) {
    mergedUndo(line.undoId)
    return clearGroupLine(view, line.seq)
  }
  offAgain(view, line.seq)
}

/**
 * The stack's undo of the line `which` of `view`: while it stands – what its button does (`undoGroupLine`); gone (its term over, a newer change
 * of the view in its place) – its undo, with the same messages. Not taken back – `UNDO_KEPT` (the line, if any, stays too).
 */
async function undoGroupChange(view: GroupView, which: number, undo: GroupUndo): Promise<typeof UNDO_KEPT | typeof UNDO_DONE | undefined> {
  if (useGroupLine.getState().lines[view]?.seq === which) {
    const done = await undoGroupLine(view)
    return done === false ? UNDO_KEPT : done === UNDO_DONE ? UNDO_DONE : undefined
  }
  let message: GroupAnswer
  try {
    message = await undo()
  } catch (e) {
    if (!(e instanceof UndoNotDone)) toast(UNDO_FAILED_TEXT, 'error')
    return UNDO_KEPT
  }
  const a = answerOf(message)
  if (a.text) toast(a.text)
  return a.done ? UNDO_DONE : undefined
}

/**
 * The words of the line of `view` changed – only while it is the line of `undo` (a newer change replaced it – nothing): an undo done in part says
 * what is left to take back (the line stays to its term, T2720).
 */
export function retextGroupLine(view: GroupView, undo: GroupUndo, text: string): void {
  useGroupLine.setState((s) => (s.lines[view]?.undo === undo ? { lines: { ...s.lines, [view]: { ...s.lines[view]!, text } } } : s))
}

/** The line `which` of `view` whose write did not come about: its buttons back, to the end of its own term or – past it – for a new `UNDO_LINE_MS`. */
function offAgain(view: GroupView, which: number): void {
  const now = Date.now()
  const still = useGroupLine.getState().lines[view]
  if (still?.seq !== which) return
  const until = still.until > now ? still.until : now + UNDO_LINE_MS
  useGroupLine.setState((s) => ({ lines: { ...s.lines, [view]: { ...s.lines[view]!, undoing: false, until } } }))
  arm(view, which, until)
}

/** How long the line still stands (ms; 0 and less – it is over, or none). */
export const groupLineLeft = (line: GroupLineState | undefined, now = Date.now()): number => (line ? line.until - now : 0)

/** The line `which` of `view` gone (a newer line stays); without `which` – whatever line the view has. */
export function clearGroupLine(view: GroupView, which?: number): void {
  const line = useGroupLine.getState().lines[view]
  if (!line || (which !== undefined && line.seq !== which)) return
  const timer = endings.get(view)
  if (timer) clearTimeout(timer)
  endings.delete(view)
  useGroupLine.setState((s) => {
    const { [view]: _gone, ...rest } = s.lines
    return { lines: rest }
  })
}

/**
 * „Cofnij” of the line of `view`: runs its undo once (while it runs, another call does nothing); afterwards the line is gone – unless a
 * newer group change replaced it meanwhile – and the undo's message, if any, is shown. The line stands while the undo runs, whatever the
 * time. An undo that throws leaves the line and says so (one that threw `UndoNotDone` has said why itself): to the end of its own term, or – when that has passed meanwhile – for a new
 * `UNDO_LINE_MS` from the failure, so there is something to try again. True – taken back (false: no line, its undo running, or it threw).
 */
export async function undoGroupLine(view: GroupView): Promise<boolean | typeof UNDO_DONE> {
  const line = useGroupLine.getState().lines[view]
  if (!line || line.undoing) return false
  const set = (undoing: boolean) =>
    useGroupLine.setState((s) => (s.lines[view]?.seq === line.seq ? { lines: { ...s.lines, [view]: { ...s.lines[view]!, undoing } } } : s))
  set(true)
  let message: GroupAnswer
  try {
    message = await line.undo()
  } catch (e) {
    offAgain(view, line.seq)
    if (!(e instanceof UndoNotDone)) toast(UNDO_FAILED_TEXT, 'error')
    return false
  }
  clearGroupLine(view, line.seq)
  const a = answerOf(message)
  if (a.text) toast(a.text)
  return a.done ? UNDO_DONE : true
}
