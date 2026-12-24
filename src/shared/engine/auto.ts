/**
 * What the app does by itself and what it asks (spec „Działania automatyczne”, „Timer”, „Bezczynność i nieobecność”):
 * pure functions of the day, its log and the activity of every computer. The leader writes the automatic actions –
 * each with an id derived from the day, the rule, the block and the instant, so two leaders after a pause of sync write
 * the same event – and only for instants every computer with a fresh presence has caught up with (the gate). Every one
 * is on the list „zrobione automatycznie” with „Cofnij” (an event `undo`).
 *
 * The questions („Dalej?”, its second silent ask, „Koniec pracy?”, after a return, after an absence, after the app was
 * closed) have stable ids too: shown once, also after a restart or another computer taking the lead; an answer on one
 * computer closes them on all. A question counts as seen only when a computer wrote that it showed it (D231).
 */
import { REGEN_CATEGORY, type Place } from '../model/categories'
import { compareEvents, eventAt, isKnown, type AnyEvent, type DaySnapshot } from '../model/events'
import { derivedId, questionId } from '../model/ids'
import type { PlanBlock } from '../model/plan'
import { idleMinAt, lastInputAt, firstUseFrom, lastOutsideBefore, type Activity, type Interval } from './activity'
import { isBoundaryWork, plannedSpan, startPlanned, type BlockInfo } from './blocks'
import { settingsAtMinute, type DayContext, type DayState } from './day'
import { blockAt, endShiftOf, foldFacts, isRunning, OPEN, ranMinutes, resumedWith, runShift, sameClick, type AutoAction, type BlockFact, type DayFacts } from './facts'
import { atOf, idxOf, idxOfLogical, type Grid } from './grid'
import { EXTEND_LABEL } from '../widget'
import { requestAction, requestAutoEnds, requestEndOf, requestLimit, requestQuestionId } from './requests'
import { planEndOff, SELF_END_RULE, SELF_RULES_FROM, SELF_START_NOTICE_MIN, SELF_START_RULE, stretchFrom } from './selfRun'
import { awayEndUndo, endTakenByYou, autoEndIds, userUndone, liveReturn, awayStartUndoable, BESIDE_START_RULE, besideDue, DESK_CHAIN_RULE, deskChainPair, endsAtOf, fixedWorkLeft, groupMate, groupRootIn, groupStarts, groupStartsWith, inGroupOf, lastWorkOf, plannedEndOf, REGEN_PLAN_RULE, regenAtDesk, regenPlanUndoable, requestHoldsWork, setsWorkEnd, startCost, startedByItself, startsTakenBack, timerAction, timerNow, UNRUN_REASON, workEndParking, type TimerDraft, type TimerNow } from './timer'

const MIN = 60_000
/** The rules of a request's end without „Koniec” (`requestEndOf`). */
const REQUEST_END_RULES: readonly string[] = ['firstUse', 'limit', 'bedtime']
/** „Dalej?” is asked again this long after it was seen, and the block ends this long after the second one was seen. */
export const QUESTION_GAP_MIN = 30
/** A fixed block in the foreground without a reaction this long after its end ends at its planned end. */
export const FIXED_REACTION_MIN = 10
/** A session ends at the last input once no computer had presence this long (D193 – a constant). */
export const SESSION_IDLE_MIN = 30
/** A block away from the computer ends at the first use after at least this long without input. */
export const AWAY_GAP_MIN = 2
/**
 * A block away from the computer begins by itself (D475) after this long without input on every computer, from the
 * stretch's beginning (T1138) – the idle threshold's default: a short break at the desk (coffee, reading) neither starts
 * nor uses it up.
 */
export const AWAY_START_MIN = 10
/** A meal, a routine and home affairs last without your answer at most their length plus this (D258). */
export const AWAY_LIMIT_EXTRA_MIN = 30
/** „Skończył się o …” among the answers when the question was first seen at least this long after the planned end. */
export const LATE_SEEN_MIN = 10

export interface AutoInput {
  ctx: DayContext
  state: DayState
  activity: Activity
  /** ms. */
  now: number
  /** The leader writes nothing due after this (ms; spec „bramka”). */
  gate: number
  /**
   * Blocks with a „Przedłuż” waiting for its second click on this computer (D620, T2861 – the bar's memory, not the log): no chain at
   * the computer ends them meanwhile.
   */
  hold?: ReadonlySet<string>
  /**
   * Whether this computer is the one at which you are at a regeneration's zero (ms) – R1, D699, D705 (T3313, T3347): awake then and with
   * input in the 5 min up to it, fixed once judged (`DataFolder.regenPresent`). When given, it writes the end of a regeneration at the computer
   * (`regenEndOf` – the leader's own, without the gate) and its „Dalej?” is judged so (`nextQuestions`); left out – it writes no such end, its
   * bar asks „Dalej?”.
   */
  present?: (zero: number) => boolean
}

export interface AutoEvent extends TimerDraft {
  id: string
  autoRule: string
}

export interface Answer {
  id: string
  label: string
}

export interface Question {
  id: string
  kind: 'next' | 'next2' | 'workEnd' | 'return' | 'absence' | 'shutdown' | 'request'
  /** The block it is about (a request's question: the request). */
  block: string | null
  /** When it was asked (ms). */
  askedAt: number
  seenAt: number | null
  text: string
  answers: Answer[]
  /** Something stands without your click (D240): the icon's dot. */
  dot: boolean
  /** Shown quietly in the bar only (the second ask, the questions with a default answer). */
  silent: boolean
  /** An absence's stretch (ms): from leaving to the return (null: not back yet) – what „posiłek”, „regeneracja” and „byłem na prośbie” name. */
  span?: { from: number; to: number | null }
  /** D1044 (T5996): „Dalej?” of a block running behind (`behindQuestions`) – „Skończyłem” ends that block, „Przedłuż” moves its end. */
  behind?: true
}

/** Where a block happens: its variant's place, else its category's. */
export function placeOf(b: BlockInfo): Place {
  return b.rules.variants.find((v) => v.id === b.variantId)?.place ?? b.rules.place
}

/** Fixed by the plan (a session too): no pause, no „Dalej?” – it ends by its plan. */
const isFixedLike = (b: BlockInfo) => b.fixed || b.rules.kind === 'session'

/**
 * The moments the user reacted to a running block (start, resume, „Przedłuż”, „Potwierdź”) – the last answer (ms). A
 * shortening dragged on the axis (D365) is not one: its click comes before the planned end it leaves, so it would never
 * be the latest after that end.
 */
function lastAnswerAt(state: DayState, f: BlockFact): number {
  let last = atOf(state.grid, f.startedAt ?? 0)
  for (const r of f.runs) last = Math.max(last, atOf(state.grid, r.from))
  for (const x of f.extends) last = Math.max(last, atOf(state.grid, x.at))
  for (const c of f.confirms) last = Math.max(last, atOf(state.grid, c.at))
  return last
}

export { questionId }

export { REGEN_PLAN_RULE }

type RunningBlock = NonNullable<TimerNow['fg']>

/**
 * D705: „przy komputerze” – input (mouse, keyboard) on that computer within this long before the zero of a regeneration's countdown: that
 * computer writes its end by itself (`regenEndOf`, D699).
 */
export const REGEN_PRESENT_MIN = 5

/**
 * R1 (D699, T3291): the computer at which you are writes a regeneration's end at the zero „live” – in its own pass at most this long after it
 * (the exact timer a second after the zero, else the check every 15 s; a „Przedłuż” waiting for its second click here holds it up to 10 s).
 * A pass later than that (the computer asleep or the app closed or hung through the zero) writes nothing: no end back in time – „Dalej?”.
 * Its bar shows no „Dalej?” meanwhile; the leader's rules that end a block without your answer wait as long for that end (`autoActions`).
 * Replaces the window of the leader's sync of 1.39.0 (`REGEN_LIVE_MS`, T3245, T3249).
 */
export const REGEN_WRITE_MS = 60_000

/**
 * The id of a regeneration's end by its plan (T3210): from the minute of its planned end, not from the instant it is written at (`endsAtOf`) –
 * the first of that minute's ids (`autoEndIds`, T1971) not taken back: one a leader's check took back (T3297) is written again under the next
 * (its zero may fall in the same minute), at most four times; null – none left. Your „Cofnij” stops it anyway (`regenLog`).
 */
const regenEndId = (state: DayState, tb: RunningBlock): string | null => autoEndIds(state.grid.date, REGEN_PLAN_RULE, tb.info.id, atOf(state.grid, tb.plannedEnd)).find((id) => !state.facts.undone.has(id)) ?? null

/**
 * Whether `target` is the id of an end `regenPlan` of `block` (`regenEndId` – any of a minute's ids, T3247: an `undo` of one is known as this
 * block's before the end itself reaches this computer) of a minute from `from` to `to` (indexes, `to` at most a day after the grid – a clock
 * far ahead never counts years of minutes). The minutes' ids are kept by day and block, counted once each (review r2), each with its minute:
 * the answer is the same whatever earlier calls counted (review r3).
 */
const regenIdsCache = new Map<string, { lo: number; hi: number; ids: Map<string, number> }>()
function isRegenEndId(grid: Grid, block: string, from: number, to: number, target: string): boolean {
  const hi = Math.min(to, grid.length + 24 * 60)
  if (hi < from) return false
  const key = `${grid.date}|${block}`
  let c = regenIdsCache.get(key)
  if (!c) {
    if (regenIdsCache.size >= 64) regenIdsCache.clear()
    c = { lo: from, hi: from - 1, ids: new Map() }
    regenIdsCache.set(key, c)
  }
  const add = (i: number) => {
    for (const id of autoEndIds(grid.date, REGEN_PLAN_RULE, block, atOf(grid, i))) c.ids.set(id, i)
  }
  for (; c.lo > from; ) add(--c.lo)
  for (; c.hi < hi; ) add(++c.hi)
  const m = c.ids.get(target)
  return m != null && m >= from && m <= hi
}

/**
 * What the day's log says of a regeneration's own end by itself (D686, D692, T3246, T3247): `reacted` – the latest instant (ms) an event about
 * the block or its runs was WRITTEN (`max(at, t)` – an answer, an „after the fact” event written later counts when it was written): every
 * event of the block but its ends (start, resume, pause, `block.fg`, „Przedłuż”, skrócenie, „Potwierdź”, a correction …), the start and end
 * of a request that interrupted or split it, an answer to a question about it, an `undo` of an event of it or of one of its ends – not a
 * leader's check (`autoRule: 'revalidate'`); without events – its open run's start. `takenBack` – an end of it by itself (`regenPlan` of any
 * minute, `deskChain`) undone by anything but a leader's check, that day: it never ends by itself again (the block never begins again).
 */
function regenLog(state: DayState, tb: RunningBlock, events: DayContext['events']): { reacted: number; takenBack: boolean } {
  type Raw = { id: string; k?: unknown; block?: unknown; at?: unknown; t?: unknown; autoRule?: unknown; target?: unknown; request?: unknown; interrupts?: unknown; splits?: unknown; question?: unknown; reason?: unknown }
  const block = tb.info.id
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY)
  const written = (x: Raw) => Math.max(num(x.at), num(x.t))
  const own = new Set<string>()
  const chainEnds = new Set<string>()
  const requests = new Set<string>()
  for (const e of events) {
    const x = e as Raw
    if (x.block === block) {
      own.add(x.id)
      if (x.k === 'block.end' && x.autoRule === DESK_CHAIN_RULE) chainEnds.add(x.id)
    } else if (x.k === 'request.start' && typeof x.request === 'string' && (x.interrupts === block || (Array.isArray(x.splits) && x.splits.includes(block)))) requests.add(x.request)
  }
  const from = tb.fact.startedAt ?? state.now
  let reacted = tb.fact.runs.at(-1)?.begun.at ?? Number.NEGATIVE_INFINITY
  let takenBack = false
  for (const e of events) {
    const x = e as Raw
    if (x.k === 'undo') {
      // D706: the run of a block moved later taken off (`unrun`) is no „Cofnij” of its end – at its new place it ends by itself again.
      if (x.autoRule === 'revalidate' || x.reason === UNRUN_REASON || typeof x.target !== 'string') continue
      // Up to the undo's minute – or the planned end's, an undo from a computer whose clock is behind (review r3).
      const end = chainEnds.has(x.target) || isRegenEndId(state.grid, block, from, Math.max(idxOf(state.grid, written(x)) + 1, tb.plannedEnd + 1), x.target)
      if (end) takenBack = true
      if (end || own.has(x.target)) reacted = Math.max(reacted, written(x))
    } else if (x.block === block) {
      if (x.k !== 'block.end') reacted = Math.max(reacted, written(x))
    } else if ((x.k === 'request.start' || x.k === 'request.end') && typeof x.request === 'string' && requests.has(x.request)) reacted = Math.max(reacted, written(x))
    else if (x.k === 'question.answer' && typeof x.question === 'string' && x.question.split(':')[2] === block) reacted = Math.max(reacted, written(x))
  }
  return { reacted, takenBack }
}

/**
 * D667, D686, D687, D692 (T3219, T3246, T3247): the zero (ms) at which a regeneration at the computer in front (`regenAtDesk`) may end by itself
 * – its countdown's 0:00 with the seconds of the click (`endsAtOf`, T3209) – or null: one of its ends by itself was taken back that day, or the
 * zero is not later than the write of every event about the block (`regenLog` – nothing ends at a click nor back in time: a resume after the
 * planned end, a late „Przedłuż”, an answer or a request written in later). Whether it does end then – who is at a computer at the zero
 * (`regenEndOf`, D699, D705). `events` – the day's (none given: only the open run's start counts).
 */
function regenZero(state: DayState, tb: RunningBlock, events: DayContext['events'] = [], byId?: Map<string, BlockInfo>): number | null {
  // D1043 (T5994): „Zaczyna i kończy się sam: nie” set on it – no end by itself; „Dalej?” as before 1.39.0.
  if (!regenAtDesk(tb.info) || tb.info.selfEndOff) return null
  const zero = endsAtOf(state, tb, byId)
  const log = regenLog(state, tb, events)
  return !log.takenBack && zero > log.reacted ? zero : null
}

/**
 * R1 (T3292, review r1): the end the regeneration `tb` in front may still get by itself – one rule for the computer that writes it
 * (`regenEndOf`), its bar's „Dalej?” (`nextQuestions`) and the leader waiting for it (`autoActions`, `nextDeadline`): running (not a block
 * of a parallel group taking the front this pass, T1257), may end by itself (`regenZero`) and has an id left (`regenEndId`); else null.
 */
function regenPending(state: DayState, tb: RunningBlock, events: DayContext['events'] = [], byId?: Map<string, BlockInfo>): { zero: number; id: string } | null {
  if (!tb.running || !regenAtDesk(tb.info)) return null
  if (tb.fact.group != null && (tb.fact.runs.at(-1)?.bg ?? false)) return null
  const zero = regenZero(state, tb, events, byId)
  if (zero == null) return null
  const id = regenEndId(state, tb)
  return id == null ? null : { zero, id }
}

/**
 * D667, D699, D705 (R1, T3290–T3292): the end of the regeneration at the computer in front at the zero of its countdown, done (`regenPlan`,
 * `fin`, id from the minute of its planned end – `regenEndId`, T3210), this computer writes now as the one at which you are – or null.
 * Only „live”: its pass at the zero or at most `REGEN_WRITE_MS` after it, with you at it then (`inp.present`), the end still pending
 * (`regenPending`), no „Przedłuż” of it waiting for its second click here (`hold`) and not written yet. No gate: it judges its own input and
 * the log it has – every computer at which you are writes the same event. Asleep at the zero, nobody at it, or later – nothing („Dalej?”).
 */
export function regenEndOf(inp: Omit<AutoInput, 'gate'>, t: TimerNow = timerNow(inp.state)): AutoEvent | null {
  const { ctx, state, now } = inp
  const fg = t.fg
  if (!fg || inp.hold?.has(fg.info.id)) return null
  const p = regenPending(state, fg, ctx.events)
  if (!p || now < p.zero || now - p.zero > REGEN_WRITE_MS || inp.present?.(p.zero) !== true) return null
  if (ctx.events.some((e) => e.id === p.id)) return null
  return { ...auto(state.grid.date, REGEN_PLAN_RULE, { k: 'block.end', block: fg.info.id, at: p.zero, done: true, rule: REGEN_PLAN_RULE, fin: true }), id: p.id }
}

/**
 * R1: when a computer checks next for the end of the regeneration in front (its exact timer – the leader has it in `nextDeadline`): the zero
 * of one whose end is pending (`regenPending`), still to come, else null.
 */
export function regenDeadline(state: DayState, events: DayContext['events'], now: number): number | null {
  const fg = timerNow(state).fg
  const p = fg ? regenPending(state, fg, events) : null
  return p != null && p.zero > now ? p.zero : null
}

