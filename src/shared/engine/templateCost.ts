/**
 * „Też w szablonie „X”” in the window of a tile's cost (D640): the cost a block of a template has on its day goes to the block of the template's version
 * that makes that day – from that day on (never before today), the days before it as they were. A block of the day is the template's when its id is the
 * one the template gives it (`isOfTemplate` – the day's template or a copy by „Zastosuj szablon w…”); the version – the one in force on the block's day
 * (`versionForDay` of the day the change is from). The version is changed in place, never a new one: a version that starts before that day keeps the
 * cost of its earlier days in the block's steps (`costsFrom`, T2971, read for a day by `templateCostsOn` only). The later versions take the new cost where
 * their block of that id still has the cost the version had (one cost on all their days; one changed by hand stays – the rule of „Przelicz koszty”, D567).
 */
import type { Costs } from '../model/categories'
import { deepEqual } from '../data/merge'
import { costSteps, durationSteps, isSessionEntry, sameOwnCosts, templateBlockIn, templateCostsOn, templateDurationOn, withCostSteps, withDurationSteps, type PlanBlock, type Template, type TemplateVersion } from '../model/plan'
import { isOfTemplate, versionForDay } from './templateApply'

/** The block of a template a day's block is, with its template and the version that makes its day. */
export interface TemplateCostTarget {
  template: Template
  version: TemplateVersion
  block: PlanBlock
}

/**
 * The template's block a block of the day `date` is (D640) – none (no button): not a block of a template (yours, a series' occurrence, a session, a lecture,
 * a class of a „zjazd”, a buffer, a copy of another week), a template archived or not known now, a block its version has no more, a session's entry.
 */
export function tileTemplateOf(templates: readonly Template[], b: Pick<PlanBlock, 'id' | 'origin' | 'sourceId'> | null | undefined, date: string): TemplateCostTarget | null {
  if (!b || b.origin !== 'template' || !b.sourceId) return null
  const template = templates.find((t) => isOfTemplate(b, date, t.id))
  if (!template || template.archived) return null
  const version = versionForDay(template, date)
  const block = version?.blocks.find((x) => x.id === b.sourceId && !isSessionEntry(x) && templateBlockIn(x, date))
  return version && block ? { template, version, block } : null
}

/** Why the cost is not written to the template (after „Nie zapisano: ”). */
export const templateCostGoneText = (name: string): string => `w szablonie „${name}” nie ma już tego bloku.`
export const templateCostArchivedText = (name: string): string => `szablon „${name}” jest w archiwum.`

/**
 * A value of a template's block that can change from dates (D640 – the cost, D649 – the length, D1119 – the place, `templatePermanent.ts`): read, its live steps, the block with it and its steps
 * (one rule of each field – `withCostSteps`, `withDurationSteps`).
 */
export interface BlockField<T> {
  value: (b: PlanBlock) => T
  steps: (b: PlanBlock, from?: string) => Array<{ until: string; value: T }>
  write: (b: PlanBlock, value: T, steps: ReadonlyArray<{ until: string; value: T }>) => PlanBlock
  same: (a: T, b: T) => boolean
  on: (b: PlanBlock, date: string) => T
}

const COSTS: BlockField<Costs | null> = {
  value: (b) => b.costs,
  steps: (b, from) => costSteps(b, from).map((s) => ({ until: s.until, value: s.costs })),
  write: (b, value, steps) => withCostSteps(b, value, steps.map((s) => ({ until: s.until, costs: s.value }))),
  same: sameOwnCosts,
  on: templateCostsOn
}

const LENGTH: BlockField<number> = {
  value: (b) => b.durationMin,
  steps: (b, from) => durationSteps(b, from).map((s) => ({ until: s.until, value: s.durationMin })),
  write: (b, value, steps) => withDurationSteps(b, value, steps.map((s) => ({ until: s.until, durationMin: s.value }))),
  same: (a, b) => a === b,
  on: templateDurationOn
}

/** Nothing changes for the version's days: the same value and the same live steps – the same block (a dead split, one ending by the version's start, stays). */
const unchanged = <T>(f: BlockField<T>, b: PlanBlock, next: PlanBlock, versionFrom: string): boolean => f.same(f.value(next), f.value(b)) && deepEqual(f.steps(next, versionFrom), f.steps(b, versionFrom))

