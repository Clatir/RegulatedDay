/**
 * The facts of a day folded from its log (spec „Stan timera, realne czasy i energia są wyliczane z logu”): which blocks
 * ran when and where, requests, „Odcinam się”, the approved boundary, exceptions, confirmed ends of work, snapshots,
 * the leader's segments of minutes. Events are folded in their full order (logical clock, computer, number); an event
 * points at a block and the states it works in – an end works on a running or paused block, a pause on a running one, a
 * resume on a paused one. A click that no longer fits does nothing and is listed (spec: „Pauza z PC B nie zadziałała”).
 *
 * `viewAt(facts, m)` is what was known at the start of minute m: only what happened before it (T413) – the engine judges
 * every minute by the values in force when it began.
 */
import { poolCostsFrom } from '../model/blockCosts'
import { ROUTINE_CATEGORY, startingBody, type Costs } from '../model/categories'
import { compareEvents, eventAt, GROUP_HEAD_FROM, isKnown, PARK_LIST_FROM, ROUTINE_COSTS_FROM, WHOLE_COST_FROM, type AnyEvent, type CloseHow, type EventBase, type LogEvent, type LoggedStartPlanned, type MinuteClass, type StartPlanned } from '../model/events'
import { HOURLY_SETTINGS, settingsFrom, settingsLackBody, type DayTypeId, type RulesSettings } from '../model/settings'
import { blockNameFrom, requestIdsFrom, type PlanBlock } from '../model/plan'
import type { RoutineVersion } from '../model/routines'
import { atOf, idxOf, type Grid } from './grid'

/** An open run or interval: still going. */
export const OPEN = Number.POSITIVE_INFINITY

/**
 * The end rule of „Zakończ o…” (D700, D706): the block ended at an hour of the past chosen by you – from its start to now. Its end cuts the
 * block's runs at that minute (a stretch begun after it – a resume, a move to the background – is gone; a run is never longer than the end),
 * unlike an end of now, which only closes the open run.
 */
export const END_AT_RULE = 'endAt'

/**
 * D970 (T5299): a block beside a running group with a start of its own begun at its hour, behind (`besideDue`) – on its own row with „Cofnij”.
 * T5308: its start (`group` – the group's head) makes that head, begun alone before (no `group` then), the group's head from its start on.
 */
export const BESIDE_START_RULE = 'besideStart'

/**
 * When an event happened among the others (G1): its own instant moved onto the logical clock – `at + (l − t)` – then the
 * log's order (`compareEvents`). An event written later with an earlier instant (an automatic start at the planned
 * instant, a resume at the return or at a request's end) keeps its instant; a computer whose clock runs behind but has
 * seen a later event is moved forward by as much as its logical clock ran ahead of its own clock.
 */
export interface EventOrder extends Pick<EventBase, 'l' | 'c' | 'n'> {
  instant: number
  /** The event's own instant (`eventAt`, ms): with `c` it tells the events of one click (written together) apart. */
  at: number
}

export const orderOf = (e: AnyEvent): EventOrder => {
  const at = eventAt(e)
  return { instant: at + e.l - e.t, at, l: e.l, c: e.c, n: e.n }
}

/** Written with the same click as the event of `o` (`startEvents` ends the block in the foreground and starts the next). */
export const sameClick = (e: AnyEvent, o: EventOrder): boolean => e.c === o.c && eventAt(e) === o.at

/** Which of two events came first (`EventOrder`). */
export const compareOrder = (a: EventOrder, b: EventOrder): number => a.instant - b.instant || compareEvents(a, b)

export interface Run {
  from: number
  to: number
  bg: boolean
  /**
   * When the event that began it happened (`EventOrder`, `workSince`): its start, resume, restart or switch of the
   * foreground; both halves of a run a request cuts keep it, a corrected start (`block.fix`) sets it on the whole run.
   */
  begun: EventOrder
  /**
   * Where the block stands once this run is paused (index; D478, T1131): the place of the block whose start swapped with
   * it (`block.pause.place`). None – it waits at its own place, as every paused block.
   */
  place?: number
  /**
   * D655: begun by its plan, not by you – 'plan': „odbył się” (the ritual, D547, D655 – a start `how: 'plan'` without a rule), 'auto': an
   * automatic start „według planu” with a rule (the meal after an absence – real times). Never evidence of costs; a block „Nie licz do energii”
   * keeps its runs 'plan' out of the energy. A start you corrected (`block.fix`) – none on any run; „Zacznij jeszcze raz” – a run of its own, none.
   */
  byPlan?: 'plan' | 'auto'
}

/** Where a paused block stands in the forecast (index; D478), or null: at its own place (also running or ended). */
export function pausedPlaceOf(f: BlockFact): number | null {
  const last = f.runs.at(-1)
  return f.endedAt == null && last != null && last.to !== OPEN ? (last.place ?? null) : null
}

export interface WorkEndFact {
  at: number
  end: number
  /** When the `work.end` event happened (`EventOrder`). */
  order: EventOrder
}

/** Minutes after the boundary confirmed in advance (spec D253): [from, to) known from `at`. */
export interface Confirm {
  at: number
  from: number
  to: number
  /** When the event that confirmed them happened (`EventOrder`): a shortening (D365) ends only those confirmed before it. */
  order: EventOrder
}

