/**
 * The review of the calibration in words (spec „Kalibracja”): a proposal of time – the median of real ÷ planned and the
 * templates' blocks that change; a proposal of cost – the costs of a block (the whole, D695) before and after, from how many days; the felt
 * cost of the ritual beside it. Names of categories, variants and templates – never ids. Pure.
 */
import type { CostProposal, FeltCounts, TimeProposal } from '@shared/engine/calibration'
import { countLabel, durationLabel, formatNumber } from '@shared/format'
import type { Costs } from '@shared/model/categories'
import { categoryName, type RdFile } from '@shared/model/rd'
import type { Template } from '@shared/model/plan'
import type { RulesSettings } from '@shared/model/settings'

const POOLS: Array<[keyof Costs, string]> = [
  ['head', 'głowa'],
  ['emotions', 'emocje'],
  ['senses', 'bodźce'],
  ['body', 'ciało']
]

export function timeTitle(p: TimeProposal, rd: Pick<RdFile, 'categories'>): string {
  return `${categoryName(rd, p.category)}: realny czas to ×${formatNumber(p.multiplier, 2)} planowanego (${countLabel(p.samples, 'blok', 'bloki', 'bloków')})`
}

/** „Dzień zwykły: Analiza 60 min → 75 min” for every block that changes. */
export function timeLines(p: TimeProposal, templates: readonly Template[]): string[] {
  return p.blocks.map((b) => `${templates.find((t) => t.id === b.template)?.name ?? 'szablon usunięty'}: ${durationLabel(b.fromMin)} → ${durationLabel(b.toMin)}`)
}

export function costTitle(p: CostProposal, rd: Pick<RdFile, 'categories'>, settings: RulesSettings): string {
  const variant = p.variant ? settings.categories[p.category]?.variants.find((v) => v.id === p.variant)?.name ?? 'wariant usunięty' : null
  return `${categoryName(rd, p.category)}${variant ? ` – ${variant}` : ''}: koszt bloku (${countLabel(p.days, 'dzień', 'dni', 'dni')}, ${durationLabel(p.hours * 60)})`
}

/** „głowa 2 → 3 · emocje 1 · bodźce 0 → 1 · ciało 0” */
export function costLine(p: CostProposal): string {
  return POOLS.map(([k, name]) => (p.from[k] === p.to[k] ? `${name} ${p.from[k]}` : `${name} ${p.from[k]} → ${p.to[k]}`)).join(' · ')
}

/** A number of days of the felt counts: whole, or with the half of a day only the default gave (D934) – „2,5”. */
const days = (n: number): string => formatNumber(n, Number.isInteger(n) ? 0 : 1)

/**
 * The felt cost of a category from the ritual (D319 – by category: beside a variant's proposal it says so), or null – none given. Days only the
 * close's default „jak zwykle” gave count half (D932, D934): said with how many there were.
 */
export function feltLine(felt: FeltCounts, category: string, ofVariant = false): string | null {
  const f = felt[category]
  if (!f || f.lighter + f.usual + f.heavier === 0) return null
  const half = f.byDefault ? ` (${countLabel(f.byDefault, 'dzień', 'dni', 'dni')} tylko domyślnie – ${f.byDefault === 1 ? 'liczony' : 'liczone'} w połowie)` : ''
  return `odczuwany w rytuale${ofVariant ? ' (cała kategoria)' : ''}: lżej ${days(f.lighter)} · jak zwykle ${days(f.usual)} · ciężej ${days(f.heavier)}${half}`
}
