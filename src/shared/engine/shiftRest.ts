/**
 * „Przesuń resztę dnia o…” (N17, D584, D672, D677, D684, D736, T2465–T2475, T2490–T2494): from the earliest of the selected blocks of a day the
 * blocks after it (`restOf` – since D736 every block of any kind, `restShiftable`: flexible, fixed, protected – a meal, a sleep of yours –, in
 * the background, and those without an hour of their own) shift by ±N minutes on the day's file, as one change – rigid both ways (D672 later,
 * D677 earlier; replacing D584's way): every one exactly N from where the axis shows it (`shiftPatches` from `axisStart` – today the forecast's
 * place, one the drawing assumes at its plan's place there – T6089, a day to come its plan, a 25-hour day's doubled hour as there), so the breaks between them stay; one without an hour of its own („po
 * bloku”) gets one there (its anchor dropped); nothing else moves – a session (one waiting for „Zacznij” too), a lecture, a class (of a „zjazd”,
 * remote, stationary), a commute (`restStaysKind`, D737–D739, T3706, T3718) with an hour of its own, a begun, parked or cancelled block stays and
 * one of the rest may lie on it, or on a block before the rest (said on a fixed or a protected one only – a session, a lecture, a class, a commute
 * of the plan, a flexible one too, as a fixed one, D739, T3719 –, D72, D684) – the day's forecast lays it as for any plan (at its hour, beside a
 * fixed block – D708, D701); one of them „po bloku” of a block of the rest keeps its anchor and goes with it, unwritten (D742, T3739) – a rider
 * of the rest when that block moved: the edge of „Wcześniej” and the warnings count it with the rest (T3740). Later: past
 * the day's last start the rest is laid back from 03:59 a minute apart, in its order (T2492). Earlier: never before now (today) nor 04:00 – a
 * block that would be stands there and the next ones that would be follow it one after another, in their order (a block in the background
 * stands there too, but holds none behind it – T3701); never later than its plan as the axis draws it (behind a buffer, T3714 – such a block
 * keeps its place, its anchor too, and holds the next ones behind itself and its followers: the blocks the axis shows after it „po bloku” and
 * those of its group left of the rest – D743, T3746, T3749). The buffers of decompression (N7, T2475) and the regeneration put in after a block (D712) „po bloku” follow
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
import type { DayFacts } from './facts'
import { atOf, idxOfLogical } from './grid'
import { axisStartsOf, judgeGroup, patchedDay, patchedPlan, planAxisStartsOf, restDayOf, restOf, restTilesOf, shiftPatches, type DayChanged, type GroupDay } from './groupEdit'
import type { RestBack } from './restStarts'
import type { Placed } from './forecast'
import { groupOf, groupRootOf, placedAfter, plannedStart, type BlockPatch } from './parallel'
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

/**
 * A shift of the rest of the day: the day's file and plan after it, the blocks whose start it writes (`moved`, the axis' order), what it pushed past;
 * `back` – the blocks of it that began by themselves whose starts go back first (D1082, the events the window writes before the file); `by` – the
 * minutes each block moved really goes: the ones asked for, fewer for one stopped at now, at 04:00 or behind another one there, and at 03:59.
 */
export interface RestShifted extends DayChanged {
  moved: string[]
  by: ReadonlyMap<string, number>
  over: RestOver | null
  back: RestBack[]
}

/**
 * T3740: the block of the rest `id` rides with (D742) – the first block of `take` up its chain of anchors, through any other one going with its
 * anchor; a block beside another goes with its group's first one (T3743, `groupRootOf` – as `blockInfos`, T1166, T3747: not one whose start waits
 * for it, `placedAfter`, T3750); a begun block ends the chain (it stands where it ran), and so does one beside a block of the rest left of its group
 * (it stays, T3716) and a parked or cancelled one: the blocks after it the day shows not (T3746 – by the plan too, as today). Null – none, or `id`
 * begun or of the rest itself. Its riders go with it unwritten and count as of the rest wherever the shift is judged (the edge, the warnings) – as
 * the day shows them (T3741). `keep` (T3749): the group of the rest keeps its place – a block beside it left of the group stays with it (D743) and
 * goes with its first one; `through` (T3748): the chain goes on past a parked or cancelled block – the block of the rest one after it would go with.
 */
