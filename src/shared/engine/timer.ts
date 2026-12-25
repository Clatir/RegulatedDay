/**
 * The timer (spec „Timer”, „Bloki”, „Przedłużenie i przekroczenie”): what runs now in the foreground and in the
 * background, what „Dalej” would start, which blocks wait for „Zacznij”, and every click of the widget as the events it
 * writes – Start (also „Zacznij” and „Wznów”), Pauza, Dalej, Przedłuż, Koniec pracy, „Skończyłem: <nazwa>” (in front or behind),
 * Odwołaj, Zaparkuj, Potwierdź, the end of a running block dragged on the axis (D365). Pure: the main process validates a click against the day as it knows it and writes the
 * events; the main window shows the same view from the same day.
 *
 * An action that creates minutes of work after the approved boundary that nobody confirmed (start or resume of a work
 * block, Dalej to one, Przedłuż) is done only by a second click: the first returns the cost (spec: „pierwszym
 * kliknięciem pokazuje koszt …, a drugim w ciągu 10 s je wykonuje”) – except „Dalej”, whose first click already ends the
 * running block.
 */
import { placeOf, selfRunOf } from '../model/categories'
import { planEndOff, SELF_END_RULE, SELF_START_RULE } from './selfRun'
import { DRAG_STEP_MIN, MAX_BLOCK_MIN, MIN_BLOCK_MIN } from '../model/plan'
import { ROUTINE_VERSIONS, type RoutineVersion } from '../model/routines'
import { isBoundaryWork, ownHourBlock, plannedSpan, setsWorkEndBlock, startPlanned, zjazdRemoteClass, type BlockInfo } from './blocks'
import { settingsAtMinute, type DayContext, type DayState } from './day'
import { fixedEndOf } from './forecast'
import { workedUntilOf } from './explain'
import { BEGINS, begunSince, BESIDE_START_RULE, END_AT_RULE, OPEN, compareOrder, endShiftOf, isRunning, type AutoAction, isRunningRequest, lastRunEnd, ranMinutes, resumedWith, runShift, workSince, type BlockFact } from './facts'
import { activityOf, firstUseAfter, type Activity } from './activity'
import { atOf, idxOf } from './grid'
import { derivedId } from '../model/ids'
import { groupOf } from './parallel'
import { clickUndoEvents, parkedUndoEvents } from './clickUndo'
import { liveParkIds, parkedHow, UNPARK_REASON } from './parked'
import { compareEvents, isKnown } from '../model/events'

/** „Przedłuż” of a fixed block works up to this long after its planned end (spec „Timer”, D227). */
export const FIXED_EXTEND_WINDOW_MIN = 30
/** Two clicks within this count as one (spec „Potwierdzenie przedłużenia”). */
export const DOUBLE_CLICK_MS = 500

export interface TimerBlock {
  info: BlockInfo
  fact: BlockFact
  bg: boolean
  /** Running (false: paused). */
  running: boolean
  /** Index of its start. */
  startedAt: number
  /** Its planned end now (index): fixed blocks at their window's end, others after their length, pauses and „Przedłuż”. */
  plannedEnd: number
  ranMin: number
  /** Minutes of its „Przedłuż” (a shortening dragged on the axis is not in them – it is in `plannedEnd`). */
  extendedMin: number
}

export interface TimerNow {
  /** Index of now. */
  now: number
  fg: TimerBlock | null
  bg: TimerBlock[]
  /** Foreground blocks paused (they wait as the next in the plan). */
  paused: TimerBlock[]
  /** What „Dalej” starts now (a paused block is resumed), null: nothing. */
  next: BlockInfo | null
  /** Blocks waiting for „Zacznij” whose time has come („NY 14:00 · Zacznij · Odwołaj”). */
  waiting: BlockInfo[]
  /** Fixed blocks of the foreground whose time has come but did not start (a regeneration runs): „do potwierdzenia”. */
  held: BlockInfo[]
  /** The end of work is confirmed and no work runs. */
  workEndConfirmed: boolean
}

/** What one event of the timer says (the main process adds the day, the domain and the base fields). */
export interface TimerDraft {
  k: string
  at: number
  [field: string]: unknown
}

export type TimerAction =
  | { a: 'start'; block: string; confirm?: boolean }
  /** A block outside the plan from now („Pracuję” – 30 min of „Inne obowiązki”, a break of the bar, a block begun by hand). */
  | { a: 'startNew'; block: string; categoryId: string; durationMin: number; variantId?: string | null; confirm?: boolean }
  | { a: 'pause'; shown?: string | null }
  /**
   * `shown` (D621): the block the bar showed in front at the click (null – none) – another one in front now (the chain moved on,
   * `deskChain`) refuses it (`code: 'moved'`); left out – as before (the window, an older caller).
   */
  | { a: 'next'; done?: boolean; confirm?: boolean; shown?: string | null }
  /** `fromNow` (D1100, the bar's „Przedłuż +15”): once the planned end is gone by, `minutes` count from now (`extendBy`); without it – from that end. */
  | { a: 'extend'; block?: string; minutes: number; fromNow?: boolean; confirm?: boolean; shown?: string | null }
  /**
   * The end of a running block of its own hour dragged on the axis to `to` (ms, D365): later – „Przedłuż” by the difference
   * (its cost and second click); earlier – `block.shorten`, never before now; the end it has – nothing.
   */
  | { a: 'resize'; block: string; to: number; confirm?: boolean }
  | { a: 'workEnd' }
  /** „Skończyłem: <nazwa>” (D666, D680 – `block` the one it names, in front or behind); without `block` – the running session (an older click). */
  | { a: 'finish'; block?: string }
  /**
   * „Zakończ o…” (D700, D706): the running block (in front or behind) ended at `to` (ms) – an hour from its start to now (later – now), done;
   * its runs cut there (`END_AT_RULE`); nothing begins, nothing moves. `undoFinishAt` – its „Cofnij”.
   */
  | { a: 'finishAt'; block: string; to: number }
  | { a: 'undoFinishAt'; block: string }
  /**
   * D706: a begun block (ended or paused, not running) moved to now or later – its run taken off the day: an `undo` (`UNRUN_REASON`) of each event
   * of its run (`RUN_KINDS`), so the day folds as if it never began; `rerun` – its „Cofnij” (those undos undone).
   */
  | { a: 'unrun'; block: string }
  | { a: 'rerun'; block: string }
  | { a: 'cancel'; block: string }
  | { a: 'park'; block: string }
  /**
   * D1040 (T5941): a parked block taken off the list „Zaparkowane” back onto the axis (dragged there – its new hour the window writes in the day's file):
   * one not begun – its parks undone (`UNPARK_REASON`); a begun one waits paused at `place` (ms; none – its own place) – a restart and its pause.
   * „Zacznij” from the list is `start` (it takes the block off the list itself).
   */
  | { a: 'unpark'; block: string; place?: number }
  /** „Cofnij” of an action of the list „Zaparkowane” (D1040, T5945): an `undo` of each event it wrote (`ids` – what the write answered). */
  | { a: 'undoParked'; ids: string[] }
  | { a: 'confirm'; block: string }
  /** „Cofnij” of an automatic action (spec: it writes an event „korekta”; the boundary's own approval opens it again). */
  | { a: 'undo'; target: string }
  /** „Cofnij zatwierdzenie” of the morning plan: the boundary opens again from now (A6-11). */
  | { a: 'undoApproval' }
  /** „Odcinam się” and „Wracam” (spec „Odcinam się”). */
  | { a: 'cutOff' }
  | { a: 'back' }
  /** „Mniej pytań” and „Jest lepiej” (spec „Cisza”). */
  | { a: 'fewer' }
  | { a: 'better' }
  /** „Wypite” (spec „Woda”). */
  | { a: 'drink' }
  /** „Zacznij jeszcze raz” of a session ended before its planned end (D207). */
  | { a: 'restart'; block: string }
  /** An answer to a proposal of the bar (the break, the solitude): recorded, so it is shown once. */
  | { a: 'mark'; question: string; answer: string }
  /** That answer taken back (`undo` of its event): the gap's „Przesuń” whose edit failed after its answers (D368, T602). */
  | { a: 'unmark'; question: string }
  /** „Pracowałem do teraz” on the bar: the time to explain after a work block answered „praca” to now, the end of work then. */
  | { a: 'workedUntil'; explain: string }
  /** A routine's steps ticked off with its version (D328), and its „Cofnij”. */
  | { a: 'routineDone'; block: string; version: RoutineVersion; steps: string[] }
  | { a: 'routineUndo'; block: string }
  /** D494: another block of a parallel group running behind comes to the foreground; the one in front goes behind it. */
  | { a: 'front'; block: string }
  /** „Usuń” a block that has begun (D336): it ends now (the window takes it out of the plan), and „Cofnij” of that. */
  | { a: 'removeBegun'; block: string }
  | { a: 'undoRemove'; block: string }
  /** The last step of a block ticked off (D474): it ends now, done („Skończono: … · Cofnij”), and „Cofnij” of that (T1104, T1105). */
  | { a: 'stepsFinish'; block: string }
  | { a: 'undoStepsFinish'; block: string }
  /** „Cofnij” of a click of the bar (D564 P18): an `undo` of each event the click wrote (`ids` – the main process's own, `clickUndoEvents`). */
  | { a: 'undoClick'; ids: string[] }

/** The cost a first click shows (spec: „przedłużenie · −40 min puli”, „pora snu +40 min”, „przekroczenie”). */
export interface ActionCost {
  /** The block the second click starts, resumes or extends. */
  block: string
  /** Minutes of work after the boundary nobody confirmed. */
  minutes: number
  /** Some of them are past the maximum: an overrun (the same second click is both confirmations). */
  overrun: boolean
  /** The pool of projects is empty: they move the bedtime. */
  bedtime: boolean
  /** „Przedłuż +15” from now (`fromNow`): the minutes it adds to the planned end – its second click writes these, whatever the minute then. */
  add?: number
}

/**
 * Why a click found nothing to do, for a caller that must tell it from another refusal (D336) – never read from the text; the
 * ends of a list of steps say these by no word (D474, D328 – `quietRefusal`, T1109); `answered` – a `mark` given before (the morning's
 * „Pomiń” on another computer, UX13); `clickGone`: the click cannot be taken back any more (`clickUndoEvents` – frozen, gone,
 * undone, not a click's, depended on; D564 P18; „Zakończ o…” with something begun since, an approval already open – D1108): told from a log not read
 * whole now, which has no code and is worth another try; `moved`: the bar showed another block in front than the one there now (D621 – the bar says
 * „już biegnie: <nazwa>”). An action of a day (`dayAction`, T5200): `gone` – what it answers is not there any more (a row of the ritual, blocks
 * „Potwierdź minione” no longer offers – a second click, another device), `itemGone` – the row is there, its item answered is not (a block of
 * „Bez odpowiedzi na »Dalej?«” settled meanwhile, D945), `closed` – the day is closed already; never an error in the window: a row of the
 * ritual or a day of the morning's list gone – nothing said (D947), the others as „already so” (D942, D943, D945).
 */
export type ResultCode = 'alreadyOver' | 'notBegun' | 'notRunning' | 'routineSaved' | 'noRoutine' | 'answered' | 'clickGone' | 'moved' | 'running' | 'gone' | 'itemGone' | 'closed' | 'parked' | 'notParked'

export type ActionResult =
  | { ok: true; events: TimerDraft[]; confirm: ActionCost | null }
  | { ok: false; why: string; confirm: ActionCost | null; code?: ResultCode; front?: string }

/** Fixed by the plan (a session too): never paused, ends by its plan. */
const isFixedLike = (b: BlockInfo) => b.fixed || b.rules.kind === 'session'

/**
 * The minutes „Przedłuż +N” of the bar (`minutes`, D1100) adds to the planned end `end`, clicked at `m`: N; with that end gone by – as many as leave N more
 * from now, to the clock's 5 min (never fewer than N), so the new end is ahead and „Dalej?” is answered.
 */
