/**
 * A sprawa put on the axis of a day from the window (D384): from the panel beside „Dziś” (a drop or „Zaplanuj”) and from
 * the page „Sprawy”. The block is counted once to say what it pushes apart (D367, as „Dodaj” in the panel of a block does),
 * `planCase` writes the day's file and the record in one edit with the pushed starts, and the answer is the toast „Cofnij”
 * (and the bar's „Przesunięto N bloków · Cofnij” when something was pushed). Without a DOM (tests in `tests/web`).
 */
import { paths } from '@shared/data/paths'
import { caseBlock } from '@shared/engine/cases'
import { dayPlan } from '@shared/engine/createDay'
import { filePlanOf, runsOf, withoutAnchored } from '@shared/engine/anchorCascade'
import { computeDay } from '@shared/engine/day'
import { logicalClock } from '@shared/format'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'
import { planCase, undoCaseStep, type CaseResult } from '../../store/cases'
import { editOf } from '../../store/data'
import type { DayModel } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { fixedOverlapText } from '@shared/engine/rigid'
import { addChange, moveOverlap, planAfter, pushedStarts } from '../today/dayPush'
import { tellTaken } from '../today/dayActions'
import { copiedText } from '../plan/blockCopy'
import { ownBlocksOf } from './gapSlots'

/**
 * What puts a sprawa on the axis: the block it would make (for the preview and the push) and the pushed blocks – counted
 * on the day without the sprawa's own block of before, which the drop takes out (T761): it is neither pushed nor pushes; the blocks
 * anchored to it leave with it, as the day's plan drops them once its file has it no more (`withoutAnchored`, T3070) – a begun one stays,
 * with its own start (T3140).
 * `after` – the day's plan as the write leaves it (the new block, the pushed ones at their new starts, without the old block, the
 * buffer it takes and what is anchored to them): the axis under the fields of „Zaplanuj…” draws it (D658, T3060) – one count for the
 * preview and the write. `fixedAt` – the start of a fixed block the new one lies on (D701: it stays beside it, said after the write; a day gone by
 * – null).
 */
export function planningOf(model: DayModel, today: string, r: RequestRecord, startMin: number, durationMin?: number) {
  const block = caseBlock(r, startMin, model.state.settings.categories, durationMin)
  // The rule of the write (`casePlan`, `ownBlocksOf`): the window counts the push as the edit will leave the day (T764) – a day gone by
  // keeps the old block (T3079).
  const own = ownBlocksOf(model, [r], today)
  // T3140: a begun block anchored to the old one stays with its own start (the rule of the write, `casePlan`).
  const runs = runsOf(model.state, model.dayFile)
  const ctx = own.size ? { ...model.ctx, plan: withoutAnchored(model.ctx.plan, own, runs, filePlanOf(model.ctx)) } : model.ctx
  const day = own.size ? { ctx, state: computeDay(ctx) } : model
  // D367: a day to come pushes the flexible blocks after the new one apart (a day gone is history).
  const change = addChange(day, block, model.date >= today)
  // D582: the buffer of decompression it is laid on – taken in the same edit (`CasePush.taken`).
  const taken = change.takes ? [{ id: change.takes.id, caseId: r.id }] : []
  // D701: planned onto a fixed block it stays beside it – „nakłada się na stały (12:30)”, as „Dodaj” says it.
  const fixedAt = model.date >= today ? moveOverlap(day, change, model.date === today ? 'forecast' : 'plan').fixedAt : null
  return { block, pushed: pushedStarts(day.ctx.plan, change), taken, change, fixedAt, after: withoutAnchored(planAfter(day.ctx.plan, change), new Set(taken.map((t) => t.id)), runs, filePlanOf(model.ctx)) }
}

/** What the toast says after the sprawa was put on the axis. */
export const plannedText = (title: string, block: Pick<PlanBlock, 'startMin'>): string => (block.startMin != null ? `Zaplanowano „${title}” na ${logicalClock(block.startMin)}` : `Zaplanowano „${title}”`)

/**
 * The sprawa `r` on the axis of `model`'s day at `startMin`: whether its old block began is the log's (`planCase`, T769);
 * the day's file as the window knows it is the fallback for one not readable now; the pushed blocks are written while the
 * day's plan after the change has them (its snapshot with the new file, T770); `durationMin` – the block's length when not the estimate
 * (D464); `copy` – a copy of the sprawa is planned, the original stays on its list as it is (D513). Returns whether it was saved.
 */
export async function planOnAxis(model: DayModel, today: string, r: RequestRecord, title: string, startMin: number, durationMin?: number, copy = false): Promise<CaseResult & { block: PlanBlock | null; moved: number }> {
  // D513 (Ctrl held at the drop): a new sprawa of the same content – it has no block of before to take out of the day.
  const { pushed, taken, change, fixedAt } = planningOf(model, today, copy ? { ...r, day: null, block: null } : r, startMin, durationMin)
  const res = await planCase(r.id, model.date, startMin, {
    ...(durationMin != null ? { durationMin } : {}),
    ...(copy ? { copy } : {}),
    push: { blocks: pushed, planOf: (file) => dayPlan(model.ctx.snapshot, file), taken },
    seen: (date) => (date === model.date ? model.data.dayFile : undefined)
  })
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
  undoToast(copy ? copiedText(title, { pushed: res.moved }) : plannedText(title, res.block), () => undoCaseStep(res.undo), { redo: true })
  // D701: on a fixed block – said, as „Dodaj” of „Dziś” says it.
  if (fixedAt != null) toast(fixedOverlapText(fixedAt), 'info')
  return res
}