/**
 * R1 (review r1): cheap, before a day is counted (`folder.ts` `regenTasks`) – the zeros of the blocks of a day's facts running in front whose
 * start names a category of the kind „regeneracja” in the day's snapshot (one it does not know – kept), as `endsAtOf` counts them from the
 * facts (start, planned length, pauses, „Przedłuż”, the open run's seconds); `null` for one whose start wrote no length (count the day).
 */
export function regenZerosOf(facts: DayFacts, grid: Grid, snapshot: DaySnapshot | null, now: number): Array<number | null> {
  const out: Array<number | null> = []
  const m = idxOf(grid, now)
  for (const [, f] of facts.blocks) {
    const run = f.runs.at(-1)
    if (f.startedAt == null || f.endedAt != null || !run || run.to !== OPEN || run.bg) continue
    const kind = f.planned?.categoryId != null ? snapshot?.settings.categories[f.planned.categoryId]?.kind : undefined
    if (kind != null && kind !== 'regen') continue
    const min = f.planned?.durationMin
    if (min == null) {
      out.push(null)
      continue
    }
    const paused = Math.max(0, m - f.startedAt - ranMinutes(f, m))
    out.push(atOf(grid, f.startedAt + min + paused + endShiftOf(f)) + runShift(grid, f))
  }
  return out
}

/** What only a block running accepts (the timer refuses it once the block ended): one written after its end did not know that end (T3297). */
const RUNNING_ONLY: ReadonlySet<string> = new Set(['block.extend', 'block.shorten', 'block.pause', 'block.fg', 'block.confirm'])

/**
 * R1 (T3297, reviews r1, r2): an end `regenPlan` written without an event of the block another computer had: (1) one written before it in the
 * log's order that had not reached the writer – by the events before the end the block was not running then, or its zero came later; (2) one
 * that only a running block accepts (`RUNNING_ONLY`, a request interrupting it) written after it by another computer – it had not got the end
 * yet (a „Przedłuż” confirmed there after the end, its hold only there) – not taken back nor refused by the facts, and only when they change the
 * block: by all the events but the end it stands stopped otherwise, or its zero is later, than without them (review r3). Remembered by the end and the events that judge it
 * (of the block, of requests, every `undo` – ids, kinds, instants), counted again only when one of them changes.
 */
const regenEarlyCache = new Map<string, { sig: string; early: boolean }>()
function regenEndEarly(ctx: DayContext, state: DayState, info: BlockInfo, a: AutoAction): boolean {
  const e = ctx.events.find((x) => x.id === a.id)
  if (!e || !isKnown(e) || e.k !== 'block.end') return false
  const about = (x: (typeof ctx.events)[number]) => (x as { block?: unknown }).block === info.id || x.k === 'request.start' || x.k === 'request.end' || x.k === 'undo'
  const judged = ctx.events.filter(about)
  const sig = `${e.l}|${info.durationMin}|${judged.map((x) => `${x.id}:${x.k}:${x.l}`).join(',')}`
  const known = regenEarlyCache.get(a.id)
  if (known?.sig === sig) return known.early
  const grid = state.grid
  const zeroOf = (f: BlockFact) => atOf(grid, plannedEndOf(state, info, f, idxOf(grid, e.at))) + runShift(grid, f)
  const stopped = (f: BlockFact) => f.endedAt != null || f.runs.at(-1)?.to !== OPEN
  let early = false
  if (judged.some((x) => compareEvents(x, e) < 0 && x.c !== e.c)) {
    const f = foldFacts(grid, ctx.events.filter((x) => compareEvents(x, e) < 0)).blocks.get(info.id)
    if (f && f.startedAt != null && f.endedAt == null) early = stopped(f) || zeroOf(f) > e.at
  }
  const interrupts = (x: (typeof judged)[number]) => x.k === 'request.start' && (x as { interrupts?: unknown }).interrupts === info.id
  const after = judged.filter((x) => compareEvents(x, e) > 0 && x.c !== e.c && !state.facts.undone.has(x.id) && ((x as { block?: unknown }).block === info.id ? RUNNING_ONLY.has(x.k) : interrupts(x)))
  if (!early && after.length) {
    // The block by all the events but the end, and by those without the events after it too: early only when they change it (review r3).
    const all = foldFacts(grid, ctx.events.filter((x) => x.id !== e.id))
    const refused = new Set(all.problems.map((x) => x.event))
    const skip = new Set([e.id, ...after.map((x) => x.id)])
    const f = all.blocks.get(info.id)
    const g = foldFacts(grid, ctx.events.filter((x) => !skip.has(x.id))).blocks.get(info.id)
    if (f && g && f.startedAt != null && after.some((x) => !refused.has(x.id))) early = stopped(f) !== stopped(g) || (!stopped(f) && zeroOf(f) > zeroOf(g))
  }
  if (regenEarlyCache.size >= 64) regenEarlyCache.clear()
  regenEarlyCache.set(a.id, { sig, early })
  return early
}

/**
 * The two asks of „Dalej?” of the foreground block now, with when each was asked and seen (ms), or null. `events` – the day's, `now` – ms
 * (left out – the state's minute). `who` – the computer whose bar asks (its presence at the zero, `regenPresent`): none of a regeneration whose end it writes itself
 * (`regenEndOf` – up to `REGEN_WRITE_MS` after the zero, D699); another computer asks as before 1.39.0 until that end reaches it.
 */
export function nextQuestions(state: DayState, t: TimerNow, events?: DayContext['events'], now?: number, who?: { present: (zero: number) => boolean }): NextAsks | null {
  const fg = t.fg
  // D1043, D1044 (T5995): a block that ends by its plan now asks nothing – a fixed block, a session, a block set to end by itself – unless you took
  // that end back by „Cofnij” (then it asks as a flexible block); a regeneration at the computer has its own end (`regenPending`, below).
  if (!fg || endsByPlan(state, fg, events) || placeOf(fg.info) === 'away') return null
  if (state.now < fg.plannedEnd) return null
  if (who && regenAtDesk(fg.info)) {
    const ms = now ?? atOf(state.grid, state.now)
    const p = regenPending(state, fg, events)
    if (p != null && ms - p.zero <= REGEN_WRITE_MS && who.present(p.zero)) return null
  }
  return asksOf(state, fg, false, events)
}

/** The two asks of „Dalej?” of a running block, with when each was asked and seen (ms); `behind` – a block running behind (D1044). */
export interface NextAsks {
  block: BlockInfo
  plannedEnd: number
  q1: { id: string; at: number; seen: number | null }
  q2: { id: string; at: number; seen: number | null } | null
  passive: boolean
  behind?: true
}

/** The asks of „Dalej?” of block `tb` once its planned end has come (the ids – `next:<dzień>:<blok>:<próg>`, the same in front and behind). */
function asksOf(state: DayState, tb: RunningBlock, behind: boolean, events: DayContext['events'] | undefined): NextAsks | null {
  if (state.now < tb.plannedEnd) return null
  const date = state.grid.date
  // D1044 (T5995): asked from your „Cofnij” of its end by the plan – it had ended until then.
  const endAt = Math.max(atOf(state.grid, tb.plannedEnd), planEndBack(state, tb, events) ?? 0)
  const id1 = questionId(date, 'next', tb.info.id, tb.plannedEnd)
  const seen1 = state.facts.seen.get(id1)?.at ?? null
  const passive = placeOf(tb.info) === 'passive'
  const mark = behind ? { behind: true as const } : {}
  // A passive block counts its questions from their asking (D239); an active one from their seeing (D231).
  const from1 = passive ? endAt : seen1
  if (from1 == null) return { block: tb.info, plannedEnd: tb.plannedEnd, q1: { id: id1, at: endAt, seen: null }, q2: null, passive, ...mark }
  const at2 = from1 + QUESTION_GAP_MIN * MIN
  const id2 = questionId(date, 'next2', tb.info.id, tb.plannedEnd)
  const seen2 = state.facts.seen.get(id2)?.at ?? null
  return { block: tb.info, plannedEnd: tb.plannedEnd, q1: { id: id1, at: endAt, seen: seen1 }, q2: at2 <= atOf(state.grid, state.now) + 30_000 ? { id: id2, at: at2, seen: seen2 } : null, passive, ...mark }
}

/**
 * D1044 (T5995): the instant (ms) from which the block runs on past its end by the plan, or null – T6019 (review r2 #2): one rule for all (`planEndOff`):
 * your „Cofnij” of it in the block's present stretch, or the stretch begun past it (`pastPlanRun`). `events` – the day's (none given – none taken
 * back: as before).
 */
export function planEndBack(state: DayState, tb: Pick<RunningBlock, 'info' | 'fact' | 'plannedEnd'>, events: DayContext['events'] | undefined): number | null {
  return planEndOff(events, state.facts.undone, state.grid, tb)
}

/**
 * D1043, D1044 (T5991, T5995): the block ends by itself at its planned end now – its end by itself (`BlockInfo.autoEnd`: a fixed block and a session by
 * default, a block set so) and no end by the plan of this run taken back by you. A regeneration at the computer has its own (`regenPending`).
 */
export function endsByPlan(state: DayState, tb: Pick<RunningBlock, 'info' | 'fact' | 'plannedEnd'>, events: DayContext['events'] | undefined): boolean {
  if (!tb.info.autoEnd || regenAtDesk(tb.info) || planEndBack(state, tb, events) != null) return false
  // T6019 (review r2 #4): away from the computer – your „Cofnij” of its end by „jednym ciągiem” of this start: its usual rules judge it from then
  // (T1969), its end by itself does not end it again at once.
  return !(events && placeOf(tb.info) === 'away' && chainEndTakenBack(events, state.facts.undone, tb.info.id, atOf(state.grid, tb.fact.startedAt ?? 0)))
}

/** Which setting switches a block's end by the plan on: its end by itself (`autoEnd`), or „Zaczyna i kończy się sam: nie” of a rule of its kind (`off` – `selfEndOff`). */
type EndSwitch = 'autoEnd' | 'off'

/**
 * T6006 (review r1 #9): its end by the plan was off at its start (its end by itself, or „nie” of a rule of its kind – `planned.selfEnd`,
 * `planned.selfEndOff` of the start) and is on now – late only on evidence that it was switched on after it was due (`seenOffPast`, T6074).
 */
const switchedOnLate = (f: BlockFact, kind: EndSwitch): boolean => (kind === 'autoEnd' ? f.planned?.selfEnd === false : f.planned?.selfEndOff === true)

/** T6074: that end of the block off now, as at its start (the setting not switched on yet). */
const offAsAtStart = (b: BlockInfo, f: BlockFact, kind: EndSwitch): boolean => (kind === 'autoEnd' ? f.planned?.selfEnd === false && !b.autoEnd : f.planned?.selfEndOff === true && b.selfEndOff === true)

/**
 * T6074: when the end by the plan of a running block is written (ms) – a fixed block (a session) at its planned end, one in front 10 min after it without
 * a reaction (`fixedNoReaction`); a flexible one at its countdown's 0:00 (`endsAtOf`; `groupPlan` and `fixedBeside` at the start of that minute).
 */
function planEndDueAt(state: DayState, tb: RunningBlock, inFg: boolean, byId: Map<string, BlockInfo>): number {
  const endAt = atOf(state.grid, tb.plannedEnd)
  if (tb.info.fixed || tb.info.rules.kind === 'session') return inFg && tb.info.rules.kind !== 'session' ? endAt + FIXED_REACTION_MIN * MIN : endAt
  return endsAtOf(state, tb, byId)
}

/**
 * T6074: a settled leader's pass saw the block running past `dueAt` (ms) with that end off (`selfend.seen` – `at` how far it saw, not before
 * `dueAt`), in its present stretch (`stretchFrom`).
 */
function seenOffPast(state: DayState, tb: Pick<RunningBlock, 'info' | 'fact'>, kind: EndSwitch, dueAt: number): boolean {
  const from = atOf(state.grid, stretchFrom(tb.fact))
  return state.facts.selfEndSeen.some((x) => x.block === tb.info.id && x.kind === kind && x.at >= dueAt && x.at >= from)
}

/**
 * T6076: how long after an end by the plan was due the leader's view of it still off counts (`selfEndSeenMarks`) – the latency of the plan's sync: a
 * switch on another device (the phone, a window of another computer – the block's own setting, or its subcategory's default in Settings) reaches the
 * leader's copy of the day's file and settings only minutes later. The cost: one switched on later than due, but within this, ends at its planned end.
 */
export const SELF_END_SEEN_GRACE_MIN = 5

/** T6074: the leader's record that it saw a block running past the instant of its end by the plan with that end off (`selfend.seen`). */
export type SelfEndSeen = { id: string; k: 'selfend.seen'; block: string; at: number; kind: EndSwitch; due: number }

/**
 * T6074 (supersedes T6069): positive evidence for an end by the plan switched on late, written by the settled leader's pass (a computer or the phone –
 * `autoTasks` in the data folder, beside `autoActions`): each running block whose end by the plan was due `SELF_END_SEEN_GRACE_MIN` before this pass
 * saw (`planEndDueAt`; `min(gate, now)`, T6076) and still off as at its start (`offAsAtStart`) – once per block, setting and instant (a derived id: two leaders, the phone and a
 * computer, write the same event; the log's union keeps it). Switched on later, that end is written at the first pass that sees it on (`late` in
 * `autoActions`); with none such – at its planned end, as one on all along: a sleep, the settling after a wake, a gate that stood record nothing.
 */
export function selfEndSeenMarks(inp: AutoInput): SelfEndSeen[] {
  const { state } = inp
  const upTo = Math.min(inp.gate, inp.now)
  const t = timerNow(state)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const out: SelfEndSeen[] = []
  for (const tb of [...(t.fg ? [t.fg] : []), ...t.bg]) {
    const inFg = tb === t.fg
    // A block of a group taking the front this pass – judged from the next, as `autoActions` (T1257); a stretch begun past it has no end by the plan.
    if (inFg && tb.fact.group != null && (tb.fact.runs.at(-1)?.bg ?? false)) continue
    if (tb.plannedEnd < stretchFrom(tb.fact)) continue
    const dueAt = planEndDueAt(state, tb, inFg, byId)
    // T6076: only past the sync's latency – a view still off within it may be a copy the switch has not reached yet.
    if (dueAt + SELF_END_SEEN_GRACE_MIN * MIN > upTo) continue
    for (const kind of ['autoEnd', 'off'] as const) {
      if (!offAsAtStart(tb.info, tb.fact, kind) || seenOffPast(state, tb, kind, dueAt)) continue
      out.push({ id: derivedId(state.grid.date, 'selfend.seen', kind, tb.info.id, dueAt), k: 'selfend.seen', block: tb.info.id, at: upTo, kind, due: dueAt })
    }
  }
  return out
}

/** D1053 (T6004): the „rule” of a block behind with no end by the plan – it asks „Dalej?” (`behindEnd`); no event is written by it. */
const BEHIND_ASK_RULE = 'next'

/**
 * The end by the plan of a block running behind (T5995): the rule its kind ends it by there – a fixed block and a session `plan`, a block of a
 * parallel group `groupPlan` (D499), a flexible block a fixed start sent behind `fixedBeside` (D701), a block set to end by itself `autoEnd` – and
 * whether it holds now: not when you took it back (D1044), nor in a run begun past it (`pastPlanRun`), nor when „Zaczyna i kończy się sam: nie” is set (D1043; a
 * fixed block and a session – whenever it is off). A regeneration at the computer ends by itself at its planned end behind as at its zero in front
 * (D667, T6003). D1053 (T6004): any other block behind – planned in the background, sent behind – has no end by the plan (`next`, off): it asks
 * „Dalej?” after its planned end. Null – a start of an older version (`SELF_RULES_FROM`) without one: it runs on, as before 1.64.
 */
export function behindEnd(state: DayState, tb: Pick<RunningBlock, 'info' | 'fact' | 'plannedEnd'>, events: DayContext['events'] | undefined): { rule: string; on: boolean } | null {
  const b = tb.info
  const back = planEndBack(state, tb, events) != null
  if (b.fixed || b.rules.kind === 'session') return { rule: 'plan', on: b.autoEnd && !back }
  if (tb.fact.group != null && !b.bg) return { rule: GROUP_PLAN_RULE, on: !b.selfEndOff && !back }
  if (!b.bg && besideFixed(state, b.id, events ?? [])) return { rule: FIXED_BESIDE_RULE, on: !b.selfEndOff && !back }
  const newRules = (tb.fact.startV ?? 0) >= SELF_RULES_FROM
  if (b.autoEnd && !regenAtDesk(b)) return { rule: SELF_END_RULE, on: !back }
  if (newRules && regenAtDesk(b) && !b.selfEndOff) return { rule: SELF_END_RULE, on: !back }
  return newRules ? { rule: BEHIND_ASK_RULE, on: false } : null
}

/**
 * D1044 (T5996): „Dalej?” of the blocks running behind whose end by the plan does not hold (`behindEnd` – taken back by you, or switched off): the same
 * asks as in front, in the order the bar shows them. A block away from the computer asks nothing (the return ends it).
 */
