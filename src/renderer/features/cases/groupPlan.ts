/**
 * A group of sprawy put on the axis of a day from the window (D530): „Zaplanuj…” of the menu (a day and a start) and the drop of the
 * selected sprawy from the panel „Sprawy” (the first where it is dropped, with Ctrl – copies, D513). Like `planOnAxis` for one, for
 * several: the blocks are counted one after another to say what they push apart together (D367), `planCases` writes the day's file
 * and the records in one edit. No toast and no line of the bar – the line of the change is the window's (T1541). Without a DOM.
 */
import type { RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { dayPlan } from '@shared/engine/createDay'
import { caseBlock, estimateOf, type CaseItem } from '@shared/engine/cases'
import { groupBlockMinutes, planSkip } from '@shared/engine/casesGroup'
import { filePlanOf, runsOf, withoutAnchored } from '@shared/engine/anchorCascade'
import { computeDay, type DayContext, type DayState } from '@shared/engine/day'
import { computeEnergy, shownOf } from '@shared/engine/energy'
import { lowestEnergy } from '@shared/engine/energyOrder'
import { besideLength, besideOpen, besidePlace, besideSame, groupOf, type BesideSpec } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'
import { logicalDayOf } from '@shared/time/day'
import { planCases, type GroupPlanResult } from '../../store/casesGroup'
import type { CasePushed } from '../../store/cases'
import { useData } from '../../store/data'
import { countDay, type DayModel } from '../../store/day'
import { addChange, axisSpanOf, besideChange, changedPlan, moveOverlap, type DayChange } from '../today/dayPush'
import { tellTaken } from '../today/dayActions'
import { besideNowMin, besideSpecOf, type BesideAsk } from './besidePlan'
import type { StartWhere } from './casesUi'
import { caseFreeStart, ownBlocksOf } from './gapSlots'

/** The sprawy of `items` that „Zaplanuj” puts on the axis, in their order: the done ones are left out (a copy takes every one; one already planned is planned again). */
export const plannableOf = (items: readonly CaseItem[], copy = false): CaseItem[] => items.filter((x) => planSkip(x, copy) == null)

/**
 * What putting `rs` on the axis of `model`'s day one after another from `startMin` pushes apart (D367): each block is added to
 * the day the ones before it made (and pushed), the blocks of the sprawy's own before – not begun – are out of the day with what is
 * anchored to them (as for one, `planningOf`; `withoutAnchored`, T3070); a day gone is history, nothing is pushed there. The new blocks
 * before it hold their starts in each push (`placed`, as D528's – the write puts each sprawa at its own start one after another, T3071).
 * Returns the new blocks and the pushed ones with their last starts, and `after` – the day's plan as the write leaves it (every new
 * block at its start, the pushed ones at their last starts, without the old blocks, the buffers taken and what is anchored to them): the
 * axis of „Od której?” draws it (D658, T3060) – one count for the preview and the write (`planGroupOnAxis`). `fixedAt` – the earliest start of a
 * fixed block a new block lies on (D701: they stay beside it, said in the line; null – none, or a day gone by; a fixed block of its own group is no
 * overlap – `overlapAfter`).
 * `beside` (D694, „Równolegle z „…””, `startMin` not used): each beside that block by the rule of the write (`besidePlace`, as `casePlan` in
 * `planCases` – on the day's plan without the buffers of decompression, with the new blocks before it): into its group up to „Najwięcej
 * bloków naraz” together, the rest one after another right after the group; a sprawa whose own block taken out stands in the target's group
 * already stays there – with its estimate as that block's length as it is (`same` – the write leaves it out as „bez zmiany”), with another its
 * block gets it (`join`, the block of `blocks` is its own); no place beside it – nothing planned (`refused`, `after` – the day as it is). `spec` – the facts the write gets the same (`planCases` `beside`). Without `beside` – `beside` and `spec` null.
 */
export function planningOfGroup(
  model: DayModel,
  today: string,
  rs: readonly RequestRecord[],
  startMin: number,
  copy = false,
  beside?: BesideAsk
): {
  blocks: PlanBlock[]
  pushed: CasePushed[]
  taken: Array<{ id: string; caseId: string }>
  changes: Array<{ caseId: string; change: Pick<DayChange, 'block' | 'takes'> }>
  after: PlanBlock[]
  fixedAt: number | null
  beside: GroupBeside | null
  spec: BesideSpec | null
} {
  // D694: the sprawy beside the target already (their own block taken out stands in its group) stay there: with their estimate as their
  // block's length – left as they are, out of the count (`same`); with another – their block gets it (`besideLength`), in its turn.
  const beside0 = new Map<string, PlanBlock | null>()
  if (beside && !copy)
    for (const r of rs) {
      const own1 = ownBlocksOf(model, [r], today)
      const old = besideSame(filePlanOf(model.ctx), beside.target, own1) ? model.ctx.plan.find((b) => own1.has(b.id)) : undefined
      if (old) beside0.set(r.id, besideLength(old, estimateOf(r)))
    }
  const same = new Set([...beside0].filter(([, b]) => b == null).map(([id]) => id))
  const todo = same.size ? rs.filter((r) => !same.has(r.id)) : rs
  // The rule of the write (`ownBlocksOf`): a day gone by keeps the old blocks (T3079); a copy has none of before; one beside the target stays.
  const own = copy ? new Set<string>() : ownBlocksOf(model, todo.filter((r) => !beside0.has(r.id)), today)
  // T3140: a begun block anchored to an old one stays with its own start (the rule of the write, `casePlan`).
  const runs = runsOf(model.state, model.dayFile)
  const without = own.size ? { ...model.ctx, plan: withoutAnchored(model.ctx.plan, own, runs, filePlanOf(model.ctx)) } : null
  let day: { ctx: DayContext; state: DayState } = without ? { ctx: without, state: computeDay(without) } : model
  const pushes = model.date >= today
  const starts = new Map<string, number>()
  const blocks: PlanBlock[] = []
  // D582: the buffers of decompression the new blocks are laid on – out of the day the next ones are added to, taken in the same edit.
  // Each sprawa whose block lies on a taken buffer holds it too (T2489): one left out at the write hands the buffer on to the next one.
  const taken: Array<{ id: string; caseId: string }> = []
  const spans: Array<{ buffer: PlanBlock; span: { startMin: number; endMin: number } }> = []
  const changes: Array<{ caseId: string; change: Pick<DayChange, 'block' | 'takes'> }> = []
  // D694: the facts of the day for the rule (counted once, on the day without the old blocks – the write gets the same), the plan the write
  // counts on (`dayPlan` – no buffers of decompression; T3145) without the old blocks, and what came of each sprawa.
  const spec = beside ? besideSpecOf(model, day, today, beside) : null
  const base = own.size ? withoutAnchored(filePlanOf(model.ctx), own, runs, filePlanOf(model.ctx)) : filePlanOf(model.ctx)
  const nowMin = besideNowMin(model.date, model.ctx.now)
  // Nothing beside a target out of the plan the write counts on, a buffer of decompression or one past – not even for the sprawy beside it
  // already (`casePlan` – the same): the write refuses the whole change.
  if (spec && !besideOpen(filePlanOf(model.ctx), spec)) return { blocks: [], pushed: [], taken: [], changes: [], after: [...model.ctx.plan], fixedAt: null, beside: { refused: true, root: null, join: [], full: [], same: [] }, spec }
  const outcome: GroupBeside | null = beside ? { refused: false, root: null, join: [], full: [], same: rs.filter((r) => same.has(r.id)).map((r) => r.id) } : null
  let at = startMin
  let fixedAt: number | null = null
  for (const r of todo) {
    // D513: a copy is a new sprawa – it has no block of before.
    const made = caseBlock(copy ? { ...r, day: null, block: null } : r, at, model.state.settings.categories)
    let block = made
    let change: DayChange
    const longer = beside0.get(r.id)
    if (spec && outcome && longer) {
      // Beside the target already, another length: its own block stays in the group with it (`casePlan` – the same).
      block = longer
      outcome.root = groupOf(filePlanOf(model.ctx), spec.target)[0] ?? spec.target
      outcome.join.push(r.id)
      change = besideChange(day, block, pushes, new Set(blocks.map((b) => b.id)))
    } else if (spec && outcome) {
      // The plan of the write so far: the blocks this planning put (new, or its own given another length) over the day's.
      const put = new Map(blocks.map((b) => [b.id, b]))
      const plan = [...base.map((b) => put.get(b.id) ?? b), ...blocks.filter((b) => !base.some((x) => x.id === b.id))]
      const place = besidePlace(plan, spec, nowMin, blocks.map((b) => b.id))
      // No place beside it: nothing of the group is planned (the write refuses the whole change).
      if (!place) return { blocks: [], pushed: [], taken: [], changes: [], after: [...model.ctx.plan], fixedAt: null, beside: { refused: true, root: null, join: [], full: [], same: [] }, spec }
      block = { ...made, startMin: place.startMin, anchor: null, alongside: place.alongside }
      outcome.root = place.root
      outcome[place.kind].push(r.id)
      // As a block dropped onto another one (D492): no buffer taken.
      change = besideChange(day, block, pushes, new Set(blocks.map((b) => b.id)))
    } else change = addChange(day, block, pushes, new Set(blocks.map((b) => b.id)))
    // D701: a new block planned onto a fixed one stays beside it – said in the line.
    const onFixed = pushes ? moveOverlap(day, change, model.date === today ? 'forecast' : 'plan').fixedAt : null
    if (onFixed != null) fixedAt = fixedAt == null ? onFixed : Math.min(fixedAt, onFixed)
    for (const p of change.pushed) starts.set(p.id, p.startMin)
    if (change.takes) {
      const span = axisSpanOf(day, change.takes.id)
      if (span) spans.push({ buffer: change.takes, span })
      taken.push({ id: change.takes.id, caseId: r.id })
      changes.push({ caseId: r.id, change })
    }
    for (const t of spans) {
      if (t.buffer.id === change.takes?.id || block.startMin == null || block.startMin >= t.span.endMin || block.startMin + block.durationMin <= t.span.startMin) continue
      taken.push({ id: t.buffer.id, caseId: r.id })
      changes.push({ caseId: r.id, change: { block, takes: t.buffer } })
    }
    const gone = new Set(taken.map((t) => t.id))
    const plan = withoutAnchored(changedPlan(day.ctx.plan, change), gone, runs, filePlanOf(model.ctx)).map((b) => (starts.has(b.id) ? { ...b, startMin: starts.get(b.id)! } : b))
    const ctx = { ...day.ctx, plan }
    day = { ctx, state: computeDay(ctx) }
    blocks.push(block)
    at += block.durationMin
  }
  const pushed = [...starts].flatMap(([id, startMin]) => {
    const block = model.ctx.plan.find((b) => b.id === id)
    return block ? [{ block, startMin }] : []
  })
  return { blocks, pushed, taken, changes, after: [...day.ctx.plan], fixedAt, beside: outcome, spec }
}

/**
 * What a planning of a group beside a block comes to (D694, `planningOfGroup`): the sprawy (ids, in order) in the group of `root` (`join`),
 * right after it one after another (`full` – the note `parallelFullText`), and the ones beside it already (`same` – left as they are);
 * `refused` – no place beside it, nothing planned.
 */
export interface GroupBeside {
  refused: boolean
  root: string | null
  join: string[]
  full: string[]
  same: string[]
}

/** The lowest energy of the day before and after a change (D529), as shown – only for a day with a forecast of energy. */
export interface EnergyChange {
  from: number
  to: number
}

/**
 * The lowest energy of `model`'s day before and after its file became `after` (D529: „najniższa energia 52 → 44”): both counted now from the
 * same data (the plan's inputs of the window, the same instant); null – the day has no forecast of energy (not today, the module off, the day not
 * known) or the file did not change. `before` – the file the change was made on when it is not the one the window shows (D624: read in the turn
 * of the write); left out – `model`'s.
 */
export function lowestEnergyChange(model: DayModel, after: RawRecord | null | undefined, at = Date.now(), before?: RawRecord | null): EnergyChange | null {
  if (after === undefined) return null
  const { rd, templates, lectures, seriesPlans, routines, view } = useData.getState()
  const inputs = { changes: rd.settings, templates, lectures, series: seriesPlans, routines }
  // Today as the drawing counts it – the plan's blocks not begun before now assumed, the flexible ones planned in the background at their whole
  // cost – as the caption of energy live and the lanes count it (D645, D647, T2574).
  const assumePlan = model.date === logicalDayOf(at)
  const lowest = (file: RawRecord | null): number | null => {
    const m = countDay(model.date, { ...model.data, dayFile: file }, inputs, at, rd.general.modules.energy, view?.calibration === true)
    const units = lowestEnergy(assumePlan ? computeEnergy(m.ctx, m.state, { moduleOn: rd.general.modules.energy, calibration: view?.calibration === true, assumePlan }) : m.energy)
    return units == null ? null : shownOf(units)
  }
  const from = lowest(before === undefined ? model.data.dayFile : before)
  const to = lowest(after)
  return from != null && to != null ? { from, to } : null
}

/**
 * What putting a group on the axis did, with the lowest energy of the day before and after (null – no forecast, nothing changed) and the start of the
 * fixed block the new blocks lie on (D701; null – none).
 */
export interface GroupAxisResult extends GroupPlanResult {
  energy: EnergyChange | null
  fixedAt: number | null
}

/**
 * The sprawy `items` (in the order of the list) put on the axis of `model`'s day from `startMin`, one after another – a drop of the
 * group (`copy`: Ctrl) or „Zaplanuj…” (D530). The done ones are named in `skipped` by the write (a copy leaves nothing out); the pushed
 * blocks are counted without them and written while the day's plan after the change has them (`planCases`). `beside` (D694, „Równolegle z
 * „…””, `startMin` not used): beside that block – the window's count (`planningOfGroup`) gives the write its facts; `beside` of the result
 * says which sprawy joined the group and which stand after it (the ones beside it already – `skipped` „bez zmiany”).
 */
export async function planGroupOnAxis(model: DayModel, today: string, items: readonly CaseItem[], startMin: number, copy = false, beside?: BesideAsk): Promise<GroupAxisResult> {
  const { pushed, taken, changes, fixedAt, spec } = planningOfGroup(model, today, plannableOf(items, copy).map((x) => x.record), startMin, copy, beside)
  const r = await planCases(
    items.map((x) => x.record.id),
    model.date,
    startMin,
    {
      copy,
      push: { blocks: pushed, planOf: (file) => dayPlan(model.ctx.snapshot, file), taken },
      seen: (date) => (date === model.date ? model.data.dayFile : undefined),
      ...(spec ? { beside: spec } : {})
    }
  )
  // D582: the blocks of work of the sprawy written laid on buffers of decompression – told so (T2484).
  const written = new Set(r.saved ? r.blocks.map((b) => b.id) : [])
  // Once a buffer – by the first sprawa written that lies on it.
  const told = new Set<string>()
  for (const x of changes) {
    const id = x.change.takes?.id
    if (!id || !written.has(x.caseId) || told.has(id)) continue
    told.add(id)
    tellTaken(model, x.change)
  }
  return { ...r, energy: r.saved && r.changed > 0 ? lowestEnergyChange(model, r.undo.find((u) => u.rel === paths.day(model.date))?.after) : null, fixedAt: r.saved && r.changed > 0 ? fixedAt : null }
}

/**
 * The start „Zaplanuj…” proposes (D530): the beginning of the nearest free place of the day from now that takes the whole group –
 * today from the next quarter after now (not before the wake), another day an hour after the wake (`nextFreeStart`, as for one) – on the
 * day without the sprawy's own blocks of before (`ownlessDay`, T3077: the day of the gaps of the axis and of the places of D659).
 */
export function groupFreeStart(model: DayModel, today: string, where: StartWhere, items: readonly CaseItem[]): number | null {
  const records = plannableOf(items).map((x) => x.record)
  return caseFreeStart(model, today, records, where, groupBlockMinutes(records) || 60)
}
