/**
 * „Przesuń resztę dnia o…” (N17, D584, D672, D677, D684, D736, T2465–T2475, T2490–T2494): from the earliest of the selected blocks of a day the
 * blocks after it (`restOf` – since D736 every block of any kind, `restShiftable`: flexible, fixed, protected – a meal, a sleep of yours –, in
 * the background, and those without an hour of their own) shift by ±N minutes on the day's file, as one change – rigid both ways (D672 later,
 * D677 earlier; replacing D584's way): every one exactly N from where the axis shows it (`shiftPatches` from `axisStart` – today the forecast's
 * place, a day to come its plan, a 25-hour day's doubled hour as there), so the breaks between them stay; one without an hour of its own („po
 * bloku”) gets one there (its anchor dropped); nothing else moves – a session (one waiting for „Zacznij” too), a lecture, a class (of a „zjazd”,
 * remote, stationary), a commute (`restStaysKind`, D737–D739, T3706, T3718), a begun, parked or cancelled block stays and one of the rest may lie
 * on it, or on a block before the rest (said on a fixed or a protected one only – a session, a lecture, a class, a commute of the plan, a flexible
 * one too, as a fixed one, D739, T3719 –, D72, D684) – the day's forecast lays it as for any plan (at its hour,
 * beside a fixed block – D708, D701). Later: past
 * the day's last start the rest is laid back from 03:59 a minute apart, in its order (T2492). Earlier: never before now (today) nor 04:00 – a
 * block that would be stands there and the next ones that would be follow it one after another, in their order (a block in the background
 * stands there too, but holds none behind it – T3701); never later than its plan as the axis draws it (behind a buffer, T3714 – such a block
 * keeps its place, its anchor too). The buffers of decompression (N7, T2475) and the regeneration put in after a block (D712) „po bloku” follow
 * their block and are never written (T3700); with an hour of their own they move by N as any block (T3713); a group of parallel blocks goes
 * whole (one left of it stays where the group stood, T3716). With the settings' changes (`changes`) the buffers are laid again on the file after the change (`replanned`,
 * T2493): a block a buffer that grew or appeared now pushes is written where the day will show it, and counted (D583). Pure: what the window
 * writes and says (`groupActions.ts`).
 *
 * What is said beside (D72 – a warning, the change is written, T2470, D678, D684): the first of – blocks past the day's end (later), blocks of the
 * rest on a fixed block, on a protected one (both ways – since D736 only those that stay: before the rest, begun, and a session, a lecture, a class, a commute
 * – a flexible one too, said as fixed, D739, T3719), work past
 * the maximum, work past the approved boundary, the rest past the bedtime (later) – that the shift made worse. A sleep, a meal and a
 * regeneration of the rest count to neither the day's end nor the bedtime (`lateByNature`, D737, T3715: they stand past them by their nature).
 */
import { dayRaw, type Raw } from '../data/dayEdits'
import { countLabel, logicalClock, plural } from '../format'
import { dayFileFrom, PLAN_MAX, PLAN_MIN, type PlanBlock } from '../model/plan'
import { setsDecompress, type SettingsChange } from '../model/settings'
import { logicalMinuteOf } from '../time/day'
import { plannedSpan, type BlockInfo } from './blocks'
import { dayPlan } from './createDay'
import { computeDay, type DayState } from './day'
import { assumedDrawn, supposedOf } from './energy'
import { atOf, idxOfLogical } from './grid'
import { axisStartsOf, patchedDay, patchedPlan, planAxisStartsOf, restOf, shiftPatches, type DayChanged, type GroupDay } from './groupEdit'
import type { Placed } from './forecast'
import { groupOf, groupRootOf, plannedStart, type BlockPatch } from './parallel'
import { ownMinuteIdx, restStaysKind } from './pushApart'

/** What a block of the rest lying on another is said for (D678, D684), in the order said: a fixed block, a protected one. */
export type RestOnto = 'fixed' | 'protected'
const ONTO: readonly RestOnto[] = ['fixed', 'protected']