function riddenBy(plan: ReadonlyMap<string, PlanBlock>, facts: DayFacts, take: ReadonlySet<string>, id: string, o: { keep?: boolean; through?: boolean } = {}): string | null {
  if (take.has(id) || facts.blocks.get(id)?.startedAt != null) return null
  /**
   * The block a block goes with: the first block of its group (`groupRootOf` – one naming a block gone from the plan stands with the first of the
   * others beside it, or by itself, T3745), else its anchor; undefined – beside one of the rest (left there).
   */
  const next = (x: string): string | null | undefined => {
    const root = groupRootOf(plan, x)
    if (root != null && !placedAfter(plan, root, x)) return take.has(root) && !o.keep ? undefined : root
    return plan.get(x)?.anchor ?? null
  }
  let a = next(id)
  for (let depth = 0; a != null && depth < 40; depth++) {
    if (take.has(a)) return a
    const f = facts.blocks.get(a)
    if (f && (f.startedAt != null || (!o.through && (f.parkedAt != null || f.cancelledAt != null)))) return null
    a = next(a)
  }
  return null
}

/**
 * „Przesuń resztę dnia o” ±`minutes` on the day's file (`raw`): the rest from the earliest of `ids` (`restOf`, `today` – the logical day now),
 * later or earlier (see above); `changes` – the settings' changes of rd.json (the buffers of decompression laid again, T2493). Nothing to move (a
 * day gone by, no flexible block after the selected ones, 0 min) – the file as it is. `late` (D1115, T6640) – the button of „Nachodzi na „X””: the rest
 * later by the delay, so a block waiting from now under the running one, and the ones the forecast holds behind it, move from their planned hours – the
 * breaks of the plan stay (from now they would come later by the delay twice) – and the rest is what the plan has from that block's hour on (`restIn`). `dragged` –
 * D1117: the blocks of `ids` a hand drags – one of a kind the rest leaves (a commute, a class) goes too (`withDragged`).
 */
export function shiftedRestDay(
  given: GroupDay,
  raw: Raw | null,
  ids: readonly string[],
  minutes: number,
  today: string,
  onUnsettled?: () => void,
  changes?: readonly SettingsChange[],
  keep: readonly string[] = [],
  late = false,
  dragged: readonly string[] = []
): RestShifted {
  const date = given.ctx.date
  // D1082: later, a block of the rest that began by itself, untouched since, goes back to „not begun” and moves with it (`keep` – one whose start
  // stays). Earlier (T6242) none: it began at its hour already – an earlier one is in the past.
  const { day, back } = minutes > 0 ? restDayOf(given, ids, today, keep, late) : { day: given, back: [] }
  const { ctx } = day
  const rest = restOf(day, ids, today, late)
  const take = dragged.length ? withDragged(day, rest.take, dragged, minutes, today) : rest.take
  const none = (): RestShifted => ({ raw: dayRaw(raw, date), plan: [...ctx.plan], pushed: [], moved: [], by: new Map(), over: null, back: [] })
  if (!take.length || rest.atIdx == null || minutes === 0) return none()
  const done = shifted(day, raw, take, minutes, today, onUnsettled, late)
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
  if (!moved.length) return none()
  // T6244: only the starts of blocks it moved go back – one that stays at its hour (no room after 03:59) keeps its start (taken back, its start by
  // itself – of the same id – would never come again).
  const going = new Set(moved)
  // A block goes as far as the first one of its group (`shifted` puts the group whole).
  const by = new Map(
    take.flatMap((id): Array<[string, number]> => {
      const root = groupOf(ctx.plan, id)[0]
      const from = root != null ? done.from.get(root) : undefined
      const at = root != null && now.has(root) ? plannedStart(now.get(root)!, now) : null
      return going.has(id) && from != null && at != null ? [[id, at - from]] : []
    })
  )
  return { raw: laid.raw, plan: laid.plan, pushed: done.pushed, moved, by, over: overOf(day, laid.plan, take, minutes > 0, today), back: back.filter((b) => going.has(b.block)) }
}

