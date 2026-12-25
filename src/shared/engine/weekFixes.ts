/**
 * „Co poprawić (N)” of Monday's „Strona B tygodnia” (D1129, extends D322 and D649): what the week that ended says of the templates' hours and lengths – „Obiad: 4 z 5
 * dni około 14:00” (13:00 → 14:00), „Analiza: zwykle trwa 1 h 15 min” (1 h → 1 h 15 min), „Spacer: 0 z 5 dni” (out of the template). Never a cost (D703, D358).
 * The app only counts and shows: a fix goes in by a click on its own button (`renderer/features/today/weekFixesSave.ts`), a removal is never ticked beforehand.
 *
 * Two steps, both pure: `habitDay` – what a day's log says of the blocks its template put there; `weekFixes` – what the days together say against the template as
 * it is from the day of the change. No data is no data (R9): what the app did by itself at the planned hour (a start by the plan, „odbył się wg planu”) proves
 * neither an hour nor a length, a day the log does not hold whole is not counted, and an unusual day (`ordinary`) never makes a habit.
 */
import { blockSamples, durationHint, hintText, type DurationHintRules } from '../durationHint'
import { durationLabel, logicalClock } from '../format'
import type { AllDayEvent } from '../model/allDay'
import { isKnown, type AnyEvent, type CloseHow, type DaySnapshot } from '../model/events'
import { isSessionEntry, LATE_WAKE_NOW, templateBlockIn, templateDurationOn, templatePlaceOn, type DayFile, type PlanBlock, type Template } from '../model/plan'
import { settingsOn } from '../model/settings'
import { worseDayActive } from '../model/worseDay'
import { logicalMinuteOf } from '../time/day'
import { addDays } from '../time/zone'
import { snapshotOf, type DaySource, type PlanInputs } from './context'
import { dayPlan, dayWakeMin, defaultDayType, morningBound, movedOfTemplate, templateBlockId, unshiftedStart, type HolidayLookup } from './createDay'
import { measuredBlocks, type DurationHistory } from './durationHistory'
import { foldFacts, type DayFacts } from './facts'
import { atOf, gridOf } from './grid'
import { templateWithDuration } from './templateCost'
import { templateHours, templateWithoutBlock, templateWithStart, type PermanentChange } from './templatePermanent'
import { versionForDay } from './templateApply'

/** Every threshold of „Co poprawić” in one place. */
export const WEEK_FIX = {
  /** The least days behind a fix: with a record near the new value, or – for „0 z N” – with a record that the block did not happen. */
  days: 3,
  /** A day is „około” an hour when its start is this near to it (min), and nearer to it than to the template's. */
  startBandMin: 15,
  /** The least difference of an hour worth a change (min). */
  startDiffMin: 15,
  /** A day is near a length within this many minutes, or this share of it, whichever is more. The difference worth a change is the hint's own („zwykle trwa …”, D625). */
  lengthBandMin: 10,
  lengthBandPct: 20,
  /** Hours are rounded to this many minutes (a length – by the hint, also to 5). */
  roundMin: 5
} as const

// ─── What a day says ───

/** What the log of one day says of a block its template put there. */
export interface HabitBlock {
  template: string
  /** Its id in the template. */
  block: string
  /** The hour the template gave it that day, in the template's hours; null – none of its own („po bloku”, beside another block). */
  startMin: number | null
  durationMin: number
  /** It stood in the day's plan (not called off, not moved to another day). */
  planned: boolean
  /**
   * The hour it really began, in the template's hours (the morning the day's wake moved taken back): a start you gave (a click, a corrected one), or – with no start of
   * yours – the start of a block you had put elsewhere for that day and that took place. Null – nothing says it.
   */
  at: number | null
  /** How long it really ran (`measuredBlocks` – the measure of „zwykle trwa …”), begun by you; null – no measure. */
  minutes: number | null
  /** It took place that day, or you moved it to another one; false – it did not, and the day says so; null – not known. */
  used: boolean | null
}

export interface HabitDay {
  date: string
  /** An ordinary day of its kind – the only one that counts for a habit. */
  ordinary: boolean
  blocks: HabitBlock[]
  /** Neither closed nor frozen yet: the blocks missing in it are not known to have been left out (`used` null). */
  open?: true
  /** An open day as it will be closed „jak zapisano” (`morningHabits`): what the week may say then. */
  whenClosed?: HabitDay
}

