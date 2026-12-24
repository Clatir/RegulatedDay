/**
 * The energy of a day (spec „Model energii”): four pools 0–100 – head, emotions, senses, body (D520) – set by the check-in of
 * symptoms and moved by the costs of the blocks and by the signals. D695, D696 (`WHOLE_COST_FROM`): a block's cost is the cost of the whole
 * block, 1 = 1 point, spent evenly over its minutes whatever its length – the sum of the costs of the blocks is the fall of the pool; only the
 * blocks count (D697 p. 1): a request without a block costs nothing, „Odcinam się” stops the positive costs of the blocks while the
 * regeneration's go on (D702). A day before those rules (and a block begun by an older version) counts as then: a cost an hour, the switches into
 * work and the contact of a request, a request and „Odcinam się” an hour, time without a block as „gra, film”, the sum of the costs running
 * together cut at ±100 an hour.
 * One function for the past and the forecast (spec „Prognoza korzysta z tej samej funkcji”): the past is what the log
 * says ran, from now on the day's forecast stands in, and the regeneration of every minute is the day engine's. The drawing of today alone may
 * count the plan's blocks not begun before now as if they ran by the plan (D641, `assumePlan`) – on the day as if „Potwierdź minione wg planu” had
 * taken those it offers (D665).
 *
 * Exact: a state is kept in whole units of 1/2000, so a block's whole cost C is 2000·C units spread over its minutes in whole units (the last
 * of its minutes takes what is left – the sum is exact), a cost an hour of the old rules k takes 100·k a minute, and a comparison with the
 * reserve never meets a rounding error; only the display rounds, halves up.
 *
 * The check-in and the signals are anchors: a signal carries the exact state before it as its computer knew it, so
 * corrections of times before it never change the state after it; a descent the leader registered stays. A block counts
 * as it began (its start event): a later edit of the plan never changes its past; a change of its cost in the window of its tile
 * (`block.cost`, D501) counts from its minute on (`costChange.ts`). The order of a block's cost (D512): its own, its routine's, its
 * variant's, its category's.
 */
import { POOLS, REGEN_CATEGORY, REQUEST_CATEGORY, costsOf, type CategoryRules, type Costs, type LoggedPools, type Pool, type PoolValues } from '../model/categories'
import { COST_MAX, baseCosts, sameCosts } from '../model/blockCosts'
import { compareEvents, isKnown, REGRADE_FROM_RULES, WHOLE_COST_FROM, writtenWhole, type AnyEvent, type EnergyEvent } from '../model/events'
import { HOURLY_SETTINGS, wholeOfHourly, type RulesSettings } from '../model/settings'
import { leftOutRun, plannedSpan, type BlockInfo } from './blocks'
import { happenedDrafts, happenedEnd } from './happened'
import { costChangesOf, ownAt, routineAt, startCostOf, type CostChange } from './costChange'
import { REST_FREE, computeDay, settingsAtMinute, type DayContext, type DayState } from './day'
import { compareOrder, endShiftOf, type BlockFact, type EventOrder, OPEN } from './facts'
import { fixedEndOf, type Placed } from './forecast'
import { atOrBelowReserve } from './energyCurve'
import { atOf, idxOf, type Grid } from './grid'
import { acceptedCheckin } from './checkin'
import { liveEnergyEvent } from './clickUndo'
import { simEvents } from './sim'
import { dayEnd, logicalDayOf } from '../time/day'
import type { TimerDraft } from './timer'

const UNIT = 2000
/** The state of a pool by the sum of its two answers (spec: 0–4 → 100, 85, 65, 45, 25). */
export const CHECKIN_STATES = [100, 85, 65, 45, 25] as const
/** Constants of the rules (spec „Macierz ustawień”: changed only by the calibration review or new rules). */
const HYSTERESIS = 5
/** Before the whole cost (D695, D696 – a day of the old rules only): a switch into work (head) and a request's contact (emotions). */
const SWITCH_COST = 2
const CONTACT_COST = 2
/**
 * Before the whole cost (a minute of the old rules only): the costs running together, summed, stay within the range of one cost an hour in
 * each pool (in hundredths; ±100 – D568). D696 (7): none since.
 */
const SUM_CAP = COST_MAX * 100

export interface Descent {
  pool: Pool
  /** Index of the minute. */
  at: number
  /** Registered by the leader ('energy.reserve'). */
  recorded: boolean
  /** While the module was off: the bar only changes colour, without a message and the marker (spec). */
  silent: boolean
  /** The first descent of its pool today that is not silent: the only one with a message (spec „najwyżej raz dziennie”). */
  message: boolean
}

/** A one-off cost of the old rules (before D696 p. 6 – a minute before `WHOLE_COST_FROM`): a switch (2 head) or the contact of a request (2 emotions). */
export interface Charge {
  at: number
  kind: 'switch' | 'contact'
  /** The block or request it came with. */
  of: string
}

export interface EnergyState {
  /** A check-in exists; without one energy is „nieznana”: no forecast, reactions nor reward (spec). */
  known: boolean
  /** The module is on now. */
  enabled: boolean
  /** The module was off at some moment of the day: the reward for the reserve does not count either way (spec). */
  offToday: boolean
  /** The first check-in (index). */
  checkinAt: number | null
  /** D1111: it was accepted by itself (`energy.checkinAuto`) – no answer of yours: no reward for the reserve, the card says „przyjęty”. */
  accepted?: true
  /** Now, exact and as shown (rounded, halves up). */
  now: PoolValues | null
  shown: PoolValues | null
  reserve: number
  /** The bar has the colour of the reserve: from a descent until the pool rises above the reserve plus 5. */
  atReserve: Record<Pool, boolean>
  /** Descents up to now, in time order. */
  descents: Descent[]
  /**
   * From now on to the end of the axis, after the bedtime too (D690): the lowest state (N19, D529, N3, N22, „Ułóż” – the same range as the warning)
   * and the first minute at the reserve or below it (D689 – `atOrBelowReserve`) – only a warning.
   */
  forecast: { min: PoolValues; reserveAt: Record<Pool, number | null> } | null
  /**
   * D690, D691: the descents of each pool from now on (the same range as the warning) – a pool at the reserve or below it now: a descent „now”, its
   * block the one that costs the most in it in the minute now; and (also after one „now”) the first minute k > now whose state is at the reserve or
   * below it while the state before it (k − 1) is above it, up to the end of the axis, its block the one that costs the most in that pool in the minute
   * k − 1 (in front or behind; a block of the whole cost – its share of that minute, D696): the rings of the cause (N20) and the place of „Wstaw
   * regenerację tutaj” (N3 – only a descent after now; the one „now” has the reserve's message). `id` null – nothing there costs in it.
   * In time order (a tie – the order of the pools). Counted with the forecast (absent with it). A day gone by entirely (now at its end – T-e3) keeps its
   * history: the first descent of each pool of the day (from the check-in), its block by the same rule; later descents of that day – none.
   */
  drops?: Array<{ pool: Pool; at: number; id: string | null }>
  /** Reactions offer variants – not in the calibration period (spec). */
  variants: boolean
  /** One-off costs so far (the forecast's are only in `series`) – only in the minutes of the old rules (D696 p. 6). */
  charges: Charge[]
  /** The state at the start of every minute of the day (NaN before the check-in): the past and the forecast. */
  series: Record<Pool, Float64Array>
  /**
   * What the curve was counted from: every run of a block – the log's up to now, the forecast's from now (a block paused under a fixed session runs
   * in two) – in minutes of the grid, `bg` behind another block, `forecast` a run still to come (T2571: the cause of a descent is the block that runs);
   * `supposed` – a part of a block of the plan not begun counted at its plan's place (D641, only with `assumePlan`), `plan` – that place.
   */
  runs?: Array<{ id: string; from: number; to: number; bg: boolean; forecast: boolean; supposed?: true; plan?: { from: number; to: number } }>
  /**
   * D641 (only with `assumePlan`): the minutes of the grid where the curve stands on blocks of the plan not begun – where one of them is in front
   * (or behind its group with nothing else in front) and nothing of the log is, or a flexible one planned in the background runs (D647, `full`),
   * from the check-in up to now; in time order, apart. A fixed block planned in the background marks none (its share runs behind what is in front).
   * Absent – none.
   */
  supposed?: Array<{ from: number; to: number }>
  /** Counted with `assumePlan` (D641, D665): today's energy from now on (D688) – `energyNow` takes it as it is. */
  assumedPlan?: true
  warnings: string[]
}

export interface EnergyOptions {
  /** The energy module now (a shared setting that works at once); its changes of the day are 'energy.module' events. */
  moduleOn?: boolean
  /** The calibration period: reactions only inform. */
  calibration?: boolean
  /**
   * D641 – the drawing of the energy only (the lanes of „Dziś”, the strip of today's column, energy live, the lines after a change): a block of the
   * plan not begun whose planned start is before now counts as if it ran by its plan (`supposedOf`), and its part of the forecast goes. Its result is
   * never the day's energy: the leader, the game, the grades, the statistics and the calibration count without it; today from now on (the warning,
   * N3, N22, „Ułóż”, the bar's reserve – D688) with it, through `energyNow`. (A flexible block planned in the background from now on counts always –
   * D652, `backgroundAheadOf`.) D665: on the day as if the blocks „Potwierdź minione wg planu” offers now were confirmed (`drawnEnergy`) – the curve
   * before the click is the curve after it.
   */
  assumePlan?: boolean
}

/**
 * Why a block runs in the background: planned so, sent there (full cost), set aside by a flexible block started over it, or
 * behind as a block of a parallel group (D476: no cost – only the block in front costs).
 */
type BgWhy = 'planned' | 'forced' | 'aside' | 'group' | 'full'

