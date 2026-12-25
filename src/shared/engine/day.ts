/**
 * The engine of a day (spec „Model dnia”): budget, boundary, end of work, extension and overrun, regeneration, the
 * required minimum, bedtime, the hard end of projects and the pool – one function every view, the widget, the
 * notifications and the game read (spec principle 10). Pure and deterministic: the same plan and log give the same day
 * on every computer.
 *
 * How it counts: on the minute grid of the logical day (T412). The past is what the log says happened; from now on the
 * forecast of the plan stands in. Every minute is judged by the values in force when it began (T413) – what was known
 * before it, and the forecast from that minute – so later shifts of the bedtime or the hard end never change it. The
 * leader writes its classification of the minutes of work as segments; a written segment is the truth for its minutes
 * unless the log now holds a timer event its state of knowledge did not include, or a newer rules version counts them.
 */
import { compareEvents, eventAt, isKnown, type AnyEvent, type DaySnapshot, type MinuteClass } from '../model/events'
import type { CarriedEntry, PlanBlock } from '../model/plan'
import { NO_ROUTINE_COSTS, type RoutineCosts } from '../model/routines'
import { placeOf, type RegenAfter } from '../model/categories'
import { HOURLY_SETTINGS, settingsOn, wholeOfHourly, type DayTypeParams, type RulesSettings, type SettingsChange } from '../model/settings'
import { worseBoundary, worseFloorOf, type WorsePeriod } from '../model/worseDay'
import { placeLogical } from '../time/day'
import { addDays, weekday } from '../time/zone'
import { activityOf, type Activity } from './activity'
import { behindIn, blockInfos, isBoundaryWork, markRoutinesNoEnergy, plannedSpan, setsWorkEndBlock, type BlockInfo } from './blocks'
import { EXPLAIN_END_RULES, explainMinutes, explainsOf, type Explain } from './explain'
import { OPEN, compareOrder, foldFacts, isPassive, isRunning, orderOf, ranMinutes, sameClick, viewAt, workSince, type DayFacts, type EventOrder, type Segment } from './facts'
import { fixedEndOf, forecast, type Forecast, type Placed } from './forecast'
import { atOf, gridOf, idxCeilOf, idxOf, idxOfLogical, type Grid } from './grid'
import { addedAsPlanned } from './happened'
import { SELF_START_RULE } from './selfRun'

/** How far past the day's end a block that runs through 04:00 may still be followed (it belongs to the day it began). */
const SPILL_MIN = 12 * 60

// Flags of a minute.
const F_END = 1 // work that sets the boundary and the end of work
const F_EXT = 2 // work whose minutes are classified (extension, overrun)
const F_BUDGET = 8 // counts to the work budget
const F_PROJECT = 32
const F_LIFE = 64
const F_REGEN = 128 // a regeneration block in the foreground with no work beside it
const F_REQUEST = 256
const F_DISC = 512 // „Odcinam się”
const F_BLOCK = 1024 // not „time without a block”
const F_UPFRONT = 2048 // confirmed in advance (D253)
const F_FORECAST = 4096
const F_EXPLAIN = 8192 // time to explain (answered or not): the energy does not change in it
const F_TENT_REST = 16384 // time to explain after a work block without an answer: rest for the hard end and the pool (D262)
const F_FREE_REST = 32768 // a break of 10–30 min inside the time to explain after a project: rest (D281)
// A buffer of decompression (D386, T2452): a regeneration (F_REGEN) for everything but the minimum and the reward; for the gap of
// 30 min between blocks no block (the gap is counted through it, its own minutes are no regeneration).
const F_DECOMP = 65536
/** The flags that tell whether the day went as its forecast said. */
const SAME_MASK = (F_DECOMP * 2 - 1) & ~F_FORECAST
/** The flags of a minute that hold more than a buffer of decompression (work, life, a project, a request, „Odcinam się”). */
const F_NOT_ONLY_BUFFER = F_END | F_EXT | F_BUDGET | F_PROJECT | F_LIFE | F_REQUEST | F_DISC
/** A minute of a buffer of decompression and nothing else that counts (T2452). */
const onlyBuffer = (f: number): boolean => (f & F_DECOMP) !== 0 && (f & F_NOT_ONLY_BUFFER) === 0

/** What a minute of regeneration is (DayState.rest): a regeneration block, „Odcinam się”, time without a block; 0 none. */
export const REST_BLOCK = 1
export const REST_DISCONNECT = 2
export const REST_FREE = 3

/** The settings, the day type and its values in force at minute k: the day's snapshot, then each „od dziś” one before k. */
export function settingsAtMinute(snapshot: DaySnapshot, facts: DayFacts, k: number): { settings: RulesSettings; params: DayTypeParams; dayType: string; hourly: boolean } {
  let settings = snapshot.settings
  let dayType: string = snapshot.dayType
  let hourly = snapshot.hourly === true
  for (const s of facts.snapshots) if (s.at < k || (k === 0 && s.at <= 0)) ((settings = s.settings), (dayType = s.dayType), (hourly = s.hourly === true))
  const params = settings.dayTypes[dayType as keyof RulesSettings['dayTypes']] ?? snapshot.settings.dayTypes[snapshot.dayType]
  return { settings, params, dayType, hourly }
}

/**
 * The settings a block of the whole cost reads at minute k (D695, D697 p. 3): those in force, a change „od dziś” from its own minute on (en-1, D696 p. 2:
 * the new number is the whole at once, as a cost changed on the tile – `block.cost`; the rest of the day's model takes it from the next minute,
 * `settingsAtMinute`); written by a version before the whole cost (the day's snapshot, or a `day.snapshot` of the day in force then – `hourly`) – its
 * starting costs as the wholes of now (`wholeOfHourly`). One rule for the energy (`wholeBy`) and the tiles (`blockCosts`, `begunCosts`), so a tile says
 * what the strip spends.
 */
export function wholeSettingsAt(snapshot: DaySnapshot, facts: DayFacts, k: number): RulesSettings {
  // A snapshot's minute is a whole index: in force at k inclusive = in force before k + 1.
  const at = settingsAtMinute(snapshot, facts, k + 1)
  return at.hourly ? wholeOfHourly(at.settings) : at.settings
}

export interface DayContext {
  date: string
  snapshot: DaySnapshot
  /** The plan: the snapshot with your edits (dayPlan) – and the buffers of decompression the day has (`planWithBuffers`, T2450). */
  plan: readonly PlanBlock[]
  /**
   * The plan of the day's file without the buffers of decompression (`dayPlan`; T2457) – only when the buffers changed the plan: an
   * edit counts its change on it and lays the buffers again (`planWithBuffers`). None – `plan` is it.
   */
  basePlan?: readonly PlanBlock[]
  /**
   * The ids the day's file cancels for the day or moves to another day (`cancelled`, `movedTo` – `goneOf`); left out – none. Review xhigh r4: what tells
   * a block taken off the plan after its start (no row „reszta niezrobiona” – `ritualRows`) from one begun outside the plan („Pracuję”, „Przerwa”).
   */
  gone?: readonly string[]
  /**
   * D1040 (T5943): the begun parked blocks whose rest the day's file sends to another day (`DayFile.restMoved` – `dayContextOf`); left out – none.
   * They are off the list „Zaparkowane” and the ritual (`engine/parked.ts`).
   */
  restMoved?: readonly string[]
  /** D1051 (T5951): the parked blocks the move at 04:00 took from this day (`DayFile.carried` – `dayContextOf`) – their ritual rows stay; left out – none. */
  carried?: Readonly<Record<string, CarriedEntry>>
  /** D1119: the blocks of the day's templates its file puts elsewhere than the template did and does (`movedOfTemplate`, `hourToSave` – `dayContextOf`); left out – none. */
  movedBlocks?: readonly string[]
  /** Today's wake time and tomorrow's (for the bedtime), logical minutes. */
  wakeMin: number
  nextWakeMin: number
  events: readonly AnyEvent[]
  now: number
  /** Typical length of a session of the layer (by the session's id), null = its whole window (fewer than 5 sessions). */
  typicalSessionMin?: Readonly<Record<string, number | null>>
  /**
   * The day as written (spec „Przy zamrożeniu niepotwierdzone dane przyjmowane są tak, jak zapisano”, the ritual's „Jak
   * zapisano”): time to explain after a work block without an answer is rest also toward the minimum (D265).
   */
  asWritten?: boolean
  /**
   * The costs of the routines with their own (D512, `routineCostsOf` – `dayContextOf` gives them from `PlanInputs.routines`): a block
   * of a routine not begun costs its routine's before its variant's and category's; a begun one – what its start wrote. None – none.
   */
  routineCosts?: RoutineCosts
  /** D648: the routines whose blocks not begun in the background count in no energy (`routinesNoEnergyOf`); none – none. */
  routinesNoEnergy?: readonly string[]
  /** D711: „Regeneracja po bloku” of the routines that have one (`routinesRegenAfterOf`); none – none. */
  routinesRegenAfter?: Readonly<Record<string, RegenAfter>>
  /**
   * Your dated settings' changes (rd.json; `dayContextOf` gives them from `PlanInputs.changes` only to a day that needs them): a change of the
   * day's settings an older version wrote without the body (`day.snapshot`, ≤ 1.26) takes the body from your settings at its instant (T1532).
   * None – from the day's snapshot.
   */
  changes?: readonly SettingsChange[]
  /**
   * „Gorszy dzień” (D570, D587; the periods of the mark of the day's file – `dayContextOf`, `worsePeriodsOf`): in the minutes from an
   * acceptance's `at` to its „Cofnij” (`until`) the proposal of the boundary is earlier by `earlierMin`, never before the click rounded up
   * to a whole minute and to 5 min (`worseBoundary`). None – none.
   */
  worseDays?: readonly WorsePeriod[]
  /**
   * D1113 (T6567): on a day whose wake „Wstałem teraz” set – the end of the morning that moves with the wake (`morningBound`, a logical minute) when it lies
   * before that wake (`dayContextOf`): from it to the wake you slept, and a flexible block of such an hour never begins by itself (`auto.ts`). None – none.
   */
  sleptFrom?: number
}

/** A period of „Gorszy dzień” on the day's grid: its minutes [from, until), the boundary's floor and how much earlier. */
interface WorseSpan {
  from: number
  until: number
  floor: number
  earlierMin: number
}

