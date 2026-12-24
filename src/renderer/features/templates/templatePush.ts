/**
 * Rozsuwanie on the axis of a template (D367, D372): a block of the version dragged by its body (D305) or an edge (D365),
 * or a new one from the grid (D366), on a taken place pushes the flexible blocks of the template after it apart – counted
 * on the day the version makes (the same `pushApart` and forecast as „Dziś”), once for the preview and for the save. The
 * axis keeps the day's wake of the weeks the sessions start earlier (D372): the morning before the first fixed block shows
 * `delta` minutes from its hours in the template (`wakeShiftedStart`). What it shows is written in the template's hours
 * (`unshiftedStart`); a place it cannot show a morning block at (the last `-delta` minutes before the first fixed block,
 * past the last start at the day's end) is the nearest one it can – for the block put there and for every pushed one
 * (`pushApart`'s `hold`), counted with the first fixed block of the changed plan – so what the preview shows is what the
 * day shows after the save, the blocks a moved fixed block shifts or unshifts included. Without a DOM.
 */
import { firstFixedStart, shiftedStart, unshiftedStart } from '@shared/engine/createDay'
import type { DayContext, DayState } from '@shared/engine/day'
import { idxOfLogical, logicalSpan } from '@shared/engine/grid'
import { copiedBlock } from '@shared/engine/planEdit'
import { groupPush, looseAlong, patchedPlan, pushedPlan, shiftPatches } from '@shared/engine/groupEdit'
import { besideCopy, groupRootOf, placePatch, plannedStart, type BlockPatch } from '@shared/engine/parallel'
import { anchorsToHours } from '@shared/engine/rigid'
import { copyHeads } from '@shared/engine/groupDrag'
import { axisMoves, pushApart, withBlock, type PushHold } from '@shared/engine/pushApart'
import { sameGroup, swapPatches, swapPlaces } from '@shared/engine/swap'
import type { DaySnapshot } from '@shared/model/events'
import { DRAG_STEP_MIN, MAX_BLOCK_MIN, MIN_BLOCK_MIN, patchedPlace, templateCostsOn, templateDurationOn, withOwnTemplateDuration, type PlanBlock, type TemplateVersion } from '@shared/model/plan'
import type { BlockSpan, DragEdge } from '../plan/Timeline'
import { addChange, dragChange, onUnsettled } from '../today/dayPush'

/** The day a version makes (its snapshot has the template's wake and the day's). */
export interface TemplateDay {
  ctx: DayContext
  state: DayState
  snapshot: DaySnapshot
}

/** A change of the version: its blocks' fields by their ids in the version (`put` – a new block), and where the blocks stand on the axis. */
export interface TemplateChange {
  put: PlanBlock | null
  patches: Array<{ id: string; patch: Partial<PlanBlock> }>
  /** The block changed: where the axis shows it after the change, and its length. */
  span: BlockSpan
  durationMin: number
  /** The blocks of the version whose place on the axis the change moves (by their ids – the changed one too), there: the preview. */
  preview: Map<string, BlockSpan>
  /** How many blocks the change pushed apart (the line „Przesunięto N bloków”). */
  pushed: number
}

/** The id in the version of each block the template put into the day. */
const sources = (day: TemplateDay): Map<string, string> => new Map(day.ctx.plan.filter((b) => b.origin === 'template' && b.sourceId).map((b) => [b.id, b.sourceId!]))

/**
 * T3461: a patch of the day's block as the version writes it – the block it stands beside (`alongside`, D492) by its id in the version (`src`); one the
 * version has not (a session of the layer) – the field left out (never an id of the day in the template's file).
 */
function inVersion(patch: Partial<PlanBlock>, src: ReadonlyMap<string, string>): Partial<PlanBlock> {
  if (patch.alongside == null) return patch
  const of = src.get(patch.alongside)
  // D963 (T5286): the pair of a start of its own names that block by its id in the version too.
  if (of) return { ...patch, alongside: of, ...(patch.besideOf === patch.alongside ? { besideOf: of } : {}) }
  const { alongside: _gone, besideOf: _of, besideMin: _min, ...rest } = patch
  return rest
}

/**
 * D721 (D708 p. 3 on the axis of „Szablony”): the blocks „po bloku” of the moved ones (`moving` – their ids in the day) that do not move themselves – where
 * the axis of the template shows them (its plan), with that hour instead of the anchor (in the day's hours).
 */
