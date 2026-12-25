/**
 * The week (D356, spec „Etap 2” – „Horyzont”): seven days from Monday on one axis of hours – each with its type, its
 * blocks (the plan; on days gone by – as it was), whether the boundary was kept and the regeneration against its minimum;
 * only a view. One count of a day (`horizonDay`) gives the column and the measures of the month's goals (`goals.ts`):
 * hours of study, the minimum of regeneration reached, the trading sessions without an extension and outside no plan.
 *
 * A day gone by is counted as its grade counts it (T553): a frozen one up to the events its freeze names, with the
 * boundary, the extension and the regeneration of its stored grade (its axis shows a correction made after the freeze,
 * as the day's own plan does); one not frozen yet with all its events as it would freeze now – preliminary. Today
 * counts live, a day to come from its plan (templates, lectures, sessions, the day's file – a „zjazd” marked in the
 * calendar). Pure, one `computeDay` a day (no loop over minutes with a full forecast).
 */
import { namedById, namedOf, namedOfPlan, type NamedBlock } from '../blockName'
import { blockCosts, type TileCost } from '../model/blockCosts'
import { begunCosts, costChangesOf, costEditable } from './costChange'
import { isKnown } from '../model/events'
import type { Step } from '../model/steps'
import type { PlanBlock } from '../model/plan'
import type { Costs } from '../model/categories'
import type { BoundaryOutcome } from './outcome'
import { dayOutcome } from './outcome'
import { blockInfos, movableBlock, plannedSpan, type BlockInfo } from './blocks'
import { isAhead } from './moveAhead'
import { pastEdges, pastGaps, type PastEdges, type PastHours } from './pastFix'
import { restMovesKind, restShiftable } from './pushApart'
import { restStartBack } from './restStarts'
import { supposedOf } from './energy'
import { columnEnergy, type EnergyTrack } from './energyTrack'
import { namingOf } from './context'
import { snapshotEntries } from './createDay'
import { computeDay, routineCostsIn, wholeSettingsAt, type DayContext, type DayState } from './day'
import { foldFacts, isPassive, lastRunEnd, OPEN, pausedPlaceOf, ranMinutes, type BlockFact } from './facts'
import { countedEvents, isFreeDay } from './freeze'
import { atOf, gridOf } from './grid'
import { plannedEndOf } from './timer'
import { parkedHow, parkedItems, type ParkedHow } from './parked'
import { dayEnd, logicalMinuteOf } from '../time/day'
import { addDays } from '../time/zone'

/** The categories whose blocks are study (D356: „Nauka” and „Oglądanie wykładu”; no classes, lectures nor „zjazdy”). */
export const STUDY_CATEGORIES: ReadonlySet<string> = new Set(['nauka', 'ogladanie'])

/** Where the day stands against today. */
export type HorizonWhen = 'past' | 'today' | 'future'

/**
 * How a block stands on the axis: `ran` – begun and over (on a day gone by: everything begun), `running` – runs now,
 * `paused` – today, begun and paused (not ended): it stands up to the end of its last run and may still go on,
 * `planned` – still to come, `missed` – not begun and its time gone, `parked` / `cancelled` – taken off the day before
 * it began.
 */
export type HorizonBlockState = 'ran' | 'running' | 'paused' | 'planned' | 'missed' | 'parked' | 'cancelled'

