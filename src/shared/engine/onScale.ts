/**
 * „Pokaż na skali” (1.46.0, D734 p. 1, D735 p. 3; T3560–): one event on the scale of the others – the configurator for one event. The event on top,
 * under it the other events of the pool (tabs G·E·B·C) with the sliders of the configurator (D727); ONE save „Zapisz N wydarzeń · Cofnij”. A block
 * (of a day, a template, a series): its own numbers go – at the save's choice – to „tylko ten blok” (its own cost) or to its source (subcategory /
 * variant / routine, every block of it without its own cost).
 *
 * CONTRACT (written first by the coordinator, T3560): the screens build on these; the implementer may add, never rename or drop without telling.
 *
 * The plan (K3, T3562–T3564): the others are a draft of the configurator (`summaryRows` – the same rules: T3481 the unset pools of an item without
 * costs of its own from its base, T3536 an item left at its base's number writes nothing); the target – an item: its row of the draft is `self` (its
 * row among the others never counts); a block with `'source'`: `self` laid over its source's row; a block with `'block'`: its own four numbers; a form:
 * nothing written (the dialog gives `self` to the form).
 */
import { COST_MAX, COST_MIN } from '../model/blockCosts'
import { POOLS, type Costs, type Pool } from '../model/categories'
import { DEFAULT_SCALE, DEFAULT_TYPICAL_MIN, summaryRows, type ItemKind, type SummaryRow, type WizardDraft, type WizardItem } from './costWizard'

/** What the dialog was opened from. */
export type OnScaleTarget =
  | { kind: 'item'; key: string }
  | {
      kind: 'block'
      /** Where the block lies: a day's file, a template's version, a series. */
      where: 'day' | 'template' | 'series'
      /** The day (`where: 'day'`), the template's id / the series' id otherwise. */
      ref: string
      /** The template's version date (`where: 'template'`); null otherwise. */
      version: string | null
      blockId: string
      name: string
      /** The item key the block takes its cost from (variant, else subcategory; the routine's when it has a routine with costs). */
      sourceKey: string
      /** The block's costs now, and whether they are its own. */
      costs: Costs
      own: boolean
      typicalMin: number
    }
  /** A form not saved yet (a new block, a new subcategory): the event's numbers go back to the form (`onPick`), the others are written. */
  | { kind: 'form'; name: string; costs: Costs; sourceKey: string | null; typicalMin: number }

/** D734: where a block's own numbers go. */
export type BlockChoice = 'block' | 'source'

/** The numbers of the dialog: the target's (`self`), the others' (item key → pool → number) – as the configurator's draft values. */
export interface OnScaleValues {
  self: Partial<Record<Pool, number>>
  others: Record<string, Partial<Record<Pool, number>>>
}

/**
 * The key of the target's row (K3): an item – its key; a block – `b:<where>:<ref>:<version>:<block>`, a form – `f:` (never a key of an item –
 * `c:` / `v:` / `r:`: the row on top is never one of the list's).
 */
export function onScaleKey(target: OnScaleTarget): string {
  if (target.kind === 'item') return target.key
  if (target.kind === 'form') return 'f:'
  return `b:${target.where}:${target.ref}:${target.version ?? ''}:${target.blockId}`
}

/** The kind of an item by its key (`c:` / `v:` / `r:`); none – a subcategory. */
const kindOfKey = (key: string | null | undefined): ItemKind => (key?.startsWith('v:') ? 'variant' : key?.startsWith('r:') ? 'routine' : 'category')

const NO_COSTS: Costs = Object.freeze({ head: 0, emotions: 0, senses: 0, body: 0 })

/**
 * The target's row as the list shows it on top (name, typical length, current costs); for an item – the item of the list (one not on it – a row of its
 * key with no costs: the list is what the screen counts from). A block: `origin` 'manual' with its own costs, else 'unset'; its source is its `baseKey`
 * and gives its group. A form: 'unset' with a source (a new block – it costs as its subcategory until changed), 'manual' without one.
 */
