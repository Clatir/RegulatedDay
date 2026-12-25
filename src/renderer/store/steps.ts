/**
 * Steps of blocks and tasks in the main window (SNT5, D440, T786–T792) – what the panel of a block, the page of templates,
 * the panel of a series and the page „Sprawy” call. Each change is one edit of the queue made in its turn from the files as
 * they are then (T517) by the pure functions of `engine/steps.ts`: a block's list in its day's file, a tick in the day's
 * `stepsDone`, a task's list and ticks in its record – a block of a task and the task together (T792). Every answer has
 * its „Cofnij” (`undoSteps`), the screens decide where they show it. A refusal is said by a toast and in `error`.
 *
 * A series' occurrence: „Tylko to” and a tick are the day's own edits (`changeBlockSteps`, `tickBlockStep`); „To i
 * następne” / „Cała seria” go through `changeSeriesSteps` (the series API, D401, D404 – its own „Cofnij” toast).
 */
import type { RawRecord, SeriesScope } from '@shared/api'
import { mayBeThere } from '@shared/data/parsedView'
import { paths } from '@shared/data/paths'
import { caseDayToRead, scheduledOf } from '@shared/engine/cases'
import { blockStepsEdits, routineSaveEdits, routineVersionEdits, taskStepsEdits, taskTickEdits, templateStepsChanged, tickEdits } from '@shared/engine/steps'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, templateFrom, type PlanBlock } from '@shared/model/plan'
import { requestFrom } from '@shared/model/requests'
import { featureOn } from '@shared/model/features'
import { ROUTINE_BROKEN_TEXT, ROUTINE_UNREAD_TEXT, type RoutinesNow } from '@shared/model/routineSteps'
import type { Routine, RoutineVersion } from '@shared/model/routines'
import type { Step, StepOp } from '@shared/model/steps'
import { logicalDayOf } from '@shared/time/day'
import { changeSeries, changeSeriesWith } from '../features/series/seriesActions'
import { change, DAY_UNREADABLE, undoFiles, type CaseResult, type CaseUndoFile } from './cases'
import { BROKEN_FILE_TEXT, brokenRels, rawRecord, useData, type SaveAnswer } from './data'

/** What a change of steps did: saved (written or waiting for the folder), its outcomes, its „Cofnij” (`undoSteps`). */
export type StepsResult = Omit<CaseResult, 'id'>

const taskRel = (id: string): string => paths.record('request', id)

const result = ({ id: _id, ...r }: CaseResult): StepsResult => r

/** The day's file as this computer sees it now, else the one the window saw; neither – undefined (not readable now). */
async function dayNow(date: string, seen: RawRecord | null | undefined): Promise<RawRecord | null | undefined> {
  const files = await window.rd.dayFiles([date])
  return date in files ? (files[date] ?? null) : seen
}

/** A block's change of steps on its day: the day's file, and the task's record when the task goes with the block. */
function blockChange(date: string, block: PlanBlock, seen: RawRecord | null | undefined, make: (day: RawRecord | null, task: RawRecord | null) => ReturnType<typeof tickEdits>): Promise<StepsResult> {
  return change(async (put) => {
    const day = await dayNow(date, seen)
    if (day === undefined) return DAY_UNREADABLE
    const rel = block.task ? taskRel(block.task) : null
    const task = rel ? rawRecord(rel) : null
    const out = make(day, task)
    if ('error' in out) return out.error
    put(paths.day(date), day, out.day)
    if (rel && out.task) put(rel, task, out.task)
    return null
  }).then(result)
}

/**
 * The routines the window knows now (D473: the list of a block's routine without steps of its own) and whether „Rutyny” are put away (D1130): their steps
 * are not shown then, but the lists written still have them – they come back whole. The settings or a routine that cannot be read now are said to be so (T6892).
 */
export const routinesNow = (): RoutinesNow => {
  const d = useData.getState()
  const unread = (id: string) => (mayBeThere(d, 'routine', id) ? (brokenRels([paths.record('routine', id)]).length ? ROUTINE_BROKEN_TEXT : ROUTINE_UNREAD_TEXT) : null)
  return { routines: d.routines, away: d.unread.has(paths.settings) ? null : !featureOn(d.rd, 'routines'), unread }
}
/** … for what only the card and the switch of the version do: none while they are put away. */
const cardRoutines = (): readonly Routine[] => {
  const r = routinesNow()
  return r.away ? [] : r.routines
}

/**
 * A step of a block ticked off (`done`) or not on its day (the panel's box – D440): never a change of the block itself (a
 * block of the template or the series stays theirs, T786); a block of a task – the task's tick too (T792); a step of the
 * block's routine (D473) – the day keeps the routine's list from the first tick on (T1100). `seen` – the day's file as the
 * window knows it, for one not readable now. `finished` – saved, and the tick made the list whole (D474: the block then ends).
 */
