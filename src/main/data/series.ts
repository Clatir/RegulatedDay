/**
 * The changes of series for the main window (OPS1, D381, D382, D401): a new series from a block, a change and a removal by
 * scope („Tylko to · To i następne · Cała seria”), an end, the morning's answer about a special day, and „Cofnij” of one
 * of them. Each reads the records as this computer sees them (the files with your queued edits), counts the change with
 * the pure functions of `engine/series.ts`, and sends the records it touches – the series and the days' files – as one
 * edit of the queue (A3-15: on its disk all of them or none). Days gone by are never written; today's occurrence only
 * while it has not begun.
 */
import type { EditEntry, EditOutcome, RawRecord, SeriesResult, SeriesScope, SeriesUndoFile } from '@shared/api'
import { dayRaw, isRaw, putBlock, setCancelled, takeBlock, type Raw } from '@shared/data/dayEdits'
import { recordEdit, sameContentAs } from '@shared/data/merge'
import { classify, paths } from '@shared/data/paths'
import { dayContextOf } from '@shared/engine/context'
import type { HolidayLookup } from '@shared/engine/createDay'
import { computeDay } from '@shared/engine/day'
import { plannedStartMin } from '@shared/engine/planEdit'
import {
  SERIES_OFF,
  SeriesEditError,
  blockNotSeries,
  changedFrom,
  endedOn,
  newSeries,
  occurrenceVersion,
  seriesAnswerRaw,
  seriesBlockId,
  seriesBlocks,
  todayOccurrenceEdit,
  withEnd,
  type SeriesPatch,
  type TodayDay,
  withStepsOp
} from '@shared/engine/series'
import { featureOn } from '@shared/model/features'
import { rdFrom } from '@shared/model/rd'
import { ROUTINE_BROKEN_TEXT, ROUTINE_UNREAD_TEXT, SETTINGS_UNREAD_TEXT, routineList, type RoutinesNow } from '@shared/model/routineSteps'
import { sameStepList, stepOpFrom, type StepOp } from '@shared/model/steps'
import { newId } from '@shared/model/ids'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import {
  DEFAULT_SPECIAL,
  SERIES_BLOCK_FIELDS,
  SERIES_COUNT_MAX,
  SPECIAL_DAYS,
  seriesBlockFrom,
  seriesJson,
  seriesOfBlock,
  seriesPlans,
  seriesLast,
  seriesRuleFrom,
  seriesVersionOn,
  typeOfDays,
  type Series,
  type SeriesBlock,
  type SeriesPlan,
  type SpecialDays
} from '@shared/model/series'
import type { DayTypeId } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { addDays, isIsoDate } from '@shared/time/zone'
import { UnknownRecordError, type DataFolder, type Inputs } from './folder'
import { ATTACHMENTS_UNREAD_TEXT, attachmentFrom, attachmentJson, attachmentRel, type Attachment } from '@shared/model/attachment'

export interface SeriesIo {
  folder: DataFolder
  holidays: HolidayLookup
  /** The window's edit (the hub's: the queue, then the window told). */
  edit: (entries: EditEntry[]) => Promise<EditOutcome[]>
}

const SCOPES: readonly SeriesScope[] = ['only', 'following', 'all']

/**
 * The records one change touches: each read once (as this computer sees it), its new content kept until the edit. A record
 * that goes with others (`needs` – an attachment taken with its block, T923) is laid by the queue only once they are.
 */
class Touched {
  private readonly files = new Map<string, { before: RawRecord | null; after: RawRecord | null; needs?: readonly string[] }>()
  constructor(private readonly folder: DataFolder) {}

  /** A record as it was before the change and as the change leaves it (undefined – not read by it). */
  change(rel: string): { before: RawRecord | null; after: RawRecord | null } | undefined {
    return this.files.get(rel)
  }

  async get(rel: string): Promise<RawRecord | null> {
    const had = this.files.get(rel)
    if (had) return had.after
    let before: RawRecord | null
    try {
      before = (await this.folder.recordView(rel)) ?? null
    } catch {
      // There but not readable now: never edited as a new file (its every field would meet the one on the disk).
      throw new SeriesEditError('invalid', 'Plik jest teraz nieczytelny – nic nie zostało zapisane, spróbuj za chwilę.')
    }
    this.files.set(rel, { before, after: before })
    return before
  }

  set(rel: string, after: RawRecord | null, needs?: readonly string[]): void {
    const had = this.files.get(rel)
    this.files.set(rel, { before: had ? had.before : null, after, ...(needs?.length ? { needs } : {}) })
  }

  /** The edit's entries – those that go with others after them, with their places (`EditEntry.after`) – and the „Cofnij”. */
  entries(): { entries: EditEntry[]; undo: SeriesUndoFile[] } {
    const entries: EditEntry[] = []
    const undo: SeriesUndoFile[] = []
    const at = new Map<string, number>()
    const ordered = [...this.files].sort(([, x], [, y]) => (x.needs ? 1 : 0) - (y.needs ? 1 : 0))
    for (const [rel, { before, after, needs }] of ordered) {
      const e = recordEdit(rel, before, after)
      if (!e) continue
      // Only those written by this edit: one unchanged is laid already.
      const deps = (needs ?? []).map((r) => at.get(r)).filter((i): i is number => i != null)
      at.set(rel, entries.length)
      entries.push(deps.length ? { ...e, after: deps } : e)
      undo.push({ rel, before, after })
    }
    return { entries, undo }
  }
}