/** The periods of „Gorszy dzień” of a day's context on its grid (D587, T2543) – minutes of the clock, as `now` is (rounded). */
function worseOf(g: Grid, list: DayContext['worseDays']): WorseSpan[] {
  return (list ?? []).map((w) => ({
    from: Math.max(0, idxOf(g, w.at)),
    until: w.until == null ? Number.POSITIVE_INFINITY : idxOf(g, w.until),
    floor: worseFloorOf(Math.max(0, idxCeilOf(g, w.at))),
    earlierMin: w.earlierMin
  }))
}

/** A proposal of the boundary at minute m on a worse day (the period in force then); outside one – as it is. */
const worseAt = (spans: readonly WorseSpan[], p: number, m: number): number => {
  const w = spans.find((x) => x.from <= m && m < x.until)
  return w ? worseBoundary(p, w.earlierMin, w.floor) : p
}

/**
 * A proposal of the boundary counted at another minute (`computeDay` at the day's start – „Wstałeś później?”) as the day has it at
 * minute `m` of the grid: earlier when „Gorszy dzień” is in force then (D587, T2544).
 */
export function worseProposalAt(ctx: Pick<DayContext, 'date' | 'worseDays'>, p: number | null, m: number): number | null {
  return p == null ? null : worseAt(worseOf(gridOf(ctx.date), ctx.worseDays), p, m)
}

/** The routines' costs of a day's context (none given – none). */
export const routineCostsIn = (ctx: Pick<DayContext, 'routineCosts'>): RoutineCosts => ctx.routineCosts ?? NO_ROUTINE_COSTS

/** A session's typical length in the day's context (by the session's id in the layer), null – its whole window. */
export const typicalOf =
  (ctx: Pick<DayContext, 'typicalSessionMin'>) =>
  (b: BlockInfo): number | null =>
    b.origin === 'session' && b.sourceId ? (ctx.typicalSessionMin?.[b.sourceId] ?? null) : null

/**
 * The forecast the day's state shows from now (`DayState.forecast`: the mode 'typical' with the events of the minute now
 * in view) for blocks of the same day – changes of the plan tried before one is made (D367); `state.blocks` give back
 * the state's own forecast. The view, the buffer and the typical lengths are taken once, for every try.
 */
export function shownForecaster(ctx: DayContext, state: DayState, chain = false, pinned?: ReadonlySet<string>): (blocks: readonly BlockInfo[]) => Placed[] {
  const whole = shownWholeForecaster(ctx, state, chain, pinned)
  return (blocks) => whole(blocks).placed
}

/**
 * `shownForecaster` with the whole forecast (also the order of its chain – `Forecast.chainOrder`, D624). `chain` – the push apart's chain
 * (D708: every flexible block after the one before it, `ForecastInput.chain`) instead of the rigid axis the day shows; `pinned` – the blocks the
 * chain lays as the axis does (`ForecastInput.pinned`: the block an insertion puts).
 */
export function shownWholeForecaster(ctx: DayContext, state: DayState, chain = false, pinned?: ReadonlySet<string>): (blocks: readonly BlockInfo[]) => Forecast {
  const m = state.now
  const view = viewAt(state.facts, m + 1)
  const { transitionBufferMin } = settingsAtMinute(ctx.snapshot, state.facts, m + 1).settings
  const typicalMin = typicalOf(ctx)
  return (blocks) => forecast({ blocks, view, m, mode: 'typical', transitionBufferMin, typicalMin, ...(chain ? { chain, ...(pinned?.size ? { pinned } : {}) } : {}) })
}

/** `shownForecaster` for one set of blocks. */
export const shownForecast = (ctx: DayContext, state: DayState, blocks: readonly BlockInfo[]): Placed[] => shownForecaster(ctx, state)(blocks)

export interface MinuteInfo {
  cls: MinuteClass
  upfront: boolean
  /** Taken from a segment the leader wrote. */
  recorded: boolean
}

export interface WorkEnd {
  /** The end of work (index). */
  at: number
  confirmed: boolean
}

export interface HardEnd {
  /** The hard end (index); with `unreachable` it is now. */
  at: number
  /** No instant from now leaves enough regeneration before bedtime (the plan warns, the pool's second part is 0). */
  unreachable: boolean
  /** The minimum of regeneration is collected before `at` (nothing missing): the hard end is the bedtime and there is no message about it. */
  nothingMissing?: boolean
}

export interface DayState {
  grid: Grid
  /** Index of now. */
  now: number
  blocks: BlockInfo[]
  facts: DayFacts
  settings: RulesSettings
  params: DayTypeParams
  /** The day's type in force now (after a change of type, the new one). */
  dayType: string
  wake: number
  firstWorkStart: number | null
  /** `worseMin` – on a worse day (D587) how much earlier the proposal is now than it would be (absent – not earlier). */
  boundary: { proposal: number | null; approved: number | null; approvedAt: number | null; auto: boolean; max: number; worseMin?: number }
  ends: WorkEnd[]
  firstEnd: number | null
  /** The end of work now in force (null while work is open); in a day without work: the wake time. */
  workEnd: number | null
  noWorkDay: boolean
  /** Class of every minute of work after its start (index → info). */
  minutes: Map<number, MinuteInfo>
  budgetUsedMin: number
  /** The work budget of the day and what the forecast adds to the minutes used (spec „Budżet pracy”). */
  budget: { limitMin: number; forecastMin: number }
  extensionMin: number
  overrunMin: number
  projectsMin: number
  /** Work blocks counted as a project (D195: begun after the end of work, or marked „po pracy”), by id. */
  asProject: string[]
  /**
   * Regeneration so far (`totalMin`, `towardMinMin` – without time to explain that has no answer, unless `asWritten`),
   * the minimum and what is missing; `explainMin` – minutes of time to explain without an answer so far; `forecastMin` –
   * toward the minimum up to the bedtime with the plan's forecast (the ritual's effects in the evening).
   */
  regen: { totalMin: number; towardMinMin: number; requiredMin: number; justifiedRequestMin: number; missingMin: number; explainMin: number; forecastMin: number }
  /** Justified minutes of each request (spec „usprawiedliwione prośby”), by its id. */
  justifiedBy: Record<string, number>
  /** Times to explain (E6): after work and project blocks that ended by themselves. */
  explains: Explain[]
  bedtime: { base: number; shiftMin: number; overLimitMin: number; effective: number; forecast: number }
  /** `nothingMissing` in the state: the missing part of the minimum was 0 when the hard end passed (false before it). */
  hardEnd: HardEnd & { passed: number | null; message: boolean; nothingMissing: boolean }
  pool: { min: number; byLimit: number; byTime: number; empty: boolean }
  forecast: Placed[]
  /** The forecast end of work (index), null in a day without work. */
  forecastWorkEnd: number | null
  /**
   * The last minute of work (index): the past and the forecast – also while an end of work is in
   * force with work still to come (a last block paused by a request), as the variants compare it with the boundary.
   */
  lastWorkForecast: number | null
  /** The regeneration of every minute as known now – the past and the forecast (REST_*; 0: none). */
  rest: Uint8Array
  /**
   * The regeneration the reward „Reakcja na rezerwę” reads (spec „Reakcje aplikacji”, T370): `rest` with time to explain
   * answered „odpoczynek” (as written, D265: also unanswered after a work block), less what the ritual marked no rest.
   */
  rewardRest: Uint8Array
  warnings: string[]
}

interface Ctx {
  g: Grid
  cap: number
  facts: DayFacts
  blocks: BlockInfo[]
  byId: Map<string, BlockInfo>
  snapshot: DaySnapshot
  settingsAt: (k: number) => { settings: RulesSettings; params: DayTypeParams; dayType: string }
  wake: number
  nextWake: number
  typical: (b: BlockInfo) => number | null
  noWorkPlanned: boolean
  events: readonly AnyEvent[]
  asWritten: boolean
  /** A third of the minimum of regeneration in force at each minute (the limit before the end of work, D208, D218). */
  regenThird: Uint16Array
  /** „Gorszy dzień” (D587): its periods on the grid (`worseOf`). */
  worse: readonly WorseSpan[]
}

/** The planned end of a started block: fixed ones end at their window (as the timer ends them), others after their length and pauses. */
function plannedEndOf(c: Ctx, b: BlockInfo, startedAt: number, plannedMin: number, pausedMin: number, extendedMin: number): number {
  const span = plannedSpan(b, c.byId)
  // One rule with the timer and the forecast (`fixedEndOf`): begun after its window – its start + its planned length.
  if (b.fixed && span) return fixedEndOf(span.end, startedAt, plannedMin) + extendedMin
  return startedAt + plannedMin + pausedMin + extendedMin
}

/**
 * Windows confirmed in advance of a block, from its start/resume confirmations and its „Przedłuż” (each from its click).
 * A shortening dragged on the axis (D365) ends every window confirmed before it – by the order of the events
 * (`compareOrder`), not by their minute – at the planned end it leaves: running on past that end is unconfirmed again, a
 * later „Przedłuż” or „Potwierdź” confirms it anew.
 */
function confirmWindows(c: Ctx, b: BlockInfo, facts: DayFacts): Array<{ at: number; from: number; to: number }> {
  const f = facts.blocks.get(b.id)
  if (!f || f.startedAt == null) return []
  // `order` null: „Dodaj bez wymiany”, written for a block not begun yet – before every change of its running.
  const out: Array<{ at: number; from: number; to: number; order: EventOrder | null }> = f.confirms.map((x) => ({ at: x.at, from: x.from, to: x.to === OPEN ? c.cap : x.to, order: x.order }))
  // „Dodaj bez wymiany”: from its start, up to its planned length (spec „Wymiana”).
  if (f.addConfirmedAt != null) out.push({ at: f.addConfirmedAt, from: f.startedAt, to: f.startedAt + (f.planned?.durationMin ?? b.durationMin), order: null })
  // One order for the sum and the cut – the events' (`compareOrder`), not the log's: a „Przedłuż” clicked on another
  // computer before a shortening but written after it is still cut by it.
  let extended = 0
  for (const x of [...f.endChanges].sort((p, q) => compareOrder(p.order, q.order))) {
    const paused = Math.max(0, x.at - f.startedAt - ranMinutes(f, x.at))
    const end = plannedEndOf(c, b, f.startedAt, f.planned?.durationMin ?? b.durationMin, paused, extended)
    if (x.minutes > 0) out.push({ at: x.at, from: Math.max(end, x.at), to: end + x.minutes, order: x.order })
    else for (const w of out) if (w.order == null || compareOrder(w.order, x.order) < 0) w.to = Math.min(w.to, end + x.minutes)
    extended += x.minutes
  }
  // A „Potwierdź” of a fixed block confirms it to its planned end with the extensions.
  for (const w of out) {
    if (w.to === c.cap) w.to = plannedEndOf(c, b, f.startedAt, f.planned?.durationMin ?? b.durationMin, 0, extended)
  }
  return out
}

