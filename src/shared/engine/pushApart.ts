/**
 * Rozsuwanie (D367, FBL2a): a block put on a taken place – a new one, one dragged to a new start, one lengthened by its
 * edge – makes room for itself. The flexible blocks after it get new planned starts: where the forecast puts them once
 * the block stands there, by the forecast's own rule (`shownForecaster` – they follow the block before them with the
 * transition buffer between categories, and one that would hit a fixed block jumps behind it), not a copy of it. Fixed
 * blocks, blocks waiting for „Zacznij”, protected ones, begun ones, those anchored to another (they follow their anchor),
 * those in the background and those without an hour of their own stay. What lands past the boundary or the bedtime stays
 * there: the marker of variants judges it by its own conditions (the push is its trigger – `widget.ts`). Pure and
 * deterministic: the window shows the result while the block is dragged and writes the same once it is let go – what is
 * written is what the day shows after it (counted again until nothing moves, then once more for what is shown).
 * „Przesuń resztę dnia o…” is no push apart: its blocks (D736–D739 – every kind but those of `restStaysKind`: sessions, lectures, classes – of a
 * „zjazd”, remote, stationary –, commutes; and begun and taken off ones) are `restShiftable`; `restMovable` keeps the flexible ones of D672
 * for the morning of „Wstałeś później?” only.
 */
import { countLabel } from '../format'
import type { PlanBlock } from '../model/plan'
import { PLAN_MAX } from '../model/plan'
import { logicalMinuteOf } from '../time/day'
import { blockInfos, draggableKind, markRoutinesNoEnergy, ownHourBlock, plannedSpan, type BlockInfo } from './blocks'
import { routineCostsIn, settingsAtMinute, shownForecaster, type DayContext, type DayState } from './day'
import { supposedOf } from './energy'
import type { DayFacts } from './facts'
import type { Placed } from './forecast'
import { atOf, idxOfLogical, logicalSpan, type Grid } from './grid'

/** A block the change pushes: its planned start before, the one the change writes and where the day then shows it (logical minutes). */
export interface PushedBlock {
  id: string
  fromMin: number
  startMin: number
  /** On an axis of the forecast (today): from its new start – later only past the last start it can have (03:59). */
  shown: { startMin: number; endMin: number }
  /** On an axis of the plan (a day to come, a template): its new start and its length. */
  planned: { startMin: number; endMin: number }
}

/**
 * Where else than its hour the plan cannot hold a block (D372, a template: a morning the day's wake moves): the start
 * the plan can show it at for a place from `startMin` on (logical minutes) – the first one at or after it, and past the
 * last one it can have at the end of the day, that last one.
 */
export type PushHold = (b: BlockInfo, startMin: number) => number

export interface PushOptions {
  /** Where the block stands on the axis after the change when that is not its planned start (its bottom edge). */
  atMin?: number
  /**
   * The blocks after the block put, when the change says which (N17, T2465 – the rest of the day, `restOf`: its own rule of „after”, also a
   * 25-hour day's doubled hour and a day to come by its plan) instead of those shown from its place; still only the ones that may be pushed.
   */
  only?: ReadonlySet<string>
  hold?: PushHold
  /** The rounds ran out before nothing moved (the result is still what the day shows with the starts written). */
  onUnsettled?: () => void
  /** The bound of rounds (`MAX_ROUNDS`; tests). */
  maxRounds?: number
  /**
   * D712: the block put follows another („po bloku”, no hour of its own) – it stands where the day shows it after the change (the regeneration
   * of „Regeneracja po „X” · Wstaw”, as a buffer of decompression before).
   */
  shown?: boolean
  /**
   * The other blocks the change put at new places with the block `id` (a group shifted or moved to another day, D528): they keep the
   * starts the change gave them – never pushed nor written; a block of the push the count shows right before one of them, which then
   * stands later than its start, goes behind it (as a block planned no later than the block put goes behind it). Left out – one block.
   */
  placed?: ReadonlySet<string>
}

/**
 * A block that may be pushed: flexible, of the plan, with its own hour (`ownHourBlock` – not a session, a lecture, a class
 * of a „zjazd”, nor anchored), in the foreground, not waiting for „Zacznij”, not protected (a protected
 * life block or a protected category – as the variants never touch them), not begun, parked or cancelled. The same blocks
 * close a gap (D368, `gaps.ts`).
 */
