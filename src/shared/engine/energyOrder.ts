/**
 * „Ułóż pod energię” (D369, D374, D377, D378, FBL2c): a variant of today's plan that only changes the order of flexible blocks –
 * each within its own gap between fixed blocks – when the lowest energy of the day (the lowest of the four pools from now
 * to the bedtime's forecast, the energy's forecast) is below `ENERGY_ORDER_BELOW` and the new order clearly raises it:
 * „Ułóż pod energię – najniższa energia dnia 35 → 52”, with the changes of order. Fixed blocks and those waiting for
 * „Zacznij” split the day into gaps; every flexible block of the plan with an hour of its own may move in its gap, a
 * protected one too (D377: the protection keeps it from being removed and shortened, not from another place in the order).
 * Begun, anchored and background blocks, those without an hour of their own and those another block is anchored to stay
 * where the forecast shows them (T611 – a moved block may pass them inside its gap, never push them). Pure and
 * deterministic; also in the calibration period (D377).
 *
 * The search (T608, T609): in each gap every order of its blocks (up to `ORDER_EXACT_MAX` – 720 orders; a larger gap up
 * to `ORDER_MAX_BLOCKS` by swaps of two, best swap first) is laid out as the forecast lays it (`shownForecaster`) and
 * ranked by an estimate of the energy over the gap (the costs of the blocks, the free time, the switches; the rest of the
 * day shifted by the change at the gap's end). The estimate only ranks: the `ORDER_TOP` best orders of each gap, the
 * greatest estimated gain first, are judged by counting the day and its energy again, and then the best of each gap
 * together (`ORDER_COUNTS` counts at most, D340): the variant is the count with the higher lowest energy that raises it by
 * `ENERGY_ORDER_GAIN` at least (as shown, whole) and neither adds an extension nor takes the end of work past the approved
 * boundary – before the approval, past the day's maximum (D378).
 *
 * „Najtańsza zamiana” (N22, D598, T2621–T2623) – `cheapestSwap` – shares the search (`orderSearch`): for a day whose
 * forecast of energy reaches the reserve, the one swap of two blocks of a gap that raises the lowest energy most.
 */
import { logicalClock } from '../format'
import { blockCosts } from '../model/blockCosts'
import { POOLS, type Costs, type Pool } from '../model/categories'
import { PLAN_MAX } from '../model/plan'
import { logicalMinuteOf } from '../time/day'
import { ownHourBlock, type BlockInfo } from './blocks'
import { settingsAtMinute, shownForecaster, type DayContext, type DayState } from './day'
import { backgroundAheadOf, computeEnergy, leftOutMinutes, leftOutOf, regenVariant, shownOf, toUnits, type EnergyState } from './energy'
import type { DayFacts } from './facts'
import type { Placed } from './forecast'
import { atOf, idxOfLogical } from './grid'
import { judgeDay, planWith, type Variant, type VariantChange } from './variants'

/** The least rise of the lowest energy of the day (whole points, as shown) that is „clear” (T608): the reserve's hysteresis. */
export const ENERGY_ORDER_GAIN = 5
/** The variant only for a day whose lowest energy (whole points, as shown) is below this (D377, T608). */
export const ENERGY_ORDER_BELOW = 60
/** A gap of up to this many blocks is searched in every order (6! = 720 layouts of the forecast). */
export const ORDER_EXACT_MAX = 6
/** A gap of more blocks is left as it is; up to it, larger than `ORDER_EXACT_MAX`, it is searched by swaps of two. */
export const ORDER_MAX_BLOCKS = 12
/** The orders of each gap the estimate ranks best that are judged by counting the day again (T609). */
export const ORDER_TOP = 2
/**
 * The days (and their energy) counted again at most (T609): the best orders of the gaps, one by one, the greatest estimated
 * gain first – and the last count for the best order of each gap that raised the lowest energy, together.
 */
export const ORDER_COUNTS = 4
/** The days (and their energy) the cheapest swap counts again at most (N22, T2621): the swaps the estimate ranks best. */
export const SWAP_COUNTS = 3

/** The id of the variant (the bar's action `pick|energyOrder`). */
export const ENERGY_ORDER_ID = 'energyOrder'

/** The units of energy (1/2000 of a point, as `computeEnergy` keeps them). */
const UNIT = toUnits(1)
const FULL = 100 * UNIT
/** The cost of a switch into work (head) and of the contact of a request (emotions), as in `energy.ts`. */
const SWITCH = 2 * UNIT
const CONTACT = 2 * UNIT
/** A stretch without a block this long between blocks is regeneration (as in `day.ts`). */
const FREE_REST_MIN = 30