/** What a block is to energy: as its start event says, else as planned. */
interface Kind {
  block: BlockInfo
  cat: string
  variant: string | null
  own: Costs | null
  /** The cost of its routine (D512): from its start (`planned.routineCosts`), not begun – the routine's now; null – none. */
  routine: Costs | null
  /**
   * Its cost changed from a minute on (D501, `block.cost`) and its routine's (D514, `routine.cost` – T1430), in the order they apply;
   * null – none (the cost of its start all along).
   */
  changes: readonly CostChange[] | null
  /** Its own share of the cost in the background (`planned.bgCostPct` of its start, else the plan's) – read only for a start before 1.38.1 (`legacy`). */
  bgPct: number | null
  /**
   * D654: begun by a start of rules before 1.38.1 (`block.start` with `v` < `REGRADE_FROM_RULES`): in the background it costs as then – a flexible one
   * its share (`bgPct` ?? `backgroundCostPct` of the day), a session behind a block in front nothing (D202, T319) – so a day of 1.38.0 keeps its curve.
   * A start of rules 22 is 1.38.1's own (its earlier compilations): the new rules count from the first run of 1.38.1 (D654) – whole cost.
   */
  legacy: boolean
  /**
   * D695, D696, T3340: begun on a day entirely before the whole cost (`wholeRulesDay` false – no real event of the new rules written while it
   * lasted; its start of any rules, also one the new rules wrote after the day's end – „Potwierdź minione” the next morning): it costs its cost an
   * hour to its end (changes of `block.cost` – an hour from their minute), a block of a parallel group behind one of its
   * own group nothing (D476) – so its day keeps its curve.
   * Else (begun since, not begun) – the cost of the whole block, spread over its minutes (`spendWhole`).
   */
  hourly: boolean
  rules: CategoryRules
  flexible: boolean
}

interface Span extends Kind {
  from: number
  to: number
  bg: boolean
  why: BgWhy | null
  /** Back in the foreground from the background at `from`. */
  returned: boolean
  /** Only in the forecast (not begun yet); a block assumed by its plan (`supposed`) too. */
  planned: boolean
  /** A block of the plan not begun, at its plan's place before now (D641, `assumePlan`); `plan` – that place. */
  supposed?: boolean
  plan?: { from: number; to: number }
  /** Begun as a block of a parallel group (D476): the group's first block; in the forecast – the block it stands beside. */
  groupId?: string | null
  /** When its run began among the events (the order of the timer's foreground, T1191). */
  order?: EventOrder
}

const pools = <T>(f: (p: Pool) => T): Record<Pool, T> => ({ head: f('head'), emotions: f('emotions'), senses: f('senses'), body: f('body') })
const clamp = (v: number) => Math.max(0, Math.min(100 * UNIT, v))
export const toUnits = (v: number): number => Math.round(v * UNIT)
/** As shown: whole units, halves up (spec). */
export const shownOf = (units: number): number => Math.floor((units + UNIT / 2) / UNIT)
/** A block of the kind „sesja” (D654: one begun before 1.38.1 costs nothing behind a block in front, as then). */
const isSession = (x: Kind) => x.rules.kind === 'session'
const isRegen = (x: Kind) => x.rules.kind === 'regen'

/**
 * The pools set by the answers of the check-in. A check-in without the body's answers (D521 – an older version's, ≤ 1.26) sets the body as
 * „nie” and „nie” would: 100 (T1522).
 */
export function checkinStates(answers: LoggedPools<readonly [number, number]>): PoolValues {
  return pools((p) => {
    const a = answers[p]
    return a ? CHECKIN_STATES[Math.max(0, Math.min(4, a[0] + a[1]))]! : CHECKIN_STATES[0]
  })
}

/** A way of regeneration of the settings (a variant without costs has the category's); missing: the starting one of 1.39 (only the old rules ask, D697 p. 3). */
export function regenVariant(s: RulesSettings, id: string): Costs {
  const cat = s.categories[REGEN_CATEGORY]
  const v = cat?.variants.find((x) => x.id === id)
  return cat && v ? (v.costs ?? cat.costs) : costsOf(HOURLY_SETTINGS.categories[REGEN_CATEGORY]!, id)
}

/**
 * What a block costs an hour at minute k: its own (changed from a minute on, D501), else its routine's (D512; changed from a minute on, T1430),
 * variant's or category's (`baseCosts`).
 */
function costOf(x: Kind, s: RulesSettings, k: number): Costs {
  if (!x.changes) return x.own ?? baseCosts(s.categories, x.cat, x.variant, x.rules, x.routine)
  return ownAt(x.changes, k, x.own) ?? baseCosts(s.categories, x.cat, x.variant, x.rules, routineAt(x.changes, k, x.routine))
}

/**
 * Among blocks in the foreground at once (minute k): what runs before a flexible block not begun waiting under it (D708, as the day's minutes –
 * `day.ts` `underRunning`: the one waiting for its turn counts only outside it; a fixed one or one waiting for „Zacznij” as any other, D701), then
 * regeneration and a protected life block stay, then the class mode, the costlier, the earlier.
 */
function pickFront(spans: readonly Span[], cost: (x: Kind, k: number) => Costs, k: number): Span {
  const runs = spans.some((x) => !x.planned)
  const waiting = (x: Span) => (runs && x.planned && !x.block.fixed && !x.block.waits ? 1 : 0)
  const rank = (x: Span) => (isRegen(x) ? 0 : x.rules.cls === 'life' && x.rules.protected ? 1 : x.rules.classMode ? 2 : 3)
  // The costlier: by the sum of the four pools (T1526) – as the block counts (its whole, T3326).
  const sum = (x: Span) => {
    const c = cost(x, k)
    return c.head + c.emotions + c.senses + c.body
  }
  return [...spans].sort((a, b) => waiting(a) - waiting(b) || rank(a) - rank(b) || sum(b) - sum(a) || a.from - b.from || (a.block.id < b.block.id ? -1 : 1))[0]!
}

/**
 * What a signal or a relative assessment does to the pools (spec „Sygnały w ciągu dnia”), in units. „Więcej bujania” takes from the head,
 * the emotions and the senses – never from the body (D522); the relative assessment works for every pool, the body too (D520).
 */
export function anchorEffect(e: Extract<EnergyEvent, { k: 'energy.signal' | 'energy.relative' }>, fx: RulesSettings['signalEffects']): PoolValues {
  if (e.k === 'energy.relative') return pools((p) => (p === e.pool ? e.delta : 0))
  if (e.signal === 'rocking') return pools((p) => (p === 'body' ? 0 : -fx.rockingAll))
  if (e.signal === 'questions') return pools((p) => (p === 'emotions' ? -fx.questionsEmotions : 0))
  return pools((p) => (p === 'senses' ? -fx.glassesSenses : 0))
}

/** A block of the plan the drawing of today assumes ran by its plan (D641, D642): its plan's place in minutes of the grid and how it stands. */
export interface SupposedBlock {
  b: BlockInfo
  from: number
  to: number
  bg: boolean
  /** 'full' – a flexible block planned in the background (D647): its whole cost, beside what is in front too. */
  why: 'planned' | 'group' | 'full' | null
  groupId: string | null
  /**
   * The minutes it counts in: its plan's place without the minutes the log has in front (a block run there, a block running now on from now, a
   * request, „Odcinam się”) – facts win; a fixed block planned in the background runs behind them, its whole place; a flexible one there (D647)
   * yields only to a request and „Odcinam się” before now – it may have run beside any block in front. `supposedOf` – at least one before now.
   */
  pieces: Array<{ from: number; to: number }>
}

/**
 * D641, D642 – the blocks of the plan the drawing of today counts as if they ran by the plan, and „Dziś” and today's column draw at that place: not
 * begun, nor parked or cancelled before their start, whose planned start is before now, at their place in the plan (`plannedSpan` – where the axis
 * puts a block of the plan: a fixed one at its hour, an anchored one after its anchor's planned end, one beside another at its group's start; a
 * flexible one is never moved to now). In front or behind as the forecast has them: a fixed block planned in the background behind ('planned'), a
 * flexible one there – the forecast never runs it – at its whole cost beside what is in front ('full', D647), a block beside the first of its group
 * behind the one in front ('group', D476; its first in
 * the background or gone – the first of the others in front, D497), a block anchored to one gone before its start – none (the forecast drops it).
 * A buffer of decompression (D386) not begun only while the forecast has a place for it (its moment passed, no room, gone – it never happens, T2455),
 * and a block after a buffer (D583) stands after it only then – else right after its anchor, as the forecast's `anchorOf` has it.
 * A block the log took every minute of before now (another block run in its place, its anchor run longer than planned) is not assumed: it stays
 * where the forecast puts it. By id, in the order of the day's blocks.
 */
export function supposedOf(day: DayState): Map<string, SupposedBlock> {
  return planBlocksOf(day, false)
}

/**
 * D647, D652 – the flexible blocks planned in the background (`startsInBackground`, beside no group) not begun, nor parked or cancelled, that end
 * after now: the forecast of time never runs such a block, the energy counts it at its plan's place at its whole cost (`why` 'full') – its parts from
 * now on (a part before now only the drawing assumes – `supposedOf`), never dashed. A day to come – each of them.
 */
export function backgroundAheadOf(day: DayState): Map<string, SupposedBlock> {
  return planBlocksOf(day, true)
}

/**
 * D655: the blocks of the plan the drawing assumes before now by one rule (`planBlocksOf` – `supposedOf`), those it counts and those left out of
 * the energy (D648) alike: what „Potwierdź minione wg planu” offers.
 */
export function pastPlanBlocksOf(day: DayState): Map<string, SupposedBlock> {
  return planBlocksOf(day, false, 'both')
}

/** D655: a block „Potwierdź minione wg planu” offers – its id, its place (indexes of the day's grid) and whether it ran behind. */
export interface PastToConfirm {
  id: string
  from: number
  to: number
  bg: boolean
}

/**
 * D655: what „Potwierdź minione wg planu” offers now (`confirmPast.ts`), in the order of their places; empty – no button. Of `pastPlanBlocksOf`
 * those whose planned end passed and whose whole place no fact in front took (one piece – the whole place). `past` – that map, when counted.
 */