/** What every change starts from: today, the inputs as this computer sees them, the series and how their counts read days. */
interface Base {
  today: string
  now: number
  inp: Inputs
  list: Series[]
  /** The own types of days the counts read – those of `inputs` and those read for the series a change makes (`ensureTypes`). */
  days: Record<string, DayTypeId>
  /** The days read for this change (also those without a type of their own): a second count never reads them again. */
  seen: Map<string, DayTypeId | null>
}

const INPUTS_UNREAD_TEXT = 'Części danych nie da się teraz odczytać – nic nie zostało zapisane, spróbuj za chwilę.'

async function baseOf(io: SeriesIo): Promise<Base> {
  const now = io.folder.clock.now()
  const inp = await io.folder.inputs(true).catch((e: unknown) => {
    // Not readable now, said in words (a broken file says so itself).
    if (e instanceof UnknownRecordError && e.broken) throw e
    throw new SeriesEditError('invalid', e instanceof UnknownRecordError && e.rel === paths.settings ? SETTINGS_UNREAD_TEXT : INPUTS_UNREAD_TEXT)
  })
  return { today: logicalDayOf(now), now, inp, list: inp.series.map((p) => p.series), days: { ...inp.seriesDays }, seen: new Map(Object.entries(inp.seriesDays)) }
}

const typeOf = (b: Base) => typeOfDays(b.inp.changes, (d) => b.days[d] ?? null)

/**
 * The types of the days the counts of `list` read, from their files (T717) – a series a change makes or gives a count is
 * counted from the same files as `inputs()` counts it afterwards (never by the weekdays only).
 */
async function ensureTypes(io: SeriesIo, b: Base, list: readonly Series[]): Promise<void> {
  Object.assign(b.days, await io.folder.countTypes(list, b.inp.changes, true, b.seen))
}
const plansOf = (io: SeriesIo, b: Base, list: readonly Series[]): SeriesPlan[] => seriesPlans(list, typeOf(b), io.holidays)

/** A day as this computer counts it now, with `raw` as its file (the file as the change leaves it so far). */
async function dayOf(io: SeriesIo, b: Base, date: string, raw: RawRecord | null): Promise<TodayDay> {
  const read = await io.folder.readDay(date)
  const nextFile = await io.folder.dayFile(addDays(date, 1), true).catch(() => null)
  const ctx = dayContextOf(b.inp, { date, events: read.events, dayFile: raw ? dayFileFrom(raw, date) : null, nextFile }, io.holidays, b.now)
  return { ctx, state: computeDay(ctx) }
}

/**
 * The routines and whether „Rutyny” are put away, for a change of a series' steps (D1130, `ownStepsChanged`) – as this computer has the settings now; not readable –
 * nothing is written: a list without the steps of a routine you do not see would take them off every occurrence to come. Nor of a routine there but not readable now, or
 * not come from OneDrive yet (`goneRecords`, T6892).
 */
async function routinesNow(io: SeriesIo, b: Base, op: StepOp | undefined): Promise<RoutinesNow | undefined> {
  if (!op) return undefined
  const rd = await io.folder.recordView(paths.settings).then((raw) => rdFrom(raw ?? undefined), () => null)
  const named = b.list.flatMap((s) => s.versions.map((v) => v.block.routine)).filter((id) => id != null)
  const gone = new Set(await io.folder.goneRecords(named.map((id) => paths.record('routine', id))))
  const unread = (id: string) => {
    const rel = paths.record('routine', id)
    return gone.has(rel) ? null : io.folder.records.problems.has(rel) ? ROUTINE_BROKEN_TEXT : ROUTINE_UNREAD_TEXT
  }
  return { routines: b.inp.routines, away: rd && !featureOn(rd, 'routines'), unread }
}

const begun = (day: TodayDay, id: string): boolean => {
  const f = day.state.facts.blocks.get(id)
  return !!f && (f.startedAt != null || f.runs.length > 0)
}

/**
 * Today's occurrence of the series of `root` written as the change leaves the series (`next` – the series after it): it
 * comes, changes or goes in today's file, and pushes apart what is after it (`todayOccurrenceEdit`); `remove` – a removal
 * or an end (also one changed today goes). `listed` – a change of its steps, as a day's entry takes it: today's list never goes back to the routine's (T6894).
 */
