/**
 * The widget's view from the engine (spec „Widget”, „Cisza”, „Odcinam się”, „Woda”, D232, D240): what the bar at the top
 * of the main window, the icon's panel and the desktop bar show, and the icon's colour, dot and drop – one pure function
 * of the day, the activity of the computers and this computer's settings, so every window shows the same.
 *
 * The colour is the class of the block in the foreground (the reserve's when a pool is at the reserve), warmer 15 min
 * before the end of the block or the start of a fixed block, a step darker at 5 and at 0 min (D225). The dot lights only
 * for what stands without your click; the drop is the water. „Odcinam się” hides the widget (a grey icon, the panel only
 * with its line); the quiet modes make the bar compact; the night's quiet leaves only the time, the running block and „Prośba ▸”.
 */
import { questionsOf, selfStartNotices, type Question, chainOn } from './engine/auto'
import { SELF_START_SKIP, selfStartLineId } from './engine/selfRun'
import type { Activity } from './engine/activity'
import { plannedSpan, type BlockInfo } from './engine/blocks'
import { answered, contactEnded, regenAhead, waterDue, workRunStart, type CareSettings } from './engine/care'
import { FELT_COSTS, type AnyEvent, type FeltCost } from './model/events'
import type { DayContext, DayState } from './engine/day'
import { overrunOn } from './engine/groupEdit'
import { LATE_FROM_MIN, overrunAction, overrunText as overlapLineText } from './engine/rigid'
import { energyNow, type Descent, type EnergyState } from './engine/energy'
import { reserveMessageId } from './engine/game'
import { hardEndCurrent, type HardEndNow } from './engine/hardEnd'
import { suggestRegen } from './engine/reserve'
import { POOLS, REGEN_CATEGORY, type Pool } from './model/categories'
import { NO_PERSON_WORD } from './model/rd'
import { isRunningRequest, lastRunEnd, OPEN, ranMinutes, pausedPlaceOf, workSince, type AutoAction, type BlockFact, type RequestFact } from './engine/facts'
import { atOf, type Grid } from './engine/grid'
import { ritualDue } from './engine/ritual'
import { checkinAcceptedStands, reminderWords, remindersDue } from './engine/reminders'
import { CHECKIN_ACCEPTED_TEXT, CHECKIN_CHANGE_LABEL, checkinAcceptedLineId, checkinActions } from './engine/checkin'
import { ROUTINE_LINE_MIN, routinesDue } from './engine/routineCheck'
import { TASK_ANSWERS, TASK_LINE_MIN, taskLineText, taskQuestions } from './engine/cases'
import { logicalDayOf } from './time/day'
import { frontableBehind, modesOf, pausableFront, type ModePrefs, type Modes } from './engine/modes'
import { awayEndUndo, awayStartUndoable, deskChainPair, endsAtOf, fixedStartPair, heldByRequests, laterWork, plannedEndOf, regenPlanUndoable, runningOfGroup, setsWorkEnd, timerNow, workEndOpen, type TimerBlock, type TimerNow } from './engine/timer'
import { workedUntilOf } from './engine/explain'
import { namedById, type NamedBlock } from './blockName'
import { namingOf } from './engine/context'
import type { DayFile, PlanBlock } from './model/plan'
import { shownSteps } from './model/routineSteps'
import type { RequestRecord } from './model/requests'
import type { Routine } from './model/routines'
import type { AllDayEvent } from './model/allDay'
import { ENGINE_TONE_SET, iconColor, toneColor, type Tone, type WarnStep } from './theme'
import { firstOpen } from './model/steps'
import { barCostOf } from './engine/costChange'
import { wideCostWarning } from './model/blockCosts'
import { feltAskedAt, feltAskFact, feltEndAt } from './engine/feltAsk'
import { feltLearns, type FeltHistory } from './engine/feltLearn'
import { blockFeltDefault, feltCategoryOf, ownFelts } from './engine/felt'
import { barAllDay, EXTEND_LABEL, FELT_LINE_MS, FELT_SKIP_LABEL, FELT_TEXT, feltAskText, feltChosenAria, finishedLineText, nextLabel, NO_VARIANTS, type BarAction, type BarCost, type BarLine, type BarPaused, type BarPending, type BarRoutine, type BarSteps, type FeltBack, type RunningRequest, type WidgetView } from './widget'

const MIN = 60_000

/** D668: the block in front this long past its planned end (its countdown's 0:00, `endsAt`) has the quiet line of `overrunText`. */
export const OVERRUN_LINE_MIN = 15
/** The words of that line (D668): „<nazwa> trwa dłużej niż plan” – no button of its own, the row's „Skończyłem: <nazwa>” ends it (D681). */
export const overrunText = (name: string): string => `${name} trwa dłużej niż plan`
/** D1046: the bar's line of a start by itself within 5 min, and the same once „Nie zaczynaj” took it off. */
export const selfStartText = (name: string, clock: string): string => `${name} – zacznie się sam o ${clock}`
export const selfStartSkippedText = (name: string, clock: string): string => `${name} – nie zacznie się sam o ${clock}`

export interface EngineInput {
  ctx: DayContext
  state: DayState
  /** The day's energy as counted (`computeEnergy`): the descents (their minutes and the lines' ids – as the leader and the game count them). */
  energy: EnergyState | null
  /**
   * Today's energy from now on (D688 – `energyNow` of `energy`): the colour of the reserve and whether a descent's line stands (`reserveDescents`).
   * Absent – counted here from `energy`.
   */
  drawn?: EnergyState | null
  activity: Activity
  now: number
  /** A block's name (its routine, its requests' people, its variant or category – never an id; shared/blockName.ts). */
  name: (b: NamedBlock) => string
  care: CareSettings
  modePrefs: ModePrefs
  /** The timer and the modes of this very state, when the caller has counted them already (once per refresh). */
  timer?: TimerNow
  modes?: Modes
  /** `hardEndCurrent` of this state, when the caller has counted it already (null: not current). */
  hardEnd?: HardEndNow | null
  pending: BarPending | null
  /** This computer (the recording computer of a lecture plays no sound and shows no notification then). */
  computer?: string
  /**
   * Whether this computer is the one at which you are at a regeneration's zero – it writes the end itself (R1, T3290, T3292 –
   * `DataFolder.regenPresent`): its bar asks no „Dalej?” while it may; left out – „Dalej?” from the zero.
   */
  writerPresent?: (zero: number) => boolean
  /** „Prośba ▸”: the 3 people asked most often (D311). */
  people?: Array<{ id: string; name: string }>
  /** A person's name by id (null: „osoba: ?”). */
  person?: (id: string | null) => string
  /** A request still running from the day before (through 04:00, D312): its line, its day for „Koniec”. */
  carried?: RunningRequest | null
  /** The first day of the ritual (D320): from it the bar has „Rytuał” after the end of work. */
  ritualFrom?: string | null
  /** The routines (D328): a routine of a block begun today and not ticked off has its line; D473 – its steps on the step line. */
  routines?: readonly Routine[]
  /** „Rutyny” are put away (D1130): no line of a routine, no step of one – the block's own steps beside them (`shownSteps`) stay. */
  noRoutines?: boolean
  /** „Ocena puli” is put away (D1130): „⋯” has no button of it. */
  noAssess?: boolean
  /** The day's file (D473): the routine's list it keeps for a block and the ticks of its steps (none – the routine as it is). */
  dayFile?: DayFile | null
  /** The records of „Sprawy” (D384): a task whose block ended asks „Zadanie zrobione?”. */
  cases?: readonly RequestRecord[]
  /** The all-day events (D405): today's are the label at the left of the desktop bar (read only, never an input of the day). */
  allDay?: readonly AllDayEvent[]
  /**
   * The names of the folder's computers with a version before `WIDE_COST_FROM` (`olderComputers` – the computers the window's view has):
   * „Koszt ▸” warns under a cost past ±5 as the tile's window does (D568).
   */
  olderComputers?: readonly string[]
  /**
   * Ocena z biegu (D911) – the main process's memory of this bar (`FeltMemory`, T5061, T5066), keys `<dzień>:<blok>`: `skipped` – the questions its
   * „×” put away; `passed` – the questions it showed that the end of a later block took the place of (never back); `again` – the question „Zmień” of
   * an answer asks again on this computer although the log rates the block; `back` – the question „Zmień” or „Oceń jednak” brought back and when (its
   * 10 min count from that click, D930).
   */
  felt?: { skipped?: ReadonlySet<string>; passed?: ReadonlySet<string>; again?: string | null; back?: FeltBack | null }
  /**
   * The day before today's bar (T5067): its context and state when a block of it may have ended after 04:00 – a block through 04:00 is asked of on
   * today's bar while nothing of today ended later. Null or none – not asked of.
   */
  feltBefore?: { ctx: DayContext; state: DayState } | null
  /**
   * D1071: the categories' answers given by a click in the 28 days before today (`folder.widgetModel().feltHistory`) – a category stable there (and in
   * the days counted here) is not asked of. Null or none – every category is asked of, as before.
   */
  feltHistory?: FeltHistory | null
  /**
   * D1069 (D571): last night was short (`shortNightOf` of the day before – the main process counts it while the check-in's line stands): the card
   * shows the questions with „tak” beforehand, so the bar's „Jak się czujesz?” has only „pytania ▸”. Absent – not short.
   */
  shortNight?: boolean
}

