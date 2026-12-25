/**
 * The closing ritual (spec „Rytuał zamknięcia”, D246, D249, D254, D266, D272, T383): the rows of a day that wait for you
 * – the end of work, the boundary, blocks without an answer to „Dalej?” with their time to explain (one summary row),
 * absences, blocks away from the computer ended by a limit or the bedtime, blocks broken off by a close of the app,
 * minutes of fixed blocks after the boundary without „Potwierdź”, skipped blocks, parked blocks anchored to ones that
 * passed, requests with „osoba: ?”, and the evening's rest – each with its choices. An answer is written as the events
 * the bar's questions write (`question.answer`, `block.end`, `work.end` …); a row's own `question.answer` (id
 * `ritual:<day>:<kind>:<key>`) marks it touched. Closing the day (`ritual.close`) takes untouched rows as written.
 *
 * The effect of a ✓ is the day's outcome as it would be frozen (as written) with the row's ✓ against without it – in
 * the evening with the plan's forecast to the bedtime (spec „skutek ✓ dla dnia liczy ta sama funkcja oceny co
 * zamrożenie”). Pure: the main process writes what it returns.
 */
import { CLOSE_HOWS, isKnown, PARK_LIST_FROM, type AnyEvent, type CloseHow, type FeltCost } from '../model/events'
import type { CarriedEntry, PlanBlock } from '../model/plan'
import { DEFAULT_SETTINGS } from '../model/settings'
import { questionId } from '../model/ids'
import { dayStart } from '../time/day'
import { addDays } from '../time/zone'
import { activityOf, merge, useWithin, type Activity } from './activity'
import { answerEvents, selfEndAsksReturn, type Question } from './auto'
import { isBoundaryWork, plannedSpan, type BlockInfo } from './blocks'
import { computeDay, type DayContext, type DayState } from './day'
import { explainMinutes, inExplain, type Explain } from './explain'
import { clickedDayFelt, dayDefaultWritten, DEFAULT_FELT, feltItems, noDayDefault, type FeltItem } from './felt'
import { happenedDrafts, happenedEnd } from './happened'
import { foldFacts, isRunning, isRunningRequest, type BlockFact } from './facts'
import { atOf, gridOf } from './grid'
import { dayOutcome, outcomeChanges, type DayOutcome, type OutcomeChange } from './outcome'
import { ASK_CANCEL_MOVES, parkedHow, parkedItems, type ParkedHow } from './parked'
import { endedAtDrafts, pastEndDrafts } from './pastFix'
import { simEvents } from './sim'
import { templateDoneUndo } from './templateApply'
import { closePausedEnds, fixedWorkLeft, heldByRequests, lastWorkStop, plannedEndOf, requestHoldsWork, setsWorkEnd, timerNow, workEndParking, workEndReaches, type TimerDraft } from './timer'

const HOUR = 3_600_000
/** A day not closed waits in the morning at most this long after its end (spec „Okno korekty … najwyżej 72 h”). */
export const CLOSE_WINDOW_H = 72

/** A block of the summary row (D246): from its planned end to the end of the use of the computer after it. */
export interface SilentItem {
  block: string
  /** Indices. */
  plannedEnd: number
  end: number
  /** Minutes after the planned end as written. */
  extraMin: number
  /** When „Dalej?” was first seen (ms) and on which computer – „widziane 18:10 na laptopie”. */
  seenAt: number | null
  seenOn: string | null
  rule: string
  explain: Explain | null
}

interface RowBase {
  /** `ritual:<day>:<kind>:<key>`. */
  id: string
  /** Something the morning's line shows: it came after the day was closed (spec). */
  afterClose: boolean
}

export type RitualRow = RowBase &
  (
    | { kind: 'workEnd'; end: number; confirmed: boolean; explain: Explain | null }
    | { kind: 'boundary'; proposal: number | null; approved: number | null }
    | { kind: 'silent'; items: SilentItem[]; extraMin: number; explainMin: number; answered: boolean }
    | { kind: 'absence'; block: string; mode: 'ended' | 'counted'; away: number; back: number | null; question: string; explain: Explain | null; answered: boolean }
    | { kind: 'away'; block: string; rule: string; start: number; end: number; plannedEnd: number; question: string; answered: boolean }
    | { kind: 'shutdown'; block: string; at: number; question: string; answered: boolean }
    | { kind: 'fixedMinutes'; block: string; minutes: number; answered: boolean }
    | {
        kind: 'skipped'
        block: string
        fixed: boolean
        from: number
        to: number
        /** A session: the use of the computers within its window (ms) – its times when it happened, null: the plan's. */
        used: { from: number; to: number } | null
      }
    /**
     * D1040 (T5946): a block on the list „Zaparkowane” – begun or not, with an anchor or without, parked by „Koniec pracy” too: „<nazwa> zaparkowany · reszta
     * 25 min” – „Jutro” (the ✓, what 04:00 does anyway), „Inny dzień” (the window's „Przenieś na…”), „Nie będzie” (cancelled). `askCancel` – moved from day
     * to day the third time (D1046: „Odwołać?”). It takes the place of the rows `parkedAnchored` („Zostaw · Usuń”) and `parkedBegun` („Zostaw”) – their
     * answers of the days before still answer it. `at` – when it was parked (an index of the grid; the row's place among the others, T5954). `carried` (D1051,
     * T5951) – the ritual done after 04:00: the move took it already (`carriedTo` – the day, `carriedBlock` – its id there, a begun one's rest a block of its
     * own): answered „Jutro – przeszedł na dziś”, still changed – „Nie będzie” cancels `carriedBlock` on `carriedTo` (`folder.ritualAnswer`,
     * `carriedDropEvents`), „Inny dzień” – the window's „Przenieś na…” of `carriedBlock` from `carriedTo`, then the answer `other`; changed – no row.
     */
    | {
        kind: 'parked'
        block: string
        how: ParkedHow
        restMin: number
        moves: number
        askCancel: boolean
        workEnd: boolean
        answered: boolean
        at: number
        carried?: boolean
        carriedTo?: string
        carriedBlock?: string
      }
    /**
     * D714 (D682): a block begun and parked by an older version („Zaparkuj” – its end, not done, `PARK_LIST_FROM`): the rest not done, from its start to its
     * end (indices of the grid) – „Zostaw”. Only such ends of the logs of before 1.64 (D1040 – a newer one is on the list, `parked`).
     */
    | { kind: 'parkedBegun'; block: string; from: number; to: number; answered: boolean }
    | { kind: 'person'; request: string; from: number; to: number }
    /** `noWork` – a day with no work (D1038): its end of work is the wake (T55), so the card says „Dzień bez pracy” and no time. */
    | { kind: 'rest'; from: number; to: number; marked: Array<{ from: number; to: number }>; answered: boolean; noWork: boolean }
  )