type PoolUnits = Record<Pool, number>
const pools = <T>(f: (p: Pool) => T): Record<Pool, T> => ({ head: f('head'), emotions: f('emotions'), senses: f('senses'), body: f('body') })
const clamp = (v: number) => Math.max(0, Math.min(FULL, v))
const byFrom = (a: Placed, b: Placed) => a.from - b.from || (a.block.id < b.block.id ? -1 : 1)

/** A gap between fixed blocks: its foreground blocks in the forecast's order and which of them may move. */
interface Gap {
  index: number
  /** The end of the fixed block before it and the start of the one after it (indexes; ±∞ at the day's ends). */
  lower: number
  upper: number
  items: Placed[]
  /** The places in `items` of the blocks that may move, in order. */
  slots: number[]
  /** The planned free time before each slot (0 – it follows the block before it). */
  breaks: number[]
  /** The block before the first slot in the foreground (its category makes a switch). */
  before: Placed | null
  /** The fixed (or waiting) block of the foreground that ends the gap – the switch into it counts (T620); null at the day's end. */
  after: Placed | null
}

/** A gap's best order: the new starts (index) of its blocks and the estimated lowest energy (units). */
interface GapPick {
  gap: Gap
  starts: Map<string, number>
  placed: Map<string, Placed>
  score: number
  base: number
}

/** The lowest energy of the day from now (units): the lowest of the pools in the energy's forecast; null – unknown. */
export function lowestEnergy(e: EnergyState | null): number | null {
  if (!e?.known || !e.enabled || !e.forecast) return null
  return Math.min(...POOLS.map((p) => toUnits(e.forecast!.min[p])))
}

/** The day's forecast of energy reaches the reserve: the warning „prognoza energii na poziomie rezerwy” (`EnergyState.warnings`). */
export function reserveWarned(e: EnergyState | null): boolean {
  return !!e?.enabled && e.forecast != null && POOLS.some((p) => e.forecast!.reserveAt[p] != null)
}

/** An order of a gap as the forecast lays it out and its estimate (T609). */
interface Laid {
  starts: Map<string, number>
  placed: Map<string, Placed>
  score: number
}

/** The estimate of one gap: of the gap as it is (`base`) and of an order of its slots (`lay`). */
interface GapScorer {
  base: number
  /**
   * The order (slot k gets the block of slot order[k]) laid out and estimated: `score` – the estimate (the gap's own for the
   * order as it is; null – the order does not fit), `laid` – the layout, only the first time the search meets it and when
   * it fits (each layout once, T609).
   */
  lay(order: readonly number[]): { score: number | null; laid: Laid | null }
}

/** Orders of some gaps counted again: the changes of starts, the lowest energy (units), the effect, the forecast with them. */
interface Counted {
  changes: VariantChange[]
  low: number
  effect: Variant['effect']
  shown: Map<string, Placed>
}

/**
 * What a search of orders of the day knows (T608–T620) – one for „Ułóż pod energię” and the cheapest swap (N22, T2621): the
 * lowest energy now, the forecast as it is, the gaps, the estimate of each gap and the day counted again with orders of gaps.
 */
interface OrderSearch {
  low0: number
  identity: Placed[]
  idById: Map<string, Placed>
  gaps: Gap[]
  /** The estimate of a gap; null – the gap has no room from its first slot to its end before the bedtime's forecast. */
  scorer(gap: Gap): GapScorer | null
  /** Orders of some gaps together, counted again: null when they do not stand as laid out or break a rule (D378). */
  judge(t: readonly GapPick[]): Counted | null
  /** The days counted again so far. */
  counts(): number
  lm(idx: number): number
  /** The estimate of a gap in the order it is (tests – `gapEstimates`): where it runs and the state at its end (units); null – no room. */
  estimate(gap: Gap): { from: number; to: number; end: PoolUnits } | null
}

