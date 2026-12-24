/**
 * The widget in the main process (spec „Widget”, „Akcje widgetu wykonuje proces główny”): the view of the engine for the
 * bar at the top of the main window, the icon's panel and the desktop bar, and the icon; every click of the bar as an
 * action of the timer (a first click with a cost waits 10 s for the second, shown in place of its button; two clicks
 * within 0.5 s are one); the Windows notifications on by default (D230) – shown only by the leader, each once by its
 * stable id in the day's log.
 *
 * Until a data folder is open the widget shows one neutral line („Brak folderu danych · Otwórz okno główne”, D327).
 */
import type { EditEntry, EditOutcome, RawRecord, TimerIn, TimerResult, ViewKind, WidgetActResult, WokeNowResult } from '@shared/api'
import { blockName, nameById } from '@shared/blockName'
import { namingOf } from '@shared/engine/context'
import { costText } from '@shared/costText'
import { dayRaw, putBlock } from '@shared/data/dayEdits'
import { editStands, inverseEdit, recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { engineView, feltChoice, POOL_TEXT, RESERVE_REGEN_MIN, reserveDescents, warnDeadlines, type EngineInput } from '@shared/engineView'
import { plannedSpan, type BlockInfo } from '@shared/engine/blocks'
import { reserveMessageId } from '@shared/engine/game'
import { closeGap, gapId, gapNow, gapsNow, gapText } from '@shared/engine/gaps'
import { atOf, idxOf } from '@shared/engine/grid'
import { unrecordedBlocks, type CloseOptions } from '@shared/engine/ritual'
import { hardEndCurrent, hardEndMessage, type HardEndNow } from '@shared/engine/hardEnd'
import { classModeEnd, fewerAt, modesOf, type ModePrefs, type Modes } from '@shared/engine/modes'
import { CLICK_UNDO_TEXT } from '@shared/engine/clickUndo'
import { MORNING_LINE_TEXT, REMINDER_NOTICE_MIN, reminderLineId, reminderWords, remindersDue } from '@shared/engine/reminders'
import { CHECKIN_PAGE, CHECKIN_USUAL_DONE_TEXT, type CheckinWriteResult } from '@shared/engine/checkin'
import { MORNING_APPROVE_TEXT, MORNING_OWN_TEXT, MORNING_PART_BACK, MORNING_UNDO_LEFT, MORNING_WRITING_TEXT, morningBarDetail, QUEUE_ROW } from '@shared/engine/morningList'
import { suggestRegen } from '@shared/engine/reserve'
import { DESK_CHAIN_RULE, deskChainPair, MOVED_ON, REGEN_PLAN_RULE, regenPlanUndoable, timerNow, type TimerNow } from '@shared/engine/timer'
import { wokeNow, wokeNowHint, type WokeNowUndo } from '@shared/engine/wokeNow'
import type { RestLateShown, RestLateUndo } from '@shared/engine/restLate'
import { WIDE_COST_FROM } from '@shared/model/blockCosts'
import { featureOn } from '@shared/model/features'
import { olderComputers } from '@shared/model/note'
import { pushedText } from '@shared/engine/pushApart'
import { energyOrderVariant } from '@shared/engine/energyOrder'
import { casesFrom, casesLeftText, casesTomorrowLabel, casesTomorrowText, isDone, RITUAL_CASES_PAGE, TASK_BACK_LABEL, taskAnswerRaw, taskOfBlock, taskQuestionId, tomorrowIds } from '@shared/engine/cases'
import { revertedRaw, tomorrowStep } from '@shared/engine/casesGroup'
import { nextTaskRaw } from '@shared/engine/caseRepeat'
import { marketDay } from '@shared/calendar/holidays'
import { routineSaveEdits, routineStepsNow, routineVersionEdits, tickEdits, type BlockStepsEdit } from '@shared/engine/steps'
import { listWhole, routineSaved, undoAfterSteps } from '@shared/engine/stepsFlow'
import { dayPlan } from '@shared/engine/createDay'
import { requestFrom, type RequestRecord } from '@shared/model/requests'
import { applyVariant, keepPlan, markerCause, planCause, variantCauses, variantsFor, type Variant, type VariantCause, type VariantTrigger } from '@shared/engine/variants'
import type { BarKey, NoticeKind } from '@shared/machine'
import { POOLS, REGEN_CATEGORY, type Pool } from '@shared/model/categories'
import { newId } from '@shared/model/ids'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { NO_PERSON_WORD, personName } from '@shared/model/rd'
import { allDayFrom, type AllDayEvent } from '@shared/model/allDay'
import { ROUTINE_VERSION_NAMES, ROUTINE_VERSIONS, routineFrom, type Routine, type RoutineVersion } from '@shared/model/routines'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { answered } from '@shared/engine/care'
import { batteryLine, NO_SYNC, syncLines } from '@shared/sync/syncLines'
import { CONFIRM_PAST_KEPT_TEXT, keptText } from '@shared/groupText'
import { QUICK_UNDO_ASKED, quickUndoText } from '@shared/quickList'
import { QUICK_NAME } from '@shared/quickName'
import { likeFromArg, type TaskLike } from '@shared/similar'
import { quickSavedText } from '@shared/quickSaid'
import { barKeyClick, keySaidText } from '@shared/barKeyAct'
import { answeredTaskText, answeredText, ASSESS_TEXT, type BarAction, type BarCostClick, barCostOp, type BarCostResult, type BarFeltClick, type BarFeltResult, type BarLine, barLines, type BarPending, type BarRoutine, byPlanText, cancelledLineText, CHANGE_LINE, CLICK_UNDO_MS, CLOSE_BY_PLAN_PHONE_TEXT, CLOSE_BY_PLAN_TEXT, CLOSE_WITHOUT_TEXT, DAY_ALREADY_CLOSED_TEXT, DAY_FELT_CLOSED_TEXT, DAY_FELT_TEXT, DAY_LINE, dayClosedText, EXTEND_MIN, EXTEND_MORE, extendedLineText, extendLabel, FELT_CHANGE_LABEL, FELT_RATE_LABEL, FELT_SKIPPED_TEXT, FELT_TEXT, feltChosenAria, feltSaidText, FEWER_LABEL, FEWER_LINE_TEXT, finishedLineText, finishedTaskText, frontLineText, noFolderView, parkedLineText, pausedLineText, requestEndedText, requestStartedText, resumedLineText, SEEN_LINE, seenIds, SIGNAL_TEXT, startedLineText, STILL_WORKING_TEXT, TICKED_TASK_CHANGED, UNDO_LINE_MS, unrecordedText, WATER_LINE_TEXT, type WidgetView } from '@shared/widget'
import { clickedDayFelt, DEFAULT_FELT, feltItems, ownFelts } from '@shared/engine/felt'
import type { BarMorning, BarMorningPlan, MorningCardState, MorningDone } from './data/morning'
import { FeltMemory } from './feltMemory'
import type { DayContext, DayState } from '@shared/engine/day'
import { FELT_COSTS, type FeltCost } from '@shared/model/events'
import type { DataFolder, RestLateDone } from './data/folder'

const CONFIRM_MS = 10_000
/** D1116: the line of a click by a global shortcut stands this long – the bar may lie under the window you work in, its „Cofnij” is a way away. */
export const KEY_UNDO_MS = 30_000
/** A chain at the computer this bar first sees later than this after it gets no line „Dalej: … · Cofnij” – the list only (D620, T2499). */
export const DESK_LINE_LATE_MS = 60_000
/** Two clicks within this count as one (spec „Potwierdzenie przedłużenia”). */
export const DOUBLE_MS = 500
const REFRESH_MS = 15_000
const clockOf = (ms: number): string => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)
/** The line of OneDrive not reached (`syncLines`): the phone's has „×” (D868). */
const ONEDRIVE_LINE = 'sync:onedrive'
/** A refused or failed click says why in the bar this long. */
const NOTE_MS = 6_000
/** The longest a click being written holds the phone's view back (`emitView`). */
const HOLD_MS = 2_000
/** The second click of the cost of `c`: the same click confirmed – an extension by the minutes its first click counted (`add`), whatever the minute now. */
const secondClick = (c: TimerIn, cost: NonNullable<TimerResult['confirm']>): TimerIn => ({ ...c, ...(cost.add != null ? { minutes: cost.add, fromNow: false } : {}), confirm: true })
/** The bar's line after „Koniec pracy” (and „Tak” of „Koniec pracy?” on the phone, D1126). */
const END_OF_WORK_TEXT = 'Koniec pracy'
/** What an edit answers when it is written (or waits for a folder that is away) – anything else is a question or a refusal. */
const isWritten = (o: EditOutcome | undefined): boolean => o?.status === 'applied' || o?.status === 'waiting'
const MIN = 60_000

export interface NotifyIn {
  id: string
  title: string
  body: string
  line: string | null
  day: string | null
}

export interface WidgetDeps {
  folder: () => DataFolder | null
  /** Without an open folder: none chosen, one opening, one failing (the bar says which – the window says the same). */
  folderStatus?: () => 'none' | 'opening' | 'failed'
  timer: (click: TimerIn) => Promise<TimerResult>
  /** Edits of records as the window writes them (the hub tells the windows at once). */
  edit: (entries: EditEntry[]) => Promise<EditOutcome[]>
  /**
   * A click of „Koszt ▸” judged and written by the folder (`hub.barCost` – the windows hear it at once: the block's tile, D585, T2503);
   * undefined – the folder's own `barCost`.
   */
  cost?: (click: BarCostClick) => Promise<BarCostResult>
  answer: (id: string, answer: string, value: number | null) => Promise<TimerResult>
  /** A check of the folder now (the leader's pass, as after a click): after „Anuluj” of a waiting „Przedłuż” (T2868). */
  check?: () => void
  seen: (ids: string[], how: 'panel' | 'main' | 'notification' | 'bar') => Promise<unknown>
  clickedApp: () => void
  modePrefs: () => ModePrefs
  notices: () => Record<NoticeKind, boolean>
  /** A notification shown (false: not shown at all); `onFailed` – Windows did not take it after all. */
  notify: (n: NotifyIn, onFailed?: () => void) => boolean
  /** The notification state of Windows from the helper (`accepts`, `busy`, `quietTime`…; `unknown` – not read, A4-07);
   *  undefined: always `accepts`. */
  notificationState?: () => Promise<string>
  /** You are at the computer now: a notification Windows did not take comes again only then (A4-07); undefined: always. */
  present?: () => boolean
  showMain: (page?: string) => void
  emit: (view: WidgetView) => void
  log: (level: 'info' | 'warn' | 'error', msg: string, e?: unknown) => void
  now?: () => number
  /** The monotonic clock (ms): the double click and the cost waiting for its second click never follow a clock set back or forward (raport 751). */
  mono?: () => number
  /** The battery saver is on, on a battery, with the data folder in OneDrive (spec „Kilka komputerów”, once a day). */
  batterySaver?: () => boolean
  /** The backups as the data service knows them (its last daily backup failed – A3-06). */
  backup?: () => { failed: { error: string } | null } | null
  /** The quick capture (D385, D402): a task of your own into „Skrzynka” – the field of the bar; why, when not saved. */
  quickAdd?: (title: string, like?: TaskLike, asRequest?: boolean) => Promise<{ ok: boolean; error: string | null; title: string | null; placed?: string; notPlaced?: string; asked?: boolean; request?: boolean; batch?: string }>
  /** „Cofnij” of a pasted list (N11, D606): its sprawy and blocks taken away, the count of what went and what stayed. */
  quickUndo?: (batch: string) => Promise<{ ok: boolean; error: string | null; undone: number; kept: number; asked?: boolean; again?: boolean }>
  /** „+ Do Skrzynki” of the desktop bar (D564 P15): it takes no keys – the window „Do Skrzynki” opens as by its shortcut. */
  openQuick?: () => void
  /** „+ Prośba do kolejki” of the desktop bar (D1122): the `openQuick` that follows shows the window as a request's. */
  quickAsRequest?: () => void
  /** The phone's bar (TEL3): its line of the connection speaks of the phone, with „×” (D868). */
  phone?: boolean
  /**
   * An answer of „Jak poszło?” (D911) judged and written by the folder (`hub.barFelt` – the windows hear it at once: the block's panel); undefined – the
   * folder's own `barFelt`.
   */
  felt?: (click: BarFeltClick) => Promise<BarFeltResult>
  /**
   * D1067: the bar's „Jak minął dzień?” – the day's answer (`day.felt`) written and the day closed by the ritual's way (`hub.closeDay`, the windows hear
   * it); `written` – the close's events for its „Cofnij” (`hub.closeWithFelt`). Undefined – no such line on this bar. D1097, D1106: `feel` null – a close
   * without an answer; `o` – the blocks „według planu” and the end of work that go with it; `confirmed` – how many blocks it took.
   */
  closeDayFelt?: (day: string, feel: FeltCost | null, o?: CloseOptions) => Promise<{ ok: boolean; why: string | null; written: string[]; code?: string; confirmed?: number }>
  /** „Cofnij” of the line after it (D1067): the close taken back (`hub.undoClose`); `kept` – blocks „według planu” changed since, left as they are. */
  undoCloseDay?: (day: string, ids: string[]) => Promise<{ ok: boolean; why: string | null; kept?: number }>
  /**
   * D1069: „jak zwykle” of the bar's „Jak się czujesz?” – the check-in of eight „nie” judged and written by the folder (`hub.barCheckin` – the windows
   * hear it at once: the card); undefined – the folder's own `barCheckin`.
   */
  checkin?: (day: string) => Promise<CheckinWriteResult>
  /** „Cofnij” of the line after it (D1069): the check-in taken back (`hub.undoBarCheckin`); undefined – the folder's own `barCheckinUndo`. */
  undoCheckin?: (day: string, ids: string[]) => Promise<{ ok: boolean; why: string | null }>
  /** D1109: „Zatwierdź” of the morning plan (`hub.morning`); undefined or null – the plan's line only opens the card. */
  morning?: () => Pick<BarMorningPlan, 'list' | 'approve' | 'undo'> | null
  /** D1113: „Wstałem teraz” and its „Cofnij” by the folder's one step (`hub.wokeNow`, `hub.undoWokeNow` – the windows hear it at once); undefined – no such button on this bar. */
  wokeNow?: (day: string) => Promise<WokeNowResult>
  undoWokeNow?: (undo: WokeNowUndo) => Promise<TimerResult>
  /** D1115: „Przesuń resztę o N min” of „Nachodzi na „X”” and its „Cofnij” (`hub.shiftRest`, `hub.undoShiftRest` – the windows hear it at once); undefined – the folder's own. */
  shiftRest?: (day: string, shown: RestLateShown) => Promise<RestLateDone>
  undoShiftRest?: (undo: RestLateUndo) => Promise<Pick<TimerResult, 'ok' | 'why' | 'code'>>
}

/** The bar's line after an answer of „Jak poszło?” or its „×” (D911): for `CLICK_UNDO_MS` (mono), „Zmień” / „Oceń jednak” – its day and block. */
interface FeltLine {
  kind: 'feltSaid' | 'feltSkip'
  day: string
  block: string
  text: string
  until: number
  /** The answer's event – the phone's „Cofnij” takes it back (D1126); a computer has „Zmień” there. */
  written?: string[]
}

/** A sprawa „Wszystkie jutro” changed (D1096): its file, as it was and as the click left it (`revertedRaw`). */
interface MovedCase {
  rel: string
  before: RawRecord
  after: RawRecord
}

/**
 * The sprawy left of „Dziś” after the bar closed the day (D1096): `left` – how many, `ids` – those „Wszystkie jutro” takes (`tomorrowIds`); `moved` – its click
 * done, the line says so with „Cofnij”; until `until` (mono).
 */
interface DayCases {
  day: string
  left: number
  ids: string[]
  moved: MovedCase[] | null
  until: number
}

/** The day and the block of a line of „Jak poszło?” (`felt:<dzień>:<blok>`, `feltSaid:…`, `feltSkip:…` – `id` without its kind); null – not such a line. */
export function feltLineOf(id: string): { day: string; block: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2}):(.+)$/.exec(id)
  return m ? { day: m[1]!, block: m[2]! } : null
}

/**
 * The block a click of „Dalej” began (its line „…, zaczęto: <nazwa>”): the one it was clicked toward (`aimed`) when the click wrote its
 * start or resume – in front or behind – else the first block it began (the plan changed before the bar counted the day again).
 */
export const begunOf = (aimed: string | undefined, begun: readonly string[] | undefined): string | undefined => (aimed && begun?.includes(aimed) ? aimed : begun?.[0])

/** What the bar says of a click of a block from the window (D666, D682) while it has no day counted: nothing written (T3198). */
export const NO_DAY_CLICK_TEXT = 'Dnia nie da się teraz policzyć – nic nie zapisano, spróbuj za chwilę'
/** … by the state of the data folder when none is open (T3241): not chosen / not open – waiting does not help; opening, unavailable – it does. */
export const NO_FOLDER_CLICK_TEXT = { none: 'Folder danych nie jest otwarty – nic nie zapisano', opening: 'Folder danych jeszcze się otwiera – nic nie zapisano, spróbuj za chwilę', failed: 'Folder danych jest teraz niedostępny – nic nie zapisano, spróbuj za chwilę' } as const

/** What the bar says of „Cofnij” on a line no longer in force (a newer click replaced it): nothing is taken back. */
export const CLICK_LINE_GONE = 'Ta linia jest już nieaktualna – nic nie cofnięto.'
/** … and of its other buttons („+15”, „+30”, „Wraca na listę” – D1095, D1100): nothing is written. */
export const CLICK_LINE_OLD = 'Ta linia jest już nieaktualna – nic nie zapisano.'
/** Its „Cofnij” brought the block back, the task's record could not be written: it stays done. */
export const TICKED_TASK_LEFT = 'Blok wrócił, ale zadanie zostało zrobione – cofnij je w „Sprawach”.'

/**
 * The bar's line after a click it can take back (D564 P18, B7): „Dalej”, „Skończyłem” (also of a block behind, D680), „Koniec pracy”, „Przedłuż +15” (D1100), a
 * signal or a pool's assessment („⋯”, „Ocena puli ▸” – D1070) – its words, the day it wrote to and the events its „Cofnij” takes back (`undoClick`); „Mniej pytań”
 * and „Jest lepiej” of „⋯” (D984: `fewer` / `better`) – its „Cofnij” is the opposite switch (`undoToggle`). On the phone every answer of a question too (`answer`, D1126 –
 * „Przerwa? Kontynuuję”, „Zaczęto: …”).
 */
interface ClickUndo {
  kind: 'next' | 'finished' | 'park' | 'workEnd' | 'bgEnd' | 'extend' | 'signal' | 'fewer' | 'better' | 'answer'
  /** Its token in the line's id (`clickUndo:<kind>:<seq>`): „Cofnij” on an older line is no „Cofnij” of this one. */
  seq: number
  text: string
  day: string
  ids: string[]
  until: number
  /** The block it began (`begunOf`): named with the view („…, zaczęto: <nazwa>”) – a block new to the plan too. */
  begun?: string
  /** „Dalej”: the block it was clicked toward (`nextBlock` at the click) – its start, whenever written, names the line. */
  aimed?: string
  /** „Skończyłem” of a block of a task (D1095): the task it ticked off – „Wraca na listę” beside „Cofnij”, which takes it back too. */
  task?: TaskTick
  /** The phone's answer of „Zadanie zrobione?” (D1126): the edits of its record – no events, `ids` empty –, taken back alone. */
  record?: TaskTick
  /** „Przedłuż +15” (D1100): the block extended and its planned end as last seen – the line's words; „+15” and „+30” of the line add to it. */
  extended?: { block: string; end: number | null }
  /** A signal, or a pool assessed „gorzej” (D1098): „Mniej pytań” beside „Cofnij” while the mode is off. */
  offerFewer?: true
  /** Its „Cofnij” is being written: the line says so, more clicks of it do nothing. */
  undoing?: boolean
  /** More of the click („+15”, another „Przedłuż +15”, „Wraca na listę”) is being written: the line stands, „Cofnij” waits for it and takes it back too. */
  adding?: Promise<void>
  /** Its „Cofnij” was refused for good, the task it ticked off stays done (D1095): the line goes on with „Wraca na listę” alone. */
  gone?: true
  /** The phone, clicked while „Odcinam się” is on (D1127 – a request begun or ended in its sheet): the line stands there; back from it nothing takes the click back any more, so it goes. */
  hidden?: true
  /** Clicked by a global shortcut (D1116): the line stands `KEY_UNDO_MS`, the icon's tooltip says it while the desktop bar is not on the screen. */
  key?: true
}

/** What a click of the bar gives its line besides the words and the events. */
type ClickMore = Pick<ClickUndo, 'begun' | 'aimed' | 'task' | 'offerFewer'>

/** The task ticked off by „Skończyłem” (D1095). */
interface TaskTick {
  /** The block ended, as the line names it. */
  name: string
  /** The task's record and what stands written of the click: the record, then (a task that repeats, D465) its next task. */
  rel: string
  edits: Array<{ entry: EditEntry; made: RawRecord | null }>
  /** „Wraca na listę” clicked: the task is no longer done nor planned. */
  back?: true
}

/** `until` here is on the monotonic clock (`WidgetEngine.mono`); the view gets what is left of it (`left`). */
interface Pending extends Omit<BarPending, 'left'> {
  until: number
  redo: () => Promise<TimerResult>
  /** The cost of the start after „Dalej” (D564 P18): its start joins that click's „Cofnij” (an extension joins its own line – `extending`). */
  undoOf?: ClickUndo
  /** „Przedłuż +15” past the boundary: the length waiting for the second click (changed in steps of 15 min – T289), and its block (none: the one in front). */
  minutes?: number
  block?: string
  /** „Przedłuż” of the block in front: the block the bar showed in front at the first click (D621, T2862) – its confirmation carries it. */
  shown?: string | null
  /** An answer of the phone's row whose start waits for its cost (D1126) – or „Start” by a global shortcut (D1116): the words of its line once „Potwierdź” wrote it. */
  said?: string
  /** The global shortcut whose click left it (D1116): pressed again it confirms it. */
  key?: BarKey
}

/** The longest extension of „Przedłuż” by its steps. */
export const EXTEND_MAX_MIN = 180

/** Windows shows a notification in this state (A4-07): it accepts them, or the state could not be read. */
const takesNotifications = (state: string): boolean => state === 'accepts' || state === 'unknown'

/**
 * The tone of a warning (spec: quiet at 5 and 0 min): only when the step of the same block (and plan) changes to 5 or 0
 * – never at the start of the app, nor when the view comes back from no folder with a block already over its end.
 */
export function toneOnChange(prev: { block: string; warn: string } | null, view: WidgetView): { next: { block: string; warn: string } | null; play: 'five' | 'zero' | null } {
  const next = view.day ? { block: `${view.day}|${view.block?.name ?? ''}|${view.block?.endsAt ?? ''}`, warn: view.warn } : null
  const changed = !!next && !!prev && prev.block === next.block && prev.warn !== next.warn
  return { next, play: changed && view.soundOk && (view.warn === 'five' || view.warn === 'zero') ? view.warn : null }
}

/**
 * How long until the next warning step (ms) – 15 · 5 · 0 min before each of `warnDeadlines`: the countdown's 0:00 of the
 * block in front („Dalej?” too, E4a.1) and the start of a fixed block – when it comes before the next refresh, else null:
 * the view is counted again at that instant, not up to 15 s after the countdown reached it. The next step after the
 * view's own instant (`viewAt`), from `now` – one that passed while the view was being counted comes at once (0).
 */
export function stepDelay(deadlines: readonly number[], viewAt: number, now = viewAt): number | null {
  const at = Math.min(...deadlines.flatMap((d) => [d - 15 * MIN, d - 5 * MIN, d]).filter((x) => x > viewAt))
  return Number.isFinite(at) && at - viewAt <= REFRESH_MS ? Math.max(0, at - now) : null
}

/** What the bar says of a click of a block that is not in the day's plan any more (a step's tick – T793). */
const BLOCK_GONE = 'Tego bloku już nie ma w planie.'

/** „Zapisano: … · Cofnij” of a routine saved from the bar (and „Skończono: … · Cofnij”, D474) stays this long. */
const ROUTINE_UNDO_MS = 60_000

/** The bar's line after steps (T1108): its words and what its „Cofnij” takes back. */
interface StepsUndo {
  kind: 'routineSaved' | 'stepsFinished'
  block: string
  day: string
  text: string
  until: number
  /** The end of the block by its steps (`undoStepsFinish`). */
  end: boolean
  /** The routine's save (`routineUndo`). */
  routine: boolean
  /** The ticks written with it (the day's file, a task's record) and what each made. */
  edits: Array<{ entry: EditEntry; made: RawRecord | null }>
  /** Its save still writes (T1122): no line and no „Cofnij” yet – a failed write leaves the routine's „Cofnij” alone. */
  pending?: boolean
}