export function behindQuestions(state: DayState, t: TimerNow, events: DayContext['events'] | undefined): NextAsks[] {
  const out: NextAsks[] = []
  for (const tb of t.bg) {
    if (!tb.running || placeOf(tb.info) === 'away') continue
    const end = behindEnd(state, tb, events)
    if (!end || end.on) continue
    const q = asksOf(state, tb, true, events)
    if (q) out.push(q)
  }
  return out
}

/** The last planned work block: „Dalej?” then has „Dalej” and „Koniec pracy” (spec „Timer”). */
function isLastWork(state: DayState, b: BlockInfo): boolean {
  if (!isBoundaryWork(b) || b.rules.afterWorkAsProject) return false
  return !state.forecast.some((p) => p.block.id !== b.id && !p.running && isBoundaryWork(p.block))
}

/** An automatic event with its derived id. */
function auto(date: string, rule: string, draft: TimerDraft & { block?: string }): AutoEvent {
  return { ...draft, id: derivedId(date, 'auto', rule, draft.k, draft.block ?? '-', draft.at), autoRule: rule }
}

/** A block's fact without its end (to judge again whether an automatic end still holds). */
function unended(f: BlockFact): BlockFact {
  const runs = f.runs.map((r, i) => (i === f.runs.length - 1 && f.endedAt != null && r.to === f.endedAt ? { ...r, to: OPEN } : r))
  return { ...f, runs, endedAt: null, done: null, finished: false, endRule: null, endId: null, endOrder: null }
}

interface Ctx {
  inp: AutoInput
  date: string
  nowIdx: number
  byId: Map<string, BlockInfo>
  idle: (from: number) => Interval | null
  /** A fixed block waits behind a regeneration now (timerNow's `held`). */
  fixedHeld: boolean
}

/**
 * The end of a block „przy komputerze” whose „Dalej?” nobody saw, by the idle threshold (D231): no input on any computer
 * for the threshold – at the last input, not before the planned end. Null while it holds on.
 */
function idleEnd(c: Ctx, info: BlockInfo, f: BlockFact): { at: number; due: number } | null {
  const { state, activity } = c.inp
  if (placeOf(info) !== 'computer' || f.startedAt == null) return null
  // D1044 (T5995): a fixed block (a session) only once it asks „Dalej?” (its end by the plan taken back or off) – from your „Cofnij” (T6019: or the
  // stretch begun past it).
  const back = planEndBack(state, { info, fact: f, plannedEnd: plannedEndOf(state, info, f) }, c.inp.ctx.events)
  if (isFixedLike(info) && back == null && info.autoEnd) return null
  const plannedEnd = Math.max(atOf(state.grid, plannedEndOf(state, info, f)), back ?? 0)
  const threshold = state.settings.idleThresholdMin * MIN
  const start = atOf(state.grid, f.runs.at(-1)?.from ?? f.startedAt)
  for (const x of activity.idle) {
    const from = Math.max(x.from, start)
    if (x.to - from < threshold || x.to < plannedEnd) continue
    // The end at the last input, never before the planned end (nor the start of the run) – due once the threshold has
    // passed and the planned end has come.
    return { at: Math.max(from, plannedEnd), due: Math.max(from + threshold, plannedEnd) }
  }
  return null
}

/** The first-use end of a block away from the computer, with its limit (D258, D259), or null while it holds on. */
function awayEnd(c: Ctx, info: BlockInfo, f: BlockFact): { at: number; rule: string } | null {
  const { state, activity } = c.inp
  if (f.startedAt == null || placeOf(info) !== 'away') return null
  const start = atOf(state.grid, f.startedAt)
  const length = (f.planned?.durationMin ?? info.durationMin) + endShiftOf(f)
  const begunByItself = startedByItself(state, info.id)
  // T6019 (review r2 #2): your „Cofnij” of its end by the plan, or its stretch begun past it (`planEndOff`).
  const back = planEndBack(state, { info, fact: f, plannedEnd: plannedEndOf(state, info, f) }, c.inp.ctx.events)
  // T6005 (review r1 #3): a block behind whose end by the plan does not hold (`behindEnd` – taken back, „nie” set, D1053 none) – as a fixed one below.
  const fixedLike = info.fixed || info.rules.kind === 'session'
  const asking = !fixedLike && f.runs.at(-1)?.bg === true && behindEnd(state, { info, fact: f, plannedEnd: plannedEndOf(state, info, f) }, c.inp.ctx.events)?.on === false
  // D1043, D1044 (T5995): a fixed block (a session) away from the computer whose end by the plan does not hold – taken back by your „Cofnij”, or
  // Its end by itself off: it ends as a flexible one there – at the return after it (from your „Cofnij”, else its planned end), at the latest the bedtime.
  // T6005: so does a flexible one whose end by the plan you took back (in front too) and one behind that asks (`asking`).
  if (fixedLike || asking || back != null) {
    if (fixedLike && back == null && info.autoEnd) return null
    const plannedEnd = atOf(state.grid, plannedEndOf(state, info, f))
    const use = liveFirstUse(c, info.id, Math.max(back ?? plannedEnd, start))
    if (use != null) return { at: use, rule: 'firstUse' }
    const bedtime = atOf(state.grid, state.bedtime.effective)
    return c.inp.now >= bedtime ? { at: Math.max(plannedEnd, bedtime), rule: 'bedtime' } : null
  }
  // A commute and stationary classes end by their plan or „Tak” (D224); regeneration waiting before a fixed block too. A
  // commute the app began by itself (D486, T1142) ends at the return to a computer, at the latest at its planned end.
  if (info.rules.kind === 'commute') {
    if (!begunByItself) return null
    // Its planned end with its pauses (`plannedEndOf`), the return counted from its last run (a resume after a pause).
    const plannedEnd = atOf(state.grid, plannedEndOf(state, info, f))
    // A return you took back by „Cofnij” – the next one (T1970).
    const back = liveFirstUse(c, info.id, runFromOf(state.grid, f))
    // Its end by the plan taken back by „Cofnij” (a traffic jam): it ends at the return, or at the bedtime (T1151).
    const byPlan = awayEndEvent(c.date, info.id, { at: plannedEnd, rule: AWAY_PLAN_RULE })
    // „Zaczyna i kończy się sam: nie” set (D1043, T5994) – as its end by the plan taken back.
    if (state.facts.undone.has(byPlan.id) || info.selfEndOff) {
      if (back != null) return { at: back, rule: 'firstUse' }
      const bedtime = atOf(state.grid, state.bedtime.effective)
      return c.inp.now >= bedtime ? { at: Math.max(plannedEnd, bedtime), rule: 'bedtime' } : null
    }
    if (back != null && back < plannedEnd) return { at: back, rule: 'firstUse' }
    return c.inp.now >= plannedEnd ? { at: plannedEnd, rule: AWAY_PLAN_RULE } : null
  }
  // „Jednym ciągiem” (D553, T1962): every other block away from the computer – begun by itself or by a click – ends at the
  // return, at the latest at its planned end (with its pauses, `plannedEndOf`; not after the bedtime) – done, without a
  // question; the next one begins by itself then (`awayStarts`). The setting as it was when the block began (T1968): one
  // switched „od dziś” later never judges it again. Its end by the plan taken back by your „Cofnij”: the rules below.
  // A block of a parallel group that took the front later (`groupFront`): the return is counted from then (T1257). A first use
  // taken back by „Cofnij” (you were not back) – the next return (T1969).
  const use = liveFirstUse(c, info.id, f.group != null ? runFromOf(state.grid, f) : start)
  // „Zaczyna i kończy się sam: nie” set (D1043, T5994): no end by the chain's plan – the usual rules below.
  if (chainOn(c.inp.ctx, state, f.startedAt) && !chainTakenBack(c, info.id, start) && !info.selfEndOff) {
    const byPlanEnd = atOf(state.grid, plannedEndOf(state, info, f))
    const bedtime = atOf(state.grid, state.bedtime.effective)
    // A block begun after the bedtime (by a click) keeps its planned end – never one before its start; a regeneration keeps
    // its planned end too (T349: a fixed block may wait behind it – judged the same way at every check, T1969).
    const plannedEnd = bedtime > start && !info.isRegen ? Math.min(byPlanEnd, bedtime) : byPlanEnd
    if (use != null && use < plannedEnd) return { at: use, rule: 'firstUse' }
    // Also when a check (a later log) took it back and you took back the first use that replaced it: written again (`freshEnd`).
    return c.inp.now >= plannedEnd ? { at: plannedEnd, rule: AWAY_CHAIN_RULE } : null
  }
  // A regeneration the app began by itself (D475) has the same limit (T1139): a long absence is no hours of rest.
  // So does a block of home requests (T1152).
  const autoRegen = (info.isRegen || info.isRequestCat) && begunByItself
  const limited = info.rules.kind === 'meal' || info.rules.kind === 'routine' || info.categoryId === 'sprawy' || autoRegen
  const listening = info.isWork || info.isProject
  const limit = limited ? start + (length + AWAY_LIMIT_EXTRA_MIN) * MIN : listening ? start + length * MIN : null
  if (use != null) {
    // A limit you took back by „Cofnij” (it lasted longer): the return ends it (T1971).
    if (limit != null && use > limit && !endTakenByYou(state, c.inp.ctx.events, 'limit', info.id, limit)) return { at: limit, rule: 'limit' }
    return { at: use, rule: 'firstUse' }
  }
  // Nobody used a computer up to the bedtime: it ends after its planned length (D261) – a regeneration too, unless a fixed
  // block waits behind it (T349).
  const bedtime = atOf(state.grid, state.bedtime.effective)
  if (c.inp.now >= bedtime && (!info.isRegen || !c.fixedHeld)) return { at: Math.min(start + length * MIN, bedtime), rule: 'bedtime' }
  return null
}

/** A block of a parallel group brought to the front by the app when the block in front ended (D493, T1259) – information only. */
export const GROUP_FRONT_RULE = 'groupFront'
/** The start of the rest of a parallel group with a block begun by itself (D499) – each on its own row with „Cofnij”. */
export const GROUP_START_RULE = 'groupStart'
/** The end of a block of a parallel group behind at its planned end (D499), done – on its own row with „Cofnij”. */
export const GROUP_PLAN_RULE = 'groupPlan'
/** D701: the end of a flexible block a fixed start sent behind – at its planned end, done. */
export const FIXED_BESIDE_RULE = 'fixedBeside'

/**
 * D701: block `id` runs behind since a fixed start sent it there (the rule `fixedStart`'s `block.fg`, or a click on „Zacznij” of a fixed or waiting
 * block that wrote its `block.fg` – the same click; its run behind begun then and still open) – beside the fixed block to its own end. `events` –
 * the day's: the click is found among them as written (T3346, review r3 – a corrected start of the fixed block, `block.fix`, or a request written
 * after the fact that took the run in front away changes the runs, never the click).
 */
export function besideFixed(state: DayState, id: string, events: readonly AnyEvent[]): boolean {
  const run = state.facts.blocks.get(id)?.runs.at(-1)
  if (!run || !run.bg || run.to !== OPEN) return false
  if (state.facts.autos.some((a) => a.rule === 'fixedStart' && a.k === 'block.fg' && a.block === id && a.at === run.from)) return true
  // Sent behind by a click on „Zacznij” of a fixed (or waiting) block (D701): its `block.fg` behind began this run, and the same click (the same
  // computer and instant – not only the same minute of the axis) began that block in front.
  const live = (e: AnyEvent) => !state.facts.undone.has(e.id)
  const sent = events.find((e) => isKnown(e) && e.k === 'block.fg' && e.block === id && e.bg && sameClick(e, run.begun) && live(e))
  if (!sent) return false
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  return events.some((e) => {
    if (!isKnown(e) || e.k !== 'block.start' || e.block === id || e.bg || e.c !== sent.c || eventAt(e) !== eventAt(sent) || !live(e)) return false
    const info = infos.get(e.block)
    return info != null && (info.fixed || info.waits)
  })
}

/** The end of a commute begun by itself at its planned end (D486): „według planu”, on its own row with „Cofnij”. */
export const AWAY_PLAN_RULE = 'awayPlan'

/**
 * The end of a block away from the computer at its planned end with „jednym ciągiem” on (D553, T1962): done, on its own
 * row with „Cofnij”, without the question after the return (D555) nor a row in the ritual (T1965).
 */
export const AWAY_CHAIN_RULE = 'awayChain'

/** „Jednym ciągiem” as it was at minute `idx` of the day (`settingsAtMinute`, „od dziś” changes before it, T1968). */
export const chainOn = (ctx: Pick<DayContext, 'snapshot'>, state: DayState, idx: number | null): boolean => idx != null && settingsAtMinute(ctx.snapshot, state.facts, idx).settings.awayChain

/**
 * You took back an end by the chain of this start of the block (`undo` you clicked, not a leader's check; one at or after
 * `start`, ms – a start taken back with it and begun again later is judged anew): its usual rules judge it from then, for
 * any of its ends by the chain (the id holds the end, which moves with the bedtime, T1968, T1969).
 */
function chainTakenBack(c: Ctx, block: string, start: number): boolean {
  return chainEndTakenBack(c.inp.ctx.events, c.inp.state.facts.undone, block, start)
}

/** `chainTakenBack` from the day's events and undos. */
function chainEndTakenBack(events: DayContext['events'], undone: ReadonlySet<string>, block: string, start: number): boolean {
  const taken = userUndone(events, undone)
  return events.some((e) => {
    const x = e as { id: string; autoRule?: unknown; block?: unknown; at?: unknown }
    return x.autoRule === AWAY_CHAIN_RULE && x.block === block && typeof x.at === 'number' && x.at >= start && taken.has(x.id)
  })
}

/** `liveReturn` for the block judged (T1969, T1971). */
const liveFirstUse = (c: Ctx, block: string, from: number): number | null => liveReturn(c.inp.state, c.inp.activity, c.inp.ctx.events, block, from)

/**
 * Since when the foreground is free at `until` (ms; every stop up to then): the last run in front that stopped, request or
 * „Odcinam się”; `chain` – a block's end by the chain freed it (T1963: only then the next block goes on at once, and only
 * while you have not come back since – `awayKnownAt`). T6041: an end by itself (`autoEnd`) of a block away from the computer is such an end too (it
 * wins the minute of the planned end over the chain's, T6019) – the next one goes on at once as after the chain's.
 */
export function freeSince(state: DayState, until = Number.POSITIVE_INFINITY, chainAt: (idx: number) => boolean = () => false): { at: number; chain: boolean } {
  const at = (idx: number) => atOf(state.grid, idx)
  let free = state.grid.start
  for (const [, f] of state.facts.blocks) for (const r of f.runs) if (!r.bg && r.to !== OPEN && at(r.to) <= until) free = Math.max(free, at(r.to))
  for (const r of state.facts.requests) if (r.to !== OPEN && at(r.to) <= until) free = Math.max(free, at(r.to))
  for (const d of state.facts.disconnect) if (d.to !== OPEN && at(d.to) <= until) free = Math.max(free, at(d.to))
  const chain = state.facts.autos.some(
    (a) => a.k === 'block.end' && (a.rule === AWAY_CHAIN_RULE || a.rule === SELF_END_RULE) && a.block != null && at(a.at) === free && state.facts.blocks.get(a.block)?.endId === a.id && (a.rule === AWAY_CHAIN_RULE || selfEndOpensChain(state, a.block, chainAt))
  )
  return { at: free, chain }
}

/**
 * T6060 (review r3 C): an end by itself (`autoEnd`) of block `id` opens a chain as the chain's own ends – a block away from the computer whose run in front
 * it ended, with „jednym ciągiem” on at its start (`chainAt`). T6068 (review r4 #4): not a commute – its own end by the plan never opens a chain either
 * (D553, T1963).
 */
function selfEndOpensChain(state: DayState, id: string, chainAt: (idx: number) => boolean): boolean {
  const b = state.blocks.find((x) => x.id === id)
  const f = state.facts.blocks.get(id)
  return b != null && placeOf(b) === 'away' && b.rules.kind !== 'commute' && f != null && f.startedAt != null && f.runs.at(-1)?.bg !== true && chainAt(f.startedAt)
}

/**
 * T6073 (D1057 – supersedes T6072): an end by itself (`autoEnd`) of a block away from the computer has no question after the return nor a ritual row – in a
 * chain (D1056, T6044), with „jednym ciągiem” off, behind; only a commute's does, as its own end by the plan `awayPlan` (D553, T1963: the same block, the
 * same rules).
 */
export function selfEndAsksReturn(state: DayState, a: Pick<AutoAction, 'k' | 'rule' | 'block'>): boolean {
  if (a.k !== 'block.end' || a.rule !== SELF_END_RULE || !a.block) return false
  const b = state.blocks.find((x) => x.id === a.block)
  return b != null && placeOf(b) === 'away' && b.rules.kind === 'commute'
}

/**
 * The end by the chain the next block goes on from (ms), or null: the foreground freed by one (`freeSince`) and no use of a
 * computer from then to `lo` – a touch of the mouse is no return (T1970).
 */
export function chainEndOf(freed: { at: number; chain: boolean }, activity: Activity, lo: number): number | null {
  return freed.chain && activity.unused.some((u) => u.from <= freed.at && u.to >= lo) ? freed.at : null
}