function heldAnchors(day: TemplateDay, moving: ReadonlySet<string>): BlockPatch[] {
  const map = new Map(day.ctx.plan.map((b) => [b.id, b]))
  return anchorsToHours(day.ctx.plan, moving, (id) => {
    const b = map.get(id)
    return b ? plannedStart(b, map) : null
  })
}

type Placeable = Pick<PlanBlock, 'fixed' | 'anchor' | 'durationMin'>

/**
 * The template's hours and the day's for a plan after a change (D372): the first fixed block of `plan` bounds the morning the day's wake
 * moves by `delta`; `reach` – where the day shows a block put at a start (the nearest place it can).
 */
function frameOf(day: TemplateDay, plan: readonly PlanBlock[]) {
  const delta = day.snapshot.wakeMin - day.snapshot.templateWakeMin
  const firstFixed = firstFixedStart(plan)
  const toTemplate = (b: Placeable, startMin: number) => unshiftedStart(b, startMin, delta, firstFixed)
  const onDay = (b: Placeable, startMin: number) => shiftedStart(b, startMin, delta, firstFixed)
  const reach = (b: Placeable, startMin: number) => onDay(b, toTemplate(b, startMin))
  return { toTemplate, onDay, reach }
}

/**
 * The start in the template's hours that makes the day show the block `b` at `dayMin` – for a block that follows another („po bloku”)
 * set to „o godzinie” at the place the axis shows it (UX1, T1979): the same conversion as a drag (`unshiftedStart`, the block
 * unanchored), not the axis minute as it is – in a week the sessions start earlier the axis is the day's, not the template's.
 */
export function templateStartAt(day: TemplateDay, b: Pick<PlanBlock, 'fixed' | 'durationMin'>, dayMin: number): number {
  return frameOf(day, day.ctx.plan).toTemplate({ ...b, anchor: null }, dayMin)
}

/** The day's plan with every block of the template where the day's wake shows it by `onDay` (the changed plan's first fixed block). */
function reshown(day: TemplateDay, onDay: (b: Placeable, startMin: number) => number): PlanBlock[] {
  const ofSnapshot = new Map(day.snapshot.blocks.map((x) => [x.id, x]))
  return day.ctx.plan.map((b) => {
    const s = ofSnapshot.get(b.id)
    return b.origin === 'template' && s?.startMin != null && !b.anchor ? { ...b, startMin: onDay(s, s.startMin) } : b
  })
}

/**
 * The block `block` (in the day's hours, as the day shows it) put into the day by `how` – its start where the day can show
 * it with its length after the change: moved by its body or new – the first place at or after the one asked for; by its
 * top edge – the latest at or before it, the end (`endMin`) staying and the block at least 5 min long; by its bottom edge –
 * its own start, unless the day's end holds it earlier – the blocks it pushes apart, each in the template's hours (`id` –
 * its id in the version; null: a new block), and every block whose place on the axis the change moves (the preview).
 */