export function extendBy(end: number, m: number, minutes: number): number {
  if (m <= end) return minutes
  const to = Math.round((m + minutes) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  return Math.min(MAX_BLOCK_MIN, Math.max(minutes, to - end))
}

/** The planned end (index) of a started block now. */
export function plannedEndOf(state: DayState, info: BlockInfo, f: BlockFact, now = state.now): number {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const extended = endShiftOf(f)
  const span = plannedSpan(info, byId)
  if (info.fixed && span) return (f.startedAt != null ? fixedEndOf(span.end, f.startedAt, f.planned?.durationMin ?? info.durationMin) : span.end) + extended
  const planned = f.planned?.durationMin ?? info.durationMin
  const until = f.endedAt ?? now
  const paused = Math.max(0, until - (f.startedAt ?? until) - ranMinutes(f, until))
  return (f.startedAt ?? now) + planned + paused + extended
}

/**
 * When a running block's planned end comes for the bar (ms, E4a.1 – only the view, the day counts in minutes, T412): its
 * planned end moved by as much as its running stretch began off its minute (`runShift`) – a 15-minute block clicked at
 * 10:46:32 counts down from 15:00 to 11:01:32, its steps 15 · 5 · 0 and „Dalej?” with it. A fixed block ends with its
 * window. `byId` – the day's blocks by id, when the caller has them.
 */
export function endsAtOf(state: DayState, tb: TimerBlock, byId: Map<string, BlockInfo> = new Map(state.blocks.map((b) => [b.id, b]))): number {
  const fixed = tb.info.fixed && plannedSpan(tb.info, byId) != null
  return atOf(state.grid, tb.plannedEnd) + (fixed ? 0 : runShift(state.grid, tb.fact))
}

/** The end of work is confirmed now (a „Koniec pracy” or „Odcinam się” after the last work, with no work running). */
function workEndConfirmed(state: DayState): boolean {
  return state.workEnd != null && state.ends.length > 0 && state.ends.at(-1)!.confirmed
}

/**
 * Work that sets the end of work now (`setsWorkEndBlock` – the rule of `day.ts`) by a block's id: it decides where the
 * work stopped (`lastWorkOf`) and whether work came back after „Koniec pracy” for „Odwołaj” (`workSince`, D216). Built
 * once per state – pass it on.
 */
export function setsWorkEnd(state: DayState): (id: string) => boolean {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const projects = new Set(state.asProject)
  return (id) => setsWorkEndBlock(byId.get(id), projects)
}

/**
 * Where the day's work stopped (D165, G1): of the blocks that set the end of work (`setsWorkEnd`) the one whose work
 * stopped last – at its end, or a paused one's at its last run's end – with that instant (index), up to `until`; null –
 * none yet (no work, or only running work). A tie goes to the block whose last run began later.
 */
export function lastWorkOf(state: DayState, until = OPEN, isWork: (id: string) => boolean = setsWorkEnd(state)): { fact: BlockFact; stop: number } | null {
  let best: { fact: BlockFact; stop: number } | null = null
  for (const [id, f] of state.facts.blocks) {
    if (!isWork(id)) continue
    const stop = f.endedAt ?? lastRunEnd(f)
    if (stop == null || stop > until) continue
    if (!best || stop > best.stop || (stop === best.stop && (f.runs.at(-1)?.from ?? 0) > (best.fact.runs.at(-1)?.from ?? 0))) best = { fact: f, stop }
  }
  return best
}

/**
 * Where the day's work stopped (index), null – none yet: the later of the last block's stop (`lastWorkOf`) and the last
 * end of the engine not confirmed – work without a run of a block counts too (time to explain answered „praca”, G1). The
 * button, its click and the close of the day confirm this one.
 */
export function lastWorkStop(state: DayState, isWork: (id: string) => boolean = setsWorkEnd(state)): number | null {
  const block = lastWorkOf(state, OPEN, isWork)?.stop ?? null
  const last = state.ends.at(-1)
  // Only on a day with work: a session that never began gives the engine an end, not work.
  const worked = block != null || state.explains.some((x) => x.answer?.cls === 'work')
  const engine = worked && last && !last.confirmed ? last.at : null
  return block == null ? engine : engine == null ? block : Math.max(block, engine)
}

/**
 * The blocks a running request interrupted that are still to come back at its end (T503): started, not ended (one ended
 * or parked meanwhile comes back no more).
 */
export function heldByRequests(state: DayState): string[] {
  const out: string[] = []
  for (const r of state.facts.requests) {
    const f = r.interrupts != null && isRunningRequest(r) ? state.facts.blocks.get(r.interrupts) : undefined
    if (f?.startedAt != null && f.endedAt == null) out.push(f.id)
  }
  return out
}

/**
 * A request that interrupted work (`setsWorkEnd`) runs and the work comes back at its end (T503): no „Koniec pracy?”
 * meanwhile (`workRuns` in `questionsOf`), no „Koniec pracy” beside the request's „Koniec” and no end of work at the
 * close of the day (G1).
 */
export function requestHoldsWork(state: DayState, isWork: (id: string) => boolean = setsWorkEnd(state), held: readonly string[] = heldByRequests(state)): boolean {
  return held.some(isWork)
}

/**
 * A „Koniec pracy” (or what writes one) reaches the stop – as the engine judges it: its end at the stop or later and no
 * work begun after it up to the stop (`workSince`, an empty run in the stop's minute too) – not by the minute alone.
 */
export function workEndReaches(state: DayState, stop: number, isWork: (id: string) => boolean = setsWorkEnd(state)): boolean {
  return state.facts.workEnds.some((w) => w.end >= stop && !workSince(state.facts, w, isWork, stop))
}

/**
 * Work begun in the foreground at `from` or later (`setsWorkEnd`): a time to explain from before it is no longer the
 * time after the day's last work (G1, obs. 866) – its line in the bar and its „Pracowałem do …” click find nothing; a
 * session going on in the background takes nothing.
 */
export function laterWork(state: DayState, from: number, isWork: (id: string) => boolean = setsWorkEnd(state)): boolean {
  for (const [id, f] of state.facts.blocks) if (isWork(id) && f.runs.some((r) => !r.bg && r.from >= from)) return true
  return false
}

/**
 * A fixed work block is still left (D216): in the plan, not begun, parked or cancelled (nor `cancelling`), its window
 * not over yet – a waiting one (a session) while it may still begin, to its planned end – as `workEnds` in `day.ts`
 * counts it; a session skipped is no longer one. „Koniec pracy” is then only a break that parks and ends nothing,
 * „Koniec pracy?” waits, the close of the day ends nothing either.
 */
export function fixedWorkLeft(state: DayState, cancelling: string | null = null): boolean {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  return state.blocks.some((b) => {
    if (!b.fixed || !isBoundaryWork(b) || !b.inPlan || b.id === cancelling) return false
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) return false
    const span = plannedSpan(b, byId)
    return span != null && span.end > state.now
  })
}

/**
 * Whether „Koniec pracy” is shown with no work in the foreground (spec „Granica i koniec pracy”: „kliknięte później, gdy
 * żaden blok pracy już nie biegnie, tylko potwierdza wcześniejszy koniec”, T152, G1): the end of work is not confirmed
 * now, no work runs (`setsWorkEnd` in the foreground or the background) nor waits for a request's end
 * (`requestHoldsWork`), work stopped today (`lastWorkStop` – a paused block too, at once, not 15 min later as the end
 * counts it, T514; an end of the engine without a block, e.g. time to explain answered „praca”) and no `work.end` reaches
 * that stop – the close of the day hides it only so (by its own `work.end`). It is shown in a break between work too – a
 * click then ends the work of the day there.
 */
export function workEndOpen(state: DayState, t: TimerNow = timerNow(state), isWork: (id: string) => boolean = setsWorkEnd(state)): boolean {
  if (t.workEndConfirmed || [t.fg, ...t.bg].some((x) => x != null && isWork(x.info.id)) || requestHoldsWork(state, isWork)) return false
  const stop = lastWorkStop(state, isWork)
  return stop != null && !workEndReaches(state, stop, isWork)
}

/**
 * The pair a fixed start made (rule `fixedStart`): the flexible block in front sent behind (D701; before 1.42 – its pause) and the start of
 * the fixed one, written together (the same instant). `null`: the action is no part of one (a fixed start with nothing in front, other
 * rules). `alive`: while the fixed block still runs as it began and the flexible one stands in that pause – no later click
 * of the user on either – a „Cofnij” of either takes both back; after it the two rows are only information.
 */
export function fixedStartPair(state: DayState, a: AutoAction): { ids: string[]; alive: boolean } | null {
  if (a.rule !== 'fixedStart') return null
  const autos = state.facts.autos.filter((x) => x.rule === 'fixedStart' && x.at === a.at)
  // D701: the flexible block sent behind (no pause): it goes back in front with the start taken back, while it runs behind as it went there.
  const sent = autos.find((x) => x.k === 'block.fg')
  const begun = autos.find((x) => x.k === 'block.start' && state.facts.blocks.get(x.block ?? '')?.runs[0]?.bg === false)
  if (sent && begun && (a.id === sent.id || a.id === begun.id)) {
    const fixed = state.facts.blocks.get(begun.block ?? '')
    const flexible = state.facts.blocks.get(sent.block ?? '')
    const run = flexible?.runs.at(-1)
    const alive =
      fixed != null &&
      fixed.startedAt != null &&
      fixed.endedAt == null &&
      fixed.runs.length === 1 &&
      fixed.runs[0]!.to === OPEN &&
      fixed.endChanges.length === 0 &&
      flexible != null &&
      flexible.endedAt == null &&
      run != null &&
      run.bg &&
      run.from === sent.at &&
      run.to === OPEN
    return { ids: [sent.id, begun.id], alive }
  }
  // The pauses of that start – of the block in front and of its parallel group (T1195, T1209): they go back together.
  const pauses = autos.filter((x) => x.k === 'block.pause')
  const pause = pauses[0]
  const start = begun
  if (!pause || !start || (a.id !== start.id && !pauses.some((p) => p.id === a.id))) return null
  const fixed = state.facts.blocks.get(start.block ?? '')
  const flexible = state.facts.blocks.get(pause.block ?? '')
  const mates = pauses.slice(1).map((p) => ({ p, f: state.facts.blocks.get(p.block ?? '') }))
  const alive =
    mates.every(({ p, f }) => f != null && f.endedAt == null && f.runs.at(-1)?.to === p.at) &&
    fixed != null &&
    flexible != null &&
    fixed.startedAt != null &&
    fixed.endedAt == null &&
    fixed.runs.length === 1 &&
    fixed.runs[0]!.to === OPEN &&
    // A later click on it – „Przedłuż” or a shortening dragged on the axis (D365).
    fixed.endChanges.length === 0 &&
    flexible.endedAt == null &&
    flexible.runs.at(-1)?.to === pause.at
  return { ids: [...pauses.map((p) => p.id), start.id], alive }
}

/**
 * May „Cofnij” take back a start of a block away from the computer that began by itself (D475, T1136): only while
 * nothing but the app touched it since – one run, running or ended by an automatic end, no „Przedłuż” nor shortening.
 * Afterwards the row is information (a click ended, paused or extended the block – taking the start back would leave those
 * events without a start). Every other action: true.
 */
/**
 * The start of a block the app began by itself (D475, rule `awayStart`), or undefined: begun by you, or not begun. `selfToo` – a start by „Zaczyna się
 * sam” (`autoStart`, D1041) counts too (T6017: a block away from the computer so begun while you slept – „Wstałeś później?” takes it back as well).
 */
export function awayStartOf(state: Pick<DayState, 'facts'>, block: string, selfToo = false): AutoAction | undefined {
  return state.facts.autos.find((a) => a.k === 'block.start' && (a.rule === 'awayStart' || (selfToo && a.rule === SELF_START_RULE)) && a.block === block)
}

/**
 * T6012 (review r1 #11): the block began by itself – away from the computer (`awayStart`, D475) or by „Zaczyna i kończy się sam” (`autoStart`, D1041): a commute
 * so begun ends at the return (`awayEnd`), a regeneration and home requests have the limit (T1139, T1152).
 */
export function startedByItself(state: Pick<DayState, 'facts'>, block: string): boolean {
  return state.facts.autos.some((a) => a.k === 'block.start' && a.block === block && (a.rule === 'awayStart' || a.rule === SELF_START_RULE))
}

/** The starts of the rest of a parallel group written with block start `a` (rule `groupStart`, the same instant and group, T1204). */
export function groupStartsWith(state: DayState, a: AutoAction): AutoAction[] {
  const group = a.block ? state.facts.blocks.get(a.block)?.group : null
  if (!group) return []
  const out: AutoAction[] = []
  for (const x of state.facts.autos) {
    if (x.rule !== 'groupStart' || x.k !== 'block.start' || x.at !== a.at || x.block == null || state.facts.blocks.get(x.block)?.group !== group) continue
    // A mate you touched since (ended, paused, extended) stays (T1209) – as its lead's start, only while the app alone ran it.
    if (!untouched(state, x.block)) continue
    out.push(x)
    const end = state.facts.blocks.get(x.block)?.endId
    const auto = end ? state.facts.autos.find((y) => y.id === end) : undefined
    if (auto) out.push(auto)
  }
  return out
}

/**
 * A block begun by the app that only the app ran since (T1136, T1209, T1250): no break in its runs except where the app
 * brought it to the front (`groupFront`), running or ended by an automatic end, no „Przedłuż” nor shortening.
 */
export function untouched(state: DayState, block: string): boolean {
  const f = state.facts.blocks.get(block)
  if (!f || f.startedAt == null || !f.runs.length || f.endChanges.length) return false
  for (let i = 1; i < f.runs.length; i++) {
    const r = f.runs[i]!
    if (f.runs[i - 1]!.to !== r.from || !state.facts.autos.some((x) => x.k === 'block.fg' && x.rule === 'groupFront' && x.block === block && x.at === r.from)) return false
  }
  return f.endedAt == null ? f.runs.at(-1)!.to === OPEN : state.facts.autos.some((x) => x.id === f.endId)
}

export { BESIDE_START_RULE }