async function today(io: SeriesIo, b: Base, t: Touched, root: string, next: readonly Series[], remove = false, own: { was: PlanBlock; next: PlanBlock } | null = null, listed: ((b: PlanBlock) => PlanBlock) | null = null): Promise<void> {
  const rel = paths.day(b.today)
  const raw = await t.get(rel)
  const day = await dayOf(io, b, b.today, raw)
  const id = seriesBlockId(b.today, root)
  const type = day.ctx.snapshot.dayType
  // The routine's list today keeps where the series follows the routine (T6894) is no change of its day: it stays, and the rest goes with the series.
  const had = raw ? dayFileFrom(raw, b.today).blocks.find((x) => x.id === id)?.steps : undefined
  const itsList = (x: PlanBlock) => had && !x.steps.length && b.inp.routines.some((r) => r.id === x.routine && sameStepList(had, routineList(r, 'normal')))
  const occurrence = (plans: readonly SeriesPlan[]): PlanBlock | null => {
    const x = seriesBlocks(plans.filter((p) => p.series.root === root), b.today, type, io.holidays).find((y) => y.id === id)
    return x ? (itsList(x) ? { ...x, steps: had! } : x) : null
  }
  // `own`: today is the day it is changed from – its own entry with the changed fields (T715).
  const was = own?.was ?? occurrence(b.inp.series)
  const occ = occurrence(plansOf(io, b, next))
  const now = own?.next ?? (occ && was && listed ? { ...occ, steps: listed(was).steps } : occ)
  const after = todayOccurrenceEdit(raw, day, id, was, now, remove)
  if (after) t.set(rel, after)
}

/**
 * The occurrences changed on their days that a removal or an end took out of the days' files (id → the file it left), and
 * those begun today that stayed.
 */
interface Dropped {
  dropped: Map<string, Set<string>>
  kept: Set<string>
}

/**
 * The days of `s` before the change when another record shares its root (an older split into parts, T702, T849, T924):
 * what its removal or end takes stays within them – the other part's go on. Null – no other part, no bound.
 */
function partDays(b: Base, s: Series): { start: string; last: string | null } | null {
  if (!b.inp.series.some((p) => p.series.root === s.root && p.series.id !== s.id)) return null
  return { start: s.start, last: b.inp.series.find((p) => p.series.id === s.id)?.last ?? null }
}

/** A day of `s` from `from` on, within its part's days (`partDays`). */
const ofPart = (part: ReturnType<typeof partDays>, from: string) => (date: string) => date >= from && (!part || (date >= part.start && (part.last == null || date <= part.last)))

/**
 * The occurrences of `s` changed on their days („Tylko to”) from `from` on – an exception on its own day or one moved to
 * another – taken out of the days' files with a removal or an end (D381: the series is gone from that day on); of an
 * older part, only those of its own days (`partDays`). Today's goes with `today` (it may have begun).
 */
async function dropChanged(io: SeriesIo, b: Base, t: Touched, s: Series, from: string): Promise<Dropped> {
  const out: Dropped = { dropped: new Map(), kept: new Set() }
  const root = s.root
  const inPart = ofPart(partDays(b, s), from)
  const own = seriesBlockId(b.today, root)
  let dates: string[]
  try {
    // From today: one of `from` on may have been moved to an earlier day (never to a day gone by – those never change).
    dates = await io.folder.dayDatesFrom(b.today)
  } catch {
    throw new SeriesEditError('invalid', 'Folderu dni nie da się teraz odczytać – nic nie zostało zapisane, spróbuj za chwilę.')
  }
  for (const date of dates) {
    const rel = paths.day(date)
    const raw = await t.get(rel)
    if (!raw) continue
    const file = dayFileFrom(raw, date)
    const dayOfOcc = (x: PlanBlock) => x.movedFrom ?? date
    const gone = file.blocks.filter((x) => x.origin === 'series' && x.sourceId === root && inPart(dayOfOcc(x)) && !(date === b.today && x.id === own))
    if (!gone.length) continue
    // Today: one that has begun stays (it is part of the day's history).
    const day = date === b.today ? await dayOf(io, b, date, raw) : null
    let next: Raw = raw
    for (const x of gone) {
      if (day && begun(day, x.id)) {
        out.kept.add(x.id)
        continue
      }
      next = takeBlock(next, x.id)
      // One id may leave two files (its entry on its own day and a copy moved to another, T932).
      out.dropped.set(x.id, new Set([...(out.dropped.get(x.id) ?? []), rel]))
    }
    if (next !== raw) t.set(rel, next)
  }
  return out
}

const isScope = (v: unknown): v is SeriesScope => typeof v === 'string' && (SCOPES as readonly string[]).includes(v)

/** The patch from the window (untrusted): only fields it may have, each checked; null – not one. */
function patchFrom(v: unknown, start: string): SeriesPatch | null {
  if (!isRaw(v)) return null
  const out: SeriesPatch = {}
  if (v.block !== undefined) {
    if (!isRaw(v.block)) return null
    out.block = v.block as SeriesPatch['block']
  }
  if (v.stepsOp !== undefined) {
    const op = stepOpFrom(v.stepsOp)
    if (!op) return null
    out.stepsOp = op
  }
  if (v.rule !== undefined) {
    const rule = seriesRuleFrom(v.rule, start)
    if (!rule) return null
    out.rule = rule
  }
  if (v.special !== undefined) {
    if (!(SPECIAL_DAYS as readonly unknown[]).includes(v.special)) return null
    out.special = v.special as SpecialDays
  }
  if (v.until !== undefined) {
    if (v.until !== null && !isIsoDate(v.until)) return null
    out.until = v.until as string | null
  }
  if (v.count !== undefined) {
    if (v.count !== null && !(typeof v.count === 'number' && Number.isInteger(v.count) && v.count >= 1 && v.count <= SERIES_COUNT_MAX)) return null
    out.count = v.count as number | null
  }
  return out
}

