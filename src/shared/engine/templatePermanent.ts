/**
 * „Na stałe w szablonie” for the hour of a block, a new block and one called off (D1119) – the mechanism of the cost and the length kept for good (D640,
 * D649): the template is changed in place from a date, in the version that makes that day and in the later ones, never by a new version; the days before
 * the date stay as they were (`PlanBlock.placeFrom`, `since`, `until`), a day you changed by hand keeps its own block (its file has it).
 *
 * - The hour – a template's block whose place the day changed (its hour, „po bloku”, beside another block): from the block's day on, in the template's hours
 *   (the morning the day's wake moved taken back – D617). A later version that had the block elsewhere keeps it there.
 * - A new block – one of yours: from the day after its own (that day has it already – D616), its id counted from the day's block, so two computers write the
 *   same block and a second click finds it.
 * - Called off – the template's block out from its day (one begun or gone by today – from tomorrow) in every version from then on.
 *
 * A block „po bloku” of the one moved or called off, and the rest of its parallel group, stay where they stood, with their hours (D708 p. 3) – in the
 * template, on the day and in the files of the later days (`releasedInDay`: an anchor to a block the day lost would take its block with it); on a day you
 * changed by hand nothing its file does not hold moves (`releasedOn`, T6664). Pure – `renderer/features/plan/permanent.ts` reads the day in the turn of the save.
 */
import { plDayMonth } from '../format'
import { groupCount } from '../groupText'
import type { DaySnapshot } from '../model/events'
import { derivedId } from '../model/ids'
import {
  besideAt,
  durationSteps,
  isSessionEntry,
  placeOf,
  placeSteps,
  samePlace,
  sessionIdOf,
  templateBlockAlive,
  templateBlockIn,
  templateBlocksOn,
  templatePlaceOn,
  withPlaceSteps,
  type BlockPlace,
  type DayFile,
  type PlanBlock,
  type SessionEntry,
  type Template,
  type TemplateVersion
} from '../model/plan'
import { entryDef } from '../model/templateSessions'
import { addDays } from '../time/zone'
import { dayWakeMin, dropLost, firstFixedStart, SESSION_ANCHOR, sessionBlock, sessionBlockId, templateBlockId, unshiftedStart } from './createDay'
import { besideOffset, groupRootOf, leaveGroup, NOT_BESIDE, plannedStart, regrouped, type BlockPatch } from './parallel'
import { keptStart } from './anchorCascade'
import { anchorsToHours } from './rigid'
import { templateBlocksOf } from './saveAs'
import { isOfTemplate, versionForDay } from './templateApply'
import { templateCostArchivedText, templateCostGoneText, tileTemplateOf, type TemplateCostChange } from './templateCost'

// ─── What a block may keep for good ───

/** What a block may keep in its template: its hour, itself (a new block), its being called off. */
export type PermanentKind = 'hour' | 'add' | 'cancel'

/** Where a change goes: the template, its name (the button says it) and the first day it takes. */
export interface PermanentTarget {
  templateId: string
  name: string
  from: string
  /** The template's block that is changed (its hour, called off); left out – a new one. */
  blockId?: string
}

/** What the panel and the menu of a block offer; nothing at all – `why` (the reason in the menu, the panel's note for a block with a source of its own). */
export interface PermanentJudged {
  hour?: PermanentTarget
  add?: PermanentTarget
  cancel?: PermanentTarget
  why?: string
  /** The block comes from a source of its own (a series, a session, a lecture, a class) – the panel says where it is changed for good. */
  source?: true
}

/** Where the block is in its day (the words of the menu – `MenuState`). */
export type PermanentState = 'open' | 'begun' | 'past' | 'off'

export type PermanentBlock = Pick<PlanBlock, 'id' | 'requests'> & Partial<Pick<PlanBlock, 'origin' | 'sourceId' | 'task'>>

