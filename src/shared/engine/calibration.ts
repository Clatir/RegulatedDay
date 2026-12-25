/**
 * The calibration (spec „Kalibracja”, D99, D119, T53): the period – the first 14 qualifying days (closed by the ritual,
 * no stationary „zjazd”, regeneration nor free day) from the day of the first closed ritual, at most 28 calendar days;
 * while it lasts, reactions of energy only inform. Its review proposes, one by one: a category's time from at least 5
 * finished blocks (the median of real ÷ planned – without blocks whose end or start is not known; the new lengths in the
 * templates rounded to 5 min), its costs from the signals and relative assessments of at least 5 days with it. The
 * morning plan proposes the review the day after the period, with „Nie teraz” without a limit; after the third deferral
 * it waits in the settings. Pure.
 */
import { COST_MAX, COST_MIN } from '../model/blockCosts'
import { POOLS, type Costs, type Pool } from '../model/categories'
import { compareEvents, isKnown, wholeRulesDay, type AnyEvent, type CloseHow, type EnergyEvent, type FeltCost } from '../model/events'
import { durationSteps, templateBlockIn, templateDurationOn, templateVersionOn, type Template, type TemplateVersion } from '../model/plan'
import type { RulesSettings } from '../model/settings'
import { addDays } from '../time/zone'
import { dayEnd } from '../time/day'
import { settingsAtMinute, wholeSettingsAt, type DayContext, type DayState } from './day'
import { costChangesOf, startCostOf } from './costChange'
import { anchorEffect } from './energy'
import { plannedSpan } from './blocks'
import { fixedEndOf } from './forecast'
import { endShiftOf, OPEN, ranMinutes } from './facts'
import { blockEvidence } from './game'
import { idxOf } from './grid'
import { WEEK_FIX } from './weekFixes'
import { liveEnergyEvent } from './clickUndo'
import { byDefaultOnly, DEFAULT_FELT_WEIGHT, feltWeight, type FeltMinutes } from './felt'

export const CALIBRATION_DAYS = 14
export const CALIBRATION_MAX_DAYS = 28
/** A category's time is proposed from at least this many finished blocks, its costs from this many days with it. */
export const MIN_SAMPLES = 5
export const MIN_COST_DAYS = 5
/** After this many „Nie teraz” the morning plan stops asking (D119). */
export const REVIEW_DEFERRALS = 3

/**
 * The felt cost the ritual gathered in the period (D319, spec „dodatkowe źródło”): by category, the days of each answer – a day whose answer only
 * the default of „Zamknij dzień” gave counts `DEFAULT_FELT_WEIGHT` (D932, D934), so a number may have a half; `byDefault` – how many such days.
 */
export type FeltCounts = Record<string, Record<FeltCost, number> & { byDefault?: number }>

/** What a day only the default „jak zwykle” of the close gave weighs in the felt counts (D934): half of a clicked one – one number with the statistics (`felt.ts`, D939). */
export { DEFAULT_FELT_WEIGHT }

/**
 * The felt counts of days (D908, D932, D934; T5145): each category's answer of each day (`DaySummary.felt`) – a whole day when any minute of it
 * was clicked (or it has no minutes: an answer of before 1.52), `DEFAULT_FELT_WEIGHT` when only the default gave it.
 */
export function feltCountsOf(days: ReadonlyArray<{ felt: Readonly<Record<string, FeltCost>>; feltMinutes?: Readonly<Record<string, FeltMinutes>> }>): FeltCounts {
  const out: FeltCounts = {}
  for (const d of days) {
    for (const [category, feel] of Object.entries(d.felt)) {
      // `byDefault` only with such a day: without one the counts are as before 1.53.
      const row = (out[category] ??= { lighter: 0, usual: 0, heavier: 0 })
      const only = byDefaultOnly(d.feltMinutes?.[category])
      row[feel] += feltWeight(d.feltMinutes?.[category])
      if (only) row.byDefault = (row.byDefault ?? 0) + 1
    }
  }
  return out
}
/** A signal is set against the blocks of at most this many minutes before it (since the anchor before it). */
const ANCHOR_WINDOW_MIN = 180