export function pushable(b: BlockInfo, facts: DayFacts): boolean {
  // A block beside another one (D492, T1163) goes with its group's first block, never by itself.
  if (b.fixed || b.waits || b.bg || b.alongside != null || b.protectedLife || b.rules.protected || !ownHourBlock(b)) return false
  const f = facts.blocks.get(b.id)
  return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
}

/**
 * A flexible block of the rest of the day as D672 had it – since D736 only the morning of „Wstałeś później?” (`lateWake.ts`) asks it: one the push
 * apart moves (`pushable`), or – the same but without an hour of its own – one that follows another („po bloku”: flexible, of the plan, of a kind
 * the axis drags, in the foreground, not waiting, not protected, not begun, parked or cancelled). A buffer of decompression never (it follows its
 * block, N7); a block beside another goes with its group. „Przesuń resztę dnia o…” – `restShiftable`.
 */
export function restMovable(b: BlockInfo, facts: DayFacts): boolean {
  if (b.anchor == null) return pushable(b, facts)
  if (b.decompress != null || b.fixed || b.waits || b.bg || b.alongside != null || b.protectedLife || b.rules.protected || !draggableKind(b)) return false
  const f = facts.blocks.get(b.id)
  return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
}

/**
 * A block of a kind „Przesuń resztę dnia o…” leaves where it stands (D736–D739, T3706, T3712, T3718): a trading session – a session of the layer
 * and any block of a category of the kind „sesja”, yours too (a fixed one waits for „Zacznij”, `waits`) –, a lecture and a class (`lectureOrCommute`:
 * of the layer, of a category of the kind „wykład”, of a „zjazd”, every day a block of the kind „dojazd” – „Dojazd, zajęcia stacjonarne”, the
 * commute and the variant „Zajęcia”, D738 –) and every day a remote class (the kind „zajęcia zdalne”, D739) – with an hour of its own; one „po bloku”
 * of a block of the rest goes with it, unwritten (D742, T3739). A block of the rest lying on one of them is said as on a fixed one (D739, T3719).
 */
export const restStaysKind = (b: BlockInfo): boolean => !draggableKind(b) || b.rules.kind === 'session' || b.rules.kind === 'remoteClass' || b.lectureOrCommute

/**
 * A block „Przesuń resztę dnia o…” never moves by itself: one of a kind that stays (`restStaysKind`), and a buffer of decompression and the
 * regeneration put in after a block (D712, D713 – `restAfter`) „po bloku” – it follows its block, never written. One of them with an hour of its
 * own (a buffer you changed, D582; its anchor turned into an hour) is a block of the rest as any – it moves by N with its block (T3713, replacing T3711).
 */
export const restKeepsKind = (b: BlockInfo): boolean => restStaysKind(b) || (b.anchor != null && (b.decompress != null || b.restAfter === true))

/** Of a kind „Przesuń resztę dnia o…” moves, begun or not (D736): not beside another (it goes with its group), not `restKeepsKind`, of its own hour or „po bloku”. */
export const restMovesKind = (b: BlockInfo): boolean => b.alongside == null && !restKeepsKind(b) && !(b.anchor == null && b.start == null)

/**
 * A block „Przesuń resztę dnia o…” and the line „Nachodzi na „X” · Przesuń resztę o N min” move (D736, replacing D672's flexible ones only):
 * every block of the plan of any other kind than `restKeepsKind` – flexible, fixed, protected (a meal, a sleep of yours, a regeneration), in the
 * background – of its own hour or following another („po bloku”: it gets an hour, D672); a block begun (running, paused, ended), parked or
 * cancelled stays; a block beside another goes with its group.
 */
export function restShiftable(b: BlockInfo, facts: DayFacts): boolean {
  if (!restMovesKind(b)) return false
  const f = facts.blocks.get(b.id)
  return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
}

const byId = (placed: readonly Placed[]): Map<string, Placed> => new Map(placed.map((p) => [p.block.id, p]))

