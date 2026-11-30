/**
 * „Przesuń resztę dnia o…” (N17, D584, D672, D677, T2465–T2475, T2490–T2494): from the earliest of the selected blocks of a day the flexible blocks
 * after it (`restOf` – the blocks the push apart moves, D367, past fixed blocks too, and those without an hour of their own) shift by ±N minutes
 * on the day's file, as one change – rigid both ways (D672 later, D677 earlier; replacing D584's way): every one exactly N from where the axis
 * shows it (`shiftPatches` from `axisStart` – today the forecast's place, a day to come its plan, a 25-hour day's doubled hour as there), so the
 * breaks between them stay; one without an hour of its own („po bloku”) gets one there (its anchor dropped); nothing else moves – a fixed,
 * protected or begun block stays and one of the rest may lie on it, or on a block before the rest (said, D72) – the day's forecast lays it as
 * for any plan. Later: past the day's last start the rest is laid back from 03:59 a minute apart, in its order (T2492). Earlier: never before
 * now (today) nor 04:00 – a block that would be stands there and the next ones that would be follow it one after another, in their order; never
 * later than its plan (such a block keeps its place, its anchor too). Waiting, session, lecture and background blocks stay; the buffers of
 * decompression (N7, T2475) follow their block and are never written; a group of parallel blocks goes whole. With the settings' changes
 * (`changes`) the buffers are laid again on the file after the change (`replanned`, T2493): a block a buffer that grew or appeared now pushes is
 * written where the day will show it, and counted (D583). Pure: what the window writes and says (`groupActions.ts`).
 *
 * What is said beside (D72 – a warning, the change is written, T2470, D678): the first of – blocks past the day's end (later), blocks of the rest
 * on a fixed, a protected, a begun block or one before the rest (both ways), work past the maximum, work past the approved boundary, the rest past
 * the bedtime (later) – that the shift made worse.
 */
import { dayRaw, type Raw } from '../data/dayEdits'
import { countLabel, logicalClock, plural } from '../format'
import { dayFileFrom, PLAN_MAX, PLAN_MIN, type PlanBlock } from '../model/plan'
import { setsDecompress, type SettingsChange } from '../model/settings'
import { logicalMinuteOf } from '../time/day'
import { plannedSpan, type BlockInfo } from './blocks'
import { replanned } from './context'
import { dayPlan } from './createDay'
import { computeDay, type DayState } from './day'
import { isBuffer } from './decompress'
import { atOf } from './grid'
import { axisStartsOf, patchedDay, patchedPlan, restOf, shiftPatches, type DayChanged, type GroupDay } from './groupEdit'
import type { Placed } from './forecast'
import { groupOf, groupRootOf, plannedStart, type BlockPatch } from './parallel'
import { ownMinuteIdx } from './pushApart'

/**
 * What a block of the rest may lie on after a shift (D672, D677, D678), in the order said: a fixed block, a protected one, a begun one, one before
 * the rest (on the axis, staying there).
 */
export type RestOnto = 'fixed' | 'protected' | 'begun' | 'before'
const ONTO: readonly RestOnto[] = ['fixed', 'protected', 'begun', 'before']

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
  if (!take.length || rest.atIdx == null || minutes === 0) return { raw: dayRaw(raw, date), plan: [...ctx.plan], pushed: [], moved: [], over: null }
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
  if (!moved.length) return { raw: dayRaw(raw, date), plan: [...ctx.plan], pushed: [], moved: [], over: null }
  return { raw: laid.raw, plan: laid.plan, pushed: done.pushed, moved, over: overOf(day, laid.plan, take, rest.atIdx, minutes > 0) }
}

/**
 * Rigid (D672, D677): every block of the rest exactly N from where the axis shows it (`axisStart` – the breaks between them stay), one without an
 * hour of its own with one there (its anchor dropped); nothing else moves – no push apart, the day's forecast lays the plan. Later: past the
 * day's last start (03:59, T2492) the tail is laid back in the rest's order. Earlier: never before now (today) nor 04:00 – a group of the rest
 * that would be stands there, the next ones that would be one after another behind it (its length), in their order; never later than its
 * plan (it keeps its place).
 */