/** The flags one block lays on its minutes. */
function blockFlags(b: BlockInfo, asProject: boolean): number {
  if (b.isWork) {
    if (asProject) return F_BLOCK | F_PROJECT
    if (b.rules.keepsRegen) return F_BUDGET
    if (b.afterWorkMark) return F_BLOCK | F_EXT
    return F_BLOCK | F_BUDGET | F_END | (b.lectureOrCommute ? 0 : F_EXT)
  }
  if (b.isProject) return F_BLOCK | F_PROJECT
  if (b.isRegen) return F_BLOCK | F_REGEN | (b.decompress ? F_DECOMP : 0)
  return F_BLOCK | F_LIFE
}

interface Span {
  block: BlockInfo
  from: number
  to: number
  bg: boolean
}

/**
 * The flags of minutes [from, to) from spans of blocks (the actual runs or the forecast). A session in the background
 * counts only while nothing runs in the foreground (D191, D202: rest begun during a session is rest; another block
 * begun during it counts once, as that block); other work in the background breaks a regeneration block.
 */
function paint(flags: Uint32Array, from: number, to: number, spans: readonly Span[], projects: ReadonlySet<string>, extra = 0): void {
  const fg = new Uint8Array(Math.max(0, to - from))
  for (const s of spans) {
    if (s.bg) continue
    const a = Math.max(from, s.from)
    const z = Math.min(to, s.to)
    const f = blockFlags(s.block, projects.has(s.block.id)) | extra
    for (let k = a; k < z; k++) {
      flags[k]! |= f
      fg[k - from] = 1
    }
  }
  for (const s of spans) {
    if (!s.bg) continue
    const a = Math.max(from, s.from)
    const z = Math.min(to, s.to)
    const session = s.block.rules.kind === 'session'
    const f = blockFlags(s.block, projects.has(s.block.id))
    for (let k = a; k < z; k++) {
      if (session && fg[k - from]) continue
      // Background work (not „nie przerywa regeneracji”, not a session) takes a regeneration block's time away.
      if (f & F_END && !session) flags[k]! &= ~F_REGEN
      flags[k]! |= f | extra
    }
  }
}

/**
 * The forecast's places as spans from `m` (cut at `cap`). D708: on the rigid axis a flexible block not begun may lie under the block running in front
 * (it runs over its start, it began late, „Przedłuż”) – the minutes count the running one there (what happens now), the one waiting for its turn only
 * outside it (it is not done twice in one minute). A fixed block (or one waiting for „Zacznij”) under it counts in full (D701: it begins at its hour,
 * the running one goes on beside it – both cost).
 */
function underRunning(placed: readonly Placed[], m: number, cap: number): Span[] {
  const runs = placed.filter((p) => p.running && !p.bg).map((p) => ({ from: Math.max(p.from, m), to: Math.min(p.to, cap) }))
  const out: Span[] = []
  for (const p of placed) {
    const base: Span = { block: p.block, from: Math.max(p.from, m), to: Math.min(p.to, cap), bg: p.bg }
    if (p.running || p.bg || p.block.fixed || p.block.waits || !runs.length) {
      out.push(base)
      continue
    }
    let pieces = [base]
    for (const r of runs) pieces = pieces.flatMap((x) => (x.to <= r.from || x.from >= r.to ? [x] : [...(x.from < r.from ? [{ ...x, to: r.from }] : []), ...(x.to > r.to ? [{ ...x, from: r.to }] : [])]))
    out.push(...pieces)
  }
  return out
}

/**
 * The runs of the facts as spans (cut at `until`). A fixed block running through „Odcinam się” is „do potwierdzenia”
 * from the click (spec „Odcinam się”): its minutes in it are no work but the regeneration of the cut – a recorded
 * lecture runs on.
 */
function actualSpans(c: Ctx, facts: DayFacts, until: number): Span[] {
  const out: Span[] = []
  const disconnect = [...facts.disconnect].sort((x, y) => x.from - y.from)
  for (const b of c.blocks) {
    const f = facts.blocks.get(b.id)
    if (!f) continue
    const cuts = b.fixed && !b.waits && !b.recorded ? disconnect : []
    for (const r of f.runs) {
      let from = Math.max(0, r.from)
      const to = Math.min(r.to === OPEN ? until : r.to, until, c.cap)
      for (const d of cuts) {
        const dTo = Math.min(d.to === OPEN ? until : d.to, until)
        if (dTo <= from || d.from >= to) continue
        if (d.from > from) out.push({ block: b, from, to: d.from, bg: r.bg })
        from = dTo
      }
      if (to > from) out.push({ block: b, from, to, bg: r.bg })
    }
  }
  return out
}

/** Requests and „Odcinam się” of the facts, cut at `until`. */
function paintRequests(c: Ctx, flags: Uint32Array, facts: DayFacts, until: number): void {
  for (const r of facts.requests) {
    const to = Math.min(r.to === OPEN ? until : r.to, until, c.cap)
    for (let k = Math.max(0, r.from); k < to; k++) flags[k]! |= F_REQUEST | F_BLOCK
  }
  for (const d of facts.disconnect) {
    const to = Math.min(d.to === OPEN ? until : d.to, until, c.cap)
    for (let k = Math.max(0, d.from); k < to; k++) flags[k]! |= F_DISC
  }
}

/**
 * A time to explain on the minutes (`plain`: the day without it). Without an answer it is neither work, nor a project,
 * nor rest – after a work block rest for the hard end and the pool (D262). Answered, it counts as the block would have
 * run („praca”, „projekt”, up to „… do”) or as time without a block („odpoczynek”); the energy never changes in it.
 * Breaks of 10–30 min inside it after a project are rest (D281).
 */
function paintExplain(c: Ctx, arr: Uint32Array, plain: Uint32Array, x: Explain, now: number, answered: boolean): void {
  const to = Math.min(x.to, now, c.cap)
  const info = c.byId.get(x.block)
  const a = answered ? x.answer : null
  for (let k = Math.max(0, x.from); k < to; k++) {
    let v = plain[k]!
    if (x.rests.some((r) => k >= r.from && k < r.to)) v |= F_FREE_REST
    else if (!a) v |= F_EXPLAIN | F_BLOCK | (x.kind === 'work' ? F_TENT_REST : 0)
    else if (a.cls === 'rest' || (a.until != null && k >= a.until)) v |= F_EXPLAIN
    else if (a.cls === 'project') v |= F_EXPLAIN | F_BLOCK | F_PROJECT
    else v |= F_EXPLAIN | F_BLOCK | F_BUDGET | F_END | (info?.lectureOrCommute ? 0 : F_EXT)
    arr[k] = v
  }
}

/** Every time to explain, with the answers given before `answeredBefore` (index). */
function paintExplains(c: Ctx, arr: Uint32Array, plain: Uint32Array, list: readonly Explain[], now: number, answeredBefore: number): void {
  for (const x of list) paintExplain(c, arr, plain, x, now, x.answer != null && x.answer.at < answeredBefore)
}

/** Minutes confirmed in advance, while a work block runs in them. */
function paintUpfront(c: Ctx, flags: Uint32Array, facts: DayFacts, spans: readonly Span[], from: number, to: number): void {
  for (const b of c.blocks) {
    if (!b.isWork) continue
    const wins = confirmWindows(c, b, facts)
    const f = facts.blocks.get(b.id)
    // Added with „Dodaj bez wymiany” and not started yet: the forecast of it is confirmed in advance, up to its length.
    const notStarted = f?.addConfirmedAt != null && f.startedAt == null ? f.addConfirmedAt : null
    if (!wins.length && notStarted == null) continue
    for (const s of spans) {
      if (s.block !== b) continue
      const own = notStarted != null ? [{ at: notStarted, from: s.from, to: s.from + b.durationMin }] : []
      for (const w of [...wins, ...own]) {
        const a = Math.max(from, s.from, w.from, w.at)
        const z = Math.min(to, s.to, w.to)
        for (let k = a; k < z; k++) flags[k]! |= F_UPFRONT
      }
    }
  }
}

/**
 * Blocks waiting for „Zacznij” (a fixed session) not started by the end of their wait – their planned end (spec
 * „Pierwszy koniec pracy”): they do not make the day one without work and do not change the boundary – the planned end
 * of the last of them (index), or null when none has expired (or one still may start).
 */
function expiredWaitEnd(c: Ctx, view: DayFacts, m: number): number | null {
  let last: number | null = null
  for (const b of c.blocks) {
    if (!b.waits || !b.inPlan || !isBoundaryWork(b)) continue
    const span = plannedSpan(b, c.byId)
    if (!span) continue
    const f = view.blocks.get(b.id)
    if (f?.startedAt != null || f?.cancelledAt != null || f?.parkedAt != null) continue
    if (span.end > m) return null
    last = Math.max(last ?? 0, span.end)
  }
  return last
}

/** Maximal stretches of minutes with `flag` set, within [0, until). */
function stretches(flags: Uint32Array, flag: number, until: number): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = []
  let start = -1
  for (let k = 0; k <= until; k++) {
    const on = k < until && (flags[k]! & flag) !== 0
    if (on && start < 0) start = k
    if (!on && start >= 0) {
      out.push({ from: start, to: k })
      start = -1
    }
  }
  return out
}

/**
 * Valid ends of work as known at m (spec „Koniec pracy”, „Pierwszy koniec pracy”): a stretch of work ends with a
 * confirmation („Koniec pracy”, „Odcinam się”), or when after it no work block runs and none is left in the plan
 * that can still start – a flexible or anchored one that did not start (or was not resumed)
 * within 15 min of when it was due no longer counts, a waiting one counts until its window ends. An end after which a
 * fixed work block is left is only a break, and so is „Odcinam się” clicked in a stretch and followed by work begun
 * after „Wracam” before the boundary (that work's end is the end); clicked after the stretch, it then only confirms
 * nothing. „Koniec pracy” followed by work begun after it in the same stretch (the runs touch) confirms nothing either.
 * The end is the stretch's end, also when it becomes known later (regeneration is added back). `starting`: a
 * block starting at m, not yet in the view (whether it counts as a project is being decided); `boundaryAt`: the boundary
 * approved at an instant (OPEN: none).
 */
