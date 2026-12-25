/**
 * D1114: the past of a day corrected where it is drawn. A block gone by has its real hours changed by an edge of its tile or by „Zaczął się · Skończył
 * się” of its panel, a gap between the tiles („co tu było?”) takes an answer, and a block put in wholly before now counts as done at once. One judge for
 * every place (the axis of „Dziś”, the columns of „Tydzień” and „3 dni”, the panel, the phone, the ritual's „Skończył się o …”) and again in the main
 * process on the day as it is at the click (`DataFolder.pastChange`), which writes it; its „Cofnij” takes it back whole or not at all.
 *
 * What is written are the events the log has known: a correction (`block.fix`), an end taken back and given again, „odbył się” (`happenedDrafts`) – so
 * the results of older logs stay. The hours of the plan stay as planned; only a block put in afterwards has them moved with what it ran (its plan was
 * what happened, never a guess to be measured by). When a block of the past was, the log alone says; what one put in afterwards was, its entry in the
 * plan does (`addedAsPlanned`, T6667) – so its other fields change as any block's of the plan, and nothing of them is written here.
 */
import { dayBlocksFrom, dayFileFrom, type PlanBlock } from '../model/plan'
import { dayBlocks, dayRaw, isRaw, putBlock, putRawBlock, routineCostNoted, takeBlock, type Raw } from '../data/dayEdits'
import { logicalClock } from '../format'
import { compareEvents, isKnown, type AnyEvent } from '../model/events'
import type { AttachmentUndo } from '../model/attachment'
import { isPlain } from '../model/settings'
import { isIsoDate } from '../time/zone'
import { behindIn, plannedSpan, type BlockInfo } from './blocks'
import { dayPlan } from './createDay'
import { computeDay, type DayContext, type DayState } from './day'
import { pastHappened } from './energy'
import { END_AT_RULE, foldFacts, type BlockFact } from './facts'
import { atOf, idxOfLogical, logicalSpan } from './grid'
import { happenedDrafts, happenedEnd } from './happened'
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
    return { info, fact, from: fact.startedAt, to: fact.endedAt, ran: true, firstEnd: fact.runs.length > 1 && !addedPast(fact) ? fact.runs[0]!.to : fact.endedAt }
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

/** A block put in after the fact and only so – whole or cut by a request written in since (every run of its told start): its hours in the plan are what happened. */
export const addedPast = (f: BlockFact | undefined): boolean => f?.addedPast === true && f.startHow === 'plan' && f.endedAt != null && f.runs.every((r) => r.byPlan === 'plan')

/** The hours of a block gone by as asked: only what was changed – an edge not named stays where the block has it at the write; `durationMin` – from its start, null – as long as it ran. */
export type HoursAsk = { startMin?: number; endMin?: number; durationMin?: number | null }

/** What is asked of the past. */
export type PastAct =
  | ({ k: 'hours'; block: string } & HoursAsk)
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
}

type PlanHours = Pick<PlanBlock, 'startMin' | 'durationMin'>

