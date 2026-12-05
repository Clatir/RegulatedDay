/**
 * A new block beside a block of „Dziś” – where its draft stands (D953, D963; T5284, T5288): „Dodaj blok równolegle” of a block's menu (with
 * the block – offset 0) and „+ Blok 9:15” of the column of hours over a block (`hourTarget`: from the minute tapped, the offset from the
 * start of its group's first block as the axis draws it). The rule is a block dropped onto it (D492, `besideNew`): in its group while it has
 * fewer than „Najwięcej bloków naraz”, else right after the group – a block of its own, with the note of a full group. Without a DOM.
 */
import { besideNew, besideOffset, groupEndMin, groupRootOf, plannedStart, type GroupAt } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'

/** What the draft of a new block beside a block gets: its start, the fields of its place (the group, the offset) and a full group's note. */
export interface BesideDraft {
  startMin: number
  /** The fields written over the new block (`startMin`, `anchor`, `alongside`, `besideOf`, `besideMin`). */
  patch: Partial<PlanBlock>
  /** The group was full: the block stands right after it (`parallelFullText`). */
  full: boolean
}

/**
 * The draft of a new block beside block `target` of `plan`, `offsetMin` after the start of its group's first block (0 – with it); `max` –
 * „Najwięcej bloków naraz”, `endOf` – where the axis ends a block (a full group: after its longest one); `at` – the group's place on the axis
 * (`groupBase`) and now: the draft stands where the forecast will show the block (D970). Null – no place (the target is not in the plan, its
 * group's start or end is not known).
 */
export function besideDraft(plan: readonly PlanBlock[], target: string, max: number, endOf: (id: string) => number | null, offsetMin = 0, at: GroupAt = {}): BesideDraft | null {
  const drop = besideNew(plan, target, max, (root) => groupEndMin(plan, root, endOf), offsetMin, at)
  const start = drop?.patch.startMin
  if (!drop || start == null || !Number.isFinite(start)) return null
  return { startMin: start, patch: drop.patch, full: drop.kind === 'full' }
}

/** A tile of the axis as `hourTarget` reads it. */
export interface HourTile {
  id: string
  startMin: number
  endMin: number
  /** Past, ended, parked or cancelled – nothing stands beside it (D492's drop the same). */
  dim?: boolean
}

/**
 * D963, D970 (T5295): where the axis counts the group of block `id` from – the one base of the offset of „+ Blok” (`hourTarget`), of the draft's
 * place (`besideDraft`) and of the forecast (`putBeside`): its first block's tile (running – where it began), else (that one not drawn or dimmed:
 * over, the forecast counts from the block standing for it) the block's own tile less its offset. Null – neither is drawn.
 */
export function groupBase(plan: readonly PlanBlock[], tiles: readonly HourTile[], id: string): number | null {
  const map = new Map(plan.map((b) => [b.id, b]))
  const shown = (x: string) => tiles.find((t) => t.id === x && !t.dim)
  const root = shown(groupRootOf(map, id) ?? id)
  if (root) return root.startMin
  const own = shown(id)
  return own ? own.startMin - besideOffset(map, id) : null
}

/**
 * D953 b, D963: the block a tap of the column of hours at minute `min` lands in – a block of the plan drawn over that minute, not dimmed (the
 * earliest one when several are) – and the new block's offset from its group's first block as the axis draws it (`groupBase`). Null – the hour is free;
 * so is one before the group's start (review r2: a block of the group in its own window before its first block, T1261 – the draft at the minute tapped,
 * of no group).
 */
export function hourTarget(plan: readonly PlanBlock[], tiles: readonly HourTile[], min: number): { target: string; offsetMin: number } | null {
  const ids = new Set(plan.map((b) => b.id))
  const under = tiles.filter((t) => ids.has(t.id) && !t.dim && t.startMin <= min && min < t.endMin).sort((a, b) => a.startMin - b.startMin)[0]
  if (!under) return null
  const base = groupBase(plan, tiles, under.id) ?? under.startMin
  return min < base ? null : { target: under.id, offsetMin: min - base }
}

/**
 * T5297 (review r2), T5306 (review r3), T5314 (review r4): where a block ends for the end of a full group – where the axis ends it (`shown`); a block
 * the axis cannot draw yet (`fromPlan`: the draft saved a moment ago, a block saved by an earlier tap and not in the plan the axis was drawn from) – in
 * the axis' terms too: where it stands (`besideNew` with the same `at`: the group's place on the axis and its offset, never before now), without the
 * group's place where its plan ends it. Any other block the axis does not draw (parked, cancelled – on purpose) has no end there: null.
 */
export function axisEndOf(plan: readonly PlanBlock[], shown: (id: string) => number | null, fromPlan: (id: string) => boolean = () => false, at: GroupAt = {}): (id: string) => number | null {
  const map = new Map(plan.map((b) => [b.id, b]))
  return (id) => {
    const end = shown(id)
    if (end != null) return end
    const b = fromPlan(id) ? map.get(id) : undefined
    if (!b) return null
    const start = at.base != null && groupRootOf(map, id) != null ? Math.max(at.nowMin ?? Number.NEGATIVE_INFINITY, at.base + besideOffset(map, id)) : plannedStart(b, map)
    return start == null ? null : start + b.durationMin
  }
}