/**
 * When a stretch without input `x` tells you are away within a block's time from `lo` (ms), or null: once `AWAY_START_MIN` of
 * it has passed from `lo` (T1138).
 */
export function awayKnownAt(x: { from: number; to: number }, lo: number): number | null {
  const from = Math.max(x.from, lo)
  return x.to - from >= AWAY_START_MIN * MIN ? from + AWAY_START_MIN * MIN : null
}

/**
 * „Jednym ciągiem” (D554, T1963, T1971): after a block's end by the chain at `chainEnd` (ms, `chainEndOf`), the next block
 * begun at `lo` is known once `AWAY_GAP_MIN` of it passed without a use of any computer since that end (a return within those
 * 2 min is no first use of a block begun then; a touch of the mouse is no use), or null.
 */
export function chainKnownAt(activity: Activity, chainEnd: number, lo: number): number | null {
  const known = lo + AWAY_GAP_MIN * MIN
  return activity.unused.some((u) => u.from <= chainEnd && u.to >= known) ? known : null
}

/**
 * The rest of a parallel group begun with a block that began by itself (D499, T1197): each start or resume on its own row
 * (`groupStart`, „Cofnij”); a resumed one sent behind (`block.fg`) – an id of its own, no row (T1204).
 */
function groupAutoStarts(inp: AutoInput, lead: string, at: number): AutoEvent[] {
  const date = inp.state.grid.date
  // Every one with the rule (T1258): the log tells the app's events from yours by it; the list shows no row of a `block.fg`.
  return groupStarts(inp.ctx, inp.state, lead, at, 'auto').map((e) => auto(date, GROUP_START_RULE, e as TimerDraft & { block: string }))
}

/** The automatic end of a block away from the computer by `awayEnd` (one id for the rule and the check that waits for it). */
const awayEndEvent = (date: string, block: string, away: { at: number; rule: string }): AutoEvent =>
  // A commute ended „według planu” is done explicitly (D483, D484 – `fin`, T1121), so is a block of a chain (D553); the first
  // use, the limit, the bedtime – not.
  auto(date, away.rule, { k: 'block.end', block, at: away.at, done: null, rule: away.rule, ...(away.rule === AWAY_PLAN_RULE || away.rule === AWAY_CHAIN_RULE ? { fin: true } : {}) })

/**
 * The automatic end `away` of a block as it is written now (T1971): with its first id a leader's check has not taken back
 * (`autoEndIds`) – an end that holds again after such a check is written again; one you took back stays back (the rule judging it
 * never gives it again – `liveFirstUse`, `endTakenByYou`, `chainTakenBack`).
 */
function freshEnd(state: DayState, date: string, block: string, away: { at: number; rule: string }): AutoEvent {
  const base = awayEndEvent(date, block, away)
  const id = autoEndIds(date, away.rule, block, away.at).find((x) => !state.facts.undone.has(x))
  return id && id !== base.id ? { ...base, id } : base
}

/** The context the rules of running blocks judge in (outside `autoActions`, which builds its own). */
function ctxOf(inp: AutoInput, t: TimerNow): Ctx {
  const { state } = inp
  return { inp, date: state.grid.date, nowIdx: state.now, byId: new Map(state.blocks.map((b) => [b.id, b])), idle: () => null, fixedHeld: t.held.length > 0 }
}

/**
 * A flexible block of the plan away from the computer with its own hour (D475): what may begin by itself – a meal,
 * routines, home requests, a commute (D486 – the variant „Dojazd” only, not stationary classes, D224; it ends by itself
 * then, `awayEnd`, T1146), a regeneration, home affairs (the variant's place, else the category's). Not one planned in
 * the background, nor one anchored to another (D194).
 */
const awayOwnHour = (b: BlockInfo): boolean =>
  // D1043 (T5994): one that starts by itself at its hour has that start (`selfStartLists`), one set „Zaczyna i kończy się sam: nie” – none.
  // T6014 (review r1 #5): „Nie zaczynaj” of the day – none either.
  !b.fixed && !b.waits && !b.autoStart && !b.selfStartOff && !b.selfSkipped && b.inPlan && !b.bg && b.anchor == null && b.start != null && (b.rules.kind !== 'commute' || b.variantId === 'dojazd') && placeOf(b) === 'away'

/**
 * D1113 (T6567): an hour (index) you slept through (`DayContext.sleptFrom`, up to the wake): a flexible block of it does not begin by itself – one that did
 * before the click went back to the plan with it.
 */
const sleptThrough = (ctx: DayContext, g: Grid, start: number): boolean => ctx.sleptFrom != null && start >= idxOfLogical(g, ctx.sleptFrom) && start < idxOfLogical(g, ctx.wakeMin)

/**
 * D475 (T1133, T1134): such a block (`awayOwnHour`), not begun, parked nor cancelled, begins by itself once you are away
 * from the computer within its planned time – at its hour when nothing runs in the foreground and no computer has input,
 * else when input stops (a stretch without input on every computer of at least `AWAY_START_MIN`, from its beginning) or
 * the foreground is free again; it ends then by the rules of a block away from the computer (the first use, the limit).
 * Also before the day's first use of a computer, the morning routine too (D488, T1143 – a late wake is told by moving the
 * day's first block later, `lateWake.ts`); never from the effective bedtime, nor in „Odcinam się” or while a request runs, nor from when a fixed block starts in the
 * foreground (`fixedFgAt`, ms – its start in the same pass). One block a pass, the earliest; its id holds its planned
 * start, not when it began, so one undone by „Cofnij” never starts by itself again that day.
 */
function awayStarts(inp: AutoInput, t: TimerNow, fixedFgAt: number): AutoEvent[] {
  const { state, activity } = inp
  if (t.fg) return []
  if (state.facts.disconnect.some((d) => d.to === OPEN) || state.facts.requests.some((r) => r.to === OPEN)) return []
  const date = state.grid.date
  const at = (idx: number) => atOf(state.grid, idx)
  // Since when the foreground is free (ms): the last run of the foreground that stopped, request or „Odcinam się”.
  const freed = freeSince(state, Number.POSITIVE_INFINITY, (idx) => chainOn(inp.ctx, state, idx))
  const free = freed.at
  const bedtime = at(state.bedtime.effective)
  const candidates = state.blocks.filter((b) => awayOwnHour(b) && !sleptThrough(inp.ctx, state.grid, b.start!)).sort((a, b) => a.start! - b.start! || (a.id < b.id ? -1 : 1))
  for (const b of candidates) {
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    // A commute too before the day's first use (D490 replaces T1147): it never approves the boundary (`day.ts`, T1149).
    const lo = Math.max(at(b.start!), free)
    const hi = Math.min(at(b.start! + b.durationMin), bedtime)
    // „Jednym ciągiem” (T1963): at once only after a block's end by the chain, with the setting on at this block's start – the
    // first block of a chain (and one before the day's first use) waits its 10 min; a commute keeps its rules (D553).
    const chain = b.rules.kind !== 'commute' && chainOn(inp.ctx, state, idxOf(state.grid, lo)) ? chainEndOf(freed, activity, lo) : null
    // The first stretch without input from `lo` long enough to tell you left (an open one up to now).
    // After a block's end by the chain, with no use since: at its hour once 2 min of it passed without use (T1963, T1971 – a touch
    // of the mouse is no return); else the first stretch without input from `lo` long enough to tell you left (T1138).
    const chained = chain != null && lo < hi ? chainKnownAt(activity, chain, lo) : null
    const away = chained != null ? { from: lo, to: chained } : activity.idle.find((x) => Math.max(x.from, lo) < hi && awayKnownAt(x, lo) != null)
    if (!away) continue
    const from = Math.max(away.from, lo)
    // Due once the gap is known (its threshold passed) – and a fixed block taking the foreground then or before comes first.
    const known = chained ?? awayKnownAt(away, lo)!
    if (known > inp.now || known > inp.gate || from >= fixedFgAt) continue
    const id = derivedId(date, 'auto', 'awayStart', 'block.start', b.id, at(b.start!))
    if (state.facts.undone.has(id)) continue
    const root = groupRootIn(inp.ctx.plan, b.id)
    const lead: AutoEvent = { id, autoRule: 'awayStart', k: 'block.start', block: b.id, at: from, bg: false, planned: startPlanned(b, inp.ctx.plan), confirmUntil: null, how: 'auto', ...(root != null ? { group: root } : {}) }
    // D499 (T1197): the rest of its parallel group begins with it, behind.
    return [lead, ...groupAutoStarts(inp, b.id, from)]
  }
  return []
}

export { DESK_CHAIN_RULE }
/** „Jednym ciągiem” at the computer (D570): the next block begins at most this long after the end. */
export const DESK_CHAIN_GAP_MIN = 5
/**
 * „Dalej?” waits for a chain at the computer that holds at most this long after the end (T2499): the leader writes it within a second
 * – one not caught up (a gate, another computer) leaves the question as before, and the question once seen ends the chain.
 */
export const DESK_HOLD_MS = 60_000

/** You took back an end by the chain at the computer of this start of the block (`start`, ms): no chain for it again (T2498). */
function deskTakenBack(ctx: DayContext, state: DayState, block: string, start: number): boolean {
  const taken = userUndone(ctx.events, state.facts.undone)
  return ctx.events.some((e) => {
    const x = e as { id: string; k?: unknown; autoRule?: unknown; block?: unknown; at?: unknown }
    return x.autoRule === DESK_CHAIN_RULE && x.k === 'block.end' && x.block === block && typeof x.at === 'number' && x.at >= start && taken.has(x.id)
  })
}

/**
 * „Bloki przy komputerze jednym ciągiem” (D570, D620, T2495–T2497): the block at the computer in front, at its planned end (`at` – the
 * instant its countdown reaches 0:00, `endsAtOf`), ends there, done, and the next one begins then – the events „Dalej” writes, by the
 * rule `deskChain` (ids from the block and that instant: one taken back never comes back), or null. Only with the setting on at that
 * minute, with input on any computer in the 2 min before it (`idleMinAt` – another computer up to its last „obserwacja trwa”), the
 * question „Dalej?” not seen, no „Przedłuż” waiting (`hold`), and your „Cofnij” of a chain of this start of the block not given. The
 * next block (`t.next`): flexible, at the computer, of the plan, not begun, of no parallel group, by its own hour (else its place in the
 * forecast) at most `DESK_CHAIN_GAP_MIN` after the end, before the bedtime, and begun without a cost („Dalej” would ask none – the
 * boundary). None for the last work block („Dalej?” has „Koniec pracy”), a buffer of decompression after the block (it wins), nor
 * a session, a lecture, a „zjazd”, a commute or a fixed block whose window reaches into the 5 min after the end (or one waiting now);
 * none `DESK_HOLD_MS` after the end or later (T2863).
 */
export function deskChainOf(inp: Omit<AutoInput, 'gate'>, t: TimerNow = timerNow(inp.state)): { at: number; events: AutoEvent[] } | null {
  const { ctx, state, activity } = inp
  const fg = t.fg
  if (!fg || !fg.running || fg.fact.group != null || fg.info.waits || isFixedLike(fg.info) || placeOf(fg.info) !== 'computer') return null
  const grid = state.grid
  const at = endsAtOf(state, fg)
  // Only within `DESK_HOLD_MS` of the end (T2863): a leader later than that leaves „Dalej?” as before – never a chain minutes after it.
  if (inp.now < at || inp.now >= at + DESK_HOLD_MS) return null
  // A regeneration at the computer never chains (D705, T3293): it ends by itself (`regenEndOf`) and no block at the computer begins by itself
  // after it; taken back or not ended – „Dalej?” as before 1.39.0 (D686, D692).
  if (regenAtDesk(fg.info)) return null
  const atIdx = idxOf(grid, at)
  if (!settingsAtMinute(ctx.snapshot, state.facts, atIdx).settings.deskChain || inp.hold?.has(fg.info.id)) return null
  if (state.facts.disconnect.some((d) => d.to === OPEN) || state.facts.requests.some((r) => r.to === OPEN)) return null
  const asked = questionId(grid.date, 'next', fg.info.id, fg.plannedEnd)
  if (state.facts.seen.has(asked) || state.facts.answers.has(asked)) return null
  if (deskTakenBack(ctx, state, fg.info.id, atOf(grid, fg.fact.startedAt ?? fg.startedAt))) return null
  if (idleMinAt(activity, at) >= AWAY_GAP_MIN || isLastWork(state, fg.info) || at >= atOf(grid, state.bedtime.effective)) return null
  const next = t.next
  if (!next || !next.inPlan || next.fixed || next.waits || next.bg || placeOf(next) !== 'computer' || groupRootIn(ctx.plan, next.id) != null) return null
  const gone = (id: string) => {
    const f = state.facts.blocks.get(id)
    return !!f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)
  }
  if (gone(next.id)) return null
  const from = next.start ?? state.forecast.find((p) => p.block.id === next.id && !p.running)?.from
  const until = at + DESK_CHAIN_GAP_MIN * MIN
  if (from == null || atOf(grid, from) > until) return null
  if (t.waiting.length || t.held.length) return null
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  for (const b of state.blocks) {
    if (!b.inPlan || b.id === fg.info.id || gone(b.id)) continue
    if (!(isFixedLike(b) || b.waits || b.lectureOrCommute)) continue
    // Its window reaches into [end, end + 5 min] (T2864): one due now too – its start in this pass would pause the block in front.
    const span = plannedSpan(b, byId)
    if (span && span.end > atIdx && atOf(grid, span.start) <= until) return null
  }
  // What „Dalej” writes now (D484 – done explicitly): no cost, nothing but the end and the start.
  const r = timerAction(ctx, state, { a: 'next' }, at)
  if (!r.ok || r.confirm || r.events.length !== 2) return null
  const [end, start] = r.events as [TimerDraft, TimerDraft]
  if (end.k !== 'block.end' || end.block !== fg.info.id || start.k !== 'block.start' || start.block !== next.id) return null
  const events = [auto(grid.date, DESK_CHAIN_RULE, { ...end, rule: DESK_CHAIN_RULE, block: fg.info.id }), auto(grid.date, DESK_CHAIN_RULE, { ...start, how: 'auto', block: next.id })]
  return events.some((e) => state.facts.undone.has(e.id)) ? null : { at, events }
}

/**
 * The absences (spec „Bezczynność i nieobecność”) during a work or project block at the computer, in order: from the
 * threshold of the question without input on all computers, since the block's last start or resume.
 */
export function absencesOf(state: DayState, activity: Activity, info: BlockInfo, f: BlockFact): Array<{ away: number; back: number | null }> {
  if (f.startedAt == null || isFixedLike(info) || placeOf(info) !== 'computer' || !(info.isWork || info.isProject)) return []
  const threshold = state.settings.absenceQuestionMin * MIN
  const start = atOf(state.grid, f.runs.at(-1)?.from ?? f.startedAt)
  const out: Array<{ away: number; back: number | null }> = []
  for (const x of activity.idle) {
    if (x.to <= start) continue
    const away = Math.max(x.from, start)
    const back = x.to < activity.now ? x.to : null
    if ((back ?? activity.now) - away >= threshold) out.push({ away, back })
  }
  return out
}

/** The first absence of a block, or null. */
export function absenceOf(state: DayState, activity: Activity, info: BlockInfo, f: BlockFact): { away: number; back: number | null } | null {
  return absencesOf(state, activity, info, f)[0] ?? null
}

/**
 * A session's end at the last input (D193, D210): once no computer had presence for 30 min since its start or resume,
 * at the last input outside the app before that – due 30 min after the input stopped.
 */
function sessionLastInputEnd(activity: Activity, start: number, now: number): { at: number; due: number } | null {
  const x = activity.idle.find((i) => i.to - Math.max(i.from, start) >= SESSION_IDLE_MIN * MIN && i.from < now)
  if (!x) return null
  const from = Math.max(x.from, start)
  return { at: Math.max(start, Math.min(lastOutsideBefore(activity, x.from) ?? x.from, x.from)), due: from + SESSION_IDLE_MIN * MIN }
}

/**
 * The first use of the computer in the day (spec „Użycie komputera”): the first use from an hour before the wake (not
 * before 04:00) – night coding after 04:00 is not it. Null while nobody has used a computer yet.
 */
export function dayFirstUse(state: DayState, activity: Activity): number | null {
  return firstUseFrom(activity, Math.max(state.grid.start, atOf(state.grid, state.wake) - 60 * MIN))
}

/** The end of a block the app's close interrupted (`shutdownActions`): may it be written now (up to the gate). */
export interface ShutdownEnd {
  end: AutoEvent
  due: boolean
}

/**
 * The stretch the app's close (or a crash) interrupted since `runFrom` (ms): nobody observed for at least a minute, up to
 * before now, and it began with a close, not a sleep (`activity.closes` – of the next days' logs too); null – none.
 */
export function closedSince(activity: Activity, runFrom: number, now: number): Interval | null {
  return activity.unobserved.find((x) => x.from >= runFrom && x.to < now && x.to - x.from >= MIN && activity.closes.includes(x.from)) ?? null
}