/** What its „Cofnij” needs. */
export interface PastUndo {
  day: string
  written: string[]
  /** The blocks whose events it wrote. */
  blocks: string[]
  /** The blocks it put into the day's file. */
  added: string[]
  /** A block put in after the fact whose hours in the file it moved. */
  moved: { id: string; from: PlanHours; to: PlanHours } | null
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
    const x = foldFacts(g, [...ctx.events, ...simEvents(ctx, drafts, at)], undefined, behindIn(ctx)).blocks.get(id)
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

function hoursChange(ctx: DayContext, state: DayState, before: Raw | null, act: HoursAsk & { block: string }, at: number): PastChange | string {
  const p = pastPlace(state, act.block)
  if (!p) return PAST_TEXT.gone
  const g = state.grid
  const now = logicalSpan(g, p.from, p.to)
  // The edge left where it was keeps its very minute (a doubled hour, a start between two minutes of the grid).
  const from = act.startMin == null || act.startMin === now.startMin ? p.from : idxOfLogical(g, act.startMin)
  const to = act.durationMin !== undefined ? from + (act.durationMin ?? p.to - p.from) : act.endMin == null || act.endMin === now.endMin ? p.to : idxOfLogical(g, act.endMin)
  if (from < 0) return PAST_TEXT.before
  if (to <= from) return PAST_TEXT.order
  if (to > pastEnd(state)) return PAST_TEXT.future
  if (from !== p.from && isSession(p.info)) return PAST_TEXT.session
  const id = p.info.id
  const hours = logicalSpan(g, from, to)
  const none = { blocks: [id], added: [], moved: null }
  if (!p.ran) {
    const bg = pastHappened(state).find((x) => x.id === id)?.bg ?? (p.info.bg || p.info.alongside != null)
    // Hours you gave: a start of yours from now on (D655), not the plan's.
    const drafts: TimerDraft[] = [...happenedDrafts(p.info, ctx.plan, atOf(g, from), atOf(g, to), bg), { k: 'block.fix', block: id, at, start: atOf(g, from), end: null }]
    return { after: null, drafts, hours, undo: none }
  }
  if (from === p.from && to === p.to) return { after: null, drafts: [], hours, undo: none }
  if (addedPast(p.fact) && p.info.inPlan) {
    // Its run written anew at these hours: what it was stays (its routine's cost of the day it was put in too, D512), and so does its mark.
    const [start, end] = addedDrafts(p.info, ctx.plan, atOf(g, from), atOf(g, to))
    const drafts = [
      ...undoOf(
        runEvents(ctx, state, id).filter((e) => e.k !== 'block.mark'),
        at
      ),
      { ...start!, planned: { ...p.fact!.planned!, durationMin: to - from } },
      end!
    ]
    const file = before ? dayFileFrom(before, ctx.date).blocks.find((b) => b.id === id) : undefined
    if (!file) return { after: null, drafts, hours, undo: none }
    const was = { startMin: file.startMin, durationMin: file.durationMin }
    // „po bloku” or beside another: its place is no hour of its own.
    const now = { startMin: file.anchor == null && file.alongside == null ? hours.startMin : file.startMin, durationMin: to - from }
    return { after: putBlock(before!, { ...file, ...now }), drafts, hours, undo: { ...none, moved: { id, from: was, to: now } } }
  }
  const last = parkedRun(p)
  if (last && to !== p.to && to <= last.from) return PAST_TEXT.parked(logicalClock(logicalSpan(g, last.from, last.from).startMin))
  const drafts = ranHours(ctx, state, p, from, to, at)
  if (drafts) return { after: null, drafts, hours, undo: none }
  return from !== p.from && from >= p.firstEnd && p.fact!.runs.length > 1 ? PAST_TEXT.pause(logicalClock(logicalSpan(g, p.firstEnd, p.firstEnd).startMin)) : PAST_TEXT.gone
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
  const after = putBlock(dayRaw(before, ctx.date), routineCostNoted({ ...b, chosenRoutineCosts: {} }, ctx.routineCosts))
  const plan = dayPlan(ctx.snapshot, dayFileFrom(after, ctx.date))
  const x = addPlace(ctx, state, plan, b.id)
  if (!x) return PAST_TEXT.notPast
  return { after, drafts: addedDrafts(x.info, plan, atOf(state.grid, x.from), atOf(state.grid, x.to)), hours: logicalSpan(state.grid, x.from, x.to), undo: { blocks: [b.id], added: [b.id], moved: null } }
}

function offChange(ctx: DayContext, state: DayState, id: string, at: number): PastChange | string {
  const p = pastPlace(state, id)
  if (!p) return PAST_TEXT.gone
  const drafts = [...undoOf(runEvents(ctx, state, id), at), ...(p.info.inPlan ? [{ k: 'block.cancel' as const, block: id, at, rule: 'user' as const }] : [])]
  return { after: null, drafts, hours: logicalSpan(state.grid, p.from, p.to), undo: { blocks: [id], added: [], moved: null } }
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
    undo: { blocks: [...ids], added: [], moved: null, taken }
  }
}

