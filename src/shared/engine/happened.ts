/**
 * „Odbył się” – a block of the plan taken as done by its plan: the ritual's answer (a skipped block), „Dodaj jako zrealizowane” of „Zastosuj
 * szablon” (D547) and „Potwierdź minione wg planu” (D655) write the same two facts – a start „według planu” (`how: 'plan'`) carrying what names
 * the block (T1024) and a done end without a rule. Times never given by you: no sample of time, no note of accuracy (T500), no evidence of costs
 * from its clicks nor of its minutes (`costEvidence`). As a start of the timer would: a block of a parallel group with its group (`group` – its
 * first block, as `groupStarts`), a buffer of decompression as long as it stands (D403, D582 – its place, not the plan's length).
 */
import type { PlanBlock } from '../model/plan'
import { startPlanned, type BlockInfo } from './blocks'
import { bufferRoom } from './bufferLength'
import { groupOf } from './parallel'
import type { TimerDraft } from './timer'

/**
 * Where a buffer of decompression (D403 – one counted, `decompress.cost`) ends that starts at `start` with the plan's place up to `end`: its
 * length cut to its room before `until` (the minute it ends by at the latest; null – none), to whole 5 min, as the forecast and the timer lay it
 * (`bufferRoom`) – the start when it has no room. Another block – `end`. One unit for all three (minutes of the day or indexes of its grid).
 */
export function happenedEnd(info: Pick<BlockInfo, 'decompress'>, start: number, end: number, until: number | null): number {
  if (info.decompress?.cost == null) return end
  return start + bufferRoom(end - start, (until ?? Number.POSITIVE_INFINITY) - start)
}

/** The start at `from` and the done end at `to` (ms) of `info` – in front or behind as `bg` says (by default as the block is planned). */
export function happenedDrafts(info: BlockInfo, plan: readonly PlanBlock[], from: number, to: number, bg = info.bg): TimerDraft[] {
  const group = groupOf(plan, info.id)
  const buffer = info.decompress?.cost != null
  // A buffer as long as it stands (`happenedEnd` gave its end); „Nie licz do energii” in force kept with the start (D655 – also once out of the plan).
  const planned = { ...startPlanned(info, plan), ...(buffer ? { durationMin: Math.max(1, Math.round((to - from) / 60_000)) } : {}), ...(info.noEnergyRuns ? { noEnergy: true as const } : {}) }
  return [
    { k: 'block.start', block: info.id, at: from, bg, planned, confirmUntil: null, how: 'plan', ...(group.length >= 2 ? { group: group[0]! } : {}) },
    { k: 'block.end', block: info.id, at: to, done: true, rule: null }
  ]
}