/** The search of orders of the day (null: the energy is unknown or off, or no gap has two blocks that may move). */
function orderSearch(ctx: DayContext, state: DayState, energy: EnergyState): OrderSearch | null {
  const low0 = lowestEnergy(energy)
  if (low0 == null) return null
  const g = state.grid
  const now = state.now
  const until = Math.min(g.length, Math.max(now, state.bedtime.forecast))
  const forecastOf = shownForecaster(ctx, state)
  const identity = forecastOf(state.blocks)
  const idById = new Map(identity.map((p) => [p.block.id, p]))
  const buffer = settingsAtMinute(ctx.snapshot, state.facts, now + 1).settings.transitionBufferMin
  const buf = (prev: string | null, cat: string) => (prev != null && prev !== cat ? buffer : 0)
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  // A start the plan can hold: a minute with a number of its own on the clock, not past 03:59.
  const holds = (idx: number) => lm(idx) <= PLAN_MAX && idxOfLogical(g, lm(idx)) === idx

  const gaps = gapsOf(state, identity, buf)
  if (!gaps.length) return null

  // The energy as known: the series in units (from now on the forecast), the rest of the day by pools.
  const series = pools((p) => energy.series[p])
  const at = (p: Pool, k: number) => toUnits(series[p][Math.min(k, g.length)]!)
  const minOver = (p: Pool, from: number, to: number) => {
    let v = Number.POSITIVE_INFINITY
    for (let k = Math.max(from, now); k <= Math.min(to, until); k++) v = Math.min(v, at(p, k))
    return v
  }
  const settings = state.settings
  // The one rule of a block's cost (D501, D512: own, routine, variant, category – `blockCosts`).
  const costs = (b: BlockInfo): Costs => blockCosts(b, settings.categories, b.rules).costs
  const free = regenVariant(settings, 'gra')
  // The minutes of free time with no „gra, film” in the energy: where a flexible block planned in the background counts at its plan's place (`full`,
  // D647, D652) and where a block left out of the energy stands (D648, `leftOutMinutes` – the same minutes the energy leaves as they are); how many
  // of them come before a minute (prefix sums: the estimate is counted for many orders).
  const quietBefore = new Int32Array(g.length + 1)
  {
    const quietAt = leftOutMinutes(state) ?? new Uint8Array(g.length)
    for (const x of backgroundAheadOf(state).values()) for (const pc of x.pieces) quietAt.fill(1, Math.max(0, pc.from), Math.max(0, Math.min(pc.to, g.length)))
    for (let k = 0; k < g.length; k++) quietBefore[k + 1] = quietBefore[k]! + quietAt[k]!
  }
  const quietIn = (from: number, to: number) => quietBefore[Math.max(0, Math.min(to, g.length))]! - quietBefore[Math.max(0, Math.min(from, g.length))]!
  // D648: the category in front before a block left out – the one before it that counts (as the energy's switches: a minute of a left-out block
  // has nothing in front); none in the forecast – none.
  const catBefore = (p: Placed | null): string | null => {
    if (!p || !leftOutOf(state, p)) return p?.block.categoryId ?? null
    let best: Placed | null = null
    for (const q of identity) if (!q.bg && !leftOutOf(state, q) && q.from < p.from && (!best || q.to > best.to || (q.to === best.to && q.from > best.from))) best = q
    return best?.block.categoryId ?? null
  }
  const workEnd = state.lastWorkForecast
  const charge = (b: BlockInfo, prevCat: string | null): PoolUnits => ({
    head: prevCat != null && prevCat !== b.categoryId && b.rules.kind !== 'request' && (b.rules.cls === 'work' || b.rules.kind === 'project') ? SWITCH : 0,
    emotions: b.rules.kind === 'request' ? CONTACT : 0,
    senses: 0,
    body: 0
  })

  /**
   * The estimate of a gap laid out as `placed` (T609): from where its first slot may start (the end of the block before
   * it, T613) to its end (the next fixed block, at most the bedtime's forecast) – the blocks' costs, free time as
   * regeneration when ≥ 30 min or after the end of work, the switch into work of another category and the contact of a
   * request at a block's start, kept within 0–100. The lowest state on the way and the state at the end. Only a ranking:
   * the best orders are judged by counting the day again.
   */
  const simulate = (gap: Gap, placed: ReadonlyMap<string, Placed>, r0: number, r1: number, start: PoolUnits): { low: PoolUnits; end: PoolUnits } => {
    const list = gap.items.map((it) => placed.get(it.block.id) ?? it).filter((p) => p.from >= r0 && p.from < r1).sort(byFrom)
    const cur = { ...start }
    const low = { ...start }
    const step = (c: Costs, minutes: number) => {
      for (const p of POOLS) {
        cur[p] = clamp(cur[p] - c[p] * 100 * minutes)
        low[p] = Math.min(low[p], cur[p])
      }
    }
    const idle = (from: number, to: number) => {
      if (to > from && (to - from >= FREE_REST_MIN || (workEnd != null && from >= workEnd))) step(free, to - from - quietIn(from, to))
    }
    let t = r0
    let cat = catBefore(gap.before)
    for (const p of list) {
      const a = Math.max(p.from, t)
      // D648: a block not begun that counts in no energy (`noEnergy` – never on a begun one) – no cost, no switch, its minutes change nothing
      // (as in the energy): the time before it as free time, then on after it.
      if (p.block.noEnergy === true) {
        idle(t, a)
        t = Math.max(t, Math.min(p.to, r1))
        continue
      }
      const b = Math.min(p.to, r1)
      idle(t, a)
      const ch = charge(p.block, cat)
      for (const q of POOLS) {
        cur[q] = clamp(cur[q] - ch[q])
        low[q] = Math.min(low[q], cur[q])
      }
      if (b > a) step(costs(p.block), b - a)
      t = Math.max(t, b)
      cat = p.block.categoryId
    }
    idle(t, r1)
    // The switch into the fixed block that ends the gap, when it starts there (T620): it depends on the block before it. One left out of the
    // energy (D648) – none.
    if (gap.after && gap.after.from === r1 && !leftOutOf(state, gap.after)) {
      const ch = charge(gap.after.block, cat)
      for (const q of POOLS) {
        cur[q] = clamp(cur[q] - ch[q])
        low[q] = Math.min(low[q], cur[q])
      }
    }
    return { low, end: cur }
  }

  /** The new starts of the gap's blocks in `order` (slot k gets the block of slot order[k]); empty – the order is as it is. */
  const startsFor = (gap: Gap, order: readonly number[]): Map<string, number> => {
    const out = new Map<string, number>()
    const k0 = order.findIndex((c, k) => c !== k)
    if (k0 < 0) return out
    const pos0 = gap.slots[k0]!
    let prevEnd: number | null = pos0 > 0 ? gap.items[pos0 - 1]!.to : null
    let prevCat: string | null = pos0 > 0 ? gap.items[pos0 - 1]!.block.categoryId : null
    let k = k0
    for (let pos = pos0; pos < gap.items.length; pos++) {
      const it = gap.items[pos]!
      if (gap.slots[k] !== pos) {
        prevEnd = Math.max(prevEnd ?? it.to, it.to)
        prevCat = it.block.categoryId
        continue
      }
      const b = gap.items[gap.slots[order[k]!]!]!.block
      // The gap's first item keeps its start – but never before the block before the gap and its buffer (T619: after a running
      // fixed block the forecast lays the next one there).
      const start = prevEnd == null ? Math.max(it.from, gap.before ? gap.before.to + buf(gap.before.block.categoryId, b.categoryId) : it.from) : prevEnd + Math.max(buf(prevCat, b.categoryId), gap.breaks[k]!)
      out.set(b.id, start)
      prevEnd = start + b.durationMin
      prevCat = b.categoryId
      k++
    }
    return out
  }

  /**
   * The day's forecast with the new starts, when it lays them out as asked: each moved block at its start, within its gap,
   * at a minute the plan can hold; every other block as before. Null – the order does not fit (it would push a block that
   * stays, go behind the fixed block, or past 03:59).
   */
  const layout = (starts: ReadonlyMap<string, number>, gapsOfStarts: readonly Gap[]): Map<string, Placed> | null => {
    for (const s of starts.values()) if (!holds(s)) return null
    const placed = forecastOf(state.blocks.map((b) => (starts.has(b.id) ? { ...b, start: starts.get(b.id)! } : b)))
    const map = new Map(placed.map((p) => [p.block.id, p]))
    for (const p of identity) {
      if (starts.has(p.block.id)) continue
      const q = map.get(p.block.id)
      if (!q || q.from !== p.from || q.to !== p.to || q.bg !== p.bg) return null
    }
    if (map.size !== idById.size) return null
    for (const gap of gapsOfStarts)
      for (const s of gap.slots) {
        const id = gap.items[s]!.block.id
        const q = map.get(id)
        if (!q || q.bg || q.from < gap.lower || q.to > gap.upper || (starts.has(id) && q.from !== starts.get(id))) return null
      }
    return map
  }

  /** Where the estimate of a gap runs (`r0`–`r1`) and the state it starts from; null – no room. */
  const frameOf = (gap: Gap): { r0: number; r1: number; start: PoolUnits } | null => {
    // From where the first slot may start (T613): the end of the blocks before it in the gap – a block of the same
    // category as the one before needs no buffer and starts there, before the slot's start as it is.
    const first = gap.slots[0]!
    const r0 = first > 0 ? Math.max(...gap.items.slice(0, first).map((it) => it.to)) : gap.items[first]!.from
    const r1 = Math.min(gap.upper, until)
    if (r1 <= r0) return null
    // The state there before the switch of a block that starts at that minute as it is (the series has it in that minute).
    const opening = gap.items.find((it, i) => it.from === r0 && gap.slots.includes(i))
    const ch0 = opening && opening.block.noEnergy !== true ? charge(opening.block, catBefore(gap.before)) : pools(() => 0)
    return { r0, r1, start: pools((p) => clamp(at(p, r0) + ch0[p])) }
  }

  const scorer = (gap: Gap): GapScorer | null => {
    const frame = frameOf(gap)
    if (!frame) return null
    const { r0, r1, start } = frame
    const lowBefore = pools((p) => (r0 > now ? minOver(p, now, r0 - 1) : Number.POSITIVE_INFINITY))
    const lowWithin = pools((p) => minOver(p, r0, r1 - 1))
    const lowAfter = pools((p) => (r1 <= until ? minOver(p, r1, until) : Number.POSITIVE_INFINITY))
    const base = simulate(gap, idById, r0, r1, start)
    const scoreOf = (placed: ReadonlyMap<string, Placed>) => {
      const s = simulate(gap, placed, r0, r1, start)
      return Math.min(...POOLS.map((p) => clamp(Math.min(lowBefore[p], lowWithin[p] + s.low[p] - base.low[p], lowAfter[p] + s.end[p] - base.end[p]))))
    }
    const baseScore = scoreOf(idById)
    // Each layout once (the swaps come back to orders met before): its score by its starts.
    const met = new Map<string, number | null>()
    return {
      base: baseScore,
      lay(order) {
        const starts = startsFor(gap, order)
        if (!starts.size) return { score: baseScore, laid: null }
        const key = [...starts].map(([id, s]) => `${id}@${s}`).join(',')
        if (met.has(key)) return { score: met.get(key)!, laid: null }
        const placed = layout(starts, [gap])
        const score = placed ? scoreOf(placed) : null
        met.set(key, score)
        return { score, laid: placed && score != null ? { starts, placed, score } : null }
      }
    }
  }

  const before = judgeDay(ctx, state, []).effect
  const planned = new Map(ctx.plan.map((b) => [b.id, b.startMin]))
  const opts = { moduleOn: energy.enabled, calibration: !energy.variants }
  let counts = 0
  const judge = (t: readonly GapPick[]): Counted | null => {
    const starts = new Map(t.flatMap((x) => [...x.starts]))
    const placed = t.length === 1 ? t[0]!.placed : layout(starts, t.map((x) => x.gap))
    if (!placed) return null
    const changes: VariantChange[] = [...starts]
      .filter(([id, s]) => planned.get(id) !== lm(s))
      .sort((a, b) => a[1] - b[1])
      .map(([block, s]) => ({ k: 'start', block, startMin: lm(s) }))
    if (!changes.length) return null
    counts++
    const judged = judgeDay(ctx, state, changes)
    // The day counted again keeps every block that stays where it was (as the layout said).
    const counted = new Map(judged.after.forecast.map((p) => [p.block.id, p]))
    if (identity.some((p) => !starts.has(p.block.id) && (counted.get(p.block.id)?.from !== p.from || counted.get(p.block.id)?.to !== p.to))) return null
    // Before the boundary is approved the end of work may pass its proposal, within the day's maximum – or no later than it
    // was, when it was past it already (D378, T617); once approved, never an extension the plan did not have, nor the end of
    // work past the boundary it kept.
    if (state.boundary.approved == null) {
      const end = judged.after.lastWorkForecast
      if (end != null && end > Math.max(state.boundary.max, state.lastWorkForecast ?? Number.NEGATIVE_INFINITY)) return null
    } else if (judged.effect.extensionMin > before.extensionMin || (before.withinBoundary && !judged.effect.withinBoundary)) return null
    const low = lowestEnergy(computeEnergy({ ...ctx, plan: planWith(ctx, changes) }, judged.after, opts))
    return low == null ? null : { changes, low, effect: judged.effect, shown: counted }
  }
  const estimate = (gap: Gap) => {
    const frame = frameOf(gap)
    return frame ? { from: frame.r0, to: frame.r1, end: simulate(gap, idById, frame.r0, frame.r1, frame.start).end } : null
  }
  return { low0, identity, idById, gaps, scorer, judge, counts: () => counts, lm, estimate }
}