function inTemplate(day: TemplateDay, block: PlanBlock, patch: Partial<PlanBlock>, id: string | null, how: DragEdge | 'move' | 'new', atMin?: number, endMin?: number, stay: string | null = null, held: readonly BlockPatch[] = []): TemplateChange {
  // Where the day shows a block put at a start (the nearest place it can – see above), by the changed plan's first fixed block.
  const { toTemplate, onDay, reach } = frameOf(day, withBlock(day.ctx.plan, block))
  const hold: PushHold = reach
  const length = (startMin: number) => Math.min(Math.max(endMin! - startMin, MIN_BLOCK_MIN), MAX_BLOCK_MIN)
  let put = block
  if (block.startMin != null && how === 'top' && endMin != null) {
    // The latest start at or before the one asked for (on the grid of 5 min) the day shows with the end kept, 5 min at least.
    let k = Math.min(block.startMin, endMin - MIN_BLOCK_MIN)
    for (let n = 0; n < (24 * 60) / DRAG_STEP_MIN && reach({ ...block, durationMin: length(k) }, k) !== k; n++) k -= DRAG_STEP_MIN
    put = { ...block, startMin: k, durationMin: length(k) }
  } else if (block.startMin != null) put = { ...block, startMin: reach(block, block.startMin) }
  // D721, T3468: the other blocks the change writes (`held` – those „po bloku” of the moved one at their hours, the rest of a group it left) each where
  // the day can show it (T3466 – as `templateShift`, D372).
  const kept = held.map((o) => {
    const b = { ...day.ctx.plan.find((x) => x.id === o.id)!, ...o.patch }
    return o.patch.startMin != null && b.startMin != null ? { id: o.id, patch: { ...o.patch, startMin: reach(b, b.startMin) } } : o
  })
  // The day after the change: every block of the template where the day's wake shows it with the changed plan's first fixed block.
  const after = patchedPlan(withBlock(reshown(day, onDay), put), kept)
  // D513: the block a copy was made of (`stay`, its id in the day) stands as a fixed one – a copy never changes it.
  const pushPlan = stay ? after.map((b) => (b.id === stay ? { ...b, fixed: true } : b)) : after
  const pushed = pushApart(day.ctx, day.state, pushPlan, put.id, { atMin, hold, onUnsettled }).filter((p) => p.id !== stay)
  const src = sources(day)
  const own: Partial<PlanBlock> = { ...patch, ...(patch.startMin != null || put.startMin !== block.startMin ? { startMin: toTemplate(put, put.startMin!) } : {}), ...(patch.durationMin != null ? { durationMin: put.durationMin } : {}) }
  const patches: TemplateChange['patches'] = id != null ? [{ id, patch: own }] : []
  for (const o of kept) {
    const of = src.get(o.id)
    const b = after.find((x) => x.id === o.id)
    if (of && b) patches.push({ id: of, patch: inVersion({ ...o.patch, ...(o.patch.startMin != null ? { startMin: toTemplate(b, o.patch.startMin) } : {}) }, src) })
  }
  // T3465: each pushed block as the push saw it (`after` – one kept at its hour has no anchor now: its minute of the day is unshifted by the wake).
  for (const p of pushed) {
    const of = src.get(p.id)
    const b = after.find((x) => x.id === p.id)
    if (of && b) patches.push({ id: of, patch: { startMin: toTemplate(b, p.startMin) } })
  }
  // Every block whose place on the axis (its plan) moves – the block put, the pushed, those anchored to them, those the
  // changed first fixed block shifts or unshifts – by its id in the version.
  const final = after.map((b) => {
    const p = pushed.find((x) => x.id === b.id)
    return p ? { ...b, startMin: p.startMin } : b
  })
  const preview = new Map<string, BlockSpan>()
  for (const [dayId, s] of axisMoves(day.ctx, day.state, final, 'plan')) {
    const of = dayId === put.id ? (id ?? put.id) : src.get(dayId)
    if (of) preview.set(of, s)
  }
  const span = preview.get(id ?? put.id) ?? planSpan(day, put)
  preview.set(id ?? put.id, span)
  return { put: id == null ? ({ ...put, ...own } as PlanBlock) : null, patches, span, durationMin: put.durationMin, preview, pushed: pushed.filter((p) => src.has(p.id)).length }
}

/** Where the axis shows a block of the day at its plan (its start, its length). */
function planSpan(day: TemplateDay, b: PlanBlock): BlockSpan {
  const g = day.state.grid
  const k = idxOfLogical(g, b.startMin!)
  return logicalSpan(g, k, k + b.durationMin)
}

/**
 * The block `id` of the version (on the axis by that id) dragged to `span` – by its body (`edge` null) or an edge, grabbed
 * at `shown` – with the blocks it pushes apart. Null: not a block of the version on this day.
 */
export function templateDrag(day: TemplateDay, id: string, span: BlockSpan, edge: DragEdge | null, shown: BlockSpan): TemplateChange | null {
  const dayId = [...sources(day)].find(([, of]) => of === id)?.[0]
  const c = dayId ? dragChange(day, dayId, span, edge, shown, false) : null
  if (!c || !dayId) return null
  // D721: a new start or length – the blocks „po bloku” after it stay where they stand, with their hours (as in „Dziś”, D708 p. 3). T3468: a new start of
  // a block of a parallel group – it leaves it, the rest stays a group where it stands (D492, T1166 – `placePatch`, as `dragChange` counts it).
  const held = 'startMin' in c.patch || 'durationMin' in c.patch ? heldAnchors(day, new Set([dayId])) : []
  const left = placePatch(day.ctx.plan, dayId, c.patch).others
  return inTemplate(day, c.block, c.patch, id, edge ?? 'move', edge === 'end' ? shown.startMin : undefined, edge === 'top' ? span.endMin : undefined, null, [...left, ...held])
}

/** A new block of the version from the grid (D366) at the hour clicked, with the blocks it pushes apart. */
export function templateAdd(day: TemplateDay, block: PlanBlock): TemplateChange {
  const c = addChange(day, { ...block, origin: 'template', sourceId: block.id }, false)
  return inTemplate(day, c.block, c.patch, null, 'new')
}

