/**
 * A sprawa put on the axis of a day from the window (D384): from the panel beside „Dziś” (a drop or „Zaplanuj”) and from
 * the page „Sprawy”. The block is counted once to say what it pushes apart (D367, as „Dodaj” in the panel of a block does),
 * `planCase` writes the day's file and the record in one edit with the pushed starts, and the answer is the toast „Cofnij”
 * (and the bar's „Przesunięto N bloków · Cofnij” when something was pushed). Without a DOM (tests in `tests/web`).
 */
import { paths } from '@shared/data/paths'
import { caseBlock, estimateOf } from '@shared/engine/cases'
import { dayPlan } from '@shared/engine/createDay'
import { filePlanOf, runsOf, withoutAnchored } from '@shared/engine/anchorCascade'
import { computeDay } from '@shared/engine/day'
import { besideLength, besideOpen, besidePlace, besideSame, groupOf, PARALLEL_SAME_TEXT, type BesideSpec } from '@shared/engine/parallel'
import { logicalClock } from '@shared/format'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'
import { planCase, undoCaseStep, type CaseBeside, type CasePushed, type CaseResult } from '../../store/cases'
import { editOf, useData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { fixedOverlapText } from '@shared/engine/rigid'
import { addChange, besideChange, moveOverlap, planAfter, pushedStarts, type DayChange } from '../today/dayPush'
import { tellTaken } from '../today/dayActions'
import { copiedText } from '../plan/blockCopy'
import { besideNowMin, besideSpecOf, type BesideAsk, type BesideOutcome } from './besidePlan'
import { besideSingleText, targetNameOf } from './besideText'
import { ownBlocksOf } from './gapSlots'

/**
 * What puts a sprawa on the axis: the block it would make (for the preview and the push) and the pushed blocks – counted
 * on the day without the sprawa's own block of before, which the drop takes out (T761): it is neither pushed nor pushes; the blocks
 * anchored to it leave with it, as the day's plan drops them once its file has it no more (`withoutAnchored`, T3070) – a begun one stays,
 * with its own start (T3140).
 * `after` – the day's plan as the write leaves it (the new block, the pushed ones at their new starts, without the old block, the
 * buffer it takes and what is anchored to them): the axis under the fields of „Zaplanuj…” draws it (D658, T3060) – one count for the
 * preview and the write. `fixedAt` – the start of a fixed block the new one lies on (D701: it stays beside it, said after the write; a day gone by,
 * a block beside nothing changed – null; a fixed block of its own group is no overlap – `overlapAfter`).
 * `beside` (D694, „Równolegle z „…””): the block stands beside that block, `startMin` not used – by the rule of the write (`besidePlace` on the
 * day's plan without the buffers of decompression, as `casePlan` counts it on `dayPlan`), with `spec` – the facts the write gets the same
 * (`planCase` `beside`); `beside` of the result – what it came to: `same` and `refused` change nothing (`after` – the day as it is, nothing
 * pushed, the block not planned); the sprawa's own block in the target's group already with another length than asked for (typed, else the
 * estimate) – `join`, `block` is that block with the new length (`besideLength`). Without `beside` – `beside` and `spec` null.
 */
export function planningOf(
  model: DayModel,
  today: string,
  r: RequestRecord,
  startMin: number,
  durationMin?: number,
  beside?: BesideAsk
): { block: PlanBlock; pushed: CasePushed[]; taken: Array<{ id: string; caseId: string }>; change: DayChange; fixedAt: number | null; after: PlanBlock[]; beside: BesideOutcome | null; spec: BesideSpec | null } {
  // The rule of the write (`casePlan`, `ownBlocksOf`): the window counts the push as the edit will leave the day (T764) – a day gone by
  // keeps the old block (T3079).
  const own = ownBlocksOf(model, [r], today)
  // T3140: a begun block anchored to the old one stays with its own start (the rule of the write, `casePlan`).
  const runs = runsOf(model.state, model.dayFile)
  const ctx = own.size ? { ...model.ctx, plan: withoutAnchored(model.ctx.plan, own, runs, filePlanOf(model.ctx)) } : model.ctx
  const day = own.size ? { ctx, state: computeDay(ctx) } : model
  const pushes = model.date >= today
  // D701: planned onto a fixed block it stays beside it – „nakłada się na stały (12:30)”, as „Dodaj” says it.
  const fixedOf = (on: Pick<DayModel, 'ctx' | 'state'>, change: DayChange) => (pushes ? moveOverlap(on, change, model.date === today ? 'forecast' : 'plan').fixedAt : null)
  if (beside) {
    const spec = besideSpecOf(model, day, today, beside)
    const unchanged = (outcome: BesideOutcome) => {
      const block = caseBlock(r, startMin, model.state.settings.categories, durationMin)
      return { block, pushed: [], taken: [], change: { was: null, block, patch: block, others: [], takes: null, pushed: [] }, fixedAt: null, after: [...model.ctx.plan], beside: outcome, spec }
    }
    // D694: nothing beside a target out of the plan the write counts on, a buffer of decompression or one past (`casePlan` – the same).
    if (!besideOpen(filePlanOf(model.ctx), spec)) return unchanged({ kind: 'refused' })
    // D694: the sprawa's own block the write takes out stands in the target's group already – it stays there with the length asked for (typed,
    // else the estimate); the same length – nothing changes (`casePlan` `same`).
    if (besideSame(filePlanOf(model.ctx), beside.target, own)) {
      const old = model.ctx.plan.find((b) => own.has(b.id))
      const block = old ? besideLength(old, durationMin ?? estimateOf(r)) : null
      if (!block) return unchanged({ kind: 'same' })
      // On the day as it is (the block stays): what its new length pushes apart.
      const change = besideChange(model, block, pushes)
      const root = groupOf(filePlanOf(model.ctx), beside.target)[0] ?? beside.target
      return { block, pushed: pushedStarts(model.ctx.plan, change), taken: [], change, fixedAt: fixedOf(model, change), after: planAfter(model.ctx.plan, change), beside: { kind: 'join', root }, spec }
    }
    // The day's plan the write counts on (`dayPlan` – no buffers of decompression; T3145), without the old block and what leaves with it.
    const base = own.size ? withoutAnchored(filePlanOf(model.ctx), own, runs, filePlanOf(model.ctx)) : filePlanOf(model.ctx)
    const place = besidePlace(base, spec, besideNowMin(model.date, model.ctx.now))
    if (!place) return unchanged({ kind: 'refused' })
    const block = { ...caseBlock(r, place.startMin, model.state.settings.categories, durationMin), startMin: place.startMin, anchor: null, alongside: place.alongside }
    // As a block dropped onto another one (D492): the blocks after it pushed apart on a day to come, no buffer taken.
    const change = besideChange(day, block, pushes)
    return { block, pushed: pushedStarts(day.ctx.plan, change), taken: [], change, fixedAt: fixedOf(day, change), after: planAfter(day.ctx.plan, change), beside: { kind: place.kind, root: place.root }, spec }
  }
  const block = caseBlock(r, startMin, model.state.settings.categories, durationMin)
  // D367: a day to come pushes the flexible blocks after the new one apart (a day gone is history).
  const change = addChange(day, block, pushes)
  // D582: the buffer of decompression it is laid on – taken in the same edit (`CasePush.taken`).
  const taken = change.takes ? [{ id: change.takes.id, caseId: r.id }] : []
  return { block, pushed: pushedStarts(day.ctx.plan, change), taken, change, fixedAt: fixedOf(day, change), after: withoutAnchored(planAfter(day.ctx.plan, change), new Set(taken.map((t) => t.id)), runs, filePlanOf(model.ctx)), beside: null, spec: null }
}

/** The names of the blocks as „Dziś” says them (the toast names the block a sprawa stands beside). */
const namesOf = (model: DayModel) => {
  const { rd, routines, requests } = useData.getState()
  return { rd, settings: model.state.settings, routines, requests }
}

/** What the toast says after the sprawa was put on the axis. */
export const plannedText = (title: string, block: Pick<PlanBlock, 'startMin'>): string => (block.startMin != null ? `Zaplanowano „${title}” na ${logicalClock(block.startMin)}` : `Zaplanowano „${title}”`)

/**
 * The sprawa `r` on the axis of `model`'s day at `startMin`: whether its old block began is the log's (`planCase`, T769);
 * the day's file as the window knows it is the fallback for one not readable now; the pushed blocks are written while the
 * day's plan after the change has them (its snapshot with the new file, T770); `durationMin` – the block's length when not the estimate
 * (D464); `copy` – a copy of the sprawa is planned, the original stays on its list as it is (D513); `beside` (D694, „Równolegle z „…””) –
 * beside that block, `startMin` not used: the window's count (`planningOf`) gives the write its facts (`spec`), `beside` of the result says
 * what it came to (`same` – nothing written). Returns whether it was saved.
 */
export async function planOnAxis(
  model: DayModel,
  today: string,
  r: RequestRecord,
  title: string,
  startMin: number,
  durationMin?: number,
  copy = false,
  beside?: BesideAsk
): Promise<CaseResult & { block: PlanBlock | null; moved: number; beside?: CaseBeside }> {
  // D513 (Ctrl held at the drop): a new sprawa of the same content – it has no block of before to take out of the day.
  const { pushed, taken, change, fixedAt, spec } = planningOf(model, today, copy ? { ...r, day: null, block: null } : r, startMin, durationMin, beside)
  const res = await planCase(r.id, model.date, startMin, {
    ...(durationMin != null ? { durationMin } : {}),
    ...(copy ? { copy } : {}),
    push: { blocks: pushed, planOf: (file) => dayPlan(model.ctx.snapshot, file), taken },
    seen: (date) => (date === model.date ? model.data.dayFile : undefined),
    ...(spec ? { beside: spec } : {})
  })
  // D694: beside it already – nothing written, said so.
  if (res.saved && res.beside?.kind === 'same') toast(PARALLEL_SAME_TEXT)
  if (!res.saved || !res.block) return res
  // D582: a block of work laid on a buffer of decompression – told so.
  tellTaken(model, change)
  if (res.moved > 0) {
    // The pushed blocks' bar line „Przesunięto N bloków · Cofnij” – N as written (T764) – takes the day's edit back (the
    // sprawa then reads as not „zaplanowane” by itself – its block is gone, T752).
    const u = res.undo.find((x) => x.rel === paths.day(model.date))
    const entry = u ? editOf(u.rel, u.before, u.after) : null
    // D513: a copy's one „Cofnij” is the toast's (it takes the new sprawa back with the day) – the bar hears of the pushing only.
    const made = entry?.create ? u!.after : null
    if (entry) await (copy ? window.rd.planPushed(model.date, res.moved, entry, made, false) : window.rd.planPushed(model.date, res.moved, entry, made)).catch(() => undefined)
  }
  // D698: planned beside a block – one toast: „Zaplanowano „X” równolegle z „Y”” (its group), „… po „Y” – Najwyżej 3 bloki naraz” (a full group).
  const where = res.beside && res.beside.kind !== 'same' ? res.beside : null
  const name = where && beside ? targetNameOf(model.ctx.plan, namesOf(model), beside.target) : null
  const text = where && beside && name ? besideSingleText(title, where.kind, name, beside.max) : plannedText(title, res.block)
  // D701: on a fixed block – said in the same toast (D698: one toast after the write), as „Dodaj” of „Dziś” says it.
  const onFixed = fixedAt != null ? ` · ${fixedOverlapText(fixedAt)}` : ''
  undoToast(`${copy ? copiedText(title, { pushed: res.moved }) : text}${onFixed}`, () => undoCaseStep(res.undo), { redo: true })
  return res
}