export function pastToConfirm(state: DayState, past: Map<string, SupposedBlock> = pastPlanBlocksOf(state)): PastToConfirm[] {
  const out: PastToConfirm[] = []
  for (const x of past.values()) {
    if (x.to > state.now) continue
    const whole = x.pieces.length === 1 && x.pieces[0]!.from === x.from && x.pieces[0]!.to === x.to
    if (whole) out.push({ id: x.b.id, from: x.from, to: x.to, bg: x.bg })
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to)
}

/**
 * D670, D674 – what „Odbył się wg planu” of the block's panel and of the menu of its tile takes now: `pastToConfirm` (D655) and also a block whose
 * place facts in front took in part or whole when that overlap was planned – each such minute a run of another block of the plan inside its own
 * planned place (`plannedSpan`; a fixed block at its hour on a flexible one's, a block beside it in a group); a minute of a request, of „Odcinam
 * się”, of a block outside the plan or of a run outside its block's planned place (run longer, begun earlier or later – a shift) leaves the block
 * out. Its place and front or back as the drawing lays it (a block beside the first of its group – behind). In the order of their places.
 */
export function pastHappened(state: DayState): PastToConfirm[] {
  const end = state.grid.length
  const now = Math.min(state.now, end)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  // The minutes in front taken as the plan said, up to now: a run of a block of the plan inside its own planned place.
  const planned = new Uint8Array(end)
  for (const b of state.blocks) {
    const f = state.facts.blocks.get(b.id)
    const s = b.inPlan && f ? plannedSpan(b, byId) : null
    if (!s) continue
    for (const r of f!.runs) {
      if (r.bg || r.from > now || leftOutRun(b, r)) continue
      const from = Math.max(0, r.from, s.start)
      const to = Math.min(r.to === OPEN ? now : r.to, now, s.end, end)
      if (to > from) planned.fill(1, from, to)
    }
  }
  // A request and „Odcinam się” are never planned.
  for (const x of [...state.facts.requests, ...state.facts.disconnect]) {
    const from = Math.max(0, x.from)
    const to = Math.min(x.to === OPEN ? now : x.to, now, end)
    if (to > from) planned.fill(0, from, to)
  }
  const out: PastToConfirm[] = []
  for (const x of planBlocksOf(state, false, 'both', true).values()) {
    if (x.to > state.now) continue
    const kept = new Uint8Array(end)
    for (const p of x.pieces) kept.fill(1, Math.max(0, p.from), Math.min(p.to, end))
    let ok = true
    for (let k = Math.max(0, x.from); k < Math.min(x.to, end) && ok; k++) if (!kept[k] && !planned[k]) ok = false
    if (ok) out.push({ id: x.b.id, from: x.from, to: x.to, bg: x.bg })
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to)
}

/**
 * The facts of `ids` taken as done by their plan, judged on the day as it is now (the main process, `dayAction`): only blocks „Odbył się wg planu”
 * takes now (`pastHappened` – those of „Potwierdź minione wg planu”, `pastToConfirm`, and, D674, those whose place another block took as planned),
 * each start right before its end (the pairs „Cofnij” takes back). `taken` – written, `skipped` – asked, not taken now.
 */
export function confirmPastDrafts(ctx: Pick<DayContext, 'plan'>, state: DayState, ids: readonly string[]): { drafts: TimerDraft[]; taken: string[]; skipped: string[] } {
  const offered = new Map(pastHappened(state).map((x) => [x.id, x]))
  const asked = new Set(ids)
  const chosen = [...offered.values()].filter((x) => asked.has(x.id))
  return { drafts: draftsOf(ctx, state, chosen), taken: chosen.map((x) => x.id), skipped: [...asked].filter((id) => !offered.has(id)) }
}

/** „Odbył się” of each of `chosen` (`happenedDrafts`) at its place – behind as the drawing has it (a block of a group behind its first one too). */
function draftsOf(ctx: Pick<DayContext, 'plan'>, state: DayState, chosen: readonly PastToConfirm[]): TimerDraft[] {
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  return chosen.flatMap((x) => happenedDrafts(infos.get(x.id)!, ctx.plan, atOf(state.grid, x.from), atOf(state.grid, x.to), x.bg))
}

/** D665: the day as if every block offered now were confirmed, once a counted day (by its state; the energy events are passive for the day's engine). */
const confirmedMemo = new WeakMap<DayState, DayState>()

/**
 * What a count spends minute by minute (units of 1/2000; a minute of the old rules – the costs an hour in hundredths, cut at `SUM_CAP`, which are
 * those units) and its one-off costs – D665 takes them up to now from another day.
 */
interface MinuteCosts {
  perMin: Record<Pool, Int32Array>
  charges: Array<Charge & { planned: boolean }>
}

/** The minute a one-off cost lands on: a block of the forecast due now has not begun – its cost comes after the state now. */
const chargeMinute = (ch: Charge & { planned: boolean }, now: number) => (ch.planned && ch.at === now ? now + 1 : ch.at)

/**
 * D665 – today's drawing (`assumePlan`) counts up to now as if „Potwierdź minione wg planu” had taken every block it offers now: the curve before the
 * click is the curve after it up to now, the free time between them too (the day's engine counts its regeneration – `rest` – from the facts). Their
 * facts are the very ones the click writes (`draftsOf` as `confirmPastDrafts`, laid after the day's events at now – `simEvents`) and live only in
 * this count, never in the log. From now on the curve goes on from that state by the day's real forecast – where the tiles stand (a flexible block
 * after them stays where the forecast puts it now; after the click tiles and curve move together). The drawing's marks are the day's (D641: those
 * blocks assumed at their plan's place – runs `supposed`, their minutes in `supposed`).
 */
function drawnEnergy(ctx: DayContext, day: DayState, opts: EnergyOptions): EnergyState {
  // No curve to draw – the module off all day, or no check-in (nor an assumed one): the day as it is, without counting it twice.
  const off = opts.moduleOn === false && !ctx.events.some((e) => e.k === 'energy.module')
  // A check-in taken back (D1069) is none: no curve to draw from it.
  if (off || !ctx.events.some((e) => (e.k === 'energy.checkin' || e.k === 'energy.checkinAuto') && liveEnergyEvent(e, day.facts.undone))) return countEnergy(ctx, day, opts).energy
  const offered = pastToConfirm(day)
  if (!offered.length) return countEnergy(ctx, day, opts).energy
  const c = { ...ctx, events: [...ctx.events, ...simEvents(ctx, draftsOf(ctx, day, offered), ctx.now)] }
  let state = confirmedMemo.get(day)
  if (!state) {
    state = computeDay(c)
    confirmedMemo.set(day, state)
  }
  return countEnergy(ctx, day, opts, countEnergy(c, state, opts).costs).energy
}

/** D648: a place of the forecast whose block counts in no energy now – not begun (by the facts), not running, „Nie licz do energii”. */
export const leftOutOf = (day: Pick<DayState, 'facts'>, p: Pick<Placed, 'block' | 'running'>): boolean =>
  !p.running && p.block.noEnergy === true && day.facts.blocks.get(p.block.id)?.startedAt == null

/**
 * D648: the minutes, from now on, of the blocks left out of the energy (`leftOutOf` in the forecast – fixed, in front or behind –, and the
 * flexible ones planned in the background, `planBlocksOf(…, true, 'leftOut')`), their pieces before now by the drawing's rule (`planBlocksOf(…, false,
 * 'leftOut')` – so „Potwierdź minione wg planu” leaves the curve as it was, D655), and the runs of one taken as done by its plan: with nothing in
 * front such a minute changes nothing (no cost, no „gra, film”). One rule for the energy (`computeEnergy`) and the estimate of „Ułóż” (`energyOrder.ts`). Null – none.
 */
export function leftOutMinutes(day: DayState): Uint8Array | null {
  const end = day.grid.length
  const now = Math.min(day.now, end)
  let at: Uint8Array | null = null
  const mark = (a: number, z: number) => {
    const from = Math.max(0, a)
    const to = Math.max(0, Math.min(z, end))
    if (to <= from) return
    at ??= new Uint8Array(end)
    at.fill(1, from, to)
  }
  for (const p of day.forecast) if (leftOutOf(day, p)) mark(Math.max(p.from, now), p.to)
  for (const x of planBlocksOf(day, true, 'leftOut').values()) for (const pc of x.pieces) mark(pc.from, pc.to)
  for (const x of planBlocksOf(day, false, 'leftOut').values()) for (const pc of x.pieces) mark(pc.from, Math.min(pc.to, now))
  // D655: the runs „odbył się” of a block left out (`leftOutRun` – a run of its own since, „Zacznij jeszcze raz”, counts) – they count in no energy.
  for (const b of day.blocks) {
    if (b.noEnergyRuns !== true) continue
    for (const r of day.facts.blocks.get(b.id)?.runs ?? []) if (leftOutRun(b, r)) mark(r.from, Math.min(r.to === OPEN ? now : r.to, now))
  }
  return at
}

/**
 * `supposedOf` (`ahead` false) and `backgroundAheadOf` (`ahead` true) – one rule of the blocks, their places and their parts. `leftOut` – instead,
 * the blocks of that rule that count in no energy while not begun (D648: their minutes as time without a block). `covered` (D674, `pastHappened` only –
 * never the drawing): also a block whose place before now facts in front took whole (its pieces empty).
 */