/**
 * The variant „Ułóż pod energię” for today's plan (null: the energy is unknown or off, no gap has two blocks that may
 * move, or no order raises the lowest energy clearly). `names` – the blocks' names for the list of changes; `limits` –
 * `ORDER_TOP` and `ORDER_COUNTS` other than the rules' (tests).
 */
export function energyOrderVariant(ctx: DayContext, state: DayState, energy: EnergyState | null, names: (b: BlockInfo) => string, limits: { top?: number; counts?: number } = {}): Variant | null {
  const topMax = limits.top ?? ORDER_TOP
  const countsMax = limits.counts ?? ORDER_COUNTS
  const lowest = lowestEnergy(energy)
  if (lowest == null || !energy || shownOf(lowest) >= ENERGY_ORDER_BELOW) return null
  const search = orderSearch(ctx, state, energy)
  if (!search) return null
  const { low0, identity, idById, lm } = search

  /**
   * The best orders of a gap by the estimate – `ORDER_TOP` at most, each better than the gap as it is, the best first (of
   * equal ones the one that moves fewer blocks, then the first in the order of the search).
   */
  const pickGap = (gap: Gap): GapPick[] => {
    const sc = search.scorer(gap)
    if (!sc) return []
    const baseScore = sc.base
    const n = gap.slots.length
    const moved = (starts: ReadonlyMap<string, number>) => [...starts].filter(([id, s]) => idById.get(id)!.from !== s).length
    // The best orders so far, the best first (each with how many blocks it moves and when the search met it).
    const top: Array<GapPick & { moved: number; seen: number }> = []
    let seen = 0
    const consider = (order: readonly number[]): number | null => {
      const { score, laid } = sc.lay(order)
      if (!laid || laid.score <= baseScore) return score
      top.push({ gap, ...laid, base: baseScore, moved: moved(laid.starts), seen: seen++ })
      top.sort((a, b) => b.score - a.score || a.moved - b.moved || a.seen - b.seen)
      if (top.length > topMax) top.pop()
      return score
    }
    if (n <= ORDER_EXACT_MAX) {
      // Every order, in lexicographic order from the gap as it is (the first of equal ones with fewer moves stays).
      const order = Array.from({ length: n }, (_, i) => i)
      while (nextPermutation(order)) consider(order)
    } else {
      // Swaps of two from the gap as it is: the best swap each round (the first of equal ones), while one helps.
      let cur = Array.from({ length: n }, (_, i) => i)
      let curScore = baseScore
      for (let round = 0; round < n; round++) {
        let next: { order: number[]; score: number } | null = null
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++) {
            const o = [...cur]
            ;[o[i], o[j]] = [o[j]!, o[i]!]
            const s = consider(o)
            if (s != null && s > (next?.score ?? curScore)) next = { order: o, score: s }
          }
        if (!next) break
        cur = next.order
        curScore = next.score
      }
    }
    return top
  }

  // The orders of every gap the estimate finds better, the greatest estimated gain first (the earlier gap, then the
  // gap's own ranking, among equal ones): each judged by counting the day and its energy again (T609).
  const ranked = search.gaps
    .flatMap((gap) => pickGap(gap).map((pick, rank) => ({ pick, rank })))
    .sort((a, b) => b.pick.score - b.pick.base - (a.pick.score - a.pick.base) || a.pick.gap.index - b.pick.gap.index || a.rank - b.rank)
    .map((x) => x.pick)
  if (!ranked.length) return null

  // The higher lowest energy wins; among equal ones the one with fewer changes, then the one judged first (a holder: the
  // closure sets it).
  const best: { j: Counted | null } = { j: null }
  const keep = (j: Counted | null) => {
    const b = best.j
    if (j && shownOf(j.low) - shownOf(low0) >= ENERGY_ORDER_GAIN && (!b || j.low > b.low || (j.low === b.low && j.changes.length < b.changes.length))) best.j = j
  }
  // Each gap's orders alone (one count kept for the gaps together, when more than one gap has orders), then the best of each
  // gap that raised it, together.
  const together = new Set(ranked.map((x) => x.gap.index)).size > 1
  const bestOf = new Map<number, { pick: GapPick; low: number }>()
  for (const pick of ranked) {
    if (search.counts() >= countsMax - (together ? 1 : 0)) break
    const j = search.judge([pick])
    keep(j)
    const was = bestOf.get(pick.gap.index)
    if (j && j.low > low0 && (!was || j.low > was.low)) bestOf.set(pick.gap.index, { pick, low: j.low })
  }
  if (bestOf.size > 1 && search.counts() < countsMax) keep(search.judge([...bestOf.values()].sort((a, b) => a.pick.gap.index - b.pick.gap.index).map((x) => x.pick)))
  const found = best.j
  if (!found) return null
  // The changes of order as the day counted with them shows its blocks: each one that moves, by its new place.
  const { shown: after } = found
  const details = identity
    .filter((p) => !p.bg && after.has(p.block.id) && after.get(p.block.id)!.from !== p.from)
    .sort((a, b) => after.get(a.block.id)!.from - after.get(b.block.id)!.from)
    .map((p) => `${names(p.block)} ${logicalClock(lm(p.from))} → ${logicalClock(lm(after.get(p.block.id)!.from))}`)
  const energyNow = { before: shownOf(low0), after: shownOf(found.low) }
  // It mends no cause of the marker (D379): picking it never closes them.
  return { id: ENERGY_ORDER_ID, label: energyOrderLabel(energyNow), changes: found.changes, effect: found.effect, details, energy: energyNow, mends: false }
}