/** The index's minute has a number of its own on the Polish clock (a 25-hour day: the second 02:xx has none). */
const hasOwnMinute = (g: Grid, k: number): boolean => idxOfLogical(g, logicalMinuteOf(g.date, atOf(g, k))) === k

/**
 * The first index from `idx` on (rounded up) whose minute has a number of its own on the Polish clock – where the plan can hold a start
 * (in the doubled hour of a 25-hour day: 03:00) – at most the last start of the day (03:59, `PLAN_MAX`).
 */
export function ownMinuteIdx(g: Grid, idx: number): number {
  const lastIdx = idxOfLogical(g, PLAN_MAX)
  let k = Math.min(Math.ceil(idx), lastIdx)
  while (k < lastIdx && !hasOwnMinute(g, k)) k++
  return k
}

/** The rounds of counting the changed day again: a start only grows each round, so a few do (a bound for safety). */
const MAX_ROUNDS = 40

/**
 * The blocks pushed when the block `id` stands as `plan` (the day's plan after the change: the block moved, lengthened
 * or added) holds it, in the order of the day.
 *
 * The blocks after it are those the rigid axis shows at or after its place before the change (D708; a block waiting under the flexible
 * block running in front – by the chain's place, where it can begin; the bottom edge – `atMin`): a block before it, also one lying on a
 * fixed block the chain would jump it behind, stays. The block itself stands in the chain where the axis shows it (D701: at its hour
 * beside a fixed block it lies on; a buffer of decompression – right after its block's end), and so does every block that does not have
 * to move. Each one after it planned no later than the block goes behind it, in the order the axis showed them (fractional starts just
 * after the block's: the forecast keeps the planned order); of the others after it only those the axis shows on the place of the block
 * put, of a block the change put elsewhere or of one already moving follow the chain (one after another, with the transition buffer,
 * behind a fixed block they would hit) – the rest stays where it stands. Then the changed day is counted until nothing moves: a
 * block is written where the forecast now shows it when it moved later than it stood, when it had to go behind the block, once written,
 * or when its planned start would come before a block written before it – the blocks that stay (protected, begun) keep
 * their places in the forecast's order. Starts written one after another always differ (an equal start would leave the
 * order to the ids): a later one moves on a minute; at the day's end (03:59, the last start `hold` allows) a pass from the
 * last one back lays each before the next without overlap where the plan can hold it, never before the blocks before it,
 * else as near as it can – then the push is unsettled (`onUnsettled`). A start the plan can hold: a minute with a number
 * of its own on the Polish clock (in the doubled hour of a 25-hour day the next one after it), not past 03:59
 * (`PLAN_MAX`; a block pushed further is shown where the forecast puts it), and as `hold` says. What the day shows with
 * the starts written is the result (counted again only when the last round or the pass changed a start). A block in the
 * background pushes nothing.
 */