export interface HorizonBlock {
  id: string
  /** What names it (`blockName` in the window – the same name as on the day's axis; never an id). */
  named: NamedBlock
  /** D713: its own „Regeneracja po bloku” (a block of the plan; the window of its tile's cost shows the switch). Absent – none of its own. */
  regenAfter?: PlanBlock['regenAfter']
  categoryId: string
  /** Logical minutes of the day (00:00–03:59 of the night after: +1440). */
  startMin: number
  endMin: number
  state: HorizonBlockState
  /** Begun outside the plan („Pracuję”, a block begun by hand) or taken out of it after it began (D336). */
  outsidePlan: boolean
  background: boolean
  /** Its steps with the ticks of the day (D440) – the counter „✓ 3/4” on the tile; absent – none. */
  steps?: Step[]
  /**
   * It may be dragged to another place or another day (D417: the rule of „Dziś”, D305 – `movableBlock`; never on a day gone
   * by); absent – not.
   */
  movable?: true
  /**
   * D706 (T – „Tydzień” and „3 dni” as „Dziś”): a block of today gone by (begun – over or paused –, or passed not begun) that is not `movable`:
   * dragged alone to now or later today, or to a day to come (`aheadBlock`); absent – not.
   */
  ahead?: true
  /** Fixed in the plan (its hour is fixed: a meeting, a lecture, a class of a „zjazd”, a session); absent – flexible. */
  fixed?: true
  /**
   * What „Przesuń resztę dnia o…” of the columns moves (N17, T2494; never on a day gone by) – the engine's rule of the rest (D736 – `restShiftable`):
   * a block of any kind – flexible, fixed, protected, in the background –, of its own hour or „po bloku” (D672); not a session (one waiting for
   * „Zacznij” too), a lecture, a class, a commute (D738), nor one begun (but today one that began by itself, untouched since – D1082), parked or
   * cancelled; today every one not begun of such a kind (T6241, replacing T3705); absent – not. (The name is of before D736, when it was the push
   * apart's `pushable`.)
   */
  pushable?: true
  /**
   * T6246 (T6240): today a begun block of the plan (not paused at another place) – its plan's place (a logical minute): selected, „Przesuń resztę
   * dnia o…” takes from there the tiles drawn at their plan's place (`supposed`), as `restIn` counts them; absent – none.
   */
  restFrom?: number
  /** A trading session (a category of the kind „sesja”, D192); absent – not. */
  session?: true
  /** Beside the block with this id – the first block of its group of parallel blocks (D492); absent – none. */
  alongside?: string
  /** The cost per hour on its tile (D501): what counts, the category's, own or not, and whether it may be changed there; absent – not told. */
  cost?: TileCost
  /**
   * D642, D644: today's column with its strip – a block of the plan not begun whose hour passed, drawn at its plan's place (`startMin` – `endMin`), where
   * the energy counts it (`supposedOf`), with the dashed frame „zakładany”; absent – not.
   */
  supposed?: true
  /** D642: where the forecast puts it when it is drawn elsewhere (`supposed`) – the place the logic reads (`forecastPlace`); absent – where it is drawn. */
  forecastAt?: { startMin: number; endMin: number }
  /** The length of its block in the plan (`PlanBlock.durationMin`; the tile shows where it runs or the forecast puts it) – the mark of D656 compares it with its template's; absent – outside the plan. */
  durationMin?: number
  /** Its plan's length was set by a variant (D313, `PlanBlock.byVariant`) – no mark of the length (D656, as D649); absent – not. */
  byVariant?: true
  /**
   * The block as its day got it – its snapshot's cost (null – none of its own) and length (a day to come: the snapshot counted from its templates now): a
   * template's change after the day was made is not the day's (D656, D657); absent – not in the snapshot.
   */
  made?: { costs: Costs | null; durationMin: number }
  /** D1119: a template's block the day's file puts elsewhere than the template did (`DayContext.movedBlocks`) – its menu offers the hour for good; absent – not. */
  hourChanged?: true
  /**
   * D1114: gone by and drawn where it was – what the edges of its tile may do with the hours it really had (`pastEdges`, as „Dziś”); absent – not past,
   * or nobody draws the tiles.
   */
  past?: PastEdges
}

/** The day's work against its budget (minutes, spec „Budżet pracy”): run so far and forecast from now; a day gone by – as written. */
export interface HorizonBudget {
  workMin: number
  limitMin: number
}

/**
 * The boundary of the day: kept, broken, without data (the grade's words); `free` – a free day (not in „x z y”);
 * `open` – today, not over (a day closed already – the ritual, „Jak zapisano” – has its outcome); null – a day to come.
 */
export type HorizonBoundary = BoundaryOutcome | 'free' | 'open' | null

export interface HorizonRegen {
  /** Toward the minimum so far (a day gone by: as graded; a day to come: 0). */
  towardMin: number
  requiredMin: number
  /** The minimum reached (only a minimum of 30 min and more counts, spec „Nagrody”). */
  reached: boolean
}

/** Trading sessions of a day (blocks of a category of the kind „sesja”). */
export interface SessionCount {
  /** From the plan, over, without an extension: no „Przedłuż” and no minute outside its planned window. */
  clean: number
  /** From the plan, over, with an extension. */
  extended: number
  /** Begun outside the plan (see `sessionsOf`). */
  outsidePlan: number
}

/** How the day's log was read: whole, without some computer's log (its numbers may be short), not at all now. */
export type HorizonRead = 'full' | 'partial' | 'unknown'