/** What a shift of the rest of the day pushed past a limit (logical minutes): the first that applies, in this order. */
export type RestOver =
  /** Blocks of the rest that end after 04:00 of the next morning. */
  | { kind: 'dayEnd'; n: number }
  /** Blocks of the rest whose place in the plan lies on a block of the kind in the foreground, where the axis showed it (`atMins` – those blocks' starts, in order). */
  | { kind: RestOnto; n: number; atMins: number[] }
  /** The forecast end of work after the day type's maximum. */
  | { kind: 'max'; atMin: number }
  /** The forecast end of work (`endMin`) after the approved boundary (today). */
  | { kind: 'boundary'; atMin: number; endMin: number }
  /** The last block of the rest ends (`endMin`) after the plan's bedtime. */
  | { kind: 'bedtime'; atMin: number; endMin: number }

/** A shift of the rest of the day: the day's file and plan after it, the blocks whose start it writes (`moved`, the axis' order), what it pushed past. */
export interface RestShifted extends DayChanged {
  moved: string[]
  /** The blocks of a kind that stays „po bloku” of a moved one written with an hour of their own where they stood (T3721) – no blocks moved (T3727: a series' among them is said). */
  kept: string[]
  over: RestOver | null
}

/**
 * „Przesuń resztę dnia o” ±`minutes` on the day's file (`raw`): the rest from the earliest of `ids` (`restOf`, `today` – the logical day now),
 * later or earlier (see above); `changes` – the settings' changes of rd.json (the buffers of decompression laid again, T2493). Nothing to move (a
 * day gone by, no flexible block after the selected ones, 0 min) – the file as it is.
 */
export function shiftedRestDay(day: GroupDay, raw: Raw | null, ids: readonly string[], minutes: number, today: string, onUnsettled?: () => void, changes?: readonly SettingsChange[]): RestShifted {
  const { ctx } = day
  const date = ctx.date
  const rest = restOf(day, ids, today)
  const take = rest.take
  if (!take.length || rest.atIdx == null || minutes === 0) return { raw: dayRaw(raw, date), plan: [...ctx.plan], pushed: [], moved: [], kept: [], over: null }
  const done = shifted(day, raw, take, minutes, today, onUnsettled)
  const laid = withBuffersLaid(day, done, changes)
  const was = new Map(ctx.plan.map((b) => [b.id, b]))
  const now = new Map(laid.plan.map((b) => [b.id, b]))
  // Moved: a new start, or an hour of its own where it followed another (D672 – written even where its start stays).
  const moved = [...take, ...laid.extra.filter((id) => !take.includes(id))].filter((id) => {
    const a = was.get(id)
    const b = now.get(id)
    return a != null && b != null && (plannedStart(a, was) !== plannedStart(b, now) || a.anchor !== b.anchor)
  })
  // Nothing moved (all at the day's last start, all at their floor): the file as it is – no entry for a block of a template, no group left (T2492).
  if (!moved.length) return { raw: dayRaw(raw, date), plan: [...ctx.plan], pushed: [], moved: [], kept: [], over: null }
  return { raw: laid.raw, plan: laid.plan, pushed: done.pushed, moved, kept: done.kept, over: overOf(day, laid.plan, take, minutes > 0) }
}

/**
 * Rigid (D672, D677): every block of the rest exactly N from where the axis shows it (`axisStart` – the breaks between them stay), one without an
 * hour of its own with one there (its anchor dropped); nothing else moves – no push apart, the day's forecast lays the plan. Later: past the
 * day's last start (03:59, T2492) the tail is laid back in the rest's order. Earlier: never before now (today) nor 04:00 – a group of the rest
 * that would be stands there, the next ones that would be one after another behind it (its length), in their order; never later than its
 * plan (it keeps its place). A group of the rest all in the background (D736, T3701) takes no place of the foreground: never before the floor
 * either, but it neither waits behind the blocks there nor holds the next ones behind it.
 */
