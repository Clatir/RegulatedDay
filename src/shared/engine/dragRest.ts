/**
 * D1117: the rest of the day dragged by hand – a block held with Shift (the axis of „Dziś”, the columns of „Tydzień” and „3 dni”) takes the blocks after it
 * by the same minutes, and „Resztę też o ±N min” does it after a plain drag. Which blocks go and where – `shiftedRestDay` of „Przesuń resztę dnia o…”
 * (D672, D677, D736–D739, D1082), from the earliest of the blocks dragged; nothing here lays a block by a rule of its own. Pure: whether a drag may take
 * the rest (`restGrabs`), where the day would stand while it is held (`restDragPreview`), how far the button would move the blocks beside (`restBeside`), and the
 * day as the plain drag left it with the rest moved after it (`restAfterDrag`) – the same file the drag with Shift would write.
 */
import type { Raw } from '../data/dayEdits'
import { blockNow } from '../data/dayEdits'
import { plural } from '../format'
import type { AnyEvent } from '../model/events'
import type { SettingsChange } from '../model/settings'
import { assumedDrawn } from './energy'
import { followsMoving, fieldsUndoOf, judgeGroup, patchedDay, patchedPlan, restDayOf, restOf, type GroupDay } from './groupEdit'
import type { DragPreview } from './groupDrag'
import { drawnMoves } from './pushApart'
import { backDrafts } from './restStarts'
import { shiftedRestDay, type RestShifted } from './shiftRest'
import { simEvents } from './sim'

/**
 * How far the blocks go, as the button and the hint say it: „+30 min”, „−15 min” – the minutes they really go (`RestShifted.by`), never the pointer's: the rest
 * stops at now, at 04:00 and at 03:59. Blocks going different ways far (the first ones stopped, the next ones not) – „−115 do −145 min”.
 */
export function restByText(by: readonly number[]): string {
  const going = by.filter((m) => m !== 0)
  const far = [...new Set(going.length ? going : [0])].sort((a, b) => Math.abs(a) - Math.abs(b))
  const of = (m: number): string => `${m < 0 ? '−' : '+'}${Math.abs(m)}`
  return `${far.length > 1 ? `${of(far[0]!)} do ` : ''}${of(far.at(-1)!)} min`
}

/** The button beside „Cofnij” after a plain drag (D1117): `by` – the minutes of the blocks it would move. */
export const restAlsoLabel = (by: readonly number[]): string => `Resztę też o ${restByText(by)}`

/** What stands over the block held with Shift: how far the blocks go (`by`) and how many go (the block held is one of them). */
export const restHintText = (by: readonly number[], blocks: number): string => `Z resztą dnia ${restByText(by)} · ${blocks} ${plural(blocks, 'blok', 'bloki', 'bloków')}`

/**
 * Whether a drag of `ids` may take the rest of its day: a day not gone by, at least one of them goes itself – with the rest (not begun, D736) or by the
 * rule of its own drag (a commute, a class). A block begun or over (D706 – its drag takes its run off the day) goes alone, as before.
 */
export function restGrabs(day: GroupDay, ids: readonly string[], today: string): boolean {
  if (day.ctx.date < today) return false
  if (judgeGroup(day, ids, { k: 'shift', minutes: 0 }, today).take.length) return true
  const take = new Set(restOf(restDayOf(day, ids, today).day, ids, today).take)
  return ids.some((id) => take.has(id))
}

/** Where the day would stand with the rest `minutes` away, as `dragPreview` of a group has it, and what goes with it into the energy on trial. */
export interface RestDragPreview extends DragPreview {
  /** How many blocks the rest writes (the dragged ones too) – the count of the line after the drop. */
  count: number
  /** The minutes they really go (`restByText`). */
  by: number[]
  /** The starts of the blocks that began by themselves taken back (D1082). */
  events: AnyEvent[]
}

/** The rest of the day from the earliest of `ids`, held `minutes` from where it stands; null – nothing moves. `axis` – as `dragPreview`. */
export function restDragPreview(day: GroupDay, ids: readonly string[], minutes: number, today: string, axis: 'forecast' | 'plan'): RestDragPreview | null {
  if (minutes === 0) return null
  const r = shiftedRestDay(day, null, ids, minutes, today, undefined, undefined, [], false, ids)
  if (!r.moved.length) return null
  // Later: the day with the starts that go back already gone (D1082) – those blocks are drawn where the plan puts them.
  const from = r.back.length ? restDayOf(day, ids, today).day : day
  const shown = drawnMoves(from.ctx, from.state, r.plan, axis, assumedDrawn(day, today))
  const moving = new Set(r.moved)
  const map = new Map(r.plan.map((b) => [b.id, b]))
  const out: RestDragPreview = { moved: new Map(), pushed: new Map(), copies: new Map(), plan: r.plan, count: moving.size, by: [...r.by.values()], events: r.back.length ? simEvents(day.ctx, backDrafts(r.back), day.ctx.now) : [] }
  for (const [id, span] of shown) (moving.has(id) || followsMoving(map, id, moving) ? out.moved : out.pushed).set(id, span)
  return out
}

/**
 * The minutes each block beside the dragged ones would go by „Resztę też o ±N min” on the day before the drag (`raw` – its file); none – no button (nothing
 * beside them, or all of it stays at its hour).
 */
export function restBeside(day: GroupDay, raw: Raw | null, ids: readonly string[], minutes: number, today: string): number[] {
  if (minutes === 0 || !restGrabs(day, ids, today)) return []
  const own = new Set(ids)
  const by = [...shiftedRestDay(day, raw, ids, minutes, today, undefined, undefined, [], false, ids).by].flatMap(([id, m]) => (own.has(id) ? [] : [m]))
  return by.some((m) => m !== 0) ? by : []
}

/**
 * „Resztę też o ±N min” (D1117): the rest of the day moved after a plain drag of `ids` by `minutes`. `day` and `before` – the day counted and its file as they
 * would be without that drag, `now` – the file with it. The rest is the one the drag with Shift moves; a dragged block it does not put where the drag left it
 * (it began meanwhile, the hour went on) stays as dropped. The starts of the dragged blocks are never taken back (they run where they were dropped).
 */
export function restAfterDrag(
  day: GroupDay,
  before: Raw | null,
  now: Raw,
  ids: readonly string[],
  minutes: number,
  today: string,
  o: { onUnsettled?: () => void; changes?: readonly SettingsChange[]; keep?: readonly string[] } = {}
): RestShifted {
  const { date, plan } = day.ctx
  const r = shiftedRestDay(day, before, ids, minutes, today, o.onUnsettled, o.changes, [...(o.keep ?? []), ...ids], false, ids)
  const own = new Set(ids)
  // Nothing but the blocks dragged: the file stays as the drag left it.
  if (!r.moved.some((id) => !own.has(id))) return { ...r, raw: now, moved: [] }
  const byId = new Map(plan.map((b) => [b.id, b]))
  const stays = fieldsUndoOf(before, now, date, plan).flatMap((u) => {
    const b = byId.get(u.id)
    return own.has(u.id) && b && 'startMin' in u.after && blockNow(r.raw, date, b).startMin !== u.after.startMin ? [{ id: u.id, patch: u.after }] : []
  })
  if (!stays.length) return r
  return { ...r, raw: patchedDay(r.raw, date, r.plan, stays), plan: patchedPlan(r.plan, stays), moved: [...r.moved, ...stays.map((s) => s.id).filter((id) => !r.moved.includes(id))] }
}