/** The automatic ends of a block away from the computer that a return, a limit, the bedtime or the plan gave (T1970). */
export const AWAY_AUTO_ENDS: ReadonlySet<string> = new Set(['firstUse', 'limit', 'bedtime', 'awayPlan', 'awayChain'])

/**
 * T6061 (review r3 B): an automatic end of a block away from the computer – `AWAY_AUTO_ENDS`, or its end by itself (`autoEnd`) (it opens a chain as the
 * chain's own end does, T6041): its „Cofnij” takes back the blocks the chain began after it (`awayEndUndo`). T6066 (review r4 #2): the latter only of
 * a run in front – one behind opens no chain (`freeSince`, T6060), so nothing begun after it goes back with it.
 */
function awayAutoEnd(state: DayState, a: AutoAction): boolean {
  if (a.k !== 'block.end') return false
  if (AWAY_AUTO_ENDS.has(a.rule)) return true
  const info = a.rule === SELF_END_RULE && a.block ? state.blocks.find((b) => b.id === a.block) : undefined
  return info != null && placeOf(info.rules, info.variantId) === 'away' && state.facts.blocks.get(info.id)?.runs.at(-1)?.bg !== true
}

/** The id of an automatic end of a block (`auto()` in `auto.ts` derives it the same way). */
export const autoEndId = (date: string, rule: string, block: string, at: number): string => derivedId(date, 'auto', rule, 'block.end', block, at)

/**
 * The ids one automatic end of a block may have (T1971): its own, then the ones it gets when written again after a leader's
 * check took it back (an undone id never comes back) – at most four times.
 */
export const autoEndIds = (date: string, rule: string, block: string, at: number): string[] => [autoEndId(date, rule, block, at), ...[2, 3, 4, 5].map((n) => derivedId(date, 'auto', rule, 'block.end', block, at, `n${n}`))]

/** You took this automatic end back by „Cofnij” (any of its ids, `autoEndIds`). */
export function endTakenByYou(state: DayState, events: DayContext['events'], rule: string, block: string, at: number): boolean {
  const taken = userUndone(events, state.facts.undone)
  return autoEndIds(state.grid.date, rule, block, at).some((id) => taken.has(id))
}

/** The ids each `undo` you clicked took back (not a leader's check), without undos undone themselves – once per log (T1971). */
const userUndoneCache = new WeakMap<readonly unknown[], { undone: ReadonlySet<string>; ids: Set<string> }>()
export function userUndone(events: DayContext['events'], undone: ReadonlySet<string>): ReadonlySet<string> {
  const known = userUndoneCache.get(events)
  if (known && known.undone === undone) return known.ids
  const ids = new Set<string>()
  for (const e of events) {
    const x = e as { id: string; k: string; reason?: unknown; target?: unknown }
    // An undo undone by a later one points at nothing (as `foldFacts`, T1970).
    if (x.k === 'undo' && x.reason === 'user' && typeof x.target === 'string' && !undone.has(x.id)) ids.add(x.target)
  }
  userUndoneCache.set(events, { undone, ids })
  return ids
}

/**
 * The blocks whose automatic start by rule `rule` you took back („Cofnij”, `userUndone`), each with the instants (ms) of those starts. One rule for
 * the starts of a group that do not come back: `besideStart` (T5302 – neither at its hour, `besideDue`, nor with a start of its group by a click or by
 * itself, `groupStarts`) and `groupStart` (SD-1 – a fixed block's own start in that window, `fixedStartLists`).
 */
export function startsTakenBack(events: DayContext['events'], undone: ReadonlySet<string>, rule: string): ReadonlyMap<string, readonly number[]> {
  const out = new Map<string, number[]>()
  const taken = userUndone(events, undone)
  if (!taken.size) return out
  for (const e of events) {
    const x = e as { id: string; k: string; autoRule?: unknown; block?: unknown; at?: unknown }
    if (x.k !== 'block.start' || x.autoRule !== rule || typeof x.block !== 'string' || typeof x.at !== 'number' || !taken.has(x.id)) continue
    out.set(x.block, [...(out.get(x.block) ?? []), x.at])
  }
  return out
}

/**
 * Where the return of a block away from the computer is counted from (ms): a commute and a block of a group that took the front
 * later – its last run (T1146, T1257), else its start (`awayEnd`).
 */
export function awayReturnFrom(state: DayState, info: BlockInfo, f: BlockFact): number {
  const last = f.runs.at(-1)?.from ?? f.startedAt ?? 0
  return atOf(state.grid, info.rules.kind === 'commute' || f.group != null ? last : (f.startedAt ?? 0))
}

/**
 * The first return after `from` (ms) whose end of the block you did not take back by „Cofnij” (T1969, T1971 – an end a leader's
 * check took back stays a return), nor `skip`, or null. One rule for `awayEnd` and `awayEndUndo`.
 */
export function liveReturn(state: DayState, activity: Activity, events: DayContext['events'], block: string, from: number, skip: string | null = null): number | null {
  const taken = userUndone(events, state.facts.undone)
  for (let after = from, i = 0; i < 100; i++) {
    const b = firstUseAfter(activity, after)
    if (!b) return null
    const ids = autoEndIds(state.grid.date, 'firstUse', block, b.use)
    if (!ids.some((id) => id === skip || taken.has(id))) return b.use
    after = Math.max(b.use, after + 1)
  }
  return null
}

/**
 * What goes back with an automatic end `a` of a block away from the computer begun with „jednym ciągiem” on (`AWAY_AUTO_ENDS`;
 * D555, D557, T1964, T1970, T1971) – every block the app began by itself from that end up to your next return (`awayStart`,
 * with the rest of its group and its automatic end, the next ones of a chain too): the block goes on to that return, so they
 * would run beside it. Null – one of them changed since its start, or something else ran in front then (a fixed block, a click,
 * a request, „Odcinam się” – not a block of its own group, T1971): the end stays. `chain` – the setting at the block's start
 * (`chainOn`); without it nothing goes with the end, as before 1.30. `activity` – the one the caller judges with.
 */
export function awayEndUndo(ctx: Pick<DayContext, 'events'>, state: DayState, activity: Activity, a: AutoAction, chain: (idx: number) => boolean): AutoAction[] | null {
  const f = a.block ? state.facts.blocks.get(a.block) : undefined
  const info = a.block ? state.blocks.find((b) => b.id === a.block) : undefined
  if (!awayAutoEnd(state, a) || !f || !info || f.startedAt == null || f.endId !== a.id || placeOf(info.rules, info.variantId) !== 'away' || !chain(f.startedAt)) return []
  // The return the block's usual end counts – not this end's, nor one you took back (`liveReturn`, the same `from` as `awayEnd`).
  const back = liveReturn(state, activity, ctx.events, a.block!, awayReturnFrom(state, info, f), a.id)
  // In minutes: a block clicked in the minute of the return ran after it (T1969).
  const backIdx = back != null ? idxOf(state.grid, back) : null
  const before = (idx: number) => idx >= a.at && (backIdx == null || idx < backIdx)
  const out: AutoAction[] = []
  const going = new Set<string>()
  for (const x of state.facts.autos) {
    if (x.k !== 'block.start' || x.rule !== 'awayStart' || !x.block || x.block === a.block || !before(x.at) || state.facts.undone.has(x.id)) continue
    if (!untouched(state, x.block)) return null
    const end = state.facts.blocks.get(x.block)?.endId
    const mates = groupStartsWith(state, x)
    out.push(x, ...state.facts.autos.filter((y) => y.id === end), ...mates)
    going.add(x.block)
    for (const m of mates) if (m.block) going.add(m.block)
  }
  // Any other run in front from that end to the return stays – so does the end (the block would run beside it); a request and
  // „Odcinam się” hold the front too (T1969). A block of its own group brought to the front (`groupFront`) is not another (T1971).
  for (const [id, g] of state.facts.blocks) {
    if (id === a.block || going.has(id) || (f.group != null && g.group === f.group)) continue
    if (g.runs.some((r) => !r.bg && before(r.from))) return null
  }
  if (state.facts.requests.some((r) => before(r.from)) || state.facts.disconnect.some((d) => before(d.from))) return null
  return out
}

/** „Cofnij” that judges your return (`awayEndUndo`): the caller passes its activity to `timerAction` (T1970). */
export function undoNeedsActivity(state: DayState, act: TimerAction): boolean {
  if (act.a !== 'undo') return false
  const a = state.facts.autos.find((x) => x.id === act.target)
  return !!a && awayAutoEnd(state, a)
}

export function awayStartUndoable(state: DayState, a: AutoAction): boolean {
  // T6017: a start by „Zaczyna i kończy się sam” too – only while untouched (as its own „Cofnij”, T5997).
  if ((a.rule !== 'awayStart' && a.rule !== SELF_START_RULE) || a.k !== 'block.start' || !a.block) return true
  return untouched(state, a.block)
}

/** The rule of a block at the computer ended at its planned end with the next one begun at once („jednym ciągiem”, D570, D620). */
export const DESK_CHAIN_RULE = 'deskChain'

/**
 * The pair a chain at the computer wrote (rule `deskChain`, T2498): the end of the block in front and the start of the next one, the same
 * instant. `null`: no part of one. `alive`: while the next one runs as it began (`untouched` – one run, no click on it since: a pause,
 * „Przedłuż”, a request or another start closes its run) and the ended one still ends there – a „Cofnij” of either takes both back (the
 * ended block runs on, the next one never began); afterwards both rows are information.
 */
export function deskChainPair(state: DayState, a: AutoAction): { ids: string[]; alive: boolean } | null {
  if (a.rule !== DESK_CHAIN_RULE || (a.k !== 'block.end' && a.k !== 'block.start')) return null
  // One chain a minute at most (a block lasts at least its minute): the other half is the one of the same minute.
  const other = state.facts.autos.find((x) => x.rule === DESK_CHAIN_RULE && x.at === a.at && x.k === (a.k === 'block.end' ? 'block.start' : 'block.end'))
  const end = a.k === 'block.end' ? a : other
  const start = a.k === 'block.start' ? a : other
  if (!end || !start || !end.block || !start.block) return { ids: [a.id], alive: false }
  const next = state.facts.blocks.get(start.block)
  const ended = state.facts.blocks.get(end.block)
  const alive = !!next && next.endedAt == null && untouched(state, start.block) && ended?.endId === end.id
  return { ids: [end.id, start.id], alive }
}

/** The rule of a regeneration at the computer ended by itself at its planned end (D667, `auto.ts`). */
export const REGEN_PLAN_RULE = 'regenPlan'

/**
 * A regeneration at the computer (D667): flexible, of the place „przy komputerze” (its variant's, else its category's – not „pasywnie”),
 * not a buffer of decompression – in front it ends by itself at its planned end (with „Przedłuż”), done, without „Dalej?”.
 */
export const regenAtDesk = (b: BlockInfo): boolean => b.isRegen && !isFixedLike(b) && placeOf(b.rules, b.variantId) === 'computer'

/**
 * „Cofnij” of a regeneration's end by `regenPlan` (D667, T3202): only while that end stands and nothing else took the front since – no
 * run of another block in front, no request, no „Odcinam się” from it on (the block opened again would run beside it); afterwards the
 * row is information. Any other automatic action – true.
 */
export function regenPlanUndoable(state: DayState, a: AutoAction): boolean {
  if (a.rule !== REGEN_PLAN_RULE || a.k !== 'block.end' || !a.block) return true
  if (state.facts.blocks.get(a.block)?.endId !== a.id) return false
  for (const [id, f] of state.facts.blocks) if (id !== a.block && f.runs.some((r) => !r.bg && r.from >= a.at)) return false
  return !state.facts.requests.some((r) => r.from >= a.at) && !state.facts.disconnect.some((d) => d.from >= a.at)
}

/**
 * The block of a parallel group that takes the foreground when nothing else is in front (D493, T1191): of the blocks running
 * in the background as blocks of a group (begun with `group`, not planned in the background), the one whose last run began
 * last – the same order the timer's foreground keeps. Null – none.
 */
export function groupFront<T extends { info: BlockInfo; fact: BlockFact; running: boolean; bg: boolean }>(blocks: readonly T[]): T | null {
  const lastRun = (t: T) => t.fact.runs.at(-1)?.from ?? t.fact.startedAt ?? 0
  const begun = (t: T) => t.fact.runs.at(-1)?.begun
  let best: T | null = null
  for (const t of blocks) {
    if (!t.running || !t.bg || t.fact.group == null || t.info.bg) continue
    if (!best || lastRun(t) > lastRun(best) || (lastRun(t) === lastRun(best) && compareOrder(begun(t)!, begun(best)!) > 0)) best = t
  }
  return best
}