export function pushApart(ctx: DayContext, state: DayState, plan: readonly PlanBlock[], id: string, opts: PushOptions = {}): PushedBlock[] {
  const g = state.grid
  // D708: where the rigid axis shows the blocks before the change – what is „after” the block's place, in which order, and where a block stood.
  const onAxis = byId(shownForecaster(ctx, state)(state.blocks))
  // The chain before the change with the block put (and `placed`) pinned: where a block waiting under the running one can begin (`isAfter`).
  const before = byId(shownForecaster(ctx, state, true, new Set([id, ...(opts.placed ?? [])]))(state.blocks))
  // D701: only a flexible block running in front holds the ones under it back – beside a fixed one they stand (they are not after it).
  const runs = [...onAxis.values()].filter((p) => p.running && !p.bg && !p.block.fixed && !p.block.waits)
  /** A block waiting under the flexible block running in front (it runs over its hour): it begins only after it – the chain's place counts. */
  const underRun = (p: Placed): boolean => runs.some((r) => r.block.id !== p.block.id && p.from >= r.from && p.from < r.to)
  const typeAt = (k: number) => settingsAtMinute(ctx.snapshot, state.facts, k).dayType
  const after = blockInfos(g, plan, state.facts, ctx.snapshot.settings, routineCostsIn(ctx), typeAt)
  const x = after.find((b) => b.id === id)
  // A block in the background takes no place of the foreground: it pushes nothing. One beside another block (D492) pushes
  // what comes after its group when it is not „w tle” by its kind (the forecast lets the group hold the foreground to its end).
  if (!x || x.bg) return []
  // A buffer of decompression put („Wstaw”, D708 p. 5) has no hour of its own: it stands where the day shows it after the change (right after
  // its block's end, now at the earliest).
  const xStart = x.start ?? ((opts.shown || x.decompress?.source != null) && x.anchor != null ? (shownForecaster(ctx, state)(after).find((p) => p.block.id === id)?.from ?? null) : null)
  if (xStart == null) return []
  const at = opts.atMin != null ? idxOfLogical(g, opts.atMin) : xStart
  const isAfter = (b: BlockInfo) => {
    if (opts.only) return opts.only.has(b.id)
    const p = onAxis.get(b.id)
    return p ? p.from >= at || (underRun(p) && before.get(b.id)!.from >= at) : before.get(b.id)!.from >= at
  }
  /** Where the axis shows a block before the change (the chain's place without one). */
  const axisFrom = (b: BlockInfo): number => onAxis.get(b.id)?.from ?? before.get(b.id)!.from
  /**
   * D708: counted by the chain (`ForecastInput.chain`), as every push was counted before the rigid axis – but only the blocks that have to move
   * follow it (taken out of `pins` by `move`): every other block is pinned where the axis shows it (`pinned`, D701: the block put and the `placed` ones at their hours,
   * beside a fixed block they lie on; a block before it on a fixed one, on another block, overdue at now – where it stands, never jumping ahead
   * for the count). The set of the pinned changes as blocks start to move (the forecaster reads it at each count).
   */
  const pins = new Set(after.map((b) => b.id))
  const forecastOf = shownForecaster(ctx, state, true, pins)
  const move = (k: string) => pins.delete(k)
  // The block's own group stays where the block joined it (D492): only what comes after the group makes room.
  const following = after.filter((b) => b.id !== id && b.id !== x.alongside && !opts.placed?.has(b.id) && pushable(b, state.facts) && before.has(b.id) && isAfter(b))
  if (!following.length) return []
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const lastIdx = idxOfLogical(g, PLAN_MAX)
  /** The start the plan can hold for `b` at `idx` or after it (see above). */
  const place = (b: BlockInfo, idx: number): number => {
    const k = ownMinuteIdx(g, idx)
    return opts.hold ? Math.min(idxOfLogical(g, opts.hold(b, lm(k))), lastIdx) : k
  }
  // The starts tried: those behind the block just after its start, in the order the axis showed them.
  const behind = following.filter((b) => b.start! <= xStart).sort((p, q) => axisFrom(p) - axisFrom(q) || p.start! - q.start! || (p.id < q.id ? -1 : 1))
  const start = new Map(following.map((b) => [b.id, b.start!]))
  behind.forEach((b, k) => start.set(b.id, xStart + (k + 1) / (behind.length + 1)))
  const lifted = new Set(behind.map((b) => b.id))
  for (const b of behind) move(b.id)
  const written = new Set<string>()
  const count = () => byId(forecastOf(after.map((b) => (start.has(b.id) ? { ...b, start: start.get(b.id)! } : b))))
  // The blocks after it that have to move: those the axis shows on the place of the block put (its group's to its end – the forecast lets the
  // group hold the foreground), of a `placed` one, of a block the change put elsewhere (one anchored to a moved block) or of a block already
  // moving, as the count puts them – the others after it stay where they stand. Asked again after each count that moved a block (a lift behind
  // a `placed` one, a round). True – some started to move.
  const hitIn = (counted: Map<string, Placed>): boolean => {
    let any = false
    for (let k = 0; k <= following.length; k++) {
      const movers = [...counted.values()].filter((p) => {
        if (p.block.id === id) return true
        if (p.bg) return false
        const was = onAxis.get(p.block.id)
        // Moved by the change: a `placed` one, one moving already, one going with a moved block (anchored to it) – the change put it elsewhere.
        return opts.placed?.has(p.block.id) || (start.has(p.block.id) && !pins.has(p.block.id)) || !was || was.from !== p.from || was.to !== p.to
      })
      const hit = following.filter((b) => {
        const r = onAxis.get(b.id)
        return pins.has(b.id) && r != null && !r.bg && movers.some((p) => r.from < p.to && r.to > p.from)
      })
      if (!hit.length) break
      for (const b of hit) move(b.id)
      any = true
      counted = count()
    }
    return any
  }
  hitIn(count())
  /** Where the block stood before the change: on the axis (the chain's place without one). */
  const stood = (b: BlockInfo | string): number => {
    const k = typeof b === 'string' ? b : b.id
    return onAxis.get(k)?.from ?? before.get(k)!.from
  }
  // The other blocks the change put (`placed`): each holds its start (pinned in the chain) – a block of the push (one lifted or written
  // already, or shown later than before the change: the change moved it there) that runs into it goes behind it, the latest one first
  // (one shown right before it while it stands later than its start – now or „Przedłuż” put it there – too; fractional starts just after its
  // start: the latest lifted nearest behind it, so the order the axis showed them stays). A block the change did not touch stays when it
  // starts before the placed one – a placed block after it may stand a transition buffer later, as any
  // block after it; one planned at the placed one's very start is on the place taken and goes behind it (T1750). Starts only grow.
  const others = opts.placed ? after.filter((b) => b.id !== id && opts.placed!.has(b.id) && b.start != null && b.alongside == null && !b.bg) : []
  const liftsOf = new Map<string, number>()
  /** The blocks to go behind a placed one in this count (pure): [the block, the placed one]. */
  const liftsIn = (shown: Map<string, Placed>): Array<[string, BlockInfo]> => {
    if (!others.length) return []
    const fg = [...shown.values()].filter((p) => !p.bg).sort((p, q) => p.from - q.from)
    const out: Array<[string, BlockInfo]> = []
    for (const q of others) {
      const i = fg.findIndex((p) => p.block.id === q.id)
      if (i < 0) continue
      const here = fg[i]!
      const by = here.from > q.start! ? fg[i - 1] : fg.filter((p) => p !== here && start.has(p.block.id) && p.from < here.to && p.to > here.from).sort((a, b) => b.from - a.from)[0]
      const prev = by?.block.id
      if (by == null || prev == null || !start.has(prev) || start.get(prev)! > q.start!) continue
      if (!lifted.has(prev) && !written.has(prev) && by.from <= stood(prev) && start.get(prev)! < q.start!) continue
      out.push([prev, q])
    }
    return out
  }
  const holdPlaced = (shown: Map<string, Placed>): boolean => {
    const lifts = liftsIn(shown)
    for (const [prev, q] of lifts) {
      const n = (liftsOf.get(q.id) ?? 0) + 1
      liftsOf.set(q.id, n)
      start.set(prev, q.start! + 1 / 2 ** n)
      lifted.add(prev)
      move(prev)
    }
    return lifts.length > 0
  }
  const ordered = (shown: Map<string, Placed>) => following.filter((b) => shown.has(b.id)).sort((p, q) => shown.get(p.id)!.from - shown.get(q.id)!.from || start.get(p.id)! - start.get(q.id)! || (p.id < q.id ? -1 : 1))
  // The order of the blocks after the change, as the first count places them (the lifted ones just behind the block): every
  // round writes them in it, one after another – a later count that met equal starts (ordered by the ids) changes nothing.
  let first = count()
  let k = 0
  for (; k < (opts.maxRounds ?? MAX_ROUNDS) && (holdPlaced(first) || hitIn(first)); k++) first = count()
  // The bound reached while a block still has to go behind a placed one: said as rounds that ran out (`onUnsettled`).
  const holding = k === (opts.maxRounds ?? MAX_ROUNDS) && liftsIn(first).length > 0
  let order = ordered(first)
  let settled = false
  let placed = first
  for (let round = 0; round < (opts.maxRounds ?? MAX_ROUNDS) && !settled; round++) {
    if (round > 0) placed = count()
    settled = true
    // A block written later may now stand right before a block the change put: it goes behind it, the order counted again.
    if (round > 0 && (holdPlaced(placed) || hitIn(placed))) {
      placed = count()
      order = ordered(placed)
      settled = false
    }
    let last = Number.NEGATIVE_INFINITY
    for (const b of order) {
      if (!placed.has(b.id)) continue
      const p = placed.get(b.id)!
      const now = start.get(b.id)!
      if (!(written.has(b.id) || lifted.has(b.id) || p.from > stood(b) || now <= last)) continue
      let to = place(b, p.from)
      if (to <= last) to = place(b, last + 1)
      written.add(b.id)
      if (to !== now) {
        start.set(b.id, to)
        settled = false
      }
      last = to
    }
  }
  // `placed` is the day with the starts written, unless the rounds ran out (then counted once more below).
  let fresh = settled
  // At the day's end (03:59, or the last start `hold` allows) the written starts may meet or overlap: from the last one
  // back, each where the plan holds it at or before the next one less its length – never before the blocks before it
  // (after their ends, when it stands after them already; after their starts at least). What cannot be laid so stays
  // as near as it can, and the push is said unsettled.
  const ends = order.filter((b) => written.has(b.id))
  const held = (b: BlockInfo, k: number) => hasOwnMinute(g, k) && (!opts.hold || idxOfLogical(g, opts.hold(b, lm(k))) === k)
  const atOrBefore = (b: BlockInfo, idx: number, floor: number): number | null => {
    for (let k = Math.floor(idx); k >= floor; k--) if (held(b, k)) return k
    return null
  }
  let overflow = false
  for (let k = ends.length - 2; k >= 0; k--) {
    const b = ends[k]!
    const now = start.get(b.id)!
    const next = start.get(ends[k + 1]!.id)!
    if (now + b.durationMin <= next) continue
    // The blocks before it in the day: the block put, those of the order before it, the others shown earlier – their
    // starts keep the chain's order (flexible ones), their ends (any in the foreground) the plan without overlap.
    const shownAt = placed.get(b.id)?.from ?? Number.POSITIVE_INFINITY
    const rank = order.indexOf(b)
    const ahead = after.filter((o) => o.id !== b.id && !o.bg && (o.start != null || o.id === x.id) && (o.id === x.id || (order.includes(o) ? order.indexOf(o) < rank : (placed.get(o.id)?.from ?? Number.POSITIVE_INFINITY) < shownAt)))
    const startOf = (o: BlockInfo) => start.get(o.id) ?? (o.id === x.id ? xStart : o.start!)
    const afterStarts = Math.max(...ahead.filter((o) => o.id === x.id || (!o.fixed && !o.waits)).map(startOf)) + 1
    const afterEnds = Math.max(...ahead.map((o) => startOf(o) + o.durationMin))
    const to = atOrBefore(b, Math.min(now, next - b.durationMin), afterEnds) ?? atOrBefore(b, Math.min(now, next - 1), now >= afterEnds ? afterEnds : afterStarts) ?? now
    if (to + b.durationMin > next) overflow = true
    if (to !== now) {
      start.set(b.id, to)
      fresh = false
    }
  }
  if (!settled || overflow || holding) opts.onUnsettled?.()
  if (!fresh) placed = count()
  const planned = new Map(plan.map((b) => [b.id, b.startMin]))
  // D708: where the day shows them after the write – the rigid axis (a block written at 03:59 stands there, not where the chain goes on).
  const shownAfter = byId(shownForecaster(ctx, state)(after.map((b) => (start.has(b.id) ? { ...b, start: start.get(b.id)! } : b))))
  return order
    .filter((b) => written.has(b.id) && start.get(b.id) !== b.start && placed.has(b.id))
    .map((b) => {
      const p = shownAfter.get(b.id) ?? placed.get(b.id)!
      const s = start.get(b.id)!
      return { id: b.id, fromMin: planned.get(b.id) ?? lm(b.start!), startMin: lm(s), shown: logicalSpan(g, p.from, p.to), planned: logicalSpan(g, s, s + b.durationMin) }
    })
}