/** The cheapest swap (N22): two flexible blocks of one gap that change places, and the lowest energy of the day before and with it. */
export interface CheapestSwap {
  /** The blocks (ids): `a` – the earlier of the two in the forecast now, `b` – the later. */
  a: string
  b: string
  /** The lowest energy of the day before and with the swap (whole points, as shown). */
  before: number
  after: number
  /**
   * The new planned starts (`start` only): every block of the gap from `a` to the gap's end that changes its place – the two, and
   * after a swap of different lengths those after `a` laid out anew (T610, T2631).
   */
  changes: VariantChange[]
}

/**
 * The cheapest swap (N22, D598, T2621–T2623): for a day whose forecast of energy reaches the reserve (the warning, not
 * `ENERGY_ORDER_BELOW`), one proposal – two flexible blocks of one gap between fixed blocks change places (the order of
 * „Ułóż pod energię” with only those two swapped, laid out by the forecast: from `a` on, the blocks of the gap follow one
 * another, T610) – the one that raises the lowest energy of the day most, by `ENERGY_ORDER_GAIN` at least, under the
 * rules of „Ułóż” (the blocks that may move, the day counted again, D378). Every swap of every gap is laid out and ranked by
 * the estimate; the `SWAP_COUNTS` best are counted again. Of equal lowest energy as shown (whole points, T2629): the earlier
 * gap, then the earlier first block, then the earlier second. Null: a day gone by, no warning, or no swap that raises it
 * enough. `limits` – tests.
 */