function shifted(day: GroupDay, raw: Raw | null, take: readonly string[], minutes: number, today: string, onUnsettled?: () => void): DayChanged & { kept: string[] } {
  const { ctx, state } = day
  const date = ctx.date
  const g = state.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const starts = axisStartsOf(day, take, today)
  // Its plan as the axis draws it – behind a buffer (T3707): what „never later than its plan” keeps and where the rest of a group stays (T3714, T3716).
  const plans = planAxisStartsOf(day, take)
  const was = new Map(ctx.plan.map((b) => [b.id, b]))
  const bgOf = new Map(state.blocks.map((b) => [b.id, b.bg]))
  // The first block of each group of the rest, in its order: where the group goes (`shiftPatches` moves the others with it).
  const roots: string[] = []
  for (const id of take) {
    const r = groupOf(ctx.plan, id)[0]
    if (r != null && !roots.includes(r)) roots.push(r)
  }
  const target = new Map<string, number>()
  const floor = date === today ? Math.max(PLAN_MIN, lm(ownMinuteIdx(g, state.now))) : PLAN_MIN
  let edge = floor
  for (const r of roots) {
    const at = starts.get(r)
    if (at == null) continue
    // Never past 03:59 (a later start is no start of the day: the block would leave the file) – a later shift's tail is laid back below.
    let t = Math.min(at + minutes, PLAN_MAX)
    if (minutes > 0) {
      target.set(r, t)
      continue
    }
    const members = take.filter((id) => groupOf(ctx.plan, id)[0] === r)
    const planned = plans.get(r) ?? null
    // In the background (T3701): at the floor at most, the edge of the foreground untouched; never later than its plan.
    if (members.every((id) => bgOf.get(id) === true)) {
      t = Math.max(t, floor)
      if (planned == null || t < planned) target.set(r, t)
      continue
    }
    const clamped = t < edge
    if (clamped) t = edge
    const length = Math.max(...members.map((id) => was.get(id)?.durationMin ?? 0))
    // Never later than its plan: it keeps its place (and its anchor) – stood at the floor, it holds the next ones behind it as well.
    if (planned != null && t >= planned) {
      edge = clamped ? Math.max(edge, at + length) : floor
      continue
    }
    target.set(r, t)
    edge = clamped ? t + length : floor
  }
  // A start the plan can hold: never past 03:59 (a later one would leave the day's file – T3720).
  const held = (m: number | null | undefined): number | null => (m == null ? null : Math.min(m, PLAN_MAX))
  const moved = shiftPatches(ctx.plan, take, 0, (id) => target.get(id) ?? null, (id) => held(plans.get(id))).map(({ id, patch }): BlockPatch => {
    const b = was.get(id)
    if (patch.startMin == null || !b) return { id, patch }
    // A block that followed another (D672, D677): an hour of its own – unless it stands beside a group's first block.
    const beside = 'alongside' in patch ? patch.alongside : b.alongside
    return b.anchor != null && !('anchor' in patch) && beside == null ? { id, patch: { ...patch, anchor: null } } : { id, patch }
  })
  // T3729, T3731: the blocks of the rest whose place really changes – their group's first block gets a start other than where the axis showed it
  // (`starts`: today the forecast's place, a day to come its plan); a target at that very minute (03:59 already, laid back on it) moves nothing.
  // T3735, T3737: a block whose hour is 03:59 already shown past the day's last start (today's forecast at 04:40) counts as at 03:59 – the start a
  // plan can hold there (`held`); any other one moves when its new start is not where the axis showed it.
  const movingBy = (startOfRoot: (r: string) => number | null | undefined) =>
    new Set(
      take.filter((id) => {
        const r = groupOf(ctx.plan, id)[0] ?? id
        const s = startOfRoot(r)
        const was = starts.get(r)
        return s != null && s !== (plans.get(r) === PLAN_MAX ? held(was) : was)
      })
    )
  const moving = movingBy((r) => target.get(r))
  const kept = keptOf(day, take, moving, today, held)
  let done = { raw: patchedDay(raw, date, ctx.plan, [...moved, ...kept]), plan: patchedPlan(ctx.plan, [...moved, ...kept]) }
  if (minutes < 0) return { ...done, pushed: [], kept: kept.map((p) => p.id) }
  const startOf = (id: string) => {
    const m = new Map(done.plan.map((b) => [b.id, b]))
    const b = m.get(id)
    return b ? plannedStart(b, m) : null
  }
  const heads = take.filter((id) => groupRootOf(new Map(done.plan.map((b) => [b.id, b])), id) == null)
  // Past the day's last start (03:59, T2492) the plan holds no later one: the blocks there are laid again in the rest's order (they meet in the
  // plan; the day shows them one after another past 04:00, said as „za końcem doby”) – never past 03:59.
  if (!heads.some((id) => (startOf(id) ?? Number.NEGATIVE_INFINITY) >= PLAN_MAX)) return { ...done, pushed: [], kept: kept.map((p) => p.id) }
  const after = computeDay({ ...ctx, plan: done.plan })
  const shown = new Map(after.forecast.map((p) => [p.block.id, p]))
  const fix = laidBack(day, shown, heads, startOf, lm, onUnsettled, after.blocks)
  // A block laid back on its old minute moves nothing after all (T3729): the blocks kept for it are not – they keep their anchor (they stand there
  // all the same, so the floor counted with them holds). The moving only shrink (T3735): one laid back is moving still only if it was before.
  const fixed = new Map(fix.map((f) => [f.id, f.patch.startMin]))
  const still = new Set([...movingBy((r) => fixed.get(r) ?? target.get(r))].filter((id) => moving.has(id)))
  const final = fix.length ? keptOf(day, take, still, today, held) : kept
  const patches = [...moved, ...final]
  done = { raw: patchedDay(raw, date, ctx.plan, patches), plan: patchedPlan(ctx.plan, patches) }
  if (fix.length) done = { raw: patchedDay(done.raw, date, done.plan, fix), plan: patchedPlan(done.plan, fix) }
  return { ...done, pushed: [], kept: final.map((p) => p.id) }
}