/**
 * D1117: the rest of the day with the blocks dragged by hand. The rest leaves a commute and a class where they stand (D737–D739), but a drag of one
 * moves it („Przesuń o”, D305) – it goes by the same minutes as the blocks after it, in its place on the axis.
 */
function withDragged(day: GroupDay, take: readonly string[], dragged: readonly string[], minutes: number, today: string): string[] {
  const out = [...take]
  const own = judgeGroup(day, dragged, { k: 'shift', minutes }, today).take.filter((id) => !out.includes(id))
  const starts = axisStartsOf(day, [...out, ...own], today)
  const at = (id: string): number => starts.get(id) ?? Number.POSITIVE_INFINITY
  for (const id of own) {
    const i = out.findIndex((x) => at(x) > at(id))
    out.splice(i < 0 ? out.length : i, 0, id)
  }
  return out
}

/**
 * Rigid (D672, D677): every block of the rest exactly N from where the axis shows it (`axisStart` – the breaks between them stay), one without an
 * hour of its own with one there (its anchor dropped); nothing else moves – no push apart, the day's forecast lays the plan. Later: past the
 * day's last start (03:59, T2492) the tail is laid back in the rest's order. Earlier: never before now (today) nor 04:00 – a group of the rest
 * that would be stands there, the next ones that would be one after another behind it (its length), in their order; never later than its
 * plan (it keeps its place) – a group that keeps its place holds the edge behind itself and its followers, clamped or not (D743). A group of the
 * rest all in the background (D736, T3701) takes no place of the foreground: never before the floor either, but it neither waits behind the
 * blocks there nor holds the next ones behind it. `from` – where each block stood that the minutes were counted from.
 */