export interface HorizonDay {
  date: string
  when: HorizonWhen
  read: HorizonRead
  /** The type in force (after a change of type during the day – the new one); null when not read. */
  dayType: string | null
  /** The template the day was made from (its snapshot's; null – none, or not read): the attachments of its blocks show on the tiles (D410). */
  templateId: string | null
  /** Frozen: its grade is final; a day gone by from the ritual's first day and not frozen is preliminary (`goalsProgress`). */
  frozen: boolean
  blocks: HorizonBlock[]
  /** The wake and the bedtime's forecast (logical minutes); null when not read. */
  wakeMin: number | null
  bedtimeMin: number | null
  boundary: HorizonBoundary
  extensionMin: number
  /**
   * Null: not read, or a day gone by without your presence on any computer (no data – as „Strona B”, T554; a stationary
   * „zjazd”, whose plan is its record, has it).
   */
  regen: HorizonRegen | null
  /** Minutes of study blocks run (today: so far). */
  studyMin: number
  sessions: SessionCount
  /** The energy's curve of the column (D417, `columnEnergy`); null – not known (no check-in), the module off, or not read. */
  energy: EnergyTrack | null
  /** Work against the budget (D418 – the load of a day of the month); null – not read, or a day gone by nobody used. */
  budget: HorizonBudget | null
  /** D1040, D1047: the day's list „Zaparkowane” („Zaparkowane: N” of its column, unfolded – each dragged onto a day's axis); absent – none. */
  parked?: HorizonParked[]
  /** D1114: the empty stretches gone by that ask „co tu było?” (`pastGaps`, logical minutes); absent – none, or nobody draws the tiles. */
  gaps?: PastHours[]
}

/** A block of a day's list „Zaparkowane” as the columns show it (D1047). */
export interface HorizonParked {
  id: string
  named: NamedBlock
  categoryId: string
  how: ParkedHow
  restMin: number
  moves: number
  workEnd: boolean
  askCancel: boolean
}

/** A frozen day: the events its freeze counted and its stored grade. */
export interface FrozenDay {
  know: Record<string, number>
  grade: Record<string, unknown>
}

const NO_SESSIONS: SessionCount = { clean: 0, extended: 0, outsidePlan: 0 }