export function cheapestSwap(ctx: DayContext, state: DayState, energy: EnergyState | null, limits: { counts?: number } = {}): CheapestSwap | null {
  const countsMax = limits.counts ?? SWAP_COUNTS
  // A day gone by (now past its last minute) has nothing left to swap.
  if (!energy || state.now >= state.grid.length || !reserveWarned(energy)) return null
  const search = orderSearch(ctx, state, energy)
  if (!search) return null
  type Swap = { pick: GapPick; i: number; j: number }
  const swaps: Swap[] = []
  for (const gap of search.gaps) {
    const sc = search.scorer(gap)
    if (!sc) continue
    const n = gap.slots.length
    // D648: a block that counts in no energy is never one of the swap (its place costs nothing either way).
    const counted = (k: number) => gap.items[gap.slots[k]!]!.block.noEnergy !== true
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (!counted(i) || !counted(j)) continue
        const { laid } = sc.lay(Array.from({ length: n }, (_, k) => (k === i ? j : k === j ? i : k)))
        if (laid && laid.score > sc.base) swaps.push({ pick: { gap, ...laid, base: sc.base }, i, j })
      }
  }
  // The earlier gap, then the earlier first block, then the earlier second (T2622) – among swaps the screen shows as equal (T2629).
  const earlier = (x: Swap, y: Swap) => x.pick.gap.index - y.pick.gap.index || x.i - y.i || x.j - y.j
  swaps.sort((x, y) => y.pick.score - y.pick.base - (x.pick.score - x.pick.base) || earlier(x, y))
  let best: { swap: Swap; shown: number; changes: VariantChange[] } | null = null
  for (const swap of swaps) {
    if (search.counts() >= countsMax) break
    const j = search.judge([swap.pick])
    if (!j || shownOf(j.low) - shownOf(search.low0) < ENERGY_ORDER_GAIN) continue
    const shown = shownOf(j.low)
    if (!best || shown > best.shown || (shown === best.shown && earlier(swap, best.swap) < 0)) best = { swap, shown, changes: j.changes }
  }
  if (!best) return null
  const { gap, i, j } = { gap: best.swap.pick.gap, i: best.swap.i, j: best.swap.j }
  const id = (k: number) => gap.items[gap.slots[k]!]!.block.id
  return { a: id(i), b: id(j), before: shownOf(search.low0), after: best.shown, changes: best.changes }
}