const NOT_QUALIFYING: ReadonlySet<string> = new Set(['zjazd-stacjonarny', 'regeneracyjny', 'wolne'])

export interface CalibrationDay {
  date: string
  closed: CloseHow | null
  dayType: string
}

export interface CalibrationPeriod {
  /** The day of the first closed ritual. */
  from: string
  /** Its qualifying days so far (at most 14). */
  days: string[]
  /** Over: 14 qualifying days, or 28 calendar days passed. */
  done: boolean
  /** Its last day once over, else null. */
  to: string | null
}

const qualifies = (d: CalibrationDay) => d.closed === 'ritual' && !NOT_QUALIFYING.has(d.dayType)

/** The period from the days so far (any order); null before the first closed ritual. */
export function calibrationPeriod(days: readonly CalibrationDay[], today: string): CalibrationPeriod | null {
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const first = sorted.find((d) => d.closed === 'ritual')
  if (!first) return null
  const last = addDays(first.date, CALIBRATION_MAX_DAYS - 1)
  const q = sorted.filter((d) => d.date >= first.date && d.date <= last && qualifies(d)).map((d) => d.date).slice(0, CALIBRATION_DAYS)
  const full = q.length >= CALIBRATION_DAYS
  const done = full || today > last
  return { from: first.date, days: q, done, to: done ? (full ? q.at(-1)! : last) : null }
}

/** Reactions of energy only inform (spec „W okresie kalibracji reakcje tylko informują, bez wariantów”). */
export const inCalibration = (p: CalibrationPeriod | null): boolean => p != null && !p.done

export type ReviewPrompt = 'none' | 'morning' | 'settings'

/** Where the review waits today: the morning plan (the day after the period), the settings after 3 deferrals, or none. */
export function reviewPrompt(p: CalibrationPeriod | null, today: string, o: { deferrals: number; reviewed: boolean }): ReviewPrompt {
  if (!p?.done || p.to == null || o.reviewed || today <= p.to) return 'none'
  return o.deferrals >= REVIEW_DEFERRALS ? 'settings' : 'morning'
}

export interface TimeSample {
  category: string
  plannedMin: number
  realMin: number
}

/**
 * The day's samples of time (spec): finished flexible blocks whose start and end you gave – a click, an answer, a time
 * given later or a correction – so not one ended by itself without your answer (a limit, the bedtime, when you left,
 * the app's close), not one that „happened as planned”, nor one with an absence counted out without „odlicz”.
 */
export function timeSamples(ctx: DayContext, state: DayState): TimeSample[] {
  const out: TimeSample[] = []
  for (const x of blockEvidence(ctx, state)) {
    const p = x.f.planned!
    if (p.fixed || !x.done || x.absenceUnanswered) continue
    if (!(x.givenStart || x.corrected.start) || !(x.givenEnd || x.corrected.end)) continue
    out.push({ category: p.categoryId, plannedMin: p.durationMin, realMin: ranMinutes(x.f, x.f.endedAt!) })
  }
  return out
}

/**
 * Evidence of costs by keys (`costKey`): the minutes in the foreground, the blocks they make (each minute a share of its block – 1 / its whole length:
 * its plan with „Przedłuż”, or all it ran when longer; a block at most 1, D695), and what the anchors put on them (units).
 */
export interface KeyedEvidence {
  minutes: Record<string, number>
  blocks: Record<string, number>
  residual: Record<string, Costs>
  /**
   * 1.46.0 (D735 p. 4, T3565): the blocks with a minute of evidence under the key – each once (a block whose cost changed while it ran, once under
   * each key it had). Only the felt costs have it (`CostEvidence.felt`).
   */
  count?: Record<string, number>
  /**
   * 1.46.0, r1 (T3576, r2 T3605): the costs each key ran against that day – in each minute of evidence the whole cost of its settings then
   * (`wholeSettingsAt`), averaged by the minutes' shares (fractions); what the felt costs are counted from, so a later change of a cost never moves them;
   * absent (a key without costs that day) – the costs in force now. Only the felt costs have it.
   */
  costs?: Record<string, Costs>
}