export type RitualKind = RitualRow['kind']
/** A choice's value: an instant (ms), a person, a stretch (ms). */
export type RitualValue = number | string | { from: number; to: number } | null

/** The ✓ of each row kind that has one (what clicking it does – spec). */
const CHECK: Partial<Record<RitualKind, string>> = { workEnd: 'ok', silent: 'ok', absence: 'ok', away: 'ok', shutdown: 'ok', fixedMinutes: 'ok', rest: 'ok' }

/**
 * D1051 (T5951): the question a carried row's change answers („Nie będzie” – `drop`, „Inny dzień” – `other`) – its own id, as the row's answer of before
 * 04:00 („Jutro”) stays the first answer of its id.
 */
export const carriedChangeId = (date: string, block: string): string => `ritual:${date}:parkedCarried:${block}`

/** `parkedAnchored` – the kind of a row of before D1040 („Zostaw · Usuń”): its answers of the days before still answer the row `parked`. */
export const ritualRowId = (date: string, kind: RitualKind | 'parkedAnchored', key: string): string => `ritual:${date}:${kind}:${key}`

const SILENT_RULES = ['twoQuestions', 'idle']
const AWAY_RULES = ['limit', 'bedtime', 'awayPlan']

/** The use of the computers as the engine reads it from a day's log (`computeDay` does the same): what rows measure. */
export const ritualActivity = (ctx: DayContext, state: DayState): Activity => activityOf(ctx.events, state.grid.start, ctx.now)

/**
 * A block of work (of any kind – a project-counted one too) runs now: the row of the end of work waits, and the close
 * of the day writes no end (it also waits for a request that interrupted work, `requestHoldsWork`).
 */
function workRunning(state: DayState): boolean {
  const work = new Set(state.blocks.filter((b) => b.isWork).map((b) => b.id))
  for (const [id, f] of state.facts.blocks) if (work.has(id) && isRunning(f)) return true
  return false
}

/**
 * The end the close of the day confirms when no work runs nor waits for a request's end – where the work stopped
 * (`lastWorkStop`), as „Koniec pracy” clicked then – or null: a fixed work block is left (D216), or a „Koniec pracy” or
 * a confirmed end of the engine („Odcinam się” too) reaches it already.
 */
function stopToConfirm(state: DayState, isWork: (id: string) => boolean): number | null {
  if (fixedWorkLeft(state)) return null
  const stop = lastWorkStop(state, isWork)
  if (stop == null || workEndReaches(state, stop, isWork) || state.ends.some((e) => e.confirmed && e.at >= stop)) return null
  return stop
}

/**
 * The end of work: one click „Koniec pracy o … ✓”, with „Pracowałem do …” when time to explain after a work block follows
 * it (spec „Dzień bez potwierdzonego końca pracy ma w tym wierszu jedno kliknięcie”) – the end the close confirms
 * (`stopToConfirm`), else the engine's last; null while work runs or without either.
 */
function workEndRow(state: DayState, isWork: (id: string) => boolean = setsWorkEnd(state), held: readonly string[] = heldByRequests(state)): Extract<RitualRow, { kind: 'workEnd' }> | null {
  const last = state.ends.at(-1)
  // A request that interrupted work holds it as running work does (it comes back at the request's end, T503).
  if (state.noWorkDay || workRunning(state) || requestHoldsWork(state, isWork, held)) return null
  const stop = stopToConfirm(state, isWork)
  const end = stop ?? last?.at
  if (end == null) return null
  const closedAt = state.facts.closed?.at ?? null
  const explain = state.explains.find((x) => x.kind === 'work' && x.from >= end) ?? null
  return { id: ritualRowId(state.grid.date, 'workEnd', 'day'), kind: 'workEnd', end, confirmed: stop == null && !!last?.confirmed && state.workEnd != null, explain, afterClose: closedAt != null && end > closedAt }
}

/**
 * „Blok bez zapisu” (D1097; the row `skipped`): a block of the plan whose planned place has passed without a start, not parked nor cancelled – that place;
 * null – none. A buffer of decompression with no room before its latest minute (D655, `happenedEnd`) never happened – none.
 */
function unrecordedSpan(state: DayState, info: BlockInfo, byId: Map<string, BlockInfo>): { start: number; end: number } | null {
  const f = state.facts.blocks.get(info.id)
  if (!info.inPlan || f?.startedAt != null || f?.parkedAt != null || f?.cancelledAt != null) return null
  const span = plannedSpan(info, byId)
  if (!span || span.end > state.now) return null
  return happenedEnd(info, span.start, span.end, info.decompress?.until ?? null) > span.start ? span : null
}

/** D1097: the blocks „bez zapisu” of a day, in the plan's order – what „N według planu” of the ritual, the bar and the phone counts (the rows `skipped`). */
export function unrecordedBlocks(state: DayState): string[] {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  return state.blocks.filter((b) => unrecordedSpan(state, b, byId) != null).map((b) => b.id)
}

/**
 * The rows of a day's ritual, in the order the ritual shows them. `activity` – the use of the computers from the day's log
 * (`ritualActivity`): a skipped session that happened takes its times from it; null – not known, the plan's times.
 */
/**
 * `gone` – the ids the day's file cancels or moves away (`DayContext.gone`): a begun block among them is off the plan after its start; `restMoved` – the begun
 * parked blocks whose rest went to another day (`DayContext.restMoved`, D1040). `plan` – the day's plan (the counter of moves of a parked block). `carried` –
 * where the move at 04:00 took the day's parked blocks (`DayContext.carried`, D1051).
 */