const SERIES_WHY = 'Blok serii zmieniasz na stałe w jego serii – przy zmianie wybierz „To i następne”.'
const SESSION_WHY = 'Sesję zmieniasz na stałe w „Szablonach” – ma tam strefę i dni tygodnia.'
const LECTURE_WHY = 'Godzinę wykładu zmieniasz na stałe w Ustawieniach, w planie wykładów.'
const ZJAZD_WHY = 'Zajęcia zjazdu pochodzą z PDF zjazdów, nie z szablonu.'
const BUFFER_WHY = 'Ten blok wstawia aplikacja – nie pochodzi z szablonu.'
const TASK_WHY = 'Blok zadania należy do jednego dnia – nie zapisujesz go w szablonie.'
const REQUESTS_WHY = 'Blok próśb należy do jednego dnia – nie zapisujesz go w szablonie.'
const OFF_WHY = 'Ten blok jest zdjęty z planu – nie ma czego zapisać w szablonie.'
const NO_TEMPLATE_WHY = 'Ten dzień nie powstał z szablonu.'
export const PERMANENT_OUTSIDE_WHY = 'Ten blok zaczął się poza planem – nie ma go w planie dnia.'
export const PERMANENT_PAST_WHY = 'Dni minionych nie zmieniasz.'
export const PERMANENT_ONE_WHY = 'Na stałe w szablonie zapisujesz jeden blok – zaznacz tylko jego.'
const alreadyText = (name: string): string => `Ten blok jest już w szablonie „${name}”.`

/** Why a block with a source of its own is not kept in a template (D1119): its series, the template's session, the plan of lectures, the PDF of „zjazdy”; null – it has none. */
function ownSourceWhy(origin: PlanBlock['origin'] | undefined): string | null {
  if (origin === 'series') return SERIES_WHY
  if (origin === 'session') return SESSION_WHY
  if (origin === 'lecture') return LECTURE_WHY
  if (origin === 'zjazd') return ZJAZD_WHY
  return null
}

/** A new block as the template keeps it: its id there counted from the day's block (`dayBlockId`) – `has`: the template has it already from `from` on. */
export function addedBlockId(t: Template, dayBlockId: string, from: string): { id: string; has: boolean } {
  for (let n = 0; ; n++) {
    const id = n ? derivedId('na-stale', t.id, dayBlockId, n) : derivedId('na-stale', t.id, dayBlockId)
    // One the template had and lost (called off, taken out in a later version) keeps its days: the block comes back under the next id.
    if (!t.versions.some((v) => v.blocks.some((b) => b.id === id))) return { id, has: false }
    if (templateBlockAlive(t, id, from)) return { id, has: true }
  }
}

/** The first day a change from `date` takes in `t`: never before its first version. */
const startsIn = (t: Template, date: string): string => {
  const first = t.versions.reduce<string | null>((min, v) => (min == null || v.from < min ? v.from : min), null)
  return first != null && first > date ? first : date
}

/** The first day a block of the day `date` called off for good is gone: that day – today, one begun or gone by stays as it was, from tomorrow. */
export const cancelledFrom = (date: string, today: string, state: PermanentState): string => (date === today && (state === 'begun' || state === 'past') ? addDays(date, 1) : date)

/**
 * What the block of the day `date` may keep for good (D1119): the block of a template – its hour when the day changed it (`moved` –
 * `movedOfTemplate`) and its being called off, a block of yours – itself; a block with a source of its own, one of a day gone by, outside the plan, of a task or of
 * requests – nothing, with the reason. `templateId` – the template that made the day.
 */
export function judgePermanent(o: {
  templates: readonly Template[]
  block: PermanentBlock
  date: string
  today: string
  templateId: string | null
  state: PermanentState
  moved: boolean
  outsidePlan?: boolean
}): PermanentJudged {
  const { block: b, date, today } = o
  if (o.outsidePlan) return { why: PERMANENT_OUTSIDE_WHY }
  const source = ownSourceWhy(b.origin)
  if (source) return { why: source, source: true }
  if (b.origin === 'decompress') return { why: BUFFER_WHY }
  if (date < today) return { why: PERMANENT_PAST_WHY }
  const ofDay = { id: b.id, origin: b.origin ?? 'user', sourceId: b.sourceId ?? null }
  const mine = b.origin === 'template' ? o.templates.find((t) => isOfTemplate(ofDay, date, t.id)) : undefined
  if (mine) {
    if (mine.archived) return { why: templateCostArchivedText(mine.name) }
    const target = tileTemplateOf(o.templates, ofDay, date)
    const cancel = startsIn(mine, cancelledFrom(date, today, o.state))
    const of = { templateId: mine.id, name: mine.name, blockId: ofDay.sourceId ?? '' }
    const out: PermanentJudged = {
      ...(target && o.moved && o.state !== 'off' ? { hour: { ...of, from: startsIn(mine, date) } } : {}),
      ...(target && templateBlockAlive(mine, target.block.id, cancel) ? { cancel: { ...of, from: cancel } } : {})
    }
    // One the template has no more (called off for good, taken out in „Szablony”) is as one of yours: it can go back in.
    if (out.hour || out.cancel) return out
  }
  if (o.state === 'off') return { why: OFF_WHY }
  if (b.task) return { why: TASK_WHY }
  if (b.requests.length) return { why: REQUESTS_WHY }
  const t = o.templateId ? o.templates.find((x) => x.id === o.templateId) : undefined
  if (!t || !t.versions.length) return { why: NO_TEMPLATE_WHY }
  if (t.archived) return { why: templateCostArchivedText(t.name) }
  const from = startsIn(t, addDays(date, 1))
  if (addedBlockId(t, b.id, from).has) return { why: alreadyText(t.name) }
  return { add: { templateId: t.id, name: t.name, from } }
}