/**
 * The answers of „Jak poszło?” (D911) – the action ids of its line – and its „×”. The one that counts now looks chosen (D928, T5172, T5173; no word
 * beside it on the bar): the block's own rating (`own` – „Zmień” asks again; read „lżej (wybrane)”), else the default `fallback` (read „jak zwykle
 * (domyślnie)”; null – none chosen, T5175).
 */
function feltActions(own: FeltCost | null, fallback: FeltCost | null): BarAction[] {
  const pick = own ?? fallback
  return [
    ...FELT_COSTS.map((k): BarAction => (k === pick ? { id: k, label: FELT_TEXT[k], chosen: own ? 'own' : 'default', aria: feltChosenAria(k, !own) } : { id: k, label: FELT_TEXT[k] })),
    { id: 'skip', label: '×', aria: FELT_SKIP_LABEL }
  ]
}

/**
 * „Jak poszło: <nazwa>?” (D911, T5060–T5068): one quiet line (no dot, no sound) of the block rated on the run that ended last (`feltAskFact`) – of the
 * bar's day, or on today's bar of the day before's block ended after 04:00 (`feltBefore`, T5067; the later end wins, a tie – today's) – while the log of
 * its day has no rating of it (a rating taken off – none either: it never comes back to the bar), unless „Zmień” asks again; not after this bar's „×”,
 * nor once the end of a later block took its place on this bar (`passed`, T5066). D930 (T5170): without a click it stands `FELT_LINE_MS` from its
 * block's end (`feltAskedAt`; brought back by „Zmień” / „Oceń jednak” – from that click, `back`), then it is gone for good – an older block's question
 * never comes in its place. D1071: only of a category still learning (`feltLearns`); D1072: never in „mniej pytań” (`fewer`). Both but for a question this
 * bar brought back by your click („Zmień”, „Oceń jednak” – `again`, `back`). The energy module on, the block's day neither closed nor frozen; the caller
 * cuts off the night and „Odcinam się”.
 */
function feltLines(i: EngineInput, fewer = false): BarLine[] {
  if (!i.energy?.enabled) return []
  const asked = feltAsked(i)
  if (!asked) return []
  const key = asked.key
  const rated = ownFelts(asked.ctx.events).get(asked.id)
  if (i.felt?.skipped?.has(key) || i.felt?.passed?.has(key) || (rated && i.felt?.again !== key)) return []
  if (i.now >= feltSince(feltAskedAt(asked.state, asked.fact), key, i.felt?.back) + FELT_LINE_MS) return []
  // D1072 (T6141), D1071 (T6132): the bar asks nothing in „mniej pytań” nor of a stable category (enough answers given by a click, the last „jak zwykle”)
  // – the close writes the default; never another block's question in its place (D911 – the last ended is the one asked of).
  const yours = i.felt?.again === key || i.felt?.back?.key === key
  if (!yours && fewer) return []
  const live = i.feltBefore ? [{ ctx: i.ctx, state: i.state }, i.feltBefore] : [{ ctx: i.ctx, state: i.state }]
  if (!yours && !feltLearns(i.feltHistory, feltCategoryOf(asked.state, asked.fact) ?? '', live)) return []
  const named = namedById(asked.id, namingOf(asked.ctx, asked.state.facts))
  // D928 (T5173): the answer that counts looks chosen – its own rating (asked again by „Zmień”), else the default – the block's panel's rule
  // (`blockFeltDefault`, T5152: its category's answer of before 1.52 ?? the day's ?? „jak zwykle”; T5175 – the line stands only on a day not closed).
  const mine = rated?.feel ?? null
  return [{ id: `felt:${key}`, text: feltAskText(named ? i.name(named) : 'blok'), actions: feltActions(mine, mine ?? blockFeltDefault(asked.ctx.events, feltCategoryOf(asked.state, asked.fact), asked.state.facts.closed != null)), dot: false }]
}

/**
 * T6135: the block the bar asks „Jak poszło?” of now (`feltAsked`) – its key (`<dzień>:<blok>`) and its end (`endAt`, ms: `feltEndAt`, the order the
 * choice goes by) – whether a question of it stands or not (rated, skipped, „mniej pytań”, a stable category); the energy module off – null. The main
 * process notes it (`FeltMemory.saw` / `chose`): a choice going ahead takes the place of the question shown before (T5066). The caller cuts off the
 * night and „Odcinam się”, as for the line.
 */
export function feltChoice(i: Pick<EngineInput, 'energy' | 'ctx' | 'state' | 'feltBefore'>): { key: string; endAt: number } | null {
  if (!i.energy?.enabled) return null
  const asked = feltAsked(i)
  return asked ? { key: asked.key, endAt: feltEndAt(asked.state, asked.fact) } : null
}

/**
 * The block the bar asks „Jak poszło?” of now (D911, T5067): the last ended of the bar's day rated on the run (`feltAskFact`), or on today's bar the day
 * before's ended after 04:00 when later (a tie – today's); neither day closed nor frozen. `key` – `<dzień>:<blok>`, the id of its line without the kind.
 * Null – none.
 */
function feltAsked(i: Pick<EngineInput, 'ctx' | 'state' | 'feltBefore'>): { ctx: DayContext; state: DayState; fact: BlockFact; id: string; key: string } | null {
  const open = (s: DayState) => !s.facts.closed && !s.facts.frozen
  const own = open(i.state) ? feltAskFact(i.state) : null
  const b = i.feltBefore && open(i.feltBefore.state) ? feltAskFact(i.feltBefore.state, i.state.grid.start) : null
  const asked = b && (!own || feltEndAt(i.feltBefore!.state, b) > feltEndAt(i.state, own)) ? { ...i.feltBefore!, fact: b, id: b.id } : own ? { ctx: i.ctx, state: i.state, fact: own, id: own.id } : null
  return asked ? { ...asked, key: `${asked.state.grid.date}:${asked.id}` } : null
}