/**
 * T3721, T3724, T3726: a block of a kind that stays (a commute, a class, a lecture, a session – `restStaysKind`) „po bloku” of a block of the rest
 * that really moves (`moving` – its place changes, T3729, T3731, T3737) – also through a chain of blocks that go with their anchor unwritten (the
 * regeneration put in after a block, a buffer, a block in the background) – stays where it stood: its anchor becomes its hour there (as one not
 * moved by „Przesuń o”, `anchorsToHours`), never past 03:59 (`held`). A begun, parked or cancelled one keeps its plan; one after a block of the rest
 * that keeps its place keeps its anchor; a chain through a block of a kind that stays (it stays itself) or a begun, parked or cancelled one ends.
 * T3734 (replacing T3732): one the forecast does not place (in the background up its chain) is drawn
 * by the axis at its plan's span (`dayItems.ts`) – it stays there too, with an hour of its own. D741 (T3736, replacing T3728 and that part of T3724,
 * T3734): a chain through a parked or cancelled block ends – the block after it the day counts no more is left as it is (its anchor, no hour, out of
 * the warnings and the tail). Today one the forecast does not place whose plan ended by now gets no hour either – it never comes back due (T3736).
 * Where it stood: as the axis draws it – with the energy module a block whose plan's start passed at its plan's place (`supposedOf`, D642, T3738).
 */
