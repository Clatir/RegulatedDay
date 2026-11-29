/**
 * „Odbył się” – a block of the plan taken as done by its plan: the ritual's answer (a skipped block), „Dodaj jako zrealizowane” of „Zastosuj
 * szablon” (D547) and „Potwierdź minione wg planu” (D655) write the same two facts – a start „według planu” (`how: 'plan'`) carrying what names
 * the block (T1024) and a done end without a rule. Times never given by you: no sample of time, no note of accuracy (T500), no evidence of costs
 * from its clicks.
 */
import type { PlanBlock } from '../model/plan'
import { startPlanned, type BlockInfo } from './blocks'
import type { TimerDraft } from './timer'

/** The start at `from` and the done end at `to` (ms) of `info` – in front or behind as `bg` says (by default as the block is planned). */
export function happenedDrafts(info: BlockInfo, plan: readonly PlanBlock[], from: number, to: number, bg = info.bg): TimerDraft[] {
  return [
    { k: 'block.start', block: info.id, at: from, bg, planned: startPlanned(info, plan), confirmUntil: null, how: 'plan' },
    { k: 'block.end', block: info.id, at: to, done: true, rule: null }
  ]
}