/** D930: what the 10 min of the question `key` count from – its block's end (`asked`), or the later click of this bar that brought it back (`back`). */
const feltSince = (asked: number, key: string, back: FeltBack | null | undefined): number => (back?.key === key ? Math.max(asked, back.at) : asked)

/** A request without a person (spec „osoba: ?”). */
const NO_PERSON = NO_PERSON_WORD

/** A request running now as the bar shows it (D312): its line and the day its „Koniec” goes to. */
export function runningRequestOf(r: RequestFact, grid: Grid, person: (id: string | null) => string): RunningRequest {
  return { id: r.id, day: grid.date, mode: r.mode === 'urgent' ? 'urgent' : 'now', person: person(r.person), from: atOf(grid, r.from), estimateMin: r.estimateMin }
}

const CLASS_TONE: Record<string, Tone> = { work: 'praca', life: 'zycie', free: 'wolne' }
const CLASS_NAME: Record<string, string> = { work: 'praca', life: 'życie i opieka', free: 'wolne' }
/** Automatic actions that are information only (spec: no „Cofnij”). */
const INFO_RULES = new Set(['disconnect04', 'groupFront'])

const clockOf = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

/** What an automatic action did, in words („Zajęcia zdalne zaczęte o 09:00 (blok stały według planu)”). */
export function autoText(a: AutoAction, blockName: string, clock: string): string {
  // A request's end names the request (it has no block).
  const name = a.k === 'request.end' ? 'Prośba' : blockName
  switch (a.rule) {
    case 'fixedStart':
      return a.k === 'block.pause'
        ? `${name} – pauza o ${clock} (blok stały według planu)`
        : a.k === 'block.fg'
          ? `${name} w tle od ${clock} (obok bloku stałego)`
          : `${name} zaczęty o ${clock} (blok stały według planu)`
    // D701: a flexible block beside a fixed one, at its planned end.
    case 'fixedBeside':
      return `${name} skończony o ${clock} (według planu, w tle obok bloku stałego)`
    case 'awayStart':
      return `${name} zaczęty o ${clock} (bez komputera, według planu)`
    case 'awayPlan':
      return `${name} skończony o ${clock} (według planu)`
    case 'awayChain':
      return `${name} skończony o ${clock} (według planu, jednym ciągiem)`
    // „Jednym ciągiem” at the computer (D570, D620): the end by the plan and the next start, each with „Cofnij” of both.
    case 'deskChain':
      return a.k === 'block.start' ? `${name} zaczęty o ${clock} (jednym ciągiem przy komputerze)` : `${name} skończony o ${clock} (według planu, jednym ciągiem przy komputerze)`
    case 'groupStart':
      return `${name} zaczęty o ${clock} (razem z grupą)`
    // D970: a block beside a running group with a start of its own, at its hour.
    case 'besideStart':
      return `${name} zaczęty o ${clock} (w grupie, o swojej godzinie)`
    // A buffer of decompression (D403, T2456): after its block, for its length.
    case 'decompress':
      return a.k === 'block.start' ? `${name} od ${clock} (po końcu bloku)` : `${name} skończona o ${clock} (po swojej długości)`
    case 'groupFront':
      return `${name} na pierwszym planie od ${clock} (po końcu bloku z grupy)`
    case 'groupPlan':
      return `${name} skończony o ${clock} (według planu, w tle grupy)`
    // D1083, D1045: a flexible block set „Zaczyna i kończy się sam”, at its hour – in front, or beside the block in front (behind); its group's with it.
    case 'autoStart':
      return `${name} zaczęty o ${clock} (sam, według planu)`
    // D1083: a flexible block set „Zaczyna i kończy się sam”, at its planned end.
    case 'autoEnd':
      return `${name} skończony o ${clock} (sam, według planu)`
    // A regeneration at the computer at its planned end (D667): the words of the bar's „Skończono: <nazwa> · Cofnij” (D666).
    case 'regenPlan':
      return finishedLineText(name)
    case 'plan':
      return `${name} skończony o ${clock} (według planu)`
    case 'fixedNoReaction':
      return `${name} skończony o ${clock} (10 min po końcu bez reakcji)`
    case 'lastInput':
      return `${name} skończona o ${clock} (ostatnie wejście, 30 min bez obecności)`
    case 'twoQuestions':
      return `${name} skończony o ${clock} (dwa pytania bez odpowiedzi)`
    case 'idle':
      return `${name} skończony o ${clock} (próg bezczynności)`
    case 'firstUse':
      return `${name} do ${clock} (pierwsze użycie komputera)`
    case 'limit':
      return `${name} do ${clock} (najdłuższy czas bez odpowiedzi)`
    case 'bedtime':
      return `${name} do ${clock} (pora snu bez użycia komputera)`
    case 'absence':
      return a.k === 'block.end' ? `${name} skończony o ${clock} (w chwili odejścia)` : a.k === 'block.pause' ? `${name}: nieobecność od ${clock} odliczona` : `${name}: powrót o ${clock}`
    case 'shutdown':
      return `${name} skończony o ${clock} (zamknięcie aplikacji)`
    case 'absenceMeal':
      return `${name} zjedzony do ${clock} (nieobecność)`
    case 'absenceRegen':
      return `${name} do ${clock} (nieobecność jako regeneracja)`
    case 'workEnd':
      return `${name} zaparkowany („Koniec pracy”)`
    case 'disconnect':
      return a.k === 'block.pause' ? `${name} – pauza („Odcinam się” o ${clock})` : `${name} skończony („Odcinam się” o ${clock})`
    case 'disconnect04':
      return `„Odcinam się” skończone o ${clock} (nowy dzień)`
    case 'boundary':
      return `granica zatwierdzona sama o ${clock} (start pierwszego bloku pracy)`
    case 'requestResume':
      return a.k === 'block.fg' ? `${name} znów na pierwszym planie o ${clock} (po prośbie)` : `${name} wznowiony o ${clock} (po prośbie)`
    default:
      return `${name}: ${a.rule} o ${clock}`
  }
}

/**
 * The instants the warning steps count to (ms): the end of the block in the foreground – `endsAt`, the instant its
 * countdown reaches 0:00 (E4a.1) – and the starts of fixed blocks still ahead. `warnOf`, and the main process counts the
 * view again at each step (`stepDelay`). `byId` – the day's blocks by id, when the caller has them.
 */
export function warnDeadlines(state: DayState, endsAt: number | null, now: number, byId: Map<string, BlockInfo> = new Map(state.blocks.map((b) => [b.id, b]))): number[] {
  const deadlines: number[] = []
  if (endsAt != null) deadlines.push(endsAt)
  for (const b of state.blocks) {
    if (!(b.fixed || b.waits) || !b.inPlan) continue
    const f = state.facts.blocks.get(b.id)
    if (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null)) continue
    const span = plannedSpan(b, byId)
    if (span && atOf(state.grid, span.start) > now) deadlines.push(atOf(state.grid, span.start))
  }
  return deadlines
}

/** The warning step: 15 · 5 · 0 min before the nearest of `warnDeadlines`. */
function warnOf(state: DayState, endsAt: number | null, now: number, byId: Map<string, BlockInfo>): WarnStep {
  const deadlines = warnDeadlines(state, endsAt, now, byId)
  if (!deadlines.length) return 'none'
  const left = (Math.min(...deadlines) - now) / MIN
  return left <= 0 ? 'zero' : left <= 5 ? 'five' : left <= 15 ? 'warm' : 'none'
}