/**
 * A day's evidence of costs: keyed as the review has always keyed it (the key of a stretch from the day's settings, `state.settings` – the proposals,
 * unchanged in 1.46.0, T3609), and `felt` – keyed by the settings of each minute (`wholeSettingsAt`, as its costs: a variant that gets or gives up its
 * own costs „od dziś” is its own key only from that minute; T3609), with the blocks and the costs of each key – the felt costs read it.
 */
export interface CostEvidence extends KeyedEvidence {
  felt?: KeyedEvidence
}

/**
 * Which costs a block ran with (its key in the evidence): a variant with its own costs – `category:variant`, else the
 * category; a block with its own costs or with its routine's (D512, `planned.routineCosts`) is none of them (null: no
 * evidence for a proposal).
 */
export function costKey(settings: RulesSettings, p: { categoryId: string; variantId: string | null; costs?: Costs | null; routineCosts?: Costs | null }): string | null {
  if (p.costs || p.routineCosts) return null
  const variant = p.variantId ? settings.categories[p.categoryId]?.variants.find((v) => v.id === p.variantId) : undefined
  return variant?.costs ? `${p.categoryId}:${variant.id}` : p.categoryId
}

/** The costs in force for a key (null: the category or its variant is gone, or the variant has no costs of its own). */
export function costsOfKey(settings: RulesSettings, key: string): Costs | null {
  const [cat, variant] = key.split(':') as [string, string | undefined]
  const rules = settings.categories[cat]
  if (!rules) return null
  if (variant == null) return rules.costs
  return rules.variants.find((v) => v.id === variant)?.costs ?? null
}

/**
 * The day's evidence of costs (D99): every signal and relative assessment after the first check-in is set against the
 * blocks in the foreground in the time before it – since the anchor or check-in before (anchors of the same minute share
 * it), at most 3 h – in proportion to their minutes, with the effect it had then: a signal the model did not foresee
 * says their costs were too low. A shared minute is the block's begun last. Null without a check-in or with the energy
 * module off at any moment of the day (`energyOn` – on all day). D695, D696, T3340: only a day by the rules of the whole cost is evidence
 * (`wholeRulesDay`, as the energy counts it – every block of it, also one begun by 1.39 on the update day); a day before them (its blocks an hour)
 * gives none, so the proposals stay in one unit.
 */
