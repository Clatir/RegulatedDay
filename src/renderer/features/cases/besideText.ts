/**
 * What the toast after „Równolegle z „…”” says (D694, D698) – one toast with „Cofnij” instead of the plain „Zaplanowano „X” na 10:00”: one
 * sprawa – „Zaplanowano „X” równolegle z „Y”” (Y – the block clicked; in its group) or „Zaplanowano „X” po „Y” – Najwyżej 3 bloki naraz” (the group
 * full: right after it); a group of sprawy – the count line gets the same after it („Zaplanowano 3 sprawy: 2 równolegle z „Y”, 1 po „Y” –
 * Najwyżej 2 bloki naraz”). Without a DOM, and without `planPreview.ts` (`planOnAxis.ts` uses it – no cycle).
 */
import { blockName, type Names } from '@shared/blockName'
import { ownTakenBlock } from '@shared/engine/cases'
import { parallelMostText } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'

/**
 * The blocks in `plan` that belong to the sprawy themselves (`ownTakenBlock`: a block of the task, a block of requests with this one only) – begun or not, on a day
 * to come or gone by. A sprawa is never planned „beside” its own block (the menu offers no „Równolegle z …” there); a block of several requests is not theirs.
 */
export function ownBlockIds(plan: readonly PlanBlock[], records: readonly RequestRecord[]): Set<string> {
  const out = new Set<string>()
  for (const r of records) {
    const b = r.block ? plan.find((x) => x.id === r.block) : undefined
    if (b && ownTakenBlock(b, r)) out.add(b.id)
  }
  return out
}

/** The name of block `target` – the one the user clicked, always the partner the toast, the line and the preview say („Równolegle z „Y””) – as „Dziś” says it; null – not in the plan, or no names. */
export function targetNameOf(plan: readonly PlanBlock[], names: Names | null, target: string | null | undefined): string | null {
  const b = target ? plan.find((x) => x.id === target) : undefined
  return b && names ? blockName(b, names) : null
}

/** The toast after one sprawa „X” was planned beside block „Y” (the block clicked; `join` – in its group, `full` – right after the full group of `max`). */
export const besideSingleText = (title: string, kind: 'join' | 'full', name: string, max: number): string =>
  kind === 'join' ? `Zaplanowano „${title}” równolegle z „${name}”` : `Zaplanowano „${title}” po „${name}” – ${parallelMostText(max)}`

/**
 * What the line of a group planned beside a block says right after its count (`GroupLineParts.suffix`): „ równolegle z „Y””, „ po „Y” – Najwyżej 2 bloki
 * naraz” or, both, „: 2 równolegle z „Y”, 1 po „Y” – Najwyżej 2 bloki naraz”; empty when none stood beside it.
 */
export function besideGroupSuffix(b: { join: readonly string[]; full: readonly string[] } | undefined, name: string, max: number): string {
  const j = b?.join.length ?? 0
  const f = b?.full.length ?? 0
  if (j && f) return `: ${j} równolegle z „${name}”, ${f} po „${name}” – ${parallelMostText(max)}`
  if (j) return ` równolegle z „${name}”`
  if (f) return ` po „${name}” – ${parallelMostText(max)}`
  return ''
}
