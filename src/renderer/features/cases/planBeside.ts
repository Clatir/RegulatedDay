/**
 * The words and the small rules of „Równolegle z „…”” in the mini-„Dziś” of „Zaplanuj…” (D694) – without a DOM: what the preview and the toast
 * after the write say about a sprawa planned beside a block (`parallelJoinText`, `parallelFullText`, `PARALLEL_SAME_TEXT`; the refusal of the write itself is `BESIDE_REFUSED`, the preview's – `NO_BESIDE_TEXT`),
 * and which shadows stand in a lane beside the group's first block (they are not an overlap – no „nachodzi na …”, D694). The count itself is
 * `plannedOf` / `planningOf` / `planningOfGroup` (`besidePlan.ts`) – the very one the write goes by.
 */
import { SKIP } from '@shared/engine/casesGroup'
import { PARALLEL_SAME_TEXT, parallelFullText, parallelJoinText } from '@shared/engine/parallel'
import { blockName, type Names } from '@shared/blockName'
import type { PlanBlock } from '@shared/model/plan'
import type { CaseBeside } from '../../store/cases'
import type { GroupBeside } from './groupPlan'
import { previewText, type AxisPreview, type Planned } from './planPreview'

/** Said in the menu for „Równolegle z „…”” where the preview finds no place beside the block – and under the axis when the place goes while it is chosen (nothing is written before the click). */
export const NO_BESIDE_TEXT = 'Obok tego bloku nie da się postawić (bufor dekompresji albo blok już minął)'

/** What a planning beside a block came to, for the words: joined the group, stood after a full one, was beside it already. */
export interface BesideKinds {
  join: boolean
  full: boolean
  same: boolean
}

/**
 * The words of a planning beside a block, in order: „Równolegle z <name>”, the note of a full group („Najwyżej 3 bloki naraz – zmienisz w
 * Ustawieniach”), „Już razem – bez zmian”. Empty when nothing of it applies.
 */
export function besideWords(k: BesideKinds, rootName: string | null, max: number): string[] {
  return [...(k.join ? [parallelJoinText(rootName ?? 'blok')] : []), ...(k.full ? [parallelFullText(max)] : []), ...(k.same ? [PARALLEL_SAME_TEXT] : [])]
}

/** The words of a preview that was asked beside a block (`Planned.beside`): its words, or `NO_BESIDE_TEXT` when no place beside it (the preview writes nothing – never „nic nie zapisano”). */
export const besideNotes = (b: GroupBeside | null, rootName: string | null, max: number): string[] =>
  !b ? [] : b.refused ? [NO_BESIDE_TEXT] : besideWords({ join: b.join.length > 0, full: b.full.length > 0, same: b.same.length > 0 }, rootName, max)

/**
 * The toast after one sprawa was put beside a block: join – „Równolegle z <name>”, full – the note of a full group, same – „Już razem – bez
 * zmian” (nothing written); null – it was not asked beside a block.
 */
export const besideToast = (r: CaseBeside | undefined, rootName: string | null, max: number): string | null =>
  r ? (besideWords({ join: r.kind === 'join', full: r.kind === 'full', same: r.kind === 'same' }, rootName, max).join(' · ') || null) : null

/**
 * The toast after a group was put beside a block (`planGroupOnAxis`): the sprawy that joined the group, the ones after it (the note), the
 * ones beside it already (left out as „bez zmiany”); null – not asked beside a block.
 */
export function besideGroupToast(r: { beside?: { root: string; join: string[]; full: string[] } | undefined; skipped: ReadonlyArray<{ reason: string }> }, asked: boolean, rootName: string | null, max: number): string | null {
  if (!asked) return null
  const same = r.skipped.some((s) => s.reason === SKIP.same)
  return besideWords({ join: (r.beside?.join.length ?? 0) > 0, full: (r.beside?.full.length ?? 0) > 0, same }, rootName, max).join(' · ') || null
}

/** The ids of the new blocks that stand in the group of the block chosen (`alongside`): they are drawn in a lane beside its first block, never over it. */
export const besideBlockIds = (planned: Planned | null): Set<string> => new Set(planned?.beside && !planned.beside.refused ? planned.blocks.filter((b) => b.alongside != null).map((b) => b.id) : [])

/**
 * `preview` with the shadows of the blocks planned beside a block (D694) without the overlap it counted: the shadow stands in the group of its
 * first block – beside it, never „nachodzi na …”. A sprawa already in that group with another length (`besideLength`) is planned as its own block
 * (the same id): its tile is drawn once – the old one goes dashed at its place (`gone`), the shadow stands there with the new length.
 */
export function withBesideShadows(preview: AxisPreview, planned: Planned | null): AxisPreview {
  const ids = besideBlockIds(planned)
  if (!ids.size) return preview
  const same = (id: string) => ids.has(id) && preview.tiles.some((t) => t.id === id)
  if (!preview.shadows.some((s) => ids.has(s.id) && (s.clash != null || same(s.id)))) return preview
  return {
    ...preview,
    tiles: preview.tiles.map((t) => {
      if (!ids.has(t.id) || !preview.shadows.some((s) => s.id === t.id)) return t
      const { was, ...rest } = t
      return { ...rest, startMin: was?.startMin ?? t.startMin, endMin: was?.endMin ?? t.endMin, gone: true as const }
    }),
    shadows: preview.shadows.map((s) => (ids.has(s.id) && s.clash != null ? { ...s, clash: null } : s))
  }
}

/**
 * The line under the mini-„Dziś”: „Stanie 10:00–10:30 · przesunie 2 bloki · nachodzi na „Sesja NY”” (`previewText`) and, asked beside a block,
 * its words after it – „Równolegle z <name>”, the note of a full group, „Już razem – bez zmian”, `NO_BESIDE_TEXT`; `rootName` – the first block of the group.
 */
export function dayText(preview: Pick<AxisPreview, 'shadows' | 'pushed'>, planned: Planned | null, rootName: string | null, max: number): string {
  return [previewText(preview), ...besideNotes(planned?.beside ?? null, rootName, max)].filter(Boolean).join(' · ')
}

/** The name of the first block of the group `root` on `model`'s day, as „Dziś” says it (for the toast after the write); null – not in the plan or no names. */
export function rootNameOf(plan: readonly PlanBlock[], names: Names | null, root: string | null | undefined): string | null {
  const b = root ? plan.find((x) => x.id === root) : undefined
  return b && names ? blockName(b, names) : null
}