export function targetRow(target: OnScaleTarget, items: readonly WizardItem[]): WizardItem {
  if (target.kind === 'item') {
    const it = items.find((x) => x.key === target.key)
    if (it) return it
    return { key: target.key, kind: kindOfKey(target.key), name: '', groupId: '', groupName: '', parentKey: null, typicalMin: DEFAULT_TYPICAL_MIN, typicalDefault: true, current: NO_COSTS, origin: 'unset' }
  }
  const sourceKey = target.sourceKey
  const src = sourceKey ? items.find((x) => x.key === sourceKey) : undefined
  return {
    key: onScaleKey(target),
    kind: src?.kind ?? kindOfKey(sourceKey),
    name: target.name,
    groupId: src?.groupId ?? '',
    groupName: src?.groupName ?? '',
    parentKey: null,
    typicalMin: target.typicalMin,
    typicalDefault: false,
    current: { ...target.costs },
    origin: target.kind === 'block' ? (target.own ? 'manual' : 'unset') : sourceKey ? 'unset' : 'manual',
    ...(sourceKey ? { baseKey: sourceKey } : {})
  }
}

/** What one save does (K3): the draft of the list's numbers, the rows it makes, the block's own costs, the target's four numbers after it. */
export interface OnScalePlan {
  /** The configurator's draft of the list (no patterns, no „Zostaw”): the others, with the target's numbers where they go. */
  draft: WizardDraft
  /** `summaryRows` of the list with the draft – a row `writes` is saved. */
  rows: SummaryRow[]
  /** A block with `'block'` whose numbers change: its own costs (four numbers); null – nothing of the block's own. */
  block: Costs | null
  /** The target's four numbers after the dialog (the pools not set – as now): what a form gets back. */
  self: Costs
  /** `self` differs from the target's costs now. */
  selfChanged: boolean
}

const inCost = (v: number): number => Math.max(COST_MIN, Math.min(COST_MAX, Math.round(v)))

/** The set pools of `v` as whole numbers in the range (a pool not set, not a finite number – left out). */
function setPools(v: Partial<Record<Pool, number>> | undefined): Partial<Record<Pool, number>> {
  const out: Partial<Record<Pool, number>> = {}
  for (const p of POOLS) {
    const x = v?.[p]
    if (typeof x === 'number' && Number.isFinite(x)) out[p] = inCost(x)
  }
  return out
}

/**
 * The plan of one save (K3, T3562): the rows of the list as the configurator makes them (`summaryRows` – T3481, T3536), the target's part: an item's
 * numbers are its row (`self`; its row among `others` never counts), a block's with `'source'` laid over its source's row, with `'block'` its own four
 * numbers (`block`, only when they differ from its costs now); a form writes nothing.
 */
export function onScalePlan(target: OnScaleTarget, items: readonly WizardItem[], values: OnScaleValues, choice: BlockChoice = 'block'): OnScalePlan {
  const row = targetRow(target, items)
  const own = setPools(values.self)
  const self = Object.fromEntries(POOLS.map((p) => [p, own[p] ?? row.current[p]])) as unknown as Costs
  const selfChanged = POOLS.some((p) => self[p] !== row.current[p])
  const list: Record<string, Partial<Record<Pool, number>>> = {}
  for (const [key, v] of Object.entries(values.others)) {
    if (target.kind === 'item' && key === target.key) continue
    const pools = setPools(v)
    if (Object.keys(pools).length) list[key] = pools
  }
  if (target.kind === 'item' && Object.keys(own).length) list[target.key] = own
  if (target.kind === 'block' && choice === 'source' && Object.keys(own).length) list[target.sourceKey] = { ...list[target.sourceKey], ...own }
  // `Object.fromEntries`: an item key such as „__proto__” stays a key (as `draftFrom`).
  const draft: WizardDraft = { v: 1, begun: '', step: 0, scale: DEFAULT_SCALE, patterns: Object.fromEntries(POOLS.map((p) => [p, { light: null, heavy: null, regen: null }])) as WizardDraft['patterns'], values: Object.fromEntries(Object.entries(list)), choices: {}, unticked: [] }
  const block = target.kind === 'block' && choice === 'block' && selfChanged ? self : null
  return { draft, rows: summaryRows(items, draft), block, self, selfChanged }
}

/**
 * How many events a save writes (the button „Zapisz N wydarzeń”): the target when its numbers differ, plus every other with a change. Added (K3):
 * `choice` – a block's numbers to its source count once with it (default `'block'`); a form whose numbers change counts (they go back to it).
 */
export function onScaleCount(target: OnScaleTarget, items: readonly WizardItem[], values: OnScaleValues, choice: BlockChoice = 'block'): number {
  const p = onScalePlan(target, items, values, choice)
  const own = (p.block ? 1 : 0) + (target.kind === 'form' && p.selfChanged ? 1 : 0)
  return p.rows.filter((r) => r.writes).length + own
}