export function ritualRows(
  state: DayState,
  activity: Activity | null,
  gone: readonly string[] = [],
  restMoved: readonly string[] = [],
  plan: readonly PlanBlock[] = [],
  carried: Readonly<Record<string, CarriedEntry>> = {}
): RitualRow[] {
  const g = state.grid
  const date = g.date
  const f = state.facts
  const useOf = (from: number, to: number) => (activity ? useWithin(activity, atOf(g, from), atOf(g, to)) : null)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const explainOf = new Map(state.explains.map((x) => [x.block, x]))
  const closedAt = f.closed?.at ?? null
  const after = (idx: number) => closedAt != null && idx > closedAt
  const touched = (id: string) => f.answers.has(id)
  const out: RitualRow[] = []

  const workEnd = workEndRow(state)
  if (workEnd) out.push(workEnd)
  // The boundary open for approval (its automatic approval undone, spec „Cofnij … otwiera granicę do zatwierdzenia”).
  if (state.firstWorkStart != null && state.boundary.approved == null) out.push({ id: ritualRowId(date, 'boundary', 'day'), kind: 'boundary', proposal: state.boundary.proposal, approved: null, afterClose: false })

  // Blocks without an answer to „Dalej?” and the time to explain after them: one summary row (D246). A block written
  // with its end at its planned end and no time to explain is not in it.
  const items: SilentItem[] = []
  for (const b of f.blocks.values()) {
    if (b.endedAt == null || !b.endRule || !SILENT_RULES.includes(b.endRule)) continue
    const info = byId.get(b.id)
    if (!info) continue
    const plannedEnd = plannedEndOf(state, info, b)
    const explain = explainOf.get(b.id) ?? null
    const hasExplain = explain != null && Math.min(explain.to, state.now) > explain.from
    if (b.endedAt <= plannedEnd && !hasExplain) continue
    const seen = f.seen.get(questionId(date, 'next', b.id, plannedEnd)) ?? null
    items.push({ block: b.id, plannedEnd, end: b.endedAt, extraMin: Math.max(0, b.endedAt - plannedEnd), seenAt: seen?.at ?? null, seenOn: seen?.c ?? null, rule: b.endRule, explain })
  }
  if (items.length) {
    items.sort((a, b) => a.plannedEnd - b.plannedEnd)
    const id = ritualRowId(date, 'silent', 'day')
    const explainMin = items.reduce((s, x) => s + (x.explain ? explainMinutes(x.explain, state.now) : 0), 0)
    // Answered by its ✓, or when every block has a time to explain you answered yourself (minutes over the plan with
    // nothing to explain wait for the ✓ or „skończył się o …”).
    const answered = touched(id) || items.every((x) => x.explain?.answer?.how === 'answer')
    out.push({ id, kind: 'silent', items, extraMin: items.reduce((s, x) => s + x.extraMin, 0), explainMin, answered, afterClose: items.every((x) => after(x.plannedEnd)) })
  }

  for (const a of f.autos) {
    if (!a.block) continue
    const b = f.blocks.get(a.block)
    const info = byId.get(a.block)
    if (!b || !info) continue
    // Ended when you left (without an answer, D256) – the time from the return to explain; counted out (D260).
    if (a.rule === 'absence' && a.k === 'block.end' && b.endId === a.id) {
      const question = questionId(date, 'absence', a.block, a.at)
      if (f.answers.get(question)?.answer === 'keep') continue // „Zakończyć” – nothing waits (D276)
      const explain = explainOf.get(a.block) ?? null
      const id = ritualRowId(date, 'absence', `${a.block}:${a.at}`)
      out.push({ id, kind: 'absence', block: a.block, mode: 'ended', away: a.at, back: explain?.from ?? null, question, explain, answered: touched(id) || touched(question) || explain?.answer?.how === 'answer', afterClose: after(a.at) })
    }
    if (a.rule === 'absence' && a.k === 'block.pause') {
      const question = questionId(date, 'absence', a.block, a.at)
      const resume = f.autos.find((x) => x.block === a.block && x.rule === 'absence' && x.k === 'block.resume' && x.at >= a.at)
      const id = ritualRowId(date, 'absence', `${a.block}:${a.at}`)
      out.push({ id, kind: 'absence', block: a.block, mode: 'counted', away: a.at, back: resume?.at ?? null, question, explain: null, answered: touched(id) || touched(question), afterClose: after(a.at) })
    }
    // Away from the computer, ended without your answer by its limit or at the bedtime (D251, D258, D261); T6073 – a commute ended by itself (`autoEnd`) (as `awayPlan`).
    if (a.k === 'block.end' && (AWAY_RULES.includes(a.rule) || selfEndAsksReturn(state, a)) && b.endId === a.id && b.startedAt != null) {
      const question = questionId(date, 'return', a.block, a.at)
      const id = ritualRowId(date, 'away', a.block)
      out.push({ id, kind: 'away', block: a.block, rule: a.rule, start: b.startedAt, end: a.at, plannedEnd: plannedEndOf(state, info, b), question, answered: touched(id) || touched(question), afterClose: after(a.at) })
    }
    // Broken off by a close of the app, no answer at the start (spec „skończył się przy wyłączeniu”).
    if (a.k === 'block.end' && a.rule === 'shutdown' && b.endId === a.id) {
      const question = questionId(date, 'shutdown', a.block, a.at)
      const id = ritualRowId(date, 'shutdown', a.block)
      out.push({ id, kind: 'shutdown', block: a.block, at: a.at, question, answered: touched(id) || touched(question), afterClose: after(a.at) })
    }
  }

  // Minutes of fixed blocks after the boundary without „Potwierdź” (they count as an extension at the freeze).
  for (const b of f.blocks.values()) {
    const info = byId.get(b.id)
    if (!info?.fixed || !info.isWork) continue
    let minutes = 0
    for (const r of b.runs) for (let k = r.from; k < Math.min(r.to, state.now); k++) {
      const m = state.minutes.get(k)
      if (m && m.cls !== 'in' && !m.upfront) minutes++
    }
    if (minutes > 0) {
      const id = ritualRowId(date, 'fixedMinutes', b.id)
      out.push({ id, kind: 'fixedMinutes', block: b.id, minutes, answered: touched(id), afterClose: b.startedAt != null && after(b.startedAt) })
    }
  }

  // Blocks of the plan whose time has passed and that did not start (fixed ones „do potwierdzenia”), and parked blocks
  // anchored to a block that passed (on the ritual's list, with no day).
  for (const info of state.blocks) {
    const b = f.blocks.get(info.id)
    const span = unrecordedSpan(state, info, byId)
    if (span) {
      const used = info.rules.kind === 'session' ? useOf(span.start, span.end) : null
      out.push({ id: ritualRowId(date, 'skipped', info.id), kind: 'skipped', block: info.id, fixed: info.fixed, from: span.start, to: span.end, used, afterClose: after(span.end) })
    }
    // D714 (D682 „reszta niezrobiona idzie do rytuału”, T3390): a block begun and parked by an older version (D1040: `PARK_LIST_FROM`) – its end written by „Zaparkuj” (`rule: 'park'`), not done –
    // a row of its own, as a parked block anchored (`parkedAnchored`): „Zostaw” answers it; the run stays as it was. A block of the plan taken off it
    // after its start (removed – out of the file, cancelled for the day, moved away – `gone`; one removed while it ran ends by `removeBegun`, not
    // „Zaparkuj”) has none – nothing of it is left to do (reviews r3, r4, high); one begun outside the plan („Pracuję”, „Przerwa”, a regeneration of the
    // reserve – `startNew`) has it. Begun from the plan = its start wrote the plan's entry (`startPlanned` names it – `requests`; `startNew` – none).
    const fromPlan = b?.planned?.requests !== undefined
    if (b?.startedAt != null && b.endedAt != null && b.endRule === 'park' && !b.finished && b.parkedBegun == null && (b.endV ?? 0) < PARK_LIST_FROM && (info.inPlan || !fromPlan) && !gone.includes(info.id)) {
      const id = ritualRowId(date, 'parkedBegun', info.id)
      out.push({ id, kind: 'parkedBegun', block: info.id, from: b.startedAt, to: b.endedAt, answered: touched(id), afterClose: after(b.endedAt) })
    }
  }

  // D1040 (T5946): every block on the list „Zaparkowane” – „Jutro · Inny dzień · Nie będzie”; the answers of the rows it took the place of answer it.
  const listed = parkedItems({ plan, gone, restMoved }, state)
  for (const it of listed) {
    const id = ritualRowId(date, 'parked', it.id)
    const answered = touched(id) || touched(ritualRowId(date, 'parkedAnchored', it.id)) || touched(ritualRowId(date, 'parkedBegun', it.id))
    out.push({ id, kind: 'parked', block: it.id, how: it.how, restMin: it.restMin, moves: it.moves, askCancel: it.askCancel, workEnd: it.workEnd, answered, at: it.at, afterClose: after(it.at) })
  }
  // D1051 (T5951): the ones the move at 04:00 took already – answered „Jutro”, until changed (`carriedChangeId`); in the order they were parked.
  const carriedRows: Array<{ at: number; row: RitualRow }> = []
  for (const [blockId, c] of Object.entries(carried)) {
    if (listed.some((x) => x.id === blockId) || touched(carriedChangeId(date, blockId))) continue
    const bf = f.blocks.get(blockId)
    const how = parkedHow(bf) ?? (c.block === blockId ? 'unstarted' : 'begun')
    const at = (how === 'begun' ? bf?.parkedBegun : bf?.parkedAt) ?? 0
    const id = ritualRowId(date, 'parked', blockId)
    const row: RitualRow = { id, kind: 'parked', block: blockId, how, restMin: c.restMin, moves: c.moves, askCancel: c.moves >= ASK_CANCEL_MOVES, workEnd: c.workEnd, answered: true, at, afterClose: after(at), carried: true, carriedTo: c.to, carriedBlock: c.block }
    carriedRows.push({ at, row })
  }
  out.push(...carriedRows.sort((x, y) => x.at - y.at || (x.row.id < y.row.id ? -1 : 1)).map((x) => x.row))

  // Requests with „osoba: ?”.
  for (const r of f.requests) if (r.person == null) out.push({ id: ritualRowId(date, 'person', r.id), kind: 'person', request: r.id, from: r.from, to: r.to, afterClose: after(r.from) })

  // „Po końcu pracy · odpoczynek ✓ · zaznacz odcinek” (spec: no numbers, no new question).
  if (state.firstEnd != null && state.firstEnd < state.now) {
    const id = ritualRowId(date, 'rest', 'day')
    out.push({ id, kind: 'rest', from: state.firstEnd, to: Math.min(state.now, state.bedtime.effective), marked: f.notRest, answered: touched(id) || f.notRest.length > 0, noWork: state.noWorkDay, afterClose: false })
  }
  return out
}