function workEnds(c: Ctx, view: DayFacts, flags: Uint32Array, m: number, fcWindow: Forecast, projects: ReadonlySet<string>, starting: string | null = null, boundaryAt: (t: number) => number = writtenBoundary(view)): WorkEnd[] {
  const isWorkHere = (id: string) => setsWorkEndBlock(c.byId.get(id), projects)
  const runningWork = c.blocks.some((b) => {
    const f = view.blocks.get(b.id)
    return isWorkHere(b.id) && !!f && isRunning(f)
  })
  const list = stretches(flags, F_END, m)
  if (runningWork && list.length && list.at(-1)!.to === m) list.pop()
  // Work that never filled a minute (a block started and ended within one – a mistaken „Zacznij”): an empty stretch at
  // its minute, in the order of time, unless real work touches it – judged like any other: „Koniec pracy” or „Odcinam
  // się” after it confirm it, a fixed work block left makes it a break (T507).
  for (const b of c.blocks) {
    if (!isWorkHere(b.id)) continue
    const f = view.blocks.get(b.id)
    if (f?.startedAt == null || f.endedAt == null || f.endedAt > f.startedAt) continue
    const k = f.startedAt
    if (!list.some((s) => s.from <= k && k <= s.to)) list.push({ from: k, to: k })
  }
  list.sort((a, b) => a.from - b.from)
  const out: WorkEnd[] = []
  const dueOf = new Map(fcWindow.placed.map((p) => [p.block.id, p.due]))
  // Work in [t, before) up to m – or the block starting at m (counted as a project only by the end it would make).
  const workFrom = (t: number, before: number): boolean => {
    if (starting != null && m >= t && m < before) return true
    for (let k = Math.max(0, t); k < Math.min(before, m, flags.length); k++) if (flags[k]! & F_END) return true
    return false
  }
  // „Odcinam się” followed by work begun after „Wracam” before the boundary confirms no end before it (spec „Pierwszy
  // koniec pracy”, T307, T320).
  const workedAfter = (d: { to: number }) => d.to !== OPEN && workFrom(d.to, boundaryAt(d.to))
  for (let i = 0; i < list.length; i++) {
    const s = list[i]!
    const e = s.to
    const next = list[i + 1]?.from ?? OPEN
    // Clicked during this stretch: it did not end – only a break; the work after „Wracam” ends the day's work.
    if (view.disconnect.some((d) => d.from >= s.from && d.from <= e && workedAfter(d))) continue
    // Blocks of work left in the plan as of e.
    let resolve = e
    let fixedLeft = false
    for (const b of c.blocks) {
      if (!isWorkHere(b.id) || !b.inPlan) continue
      const span = plannedSpan(b, c.byId)
      const f = view.blocks.get(b.id)
      if (f?.endedAt != null && f.endedAt <= e) continue
      if (f?.startedAt != null && f.startedAt < e) {
        // It ran up to e and is left (paused by you, a break, a request): it counts while it may be resumed within 15
        // min (spec „nie został wznowiony w ciągu 15 min”); a request that interrupted it – live or written in after
        // the fact (its splits) – returns it at its end (T503).
        let due = e
        for (const r of view.requests) if ((r.interrupts === b.id || r.splits.includes(b.id)) && r.from >= s.from && r.from <= e) due = Math.max(due, r.to)
        if (due === OPEN) {
          resolve = OPEN
          continue
        }
        // Swapped with a start (D478): it waits at that block's place – it may begin there, as a block not started from its
        // due (T1132). The pause that left it by e (its last run stopped up to e – the stretch may go on with the clicked
        // block, work too): still paused in it – its due in the forecast; resumed or ended since – the place that pause gave.
        const back = f.runs.find((r) => r.from >= e)?.from ?? null
        const left = f.runs.filter((r) => r.to !== OPEN && r.to <= e).at(-1)
        const place = left?.place ?? null
        const stands = place != null && back == null && f.endedAt == null && f.runs.at(-1) === left
        const expiry = place != null ? Math.max(due, stands ? (dueOf.get(b.id) ?? place) : place) + 15 : due + 15
        if (back != null) resolve = back >= expiry ? Math.max(resolve, expiry) : OPEN
        else if (f.endedAt != null) resolve = Math.max(resolve, Math.min(f.endedAt, expiry))
        else if (!isRunning(f)) resolve = Math.max(resolve, expiry <= m ? expiry : OPEN)
        continue
      }
      const gone = f?.parkedAt ?? f?.cancelledAt ?? null
      if (b.fixed && !b.waits) {
        if (!span || span.end <= e) continue
        if (f?.startedAt != null) {
          resolve = Math.max(resolve, OPEN)
          fixedLeft = true
        } else if (gone != null) resolve = Math.max(resolve, gone)
        else if (span.end <= m) resolve = Math.max(resolve, span.end)
        else {
          resolve = OPEN
          fixedLeft = true
        }
        continue
      }
      if (b.waits) {
        if (!span) continue
        const until = span.end
        if (until <= e) continue
        // Left as a fixed block only by its own window (G1) – not by work another block still keeps open.
        const own = f?.startedAt != null ? OPEN : gone != null ? Math.min(gone, until) : until <= m ? until : OPEN
        resolve = Math.max(resolve, own)
        if (b.fixed && own === OPEN) fixedLeft = true
        continue
      }
      const due = Math.max(dueOf.get(b.id) ?? span?.start ?? e, e)
      const expiry = due + 15
      if (f?.startedAt != null) resolve = f.startedAt >= expiry ? Math.max(resolve, expiry) : OPEN
      else if (gone != null) resolve = Math.max(resolve, Math.min(gone, expiry))
      else resolve = Math.max(resolve, expiry <= m ? expiry : OPEN)
    }
    // „Koniec pracy” (or „Odcinam się”) clicked in this stretch ends it; clicked after it, before work came back, confirms it.
    // Work begun after the click within the stretch (in its minute or the next – the runs touch) reopened it (G1).
    const confirmed = view.workEnds.some((w) => w.end >= s.from && w.end < next && !workSince(view, w, isWorkHere, e)) || view.disconnect.some((d) => d.from >= s.from && d.from < next && !workedAfter(d))
    if (confirmed && !fixedLeft) out.push({ at: e, confirmed: true })
    else if (resolve <= Math.min(m, next)) out.push({ at: e, confirmed: false })
  }
  return out
}

/** The boundary approved at an instant by the written approvals (OPEN: none, or opened again by „Cofnij”). */
function writtenBoundary(view: DayFacts): (t: number) => number {
  return (t) => {
    let found: DayFacts['approvals'][number] | null = null
    for (const a of view.approvals) if (a.at <= t) found = a
    if (!found || (found.undoneAt != null && found.undoneAt <= t)) return OPEN
    return found.boundary
  }
}

