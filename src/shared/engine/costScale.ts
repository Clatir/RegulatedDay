/**
 * „Przelicz koszty ×N” (D566, D567): every stored cost per hour of the chosen pools and kinds multiplied by N (0,5–3 by 0,25, or your own
 * – `parseScaleFactor`, T2431), each pool
 * rounded half away from zero (1,5 → 2, −1,5 → −2) and clipped to −100…100 (D568) – the stored values change, the engine knows no factor. What it
 * touches: the subcategories' and the variants' own costs of the settings in force from the change's date (one dated change of rd.json); the
 * routines' costs (a routine has one cost without dates – changed at once); the own costs of blocks of the days' files from the change's date
 * (never a day gone by, never a block begun, taken off or passed – `ScaleDay.keep`), of the templates and of the series – a version from that
 * date (a later version too where its block still has the cost of the version in force then; a block new in it – its own). A plan lists every
 * change („przed → po”), the clipped pools marked; nothing that stays the same. „Cofnij” (`costScaleUndo`) takes back only what still stands
 * as the change left it. Pure – the window reads the records and the days and writes what the plan says (`features/settings/costScale.ts`).
 */
import { blockName, type Names } from '../blockName'
import { COST_MAX, COST_MIN, sameCosts } from '../model/blockCosts'
import { POOLS, type Costs, type Pool, type Variant } from '../model/categories'
import { categoryName } from '../model/rd'
import { plDayMonth } from '../format'
import { deepEqual } from '../data/merge'
import { costSteps, templateCostsOn, templateVersionOn, versionCopy, withOwnTemplateCosts, type CostsFrom, type PlanBlock, type Template, type TemplateVersion } from '../model/plan'
import { addDays } from '../time/zone'
import type { Routine } from '../model/routines'
import { seriesVersionOn, type Series, type SeriesPlan, type SeriesVersion } from '../model/series'
import type { RulesSettings } from '../model/settings'

/** The factors offered (D567 p.3): 0,5–3 by 0,25. */
export const COST_SCALE_FACTORS: readonly number[] = Array.from({ length: 11 }, (_, i) => 0.5 + i * 0.25)
/** The factor by default (D566). */
export const DEFAULT_SCALE = 2

/**
 * A factor of your own as typed (T2431): a positive number with a decimal comma or point („1,3” = 1.3); spaces around it and a leading
 * „×” / „x” are fine. Anything else (empty, 0, negative, a letter, two commas, an exponent, too long to be finite) – null.
 */