/**
 * The words of „Dalej?” (`next` / `next2`): its second ask says so – not in „mniej pytań” (`fewer`, D1072): there „Dalej?” asks once, its second ask stands
 * as the first (its id – the answers and the end after two asks as ever, from the day's facts), never a new question.
 */
const nextText = (q: Pick<Question, 'kind'>, fewer: boolean): string => (q.kind === 'next2' && !fewer ? 'Dalej? (drugi raz)' : 'Dalej?')

/** Lines of the questions with a default answer and „Koniec pracy?” (the „Dalej?” of the block in front has its own place); `fewer` – „mniej pytań” (D1072). */
function questionLine(q: Question, blockName: string, clock: (ms: number) => string, fewer = false): BarLine {
  const text =
    // D1044 (T5996): „Dalej?” of a block behind names it – its „Skończyłem” ends that block, not the one in front.
    q.kind === 'next' || q.kind === 'next2'
      ? `${blockName} – ${nextText(q, fewer)}`
      : q.kind === 'workEnd'
      ? 'Koniec pracy?'
      : q.kind === 'request'
        ? 'Prośba – po powrocie:'
        : q.kind === 'return'
        ? `${blockName} – po powrocie:`
        : q.kind === 'absence'
          ? `${blockName} – nieobecność od ${clock(q.askedAt)}:`
          : `${blockName} – przerwany zamknięciem aplikacji o ${clock(q.askedAt)}:`
  return { id: q.id, text, actions: q.answers.map((a) => ({ id: a.id, label: a.label })), dot: q.dot, at: q.askedAt }
}

/** The pools as the bar and the notifications name them. */
export const POOL_TEXT: Record<Pool, string> = { head: 'Głowa', emotions: 'Emocje', senses: 'Bodźce', body: 'Ciało' }

/** How long the regeneration „Zacznij” of the reserve's message starts (D326). */
export const RESERVE_REGEN_MIN = 15

/** The energy of the bar's colour (D688): today's from now on – `drawn`, else `energyNow` of the day's energy. */
const barEnergy = (i: Pick<EngineInput, 'ctx' | 'state' | 'energy' | 'drawn'>): EnergyState | null => (i.drawn !== undefined ? i.drawn : i.energy && energyNow(i.ctx, i.state, i.energy))

/**
 * The minute of the pool's line of the reserve already seen or answered today (its id `reserve:<dzień>:<pula>:<minuta>`, `reserveMessageId`) – the
 * earliest; null – none. One line a pool a day: a line seen keeps its id whatever descent stands for it later.
 */
export function reserveLineAt(state: Pick<DayState, 'facts' | 'grid'>, events: readonly AnyEvent[], pool: Pool): number | null {
  const prefix = `reserve:${state.grid.date}:${pool}:`
  let at: number | null = null
  const take = (id: string) => {
    if (!id.startsWith(prefix)) return
    const k = Number(id.slice(prefix.length))
    if (Number.isFinite(k) && (at == null || k < at)) at = k
  }
  for (const id of state.facts.seen.keys()) take(id)
  for (const e of events) if (e.k === 'question.answer') take(String((e as { question?: unknown }).question))
  return at
}

/**
 * The descents a line of the reserve (and its notification) stands for – one for each pool the bar shows at the reserve now (D688: the colour – today's
 * energy from now on, `drawn`): the day's descent with the message (`energy` – the facts: its minute and id, as the leader writes it and the game counts
 * the sighting, `sightingOf`); the facts without one (the colour from the plan's blocks assumed – D641) – the drawing's first with the message. One line
 * a pool a day: a line of the pool seen or answered today keeps its minute (`reserveLineAt` – „nie dziś” on the drawing's line holds for the facts'
 * descent too). The module on, the energy known. In time order.
 */
export function reserveDescents(state: Pick<DayState, 'facts' | 'grid'>, events: readonly AnyEvent[], energy: EnergyState | null, drawn: EnergyState | null): Array<Descent & { lineAt: number }> {
  if (!energy?.known || !energy.enabled || !drawn?.enabled) return []
  const out: Array<Descent & { lineAt: number }> = []
  for (const p of POOLS) {
    if (!drawn.atReserve[p]) continue
    const d = energy.descents.find((x) => x.pool === p && x.message) ?? drawn.descents.find((x) => x.pool === p && x.message)
    if (!d) continue
    // `at` – the descent's own minute (its age, its notification); `lineAt` – the minute of its line's id (one a pool a day).
    out.push({ ...d, lineAt: reserveLineAt(state, events, p) ?? d.at })
  }
  return out.sort((a, b) => a.at - b.at || POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool))
}

/**
 * The reserve's message (D326, spec „Model energii”): a short line for the first descent of the day of each pool still
 * at the reserve – the way of regeneration cheapest in it, „Zacznij” and „nie dziś” (which hides it until the day ends).
 * In a session or a class it waits for their end; with „mniej pytań” it is quiet (no dot).
 */
function reserveLines(i: EngineInput, modes: Modes): BarLine[] {
  if (modes.session || modes.classMode) return []
  const out: BarLine[] = []
  for (const d of reserveDescents(i.state, i.ctx.events, i.energy, barEnergy(i))) {
    const id = reserveMessageId(i.state.grid.date, d.pool, d.lineAt)
    if (answered(i.ctx.events, id)) continue
    const wayId = suggestRegen(i.state.settings, d.pool)
    const way = i.state.settings.categories[REGEN_CATEGORY]?.variants.find((v) => v.id === wayId)?.name
    out.push({ id, text: `${POOL_TEXT[d.pool]} na rezerwie – może ${RESERVE_REGEN_MIN} min regeneracji${way ? ` (${way})` : ''}?`, actions: [{ id: 'start', label: 'Zacznij' }, { id: 'notToday', label: 'nie dziś' }], dot: !modes.fewer })
  }
  return out
}

/** The text of the bar's line for the hard end of projects (D352). */
export const HARD_END_TEXT = 'Twardy koniec projektów – regeneracja do snu'

/**
 * The hard end of projects as a quiet line (D228, D240, D352): while it is current (`hardEndCurrent`, the same as for
 * the notification, which the switch of the notifications does not touch). It waits in the class mode (D355). A text
 * with no buttons and no dot (D240); „mniej pytań” keeps it as it is (the quiet icon, D134); the night and „Odcinam się”
 * are cut off by the caller. Pushed last of the day's lines (only `moved:` and the reminders `remind:` come after it): where
 * the bar shows one line only, it never pushes theirs into „⋯”.
 */
function hardEndLines(state: DayState, now: HardEndNow | null, modes: Modes): BarLine[] {
  return now && !modes.classMode ? [{ id: `hardEnd:${state.grid.date}:${now.passed}`, text: HARD_END_TEXT, actions: [], dot: false }] : []
}

/** A fixed block ended by its plan may still be extended within this long after its planned end (D227). */
const NOT_EXTENDED_MIN = 30

/**
 * D983 (T5363, T5371): the paused block the bar's header names while nothing runs in front – the one „Wznów: <nazwa>” resumes (`resumed`), else
 * the one paused last. `since` – the end of its last run (`lastRunEnd`, a minute's instant); none ended – null, the header without minutes (a run
 * not ended has no minute of its pause; its start only orders the choice).
 */