export function computeDay(ctx: DayContext): DayState {
  const g = gridOf(ctx.date)
  const cap = g.length + SPILL_MIN
  const events = [...ctx.events].sort(compareEvents)
  // A change of the day's settings written without the body (≤ 1.26, T1532): the body of your settings at its instant, else of the day's.
  const facts = foldFacts(g, events, (at) => (ctx.changes ? settingsOn(ctx.changes, ctx.date, at, HOURLY_SETTINGS) : ctx.snapshot.settings), behindIn(ctx))
  const now = Math.max(0, Math.min(cap, idxOf(g, ctx.now)))
  const snapshot = ctx.snapshot
  const settingsAt = (k: number) => settingsAtMinute(snapshot, facts, k)
  const blocks = blockInfos(g, ctx.plan, facts, snapshot.settings, routineCostsIn(ctx), (k) => settingsAt(k).dayType)
  // D648: the routines counted in no energy while not begun in the background (the energy reads it; the day's time does not).
  markRoutinesNoEnergy(blocks, ctx.routinesNoEnergy, facts)
  // T6667: a block put in after the fact was what its entry says now.
  addedAsPlanned(facts, blocks, ctx.plan)
  const byId = new Map(blocks.map((b) => [b.id, b]))
  const c: Ctx = {
    g,
    cap,
    facts,
    blocks,
    byId,
    snapshot,
    settingsAt,
    wake: idxOfLogical(g, ctx.wakeMin),
    nextWake: idxOf(g, placeLogical(addDays(ctx.date, 1), ctx.nextWakeMin)),
    typical: typicalOf(ctx),
    noWorkPlanned: !snapshot.blocks.some((p) => {
      const r = snapshot.settings.categories[p.categoryId]
      return r?.cls === 'work' && !r.keepsRegen
    }),
    events,
    asWritten: ctx.asWritten === true,
    regenThird: new Uint16Array(cap),
    worse: worseOf(g, ctx.worseDays)
  }
  // The minimum in force at k: the one a change of type fixed (as `required` reads it), else its settings' (T514).
  // It changes only in the minute after a snapshot.
  const changes = [...new Set([0, ...facts.snapshots.map((s) => Math.min(cap, Math.max(1, s.at + 1)))])].sort((a, b) => a - b)
  for (let i = 0; i < changes.length; i++) {
    const k = changes[i]!
    let fixedMin: number | null = null
    for (const s of facts.snapshots) if (s.reason === 'type' && (s.at < k || (k === 0 && s.at <= 0))) fixedMin = s.minRegen ?? null
    c.regenThird.fill(Math.floor((fixedMin ?? settingsAt(k).params.minRegenMin) / 3), k, changes[i + 1] ?? cap)
  }

  // The actual flags of the past, with the blocks counted as projects (D195) decided at their start.
  const projects = new Set<string>()
  for (const b of blocks) if (b.isWork && b.afterWorkMark) projects.add(b.id)
  let actual = new Uint32Array(cap)
  const paintActual = () => {
    actual = new Uint32Array(cap)
    const spans = actualSpans(c, facts, now)
    paint(actual, 0, now, spans, projects)
    paintRequests(c, actual, facts, now)
    paintUpfront(c, actual, facts, spans, 0, now)
  }
  paintActual()
  // A block of a category „po końcu pracy jak projekt” begun after the first end of work counts as a project – judged on
  // what was known when it began: the minutes before it and the events of its own minute that came before its start
  // (`compareOrder`, G1) – a „Koniec pracy” a few seconds earlier counts, whatever the minute rounds to. Its view does not
  // depend on the projects: once per block, folded again only when its minute has such an event (else the view at the
  // minute, as before).
  // A block without a run (a request written in after the fact took all its minutes) has nothing to count.
  const candidates = blocks.filter((b) => {
    const f = facts.blocks.get(b.id)
    return b.isWork && b.rules.afterWorkAsProject && !projects.has(b.id) && f?.startedAt != null && f.startedAt < now && f.runs.length > 0
  })
  // The non-passive events by their minute – built only on a day with such a block.
  const byMinute = new Map<number, AnyEvent[]>()
  if (candidates.length)
    for (const e of events) {
      if (!isKnown(e) || e.k === 'undo' || isPassive(e)) continue
      const k = idxOf(g, eventAt(e))
      const list = byMinute.get(k)
      if (list) list.push(e)
      else byMinute.set(k, [e])
    }
  const startViews = candidates.map((b) => {
    const f = facts.blocks.get(b.id)!
    const at = f.startedAt!
    const start = f.runs[0]!.begun
    const inMinute = byMinute.get(at) ?? []
    // The start's own click (the block it ended in the foreground) is not „before” it.
    const after = inMinute.filter((e) => compareOrder(orderOf(e), start) >= 0 || sameClick(e, start))
    // Folded again without them and without the block's own events from its start on – the start, a correction of it
    // written later (`block.fix`, whatever minute) and what came after; it is the block starting at the minute
    // (`starting`). What it had before (parked, cancelled, confirmed in advance) stays.
    const drop = new Set(after)
    const own = (e: AnyEvent) => (e as { block?: unknown }).block === b.id && compareOrder(orderOf(e), start) >= 0
    const seen = after.length < inMinute.length ? foldFacts(g, events.filter((e) => !drop.has(e) && !own(e)), undefined, behindIn(ctx)) : null
    if (seen) addedAsPlanned(seen, blocks, ctx.plan)
    const view = seen ? viewAt(seen, at + 1) : viewAt(facts, at)
    return { id: b.id, at, view, fc: forecast({ blocks, view, m: at, mode: 'window', transitionBufferMin: settingsAt(at).settings.transitionBufferMin, typicalMin: c.typical }) }
  })
  for (let pass = 0; pass < 3; pass++) {
    let changed = false
    for (const { id, at, view, fc } of startViews) {
      if (projects.has(id)) continue
      const before = new Uint32Array(actual)
      for (let k = at; k < cap; k++) before[k] = 0
      if (workEnds(c, view, before, at, fc, projects, id).length) {
        projects.add(id)
        changed = true
      }
    }
    if (!changed) break
    paintActual()
  }

  const firstWorkStart = (() => {
    for (let k = 0; k < now; k++) if (actual[k]! & F_END) return k
    return null
  })()

  // Boundary and maximum at m (spec „Granica i koniec pracy”).
  const maxAt = (m: number, view: DayFacts, fc: Forecast): number => {
    const { settings, params, dayType } = settingsAt(m)
    // A change of type fixes the maximum from its instant (the new type's, moved by the blocks it kept – spec „Zmiana typu
    // w trakcie dnia”); exceptions made after it move that one.
    const fixed = [...view.snapshots].reverse().find((s) => s.reason === 'type' && s.max != null)
    // The day's template may set its own maximum (spec „Typy dni i szablony”): a change „od dziś” keeps it (a snapshot
    // written before 0.16.0 does not say – a maximum other than its type's is the template's).
    const fromTemplate = snapshot.maxFromTemplate ?? snapshot.maxMin !== snapshot.settings.dayTypes[snapshot.dayType].maxMin
    const templateMax = fromTemplate ? snapshot.maxMin : null
    const base = fixed ? fixed.max! : idxOfLogical(g, m > 0 && view.snapshots.length ? (templateMax ?? params.maxMin) : snapshot.maxMin)
    const extra = Math.min(settings.exceptionMaxMin, view.exceptions.filter((x) => !fixed || x.at >= fixed.at).reduce((s, x) => s + x.minutes, 0))
    let max = base + extra
    const buffer = settings.boundaryBufferMin
    // A fixed block of the plan of lectures or a „zjazd” ending after the maximum moves it to its end plus the buffer.
    for (const b of blocks) {
      if (!b.lectureOrCommute || !b.fixed || b.rules.keepsRegen) continue
      const span = plannedSpan(b, byId)
      if (span && span.end > max) max = Math.max(max, span.end + buffer)
    }
    // A session of the layer on a day that by default has none moves it to the session's end (with blocks anchored to it).
    const layer = (settings.dayTypes[dayType as keyof RulesSettings['dayTypes']] ?? snapshot.settings.dayTypes[snapshot.dayType]).sessions[weekday(ctx.date) - 1]
    if (layer === 'no') {
      for (const p of fc.placed) {
        if (p.block.origin !== 'session') continue
        let end = p.block.start != null ? p.block.start + p.block.durationMin : p.to
        for (const q of fc.placed) if (q.block.anchor === p.block.id) end = Math.max(end, q.to)
        max = Math.max(max, end + buffer)
      }
    }
    return max
  }
  /** The end of the last work block, by the window forecast and the past (index). */
  const lastWorkEnd = (m: number, flags: Uint32Array, fc: Forecast): number | null => {
    let last: number | null = null
    for (let k = 0; k < m; k++) if (flags[k]! & F_END) last = k + 1
    for (const p of fc.placed) {
      if (!isBoundaryWork(p.block) || p.to <= m || projects.has(p.block.id)) continue
      last = Math.max(last ?? 0, p.to)
    }
    return last
  }
  /** How much earlier the proposal is now (D587 – the boundary's card says it): set by the count of minute `now`. */
  let worseNow = 0
  const proposalAt = (m: number, view: DayFacts, flags: Uint32Array, fcW: Forecast): number | null => {
    // Waiting blocks that expired unstarted keep their place in the proposal (they do not change the boundary).
    const worked = lastWorkEnd(m, flags, fcW)
    const waited = expiredWaitEnd(c, view, m)
    const end = worked == null ? waited : waited == null ? worked : Math.max(worked, waited)
    if (end == null) return null
    const p = Math.min(maxAt(m, view, fcW), end + settingsAt(m).settings.boundaryBufferMin)
    // „Gorszy dzień” (D587): in its period earlier – never before its click (a minute before it, or after its „Cofnij”, keeps its own).
    if (!c.worse.length) return p
    const shifted = worseAt(c.worse, p, m)
    if (m === now) worseNow = p - shifted
    return shifted
  }
  // The approval: the last one written (not undone after it), else on its own at the start of the first work block (D490,
  // T1149): a minute whose work is only a block away from the computer the app began by itself (a commute while you slept)
  // does not approve it – a commute or classes you started do, as before (a day of stationary classes approves itself).
  const approvalStart = (() => {
    if (firstWorkStart == null) return null
    // Begun by the app: a block away from the computer (`awayStart`) and the rest of a group it began (`groupStart`, T1260; a block beside it at its
    // hour – `besideStart`, D970) – the latter wherever it is, the app began it while you were away.
    // T6012 (review r1 #11): one begun by „Zaczyna i kończy się sam” (`autoStart`, D1041) away from the computer too.
    const begunByItself = new Set(facts.autos.filter((a) => a.k === 'block.start' && (a.rule === 'awayStart' || a.rule === SELF_START_RULE) && a.block).map((a) => a.block!))
    const groupBegun = new Set(facts.autos.filter((a) => a.k === 'block.start' && (a.rule === 'groupStart' || a.rule === 'besideStart') && a.block).map((a) => a.block!))
    const atComputer = new Uint8Array(now)
    const away = new Uint8Array(now)
    for (const b of blocks) {
      const f = facts.blocks.get(b.id)
      if (!b.isWork || !f?.runs.length) continue
      const mark = (begunByItself.has(b.id) && placeOf(b.rules, b.variantId) === 'away') || groupBegun.has(b.id) ? away : atComputer
      for (const r of f.runs) for (let k = Math.max(0, r.from); k < Math.min(r.to === OPEN ? now : r.to, now); k++) mark[k] = 1
    }
    for (let k = firstWorkStart; k < now; k++) if (actual[k]! & F_END && !(away[k] && !atComputer[k])) return k
    return null
  })()
  let implicit: { at: number; boundary: number } | null = null
  if (approvalStart != null && !facts.approvals.some((a) => a.at <= approvalStart)) {
    const view = viewAt(facts, approvalStart)
    const fcW = forecast({ blocks, view, m: approvalStart, mode: 'window', transitionBufferMin: settingsAt(approvalStart).settings.transitionBufferMin, typicalMin: c.typical })
    const p = proposalAt(approvalStart, view, actual, fcW)
    if (p != null) implicit = { at: approvalStart, boundary: p }
  }
  type InForce = { boundary: number; at: number; auto: boolean }
  /**
   * The approval in force at minute m, or none – `reopened` when „Cofnij” opened one written (or the day's own) before
   * m: its minutes count by the proposal in force then (spec), not as „in the boundary” (A1-15).
   */
  const approvalSlow = (m: number): { approval: InForce | null; reopened: boolean } => {
    let found: DayFacts['approvals'][number] | null = null
    for (const a of facts.approvals) if (a.at < m || (a.at === 0 && m === 0)) found = a
    const undone = found?.undoneAt != null && found.undoneAt < m
    if (found && !undone) return { approval: { boundary: found.boundary, at: found.at, auto: found.auto }, reopened: false }
    const undoneBefore = facts.undos.some((u) => u < m)
    const ownBefore = implicit != null && implicit.at <= m
    if (!found && ownBefore && !undoneBefore) return { approval: { boundary: implicit!.boundary, at: implicit!.at, auto: true }, reopened: false }
    return { approval: null, reopened: undone || (undoneBefore && ownBefore) }
  }
  // The approval in force at every minute, once (it is read per minute of regeneration).
  const approvals: Array<InForce | null> = new Array(cap + 2)
  const reopenedAt = new Uint8Array(cap + 2)
  for (let k = 0; k < cap + 2; k++) {
    const a = approvalSlow(k)
    approvals[k] = a.approval
    reopenedAt[k] = a.reopened ? 1 : 0
  }
  const approvedAt = (m: number) => approvals[Math.max(0, Math.min(cap + 1, m))] ?? null

  // The classification of minutes, done in order: every minute by the values in force when it began.
  const minutes = new Map<number, MinuteInfo>()
  const segmentFor = recordedSegments(c, facts)
  let ext = 0
  let overrun = 0
  let shift = 0
  let overLimit = 0
  const shiftLimit = (m: number) => {
    const { settings } = settingsAt(m)
    const base = baseBedtime(m)
    const latest = idxOfLogical(g, 27 * 60 + 59)
    return Math.max(0, Math.min(settings.bedtimeShiftMaxMin, latest - base))
  }
  const bedtimeOf = (settings: RulesSettings, params: DayTypeParams) => Math.min(idxOfLogical(g, params.bedtimeMin), c.nextWake - settings.targetSleepMin)
  const baseBedtime = (m: number): number => {
    // The day's snapshot, then each later one in force at m: a change that shortens tonight (a type, settings „od dziś”)
    // never puts the bedtime before its own instant (nor later than it was); one that does not shorten it changes
    // nothing of that rule – a bedtime already passed stays where it was.
    let base = bedtimeOf(snapshot.settings, snapshot.settings.dayTypes[snapshot.dayType])
    for (const s of facts.snapshots) {
      if (!(s.at < m || (m === 0 && s.at <= 0))) break
      const next = bedtimeOf(s.settings, s.settings.dayTypes[s.dayType] ?? snapshot.settings.dayTypes[snapshot.dayType])
      base = next < base ? Math.max(next, Math.min(base, s.at)) : next
    }
    return base
  }

  // Time to explain (E6): known once the projects are; its end at the effective bedtime with the moves the leader wrote.
  const silentEnds = [...facts.blocks.values()].some((f) => f.endRule != null && EXPLAIN_END_RULES.includes(f.endRule))
  const activity: Activity | null = silentEnds ? activityOf(events, g.start, ctx.now) : null
  const recordedShift = (k: number): number => {
    let s = 0
    for (let x = 0; x < Math.min(k, now); x++) {
      const seg = segmentFor(x)
      if (seg?.cls === 'empty' && seg.upfront) s++
    }
    return Math.min(s, shiftLimit(k))
  }
  const explains = activity ? explainsOf({ grid: g, facts, blocks, projects, events, activity, now, bedtime: (k) => baseBedtime(k) + recordedShift(k) }) : []
  // `actual` holds every answer; `known` is the day as it was known at the minute the loop below judges – an answer
  // counts from the minute after it (T413), so it never makes the hard end pass back in time (D262).
  const plain = actual.slice()
  paintExplains(c, actual, plain, explains, now, Number.POSITIVE_INFINITY)
  const known = plain.slice()
  paintExplains(c, known, plain, explains, now, -1)
  const pendingAnswers = explains.filter((x) => x.answer).sort((a, b) => a.answer!.at - b.answer!.at)
  const hadInput = (k: number): boolean => !activity || !activity.idle.some((i) => i.from <= atOf(g, k) && i.to >= atOf(g, k + 1))

  // State of the day at the start of minute m (what the leader would have shown then).
  const evaluate = (m: number, bedtimeShift: number, simulateShifts: boolean, inclusive = false, flags: Uint32Array = actual) =>
    evaluateAt(
      c,
      m,
      now,
      flags,
      projects,
      {
        approvedAt: (k) => approvedAt(inclusive && k === m ? k + 1 : k),
        proposalAt,
        maxAt,
        baseBedtime,
        shiftLimit,
        bedtimeShift,
        extBefore: ext,
        simulateShifts
      },
      inclusive
    )

  let passed: number | null = facts.hardEndPass?.at ?? null
  let message = false
  /** The hard end reached in time to explain after a project without input: it passes at the next input in it. */
  let atInput = false
  /** Nothing was missing of the minimum when the hard end passed: no message, no notice of a project running on. */
  let passQuiet = false
  const hardEndCheckFrom = Math.max(0, Math.min(c.wake, firstWorkStart ?? c.wake))
  let nextHardCheck = hardEndCheckFrom
  // Minutes from which the view changes: the minute after each event that is not only presence (T413).
  const eventMinutes = [...new Set(events.filter((e) => !isPassive(e)).map((e) => idxOf(g, eventAt(e)) + 1))].sort((a, b) => a - b)
  const nextEventFrom = (k: number): number => {
    for (const e of eventMinutes) if (e > k) return e
    return OPEN
  }
  const requestStarts = new Map<number, typeof facts.requests>()
  for (const r of facts.requests) if (r.hardEndAt == null) requestStarts.set(r.from, [...(requestStarts.get(r.from) ?? []), r])
  for (let k = 0; k < now; k++) {
    // Answers to times to explain given before this minute are known from it on.
    while (pendingAnswers.length && pendingAnswers[0]!.answer!.at < k) paintExplain(c, known, plain, pendingAnswers.shift()!, now, true)
    const f = actual[k]!
    const fk = known[k]!
    const classifiable = (f & F_EXT) !== 0
    let ev: ReturnType<typeof evaluate> | null = null
    // A request without the hard end written at its start gets the one in force then (T82: requests are classified once).
    const starting = requestStarts.get(k)
    if (starting) {
      const at = evaluate(k, shift, true, false, known)
      const he = passed != null ? passed : at.hardEnd.at
      for (const r of starting) r.hardEndAt = g.start + he * 60_000
    }
    if (classifiable) {
      const seg = segmentFor(k)
      let info: MinuteInfo
      if (seg) info = { cls: seg.cls, upfront: seg.upfront, recorded: true }
      else {
        const appr = approvedAt(k)
        // Before the approved boundary, or with none and none undone: „in” without evaluating the minute (T414). An
        // approval undone leaves the boundary open – the proposal in force then decides, so work past the maximum is
        // still an overrun (A1-15).
        if (appr ? k < appr.boundary : !reopenedAt[k]) info = { cls: 'in', upfront: (f & F_UPFRONT) !== 0, recorded: false }
        else {
          ev = evaluate(k, shift, false, false, known)
          const boundary = appr ? appr.boundary : ev.proposal
          if (boundary == null || k < boundary) info = { cls: 'in', upfront: (f & F_UPFRONT) !== 0, recorded: false }
          else {
            const empty = ev.pool.min <= 0
            const pastMax = k >= ev.max
            info = { cls: empty ? 'empty' : pastMax ? 'max' : 'after', upfront: (f & F_UPFRONT) !== 0, recorded: false }
          }
        }
      }
      minutes.set(k, info)
      if (info.cls !== 'in') ext++
      if (info.cls === 'max' || info.cls === 'empty') overrun++
      if (info.cls === 'empty' && info.upfront) {
        if (shift < shiftLimit(k)) shift++
        else overLimit++
      }
    }
    // The hard end passes when the clock reaches it and no rest and no request goes on or begins in that minute; time to
    // explain after a work block moves it like rest (D255, D262). In time to explain after a project it passes at the
    // first input from the minute it would have passed (D250): a gap in input only puts it off.
    const explainProject = (fk & F_EXPLAIN) !== 0 && (fk & (F_TENT_REST | F_END | F_PROJECT)) === 0
    // Passed as the leader wrote it: its message as the day was known in that minute.
    // No message when the missing part of the minimum was 0 (spec „Twardy koniec projektów”); `passQuiet` is the same at
    // the pass for the notice of a project that runs on after it.
    if (facts.hardEndPass?.at === k) {
      // As the leader wrote it at the pass; a log without it (older) is counted again.
      passQuiet = facts.hardEndPass.quiet ?? evaluate(k, shift, true, false, known).hardEnd.nothingMissing === true
      message = ((fk & F_PROJECT) !== 0 || explainProject) && !passQuiet
    }
    if (passed == null && atInput) {
      if (explainProject && !(fk & F_REQUEST)) {
        if (hadInput(k)) {
          passed = k
          // Counted in the minute it passes, not in the one the hard end began to wait (answers and minutes came meanwhile).
          passQuiet = evaluate(k, shift, true, false, known).hardEnd.nothingMissing === true
          message = !passQuiet
        }
        nextHardCheck = k + 1
      } else atInput = false
    }
    if (passed == null && !atInput && k >= nextHardCheck) {
      ev = evaluate(k, shift, true, false, known)
      if (!ev.hardEnd.unreachable && k >= ev.hardEnd.at) {
        const rest = (fk & (F_REGEN | F_DISC | F_TENT_REST)) !== 0 || (fk & F_BLOCK) === 0
        if (!rest && !(fk & F_REQUEST)) {
          if (explainProject && !hadInput(k)) {
            atInput = true
          } else {
            passed = k
            passQuiet = ev.hardEnd.nothingMissing === true
            message = ((fk & F_PROJECT) !== 0 || explainProject) && !passQuiet
          }
        }
        nextHardCheck = k + 1
      } else {
        // Until the hard end (while it is unreachable: ever) nothing can make it pass unless an event comes or the day
        // departs from the forecast made now – the next minute worth a look (T414).
        let j = ev.hardEnd.unreachable ? now : Math.min(ev.hardEnd.at, now)
        j = Math.min(j, nextEventFrom(k))
        if (pendingAnswers.length) j = Math.min(j, pendingAnswers[0]!.answer!.at + 1)
        // Time to explain is never in the forecast, yet before the hard end judged now it cannot make it come sooner (it
        // only adds to what was collected, or nothing): its minutes are compared without it – a planned block that did not
        // start in it still departs from the forecast.
        for (let x = k; x < j; x++) {
          const kx = known[x]!
          if (((kx & (F_EXPLAIN | F_FREE_REST) ? plain[x]! : kx) ^ ev.flags[x]!) & SAME_MASK) {
            j = x
            break
          }
        }
        nextHardCheck = Math.max(k + 1, j)
      }
    }
  }

  worseNow = 0
  const fin = evaluate(now, shift, true, true)
  // The proposal of now as `fin` counted it: how much earlier it is on a worse day (0 – not at all).
  const worseMin = fin.proposal == null ? 0 : worseNow
  let explainMin = 0
  for (const x of explains) if (!x.answer) explainMin += explainMinutes(x, now)
  let budget = 0
  let projectsMin = 0
  for (let k = 0; k < now; k++) {
    if (actual[k]! & F_BUDGET) budget++
    if (actual[k]! & F_PROJECT) projectsMin++
  }
  const { settings, params, dayType } = settingsAt(now)
  const effective = baseBedtime(now) + shift
  const hardPassed = passed != null
  const warnings: string[] = []
  if (fin.hardEnd.unreachable) warnings.push('minimum regeneracji nie mieści się przed porą snu')
  if (fin.forecastWorkEnd != null && fin.forecastWorkEnd > fin.max) warnings.push('praca kończy się po maksimum')
  if (!fin.hardEnd.unreachable && fin.forecastWorkEnd != null && fin.hardEnd.at < fin.forecastWorkEnd) warnings.push('twardy koniec przed końcem pracy')
  if (budget + fin.forecastBudgetMin > fin.budgetMin) warnings.push('budżet pracy przekroczony')
  return {
    grid: g,
    now,
    blocks,
    facts,
    settings,
    params,
    dayType,
    wake: c.wake,
    firstWorkStart,
    boundary: { proposal: fin.proposal, approved: fin.approved?.boundary ?? null, approvedAt: fin.approved?.at ?? null, auto: fin.approved?.auto ?? false, max: fin.max, ...(worseMin > 0 ? { worseMin } : {}) },
    ends: fin.ends,
    firstEnd: fin.ends[0]?.at ?? (fin.noWork ? c.wake : null),
    workEnd: fin.workEnd,
    noWorkDay: fin.noWork,
    minutes,
    budgetUsedMin: budget,
    budget: { limitMin: fin.budgetMin, forecastMin: fin.forecastBudgetMin },
    extensionMin: ext,
    overrunMin: overrun,
    projectsMin,
    asProject: [...projects],
    regen: { totalMin: fin.regenTotal, towardMinMin: fin.towardMin, requiredMin: fin.required, justifiedRequestMin: fin.justified, missingMin: Math.max(0, fin.required - fin.towardMin), explainMin, forecastMin: fin.towardForecast },
    justifiedBy: fin.justifiedBy,
    explains,
    bedtime: { base: baseBedtime(now), shiftMin: shift, overLimitMin: overLimit, effective, forecast: fin.bedtimeForecast },
    hardEnd: { at: hardPassed ? passed! : fin.hardEnd.at, unreachable: !hardPassed && fin.hardEnd.unreachable, passed, message, nothingMissing: hardPassed && passQuiet },
    pool: hardPassed ? { min: 0, byLimit: fin.pool.byLimit, byTime: 0, empty: true } : { ...fin.pool, empty: fin.pool.min <= 0 },
    forecast: fin.forecast,
    forecastWorkEnd: fin.forecastWorkEnd,
    lastWorkForecast: fin.lastWorkForecast,
    rest: fin.rest,
    rewardRest: fin.rewardRest,
    warnings
  }
}