/** A question of the bar as the ritual answers it (the same events as there). */
function question(state: DayState, id: string, kind: Question['kind'], block: string, askedIdx: number): Question {
  return { id, kind, block, askedAt: atOf(state.grid, askedIdx), seenAt: null, text: '', answers: [], dot: false, silent: true }
}

const answerDraft = (at: number, questionId: string, answer: string, value: number | null = null): TimerDraft => ({ k: 'question.answer', at, question: questionId, answer, value })

/** The ✓ of a time to explain: after a work block „odpoczynek”, after a project „projekt” (D249, D254, D266). */
const explainCheck = (x: Explain, at: number): TimerDraft[] => (x.answer?.how === 'answer' ? [] : [answerDraft(at, x.id, x.kind === 'work' ? 'rest' : 'project')])

/**
 * Your answer to a time to explain („praca”, „projekt”, „odpoczynek”; with an instant – „… do”, inside it): null when
 * there is none or the instant lies outside it.
 */
function explainAnswer(state: DayState, x: Explain | null, choice: string, at: number, ms: number | null): TimerDraft[] | null {
  if (!x || (choice !== 'work' && choice !== 'project' && choice !== 'rest')) return null
  if (choice !== 'rest' && ms != null && !inExplain(x, state.grid, state.now, ms)) return null
  return [answerDraft(at, x.id, choice, choice === 'rest' ? null : ms)]
}

/**
 * The end of a block corrected: an automatic end goes („Cofnij”) and yours is written; your own end gets a „korekta”.
 * Null outside the block's start and now (later would paint work into the future, earlier a block of no length).
 * With the day's log (`ctx`) – by the rule of its edges on the axis (D1114, `pastEndDrafts`): also before its last pause.
 */
function endAt(state: DayState, b: BlockFact, at: number, end: number, ctx?: DayContext): TimerDraft[] | null {
  if (b.startedAt == null || end <= atOf(state.grid, b.startedAt) || end > atOf(state.grid, state.now)) return null
  const drafts = ctx ? pastEndDrafts(ctx, state, b.id, end, at) : null
  if (drafts) return drafts
  if (b.endId && state.facts.autos.some((a) => a.id === b.endId)) return [{ k: 'undo', at, target: b.endId, reason: 'ritual' }, { k: 'block.end', block: b.id, at: end, done: true, rule: null }]
  return [{ k: 'block.fix', block: b.id, at, start: null, end }]
}

/**
 * What an answer of a row writes (null: not a choice of that row). `item` – a block of the summary row; `value` – an
 * instant (ms) for „skończył się o …”, „Pracowałem do …”, a person, a stretch for „zaznacz odcinek”. `plan` – the day's plan: a
 * start the answer writes („odbył się”, a meal after an absence) carries what names the block (T1024).
 */