/**
 * A patch's block checked over the version in force on `from` (as a block of a file): only the fields it changes, with
 * their values as read (T715 – a later version keeps what else it has); null – not a block.
 */
function blockPatched(s: Series, patch: SeriesPatch, from: string): SeriesPatch | null {
  if (!patch.block) return patch
  const full = seriesBlockFrom({ ...(seriesVersionOn(s, from) ?? s.versions[0]!).block, ...patch.block })
  if (!full) return null
  const block: Record<string, unknown> = {}
  // D648: „Nie licz do energii” taken back is written as null (a version's block without it – as its routine and subcategory).
  for (const k of SERIES_BLOCK_FIELDS) if (k in patch.block) block[k] = full[k] ?? null
  return { ...patch, block: block as Partial<SeriesBlock> }
}

/** The series a target names, with the occurrence when it names one (a block of a day). */
async function targetOf(io: SeriesIo, b: Base, v: unknown): Promise<{ series: Series; date: string | null; block: PlanBlock | null; day: TodayDay | null }> {
  if (isRaw(v) && typeof v.seriesId === 'string') {
    const s = b.list.find((x) => x.id === v.seriesId)
    if (!s) throw new SeriesEditError('notFound', 'Tej serii już nie ma.')
    return { series: s, date: null, block: null, day: null }
  }
  if (!isRaw(v) || !isIsoDate(v.date) || typeof v.blockId !== 'string') throw new SeriesEditError('invalid', 'Nie wiadomo, której serii dotyczy zmiana.')
  const day = await dayOf(io, b, v.date, (await io.folder.recordView(paths.day(v.date)).catch(() => undefined)) ?? null)
  const block = day.ctx.plan.find((x) => x.id === v.blockId) ?? null
  const s = block ? seriesOfBlock(b.list, block, v.date) : null
  if (!block || !s) throw new SeriesEditError('notFound', 'Tego bloku serii już nie ma w planie dnia.')
  return { series: s, date: v.date, block, day }
}

/** The change written: every record as one edit; a refusal – nothing written, with why. */
async function run(io: SeriesIo, fn: (t: Touched) => Promise<string | null>, folder: DataFolder): Promise<SeriesResult> {
  const t = new Touched(folder)
  let seriesId: string | null
  try {
    seriesId = await fn(t)
  } catch (e) {
    if (e instanceof SeriesEditError) return { ok: false, error: e.message, code: e.code, seriesId: null, outcomes: [], undo: [] }
    throw e
  }
  const { entries, undo } = t.entries()
  const outcomes = entries.length ? await io.edit(entries) : []
  const ok = outcomes.every((o) => o.status === 'applied' || o.status === 'waiting')
  return { ok, error: null, code: null, seriesId, outcomes, undo: ok ? undo : [] }
}

const rel = (s: Series) => paths.record('series', s.id)

async function putSeries(t: Touched, s: Series): Promise<void> {
  t.set(rel(s), seriesJson(s, await t.get(rel(s))))
}

/**
 * „Powtarzaj” (D381): a new series from a block of `date`. It starts on its day (a day gone by – today; a block of today
 * that has begun – tomorrow, the block stays as it is). When its rule falls on that day, the block becomes the first
 * occurrence: taken out of its day (a block of the template cancelled) – today the occurrence is written into the file.
 */
export function seriesCreate(io: SeriesIo, input: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      if (!isRaw(input) || !isIsoDate(input.date) || typeof input.blockId !== 'string') throw new SeriesEditError('invalid', 'Nie wiadomo, z którego bloku zrobić serię.')
      const b = await baseOf(io)
      const date = input.date
      const raw = await t.get(paths.day(date))
      const day = await dayOf(io, b, date, raw)
      const block = day.ctx.plan.find((x) => x.id === input.blockId)
      if (!block) throw new SeriesEditError('notFound', 'Tego bloku już nie ma w planie dnia.')
      const why = blockNotSeries(block)
      if (why) throw why
      const startMin = plannedStartMin(block, day.ctx.plan)
      if (startMin == null) throw new SeriesEditError('noStart', 'Blok bez własnej godziny nie powtarza się w serii.')
      const begunToday = date === b.today && begun(day, block.id)
      const start = date < b.today ? b.today : begunToday ? addDays(b.today, 1) : date
      const rule = seriesRuleFrom(input.rule, start)
      if (!rule) throw new SeriesEditError('invalid', 'Reguła powtarzania jest niepełna.')
      const special = (SPECIAL_DAYS as readonly unknown[]).includes(input.special) ? (input.special as SpecialDays) : DEFAULT_SPECIAL
      const until = isIsoDate(input.until) ? input.until : null
      const count = typeof input.count === 'number' && Number.isInteger(input.count) && input.count >= 1 && input.count <= SERIES_COUNT_MAX ? input.count : null
      // Its end is counted by `inputs()` from the days' files; what this change writes needs only its first days – the
      // block's day and today are its first occurrence each, before any count can end it.
      const s = newSeries(newId(10), seriesBlockFromPlan(block, startMin), start, rule, special, { until, count })
      await putSeries(t, s)
      const next = [...b.list, s]
      const plan = plansOf(io, b, next).find((p) => p.series.id === s.id)!
      // The block is the first occurrence on its day: it leaves for the occurrence (a block of the snapshot is cancelled).
      if (start === date && occurrenceVersion(plan, date, day.ctx.snapshot.dayType, io.holidays)) {
        const inSnapshot = day.ctx.snapshot.blocks.some((x) => x.id === block.id)
        const base = dayRaw(raw, date)
        t.set(paths.day(date), inSnapshot ? setCancelled(base, block.id, true) : takeBlock(base, block.id))
      }
      if (start <= b.today) await today(io, b, t, s.root, next)
      return s.id
    },
    io.folder
  )
}