export function timerNow(state: DayState): TimerNow {
  const now = state.now
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const started: TimerBlock[] = []
  for (const [id, f] of state.facts.blocks) {
    if (f.startedAt == null || f.endedAt != null) continue
    const info = byId.get(id)
    if (!info) continue
    const open = f.runs.find((r) => r.to === OPEN)
    started.push({
      info,
      fact: f,
      bg: open ? open.bg : (f.runs.at(-1)?.bg ?? info.bg),
      running: isRunning(f),
      startedAt: f.startedAt,
      plannedEnd: plannedEndOf(state, info, f, now),
      ranMin: ranMinutes(f, now),
      extendedMin: f.extends.reduce((s, x) => s + x.minutes, 0)
    })
  }
  // One block in the foreground: the latest started or resumed (two after a pause of sync – the later wins the place).
  const lastRun = (t: TimerBlock) => t.fact.runs.at(-1)?.from ?? t.startedAt
  const fgRunning = started.filter((t) => t.running && !t.bg).sort((a, b) => lastRun(b) - lastRun(a))
  // D493 (T1191): nothing in the foreground – the block in front ended – and blocks of a parallel group run behind: the one
  // begun last is in front (`groupFront`, the same rule energy counts by). Not while a request or „Odcinam się” holds the
  // foreground (T1200): the block it interrupted comes back after it.
  const frontHeld = state.facts.requests.some((r) => r.to === OPEN) || state.facts.disconnect.some((d) => d.to === OPEN)
  const fg = fgRunning[0] ?? (frontHeld ? null : groupFront(started))
  if (fg && fg.bg) fg.bg = false
  const bg = started.filter((t) => t.running && (t.bg || (fg != null && t !== fg && !t.bg)))
  // A block of a parallel group paused behind (the whole group paused) waits too (T1201).
  const paused = started.filter((t) => !t.running && (!t.bg || (t.fact.group != null && !t.info.bg)))

  const gone = (b: BlockInfo) => {
    const f = state.facts.blocks.get(b.id)
    return f != null && (f.parkedAt != null || f.cancelledAt != null) && f.startedAt == null
  }
  const notStarted = (b: BlockInfo) => (state.facts.blocks.get(b.id)?.startedAt ?? null) == null && !gone(b)
  const waiting = state.blocks.filter((b) => {
    if (!b.waits || !b.inPlan || !notStarted(b)) return false
    const span = plannedSpan(b, byId)
    if (!span) return false
    return now >= span.start && now < span.end
  })
  const held = state.blocks.filter((b) => {
    if (!b.fixed || b.waits || b.bg || !b.inPlan || !notStarted(b)) return false
    const span = plannedSpan(b, byId)
    return span != null && now >= span.start && now < span.end
  })
  const confirmed = workEndConfirmed(state)
  return { now, fg, bg, paused, next: nextBlock(state, fg, paused, held, confirmed), waiting, held, workEndConfirmed: confirmed }
}

/**
 * What „Dalej” starts: after a regeneration with a fixed block waiting behind it, that fixed block; otherwise the next
 * flexible block of the plan in the forecast's order (a paused one first when it comes first). Never a fixed block
 * before its time, never one waiting for „Zacznij” (only its own line starts it), never a work block after a confirmed
 * end of work, never a block anchored to one not ended yet.
 */
function nextBlock(state: DayState, fg: TimerBlock | null, paused: TimerBlock[], held: BlockInfo[], workEnded: boolean): BlockInfo | null {
  if (fg?.info.isRegen && held.length) return held[0]!
  const ended = (id: string) => state.facts.blocks.get(id)?.endedAt != null || fg?.info.id === id
  const pausedIds = new Set(paused.map((p) => p.info.id))
  for (const p of [...state.forecast].sort((a, b) => a.from - b.from)) {
    const b = p.block
    if (p.running || p.bg || b.bg || isFixedLike(b) || (b.waits && !pausedIds.has(b.id)) || b.id === fg?.info.id) continue
    if (!b.inPlan && !pausedIds.has(b.id)) continue
    if (b.anchor && !ended(b.anchor)) continue
    if (workEnded && b.isWork && !b.rules.afterWorkAsProject) continue
    return b
  }
  return null
}

/**
 * The cost of work in [from, to) (indexes) after the approved boundary that nobody confirmed: none before the approval,
 * none for blocks that do not set the boundary, the plan of lectures, a „zjazd”, or a block added without an exchange.
 */
export function workCost(state: DayState, info: BlockInfo, from: number, to: number, extend = false): ActionCost | null {
  const boundary = state.boundary.approved
  if (boundary == null || to <= from) return null
  // „Dodaj bez wymiany” confirms the block up to its planned length only – an extension past it has its cost (spec „Przedłużenie i przekroczenie”).
  if (!extend && state.facts.blocks.get(info.id)?.addConfirmedAt != null) return null
  if (!isBoundaryWork(info) || info.lectureOrCommute) return null
  const minutes = Math.max(0, to - Math.max(from, boundary))
  if (minutes <= 0) return null
  return { block: info.id, minutes, overrun: to > state.boundary.max, bedtime: state.pool.empty }
}

/** What is left of a block's length from `at` (a paused one: its remaining length). */
function leftOf(state: DayState, info: BlockInfo, at: number): number {
  const f = state.facts.blocks.get(info.id)
  if (!f || f.startedAt == null) {
    if (info.fixed) {
      const span = plannedSpan(info, new Map(state.blocks.map((b) => [b.id, b])))
      if (span) return Math.max(0, span.end - at)
    }
    return info.durationMin
  }
  return Math.max(0, (f.planned?.durationMin ?? info.durationMin) + endShiftOf(f) - ranMinutes(f, at))
}

/** The instant a block ends at when clicked now: a fixed block past its planned end without „Przedłuż” – its planned end. */
function endInstant(state: DayState, events: DayContext['events'], t: TimerBlock, at: number): number {
  // D1044 (T5995): one running on past its end by the plan (your „Cofnij” of it, or „Zaczyna i kończy się sam: nie”) ends when you say.
  if (isFixedLike(t.info) && t.info.fixed && idxOf(state.grid, at) > t.plannedEnd && !runsPastPlan(state, events, t)) return atOf(state.grid, t.plannedEnd)
  return at
}

/**
 * D1043, D1044 (T5995): a fixed block (a session) that runs on past its planned end by your word – its end by the plan taken back by your „Cofnij”, or
 * „Zaczyna i kończy się sam: nie” set: it asks „Dalej?”, ends when you say (not at its planned end) and may be extended later than 30 min after it. T6019 (review
 * r2 #2): the one rule of the leader (`planEndOff` – a stretch begun past it too).
 */
export function runsPastPlan(state: DayState, events: DayContext['events'] | undefined, t: Pick<TimerBlock, 'info' | 'fact' | 'plannedEnd'>): boolean {
  if (!isFixedLike(t.info)) return false
  return !t.info.autoEnd || planEndOff(events, state.facts.undone, state.grid, t) != null
}

/** The end rule of a block taken out of the plan after it began (D336). */
export const REMOVED_RULE = 'removed'
export { END_AT_RULE }
/** „Zakończ o…” (D700) with an hour before the block's start. */
export const END_AT_BEFORE_START = 'koniec nie może być przed startem bloku'
/** The reason of the undos that take a moved block's run off the day (D706, `unrun`) – `rerun` finds them by it. */
export const UNRUN_REASON = 'unrun'
/**
 * The events of a block's run (D706): what `unrun` takes off the day – with the corrections of the ritual (`block.fix`, `block.mark`); its cost changes
 * stay (they count only after a start, `costChange.ts`).
 */
export const RUN_KINDS: ReadonlySet<string> = new Set(['block.start', 'block.pause', 'block.resume', 'block.end', 'block.restart', 'block.fg', 'block.extend', 'block.shorten', 'block.confirm', 'block.fix', 'block.mark'])
/** `unrun` of a block that runs now (D706 moves only a block that is not running). */
export const UNRUN_RUNNING = 'ten blok biegnie – najpierw go zakończ'
/** `rerun` of a block begun again since its move (its run before would stand beside the new one). */
export const RERUN_BEGUN = 'tego już nie cofniesz – blok zaczął się po przeniesieniu'
/** The end rule of a block ended by its last step ticked off (D474, `stepsFinish`). */
export const STEPS_RULE = 'steps'

/** What begins a run: a block brought to the front too. */
const RUN_BEGINS: ReadonlySet<string> = new Set([...BEGINS, 'block.fg'])

/**
 * Whether anything has begun since the end of `f` (its place among the events, not minutes – as G1): another block, a request
 * or „Odcinam się” – a block whose end is taken back would run beside it („Cofnij” of a removal, `undoRemove`, and of an end
 * by the steps, `undoStepsFinish`). `byLog` (D700 – an end at an hour of the past): what was written after the end's click, whatever its instant.
 */
function begunSinceEnd(ctx: Pick<DayContext, 'events'>, state: DayState, f: Pick<BlockFact, 'id' | 'endId'>, byLog = false): boolean {
  const end = ctx.events.find((e) => e.id === f.endId)
  return end != null && begunSince(state.facts, ctx.events, [end], (e) => (e as { block?: unknown }).block === f.id, RUN_BEGINS, !byLog)
}
/** The refusal of a click of the bar made on a block no longer in front (D621, `code: 'moved'`; the bar says which block runs). */
export const MOVED_ON = 'w międzyczasie zaczął się inny blok'
/** That refusal, with the block in front it saw (T2862: the bar names it, not the day it counts meanwhile). */
const movedOn = (t: TimerNow): ActionResult => ({ ok: false, why: MOVED_ON, confirm: null, code: 'moved', ...(t.fg ? { front: t.fg.info.id } : {}) })
/** The refusal of a click of the bar on a block paused elsewhere meanwhile (T2869, `code: 'moved'` without `front`). */
export const SHOWN_PAUSED = 'ten blok jest teraz zapauzowany'
/** The refusal of „Cofnij” of a chain at the computer whose next block changed since (T2498). */
export const DESK_CHAIN_GONE = 'tego już nie cofniesz – następny blok zmienił się po starcie'
/** The refusal of „Cofnij” of a regeneration's end by its plan once something else took the front after it (D667, T3202). */
export const REGEN_PLAN_GONE = 'tego już nie cofniesz – po tym końcu zaczęło się coś innego'
/** „Zaparkuj” of a running fixed block or session (D682 – a flexible one stops at once): „Skończyłem” ends it. */
export const PARK_FIXED = 'blok stały się nie parkuje – „Skończyłem” go kończy'
/** D1040: „Zaparkuj” of a block on the list „Zaparkowane” already (another device, a second click). */
export const PARKED_ALREADY = 'ten blok już czeka w „Zaparkowanych”'
/** D1040: a block taken off the list „Zaparkowane” that is no longer on it (taken back elsewhere, begun, cancelled). */
export const NOT_PARKED = 'tego bloku nie ma już w „Zaparkowanych”'
/** The refusal of a click on a block that is over (with the code `alreadyOver`: „Usuń” then only takes it out of the plan). */
export const ALREADY_OVER = 'ten blok już się skończył'
/** … and one whose start was taken back meanwhile (`notBegun`: it leaves the plan as one that never began). */
export const NOT_BEGUN = 'ten blok się nie zaczął'

/**
 * The running flexible block a start of another one swaps with (D478, T1130): not a regeneration (a break the start ends)
 * nor a block away from the computer (clicking means you are back – it ends, as its first use would end it); and only
 * before its planned end – at it or past it nothing of it is left to stand elsewhere: it ends, done, as „Dalej” ends it.
 */
const swaps = (b: BlockInfo) => !b.isRegen && placeOf(b.rules, b.variantId) !== 'away'

/** The first block of the parallel group of block `id` of the plan (D476), null – a block of no group (alone). */
export function groupRootIn(plan: DayContext['plan'], id: string): string | null {
  const g = groupOf(plan, id)
  return g.length > 1 ? g[0]! : null
}

/**
 * The other blocks of `lead`'s parallel group begun with it (D493, T1193): behind, as blocks of the group (`group` – its
 * first block); a paused one resumes behind; one running, ended, parked or cancelled stays as it is. Every block of the
 * group, also over the limit of blocks at once (D499 – the limit holds where blocks are put together, `parallel.ts`). `auto`
 * – the rule of an automatic start (the leader's derived ids), none for a click.
 */
export function groupStarts(ctx: DayContext, state: DayState, lead: string, at: number, by: 'click' | 'auto', confirmed = false): TimerDraft[] {
  const ids = groupOf(ctx.plan, lead)
  if (ids.length < 2) return []
  const root = ids[0]!
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const base = leadBase(state, ids, byId, lead, at)
  const besideBack = startsTakenBack(ctx.events, state.facts.undone, BESIDE_START_RULE)
  const out: TimerDraft[] = []
  for (const id of ids) {
    const info = byId.get(id)
    if (id === lead || !info) continue
    const f = state.facts.blocks.get(id)
    // A session waits for its own „Zacznij” (D192); a fixed block never begins before its window (spec „Timer”, T1208).
    if (!mayJoin(state, info, f, at, byId, base)) continue
    // T5302: its start at its hour beside the group you took back – it never begins by itself again, nor with the group (a resume of the block in
    // front, a click on another block of it); its own „Zacznij” only.
    if (f?.startedAt == null && besideBack.has(id)) continue
    // D1054 (T6014): „Nie zaczynaj” of the day – it waits for its own „Zacznij” (the click on another block of the group too); „Zaczyna i kończy się sam: nie” –
    // never with a start of the group by itself (D1043).
    if (f?.startedAt == null && (info.selfSkipped || (by === 'auto' && info.selfStartOff))) continue
    // Work past the approved boundary nobody confirmed (T1205): with the click's second click (its cost is the group's,
    // `groupCost`); begun by itself – it waits for its own „Zacznij”.
    const cost = startCost(state, info, at)
    if (cost && (by === 'auto' || !confirmed)) continue
    const confirmUntil = cost ? at + leftOf(state, info, idxOf(state.grid, at)) * 60_000 : null
    if (f?.startedAt != null) {
      out.push({ k: 'block.resume', block: id, at, confirmUntil })
      if (!(f.runs.at(-1)?.bg ?? false)) out.push({ k: 'block.fg', block: id, at, bg: true })
      continue
    }
    // Not your click (the game and the calibration take no measure of it, T1252) – the group began it with the clicked one.
    out.push({ k: 'block.start', block: id, at, bg: true, planned: startPlanned(info, ctx.plan), confirmUntil, how: 'auto', group: root })
  }
  return out
}