/**
 * The rule 'shutdown' (D252): a running block (by `t`) the app's close or a crash interrupted (`closedSince` its run
 * began) ended at the close; by block. Not `due` yet (the gate): the block waits for it and no other rule judges it
 * meanwhile. The leader writes it (`autoActions`); the bar lays it over the day before (D345, `folder.ts`).
 */
export function shutdownActions(inp: AutoInput, t: TimerNow = timerNow(inp.state)): Map<string, ShutdownEnd> {
  const { state, activity } = inp
  const out = new Map<string, ShutdownEnd>()
  for (const tb of [...(t.fg ? [t.fg] : []), ...t.bg]) {
    const runFrom = runFromOf(state.grid, tb.fact)
    const closed = closedSince(activity, runFrom, inp.now)
    if (!closed) continue
    const end = auto(state.grid.date, 'shutdown', { k: 'block.end', block: tb.info.id, at: Math.max(runFrom, closed.from), done: null, rule: 'shutdown' })
    out.set(tb.info.id, { end, due: closed.to <= inp.gate })
  }
  return out
}

/** Where a running block's last run began (ms) – the rule 'shutdown' looks for a close from there. */
export const runFromOf = (grid: Grid, f: BlockFact): number => atOf(grid, f.runs.at(-1)?.from ?? f.startedAt ?? 0)

/**
 * The starts of fixed blocks due now (spec „Bloki”), each with the pause of the block in front it makes – not yet taken
 * (`autoActions` takes them in order). Fixed sessions wait for „Zacznij” (D192);
 * in „Odcinam się” nothing starts; behind a running regeneration they wait for its end.
 */
function fixedStartLists(inp: AutoInput, t: TimerNow, shutdowns: Map<string, ShutdownEnd>): AutoEvent[][] {
  const { state, activity } = inp
  const date = state.grid.date
  const nowIdx = state.now
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const at = (idx: number) => atOf(state.grid, idx)
  const due = (ms: number) => ms <= inp.gate && ms <= inp.now
  const out: AutoEvent[][] = []
  const disconnected = state.facts.disconnect.some((d) => d.to === OPEN)
  const fg = t.fg
  const firstUse = dayFirstUse(state, activity)
  // The end of the block away from the computer in front (T1135) – the one the running-blocks pass of `autoActions` will
  // write: not while the rule 'shutdown' judges it, nor one undone.
  const fgAway = fg && placeOf(fg.info) === 'away' && !shutdowns.has(fg.info.id) ? awayEnd(ctxOf(inp, t), fg.info, fg.fact) : null
  const fgAwayEnd = fgAway && !state.facts.undone.has(awayEndEvent(date, fg!.info.id, fgAway).id) ? fgAway : null
  // SD-1: one block, one start. The blocks an earlier list of this pass begins (a fixed block of a parallel group the start of another fixed
  // block of it begins with the group, T1197) get no start of their own beside it; and a fixed block whose start by its group you took back
  // („Cofnij”, in its window) – the group decided it: its own start does not come back that day, as a fixed start taken back never does.
  const begunHere = new Set<string>()
  const takenBack = groupStartsTakenBack(inp)
  for (const b of state.blocks) {
    if (!b.fixed || b.waits || !b.inPlan || disconnected) continue
    if (begunHere.has(b.id)) continue
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const span = plannedSpan(b, byId)
    if (!span || nowIdx < span.start || nowIdx >= span.end) continue
    if (takenBack.get(b.id)?.some((m) => m >= span.start && m < span.end)) continue
    let from = at(span.start)
    // Due in „Odcinam się”, it did not start and was „do potwierdzenia”: after „Wracam” it runs from that instant (spec
    // „Odcinam się”); a recorded lecture runs on through it.
    if (!b.recorded) for (const d of [...state.facts.disconnect].sort((x, y) => x.from - y.from)) if (d.to !== OPEN && at(d.from) <= from && at(d.to) > from) from = at(d.to)
    // Before the day's first use a fixed block at the computer is „do potwierdzenia” (spec „Bloki”): it starts at the use.
    if (placeOf(b) !== 'away') {
      if (firstUse == null) continue
      from = Math.max(from, firstUse)
    }
    // The block in front the app's close ended before this start (the rule 'shutdown', in the same pass) is not in front
    // then: it holds nothing back and is not paused – a pause after its end would move the end to the pause (G2). A start
    // in the foreground (the one that would pause it) waits for that end until it is due; one in the background touches
    // it not and does not wait.
    const closedFg = fg ? shutdowns.get(fg.info.id) : undefined
    const closedBefore = closedFg && !state.facts.undone.has(closedFg.end.id) && closedFg.end.at <= from ? closedFg : null
    if (closedBefore && !closedBefore.due && !b.bg) continue
    // A block away from the computer in front that the first use (or its limit) ends at this start or before – the start
    // of a block at the computer waits for that use – is not in front either (T1135): its end is written in the same
    // pass, and the fixed block takes the foreground instead of going to the background behind a meal or a routine.
    const endsBefore = !closedBefore && fgAwayEnd != null && fgAwayEnd.at <= from
    const front = closedBefore || endsBefore ? null : fg
    if (!b.bg && front?.info.isRegen) continue
    // Held by a regeneration that has ended since its planned start: it starts at that end (spec „Bloki”).
    for (const r of state.blocks) {
      const rf = r.isRegen ? state.facts.blocks.get(r.id) : undefined
      if (rf?.endedAt != null && rf.endedAt > span.start && rf.endedAt <= nowIdx && !(rf.runs.at(-1)?.bg ?? false)) from = Math.max(from, at(rf.endedAt))
    }
    if (!due(from)) continue
    let bg = b.bg
    const list: AutoEvent[] = []
    const root = groupRootIn(inp.ctx.plan, b.id)
    // A fixed block of the group in front joins it (T1209): behind, pausing nothing – the group runs on in parallel.
    if (!bg && front && root != null && inGroupOf(inp.ctx.plan, front, b.id)) bg = true
    else if (!bg && front) {
      if (front.info.protectedLife || isFixedLike(front.info)) bg = true
      // One already past its planned end at this start pauses, as before 1.42 (D350, T3346): behind it would have no end of its own – the rest
      // of its parallel group pauses with it (D499, T1195).
      else if (front.plannedEnd < idxOf(state.grid, from)) {
        list.push(auto(date, 'fixedStart', { k: 'block.pause', block: front.info.id, at: from }))
        if (front.fact.group != null)
          for (const x of t.bg) if (x.fact.group === front.fact.group && groupMate(x)) list.push(auto(date, 'fixedStart', { k: 'block.pause', block: x.info.id, at: from }))
      }
      // D701 (replaces the pause of D350): the flexible block in front goes on behind, beside the fixed one, to its own end – nothing pauses
      // (the rest of its parallel group runs on behind as it did).
      else list.push(auto(date, 'fixedStart', { k: 'block.fg', block: front.info.id, at: from, bg: true }))
    }
    list.push(
      auto(date, 'fixedStart', {
        k: 'block.start',
        block: b.id,
        at: from,
        bg,
        // As a click writes it (T1024): with what names the block.
        planned: startPlanned(b, inp.ctx.plan),
        confirmUntil: null,
        how: 'auto',
        ...(root != null ? { group: root } : {})
      })
    )
    // D499 (T1197): a block of a parallel group begun by itself begins the whole group, as „Zacznij” does – but none an earlier list of this pass begins.
    list.push(...groupAutoStarts(inp, b.id, from).filter((e) => typeof e.block !== 'string' || !begunHere.has(e.block)))
    // A list `autoActions` will take (none of its events taken back): its blocks are begun in this pass.
    if (!list.some((e) => state.facts.undone.has(e.id))) for (const e of list) if (e.k === 'block.start' && typeof e.block === 'string') begunHere.add(e.block)
    out.push(list)
  }
  return out
}

/**
 * SD-1: the minutes (grid indexes) the start of each block by its parallel group (`GROUP_START_RULE`) was taken back at by you („Cofnij”) – a fixed
 * block of the group never starts by itself again in that window (`fixedStartLists`).
 */
function groupStartsTakenBack(inp: AutoInput): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const [block, ats] of startsTakenBack(inp.ctx.events, inp.state.facts.undone, GROUP_START_RULE)) out.set(block, ats.map((at) => idxOf(inp.state.grid, at)))
  return out
}

/**
 * D1041, D1045 (T5992): where a flexible block that starts by itself begins (a grid index) – its own hour; a block beside another at the group's
 * planned start and its offset (D963); an anchored one (D194) at its place in the forecast once its anchor has ended (after the anchor's buffer, D583);
 * null – not known (its anchor not ended, no place).
 */
export function selfStartIdx(state: DayState, b: BlockInfo, byId: Map<string, BlockInfo>): number | null {
  if (b.start == null && b.alongside == null && b.anchor != null) {
    if (state.facts.blocks.get(b.anchor)?.endedAt == null) return null
    return state.forecast.find((p) => p.block.id === b.id && !p.running)?.due ?? null
  }
  return plannedSpan(b, byId)?.start ?? null
}

/** A block's start by itself told ahead (D1046): its instant (ms) and whether „Nie zaczynaj” took it off today. */
export interface SelfStartNotice {
  block: string
  at: number
  skipped: boolean
}

/**
 * D1046, D1054 (T5999, T6015): the blocks that start by themselves within `SELF_START_NOTICE_MIN` from now (`nowMs`) – every such start: a fixed one at
 * its hour (`fixedStart`; not one that waits for „Zacznij”), a flexible one set so (`autoStart`), the rest of the parallel group such a block begins
 * (`groupStart`, D499 – at its start, a block with a start of its own in it after its offset) and a block beside a running group at its hour
 * (`besideStart`, D970) –, not begun, parked nor cancelled, and the ones of them „Nie zaczynaj” took off today (`skipped`), up to their hour. The bar's
 * quiet line and the tile's note. `events` – the day's (a start beside its group you took back is none).
 */
export function selfStartNotices(state: DayState, nowMs: number, events?: DayContext['events']): SelfStartNotice[] {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const out = new Map<string, SelfStartNotice>()
  const open = (b: BlockInfo) => {
    const f = state.facts.blocks.get(b.id)
    return b.inPlan && !(f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null))
  }
  const add = (b: BlockInfo, at: number) => {
    if (out.has(b.id) || nowMs < at - SELF_START_NOTICE_MIN * MIN || nowMs >= at) return
    out.set(b.id, { block: b.id, at, skipped: !!b.selfSkipped })
  }
  // Beside a running group: its hour there (`besideDue` – the group's start and its offset).
  const besideBack = events ? startsTakenBack(events, state.facts.undone, BESIDE_START_RULE) : null
  const t = timerNow(state)
  for (const d of besideDue(state, t, events, true)) if (open(d.info)) add(d.info, d.at)
  // T6019 (review r2 #5): a group that runs – its blocks not begun start by `besideStart` (above, from the group's start), never at their planned hour.
  const running = [...(t.fg ? [t.fg] : []), ...t.bg]
  const groupRuns = (root: string) => running.some((x) => x.info.id === root || x.info.alongside === root)
  for (const b of state.blocks) {
    // T6062 (review r3 E): a fixed one still starts at its hour (`fixedStartLists`, T1209) – its notice stays.
    if (!b.selfStarts || !open(b) || (!b.fixed && b.alongside != null && groupRuns(b.alongside))) continue
    const start = b.fixed ? (plannedSpan(b, byId)?.start ?? null) : selfStartIdx(state, b, byId)
    if (start == null) continue
    add(b, atOf(state.grid, start))
    // The rest of its group (one root and the blocks beside it): with it, a block with a start of its own after its offset from the group's start.
    const root = b.alongside ?? b.id
    if (b.selfSkipped || groupRuns(root)) continue
    const base = start - (root === b.id ? 0 : (b.besideMin ?? 0))
    for (const m of state.blocks) {
      // T5302: a start beside the group you took back – the group's start begins it not (`groupStarts`).
      if (m.id === b.id || (m.id !== root && m.alongside !== root) || m.fixed || m.waits || m.selfStartOff || !open(m) || besideBack?.has(m.id)) continue
      add(m, atOf(state.grid, Math.max(start, base + (m.besideMin ?? 0))))
    }
  }
  return [...out.values()].sort((x, y) => x.at - y.at || (x.block < y.block ? -1 : 1))
}

/**
 * D1041, D1045 (T5992): the starts of flexible blocks set to start by themselves (`BlockInfo.autoStart`) due now – the earliest first. At its hour, for its
 * planned length; nothing in front – in front; a block running in front – beside it, behind: the block in front runs on, nothing pauses or goes behind
 * (D1045). As a fixed start: not in „Odcinam się” (after „Wracam” from that instant), nor while a request runs; one at the computer not before the
 * day's first use; a block in front the close ended before, or one away from the computer the first use ends by then, is not in front. A block of a
 * parallel group begins its group (D499, as „Zacznij”); one beside a running group is the rule `besideStart`'s (D970). Its id holds its planned start –
 * one taken back by „Cofnij” never starts by itself again at it.
 */
function selfStartLists(inp: AutoInput, t: TimerNow, shutdowns: Map<string, ShutdownEnd>): AutoEvent[][] {
  const { state, activity } = inp
  if (state.facts.disconnect.some((d) => d.to === OPEN) || state.facts.requests.some((r) => r.to === OPEN)) return []
  const date = state.grid.date
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const at = (idx: number) => atOf(state.grid, idx)
  const fg = t.fg
  const running = [...(fg ? [fg] : []), ...t.bg]
  const firstUse = dayFirstUse(state, activity)
  const fgAway = fg && placeOf(fg.info) === 'away' && !shutdowns.has(fg.info.id) ? awayEnd(ctxOf(inp, t), fg.info, fg.fact) : null
  const fgAwayEnd = fgAway && !state.facts.undone.has(awayEndEvent(date, fg!.info.id, fgAway).id) ? fgAway : null
  const out: Array<{ at: number; list: AutoEvent[] }> = []
  for (const b of state.blocks) {
    if (b.fixed || !b.autoStart || !b.inPlan) continue
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    // Beside a group that runs: `besideStart` begins it at its offset (D970) – or the group's start did.
    if (b.alongside != null && running.some((x) => x.info.id === b.alongside || x.info.alongside === b.alongside)) continue
    const start = selfStartIdx(state, b, byId)
    if (start == null || sleptThrough(inp.ctx, state.grid, start) || state.now < start || state.now >= start + b.durationMin) continue
    let from = at(start)
    // T6011 (review r1 #10): after „Wracam” or a request's end from that instant – one inside a request that is over begins at its end.
    for (const d of [...state.facts.disconnect, ...state.facts.requests].sort((x, y) => x.from - y.from)) if (d.to !== OPEN && at(d.from) <= from && at(d.to) > from) from = at(d.to)
    if (placeOf(b) !== 'away') {
      if (firstUse == null) continue
      from = Math.max(from, firstUse)
    }
    if (from > inp.gate || from > inp.now) continue
    // T6010 (review r1 #8): work past the approved boundary nobody confirmed waits for its own „Zacznij” (as `besideStart`, T1205).
    if (startCost(state, b, from)) continue
    const closedFg = fg ? shutdowns.get(fg.info.id) : undefined
    const closedBefore = closedFg && !state.facts.undone.has(closedFg.end.id) && closedFg.end.at <= from ? closedFg : null
    if (closedBefore && !closedBefore.due) continue
    const front = closedBefore || (fgAwayEnd != null && fgAwayEnd.at <= from) ? null : fg
    const root = groupRootIn(inp.ctx.plan, b.id)
    const id = derivedId(date, 'auto', SELF_START_RULE, 'block.start', b.id, at(start))
    const lead: AutoEvent = { id, autoRule: SELF_START_RULE, k: 'block.start', block: b.id, at: from, bg: b.bg || front != null, planned: startPlanned(b, inp.ctx.plan), confirmUntil: null, how: 'auto', ...(root != null ? { group: root } : {}) }
    out.push({ at: from, list: [lead, ...groupAutoStarts(inp, b.id, from).map((e) => ({ ...e, ...(front != null && e.k === 'block.start' ? { bg: true } : {}) }))] })
  }
  return out.sort((x, y) => x.at - y.at).map((x) => x.list)
}

/**
 * The leader's same pass starts a fixed block that pauses a running block the app's close interrupted (the start due
 * before the close, not written yet): its pause comes before that end – the bar lays nothing over the day then and waits
 * for the settling, as in 1.0.1 (D345).
 */
export function fixedStartPausesClosed(inp: AutoInput, t: TimerNow, shutdowns: Map<string, ShutdownEnd>): boolean {
  const undone = inp.state.facts.undone
  return fixedStartLists(inp, t, shutdowns).some((list) => !list.some((e) => undone.has(e.id)) && list.some((e) => (e.k === 'block.pause' || e.k === 'block.fg') && typeof e.block === 'string' && shutdowns.has(e.block)))
}

