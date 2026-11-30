/**
 * What the toast after „Równolegle z „…”” says (D694, D698) – one toast with „Cofnij” instead of the plain „Zaplanowano „X” na 10:00”: one
 * sprawa – „Zaplanowano „X” równolegle z „Y”” (in the group of block Y) or „Zaplanowano „X” po „Y” – Najwyżej 3 bloki naraz” (the group
 * full: right after it); a group of sprawy – the count line gets the same after it („Zaplanowano 3 sprawy: 2 równolegle z „Y”, 1 po „Y” –
 * Najwyżej 2 bloki naraz”). Without a DOM, and without `planPreview.ts` (`planOnAxis.ts` uses it – no cycle).
 */
import { blockName, type Names } from '@shared/blockName'
import { parallelMostText } from '@shared/engine/parallel'
import type { PlanBlock } from '@shared/model/plan'

/** The name of the first block of the group `root` in `plan`, as „Dziś” says it; null – not in the plan or no names. */
export function rootNameOf(plan: readonly PlanBlock[], names: Names | null, root: string | null | undefined): string | null {
  const b = root ? plan.find((x) => x.id === root) : undefined
  return b && names ? blockName(b, names) : null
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