/**
 * Where the blocks of the day stand on its axis after a change, when that is not where they stand now (by id): today's
 * axis shows the forecast (`state.forecast` → the forecast of `plan`), another day's and a template's its plan – every block
 * that moves, the pushed ones, those anchored to them, those a protected or fixed one lets through.
 */
export function axisMoves(ctx: DayContext, state: DayState, plan: readonly PlanBlock[], axis: 'forecast' | 'plan'): Map<string, { startMin: number; endMin: number }> {
  const g = state.grid
  const typeAt = (k: number) => settingsAtMinute(ctx.snapshot, state.facts, k).dayType
  const out = new Map<string, { startMin: number; endMin: number }>()
  if (axis === 'forecast') {
    const now = byId(state.forecast)
    for (const p of shownForecaster(ctx, state)(blockInfos(g, plan, state.facts, ctx.snapshot.settings, routineCostsIn(ctx), typeAt))) {
      const was = now.get(p.block.id)
      if (!was || was.from !== p.from || was.to !== p.to) out.set(p.block.id, logicalSpan(g, p.from, p.to))
    }
    return out
  }
  const spans = (p: readonly PlanBlock[]) => {
    const infos = blockInfos(g, p, state.facts, ctx.snapshot.settings, routineCostsIn(ctx), typeAt)
    const ids = new Map(infos.map((b) => [b.id, b]))
    return new Map(infos.flatMap((b) => {
      const s = b.inPlan ? plannedSpan(b, ids) : null
      return s ? [[b.id, s] as const] : []
    }))
  }
  const now = spans(ctx.plan)
  for (const [id, s] of spans(plan)) {
    const was = now.get(id)
    if (!was || was.start !== s.start || was.end !== s.end) out.set(id, logicalSpan(g, s.start, s.end))
  }
  return out
}