/** The automatic actions due now (each written once – derived ids – and only up to the gate). */
export function autoActions(inp: AutoInput): AutoEvent[] {
  const { state, ctx, activity, gate } = inp
  const date = state.grid.date
  const nowIdx = state.now
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const out: AutoEvent[] = []
  const t = timerNow(state)
  const shutdowns = shutdownActions(inp, t)
  const at = (idx: number) => atOf(state.grid, idx)
  const due = (ms: number) => ms <= gate && ms <= inp.now
  const c = ctxOf(inp, t)
  const written = new Set(ctx.events.map((e) => e.id))
  /**
   * A rule's events: undone by „Cofnij” – the rule was overruled, the next rules judge the block (false); written
   * already or new – this rule decides the block now (true), the new ones are written.
   */
  const take = (list: AutoEvent[]): boolean => {
    if (list.some((e) => state.facts.undone.has(e.id))) return false
    for (const e of list) {
      if (written.has(e.id)) continue
      written.add(e.id)
      out.push(e)
    }
    return true
  }

  // The boundary approves itself at the start of the first work block (spec „Granica i koniec pracy”): written once, so
  // the list shows it and „Cofnij” opens it again.
  if (state.boundary.approved != null && state.boundary.auto && !state.facts.approvals.length && state.boundary.approvedAt != null && !state.facts.undos.length) {
    const when = at(state.boundary.approvedAt)
    if (due(when)) take([auto(date, 'boundary', { k: 'boundary.approve', at: when, boundary: at(state.boundary.approved), auto: true, plan: ctx.plan.map((b) => b.id) } as TimerDraft)])
  }

  // „Odcinam się” lasts at the latest to 04:00 (spec „Odcinam się”): the day that ended closes it – information only.
  const openCut = state.facts.disconnect.find((d) => d.to === OPEN)
  const dayEnd = state.grid.start + state.grid.length * MIN
  if (openCut && inp.now >= dayEnd && due(dayEnd)) take([auto(date, 'disconnect04', { k: 'disconnect.end', at: dayEnd })])

  // Fixed blocks start by themselves at their planned time (`fixedStartLists`).
  // Before them a flexible block away from the computer due earlier than the first of them in the foreground (D475,
  // `awayStarts`): written first, the fixed starts wait for the next pass and are judged with it in front – a morning
  // routine seen only at the day's first use still begins before the fixed block that use starts (T1137).
  const fixedLists = fixedStartLists(inp, t, shutdowns)
  let fixedFgAt = Number.POSITIVE_INFINITY
  for (const list of fixedLists) for (const e of list) if (e.k === 'block.start' && e.bg === false && !list.some((x) => state.facts.undone.has(x.id))) fixedFgAt = Math.min(fixedFgAt, e.at)
  const awayList = awayStarts(inp, t, fixedFgAt)
  if (!(awayList.length && take(awayList))) for (const list of fixedLists) take(list)
  // D1041, D1045 (T5992): a flexible block set to start by itself – after the fixed starts and the one away from the computer of this pass (a start in front
  // written in it: the next pass judges it with that block in front – beside it); one a pass, the earliest (the next pass follows at once, `nextCheckAt`).
  if (!out.some((e) => e.k === 'block.start')) for (const list of selfStartLists(inp, t, shutdowns)) if (take(list)) break
  const fg = t.fg
  // A block at the computer in front at its planned end, „jednym ciągiem” (D570, T2495).
  const desk = deskChainOf(inp, t)
  /**
   * Two asks without an answer: an hour after the first was seen (D238; the second ask 30 min after it, the end 30 min after that), at the last answer,
   * not before the planned end and – an active block – not before the first ask was seen; a passive block counts from the asking and ends at its planned
   * end. D1044 (T5995): never before your „Cofnij” of its end by the plan (the block ran on to it).
   */
  const takeTwoQuestions = (q: NextAsks, tb: RunningBlock): boolean => {
    if (!q.q2) return false
    const endAt = at(tb.plannedEnd)
    const when = q.q2.at + QUESTION_GAP_MIN * MIN
    const back = planEndBack(state, tb, ctx.events) ?? endAt
    const end = Math.max(q.passive ? endAt : Math.max(lastAnswerAt(state, tb.fact), endAt, q.q1.seen ?? endAt), back)
    return due(when) && take([auto(date, 'twoQuestions', { k: 'block.end', block: tb.info.id, at: end, done: null, rule: 'twoQuestions' })])
  }
  /**
   * T6006 (review r1 #9), T6074 (supersedes T6069): the instant of an end by the plan at `ms` (due at `dueAt` – in front a fixed block's 10 min without a
   * reaction after its planned end) – this pass (never past the gate) when the end was off at the block's start, is on now (`switchedOnLate`) and a
   * leader's pass saw it still off past `dueAt` (`seenOffPast`): switched on after it was due, it was not written before this pass. Else `ms`, as one on
   * all along. Its id stays the plan's.
   */
  const lateAt = (ms: number, tb: Pick<RunningBlock, 'info' | 'fact'>, kind: EndSwitch, dueAt: number = ms): number =>
    switchedOnLate(tb.fact, kind) && seenOffPast(state, tb, kind, dueAt) ? Math.max(ms, Math.min(gate, inp.now)) : ms
  const late = (e: AutoEvent, tb: Pick<RunningBlock, 'info' | 'fact'>, kind: EndSwitch, dueAt: number = e.at): AutoEvent => ({ ...e, at: lateAt(e.at, tb, kind, dueAt) })
  /**
   * D1041 (T5993): the end by the plan of a flexible block set to end by itself – at its planned end (never before its run began), done. T6007 (review r1
   * #6): at its countdown's 0:00 (`endsAtOf` – the seconds of its click), as the chain at the computer and a regeneration's zero; T6008 (#7): none while
   * its „Przedłuż” waits for the second click here (`hold`). `kind` – what switches it on (`switchedOnLate`). T6065 (review r4 #1): under the first of its
   * ids not taken back (`autoEndIds`, as `freshEnd`) – one a leader's check took back (T6063: a return in an earlier minute) holds again once that
   * return's end is taken back by your „Cofnij” (or by a check); your „Cofnij” of the end by the plan itself turns it off (`planEndOff`). T6071 (final
   * review #2): all of them taken back – none: the block's usual rules judge it (away from the computer `awayEnd`), never the undone id again.
   */
  const selfEndOf = (tb: RunningBlock, kind: EndSwitch = 'autoEnd'): AutoEvent | null => {
    if (inp.hold?.has(tb.info.id)) return null
    // T6019: never before its present stretch (a switch front / behind is none – `stretchFrom`).
    if (tb.plannedEnd < stretchFrom(tb.fact)) return null
    const e = auto(date, SELF_END_RULE, { k: 'block.end', block: tb.info.id, at: endsAtOf(state, tb, byId), done: true, rule: SELF_END_RULE, fin: true })
    const id = autoEndIds(date, SELF_END_RULE, tb.info.id, e.at).find((x) => !state.facts.undone.has(x))
    if (id == null) return null
    return late(id !== e.id ? { ...e, id } : e, tb, kind)
  }

  // Running blocks.
  for (const tb of [...(fg ? [fg] : []), ...t.bg]) {
    const b = tb.info
    const f = tb.fact
    // A block of a group taking the front this pass (`groupFront`, below): judged from the next pass, with its run in front –
    // not from the run behind it had before (T1257).
    if (tb === fg && f.group != null && (f.runs.at(-1)?.bg ?? false)) continue
    const endAt = at(tb.plannedEnd)
    const runFrom = runFromOf(state.grid, f)
    // The app was closed (or crashed) with the block running and no computer observed since: it ended at the close (D252).
    const closed = shutdowns.get(b.id)
    if (closed) {
      if (!closed.due) continue
      if (take([closed.end])) continue
    }
    // D1043, D1044 (T5995): the end by the plan holds – its end by itself on and not taken back by your „Cofnij”; else the block asks „Dalej?” (below).
    const byPlan = endsByPlan(state, tb, ctx.events)
    if (b.fixed || b.rules.kind === 'session') {
      // A fixed block in the background and a session (also in the foreground) end at their planned end;
      // a fixed block in the foreground 10 min after it without a reaction – at its planned end.
      const inFg = tb === fg
      const session = b.rules.kind === 'session'
      const when = !inFg || session ? endAt : endAt + FIXED_REACTION_MIN * MIN
      const rule = inFg && !session ? 'fixedNoReaction' : 'plan'
      // A fixed block to its planned end is done explicitly (D484 – `fin`, T1121).
      if (byPlan && due(when) && nowIdx >= tb.plannedEnd && take([late(auto(date, rule, { k: 'block.end', block: b.id, at: endAt, done: null, rule, fin: true }), tb, 'autoEnd', when)])) continue
      // A session ends at the last input outside the app once no computer had presence for 30 min (D193, D210).
      if (session) {
        const end = sessionLastInputEnd(activity, runFrom, inp.now)
        if (end && due(end.due)) take([auto(date, 'lastInput', { k: 'block.end', block: b.id, at: end.at, done: null, rule: 'lastInput' })])
      }
      if (byPlan) continue
    }
    // D1044 (T5996): a block behind whose end by the plan does not hold (taken back, or „Zaczyna i kończy się sam: nie”; D1053 – none: planned in the background,
    // sent behind) asks „Dalej?” – two asks without an answer end it (as in front, below); T6005 (review r1 #3): a block away from the computer ends at
    // the return after its planned end (your „Cofnij”), at the latest the bedtime (`awayEnd`).
    const behind = tb !== fg ? behindEnd(state, tb, ctx.events) : null
    if (behind && !behind.on) {
      if (placeOf(b) === 'away') {
        const away = awayEnd(c, b, f)
        if (away && due(away.at)) take([freshEnd(state, date, b.id, away)])
        continue
      }
      const q = asksOf(state, tb, true, ctx.events)
      if (q && !takeTwoQuestions(q, tb) && q.q1.seen == null) {
        // Nobody saw it: at the computer – the idle threshold, as in front (D231).
        const idle = idleEnd(c, b, f)
        if (idle != null && due(idle.due)) take([auto(date, 'idle', { k: 'block.end', block: b.id, at: idle.at, done: null, rule: 'idle' })])
      }
      continue
    }
    // A block of a parallel group behind ends by itself at its planned end, done; the one in front goes on (D499, T1198).
    if (tb !== fg && f.group != null && !b.bg && !b.fixed && b.rules.kind !== 'session') {
      if (due(endAt) && nowIdx >= tb.plannedEnd) take([late(auto(date, GROUP_PLAN_RULE, { k: 'block.end', block: b.id, at: endAt, done: true, rule: GROUP_PLAN_RULE, fin: true }), tb, 'off')])
      continue
    }
    // D701: a flexible block a fixed start sent behind runs beside it to its own planned end – there it ends by itself, done (its end at the very
    // start behind too: the end is never before it went behind). One already past its planned end then is paused instead (T3346); one sent
    // behind so by an older version runs on with no end by itself (D708: nothing ends by itself – you end it).
    if (tb !== fg && !b.bg && !b.fixed && b.rules.kind !== 'session' && besideFixed(state, b.id, ctx.events)) {
      if (tb.plannedEnd >= f.runs.at(-1)!.from && due(endAt) && nowIdx >= tb.plannedEnd) take([late(auto(date, FIXED_BESIDE_RULE, { k: 'block.end', block: b.id, at: endAt, done: true, rule: FIXED_BESIDE_RULE, fin: true }), tb, 'off')])
      continue
    }
    // D1041 (T5993): a flexible block set to end by itself ends at its planned end, done („według planu”) – behind here; in front below, after the chain
    // at the computer (it ends the block done too and begins the next one). A regeneration at the computer has its own (`regenPlan`); away from the computer
    // the first use (or its limit) before the planned end ends it there (`awayEnd`). Behind – as `behindEnd` says (T6003: a regeneration at the computer too).
    const selfEndAt =
      tb !== fg
        ? behind?.rule === SELF_END_RULE && behind.on
          ? selfEndOf(tb, b.autoEnd ? 'autoEnd' : 'off')
          : null
        : byPlan && !b.fixed && b.rules.kind !== 'session' && !regenAtDesk(b)
          ? selfEndOf(tb)
          : null
    if (tb !== fg) {
      if (selfEndAt != null && due(selfEndAt.at) && nowIdx >= tb.plannedEnd) take([selfEndAt])
      continue
    }
    // „Jednym ciągiem” at the computer: the end and the next start – not after a start in front or a pause of this block in the same
    // pass (T2864), and only once the absences counted out before its instant are written (T2866: the same result however late the
    // leader is – they first, the chain the next pass, `nextCheckAt`); before the absences' own judging (an absence written earlier in
    // the block does not stop it – you were active at the end).
    if (desk && desk.events[0]!.block === b.id && due(desk.at) && !out.some((e) => (e.k === 'block.start' && e.bg === false) || (e.k === 'block.pause' && e.block === b.id))) {
      const absenceDue = absencesOf(state, activity, b, f).some((x) => x.back != null && x.back <= desk.at && !written.has(auto(date, 'absence', { k: 'block.pause', block: b.id, at: x.away }).id))
      if (!absenceDue && take(desk.events)) continue
    }
    // D667, D699, D705 (R1): a regeneration at the computer that may end by itself (`regenZero`) ends at the zero of its countdown, done – written
    // by the computer at which you are then (`regenEndOf`): the leader itself when it is that one (its own input, no gate), else another
    // computer. The rules below that end it without your answer (the idle threshold, two questions) wait until the gate is past the zero's
    // window (`REGEN_WRITE_MS`): an end written there has reached the leader by then (T3292) – none: as before 1.39.0. Only while such an end
    // is pending (`regenPending` – the rule the writer and its bar keep).
    const regenAt = regenAtDesk(b) ? regenPending(state, tb, ctx.events, byId) : null
    if (regenAt != null) {
      const mine = inp.present !== undefined ? regenEndOf(inp, t) : null
      if (mine && take([mine])) continue
      if (!due(regenAt.zero + REGEN_WRITE_MS)) continue
    }
    // Away from the computer: the first use after at least 2 min without input, a limit, the bedtime.
    const away = awayEnd(c, b, f)
    // T6019 (review r2 #4): at minute precision – the end by the plan (at its countdown's 0:00, with the seconds of its click, T6007) wins the minute of
    // its planned end over the chain's end there and a return in it.
    if (away && !(selfEndAt != null && idxOf(state.grid, selfEndAt.at) <= idxOf(state.grid, away.at))) {
      if (!due(away.at)) continue
      if (take([freshEnd(state, date, b.id, away)])) continue
    }
    // An absence from the threshold of its question during a work or project block (one overruled by „Cofnij” or an
    // answer is passed over – a later one is judged).
    let decided = false
    for (const abs of absencesOf(state, activity, b, f)) {
      if (abs.back == null || abs.back > endAt) {
        // The planned end has passed (or will before any return): the block ends when you left (D256).
        if (inp.now < endAt || !due(abs.away + state.settings.absenceQuestionMin * MIN)) {
          decided = true
          break
        }
        if (take([auto(date, 'absence', { k: 'block.end', block: b.id, at: Math.max(abs.away, at(f.startedAt ?? 0)), done: null, rule: 'absence' })])) {
          decided = true
          break
        }
      } else if (due(abs.back)) {
        // Back before the planned end: the block goes on, the absence counted out as time without a block (D260).
        if (take([auto(date, 'absence', { k: 'block.pause', block: b.id, at: abs.away }), auto(date, 'absence', { k: 'block.resume', block: b.id, at: abs.back, confirmUntil: null })])) {
          decided = true
          break
        }
      }
    }
    if (decided) continue
    // D1041 (T5993): in front at its planned end – done, „według planu” (an absence through its planned end ends it when you left, D256 – above).
    if (selfEndAt != null) {
      if (due(selfEndAt.at) && nowIdx >= tb.plannedEnd) take([selfEndAt])
      continue
    }
    const q = nextQuestions(state, t, ctx.events, inp.now)
    if (q && q.block.id === b.id) {
      if (takeTwoQuestions(q, tb)) continue
      // Nobody saw it: a block at the computer ends by the idle threshold, at the last input (D231).
      if (q.q1.seen == null) {
        const end = idleEnd(c, b, f)
        if (end != null && due(end.due)) take([auto(date, 'idle', { k: 'block.end', block: b.id, at: end.at, done: null, rule: 'idle' })])
      }
    }
  }

  // T5309 (review r4): an end of a running block written later with an earlier instant – a close (`shutdown`, also one not past the gate yet) or a fixed
  // block (a session) at its planned end (in front `fixedNoReaction` – 10 min after it): by that instant the block no longer ran.
  const endsBy = (tb: RunningBlock, when: number): boolean => {
    const closed = shutdowns.get(tb.info.id)
    if (closed && !state.facts.undone.has(closed.end.id) && closed.end.at <= when) return true
    const session = tb.info.rules.kind === 'session'
    // D1041, D1044 (T5993): only while its end by the plan holds – a flexible block set to end by itself too.
    if (!endsByPlan(state, tb, ctx.events)) return false
    const rule = !tb.info.fixed && !session ? SELF_END_RULE : tb === t.fg && !session ? 'fixedNoReaction' : 'plan'
    // T6007: a flexible block's at its countdown's 0:00 (`selfEndOf`); T6065 – under any of its ids not taken back.
    const endAt = rule === SELF_END_RULE ? endsAtOf(state, tb, byId) : at(tb.plannedEnd)
    const ids = rule === SELF_END_RULE ? autoEndIds(date, rule, tb.info.id, endAt) : [derivedId(date, 'auto', rule, 'block.end', tb.info.id, endAt)]
    // T6070 (final review #1), T6074: at the instant its writer gives it – one switched on late (`lateAt`) ends at this pass, not at its planned end.
    const writtenAt = lateAt(endAt, tb, 'autoEnd', rule === 'fixedNoReaction' ? endAt + FIXED_REACTION_MIN * MIN : endAt)
    return writtenAt <= when && ids.some((id) => !state.facts.undone.has(id))
  }
  // D970 (T5299): a block beside a running group with a start of its own (D963) begins at its hour behind, as a block of the group – each on its own
  // row with „Cofnij” (taken back – never again by itself, T5302); work past the approved boundary nobody confirmed waits for its own „Zacznij” (T1205).
  for (const d of besideDue(state, t, ctx.events)) {
    if (!due(d.at) || startCost(state, d.info, d.at)) continue
    // T5309: a block of its group with such an end by its hour – the pass after that end is written judges it (the group may not run then).
    if ([...(t.fg ? [t.fg] : []), ...t.bg].some((tb) => d.ids.includes(tb.info.id) && endsBy(tb, d.at))) continue
    // T5301 (review r3): `besideDue` counts the state before this pass – a start of the block written in it (`fixedStart`), or an end or a pause of a
    // block of its group by its hour (`fixedNoReaction`, a close): the next pass judges it on the state with them.
    const decided = out.some((e) => {
      const block = typeof e.block === 'string' ? e.block : null
      if (block == null) return false
      return block === d.info.id ? e.k === 'block.start' : d.ids.includes(block) && (e.k === 'block.end' || e.k === 'block.pause') && e.at <= d.at
    })
    if (decided) continue
    take([auto(date, BESIDE_START_RULE, { k: 'block.start', block: d.info.id, at: d.at, bg: true, planned: startPlanned(d.info, ctx.plan), confirmUntil: null, how: 'auto', group: d.group })])
  }

  // D493 (T1259): a block of a parallel group the timer puts in front (`groupFront` – nothing else runs in front) still runs
  // behind in the log: the leader writes it to the front from when the front was free – the facts (energy, the forecast,
  // requests after the fact, the start of a block away from the computer, a regeneration holding a fixed block) see it there.
  const front = t.fg
  if (front && front.fact.group != null && (front.fact.runs.at(-1)?.bg ?? false)) {
    let freeIdx = front.fact.runs.at(-1)!.from
    for (const [, f] of state.facts.blocks) for (const r of f.runs) if (!r.bg && r.to !== OPEN && r.to <= nowIdx) freeIdx = Math.max(freeIdx, r.to)
    for (const r of state.facts.requests) if (r.to !== OPEN) freeIdx = Math.max(freeIdx, r.to)
    for (const d of state.facts.disconnect) if (d.to !== OPEN) freeIdx = Math.max(freeIdx, d.to)
    const when = at(freeIdx)
    if (due(when)) take([auto(date, GROUP_FRONT_RULE, { k: 'block.fg', block: front.info.id, at: when, bg: false })])
  }

  // Requests without „Koniec”: the first use after 2 min without input, the limit, the bedtime (spec „Prośba”).
  for (const e of requestAutoEnds(state, activity, inp.now, gate)) take([e])

  // Automatic ends that a later log shows wrong (input within the threshold, an earlier first use): undone, and the rule
  // judges the block again (spec „log, który przyjdzie później i pokaże wejście w tym progu, go unieważnia”).
  for (const a of state.facts.autos) {
    if (a.k !== 'block.end' || !a.block || !['idle', 'firstUse', 'limit', 'absence', 'lastInput', AWAY_PLAN_RULE, AWAY_CHAIN_RULE, SELF_END_RULE].includes(a.rule)) continue
    const f = state.facts.blocks.get(a.block)
    const info = byId.get(a.block)
    if (!f || !info || f.endId !== a.id) continue
    const open = unended(f)
    const revalidate = (reason: string): AutoEvent => ({ id: derivedId(date, 'auto', 'revalidate', a.id), k: 'undo', at: inp.now, target: a.id, reason, autoRule: 'revalidate' })
    if (a.rule === SELF_END_RULE) {
      // T6063: an end by itself (`autoEnd`) of a block away from the computer, in front (it won the minute of its planned end, T6019) that a later log
      // shows earlier – a return in an earlier minute: the new end in the same pass, as an end by the chain (T1966). Never a later one; else it stands.
      // T6067 (review r4 #3): only a return (`firstUse`) – a limit or the bedtime count no pauses (an earlier minute than a planned end with them).
      if (placeOf(info) !== 'away' || open.runs.at(-1)?.bg) continue
      const r = awayEnd(c, info, open)
      if (r && r.rule === 'firstUse' && idxOf(state.grid, r.at) < a.at && due(r.at)) take([revalidate('later log'), freshEnd(state, date, a.block, r)])
      continue
    }
    let still: number | null = null
    if (a.rule === 'idle') {
      // An absence longer than its question's threshold that began before the planned end wins over the idle threshold
      // (spec „ten koniec wygrywa z końcem progiem bezczynności”): the end moves to when you left.
      // T6009 (review r1 #4): not of a block that ran behind (an absence is the question of the block in front – an earlier one would move its end
      // back before its planned end or your „Cofnij”).
      const abs = open.runs.at(-1)?.bg ? null : absenceOf(state, activity, info, open)
      const plannedEnd = atOf(state.grid, plannedEndOf(state, info, open))
      if (abs && abs.away < plannedEnd && due(abs.away + state.settings.absenceQuestionMin * MIN)) {
        take([revalidate('absence'), auto(date, 'absence', { k: 'block.end', block: a.block, at: Math.max(abs.away, at(f.startedAt ?? 0)), done: null, rule: 'absence' })])
        continue
      }
      still = idleEnd(c, info, open)?.at ?? null
    } else if (a.rule === 'firstUse' || a.rule === 'limit' || a.rule === AWAY_PLAN_RULE || a.rule === AWAY_CHAIN_RULE) {
      const r = awayEnd(c, info, open)
      still = r && r.rule === a.rule ? r.at : null
      // An end by the plan („jednym ciągiem” or a commute, T1966) that a later log shows earlier (an earlier first use): the new
      // end in the same pass – a block begun by itself from the end that goes back never runs beside a block open again until
      // the next pass. Never a later one so (it would run under that block).
      if ((a.rule === AWAY_CHAIN_RULE || a.rule === AWAY_PLAN_RULE) && r && r.rule !== a.rule && r.at <= at(a.at) && due(r.at) && take([revalidate('later log'), freshEnd(state, date, a.block, r)])) continue
    } else if (a.rule === 'absence') {
      still = absencesOf(state, activity, info, open).some((x) => idxOf(state.grid, Math.max(x.away, at(f.startedAt ?? 0))) === f.endedAt) ? at(f.endedAt!) : null
    } else {
      // The session's end at the last input: input within the 30 min that justified it (a later log) undoes it (T311, T330).
      still = sessionLastInputEnd(activity, at(open.runs.at(-1)?.from ?? open.startedAt ?? 0), inp.now)?.at ?? null
    }
    if (still == null || idxOf(state.grid, still) !== f.endedAt) {
      // The block open again: the blocks the app began after its end before your return go back with it (T1970) – else they
      // would run beside it; one you changed since (or something else in front) – the end only, as before.
      const after = awayEndUndo(inp.ctx, state, activity, a, (idx) => chainOn(inp.ctx, state, idx)) ?? []
      take([revalidate('later log'), ...after.map((x) => ({ id: derivedId(date, 'auto', 'revalidate', x.id), k: 'undo' as const, at: inp.now, target: x.id, reason: 'later log', autoRule: 'revalidate' }))])
    }
  }
  // A block away from the computer begun by itself (D475) that a later log shows you were not away for (input within the
  // stretch that began it, on another computer): its start and its automatic end undone (T1140) – while only the app
  // touched it (`awayStartUndoable`). The block does not begin by itself again that day (its id is taken back).
  for (const a of state.facts.autos) {
    if (a.k !== 'block.start' || a.rule !== 'awayStart' || !a.block || state.facts.undone.has(a.id) || !awayStartUndoable(state, a)) continue
    const from = at(a.at)
    if (activity.idle.some((x) => x.from <= from + MIN && x.to - from >= AWAY_START_MIN * MIN)) continue
    // A stretch through its start still open (a later log split the one it began by): judged once it closes or is long enough
    // (T1968) – an undone start never begins again that day.
    if (activity.idle.some((x) => x.from <= from + MIN && x.to >= inp.now)) continue
    // „Jednym ciągiem” (T1963): a start after a block's end by the chain – the stretch you left in holds it.
    const sb = byId.get(a.block)
    const chainEnd = sb && sb.rules.kind !== 'commute' && chainOn(inp.ctx, state, a.at) ? chainEndOf(freeSince(state, from, (idx) => chainOn(inp.ctx, state, idx)), activity, from) : null
    if (chainEnd != null && chainKnownAt(activity, chainEnd, from) != null) continue
    const f = state.facts.blocks.get(a.block)
    const end = f?.endId ? state.facts.autos.find((x) => x.id === f.endId) : undefined
    // The rest of its group begun with it goes back too (T1204).
    take([a, ...(end ? [end] : []), ...groupStartsWith(state, a)].map((x) => ({ id: derivedId(date, 'auto', 'revalidate', x.id), k: 'undo', at: inp.now, target: x.id, reason: 'later log', autoRule: 'revalidate' })))
  }
  // The same for a request's end by input (the first use, the limit, the bedtime), with the block it resumed (the rule
  // resumes it again at the new end).
  for (const a of state.facts.autos) {
    if (a.k !== 'request.end' || !a.request || !REQUEST_END_RULES.includes(a.rule)) continue
    const r = state.facts.requests.find((x) => x.id === a.request)
    if (!r || r.endId !== a.id) continue
    const still = requestEndOf(state, activity, r)
    if (still && still.rule === a.rule && idxOf(state.grid, still.at) === r.to) continue
    take([a, ...resumedWith(state.facts, r)].map((x) => ({ id: derivedId(date, 'auto', 'revalidate', x.id), k: 'undo', at: inp.now, target: x.id, reason: 'later log', autoRule: 'revalidate' })))
  }
  // R1 (T3297): an end of a regeneration at the computer written without a „Przedłuż”, a pause or a request another computer wrote before it,
  // or followed by one only a running block accepts from a computer that had not got the end (`regenEndEarly`): taken back by the leader's check – the block runs on as those events say (not your „Cofnij”: it may end by itself at its
  // new zero), while nothing else took the front since (`regenPlanUndoable`).
  for (const a of state.facts.autos) {
    if (a.k !== 'block.end' || a.rule !== REGEN_PLAN_RULE || !a.block || state.facts.blocks.get(a.block)?.endId !== a.id) continue
    const info = byId.get(a.block)
    if (!info || !regenPlanUndoable(state, a) || !regenEndEarly(ctx, state, info, a)) continue
    take([{ id: derivedId(date, 'auto', 'revalidate', a.id), k: 'undo', at: inp.now, target: a.id, reason: 'later log', autoRule: 'revalidate' }])
  }
  // A chain at the computer (T2865, T465): a later log without input in the 2 min before its end (another computer's gap that came
  // after its „obserwacja trwa”) takes back both halves while the next block runs as it began – the block runs on, „Dalej?” as before;
  // the next one changed since – it stays.
  for (const a of state.facts.autos) {
    if (a.k !== 'block.end' || a.rule !== DESK_CHAIN_RULE || !a.block || state.facts.blocks.get(a.block)?.endId !== a.id) continue
    const e = ctx.events.find((x) => x.id === a.id) as { at?: unknown } | undefined
    const when = typeof e?.at === 'number' ? e.at : at(a.at)
    if (idleMinAt(activity, when) < AWAY_GAP_MIN) continue
    const pair = deskChainPair(state, a)
    if (pair?.alive) take(pair.ids.map((id) => ({ id: derivedId(date, 'auto', 'revalidate', id), k: 'undo' as const, at: inp.now, target: id, reason: 'later log', autoRule: 'revalidate' })))
  }
  return out
}