/**
 * The segments the leader writes now (spec „Klasyfikację minut zapisuje komputer prowadzący”): minutes of work in
 * [from, to) not yet written, joined while their class and confirmation stay the same, each with the state of knowledge
 * the computation had (the last event of each computer). Instants, ready for 'minutes' events.
 */
export function newSegments(state: DayState, from: number, to: number): Array<{ from: number; to: number; cls: MinuteClass; upfront: boolean; know: Record<string, number> }> {
  const out: Array<{ from: number; to: number; cls: MinuteClass; upfront: boolean; know: Record<string, number> }> = []
  const at = (idx: number) => state.grid.start + idx * 60_000
  let open: { from: number; to: number; cls: MinuteClass; upfront: boolean } | null = null
  const close = () => {
    if (open) out.push({ from: at(open.from), to: at(open.to), cls: open.cls, upfront: open.upfront, know: { ...state.facts.know } })
    open = null
  }
  for (let k = Math.max(0, idxOf(state.grid, from)); k < Math.min(state.now, idxOf(state.grid, to)); k++) {
    const info = state.minutes.get(k)
    if (!info || info.recorded) {
      close()
      continue
    }
    if (open && open.to === k && open.cls === info.cls && open.upfront === info.upfront) open.to = k + 1
    else {
      close()
      open = { from: k, to: k + 1, cls: info.cls, upfront: info.upfront }
    }
  }
  close()
  return out
}

