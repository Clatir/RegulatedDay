/**
 * „Długość z historii” (N6, D569, D625; part of E9 – time only, the costs wait for K): how long the blocks of a subcategory really
 * ran on the days gone by. A sample is a block you finished (`BlockFact.finished`, the ✓ of D484, by an end of yours – „Skończyłem”,
 * „Dalej”, „Koniec pracy”, its last step, an answer; T2919): never one still running, parked or cancelled (before or after its start), ended
 * by an absence, the close of the app or idleness, ended by the app at its planned end without your reaction (an end with `autoRule`: a
 * fixed block, a session, a commute „według planu”, a block of a chain away from the computer, one behind in a group – its length is the
 * plan's), nor one the ritual said „odbył się” (a start `how: 'plan'`), nor a buffer of decompression (its length is the settings', T2913).
 * Its minutes = the minutes it ran (`ranMinutes`: from the start to the end without the pauses, a request inside it counted as the pause
 * it is), by the subcategory its start wrote. Beside the measures, how many blocks of each subcategory were finished, whatever ended or wrote them
 * (`done` – what you do most, for the answers of „Co tu było?”, D1114; a block put in after the fact counts there, by the subcategory its entry in the
 * plan says now – T6667). Only the log of the day (`foldFacts`) – no settings, no engine of the day: cheap enough for the main process. Pure.
 */
import { compareEvents, isKnown, type AnyEvent, type LogEvent } from '../model/events'
import type { PlanBlock } from '../model/plan'
import { MINUTE } from '../time/zone'
import { REQUEST_CATEGORY } from '../model/categories'
import { foldFacts, ranMinutes, type BlockFact, type DayFacts } from './facts'
import { gridOf } from './grid'

/** How many days back from today (today not in it) the history looks. */
export const DURATION_HISTORY_DAYS = 90

/** One block finished on a day gone by. Plain data (it travels to the window). */
export interface DurationSample {
  category: string
  minutes: number
  /** A block of requests whose start named exactly one request: the measure of one request's „Szacunek”. */
  oneRequest?: true
  /** Finished, but no measure of the time (the plan's times, an end of the app): only counted (`DurationHistory.done`). */
  unmeasured?: true
}

/**
 * The samples of the window, as the window asks for them: the minutes by subcategory (in the order of the days) and the blocks of
 * one request apart. `from`–`to` – the first and the last day looked at (`to` – the day before the logical day it was counted on);
 * `days` – how many of them were read now, `unreadable` – how many could not be read now (never read as empty), `missing` – how many of
 * those had no blocks counted before either (the others come from the memory of the main process, T2930, T2936).
 */
export interface DurationHistory {
  /** The data folder it was counted for (the main process says it, T2931): the window keeps no other folder's. */
  folder?: string
  from: string
  to: string
  days: number
  unreadable: number
  missing: number
  byCategory: Record<string, number[]>
  oneRequest: number[]
  /** How many blocks of each subcategory were finished, the unmeasured ones too. */
  done?: Record<string, number>
}

/** Whether the day holds a block put in after the fact: what it was, the plan of the day says (`addedAsPlanned`) – `blockDurations` needs it. */
export const holdsAdded = (events: readonly AnyEvent[]): boolean => events.some((e) => isKnown(e) && e.k === 'block.start' && e.past === true)

/** The plan of the day, where a block put in after the fact has its subcategory (`holdsAdded`). */
type DayPlan = ReadonlyArray<Pick<PlanBlock, 'id' | 'categoryId'>>

/** The blocks finished on one day (its whole log: a correction made after the freeze is the better measure – T2905). `plan` – the day's (`holdsAdded`). */
export const blockDurations = (date: string, events: readonly AnyEvent[], plan: DayPlan = []): DurationSample[] => finishedBlocks(date, events, foldFacts(gridOf(date), events), plan).map((m) => m.sample)