/** „od dziś” / „od DD.MM” – the words of the date of a change (as the toasts of the cost and the length, D640). */
export const fromWords = (from: string, today: string): string => `od ${from === today ? 'dziś' : plDayMonth(from)}`

/** The words of the button and of the menu (D1119): what is kept, the template by its name and the day it starts. */
export function permanentLabel(kind: PermanentKind, t: PermanentTarget, today: string): string {
  const where = `na stałe w szablonie „${t.name}” ${fromWords(t.from, today)}`
  return kind === 'cancel' ? `Odwołaj ${where}` : `Zapisz ${kind === 'hour' ? 'godzinę' : 'blok'} ${where}`
}

/** „ · 1 blok po nim z dawną godziną” – the toast's words of the blocks that followed the one changed and stay where they stood (`PermanentChange.stayed`). */
export const stayedWords = (n: number): string => (n ? ` · ${groupCount(n, 'block')} po nim z dawną godziną` : '')

// ─── The day's block in the template's terms ───

/** What of a day the template's hours are counted from: how much its wake moved the morning, its holidays (the hours of the sessions). */
export interface DayFrame {
  date: string
  delta: number
  holidays: DaySnapshot['holidays']
}

export const dayFrameOf = (snapshot: DaySnapshot, dayFile: DayFile | null, date: string): DayFrame => ({ date, delta: dayWakeMin(snapshot, dayFile) - snapshot.templateWakeMin, holidays: snapshot.holidays ?? [] })

/**
 * The version's blocks the day `on` has, by the version's ids, with the links of its plan (`templateDayBlocks`, `dayPlan`): an anchor to a session written as
 * `session:<id>` – the session's entry (what `plannedStart` can follow), beside a block that is not there – beside none; one after a block that is not there –
 * no block of the day (a session of the settings' layer is known to the day alone).
 */
function linkedOn(v: TemplateVersion, on: string): PlanBlock[] {
  const blocks = templateBlocksOn(v, on)
  const ids = new Set(blocks.map((b) => b.id))
  const entries = new Map(blocks.filter(isSessionEntry).map((b) => [`${SESSION_ANCHOR}${sessionIdOf(b)}`, b.id]))
  const out = new Map(blocks.map((b) => [b.id, { ...b, anchor: (b.anchor && entries.get(b.anchor)) ?? b.anchor, ...(b.alongside && !ids.has(b.alongside) ? NOT_BESIDE : {}) }]))
  dropLost(out, (a) => a.startsWith(SESSION_ANCHOR))
  return [...out.values()]
}

/** Whether `x` starts only after the block `id`, through any chain („po bloku”, „obok”) – or never (a circle of its own): what follows it would never start. */
function waitsFor(byId: ReadonlyMap<string, PlanBlock>, x: PlanBlock, id: string): boolean {
  const seen = new Set<string>()
  for (let y: PlanBlock | undefined = x; y; y = byId.get(y.anchor ?? y.alongside ?? '')) {
    if (y.id === id || y.anchor === id || y.alongside === id || seen.has(y.id)) return true
    seen.add(y.id)
  }
  return false
}

/** The id a block of the version has on the day `date`. */
const dayIdOf = (b: PlanBlock, date: string, templateId: string): string => (isSessionEntry(b) ? sessionBlockId(date, sessionIdOf(b)) : templateBlockId(date, templateId, b.id))