export interface BlockFact {
  id: string
  startedAt: number | null
  endedAt: number | null
  runs: Run[]
  /**
   * As its start wrote it (`block.start`); `name`, `task`, `routine`, `requests` only when the start wrote them as such (D431,
   * T1024 – `startNaming`), else no key: the snapshot names the block.
   */
  planned: StartPlanned | null
  confirms: Confirm[]
  /** Confirmed „Przedłuż”, in order. */
  extends: Array<{ at: number; minutes: number }>
  /**
   * Every change of its planned end, in the log's order: „Przedłuż” (minutes > 0) and an end dragged earlier on the axis
   * (`block.shorten`, minutes < 0, D365). Where the planned end is counted, take it from here (`endShiftOf`), not from
   * `extends`; where their order matters (a shortening cuts what was confirmed before it – `confirmWindows`), sort them
   * by `order` (`compareOrder`) – a click of another computer may stand later in the log than it happened.
   */
  endChanges: Array<{ at: number; minutes: number; order: EventOrder; id: string }>
  parkedAt: number | null
  /**
   * D1040 (T5940): a begun block parked – ended by „Zaparkuj” (`block.end` rule `park`) of the rules `PARK_LIST_FROM` or later: the index of that end;
   * it waits on the list „Zaparkowane” with the rest of its length (`engine/parked.ts`). „Zacznij” from the list (`block.restart`) and „Odwołaj”
   * (`block.cancel`) take it off; an end of an older version – none (the end it was, D714).
   */
  parkedBegun: number | null
  /** The rules of the version that wrote its end (`block.end` `v`); none – not ended (D1040: an end by „Zaparkuj” of an older version stays an end). */
  endV?: number
  /** Why it was parked or cancelled (the rule: 'exchange', 'type', 'lateWake', 'workEnd' …). */
  goneRule: string | null
  /**
   * The first event that parked or cancelled it before it began (in the order of events): its minute (index), its rule,
   * its id and when it happened (`EventOrder`, not its minute) – all of one event (`goneRule` is the last one's).
   */
  gone: { at: number; rule: string | null; id: string; order: EventOrder } | null
  cancelledAt: number | null
  done: boolean | null
  /**
   * Ended as done explicitly (D484, T1121): „Skończyłem”, „Dalej”, „Koniec pracy”, its last step, a fixed block at its planned
   * end, a commute „według planu” – the end's own `fin`, or (an end written before 1.22) told by `done` and its rule. Never an
   * end the app made of an absence, the close of the app or idleness. The axis of „Dziś” puts ✓ by it (D477).
   */
  finished: boolean
  endRule: string | null
  /** The id of the event that ended it („Cofnij” of an automatic end points at it). */
  endId: string | null
  /** When that event happened among the others (`EventOrder`): what began after it is told by this, not by minutes. */
  endOrder: EventOrder | null
  /** „Dodaj bez wymiany” (index): its minutes after the boundary are confirmed in advance, up to its planned length. */
  addConfirmedAt: number | null
  /** Begun as a block of a parallel group (D476, D493; `block.start.group`): the group's first block, else null. */
  group: string | null
  /** T5311, T5313: the minute a head begun alone became its group's (a later start in its group) – the views before it see no group. */
  groupSince?: number
  /**
   * Where its start (`block.start`, not undone) stands in the log's order: a change of its cost (`block.cost`, D501) counts only after
   * it – a change of a start taken back („Cofnij”) never reaches a later start of the block.
   */
  startOrder: EventOrder | null
  /** D654: the rules of the version that wrote its start (`block.start` `v`); none – not begun. */
  startV?: number
  /**
   * D655: how its start was given (`block.start` `how`: 'plan' – „odbył się”, by its plan, no rule; an automatic start „według planu” with real
   * times – the meal after an absence – is 'auto'); a start given since („Zacznij jeszcze raz”, a corrected start) – 'given'. None – not begun.
   */
  startHow?: string
  /** D1114: put into the plan after its hours had passed (`block.start` `past`) – `addedPast` of `pastFix.ts` says whether it still stands so. */
  addedPast?: true
}

/** An action the app did itself (spec „Działania automatyczne”): on the list „zrobione automatycznie” with „Cofnij”. */
export interface AutoAction {
  id: string
  k: string
  /** The rule that did it ('fixedStart', 'plan', 'twoQuestions', 'idle', 'lastInput', 'workEnd' …). */
  rule: string
  block: string | null
  /** The request it ended (a request's automatic end). */
  request: string | null
  /** Index. */
  at: number
  /** The computer that wrote it. */
  c: string
}

export interface RequestFact {
  id: string
  from: number
  to: number
  mode: string
  /** The hard end in force at its start, as written (an instant), or null. */
  hardEndAt: number | null
  person: string | null
  estimateMin: number | null
  /** The block it interrupted at its start (paused, or a fixed one sent to the background) – resumed at its end. */
  interrupts: string | null
  /** Written in after the fact: the flexible blocks whose runs lose its minutes. */
  splits: string[]
  /** The id of the event that ended it („Cofnij” of an automatic end points at it). */
  endId: string | null
  /** The clocks its start and its end were written at (ms) – a request written in later is checked then. */
  startT: number
  endT: number | null
  /** When its start happened among the others (`EventOrder`): what began after a removed block is told by this. */
  begun: EventOrder
}

export interface Segment {
  from: number
  to: number
  cls: MinuteClass
  upfront: boolean
  know: Record<string, number>
  v: number
  c: string
  l: number
}

/** The blocks that have begun – a changed wake leaves them where they ran (D334). */
export const begunIds = (facts: Pick<DayFacts, 'blocks'>): Set<string> => new Set([...facts.blocks].filter(([, f]) => f.startedAt != null).map(([id]) => id))

/**
 * The blocks a move to another day leaves on their day when they are anchored to the moved one (D424, T961): begun, parked
 * or cancelled – none of them goes on to come alive on the other day.
 */
export const stayingIds = (facts: Pick<DayFacts, 'blocks'>): Set<string> =>
  new Set([...facts.blocks].filter(([, f]) => f.startedAt != null || f.parkedAt != null || f.cancelledAt != null).map(([id]) => id))