/** Its measures of the time by their blocks (D1129: „Co poprawić” of the week asks for the days of one block of a template) – one rule of what is a measure. */
export const measuredBlocks = (date: string, events: readonly AnyEvent[], facts: DayFacts = foldFacts(gridOf(date), events)): Array<{ block: string; sample: DurationSample }> =>
  finishedBlocks(date, events, facts, []).filter((m) => !m.sample.unmeasured)

function finishedBlocks(date: string, events: readonly AnyEvent[], facts: DayFacts, plan: DayPlan): Array<{ block: string; sample: DurationSample }> {
  // The start each block's facts stand on: the first one not undone (as `blockEvidence` reads it).
  const starts = new Map<string, Extract<LogEvent, { k: 'block.start' }>>()
  for (const e of events) {
    if (!isKnown(e) || e.k !== 'block.start' || facts.undone.has(e.id)) continue
    const was = starts.get(e.block)
    if (!was || compareEvents(e, was) < 0) starts.set(e.block, e)
  }
  const ends = new Map<string, Extract<LogEvent, { k: 'block.end' }>>()
  // An end you gave afterwards (`block.fix` with the end – „Skończył się o …”): a measure, whatever wrote the end it corrects (T2936).
  const endFixed = new Set<string>()
  for (const e of events) {
    if (!isKnown(e) || facts.undone.has(e.id)) continue
    if (e.k === 'block.end') ends.set(e.id, e)
    else if (e.k === 'block.fix' && e.end != null) endFixed.add(e.block)
  }
  /** Whether the minutes of a finished block measure its time. */
  const measured = (f: BlockFact): boolean => {
    const end = f.endId ? ends.get(f.endId) : undefined
    if (end && !endFixed.has(f.id)) {
      // The app ended it itself (an automatic action – `autoRule`): at the planned end, no measure of the time (T2919).
      if (end.autoRule != null) return false
      // A fixed block clicked after its planned end: the click is cut to that end (`endInstant` – an end written a minute or more
      // after its instant), the plan's length (T2935).
      if (f.planned?.fixed && typeof end.fin === 'boolean' && end.t - end.at >= MINUTE) return false
    }
    // „odbył się” of the ritual – the plan's times.
    return starts.get(f.id)?.how !== 'plan'
  }
  const out: Array<{ block: string; sample: DurationSample }> = []
  for (const f of facts.blocks.values()) {
    // A buffer of decompression (D386, T2913) – a length the plan set, laid by the app: neither a measure nor something you chose to do.
    if (!f.finished || f.startedAt == null || f.endedAt == null || !f.planned || f.planned.decompress) continue
    const minutes = ranMinutes(f, f.endedAt)
    if (minutes <= 0) continue
    if (!measured(f)) {
      out.push({ block: f.id, sample: { category: (f.addedPast ? plan.find((b) => b.id === f.id)?.categoryId : null) ?? f.planned.categoryId, minutes, unmeasured: true } })
      continue
    }
    const sample: DurationSample = { category: f.planned.categoryId, minutes }
    if (f.planned.categoryId === REQUEST_CATEGORY && f.planned.requests?.length === 1) sample.oneRequest = true
    out.push({ block: f.id, sample })
  }
  return out
}

/** The samples of the days put together (the days in their order) – the days read now and those remembered. */
export function durationHistoryOf(from: string, to: string, days: ReadonlyArray<readonly DurationSample[]>, counts: { read: number; unreadable: number; missing: number }): DurationHistory {
  const byCategory: Record<string, number[]> = {}
  const oneRequest: number[] = []
  const done: Record<string, number> = {}
  for (const day of days)
    for (const s of day) {
      done[s.category] = (done[s.category] ?? 0) + 1
      if (s.unmeasured) continue
      ;(byCategory[s.category] ??= []).push(s.minutes)
      if (s.oneRequest) oneRequest.push(s.minutes)
    }
  return { from, to, days: counts.read, unreadable: counts.unreadable, missing: counts.missing, byCategory, oneRequest, done }
}
