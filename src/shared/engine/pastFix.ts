/**
 * D1114: the past of a day corrected where it is drawn. A block gone by has its real hours changed by an edge of its tile or by „Zaczął się · Skończył
 * się” of its panel, a gap between the tiles („co tu było?”) takes an answer, and a block put in wholly before now counts as done at once. One judge for
 * every place (the axis of „Dziś”, the columns of „Tydzień” and „3 dni”, the panel, the phone, the ritual's „Skończył się o …”) and again in the main
 * process on the day as it is at the click (`DataFolder.pastChange`), which writes it; its „Cofnij” takes it back whole or not at all.
 *
 * What is written are the events the log has known: a correction (`block.fix`), an end taken back and given again, „odbył się” (`happenedDrafts`) – so
 * the results of older logs stay. The hours of the plan stay as planned; only a block put in afterwards has them moved with what it ran (its plan was
 * what happened, never a guess to be measured by) – and every other field its start carries too (T6667): the energy, the statistics and the history read
 * the start, so a change of its entry – here or by any other way (`DataFolder.edit`) – writes its run anew from the entry (`pastRunDrafts`).
 */
import { dayBlocksFrom, dayFileFrom, type PlanBlock } from '../model/plan'
import { dayBlocks, dayRaw, isRaw, patchedBlock, putBlock, putRawBlock, takeBlock, type Raw } from '../data/dayEdits'
import { deepEqual, intoGoneItem, recordEdit, setAt, valueAt, type Path } from '../data/merge'
import { paths } from '../data/paths'
import { logicalClock } from '../format'
import { compareEvents, isKnown, type AnyEvent, type LogEvent } from '../model/events'
import type { AttachmentUndo } from '../model/attachment'
import { isPlain } from '../model/settings'
import { isIsoDate } from '../time/zone'
import { plannedSpan, type BlockInfo } from './blocks'
import { dayPlan } from './createDay'
import { computeDay, type DayContext, type DayState } from './day'
import { pastHappened } from './energy'
import { END_AT_RULE, foldFacts, type BlockFact } from './facts'
import { atOf, idxOf, idxOfLogical, logicalSpan } from './grid'
import { happenedDrafts, happenedEnd } from './happened'
import { placePatch } from './parallel'
import { simEvents } from './sim'
import { RUN_KINDS, type TimerDraft } from './timer'

/** The edges snap to this grid, as every edge of the axis; the shortest block an edge leaves. */
export const EDGE_STEP_MIN = 5

/** The reason of its `undo` events – never 'user', which says you wanted the app's own start or end not to happen (`selfRun.ts`, `timer.ts`). */
const PAST_REASON = 'past'

/** A gap shorter than this asks nothing. */
export const GAP_MIN = 15

export interface PastHours {
  startMin: number
  endMin: number
}

/** What may be corrected of a block gone by: the hours it stands at (minutes of the logical day) and how far each edge goes. */
export interface PastEdges extends PastHours {
  /** Its start may be given – never a session's: it begins with „Zacznij” only (D192). */
  start: boolean
  /** It ran by the log; false – a block of the plan nobody said anything of. */
  ran: boolean
  /** The hours of the plan; null – none (a block outside it, one put in after the fact: its plan is what happened). */
  planned: PastHours | null
  earliestStart: number
  latestStart: number
  earliestEnd: number
  latestEnd: number
}

/** A block's place in the past, in minutes of the day's grid. */
interface PastPlace {
  info: BlockInfo
  fact: BlockFact | undefined
  from: number
  to: number
  ran: boolean
  /** Where its first run ends – its start lies before it (a block with a pause). */
  firstEnd: number
}

/** The last run of a block parked after it began: its end's event keeps it on the list „Zaparkowane” (D1040), so only its hour is corrected – after that run began. */
const parkedRun = (p: PastPlace): BlockFact['runs'][number] | undefined => (p.fact?.parkedBegun != null ? p.fact.runs.at(-1) : undefined)

const isSession = (b: BlockInfo): boolean => b.rules.kind === 'session' || b.origin === 'session'

/** What the past of a block is read from. */
type PastState = Pick<DayState, 'grid' | 'now' | 'blocks' | 'facts'>

/** How far the past reaches in the day: now, or the end of a day gone by. */
const pastEnd = (state: Pick<DayState, 'grid' | 'now'>): number => Math.min(state.now, state.grid.length)

function pastPlace(state: PastState, id: string): PastPlace | null {
  const info = state.blocks.find((b) => b.id === id)
  if (!info) return null
  const fact = state.facts.blocks.get(id)
  if (fact?.startedAt != null) {
    // One that runs or waits paused has no past end yet: its end is „Zakończ o…” and the lower edge of a running block (D365, D700).
    if (fact.endedAt == null) return null
    return { info, fact, from: fact.startedAt, to: fact.endedAt, ran: true, firstEnd: fact.runs.length > 1 ? fact.runs[0]!.to : fact.endedAt }
  }
  // D192: a session nobody began counts as cancelled – no hours are given to it afterwards.
  if (!info.inPlan || isSession(info) || fact?.parkedAt != null || fact?.cancelledAt != null) return null
  const span = plannedSpan(info, new Map(state.blocks.map((b) => [b.id, b])))
  if (!span) return null
  const to = happenedEnd(info, span.start, span.end, info.decompress?.until ?? null)
  return to > pastEnd(state) || to <= span.start ? null : { info, fact, from: span.start, to, ran: false, firstEnd: to }
}

/** What the edges and the fields of block `id` may do; null – it is not past (it runs, waits, is still to come), was parked or cancelled. */
export function pastEdges(state: PastState, id: string): PastEdges | null {
  const p = pastPlace(state, id)
  if (!p) return null
  const at = (idx: number) => logicalSpan(state.grid, idx, idx).startMin
  const plan = p.info.inPlan && !addedPast(p.fact) ? plannedSpan(p.info, new Map(state.blocks.map((b) => [b.id, b]))) : null
  return {
    ...logicalSpan(state.grid, p.from, p.to),
    start: !isSession(p.info),
    ran: p.ran,
    planned: plan ? logicalSpan(state.grid, plan.start, plan.end) : null,
    earliestStart: at(0),
    latestStart: at(Math.max(0, p.firstEnd - EDGE_STEP_MIN)),
    earliestEnd: at((parkedRun(p)?.from ?? p.from) + EDGE_STEP_MIN),
    latestEnd: at(pastEnd(state))
  }
}