function keptOf(day: GroupDay, take: readonly string[], moving: ReadonlySet<string>, today: string, held: (m: number | null | undefined) => number | null): BlockPatch[] {
  const { ctx, state } = day
  const plan = new Map(ctx.plan.map((b) => [b.id, b]))
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  const taken = new Set(take)
  const off = (id: string) => {
    const f = state.facts.blocks.get(id)
    return f != null && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)
  }
  /** The chain of anchors of `id` reaches a moving block through blocks that only go with their anchor. */
  const reaches = (id: string): boolean => {
    let a = plan.get(id)?.anchor ?? null
    for (let depth = 0; a != null && depth < 40; depth++) {
      if (moving.has(a)) return true
      const info = infos.get(a)
      if (taken.has(a) || !info || restStaysKind(info) || off(a)) return false
      a = plan.get(a)?.anchor ?? null
    }
    return false
  }
  const staying = ctx.plan
    .filter((b) => {
      const info = infos.get(b.id)
      return b.anchor != null && !taken.has(b.id) && info != null && restStaysKind(info) && !off(b.id) && reaches(b.id)
    })
    .map((b) => b.id)
  if (!staying.length) return []
  // Where it stood – the minute the axis drew it at (today the forecast's place; one the forecast does not place and another day – its plan's span,
  // behind a buffer, the second 02:xx of a 25-hour day as it is, not `plannedStart`'s sum – T3733, T3734), as the minute with its own number.
  const g = state.grid
  const isToday = ctx.date === today
  const from = new Map(isToday ? state.forecast.map((p) => [p.block.id, p.from] as const) : [])
  const drawn = isToday && assumedDrawn(day, today) ? supposedOf(state) : null
  const minuteAt = (idx: number) => logicalMinuteOf(g.date, atOf(g, Math.ceil(idx) > idxOfLogical(g, PLAN_MAX) ? Math.ceil(idx) : ownMinuteIdx(g, idx)))
  return staying.flatMap((id): BlockPatch[] => {
    const span = from.has(id) ? null : plannedSpan(infos.get(id)!, infos)
    if (isToday && span && span.end <= state.now) return []
    const idx = drawn?.get(id)?.from ?? from.get(id) ?? span?.start
    const at = idx == null ? null : held(minuteAt(idx))
    return at == null ? [] : [{ id, patch: { anchor: null, startMin: at } }]
  })
}

/**
 * The tail of the rest at the day's last start (T2492): the heads from the first one (in the rest's order) the shift put at 03:59 (`PLAN_MAX`) or
 * past it – the others stay. They get the latest starts that keep their order one minute apart, above the floor: the head
 * before them, every block shown before them that stays (a session, a lecture, one of before the rest – by its plan; begun or running – by
 * where it runs; one anchored to or beside a head before the tail, its buffer too – by its key, its anchor's start and length as `plannedKey`)
 * and, today, now; never past 03:59
 * (a later start is no start of the day: the block would leave the file) and never earlier than it started before the change (a later shift).
 * Too few minutes: laid on from the floor, the last ones meet at 03:59 – said as unsettled (`onUnsettled`, as the push at the day's end).
 */