/**
 * The blocks of a stretch as the day `date` with the file `file` has them, by the version's ids (yours, and a template's block of the file the version does not
 * have, by the day's): changed there, called off there, moved away (T6664) – in the order of the day's plan (`createDay`; which of a group is the first).
 */
function withDayFile(blocks: readonly PlanBlock[], file: DayFile, date: string, templateId: string): PlanBlock[] {
  const hour = (b: PlanBlock): number => (b.anchor ? null : b.startMin) ?? 1e9
  const byDay = blocks.map((b) => ({ id: dayIdOf(b, date, templateId), b })).sort((x, y) => hour(x.b) - hour(y.b) || (x.id < y.id ? -1 : 1))
  const ids = new Map(byDay.map((x) => [x.id, x.b.id]))
  const of = (id: string): string => ids.get(id) ?? id
  const out = new Map(byDay.map((x) => [x.b.id, x.b]))
  for (const b of file.blocks) out.set(of(b.id), { ...b, id: of(b.id), anchor: b.anchor && of(b.anchor), alongside: b.alongside && of(b.alongside), ...(b.besideOf ? { besideOf: of(b.besideOf) } : {}) })
  const gone = new Set([...file.cancelled, ...Object.keys(file.movedTo)].map(of))
  for (const id of gone) out.delete(id)
  // An anchor the file names and nothing here knows (a lecture, a series' occurrence) is a block of the day all the same.
  dropLost(out, (a) => !gone.has(a))
  return [...out.values()]
}

/** The files of the later days, by their dates – what a block kept „po bloku” or beside one, and those that followed one kept or called off, meet there (T6664). */
export type LaterDays = ReadonlyMap<string, DayFile>
const NO_DAYS: LaterDays = new Map()

/**
 * Where the day's block `b` (of `plan`) stands in the version `v` from `on` (D1119) – `id`: its id there; null – the plan gives it no hour. The answer goes by
 * the blocks of a stretch of its days (`stretchesOf`, T6658): after or beside the block the day has it after or beside, while the template has that one and
 * it does not wait for this one there (neither would ever start); else its hour, in the template's hours (`unshiftedStart`, the morning bounded by the
 * version's first fixed block on `on` – the rule of „Zapisz jako szablon…”, D617). `day`, `file` – a later day of a stretch of its own you changed by hand, not the
 * block itself: where that day does not have the one it follows, or has it waiting for this one, its hour too (T6664).
 */
function placerFor(b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, templateId: string, v: TemplateVersion, on: string, id: string): ((blocks: readonly PlanBlock[], day: string, file?: DayFile) => BlockPlace) | null {
  const days = new Map(plan.map((x) => [x.id, x]))
  const at = plannedStart(b, days)
  if (at == null) return null
  const year = Number(f.date.slice(0, 4))
  const hourOf = (e: SessionEntry): number => sessionBlock(entryDef(e, year), f.date, f.holidays)?.startMin ?? e.startMin
  const firstFixed = firstFixedStart(linkedOn(v, on).flatMap((x) => (x.id === id ? [] : [isSessionEntry(x) ? { ...x, startMin: hourOf(x) } : x])))
  const startMin = unshiftedStart({ fixed: b.fixed, anchor: null, durationMin: b.durationMin }, at, f.delta, firstFixed)
  const root = groupRootOf(days, b.id)
  const hour: BlockPlace = { startMin, anchor: null, alongside: null, besideMin: 0 }
  return (blocks, day, file) => {
    const byId = new Map(blocks.map((x) => [x.id, x]))
    const there = new Map(blocks.flatMap((x) => (x.id === id ? [] : [[dayIdOf(x, f.date, templateId), x] as const])))
    const free = (x: PlanBlock | undefined): PlanBlock | null => (x && !waitsFor(byId, x, id) ? x : null)
    const head = root != null ? free(there.get(root)) : null
    const beside = head?.alongside == null ? head : null
    const after = root == null && b.anchor ? free(there.get(b.anchor)) : null
    const to = after ?? beside
    if (!to) return hour
    if (file && !isSessionEntry(to)) {
      const own = templateBlockId(day, templateId, id)
      const ofDay = new Map(withDayFile(blocks, file, day, templateId).map((x) => [x.id, x]))
      const x = ofDay.get(to.id)
      // Beside a block that is not there – at its own hour anyway (`plannedStart`).
      if (!file.blocks.some((y) => y.id === own) && (x ? waitsFor(ofDay, x, id) : after != null)) return hour
    }
    if (after) return { startMin: null, anchor: isSessionEntry(after) ? `${SESSION_ANCHOR}${sessionIdOf(after)}` : after.id, alongside: null, besideMin: 0 }
    return { startMin, anchor: null, alongside: to.id, besideMin: besideOffset(days, b.id) }
  }
}