export interface DayFacts {
  grid: Grid
  blocks: Map<string, BlockFact>
  requests: RequestFact[]
  disconnect: Array<{ from: number; to: number; begun: EventOrder }>
  /**
   * `plan`: the blocks of the plan when it was approved (null: an approval that does not say); `undoneAt` – the minute of
   * the first „Cofnij” written after it (by the order of the log, so an approval, its „Cofnij” and a new approval in one
   * minute keep the new one). In the order of the log; `id` – its event's (D587: „Gorszy dzień” knows the approval it wrote, T2533).
   */
  approvals: Array<{ id: string; at: number; boundary: number; auto: boolean; plan: string[] | null; undoneAt: number | null }>
  undos: number[]
  exceptions: Array<{ at: number; minutes: number }>
  /** „Koniec pracy” and what writes it: the click (index, and its place in the log) and the end it confirms (index). */
  workEnds: WorkEndFact[]
  /** Snapshots after the day's creation: „od dziś” and changes of type (with the maximum and minimum a change fixed, index / min). */
  /** `hourly` – written by a version before the cost of the whole block (`v` < `WHOLE_COST_FROM`): its costs are an hour (`wholeSettingsAt`). */
  snapshots: Array<{ at: number; dayType: DayTypeId; settings: RulesSettings; reason: string; max: number | null; minRegen: number | null; hourly?: true }>
  segments: Segment[]
  /** `quiet`: nothing was missing of the minimum at the pass, as the leader wrote it (null: older log – counted again). */
  hardEndPass: { at: number; quiet: boolean | null } | null
  /** T6074: the leader's passes that saw a block running past `due` with its end by the plan off (`selfend.seen`; ms). */
  selfEndSeen: Array<{ block: string; kind: 'autoEnd' | 'off'; due: number; at: number }>
  /** The last event number seen of each computer (the state of knowledge of a segment). */
  know: Record<string, number>
  /** Clicks that did not fit (stale views) and conflicts, for the bar. */
  problems: Array<{ event: string; why: string }>
  /** What the app did itself and nobody undid, in order. */
  autos: AutoAction[]
  /** Events undone by „Cofnij” (their ids): the facts are folded without them. */
  undone: Set<string>
  /** Questions seen (question id → the first instant it was seen, ms, and on which computer and how). */
  seen: Map<string, { at: number; c: string; how: string }>
  /**
   * Answers to questions that are not actions of the timer („Przerwa” of „Koniec pracy?”, absence …): id → answer; `order`
   * – when it was written (`EventOrder`: before or after an event of another computer, whatever their clocks say).
   */
  answers: Map<string, { at: number; answer: string; value: number | null; order: EventOrder; id: string }>
  /** The day closed (the ritual, the morning's choice): the last close written, `at` an index. */
  closed: { at: number; how: CloseHow } | null
  /** Stretches marked in the ritual as no rest, and when (indices): they count from the marking on (T413). */
  notRest: Array<{ from: number; to: number; at: number }>
  /** The day's freeze: of two, the one by newer rules, then the one counting more events (spec „Ocena dnia”). */
  frozen: FrozenFact | null
  /** Routines ticked off by their block (D328): the last record of each; `at` ms, `id` – the event (its „Cofnij”). */
  routines: Map<string, { id: string; at: number; routine: string; version: RoutineVersion; steps: string[] }>
  /**
   * Time freed in the plan by the window (`plan.freed`, D375): its id, the block, how, the place (index), minutes, the
   * block's planned end after a shortening (index; null – a removal, or written without it), when written.
   */
  freed: Array<{ id: string; block: string; how: 'remove' | 'shorten'; place: number; minutes: number; end: number | null; order: EventOrder }>
}

export interface FrozenFact {
  id: string
  /** The computer that froze it, its rules version and logical clock. */
  c: string
  v: number
  l: number
  /** Index. */
  at: number
  how: 'ready' | 'timeout'
  /** The last event of every computer the grade counts (later ones are „poza oceną”). */
  know: Record<string, number>
  missing: string[]
  grade: Record<string, unknown>
}

/** How many events a freeze counted. */
export const countedOf = (x: { know: Readonly<Record<string, number>> }): number => Object.values(x.know).reduce((s, n) => s + Math.max(0, n + 1), 0)

/**
 * Of two freezes of a day `a` wins (spec „Ocena dnia”): by newer rules, at the same rules the one counting more events;
 * a tie goes to the lower computer id – the log and the files of grades choose the same one on every computer.
 */
export function betterFreeze(a: { v: number; c: string; know: Readonly<Record<string, number>> }, b: { v: number; c: string; know: Readonly<Record<string, number>> }): boolean {
  if (a.v !== b.v) return a.v > b.v
  const d = countedOf(a) - countedOf(b)
  return d !== 0 ? d > 0 : a.c < b.c
}

/**
 * The rules of an end that say the block was done though the end carries no `done` – how an end written before `fin` (1.22,
 * T1121) is told: its last step, „Skończyłem” of a fixed block or a session, a fixed block at its planned end, a commute
 * „według planu” (D483). An end without a rule and without `done` was a click of yours on a fixed block („Dalej”, „Koniec
 * pracy”, another block begun) – done too. Every end of an absence, the close of the app or idleness has its rule – never done.
 */
const LEGACY_FINISHED_RULES: ReadonlySet<string> = new Set(['steps', 'endNow', 'finished', 'plan', 'fixedNoReaction', 'awayPlan'])

/** Whether an end says its block was done explicitly (D484): its `fin`, else (an older end) `done` true or its rule. */
function finishedEnd(e: { done?: boolean | null; rule?: string | null; fin?: unknown }): boolean {
  if (typeof e.fin === 'boolean') return e.fin
  if (e.done === true) return true
  if (e.done === false) return false
  return e.rule == null || LEGACY_FINISHED_RULES.has(e.rule)
}

const newBlock = (id: string): BlockFact => ({
  id,
  startedAt: null,
  endedAt: null,
  runs: [],
  planned: null,
  confirms: [],
  extends: [],
  endChanges: [],
  parkedAt: null,
  parkedBegun: null,
  goneRule: null,
  gone: null,
  cancelledAt: null,
  done: null,
  finished: false,
  endRule: null,
  endId: null,
  endOrder: null,
  addConfirmedAt: null,
  group: null,
  startOrder: null
})

/** Events that never change the timer's facts (they do not make segments stale either); energy never does either. */
const PASSIVE = new Set(['minutes', 'hardend.pass', 'selfend.seen', 'presence.first', 'gap.open', 'gap.close', 'observe.from', 'observe.alive', 'observe.to', 'module.set', 'question.seen', 'fewer.start', 'fewer.end', 'water.drink', 'notice.shown', 'block.exchange', 'cost.felt', 'block.felt', 'day.felt', 'routine.done', 'plan.freed', 'block.cost', 'routine.cost', 'tree.change', 'block.told'])

export const isPassive = (e: AnyEvent): boolean => PASSIVE.has(e.k) || e.dom === 'energy'

/** Fold the day's events (any order given; folded in their full order). */
/**
 * What names a block as its start wrote it (D431, T1024: own name, task, routine, requests), each read as a block of a file
 * reads it: null – none then; a value that is not one (not a text, empty after trimming, not a list) – as no field (no key:
 * the snapshot names the block, as for a start written by an older version).
 */