/** A day whose log cannot be read now: no blocks, no measures. */
export function unknownDay(date: string, when: HorizonWhen): HorizonDay {
  return { date, when, read: 'unknown', dayType: null, templateId: null, frozen: false, blocks: [], wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { ...NO_SESSIONS }, energy: null, budget: null }
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const BOUNDARIES: readonly string[] = ['kept', 'broken', 'noData']

/** What a stored grade says of the boundary and the regeneration (a field missing or broken: null – counted instead). */
export function storedOutcome(grade: Readonly<Record<string, unknown>>): { boundary: BoundaryOutcome | null; free: boolean | null; extensionMin: number | null; regen: HorizonRegen | null } {
  const r = grade.regen
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const regen = isPlain(r) && num(r.towardMin) != null && num(r.requiredMin) != null && typeof r.reached === 'boolean' ? { towardMin: r.towardMin as number, requiredMin: r.requiredMin as number, reached: r.reached } : null
  return {
    boundary: BOUNDARIES.includes(grade.boundary as string) ? (grade.boundary as BoundaryOutcome) : null,
    free: typeof grade.free === 'boolean' ? grade.free : null,
    extensionMin: num(grade.extensionMin),
    regen
  }
}

/**
 * The end of a begun block on the axis: its end; a run still open – up to now (today) or its planned end (as the day's
 * axis; on a day gone by nobody ended it – as written, by its plan); paused and not ended – the end of its last run.
 */
function begunEnd(state: DayState, info: BlockInfo, f: BlockFact, nowIdx: number | null): number {
  if (f.endedAt != null) return f.endedAt
  return lastRunEnd(f) ?? Math.max(nowIdx ?? f.startedAt!, plannedEndOf(state, info, f))
}

/** How a begun block stands: today – running (a run open), paused (no run open, not ended) or over; a day gone by – over. */
function begunState(f: BlockFact, when: HorizonWhen): HorizonBlockState {
  if (when !== 'today' || f.endedAt != null) return 'ran'
  return f.runs.some((r) => r.to === OPEN) ? 'running' : 'paused'
}

/**
 * What the curve of a day's energy is counted with (T966): `curve` false – none (the goals, „Agenda” – T914, T954; the month counts
 * it for the dot of its days – N21, T2601); `costs` – the cost on the blocks' tiles (D501, T1305: only the columns of „Tydzień” and
 * „3 dni” draw tiles; the month has the curve without them – T2608), as `curve` when not given; `moduleOn` – the energy module as
 * the settings have it now, for today and a day to come (a day gone by has its own – `gradeEnergy`, T950). `curve` and `moduleOn`
 * default to true. `assumePlan` – the curve for the strip of today's column (D641: the plan's blocks not begun before now as if they ran by the plan;
 * D647: the flexible ones planned in the background before now at their whole cost – `columnEnergy`) and today's tiles at their plan's place (D642);
 * with the curve and the module on only. The month's dot and its bars and „Agenda” count without it (the facts, the forecast's places); a day to
 * come needs none (D652: its blocks planned in the background are in the day's energy). Default false.
 */
export interface HorizonEnergy {
  curve?: boolean
  costs?: boolean
  moduleOn?: boolean
  assumePlan?: boolean
}

/**
 * The energy module of a day gone by for its curve (T950): its grade's (`modules.energy` – on all day, or off at some moment:
 * off all day, or its own switches in its log decide), else on – a day not frozen has a check-in only if the module was on.
 */
function gradeEnergy(frozen: FrozenDay | null): boolean {
  const m = frozen && isPlain(frozen.grade.modules) ? frozen.grade.modules.energy : undefined
  return typeof m === 'boolean' ? m : true
}

/** A trading session: a block of a category of the kind „sesja” (D192, D467). */
const isSessionBlock = (b: BlockInfo): boolean => b.rules.kind === 'session'

/**
 * The blocks of the day on the axis, as the day's own axis places them (`dayAxis`): a begun block where it ran, one still
 * to come today where the forecast puts it, otherwise at its planned time (an anchored one after its anchor); blocks
 * begun outside the plan where they ran.
 */
function axisBlocks(ctx: DayContext, state: DayState, when: HorizonWhen, withCosts: boolean, assumePlan: boolean): HorizonBlock[] {
  const g = state.grid
  const lm = (idx: number) => logicalMinuteOf(ctx.date, atOf(g, idx))
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const nowIdx = when === 'today' ? state.now : null
  const placed = new Map(state.forecast.map((p) => [p.block.id, p]))
  // D642: today's column with its strip (`assumePlan` – the energy drawn with the plan's blocks assumed, the module on) – a block of the plan not begun whose
  // hour passed stands at its plan's place, where the drawing of the energy counts it (D641, `supposedOf` – the same blocks); what it is and may do (its
  // state, drag, cost) stays as where the forecast puts it. „Agenda” and the month – where the forecast puts it.
  const supposed = assumePlan && when === 'today' ? supposedOf(state) : null
  // D478: a block a start swapped with waits, paused, where the forecast puts the rest of it – as „Dziś” draws it.
  const swapped = (f: BlockFact) => (nowIdx != null && pausedPlaceOf(f) != null ? placed.get(f.id) : undefined)
  const naming = namingOf(ctx, state.facts)
  // D501: the cost on the tile – a begun block's as the engine counts it now (its start, its changes), another's as planned; changed there
  // on a day not gone by: a block still to come (into the plan), a begun one until it ends (from now on) – `costEditable`.
  const changes = withCosts ? costChangesOf(ctx, state.facts) : new Map()
  // A block not begun as the energy counts it (D697 p. 3 – the update day: the starting costs of 1.39 as the wholes of now, `wholeSettingsAt`).
  const wholeCategories = wholeSettingsAt(ctx.snapshot, state.facts, state.now).categories
  const tileCost = (info: BlockInfo, st: HorizonBlockState): TileCost => {
    const f = state.facts.blocks.get(info.id)
    const costs = f?.startedAt != null ? begunCosts(ctx, state, info, changes) : blockCosts(info, wholeCategories, info.rules)
    return { ...costs, edit: costEditable(f, when === 'past', st === 'missed'), ...(info.inPlan && f?.startedAt == null ? { noEnergy: info.noEnergy === true } : info.noEnergy === true ? { noEnergyKept: true as const } : {}) }
  }
  const out: HorizonBlock[] = []
  const madeById = new Map(ctx.snapshot.blocks.map((b) => [b.id, b]))
  const movedIds = new Set(ctx.movedBlocks ?? [])
  // D706: today's blocks gone by that drag to now or later (`HorizonBlock.ahead`).
  const aheadIds = new Set<string>()
  const push = (info: BlockInfo, named: NamedBlock, from: number, to: number, st: HorizonBlockState, outsidePlan: boolean, steps?: Step[], movable = false, pushes = false, at = { from, to }, plan?: Pick<PlanBlock, 'durationMin' | 'byVariant' | 'regenAfter'>, restFrom?: number) => {
    const made = plan ? madeById.get(info.id) : undefined
    const moved = at.from !== from || at.to !== to
    out.push({
      id: info.id,
      named,
      categoryId: info.categoryId,
      startMin: lm(at.from),
      endMin: lm(Math.max(at.to, at.from + 1)),
      ...(moved ? { forecastAt: { startMin: lm(from), endMin: lm(Math.max(to, from + 1)) } } : {}),
      state: st,
      outsidePlan,
      background: info.bg,
      ...(steps?.length ? { steps } : {}),
      ...(movable ? { movable: true as const } : {}),
      ...(aheadIds.has(info.id) ? { ahead: true as const } : {}),
      ...(pushes ? { pushable: true as const } : {}),
      ...(restFrom != null ? { restFrom: lm(restFrom) } : {}),
      ...(info.fixed ? { fixed: true as const } : {}),
      ...(isSessionBlock(info) ? { session: true as const } : {}),
      ...(info.alongside != null ? { alongside: info.alongside } : {}),
      ...(withCosts ? { cost: tileCost(info, st) } : {}),
      ...(supposed?.has(info.id) ? { supposed: true as const } : {}),
      ...(plan ? { durationMin: plan.durationMin, ...(plan.byVariant ? { byVariant: true as const } : {}), ...(plan.regenAfter ? { regenAfter: plan.regenAfter } : {}) } : {}),
      ...(made ? { made: { costs: made.costs, durationMin: made.durationMin } } : {}),
      ...(plan && movedIds.has(info.id) ? { hourChanged: true as const } : {})
    })
  }
  for (const p of ctx.plan) {
    const info = byId.get(p.id)
    if (!info) continue
    const f = state.facts.blocks.get(p.id)
    // As in „Dziś” (`namedOfPlan`): also its own name (D357, D430) and its task (D384 – the task's title, D431).
    const named = namedOfPlan(p)
    if (f?.startedAt != null) {
      const sw = swapped(f)
      const end = sw?.to ?? begunEnd(state, info, f, nowIdx)
      // Gone by: ended, or paused after its plan's end (one a start swapped with waits where the forecast puts it – not gone by) – `isAhead`.
      if (nowIdx != null && isAhead(info, f, placed.get(p.id), plannedSpan(info, byId)?.end ?? null, nowIdx, end)) aheadIds.add(p.id)
      // D1082 (T6242): today a block that began by itself, untouched since, goes back to „not begun” and with the rest – it moves it.
      const back = when === 'today' && restMovesKind(info) && restStartBack(ctx, state, p.id, ctx.now) != null
      // T6246: its plan's place – the rest from it counts the tiles drawn at their plan's place from there (T6240).
      const restFrom = when === 'today' && pausedPlaceOf(f) == null ? plannedSpan(info, byId)?.start : undefined
      push(info, named, sw?.from ?? f.startedAt, end, begunState(f, when), false, p.steps, false, back, undefined, p, restFrom)
      continue
    }
    // D1040, D1047: a block parked before it began is no tile of the column – it stands in „Zaparkowane: N” (`parked`); cancelled from there – a cancelled one.
    if (parkedHow(f) === 'unstarted') continue
    const gone: HorizonBlockState | null = f?.cancelledAt != null ? 'cancelled' : null
    const span = plannedSpan(info, byId)
    const fc = gone == null && nowIdx != null ? placed.get(p.id) : undefined
    const from = fc?.from ?? span?.start
    const to = fc?.to ?? span?.end
    if (from == null || to == null) continue
    const st: HorizonBlockState = gone ?? (when === 'past' || (nowIdx != null && to <= nowIdx) ? 'missed' : 'planned')
    // D417: as „Dziś” drags it (`movableBlock`, where the axis shows its end); a day gone by stays as it was.
    const assumed = supposed?.get(p.id)
    // A block not begun – gone by when its plan's end passed (the forecast may hold one „po bloku” at now) – `isAhead`.
    if (nowIdx != null && !movableBlock(info, f, to, nowIdx) && isAhead(info, f, placed.get(p.id), span?.end ?? null, nowIdx, to)) aheadIds.add(p.id)
    // T3709: today only a block the rest of the day takes (`restIn`) – since T6241 (replacing T3705) every one not begun of a kind it moves: one the
    // forecast has no place for (in the background, its plan over or not; a fixed one or one waiting for „Zacznij” past its window) by its plan.
    push(info, named, from, to, st, false, p.steps, when !== 'past' && movableBlock(info, f, to, nowIdx), when !== 'past' && restShiftable(info, state.facts), assumed ? { from: assumed.from, to: assumed.to } : { from, to }, p)
  }
  for (const info of state.blocks) {
    if (info.inPlan) continue
    const f = state.facts.blocks.get(info.id)
    if (!f || f.startedAt == null) continue
    const sw = swapped(f)
    push(info, namedById(info.id, naming) ?? namedOf(info), sw?.from ?? f.startedAt, sw?.to ?? begunEnd(state, info, f, nowIdx), begunState(f, when), true)
  }
  return out.sort((a, b) => a.startMin - b.startMin || (a.id < b.id ? -1 : 1))
}

/**
 * Minutes of study blocks run (D356, T554): today up to now; on a day gone by every run whole, and a run nobody ended up
 * to the block's planned end – where the axis ends it (never on to 04:00).
 */
function studyMinutes(state: DayState, when: HorizonWhen): number {
  let sum = 0
  for (const b of state.blocks) {
    if (!STUDY_CATEGORIES.has(b.categoryId)) continue
    const f = state.facts.blocks.get(b.id)
    if (f?.startedAt == null) continue
    if (when === 'today') sum += ranMinutes(f, state.now)
    else for (const r of f.runs) sum += Math.max(0, (r.to === OPEN ? begunEnd(state, b, f, null) : r.to) - r.from)
  }
  return sum
}

/**
 * The trading sessions of a day (D356, D360 „sesje bez przedłużenia i bez sesji poza planem”, T554). A session is a begun
 * block of a category of the kind „sesja” (the session layer, a block of the template, one added by hand).
 * From the plan: in the day's plan now and there from the day's snapshot (the template, the session layer, a session the
 * answer „tak” added) or from the plan you approved with the boundary – the approval in force, the last one not opened
 * again (as `blockInfos`); one that names no blocks (a change of type) or none in force – the plan as it is. Any other
 * begun session is outside the plan: added after the approval, begun outside the plan, or taken out of the plan after it
 * began (D336 – as the axis shows it). A session from the plan counts once over (ended; on a day gone by – begun): with
 * an extension when it has a „Przedłuż” or its run went on past its planned end as the engine counts it (`plannedEndOf`:
 * a fixed one – its window, a later start not moving it; another – its start, planned length, pauses and extensions), so
 * a session begun 5 min late and run for its length is without one; else without.
 */
export function sessionsOf(ctx: DayContext, state: DayState, when: HorizonWhen): SessionCount {
  const out = { ...NO_SESSIONS }
  if (when === 'future') return out
  const last = state.facts.approvals.at(-1)
  const approved = last && last.undoneAt == null && last.plan ? new Set(last.plan) : null
  const snap = snapshotEntries(ctx.snapshot, ctx.date)
  for (const b of state.blocks) {
    if (b.rules.kind !== 'session') continue
    const f = state.facts.blocks.get(b.id)
    if (!f || f.startedAt == null) continue
    const planned = b.inPlan && (snap(b.id) != null || (approved ? approved.has(b.id) : true))
    if (!planned) {
      out.outsidePlan++
      continue
    }
    if (f.endedAt == null && when !== 'past') continue
    const plannedEnd = plannedEndOf(state, b, f)
    // A run still open on a day gone by (nobody ended it): as written – it ended by its plan.
    const ranTo = Math.max(...f.runs.map((r) => (r.to === OPEN ? plannedEnd : r.to)))
    if (f.extends.length > 0 || ranTo > plannedEnd) out.extended++
    else out.clean++
  }
  return out
}

/** D1114: the blocks of the axis with the edges of those gone by – ended, missed, or drawn at their plan's place (`supposed`); as `dayAxis`. */
function withPast(state: Pick<DayState, 'grid' | 'now' | 'blocks' | 'facts'>, blocks: HorizonBlock[]): HorizonBlock[] {
  return blocks.map((b) => {
    const past = b.state === 'ran' || b.state === 'missed' || b.supposed ? pastEdges(state, b.id) : null
    return past ? { ...b, past } : b
  })
}

/**
 * One day of the horizon (`when` – against today; `frozen` – a frozen day's freeze), counted once: its column of the week
 * and its measures of the month's goals, the curve of its energy (D417, `HorizonEnergy`) and its work against the budget (D418).
 */
export function horizonDay(ctx: DayContext, when: HorizonWhen, frozen: FrozenDay | null = null, opts: HorizonEnergy = {}): HorizonDay {
  const curve = opts.curve !== false
  const costs = opts.costs ?? curve
  const moduleOn = opts.moduleOn !== false
  const past = when === 'past'
  // D641, D642: today's strip of a column with the plan's blocks assumed, and its tiles where it counts them – only with the curve and the module on.
  const assumePlan = opts.assumePlan === true && curve && moduleOn && when === 'today'
  if (past && !ctx.events.length && ctx.snapshot.dayType !== 'zjazd-stacjonarny') return quietDay(ctx, costs)
  // A day gone by as its grade counts it (as written, to its end); a frozen one up to the events its freeze named.
  const counted: DayContext = past ? { ...ctx, events: frozen ? countedEvents(ctx.events, frozen.know) : ctx.events, now: Math.max(ctx.now, dayEnd(ctx.date)), asWritten: true } : ctx
  const state = computeDay(counted)
  const g = state.grid
  const o = dayOutcome(state)
  const stored = frozen ? storedOutcome(frozen.grade) : null
  const lm = (idx: number) => logicalMinuteOf(ctx.date, atOf(g, idx))
  const closedFree = state.facts.closed?.how === 'free'
  const presence = counted.events.some((e) => isKnown(e) && e.k === 'presence.first')
  let boundary: HorizonBoundary
  let regen: HorizonRegen | null
  let extensionMin = state.extensionMin
  if (past) {
    const free = stored?.free ?? isFreeDay(state, counted.events)
    boundary = free ? 'free' : (stored?.boundary ?? o.boundary)
    extensionMin = stored?.extensionMin ?? state.extensionMin
    const r = stored?.regen ?? o.regen
    regen = presence || state.dayType === 'zjazd-stacjonarny' ? { towardMin: r.towardMin, requiredMin: r.requiredMin, reached: r.reached } : null
  } else if (when === 'today') {
    // Closed already (the ritual, „Jak zapisano”, „Nie pamiętam”): what the day came to, no longer „w toku”.
    boundary = state.dayType === 'wolne' || closedFree ? 'free' : state.facts.closed ? o.boundary : 'open'
    regen = { towardMin: o.regen.towardMin, requiredMin: o.regen.requiredMin, reached: o.regen.reached }
  } else {
    boundary = state.dayType === 'wolne' ? 'free' : null
    extensionMin = 0
    regen = { towardMin: 0, requiredMin: state.regen.requiredMin, reached: false }
  }
  // The axis of a frozen day shows corrections made after its freeze too (as the day's own plan does); its measures do not.
  const late = frozen != null && ctx.events.some((e) => e.n > (frozen.know[e.c] ?? -1) && e.k !== 'day.freeze' && !isPassive(e))
  const axis = late ? { ctx: { ...counted, events: ctx.events }, state: computeDay({ ...counted, events: ctx.events }) } : { ctx: counted, state }
  // Drawn with the axis it lies under (a frozen day's later corrections too); not counted when nobody draws it. A day gone
  // by with its module of that day (T950): its grade's; not frozen – on (its check-in was given with the module on, and
  // its own switches in its log decide the rest).
  const energy = curve ? columnEnergy(axis.ctx, axis.state, when, past ? gradeEnergy(frozen) : moduleOn, assumePlan) : null
  const naming = namingOf(axis.ctx, axis.state.facts)
  const parked = parkedItems(axis.ctx, axis.state).map(
    (it): HorizonParked => ({ id: it.id, named: it.block ? namedOfPlan(it.block) : (namedById(it.id, naming) ?? namedOf(it.info)), categoryId: it.info.categoryId, how: it.how, restMin: it.restMin, moves: it.moves, workEnd: it.workEnd, askCancel: it.askCancel })
  )
  // D642: the tiles at their plan's place only beside the strip that counts them there – the day's module on as counted (its own switches too).
  const blocks = axisBlocks(axis.ctx, axis.state, when, costs, assumePlan && energy != null)
  // D1114: only where the tiles are drawn (as their cost), and never on a day to come.
  const gaps = costs && when !== 'future' ? pastGaps(axis.state, blocks, when === 'today') : []
  return {
    date: ctx.date,
    when,
    read: 'full',
    // SE5: the type of now – a change of type this very minute too (`state.dayType` is the type in force at the minute, from the next one).
    dayType: state.facts.snapshots.at(-1)?.dayType ?? ctx.snapshot.dayType,
    templateId: ctx.snapshot.templateId,
    frozen: frozen != null,
    blocks: costs && when !== 'future' ? withPast(axis.state, blocks) : blocks,
    wakeMin: lm(state.wake),
    bedtimeMin: lm(state.bedtime.forecast),
    boundary,
    extensionMin,
    regen,
    studyMin: when === 'future' ? 0 : studyMinutes(state, when),
    sessions: sessionsOf(counted, state, when),
    energy,
    // A day gone by nobody used has no measure of its work (as its regeneration – T904).
    budget: past && !presence && state.dayType !== 'zjazd-stacjonarny' ? null : { workMin: state.budgetUsedMin + state.budget.forecastMin, limitMin: state.budget.limitMin },
    ...(parked.length ? { parked } : {}),
    ...(gaps.length ? { gaps } : {})
  }
}

/**
 * A day gone by without a single event – nobody used the app, nobody froze it yet: its plan, nothing begun, free (as its
 * freeze will make it), no measure – without the full count of a day (a day without events is the slowest to count).
 */
function quietDay(ctx: DayContext, tiles: boolean): HorizonDay {
  const g = gridOf(ctx.date)
  const facts = foldFacts(g, [])
  const infos = blockInfos(g, ctx.plan, facts, ctx.snapshot.settings, routineCostsIn(ctx))
  const byId = new Map(infos.map((b) => [b.id, b]))
  const lm = (idx: number) => logicalMinuteOf(ctx.date, atOf(g, idx))
  const blocks: HorizonBlock[] = []
  for (const p of ctx.plan) {
    const info = byId.get(p.id)
    const span = info ? plannedSpan(info, byId) : null
    if (!info || !span) continue
    const named = namedOfPlan(p)
    blocks.push({
      id: p.id,
      named,
      categoryId: p.categoryId,
      startMin: lm(span.start),
      endMin: lm(Math.max(span.end, span.start + 1)),
      state: 'missed',
      outsidePlan: false,
      background: info.bg,
      ...(p.steps.length ? { steps: p.steps } : {}),
      ...(info.fixed ? { fixed: true as const } : {}),
      ...(isSessionBlock(info) ? { session: true as const } : {})
    })
  }
  blocks.sort((a, b) => a.startMin - b.startMin || (a.id < b.id ? -1 : 1))
  return { ...unknownDay(ctx.date, 'past'), read: 'full', dayType: ctx.snapshot.dayType, templateId: ctx.snapshot.templateId, blocks: tiles ? withPast({ grid: g, now: g.length, blocks: infos, facts }, blocks) : blocks, wakeMin: ctx.wakeMin, boundary: 'free' }
}

/** Where a date stands against today. */
export const whenOf = (date: string, today: string): HorizonWhen => (date < today ? 'past' : date === today ? 'today' : 'future')

/** The seven dates of the week from Monday `week`. */
export const weekDates = (week: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(week, i))

export interface WeekView {
  /** Its Monday. */
  week: string
  today: string
  /** Monday to Sunday. */
  days: HorizonDay[]
  /** The common axis (logical minutes): the earliest wake − 30 min, at the latest 06:00, to the latest bedtime + 30 min, at least 22:00, with every block. */
  from: number
  to: number
}

/** The week from Monday `week` from its days (any order; a missing one – not read). */
export function weekViewOf(week: string, today: string, days: readonly HorizonDay[]): WeekView {
  return { week, ...daysViewOf(weekDates(week), today, days) }
}

/** The days one view of days asks for at most (`daysView`: „3 dni”, „Agenda” – two weeks with room, T908). */
export const DAYS_VIEW_MAX = 14

/** Days of the horizon on one axis of hours (D417: „3 dni”, D418: „Agenda”) – the week's columns for any dates. */
export interface DaysView {
  today: string
  /** In the order of the dates asked. */
  days: HorizonDay[]
  /** The common axis (logical minutes), as the week's (`WeekView.from`, `WeekView.to`). */
  from: number
  to: number
}

/** The days `dates` from the days counted (any order; a missing one – not read), on the common axis of the week. */
export function daysViewOf(dates: readonly string[], today: string, days: readonly HorizonDay[]): DaysView {
  const byDate = new Map(days.map((d) => [d.date, d]))
  const list = dates.map((date) => byDate.get(date) ?? unknownDay(date, whenOf(date, today)))
  let from = 6 * 60
  let to = 22 * 60
  for (const d of list) {
    if (d.wakeMin != null) from = Math.min(from, d.wakeMin - 30)
    if (d.bedtimeMin != null) to = Math.max(to, d.bedtimeMin + 30)
    for (const b of d.blocks) {
      from = Math.min(from, b.startMin)
      to = Math.max(to, b.endMin)
    }
  }
  return { today, days: list, from: Math.max(240, from), to: Math.min(1680, to) }
}

/** The dates of „3 dni” around `date` (D417): the day before, the day, the day after – the arrows move by one day. */
export const threeDays = (date: string): string[] => [addDays(date, -1), date, addDays(date, 1)]

/** The dates of „Agenda” (D418): seven days from `today`. */
export const agendaDates = (today: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(today, i))

/**
 * D642: a day counted for the strip of a column (its tiles of the plan's blocks assumed at their plan's place) as „Agenda” and the goals read it –
 * every tile where the forecast puts it, none assumed, by its hour; the same object when there is nothing to put back.
 */
export function forecastTiles(day: HorizonDay): HorizonDay {
  if (!day.blocks.some((b) => b.supposed || b.forecastAt)) return day
  const blocks = day.blocks
    .map((b) => {
      const { supposed: _supposed, forecastAt, ...rest } = b
      return forecastAt ? { ...rest, startMin: forecastAt.startMin, endMin: forecastAt.endMin } : rest
    })
    .sort((a, b) => a.startMin - b.startMin || (a.id < b.id ? -1 : 1))
  return { ...day, blocks }
}