/** A block put in after the fact and only so: its hours in the plan are what happened, both go together. */
export const addedPast = (f: BlockFact | undefined): boolean => f?.addedPast === true && f.startHow === 'plan' && f.endedAt != null && f.runs.length === 1

/** The fields of a block's entry in the day's file its start carries (`startPlanned`, `happenedDrafts`) or its hours come from. */
const CARRIED_FIELDS = [
  'name',
  'task',
  'routine',
  'requests',
  'autoStart',
  'categoryId',
  'variantId',
  'durationMin',
  'fixed',
  'costs',
  'bgCostPct',
  'background',
  'noEnergy',
  'startMin',
  'anchor',
  'alongside',
  'besideOf',
  'besideMin'
] as const satisfies ReadonlyArray<keyof PlanBlock>

/** The fields of a block put in after the fact a window may give at once (`fields`): what its panel changes – carried by the start, and those that only go along. */
const GIVEN_FIELDS = [...CARRIED_FIELDS.filter((k) => k !== 'alongside' && k !== 'besideOf' && k !== 'besideMin'), 'note', 'steps', 'regenAfter', 'recorder'] as const satisfies ReadonlyArray<keyof PlanBlock>

/** Whether a change of these fields of a block changes what its start carries or its hours. */
export const carriedPatch = (patch: Partial<PlanBlock>): boolean => CARRIED_FIELDS.some((k) => k in patch)

/** What the panel's change of a block put in after the fact asks for: the length a routine brings with it is no time it took – its hours stay. */
export function addedFields(patch: Partial<PlanBlock>): Partial<PlanBlock> {
  if (patch.routine == null) return patch
  const { durationMin: _usual, ...rest } = patch
  return rest
}

/** The blocks of the day's file whose entry differs from `before` to `after` in what a start carries (one not there before too). */
export function carriedChanged(before: Raw | null, after: Raw | null, date: string): string[] {
  if (!after) return []
  const was = new Map((before ? dayFileFrom(before, date).blocks : []).map((b) => [b.id, b]))
  return dayFileFrom(after, date).blocks.flatMap((b) => (was.has(b.id) && CARRIED_FIELDS.every((k) => deepEqual(was.get(b.id)![k], b[k])) ? [] : [b.id]))
}

/** What is asked of the past. */
export type PastAct =
  /** The hours of a block gone by – both, as they are to be. */
  | { k: 'hours'; block: string; startMin: number; endMin: number }
  /** Fields of a block put in after the fact (`addedPast`), changed in its panel: its entry and what it ran, together (T6667). */
  | { k: 'fields'; block: string; fields: Partial<PlanBlock> }
  /** A block put in at hours gone by: in the plan and done. */
  | { k: 'add'; block: PlanBlock }
  /** „Nie odbył się”: what it ran is off the day, a block of the plan is cancelled. */
  | { k: 'off'; block: string }
  /** „Usuń” of blocks put in after the fact (`addedPast`): out of the plan with all they ran – it was only ever there with them (D336 keeps a real run). */
  | { k: 'remove'; blocks: string[] }
  /** „Coś innego”: that block did not happen, this one did. */
  | { k: 'instead'; block: string; with: PlanBlock }
  /** „Wolne” in a gap: nothing to put in, nothing to ask. */
  | { k: 'free'; startMin: number; endMin: number }

/** What `pastChange` writes: the day's file (null – as it was) and the events. */
export interface PastChange {
  after: Raw | null
  drafts: TimerDraft[]
  hours: PastHours
  undo: Omit<PastUndo, 'day' | 'written'>
  /** You changed nothing: what the block ran only followed its plan – no „Cofnij”. */
  follows?: true
}

/** A field of the day's file as a change found it and left it (`recordEdit`). */
export interface PastEdit {
  path: Path
  base: unknown
  value: unknown
}

/** What its „Cofnij” needs. */
export interface PastUndo {
  day: string
  written: string[]
  /** The blocks whose events it wrote. */
  blocks: string[]
  /** The blocks it put into the day's file. */
  added: string[]
  /**
   * What it changed of the entry of a block put in after the fact (its hours, its fields): „Cofnij” puts these fields back while they stand as it left
   * them, and what the block ran follows its entry (`pastRunDrafts`) – so a change of another field made since stays, and refuses nothing.
   */
  edits?: PastEdit[]
  /** The blocks it took out of the day's file („Usuń”), each as the file held it. */
  taken?: Raw[]
  /** Their own attachments removed with them (D410) – written beside the file by `DataFolder.pastChange`. */
  attachments?: AttachmentUndo
}

export const PAST_TEXT = {
  gone: 'ten blok zmienił się w międzyczasie',
  day: 'tego dnia nie da się poprawić',
  session: 'początku sesji nie da się cofnąć – zaczyna się po „Zacznij”',
  order: 'koniec musi być po początku',
  future: 'ta godzina jeszcze nie minęła',
  before: 'dzień zaczyna się o 04:00',
  pause: (clock: string) => `początek musi być przed pierwszą przerwą (${clock})`,
  parked: (clock: string) => `blok jest na liście „Zaparkowane” – koniec musi być po wznowieniu o ${clock}`,
  notPast: 'ten blok jeszcze się nie skończył',
  closed: 'ten blok został od tamtej pory zmieniony',
  undone: 'ta zmiana jest już cofnięta',
  folder: 'plan dnia spotkał się ze zmianą z innego urządzenia – spróbuj za chwilę'
} as const

const live = (state: Pick<DayState, 'facts'>, e: AnyEvent): boolean => isKnown(e) && !state.facts.undone.has(e.id)
const blockOf = (e: AnyEvent): unknown => (e as { block?: unknown }).block

