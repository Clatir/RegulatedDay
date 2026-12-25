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
 * template, on the day and in the files of the later days (`releasedInDay`: an anchor to a block the day lost would take its block with it). On a later day you
 * changed by hand every other block stays exactly as it was, by the plan the app's own engine makes of that day before the change and after it (`placesOn`,
 * T6664). Pure – `renderer/features/plan/permanent.ts` reads the days in the turn of the save.
 */
import { plDayMonth } from '../format'
import { groupCount } from '../groupText'
import type { DaySnapshot } from '../model/events'
import { derivedId } from '../model/ids'
import {
  besideAt,
  durationSteps,
  isSessionEntry,
  PLAN_MAX,
  placeOf,
  placeSteps,
  samePlace,
  sameStep,
  sessionIdOf,
  templateBlockAlive,
  templateBlockIn,
  templateBlocksOn,
  templateDurationOn,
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
import { createDay, dayPlan, dayWakeMin, dropLost, firstFixedStart, morningBound, SESSION_ANCHOR, sessionBlock, sessionBlockId, templateBlockId, unshiftedStart, type DayInputs } from './createDay'
import { besideOffset, groupOf, groupRootOf, leaveGroup, NOT_BESIDE, plannedStart, regrouped, type BlockPatch } from './parallel'
import { keptStart } from './anchorCascade'
import { anchorsToHours } from './rigid'
import { templateBlocksOf } from './saveAs'
import { isOfTemplate, versionForDay } from './templateApply'
import { templateCostArchivedText, templateCostGoneText, templateWithField, tileTemplateOf, type BlockField, type TemplateCostChange } from './templateCost'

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
export function linkedOn(v: Pick<TemplateVersion, 'blocks'>, on: string): PlanBlock[] {
  const blocks = templateBlocksOn(v, on)
  const ids = new Set(blocks.map((b) => b.id))
  const entries = new Map(blocks.filter(isSessionEntry).map((b) => [`${SESSION_ANCHOR}${sessionIdOf(b)}`, b.id]))
  const out = new Map(blocks.map((b) => [b.id, { ...b, anchor: (b.anchor && entries.get(b.anchor)) ?? b.anchor, ...(b.alongside && !ids.has(b.alongside) ? NOT_BESIDE : {}) }]))
  dropLost(out, (a) => a.startsWith(SESSION_ANCHOR))
  return [...out.values()]
}

/** The blocks the block `x` goes by, through any chain („po bloku”, „obok”) – `round`: it comes back to one of them, so none of them ever starts. */
function chainOf(byId: ReadonlyMap<string, PlanBlock>, x: PlanBlock): { ids: string[]; round: boolean } {
  const ids: string[] = []
  const seen = new Set([x.id])
  for (let y: PlanBlock | undefined = x; y; ) {
    const next: string | null = y.anchor ?? y.alongside
    if (next == null) break
    ids.push(next)
    if (seen.has(next)) return { ids, round: true }
    seen.add(next)
    y = byId.get(next)
  }
  return { ids, round: false }
}

/** The hours (logical minutes) of the version's blocks on `on`, by their ids – also of one „po bloku” or beside another; null – the version gives it none. */
export function templateHours(v: TemplateVersion, on: string): (id: string) => number | null {
  const map = new Map(linkedOn(v, on).map((b) => [b.id, b]))
  return (id) => (map.has(id) ? plannedStart(map.get(id)!, map) : null)
}

/** Whether `x` starts only after the block `id` – or never (a circle of its own): what follows it would never start. */
function waitsFor(byId: ReadonlyMap<string, PlanBlock>, x: PlanBlock, id: string): boolean {
  const { ids, round } = chainOf(byId, x)
  return round || x.id === id || ids.includes(id)
}

/** The id a block of the version has on the day `date`. */
const dayIdOf = (b: PlanBlock, date: string, templateId: string): string => (isSessionEntry(b) ? sessionBlockId(date, sessionIdOf(b)) : templateBlockId(date, templateId, b.id))

/** What the template's block `blockId` goes after on the day `date`, by its id there – a session too, whether the day has it or not; null – no block it waits for. */
export function dayAnchorOf(t: Template, blockId: string, date: string): string | null {
  const v = versionForDay(t, date)
  const blocks = new Map(v ? linkedOn(v, date).map((b) => [b.id, b]) : [])
  const anchor = blocks.get(blockId)?.anchor
  if (!anchor) return null
  const to = blocks.get(anchor)
  return to ? dayIdOf(to, date, t.id) : sessionBlockId(date, anchor.slice(SESSION_ANCHOR.length))
}

/** A place at an hour (the day's last start at the latest – after it no file holds one), after the block `ref` (a version's id or `session:<id>`), after the version's block `x`. */
const atHour = (startMin: number): BlockPlace => ({ startMin: Math.min(PLAN_MAX, startMin), anchor: null, alongside: null, besideMin: 0 })
const afterRef = (ref: string): BlockPlace => ({ startMin: null, anchor: ref, alongside: null, besideMin: 0 })
const afterBlock = (x: PlanBlock): BlockPlace => afterRef(isSessionEntry(x) ? `${SESSION_ANCHOR}${sessionIdOf(x)}` : x.id)

/**
 * Where the day's block `b` (of `plan`) stands in the version `v` from `on` (D1119) – `id`: its id there; null – the plan gives it no hour. `on` goes by the
 * blocks of a stretch of its days (`stretchesOf`, T6658): after or beside the block the day has it after or beside, while the template has that one and
 * it does not wait for this one there (neither would ever start); else its `hour`, in the template's hours (`unshiftedStart`, the morning bounded by the
 * version's first fixed block on `on` – the rule of „Zapisz jako szablon…”, D617).
 */
function placerFor(b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, templateId: string, v: TemplateVersion, on: string, id: string): { hour: BlockPlace; on: (blocks: readonly PlanBlock[], lost?: readonly PlanBlock[]) => BlockPlace } | null {
  const days = new Map(plan.map((x) => [x.id, x]))
  const at = plannedStart(b, days)
  if (at == null) return null
  const year = Number(f.date.slice(0, 4))
  const hourOf = (e: SessionEntry): number => sessionBlock(entryDef(e, year), f.date, f.holidays)?.startMin ?? e.startMin
  const firstFixed = firstFixedStart(linkedOn(v, on).flatMap((x) => (x.id === id ? [] : [isSessionEntry(x) ? { ...x, startMin: hourOf(x) } : x])))
  const hour = atHour(unshiftedStart({ fixed: b.fixed, anchor: null, durationMin: b.durationMin }, at, f.delta, firstFixed))
  const root = groupRootOf(days, b.id)
  return {
    hour,
    on: (blocks, lost = []) => {
      const byId = new Map([...lost, ...blocks].map((x) => [x.id, x]))
      const there = new Map(blocks.flatMap((x) => (x.id === id ? [] : [[dayIdOf(x, f.date, templateId), x] as const])))
      const free = (x: PlanBlock | undefined): PlanBlock | null => (x && !waitsFor(byId, x, id) ? x : null)
      const head = root != null ? free(there.get(root)) : null
      const after = root == null && b.anchor ? free(there.get(b.anchor)) : null
      if (after) return afterBlock(after)
      return head && head.alongside == null ? { ...hour, alongside: head.id, besideMin: besideOffset(days, b.id) } : hour
    }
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
 * they stand and whether it may follow another says only that stretch. Each day of `later` the version makes (before `end` – the next one's first day) – a
 * stretch of its own (T6664).
 */
function stretchesOf(v: TemplateVersion, on: string, later: LaterDays | null, end: string | null): string[] {
  const days = new Set([on])
  for (const d of later?.files.keys() ?? []) if (end == null || d < end) for (const x of [d, addDays(d, 1)]) if (x > on) days.add(x)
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
  const places = own.map((s, i) => s.places.get(b.id) ?? was[i]!)
  if (places.every((p, i) => sameStep(p, was[i]!))) return b
  const on = stretches[0]!.day
  const first = b.since != null ? laterOf(versionFrom, b.since) : versionFrom
  const before = first < on ? [...placeSteps(b, versionFrom).filter((s) => s.until < on), { until: on, place: templatePlaceOn(b, addDays(on, -1)) }] : []
  return withPlaceSteps(b, places.at(-1)!, [...before, ...own.slice(1).map((s, i) => ({ until: s.day, place: places[i]! }))])
}

/** The first day of the version of `t` after `v` – the days of `v` end before it; null – it is the last one. */
const nextFrom = (t: Template, v: TemplateVersion): string | null => t.versions.reduce<string | null>((min, x) => (x.from > v.from && (min == null || x.from < min) ? x.from : min), null)

/**
 * Where the block `b` of the version `v` of `t` stands on `day`. A place only days changed by hand (`byHand`) have is one the app kept for them (`placesOn`),
 * not a change of yours from a date – there it is the place of the nearest other day of the same version; without one – the block's own on `day` (another
 * version says nothing of it: this one may have it elsewhere by your change).
 */
function usualPlace(t: Template, v: TemplateVersion, b: PlanBlock, day: string, byHand: (date: string) => boolean): BlockPlace {
  const own = templatePlaceOn(b, day)
  if (!byHand(day)) return own
  const around = [-1, 1].flatMap((step) => {
    let d = addDays(day, step)
    while (byHand(d)) d = addDays(d, step)
    return versionForDay(t, d) === v && templateBlockIn(b, d) ? [templatePlaceOn(b, d)] : []
  })
  return around.some((place) => samePlace(place, own)) ? own : (around[0] ?? own)
}

/**
 * The rest of the parallel group `id` was the first of when it leaves `blocks` (`leaveGroup`, D492); it stood beside another itself (a file two computers wrote may
 * chain them – `groupRootOf`) – those beside it go over to that one. `blocks` do not have it (they stand beside a block that is not there) – they stay
 * together as they stand (T1166).
 */
function groupWithout(blocks: readonly PlanBlock[], id: string): BlockPatch[] {
  const map = new Map(blocks.map((b) => [b.id, b]))
  const root = groupRootOf(map, id)
  const beside = blocks.flatMap((b) => (b.alongside === id ? [b.id] : []))
  return !map.has(id) ? regrouped(map, beside, null) : root == null ? leaveGroup(blocks, id) : beside.map((x) => ({ id: x, patch: besideAt(root, besideOffset(map, x)) }))
}

/**
 * The blocks of `blocks` that lose `id` – those „po bloku” of it and the rest of its group (`groupWithout`) – where they stood (D708 p. 3, D492).
 * `follows` – a block that still goes with it (as on the day); a group stays with it only whole, and not when it stands beside another block now (`joins`).
 */
function released(blocks: readonly PlanBlock[], id: string, follows: (id: string) => boolean, joins = false): Map<string, BlockPlace> {
  const map = new Map(blocks.map((b) => [b.id, b]))
  const group = groupWithout(blocks, id)
  const patches = [...followersOf(blocks, id).filter((p) => !follows(p.id)), ...(joins || group.some((p) => !follows(p.id)) ? group : [])]
  return new Map(patches.map((p) => [p.id, placeOf({ ...map.get(p.id)!, ...p.patch })]))
}

/** The blocks with each of `places` its place. */
const withPlaces = (blocks: readonly PlanBlock[], places: ReadonlyMap<string, BlockPlace>): PlanBlock[] => blocks.map((b) => (places.has(b.id) ? withPlaceSteps(b, places.get(b.id)!, []) : b))

/** The blocks „po bloku” of `id` with their hours by the plan (`anchorsToHours`); `startedAt` – the minute one began at, when the plan gives it none (`keptStart`). */
function followersOf(plan: readonly PlanBlock[], id: string, startedAt?: (id: string) => number | undefined): BlockPatch[] {
  const map = new Map(plan.map((b) => [b.id, b]))
  const startOf = (x: string): number | null => {
    const at = plannedStart(map.get(x)!, map)
    const began = at == null ? startedAt?.(x) : undefined
    return began != null ? keptStart(map, x, began) : at == null ? null : Math.min(PLAN_MAX, at)
  }
  return anchorsToHours(plan, new Set([id]), startOf)
}

/**
 * What the day's blocks that followed `id` (or stood beside it as the first of their group) become when it leaves the day: each where it stood, with its hour –
 * also one begun or parked: the block it followed is not in the plan any more, and an anchor to it would take that block out of the plan (`dayPlan`, the rule of
 * `anchorCascade.ts`).
 */
export const releasedInDay = (plan: readonly PlanBlock[], id: string, startedAt?: (id: string) => number | undefined): BlockPatch[] => [...followersOf(plan, id, startedAt), ...groupWithout(plan, id)]

// ─── The later days you changed by hand ───

/** A day made from the template `t` with the file `file` by the app's own engine. */
export type DayMaker = (t: Template, date: string, file: DayFile) => { snapshot: DaySnapshot; plan: PlanBlock[] }

/** The later days whose files change them, by their dates – each file as it is and as the change leaves it (one called off: `releasedInDay` in it). */
export interface LaterDays {
  files: ReadonlyMap<string, { before: DayFile; after: DayFile }>
  made: DayMaker
}

/** The sessions the block goes by on some day (by their ids): itself, or one it is set after. */
const sessionsOf = (b: PlanBlock): string[] =>
  isSessionEntry(b) ? [sessionIdOf(b)] : [b.anchor, ...placeSteps(b).map((s) => s.place.anchor)].flatMap((a) => (a?.startsWith(SESSION_ANCHOR) ? [a.slice(SESSION_ANCHOR.length)] : []))

/**
 * Whether the day's file changes what the version `v` makes of it: its blocks, its wake, the answer about a session of the version. Such a day keeps its plan
 * (`placesOn`), and only such a one may have a place the app left it (`usualPlace`, T6677) – one whose file says its type alone is as a day without a file.
 */
const changedByHand = (f: DayFile | undefined, v: TemplateVersion): boolean =>
  f != null && (f.blocks.length > 0 || f.cancelled.length > 0 || Object.keys(f.movedTo).length > 0 || f.wakeMin != null || v.blocks.some((b) => sessionsOf(b).some((id) => f.sessions[id] != null)))

/** `DayMaker` on what makes a day (`createDay`, `dayPlan`) – the templates with the one changed in place of its own. */
export const dayMaker =
  (inputs: Omit<DayInputs, 'date' | 'dayFile'>): DayMaker =>
  (t, date, dayFile) => {
    const snapshot = createDay({ ...inputs, templates: inputs.templates.map((x) => (x.id === t.id ? t : x)), date, dayFile })
    return { snapshot, plan: dayPlan(snapshot, dayFile) }
  }

/** A plan of a day as two of them are compared: where each block starts (null – not in it, or it never starts), whether it goes by `id` and who stands with it. */
function read(plan: readonly PlanBlock[], id: string) {
  const map = new Map(plan.map((b) => [b.id, b]))
  const chain = (x: string) => (map.has(x) ? chainOf(map, map.get(x)!) : { ids: [], round: false })
  const goes = (x: string): boolean => chain(x).ids.includes(id)
  return {
    map,
    chain,
    goes,
    start: (x: string): number | null => (map.has(x) ? plannedStart(map.get(x)!, map) : null),
    root: (x: string) => groupRootOf(map, x),
    /** The rest of its group; `id` and those that go with it – only when `whole` says so. */
    group: (x: string, whole: boolean): string[] => groupOf(plan, x).filter((y) => whole || (y !== id && !goes(y)))
  }
}

/** What `placesOn` judges: the change of the block `id` of the version `v` of `t` on one later day. */
interface LaterChange {
  t: Template
  v: TemplateVersion
  day: string
  later: LaterDays
  id: string
  /** The places the change gives on a day without a file. */
  plain: ReadonlyMap<string, BlockPlace>
  /** The block changed, with its hour when no other place will do; null – it is called off. */
  own: { block: PlanBlock; hour: BlockPlace } | null
  /** Whether a block that followed it leaves it (stays at its hour). */
  leaves: (id: string) => boolean
}

/**
 * The places of the blocks of the version `v` on the later day `day` your file changes (T6664 – with another file, or none, it is as any other day): every block
 * but `id` is in the day's plan exactly when it was, and starts when it did – by the plan the engine makes of that day before the change and after it, whatever the
 * file changes there (a wake, a block called off, moved, only noted). Each takes the first of these the plan agrees with: its place of the other days (`plain`); its
 * place of that day; the block it followed or stood beside there („po” a block the day does not have – it stays out of the plan with it, T6676), or the first of what
 * is left of its group; the hour it had. An hour no hour of the template shows (`unshiftedStart`: the last minutes before the first fixed block on a day of an earlier
 * wake) – the nearest it does.
 * `own` – the block `id` changed: at its place of the other days, or at its `hour` where the day would lose it or another block by it (T6677); one the file
 * holds stands where the file says, one the day did not have may come back. What still goes with it (not of those `leaves` says it left) goes to its new
 * hour, as on the other days. `left` – the template's blocks that kept their hours without it.
 */
function placesOn({ t, v, day, later, id, plain, own, leaves }: LaterChange): Stretch & { left: string[] } {
  const { before, after: file } = later.files.get(day)!
  if (!changedByHand(before, v)) return { day, places: plain, left: [...plain.keys()].filter((x) => x !== id) }
  const was = later.made(t, day, before)
  if (was.snapshot.templateId !== t.id) return { day, places: plain, left: [] }
  const blocks = [...v.blocks.filter((b) => b.id !== id && templateBlockIn(b, day)), ...(own ? [own.block] : [])]
  const known = new Map(blocks.map((b) => [dayIdOf(b, day, t.id), b]))
  const me = templateBlockId(day, t.id, id)
  const inFile = new Set(file.blocks.map((b) => b.id))
  const old = read(was.plan, me)
  const placeThen = (b: PlanBlock): BlockPlace => templatePlaceOn(b, day)
  /** Whether the block waits for itself on the day made so, through one of the file or one you took off that day too – it would not start even with that one back. */
  const roundIn = (snapshot: DaySnapshot, f: DayFile, x: string): boolean => {
    const all = new Map([...snapshot.blocks, ...f.blocks].map((b) => [b.id, b]))
    return all.has(x) && chainOf(all, all.get(x)!).round
  }
  /** What the block of the version goes after on the day: by the day's file where it has the block. */
  const anchorThen = (b: PlanBlock): string | null => {
    const mine = file.blocks.find((x) => x.id === dayIdOf(b, day, t.id))
    if (!mine) return placeThen(b).anchor
    const to = mine.anchor ? known.get(mine.anchor) : undefined
    return mine.anchor === me ? id : to ? afterBlock(to).anchor : null
  }
  /**
   * The blocks a block the day does not have waits for: any of them that is not there keeps it out. The one called off comes last – after it the block would
   * never come back to the day, whatever you give it back.
   */
  const waits = (b: PlanBlock): BlockPlace[] => {
    const refs: string[] = []
    for (let x: PlanBlock | undefined = b; x; x = v.blocks.find((y) => y.id === refs.at(-1))) {
      const anchor = anchorThen(x)
      if (!anchor || refs.includes(anchor)) break
      refs.push(anchor)
    }
    return (own ? refs : [...refs.filter((r) => r !== id), ...refs.filter((r) => r === id)]).map(afterRef)
  }

  /** The day with the block changed at `mine`, the others from their places `start`: the places it ends with, and how many of its blocks still stand elsewhere. */
  const settled = (mine: BlockPlace | null, start: ReadonlyMap<string, BlockPlace>): Stretch & { left: string[]; wrong: number } => {
    const places = new Map(blocks.map((b) => [b.id, start.get(b.id) ?? placeThen(b)]))
    if (mine) places.set(id, mine)
    const make = () => {
      const made = later.made({ ...t, versions: t.versions.map((x) => (x === v ? { ...v, blocks: withPlaces(blocks, places) } : x)) }, day, file)
      return { ...read(made.plan, me), snapshot: made.snapshot }
    }
    let now = make()
    /**
     * Whether the block (`x` – its id on the day) waits for itself in the template of that day – also where the file hides it: a later change would find neither
     * of the two – or on the day, where it did not (`roundIn`).
     */
    const circled = (blockId: string, x: string): boolean => {
      const there = new Map(withPlaces(blocks, places).map((b) => [b.id, b]))
      return chainOf(there, there.get(blockId)!).round || (roundIn(now.snapshot, file, x) && !roundIn(was.snapshot, before, x))
    }
    /** The block of the template of that day it stands beside there. */
    const headIn = (blockId: string): string | null => {
      const { alongside } = places.get(blockId)!
      return alongside != null && places.has(alongside) ? alongside : null
    }
    const kept = inFile.has(me) && now.map.has(me)
    // The day as it should be, in its own terms: what left `id` at its hour, the rest of a group together – the file's blocks that went with it still do, but
    // those one called off leaves in the file too. A day that keeps its own `id` on the change of its hour, or has none before and after it, lets go of nothing.
    const whole = own != null && (kept || (!old.map.has(me) && !now.map.has(me)))
    const rest = own || kept ? was.plan.filter((b) => !inFile.has(b.id) || !(b.anchor === me || b.alongside === me)) : was.plan
    const loose: Map<string, BlockPlace> = whole ? new Map() : released(rest, me, (x) => own != null && !leaves(known.get(x)?.id ?? x), !mine || mine.alongside != null)
    const want = read(withPlaces(was.plan, loose), me)
    /**
     * Whether the block stands in it beside one that stands beside another, or beside another with one of the file beside it – the minutes of that one count
     * from the first of the group. It takes the first of its places the plan agrees with then, though the plan agrees with this one too.
     */
    const chained = (x: string, b: PlanBlock): boolean => {
      const head = headIn(b.id)
      return head != null && (headIn(head) != null || file.blocks.some((y) => y.alongside === x))
    }
    const agrees = (x: string): boolean => {
      const at = now.start(x)
      if (own && !inFile.has(me) && now.map.has(me) && at != null && now.goes(x)) return want.map.has(x) ? want.goes(x) : !leaves(known.get(x)?.id ?? x)
      if (at == null) return old.start(x) == null && (!now.chain(x).round || old.chain(x).round)
      // In the same group – or beside the same first block (that block itself), while those that are not there yet have a turn of their own.
      const [has, should] = [now.group(x, whole), want.group(x, whole)]
      const off = [...has.filter((y) => !should.includes(y)), ...should.filter((y) => !has.includes(y))]
      return at === old.start(x) && (!off.length || (now.root(x) === want.root(x) && !now.chain(x).round && (want.root(x) != null || off.every((y) => known.has(y) && !inFile.has(y)))))
    }
    const options = (x: string, b: PlanBlock): BlockPlace[] => {
      const at = old.start(x)
      if (at == null) return waits(b)
      const delta = dayWakeMin(now.snapshot, file) - now.snapshot.templateWakeMin
      const hour = atHour(unshiftedStart({ fixed: b.fixed, anchor: null, durationMin: templateDurationOn(b, day) }, at, delta, morningBound(now.snapshot, file)))
      const root = groupRootOf(want.map, x)
      const to = known.get(root ?? want.map.get(x)!.anchor ?? '')
      const then = placeThen(b)
      return [...(!own && then.alongside === id ? [] : [then]), ...(!to ? [] : root == null ? [afterBlock(to)] : [{ ...hour, alongside: to.id, besideMin: besideOffset(want.map, x) }]), hour]
    }
    const depth = (x: string, b: PlanBlock): number => (old.start(x) == null ? waits(b).length : want.chain(x).ids.length)
    const order = [...known].filter(([x, b]) => b.id !== id && !isSessionEntry(b) && !inFile.has(x)).sort(([x, a], [y, b]) => depth(x, a) - depth(y, b))
    // One block may move another (the first fixed one bounds the morning of the wake, a series makes its room) – again until nothing changes.
    for (let pass = 0, moved = true; moved && pass < 4; pass++) {
      moved = false
      for (const [x, b] of order) {
        if (agrees(x) && !chained(x, b)) continue
        const then = places.get(b.id)!
        options(x, b).some((place) => {
          places.set(b.id, place)
          now = make()
          return agrees(x) && !circled(b.id, x)
        })
        if (!sameStep(places.get(b.id)!, then)) moved = true
      }
    }
    // One the day does not have from the template (it is in the file, called off, moved), in a chain of blocks beside each other – at its own hour there.
    const besides = (blockId: string): boolean => [...places.values()].some((p) => p.alongside === blockId)
    for (const [x, b] of known) {
      const [head, { startMin }] = [headIn(b.id), places.get(b.id)!]
      const hidden = inFile.has(x) || old.start(x) == null
      if (hidden && head != null && startMin != null && (besides(b.id) || headIn(head) != null)) places.set(b.id, atHour(startMin))
    }
    // Without the block itself, though the day had it or it is new – never, nor in a circle with one of the file; nor one beside it left beside a block that
    // stands beside another.
    const lost = mine != null && (circled(id, me) || (now.start(me) == null && (old.start(me) != null || !v.blocks.some((b) => b.id === id))))
    const uneven = mine?.alongside != null && (besides(id) || (now.root(me) != null && old.root(me) == null && file.blocks.some((b) => b.alongside === me)))
    // An occurrence of a series moved counts for less than a block lost or brought to the day: the app finds its place anew every day (D401).
    const weight = (x: string): number => ((old.map.get(x) ?? now.map.get(x)!).origin === 'series' ? 0.1 : 1)
    const wrong = [...new Set([...old.map.keys(), ...now.map.keys()])].filter((x) => x !== me && !agrees(x)).reduce((n, x) => n + weight(x), uneven ? 1 : 0)
    return { day, places, left: old.map.has(me) ? [...loose.keys()].flatMap((x) => known.get(x)?.id ?? []) : [], wrong: lost ? Number.POSITIVE_INFINITY : wrong }
  }
  // The change of an hour on a day that keeps its own copy asks nothing of the others there – unless the block could not be saved as it stands without them.
  // A block the file has is in the template as on the other days: nothing of this day asks for more.
  const place = own && plain.get(id)!
  const held = new Map([...known].flatMap(([x, b]) => (inFile.has(x) && plain.has(b.id) ? [[b.id, plain.get(b.id)!] as const] : [])))
  const tries: (() => ReturnType<typeof settled>)[] = [...(own && inFile.has(me) ? [() => settled(place, held)] : []), () => settled(place, plain), ...(own ? [() => settled(own.hour, held)] : [])]
  let best = tries[0]!()
  for (const next of tries.slice(1)) {
    if (!best.wrong) break
    const other = next()
    if (other.wrong < best.wrong) best = other
  }
  return best
}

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
 * that day, none of its version – says nothing of the template: it follows on. `later` – the days after it you changed by hand (`placesOn`), and the
 * day itself. The same template – it has the block there already on the day of the change (whatever a later date says – that was kept for good too); a string –
 * why not. `first` – judged on the first day of each version only (`hourToSave`: whether there is anything to write).
 */
export function templateWithHour(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, blockId: string, today: string, later: LaterDays | null = null, first = false): PermanentChange | string {
  const at = targetOn(t, laterOf(f.date, today))
  if (typeof at === 'string') return at
  const old = at.version.blocks.find((x) => x.id === blockId && !isSessionEntry(x) && templateBlockIn(x, at.from))
  if (!old) return templateCostGoneText(t.name)
  const byHand = (d: string): boolean => {
    const of = versionForDay(t, d)
    return d === at.from || (of != null && changedByHand(later?.files.get(d)?.before, of))
  }
  const was = [templatePlaceOn(old, at.from), usualPlace(t, at.version, old, at.from, byHand)]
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
    const placer = placerFor(b, plan, f, t.id, v, on, blockId)
    if (!placer) return NO_HOUR
    const end = nextFrom(t, v)
    const stretches = (first ? [on] : stretchesOf(v, on, later, end)).map((day): Stretch => {
      const same: Stretch = { day, places: new Map() }
      // The version of the day – on each of its days; a later one – where it stands as it did there (`laterField` of D640), but for days changed by hand.
      if (!templateBlockIn(x, day) || (v !== at.version && !was.some((p) => samePlace(p, usualPlace(t, v, x, day, byHand))))) return same
      const blocks = linkedOn(v, day)
      const leaves = (joins: boolean) => released(blocks, blockId, (id) => !left.has(id), joins)
      // Judged without those it leaves: „po bloku” of one that followed it until now is no circle.
      // One the days do not have for now may wait for it too (it comes back with it) – a block beside that one never starts either.
      const place = placer.on(withPlaces(blocks, leaves(false)), templateBlocksOn(v, day))
      if (samePlace(place, templatePlaceOn(x, day))) return same
      const loose = leaves(place.alongside != null)
      const plain = new Map([...loose, [blockId, place] as const])
      const made = later?.files.has(day) ? placesOn({ t, v, day, later, id: blockId, plain, own: { block: x, hour: placer.hour }, leaves: (id) => left.has(id) || loose.has(id) }) : { day, places: plain, left: [...loose.keys()] }
      if ((end == null || day < end) && blocks.some((y) => y.id === blockId)) for (const id of made.left) stayed.add(id)
      return made
    })
    if (v === at.version && !stretches[0]!.places.size) return { template: t, from: at.from, stayed: [] }
    const blocks = v.blocks.map((y) => placedIn(y, v.from, stretches))
    versions.push(blocks.some((y, i) => y !== v.blocks[i]) ? { ...v, blocks } : v)
  }
  return { template: versions.some((v, i) => v !== t.versions[i]) ? { ...t, versions } : t, from: at.from, stayed: [...stayed] }
}

/** The place of a template's block as one value of it (`templateWithField`). */
const PLACE: BlockField<BlockPlace> = {
  value: placeOf,
  steps: (b, from) => placeSteps(b, from).map((s) => ({ until: s.until, value: s.place })),
  write: (b, value, steps) => withPlaceSteps(b, value, steps.map((s) => ({ until: s.until, place: s.value }))),
  same: samePlace,
  on: templatePlaceOn
}

/**
 * The template with its block `blockId` at the hour `startMin` (the template's own hours) from `date` on (D1129 – „Co poprawić” of the week): the change of
 * `templateWithHour` with no day to take the place from – the later versions where the block stands as it did there too; what follows it in the template (and the
 * rest of its group) follows it on. The same template – it stands there already; a string – why not.
 */
export function templateWithStart(t: Template, blockId: string, startMin: number, date: string): TemplateCostChange | string {
  const at = targetOn(t, date)
  if (typeof at === 'string') return at
  if (!at.version.blocks.some((x) => x.id === blockId && !isSessionEntry(x) && templateBlockIn(x, at.from))) return templateCostGoneText(t.name)
  return templateWithField(PLACE, t, { date: at.from, blockId, today: at.from }, { startMin, anchor: null, alongside: null, besideMin: 0 })
}

/**
 * The template with the block `b` of yours from the day after its own (D1119): the version of that day has it from then on (`since`), the later ones whole.
 * `later` – the days after it you changed by hand (`placesOn`). The same template – it has the block already; a string – why not.
 */
export function templateWithAdded(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, later: LaterDays | null = null): PermanentChange | string {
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
    const placer = placerFor(b, plan, f, t.id, v, on, id)
    if (!placer) return NO_HOUR
    // After (beside) a block only on the days the version has it – else at its hour (T6658).
    const stretches = stretchesOf(v, on, later, nextFrom(t, v)).map((day): Stretch => {
      const plain = new Map([[id, placer.on(linkedOn(v, day))]])
      return later?.files.has(day) ? placesOn({ t, v, day, later, id, plain, own: { block: made, hour: placer.hour }, leaves: () => false }) : { day, places: plain }
    })
    const steps = stretches.slice(1).map((s, i) => ({ until: s.day, place: stretches[i]!.places.get(id)! }))
    const block = { ...withPlaceSteps(made, stretches.at(-1)!.places.get(id)!, steps), ...(on > v.from ? { since: on } : {}) }
    versions.push({ ...v, blocks: [...v.blocks.map((y) => placedIn(y, v.from, stretches)), block] })
  }
  return { template: { ...t, versions }, from: at.from, stayed: [] }
}

/**
 * The template without its block `blockId` from `date` on (D1119): the version of that day keeps it for the days before (`until`), a later one loses it. The
 * blocks that followed it, and the rest of its group, stay with their hours – each on the days it followed it, also from a later date only (T6656), and never
 * over an hour of its own from a date (T6657). `later` – the days made without it you changed by hand (`placesOn`). The same template – it is out already; a
 * string – why not.
 */
export function templateWithoutBlock(t: Template, blockId: string, date: string, later: LaterDays | null = null): PermanentChange | string {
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
      const plain = released(blocks, blockId, () => false)
      const made = later?.files.has(day) ? placesOn({ t, v, day, later, id: blockId, plain, own: null, leaves: () => true }) : { day, places: plain, left: [...plain.keys()] }
      if ((end == null || day < end) && blocks.some((y) => y.id === blockId)) for (const id of made.left) stayed.add(id)
      return made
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
  const r = templateWithHour(target.template, b, plan, f, target.block.id, today, null, true)
  return typeof r !== 'string' && r.template !== target.template
}

/** Whether the template `after` a change of the block `blockId` has another block at another place than `before` – the days you changed by hand must then be read (T6664). */
export const movesOthers = (before: Template, after: Template, blockId: string): boolean =>
  after.versions.some((v, i) => {
    const was = new Set(before.versions[i]!.blocks)
    return v.blocks.some((b) => b.id !== blockId && !was.has(b))
  })