/** The first cost of the other blocks of `lead`'s group a click starts with it (T1205), null – none. */
export function groupCost(ctx: DayContext, state: DayState, lead: string, at: number): ActionCost | null {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const ids = groupOf(ctx.plan, lead)
  const base = ids.length > 1 ? leadBase(state, ids, byId, lead, at) : null
  const besideBack = ids.length > 1 ? startsTakenBack(ctx.events, state.facts.undone, BESIDE_START_RULE) : null
  for (const id of ids) {
    const info = byId.get(id)
    const f = state.facts.blocks.get(id)
    if (id === lead || !info || !mayJoin(state, info, f, at, byId, base)) continue
    // T6019 (review r2 #6): „Nie zaczynaj” of the day – the click begins it not (`groupStarts`), so its cost is not asked; nor a start beside the
    // group you took back (T5302).
    if (f?.startedAt == null && (info.selfSkipped || besideBack?.has(id))) continue
    const cost = startCost(state, info, at)
    if (cost) return cost
  }
  return null
}

/**
 * D963, D970 (T5285): the minute of the grid the blocks of a parallel group (`ids` – its first block, then the others) with starts of their own count
 * their offsets from – where the group began: its first block's start; else the earliest start of a block of it less that block's own offset (it
 * stands for the first block, as the forecast has it – `putBeside`). T5305 (review r3): blocks begun at the same minute (one click) – the largest
 * offset, the block clicked, as `leadBase` counted the click (the others joined it, none with more). Null – nothing of the group begun.
 */
function groupBaseIdx(state: DayState, ids: readonly string[], byId: ReadonlyMap<string, BlockInfo>): number | null {
  // `startedAt` – a minute of the grid.
  const rootAt = state.facts.blocks.get(ids[0]!)?.startedAt
  if (rootAt != null) return rootAt
  let first: { at: number; base: number } | null = null
  for (const id of ids) {
    const s = state.facts.blocks.get(id)?.startedAt
    if (s == null) continue
    const base = s - (byId.get(id)?.besideMin ?? 0)
    if (!first || s < first.at || (s === first.at && base < first.base)) first = { at: s, base }
  }
  return first ? first.base : null
}

/**
 * `groupBaseIdx` with block `lead` beginning the group at `at` (ms): nothing of it begun before – the group begins now (its first block joins: from
 * now; it does not – `lead` stands for it, less its own offset).
 */
function leadBase(state: DayState, ids: readonly string[], byId: Map<string, BlockInfo>, lead: string, at: number): number {
  const base = groupBaseIdx(state, ids, byId)
  if (base != null) return base
  const root = ids[0]!
  const r = byId.get(root)
  const joins = lead === root || (r != null && mayJoin(state, r, state.facts.blocks.get(root), at, byId, null))
  return idxOf(state.grid, at) - (joins ? 0 : (byId.get(lead)?.besideMin ?? 0))
}

/**
 * Whether a block of a group begins (or resumes) with its group now (T1193, T1208, T1209): not over, not running, not parked
 * nor cancelled before its start; not a session (its own „Zacznij”), not a fixed block outside its window; a block with a start of its own
 * (D963, D970) – not before the group's start (`base`, `groupBaseIdx`) and its offset.
 */
function mayJoin(state: DayState, info: BlockInfo, f: BlockFact | undefined, at: number, byId: Map<string, BlockInfo>, base: number | null): boolean {
  if (f?.endedAt != null || (f && isRunning(f))) return false
  if (f?.startedAt == null && f && (f.parkedAt != null || f.cancelledAt != null)) return false
  if (f?.startedAt == null && info.waits) return false
  // D963, D970 (T5285): a start of its own inside its group's block – not before its hour: where the group began and its offset, as the forecast
  // has it (`putBeside`); then with the group (`besideDue` at that hour, a start of the group, its own „Zacznij”).
  if (f?.startedAt == null && (info.besideMin ?? 0) > 0 && (base == null || idxOf(state.grid, at) < base + info.besideMin!)) return false
  if (f?.startedAt == null && info.fixed) {
    const span = plannedSpan(info, byId)
    const m = idxOf(state.grid, at)
    if (!span || m < span.start || m >= span.end) return false
  }
  return true
}

/** A block beside a running group due to begin at its hour (`besideDue`): `ids` – the blocks of its group (its first block, then the others). */
export interface BesideDue {
  info: BlockInfo
  at: number
  group: string
  ids: readonly string[]
}

/**
 * D970 (T5299): the blocks beside a running parallel group with a start of their own (D963) and their hour there – where the group began
 * (`groupBaseIdx`) and their offset, not before the group runs on since (the open runs of its blocks): each begins then behind, as a block of the
 * group (`group` – the running blocks' own; T5303, T5308, review r3: a block begun alone, before a block was put beside it – that block, the group's
 * head from then on). Also an hour to come (the leader's next deadline); only a block that may join then (`mayJoin`). T5302: `events` given (the day's
 * log) – none whose own start you took back („Cofnij”, `userUndone`): its instant moves with the group's run (a pause), its id with it.
 */
export function besideDue(state: DayState, t: TimerNow, events?: DayContext['events'], withSkipped = false): BesideDue[] {
  // T5310 (review r4): „Odcinam się” or a request open – nothing begins beside the group by itself (as `fixedStartLists`, `awayStarts`, `deskChainOf`);
  // the hour in one over – from its end.
  if (state.facts.disconnect.some((d) => d.to === OPEN) || state.facts.requests.some((r) => r.to === OPEN)) return []
  const breaks = [...state.facts.disconnect, ...state.facts.requests].sort((a, b) => a.from - b.from)
  const pastBreaks = (idx: number): number => breaks.reduce((k, x) => (x.from <= k && x.to > k ? x.to : k), idx)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const out: BesideDue[] = []
  const seen = new Set<string>()
  const undone = events ? startsTakenBack(events, state.facts.undone, BESIDE_START_RULE) : null
  for (const x of [...(t.fg ? [t.fg] : []), ...t.bg]) {
    const root = x.info.alongside ?? x.info.id
    if (seen.has(root)) continue
    seen.add(root)
    const ids = [root, ...state.blocks.filter((b) => b.alongside === root && b.id !== root).map((b) => b.id)]
    if (ids.length < 2) continue
    // T5303, T5308: the group its running blocks were begun with; none – its head: the first block of the plan running, else the first of it running
    // (in front first) – `foldFacts` makes that one the group's head with this start.
    const runs = [...(t.fg ? [t.fg] : []), ...t.bg].filter((r) => ids.includes(r.info.id))
    const group = runs.find((r) => r.fact.group != null)?.fact.group ?? (runs.find((r) => r.info.id === root) ?? runs[0] ?? x).info.id
    const base = groupBaseIdx(state, ids, byId)
    if (base == null) continue
    let since = Number.POSITIVE_INFINITY
    for (const id of ids) {
      const run = state.facts.blocks.get(id)?.runs.at(-1)
      if (run && run.to === OPEN) since = Math.min(since, run.from)
    }
    for (const id of ids) {
      const info = byId.get(id)
      const f = state.facts.blocks.get(id)
      // D1043 (T5994): „Zaczyna i kończy się sam: nie” set on it – it waits for its „Zacznij”; D1054 (T6014): so does one „Nie zaczynaj” took off today
      // (`withSkipped` – those too, for the notice of its hour, `selfStartNotices`).
      if (!info || !info.inPlan || (info.besideMin ?? 0) <= 0 || f?.startedAt != null || undone?.has(id) || info.selfStartOff || (info.selfSkipped && !withSkipped)) continue
      const at = atOf(state.grid, pastBreaks(Math.max(base + info.besideMin!, since)))
      if (mayJoin(state, info, f, at, byId, base)) out.push({ info, at, group, ids })
    }
  }
  return out
}

/**
 * T5312 (review r4): the group of a running block – the one it began with; none and it is the first block of its group in the plan (begun alone,
 * the group put beside it later) – its own: a start in it makes it the group's (`foldFacts`, T5311), so it is one already.
 */
export const runGroupOf = (plan: DayContext['plan'], x: TimerBlock): string | null => x.fact.group ?? (groupRootIn(plan, x.info.id) === x.info.id ? x.info.id : null)

/** The running blocks of the parallel group `group` (the one in front and those behind). */
export const runningOfGroup = (t: TimerNow, group: string): TimerBlock[] => [t.fg, ...t.bg].filter((x): x is TimerBlock => x != null && x.fact.group === group)

/** A running block of a group that pauses and ends with it (T1195): not fixed (never paused), not planned in the background. */
export const groupMate = (x: TimerBlock): boolean => !isFixedLike(x.info) && !x.info.bg

/**
 * Whether `id` is in the group of the running block `fg` (T1251): by the plan's group of `id` now – it holds `fg`, the group's
 * first block at the start (`fact.group`), or a block beside that one; so also when that first block left the plan.
 */
export function inGroupOf(plan: DayContext['plan'], fg: TimerBlock, id: string): boolean {
  const root = runGroupOf(plan, fg)
  if (root == null) return false
  const ids = groupOf(plan, id)
  return ids.includes(fg.info.id) || ids.includes(root) || ids.some((x) => plan.find((p) => p.id === x)?.alongside === root)
}

/** The events of starting (or resuming) `info` at `at`, with what happens to the block in the foreground. */
function startEvents(ctx: DayContext, state: DayState, t: TimerNow, info: BlockInfo, at: number, confirmed: boolean): TimerDraft[] {
  const out: TimerDraft[] = []
  const f = state.facts.blocks.get(info.id)
  const fg = t.fg
  const toBg = info.bg
  // A block of the running parallel group in front (D476): the clicked one of the same group comes to the front, the one in
  // front goes behind it (T1194); a block outside the group pauses the whole group (D499, T1195).
  const fgGroup = fg ? runGroupOf(ctx.plan, fg) : null
  const sameGroup = fg != null && inGroupOf(ctx.plan, fg, info.id)
  // The group the clicked block begins with: the running one it belongs to, else its group in the plan (T1251).
  const clickedGroup = sameGroup ? fgGroup : groupRootIn(ctx.plan, info.id)
  const groupMates = fg && fgGroup != null && !sameGroup && !toBg ? runningOfGroup(t, fgGroup).filter((x) => x !== fg && groupMate(x)) : []
  let matePlace: number | null = null
  // D701: a fixed (or waiting) block begun by a click sends the flexible one in front behind – it runs on beside it to its own end, its group too.
  // One already past its planned end pauses, as before 1.42 (D350, T3346): behind it would have no end of its own.
  const beside =
    !toBg && fg != null && fg.info.id !== info.id && !sameGroup && !(fg.info.fixed || fg.info.waits) && (info.waits || info.fixed) && !fg.info.isRegen && idxOf(state.grid, at) <= fg.plannedEnd
  if (!toBg && fg && fg.info.id !== info.id && sameGroup) {
    out.push({ k: 'block.fg', block: fg.info.id, at, bg: true })
  } else if (!toBg && fg && fg.info.id !== info.id) {
    if (fg.info.fixed || fg.info.waits || beside) {
      // A fixed block is never paused: it goes on in the background (spec „Przerwania”); a flexible one beside a fixed start too (D701).
      out.push({ k: 'block.fg', block: fg.info.id, at, bg: true })
    } else if (((info.waits || info.fixed) && !fg.info.isRegen) || (info.isRegen && !fg.info.isRegen) || (info.isLife && fg.info.isWork)) {
      // A waiting or fixed block pauses the running flexible one; it waits as the next in the plan (spec „Bloki”) – so
      // does a break (a regeneration begun now never ends the work it interrupts) and a block of life and care begun
      // over running work, a meal for one (D335).
      out.push({ k: 'block.pause', block: fg.info.id, at })
    } else if (swaps(fg.info) && idxOf(state.grid, at) < fg.plannedEnd) {
      // Another flexible block (D478): the two change places – the clicked one begins now, the running one pauses, not
      // done, and stands at the clicked one's planned place (`place`; none – a block begun outside the plan: it waits as
      // the next in the plan, its own place).
      // Its planned place: its own hour; without one (anchored, a paused block's rest) – where the forecast shows it.
      const place = !info.inPlan ? null : (info.start ?? state.forecast.find((p) => p.block.id === info.id && !p.running)?.from)
      out.push({ k: 'block.pause', block: fg.info.id, at, ...(place != null ? { place: atOf(state.grid, place) } : {}) })
      // The whole group goes there, each block of it paused, not done (D499).
      matePlace = place ?? null
    } else {
      // The start ends a regeneration (a break), or a block away from the computer – a click there means you are back: the
      // running one ends here, done.
      out.push({ k: 'block.end', block: fg.info.id, at, done: fg.info.fixed ? null : true, rule: null, fin: true })
    }
  }
  // The rest of the group in front pauses with it, whatever happened to the block in front (D499, T1195): sent behind
  // (fixed), paused, swapped (at the clicked one's place) or ended; a fixed block of it is never paused.
  for (const x of beside ? [] : groupMates) out.push({ k: 'block.pause', block: x.info.id, at, ...(matePlace != null ? { place: atOf(state.grid, matePlace) } : {}) })
  const left = leftOf(state, info, idxOf(state.grid, at))
  const confirmUntil = confirmed ? at + left * 60_000 : null
  // A block of a group paused behind resumes in front – the clicked one is in front (T1201).
  // D1040 (T5941): a begun block parked („Zaparkowane”) goes on as the same block – a restart of it.
  if (f?.startedAt != null && f.endedAt != null) {
    out.push({ k: 'block.restart', block: info.id, at, confirmUntil })
    if ((f.runs.at(-1)?.bg ?? false) && !toBg) out.push({ k: 'block.fg', block: info.id, at, bg: false })
  } else if (f?.startedAt != null) {
    out.push({ k: 'block.resume', block: info.id, at, confirmUntil })
    if ((f.runs.at(-1)?.bg ?? false) && !toBg) out.push({ k: 'block.fg', block: info.id, at, bg: false })
  }
  else {
    const planned = startPlanned(info, ctx.plan)
    out.push({ k: 'block.start', block: info.id, at, bg: toBg, planned, confirmUntil, how: 'click', ...(clickedGroup != null ? { group: clickedGroup } : {}) })
  }
  // D493: the rest of its group begins with it, behind; a resumed block of a running group needs none.
  if (clickedGroup != null && !sameGroup) out.push(...groupStarts(ctx, state, info.id, at, 'click', confirmed))
  return out
}