/** A block of a day as the bar finds it before a write of its steps (`WidgetEngine.dayBlock`). */
interface DayBlockAt {
  day: string
  rel: string
  before: RawRecord | null
  block: PlanBlock
  taskRel: string | null
  taskBefore: RawRecord | null
  routines: Routine[]
  /** „Rutyny” are put away (D1130): their steps are neither shown nor ticked, a list written still has them. */
  away: boolean
}

/**
 * What the window says it pushed apart (D367, IPC `planPushed`): a day, how many blocks, the one edit of that day's file it
 * saved (never a removal) and the file it created – anything else is not taken.
 */
export function pushedIn(day: unknown, count: unknown, entry: unknown, made: unknown): { day: string; count: number; edit: { entry: EditEntry; made: RawRecord | null } } | null {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > 1000) return null
  const e = entry as Partial<EditEntry> | null
  if (!e || typeof e !== 'object' || e.rel !== paths.day(day) || e.remove || !Array.isArray(e.edits) || !e.edits.every((x) => x && Array.isArray(x.path))) return null
  const created = e.create === true
  const file = created && made && typeof made === 'object' && !Array.isArray(made) ? (made as RawRecord) : null
  return { day, count, edit: { entry: { rel: e.rel, edits: e.edits, ...(created ? { create: true } : {}) }, made: file } }
}

/**
 * The IPC `planPushed` (D367): what the window pushed apart is taken at once – the line and the marker's trigger – and the
 * bar is counted again in the background: the window's save (its „Dodaj”, its drop) never waits for the bar.
 */
export function planPushedIpc(w: Pick<WidgetEngine, 'pushed'>, log: WidgetDeps['log'], day: unknown, count: unknown, entry: unknown, made: unknown, line?: unknown): void {
  const p = pushedIn(day, count, entry, made)
  if (p) void w.pushed(p.day, p.count, p.edit, line !== false).catch((e) => log('warn', 'pasek nie przeliczył się po przesunięciu bloków', e))
}

/** What the window says its card „Plan poranny” holds (D1109, IPC `morningCard`): a day, rows, „Pomiń dni” – null: nothing (anything else too: the bar never waits for what it cannot read). */
export function morningCardIn(card: unknown): MorningCardState | null {
  const c = card as Partial<Record<keyof MorningCardState, unknown>> | null
  if (!c || typeof c !== 'object' || typeof c.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(c.date) || !Array.isArray(c.own)) return null
  return { date: c.date, own: c.own.filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 500), skipDays: c.skipDays === true }
}

/** The IPC `morningCard` (D1109): the card's answers are known to the next click at once, the bar is counted again in the background. */
export function morningCardIpc(w: Pick<WidgetEngine, 'morningCardSays'>, log: WidgetDeps['log'], card: unknown): void {
  void w.morningCardSays(morningCardIn(card)).catch((e) => log('warn', 'pasek nie przeliczył się po zmianie na karcie „Plan poranny”', e))
}

export { quickSavedText }

/** The bar's note when a variant picked finds the plan as it would make it (D378). */
export const PLAN_ALREADY = 'Plan już jest tak ułożony.'

/** The longest label of a variant the window may give the bar (its line „Przestawiono: …”). */
const ARRANGED_LABEL_MAX = 200

/**
 * What the window says it arranged (D369, IPC `planArranged`): a day, the variant's label and the one edit of that day's
 * file it saved (as `pushedIn` takes it) – anything else is not taken.
 */
export function arrangedIn(day: unknown, label: unknown, entry: unknown, made: unknown): { day: string; label: string; edit: { entry: EditEntry; made: RawRecord | null } } | null {
  if (typeof label !== 'string' || !label.trim() || label.length > ARRANGED_LABEL_MAX) return null
  const p = pushedIn(day, 1, entry, made)
  return p ? { day: p.day, label, edit: p.edit } : null
}

/** The IPC `planArranged` (D369): the bar's line at once, the bar counted again in the background (the window never waits). */
export function planArrangedIpc(w: Pick<WidgetEngine, 'arranged'>, log: WidgetDeps['log'], day: unknown, label: unknown, entry: unknown, made: unknown): void {
  const a = arrangedIn(day, label, entry, made)
  if (a) void w.arranged(a.day, a.label, a.edit).catch((e) => log('warn', 'pasek nie przeliczył się po ułożeniu pod energię', e))
}

/** A line of a change of the plan with its own „Cofnij” (T502): its edits, the files it created, the regeneration it started. */
interface Moved {
  text: string
  day: string
  edits: Array<{ entry: EditEntry; made: RawRecord | null }>
  started: string | null
  until: number
  /** Counts the lines: the newest first. */
  seq: number
  /** A block moved to tomorrow (T969): `edits` – tomorrow, then today; „Cofnij” takes both back or neither. */
  pair?: boolean
  /** A click of the bar's own (its question „Przesuń resztę wcześniej”, a variant picked in the phone's sheet – D1127) – on the phone its result under the folded bar (D1126), never the window's push. */
  answer?: true
}

/** The bar while the day cannot be counted (a file not readable now): no actions, one line why. */
function unknownView(): WidgetView {
  return { ...noFolderView(), lines: [{ id: 'unknown', text: 'Dnia nie da się teraz policzyć (plik jeszcze nieczytelny) – pasek wróci sam.', actions: [], dot: false }], tooltip: 'Dzień nieznany – czekam na pliki' }
}

export class WidgetEngine {
  private view: WidgetView | null = null
  private pending: Pending | null = null
  /** The monotonic clock like every term of the bar (`until`): a wall clock set meanwhile changes none of them. */
  /** `ok`: a confirmation (a calm colour), not a refusal. */
  private note: { text: string; until: number; ok?: true; key?: true } | null = null
  /** D1116: the global shortcut whose click is being written now (`key`) – its line, its cost and its refusal are said as a shortcut's; one at a time. */
  private keyNow: BarKey | null = null

  private timer: ReturnType<typeof setInterval> | null = null
  private running: Promise<void> | null = null
  private again = false
  /** The block „Start: …” would start (from the last view). */
  private nextBlock: string | null = null
  private failing = false
  private lastClick: { key: string; at: number; noted: WidgetEngine['note'] } = { key: '', at: Number.NEGATIVE_INFINITY, noted: null }
  /** The bar's field was opened as a request (D1122, `quickAsRequest`) – of the `quickAdd` that follows at once. */
  private nextAsRequest = false
  /** The suggestion of a similar task accepted in the bar's field (D1121, `quickLike`) – of the `quickAdd` that follows it at once. */
  private nextLike: TaskLike | undefined
  /** D1126, the phone: the clicks being written now (`act`), when the newest began (mono) and whether a view counted meanwhile waits for their end (`emitView`). */
  private clicks = { open: 0, at: 0, held: false }
  private model: Awaited<ReturnType<DataFolder['widgetModel']>> | null = null
  /** The names of the last view's day (the variants' labels). */
  private names: Parameters<typeof blockName>[1] | null = null
  /**
   * The marker of variants (D313, spec „Dla jednej przyczyny znacznik pojawia się raz”): the causes whose marker was in
   * the bar, those closed or no longer holding (never again), the session or class mode now and the last one (a trigger
   * in it is checked at its end), the marker's cause now.
   */
  private readonly markerShown = new Set<string>()
  private readonly markerDone = new Set<string>()
  private quietFrom: number | null = null
  private lastQuiet: { from: number; to: number } | null = null
  private markerNow: VariantCause | null = null
  /** The causes holding now: closing the panel closes all of them (the marker never comes back for another of them). */
  private causesNow: VariantCause[] = []
  /** The open panel of variants – one for every window (the main process owns it): its cause and its variants. */
  private panel: { cause: VariantCause | null; variants: Variant[]; by: 'main' | 'panel' | 'bar' } | null = null
  /** D868: the phone's line of the connection closed by „×” until the connection comes back. */
  private oneDriveClosed = false
  /**
   * The lines of changes of the plan, each with its own „Cofnij” for 15 min (line `moved:<kind>`): „Przestawiono: …” after
   * a variant (D313, T502) and „Przesunięto N bloków” after blocks pushed apart in the main window (D367). A variant
   * replaces only the variant's line, a push only the push's.
   */
  private readonly moved = new Map<'variant' | 'push', Moved>()
  private movedSeq = 0
  /** Blocks pushed apart today (D367): triggers of the marker of variants the log does not hold (this computer's bar). */
  private pushes: Array<{ day: string; trigger: VariantTrigger }> = []
  /**
   * „Zapisano: … · Cofnij” after a routine saved from the bar (D328), „Skończono: … · Cofnij” after the last step ticked off
   * ended its block (D474, T1105) – what its „Cofnij” takes back (T1108): the end, the routine's save, the ticks it wrote.
   */
  private stepsUndo: StepsUndo | null = null
  /** „<akcja> · Cofnij” of the bar's last click it can take back (D564 P18): one at a time – a newer click replaces it. */
  private clickUndo: ClickUndo | null = null
  /** D1095: the questions (`taskQuestionId`) of the tasks „Skończyłem” is ticking off right now – never shown between the end of the block and the tick. */
  private ticking = new Set<string>()
  /**
   * „Dodano 5 spraw · Cofnij” after a list pasted into the field of the window or the panel (N11, D606): one at a time, for `UNDO_LINE_MS`. `click` (mono) – a request
   * from the field (D1122): until then it stands where the answer of a click stands (`clickUndoView`), then in its own place.
   */
  private quickLine: { batch: string; text: string; until: number; seq: number; undoing: boolean; click: number | null } | null = null
  private clickSeq = 0
  /** D1126, the phone: the refresh at the end of the 10 s of a line that stands longer in the bar (`saidView`). */
  private saidTimer: ReturnType<typeof setTimeout> | null = null
  /** Chains at the computer this bar saw (D620): the start's id → until when its line „Dalej: … · Cofnij” stands (mono; 0 – none). */
  private deskSeen = new Map<string, number>()
  private deskDay: string | null = null
  /** The block in front in the view last emitted (D621, T2862): what the bar showed, not the day being counted (undefined – no day). */
  private shownFg: string | null | undefined = undefined
  /**
   * Ocena z biegu (D911, T5061, T5066): this bar's memory of the questions (`FeltMemory` – memory only: after a restart of the app a question may come
   * back) and the line after an answer or „×”.
   */
  private readonly felt = new FeltMemory()
  private feltLine: FeltLine | null = null
  /** D1067: the line after the bar's „Jak minął dzień?” – „Dzień zamknięty · lżej · Cofnij” until `until` (mono). */
  private dayClosed: { day: string; text: string; written: string[]; until: number } | null = null
  /** D1067: a close of the bar going – a second click of its answers starts nothing. */
  private closingDay = false
  /** D1097: the blocks „bez zapisu” the day's line shows now (`dayFeltView`) – what its answer takes „według planu”. */
  private dayGone: string[] = []
  /** D1096: the line of the sprawy left of „Dziś” beside „Dzień zamknięty”, and a write of its click going. */
  private dayCases: DayCases | null = null
  private movingCases = false
  /** „Cofnij” of „Dzień zamknięty” being written – a second click waits it out. */
  private undoingClose = false
  /** D1069: the line after the bar's „jak zwykle” – „Check-in: jak zwykle · Cofnij” until `until` (mono); `written` – the check-in its „Cofnij” takes back. */
  private checkinLine: { day: string; written: string[]; until: number } | null = null
  /** D1069: a write of „jak zwykle” or of its „Cofnij” going – a second click starts nothing. */
  private checkingIn = false
  /** D1109: the morning plan as its „Zatwierdź” would write it now – counted only while its reminder stands (`morningList`); null – the line only opens the card. */
  private morningNow: BarMorning | null = null
  /** D1109: „Zatwierdź” being written – its line says so with the same words; a second click starts nothing. */
  private morningWriting: { day: string; checkin: boolean; detail: string } | null = null
  /** D1109: the line after it – „Zapisano 5 odpowiedzi · Cofnij” until `until` (mono), and what its „Cofnij” takes back. */
  private morningLine: { day: string; done: MorningDone; text: string; until: number; undoing: boolean } | null = null
  /** D1109: what the window's card holds that is not written yet (`morningCard`). */
  private morningCard: MorningCardState | null = null
  private morningFailing = false
  /** D1113: „Przesunięto N bloków o M min · Cofnij” after „Wstałem teraz” until `until` (mono); `undo` – what its „Cofnij” takes back. */
  private wokeLine: { day: string; text: string; undo: WokeNowUndo; until: number; seq: number } | null = null
  /** D1113: a write of „Wstałem teraz” or of its „Cofnij” going – a second click starts nothing. */
  private waking = false
  /** D1115: „Przesunięto N bloków · Cofnij” after „Przesuń resztę o M min” until `until` (mono); `undo` – what its „Cofnij” takes back. */
  private restLine: { day: string; text: string; undo: RestLateUndo; until: number; seq: number } | null = null
  /** D1115: a write of that shift or of its „Cofnij” going – a second click starts nothing. */
  private shifting = false
  /** D1069 (D571): the short night of the check-in's line, counted once per read of the day before (`checkinNight`). */
  private nightMemo: { key: string; short: boolean } | null = null

  constructor(private readonly d: WidgetDeps) {}

  private get now(): number {
    return this.d.now?.() ?? Date.now()
  }

  private get mono(): number {
    return this.d.mono?.() ?? performance.now()
  }

  /** The view now (the neutral bar until the engine has one). */
  current(): WidgetView {
    const v = this.view
    const mono = this.mono
    // A stand-in view (no folder, a day not counted now) carries the note of a click it refused too (T3198 – „Skończyłem” from the window).
    if (!v || v.day == null) {
      const base = v ?? this.withPanelBy(noFolderView(this.d.folderStatus?.() ?? 'none'))
      const n = this.note && this.note.until > mono ? this.note : null
      return n ? { ...base, note: { text: n.text, left: n.until - mono, ...(n.ok ? { ok: true as const } : {}) } } : base
    }
    if (!v.pending && !v.note) return v
    // The terms (the cost waiting, the note) say what is left of them when the view is sent – each time, also for the view
    // sent again to a window that opens (the window counts them from the moment it receives it).
    const pending = v.pending && this.pending && this.pending.until > mono ? { ...v.pending, left: this.pending.until - mono } : null
    const note = v.note && this.note && this.note.until > mono ? { ...v.note, left: this.note.until - mono } : null
    return { ...v, pending, note }
  }

