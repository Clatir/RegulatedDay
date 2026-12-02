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
  /**
   * A form not saved yet (a new block, a new subcategory): the event's numbers go back to the form (`onPick`), the others are written. `sourceKey` – the
   * item the form edits (✎ of a subcategory, a variant, a routine; „Koszt…” of the tree), null – a new thing. Added (K3, r1): `base` – a new block's
   * source (what it costs as until changed; T3579); `variantsOf` – the subcategory (`c:<id>`) whose list of variants the form's save writes (a new
   * variant; a variant's ✎ has it from `sourceKey`) – its variants are left out of the window's save (T3575).
   */
  | { kind: 'form'; name: string; costs: Costs; sourceKey: string | null; typicalMin: number; base?: string | null; variantsOf?: string | null }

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
 * and gives its group. A form (T3579, r1): the item it edits (`sourceKey`) gives its kind, group and origin – never „unset” (the form gives it numbers of
 * its own) and no base (its row never says „jak podkategoria”); a new thing – 'manual'; a new block with a source (`base`) – 'unset' with that base.
 */
export function targetRow(target: OnScaleTarget, items: readonly WizardItem[]): WizardItem {
  if (target.kind === 'item') {
    const it = items.find((x) => x.key === target.key)
    if (it) return it
    return { key: target.key, kind: kindOfKey(target.key), name: '', groupId: '', groupName: '', parentKey: null, typicalMin: DEFAULT_TYPICAL_MIN, typicalDefault: true, current: NO_COSTS, origin: 'unset' }
  }
  const row = (src: WizardItem | undefined, key: string | null | undefined): Omit<WizardItem, 'origin'> => ({
    key: onScaleKey(target),
    kind: src?.kind ?? kindOfKey(key),
    name: target.name,
    groupId: src?.groupId ?? '',
    groupName: src?.groupName ?? '',
    parentKey: null,
    typicalMin: target.typicalMin,
    typicalDefault: false,
    current: { ...target.costs }
  })
  if (target.kind === 'block') {
    const src = items.find((x) => x.key === target.sourceKey)
    return { ...row(src, target.sourceKey), origin: target.own ? 'manual' : 'unset', baseKey: target.sourceKey }
  }
  if (target.sourceKey) {
    const edited = items.find((x) => x.key === target.sourceKey)
    return { ...row(edited, target.sourceKey), origin: edited && edited.origin !== 'unset' ? edited.origin : 'manual' }
  }
  if (!target.base) return { ...row(undefined, null), origin: 'manual' }
  const base = items.find((x) => x.key === target.base)
  return { ...row(base, target.base), origin: 'unset', baseKey: target.base }
}

/** The subcategory (`c:<id>`) of a variant's key (`v:<id>/<variant>`); null – not a variant's. */
const parentOf = (key: string | null | undefined): string | null => {
  if (!key?.startsWith('v:')) return null
  const at = key.indexOf('/', 2)
  return at < 0 ? null : `c:${key.slice(2, at)}`
}

/**
 * T3575 (r1): the items the window leaves out – of its list (`otherItems` of the screen) and of its save: the item the target stands for (an item; the
 * item a form edits; a block's source – chosen below the list, never set twice), and what the window's save from the bar's date would lay over a form's
 * own save from today: a form that writes a subcategory's list of variants (a variant's ✎, a new variant – `variantsOf`) – every variant of it (the list
 * is written whole); a subcategory's form – every item following it without costs of its own (variants, routines – T3604; the window would copy its
 * numbers of before into them, T3481).
 */
export function excludedKeys(target: OnScaleTarget, items: readonly WizardItem[]): Set<string> {
  if (target.kind === 'item') return new Set([target.key])
  if (target.kind === 'block') return new Set([target.sourceKey])
  const out = new Set<string>()
  if (target.sourceKey) out.add(target.sourceKey)
  const list = target.variantsOf ?? parentOf(target.sourceKey)
  if (list) for (const it of items) if (it.kind === 'variant' && it.parentKey === list) out.add(it.key)
  // T3604 (r2): a subcategory's form – every item that follows it without costs of its own (its variants; the routines of a subcategory of the kind „rutyna”).
  if (target.sourceKey?.startsWith('c:')) for (const it of items) if (it.origin === 'unset' && it.baseKey === target.sourceKey) out.add(it.key)
  return out
}

/** What one save does (K3): the draft of the list's numbers, the rows it makes, the block's own numbers, the target's four numbers after it. */
export interface OnScalePlan {
  /** The configurator's draft of the list (no patterns, no „Zostaw”): the others, with the target's numbers where they go. */
  draft: WizardDraft
  /** `summaryRows` of the list with the draft – a row `writes` is saved. */
  rows: SummaryRow[]
  /**
   * A block with `'block'` whose numbers change: the pools moved (T3577, r1 – laid in the save's turn over the cost the block has then, never over the
   * numbers of the window's opening, T517); null – nothing of the block's own.
   */
  block: Partial<Record<Pool, number>> | null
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
 * numbers are its row (`self`), a block's with `'source'` its source's row, with `'block'` its own pools moved (`block`); a form writes nothing.
 * r1: the items `excludedKeys` leaves out never count from `others` (T3575); a pool of `self` at the target's number now is no change for a block – it
 * writes nothing, to the source neither (T3578); r2: an item's `self` goes whole to its row (T3603 – the configurator's rules decide what changes).
 */
export function onScalePlan(target: OnScaleTarget, items: readonly WizardItem[], values: OnScaleValues, choice: BlockChoice = 'block'): OnScalePlan {
  const row = targetRow(target, items)
  const moved = Object.fromEntries(Object.entries(setPools(values.self)).filter(([p, v]) => v !== row.current[p as Pool])) as Partial<Record<Pool, number>>
  const self = Object.fromEntries(POOLS.map((p) => [p, moved[p] ?? row.current[p]])) as unknown as Costs
  const selfChanged = Object.keys(moved).length > 0
  const out = excludedKeys(target, items)
  const list: Array<[string, Partial<Record<Pool, number>>]> = []
  for (const [key, v] of Object.entries(values.others)) {
    if (out.has(key)) continue
    const pools = setPools(v)
    if (Object.keys(pools).length) list.push([key, pools])
  }
  // T3603 (r2): an item's numbers whole – `summaryRows` drops a pool that changes nothing, and keeps one left at its number while its base moves (T3536).
  const set = setPools(values.self)
  if (target.kind === 'item' && Object.keys(set).length) list.push([target.key, set])
  if (target.kind === 'block' && choice === 'source' && selfChanged) list.push([target.sourceKey, moved])
  // `Object.fromEntries`: an item key such as „__proto__” stays a key (as `draftFrom`).
  const patterns = Object.fromEntries(POOLS.map((p) => [p, { light: null, heavy: null, regen: null }])) as WizardDraft['patterns']
  const draft: WizardDraft = { v: 1, begun: '', step: 0, scale: DEFAULT_SCALE, patterns, values: Object.fromEntries(list), choices: {}, unticked: [] }
  const block = target.kind === 'block' && choice === 'block' && selfChanged ? moved : null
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