export function barPausedOf(waiting: ReadonlyArray<{ info: { id: string }; fact: BlockFact }>, resumed: string | null, nameOf: (id: string) => string, at: (idx: number) => number): BarPaused | null {
  const order = (p: (typeof waiting)[number]) => lastRunEnd(p.fact) ?? p.fact.startedAt ?? -1
  const chosen = waiting.find((p) => p.info.id === resumed)
  const last = chosen ?? waiting.reduce<(typeof waiting)[number] | undefined>((a, p) => (!a || order(p) >= order(a) ? p : a), undefined)
  if (!last) return null
  const end = lastRunEnd(last.fact)
  return { block: last.info.id, name: nameOf(last.info.id), since: end == null ? null : at(end), resumes: !!chosen }
}

/**
 * The lines of the day's moments (A1-12; spec „Sesje tradingowe”, „Granica i koniec pracy”, Timer):
 * - `anchor:<id>` – a block anchored to one that ended: „Zacznij · Zaparkuj · Koniec pracy”, with the dot (D194);
 * - `fixedLeft:<id>` – after „Koniec pracy” a fixed block of work still ahead: „Sesja NY o 14:00 zostaje · Odwołaj” (D216, D338);
 * - `notExtended:<id>` – a fixed block ended by its plan, within 30 min: „Nie przedłużono · Przedłuż +15” (D227, D1100);
 * - `workedUntil:<explain>` – time to explain after a work block now: „Koniec pracy o 17:30 · Pracowałem do teraz” (D254).
 */
function dayLines(i: EngineInput, t: TimerNow, modes: Modes, nameOf: (id: string) => string, clockOf: (ms: number) => string, setsEnd: (id: string) => boolean): BarLine[] {
  const { state } = i
  const at = (idx: number) => atOf(state.grid, idx)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  const fact = (id: string) => state.facts.blocks.get(id)
  const untouched = (id: string) => {
    const f = fact(id)
    return !f || (f.startedAt == null && f.parkedAt == null && f.cancelledAt == null)
  }
  const running = new Set([t.fg?.info.id, ...t.bg.map((b) => b.info.id)].filter((x): x is string => !!x))
  // The latest „Koniec pracy” (or „Pracowałem do …”) with no work begun since: the bar asks once – any work block begun
  // after the click (by the order of the log, not the block the click ended in its own minute; a project-counted one too)
  // takes its lines away for good, and one in the foreground hides them (spec „raz cicho pyta”). „Odwołaj” counts work
  // as the engine does (`setsWorkEnd`, D216).
  const lastEnd = state.facts.workEnds.at(-1)
  const afterWorkEnd = lastEnd != null && !workSince(state.facts, lastEnd, (id) => byId.get(id)?.isWork === true) && !t.fg?.info.isWork
  const out: BarLine[] = []
  for (const b of state.blocks) {
    if (!b.inPlan) continue
    // Anchored to a block that ended (not to a session of the layer): its own moment came. It waits through a session or
    // a class; its dot only while nothing runs, never in „mniej pytań” (D194).
    // D583: a buffer of decompression of its anchor still to run or running holds it (its line after the buffer).
    const bufferAhead = b.after != null && (running.has(b.after) || state.forecast.some((p) => p.block.id === b.after && !p.running))
    if (!b.waits && !b.decompress && !bufferAhead && b.anchor && !b.anchor.startsWith('session:') && untouched(b.id) && fact(b.anchor)?.endedAt != null && !running.has(b.id)) {
      if (!modes.session && !modes.classMode)
        out.push({ id: `anchor:${b.id}`, text: nameOf(b.id), actions: [{ id: 'start', label: 'Zacznij' }, { id: 'park', label: 'Zaparkuj' }, ...(b.isWork ? [{ id: 'workEnd', label: 'Koniec pracy' }] : [])], dot: !modes.fewer && !t.fg })
      continue
    }
    const span = plannedSpan(b, byId)
    if (!span) continue
    // After „Koniec pracy”: a fixed block of work still ahead – the one that makes the click a break (D216; never a
    // block after work or one that keeps regeneration) – stays, or one click cancels it.
    if (afterWorkEnd && b.fixed && setsEnd(b.id) && untouched(b.id) && state.now < span.start)
      out.push({ id: `fixedLeft:${b.id}`, text: `${nameOf(b.id)} o ${clockOf(at(span.start))} zostaje`, actions: [{ id: 'cancel', label: 'Odwołaj' }], dot: false })
    // A fixed block – a session too (D227) – ended by its plan (with its confirmed extensions): „Przedłuż +15” still possible
    // for 30 min after that end.
    const f = fact(b.id)
    if (b.fixed && f?.endedAt != null && (f.endRule === 'plan' || f.endRule === 'fixedNoReaction') && state.now < plannedEndOf(state, b, f) + NOT_EXTENDED_MIN)
      out.push({ id: `notExtended:${b.id}`, text: `${nameOf(b.id)} – nie przedłużono`, actions: [{ id: 'extend', label: EXTEND_LABEL }], dot: false })
  }
  // Time to explain after a work block: going on now – „Pracowałem do teraz”; answered „odpoczynek” by „Koniec pracy” –
  // „Pracowałem do <its end>” while no work came since (D254); after a passive block counted as a project „Projekt do …”.
  // Not one from before later work (G1, obs. 866): a work block begun in the foreground after it began took its place –
  // a session going on in the background does not.
  for (const x of state.explains) {
    const until = workedUntilOf(x, state.now)
    if (until == null || laterWork(state, x.from, setsEnd) || (x.to !== OPEN && !afterWorkEnd)) continue
    out.push({ id: `workedUntil:${x.id}`, text: `Koniec pracy o ${clockOf(at(x.blockEnd))}`, actions: [{ id: 'now', label: `${x.asProject ? 'Projekt do' : 'Pracowałem do'} ${x.to === OPEN ? 'teraz' : clockOf(at(until))}` }], dot: false })
  }
  return out
}

/**
 * How long the block in front runs from its start to its `endsAt`, with no pause (P37): the countdown counts the time the block runs, so the line of progress
 * is `1 − left / length`. `endsAt` carries the pauses (`plannedEndOf`: a block that is not fixed by its window ends later by as much as it stood), the start
 * does not – the pause is taken out here.
 */
function runLengthMs(state: DayState, tb: TimerBlock, endsAt: number, byId: Map<string, BlockInfo>): number {
  const fixed = tb.info.fixed && plannedSpan(tb.info, byId) != null
  const until = tb.fact.endedAt ?? state.now
  const pausedMin = fixed ? 0 : Math.max(0, until - tb.startedAt - ranMinutes(tb.fact, until))
  return endsAt - atOf(state.grid, tb.startedAt) - pausedMin * MIN
}

