/**
 * Creating a day (spec „Dzień i czas”, „Typy dni i szablony”, „Sesje tradingowe”, „Plan wykładów”): one deterministic
 * function. It takes the template and settings in force on the date, the lectures of the plan, the sessions of the
 * session layer placed from their own zone (shortened on early-close days), the occurrences of the series (D381, with
 * the room they make among the template's blocks – D401), and writes them as the day's snapshot; your
 * edits of the day (its file) are laid over the snapshot by `dayPlan`, before and after the creation alike. Every
 * computer computes the same snapshot from the same files, and the derived ids make the same blocks.
 */
import { derivedId } from '../model/ids'
import { SESSION_CATEGORY } from '../model/categories'
import type { DaySnapshot } from '../model/events'
import { besideMinOf, PLAN_MAX, PLAN_MIN, isSessionEntry, placeOf, planBlock, samePlace, selfRunFrom, sessionBlockFieldsFrom, sessionIdOf, templateBlocksOn, type DayFile, type LectureSeries, type PlanBlock, type SessionBlockFields, type Template, type TemplateVersion } from '../model/plan'
import type { SeriesPlan } from '../model/series'
import { stepsFrom, withDone } from '../model/steps'
import { DEFAULT_SETTINGS, settingsOn, type DayTypeId, type RulesSettings, type SessionDef, type SettingsChange } from '../model/settings'
import { daySettingsOf, snapshotSettings, templateMarkets, usualDiffMin } from '../model/templateSessions'
import { dayEnd, dayStart, logicalMinuteOf, placeLogical } from '../time/day'
import { MINUTE, PL_ZONE, addDays, offsetMin, placeWall, weekday } from '../time/zone'
import { pushedBySeries, seriesBlocks } from './series'

/** What the holiday calendar answers for a market and date (the calendar module's MarketDay). */
export interface MarketDayInfo {
  closed: boolean
  earlyClose: { zone: string; hour: number; minute: number } | null
  names: string[]
}
export type HolidayLookup = (market: 'NYSE' | 'CME_FX' | 'UK' | 'PL', date: string) => MarketDayInfo

export interface DayInputs {
  date: string
  changes: readonly SettingsChange[]
  templates: readonly Template[]
  lectures: readonly LectureSeries[]
  /** The series with their last days (`seriesPlans` – the same on every computer for the same files). */
  series: readonly SeriesPlan[]
  /** The day's file (your edits so far); null = none yet. */
  dayFile: DayFile | null
  holidays: HolidayLookup
  /** The instant of creation: „od dziś” changes of the day up to it are in the snapshot. */
  at: number | null
}

/** The type a date has unless you choose another: the type of its weekday (by default Monday–Friday ordinary days). */
export function defaultDayType(date: string, settings: Pick<RulesSettings, 'weekTypes'> = DEFAULT_SETTINGS): DayTypeId {
  return settings.weekTypes[weekday(date) - 1] ?? (weekday(date) >= 6 ? 'weekend' : 'zwykly')
}

/** Anchors in templates point at template blocks by their id, or at a session as „session:<id>”. */
export const SESSION_ANCHOR = 'session:'

/** The id a session gets on a day (a day's file answers it by its session's id, an attachment of the day is its own by this). */
export const sessionBlockId = (date: string, sessionId: string) => derivedId(date, 'ses', sessionId)
/** The id a template block gets on a day (a day file cancels or changes it by this id). */
export const templateBlockId = (date: string, templateId: string, blockId: string) => derivedId(date, 'tpl', templateId, blockId)
const lectureBlockId = (date: string, seriesId: string) => derivedId(date, 'lec', seriesId)

/** A session's window on a logical day, as instants (its zone's wall times on the date that falls in the day). */
export function sessionWindow(def: SessionDef, date: string): { start: number; end: number } | null {
  const start0 = dayStart(date)
  const end0 = dayEnd(date)
  for (const d of [date, addDays(date, -1), addDays(date, 1)]) {
    const start = placeWall(def.zone, d, def.startMin)
    if (start >= start0 && start < end0) return { start, end: placeWall(def.zone, d, def.endMin) }
  }
  return null
}