export function ritualAnswer(state: DayState, row: RitualRow, choice: string, at: number, value: RitualValue = null, item: string | null = null, plan: readonly PlanBlock[] = [], ctx?: DayContext): TimerDraft[] | null {
  const g = state.grid
  const f = state.facts
  const ms = typeof value === 'number' ? value : null
  const mark = answerDraft(at, row.id, choice)
  switch (row.kind) {
    case 'workEnd': {
      if (choice === 'ok') return [{ k: 'work.end', at, end: atOf(g, row.end) }]
      if ((choice === 'workedUntil' || choice === 'projectUntil') && ms != null) {
        // „Pracowałem do …” answers the time to explain „praca” and confirms the end then; „Projekt do …” (only after a
        // block counted as a project, D266) answers it „projekt” and confirms the end of the work before it. The instant
        // lies in the time to explain (without one: from the end of work to now).
        if (!row.explain) return choice === 'workedUntil' && ms >= atOf(g, row.end) && ms <= atOf(g, state.now) ? [{ k: 'work.end', at, end: ms }] : null
        if (!inExplain(row.explain, g, state.now, ms) || (choice === 'projectUntil' && !row.explain.asProject)) return null
        return choice === 'workedUntil' ? [answerDraft(at, row.explain.id, 'work', ms), { k: 'work.end', at, end: ms }] : [answerDraft(at, row.explain.id, 'project', ms), { k: 'work.end', at, end: atOf(g, row.end) }]
      }
      return null
    }
    case 'boundary':
      if (choice !== 'approve') return null
      return [{ k: 'boundary.approve', at, boundary: ms ?? (row.proposal != null ? atOf(g, row.proposal) : at), auto: false, plan: state.blocks.filter((b) => b.inPlan).map((b) => b.id) }]
    case 'silent': {
      if (choice === 'ok') return [...row.items.flatMap((x) => (x.explain ? explainCheck(x.explain, at) : [])), mark]
      const x = row.items.find((i) => i.block === item)
      if (!x) return null
      if (choice === 'endedAt' && ms != null) return endAt(state, f.blocks.get(x.block)!, at, ms, ctx)
      return explainAnswer(state, x.explain, choice, at, ms)
    }
    case 'absence': {
      const q = question(state, row.question, 'absence', row.block, row.away)
      if (choice === 'ok') {
        // Counted out: „odlicz” (the note for accuracy and the calibration come back, D272); ended when you left: the time
        // from the return – after a project „projekt”, after a work block „odpoczynek”.
        if (row.mode === 'counted') return [...(answerEvents(state, q, 'keep', at, null, plan) ?? []), mark]
        return [...(row.explain ? explainCheck(row.explain, at) : []), mark]
      }
      if (choice === 'end' || choice === 'leave' || choice === 'subtract') return answerEvents(state, q, choice, at, null, plan)
      return explainAnswer(state, row.explain, choice, at, ms)
    }
    case 'away':
    case 'shutdown': {
      const asked = row.kind === 'away' ? row.end : row.at
      const q = question(state, row.question, row.kind === 'away' ? 'return' : 'shutdown', row.block, asked)
      if (choice === 'ok') return [...(answerEvents(state, q, 'keep', at, null, plan) ?? []), mark]
      if (choice === 'endedAt' && ms != null) {
        const drafts = answerEvents(state, q, 'endedAt', at, ms, plan)
        return ctx ? endedAtDrafts(ctx, state, row.block, ms, at, drafts) : drafts
      }
      return null
    }
    case 'fixedMinutes':
      if (choice === 'ok') return [mark]
      if (choice === 'endedAt' && ms != null) return endAt(state, f.blocks.get(row.block)!, at, ms, ctx)
      return null
    case 'skipped': {
      if (choice === 'cancel') return [{ k: 'block.cancel', block: row.block, at, rule: 'ritual' }]
      if (choice === 'park' && !row.fixed) return [{ k: 'block.park', block: row.block, at, rule: 'ritual' }]
      if (choice === 'happened') {
        // It happened (a correction of times can follow): a session while the computers were used within its window, else
        // at its planned time – times never given by you, so never a sample nor a note (T500).
        const info = state.blocks.find((b) => b.id === row.block)!
        // A buffer of decompression as long as it stands (`happenedEnd`); none of it has room – nothing happened.
        const to = happenedEnd(info, row.from, row.to, info.decompress?.until ?? null)
        if (to <= row.from) return null
        return happenedDrafts(info, plan, row.used?.from ?? atOf(g, row.from), row.used?.to ?? atOf(g, to))
      }
      return null
    }
    case 'parkedBegun':
      // D714: „Zostaw” – the rest stays not done (the block ended by „Zaparkuj” of an older version); nothing else to write.
      return choice === 'ok' ? [mark] : null
    case 'parked':
      // D1040: „Jutro” – the row answered, the move at 04:00 takes it to tomorrow's list; „Nie będzie” – off the list (a begun one: its rest not done).
      // „Inny dzień” is the window's „Przenieś na…” (files, not the log) – no answer here.
      // D1051: a carried row – the change only (the cancel of the block on its new day is that day's, `carriedDropEvents`); „Jutro” is done.
      if (row.carried) return choice === 'drop' || choice === 'other' ? [answerDraft(at, carriedChangeId(g.date, row.block), choice)] : choice === 'tomorrow' ? [] : null
      if (choice === 'tomorrow') return [mark]
      if (choice === 'drop') return [{ k: 'block.cancel', block: row.block, at, rule: 'ritual' }]
      return null
    case 'person':
      return choice === 'person' && typeof value === 'string' && value.trim() ? [{ k: 'request.person', request: row.request, at, person: value.trim() }] : null
    case 'rest': {
      if (choice === 'ok') return [mark]
      if (choice !== 'notRest' || value == null || typeof value !== 'object' || !(value.to > value.from)) return null
      // Only a stretch of the evening or of „Odcinam się” (spec): one reaching outside them is refused with its message –
      // never cut in silence – so a mistaken 12:00–18:00 never takes the day's regeneration before the end of work (A2-05).
      const markable = merge([{ from: row.from, to: row.to }, ...f.disconnect.map((d) => ({ from: d.from, to: Math.min(d.to, state.now) }))])
      const inside = markable.some((x) => value.from >= atOf(g, x.from) && value.to <= atOf(g, x.to))
      return inside ? [{ k: 'rest.not', at, from: value.from, to: value.to }] : null
    }
  }
}

export interface RitualEffect {
  changes: OutcomeChange[]
  /** In the evening: counted with the plan's forecast to the bedtime („prognoza”). */
  forecast: boolean
}

/** The outcome of the day as it would be frozen now, with some more events. */
function frozenOutcome(ctx: DayContext, extra: readonly AnyEvent[], forecast: boolean): DayOutcome {
  return dayOutcome(computeDay({ ...ctx, events: extra.length ? [...ctx.events, ...extra] : ctx.events, asWritten: true }), { forecast })
}

/** The day's outcome as it would be frozen now – what every effect compares with (counted once for all rows). */
export interface EffectBase {
  outcome: DayOutcome
  forecast: boolean
}

export function effectBase(ctx: DayContext, state: DayState): EffectBase {
  const forecast = state.now < state.bedtime.effective
  return { outcome: frozenOutcome(ctx, [], forecast), forecast }
}

/** What a row's ✓ changes in the day's outcome against the day with it untouched (spec); null – no ✓. */
export function ritualEffect(ctx: DayContext, state: DayState, row: RitualRow, at: number, base: EffectBase = effectBase(ctx, state)): RitualEffect | null {
  const check = CHECK[row.kind]
  const drafts = check ? ritualAnswer(state, row, check, at, null, null, ctx.plan) : null
  if (!drafts) return null
  return { changes: outcomeChanges(base.outcome, frozenOutcome(ctx, simEvents(ctx, drafts, at), base.forecast)), forecast: base.forecast }
}

/** A day that cannot be closed now (a text: why), or null. A day closed once stays closed – its rows can still change. */
export function closeRefusal(state: DayState, how: string): string | null {
  if (!(CLOSE_HOWS as readonly string[]).includes(how)) return 'nieznany sposób zamknięcia dnia'
  if (state.facts.closed) return 'ten dzień jest już zamknięty'
  return null
}