// ─── The template with the change ───

/** The template changed, the first day the change takes, and the blocks that followed the block (or stood beside it) and kept their hours – by their ids there, in any version. */
export interface PermanentChange extends TemplateCostChange {
  stayed: readonly string[]
}

const NO_HOUR = 'ten blok nie ma godziny w planie.'

/** The later of two dates. */
const laterOf = (a: string, b: string): string => (a > b ? a : b)

/** The places some blocks of a version get on a stretch of its days (from `day` to the next stretch) – by their ids. */
interface Stretch {
  day: string
  places: ReadonlyMap<string, BlockPlace>
}

/**
 * The days of the version from `on`, cut where its plan changes inside it (T6656): a block put in or taken out, one at another place or of another length from a
 * date. The first day of each stretch, in order – a change of one block is judged on every one of them, never on `on` alone: who follows it there, where
 * they stand and whether it may follow another says only that stretch. Each of `later` the version makes (before `end` – the next one's first day) – a stretch
 * of its own (T6664).
 */
function stretchesOf(v: TemplateVersion, on: string, later: LaterDays = NO_DAYS, end: string | null = null): string[] {
  const days = new Set([on])
  for (const d of later.keys()) if (end == null || d < end) for (const x of [d, addDays(d, 1)]) if (x > on) days.add(x)
  for (const b of v.blocks) for (const d of [b.since, b.until, ...placeSteps(b).map((s) => s.until), ...durationSteps(b).map((s) => s.until)]) if (d != null && d > on) days.add(d)
  return [...days].sort()
}

/**
 * The block with its places of the stretches from the first one's day on (`stretches` – every one of `stretchesOf`): where none says one it stands as it did,
 * and so on the days before. The same block – none of its days changes. A stretch it is not in (`since`, `until`) says nothing of it.
 */
function placedIn(b: PlanBlock, versionFrom: string, stretches: readonly Stretch[]): PlanBlock {
  const own = stretches.filter((s) => templateBlockIn(b, s.day))
  const was = own.map((s) => templatePlaceOn(b, s.day))
  // One that comes to the same stays as written: „obok bloku” keeps the hour it has on the days without that block.
  const places = own.map((s, i) => {
    const p = s.places.get(b.id)
    return p && !samePlace(p, was[i]!) ? p : was[i]!
  })
  if (places.every((p, i) => p === was[i])) return b
  const on = stretches[0]!.day
  const first = b.since != null ? laterOf(versionFrom, b.since) : versionFrom
  const before = first < on ? [...placeSteps(b, versionFrom).filter((s) => s.until < on), { until: on, place: templatePlaceOn(b, addDays(on, -1)) }] : []
  return withPlaceSteps(b, places.at(-1)!, [...before, ...own.slice(1).map((s, i) => ({ until: s.day, place: places[i]! }))])
}

/** The first day of the version of `t` after `v` – the days of `v` end before it; null – it is the last one. */
const nextFrom = (t: Template, v: TemplateVersion): string | null => t.versions.reduce<string | null>((min, x) => (x.from > v.from && (min == null || x.from < min) ? x.from : min), null)

/**
 * The blocks of `blocks` that lose `id` – those „po bloku” of it and the rest of a parallel group it was the first of – where they stood (D708 p. 3, D492); one
 * beside it while it stands beside another (a file two computers wrote may chain them – `groupRootOf`) goes over to that one. A stretch whose days do not have
 * `id` itself (it follows a block that is not there) – those beside it stay together as they stand (T1166).
 * `follows` – a block that still goes with it (as on the day); a group stays with it only whole, and not when it stands beside another block now (`joins`).
 */