const seriesBlockFromPlan = (b: PlanBlock, startMin: number) => seriesBlockFrom({ ...b, startMin })!

/**
 * A change by its scope (D381): „Tylko to” – the occurrence's own block in its day's file (as a block of the template is
 * changed); „Cała seria” – a version from today (the series' first day when it starts later); „To i następne” – a version
 * from the occurrence's day (today at the earliest; T715 – the series stays one record, its later versions get the change
 * too). The day it is changed from gets the changed fields in its own entry; today's occurrence follows while it has not
 * begun and was not changed on its day.
 */
export function seriesChange(io: SeriesIo, target: unknown, scope: unknown, patch: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      if (!isScope(scope)) throw new SeriesEditError('invalid', 'Nie wiadomo, czego dotyczy zmiana.')
      const b = await baseOf(io)
      const tg = await targetOf(io, b, target)
      const s = tg.series
      const p0 = patchFrom(patch, b.today)
      const now = await routinesNow(io, b, p0?.stepsOp)
      if (scope === 'only') {
        if (!tg.date || !tg.block || !p0 || (!p0.block && !p0.stepsOp)) throw new SeriesEditError('invalid', '„Tylko to” zmienia jedno wystąpienie – wybierz blok dnia.')
        // The occurrence's list changed by the op as the day holds it now (T790).
        const listed = withStepsOp(tg.block, p0.stepsOp, now, true)
        if ('error' in listed) throw new SeriesEditError('invalid', listed.error)
        // The occurrence's own fields with the change (checked as a block of a file).
        const own = seriesBlockFrom({ ...listed, ...p0.block, startMin: p0.block?.startMin ?? plannedStartMin(tg.block, tg.day!.ctx.plan) })
        if (!own) throw new SeriesEditError('invalid', 'Zmiana bloku jest niepełna.')
        const r = paths.day(tg.date)
        t.set(r, putBlock(dayRaw(await t.get(r), tg.date), { ...tg.block, ...own, anchor: null }))
        return s.id
      }
      // „Cała seria” from today, „To i następne” from the occurrence's day (today at the earliest): one series, a version
      // from that day (T715) – never parts of a series that could overlap.
      const from = scope === 'all' ? b.today : tg.date && tg.date > b.today ? tg.date : b.today
      const p = p0 && blockPatched(s, p0, from < s.start ? s.start : from)
      if (!p) throw new SeriesEditError('invalid', 'Zmiana serii jest niepełna.')
      let changed = changedFrom(s, from, p, now)
      const lastBefore = b.inp.series.find((x) => x.series.id === s.id)?.last ?? null
      const endChanged = p.until !== undefined || p.count !== undefined
      if (endChanged) {
        // What the days before today reached is counted from their files (T717), with the end as the change sets it.
        const end = { until: p.until !== undefined ? p.until : changed.until, count: p.count !== undefined ? p.count : changed.count }
        await ensureTypes(io, b, [{ ...changed, count: SERIES_COUNT_MAX, until: addDays(b.today, -1) }, { ...changed, ...end }])
        changed = withEnd(changed, p, b.today, lastBefore, typeOf(b), io.holidays)
      }
      await ensureTypes(io, b, [changed])
      await putSeries(t, changed)
      const next = b.list.map((x) => (x.id === s.id ? changed : x))
      // The day you change it from gets the changed fields in its own entry too (an occurrence pushed or dragged there, T715);
      // the other days with an entry keep theirs (D381). Today through `todayOccurrenceEdit`: it pushes apart what is after it.
      const tb = tg.block
      const entryOf = async (date: string) => dayFileFrom((await t.get(paths.day(date))) ?? {}, date).blocks.find((x) => x.id === tb!.id) ?? null
      const own = tg.date && tb && (p.block || p.stepsOp) && tg.date >= b.today && !(tg.date === b.today && tg.day && begun(tg.day, tb.id)) ? await entryOf(tg.date) : null
      // Its own entry with the change: the fields, and the op on the entry's own list (refused there – the list as it was).
      const listed = (x: PlanBlock): PlanBlock => {
        const out = withStepsOp(x, p.stepsOp, now, true)
        return 'error' in out ? x : out
      }
      const ownAfter = own && listed({ ...own, ...p.block })
      if (own && ownAfter && tg.date! > b.today) {
        const r = paths.day(tg.date!)
        t.set(r, putBlock(dayRaw(await t.get(r), tg.date!), ownAfter))
      }
      if (own && ownAfter && tg.date === b.today) await today(io, b, t, s.root, next, false, { was: own, next: ownAfter })
      else await today(io, b, t, s.root, next, false, null, p.stepsOp ? listed : null)
      // An end moved earlier takes the occurrences changed on their days after it, as „Zakończ serię” does (D404) – with
      // their own attachments (D421, T920).
      const lastAfter = seriesLast(changed, typeOf(b), io.holidays)
      if (endChanged && lastAfter != null && (lastBefore == null || lastAfter < lastBefore)) {
        const after = addDays(lastAfter, 1)
        await removeSeriesAttachments(io, b, t, s, after, await dropChanged(io, b, t, s, after), false)
      }
      return s.id
    },
    io.folder
  )
}