function planBlocksOf(day: DayState, ahead: boolean, which: 'counted' | 'leftOut' | 'both' = 'counted', covered = false): Map<string, SupposedBlock> {
  const out = new Map<string, SupposedBlock>()
  const end = day.grid.length
  const now = Math.min(day.now, end)
  const byId = new Map(day.blocks.map((b) => [b.id, b]))
  // A buffer has a place as the forecast gives it one (or it began): what a block after it follows (D583, `anchorOf` of the forecast).
  const placed = new Set(day.forecast.map((p) => p.block.id))
  const hasPlace = (id: string) => placed.has(id) || day.facts.blocks.get(id)?.startedAt != null
  const isBuffer = (b: BlockInfo) => b.decompress?.source != null && b.anchor != null
  const spans = new Map(
    day.blocks.map((b) => {
      if (b.after == null || hasPlace(b.after)) return [b.id, b] as const
      const { after: _after, ...own } = b
      return [b.id, own as BlockInfo] as const
    })
  )
  // A buffer of decompression as long as it stands (`happenedEnd` – its room before its latest minute): what is anchored after it starts at its end.
  for (const b of [...spans.values()]) {
    if (b.decompress?.cost == null || b.decompress.until == null) continue
    const s = plannedSpan(b, spans)
    if (s) spans.set(b.id, { ...b, durationMin: Math.max(0, happenedEnd(b, s.start, s.end, b.decompress.until) - s.start) })
  }
  const gone = (id: string) => {
    const f = day.facts.blocks.get(id)
    return f != null && f.startedAt == null && (f.parkedAt != null || f.cancelledAt != null)
  }
  const anchorGone = (b: BlockInfo, depth = 0): boolean => {
    if (b.anchor == null || depth > 20) return false
    const a = byId.get(b.anchor)
    return gone(b.anchor) || (a != null && anchorGone(a, depth + 1))
  }
  // What the log has in front, minute by minute (as `computeEnergy` counts it): the runs up to now, a block running now on from now, the
  // requests and „Odcinam się” up to now. Made once, when a block asks.
  let fact: Uint8Array | null = null
  const facts = (): Uint8Array => {
    if (fact) return fact
    const at = new Uint8Array(end)
    const mark = (a: number, z: number) => {
      const from = Math.max(0, a)
      const to = Math.max(0, Math.min(z, end))
      if (to > from) at.fill(1, from, to)
    }
    const upToNow = (to: number) => Math.min(to === OPEN ? now : to, now)
    // D655: a block left out of the energy taken as done by its plan is no fact in front (its runs count in none, as `computeEnergy` has them).
    for (const b of day.blocks) for (const r of day.facts.blocks.get(b.id)?.runs ?? []) if (!r.bg && r.from <= now && !leftOutRun(b, r)) mark(r.from, upToNow(r.to))
    for (const p of day.forecast) if (p.running && !p.bg) mark(Math.max(p.from, now), p.to)
    for (const r of day.facts.requests) mark(r.from, upToNow(r.to))
    for (const d of day.facts.disconnect) mark(d.from, upToNow(d.to))
    fact = at
    return at
  }
  // D647: what breaks a flexible block in the background – a request and „Odcinam się” up to now (a block in front does not: it ran beside it).
  let broken: Uint8Array | null = null
  const breaks = (): Uint8Array => {
    if (broken) return broken
    const at = new Uint8Array(end)
    const upToNow = (to: number) => Math.min(to === OPEN ? now : to, now)
    for (const x of [...day.facts.requests, ...day.facts.disconnect]) {
      const a = Math.max(0, x.from)
      const z = Math.max(0, Math.min(upToNow(x.to), end))
      if (z > a) at.fill(1, a, z)
    }
    broken = at
    return at
  }
  /** The groups whose front is taken: by the id of their first block. */
  const fronts = new Set<string>()
  // D648: a block counted in no energy while not begun – neither assumed nor in the forecast of the energy (its tile where the forecast puts it):
  // `which` – the counted ones, those left out, or both (D655 – one pass, the counted first: their places as the drawing has them, the fronts shared).
  const counted = (b: BlockInfo) => b.noEnergy !== true
  const order = which === 'both' ? [...day.blocks.filter(counted), ...day.blocks.filter((b) => !counted(b))] : day.blocks.filter((b) => counted(b) === (which === 'counted'))
  for (const b of order) {
    if (!b.inPlan || day.facts.blocks.get(b.id)?.startedAt != null || gone(b.id)) continue
    // D647: a flexible block planned in the background – the forecast never runs it, the drawing counts it whole.
    const flexibleBg = b.bg && b.alongside == null && !b.fixed && !b.waits
    if (ahead ? !flexibleBg : b.bg && b.alongside == null && !flexibleBg && !((b.fixed || b.waits) && b.start != null)) continue
    if (anchorGone(b) || (isBuffer(b) && !placed.has(b.id))) continue
    // A buffer of decompression as long as it stands (`spans` – its room before its latest minute, as the forecast and „odbył się” lay it).
    const s = plannedSpan(spans.get(b.id)!, spans)
    if (!s || s.end <= s.start || (ahead ? s.end <= now : s.start >= now)) continue
    const from = Math.max(0, s.start)
    const to = Math.min(s.end, end)
    const pieces: Array<{ from: number; to: number }> = []
    if (b.bg && !flexibleBg) {
      if (to > from) pieces.push({ from, to })
    } else {
      const f = flexibleBg ? breaks() : facts()
      let open: number | null = null
      for (let k = from; k <= to; k++) {
        const free = k < to && !f[k]
        if (free && open == null) open = k
        else if (!free && open != null) {
          pieces.push({ from: open, to: k })
          open = null
        }
      }
    }
    // Before now – assumed (`supposedOf`), while a part of it is before now; from now on – its parts from now (`backgroundAheadOf`).
    if (ahead) {
      const after = pieces.map((x) => ({ from: Math.max(x.from, now), to: x.to })).filter((x) => x.to > x.from)
      pieces.splice(0, pieces.length, ...after)
      if (!pieces.length) continue
    } else if (!pieces.some((x) => x.from < now) && !(covered && from < now)) continue
    // Taken only by `covered` (D674): its place before now all facts – it never takes its group's front from a block the drawing has there (T3195).
    const coveredOnly = !ahead && !pieces.some((x) => x.from < now)
    let bg = b.bg
    let why: SupposedBlock['why'] = flexibleBg ? 'full' : b.bg ? 'planned' : null
    if (b.alongside != null && !b.bg) {
      const root = byId.get(b.alongside)
      if (coveredOnly || fronts.has(b.alongside) || (root != null && !root.bg && !gone(root.id))) {
        bg = true
        why = 'group'
      }
      if (!coveredOnly) fronts.add(b.alongside)
    }
    out.set(b.id, { b, from: s.start, to: s.end, bg, why, groupId: b.alongside, pieces })
  }
  return out
}

/** The minutes a block of the whole cost counts in, with its cost then and whether „Odcinam się” stops its positive costs then (D702). */
interface Counted {
  x: Span
  at: number[]
  cost: Costs[]
  cut: boolean[]
}

/** Only what a cost gives back (its negative parts – D702: in „Odcinam się” a regeneration goes on). */
const gainsOf = (c: Costs): Costs => ({ head: Math.min(0, c.head), emotions: Math.min(0, c.emotions), senses: Math.min(0, c.senses), body: Math.min(0, c.body) })

/**
 * D696 p. 1: the minutes left of a begun block at minute k as known then, k too – as `runEnd` of the forecast, with the changes of its end
 * („Przedłuż”, a shortening) clicked up to k: a fixed one to its window's end (begun after its window: its planned length from its start – D696
 * p. 1, evenly over the whole block, never all at its first minute), another its planned length less what it ran before k (a run out of the
 * energy – D655, „odbył się” of a block „Nie licz do energii” – not). 0 – run past it.
 */
function leftOf(b: BlockInfo, f: BlockFact, k: number, byId: Map<string, BlockInfo>): number {
  const shift = endShiftOf(f, k + 1)
  const span = b.fixed ? plannedSpan(b, byId) : null
  if (span) return Math.max(0, fixedEndOf(span.end, f.startedAt!, f.planned?.durationMin ?? b.durationMin) + shift - k)
  let ran = 0
  for (const r of f.runs) if (!leftOutRun(b, r)) ran += Math.max(0, Math.min(r.to, k) - r.from)
  return Math.max(0, (f.planned?.durationMin ?? b.durationMin) + shift - ran)
}

/**
 * D695, D696: what each block of the whole cost spends, minute by minute (units of 1/2000): its cost – of the whole block – evenly over the minutes
 * left of it, each minute what it has not spent yet over the minutes left as known then (`leftOf` for a begun block before now, else what is left
 * of its runs in the count – the forecast's): a longer block („Przedłuż”, its end dragged later) spends the rest more slowly, a minute it does not
 * count in (paused behind another block in front, a request) or a positive cost stopped by „Odcinam się” (D702) leaves its share to the rest. A
 * cost changed while it runs (`block.cost` – „Koszt bloku”, D696 p. 2 – its new whole; its routine's, the day's settings) below what it has spent
 * gives the difference back at once (its minute's state has it); what is left of it at its end – an end before the planned one, minutes it did
 * not count in – falls at once at that minute, by the whole in force then: its sum is always its whole cost. A block run past its planned length
 * (a regeneration with „Dalej?”) spends nothing more.
 */
function spentWhole(
  day: DayState,
  spans: readonly Span[],
  counted: ReadonlyMap<string, Counted>,
  costAt: (x: Kind, k: number) => Costs,
  now: number
): { out: Record<Pool, Int32Array>; of: (id: string, m: number) => Record<Pool, number> } {
  const end = day.grid.length
  const out = pools(() => new Int32Array(end))
  const none = () => pools(() => 0)
  if (!counted.size) return { out, of: none }
  const byId = new Map(day.blocks.map((b) => [b.id, b]))
  const spansOf = new Map<string, Span[]>()
  for (const x of spans) if (counted.has(x.block.id) && x.to > x.from) spansOf.set(x.block.id, [...(spansOf.get(x.block.id) ?? []), x])
  const put = (k: number, p: Pool, v: number) => {
    if (k >= 0 && k < end && v) out[p][k] = out[p][k]! + v
  }
  for (const [id, c] of counted) oneWhole(day, id, c, spansOf.get(id) ?? [], costAt, now, byId, put)
  // D691: what one block spends in the minute m (its share, a difference given back, the rest at its end) – counted again for that block alone.
  const of = (id: string, m: number): Record<Pool, number> => {
    const r = none()
    const c = counted.get(id)
    if (c)
      oneWhole(day, id, c, spansOf.get(id) ?? [], costAt, now, byId, (k, p, v) => {
        if (k === m) r[p] += v
      })
    return r
  }
  return { out, of }
}

