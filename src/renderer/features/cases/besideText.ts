/**
 * What the toast after „Równolegle z „…”” says (D694, D698) – one toast with „Cofnij” instead of the plain „Zaplanowano „X” na 10:00”: one
 * sprawa – „Zaplanowano „X” równolegle z „Y”” (in the group of block Y) or „Zaplanowano „X” po „Y” – Najwyżej 3 bloki naraz” (the group
 * full: right after it); a group of sprawy – the count line gets the same after it („Zaplanowano 3 sprawy: 2 równolegle z „Y”, 1 po „Y” –
 * Najwyżej 2 bloki naraz”). Without a DOM, and without `planPreview.ts` (`planOnAxis.ts` uses it – no cycle).
 */
import { blockName, type Names } from '@shared/blockName'
import { ownTakenBlock } from '@shared/engine/cases'
import { groupOf, parallelMostText } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'

/**
 * The blocks in `plan` that belong to the sprawy themselves (`ownTakenBlock`: a block of the task, a block of requests with this one only) – whether or not the write
 * takes them out (begun, a day gone by): the names of a toast never name the sprawa itself. A block of several requests is not theirs – it stays.
 */
export function ownBlockIds(plan: readonly PlanBlock[], records: readonly RequestRecord[]): Set<string> {
  const out = new Set<string>()
  for (const r of records) {
    const b = r.block ? plan.find((x) => x.id === r.block) : undefined
    if (b && ownTakenBlock(b, r)) out.add(b.id)
  }
  return out
}

/**
 * The name of the block a sprawa stands beside, as „Dziś” says it: the first block of the group `root`; when that one belongs to the sprawa itself (`own`,
 * `ownBlockIds` – its old block stayed in its group with a new length, D694), its partner – the block chosen (`target`), else the next block of the group: the first
 * of them that is not `own` and is in `plan`. Null – none (no name of a partner is said), or no names.
 */
export function partnerNameOf(plan: readonly PlanBlock[], names: Names | null, o: { root: string | null | undefined; target: string | null | undefined; own: ReadonlySet<string> }): string | null {
  if (!o.root || !names) return null
  const inPlan = (id: string) => plan.find((x) => x.id === id)
  const id = [o.root, ...(o.target ? [o.target] : []), ...groupOf(plan, o.root)].find((x) => !o.own.has(x) && inPlan(x))
  const b = id ? inPlan(id) : undefined
  return b ? blockName(b, names) : null
}

/** „ z „Y”” – with the partner's name; none known: nothing is said of it. */
const withName = (name: string | null): string => (name ? ` z „${name}”` : '')
/** „ po „Y”” – after the group of the partner; none known: „ po grupie”. */
const afterName = (name: string | null): string => (name ? ` po „${name}”` : ' po grupie')

/** The toast after one sprawa „X” was planned beside block „Y” (`join` – in its group, `full` – right after the full group of `max`). */
export const besideSingleText = (title: string, kind: 'join' | 'full', rootName: string | null, max: number): string =>
  kind === 'join' ? `Zaplanowano „${title}” równolegle${withName(rootName)}` : `Zaplanowano „${title}”${afterName(rootName)} – ${parallelMostText(max)}`

/**
 * What the line of a group planned beside a block says right after its count (`GroupLineParts.suffix`): „ równolegle z „Y””, „ po „Y” – Najwyżej 2 bloki
 * naraz” or, both, „: 2 równolegle z „Y”, 1 po „Y” – Najwyżej 2 bloki naraz”; empty when none stood beside it.
 */
export function besideGroupSuffix(b: { join: readonly string[]; full: readonly string[] } | undefined, rootName: string | null, max: number): string {
  const j = b?.join.length ?? 0
  const f = b?.full.length ?? 0
  if (j && f) return `: ${j} równolegle${withName(rootName)}, ${f}${afterName(rootName)} – ${parallelMostText(max)}`
  if (j) return ` równolegle${withName(rootName)}`
  if (f) return `${afterName(rootName)} – ${parallelMostText(max)}`
  return ''
}
