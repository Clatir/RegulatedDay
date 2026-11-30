/**
 * The axis of the day under the fields of „Zaplanuj…” (D658) – only to look at: the day as „Dziś” draws it (`dayAxis`), its free gaps (D624:
 * the ones the places of D659 are looked for in – `freeGaps` of the day without the sprawy's own blocks of before, `slotDayOf`), and where
 * the sprawa – a group: each one after another – would stand at the day and the hour of the fields, with the blocks it pushes apart (D367)
 * at their new places. The count is the write's own (T3060): `plannedOf` takes the plan after the change from `planningOf` /
 * `planningOfGroup` – the very functions `planOnAxis` / `planGroupOnAxis` write by – and the axis only compares where the day draws each
 * block now and with that plan (`drawnAfter`, the comparison of the drag's preview). Nothing is pushed apart here. Without a DOM.
 */
import { freeGaps, GAP_STEP_MIN } from '@shared/engine/gapFill'
import { logicalSpan } from '@shared/engine/grid'
import { countLabel, logicalClock } from '@shared/format'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'
import { logicalMinuteOf } from '@shared/time/day'
import type { DayModel } from '../../store/day'
import { blockColor, blockName, type Names } from '../plan/blockView'
import { dayAxis } from '../plan/dayItems'
import type { BlockSpan } from '../plan/Timeline'
import { drawnAfter } from '../today/dayPush'
import { slotDayOf } from './gapSlots'
import type { BesideAsk } from './besidePlan'
import { planningOfGroup, type GroupBeside } from './groupPlan'
import { planningOf } from './planOnAxis'

/** Said in the axis's place while the day of the field is not read yet. */
export const AXIS_COUNTING_TEXT = 'Liczę dzień…'

/** Said in the axis's place for a day that cannot be read now (its log not known): no axis is guessed (T3065). */
export const AXIS_UNREADABLE_TEXT = 'Nie mogę teraz odczytać tego dnia.'

/** Why „Postaw na osi” is off with no hour in the field and none proposed (T3079: no place counted). */
export const NO_PLACE_TEXT = 'Brak wolnego miejsca tego dnia – wpisz godzinę.'

/**
 * What planning puts into the day, counted without a write: the new blocks, the day's plan after the change and how many blocks the write
 * pushes apart (`pushed` – the number of the bar's „Przesunięto N”, T3074; a block that only follows a pushed one is not counted).
 */
export interface Planned {
  blocks: readonly PlanBlock[]
  after: readonly PlanBlock[]
  pushed: number
  /** D694 – planned beside a block (`beside` asked): what it came to, one sprawa as a group of one; null – not asked. */
  beside: GroupBeside | null
}

/**
 * The sprawy `records` on `model`'s day from `startMin` as the write counts them (T3060): one sprawa of the page (`group` false) as
 * „Postaw na osi” – `planningOf` with the length typed (`lengthMin`, D464); a group as „Zaplanuj” of „Od której?” – `planningOfGroup`.
 * `beside` (D694, „Równolegle z „…””): beside that block, `startMin` not used – a sprawa beside it already, or no place beside it, has no new
 * block (`blocks` empty, the day as it is). Null – nothing to plan.
 */
export function plannedOf(model: DayModel, today: string, records: readonly RequestRecord[], startMin: number, o: { group: boolean; lengthMin?: number; beside?: BesideAsk }): Planned | null {
  if (!records.length) return null
  if (!o.group) {
    const r = records[0]!
    const p = planningOf(model, today, r, startMin, o.lengthMin, o.beside)
    const b = p.beside
    if (!b) return { blocks: [p.block], after: p.after, pushed: p.pushed.length, beside: null }
    const none: GroupBeside = { refused: false, root: null, join: [], full: [], same: [] }
    const beside: GroupBeside =
      b.kind === 'refused' ? { ...none, refused: true } : b.kind === 'same' ? { ...none, same: [r.id] } : b.kind === 'join' ? { ...none, root: b.root, join: [r.id] } : { ...none, root: b.root, full: [r.id] }
    return { blocks: b.kind === 'join' || b.kind === 'full' ? [p.block] : [], after: p.after, pushed: p.pushed.length, beside }
  }
  const p = planningOfGroup(model, today, records, startMin, false, o.beside)
  return { blocks: p.blocks, after: p.after, pushed: p.pushed.length, beside: p.beside }
}