  /**
   * A stand-in view (no folder, a day not counted now) says who opened the panel of variants still held here – the icon's
   * panel closes its own at its next opening also then (C8).
   */
  private withPanelBy(v: WidgetView): WidgetView {
    return this.panel ? { ...v, variants: { ...v.variants, by: this.panel.by } } : v
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => void this.refresh(), REFRESH_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.saidTimer) clearTimeout(this.saidTimer)
    this.saidTimer = null
    this.stepAt([], 0)
  }

  /** The refresh at the next warning step (`stepDelay`) – only while the engine runs (`start`). */
  private step: ReturnType<typeof setTimeout> | null = null

  /** The steps after the view's instant (`viewAt`), waited for from the instant the timer is set (a slow refresh). */
  private stepAt(deadlines: readonly number[], viewAt: number): void {
    if (this.step) clearTimeout(this.step)
    this.step = null
    const delay = this.timer ? stepDelay(deadlines, viewAt, this.now) : null
    if (delay == null) return
    // A few ms past the step: the refresh never comes just before it.
    this.step = setTimeout(() => void this.refresh(), delay + 5)
    this.step.unref?.()
  }

  /** The view counted again (after a check of the folder, a click, a change of a setting); one at a time. */
  refresh(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = this.refreshNow().finally(() => {
      this.running = null
      if (this.again) {
        this.again = false
        void this.refresh()
      }
    })
    return this.running
  }

  private async refreshNow(): Promise<void> {
    const folder = this.d.folder()
    if (!folder) {
      this.view = null
      this.stepAt([], 0)
      this.shownFg = undefined
      this.d.emit(this.current())
      return
    }
    let front: string | null | undefined
    const now = this.now
    const mono = this.mono
    let notices: (() => Promise<void>) | null = null
    try {
      const m = await folder.widgetModel(now)
      this.model = m
      const rd = m.rd
      const routines = (await folder.collection('routine').catch(() => [])).map(routineFrom).filter((x): x is Routine => !!x)
      // The records of „Sprawy” – the tasks and the requests (their names, „Zadanie zrobione?”).
      const requests = casesFrom(await folder.collection('request').catch(() => []))
      // A collection not readable now leaves the bar without the label, never without the bar (D405).
      const allDay = (await folder.collection('allDay').catch(() => [])).map(allDayFrom).filter((x): x is AllDayEvent => !!x)
      const names = { rd, settings: m.state.settings, routines, requests }
      if (this.pending && this.pending.until <= mono) this.setPending(null)
      if (this.note && this.note.until <= mono) this.note = null
      const timer = timerNow(m.state)
      front = timer.fg?.info.id ?? null
      const modePrefs = this.d.modePrefs()
      const modes = modesOf(m.state, timer, m.ctx.events, now, modePrefs)
      const hardEnd = hardEndCurrent(m.state, timer)
      const ritualFrom = await folder.ritualDay()
      this.nextBlock = timer.next?.id ?? null
      // „Jak poszło?” (D911, T5068): this bar's memory holds for yesterday and today – the bar goes between them and back.
      this.felt.prune(logicalDayOf(now))
      // D1069 (D571): the check-in's line after a short night has only „pytania ▸” – the day before read only while that line stands.
      const morning = remindersDue({ ctx: m.ctx, state: m.state, now, modes, ritualFrom, energyOn: m.energy.enabled, timer }).filter((r) => r.kind === 'morning')
      const shortNight = morning.some((r) => r.checkin) && (await this.checkinNight(folder, m.state.grid.date, now))
      // D1109: the plan's „Zatwierdź” – never over a check-in asked after a short night (D1131: its questions come first).
      // While it is being written nothing is counted: every write of it changes the day.
      if (!this.morningWriting) this.morningNow = morning.length && !shortNight ? await this.morningList(m.state.grid.date) : null
      const input: EngineInput = {
        ctx: m.ctx,
        state: m.state,
        energy: m.energy,
        drawn: m.drawn,
        activity: m.activity,
        now,
        name: (b) => blockName(b, names),
        care: { waterOn: rd.general.modules.water, waterEveryMin: rd.general.waterEveryMin, breakAfterMin: rd.general.breakAfterMin, solitudeAfterMin: rd.general.solitudeAfterMin },
        modePrefs,
        timer,
        modes,
        hardEnd,
        // Only what the windows show (the view goes over IPC – no function in it).
        pending: this.pending ? { button: this.pending.button, text: this.pending.text, left: this.pending.until - mono, ...(this.pending.minutes != null ? { steps: true } : {}) } : null,
        computer: folder.computers[0]?.id,
        // This computer at a regeneration's zero – it writes the end itself then (R1, T3290, T3292).
        writerPresent: (zero) => folder.regenPresent(zero),
        people: m.people,
        person: (id) => personName(rd, id),
        carried: m.carried,
        ritualFrom,
        // D1130: a function put away in „Czego nie używasz?” has nothing on any bar (the names and the costs of its blocks stay – `names`, the model).
        routines,
        noRoutines: !featureOn(rd, 'routines'),
        noAssess: !featureOn(rd, 'assess'),
        // The day's file the model was counted from (D473: the routine's list it keeps, its ticks – read once, T1115).
        dayFile: m.dayFile,
        cases: requests,
        allDay,
        // „Koszt ▸” warns as the tile's window (D568): the folder's computers, the list the window's view has.
        olderComputers: olderComputers(folder.computers, WIDE_COST_FROM),
        felt: this.felt.input(),
        // A block of the day before ended after 04:00 (T5067).
        feltBefore: m.feltBefore ?? null,
        // D1071: the categories' answers given by a click before today – a stable category is not asked of.
        feltHistory: m.feltHistory ?? null,
        shortNight
      }
      this.view = {
        ...engineView(input),
        note: this.note ? { text: this.note.text, left: this.note.until - mono, ...(this.note.ok ? { ok: true as const } : {}) } : null
      }
      this.names = names
      if (this.ticking.size) this.view.lines = this.view.lines.filter((l) => !this.ticking.has(l.id))
      this.gapView(m, now, modes)
      this.wokeView(m)
      this.variantsView(m, now, mono, modes)
      this.clickUndoView(mono)
      this.deskChainView(m, now, mono)
      this.regenPlanView(m, now, mono)
      // T6135: the block the bar asks „Jak poszło?” of now – as the line, never in the night nor „Odcinam się”.
      this.feltView(mono, this.view.hidden || this.view.night ? null : feltChoice(input))
      this.dayFeltView(m, mono)
      this.checkinView(m, mono)
      this.morningView(m, mono)
      this.syncView(folder, now)
      this.linesLast()
      this.saidView(mono)
      this.keySaidView()
      if (this.failing) this.d.log('info', 'widget: dzień znów policzony')
      this.failing = false
      // Notifications are the leader's, and only once settled – after a start or a wake the other computers' logs (their
      // shown notices) come first, so nothing is shown twice (spec „Kilka komputerów”, A8-03). After the view is out: a
      // slow helper (the state of notifications) never holds the bar back.
      if (folder.leader.iLead && !folder.unavailable && folder.settle.settled(folder.clock.now())) notices = () => this.notices(folder, m, (b) => blockName(b, names), now, modes, timer, hardEnd, modePrefs, ritualFrom)
    } catch (e) {
      // The day cannot be counted now: a bar without actions says so (never the last view with a stale countdown).
      if (!this.failing) this.d.log('warn', 'widok widgetu nie policzył się', e)
      this.failing = true
      this.model = null
      front = undefined
      this.view = this.withPanelBy(unknownView())
      this.awayView(folder)
    }
    // The warning steps of the view's own day (none while the widget is hidden or the day not counted).
    const v = this.current()
    this.stepAt(this.model && !v.hidden ? warnDeadlines(this.model.state, v.block?.endsAt ?? null, now) : [], now)
    this.shownFg = front
    this.emitView(v)
    if (notices) await notices().catch((e) => this.d.log('warn', 'powiadomienia nie policzyły się', e))
  }

  /**
   * The view goes to the windows. On the phone one counted while a click is being written (its write tells the bar of a change before the click has its line „… · Cofnij”) waits for the
   * click's end (`act`): the row under the folded bar (D1126) would show the next question for a blink. A click that takes longer than `HOLD_MS` holds nothing.
   */
  private emitView(v: WidgetView): void {
    this.clicks.held = this.d.phone === true && this.clicks.open > 0 && this.mono - this.clicks.at < HOLD_MS
    if (!this.clicks.held) this.d.emit(v)
  }

  /**
   * „Luka N min · Przesuń resztę wcześniej · Zostaw” (D368, D373): a quiet line (no dot, no notification, no sound) for
   * the nearest gap before a flexible block – only today; never in a session, classes, the night or „Odcinam się”, after
   * them while the gap is there (`gapNow`: the triggers of the day's log – also the window's `plan.freed`, D375).
   */
  private gapView(m: NonNullable<WidgetEngine['model']>, now: number, modes: Modes): void {
    const v = this.view!
    const date = m.state.grid.date
    if (v.hidden || v.night || modes.session || modes.classMode || date !== logicalDayOf(now)) return
    const gap = gapNow(m.ctx, m.state)
    if (gap)
      v.lines = [
        ...v.lines,
        {
          id: gap.id,
          text: gapText(gap.minutes),
          actions: [
            { id: 'close', label: 'Przesuń resztę wcześniej' },
            { id: 'leave', label: 'Zostaw' }
          ],
          dot: false
        }
      ]
  }

  /**
   * The line's gap counted again on the day as it is at the click: the gap whose triggers hold the line's own (its id –
   * `gap:<day>:<key>`; another gap may stand nearer now). Null: gone (a block begun meanwhile, a plan changed).
   */
  private async gapOfLine(line: string, day: string | undefined) {
    const folder = this.d.folder()
    const m = folder ? await folder.widgetModel(this.now) : null
    if (!folder || !m || !day || day !== m.state.grid.date || !line.startsWith(`gap:${day}:`)) return null
    const key = line.slice(`gap:${day}:`.length)
    const gap = gapsNow(m.ctx, m.state).find((x) => x.keys.includes(key))
    return gap ? { folder, m, gap, day } : null
  }

  /**
   * „Zostaw” (D368): an answer for each trigger of the line's gap – the line's own first (refused – answered on another
   * computer meanwhile – says why); its gap gone, the line's own only. The question never comes back for them.
   */
  private async leaveGap(line: string, day: string | undefined, said: string | null): Promise<void> {
    const now = await this.gapOfLine(line, day)
    const r = await this.d.timer({ a: 'mark', question: line, answer: 'leave', day })
    if (!r.ok && r.why) this.say(r.why)
    const ids = [...(r.wrote?.ids ?? [])]
    if (now) for (const k of now.gap.keys) if (gapId(now.day, k) !== line) ids.push(...((await this.d.timer({ a: 'mark', question: gapId(now.day, k), answer: 'leave', day: now.day })).wrote?.ids ?? []))
    if (r.wrote) this.answerDone(said, { day: r.wrote.day, ids })
    return this.refresh()
  }

  /**
   * „Przesuń resztę wcześniej” (D368, T602): the gap counted again on the day as it is at the click (gone – nothing
   * written); the answers first – one for each trigger of the gap, so no other view, refresh or computer moves it a second
   * time (the line's own refused – answered elsewhere meanwhile: nothing moves) – then the new starts of its blocks as one
   * edit of the day's file with „Przesunięto N bloków · Cofnij” as after a push (D367, D313 – the same line and „Cofnij”).
   * An edit refused, in conflict or failed takes the answers back (`unmark` – an `undo` of each): the question stays.
   */
  private async closeGapNow(line: string, day: string | undefined): Promise<void> {
    const now = await this.gapOfLine(line, day)
    const out = now ? closeGap(now.m.ctx, now.m.state, now.gap) : []
    if (!now || !out.length) {
      this.say('Tej luki już nie ma.')
      return this.refresh()
    }
    const { folder, m, gap } = now
    const questions = [line, ...gap.keys.map((k) => gapId(now.day, k)).filter((q) => q !== line)]
    const answered: string[] = []
    for (const q of questions) {
      const r = await this.d.timer({ a: 'mark', question: q, answer: 'close', day: now.day })
      if (r.ok) answered.push(q)
      else if (q === line) {
        if (r.why) this.say(r.why)
        return this.refresh()
      }
    }
    const takeBack = async () => {
      for (const q of answered) {
        const r = await this.d.timer({ a: 'unmark', question: q, day: now.day }).catch((e: unknown) => ({ ok: false, why: e instanceof Error ? e.message : String(e) }))
        if (!r.ok) this.d.log('warn', `luka ${q}: odpowiedź nie cofnęła się po nieudanym przesunięciu (${r.why ?? 'bez powodu'})`)
      }
    }
    try {
      const rel = paths.day(now.day)
      const before = ((await folder.recordView(rel)) as RawRecord | undefined) ?? null
      let after = dayRaw(before, now.day)
      for (const p of out) {
        const b = dayFileFrom(after, now.day).blocks.find((x) => x.id === p.id) ?? m.ctx.plan.find((x) => x.id === p.id)
        if (b) after = putBlock(after, { ...b, startMin: p.startMin })
      }
      const entry = recordEdit(rel, before, after)
      if (!entry) {
        await takeBack()
        this.say('Tej luki już nie ma.')
        return this.refresh()
      }
      const res = await this.d.edit([entry])
      if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) {
        await takeBack()
        this.say('Przesunięcie spotkało się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
        return this.refresh()
      }
      this.moved.set('push', { text: pushedText(out.length), day: now.day, edits: [{ entry, made: entry.create ? after : null }], started: null, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq, answer: true })
    } catch (e) {
      await takeBack()
      throw e
    }
    return this.refresh()
  }

  /** D1113: „Wstałem teraz” of „⋯” with the words of what it would do – while the engine offers it (`wokeNow`); never while hidden nor in the night. */
  private wokeView(m: NonNullable<WidgetEngine['model']>): void {
    const v = this.view!
    if (!this.d.wokeNow || v.hidden || v.night) return
    const w = wokeNow(m.ctx, m.state, m.dayFile)
    if (w) v.wokeNow = wokeNowHint(w)
  }

  /** D1113: „Wstałem teraz” – judged and written by the folder on the day as it is now; its line „Przesunięto N bloków o M min · Cofnij” stands as after a push. */
  private async wokeNowClick(day: string | undefined): Promise<void> {
    if (!day || !this.d.wokeNow || this.waking) return
    this.waking = true
    try {
      const r = await this.d.wokeNow(day).catch((e: unknown): WokeNowResult => ({ ok: false, why: e instanceof Error ? e.message : String(e), confirm: null, text: '', undo: null }))
      if (r.ok && r.undo) this.wokeLine = { day, text: r.text, undo: r.undo, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq }
      else this.say(`Nie zmieniono pobudki: ${r.why ?? 'spróbuj w oknie'}`)
      await this.refreshed()
    } finally {
      this.waking = false
    }
  }

  /** „Cofnij” of that line: taken back – the line goes; refused for good (you changed the morning since) – said, it goes too; failed – said, it stays for another try. */
  private async undoWokeLine(day: string): Promise<void> {
    const w = this.wokeLine
    if (!w || w.day !== day || w.until <= this.mono || !this.d.undoWokeNow || this.waking) return
    this.waking = true
    try {
      const r = await this.d.undoWokeNow(w.undo).catch((e: unknown): TimerResult => ({ ok: false, why: e instanceof Error ? e.message : String(e), confirm: null }))
      if ((r.ok || r.code === 'clickGone') && this.wokeLine === w) this.wokeLine = null
      if (!r.ok) this.say(`Nie cofnięto: ${r.why ?? 'spróbuj w oknie'}`)
      await this.refreshed()
    } finally {
      this.waking = false
    }
  }

  /**
   * D1115: „Przesuń resztę o N min” of the line „Nachodzi na „X”” – by the minutes it said, judged and written by the folder on the day as it is now; its line
   * „Przesunięto N bloków · Cofnij” stands as after a push of the window, and the marker of variants hears of it the same (`pushed`).
   */
  private async shiftRestClick(day: string | undefined, onto: string, minutes: number | null): Promise<void> {
    if (!day || minutes == null || this.shifting) return
    this.shifting = true
    try {
      const from = this.model?.ctx.plan.find((b) => b.id === onto)?.startMin ?? null
      const shown = { onto, from, minutes }
      const folder = this.d.folder()
      const none: RestLateDone = { ok: false, why: 'folder danych nie jest otwarty' }
      const r = await (this.d.shiftRest ? this.d.shiftRest(day, shown) : (folder?.shiftRest(day, shown) ?? Promise.resolve(none))).catch((e: unknown): RestLateDone => ({ ok: false, why: e instanceof Error ? e.message : String(e) }))
      if (r.ok) {
        const now = this.now
        this.restLine = { day, text: r.text, undo: r.undo, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq }
        this.pushes.push({ day, trigger: { id: `push:${now}`, at: now } })
      } else this.say(`Nie przesunięto: ${r.why}`)
      await this.refreshed()
    } finally {
      this.shifting = false
    }
  }

  /** „Cofnij” of that line, as of „Wstałem teraz” (`undoWokeLine`): gone only once taken back or refused for good. */
  private async undoRestLine(day: string): Promise<void> {
    const w = this.restLine
    if (!w || w.day !== day || w.until <= this.mono || this.shifting) return
    this.shifting = true
    try {
      const failed = (why: string): Pick<TimerResult, 'ok' | 'why' | 'code'> => ({ ok: false, why })
      const folder = this.d.folder()
      const r = await (this.d.undoShiftRest ? this.d.undoShiftRest(w.undo) : (folder?.undoShiftRest(w.undo) ?? Promise.resolve(failed('folder danych nie jest otwarty')))).catch((e: unknown) => failed(e instanceof Error ? e.message : String(e)))
      if ((r.ok || r.code === 'clickGone') && this.restLine === w) this.restLine = null
      if (!r.ok) this.say(`Nie cofnięto: ${r.why ?? 'spróbuj w oknie'}`)
      await this.refreshed()
    } finally {
      this.shifting = false
    }
  }

  /** The marker and the open panel of variants in the view, and the line „Przestawiono: … · Cofnij” (D313). */
  private variantsView(m: NonNullable<WidgetEngine['model']>, now: number, mono: number, modes: Modes): void {
    const v = this.view!
    const date = m.state.grid.date
    const quiet = modes.session || modes.classMode
    if (quiet) this.quietFrom ??= now
    else if (this.quietFrom != null) {
      this.lastQuiet = { from: this.quietFrom, to: now }
      this.quietFrom = null
    }
    // The causes are the day's (their ids carry it): those of another day are no longer needed.
    for (const set of [this.markerShown, this.markerDone]) for (const id of [...set]) if (!id.startsWith(`variants:${date}:`)) set.delete(id)
    // A push of another day is no trigger of this one. The day's pushes stay all day, as the log's triggers do: a marker
    // shown for one stays while its condition holds (`markerCause` brings a new one only within its 5 min).
    this.pushes = this.pushes.filter((p) => p.day === date)
    const causes = variantCauses(m.state, m.energy, this.pushes.map((p) => p.trigger))
    this.causesNow = causes
    // A cause whose marker was shown and no longer holds is done: its marker never comes back.
    for (const id of [...this.markerShown]) {
      if (causes.some((c) => c.id === id)) continue
      this.markerShown.delete(id)
      this.markerDone.add(id)
    }
    this.markerNow = markerCause(causes, { shown: this.markerShown, done: this.markerDone, quiet, lastQuiet: this.lastQuiet, now })
    if (this.markerNow) this.markerShown.add(this.markerNow.id)
    v.variants = {
      marker: !!this.markerNow && !v.hidden && !v.night,
      open: this.panel && !v.hidden ? this.panel.variants.map((x) => ({ id: x.id, label: x.label, ...(x.details?.length ? { details: x.details } : {}) })) : null,
      // Who opened it – said also while the view hides it (the icon's panel closes its own at its next opening, C8).
      ...(this.panel ? { by: this.panel.by } : {})
    }
    for (const [kind, mv] of [...this.moved]) if (mv.until <= mono) this.moved.delete(kind)
    // The newest first; after every line of the day (`linesLast`): the bar shows one of them at most, the other waits in
    // „⋯” with its „Cofnij” (`barLines`).
    // A list pasted into the field (N11) is such a line too (`quick:<batch>`): in the order of the newest first with the plan's changes.
    const q = this.quickLine
    if (q && q.until <= mono) this.quickLine = null
    // Its 10 s over (never under its „Cofnij” being written).
    if (q?.click != null && q.click <= mono && !q.undoing) q.click = null
    // „Wstałem teraz” (D1113) is a change of the plan too.
    const w = this.wokeLine
    if (w && (w.until <= mono || w.day !== date)) this.wokeLine = null
    // … and so is the rest of the day moved from the bar (D1115).
    const rest = this.restLine
    if (rest && !this.shifting && (rest.until <= mono || rest.day !== date)) this.restLine = null
    const changeLines = [
      ...[...this.moved].map(([kind, mv]) => ({ seq: mv.seq, line: { id: `moved:${kind}`, text: mv.text, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false } })),
      ...(this.wokeLine ? [{ seq: this.wokeLine.seq, line: { id: `wokeNow:${this.wokeLine.day}`, text: this.wokeLine.text, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false } }] : []),
      ...(this.restLine ? [{ seq: this.restLine.seq, line: { id: `restLate:${this.restLine.day}`, text: this.restLine.text, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false } }] : []),
      ...(this.quickLine && this.quickLine.click == null ? [{ seq: this.quickLine.seq, line: this.quickLineView(this.quickLine, 'quick') }] : [])
    ]
      .sort((a, b) => b.seq - a.seq)
      .map((x) => x.line)
    // On the phone a pasted list says what it did in „Odcinam się” too (D1127): the sheet it was pasted in is gone.
    if (changeLines.length) v.lines = [...v.lines, ...(!v.hidden ? changeLines : this.d.phone === true ? changeLines.filter((l) => l.id.startsWith('quick:')) : [])]
    // A routine saved from the bar (D328) or a block ended by its last step (D474): its „Cofnij” for a while, in place of its line.
    const u = this.stepsUndo
    if (u && (u.until <= mono || u.day !== date)) this.stepsUndo = null
    else if (u && !u.pending && !v.hidden) v.lines = [...v.lines, { id: `${u.kind}:${u.block}`, text: u.text, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }]
  }

  /**
   * „<akcja> · Cofnij” of the bar's last click (D564 P18): the first of the lines for its 10 s – it answers the click just made, so a
   * question or a warning waits that long in „⋯” rather than this line; never while the widget is hidden – but the phone's own click made there (`ClickUndo.hidden`, D1127).
   */
  private clickUndoView(mono: number): void {
    const v = this.view!
    const u = this.clickUndo
    // Never under a write of its own: what is being written would be left without its „Cofnij”.
    if (u && u.until <= mono && !u.undoing && !u.adding) this.clickUndo = null
    const line = this.clickUndo && v.hidden === (this.clickUndo.hidden === true) ? this.clickUndo : null
    if (line) v.lines = [this.clickLine(line), ...v.lines]
    // D1122: „Dodano prośbę: … · Cofnij” answers the click just made too (the newer of the two first) – in „Odcinam się” as well: the field works there, and nothing else says it.
    const q = this.quickLine
    if (q?.click == null) return
    const newer = line && line.until > q.click ? 1 : 0
    v.lines = [...v.lines.slice(0, newer), this.quickLineView(q, 'clickUndo:request'), ...v.lines.slice(newer)]
  }

  /** The line of the quick capture with its „Cofnij”: `quick:<batch>` after the day's lines, `clickUndo:request:<batch>` while it answers the click. */
  private quickLineView(q: NonNullable<WidgetEngine['quickLine']>, id: string): BarLine {
    return { id: `${id}:${q.batch}`, text: q.text, actions: [{ id: 'undo', label: q.undoing ? 'Cofam…' : 'Cofnij' }], dot: false }
  }

  /**
   * The line of a click it can take back: „Skończono: A, zaczęto: B · Cofnij” – „Cofam…” while its „Cofnij” is written; „Skończono: A · zadanie zrobione · Wraca
   * na listę · Cofnij” (D1095), „Przedłużono do 11:30 · +15 · +30 · Cofnij” (D1100 – the end as the day has it now), „Sygnał: okulary · Cofnij · Mniej pytań” (D1098).
   */
  private clickLine(u: ClickUndo): WidgetView['lines'][number] {
    const begun = u.begun ? this.blockNameOf(u.begun) : null
    const undo = { id: 'undo', label: u.undoing ? 'Cofam…' : 'Cofnij' }
    const line = { id: `clickUndo:${u.kind}:${u.seq}`, dot: false }
    if (u.extended) {
      const m = this.model
      const t = m ? timerNow(m.state) : null
      const x = t ? [t.fg, ...t.bg].find((b) => b?.info.id === u.extended!.block) : null
      if (m && x) u.extended.end = atOf(m.state.grid, x.plannedEnd)
      const name = t?.fg?.info.id === u.extended.block ? null : this.blockNameOf(u.extended.block)
      return { ...line, text: extendedLineText(u.extended.end == null ? null : clockOf(u.extended.end), name), actions: [...EXTEND_MORE.map(({ id, label }) => ({ id, label })), undo] }
    }
    if (u.task) return { ...line, text: finishedTaskText(u.task.name, u.task.back), actions: [...(u.task.back ? [] : [{ id: 'back', label: TASK_BACK_LABEL }]), ...(u.gone ? [] : [undo])] }
    const text = begun ? `${u.text}, zaczęto: ${begun}` : u.text
    if (u.offerFewer && this.view?.fewer === false) return { ...line, text, actions: [undo, { id: 'fewer', label: FEWER_LABEL }] }
    return { ...line, text, actions: [undo] }
  }

  /**
   * The quiet lines of the computers and their files (A8-02, A8-07, A3-06, A3-07) after the day's own: changes waiting
   * for a folder that is not there, a failed backup, OneDrive, questions on another computer too, a computer taken for
   * asleep, a clock ahead, the battery once a day („OK” hides it to the day's end).
   */
  private syncView(folder: DataFolder, now: number): void {
    const v = this.view!
    const state = folder.syncState(now)
    // D868: the phone's line of the connection closed by „×” – away until the connection comes back (memory only).
    if (!state.oneDriveDown) this.oneDriveClosed = false
    if (v.hidden || v.night || v.day == null) return
    // Its „OK” is the day's answer in the log (per computer): never again that day, also after a start of the app.
    const battery = (this.d.batterySaver?.() ?? false) && !answered(this.model?.ctx.events ?? [], batteryLine(v.day, folder.presence.own.computer))
    const lines = syncLines({ ...state, battery, backupFailed: this.d.backup?.()?.failed != null }, now, v.day, folder.presence.own.computer, this.d.phone === true)
    v.lines = [...v.lines, ...lines.filter((l) => !(this.oneDriveClosed && l.id === ONEDRIVE_LINE))]
  }

  /**
   * The order of the lines at the end: the hard end's line after the day's other lines (the routine saved, the lines of
   * the computers and the battery), and the lines of changes with their „Cofnij” (`moved:`, D367) after all of the day's –
   * the bar shows one of them at most (`barLines`), never in place of a question or a warning; the reminders (`remind:`,
   * UX13) last of all.
   */
  private linesLast(): void {
    const v = this.view!
    const moved = (l: { id: string }) => CHANGE_LINE.test(l.id)
    const hard = (l: { id: string }) => l.id.startsWith('hardEnd:')
    // The reminders (UX13) after all: they never push a line of the day – nor a change's „Cofnij” – into „⋯”; the check-in's line after
    // „jak zwykle” (D1069) and the plan's after „Zatwierdź” (D1109) stand in the reminder's place.
    const remind = (l: { id: string }) => /^(remind|checkinDone|morningDone|checkinAuto):/.test(l.id)
    // „Jak poszło?” and its lines after an answer (D911, T5063), „Jak minął dzień?” and its line after (D1067): after every other line of the day (a gap,
    // the computers' lines), before the hard end.
    // The day's line in place of „Koniec pracy?” (`asks`, D1106) keeps the question's place.
    const felt = (l: { id: string; asks?: string }) => /^felt(Said|Skip)?:/.test(l.id) || (DAY_LINE.test(l.id) && !l.asks)
    const rest = (l: { id: string }) => !hard(l) && !moved(l) && !remind(l) && !felt(l)
    v.lines = [...v.lines.filter(rest), ...v.lines.filter(felt), ...v.lines.filter(hard), ...v.lines.filter(moved), ...v.lines.filter(remind)]
  }

  /**
   * D1126, the phone only: the lines that answer a click say when it was (`BarLine.said`), for its `CLICK_UNDO_MS` – the row under the folded bar shows the newest of them. The ones that
   * stand longer in the bar – on the phone in its sheet „Teraz” („Zapisano: … · Cofnij” of a routine, „Przesunięto … · Cofnij” of a gap just closed) have it for those 10 s too, then the row is gone.
   */
  private saidView(mono: number): void {
    if (this.d.phone !== true) return
    const v = this.view!
    const at = new Map<string, number>()
    const said = (id: string, until: number, term = CLICK_UNDO_MS) => {
      if (until - term + CLICK_UNDO_MS > mono) at.set(id, until - term)
    }
    if (this.clickUndo) said(`clickUndo:${this.clickUndo.kind}:${this.clickUndo.seq}`, this.clickUndo.until)
    if (this.quickLine?.click != null) said(`clickUndo:request:${this.quickLine.batch}`, this.quickLine.click)
    // D1127: a pasted list too – the sheet it was pasted in is gone, its „Cofnij” stands under the line.
    else if (this.quickLine) said(`quick:${this.quickLine.batch}`, this.quickLine.until, UNDO_LINE_MS)
    if (this.feltLine) said(`${this.feltLine.kind}:${this.feltLine.day}:${this.feltLine.block}`, this.feltLine.until)
    if (this.dayClosed) said(`dayClosed:${this.dayClosed.day}`, this.dayClosed.until)
    if (this.dayCases) said(`dayCases:${this.dayCases.day}`, this.dayCases.until)
    if (this.checkinLine) said(`checkinDone:${this.checkinLine.day}`, this.checkinLine.until)
    if (this.morningLine) said(`morningDone:${this.morningLine.day}`, this.morningLine.until)
    if (this.stepsUndo) said(`${this.stepsUndo.kind}:${this.stepsUndo.block}`, this.stepsUndo.until, ROUTINE_UNDO_MS)
    const push = this.moved.get('push')
    if (push?.answer) said('moved:push', push.until, UNDO_LINE_MS)
    const variant = this.moved.get('variant')
    if (variant?.answer) said('moved:variant', variant.until, UNDO_LINE_MS)
    if (this.wokeLine) said(`wokeNow:${this.wokeLine.day}`, this.wokeLine.until, UNDO_LINE_MS)
    if (this.restLine) said(`restLate:${this.restLine.day}`, this.restLine.until, UNDO_LINE_MS)
    if (!at.size) return
    v.lines = v.lines.map((l) => (at.has(l.id) ? { ...l, said: at.get(l.id)! } : l))
    if (this.saidTimer) clearTimeout(this.saidTimer)
    this.saidTimer = setTimeout(() => void this.refresh(), Math.min(...at.values()) + CLICK_UNDO_MS - mono + 50)
    this.saidTimer.unref?.()
  }

  /**
   * The line after an answer of „Jak poszło?” – „<nazwa>: lżej · Zmień” – or after its „×” – „Bez oceny – zapytam w rytuale. · Oceń jednak” (D911): for
   * `CLICK_UNDO_MS` in the question's place (`linesLast`; on the phone „Cofnij” in place of „Zmień” – the answer taken back, D1126), while the bar shows its block's day or the day after (the day before's block asked of on
   * today's bar, T5067); never while hidden nor in the night. Also notes the question the view shows (`FeltMemory.saw`, T5066).
   */
  private feltView(mono: number, choice: { key: string; endAt: number } | null = null): void {
    const v = this.view!
    const asked = v.lines.find((l) => l.id.startsWith('felt:'))
    const key = asked ? asked.id.slice('felt:'.length) : null
    // T6135 (replaces T6134's rule): the question shown – noted (`saw`); none shown – the bar's choice (`feltChoice`) takes the place of the question
    // noted only when it goes ahead to a block ended later (`chose`: its question rated – also on another computer –, skipped, „mniej pytań”, a stable
    // category); back to a block ended earlier (a later end taken back) – nothing, the one noted stays (T5066: a question replaced never comes back).
    if (key != null) this.felt.saw(key, choice?.key === key ? choice.endAt : Number.NEGATIVE_INFINITY)
    else if (choice) this.felt.chose(choice.key, choice.endAt)
    const f = this.feltLine
    // The question of another block takes the place of the line after the previous answer – never two.
    const newer = f && key != null && key !== `${f.day}:${f.block}`
    const shown = f && v.day != null && (f.day === v.day || f.day === addDays(v.day, -1))
    if (f && (f.until <= mono || !shown || newer)) this.feltLine = null
    else if (f && !v.hidden && !v.night) {
      const action = f.kind === 'feltSkip' ? { id: 'rate', label: FELT_RATE_LABEL } : this.d.phone === true && f.written?.length ? { id: 'undo', label: 'Cofnij' } : { id: 'change', label: FELT_CHANGE_LABEL }
      v.lines = [...v.lines, { id: `${f.kind}:${f.day}:${f.block}`, text: f.text, actions: [action], dot: false }]
    }
  }

  /**
   * The day's one line (D1067, D1097, D1106) while „Rytuał” stands (`v.ritual`: after the end of work, today not closed, not the night); never while hidden:
   * „Jak minął dzień? · lżej · jak zwykle · ciężej” with the energy module on and blocks of the day to rate – the ritual card's question (D907, `feelShown`) –
   * and „9 według planu ▸” when blocks „bez zapisu” go with the answer (under it „Według planu i zamknij” – the close without an answer –, „Zamknij bez nich” and „Otwórz” – the ritual); with nothing to rate – „9 bloków
   * bez zapisu · Według planu i zamknij · Otwórz”, none without such blocks. „Koniec pracy?” standing then is this line (`asks`: its place, its dot, its
   * sighting): the answer ends the work too, „jeszcze pracuję ▸” unfolds its „Przerwa · Pracuję”. After the click – „Dzień zamknięty · <ocena> · 9 według planu ·
   * Cofnij” for `CLICK_UNDO_MS` on the same day, and beside it the sprawy left of „Dziś” (`dayCasesLine`, D1096).
   */
  private dayFeltView(m: NonNullable<WidgetEngine['model']>, mono: number): void {
    const v = this.view!
    const day = m.state.grid.date
    const c = this.dayClosed
    if (c && (c.until <= mono || c.day !== day)) this.dayClosed = null
    const left = this.dayCases
    if (left && (left.until <= mono || left.day !== day)) this.dayCases = null
    this.dayGone = []
    if (v.hidden || v.night) return
    const after = [
      ...(this.dayClosed ? [{ id: `dayClosed:${this.dayClosed.day}`, text: this.dayClosed.text, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }] : []),
      ...(this.dayCases ? [this.dayCasesLine(this.dayCases)] : [])
    ]
    v.lines = [...v.lines, ...after]
    if (this.dayClosed || !v.ritual || !this.d.closeDayFelt) return
    const gone = unrecordedBlocks(m.state)
    const rates = m.energy.enabled && feltItems(m.ctx, m.state).length > 0
    if (!rates && !gone.length) return
    this.dayGone = gone
    const open: BarAction = { id: 'open', label: 'Otwórz' }
    const plan: BarAction = { id: 'plan', label: this.d.phone ? CLOSE_BY_PLAN_PHONE_TEXT : CLOSE_BY_PLAN_TEXT, accent: true }
    const asked = v.lines.findIndex((l) => l.id.startsWith('workEnd:'))
    const question = asked >= 0 ? v.lines[asked]! : null
    // D1106: „Przerwa” and „Pracuję” of the question itself, in its own words; its „Tak” is the close.
    const working: BarAction[] = question ? [{ id: 'still', label: STILL_WORKING_TEXT, more: question.actions.filter((a) => a.id !== 'yes') }] : []
    const line = rates ? { id: `dayFelt:${day}`, text: DAY_FELT_TEXT, actions: [...this.dayAnswers(m, gone.length), ...(gone.length ? [{ id: 'byPlan', label: `${byPlanText(gone.length)} ▸`, more: [plan, { id: 'without', label: CLOSE_WITHOUT_TEXT }, open] }] : []), ...working] } : { id: `dayPlan:${day}`, text: unrecordedText(gone.length), actions: [plan, open, ...working] }
    if (question) v.lines = v.lines.map((l, i) => (i === asked ? { ...line, dot: question.dot, asks: question.id } : l))
    else v.lines = [...v.lines, { ...line, dot: false }]
  }

  /** The answers of the bar's „Jak minął dzień?”: the one that counts looks chosen, as on the card (D928, D1042) – yours, else the default „jak zwykle” (no word beside it on the bar); a reader hears what goes with them (D1097). */
  private dayAnswers(m: NonNullable<WidgetEngine['model']>, gone: number): BarAction[] {
    const own = clickedDayFelt(m.ctx.events)
    const pick = own ?? DEFAULT_FELT
    const withPlan = (words: string) => (gone ? `${words}, ${byPlanText(gone)}` : words)
    return FELT_COSTS.map((k): BarAction => {
      if (k === pick) return { id: k, label: FELT_TEXT[k], chosen: own ? 'own' : 'default', aria: withPlan(feltChosenAria(k, !own)) }
      return { id: k, label: FELT_TEXT[k], ...(gone ? { aria: withPlan(FELT_TEXT[k]) } : {}) }
    })
  }

  /** A click of the day's line (`dayFelt:`, `dayPlan:`): an answer or „Według planu i zamknij” closes the day, „Otwórz” – the ritual in the window, „Przerwa” / „Pracuję” – the question's own answers. */
  private async dayLineClick(line: string, day: string, act: string, from: ViewKind): Promise<void> {
    const shown = this.view?.lines.find((l) => l.id === line)
    // Only while the bar shows this line (a click of a line gone – the day closed meanwhile, in the window too – writes nothing).
    if (!shown) return
    if (act === 'open') return this.d.showMain('ritual')
    if (act === 'break' || act === 'working') return shown.asks ? this.actNow('line', `${shown.asks}|${act}`, from) : undefined
    const feel = (FELT_COSTS as readonly string[]).includes(act) ? (act as FeltCost) : null
    if (!feel && act !== 'plan' && act !== 'without') return
    return this.closeWithFelt(day, feel, { ...(act !== 'without' && this.dayGone.length ? { byPlan: [...this.dayGone] } : {}), ...(shown.asks ? { endWork: true } : {}) })
  }

  /** D1067, D1097: the day closed from the bar – with an answer (written first) or without one; refused – said, the line stays. One at a time. */
  private async closeWithFelt(day: string, feel: FeltCost | null, o: CloseOptions): Promise<void> {
    if (!this.d.closeDayFelt || this.closingDay) return
    this.closingDay = true
    try {
      let r: Awaited<ReturnType<NonNullable<WidgetDeps['closeDayFelt']>>>
      try {
        r = await this.d.closeDayFelt(day, feel, o)
      } catch (e) {
        r = { ok: false, why: e instanceof Error ? e.message : String(e), written: [] }
      }
      // Closed elsewhere just before (the window, the phone): the answer is written – it changed the closed day's answer, nothing failed.
      if (!r.ok && r.code === 'closed') {
        this.say(feel ? DAY_FELT_CLOSED_TEXT : DAY_ALREADY_CLOSED_TEXT, true)
        return this.refreshed()
      }
      if (!r.ok) {
        this.say(`Dzień się nie zamknął: ${r.why ?? 'spróbuj w oknie'}`)
        return this.refresh()
      }
      const until = this.mono + CLICK_UNDO_MS
      this.dayClosed = { day, text: dayClosedText(feel, r.confirmed ?? 0), written: r.written, until }
      this.dayCases = await this.casesLeft(day, until)
      setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
      await this.refreshed()
    } finally {
      this.closingDay = false
    }
  }

  /** D1067: „Cofnij” of „Dzień zamknięty · …” – only while that line stands; the close's own events taken back (the offer of the sprawy goes with its line). */
  private async undoDayClosed(day: string): Promise<void> {
    const c = this.dayClosed
    if (!c || c.day !== day || c.until <= this.mono || this.undoingClose || !this.d.undoCloseDay) return
    this.undoingClose = true
    try {
      const r = await this.d.undoCloseDay(day, c.written)
      // Taken back – the line goes, with the sprawy's question beside it; refused or failed – said, it stays for another „Cofnij” (T6466).
      if (r.ok) {
        if (this.dayClosed === c) this.dayClosed = null
        if (this.dayCases && !this.dayCases.moved) this.dayCases = null
      }
      if (!r.ok && r.why) this.say(r.why)
      else if (r.kept) this.say(CONFIRM_PAST_KEPT_TEXT, true)
      await this.refreshed()
    } finally {
      this.undoingClose = false
    }
  }

  /** D1096: the sprawy left of the day's „Dziś” once the bar closed it – none left, or none „Wszystkie jutro” takes: no line. A list not readable now – none either (nothing is lost: they go as ever, D383). */
  private async casesLeft(day: string, until: number): Promise<DayCases | null> {
    try {
      const back = (await this.d.folder()?.casesRitual(day))?.back ?? []
      const ids = tomorrowIds(back, day)
      return ids.length ? { day, left: back.length, ids, moved: null, until } : null
    } catch (e) {
      this.d.log('warn', 'pasek: spraw z „Dziś” nie da się teraz odczytać', e)
      return null
    }
  }

  /** D1096: „Niezrobione z „Dziś”: 2 · Wszystkie jutro (2) · Pokaż ▸” beside „Dzień zamknięty”; after its click „2 sprawy na jutro · Cofnij”. */
  private dayCasesLine(c: DayCases): WidgetView['lines'][number] {
    const id = `dayCases:${c.day}`
    if (c.moved) return { id, text: casesTomorrowText(c.moved.length), actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }
    return { id, text: casesLeftText(c.left), actions: [{ id: 'tomorrow', label: casesTomorrowLabel(c.ids.length) }, { id: 'open', label: 'Pokaż ▸' }], dot: false }
  }

  /** D1096: a click of that line – „Wszystkie jutro”, its „Cofnij”, „Pokaż ▸” (the ritual in the window, unfolded on its sprawy as the card's own); only while the line stands, one at a time. */
  private async dayCasesClick(day: string, act: string): Promise<void> {
    const c = this.dayCases
    if (!c || c.day !== day || c.until <= this.mono) return
    if (act === 'open') return this.d.showMain(RITUAL_CASES_PAGE)
    if (this.movingCases || (act === 'undo') !== (c.moved != null) || (act !== 'undo' && act !== 'tomorrow')) return
    this.movingCases = true
    try {
      if (c.moved) await this.casesBack(c, c.moved)
      else await this.casesTomorrow(c)
      await this.refreshed()
    } finally {
      this.movingCases = false
    }
  }

  /** „Wszystkie jutro (N)” (D1096): each sprawa as the folder has it now (`tomorrowStep` – one done or moved meanwhile stays out), all in one edit – the window's way (`tomorrowCases`). */
  private async casesTomorrow(c: DayCases): Promise<void> {
    const folder = this.d.folder()
    if (!folder) return
    const at = this.now
    const moved: MovedCase[] = []
    const entries: EditEntry[] = []
    for (const id of c.ids) {
      const rel = paths.record('request', id)
      const before = ((await folder.recordView(rel)) as RawRecord | undefined) ?? null
      const step = before ? tomorrowStep(before, c.day, at) : null
      const entry = before && step && 'raw' in step ? recordEdit(rel, before, step.raw) : null
      if (!before || !step || !('raw' in step) || !entry) continue
      moved.push({ rel, before, after: step.raw })
      entries.push(entry)
    }
    if (!entries.length) {
      this.dayCases = null
      return this.say('Tych spraw nie ma już na „Dziś”.', true)
    }
    const res = await this.d.edit(entries)
    if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say('Zmiana spotkała się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    this.dayCases = { ...c, moved, until: this.mono + CLICK_UNDO_MS }
    setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
  }

  /**
   * „Cofnij” of „Wszystkie jutro” (D1096): each sprawa back as it was – one changed since stays as you made it, and that is said (D529, `revertedRaw`).
   * The line goes once it is written; a read or a write that failed (said by `act`) leaves it for another „Cofnij” until its 10 s end (T6466, as `undoClickLine`).
   */
  private async casesBack(c: DayCases, moved: readonly MovedCase[]): Promise<void> {
    const folder = this.d.folder()
    if (!folder) return
    const entries: EditEntry[] = []
    let kept = 0
    for (const m of moved) {
      const now = ((await folder.recordView(m.rel)) as RawRecord | undefined) ?? null
      const back = now ? revertedRaw(now, m.before, m.after) : 'kept'
      if (back === 'kept') kept++
      const entry = now && typeof back === 'object' ? recordEdit(m.rel, now, back.raw) : null
      if (entry) entries.push(entry)
    }
    const res = entries.length ? await this.d.edit(entries) : []
    if (this.dayCases === c) this.dayCases = null
    if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say('Zmiana spotkała się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    else if (kept) this.say(keptText(kept, 'case'), true)
  }

  /**
   * D1069 (D571): last night was short – the card shows the questions with „tak” beforehand, so the check-in's line has only „pytania ▸”. The day before
   * counted as the window counts it for the card (`checkinNight` – `shortNightOf`), at most once per read of it and 5 min; not readable – no hint.
   */
  private async checkinNight(folder: DataFolder, day: string, now: number): Promise<boolean> {
    try {
      const at = await folder.checkinNightKey(day, now)
      if (at == null) return false
      if (this.nightMemo?.key !== at.key) this.nightMemo = { key: at.key, short: (await at.count()) != null }
      return this.nightMemo.short
    } catch (e) {
      this.d.log('warn', 'pasek: krótka noc nie policzyła się', e)
      return false
    }
  }

  /**
   * D1069: „Check-in: jak zwykle · Cofnij” for `CLICK_UNDO_MS` after the bar's „jak zwykle”, on the same day, in the place of its question – before the morning
   * plan's line, which stood under it already (D1109); never while hidden nor in the night.
   */
  private checkinView(m: NonNullable<WidgetEngine['model']>, mono: number): void {
    const v = this.view!
    const day = m.state.grid.date
    const c = this.checkinLine
    if (c && (c.until <= mono || c.day !== day)) this.checkinLine = null
    if (!this.checkinLine || v.hidden || v.night) return
    const plan = v.lines.filter((l) => l.id === reminderLineId(day, 'morning'))
    v.lines = [...v.lines.filter((l) => !plan.includes(l) && l.id !== reminderLineId(day, 'checkin')), { id: `checkinDone:${day}`, text: CHECKIN_USUAL_DONE_TEXT, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }, ...plan]
  }

  /** D1109: the morning of `day` as the bar's „Zatwierdź” would write it (`hub.morning.list`); null – not counted now: the line stands without that button. */
  private async morningList(day: string): Promise<BarMorning | null> {
    try {
      const m = (await this.d.morning?.()?.list(this.morningCard?.date === day && this.morningCard.skipDays)) ?? null
      this.morningFailing = false
      return m?.date === day ? m : null
    } catch (e) {
      if (!this.morningFailing) this.d.log('warn', 'pasek: plan poranny nie policzył się – zostaje „Otwórz”', e)
      this.morningFailing = true
      return null
    }
  }

  /**
   * D1109: an answer of yours chosen on the card waits there – for a row this morning still asks (one answered meanwhile elsewhere waits for nothing). A row with a
   * button of its own there (`why` – „Strona B” with the fixes of the week, D1129) holds none: its table unfolded is no answer.
   */
  private ownWaits({ date, write }: BarMorning): boolean {
    return this.morningCard?.date === date && this.morningCard.own.some((r) => r === QUEUE_ROW || write.rows.includes(r) || write.waits.some((x) => x.row === r && x.why == null))
  }

  /** The IPC `morningCard`: what the card holds now – known to the next click at once. */
  async morningCardSays(card: MorningCardState | null): Promise<void> {
    if (JSON.stringify(card) === JSON.stringify(this.morningCard)) return
    this.morningCard = card
    await this.refresh()
  }

  /**
   * D1109: „Plan poranny czeka · Zatwierdź · Otwórz · nie dziś” with what the click writes under it (`morningBarDetail`) – from the start of the reminder, also beside
   * „Jak się czujesz?” (then „Zatwierdź” writes the check-in „jak zwykle” too, as the card's; no „nie dziś” – it would put the check-in away). While it is written
   * „Zapisuję…”; then „Zapisano 5 odpowiedzi · Cofnij” for `CLICK_UNDO_MS` in the same place. Not counted now or your own answers waiting on the card – no
   * „Zatwierdź”. Never while hidden nor in the night.
   */
  private morningView(m: NonNullable<WidgetEngine['model']>, mono: number): void {
    const v = this.view!
    const day = m.state.grid.date
    const c = this.morningLine
    if (c && !c.undoing && (c.until <= mono || c.day !== day)) this.morningLine = null
    if (v.hidden || v.night) return
    const id = reminderLineId(day, 'morning')
    const checkin = reminderLineId(day, 'checkin')
    const done = `morningDone:${day}`
    // Its own place: the plan's line or the one after it, of the last view too (`morningShows`) – never two of an id.
    const at = v.lines.findIndex((l) => l.id === id || l.id === done)
    const put = (line: BarLine, instead: string[] = []) => {
      const gone = new Set([id, done, ...instead])
      const before = v.lines.slice(0, at < 0 ? v.lines.length : at)
      v.lines = [...before.filter((l) => !gone.has(l.id)), line, ...(at < 0 ? [] : v.lines.slice(at + 1).filter((l) => !gone.has(l.id)))]
    }
    const w = this.morningWriting
    if (w?.day === day) return put({ id, text: 'Plan poranny', detail: w.detail, actions: [{ id: 'writing', label: MORNING_WRITING_TEXT }], dot: false }, w.checkin ? [checkin] : [])
    if (this.morningLine) return put({ id: done, text: this.morningLine.text, actions: [{ id: 'undo', label: this.morningLine.undoing ? 'Cofam…' : 'Cofnij' }], dot: false })
    const now = this.morningNow
    if (!now) return
    const own = this.ownWaits(now)
    const said = morningBarDetail(now.write)
    const asked = v.lines.some((l) => l.id === checkin)
    const approve: BarAction[] = own ? [] : [{ id: 'approve', label: MORNING_APPROVE_TEXT, accent: true, aria: `${MORNING_APPROVE_TEXT}. ${said.whole}` }]
    const later: BarAction[] = asked ? [] : [{ id: 'notToday', label: 'nie dziś' }]
    put({
      id,
      text: MORNING_LINE_TEXT,
      detail: own ? MORNING_OWN_TEXT : said.text,
      actions: [...approve, { id: 'open', label: 'Otwórz' }, ...later],
      dot: false
    })
  }

  /** D1109: „Zatwierdź” of the plan's line – everything it said, written as the card writes it (`BarMorningPlan.approve`); what was not is said, what was has one „Cofnij”. */
  private async approveMorning(day: string): Promise<void> {
    const line = reminderLineId(day, 'morning')
    const shown = this.morningNow
    const plan = this.d.morning?.()
    if (!plan || !shown || shown.date !== day || this.morningWriting || !this.view?.lines.some((l) => l.id === line && l.actions.some((a) => a.id === 'approve'))) return
    if (this.ownWaits(shown)) {
      this.say(MORNING_OWN_TEXT)
      return this.refresh()
    }
    const said = morningBarDetail(shown.write)
    this.morningWriting = { day, checkin: shown.write.checkin != null, detail: said.text }
    const whys = new Set<string>()
    this.morningShows()
    try {
      const done = await plan.approve(shown, (why) => whys.add(why))
      if (done) {
        this.morningLine = { day, done, text: done.text, until: this.mono + CLICK_UNDO_MS, undoing: false }
        setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
      }
    } finally {
      this.morningWriting = null
    }
    if (whys.size) this.say([...whys].join(' '))
    await this.refreshed()
  }

  /** The click seen at once („Zapisuję…”, „Cofam…”): the last view with this line changed – no count of the day between the click and its writes. */
  private morningShows(): void {
    if (!this.model || !this.view) return
    this.morningView(this.model, this.mono)
    this.emitView(this.current())
  }

  /** D1109: „Cofnij” of the line after it – all of the click taken back; what could not be now stays under the line for another try, what changed since stays and is said. */
  private async undoMorning(day: string): Promise<void> {
    const c = this.morningLine
    const plan = this.d.morning?.()
    if (!c || !plan || c.day !== day || c.undoing || c.until <= this.mono) return
    c.undoing = true
    const whys = new Set<string>()
    this.morningShows()
    try {
      const r = await plan.undo(c.done, (why) => whys.add(why))
      if (r === 'left') {
        c.text = MORNING_UNDO_LEFT
        c.until = this.mono + CLICK_UNDO_MS
        setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
      } else if (this.morningLine === c) this.morningLine = null
      if (r === 'part') whys.add(MORNING_PART_BACK)
    } finally {
      c.undoing = false
    }
    if (whys.size) this.say([...whys].join(' '))
    await this.refreshed()
  }

  /**
   * D1069: „jak zwykle” of „Jak się czujesz?” – the check-in of eight „nie” written by the folder in its turn (the window's „Zapisz” of eight „nie”
   * writes the same); refused (written meanwhile in the window, the energy off) – said, the line goes with the view. One at a time, only while the bar
   * shows the line with „jak zwykle” (after a short night it has none; a click of a line gone writes nothing).
   */
  private async checkinUsual(day: string): Promise<void> {
    const line = reminderLineId(day, 'checkin')
    if (this.checkingIn || this.morningWriting?.checkin || !this.view?.lines.some((l) => l.id === line && l.actions.some((a) => a.id === 'usual'))) return
    const folder = this.d.folder()
    if (!folder) return
    this.checkingIn = true
    try {
      let r: CheckinWriteResult
      try {
        r = await (this.d.checkin ? this.d.checkin(day) : folder.barCheckin(day))
      } catch (e) {
        r = { ok: false, why: e instanceof Error ? e.message : String(e), written: [] }
      }
      if (!r.ok) {
        // Written elsewhere just before (the window, another computer): nothing failed – said calmly.
        this.say(r.code === 'done' && r.why ? r.why.charAt(0).toUpperCase() + r.why.slice(1) : `Nie zapisano check-inu: ${r.why ?? 'spróbuj w oknie'}`, r.code === 'done')
        return this.refresh()
      }
      this.checkinLine = { day, written: r.written, until: this.mono + CLICK_UNDO_MS }
      setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
      await this.refreshed()
    } finally {
      this.checkingIn = false
    }
  }

  /** D1069: „Cofnij” of „Check-in: jak zwykle” – only while that line stands; the check-in it wrote taken back (the line „Jak się czujesz?” comes back in its time). */
  private async undoCheckinLine(day: string): Promise<void> {
    const c = this.checkinLine
    const folder = this.d.folder()
    if (!c || c.day !== day || c.until <= this.mono || this.checkingIn || !folder) return
    this.checkingIn = true
    try {
      let r: { ok: boolean; why: string | null }
      try {
        r = await (this.d.undoCheckin ? this.d.undoCheckin(day, c.written) : folder.barCheckinUndo(day, c.written))
      } catch (e) {
        r = { ok: false, why: e instanceof Error ? e.message : String(e) }
      }
      // Taken back – the line goes; refused or failed – said, the line stays for another „Cofnij” until its 10 s end (as `undoClickLine`).
      if (r.ok && this.checkinLine === c) this.checkinLine = null
      if (!r.ok) this.say(`Nie cofnięto: ${r.why ?? 'spróbuj w oknie'}`)
      await this.refreshed()
    } finally {
      this.checkingIn = false
    }
  }

  /** The line after an answer or „×” of „Jak poszło?” (D911) – one at a time: the newer takes the place of the older. */
  private feltSaid(kind: FeltLine['kind'], day: string, block: string, text: string, written?: string[]): void {
    this.feltLine = { kind, day, block, text, until: this.mono + CLICK_UNDO_MS, ...(written ? { written } : {}) }
    setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
  }

  /** The day (bar's or the day before – T5067) the model counted that block `day` is of: its context and state; null – neither. */
  private feltDayOf(day: string): { ctx: DayContext; state: DayState } | null {
    const m = this.model
    if (!m) return null
    if (m.state.grid.date === day) return m
    return m.feltBefore?.state.grid.date === day ? m.feltBefore : null
  }

  /**
   * An answer of „Jak poszło: <nazwa>?” (D911): `lighter` / `usual` / `heavier` – `block.felt` `src: 'bar'` judged and written by the folder in its turn
   * on the block's day (`barFelt`: the day closed or frozen, the energy module off, the block running again – refused, the bar says why and the question
   * stays); then „<nazwa>: lżej · Zmień”. „×” (`skip`) writes nothing: this bar puts the question away (T5061) – „Bez oceny – zapytam w rytuale. · Oceń
   * jednak”; „×” of a question „Zmień” asked again only closes it (the block keeps its rating).
   */
  private async answerFelt(line: string, act: string): Promise<void> {
    const key = line.slice('felt:'.length)
    const at = feltLineOf(key)
    if (!at) return
    const day = this.feltDayOf(at.day)
    const names = this.names
    const name = (day && names ? nameById(at.block, namingOf(day.ctx, day.state.facts), names) : null) ?? 'blok'
    if (act === 'skip') {
      const rated = this.felt.isAgain(key) && ownFelts(day?.ctx.events ?? []).has(at.block)
      this.felt.settled(key)
      if (!rated) {
        this.felt.skip(key)
        this.feltSaid('feltSkip', at.day, at.block, FELT_SKIPPED_TEXT)
      }
      return this.refresh()
    }
    if (!(FELT_COSTS as readonly string[]).includes(act)) return
    const feel = act as FeltCost
    const c: BarFeltClick = { day: at.day, block: at.block, feel, at: this.now }
    // The hub's way when given (the windows hear the rating); else the folder's own – without one, nothing to write to.
    const folder = this.d.felt ? null : this.d.folder()
    const r: BarFeltResult = this.d.felt ? await this.d.felt(c) : folder ? await folder.barFelt(c) : { ok: false, why: 'folder danych nie jest otwarty' }
    if (!r.ok) {
      this.say(`Nie zapisano: ${r.why}`)
      return this.refresh()
    }
    this.felt.settled(key)
    this.feltSaid('feltSaid', at.day, at.block, feltSaidText(name, feel), r.written)
    // The view counted after the write: the question gone at once.
    await this.refreshed()
  }

  /**
   * The line `kind` of „Jak poszło?” of the block `id` (`<dzień>:<blok>`) stands now (T5174, T5153, T5157): this bar's line of that block, its 10 s not
   * over (`until`, before a refresh took it away), the view of a day counted (`model`) – the block's day or the day after it – and neither hidden
   * („Odcinam się”) nor in the night – as `feltView` draws it.
   */
  private feltLineStands(kind: FeltLine['kind'], id: string): boolean {
    const at = feltLineOf(id)
    const f = this.feltLine
    const v = this.view
    if (!at || !f || !v || !this.model || v.day == null || v.hidden || v.night) return false
    return f.kind === kind && f.day === at.day && f.block === at.block && f.until > this.mono && (f.day === v.day || f.day === addDays(v.day, -1))
  }

  /** „Zmień” of the line after an answer (D911): the question of that block again on this bar – nothing written; only while that line stands (`feltLineStands`). */
  private feltChange(id: string): Promise<void> {
    if (this.feltLineStands('feltSaid', id)) {
      this.feltLine = null
      this.felt.change(id, this.now)
    }
    return this.refresh()
  }

  /**
   * D1126: „Cofnij” of the phone's line after an answer – its rating taken back (an `undo`, as of any click: `undoClick`), the question of that block on this bar again; only while
   * that line stands (`feltLineStands`). Refused or failed – said, the line stays to its end.
   */
  private async feltUndo(id: string): Promise<void> {
    const f = this.feltLine
    if (!f?.written?.length || !this.feltLineStands('feltSaid', id)) return this.refresh()
    const r = await this.d.timer({ a: 'undoClick', ids: f.written, day: f.day })
    if (r.ok) {
      if (this.feltLine === f) this.feltLine = null
      this.felt.unskip(id, this.now)
    } else if (r.why) this.say(r.why)
    await this.refreshed()
  }

  /**
   * „Oceń jednak” of the line after „×” (D911): the question back on this bar – only while that line stands (T5174, T5153, as „Zmień”): a late click (a view
   * sent before the line went, its 10 s over before the bar drew it away, the bar hidden or in the night since) does nothing.
   */
  private feltUnskip(id: string): Promise<void> {
    if (this.feltLineStands('feltSkip', id)) {
      this.feltLine = null
      this.felt.unskip(id, this.now)
    }
    return this.refresh()
  }

  /** A day not counted now while the folder is away: the changes waiting for it still say so (A3-07). */
  private awayView(folder: DataFolder): void {
    const v = this.view!
    const s = folder.syncState(this.now)
    if (!s.unsynced) return
    v.lines = [...v.lines, ...syncLines({ ...NO_SYNC, unsynced: s.unsynced, folderAway: s.folderAway }, this.now, logicalDayOf(this.now))]
  }

  /** The marker closed – „Zostaw” or a variant done: every cause holding now with it (it never comes back for them). */
  private closeCauses(cause: VariantCause): void {
    for (const c of [cause, ...this.causesNow]) {
      this.markerShown.delete(c.id)
      this.markerDone.add(c.id)
    }
  }

  /**
   * The panel of variants opened (the marker, or „Przestaw plan” without it): counted now for its cause, with „Ułóż pod
   * energię” before its last „Zostaw” when today's order can clearly raise the lowest energy (D369, D374, T612) – also without
   * a cause (then with „Zostaw plan”). Neither – the plan fits.
   */
  private async openVariants(from: ViewKind): Promise<void> {
    const m = this.model
    const names = this.names
    if (!m || !names) return
    const cause = this.markerNow ?? planCause(m.state, m.energy, this.now)
    const naming = namingOf(m.ctx, m.state.facts)
    const nameOf = (b: BlockInfo) => nameById(b.id, naming, names)
    // Only the day that is today (a bar still on yesterday's block through 04:00 has none).
    const order = m.state.grid.date === logicalDayOf(this.now) ? energyOrderVariant(m.ctx, m.state, m.energy, nameOf) : null
    if (!cause && !order) {
      this.say('Plan się mieści – nie ma czego przestawiać.')
      return this.refresh()
    }
    const variants = cause ? variantsFor(m.ctx, m.state, cause, nameOf) : [keepPlan(m.ctx, m.state)]
    if (order) variants.splice(variants.length - 1, 0, order)
    // The window that asked (the sound's and the quick window never do): the icon's panel closes only its own (C8).
    this.panel = { cause, variants, by: from === 'panel' || from === 'bar' ? from : 'main' }
    return this.refresh()
  }

  /**
   * A variant clicked by its id (D313): the plan changes at once – the days' files as edits through the hub (the windows
   * see it at once; a block moved to tomorrow goes there, a regeneration of a variant of energy starts) – and the bar keeps
   * „Przestawiono: … · Cofnij”; „Zostaw” (no change) closes the panel and the marker. Its causes are done once the plan
   * changed (a refused edit leaves the marker) – not by a variant that mends none of them (`mends: false` – „Ułóż pod
   * energię”, D379, T614: the marker stays while its cause holds). A variant whose edit came out empty (the plan already
   * so, made elsewhere) writes nothing and leaves the line of an earlier change with its „Cofnij”: one of the cause closes
   * its causes as before (D313, T623), „Ułóż pod energię” says „Plan już jest tak ułożony.” (D378, T618).
   */
  private async pickVariant(id: string | undefined): Promise<void> {
    const p = this.panel
    const m = this.model
    const folder = this.d.folder()
    const v = p?.variants.find((x) => x.id === id)
    if (!p || !v || !m || !folder) return
    this.panel = null
    if (!v.changes.length) {
      if (p.cause) this.closeCauses(p.cause)
      return this.refresh()
    }
    const day = m.state.grid.date
    const next = addDays(day, 1)
    const rels = [paths.day(day), paths.day(next)] as const
    const before = await Promise.all(rels.map(async (rel) => ((await folder.recordView(rel)) as RawRecord | undefined) ?? null))
    const after = applyVariant(m.ctx, before[0]!, before[1]!, v, next, m.state.facts)
    const made = [after.today, after.tomorrow]
    const both = rels.flatMap((rel, k) => {
      const entry = recordEdit(rel, before[k]!, made[k]!)
      return entry ? [{ entry, made: made[k]! }] : []
    })
    if (!both.length) {
      if (v.mends === false) this.say(PLAN_ALREADY)
      else if (p.cause) this.closeCauses(p.cause)
      return this.refresh()
    }
    // A block to tomorrow (T969, as T952): tomorrow is the owner of the edit, today's half that lets it go goes with it – a
    // question about tomorrow keeps today waiting („theirs” takes both), so the block never stands on neither day.
    const pair = both.length === 2 && v.changes.some((c) => c.k === 'tomorrow')
    const edits = pair ? [both[1]!, both[0]!] : both
    const out = await this.d.edit(pair ? [edits[0]!.entry, { ...edits[1]!.entry, after: [0] }] : edits.map((x) => x.entry))
    if (out.some((o) => o.status !== 'applied' && o.status !== 'waiting')) {
      this.say('Wariant spotkał się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
      return this.refresh()
    }
    if (p.cause && v.mends !== false) this.closeCauses(p.cause)
    let started: string | null = null
    if (after.start) {
      const r = await this.d.timer({ a: 'start', block: after.start, day })
      if (r.ok) started = after.start
      else if (r.why) this.say(r.why)
    }
    this.moved.set('variant', { text: `Przestawiono: ${v.label}`, day, edits, started, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq, pair, answer: true })
    return this.refresh()
  }

  /**
   * Blocks pushed apart in the main window (D367) – `count` blocks, written by the window as one edit of the day's file
   * (`edit`, `made` – the file it created): the bar keeps „Przesunięto N bloków · Cofnij” as after a variant (D313), its
   * „Cofnij” taking that edit back the same way (T502) – beside a variant's line, which stays – and the push checks the
   * marker of variants of today by its own conditions (`variantCauses`). The state is set before the bar is counted again
   * (the promise is that count). `line` false (D400, a „Dodaj” of the week – its one „Cofnij” is in the window): the
   * trigger of the marker only, no line.
   */
  pushed(day: string, count: number, edit: { entry: EditEntry; made: RawRecord | null }, line = true): Promise<void> {
    if (count < 1) return Promise.resolve()
    const now = this.now
    if (line) this.moved.set('push', { text: pushedText(count), day, edits: [edit], started: null, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq })
    this.pushes.push({ day, trigger: { id: `push:${now}`, at: now } })
    return this.refresh()
  }

  /**
   * „Ułóż pod energię” clicked in the morning plan (D369): the window saved the new order as one edit of today's file
   * (`edit`, `made` – the file it created); the bar keeps „Przestawiono: <label> · Cofnij” as after a variant picked in it
   * (D313) – its „Cofnij” takes that edit back the same way (T502). No trigger of the marker: after the approval the variant
   * adds no extension, before it the end of work stays within the day's maximum (T617) – the marker's own conditions are
   * checked at its usual triggers. An open panel of variants closes (D379, T614): its variants were counted on the plan before
   * the change.
   */
  arranged(day: string, label: string, edit: { entry: EditEntry; made: RawRecord | null }): Promise<void> {
    this.panel = null
    this.moved.set('variant', { text: `Przestawiono: ${label}`, day, edits: [edit], started: null, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq })
    return this.refresh()
  }

  /**
   * „Cofnij” of a variant (T502) or of a push (D367): its own edits taken back (a field changed since is a question, a file
   * it created goes only while it is as it made it); a regeneration a variant started ends now. The other line stays.
   */
  private async undoMoved(kind: 'variant' | 'push'): Promise<void> {
    const mv = this.moved.get(kind)
    const folder = this.d.folder()
    if (!mv || !folder) return
    this.moved.delete(kind)
    if (mv.started) await this.d.timer({ a: 'finish', block: mv.started, day: mv.day })
    let back: EditEntry[] = []
    let kept = false
    for (const x of mv.edits) {
      const now = ((await folder.recordView(x.entry.rel)) as RawRecord | undefined) ?? null
      // A field changed since is a question – except in a move to tomorrow, which goes back only as it left both days.
      const inv = !mv.pair || editStands(x.entry, now, x.made) ? inverseEdit(x.entry, now, x.made) : null
      if (inv) back.push(inv)
      else kept = true
    }
    // A move to tomorrow goes back whole (T969, as T953): today's half that brings it back is the owner, tomorrow's goes with
    // it; one of them changed since – both stay.
    if (mv.pair) back = kept ? [] : [back[1]!, { ...back[0]!, after: [0] }]
    const out = back.length ? await this.d.edit(back) : []
    if (kept || out.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say(`Część planu zmieniła się od ${kind === 'push' ? 'przesunięcia' : 'wariantu'} – zostaje tak, jak jest teraz.`)
    return this.refresh()
  }

  /**
   * The notifications on by default (D230): 5 min before a block waiting for „Zacznij” and before classes and the commute
   * (not before an online lecture, D237; none in the class mode, D236, nor during stationary classes and the commute),
   * the hard end of projects (a project runs, or it passed in a project or in time to explain after one within the hour),
   * a pool at the reserve (the message of its first descent of the day), the reminders of the morning plan and of the ritual
   * (D565 P21, UX13). Each once: its id goes to the day's log.
   */
  private async notices(folder: DataFolder, m: Awaited<ReturnType<DataFolder['widgetModel']>>, name: (b: Parameters<typeof blockName>[0]) => string, now: number, modes: Modes, t: TimerNow, current: HardEndNow | null, prefs: ModePrefs, ritualFrom: string | null): Promise<void> {
    const on = this.d.notices()
    const view = this.view
    if (!view || view.hidden || view.night || view.recording) return
    const { state } = m
    const date = state.grid.date
    const shown = new Set(m.ctx.events.filter((e) => e.k === 'notice.shown').map((e) => (e as unknown as { notice: string }).notice))
    const running = [t.fg, ...t.bg].filter((x) => x != null)
    const inClass = running.some((x) => x!.info.rules.classMode || x!.info.rules.kind === 'commute')
    const out: NotifyIn[] = []
    const byId = new Map(state.blocks.map((b) => [b.id, b]))
    if (on.start5 && !inClass) {
      for (const b of state.blocks) {
        const f = state.facts.blocks.get(b.id)
        if (!b.inPlan || (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null))) continue
        const classLike = b.rules.kind === 'remoteClass' || b.rules.kind === 'commute'
        if (!b.waits && !classLike) continue
        const span = plannedSpan(b, byId)
        if (!span) continue
        const start = atOf(state.grid, span.start)
        if (now < start - 5 * MIN || now >= start) continue
        const clock = clockOf(start)
        const p = m.ctx.plan.find((x) => x.id === b.id)
        out.push({ id: `notice:${date}:start5:${b.id}:${span.start}`, title: `${p ? name(p) : b.categoryId} o ${clock}`, body: b.waits ? 'Za 5 min – „Zacznij” czeka w pasku.' : 'Za 5 min.', line: `wait:${b.id}`, day: date })
      }
    }
    // The hard end (D228, D230): the notification comes while it is current as the bar's line is (`hardEndCurrent`: a
    // project runs, or the time to explain after one waits for your answer), and for the message of the minute it passed
    // in when a project ended in it with no time to explain after (`hardEndMessage`) – the line does not last then. A
    // project running comes at any time; the rest within an hour of the pass – never hours late (the app started, the
    // notice turned on) – counted from the later of the pass and the end of the class mode that lasted in or after its
    // minute (D355: the mode holds it back; the end comes from the day's facts, so a restart or another leader tells the
    // same). Never when „mniej pytań” was on in the minute it passed in or is on now (D134: no notification, not a later one).
    const passed = current?.passed ?? hardEndMessage(state, t)
    const waiting = new Set<string>()
    if (on.hardEnd && passed != null && !modes.fewer && !fewerAt(m.ctx.events, state.grid, passed)) {
      const id = `notice:${date}:hardEnd:-:${passed}`
      const classEnd = modes.classMode ? null : classModeEnd(state, passed, prefs)
      const since = classEnd != null && Number.isFinite(classEnd) ? Math.max(passed, classEnd) : passed
      if (current?.projectRuns || atOf(state.grid, since) >= now - 60 * MIN) {
        out.push({ id, title: 'Twardy koniec projektów', body: 'Minimum regeneracji potrzebuje teraz czasu do pory snu.', line: null, day: date })
        // In the class mode it waits (D355), its retry too: it comes after the mode.
        if (modes.classMode) waiting.add(id)
      }
    }
    // In a session or a class the reserve shows only in the colour, with „mniej pytań” its message is a quiet line – no
    // notification in any quiet mode (spec „Model energii”, D326).
    // As the bar's line of the reserve (`reserveDescents`): the day's descents (their ids – the leader's and the game's), the colour today's (D688).
    if (on.reserve && !view.quiet) {
      for (const d of reserveDescents(state, m.ctx.events, m.energy, m.drawn)) {
        const line = reserveMessageId(date, d.pool, d.lineAt)
        // Not once the pool is above the reserve again or its line was answered („Zacznij”, „nie dziś” – here or elsewhere); its age from the
        // descent's own minute (the line's may be an earlier one of the pool – `lineAt`).
        if (atOf(state.grid, d.at) < now - 60 * MIN || answered(m.ctx.events, line)) continue
        // One notification a pool a day (its id without the minute): a descent of the facts after the drawing's never brings a second – nor one
        // shown under the id of a version before (`notice:<dzień>:reserve:<pula>:<minuta>`, another computer, the update day).
        const id = `notice:${date}:reserve:${d.pool}`
        if ([...shown].some((x) => x === id || x.startsWith(`${id}:`))) continue
        // Its click opens the panel on the reserve's line – the sighting that counts (D241, A4-04).
        out.push({ id, title: 'Energia na poziomie rezerwy', body: `${POOL_TEXT[d.pool]} – czas na regenerację.`, line, day: date })
      }
    }
    // The reminders of the morning plan and of the ritual (D565 P21, UX13): while their line holds (`remindersDue` – none in
    // a session, classes, the night), within an hour of their moment – never hours late. „mniej pytań” now or in the minute of
    // the moment: only the line (as the hard end, D134 – no notification later either).
    if (on.reminders) {
      for (const r of remindersDue({ ctx: m.ctx, state, now, modes, ritualFrom, energyOn: m.energy.enabled, timer: t })) {
        if (r.quiet || fewerAt(m.ctx.events, state.grid, idxOf(state.grid, r.at)) || now >= r.at + REMINDER_NOTICE_MIN * MIN) continue
        const w = reminderWords(r, state)
        out.push({ id: `notice:${date}:remind:${r.kind}`, title: w.title, body: w.body, line: r.line, day: date })
      }
    }
    // The state of notifications – one read of the helper per refresh, only when a notification needs it. Windows takes
    // them when it „accepts”; an unread state (`unknown`) never holds a notification back.
    let reads: Promise<string> | null = null
    const notifState = () => (reads ??= this.d.notificationState?.() ?? Promise.resolve('accepts'))
    // Not taken by Windows (its state held them – a full screen, a presentation – or showing it failed): once more, with
    // the same id and time, when it takes them again and you are here, while the notification still holds and its line
    // was not seen meanwhile (A4-07).
    const seen = new Set(m.ctx.events.filter((e) => e.k === 'question.seen').map((e) => (e as unknown as { question: string }).question))
    // One waiting for the end of the class mode keeps its retry meanwhile (spec „Powiadomienia i dźwięki”: while current).
    const kept = out.filter((n) => this.notTaken.has(n.id) && !(n.line && seen.has(n.line)))
    const held = kept.filter((n) => !waiting.has(n.id))
    for (const id of [...this.notTaken]) if (!kept.some((n) => n.id === id)) this.notTaken.delete(id)
    for (const id of [...this.retried]) if (!out.some((n) => n.id === id)) this.retried.delete(id)
    if (held.length && (this.d.present?.() ?? true) && takesNotifications(await notifState())) {
      for (const n of held) {
        this.notTaken.delete(n.id)
        this.retried.add(n.id)
        // Its failure is said by id too: the log tells whether the retry came up (E8j.2).
        const ok = this.d.notify(n, () => this.d.log('info', `ponowione powiadomienie też nieprzyjęte: ${n.id}`))
        this.d.log('info', ok ? `powiadomienie ponowione: ${n.id}` : `ponowienie powiadomienia odrzucone: ${n.id}`)
      }
    }
    const fresh = out.filter((n) => !shown.has(n.id) && !waiting.has(n.id))
    if (!fresh.length) return
    const stateNow = await notifState()
    for (const n of fresh) {
      const ok = this.d.notify(n, () => this.holdBack(n, 'odrzucone przy pokazaniu'))
      // Refused at once (an error of Windows): written like one shown, so only the way above tries it again – once.
      if (!ok && !this.notTaken.has(n.id)) continue
      folder.markNotice(date, n.id, now)
      if (!takesNotifications(stateNow)) this.holdBack(n, `stan powiadomień ${stateNow}`)
    }
  }

  /** Notifications Windows did not take (by id): each comes once more (A4-07). */
  private readonly notTaken = new Set<string>()
  /** Notifications already shown once more (by id, while they hold): a late failure of the first showing does not bring a
   *  second retry (A4-07 – once). */
  private readonly retried = new Set<string>()

  /** Keeps a notification for its one retry; its line in the log comes once per notification, not per refresh (F2). */
  private holdBack(n: NotifyIn, reason: string): void {
    if (this.notTaken.has(n.id) || this.retried.has(n.id)) return
    this.notTaken.add(n.id)
    this.d.log('info', `powiadomienie nieprzyjęte przez Windows: ${n.id} (${reason}) – ponowię raz`)
  }

  /** The way of a break: from the screen after a project, else the lowest cost in the lowest pool (spec „Timer”). */
  /**
   * A line's regeneration started (the reserve's message, a break): the start first – the line is answered only once it
   * started, never hidden with nothing running. From the reserve's message the approved boundary moves by the length of
   * the regeneration while work is still ahead in the forecast, at most to the maximum – the rest never costs the
   * boundary's reward (spec „Model energii”).
   */
  private async startFromLine(line: string, day: string | undefined, click: TimerIn & { durationMin: number }, answer: string, moveBoundary: boolean, what: string): Promise<void> {
    const before = this.model
    const r = await this.d.timer({ ...click, day })
    if (!r.ok) {
      this.say(r.why ?? 'regeneracja nie zaczęła się')
      return this.refresh()
    }
    const mark = await this.d.timer({ a: 'mark', question: line, answer, day })
    const ids = [...(r.wrote?.ids ?? []), ...(mark.wrote?.ids ?? [])]
    const s = before?.state
    const folder = this.d.folder()
    if (moveBoundary && s && day && folder && s.boundary.approved != null && s.forecastWorkEnd != null && s.now < s.forecastWorkEnd) {
      const to = Math.min(s.boundary.max, s.boundary.approved + click.durationMin)
      if (to > s.boundary.approved)
        await folder.userEvents([{ k: 'boundary.approve', day, boundary: atOf(s.grid, to), auto: s.boundary.auto, plan: before!.ctx.plan.map((b) => b.id) }]).then(
          (moved) => void ids.push(...moved),
          (e) => this.d.log('warn', 'przesunięcie granicy po regeneracji z komunikatu', e)
        )
    }
    // D1126: the phone's „Cofnij” takes back the start, the answer and the boundary moved with it.
    if (r.wrote) this.answerDone(this.d.phone === true ? startedLineText(what) : null, { day: r.wrote.day, ids })
    await this.refresh()
  }

  private breakWay(): string | null {
    const m = this.model
    if (!m) return null
    const t = timerNow(m.state)
    if (t.fg?.info.isProject) return 'przerwa-od-ekranu'
    const now = m.energy.known ? m.energy.now : null
    if (!now) return null
    const lowest = [...POOLS].sort((a: Pool, b: Pool) => now[a] - now[b])[0]!
    return suggestRegen(m.state.settings, lowest)
  }

  /**
   * A click of the bar (`from`: which window). A refused or failed one says why in the bar for a few seconds – and, 1.43.0, the result goes back to the
   * caller (the main window's panel and menu say a refusal themselves: the bar may be hidden); null – nothing to say (a double click dropped, no click).
   */
  async act(action: string, arg: string | undefined, from: ViewKind): Promise<WidgetActResult | null> {
    // D1121: what was accepted beside the bar's field, kept for the title sent right after it; any other click forgets it.
    const like = this.nextLike
    const asRequest = this.nextAsRequest
    this.nextLike = undefined
    this.nextAsRequest = false
    // D1121, D1122: what goes with the title of the field comes in a call of its own right before its `quickAdd`.
    if (action === 'quickLike') {
      this.nextLike = likeFromArg(arg ?? '')
      return null
    }
    if (action === 'quickAsRequest') {
      this.nextAsRequest = true
      return null
    }
    const key = `${action}|${arg ?? ''}`
    // Two clicks within 0.5 s are one – also the second click of a cost that comes too soon after its first. On the
    // monotonic clock: a wall clock set back or forward meanwhile (time sync) neither drops a click nor lets a double one through.
    const at = this.mono
    // A step of „Koszt ▸” (D585) is an intent of its own, as a step of ±5 min: quick clicks of it all count (the bar's button drops the
    // second click of a double click on anything else, C8).
    const steps = action === 'cost'
    // The second of the two hears what the first did (D1127): refused, it is refused too – the phone's sheet never takes it for a click that went through.
    if (!steps && ((this.lastClick.key === key && at - this.lastClick.at < DOUBLE_MS) || (action === 'confirm' && this.pending && at - (this.pending.until - CONFIRM_MS) < DOUBLE_MS))) return this.sheetHears(null, this.lastClick.noted)
    const noted = this.note
    // A click of the bar itself (the desktop bar's background) is no action: it never parts the two clicks of one (A7-01).
    if (action !== 'barClick' && !steps) this.lastClick = { key, at, noted }
    const said: { r: WidgetActResult | null } = { r: null }
    // The steps of „Koszt ▸” go one after another quickly – each shows its own numbers.
    const holds = !steps
    if (holds) this.clicks = { ...this.clicks, open: this.clicks.open + 1, at }
    try {
      await this.actNow(action, arg, from, (r) => (said.r = r), like, asRequest)
    } catch (e) {
      this.setPending(null)
      // Review xhigh r4, control high: a click its timer already wrote stays written (what failed came after – the bar's view, its line): the window
      // hears „written” and the bar says no „Nie zapisano” – the log has it.
      if (!said.r?.ok) {
        const why = `Nie zapisano: ${e instanceof Error ? e.message : String(e)}`
        this.say(why)
        said.r = { ok: false, why }
      }
      this.d.log('warn', `pasek: ${action}`, e)
      await this.refresh()
    } finally {
      if (holds) this.clicks.open--
      // One counted now again (the click's write came into a refresh) sends its own view.
      if (this.clicks.held && this.clicks.open === 0 && !this.running) this.emitView(this.current())
    }
    return this.sheetHears(said.r, noted)
  }

  /**
   * D1127, the phone only: its sheet „Teraz” closes by the answer of a click, so it hears two things a computer's window reads off the bar – a refusal only the bar's note says
   * (`noted` – the note before the click: a signal, a title, „Koszt ▸”, a routine) and a cost that waits for „Potwierdź” (`waits`: the sheet shows it and stays).
   */
  private sheetHears(r: WidgetActResult | null, noted: WidgetEngine['note']): WidgetActResult | null {
    if (this.d.phone !== true) return r
    const said = r ?? (this.note && this.note !== noted && !this.note.ok ? { ok: false, why: this.note.text } : null)
    return this.pending && this.pending.until > this.mono ? { ...(said ?? { ok: true, why: null }), waits: true } : said
  }

  /**
   * One of your global shortcuts of the bar pressed (D1116): a click of the button on view now (`barKeyClick` – the desktop bar's), with everything a click does (its cost
   * waits for „Potwierdź”, its refusal says why) but what a click of the bar itself is: it shows you no question and the foreground stays the other program's. After it
   * the bar always has a line with „Cofnij” – also of a start, a resume and a request's end, which a click of a computer's bar leaves without one. None on view – nothing.
   */
  async key(kind: BarKey): Promise<void> {
    if (this.keyNow) return
    const click = barKeyClick(kind, this.current(), this.pending?.key ?? null)
    if (!click) return
    this.keyNow = kind
    try {
      await this.act(click.action, click.arg, 'main')
    } finally {
      this.keyNow = null
    }
  }

  /** D1116: what the last shortcut did, in the view for the icon's tooltip (`iconTip`) – while its cost, its refusal or its line stands. */
  private keySaidView(): void {
    const v = this.view!
    const u = this.clickUndo
    const said =
      v.pending && this.pending?.key ? keySaidText(v.pending.text, 'cost') : v.note && this.note?.key ? keySaidText(v.note.text, 'note') : u?.key && !v.hidden ? keySaidText(this.clickLine(u).text, 'undo') : null
    if (said) v.keySaid = said
  }

  private say(text: string, ok = false): void {
    this.note = { text, until: this.mono + NOTE_MS, ...(ok ? { ok: true as const } : {}), ...(this.keyNow ? { key: true as const } : {}) }
    setTimeout(() => void this.refresh(), NOTE_MS + 50).unref?.()
  }

  /** A refresh begun after this call has ended (one running now read the folder before it): its view has what was just written. */
  private async refreshed(): Promise<void> {
    await this.refresh()
    if (this.running) await this.running
  }

  /**
   * A click of „Koszt ▸” (D585, N12) – `<block>|<pool>|<±n>`, `<block>|<pool>|=<n>`, `<block>|reset` (`barCostArg`) on the bar's day: an intent
   * the folder judges in its turn with the other clicks (`DataFolder.barCost` – `barDay`, `serial`, `writeOn`) over the block's newest change
   * in the log's order, and writes as `block.cost` (as a begun block's tile, `plan/costSave.ts`) at the earlier of the bar's clock (its views
   * are counted at it) and the folder's, never before the latest instant of the block's start and changes (T2513; one from a clock more
   * than a minute ahead – refused); the engine counts the new cost from that minute to the block's end, the minutes gone by stay. A block of
   * a series changes alone, that day only (the event is of the day's block). Refused (the block no longer the bar's, a day gone by, the
   * day's logs not readable) or failed – only the bar's note says why: a cost waiting for its „Potwierdź” stays (T2511).
   */
  private async costNow(day: string | undefined, arg: string | undefined): Promise<void> {
    const click = barCostOp(arg ?? '')
    if (!click || !day) return
    try {
      const c = { day, block: click.block, op: click.op, at: this.now }
      // The hub's way when given (the windows hear the change); else the folder's own – without one, nothing to write to.
      const folder = this.d.cost ? null : this.d.folder()
      const r: BarCostResult = this.d.cost ? await this.d.cost(c) : folder ? await folder.barCost(c) : { ok: false, why: 'folder danych nie jest otwarty' }
      if (!r.ok) this.say(`Nie zapisano: ${r.why}`)
    } catch (e) {
      this.say(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`)
      this.d.log('warn', 'pasek: koszt bloku', e)
    }
    // The view counted after the write (a refresh running now read the folder before it): its numbers are what was written.
    await this.refreshed()
  }

  /** `report` – what the click made (`act`'s result): said once its timer answered, or why nothing was asked (no day counted now). */
  private async actNow(action: string, arg: string | undefined, from: ViewKind, report: (r: WidgetActResult) => void = () => undefined, like?: TaskLike, asRequest = false): Promise<void> {
    const v = this.current()
    // D1098: „Mniej pytań” beside „Cofnij” of a signal's line is the switch of „⋯” itself – also once a newer line took its place.
    if (action === 'line' && /^clickUndo:signal:\d+\|fewer$/.test(arg ?? '')) [action, arg] = ['fewer', undefined]
    // A step of „Przedłuż” before its second click: a new cost and new 10 s – no reaction and no click of the widget (T289).
    if (action === 'extendStep') return this.extendStep(arg === '-15' ? -15 : 15)
    if (from === 'bar') {
      // A click of the desktop bar counts as seeing what it shows (spec), and its next 10 s are the app's own.
      this.d.clickedApp()
      const ids = this.shownQuestions()
      // Not awaited (the click goes on); a write that fails is logged, never an unhandled rejection (T6255).
      if (ids.length) void this.d.seen(ids, 'bar').catch((e) => this.d.log('warn', 'pasek: zobaczenie pytań nie zapisało się', e))
    }
    // The quick capture (D385, D402): always – also without a day counted now, in the night, „Odcinam się”, a session, a class.
    if (action === 'quickAdd') return this.quickAdd(arg ?? '', like, asRequest)
    // „+ Do Skrzynki” of the desktop bar (D564 P15): the window „Do Skrzynki” – only for the desktop bar's own click (the window
    // and the panel unfold the field in their bar; nothing else may bring that window up).
    if (action === 'quickOpen') {
      // „+ Prośba do kolejki” (D1122): the same window, its field a request's.
      if (from === 'bar' && arg === 'request') this.d.quickAsRequest?.()
      if (from === 'bar') this.d.openQuick?.()
      return
    }
    // Without a day counted now only the way to the window – and the closing of the panel of variants (the icon's panel folds
    // its own at its next opening, C8; kept, it would come back with the day).
    if (v.day == null && action !== 'openMain' && !(action === 'variants' && arg === 'close')) {
      // „Skończyłem” / „Zaparkuj” / „Pauza” of a block named by the window's panel or menu (D666, D682, D714): nothing written – the bar says why
      // (T3198), and the window too (1.43.0 – `report`).
      if ((action === 'finished' || action === 'park' || action === 'pause') && arg) {
        const why = this.d.folder() ? NO_DAY_CLICK_TEXT : NO_FOLDER_CLICK_TEXT[this.d.folderStatus?.() ?? 'none']
        this.say(why)
        report({ ok: false, why })
        return this.refresh()
      }
      // D1127: the phone's sheet says why its click did nothing (the day went from the view under it).
      if (this.d.phone === true) report({ ok: false, why: this.d.folder() ? NO_DAY_CLICK_TEXT : NO_FOLDER_CLICK_TEXT[this.d.folderStatus?.() ?? 'none'] })
      return
    }
    const day = v.day ?? undefined
    let r: TimerResult | null = null
    let label = ''
    let click: TimerIn | null = null
    /** The button the cost stands in place of (none: the row under the buttons). */
    let button = action
    /** D1126: what the phone's row says of this answer once it is written; null – a computer, or a click with a line of its own. */
    let said: string | null = null
    const num = (s: string | undefined) => (s != null && /^-?\d+$/.test(s) ? Number(s) : null)
    // D1127: the phone's row says what every click did, with its „Cofnij” – also the ones a computer's bar leaves without a line (the shortcut's start has one, D1116).
    const phone = this.d.phone === true
    const named = (id: string) => this.blockNameOf(id) ?? 'blok'
    switch (action) {
      case 'next':
        // D1127: the phone's sheet names the block it shows (`arg`), as the panel does – never another one that came in front meanwhile.
        click = { a: 'next', shown: arg ?? this.shownFront() }
        break
      case 'pause':
        // D714: the panel or the menu of the window names its block (`arg`) – the bar's own click none.
        click = { a: 'pause', ...(arg ? { shown: arg } : {}) }
        if (phone && arg) said = pausedLineText(named(arg))
        break
      case 'extend': {
        // D1100: „Przedłuż +15” acts at once; past the boundary it waits for „Potwierdź” (D86). `<minutes>|<block>` – the block the phone's sheet shows (D1127).
        const [min, shown] = (arg ?? '').split('|')
        click = { a: 'extend', minutes: num(min) ?? EXTEND_MIN, fromNow: true, shown: shown || this.shownFront() }
        label = extendLabel(num(min) ?? EXTEND_MIN)
        break
      }
      case 'endWork':
        click = { a: 'workEnd' }
        break
      case 'finished': {
        // „Skończyłem: <nazwa>” (D666): the block the window's panel or the menu of its tile names (`arg`), else the one the bar showed in front.
        const block = arg ?? this.shownFront() ?? undefined
        click = block ? { a: 'finish', block } : { a: 'finish' }
        break
      }
      case 'park': {
        // „Zaparkuj” of a running block from the block's panel (D682): it stops now, not done – „Zaparkowano: <nazwa> · Cofnij”. D1040: the bar's own button
        // (no `arg`) – the block it showed in front; the block goes to the list „Zaparkowane” with the rest of its length.
        const block = arg ?? this.shownFront() ?? undefined
        if (block) click = { a: 'park', block }
        break
      }
      case 'cutOff':
        click = { a: 'cutOff' }
        break
      case 'back':
        click = { a: 'back' }
        break
      case 'water':
        click = { a: 'drink' }
        if (phone) said = WATER_LINE_TEXT
        break
      case 'fewer':
      case 'better': {
        // D984 (T5368): the view clicked may be up to 15 s old – the switch is judged on a fresh one. The mode already as asked (switched in the
        // window, on another computer, by its offer) or another day by now: nothing written and no line – its „Cofnij” would switch back what
        // another click made.
        await this.refreshed()
        const fresh = this.view
        if (!fresh || fresh.day !== v.day || fresh.fewer === (action === 'fewer')) return
        click = action === 'fewer' ? { a: 'fewer' } : { a: 'better' }
        break
      }
      case 'start': {
        // D1127: the block the button on the phone's sheet names (`buttons.startBlock`), else the next of the plan.
        const block = arg ?? this.nextBlock
        if (block) click = { a: 'start', block }
        label = 'Start'
        // D1116: by a shortcut the start has its line too – the button's click shows the block at once.
        if (block && (this.keyNow || phone)) said = (v.buttons.start?.startsWith('Wznów') ? resumedLineText : startedLineText)(named(block))
        break
      }
      case 'bgEnd':
        if (arg) click = { a: 'finish', block: arg }
        break
      case 'front':
        if (arg) click = { a: 'front', block: arg }
        if (phone && arg) said = frontLineText(named(arg))
        break
      case 'bgExtend': {
        const [block, min] = (arg ?? '').split('|')
        if (block) click = { a: 'extend', block, minutes: num(min) ?? EXTEND_MIN, fromNow: true }
        label = extendLabel(num(min) ?? EXTEND_MIN)
        button = `bgExtend:${block}`
        break
      }
      case 'undo':
        if (arg) click = { a: 'undo', target: arg }
        break
      case 'signal':
      case 'relative': {
        const f = this.d.folder()
        if (!f || !arg) return
        const [a, b] = arg.split('|')
        const delta = (num(b) ?? 0) as -10 | 0 | 10
        const w = await f.energySignal(action === 'signal' ? { signal: a as 'glasses' } : { pool: a as 'head', delta })
        // „Sygnał: okulary · Cofnij · Mniej pytań”, „Głowa: gorzej · Cofnij · Mniej pytań” (D564 P18, D1098 – a pool the same or better: „Cofnij” alone).
        this.clickDone('signal', action === 'signal' ? `Sygnał: ${SIGNAL_TEXT[a as keyof typeof SIGNAL_TEXT] ?? a}` : `${POOL_TEXT[a as Pool] ?? a}: ${ASSESS_TEXT[String(delta) as keyof typeof ASSESS_TEXT] ?? delta}`, { day: w.day, ids: [w.id] }, action === 'signal' || delta < 0 ? { offerFewer: true } : {})
        return this.refresh()
      }
      case 'confirm': {
        const p = this.pending
        // Its hold stays – fresh, for the whole write (T2868): the leader writes no chain over the extension meanwhile; its end moves then.
        this.setPending(null, true)
        if (p?.minutes != null) this.d.folder()?.holdDeskChain(p.block ?? p.shown ?? null, CONFIRM_MS)
        try {
          // An extension past the boundary (D1100): the line „Przedłużono do … · +15 · +30 · Cofnij”, as at once – joined with the one it was added from.
          if (p && p.until > this.mono) r = p.minutes != null ? await this.extending(p.block ?? p.shown, p.redo) : await p.redo()
        } finally {
          this.releaseHold(p)
          // Refused (or not written): the chain may go now – the leader's pass at once (an extension written – the click's own pass).
          if (p?.minutes != null && !r?.ok) this.d.check?.()
        }
        if (r && !r.ok && r.code === 'moved') return this.sayMoved(r)
        if (r && !r.ok && r.why) this.say(r.why)
        // The start after „Dalej” that waited for its cost: the same click – its „Cofnij” takes both back (D564 P18).
        const u = p?.undoOf
        // D1126: the start an answer of the phone's row asked for – its line now that it is written.
        if (r?.ok && p?.said) this.answerDone(p.said, r.wrote)
        // Its line names the block the start wrote (named with the view – a plan changed just before the click too).
        if (r?.ok && r.wrote && u && this.clickUndo === u && r.wrote.day === u.day) this.clickDone(u.kind, u.text, { day: u.day, ids: [...u.ids, ...r.wrote.ids] }, { begun: begunOf(u.aimed, r.wrote.begun), aimed: u.aimed })
        return this.refresh()
      }
      case 'cancelPending':
        // „Anuluj” of a cost waiting for its second click (C6): nothing more is done – what its first click did stays; a waiting chain
        // at the computer goes on at once (T2867).
        this.setPending(null)
        return this.refresh()
      case 'openMain':
        // Another person outside the quiet modes (D311): the screen of requests; „Rytuał” (D318). „+ Prośba do kolejki” opens the field instead (D1122).
        this.d.showMain(arg === 'requests' || arg === 'ritual' ? arg : 'today')
        return
      case 'request': {
        // „Zrobione teraz” or „Pilne” for a person (D311): `<now|urgent>|<person, empty: „osoba: ?”>|<estimate, empty: default>`.
        const [mode, person, est] = (arg ?? '').split('|')
        if (mode !== 'now' && mode !== 'urgent') return
        click = { a: 'requestNow', request: newId(), person: person || null, urgent: mode === 'urgent', estimateMin: mode === 'urgent' ? num(est) : null }
        if (phone) said = requestStartedText(v.requests.people.find((p) => p.id === person)?.name ?? NO_PERSON_WORD)
        break
      }
      case 'requestEnd': {
        // „Koniec” of the request in the bar – to its own day (also one from before 04:00).
        const run = v.requests.running
        if (!run) return
        // `arg` – the request the phone's sheet shows (D1127): another one running now is never ended in its place.
        const res = await this.d.timer({ a: 'requestEnd', request: arg ?? run.id, day: run.day })
        if (!res.ok && res.why) this.say(res.why)
        else if (this.keyNow || phone) this.answerDone(requestEndedText(run.person), res.wrote)
        return this.refresh()
      }
      case 'routine': {
        // „✓ Zapisz zaznaczone” of the unfolded steps (D328): `<block>|<version>|<a change per step of the version>` – `a` ticked
        // there, `r` taken off there (ticked when it was unfolded), `.` as it was (T1112: the difference from the unfolding, so a tick
        // made elsewhere meanwhile stays; 40 ids would not fit an action's argument). An older bar's `<places, comma-separated>` – ticked.
        const [block, version, change] = (arg ?? '').split('|')
        const r = v.routines.find((x) => x.block === block)
        if (!r || !(ROUTINE_VERSIONS as readonly string[]).includes(version ?? '')) return
        const steps = r[version as RoutineVersion]
        if (/^[.ar]+$/.test(change ?? '')) {
          const of = (c: string) => steps.flatMap((s, k) => (change![k] === c ? [s.id] : []))
          return this.routineDone(day, r, version as RoutineVersion, of('a'), of('r'))
        }
        const ids = [...new Set((change ?? '').split(',').map(num))].flatMap((k) => (k != null && steps[k] ? [steps[k]!.id] : []))
        return this.routineDone(day, r, version as RoutineVersion, ids)
      }
      case 'routineVersion': {
        // The version picked in „Kroki ▸” (D481): `<block>|<version>` – the day's version of the block at once (the panel and the
        // card in „Dziś” switch with it, T1101).
        const [block, version] = (arg ?? '').split('|')
        if (!block || !(ROUTINE_VERSIONS as readonly string[]).includes(version ?? '')) return
        return this.pickRoutineVersion(day, block, version as RoutineVersion)
      }
      case 'cost':
        // „Koszt ▸” (D585): the cost of the bar's block from now on.
        return this.costNow(day, arg)
      case 'step': {
        // The tick of the step line (D440): `<block>|<step>` – the bar's day; no sound, no window.
        const [block, step] = (arg ?? '').split('|')
        if (!block || !step) return
        return this.tickStep(day, block, step)
      }
      case 'wokeNow':
        return this.wokeNowClick(day)
      case 'variants': {
        const [what, which] = (arg ?? '').split('|')
        if (what === 'open') return this.openVariants(from)
        if (what === 'pick') return this.pickVariant(which)
        if (what === 'close') {
          this.panel = null
          return this.refresh()
        }
        return
      }
      case 'line': {
        const [line, act, value] = (arg ?? '').split('|')
        if (!line || !act) return
        const [kind, id] = [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]
        button = `line:${line}|${act}`
        // D1126: the words of this answer on the phone, taken from the line as it was asked (`answerDone`).
        const words = this.answerWords(line, kind, id, act, num(value))
        // D868: „×” of the phone's line of the connection – hidden until the connection is back.
        if (line === ONEDRIVE_LINE) {
          if (act !== 'close' || this.d.phone !== true) return
          this.oneDriveClosed = true
          return this.refresh()
        }
        // „Dodano 5 spraw · Cofnij” of a pasted list (N11, D606).
        if (kind === 'quick') return act === 'undo' ? this.undoQuickList(id) : undefined
        if (kind === 'wokeNow') return act === 'undo' ? this.undoWokeLine(id) : undefined
        // D1115: „Nachodzi na „X” · Przesuń resztę o N min” and the line after it.
        if (kind === 'overlap') return act === 'shift' ? this.shiftRestClick(day, id, num(value)) : undefined
        if (kind === 'restLate') return act === 'undo' ? this.undoRestLine(id) : undefined
        if (kind === 'moved') return act === 'undo' ? this.undoMoved(id === 'push' ? 'push' : 'variant') : undefined
        // „<akcja> · Cofnij” of the bar's last click (D564 P18).
        if (kind === 'clickUndo') {
          // D1122: the request just added from the field.
          if (id.startsWith('request:')) return act === 'undo' ? this.undoQuickList(id.slice('request:'.length)) : undefined
          if (act === 'undo') return this.undoClickLine(id)
          if (act === 'back') return this.finishedTaskBack(id)
          const more = EXTEND_MORE.find((x) => x.id === act)
          return more ? this.extendMore(id, more.minutes, button) : undefined
        }
        // „Dalej: <nazwa> · Cofnij” after a chain at the computer (D620).
        if (kind === 'deskChain') return act === 'undo' ? this.undoDeskChain(id, day) : undefined
        // „Skończono: <nazwa> · Cofnij” after a regeneration at the computer ended by itself (D667).
        if (kind === 'regenPlan') return act === 'undo' ? this.undoAutoLine(id, day) : undefined
        // „Zadanie zrobione? · Tak · Wraca na listę” (D384): the answer is the task's record.
        if (kind === 'task') return act === 'done' || act === 'back' ? this.answerTask(line, act) : undefined
        // „Jak poszło: <nazwa>?” (D911): the answer – `block.felt` from the bar – or „×”; „Zmień” / „Oceń jednak” of the line after them.
        if (kind === 'felt') return this.answerFelt(line, act)
        if (kind === 'feltSaid') return act === 'change' ? this.feltChange(id) : act === 'undo' ? this.feltUndo(id) : undefined
        if (kind === 'feltSkip') return act === 'rate' ? this.feltUnskip(id) : undefined
        // „Jak minął dzień?” of the bar (D1067): the answer closes the day; „Cofnij” of the line after it.
        // D1097, D1106: the same line stands for „bloki bez zapisu” and for „Koniec pracy?”.
        if (kind === 'dayFelt' || kind === 'dayPlan') return this.dayLineClick(line, id, act, from)
        if (kind === 'dayClosed') return act === 'undo' ? this.undoDayClosed(id) : undefined
        // D1096: „Niezrobione z „Dziś”: N · Wszystkie jutro (N)” beside it.
        if (kind === 'dayCases') return this.dayCasesClick(id, act)
        // D1069: „Check-in: jak zwykle · Cofnij” after the bar's „jak zwykle”.
        if (kind === 'checkinDone') return act === 'undo' ? this.undoCheckinLine(id) : undefined
        // D1109: „Zapisano 5 odpowiedzi · Cofnij” after the bar's „Zatwierdź” of the morning plan.
        if (kind === 'morningDone') return act === 'undo' ? this.undoMorning(id) : undefined
        // D1111: „Check-in przyjęty: jak zwykle” – „Zmień” opens the card's questions (by your click, D229), „×” closes the line for the day.
        if (kind === 'checkinAuto') {
          if (act === 'change') return this.d.showMain(CHECKIN_PAGE)
          if (act === 'close') await this.d.timer({ a: 'mark', question: line, answer: act, day })
          return this.refresh()
        }
        // A reminder (UX13, D565 P21): „Otwórz” / „Rytuał” – the main window on „Dziś” (the morning plan) or the ritual, by your
        // click (D229); „nie dziś” – the day's answer in the log, the line gone for the day.
        if (kind === 'remind') {
          // D1069: „Jak się czujesz?” – „jak zwykle” writes the check-in of eight „nie” here, „pytania ▸” opens the card's questions in the main window
          // (by your click, D229); no „nie dziś”.
          if (id.endsWith(':checkin')) {
            if (act === 'usual') return this.checkinUsual(id.slice(0, id.indexOf(':')))
            if (act === 'questions') return this.d.showMain(CHECKIN_PAGE)
            return
          }
          if (act === 'approve') return this.approveMorning(id.slice(0, id.indexOf(':')))
          if (act === 'writing') return
          if (act === 'open') return this.d.showMain(id.endsWith(':ritual') ? 'ritual' : 'today')
          if (act === 'notToday') await this.d.timer({ a: 'mark', question: line, answer: act, day })
          return this.refresh()
        }
        if (kind === 'wait' || kind === 'anchor') said = words
        if (kind === 'wait') click = act === 'start' ? { a: 'start', block: id } : { a: 'cancel', block: id }
        else if (kind === 'restart') click = { a: 'restart', block: id }
        // The day's moments (A1-12): an anchored block's „Zacznij · Zaparkuj · Koniec pracy”, a fixed block cancelled after
        // „Koniec pracy”, a fixed block extended after its plan ended it, „Pracowałem do teraz”.
        else if (kind === 'anchor') click = act === 'start' ? { a: 'start', block: id } : act === 'park' ? { a: 'park', block: id } : { a: 'workEnd' }
        else if (kind === 'fixedLeft') click = { a: 'cancel', block: id }
        else if (kind === 'notExtended') {
          click = { a: 'extend', block: id, minutes: num(value) ?? EXTEND_MIN, fromNow: true }
          label = extendLabel(num(value) ?? EXTEND_MIN)
        }
        else if (kind === 'workedUntil') click = { a: 'workedUntil', explain: id }
        // A routine (D328): „✓ Wszystkie” – every step of the version the day picked for the block (D479; the usual one until
        // one is picked), „gorsze dni” – every step of that one (it becomes the day's version, T1108).
        else if (kind === 'routine') {
          const r = v.routines.find((x) => x.line === line)
          if (!r || (act !== 'all' && act !== 'worse')) return
          const version: RoutineVersion = act === 'worse' ? (r.worse.length ? 'worse' : 'normal') : r.version === 'worse' && r.worse.length ? 'worse' : 'normal'
          return this.routineDone(day, r, version, r[version].map((s) => s.id))
        } else if (kind === 'routineSaved' || kind === 'stepsFinished') return act === 'undo' ? this.undoStepsLine() : undefined
        // „OK” of the line about saving the battery: the day's answer in the log – it never comes back that day.
        else if (kind === 'battery') await this.d.timer({ a: 'mark', question: line, answer: 'ok', day })
        // A gap (D368): „Przesuń resztę wcześniej” closes it, „Zostaw” – the answer in the log, never asked again for it.
        else if (kind === 'gap') {
          if (act === 'close') return this.closeGapNow(line, day)
          return act === 'leave' ? this.leaveGap(line, day, words) : undefined
        } else if (kind === 'paused') {
          click = act === 'start' ? { a: 'start', block: id } : { a: 'park', block: id }
          if (phone) said = (act === 'start' ? resumedLineText : parkedLineText)(named(id))
        }
        else if (kind === 'reserve') {
          // „Zacznij” – the regeneration by the way cheapest in the pool, from now, the boundary moved by it; „nie dziś” –
          // the line hides until the day ends.
          if (act !== 'start') this.answerDone(words, (await this.d.timer({ a: 'mark', question: line, answer: act, day })).wrote)
          else return this.startFromLine(line, day, { a: 'startNew', block: line.replace(/[^a-z0-9]/gi, '').slice(0, 40), categoryId: REGEN_CATEGORY, variantId: this.model ? suggestRegen(this.model.state.settings, id.split(':')[1] as Pool) : null, durationMin: RESERVE_REGEN_MIN }, act, true, 'Regeneracja')
        } else if (kind === 'break' || kind === 'solitude') {
          // A break pauses the running work (it waits as the next in the plan), never ends it.
          if (act === 'break' || act === 'solitude') return this.startFromLine(line, day, { a: 'startNew', block: line.replace(/[^a-z0-9]/gi, '').slice(0, 40), categoryId: 'regeneracja', variantId: act === 'solitude' ? 'cisza' : this.breakWay(), durationMin: 15 }, act, false, act === 'solitude' ? 'Chwila ciszy' : 'Przerwa')
          this.answerDone(words, (await this.d.timer({ a: 'mark', question: line, answer: act, day })).wrote)
        } else if (kind === 'autoStart') {
          // D1046 (T5999): „Nie zaczynaj” – the day's answer in the log (the start by itself off for the day); its „Cofnij” takes the answer back.
          if (act === 'skip') await this.d.timer({ a: 'mark', question: line, answer: act, day })
          else if (act === 'unskip') await this.d.timer({ a: 'unmark', question: line, day })
          return this.refresh()
        } else if ((kind === 'next' || kind === 'next2') && v.question?.id !== line && (act === 'finish' || act === 'extend')) {
          // D1044 (T5996): „Dalej?” of a block behind names it – „Skończyłem” ends it (its „Skończono: … · Cofnij”), „Przedłuż” moves its end.
          const block = this.askedOf(kind, line)
          if (!block) return
          if (act === 'finish') {
            click = { a: 'finish', block }
            action = 'bgEnd'
          } else {
            click = { a: 'extend', block, minutes: num(value) ?? EXTEND_MIN, fromNow: true }
            label = extendLabel(num(value) ?? EXTEND_MIN)
          }
        } else if (act === 'extend') click = { a: 'extend', minutes: num(value) ?? EXTEND_MIN, fromNow: true, shown: this.askedOf(kind, line) }
        else if (act === 'next') {
          click = { a: 'next', shown: this.askedOf(kind, line) }
          action = 'next'
        } else if (act === 'workEnd') click = { a: 'workEnd' }
        else if (act === 'endedAt' && value == null) {
          this.d.showMain('today')
          return
        } else {
          r = await this.d.answer(line, act, num(value))
          if (r.confirm) {
            const c = r.confirm
            this.wait('start', act === 'working' ? 'Pracuję' : 'Start', c, () => this.d.answer(line, act, 1))
            if (words && this.pending) this.pending.said = words
          } else if (!r.ok && r.why) this.say(r.why)
          else this.answerDone(words, r.wrote)
          return this.refresh()
        }
        label = act === 'start' ? 'Zacznij' : act === 'extend' && !label ? extendLabel(num(value) ?? EXTEND_MIN) : label
        break
      }
      default:
        return
    }
    // An answer alone (a mark – „nie dziś”, „Kontynuuję”): the view without its line at once.
    if (!click) return this.refresh()
    const c = { ...click, day }
    // A click the bar can take back (D564 P18): what it ends is named before it – its line „Skończono: …” (or „Koniec pracy”); „Mniej pytań” switched
    // on or off (D984) – „Włączono „Mniej pytań”” / „Wyłączono „Mniej pytań””.
    const toggled = action === 'fewer' || action === 'better' ? action : null
    const undoKind = action === 'next' ? 'next' : action === 'finished' ? 'finished' : action === 'park' ? 'park' : action === 'bgEnd' ? 'bgEnd' : c.a === 'workEnd' ? 'workEnd' : toggled
    const ended = undoKind === 'next' || undoKind === 'finished' || undoKind === 'park' || undoKind === 'bgEnd' ? (this.endingName(undoKind, c.a === 'finish' || c.a === 'park' ? c.block : undefined) ?? 'blok') : null
    const aimed = undoKind === 'next' ? (this.nextBlock ?? undefined) : undefined
    // D1095: „Skończyłem” of a block of a task ticks its task off in the same click – its question never shows in between.
    const task = c.a === 'finish' && c.block ? await this.taskToTick(c.block) : null
    let tick: TaskTick | null = null
    if (task) this.ticking.add(task.question)
    try {
      // An extension: its line „Przedłużono do … · +15 · +30 · Cofnij” (D1100).
      r = c.a === 'extend' ? await this.extending(c.block ?? c.shown, () => this.d.timer(c)) : await this.d.timer(c)
      // What the window hears (1.43.0): a cost waiting for its „Potwierdź” is the bar's – nothing refused.
      report(r.ok || r.confirm ? { ok: true, why: null } : { ok: false, why: r.code === 'moved' ? this.movedText(r) : (r.why ?? null) })
      if (task && r.ok) tick = await this.tickTask(task.id, task.block, ended ?? 'blok')
    } finally {
      if (task) this.ticking.delete(task.question)
    }
    // The block „Dalej” began: the one it was clicked toward, when its click wrote its start – else the first it wrote (the plan changed).
    const begun = undoKind === 'next' && !r.confirm ? begunOf(aimed, r.wrote?.begun) : undefined
    // „Dalej” after the shown block ended elsewhere (T2869): it wrote only the start – „Zaczęto: <nazwa>”, no „Skończono”.
    const onlyStart = undoKind === 'next' && r.ok && !!r.wrote && r.wrote.ids.length === (r.wrote.begun?.length ?? 0) && begun != null
    const text = toggled ? FEWER_LINE_TEXT[toggled] : undoKind === 'workEnd' ? END_OF_WORK_TEXT : onlyStart ? startedLineText(this.blockNameOf(begun!) ?? 'blok') : undoKind === 'park' ? parkedLineText(ended ?? 'blok') : finishedLineText(ended ?? 'blok')
    const undo = r.ok && undoKind ? this.clickDone(undoKind, text, r.wrote, { ...(onlyStart ? {} : { begun }), aimed, ...(tick ? { task: tick } : {}) }) : null
    if (r.ok && !undoKind) this.answerDone(said, r.wrote)
    if (r.confirm) {
      const cost = r.confirm
      // „Dalej”: its first click ended the running block; the cost belongs to starting the next one – shown at „Start”.
      if (action === 'next') {
        this.wait('start', 'Start', cost, () => this.d.timer({ a: 'start', block: cost.block, day, confirm: true }))
        // Its start joins this click's „Cofnij” (`confirm`).
        if (undo && this.pending) this.pending.undoOf = undo
      }
      // „Przedłuż +15” – of the block in front, in the background or from a line – keeps its length's steps (T289).
      else this.wait(button, label || 'Start', cost, () => this.d.timer(secondClick(c, cost)), c.a === 'extend' ? c.minutes : undefined, c.a === 'extend' ? c.block : undefined, c.a === 'extend' ? c.shown : undefined)
      if (said && action !== 'next' && this.pending) this.pending.said = said
    } else {
      this.setPending(null)
      if (!r.ok && r.code === 'moved') return this.sayMoved(r)
      if (!r.ok && r.why) this.say(r.why)
    }
    await this.refresh()
  }

  /** A title from the bar's field into „Skrzynka” (D385): saved – the bar says what was added (D470); refused – why. */
  private async quickAdd(title: string, like?: TaskLike, asRequest?: boolean): Promise<void> {
    const r = this.d.quickAdd ? await this.d.quickAdd(title, like, asRequest) : { ok: false, error: `„${QUICK_NAME}” nie działa teraz.`, title: null }
    // A request from the field (D1122): its line with „Cofnij”, as a pasted list's.
    if (r.ok && r.request && r.batch && !r.asked) return this.quickListSaid(quickSavedText(r.title ?? '', r), r.batch, true)
    if (r.ok) this.say(quickSavedText(r.title ?? '', r), true)
    else if (r.error) this.say(r.error)
    return this.refresh()
  }

  /** The quick capture saved by the global shortcut (the window „Do Skrzynki”, D470): the bar says it as it does for its own field. */
  quickSaid(title: string, o: { placed?: string; notPlaced?: string; asked?: boolean; request?: boolean } = {}): Promise<void> {
    this.say(quickSavedText(title, o), true)
    return this.refresh()
  }

  /**
   * A list pasted into the quick capture saved (N11, D606): the window „Do Skrzynki” (`batch` null) – the bar says it as it says one title; the
   * window's bar and the panel – a line „Dodano 5 spraw · Cofnij” for `UNDO_LINE_MS` (one list at a time; a newer one takes its place).
   * `click` – a request from the bar's field (D1122): its first `CLICK_UNDO_MS` on view as a click's answer; with no day counted now (no lines) the bar says it.
   */
  quickListSaid(text: string, batch: string | null, click = false): Promise<void> {
    if (batch) {
      this.quickLine = { batch, text, until: this.mono + UNDO_LINE_MS, seq: ++this.movedSeq, undoing: false, click: click ? this.mono + CLICK_UNDO_MS : null }
      if (click) {
        // What the bar said of the click before gives way to this answer.
        this.note = null
        setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
      }
    }
    if (!batch || (click && this.current().day == null)) this.say(text, true)
    return this.refresh()
  }

  /** „Cofnij” on the line of a pasted list: all its sprawy and blocks taken away but what changed since – the bar says what went and what stayed. */
  private async undoQuickList(batch: string): Promise<void> {
    const q = this.quickLine
    if (!q || q.batch !== batch || q.undoing) return
    q.undoing = true
    let r: Awaited<ReturnType<NonNullable<WidgetDeps['quickUndo']>>> | null = null
    let failed: string | null = null
    try {
      await this.refresh()
      r = this.d.quickUndo ? await this.d.quickUndo(batch) : null
    } catch (e) {
      failed = `Nie cofnięto: ${e instanceof Error ? e.message : String(e)}`
    } finally {
      q.undoing = false
    }
    // The list given back (nothing of the undo was written – `again`) or the call failed: the line stays with its „Cofnij”; else it is spent.
    const again = failed != null || (r != null && !r.ok && r.again === true)
    if (!again && this.quickLine === q) this.quickLine = null
    // The line ran out while the undo ran (its 15 minutes) and no newer list took its place: it comes back for a minute to try again.
    else if (again && this.quickLine == null) {
      q.until = this.mono + 60_000
      this.quickLine = q
    }
    if (r?.ok) this.say(r.asked ? QUICK_UNDO_ASKED : quickUndoText(r.undone, r.kept), true)
    else this.say(failed ?? r?.error ?? 'Cofnięcie nie działa teraz.')
    return this.refresh()
  }

  /**
   * The answer to „Zadanie zrobione?” (D384, T754): the task the line asks about – planned in its block, not done – as the
   * folder has it now: „Tak” – Zrobione, „Wraca na listę” – no longer planned. One edit of the record: every computer's
   * line goes with it (answered elsewhere meanwhile – nothing written, the bar says so). A task that repeats (D465): „Tak”
   * writes its next task in the same edit, unless this computer sees it already (`nextTaskRaw`, the window's rule).
   */
  private async answerTask(line: string, answer: 'done' | 'back'): Promise<void> {
    const folder = this.d.folder()
    const [, day, block] = line.split(':')
    if (!folder || !day || !block) return
    const asked = (r: RequestRecord | null): r is RequestRecord => !!r && r.kind === 'task' && !isDone(r) && r.block === block
    // The list may be a minute old (`LIST_TRUST_MS`): the record itself is read again – answered on another computer
    // meanwhile, nothing is written over its answer.
    const task = casesFrom(await folder.collection('request')).find(asked)
    const rel = task ? paths.record('request', task.id) : null
    const before = rel ? (((await folder.recordView(rel)) as RawRecord | undefined) ?? null) : null
    if (!rel || !before || !asked(requestFrom(before))) {
      this.say('To pytanie ma już odpowiedź.')
      return this.refresh()
    }
    const edits = await this.taskEdits(folder, rel, before, answer)
    const res = edits.length ? await this.d.edit(edits.map((x) => x.entry)) : []
    if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say('Odpowiedź spotkała się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    // D1126: the phone's line after it – „Cofnij” takes the record back, the question asks again.
    else if (this.d.phone === true && edits.length) this.lineOf({ kind: 'answer', text: answeredTaskText(task!.title, answer === 'back'), day, ids: [], record: { name: task!.title, rel, edits } })
    return this.refresh()
  }

  /** The edits of an answer about a task: its record and – done, a task that repeats (D465) – its next task, unless this computer sees it already. */
  private async taskEdits(folder: DataFolder, rel: string, before: RawRecord, answer: 'done' | 'back'): Promise<TaskTick['edits']> {
    const at = this.now
    const after = taskAnswerRaw(before, answer, at) as RawRecord
    const entry = recordEdit(rel, before, after)
    if (!entry) return []
    const next = nextTaskRaw(before, after, at, marketDay)
    const nextRel = next ? paths.record('request', next.id) : null
    // Not readable now: written as new – the folder refuses the whole answer then (a file it cannot read is never taken as missing).
    const made = next && nextRel && (await folder.recordView(nextRel).catch(() => undefined)) === undefined ? recordEdit(nextRel, null, next.raw) : null
    // The next one goes with the answer (T923): a question about the answer keeps it waiting, „ich” takes it out with it.
    return [{ entry, made: after }, ...(made ? [{ entry: { ...made, after: [0] }, made: next!.raw as RawRecord }] : [])]
  }

  /** D1095: the task the end of `block` ticks off (`taskOfBlock` on the bar's day), with the line its question would be; null – none. */
  private async taskToTick(block: string): Promise<{ id: string; block: string; question: string } | null> {
    const folder = this.d.folder()
    const m = this.model
    if (!folder || !m) return null
    // The records not readable now never hold the end of the block back: the question stays then.
    const r = taskOfBlock(m.ctx.plan, casesFrom(await folder.collection('request').catch(() => [])), block)
    return r?.block ? { id: r.id, block: r.block, question: taskQuestionId(m.state.grid.date, r.block) } : null
  }

  /**
   * D1095: the task ticked off right after its block ended by „Skończyłem” – also with steps not ticked; the record read again first (answered elsewhere
   * meanwhile – nothing written). Null – not ticked (a conflict, a failed write: the bar says it and „Zadanie zrobione?” stands as before).
   */
  private async tickTask(id: string, block: string, name: string): Promise<TaskTick | null> {
    const folder = this.d.folder()
    if (!folder) return null
    try {
      const rel = paths.record('request', id)
      const before = ((await folder.recordView(rel)) as RawRecord | undefined) ?? null
      const r = before ? requestFrom(before) : null
      if (!before || !r || r.kind !== 'task' || isDone(r) || r.block !== block) return null
      const edits = await this.taskEdits(folder, rel, before, 'done')
      const res = edits.length ? await this.d.edit(edits.map((x) => x.entry)) : []
      if (edits.length && res.every(isWritten)) return { name, rel, edits }
      if (edits.length) this.say('Zadanie spotkało się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    } catch (e) {
      this.say(`Zadanie nie zostało odhaczone: ${e instanceof Error ? e.message : String(e)}`)
      this.d.log('warn', 'pasek: odhaczenie zadania po „Skończyłem”', e)
    }
    return null
  }

  /** The edits taken back of a ticked task (each file while it stands as the click left it); `changed` – the task's own record does not. */
  private async tickInverse(folder: DataFolder, task: TaskTick): Promise<{ back: EditEntry[]; changed: boolean }> {
    const back: EditEntry[] = []
    let changed = false
    for (const x of task.edits) {
      const now = ((await folder.recordView(x.entry.rel)) as RawRecord | undefined) ?? null
      const inv = editStands(x.entry, now, x.made) ? inverseEdit(x.entry, now, x.made) : null
      // The next task goes only once the task itself is back (T923).
      if (inv) back.push(x.entry.rel === task.rel ? inv : { ...inv, after: [0] })
      else if (x.entry.rel === task.rel) changed = true
    }
    // The task's record changed since: nothing of it is taken back – its next one stays too.
    return changed ? { back: [], changed } : { back, changed }
  }

  /**
   * „Cofnij” of „Skończono: … · zadanie zrobione” (D1095), after the end is taken back: the task as before the click, its next one gone. False – not written
   * now (said: `left`), another try may do it; true – written, or the record changed since for good (said).
   */
  private async untickTask(task: TaskTick, left = TICKED_TASK_LEFT): Promise<boolean> {
    const folder = this.d.folder()
    if (!folder) return false
    try {
      const { back, changed } = await this.tickInverse(folder, task)
      const res = back.length ? await this.d.edit(back) : []
      if (changed || !res.every(isWritten)) this.say(TICKED_TASK_CHANGED)
      return true
    } catch (e) {
      this.say(left)
      this.d.log('warn', 'pasek: cofnięcie odhaczenia zadania', e)
      return false
    }
  }

  /**
   * „Wraca na listę” of „Skończono: … · zadanie zrobione” (D1095): the block stays ended, the task goes back to its list (`taskAnswerRaw` – as the same answer
   * of „Zadanie zrobione?”), its next one gone; the line stays with „Cofnij” alone, which takes the whole click back.
   */
  private async finishedTaskBack(id: string): Promise<void> {
    const u = this.clickUndo
    if (!u?.task || `${u.kind}:${u.seq}` !== id) {
      this.say(CLICK_LINE_OLD)
      return this.refresh()
    }
    if (u.undoing || u.adding || u.task.back) return
    const task = u.task
    await this.adding(u, async () => {
      const folder = this.d.folder()
      if (!folder) return
      const { back, changed } = await this.tickInverse(folder, task)
      const own = back.find((x) => x.rel === task.rel)
      const now = own ? (((await folder.recordView(task.rel)) as RawRecord | undefined) ?? null) : null
      if (changed || !own || !now) return this.say(TICKED_TASK_CHANGED)
      // The record as it was before the tick, with what changed in its other fields since; its next one is taken away with this edit.
      const before = own.edits.reduce<unknown>((r, x) => setAt(r, x.path, x.value), now) as RawRecord
      const after = taskAnswerRaw(before, 'back', this.now) as RawRecord
      const entry = recordEdit(task.rel, now, after)
      const res = entry ? await this.d.edit([entry, ...back.filter((x) => x !== own)]) : []
      if (!isWritten(res[0])) return this.say(TICKED_TASK_CHANGED)
      const undo = recordEdit(task.rel, before, after)
      u.task = { ...task, edits: undo ? [{ entry: undo, made: after }] : [], back: true }
      this.renew(u)
    })
    return this.refresh()
  }

  /**
   * A step ticked off on the bar (D440, T793): just before the write the day's file is read again (with the queue) and the
   * block looked for in the day's plan made of it over the snapshot the bar counted (the model of its last count, of that
   * day; another day or none: counted now) – a block taken out, cancelled or moved away (another computer, the bar not
   * counted since) gets nothing written: „Tego bloku już nie ma w planie.”. Then its list as the file holds it
   * (`tickEdits`), its tick in the day's file and – a block of a task planned in it – in the task's record: one edit of the
   * queue with both entries. The moment between that read and the queue's write is accepted (T793, a rare race with another
   * computer): a tick of the day orphaned by a change landing in it is not seen (after a „Cofnij” of that change it is the
   * true state), yet the task's own entry may show its step ticked. No sound (D440).
   */
  private async tickStep(day: string | undefined, blockId: string, stepId: string): Promise<void> {
    const at = await this.dayBlock(day, blockId)
    if (!at) return this.refresh()
    const out = tickEdits({ date: at.day, day: at.before, block: at.block, stepId, done: true, task: at.taskBefore, routines: at.routines, away: at.away })
    if ('error' in out) {
      this.say(out.error)
      return this.refresh()
    }
    const { res } = await this.writeSteps(at, out)
    if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say('Odhaczenie spotkało się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    // D474, T1108: the last step ticked off saves the block's routine (its line and card close) and ends the block now, done.
    else if (out.finished) await this.finishBySteps(at, out)
    return this.refresh()
  }

  /**
   * The block of `day` as the bar finds it just before a write of its steps (T793): the day's file read again (with the queue),
   * the block in the day's plan made of it over the snapshot the bar counted, its task's record and the routines as they are
   * now (D473). A block not there – „Tego bloku już nie ma w planie.”, null.
   */
  private async dayBlock(day: string | undefined, blockId: string): Promise<DayBlockAt | null> {
    const folder = this.d.folder()
    if (!folder || !day) return null
    const m = this.model?.state.grid.date === day ? this.model : await folder.widgetModel(this.now)
    const rel = paths.day(day)
    const before = ((await folder.recordView(rel)) as RawRecord | undefined) ?? null
    const block = m.state.grid.date === day ? dayPlan(m.ctx.snapshot, before ? dayFileFrom(before, day) : null).find((b) => b.id === blockId) : undefined
    if (!block) {
      this.say(BLOCK_GONE)
      return null
    }
    const taskRel = block.task ? paths.record('request', block.task) : null
    const taskBefore = taskRel ? (((await folder.recordView(taskRel)) as RawRecord | undefined) ?? null) : null
    const routines = (await folder.collection('routine').catch(() => [])).map(routineFrom).filter((x): x is Routine => !!x)
    return { day, rel, before, block, taskRel, taskBefore, routines, away: !featureOn(m.rd, 'routines') }
  }

  /** The day's file and the task's record as a change of the steps leaves them: one edit of the queue (and what it made). */
  private async writeSteps(at: DayBlockAt, out: BlockStepsEdit): Promise<{ res: EditOutcome[]; made: Array<{ entry: EditEntry; made: RawRecord | null }> }> {
    const made = [
      { entry: recordEdit(at.rel, at.before, out.day), made: out.day as RawRecord },
      { entry: at.taskRel && out.task ? recordEdit(at.taskRel, at.taskBefore, out.task) : null, made: (out.task ?? null) as RawRecord | null }
    ].filter((x): x is { entry: EditEntry; made: RawRecord | null } => x.entry != null)
    const res = made.length ? await this.d.edit(made.map((x) => x.entry)) : []
    return { res, made }
  }

  /**
   * The version of a block's routine picked on the bar (D481, T1110): written into the day as the panel's and the card's switch
   * writes it (`routineVersionEdits` – the routine's list of that version kept by the day); the ticks stay the day's.
   */
  private async pickRoutineVersion(day: string | undefined, blockId: string, version: RoutineVersion): Promise<void> {
    const at = await this.dayBlock(day, blockId)
    if (!at) return this.refresh()
    const out = routineVersionEdits({ date: at.day, day: at.before, block: at.block, version, routines: at.away ? [] : at.routines })
    if ('error' in out) {
      this.say(out.error)
      return this.refresh()
    }
    const { res } = await this.writeSteps(at, out)
    if (res.some((o) => o.status !== 'applied' && o.status !== 'waiting')) this.say('Wersja rutyny spotkała się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
    return this.refresh()
  }

  /**
   * The block's list made whole by a tick on the bar (D474, T1104, T1108 – the shared `listWhole`): a block of a routine is
   * saved as ticked off (its line and card close – quiet when saved already), the block ends now, done, when it has begun and
   * not ended (the timer refuses any other quietly). The bar says „Skończono: <nazwa> · Cofnij” – its „Cofnij” takes the end
   * back (the block runs on, its step stays ticked) – or, the block not ended, „Zapisano: … · Cofnij” of the routine.
   */
  private async finishBySteps(at: DayBlockAt, out: BlockStepsEdit): Promise<void> {
    const name = this.names ? blockName(at.block, this.names) : 'blok'
    const version = routineStepsNow(out.day, at.day, at.block, at.routines)?.version ?? 'normal'
    const ids = out.steps.map((s) => s.id)
    const r = await listWhole(this.d.timer, at.day, at.block.id, at.block.routine && !at.away ? { version, steps: ids } : null)
    for (const why of r.said) this.say(why)
    const until = this.mono + ROUTINE_UNDO_MS
    if (r.ended) this.stepsUndo = { kind: 'stepsFinished', block: at.block.id, day: at.day, text: finishedLineText(name), until, end: true, routine: false, edits: [] }
    else if (r.saved) this.stepsUndo = { kind: 'routineSaved', block: at.block.id, day: at.day, text: `Zapisano: ${name} (${ROUTINE_VERSION_NAMES[version]}) – ${ids.length} z ${ids.length}`, until, end: false, routine: true, edits: [] }
  }

  /**
   * A routine's steps saved (D328, T1108 – the shared `routineSaved`) – the same click as the card in „Dziś”, so the first save
   * closes both (its line goes): first `routine.done` (saved elsewhere already – refused, nothing more written), then the steps
   * saved ticked off in the day with the version picked (only added – T1112; one state with the panel „Kroki”), then – the list
   * whole and the ticks written – the end of the block (D474). Its line „Zapisano: … · Cofnij” (or „Skończono: …”) comes once
   * all of it is written (T1114: a „Cofnij” before it would miss what is still being written) and stays for a while.
   */
  private async routineDone(day: string | undefined, routine: BarRoutine, version: RoutineVersion, add: string[], remove: string[] = []): Promise<void> {
    if (!day) return this.refresh()
    // What the day will have of the list: its ticks (the view's) with the change – `routine.done` records it (T1112).
    const off = new Set(remove)
    const steps = routine[version].map((s) => s.id).filter((id) => (add.includes(id) || routine.done?.includes(id)) && !off.has(id))
    let made: Array<{ entry: EditEntry; made: RawRecord | null }> = []
    let after = { done: steps.length, of: routine[version].length }
    const savedText = () => `Zapisano: ${routine.name} (${ROUTINE_VERSION_NAMES[version]}) – ${after.done} z ${after.of}`
    const base = { block: routine.block, day, routine: true }
    try {
      const r = await routineSaved(
        this.d.timer,
        day,
        routine.block,
        { version, steps },
        async () => {
          const at = await this.dayBlock(day, routine.block)
          const out = at ? routineSaveEdits({ date: day, day: at.before, block: at.block, version, done: add, undone: remove, task: at.taskBefore, routines: at.away ? [] : at.routines }) : null
          if (!at || !out) return { ok: false, finished: false }
          if ('error' in out) {
            this.say(out.error)
            return { ok: false, finished: false }
          }
          after = { done: out.steps.filter((s) => s.done).length, of: out.steps.length }
          const w = await this.writeSteps(at, out)
          made = w.made
          const ok = w.res.every((o) => o.status === 'applied' || o.status === 'waiting')
          if (!ok) this.say('Odhaczenie spotkało się ze zmianą z innego komputera – odpowiedz na pytanie w oknie głównym.')
          return { ok, finished: out.finished === true }
        },
        // T1122: the routine's „Cofnij” from the moment it is saved – shown once all is written (T1114), or alone when the rest fails.
        () => (this.stepsUndo = { ...base, kind: 'routineSaved', text: savedText(), until: this.mono + ROUTINE_UNDO_MS, end: false, edits: [], pending: true })
      )
      for (const why of r.said) this.say(why)
      if (r.saved) this.stepsUndo = { ...base, kind: r.ended ? 'stepsFinished' : 'routineSaved', text: r.ended ? finishedLineText(routine.name) : savedText(), until: this.mono + ROUTINE_UNDO_MS, end: r.ended, edits: made }
    } finally {
      // A write that threw: the routine stays saved – its „Cofnij” alone, now.
      if (this.stepsUndo?.pending) this.stepsUndo = { ...this.stepsUndo, pending: false }
    }
    return this.refresh()
  }

  /**
   * „Cofnij” of the bar's line after steps (T1105, T1109 – the shared `undoAfterSteps`): the end of the block first (it runs
   * on) – refused, nothing more is taken back (D482); then the routine's save (its line and card come back), then the ticks
   * the save wrote (each file back while it stands as the save left it).
   */
  private async undoStepsLine(): Promise<void> {
    const u = this.stepsUndo
    // A save still writing has nothing of its own to take back yet (T1114, T1122).
    if (u?.pending) return this.refresh()
    this.stepsUndo = null
    const folder = this.d.folder()
    if (u) {
      const ticks = folder && u.edits.length
        ? async () => {
            const back: EditEntry[] = []
            for (const x of u.edits) {
              const now = ((await folder.recordView(x.entry.rel)) as RawRecord | undefined) ?? null
              const inv = editStands(x.entry, now, x.made) ? inverseEdit(x.entry, now, x.made) : null
              if (inv) back.push(inv)
            }
            if (back.length) await this.d.edit(back)
          }
        : null
      const why = await undoAfterSteps(this.d.timer, { day: u.day, block: u.block, end: u.end, routine: u.routine, ticks })
      if (why) this.say(why)
    }
    return this.refresh()
  }

  /** A click of the bar it can take back (D564 P18): its line for `CLICK_UNDO_MS`, in place of the line of an older click. */
  private clickDone(kind: ClickUndo['kind'], text: string, w: TimerResult['wrote'], more: ClickMore = {}): ClickUndo | null {
    return w?.ids.length ? this.lineOf({ kind, text, day: w.day, ids: [...w.ids], ...more }) : null
  }

  /** The line of a click, in place of the one before it, for its `CLICK_UNDO_MS`. */
  private lineOf(click: Omit<ClickUndo, 'seq' | 'until'>): ClickUndo {
    const u: ClickUndo = { ...click, seq: ++this.clickSeq, until: 0, ...(this.d.phone === true && this.view?.hidden ? { hidden: true as const } : {}) }
    this.clickUndo = u
    this.renew(u)
    return u
  }

  /**
   * D1126: an answer of a question written (`w` – what it wrote) – on the phone its line „<co się stało> · Cofnij” for 10 s, as after a click of a button: under the folded bar it stands in
   * the question's place. `text` null – nothing said: a computer's bar has no such line (`answerWords`).
   */
  private answerDone(text: string | null, w: TimerResult['wrote']): void {
    if (text) this.clickDone('answer', text, w)
  }

  /**
   * What the phone's row says after the answer `act` of the line `line` (D1126), in the words of the bar's other clicks: a block begun, taken off, parked or ended is named; any other
   * answer – the question and the button's words (`answeredText`). Null – a computer (but for „Dalej?” answered by a global shortcut, D1116).
   */
  private answerWords(line: string, kind: string, id: string, act: string, at: number | null): string | null {
    if (this.d.phone !== true && !this.keyNow) return null
    const v = this.view
    const name = (block: string) => this.blockNameOf(block) ?? 'blok'
    if (kind === 'wait' || kind === 'anchor') return act === 'start' ? startedLineText(name(id)) : act === 'park' ? parkedLineText(name(id)) : act === 'cancel' ? cancelledLineText(name(id)) : null
    if ((kind === 'next' || kind === 'next2') && act === 'endedAt') return finishedLineText(name(this.askedOf(kind, line) ?? ''))
    if (kind === 'workEnd' && act === 'yes') return END_OF_WORK_TEXT
    const shown: Pick<BarLine, 'text' | 'actions'> | undefined = v?.question?.id === line ? v.question : v?.lines.find((l) => l.id === line || l.asks === line)
    // „Jak minął dzień?” standing for „Koniec pracy?” (D1106): its „Przerwa” and „Pracuję” answer that question.
    return shown ? answeredText(kind === 'workEnd' ? { ...shown, text: 'Koniec pracy?' } : shown, act, at == null ? null : clockOf(at)) : null
  }

  /** The line's `CLICK_UNDO_MS` from now – of a click by a global shortcut `KEY_UNDO_MS` (D1116). */
  private renew(u: ClickUndo): void {
    if (this.keyNow) u.key = true
    const term = u.key ? KEY_UNDO_MS : CLICK_UNDO_MS
    u.until = this.mono + term
    setTimeout(() => void this.refresh(), term + 50).unref?.()
  }

  /**
   * More of the click `u` written: its line stands meanwhile whatever its 10 s (a refresh never takes it away under the write), and its „Cofnij” waits for
   * the write and takes it back too (`undoClickLine`). `null` – no line to hold.
   */
  private async adding<T>(u: ClickUndo | null, write: () => Promise<T>): Promise<T> {
    if (!u) return write()
    const run = write()
    const all: Promise<void> = Promise.allSettled([u.adding, run]).then(() => {
      if (u.adding === all) u.adding = undefined
    })
    u.adding = all
    return run
  }

  /** The line of an extension of `block` that more of it joins (D1100): standing, or held by a write; not one being taken back. */
  private extendedLine(block: string | null | undefined): ClickUndo | null {
    const u = this.clickUndo
    return u?.extended && u.extended.block === block && (u.adding != null || (!u.undoing && u.until > this.mono)) ? u : null
  }

  /**
   * An extension of `block` (`write`, D1100) and its line „Przedłużono do HH:MM · +15 · +30 · Cofnij”. While the line of an extension of the same block stands,
   * more of it („+15”, „+30”, another „Przedłuż +15”) joins it – its „Cofnij” takes back all of them, the line keeps its place and gets its 10 s anew.
   */
  private extending(block: string | null | undefined, write: () => Promise<TimerResult>): Promise<TimerResult> {
    const line = this.extendedLine(block)
    return this.adding(line, async () => {
      const r = await write()
      if (!r.ok || !block || !r.wrote?.ids.length) return r
      if (line && this.clickUndo === line && line.day === r.wrote.day) {
        line.ids.push(...r.wrote.ids)
        this.renew(line)
      } else {
        const u = this.clickDone('extend', '', r.wrote)
        if (u) u.extended = { block, end: null }
      }
      return r
    })
  }

  /** „+15” / „+30” of „Przedłużono do …” (D1100): the same block longer still; past the boundary it waits for „Potwierdź” under the buttons (D86). */
  private async extendMore(id: string, minutes: number, button: string): Promise<void> {
    const u = this.clickUndo
    if (!u?.extended || `${u.kind}:${u.seq}` !== id) {
      this.say(CLICK_LINE_OLD)
      return this.refresh()
    }
    if (u.undoing || u.adding) return
    const { block } = u.extended
    const c: TimerIn = { a: 'extend', block, minutes, fromNow: true, day: u.day }
    const r = await this.extending(block, () => this.d.timer(c))
    const cost = r.confirm
    if (cost) this.wait(button, extendLabel(minutes), cost, () => this.d.timer(secondClick(c, cost)), minutes, block)
    else {
      this.setPending(null)
      if (!r.ok && r.why) this.say(r.why)
    }
    return this.refresh()
  }

  /**
   * The name of the block a click of the bar ends, as the bar knows the day now (its line „Skończono: …”, D564 P18): the one it names (`block` –
   * „Skończyłem: <nazwa>” in front or behind, D666, D680), else „Dalej” – the block in front, an older „Skończyłem” – the running session.
   */
  private endingName(kind: 'next' | 'finished' | 'park' | 'bgEnd', block: string | undefined): string | null {
    const m = this.model
    if (!m) return null
    const t = timerNow(m.state)
    const session = t.fg?.info.rules.kind === 'session' ? t.fg : t.bg.find((x) => x.info.rules.kind === 'session')
    const id = kind !== 'next' && block ? block : kind === 'bgEnd' ? null : kind === 'finished' ? (session?.info.id ?? null) : (t.fg?.info.id ?? null)
    return id ? this.blockNameOf(id) : null
  }

  /** A block of the bar's day by its id, named as everywhere (`nameById`); null before the first view. */
  private blockNameOf(id: string): string | null {
    const m = this.model
    const names = this.names
    return m && names ? nameById(id, namingOf(m.ctx, m.state.facts), names) : null
  }

  /**
   * „Cofnij” of the line after the bar's click (D564 P18): an `undo` of each event that click wrote (`undoClick`). The cost its „Dalej”
   * left waiting goes for good at this click – a „Potwierdź” would start the block beside the one coming back (its „Start” can be
   * clicked again). While it is written the line says „Cofam…” and more clicks of it do nothing. Done, or refused for good (`clickGone`
   * – something since depends on it, …): the line goes; refused for a while (the day's logs not readable now) or a throw – the line
   * stays for another „Cofnij” until its 10 s end. A line no longer in force (`id` – `<kind>:<seq>`) takes nothing back.
   */
  private async undoClickLine(id: string): Promise<void> {
    const u = this.clickUndo
    if (!u || `${u.kind}:${u.seq}` !== id) {
      this.say(CLICK_LINE_GONE)
      return this.refresh()
    }
    if (u.undoing) return
    if (u.kind === 'fewer' || u.kind === 'better') return this.undoToggle(u)
    u.undoing = true
    // „+15” or „Wraca na listę” of the line still being written: taken back with the rest.
    if (u.adding) await u.adding.catch(() => undefined)
    const p = this.pending
    // The cost its „Dalej” left waiting, or one of the same extension („+15” past the boundary, D1100), goes with it.
    const held = !!p && (p.undoOf === u || (u.extended != null && p.minutes != null && (p.block ?? p.shown) === u.extended.block))
    if (held) this.setPending(null)
    this.markUndoing(u, held)
    try {
      // The phone's answer of „Zadanie zrobione?” (D1126) wrote only the task's record – no events to take back; not written – said, the line stays (T6466).
      const r: TimerResult = u.record
        ? { ok: await this.untickTask(u.record, 'Nie cofnięto – spróbuj jeszcze raz albo zmień odpowiedź w „Sprawach”.'), why: null, confirm: null }
        : await this.d.timer({ a: 'undoClick', ids: u.ids, day: u.day })
      // Refused for good with a task ticked off (D1095): it stays done, so the line stays too – „Wraca na listę” needs no end taken back.
      if (r.code === 'clickGone' && u.task && !u.task.back) {
        u.gone = true
        this.renew(u)
      } else if ((r.ok || r.code === 'clickGone') && this.clickUndo === u) this.clickUndo = null
      // D1095: the end taken back – the task too (refused – nothing more is taken back, D482).
      if (r.ok && u.task) await this.untickTask(u.task)
      if (!r.ok && r.why) this.say(r.why)
    } catch (e) {
      this.say(`Nie cofnięto: ${e instanceof Error ? e.message : String(e)}`)
      this.d.log('warn', 'pasek: cofnięcie kliknięcia', e)
    } finally {
      u.undoing = false
    }
    return this.refresh()
  }

  /**
   * „Cofnij” of „Mniej pytań” / „Jest lepiej” switched from „⋯” (D984): the opposite switch – `fewer.end` / `fewer.start`, events every version folds
   * (`fewerOn` knows no `undo` of them, so an `undo` would leave an older computer's bar in the other state). Only while the day still has the state the
   * click left (the day counted afresh first): switched back since – here, in the window, on another computer – or the day gone, nothing is written,
   * the line goes with `CLICK_UNDO_TEXT.later`. Refused or a throw – the line stays for another „Cofnij” until its 10 s end, as `undoClickLine`.
   */
  private async undoToggle(u: ClickUndo): Promise<void> {
    u.undoing = true
    this.markUndoing(u, false)
    try {
      await this.refresh()
      const v = this.view
      if (!v || v.day !== u.day || v.fewer !== (u.kind === 'fewer')) {
        if (this.clickUndo === u) this.clickUndo = null
        this.say(CLICK_UNDO_TEXT.later)
        return this.refresh()
      }
      const r = await this.d.timer({ a: u.kind === 'fewer' ? 'better' : 'fewer', day: u.day })
      if (r.ok && this.clickUndo === u) this.clickUndo = null
      if (!r.ok && r.why) this.say(r.why)
    } catch (e) {
      this.say(`Nie cofnięto: ${e instanceof Error ? e.message : String(e)}`)
      this.d.log('warn', 'pasek: cofnięcie „Mniej pytań”', e)
    } finally {
      u.undoing = false
    }
    return this.refresh()
  }

  /** The line of a click being taken back says „Cofam…” at once – without counting the day again; its cost (`held`) goes from the view. */
  private markUndoing(u: ClickUndo, held: boolean): void {
    const v = this.view
    if (!v) return
    const id = `clickUndo:${u.kind}:${u.seq}`
    this.view = { ...v, ...(held ? { pending: null } : {}), lines: v.lines.map((l) => (l.id === id ? { ...this.clickLine(u), ...(l.said != null ? { said: l.said } : {}) } : l)) }
    this.d.emit(this.current())
  }

  /** The block the bar shows in front now (D621: „Dalej” and „Przedłuż” carry it), null – none; undefined – no day counted yet. */
  private shownFront(): string | null | undefined {
    return this.shownFg
  }

  /**
   * The block an answer of a line is about (D621, T2862): „Dalej?” – the block in its id (`next:<dzień>:<blok>:<próg>`, the one it asked of,
   * whatever view the click came from); another line – the block in front of the view last emitted.
   */
  private askedOf(kind: string, line: string): string | null | undefined {
    return kind === 'next' || kind === 'next2' ? line.split(':').slice(2, -1).join(':') : this.shownFront()
  }

  /** A click refused because another block is in front now (D621, T2862): the bar names the one the refusal saw there (`front`). */
  private sayMoved(r: TimerResult): Promise<void> {
    this.say(this.movedText(r))
    return this.refresh()
  }

  /** The words of a click refused because the bar's front moved on meanwhile (`code: 'moved'`). */
  private movedText(r: TimerResult): string {
    return r.front ? `Już biegnie: ${this.blockNameOf(r.front) ?? 'blok'}` : (r.why ?? MOVED_ON)
  }

  /** A „Przedłuż” waiting for its second click holds the leader's chain at the computer as long as it waits (T2861, T2867; monotonic). */
  private holdPending(): void {
    const p = this.pending
    if (p?.minutes != null) this.d.folder()?.holdDeskChain(p.block ?? p.shown ?? null, Math.max(0, p.until - this.mono))
  }

  /** … and lets it go at once when it is cancelled or confirmed (T2867). */
  private releaseHold(p: Pending | null): void {
    if (p?.minutes != null) this.d.folder()?.holdDeskChain(p.block ?? p.shown ?? null, 0)
  }

  /**
   * The one way the waiting cost changes (T2868): the one before (cancelled, replaced, refused, expired) lets the leader's chain go at
   * once, a new „Przedłuż” holds it as long as it waits; `keep` – „Potwierdź”, whose hold goes once its extension is written.
   */
  private setPending(next: Pending | null, keep = false): void {
    const was = this.pending
    this.pending = next
    // D1116: left by a shortcut – also after its length was changed by „−15” / „+15” (the same button waits).
    const key = this.keyNow ?? (was?.button === next?.button ? was?.key : undefined)
    if (next && key) next.key = key
    const freed = !!was && was !== next && !keep && was.minutes != null
    if (freed) this.releaseHold(was)
    this.holdPending()
    // The line of the same extension stands as long as its cost waits (D1100): „Potwierdź” joins it, one „Cofnij” takes back both.
    const line = next?.minutes != null ? this.extendedLine(next.block ?? next.shown) : null
    if (line) this.renew(line)
    // The hold went (cancelled, expired, refused, replaced by another cost): the leader's pass at once – after the new hold, if any.
    if (freed && next?.minutes == null) this.d.check?.()
  }

  /**
   * „Dalej: <nazwa> · Cofnij” (D620, T2499) after a chain at the computer: the first of the lines for `CLICK_UNDO_MS` from when this bar
   * first saw its start – only one seen at most `DESK_LINE_LATE_MS` after it (late by sync or a restart – the list only); every computer's
   * bar the same way, never while hidden. Its „Cofnij” takes back both blocks (`deskChainPair`).
   */
  private deskChainView(m: NonNullable<WidgetEngine['model']>, now: number, mono: number): void {
    const v = this.view!
    if (v.day !== this.deskDay) {
      this.deskSeen.clear()
      this.deskDay = v.day
    }
    if (v.day == null) return
    const at = new Map<string, number>()
    for (const e of m.ctx.events) if ((e as { autoRule?: unknown }).autoRule === DESK_CHAIN_RULE && e.k === 'block.start') at.set(e.id, (e as { at: number }).at)
    let line: { id: string; until: number; block: string } | null = null
    for (const a of m.state.facts.autos) {
      if (a.rule !== DESK_CHAIN_RULE || a.k !== 'block.start' || !a.block) continue
      const until = this.autoLineUntil(a.id, at.get(a.id), now, mono)
      if (until > mono && deskChainPair(m.state, a)?.alive && (!line || until > line.until)) line = { id: a.id, until, block: a.block }
    }
    if (line && !v.hidden) v.lines = [{ id: `deskChain:${line.id}`, text: `Dalej: ${this.blockNameOf(line.block) ?? 'blok'}`, actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }, ...v.lines]
  }

  /**
   * Until when (mono) the bar's line of an automatic action stands (D620, D667): `CLICK_UNDO_MS` from when this bar first saw it – none for one first
   * seen over `DESK_LINE_LATE_MS` after its instant `at` (ms; late by sync or a restart – the list only). The sightings are the day's (`deskSeen`).
   */
  private autoLineUntil(id: string, at: number | undefined, now: number, mono: number): number {
    if (!this.deskSeen.has(id)) {
      const fresh = now - (at ?? Number.NEGATIVE_INFINITY) <= DESK_LINE_LATE_MS
      this.deskSeen.set(id, fresh ? mono + CLICK_UNDO_MS : 0)
      if (fresh) setTimeout(() => void this.refresh(), CLICK_UNDO_MS + 50).unref?.()
    }
    return this.deskSeen.get(id)!
  }

  /**
   * „Skończono: <nazwa> · Cofnij” (D667) after a regeneration at the computer ended by itself at its planned end (`regenPlan`): the first of the lines,
   * as the chain's (`autoLineUntil` – 10 s from its first sight, none when seen late), while its „Cofnij” still holds (`regenPlanUndoable` – nothing else
   * took the front since); never while hidden. Late is counted from when the end was written (its `t`, R1 – the computer at which you are writes it up
   * to `REGEN_WRITE_MS` after the zero; one that came by sync later – the list only). Its „Cofnij” – an `undo` of that end (`undoAutoLine`). After
   * `deskChainView` (the day's sightings).
   */
  private regenPlanView(m: NonNullable<WidgetEngine['model']>, now: number, mono: number): void {
    const v = this.view!
    if (v.day == null) return
    let line: { id: string; until: number; block: string } | null = null
    for (const a of m.state.facts.autos) {
      if (a.rule !== REGEN_PLAN_RULE || a.k !== 'block.end' || !a.block) continue
      const e = m.ctx.events.find((x) => x.id === a.id) as { at?: unknown; t?: unknown } | undefined
      const written = typeof e?.t === 'number' ? e.t : typeof e?.at === 'number' ? e.at : undefined
      const until = this.autoLineUntil(a.id, written, now, mono)
      if (until > mono && regenPlanUndoable(m.state, a) && (!line || until > line.until)) line = { id: a.id, until, block: a.block }
    }
    if (line && !v.hidden) v.lines = [{ id: `regenPlan:${line.id}`, text: finishedLineText(this.blockNameOf(line.block) ?? 'blok'), actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }, ...v.lines]
  }

  /** „Cofnij” of the line „Dalej: …” (D620): an `undo` of the chain's start – the engine takes back its end too; the line goes either way. */
  private undoDeskChain(start: string, day: string | undefined): Promise<void> {
    return this.undoAutoLine(start, day)
  }

  /** „Cofnij” of a line of an automatic action (D620, D667): an `undo` of it; the line goes either way (a refusal says why in the bar). */
  private async undoAutoLine(id: string, day: string | undefined): Promise<void> {
    this.deskSeen.set(id, 0)
    const r = await this.d.timer({ a: 'undo', target: id, day })
    if (!r.ok && r.why) this.say(r.why)
    return this.refresh()
  }

  /** A cost waits for its second click within 10 s, in place of its button. */
  private wait(button: string, label: string, cost: NonNullable<TimerResult['confirm']>, redo: () => Promise<TimerResult>, minutes?: number, block?: string, shown?: string | null): void {
    // „Przedłuż” waiting: no chain at the computer ends its block meanwhile (T2861) – `setPending` holds it.
    this.setPending({ button, text: costText(label, cost), until: this.mono + CONFIRM_MS, redo, ...(minutes != null ? { minutes } : {}), ...(block ? { block } : {}), ...(shown !== undefined ? { shown } : {}) })
    setTimeout(() => void this.refresh(), CONFIRM_MS + 50).unref?.()
  }

  /**
   * „Przedłuż” waiting for its second click, 15 min longer or shorter (at least 15, at most `EXTEND_MAX_MIN`): its new cost
   * with new 10 s – only judged, never written; a length that costs nothing still waits for „Potwierdź” (a step is never
   * the extension itself).
   */
  private async extendStep(delta: number): Promise<void> {
    const p = this.pending
    if (!p || p.minutes == null || p.until <= this.mono) return
    const minutes = Math.min(EXTEND_MAX_MIN, Math.max(15, p.minutes + delta))
    if (minutes === p.minutes) return
    const day = this.current().day ?? undefined
    // The block shown at the first click goes with every step (D621, T2862).
    const c: TimerIn = { a: 'extend', minutes, fromNow: true, day, ...(p.block ? { block: p.block } : {}), ...(p.shown !== undefined ? { shown: p.shown } : {}) }
    const r = await this.d.timer({ ...c, probe: true })
    // Cancelled, confirmed or replaced while the step was judged (T2868): the step brings nothing back.
    if (this.pending !== p) return this.refresh()
    const cost = r.confirm
    if (cost) this.wait(p.button, extendLabel(minutes), cost, () => this.d.timer(secondClick(c, cost)), minutes, p.block, p.shown)
    else if (r.ok) {
      this.setPending({ button: p.button, text: `${extendLabel(minutes)}: bez kosztu`, until: this.mono + CONFIRM_MS, redo: () => this.d.timer(c), minutes, ...(p.block ? { block: p.block } : {}), ...(p.shown !== undefined ? { shown: p.shown } : {}) })
      setTimeout(() => void this.refresh(), CONFIRM_MS + 50).unref?.()
    } else {
      this.setPending(null)
      if (r.code === 'moved') return this.sayMoved(r)
      if (r.why) this.say(r.why)
    }
    await this.refresh()
  }

  /**
   * A notification's line clicked (its panel opened on it): a sighting only of a question or the reserve's message the
   * bar shows now – a line held back (a session, a class) or not there, or any other text of an address, writes nothing
   * (the address only opens a view).
   */
  notificationSighting(line: string): string[] {
    const v = this.current()
    if (v.day == null || !SEEN_LINE.test(line)) return []
    return v.question?.id === line || v.lines.some((l) => l.id === line || l.asks === line) ? [line] : []
  }

  /**
   * The questions a window that sees them shows (D231): „Dalej?” and the lines the bar shows, not those folded in „⋯” – the
   * bar's own rule (`barLines`, OK-1), so a click of the desktop bar counts what it shows.
   */
  shownQuestions(): string[] {
    const v = this.current()
    if (v.day == null) return []
    return seenIds(v.question, barLines(v.lines, v.quiet).shown)
  }
}