function shifted(day: GroupDay, raw: Raw | null, take: readonly string[], minutes: number, today: string, onUnsettled?: () => void): DayChanged {
  const { ctx, state } = day
  const date = ctx.date
  const g = state.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const starts = axisStartsOf(day, take, today)
  const was = new Map(ctx.plan.map((b) => [b.id, b]))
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
    const clamped = t < edge
    if (clamped) t = edge
    const length = Math.max(...take.filter((id) => groupOf(ctx.plan, id)[0] === r).map((id) => was.get(id)?.durationMin ?? 0))
    const b = was.get(r)
    const planned = b ? plannedStart(b, was) : null
    // Never later than its plan: it keeps its place (and its anchor) – stood at the floor, it holds the next ones behind it as well.
    if (planned != null && t >= planned) {
      edge = clamped ? Math.max(edge, at + length) : floor
      continue
    }
    target.set(r, t)
    edge = clamped ? t + length : floor
  }
  const patches = shiftPatches(ctx.plan, take, 0, (id) => target.get(id) ?? null).map(({ id, patch }): BlockPatch => {
    const b = was.get(id)
    if (patch.startMin == null || !b) return { id, patch }
    // A block that followed another (D672, D677): an hour of its own – unless it stands beside a group's first block.
    const beside = 'alongside' in patch ? patch.alongside : b.alongside
    return b.anchor != null && !('anchor' in patch) && beside == null ? { id, patch: { ...patch, anchor: null } } : { id, patch }
  })
  let done = { raw: patchedDay(raw, date, ctx.plan, patches), plan: patchedPlan(ctx.plan, patches) }
  if (minutes < 0) return { ...done, pushed: [] }
  const startOf = (id: string) => {
    const m = new Map(done.plan.map((b) => [b.id, b]))
    const b = m.get(id)
    return b ? plannedStart(b, m) : null
  }
  const heads = take.filter((id) => groupRootOf(new Map(done.plan.map((b) => [b.id, b])), id) == null)
  // Past the day's last start (03:59, T2492) the plan holds no later one: the blocks there are laid again in the rest's order (they meet in the
  // plan; the day shows them one after another past 04:00, said as „za końcem doby”) – never past 03:59.
  if (heads.some((id) => (startOf(id) ?? Number.NEGATIVE_INFINITY) >= PLAN_MAX)) {
    const shown = new Map(computeDay({ ...ctx, plan: done.plan }).forecast.map((p) => [p.block.id, p]))
    const fix = laidBack(day, shown, heads, startOf, lm, onUnsettled)
    if (fix.length) done = { raw: patchedDay(done.raw, date, done.plan, fix), plan: patchedPlan(done.plan, fix) }
  }
  return { ...done, pushed: [] }
}

/**
 * The tail of the rest at the day's last start (T2492): the heads from the first one (in the rest's order) the shift put at 03:59 (`PLAN_MAX`) or
 * past it – the others stay. They get the latest starts that keep their order one minute apart, above the floor: the head
 * before them, every block shown before them that stays (fixed, protected – by its plan; begun or running – by where it runs; one anchored to
 * or beside a head before the tail, its buffer too – by its key, its anchor's start and length as `plannedKey`) and, today, now; never past 03:59
 * (a later start is no start of the day: the block would leave the file) and never earlier than it started before the change (a later shift).
 * Too few minutes: laid on from the floor, the last ones meet at 03:59 – said as unsettled (`onUnsettled`, as the push at the day's end).
 */
function laidBack(day: GroupDay, shown: ReadonlyMap<string, Placed>, heads: readonly string[], startOf: (id: string) => number | null, lm: (idx: number) => number, onUnsettled?: () => void): BlockPatch[] {
  const wasPlan = new Map(day.ctx.plan.map((b) => [b.id, b]))
  const wasOf = (id: string): number | null => {
    const b = wasPlan.get(id)
    return b ? plannedStart(b, wasPlan) : null
  }
  // From the first head the shift put at 03:59 (its start past it is no start of the day).
  const at = heads.findIndex((id) => (startOf(id) ?? Number.NEGATIVE_INFINITY) >= PLAN_MAX)
  if (at < 0) return []
  const tail = heads.slice(at)
  const isHead = new Set(heads)
  const inTail = new Set(tail)
  const infos = new Map(day.state.blocks.map((b) => [b.id, b]))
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
  const first = shown.get(tail[0]!)
  if (first)
    for (const p of shown.values()) {
      if (p.bg || p.from >= first.from || isHead.has(p.block.id) || linked(p.block.id, inTail)) continue
      const begun = p.running || day.state.facts.blocks.get(p.block.id)?.startedAt != null
      const k = begun || p.block.start == null && !linked(p.block.id, isHead) ? lm(p.from) : linked(p.block.id, isHead) ? keyOf(p.block) : lm(p.block.start!)
      if (k != null) floor = Math.max(floor, k)
    }
  const g = day.state.grid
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
  const laid = replanned(ctx, base, changes, file)
  const was = new Map(base.map((b) => [b.id, b.startMin]))
  const shown = new Map(ctx.plan.map((b) => [b.id, b.startMin]))
  const fix: BlockPatch[] = []
  for (const b of laid) {
    const w = was.get(b.id)
    if (isBuffer(b) || w == null || b.startMin == null || b.startMin === w || b.startMin === shown.get(b.id)) continue
    fix.push({ id: b.id, patch: { startMin: b.startMin } })
  }
  return { raw: fix.length ? patchedDay(done.raw, date, base, fix) : done.raw, plan: [...laid], extra: fix.map((f) => f.id) }
}