/**
 * A removal by its scope (D381): „Tylko to” – the occurrence cancelled on its day (one moved there – taken out); „To i
 * następne” – the series ends the day before the occurrence (today at the earliest), from its first day – removed;
 * „Cała seria” – it ends yesterday (the day before its first day when it starts later) and leaves the list. Today's
 * occurrence goes while it has not begun (begun – the series ends today), the occurrences changed on their days from
 * then on go too.
 */
export function seriesRemove(io: SeriesIo, target: unknown, scope: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      if (!isScope(scope)) throw new SeriesEditError('invalid', 'Nie wiadomo, czego dotyczy usunięcie.')
      const b = await baseOf(io)
      const tg = await targetOf(io, b, target)
      const s = tg.series
      if (scope === 'only') {
        if (!tg.date || !tg.block || !tg.day) throw new SeriesEditError('invalid', '„Tylko to” usuwa jedno wystąpienie – wybierz blok dnia.')
        if (begun(tg.day, tg.block.id)) throw new SeriesEditError('begun', 'To wystąpienie już się zaczęło – usuń je w planie dnia.')
        const r = paths.day(tg.date)
        const base = dayRaw(await t.get(r), tg.date)
        t.set(r, tg.day.ctx.snapshot.blocks.some((x) => x.id === tg.block!.id) ? setCancelled(base, tg.block.id, true) : takeBlock(base, tg.block.id))
        // The occurrence's own attachments go with it (D410, T805) – in the same edit, laid only once its day is (T923).
        await removeOwnAttachments(io, b, t, tg.block.id, r)
        return s.id
      }
      const from0 = scope === 'all' ? b.today : tg.date && tg.date > b.today ? tg.date : b.today
      const whole = scope === 'all' || from0 <= s.start
      const from = from0 < s.start ? s.start : from0
      const ended = await endFrom(io, b, t, s, from, whole)
      // D415: its attachments go with it – the series' own from every day, the occurrences' own from its end on.
      await removeSeriesAttachments(io, b, t, s, addDays(ended.last, 1), ended, true)
      return s.id
    },
    io.folder
  )
}

/**
 * The attachments `takes` picks, removed softly in the change's edit (D410), each laid only once the records it answers
 * with (its block's – the series, a day's file) are (T923). The list only says which may be taken (it is trusted from
 * memory for a minute, LIST_TRUST_MS); each is read again as this computer sees it now and changed from that (T839) – a
 * change from another computer stays, one removed there stays so. The list not readable now: `skip` – none go (one
 * occurrence, an end – D421), `refuse` – nothing is written (a removal: unknown is never „none”, T842).
 */
async function removeAttachmentsWhere(io: SeriesIo, b: Base, t: Touched, takes: (a: Attachment) => readonly string[] | null, unread: 'skip' | 'refuse'): Promise<void> {
  let raws: RawRecord[]
  try {
    raws = await io.folder.collection('attachment')
  } catch {
    if (unread === 'skip') return
    throw new SeriesEditError('invalid', ATTACHMENTS_UNREAD_TEXT)
  }
  const needs = (a: Attachment | null): readonly string[] | null => (a && a.removedAt == null ? takes(a) : null)
  const ids = raws.map(attachmentFrom).filter((a) => needs(a) != null).map((a) => a!.id)
  for (const id of ids) {
    const rel = attachmentRel(id)
    const before = await t.get(rel)
    const a = before ? attachmentFrom(before) : null
    const goesWith = needs(a)
    if (!before || !a || !goesWith) continue
    t.set(rel, attachmentJson({ ...a, removedAt: b.now }, before), goesWith)
  }
}

/**
 * The change took the block `id` out of the day's plan in this file (T933): in the file as it leaves it, the block is
 * cancelled, marked cancelled by its series (`seriesOff`) or its entry is gone – one rewritten (changed fields) stays.
 */
