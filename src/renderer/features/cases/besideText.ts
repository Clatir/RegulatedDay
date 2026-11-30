/**
 * What the toast after „Równolegle z „…”” says (D694, D698) – one toast with „Cofnij” instead of the plain „Zaplanowano „X” na 10:00”: one
 * sprawa – „Zaplanowano „X” równolegle z „Y”” (in the group of block Y) or „Zaplanowano „X” po „Y” – Najwyżej 3 bloki naraz” (the group
 * full: right after it); a group of sprawy – the count line gets the same after it („Zaplanowano 3 sprawy: 2 równolegle z „Y”, 1 po „Y” –
 * Najwyżej 2 bloki naraz”). Without a DOM, and without `planPreview.ts` (`planOnAxis.ts` uses it – no cycle).
 */
import { blockName, type Names } from '@shared/blockName'
import { groupOf, parallelMostText } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'

/**
 * The name of the block a sprawa stands beside, as „Dziś” says it: the first block of the group `root`; when that one is the sprawa's own old block (`own` – the
 * write's rule, `ownBlocksOf`: one it takes out, so it stayed in its group with a new length, D694), its partner – the block chosen (`target`), else the next block of
 * the group; the first of them that is not `own` and is in `plan`, else the name of `root` itself. Null – none in the plan, or no names.
 */
export function partnerNameOf(plan: readonly PlanBlock[], names: Names | null, o: { root: string | null | undefined; target: string | null | undefined; own: ReadonlySet<string> }): string | null {
  if (!o.root || !names) return null
  const inPlan = (id: string) => plan.find((x) => x.id === id)
  const id = [o.root, ...(o.target ? [o.target] : []), ...groupOf(plan, o.root)].find((x) => !o.own.has(x) && inPlan(x))
  const b = inPlan(id ?? o.root)
  return b ? blockName(b, names) : null
}

const quoted = (name: string | null): string => `„${name ?? 'blok'}”`

/** The toast after one sprawa „X” was planned beside block „Y” (`join` – in its group, `full` – right after the full group of `max`). */
export const besideSingleText = (title: string, kind: 'join' | 'full', rootName: string | null, max: number): string =>
  kind === 'join' ? `Zaplanowano „${title}” równolegle z ${quoted(rootName)}` : `Zaplanowano „${title}” po ${quoted(rootName)} – ${parallelMostText(max)}`

/**
 * What the line of a group planned beside a block says right after its count (`GroupLineParts.suffix`): „ równolegle z „Y””, „ po „Y” – Najwyżej 2 bloki
 * naraz” or, both, „: 2 równolegle z „Y”, 1 po „Y” – Najwyżej 2 bloki naraz”; empty when none stood beside it.
 */
export function besideGroupSuffix(b: { join: readonly string[]; full: readonly string[] } | undefined, rootName: string | null, max: number): string {
  const j = b?.join.length ?? 0
  const f = b?.full.length ?? 0
  const y = quoted(rootName)
  if (j && f) return `: ${j} równolegle z ${y}, ${f} po ${y} – ${parallelMostText(max)}`
  if (j) return ` równolegle z ${y}`
  if (f) return ` po ${y} – ${parallelMostText(max)}`
  return ''
}
