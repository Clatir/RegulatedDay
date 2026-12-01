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
import { isRunning, type BlockFact } from './facts'

/**
 * A block of today the axis drags only to now or later (D706): of its own hour or „po bloku” (not of a layer), not running, not taken off the plan
 * before it began, and gone by – its end (`endIdx`: where the axis shows it; a block not begun – at the latest its plan's end, the forecast may hold
 * one „po bloku” at now; a paused one – its plan's end) at or before `nowIdx`: an ended one, one paused after its plan's end, one not begun whose time passed. A block the axis
 * drags anyway (`movableBlock`) is not one (the caller says so).
 */
export function aheadBlock(b: BlockInfo, f: BlockFact | undefined, endIdx: number, nowIdx: number): boolean {
  if (!draggableKind(b) || (b.anchor == null && b.start == null)) return false
  if (f?.startedAt != null ? isRunning(f) : f?.parkedAt != null || f?.cancelledAt != null) return false
  return endIdx <= nowIdx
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
export const movedAheadText = (name: string, ran = true): string => (ran ? `Przeniesiono: ${name} · przebieg zdjęty z dnia` : `Przeniesiono: ${name}`)