/** One block of the whole cost in `spentWhole`: what it spends, minute by minute, given to `put`; `costAt` – its whole at a minute. */
function oneWhole(
  day: DayState,
  id: string,
  c: Counted,
  own: readonly Span[],
  costAt: (x: Kind, k: number) => Costs,
  now: number,
  byId: Map<string, BlockInfo>,
  put: (k: number, p: Pool, v: number) => void
): void {
  const end = day.grid.length
  const f = day.facts.blocks.get(id)
  const begun = f?.startedAt != null
  const left = (k: number): number => {
    if (begun && k < now) return leftOf(c.x.block, f!, k, byId)
    let n = 0
    for (const x of own) if (x.to > k) n += x.to - Math.max(x.from, k)
    return n
  }
  const spent = pools(() => 0)
  let last: Costs | null = null
  for (const i of c.at.map((_, i) => i).sort((a, b) => c.at[a]! - c.at[b]!)) {
    const k = c.at[i]!
    const cost = c.cost[i]!
    // A new whole below what is spent (above, for a regeneration): the difference at once, in the state of this minute.
    if (last && !sameCosts(last, cost))
      for (const p of POOLS) {
        const want = cost[p] * UNIT
        if ((spent[p] > 0 && want < spent[p]) || (spent[p] < 0 && want > spent[p])) {
          put(k - 1, p, want - spent[p])
          spent[p] = want
        }
      }
    const n = left(k)
    for (const p of POOLS) {
      const rest = cost[p] * UNIT - spent[p]
      let d = n <= 1 ? rest : Math.round(rest / n)
      // D702: a minute of „Odcinam się” – a positive cost stops (its share stays for the rest), a regeneration's goes on.
      if (c.cut[i] && d > 0) d = 0
      put(k, p, d)
      spent[p] += d
    }
    last = cost
  }
  // Its end: ended (by the log) – that minute; else the end of its last run of the count from now on (a block not begun – its last run); begun,
  // never ended and not run by the forecast (paused, the day gone by): the end of its last run on a day gone by, now today – the rest falls then.
  const ahead = own.filter((x) => !begun || x.from >= now)
  const lastRun = (): number => Math.max(0, ...f!.runs.map((r) => Math.min(r.to, now)))
  const close =
    begun && f!.endedAt != null && f!.endedAt <= now ? f!.endedAt : ahead.length ? Math.max(...ahead.map((x) => x.to)) : begun && f!.endedAt == null ? (now >= end ? lastRun() : now) : null
  if (close == null || close < 1 || close > end) return
  // The whole in force at its end (D696 p. 2): a cost changed in minutes it did not count in (behind a block in front to its end) is its whole too.
  const cost = costAt(c.x, close - 1)
  for (const p of POOLS) put(close - 1, p, cost[p] * UNIT - spent[p])
}

export function computeEnergy(ctx: DayContext, day: DayState, opts: EnergyOptions = {}): EnergyState {
  return opts.assumePlan ? drawnEnergy(ctx, day, opts) : countEnergy(ctx, day, opts).energy
}

const nowMemo = new WeakMap<EnergyState, EnergyState>()

/**
 * D688: today from now on one energy – the warning of the day, „Wstaw regenerację tutaj” (N3), the cheapest swap (N22), „Ułóż pod energię” and
 * their numbers „X → Y”, the colour and the line of the reserve of the bar (and its notification) count as the lanes beside the axis do: the
 * blocks of the plan not begun before now as if they ran by the plan (`assumePlan` – D641, D665). `energy` – the day's energy as counted
 * (`computeEnergy` without the option): the leader's descents, the reward, the game, the grades, the freezing, the statistics and the calibration
 * stay with it. A day other than today, or an energy counted with `assumePlan` already (`assumedPlan`) – that energy itself. Counted once for an
 * energy object (`nowMemo`).
 */
export function energyNow(ctx: DayContext, day: DayState, energy: EnergyState): EnergyState {
  if (energy.assumedPlan || ctx.date !== logicalDayOf(ctx.now)) return energy
  let e = nowMemo.get(energy)
  if (!e) {
    e = computeEnergy(ctx, day, { moduleOn: energy.enabled, calibration: !energy.variants, assumePlan: true })
    nowMemo.set(energy, e)
  }
  return e
}

/**
 * `computeEnergy` of the day as it is (with `assumePlan` – D641, the blocks it assumes on it) and what it spends. `before` – D665: the costs of the
 * minutes before now and the one-off costs up to the state now taken from that count (the same grid, now and energy events), the rest from this day.
 */