/** The live events of what a block ran (`unrun` of D706 takes back the same). */
const runEvents = (ctx: DayContext, state: DayState, id: string): AnyEvent[] => ctx.events.filter((e) => RUN_KINDS.has(e.k) && blockOf(e) === id && live(state, e))
const undoOf = (events: readonly Pick<AnyEvent, 'id'>[], at: number): TimerDraft[] => events.map((e) => ({ k: 'undo', at, target: e.id, reason: PAST_REASON }))

/** „Odbył się” at hours gone by, of a block put in after the fact (`past` – told from one confirmed by its plan). */
function addedDrafts(info: BlockInfo, plan: readonly PlanBlock[], from: number, to: number): TimerDraft[] {
  return happenedDrafts(info, plan, from, to).map((d) => (d.k === 'block.start' ? { ...d, past: true as const } : d))
}

/** The hours of a run, in indexes of the day's grid. */
interface Run {
  from: number
  to: number
}
const lengthOf = (r: Run): number => r.to - r.from
const ranOf = (f: BlockFact): Run => ({ from: f.startedAt!, to: f.endedAt! })

/** The hours a block put in after the fact has by its entry: its own hour in the plan (one „po bloku” stays where it ran) and its length. */
function entryRun(info: BlockInfo, f: BlockFact): Run {
  const from = info.start != null && info.anchor == null ? info.start : f.startedAt!
  return { from, to: happenedEnd(info, from, from + info.durationMin, info.decompress?.until ?? null) }
}

type Start = Extract<LogEvent, { k: 'block.start' }>
/** The hours a start was written with: the entry's of then. */
const writtenRun = (g: DayState['grid'], e: Start): Run => {
  const from = idxOf(g, e.at)
  return { from, to: from + Number((e.planned as { durationMin?: unknown }).durationMin ?? 0) }
}

/** The live starts of a block, the one its facts stand on first: of two (two computers wrote it anew apart) the first counts, as in the fold. */
const liveStarts = (events: readonly AnyEvent[]): Start[] => events.filter((e): e is Start => isKnown(e) && e.k === 'block.start').sort(compareEvents)

/** `ran` as the entry moved from `was` to `is`: its start and its length – each the entry's where it changed, else as it ran. */
function movedRun(ran: Run, was: Run, is: Run): Run {
  const from = is.from === was.from ? ran.from : is.from
  return { from, to: from + lengthOf(lengthOf(is) === lengthOf(was) ? ran : is) }
}

/**
 * T6674: the hours the run of a block put in after the fact stands by. The entry alone moves none – nobody said they are what happened: a plan changed by a
 * version that does not know such a block (its hour may be yet to come), or the plan's half of a block dragged ahead (D706) whose `unrun` is on its way.
 * The entry's start or length counts where another live start of the block says it too (two computers gave the hours apart, their files joined) – not over
 * an end corrected in the log (`block.fix`, the ritual of an older version).
 */
function stoodRun(g: DayState['grid'], events: readonly AnyEvent[], is: Run, ran: Run): Run {
  const [start, ...others] = liveStarts(events)
  if (!start || !others.length || events.some((e) => e.k === 'block.fix')) return ran
  const said = others.map((e) => writtenRun(g, e))
  const was = writtenRun(g, start)
  const from = is.from !== was.from && said.some((x) => x.from === is.from) ? is.from : ran.from
  return { from, to: from + lengthOf(lengthOf(is) !== lengthOf(was) && said.some((x) => lengthOf(x) === lengthOf(is)) ? is : ran) }
}

/** What a start carries of the entry itself – not of the settings, the routine's record or the group, which may change after it (D512, D1083). */
const OWN_PLANNED = ['name', 'task', 'routine', 'requests', 'autoStart', 'categoryId', 'variantId', 'durationMin', 'fixed', 'costs', 'bgCostPct'] as const

/** The events of the run of a block put in after the fact – without a mark of the ritual („zrobiony”, „nie zrobiony”): said of the block, not of its hours. */
const addedEvents = (ctx: DayContext, state: DayState, id: string): AnyEvent[] => runEvents(ctx, state, id).filter((e) => e.k !== 'block.mark')

/**
 * T6667: what the blocks `ids` put in after the fact ran, written anew where it no longer is what their entries in the plan say (`ctx.plan`) – the events
 * of the run taken back and „odbył się” given again, in one go. Every reader of what happened (the energy, the statistics, the history of lengths, the
 * answers of a gap) reads `block.start.planned`, never the entry. Nothing for a block that is no such block now – begun again, moved ahead (D706). The
 * hours are those you gave (`runs` – by a change of them), else as they stand (`stoodRun`, T6674): what a block is comes from its entry, when it was – from
 * the log. The group it was begun in is no reason of its own: another block may have left it, and only a running block's is read. `own` – only what the
 * entry itself holds is compared (the leader's look, `DataFolder.addedTasks`): a change of the settings is no change of it.
 */
