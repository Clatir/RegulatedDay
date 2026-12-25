/**
 * „Zatwierdź” of the morning plan (D1108, D1110): one click writes the answers of the list as they stand (`morningWrite` – the pure answer the card, the
 * palette's „Zatwierdź plan” and the bar share) and approves the boundary; one „Cofnij” (the toast, the window's stack – Ctrl+Z) takes back all it wrote.
 *
 * The order: the check-in, yesterday's blocks, the days closed, the answers in the days' files with the sprawy moved to „Dziś” (one save), the goals, the
 * changes of the plan you chose (the day of regeneration, „Gorszy dzień”, „Ułóż”, the sprawy ticked), and the approval last – of the day read again after
 * them. A write that fails says why and stops the rest: never an approval without its answers. An answer given meanwhile elsewhere (another device) is no
 * failure: it stays as it is, is not counted and not in „Cofnij”. The answers written are chosen no more (`spendMorning`) – a question that comes back that
 * day asks with „bez zmian”; „Cofnij” brings them back with their rows (`returnMorning`). „Strona B” is written only while the week has nothing to correct („Co
 * poprawić”, D1129), counted once more after the closes (`fixesLeave`): a fix the card did not show leaves the row waiting.
 */
import type { RawRecord, TimerResult } from '@shared/api'
import { dateOfFile, filesBack, type FileStep } from '@shared/data/filesBack'
import { paths } from '@shared/data/paths'
import { listedRaw } from '@shared/engine/cases'
import { dayPlan } from '@shared/engine/createDay'
import { fewerOn } from '@shared/engine/modes'
import { CHECKIN_ROW, fixesLeave, LIGHTER_ROW, MORNING_PART_BACK, MORNING_UNDO_LEFT, morningSavedText, ORDER_ROW, QUEUE_ROW, WORSE_ROW, writesSideB, type MorningWrite } from '@shared/engine/morningList'
import { approveEvents, boundaryClock } from '@shared/engine/morningInput'
import { freeStart } from '@shared/engine/planEdit'
import { CLOSE_UNDO } from '@shared/engine/ritual'
import { GOAL_AREAS, type GoalsPatch } from '@shared/model/goals'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { DAY_UNREADABLE, planMorning, undoFiles, undoStands, type MorningResult } from '../../store/cases'
import { dayFilesNow, editOf, isSaved, logEvents, outcomeFate, rawRecord, recordsNow, reloadData, trySaveGoals, trySaveWith, useData } from '../../store/data'
import { readDay, type DayModel } from '../../store/day'
import { UndoNotDone } from '../../store/groupLine'
import { keptMorning, returnMorning, spendMorning, toast, UNDO_MS, undoToast, type MorningKept } from '../../store/ui'
import type { Names } from '../plan/blockView'
import { sayRefused } from '../ritual/answerGuard'
import { holdDays } from '../ritual/useUnclosedDays'
import { endBlockQuiet } from './blockNow'
import { arrangeDayBlocks, energyOrderFor, PLAN_CHANGED_TEXT, variantStarts } from './dayActions'
import { toRegenDay } from './regenDay'
import { weekFixesNow } from './useWeekFixes'
import { acceptWorseDay } from './worseDayActions'

export { approveEvents }

/** „Zatwierdź” stands: the boundary to approve, or answers to write (also with the plan approved already – a check-in taken back, a holiday just come near). */
export const approveShown = (model: DayModel, write: Pick<MorningWrite, 'rows'> | null): boolean => approveEvents(model) != null || (write?.rows.length ?? 0) > 0

/** The sprawy ticked on the open list „Sprawy do planu” – they go in with the click. */
export interface MorningQueue {
  requests: readonly string[]
  tasks: readonly string[]
  /** The minutes they take together – the first free place of the day is looked for with it. */
  minutes: number
  /** What became of them (the card says the ones left out). */
  said: (r: MorningResult) => void
}

