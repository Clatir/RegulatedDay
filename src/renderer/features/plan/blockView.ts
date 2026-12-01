/**
 * How a block is named and coloured in the main window (spec „W interfejsie tylko prawdziwe nazwy”): its category or
 * variant, its routine, the people of its requests; the category's colour or its class's. Never an id.
 */
import { pickTree } from '@shared/model/categoryTree'
import { CLASS_COLORS, categoryName } from '@shared/model/rd'
import type { PlanBlock } from '@shared/model/plan'
import { blockKind, blockName, nameById, type Names } from '@shared/blockName'
import { PALETTE } from '@shared/theme'

export { blockKind, blockName, nameById, type Names }

export function blockColor(categoryId: string, n: Pick<Names, 'rd' | 'settings'>): string {
  const meta = n.rd.categories[categoryId]
  if (meta?.color) return meta.color
  const cls = n.settings.categories[categoryId]?.cls ?? 'work'
  return CLASS_COLORS[cls]
}

/** The marks a block shows beside its name (no „druga zmiana” nor „analiza tygodniowa” since D467; „po pracy” is the engine's, D209). */
export function blockMarks(b: PlanBlock, extra: { afterWork?: boolean; fromYesterday?: boolean } = {}): string[] {
  const out: string[] = []
  if (extra.afterWork) out.push('po pracy')
  if (b.fixed) out.push('stały')
  if (b.background) out.push('w tle')
  if (extra.fromYesterday) out.push('z wczoraj')
  if (b.moves > 0) out.push(`przeniesiony ${b.moves}×`)
  return out
}

/** The categories you can choose for a block (not archived), by class and name. */
export function categoryOptions(n: Pick<Names, 'rd' | 'settings'>, keep?: string): Array<{ value: string; label: string }> {
  const order = { work: 0, life: 1, free: 2 }
  return Object.entries(n.settings.categories)
    .filter(([id]) => !n.rd.categories[id]?.archived || id === keep)
    .map(([id, r]) => ({ id, r, name: categoryName(n.rd, id) }))
    .sort((a, b) => order[a.r.cls] - order[b.r.cls] || a.name.localeCompare(b.name, 'pl'))
    .map(({ id, name }) => ({ value: id, label: name }))
}

/**
 * The subcategories you can choose for a block in one list with a header for each category of the tree (D510, `pickTree`): the groups in
 * their order, each with its subcategories (not archived – `keep`, the block's own, stays), by class and name; empty groups left out.
 */
export function groupedCategoryOptions(n: Pick<Names, 'rd' | 'settings'>, keep?: string): Array<{ group: string; label: string; options: Array<{ value: string; label: string }> }> {
  return pickTree(n.rd, n.settings.categories, keep).map(({ group, categories }) => ({
    group: group.id,
    label: group.name,
    options: categories.map((id) => ({ value: id, label: categoryName(n.rd, id) }))
  }))
}

/**
 * The blocks a block may follow: neither itself nor one whose chain of anchors leads to it – a cycle takes every block
 * of it out of the plan, with no way left to pick one of them on the axis (A6-06). Never a buffer of decompression (T2459: one the plan counts
 * is in no file – an anchor to it would take the block out of the day's plan; one you changed goes with the setting switched off).
 */
export function anchorCandidates(plan: readonly PlanBlock[], id: string): PlanBlock[] {
  const byId = new Map(plan.map((b) => [b.id, b]))
  const leadsTo = (b: PlanBlock): boolean => {
    const seen = new Set<string>()
    for (let x: PlanBlock | undefined = b; x?.anchor && !seen.has(x.id); x = byId.get(x.anchor)) {
      if (x.anchor === id) return true
      seen.add(x.id)
    }
    return false
  }
  // D712: a regeneration put in after a block (a buffer of a file read as one) is a block as any – one may follow it (T2459 gone).
  return plan.filter((b) => b.id !== id && !leadsTo(b))
}

export const CLASS_NAMES = { work: 'praca', life: 'życie i opieka', free: 'wolne' } as const

/** The colour of a buffer of decompression (D386, spec 5.3: „w kolorze uspokajającej zieleni morskiej”), whatever its category's. */
export const DECOMPRESS_COLOR = PALETTE.sea