export function pastRunDrafts(ctx: DayContext, state: DayState, ids: Iterable<string>, at: number, runs: ReadonlyMap<string, Run> = new Map(), own = false): TimerDraft[] {
  const g = state.grid
  return [...new Set(ids)].flatMap((id) => {
    const f = state.facts.blocks.get(id)
    const info = state.blocks.find((b) => b.id === id)
    if (!f || !addedPast(f) || !info?.inPlan) return []
    const events = addedEvents(ctx, state, id)
    const start = liveStarts(events)[0]
    if (!start) return []
    const is = entryRun(info, f)
    const asked = runs.get(id) ?? stoodRun(g, events, is, ranOf(f))
    // Hours reaching past now are none it had: dragged ahead, its run goes by the click that follows (`unrun`).
    const run = asked.from >= 0 && asked.to > asked.from && asked.to <= pastEnd(state) ? asked : ranOf(f)
    const [draft, ...rest] = addedDrafts(info, ctx.plan, atOf(g, run.from), atOf(g, run.to))
    const made = draft as TimerDraft & { planned: Raw; bg: boolean; group?: string }
    // Begun alone and the first of a group since (one put in beside it later): begun alone it stays.
    const { group, ...alone } = made
    const want: typeof made = start.group == null && group === id ? alone : made
    const has = start.planned as unknown as Raw
    // Its length stays the one it was written with while the run has another than the entry (`pastRunBehind`).
    const next: Raw = lengthOf(run) === lengthOf(is) ? want.planned : { ...want.planned, durationMin: has.durationMin }
    const entry = ctx.plan.find((b) => b.id === id)!
    const same =
      f.startedAt === run.from &&
      f.endedAt === run.to &&
      OWN_PLANNED.every((k) => deepEqual(has[k], next[k])) &&
      ((own && entry.background == null) || start.bg === want.bg) &&
      ((own && typeof entry.noEnergy !== 'boolean') || (has.noEnergy === true) === (next.noEnergy === true))
    if (same) return []
    // D512: the cost of its routine as the block began with it – also written anew, while the routine is the same.
    const { routineCosts: _now, ...others } = next
    const kept = deepEqual(has.routine, next.routine) && has.categoryId === next.categoryId
    const planned = kept ? { ...others, ...('routineCosts' in has ? { routineCosts: has.routineCosts } : {}) } : next
    return [...undoOf(events, at), { ...want, planned }, ...rest]
  })
}

/** T6674: the hours given by a change of the entries of `ids` – from `was` (the block's hours before it; null – none known) to the entry in `state`. */
function givenRuns(state: DayState, ids: Iterable<string>, was: (id: string, f: BlockFact) => Run | null): Map<string, Run> {
  return new Map(
    [...ids].flatMap((id): Array<[string, Run]> => {
      const f = state.facts.blocks.get(id)
      const info = state.blocks.find((b) => b.id === id && b.inPlan)
      const before = f && info && addedPast(f) ? was(id, f) : null
      return before ? [[id, movedRun(ranOf(f!), before, entryRun(info!, f!))]] : []
    })
  )
}

const entryRunIn = (state: DayState) => (id: string, f: BlockFact): Run | null => {
  const info = state.blocks.find((b) => b.id === id && b.inPlan)
  return info ? entryRun(info, f) : null
}

/** What the blocks `ids` put in after the fact ran after an edit of the day's plan (`ctx` – with it) from the file `before`: what they are by their entries, the hours – those the edit itself changed. */
export function pastEditDrafts(ctx: DayContext, state: DayState, before: Raw | null, ids: Iterable<string>, at: number): TimerDraft[] {
  const list = [...ids]
  const was = before ? entryRunIn(computeDay({ ...ctx, plan: planOf(ctx, before) })) : () => null
  return pastRunDrafts(ctx, state, list, at, givenRuns(state, list, was))
}

/**
 * T6674: of `ids`, the blocks put in after the fact whose length the log corrected since their run was written (the ritual's „Skończył się o …” of an older
 * version – `block.fix` alone) with the entry still as it was: it is to catch up (`fields` with nothing changed), never to take the end back.
 */
export function pastRunBehind(ctx: DayContext, state: DayState, ids: Iterable<string>): string[] {
  return [...ids].filter((id) => {
    const f = state.facts.blocks.get(id)
    const info = state.blocks.find((b) => b.id === id && b.inPlan)
    const start = f && info && addedPast(f) ? liveStarts(addedEvents(ctx, state, id))[0] : undefined
    if (!f || !info || !start) return false
    const was = writtenRun(state.grid, start)
    const is = entryRun(info, f)
    const length = lengthOf(ranOf(f))
    return length !== lengthOf(was) && length !== lengthOf(is) && is.from === was.from
  })
}

const planOf = (ctx: DayContext, raw: Raw): PlanBlock[] => dayPlan(ctx.snapshot, dayFileFrom(raw, ctx.date))

/**
 * The hours of a block that ran given as `from`–`to` (indexes of the grid). The order of the corrections matters to the fold (a start before the end of
 * the first run, an end after the start of the last one – `facts.ts`), so each way is laid on trial and the first that gives these very hours is the one
 * written: a correction of an end of yours; an automatic end taken back and given by you (as the ritual does, D190); an end before the last pause – the
 * runs after it cut, as „Zakończ o…” cuts them (D700). A block parked after it began keeps its end's event: only its hour is corrected (D1040).
 */
function ranHours(ctx: DayContext, state: DayState, p: PastPlace, from: number, to: number, at: number): TimerDraft[] | null {
  const id = p.info.id
  const g = state.grid
  const f = p.fact!
  const fixStart: TimerDraft[] = from === p.from ? [] : [{ k: 'block.fix', block: id, at, start: atOf(g, from), end: null }]
  const fixEnd: TimerDraft[] = to === p.to ? [] : [{ k: 'block.fix', block: id, at, start: null, end: atOf(g, to) }]
  const fits = (drafts: readonly TimerDraft[]): boolean => {
    const x = foldFacts(g, [...ctx.events, ...simEvents(ctx, drafts, at)]).blocks.get(id)
    return x?.startedAt === from && x.endedAt === to && x.runs.every((r) => r.to >= r.from && r.to <= to)
  }
  const auto = f.endId != null && state.facts.autos.some((a) => a.id === f.endId)
  const ways: TimerDraft[][] = []
  if (to !== p.to && f.parkedBegun == null && f.endId) {
    const again = (rule: string | null): TimerDraft[] => [...undoOf([{ id: f.endId! }], at), { k: 'block.end', block: id, at: atOf(g, to), done: true, rule }]
    if (auto) ways.push([...again(null), ...fixStart], [...again(null), ...fixStart, ...fixEnd])
    ways.push([...fixEnd, ...fixStart], [...fixStart, ...fixEnd])
    // Before the last pause: the end given again there, without the corrections of the end it had.
    const ends = ctx.events.filter((e) => e.k === 'block.fix' && blockOf(e) === id && live(state, e) && (e as { end?: unknown }).end != null)
    const start = fixStart.length || f.startHow !== 'given' ? fixStart : [{ k: 'block.fix' as const, block: id, at, start: atOf(g, from), end: null }]
    const cut = [...again(END_AT_RULE), ...undoOf(ends, at), ...start]
    ways.push(cut, [...cut, { k: 'block.fix', block: id, at, start: null, end: atOf(g, to) }])
  } else ways.push([...fixEnd, ...fixStart], [...fixStart, ...fixEnd])
  return ways.find(fits) ?? null
}