/** Valid segments of the leader for a minute: newest rules first, then the widest knowledge; stale ones never. */
function recordedSegments(c: Ctx, facts: DayFacts): (k: number) => Segment | null {
  if (!facts.segments.length) return () => null
  // A segment is stale when the log holds a timer event of a computer, from before its end, it did not know.
  const late = c.events.filter((e) => isKnown(e) && !isPassive(e))
  const fresh = facts.segments.filter((s) => !late.some((e) => (e.n > (s.know[e.c] ?? -1)) && idxOf(c.g, eventAt(e)) < s.to))
  const covers = (a: Segment, b: Segment) => Object.entries(b.know).every(([cid, n]) => (a.know[cid] ?? -1) >= n)
  return (k) => {
    let best: Segment | null = null
    for (const s of fresh) {
      if (k < s.from || k >= s.to) continue
      if (!best || s.v > best.v || (s.v === best.v && covers(s, best) && !covers(best, s)) || (s.v === best.v && covers(s, best) === covers(best, s) && s.l < best.l)) best = s
    }
    return best
  }
}

interface EvalDeps {
  approvedAt: (m: number) => { boundary: number; at: number; auto: boolean } | null
  proposalAt: (m: number, view: DayFacts, flags: Uint32Array, fcW: Forecast) => number | null
  maxAt: (m: number, view: DayFacts, fc: Forecast) => number
  baseBedtime: (m: number) => number
  shiftLimit: (m: number) => number
  /** Minutes the bedtime has moved by minutes before m. */
  bedtimeShift: number
  extBefore: number
  /** Add the moves of minutes already confirmed for later (the bedtime's forecast, spec „Twardy koniec”). */
  simulateShifts: boolean
}

interface Evaluation {
  max: number
  proposal: number | null
  approved: { boundary: number; at: number; auto: boolean } | null
  ends: WorkEnd[]
  workEnd: number | null
  noWork: boolean
  forecastWorkEnd: number | null
  lastWorkForecast: number | null
  regenTotal: number
  towardMin: number
  /** Toward the minimum up to the bedtime: the past and the forecast. */
  towardForecast: number
  required: number
  justified: number
  justifiedBy: Record<string, number>
  bedtimeForecast: number
  hardEnd: HardEnd
  pool: { min: number; byLimit: number; byTime: number }
  forecast: Placed[]
  budgetMin: number
  forecastBudgetMin: number
  /** The minutes as evaluated: the past before m, the forecast from m. */
  flags: Uint32Array
  /** Regeneration per minute (REST_*). */
  rest: Uint8Array
  rewardRest: Uint8Array
}

/**
 * The day at the start of minute m: the past before m with the forecast from m. `inclusive`: with the events of minute m
 * itself (the state shown now, right after a click).
 */