/** What „Cofnij” of one step came to: `back` – taken back (or gone already), `stays` – cannot be any more (said), `again` – not now (said): another try. */
type StepBack = 'back' | 'stays' | 'again'
/** One write of the click to take back, with the rows it answered. */
interface Step {
  rows: readonly string[]
  back: () => Promise<StepBack>
}

/** The first words of a failed write – the step stops the rest. */
class Stopped extends Error {}

const wordsOf = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** A call of the main process: thrown – said and the rest stopped (the folder is not there; nothing more is written). */
async function call<T>(what: () => Promise<T>): Promise<T> {
  try {
    return await what()
  } catch (e) {
    toast(`Nie zapisano: ${wordsOf(e)}`, 'error', 8000)
    throw new Stopped()
  }
}

interface Refusal {
  why: string | null
  code?: string
}
/** A refusal that says it cannot be taken back any more (`clickGone`) – any other one (a log not read whole now) is worth another try. */
const goneFor = (r: Refusal): boolean => r.code === 'clickGone'

/** A „Cofnij” by the main process; `final` – whether its refusal is for good, `gone` – what it then comes to (`back` – it is taken back already, not said). */
async function takeBack(what: () => Promise<Refusal & { ok: boolean }>, final: (r: Refusal) => boolean = goneFor, gone: StepBack = 'stays'): Promise<StepBack> {
  try {
    const r = await what()
    if (r.ok || (final(r) && gone === 'back')) return 'back'
    toast(`Nie cofnięto: ${r.why ?? 'spróbuj za chwilę'}`, 'info', 6000)
    return final(r) ? gone : 'again'
  } catch (e) {
    toast(`Nie cofnięto: ${wordsOf(e)}`, 'error', 8000)
    return 'again'
  }
}

/** A place's own undo as a step (`toRegenDay`, `acceptWorseDay`, `arrangeDayBlocks`): `false` or words – it stays (said); thrown or `UNDO_KEPT` – another try. */
async function ownUndo(undo: () => unknown): Promise<StepBack> {
  try {
    const r = await undo()
    if (typeof r === 'object' && r != null && 'text' in r) return (toast(String(r.text), 'info', 6000), 'back')
    if (typeof r === 'string') toast(r, 'info', 6000)
    return r === UNDO_KEPT ? 'again' : r === false || typeof r === 'string' ? 'stays' : 'back'
  } catch (e) {
    if (!(e instanceof UndoNotDone)) toast(`Nie cofnięto: ${wordsOf(e)}`, 'error', 8000)
    return 'again'
  }
}

/** The files of the answers taken back in one save – all of them or none (`filesBack` of `shared/data/filesBack.ts`: a sprawa moved to „Dziś” never apart from the day's answers). */
async function answersBack(files: readonly FileStep[]): Promise<StepBack> {
  let fate: 'stood' | 'changed' | 'unreadable' = 'stood'
  const out = await trySaveWith(async () => {
    const back = filesBack(files, await recordsNow(files.map((f) => f.rel)).catch(() => null))
    fate = typeof back === 'string' ? back : 'stood'
    return typeof back === 'string' ? [] : back
  })
  if ((fate as string) === 'changed') return (toast(PLAN_CHANGED_TEXT, 'info', 6000), 'stays')
  if ((fate as string) === 'unreadable') return (toast(DAY_UNREADABLE, 'error', 6000), 'again')
  return isSaved(out) ? 'back' : 'again'
}

/** The goals of the click taken back: each number while it is as the click wrote it (one changed since on „Tydzień” stays). */
async function goalsBack(month: string, patch: GoalsPatch): Promise<StepBack> {
  const now = useData.getState().rd.goals[month]
  const back: GoalsPatch = {}
  for (const a of GOAL_AREAS) if (patch[a] != null && now?.[a] === patch[a]) back[a] = null
  if (patch.skipped && now?.skipped) back.skipped = false
  if (!Object.keys(back).length) return (toast('Cele zmieniły się od „Zatwierdź” – zostają, jak są.', 'info', 6000), 'stays')
  return isSaved(await trySaveGoals(month, back)) ? 'back' : 'again'
}