/** The new end of a block that ran, as the ritual gives it („skończył się o …”); null – not after its start, after now, or the end it has already. */
export function pastEndDrafts(ctx: DayContext, state: DayState, id: string, endMs: number, at: number): TimerDraft[] | null {
  const p = pastPlace(state, id)
  const to = Math.round((endMs - state.grid.start) / 60_000)
  // The very end it has: „given by you” is the answer itself, not a change of the hours – the caller writes it as ever.
  if (!p?.ran || to === p.to || to <= p.from || to > pastEnd(state)) return null
  return ranHours(ctx, state, p, p.from, to, at)
}

/** What „skończył się o …” writes as an answer to a question or a row about block `block` (`drafts` – its end, then the answer itself, last): the end by the rule of the edges. */
export function endedAtDrafts(ctx: DayContext, state: DayState, block: string | null, endMs: number | null, at: number, drafts: TimerDraft[] | null): TimerDraft[] | null {
  const end = block != null && endMs != null && drafts?.length ? pastEndDrafts(ctx, state, block, endMs, at) : null
  return end ? [...end, drafts!.at(-1)!] : drafts
}

function hoursChange(ctx: DayContext, state: DayState, before: Raw | null, act: PastHours & { block: string }, at: number): PastChange | string {
  const p = pastPlace(state, act.block)
  if (!p) return PAST_TEXT.gone
  const g = state.grid
  const now = logicalSpan(g, p.from, p.to)
  // The edge left where it was keeps its very minute (a doubled hour, a start between two minutes of the grid).
  const from = act.startMin === now.startMin ? p.from : idxOfLogical(g, act.startMin)
  const to = act.endMin === now.endMin ? p.to : idxOfLogical(g, act.endMin)
  if (from < 0) return PAST_TEXT.before
  if (to <= from) return PAST_TEXT.order
  if (to > pastEnd(state)) return PAST_TEXT.future
  if (from !== p.from && isSession(p.info)) return PAST_TEXT.session
  const id = p.info.id
  const hours = logicalSpan(g, from, to)
  const none = { blocks: [id], added: [] }
  if (!p.ran) {
    const bg = pastHappened(state).find((x) => x.id === id)?.bg ?? (p.info.bg || p.info.alongside != null)
    // Hours you gave: a start of yours from now on (D655), not the plan's.
    const drafts: TimerDraft[] = [...happenedDrafts(p.info, ctx.plan, atOf(g, from), atOf(g, to), bg), { k: 'block.fix', block: id, at, start: atOf(g, from), end: null }]
    return { after: null, drafts, hours, undo: none }
  }
  if (from === p.from && to === p.to) return { after: null, drafts: [], hours, undo: none }
  if (addedPast(p.fact) && p.info.inPlan) return fieldsChange(ctx, state, before, id, {}, at, { from, to })
  const last = parkedRun(p)
  if (last && to !== p.to && to <= last.from) return PAST_TEXT.parked(logicalClock(logicalSpan(g, last.from, last.from).startMin))
  const drafts = ranHours(ctx, state, p, from, to, at)
  if (drafts) return { after: null, drafts, hours, undo: none }
  return from !== p.from && from >= p.firstEnd && p.fact!.runs.length > 1 ? PAST_TEXT.pause(logicalClock(logicalSpan(g, p.firstEnd, p.firstEnd).startMin)) : PAST_TEXT.gone
}

/** The day's file with fields of block `id` changed as the panel changes any block's: another hour takes it out of its group (D492). */
function withFields(ctx: DayContext, raw: Raw, id: string, patch: Partial<PlanBlock>): Raw {
  if (!Object.keys(patch).length) return raw
  const plan = planOf(ctx, raw)
  const placed = placePatch(plan, id, patch)
  return [...placed.others, { id, patch: placed.patch }].reduce((r, o) => {
    const b = plan.find((x) => x.id === o.id)
    return b ? patchedBlock(r, ctx.date, b, o.patch) : r
  }, raw)
}

/**
 * T6667: fields of a block put in after the fact – its entry changed and what it ran written anew from it, in one step. Its hours are what the change
 * gives (`given` – by its edges and „Skończył się o …”; a start or a length among the fields), else as it ran (T6674): an entry that says others is
 * set right with it – no part of the change, so its „Cofnij” leaves it so. An end after now is refused.
 */