/**
 * How much earlier than usual a session starts in Polish time (minutes, ≤ 0): while the USA has changed its clock and
 * Europe not yet (about 3 weeks a year) both sessions start an hour earlier. „Usual” is the difference of the zones in
 * the middle of January of that year, when both keep standard time.
 */
export function sessionShiftMin(def: SessionDef, at: number): number {
  const now = offsetMin(PL_ZONE, at) - offsetMin(def.zone, at)
  return now - usualDiffMin(def.zone, new Date(at).getUTCFullYear())
}

const byObject = new WeakMap<object, SessionBlockFields | null>()
const byContent = new Map<string, SessionBlockFields | null>()
const CONTENT_MEMO = 256

/**
 * The fields of the template's block of a session (D511, T1419), read once: per object, and per content – the settings of
 * `inputs()` and of a snapshot read again are new objects with the same blocks (a few hundred kept, then forgotten at once).
 */
function blockOfSession(def: SessionDef): SessionBlockFields | null {
  const raw = def.block
  if (!raw || typeof raw !== 'object') return null
  let b = byObject.get(raw)
  if (b !== undefined) return b
  const key = JSON.stringify(raw)
  b = byContent.get(key)
  if (b === undefined) {
    b = sessionBlockFieldsFrom(raw)
    if (byContent.size >= CONTENT_MEMO) byContent.clear()
    byContent.set(key, b)
  }
  byObject.set(raw, b)
  return b
}

/**
 * A session as a block of `date`: fixed, of the session category, placed from its zone and ending at the early close of its
 * markets (as the day's holidays say); null when it does not fall in the day or closes before it starts. A template's
 * session (D511) is its block of the template – its category, variant, name, note, steps and costs – at that place.
 */
export function sessionBlock(def: SessionDef, date: string, holidays: DaySnapshot['holidays']): PlanBlock | null {
  const win = sessionWindow(def, date)
  if (!win) return null
  let end = win.end
  for (const m of def.markets) {
    const h = holidays.find((x) => x.market === m)
    if (h?.earlyCloseAt != null) end = Math.min(end, h.earlyCloseAt)
  }
  if (end <= win.start) return null
  const src = blockOfSession(def)
  return planBlock({
    ...(src ? { variantId: src.variantId, background: src.background, costs: src.costs, bgCostPct: src.bgCostPct, note: src.note, name: src.name, routine: src.routine, steps: src.steps, ...selfRunFrom(src) } : {}),
    id: sessionBlockId(date, def.id),
    categoryId: src?.categoryId ?? SESSION_CATEGORY,
    startMin: Math.round(logicalMinuteOf(date, win.start)),
    durationMin: Math.round((end - win.start) / MINUTE),
    fixed: true,
    origin: 'session',
    sourceId: def.id
  })
}

/** The lectures of the plan held on `date`. */
export function lecturesOn(lectures: readonly LectureSeries[], date: string): LectureSeries[] {
  const wd = weekday(date)
  return lectures.filter((s) => !s.archived && s.weekday === wd && s.from <= date && date <= s.to && !s.exceptions.includes(date))
}

/**
 * Whether a session is kept on this day: your answer, else a template's always (D511, D515 – `daySettingsOf` leaves out one
 * with „nie” on the weekday; „pytaj” without an answer keeps it), a session of the layer by the layer („pytaj” too).
 */
function sessionKept(settings: RulesSettings, type: DayTypeId, date: string, def: SessionDef, dayFile: DayFile | null): boolean {
  const answer = dayFile?.sessions[def.id]
  if (answer) return answer === 'yes'
  if (def.block) return true
  const choice = settings.dayTypes[type].sessions[weekday(date) - 1] ?? 'no'
  return choice !== 'no'
}