function evaluateAt(c: Ctx, m: number, now: number, actual: Uint32Array, projects: ReadonlySet<string>, d: EvalDeps, inclusive = false): Evaluation {
  const { g, cap } = c
  const { settings, params } = c.settingsAt(inclusive ? m + 1 : m)
  const view = viewAt(c.facts, inclusive ? m + 1 : m)
  const fcW = forecast({ blocks: c.blocks, view, m, mode: 'window', transitionBufferMin: settings.transitionBufferMin, typicalMin: c.typical })
  const fcT = forecast({ blocks: c.blocks, view, m, mode: 'typical', transitionBufferMin: settings.transitionBufferMin, typicalMin: c.typical })

  // The combined minutes: the past as it happened, the forecast from m.
  const flags = new Uint32Array(cap)
  flags.set(actual.subarray(0, Math.min(m, now)))
  const spans: Span[] = underRunning(fcT.placed, m, cap)
  // In the forecast a block of „po końcu pracy jak projekt” is work unless it has the mark „po pracy” (D209) – the marked
  // ones are already counted as projects; one begun after an end of work became a project at its start.
  const fcProjects = projects
  const workEndForecast = (() => {
    let last: number | null = null
    for (let k = 0; k < m; k++) if (flags[k]! & F_END) last = k + 1
    for (const p of fcT.placed) if (isBoundaryWork(p.block) && !fcProjects.has(p.block.id) && p.to > m) last = Math.max(last ?? 0, p.to)
    return last
  })()
  paint(flags, m, cap, spans, fcProjects, F_FORECAST)
  // Requests of the past; a running one is ended now in the forecast (spec „Biegnąca prośba … kończona teraz”) – an urgent
  // one runs to its estimate (spec „pilne: … prognoza … znane od razu”), as the forecast places the blocks after it.
  paintRequests(c, flags, view, m)
  for (const r of view.requests) if (r.to === OPEN && r.mode === 'urgent' && r.estimateMin != null) for (let k = m; k < Math.min(r.from + r.estimateMin, cap); k++) flags[k]! |= F_REQUEST | F_BLOCK | F_FORECAST
  paintUpfront(c, flags, view, spans, m, cap)

  const ends = workEnds(c, view, flags, m, fcW, fcProjects, null, (t) => d.approvedAt(t + 1)?.boundary ?? OPEN)
  // No other work (past nor forecast) and the waiting blocks expired unstarted: their planned
  // end is the first end of work until the ritual (spec „Pierwszy koniec pracy”).
  if (!ends.length) {
    let anyEnd = false
    for (let k = 0; k < cap && !anyEnd; k++) if (flags[k]! & F_END) anyEnd = true
    const waited = anyEnd ? null : expiredWaitEnd(c, view, m)
    if (waited != null) ends.push({ at: waited, confirmed: false })
  }
  // A block parked or cancelled before it began is no work of the plan any more (a change of type, „Koniec pracy”).
  const gone = (id: string) => {
    const f = view.blocks.get(id)
    return f != null && f.startedAt == null && (f.parkedAt != null || f.cancelledAt != null)
  }
  const anyWork = c.blocks.some((b) => isBoundaryWork(b) && ((b.inPlan && !gone(b.id)) || view.blocks.get(b.id)?.startedAt != null)) || (() => {
    for (let k = 0; k < m; k++) if (flags[k]! & F_END) return true
    return false
  })()
  const noWork = !anyWork
  const firstWork = (() => {
    for (let k = 0; k < cap; k++) if (flags[k]! & F_END) return k
    return null
  })()

  // After an end of work (and until work comes back) time without a block is regeneration; in a day without work from
  // the wake time; a day planned without work keeps the time before an added work block as regeneration.
  const after = new Uint8Array(cap)
  {
    const endSet = new Set(ends.map((e) => e.at))
    let state = noWork ? 1 : 0
    const projectedEnd = workEndForecast != null && workEndForecast >= m && !ends.some((e) => e.at >= workEndForecast) ? workEndForecast : null
    for (let k = 0; k < cap; k++) {
      if (k < c.wake) {
        after[k] = 0
        continue
      }
      if (c.noWorkPlanned && firstWork != null && k < firstWork) {
        after[k] = 1
        continue
      }
      if (endSet.has(k) || (projectedEnd != null && k === projectedEnd)) state = 1
      if (flags[k]! & F_END) state = 0
      after[k] = state
    }
  }

  // Regeneration per minute; gaps of 30 min between blocks before the end of work.
  const regen = new Uint8Array(cap)
  {
    let k = 0
    let seenBlock = false
    // A buffer of decompression (T2452) is time without a block for the gap of 30 min, its own minutes no regeneration.
    const free = (f: number) => !(f & (F_BLOCK | F_DISC)) || onlyBuffer(f)
    while (k < cap) {
      const f = flags[k]!
      if (!free(f)) {
        if (f & F_BLOCK) seenBlock = true
        if (!(f & F_REQUEST) && (f & F_DISC || f & F_REGEN) && !(f & F_DECOMP)) regen[k] = f & F_DISC ? REST_DISCONNECT : REST_BLOCK
        k++
        continue
      }
      // A stretch of time without a block.
      let z = k
      while (z < cap && free(flags[z]!)) z++
      const between = seenBlock && z < cap
      for (let j = k; j < z; j++) {
        if (j < c.wake || flags[j]! & F_DECOMP) continue
        if (after[j] || (between && z - k >= 30) || flags[j]! & F_FREE_REST) regen[j] = REST_FREE
      }
      k = z
    }
  }

  // Justified requests (spec „Wymagane minimum”): begun at the hard end in force at their start or later, in time that
  // would be regeneration, or breaking a regeneration block or „Odcinam się”; split at the hard end.
  let justified = 0
  const justifiedBy: Record<string, number> = {}
  for (const r of view.requests) {
    const to = Math.min(r.to === OPEN ? m : r.to, m)
    const he = r.hardEndAt != null ? idxOf(g, r.hardEndAt) : null
    for (let k = r.from; k < to; k++) {
      const f = flags[k]!
      // A buffer of decompression broken is no regeneration broken (T2452: it counts to no minimum).
      const before = r.from > 0 ? flags[r.from - 1]! : 0
      const broke = (f & F_DISC) !== 0 || ((before & F_REGEN) !== 0 && !(before & F_DECOMP) && !(f & (F_END | F_PROJECT)))
      const wouldRest = after[k] === 1 && !(f & (F_END | F_PROJECT | F_LIFE))
      if (broke || (he != null && k >= he && wouldRest)) {
        justified++
        justifiedBy[r.id] = (justifiedBy[r.id] ?? 0) + 1
      }
    }
  }
  // A switch to a regeneration day fixes the minimum it asks (counted once at the switch, spec „Zmiana typu”); a later
  // change of type asks its own type's.
  const fixedMin = [...view.snapshots].reverse().find((s) => s.reason === 'type')?.minRegen ?? null
  const required = Math.max(0, (fixedMin ?? params.minRegenMin) - justified)

  // The bedtime: base plus the moves of minutes before m; with `simulateShifts` also of minutes confirmed for later.
  const base = d.baseBedtime(m)
  let bedtime = base + d.bedtimeShift

  // The energy: never changed back in time by an answer to time to explain or a marking of the ritual (spec).
  const rest = new Uint8Array(regen)
  for (let k = 0; k < cap; k++) if (flags[k]! & F_EXPLAIN) rest[k] = 0
  // Time to explain after a work block without an answer: rest for the hard end and the pool (D262); toward the minimum
  // and the reward only as written (D265).
  const tentative = new Uint8Array(regen)
  for (let k = 0; k < cap; k++) if (flags[k]! & F_TENT_REST) tentative[k] = REST_FREE
  // A stretch you marked in the ritual as no rest is none – also in time to explain – from the marking on (T413).
  for (const n of c.facts.notRest) {
    if (n.at >= (inclusive ? m + 1 : m)) continue
    for (let k = Math.max(0, n.from); k < Math.min(cap, n.to); k++) regen[k] = tentative[k] = 0
  }
  const strict = c.asWritten ? tentative : regen

  // Toward the minimum: regeneration before the later of the first end of work and the boundary approved in that minute
  // counts at most a third of the minimum (D208, D218) – of the minimum in force in its own minute (after a change of type,
  // by the snapshot of that regeneration); the forecast by the values of now.
  const firstEnd = ends[0]?.at ?? (noWork ? c.wake : workEndForecast)
  const thirdNow = Math.floor((fixedMin ?? params.minRegenMin) / 3)
  const towardMinArr = (until: number, src: Uint8Array = tentative) => {
    const arr = new Uint8Array(cap)
    let pre = 0
    for (let k = 0; k < Math.min(until, cap); k++) {
      if (!src[k]) continue
      const appr = k < m ? d.approvedAt(k) : d.approvedAt(m)
      const capPoint = Math.max(firstEnd ?? OPEN, appr?.boundary ?? Number.NEGATIVE_INFINITY)
      if (k < capPoint && !noWork) {
        if (pre < (k < m ? c.regenThird[k]! : thirdNow)) {
          pre++
          arr[k] = 1
        }
      } else arr[k] = 1
    }
    return arr
  }

  const appr = d.approvedAt(m)
  const max = d.maxAt(m, view, fcW)
  const proposal = d.proposalAt(m, view, flags, fcW)

  // The end of work in force at m: the last valid end, unless work came back after it.
  const lastEnd = ends.at(-1)?.at ?? null
  let workEndNow: number | null = null
  if (noWork) workEndNow = c.wake
  else if (lastEnd != null) {
    let back = false
    for (let k = lastEnd; k < m; k++) if (flags[k]! & F_END) back = true
    if (!back) workEndNow = lastEnd
  }

  /**
   * The hard end seen from minute `at` (spec „Twardy koniec projektów”): going back from the bedtime, the latest
   * instant after which enough regeneration is left for the missing part of the minimum; none from `at` on: unreachable.
   */
  const hardEndWith = (bt: number, toward: Uint8Array, at: number): HardEnd => {
    let collected = 0
    for (let k = 0; k < Math.min(at, bt); k++) collected += toward[k]!
    const missing = required - collected
    if (missing <= 0) return { at: bt, unreachable: false, nothingMissing: true }
    let sum = 0
    for (let j = Math.min(bt, cap) - 1; j >= at; j--) {
      sum += toward[j]!
      if (sum >= missing) return { at: j, unreachable: false }
    }
    return { at, unreachable: true }
  }

  /**
   * The pool (spec „Pula projektów”): the smaller of the daily limit less the extension and the projects so far, and the
   * time from now (not before the end of work) to the hard end less what the plan holds in it besides projects.
   */
  const poolWith = (bt: number, toward: Uint8Array, at: number, extBefore: number, projectsBefore: number): { min: number; byLimit: number; byTime: number; hardEnd: HardEnd } => {
    const he = hardEndWith(bt, toward, at)
    const byLimit = params.projectLimitMin - extBefore - projectsBefore
    let byTime = 0
    if (!he.unreachable) {
      const fromIdx = Math.max(at, workEndNow ?? workEndForecast ?? at)
      for (let k = fromIdx; k < he.at; k++) if (!(flags[k]! & (F_LIFE | F_REGEN | F_BUDGET | F_EXT | F_REQUEST | F_END))) byTime++
    }
    return { min: Math.min(byLimit, byTime), byLimit, byTime, hardEnd: he }
  }

  let projectsBefore = 0
  for (let k = 0; k < m; k++) if (flags[k]! & F_PROJECT) projectsBefore++

  // The bedtime's forecast: minutes of work confirmed in advance after the boundary, in turn, each moving it when the
  // pool at its start (with the moves before it) is empty.
  let bedtimeForecast = bedtime
  let toward = towardMinArr(bedtime)
  if (d.simulateShifts && appr) {
    let extF = d.extBefore
    let projF = projectsBefore
    let moved = d.bedtimeShift
    const limit = d.shiftLimit(m)
    for (let k = m; k < cap && k < bedtimeForecast + 1; k++) {
      const f = flags[k]!
      if (f & F_PROJECT) projF++
      if (!(f & F_EXT) || k < appr.boundary) continue
      if (f & F_UPFRONT && moved < limit) {
        const p = poolWith(bedtimeForecast, toward, k, extF, projF)
        if (p.min <= 0) {
          moved++
          bedtimeForecast = base + moved
          toward = towardMinArr(bedtimeForecast)
        }
      }
      extF++
    }
  }
  const pool = poolWith(bedtimeForecast, toward, m, d.extBefore, projectsBefore)

  // The regeneration of the day and toward its minimum: time to explain without an answer is not (yet) regeneration.
  const towardStrict = strict === tentative ? toward : towardMinArr(bedtimeForecast, strict)
  let regenTotal = 0
  let towardMin = 0
  let towardForecast = 0
  for (let k = 0; k < Math.min(cap, bedtimeForecast); k++) {
    towardForecast += towardStrict[k]!
    if (k >= m) continue
    if (strict[k]) regenTotal++
    towardMin += towardStrict[k]!
  }
  let budgetFc = 0
  for (let k = m; k < cap; k++) if (flags[k]! & F_BUDGET) budgetFc++

  return {
    max,
    proposal,
    approved: appr,
    ends,
    workEnd: workEndNow,
    noWork,
    forecastWorkEnd: noWork ? null : (workEndNow ?? workEndForecast),
    lastWorkForecast: noWork ? null : workEndForecast,
    regenTotal,
    towardMin,
    towardForecast,
    required,
    justified,
    justifiedBy,
    bedtimeForecast,
    hardEnd: pool.hardEnd,
    pool: { min: pool.min, byLimit: pool.byLimit, byTime: pool.byTime },
    forecast: fcT.placed,
    budgetMin: c.snapshot.budgetMin,
    forecastBudgetMin: budgetFc,
    flags,
    rest,
    rewardRest: strict
  }
}