function fieldsChange(ctx: DayContext, state: DayState, before: Raw | null, id: string, fields: Partial<PlanBlock>, at: number, given: Run | null = null): PastChange | string {
  const f = state.facts.blocks.get(id)
  const info = state.blocks.find((b) => b.id === id && b.inPlan)
  const entryOf = (raw: Raw) => dayFileFrom(raw, ctx.date).blocks.find((b) => b.id === id)
  const was = before ? entryOf(before) : undefined
  if (!before || !was || !f || !addedPast(f) || !info) return PAST_TEXT.gone
  const g = state.grid
  const minuteOf = (idx: number): number => logicalSpan(g, idx, idx).startMin
  const is = entryRun(info, f)
  const stood = stoodRun(g, addedEvents(ctx, state, id), is, ranOf(f))
  const ownHour = was.startMin != null && was.anchor == null && was.alongside == null
  const right: Partial<PlanBlock> = {
    ...(lengthOf(is) === lengthOf(stood) ? {} : { durationMin: lengthOf(stood) }),
    ...(!ownHour || is.from === stood.from || was.startMin === minuteOf(stood.from) ? {} : { startMin: minuteOf(stood.from) })
  }
  const base = withFields(ctx, before, id, right)
  const file = entryOf(base)!
  // The start left where the plan has it stays as planned (one „po bloku”, one of a group); given – an hour of its own.
  const asks = given ? { ...((ownHour ? stood.from : is.from) === given.from ? {} : { startMin: minuteOf(given.from) }), durationMin: lengthOf(given) } : fields
  // Read as the day's file reads it: a value this version cannot hold changes nothing.
  const asked = blockFrom({ ...file, ...(asks.startMin != null ? { anchor: null } : {}), ...asks })
  if (!asked) return PAST_TEXT.gone
  const patch = Object.fromEntries(GIVEN_FIELDS.filter((k) => !deepEqual(asked[k], file[k])).map((k) => [k, asked[k]])) as Partial<PlanBlock>
  const after = withFields(ctx, base, id, patch)
  const next = { ...ctx, plan: planOf(ctx, after) }
  const st = computeDay(next)
  const now = entryRun(st.blocks.find((b) => b.id === id)!, f)
  const from = asks.startMin != null ? now.from : stood.from
  const run = given ?? { from, to: from + lengthOf(asks.durationMin != null ? now : stood) }
  if (run.from < 0) return PAST_TEXT.before
  if (run.to > pastEnd(st)) return PAST_TEXT.future
  const edits = recordEdit(paths.day(ctx.date), base, after)?.edits ?? []
  const blocks = [...new Set([id, ...carriedChanged(before, after, ctx.date)])]
  return {
    after: recordEdit(paths.day(ctx.date), before, after)?.edits.length ? after : null,
    drafts: pastRunDrafts(next, st, blocks, at, new Map([[id, run]])),
    hours: logicalSpan(st.grid, run.from, run.to),
    undo: { blocks, added: [], edits: edits.map((e) => ({ path: [...e.path], base: e.base, value: e.value })) },
    ...(edits.length ? {} : { follows: true })
  }
}

/**
 * T6674: the end a row of the ritual gives a block put in after the fact – the hours of its edges, so its entry goes with it; null – another block, or the
 * very end it has (an answer of its own: `ritualAnswer` writes it).
 */
export function addedEndAct(state: DayState, id: string, endMs: number): PastAct | null {
  const f = state.facts.blocks.get(id)
  const to = idxOf(state.grid, endMs)
  if (!f || !addedPast(f) || to === f.endedAt) return null
  return { k: 'hours', block: id, ...logicalSpan(state.grid, f.startedAt!, to) }
}

/** Whether a block put in now would lie wholly before now (D1114: it is done at once) – judged on the day with it. */
export function isPastAdd(ctx: DayContext, state: DayState, b: PlanBlock): boolean {
  return addPlace(ctx, state, dayPlanWith(ctx.plan, b), b.id) != null
}

const dayPlanWith = (plan: readonly PlanBlock[], b: PlanBlock): PlanBlock[] => [...plan.filter((x) => x.id !== b.id), b]

function addPlace(ctx: DayContext, state: DayState, plan: PlanBlock[], id: string): { info: BlockInfo; from: number; to: number } | null {
  // A day still to come has no past (its clock stands before 04:00).
  if (state.now <= 0) return null
  const p = pastPlace(computeDay({ ...ctx, plan }), id)
  return p && !p.ran ? { info: p.info, from: p.from, to: p.to } : null
}

function addChange(ctx: DayContext, state: DayState, before: Raw | null, b: PlanBlock): PastChange | string {
  const after = putBlock(dayRaw(before, ctx.date), b)
  const plan = dayPlan(ctx.snapshot, dayFileFrom(after, ctx.date))
  const x = addPlace(ctx, state, plan, b.id)
  if (!x) return PAST_TEXT.notPast
  return { after, drafts: addedDrafts(x.info, plan, atOf(state.grid, x.from), atOf(state.grid, x.to)), hours: logicalSpan(state.grid, x.from, x.to), undo: { blocks: [b.id], added: [b.id] } }
}

function offChange(ctx: DayContext, state: DayState, id: string, at: number): PastChange | string {
  const p = pastPlace(state, id)
  if (!p) return PAST_TEXT.gone
  const drafts = [...undoOf(runEvents(ctx, state, id), at), ...(p.info.inPlan ? [{ k: 'block.cancel' as const, block: id, at, rule: 'user' as const }] : [])]
  return { after: null, drafts, hours: logicalSpan(state.grid, p.from, p.to), undo: { blocks: [id], added: [] } }
}

/** The block's entry in the day's file. */
const rawOf = (raw: Raw | null, id: string): Raw | undefined => (raw ? dayBlocks(raw).find((x): x is Raw => isRaw(x) && x.id === id) : undefined)

function removeChange(ctx: DayContext, state: DayState, before: Raw | null, ids: readonly string[], at: number): PastChange | string {
  const taken = ids.map((id) => rawOf(before, id)).filter((b) => b != null)
  const places = ids.map((id) => (addedPast(state.facts.blocks.get(id)) ? pastPlace(state, id) : null)).filter((p) => p != null)
  if (!ids.length || !before || taken.length !== ids.length || places.length !== ids.length) return PAST_TEXT.gone
  return {
    after: ids.reduce(takeBlock, before),
    drafts: undoOf(
      ids.flatMap((id) => runEvents(ctx, state, id)),
      at
    ),
    hours: logicalSpan(state.grid, Math.min(...places.map((p) => p.from)), Math.max(...places.map((p) => p.to))),
    undo: { blocks: [...ids], added: [], taken }
  }
}

