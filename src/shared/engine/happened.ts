/**
 * „Odbył się” – a block of the plan taken as done by its plan: the ritual's answer (a skipped block), „Dodaj jako zrealizowane” of „Zastosuj
 * szablon” (D547) and „Potwierdź minione wg planu” (D655) write the same two facts – a start „według planu” (`how: 'plan'`) carrying what names
 * the block (T1024) and a done end without a rule. Times never given by you: no sample of time, no note of accuracy (T500), no evidence of costs
 * from its clicks nor of its minutes (`costEvidence`). As a start of the timer would: a block of a parallel group with its group (`group` – its
 * first block, as `groupStarts`), a buffer of decompression as long as it stands (D403, D582 – its place, not the plan's length).
 */
import { RULES_VERSION, type LoggedStartPlanned } from '../model/events'
import type { PlanBlock } from '../model/plan'
import { startPlanned, type BlockInfo } from './blocks'
import { bufferRoom } from './bufferLength'
import { startPlannedOf, type DayFacts } from './facts'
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

/** What „odbył się” writes of the block's plan; „Nie licz do energii” in force kept with the start (D655 – also once out of the plan). */
const happenedPlanned = (info: BlockInfo, plan: readonly PlanBlock[]) => ({ ...startPlanned(info, plan), ...(info.noEnergyRuns ? { noEnergy: true as const } : {}) })

/**
 * What a block put in after the fact was (D1114, T6667): its entry in the plan of the day says it, not what its start wrote once – as a start written now
 * from that entry would (`happenedPlanned`), so a later change of the entry, whatever made it, needs nothing written to the log. The energy, the
 * statistics, the names and the gaps read the facts (`computeDay` lays it on them), so they count the block the tile shows. The hours stay the log's, and
 * its length is as long as it ran: nobody planned it. Its routine costs what it cost when it was put in, one chosen later – when it was chosen (D512, T6694:
 * `chosenRoutineCosts` of the entry); known to neither – no field, as of a start that did not know it (T1432). Begun again, its length and its end by
 * itself are those of its start; out of the plan, it is as its start wrote it. In place.
 */
export function addedAsPlanned(facts: Pick<DayFacts, 'blocks'>, blocks: readonly BlockInfo[], plan: readonly PlanBlock[]): void {
  for (const info of blocks) {
    const f = info.inPlan ? facts.blocks.get(info.id) : undefined
    const was = f?.addedPast ? f.planned : null
    if (!f || !was) continue
    const { routineCosts: _today, ...now } = startPlannedOf(happenedPlanned(info, plan) as unknown as LoggedStartPlanned, RULES_VERSION)
    const kept = was.routine === now.routine && (was.routineCosts != null || was.categoryId === now.categoryId)
    const cost = info.rules.kind !== 'routine' || !now.routine ? null : kept ? was.routineCosts : plan.find((p) => p.id === info.id)?.chosenRoutineCosts?.[now.routine]
    f.planned = { ...now, ...(cost !== undefined ? { routineCosts: cost } : {}) }
    // What it was put in with – whole, or cut by a request written in since (its parts begun by the one start).
    const told = f.runs.filter((r) => r.begun === f.runs[0]!.begun)
    if (f.endedAt != null && told.length === f.runs.length) f.planned.durationMin = Math.max(1, f.endedAt - f.startedAt!)
    else Object.assign(f.planned, { durationMin: was.durationMin, selfEnd: was.selfEnd, selfEndOff: was.selfEndOff })
    for (const r of told) r.bg = info.bg
  }
}

/** The start at `from` and the done end at `to` (ms) of `info` – in front or behind as `bg` says (by default as the block is planned). */
export function happenedDrafts(info: BlockInfo, plan: readonly PlanBlock[], from: number, to: number, bg = info.bg): TimerDraft[] {
  const group = groupOf(plan, info.id)
  const buffer = info.decompress?.cost != null
  // A buffer as long as it stands (`happenedEnd` gave its end).
  const planned = { ...happenedPlanned(info, plan), ...(buffer ? { durationMin: Math.max(1, Math.round((to - from) / 60_000)) } : {}) }
  return [
    { k: 'block.start', block: info.id, at: from, bg, planned, confirmUntil: null, how: 'plan', ...(group.length >= 2 ? { group: group[0]! } : {}) },
    { k: 'block.end', block: info.id, at: to, done: true, rule: null }
  ]
}