/** The cost of starting (or resuming) `info` now and running it for what is left of it. */
export function startCost(state: DayState, info: BlockInfo, at: number): ActionCost | null {
  const m = idxOf(state.grid, at)
  return workCost(state, info, m, m + leftOf(state, info, m))
}

/** One click of the timer at `at` (ms): the events to write, or why it does nothing, or the cost of a second click. */
export function timerAction(ctx: DayContext, state: DayState, act: TimerAction, at: number, activity?: Activity): ActionResult {
  const t = timerNow(state)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const no = (why: string, confirm: ActionCost | null = null, code?: ResultCode): ActionResult => ({ ok: false, why, confirm, ...(code ? { code } : {}) })
  const yes = (events: TimerDraft[], confirm: ActionCost | null = null): ActionResult => ({ ok: true, events, confirm })
  const m = idxOf(state.grid, at)

  switch (act.a) {
    case 'start': {
      const info = byId.get(act.block)
      if (!info) return no('nie ma takiego bloku w planie dnia')
      const f = state.facts.blocks.get(info.id)
      // D1040 (T5941): a block on the list „Zaparkowane” – „Zacznij” takes it off the list (not begun – its start; begun – it goes on, `block.restart`).
      const parked = parkedHow(f)
      if (f?.endedAt != null && parked !== 'begun') return no(ALREADY_OVER)
      if (f && isRunning(f)) return no('ten blok już biegnie')
      // The blocks of its group begun with it may cost too (T1205): one second click for all.
      // Joining the group in front begins none of its others (T1253): only its own cost.
      const cost = startCost(state, info, at) ?? (t.fg && inGroupOf(ctx.plan, t.fg, info.id) ? null : groupCost(ctx, state, info.id, at))
      if (cost && !act.confirm) return no('koszt do potwierdzenia', cost)
      // Not begun: its start alone – a parked block begun is off the list (`parkedHow`), the parking stays in the views before it (as a start of a
      // parked block was before D1040: the day had no such work planned meanwhile).
      return yes(startEvents(ctx, state, t, info, at, cost != null))
    }
    case 'startNew': {
      const rules = state.settings.categories[act.categoryId]
      if (!rules) return no('nie ma takiej kategorii')
      if (state.facts.blocks.get(act.block)?.startedAt != null || byId.has(act.block)) return no('ten blok już jest w dniu')
      if (!(act.durationMin > 0 && act.durationMin <= MAX_BLOCK_MIN)) return no('długość bloku')
      const variantId = act.variantId && rules.variants.some((v) => v.id === act.variantId) ? act.variantId : null
      const info: BlockInfo = {
        id: act.block,
        categoryId: act.categoryId,
        variantId,
        rules,
        inPlan: false,
        fixed: false,
        bg: false,
        start: m,
        alongside: null,
        anchor: null,
        durationMin: act.durationMin,
        waits: false,
        // Begun now by hand: no start by itself; its end by itself as its category says (`selfRunOf` – a session ends by its plan, D1043).
        autoStart: false,
        autoEnd: selfRunOf({ fixed: false }, rules).end,
        // A remote class begun now on a day of „zjazd” is a block of the „zjazd” (D359), as the day counts it once begun.
        lectureOrCommute: rules.kind === 'commute' || rules.kind === 'lecture' || zjazdRemoteClass(rules, state.dayType),
        recorded: false,
        origin: 'user',
        sourceId: null,
        isWork: rules.cls === 'work',
        isLife: rules.cls === 'life',
        isRegen: rules.kind === 'regen',
        isProject: rules.kind === 'project',
        isRequestCat: rules.kind === 'request',
        afterWorkMark: false,
        protectedLife: rules.cls === 'life' && rules.protected,
        costs: null,
        routineCosts: null,
        bgCostPct: null
      }
      const cost = workCost(state, info, m, m + act.durationMin)
      if (cost && !act.confirm) return no('koszt do potwierdzenia', cost)
      const events = startEvents(ctx, state, t, info, at, cost != null)
      const start = events.at(-1)!
      start.planned = { categoryId: act.categoryId, variantId, durationMin: act.durationMin, fixed: false, costs: null, bgCostPct: null, selfEnd: info.autoEnd }
      if (cost) start.confirmUntil = at + act.durationMin * 60_000
      return yes(events)
    }
    case 'front': {
      // D494 (T1192): only a block of a parallel group running behind; the one in front – of a group or not – goes behind
      // as a block of the group (it costs no energy there), the chosen one to the foreground.
      const target = t.bg.find((x) => x.info.id === act.block)
      if (!target || target.fact.group == null || target.info.bg) return no('ten blok nie biegnie w tle grupy')
      const events: TimerDraft[] = []
      // Only within the group in front (T1206): another group's block behind, or one in front outside the group – refused.
      if (t.fg && t.fg.fact.group !== target.fact.group) return no('na pierwszym planie biegnie blok spoza tej grupy')
      if (t.fg) events.push({ k: 'block.fg', block: t.fg.info.id, at, bg: true })
      events.push({ k: 'block.fg', block: target.info.id, at, bg: false })
      return yes(events)
    }
    case 'pause': {
      const fg = t.fg
      // D714 (T3389): the panel's and the menu's „Pauza” name their block – another one in front now (it ended, another began) – refused.
      if (act.shown != null && fg?.info.id !== act.shown) return fg ? movedOn(t) : no('ten blok już nie biegnie', null, 'moved')
      if (!fg) return no('nic nie biegnie na pierwszym planie')
      if (isFixedLike(fg.info)) return no('blok stały się nie pauzuje')
      return yes([{ k: 'block.pause', block: fg.info.id, at }])
    }
    case 'next': {
      // Another block in front than the bar showed (D621) – refused; nothing in front (the shown one ended elsewhere) – „Dalej” begins the
      // next one as it would after that end (T2869).
      if (act.shown !== undefined && (t.fg?.info.id ?? null) !== act.shown) {
        if (t.fg) return movedOn(t)
        // … only after its end: the shown one paused elsewhere (or never begun) – refused (T2869).
        if (act.shown != null && state.facts.blocks.get(act.shown)?.endedAt == null) return no(SHOWN_PAUSED, null, 'moved')
      }
      const events: TimerDraft[] = []
      const fg = t.fg
      // „Dalej” (D484, T1121): done explicitly – unless as not done.
      if (fg) events.push({ k: 'block.end', block: fg.info.id, at: endInstant(state, ctx.events, fg, at), done: isFixedLike(fg.info) ? null : (act.done ?? true), rule: null, fin: act.done !== false })
      // Other blocks of its parallel group still run: the foreground falls to the one begun last, nothing else begins (D499,
      // T1196).
      if (fg?.fact.group != null && runningOfGroup(t, fg.fact.group).some((x) => x !== fg && !x.info.bg)) return yes(events)
      const next = t.next
      if (!next) return events.length ? yes(events) : no('w planie nie ma następnego bloku')
      const cost = startCost(state, next, at) ?? groupCost(ctx, state, next.id, at)
      // The first click ends the running block; what comes next waits for the second (spec „Dalej kończy wtedy …”).
      if (cost && !act.confirm) return events.length ? yes(events, cost) : no('koszt do potwierdzenia', cost)
      const after: TimerNow = { ...t, fg: null }
      return yes([...events, ...startEvents(ctx, state, after, next, at, cost != null)])
    }
    case 'extend': {
      if (!(act.minutes > 0 && act.minutes <= MAX_BLOCK_MIN)) return no('długość przedłużenia')
      // The shown block in front is no longer there (D621, T2869): another one – refused as moved on; none – that one is over.
      if (!act.block && act.shown !== undefined && (t.fg?.info.id ?? null) !== act.shown)
        return t.fg ? movedOn(t) : act.shown != null && state.facts.blocks.get(act.shown)?.endedAt == null ? no(SHOWN_PAUSED, null, 'moved') : no(ALREADY_OVER, null, 'alreadyOver')
      const target = act.block ? [t.fg, ...t.bg].find((x) => x?.info.id === act.block) ?? null : t.fg
      const ended = act.block ? state.facts.blocks.get(act.block) : null
      const addTo = (end: number) => (act.fromNow ? extendBy(end, m, act.minutes) : act.minutes)
      const asks = (cost: ActionCost, add: number) => no('koszt do potwierdzenia', act.fromNow ? { ...cost, add } : cost)
      if (!target) {
        // A fixed block ended by its plan may still be extended within 30 min of its planned end (D227).
        const info = act.block ? byId.get(act.block) : undefined
        if (info?.fixed && ended?.endedAt != null && ended.endId && (ended.endRule === 'plan' || ended.endRule === 'fixedNoReaction')) {
          const end = plannedEndOf(state, info, ended)
          if (m > end + FIXED_EXTEND_WINDOW_MIN) return no('po 30 min od planowanego końca blok stały się nie przedłuża')
          const add = addTo(end)
          const cost = workCost(state, info, Math.max(end, m), end + add, true)
          if (cost && !act.confirm) return asks(cost, add)
          return yes([
            { k: 'undo', at, target: ended.endId, reason: 'extend' },
            { k: 'block.extend', block: info.id, at, minutes: add }
          ])
        }
        return no('nie ma biegnącego bloku do przedłużenia')
      }
      const end = target.plannedEnd
      if (target.info.fixed && m > end + FIXED_EXTEND_WINDOW_MIN && !runsPastPlan(state, ctx.events, target)) return no('po 30 min od planowanego końca blok stały się nie przedłuża')
      const add = addTo(end)
      const cost = workCost(state, target.info, Math.max(end, m), end + add, true)
      if (cost && !act.confirm) return asks(cost, add)
      return yes([{ k: 'block.extend', block: target.info.id, at, minutes: add }])
    }
    case 'resize': {
      // D365: later is „Przedłuż” itself – the same cost, the same second click (up to the boundary none: at once), the same
      // event, a fixed block at most 30 min past its planned end; earlier moves the planned end back, never before now.
      // The end goes on the 5-min grid (index 0 is 04:00, a whole hour) and leaves the block at least 5 min long – the
      // window's rules, again here for a click from elsewhere; „before now” only by the minute, so a „Potwierdź” 10 s
      // after the drag still holds (T562). The end it already has writes nothing (a second „Potwierdź” finds it there).
      const target = [t.fg, ...t.bg].find((x) => x?.info.id === act.block) ?? null
      if (!target) return no('ten blok nie biegnie')
      if (!ownHourBlock(target.info)) return no('tego bloku nie zmienia się przeciągnięciem – „Przedłuż” w pasku')
      if (typeof act.to !== 'number' || !Number.isFinite(act.to)) return no('koniec bloku')
      const end = Math.round(idxOf(state.grid, act.to) / DRAG_STEP_MIN) * DRAG_STEP_MIN
      if (end < target.startedAt + MIN_BLOCK_MIN) return no(`najkrótszy blok to ${MIN_BLOCK_MIN} min`)
      const minutes = end - target.plannedEnd
      if (minutes > 0) return timerAction(ctx, state, { a: 'extend', block: target.info.id, minutes, ...(act.confirm ? { confirm: true } : {}) }, at)
      if (minutes === 0) return yes([])
      if (end < m) return no('koniec bloku przed teraz')
      if (-minutes > MAX_BLOCK_MIN) return no('długość skrócenia')
      return yes([{ k: 'block.shorten', block: target.info.id, at, minutes: -minutes }])
    }
    case 'workEnd': {
      const events: TimerDraft[] = []
      const fg = t.fg
      let end: number
      if (fg?.info.isWork) {
        end = endInstant(state, ctx.events, fg, at)
        events.push({ k: 'block.end', block: fg.info.id, at: end, done: isFixedLike(fg.info) ? null : true, rule: null, fin: true })
      } else {
        // Clicked when no work runs: it only confirms the earlier end – where the work stopped (`lastWorkStop`: a paused
        // block's too, which ends with the parking below; an end of the engine without a block).
        const last = lastWorkStop(state)
        end = last != null ? Math.min(at, atOf(state.grid, last)) : at
      }
      // The work of the parallel groups running ends with it (T1202, T1254) – done, as „Skończyłem”, whoever is in front (a meal
      // of the group, a request); a meal beside it goes on.
      for (const x of t.bg) if (x !== fg && x.fact.group != null && x.info.isWork && groupMate(x)) events.push({ k: 'block.end', block: x.info.id, at, done: true, rule: null })
      events.push({ k: 'work.end', at, end })
      // Blocks anchored to the one ending go with it – only a work block ends here (a meal in the foreground goes on).
      events.push(...workEndParking(state, fg?.info.isWork ? fg.info.id : null, at))
      return yes(events)
    }
    case 'finish': {
      // „Skończyłem: <nazwa>” (D666, D680) names its block – in front or behind –, an older click a session's; it ends now, done,
      // beginning and parking nothing (a fixed block past its window – in its window).
      const target = act.block ? [t.fg, ...t.bg].find((x) => x?.info.id === act.block) ?? null : t.fg?.info.rules.kind === 'session' ? t.fg : (t.bg.find((x) => x.info.rules.kind === 'session') ?? null)
      if (!target) {
        // The named block ended meanwhile, or waits paused (the bar, the panel or the menu showed it running): said as such.
        const f = act.block ? state.facts.blocks.get(act.block) : undefined
        if (f?.endedAt != null) return no(ALREADY_OVER, null, 'alreadyOver')
        if (f?.startedAt != null) return no(SHOWN_PAUSED, null, 'moved')
        return no('nie ma biegnącego bloku do zakończenia')
      }
      return yes([{ k: 'block.end', block: target.info.id, at: endInstant(state, ctx.events, target, at), done: isFixedLike(target.info) ? null : true, rule: target.info.rules.kind === 'session' ? 'finished' : 'endNow', fin: true }])
    }
    case 'finishAt': {
      // „Zakończ o…” (D700): the running block it names – in front or behind – ended at the hour chosen (never after now; a fixed block past its
      // window – in its window, as „Skończyłem”), done; nothing begins, nothing is parked, nothing moves (D706: the gap stays).
      const target = [t.fg, ...t.bg].find((x) => x?.info.id === act.block) ?? null
      if (!target) {
        const f = state.facts.blocks.get(act.block)
        if (f?.endedAt != null) return no(ALREADY_OVER, null, 'alreadyOver')
        if (f?.startedAt != null) return no(SHOWN_PAUSED, null, 'moved')
        return no('nie ma biegnącego bloku do zakończenia')
      }
      if (typeof act.to !== 'number' || !Number.isFinite(act.to)) return no('nieznana godzina końca')
      const to = Math.min(act.to, at)
      if (idxOf(state.grid, to) < target.startedAt) return no(END_AT_BEFORE_START)
      return yes([{ k: 'block.end', block: target.info.id, at: endInstant(state, ctx.events, target, to), done: isFixedLike(target.info) ? null : true, rule: END_AT_RULE, fin: true }])
    }
    case 'undoFinishAt': {
      // Its „Cofnij”: the end taken back – the block runs on from where it was – while nothing has begun since (as „Cofnij” of a removal).
      const f = state.facts.blocks.get(act.block)
      // The click's own end (`fin`) – one the correction of the hours gave since (`ranHours`) has its own „Cofnij”.
      const own = ctx.events.some((e) => e.id === f?.endId && (e as { fin?: unknown }).fin === true)
      if (!f || !own || f.endRule !== END_AT_RULE || f.endedAt == null) return no('ten blok nie skończył się przez „Zakończ o…”', null, 'clickGone')
      // Since the click (the log's order – the end's own instant lies in the past, before what ran meanwhile beside it).
      if (begunSinceEnd(ctx, state, f, true)) return no('tego już nie cofniesz – po zakończeniu zaczął się inny blok, prośba albo „Odcinam się”', null, 'clickGone')
      return yes([{ k: 'undo', at, target: f.endId, reason: 'user' }])
    }
    case 'unrun': {
      // D706: the run of a begun block (ended, or paused) off the day – every live event of it undone; one running now is not moved.
      const f = state.facts.blocks.get(act.block)
      if (!f || f.startedAt == null) return no(NOT_BEGUN, null, 'notBegun')
      if (isRunning(f)) return no(UNRUN_RUNNING, null, 'running')
      const ids = ctx.events.filter((e) => isKnown(e) && RUN_KINDS.has(e.k) && (e as { block?: unknown }).block === act.block && !state.facts.undone.has(e.id)).map((e) => e.id)
      return yes(ids.map((target) => ({ k: 'undo', at, target, reason: UNRUN_REASON })))
    }
    case 'rerun': {
      // Its „Cofnij”: the undos `unrun` wrote for this block undone (the run back as it was) – not once the block began again.
      if (state.facts.blocks.get(act.block)?.startedAt != null) return no(RERUN_BEGUN)
      const ofBlock = new Set(ctx.events.filter((e) => isKnown(e) && RUN_KINDS.has(e.k) && (e as { block?: unknown }).block === act.block).map((e) => e.id))
      const undos = ctx.events.filter((e) => isKnown(e) && e.k === 'undo' && e.reason === UNRUN_REASON && ofBlock.has(e.target) && !state.facts.undone.has(e.id))
      if (!undos.length) return no('nie ma przebiegu do przywrócenia')
      return yes(undos.map((u) => ({ k: 'undo', at, target: u.id, reason: 'user' })))
    }
    case 'cancel': {
      const info = byId.get(act.block)
      const f = state.facts.blocks.get(act.block)
      if (!info) return no('nie ma takiego bloku w planie dnia')
      // D1040 (T5942): a begun block on the list „Zaparkowane” – „Odwołaj” takes it off the list, its rest not done.
      if (parkedHow(f) === 'begun') return yes([{ k: 'block.cancel', block: info.id, at, rule: 'user' }])
      if (f?.startedAt != null) return no('ten blok już się zaczął')
      // After „Koniec pracy” that was only a break: cancelling the last fixed block of work left confirms the end, and
      // only then the flexible work is parked (D216).
      const lastEnd = state.facts.workEnds.at(-1)
      const after = lastEnd != null && info.fixed && isBoundaryWork(info) && !workSince(state.facts, lastEnd, setsWorkEnd(state))
      return yes([{ k: 'block.cancel', block: info.id, at, rule: 'user' }, ...(after ? workEndParking(state, null, at, info.id) : [])])
    }
    case 'park': {
      const info = byId.get(act.block)
      const f = state.facts.blocks.get(act.block)
      if (!info) return no('nie ma takiego bloku w planie dnia')
      if (parkedHow(f) != null) return no(PARKED_ALREADY, null, 'parked')
      if (f?.endedAt != null) return no(ALREADY_OVER)
      // A paused block parked – and, D682, a running one, in front or behind (it stops now): what ran of it stays (D1040: the block goes to the list
      // „Zaparkowane” with the rest of its length – its end by „Zaparkuj”, `PARK_LIST_FROM`; „Zacznij” goes on with it), beginning nothing. A fixed
      // block or a session is never parked running – „Skończyłem” ends it.
      if (f?.startedAt != null) return isRunning(f) && isFixedLike(info) ? no(PARK_FIXED) : yes([{ k: 'block.end', block: info.id, at, done: false, rule: 'park' }])
      return yes([{ k: 'block.park', block: info.id, at, rule: 'user' }])
    }
    case 'unpark': {
      // D1040 (T5941): back onto the axis from the list – not begun: as never parked (its hour – the day's file); begun: paused at the place dropped.
      const f = state.facts.blocks.get(act.block)
      const how = parkedHow(f)
      if (!how || !byId.has(act.block)) return no(NOT_PARKED, null, 'notParked')
      if (how === 'unstarted') return yes(liveParkIds(ctx.events, state.facts.undone, act.block).map((target) => ({ k: 'undo', at, target, reason: UNPARK_REASON })))
      const place = typeof act.place === 'number' && Number.isFinite(act.place) ? act.place : null
      return yes([
        { k: 'block.restart', block: act.block, at, confirmUntil: null },
        { k: 'block.pause', block: act.block, at, ...(place != null ? { place: Math.max(at, place) } : {}) }
      ])
    }
    case 'undoParked': {
      const r = parkedUndoEvents(state, ctx.events, Array.isArray(act.ids) ? act.ids.filter((x): x is string => typeof x === 'string') : [], at, ctx.restMoved)
      return typeof r === 'string' ? no(r, null, 'clickGone') : yes(r)
    }
    case 'confirm': {
      const tb = [t.fg, ...t.bg].find((x) => x?.info.id === act.block)
      if (!tb) return no('ten blok nie biegnie')
      return yes([{ k: 'block.confirm', block: tb.info.id, at }])
    }
    case 'undo': {
      const a = state.facts.autos.find((x) => x.id === act.target)
      if (!a) return no('tego działania nie ma już na liście')
      // The boundary's own approval: the boundary opens again for the plan or the ritual (and never approves itself a
      // second time that day); the approval leaves the list.
      if (a.k === 'boundary.approve') return yes([{ k: 'undo', at, target: a.id, reason: 'user' }, { k: 'boundary.undo', at }])
      // A request's end: the block it resumed waits again with it.
      const r = a.k === 'request.end' ? state.facts.requests.find((x) => x.id === a.request && x.endId === a.id) : undefined
      // A meal or a regeneration an answer to an absence made: its start and its end go back together (A1-09).
      let pair = a.rule === 'absenceMeal' || a.rule === 'absenceRegen' ? state.facts.autos.filter((x) => x.rule === a.rule && x.block === a.block && x.id !== a.id) : []
      // A block away from the computer begun by itself (D475): the automatic end of it goes back with its start (T1136) –
      // it never began.
      if (a.rule === 'awayStart' && a.k === 'block.start') {
        if (!awayStartUndoable(state, a)) return no('tego już nie cofniesz – blok zmienił się po starcie')
        pair = [...state.facts.autos.filter((x) => x.k === 'block.end' && x.block === a.block && state.facts.blocks.get(a.block!)?.endId === x.id), ...groupStartsWith(state, a)]
      }
      // An automatic end of a block away from the computer goes back with the blocks the app began after it before your return
      // (D555, T1970) – the block reopened never runs beside them.
      if (awayAutoEnd(state, a)) {
        // The caller's activity (this computer's own observation too); without it – from the day's log alone.
        const chained = awayEndUndo(ctx, state, activity ?? activityOf(ctx.events, state.grid.start, at), a, (idx) => settingsAtMinute(ctx.snapshot, state.facts, idx).settings.awayChain)
        if (chained == null) return no('tego już nie cofniesz – po tym końcu kolejny blok zmienił się albo biegło coś innego')
        pair = [...pair, ...chained]
      }
      // A chain at the computer (T2498): the end and the next start go back together while the next one runs as it began.
      const desk = deskChainPair(state, a)
      if (desk) {
        if (!desk.alive) return no(DESK_CHAIN_GONE)
        pair = state.facts.autos.filter((x) => desk.ids.includes(x.id) && x.id !== a.id)
      }
      // A regeneration at the computer ended by its plan (D667): not once something else took the front after it.
      if (!regenPlanUndoable(state, a)) return no(REGEN_PLAN_GONE)
      // A fixed start's pause and that start go back together, either way, while the fixed block runs and the flexible one
      // stands in that pause (the flexible block goes on as before, the fixed one stays unstarted – it can be started by
      // hand); afterwards the two are only information (D350).
      const fixedPair = fixedStartPair(state, a)
      if (fixedPair) {
        if (!fixedPair.alive) return no('tego już nie cofniesz – blok stały ruszył dalej według planu')
        pair = state.facts.autos.filter((x) => fixedPair.ids.includes(x.id) && x.id !== a.id)
      }
      // A fixed block that began its group (T1255): the rest of the group begun with it goes back too.
      const fixedLead = a.rule === 'fixedStart' && a.k === 'block.start' ? a : fixedPair ? state.facts.autos.find((x) => fixedPair.ids.includes(x.id) && x.k === 'block.start') : undefined
      if (fixedLead) pair = [...pair, ...groupStartsWith(state, fixedLead)]
      // One block of a group begun with it (T1256): its automatic end goes back with its start – while only the app ran it.
      if ((a.rule === 'groupStart' || a.rule === BESIDE_START_RULE) && a.k === 'block.start' && a.block) {
        if (!untouched(state, a.block)) return no('tego już nie cofniesz – blok zmienił się po starcie')
        const end = state.facts.blocks.get(a.block)?.endId
        pair = state.facts.autos.filter((x) => x.id === end)
      }
      // D1041 (T5997): a flexible block begun by itself – while only the app ran it: its automatic end and the rest of its group begun with it go back too
      // (it never began; its start by itself does not come back that day – the id holds its planned start).
      if (a.rule === SELF_START_RULE && a.k === 'block.start' && a.block) {
        if (!untouched(state, a.block)) return no('tego już nie cofniesz – blok zmienił się po starcie')
        const end = state.facts.blocks.get(a.block)?.endId
        pair = [...state.facts.autos.filter((x) => x.id === end), ...groupStartsWith(state, a)]
      }
      return yes([a, ...pair, ...(r ? resumedWith(state.facts, r) : [])].map((x) => ({ k: 'undo', at, target: x.id, reason: 'user' })))
    }
    case 'undoApproval': {
      // The boundary opens again from now on: the approvals stay written, so the minutes before keep the boundary they
      // had (the past of the day never changes); after it the proposal decides and the day never approves itself again
      // (A6-11 review). An approval in force is needed – the button is shown only then.
      if (state.boundary.approved == null) return no('granica nie jest zatwierdzona', null, 'clickGone')
      return yes([{ k: 'boundary.undo', at }])
    }
    case 'cutOff': {
      if (state.facts.disconnect.some((d) => d.to === OPEN)) return no('„Odcinam się” już trwa')
      // A flexible block in the foreground pauses (after „Wracam” it waits as „Wznów · Zaparkuj”); a running block waiting
      // for „Zacznij” (a session) ends at the click (D206). Nothing is parked.
      const events: TimerDraft[] = [{ k: 'disconnect.start', at }]
      for (const tb of [t.fg, ...t.bg]) {
        if (!tb) continue
        if (tb.info.waits) events.push({ k: 'block.end', block: tb.info.id, at, done: null, rule: 'disconnect', autoRule: 'disconnect' })
        else if (tb === t.fg && !isFixedLike(tb.info)) events.push({ k: 'block.pause', block: tb.info.id, at, autoRule: 'disconnect' })
        // The parallel groups running pause with it, whoever is in front (T1203, T1254).
        else if (tb.fact.group != null && groupMate(tb)) events.push({ k: 'block.pause', block: tb.info.id, at, autoRule: 'disconnect' })
      }
      return yes(events)
    }
    case 'back':
      if (!state.facts.disconnect.some((d) => d.to === OPEN)) return no('„Odcinam się” nie trwa')
      return yes([{ k: 'disconnect.end', at }])
    case 'fewer':
      return yes([{ k: 'fewer.start', at }])
    case 'better':
      return yes([{ k: 'fewer.end', at }])
    case 'drink':
      return yes([{ k: 'water.drink', at }])
    case 'workedUntil': {
      // The time to explain as the bar shows it now (a stale click finds nothing): „praca” to now while it goes on, to its
      // end after „Koniec pracy” – and the end of work then; after a passive block counted as a project „projekt”, the
      // end of work stays the block's (D254, as the ritual's „Projekt do …”).
      const x = state.explains.find((e) => e.id === act.explain && !laterWork(state, e.from))
      const until = x ? workedUntilOf(x, m) : null
      if (!x || until == null) return no('nie ma czasu do wyjaśnienia po bloku pracy')
      const ms = x.to === OPEN ? at : atOf(state.grid, until)
      if (x.asProject) return yes([{ k: 'question.answer', at, question: x.id, answer: 'project', value: ms }, { k: 'work.end', at, end: atOf(state.grid, x.blockEnd) }])
      return yes([{ k: 'question.answer', at, question: x.id, answer: 'work', value: ms }, { k: 'work.end', at, end: ms }])
    }
    case 'mark':
      if (state.facts.answers.has(act.question)) return no('już odpowiedziane', null, 'answered')
      return yes([{ k: 'question.answer', at, question: act.question, answer: act.answer, value: null }])
    case 'unmark': {
      const answer = state.facts.answers.get(act.question)
      if (!answer) return no('nie ma tej odpowiedzi')
      return yes([{ k: 'undo', at, target: answer.id, reason: 'answer' }])
    }
    case 'routineDone': {
      // The bar and „Dziś” save one state (D328): the first save closes both, a second one finds it saved.
      const routine = ctx.plan.find((p) => p.id === act.block)?.routine
      if (!routine) return no('ten blok nie ma rutyny', null, 'noRoutine')
      if (state.facts.routines.has(act.block)) return no('ta rutyna jest już zapisana', null, 'routineSaved')
      if (!ROUTINE_VERSIONS.includes(act.version)) return no('nieznana wersja rutyny')
      const steps = [...new Set(Array.isArray(act.steps) ? act.steps : [])].filter((s) => typeof s === 'string' && s.length > 0)
      if (!steps.length) return no('zaznacz co najmniej jeden krok')
      return yes([{ k: 'routine.done', dom: 'meta', at, block: act.block, routine, version: act.version, steps }])
    }
    case 'routineUndo': {
      const done = state.facts.routines.get(act.block)
      if (!done) return no('ta rutyna nie jest zapisana')
      return yes([{ k: 'undo', at, target: done.id, reason: 'user' }])
    }
    case 'removeBegun': {
      const f = state.facts.blocks.get(act.block)
      if (!f || f.startedAt == null) return no(NOT_BEGUN, null, 'notBegun')
      if (f.endedAt != null) return no(ALREADY_OVER, null, 'alreadyOver')
      // Ended as „Dalej” and „Skończyłem” end it (a fixed block past its window ends in its window); not done, and no
      // continuation for the ritual: the run so far stays in the day outside the plan.
      const running = [t.fg, ...t.bg, ...t.paused].find((x) => x?.info.id === act.block)
      return yes([{ k: 'block.end', block: act.block, at: running ? endInstant(state, ctx.events, running, at) : at, done: false, rule: REMOVED_RULE }])
    }
    case 'undoRemove': {
      const f = state.facts.blocks.get(act.block)
      if (!f?.endId || f.endRule !== REMOVED_RULE || f.endedAt == null) return no('tego bloku nie zdjęto z planu')
      // Only while nothing has begun since the removal itself (its place among the events, not minutes – as G1): another
      // block, a request or „Odcinam się” – the block would run beside it.
      if (begunSinceEnd(ctx, state, f)) return no('tego już nie cofniesz – po usunięciu zaczął się inny blok, prośba albo „Odcinam się”')
      return yes([{ k: 'undo', at, target: f.endId, reason: 'user' }])
    }
    case 'stepsFinish': {
      // D474: the last step ticked off ends the block now, done – a block that runs (in the foreground or the background) or
      // waits paused; ended as „Skończyłem” ends it (a fixed block past its window – in its window). One not begun: nothing.
      const f = state.facts.blocks.get(act.block)
      if (!f || f.startedAt == null) return no(NOT_BEGUN, null, 'notBegun')
      if (f.endedAt != null) return no(ALREADY_OVER, null, 'alreadyOver')
      const open = [t.fg, ...t.bg, ...t.paused].find((x) => x?.info.id === act.block)
      if (!open) return no('ten blok nie biegnie', null, 'notRunning')
      return yes([{ k: 'block.end', block: act.block, at: endInstant(state, ctx.events, open, at), done: isFixedLike(open.info) ? null : true, rule: STEPS_RULE, fin: true }])
    }
    case 'undoStepsFinish': {
      // Its „Cofnij” (T1105): the end taken back – the block runs on – while nothing has begun since (as „Cofnij” of a removal).
      const f = state.facts.blocks.get(act.block)
      if (!f?.endId || f.endRule !== STEPS_RULE || f.endedAt == null) return no('ten blok nie skończył się odhaczeniem kroków')
      if (begunSinceEnd(ctx, state, f)) return no('tego już nie cofniesz – po zakończeniu zaczął się inny blok, prośba albo „Odcinam się”')
      return yes([{ k: 'undo', at, target: f.endId, reason: 'user' }])
    }
    case 'undoClick': {
      const r = clickUndoEvents(state, ctx.events, Array.isArray(act.ids) ? act.ids.filter((x): x is string => typeof x === 'string') : [], at, undefined, ctx.restMoved)
      return typeof r === 'string' ? no(r, null, 'clickGone') : yes(r)
    }
    case 'restart': {
      const info = byId.get(act.block)
      const f = state.facts.blocks.get(act.block)
      if (!info || !f || f.endedAt == null) return no('ten blok się nie skończył')
      const span = plannedSpan(info, byId)
      if (!info.waits || !span || m >= span.end) return no('po planowanym końcu blok nie zaczyna się jeszcze raz')
      // Like a start: a flexible block in the foreground pauses, a fixed one goes on in the background.
      const events: TimerDraft[] = []
      if (t.fg && !info.bg) events.push(isFixedLike(t.fg.info) || t.fg.info.protectedLife ? { k: 'block.fg', block: t.fg.info.id, at, bg: true } : { k: 'block.pause', block: t.fg.info.id, at })
      events.push({ k: 'block.restart', block: info.id, at })
      return yes(events)
    }
  }
}