function released(blocks: readonly PlanBlock[], id: string, follows: (id: string) => boolean, joins = false): Map<string, BlockPlace> {
  const map = new Map(blocks.map((b) => [b.id, b]))
  const root = groupRootOf(map, id)
  const beside = blocks.flatMap((b) => (b.alongside === id ? [b.id] : []))
  const group = !map.has(id) ? regrouped(map, beside, null) : root == null ? leaveGroup(blocks, id) : beside.map((x): BlockPatch => ({ id: x, patch: besideAt(root, besideOffset(map, x)) }))
  const patches = [...followersOf(blocks, id).filter((p) => !follows(p.id)), ...(joins || group.some((p) => !follows(p.id)) ? group : [])]
  return new Map(patches.map((p) => [p.id, placeOf({ ...map.get(p.id)!, ...p.patch })]))
}

/**
 * What `released` gives on the day `day` with a file of its own (T6664) – that day no block the file does not hold moves:
 * - The day has a copy of `id` of its own: what goes with it there still does (kept at another hour – the links stay as they are; called off, `off` – its
 *   file takes them over, `daysAfterBlock`).
 * - Else each stands where it stood that day. The rest of a group never beside a block you changed there – that one stands where its own file says; called
 *   off, those of the file beside it get their hours by the same rule in the file itself, so one of them may be the first of the group.
 */
function releasedOn(blocks: readonly PlanBlock[], id: string, follows: (id: string) => boolean, joins: boolean, o: { day: string; file: DayFile | undefined; templateId: string; off: boolean }): Map<string, BlockPlace> {
  const plain = released(blocks, id, follows, joins)
  if (!o.file || !plain.size) return plain
  const inFile = new Set(o.file.blocks.map((b) => b.id))
  const held = new Set(blocks.flatMap((b) => (inFile.has(dayIdOf(b, o.day, o.templateId)) ? [b.id] : [])))
  const ofDay = withDayFile(blocks, o.file, o.day, o.templateId)
  const ids = new Set(ofDay.map((b) => b.id))
  if (ids.has(id) && held.has(id)) return o.off ? plain : new Map([...plain].filter(([x]) => held.has(x)))
  const free = (x: string): boolean => plain.has(x) && !held.has(x)
  const rest = ofDay.filter((b) => (o.off && ids.has(id)) || free(b.id) || (b.anchor !== id && b.alongside !== id))
  const byDay = released(rest, id, (x) => !plain.has(x), true)
  // A group the file changes in nothing (also one whose first block is called off there – `groupRootOf`): as on the other days.
  if (![...plain].some(([x, was]) => held.has(x) || (ids.has(x) && byDay.get(x)?.startMin !== was.startMin) || (was.alongside != null && !plain.has(was.alongside)))) return plain
  const out = new Map(plain)
  for (const x of plain.keys()) {
    if (!free(x)) continue
    const p = byDay.get(x)
    // Beside a block of yours, which the template does not have – its hour. One that does not go with it that day (beside a block beside it, which the file put
    // elsewhere) stays as it is.
    if (p) out.set(x, p.alongside != null && !blocks.some((b) => b.id === p.alongside) ? { ...p, alongside: null, besideMin: 0 } : p)
    else if (ids.has(x)) out.delete(x)
  }
  return out
}

/** The blocks with each of `places` its place. */
const withPlaces = (blocks: readonly PlanBlock[], places: ReadonlyMap<string, BlockPlace>): PlanBlock[] => blocks.map((b) => (places.has(b.id) ? withPlaceSteps(b, places.get(b.id)!, []) : b))

/** The blocks „po bloku” of `id` with their hours by the plan (`anchorsToHours`); `startedAt` – the minute one began at, when the plan gives it none (`keptStart`). */
function followersOf(plan: readonly PlanBlock[], id: string, startedAt?: (id: string) => number | undefined): BlockPatch[] {
  const map = new Map(plan.map((b) => [b.id, b]))
  const startOf = (x: string): number | null => {
    const at = plannedStart(map.get(x)!, map)
    const began = at == null ? startedAt?.(x) : undefined
    return began == null ? at : keptStart(map, x, began)
  }
  return anchorsToHours(plan, new Set([id]), startOf)
}

/**
 * What the day's blocks that followed `id` (or stood beside it as the first of their group) become when it leaves the day: each where it stood, with its hour –
 * also one begun or parked: the block it followed is not in the plan any more, and an anchor to it would take that block out of the plan (`dayPlan`, the rule of
 * `anchorCascade.ts`).
 */