/** What `act` writes on the day as it is; a text – why not (nothing is written). */
export function pastChange(ctx: DayContext, state: DayState, before: Raw | null, act: PastAct, at: number): PastChange | string {
  if (state.now <= 0) return PAST_TEXT.day
  switch (act.k) {
    case 'hours':
      return hoursChange(ctx, state, before, act, at)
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
      return { ...add, drafts: [...off.drafts, ...add.drafts], undo: { ...add.undo, blocks: [act.block, act.with.id] } }
    }
    case 'free': {
      const from = idxOfLogical(state.grid, act.startMin)
      const to = idxOfLogical(state.grid, act.endMin)
      if (to <= from) return PAST_TEXT.order
      if (to > pastEnd(state)) return PAST_TEXT.future
      return { after: null, drafts: [{ k: 'question.answer', at, question: gapQuestion(act), answer: GAP_FREE, value: null }], hours: { startMin: act.startMin, endMin: act.endMin }, undo: { blocks: [], added: [], moved: null } }
    }
  }
}

/**
 * „Cofnij” of `pastChange`, whole: an `undo` of each of its events and the day's file as it was. A text – refused, nothing is written: you changed one of
 * its blocks since. What the app itself wrote meanwhile is no change of yours. A block it put in goes with everything said of it since (its name, its
 * hours – the panel stood open on it), as „Cofnij” of a new block always takes it – unless it began again; one taken out of the day since does not come
 * back, and what the change did to the other block („Coś innego”) is still taken back (T6668).
 */
export function pastChangeBack(ctx: DayContext, state: DayState, before: Raw | null, u: PastUndo, at: number): { after: Raw | null; drafts: TimerDraft[] } | string {
  const mine = new Set(u.written)
  const own = ctx.events.filter((e) => mine.has(e.id))
  if (own.length !== mine.size) return PAST_TEXT.gone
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
  if (u.moved) {
    const b = before ? dayFileFrom(before, u.day).blocks.find((x) => x.id === u.moved!.id) : undefined
    if (!b || b.startMin !== u.moved.to.startMin || b.durationMin !== u.moved.to.durationMin) return PAST_TEXT.closed
    after = putBlock(before!, { ...b, ...u.moved.from })
  }
  for (const b of u.taken ?? []) {
    // Back in the plan already („Przywróć” of the history): its place is not to be written over.
    if (rawOf(after, String(b.id))) return PAST_TEXT.closed
    after = putRawBlock(dayRaw(after, u.day), b)
  }
  return { after: after === before ? null : after, drafts: undoOf([...taken.values()], at) }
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
  if (v.k === 'hours') {
    const { block, startMin, endMin, durationMin } = v
    if (!isText(block) || ![startMin, endMin, durationMin ?? undefined].every((x) => x === undefined || isMinute(x))) return null
    return { k: 'hours', block, ...({ startMin, endMin, durationMin } as HoursAsk) }
  }
  if (v.k === 'free') return isMinute(v.startMin) && isMinute(v.endMin) ? { k: 'free', startMin: v.startMin, endMin: v.endMin } : null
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
  const hours = (x: unknown): PlanHours | null => (isPlain(x) && (x.startMin === null || isMinute(x.startMin)) && typeof x.durationMin === 'number' && x.durationMin > 0 ? { startMin: x.startMin, durationMin: x.durationMin } : null)
  const from = isPlain(v.moved) ? hours(v.moved.from) : null
  const to = isPlain(v.moved) ? hours(v.moved.to) : null
  const moved = isPlain(v.moved) && isText(v.moved.id) && from && to ? { id: v.moved.id, from, to } : null
  const taken = Array.isArray(v.taken) ? v.taken.filter((x): x is Raw => isRaw(x) && blockFrom(x) != null) : []
  const files = isPlain(v.attachments) && typeof v.attachments.removedAt === 'number' ? { ids: texts(v.attachments.ids), removedAt: v.attachments.removedAt } : null
  return { day: v.day, written: texts(v.written), blocks: texts(v.blocks), added: texts(v.added), moved, ...(taken.length ? { taken } : {}), ...(files?.ids.length ? { attachments: files } : {}) }
}
