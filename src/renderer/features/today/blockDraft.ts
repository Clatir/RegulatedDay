/**
 * The new block of „Dziś” not saved yet (D461, D466): the dashed tile it is drawn as on the axis. Pure (the lifecycle itself –
 * `TodayPage`, its first save and what follows it – `draftSave`).
 */
import type { PlanBlock } from '@shared/model/plan'
import type { CategoryRules } from '@shared/model/categories'
import type { DayState } from '@shared/engine/day'
import { newBlockMin } from '@shared/engine/planEdit'
import { nextFreeStart, type StartWhere } from '../cases/casesUi'
import { blockColor, blockKind, blockName, type Names } from '../plan/blockView'
import type { DraftTile } from '../plan/Timeline'

/**
 * D662 (T3099, przegląd 2): where Ctrl+N and „+ Blok” of „Dziś” put a new block – a free place as long as the block will be (the default length of
 * its subcategory – D1077: the one used last, „Inne obowiązki” without one –, 60 min without a default).
 */
export function freshPlace(state: DayState, where: StartWhere, categories: Readonly<Record<string, CategoryRules | undefined>>, categoryId = 'inne'): { startMin: number; durationMin: number } {
  const durationMin = newBlockMin(categories, categoryId)
  return { startMin: nextFreeStart(state, where, durationMin), durationMin }
}

/**
 * D662 (T3098): whether the panel's block follows the default length of a choice – a new block not made from a range dragged (that length is yours), a
 * block of your own; never one of a template, a series or a layer (their length is theirs). `rangedId` – the block made from a range dragged whose first
 * save has run: its length stays yours while the panel shows it (przegląd 3).
 */
export const lengthByChoiceOf = (block: Pick<PlanBlock, 'id' | 'origin'>, draft: { ranged?: true } | null, rangedId: string | null = null): boolean =>
  draft ? draft.ranged !== true : block.origin === 'user' && block.id !== rangedId

/** The draft as a tile of the axis: where its start and length put it; none for a block without an hour of its own (after another). */
export function draftTile(b: PlanBlock | null, names: Names): DraftTile | null {
  if (!b || b.startMin == null) return null
  const kind = blockKind(b, names)
  return { startMin: b.startMin, endMin: b.startMin + b.durationMin, title: blockName(b, names), color: blockColor(b.categoryId, names), ...(kind ? { kind } : {}) }
}