function laidBack(day: GroupDay, shown: ReadonlyMap<string, Placed>, heads: readonly string[], startOf: (id: string) => number | null, lm: (idx: number) => number, onUnsettled?: () => void, after: readonly BlockInfo[] = day.state.blocks): BlockPatch[] {
  // Where it started before the change – its plan as the axis drew it, behind a buffer too (T3714).
  const wasStarts = planAxisStartsOf(day, heads)
  const wasOf = (id: string): number | null => wasStarts.get(id) ?? null
  // From the first head the shift put at 03:59 (its start past it is no start of the day).
  const at = heads.findIndex((id) => (startOf(id) ?? Number.NEGATIVE_INFINITY) >= PLAN_MAX)
  if (at < 0) return []
  const tail = heads.slice(at)
  const isHead = new Set(heads)
  const inTail = new Set(tail)
  // The blocks as the plan after the change has them (`after`, T3725): one T3721 stopped with an hour of its own goes with no head any more.
  const infos = new Map(after.map((b) => [b.id, b]))
  const anchorOf = (b: BlockInfo): BlockInfo | undefined => (b.anchor != null ? ((b.after != null ? infos.get(b.after) : undefined) ?? infos.get(b.anchor)) : undefined)
  /** The block goes with a block of `set` – anchored to it up its chain (after its buffer too) or beside it. */
  const linked = (id: string | null, set: ReadonlySet<string>, depth = 0): boolean => {
    if (id == null || depth > 40) return false
    if (set.has(id)) return true
    const b = infos.get(id)
    return !!b && (linked(b.alongside, set, depth + 1) || linked(b.after ?? null, set, depth + 1) || linked(b.anchor, set, depth + 1))
  }
  /** Where a block going with a head stands in the plan after the change (logical minutes): its anchor's start and length, beside – its first's. */
  const keyOf = (b: BlockInfo, depth = 0): number | null => {
    if (depth > 40) return null
    const of = (x: BlockInfo): number | null => (isHead.has(x.id) ? startOf(x.id) : x.anchor != null || x.alongside != null ? keyOf(x, depth + 1) : x.start == null ? null : lm(x.start))
    if (b.alongside != null) {
      const r = infos.get(b.alongside)
      return r ? of(r) : null
    }
    const a = anchorOf(b)
    const s = a ? of(a) : null
    return s == null || !a ? null : s + a.durationMin
  }
  // The floor: the head before the tail, the blocks that stay shown before the tail's first (not those going with the tail itself), and now.
  let floor = at > 0 ? (startOf(heads[at - 1]!) ?? Number.NEGATIVE_INFINITY) : Number.NEGATIVE_INFINITY
  // T3708: the tail's first the day shows – a block in the background not begun has no place in the forecast; none shown – the day's last start.
  const g = day.state.grid
  const shownFrom = Math.min(...tail.map((id) => shown.get(id)?.from ?? Number.POSITIVE_INFINITY))
  const firstFrom = Number.isFinite(shownFrom) ? shownFrom : idxOfLogical(g, PLAN_MAX)
  for (const p of shown.values()) {
    if (p.bg || p.from >= firstFrom || isHead.has(p.block.id) || linked(p.block.id, inTail)) continue
    const begun = p.running || day.state.facts.blocks.get(p.block.id)?.startedAt != null
    const k = begun || (p.block.start == null && !linked(p.block.id, isHead)) ? lm(p.from) : linked(p.block.id, isHead) ? keyOf(p.block) : lm(p.block.start!)
    if (k != null) floor = Math.max(floor, k)
  }
  const lo = Math.max(floor + 1, lm(ownMinuteIdx(g, day.state.now)))
  const n = tail.length
  let starts: number[]
  if (lo > PLAN_MAX) starts = tail.map(() => PLAN_MAX)
  else if (PLAN_MAX - lo + 1 >= n) starts = tail.map((_, k) => PLAN_MAX - n + 1 + k)
  else starts = tail.map((_, k) => Math.min(lo + k, PLAN_MAX))
  let unsettled = lo > PLAN_MAX || PLAN_MAX - lo + 1 < n
  // A later shift: never earlier than the block started before it – the order kept, meeting at 03:59 at worst.
  for (let k = 0; k < n; k++) {
    const prev = k > 0 ? starts[k - 1]! : Number.NEGATIVE_INFINITY
    const s = Math.min(PLAN_MAX, Math.max(starts[k]!, wasOf(tail[k]!) ?? Number.NEGATIVE_INFINITY, prev))
    if (s <= prev) unsettled = true
    starts[k] = s
  }
  if (unsettled) onUnsettled?.()
  return tail.flatMap((id, k) => (startOf(id) !== starts[k] ? [{ id, patch: { startMin: starts[k]! } }] : []))
}

/**
 * The buffers of decompression laid again on the day's file after the change (T2493, as `withBufferPushes` of a drag, D583): a buffer that grows
 * once its block moves (cut by the bedtime or a fixed block before) or one that appears pushes the blocks after it on the axis of the plan – each
 * whose start it moves from where the change wrote it and from where the day showed it is written there (`extra`); the plan returned is the one
 * the day will show (fresh buffers). Without the setting – the change as it is.
 */