export function parseScaleFactor(text: string): number | null {
  const t = text.trim().replace(/^[×xX]\s*/, '').replace(',', '.')
  if (!/^(\d+(\.\d+)?|\.\d+)$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** „×1,5” – a Polish decimal comma; never an exponent (×0,0000001, not ×1e-7 – T2431). */
export const scaleLabel = (n: number): string => `×${n.toLocaleString('pl-PL', { maximumSignificantDigits: 15, useGrouping: false })}`

/** What the change may touch (D566): subcategories, variants, routines, the own costs of blocks (days and series), templates. */
export type ScaleScope = 'categories' | 'variants' | 'routines' | 'blocks' | 'templates'
export const SCALE_SCOPES: readonly ScaleScope[] = ['categories', 'variants', 'routines', 'blocks', 'templates']

/** Rounded half away from zero (never −0). */
export const roundHalfAway = (v: number): number => {
  const r = Math.sign(v) * Math.round(Math.abs(v))
  return r === 0 ? 0 : r
}

/**
 * The factor as an exact decimal (`digits` / 10^`scale`): the shortest text of the number (`String(n)` – what was typed, „1,3” → 1.3, or a
 * list factor), so no floating noise of the product decides a half (T2440: with costs up to ±100, 100 × 0,145 was 14.499… → 14). A factor
 * typed with more than ~15 significant digits is the nearest double first (`parseScaleFactor` – `Number`), as everywhere else.
 */
function exactFactor(n: number): { digits: bigint; scale: number } {
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(Math.abs(n)))
  if (!m) throw new Error(`scaleCost: not a factor ${n}`)
  const frac = m[2] ?? ''
  let digits = BigInt(m[1]! + frac)
  let scale = frac.length - Number(m[3] ?? 0)
  if (scale < 0) {
    digits *= 10n ** BigInt(-scale)
    scale = 0
  }
  return { digits: n < 0 ? -digits : digits, scale }
}

/**
 * One pool's cost × n: the exact product (`exactFactor`) rounded half away from zero, clipped to `COST_MIN`…`COST_MAX` (−100…100, D568;
 * `clipped` – it would have gone past). `v` is a whole cost; `n` a finite factor.
 */
export function scaleCost(v: number, n: number): { value: number; clipped: boolean } {
  // The floating product decides when it is far from a half and from the range's ends: within ±(COST_MAX + 1) its error is below 1e-13,
  // so a fraction more than 1e-6 from ½ rounds as the exact one; past the range only its sign counts. Near a half – the exact product.
  const f = v * n
  if (Number.isFinite(f) && Math.abs(f) > COST_MAX + 1) return { value: f < 0 ? COST_MIN : COST_MAX, clipped: true }
  if (Number.isFinite(f) && Math.abs((Math.abs(f) % 1) - 0.5) > 1e-6) {
    const r = roundHalfAway(f)
    const value = Math.max(COST_MIN, Math.min(COST_MAX, r))
    return { value, clipped: value !== r }
  }
  const { digits, scale } = exactFactor(n)
  const q = BigInt(v) * digits
  const d = 10n ** BigInt(scale)
  const a = q < 0n ? -q : q
  // Half away from zero: ⌊|q| / d + ½⌋ with the sign of q.
  const abs = (2n * a + d) / (2n * d)
  const r = q < 0n ? -abs : abs
  const value = r < BigInt(COST_MIN) ? COST_MIN : r > BigInt(COST_MAX) ? COST_MAX : Number(r)
  return { value, clipped: BigInt(value) !== r }
}

/** The costs with the chosen pools × n (the others as they are); `clipped` – the pools that went past the range (±100). */
export function scaleCosts(c: Costs, n: number, pools: readonly Pool[]): { costs: Costs; clipped: Pool[] } {
  const out = { ...c }
  const clipped: Pool[] = []
  for (const p of POOLS) {
    if (!pools.includes(p)) continue
    const s = scaleCost(c[p], n)
    out[p] = s.value
    if (s.clipped) clipped.push(p)
  }
  return { costs: out, clipped }
}

export interface ScaleOptions {
  n: number
  pools: readonly Pool[]
  scope: readonly ScaleScope[]
}

/** A day as the change sees it: its blocks with their own costs (a file's; today – its plan) and those it never touches (begun, taken off, passed). */
export interface ScaleDay {
  date: string
  blocks: readonly PlanBlock[]
  keep?: ReadonlySet<string>
}

export interface ScaleInput {
  /** The settings in force from the change's date (and instant, „od dziś”). */
  settings: RulesSettings
  names: Names
  routines: readonly Routine[]
  templates: readonly Template[]
  series: readonly SeriesPlan[]
  days: readonly ScaleDay[]
  from: string
  today: string
}

export type ScaleKind = 'category' | 'variant' | 'routine' | 'day' | 'template' | 'series'

/**
 * One change of the plan: what (`kind`; `id` – the category, routine, template, series or the day's block; `sub` – the variant, the
 * template's block; `date` – the day, the version's date), its name, the costs before and after, the pools that changed and those clipped.
 */
export interface ScaleItem {
  kind: ScaleKind
  key: string
  id: string
  sub?: string
  date?: string
  name: string
  /** A template's block: the step of its cost from dates (D640) before this day – its cost, not the block's own from the last step. */
  until?: string
  /**
   * A template's block (D640): its own cost and steps of cost from dates before the change (`was`) and as the change wrote them (`wrote`) – „Cofnij”
   * puts `was` back only while the block is exactly `wrote` (a later change of it, „Też w szablonie” too, keeps it whole); the same on every item of it.
   */
  block?: { was: BlockCost; wrote: BlockCost }
  before: Costs
  after: Costs
  pools: Pool[]
  clipped: Pool[]
}

/** A template's block's own cost and its steps of cost from dates (D640; none – no field). */
export interface BlockCost {
  costs: Costs | null
  costsFrom?: CostsFrom
}

/** What to write: the patch of the dated settings (null – none), the routines' costs, the templates and series whole, the days' blocks. */
export interface ScaleWrite {
  settingsPatch: Record<string, unknown> | null
  routines: Array<{ id: string; costs: Costs }>
  templates: Template[]
  series: Series[]
  days: Array<{ date: string; block: PlanBlock; costs: Costs }>
}

export interface ScalePlan {
  items: ScaleItem[]
  write: ScaleWrite
}

const emptyWrite = (): ScaleWrite => ({ settingsPatch: null, routines: [], templates: [], series: [], days: [] })

/** An item for `before` scaled; null – nothing changes. */
function itemOf(o: Omit<ScaleItem, 'before' | 'after' | 'pools' | 'clipped'>, before: Costs, opts: ScaleOptions): ScaleItem | null {
  const { costs, clipped } = scaleCosts(before, opts.n, opts.pools)
  if (sameCosts(before, costs)) return null
  return { ...o, before, after: costs, pools: POOLS.filter((p) => before[p] !== costs[p]), clipped }
}

type Nameable = Pick<PlanBlock, 'categoryId' | 'variantId' | 'routine' | 'name'> & Partial<Pick<PlanBlock, 'origin' | 'sourceId' | 'requests' | 'note' | 'task'>>
/** The name of a block (its own name, task, routine, variant or category – never an id). */
const nameOf = (b: Nameable, names: Names): string => blockName({ requests: [], note: '', ...b }, names)

/** A variant as the list of a change writes it (as `variantsPatch`): only the fields it has. */
const variantEntry = (v: Variant): Variant => ({ id: v.id, name: v.name, ...(v.place ? { place: v.place } : {}), ...(v.costs ? { costs: { ...v.costs } } : {}), ...(v.archived ? { archived: true } : {}) })

/** The patch of the dated settings: a category's costs; its variants – the list whole, from the settings given (T517: those of the save's turn). */
function settingsPatchOf(s: RulesSettings, costs: ReadonlyMap<string, Costs>, variants: ReadonlyMap<string, ReadonlyMap<string, Costs>>): Record<string, unknown> | null {
  const cats: Record<string, Record<string, unknown>> = {}
  for (const [id, c] of costs) cats[id] = { costs: c }
  for (const [id, by] of variants) {
    const list = s.categories[id]?.variants ?? []
    cats[id] = { ...cats[id], variants: list.map((v) => variantEntry(by.has(v.id) ? { ...v, costs: by.get(v.id)! } : v)) }
  }
  return Object.keys(cats).length ? { categories: cats } : null
}

/** The subcategories' and variants' items and the patch of the dated settings. */
function settingsItems(i: ScaleInput, opts: ScaleOptions, items: ScaleItem[]): Record<string, unknown> | null {
  const costs = new Map<string, Costs>()
  const variants = new Map<string, Map<string, Costs>>()
  for (const [id, rules] of Object.entries(i.settings.categories)) {
    const cat = categoryName(i.names.rd, id)
    if (opts.scope.includes('categories')) {
      const it = itemOf({ kind: 'category', key: `category:${id}`, id, name: cat }, rules.costs, opts)
      if (it) {
        items.push(it)
        costs.set(id, it.after)
      }
    }
    if (!opts.scope.includes('variants')) continue
    for (const v of rules.variants) {
      if (!v.costs) continue
      const it = itemOf({ kind: 'variant', key: `variant:${id}:${v.id}`, id, sub: v.id, name: `${cat} · ${v.name}` }, v.costs, opts)
      if (!it) continue
      items.push(it)
      variants.set(id, (variants.get(id) ?? new Map<string, Costs>()).set(v.id, it.after))
    }
  }
  return settingsPatchOf(i.settings, costs, variants)
}


/** How a record of versions (a template, a series) is read and changed: its blocks with their own costs, the version with some changed, an item. */
interface Versioned<V> {
  blocks: (v: V) => ReadonlyArray<{ id: string; costs: Costs | null }>
  withCosts: (v: V, by: ReadonlyMap<string, Costs>) => V
  item: (v: V, id: string, before: Costs) => ScaleItem | null
  /** The version in force at the change's date as a new version from it (left out – the same with that date). */
  copy?: (v: V, from: string) => V
  /** A later version's entry: the cost the version in force at the change's date has there (undefined – none: new); left out – by the entry's id. */
  baseCost?: (v: V, id: string) => Costs | null | undefined
}

/**
 * The versions with the own costs scaled from `from` (as `templateWithTimes` of the calibration): the version in force then – every block, as
 * a new version of that date (its own of that date replaced); a later one – a block that still has the cost it had in force at `from`, or one
 * new in it (one changed by hand keeps its cost). Null – nothing changes (no new version is made).
 */
function versionsFrom<V extends { from: string }>(versions: readonly V[], base: V | null, from: string, how: Versioned<V>, items: ScaleItem[]): V[] | null {
  let changed = false
  const scaled = (v: V, takes: (id: string, c: Costs) => boolean): V => {
    const by = new Map<string, Costs>()
    for (const b of how.blocks(v)) {
      if (!b.costs || !takes(b.id, b.costs)) continue
      const it = how.item(v, b.id, b.costs)
      if (!it) continue
      items.push(it)
      by.set(b.id, it.after)
    }
    if (!by.size) return v
    changed = true
    return how.withCosts(v, by)
  }
  const old = new Map(base ? how.blocks(base).map((b) => [b.id, b.costs]) : [])
  const first = base ? scaled(how.copy ? how.copy(base, from) : { ...base, from }, () => true) : null
  const was = (v: V, id: string): Costs | null | undefined => (how.baseCost ? how.baseCost(v, id) : old.has(id) ? old.get(id)! : undefined)
  const later = versions.filter((v) => v.from > from).map((v) =>
    scaled(v, (id, c) => {
      const o = was(v, id)
      return o === undefined || (o != null && sameCosts(o, c))
    })
  )
  if (!changed) return null
  return [...versions.filter((v) => v.from < from), ...(first ? [first] : []), ...later]
}

/** A step of a template block's cost from dates (D640) as an entry of `versionsFrom`: the block's id and the step's day. */
const stepKey = (id: string, until: string): string => `${id}|${until}`

/**
 * The templates' blocks: each block's own cost and – D640 – the cost of each step of it from dates that reaches the version's days, scaled alike, so the
 * steps stay as they were, only scaled (a block with no own cost but a step with one – that step).
 */
function templateOf(t: Template, i: ScaleInput, opts: ScaleOptions, items: ScaleItem[]): Template | null {
  // The entries by their keys: a block's (its id) and its steps' (`stepKey`).
  const of = new Map<string, { id: string; until?: string }>()
  const entry = (id: string, until: string | null, costs: Costs | null) => {
    const key = until ? stepKey(id, until) : id
    of.set(key, until ? { id, until } : { id })
    return { id: key, costs }
  }
  const base = templateVersionOn(t, i.from)
  /** The first day of an entry's period in its version: of a step – the day the one before it ends (the version's start); of the block's own – the last step's. */
  const periodStart = (b: PlanBlock, v: TemplateVersion, until?: string): string => {
    const steps = costSteps(b, v.from)
    const k = until ? steps.findIndex((s) => s.until === until) : steps.length
    return k > 0 ? steps[k - 1]!.until : v.from
  }
  /** Some day of an entry's period has the block (D1119, T6661): a cost of days it is not in – put in later, taken out by then – is none to change. */
  const has = (b: PlanBlock, v: TemplateVersion, until?: string): boolean => (b.until == null || periodStart(b, v, until) < b.until) && (b.since == null || until == null || b.since < until)
  const start = items.length
  const versions = versionsFrom<TemplateVersion>(
    t.versions,
    base,
    i.from,
    {
      blocks: (v) => v.blocks.flatMap((b) => [...(has(b, v) ? [entry(b.id, null, b.costs)] : []), ...costSteps(b, v.from).flatMap((s) => (has(b, v, s.until) ? [entry(b.id, s.until, s.costs)] : []))]),
      // D640, `versionCopy`: a new version without the steps that end by its date.
      copy: versionCopy,
      // D567: an entry of a later version is scaled when its period still costs what the version in force at the date costs then (one by hand stays).
      baseCost: (v, key) => {
        const { id, until } = of.get(key) ?? { id: key }
        const was = base?.blocks.find((x) => x.id === id)
        const b = v.blocks.find((x) => x.id === id)
        return was && b ? templateCostsOn(was, periodStart(b, v, until)) : undefined
      },
      // The steps as they are – scaled, never joined nor dropped (a rounding may make two alike): „Cofnij” puts the block's back whole (`split`).
      withCosts: (v, by) => ({
        ...v,
        blocks: v.blocks.map((b) => {
          const reach = new Set(costSteps(b, v.from).map((s) => s.until))
          const scaled = (until: string) => (reach.has(until) ? by.get(stepKey(b.id, until)) : undefined)
          const held = costSteps(b).length > 0
          if (!by.has(b.id) && !(held && b.costsFrom!.steps.some((s) => scaled(s.until)))) return b
          const costs = by.get(b.id) ?? b.costs
          if (!held) return withOwnTemplateCosts(b, costs)
          return { ...b, costs, costsFrom: { steps: b.costsFrom!.steps.map((s) => ({ until: s.until, costs: scaled(s.until) ?? s.costs })), after: costs } }
        })
      }),
      item: (v, key, before) => {
        const { id, until } = of.get(key) ?? { id: key }
        const b = v.blocks.find((x) => x.id === id)!
        const name = `${t.name} · ${nameOf(b, i.names)}${until ? ` (do ${plDayMonth(addDays(until, -1))})` : ''}`
        const was: BlockCost = { costs: b.costs, ...(b.costsFrom ? { costsFrom: b.costsFrom } : {}) }
        return itemOf({ kind: 'template', key: `template:${t.id}:${v.from}:${id}${until ? `:${until}` : ''}`, id: t.id, sub: id, ...(until ? { until } : {}), block: { was, wrote: was }, date: v.from, name }, before, opts)
      }
    },
    items
  )
  // What the change wrote to each block it touched – „Cofnij” goes back only from exactly that.
  for (const it of items.slice(start)) {
    const b = versions?.find((v) => v.from === it.date)?.blocks.find((x) => x.id === it.sub)
    if (it.block && b) it.block = { was: it.block.was, wrote: { costs: b.costs, ...(b.costsFrom ? { costsFrom: b.costsFrom } : {}) } }
  }
  return versions ? { ...t, versions } : null
}

/** A series not ended before the change's date: a version from that date (from its start when it starts later). */
function seriesOf(p: SeriesPlan, i: ScaleInput, opts: ScaleOptions, items: ScaleItem[]): Series | null {
  const s = p.series
  if (p.last != null && p.last < i.from) return null
  const at = i.from < s.start ? s.start : i.from
  const versions = versionsFrom<SeriesVersion>(
    s.versions,
    seriesVersionOn(s, at),
    at,
    {
      blocks: (v) => [{ id: 'block', costs: v.block.costs }],
      withCosts: (v, by) => ({ ...v, block: { ...v.block, costs: by.get('block') ?? v.block.costs } }),
      item: (v, _id, before) => itemOf({ kind: 'series', key: `series:${s.id}:${v.from}`, id: s.id, date: v.from, name: nameOf({ ...v.block, origin: 'series', sourceId: s.root }, i.names) }, before, opts)
    },
    items
  )
  return versions ? { ...s, versions } : null
}

/** What the change does (D566, D567): every item that changes, and what to write. */
export function costScalePlan(i: ScaleInput, opts: ScaleOptions): ScalePlan {
  const items: ScaleItem[] = []
  const write = emptyWrite()
  write.settingsPatch = settingsItems(i, opts, items)
  if (opts.scope.includes('routines'))
    for (const r of i.routines) {
      const it = r.costs ? itemOf({ kind: 'routine', key: `routine:${r.id}`, id: r.id, name: r.name }, r.costs, opts) : null
      if (!it) continue
      items.push(it)
      write.routines.push({ id: r.id, costs: it.after })
    }
  if (opts.scope.includes('blocks')) {
    for (const d of i.days) {
      // Never a day gone by (a frozen one among them), never one before the change's date.
      if (d.date < i.from || d.date < i.today) continue
      for (const b of d.blocks) {
        if (!b.costs || d.keep?.has(b.id)) continue
        const it = itemOf({ kind: 'day', key: `day:${d.date}:${b.id}`, id: b.id, date: d.date, name: nameOf(b, i.names) }, b.costs, opts)
        if (!it) continue
        items.push(it)
        write.days.push({ date: d.date, block: b, costs: it.after })
      }
    }
    for (const p of i.series) {
      const s = seriesOf(p, i, opts, items)
      if (s) write.series.push(s)
    }
  }
  if (opts.scope.includes('templates'))
    for (const t of i.templates) {
      const next = t.archived ? null : templateOf(t, i, opts, items)
      if (next) write.templates.push(next)
    }
  return { items, write }
}


/** The records as they are when „Cofnij” comes (the settings in force from the change's date and instant; the series' records). */
export type UndoInput = Pick<ScaleInput, 'settings' | 'routines' | 'templates' | 'days'> & { series: readonly Series[] }

/** What „Cofnij” writes, what it takes back and what it leaves (changed since – D567 p.4). */
export interface ScaleUndo {
  write: ScaleWrite
  restored: ScaleItem[]
  kept: ScaleItem[]
}

/** „Cofnij”: each item back to `before` while it still stands at `after`; the rest stays (`kept`, said by the line). */
export function costScaleUndo(now: UndoInput, items: readonly ScaleItem[]): ScaleUndo {
  const restored: ScaleItem[] = []
  const kept: ScaleItem[] = []
  const write = emptyWrite()
  const take = (it: ScaleItem, current: Costs | null | undefined): boolean => {
    const ok = current != null && sameCosts(current, it.after)
    ;(ok ? restored : kept).push(it)
    return ok
  }
  const costs = new Map<string, Costs>()
  const variants = new Map<string, Map<string, Costs>>()
  const templates = new Map(now.templates.map((t) => [t.id, t]))
  const series = new Map(now.series.map((s) => [s.id, s]))
  const touchedT = new Set<string>()
  const touchedS = new Set<string>()
  // D640: a template's block – its items (its own cost and each step's) judged and put back together, once.
  const blocksDone = new Set<string>()
  for (const it of items) {
    switch (it.kind) {
      case 'category':
        if (take(it, now.settings.categories[it.id]?.costs)) costs.set(it.id, it.before)
        break
      case 'variant':
        if (take(it, now.settings.categories[it.id]?.variants.find((v) => v.id === it.sub)?.costs)) variants.set(it.id, (variants.get(it.id) ?? new Map<string, Costs>()).set(it.sub!, it.before))
        break
      case 'routine':
        if (take(it, now.routines.find((r) => r.id === it.id)?.costs)) write.routines.push({ id: it.id, costs: it.before })
        break
      case 'day': {
        const d = now.days.find((x) => x.date === it.date)
        const b = d && !d.keep?.has(it.id) ? d.blocks.find((x) => x.id === it.id) : undefined
        if (take(it, b?.costs) && b) write.days.push({ date: it.date!, block: b, costs: it.before })
        break
      }
      case 'template': {
        const key = `${it.id}|${it.date}|${it.sub}`
        if (blocksDone.has(key)) break
        blocksDone.add(key)
        const group = items.filter((x) => x.kind === 'template' && x.id === it.id && x.date === it.date && x.sub === it.sub)
        const t = templates.get(it.id)
        const v = t?.versions.find((x) => x.from === it.date)
        const b = v?.blocks.find((x) => x.id === it.sub)
        // D640: the block back only while its own cost and all its steps are exactly what the change wrote – then both as before it, at once.
        const w = it.block
        const stands = !!t && !!v && !!b && !!w && deepEqual(b.costs, w.wrote.costs) && deepEqual(b.costsFrom ?? null, w.wrote.costsFrom ?? null)
        ;(stands ? restored : kept).push(...group)
        if (!stands) break
        const { costsFrom: _scaled, ...rest } = b!
        const back: PlanBlock = { ...rest, costs: w!.was.costs, ...(w!.was.costsFrom ? { costsFrom: w!.was.costsFrom } : {}) }
        templates.set(t!.id, { ...t!, versions: t!.versions.map((x) => (x === v ? { ...v, blocks: v.blocks.map((y) => (y === b ? back : y)) } : x)) })
        touchedT.add(t!.id)
        break
      }
      case 'series': {
        const s = series.get(it.id)
        const v = s?.versions.find((x) => x.from === it.date)
        if (!take(it, v?.block.costs) || !s || !v) break
        series.set(s.id, { ...s, versions: s.versions.map((x) => (x === v ? { ...v, block: { ...v.block, costs: it.before } } : x)) })
        touchedS.add(s.id)
        break
      }
    }
  }
  write.settingsPatch = settingsPatchOf(now.settings, costs, variants)
  write.templates = [...touchedT].map((id) => templates.get(id)!)
  write.series = [...touchedS].map((id) => series.get(id)!)
  return { write, restored, kept }
}