/**
 * The default „jak zwykle” of „Zamknij dzień” (D929, T5142): „Jak minął dzień?” without your answer now (never answered, or taken off – the card
 * shows the default then, D928) on a day with blocks or requests to rate (the card's question, D923) – one `day.felt` „jak zwykle” marked
 * `byDefault`, the energy's (passive, as the window's). Null – answered by a click, a default written already, nothing to rate. What counts is
 * `dayAnswer`'s rule (T5147) – the line is what 1.52 on another computer reads.
 */
export function closeFeltDraft(ctx: Pick<DayContext, 'events'>, state: DayState, at: number): TimerDraft | null {
  if (clickedDayFelt(ctx.events) != null || dayDefaultWritten(ctx.events) || feltItems(ctx, state).length === 0) return null
  return { k: 'day.felt', dom: 'energy', at, feel: DEFAULT_FELT, byDefault: true }
}

/**
 * Closing the day (`how`): the evening ritual and „Jak zapisano” confirm the end of work (spec „Jak zapisano … potwierdza
 * koniec pracy jak „Koniec pracy o … ✓””) – while no work runs, where the work stopped last, as „Koniec pracy” clicked
 * then (a paused block too, whose end the 15-minute rule has not counted yet, G1) – end the paused work blocks (not done,
 * with „Cofnij”) and take untouched rows as written; „Nie pamiętam” confirms nothing (a day without data); „Wolne” marks
 * the day free. `felt` – the day's events with the energy module on: the ritual's close of a day with items to rate (the card's question) is
 * marked (`ritual.close` `felt` – the default „jak zwykle” for „Jak minął dzień?” without your answer counts from it, `dayAnswer`, T5160, T5164) and
 * writes the default's line for 1.52 (`closeFeltDraft`, D929); the morning's closes never (their question was not shown). `askedOn` – the day whose card
 * asked it (`closeDayDrafts`: before the blocks „według planu”); `endWork` – with the rest of „Tak” of „Koniec pracy?” (`workAheadParking`, D1106).
 */
export function closeEvents(state: DayState, how: CloseHow, at: number, felt: Pick<DayContext, 'events'> | null = null, askedOn: DayState = state, endWork = false): TimerDraft[] {
  if (!CLOSE_HOWS.includes(how)) return []
  const out: TimerDraft[] = []
  if (how === 'ritual' || how === 'asWritten') {
    // Nothing while work runs (as the row: `workRunning`) or waits for a request's end (T503). Otherwise what „Koniec
    // pracy” does in this state: the row's end (`stopToConfirm` – where the work stopped; while a fixed work block is
    // left, D216, the engine's end when not confirmed, as before G1) and the paused work ended, unless that block is left.
    const isWork = setsWorkEnd(state)
    const held = heldByRequests(state)
    if (!workRunning(state) && !requestHoldsWork(state, isWork, held)) {
      const row = workEndRow(state, isWork, held)
      if (row && !row.confirmed) out.push({ k: 'work.end', at, end: Math.min(at, atOf(state.grid, row.end)) })
      if (endWork) out.push(...workAheadParking(state, at))
      else if (!fixedWorkLeft(state)) out.push(...closePausedEnds(state, at))
    }
  }
  // T5160, T5164: the ritual's close with the energy module on and items to rate (the card's question) – it counts the default without your
  // answer (`dayAnswer`, the marker `felt`); the line of the default for 1.52 under the same condition (`closeFeltDraft`).
  const asked = how === 'ritual' && felt != null && feltItems(felt, askedOn).length > 0
  const feel = asked ? closeFeltDraft(felt, askedOn, at) : null
  if (feel) out.push(feel)
  out.push(asked ? { k: 'ritual.close', at, how, felt: true } : { k: 'ritual.close', at, how })
  return out
}

/**
 * D1106: what „Tak” of „Koniec pracy?” does beside the end of work (`workEndParking`: the paused work ended, the flexible work not begun parked – 04:00 takes
 * it to tomorrow's list), for the bar's one line that ends the work and closes the day – but a block „bez zapisu” (its place gone by) stays for the ritual
 * as it is: „Zamknij bez nich” means the same on the bar as on the card (T6383).
 */
function workAheadParking(state: DayState, at: number): TimerDraft[] {
  const gone = new Set(unrecordedBlocks(state))
  return workEndParking(state, null, at).filter((d) => d.k !== 'block.park' || !gone.has(d.block as string))
}

/** How a day is closed beside its `how` (D1097, D1106) – the window's and the bar's click; nothing of it: the close as it was before them. */
export interface CloseOptions {
  /** D1097 „N według planu”: the blocks „bez zapisu” shown at the click (`unrecordedBlocks`) – taken as done by their plan in the same write. */
  byPlan?: readonly string[]
  /** D1106: the bar's line stood for „Koniec pracy?” too – the close does the rest of its „Tak” (`workAheadParking`). */
  endWork?: boolean
  /** D1108 (T6494): „Jak zapisano” of a day of an unclear end with its time – „Pracowałem do …” / „Projekt do …” of the row of the end of work, in the same write. */
  until?: { choice: 'workedUntil' | 'projectUntil'; at: number }
  /** D1110 (T6495): „Jak zapisano” from the morning plan – the end of work its row named (`DayEnd.at`); another one now – nothing written, the row says the new one. */
  end?: number | null
}

/** D1108: the time given with a close (`CloseOptions.until`) no longer fits the day (its time to explain changed meanwhile) – nothing written. */
export const CLOSE_UNTIL_REFUSED = 'tej godziny końca pracy nie da się już zapisać – popraw dzień'
/** D1110: the end of work changed since the row showed it (another device) – never closed with an hour you did not see. */
export const CLOSE_END_CHANGED = 'koniec pracy zmienił się od pokazania – zobacz nową godzinę i zatwierdź jeszcze raz'

/**
 * The whole write of a close of a day (D1097): first „odbył się” of each block of `byPlan` still „bez zapisu” (the very answer of its row, `ritualAnswer`
 * `happened` – one begun, parked or cancelled meanwhile is left out, one whose place has passed since the click is not taken: it was not shown), then
 * `closeEvents` of the day as it is with them – the end of work where the confirmed work stops. „Jak minął dzień?” is asked of the day as the click saw it
 * (`felt`, T5160): a question not shown leaves no default answer. `confirmed` – the blocks taken; `refused` – why nothing is written (`until`, `end`).
 */