/** A block of the day on the axis: where it is drawn; `was` – it moves (D367), drawn at its new place, `was` its place now; `gone` – the change takes it out. */
export interface AxisTile {
  id: string
  title: string
  color: string
  startMin: number
  endMin: number
  background: boolean
  dim: boolean
  /** D642: drawn at its plan's place where the energy assumes it. */
  supposed: boolean
  was?: BlockSpan
  gone?: true
}

/** The shadow of a sprawa's block: where it will stand; `clash` – the name of a block it lies on after the change (T3064: shown only). */
export interface AxisShadow {
  id: string
  title: string
  color: string
  startMin: number
  endMin: number
  clash: string | null
}

export interface AxisPreview {
  date: string
  /** The range drawn (logical minutes, whole hours). */
  from: number
  to: number
  tiles: AxisTile[]
  shadows: AxisShadow[]
  gaps: BlockSpan[]
  /** Today: now (the part before it is gone by); another day – null. */
  nowMin: number | null
  /** How many blocks the write pushes apart (`Planned.pushed`). */
  pushed: number
}

/**
 * The free gaps of `model`'s day for `records` at the instant `at` (logical minutes, in order): the gaps of D624 on the day without the
 * sprawy's own blocks (`slotDayOf` – the day the places of D659 are looked for on), today not before the minute rounded up (T3062).
 */
export function axisGaps(model: DayModel, records: readonly RequestRecord[], today: string, at: number): BlockSpan[] {
  const day = slotDayOf(model, records, today, at)
  const g = day.state.grid
  const notBefore = day.fromMin ?? Number.NEGATIVE_INFINITY
  return freeGaps(day.ctx, day.state, day.laying)
    .map((x) => logicalSpan(g, x.from, x.to))
    .map((s) => ({ startMin: Math.max(s.startMin, notBefore), endMin: s.endMin }))
    .filter((s) => s.endMin > s.startMin)
}

/** The first point of the grid of 5 min at or after `m`. */
const ceilStep = (m: number) => Math.ceil(m / GAP_STEP_MIN) * GAP_STEP_MIN

/**
 * The start a click at minute `min` of `gap` puts into the field (T3063): the point on the grid of 5 min, moved so that the whole
 * `lengthMin` stands in the gap (a gap shorter than it – its first point of the grid); never before `notBefore` (today: the minute now
 * rounded up – a place gone by). Null – nothing of the gap is left on the grid: the click sets nothing.
 */
export function gapStartAt(gap: BlockSpan, min: number, lengthMin: number, notBefore = Number.NEGATIVE_INFINITY): number | null {
  const lo = Math.max(ceilStep(gap.startMin), ceilStep(notBefore))
  if (lo >= gap.endMin) return null
  const hi = Math.max(lo, Math.floor((gap.endMin - lengthMin) / GAP_STEP_MIN) * GAP_STEP_MIN)
  return Math.min(hi, Math.max(lo, Math.round(min / GAP_STEP_MIN) * GAP_STEP_MIN))
}

/**
 * The axis of `model`'s day (D658) at the instant `now`: its blocks as „Dziś” draws them, each moved one at its new place (`planned` – the
 * plan after the change, `plannedOf`), the ones the change takes out (the sprawy's old blocks, a buffer of decompression taken) as gone, the
 * shadows of the new blocks where the day will draw them, and `gaps` (`axisGaps`). `planned` null – no shadow (no hour, nothing to plan).
 */