function withBuffersLaid(day: GroupDay, done: DayChanged, changes?: readonly SettingsChange[]): { raw: Raw; plan: PlanBlock[]; extra: string[] } {
  const { ctx } = day
  if (!changes || !setsDecompress(changes)) return { raw: done.raw, plan: done.plan, extra: [] }
  const date = ctx.date
  const file = dayFileFrom(done.raw, date)
  const base = dayPlan(ctx.snapshot, file)
  // D712: no buffer lays itself any more – the file's plan as it is (kept for the shape of the change).
  const laid = base
  const was = new Map(base.map((b) => [b.id, b.startMin]))
  const shown = new Map(ctx.plan.map((b) => [b.id, b.startMin]))
  const fix: BlockPatch[] = []
  for (const b of laid) {
    const w = was.get(b.id)
    if (w == null || b.startMin == null || b.startMin === w || b.startMin === shown.get(b.id)) continue
    fix.push({ id: b.id, patch: { startMin: b.startMin } })
  }
  return { raw: fix.length ? patchedDay(done.raw, date, base, fix) : done.raw, plan: [...laid], extra: fix.map((f) => f.id) }
}

/**
 * D737 (T3715, replacing T3702, T3710): the blocks of the rest the day's end and the bedtime never count – they stand past them by their nature: a
 * sleep (the app has no kind of its own for it: a protected category of life of the kind „inne” – yours), a meal (the kind „posiłek”, protected
 * or not), a regeneration. A routine, a request, any other category you protect counts as any.
 */
const lateByNature = (b: BlockInfo): boolean => b.rules.kind === 'meal' || b.isRegen || (b.protectedLife && b.rules.kind === 'other')

/**
 * What the shift pushed past (T2470): counted on the day after it against the day before it – only what it made worse. A block lying on a fixed
 * or a protected one (D672, D677, D678, D684) both ways, the limits of the day (the day's end, the maximum, the approved boundary, the bedtime)
 * only later. The day's end and the bedtime count the rest's blocks in the foreground but a sleep, a meal and a regeneration (`lateByNature`).
 */
function overOf(day: GroupDay, plan: readonly PlanBlock[], take: readonly string[], later: boolean): RestOver | null {
  const before = day.state
  const after = computeDay({ ...day.ctx, plan: [...plan] })
  const g = after.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const ids = new Set(take)
  const ofRest = (s: DayState) => s.forecast.filter((p) => ids.has(p.block.id) && !p.bg && !lateByNature(p.block))
  const pastDay = (s: DayState) => ofRest(s).filter((p) => p.to > g.length).length
  const n = pastDay(after)
  if (later && n > pastDay(before)) return { kind: 'dayEnd', n }
  // On a block that stays – a block of the rest lies on one of the kind it did not lie on before (each day where its blocks stand then).
  const was = ontoOf(before, ids)
  const fresh = [...ontoOf(after, ids).values()].filter((x) => !was.has(x.key))
  for (const kind of ONTO) {
    const hit = fresh.filter((x) => x.kind === kind)
    if (hit.length) return { kind, n: new Set(hit.map((x) => x.rest)).size, atMins: [...new Set(hit.map((x) => x.at))].sort((x, y) => x - y).map(lm) }
  }
  if (!later) return null
  const end = after.forecastWorkEnd
  const worse = end != null && (before.forecastWorkEnd == null || end > before.forecastWorkEnd)
  if (worse && end > after.boundary.max) return { kind: 'max', atMin: lm(after.boundary.max) }
  const approved = after.boundary.approved
  if (worse && approved != null && end > approved) return { kind: 'boundary', atMin: lm(approved), endMin: lm(end) }
  const lastEnd = (s: DayState) => Math.max(Number.NEGATIVE_INFINITY, ...ofRest(s).map((p) => p.to))
  const last = lastEnd(after)
  if (last > lastEnd(before) && last > after.bedtime.base) return { kind: 'bedtime', atMin: lm(after.bedtime.base), endMin: lm(last) }
  return null
}