export const releasedInDay = (plan: readonly PlanBlock[], id: string, startedAt?: (id: string) => number | undefined): BlockPatch[] => [...followersOf(plan, id, startedAt), ...leaveGroup(plan, id)]

/** The template, the version that makes the day of the change and its first day – or why not. */
function targetOn(t: Template, date: string): { version: TemplateVersion; from: string } | string {
  if (t.archived) return templateCostArchivedText(t.name)
  const version = versionForDay(t, date)
  return version ? { version, from: laterOf(date, version.from) } : templateCostGoneText(t.name)
}

/**
 * The template with the hour of its block `blockId` as the day's block `b` has it, from the block's day – never before `today` (D1119): the version of that
 * day changed in place, the later ones where the block stands as it did there (one put elsewhere stays). The blocks that follow it in the template and that
 * the day has without it (and the rest of its group) keep their hours on the days they followed it (T6657); one the day does not have – called off or moved
 * that day, none of its version – says nothing of the template: it follows on. `later` – the files of the days after it (`placerFor`, `releasedOn`) and of the
 * day itself. The same template – it has the block there already on the day of the change (whatever a later date says – that was kept for good too); a string –
 * why not. `first` – judged on the first day of each version only (`hourToSave`: whether there is anything to write).
 */
export function templateWithHour(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, blockId: string, today: string, later: LaterDays = NO_DAYS, first = false): PermanentChange | string {
  const at = targetOn(t, laterOf(f.date, today))
  if (typeof at === 'string') return at
  const old = at.version.blocks.find((x) => x.id === blockId && !isSessionEntry(x) && templateBlockIn(x, at.from))
  if (!old) return templateCostGoneText(t.name)
  const was = templatePlaceOn(old, at.from)
  const days = new Map(plan.map((x) => [x.id, x]))
  const follows = (id: string): boolean => {
    const x = days.get(templateBlockId(f.date, t.id, id))
    return x == null || x.anchor === b.id || groupRootOf(days, x.id) === b.id
  }
  // What the day left behind – judged on the version that makes it; the later days let go of those only.
  const left = released(linkedOn(at.version, at.from), blockId, follows)
  const stayed = new Set<string>()
  const versions: TemplateVersion[] = []
  for (const v of t.versions) {
    const x = v.from < at.version.from ? undefined : v.blocks.find((y) => y.id === blockId && !isSessionEntry(y))
    if (!x) {
      versions.push(v)
      continue
    }
    const on = laterOf(at.from, v.from)
    const placeOn = placerFor(b, plan, f, t.id, v, on, blockId)
    if (!placeOn) return NO_HOUR
    const end = nextFrom(t, v)
    const stretches = (first ? [on] : stretchesOf(v, on, later, end)).map((day): Stretch => {
      const same: Stretch = { day, places: new Map() }
      // The version of the day – on each of its days; a later one – where it stands as it did there (`laterField` of D640).
      if (!templateBlockIn(x, day) || (v !== at.version && !samePlace(templatePlaceOn(x, day), was))) return same
      const blocks = linkedOn(v, day)
      const file = later.get(day)
      const leaves = (joins: boolean) => releasedOn(blocks, blockId, (id) => !left.has(id), joins, { day, file, templateId: t.id, off: false })
      // Judged without those it leaves: „po bloku” of one that followed it until now is no circle.
      const place = placeOn(withPlaces(blocks, leaves(false)), day, file)
      if (samePlace(place, templatePlaceOn(x, day))) return same
      const loose = leaves(place.alongside != null)
      if ((end == null || day < end) && blocks.some((y) => y.id === blockId)) for (const id of loose.keys()) stayed.add(id)
      return { day, places: new Map([...loose, [blockId, place]]) }
    })
    if (v === at.version && !stretches[0]!.places.size) return { template: t, from: at.from, stayed: [] }
    const blocks = v.blocks.map((y) => placedIn(y, v.from, stretches))
    versions.push(blocks.some((y, i) => y !== v.blocks[i]) ? { ...v, blocks } : v)
  }
  return { template: versions.some((v, i) => v !== t.versions[i]) ? { ...t, versions } : t, from: at.from, stayed: [...stayed] }
}

/**
 * The template with the block `b` of yours from the day after its own (D1119): the version of that day has it from then on (`since`), the later ones whole.
 * `later` – the files of the days after it (`placerFor`). The same template – it has the block already; a string – why not.
 */