/** The deterministic snapshot of a day. */
export function createDay(inp: DayInputs): DaySnapshot {
  const { date, dayFile } = inp
  const inForce = settingsOn(inp.changes, date, inp.at)
  const dayType = dayFile?.dayType ?? defaultDayType(date, inForce)
  // The day's sessions: its template's (D511) and what is left of the layer of sessions of the settings.
  const { settings, tpl } = daySettingsOf(inForce, inp.templates, dayType, date)
  const params = settings.dayTypes[dayType]
  const changes = inp.changes.filter((c) => c.from < date || (c.from === date && (c.at == null || (inp.at != null && c.at <= inp.at)))).map((c) => c.id).sort()

  const blocks: PlanBlock[] = []
  const holidays: DaySnapshot['holidays'] = []
  const seenMarkets = new Set<string>()
  const noteMarket = (market: 'NYSE' | 'CME_FX' | 'UK' | 'PL') => {
    if (seenMarkets.has(market)) return
    seenMarkets.add(market)
    const h = inp.holidays(market, date)
    if (!h.closed && !h.earlyClose && h.names.length === 0) return
    const earlyCloseAt = h.earlyClose ? placeWall(h.earlyClose.zone, date, h.earlyClose.hour * 60 + h.earlyClose.minute) : null
    holidays.push({ market, closed: h.closed, earlyCloseAt, names: h.names })
  }
  noteMarket('PL')

  // The sessions: fixed blocks of the session category, placed from their zone, ending at the market's early close.
  const sessionIds = new Map<string, string>()
  let shift = 0
  for (const def of settings.sessions) {
    // Every session's markets, kept or not: a session added later the same day (an answer „tak”, a change of type)
    // ends at its market's early close too.
    for (const m of def.markets) noteMarket(m)
    if (!sessionKept(settings, dayType, date, def, dayFile)) continue
    const block = sessionBlock(def, date, holidays)
    if (!block) continue
    sessionIds.set(def.id, block.id)
    shift = Math.min(shift, sessionShiftMin(def, placeLogical(date, block.startMin!)))
    blocks.push(block)
  }
  // The markets of the sessions of every template (D511), as of every session of the layer: one a change of type brings from
  // another template ends at its early close.
  for (const m of templateMarkets(inp.templates)) noteMarket(m)

  // The template's blocks; anchors to template blocks and sessions get the day's ids. A block anchored to a session that
  // is not on this day is not on it either (a cancelled session cancels the blocks anchored to it). The template's sessions
  // (D511) are the sessions above – a block anchored to one by its id follows it as „session:<id>” does.
  if (tpl) blocks.push(...templateDayBlocks(tpl.template.id, tpl.version, date, (id) => sessionIds.get(id) ?? null))

  for (const s of lecturesOn(inp.lectures, date)) {
    blocks.push(
      planBlock({
        id: lectureBlockId(date, s.id),
        categoryId: s.categoryId,
        variantId: s.variantId,
        startMin: s.startMin,
        durationMin: s.durationMin,
        fixed: true,
        background: s.background,
        origin: 'lecture',
        sourceId: s.id,
        recorder: s.recorder
      })
    )
  }

  // The series' occurrences (D381) – a special day by the series' own field (D382).
  const occurrences = seriesBlocks(inp.series, date, dayType, inp.holidays)
  blocks.push(...occurrences)

  blocks.sort((a, b) => (a.startMin ?? 1e9) - (b.startMin ?? 1e9) || (a.id < b.id ? -1 : 1))
  const templateWakeMin = params.wakeMin
  // While the sessions start an hour earlier the wake time does too (not before 04:00); your own wake for the day wins.
  const wakeMin = Math.max(4 * 60, templateWakeMin + shift)
  const snapshot: DaySnapshot = {
    dayType,
    // Without the layer the move took and its names (T1419) – rd.json's.
    settings: snapshotSettings(settings),
    templateId: tpl?.template.id ?? null,
    templateFrom: tpl?.version.from ?? null,
    budgetMin: tpl?.version.budgetMin ?? params.budgetMin,
    maxMin: tpl?.version.maxMin ?? params.maxMin,
    maxFromTemplate: tpl?.version.maxMin != null,
    wakeMin,
    templateWakeMin,
    blocks,
    changes,
    holidays,
    series: occurrences.map((b) => b.sourceId!).sort()
  }
  // An occurrence on a place a block of the template takes makes room for itself (D401) – on the axis of the plan; a block
  // the day's file cancels or moves away takes no place (T718).
  if (!occurrences.length) return snapshot
  const nextWakeMin = nextWakeForBedtime(null, null, inp.changes, addDays(date, 1))
  const gone = new Set([...(dayFile?.cancelled ?? []), ...Object.keys(dayFile?.movedTo ?? {})])
  return { ...snapshot, blocks: pushedBySeries(snapshot, date, nextWakeMin, gone) }
}