/**
 * The block of a version with the value `value` from `from` (T2971, D640, D649): from the version's start – one value on all its days; from a later date –
 * the days before it keep the value they have (a step `until: from` with the value of the days just before it; the steps before it stay as they are, those
 * after it go – their days take the new value). No click changes a day before its `from`. Unchanged for the version's days – the same block.
 */
export function fieldFrom<T>(f: BlockField<T>, b: PlanBlock, versionFrom: string, from: string, value: T): PlanBlock {
  const steps = f.steps(b, versionFrom)
  let next: PlanBlock
  if (from <= versionFrom) next = f.write(b, value, [])
  else {
    const cut = steps.find((s) => s.until > from)
    next = f.write(b, value, [...steps.filter((s) => s.until <= from), { until: from, value: cut ? cut.value : f.value(b) }])
  }
  return unchanged(f, b, next, versionFrom) ? b : next
}

/** The cost of the block from `from` (D640) – `fieldFrom` of the cost. */
export const blockCostFrom = (b: PlanBlock, versionFrom: string, from: string, costs: Costs | null): PlanBlock => fieldFrom(COSTS, b, versionFrom, from, costs)

/** A block of a later version (D640): each of its periods (its steps, its own value) that has `was` – `value`; the others stay. Unchanged – the same block. */
export function laterField<T>(f: BlockField<T>, b: PlanBlock, versionFrom: string, was: T, value: T): PlanBlock {
  const steps = f.steps(b, versionFrom)
  const swap = (x: T) => (f.same(x, was) ? value : x)
  const next = f.write(b, swap(f.value(b)), steps.map((s) => ({ until: s.until, value: swap(s.value) })))
  return unchanged(f, b, next, versionFrom) ? b : next
}

/** What „Zapisz na stałe w szablonie” writes (D640, D649): the template changed, and the date the change takes the days from. */
export interface TemplateCostChange {
  template: Template
  from: string
}

/**
 * The template with the value `value` of its block `blockId` from the block's day `date` – never before `today` (both from the view): the version in force
 * on that day changed in place (`fieldFrom`), the later versions where their block's periods still have the version's value of that day (`laterField`,
 * those set by hand stay); the same template – nothing changes for any day (the button is off); a string – why not (the block or the template gone
 * meanwhile). `from` – the day the change takes effect from (a version that starts later – its start).
 */
export function templateWithField<T>(f: BlockField<T>, t: Template, at: { date: string; blockId: string; today: string }, value: T): TemplateCostChange | string {
  if (t.archived) return templateCostArchivedText(t.name)
  const from = at.date < at.today ? at.today : at.date
  const version = versionForDay(t, from)
  const old = version?.blocks.find((x) => x.id === at.blockId && !isSessionEntry(x))
  if (!version || !old) return templateCostGoneText(t.name)
  let changed = false
  // The value the block has on the day of the change – a later version's periods with it take the new one, those set by hand stay.
  const was = f.on(old, from)
  const versions = t.versions.map((v) => {
    if (v.from < version.from) return v
    const blocks = v.blocks.map((b) => {
      if (b.id !== at.blockId || isSessionEntry(b)) return b
      const next = v === version ? fieldFrom(f, b, v.from, from, value) : laterField(f, b, v.from, was, value)
      if (next !== b) changed = true
      return next
    })
    return blocks.some((b, i) => b !== v.blocks[i]) ? { ...v, blocks } : v
  })
  return { template: changed ? { ...t, versions } : t, from: from > version.from ? from : version.from }
}

/** The cost of the block from its day (D640). */
export const templateWithCost = (t: Template, at: { date: string; blockId: string; today: string }, costs: Costs | null): TemplateCostChange | string => templateWithField(COSTS, t, at, costs)

/** The length of the block from its day (D649, T3024) – the same rule as the cost. */
export const templateWithDuration = (t: Template, at: { date: string; blockId: string; today: string }, durationMin: number): TemplateCostChange | string =>
  templateWithField(LENGTH, t, at, durationMin)