/** Why a day is no measure of a habit: without you, its type changed, „Wolne”, a worse day, a morning begun later, closed as free or forgotten, a holiday, a trip. */
function isOrdinary(src: DaySource, snapshot: DaySnapshot, facts: DayFacts, closed: CloseHow | null, inp: PlanInputs, allDay: readonly AllDayEvent[]): boolean {
  const { date, events, dayFile } = src
  if (!events.some((e) => isKnown(e) && e.k === 'presence.first')) return false
  if (snapshot.dayType === 'wolne' || snapshot.dayType !== defaultDayType(date, settingsOn(inp.changes, date))) return false
  if (facts.snapshots.some((s) => s.reason === 'type')) return false
  if (worseDayActive(dayFile?.worseDay)) return false
  const late = dayFile?.asked.lateWake
  if (late === 'yes' || late === LATE_WAKE_NOW || dayWakeMin(snapshot, dayFile) !== snapshot.wakeMin) return false
  if (closed === 'free' || closed === 'unknown') return false
  if (snapshot.holidays?.some((h) => h.market === 'PL' && h.closed)) return false
  return !allDay.some((e) => e.free && e.startDate <= date && date <= e.endDate)
}

/**
 * What the day says of its template's blocks (D1129). Only a day made in its log (`day.create`) from a template; the blocks of the day's own template – never a
 * session, a series, a lecture, a class of a „zjazd” nor a block of yours. `closing` – how the click being counted closes it („Zatwierdź” of the morning, T6889): the
 * day is read as closed so already; one closed in its log stays as it was closed.
 */
export function habitDay(src: DaySource, inp: PlanInputs, holidays: HolidayLookup, at: number, allDay: readonly AllDayEvent[] = [], closing: CloseHow | null = null): HabitDay {
  const { date, dayFile } = src
  const { snapshot, fromLog } = snapshotOf(inp, src, holidays, at)
  const templateId = snapshot.templateId
  if (!fromLog || !templateId) return { date, ordinary: false, blocks: [] }
  const grid = gridOf(date)
  const events = src.events as readonly AnyEvent[]
  const facts = foldFacts(grid, events)
  const minutes = new Map(measuredBlocks(date, events, facts).map((m) => [m.block, m.sample.minutes]))
  const plan = new Set(dayPlan(snapshot, dayFile).map((b) => b.id))
  const moved = new Set(movedOfTemplate(snapshot, dayFile))
  const delta = dayWakeMin(snapshot, dayFile) - snapshot.templateWakeMin
  const bound = morningBound(snapshot, dayFile)
  /** A start you gave: a click or an hour given since – not one the app made by the plan, a rule or „odbył się”. */
  const given = (id: string): boolean => {
    const how = facts.blocks.get(id)?.startHow
    return how === 'given' || how === 'click' || how === 'start'
  }
  const closed = facts.closed?.how ?? closing
  const over = facts.frozen != null || closed != null
  // A day „said”: closed as it was or frozen so, and something of it recorded by you – a day nobody recorded says nothing of the blocks missing in it.
  const said = over && [...facts.blocks.values()].some((f) => f.startedAt != null && (given(f.id) || f.startHow === 'plan'))
  const blocks = snapshot.blocks.flatMap((b): HabitBlock[] => {
    if (b.origin !== 'template' || !b.sourceId || b.id !== templateBlockId(date, templateId, b.sourceId)) return []
    const f = facts.blocks.get(b.id)
    const began = f?.startedAt ?? null
    const elsewhere = dayFile?.movedTo?.[b.id] != null
    const off = dayFile?.cancelled.includes(b.id) === true
    // Your hour of that day (the block put elsewhere) with the block taken place then says it too, whoever wrote the start; the plan's own hour never does.
    const says = began != null && (given(b.id) || (moved.has(b.id) && f!.cancelledAt == null))
    const ownHour = b.startMin != null && b.anchor == null && b.alongside == null
    return [
      {
        template: templateId,
        block: b.sourceId,
        startMin: ownHour ? b.startMin : null,
        durationMin: b.durationMin,
        planned: plan.has(b.id),
        at: says ? unshiftedStart(b, logicalMinuteOf(date, atOf(grid, began!)), delta, bound) : null,
        minutes: given(b.id) ? (minutes.get(b.id) ?? null) : null,
        used: began != null || elsewhere ? true : off ? false : f?.parkedAt != null || f?.cancelledAt != null || !plan.has(b.id) || !said ? null : false
      }
    ]
  })
  return { date, ordinary: isOrdinary(src, snapshot, facts, closed, inp, allDay), blocks, ...(over ? {} : { open: true as const }) }
}

/** The days the list of Monday `date` counts: the week that ended, from its Monday to its Sunday. */
export const habitDates = (date: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(date, i - 7))

// ─── What the week says ───

export type WeekFixKind = 'start' | 'length' | 'remove'