function countEnergy(ctx: DayContext, day: DayState, opts: EnergyOptions, before?: MinuteCosts): { energy: EnergyState; costs: MinuteCosts } {
  const g = day.grid
  const end = g.length
  const now = Math.min(day.now, end)
  const idx = (at: number) => idxOf(g, at)
  // D695, D696: the minutes of the whole cost – a day an older version wrote in: from the minute the day's first event of those rules was written
  // (`t`), at the latest from now (a day gone by without one – none); a day no older version wrote in (a day to come, a day of this version, an
  // event of none – `v` 0, the assumed check-in) – all of it. Before it the old rules (time without a block as „gra, film”, the switches and the
  // contact, the sum cut at `SUM_CAP`), so a day gone by keeps its energy and its grade.
  let firstNew = Number.POSITIVE_INFINITY
  let older = false
  // The day's end (04:00 of the next): an event written after it (to a day gone by) never makes the day one of the new rules (D695).
  const until = dayEnd(ctx.date)
  for (const e of ctx.events) {
    // A made-up event (`simEvents`, `~…`) is no event of a version: never the new rules on a day an older version wrote; nor one written after it.
    if (e.c.startsWith('~')) continue
    if (writtenWhole(e, until)) firstNew = Math.min(firstNew, Math.max(0, idx(e.t)))
    else if (e.v > 0 && e.v < WHOLE_COST_FROM) older = true
  }
  if (!older) firstNew = 0
  // T3340 (D695): the new rules wrote in this day while it lasted (a real event, `writtenWhole`), or no older version did (`wholeRulesDay`) – every
  // block counts the cost of the whole block, also one begun before them (its numbers as the tile shows them, at once – never an hour); a day
  // without – by the rules of then.
  const newRules = Number.isFinite(firstNew)
  const wholeFrom = Math.min(firstNew, Math.max(0, now))
  // One more minute than the day: the settings in force before k + 1 are those a block's whole reads at k (`wholeSettingsAt`, en-1).
  const atMinute = day.facts.snapshots.length ? Array.from({ length: end + 2 }, (_, k) => settingsAtMinute(ctx.snapshot, day.facts, k)) : null
  const settingsBy: RulesSettings[] = atMinute ? atMinute.slice(0, end + 1).map((a) => a.settings) : new Array<RulesSettings>(end + 1).fill(ctx.snapshot.settings)
  // A snapshot an older version wrote (its costs an hour, `hourly` – the day's or a `day.snapshot` in force at the minute): a block of the whole cost
  // takes, for a starting subcategory or way still at its cost of 1.39, the starting cost of the whole block (D697 p. 3) – never the number an hour
  // as a whole; a block counted an hour keeps the snapshot's (`wholeSettingsAt` – the tiles read the same). en-1 (D696 p. 2): a change „od dziś” is the
  // block's whole from its own minute on – as `block.cost` – so what it spent above the new whole comes back in the state of that minute.
  const wholeBy: readonly RulesSettings[] = atMinute
    ? atMinute.slice(1).map((a) => (a.hourly ? wholeOfHourly(a.settings) : a.settings))
    : ctx.snapshot.hourly
      ? settingsBy.map(wholeOfHourly)
      : settingsBy

  const energyEvents = ctx.events
    .filter((e): e is EnergyEvent & AnyEvent => isKnown(e) && e.k.startsWith('energy.'))
    // A signal or an assessment taken back by the bar's „Cofnij” (D564 P18) is no anchor.
    .filter((e) => idx(e.at) >= 0 && idx(e.at) <= now && liveEnergyEvent(e, day.facts.undone))
    .sort(compareEvents)
  // D1111: a check-in accepted by itself stands only while the day has none of yours – your answer takes its place whole, also one given later – and from the start of
  // the day's work as it stands now (T6540: that start taken back – none).
  const accepted = acceptedCheckin(energyEvents, day)
  const events = energyEvents.flatMap((e): typeof energyEvents => (e.k !== 'energy.checkinAuto' ? [e] : e.id === accepted?.id ? [{ ...e, at: accepted.at } as typeof e] : []))

  // The module: before its first change of the day the state that change names (older events: the opposite), else the setting.
  const toggles = events.filter((e) => e.k === 'energy.module') as Array<Extract<EnergyEvent, { k: 'energy.module' }>>
  const initial = toggles.length ? (toggles[0]!.was ?? !toggles[0]!.on) : opts.moduleOn !== false
  const moduleAt = (k: number) => {
    let on = initial
    for (const t of toggles) if (idx(t.at) <= k) on = t.on
    return on
  }
  const enabled = toggles.length ? toggles.at(-1)!.on : opts.moduleOn !== false
  const offToday = !initial || toggles.some((t) => !t.on)

  // Energy counts from the earliest check-in (a later one is an anchor like a signal, absolute).
  const checkins = events.filter((e) => e.k === 'energy.checkin' || e.k === 'energy.checkinAuto')
  const c0 = checkins.length ? Math.min(...checkins.map((e) => idx(e.at))) : null

  // D501: the changes of a begun block's cost from a minute on (only after its start – `costChange.ts`).
  const changes = costChangesOf(ctx, day.facts)
  const kinds = new Map<string, Kind>()
  const kindOf = (b: BlockInfo): Kind => {
    let k = kinds.get(b.id)
    if (!k) {
      const p = day.facts.blocks.get(b.id)?.planned
      // A day entirely before the whole cost (T3340, D695 – a day gone by as it was): every block begun on it counts an hour – also one confirmed
      // by the new rules after the day's end (the ritual, „Potwierdź minione” the next morning: its start of rules ≥ 26 written then).
      const old = !newRules && day.facts.blocks.get(b.id)?.startedAt != null
      const ch = changes.get(b.id) ?? null
      const { cat, variant, own, routine } = startCostOf(b, p, ch)
      k = {
        block: b,
        cat,
        variant,
        own,
        routine,
        changes: ch,
        bgPct: p?.bgCostPct !== undefined ? p.bgCostPct : b.bgCostPct,
        legacy: !newRules && (day.facts.blocks.get(b.id)?.startV ?? REGRADE_FROM_RULES) < REGRADE_FROM_RULES,
        hourly: old,
        rules: ctx.snapshot.settings.categories[cat] ?? b.rules,
        flexible: !(p ? p.fixed : b.fixed) && !b.waits
      }
      kinds.set(b.id, k)
    }
    return k
  }

  // The runs of the log, cut at now; a run begun at now stays (empty) – its block is in the forecast from now.
  const actual: Array<{ b: BlockInfo; group: string | null; runs: Array<{ from: number; to: number; bg: boolean; order: EventOrder }> }> = []
  for (const b of day.blocks) {
    const f = day.facts.blocks.get(b.id)
    if (!f) continue
    // D655: the runs „odbył się” of a block left out of the energy count in none (D648 stays; a run since, „Zacznij jeszcze raz”, counts).
    const runs = f.runs
      .filter((r) => r.from <= now && !leftOutRun(b, r))
      .map((r) => ({ from: Math.max(0, r.from), to: Math.max(0, r.from, Math.min(r.to === OPEN ? now : r.to, now, end)), bg: r.bg, order: r.begun }))
    actual.push({ b, group: !b.bg ? f.group : null, runs })
  }
  /** What a block counts at minute k: an hour (`hourly`) – the settings in force; else its whole – as written, the starting ones by `wholeBy` (T3340). */
  const costAt = (x: Kind, k: number): Costs => costOf(x, (x.hourly ? settingsBy : wholeBy)[Math.min(k, end)]!, k)
  const span = (b: BlockInfo, from: number, to: number, bg: boolean, rest: Partial<Span> = {}): Span => ({ ...kindOf(b), from, to, bg, why: null, returned: false, planned: false, ...rest })
  /** What is in the foreground of the log at k (or begins there) besides `except`. */
  const frontOver = (k: number, except: BlockInfo): Span | null => {
    const over: Span[] = []
    for (const { b, runs } of actual) if (b !== except) for (const r of runs) if (!r.bg && r.from <= k && (k < r.to || k === r.from)) over.push(span(b, r.from, r.to, false))
    return over.length ? pickFront(over, costAt, k) : null
  }
  const spans: Span[] = []
  const lastWhy = new Map<string, BgWhy | null>()
  for (const { b, group, runs } of actual) {
    const kind = kindOf(b)
    let why: BgWhy | null = null
    runs.forEach((r, i) => {
      const prev = runs[i - 1]
      if (!r.bg) why = null
      else if (group) why = 'group'
      else if (b.bg) why = 'planned'
      // A flexible block runs in the background by your choice: its share (T438).
      else if (kind.flexible) why = 'aside'
      else if (!prev) why = 'forced'
      else if (!prev.bg) why = kind.rules.background && frontOver(r.from, b)?.flexible ? 'aside' : 'forced'
      if (r.to > r.from) spans.push(span(b, r.from, r.to, r.bg, { why, returned: !r.bg && !!prev?.bg && prev.to === r.from, groupId: group, order: r.order }))
      if (r.to === now) lastWhy.set(b.id, why)
    })
  }
  // D641: the blocks of the plan the drawing assumes ran by the plan – counted at their place below, so never a second time from the forecast.
  const supposed = opts.assumePlan ? supposedOf(day) : null
  // D648: the minutes of a block not begun that counts in no energy („Nie licz do energii” – its own, its routine's, its subcategory's in the
  // background), from now on: left out, each such minute with nothing else in front changes nothing (no cost, no „gra, film”) – fixed or flexible,
  // in front or behind (one rule: never more than the day without the block, whose free time is „gra” only as `REST_FREE`; `leftOutMinutes`).
  const skippedAt = leftOutMinutes(day)
  for (const p of day.forecast) {
    if (supposed?.has(p.block.id) || leftOutOf(day, p)) continue
    const from = Math.max(p.from, now)
    const to = Math.min(p.to, end)
    if (to <= from) continue
    // A block of a parallel group to come stands behind its first block (`alongside`, the forecast): no cost, as when it
    // runs behind (D476, T1199).
    const why = p.bg ? (p.running ? (lastWhy.get(p.block.id) ?? 'planned') : p.block.alongside != null && !p.block.bg ? 'group' : 'planned') : null
    const groupId = p.running ? (day.facts.blocks.get(p.block.id)?.group ?? null) : (p.block.alongside ?? null)
    const order = p.running ? day.facts.blocks.get(p.block.id)?.runs.at(-1)?.begun : undefined
    spans.push(span(p.block, from, to, p.bg, { why, planned: !p.running, groupId, ...(order ? { order } : {}) }))
  }
  // Each in the minutes the log leaves it (`supposedOf`: facts win).
  for (const x of supposed?.values() ?? []) for (const pc of x.pieces) spans.push(span(x.b, pc.from, pc.to, x.bg, { why: x.why, planned: true, supposed: true, plan: { from: x.from, to: x.to }, groupId: x.groupId }))
  // D647, D652: the flexible blocks planned in the background not begun, from now on (a day to come – all of them): the forecast of the energy counts
  // them always (the day's forecast of time never runs them); a part before now only the drawing assumes (`supposed` – then never twice).
  for (const x of backgroundAheadOf(day).values()) {
    if (supposed?.has(x.b.id)) continue
    for (const pc of x.pieces) spans.push(span(x.b, pc.from, pc.to, true, { why: 'full', planned: true, plan: { from: x.from, to: x.to } }))
  }
  // The minutes such a block (`full`) runs in: its cost stands for the time without a block – no „gra, film” on top of it (D647).
  let fullAt: Uint8Array | null = null
  for (const x of spans) {
    if (x.why !== 'full') continue
    fullAt ??= new Uint8Array(end)
    fullAt.fill(1, Math.max(0, x.from), Math.max(0, Math.min(x.to, end)))
  }
  const upToNow = (to: number) => Math.min(to === OPEN ? now : to, now)
  const requests = day.facts.requests.map((r) => ({ id: r.id, from: r.from, to: upToNow(r.to) }))
  const disconnects = day.facts.disconnect.map((d) => ({ from: d.from, to: upToNow(d.to) }))

  // What runs at every minute: requests and „Odcinam się” (before now), the blocks in the foreground (most often one).
  const reqAt: Array<string | null> = new Array(end).fill(null)
  for (const r of requests) for (let k = Math.max(0, r.from); k < Math.min(r.to, end); k++) reqAt[k] ??= r.id
  const discAt = new Uint8Array(end)
  for (const d of disconnects) if (d.to > d.from) discAt.fill(1, Math.max(0, d.from), Math.max(0, Math.min(d.to, end)))
  const fgAt: Array<Span | Span[] | null> = new Array(end).fill(null)
  for (const x of spans) {
    if (x.bg) continue
    for (let k = x.from; k < x.to; k++) {
      const cur = fgAt[k]
      if (cur == null) fgAt[k] = x
      else if (Array.isArray(cur)) cur.push(x)
      else fgAt[k] = [cur, x]
    }
  }

  // Blocks of a parallel group behind (D476, D493): at a minute with nothing in front, the one whose run began last.
  const groupAt: Array<Span | null> = new Array(end).fill(null)
  const rank = new Map(day.blocks.map((b, i) => [b.id, i]))
  for (const x of spans) {
    if (!x.bg || x.why !== 'group') continue
    for (let k = x.from; k < x.to; k++) {
      const cur = groupAt[k]
      // The one begun last – by its minute, then by the order of events (the same click: the last written), as `groupFront`.
      // No order (a group to come, the forecast): as the group will begin – the later block of the plan last (T1262).
      const later = cur && cur.from === x.from && (cur.order && x.order ? compareOrder(x.order, cur.order) > 0 : (rank.get(x.block.id) ?? 0) > (rank.get(cur.block.id) ?? 0))
      if (!cur || cur.from < x.from || later) groupAt[k] = x
    }
  }

  // The summed cost an hour of every minute (hundredths – units of 1/2000 a minute) of what counts an hour (a request, „Odcinam się”, time without a
  // block of the old rules, a block begun before the whole cost – `hourly`), what is in the foreground, and fixed blocks running behind it.
  const raw = pools(() => new Int32Array(end))
  const add = (k: number, c: Costs, pct: number) => {
    raw.head[k] = raw.head[k]! + c.head * pct
    raw.emotions[k] = raw.emotions[k]! + c.emotions * pct
    raw.senses[k] = raw.senses[k]! + c.senses * pct
    raw.body[k] = raw.body[k]! + c.body * pct
  }
  // D695, D696: the minutes each block of the whole cost counts in (not `hourly`), with its cost then – spread over them below (`spentWhole`);
  // every such block of the count, also one that counts in none of its minutes (it spends its cost at its end).
  const counted = new Map<string, Counted>()
  const countedOf = (x: Span) => {
    let c = counted.get(x.block.id)
    if (!c) counted.set(x.block.id, (c = { x, at: [], cost: [], cut: [] }))
    return c
  }
  for (const x of spans) if (!x.hourly && x.to > x.from) countedOf(x)
  /**
   * A block counts at minute k: `pct` of its cost an hour (`hourly`), else – any share – a minute of its whole cost. D697 p. 1, D702: in „Odcinam
   * się” since the whole cost only the positive costs stop (`cut` – their share goes to the rest of the block, T3272); the regeneration's go on.
   */
  // D691: what a block counted an hour (`hourly`) spends in a minute from now on – a day gone by, all day (the owner of a descent – `drops`), by block.
  const hourlyAt = new Map<number, Map<string, Costs>>()
  const ownersFrom = now >= end ? 0 : now
  const spend = (k: number, x: Span, s: RulesSettings, pct: number) => {
    const cut = k >= wholeFrom && discAt[k] === 1
    if (x.hourly) {
      const c = cut ? gainsOf(costOf(x, s, k)) : costOf(x, s, k)
      add(k, c, pct)
      if (k >= ownersFrom) {
        const at = hourlyAt.get(k) ?? new Map<string, Costs>()
        const was = at.get(x.block.id)
        at.set(x.block.id, pools((p) => (was?.[p] ?? 0) + c[p] * pct))
        hourlyAt.set(k, at)
      }
    }
    else if (pct > 0) {
      const c = countedOf(x)
      c.at.push(k)
      c.cost.push(costAt(x, k))
      c.cut.push(cut)
    }
  }
  /**
   * A fixed block behind another one: its full cost (a session too – D651 in place of D202, T319; begun before 1.38.1 – a session nothing, D654);
   * a flexible one pauses.
   */
  const behind = (k: number, x: Span, s: RulesSettings) => {
    if (x.flexible || isRegen(x)) return false
    spend(k, x, s, x.legacy && isSession(x) ? 0 : 100)
    return true
  }
  const frontSpan: Array<Span | null> = new Array(end).fill(null)
  const behindAt: Array<Set<string> | null> = new Array(end).fill(null)
  // What is in front at a minute (D654: a session begun before 1.38.1 behind one costs nothing, alone in the background – its whole cost).
  const hasFront = new Uint8Array(end)
  for (let k = 0; k < end; k++) {
    const s = settingsBy[k]!
    const fg = fgAt[k]
    if (reqAt[k] != null) {
      // D697 p. 1: the energy counts only from blocks – a request without a block (the bar's) costs nothing since the whole cost (a block of
      // requests on the axis counts as any block); by the old rules its subcategory's cost an hour.
      if (k < wholeFrom) add(k, costsOf(s.categories[REQUEST_CATEGORY] ?? HOURLY_SETTINGS.categories[REQUEST_CATEGORY]!, null), 100)
      // The request breaks a regeneration (as in the day engine).
      if (fg) for (const x of Array.isArray(fg) ? fg : [fg]) behind(k, x, s)
    } else if (discAt[k] && k < wholeFrom) {
      // „Odcinam się” by the old rules: regeneration – quiet, a weighted blanket, warm light. Since the whole cost (D697 p. 1, D702) it is no cost of
      // its own: the blocks go on counting below, their positive costs stopped (`spend`).
      add(k, regenVariant(s, 'cisza'), 100)
    } else if (fg || groupAt[k]) {
      // Nothing in front but blocks of a parallel group behind: the one begun last is in front (D493, T1191).
      const main = fg ? (Array.isArray(fg) ? pickFront(fg, costAt, k) : fg) : groupAt[k]!
      frontSpan[k] = main
      spend(k, main, s, 100)
      // Beside a regeneration another fixed block waits (spec „Bloki”).
      if (Array.isArray(fg) && !isRegen(main)) for (const x of fg) if (x !== main && behind(k, x, s)) (behindAt[k] ??= new Set()).add(x.block.id)
    } else if (k < wholeFrom && day.rest[k] === REST_FREE && !fullAt?.[k] && !skippedAt?.[k]) {
      // Time without a block that is regeneration counts as „gra, film” (D146, T181) – only by the old rules (D696 p. 5: since, nothing); a minute
      // of a block left out changes nothing (D648).
      add(k, regenVariant(s, 'gra'), 100)
    }
    hasFront[k] = reqAt[k] != null || discAt[k] || fg || groupAt[k] ? 1 : 0
  }
  for (const x of spans) {
    if (!x.bg) continue
    for (let k = x.from; k < x.to; k++) {
      const s = settingsBy[k]!
      // Behind as a block of a parallel group: no cost behind a block of its own group (D476 – or nothing: then it is in front, counted above);
      // behind another block – its whole cost.
      if (x.why === 'group') {
        const front = frontSpan[k]
        // A request or „Odcinam się” in front: a fixed block of a group goes on behind at full cost, as any fixed one (T1209).
        if (!front && (reqAt[k] != null || discAt[k]) && !x.flexible && !isRegen(x)) {
          spend(k, x, s, x.legacy && isSession(x) ? 0 : 100)
          continue
        }
        // In front itself (nothing else there) – counted above.
        if (!front || front.block.id === x.block.id) continue
        // D476 – as then (begun before the whole cost, `hourly`): behind a block of its own group nothing; D696 p. 3 – its whole cost, as every block.
        if (x.hourly && (front.groupId === x.groupId || front.block.id === x.groupId)) continue
        // D654: begun before 1.38.1 – as then: set aside (its share) when flexible, or fixed of a category that may run behind a flexible block in
        // front; else sent behind – full cost; a session nothing.
        if (x.legacy) {
          const aside = x.flexible || (x.rules.background && front.flexible)
          spend(k, x, s, isSession(x) ? 0 : aside ? (x.bgPct ?? s.backgroundCostPct) : 100)
          continue
        }
      }
      // D654: begun before 1.38.1 – as then (a session behind a block in front nothing, alone its whole cost; sent behind – whole; else its share).
      if (x.legacy) {
        spend(k, x, s, isSession(x) ? (hasFront[k] ? 0 : 100) : x.why === 'forced' ? 100 : (x.bgPct ?? s.backgroundCostPct))
        continue
      }
      // D650, D651: every block in the background at its whole cost – begun or not, flexible or fixed, a session and a lecture too (no share of the
      // background any more, D202 gone); beside the block in front they add up. D647: one the forecast never runs (`full`) as well.
      spend(k, x, s, 100)
    }
  }
  const spent = spentWhole(day, spans, counted, costAt, now)
  const whole = spent.out
  // A minute of the old rules cuts what counts an hour at `SUM_CAP` (D568); D696 p. 7 – since, no cut.
  const perMin = pools((p) => raw[p].map((v, k) => (k < wholeFrom ? Math.max(-SUM_CAP, Math.min(SUM_CAP, v)) : v) + whole[p][k]!))
  if (before) for (const p of POOLS) perMin[p].set(before.perMin[p].subarray(0, now))

  // One-off costs: a switch into work or a project of another category than the foreground before (D205), the contact
  // of a request instead of a switch. Free: the first block after the first check-in, the same category (a resume after
  // a pause, a variant), a block back from the background or from behind another one (but not after a request). The
  // contact of a request counts from its start (a request going on now ends now in the forecast); a block of the
  // forecast begins after now.
  const charges: Array<Charge & { planned: boolean }> = []
  if (c0 != null) {
    for (const r of requests) if (r.from >= c0 && r.from <= now) charges.push({ at: r.from, kind: 'contact', of: `request:${r.id}`, planned: false })
    const keyAt = (k: number) => (reqAt[k] != null ? `request:${reqAt[k]}` : (frontSpan[k]?.block.id ?? null))
    let prev: { cat: string; request: boolean } | null = null
    let started = false
    const contacted = new Set<string>()
    let last: string | null = null
    for (let k = 0; k < end; k++) {
      const key = keyAt(k)
      if (key == null || key === last) {
        last = key
        continue
      }
      last = key
      const x = reqAt[k] != null ? null : frontSpan[k]!
      const cur = { cat: x ? x.cat : REQUEST_CATEGORY, request: x ? x.rules.kind === 'request' : true }
      if (k >= c0) {
        const planned = k > now || !!x?.planned
        if (x && cur.request) {
          if (!contacted.has(key)) charges.push({ at: k, kind: 'contact', of: key, planned })
        } else if (x && (x.rules.cls === 'work' || x.rules.kind === 'project')) {
          const returned = (x.returned && x.from === k) || !!behindAt[k - 1]?.has(x.block.id)
          const free = !started || (returned && !prev?.request) || prev?.cat === cur.cat
          if (!free) charges.push({ at: k, kind: 'switch', of: key, planned })
        }
        started = true
      }
      if (cur.request) contacted.add(key)
      prev = cur
    }
    // D696 p. 6: no one-off cost since the whole cost – only in the minutes of the old rules (one of the log in the minute of now, before the day's
    // first event of the new rules, too: it is written – the forecast's from now on are not).
    for (let i = charges.length - 1; i >= 0; i--) if (charges[i]!.at >= (charges[i]!.planned ? wholeFrom : firstNew)) charges.splice(i, 1)
  }

  // The states, minute by minute from the first check-in: the cost of the minute before, then at the minute a check-in,
  // the one-off costs and the signals (a signal's `before` already holds the costs of its minute).
  const vals = pools(() => new Int32Array(end + 1))
  const anchorsAt = new Map<number, EnergyEvent[]>()
  for (const e of events) {
    if (e.k !== 'energy.checkin' && e.k !== 'energy.checkinAuto' && e.k !== 'energy.signal' && e.k !== 'energy.relative') continue
    const k = idx(e.at)
    if (c0 == null || k < c0) continue
    anchorsAt.set(k, [...(anchorsAt.get(k) ?? []), e])
  }
  const costs: MinuteCosts = {
    perMin,
    charges: before ? [...before.charges.filter((ch) => chargeMinute(ch, now) <= now), ...charges.filter((ch) => chargeMinute(ch, now) > now)] : charges
  }
  const chargesAt = new Map<number, Charge[]>()
  for (const ch of costs.charges) {
    const k = chargeMinute(ch, now)
    chargesAt.set(k, [...(chargesAt.get(k) ?? []), ch])
  }
  if (c0 != null) {
    const cur: Record<Pool, number> = { head: 0, emotions: 0, senses: 0, body: 0 }
    // The four pools' arrays at hand (the minute loop's cost grows with the pools – D520): a minute without an anchor or a one-off cost
    // only takes the cost of the minute before.
    const [mh, me, ms, mb] = [perMin.head, perMin.emotions, perMin.senses, perMin.body]
    const [vh, ve, vs, vb] = [vals.head, vals.emotions, vals.senses, vals.body]
    for (let k = c0; k <= end; k++) {
      if (k > c0) {
        cur.head = clamp(cur.head - mh[k - 1]!)
        cur.emotions = clamp(cur.emotions - me[k - 1]!)
        cur.senses = clamp(cur.senses - ms[k - 1]!)
        cur.body = clamp(cur.body - mb[k - 1]!)
      }
      const anchors = anchorsAt.get(k)
      const once = chargesAt.get(k)
      if (anchors || once) {
        for (const e of anchors ?? []) {
          if (e.k !== 'energy.checkin' && e.k !== 'energy.checkinAuto') continue
          const st = checkinStates(e.answers)
          for (const p of POOLS) cur[p] = st[p] * UNIT
        }
        for (const ch of once ?? []) {
          const p: Pool = ch.kind === 'switch' ? 'head' : 'emotions'
          cur[p] = clamp(cur[p] - (ch.kind === 'switch' ? SWITCH_COST : CONTACT_COST) * UNIT)
        }
        for (const e of anchors ?? []) {
          if (e.k !== 'energy.signal' && e.k !== 'energy.relative') continue
          // An anchor of an older version (≤ 1.26) knew no body: the body goes on from its own state (T1523).
          if (e.before) for (const p of POOLS) if (e.before[p] !== undefined) cur[p] = clamp(toUnits(e.before[p]))
          const delta = anchorEffect(e, settingsBy[k]!.signalEffects)
          for (const p of POOLS) cur[p] = clamp(cur[p] + delta[p] * UNIT)
        }
      }
      vh[k] = cur.head
      ve[k] = cur.emotions
      vs[k] = cur.senses
      vb[k] = cur.body
    }
  }
  const reserveAt = (k: number) => settingsBy[Math.min(k, end)]!.reserve * UNIT

  // Descents up to now: the first moment at the reserve or below, or the first after rising above the reserve plus 5.
  const descents: Descent[] = []
  const atReserve = pools(() => false)
  const recorded = events.filter((e) => e.k === 'energy.reserve') as Array<Extract<EnergyEvent, { k: 'energy.reserve' }>>
  if (c0 != null) {
    for (const p of POOLS) {
      let at = false
      let lastAbove = -1
      const computed: number[] = []
      const rises: number[] = []
      for (let k = c0; k <= now; k++) {
        const v = vals[p][k]!
        const r = reserveAt(k)
        if (!at && atOrBelowReserve(v, r)) {
          at = true
          computed.push(k)
        } else if (at && v > r + HYSTERESIS * UNIT) {
          at = false
          rises.push(k)
        }
        if (v > r + HYSTERESIS * UNIT) lastAbove = k
      }
      const mine = recorded.filter((e) => e.pool === p).map((e) => ({ at: idx(e.at), silent: e.silent === true }))
      for (const r of mine) descents.push({ pool: p, at: r.at, recorded: true, silent: r.silent, message: false })
      // A computed descent is the registered one when a registered descent lies between the rises around it.
      for (const t of computed) {
        const before = Math.max(-1, ...rises.filter((x) => x < t))
        const after = Math.min(OPEN, ...rises.filter((x) => x > t))
        if (mine.some((r) => r.at > before && r.at < after)) continue
        descents.push({ pool: p, at: t, recorded: false, silent: !moduleAt(t), message: false })
      }
      // The module off: no reactions, the colour neither.
      atReserve[p] = enabled && (at || mine.some((r) => r.at > lastAbove))
    }
  }
  descents.sort((a, b) => a.at - b.at || POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool))
  for (const p of POOLS) {
    const first = descents.find((d) => d.pool === p && !d.silent)
    if (first) first.message = true
  }

  // The forecast: only a warning in the plan (spec) – the lowest state and the reserve (D689, D690), both to the end of the axis (after the bedtime too).
  let forecast: EnergyState['forecast'] = null
  let drops: EnergyState['drops']
  const warnings: string[] = []
  if (c0 != null && enabled) {
    const min = pools(() => Number.POSITIVE_INFINITY)
    const at = pools<number | null>(() => null)
    for (const p of POOLS) {
      for (let k = now; k <= end; k++) {
        const v = vals[p][k]!
        min[p] = Math.min(min[p], v)
        if (at[p] == null && atOrBelowReserve(v, reserveAt(k))) at[p] = k
      }
    }
    forecast = { min: pools((p) => min[p] / UNIT), reserveAt: at }
    if (POOLS.some((p) => at[p] != null)) warnings.push('prognoza energii na poziomie rezerwy')
    // D690, D691: the first descent of each pool after now and the block that costs the most in it in the minute before; a day gone by entirely – the
    // first descent of its day (T-e3: its history keeps the ring, a later block never gets it).
    const ownerOf = (p: Pool, m: number): string | null => {
      let best: { id: string; units: number; bg: boolean; from: number } | null = null
      const seen = new Set<string>()
      for (const x of spans) {
        const id = x.block.id
        if (x.from > m || m >= x.to || seen.has(id)) continue
        seen.add(id)
        const units = x.hourly ? (hourlyAt.get(m)?.get(id)?.[p] ?? 0) : spent.of(id, m)[p]
        if (units <= 0) continue
        // Of equal costs: in front before behind, the later begun, the smaller id (as the tile of every axis – T2567).
        const better = !best || units > best.units || (units === best.units && ((!x.bg && best.bg) || (x.bg === best.bg && (x.from > best.from || (x.from === best.from && id < best.id)))))
        if (better) best = { id, units, bg: x.bg, from: x.from }
      }
      return best?.id ?? null
    }
    drops = []
    for (const p of POOLS) {
      // D690 (the range of the warning): a pool at the reserve or below it now – a descent „now”, its block the one that costs the most in it now; it
      // never hides a later one – the pool may rise above the reserve and come down again (the next ring, the place of N3).
      if (now < end && now >= c0 && atOrBelowReserve(vals[p][now]!, reserveAt(now))) drops.push({ pool: p, at: now, id: ownerOf(p, now) })
      for (let k = (now >= end ? c0 : Math.max(now, c0)) + 1; k <= end; k++) {
        if (!atOrBelowReserve(vals[p][k]!, reserveAt(k)) || atOrBelowReserve(vals[p][k - 1]!, reserveAt(k - 1))) continue
        drops.push({ pool: p, at: k, id: ownerOf(p, k - 1) })
        break
      }
    }
    drops.sort((a, b) => a.at - b.at || POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool))
  }

  const series = pools((p) => {
    const out = new Float64Array(end + 1).fill(Number.NaN)
    if (c0 != null) for (let k = c0; k <= end; k++) out[k] = vals[p][k]! / UNIT
    return out
  })
  const nowUnits = c0 != null ? pools((p) => vals[p][now]!) : null
  // D641: where the curve stands on assumed blocks – their parts in front (or behind their group), from the check-in up to now, joined where they touch.
  let assumedSpans: EnergyState['supposed']
  if (c0 != null && supposed?.size) {
    const parts = spans
      .filter((x) => x.supposed && x.why !== 'planned')
      .map((x) => ({ from: Math.max(x.from, c0), to: Math.min(x.to, now) }))
      .filter((x) => x.to > x.from)
      .sort((a, b) => a.from - b.from)
    const joined: Array<{ from: number; to: number }> = []
    for (const x of parts) {
      const last = joined.at(-1)
      if (last && x.from <= last.to) last.to = Math.max(last.to, x.to)
      else joined.push({ ...x })
    }
    if (joined.length) assumedSpans = joined
  }
  const energy: EnergyState = {
    known: c0 != null,
    enabled,
    offToday,
    checkinAt: c0,
    ...(accepted ? { accepted: true as const } : {}),
    now: nowUnits && pools((p) => nowUnits[p] / UNIT),
    shown: nowUnits && pools((p) => shownOf(nowUnits[p])),
    reserve: settingsBy[now]!.reserve,
    atReserve,
    descents,
    forecast,
    ...(drops ? { drops } : {}),
    variants: opts.calibration !== true,
    charges: costs.charges
      .filter((ch) => !ch.planned)
      .map(({ planned: _planned, ...ch }) => ch)
      .sort((a, b) => a.at - b.at),
    series,
    runs: spans
      .filter((x) => x.to > x.from)
      .map((x) => ({ id: x.block.id, from: x.from, to: x.to, bg: x.bg, forecast: x.planned && !x.supposed, ...(x.supposed ? { supposed: true as const, ...(x.plan ? { plan: x.plan } : {}) } : {}) })),
    ...(assumedSpans ? { supposed: assumedSpans } : {}),
    ...(opts.assumePlan ? { assumedPlan: true as const } : {}),
    warnings
  }
  return { energy, costs }
}