export function engineView(i: EngineInput): WidgetView {
  const { state, now } = i
  const t = i.timer ?? timerNow(state)
  const isWork = setsWorkEnd(state)
  const events = i.ctx.events
  const modes: Modes = i.modes ?? modesOf(state, t, events, now, i.modePrefs)
  const at = (idx: number) => atOf(state.grid, idx)
  const byId = new Map(state.blocks.map((b) => [b.id, b]))
  // As everywhere (`namedById`): a block taken out of the plan after it began keeps its name (D336, D338).
  const naming = namingOf(i.ctx, state.facts)
  const nameOf = (id: string) => {
    const b = namedById(id, naming)
    return b ? i.name(b) : 'blok'
  }
  const hidden = modes.disconnect != null
  const fg = t.fg
  // The countdown's 0:00 – from the click, not from the minute the day counts the block from (E4a.1): „Dalej?” is asked by
  // the minutes (from hh:mm:30 of the minute before), the bar shows it only from then on.
  const front = fg ? { fg, endsAt: endsAtOf(state, fg, byId) } : null
  const endsAt = front?.endsAt ?? null
  const early = (q: Question) => (q.kind === 'next' || q.kind === 'next2') && !q.behind && endsAt != null && now < endsAt
  // „Dalej?” of a regeneration whose end this computer writes itself (R1, D699) – none while it may (`nextQuestions`, `self`).
  const questions = hidden ? [] : questionsOf({ ctx: i.ctx, state, activity: i.activity, now, setsWorkEnd: isWork, ...(i.writerPresent ? { present: i.writerPresent } : {}) }).filter((q) => !early(q))
  // D688: the colour of the reserve – today from now on as the lanes count it (`energyNow`).
  const bar = barEnergy(i)
  const reserve = !!bar && bar.known && bar.enabled && Object.values(bar.atReserve).some(Boolean)
  const tone: Tone = reserve ? 'rezerwa' : fg ? (CLASS_TONE[fg.info.rules.cls] ?? 'brak') : 'brak'
  const warn = hidden ? 'none' : warnOf(state, endsAt, now, byId)

  // What „Dalej” begins (D564 P20 – „Dalej: <nazwa>”): the next of the plan, nothing while another block of its parallel group stays
  // in front (D499, T1196 – the timer's own rule).
  const groupGoesOn = fg?.fact.group != null && runningOfGroup(t, fg.fact.group).some((x) => x !== fg && !x.info.bg)
  const nextName = fg && t.next && !groupGoesOn ? nameOf(t.next.id) : null
  // „Dalej?” in its fixed place at the start; its „Dalej” names what it begins, as the bar's button does.
  const next = questions.find((q) => (q.kind === 'next' || q.kind === 'next2') && !q.behind)
  const question: BarLine | null = next
    ? { id: next.id, text: nextText(next, modes.fewer), actions: next.answers.map((a) => ({ id: a.id, label: a.id === 'next' ? nextLabel(nextName) : a.label })), dot: true, at: fg ? at(fg.plannedEnd) : null }
    : null

  // The request running now – the latest – in the bar (D312); without one today, one from before 04:00.
  const open = state.facts.requests.filter(isRunningRequest).sort((a, b) => a.from - b.from)
  const live = open.at(-1)
  const running: RunningRequest | null = live ? runningRequestOf(live, state.grid, i.person ?? ((id) => id ?? NO_PERSON)) : (i.carried ?? null)
  // The block it interrupted waits for its end – paused, or a fixed one in the background: a quiet line, never „Wznów ·
  // Zaparkuj” with a dot (D312, D247). Resumed, ended or parked meanwhile, it waits for nothing.
  const interruptedId = [...open].reverse().find((r) => r.interrupts)?.interrupts ?? null
  const waits = !interruptedId ? null : t.paused.some((p) => p.info.id === interruptedId) ? 'pauza' : t.bg.some((b) => b.info.id === interruptedId) ? 'w tle' : null
  const interrupted = interruptedId && waits && !hidden ? `${nameOf(interruptedId)} – ${waits}, wróci po „Koniec”` : null

  const lines: BarLine[] = []
  if (!hidden && !modes.night) {
    for (const b of t.waiting) lines.push({ id: `wait:${b.id}`, text: `${nameOf(b.id)} ${b.start != null ? clockOf(at(b.start)) : ''}`.trim(), actions: [{ id: 'start', label: 'Zacznij' }, { id: 'cancel', label: 'Odwołaj' }], dot: true })
    // A session ended before its planned end: „Zacznij jeszcze raz” to the planned end (D207), a quiet line.
    for (const b of state.blocks) {
      const f = state.facts.blocks.get(b.id)
      const span = b.waits ? plannedSpan(b, byId) : null
      if (!f || f.endedAt == null || !span || state.now >= span.end || f.endedAt >= span.end || fg?.info.id === b.id) continue
      lines.push({ id: `restart:${b.id}`, text: `${nameOf(b.id)} · do ${clockOf(at(span.end))}`, actions: [{ id: 'restart', label: 'Zacznij jeszcze raz' }], dot: false })
    }
    // Paused blocks waiting with nothing in the foreground („Wznów · Zaparkuj”) – not one a running request will resume (any of them, `heldByRequests` –
    // control high: also one an earlier request still running interrupted; the menu's „Wznów” the same, `resumablePaused`).
    // One a start swapped with (D478) stands later in the plan: quiet (no dot, D240) until its place comes (T1141).
    const held = new Set(heldByRequests(state))
    if (!fg)
      for (const p of t.paused) {
        if (held.has(p.info.id)) continue
        const place = pausedPlaceOf(p.fact)
        lines.push({ id: `paused:${p.info.id}`, text: nameOf(p.info.id), actions: [{ id: 'start', label: 'Wznów' }, { id: 'park', label: 'Zaparkuj' }], dot: place == null || state.now >= place })
      }
    for (const q of questions) if (q !== next) lines.push(questionLine(q, q.block && q.kind !== 'request' ? nameOf(q.block) : '', clockOf, modes.fewer))
    // D1046 (T5999): a start by itself within 5 min – a quiet line (no dot, no sound – D229) with „Nie zaczynaj”; taken off – „Cofnij” up to its hour.
    for (const n of selfStartNotices(state, now, events))
      lines.push(
        n.skipped
          ? { id: selfStartLineId(state.grid.date, n.block), text: selfStartSkippedText(nameOf(n.block), clockOf(n.at)), actions: [{ id: 'unskip', label: 'Cofnij' }], dot: false, at: n.at }
          : { id: selfStartLineId(state.grid.date, n.block), text: selfStartText(nameOf(n.block), clockOf(n.at)), actions: [{ id: SELF_START_SKIP, label: 'Nie zaczynaj' }], dot: false, at: n.at }
      )
    // D1115: the block in front runs into the next one by 5 min or more – the line of „Dziś” (its rule, its number); then no „trwa dłużej niż plan”.
    const overlap = front && state.grid.date === logicalDayOf(now) ? overrunOn({ ctx: i.ctx, state, energy: i.energy ?? undefined }, state.grid.date) : null
    const runsInto = overlap && overlap.minutes >= LATE_FROM_MIN ? overlap : null
    // D668: the block in front 15 min past its planned end – a quiet line (no dot, no sound) without a button of its own: the row's
    // „Skończyłem: <nazwa>” ends it (D681); never beside an open „Dalej?” (it asks of that block already – no double).
    if (front && !question && !runsInto && now >= front.endsAt + OVERRUN_LINE_MIN * MIN) lines.push({ id: `overrun:${front.fg.info.id}`, text: overrunText(nameOf(front.fg.info.id)), actions: [], dot: false })
    // The break after 90 min of continuous work (D234: a dot, no notification); in a session or a class it waits; „mniej pytań” never asks it (D1072),
    // nor does a regeneration of the plan within the next 15 min (D1094).
    const regenSoon = regenAhead(state, t)
    const run = i.care.breakAfterMin > 0 && !modes.fewer && !regenSoon ? workRunStart(state, now) : null
    if (run != null && now - run >= i.care.breakAfterMin * MIN && !modes.session && !modes.classMode) {
      const id = `break:${state.grid.date}:${Math.round((run - state.grid.start) / MIN)}`
      if (!answered(events, id)) lines.push({ id, text: `Przerwa? ${Math.round((now - run) / MIN)} min pracy ciągiem`, actions: [{ id: 'break', label: 'Przerwa' }, { id: 'continue', label: 'Kontynuuję' }], dot: true })
    }
    // The solitude after contact longer than 30 min, once, when it ended (not during a class); „mniej pytań” (D1072) and a regeneration this close (D1094) never ask it.
    const contact = i.care.solitudeAfterMin > 0 && !modes.classMode && !modes.fewer && !regenSoon ? contactEnded(state, t, now, i.care.solitudeAfterMin) : null
    if (contact != null) {
      const id = `solitude:${state.grid.date}:${Math.round((contact - state.grid.start) / MIN)}`
      if (!answered(events, id)) lines.push({ id, text: 'Po rozmowach – chwila samotności?', actions: [{ id: 'solitude', label: 'Chwila ciszy' }, { id: 'dismiss', label: 'Nie teraz' }], dot: false })
    }
    lines.push(...reserveLines(i, modes))
    lines.push(...dayLines(i, t, modes, nameOf, clockOf, isWork))
    // After the day's questions (it may stand as long as the block runs), before the routines and the tasks to tick off; also beside „Dalej?” – it asks of another thing.
    if (runsInto) lines.push({ id: `overlap:${runsInto.onto}`, text: overlapLineText(nameOf(runsInto.onto)), actions: [{ id: 'shift', label: overrunAction(runsInto.minutes), value: runsInto.minutes }], dot: false })
  }
  // Routines to tick off (D328): quiet lines after all the others (no dot – in a quiet mode they fold into „⋯”), today,
  // for 3 h after the routine; the card in „Dziś” keeps them to the day's end (T520).
  const routines: BarRoutine[] = []
  if (!hidden && !modes.night && state.grid.date === logicalDayOf(now))
    for (const r of routinesDue(i.ctx, state, i.noRoutines ? [] : (i.routines ?? []), i.dayFile)) {
      if (state.now >= r.to + ROUTINE_LINE_MIN) continue
      const line = `routine:${state.grid.date}:${r.block}`
      routines.push({ line, block: r.block, name: nameOf(r.block), normal: r.normal, worse: r.worse, version: r.version, done: r.ticked })
      lines.push({ id: line, text: nameOf(r.block), actions: [{ id: 'all', label: '✓ Wszystkie' }, { id: 'steps', label: 'Kroki ▸' }, ...(r.worse.length ? [{ id: 'worse', label: 'gorsze dni' }] : [])], dot: false })
    }
  // „Zadanie zrobione? · Tak · Wraca na listę” (D384, T754): quiet lines (no dot) after the routines, today, for 3 h after
  // the task's block ended – then the ritual has it. The answer is the task's record: every computer asks one question.
  if (!hidden && !modes.night && state.grid.date === logicalDayOf(now))
    for (const q of taskQuestions(i.ctx, state, i.cases ?? [])) {
      if (now >= q.endedAt + TASK_LINE_MIN * MIN) continue
      lines.push({ id: q.id, text: taskLineText(q.title), actions: TASK_ANSWERS.map((a) => ({ id: a.id, label: a.label })), dot: false })
    }
  // „Jak poszło: <nazwa>?” (D911): after the day's questions and the quiet lines of its blocks – the questions of the bar go first (T5063); the main
  // process keeps it after its own lines of the day too (`linesLast`). „Mniej pytań” never asks it (D1072): the default goes to the ritual and the close.
  if (!hidden && !modes.night) lines.push(...feltLines(i, modes.fewer))
  // The hard end, a quiet icon with no buttons, stands last of the day's lines – after it only the reminders here, and in the
  // main process the changes' „Cofnij” (`moved:`) and then the reminders (`linesLast`): it never pushes a day's line into „⋯”.
  if (!hidden && !modes.night) lines.push(...hardEndLines(state, i.hardEnd !== undefined ? i.hardEnd : hardEndCurrent(state, t), modes))
  // The reminders of the morning plan and of the ritual (UX13, D565 P21): quiet lines (no dot), the very last – a reminder
  // never pushes a line of the day into „⋯” (the main process keeps them after its own lines too, `linesLast`).
  for (const r of remindersDue({ ctx: i.ctx, state, now, modes, ritualFrom: i.ritualFrom ?? null, energyOn: i.energy?.enabled ?? false, timer: t })) {
    const w = reminderWords(r, state)
    // D1069: the check-in's line – „jak zwykle” writes it at once, „pytania ▸” opens the card; no „nie dziś”.
    const actions = r.checkin ? checkinActions(i.shortNight === true) : [{ id: 'open', label: w.open }, { id: 'notToday', label: 'nie dziś' }]
    lines.push({ id: r.line, text: w.text, actions, dot: false })
  }
  // D1111: the check-in accepted by itself is said, with the way to answer it after all.
  if (checkinAcceptedStands({ ctx: i.ctx, state, now, modes, energyOn: i.energy?.enabled ?? false }))
    lines.push({ id: checkinAcceptedLineId(state.grid.date), text: CHECKIN_ACCEPTED_TEXT, actions: [{ id: 'change', label: CHECKIN_CHANGE_LABEL }, { id: 'close', label: '×', aria: 'Zamknij – zostaje „jak zwykle”' }], dot: false })

  const water = waterDue(events, state, t, now, i.care, { night: modes.night, disconnect: hidden })
  const session = !!fg && fg.info.rules.kind === 'session'
  const sessionAny = session || t.bg.some((b) => b.info.rules.kind === 'session')
  // While a request runs, its „Koniec” is the bar's action: no „Start” nor „Wznów” of a block beside it.
  const start = !fg && t.next && !running ? `${t.paused.some((p) => p.info.id === t.next!.id) ? 'Wznów' : 'Start'}: ${nameOf(t.next.id)}` : null
  // D983: nothing in front and a block waits paused – the header says it („Pauza: <nazwa> · 12 min”): the one „Wznów: <nazwa>” resumes, else the
  // one paused last. Where the bar shows its lines „Wznów · Zaparkuj” only (no request running – its „Koniec” resumes what it holds –, not hidden, not night).
  const paused = ((): BarPaused | null => {
    if (fg || hidden || modes.night || running) return null
    const held = new Set(heldByRequests(state))
    const waiting = t.paused.filter((p) => !held.has(p.info.id))
    return barPausedOf(waiting, start?.startsWith('Wznów') ? (t.next?.id ?? null) : null, nameOf, at)
  })()

  // „Zrobione automatycznie” (D350): the actions as the plan said them (a fixed block's start, an end by the plan) in one
  // row that unfolds into them, each with „Cofnij”; what changes the counting of time – a flexible block's pause at a fixed
  // start too – and the rest each in a row of its own.
  const autoItem = (a: (typeof state.facts.autos)[number]) => ({ id: a.id, text: autoText(a, a.block ? nameOf(a.block) : '', clockOf(at(a.at))), undo: !INFO_RULES.has(a.rule) && (fixedStartPair(state, a)?.alive ?? true) && (deskChainPair(state, a)?.alive ?? true) && awayStartUndoable(state, a) && regenPlanUndoable(state, a) && awayEndUndo(i.ctx, state, i.activity, a, (idx) => chainOn(i.ctx, state, idx)) != null })
  // D701: the flexible block a fixed start sent behind has a row of its own with „Cofnij” (as its pause had, D350).
  const asPlanned = (a: (typeof state.facts.autos)[number]) => (a.rule === 'fixedStart' && a.k !== 'block.pause' && a.k !== 'block.fg') || a.rule === 'plan'
  const planned = state.facts.autos.filter(asPlanned)
  const groups = planned.length ? [{ id: 'plan', text: `bloki stałe według planu: ${planned.length}`, items: planned.map(autoItem).reverse() }] : []
  const items = state.facts.autos
    // A meal or a regeneration of an absence: one line, at its end (its „Cofnij” takes the start back too).
    // A block of a group resumed with it sent behind (`groupStart`, `block.fg`): no row – its resume has one (T1258).
    .filter((a) => !asPlanned(a) && !(a.k === 'block.start' && (a.rule === 'absenceMeal' || a.rule === 'absenceRegen')) && !(a.k === 'block.fg' && a.rule === 'groupStart'))
    .map(autoItem)
    .reverse()

  // The steps of the block in the foreground (D440): its list as its day has it ticked – the first not ticked, or all
  // ticked. Beside the block wherever the block is (a quiet mode, the night too); never while the widget is hidden. A block of
  // a routine without steps of its own – the routine's (D473).
  const fgPlan = front ? i.ctx.plan.find((b) => b.id === front.fg.info.id) : undefined
  const fgSteps = fgPlan ? shownSteps(fgPlan, i.routines, i.dayFile, i.noRoutines) : undefined
  const open1 = fgSteps?.length ? firstOpen(fgSteps) : null
  const steps: BarSteps | null = front && fgSteps?.length ? { block: front.fg.info.id, step: open1 ? { id: open1.step.id, title: open1.step.title, n: open1.n } : null, total: fgSteps.length } : null
  const block = front ? { id: front.fg.info.id, categoryId: front.fg.info.categoryId, startsAt: at(front.fg.startedAt), name: nameOf(front.fg.info.id), className: `${CLASS_NAME[front.fg.info.rules.cls] ?? ''}${reserve ? ' · rezerwa energii' : ''}`, endsAt: front.endsAt, lengthMs: runLengthMs(state, front.fg, front.endsAt, byId) } : null
  // „Koszt ▸” (D585): the block in front – with nothing in front the paused one „Wznów” resumes –, never one behind nor of a day gone by;
  // its cost now as its tile counts it (`barCostOf` – `begunCosts`, koszt.md: never `b.costs ?? costsOf(…)`).
  const costOf = barCostOf(i.ctx, state, t, now)
  // The warning of the tile's window under a cost past ±5 while a computer of an older version is in the folder (D568, T2510).
  const costWarning = costOf ? wideCostWarning(i.olderComputers ?? [], [costOf.costs.costs]) : null
  const cost: BarCost | null = costOf ? { block: costOf.block.id, name: nameOf(costOf.block.id), ...costOf.costs, ...(costOf.costs.baseFrom === 'routine' && i.noRoutines ? { noRoutine: true as const } : {}), ...(costWarning ? { warning: costWarning } : {}) } : null
  const nextFixed = state.blocks
    .filter((b) => (b.fixed || b.waits) && b.inPlan && b.start != null && at(b.start) > now && state.facts.blocks.get(b.id)?.startedAt == null)
    .sort((a, b) => a.start! - b.start!)[0]
  const tooltip = hidden
    ? `Odcinam się od ${clockOf(modes.disconnect!)}`
    : [front ? `${nameOf(front.fg.info.id)} · do ${clockOf(at(front.fg.plannedEnd))} (${Math.max(0, Math.round((front.endsAt - now) / MIN))} min)` : 'bez bloku', nextFixed ? `Następny stały: ${nameOf(nextFixed.id)} ${clockOf(at(nextFixed.start!))}` : ''].filter(Boolean).join('\n')
  const dot = !hidden && (!!question || lines.some((l) => l.dot))
  // Sounds (spec „Powiadomienia i dźwięki”): never in „mniej pytań” nor „Odcinam się”, never on a day of stationary
  // classes, never on the recording computer during a lecture.
  const dayType = state.facts.snapshots.at(-1)?.dayType ?? i.ctx.snapshot.dayType
  // The computers recording a lecture running now – of every lecture running (no tones there, nor notifications on this
  // one; never chosen for the tones, A8-04).
  const recorders = [...new Set([...(fg ? [fg] : []), ...t.bg].flatMap((x) => (x.info.rules.kind === 'lecture' ? [i.ctx.plan.find((p) => p.id === x.info.id)?.recorder ?? null] : [])).filter((x): x is string => x != null))]
  const recording = !!i.computer && recorders.includes(i.computer)
  // A buffer of decompression in front is quiet (D403): no tone at its 5 and 0.
  const soundOk = !hidden && !modes.fewer && dayType !== 'zjazd-stacjonarny' && !recording && !fg?.info.decompress
  const frontable = new Set(frontableBehind(state, t, modes.night))
  return {
    soundOk,
    recording,
    recorders,
    hidden,
    quiet: !hidden && modes.quiet,
    tone,
    warn,
    color: toneColor(tone, warn),
    iconColor: iconColor(tone, warn, modes.quiet, hidden),
    dot,
    drop: !hidden && water.due,
    waterOn: i.care.waterOn,
    block: hidden ? null : block,
    question: hidden ? null : question,
    lines,
    session: sessionAny,
    stateLine: hidden ? `Odcinam się od ${clockOf(modes.disconnect!)}` : null,
    tooltip,
    barNote: null,
    barClosed: false,
    buttons: {
      next: !!fg,
      nextName,
      pause: pausableFront(fg, modes.night),
      // D1040: „Zaparkuj” beside „Pauza” – one rule (a block in front, not fixed nor a session, not the night's quiet).
      park: pausableFront(fg, modes.night),
      extend: !!fg,
      workEnd: (!!fg && fg.info.isWork) || (!fg && workEndOpen(state, t, isWork)),
      // D666: „Skończyłem: <nazwa>” for every block in front (it took the session's „Skończyłem”; a block behind – its own in „⋯”, D680).
      finished: !!fg && !modes.night,
      cutOff: !hidden && !modes.night,
      start: modes.night ? null : start,
      // D1127: the block that label names – the phone's sheet begins this very one.
      ...(start && !modes.night ? { startBlock: t.next!.id } : {})
    },
    // Only its hour in words („W tle: … do 10:30”): the day's minute, as in 1.0.1 – no countdown, no steps (E4a.1).
    // D494, D1025 (T5647): „Na pierwszy plan” of a block of the group in front – one rule with the phone's „Dziś” (`frontableBehind`); id, category and start for the phone's sheet (T5624).
    background: hidden || modes.night ? [] : t.bg.map((b) => ({ id: b.info.id, categoryId: b.info.categoryId, startsAt: at(b.startedAt), name: nameOf(b.info.id), endsAt: at(b.plannedEnd), ...(frontable.has(b.info.id) ? { group: true } : {}) })),
    autos: hidden ? { groups: [], items: [] } : { groups, items },
    fewer: modes.fewer,
    signals: !!i.energy?.enabled,
    ...(i.noAssess ? { noAssess: true as const } : {}),
    night: modes.night,
    pending: i.pending && i.pending.left > 0 ? i.pending : null,
    day: state.grid.date,
    toneSet: ENGINE_TONE_SET,
    note: null,
    requests: { people: i.people ?? [], running, interrupted },
    variants: NO_VARIANTS,
    // Today's ritual due and not closed, not in the night – also in „Odcinam się” (D318, T505).
    ritual: !modes.night && !state.facts.closed && state.grid.date === logicalDayOf(now) && ritualDue(state, logicalDayOf(now), i.ritualFrom ?? null),
    routines,
    allDay: barAllDay(i.allDay ?? [], logicalDayOf(now)),
    steps: hidden ? null : steps,
    cost,
    paused
  }
}