export interface WeekFix {
  /** Stable while the fix says the same: your tick stays with it. */
  id: string
  kind: WeekFixKind
  template: string
  /** The template's name – the words of what is changed. */
  templateName: string
  block: string
  /** The block's name; with its hour when another block of the template has the same one. */
  name: string
  /** „Obiad: 4 z 5 dni około 14:00”. */
  text: string
  /** The value of the template (min) and the new one; a removal – none. */
  was: number | null
  to: number | null
  /** Ticked beforehand – never a removal. */
  preset: boolean
}

const fixId = (kind: WeekFixKind, template: string, block: string, to: number | null): string => [kind, template, block, to ?? ''].join(':')

/** „13:00 → 14:00”, „1 h → 1 h 15 min” in its two parts; a removal – the words of what it does. */
export function fixChange(f: Pick<WeekFix, 'kind' | 'was' | 'to'>): { was: string; to: string } | { words: string } {
  if (f.kind === 'remove' || f.was == null || f.to == null) return { words: 'usuń z szablonu' }
  const say = f.kind === 'start' ? logicalClock : durationLabel
  return { was: say(f.was), to: say(f.to) }
}

const rounded = (min: number): number => Math.round(min / WEEK_FIX.roundMin) * WEEK_FIX.roundMin
const middle = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}
/** How many of `xs` stand for `to`: within `band` of it and nearer to it than to the template's `was`. */
const near = (xs: readonly number[], to: number, was: number, band: number): number => xs.filter((x) => Math.abs(x - to) <= band && Math.abs(x - to) < Math.abs(x - was)).length

/** The hour most of the block's days began at – `n` of `of` days; null – no such hour, or the template's. */
export function usualStart(days: readonly HabitBlock[], was: number): { to: number; n: number; of: number } | null {
  const mine = days.filter((d) => d.planned && d.startMin === was)
  const at = mine.flatMap((d) => d.at ?? [])
  if (at.length < WEEK_FIX.days) return null
  const to = rounded(middle(at))
  const n = near(at, to, was, WEEK_FIX.startBandMin)
  return Math.abs(to - was) >= WEEK_FIX.startDiffMin && n >= WEEK_FIX.days && n * 2 > mine.length ? { to, n, of: mine.length } : null
}

/** Whether the week itself bears the length the hint says (`to`): enough days near it, and most of the block's days – one it was in the plan on and not measured too, as for the hour. */
export function weekBears(days: readonly HabitBlock[], was: number, to: number): boolean {
  const mine = days.filter((d) => d.planned && d.durationMin === was)
  const n = near(mine.flatMap((d) => d.minutes ?? []), to, was, Math.max(WEEK_FIX.lengthBandMin, (to * WEEK_FIX.lengthBandPct) / 100))
  return n >= WEEK_FIX.days && n * 2 > mine.length
}

/** Whether the lengths need the history of 90 days (`DurationHistory` – read only then): some block measured on enough ordinary days. */
export function needsHistory(days: readonly HabitDay[]): boolean {
  const n = new Map<string, number>()
  for (const d of days)
    if (d.ordinary)
      for (const b of d.blocks) {
        const key = `${b.template}:${b.block}`
        if (b.minutes != null) n.set(key, (n.get(key) ?? 0) + 1)
      }
  return [...n.values()].some((x) => x >= WEEK_FIX.days)
}

export interface WeekFixInput {
  days: readonly HabitDay[]
  templates: readonly Template[]
  /** The history the hint „zwykle trwa …” reads (D625) and its thresholds – the same number here, by the block and in the review; null – no lengths. */
  history: DurationHistory | null
  rules: DurationHintRules | null
  /** The first day a change takes. */
  from: string
  nameOf: (b: PlanBlock) => string
}

/**
 * The fixes the week offers, the hours first, then the lengths, then the blocks that did not happen; a day counts for a block only while the template gave it the hour
 * (or the length) it still has – one changed meanwhile, here or on another computer, is not offered again. Empty – nothing to correct (the row is the table alone).
 */