/**
 * The blocks of a template's version on a day (the template's sessions – its entries – are not among them): ids of the day
 * (`templateBlockId`), anchors to the template's blocks given the day's ids, an anchor to a session (`session:<id>` or an entry,
 * D511) the block of that session on the day (`sessionOf`) – none: the block is not on the day; each block's own cost, length and place of that date
 * and only the blocks the date has (`templateBlocksOn`: D640, D649, D1119). One rule for the day of the template (`createDay`) and for a copy of it into another day („Zastosuj do…”, D540) –
 * every way a version's block becomes a day's.
 */
export function templateDayBlocks(templateId: string, version: TemplateVersion, date: string, sessionOf: (sessionId: string) => string | null): PlanBlock[] {
  // D640, D649, D1119: each block with its own cost, length and place of this date – one the day does not have (put in later, taken out by then) is no
  // block of it; a day's block never has the dated fields.
  const blocks = templateBlocksOn(version, date)
  // The template's entries of the day (D511, T6662), whatever their answer of the day – a second one of a session's id too (T1416): block id →
  // the session's id (`sessionIdOf`, T1406). None of them is a block of the template on the day.
  const entries = new Map(blocks.filter(isSessionEntry).map((b) => [b.id, sessionIdOf(b)]))
  const ids = new Map(blocks.map((b) => [b.id, templateBlockId(date, templateId, b.id)]))
  const out: PlanBlock[] = []
  for (const b of blocks) {
    if (entries.has(b.id)) continue
    let anchor: string | null = null
    if (b.anchor) {
      const session = b.anchor.startsWith(SESSION_ANCHOR) ? b.anchor.slice(SESSION_ANCHOR.length) : (entries.get(b.anchor) ?? null)
      anchor = session != null ? sessionOf(session) : (ids.get(b.anchor) ?? null)
      if (!anchor) continue
    }
    // Beside a block of the version (D492): the same block of the day (T2957 – a version's id is no block of the day; a session's entry – its session).
    const besideSession = b.alongside ? entries.get(b.alongside) : undefined
    const alongside = b.alongside ? (besideSession != null ? sessionOf(besideSession) : (ids.get(b.alongside) ?? null)) : null
    const { besideOf: _of, besideMin: _min, ...own } = b
    // D963 (T5286): its own start after that block goes with it (the pair names the day's block).
    const off = alongside != null ? besideMinOf(b) : 0
    out.push({ ...own, id: ids.get(b.id)!, anchor, alongside, ...(off > 0 ? { besideOf: alongside!, besideMin: off } : {}), startMin: anchor ? null : b.startMin, origin: 'template', sourceId: b.id })
  }
  return out
}