export function costEvidence(ctx: DayContext, state: DayState, energyOn: boolean): CostEvidence | null {
  if (!energyOn) return null
  const g = state.grid
  const events = ctx.events.filter((e): e is EnergyEvent & AnyEvent => isKnown(e) && e.dom === 'energy' && liveEnergyEvent(e, state.facts.undone)).sort(compareEvents)
  // D1111: a check-in accepted by itself (`energy.checkinAuto`) is none here – a day counted from an assumption teaches no costs.
  const checkins = events.filter((e) => e.k === 'energy.checkin').map((e) => idxOf(g, e.at))
  if (!checkins.length) return null
  const from = Math.min(...checkins)
  const now = Math.min(state.now, g.length)
  const fg: Array<string | null> = new Array(Math.max(0, now)).fill(null)
  // D501: a begun block's cost changed from a minute on (`block.cost`) – a minute of its own cost is no evidence for its category; nor is
  // one of its routine's cost (D512), changed from a minute on too (`routine.cost`, T1430). Its key is counted once for each stretch
  // between its changes (from the start's cost, then each change from its minute, with the own and the routine's cost in force then).
  // The start's cost as the energy counts it (`startCostOf`, T1442): its start's category, variant, own cost and routine's cost – a start
  // without the routine's cost (T1372) up to the routine's first change its cost before it (T1432), with no change its cost now.
  const changes = costChangesOf(ctx, state.facts)
  const infos = new Map(state.blocks.map((b) => [b.id, b]))
  const wholeDay = wholeRulesDay(ctx.events, dayEnd(ctx.date))
  const dayGone = state.now >= g.length
  type Held = { categoryId: string; variantId: string | null; costs: Costs | null; routineCosts: Costs | null }
  const runs: Array<{ id: string; from: number; to: number; keys: Array<{ from: number; key: string | null; held: Held }> }> = []
  const whole = new Map<string, number>()
  for (const f of state.facts.blocks.values()) {
    // D695, T3340: a day by the rules of the whole cost only (`wholeRulesDay` – as the energy counts it); a day before them – no evidence at all.
    if (!f.planned || !wholeDay) continue
    const planned = f.planned
    const ofBlock = changes.get(f.id) ?? []
    const start = startCostOf(infos.get(f.id) ?? { categoryId: planned.categoryId, variantId: planned.variantId, costs: null, routineCosts: null }, planned, ofBlock)
    let held: Held = { categoryId: start.cat, variantId: start.variant, costs: start.own, routineCosts: start.routine }
    const keys = [{ from: Number.NEGATIVE_INFINITY, key: costKey(state.settings, held), held }]
    for (const c of ofBlock) {
      held = c.routine ? { ...held, routineCosts: c.costs } : { ...held, costs: c.costs }
      keys.push({ from: c.at, key: costKey(state.settings, held), held })
    }
    // A run „odbył się” (`Run.byPlan` 'plan' – the ritual, D547, D655): the plan's minutes, no evidence; a run since („Zacznij jeszcze raz”) is. A meal
    // or a regeneration after an absence (`'auto'`, real times) stays evidence (the spec) – unlike `timeSamples`, which skips them: a sample of time
    // needs a time you gave.
    for (const r of f.runs) if (!r.bg && r.byPlan !== 'plan') runs.push({ id: f.id, from: r.from, to: r.to === OPEN ? now : r.to, keys })
    // The whole block a minute is a share of (D695): its length as the energy spreads it (`leftOf` – a fixed one to its window's end, begun after it
    // its planned length – `fixedEndOf`; another its planned length; with „Przedłuż” and the shortenings) – or all it ran, when longer (every run:
    // behind, „odbył się”, before the check-in, past the day's end); ended before it – all it ran (the energy spends the whole by its end), so its
    // shares never make more than the one block.
    let ran = 0
    for (const r of f.runs) ran += Math.max(0, (r.to === OPEN ? now : r.to) - r.from)
    const info = infos.get(f.id)
    const span = info?.fixed && f.startedAt != null ? plannedSpan(info, infos) : null
    const length = (span ? fixedEndOf(span.end, f.startedAt!, planned.durationMin) - f.startedAt! : planned.durationMin) + endShiftOf(f)
    // Ended – or never ended on a day gone by (the energy closes it at its last run): it spent its whole by then – all it ran is the one block.
    whole.set(f.id, Math.max(1, ran, f.endedAt != null || dayGone ? 0 : length))
  }
  const blockAt: Array<string | null> = new Array(Math.max(0, now)).fill(null)
  const heldAt: Array<Held | null> = new Array(Math.max(0, now)).fill(null)
  for (const r of runs.sort((a, b) => a.from - b.from)) {
    r.keys.forEach((s, i) => {
      const until = Math.min(r.to, now, r.keys[i + 1]?.from ?? Number.POSITIVE_INFINITY)
      for (let k = Math.max(r.from, from, s.from); k < until; k++) {
        fg[k] = s.key
        blockAt[k] = r.id
        heldAt[k] = s.held
      }
    })
  }
  // T3609: the felt costs' key of each minute from the settings of that minute (`wholeSettingsAt` – as its costs, T3605), and those costs; once per
  // settings and stretch.
  const fgFelt: Array<string | null> = new Array(Math.max(0, now)).fill(null)
  const costAt: Array<Costs | null> = new Array(Math.max(0, now)).fill(null)
  let settingsNow: RulesSettings | null = null
  const memo = new Map<Held, { key: string | null; costs: Costs | null }>()
  for (let k = from; k < now; k++) {
    const held = heldAt[k]
    if (!held) continue
    const at = wholeSettingsAt(ctx.snapshot, state.facts, k)
    if (at !== settingsNow) {
      settingsNow = at
      memo.clear()
    }
    let m = memo.get(held)
    if (!m) {
      const key = costKey(at, held)
      m = { key, costs: key ? costsOfKey(at, key) : null }
      memo.set(held, m)
    }
    fgFelt[k] = m.key
    costAt[k] = m.costs
  }
  /** The minutes, the blocks (by shares) and the blocks counted, and the anchors' residual of one keying of the minutes. */
  function tally(keyAt: ReadonlyArray<string | null>): KeyedEvidence & { count: Record<string, number> } {
    const minutes: Record<string, number> = {}
    // D695, D696: a block costs its whole whatever its length – a minute of the evidence is the share 1 / its whole length (`whole`), so a block counts
    // at most 1, split between its keys (its cost changed while it ran) by its minutes under each.
    const byBlock = new Map<string, Map<string, number>>()
    for (let k = from; k < now; k++) {
      const key = keyAt[k]
      if (!key) continue
      minutes[key] = (minutes[key] ?? 0) + 1
      const mine = byBlock.get(blockAt[k]!) ?? new Map<string, number>()
      mine.set(key, (mine.get(key) ?? 0) + 1)
      byBlock.set(blockAt[k]!, mine)
    }
    const blocks: Record<string, number> = {}
    const count: Record<string, number> = {}
    for (const [id, mine] of byBlock)
      for (const [key, n] of mine) {
        blocks[key] = (blocks[key] ?? 0) + n / whole.get(id)!
        count[key] = (count[key] ?? 0) + 1
      }
    const residual: Record<string, Costs> = {}
    let since = from
    let last: { at: number; since: number } | null = null
    for (const e of events) {
      const at = idxOf(g, e.at)
      if (at < from || at > now) continue
      // A later check-in sets the pools anew: what came before it is no part of the next anchor.
      if (e.k === 'energy.checkin') {
        since = Math.max(since, at)
        // An anchor of the same minute after the check-in shares no window with the one before it (EN-1).
        last = null
        continue
      }
      if (e.k !== 'energy.signal' && e.k !== 'energy.relative') continue
      const start: number = last && last.at === at ? last.since : Math.max(since, at - ANCHOR_WINDOW_MIN)
      last = { at, since: start }
      since = at
      const window: Record<string, number> = {}
      let total = 0
      for (let k = start; k < at; k++) {
        if (!keyAt[k]) continue
        window[keyAt[k]!] = (window[keyAt[k]!] ?? 0) + 1
        total++
      }
      if (!total) continue
      const effect = anchorEffect(e, settingsAtMinute(ctx.snapshot, state.facts, at).settings.signalEffects)
      for (const [key, min] of Object.entries(window)) {
        const r = (residual[key] ??= { head: 0, emotions: 0, senses: 0, body: 0 })
        for (const p of POOLS) r[p] += (effect[p] * min) / total
      }
    }
    return { minutes, blocks, residual, count }
  }

  /**
   * T3576, T3605: the costs each felt key ran against that day – each minute's whole cost (`costAt`) by its share (1 / its block's whole length); a key
   * with none – absent (the costs now count). Rounded to a millionth: the shares' sums never leave 8.999… of a cost of 9 all day.
   */
  function feltCostsOf(keyAt: ReadonlyArray<string | null>): Record<string, Costs> {
    const ran: Record<string, { sum: Costs; share: number }> = {}
    for (let k = from; k < now; k++) {
      const key = keyAt[k]
      const c = costAt[k]
      if (!key || !c) continue
      const share = 1 / whole.get(blockAt[k]!)!
      const r = (ran[key] ??= { sum: { head: 0, emotions: 0, senses: 0, body: 0 }, share: 0 })
      for (const p of POOLS) r.sum[p] += c[p] * share
      r.share += share
    }
    return Object.fromEntries(Object.entries(ran).flatMap(([key, r]) => (r.share > 0 ? [[key, Object.fromEntries(POOLS.map((p) => [p, Math.round((r.sum[p] / r.share) * 1e6) / 1e6])) as unknown as Costs]] : [])))
  }

  // T3609: the review's keying as it has always been (the proposals unchanged); the felt costs' – by the minutes' settings, with their blocks and costs.
  const review = tally(fg)
  return { minutes: review.minutes, blocks: review.blocks, residual: review.residual, felt: { ...tally(fgFelt), costs: feltCostsOf(fgFelt) } }
}