export function weekFixes(i: WeekFixInput): WeekFix[] {
  const starts: WeekFix[] = []
  const lengths: WeekFix[] = []
  const removals: WeekFix[] = []
  for (const t of i.templates) {
    const version = t.archived ? null : versionForDay(t, i.from)
    if (!version) continue
    const own = version.blocks.filter((b) => !isSessionEntry(b) && templateBlockIn(b, i.from))
    const order = (b: PlanBlock) => templatePlaceOn(b, i.from).startMin ?? Number.POSITIVE_INFINITY
    const hours = templateHours(version, i.from)
    // Two blocks of one name („Regeneracja” at 10:00 and at 15:00, or both without a name of their own): each with its hour in the template, or no one could tell their rows.
    const nameOf = (b: PlanBlock): string => {
      const name = i.nameOf(b)
      const at = own.some((x) => x.id !== b.id && i.nameOf(x) === name) ? hours(b.id) : null
      return at == null ? name : `${name} ${logicalClock(at)}`
    }
    for (const b of [...own].sort((x, y) => order(x) - order(y))) {
      const all = i.days.flatMap((d) => d.blocks.filter((x) => x.template === t.id && x.block === b.id).map((x) => ({ ...x, ordinary: d.ordinary })))
      if (!all.length) continue
      const days = all.filter((x) => x.ordinary)
      const name = nameOf(b)
      const fix = (kind: WeekFixKind, text: string, was: number | null, to: number | null): WeekFix => ({ id: fixId(kind, t.id, b.id, to), kind, template: t.id, templateName: t.name, block: b.id, name, text: `${name}: ${text}`, was, to, preset: kind !== 'remove' })
      const place = templatePlaceOn(b, i.from)
      const start = place.startMin != null && place.anchor == null && place.alongside == null ? usualStart(days, place.startMin) : null
      if (start) starts.push(fix('start', `${start.n} z ${start.of} dni około ${logicalClock(start.to)}`, place.startMin, start.to))
      const was = templateDurationOn(b, i.from)
      const hint = durationHint(blockSamples(i.history, b.categoryId), was, i.rules)
      if (hint && weekBears(days, was, hint.minutes)) lengths.push(fix('length', hintText(hint), was, hint.minutes))
      // „0 z N”: any day it took place – an unusual one too – and it is no unused block.
      const said = days.filter((d) => d.used === false)
      if (said.length >= WEEK_FIX.days && all.every((d) => d.used !== true)) removals.push(fix('remove', `0 z ${said.length} dni`, null, null))
    }
  }
  // Only what the template would really change by (its own refusal – no row to tick).
  return [...starts, ...lengths, ...removals].filter((f) => {
    const t = i.templates.find((x) => x.id === f.template)!
    const r = templateWithFix(t, f, i.from)
    return typeof r !== 'string' && r.template !== t
  })
}

// ─── The templates with the fixes ───

interface Fixed {
  template: Template
  /** The blocks that followed one taken out and stay with their hours (`templateWithoutBlock`). */
  stayed: readonly string[]
}

/** The template without a block from the date on – with the later days your files change, where the save has them (`calledOff`). */
type Without = (t: Template, blockId: string) => PermanentChange | string

function templateWithFix(t: Template, f: WeekFix, from: string, without: Without = (x, id) => templateWithoutBlock(x, id, from)): Fixed | string {
  const at = { date: from, blockId: f.block, today: from }
  const r = f.kind === 'start' ? templateWithStart(t, f.block, f.to!, from) : f.kind === 'length' ? templateWithDuration(t, at, f.to!) : without(t, f.block)
  return typeof r === 'string' ? r : { template: r.template, stayed: 'stayed' in r ? (r as PermanentChange).stayed : [] }
}

/** Why the list is not written: a value it was counted from is another now (nothing of it is – all or none). */
export const fixChangedText = (f: Pick<WeekFix, 'name' | 'templateName'>): string => `blok „${f.name}” w szablonie „${f.templateName}” zmienił się od tego czasu – lista liczy się od nowa.`

/**
 * The template with `fixes` (all of this template) from `from` on – by the very changes of „Na stałe w szablonie” (D640, D649, D1119): the days before stay, a later
 * version changes where it has the same value. The hours and the lengths first, the removals last – what followed a block taken out keeps the hour of the changed
 * plan. One the template has already (the same change of another computer) is passed over; one whose value is neither – a string, nothing of it.
 */
export function templateWithFixes(t: Template, fixes: readonly WeekFix[], from: string, without?: Without): (Fixed & { done: string[] }) | string {
  let now = t
  const stayed = new Set<string>()
  const done: string[] = []
  const rank: Record<WeekFixKind, number> = { start: 0, length: 1, remove: 2 }
  for (const f of [...fixes].sort((x, y) => rank[x.kind] - rank[y.kind])) {
    const b = versionForDay(now, from)?.blocks.find((x) => x.id === f.block && !isSessionEntry(x) && templateBlockIn(x, from))
    if (!b) {
      if (f.kind === 'remove') continue
      return fixChangedText(f)
    }
    if (f.kind !== 'remove') {
      const place = templatePlaceOn(b, from)
      const has = f.kind === 'length' ? templateDurationOn(b, from) : place.anchor == null && place.alongside == null ? place.startMin : null
      if (has === f.to) continue
      if (has !== f.was) return fixChangedText(f)
    }
    const r = templateWithFix(now, f, from, without)
    if (typeof r === 'string') return r
    if (r.template === now) continue
    now = r.template
    for (const id of r.stayed) stayed.add(id)
    done.push(f.id)
  }
  return { template: now, stayed: [...stayed], done }
}