/**
 * A block of the version copied by Ctrl + drag (D513) to the hour of the drop (as the axis shows it): a new block of the template
 * (`copiedBlock` – its own id `id`, none of the original's history), with the blocks it pushes apart, as a new one from the grid –
 * the original held where it is (as a fixed block: a copy never changes it).
 */
export function templateCopy(day: TemplateDay, block: PlanBlock, startMin: number, id: string): TemplateChange {
  // D640, D649: the cost and the length the tile shows – the sample day's (as a copy of a group takes them from the day); a copy has no steps from dates.
  const copy = copiedBlock({ ...block, costs: templateCostsOn(block, day.ctx.date), durationMin: templateDurationOn(block, day.ctx.date) }, startMin, { id, origin: 'template' })
  const c = addChange(day, { ...copy, origin: 'template', sourceId: copy.id }, false)
  const stay = [...sources(day)].find(([, of]) => of === block.id)?.[0] ?? null
  return inTemplate(day, c.block, c.patch, null, 'new', undefined, undefined, stay)
}

/**
 * A change of the version's blocks by their ids in it (a group's shift): the fields of each, and how many blocks it pushed apart; `preview` –
 * asked for (D531: the drag of a group shows it while it is held) – every block whose place on the axis it moves, by its id in the version, there.
 */
export interface TemplatePatches {
  patches: Array<{ id: string; patch: Partial<PlanBlock> }>
  pushed: number
  preview?: Map<string, BlockSpan>
}

/**
 * „Przesuń o” ±N min of blocks of the version (D528) – `ids` the blocks of the day it makes (`judgeGroup` took them): each at its start
 * plus `minutes` on that day, at the nearest place the day can show it (as its drag, D372), with the blocks they push apart (D367 – the
 * others held where the change put them), all in the template's hours by their ids in the version. `preview` – also where the axis shows them.
 * D721: a block „po bloku” of a moved one not among them nor `along` (the selected ones that go with their anchor) stays where it stands, with its hour.
 */
export function templateShift(day: TemplateDay, ids: readonly string[], minutes: number, o: { preview?: boolean; along?: readonly string[] } = {}): TemplatePatches {
  // T3467: a selected block whose anchor stays (one „po bloku” not selected in the chain, kept at its hour) moves by the minutes too, with an hour.
  const along = o.along ?? []
  const map = new Map(day.ctx.plan.map((b) => [b.id, b]))
  const loose = looseAlong(day.ctx.plan, ids, along, minutes, (id) => {
    const b = map.get(id)
    return b ? plannedStart(b, map) : null
  })
  const taken = [...ids, ...loose.map((p) => p.id)]
  const shifted = [...shiftPatches(day.ctx.plan, ids, minutes), ...loose, ...heldAnchors(day, new Set([...ids, ...along]))]
  const { toTemplate, onDay, reach } = frameOf(day, patchedPlan(day.ctx.plan, shifted))
  // Each block put where the day can show it; every other block of the template where the day's wake shows it then.
  const put = shifted.map((p) => {
    const b = { ...day.ctx.plan.find((x) => x.id === p.id)!, ...p.patch }
    return p.patch.startMin != null && b.startMin != null ? { id: p.id, patch: { ...p.patch, startMin: reach(b, b.startMin) } } : p
  })
  const after = patchedPlan(reshown(day, onDay), put)
  const pushed = groupPush(day, after, new Set(taken), { hold: reach, onUnsettled })
  // A session of the version never moves by a shift (`judgeGroup`: „sesja”): the template's blocks only.
  const src = sources(day)
  const patches: TemplatePatches['patches'] = []
  for (const p of put) {
    const of = src.get(p.id)
    const b = after.find((x) => x.id === p.id)
    if (of && b) patches.push({ id: of, patch: inVersion({ ...p.patch, ...(p.patch.startMin != null ? { startMin: toTemplate(b, p.patch.startMin) } : {}) }, src) })
  }
  // T3465: each pushed block as the push saw it (`after`: one kept at its hour by D721 has no anchor any more).
  for (const p of pushed) {
    const of = src.get(p.id)
    const b = after.find((x) => x.id === p.id)
    if (of && b) patches.push({ id: of, patch: { startMin: toTemplate(b, p.startMin) } })
  }
  const out: TemplatePatches = { patches, pushed: pushed.filter((p) => src.has(p.id)).length }
  if (o.preview) {
    out.preview = new Map()
    for (const [dayId, span] of axisMoves(day.ctx, day.state, pushedPlan(after, pushed), 'plan')) {
      const of = src.get(dayId)
      if (of) out.preview.set(of, span)
    }
  }
  return out
}

