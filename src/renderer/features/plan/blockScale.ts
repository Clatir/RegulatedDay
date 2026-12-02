/**
 * „Pokaż na skali” of a tile's block (D734, D735 p. 3, T3560): what the window is opened for – the block (its day's file, its template's version), its
 * name and the item it takes its cost from. The numbers it has now (`costs`, `own`) are the window's of the tile (`scaled` in `TileCost`).
 */
import { blockName, type NamedBlock, type Names } from '@shared/blockName'
import { DEFAULT_TYPICAL_MIN } from '@shared/engine/costWizard'
import type { Costs } from '@shared/model/categories'
import { blockSourceKey } from '../costWizard/onScaleView'
import type { OnScaleOpen } from '../costWizard/onScaleStore'

const NO_COSTS: Costs = Object.freeze({ head: 0, emotions: 0, senses: 0, body: 0 })

/** The target of a block of a day (`where: 'day'`, `ref` the date – a block of a series too: its day's own cost) or of a template's version (`ref` the template, `version` its date). */
export function blockScale(o: { where: 'day' | 'template'; ref: string; version: string | null; block: { id: string; durationMin?: number | null }; named: NamedBlock; names: Names }): OnScaleOpen {
  const { block, named, names } = o
  return {
    target: {
      kind: 'block',
      where: o.where,
      ref: o.ref,
      version: o.version,
      blockId: block.id,
      name: blockName(named, names),
      sourceKey: blockSourceKey(named, names.settings.categories, names.routines),
      costs: NO_COSTS,
      own: false,
      typicalMin: block.durationMin && block.durationMin > 0 ? block.durationMin : DEFAULT_TYPICAL_MIN
    }
  }
}