export function templateWithAdded(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, later: LaterDays = NO_DAYS): PermanentChange | string {
  const at = targetOn(t, addDays(f.date, 1))
  if (typeof at === 'string') return at
  const { id, has } = addedBlockId(t, b.id, at.from)
  if (has) return { template: t, from: at.from, stayed: [] }
  // The fields a template's block takes of a day's (N15): no facts, a list without ticks – its place is judged for each version below.
  const made = templateBlocksOf([{ ...b, sourceId: null }], plan, { date: f.date, templateId: t.id, version: null, mode: 'add', newId: () => id }).blocks[0]
  if (!made) return NO_HOUR
  const versions: TemplateVersion[] = []
  for (const v of t.versions) {
    if (v.from < at.version.from) {
      versions.push(v)
      continue
    }
    const on = laterOf(at.from, v.from)
    const placeOn = placerFor(b, plan, f, t.id, v, on, id)
    if (!placeOn) return NO_HOUR
    // After (beside) a block only on the days the version has it – else at its hour (T6658).
    const days = stretchesOf(v, on, later, nextFrom(t, v))
    const places = days.map((day) => placeOn(linkedOn(v, day), day, later.get(day)))
    const steps = days.slice(1).map((until, i) => ({ until, place: places[i]! }))
    versions.push({ ...v, blocks: [...v.blocks, { ...withPlaceSteps(made, places.at(-1)!, steps), ...(on > v.from ? { since: on } : {}) }] })
  }
  return { template: { ...t, versions }, from: at.from, stayed: [] }
}

/**
 * The template without its block `blockId` from `date` on (D1119): the version of that day keeps it for the days before (`until`), a later one loses it. The
 * blocks that followed it, and the rest of its group, stay with their hours – each on the days it followed it, also from a later date only (T6656), and never
 * over an hour of its own from a date (T6657). `later` – the files of the days made without it (`releasedOn`). The same template – it is out already; a
 * string – why not.
 */
export function templateWithoutBlock(t: Template, blockId: string, date: string, later: LaterDays = NO_DAYS): PermanentChange | string {
  const at = targetOn(t, date)
  if (typeof at === 'string') return at
  const stayed = new Set<string>()
  const versions = t.versions.map((v) => {
    const x = v.from < at.version.from ? undefined : v.blocks.find((y) => y.id === blockId && !isSessionEntry(y))
    const on = laterOf(at.from, v.from)
    if (!x || (x.until != null && x.until <= on)) return v
    const end = nextFrom(t, v)
    const stretches = stretchesOf(v, on, later, end).map((day): Stretch => {
      if (!templateBlockIn(x, day)) return { day, places: new Map() }
      const blocks = linkedOn(v, day)
      const places = releasedOn(blocks, blockId, () => false, false, { day, file: later.get(day), templateId: t.id, off: true })
      if ((end == null || day < end) && blocks.some((y) => y.id === blockId)) for (const id of places.keys()) stayed.add(id)
      return { day, places }
    })
    // Out of the version's every day – out of the version; else its days before stay.
    const gone = on <= v.from || (x.since != null && x.since >= on)
    return { ...v, blocks: v.blocks.flatMap((y) => (y.id !== blockId ? [placedIn(y, v.from, stretches)] : gone ? [] : [{ ...y, until: on }])) }
  })
  return { template: versions.some((v, i) => v !== t.versions[i]) ? { ...t, versions } : t, from: at.from, stayed: [...stayed] }
}

/** Whether „Zapisz godzinę na stałe” has something to write for the day's block `b` (its template's block – `tileTemplateOf`): not when the template has it there already. */
export function hourToSave(templates: readonly Template[], b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, today: string): boolean {
  const target = tileTemplateOf(templates, b, f.date)
  if (!target) return false
  const r = templateWithHour(target.template, b, plan, f, target.block.id, today, NO_DAYS, true)
  return typeof r !== 'string' && r.template !== target.template
}

/** Whether the template `after` a change of the block `blockId` has another block at another place than `before` – the files of the days say where it stands there (T6664). */
export const movesOthers = (before: Template, after: Template, blockId: string): boolean =>
  after.versions.some((v, i) => {
    const was = new Set(before.versions[i]!.blocks)
    return v.blocks.some((b) => b.id !== blockId && !was.has(b))
  })
