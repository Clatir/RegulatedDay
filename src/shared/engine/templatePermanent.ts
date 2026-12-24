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
 * template, on the day and in the files of the later days (`releasedInDay`: an anchor to a block the day lost would take its block with it). Pure – `renderer/features/plan/permanent.ts` reads the day in the turn of the save.
 */
import { plDayMonth } from '../format'
import { groupCount } from '../groupText'
import type { DaySnapshot } from '../model/events'
import { derivedId } from '../model/ids'
import {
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
import { dayWakeMin, firstFixedStart, SESSION_ANCHOR, sessionBlock, sessionBlockId, templateBlockId, unshiftedStart } from './createDay'
import { besideOffset, groupRootOf, leaveGroup, plannedStart, type BlockPatch } from './parallel'
import { keptStart } from './anchorCascade'
import { anchorsToHours } from './rigid'
import { templateBlocksOf } from './saveAs'
import { isOfTemplate, versionForDay } from './templateApply'
import { fieldFrom, laterField, templateCostArchivedText, templateCostGoneText, templateWithField, tileTemplateOf, type BlockField, type TemplateCostChange } from './templateCost'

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

/** The version's blocks on `on` with an anchor to a session written as `session:<id>` pointing at the session's entry (what `plannedStart` can follow). */
function linkedOn(v: TemplateVersion, on: string): PlanBlock[] {
  const entries = new Map(v.blocks.filter(isSessionEntry).map((b) => [`${SESSION_ANCHOR}${sessionIdOf(b)}`, b.id]))
  return templateBlocksOn(v, on).map((b) => (b.anchor && entries.has(b.anchor) ? { ...b, anchor: entries.get(b.anchor)! } : b))
}

/** The hours (logical minutes) of the version's blocks on `on`, by their ids – also of one „po bloku” or beside another; null – the version gives it none. */
export function templateHours(v: TemplateVersion, on: string): (id: string) => number | null {
  const map = new Map(linkedOn(v, on).map((b) => [b.id, b]))
  return (id) => (map.has(id) ? plannedStart(map.get(id)!, map) : null)
}

/**
 * Where the day's block `b` (of `plan`) stands in the version `v` from `on` (D1119) – `id`: its id there. After or beside a block the version has on every
 * day from then on (a session of it too) – that block; any other – its hour, in the template's hours (`unshiftedStart`, the morning bounded by the version's
 * first fixed block – the rule of „Zapisz jako szablon…”, D617). Null – the plan gives it no hour.
 */
export function templatePlaceFor(b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, templateId: string, v: TemplateVersion, on: string, id: string): BlockPlace | null {
  const blocks = linkedOn(v, on)
  const held = new Set(v.blocks.filter((x) => x.until == null).map((x) => x.id))
  const there = new Map<string, PlanBlock>()
  for (const x of blocks) if (x.id !== id && held.has(x.id)) there.set(isSessionEntry(x) ? sessionBlockId(f.date, sessionIdOf(x)) : templateBlockId(f.date, templateId, x.id), x)
  // A block that already follows this one in the template (or stands beside it) cannot be the one it follows: neither would ever start.
  const byId = new Map(blocks.map((x) => [x.id, x]))
  const free = (x: PlanBlock | undefined): PlanBlock | null => {
    const seen = new Set<string>()
    for (let at = x; at; at = byId.get(at.anchor ?? at.alongside ?? '')) {
      if (at.id === id || seen.has(at.id)) return null
      seen.add(at.id)
    }
    return x ?? null
  }
  const days = new Map(plan.map((x) => [x.id, x]))
  const root = groupRootOf(days, b.id)
  const head = root != null ? free(there.get(root)) : null
  const beside = head?.alongside == null ? head : null
  const after = beside == null && root == null && b.anchor ? free(there.get(b.anchor)) : null
  if (after) return { startMin: null, anchor: isSessionEntry(after) ? `${SESSION_ANCHOR}${sessionIdOf(after)}` : after.id, alongside: null, besideMin: 0 }
  const at = plannedStart(b, days)
  if (at == null) return null
  const year = Number(f.date.slice(0, 4))
  const hourOf = (e: SessionEntry): number => sessionBlock(entryDef(e, year), f.date, f.holidays)?.startMin ?? e.startMin
  const firstFixed = firstFixedStart(blocks.flatMap((x) => (x.id === id ? [] : [isSessionEntry(x) ? { ...x, startMin: hourOf(x) } : x])))
  const startMin = unshiftedStart({ fixed: b.fixed, anchor: null, durationMin: b.durationMin }, at, f.delta, firstFixed)
  return { startMin, anchor: null, alongside: beside?.id ?? null, besideMin: beside ? besideOffset(days, b.id) : 0 }
}

// ─── The template with the change ───

const PLACE: BlockField<BlockPlace> = {
  value: placeOf,
  steps: (b, from) => placeSteps(b, from).map((s) => ({ until: s.until, value: s.place })),
  write: (b, value, steps) => withPlaceSteps(b, value, steps.map((s) => ({ until: s.until, place: s.value }))),
  same: samePlace,
  on: templatePlaceOn
}

/** The template changed, the first day the change takes, and the blocks that followed the block (or stood beside it) and kept their hours – by their ids there, in any version. */
export interface PermanentChange extends TemplateCostChange {
  stayed: readonly string[]
}

const NO_HOUR = 'ten blok nie ma godziny w planie.'

/** The later of two dates. */
const laterOf = (a: string, b: string): string => (a > b ? a : b)

/**
 * The blocks of the version that lose `id` from `on` – those „po bloku” of it and the rest of a parallel group it was the first of – where they stood (D708
 * p. 3, D492). `follows` – a block that still goes with it (as on the day); a group stays with it only whole.
 */
function released(v: TemplateVersion, id: string, on: string, follows: (id: string) => boolean): Map<string, BlockPlace> {
  const blocks = linkedOn(v, on)
  const map = new Map(blocks.map((b) => [b.id, b]))
  const group = leaveGroup(blocks, id)
  const patches = [...followersOf(blocks, id).filter((p) => !follows(p.id)), ...(group.some((p) => !follows(p.id)) ? group : [])]
  return new Map(patches.map((p) => [p.id, placeOf({ ...map.get(p.id)!, ...p.patch })]))
}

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

/** The blocks of `v` with each of `places` its place from `on`. */
const placedFrom = (v: TemplateVersion, on: string, places: ReadonlyMap<string, BlockPlace>): PlanBlock[] => v.blocks.map((b) => (places.has(b.id) ? fieldFrom(PLACE, b, v.from, on, places.get(b.id)!) : b))

/** The template, the version that makes the day of the change and its first day – or why not. */
function targetOn(t: Template, date: string): { version: TemplateVersion; from: string } | string {
  if (t.archived) return templateCostArchivedText(t.name)
  const version = versionForDay(t, date)
  return version ? { version, from: laterOf(date, version.from) } : templateCostGoneText(t.name)
}

/**
 * The template with the hour of its block `blockId` as the day's block `b` has it, from the block's day – never before `today` (D1119): the version of that
 * day changed in place, the later ones where the block stands as it did there (one put elsewhere stays). The blocks that follow it in the template and that
 * the day has without it (and the rest of its group) keep their hours; one the day does not have – called off or moved that day, none of its version – says
 * nothing of the template: it follows on. The same template – it has the block there already; a string – why not.
 */
export function templateWithHour(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, blockId: string, today: string): PermanentChange | string {
  const at = targetOn(t, laterOf(f.date, today))
  if (typeof at === 'string') return at
  const old = at.version.blocks.find((x) => x.id === blockId && !isSessionEntry(x) && templateBlockIn(x, at.from))
  if (!old) return templateCostGoneText(t.name)
  const was = PLACE.on(old, at.from)
  const days = new Map(plan.map((x) => [x.id, x]))
  const follows = (id: string): boolean => {
    const x = days.get(templateBlockId(f.date, t.id, id))
    return x == null || x.anchor === b.id || groupRootOf(days, x.id) === b.id
  }
  // What the day left behind – judged on the version that makes it; the later versions let go of those only.
  const left = released(at.version, blockId, at.from, follows)
  const stayed = new Set<string>()
  const versions: TemplateVersion[] = []
  for (const v of t.versions) {
    const x = v.from < at.version.from ? undefined : v.blocks.find((y) => y.id === blockId && !isSessionEntry(y))
    if (!x) {
      versions.push(v)
      continue
    }
    const on = laterOf(at.from, v.from)
    const place = templatePlaceFor(b, plan, f, t.id, v, on, blockId)
    if (!place) return NO_HOUR
    // The version of the day – from its day on; a later one – where it stands as it did there (`laterField` of D640).
    const next = v === at.version ? fieldFrom(PLACE, x, v.from, on, place) : laterField(PLACE, x, v.from, was, place)
    if (next === x) {
      versions.push(v)
      continue
    }
    const loose = v === at.version ? left : released(v, blockId, on, (id) => !left.has(id))
    for (const id of loose.keys()) stayed.add(id)
    versions.push({ ...v, blocks: placedFrom(v, on, loose).map((y) => (y.id === blockId ? next : y)) })
  }
  return { template: versions.some((v, i) => v !== t.versions[i]) ? { ...t, versions } : t, from: at.from, stayed: [...stayed] }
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
 * The same template – it has the block already; a string – why not.
 */
export function templateWithAdded(t: Template, b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame): PermanentChange | string {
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
    const place = templatePlaceFor(b, plan, f, t.id, v, on, id)
    if (!place) return NO_HOUR
    versions.push({ ...v, blocks: [...v.blocks, { ...withPlaceSteps(made, place, []), ...(on > v.from ? { since: on } : {}) }] })
  }
  return { template: { ...t, versions }, from: at.from, stayed: [] }
}

/**
 * The template without its block `blockId` from `date` on (D1119): the version of that day keeps it for the days before (`until`), a later one loses it. The
 * blocks that followed it, and the rest of its group, stay with their hours. The same template – it is out already; a string – why not.
 */
export function templateWithoutBlock(t: Template, blockId: string, date: string): PermanentChange | string {
  const at = targetOn(t, date)
  if (typeof at === 'string') return at
  const stayed = new Set<string>()
  const versions = t.versions.map((v) => {
    const x = v.from < at.version.from ? undefined : v.blocks.find((y) => y.id === blockId && !isSessionEntry(y))
    const on = laterOf(at.from, v.from)
    if (!x || (x.until != null && x.until <= on)) return v
    const loose = released(v, blockId, x.since != null ? laterOf(on, x.since) : on, () => false)
    for (const id of loose.keys()) stayed.add(id)
    // Out of the version's every day – out of the version; else its days before stay.
    const gone = on <= v.from || (x.since != null && x.since >= on)
    return { ...v, blocks: placedFrom(v, on, loose).flatMap((y) => (y.id !== blockId ? [y] : gone ? [] : [{ ...y, until: on }])) }
  })
  return { template: versions.some((v, i) => v !== t.versions[i]) ? { ...t, versions } : t, from: at.from, stayed: [...stayed] }
}

/** Whether „Zapisz godzinę na stałe” has something to write for the day's block `b` (its template's block – `tileTemplateOf`): not when the template has it there already. */
export function hourToSave(templates: readonly Template[], b: PlanBlock, plan: readonly PlanBlock[], f: DayFrame, today: string): boolean {
  const target = tileTemplateOf(templates, b, f.date)
  if (!target) return false
  const r = templateWithHour(target.template, b, plan, f, target.block.id, today)
  return typeof r !== 'string' && r.template !== target.template
}