export { MORNING_PART_BACK, MORNING_UNDO_LEFT }

/**
 * The click. `write` – what the list says it writes (`morningWrite`), `queue` – the sprawy ticked on its open list. True – all of it is written (an answer
 * given meanwhile elsewhere counts as written); false – something was refused or failed (said), it waits on the card.
 */
export const approveMorning = (model: DayModel, names: Names, write: MorningWrite, queue: MorningQueue | null = null): Promise<boolean> => holdDays(() => approveAll(model, names, write, queue))

async function approveAll(model: DayModel, names: Names, write: MorningWrite, queue: MorningQueue | null): Promise<boolean> {
  const date = model.date
  const seen = model.data.dayFile
  const kept = keptMorning(date)
  const steps: Step[] = []
  const step = (rows: readonly string[], back: Step['back']) => steps.push({ rows, back })
  const written = new Set<string>()
  // Rows already answered elsewhere: neither written nor waiting.
  const gone = new Set<string>()
  let whole = true
  let approved = false
  let boundary: string | null = null
  try {
    if (write.checkin) {
      const { answers, fewer } = write.checkin
      const r = await call(() => window.rd.checkin(date, answers))
      if (r.ok) {
        written.add(CHECKIN_ROW)
        step([CHECKIN_ROW], () => takeBack(() => window.rd.undoCheckin(date, [...r.written])))
      } else if (r.code === 'done') gone.add(CHECKIN_ROW)
      else {
        toast(`Nie zapisano: ${r.why ?? 'check-in nie wszedł'}`, 'error', 8000)
        throw new Stopped()
      }
      if (r.ok && fewer && !fewerOn(model.ctx.events)) {
        const f = await window.rd.timer({ a: 'fewer', day: date }).catch((e: unknown): Pick<TimerResult, 'ok' | 'why'> => ({ ok: false, why: wordsOf(e) }))
        if (f.ok) step([], () => takeBack(() => window.rd.timer({ a: 'better', day: date })))
        else toast(`Nie włączono „mniej pytań”: ${f.why ?? ''}`, 'error', 8000)
      }
    }
    // The days with a block this click ended, and those whose block it could not end.
    const ended = new Set<string>()
    const runs = new Set<string>()
    for (const b of write.finish) {
      const r = await call(() => endBlockQuiet(b.day, b.block, b.end, b.task))
      if (r.why != null) {
        whole = false
        runs.add(b.day)
        toast(`Nie zakończono: ${r.why}`, 'error')
        continue
      }
      if (!r.undo) gone.add(b.row)
      else {
        written.add(b.row)
        ended.add(b.day)
        const undo = r.undo
        step([b.row], () => ownUndo(undo))
      }
    }
    for (const c of write.closes) {
      // Its block runs on (said): „jak zapisano” waits with it – never a day closed over a block you said you ended.
      if (c.how === 'asWritten' && runs.has(c.date)) {
        whole = false
        continue
      }
      // Work running had no end to show on the row (D1110); this click gave it one – the close goes without „none”. Ended elsewhere (`gone`) – its hour is
      // still judged: you did not see it.
      const { end, ...rest } = c.options
      const options = end === null && ended.has(c.date) ? rest : c.options
      const r = await call(() => window.rd.closeDay(c.date, c.how, options))
      if (r.ok) {
        written.add(c.row)
        if (r.written.length) step([c.row], () => takeBack(() => window.rd.undoClose(c.date, [...r.written]), (x) => (Object.values(CLOSE_UNDO) as Array<string | null>).includes(x.why)))
      } else if (r.code === 'closed') gone.add(c.row)
      else {
        // The day stays on the card with its new words; the rest of the morning is not its hostage.
        whole = false
        sayRefused(r)
      }
    }
    // The week as the closes left it: a fix no one has seen is never closed for the week by this click.
    const leave = writesSideB(write) ? fixesLeave(await weekFixesNow(date, seen, names)) : null
    if (leave) {
      whole = false
      toast(leave.why, 'info', 8000)
    }
    if (write.files.length || write.today.length) {
      const sent: { files: Array<FileStep & { rows: readonly string[] }>; rows: Set<string>; gone: Set<string> } = { files: [], rows: new Set(), gone: new Set() }
      const out = await trySaveWith(async () => {
        Object.assign(sent, { files: [], rows: new Set(), gone: new Set() })
        const now = await dayFilesNow(
          write.files.map((f) => f.date),
          (d) => (d === date ? seen : null)
        )
        const put = (rel: string, before: RawRecord | null, after: RawRecord, rows: readonly string[]) => {
          const entry = editOf(rel, before, after)
          for (const r of rows) sent.rows.add(r)
          if (entry) sent.files.push({ rel, entry, made: after, rows })
        }
        for (const f of write.files) {
          const before = now[f.date] ?? null
          const made = f.edit(before, leave?.row)
          // A question answered meanwhile elsewhere is written there – none of this click, and it does not wait.
          for (const r of f.asks) if (r !== leave?.row && !made.rows.includes(r)) sent.gone.add(r)
          if (made.rows.length) put(paths.day(f.date), before, made.raw, made.rows)
        }
        for (const t of write.today) {
          const rel = paths.record('request', t.id)
          const before = rawRecord(rel)
          if (before) put(rel, before, listedRaw({ ...before }, 'today', Date.now()), [t.row])
          else sent.gone.add(t.row)
        }
        return sent.files.map((f) => f.entry)
      })
      // The files of one save stand or fall each on its own: what went in has its „Cofnij” also when a neighbour did not (as on the bar).
      const laid = sent.files.filter((_, i) => out != null && outcomeFate(out[i]) === 'saved')
      const waits = new Set(sent.files.filter((f) => !laid.includes(f)).flatMap((f) => f.rows))
      for (const r of sent.rows) if (!waits.has(r)) written.add(r)
      for (const r of sent.gone) gone.add(r)
      // Today's file goes back with the sprawy of the click (all or none); a holiday's file is a day of its own.
      const own = laid.filter((f) => dateOfFile(f.rel) == null || f.rel === paths.day(date))
      for (const group of [...laid.filter((f) => !own.includes(f)).map((f) => [f]), own]) if (group.length) step(group.flatMap((f) => f.rows), () => answersBack(group))
      if (!isSaved(out)) throw new Stopped()
    }
    if (write.goals) {
      const { row, month, patch } = write.goals
      if (!isSaved(await trySaveGoals(month, patch))) throw new Stopped()
      written.add(row)
      step([row], () => goalsBack(month, patch))
    }
    // The changes of the plan you chose: each on the day as the ones before it left it.
    const fresh = async (): Promise<DayModel> => {
      const m = await readDay(date)
      if (m) return m
      toast('Dnia nie da się teraz policzyć – reszta poranka czeka, spróbuj za chwilę.', 'error', 8000)
      throw new Stopped()
    }
    const collect = (row: string) => (_text: string, undo: () => unknown) => {
      written.add(row)
      step([row], () => ownUndo(undo))
    }
    const { rd, templates } = useData.getState()
    if (write.regenDay) {
      await toRegenDay(await fresh(), rd, templates, collect(LIGHTER_ROW))
      if (!written.has(LIGHTER_ROW)) throw new Stopped()
    }
    if (write.worseDay) {
      if (!(await acceptWorseDay(date, (await fresh()).data.dayFile, collect(WORSE_ROW)))) throw new Stopped()
    }
    if (write.order) {
      const day = await fresh()
      const variant = energyOrderFor(day, names)
      // The day already so, or no better order after the changes above – nothing to do.
      if (variant) {
        const r = await arrangeDayBlocks(date, day.data.dayFile, variantStarts(day.ctx.plan, variant), variant.label, day.ctx, collect(ORDER_ROW))
        if (!written.has(ORDER_ROW) && !r.already) throw new Stopped()
      }
      if (!written.has(ORDER_ROW)) gone.add(ORDER_ROW)
    }
    if (queue && queue.requests.length + queue.tasks.length > 0) {
      const day = await fresh()
      const r = await planMorning(date, day.data.dayFile, queue, freeStart(day.state, day.state.now, queue.minutes), (d, file) => (d === date ? dayPlan(day.ctx.snapshot, file) : undefined))
      queue.said(r)
      if (!r.saved) throw new Stopped()
      if (r.made) {
        written.add(QUEUE_ROW)
        step([QUEUE_ROW], async () => {
          const stands = await undoStands(r.undo)
          if (stands == null) return (toast(DAY_UNREADABLE, 'error', 6000), 'again')
          if (!stands) return (toast(PLAN_CHANGED_TEXT, 'info', 6000), 'stays')
          return (await undoFiles(r.undo, ['day', 'request'])).saved ? 'back' : 'again'
        })
      }
    }
    // The approval of the day as it is after the answers (a session called off moves the boundary); not readable now – as the card shows it.
    const day = written.size || gone.size ? ((await readDay(date)) ?? model) : model
    const events = approveEvents(day)
    if (events) {
      if (!(await logEvents(events))) throw new Stopped()
      approved = true
      boundary = boundaryClock(day, day.state.boundary.proposal!)
      // Opened again already (the card's „Cofnij zatwierdzenie”): nothing of it is left.
      step([], () => takeBack(() => window.rd.timer({ a: 'undoApproval', day: date }), goneFor, 'back'))
    }
  } catch (e) {
    if (!(e instanceof Stopped)) throw e
    whole = false
  }
  // The sprawy ticked are one more answer of the click; the rows answered elsewhere are none of it.
  const of = write.rows.filter((r) => !gone.has(r)).length + (written.has(QUEUE_ROW) ? 1 : 0)
  const taken = new Set<string>()
  if (steps.length) {
    const click: MorningClick = { date, kept, steps, of: steps.length, stays: 0, taken }
    undoToast(morningSavedText({ written: written.size, of, approved, boundary }), () => undoMorning(click))
  }
  // The card reads what was written; the button stays held until then.
  await reloadData()
  // „Cofnij” may have run in the time of that read: the rows it took back stand chosen as at the click, and stay so (T6901).
  spendMorning(date, [...written, ...gone].filter((r) => !taken.has(r)))
  return whole
}