function shifted(day: GroupDay, raw: Raw | null, take: readonly string[], minutes: number, today: string, onUnsettled?: () => void, late = false): DayChanged & { from: ReadonlyMap<string, number | null> } {
  const { ctx, state } = day
  const date = ctx.date
  const g = state.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  // T6089: from where the axis draws each – a block of today the drawing assumes at its plan's place (D642) from there, not from now.
  const assumed = restTilesOf(day, today)
  const starts = axisStartsOf(day, take, today)
  for (const id of take) {
    const tile = assumed.get(id)
    if (tile) starts.set(id, lm(tile.from))
  }
  // Its plan as the axis draws it – behind a buffer (T3707): what „never later than its plan” keeps and where the rest of a group stays (T3714, T3716).
  const plans = planAxisStartsOf(day, take)
  if (late) for (const [id, at] of plans) if (at != null && at < (starts.get(id) ?? at)) starts.set(id, at)
  const was = new Map(ctx.plan.map((b) => [b.id, b]))
  // T6089: a block „po bloku” of one moved from its tile (the forecast holds it after its anchor's place from now) stays right after it – as far
  // behind its anchor as the plan's axis has it, not N from the forecast's place (a gap would open between them).
  // Through a block of a kind that stays and rides with it (D742); only later (earlier it keeps its place where the day shows it, D743), and never
  // earlier than it stood (its anchor still before now – the forecast holds both where they were).
  const fromTile = new Set(take.filter((id) => assumed.has(id)))
  const inRest = new Set(take)
  for (const id of minutes > 0 ? take : []) {
    if (fromTile.has(id)) continue
    let anchor = was.get(id)?.anchor ?? null
    for (let depth = 0; anchor != null && !inRest.has(anchor) && depth < 40; depth++) anchor = was.get(anchor)?.anchor ?? null
    if (anchor == null || !fromTile.has(anchor)) continue
    const [a, own, behind, stood] = [starts.get(anchor), plans.get(id), plans.get(anchor), starts.get(id)]
    if (a == null || own == null || behind == null || stood == null) continue
    starts.set(id, Math.max(stood - minutes, a + (own - behind)))
    fromTile.add(id)
  }
  const bgOf = new Map(state.blocks.map((b) => [b.id, b.bg]))
  // The first block of each group of the rest, in its order: where the group goes (`shiftPatches` moves the others with it).
  const roots: string[] = []
  for (const id of take) {
    const r = groupOf(ctx.plan, id)[0]
    if (r != null && !roots.includes(r)) roots.push(r)
  }
  const target = new Map<string, number>()
  const floor = date === today ? Math.max(PLAN_MIN, lm(ownMinuteIdx(g, state.now))) : PLAN_MIN
  const taken = new Set(take)
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  const placed = new Map(state.forecast.map((p) => [p.block.id, p]))
  /** T3741: where the day shows a block (grid indices) – today the forecast's place (none: it shows none), a day to come its plan. */
  const shownSpan = (id: string): { start: number; end: number } | null => {
    if (date === today) {
      const drawn = assumed.get(id)
      if (drawn) return { start: drawn.from, end: drawn.to }
      const p = placed.get(id)
      return p ? { start: p.from, end: p.to } : null
    }
    const info = infos.get(id)
    return info ? plannedSpan(info, infos) : null
  }
  // The block of the rest each block rides with – once for the shift (T3751): as the group moves, and as it keeps its place (`keep`, T3749).
  const ridesWith = new Map(ctx.plan.map((b) => [b.id, riddenBy(was, state.facts, taken, b.id)]))
  const staysWith = new Map(ctx.plan.map((b) => [b.id, riddenBy(was, state.facts, taken, b.id, { keep: true })]))
  /**
   * T3740–T3743: how far a group of the rest reaches past its start on the axis (minutes): its longest block, or a block shown after it „po bloku”
   * (its riders, a block beside one – its group, a regeneration put in after it) – as the day shows them; one it shows not (a parked one up the
   * chain – by the plan too, T3746), one parked or cancelled itself (T3745) and one in the background hold nothing. For a group that keeps its
   * place too (`kept`, D743) – with the blocks of its group left of the rest and those after them (T3749): they stay with it.
   */
  const reach = (r: string, members: readonly string[], kept = false): number => {
    const length = Math.max(...members.map((id) => was.get(id)?.durationMin ?? 0))
    const from = shownSpan(r)?.start
    if (from == null) return length
    const own = new Set(members)
    let end = length
    for (const b of ctx.plan) {
      const by = (kept ? staysWith : ridesWith).get(b.id)
      const f = state.facts.blocks.get(b.id)
      if (by == null || !own.has(by) || infos.get(b.id)?.bg !== false || f?.parkedAt != null || f?.cancelledAt != null) continue
      const span = shownSpan(b.id)
      if (span) end = Math.max(end, span.end - from)
    }
    return end
  }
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
    // Never later than its plan: it keeps its place (and its anchor) and holds the next ones behind it and what the axis shows after it „po bloku”
    // (a regeneration, a commute) and the blocks of its group left of the rest with theirs (T3749) – clamped or not: none of them lies on it (D743, T3746).
    if (planned != null && t >= planned) {
      edge = Math.max(edge, at + reach(r, members, true))
      continue
    }
    target.set(r, t)
    // It moves: its riders with it – the next ones go behind them too (T3740).
    edge = clamped ? t + reach(r, members) : floor
  }
  // The blocks left of a moved group stay where it stood – never past 03:59 (a later start would leave the day's file – T3716, T3720).
  const held = (m: number | null | undefined): number | null => (m == null ? null : Math.min(m, PLAN_MAX))
  const moved = shiftPatches(ctx.plan, take, 0, (id) => target.get(id) ?? null, (id) => held(plans.get(id))).map(({ id, patch }): BlockPatch => {
    const b = was.get(id)
    if (patch.startMin == null || !b) return { id, patch }
    // A block that followed another (D672, D677): an hour of its own – unless it stands beside a group's first block.
    const beside = 'alongside' in patch ? patch.alongside : b.alongside
    return b.anchor != null && !('anchor' in patch) && beside == null ? { id, patch: { ...patch, anchor: null } } : { id, patch }
  })
  let done = { raw: patchedDay(raw, date, ctx.plan, moved), plan: patchedPlan(ctx.plan, moved) }
  if (minutes < 0) return { ...done, pushed: [], from: starts }
  const startOf = (id: string) => {
    const m = new Map(done.plan.map((b) => [b.id, b]))
    const b = m.get(id)
    return b ? plannedStart(b, m) : null
  }
  const heads = take.filter((id) => groupRootOf(new Map(done.plan.map((b) => [b.id, b])), id) == null)
  // Past the day's last start (03:59, T2492) the plan holds no later one: the blocks there are laid again in the rest's order (they meet in the
  // plan; the day shows them one after another past 04:00, said as „za końcem doby”) – never past 03:59.
  if (heads.some((id) => (startOf(id) ?? Number.NEGATIVE_INFINITY) >= PLAN_MAX)) {
    const after = computeDay({ ...ctx, plan: done.plan })
    const shown = new Map(after.forecast.map((p) => [p.block.id, p]))
    const fix = laidBack(day, shown, heads, startOf, lm, onUnsettled, after.blocks)
    if (fix.length) done = { raw: patchedDay(done.raw, date, done.plan, fix), plan: patchedPlan(done.plan, fix) }
  }
  return { ...done, pushed: [], from: starts }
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
  // The blocks as the plan after the change has them (`after`, T3725): one left of a moved group (T3716) goes with no head any more.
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
      // D963, D965: a start of its own after its first block.
      const r = infos.get(b.alongside)
      const k = r ? of(r) : null
      return k == null ? null : k + (b.besideMin ?? 0)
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
function overOf(day: GroupDay, plan: readonly PlanBlock[], take: readonly string[], later: boolean, today: string): RestOver | null {
  const before = day.state
  const after = computeDay({ ...day.ctx, plan: [...plan] })
  const g = after.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const ids = new Set(take)
  // T3740: the riders of the blocks of the rest whose place moved (the plan's span, before and after) – of the rest in every count here.
  const spanStart = (s: DayState) => {
    const m = new Map(s.blocks.map((b) => [b.id, b]))
    return (id: string): number | null => {
      const b = m.get(id)
      return b ? (plannedSpan(b, m)?.start ?? null) : null
    }
  }
  const was = spanStart(before)
  const now = spanStart(after)
  const movedRest = new Set(take.filter((id) => was(id) !== now(id)))
  const planOf = new Map(day.ctx.plan.map((b) => [b.id, b]))
  const isToday = day.ctx.date === today
  const riders = new Set<string>()
  // T3748: today a block that would ride with the rest but for a parked or cancelled block up its chain (a commute beside a cancelled one – no rider,
  // T3746) stays where the forecast lays it, not by its plan through the block taken down.
  const behind = new Set<string>()
  for (const b of day.ctx.plan) {
    const by = riddenBy(planOf, before.facts, ids, b.id)
    if (by != null) {
      if (movedRest.has(by)) riders.add(b.id)
    } else if (isToday && riddenBy(planOf, before.facts, ids, b.id, { through: true }) != null) behind.add(b.id)
  }
  const ofRest = (s: DayState) => s.forecast.filter((p) => (ids.has(p.block.id) || riders.has(p.block.id)) && !p.bg && !lateByNature(p.block))
  const pastDay = (s: DayState) => ofRest(s).filter((p) => p.to > g.length).length
  const n = pastDay(after)
  if (later && n > pastDay(before)) return { kind: 'dayEnd', n }
  // On a block that stays – a block of the rest lies on one of the kind it did not lie on before (each day where its blocks stand then).
  const had = ontoOf(before, ids, riders, isToday, behind)
  const fresh = [...ontoOf(after, ids, riders, isToday, behind).values()].filter((x) => !had.has(x.key))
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
 * blocks of the plan: one begun outside it („Pracuję”, a meal begun by hand) is a begun one – said of none (D684, T3723, T3730). The riders of the
 * rest (`riders`, T3740 – „po bloku” of a block of the rest that moved, D742) are of the rest: one of a kind that stays is no fixed block to it,
 * and each – a commute, a regeneration put in after a block – is checked as a block of the rest (a protected one still a stay to the others). The
 * other block where the day `s` has it: begun – where it runs, or one behind a parked or cancelled block up its chain to the rest (`behind`, today,
 * T3748 – its plan runs through the block taken down) – where the forecast lays it, else its plan (one the forecast shows pushed by the rest – at
 * its own hour still); the start said – where it began, else where it stands.
 */
function ontoOf(s: DayState, ids: ReadonlySet<string>, riders: ReadonlySet<string>, isToday: boolean, behind: ReadonlySet<string>): Map<string, Onto> {
  const byId = new Map(s.blocks.map((b) => [b.id, b]))
  const placed = new Map(s.forecast.map((p) => [p.block.id, p]))
  const stays: Array<{ id: string; kind: RestOnto; from: number; to: number; at: number }> = []
  for (const p of s.forecast) {
    const b = p.block
    // D739 p. 2: a block of a kind that stays is one to lie on also behind – a lecture of „Wykład online (nagrywanie)” starts in the background.
    if (((p.bg || b.bg) && !restStaysKind(b)) || ids.has(b.id) || !b.inPlan || (riders.has(b.id) && restStaysKind(b))) continue
    const kind: RestOnto | null = b.fixed || restStaysKind(b) ? 'fixed' : b.protectedLife || b.rules.protected ? 'protected' : null
    const startedAt = s.facts.blocks.get(b.id)?.startedAt ?? null
    const span = startedAt != null || behind.has(b.id) ? { start: p.from, end: p.to } : plannedSpan(b, byId)
    if (kind && span) stays.push({ id: b.id, kind, from: span.start, to: span.end, at: startedAt ?? span.start })
  }
  // D739 p. 2: one of a kind that stays planned behind, not begun – the forecast lays no flexible block behind that is not begun – where its plan has it.
  for (const b of s.blocks) {
    if (!b.bg || placed.has(b.id) || ids.has(b.id) || riders.has(b.id) || !b.inPlan || !restStaysKind(b)) continue
    const f = s.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const span = plannedSpan(b, byId)
    if (span) stays.push({ id: b.id, kind: 'fixed', from: span.start, to: span.end, at: span.start })
  }
  const out = new Map<string, Onto>()
  for (const b of s.blocks) {
    const rider = !ids.has(b.id)
    const f = s.facts.blocks.get(b.id)
    if ((rider && !riders.has(b.id)) || b.bg || (rider && (f?.parkedAt != null || f?.cancelledAt != null))) continue
    // T3741: a rider as the day shows it – today the forecast's place (one it shows not is in no warning); one parked or cancelled itself – in
    // none either (T3745). A block behind a parked or cancelled one is no rider (T3746) – it is one that stays (today `behind`, T3748).
    const p = rider && isToday ? placed.get(b.id) : undefined
    if (rider && isToday && !p) continue
    const span = p ? { start: p.from, end: p.to } : plannedSpan(b, byId)
    if (!span) continue
    for (const x of stays) {
      // Never a block with itself (T3744): a rider today is where the forecast shows it, as a stay where its plan has it – they may differ.
      if (x.id === b.id || span.start >= x.to || span.end <= x.from) continue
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