export function axisPreview(model: DayModel, today: string, names: Names, planned: Planned | null, gaps: readonly BlockSpan[], now: number): AxisPreview {
  const isToday = model.date === today
  const axis = dayAxis(model, names, isToday ? now : null, today)
  const moves = planned ? drawnAfter(model, planned.after, isToday ? 'forecast' : 'plan') : new Map<string, BlockSpan>()
  const inPlan = new Set(model.ctx.plan.map((b) => b.id))
  const kept = new Set(planned?.after.map((b) => b.id) ?? [])
  const tiles: AxisTile[] = axis.items.map((i) => {
    const tile: AxisTile = { id: i.id, title: i.title, color: i.color, startMin: i.startMin, endMin: i.endMin, background: i.background, dim: i.dim === true, supposed: i.supposed === true }
    if (planned && inPlan.has(i.id) && !kept.has(i.id)) return { ...tile, gone: true }
    const to = moves.get(i.id)
    return to && (to.startMin !== i.startMin || to.endMin !== i.endMin) ? { ...tile, startMin: to.startMin, endMin: to.endMin, was: { startMin: i.startMin, endMin: i.endMin } } : tile
  })
  // A shadow lies on what stands in the foreground after the change (T3064): not a block in the background, a dimmed one or one taken out.
  const standing = tiles.filter((t) => !t.gone && !t.background && !t.dim)
  const shadows: AxisShadow[] = (planned?.blocks ?? []).map((b) => {
    const start = b.startMin ?? 0
    const at = moves.get(b.id) ?? { startMin: start, endMin: start + b.durationMin }
    const back = b.background ?? model.state.settings.categories[b.categoryId]?.startsInBackground ?? false
    const hit = back ? undefined : standing.find((t) => t.startMin < at.endMin && t.endMin > at.startMin)
    return { id: b.id, title: blockName(b, names), color: blockColor(b.categoryId, names), startMin: at.startMin, endMin: at.endMin, clash: hit?.title ?? null }
  })
  const spans = [...tiles, ...shadows, ...gaps]
  const whole = logicalSpan(model.state.grid, 0, model.state.grid.length)
  const lo = Math.min(axis.from, ...spans.map((s) => s.startMin))
  const hi = Math.max(axis.to, ...spans.map((s) => s.endMin))
  return {
    date: model.date,
    from: Math.max(whole.startMin, Math.floor(lo / 60) * 60),
    to: Math.min(whole.endMin, Math.ceil(hi / 60) * 60),
    tiles,
    shadows,
    gaps: [...gaps],
    nowMin: isToday ? Math.round(logicalMinuteOf(model.date, now)) : null,
    pushed: planned?.pushed ?? 0
  }
}

/**
 * Whether minute `min` of a gap is under what stands there after the change (T3072): a block moved there (D367) or a shadow – a click on it
 * is a click on a block (nothing); a block in the background, or one the change takes out, covers nothing.
 */
export function coveredAt(p: Pick<AxisPreview, 'tiles' | 'shadows'>, min: number): boolean {
  const on = (s: BlockSpan) => s.startMin <= min && min < s.endMin
  return p.shadows.some(on) || p.tiles.some((t) => t.was != null && !t.background && !t.gone && on(t))
}

/**
 * The line under the axis: „Stanie 10:00–10:30 · przesunie 2 bloki · nachodzi na „Sesja NY”” (a group: „Staną …”; the blocks the write pushes
 * apart – T3074); no shadow – nothing.
 */
export function previewText(p: Pick<AxisPreview, 'shadows' | 'pushed'>): string {
  if (!p.shadows.length) return ''
  const from = Math.min(...p.shadows.map((s) => s.startMin))
  const to = Math.max(...p.shadows.map((s) => s.endMin))
  const clash = p.shadows.find((s) => s.clash != null)?.clash
  return [`${p.shadows.length > 1 ? 'Staną' : 'Stanie'} ${logicalClock(from)}–${logicalClock(to)}`, ...(p.pushed ? [`przesunie ${countLabel(p.pushed, 'blok', 'bloki', 'bloków')}`] : []), ...(clash ? [`nachodzi na „${clash}”`] : [])].join(' · ')
}