export function closeDayDrafts(ctx: DayContext, state: DayState, how: CloseHow, at: number, felt: boolean, o: CloseOptions = {}): { drafts: TimerDraft[]; confirmed: string[]; refused?: string } {
  const want = new Set(how === 'ritual' ? (o.byPlan ?? []) : [])
  const drafts: TimerDraft[] = []
  const confirmed: string[] = []
  if (want.size)
    for (const r of ritualRows(state, ritualActivity(ctx, state), ctx.gone, ctx.restMoved, ctx.plan, ctx.carried)) {
      if (r.kind !== 'skipped' || !want.has(r.block)) continue
      const d = ritualAnswer(state, r, 'happened', at, null, null, ctx.plan)
      if (!d) continue
      drafts.push(...d)
      confirmed.push(r.block)
    }
  if (o.end !== undefined && how === 'asWritten' && (workEndRow(state)?.end ?? null) !== o.end) return { drafts: [], confirmed: [], refused: CLOSE_END_CHANGED }
  // D1108 (T6494): the end of work given with the close – the very answer of its row, then the close of the day as it is with it.
  if (o.until && how === 'asWritten') {
    const row = workEndRow(state)
    const d = row ? ritualAnswer(state, row, o.until.choice, at, o.until.at) : null
    if (!d) return { drafts: [], confirmed: [], refused: CLOSE_UNTIL_REFUSED }
    drafts.push(...d)
  }
  const after = drafts.length ? computeDay({ ...ctx, events: [...ctx.events, ...simEvents(ctx, drafts, at)] }) : state
  return { drafts: [...drafts, ...closeEvents(after, how, at, felt ? ctx : null, state, o.endWork === true)], confirmed }
}

/** Why „Cofnij” of a close does nothing (D468) – the window says it as it is. */
export const CLOSE_UNDO = {
  frozen: 'ten dzień jest już zamrożony – zamknięcia nie da się cofnąć',
  gone: 'nie ma już tego zamknięcia w logu dnia',
  undone: 'to zamknięcie jest już cofnięte',
  foreign: 'to nie są zdarzenia tego zamknięcia',
  closedElse: 'ten dzień zamknięto też innym zamknięciem – tego nie da się już cofnąć'
} as const

/**
 * „Cofnij” of a close (D468): an `undo` for exactly the events that close wrote (`ids`, as the close returned them, T1081) –
 * its `ritual.close` and, with „Jak zapisano”, the end of work and the paused work it ended, with the ritual the default answer of the day
 * (D929, T5142), – D1106 – the work it parked as „Tak” of „Koniec pracy?” and – D1108 – the time given with it (`closeEvents`: one write, the same computer and instant) – so the day folds as
 * never closed (`foldFacts`: an undone event is none). D1097: the blocks it took „według planu” go back with it – their pairs „odbył się”, written just before
 * the close (`templateDoneUndo`; one changed since stays as you made it). Refused on a frozen day (later events are outside its grade), for a close undone or
 * not in the day's log, ids that are not that close's, and while another close of the day stays (closed again, or on another computer – the day would stay
 * closed). An event of it undone already on its own is skipped. `kept` takes the ids of the blocks that stay (T6397) – the caller says so.
 */
export function closeUndoEvents(state: DayState, events: readonly AnyEvent[], ids: readonly string[], at: number, kept: string[] = []): TimerDraft[] | string {
  if (state.facts.frozen) return CLOSE_UNDO.frozen
  const byId = new Map<string, AnyEvent>()
  for (const e of events) if (isKnown(e)) byId.set(e.id, e)
  const found = [...new Set(ids)].map((id) => byId.get(id))
  const list = found.filter((e): e is AnyEvent => !!e)
  const closes = list.filter((e) => e.k === 'ritual.close')
  if (closes.length !== 1 || list.length !== found.length) return CLOSE_UNDO.gone
  const close = closes[0]!
  const undone = state.facts.undone
  if (undone.has(close.id)) return CLOSE_UNDO.undone
  // Written with it: the same computer, the same instant, and only what `closeEvents` writes besides the close.
  const closeAt = (close as { at?: unknown }).at
  const byWorkEnd = (e: AnyEvent) => (e.k === 'block.end' || e.k === 'block.park') && (e as { rule?: unknown }).rule === 'workEnd'
  // D1108: the time given with the close („Pracowałem do …”) – the answer to a time to explain of the day.
  const explained = (e: AnyEvent) => e.k === 'question.answer' && state.explains.some((x) => x.id === (e as { question?: unknown }).question)
  const withIt = (e: AnyEvent) =>
    e.c === close.c && (e as { at?: unknown }).at === closeAt && (e.k === 'work.end' || byWorkEnd(e) || explained(e) || (e.k === 'day.felt' && (e as { byDefault?: unknown }).byDefault === true))
  const rest = list.filter((e) => e !== close && !withIt(e))
  // The pairs of „według planu” (D1097): at their own times, by the same computer, before the close.
  const pairs = rest.length ? templateDoneUndo(state.facts, events, rest.map((e) => e.id), close.c, at) : null
  if (typeof pairs === 'string' || rest.some((e) => e.n > close.n)) return CLOSE_UNDO.foreign
  if (events.some((e) => isKnown(e) && e.k === 'ritual.close' && e.id !== close.id && !undone.has(e.id))) return CLOSE_UNDO.closedElse
  if (pairs) kept.push(...pairs.kept)
  const own = list.filter((e) => !rest.includes(e) && !undone.has(e.id)).map((e): TimerDraft => ({ k: 'undo', at, target: e.id, reason: 'close' }))
  return [...own, ...(pairs?.drafts ?? []).map((d): TimerDraft => ({ ...d, reason: 'close' }))]
}

/** What „Jak zapisano” changes for the day (the morning's row shows it before the click). */
export function closeEffect(ctx: DayContext, state: DayState, at: number, base: EffectBase = effectBase(ctx, state)): RitualEffect {
  return { changes: outcomeChanges(base.outcome, frozenOutcome(ctx, simEvents(ctx, closeEvents(state, 'asWritten', at), at), base.forecast)), forecast: base.forecast }
}

/**
 * The ritual is due (D318, T505) – one rule for the bar and the window: from its first day; today after the end of work
 * (confirmed, or counted) while no work runs – a day without work any time, a day whose planned work never began from
 * the planned end of its last work block (D329); a day before while it is not frozen.
 */
export function ritualDue(state: DayState, today: string, ritualFrom: string | null): boolean {
  const date = state.grid.date
  if (!ritualFrom || date < ritualFrom || state.facts.frozen || date > today) return false
  if (date < today) return true
  if (state.noWorkDay) return noWorkRitualDue(state)
  const t = timerNow(state)
  if ([t.fg, ...t.bg].some((x) => x?.info.isWork)) return false
  return state.workEnd != null || state.ends.length > 0 || unbegunWorkOver(state)
}

/**
 * A day with no work (D1037, in place of „a day with no work – always”): its end of work is the wake (T55), yet the ritual waits
 * for the evening – from the ritual's reminder (bedtime less „Rytuał przed porą snu”; that setting at 0 only turns the reminder
 * off, so the card keeps the default lead), or earlier once the plan's last block has ended by its own planned times and nothing
 * runs – no block and no request (a request pauses the block it interrupts). With no blocks at all – only the reminder's time.
 * A block parked or cancelled before its planned end is not the plan's; one answered after it (the ritual's „Nie było”,
 * „Zaparkuj”) still is – the answer must not take the card away (review xhigh). An end of work you gave („Kończę pracę na
 * dziś” parks the unbegun work, so the day turns into one with no work) shows it at once, as before (review xhigh).
 */