/**
 * D720: blocks `a` and `b` of the version (their ids in it, each with the place its tile takes on the axis) swap places on the day it makes – the rule of
 * the places (`swapPlaces`, each with its own length), each at the nearest place the day can show it (D372, as its drag) – in the template's hours, by
 * their ids in the version. Only the two move: nothing pushed apart (D708); each leaves its group of parallel blocks (`swapPatches`, as a shift of the
 * group – `templateShift`); a block „po bloku” of either not moved stays at its hour (D721, as in „Dziś”). Null – either is not a block of the version on
 * this day, or the two are of one group (T3452).
 */
export function templateSwap(day: TemplateDay, a: { id: string; startMin: number; endMin: number }, b: { id: string; startMin: number; endMin: number }): TemplateChange | null {
  const src = sources(day)
  const dayIdOf = (of: string) => [...src].find(([, v]) => v === of)?.[0]
  const da = dayIdOf(a.id)
  const db = dayIdOf(b.id)
  const plan = day.ctx.plan
  const ba = plan.find((x) => x.id === da)
  const bb = plan.find((x) => x.id === db)
  if (!da || !db || !ba || !bb || da === db || sameGroup(plan, da, db)) return null
  const date = day.ctx.date
  const places = swapPlaces({ date, ...a, durationMin: ba.durationMin }, { date, ...b, durationMin: bb.durationMin })
  // D721: the blocks „po bloku” of either that do not move stay where the axis shows them, with their hours (as in „Dziś”).
  const map = new Map(plan.map((x) => [x.id, x]))
  const shifted = swapPatches(plan, [{ id: da, startMin: places.a.startMin }, { id: db, startMin: places.b.startMin }], (id) => {
    const x = map.get(id)
    return x ? plannedStart(x, map) : null
  })
  const { toTemplate, onDay, reach } = frameOf(day, patchedPlan(plan, shifted))
  // Each where the day can show it; every other block of the template where the day's wake shows it then.
  const put = shifted.map((p) => {
    const x = { ...plan.find((y) => y.id === p.id)!, ...p.patch }
    return p.patch.startMin != null && x.startMin != null ? { id: p.id, patch: { ...p.patch, startMin: reach(x, x.startMin) } } : p
  })
  const after = patchedPlan(reshown(day, onDay), put)
  const patches: TemplateChange['patches'] = []
  for (const p of put) {
    const of = src.get(p.id)
    const x = after.find((y) => y.id === p.id)
    if (of && x) patches.push({ id: of, patch: inVersion({ ...p.patch, ...(p.patch.startMin != null ? { startMin: toTemplate(x, p.patch.startMin) } : {}) }, src) })
  }
  const preview = new Map<string, BlockSpan>()
  for (const [dayId, s] of axisMoves(day.ctx, day.state, after, 'plan')) {
    const of = src.get(dayId)
    if (of) preview.set(of, s)
  }
  const span = preview.get(a.id) ?? planSpan(day, after.find((x) => x.id === da)!)
  return { put: null, patches, span, durationMin: ba.durationMin, preview, pushed: 0 }
}

/** The copies of a group of the version (D531 with Ctrl – D513 for each): the new blocks of the version, the others' fields, the pushed and the preview. */
export interface TemplateGroupCopy {
  /** The new blocks of the version (the template's hours), each with the id in the version of the block it copies. */
  puts: Array<{ block: PlanBlock; of: string }>
  patches: Array<{ id: string; patch: Partial<PlanBlock> }>
  pushed: number
  /** The blocks the copies push apart (by their ids in the version) and the copies (by the id in the version of the block each copies). */
  preview: Map<string, BlockSpan>
  copies: Map<string, BlockSpan>
}

/**
 * Blocks of the version copied by Ctrl + drag of a group (D531, D513): `ids` – the blocks of the day the version makes the copy takes, each copied
 * `minutes` later (earlier) than its plan, at the nearest place the day can show it (D372, as a copy of one – `templateCopy`); copies of a group of
 * parallel blocks stay a group (D492: beside the copy that starts first – `copyHeads`; D963: each with its offset after it); the originals held
 * where they are (fixed blocks of the count – a copy never changes them), the blocks after the copies pushed apart (D367, the copies holding their
 * starts – `groupPush`), all in the template's hours. `idOf` – the id of the copy of the block of the version `of` (a new one; in a preview
 * `copyKeyOf`).
 */