/** A block of the rest lying on a fixed or protected one (D678; a block of a kind that stays – as fixed, D739): the pair (`key`), the kind of the other, the start said (index). */
interface Onto {
  key: string
  kind: RestOnto
  rest: string
  at: number
}

/**
 * The blocks of the rest `ids` whose place in the plan (`plannedSpan`) meets a fixed or protected block in the foreground of the day `s` (not of
 * the rest, still on the axis – since D736 one before the rest, a begun one, a session, a lecture, a class, a commute) – each pair once; a block
 * of a kind that stays (`restStaysKind` – a commute, a class, a session, a lecture, a flexible one too) counts as a fixed one (D739, T3719). Only
 * blocks of the plan: one begun outside it („Pracuję”, a meal begun by hand) is a begun one – said of none (D684, T3723, T3730). The
 * other block where the day `s` has it: begun – where it runs, else its plan (one „po bloku” of a block of the rest goes with its anchor; one the
 * forecast shows pushed by the rest – at its own hour still); the start said – where it began, else its plan's.
 */
function ontoOf(s: DayState, ids: ReadonlySet<string>): Map<string, Onto> {
  const byId = new Map(s.blocks.map((b) => [b.id, b]))
  const stays: Array<{ id: string; kind: RestOnto; from: number; to: number; at: number }> = []
  for (const p of s.forecast) {
    const b = p.block
    if (p.bg || b.bg || ids.has(b.id) || !b.inPlan) continue
    const kind: RestOnto | null = b.fixed || restStaysKind(b) ? 'fixed' : b.protectedLife || b.rules.protected ? 'protected' : null
    const startedAt = s.facts.blocks.get(b.id)?.startedAt ?? null
    const span = startedAt != null ? { start: p.from, end: p.to } : plannedSpan(b, byId)
    if (kind && span) stays.push({ id: b.id, kind, from: span.start, to: span.end, at: startedAt ?? span.start })
  }
  const out = new Map<string, Onto>()
  for (const b of s.blocks) {
    if (!ids.has(b.id) || b.bg) continue
    const span = plannedSpan(b, byId)
    if (!span) continue
    for (const x of stays) {
      if (span.start >= x.to || span.end <= x.from) continue
      const key = `${b.id}\n${x.id}`
      out.set(key, { key, kind: x.kind, rest: b.id, at: x.at })
    }
  }
  return out
}

/** What a block of the rest lies on (D678): one of them, several. */
const ONTO_WORDS: Record<RestOnto, readonly [string, string]> = { fixed: ['stały', 'stałe'], protected: ['chroniony', 'chronione'] }

/** The words of what a shift of the rest pushed past (D72): „praca kończy się po maksimum (19:00)”, „1 blok nakłada się na stały (12:30)”. */
export function restOverText(o: RestOver): string {
  switch (o.kind) {
    case 'dayEnd':
      return `${countLabel(o.n, 'blok', 'bloki', 'bloków')} za końcem doby (04:00)`
    case 'fixed':
    case 'protected':
      return `${countLabel(o.n, 'blok', 'bloki', 'bloków')} ${plural(o.n, 'nakłada', 'nakładają', 'nakłada')} się na ${ONTO_WORDS[o.kind][o.atMins.length > 1 ? 1 : 0]} (${o.atMins.map(logicalClock).join(', ')})`
    case 'max':
      return `praca kończy się po maksimum (${logicalClock(o.atMin)})`
    case 'boundary':
      return `koniec pracy ${logicalClock(o.endMin)} – po granicy ${logicalClock(o.atMin)}`
    case 'bedtime':
      return `plan do ${logicalClock(o.endMin)} – po porze snu ${logicalClock(o.atMin)}`
  }
}

/** One day's words, or – several days with a warning – „ostrzeżenia w 2 dniach”. */
export const restOversText = (overs: readonly RestOver[]): string => (overs.length === 1 ? restOverText(overs[0]!) : `ostrzeżenia w ${countLabel(overs.length, 'dniu', 'dniach', 'dniach')}`)