function startNaming(v: { name?: unknown; task?: unknown; routine?: unknown; requests?: unknown }): Pick<StartPlanned, 'name' | 'task' | 'routine' | 'requests'> {
  const out: Pick<StartPlanned, 'name' | 'task' | 'routine' | 'requests'> = {}
  const id = (x: unknown): string | null | undefined => (x === null ? null : typeof x === 'string' && x ? x : undefined)
  const name = v.name === null ? null : (blockNameFrom(v.name) ?? undefined)
  if (name !== undefined) out.name = name
  const task = id(v.task)
  if (task !== undefined) out.task = task
  const routine = id(v.routine)
  if (routine !== undefined) out.routine = routine
  if (Array.isArray(v.requests)) out.requests = requestIdsFrom(v.requests)
  return out
}

/**
 * What a start of the rules `v` wrote of its plan, as every reader of a day reads it – also what one written now would (`addedAsPlanned`). `tag` of
 * an older version (D467) is never read – it may ride along in the spread, unused.
 */
export function startPlannedOf(raw: LoggedStartPlanned, v: number): StartPlanned {
  const { name, task, routine, requests, routineCosts, costs, ...planned } = raw
  // A start before the body (D520, ≤ 1.26) wrote three pools (T1520): its own cost – the body of its subcategory and variant's
  // starting cost, its routine's – of the starting routines' (as a routine's file, `routineFrom`).
  return {
    ...planned,
    variantId: planned.variantId ?? null,
    fixed: planned.fixed === true,
    ...(costs !== undefined ? { costs: costs === null ? null : poolCostsFrom(costs, startingBody(planned.categoryId, planned.variantId ?? null)) } : {}),
    // D512: the routine's cost at the start – a value that is no cost is none; no field: a start of a version before routine costs
    // had none (null), one of a later version did not know it then (T1372 – no field: the routine's cost as known now).
    ...(routineCosts !== undefined ? { routineCosts: poolCostsFrom(routineCosts, startingBody(ROUTINE_CATEGORY)) } : !(v >= ROUTINE_COSTS_FROM) ? { routineCosts: null } : {}),
    ...startNaming({ name, task, routine, requests })
  }
}

/**
 * The events „Cofnij” took back (spec: the undo writes an event „korekta”) – their ids, the facts folded without them. The latest undo
 * first: an undo undone by a later one (its „Cofnij”) points at nothing. One rule for the facts and for the passive answers read
 * outside them (the felt cost, T5141).
 */
export function undoneIds(events: readonly AnyEvent[]): Set<string> {
  const out = new Set<string>()
  const undos = events.filter((e): e is Extract<LogEvent, { k: 'undo' }> => isKnown(e) && e.k === 'undo').sort((a, b) => compareEvents(b, a))
  for (const u of undos) if (!out.has(u.id)) out.add(u.target)
  return out
}

/**
 * The day's facts from its log. `bodiesAt` – the settings in force at an instant of the day (your dated settings), asked only for a change
 * of the day's settings an older version wrote without the body (`day.snapshot`, ≤ 1.26, T1532): its costs take the body from them. `behind` – where the
 * day's plan has a block (`behindIn`): one put in after the fact stood there (T6667).
 */
