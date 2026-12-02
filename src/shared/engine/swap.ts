/**
 * Zamiana miejscami (D720): a block grabbed by the right half of its tile and dropped onto another block swaps places with it – „Dziś”, „Szablony”
 * and the columns of „Tydzień” / „3 dni” (between days too). The rule of the places („para trzyma brzegi”): of the two places the earlier one (`P` –
 * its day, then its start) and the later one (`Q`); the block that goes to P starts at P's start, the one that goes to Q ends at Q's end; each keeps
 * its length (the places – where their tiles stand, the lengths – their plans', T3450). Only the two move (D708, „sztywna oś”): what they lie on is
 * said as after any move; a block „po bloku” of either that does not move itself stays where it stands with its hour, and each leaves its group of
 * parallel blocks as a moved block does (D708 p. 3, `placePatch`, `anchorsToHours`). Two blocks of one group never swap (they start together –
 * nothing to swap, T3452). Pure.
 */
import type { Raw } from '../data/dayEdits'
import type { PlanBlock } from '../model/plan'
import type { DayFacts } from './facts'
import { draggedDays, type DragFiles, type DragMove, type GroupDragged } from './groupDrag'
import { axisStartOf, groupPush, patchedDay, patchedPlan } from './groupEdit'
import { groupOf, placePatch, type BlockPatch } from './parallel'
import { withoutRun } from './moveAhead'
import { draggedBlock } from './planEdit'
import { anchorsToHours, overlapAfter } from './rigid'

/** A block of a swap: its day, the place its tile takes on the axis (logical minutes) and its own length (the plan's – it goes with it). */
export interface SwapSide {
  date: string
  startMin: number
  endMin: number
  durationMin: number
}

/** Where a block of a swap goes: its day and its new start (logical minutes). */
export interface SwapPlace {
  date: string
  startMin: number
}

/** The place `a` is the earlier one (P): its day, then its start, then its end – the same place twice: `a` (T3450). */
const isEarlier = (a: SwapSide, b: SwapSide): boolean => (a.date !== b.date ? a.date < b.date : a.startMin !== b.startMin ? a.startMin < b.startMin : a.endMin <= b.endMin)

/**
 * D720 p. 3: where blocks `a` and `b` go when they swap. The earlier place is P, the later Q: the block that goes to P (the one that stood at Q) starts at
 * P's start, the one that goes to Q ends at Q's end; lengths stay. A 9:00–10:00, B 10:00–10:30 → B 9:00–9:30, A 9:30–10:30.
 */
export function swapPlaces(a: SwapSide, b: SwapSide): { a: SwapPlace; b: SwapPlace } {
  const aFirst = isEarlier(a, b)
  const p = aFirst ? a : b
  const q = aFirst ? b : a
  const toQ = aFirst ? a : b
  const atP: SwapPlace = { date: p.date, startMin: p.startMin }
  const atQ: SwapPlace = { date: q.date, startMin: q.endMin - toQ.durationMin }
  return aFirst ? { a: atQ, b: atP } : { a: atP, b: atQ }
}

/** The words over the block a swap would be dropped onto (D720 p. 5): „⇄ Zamień z „Analiza””. */
export const swapHintText = (name: string): string => `⇄ Zamień z „${name}”`

/** Whether blocks `a` and `b` of one day's plan are of one group of parallel blocks (D492) – such two never swap (T3452). */
export const sameGroup = (plan: readonly PlanBlock[], a: string, b: string): boolean => groupOf(plan, a).includes(b)

/**
 * The patches of a swap within one day (D720, D708 p. 3): each block at its new start (kept in the logical day, `draggedBlock`), out of its group of
 * parallel blocks (`placePatch` – the rest of a group stays a group) and – one gone by „po bloku” (D706) – its anchor an hour; every block „po bloku”
 * of either that does not move stays where the axis shows it (`startOf`), with that hour (`anchorsToHours`). The moved ones first, then the others –
 * the order the day's file takes them (`shiftPatches`).
 */
export function swapPatches(plan: readonly PlanBlock[], moves: ReadonlyArray<{ id: string; startMin: number }>, startOf: (id: string) => number | null, facts?: Pick<DayFacts, 'blocks'>): BlockPatch[] {
  const moving = new Set(moves.map((m) => m.id))
  const own: BlockPatch[] = []
  const others: BlockPatch[] = []
  for (const m of moves) {
    const b = plan.find((x) => x.id === m.id)
    if (!b) continue
    const placed = placePatch(plan, m.id, { startMin: draggedBlock(b, m.startMin).startMin, ...(b.anchor != null ? { anchor: null } : {}) })
    own.push({ id: m.id, patch: placed.patch })
    others.push(...placed.others.filter((o) => !moving.has(o.id)))
  }
  return [...own, ...others, ...anchorsToHours(plan, moving, startOf, facts)]
}

/**
 * The files of a swap of the columns (D720, the way of a group's drag – `draggedDays`): within one day – one change of its file (`swapPatches`, the
 * blocks „po bloku” from where its axis shows them – `today` the logical day now), what „Rozsuń” would write and what the two lie on (D708); between two
 * days – each block as „Przenieś na…” moves one, at its new start (`draggedDays` with the two moves: the halves that bring first, one „Cofnij” of both
 * days). `moves` – the two blocks, each from its day to the day it goes to at its new start; `unrun` – a begun block gone by among them (D706): what they lie
 * on counted as if it never began (its run leaves the day after the write).
 */
export function swappedDays(f: DragFiles, moves: readonly DragMove[], today: string, o: { onUnsettled?: () => void; unrun?: string } = {}): GroupDragged {
  const within = moves.every((m) => m.to === m.date && m.date === moves[0]!.date)
  if (!within) return draggedDays(f, { take: [...moves], along: [], stayed: [], delta: { days: 0, minutes: 0 } }, today, o.onUnsettled ? { onUnsettled: o.onUnsettled } : {})
  const date = moves[0]!.date
  const day = f.days.get(date)!
  const raw: Raw | null = f.raws.get(date) ?? null
  const patches = swapPatches(day.ctx.plan, moves, (id) => axisStartOf(day, id, today, true), day.state.facts)
  const plan = patchedPlan(day.ctx.plan, patches)
  const moving = new Set(moves.map((m) => m.id))
  const ahead = date >= today
  const counted = o.unrun ? { ...day, state: withoutRun(day.state, o.unrun) } : day
  const spread = ahead ? groupPush(counted, plan, moving, o.onUnsettled ? { onUnsettled: o.onUnsettled } : {}) : []
  const overlap = ahead ? overlapAfter(counted.ctx, counted.state, plan, moving, date === today ? 'forecast' : 'plan') : undefined
  const after = patchedDay(raw, date, day.ctx.plan, patches)
  return {
    days: [{ date, before: raw, after, pushed: [], plan, ...(spread.length ? { spread } : {}), ...(overlap ? { overlap } : {}) }],
    stages: [{ date, before: raw, after, owner: false }],
    links: [[date]],
    sources: [],
    copies: [],
    moved: [...moving]
  }
}