/** The snapshot's blocks with the sessions' answers given after the day was made (spec „Sesje tradingowe”): „nie” takes a session away, „tak” brings one the day was made without. */
function snapshotBlocksOf(snapshot: DaySnapshot, dayFile: DayFile | null): PlanBlock[] {
  const answers = dayFile?.sessions ?? {}
  const blocks = snapshot.blocks.filter((b) => !(b.origin === 'session' && b.sourceId && answers[b.sourceId] === 'no'))
  if (dayFile) blocks.push(...addedSessions(snapshot, dayFile.date, (def) => answers[def.id] === 'yes' && !blocks.some((b) => b.origin === 'session' && b.sourceId === def.id)))
  return blocks
}

/** The sessions of the layer an answer „tak” brings to a day (`which` of them), as blocks of `date` – none in the snapshot. */
function addedSessions(snapshot: DaySnapshot, date: string, which: (def: SessionDef) => boolean): PlanBlock[] {
  return snapshot.settings.sessions.filter(which).flatMap((def) => sessionBlock(def, date, snapshot.holidays) ?? [])
}

/**
 * The blocks the day's snapshot gives, by id, whether in the plan or not: the snapshot's (also one cancelled for the day)
 * and the sessions an answer „tak” may add (in no snapshot) – a block taken out of the plan after it began (D336) is named
 * by its entry (D338). Counted once, at the first look.
 */
export function snapshotEntries(snapshot: DaySnapshot, date: string): (id: string) => PlanBlock | null {
  let byId: Map<string, PlanBlock> | null = null
  return (id) => {
    byId ??= new Map([...addedSessions(snapshot, date, () => true), ...snapshot.blocks].map((b) => [b.id, b]))
    return byId.get(id) ?? null
  }
}

/**
 * The blocks of a plan (by id) without those that can never start: in a cycle of anchors (anchored to itself, or A→B→A), or anchored to a block that is not
 * there – and with it the ones after it (repeated: chains of anchors). `elsewhere` – an anchor outside the plan that counts all the same.
 */
export function dropLost(out: Map<string, PlanBlock>, elsewhere: (anchor: string) => boolean = () => false): void {
  const cyclic = new Set<string>()
  for (const [id, b] of out) {
    const seen = new Set<string>([id])
    for (let a = b.anchor; a != null; a = out.get(a)?.anchor ?? null) {
      if (seen.has(a)) {
        cyclic.add(id)
        break
      }
      seen.add(a)
    }
  }
  for (const id of cyclic) out.delete(id)
  for (let changed = true; changed; ) {
    changed = false
    for (const [id, b] of out) {
      if (b.anchor && !out.has(b.anchor) && !elsewhere(b.anchor)) {
        out.delete(id)
        changed = true
      }
    }
  }
}

/**
 * The plan of a day: the snapshot's blocks with your edits laid over them – a block of the file replaces the snapshot's
 * block of the same id, cancelled and moved-away blocks leave, new blocks join; a block anchored to one that left leaves
 * with it.
 */
export function dayPlan(snapshot: DaySnapshot, dayFile: DayFile | null): PlanBlock[] {
  const own = new Map((dayFile?.blocks ?? []).map((b) => [b.id, b]))
  const gone = new Set([...(dayFile?.cancelled ?? []), ...Object.keys(dayFile?.movedTo ?? {})])
  // The answers of the session layer given after the day was made: „nie” takes a session away (and what is anchored to
  // it), „tak” brings one the day was made without (spec „Sesje tradingowe”).
  const snapshotBlocks = snapshotBlocksOf(snapshot, dayFile)
  const shift = wakeShift(snapshot, dayFile, snapshotBlocks, own)
  const out = new Map<string, PlanBlock>()
  for (const b of snapshotBlocks) if (!gone.has(b.id)) out.set(b.id, own.get(b.id) ?? shift(b))
  // A session of the file (one a change of type brought, D511 – none of the snapshot's sessions to bring back) leaves by „nie” too.
  const answers = dayFile?.sessions ?? {}
  for (const b of own.values()) if (!gone.has(b.id) && !out.has(b.id) && !(b.origin === 'session' && b.sourceId && answers[b.sourceId] === 'no')) out.set(b.id, b)
  dropLost(out)
  return [...out.values()].map((b) => withDayTicks(b, dayFile))
}

