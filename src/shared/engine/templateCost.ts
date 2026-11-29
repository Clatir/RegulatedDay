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
import { costSteps, isSessionEntry, sameOwnCosts, templateCostsOn, withCostSteps, withOwnTemplateCosts, type PlanBlock, type Template, type TemplateVersion } from '../model/plan'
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
  const block = version?.blocks.find((x) => x.id === b.sourceId && !isSessionEntry(x))
  return version && block ? { template, version, block } : null
}

/** Why the cost is not written to the template (after „Nie zapisano: ”). */
export const templateCostGoneText = (name: string): string => `w szablonie „${name}” nie ma już tego bloku.`
export const templateCostArchivedText = (name: string): string => `szablon „${name}” jest w archiwum.`

/**
 * The block of a version with the cost `costs` from `from` (T2971, D640): from the version's start – one cost on all its days; from a later date – the
 * days before it keep the cost they have (a step `until: from` with the cost of the days just before it; the steps before it stay as they are, those after
 * it go – their days take the new cost). No click changes a day before its `from`. Unchanged for the version's days (the same cost, a split dead or
 * ending by the version's start) – the same block.
 */
export function blockCostFrom(b: PlanBlock, versionFrom: string, from: string, costs: Costs | null): PlanBlock {
  const steps = costSteps(b, versionFrom)
  let next: PlanBlock
  if (from <= versionFrom) next = withOwnTemplateCosts(b, costs)
  else {
    const cut = steps.find((s) => s.until > from)
    next = withCostSteps(b, costs, [...steps.filter((s) => s.until <= from), { until: from, costs: cut ? cut.costs : b.costs }])
  }
  return sameOwnCosts(next.costs, b.costs) && deepEqual(costSteps(next, versionFrom), steps) ? b : next
}

/** A block of a later version (D640): each of its periods (its steps, its own cost) that costs `was` – `costs`; the others stay. Unchanged – the same block. */
function laterCost(b: PlanBlock, versionFrom: string, was: Costs | null, costs: Costs | null): PlanBlock {
  const steps = costSteps(b, versionFrom)
  const swap = (c: Costs | null) => (sameOwnCosts(c, was) ? costs : c)
  const next = withCostSteps(b, swap(b.costs), steps.map((s) => ({ until: s.until, costs: swap(s.costs) })))
  return sameOwnCosts(next.costs, b.costs) && deepEqual(costSteps(next, versionFrom), steps) ? b : next
}

/** What „Też w szablonie” writes (D640): the template changed, and the date the change takes the days from. */
export interface TemplateCostChange {
  template: Template
  from: string
}

/**
 * The template with the cost `costs` of its block `blockId` from the block's day `date` – never before `today` (both from the view): the version in force
 * on that day changed in place (`blockCostFrom`), the later versions where their block still has the version's cost (one cost on all their days, their
 * own); the same template – nothing changes for any day (the button is off); a string – why not (the block or the template gone meanwhile). `from` – the
 * day the change takes effect from (a version that starts later – its start).
 */
export function templateWithCost(t: Template, at: { date: string; blockId: string; today: string }, costs: Costs | null): TemplateCostChange | string {
  if (t.archived) return templateCostArchivedText(t.name)
  const from = at.date < at.today ? at.today : at.date
  const version = versionForDay(t, from)
  const old = version?.blocks.find((x) => x.id === at.blockId && !isSessionEntry(x))
  if (!version || !old) return templateCostGoneText(t.name)
  let changed = false
  // The cost the block has on the day of the change – a later version's periods with it take the new one, those set by hand stay.
  const was = templateCostsOn(old, from)
  const versions = t.versions.map((v) => {
    if (v.from < version.from) return v
    const blocks = v.blocks.map((b) => {
      if (b.id !== at.blockId || isSessionEntry(b)) return b
      const next = v === version ? blockCostFrom(b, v.from, from, costs) : laterCost(b, v.from, was, costs)
      if (next !== b) changed = true
      return next
    })
    return blocks.some((b, i) => b !== v.blocks[i]) ? { ...v, blocks } : v
  })
  return { template: changed ? { ...t, versions } : t, from: from > version.from ? from : version.from }
}