/**
 * „Koniec pracy” parks the rest of the day's flexible work blocks and the blocks anchored to the one it ends – but not
 * blocks of „po końcu pracy jak projekt” (D195), and nothing while a fixed work block is left in the plan (D216). A paused work block ends there, not done,
 * as „Zaparkuj” ends it – D1048: by these rules it goes to the list „Zaparkowane” with its rest (`parkedBegun` of `rule: 'workEnd'`).
 */
export function workEndParking(state: DayState, ending: string | null, at: number, cancelling: string | null = null): TimerDraft[] {
  if (fixedWorkLeft(state, cancelling)) return []
  const scope = workEndScope(state, cancelling)
  const out: TimerDraft[] = []
  for (const b of state.blocks) {
    if (b.id === ending) continue
    if (pausedWork(state, b)) {
      out.push(pausedWorkEnd(b, at))
      continue
    }
    if (b.fixed || b.waits || b.rules.afterWorkAsProject || !scope.open(b)) continue
    // T3379: the regeneration put in after the ending block (`restAfter`) is no work – it stays (as a buffer did, T2462).
    const anchoredToEnding = ending != null && b.anchor === ending && !b.restAfter
    if ((isBoundaryWork(b) && scope.before(b)) || anchoredToEnding) out.push({ k: 'block.park', block: b.id, at, rule: 'workEnd', autoRule: 'workEnd' })
  }
  return out
}