export function foldFacts(grid: Grid, events: readonly AnyEvent[], bodiesAt?: (at: number) => RulesSettings, behind?: ReadonlyMap<string, boolean>): DayFacts {
  const f: DayFacts = {
    grid,
    blocks: new Map(),
    requests: [],
    disconnect: [],
    approvals: [],
    undos: [],
    exceptions: [],
    workEnds: [],
    snapshots: [],
    segments: [],
    hardEndPass: null,
    selfEndSeen: [],
    know: {},
    problems: [],
    autos: [],
    undone: new Set(),
    seen: new Map(),
    answers: new Map(),
    closed: null,
    notRest: [],
    frozen: null,
    routines: new Map(),
    freed: []
  }
  const fixes: Array<{ block: string; start: number | null; end: number | null; id: string; order: EventOrder }> = []
  const marks = new Map<string, boolean>()
  const idx = (at: number) => idxOf(grid, at)
  // „Cofnij” (spec: the undo writes an event „korekta”): the events it points at are folded as if never written.
  for (const id of undoneIds(events)) f.undone.add(id)
  const block = (id: string) => {
    let b = f.blocks.get(id)
    if (!b) f.blocks.set(id, (b = newBlock(id)))
    return b
  }
  const openRun = (b: BlockFact) => b.runs.find((r) => r.to === OPEN) ?? null
  const stale = (e: LogEvent, why: string) => f.problems.push({ event: e.id, why })
  const requests = new Map<string, RequestFact>()

  for (const e of [...events].sort(compareEvents)) {
    f.know[e.c] = Math.max(f.know[e.c] ?? -1, e.n)
    if (!isKnown(e) || f.undone.has(e.id)) continue
    const auto: unknown = e.autoRule
    const problemsBefore = f.problems.length
    switch (e.k) {
      case 'block.start': {
        const b = block(e.block)
        if (b.startedAt != null) {
          stale(e, 'blok już się zaczął')
          break
        }
        const at = idx(e.at)
        b.startedAt = at
        b.group = typeof e.group === 'string' && e.group.length > 0 ? e.group : null
        // T5308, T5311 (review r3, r4): a start in the group of a head begun alone (no group then – the group was put beside it later): a block beside it
        // at its hour (`besideStart`), a click on a block of the group, the rest of the group begun with the head's resume (`groupStarts`). The head
        // not ended is the group's from then on, as one begun with it (one source for every rule of a group: its pause, a start outside it, „Dalej”,
        // the front, the bar, the forecast, the energy); the views before that minute see it without a group (`groupSince`, T5313). A start of an
        // older version (`GROUP_HEAD_FROM`) – as then. The log stays as written.
        if (e.v >= GROUP_HEAD_FROM && b.group != null && b.group !== b.id) {
          const head = f.blocks.get(b.group)
          if (head && head.startedAt != null && head.endedAt == null && head.group == null) {
            head.group = b.group
            head.groupSince = at
          }
        }
        b.startOrder = orderOf(e)
        b.startV = e.v
        b.startHow = e.how === 'plan' && e.autoRule != null ? 'auto' : typeof e.how === 'string' ? e.how : undefined
        if (e.past === true) b.addedPast = true
        b.planned = startPlannedOf(e.planned, e.v)
        const byPlan = e.how === 'plan' ? (e.autoRule != null ? 'auto' : 'plan') : null
        b.runs.push({ from: at, to: OPEN, bg: e.bg === true, begun: orderOf(e), ...(byPlan ? { byPlan } : {}) })
        if (e.confirmUntil != null) b.confirms.push({ at, from: at, to: idx(e.confirmUntil), order: orderOf(e) })
        break
      }
      case 'block.told': {
        const b = f.blocks.get(e.block)
        if (b?.addedPast) [b.planned, b.runs[0]!.bg] = [startPlannedOf(e.planned, e.v), e.bg === true]
        break
      }
      case 'block.pause': {
        const b = block(e.block)
        const run = openRun(b)
        if (!run || b.endedAt != null) {
          stale(e, 'blok nie biegnie')
          break
        }
        run.to = Math.max(run.from, idx(e.at))
        // D478: the place of the block it swapped with (an older version writes none).
        const place: unknown = (e as { place?: unknown }).place
        if (typeof place === 'number' && Number.isFinite(place)) run.place = Math.max(run.to, idx(place))
        break
      }
      case 'block.resume': {
        const b = block(e.block)
        if (b.startedAt == null || b.endedAt != null || openRun(b)) {
          stale(e, 'blok nie jest zapauzowany')
          break
        }
        const at = Math.max(idx(e.at), b.runs.at(-1)?.to ?? 0)
        b.runs.push({ from: at, to: OPEN, bg: b.runs.at(-1)?.bg ?? false, begun: orderOf(e) })
        if (e.confirmUntil != null) b.confirms.push({ at, from: at, to: idx(e.confirmUntil), order: orderOf(e) })
        break
      }
      case 'block.end': {
        const b = block(e.block)
        if (b.startedAt == null || b.endedAt != null) {
          stale(e, b.endedAt != null ? 'blok już się skończył' : 'blok się nie zaczął')
          break
        }
        const at = Math.max(idx(e.at), b.startedAt)
        // D700: an end chosen in the past cuts every run at it (the first run stays, at least as long as nothing).
        if (e.rule === END_AT_RULE) b.runs = b.runs.filter((r, i) => i === 0 || r.from < at).map((r) => (r.to > at ? { ...r, to: Math.max(r.from, at) } : r))
        const run = openRun(b)
        if (run) run.to = Math.max(run.from, at)
        b.endedAt = run ? run.to : (b.runs.at(-1)?.to ?? at)
        b.done = e.done ?? null
        b.endRule = e.rule ?? null
        b.finished = finishedEnd(e)
        b.endId = e.id
        b.endOrder = orderOf(e)
        // D1040 (T5940): „Zaparkuj” of a begun block by these rules – on the list „Zaparkowane”; an older version's – an end for good (D714). D1048 (T5950): the
        // end of a paused work block by „Koniec pracy” or the close of the day (`rule: 'workEnd'`, not done) – parked the same way.
        b.parkedBegun = (e.rule === 'park' || (e.rule === 'workEnd' && e.done === false)) && e.v >= PARK_LIST_FROM ? b.endedAt : null
        b.endV = e.v
        break
      }
      case 'block.restart': {
        // „Zacznij jeszcze raz” (D207): the ended block runs again from now – a new stretch of the same block.
        const b = block(e.block)
        if (b.startedAt == null || b.endedAt == null) {
          stale(e, 'blok nie jest zakończony')
          break
        }
        const at = Math.max(idx(e.at), b.endedAt)
        b.runs.push({ from: at, to: OPEN, bg: b.runs.at(-1)?.bg ?? false, begun: orderOf(e) })
        // T5941: minutes after the boundary confirmed with it (a parked block taken from the list, as a resume).
        const until: unknown = (e as { confirmUntil?: unknown }).confirmUntil
        if (typeof until === 'number' && Number.isFinite(until)) b.confirms.push({ at, from: at, to: idx(until), order: orderOf(e) })
        // D655: begun again by you – no longer „by its plan” only.
        b.startHow = 'given'
        b.parkedBegun = null
        delete b.endV
        b.endedAt = null
        b.done = null
        b.finished = false
        b.endRule = null
        b.endId = null
        b.endOrder = null
        break
      }
      case 'block.fg': {
        const b = block(e.block)
        const run = openRun(b)
        if (!run || run.bg === (e.bg === true)) break
        const at = Math.max(run.from, idx(e.at))
        run.to = at
        b.runs.push({ from: at, to: OPEN, bg: e.bg === true, begun: orderOf(e) })
        break
      }
      case 'block.extend': {
        const b = block(e.block)
        b.extends.push({ at: idx(e.at), minutes: e.minutes })
        b.endChanges.push({ at: idx(e.at), minutes: e.minutes, order: orderOf(e), id: e.id })
        break
      }
      case 'block.shorten':
        block(e.block).endChanges.push({ at: idx(e.at), minutes: -e.minutes, order: orderOf(e), id: e.id })
        break
      case 'block.confirm': {
        const b = block(e.block)
        b.confirms.push({ at: idx(e.at), from: idx(e.at), to: OPEN, order: orderOf(e) })
        break
      }
      case 'block.park': {
        const b = block(e.block)
        if (b.parkedAt == null && b.startedAt == null) {
          b.parkedAt = idx(e.at)
          b.goneRule = e.rule ?? null
          b.gone ??= { at: idx(e.at), rule: e.rule ?? null, id: e.id, order: orderOf(e) }
        }
        break
      }
      case 'block.cancel': {
        const b = block(e.block)
        if (b.cancelledAt == null && b.startedAt == null) {
          b.cancelledAt = idx(e.at)
          b.goneRule = e.rule ?? null
          b.gone ??= { at: idx(e.at), rule: e.rule ?? null, id: e.id, order: orderOf(e) }
        }
        // D1040 (T5942): „Odwołaj” / „Nie będzie” of a begun block parked – off the list, its rest not done (the run stays as it was).
        else if (b.parkedBegun != null && b.endedAt != null) b.parkedBegun = null
        break
      }
      case 'block.addConfirm': {
        const b = block(e.block)
        if (b.addConfirmedAt == null) b.addConfirmedAt = idx(e.at)
        break
      }
      case 'boundary.approve':
        f.approvals.push({ id: e.id, at: idx(e.at), boundary: idx(e.boundary), auto: e.auto === true, plan: Array.isArray(e.plan) ? e.plan : null, undoneAt: null })
        break
      case 'boundary.undo':
        f.undos.push(idx(e.at))
        for (const a of f.approvals) a.undoneAt ??= idx(e.at)
        break
      case 'boundary.exception':
        f.exceptions.push({ at: idx(e.at), minutes: e.minutes })
        break
      case 'work.end':
        f.workEnds.push({ at: idx(e.at), end: idx(e.end), order: orderOf(e) })
        break
      case 'request.start': {
        if (requests.has(e.request)) {
          stale(e, 'prośba już się zaczęła')
          break
        }
        const r: RequestFact = { id: e.request, from: idx(e.at), to: OPEN, mode: e.mode, hardEndAt: e.hardEndAt ?? null, person: e.person ?? null, estimateMin: e.estimateMin ?? null, interrupts: e.interrupts ?? null, splits: Array.isArray(e.splits) ? e.splits.filter((x): x is string => typeof x === 'string') : [], endId: null, startT: e.t, endT: null, begun: orderOf(e) }
        requests.set(e.request, r)
        f.requests.push(r)
        break
      }
      case 'request.end': {
        const r = requests.get(e.request)
        if (!r || r.to !== OPEN) {
          stale(e, 'prośba nie trwa')
          break
        }
        r.to = Math.max(r.from, idx(e.at))
        r.endId = e.id
        r.endT = e.t
        break
      }
      case 'disconnect.start':
        if (!f.disconnect.some((d) => d.to === OPEN)) f.disconnect.push({ from: idx(e.at), to: OPEN, begun: orderOf(e) })
        break
      case 'disconnect.end': {
        const d = f.disconnect.find((x) => x.to === OPEN)
        if (d) d.to = Math.max(d.from, idx(e.at))
        break
      }
      case 'day.snapshot':
        f.snapshots.push({
          at: idx(e.at),
          dayType: e.dayType,
          settings: settingsFrom(e.settings, HOURLY_SETTINGS, { bodies: bodiesAt && settingsLackBody(e.settings) ? bodiesAt(e.at) : undefined, whole: true }),
          reason: e.reason,
          max: e.max != null ? idx(e.max) : null,
          minRegen: e.minRegen ?? null,
          ...(e.v > 0 && e.v < WHOLE_COST_FROM ? { hourly: true as const } : {})
        })
        break
      case 'minutes':
        if (e.to > e.from) f.segments.push({ from: idx(e.from), to: idx(e.to), cls: e.cls, upfront: e.upfront === true, know: e.know, v: e.v, c: e.c, l: e.l })
        break
      case 'hardend.pass':
        if (!f.hardEndPass) f.hardEndPass = { at: idx(e.at), quiet: typeof e.quiet === 'boolean' ? e.quiet : null }
        break
      case 'selfend.seen':
        f.selfEndSeen.push({ block: e.block, kind: e.kind, due: e.due, at: e.at })
        break
      case 'question.seen':
        if (!f.seen.has(e.question)) f.seen.set(e.question, { at: e.at, c: e.c, how: e.how })
        break
      case 'question.answer':
        if (!f.answers.has(e.question)) f.answers.set(e.question, { at: e.at, answer: e.answer, value: e.value ?? null, order: orderOf(e), id: e.id })
        break
      case 'plan.freed':
        f.freed.push({ id: e.id, block: e.block, how: e.how, place: idx(e.place), minutes: e.minutes, end: e.end != null ? idx(e.end) : null, order: orderOf(e) })
        break
      case 'ritual.close':
        f.closed = { at: idx(e.at), how: e.how }
        break
      case 'block.fix':
        fixes.push({ block: e.block, start: e.start ?? null, end: e.end ?? null, id: e.id, order: orderOf(e) })
        break
      case 'block.mark':
        marks.set(e.block, e.done)
        break
      case 'request.person': {
        const r = requests.get(e.request)
        if (r) r.person = e.person
        else stale(e, 'nie ma takiej prośby')
        break
      }
      case 'rest.not':
        if (e.to > e.from) f.notRest.push({ from: idx(e.from), to: idx(e.to), at: idx(e.at) })
        break
      case 'routine.done':
        f.routines.set(e.block, { id: e.id, at: e.at, routine: e.routine, version: e.version, steps: [...e.steps] })
        break
      case 'day.freeze': {
        const know: Record<string, number> = {}
        for (const [c, n] of Object.entries(e.know)) if (typeof n === 'number' && Number.isInteger(n)) know[c] = n
        const x: FrozenFact = { id: e.id, c: e.c, v: e.v, l: e.l, at: idx(e.at), how: e.how, know, missing: e.missing.filter((m): m is string => typeof m === 'string'), grade: e.grade }
        const was = f.frozen
        if (!was || betterFreeze(x, was)) f.frozen = x
        break
      }
      default:
        break
    }
    // An automatic action that changed something is listed (one that no longer fitted is only a problem); the leader's
    // own corrections of its automatic ends (a later log showed input) are not actions to undo.
    if (typeof auto === 'string' && auto && e.k !== 'undo' && f.problems.length === problemsBefore) {
      const blockId = (e as { block?: unknown }).block
      const requestId = (e as { request?: unknown }).request
      f.autos.push({ id: e.id, k: e.k, rule: auto, block: typeof blockId === 'string' ? blockId : null, request: typeof requestId === 'string' ? requestId : null, at: idx(eventAt(e)), c: e.c })
    }
  }
  // Before a request cuts its run by where it stood (T6667).
  if (behind) for (const b of f.blocks.values()) if (b.addedPast && b.runs[0]) b.runs[0].bg = behind.get(b.id) ?? b.runs[0].bg
  // A request written in after the fact splits the flexible blocks it names (spec „nachodzi na blok elastyczny, dzieli
  // go na dwie części”): whenever it was written, their runs in the foreground lose its minutes. The place a pause gave
  // (D478) stays with the half that pause ended (the second; the first when the request reaches over the pause).
  for (const r of f.requests) {
    if (r.to === OPEN) continue
    for (const id of r.splits) {
      const b = f.blocks.get(id)
      if (b)
        b.runs = b.runs.flatMap((x) => {
          if (x.bg || x.to <= r.from || x.from >= r.to) return [x]
          const parts = [{ from: x.from, to: r.from, bg: x.bg, begun: x.begun, ...(x.byPlan ? { byPlan: x.byPlan } : {}) } as Run, { ...x, from: r.to }].filter((y) => y.to > y.from)
          // The request reaches over the pause that gave the place: the half before it ends the run – it keeps the place.
          if (x.place != null && parts.length === 1 && parts[0]!.place == null) parts[0]!.place = x.place
          return parts
        })
    }
  }
  // Corrections of real times (spec „korekta”), after everything else and in their order: a start never at or after the
  // end of the block's first run, an end never at or before the start of its last run – one that does not fit is a
  // problem and changes nothing.
  for (const x of fixes) {
    const b = f.blocks.get(x.block)
    if (!b || b.startedAt == null || !b.runs.length) continue
    if (x.start != null) {
      const first = b.runs[0]!
      const s = idx(x.start)
      if (s < first.to) {
        first.from = s
        // The corrected instant, moved by the correction's own clock (`at + l − t`) – on the whole run, both halves of
        // one a request written in after the fact cut too.
        const was = first.begun
        const begun = { ...x.order, instant: x.order.instant - x.order.at + x.start, at: x.start }
        for (const r of b.runs) if (r.begun === was) r.begun = begun
        b.startedAt = s
        // D655: a start you corrected is a start you gave – the whole block.
        b.startHow = 'given'
        for (const r of b.runs) delete r.byPlan
      } else f.problems.push({ event: x.id, why: 'start po końcu bloku' })
    }
    if (x.end != null && b.endedAt != null) {
      const last = b.runs.at(-1)!
      const e = idx(x.end)
      if (e > last.from) {
        last.to = e
        b.endedAt = e
      } else f.problems.push({ event: x.id, why: 'koniec przed startem bloku' })
    }
  }
  for (const [id, done] of marks) {
    const b = f.blocks.get(id)
    if (b?.endedAt != null) b.done = done
  }
  f.snapshots.sort((a, b) => a.at - b.at)
  return f
}