/** The questions open now (none of them answered), for the bar – in the order the bar shows them. */
export function questionsOf(inp: Omit<AutoInput, 'gate'> & { setsWorkEnd?: (id: string) => boolean }): Question[] {
  const { state, activity } = inp
  const date = state.grid.date
  const t = timerNow(state)
  const out: Question[] = []
  const at = (idx: number) => atOf(state.grid, idx)
  const clock = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

  const q = nextQuestions(state, t, inp.ctx.events, inp.now, inp.present !== undefined ? { present: inp.present } : undefined)
  // A chain at the computer that holds (T2499): no „Dalej?” while the leader writes it – at most `DESK_HOLD_MS` after the end.
  const desk = q ? deskChainOf(inp, t) : null
  if (q && !(desk && inp.now < desk.at + DESK_HOLD_MS)) {
    const last = isLastWork(state, q.block)
    const late = q.q1.seen != null && q.q1.seen - at(q.plannedEnd) >= LATE_SEEN_MIN * MIN
    const answers: Answer[] = [{ id: 'next', label: 'Dalej' }, { id: 'extend', label: EXTEND_LABEL }]
    if (last) answers.push({ id: 'workEnd', label: 'Koniec pracy' })
    if (late) answers.push({ id: 'endedAt', label: `Skończył się o ${clock(at(q.plannedEnd))}` })
    const second = q.q2 != null
    out.push({ id: second ? q.q2!.id : q.q1.id, kind: second ? 'next2' : 'next', block: q.block.id, askedAt: second ? q.q2!.at : q.q1.at, seenAt: second ? q.q2!.seen : q.q1.seen, text: 'Dalej?', answers, dot: true, silent: second })
  }
  // D1044 (T5996): „Dalej?” of a block behind whose end by the plan you took back (or that is set not to end by itself) – it ends after two asks.
  for (const b of behindQuestions(state, t, inp.ctx.events)) {
    const second = b.q2 != null
    const answers: Answer[] = [{ id: 'finish', label: 'Skończyłem' }, { id: 'extend', label: EXTEND_LABEL }]
    out.push({ id: second ? b.q2!.id : b.q1.id, kind: second ? 'next2' : 'next', block: b.block.id, askedAt: second ? b.q2!.at : b.q1.at, seenAt: second ? b.q2!.seen : b.q1.seen, text: 'Dalej?', answers, dot: true, silent: second, behind: true })
  }

  // „Koniec pracy?” – once, after the last work block, when the end is not confirmed and no fixed work block is left.
  const end = state.ends.at(-1)
  // After the day's close it is gone only with the end the close confirmed (its own `work.end`, G1).
  if (end && !end.confirmed && end.at <= state.now && !t.workEndConfirmed) {
    // A request that interrupted a work block resumes it at its end: no „Koniec pracy?” meanwhile (T503).
    const isWork = inp.setsWorkEnd ?? setsWorkEnd(state)
    const workRuns = [t.fg, ...t.bg].some((x) => x?.info.isWork && !x.info.rules.keepsRegen) || requestHoldsWork(state, isWork)
    // The last work block, where it stopped – its end, or a paused one's last run (G1, E8a.1, `lastWorkOf`). Only a block
    // that really ended by itself keeps the question back (D165).
    const lastWork = lastWorkOf(state, end.at, isWork)?.fact
    const silentEnd = lastWork?.endedAt != null && ['twoQuestions', 'idle', 'absence', 'shutdown'].includes(lastWork.endRule ?? '')
    // After „Dalej” on „Dalej?” of the last work block (ended by a click at or after its planned end) it asks 15 min later
    // (spec „Koniec pracy?”, T261).
    const lastInfo = lastWork ? state.blocks.find((b) => b.id === lastWork.id) : undefined
    const afterNext = !!lastWork && !!lastInfo && lastWork.endedAt != null && lastWork.endRule == null && lastWork.done === true && lastWork.endedAt >= plannedEndOf(state, lastInfo, lastWork)
    const askAt = afterNext ? end.at + 15 : end.at
    const id = questionId(date, 'workEnd', null, end.at)
    if (!workRuns && !silentEnd && askAt <= state.now && !state.facts.answers.has(id) && !fixedWorkLeft(state)) {
      // `askedAt` is the end „Tak” confirms.
      out.push({ id, kind: 'workEnd', block: null, askedAt: at(end.at), seenAt: state.facts.seen.get(id)?.at ?? null, text: 'Koniec pracy?', answers: [{ id: 'yes', label: 'Tak' }, { id: 'break', label: 'Przerwa' }, { id: 'working', label: 'Pracuję' }], dot: true, silent: true })
    }
  }

  // After a return from a block away from the computer, after an absence, after the app was closed: the default answer
  // stands, „popraw” changes it (no dot, D252).
  for (const a of state.facts.autos) {
    if (a.k !== 'block.end' || !a.block) continue
    const f = state.facts.blocks.get(a.block)
    if (!f || f.endId !== a.id) continue
    // T6073: a commute's end by itself (`autoEnd`) – as its `awayPlan`.
    const kind =
      a.rule === 'firstUse' || a.rule === 'limit' || a.rule === 'bedtime' || a.rule === AWAY_PLAN_RULE || selfEndAsksReturn(state, a)
        ? 'return'
        : a.rule === 'absence'
          ? 'absence'
          : a.rule === 'shutdown'
            ? 'shutdown'
            : null
    if (!kind) continue
    const id = questionId(date, kind, a.block, a.at)
    if (state.facts.answers.has(id)) continue
    const answers: Answer[] =
      kind === 'return'
        ? [{ id: 'keep', label: a.rule === 'firstUse' ? 'Trwał do teraz' : 'Tak zostaje' }, { id: 'endedAt', label: 'Skończył się o …' }]
        : kind === 'absence'
          ? [{ id: 'keep', label: 'Zakończyć w chwili odejścia' }, { id: 'subtract', label: 'Odliczyć nieobecność' }, { id: 'leave', label: 'Zostawić' }, ...ABSENCE_WHAT]
          : [{ id: 'keep', label: 'Skończył się przy wyłączeniu' }, { id: 'untilNow', label: 'Trwał do teraz' }, { id: 'endedAt', label: 'Skończył się o …' }]
    out.push({ id, kind, block: a.block, askedAt: at(a.at), seenAt: state.facts.seen.get(id)?.at ?? null, text: '', answers, dot: false, silent: true, ...(kind === 'absence' ? { span: absenceSpan(activity, at(a.at)) } : {}) })
  }
  // A request ended without „Koniec” (spec „Po powrocie pasek pyta krótko”, D263, T372): at the first use – „trwała do
  // teraz”, „skończyła się o…”, before its limit „jeszcze trwa” (it then lasts to „Koniec”, at most its limit); at its
  // limit or the bedtime – „tak zostaje”, „trwała do teraz” (the limit goes), „skończyła się o…”.
  for (const a of state.facts.autos) {
    if (a.k !== 'request.end' || !a.request || !REQUEST_END_RULES.includes(a.rule)) continue
    const r = state.facts.requests.find((x) => x.id === a.request)
    if (!r || r.endId !== a.id) continue
    const id = requestQuestionId(date, a.request)
    if (state.facts.answers.has(id)) continue
    const answers: Answer[] =
      a.rule === 'firstUse'
        ? [{ id: 'keep', label: 'Trwała do teraz' }, { id: 'endedAt', label: 'Skończyła się o …' }]
        : [{ id: 'keep', label: 'Tak zostaje' }, { id: 'untilNow', label: 'Trwała do teraz' }, { id: 'endedAt', label: 'Skończyła się o …' }]
    if (a.rule === 'firstUse' && inp.now < requestLimit(r, state.grid)) answers.push({ id: 'ongoing', label: 'Jeszcze trwa' })
    out.push({ id, kind: 'request', block: a.request, askedAt: at(a.at), seenAt: state.facts.seen.get(id)?.at ?? null, text: '', answers, dot: false, silent: true })
  }
  // An absence counted out while the block went on (back before its planned end): „Zostawić”, „Zakończyć” change it.
  for (const a of state.facts.autos) {
    if (a.rule !== 'absence' || a.k !== 'block.pause' || !a.block) continue
    const id = questionId(date, 'absence', a.block, a.at)
    if (state.facts.answers.has(id) || out.some((x) => x.id === id)) continue
    out.push({ id, kind: 'absence', block: a.block, askedAt: at(a.at), seenAt: state.facts.seen.get(id)?.at ?? null, text: '', answers: [{ id: 'keep', label: 'Odliczyć nieobecność' }, { id: 'end', label: 'Zakończyć w chwili odejścia' }, { id: 'leave', label: 'Zostawić' }, ...ABSENCE_WHAT], dot: false, silent: true, span: absenceSpan(activity, at(a.at)) })
  }
  return out
}

