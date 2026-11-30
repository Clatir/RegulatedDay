/**
 * The blocks set „po:” blocks that leave a day (T3070, T3140): the day's plan drops a block anchored to one that is gone, one after another
 * (`dayPlan`) – one not begun goes with it, as always; one begun (its run in the day's log: `startedAt` – running, paused or done, as
 * `blockFactsOf` says „zaczęty”) never does: it stays with its own start, its anchor taken off, at the start its plan gave it (after its
 * anchors in the day's whole plan – the place the day had for it, so the plan of the day stays as it was, T3145), and the blocks set „po:” it
 * stay with it (their anchor is still in the day – the cascade goes only through the blocks that leave). The start is always one the day's
 * file holds (T3146): out of the day's minutes or not known – where it began, else the day's last minute. One rule for the write of a sprawa
 * planned again (`casePlan`, `morningPlan` – the day's file), the axis under „Zaplanuj…” (D658, `planningOf`, `planningOfGroup`) and the
 * search of its places (D659, `withoutBlocks`). Pure.
 */
import { PLAN_MAX, PLAN_MIN, type DayFile, type PlanBlock } from '../model/plan'
import { logicalMinuteOf } from '../time/day'
import type { DayState } from './day'
import { isBuffer } from './decompress'
import { atOf } from './grid'

/** What leaves with the blocks taken out: `gone` – them and the blocks not begun anchored to them; `kept` – the begun ones, as they stay. */
export interface AnchoredOut {
  gone: Set<string>
  kept: Map<string, PlanBlock>
}

/**
 * What the day's log says of a block: whether it began, and the logical minute it began at (undefined – not known); `inFile` – whether the
 * block is one of the day's file (T3148: only such a block can stay – the write never writes one of the snapshot); left out – every one.
 */
export interface BlockRuns {
  begun: (id: string) => boolean
  startedAt?: (id: string) => number | undefined
  inFile?: (id: string) => boolean
}

/** The start `id` has by its own start or after its anchors in `byId` (logical minutes); null – none known there (or a chain over 20). */
function chainStart(byId: ReadonlyMap<string, PlanBlock>, id: string, depth = 0): number | null {
  const b = byId.get(id)
  if (!b || depth > 20) return null
  if (b.startMin != null) return b.startMin
  const a = b.anchor != null ? byId.get(b.anchor) : undefined
  const s = a ? chainStart(byId, a.id, depth + 1) : null
  return s != null && a ? s + a.durationMin : null
}

/** A start the day's file holds (`planBlockFrom`: `PLAN_MIN`…`PLAN_MAX`). */
const holds = (m: number | null | undefined): m is number => m != null && Number.isInteger(m) && m >= PLAN_MIN && m <= PLAN_MAX

/**
 * The start a begun block that stays is given (T3145, T3146): the one its anchors give it in `plan` (its place before) – one the file holds;
 * else the minute it began at (`startedAt`), within the day's minutes; else the day's last minute (never a block the file refuses).
 */
export function keptStart(plan: ReadonlyMap<string, PlanBlock>, id: string, startedAt?: number): number {
  const chain = chainStart(plan, id)
  if (holds(chain)) return chain
  if (startedAt != null && Number.isFinite(startedAt)) return Math.min(PLAN_MAX, Math.max(PLAN_MIN, Math.round(startedAt)))
  return PLAN_MAX
}

/**
 * The blocks of `plan` that leave with `ids` and the begun ones anchored to them that stay (`runs` – the day's log: begun, began at). Their
 * start is counted on `chainOn` (T3145): the day's plan without the buffers of decompression – `DayContext.basePlan ?? plan`, the
 * `dayPlan(snapshot, file)` the write counts on – never on one the buffers moved; left out – `plan`.
 */
export function anchoredOut(plan: readonly PlanBlock[], ids: ReadonlySet<string>, runs: BlockRuns = { begun: () => false }, chainOn: readonly PlanBlock[] = plan): AnchoredOut {
  const byId = new Map(chainOn.map((b) => [b.id, b]))
  const gone = new Set(ids)
  const kept = new Map<string, PlanBlock>()
  for (let more = gone.size > 0; more; ) {
    more = false
    for (const b of plan) {
      if (gone.has(b.id) || kept.has(b.id) || b.anchor == null || !gone.has(b.anchor)) continue
      // T3140: a buffer of decompression never stays – laid again without its block, it goes with it (as the write's day lays it);
      // T3148: nor a block of the snapshot alone (the write does not write it – the day's plan drops it after the block it follows).
      if (!runs.begun(b.id) || isBuffer(b) || (runs.inFile && !runs.inFile(b.id))) {
        gone.add(b.id)
        more = true
        continue
      }
      kept.set(b.id, { ...b, anchor: null, startMin: keptStart(byId, b.id, runs.startedAt?.(b.id)) })
    }
  }
  return { gone, kept }
}

/** `plan` without the blocks `ids` and what leaves with them (`anchoredOut`): the begun ones anchored to them stay, with their own start. */
export function withoutAnchored(plan: readonly PlanBlock[], ids: ReadonlySet<string>, runs?: BlockRuns, chainOn?: readonly PlanBlock[]): PlanBlock[] {
  const { gone, kept } = anchoredOut(plan, ids, runs, chainOn)
  return plan.filter((b) => !gone.has(b.id)).map((b) => kept.get(b.id) ?? b)
}

/** The plan a kept block's start is counted on (T3145): the day's plan as its file and snapshot give it – without the buffers of decompression. */
export const filePlanOf = (ctx: { plan: readonly PlanBlock[]; basePlan?: readonly PlanBlock[] | undefined }): readonly PlanBlock[] => ctx.basePlan ?? ctx.plan

/**
 * What the day's own count says of its blocks' runs (`DayState.facts`): the same `BlockRuns` the write has from the log (`blockFactsOf`);
 * `file` – the day's file (its blocks are the ones that may stay, `BlockRuns.inFile`); null or left out – not known: every one may.
 */
export function runsOf(state: Pick<DayState, 'facts' | 'grid'>, file?: Pick<DayFile, 'blocks'> | null): BlockRuns {
  const own = file ? new Set(file.blocks.map((b) => b.id)) : null
  return {
    ...(own ? { inFile: (id: string) => own.has(id) } : {}),
    begun: (id) => state.facts.blocks.get(id)?.startedAt != null,
    startedAt: (id) => {
      const at = state.facts.blocks.get(id)?.startedAt
      return at == null ? undefined : Math.round(logicalMinuteOf(state.grid.date, atOf(state.grid, at)))
    }
  }
}