/**
 * How far a block's planned end moved (minutes): its „Przedłuż” less its shortenings (D365) – those clicked before
 * `before` (index) when given. A plain sum, nothing cut to zero on the way: the order of the changes does not matter.
 */
export function endShiftOf(f: Pick<BlockFact, 'endChanges'>, before = Number.POSITIVE_INFINITY): number {
  let s = 0
  for (const x of f.endChanges) if (x.at < before) s += x.minutes
  return s
}

/** A block as known at the start of minute m: runs cut at m, what began at m or later not yet there. */
export function blockAt(b: BlockFact, m: number): BlockFact {
  const addConfirmedAt = b.addConfirmedAt != null && b.addConfirmedAt < m ? b.addConfirmedAt : null
  if (b.startedAt == null || b.startedAt >= m) {
    const parkedAt = b.parkedAt != null && b.parkedAt < m ? b.parkedAt : null
    const cancelledAt = b.cancelledAt != null && b.cancelledAt < m ? b.cancelledAt : null
    const gone = parkedAt != null || cancelledAt != null
    return { ...newBlock(b.id), parkedAt, cancelledAt, goneRule: gone ? b.goneRule : null, gone: b.gone && b.gone.at < m ? b.gone : null, addConfirmedAt }
  }
  // A run paused at m or later is open then – and the place its pause gave (D478) not there yet.
  const runs = b.runs.filter((r) => r.from < m).map((r) => (r.to >= m ? { from: r.from, to: OPEN, bg: r.bg, begun: r.begun, ...(r.byPlan ? { byPlan: r.byPlan } : {}) } : r))
  const ended = b.endedAt != null && b.endedAt < m
  return {
    ...b,
    runs,
    endedAt: ended ? b.endedAt : null,
    parkedBegun: ended ? b.parkedBegun : null,
    done: ended ? b.done : null,
    finished: ended && b.finished,
    endRule: ended ? b.endRule : null,
    endId: ended ? b.endId : null,
    endOrder: ended ? b.endOrder : null,
    endV: ended ? b.endV : undefined,
    // T5313 (review r4): a head begun alone is its group's only from the start that made it so (`groupSince`).
    group: b.groupSince != null && b.groupSince >= m ? null : b.group,
    confirms: b.confirms.filter((c) => c.at < m),
    extends: b.extends.filter((x) => x.at < m),
    endChanges: b.endChanges.filter((x) => x.at < m),
    addConfirmedAt
  }
}