/** „Posiłek”, „regeneracja”, „byłem na prośbie”: what an absence was (spec „Bezczynność i nieobecność”, A1-09). */
const ABSENCE_WHAT: Answer[] = [
  { id: 'meal', label: 'Posiłek' },
  { id: 'regen', label: 'Regeneracja' },
  { id: 'request', label: 'Byłem na prośbie' }
]

/** How long after an absence a planned meal may start to be the one it was (spec, D277). */
const MEAL_AFTER_MIN = 45

/**
 * What an absence [away, back) was, as events (ms): „posiłek” – the earliest meal of the plan not started that overlaps
 * it or starts within 45 min after it, ended with its times (no note of accuracy, no sample: `how: 'plan'`; with
 * „Cofnij”), else the stretch is no rest; „regeneracja” – a block of regeneration over it; „byłem na prośbie” – a
 * request after the fact (its person asked in the ritual).
 */
function absenceWhat(state: DayState, block: string, answer: 'meal' | 'regen' | 'request', away: number, back: number, now: number, plan: readonly PlanBlock[]): TimerDraft[] {
  const a = idxOf(state.grid, away)
  const b = idxOf(state.grid, back)
  const id = (kind: string) => derivedId(state.grid.date, 'absence', kind, block, a)
  if (answer === 'meal') {
    const byId = new Map(state.blocks.map((x) => [x.id, x]))
    const meal = state.blocks
      .filter((x) => x.inPlan && x.rules.kind === 'meal' && state.facts.blocks.get(x.id)?.startedAt == null)
      .map((x) => ({ x, span: plannedSpan(x, byId) }))
      .filter((m): m is { x: BlockInfo; span: { start: number; end: number } } => !!m.span && m.span.start <= b + MEAL_AFTER_MIN && m.span.end > a)
      .sort((p, q) => p.span.start - q.span.start)[0]
    if (!meal) return [{ k: 'rest.not', at: now, from: away, to: back }]
    return [
      { k: 'block.start', block: meal.x.id, at: away, bg: false, planned: startPlanned(meal.x, plan), confirmUntil: null, how: 'plan', autoRule: 'absenceMeal' },
      { k: 'block.end', block: meal.x.id, at: back, done: true, rule: 'absenceMeal', autoRule: 'absenceMeal' }
    ]
  }
  if (answer === 'regen') {
    const rid = id('regen')
    return [
      { k: 'block.start', block: rid, at: away, bg: false, planned: { categoryId: REGEN_CATEGORY, variantId: null, durationMin: Math.max(1, b - a), fixed: false }, confirmUntil: null, how: 'plan', autoRule: 'absenceRegen' },
      { k: 'block.end', block: rid, at: back, done: true, rule: 'absenceRegen', autoRule: 'absenceRegen' }
    ]
  }
  // The request after the fact by its own action (the window's „po fakcie”): its splits, and none over another request.
  const r = requestAction(state, { a: 'requestAfter', request: id('request'), person: null, from: away, to: back }, now)
  return r.ok ? r.events : []
}

/** The stretch without input that began at `away` (the absence): to the return, null while it lasts. */
function absenceSpan(activity: Activity, away: number): { from: number; to: number | null } {
  const x = activity.idle.find((i) => i.from <= away + MIN && i.to >= away)
  return { from: away, to: x && x.to < activity.now ? x.to : null }
}

/**
 * What an answer to a question writes (the main process adds the base fields); null: the answer is a timer action. `plan` – the
 * day's plan: a start it writes (a meal after an absence) carries what names the block (T1024).
 */
export function answerEvents(state: DayState, q: Question, answer: string, at: number, value: number | null = null, plan: readonly PlanBlock[] = []): TimerDraft[] | null {
  const f = q.block ? state.facts.blocks.get(q.block) : undefined
  const mark: TimerDraft = { k: 'question.answer', at, question: q.id, answer, value }
  switch (q.kind) {
    case 'next':
    case 'next2':
      if (answer === 'endedAt' && q.block) return [{ k: 'block.end', block: q.block, at: value ?? at, done: true, rule: null }]
      return null
    case 'workEnd':
      if (answer === 'yes') return [{ k: 'work.end', at, end: q.askedAt }, ...workEndParking(state, null, at), mark]
      // „Przerwa” (T261): the later of the click plus 60 min and the planned end of the work left
      // (what it puts the 15-minute rule off to – its effect on the end of work comes with the ritual, T463).
      if (answer === 'break') return [{ ...mark, value: Math.max(at + 60 * MIN, state.forecastWorkEnd != null ? atOf(state.grid, state.forecastWorkEnd) : 0) }]
      return null
    case 'request': {
      const r = q.block ? state.facts.requests.find((x) => x.id === q.block) : undefined
      if (answer === 'keep' || !r?.endId) return [mark]
      // „Jeszcze trwa”: the request runs again (to „Koniec”, at most its limit) and the block it resumed waits again;
      // „trwała do teraz” after the limit, „skończyła się o…”: the end moves, and the block resumes then.
      const resumed = resumedWith(state.facts, r)
      const undo = [r.endId, ...resumed.map((x) => x.id)].map((target): TimerDraft => ({ k: 'undo', at, target, reason: answer }))
      if (answer === 'ongoing') return [...undo, mark]
      const end = answer === 'untilNow' ? at : answer === 'endedAt' ? value : null
      if (end == null) return [mark]
      const again = resumed.map((x): TimerDraft => (x.k === 'block.fg' ? { k: 'block.fg', block: x.block!, at: end, bg: false, autoRule: 'requestResume' } : { k: 'block.resume', block: x.block!, at: end, confirmUntil: null, autoRule: 'requestResume' }))
      return [...undo, { k: 'request.end', request: r.id, at: end }, ...again, mark]
    }
    case 'return':
    case 'shutdown':
      if (answer === 'keep') return [mark]
      if (!f?.endId || !q.block) return [mark]
      if (answer === 'untilNow') return [{ k: 'undo', at, target: f.endId, reason: answer }, { k: 'block.end', block: q.block, at, done: true, rule: null }, mark]
      if (answer === 'endedAt' && value != null) return [{ k: 'undo', at, target: f.endId, reason: answer }, { k: 'block.end', block: q.block, at: value, done: true, rule: null }, mark]
      return [mark]
    case 'absence': {
      if (!q.block || !f) return [mark]
      // Only this absence's actions: the end when you left, or the pause and the resume that counted it out.
      const askedIdx = idxOf(state.grid, q.askedAt)
      const mine = state.facts.autos.filter((a) => a.block === q.block && a.rule === 'absence')
      const pause = mine.find((a) => a.k === 'block.pause' && a.at === askedIdx)
      const resume = pause ? mine.filter((a) => a.k === 'block.resume' && a.at >= pause.at).sort((a, b) => a.at - b.at)[0] : undefined
      const end = !pause ? mine.find((a) => a.k === 'block.end' && a.id === f.endId && a.at === askedIdx) : undefined
      const undoAll = [pause, resume, end].filter((a): a is NonNullable<typeof a> => !!a).map((a) => ({ k: 'undo', at, target: a.id, reason: answer }) as TimerDraft)
      const away = pause ? atOf(state.grid, pause.at) : f.endedAt != null ? atOf(state.grid, f.endedAt) : at
      if (answer === 'keep') return [mark]
      if (answer === 'leave') return [...undoAll, mark]
      if (answer === 'end') return [...undoAll, { k: 'block.end', block: q.block, at: away, done: null, rule: 'absenceAnswer' }, mark]
      if (answer === 'subtract' && f.endId && f.endedAt != null) {
        // Counted out: from the return the block goes on – a work block that would create unconfirmed minutes after the
        // boundary waits paused, „Wznów” then shows the cost (T463).
        const back = resume ? atOf(state.grid, resume.at) : at
        const info = state.blocks.find((b) => b.id === q.block)
        const cost = info ? startCost(state, info, back) : null
        return [...undoAll, { k: 'block.pause', block: q.block, at: away }, ...(cost ? [] : [{ k: 'block.resume', block: q.block, at: back, confirmUntil: null }]), mark]
      }
      if (answer === 'meal' || answer === 'regen' || answer === 'request') {
        // What the absence was (D268, D273, D277, D280): the block ends when you left – resumed only by „odliczyć” – and
        // after a work or project block the time from the return stays time to explain, as without an answer.
        const back = resume ? atOf(state.grid, resume.at) : (q.span?.to ?? at)
        // Only a block nothing happened to since the absence counted it out (still paused, or running on from that
        // resume) ends when you left; one that ended, was paused again or met a later absence since keeps this absence
        // counted out – an end written back then would come after its later facts and count the minutes twice.
        const last = f.runs.at(-1)
        const still = !!pause && f.endedAt == null && (resume ? last?.from === resume.at && last.to === OPEN : last?.to === pause.at)
        const ended = still ? [{ k: 'undo', at, target: pause.id, reason: answer } as TimerDraft, ...(resume ? [{ k: 'undo', at, target: resume.id, reason: answer } as TimerDraft] : []), { k: 'block.end', block: q.block, at: away, done: null, rule: 'absence' }] : []
        return [...ended, ...absenceWhat(state, q.block, answer, away, Math.max(away + MIN, back), at, plan), mark]
      }
      return [mark]
    }
  }
  return null
}

/**
 * The next instant (ms) the timer has something due: a fixed block's planned start, a waiting block's window, a running
 * block's planned end (a fixed one in the foreground also 10 min after it), the second ask of „Dalej?” and the end after
 * it. The main process sets its exact timer on it; everything else waits for the 15-second check. A regeneration at the computer that may end
 * by itself (`regenZero` – `events`, the day's; none given: only the open run's start counts): its zero (the leader as the computer at which
 * you are, `regenEndOf`) and the end of its window of writing (`REGEN_WRITE_MS` – the rules without your answer judge it from then).
 */
export function nextDeadline(state: DayState, nowMs?: number, events?: DayContext['events']): number | null {
  // Now in ms (the caller's clock): a deadline within the minute already passed is no deadline (the scheduler would fire at once).
  const now = nowMs ?? atOf(state.grid, state.now)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const t = timerNow(state)
  const out: number[] = []
  for (const b of state.blocks) {
    if (!(b.fixed || b.waits) || !b.inPlan) continue
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const span = plannedSpan(b, byId)
    if (span) out.push(atOf(state.grid, span.start))
  }
  for (const tb of [...(t.fg ? [t.fg] : []), ...t.bg]) {
    const end = atOf(state.grid, tb.plannedEnd)
    out.push(end, end + FIXED_REACTION_MIN * MIN)
  }
  // The instant the countdown in front reaches 0:00 (with its seconds): a chain at the computer is written then (T2499).
  if (t.fg) out.push(endsAtOf(state, t.fg, byId))
  // T6007: so does the end by the plan of a block set to end by itself, behind too (`selfEndOf`).
  for (const tb of t.bg) out.push(endsAtOf(state, tb, byId))
  // D970 (T5299): a block beside a running group begins at its hour.
  for (const d of besideDue(state, t, events)) out.push(d.at)
  // D1041 (T5992): a flexible block set to start by itself, at its hour.
  for (const b of state.blocks) {
    if (b.fixed || !b.autoStart || !b.inPlan) continue
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const start = selfStartIdx(state, b, byId)
    if (start != null) out.push(atOf(state.grid, start))
  }
  // D1044 (T5996): the asks of the blocks behind.
  for (const b of behindQuestions(state, t, events)) {
    const from1 = b.passive ? b.q1.at : b.q1.seen
    if (from1 != null) out.push(from1 + QUESTION_GAP_MIN * MIN)
    if (b.q2) out.push(b.q2.at + QUESTION_GAP_MIN * MIN)
  }
  const regenAt = t.fg ? regenPending(state, t.fg, events, byId) : null
  if (regenAt != null) out.push(regenAt.zero + REGEN_WRITE_MS)
  const q = nextQuestions(state, t, events, now)
  if (q) {
    const from1 = q.passive ? q.q1.at : q.q1.seen
    if (from1 != null) out.push(from1 + QUESTION_GAP_MIN * MIN)
    if (q.q2) out.push(q.q2.at + QUESTION_GAP_MIN * MIN)
  }
  const next = out.filter((x) => x > now).sort((a, b) => a - b)[0]
  return next ?? null
}

/**
 * When the leader checks again (T1968): at once after a pass that wrote something – a rule may follow from it (the next block of
 * a chain begins after an end by the chain, one step a pass), so a day caught up after sleep is whole within seconds – else at
 * the day's next deadline.
 */
export const nextCheckAt = (written: number, now: number, deadline: number | null): number | null => (written > 0 ? now : deadline)

/** Is the block (by its fact) running now. */
export const runningNow = (f: BlockFact | undefined, m: number): boolean => !!f && isRunning(blockAt(f, m + 1))

/** The last input on any computer before now (for the bar's „bezczynność”). */
export const lastInput = (a: Activity): number => lastInputAt(a, a.now)