/**
 * What „Koniec pracy” parks: blocks open in the plan (not begun, parked or cancelled; `cancelling` – a block cancelled
 * with these events) with a place in the forecast or the plan.
 */
function workEndScope(state: DayState, cancelling: string | null): { open: (b: BlockInfo) => boolean; before: (b: BlockInfo) => boolean } {
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const open = (b: BlockInfo) => {
    const f = state.facts.blocks.get(b.id)
    return b.inPlan && b.id !== cancelling && (!f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null))
  }
  const placed = new Map(state.forecast.map((p) => [p.block.id, p]))
  const before = (b: BlockInfo) => {
    const p = placed.get(b.id)
    const span = plannedSpan(b, byId)
    const from = p?.from ?? span?.start ?? null
    return from != null
  }
  return { open, before }
}

/**
 * A paused flexible work block – begun, not ended, not running (paused by you, „Odcinam się”, a request – a conscious
 * „Koniec pracy” in a request ends the block it interrupted, as in 1.0.0), not one of „po końcu pracy jak projekt”
 * (D195): what „Koniec pracy” ends (T514) and the close of the day.
 */
function pausedWork(state: DayState, b: BlockInfo): boolean {
  if (b.fixed || b.waits || b.rules.afterWorkAsProject || !isBoundaryWork(b)) return false
  const f = state.facts.blocks.get(b.id)
  return f?.startedAt != null && f.endedAt == null && !isRunning(f)
}

const pausedWorkEnd = (b: BlockInfo, at: number): TimerDraft => ({ k: 'block.end', block: b.id, at, done: false, rule: 'workEnd', autoRule: 'workEnd' })

/**
 * The close of the day (the ritual, „Jak zapisano”, G1) ends the paused work blocks as „Tak” on „Koniec pracy?” does
 * (`pausedWork`, not done, rule `workEnd` with „Cofnij”) – never while a request holds work (it writes nothing then). D1048: such an end parks the block
 * (the list „Zaparkowane”, carried at 04:00).
 */
export function closePausedEnds(state: DayState, at: number): TimerDraft[] {
  return state.blocks.filter((b) => pausedWork(state, b)).map((b) => pausedWorkEnd(b, at))
}