/**
 * `axisMoves` as the axis draws the day (D642): today, with the plan's assumed blocks drawn at their plan's place (`drawn` – `assumedDrawn`), a block the
 * drawing assumes after the change (`supposedOf` on the forecast of `plan`) at its plan's place, before the change as now – each block whose drawn
 * place changes. Without `drawn` (another day, the module off) – `axisMoves` itself.
 */
export function drawnMoves(ctx: DayContext, state: DayState, plan: readonly PlanBlock[], axis: 'forecast' | 'plan', drawn: boolean): Map<string, { startMin: number; endMin: number }> {
  if (axis !== 'forecast' || !drawn) return axisMoves(ctx, state, plan, axis)
  const g = state.grid
  const typeAt = (k: number) => settingsAtMinute(ctx.snapshot, state.facts, k).dayType
  const blocks = blockInfos(g, plan, state.facts, ctx.snapshot.settings, routineCostsIn(ctx), typeAt)
  markRoutinesNoEnergy(blocks, ctx.routinesNoEnergy, state.facts)
  const forecast = shownForecaster(ctx, state)(blocks)
  const placesOf = (s: DayState) => {
    const out = new Map(s.forecast.map((p) => [p.block.id, logicalSpan(g, p.from, p.to)]))
    for (const [id, x] of supposedOf(s)) out.set(id, logicalSpan(g, x.from, x.to))
    return out
  }
  const was = placesOf(state)
  const out = new Map<string, { startMin: number; endMin: number }>()
  for (const [id, s] of placesOf({ ...state, blocks, forecast })) {
    const w = was.get(id)
    if (!w || w.startMin !== s.startMin || w.endMin !== s.endMin) out.set(id, s)
  }
  return out
}

/** The plan with `b` in place of its block of the same id, or added (the plan after a change of one block). */
export const withBlock = (plan: readonly PlanBlock[], b: PlanBlock): PlanBlock[] => (plan.some((x) => x.id === b.id) ? plan.map((x) => (x.id === b.id ? b : x)) : [...plan, b])

/**
 * The bar's line after a push (D367): „Przesunięto 3 bloki”; `hidden` – how many of them the window hides (an unchecked
 * calendar, D419, T1003): „Przesunięto 3 bloki (w tym 1 ukryty)”.
 */
export const pushedText = (n: number, hidden = 0): string => `Przesunięto ${countLabel(n, 'blok', 'bloki', 'bloków')}${hidden > 0 ? ` (w tym ${countLabel(Math.min(hidden, n), 'ukryty', 'ukryte', 'ukrytych')})` : ''}`