function takenFrom(f: { before: RawRecord | null; after: RawRecord | null } | undefined, date: string, id: string): boolean {
  if (!f || !f.after) return false
  const read = (raw: RawRecord | null) => (raw ? dayFileFrom(raw, date) : null)
  const [was, now] = [read(f.before), read(f.after)]
  const off = f.after[SERIES_OFF]
  const offNow = isRaw(off) && !!off[id]
  const offBefore = !!f.before && isRaw(f.before[SERIES_OFF]) && !!(f.before[SERIES_OFF] as Raw)[id]
  if (now!.cancelled.includes(id) && !was?.cancelled.includes(id)) return true
  if (offNow && !offBefore) return true
  return !!was?.blocks.some((x) => x.id === id) && !now!.blocks.some((x) => x.id === id)
}

/**
 * The attachments a removal or an end of a series takes with it (D415, D421; T842, T849, T920, T924): the days' own of
 * the occurrences this change takes out of the days' files – changed on their days (`dropped`; of an older part only its
 * days) and today's when the change takes it out of today's plan (one changed on its day, begun or moved stays, and its
 * own with it). A removal (`removal`) also takes the days' own of every occurrence of its days from `from` on (in no
 * file) and the series' own, from every day, the days gone by too – unless another part of the same root still makes
 * days. An end keeps those: they stay with the days before it, and so do the series' own. Each goes with the records its
 * block stands on (the series, the day's file – T923); the list not readable now – a removal is refused, an end goes on.
 */
async function removeSeriesAttachments(io: SeriesIo, b: Base, t: Touched, s: Series, from: string, gone: Dropped, removal: boolean): Promise<void> {
  const root = s.root
  const inPart = ofPart(partDays(b, s), from)
  const series = paths.record('series', s.id)
  const todayRel = paths.day(b.today)
  const todayId = seriesBlockId(b.today, root)
  const todayTaken = from <= b.today && takenFrom(t.change(todayRel), b.today, todayId)
  const shared = b.inp.series.some((p) => p.series.root === root && p.series.id !== s.id && !p.series.archived && (p.last == null || p.last >= b.today))
  await removeAttachmentsWhere(
    io,
    b,
    t,
    (a) => {
      const o = a.owner
      if (o.scope === 'series') return removal && !shared && o.root === root ? [series] : null
      if (o.scope !== 'day' || gone.kept.has(o.blockId)) return null
      const files = gone.dropped.get(o.blockId)
      if (files) return [series, ...files]
      if (o.blockId === todayId) return todayTaken ? [series, todayRel] : null
      return removal && inPart(o.date) && o.blockId === seriesBlockId(o.date, root) ? [series] : null
    },
    removal ? 'refuse' : 'skip'
  )
}

/** The attachments a block of a day had of its own (not the series'), removed with it – once its day's file (`day`) is laid (T805, T923). */
function removeOwnAttachments(io: SeriesIo, b: Base, t: Touched, blockId: string, day: string): Promise<void> {
  // The list not readable now: they stay (not shown without their block).
  return removeAttachmentsWhere(io, b, t, (a) => (a.owner.scope === 'day' && a.owner.blockId === blockId ? [day] : null), 'skip')
}

/**
 * The series ends the day before `from` (`remove` – also out of the list): today's occurrence and the changed ones after it
 * go. Its last day, with the occurrences taken out of the days' files.
 */
async function endFrom(io: SeriesIo, b: Base, t: Touched, s: Series, from: string, remove: boolean): Promise<Dropped & { last: string }> {
  let last = addDays(from, -1)
  if (from <= b.today) {
    // Today's occurrence begun: it stays, the series ends today.
    const day = await dayOf(io, b, b.today, await t.get(paths.day(b.today)))
    if (begun(day, seriesBlockId(b.today, s.root))) last = b.today
  }
  const ended = endedOn(s, last, b.today, remove)
  await putSeries(t, ended)
  const next = b.list.map((x) => (x.id === s.id ? ended : x))
  if (from <= b.today) await today(io, b, t, s.root, next, true)
  return { ...(await dropChanged(io, b, t, s, addDays(last, 1))), last }
}

/** „Koniec serii” (the list in „Szablony”): the last day `last` (yesterday at the earliest). */
export function seriesEnd(io: SeriesIo, seriesId: unknown, last: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      if (typeof seriesId !== 'string' || !isIsoDate(last)) throw new SeriesEditError('invalid', 'Nie wiadomo, kiedy seria ma się skończyć.')
      const b = await baseOf(io)
      const s = b.list.find((x) => x.id === seriesId)
      if (!s) throw new SeriesEditError('notFound', 'Tej serii już nie ma.')
      const yesterday = addDays(b.today, -1)
      const ended = await endFrom(io, b, t, s, addDays(last < yesterday ? yesterday : last, 1), false)
      // D421: the series' own and the days' before the end stay; what the end takes out of the days' files takes its own (T920).
      await removeSeriesAttachments(io, b, t, s, addDays(ended.last, 1), ended, false)
      return s.id
    },
    io.folder
  )
}

/** The morning's answer about an occurrence on a special day (D382). */
export function seriesAnswer(io: SeriesIo, date: unknown, blockId: unknown, keep: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      if (!isIsoDate(date) || typeof blockId !== 'string' || typeof keep !== 'boolean') throw new SeriesEditError('invalid', 'Odpowiedź jest niepełna.')
      const r = paths.day(date)
      t.set(r, seriesAnswerRaw(await t.get(r), date, blockId, keep))
      return null
    },
    io.folder
  )
}

