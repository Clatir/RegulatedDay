/**
 * The review of the calibration taken into the data (spec „Kalibracja”: „Zmiany obowiązują od daty przeglądu i nie
 * przeliczają dni przeszłych”): a proposal of time is a new version of each template from today with the blocks' new
 * lengths (later versions too, where the block still had its old length); a proposal of cost a change of the settings
 * from now (the rest of today counts by it, as „od dziś”). Each approved proposal is remembered in rd.json's
 * `calibrationReview` – a review opened again never takes one in twice. Every save says whether it saved (T511).
 */
import type { CostProposal, TimeProposal } from '@shared/engine/calibration'
import { paths } from '@shared/data/paths'
import { deepEqual } from '@shared/data/merge'
import type { RawRecord } from '@shared/api'
import type { Costs } from '@shared/model/categories'
import { changeVariant } from '@shared/model/categoryTree'
import { templateJson } from '@shared/model/defaults'
import { durationSteps, templateFrom, templateVersionOn, versionCopy, withDurationSteps, type PlanBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { calibrationReviewFrom, proposalKey, rdFrom } from '@shared/model/rd'
import { settingsOn, type DayTypeId, type RulesSettings } from '@shared/model/settings'
import { editOf, isSaved, rawRecord, trySaveRd, trySaveWith } from '../../store/data'
import { saveSettingsChange, saveSettingsFrom } from '../settings/settingsStore'

/**
 * The template with a version from `from` (its blocks as in force then) whose blocks take the new lengths; a later
 * version takes them too where the block still has its old length (one changed by hand keeps it).
 */
export function templateWithTimes(t: Template, changes: ReadonlyArray<{ block: string; fromMin: number; toMin: number }>, from: string): Template {
  const base = templateVersionOn(t, from)
  if (!base) return t
  const by = new Map(changes.map((c) => [c.block, c]))
  // D649: a block with lengths from dates – each period of the proposal's length takes the new one, a period of another length stays.
  const blockOf = (b: PlanBlock, v: TemplateVersion, all: boolean): PlanBlock => {
    const c = by.get(b.id)
    if (!c) return b
    const steps = durationSteps(b, v.from)
    if (!steps.length) return all || b.durationMin === c.fromMin ? { ...b, durationMin: c.toMin } : b
    const swap = (d: number) => (d === c.fromMin ? c.toMin : d)
    return withDurationSteps(b, swap(b.durationMin), steps.map((s) => ({ until: s.until, durationMin: swap(s.durationMin) })))
  }
  const lengths = (v: TemplateVersion, all: boolean): TemplateVersion => ({ ...v, blocks: v.blocks.map((b) => blockOf(b, v, all)) })
  const later = t.versions.filter((v) => v.from > from).map((v) => lengths(v, false))
  const earlier = t.versions.filter((v) => v.from < from)
  return { ...t, versions: [...earlier, lengths(versionCopy(base, from), true), ...later] }
}

/**
 * The change of the settings a proposal of cost makes: the category's costs, or its variant's own (lists go whole);
 * null – the category or the variant is not there any more (never written onto the whole category).
 */
export function costPatch(settings: RulesSettings, p: CostProposal): Record<string, unknown> | null {
  const cat = settings.categories[p.category]
  if (!cat) return null
  if (!p.variant) return { categories: { [p.category]: { costs: p.to } } }
  if (!cat.variants.some((v) => v.id === p.variant)) return null
  return { categories: { [p.category]: { variants: cat.variants.map((v) => (v.id === p.variant ? { ...v, costs: p.to } : v)) } } }
}

/**
 * What one approval wrote, kept for „Cofnij” of „Zatwierdź wszystkie” (D1073): a proposal of time – each template record before and after; a proposal of
 * cost – the costs the category (or the variant's own, null – „jak podkategoria”) had before, and the date and instant of the settings' entry.
 */
export type Approved =
  | { kind: 'time'; key: string; edits: Array<{ rel: string; before: RawRecord | null; after: RawRecord | null }> }
  | { kind: 'cost'; key: string; p: CostProposal; was: Costs | null; from: string; at: number }

/**
 * A proposal of time approved: each template it concerns gets its version from today; true once saved and remembered. `made` – what was written
 * is added to it (for the bulk „Cofnij”, D1073); the single „Zatwierdź” and the bulk one go through this one function.
 */
export async function applyTime(p: TimeProposal, templates: readonly Template[], today: string, made?: Approved[]): Promise<boolean> {
  const byTemplate = new Map<string, Array<{ block: string; fromMin: number; toMin: number }>>()
  for (const b of p.blocks) byTemplate.set(b.template, [...(byTemplate.get(b.template) ?? []), { block: b.block, fromMin: b.fromMin, toMin: b.toMin }])
  // Each template as it is in the change's turn (T517).
  const edits: Array<{ rel: string; before: RawRecord | null; after: RawRecord | null }> = []
  const out = await trySaveWith(() => {
    edits.length = 0
    return [...byTemplate].map(([id, changes]) => {
      const rel = paths.record('template', id)
      const before = rawRecord(rel)
      const t = before ? templateFrom(before) : templates.find((x) => x.id === id)
      if (!t) return null
      const after = templateJson(templateWithTimes(t, changes, today), before)
      edits.push({ rel, before, after })
      return editOf(rel, before, after)
    })
  })
  const key = proposalKey('time', p.category)
  if (!(isSaved(out) && (await remember(key)))) return false
  made?.push({ kind: 'time', key, edits })
  return true
}

/** A proposal of cost approved: a change of the settings from now; false – not saved, or it cannot apply any more. `made` as in `applyTime`. */
export async function applyCost(p: CostProposal, settings: RulesSettings, today: string, todayType: DayTypeId, made?: Approved[]): Promise<boolean> {
  const patch = costPatch(settings, p)
  if (!patch) return false
  const at = Date.now()
  const cat = settings.categories[p.category]
  const was = p.variant ? (cat?.variants.find((v) => v.id === p.variant)?.costs ?? null) : (cat?.costs ?? null)
  const key = proposalKey('cost', p.category, p.variant)
  if (!((await saveSettingsChange(patch, todayType, today, today, at)) && (await remember(key)))) return false
  made?.push({ kind: 'cost', key, p, was, from: today, at })
  return true
}

/** What „Cofnij” of the bulk approval did: the keys taken back, those that stayed (changed since, or not written), and whether the review's list took them off. */
export interface UndoneApproval {
  undone: string[]
  kept: string[]
  forgotten: boolean
}

/**
 * „Cofnij” of „Zatwierdź wszystkie” (D1073): each proposal approved by that click goes back to how it was before – only while it still stands as the
 * click left it (a template or a cost changed since stays, and so does its approval). The templates go in one save, each cost as its own dated entry
 * (from the same date, at the instant of the click's last approval, written later – so it stands over them all from then, also over a later approval of another variant
 * of the category, as the other „Cofnij” of a cost; and once more from now, only when an entry made since brings the cost back); the approvals taken back
 * leave the review's `applied` in one save, so a review opened again offers them again.
 */
export async function undoApproved(items: readonly Approved[]): Promise<UndoneApproval> {
  const undone: string[] = []
  const kept: string[] = []
  const times = items.filter((i): i is Extract<Approved, { kind: 'time' }> => i.kind === 'time')
  if (times.length) {
    const back = new Set<string>()
    const out = await trySaveWith(() => {
      back.clear()
      // Newest first, one chain per template: each proposal is compared with the record as the later ones of this click leave it once taken back (a template
      // two proposals of the click changed goes back through both), and one entry per template takes it to the oldest `before` that went back.
      const now = new Map<string, RawRecord | null>()
      const goal = new Map<string, RawRecord | null>()
      const at = (rel: string) => (now.has(rel) ? now.get(rel)! : rawRecord(rel))
      for (const t of [...times].reverse()) {
        const own = t.edits.filter((e) => e.before)
        // Whole proposal or none: a template changed since keeps the proposal as it is.
        if (own.length !== t.edits.length || !own.every((e) => sameTemplate(at(e.rel), e.after))) continue
        back.add(t.key)
        for (const e of own) {
          now.set(e.rel, e.before)
          goal.set(e.rel, e.before)
        }
      }
      return [...goal].map(([rel, before]) => editOf(rel, rawRecord(rel), before))
    })
    for (const t of times) (back.has(t.key) && isSaved(out) ? undone : kept).push(t.key)
  }
  // The entries of the costs go back at the instant of the click's last approval, written later (D1042: like the „Cofnij” of one cost – the time between the
  // approval and the undo counts by the old costs too, also when the undo comes on a later day): a variant's patch writes the whole list, so an entry of an
  // earlier approval's instant would stand under the later approval of another variant of the category and bring its cost back. Each reads the settings as the
  // earlier ones of this click leave them (all of today's entries – `ALL_TODAY`). An entry made since the click (another variant's list written whole) would
  // bring the cost back from its instant – then one more entry from now (T6170).
  const lastAt = Math.max(0, ...items.map((i) => (i.kind === 'cost' ? i.at : 0)))
  let nowAt = Math.max(Date.now(), lastAt) + 1
  for (const c of [...items].reverse()) {
    if (c.kind !== 'cost') continue
    let holds = false
    const patch = (raw: RawRecord): Record<string, unknown> | null => {
      holds = false
      const cat = settingsOn(rdFrom(raw).settings, c.from, ALL_TODAY).categories[c.p.category]
      if (!cat) return null
      if (!c.p.variant) {
        if (!c.was || !sameCostsAs(cat.costs, c.p.to)) return null
        holds = true
        return { categories: { [c.p.category]: { costs: c.was } } }
      }
      const v = cat.variants.find((x) => x.id === c.p.variant)
      if (!v || !sameCostsAs(v.costs ?? null, c.p.to)) return null
      const list = changeVariant(cat.variants, v.id, { costs: c.was })
      if (!list) return null
      holds = true
      return { categories: { [c.p.category]: { variants: list } } }
    }
    const saved = await saveSettingsFrom(patch, { from: c.from, at: lastAt })
    const back = holds && saved
    // Nothing to write (the cost is back at every instant of today) – no entry, no snapshot.
    if (back) await saveSettingsFrom(patch, { from: c.from, at: nowAt++ })
    ;(back ? undone : kept).push(c.key)
  }
  let forgotten = true
  if (undone.length) {
    const gone = new Set(undone)
    forgotten = isSaved(
      await trySaveRd((raw) => {
        const review = calibrationReviewFrom(raw.calibrationReview)
        return { ...raw, calibrationReview: { ...review, applied: review.applied.filter((k) => !gone.has(k)) } }
      })
    )
  }
  return { undone, kept, forgotten }
}

/** „Every instant of the day”: the settings with all of today's „od dziś” entries on. */
const ALL_TODAY = Number.MAX_SAFE_INTEGER

const sameCostsAs = (a: Costs | null | undefined, b: Costs): boolean => a != null && a.head === b.head && a.emotions === b.emotions && a.senses === b.senses && a.body === b.body

/** The template record as the approval left it (compared as the app reads it, not byte by byte). */
const sameTemplate = (now: RawRecord | null, after: RawRecord | null): boolean => now != null && after != null && deepEqual(templateFrom(now), templateFrom(after))

/** An approved proposal into rd.json's review. */
async function remember(key: string): Promise<boolean> {
  return isSaved(await trySaveRd((raw) => ({ ...raw, calibrationReview: { ...calibrationReviewFrom(raw.calibrationReview), applied: [...new Set([...calibrationReviewFrom(raw.calibrationReview).applied, key])] } })))
}

/** „Nie teraz”: one more deferral (from the third the morning stops asking – the review waits in the settings). */
export async function deferReview(): Promise<boolean> {
  return isSaved(await trySaveRd((raw) => ({ ...raw, calibrationReview: { ...calibrationReviewFrom(raw.calibrationReview), deferrals: calibrationReviewFrom(raw.calibrationReview).deferrals + 1 } })))
}

/** The review done today: it is not proposed again. */
export async function finishReview(today: string): Promise<boolean> {
  return isSaved(await trySaveRd((raw) => ({ ...raw, calibrationReview: { ...calibrationReviewFrom(raw.calibrationReview), reviewed: today } })))
}