export interface TimeProposal {
  category: string
  samples: number
  /** The median of real ÷ planned (two decimals). */
  multiplier: number
  /** The templates' blocks of the category (as in force on the review's day) whose length changes, rounded to 5 min. */
  blocks: Array<{ template: string; block: string; fromMin: number; toMin: number }>
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

/** Two lengths that say the same change: as near as a day of „Co poprawić” is to its length. */
const sameLength = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(WEEK_FIX.lengthBandMin, (b * WEEK_FIX.lengthBandPct) / 100)

/** What else speaks of the templates' lengths (D1129) – the review never says another number, nor the same change twice. */
export interface TimeOptions {
  /** The first day measured: a block whose length was set from a day after it (`lengthSetSince`) is no proposal any more. */
  since?: string
  /** The categories approved in this review: opened again it says so of them, though everything they changed was set since. */
  approved?: (category: string) => boolean
  /**
   * The length the hint „zwykle trwa …” says for a block of the category (D625): the review proposes that very number where both measures say the same change (near
   * the multiplier's length – `WEEK_FIX`); null, or another change – the multiplier's.
   */
  usual?: (category: string, minutes: number) => number | null
}

/**
 * Whether the length of a template's block was set from a day after `since` (T6887) – by a fix of „Co poprawić”, „Na stałe w szablonie”, „Szablony”, a review approved: the
 * block has more than one length over the days from `since` on. Asked of every version, not only of the steps of the one in force: a version made since (an hour
 * changed, another block) is a copy without the steps gone by (`versionCopy`), and a length changed in „Szablony” never had any. A block put in since is measured
 * from its first day – also one put in from a date inside its version (`since`, D1119, T6898).
 */
export function lengthSetSince(t: Template, block: string, since: string): boolean {
  const of = (v: TemplateVersion | null) => v?.blocks.find((b) => b.id === block)
  const days = new Set([since, ...t.versions.flatMap((v) => [v.from, of(v)?.since ?? v.from, ...durationSteps(of(v) ?? { durationMin: 0 }).map((s) => s.until)])])
  const lengths = [...days].flatMap((d) => {
    const b = d < since ? undefined : of(templateVersionOn(t, d))
    return b && templateBlockIn(b, d) ? [templateDurationOn(b, d)] : []
  })
  return new Set(lengths).size > 1
}

/** The proposals for time: every category with at least 5 samples, with its multiplier and the blocks it changes. */
export function timeProposals(samples: readonly TimeSample[], templates: readonly Template[], date: string, o: TimeOptions = {}): TimeProposal[] {
  const by = new Map<string, number[]>()
  for (const s of samples) if (s.plannedMin > 0) by.set(s.category, [...(by.get(s.category) ?? []), s.realMin / s.plannedMin])
  const out: TimeProposal[] = []
  for (const [category, ratios] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (ratios.length < MIN_SAMPLES) continue
    const multiplier = Math.round(median(ratios) * 100) / 100
    const blocks: TimeProposal['blocks'] = []
    let set = false
    for (const t of templates) {
      if (t.archived) continue
      for (const b of templateVersionOn(t, date)?.blocks ?? []) {
        // D1119: one the version does not have on the day of the review yet, or any more – no block of it.
        if (b.categoryId !== category || b.fixed || !templateBlockIn(b, date)) continue
        // D649: the block's length on the day of the review (a length from a date inside its version – `templateDurationOn`).
        if (o.since != null && lengthSetSince(t, b.id, o.since)) {
          set = true
          continue
        }
        const fromMin = templateDurationOn(b, date)
        const measured = Math.max(5, Math.round((fromMin * multiplier) / 5) * 5)
        if (measured === fromMin) continue
        const usual = o.usual?.(category, fromMin)
        const toMin = usual != null && sameLength(usual, measured) ? usual : measured
        blocks.push({ template: t.id, block: b.id, fromMin, toMin })
      }
    }
    // Everything it would change was set since: nothing left to ask – approved here, it still says so.
    if (blocks.length || !set || o.approved?.(category)) out.push({ category, samples: ratios.length, multiplier, blocks })
  }
  return out
}

export interface CostProposal {
  category: string
  /** The variant whose own costs change (null: the category's). */
  variant: string | null
  days: number
  hours: number
  from: Costs
  to: Costs
}

/** How far one review moves a pool's cost (T2440). */
export const COST_STEP_MAX = 5

/**
 * The proposals for costs: the costs a block ran with (a category's, or a variant's own), in the foreground on at least
 * 5 days of the period, get the change of the whole block's cost that would have foreseen what their anchors said (D695: a cost k takes k
 * units over the whole block – the residual over the blocks the evidence makes, `CostEvidence.blocks`; before it a cost k took 3·k units an
 * hour), rounded, at most `COST_STEP_MAX` from the cost now and within `COST_MIN`…`COST_MAX` (−100…100, D568) – against the costs in
 * force now. The step: with the range of ±5 the range itself kept a proposal near the cost; with ±100 a few minutes of evidence before
 * strong signals would propose a jump of tens (T2440) – one review moves a cost by at most 5, the next ones go on if the evidence stays.
 */
export function costProposals(days: readonly CostEvidence[], settings: RulesSettings): CostProposal[] {
  const keys = new Set(days.flatMap((d) => Object.keys(d.minutes)))
  const out: CostProposal[] = []
  for (const key of [...keys].sort()) {
    const from = costsOfKey(settings, key)
    if (!from) continue
    const withIt = days.filter((d) => (d.minutes[key] ?? 0) > 0)
    if (withIt.length < MIN_COST_DAYS) continue
    const hours = withIt.reduce((s, d) => s + d.minutes[key]!, 0) / 60
    const blocks = withIt.reduce((s, d) => s + (d.blocks[key] ?? 0), 0)
    if (!(blocks > 0)) continue
    const to = { ...from }
    const want = wantedCosts(from, withIt, key, blocks)
    for (const p of POOLS as readonly Pool[]) {
      const stepped = Math.max(from[p] - COST_STEP_MAX, Math.min(from[p] + COST_STEP_MAX, want[p]))
      to[p] = Math.max(COST_MIN, Math.min(COST_MAX, stepped))
    }
    const [category, variant] = key.split(':') as [string, string | undefined]
    if (POOLS.some((p) => to[p] !== from[p])) out.push({ category, variant: variant ?? null, days: withIt.length, hours: Math.round(hours * 10) / 10, from: { ...from }, to })
  }
  return out
}

/**
 * The cost the anchors say a key had (D99, D695 – the review's rule, one for the proposals and the felt costs): in each pool the cost `from` (the review:
 * in force now; the felt costs: the days' own, T3576) minus the residual its anchors put on it over the blocks of its evidence (`CostEvidence.blocks` – a
 * block counts at most 1), rounded; no step, no range.
 */
function wantedCosts(from: Costs, withIt: readonly KeyedEvidence[], key: string, blocks: number): Costs {
  const out = { ...from }
  for (const p of POOLS as readonly Pool[]) {
    const r = withIt.reduce((s, d) => s + (d.residual[key]?.[p] ?? 0), 0)
    out[p] = Math.round(from[p] - r / blocks)
  }
  return out
}

/** D735 p. 4 (T3566): the felt costs read the qualifying days of this many last calendar days (today among them). */
export const FELT_DAYS = 28

/**
 * The days of the felt costs (1.46.0, T3566): the qualifying days (as the period's – closed by the ritual, no stationary „zjazd”, regeneration nor free
 * day) among the last `FELT_DAYS` calendar days, by date. While the period runs these are its days (none before its first day is closed by the ritual);
 * once it is over – the recent ones (the period's may be months old, its costs changed since).
 */
export function feltDays(days: readonly CalibrationDay[], today: string): string[] {
  const from = addDays(today, -(FELT_DAYS - 1))
  return [...new Set(days.filter((d) => d.date >= from && d.date <= today && qualifies(d)).map((d) => d.date))].sort()
}

/** What an event actually cost by the check-ins (D734 p. 2): the whole block's cost in each pool, and the blocks with a check-in it is from. */
export interface FeltEstimate {
  costs: Costs
  /** The blocks with a minute of evidence (`CostEvidence.count`, summed over the days). */
  blocks: number
}

/**
 * „Ile wydarzenie faktycznie męczyło według check-inów” (D734 p. 2, D735 p. 4; T3565): by the key of the evidence (`costKey` – a subcategory, or
 * `subcategory:variant` with its own costs; a routine or a block's own costs are never a key), the cost the review would aim at – the same rule as
 * `costProposals` (`wantedCosts`), within −100…100, without the review's step of 5 and its 5 days (the mark of the dialog says how many blocks it is
 * from; it needs 5 – `FELT_MIN_BLOCKS`). r1 (T3576): against the costs in force on each day of the evidence (`CostEvidence.costs`; none – those now),
 * weighted by its blocks – a change of the cost since never moves the mark; the review's proposals stay against the costs now. A key with no costs in
 * force now (the subcategory gone, a variant without its own) – none (no row to mark).
 */
export function feltCosts(evidence: readonly CostEvidence[], settings: RulesSettings): Record<string, FeltEstimate> {
  // T3609: the keying by the minutes' settings (`felt`); an evidence without it (one made by hand) – its own keys.
  const days: KeyedEvidence[] = evidence.map((d) => d.felt ?? d)
  const keys = new Set(days.flatMap((d) => Object.keys(d.minutes)))
  const out: Array<[string, FeltEstimate]> = []
  for (const key of [...keys].sort()) {
    const from = costsOfKey(settings, key)
    if (!from) continue
    const withIt = days.filter((d) => (d.minutes[key] ?? 0) > 0)
    const blocks = withIt.reduce((s, d) => s + (d.blocks[key] ?? 0), 0)
    if (!(blocks > 0)) continue
    // The costs the evidence ran against: each day's (else the ones now), weighted by the blocks of the day.
    const ran = Object.fromEntries(POOLS.map((p) => [p, withIt.reduce((s, d) => s + (d.blocks[key] ?? 0) * (d.costs?.[key]?.[p] ?? from[p]), 0) / blocks])) as unknown as Costs
    const want = wantedCosts(ran, withIt, key, blocks)
    const costs = Object.fromEntries(POOLS.map((p) => [p, Math.max(COST_MIN, Math.min(COST_MAX, want[p]))])) as unknown as Costs
    out.push([key, { costs, blocks: withIt.reduce((s, d) => s + (d.count?.[key] ?? 0), 0) }])
  }
  // `Object.fromEntries`: a key such as „__proto__” is a key, never the prototype.
  return Object.fromEntries(out)
}