function noWorkRitualDue(state: DayState): boolean {
  const lead = state.settings.reminders.ritualBeforeBedMin || DEFAULT_SETTINGS.reminders.ritualBeforeBedMin
  if (state.now >= state.bedtime.effective - lead || state.facts.workEnds.length > 0) return true
  const t = timerNow(state)
  if ([t.fg, ...t.bg].some((x) => x?.running) || state.facts.requests.some(isRunningRequest)) return false
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  let last: number | null = null
  for (const b of state.blocks) {
    if (!b.inPlan) continue
    const span = plannedSpan(b, byId)
    if (!span) continue
    const f = state.facts.blocks.get(b.id)
    if ([f?.parkedAt, f?.cancelledAt].some((at) => at != null && at < span.end)) continue
    last = Math.max(last ?? span.end, span.end)
  }
  return last != null && state.now >= last
}

/**
 * The planned work never began and the plan's last work block (by its own planned times – the forecast keeps moving
 * an unstarted flexible block on) has ended (D329). A block parked or cancelled before it began is no work of the plan.
 */
function unbegunWorkOver(state: DayState): boolean {
  // The work that sets the end of work (as `anyWork` in day.ts): an evening block „po pracy” or a recorded lecture begun
  // since is no work begun.
  if (state.blocks.some((b) => isBoundaryWork(b) && state.facts.blocks.get(b.id)?.startedAt != null)) return false
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  let last: number | null = null
  for (const b of state.blocks) {
    const f = state.facts.blocks.get(b.id)
    if (!b.inPlan || !isBoundaryWork(b) || f?.parkedAt != null || f?.cancelledAt != null) continue
    const span = plannedSpan(b, byId)
    if (span) last = Math.max(last ?? span.end, span.end)
  }
  return last != null && state.now >= last
}

/**
 * D1110: how the work of a day not closed ended, for its row of the morning plan. `clear` – „Zatwierdź” may close it „jak zapisano” without asking: its
 * end of work confirmed (or a day with no work) and no time to explain after the approved boundary (then it would freeze „bez danych” – `dayOutcome`),
 * nothing of work running or held by a request. Otherwise the morning asks. `at` – the end as an index of the day (null – none to name).
 */
export interface DayEnd {
  clear: boolean
  at: number | null
  noWork: boolean
}

export function dayEndOf(state: DayState, outcome: Pick<DayOutcome, 'endConfirmed' | 'explainAfterBoundaryMin'>): DayEnd {
  const isWork = setsWorkEnd(state)
  const held = heldByRequests(state)
  const row = workEndRow(state, isWork, held)
  const open = workRunning(state) || requestHoldsWork(state, isWork, held)
  const confirmed = row ? row.confirmed : outcome.endConfirmed
  return { clear: confirmed && !open && outcome.explainAfterBoundaryMin === 0, at: row?.end ?? null, noWork: state.noWorkDay }
}

/** A day's ritual as the window shows it: its rows, what each ✓ changes, what „Jak zapisano” changes, how it was closed. */
export interface RitualView {
  rows: RitualRow[]
  /** D1110: whether the morning's „Zatwierdź” may close the day without asking, and the end of work its row names (absent – not counted: the morning asks). */
  end?: DayEnd
  effects: Record<string, RitualEffect>
  asWritten: RitualEffect
  /** D1097: what the close with every block „bez zapisu” taken by its plan changes („Zamknij dzień · N według planu”); absent – no such block, or the day closed. */
  byPlan?: RitualEffect
  closed: { at: number; how: CloseHow } | null
  /**
   * The felt cost of D907–D909: the answer to „Jak minął dzień?” you gave (null – none, taken off, or only the default written by the close –
   * the card shows the default then, D928, T5143) and the day's items to rate with their own ratings. `noDefault` (T5166) – the day closed without
   * the marker of its default (the morning's close, the module off, 1.52): nothing counts without your answer, so the card shows none chosen.
   */
  feel: { day: FeltCost | null; items: FeltItem[]; noDefault?: true }
}

/** The ritual of a day (several full counts of the day – the main process gives it to its helper process, T190). */
export function ritualView(ctx: DayContext, at: number): RitualView {
  const state = computeDay(ctx)
  const rows = ritualRows(state, ritualActivity(ctx, state), ctx.gone, ctx.restMoved, ctx.plan, ctx.carried)
  const base = effectBase(ctx, state)
  const effects: Record<string, RitualEffect> = {}
  for (const r of rows) {
    const e = ritualEffect(ctx, state, r, at, base)
    if (e) effects[r.id] = e
  }
  const gone = state.facts.closed ? [] : rows.flatMap((r) => (r.kind === 'skipped' ? [r.block] : []))
  const byPlan = gone.length ? { byPlan: { changes: outcomeChanges(base.outcome, frozenOutcome(ctx, simEvents(ctx, closeDayDrafts(ctx, state, 'ritual', at, false, { byPlan: gone }).drafts, at), base.forecast)), forecast: base.forecast } } : {}
  return { rows, end: dayEndOf(state, base.outcome), effects, asWritten: closeEffect(ctx, state, at, base), ...byPlan, closed: state.facts.closed, feel: { day: clickedDayFelt(ctx.events), items: feltItems(ctx, state), ...(noDayDefault(state.facts.closed != null, ctx.events) ? { noDefault: true as const } : {}) } }
}

export interface DayLog {
  date: string
  events: readonly AnyEvent[]
}

/**
 * The days the morning shows to close (spec „Rano aplikacja pokazuje wszystkie niezamknięte dni naraz”): before today,
 * from the first day with the ritual (`ritualFrom`; earlier ones close themselves as written), not closed, not frozen,
 * at most 72 h after their end. `presence` – a day with your presence on some computer (one without it is free unless
 * you say otherwise, spec „Dzień bez obecności”).
 */
export function unclosedDays(days: readonly DayLog[], today: string, now: number, ritualFrom: string | null): Array<{ date: string; presence: boolean }> {
  if (ritualFrom == null) return []
  const out: Array<{ date: string; presence: boolean }> = []
  for (const d of days) {
    if (d.date >= today || d.date < ritualFrom) continue
    if (now >= dayStart(addDays(d.date, 1)) + CLOSE_WINDOW_H * HOUR) continue
    // Closed as the facts say (a close undone by „Cofnij” is none); a freeze (E6, part two) closes it too.
    if (foldFacts(gridOf(d.date), d.events).closed || d.events.some((e) => e.k === 'day.freeze')) continue
    out.push({ date: d.date, presence: d.events.some((e) => isKnown(e) && e.k === 'presence.first') })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}