/** The facts known at the start of minute m (T413). */
export function viewAt(f: DayFacts, m: number): DayFacts {
  const blocks = new Map<string, BlockFact>()
  for (const [id, b] of f.blocks) blocks.set(id, blockAt(b, m))
  return {
    ...f,
    blocks,
    requests: f.requests.filter((r) => r.from < m).map((r) => (r.to >= m ? { ...r, to: OPEN, endId: null, endT: null } : r)),
    disconnect: f.disconnect.filter((d) => d.from < m).map((d) => (d.to >= m ? { ...d, to: OPEN } : d)),
    approvals: f.approvals.filter((a) => a.at < m).map((a) => (a.undoneAt != null && a.undoneAt >= m ? { ...a, undoneAt: null } : a)),
    undos: f.undos.filter((u) => u < m),
    exceptions: f.exceptions.filter((x) => x.at < m),
    workEnds: f.workEnds.filter((w) => w.at < m),
    snapshots: f.snapshots.filter((s) => s.at < m),
    hardEndPass: f.hardEndPass && f.hardEndPass.at < m ? f.hardEndPass : null,
    selfEndSeen: f.selfEndSeen.filter((x) => idxOf(f.grid, x.at) < m)
  }
}

/** Is the block running (not paused, not ended) at the start of m, in a view at m. */
export function isRunning(b: BlockFact): boolean {
  return b.endedAt == null && b.runs.some((r) => r.to === OPEN)
}

/** The end of the block's last run (index) – where its work stopped, also while it is paused; null: none or running. */
export function lastRunEnd(b: BlockFact): number | null {
  if (!b.runs.length || b.runs.some((r) => r.to === OPEN)) return null
  return Math.max(...b.runs.map((r) => r.to))
}