/** What `act` writes on the day as it is; a text – why not (nothing is written). */
export function pastChange(ctx: DayContext, state: DayState, before: Raw | null, act: PastAct, at: number): PastChange | string {
  if (state.now <= 0) return PAST_TEXT.day
  switch (act.k) {
    case 'hours':
      return hoursChange(ctx, state, before, act, at)
    case 'fields':
      return fieldsChange(ctx, state, before, act.block, act.fields, at)
    case 'add':
      return addChange(ctx, state, before, act.block)
    case 'off':
      return offChange(ctx, state, act.block, at)
    case 'remove':
      return removeChange(ctx, state, before, [...new Set(act.blocks)], at)
    case 'instead': {
      const off = offChange(ctx, state, act.block, at)
      if (typeof off === 'string') return off
      const add = addChange(ctx, state, before, act.with)
      if (typeof add === 'string') return add
      return { ...add, drafts: [...off.drafts, ...add.drafts], undo: { blocks: [act.block, act.with.id], added: [act.with.id] } }
    }
    case 'free': {
      const from = idxOfLogical(state.grid, act.startMin)
      const to = idxOfLogical(state.grid, act.endMin)
      if (to <= from) return PAST_TEXT.order
      if (to > pastEnd(state)) return PAST_TEXT.future
      return { after: null, drafts: [{ k: 'question.answer', at, question: gapQuestion(act), answer: GAP_FREE, value: null }], hours: { startMin: act.startMin, endMin: act.endMin }, undo: { blocks: [], added: [] } }
    }
  }
}

/**
 * „Cofnij” of `pastChange`, whole: an `undo` of each of its events and the day's file as it was. A text – refused, nothing is written: you changed one of
 * its blocks since. What the app itself wrote meanwhile is no change of yours. A block it put in goes with everything said of it since (its name, its
 * hours – the panel stood open on it), as „Cofnij” of a new block always takes it – unless it began again; one taken out of the day since does not come
 * back, and what the change did to the other block („Coś innego”) is still taken back (T6668). What a block put in after the fact ran follows its entry
 * as it stands then (T6667).
 */
export function pastChangeBack(ctx: DayContext, state: DayState, before: Raw | null, u: PastUndo, at: number): { after: Raw | null; drafts: TimerDraft[] } | string {
  const mine = new Set(u.written)
  const own = ctx.events.filter((e) => mine.has(e.id))
  if (own.length !== mine.size) return PAST_TEXT.gone
  if (u.edits?.length) return editsBack(ctx, state, before, u, u.edits, at)
  const added = new Set(u.added)
  // A block put in may have had its hours given again: what stands of it now is taken back, whatever wrote it.
  const others = own.filter((e) => !added.has(String(blockOf(e))))
  const dead = others.filter((e) => !live(state, e)).length
  const inFile = new Set(before ? dayFileFrom(before, u.day).blocks.map((b) => b.id) : [])
  // Nothing of it left: the blocks it put in gone from the plan and the log, and whatever else it wrote taken back.
  const left = u.added.some((id) => inFile.has(id) || runEvents(ctx, state, id).length)
  if (!left && dead === others.length) return PAST_TEXT.undone
  if (dead) return PAST_TEXT.closed
  const last = own.reduce<AnyEvent | null>((a, e) => (a && compareEvents(a, e) >= 0 ? a : e), null)
  // What changed the run or the place of one of its blocks since – not its rating, nor what the app did itself.
  const moves = (e: AnyEvent): boolean => RUN_KINDS.has(e.k) || e.k === 'block.cancel' || e.k === 'block.park'
  const touched = ctx.events.some((e) => {
    const block = String(blockOf(e))
    return !mine.has(e.id) && moves(e) && u.blocks.includes(block) && !added.has(block) && live(state, e) && last != null && compareEvents(e, last) > 0 && (e as { autoRule?: unknown }).autoRule == null
  })
  if (touched) return PAST_TEXT.closed
  for (const id of u.added) {
    const f = state.facts.blocks.get(id)
    if (f?.startedAt != null && !addedPast(f) && (f.endedAt == null || f.runs.length > 1)) return PAST_TEXT.closed
  }
  const taken = new Map<string, Pick<AnyEvent, 'id'>>()
  for (const e of [...others, ...u.added.flatMap((id) => runEvents(ctx, state, id))]) taken.set(e.id, e)
  let after = before
  for (const id of u.added) if (after) after = takeBlock(after, id)
  for (const b of u.taken ?? []) {
    // Back in the plan already („Przywróć” of the history): its place is not to be written over.
    if (rawOf(after, String(b.id))) return PAST_TEXT.closed
    after = putRawBlock(dayRaw(after, u.day), b)
  }
  const file = after === before ? null : after
  return { after: file, drafts: followed(ctx, file, undoOf([...taken.values()], at), u.blocks.filter((id) => !added.has(id)), at) }
}

/**
 * `drafts` with what the blocks `ids` put in after the fact ran written anew where, after them and with the file `after` (null – as it is), it differs from
 * their entries. The hours go with the entry where it changed from `was` (none said – since the run was written: changed while it was off the day).
 */
function followed(ctx: DayContext, after: Raw | null, drafts: TimerDraft[], ids: readonly string[], at: number, was?: (id: string, f: BlockFact) => Run | null): TimerDraft[] {
  const next = { ...ctx, ...(after ? { plan: planOf(ctx, after) } : {}), events: [...ctx.events, ...simEvents(ctx, drafts, at)] }
  const st = computeDay(next)
  const written = (id: string): Run | null => {
    const start = liveStarts(addedEvents(next, st, id))[0]
    return start ? writtenRun(st.grid, start) : null
  }
  return [...drafts, ...pastRunDrafts(next, st, ids, at, givenRuns(st, ids, was ?? written))]
}

/**
 * „Cofnij” of a change of a block put in after the fact: the fields it changed, while they stand as it left them. The run it wrote is taken back for the
 * one before while it is the run of its blocks still; written anew since (another field changed) – it goes with the entry.
 */
