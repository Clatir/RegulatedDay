/**
 * D706: every block of today gone by – not begun (its hour passed), begun (paused) or over – may be dragged on the axis of „Dziś” to now or later;
 * it moves there. A begun or ended one becomes a block not begun at its new place and its run leaves the day (the energy and the grades as without it;
 * the timer's `unrun` – an `undo` of each event of its run, `rerun` its „Cofnij”). A drop before now changes nothing (as before: such a block was not
 * dragged at all). A block running now is not one of them (it is not gone by), nor one paused before its planned end (review r1: it is not gone by
 * – the run so far is never taken off for it), nor one taken off the plan before it began, nor a block of a layer (a session, a lecture, a class of
 * a „zjazd” – T: to confirm, D706 says „każdy”). A block „po bloku” is one: its anchor becomes an hour when it moves (`unanchored`, D708 p. 3).
 * Pure – the axes („Dziś” – `dayItems`, „Tydzień” / „3 dni” – `week.ts`) and the moves use it.
 */
import { DRAG_STEP_MIN, type PlanBlock } from '../model/plan'
import { draggableKind, type BlockInfo } from './blocks'
import type { DayState } from './day'
import { isRunning, pausedPlaceOf, type BlockFact } from './facts'

/**
 * A block of today the axis drags only to now or later (D706): of its own hour or „po bloku” (not of a layer), not running, not taken off the plan
 * before it began, and gone by – its end (`endIdx`: where the axis shows it; a block not begun – at the latest its plan's end, the forecast may hold
 * one „po bloku” at now; a paused one – its plan's end) at or before `nowIdx`: an ended one, one paused after its plan's end, one not begun whose time passed. A block the axis
 * drags anyway (`movableBlock`) is not one (the caller says so).
 */
export function aheadBlock(b: BlockInfo, f: BlockFact | undefined, endIdx: number, nowIdx: number): boolean {
  // A buffer of decompression (D386) is no block of its own hour to carry anywhere: it stands after its block (review r2).
  if (!draggableKind(b) || b.decompress != null || (b.anchor == null && b.start == null)) return false
  if (f?.startedAt != null ? isRunning(f) : f?.parkedAt != null || f?.cancelledAt != null) return false
  return endIdx <= nowIdx
}

/**
 * Where a block of today is gone by for D706 (an index) – one rule for the axes („Dziś” `dayItems`, „Tydzień” `week.ts`) and the move (`weekMove.ts`
 * `movingOf`, the energy on trial): over – its end (also one ended early by „Zakończ o…”); paused – its plan's end (`planEnd`; one a start swapped with,
 * D478, waits at its place to come – `placed` – null: never gone by); not begun – where the forecast puts it (`placed`), at the latest its plan's end (the
 * forecast holds one „po bloku” at now). No plan's end – a block not begun: `axisEnd` (where the axis shows its end); a begun one: none. Null – no end known.
 */
export function aheadEnd(f: BlockFact | undefined, placed: { to: number } | undefined, planEnd: number | null, axisEnd: number | null = null): number | null {
  // No plan's end (review r3) – where the axis shows its end; never for a begun block (review r4: one paused without a plan's end is not gone by).
  const plan = planEnd ?? axisEnd
  if (f?.startedAt != null) {
    if (f.endedAt != null) return f.endedAt
    return pausedPlaceOf(f) != null && placed ? null : planEnd
  }
  const shown = placed?.to ?? plan
  return shown == null ? null : plan != null ? Math.min(shown, plan) : shown
}

/** D706: the block `b` of today is one the axis drags to now or later (`aheadBlock` at `aheadEnd` – the caller says it is not `movableBlock`). */
export function isAhead(b: BlockInfo, f: BlockFact | undefined, placed: { to: number } | undefined, planEnd: number | null, nowIdx: number, axisEnd: number | null = null): boolean {
  const end = aheadEnd(f, placed, planEnd, axisEnd)
  return end != null && aheadBlock(b, f, end, nowIdx)
}

/** A block „po bloku” moved (D706): its anchor becomes the hour it is put at (D708 p. 3) – the change writes `anchor: null` with the start. */
export function unanchored<C extends { block: PlanBlock; patch: Partial<PlanBlock> }>(c: C): C {
  return c.block.anchor == null ? c : { ...c, block: { ...c.block, anchor: null }, patch: { ...c.patch, anchor: null } }
}

/** Where such a block may be dropped (logical minutes): now or later – the 5-min step of the axis that holds now counts as now. */
export const aheadDropOk = (startMin: number, nowMin: number): boolean => startMin >= Math.floor(nowMin / DRAG_STEP_MIN) * DRAG_STEP_MIN

/** The day as it would be without the run of block `id` (what the moved block lies on is counted as if it never began – D706, D708). */
export function withoutRun(state: DayState, id: string): DayState {
  const blocks = new Map(state.facts.blocks)
  blocks.delete(id)
  return { ...state, facts: { ...state.facts, blocks } }
}

/**
 * The line after a block gone by moved (D706): „Przeniesiono: <nazwa> · przebieg zdjęty z dnia” (with „Cofnij” beside it); `ran` false – it had no run to
 * take off (it never began, or its start was taken back meanwhile): „Przeniesiono: <nazwa>”.
 */
export const movedAheadText = (name: string, ran = true): string => runOffText(`Przeniesiono: ${name}`, ran)

/** The words of a move of a block gone by (D706; D720 – a swap: „Zamieniono: A ↔ B”) with „ · przebieg zdjęty z dnia” when its run left the day (`ran`). */
export const runOffText = (words: string, ran = true): string => (ran ? `${words} · przebieg zdjęty z dnia` : words)