/**
 * The blocks of the day's templates its file puts elsewhere than the day would have them (D1119): another hour, „po bloku”, beside another block. One the
 * file holds for another change (its length, its note) stands where its template and the day's wake put it. By the day's ids.
 */
export function movedOfTemplate(snapshot: DaySnapshot, dayFile: DayFile | null): string[] {
  const own = new Map((dayFile?.blocks ?? []).filter((b) => b.origin === 'template').map((b) => [b.id, b]))
  if (!own.size) return []
  const shift = wakeShift(snapshot, dayFile, snapshotBlocksOf(snapshot, dayFile), new Map(dayFile!.blocks.map((b) => [b.id, b])))
  return snapshot.blocks.flatMap((b) => {
    const mine = own.get(b.id)
    return mine && !samePlace(placeOf(shift(b)), placeOf(mine)) ? [b.id] : []
  })
}

/**
 * A block of the plan with its steps as the day has them (D440, T786): the list read as a file's (a block of a snapshot
 * of the log is raw – one written by a version without steps has none), each step ticked by the day's file. Unchanged
 * blocks stay the same objects.
 */
function withDayTicks(b: PlanBlock, dayFile: DayFile | null): PlanBlock {
  const raw = (b as { steps?: unknown }).steps
  // A file made by hand (a test, an import) may lack the field – no ticks then.
  const ticks = dayFile?.stepsDone?.[b.id]
  if (!Array.isArray(raw) || raw.length === 0) return Array.isArray(raw) ? b : { ...b, steps: [] }
  // A list read already (a file's, a template's, a series') has `done` on every step; a raw one of the log is read here.
  const steps = withDone(raw.every((s) => typeof s?.done === 'boolean') ? b.steps : stepsFrom(raw), new Set(ticks ?? []))
  return steps.every((s, i) => s === b.steps[i]) && steps.length === b.steps.length ? b : { ...b, steps }
}

/**
 * The morning follows the day's wake (spec „Pobudkę możesz ustawić osobno”): the morning routine and the blocks planned
 * before the first fixed block (in a day without fixed blocks: every flexible one) move by the difference between the
 * day's wake and the template's, also in the weeks of the session shift; fixed blocks stay at their times (the plan shows
 * collisions). Only blocks of the snapshot you have not changed for the day move here; the blocks you placed move once,
 * when you change the wake (`wakeShifted`, D334) – a block added after that keeps its time.
 */
function wakeShift(snapshot: DaySnapshot, dayFile: DayFile | null, blocks: readonly PlanBlock[], own: ReadonlyMap<string, PlanBlock>): (b: PlanBlock) => PlanBlock {
  const delta = dayWakeMin(snapshot, dayFile) - snapshot.templateWakeMin
  if (delta === 0) return (b) => b
  const firstFixed = boundOf(blocks, own)
  return (b) => {
    const startMin = wakeShiftedStart(b, delta, firstFixed)
    return startMin == null ? b : { ...b, startMin }
  }
}

/** The first fixed block that bounds the morning: of the snapshot's blocks (yours over them) and yours – counted with the cancelled and moved away ones, as the morning has always followed the wake. */
function boundOf(blocks: readonly PlanBlock[], own: ReadonlyMap<string, PlanBlock>): number {
  return firstFixedStart([...blocks.map((b) => own.get(b.id) ?? b), ...own.values()])
}

/** The same bound for the blocks you placed (`wakeShifted`, D334): one rule for the snapshot's and for yours. */
export function morningBound(snapshot: DaySnapshot, dayFile: DayFile | null): number {
  return boundOf(snapshotBlocksOf(snapshot, dayFile), new Map((dayFile?.blocks ?? []).map((b) => [b.id, b])))
}