/** A file of a change's „Cofnij” as the window sent it back (checked). */
interface UndoFile {
  rel: string
  kind: 'series' | 'day' | 'attachment'
  date: string | null
  before: RawRecord | null
  after: RawRecord | null
}

/**
 * How many files of a change's „Cofnij” are taken (the list comes from the window): the series and the days' files, and
 * apart from them the records of attachments – a large removal never loses the „Cofnij” of its attachments (T922).
 */
const UNDO_FILES_MAX = 400
const UNDO_ATTACHMENTS_MAX = 2000

/**
 * The blocks of a day's file a change touched (T921): those whose entry, cancellation, move away or mark of a series
 * (`seriesOff`) differs before and after it – counted once per file of the „Cofnij”.
 */
function touchedBlocks(f: UndoFile): Set<string> {
  const read = (raw: RawRecord | null) => {
    if (!raw || !f.date) return null
    const off = raw[SERIES_OFF]
    return { file: dayFileFrom(raw, f.date), off: isRaw(off) ? off : {} }
  }
  const [was, now] = [read(f.before), read(f.after)]
  const ids = new Set<string>()
  for (const x of [was, now]) {
    if (!x) continue
    for (const id of [...x.file.blocks.map((y) => y.id), ...x.file.cancelled, ...Object.keys(x.file.movedTo), ...Object.keys(x.off)]) ids.add(id)
  }
  const state = (x: ReturnType<typeof read>, id: string) =>
    x ? JSON.stringify([x.file.blocks.find((y) => y.id === id) ?? null, x.file.cancelled.includes(id), x.file.movedTo[id] ?? null, x.off[id] ?? null]) : JSON.stringify([null, false, null, null])
  return new Set([...ids].filter((id) => state(was, id) !== state(now, id)))
}

/**
 * The files of a change's „Cofnij” the block of an attachment stands on (T843, T921): the series; for a day's block also
 * every day's file the change touched it in (`touched` – per file) – never the file of a day it was only added on.
 */
function standsOn(files: readonly UndoFile[], touched: ReadonlyMap<string, ReadonlySet<string>>, a: Attachment): UndoFile[] {
  const o = a.owner
  return files.filter((f) => f.kind === 'series' || (f.kind === 'day' && o.scope === 'day' && !!touched.get(f.rel)?.has(o.blockId)))
}

/** The same content (null – no file). */
const sameAs = (now: RawRecord | null, v: RawRecord | null): boolean => (now == null ? v == null : v != null && sameContentAs(now, v))

/**
 * „Cofnij” of one change of a series: each file back as before it – only one that still stands as the change left it; one
 * that stands as before it already (another computer took it back) counts as back (T921). An attachment comes back only
 * with every file its block stands on (T843): a block that stays out (its day changed since) keeps its attachments
 * removed – they go after 30 days, never left shown nowhere and kept for ever.
 */
export function seriesUndo(io: SeriesIo, undo: unknown): Promise<SeriesResult> {
  return run(
    io,
    async (t) => {
      const list = Array.isArray(undo) ? undo.slice(0, UNDO_FILES_MAX + UNDO_ATTACHMENTS_MAX) : []
      // `all` – every file of the list, `files` – those taken back (within the limits); one left out is never back, so an
      // attachment whose block stands on it stays removed (T925).
      const all: UndoFile[] = []
      const files: UndoFile[] = []
      let [others, attachments] = [0, 0]
      for (const u of list) {
        if (!isRaw(u) || typeof u.rel !== 'string') continue
        const c = classify(u.rel)
        if (!c || c.conflict || (c.kind !== 'series' && c.kind !== 'day' && c.kind !== 'attachment')) continue
        const f: UndoFile = { rel: c.canonical, kind: c.kind, date: c.date, before: isRaw(u.before) ? u.before : null, after: isRaw(u.after) ? u.after : null }
        all.push(f)
        if (!(c.kind === 'attachment' ? ++attachments > UNDO_ATTACHMENTS_MAX : ++others > UNDO_FILES_MAX)) files.push(f)
      }
      const touched = new Map<string, Set<string>>()
      for (const f of all) if (f.kind === 'day') touched.set(f.rel, touchedBlocks(f))
      const back = new Set<string>()
      const put = async (f: UndoFile, needs?: readonly string[]) => {
        const now = await t.get(f.rel)
        if (sameAs(now, f.before)) {
          back.add(f.rel)
          return
        }
        // Changed since (here or on another computer): never written over.
        if (!sameAs(now, f.after)) return
        t.set(f.rel, f.before, needs)
        back.add(f.rel)
      }
      for (const f of files) if (f.kind !== 'attachment') await put(f)
      for (const f of files) {
        if (f.kind !== 'attachment') continue
        const a = f.before ? attachmentFrom(f.before) : null
        const on = a ? standsOn(all, touched, a) : []
        // Back with the files its block stands on – laid only once they are (T923).
        if (on.every((x) => back.has(x.rel))) await put(f, on.map((x) => x.rel))
      }
      return null
    },
    io.folder
  ).then((r) => ({ ...r, undo: [] }))
}