/** Descents the leader writes now ('energy.reserve'): computed, not yet registered. Instants. */
export function newDescents(grid: Grid, energy: EnergyState): Array<{ pool: Pool; at: number; silent: boolean }> {
  return energy.descents.filter((d) => !d.recorded).map((d) => ({ pool: d.pool, at: atOf(grid, d.at), silent: d.silent }))
}

/**
 * D642: where the forecast puts a tile's block – the place the day's logic reads (a free hour of Ctrl+N, the end „ok.” of the panel, the end of a
 * full group of D492); the tile may be drawn elsewhere (`forecastAt` – a block assumed at its plan's place, `supposedOf`).
 */
export const forecastPlace = (t: { startMin: number; endMin: number; forecastAt?: { startMin: number; endMin: number } | undefined }): { startMin: number; endMin: number } =>
  t.forecastAt ?? { startMin: t.startMin, endMin: t.endMin }

/**
 * D642: whether the axis of „Dziś” and today's column draw the plan's assumed blocks at their plan's place (`supposedOf`): the day is `today` and
 * its energy, as counted, has the module on. What reads a tile's place for a change of it (a shift, a drag of a group, where a drop shows a block)
 * asks this too, so the change starts where the tile stands.
 */
export const assumedDrawn = (day: { ctx: Pick<DayContext, 'date'>; energy?: Pick<EnergyState, 'enabled'> | undefined }, today: string): boolean => day.ctx.date === today && day.energy?.enabled === true