/**
 * What the shift pushed past (T2470): counted on the day after it against the day before it – only what it made worse. A block lying on another
 * (D672, D677, D678) both ways, the limits of the day (the day's end, the maximum, the approved boundary, the bedtime) only later. `atIdx` – where
 * the rest starts on the axis (the blocks before it).
 */
function overOf(day: GroupDay, plan: readonly PlanBlock[], take: readonly string[], atIdx: number, later: boolean): RestOver | null {
  const before = day.state
  const after = computeDay({ ...day.ctx, plan: [...plan] })
  const g = after.grid
  const lm = (idx: number) => logicalMinuteOf(g.date, atOf(g, idx))
  const ids = new Set(take)
  const ofRest = (s: DayState) => s.forecast.filter((p) => ids.has(p.block.id) && !p.bg)
  const pastDay = (s: DayState) => ofRest(s).filter((p) => p.to > g.length).length
  const n = pastDay(after)
  if (later && n > pastDay(before)) return { kind: 'dayEnd', n }
  // On a block that stays – more blocks of the rest lie on one of the kind in the plan than before.
  const stays = staysOf(before, ids, atIdx)
  const was = ontoOf(before, ids, stays)
  const now = ontoOf(after, ids, stays.map((x) => movedStay(x, after)))
  for (const kind of ONTO) {
    const hit = now.get(kind)!
    if (hit.n > was.get(kind)!.n) return { kind, n: hit.n, atMins: hit.at.map(lm) }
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

/** A block that stays in the foreground where a block of the rest may lie (D672, D677): its kind, where the axis showed it, the start said. */
interface Stay {
  id: string
  kind: RestOnto
  from: number
  to: number
  at: number
}

/** A begun block where the day shows it after the shift (one paused after an anchor of the rest goes with it); the others where they stood. */
function movedStay(x: Stay, after: DayState): Stay {
  if (x.kind !== 'begun') return x
  const p = after.forecast.find((q) => q.block.id === x.id && !q.bg)
  return p ? { ...x, from: p.from, to: p.to } : x
}

/**
 * The blocks that stay in the foreground of the day before the shift (not of the rest `ids`, not a buffer of decompression, still on the axis):
 * fixed, protected, begun (running or paused – said by where it began), and the others shown before the rest (`atIdx`) – each where the axis
 * showed it.
 */
function staysOf(s: DayState, ids: ReadonlySet<string>, atIdx: number): Stay[] {
  const out: Stay[] = []
  for (const p of s.forecast) {
    const b = p.block
    if (p.bg || b.bg || ids.has(b.id) || b.decompress != null) continue
    const startedAt = s.facts.blocks.get(b.id)?.startedAt ?? null
    const kind: RestOnto | null = b.fixed ? 'fixed' : b.protectedLife || b.rules.protected ? 'protected' : startedAt != null ? 'begun' : p.from < atIdx ? 'before' : null
    if (kind) out.push({ id: b.id, kind, from: p.from, to: p.to, at: startedAt ?? b.start ?? p.from })
  }
  return out
}

/** The blocks of the rest `ids` whose place in the plan (`plannedSpan`) meets a block that stays, by its kind (`n`), and those blocks' starts (`at`). */
function ontoOf(s: DayState, ids: ReadonlySet<string>, stays: readonly Stay[]): Map<RestOnto, { n: number; at: number[] }> {
  const byId = new Map(s.blocks.map((b) => [b.id, b]))
  const out = new Map(ONTO.map((k) => [k, { n: 0, at: new Set<number>() }]))
  for (const b of s.blocks) {
    if (!ids.has(b.id) || b.bg) continue
    const span = plannedSpan(b, byId)
    if (!span) continue
    for (const kind of ONTO) {
      const on = stays.filter((x) => x.kind === kind && span.start < x.to && span.end > x.from)
      if (!on.length) continue
      const o = out.get(kind)!
      o.n++
      for (const x of on) o.at.add(x.at)
    }
  }
  return new Map([...out].map(([k, o]) => [k, { n: o.n, at: [...o.at].sort((x, y) => x - y) }]))
}

/** What a block of the rest lies on (D678): one of them, several. */
const ONTO_WORDS: Record<RestOnto, readonly [string, string]> = { fixed: ['stały', 'stałe'], protected: ['chroniony', 'chronione'], begun: ['zaczęty', 'zaczęte'], before: ['poprzedni', 'poprzednie'] }

/** The words of what a shift of the rest pushed past (D72): „praca kończy się po maksimum (19:00)”, „1 blok nakłada się na stały (12:30)”. */
export function restOverText(o: RestOver): string {
  switch (o.kind) {
    case 'dayEnd':
      return `${countLabel(o.n, 'blok', 'bloki', 'bloków')} za końcem doby (04:00)`
    case 'fixed':
    case 'protected':
    case 'begun':
    case 'before':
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