export async function tickBlockStep(date: string, block: PlanBlock, stepId: string, done: boolean, seen?: RawRecord | null): Promise<StepsDone> {
  return withList(date, block, seen, (day, task) => tickEdits({ date, day, block, stepId, done, task, ...routinesNow() }))
}

/** What a tick or a routine's save did: as `StepsResult`, and the list after it with `finished` (saved and whole – D474). */
export type StepsDone = StepsResult & { finished: boolean; steps: Step[] }

/** A change of the block's ticks with what it left: its list and whether it is whole (`finished`), once saved. */
async function withList(date: string, block: PlanBlock, seen: RawRecord | null | undefined, make: (day: RawRecord | null, task: RawRecord | null) => ReturnType<typeof tickEdits>): Promise<StepsDone> {
  let left: { finished: boolean; steps: Step[] } = { finished: false, steps: [] }
  const r = await blockChange(date, block, seen, (day, task) => {
    const out = make(day, task)
    if (!('error' in out)) left = { finished: out.finished === true, steps: out.steps }
    return out
  })
  return { ...r, finished: r.saved && left.finished, steps: left.steps }
}

/**
 * A routine saved from its card in „Dziś” (D328, T1108 – „✓ Wszystkie”, „Zapisz zaznaczone”) as a change of the day's ticks
 * against what the card showed (T1112): the steps of `done` ticked off, those of `undone` (ticked when it was shown, taken off
 * there) not, every other tick of the day as it is – after the version picked; the ticks stay the day's, one state with the
 * panel (`stepsDone`). `steps` of the answer – the list after it (its „N z M”), `finished` – it is whole.
 */
export function saveRoutineSteps(date: string, block: PlanBlock, version: RoutineVersion, done: readonly string[], seen?: RawRecord | null, undone: readonly string[] = []): Promise<StepsDone> {
  return withList(date, block, seen, (day, task) => routineSaveEdits({ date, day, block, version, done, undone, task, routines: cardRoutines() }))
}

/**
 * A block's list changed on its day (D440: Enter – `addStepOp(title, after)`, a title – `rename`, a removal, a drag –
 * `moveStepOp(steps, id, to)`): the block written into the day's file as every change of a block of the day is (a block of
 * the template or of a series – for this day only, „Tylko to”); a block of a task – the same op on the task's list (T792);
 * the list of the block's routine (D473) – the routine's list with the change becomes the block's own (T1102).
 */
export function changeBlockSteps(date: string, block: PlanBlock, op: StepOp, seen?: RawRecord | null): Promise<StepsResult> {
  return blockChange(date, block, seen, (day, task) => blockStepsEdits({ date, day, block, op, task, ...routinesNow() }))
}

/**
 * The version of the block's routine picked on its day (D473, T1101 – „zwykła” / „na gorsze dni” above its list): the day keeps
 * that version's list; the ticks stay the day's.
 */
export function pickRoutineVersion(date: string, block: PlanBlock, version: RoutineVersion, seen?: RawRecord | null): Promise<StepsResult> {
  return blockChange(date, block, seen, (day) => routineVersionEdits({ date, day, block, version, routines: cardRoutines() }))
}

/**
 * The day and the file of the block a task is planned in now (`scheduledOf`, every move followed – each day of the way read
 * in this turn, `caseDays`); null – not planned (the block gone), or the way ends on a day gone by whose file is broken for
 * good (`CaseDays.broken` – never read again, never written: the task's change goes alone); `unreadable` – a day of the way
 * cannot be read for a moment: where the block stands is not known (its `movedTo` may send it to today or later, T769), so
 * nothing is written – the task and its block never part in silence (T792); `broken` – one from today on is broken: nothing
 * written either, said as a broken file (restore it from the history – waiting would not help).
 */
async function taskDay(id: string, today: string): Promise<{ date: string; raw: RawRecord | null; block: string } | null | 'unreadable' | 'broken'> {
  const r = requestFrom(rawRecord(taskRel(id)))
  if (!r?.day || !r.block) return null
  const files: Record<string, RawRecord | null> = {}
  for (let more: string | null = r.day; more && !(more in files); more = caseDayToRead(r, files)) {
    const read = await window.rd.caseDays([more])
    if (!(more in read.files)) {
      // Broken for good on a day gone by (never written – T769): the way ends there, the task's change goes alone; broken
      // from today on – nothing is written, „przywróć z historii”; not read for a moment – nothing either („spróbuj za chwilę”).
      if (read.broken?.includes(more)) return more < today ? null : 'broken'
      return 'unreadable'
    }
    files[more] = read.files[more] ?? null
  }
  // Every day of the way read: the block's day is known (or the block is gone).
  const s = scheduledOf(r, (d) => (d in files ? (files[d] ? dayFileFrom(files[d], d) : null) : undefined))
  // T5958: the block as `scheduledOf` found it – the rest's own block when the rest of the begun one went to another day (D1040).
  return s ? { date: s.day, raw: files[s.day] ?? null, block: s.block } : null
}