/**
 * The estimate of each gap of the day's search in the order it stands (tests: the estimate counts as the energy – D648, T620): the gap's room
 * (indexes) and the state at its end (units, 1/2000). Empty – no search (the energy unknown or off, no gap).
 */
export function gapEstimates(ctx: DayContext, state: DayState, energy: EnergyState): Array<{ from: number; to: number; end: PoolUnits }> {
  const search = orderSearch(ctx, state, energy)
  return search ? search.gaps.flatMap((g) => search.estimate(g) ?? []) : []
}

/** The label of „Ułóż pod energię” from its lowest energy before and with it (the one place it is said). */
export const energyOrderLabel = (e: { before: number; after: number }): string => `Ułóż pod energię – najniższa energia dnia ${e.before} → ${e.after}`

/**
 * A block the order may move (D377): flexible (not fixed, not waiting for „Zacznij”), of the plan with an hour of its own
 * (`ownHourBlock` – not a session, a lecture, a class of a „zjazd”, nor anchored), in the foreground,
 * not begun, parked or cancelled – a protected one too, unlike `pushable` (rozsuwanie and the gaps never move it).
 */
export function orderable(b: BlockInfo, facts: DayFacts): boolean {
  if (b.fixed || b.waits || b.bg || !ownHourBlock(b)) return false
  const f = facts.blocks.get(b.id)
  return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
}