/** A click to take back: its steps left (the last first), of how many, how many cannot be taken back any more (over all the tries), and your answers of it. */
interface MorningClick {
  date: string
  kept: MorningKept
  steps: Step[]
  of: number
  stays: number
  /** The rows taken back so far (over all the tries). */
  taken: Set<string>
}

/**
 * One „Cofnij” of the click: its steps from the last to the first, the rows taken back chosen as they were at it. A step that cannot be read now stops it
 * there – the rest waits for another try, by a message with its own „Cofnij” (the same change of the window's stack).
 */
const undoMorning = (click: MorningClick): Promise<typeof UNDO_KEPT | typeof UNDO_DONE | void> => holdDays(() => undoSteps(click))

async function undoSteps(click: MorningClick): Promise<typeof UNDO_KEPT | typeof UNDO_DONE | void> {
  const { date, kept, steps } = click
  const back: string[] = []
  let left = false
  while (steps.length && !left) {
    const { rows, back: undo } = steps.at(-1)!
    const r = await undo()
    left = r === 'again'
    if (left) break
    if (r === 'back') {
      back.push(...rows)
      for (const x of rows) click.taken.add(x)
    } else click.stays++
    steps.pop()
  }
  if (back.length) returnMorning(date, back, kept)
  await reloadData()
  if (left) return (toast(MORNING_UNDO_LEFT, 'error', UNDO_MS, { label: 'Cofnij', run: () => undoMorning(click) }), UNDO_KEPT)
  if (click.stays === click.of) return
  if (click.stays) toast(MORNING_PART_BACK, 'info', 6000)
  return UNDO_DONE
}