/** The start of the first fixed block of a plan, Infinity without one: what the morning that follows the wake is bounded by. */
export function firstFixedStart(plan: readonly PlanBlock[]): number {
  return Math.min(Number.POSITIVE_INFINITY, ...plan.filter((b) => b.fixed && b.startMin != null).map((b) => b.startMin!))
}

/**
 * Where a day's wake, `delta` minutes later (earlier) than the template's, puts a block: only a flexible block with a
 * start of its own, before `firstFixed`, moves – kept in the logical day; null: it keeps its place. One rule for the
 * blocks of the snapshot (`dayPlan`) and for the blocks you placed (`wakeShifted`, D334).
 */
export function wakeShiftedStart(b: Pick<PlanBlock, 'fixed' | 'anchor' | 'startMin' | 'durationMin'>, delta: number, firstFixed: number): number | null {
  if (delta === 0 || b.fixed || b.anchor || b.startMin == null || b.startMin >= firstFixed) return null
  const startMin = Math.max(PLAN_MIN, Math.min(PLAN_MAX - b.durationMin, b.startMin + delta))
  return startMin === b.startMin ? null : startMin
}

/**
 * The start a block of the template needs for a day to show it at `dayMin` – the inverse of `wakeShiftedStart` (the day's
 * wake `delta` minutes from the template's moves a flexible block of its own hour that starts before `firstFixed`): what
 * the axis of a template shows is written in the template's hours. Fixed and anchored blocks, and a place from the first
 * fixed block on, keep `dayMin` – a block put after the first fixed block stays after it, also where a start before it
 * would show there too (`delta` > 0). A place before it is the template's hour `delta` away. A day whose wake is earlier
 * (`delta` < 0) shows no block of the morning in the last `-delta` minutes before the first fixed block: a place there
 * gets the first fixed block's start, the first place after it the day can show. A moved morning block is shown at most at
 * the day's last start for its length (`PLAN_MAX` less its length – the cut of `wakeShiftedStart`) and at the template's
 * last start moved (`PLAN_MAX` + `delta`): a place after that takes the earlier of them. Kept in the logical day;
 * `shiftedStart(unshiftedStart(D))` is where the day shows the block, and again the same place for it.
 */
export function unshiftedStart(b: Pick<PlanBlock, 'fixed' | 'anchor' | 'durationMin'>, dayMin: number, delta: number, firstFixed: number): number {
  if (delta === 0 || b.fixed || b.anchor || dayMin >= firstFixed) return dayMin
  const shown = Math.min(dayMin, PLAN_MAX - b.durationMin)
  const startMin = Math.max(PLAN_MIN, Math.min(PLAN_MAX, shown - delta))
  return startMin < firstFixed ? startMin : firstFixed
}

/** Where a day whose wake is `delta` minutes from the template's shows a block the template starts at `startMin` (`wakeShiftedStart`). */
export function shiftedStart(b: Pick<PlanBlock, 'fixed' | 'anchor' | 'durationMin'>, startMin: number, delta: number, firstFixed: number): number {
  return wakeShiftedStart({ ...b, startMin }, delta, firstFixed) ?? startMin
}

/** The wake time of a day: your own for the day, else the snapshot's (with the session shift). */
export function dayWakeMin(snapshot: DaySnapshot, dayFile: DayFile | null): number {
  return dayFile?.wakeMin ?? snapshot.wakeMin
}

/**
 * The wake time a day's bedtime is read from (spec „Bazowa pora snu”): the next day's own wake, else its type's – the
 * shift of the session weeks never changes the bedtime of the day before.
 */
export function nextWakeForBedtime(nextSnapshot: DaySnapshot | null, nextFile: DayFile | null, changes: readonly SettingsChange[], nextDate: string): number {
  if (nextFile?.wakeMin != null) return nextFile.wakeMin
  if (nextSnapshot) return nextSnapshot.templateWakeMin
  const settings = settingsOn(changes, nextDate)
  const type = nextFile?.dayType ?? defaultDayType(nextDate, settings)
  return settings.dayTypes[type].wakeMin
}
