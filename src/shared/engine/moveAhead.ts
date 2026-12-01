/**
 * D706: every block of today gone by – not begun (its hour passed), begun (paused) or over – may be dragged on the axis of „Dziś” to now or later;
 * it moves there. A begun or ended one becomes a block not begun at its new place and its run leaves the day (the energy and the grades as without it;
 * the timer's `unrun` – an `undo` of each event of its run, `rerun` its „Cofnij”). A drop before now changes nothing (as before: such a block was not
 * dragged at all). A block running now is not one of them (it is not gone by), nor one taken off the plan before it began, nor one of no hour of its
 * own (D305 – „po bloku”, a session, a lecture, a class of a „zjazd”). Pure – the axis (`dayItems`) and „Dziś” (`TodayPage`) use it.
 */
import { DRAG_STEP_MIN } from '../model/plan'
import { ownHourBlock, type BlockInfo } from './blocks'
import type { DayState } from './day'
import { isRunning, type BlockFact } from './facts'

/**
 * A block of today the axis drags only to now or later (D706): of its own hour, not taken off the plan before it began, not running, and begun
 * (ended or paused) or gone by not begun (`endIdx` – where the axis shows its end, at or before `nowIdx`). A block the axis drags anyway
 * (`movableBlock`) is not one.
 */
export function aheadBlock(b: BlockInfo, f: BlockFact | undefined, endIdx: number, nowIdx: number): boolean {
  if (!ownHourBlock(b)) return false
  if (f?.startedAt != null) return !isRunning(f)
  return f?.parkedAt == null && f?.cancelledAt == null && endIdx <= nowIdx
}

/** Where such a block may be dropped (logical minutes): now or later – the 5-min step of the axis that holds now counts as now. */
export const aheadDropOk = (startMin: number, nowMin: number): boolean => startMin >= Math.floor(nowMin / DRAG_STEP_MIN) * DRAG_STEP_MIN

/** The day as it would be without the run of block `id` (what the moved block lies on is counted as if it never began – D706, D708). */
export function withoutRun(state: DayState, id: string): DayState {
  const blocks = new Map(state.facts.blocks)
  blocks.delete(id)
  return { ...state, facts: { ...state.facts, blocks } }
}

/** The line after a begun block moved (D706): „Przeniesiono: <nazwa> · przebieg zdjęty z dnia” (with „Cofnij” beside it). */
export const movedAheadText = (name: string): string => `Przeniesiono: ${name} · przebieg zdjęty z dnia`