function editsBack(ctx: DayContext, state: DayState, before: Raw | null, u: PastUndo, edits: readonly PastEdit[], at: number): { after: Raw | null; drafts: TimerDraft[] } | string {
  const stands = (of: 'base' | 'value') => edits.every((e) => !intoGoneItem(before, e.path) && deepEqual(valueAt(before, e.path), e[of]))
  if (!stands('value')) return stands('base') ? PAST_TEXT.undone : PAST_TEXT.closed
  // Begun again since: it is no longer only what was put in, and its hours are its plan's.
  const f = state.facts.blocks.get(u.blocks[0] ?? '')
  if (f?.startedAt != null && !addedPast(f)) return PAST_TEXT.closed
  const after = edits.reduce<unknown>((r, e) => setAt(r, e.path, e.base), before) as Raw
  const mine = new Set(u.written)
  const own = ctx.events.filter((e) => mine.has(e.id))
  const ran = own.filter((e) => e.k === 'block.start').map((e) => String(blockOf(e)))
  const stood = own.every((e) => live(state, e)) && ran.every((id) => addedEvents(ctx, state, id).every((e) => mine.has(e.id)))
  // Taken back for the run before, the hours are that run's; written anew since – they go with the fields put back.
  return { after, drafts: stood ? followed(ctx, after, undoOf(own, at), u.blocks, at, () => null) : followed(ctx, after, [], u.blocks, at, entryRunIn(state)) }
}

/* ---- gaps ---- */

const GAP_PREFIX = 'gap:'
const GAP_FREE = 'free'
const gapQuestion = (g: PastHours): string => `${GAP_PREFIX}${g.startMin}-${g.endMin}`

/** The gaps answered „Wolne”. */
export function freeGaps(state: Pick<DayState, 'facts'>): PastHours[] {
  return [...state.facts.answers].flatMap(([q, a]) => {
    const m = a.answer === GAP_FREE && q.startsWith(GAP_PREFIX) ? /^(\d+)-(\d+)$/.exec(q.slice(GAP_PREFIX.length)) : null
    return m ? [{ startMin: Number(m[1]), endMin: Number(m[2]) }] : []
  })
}

/**
 * „co tu było?”: the empty stretches (`GAP_MIN` and longer) between the tiles of a day before now – between the first and the last tile, and today from
 * the last one up to now (or the day's close). `spans` – every tile drawn, hidden ones too. Only on a day that knows something: a block of it ran; a
 * day without any fact is a day without data, not a day of gaps. „Wolne”, a request and „Odcinam się” fill their minutes.
 */
export function pastGaps(state: DayState, spans: ReadonlyArray<PastHours>, isToday: boolean): PastHours[] {
  if (![...state.facts.blocks.values()].some((f) => f.startedAt != null)) return []
  const g = state.grid
  const at = (idx: number) => logicalSpan(g, idx, idx).startMin
  const until = pastEnd(state)
  const now = at(until)
  const past = spans.filter((s) => s.startMin < now)
  if (!past.length) return []
  const first = Math.min(...past.map((s) => s.startMin))
  const known = [...state.facts.requests, ...state.facts.disconnect].map((x) => logicalSpan(g, Math.max(0, x.from), Math.min(x.to, until)))
  const closed = state.facts.closed ? at(Math.min(until, Math.max(0, state.facts.closed.at))) : now
  const last = Math.max(...past.map((s) => Math.min(s.endMin, now)))
  const end = isToday ? Math.max(last, closed) : last
  const taken = [...past, ...known, ...freeGaps(state)].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const out: PastHours[] = []
  let from = first
  for (const s of [...taken, { startMin: end, endMin: end }]) {
    const to = Math.min(s.startMin, end)
    if (to - from >= GAP_MIN) out.push({ startMin: from, endMin: to })
    from = Math.max(from, s.endMin)
  }
  return out
}

/* ---- across the bridge ---- */

const isMinute = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 48 * 60
const isText = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= 300
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText).slice(0, 500) : [])
const blockFrom = (v: unknown): PlanBlock | null => dayBlocksFrom([v], new Set())[0] ?? null

/** What a window asks for; null – nothing this version knows. */
export function pastActFrom(v: unknown): PastAct | null {
  if (!isPlain(v)) return null
  if ((v.k === 'hours' || v.k === 'free') && (!isMinute(v.startMin) || !isMinute(v.endMin))) return null
  if (v.k === 'hours') return isText(v.block) ? { k: 'hours', block: v.block, startMin: v.startMin as number, endMin: v.endMin as number } : null
  if (v.k === 'fields') {
    const given = isPlain(v.fields) ? v.fields : {}
    const fields = Object.fromEntries(GIVEN_FIELDS.filter((k) => k in given).map((k) => [k, given[k]])) as Partial<PlanBlock>
    return isText(v.block) && Object.keys(fields).length ? { k: 'fields', block: v.block, fields } : null
  }
  if (v.k === 'free') return { k: 'free', startMin: v.startMin as number, endMin: v.endMin as number }
  if (v.k === 'off') return isText(v.block) ? { k: 'off', block: v.block } : null
  if (v.k === 'remove') return texts(v.blocks).length ? { k: 'remove', blocks: texts(v.blocks) } : null
  const b = v.k === 'add' ? blockFrom(v.block) : v.k === 'instead' ? blockFrom(v.with) : null
  if (!b) return null
  if (v.k === 'add') return { k: 'add', block: b }
  return isText(v.block) ? { k: 'instead', block: v.block, with: b } : null
}

/** The change as a window gives it back for „Cofnij”; null – not such a change. */
export function pastUndoFrom(v: unknown): PastUndo | null {
  if (!isPlain(v) || !isIsoDate(v.day)) return null
  // Only fields of the day's blocks, each by its place in the list.
  const edits = (Array.isArray(v.edits) ? v.edits : []).flatMap((x): PastEdit[] => (isPlain(x) && Array.isArray(x.path) && x.path.every(isText) && x.path[0] === 'blocks' && x.path.length > 1 ? [{ path: x.path, base: x.base, value: x.value }] : []))
  const taken = Array.isArray(v.taken) ? v.taken.filter((x): x is Raw => isRaw(x) && blockFrom(x) != null) : []
  const files = isPlain(v.attachments) && typeof v.attachments.removedAt === 'number' ? { ids: texts(v.attachments.ids), removedAt: v.attachments.removedAt } : null
  return { day: v.day, written: texts(v.written), blocks: texts(v.blocks), added: texts(v.added), ...(edits.length ? { edits } : {}), ...(taken.length ? { taken } : {}), ...(files?.ids.length ? { attachments: files } : {}) }
}
