/**
 * The words and the small rules of „Równolegle z „…”” in the mini-„Dziś” of „Zaplanuj…” (D694) – without a DOM: what the preview says of a sprawa
 * planned beside a block (`parallelJoinText`, `parallelFullText`, `PARALLEL_SAME_TEXT`; where no place – `NO_BESIDE_TEXT`; the toast after the write is
 * `besideText.ts`, its refusal `BESIDE_REFUSED`), and which shadows stand in a lane beside the group's first block (they are not an overlap – no „nachodzi na …”, D694). The count itself is
 * `plannedOf` / `planningOf` / `planningOfGroup` (`besidePlan.ts`) – the very one the write goes by.
 */
import { PARALLEL_SAME_TEXT, parallelFullText, parallelJoinText } from '@shared/engine/parallel'
import type { GroupBeside } from './groupPlan'
import { previewText, type AxisPreview, type Planned } from './planPreview'

/** Said in the menu for „Równolegle z „…”” where the preview finds no place beside the block – and under the axis when the place goes while it is chosen (nothing is written before the click). */
export const NO_BESIDE_TEXT = 'Obok tego bloku nie da się postawić (bufor dekompresji albo blok już minął)'

/** Said in the menu for „Równolegle z „…”” on a block of the sprawa itself (D694 – never beside its own block). */
export const OWN_BLOCK_TEXT = 'To blok tej sprawy'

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
export function besideWords(k: BesideKinds, name: string | null, max: number): string[] {
  return [...(k.join && name ? [parallelJoinText(name)] : []), ...(k.full ? [parallelFullText(max)] : []), ...(k.same ? [PARALLEL_SAME_TEXT] : [])]
}

/** The words of a preview that was asked beside a block (`Planned.beside`): its words, or `NO_BESIDE_TEXT` when no place beside it (the preview writes nothing – never „nic nie zapisano”). */
export const besideNotes = (b: GroupBeside | null, name: string | null, max: number): string[] =>
  !b ? [] : b.refused ? [NO_BESIDE_TEXT] : besideWords({ join: b.join.length > 0, full: b.full.length > 0, same: b.same.length > 0 }, name, max)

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
 * its words after it – „Równolegle z <name>”, the note of a full group, „Już razem – bez zmian”, `NO_BESIDE_TEXT`; `name` – the block clicked.
 */
export function dayText(preview: Pick<AxisPreview, 'shadows' | 'pushed'>, planned: Planned | null, name: string | null, max: number): string {
  return [previewText(preview), ...besideNotes(planned?.beside ?? null, name, max)].filter(Boolean).join(' · ')
}