/**
 * Work begun since a „Koniec pracy” `w` (its click: the index `w.at`, when it happened `w.order`; the end it confirmed
 * `w.end`): a run of a work block (`isWork`) begun by `until` (a minute index, inclusive – a stretch of work takes in an
 * empty run in its end minute, T507) whose event happened after the click (`compareOrder` – the instants on the logical
 * clock, so neither an event written later with an earlier instant nor a few seconds between two computers' clocks turn
 * it round), not by the minute both round to (T412): a block begun and ended by the click in one minute, or begun in the
 * background a few seconds before it, is no work since it; one begun after it in that minute is. A run that only
 * continues the block's run going on through the click (moved between the foreground and the background) began with that
 * run. The engine asks about the click's stretch (`until` – its end), the bar and „Odwołaj” about the whole day.
 */
export function workSince(f: DayFacts, w: WorkEndFact, isWork: (id: string) => boolean, until = OPEN): boolean {
  for (const [id, b] of f.blocks) {
    if (!isWork(id)) continue
    for (let i = 0; i < b.runs.length; i++) {
      const r = b.runs[i]!
      if (r.from > until) continue
      const first = b.runs[begunIndex(b.runs, i)]!
      if (compareOrder(first.begun, w.order) > 0) return true
    }
  }
  return false
}

/** What begins something now: a block whose end is taken back after it would run beside it (D682). */
export const BEGINS: ReadonlySet<string> = new Set(['block.start', 'block.resume', 'block.restart', 'request.start', 'disconnect.start'])

/**
 * Whether anything stands in the way of `ends` taken back (an end of a block – it would run on from it): what has begun since – `begins`, in the log's order
 * or (`byInstant`, G1) by when it happened. What was only told since (T6693) – a block „odbył się” or put in after the fact, an end corrected or given anew, a
 * request written in – began nothing now: it stands there only when it brings something in front past the minute the block would run on from – not behind,
 * nor a block that ran past it already when `ends` were written. `own` – what goes with `ends`.
 */
export function begunSince(facts: DayFacts, events: readonly AnyEvent[], ends: readonly AnyEvent[], own: (e: AnyEvent) => boolean, begins = BEGINS, byInstant = false): boolean {
  const last = ends.reduce((a, b) => (compareEvents(a, b) >= 0 ? a : b))
  const blocks = new Set(ends.map((e) => (e as { block?: unknown }).block))
  const idle = new Set([...facts.undone, ...facts.problems.map((p) => p.event)])
  const endOf = (f: BlockFact | undefined): number => (f?.startedAt == null ? 0 : (f.endedAt ?? OPEN))
  // From its end, or from an earlier hour that end was corrected to since.
  const fixes = events.filter((e): e is Extract<LogEvent, { k: 'block.fix' }> => isKnown(e) && e.k === 'block.fix' && blocks.has(e.block) && !idle.has(e.id))
  const from = Math.min(...ends.map((e) => idxOf(facts.grid, eventAt(e))), ...fixes.map((e) => (e.end != null ? endOf(facts.blocks.get(e.block)) : OPEN)))
  for (const e of fixes) idle.add(e.id)
  // The day as `ends` left it: what is told of a block that ran past that minute already then puts nothing new there.
  const then = foldFacts(facts.grid, events.filter((e) => compareEvents(e, last) <= 0))
  const reaches = (id: string): boolean => !blocks.has(id) && !(endOf(then.blocks.get(id)) > from) && (facts.blocks.get(id)?.runs ?? []).some((r) => !r.bg && r.to > from)
  /** Whether what was only told reaches there; null – it happened then. A corrected start tells nothing of it: its `block.start` does. */
  const told = (e: LogEvent): boolean | null => {
    if (e.k === 'block.start') return e.how === 'plan' && e.autoRule == null ? reaches(e.block) : null
    if (e.k === 'block.fix') return e.end != null && reaches(e.block)
    if (e.k === 'request.start' || e.k === 'request.end') return facts.requests.filter((r) => r.id === e.request && r.mode === 'after').map((r) => r.to > from)[0] ?? null
    if (e.k !== 'undo') return null
    // An end taken back to be given anew.
    const end = events.find((x) => x.id === e.target)
    return end != null && isKnown(end) && end.k === 'block.end' && reaches(end.block)
  }
  return events.some((e) => {
    if (!isKnown(e) || idle.has(e.id) || own(e)) return false
    const after = compareEvents(e, last) > 0
    if (!after && !byInstant) return false
    const there = told(e)
    return there != null ? after && there : begins.has(e.k) && (byInstant ? compareOrder(orderOf(e), orderOf(last)) > 0 : after)
  })
}

/** The run a block's run `i` began with: back through the runs it continues by a switch of the foreground (runs are in order). */
function begunIndex(runs: readonly Run[], i: number): number {
  while (i > 0 && runs[i - 1]!.to === runs[i]!.from && runs[i - 1]!.bg !== runs[i]!.bg) i--
  return i
}

/**
 * How far the real start of a block's running stretch is off its minute (ms, only for the view – E4a.1; the day counts in
 * minutes, T412): the instant of the event that began its open run – back through switches of the foreground, one
 * stretch – minus that run's minute: a start at 10:46:32 counted from 10:47 is −28 s. 0 without an open run, or when the
 * run's minute is not its event's (a resume held at the end of its pause, the second half of a run a request written in
 * later cut).
 */
export function runShift(grid: Grid, b: BlockFact): number {
  const last = b.runs.length - 1
  if (last < 0 || b.runs[last]!.to !== OPEN) return 0
  const first = b.runs[begunIndex(b.runs, last)]!
  return idxOf(grid, first.begun.at) === first.from ? first.begun.at - atOf(grid, first.from) : 0
}

/** A request that runs now (not one written in after the fact). */
export const isRunningRequest = (r: Pick<RequestFact, 'to' | 'mode'>): boolean => r.to === OPEN && r.mode !== 'after'

/** Minutes the block has run so far in a view at m (runs cut at m). */
export function ranMinutes(b: BlockFact, m: number): number {
  return b.runs.reduce((s, r) => s + Math.max(0, Math.min(r.to, m) - r.from), 0)
}

/**
 * The automatic resume of the block a request interrupted, written with its end (rule 'requestResume', the same
 * minute): an end undone („Cofnij”, an answer, a later log) takes it along – the request runs again, the block waits.
 */
export function resumedWith(f: DayFacts, r: RequestFact): AutoAction[] {
  if (!r.interrupts || r.to === OPEN) return []
  return f.autos.filter((x) => x.rule === 'requestResume' && x.block === r.interrupts && x.at === r.to)
}
