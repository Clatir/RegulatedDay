/**
 * The steps of a block's routine (D473, T1100–T1103): a block of a day with a routine and no list of its own – a block of a
 * template or a series too, never the block of a task (its list is the task's, T792, T1034) – shows the routine's steps in
 * „Kroki”. They are not copied when the block is made: until its day ticks one of them (or picks the version) the list is
 * the routine as it is now (a change of the routine changes the steps of every block not begun so); the first tick or the
 * choice of the version writes the list into the day's file (`routineSteps.<block>` = `{ routine, version, steps }`, T1100),
 * and from then on that day's block keeps it, whatever the routine becomes. A tick is the day's (`stepsDone`, T786) – the
 * block itself is never written by it. The list's ids are the routine's steps' own, so a tick follows its step through a
 * rename of the routine and the version picked „na gorsze dni” is the routine's other list (D93, D139: one click).
 */
import type { PlanBlock } from './plan'
import type { Routine, RoutineVersion } from './routines'
import { applyStepOp, stepMinOf, stepsFrom, stepTitleOf, withDone, type Step, type StepOp } from './steps'

/** The field of a day's file with the lists of its blocks' routines, written at the first tick or the version picked. */
export const ROUTINE_STEPS = 'routineSteps'

/** A block's routine list as its day keeps it (T1100): the routine it is of, its version, its steps (never ticked). */
export interface RoutineStepsEntry {
  routine: string
  version: RoutineVersion
  steps: Step[]
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The entries of a day's file (`routineSteps`), read tolerantly: one without a routine or a step is left out. */
export function routineStepsEntries(v: unknown): Record<string, RoutineStepsEntry> {
  const out: Record<string, RoutineStepsEntry> = {}
  if (!isPlain(v)) return out
  for (const [block, x] of Object.entries(v)) {
    if (!isPlain(x) || typeof x.routine !== 'string' || !x.routine) continue
    const steps = stepsFrom(x.steps)
    if (steps.length) out[block] = { routine: x.routine, version: x.version === 'worse' ? 'worse' : 'normal', steps }
  }
  return out
}

/** The version in force: the worse days' one only while the routine has it (as the card and the bar – `versionOf`). */
export const routineVersionIn = (r: Pick<Routine, 'worse'>, v: RoutineVersion): RoutineVersion => (v === 'worse' && r.worse.length ? 'worse' : 'normal')

/**
 * A version of a routine as a block's list: the routine's own ids (a tick follows its step), each name as the title (none –
 * „krok N”, as the card names it), its time, in the routine's order; nothing ticked.
 */
export function routineList(r: Pick<Routine, 'normal' | 'worse'>, version: RoutineVersion): Step[] {
  const steps = r[routineVersionIn(r, version)]
  return steps.map((x, k) => {
    const s: Step = { id: x.id, title: stepTitleOf(x.name) || `krok ${k + 1}`, order: k, done: false }
    const min = stepMinOf(x.min)
    return min === undefined ? s : { ...s, min }
  })
}

/** What a block's list of its routine is now (D473): the steps with the day's ticks, the version, whether the day keeps it. */
export interface RoutineSteps {
  /** The routine's id (the block's). */
  routineId: string
  /** The routine's record (null: gone – a list the day keeps shows still, without the choice of the version). */
  routine: Routine | null
  version: RoutineVersion
  steps: Step[]
  /** The day's file keeps the list (`routineSteps.<block>`): a change of the routine no longer changes it. */
  kept: boolean
}

/**
 * The list of `b`'s routine on its day (D473), or null when its list is not the routine's: a block with steps of its own, of
 * a task, without a routine, or whose routine is not there (any more) or has no steps – and its day does not keep a list of
 * that routine. `done` – the day's ticks of the block.
 */
export function routineStepsOf(
  b: Pick<PlanBlock, 'id' | 'routine' | 'task' | 'steps'>,
  routines: readonly Routine[],
  entries: Readonly<Record<string, RoutineStepsEntry>> | undefined,
  done: ReadonlySet<string> = new Set()
): RoutineSteps | null {
  if (!b.routine || b.task || b.steps.length) return null
  const routine = routines.find((r) => r.id === b.routine) ?? null
  const kept = entries?.[b.id]
  if (kept && kept.routine === b.routine) return { routineId: b.routine, routine, version: kept.version, steps: withDone(kept.steps, done), kept: true }
  if (!routine || !routine.normal.length) return null
  return { routineId: b.routine, routine, version: 'normal', steps: withDone(routineList(routine, 'normal'), done), kept: false }
}

/** A block with a list of its own – of a day, a template, a series (no id, no task). */
type OwnList = { id?: string; routine?: string | null; task?: string | null; steps: Step[] }

/** The routine's list as it goes into a list of the block's own: each step says where it is from (T6893). */
export const routineCopy = (steps: readonly Step[]): Step[] => steps.map((s) => ({ ...s, fromRoutine: true as const }))

/**
 * `b`'s own list without the steps of its routine – all it shows while „Rutyny” are put away (D1130). A list of its own that began as the routine's (T1102)
 * holds the routine's steps: those that say so (`fromRoutine`, T6893 – also ones the routine dropped since), and by their ids, which every copy of the block keeps, those
 * of the routine as it is now, in both versions, and of the list its day keeps (`entries`). Only a view: what is written is always the whole list, so everything is
 * there again once „Rutyny” come back.
 */
export function stepsBesideRoutine(b: OwnList, routines: readonly Routine[], entries?: Readonly<Record<string, RoutineStepsEntry>> | undefined): Step[] {
  if (!b.routine || b.task || !b.steps.length) return b.steps
  const r = routines.find((x) => x.id === b.routine)
  const kept = b.id ? entries?.[b.id] : undefined
  const ids = new Set([...(r?.normal ?? []), ...(r?.worse ?? []), ...(kept?.routine === b.routine ? kept.steps : [])].map((s) => s.id))
  const its = (s: Step) => s.fromRoutine === true || ids.has(s.id)
  return b.steps.some(its) ? b.steps.filter((s) => !its(s)) : b.steps
}

/** What a change of a block's list has to know of its routine, so that it never writes only what is seen (D1130) nor takes „not readable now” for „none” (T6892). */
export interface RoutinesNow {
  routines: readonly Routine[]
  /** „Rutyny” are put away; null – the settings cannot be read now, so it is not known. */
  away: boolean | null
  /** Why the routine of this id, not among `routines`, cannot be told now (its file unreadable, not come from OneDrive yet); null – it is gone. Left out – gone. */
  unread?: (routine: string) => string | null
}
/** … with „Rutyny” shown: a list of its own is all of it. */
const SHOWN: RoutinesNow = { routines: [], away: false }

/** Why a list is not changed while its routine, or whether you see the routine's steps at all, is not known. */
export const ROUTINE_UNREAD_TEXT = 'Rutyny tego bloku nie da się teraz odczytać – nic nie zostało zapisane, spróbuj za chwilę.'
export const ROUTINE_BROKEN_TEXT = 'Plik rutyny tego bloku jest uszkodzony – nic nie zostało zapisane, przywróć go z historii.'
export const SETTINGS_UNREAD_TEXT = 'Ustawienia są teraz nieczytelne – nic nie zostało zapisane, spróbuj za chwilę.'

/**
 * Why `b`'s list cannot be changed now (T6892), or null: its steps may be the routine's, and the routine is not known – written without them, the list would take them
 * off the block. `its` – the change needs the routine's steps: always with „Rutyny” put away (what you do not see has to stay), else only when the block has none of its own.
 */
export function routineUnread(b: Pick<OwnList, 'routine' | 'task'>, now: RoutinesNow, its: boolean = now.away !== false): string | null {
  if (!b.routine || b.task) return null
  if (now.away == null) return SETTINGS_UNREAD_TEXT
  return its && !now.routines.some((r) => r.id === b.routine) ? (now.unread?.(b.routine) ?? null) : null
}

/**
 * `b`'s own list changed by `op` where there is no day (a template, a series, a new block). While „Rutyny” are put away you do not see that the block takes its steps
 * from its routine: written alone, your step would be the whole list and take the routine's off every day to come – so it goes after the routine's, as on a day
 * (T1102, T6885); the routine not known now – refused (T6892). With your last step removed nothing but the routine's is left – as it was when copied, maybe not as it is
 * now (T6893): written as none, so that the block follows the routine as before – only while there is a routine with steps to follow: of one that is gone they stay in the
 * block (T6894), else they would be lost for good and not merely unseen.
 */
export function ownStepsChanged(b: OwnList, op: StepOp, now: RoutinesNow = SHOWN): { steps: Step[] } | { error: string } {
  const why = routineUnread(b, now)
  if (why) return { error: why }
  if (!now.away || !b.routine || b.task) return applyStepOp(b.steps, op)
  const r = now.routines.find((x) => x.id === b.routine)
  const next = applyStepOp(b.steps.length || !r ? b.steps : routineCopy(routineList(r, 'normal')), op)
  return 'error' in next || op.op !== 'remove' || !r?.normal.length || stepsBesideRoutine({ ...b, steps: next.steps }, now.routines).length ? next : { steps: [] }
}

/** A block's own list as the places without a day show it (a template, a series, a tile of „Tydzień”, the search): whole – while „Rutyny” are put away, beside the routine's. */
export const ownSteps = (b: OwnList, routines: readonly Routine[], away: boolean): Step[] => (away ? stepsBesideRoutine(b, routines) : b.steps)

/**
 * The steps `b` shows on its day (D440, D473): its own list (with the day's ticks, `dayPlan`), else its routine's. `away` – „Rutyny” are put away (D1130):
 * only its own steps beside the routine's.
 */
export function shownSteps(
  b: Pick<PlanBlock, 'id' | 'routine' | 'task' | 'steps'>,
  routines: readonly Routine[] | undefined,
  day: { routineSteps?: Readonly<Record<string, RoutineStepsEntry>>; stepsDone?: Readonly<Record<string, readonly string[]>> } | null | undefined,
  away = false
): Step[] {
  if (away) return stepsBesideRoutine(b, routines ?? [], day?.routineSteps)
  if (b.steps.length || !b.routine) return b.steps
  return routineStepsOf(b, routines ?? [], day?.routineSteps, new Set(day?.stepsDone?.[b.id] ?? []))?.steps ?? b.steps
}