/**
 * The gaps between fixed blocks of the foreground (and those waiting for „Zacznij”) in the forecast, each with its blocks
 * that may move – `orderable`, no block anchored to them (T611: it would take its anchored one along), placed within the
 * gap from now on – when it has two of them at least and `ORDER_MAX_BLOCKS` at most.
 */
function gapsOf(state: DayState, identity: readonly Placed[], buf: (prev: string | null, cat: string) => number): Gap[] {
  // Anchors of the blocks the forecast places (one cancelled, parked or gone with its anchor holds nothing back, T611).
  const anchors = new Set(identity.flatMap((p) => (p.block.anchor != null ? [p.block.anchor] : [])))
  // A group of parallel blocks (D492, T1163) stays as it stands: its first block holds the others with it.
  for (const p of identity) {
    if (p.block.alongside == null) continue
    anchors.add(p.block.alongside)
    anchors.add(p.block.id)
  }
  const fg = identity.filter((p) => !p.bg).sort(byFrom)
  const out: Gap[] = []
  let lower = Number.NEGATIVE_INFINITY
  let items: Placed[] = []
  let before: Placed | null = null
  const close = (upper: number, next: Placed | null) => {
    const slots = items.flatMap((p, i) =>
      !p.running && p.from >= state.now && p.from >= lower && p.to <= upper && orderable(p.block, state.facts) && !anchors.has(p.block.id) ? [i] : []
    )
    if (slots.length >= 2 && slots.length <= ORDER_MAX_BLOCKS) {
      const breaks = slots.map((pos) => {
        if (pos === 0) return 0
        const prev = items[pos - 1]!
        const it = items[pos]!
        const planned = it.block.start
        // A planned break only when longer than the buffer the block needs after the one before (T610): a start at their end
        // with the buffer (as rozsuwanie writes it) follows that block, and the new neighbours get their own buffer.
        return planned != null && planned - prev.to > buf(prev.block.categoryId, it.block.categoryId) ? planned - prev.to : 0
      })
      const first = slots[0]!
      out.push({ index: out.length, lower, upper, items, slots, breaks, before: first > 0 ? items[first - 1]! : before, after: next })
    }
  }
  let last: Placed | null = null
  for (const p of fg) {
    if (p.block.fixed || p.block.waits) {
      close(p.from, p)
      lower = Math.max(lower, p.to)
      items = []
    } else {
      if (!items.length) before = last
      items.push(p)
    }
    last = p
  }
  close(Number.POSITIVE_INFINITY, null)
  return out
}

/** The next order in lexicographic order, in place; false after the last one. */
function nextPermutation(a: number[]): boolean {
  let i = a.length - 2
  while (i >= 0 && a[i]! >= a[i + 1]!) i--
  if (i < 0) return false
  let j = a.length - 1
  while (a[j]! <= a[i]!) j--
  ;[a[i], a[j]] = [a[j]!, a[i]!]
  for (let l = i + 1, r = a.length - 1; l < r; l++, r--) [a[l], a[r]] = [a[r]!, a[l]!]
  return true
}