export function templateGroupCopy(day: TemplateDay, ids: readonly string[], minutes: number, idOf: (of: string) => string): TemplateGroupCopy {
  const src = sources(day)
  const originals = new Set(ids)
  const plan = new Map(day.ctx.plan.map((x) => [x.id, x]))
  const made = ids.flatMap((id) => {
    const b = plan.get(id)
    const start = b ? plannedStart(b, plan) : null
    if (!b || start == null) return []
    const of = src.get(id) ?? id
    const copy = copiedBlock(b, start + minutes, { id: idOf(of), origin: 'template' })
    return [{ dayId: id, copy: { ...copy, sourceId: copy.id }, of }]
  })
  // D492 (T1770), D963 (T5286): the copies of one group stay a group – beside the copy that starts first (its first block's at a tie; that one not
  // copied – the earliest of the part), each keeping its own start after it (`besideCopy`).
  const heads = copyHeads(made.map((m) => ({ key: groupRootOf(plan, m.dayId) ?? m.dayId, of: m.dayId, copy: m.copy.id, start: m.copy.startMin })))
  const byCopy = new Map(made.map((m) => [m.copy.id, m.copy]))
  const grouped = made.map((m) => (heads.has(m.copy.id) ? { ...m, copy: besideCopy(m.copy, byCopy.get(heads.get(m.copy.id)!) ?? { id: heads.get(m.copy.id)!, startMin: null }) } : m))
  const { toTemplate, onDay, reach } = frameOf(day, grouped.reduce((p, m) => withBlock(p, m.copy), [...day.ctx.plan]))
  const put = grouped.map((m) => ({ ...m, copy: { ...m.copy, startMin: reach(m.copy, m.copy.startMin!) } }))
  const after = put.reduce((p, m) => withBlock(p, m.copy), reshown(day, onDay))
  const held = after.map((b) => (originals.has(b.id) ? { ...b, fixed: true } : b))
  const pushed = groupPush(day, held, new Set(put.map((m) => m.copy.id)), { hold: reach, onUnsettled }).filter((p) => !originals.has(p.id))
  const patches: TemplateGroupCopy['patches'] = []
  for (const p of pushed) {
    const of = src.get(p.id)
    const b = plan.get(p.id)
    if (of && b) patches.push({ id: of, patch: { startMin: toTemplate(b, p.startMin) } })
  }
  // Where the axis shows them: the copies by the blocks they copy (their ids – an explicit list), the pushed by their ids in the version.
  const copyOf = new Map(put.map((m) => [m.copy.id, m.of]))
  const preview = new Map<string, BlockSpan>()
  const copies = new Map<string, BlockSpan>()
  for (const [dayId, span] of axisMoves(day.ctx, day.state, pushedPlan(after, pushed), 'plan')) {
    if (copyOf.has(dayId)) copies.set(copyOf.get(dayId)!, span)
    else if (!originals.has(dayId) && src.has(dayId)) preview.set(src.get(dayId)!, span)
  }
  return {
    puts: put.map((m) => ({ block: { ...m.copy, startMin: toTemplate(m.copy, m.copy.startMin!), origin: 'template', sourceId: null }, of: m.of })),
    patches,
    pushed: pushed.filter((p) => src.has(p.id)).length,
    preview,
    copies
  }
}

/**
 * The version's blocks with the change laid on (each patch over the block as the version holds it then); `on` – the day the change was counted on (the
 * sample day of the axis: D1119, `patchedPlace`; left out – the version's first).
 */
export function withTemplateChange(v: TemplateVersion, c: TemplateChange, on: string = v.from): PlanBlock[] {
  // Two patches of one block (D721: one „po bloku” kept at its hour, then pushed apart) – both, the later over the earlier.
  const patches = new Map<string, Partial<PlanBlock>>()
  for (const p of c.patches) patches.set(p.id, { ...patches.get(p.id), ...p.patch })
  // D649: a length the axis gives (an edge, a drag of a group's member) is the block's on every day of the version – its steps of length go.
  const patched = (b: PlanBlock, p: Partial<PlanBlock>): PlanBlock => (p.durationMin != null ? withOwnTemplateDuration(patchedPlace(b, p, on), p.durationMin) : patchedPlace(b, p, on))
  const blocks = v.blocks.map((b) => (patches.has(b.id) ? patched(b, patches.get(b.id)!) : b))
  return c.put ? [...blocks.filter((b) => b.id !== c.put!.id), { ...c.put, origin: 'template', sourceId: null }] : blocks
}