/** A task's change of steps: its record, and its block's day when the block goes with it (today or later – T769). */
function taskChange(id: string, make: (record: RawRecord, date: string | null, day: RawRecord | null, today: string, block: string | null) => ReturnType<typeof taskStepsEdits>): Promise<StepsResult> {
  return change(async (put) => {
    const rel = taskRel(id)
    const record = rawRecord(rel)
    if (!record) return 'Tej sprawy już nie ma.'
    const today = logicalDayOf(Date.now())
    const where = await taskDay(id, today)
    if (where === 'unreadable') return DAY_UNREADABLE
    if (where === 'broken') return BROKEN_FILE_TEXT
    const out = make(record, where?.date ?? null, where?.raw ?? null, today, where?.block ?? null)
    if ('error' in out) return out.error
    put(rel, record, out.record)
    if (where && out.day) put(paths.day(where.date), where.raw, out.day)
    return null
  }).then(result)
}

/** A task's list changed (the page „Sprawy”, D440): its block planned today or later gets the same change (T792). */
export function changeTaskSteps(id: string, op: StepOp): Promise<StepsResult> {
  return taskChange(id, (record, date, day, today, block) => taskStepsEdits({ record, op, date, day, today, block }))
}

/** A task's step ticked off or not (the page „Sprawy”): its block planned today or later too (T792). */
export async function tickTaskStep(id: string, stepId: string, done: boolean): Promise<StepsResult & { whole: { date: string; block: string; routine: string | null; steps: Step[] } | null }> {
  let whole: { date: string; block: string; routine: string | null; steps: Step[] } | null = null
  const r = await taskChange(id, (record, date, day, today, block) => {
    const out = taskTickEdits({ record, stepId, done, date, day, today, block })
    whole = !('error' in out) && out.block?.finished && date ? { date, block: out.block.id, routine: out.block.routine, steps: out.block.steps } : null
    return out
  })
  // D474 (T1113): the tick made the list of the task's block whole – saved, the caller ends the block as the panel's tick does.
  return { ...r, whole: r.saved ? whole : null }
}

/**
 * A template block's list changed (the page „Szablony”, D440): in the template's version from `from` (made when it is not
 * there yet, as every change of the page). The days made from it start with none ticked.
 */
export function changeTemplateSteps(templateId: string, from: string, blockId: string, op: StepOp): Promise<StepsResult> {
  return change((put) => {
    const rel = paths.record('template', templateId)
    const raw = rawRecord(rel)
    const t = raw ? templateFrom(raw) : null
    if (!raw || !t) return mayBeThere(useData.getState(), 'template', templateId) ? 'Szablonu nie da się teraz odczytać – nic nie zostało zapisane, spróbuj za chwilę.' : 'Tego szablonu już nie ma.'
    const out = templateStepsChanged(t, from, blockId, op, routinesNow())
    if ('error' in out) return out.error
    put(rel, raw, templateJson(out.template, raw))
    return null
  }).then(result)
}

/**
 * A series' list changed from an occurrence by its scope „To i następne” / „Cała seria” (D401, D404 – the panel asks the
 * scope; „Tylko to” is the day's own edit, `changeBlockSteps`): the series API with the op itself (`stepsOp`), laid on each
 * version's own list in the write's turn (T790, T517) – never a list copied from the block the window holds (an occurrence
 * begun today does not follow the series); its „Cofnij” toast says `text` (empty – none). The ticks stay the day's (T786).
 * `refused` – the series refused the scope (`ended`, `notFound` – the panel asks the scope again); a refusal of the change
 * itself (`invalid`), a send that failed or a question is none.
 */
export async function changeSeriesSteps(target: { date: string; blockId: string }, scope: Exclude<SeriesScope, 'only'>, op: StepOp, text: string): Promise<{ answer: SaveAnswer; refused: boolean }> {
  const { answer, result } = await changeSeriesWith(target, scope, { stepsOp: op }, text)
  // A refusal of the scope picked: the series ended, or it is not there any more – the panel asks again. A refusal of the
  // change itself (`invalid` – a full list, an unreadable file for a moment) keeps the scope.
  return { answer, refused: result?.code === 'ended' || result?.code === 'notFound' }
}

/**
 * A series' list changed from its list in „Szablony” (D443: the whole series from today, no boxes): the op on each
 * version's own list in the write's turn (T790); its „Cofnij” toast says `text` (empty – none).
 */
export function changeSeriesListSteps(seriesId: string, op: StepOp, text: string): Promise<SaveAnswer> {
  return changeSeries({ seriesId }, 'all', { stepsOp: op }, text)
}

/** „Cofnij” of one change of steps: each file back as it was before it – only while it stands as the change left it. */
export function undoSteps(undo: readonly CaseUndoFile[]): Promise<StepsResult> {
  return undoFiles(undo, ['day', 'request', 'template']).then(result)
}
