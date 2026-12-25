/**
 * One data folder in the main process (spec „Dane, komputery i ustawienia”, „Kilka komputerów”): the local journal and
 * the logs, the records and the queue of edits, this computer's presence and the others', who leads, „nieustalony”, and
 * the leader's tasks – creating the day, writing the segments of minutes and the descents to the reserve (the questions,
 * notifications and backups are run by the scheduler of E4a from the same decisions). Everything this computer's state
 * needs that is not in the folder – the journal, the queue, the life marker – lives in `stateDir`, separate for every
 * folder.
 *
 * The scheduler calls `check()` every 15 s (and on events of the watcher); the sync simulator of E1 calls it on its own
 * virtual clock with a faulty file system.
 */
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { writeFileAtomic } from '../datastore/atomic'
import type { ComputerRow, RemovedItem, RemovedList, SearchCorpus } from '@shared/api'
import { EventClock, type ClockSources } from '@shared/data/clock'
import { inverseEdit, sameContentAs, setAt, type MergeConflict } from '@shared/data/merge'
import { classify, historyKey, isPhoneCopy, paths, ID_COLLECTIONS } from '@shared/data/paths'
import { readLogText } from '@shared/data/logText'
import { dayBlocks, dayRaw, isRaw as isPlainRecord } from '@shared/data/dayEdits'
import { recordEdit } from '@shared/data/merge'
import { CARRY_BACK_DAYS, carriedDropEvents, carryParkDrafts, carryParked } from '@shared/engine/parked'
import { REMOVED_KINDS, REMOVED_MS, removalMarks, removedWith, restoredDay, type DayRemoval } from '@shared/data/removed'
import { activityOf, type Activity } from '@shared/engine/activity'
import { answerEvents, autoActions, closedSince, fixedStartPausesClosed, nextCheckAt, nextDeadline, questionsOf, regenDeadline, regenEndOf, regenZerosOf, REGEN_PLAN_RULE, REGEN_PRESENT_MIN, REGEN_WRITE_MS, runFromOf, selfEndSeenMarks, shutdownActions, type AutoEvent, type Question } from '@shared/engine/auto'
import { simEvents } from '@shared/engine/sim'
import { groupLogDrafts, groupLogUndo, type GroupSkip } from '@shared/engine/groupEdit'
import { restStartsAgain, restStartsDrafts } from '@shared/engine/restStarts'
import { lateWakeBack, lateWakeChange, lateWakeText, lateWakeUndoOf, type LateWakeShown, type LateWakeUndo } from '@shared/engine/lateWakeApply'
import { REST_LATE_GONE, restLate, restLateBack, restLateUndoOf, type RestLateShown, type RestLateUndo } from '@shared/engine/restLate'
import { WOKE_TEXT, wokeNow, wokeNowBack, wokeNowBackRaw, wokeNowRaw, wokeNowText, wokeNowUndoOf, type WokeNowUndo } from '@shared/engine/wokeNow'
import { confirmPastDrafts } from '@shared/engine/confirmPast'
import { PAST_TEXT, pastChange, pastChangeBack, type PastAct, type PastHours, type PastUndo } from '@shared/engine/pastFix'
import { foregroundRuns, templateDoneDrafts, templateDoneUndo, type DayRun, type DoneSkipWhy } from '@shared/engine/templateApply'
import { createDay, nextWakeForBedtime, snapshotEntries, type HolidayLookup } from '@shared/engine/createDay'
import { dayContextOf } from '@shared/engine/context'
import { plannedStartMin } from '@shared/engine/planEdit'
import { computeDay, newSegments, type DayContext, type DayState } from '@shared/engine/day'
import { NO_POWER, powerNeedOf, type PowerNeed } from '@shared/engine/power'
import { requestAction, type RequestAction } from '@shared/engine/requests'
import { timerAction, timerNow, type ActionResult, type ResultCode, type TimerAction, type TimerDraft, type TimerNow, undoNeedsActivity } from '@shared/engine/timer'
import { dayStart, weekStart } from '@shared/time/day'
import { goalsDates, goalsProgress, type GoalsView } from '@shared/engine/goals'
import { daysViewOf, forecastTiles, unknownDay, weekDates, weekViewOf, whenOf, type DaysView, type HorizonDay, type WeekView } from '@shared/engine/week'
import { monthDates, monthDayOf, type MonthView } from '@shared/engine/calendarViews'
import { goalsEdits, NO_GOALS, previousMonth, type GoalsPatch } from '@shared/model/goals'
import { computeEnergy, energyNow, newDescents, type EnergyState } from '@shared/engine/energy'
import { betterFreeze, foldFacts, isRunning, isRunningRequest, type BlockFact, type DayFacts } from '@shared/engine/facts'
import { correctionEnd, freezeDecision, gradeLineFrom, isFreeDay, lastEventsOf, openedAtOf, WRITERS_DAYS, type GradeLine } from '@shared/engine/freeze'
import { dayGame, notesSum, storedGame, weekOf, type GameDay, type GameDayInput } from '@shared/engine/game'
import { gameView, regenWaysOf, ROOM_ITEMS, storedWays, type Celebration, type GameView } from '@shared/engine/progress'
import { sideBOf, storedModules, type DayMeasure, type MeasureModules, type SideB } from '@shared/engine/sideB'
import type { DaySummary } from '@shared/engine/daySummary'
import { periodFrom, statsOf, type DayStats, type StatsPeriod, type StatsResult } from '@shared/engine/stats'
import { blockSamples, durationHint, hintRulesOf } from '@shared/durationHint'
import { blockDurations, DURATION_HISTORY_DAYS, durationHistoryOf, holdsAdded, type DurationHistory, type DurationSample } from '@shared/engine/durationHistory'
import { PAST_BLOCK_DAYS, pastBlocksOf, pastBlockSamples, type PastBlock } from '@shared/similar'
import { calibrationPeriod, costProposals, feltCosts, feltCountsOf, feltDays, inCalibration, timeProposals, type CalibrationDay, type CalibrationPeriod, type CostEvidence, type CostProposal, type FeltCounts, type FeltEstimate, type TimeProposal, type TimeSample } from '@shared/engine/calibration'

import { inProcess, type Worker } from '../worker/host'
import { casesFrom, casesRitual, dayFactsOf, taskQuestions, type CasesRitual } from '@shared/engine/cases'
import { CLOSE_WINDOW_H, closeDayDrafts, closeRefusal, closeUndoEvents, ritualActivity, ritualAnswer, ritualRows, unclosedDays, type CloseOptions, type DayLog, type RitualRow, type RitualValue, type RitualView } from '@shared/engine/ritual'
import { atOf, gridOf, idxOf } from '@shared/engine/grid'
import { derivedId } from '@shared/model/ids'
import { CLOSE_HOWS, compareEvents, daySnapshotOf, isKnown, parseEvent, REGRADE_FROM_RULES, RULES_VERSION, type AnyEvent, type Answer, type CloseHow, type Domain, type FeltCost, type Signal } from '@shared/model/events'
import { sameCosts } from '@shared/model/blockCosts'
import { placeOf, type LoggedPools, type Pool } from '@shared/model/categories'
import { dayFileFrom, lectureFrom, templateFrom, type DayFile, type LectureSeries, type PlanBlock, type Template } from '@shared/model/plan'
import { MODULES, personName, proposalKey, RD_SCHEMA, rdFrom, type ModuleId, type WriteOnceField } from '@shared/model/rd'
import { runningRequestOf } from '@shared/engineView'
import { BAR_COST_AHEAD_MS, BAR_COST_AHEAD_TEXT, BAR_COST_GONE_TEXT, barCostAfter, CLICK_UNDO_MS, CLICK_UNDO_WRITE_MS, FELT_DAY_CLOSED_TEXT, FELT_DAY_FROZEN_TEXT, FELT_GONE_TEXT, FELT_NO_ENERGY_TEXT, type BarCostClick, type BarCostResult, type BarFeltClick, type BarFeltResult, type RunningRequest } from '@shared/widget'
import { feltAskFact, feltEndAt, feltRated } from '@shared/engine/feltAsk'
import { feltHistoryFrom, feltHistoryOf, type FeltHistory } from '@shared/engine/feltLearn'
import { barCostBasis, barCostOf, COST_DAY_GONE_TEXT } from '@shared/engine/costChange'
import { CLICK_UNDO_TEXT, clickUndoEvents } from '@shared/engine/clickUndo'
import { typeChangeUndo } from '@shared/engine/typeChange'
import { shortNightOf, type ShortNight } from '@shared/engine/shortNight'
import { acceptCheckinAt, acceptedCheckinEvent, CHECKIN_DONE_TEXT, CHECKIN_GONE_TEXT, CHECKIN_SKIPPED_DAY_TEXT, checkedIn, checkinEvent, checkinOpen, strandedCheckin, USUAL_ANSWERS, type CheckinWriteResult } from '@shared/engine/checkin'
import { requestFrom, type RequestRecord } from '@shared/model/requests'
import { blockName, type Names } from '@shared/blockName'
import { featureOn } from '@shared/model/features'
import { ownSteps } from '@shared/model/routineSteps'
import { routineCostsOf, routineFrom, routinesRegenAfterOf, type Routine } from '@shared/model/routines'
import { countDatesToRead, ruleDates, seriesFrom, seriesLast, seriesPlans, typeOfDays, type Series, type SeriesPlan } from '@shared/model/series'
import type { CsvDay } from '@shared/engine/csv'
import { changeOrder, isDayTypeId, settingsOn, type DayTypeId, type SettingsChange } from '@shared/model/settings'
import { sessionsMoved } from '@shared/model/sessionMigration'
import { daySettings, snapshotSettings } from '@shared/model/templateSessions'
import { decideLeader, minuteGate, phoneSilent, SILENT_MS, soundComputer, type LeaderDecision, type Peer } from '@shared/sync/leader'
import type { SyncState } from '@shared/sync/syncLines'
import { countsClosed, deviceName, deviceOf, PRESENCE_IDLE_EVERY_MS, type Device, type Presence } from '@shared/sync/presence'
import { Settle, type SettleReason } from '@shared/sync/settle'
import { logicalDayOf } from '@shared/time/day'
import { addDays, isIsoDate } from '@shared/time/zone'
import { EditQueue, type Outcome, type QueuedEdit } from './editQueue'
import { sessionFixEdits, sessionMoveEdits } from './sessionMove'
import { EventLog, type DayRead, type EventDraft } from './eventLog'
import { isRootGone, rootGuarded, type DataFs } from './fsio'
import { HISTORY_AWAY, NO_REMOTE_HISTORY, PHONE_COPY_LATER, RecordHistory } from './history'
import { PresenceStore, stillForgotten } from './presenceStore'
import { RecordStore } from './records'
import { nodeAttachmentFiles, type AttachmentFiles } from './attachments'
import { ATTACHMENTS_UNREAD_TEXT, attachmentFrom, attachmentRel, attachmentUndoOf, ownAttachmentIds, purgeDue, removalEdits, restoreEdits, type Attachment } from '@shared/model/attachment'
import { mapLimit } from '../datastore/concurrency'

export const OBSERVE_EVERY_MS = 5 * 60_000
/** The leader looks for attachments to delete this often (T806). */
export const ATTACHMENT_SWEEP_MS = 60 * 60_000

/** How long the window may still say that a phone's change of a record gone from the data folder went to its history (D889). */
export const PHONE_KEPT_MS = 10 * 60_000

/**
 * A phone's copy (`-IPHONE-`) of a record never seen here whose file is missing (T4714) waits this long for the file, then its change
 * goes to the record's history all the same (D889, T4727) – counted only while this computer is settled, the OneDrive process runs
 * and OneDrive is seen bringing files here (`PHONE_COPY_DELIVERY_MS`, T4753); otherwise counted again from the next look.
 */
export const PHONE_COPY_WAIT_MS = 10 * 60_000
/**
 * A record a block still names whose file is not in the folder, with no removal of it known: this long from the first look that missed it it may still be on its way – then
 * it is taken for gone (T6899: a folder restored from a backup has no history to tell it).
 */
export const NAMED_WAIT_MS = 10 * 60_000
/** The kinds of records others name by their id (a block its routine, a day its template), so that one not there must be told: gone, or not known now. */
const NAMED_KINDS = ['template', 'routine'] as const

/**
 * OneDrive brings files here while another device's presence file was seen changing within this long (T4753): a device on refreshes it
 * at least every `PRESENCE_IDLE_EVERY_MS`, plus a minute on the way. Without one (offline, OneDrive paused, nobody else on) a phone's
 * copy waits on – it stays in the folder, nothing is lost.
 */
export const PHONE_COPY_DELIVERY_MS = PRESENCE_IDLE_EVERY_MS + 60_000

/** What the main window may write to a day's log, and what each concerns (spec „Każde zdarzenie podaje, czego dotyczy”). */
const USER_EVENTS: Record<string, Domain> = {
  'boundary.approve': 'timer',
  'boundary.undo': 'timer',
  'boundary.exception': 'timer',
  'block.park': 'timer',
  'block.cancel': 'timer',
  'block.addConfirm': 'timer',
  'block.exchange': 'game',
  'work.end': 'timer',
  'day.snapshot': 'timer',
  'energy.checkin': 'energy',
  'energy.module': 'energy',
  'module.set': 'meta',
  // The ritual's felt cost of a category (D319): passive, never the timer's (an older version installs no faster for it).
  'cost.felt': 'energy',
  // The felt cost of blocks and of the day (D908, D909, T5000): passive like `cost.felt` – an older version ignores them and installs as usual.
  'block.felt': 'energy',
  'day.felt': 'energy',
  // Time freed in today's plan (D375): the timer's – an older version, whose bar would not ask about the gap, installs at once.
  'plan.freed': 'timer',
  // The cost of a begun block from a minute on (D501, T1300): the timer's on purpose – an older version, which counts the block by
  // its start, installs the new version without the 24 h (`unknownTimerEvents`); passive for this version's day engine (`PASSIVE`).
  'block.cost': 'timer',
  // The tree of categories changed (D510, T1313): passive; the timer's on purpose – an older version, which shows no tree, installs at once.
  'tree.change': 'timer'
}
/** The journal keeps own events of this many days back (spec: until the day's freeze plus 7 days – freezing is E6). */
export const JOURNAL_KEEP_DAYS = 14
/**
 * How far the numbers of this computer's events go on past the highest known when a new journal opens the folder and one of its own logs
 * cannot be read then (DA-5): more than this computer could have written – no number of that log is used again.
 */
export const OWN_NUMBERS_SKIP = 1_000_000_000
/** Why a change was not written: its file (or its history) cannot be read now. */
export const FILE_UNREAD_TEXT = 'plik jest teraz nieczytelny – zmiana nie została zapisana, spróbuj za chwilę'
const COMPACT_EVERY_MS = 60 * 60_000
/** Conflict copies of the records are looked for this often (and at the first check). */
const COPY_SCAN_MS = 60_000
/** Own changes waiting this long with the folder there are said too (A3-07 review). */
export const UNSYNCED_SAY_MS = 5 * 60_000
/** Files of a folder of records read side by side (A3-08). */
const DIR_CONCURRENCY = 16
/**
 * A record of a list for showing (the requests of years, routines, templates in the window) looked at this recently is
 * taken from memory without looking at its file again – one look at thousands of files per change was over 0.1 s on a
 * plain disk (spec „Skala”). This computer's own writes are known at once; another computer's change shows at most this
 * much later. What a day is made from is always looked at.
 */
export const LIST_TRUST_MS = 60_000
/**
 * Days back the leader looks for one to freeze: 72 h after a day's end reaches four of them, but every computer may be
 * off for weeks – a day frozen is remembered and not read again.
 */
const FREEZE_LOOKBACK_DAYS = 60
/** A day whose freeze failed (a file held, the helper hung) is tried again after this. */
const FREEZE_RETRY_MS = 15 * 60_000
/** The days back whose own logs this computer checks for conflict copies (the days still to freeze). */
const OWN_COPY_DAYS = 4
/** A day's files quiet this long before its freeze (spec „nie zmieniają się od 1 min po przeskanowaniu folderu”). */
const QUIET_MS = 60_000
const CALIBRATION_RECHECK_MS = 10 * 60_000
/** The room's items this computer has seen unlocked, in its state folder. */
const ROOM_FILE = 'room.json'
/** The full-screen celebrations shown on this computer (its state folder, T510). */
const CELEBRATED_FILE = 'celebrated.json'
/** The frozen days „Zastosuj szablon” changed that are still to be graded again (D550, T1952), in this computer's state folder. */
const REGRADE_FILE = 'regrade.json'
/** The facts owed to entries of „Zastosuj szablon” waiting for the folder (D552, T1960), in this computer's state folder. */
const OWED_FILE = 'owed.json'
/** The records others name that are not here (T6899, `goneRecords`), kept over a restart: a phone's app works a few minutes at a time. */
const MISSED_FILE = 'missed.json'
/** What became of facts owed is kept this long (the line of „Szablony” and its „Cofnij”). */
const OWED_KEEP_MS = 24 * 3_600_000
/** „Prośba ▸” ranks the people by the requests of this many days (D311). */
const PEOPLE_DAYS = 28
/** The days before today are counted again this often (late logs of other computers). */
const PEOPLE_RECOUNT_MS = 15 * 60_000
/** D1071: a history of „Jak poszło?” left unsure (a day not readable in full) is counted again after this long. */
const FELT_HISTORY_RETRY_MS = 60_000
/** The rituals of this many days back are remembered (the morning shows at most 72 h of days to close). */
const RITUAL_MEMO_DAYS = 4
/**
 * What the curve of a counted day of the horizon was counted with (T966): none (null), its own module (a day gone by – T950),
 * or the module now, on or off (today, a day to come); today's for the strip of a column with the plan's blocks not begun assumed (D641,
 * 'plan' – the week and „3 dni”; the month's dot without them – 'on'). A day to come has one count for both (D652).
 */
type CurveKey = null | 'own' | 'on' | 'off' | 'plan'

/**
 * The days of the horizon remembered at most (the ones asked last): a month of goals, the month of „Kalendarz” (D418), the
 * week shown, „3 dni” and „Agenda” (D417), with room – 14 weeks (T907; before SNT1: 70).
 */
const HORIZON_MEMO_DAYS = 98

/** Why an answer of the ritual was refused, in words (never the choice's id). */
function refusalOf(choice: string): string {
  if (choice === 'endedAt' || choice === 'workedUntil' || choice === 'projectUntil' || choice === 'work' || choice === 'project') return 'ta godzina jest poza czasem bloku albo po teraz'
  if (choice === 'notRest') return 'odcinek: tylko wieczór od końca pracy albo czas „Odcinam się”, a „od” przed „do”'
  if (choice === 'person') return 'wybierz osobę z listy'
  return 'tego wyboru nie ma w tym wierszu'
}

/** A new record as the fields of its entry make it (`create`: every field from nothing, as the queue lays it). */
function newRecordOf(edits: QueuedEdit['edits']): unknown {
  let value: unknown = {}
  for (const f of edits) value = setAt(value, f.path, f.value)
  return value
}

/** The day as the bar shows it (`DataFolder.barDay`, D345): its activity (null – not counted), the ends laid over it. */
interface BarDay {
  ctx: DayContext
  state: DayState
  activity: Activity | null
  laid: AutoEvent[]
  /** The day's file the context was made of (with the queue): the bar's steps of a routine read it (D473, T1115). */
  dayFile: DayFile | null
}

/** `BarDay` with the activity always counted. */
type BarDayWith = BarDay & { activity: Activity }

/** R1: how near the zero of a regeneration's estimate (`regenZerosOf`) a computer counts the day to write its end (either way, review r1). */
const REGEN_NEAR_MS = 60_000
/** R1 (review r4): the readings of input come every 5 s (`DataService.sample`); a longer gap than this through a zero – the computer slept. */
const REGEN_BEAT_GAP_MS = 15_000
/** R1 (review r4): a reading this soon after a zero is the reading at it – an input it shows goes on from before the zero (idle in whole seconds). */
const REGEN_ZERO_MS = 1_000
/** R1 (review r4): the presence at a zero without a reading at it is kept only this long after it (one reading of the tracker). */
const REGEN_SAMPLE_MS = 5_000

/**
 * A block of the day runs now (started, not ended, not paused – „Cofnij” counted): one running through 04:00 keeps its
 * day (spec „Timer”); a block left paused is no reason to stay on the day before.
 */
function hasRunning(day: string, events: readonly AnyEvent[]): boolean {
  return runningFacts(day, events).length > 0
}

/** D715 (review xhigh r4): a block of the day has begun by its log (a start not taken back – running, paused or over). */
function hasBegun(day: string, events: readonly AnyEvent[]): boolean {
  if (!events.some((e) => e.k === 'block.start')) return false
  return [...foldFacts(gridOf(day), events).blocks.values()].some((f) => f.startedAt != null)
}

/** The blocks of the day running now by its log (`hasRunning`). */
function runningFacts(day: string, events: readonly AnyEvent[]): BlockFact[] {
  if (!events.some((e) => e.k === 'block.start')) return []
  return [...foldFacts(gridOf(day), events).blocks.values()].filter((f) => f.endedAt == null && isRunning(f))
}

/**
 * A request of the day runs (not ended – „Cofnij” counted): one through 04:00, or from a day the computer slept through,
 * keeps its day until its end (by „Koniec” or its rules).
 */
function hasOpenRequest(day: string, events: readonly AnyEvent[], id: string | null = null): boolean {
  if (!events.some((e) => e.k === 'request.start')) return false
  return foldFacts(gridOf(day), events).requests.some((r) => r.to === Number.POSITIVE_INFINITY && r.mode !== 'after' && (id == null || r.id === id))
}

/** The day before still has something of now: a running block or request, or „Odcinam się” to be closed at 04:00. */
function spillsOver(day: string, events: readonly AnyEvent[]): boolean {
  if (hasRunning(day, events) || hasOpenRequest(day, events)) return true
  return events.some((e) => e.k === 'disconnect.start') && foldFacts(gridOf(day), events).disconnect.some((d) => d.to === Number.POSITIVE_INFINITY)
}

/**
 * A record of a collection kept one file per id (a request, routine, template, plan of lectures): a new one has an id
 * made at that moment, so no other computer has its file – it may wait for a data folder that is away (E8b.1).
 */
function isIdRecord(rel: string): boolean {
  const c = classify(rel)
  return !!c && !c.conflict && Object.hasOwn(ID_COLLECTIONS, c.kind)
}

/** A record the day is made from that cannot be read now (or is broken) and was never read before: unknown. */
export class UnknownRecordError extends Error {
  constructor(
    readonly rel: string,
    why: string,
    /** The file is broken (not only unreadable now): it will not be read as it is until restored. */
    readonly broken = false
  ) {
    super(`${rel}: ${why}`)
  }
}

export interface FolderOptions {
  fs: DataFs
  dataDir: string
  stateDir: string
  computer: string
  computerName: string
  windowsId?: string | null
  appVersion: string
  rulesVersion?: number
  clock: ClockSources
  holidays: HolidayLookup
  /** Whether the OneDrive process runs (a folder outside OneDrive: always true). */
  oneDriveRunning: () => boolean
  /**
   * The OneDrive process runs by its last answer (spec: the unsettled state counts „od chwili, gdy działa proces
   * OneDrive” – the raw answer, not the 5 min of `oneDriveRunning`); default: as `oneDriveRunning`.
   */
  oneDriveProcess?: () => boolean
  /** A phone: when its last sync that brought the whole folder ended (null – none known). A computer has none: OneDrive brings its files. */
  syncedAt?: () => number | null
  /** How the previous run of this folder ended (its life marker): an end without a close writes the observation's end. */
  previousRun?: { lastAt: number; clean: boolean } | null
  /** The first day of the ritual: days from it are closed and frozen (null – none yet, before its screens, T482). */
  ritualFrom?: string | null
  /** The version has the ritual's screens: its first day comes from rd.json (written once by the leader, D320). */
  ritualScreens?: boolean
  /** The first day in the game: days before it are outside (null – no game yet, before its screens, T492). */
  gameFrom?: string | null
  /** The version has the game's screens: its first day comes from rd.json (written once by the leader, T509). */
  gameScreens?: boolean
  /** The helper process (T190): the grades of days to freeze, the CSV export; default: this process. */
  worker?: Worker
  /** The app's log (main.log): what the folder leaves out and why – a day the statistics could not count, never the content of a record. */
  log?: (level: 'info' | 'warn' | 'error', msg: string) => void
  /** The files of attachments (D410; tests: a faulty one) – the leader deletes them 30 days after a removal (T806). */
  attachmentFiles?: AttachmentFiles
  /**
   * Seconds since the last input on this computer (powerMonitor.getSystemIdleTime – GetLastInputInfo, the input tracker's source, T464): read
   * live when this computer judges whether you are at it for a regeneration's end (R1, T3299). None – unknown: it writes none.
   */
  idleSeconds?: () => number
  /**
   * The device this folder is opened on (T4001; default – a PC): the phone's host opens it as „phone” – its presence says so (`device`), and
   * it is never a presence at the computer (D809): no observation, no input outside the app, no presence at a regeneration's zero; yet an
   * action of yours on it writes the first presence of the day (`noteFirstPresence`, D822: a day with your presence). It leads only on the
   * foreground with no PC present (D805) – the host keeps its state „used” while it is there (`noteInput`) and leaves it with `noteIdle` and a
   * write of the presence (after the log – the presence never names an event the folder's log lacks, T4045).
   */
  device?: Device
}

export interface CheckResult {
  leader: LeaderDecision
  settled: boolean
  created: string | null
  segments: number
  /** Automatic actions the leader wrote in this check. */
  autos: number
  /** The next instant the timer has something due (ms): the scheduler's exact timer. */
  nextAt: number | null
  /** R1 (review r4): the zero of a regeneration still to come – the scheduler samples the input exactly then (`DataService.sample`). */
  sampleAt?: number | null
  /** Days the leader froze in this check. */
  frozen: string[]
  problems: string[]
}

/** A click of the widget or the main window, with the day it concerns (default: the day of the running block, else today). */
/** `probe`: only judged – its cost or refusal – never written (a step of „Przedłuż” before its second click). */
export type TimerClick = (TimerAction | RequestAction) & { day?: string; probe?: boolean }

/** An edit of the window as `edit` takes it. */
export type EditIn = Omit<QueuedEdit, 'id' | 'at' | 'schema' | 'after'> & { schema?: number; after?: readonly number[] }

/** What „Zastosuj szablon” did on a day (D547, D550, D552): its facts, the blocks done and those not, the day closed or frozen. */
export interface TemplateDayFacts {
  day: string
  /** The facts that stand (for „Cofnij”). */
  written: string[]
  /** The blocks done: in the plan the folder holds, with their facts. */
  taken: string[]
  skipped: Array<{ id: string; why: DoneSkipWhy }>
  closed: boolean
  /** Its entry waits for the folder (D552): the queue's id – its facts are written once it is laid. */
  pending?: string
  /** Frozen, and graded again it could not be now (why); `later` – a later check does it (T1952, T1961). */
  regradeFailed?: string | null
  regradeLater?: boolean
}

/** Why a step's entry was taken out of the queue again (T1959): a change on another computer, a broken file, behind a question. */
export type WithdrawnWhy = 'changed' | 'removed' | 'broken' | 'behind'

/** An outcome of a step: the queue's, or – its entry taken out of the queue again – withdrawn, with why. */
export type StepOutcome = (Outcome & { routineCostKept?: true }) | { id: string; status: 'withdrawn'; why: WithdrawnWhy }

/** What `applyTemplateDays` did: the outcomes of the entries and the facts of each day asked. */
export interface TemplateApplied {
  outcomes: StepOutcome[]
  facts: TemplateDayFacts[]
}

/**
 * What `undoTemplateDays` did (refused – nothing): by day the blocks taken back and those still in the plan (their facts stay – „został”),
 * the days not taken back (their inverse did not go in – the outcome says why), the closed days counted again, those later or not.
 */
export type TemplateUndoneIn =
  | { ok: true; outcomes: StepOutcome[]; undone: Array<{ day: string; blocks: string[]; stayed: string[] }>; notUndone: string[]; closed: string[]; regradeLater: string[]; regradeFailed: string[] }
  | { ok: false; why: string }

/** A day of `undoTemplateDays` judged before anything is written; `blockOf` – the block of each fact; `pending` – its entry still queued. */
interface UndoJudged {
  u: { drafts: TimerDraft[]; undone: string[]; kept: string[] }
  closed: boolean
  frozen: boolean
  blockOf: ReadonlyMap<string, string>
  pending: boolean
}

/** A day's facts owed to an entry of „Zastosuj” (D552, T1960): written once the entry is laid; then what they became, for the step and „Cofnij”. */
interface OwedFacts {
  entry: string
  day: string
  ids: string[]
  template?: string
  choice?: unknown
  at: number
  /** Set once laid (or gone): what was written. */
  done?: { written: string[]; taken: string[]; skipped: Array<{ id: string; why: DoneSkipWhy }>; closed: boolean; regradeFailed: string | null; regradeLater: boolean }
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** Why the queue did not take a step's entry (`EditQueue.applyStep`), in the words the window says it with. */
function withdrawnWhy(o: Outcome | undefined): WithdrawnWhy {
  if (o?.status === 'broken') return 'broken'
  if (o?.status === 'removedElsewhere') return 'removed'
  if (o?.status === 'waiting') return 'behind'
  return 'changed'
}

/** An applied entry the other way (a step that failed after it, T1959): a removal – the record made again as it was; else `inverseEdit`. */
function backOf(e: EditIn, now: Record<string, unknown> | null): EditIn | null {
  if (e.remove && e.base && typeof e.base === 'object' && !Array.isArray(e.base)) {
    const { updatedAt: _a, updatedBy: _b, ...was } = e.base as Record<string, unknown>
    return { rel: e.rel, create: true, edits: Object.entries(was).map(([k, v]) => ({ path: [k], base: undefined, value: v })) }
  }
  const made = e.create ? (e.edits.reduce<unknown>((r, f) => setAt(r, f.path, f.value), {}) as Record<string, unknown>) : null
  return inverseEdit({ rel: e.rel, edits: e.edits.map((f) => ({ path: [...f.path], base: f.base, value: f.value })), ...(e.create ? { create: true } : {}) }, now, made)
}

/**
 * An action on a day's log (`dayAction`); done – with the ids its events got in the log, in their order (D468). Refused – why, and for a
 * refusal the window tells from an error its code (T5200); `detail` – only for main.log (T5201: ids, never names).
 */
export type DayActionResult = (Exclude<ActionResult, { ok: true }> & { detail?: string }) | (Extract<ActionResult, { ok: true }> & { written: string[] })

/** What „Wstałem teraz” or „Zastosuj” of „Wstałeś później?” did (D1113): its words and what its „Cofnij” needs, or why nothing. */
export type MorningDone<U> = { ok: true; text: string; undo: U } | { ok: false; why: string; code?: ResultCode }
export type WokeNowDone = MorningDone<WokeNowUndo>
/** What „Przesuń resztę o N min” of the bar did (D1115). */
export type RestLateDone = MorningDone<RestLateUndo>

/** What `pastChange` did (D1114): the hours as written and what its „Cofnij” needs – null when the day stood so already. */
export type PastDone = { ok: true; hours: PastHours; undo: PastUndo | null } | { ok: false; why: string; code?: ResultCode }

/** A refusal of a day's action with its code (T5200) – `act` of `dayAction` answers it besides a bare text. */
export interface DayRefusal {
  why: string
  code: ResultCode
  detail?: string
}

/** T5204: a block the timer's facts have „odbył się” by its plan – a start `how: 'plan'` and an end (what `confirmPast` writes). */
const happenedByPlan = (f: BlockFact | undefined): boolean => f != null && f.startHow === 'plan' && f.endedAt != null

/** The records the day is made from, read through a cache checked by size and time of modification. */
export interface Inputs {
  changes: SettingsChange[]
  templates: Template[]
  lectures: LectureSeries[]
  /** The series with their last days (D381, `seriesPlans`). */
  series: SeriesPlan[]
  /** The own types of the days the counts of the series read (date → type; a day without one is not here). */
  seriesDays: Record<string, DayTypeId>
  /**
   * The routines (D512: their costs count for their blocks) – a file that cannot be read now as read before; one never read in this run is
   * left out, never the day, and its id is in `routinesUnknown` (T1372: its blocks' starts write no routine's cost).
   */
  routines: Routine[]
  routinesUnknown: string[]
}

/** The rounds of reading the days a count of a series reads (a day read may move its end – `countDatesToRead`). */
const SERIES_READ_ROUNDS = 20
/** How long the types of a series ended before yesterday stand without reading its days again (a file changed in place elsewhere). */
const SETTLED_TRUST_MS = 10 * 60_000
/** D1111 (T6535): how long after the first minute of work the check-in accepts itself – the start's minute rounded, then its „Cofnij” with the write of it. */
const CHECKIN_ACCEPT_HOLD_MS = 30_000 + CLICK_UNDO_MS + CLICK_UNDO_WRITE_MS

/** `writeOn` found what a click was judged on changed meanwhile (`holds`): nothing written, the click is judged again. */
class StaleWrite extends Error {}

export class DataFolder {
  readonly clock: EventClock
  readonly log: EventLog
  readonly presence: PresenceStore
  readonly records: RecordStore
  readonly history: RecordHistory
  readonly queue: EditQueue
  readonly settle = new Settle()
  leader: LeaderDecision = { leader: null, iLead: false, why: 'start', claimed: false }
  private current: string | null = null
  private peers: Peer[] = []
  /** The other computers' presences were scanned once (`check`): before that the leader's gate is not known (D345). */
  private peersScanned = false
  private lastObserve = 0
  /** The last days of the series as the last `inputs` counted them (a day counted again only when they change – `contextSig`). */
  private seriesSig = ''
  /** The types of days the counts of the series read, by the view (`own`) – for `LIST_TRUST_MS` (`seriesOf`, T717). */
  private readonly seriesMemo = new Map<boolean, { key: string; at: number; days: Record<string, DayTypeId> }>()
  /** Writes of this computer of what the counts read (days, series, settings): a memory of counts before them is stale. */
  private seriesWrites = 0
  /** Series that ended before yesterday, by view and content: the types of their days as read then (`settledTypes`). */
  private readonly seriesSettled = new Map<string, { types: Record<string, DayTypeId | null>; writes: number; queue: string; listing: string; at: number }>()
  /** The data folder's root was gone at the last check (it is unsettled again when it comes back). */
  private rootGone = false

  /** The data folder is not there now (the leader does nothing of its own meanwhile – the bar's notifications neither). */
  get unavailable(): boolean {
    return this.rootGone
  }
  private readonly firstPresence = new Set<string>()
  private readonly cache = new Map<string, { size: number; mtimeMs: number; value: unknown }>()
  /** When a cached record was last looked at on the disk (the monotonic clock) – for the lists for showing. */
  private readonly lookedAt = new Map<string, number>()
  /**
   * Records this run looked at and found not there, none of its own writes since (`written`): with the data folder away
   * they are still not there for the window (a new file of such a day waits in the queue), the others are unknown.
   */
  private readonly absent = new Set<string>()
  /** Blocks with a „Przedłuż” of this computer's bar waiting for its second click (T2861, T2867): the block → until when (monotonic ms). */
  private readonly deskHolds = new Map<string, number>()
  private lastSeenPeers = new Map<string, number>()
  /** Computers seen with a fresh presence in this run: one that stops refreshing it is „Brak zmian z … od …” (A8-07). */
  private readonly freshSeen = new Set<string>()
  /** The last check saw an event of another computer more than 24 h ahead (A8-02). */
  private dayAhead = false
  private observing = true
  private lastCompact = 0
  private readonly listed = new Map<string, string[]>()
  /** What a list for showing could not read now (its folder → the files left out, or the folder itself when it was never listed): unknown, never „none” (T6892). */
  private readonly unreadIn = new Map<string, readonly string[]>()
  /** The folders of records whose last listing was read (the names in `listed` are of now). */
  private readonly listedNow = new Set<string>()
  /** Records others name that are not here (`goneRecords`, `MISSED_FILE`): since when, null – known to be gone; not read from the state folder yet – null. */
  private missed: Map<string, number | null> | null = null
  private readonly rulesVersion: number
  private editSeq = 0
  /** D511: rd.json as read when it said the move of sessions is made (T1419) – the same record is not parsed again. */
  private movedRd: unknown = null
  /**
   * Routines' records written with another cost whose `routine.cost` the journal did not take (T1446): the answer of the window's save of
   * that record says so (`routineCostKept`), once.
   */
  private readonly routineCostKept = new Set<string>()
  private lastCopyScan = 0
  /** Conflict copies with fields different on both sides (copy → the file and the fields). */
  readonly copyConflicts = new Map<string, { canonical: string; conflicts: MergeConflict[] }>()
  /** Phones' changes of records gone from the data folder, kept in their history (D889): for the window's notice, `PHONE_KEPT_MS`. */
  private readonly phoneKept: Array<{ rel: string; at: number }> = []
  /** Phones' copies waiting here for their record's file (T4727): copy → since when (this run, while settled – `PHONE_COPY_WAIT_MS`). */
  private readonly phoneWaits = new Map<string, number>()
  /** When this run last saw another device's presence file change (T4753): OneDrive brings files here – `PHONE_COPY_DELIVERY_MS`. */
  private deliveredAt: number | null = null
  /** The files of each day a freeze waits on: what they held at the last look and since when (spec: quiet for 1 min). */
  private readonly dayQuiet = new Map<string, { sig: string; since: number }>()
  /** Days known frozen (never read again for the freeze), and days whose freeze failed – tried again after this. */
  private readonly frozenDays = new Set<string>()
  private readonly freezeRetry = new Map<string, number>()
  /** The files of grades as last read (by size and time of modification). */
  private readonly gradeFiles = new Map<string, { size: number; mtimeMs: number; lines: GradeLine[] }>()
  /** The grades merged from those files, by the signature of the files (T501). */
  private gradedMemo: { sig: string; lines: Map<string, GradeLine> } | null = null
  /**
   * The game counted once per change of what it is made of (T501): the frozen days of the files of grades, each day
   * still open (by its log, records and inputs; today also by the minute) and the view made of them.
   */
  private frozenGameDays: { key: string; days: GameDay[] } | null = null
  private openGameDays = new Map<string, { key: string; day: GameDay }>()
  private gameMemo: { key: string; view: GameView } | null = null
  /** In the calibration period: last counted (the day, when), see `calibrating`. */
  private calibrationNow: { day: string; at: number; on: boolean; retryMs: number } | null = null
  /** The starts of requests by person on the days before today (counted once a day, D311). */
  private peopleCounts: { day: string; at: number; before: Map<string, number> } | null = null
  /** The rituals of the last days, each counted again only on a change of what it is made of (the morning asks often). */
  private readonly ritualMemo = new Map<string, { key: string; view: RitualView }>()
  /** D1040 (T5953): the days before whose lists „Zaparkowane” `carryTasks` found nothing to move – by what their count depends on (not counted again). */
  private readonly carryMemo = new Map<string, string>()
  /** The statistics of each frozen day, counted again only when what it is made of changed (D358). */
  private readonly statsMemo = new Map<string, { key: string; stats: DayStats }>()
  /** The counts of statistics in progress, by period (the same period asked again shares it). */
  private readonly statsRuns = new Map<StatsPeriod, Promise<StatsResult>>()
  /** „Długość z historii” (N6, T2906): the blocks finished on each day gone by, counted again only when its log changed. */
  private readonly durationMemo = new Map<string, { key: string; samples: DurationSample[] }>()
  /** The count of „Długość z historii” in progress, of its logical day (asked again meanwhile for the same day – shared; T2914). */
  private durationRun: { day: string; run: Promise<DurationHistory> } | null = null
  /**
   * The days of the horizon (the week, the month's goals – D356, T553), each counted again only on a change of what it is
   * made of; the ones asked last stay (a hit goes to the end). Days being counted now: one count of a day for every ask.
   * `curve` – what its curve was counted with (`CurveKey`; null: none counted – T914, T966); `costs` – with the cost on the tiles (T2608). By the date;
   * today's count for the strip of a column with the plan's blocks assumed (D641, 'plan') – by the date and „|plan”, beside the day's other count.
   */
  private readonly horizonMemo = new Map<string, { key: string; day: HorizonDay; seq: number; curve: CurveKey; costs: boolean }>()
  private readonly horizonRuns = new Map<string, { key: string; curve: CurveKey; costs: boolean; run: Promise<HorizonDay>; seq: number }>()
  /** The counts of days of the horizon begun so far: a later one's result is never written over by an earlier one's. */
  private horizonSeq = 0
  /** Changes of the goals one at a time, each made from rd.json as it is in its turn. */
  private goalsTurn: Promise<unknown> = Promise.resolve()
  /** When the leader last looked for attachments to delete (T806). */
  private lastAttachmentSweep: number | null = null

  /** The device this folder is opened on (`FolderOptions.device`). */
  readonly device: Device
  /** A PC: its observation, input and use count as presence at the computer – never on the phone (D809). */
  private get atComputer(): boolean {
    return this.device === 'pc'
  }

  private constructor(private readonly o: FolderOptions) {
    this.rulesVersion = o.rulesVersion ?? RULES_VERSION
    this.device = o.device ?? 'pc'
    const restored = EventLog.readJournal(o.stateDir)
    this.clock = new EventClock(o.clock, { lastN: restored.lastN, lastL: restored.lastL })
    const now = () => this.clock.now()
    this.log = new EventLog({ fs: o.fs, dataDir: o.dataDir, stateDir: o.stateDir, computer: o.computer, clock: this.clock, rulesVersion: this.rulesVersion })
    this.history = new RecordHistory({ fs: o.fs, dataDir: o.dataDir, computer: o.computer, now })
    // A phone keeps no history of its own (D837): until its host gives OneDrive's, none is known nor fetched (never „none”).
    if (this.device === 'phone') this.history.remote = NO_REMOTE_HISTORY
    this.records = new RecordStore({
      fs: o.fs,
      dataDir: o.dataDir,
      computer: o.computer,
      history: this.history,
      now,
      written: (rel, now) => {
        this.lookedAt.delete(rel)
        // Done: what the file holds now is known (looked at again at the next read – the size never matches); failed:
        // the file is as it was, with what is known of it.
        if (!now) return
        // What the counts of series read changed here (a failed write changed nothing).
        if (rel === paths.settings || rel.startsWith('days/') || rel.startsWith(`${ID_COLLECTIONS.series}/`)) this.seriesWrites++
        if (now.value) {
          this.cache.set(rel, { size: -1, mtimeMs: -1, value: now.value })
          this.absent.delete(rel)
        } else {
          this.cache.delete(rel)
          this.absent.add(rel)
        }
        this.routineWritten(rel, now.before, now.value)
      }
    })
    this.queue = new EditQueue({ stateDir: o.stateDir, computer: o.computer, afterRun: () => this.settleOwed() })
    this.presence = new PresenceStore(
      { fs: o.fs, dataDir: o.dataDir, computer: o.computer, now },
      {
        format: 1,
        name: o.computerName,
        windowsId: o.windowsId ?? null,
        appVersion: o.appVersion,
        rulesVersion: this.rulesVersion,
        versions: [],
        installing: null,
        lastPresence: null,
        lastUse: null,
        lastOutsideInput: null,
        state: 'idle',
        locked: false,
        power: null,
        seenLeader: null,
        settled: false,
        lastEvents: {},
        device: this.device
      }
    )
  }

  /** Opens the folder: the journal and the queue, the observation's start (and the end a crash left unwritten). */
  static async open(o: FolderOptions): Promise<DataFolder> {
    const f = new DataFolder({ ...o, fs: rootGuarded(o.fs, o.dataDir) })
    f.log.open()
    f.queue.load()
    const now = f.clock.now()
    await f.continueOwnNumbers(logicalDayOf(now))
    f.settle.begin('start', now)
    // The observation is the computer's (D809): a phone writes none.
    if (f.atComputer) {
      if (o.previousRun && !o.previousRun.clean) f.append({ day: logicalDayOf(o.previousRun.lastAt), dom: 'meta', k: 'observe.to', at: o.previousRun.lastAt, why: 'crash' })
      f.append({ day: logicalDayOf(now), dom: 'meta', k: 'observe.from', at: now, why: 'start' })
    }
    f.awakeSince = now
    f.lastObserve = now
    for (const e of f.log.ownEvents(logicalDayOf(now))) if (e.k === 'presence.first') f.firstPresence.add(e.day)
    await f.presence.tick(true).catch(() => undefined)
    return f
  }

  /**
   * This computer's own logs of the last days may hold numbers its journal lacks (a whole backup restored into a new
   * folder, a reinstall): the numbers go on after the highest – an id never repeats, a number never goes back.
   */
  private async continueOwnNumbers(today: string): Promise<void> {
    // The presence names the last event of each day again (its logs, the journal's events not there yet): after a restart
    // a freeze still waits for this computer's log of a day that has not reached the others (spec „.presence”, A8-06).
    const last: Record<string, number> = {}
    // A journal with events numbered them past every log of this computer when it began (its first open): its last number covers them.
    const journalNew = this.clock.last.n < 0
    let unread: string | null = null
    for (let i = 0; i <= JOURNAL_KEEP_DAYS; i++) {
      const day = addDays(today, -i)
      const abs = join(this.o.dataDir, paths.log(day, this.o.computer))
      // A log held now (OneDrive, an antivirus) is read once more; one that still cannot be read is unknown, never a log with no
      // numbers (DA-5) – `undefined`.
      const bytes = await this.o.fs
        .read(abs)
        .catch(() => this.o.fs.read(abs))
        .catch(() => undefined)
      for (const e of this.log.ownEvents(day)) last[day] = Math.max(last[day] ?? -1, e.n)
      if (bytes === undefined) unread ??= day
      if (!bytes) continue
      for (const e of readLogText(bytes.toString('utf8')).events) {
        if (e.c !== this.o.computer) continue
        this.clock.continueAfter(e.n, e.l)
        last[e.day] = Math.max(last[e.day] ?? -1, e.n)
      }
    }
    // A new journal (a reinstall, a backup restored into a new folder) and a log of its days that could not be read: the numbers in it are
    // unknown – they go on far past every one known, so none is used again (T491: an event with an id the log has would never be written
    // there – `ensure` takes it for written). A gap in the numbers is all it costs.
    if (journalNew && unread != null) {
      this.clock.continueAfter(this.clock.last.n + OWN_NUMBERS_SKIP, 0)
      this.o.log?.('warn', `log ${unread} tego komputera nieczytelny przy otwarciu folderu z nowym dziennikiem – numery zdarzeń od ${this.clock.last.n + 1} (DA-5, T491)`)
    }
    if (Object.keys(last).length) this.presence.update({ lastEvents: { ...last, ...this.presence.own.lastEvents } })
  }

  /**
   * A routine's record written here with another cost (D514 with D512, T1430): one `routine.cost` in today's log, at once (the journal) –
   * from now on today's begun blocks of the routine count the new cost. Every write of a record goes through `RecordStore`, so this is every
   * way a cost gets into the file on this computer: a save of „Rutyny” or ✎, an answer to a question of a conflict, „Przywróć”, a conflict
   * copy joined, an edit waiting for the folder laid on its return. A record written on another computer has its event in that computer's
   * log of the day. The cost as the engine reads the file (`routineFrom`). A routine removed – none (T1445): a begun block of it counts on
   * the cost it ran with (made again – „Cofnij” – a file with its cost: an event as any write). The line goes to the journal without fsync,
   * which the next write of the log does (`syncLater`, T1447). A journal that cannot be written – logged, the record stays, and the window's
   * save of it says so (`routineCostKept`, T1446).
   */
  private routineWritten(rel: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null): void {
    const c = classify(rel)
    if (c?.kind !== 'routine' || c.conflict || !c.id || after === null) return
    const [then, now] = [routineFrom(before), routineFrom(after)]
    const was = then?.costs ?? null
    const costs = now?.costs ?? null
    if (was === costs || (was && costs && sameCosts(was, costs))) return
    // The id blocks point at (`PlanBlock.routine`) – the record's own, as `inputs()` reads it.
    const routine = now?.id ?? then?.id ?? c.id
    const at = this.clock.now()
    try {
      this.append({ day: logicalDayOf(at), dom: 'timer', k: 'routine.cost', routine, at, costs, was }, { syncLater: true })
    } catch (e) {
      this.routineCostKept.add(rel)
      this.o.log?.('error', `koszt rutyny ${routine}: zdarzenie nie zapisane – zaczęty blok liczy dotychczasowy koszt (${String(e)})`)
    }
  }

  /** A new event of this computer; the presence names its last event of the day (`opts` – how the journal takes it, `EventLog.append`). */
  append(draft: EventDraft, opts: { system?: boolean; syncLater?: boolean } = {}): AnyEvent {
    const e = this.log.append(draft, opts)
    this.presence.update({ lastEvents: { ...this.presence.own.lastEvents, [e.day]: e.n } })
    return e
  }

  /**
   * Input at this computer (from the helper): presence, and outside the app also use; the first of the day is logged. On the phone – the app
   * on the foreground (its host): its presence first (what leading and freezing read), then – only for an action of yours (`firstPresence`,
   * default; the host's refresh of „used”, its opening and return to the front pass false) – the first presence of the day (`noteFirstPresence`,
   * D822); no use, no reading for a zero (D809 – no energy, regeneration nor activity of a computer). `firstPresence` – the phone's alone.
   */
  noteInput(at: number, outsideApp: boolean, opts: { firstPresence?: boolean } = {}): void {
    if (!this.atComputer) {
      this.presence.update({ lastPresence: at, state: 'used' })
      if (opts.firstPresence ?? true) this.noteFirstPresence(at)
      return
    }
    const day = logicalDayOf(at)
    if (!this.firstPresence.has(day)) {
      this.firstPresence.add(day)
      this.append({ day, dom: 'meta', k: 'presence.first', at })
    }
    this.presence.update({ lastPresence: at, state: 'used', ...(outsideApp ? { lastOutsideInput: at, lastUse: at } : {}) })
    // R1: a reading for the presence at a regeneration's zero (`regenPresent`) – the input's instant in the clock of events (review r4: `at` is
    // the system's wall clock, the folder's clock may differ by a change of it).
    this.reading(this.clock.now(), this.clock.now() - Math.max(0, this.o.clock.wall() - at))
  }

  /**
   * The phone (D822): an action of yours on it (its host's touch) – the first presence of the day, once per logical day (a day you acted on
   * the phone is a day with your presence: the ritual, the freeze, the summaries, the window of corrections, „Reakcja na rezerwę” – D825;
   * every version reads it so). A journal that cannot be written now: logged, never thrown (the action goes on), the day not taken as
   * written – the next action tries again.
   */
  noteFirstPresence(at: number): void {
    const day = logicalDayOf(at)
    if (this.firstPresence.has(day)) return
    try {
      this.append({ day, dom: 'meta', k: 'presence.first', at })
      this.firstPresence.add(day)
    } catch (e) {
      this.o.log?.('warn', `pierwsza obecność dnia ${day} niezapisana – zapisze ją następne działanie (${String(e)})`)
    }
  }

  /**
   * R1 (review r4): one reading of the input tracker (every 5 s – `DataService.sample`, also at a regeneration's zero, `CheckResult.sampleAt`):
   * the system's idle time now (seconds). Its instant is the heartbeat (`regenPresent`: a gap through a zero is a sleep nobody announced).
   */
  noteSample(idleSeconds: number, at = this.clock.now()): void {
    if (!Number.isFinite(idleSeconds)) return
    this.reading(at, at - Math.max(0, idleSeconds) * 1000)
  }

  private reading(at: number, input: number): void {
    if (!this.observing) return
    if (!(this.readings.length && this.readings.at(-1)!.at > at)) this.readings.push({ at, input })
    while (this.readings.length && this.readings[0]!.at < at - 10 * 60_000) this.readings.shift()
  }

  /**
   * R1: this computer's readings of input of the last 10 min (ms in the clock of events, ascending; `noteSample`, `noteInput` – since its last
   * sleep or change of the clock), its observation's last beginning and sleep, the presences judged at zeros.
   */
  private readings: Array<{ at: number; input: number }> = []
  private awakeSince = Number.POSITIVE_INFINITY
  private sleptAt = Number.NEGATIVE_INFINITY
  private readonly presentAt = new Map<number, boolean>()

  /**
   * The wall clock changed (the scheduler tells): the clock of events takes it again; readings in the old one are dropped (R1, review r4), and the
   * instants kept in it – the observation's beginning, the last sleep – move by the jump (review of 1.42.0, T3347): still the same moments, so an
   * input before the sleep stays no presence after it (D705).
   */
  clockChanged(): void {
    const before = this.clock.now()
    this.clock.rebase()
    const jump = this.clock.now() - before
    this.readings = []
    this.presentAt.clear()
    this.awakeSince += jump
    // The sleep's instant never moves back (review r3): an input at or before it by the new clock stays no presence.
    this.sleptAt = Math.max(this.sleptAt, this.sleptAt + jump)
  }

  /** No input for a while: the state is idle (the file is then written every 5 min). */
  noteIdle(): void {
    this.presence.update({ state: 'idle' })
  }

  /**
   * A wake, a lock longer than 10 min or the network's return: „nieustalony” again. After a sleep the observation
   * starts again – once, whether the system's wake event or the scheduler's gap tells it first; a sleep nobody announced
   * (`sleptFrom`: the last check before the gap) closes the observation there first.
   */
  unsettle(reason: SettleReason, sleptFrom: number | null = null): void {
    if (reason === 'wake') this.clock.rebase()
    const now = this.clock.now()
    if (reason === 'wake') {
      // R1 (review r4): the readings before the sleep (in the clock before the rebase) are gone; an input before it is no presence after it.
      this.readings = []
      if (sleptFrom != null) this.sleptAt = Math.max(this.sleptAt, sleptFrom)
      if (this.atComputer && this.observing && sleptFrom != null) this.append({ day: logicalDayOf(sleptFrom), dom: 'meta', k: 'observe.to', at: sleptFrom, why: 'suspend' })
      if (!this.observing || sleptFrom != null) {
        if (this.atComputer) this.append({ day: logicalDayOf(now), dom: 'meta', k: 'observe.from', at: now, why: 'resume' })
        this.observing = true
        this.awakeSince = now
      }
    }
    // The day's files must be quiet for a minute after the folder is scanned again (spec „także po wybudzeniu”).
    this.dayQuiet.clear()
    this.settle.begin(reason, now)
    // The other computers' presences are known again only after the next scan: nothing laid over the bar till then (D345).
    this.peersScanned = false
  }

  /** Going to sleep: the observation ends (nothing is known of the time after it). */
  suspend(): void {
    if (!this.observing) return
    const now = this.clock.now()
    if (this.atComputer) this.append({ day: logicalDayOf(now), dom: 'meta', k: 'observe.to', at: now, why: 'suspend' })
    this.observing = false
    this.sleptAt = now
    this.readings = []
    void this.log.flush()
  }

  /** The observation is open (not ended by a sleep or the end of the session). */
  get isObserving(): boolean {
    return this.observing
  }

  /**
   * A record through the cache. A file that cannot be read now – or looked at: the data folder away (E8b.1), a lock – or
   * is broken, keeps the version read before; with the folder away a file this run saw not there is still not there.
   * Without either it is unknown – never taken as missing (a day made from it would be made from defaults, for good).
   */
  private async cachedJson(rel: string): Promise<unknown> {
    const abs = join(this.o.dataDir, rel)
    const looked = this.o.clock.mono()
    const old = this.cache.get(rel)
    let st: Awaited<ReturnType<DataFs['stat']>>
    try {
      st = await this.o.fs.stat(abs)
    } catch (e) {
      // The folder away: nothing there changes it here – the known version is trusted as one just looked at (a list for
      // showing never stats every file again at each refresh); a file not looked at now (a lock) is looked at again.
      if (old && isRootGone(e)) this.lookedAt.set(rel, looked)
      else this.lookedAt.delete(rel)
      if (old) return old.value
      if (isRootGone(e) && this.absent.has(rel)) return undefined
      throw new UnknownRecordError(rel, e instanceof Error ? e.message : String(e))
    }
    if (!st) return this.missing(rel)
    if (old && old.size === st.size && old.mtimeMs === st.mtimeMs) {
      this.lookedAt.set(rel, looked)
      return old.value
    }
    const r = await this.records.read(rel)
    if (r.status === 'missing') return this.missing(rel)
    if (r.status !== 'ok') {
      this.lookedAt.delete(rel)
      if (old) return old.value
      throw new UnknownRecordError(rel, r.why, r.status === 'broken')
    }
    this.absent.delete(rel)
    this.cache.set(rel, { ...st, value: r.value })
    this.lookedAt.set(rel, looked)
    return r.value
  }

  /** A record looked at and not there (remembered for a folder that goes away – `cachedJson`). */
  private missing(rel: string): undefined {
    this.cache.delete(rel)
    this.lookedAt.delete(rel)
    this.absent.add(rel)
    return undefined
  }

  /** A cached record looked at within `LIST_TRUST_MS` (undefined: look at its file). */
  private trusted(rel: string): { value: unknown } | undefined {
    const at = this.lookedAt.get(rel)
    const c = this.cache.get(rel)
    return at != null && c && this.o.clock.mono() - at < LIST_TRUST_MS ? { value: c.value } : undefined
  }

  /** A record as this computer sees it: the file with your queued edits laid over it (shown at once, also offline). */
  async recordView(rel: string): Promise<Record<string, unknown> | undefined> {
    return this.queue.overlay(rel, (await this.cachedJson(rel)) as Record<string, unknown> | undefined)
  }

  /** A record as the folder holds it (no queued edits): what the leader makes the shared day from. */
  private async shared(rel: string): Promise<Record<string, unknown> | undefined> {
    return (await this.cachedJson(rel)) as Record<string, unknown> | undefined
  }

  /**
   * A folder of records – as the folder holds it, or (`own`) as this computer sees it, with your queued edits and new
   * records still in the queue; a listing that fails keeps the names listed before (unknown is never empty). `day` – a lenient list the
   * day is counted from (the routines, D512): every file looked at now (never from the memory of `LIST_TRUST_MS`; a file that cannot be
   * read now is the version read before – `cachedJson`), one never read left out and its id put in `day.unknown`.
   */
  private async cachedDir(dir: string, parse: (v: unknown) => unknown, lenient = false, own = false, day?: { unknown: string[] }): Promise<unknown[]> {
    let names: string[]
    try {
      names = (await this.o.fs.list(join(this.o.dataDir, dir))).filter((e) => !e.dir && e.name.endsWith('.json')).map((e) => e.name)
      this.listed.set(dir, names)
      this.listedNow.add(dir)
    } catch (e) {
      this.listedNow.delete(dir)
      const before = this.listed.get(dir)
      if (!before) {
        if (lenient) this.unreadIn.set(dir, [dir])
        throw e
      }
      names = before
    }
    const unread: string[] = []
    const rels = new Set(names.map((n) => `${dir}/${n}`))
    if (own) for (const rel of this.queue.relsUnder(dir)) rels.add(rel)
    const list = [...rels].sort().filter((rel) => {
      const c = classify(rel)
      return !!c && !c.conflict
    })
    // Thousands of requests after years: their files are looked at side by side, not one after another (A3-08) – and a
    // list for showing takes a file looked at a moment ago from memory (`LIST_TRUST_MS`).
    const raws = await mapLimit(list, DIR_CONCURRENCY, async (rel) => {
      try {
        const known = lenient && !day ? this.trusted(rel) : undefined
        if (known) return own ? this.queue.overlay(rel, known.value as Record<string, unknown> | undefined) : known.value
        return own ? await this.recordView(rel) : await this.shared(rel)
      } catch (e) {
        // A list for showing (requests) goes on without the unknown record; what a day is made from does not.
        if (lenient && e instanceof UnknownRecordError) {
          const id = classify(rel)?.id
          if (day && id) day.unknown.push(id)
          // A broken one is told by `problems` and stays so till restored: a list waiting for it would wait for good.
          if (!e.broken) unread.push(rel)
          return undefined
        }
        throw e
      }
    })
    if (lenient) this.unreadIn.set(dir, unread.sort())
    const out: unknown[] = []
    for (const raw of raws) {
      if (raw === undefined) continue
      const v = parse(raw)
      if (v) out.push(v)
    }
    return out
  }

  /**
   * rd.json's changes, the templates and the plan of lectures – as the folder holds them (the leader makes the shared
   * day from them, never from edits not yet written nor answers not yet given), or (`own`) with your queued edits.
   */
  async inputs(own = false): Promise<Inputs> {
    const changes = rdFrom(own ? await this.recordView(paths.settings) : await this.shared(paths.settings)).settings
    const templates = (await this.cachedDir(ID_COLLECTIONS.template, templateFrom, false, own)) as Template[]
    const lectures = (await this.cachedDir(ID_COLLECTIONS.schedule, lectureFrom, false, own)) as LectureSeries[]
    const list = (await this.cachedDir(ID_COLLECTIONS.series, seriesFrom, false, own)) as Series[]
    const { plans, days } = await this.seriesOf(list, changes, own)
    // D512: a routine's cost counts for its blocks – every file looked at now; one that cannot be read now is as read before, one never
    // read is left out (its blocks cost their variant's or category's) and not known (T1372): a routine never makes the day unknown.
    const unreadable = { unknown: [] as string[] }
    const routines = (await this.cachedDir(ID_COLLECTIONS.routine, routineFrom, true, own, unreadable)) as Routine[]
    return { changes, templates, lectures, series: plans, seriesDays: days, routines, routinesUnknown: unreadable.unknown.sort() }
  }

  /**
   * The series with their last days (D401: a count ends on the day of its N-th occurrence a special day did not skip): the
   * own types of the days the counts read come from their files (`countTypes`). Counted once per its inputs (the series,
   * the settings' changes, your queued edits and this computer's writes of days, series and settings) for `LIST_TRUST_MS`
   * (T717): a type set on another computer reaches the counts within a minute, never at every check of 15 s.
   */
  private async seriesOf(list: readonly Series[], changes: readonly SettingsChange[], own: boolean): Promise<{ plans: SeriesPlan[]; days: Record<string, DayTypeId> }> {
    const key = JSON.stringify([own, own ? this.queueRevision() : '', this.seriesWrites, logicalDayOf(this.clock.now()), list, changes.map((c) => [c.id, c.from, c.at, c.made])])
    const memo = this.seriesMemo.get(own)
    let days: Record<string, DayTypeId>
    if (memo && memo.key === key && this.o.clock.mono() - memo.at < LIST_TRUST_MS) days = memo.days
    else {
      days = await this.countTypes(list, changes, own)
      this.seriesMemo.set(own, { key, at: this.o.clock.mono(), days })
    }
    const plans = seriesPlans(list, typeOfDays(changes, (d) => days[d] ?? null), this.o.holidays)
    // The key of a day counted from the folder's files (`contextSig`) – never from your queued edits.
    if (!own) this.seriesSig = JSON.stringify(plans.map((p) => [p.series.id, p.last]))
    return { plans, days }
  }

  /** Your queued edits as they are (their ids): the view with them changes whenever one comes, goes or is answered. */
  private queueRevision(): string {
    return this.queue.pending.map((e) => e.id).join(',')
  }

  /**
   * The own types of the days the counts of `list` read, from the days' files (side by side, `DIR_CONCURRENCY`), read
   * until the ends stand (a skipped day moves an end – `countDatesToRead`); `seen` – days already read for this change
   * (also those without a type), filled with the ones read now. Not read: a series whose type of day changes nothing
   * (every version „odbywa się”), and one whose end was found before yesterday from days all read (`settledTypes`). A
   * day's file that cannot be read now counts by its weekday – a count of a series never stops the day being made.
   */
  async countTypes(list: readonly Series[], changes: readonly SettingsChange[], own = true, seen: Map<string, DayTypeId | null> = new Map()): Promise<Record<string, DayTypeId>> {
    const known = seen
    const failed = new Set<string>()
    const yesterday = addDays(logicalDayOf(this.clock.now()), -1)
    const open: Series[] = []
    for (const s of list) {
      if (s.count == null || s.versions.every((v) => v.special === 'held')) continue
      const settled = await this.settledTypes(s, own)
      if (settled) for (const [d, t] of Object.entries(settled)) known.set(d, t)
      else open.push(s)
    }
    for (let round = 0; round < SERIES_READ_ROUNDS; round++) {
      const need = countDatesToRead(open, changes, (d) => known.get(d), this.o.holidays)
      if (!need.length) break
      const read = await mapLimit(need, DIR_CONCURRENCY, async (d) => {
        try {
          return (await this.dayFile(d, own))?.dayType ?? null
        } catch {
          failed.add(d)
          return null
        }
      })
      need.forEach((d, i) => known.set(d, read[i] ?? null))
    }
    const days: Record<string, DayTypeId> = {}
    for (const [d, t] of known) if (t) days[d] = t
    const typeOf = typeOfDays(changes, (d) => days[d] ?? null)
    for (const s of open) {
      const last = seriesLast(s, typeOf, this.o.holidays)
      if (last == null || last >= yesterday) continue
      const dates = [...ruleDates(s, s.start, last, this.o.holidays)]
      // Settled only from days all read now (a day that could not be read is unknown, never „no type”).
      if (dates.some((d) => failed.has(d) || !known.has(d))) continue
      const listing = await this.dayListing(s.start, last)
      if (listing == null) continue
      const types: Record<string, DayTypeId | null> = {}
      for (const d of dates) types[d] = known.get(d) ?? null
      this.seriesSettled.set(`${own}|${JSON.stringify(s)}`, { types, writes: this.seriesWrites, queue: own ? this.queueRevision() : '', listing, at: this.o.clock.mono() })
    }
    if (this.seriesSettled.size > 500) this.seriesSettled.clear()
    return days
  }

  /**
   * The types of the days of a series that ended before yesterday, as read when it ended (`countTypes`) – of this view
   * (`own`: with your queued edits, else as the folder holds them – a queued edit never reaches the leader's count), while
   * nothing the count read can have changed: no write of a day, a series or the settings by this computer, the same
   * queued edits, the same files of days in its range (one listing per year – a day's file brought by OneDrive), at most
   * `SETTLED_TRUST_MS` (a file changed in place on another computer). Else null: read again.
   */
  private async settledTypes(s: Series, own: boolean): Promise<Record<string, DayTypeId | null> | null> {
    const key = `${own}|${JSON.stringify(s)}`
    const e = this.seriesSettled.get(key)
    if (!e) return null
    const fresh = e.writes === this.seriesWrites && e.queue === (own ? this.queueRevision() : '') && this.o.clock.mono() - e.at < SETTLED_TRUST_MS
    if (!fresh) {
      this.seriesSettled.delete(key)
      return null
    }
    const dates = Object.keys(e.types).sort()
    if ((await this.dayListing(dates[0] ?? s.start, dates.at(-1) ?? s.start)) !== e.listing) {
      this.seriesSettled.delete(key)
      return null
    }
    return e.types
  }

  /** The days' files from `from` to `to` (their names, one listing per year); null – a year that cannot be listed now. */
  private async dayListing(from: string, to: string): Promise<string | null> {
    const out: string[] = []
    try {
      for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
        for (const f of await this.o.fs.list(join(this.o.dataDir, 'days', String(y)))) {
          const date = classify(`days/${y}/${f.name}`)?.date
          if (!f.dir && date && date >= from && date <= to) out.push(f.name)
        }
      }
    } catch {
      return null
    }
    return out.sort().join(',')
  }

  /**
   * The series for the window (D381): their records as this computer sees them (with your queued edits; a list for showing,
   * `collection`) and the own types of the days their counts read with `changes` (the window counts their last days as
   * `inputs(true)` does).
   */
  async seriesView(changes: readonly SettingsChange[]): Promise<{ records: Array<Record<string, unknown>>; days: Record<string, DayTypeId> }> {
    // A file of a series that cannot be read (never read before) leaves only that series out, as every list of the window.
    const records = await this.collection('series')
    const list = records.map(seriesFrom).filter((x): x is Series => !!x)
    return { records, days: (await this.seriesOf(list, changes, true)).days }
  }

  /** The records of a collection as this computer sees them (requests, routines, all-day events …), through the same cache. */
  async collection(kind: keyof typeof ID_COLLECTIONS): Promise<Array<Record<string, unknown>>> {
    return (await this.cachedDir(ID_COLLECTIONS[kind], (v) => v, true, true)) as Array<Record<string, unknown>>
  }

  /** The files the last lists for showing left out – there, but not readable now and never read before (broken – `problems`) – or a whole folder that could not be listed. */
  unreadRecords(): string[] {
    return [...this.unreadIn.values()].flat().sort()
  }

  /**
   * The templates and routines known to be gone (T6892). A block names its routine and a day its template by the id alone, so one that is not among the records is
   * gone only when something says so – its removal waits in your queue, or the last version its history keeps is a removal; a file OneDrive has not brought yet, or
   * one that cannot be read now, is unknown, never „none”. One of `named` with nothing to tell it is taken for gone `NAMED_WAIT_MS` after the first look that missed it
   * (T6899), on a computer by the folder settled now, on a phone by a whole sync that long after it (its app works a minute at a time – never settled). A folder away or
   * not listed, or OneDrive not running on the computer, starts the wait again; a file that comes ends both.
   */
  async goneRecords(named: readonly string[] = []): Promise<string[]> {
    const now = this.clock.now()
    const phone = this.device === 'phone'
    const brings = phone || (this.o.oneDriveProcess ?? this.o.oneDriveRunning)()
    // The latest moment by which a file on its way would be here.
    const told = phone ? (this.o.syncedAt?.() ?? null) : this.settle.settled(now) ? now : null
    const missed = (this.missed ??= this.missedKept())
    const was = JSON.stringify([...missed])
    for (const kind of NAMED_KINDS) {
      const dir = ID_COLLECTIONS[kind]
      const here = new Set((this.listed.get(dir) ?? []).map((n) => `${dir}/${n}`))
      // Your removal still in the queue: gone for this computer (what `overlay` shows), whether its file is there or not.
      const queued = this.queue.relsUnder(dir)
      const removed = new Set(queued.filter((rel) => this.queue.pending.some((e) => e.rel === rel && e.remove) && this.queue.overlay(rel, {}) === undefined))
      const isHere = (rel: string) => !removed.has(rel) && (here.has(rel) || queued.includes(rel))
      for (const rel of [...missed.keys()]) if (isHere(rel)) missed.delete(rel)
      for (const rel of removed) missed.set(rel, null)
      let whole = this.listedNow.has(dir)
      const unread = () => {
        whole = false
      }
      for (const id of await this.history.ids(kind, unread)) {
        const rel = paths.record(kind, id)
        if (whole && !isHere(rel) && missed.get(rel) !== null && (await this.history.lastReason(kind, id, ['conflict'], unread)) === 'delete' && whole) missed.set(rel, null)
      }
      for (const rel of named) {
        const since = missed.get(rel)
        if (!rel.startsWith(`${dir}/`) || isHere(rel) || since === null) continue
        if (!brings || !this.listedNow.has(dir)) missed.delete(rel)
        else if (since === undefined || since > now) missed.set(rel, now)
        else if (told != null && told - since >= NAMED_WAIT_MS) missed.set(rel, null)
      }
    }
    if (JSON.stringify([...missed]) !== was) await this.stateEdit<[string, number | null]>(MISSED_FILE, 'missed', () => [...missed]).catch(() => false)
    // Said only of a folder listed in this run: kept from before alone, it may have come back meanwhile.
    return [...missed].flatMap(([rel, since]) => (since === null && this.listed.has(rel.slice(0, rel.indexOf('/'))) ? [rel] : [])).sort()
  }

  /** What the last run knew of the records missed; not readable – counted again. */
  private missedKept(): Map<string, number | null> {
    try {
      return new Map(this.stateItems<[string, number | null]>(MISSED_FILE, 'missed').filter((x) => Array.isArray(x) && typeof x[0] === 'string' && (x[1] === null || typeof x[1] === 'number')))
    } catch {
      return new Map()
    }
  }

  /**
   * The days' files of the folder (their names alone), with the new days waiting in the queue (the folder away) – of the years from
   * `fromYear` on; a list that cannot be read is told (`unread`) and leaves the rest.
   */
  private async dayFileRels(unread: () => void, fromYear = ''): Promise<Set<string>> {
    const rels = new Set<string>()
    const root = join(this.o.dataDir, 'days')
    const listed = async (dir: string) => {
      try {
        return await this.o.fs.list(dir)
      } catch {
        unread()
        return []
      }
    }
    // Each year on its own: a year that cannot be listed leaves the others.
    for (const y of await listed(root)) {
      if (!y.dir || y.name < fromYear) continue
      for (const f of await listed(join(root, y.name))) {
        const rel = `days/${y.name}/${f.name}`
        const c = classify(rel)
        if (!f.dir && c?.kind === 'day' && !c.conflict) rels.add(rel)
      }
    }
    for (const rel of this.queue.relsUnder('days')) {
      const c = classify(rel)
      if (c?.kind === 'day' && !c.conflict) rels.add(rel)
    }
    return rels
  }

  /**
   * „Podobne z przeszłości” for a new block (D1120): the blocks you added by hand on the days of the last year and the days to come, from
   * their files alone (your queued edits included) – no log, no engine of the day; a file looked at again only when it changed on disk
   * (`recordView`). Read once when the field of a new block opens. A file that cannot be read now is left out: a suggestion less, nothing else.
   */
  async pastBlocks(at = this.clock.now()): Promise<PastBlock[]> {
    const from = addDays(logicalDayOf(at), -PAST_BLOCK_DAYS)
    const rels = [...(await this.dayFileRels(() => undefined, from.slice(0, 4)))].sort()
    const days = await mapLimit(rels, DIR_CONCURRENCY, async (rel) => {
      const date = classify(rel)?.date
      if (!date || date < from) return null
      try {
        const raw = await this.recordView(rel)
        return raw === undefined ? null : { date, samples: pastBlockSamples(dayFileFrom(raw, date)) }
      } catch {
        return null
      }
    })
    return pastBlocksOf(days.filter((d): d is NonNullable<typeof d> => d != null))
  }

  /**
   * The blocks of every day with a file, for the global search (T651): the day's whole plan as „Dziś” shows it
   * (`ownContext`: the day's snapshot – the log's or made from the templates – with your edits and queued edits laid
   * over it, so a block of the template the file did not change is there, one cancelled or moved away is not), named as
   * everywhere (`blockName`, the settings of that day) – never by id. Files go through `recordView` (looked at by size
   * and time, parsed again only when they changed on disk). Whatever cannot be read now – the settings, the routines, the
   * requests, a year's list, a day's file or log – makes the answer incomplete: unknown is never „none”.
   */
  async searchDays(): Promise<SearchCorpus> {
    let complete = true
    const settled = async <T>(p: Promise<T>, fallback: T): Promise<T> => {
      try {
        return await p
      } catch {
        complete = false
        return fallback
      }
    }
    const rd = rdFrom(await settled(this.recordView(paths.settings), undefined))
    const routines = (await settled(this.collection('routine'), [])).map(routineFrom).filter((r): r is Routine => !!r)
    const requests = (await settled(this.collection('request'), [])).map(requestFrom).filter((r): r is RequestRecord => !!r)
    const rels = await this.dayFileRels(() => {
      complete = false
    })
    // The settings in force differ only where a change begins: one set of names per number of changes laid on.
    const changes = [...rd.settings].sort(changeOrder)
    const settingsFor = new Map<number, ReturnType<typeof settingsOn>>()
    const namesOn = (date: string): Names => {
      const n = changes.filter((c) => c.from < date || (c.from === date && c.at == null)).length
      let s = settingsFor.get(n)
      if (!s) settingsFor.set(n, (s = settingsOn(changes, date)))
      return { rd, settings: s, routines, requests }
    }
    const inp = await settled(this.inputs(true), null)
    const at = this.clock.now()
    const per = await mapLimit([...rels].sort(), DIR_CONCURRENCY, async (rel) => {
      const date = classify(rel)?.date
      if (!date) return []
      let plan: readonly PlanBlock[]
      try {
        const read = await this.log.readDay(date)
        if (!read.complete && !read.away) complete = false
        if (!inp) throw new Error('inputs')
        plan = (await this.ownContext(date, read, at, inp)).plan
      } catch {
        complete = false
        // The day's own blocks at least (the file as this computer sees it), when its plan cannot be made now.
        try {
          const raw = await this.recordView(rel)
          const f = raw === undefined ? null : dayFileFrom(raw, date)
          plan = f ? f.blocks.filter((b) => !f.cancelled.includes(b.id) && !(b.id in f.movedTo)) : []
        } catch {
          return []
        }
      }
      const names = namesOn(date)
      // An occurrence of a series is found as its series (one record, D401), never once per day.
      return plan
        .filter((b) => b.origin !== 'series')
        .map((b) => {
          const steps = ownSteps(b, routines, !featureOn(rd, 'routines'))
          return { date, id: b.id, title: blockName(b, names), note: b.note, ...(steps.length ? { steps: steps.map((x) => ({ title: x.title })) } : {}) }
        })
    })
    return { blocks: per.flat(), complete }
  }

  /**
   * „Ostatnio usunięte” in „Historia” (N24): what was removed in the last `REMOVED_MS` and is still gone, newest first, each
   * at the instant you removed it (the queue's entry – `at` of the version kept at the removal, the note's time).
   * Records (only the kinds of the list are looked at) from their history: a file gone whose newest version (conflict copies
   * aside) is its removal – not one whose removal still waits in the queue (the file is there); a series only archived (its
   * removal, D381 – a series without a file is no removal of yours, e.g. the „Cofnij” of its making): the record as it is now out
   * of the archive, with its end (`until`, `count`) from its newest version not archived (the one kept at the archive). Blocks
   * from the notes of removals (`history.removals`): for each block only its newest note of all days, on the day it names – if
   * the day's plan as this computer sees it now (`ownContext`) does not have it, it is not moved to another day (`movedTo`), not
   * moved here from a day that no longer says it went here (a move taken back), and not of the day's snapshot with only its own
   * entry taken out of the file. A block shows as the day would have it put back – its context counted again with the file
   * after „Przywróć” (the day's wake, D334, the room of the series, D401; `startMin` also for one after an anchor); one the plan
   * would not show even then for its anchor is `anchorGone`, for another reason – left out. The attachments of each: those its
   * very edit named (`taken`) and still so (`removedWith`); their list unreadable – `attachmentsUnknown`. Whatever cannot be read
   * now (the history, a record, the attachments, a day's file or log) is left out with `complete` false – unknown is never „none”.
   */
  async removedItems(): Promise<RemovedList> {
    const at = this.clock.now()
    const since = at - REMOVED_MS
    let complete = true
    const unread = () => void (complete = false)
    const items: Array<{ item: Omit<RemovedItem, 'attachments' | 'attachmentsUnknown'>; taken?: Record<string, number> }> = []
    const none = { cancelled: false, frozen: false, anchorGone: false, startMin: null, date: null }
    for (const r of await this.history.records(unread, REMOVED_KINDS)) {
      if (r.last < since) continue
      const rel = paths.record(r.kind as (typeof REMOVED_KINDS)[number], r.id)
      let now: Record<string, unknown> | undefined
      let file: Record<string, unknown> | undefined
      try {
        now = await this.recordView(rel)
        file = await this.shared(rel)
      } catch {
        complete = false
        continue
      }
      const series = r.kind === 'series'
      // A removal still waiting in the queue (the file there, the queue's view without it; a series – archived in the queue's view
      // only) is not written yet: not on the list.
      if (series ? now?.archived !== true || file?.archived !== true : now !== undefined || file !== undefined) continue
      const versions = (await this.history.list(r.kind, r.id, unread)).filter((v) => v.reason !== 'conflict' && isPlainRecord(v.record))
      if (series) {
        // The newest version not archived: the series just before its (last) archive (`archive` – kept at it, with when).
        const was = versions.find((v) => (v.record as Record<string, unknown>).archived !== true)
        const atArchive = was?.reason === 'archive' || was?.reason === 'delete'
        const removedAt = atArchive ? (was!.at ?? was!.savedAt) : typeof now!.updatedAt === 'number' ? now!.updatedAt : null
        if (!was || removedAt == null || removedAt < since) continue
        const end = was.record as Record<string, unknown>
        items.push({ item: { ...none, kind: 'series', id: r.id, rel, removedAt, value: { ...now!, archived: false, until: end.until ?? null, count: end.count ?? null } }, ...(atArchive ? { taken: was.taken } : {}) })
        continue
      }
      const was = versions[0]?.reason === 'delete' ? versions[0] : undefined
      const removedAt = was ? (was.at ?? was.savedAt) : null
      if (!was || removedAt == null || removedAt < since) continue
      items.push({ item: { ...none, kind: r.kind as RemovedItem['kind'], id: r.id, rel, removedAt, value: was.record as Record<string, unknown> }, taken: was.taken })
    }
    let notes: Awaited<ReturnType<RecordHistory['removals']>> = []
    try {
      notes = await this.history.removals(since, unread)
    } catch {
      complete = false
    }
    // The newest note of each block of all days (notes come newest first): an older one – on another day too – says nothing now.
    const byDay = new Map<string, Array<{ id: string; at: number; r: DayRemoval; taken?: Record<string, number> }>>()
    const seen = new Set<string>()
    for (const n of notes) {
      if (!isIsoDate(n.date)) continue
      for (const r of n.removed) {
        if (!r || typeof r.id !== 'string' || seen.has(r.id)) continue
        seen.add(r.id)
        // The attachments the note names that may be this block's (one of another block of the same edit is not; one of an owner
        // not known when it was queued may be).
        const taken = n.taken ? Object.fromEntries(Object.entries(n.taken).filter(([a]) => n.takenBy?.[a] == null || n.takenBy[a] === r.id)) : undefined
        byDay.set(n.date, [...(byDay.get(n.date) ?? []), { id: r.id, at: n.savedAt, r, taken }])
      }
    }
    let inp: Inputs | null = null
    if (byDay.size) {
      try {
        inp = await this.inputs(true)
      } catch {
        complete = false
      }
    }
    for (const [date, removed] of inp ? byDay : []) {
      try {
        const read = await this.log.readDay(date)
        if (!read.complete && !read.away) throw new Error('log')
        const raw = (await this.recordView(paths.day(date))) ?? null
        const ctx = await this.ownContext(date, read, at, inp!, raw ? dayFileFrom(raw, date) : null)
        const inPlan = new Set(ctx.plan.map((b) => b.id))
        const movedTo = raw ? dayFileFrom(raw, date).movedTo : {}
        // Its removal taken back since: one of yours is in the file again, one of the snapshot no longer cancelled (gone from the plan
        // since for another reason – its anchor – it is not removed).
        const inFile = new Set(dayBlocks(raw ?? {}).flatMap((b) => (isPlainRecord(b) && typeof b.id === 'string' ? [b.id] : [])))
        const cancelledNow = new Set(raw ? dayFileFrom(raw, date).cancelled : [])
        const frozen = read.events.some((e) => isKnown(e) && e.k === 'day.freeze')
        const ofSnapshot = snapshotEntries(ctx.snapshot, date)
        for (const { id, at: removedAt, r, taken } of removed) {
          const cancelled = r.cancelled === true
          if (inPlan.has(id) || id in movedTo || (cancelled ? !cancelledNow.has(id) : inFile.has(id) || ofSnapshot(id))) continue
          const own = isPlainRecord(r.block) ? r.block : null
          if (!cancelled && !own) continue
          // Moved here from another day: removed here only while that day still says it went here (else the move was taken back).
          const from = typeof own?.movedFrom === 'string' && isIsoDate(own.movedFrom) && own.movedFrom !== date ? own.movedFrom : null
          if (from) {
            try {
              const source = await this.recordView(paths.day(from))
              if (!source || dayFileFrom(source, from).movedTo[id] !== date) continue
            } catch {
              complete = false
              continue
            }
          }
          // The day as „Przywróć” would leave it, counted again from that file: where the block would stand, if at all.
          const after = (await this.ownContext(date, read, at, inp!, dayFileFrom(restoredDay(dayRaw(raw, date), { id, value: own, cancelled }), date))).plan
          const back = after.find((b) => b.id === id)
          const shown = back ? (back as unknown as Record<string, unknown>) : (own ?? (ofSnapshot(id) as unknown as Record<string, unknown> | null))
          if (!shown || (!back && typeof shown.anchor !== 'string')) continue
          const startMin = back ? plannedStartMin(back, after) : null
          items.push({ item: { kind: 'block', id, rel: paths.day(date), date, removedAt, value: cancelled ? shown : own, cancelled, frozen, anchorGone: !back, startMin }, taken })
        }
      } catch {
        complete = false
      }
    }
    // The attachments only when a removal took some: their list read once.
    let attachments: Array<Record<string, unknown>> | null = []
    if (items.some((x) => x.taken && Object.keys(x.taken).length)) {
      try {
        attachments = await this.collection('attachment')
      } catch {
        attachments = null
        complete = false
      }
    }
    const out = items.map(({ item, taken }): RemovedItem => {
      const unknown = attachments == null && !!taken && Object.keys(taken).length > 0
      return { ...item, attachments: attachments && !unknown ? removedWith(attachments, item, taken) : null, attachmentsUnknown: unknown }
    })
    return { items: out.sort((a, b) => b.removedAt - a.removedAt), complete }
  }

  /**
   * The days from `from` on that have a file (also one still in the queue), in order – a change of a series looks at the
   * occurrences changed on their days (D381). A year that cannot be listed now is an error (unknown is never „none”).
   */
  async dayDatesFrom(from: string): Promise<string[]> {
    const out = new Set<string>()
    const root = join(this.o.dataDir, 'days')
    for (const y of await this.o.fs.list(root)) {
      if (!y.dir || !/^\d{4}$/.test(y.name) || y.name < from.slice(0, 4)) continue
      for (const f of await this.o.fs.list(join(root, y.name))) {
        const c = classify(`days/${y.name}/${f.name}`)
        if (!f.dir && c?.kind === 'day' && !c.conflict && c.date! >= from) out.add(c.date!)
      }
    }
    for (const rel of this.queue.relsUnder('days')) {
      const c = classify(rel)
      if (c?.kind === 'day' && !c.conflict && c.date! >= from) out.add(c.date!)
    }
    return [...out].sort()
  }

  async dayFile(date: string, own = false): Promise<DayFile | null> {
    const v = own ? await this.recordView(paths.day(date)) : await this.shared(paths.day(date))
    return v === undefined ? null : dayFileFrom(v, date)
  }

  /**
   * Your edits from the main window (spec „Edycje plików … trafiają najpierw do lokalnej trwałej kolejki”): each goes to
   * the queue on the disk first, then the queue is laid onto the folder; what met a change elsewhere stays a question.
   */
  async edit(entries: ReadonlyArray<EditIn>): Promise<Array<Outcome & { routineCostKept?: true }>> {
    const ids = await this.enqueue(entries)
    const outcomes = await this.queue.apply(this.records)
    for (const e of entries) await this.keepAdded(e).catch(() => undefined)
    return this.outcomesOf(ids, entries, outcomes)
  }

  /**
   * T6667: a block put in after the fact that an edit takes out of its day while its run stays there (D336 – begun again and removed, the day copied over,
   * an earlier version of the day): what its entry said last goes to the log, which alone tells it from now on (`block.told`). After the save, never in its way.
   */
  private async keepAdded(e: EditIn): Promise<void> {
    const day = classify(e.rel)
    if (day?.kind !== 'day' || !day.date || !e.edits.some((f) => f.path[0] === 'blocks' && f.path.length <= 2 && f.base !== undefined)) return
    const read = await this.log.readDay(day.date)
    if (!holdsAdded(read.events)) return
    const now = await this.recordView(e.rel)
    const left = new Set(dayFileFrom(now, day.date).blocks.map((b) => b.id))
    const was = dayFileFrom(e.edits.reduce<unknown>((v, f) => setAt(v, f.path, f.base), now), day.date)
    const { facts } = computeDay(await this.ownContext(day.date, read, this.clock.now(), undefined, was))
    for (const f of facts.blocks.values())
      if (f.addedPast && f.planned && !left.has(f.id) && was.blocks.some((b) => b.id === f.id))
        this.append({ day: day.date, dom: 'timer', k: 'block.told', block: f.id, at: this.clock.now(), bg: f.runs[0]?.bg ?? false, planned: f.planned })
    await this.log.flush()
  }

  /**
   * A step's edits (T1959): queued as laid whole or not at all, laid with the queue, and those that did not go in taken out again in the
   * same turn (`EditQueue.applyStep`; one that waits for the folder stays when `keepWaiting`, D552). Its outcomes, and the ids taken out.
   */
  private async editStep(entries: ReadonlyArray<EditIn>, keepWaiting: boolean): Promise<{ ids: string[]; outcomes: Array<Outcome & { routineCostKept?: true }>; withdrawn: Set<string> }> {
    const ids = await this.enqueue(entries, true)
    const r = await this.queue.applyStep(this.records, ids, keepWaiting)
    return { ids, outcomes: this.outcomesOf(ids, entries, r.outcomes), withdrawn: r.withdrawn }
  }

  /** Edits checked and on the queue's disk (`whole` – laid whole or not at all, T1959): their ids, in their order. */
  private async enqueue(entries: ReadonlyArray<EditIn>, whole = false): Promise<string[]> {
    // A new record only where there is none: a file that is there but cannot be read now (OneDrive still fetching it) or
    // that came meanwhile is never taken as missing – its every field would be a question about a change you never made.
    const fresh: string[] = []
    for (const e of entries) {
      if (!e.create) continue
      const now = await this.records.read(e.rel)
      const inQueue = this.queue.overlay(e.rel, undefined) !== undefined
      // The data folder away (E8b.1) – that read's own answer: a new record of an id made now, or a file this run saw not
      // there, waits in the queue – laid on its return like any new record (a file that came meanwhile: its fields are
      // questions, never written over); any other file is not known here.
      if (now.status === 'unreadable' && now.gone && !inQueue) {
        if (!isIdRecord(e.rel) && !this.absent.has(e.rel)) throw new Error('folder danych jest niedostępny – zmiana nie została zapisana, spróbuj po jego powrocie')
        fresh.push(e.rel)
        continue
      }
      // The very record made on another computer (T1041 – an id derived from its data, the same content: the next task of a
      // task that repeats, ticked off on both): nothing to refuse – the queue lays it as no change.
      if (now.status === 'ok' && !inQueue && sameContentAs(now.value, newRecordOf(e.edits))) continue
      if (now.status !== 'missing' || inQueue)
        throw new Error(
          now.status === 'ok'
            ? 'ten rekord już jest w folderze (zmienił się w międzyczasie) – zmiana nie została zapisana, spróbuj jeszcze raz'
            : now.status === 'broken'
              ? 'plik jest uszkodzony – przywróć go z Historii; zmiana nie została zapisana'
              : FILE_UNREAD_TEXT
        )
    }
    const at = this.clock.now()
    const ids: string[] = []
    const queued: QueuedEdit[] = []
    // What each entry removes with it (N24): the attachments that go after it (a day's block's – by its id), a series changed too.
    const blockOf = new Map<string, string>()
    for (const e of entries) {
      const c = classify(e.rel)
      if (c?.kind !== 'attachment' || !c.id) continue
      const a = attachmentFrom(await this.recordView(e.rel).catch(() => undefined))
      if (a?.owner.scope === 'day') blockOf.set(a.id, a.owner.blockId)
    }
    const marks = removalMarks(entries, (id) => blockOf.get(id) ?? null)
    for (const [i, e] of entries.entries()) {
      const id = `${this.o.computer}-${at.toString(36)}-${(this.editSeq++).toString(36)}`
      // The entries before it in this edit it goes with (T923), by their place.
      const after = [...new Set(e.after ?? [])].filter((i) => Number.isInteger(i) && i >= 0 && i < ids.length).map((i) => ids[i]!)
      ids.push(id)
      queued.push({ id, at, schema: e.schema ?? 1, rel: e.rel, edits: e.edits, ...(e.create ? { create: true } : {}), ...(e.remove ? { remove: true, ...(e.base !== undefined ? { base: e.base } : {}) } : {}), ...(after.length ? { after } : {}), ...(whole ? { whole: true } : {}), ...marks[i] })
    }
    // All of them on the disk at once, or none (A3-15): a save that fails leaves no part of it to be written later.
    this.queue.add(...queued)
    // A new record waiting for the folder is not there till then: shown from the queue, never „unknown” (the bar, lists).
    for (const rel of fresh) this.absent.add(rel)
    // What an earlier write of these records left unsaid is not this save's (T1446).
    for (const e of entries) this.routineCostKept.delete(e.rel)
    return ids
  }

  /** The outcome of each queued entry (`ids`), in their order, with a routine's cost not followed said once (T1446). */
  private outcomesOf(ids: readonly string[], entries: ReadonlyArray<EditIn>, outcomes: readonly Outcome[]): Array<Outcome & { routineCostKept?: true }> {
    // One outcome per entry, in their order: an entry a run chained before this one laid has its outcome in the queue.
    return ids.map((id, i) => {
      const o = outcomes.find((x) => x.id === id) ?? this.queue.outcomeOf(id)
      const rel = entries[i]!.rel
      // Written, its routine's cost not followed by today's begun blocks (the journal did not take `routine.cost`): said once.
      if (o.status !== 'applied' || !this.routineCostKept.delete(rel)) return o
      return { ...o, routineCostKept: true as const }
    })
  }

  /** What the engine counts a day from: the snapshot from the log, or – before the leader wrote it – the one this computer computes. */
  private async dayContext(date: string, read: DayRead | undefined, at: number): Promise<DayContext> {
    const inp = await this.inputs()
    const dayFile = await this.dayFile(date)
    const events = (read ?? (await this.log.readDay(date))).events
    const nextFile = await this.dayFile(addDays(date, 1))
    return dayContextOf(inp, { date, events, dayFile, nextFile }, this.o.holidays, at)
  }

  /** The engine's day. */
  async dayState(date: string, read?: DayRead, at = this.clock.now()): Promise<DayState> {
    return computeDay(await this.dayContext(date, read, at))
  }

  /** The day's energy with the day it is counted from (spec „Model energii”); the module counts as on until its setting (E3). */
  async energyState(date: string, read?: DayRead, at = this.clock.now()): Promise<{ day: DayState; energy: EnergyState }> {
    const ctx = await this.dayContext(date, read, at)
    const day = computeDay(ctx)
    return { day, energy: computeEnergy(ctx, day) }
  }

  /** One check (every 15 s): presences, who leads, the journal against OneDrive, the queue, and the leader's tasks. */
  async check(): Promise<CheckResult> {
    // The bar's waiting „Przedłuż” as at the pass's start (T2861): one let go while the pass reads the day still holds its chain.
    const hold = this.deskHoldsNow()
    const now = this.clock.now()
    const epoch = this.planWrites
    // A step of „Zastosuj szablon” on the plans and the facts went on during this pass (`planWrite`): what it read may show a block gone
    // by without its facts – nothing the leader writes from the day now; the next pass judges it with both (T1923).
    const stale = () => this.planDepth > 0 || this.planWrites !== epoch
    const problems: string[] = []
    const day = logicalDayOf(now)
    // A data folder gone while the app works (moved, deleted, OneDrive not there) is unavailable, never empty: no leader's
    // tasks and no writes – they wait in the journal and the queue (spec „Kilka komputerów”, A3-01). Back, the computer
    // is unsettled first, as after the network's return.
    let root: 'here' | 'gone' | 'unknown' = 'here'
    try {
      if (!(await this.o.fs.stat(this.o.dataDir))) root = 'gone'
    } catch (e) {
      // Only a root that is not there is gone; one that cannot be looked at now (a lock) only skips this check.
      root = (e as NodeJS.ErrnoException).code === 'ENOENT' ? 'gone' : 'unknown'
    }
    if (root !== 'here') {
      if (root === 'gone') this.rootGone = true
      problems.push(root === 'gone' ? 'folder danych niedostępny – zapisy czekają w dzienniku i kolejce' : 'folder danych chwilowo nieczytelny – sprawdzenie pominięte')
      return { leader: this.leader, settled: false, created: null, segments: 0, autos: 0, nextAt: null, frozen: [], problems }
    }
    if (this.rootGone) {
      this.rootGone = false
      this.unsettle('network')
    }
    try {
      // Computers forgotten in the settings (A3-13): nobody waits for them while they are not used again – as the folder
      // holds rd.json (a forget still in the queue, maybe a question, never decides a freeze).
      const forgotten = rdFrom(await this.shared(paths.settings).catch(() => undefined)).forgotten
      this.presence.forgotten = new Map(Object.entries(forgotten).map(([id, f]) => [id, f.lastPresence]))
      this.peers = await this.presence.scan()
      this.peersScanned = true
      for (const p of this.peers) {
        const before = this.lastSeenPeers.get(p.presence.computer)
        if (before !== p.fileSeenAt) this.settle.changeSeen(now)
        // Seen changing in this run (not the first read): OneDrive brings files here now (T4753).
        if (before != null && before !== p.fileSeenAt) this.deliveredAt = now
        this.lastSeenPeers.set(p.presence.computer, p.fileSeenAt)
        if (now - p.fileSeenAt < SILENT_MS) this.freshSeen.add(p.presence.computer)
      }
    } catch (e) {
      problems.push(String(e))
    }
    this.settle.oneDrive((this.o.oneDriveProcess ?? this.o.oneDriveRunning)(), now)
    // One pass of writes: today's own log is compared with the journal at every check (OneDrive may swap it).
    this.log.markPending(day)
    await this.log.flush()
    if (this.log.pendingDays.length) problems.push(`log: ${this.log.pendingDays.length} dni czeka na zapis w folderze`)
    // The journal keeps the last days (confirmed ones older go; days not yet on OneDrive always stay).
    if (now - this.lastCompact >= COMPACT_EVERY_MS) {
      try {
        this.log.compact(addDays(day, -JOURNAL_KEEP_DAYS))
        this.lastCompact = now
      } catch (e) {
        problems.push(`dziennik: ${String(e)}`)
      }
    }
    let read: DayRead | null = null
    try {
      read = await this.log.readDay(day)
      if (read.complete) this.settle.scannedFolder()
      else problems.push(...read.problems.map((p) => `${p.file}: ${p.why}`))
    } catch (e) {
      problems.push(String(e))
    }
    await this.queue.apply(this.records).catch((e) => problems.push(`kolejka: ${String(e)}`))
    if (now - this.lastCopyScan >= COPY_SCAN_MS) {
      this.lastCopyScan = now
      await this.joinCopies(day).catch((e) => problems.push(`kopie konfliktowe: ${String(e)}`))
      // Its own logs of the last days too: only this computer joins their copies, and a day with a copy freezes only
      // after 72 h (spec „w plikach … nie ma kopii konfliktowych”).
      for (let i = 1; i <= OWN_COPY_DAYS; i++) await this.log.ensure(addDays(day, -i)).catch((e) => problems.push(`kopie konfliktowe logu: ${String(e)}`))
    }
    const settled = this.settle.settled(now)
    this.leader = decideLeader({
      now,
      self: { computer: this.o.computer, rulesVersion: this.rulesVersion, crashed: this.ownVersionCrashed, lastPresence: this.presence.own.lastPresence, oneDriveRunning: this.o.oneDriveRunning(), device: this.device, state: this.presence.own.state },
      peers: this.peers,
      current: this.current,
      currentClaimed: this.leader.claimed
    })
    this.current = this.leader.leader
    this.presence.update({ seenLeader: this.leader.leader, settled })

    let created: string | null = null
    let segments = 0
    let autos = 0
    let nextAt: number | null = null
    let frozen: string[] = []
    // The days whose regeneration's end this computer judged as the leader (`autoTasks` – `regenTasks` skips them).
    const ledDays = new Set<string>()
    // The leader's tasks need a settled computer, a complete view of the day's logs and clocks that agree.
    if (read) this.dayAhead = read.ahead
    if (read?.ahead) problems.push('zegar: zdarzenie innego komputera ponad 24 h przed zegarem tego komputera – działania automatyczne czekają')
    if (this.leader.iLead && settled && read?.complete && !read.ahead) {
      try {
        // D511: the layer of sessions into the templates, once – before the day is made, so it is made with them. Apart, so
        // a move that cannot be written now stops nothing else.
        await this.sessionsStart(now, problems, !!daySnapshotOf(read.events)).catch((e) => problems.push(`sesje w szablonach: ${String(e)}`))
        // The day is made once, by the leader (a derived id: two leaders after a pause of sync write the same event).
        if (!daySnapshotOf(read.events)) {
          const inp = await this.inputs()
          const snapshot = createDay({ date: day, ...inp, dayFile: await this.dayFile(day), holidays: this.o.holidays, at: now })
          this.append({ id: derivedId(day, 'day.create'), day, dom: 'timer', k: 'day.create', snapshot })
          created = day
          read = await this.log.readDay(day)
        }
        // D1040, D1046: the lists „Zaparkowane” of the days before go to today's list once the day is made. Apart, so a move that cannot be written now
        // stops nothing else.
        if (daySnapshotOf(read.events) && !stale()) {
          const carried = await this.carryTasks(day, read, now).catch((e) => {
            problems.push(`zaparkowane: ${String(e)}`)
            return 0
          })
          if (carried) read = await this.log.readDay(day)
        }
        // The segments of minutes: only minutes every computer with a fresh presence has caught up with – from the day's
        // start, as minutes already written are skipped and a stale segment's minutes are written again (T416).
        const ctx = await this.dayContext(day, read, now)
        const state = computeDay(ctx)
        const gate = await this.gateOf(day, read, now)
        if (!stale()) {
          for (const seg of newSegments(state, state.grid.start, Math.min(gate, now))) {
            this.append({ day, dom: 'timer', k: 'minutes', ...seg })
            segments++
          }
          if (state.hardEnd.passed != null && !state.facts.hardEndPass && state.grid.start + state.hardEnd.passed * 60_000 <= gate) {
            this.append({ id: derivedId(day, 'hardend.pass'), day, dom: 'timer', k: 'hardend.pass', at: state.grid.start + state.hardEnd.passed * 60_000, basis: 'prowadzący', quiet: state.hardEnd.nothingMissing })
          }
          // Descents to the reserve, registered once their minute is closed by the gate (events up to 30 s after a minute
          // still round into it): they stay whatever later corrections say (spec). Apart, so energy never stops the rest.
          // Nor from the minute of a signal, an assessment or a check-in (D1069 – „Check-in: jak zwykle · Cofnij”) still within its „Cofnij” on the bar
          // (D564 P18, `CLICK_UNDO_MS`): taken back, it never was one – a descent registered stays.
          try {
            const gateIdx = idxOf(state.grid, gate)
            // Its age by the gate (how far the logs of every computer in use are seen – a signal of another computer comes later), with
            // a margin for the write of its „Cofnij” clicked at the last moment.
            const young = ctx.events.flatMap((e) => (isKnown(e) && (e.k === 'energy.signal' || e.k === 'energy.relative' || e.k === 'energy.checkin') && !state.facts.undone.has(e.id) && gate - e.at < CLICK_UNDO_MS + CLICK_UNDO_WRITE_MS ? [idxOf(state.grid, e.at)] : []))
            const holdFrom = young.length ? Math.min(...young) : Number.POSITIVE_INFINITY
            for (const d of newDescents(state.grid, computeEnergy(ctx, state))) {
              if (idxOf(state.grid, d.at) >= gateIdx || idxOf(state.grid, d.at) >= holdFrom) continue
              this.append({ id: derivedId(day, 'energy.reserve', d.pool, d.at), day, dom: 'energy', k: 'energy.reserve', at: d.at, pool: d.pool, silent: d.silent })
            }
          } catch (e) {
            problems.push(`energia: ${String(e)}`)
          }
        }
        // What the app does by itself (spec „Działania automatyczne”): today's, and yesterday's while a block of it runs
        // through 04:00 (it belongs to the day it began). Apart, so the timer never stops the rest.
        try {
          const r = await this.autoTasks(day, read, ctx, state, now, gate, hold, stale)
          ledDays.add(day)
          autos += r.written
          nextAt = r.nextAt
          const yesterday = addDays(day, -1)
          const yRead = await this.log.readDay(yesterday)
          if (yRead.complete && spillsOver(yesterday, yRead.events)) {
            const yCtx = await this.dayContext(yesterday, yRead, now)
            // Input after 04:00 is in today's logs: both gates hold (`gateOf` – the bar's overlay takes the same, D345).
            const y = await this.autoTasks(yesterday, yRead, yCtx, computeDay(yCtx), now, await this.gateOf(yesterday, yRead, now), hold, stale)
            ledDays.add(yesterday)
            autos += y.written
            if (y.nextAt != null) nextAt = nextAt == null ? y.nextAt : Math.min(nextAt, y.nextAt)
          }
        } catch (e) {
          problems.push(`timer: ${String(e)}`)
        }
        // D1111: the check-in „jak zwykle” accepts itself at the first block of work – only with its setting on. Apart, so it stops nothing else.
        try {
          if (!stale()) {
            const r = await this.acceptCheckin(day, ctx, state, Math.min(gate, now), now)
            autos += r.written
            if (r.nextAt != null) nextAt = nextAt == null ? r.nextAt : Math.min(nextAt, r.nextAt)
          }
        } catch (e) {
          problems.push(`check-in: ${String(e)}`)
        }
        // The first day of the ritual, once (D320); then freezing the days whose window of corrections has ended. Apart,
        // so a day that cannot freeze stops nothing else.
        try {
          await this.ritualStart(now)
          await this.gameStart(now)
          frozen = await this.freezeTasks(now, settled, problems, stale)
        } catch (e) {
          problems.push(`zamrażanie: ${String(e)}`)
        }
        // Attachments removed 30 days ago go with their files (D410, T806). Apart, so they never stop the rest.
        await this.attachmentSweep(now, problems).catch((e) => problems.push(`załączniki: ${String(e)}`))
      } catch (e) {
        problems.push(`zadania prowadzącego: ${String(e)}`)
      }
    }
    // R1 (D699): the end of a regeneration at the computer – written by the computer at which you are, leader or not, settled or not.
    this.regenSampleAt = null
    if (read && !read.ahead && !this.unavailable) {
      const r = await this.regenTasks(now, { day, read }, ledDays, hold, stale, problems)
      autos += r.written
      if (r.nextAt != null) nextAt = nextAt == null ? r.nextAt : Math.min(nextAt, r.nextAt)
    }
    // D550: frozen days „Zastosuj” changed that could not be graded again then (T1952) – on any computer that wrote them, once settled.
    if (settled && read?.complete && !read.ahead) await this.regradeDue(now, stale).catch((e) => problems.push(`ocena od nowa: ${String(e)}`))
    if (this.atComputer && now - this.lastObserve >= OBSERVE_EVERY_MS) {
      this.append({ day, dom: 'meta', k: 'observe.alive', at: now })
      this.lastObserve = now
    }
    await this.log.flush()
    await this.presence.tick().catch((e) => problems.push(`obecność: ${String(e)}`))
    return { leader: this.leader, settled, created, segments, autos, nextAt, sampleAt: this.regenSampleAt, frozen, problems }
  }

  /**
   * The first day of the ritual (D320): the option, or – with the ritual's screens – rd.json's as this computer sees it
   * (its own edit still in the queue included: the bar, the window and the leader agree), read each time.
   */
  async ritualDay(): Promise<string | null> {
    if (!this.o.ritualScreens) return this.o.ritualFrom ?? null
    return rdFrom(await this.recordView(paths.settings).catch(() => undefined)).ritualFrom
  }

  /**
   * D320, T504: the leader of a version with the ritual's screens writes its first day into rd.json once – today; an
   * older version ignores the field (it never freezes). A folder without rd.json (no wizard yet) waits; an edit of it
   * still in the queue (waiting, or a question) is not written again.
   */
  private async ritualStart(now: number): Promise<void> {
    if (this.o.ritualScreens) await this.writeOnce('ritualFrom', logicalDayOf(now))
  }

  /**
   * The first day in the game: the option, or – with the game's screens – rd.json's. For the screens as this computer
   * sees it; for the leader's grades (`files`) as the folder holds it – never an edit not written yet – and a read that
   * fails rejects: the day waits, never graded as „outside the game” (T509).
   */
  async gameDay(files = false): Promise<string | null> {
    if (!this.o.gameScreens) return this.o.gameFrom ?? null
    if (files) return rdFrom(await this.shared(paths.settings)).gameFrom
    return rdFrom(await this.recordView(paths.settings).catch(() => undefined)).gameFrom
  }

  /**
   * T509: the leader of a version with the game's screens writes the game's first day into rd.json once – tomorrow (the
   * spec: the day before the version with the game and the day of its installation are outside the game), one date for
   * every computer; an older version ignores the field.
   */
  private async gameStart(now: number): Promise<void> {
    if (this.o.gameScreens) await this.writeOnce('gameFrom', addDays(logicalDayOf(now), 1))
  }

  /** A line of this computer's file of grades – after ending a last line a hard power-off cut (A3-12). */
  private async appendGrade(day: string, line: unknown): Promise<void> {
    const abs = join(this.o.dataDir, paths.grades(day.slice(0, 4), this.o.computer))
    const bytes = await this.o.fs.read(abs)
    const cut = !!bytes && bytes.length > 0 && bytes[bytes.length - 1] !== 0x0a
    await this.o.fs.append(abs, `${cut ? '\n' : ''}${JSON.stringify(line)}\n`)
  }

  /**
   * D511: the leader moves the layer of sessions into the templates once, from today (`moveSessions` – deterministic: two
   * leaders after a pause of sync write the same records), from the records as this computer sees them with its queued
   * edits, each read once (`sessionMoveEdits` – a change made meanwhile is a question, never written over). An edit of
   * rd.json or of a template still in the queue (waiting for the folder, a question) – it waits, with a line of the check
   * (T1409); till the move is laid the days are made from the layer. Made (rd.json says so – remembered for that very
   * record, T1419): before the day is made, the versions of moved templates made from a view before the move get their
   * entries (`sessionFixEdits`, T1413) – behind a queued edit of a template they wait for the next day (the day comes from
   * the layer meanwhile, `daySettingsOf`).
   */
  private async sessionsStart(now: number, problems: string[], dayMade: boolean): Promise<void> {
    const rd = await this.recordView(paths.settings)
    if (!rd) return
    if (this.movedRd !== rd && sessionsMoved(rdFrom(rd).settings)) this.movedRd = rd
    const moved = this.movedRd === rd
    if (moved && dayMade) return
    const busy = (rel: string) => rel === paths.settings || rel.startsWith(`${ID_COLLECTIONS.template}/`)
    if (this.queue.pending.some((e) => busy(e.rel))) {
      if (!moved) problems.push('sesje w szablonach: przeniesienie czeka na zapis rd.json albo szablonu z kolejki')
      return
    }
    const templates = (await this.cachedDir(ID_COLLECTIONS.template, (v) => v, false, true)) as Array<Record<string, unknown>>
    const entries = moved ? sessionFixEdits({ rd, templates }) : sessionMoveEdits({ rd, templates, today: logicalDayOf(now) })
    if (entries?.length) await this.edit(entries)
  }

  /**
   * D1040, D1046 (T5944): the blocks still on the list „Zaparkowane” of the days before go to today's list – moved as „Przenieś na…” moves them (their
   * counter of moves +1; a begun one – its rest as a block of today, `moveRest`) and parked there by `block.park` rule `carry` of a derived id (two
   * leaders write one event; one there already is not written again). The days up to `CARRY_BACK_DAYS` back (a computer off for a night or two – straight
   * to today), not a frozen one; the views of the files with the queue (`recordView`), so the next check sees its move done. The events first: a file
   * edit not laid yet leaves the block on its day, where the next check moves it. The number of blocks moved.
   */
  private async carryTasks(day: string, read: DayRead, now: number): Promise<number> {
    const have = new Set(read.events.map((e) => e.id))
    let moved = 0
    for (const d of this.carryMemo.keys()) if (d < addDays(day, -CARRY_BACK_DAYS)) this.carryMemo.delete(d)
    for (let i = CARRY_BACK_DAYS; i >= 1; i--) {
      const from = addDays(day, -i)
      const fromRead = await this.log.readDay(from)
      if (!fromRead.complete || !daySnapshotOf(fromRead.events)) continue
      // T5953: counted again only when the day's log, its records or your queued edits changed (a close after 04:00 parks its paused blocks – D1048).
      const key = JSON.stringify([day, fromRead.lastByComputer, fromRead.events.length, fromRead.copies, this.contextSig(from), this.queue.pending.length])
      if (this.carryMemo.get(from) === key) continue
      const fromRaw = (await this.recordView(paths.day(from))) ?? null
      const ctx = dayContextOf(await this.inputs(), { date: from, events: fromRead.events, dayFile: fromRaw ? dayFileFrom(fromRaw, from) : null, nextFile: await this.dayFile(addDays(from, 1), true) }, this.o.holidays, now)
      const state = computeDay(ctx)
      const toRaw = state.facts.frozen ? null : ((await this.recordView(paths.day(day))) ?? null)
      const plan = state.facts.frozen ? null : carryParked(ctx, state, fromRaw, toRaw, day)
      if (!plan) {
        this.carryMemo.set(from, key)
        continue
      }
      for (const d of carryParkDrafts(plan, day, have)) {
        this.append({ ...d, dom: 'timer' })
        have.add(d.id)
      }
      const target = recordEdit(paths.day(day), toRaw, plan.target)
      const source = recordEdit(paths.day(from), fromRaw, plan.source)
      // The block on the new day first: the source's edit (it goes away there) is laid only once the target's is.
      const entries: EditIn[] = target ? [target, ...(source ? [{ ...source, after: [0] }] : [])] : source ? [source] : []
      if (entries.length) await this.edit(entries)
      moved += plan.moved.length
    }
    return moved
  }

  /**
   * A day of rd.json written once (D320, T504, T509): only when there is none. A folder without rd.json (no wizard yet)
   * waits; an edit of it still in the queue (waiting, or a question) is not written again.
   */
  private async writeOnce(field: WriteOnceField, value: string): Promise<void> {
    const raw = await this.recordView(paths.settings)
    if (!raw || isIsoDate(raw[field]) || this.queue.pending.some((e) => e.rel === paths.settings)) return
    // The base is what the file holds (a value that is no date is replaced, never a question).
    await this.edit([{ rel: paths.settings, edits: [{ path: [field], base: raw[field], value }] }])
  }

  /**
   * The leader freezes the days whose window of corrections has ended (spec „Ocena dnia”), from the first day of the
   * ritual (none before the version with its screens, T482): the grade as written up to the last event of every computer
   * it sees, in the day's log and in this computer's file of grades (derived – the logs can make it again).
   */
  private async freezeTasks(now: number, settled: boolean, problems: string[], stale: () => boolean = () => false): Promise<string[]> {
    const from = await this.ritualDay()
    if (from == null) return []
    const today = logicalDayOf(now)
    const out: string[] = []
    // The computers that wrote in the last 7 days, and the days' inputs of the game: once per check, only when a day is
    // due (the first due day is the earliest – the inputs cover every later one).
    let writers: Promise<Set<string>> | null = null
    let inputs: Promise<(day: string) => GameDayInput> | null = null
    let gameFrom: Promise<string | null> | null = null
    for (let i = FREEZE_LOOKBACK_DAYS; i >= 1; i--) {
      const day = addDays(today, -i)
      if (day < from || this.frozenDays.has(day) || (this.freezeRetry.get(day) ?? 0) > now) continue
      // Each day apart: one that fails (a file held, the helper hung) is tried again later and stops no other.
      try {
        const read = await this.log.readDay(day)
        if (!read.complete) continue
        // Per day: a phone counts in the rules' versions only on a day it wrote to (T4033).
        const mayFreeze = this.mayFreeze(settled, now, read.lastByComputer)
        const freezes = read.events.filter((e) => isKnown(e) && e.k === 'day.freeze')
        if (freezes.some((e) => e.v >= this.rulesVersion)) {
          this.frozenDays.add(day)
          continue
        }
        // D654: frozen by rules before 1.38.1 (`REGRADE_FROM_RULES`) – the day stays as it was graded then.
        if (freezes.length && !freezes.some((e) => e.v >= REGRADE_FROM_RULES)) {
          this.frozenDays.add(day)
          continue
        }
        if (freezes.length) {
          // Frozen by an older version (rules before this one – e.g. while this computer was closed): a day of the game is
          // graded again by these rules up to the events that freeze counted, and the newer grade wins (spec „zostaje
          // ocena według nowszej wersji reguł”, T509). Days before the game stay as they are.
          if (!mayFreeze) continue
          gameFrom ??= this.gameDay(true)
          const from = await gameFrom
          const was = foldFacts(gridOf(day), read.events).frozen
          // No game day yet in the folder's rd.json: asked again at a later check (the leader may be writing it now).
          if (from == null) continue
          if (day < from || !was) {
            this.frozenDays.add(day)
            continue
          }
          inputs ??= this.gameInputs(day, today)
          const grade = await (this.o.worker ?? inProcess).run({ kind: 'grade', ctx: await this.dayContext(day, read, now), know: was.know, game: (await inputs)(day) })
          const line = { day, at: now, v: this.rulesVersion, how: was.how, know: was.know, missing: was.missing, grade }
          if (stale()) continue
          await this.appendGrade(day, line)
          if (stale()) continue
          this.append({ id: derivedId(day, 'freeze', this.o.computer, String(this.rulesVersion)), day, dom: 'game', k: 'day.freeze', at: now, how: was.how, know: was.know, missing: was.missing, grade })
          this.frozenDays.add(day)
          out.push(day)
          continue
        }
        const quiet = this.quietFor(day, read, await this.dayFile(day), now)
        // The day opened after its end: the first presence of the next days – a day with nobody at a computer between
        // counts on to the first one used (spec „24 h od otwarcia dnia po jego końcu … najwyżej 72 h”, A2-07).
        let openedAt: number | null = null
        for (let i = 1; i <= 3 && openedAt == null; i++) if (addDays(day, i) <= today) openedAt = openedAtOf((await this.log.readDay(addDays(day, i))).events)
        if (now < correctionEnd(day, openedAt)) continue
        writers ??= this.writerIds(today)
        // A computer forgotten in the settings is not waited for (spec „zamrażanie przestaje na niego czekać”).
        const ids = new Set([...(await writers), ...Object.keys(read.lastByComputer)].filter((id) => id === this.o.computer || !this.presence.isForgotten(id)))
        const computers = [...ids].map((id) => {
          const peer = this.peers.find((p) => p.presence.computer === id)
          // A phone gone silent on the foreground counts as closed (`phoneSilent`, T4028).
          return { id, self: id === this.o.computer, presence: peer?.presence ?? null, visibleLast: read.lastByComputer[id] ?? -1, phoneSilent: !!peer && phoneSilent(peer, now, this.o.oneDriveRunning()) }
        })
        // No conflict copies in the files its grade reads – the log, the day's and the next day's file, rd.json, the
        // templates and the plan of lectures – until you answer them (spec „Ocena dnia”, A2-03); after 72 h it freezes
        // without waiting, as with the log's copies.
        const readsCopy = [...this.copyConflicts.values()].some(({ canonical: c }) => c === paths.day(day) || c === paths.day(addDays(day, 1)) || c === paths.settings || c.startsWith(`${ID_COLLECTIONS.template}/`) || c.startsWith(`${ID_COLLECTIONS.schedule}/`) || c.startsWith(`${ID_COLLECTIONS.series}/`))
        const decision = freezeDecision({ date: day, now, mayFreeze, openedAt, computers, filesQuiet: read.copies === 0 && !readsCopy && quiet })
        if (!decision.freeze) continue
        const know = { ...read.lastByComputer }
        inputs ??= this.gameInputs(day, today)
        const game = (await inputs)(day)
        const grade = await (this.o.worker ?? inProcess).run({ kind: 'grade', ctx: await this.dayContext(day, read, now), know, game })
        // The file of grades first: a freeze in the log is never left without its line (the line is derived – a second
        // one after a failed log write is harmless, the freeze event is what counts).
        const line = { day, at: now, v: this.rulesVersion, how: decision.how, know, missing: decision.missing, grade }
        // Not while a step of „Zastosuj szablon” changes the days (`planWrite`, D550): the day is frozen with it at the next pass.
        if (stale()) continue
        await this.appendGrade(day, line)
        if (stale()) continue
        this.append({ id: derivedId(day, 'freeze', this.o.computer), day, dom: 'game', k: 'day.freeze', at: now, how: decision.how, know, missing: decision.missing, grade })
        this.frozenDays.add(day)
        out.push(day)
      } catch (e) {
        this.freezeRetry.set(day, now + FREEZE_RETRY_MS)
        problems.push(`zamrażanie ${day}: ${String(e)}`)
      }
    }
    return out
  }

  /**
   * The modules during each day from `from` to today before its first change that day (spec „Moduły”; the day's own
   * changes the engine reads from its log) – one pass back from today: the first change on a later day says what it
   * was, before any the setting now. `tolerant` (the statistics): a day whose log cannot be read stops the pass – the
   * changes of that day and of every day before it are unknown, so the days before it get no answer (the function
   * throws for them: the caller leaves such a day out) instead of failing the whole pass.
   */
  private async moduleStates(from: string, today: string, tolerant = false): Promise<(day: string) => Record<ModuleId, boolean>> {
    const cur = { ...rdFrom(await this.shared(paths.settings)).general.modules }
    const during = new Map<string, Record<ModuleId, boolean>>()
    let unknownBefore: string | null = null
    for (let d = today; d >= from; d = addDays(d, -1)) {
      during.set(d, { ...cur })
      const firsts = new Set<ModuleId>()
      let read: DayRead
      try {
        read = await this.log.readDay(d)
        if (tolerant && !read.complete) throw new Error('log dnia niepełny')
      } catch (e) {
        if (!tolerant) throw e
        unknownBefore = d
        break
      }
      for (const e of read.events.filter(isKnown).sort(compareEvents)) {
        const m = e.k === 'energy.module' ? 'energy' : e.k === 'module.set' && (MODULES as readonly string[]).includes(e.module) ? (e.module as ModuleId) : null
        if (!m || firsts.has(m)) continue
        firsts.add(m)
        const t = e as { on: boolean; was?: boolean }
        cur[m] = t.was ?? !t.on
      }
    }
    return (day) => {
      if (unknownBefore != null && day < unknownBefore) throw new Error(`moduły dnia ${day} nieznane – log dnia ${unknownBefore} nieczytelny`)
      return during.get(day) ?? cur
    }
  }

  /**
   * What the days from `from` to today need for their place in the game besides their logs (spec „Statusy dni i passa”,
   * „Moduły”): the first day with the game, the wizard's day, the game and energy modules during each day.
   */
  private async gameInputs(from: string, today: string): Promise<(day: string) => GameDayInput> {
    const states = await this.moduleStates(from, today)
    const wizardDay = await this.firstLogDay()
    // As the folder holds it: grades are shared, and a read that fails stops them (never „no game”).
    const gameFrom = await this.gameDay(true)
    return (day) => {
      const s = states(day)
      return { from: gameFrom, wizardDay, gameOn: s.game, energyOn: s.energy, projectsOn: s.projects, requestsOn: s.requests }
    }
  }

  /**
   * Days counted as their grades count them, by the helper process (the „Strona B”, the calibration): a frozen day up to
   * the events its freeze names, with the modules its grade keeps; one not frozen yet with all its events and the
   * modules of one pass back from today (made at the first such day – call in the order of dates). Null: no record.
   */
  private summaries(today: string, at: number): (day: string) => Promise<{ summary: DaySummary; frozen: boolean } | null> {
    let states: Promise<(day: string) => Record<ModuleId, boolean>> | null = null
    let graded: Promise<Map<string, GradeLine>> | null = null
    return async (day) => {
      const read = await this.log.readDay(day)
      if (!read.events.length) return null
      const frozen = foldFacts(gridOf(day), read.events).frozen
      graded ??= this.gradeIndex().then((x) => x.lines)
      let modules = storedModules(frozen?.grade) ?? storedModules((await graded).get(day)?.grade)
      if (!modules) {
        const s = (await (states ??= this.moduleStates(day, today)))(day)
        modules = { energy: s.energy, projects: s.projects, requests: s.requests }
      }
      const summary = await (this.o.worker ?? inProcess).run({ kind: 'summary', ctx: await this.dayContext(day, read, at), know: frozen?.know ?? lastEventsOf(read.events), modules })
      return { summary, frozen: frozen != null }
    }
  }

  /**
   * The „Strona B tygodnia” of the week before today's (spec: on Monday, the week that ended): its days and the week
   * before them, each counted as its grade counts it; preliminary until its Sunday is frozen. A day without your
   * presence is not measured.
   */
  async sideB(at = this.clock.now()): Promise<SideB> {
    const today = logicalDayOf(at)
    const week = addDays(weekOf(today), -7)
    const sunday = addDays(week, 6)
    const summaryOf = this.summaries(today, at)
    const measures: DayMeasure[] = []
    let sundayFrozen = false
    for (let d = addDays(week, -7); d <= sunday; d = addDays(d, 1)) {
      const s = await summaryOf(d)
      if (d === sunday) sundayFrozen = s?.frozen ?? false
      if (s?.summary.measure) measures.push(s.summary.measure)
    }
    return sideBOf(week, measures, sundayFrozen)
  }

  /**
   * The statistics of the frozen days of a period before today (D358): each day counted as its grade counts it, by the
   * helper process, once per change of what it is made of; days not frozen yet are not in it – only confirmed data. A
   * frozen day whose own records cannot be read now (its log, its files, a later day's log its modules need), or whose
   * data the engine fails on, is left out and counted („nieczytelne”); a failure that is not one day's (the settings, the
   * helper process dying or hanging, the files of grades) fails the whole count. The
   * same period asked again while it is being counted shares the count.
   */
  stats(period: StatsPeriod, at = this.clock.now()): Promise<StatsResult> {
    const run = this.statsRuns.get(period)
    if (run) return run
    const started = this.statsOnce(period, at).finally(() => this.statsRuns.delete(period))
    this.statsRuns.set(period, started)
    return started
  }

  private async statsOnce(period: StatsPeriod, at: number): Promise<StatsResult> {
    const today = logicalDayOf(at)
    const from = periodFrom(period, today)
    const lines = [...(await this.gradeIndex()).lines.values()].filter((l) => l.day < today && (from == null || l.day >= from)).sort((a, b) => (a.day < b.day ? -1 : 1))
    const inp = await this.inputs()
    // A grade from before the modules: the modules of the day from one pass back from today, made at the first such day.
    let states: Promise<(day: string) => Record<ModuleId, boolean>> | null = null
    const days: DayStats[] = []
    let unreadable = 0
    for (const line of lines) {
      let read: DayRead
      let dayFile: DayFile | null
      let nextFile: DayFile | null
      try {
        read = await this.log.readDay(line.day)
        if (!read.complete || !read.events.length) {
          unreadable++
          continue
        }
        dayFile = await this.dayFile(line.day)
        nextFile = await this.dayFile(addDays(line.day, 1))
      } catch {
        unreadable++
        continue
      }
      let modules = storedModules(line.grade)
      if (!modules) {
        const lookup = await (states ??= this.moduleStates(line.day, today, true))
        try {
          const s = lookup(line.day)
          modules = { energy: s.energy, projects: s.projects, requests: s.requests }
        } catch {
          // A later day's log cannot be read: the modules of this day are not known – it is left out (counted).
          unreadable++
          continue
        }
      }
      // The key first: a day counted before is not built (its context) again.
      const key = JSON.stringify([read.lastByComputer, read.events.length, read.copies, this.contextSig(line.day), line.v, line.know, modules, line.grade.boundary, line.grade.free])
      const was = this.statsMemo.get(line.day)
      if (was?.key === key) {
        days.push(was.stats)
        continue
      }
      const ctx = dayContextOf(inp, { date: line.day, events: read.events, dayFile, nextFile }, this.o.holidays, at)
      const stats = await (this.o.worker ?? inProcess).run({ kind: 'stats', ctx, know: line.know, modules, grade: line.grade })
      if ('error' in stats) {
        // The engine failed on this day's data (not the process): the day is left out, the period still counts.
        this.o.log?.('warn', `statystyki: dzień ${line.day} pominięty – błąd silnika (${stats.error})`)
        unreadable++
        continue
      }
      this.statsMemo.set(line.day, { key, stats })
      days.push(stats)
    }
    return statsOf(period, days, unreadable)
  }

  /**
   * „Długość z historii” (N6, D569, D625, T2905–T2906): the minutes the blocks finished on the last 90 days before today really ran, by
   * subcategory (`blockDurations` – the whole log of each day, frozen or not, no engine of the day: the main process folds it; with the plan of a
   * day that holds a block put in after the fact, T6667), with the folder it is of (T2931). A day whose log cannot be read now is counted (`unreadable`) – with its blocks as counted before, if it
   * was (T2930); a day is folded again only when its log changed (its computers' last numbers, its events, its conflict copies) or that plan did. The same ask while one is counted for the same logical day shares it; another day's is its own (T2914).
   */
  durationHistory(at = this.clock.now()): Promise<DurationHistory> {
    const day = logicalDayOf(at)
    if (this.durationRun?.day === day) return this.durationRun.run
    const run = this.durationHistoryOnce(at).finally(() => {
      if (this.durationRun?.run === run) this.durationRun = null
    })
    this.durationRun = { day, run }
    return run
  }

  private async durationHistoryOnce(at: number): Promise<DurationHistory> {
    const today = logicalDayOf(at)
    const from = addDays(today, -DURATION_HISTORY_DAYS)
    const to = addDays(today, -1)
    const days: DurationSample[][] = []
    let read = 0
    let unreadable = 0
    let missing = 0
    let inp: Inputs | undefined
    const looked = new Set<string>()
    for (let day = from; day <= to; day = addDays(day, 1)) {
      looked.add(day)
      const was = this.durationMemo.get(day)
      let log: DayRead | null
      let plan: ReadonlyArray<Pick<PlanBlock, 'id' | 'categoryId'>> = []
      try {
        log = await this.log.readDay(day)
      } catch {
        log = null
      }
      // T6667: what a block put in after the fact was, the day's plan says – read only for a day with one; not readable now – as its start wrote it.
      if (log?.complete && holdsAdded(log.events)) {
        try {
          plan = (await this.ownContext(day, log, at, (inp ??= await this.inputs(true)))).plan
        } catch {
          /* the next ask reads it */
        }
      }
      if (!log?.complete) {
        // Not readable now (T2930): counted so, but a day counted before keeps its blocks – a moment of OneDrive loses none of them;
        // one never counted is missing (T2936).
        unreadable++
        if (was) days.push(was.samples)
        else missing++
        continue
      }
      read++
      const key = JSON.stringify([log.lastByComputer, log.events.length, log.copies, plan.map((b) => [b.id, b.categoryId])])
      if (was?.key === key) {
        days.push(was.samples)
        continue
      }
      const samples = blockDurations(day, log.events, plan)
      this.durationMemo.set(day, { key, samples })
      days.push(samples)
    }
    // The days that left the window are not kept – only by the count of the latest day asked (an older one ending later would throw
    // out the newer window's day, T2939).
    if (this.durationRun?.day === today) for (const day of this.durationMemo.keys()) if (!looked.has(day)) this.durationMemo.delete(day)
    return { ...durationHistoryOf(from, to, days, { read, unreadable, missing }), folder: this.o.dataDir }
  }

  /**
   * Days of the horizon (D356: the week, the month's goals; T553) as this computer sees them – your queued edits
   * included – each counted by the helper process (`horizonDay`): a day gone by as its grade counts it (a frozen one up
   * to the events its freeze named), today live, a day to come from its plan. rd.json or the list of templates not
   * readable now (OneDrive still bringing them): every day unknown – never a refusal of the week or of the progress.
   */
  private async horizonDays(dates: readonly string[], at: number, energy = false, costs = energy): Promise<HorizonDay[]> {
    const today = logicalDayOf(at)
    const inp = await this.inputs(true).catch(() => null)
    // The curves (D417): the energy module as the settings have it now (your queued change too) – for today and the days to
    // come; a day gone by tells its own from its grade and its log (`horizonDay`, T950) – nothing read for it here.
    const moduleOn = energy && inp ? rdFrom(await this.recordView(paths.settings).catch(() => undefined)).general.modules.energy : true
    const out: HorizonDay[] = []
    for (const date of dates) out.push(inp ? await this.horizonDay(date, today, at, inp, energy, costs, moduleOn) : unknownDay(date, whenOf(date, today)))
    // The days asked last stay remembered (`HORIZON_MEMO_DAYS`: the month of „Kalendarz”, the goals, the week and the days shown).
    for (const d of this.horizonMemo.keys()) if (this.horizonMemo.size > HORIZON_MEMO_DAYS) this.horizonMemo.delete(d)
    return out
  }

  /**
   * One day of the horizon: first the key of what it is made of – its log, its file and the next one's (each only looked
   * at), for a day the leader made (its snapshot in the log) the next wake instead of every record – then counted again
   * only on a change, once for every ask at the same time; a count begun earlier never writes over the result of one
   * begun later (the day changed meanwhile). Its log or file not readable now, or its count failed (the helper process
   * timed out or started again): this day unknown – said in the log, by its date and the kind of the error – the others
   * go on.
   */
  private async horizonDay(date: string, today: string, at: number, inp: Inputs, curve: boolean, costs: boolean, moduleOn: boolean): Promise<HorizonDay> {
    const when = whenOf(date, today)
    const next = addDays(date, 1)
    // What the curve is counted with (T914, T966): none, or with the module of the day – a day gone by its own (T950), today
    // and a day to come the module now. A count serves an ask when it is of the same day and has the curve asked for: one
    // without a curve (the goals, „Agenda”) is served by any; one with it (the week, „3 dni”, the month – N21, T2601) only by a count with the same.
    // The cost on the tiles (T2608): the week and „3 dni” ask for it, the month does not – a count with it serves the month, one without
    // it never the week.
    // D641, D642: today's strip of a column (the tiles asked – the week, „3 dni”) assumes the plan's blocks not begun and draws their tiles at their
    // plan's place ('plan'); the month (its dot, its bars) never takes such a count; „Agenda” and the goals (no curve) take it with every tile where
    // the forecast puts it (`forecastTiles`). Today's 'plan' count is remembered in a place of its own (`date|plan`), beside the day's other one: the
    // week and the month asked in the same minute do not push each other out. A day to come – one count (its slot `date`) for the week, „3 dni” and
    // the month: its blocks planned in the background are in the day's energy (D652), nothing of it is before now.
    const want: CurveKey = !curve ? null : when === 'past' ? 'own' : !moduleOn ? 'off' : when === 'today' && costs ? 'plan' : 'on'
    const wantCosts = want != null && costs
    const serves = (e: { curve: CurveKey; costs: boolean }) => want == null || (e.curve === want && (e.costs || !wantCosts))
    const planSlot = `${date}|plan`
    const slot = want === 'plan' ? planSlot : date
    /** Where a count with the curve `c` is remembered. */
    const slotOf = (c: CurveKey) => (c === 'plan' ? planSlot : date)
    try {
      const read = await this.log.readDay(date)
      const dayFile = await this.dayFile(date, true)
      const nextFile = await this.dayFile(next, true)
      const made = daySnapshotOf(read.events) != null
      // A day made (its snapshot in the log) is counted from its files and the routines' costs (D512 – not in the snapshot).
      const records = made ? [this.recordSig(paths.day(date)), this.recordSig(paths.day(next)), nextWakeForBedtime(null, nextFile, inp.changes, next), this.routinesSig()] : this.contextSig(date)
      const key = JSON.stringify([when === 'today' ? Math.floor(at / 60_000) : when === 'future' ? today : null, read.lastByComputer, read.events.length, read.copies, records, this.queue.pending.length])
      // Without a curve: the day's own count, else today's count of the strip.
      const memo = (at: string) => {
        const e = this.horizonMemo.get(at)
        return e?.key === key && serves(e) ? e : undefined
      }
      const was = memo(slot) ?? (want == null ? memo(planSlot) : undefined)
      let day: HorizonDay
      let seq: number
      let counted: CurveKey
      let countedCosts: boolean
      if (was?.key === key && serves(was)) ({ day, seq, curve: counted, costs: countedCosts } = was)
      else {
        const running = (at: string) => {
          const j = this.horizonRuns.get(at)
          return j?.key === key && serves(j) ? j : undefined
        }
        let job = running(slot) ?? (want == null ? running(planSlot) : undefined)
        if (!job) {
          const run = (async () => {
            const ctx = dayContextOf(inp, { date, events: read.events, dayFile, nextFile }, this.o.holidays, at)
            const frozen = when === 'past' ? foldFacts(gridOf(date), read.events).frozen : null
            return (this.o.worker ?? inProcess).run({ kind: 'horizon', ctx, when, frozen: frozen ? { know: frozen.know, grade: frozen.grade } : null, curve, costs: wantCosts, moduleOn, assumePlan: want === 'plan' })
          })()
          const mine = { key, curve: want, costs: wantCosts, run, seq: ++this.horizonSeq }
          job = mine
          this.horizonRuns.set(slot, mine)
          void run.then(
            () => this.horizonRuns.get(slot) === mine && this.horizonRuns.delete(slot),
            () => this.horizonRuns.get(slot) === mine && this.horizonRuns.delete(slot)
          )
        }
        day = await job.run
        seq = job.seq
        counted = job.curve
        countedCosts = job.costs
      }
      // Remembered (the last asked at the end) – unless a count begun later has written the day already, or the same day is
      // remembered with more (a count without the curve never takes the place of one with it, nor one without the tiles' costs
      // the place of one with them – T2608).
      const into = slotOf(counted)
      const now = this.horizonMemo.get(into)
      const richer = now != null && now.key === key && ((now.curve != null && counted == null) || (now.curve === counted && now.costs && !countedCosts))
      if (!now || (now.seq <= seq && !richer)) {
        this.horizonMemo.delete(into)
        this.horizonMemo.set(into, { key, day, seq, curve: counted, costs: countedCosts })
      } else if (richer) {
        this.horizonMemo.delete(into)
        this.horizonMemo.set(into, now)
      }
      // D642: a count of the strip given to an ask without its curve – every tile where the forecast puts it.
      const shown = counted === 'plan' && want !== 'plan' ? forecastTiles(day) : day
      return read.complete ? shown : { ...shown, read: 'partial' }
    } catch (e) {
      const code = (e as { code?: unknown } | null)?.code
      const kind = `${(e as object | null)?.constructor?.name ?? typeof e}${typeof code === 'string' ? ` ${code}` : ''}`
      this.o.log?.('warn', `tydzień i cele: dzień ${date} nieznany (${kind})`)
      return unknownDay(date, when)
    }
  }

  /** The week of `date` (D356): its seven days from Monday, as this computer sees them. */
  async weekView(date: string, at = this.clock.now()): Promise<WeekView> {
    const week = weekStart(date)
    return weekViewOf(week, logicalDayOf(at), await this.horizonDays(weekDates(week), at, true))
  }

  /** Days of the horizon on one axis (D417 „3 dni”, D418 „Agenda”): each as the week counts it, in the order asked. */
  async daysView(dates: readonly string[], at = this.clock.now(), energy = true): Promise<DaysView> {
    return daysViewOf(dates, logicalDayOf(at), await this.horizonDays(dates, at, energy))
  }

  /**
   * The month shown in „Kalendarz” (D418): each of its days as the week counts it, given as its blocks (D429), its load of
   * work against the budget and the energy of its weakest pool (N21, `monthDayOf`) – the cell's bars and „+N” the window lays with
   * the all-day events (`monthCell`). The days are counted with their curves, as the columns of „Tydzień” – but without the cost on
   * the tiles, which the month never shows (a count of the week serves the month, not the other way – T2601, T2608); only the summary
   * of each curve leaves the main process (`MonthDay.energy`), never the curve itself.
   */
  async monthView(month: string, at = this.clock.now()): Promise<MonthView> {
    const days = await this.horizonDays(monthDates(month), at, true, false)
    return { month, today: logicalDayOf(at), days: days.map(monthDayOf) }
  }

  /**
   * A month's goals (D356) as this computer sees rd.json, the month before's (to take over), and the progress: the days
   * from its first to today, each as the week counts it, preliminary from the ritual's first day (D320). rd.json not
   * readable now – no goals (the progress still counts).
   */
  async goalsView(month: string, at = this.clock.now()): Promise<GoalsView> {
    const all = rdFrom(await this.recordView(paths.settings).catch(() => undefined)).goals
    const goals = all[month] ?? NO_GOALS
    const days = await this.horizonDays(goalsDates(month, logicalDayOf(at)), at)
    return { month, goals, previous: all[previousMonth(month)] ?? null, progress: goalsProgress(month, goals, days, await this.ritualDay()) }
  }

  /**
   * A change of a month's goals (D356, T552) – the numbers, the morning's step skipped – as fields of rd.json through the
   * queue, one change at a time, each made from rd.json as this computer sees it in its turn (only what differs; nothing –
   * []). No rd.json yet: it is made, as every change of the settings makes it (`trySaveRd`: `schema` and the changed
   * fields; one that came meanwhile is never written over – the change is refused). rd.json not readable now (never read
   * in this run): refused with why – nothing waits, the window says „Nie zapisano”.
   */
  setGoals(month: string, patch: GoalsPatch): Promise<Outcome[]> {
    const run = this.goalsTurn.then(async () => {
      let raw: Record<string, unknown> | undefined
      try {
        raw = await this.recordView(paths.settings)
      } catch {
        throw new Error('plik ustawień (rd.json) jest teraz nieczytelny – cele nie zostały zapisane, spróbuj za chwilę')
      }
      const edits = goalsEdits(raw ?? {}, month, patch)
      if (!edits.length) return []
      if (raw) return this.edit([{ rel: paths.settings, edits }])
      let goals: unknown = {}
      for (const x of edits) goals = setAt(goals, x.path.slice(1), x.value)
      return this.edit([{ rel: paths.settings, create: true, edits: [{ path: ['schema'], base: undefined, value: RD_SCHEMA }, { path: ['goals'], base: undefined, value: goals }] }])
    })
    this.goalsTurn = run.catch(() => undefined)
    return run
  }

  /**
   * Every day's close and type (the calibration period): frozen days from their grades, the days the leader will still
   * freeze (from the ritual's first day, within its look back) from their logs; without the ritual – none closed.
   */
  private async calibrationDays(today: string): Promise<CalibrationDay[]> {
    const graded = (await this.gradeIndex()).lines
    const out: CalibrationDay[] = []
    for (const [date, line] of graded) {
      const closed = (CLOSE_HOWS as readonly unknown[]).includes(line.grade.closed) ? (line.grade.closed as CloseHow) : null
      out.push({ date, closed, dayType: typeof line.grade.dayType === 'string' ? line.grade.dayType : 'zwykly' })
    }
    const ritualFrom = await this.ritualDay()
    if (ritualFrom == null) return out
    for (let i = FREEZE_LOOKBACK_DAYS; i >= 0; i--) {
      const date = addDays(today, -i)
      if (date < ritualFrom || graded.has(date)) continue
      const read = await this.log.readDay(date)
      if (!read.events.length) continue
      const f = foldFacts(gridOf(date), read.events)
      out.push({ date, closed: f.closed?.how ?? null, dayType: f.snapshots.at(-1)?.dayType ?? daySnapshotOf(read.events)?.dayType ?? 'zwykly' })
    }
    return out
  }

  /**
   * The calibration now (spec „Kalibracja”): its period and – once there is one – the proposals of its review from the
   * period's qualifying days, each counted as its grade counts it: time for the templates as in force today, costs
   * against the settings of today. `o.felt` (1.46.0, „Pokaż na skali”, D734 p. 2, T3565–T3567): also `feltCosts` – what each event actually cost by
   * the check-ins (`feltCosts`), from the qualifying days of the last 28 (`feltDays`; while the period runs – its days, counted once); not asked – the
   * answer as before it (no field, no other day counted).
   */
  async calibration(at = this.clock.now(), o: { felt?: boolean } = {}): Promise<{ period: CalibrationPeriod | null; time: TimeProposal[]; costs: CostProposal[]; felt: FeltCounts; feltCosts?: Record<string, FeltEstimate> }> {
    const today = logicalDayOf(at)
    const all = await this.calibrationDays(today)
    const period = calibrationPeriod(all, today)
    if (!period) return { period, time: [], costs: [], felt: {}, ...(o.felt ? { feltCosts: {} } : {}) }
    const summaryOf = this.summaries(today, at)
    const samples: TimeSample[] = []
    const evidence: CostEvidence[] = []
    const felts: DaySummary[] = []
    for (const d of period.days) {
      const s = await summaryOf(d)
      if (!s) continue
      samples.push(...s.summary.samples)
      if (s.summary.costs) evidence.push(s.summary.costs)
      felts.push(s.summary)
    }
    // The felt cost (spec „dodatkowe źródło” beside the signals): each category's of the day as its grade counts it – composed of its
    // blocks' ratings by minutes, the day's answer for the rest, an answer of the ritual before 1.52 kept (D908, D909, T5001); a day only the
    // close's default „jak zwykle” gave – half (D932, D934, `feltCountsOf`).
    const felt: FeltCounts = feltCountsOf(felts)
    // The proposals go against the values the window changes – its own view, with your edits still in the queue.
    const inp = await this.inputs(true)
    const settings = settingsOn(inp.changes, today, at)
    // D1129: the lengths „zwykle trwa …” says are the review's too, and one set since the measuring began is not proposed again.
    const rd = samples.length ? rdFrom(await this.recordView(paths.settings)) : null
    const rules = rd && hintRulesOf(rd.general)
    const history = rules && (await this.durationHistory(at).catch(() => null))
    const usual = (category: string, minutes: number) => durationHint(blockSamples(history, category), minutes, rules)?.minutes ?? null
    const approved = (category: string) => rd?.calibrationReview.applied.includes(proposalKey('time', category)) === true
    const out = { period, time: timeProposals(samples, inp.templates, today, { since: period.from, usual, approved }), costs: costProposals(evidence, settings), felt }
    if (!o.felt) return out
    // T3566: the days of the felt costs – while the period runs, its own (counted above, once); after it, the recent qualifying ones.
    const days = feltDays(all, today)
    const same = days.length === period.days.length && days.every((d, i) => d === period.days[i])
    let ofFelt = evidence
    if (!same) {
      ofFelt = []
      const feltOf = this.summaries(today, at)
      for (const d of days) {
        const s = await feltOf(d)
        if (s?.summary.costs) ofFelt.push(s.summary.costs)
      }
    }
    return { ...out, feltCosts: feltCosts(ofFelt, settings) }
  }

  /**
   * In the calibration period now (reactions of energy only inform, without variants): counted at most every 10 min and
   * at the change of the day – the period moves by whole days. Files that cannot be read now never stop the bar: the
   * last answer stays (none yet – not in the period) and the count is tried again in a minute.
   */
  async calibrating(at = this.clock.now()): Promise<boolean> {
    const today = logicalDayOf(at)
    const c = this.calibrationNow
    if (c && c.day === today && at - c.at < c.retryMs) return c.on
    try {
      const on = inCalibration(calibrationPeriod(await this.calibrationDays(today), today))
      this.calibrationNow = { day: today, at, on, retryMs: CALIBRATION_RECHECK_MS }
      return on
    } catch {
      const on = c?.on ?? false
      this.calibrationNow = { day: today, at, on, retryMs: 60_000 }
      return on
    }
  }

  /**
   * The first day with a log in the folder: the day of the first computer's wizard (outside the game). Looked for every
   * time – OneDrive may still be bringing older days to a computer that just joined.
   */
  private async firstLogDay(): Promise<string | null> {
    const root = join(this.o.dataDir, 'log')
    const years = (await this.o.fs.list(root)).filter((e) => e.dir && /^\d{4}$/.test(e.name)).map((e) => e.name).sort()
    for (const y of years) {
      const days = (await this.o.fs.list(join(root, y))).filter((e) => e.dir && isIsoDate(e.name)).map((e) => e.name).sort()
      if (days.length) return days[0]!
    }
    return null
  }

  /**
   * The game now (spec „Statusy dni i passa”, „Progresja”): the streak and the notes from the grades of frozen days (the
   * files of grades, derived from the logs), the days the leader will still freeze counted as they would freeze now and
   * today's notes so far – both „w toku”. Null without the game (before the version with its screens, T492) or without
   * freezing (no ritual yet: no day would ever get its grade).
   */
  async gameState(at = this.clock.now()): Promise<GameView | null> {
    const ritualFrom = await this.ritualDay()
    const gameFrom = await this.gameDay()
    if (gameFrom == null || ritualFrom == null) return null
    const today = logicalDayOf(at)
    const graded = await this.gradeIndex()
    // The frozen days of the files of grades: made again only when a file changed (T501).
    const frozenKey = `${graded.sig}|${gameFrom}|${today}`
    if (this.frozenGameDays?.key !== frozenKey) {
      const list: GameDay[] = []
      for (const [date, line] of graded.lines) if (date >= gameFrom && date < today) list.push({ date, ...storedGame(line.grade), frozen: true, regenWays: storedWays(line.grade) })
      this.frozenGameDays = { key: frozenKey, days: list }
    }
    // Not frozen yet: only days the leader will still freeze (from the ritual's first day, within its look back).
    const from = gameFrom > ritualFrom ? gameFrom : ritualFrom
    const later: GameDay[] = []
    const open: Array<{ date: string; read: DayRead }> = []
    for (let i = FREEZE_LOOKBACK_DAYS; i >= 0; i--) {
      const date = addDays(today, -i)
      if (date < from || graded.lines.has(date)) continue
      const read = await this.log.readDay(date)
      const frozen = foldFacts(gridOf(date), read.events).frozen
      if (frozen) later.push({ date, ...storedGame(frozen.grade), frozen: true, regenWays: storedWays(frozen.grade) })
      else if (read.events.length) open.push({ date, read })
    }
    const inputs = open.length ? await this.gameInputs(open[0]!.date, today) : null
    // The records the days are made from, read once (by stats, through the cache): their signatures below.
    if (open.length) await this.inputs()
    const openNow = new Map<string, { key: string; day: GameDay }>()
    for (const { date, read } of open) {
      await this.dayFile(date)
      await this.dayFile(addDays(date, 1))
      const game = inputs!(date)
      // Counted again only when the day's log, its records or the game's inputs changed – today also every minute (its
      // notes so far grow with the time).
      const key = JSON.stringify([date < today ? null : Math.floor(at / 60_000), read.lastByComputer, read.events.length, read.copies, this.contextSig(date), game])
      const was = this.openGameDays.get(date)
      let day = was?.key === key ? was.day : null
      if (!day) {
        const ctx = await this.dayContext(date, read, at)
        if (date < today) {
          const grade = await (this.o.worker ?? inProcess).run({ kind: 'grade', ctx, know: lastEventsOf(read.events), game })
          day = { date, status: grade.game.status, notes: notesSum(grade.game.notes), frozen: false, regenWays: grade.regenWays }
        } else {
          const state = computeDay(ctx)
          const g = dayGame({ ctx, state, energy: computeEnergy(ctx, state, { moduleOn: game.energyOn }), free: isFreeDay(state, ctx.events), game, over: false })
          day = { date, status: null, notes: notesSum(g.notes), frozen: false, regenWays: regenWaysOf(state) }
        }
      }
      openNow.set(date, { key, day })
      later.push(day)
    }
    // Only the days still open stay remembered.
    this.openGameDays = openNow
    // Once unlocked, an item stays (spec): this computer remembers what its room had.
    const kept = this.roomKept()
    const keyOf = (room: Iterable<string>) => JSON.stringify([frozenKey, later, [...room].sort()])
    if (this.gameMemo?.key === keyOf(kept)) return this.gameMemo.view
    const view = gameView([...this.frozenGameDays.days, ...later], today, ROOM_ITEMS, kept)
    const fresh = view.room.unlocked.filter((x) => !kept.has(x.id)).map((x) => x.id)
    if (fresh.length) {
      await mkdir(this.o.stateDir, { recursive: true })
      await writeFileAtomic(join(this.o.stateDir, ROOM_FILE), JSON.stringify({ unlocked: [...kept, ...fresh] }))
    }
    // The items just remembered were unlocked by the notes already: the same view with them kept.
    this.gameMemo = { key: keyOf([...kept, ...fresh]), view }
    return view
  }

  /**
   * What a day's context is made of in the folder – the settings, the templates, the plan of lectures, the day's file and
   * the next one's – by size and time of modification as last read, and the routines' costs (D512) (call after reading them:
   * `inputs`, `dayFile`): a day is counted again only when one of them changed (T501).
   */
  private contextSig(date: string): string {
    const of = (rel: string) => this.recordSig(rel)
    const dir = (d: string) => (this.listed.get(d) ?? []).map((n) => `${n}=${of(`${d}/${n}`)}`).join(',')
    return [of(paths.settings), dir(ID_COLLECTIONS.template), dir(ID_COLLECTIONS.schedule), dir(ID_COLLECTIONS.series), this.routinesSig(), this.seriesSig, of(paths.day(date)), of(paths.day(addDays(date, 1)))].join('|')
  }

  /**
   * The routines' costs as their files were last listed and read (D512, T1374): what a day counts of them – a change of a routine's steps
   * or name counts no day again; a file listed and never read is a routine not known (its id).
   */
  private routinesSig(): string {
    const d = ID_COLLECTIONS.routine
    const routines: Routine[] = []
    const unknown: string[] = []
    for (const n of this.listed.get(d) ?? []) {
      const rel = `${d}/${n}`
      const k = classify(rel)
      if (!k || k.conflict) continue
      const c = this.cache.get(rel)
      const r = c ? routineFrom(c.value) : null
      if (r) routines.push(r)
      else if (!c && !this.absent.has(rel)) unknown.push(rel)
    }
    // D648: and which of them count in no energy while their blocks are not begun in the background; D711: their „Regeneracja po bloku”.
    return JSON.stringify([routineCostsOf(routines), unknown, routines.filter((r) => r.noEnergy === true).map((r) => r.id), routinesRegenAfterOf(routines)])
  }

  /** A record as last read: by size and time of modification ('-': not read, or not there). */
  private recordSig(rel: string): string {
    const c = this.cache.get(rel)
    return c ? `${c.size}:${c.mtimeMs}` : '-'
  }

  /**
   * The full-screen celebrations not shown on this computer yet (spec „raz”, T510): the memory of shown ones is in its
   * state folder, like the room. Without one (the first time, a computer that just joined) the celebrations of days
   * before yesterday count as shown – no series of old news.
   */
  async celebrationsDue(view: GameView, today: string): Promise<Celebration[]> {
    let shown: string[] | null
    try {
      shown = this.stateList(CELEBRATED_FILE, 'shown')
    } catch {
      // Unreadable now (held, damaged): nothing to celebrate rather than every celebration again.
      return []
    }
    if (shown == null) {
      shown = view.celebrations.filter((c) => c.date < addDays(today, -1)).map((c) => c.key)
      await this.markCelebrated(shown)
    }
    const seen = new Set(shown)
    return view.celebrations.filter((c) => !seen.has(c.key))
  }

  /** Celebrations shown in the main window: never again on this computer. One write at a time; an unreadable file is never written over. */
  markCelebrated(keys: readonly string[]): Promise<void> {
    const run = this.celebratedWrites.then(async () => {
      const shown = this.stateList(CELEBRATED_FILE, 'shown') ?? []
      if (keys.every((k) => shown.includes(k))) return
      await mkdir(this.o.stateDir, { recursive: true })
      await writeFileAtomic(join(this.o.stateDir, CELEBRATED_FILE), JSON.stringify({ shown: [...new Set([...shown, ...keys])] }))
    })
    this.celebratedWrites = run.catch(() => undefined)
    return run
  }

  private celebratedWrites: Promise<void> = Promise.resolve()

  /** The room's items this computer has seen unlocked (its state folder); unreadable now – rejects, never „none” (it would be written over). */
  private roomKept(): Set<string> {
    return new Set(this.stateList(ROOM_FILE, 'unlocked') ?? [])
  }

  /**
   * A list of strings in a JSON file of the state folder (the room, the celebrations shown): null – no such file (the
   * first time); a file that cannot be read or parsed rejects – never taken for an empty list.
   */
  private stateList(file: string, key: string): string[] | null {
    let text: string
    try {
      text = readFileSync(join(this.o.stateDir, file), 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw e
    }
    const v = JSON.parse(text) as Record<string, unknown>
    const list = v?.[key]
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  }

  /**
   * The grades of frozen days from every computer's file of grades (also conflict copies): of two, the better (spec) –
   * with the signature of the files, merged again only when a file changed (T501).
   */
  private async gradeIndex(): Promise<{ sig: string; lines: Map<string, GradeLine> }> {
    const files: Array<{ sig: string; lines: GradeLine[] }> = []
    const root = join(this.o.dataDir, 'grades')
    for (const y of await this.o.fs.list(root)) {
      if (!y.dir) continue
      for (const f of await this.o.fs.list(join(root, y.name))) {
        const rel = `grades/${y.name}/${f.name}`
        const c = classify(rel)
        if (f.dir || c?.kind !== 'grades' || !c.computer) continue
        files.push(await this.gradeFile(rel, c.computer))
      }
    }
    const sig = files.map((f) => f.sig).join('|')
    if (this.gradedMemo?.sig === sig) return this.gradedMemo
    const lines = new Map<string, GradeLine>()
    for (const f of files) {
      for (const line of f.lines) {
        const was = lines.get(line.day)
        if (!was || betterFreeze(line, was)) lines.set(line.day, line)
      }
    }
    this.gradedMemo = { sig, lines }
    return this.gradedMemo
  }

  /** A file of grades through the cache: read again only when its size or time of modification differs. */
  private async gradeFile(rel: string, computer: string): Promise<{ sig: string; lines: GradeLine[] }> {
    const abs = join(this.o.dataDir, rel)
    const st = await this.o.fs.stat(abs)
    if (!st) return { sig: `${rel}:-`, lines: [] }
    const sig = `${rel}:${st.size}:${st.mtimeMs}`
    const old = this.gradeFiles.get(rel)
    if (old && old.size === st.size && old.mtimeMs === st.mtimeMs) return { sig, lines: old.lines }
    const bytes = await this.o.fs.read(abs)
    const lines = (bytes ? bytes.toString('utf8') : '').split('\n').flatMap((t) => {
      const line = t.trim() ? gradeLineFrom(t, computer) : null
      return line ? [line] : []
    })
    this.gradeFiles.set(rel, { size: st.size, mtimeMs: st.mtimeMs, lines })
    return { sig, lines }
  }

  /** A day's files unchanged for a minute since this computer saw them so (spec „nie zmieniają się od 1 min”). */
  private quietFor(day: string, read: DayRead, file: DayFile | null, now: number): boolean {
    const sig = JSON.stringify([read.lastByComputer, read.events.length, file])
    const was = this.dayQuiet.get(day)
    if (!was || was.sig !== sig) {
      this.dayQuiet.set(day, { sig, since: now })
      return false
    }
    return now - was.since >= QUIET_MS
  }

  /**
   * The leader, settled, with rules not older than the newest without a crash among the computers awake (as in the rules
   * of leading: a closed or long-silent computer with newer rules never stops the freezing, spec D163) – of `day`, whose log names the last
   * event of each computer (`wrote`). A PC leading counts a phone only when it wrote events that day (T4033): beside a PC phones have no rules
   * newer for leading (`decideLeader`, T4026), yet an older version never freezes by its old rules a day a newer one wrote to (gra.md).
   */
  private mayFreeze(settled: boolean, now: number, wrote: Readonly<Record<string, number>>): boolean {
    if (!this.leader.iLead || !settled) return false
    const counts = (p: Peer) => this.device === 'phone' || deviceOf(p.presence) === 'pc' || (wrote[p.presence.computer] ?? -1) >= 0
    const awake = this.peers.filter((p) => !countsClosed(p.presence) && now - p.fileSeenAt < SILENT_MS && counts(p))
    const versions = [{ v: this.rulesVersion, crashed: this.ownVersionCrashed }, ...awake.map((p) => ({ v: p.presence.rulesVersion, crashed: p.crashed }))]
    const sane = versions.filter((x) => !x.crashed)
    return this.rulesVersion >= Math.max(...(sane.length ? sane : versions).map((x) => x.v))
  }

  /** The computers that wrote to the folder in the last 7 days (their logs). */
  private async writerIds(today: string): Promise<Set<string>> {
    const ids = new Set<string>()
    for (let i = 0; i <= WRITERS_DAYS; i++) {
      const r = await this.log.readDay(addDays(today, -i)).catch(() => null)
      for (const c of Object.keys(r?.lastByComputer ?? {})) ids.add(c)
    }
    return ids
  }

  /** The leader's automatic actions of one day up to the gate, and the day's next deadline. */
  private async autoTasks(day: string, read: DayRead, ctx: DayContext, state: DayState, now: number, gate: number, hold: ReadonlySet<string>, stale: () => boolean = () => false): Promise<{ written: number; nextAt: number | null }> {
    const activity = await this.activityFor(day, read, now)
    // A step of „Zastosuj szablon” went on meanwhile (`planWrite`): the next pass, with both its plan and its facts.
    if (stale()) return { written: 0, nextAt: nextDeadline(state, now, ctx.events) }
    let written = 0
    // T6074: what this pass saw of ends by the plan still off past their instant (evidence for one switched on later); bookkeeping, not counted.
    for (const m of selfEndSeenMarks({ ctx, state, activity, now, gate: Math.min(gate, now) })) this.append({ ...m, day, dom: 'timer' })
    // A „Przedłuż” waiting on this computer's bar (`hold`, from the pass's start): no chain at the computer ends its block meanwhile (T2861).
    // `present` – the leader writes a regeneration's end itself when you are at it (R1, `regenEndOf`).
    for (const e of autoActions({ ctx, state, activity, now, gate: Math.min(gate, now), hold, present: (z) => this.regenPresent(z) })) {
      // A regeneration's end only live (T3291): a pass that took longer writes none – the next judges the block.
      if (!this.regenLive(e)) continue
      this.append({ ...e, day, dom: 'timer' })
      written++
    }
    return { written, nextAt: nextCheckAt(written, now, nextDeadline(state, now, ctx.events)) }
  }

  /**
   * D1111 (T6535): the check-in „jak zwykle” accepted by itself – the setting and the energy module on, no answer up to the start of the day's first block of
   * work (`acceptCheckinAt`; `till` – the gate: every computer's log is seen up to it), last night not short (`checkinNightKey` – as the card counts it; not
   * readable now: nothing is accepted yet). Not before the start's „Cofnij” is over (`CHECKIN_ACCEPT_HOLD_MS` – a start taken back begins no work); a start taken
   * back later („Zrobione automatycznie”, the ritual) takes the acceptance back with it, whatever the setting now (T6540). Events of derived ids – two leaders write the same.
   */
  private async acceptCheckin(day: string, ctx: DayContext, state: DayState, till: number, now: number): Promise<{ written: number; nextAt: number | null }> {
    const none = { written: 0, nextAt: null }
    const stranded = strandedCheckin(ctx.events, state)
    if (stranded) {
      // Every log seen up to the acceptance: the work it stood on is gone, not late.
      if (till < stranded.t) return none
      this.append({ id: derivedId(day, 'auto', 'revalidate', stranded.id), day, dom: 'energy', k: 'undo', at: now, target: stranded.id, reason: 'no work', autoRule: 'revalidate' })
      return { written: 1, nextAt: null }
    }
    const at = acceptCheckinAt(ctx.events, state)
    if (at == null) return none
    const { general } = rdFrom(await this.recordView(paths.settings))
    if (!general.checkinAuto || !general.modules.energy) return none
    const from = at + CHECKIN_ACCEPT_HOLD_MS
    if (till < from) return { written: 0, nextAt: now < from ? from : null }
    const night = await this.checkinNightKey(day, now)
    if (!night || (await night.count()) != null) return none
    this.append({ ...acceptedCheckinEvent(ctx.events, day, at), dom: 'energy' })
    return { written: 1, nextAt: null }
  }

  /**
   * R1 (D699, D705, T3313, T3347): whether this computer is the one at which you are at a regeneration's zero (ms) – it writes the
   * end itself then:
   * - awake at the zero: its observation began before it, and its heartbeat – the readings of input, every 5 s – runs through it without a gap
   *   over `REGEN_BEAT_GAP_MS` (a sleep nobody announced breaks it; asleep at the zero – nothing, D699, even with its pass within
   *   `REGEN_WRITE_MS`);
   * - an input within `REGEN_PRESENT_MIN` before the zero, after its last sleep (an input before a sleep is no presence after a wake nobody
   *   made, D705): a reading's last input up to the zero, or within `REGEN_ZERO_MS` after it by a reading at the zero (the scheduler's sample
   *   there – an input from a moment before the zero going on after it; idle in whole seconds). An input after that (a click on „Dalej?”, a key
   *   that woke it) never counts.
   * The reading now (`idleSeconds`) is one of them. Judged and kept once a reading at the zero tells it, or `REGEN_SAMPLE_MS` after it – the
   * writer, its bar, its questions and `answer` agree. False while it would write none (not kept): another computer's clock far ahead
   * (`dayAhead`), the folder not there. Never on the phone: it is no presence at the computer (D809).
   */
  regenPresent(zero: number): boolean {
    if (!this.atComputer || this.dayAhead || this.rootGone) return false
    const known = this.presentAt.get(zero)
    if (known != null) return known
    const now = this.clock.now()
    const idle = this.o.idleSeconds?.()
    if (idle != null && now >= zero) this.noteSample(idle, now)
    const rs = this.readings
    const before = rs.filter((r) => r.at <= zero).at(-1)
    const after = rs.find((r) => r.at >= zero)
    const awake = this.observing && this.awakeSince <= zero && before != null && after != null && after.at - before.at <= REGEN_BEAT_GAP_MS
    const lo = zero - REGEN_PRESENT_MIN * 60_000
    const input = rs.some((r) => r.input > this.sleptAt && r.input >= lo && (r.input <= zero || r.at <= zero + REGEN_ZERO_MS))
    const present = awake && input
    if (after != null && this.observing && (after.at - zero <= REGEN_ZERO_MS || now - zero >= REGEN_SAMPLE_MS)) {
      if (this.presentAt.size >= 32) this.presentAt.clear()
      this.presentAt.set(zero, present)
    }
    return present
  }

  /** The zero of a regeneration running in front still to come, today or yesterday (`regenTasks`) – the scheduler samples the input then. */
  private regenSampleAt: number | null = null

  /** A regeneration's end is written only live (T3291, review r1): by the clock now, not the pass's start – later than `REGEN_WRITE_MS` after its zero, none. */
  private regenLive(e: AutoEvent): boolean {
    return !(e.k === 'block.end' && e.autoRule === REGEN_PLAN_RULE && this.clock.now() - e.at > REGEN_WRITE_MS)
  }

  /**
   * R1 (D699, D705, T3292): the end of a regeneration at the computer this computer writes as the one at which you are (`regenEndOf` – its own
   * input in the 5 min before the zero, its pass at most `REGEN_WRITE_MS` after it) on a day the leader's pass did not judge now (`led`: this
   * computer leads and wrote its automatic actions – `autoTasks` writes it there): another computer's, or this one unsettled – like a click, it
   * needs no gate nor settling. Today (`today` – the pass's read of it, never listed again), and yesterday while a block of it runs through
   * 04:00. The day is counted only near the zero of a regeneration running in front (`regenZerosOf` – the facts alone, review r1); `nextAt` –
   * the zero still to come (`regenDeadline`, else that estimate): the exact timer of a computer that does not lead.
   */
  private async regenTasks(now: number, today: { day: string; read: DayRead }, led: ReadonlySet<string>, hold: ReadonlySet<string>, stale: () => boolean, problems: string[]): Promise<{ written: number; nextAt: number | null }> {
    let written = 0
    let nextAt: number | null = null
    let sampleAt: number | null = null
    const soon = (at: number) => {
      if (at > now) nextAt = nextAt == null ? at : Math.min(nextAt, at)
    }
    for (const day of [addDays(today.day, -1), today.day]) {
      try {
        const read = day === today.day ? today.read : await this.log.readDay(day)
        if (read.ahead || !read.events.some((e) => e.k === 'block.start')) continue
        const grid = gridOf(day)
        const zeros = regenZerosOf(foldFacts(grid, read.events), grid, daySnapshotOf(read.events), now)
        // The input sampled at the zero (review r4) – also on a day the leader's pass judges.
        for (const z of zeros) if (z != null && z > now) sampleAt = sampleAt == null ? z : Math.min(sampleAt, z)
        if (led.has(day)) continue
        // Far from every zero (a minute's slack each way): no day counted now – the exact timer at the nearest.
        if (!zeros.some((z) => z == null || (now >= z - REGEN_NEAR_MS && now <= z + REGEN_WRITE_MS + REGEN_NEAR_MS))) {
          for (const z of zeros) if (z != null) soon(z)
          continue
        }
        const ctx = await this.dayContext(day, read, now)
        const state = computeDay(ctx)
        const activity = await this.activityFor(day, read, now)
        // A step of „Zastosuj szablon” went on meanwhile (`planWrite`): the next pass (T1923).
        if (stale()) continue
        // Judged by the clock now (T3291): a slow pass past the zero's window writes nothing.
        const e = regenEndOf({ ctx, state, activity, now: this.clock.now(), present: (z) => this.regenPresent(z), hold })
        if (e && this.regenLive(e)) {
          this.append({ ...e, day, dom: 'timer' })
          written++
        }
        const at = regenDeadline(state, ctx.events, now)
        if (at != null) soon(at)
      } catch (e) {
        problems.push(`koniec regeneracji: ${String(e)}`)
      }
    }
    this.regenSampleAt = sampleAt
    return { written, nextAt }
  }

  /**
   * The bar's „Przedłuż” of `block` waits for its second click `ms` long (T2861; 0 – it went: cancelled or confirmed, T2867): the leader's
   * chain at the computer waits for it – on this computer only (a bar of another computer holds nothing: its confirmation is refused
   * as „Już biegnie: …”, D621).
   */
  /** The blocks the bar's waiting „Przedłuż” holds now (T2861; monotonic). */
  private deskHoldsNow(): ReadonlySet<string> {
    const mono = this.o.clock.mono()
    return new Set([...this.deskHolds].filter(([, until]) => until > mono).map(([block]) => block))
  }

  holdDeskChain(block: string | null, ms: number): void {
    const now = this.o.clock.mono()
    for (const [b, until] of this.deskHolds) if (until <= now) this.deskHolds.delete(b)
    if (block && ms > 0) this.deskHolds.set(block, now + ms)
    else if (block) this.deskHolds.delete(block)
  }

  /**
   * Input and use of every computer from the day's 04:00 to now: the day before too (an observation or a gap through
   * 04:00 began there) and, for a day that is over (a block running through 04:00), the days after it up to today –
   * gaps and observations after 04:00 are written to the new day's logs.
   */
  private async activityFor(day: string, read: DayRead, now: number): Promise<ReturnType<typeof activityOf>> {
    const events = [...((await this.log.readDay(addDays(day, -1)).catch(() => null))?.events ?? []), ...read.events]
    const today = logicalDayOf(now)
    for (let d = addDays(day, 1); d <= today; d = addDays(d, 1)) events.push(...((await this.log.readDay(d).catch(() => null))?.events ?? []))
    return activityOf(events, dayStart(day), now, this.atComputer && this.observing ? this.o.computer : null)
  }

  /**
   * The day a click and the bar concern: the one with a block still running in front from before 04:00 – while nothing has begun today (D715: a block
   * begun today is what you do now, and the bar stays on today after it ends; a block left running behind the day before never holds the bar – past its
   * bedtime that day is the night, an empty bar) –, else today; „Koniec” of a request – the day it runs in (one from before 04:00 keeps its day). A
   * block of the day before the app's close interrupted runs no more for the bar either (D345). With what it counted: the day before chosen – its read
   * and its `barDay`, for the caller to take again.
   */
  private async barActiveDay(now: number, request: string | null = null): Promise<{ day: string; read?: DayRead; bar?: BarDayWith; before?: AutoEvent[]; beforeBar?: BarDayWith }> {
    const today = logicalDayOf(now)
    const yesterday = addDays(today, -1)
    const y = await this.log.readDay(yesterday).catch(() => null)
    if (request != null) return { day: y && hasOpenRequest(yesterday, y.events, request) ? yesterday : today }
    if (!y || !hasRunning(yesterday, y.events)) return { day: today }
    const bar = await this.barDay(yesterday, y, now, true)
    const t = timerNow(bar.state)
    // Today by the ends laid over the day before: what is written on today's bar writes them first (`writeOn`).
    return (await this.holdsBefore(t, today)) ? { day: yesterday, read: y, bar } : { day: today, before: bar.laid, beforeBar: bar }
  }

  /**
   * D715: the day before (its timer `t`) holds the bar, its clicks and the hold of sleep – only a block in front there, and only while nothing has begun
   * on `today` (a start, not taken back – review xhigh r4: not „runs now”, so the bar never goes back to the day before once today's block ends). Today's
   * log read only then (a read not whole – a log of another computer not readable now – by what it has, as the leader judges it: D345). Not readable
   * at all now (control high): the last answer known for today (`begunToday`), else „begun” – a read that failed never takes the bar back to the day
   * before.
   */
  private async holdsBefore(t: TimerNow, today: string): Promise<boolean> {
    if (!t.fg) return false
    const read = await this.log.readDay(today).catch(() => null)
    if (read) this.begunToday = { day: today, begun: hasBegun(today, read.events) }
    else if (this.begunToday?.day !== today) return false
    return !this.begunToday.begun
  }

  /** D715 (control high): whether something had begun today by the last whole read of today's log (`holdsBefore`). */
  private begunToday: { day: string; begun: boolean } | null = null

  /**
   * The leader's gate for a day's automatic actions (`check`): the day's own, and for a day before today also today's
   * (input after 04:00 is in today's logs).
   */
  private async gateOf(day: string, read: DayRead, now: number): Promise<number> {
    const today = logicalDayOf(now)
    const own = minuteGate(now, day, this.peers, read.lastByComputer)
    if (day >= today) return own
    const t = await this.log.readDay(today).catch(() => null)
    return Math.min(own, t ? minuteGate(now, today, this.peers, t.lastByComputer) : Number.NEGATIVE_INFINITY)
  }

  /** The day as you see it (your queued edits laid over the files): clicks and answers are judged on it. */
  private async ownContext(date: string, read: DayRead, at: number, inp?: Inputs, dayFile?: DayFile | null): Promise<DayContext> {
    return dayContextOf(inp ?? (await this.inputs(true)), { date, events: read.events, dayFile: dayFile !== undefined ? dayFile : await this.dayFile(date, true), nextFile: await this.dayFile(addDays(date, 1), true) }, this.o.holidays, at)
  }

  /**
   * The day as the bar shows it (`ownContext`) with the ends of blocks the app's close interrupted laid over it (D345):
   * the rule 'shutdown' of the leader (`shutdownActions`, up to the same gate – `gateOf`, the same derived ids), due and
   * not written yet, never written by itself – a computer just started is unsettled for at least 3 min and writes
   * nothing meanwhile (spec „Kilka komputerów”). The bar, its questions, the answers, the clicks and the actions of the
   * day are judged on it, so the block no longer counts and its line „… przerwany zamknięciem aplikacji o …” stands
   * from the start. Whatever writes on it writes `laid` first (`writeOn`): what you clicked stays as the bar showed it.
   * Without a click the leader writes the ends once settled; a log of another computer that comes before that and shows
   * the block running there takes them away – the line goes and the block counts on. Nothing is laid where the leader
   * writes nothing either – a day whose logs are not all readable now or with another computer's clock far ahead, before
   * the first scan of the other computers' presences (the gate) – nor when the leader's same pass starts a fixed block
   * that pauses the interrupted one (its pause comes before the end at the close): the bar waits for the settling then, as
   * in 1.0.1. The activity is counted only while a block runs (`withActivity` – always; `known` – counted already).
   */
  private async barDay(day: string, read: DayRead, at: number, withActivity: true, known?: Activity | null, file?: DayFile | null, shared?: Inputs): Promise<BarDayWith>
  private async barDay(day: string, read: DayRead, at: number, withActivity?: boolean, known?: Activity | null, file?: DayFile | null, shared?: Inputs): Promise<BarDay>
  private async barDay(day: string, read: DayRead, at: number, withActivity = false, known: Activity | null = null, file?: DayFile | null, shared?: Inputs): Promise<BarDay> {
    // `file`: the day's file as the folder holds it (the facts of „Zastosuj” are judged on what is there – `settleOwed`), else as you see it now.
    const dayFile = file !== undefined ? file : await this.dayFile(day, true)
    const ctx = await this.ownContext(day, read, at, shared, dayFile)
    const state = computeDay(ctx)
    const t = timerNow(state)
    const runs = t.fg != null || t.bg.length > 0
    const activity = known ?? (runs || withActivity ? await this.activityFor(day, read, at) : null)
    if (!runs || !activity || !(await this.mayLay(day, read, at))) return { ctx, state, activity, laid: [], dayFile }
    const written = new Set(ctx.events.map((e) => e.id))
    const inp = { ctx, state, activity, now: at, gate: await this.gateOf(day, read, at) }
    const shutdowns = shutdownActions(inp, t)
    const laid = [...shutdowns.values()].filter((x) => x.due && !written.has(x.end.id) && !state.facts.undone.has(x.end.id)).map((x) => x.end)
    if (!laid.length || fixedStartPausesClosed(inp, t, shutdowns)) return { ctx, state, activity, laid: [], dayFile }
    // As the leader would write them now: after every event seen, the next numbers of this computer.
    const n = ctx.events.reduce((m, e) => (e.c === this.o.computer ? Math.max(m, e.n + 1) : m), 0)
    const over = { ...ctx, events: [...ctx.events, ...simEvents(ctx, laid, at, { c: this.o.computer, n })] }
    return { ctx: over, state: computeDay(over), activity, laid, dayFile }
  }

  /**
   * The leader would write automatic actions of a day so read (`check`) and its gate is known (D345): the presences
   * scanned since the computer last became unsettled; today's logs readable in full with no other clock far ahead (the
   * leader does nothing without it, yesterday's tasks neither) and, for yesterday, its logs too. Only today and yesterday –
   * the leader judges no older day.
   */
  private async mayLay(day: string, read: DayRead, at: number): Promise<boolean> {
    const readable = (r: DayRead | null) => !!r && r.complete && !r.ahead
    if (!this.peersScanned || !readable(read)) return false
    const today = logicalDayOf(at)
    if (day === today) return true
    if (day !== addDays(today, -1)) return false
    return readable(await this.log.readDay(today).catch(() => null))
  }

  /**
   * `barDay` may lay something over the day – its cheap part first (`ritual`): the leader's conditions (`mayLay`), a
   * block running by the log and a stretch the app's close interrupted since its run began (`closedSince`). The
   * activity counted for it (to pass on), null – nothing to lay.
   */
  private async mayLayOn(day: string, read: DayRead, at: number): Promise<Activity | null> {
    if (!(await this.mayLay(day, read, at))) return null
    const grid = gridOf(day)
    const runs = runningFacts(day, read.events).map((f) => runFromOf(grid, f))
    if (!runs.length) return null
    const activity = await this.activityFor(day, read, at)
    return closedSince(activity, Math.min(...runs), at) ? activity : null
  }

  /**
   * What a click, an answer, an action of the day or a signal judged on `barDay` writes (one at a time – `serial`): the
   * laid ends first – only those not in the day's log yet (the leader's check may have written them meanwhile) – then its
   * own events. On today's bar the ends laid over the day before go first, to its log: the bar left that day by them
   * (`barActiveDay` – `before`, counted again when not given). All checked first and written in one go: with an end laid,
   * the days' logs readable in full now; a part that fails leaves nothing behind (the click fails, as it did). Answers the
   * events of `drafts` as written, in their order (their ids – „Cofnij” of a close, D468).
   */
  private async writeOn(day: string, laid: readonly AutoEvent[], drafts: readonly TimerDraft[], before?: readonly AutoEvent[], holds?: () => boolean): Promise<AnyEvent[]> {
    const at = this.clock.now()
    const yesterday = addDays(day, -1)
    const carried = before ?? (day === logicalDayOf(at) ? ((await this.barActiveDay(at)).before ?? []) : [])
    const seen = new Set<string>()
    if (carried.length || laid.length) {
      for (const d of carried.length ? [yesterday, day] : [day]) {
        const read = await this.log.readDay(d)
        if (!read.complete) throw new Error('nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę')
        for (const e of read.events) seen.add(`${d}|${e.id}`)
      }
    }
    // Nothing awaited from here to the writes: this computer's own writes since the reads (the leader's check) are in
    // its journal. `holds`: what the click was judged on still stands (nothing of it written meanwhile) – else nothing is written.
    if (holds && !holds()) throw new StaleWrite()
    for (const d of [yesterday, day]) for (const e of this.log.ownEvents(d)) seen.add(`${d}|${e.id}`)
    const fresh = (d: string, list: readonly AutoEvent[]) => list.filter((e) => !seen.has(`${d}|${e.id}`))
    // All three checked before the first write (a part that fails leaves nothing behind); written in this order.
    const early = this.checked(yesterday, fresh(yesterday, carried))
    const ends = this.checked(day, fresh(day, laid))
    const own = this.checked(day, drafts)
    for (const d of [...early, ...ends]) this.append(d)
    const written = own.map((d) => this.append(d))
    if (early.length || ends.length || own.length) await this.log.flush()
    return written
  }

  /** Drafts of the timer as lines of a day's log, each checked first (an error: none of them). */
  private checked(day: string, drafts: readonly TimerDraft[]): EventDraft[] {
    const now = this.clock.now()
    const ready: EventDraft[] = []
    for (const d of drafts) {
      // A record that changes no timing (a routine ticked off) says so: an older version skips it without waiting for an update; so does the
      // energy's passive answer (the close's default „jak zwykle”, D929).
      const draft: EventDraft = { ...d, day, dom: d.dom === 'meta' || d.dom === 'energy' ? d.dom : 'timer' }
      const check = parseEvent(JSON.stringify({ ...draft, id: 'x', c: this.o.computer, n: 0, t: now, l: now, v: this.rulesVersion }))
      if (!check.ok || !isKnown(check.event)) throw new Error(`zdarzenie ${d.k}: ${check.ok ? 'nieznane' : check.why}`)
      ready.push(draft)
    }
    return ready
  }

  /** Writes drafts of the timer to a day's log, each checked as a line of the log first. */
  private async writeTimer(day: string, drafts: readonly TimerDraft[]): Promise<void> {
    for (const d of this.checked(day, drafts)) this.append(d)
    await this.log.flush()
  }

  private clicks: Promise<unknown> = Promise.resolve()

  /** One at a time with the other clicks, answers, actions of the day and signals (`clicks`). */
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const p = this.clicks.then(run, run)
    this.clicks = p.catch(() => undefined)
    return p
  }

  /**
   * A click of the timer (spec „Akcje widgetu wykonuje proces główny i zapisuje je jako zdarzenia w logu”): judged on the
   * day as it is now – a second click of the same action finds it done and does nothing (no two entries) – one at a time.
   */
  timerClick(click: TimerClick): Promise<ActionResult & { wrote?: { day: string; ids: string[]; begun?: string[] } }> {
    const run = async (): Promise<ActionResult & { wrote?: { day: string; ids: string[]; begun?: string[] } }> => {
      const now = this.clock.now()
      // The day before chosen – counted once, by the choice itself (as `widgetModel`).
      const chosen = click.day && isIsoDate(click.day) ? { day: click.day } : await this.barActiveDay(now, click.a === 'requestEnd' ? click.request : null)
      const day = chosen.day
      const read = chosen.read ?? (await this.log.readDay(day))
      // With the data folder away: judged on the day as last read and the journal, it waits there (E8b.1).
      if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', confirm: null }
      const { ctx, state, laid } = chosen.bar ?? (await this.barDay(day, read, now))
      const { day: _d, probe, ...act } = click
      void _d
      // Requests („zrobione teraz”, urgent, after the fact, „Koniec”) and the rest of the timer.
      // „Cofnij” of an automatic end away from the computer judges your return (T1968, T1970): the leader's activity, this
      // computer's observation too.
      const activity = undoNeedsActivity(state, act as TimerAction) ? await this.activityFor(day, read, now) : undefined
      const r = act.a === 'requestNow' || act.a === 'requestEnd' || act.a === 'requestAfter' ? requestAction(state, act as RequestAction, now) : timerAction(ctx, state, act as TimerAction, now, activity)
      // What it wrote, by id: the bar's „Cofnij” of its click takes back exactly that (D564 P18); the blocks it began (in order, behind too) name its line.
      if (r.ok && r.events.length && !probe) {
        const written = await this.writeOn(day, laid, r.events, chosen.before)
        // D1040: a block taken off the list „Zaparkowane” by „Zacznij” goes on (`block.restart`) – begun; one dragged back onto the axis waits paused.
        const paused = new Set(written.flatMap((e) => (isKnown(e) && e.k === 'block.pause' ? [e.block] : [])))
        const begun = written.flatMap((e) => (isKnown(e) && (e.k === 'block.start' || e.k === 'block.resume' || (e.k === 'block.restart' && !paused.has(e.block))) ? [e.block] : []))
        return { ...r, wrote: { day, ids: written.map((e) => e.id), ...(begun.length ? { begun } : {}) } }
      }
      return r
    }
    return this.serial(run)
  }

  /**
   * A click of the bar's „Koszt ▸” (D585, T2503): judged on the day as the bar shows it (`barDay`) in its turn with the other clicks
   * (`serial`) – a „Dalej” just before it ended the block: refused, never a change after the end – and written by `writeOn`. The block
   * must be the bar's (`barCostOf`: in front, or paused for „Wznów”; a day gone by or „Odcinam się” – never); the click's intent goes over
   * the block's newest change in the log's order (`barCostBasis`, `barCostAfter`). Its instant (T2513): the earlier of the bar's clock (its
   * view is counted at it – the next view has the change) and this computer's (a tile saved after it, by this clock, is later in its minute
   * too), and never before the latest instant of the block's start and changes – from its minute on the new change counts over all of them;
   * that instant more than `BAR_COST_AHEAD_MS` past this computer's clock (another computer's clock ahead) – refused (`BAR_COST_AHEAD_TEXT`).
   * A change of the block's cost written on this computer meanwhile (the tile's window – not one of these clicks): the click is put over it
   * again (T2511, at most 3 times), never written over a cost it did not see.
   */
  barCost(c: BarCostClick): Promise<BarCostResult> {
    const changed = 'koszt tego bloku zmienił się w międzyczasie – kliknij jeszcze raz'
    const ownChanges = () => new Set(this.log.ownEvents(c.day).flatMap((e) => (isKnown(e) && (e.k === 'block.cost' || e.k === 'energy.cost') && e.block === c.block ? [e.id] : [])))
    const run = async (): Promise<BarCostResult> => {
      for (let attempt = 0; attempt < 3; attempt++) {
        // What this computer has written of the block's cost before the read: anything after it is a change the click has not seen.
        const seen = ownChanges()
        const read = await this.log.readDay(c.day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const own = this.clock.now()
        const base = Math.min(c.at, own)
        const { ctx, state, laid } = await this.barDay(c.day, read, base)
        if (state.grid.date < logicalDayOf(base)) return { ok: false, why: COST_DAY_GONE_TEXT }
        const now = barCostOf(ctx, state, timerNow(state), base)
        if (!now || now.block.id !== c.block) return { ok: false, why: BAR_COST_GONE_TEXT }
        const basis = barCostBasis(ctx, state, now.block)
        const next = barCostAfter(basis.now, c.op)
        if (!next) return { ok: true, wrote: false }
        // A change from a clock far ahead (another computer's): one after it would count only from its minute – refused, never a write that does nothing.
        if (basis.after > own + BAR_COST_AHEAD_MS) return { ok: false, why: BAR_COST_AHEAD_TEXT }
        const at = Math.max(base, basis.after)
        const holds = () => [...ownChanges()].every((id) => seen.has(id))
        try {
          await this.writeOn(c.day, laid, [{ k: 'block.cost', at, block: c.block, costs: next.costs }], undefined, holds)
          return { ok: true, wrote: true }
        } catch (e) {
          if (!(e instanceof StaleWrite)) throw e
        }
      }
      return { ok: false, why: changed }
    }
    return this.serial(run)
  }

  /**
   * An answer of the bar's „Jak poszło?” (D911, T5062): judged on the day as the bar shows it (`barDay`) in its turn with the other clicks (`serial`) –
   * the day closed meanwhile (the ritual) or the block no longer rated on the run (begun again, its end taken back – `feltRated`): refused, nothing
   * written. Written as `energySignal` writes: the ends laid over the day first (`writeOn`), then `block.felt` (`src: 'bar'`, passive, the energy's –
   * T5000) at the earlier of the bar's clock and this computer's.
   */
  barFelt(c: BarFeltClick): Promise<BarFeltResult> {
    const run = async (): Promise<BarFeltResult> => {
      const read = await this.log.readDay(c.day)
      if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
      const now = this.clock.now()
      const at = Math.min(c.at, now)
      const { state, laid } = await this.barDay(c.day, read, now)
      // The bar's and the panel's conditions (T5069): the energy module on, the day neither closed nor frozen, the block rated on the run.
      if (!rdFrom(await this.recordView(paths.settings)).general.modules.energy) return { ok: false, why: FELT_NO_ENERGY_TEXT }
      if (state.facts.frozen) return { ok: false, why: FELT_DAY_FROZEN_TEXT }
      if (state.facts.closed) return { ok: false, why: FELT_DAY_CLOSED_TEXT }
      if (!feltRated(state, c.block)) return { ok: false, why: FELT_GONE_TEXT }
      const draft: EventDraft = { day: c.day, dom: 'energy', k: 'block.felt', at, ids: [c.block], feel: c.feel, src: 'bar' }
      const check = parseEvent(JSON.stringify({ ...draft, id: 'x', c: this.o.computer, n: 0, t: at, l: at, v: this.rulesVersion }))
      if (!check.ok) throw new Error(`ocena bloku: ${check.why}`)
      await this.writeOn(c.day, laid, [])
      // Its id: the phone's „Cofnij” of the answer (D1126).
      const written = this.append(draft)
      await this.log.flush()
      return { ok: true, written: [written.id] }
    }
    return this.serial(run)
  }

  /**
   * D1069: „jak zwykle” of the bar's „Jak się czujesz?” – judged on the day as it is now in its turn with the other clicks (`serial`): only today, the
   * energy module on, no check-in of yours yet (`checkinOpen` – one written meanwhile in the window or on another computer, or its „Pomiń”: refused
   * with `done`, never a second check-in). Written as the window's „Zapisz” at eight „nie” writes it (`checkinEvent(day, USUAL_ANSWERS)` at this
   * computer's clock, as `userEvents`), after the ends laid over the day (`writeOn`); `written` – its id for the line's „Cofnij”.
   */
  barCheckin(day: string): Promise<CheckinWriteResult> {
    return this.checkin(day, USUAL_ANSWERS)
  }

  /**
   * D1108 (T6493, D1111 – also in the place of one accepted by itself): a check-in with its answers, judged and written in its turn as `barCheckin` says – the morning plan's „Zatwierdź” writes it with the
   * answers of its row (eight „nie”, „krótko spałem”, the questions'); a check-in of the day already there – refused with `done`, never a second one.
   */
  checkin(day: string, answers: LoggedPools<[Answer, Answer]>): Promise<CheckinWriteResult> {
    const run = async (): Promise<CheckinWriteResult> => {
      const now = this.clock.now()
      if (!isIsoDate(day) || day !== logicalDayOf(now)) return { ok: false, why: CHECKIN_GONE_TEXT, written: [], code: 'gone' }
      const read = await this.log.readDay(day)
      if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', written: [] }
      const { ctx, state, laid } = await this.barDay(day, read, now)
      if (!rdFrom(await this.recordView(paths.settings)).general.modules.energy) return { ok: false, why: FELT_NO_ENERGY_TEXT, written: [], code: 'gone' }
      if (!checkinOpen(ctx.events, state, true)) return { ok: false, why: checkedIn(ctx.events, state.facts.undone) ? CHECKIN_DONE_TEXT : CHECKIN_SKIPPED_DAY_TEXT, written: [], code: 'done' }
      const draft: EventDraft = { ...checkinEvent(day, answers), dom: 'energy', at: now }
      const check = parseEvent(JSON.stringify({ ...draft, id: 'x', c: this.o.computer, n: 0, t: now, l: now, v: this.rulesVersion }))
      if (!check.ok) throw new Error(`check-in: ${check.why}`)
      await this.writeOn(day, laid, [])
      const written = this.append(draft)
      await this.log.flush()
      return { ok: true, why: null, written: [written.id] }
    }
    return this.serial(run)
  }

  /**
   * „Cofnij” of the bar's „Check-in: jak zwykle” (D1069): an `undo` of the check-in it wrote (`ids` – what `barCheckin` answered, only `energy.checkin`
   * is taken back) – by the rules of the bar's „Cofnij” of a click (`clickUndoEvents`: not on a frozen day, not one gone from the log, not twice). The
   * check-in taken back is none (rules 31): the energy is „nieznana” again and the line „Jak się czujesz?” comes back while it is in its time. A final
   * refusal (`clickGone`) – told from a log not read whole now, which is worth another try (D1108).
   */
  barCheckinUndo(day: string, ids: readonly string[]): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    const run = async (): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> => {
      if (!isIsoDate(day)) return { ok: false, why: CLICK_UNDO_TEXT.gone, code: 'clickGone' }
      const now = this.clock.now()
      const read = await this.log.readDay(day)
      if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
      const { ctx, state, laid } = await this.barDay(day, read, now)
      const r = clickUndoEvents(state, ctx.events, ids, now, (e) => e.k === 'energy.checkin')
      if (typeof r === 'string') return { ok: false, why: r, code: 'clickGone' }
      await this.writeOn(day, laid, r)
      return { ok: true, why: null }
    }
    return this.serial(run)
  }

  /**
   * D1069 (D571): the short night before `day` as the check-in's card counts it (the window's `nightOf`: the day before as this computer sees it,
   * `computeDay` and `shortNightOf` on every computer's events of it); null – its logs not all readable now: no hint, as in the window. `key` – what the
   * answer depends on (the read of the day before, 5 min), `count` – the answer, counted only when the key changed (the bar's memo).
   */
  async checkinNightKey(day: string, at = this.clock.now()): Promise<{ key: string; count: () => Promise<ShortNight | null> } | null> {
    if (!isIsoDate(day)) return null
    const yesterday = addDays(day, -1)
    const read = await this.log.readDay(yesterday).catch(() => null)
    if (!read || (!read.complete && !read.away)) return null
    const last = read.events.at(-1)?.id ?? ''
    const key = `${yesterday}|${read.events.length}|${last}|${Math.floor(at / 300_000)}`
    return {
      key,
      count: async () => {
        // One count for the bar and the leader (D1111 asks at each of its passes while the check-in waits).
        if (this.nightCount?.key !== key) {
          const ctx = await this.ownContext(yesterday, read, at)
          this.nightCount = { key, night: shortNightOf(computeDay(ctx), ctx.events) }
        }
        return this.nightCount.night
      }
    }
  }
  private nightCount: { key: string; night: ShortNight | null } | null = null

  /** The questions open now on a day, as this computer sees them. */
  async questions(day: string, at = this.clock.now()): Promise<Question[]> {
    const read = await this.log.readDay(day)
    const { ctx, state, activity } = await this.barDay(day, read, at, true)
    return questionsOf({ ctx, state, activity, now: at, present: (z) => this.regenPresent(z) })
  }

  /**
   * Your answer to a question (`id` names its day). An answer that is an action of the timer („Dalej”, „Przedłuż”,
   * „Koniec pracy”, „Pracuję”) goes as that click; an answer on one computer closes the question on every one. `wrote` – what it wrote, as of a click
   * (`timerClick`): the phone's „Cofnij” of the answer (D1126).
   */
  answer(id: string, answer: string, value: number | null = null): Promise<ActionResult & { wrote?: { day: string; ids: string[] } }> {
    const run = async (): Promise<ActionResult & { wrote?: { day: string; ids: string[] } }> => {
      const day = id.split(':')[1] ?? ''
      if (!isIsoDate(day)) return { ok: false, why: 'pytanie bez dnia', confirm: null }
      const now = this.clock.now()
      const read = await this.log.readDay(day)
      const { ctx, state, activity, laid } = await this.barDay(day, read, now, true)
      // The presence at the zero as judged then (`regenPresent`): a click on „Dalej?” is input, yet never makes the question vanish (review r3).
      const q = questionsOf({ ctx, state, activity, now, present: (z) => this.regenPresent(z) }).find((x) => x.id === id)
      if (!q) return { ok: false, why: 'to pytanie już nie czeka', confirm: null }
      const drafts = answerEvents(state, q, answer, now, value, ctx.plan)
      if (drafts) {
        const written = await this.writeOn(day, laid, drafts)
        return { ok: true, events: drafts, confirm: null, wrote: { day, ids: written.map((e) => e.id) } }
      }
      const act: TimerAction | null =
        answer === 'next' ? { a: 'next', confirm: value === 1 } : answer === 'extend' ? { a: 'extend', minutes: value ?? 15, fromNow: true, confirm: false } : answer === 'workEnd' ? { a: 'workEnd' } : answer === 'working' ? { a: 'startNew', block: `${this.o.computer}-${now.toString(36)}`, categoryId: 'inne', durationMin: 30, confirm: value === 1 } : null
      if (!act) return { ok: false, why: `nieznana odpowiedź ${answer}`, confirm: null }
      const r = timerAction(ctx, state, act, now)
      if (!r.ok || !r.events.length) return r
      const written = await this.writeOn(day, laid, [...r.events, ...(q.kind === 'workEnd' ? [{ k: 'question.answer', at: now, question: q.id, answer, value: null }] : [])])
      return { ...r, wrote: { day, ids: written.map((e) => e.id) } }
    }
    return this.serial(run)
  }

  /** Questions seen on this computer (spec D231): each written once, to its day's log. */
  async markSeen(ids: readonly string[], how: 'panel' | 'main' | 'notification' | 'bar'): Promise<number> {
    const now = this.clock.now()
    let n = 0
    const byDay = new Map<string, string[]>()
    for (const id of ids) {
      const day = id.split(':')[1] ?? ''
      if (isIsoDate(day)) byDay.set(day, [...(byDay.get(day) ?? []), id])
    }
    for (const [day, list] of byDay) {
      const read = await this.log.readDay(day)
      const seen = new Set(read.events.filter((e) => isKnown(e) && e.k === 'question.seen').map((e) => (e as { question: string }).question))
      const fresh = list.filter((id) => !seen.has(id))
      if (!fresh.length) continue
      await this.writeTimer(day, fresh.map((question) => ({ k: 'question.seen', at: now, question, how })))
      n += fresh.length
    }
    return n
  }

  /** The version running here has a crash recorded (spec D163: such a version never counts as the newest). */
  get ownVersionCrashed(): boolean {
    const own = this.presence.own
    return (own.versions.find((v) => v.version === own.appVersion)?.crashes ?? 0) > 0
  }

  /** This computer's versions with their first and last runs and crashes (versions.json), in its presence. */
  setVersions(versions: Presence['versions']): void {
    this.presence.update({ versions: versions.slice(0, 10) })
  }

  /** „Instaluję wersję X” in this computer's presence (spec D162), null: nothing. */
  setInstalling(version: string | null): void {
    this.presence.update({ installing: version })
  }

  /** The night's quiet now (from the effective bedtime of the logical day to its wake), by today's day. */
  async nightQuiet(at = this.clock.now()): Promise<boolean> {
    const day = logicalDayOf(at)
    const s = await this.dayState(day, undefined, at)
    return at >= atOf(s.grid, s.bedtime.effective) || at < atOf(s.grid, s.wake)
  }

  /** A block runs now (today's, or yesterday's through 04:00). */
  async anyBlockRunning(at = this.clock.now()): Promise<boolean> {
    const today = logicalDayOf(at)
    for (const day of [addDays(today, -1), today]) {
      const read = await this.log.readDay(day)
      if (hasRunning(day, read.events)) {
        const t = timerNow(await this.dayState(day, read, at))
        // D715 (review xhigh r4): the day before only with a block that holds the bar (`holdsBefore`) – one left behind there is no block of now.
        if (day === today ? t.fg || t.bg.length : await this.holdsBefore(t, today)) return true
      }
    }
    return false
  }

  /** Events of the timer of a kind this version does not know, today (spec: install without the 24 h). */
  async unknownTimerEvents(at = this.clock.now()): Promise<boolean> {
    const read = await this.log.readDay(logicalDayOf(at))
    return read.events.some((e) => !isKnown(e) && e.dom === 'timer')
  }

  /** What this computer must hold against sleep now (today's blocks and yesterday's still running). */
  async powerNeed(lastInput: number | null, at = this.clock.now()): Promise<PowerNeed> {
    const today = logicalDayOf(at)
    let need: PowerNeed = NO_POWER
    let passive = false
    for (const day of [addDays(today, -1), today]) {
      const read = await this.log.readDay(day)
      if (day !== today && !hasRunning(day, read.events)) continue
      const ctx = await this.dayContext(day, read, at)
      const state = computeDay(ctx)
      const t = timerNow(state)
      // D715 (review xhigh r4): the day before holds nothing against sleep unless its block holds the bar (`holdsBefore`).
      if (day !== today && !(await this.holdsBefore(t, today))) continue
      const n = powerNeedOf(ctx, state, { computer: this.o.computer, leads: this.leader.iLead, lastPresence: this.presence.own.lastPresence, lastInput, now: at })
      need = { system: need.system || n.system, display: need.display || n.display, reason: need.reason ?? n.reason }
      passive ||= n.system && [t.fg, ...t.bg].some((x) => x != null && placeOf(x.info.rules, x.info.variantId) === 'passive')
      if (day === today) this.disconnectedNow = state.facts.disconnect.some((d) => d.to === Number.POSITIVE_INFINITY)
    }
    this.passiveHold = passive
    return need
  }

  /** „Odcinam się” runs on today's day (by the last `powerNeed`): the guard never holds the lock of sleep then (T523). */
  disconnectedNow = false

  /** This computer holds the block of sleep of a passive block running now (by the last `powerNeed`, D331). */
  private passiveHold = false

  /** The screen unlocked: on the computer holding a passive block's sleep it is a presence for the sound's choice (D331). */
  noteUnlock(at = this.clock.now()): void {
    if (this.passiveHold) this.presence.update({ soundPresence: at })
  }

  /**
   * What the widget is made from now (spec „Widget”): the day of the running block (a block through 04:00 keeps its day)
   * as this computer sees it, its energy, the activity of every computer and rd.json (the names, the care settings).
   */
  async widgetModel(at = this.clock.now()): Promise<{
    ctx: DayContext
    state: DayState
    energy: EnergyState
    /** Today's energy from now on (D688, `energyNow`): the bar's colour and whether its line of the reserve stands. */
    drawn: EnergyState
    activity: ReturnType<typeof activityOf>
    rd: ReturnType<typeof rdFrom>
    people: Array<{ id: string; name: string }>
    carried: RunningRequest | null
    /** The day's file the day was counted from (D473: the routine's list it keeps, its ticks – the bar reads it once, T1115). */
    dayFile: DayFile | null
    /** Today's bar: the day before when a block of it may have ended after 04:00 – „Jak poszło?” of a block through 04:00 (T5067); else null. */
    feltBefore: { ctx: DayContext; state: DayState } | null
    /** D1071: the categories' answers of „Jak poszło?” given by a click in the 28 days before today (`feltHistory`); null – the energy module off or not counted. */
    feltHistory: FeltHistory | null
  }> {
    // The day before chosen – counted once, by the choice itself.
    const chosen = await this.barActiveDay(at)
    const day = chosen.day
    const read = chosen.read ?? (await this.log.readDay(day))
    const { ctx, state, activity, dayFile } = chosen.bar ?? (await this.barDay(day, read, at, true))
    const rd = rdFrom(await this.recordView(paths.settings))
    const calibration = await this.calibrating(at)
    const today = logicalDayOf(at)
    const energy = computeEnergy(ctx, state, { moduleOn: rd.general.modules.energy, calibration })
    return {
      ctx,
      state,
      energy,
      // Counted only when asked (the bar's colour, its line of the reserve) – `energyNow` remembers it for this energy.
      get drawn() {
        return energyNow(ctx, state, energy)
      },
      activity,
      rd,
      // Today's log only for ranking the people: one not readable now never stops the bar.
      people: await this.topPeople(rd, today, day === today ? read.events : ((await this.log.readDay(today).catch(() => null))?.events ?? []), at),
      carried: day === today ? await this.carriedRequest(addDays(today, -1), rd) : null,
      dayFile,
      feltBefore: day === today && rd.general.modules.energy ? await this.feltBefore(today, at, state, chosen.beforeBar) : null,
      // A history not counted never stops the bar: null – the bar asks of every category, as before D1071.
      feltHistory: rd.general.modules.energy ? await this.feltHistory(today, at).catch(() => null) : null
    }
  }

  /**
   * D1071 (T6133): the categories' answers of „Jak poszło?” given by a click in the 28 logical days before today (`feltHistoryOf`; the statistics'
   * notion, D939 – `dayClickedFelts`), from the folder's logs: a frozen day up to what its freeze names, one not frozen yet with all its events (as the
   * calibration's `summaries`), by the helper process. Counted again at most every 15 min and at the change of the day (late logs of other computers);
   * a day counted again only when its log or the records it is counted from changed. A day not readable in full (or one the engine fails on) leaves the
   * history unsure – the bar asks of every category – and it is counted again in a minute. One count at a time for a day.
   */
  private feltHistory(today: string, at: number): Promise<FeltHistory> {
    const memo = this.feltHistoryMemo
    if (memo && memo.day === today && at - memo.at < (memo.history.unsure ? FELT_HISTORY_RETRY_MS : PEOPLE_RECOUNT_MS)) return Promise.resolve(memo.history)
    if (this.feltHistoryRun?.day === today) return this.feltHistoryRun.run
    const run = this.feltHistoryOnce(today, at).finally(() => {
      if (this.feltHistoryRun?.run === run) this.feltHistoryRun = null
    })
    this.feltHistoryRun = { day: today, run }
    return run
  }

  private async feltHistoryOnce(today: string, at: number): Promise<FeltHistory> {
    const days: Array<{ date: string; felts: Record<string, FeltCost> }> = []
    let unsure = false
    const looked = new Set<string>()
    for (let day = feltHistoryFrom(today); day < today; day = addDays(day, 1)) {
      looked.add(day)
      try {
        const read = await this.log.readDay(day)
        if (!read.complete) {
          unsure = true
          continue
        }
        if (!read.events.length) continue
        const key = JSON.stringify([read.lastByComputer, read.events.length, read.copies, this.contextSig(day)])
        const was = this.feltDayMemo.get(day)
        if (was?.key === key) {
          days.push({ date: day, felts: was.felts })
          continue
        }
        const frozen = foldFacts(gridOf(day), read.events).frozen
        const r = await (this.o.worker ?? inProcess).run({ kind: 'felt', ctx: await this.dayContext(day, read, at), know: frozen?.know ?? lastEventsOf(read.events) })
        if ('error' in r) {
          this.o.log?.('warn', `„Jak poszło?”: dzień ${day} niepoliczony – błąd silnika (${r.error})`)
          unsure = true
          continue
        }
        this.feltDayMemo.set(day, { key, felts: r.felts })
        days.push({ date: day, felts: r.felts })
      } catch {
        unsure = true
      }
    }
    for (const day of [...this.feltDayMemo.keys()]) if (!looked.has(day)) this.feltDayMemo.delete(day)
    const history = feltHistoryOf(days, today, unsure)
    this.feltHistoryMemo = { day: today, at, history }
    return history
  }

  /** `feltHistory` counted: the day it was counted for and when. */
  private feltHistoryMemo: { day: string; at: number; history: FeltHistory } | null = null
  /** `feltHistory` being counted now (one at a time for a day). */
  private feltHistoryRun: { day: string; run: Promise<FeltHistory> } | null = null
  /** The days of `feltHistory` counted: their answers given by a click and the key of what they were counted from. */
  private readonly feltDayMemo = new Map<string, { key: string; felts: Record<string, FeltCost> }>()

  /**
   * „Jak poszło?” of the day before's block on today's bar (D911, T5067): the day before as the bar counts it (`barDay`) – only while a block of it may
   * have ended after 04:00 later than today's question: a block ends by an event of its day, so none at or after 04:00 (and no end laid now) – nothing
   * counted; today's question ended at or after the last of them – it wins anyway. Counted at most once a minute per read of the day before.
   */
  private async feltBefore(today: string, at: number, todayState: DayState, counted?: BarDayWith): Promise<{ ctx: DayContext; state: DayState } | null> {
    const yesterday = addDays(today, -1)
    if (counted) return { ctx: counted.ctx, state: counted.state }
    const y = await this.log.readDay(yesterday).catch(() => null)
    if (!y) return null
    let last = Number.NEGATIVE_INFINITY
    for (const e of y.events) {
      const t = (e as { at?: unknown }).at
      if (typeof t === 'number' && t > last) last = t
    }
    // Rounded to the minute (T412): an end at 03:59:30 counts from 04:00.
    if (last < dayStart(today) - 30_000) return null
    const own = feltAskFact(todayState)
    if (own && feltEndAt(todayState, own) >= last) return null
    const key = `${yesterday}|${y.events.length}|${last}|${Math.floor(at / 60_000)}`
    if (this.feltBeforeMemo?.key !== key) {
      const bar = await this.barDay(yesterday, y, at)
      this.feltBeforeMemo = { key, day: { ctx: bar.ctx, state: bar.state } }
    }
    return this.feltBeforeMemo.day
  }

  /** `feltBefore` counted: the read of the day before and the minute it was counted for. */
  private feltBeforeMemo: { key: string; day: { ctx: DayContext; state: DayState } } | null = null

  /**
   * „Prośba ▸” (D311): the people asked most often in the last 28 days (the starts of requests in the logs), never an
   * archived one; with less history the dictionary's order fills up to 3. The days before today are counted together,
   * again every 15 min (logs of other computers come late) – and not kept while one of them cannot be read in full.
   */
  private async topPeople(rd: ReturnType<typeof rdFrom>, today: string, todayEvents: readonly AnyEvent[], at: number): Promise<Array<{ id: string; name: string }>> {
    const count = (events: readonly AnyEvent[], into: Map<string, number>) => {
      for (const e of events) {
        const p = e.k === 'request.start' ? (e as { person?: unknown }).person : null
        if (typeof p === 'string') into.set(p, (into.get(p) ?? 0) + 1)
      }
    }
    let before = this.peopleCounts?.day === today && at - this.peopleCounts.at < PEOPLE_RECOUNT_MS ? this.peopleCounts.before : null
    if (!before) {
      const reads = await Promise.all(Array.from({ length: PEOPLE_DAYS - 1 }, (_, i) => this.log.readDay(addDays(today, -(i + 1))).catch(() => null)))
      before = new Map<string, number>()
      for (const r of reads) count(r?.events ?? [], before)
      this.peopleCounts = reads.every((r) => r?.complete) ? { day: today, at, before } : null
    }
    const counts = new Map(before)
    count(todayEvents, counts)
    const active = rd.people.filter((p) => !p.archived)
    const order = new Map(active.map((p, i) => [p.id, i]))
    return [...active]
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || order.get(a.id)! - order.get(b.id)!)
      .slice(0, 3)
      .map((p) => ({ id: p.id, name: p.name }))
  }

  /** A request of the day before still running after 04:00 (D312): the bar of today shows it, its „Koniec” goes to its day. */
  private async carriedRequest(day: string, rd: ReturnType<typeof rdFrom>): Promise<RunningRequest | null> {
    const read = await this.log.readDay(day).catch(() => null)
    if (!read?.events.some((e) => e.k === 'request.start')) return null
    const grid = gridOf(day)
    const r = foldFacts(grid, read.events)
      .requests.filter(isRunningRequest)
      .sort((a, b) => a.from - b.from)
      .at(-1)
    return r ? runningRequestOf(r, grid, (id) => personName(rd, id)) : null
  }

  /**
   * A signal or the relative assessment from the bar (spec „Sygnały w ciągu dnia”): an anchor with the exact state before
   * it as this computer knows it now – later corrections of earlier times never change the state after it.
   */
  energySignal(s: { signal: Signal } | { pool: Pool; delta: -10 | 0 | 10 }): Promise<{ day: string; id: string }> {
    // One at a time with the clicks: both may write the ends laid over the day (D345). Answers its day and id (the bar's „Cofnij”, D564 P18).
    const run = async (): Promise<{ day: string; id: string }> => {
      const at = this.clock.now()
      const day = logicalDayOf(at)
      const read = await this.log.readDay(day)
      // The state before it as the bar shows the day (D345): with the ends the app's close made, written first.
      const { ctx, state, laid } = await this.barDay(day, read, at)
      const before = computeEnergy(ctx, state).now
      const draft: EventDraft = 'signal' in s ? { day, dom: 'energy', k: 'energy.signal', at, signal: s.signal, before } : { day, dom: 'energy', k: 'energy.relative', at, pool: s.pool, delta: s.delta, before }
      const check = parseEvent(JSON.stringify({ ...draft, id: 'x', c: this.o.computer, n: 0, t: at, l: at, v: this.rulesVersion }))
      if (!check.ok) throw new Error(`sygnał: ${check.why}`)
      await this.writeOn(day, laid, [])
      const e = this.append(draft)
      await this.log.flush()
      return { day, id: e.id }
    }
    return this.serial(run)
  }

  /** A Windows notification the leader showed (its stable id in the day's log: shown once, also after a restart). */
  markNotice(day: string, notice: string, at = this.clock.now()): void {
    this.append({ day, dom: 'meta', k: 'notice.shown', at, notice })
  }

  /** The timer of a day as this computer sees it now (for the bar of the main process and the tests). */
  async timer(day: string, at = this.clock.now()): Promise<ReturnType<typeof timerNow>> {
    const read = await this.log.readDay(day)
    return timerNow((await this.barDay(day, read, at)).state)
  }

  /**
   * A day's closing ritual as this computer sees it (spec „Rytuał zamknięcia”): its rows, what each ✓ changes, what
   * „Jak zapisano” changes, and how the day was closed – counted by the helper process (many counts of the day, T190).
   */
  async ritual(day: string, at = this.clock.now()): Promise<RitualView> {
    const read = await this.log.readDay(day)
    // The day as the bar shows it (D345: with the ends the app's close made) – counted in full only when something may be
    // laid over it (cheaply first, `mayLayOn`).
    const activity = await this.mayLayOn(day, read, at)
    const bar = activity ? await this.barDay(day, read, at, false, activity) : null
    const ctx = bar?.ctx ?? (await this.ownContext(day, read, at))
    const laid = bar?.laid ?? []
    // Counted again only when the day's log, its records or your queued edits changed – today also every minute (the
    // evening's effects count with the forecast to the bedtime) – or the ends laid over it.
    const key = JSON.stringify([day < logicalDayOf(at) ? null : Math.floor(at / 60_000), read.lastByComputer, read.events.length, read.copies, this.contextSig(day), this.queue.pending.length, laid.map((e) => e.id)])
    const was = this.ritualMemo.get(day)
    if (was?.key === key) return was.view
    const view = await (this.o.worker ?? inProcess).run({ kind: 'ritual', ctx, at })
    this.ritualMemo.set(day, { key, view })
    for (const d of this.ritualMemo.keys()) if (d < addDays(logicalDayOf(at), -RITUAL_MEMO_DAYS)) this.ritualMemo.delete(d)
    return view
  }

  /**
   * What the evening ritual of a day says about „Sprawy” (D383, D384, D402): the sprawy of its „Dziś” not done (back in „W
   * tym tygodniu” at 04:00), the tasks whose block ended without an answer to „Zadanie zrobione?”, on Sunday the number in
   * „Kiedyś / Może”. From the records as this computer sees them and the day as the bar and the ritual count it (D345:
   * `barDay`, with the ends the app's close made – cheaply first, `mayLayOn`), only its facts (the blocks that ended) –
   * cheap enough to need no memory (T771).
   */
  async casesRitual(day: string, at = this.clock.now()): Promise<CasesRitual> {
    const records = casesFrom(await this.collection('request'))
    const read = await this.log.readDay(day)
    const activity = await this.mayLayOn(day, read, at)
    const bar = activity ? await this.barDay(day, read, at, false, activity) : null
    const ctx = bar?.ctx ?? (await this.ownContext(day, read, at))
    return casesRitual(day, logicalDayOf(at), records, taskQuestions(ctx, dayFactsOf(day, ctx.events), records))
  }

  /** Your answer to a row of a day's ritual: judged on the day as it is now and written to its log, one at a time. */
  async ritualAnswer(day: string, rowId: string, choice: string, value: RitualValue = null, item: string | null = null): Promise<DayActionResult> {
    const rowOf = (state: DayState, ctx: DayContext): RitualRow | DayRefusal => {
      const rows = ritualRows(state, ritualActivity(ctx, state), ctx.gone, ctx.restMoved, ctx.plan, ctx.carried)
      // T5200: the row answered already (a second click, another device) – `gone`, nothing said in the window (D947); the rows there are now for the log.
      return rows.find((r) => r.id === rowId) ?? { why: 'tego wiersza już nie ma', code: 'gone', detail: `wiersze teraz: ${rows.map((r) => r.id).join(', ') || 'brak'}` }
    }
    const answer = (state: DayState, now: number, ctx: DayContext): TimerDraft[] | string | DayRefusal => {
      const row = rowOf(state, ctx)
      if (!('kind' in row)) return row
      // The same for a block of the summary row („Bez odpowiedzi na »Dalej?«”) answered or corrected meanwhile – not the refusal of the choice;
      // `itemGone`: the row stays on the list, the window says it of the item (D945).
      if (row.kind === 'silent' && item != null && !row.items.some((x) => x.block === item))
        return { why: 'tej pozycji wiersza już nie ma', code: 'itemGone', detail: `pozycje teraz: ${row.items.map((x) => x.block).join(', ') || 'brak'}` }
      return ritualAnswer(state, row, choice, now, value, item, ctx.plan, ctx) ?? refusalOf(choice)
    }
    // D1051 (T5951, T5955, T5959): „Nie będzie” of a row the move at 04:00 took already (the row as judged here says it – `carried`; an ordinary parked row of
    // a block with an entry in the file, e.g. one moved back here, is not) – the row judged first (nothing written: gone, refused – nothing cancelled), then
    // the cancel of its block on its new day (refused there – the answer is too, said as it is: the row stays), then the change of the row. A change not
    // written after the cancel (logs not readable now) – the next try finds the block cancelled by it (`carriedDropEvents` – nothing more).
    if (choice === 'drop' && rowId.startsWith(`ritual:${day}:parked:`)) {
      const found: { carried: { to: string; block: string } | null } = { carried: null }
      const judged = await this.dayAction(day, (state, now, ctx) => {
        const row = rowOf(state, ctx)
        if (!('kind' in row)) return row
        if (row.kind === 'parked' && row.carried && row.carriedTo && row.carriedBlock) {
          found.carried = { to: row.carriedTo, block: row.carriedBlock }
          const r = answer(state, now, ctx)
          return Array.isArray(r) ? [] : r
        }
        return []
      })
      if (!judged.ok) return judged
      const carried = found.carried
      if (carried) {
        const r = await this.dayAction(carried.to, (state, now, ctx) => carriedDropEvents(ctx, state, carried.block, now))
        if (!r.ok) return r
      }
    }
    return this.dayAction(day, answer)
  }

  /**
   * Closing a day: the evening ritual, or the morning's „Jak zapisano”, „Wolne”, „Nie pamiętam” (spec); `written` – the ids
   * of the events of the close, for its „Cofnij” (D468, T1081). `o` (D1097, D1106) – with the blocks „bez zapisu” taken by their plan and the end of work
   * of the bar's one line, in the same write (`closeDayDrafts`); `confirmed` – the blocks taken.
   */
  async closeDay(day: string, how: CloseHow, o: CloseOptions = {}): Promise<DayActionResult & { confirmed?: string[] }> {
    // D929: the ritual's close writes the default answer of the day too – with the energy module on (the card's question is the energy's, as
    // the window's `feelShown`); settings not readable now – the defaults (as the bar's other readers).
    const felt = how === 'ritual' && rdFrom(await this.recordView(paths.settings).catch(() => undefined)).general.modules.energy
    let confirmed: string[] = []
    const r = await this.dayAction(day, (state, now, ctx) => {
      if (day > logicalDayOf(now)) return 'ten dzień jeszcze się nie zaczął'
      const why = closeRefusal(state, how)
      if (why == null) {
        const d = closeDayDrafts(ctx, state, how, now, felt, o)
        if (d.refused) return d.refused
        confirmed = d.confirmed
        return d.drafts
      }
      // T5200: closed already (a second click, the morning's list read before, another computer) – `closed`, said as it is (D942).
      return state.facts.closed && CLOSE_HOWS.includes(how) ? { why, code: 'closed' } : why
    })
    return r.ok && confirmed.length ? { ...r, confirmed } : r
  }

  /**
   * „Cofnij” of a close (D468): an `undo` of each event of it (`ids` – what `closeDay` answered), judged on the day as you
   * see it now like the close itself (`dayAction`: one at a time, `barDay`, the day's logs read in full) – refused on a
   * frozen day, a close undone or gone, and while another close of the day stays (`closeUndoEvents`). `kept` (T6397) – the blocks it took „według planu”
   * that changed since: they stay as you made them.
   */
  async undoClose(day: string, ids: readonly string[]): Promise<DayActionResult & { kept?: string[] }> {
    let kept: string[] = []
    const r = await this.dayAction(day, (state, now, ctx) => closeUndoEvents(state, ctx.events, ids, now, (kept = [])))
    return r.ok && kept.length ? { ...r, kept } : r
  }

  /**
   * „Cofnij” of a change of type made by the card after a „zjazd” (D1104): an `undo` of each event it wrote (`ids` – what `userEvents`
   * answered), judged on the day as you see it now (`dayAction`, `typeChangeUndo`). Its refusal is final (`clickGone`); a log not read whole – none.
   */
  undoTypeChange(day: string, ids: readonly string[]): Promise<DayActionResult> {
    return this.dayAction(day, (state, now, ctx) => {
      const u = typeChangeUndo(state, ctx.events, ids, this.o.computer, now)
      return typeof u === 'string' ? { why: u, code: 'clickGone' } : u
    })
  }

  /**
   * „Odwołaj” / „Zaparkuj” of a group of today's blocks (D528): each as the timer's click of it alone, judged on the day as you see
   * it now (`dayAction`, `groupLogDrafts`), written at once; `written` – the ids for its „Cofnij”, `taken` / `skipped` – the blocks
   * it took and those it left out (D529). Only today: the timer's actions.
   */
  async groupLog(day: string, kind: 'cancel' | 'park', ids: readonly string[]): Promise<DayActionResult & { taken: string[]; skipped: GroupSkip[] }> {
    const made: { taken: string[]; skipped: GroupSkip[] } = { taken: [], skipped: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      if (day !== logicalDayOf(now)) return 'odwołać i zaparkować można tylko dzisiejsze bloki'
      const g = groupLogDrafts(ctx, state, kind, ids, now)
      Object.assign(made, { taken: g.taken, skipped: g.skipped })
      return g.drafts
    })
    return { ...r, ...made }
  }

  /**
   * D655 „Potwierdź minione wg planu”: today's blocks of the plan assumed before now (`ids` – those you left checked) taken as done by their plan –
   * judged on the day as you see it now (`dayAction`, `confirmPastDrafts`: only blocks offered now), written at once; `written` – the ids for its
   * „Cofnij”, `taken` / `skipped` – the blocks written and those not offered any more. Only today.
   */
  async confirmPast(day: string, ids: readonly string[]): Promise<DayActionResult & { taken: string[]; skipped: string[] }> {
    const made: { taken: string[]; skipped: string[] } = { taken: [], skipped: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      if (day !== logicalDayOf(now)) return 'potwierdzić wg planu można tylko dzisiejsze bloki'
      const d = confirmPastDrafts(ctx, state, ids)
      Object.assign(made, { taken: d.taken, skipped: d.skipped })
      if (d.drafts.length) return d.drafts
      // T5204: none offered any more, but each one asked „odbył się” by its plan already (a second click, another device) – as you wanted it:
      // nothing to write. Otherwise `gone` – the window says „the axis is current” (D943).
      if (ids.length && ids.every((id) => happenedByPlan(state.facts.blocks.get(id)))) return []
      return { why: 'tych bloków nie ma już do potwierdzenia', code: 'gone' }
    })
    return { ...r, ...made }
  }

  /**
   * „Cofnij” of `confirmPast` (D655): an `undo` of each of its facts (`templateDoneUndo` – the pairs „odbył się” wrote, of this computer); a block
   * with another event since stays (`kept`), `restored` – the blocks taken back.
   */
  async undoConfirmPast(day: string, ids: readonly string[]): Promise<DayActionResult & { restored: string[]; kept: string[] }> {
    const made: { restored: string[]; kept: string[] } = { restored: [], kept: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      const u = templateDoneUndo(state.facts, ctx.events, ids, this.o.computer, now)
      if (typeof u === 'string') return u
      Object.assign(made, { restored: u.undone, kept: u.kept })
      return u.drafts.length ? u.drafts : 'te bloki zmieniły się od potwierdzenia – zostają, jak są'
    })
    return { ...r, ...made }
  }

  /**
   * D1082: „Przesuń resztę dnia o…” later – the starts of today's blocks `ids` that began by themselves and that only the app ran since taken back
   * (`restStartsDrafts`, judged on the day as you see it now – `dayAction`), written at once, before the window writes the day's file; `written` – the
   * ids for its „Cofnij”, `taken` / `skipped` – the blocks whose start went back and those whose start stays. Only today.
   */
  async restStarts(day: string, ids: readonly string[]): Promise<DayActionResult & { taken: string[]; skipped: string[] }> {
    const made: { taken: string[]; skipped: string[] } = { taken: [], skipped: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      if (day !== logicalDayOf(now)) return 'cofnąć start można tylko dzisiejszym blokom'
      const b = restStartsDrafts(ctx, state, ids, now)
      Object.assign(made, { taken: b.taken, skipped: b.skipped })
      return b.drafts
    })
    return { ...r, ...made }
  }

  /** „Cofnij” of `restStarts` (D1082): an `undo` of each of its events (`restStartsAgain`); `restored` – the blocks begun again, `kept` – begun since or in `keep`. */
  async undoRestStarts(day: string, ids: readonly string[], keep: readonly string[]): Promise<DayActionResult & { restored: string[]; kept: string[] }> {
    const made: { restored: string[]; kept: string[] } = { restored: [], kept: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      const u = restStartsAgain(state, ctx.events, ids, now, keep)
      if (typeof u === 'string') return u
      Object.assign(made, { restored: u.restored, kept: u.kept })
      return u.drafts
    })
    return { ...r, ...made }
  }

  /**
   * D1113: „Wstałem teraz” – judged on the day as it is at the click (`wokeNow` – the button's own rule) and written as one step (`serial`, `planWrite`:
   * the leader's pass that overlaps it writes nothing): the day's file first – the wake, your blocks of the morning, the answer of „Wstałeś później?”; an
   * edit that did not go in is taken out and nothing is written – then the starts by themselves taken back. Events that could not be written take the
   * file back, so the change stands whole or there is none of it. `undo` – what its „Cofnij” needs.
   */
  wokeNow(day: string): Promise<WokeNowDone> {
    return this.serial(() =>
      this.planWrite(async (): Promise<WokeNowDone> => {
        const no = (why: string, code?: ResultCode): WokeNowDone => ({ ok: false, why, ...(code ? { code } : {}) })
        const now = this.clock.now()
        if (!isIsoDate(day) || day !== logicalDayOf(now)) return no(WOKE_TEXT.gone, 'gone')
        const read = await this.log.readDay(day)
        if (!read.complete && !read.away) return no('nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę')
        const { ctx, state, laid, dayFile } = await this.barDay(day, read, now)
        const w = wokeNow(ctx, state, dayFile)
        if (!w) return no(WOKE_TEXT.gone, 'gone')
        const before = ((await this.recordView(paths.day(day))) as Record<string, unknown> | undefined) ?? null
        const step = await this.dayStep(day, before, wokeNowRaw(before, day, w), async () => (w.drafts.length ? await this.writeOn(day, laid, w.drafts) : []))
        if (!step) return no(WOKE_TEXT.folder)
        return { ok: true, text: wokeNowText(w), undo: wokeNowUndoOf(day, dayFile, w, step.written.map((e) => e.id)) }
      })
    )
  }

  /**
   * „Cofnij” of `wokeNow` (D1113), whole or not at all, as one step too: judged on the day as it is now (`wokeNowBack` – what the app did since is taken
   * back with it, what you did since refuses it, `clickGone`), the day's file, then the events that give the starts back.
   */
  undoWokeNow(u: WokeNowUndo): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const read = await this.log.readDay(u.day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid, dayFile } = await this.barDay(u.day, read, now)
        const back = wokeNowBack(ctx, state, dayFile, u, now)
        if (typeof back === 'string') return { ok: false, why: back, code: 'clickGone' as const }
        const before = ((await this.recordView(paths.day(u.day))) as Record<string, unknown> | undefined) ?? null
        const step = await this.dayStep(u.day, before, wokeNowBackRaw(dayRaw(before, u.day), u), async () => (back.drafts.length ? await this.writeOn(u.day, laid, back.drafts) : []))
        return step ? { ok: true, why: null } : { ok: false, why: WOKE_TEXT.folder }
      })
    )
  }

  /**
   * D1114: the past of a day corrected (`pastChange` – the hours of a block gone by, a block put in at hours gone by, „Nie odbył się”, „Coś innego”,
   * „Wolne” in a gap), judged on the day as it is at the click and written as one step like `wokeNow`: the day's file when the change has a part in it,
   * then its events. Any day, today or gone by, closed and frozen too – as the ritual's answers. `undo` – what its „Cofnij” needs; null – it stands so already.
   */
  pastChange(day: string, act: PastAct): Promise<PastDone> {
    return this.serial(() =>
      this.planWrite(async (): Promise<PastDone> => {
        const now = this.clock.now()
        if (!isIsoDate(day) || day > logicalDayOf(now)) return { ok: false, why: PAST_TEXT.day }
        const read = await this.log.readDay(day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid } = await this.barDay(day, read, now)
        const before = ((await this.recordView(paths.day(day))) as Record<string, unknown> | undefined) ?? null
        const change = pastChange(ctx, state, before, act, now)
        if (typeof change === 'string') return { ok: false, why: change }
        if (!change.drafts.length) return { ok: true, hours: change.hours, undo: null }
        // „Usuń” takes the blocks' own attachments in the same edit (D410, T923), as every removal of a block.
        const files = act.k === 'remove' ? await this.attachmentsNow((list) => act.blocks.flatMap((id) => ownAttachmentIds(list, id))) : []
        if (!files) return { ok: false, why: ATTACHMENTS_UNREAD_TEXT }
        const gone = removalEdits(files, files.map((r) => String(r.id)), now)
        const step = await this.dayStep(day, before, change.after ?? before, () => this.writeOn(day, laid, change.drafts), gone)
        const attachments = attachmentUndoOf(gone, now)
        return step
          ? { ok: true, hours: change.hours, undo: { ...change.undo, day, written: step.written.map((e) => e.id), ...(attachments ? { attachments } : {}) } }
          : { ok: false, why: PAST_TEXT.folder }
      })
    )
  }

  /** „Cofnij” of `pastChange` (D1114), whole or not at all (`pastChangeBack`; refused for good – `clickGone`). */
  undoPastChange(u: PastUndo): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const read = await this.log.readDay(u.day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid } = await this.barDay(u.day, read, now)
        const before = ((await this.recordView(paths.day(u.day))) as Record<string, unknown> | undefined) ?? null
        const back = pastChangeBack(ctx, state, before, u, now)
        if (typeof back === 'string') return { ok: false, why: back, code: 'clickGone' as const }
        const undo = u.attachments
        const files = undo ? await this.attachmentsNow(() => undo.ids) : []
        if (!files) return { ok: false, why: ATTACHMENTS_UNREAD_TEXT }
        const step = await this.dayStep(u.day, before, back.after ?? before, async () => (back.drafts.length ? await this.writeOn(u.day, laid, back.drafts) : []), undo ? restoreEdits(files, undo) : [])
        return step ? { ok: true, why: null } : { ok: false, why: PAST_TEXT.folder }
      })
    )
  }

  /** The attachments `pick` names as this computer sees them now (the list, trusted for a minute, only says which – T839); null – the list cannot be read now. */
  private async attachmentsNow(pick: (list: Attachment[]) => readonly string[]): Promise<Array<Record<string, unknown>> | null> {
    let raws: Array<Record<string, unknown>>
    try {
      raws = await this.collection('attachment')
    } catch {
      return null
    }
    const ids = new Set(pick(raws.flatMap((r) => attachmentFrom(r) ?? [])))
    const now = await Promise.all([...ids].map((id) => this.recordView(attachmentRel(id)).catch(() => undefined)))
    return now.filter((r): r is Record<string, unknown> => isPlainRecord(r))
  }

  /**
   * D1113 (D488, D490): „Zastosuj” of „Wstałeś później?” – what the card showed, whole or not at all, as one step like `wokeNow`: the day's file (the hours,
   * the lengths, the answer), then the starts by themselves taken back and the parks.
   */
  lateWake(day: string, shown: LateWakeShown): Promise<MorningDone<LateWakeUndo>> {
    return this.serial(() =>
      this.planWrite(async (): Promise<MorningDone<LateWakeUndo>> => {
        const now = this.clock.now()
        if (!isIsoDate(day) || day !== logicalDayOf(now)) return { ok: false, why: WOKE_TEXT.gone, code: 'gone' }
        const read = await this.log.readDay(day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid, dayFile } = await this.barDay(day, read, now)
        const before = ((await this.recordView(paths.day(day))) as Record<string, unknown> | undefined) ?? null
        const change = lateWakeChange(ctx, state, dayFile, before, shown)
        if (!change) return { ok: false, why: WOKE_TEXT.gone, code: 'gone' }
        const step = await this.dayStep(day, before, change.after, async () => (change.drafts.length ? await this.writeOn(day, laid, change.drafts) : []))
        return step ? { ok: true, text: lateWakeText(shown), undo: lateWakeUndoOf(ctx, before, change.after, shown, step.written) } : { ok: false, why: WOKE_TEXT.folder }
      })
    )
  }

  /** „Cofnij” of `lateWake`, whole or not at all (`lateWakeBack`; refused for good – `clickGone`). */
  undoLateWake(u: LateWakeUndo): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const read = await this.log.readDay(u.day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid } = await this.barDay(u.day, read, now)
        const before = ((await this.recordView(paths.day(u.day))) as Record<string, unknown> | undefined) ?? null
        const back = lateWakeBack(ctx, state, before, u, now)
        if (typeof back === 'string') return { ok: false, why: back, code: 'clickGone' as const }
        const step = await this.dayStep(u.day, before, back.after, async () => (back.drafts.length ? await this.writeOn(u.day, laid, back.drafts) : []))
        return step ? { ok: true, why: null } : { ok: false, why: WOKE_TEXT.folder }
      })
    )
  }

  /**
   * D1115: „Przesuń resztę o N min” of the bar's „Nachodzi na „X”” – the change of the button in „Dziś” (`restLate` – judged on the day as it is at the
   * click), whole or not at all, as one step like `wokeNow`: the day's file, then the starts by themselves taken back (D1082).
   */
  shiftRest(day: string, shown: RestLateShown): Promise<RestLateDone> {
    return this.serial(() =>
      this.planWrite(async (): Promise<RestLateDone> => {
        const now = this.clock.now()
        if (!isIsoDate(day) || day !== logicalDayOf(now)) return { ok: false, why: REST_LATE_GONE, code: 'gone' }
        const read = await this.log.readDay(day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid } = await this.barDay(day, read, now)
        const rd = rdFrom(await this.recordView(paths.settings))
        // With the energy's module as the line counted it: a block the axis assumes is moved from its plan's place (T6089).
        const energy = { enabled: rd.general.modules.energy }
        const before = ((await this.recordView(paths.day(day))) as Record<string, unknown> | undefined) ?? null
        const r = restLate({ ctx, state, energy }, before, shown, rd.settings)
        if (!r) return { ok: false, why: REST_LATE_GONE, code: 'gone' }
        const step = await this.dayStep(day, before, r.after, async () => (r.drafts.length ? await this.writeOn(day, laid, r.drafts) : []))
        return step ? { ok: true, text: r.text, undo: restLateUndoOf(ctx, before, r, step.written.map((e) => e.id)) } : { ok: false, why: WOKE_TEXT.folder }
      })
    )
  }

  /** „Cofnij” of `shiftRest` (D1115), whole or not at all (`restLateBack`; refused for good – `clickGone`). */
  undoShiftRest(u: RestLateUndo): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const read = await this.log.readDay(u.day)
        if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę' }
        const { ctx, state, laid } = await this.barDay(u.day, read, now)
        const before = ((await this.recordView(paths.day(u.day))) as Record<string, unknown> | undefined) ?? null
        const back = restLateBack(ctx, state, before, u, now)
        if (typeof back === 'string') return { ok: false, why: back, code: 'clickGone' as const }
        const step = await this.dayStep(u.day, before, back.after, async () => (back.drafts.length ? await this.writeOn(u.day, laid, back.drafts) : []))
        return step ? { ok: true, why: null } : { ok: false, why: WOKE_TEXT.folder }
      })
    )
  }

  /**
   * A change of one day in both its places as one step: the file (`editStep` – laid whole, or taken out: null, nothing is written; one waiting for the
   * folder counts as laid, D552), then its events. Events that could not be written take the file back before the error goes on. `also` – records that
   * go with the file (the attachments of a removed block): laid in the same edit after it (T923), its answer decides (T931).
   */
  private async dayStep(day: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, events: () => Promise<AnyEvent[]>, also: readonly EditIn[] = []): Promise<{ written: AnyEvent[] } | null> {
    const entry = after && recordEdit(paths.day(day), before, after)
    const step = entry && (await this.editStep([entry, ...also.map((e) => ({ ...e, after: [0] }))], true))
    if (step && step.withdrawn.has(step.ids[0]!)) return null
    try {
      return { written: await events() }
    } catch (e) {
      const backs: EditIn[] = []
      for (const x of entry ? [entry, ...also] : []) {
        const back = backOf(x, ((await this.recordView(x.rel)) as Record<string, unknown> | undefined) ?? null)
        if (back) backs.push(back)
      }
      if (backs.length) await this.editStep(backs, true).catch((x) => this.o.log?.('error', `dzień ${day}: plik nie wrócił po błędzie logu (${errorText(x)})`))
      throw e
    }
  }

  /**
   * „Cofnij” of `groupLog` (D529): an `undo` of each of its events (`groupLogUndo`); `restored` – the blocks undone, `kept` – begun since (or their rest moved,
   * D1040). Its refusal carries `code: 'clickGone'` (final – the window lets the change go); a log not read whole – none (try again).
   */
  async undoGroupLog(day: string, ids: readonly string[]): Promise<DayActionResult & { restored: string[]; kept: string[] }> {
    const made: { restored: string[]; kept: string[] } = { restored: [], kept: [] }
    const r = await this.dayAction(day, (state, now, ctx) => {
      const u = groupLogUndo(state, ctx.events, ids, now, ctx.restMoved)
      // A refusal of the day's log (frozen, the events gone or not the group's) is final – `clickGone`, as „Cofnij” of a click; a log not readable now is not.
      if (typeof u === 'string') return { why: u, code: 'clickGone' }
      Object.assign(made, { restored: u.restored, kept: u.kept })
      return u.drafts
    })
    return { ...r, ...made }
  }

  /**
   * „Zastosuj szablon” (D540–D552) as ONE step (`serial`; a leader's pass that overlaps it writes nothing – `planWrite`): every day's log read
   * first (one not read whole – nothing at all is written); the entries queued whole or not at all (T1959) with the facts owed to each day
   * noted (`owe`), then laid (`EditQueue.applyStep`) – one that did not go in taken out in the same turn, with why; one that waits for the
   * folder stays (D552). The facts are written by the turn of the queue that lays an entry (`settleOwed` – now, or once the folder is back),
   * on the plan the folder holds (`templateDoneDrafts`); a frozen day is graded again (D550). A day stands whole – blocks and facts – or is
   * as before.
   */
  async applyTemplateDays(entries: EditIn[], asks: ReadonlyArray<{ day: string; ids: readonly string[]; entry: number; template?: string; choice?: unknown }>): Promise<TemplateApplied> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const today = logicalDayOf(now)
        for (const ask of asks) {
          const e = entries[ask.entry]
          if (!isIsoDate(ask.day) || ask.day > today || !e || e.rel !== paths.day(ask.day)) throw new Error('zły dzień zmiany szablonu')
          const read = await this.log.readDay(ask.day)
          if (!read.complete && !read.away) throw new Error(`nie wszystkie logi dnia ${ask.day} są teraz czytelne – spróbuj za chwilę`)
        }
        const ids = await this.enqueue(entries, true)
        // Noted before the entries are laid: the turn that lays one (this one, or a check's) writes its facts.
        const noted = await this.oweEdit((all) => [...all, ...asks.map((a): OwedFacts => ({ entry: ids[a.entry]!, day: a.day, ids: [...a.ids], ...(a.template ? { template: a.template } : {}), ...(a.choice !== undefined ? { choice: a.choice } : {}), at: now }))])
        if (!noted) {
          await this.queue.withdraw(ids)
          throw new Error('nie da się teraz zapamiętać zaliczeń (plik stanu nieczytelny) – nic nie zapisano')
        }
        const r = await this.queue.applyStep(this.records, ids, true)
        const outcomes: StepOutcome[] = this.outcomesOf(ids, entries, r.outcomes).map((o, i) => (r.withdrawn.has(ids[i]!) ? { id: o.id, status: 'withdrawn' as const, why: withdrawnWhy(o) } : o))
        const owed = this.owedList()
        const facts = asks.map((a): TemplateDayFacts => {
          const id = ids[a.entry]!
          const done = owed.find((x) => x.entry === id)?.done
          if (done) return { day: a.day, written: done.written, taken: done.taken, skipped: done.skipped, closed: done.closed, regradeFailed: done.regradeFailed, regradeLater: done.regradeLater }
          // Taken out – nothing to say; waiting for the folder (or for its facts at the next run of the queue) – owed.
          return { day: a.day, written: [], taken: [], skipped: [], closed: false, ...(r.withdrawn.has(id) ? {} : { pending: id }) }
        })
        return { outcomes, facts }
      })
    )
  }

  private owedRun: Promise<unknown> = Promise.resolve()

  /**
   * The facts owed to entries of „Zastosuj” no longer in the queue (D552, T1960) – called in the turn of every run of the queue: on the plan
   * the folder holds (`barDay` with the folder's file), only of the blocks gone by that are in it (`templateDoneDrafts` – an entry taken out
   * left none there: nothing is written), a frozen day graded again (D550). A day whose logs cannot be read whole now waits for the next run.
   * What became of them is kept for the step and its „Cofnij” a day (`done`).
   */
  private settleOwed(): Promise<void> {
    const run = this.owedRun.then(async () => {
      const now = this.clock.now()
      const all = this.owedList()
      const due = all.filter((f) => !f.done && !this.queue.pending.some((e) => e.id === f.entry))
      const old = all.filter((f) => f.done && now - f.at > OWED_KEEP_MS)
      if (!due.length && !old.length) return
      const settled = new Map<string, NonNullable<OwedFacts['done']>>()
      await this.planWrite(async () => {
        let inp: Inputs | null = null
        const game = this.lazyGame(due.map((f) => f.day), now)
        for (const f of due) {
          try {
            const read = await this.log.readDay(f.day)
            if (!read.complete && !read.away) continue
            inp ??= await this.inputs(true)
            const { ctx, state, laid } = await this.barDay(f.day, read, now, false, null, await this.dayFile(f.day), inp)
            const d = templateDoneDrafts(ctx, state, f.ids, now)
            const written = d.drafts.length || laid.length ? (await this.writeOn(f.day, laid, d.drafts)).map((e) => e.id) : []
            const g = d.taken.length && state.facts.frozen ? await this.regrade(f.day, now, game) : null
            settled.set(f.entry, { written, taken: d.taken, skipped: d.skipped, closed: state.facts.closed != null || state.facts.frozen != null, regradeFailed: g?.why ?? null, regradeLater: g?.later ?? false })
          } catch (e) {
            this.o.log?.('error', `zastosuj szablon ${f.day}: zaliczenia czekają (${errorText(e)})`)
          }
        }
      })
      await this.oweEdit((list) => list.filter((f) => !old.some((x) => x.entry === f.entry)).map((f) => (settled.has(f.entry) ? { ...f, done: settled.get(f.entry)! } : f)))
    })
    this.owedRun = run.catch(() => undefined)
    return run
  }

  /** The facts owed (D552), as this computer's state folder holds them (a file that cannot be read – none now). */
  private owedList(): OwedFacts[] {
    try {
      return this.stateItems<OwedFacts>(OWED_FILE, 'owed').filter((f) => !!f && typeof f.entry === 'string' && typeof f.day === 'string' && Array.isArray(f.ids))
    } catch {
      return []
    }
  }

  private oweEdit(change: (list: OwedFacts[]) => OwedFacts[]): Promise<boolean> {
    return this.stateEdit<OwedFacts>(OWED_FILE, 'owed', change)
  }

  /** The game's inputs of the days, read once and only when a day is graded again (inside its `regrade` – a failure is that day's). */
  private lazyGame(days: readonly string[], now: number): () => Promise<(day: string) => GameDayInput> {
    let got: Promise<(day: string) => GameDayInput> | null = null
    return () => (got ??= this.gameInputs([...days].sort()[0] ?? logicalDayOf(now), logicalDayOf(now)))
  }

  /**
   * Whether „Cofnij” of „Zastosuj” may take back the facts it wrote (`templateDoneUndo` on each day as the bar shows it): the blocks that
   * stay as they are (another event of the block since – D313), or a refusal of any day (then nothing is taken back).
   */
  judgeTemplateUndo(asks: ReadonlyArray<{ day: string; written: readonly string[]; pending?: string }>): Promise<{ ok: true; kept: Array<{ day: string; blocks: string[] }> } | { ok: false; why: string }> {
    return this.serial(async () => {
      const now = this.clock.now()
      const inp = await this.inputs(true)
      const kept: Array<{ day: string; blocks: string[] }> = []
      for (const a of asks) {
        const j = await this.undoJudged(a.day, this.writtenOf(a), now, inp)
        if (typeof j === 'string') return { ok: false as const, why: j }
        kept.push({ day: a.day, blocks: j.u.kept })
      }
      return { ok: true as const, kept }
    })
  }

  /** The facts of a day of „Zastosuj” as they stand now: those its entry, laid since it waited (D552), got; else what the window keeps. */
  private writtenOf(a: { written: readonly string[]; pending?: string }): readonly string[] {
    if (!a.pending) return a.written
    if (this.queue.pending.some((e) => e.id === a.pending)) return []
    return this.owedList().find((f) => f.entry === a.pending)?.done?.written ?? a.written
  }

  /**
   * „Cofnij” of „Zastosuj” as ONE step (`serial`, `planWrite`): every day judged first (a refusal, or blocks kept other than the window was
   * told – nothing is taken back). A day whose entry still waits for the folder (D552): the entry taken out of the queue, its facts owed
   * gone – nothing else to take back. The other days' inverses queued whole and laid (`editStep`): one that went in – the facts of the
   * blocks no longer in the plan the folder holds undone, a block still there keeps them (`stayed`); one that did not – taken out, the facts
   * stay, the day stays in the line (`notUndone`, why in the outcome). An exception while writing puts all of it back (the undos undone, the
   * inverses the other way – one turn of the queue), so „Cofnij” can be tried again. A closed day counts again (D550).
   */
  async undoTemplateDays(entries: EditIn[], asks: ReadonlyArray<{ day: string; written: readonly string[]; entry: number | null; pending?: string }>, kept: ReadonlyArray<{ day: string; blocks: readonly string[] }>): Promise<TemplateUndoneIn> {
    return this.serial(() =>
      this.planWrite(async () => {
        const now = this.clock.now()
        const inp = await this.inputs(true)
        const judged: Array<{ ask: (typeof asks)[number]; j: UndoJudged }> = []
        for (const ask of asks) {
          const j = await this.undoJudged(ask.day, this.writtenOf(ask), now, inp)
          if (typeof j === 'string') return { ok: false as const, why: j }
          const told = new Set(kept.find((k) => k.day === ask.day)?.blocks ?? [])
          if (j.u.kept.length !== told.size || j.u.kept.some((b) => !told.has(b))) return { ok: false as const, why: 'dzień zmienił się w międzyczasie – spróbuj jeszcze raz' }
          if (ask.entry != null && entries[ask.entry]?.rel !== paths.day(ask.day)) return { ok: false as const, why: 'zły dzień' }
          judged.push({ ask, j: { ...j, pending: !!ask.pending && this.queue.pending.some((e) => e.id === ask.pending) } })
        }
        const undone: Array<{ day: string; blocks: string[]; stayed: string[] }> = []
        const notUndone: string[] = []
        // A day still waiting: its entry out (the facts owed go with it at the next run – nothing of it is in the folder).
        const waits = judged.filter((x) => x.j.pending)
        const out = waits.length ? await this.queue.withdraw(waits.map((x) => x.ask.pending!)) : new Set<string>()
        const skip = new Set<number>()
        for (const { ask } of waits) {
          if (ask.entry != null) skip.add(ask.entry)
          if (out.has(ask.pending!)) undone.push({ day: ask.day, blocks: [], stayed: [] })
          else notUndone.push(ask.day)
        }
        if (out.size) await this.oweEdit((list) => list.filter((f) => !out.has(f.entry)))
        const send = entries.flatMap((e, i) => (skip.has(i) ? [] : [{ e, i }]))
        const step = send.length ? await this.editStep(send.map((x) => x.e), false) : { ids: [], outcomes: [], withdrawn: new Set<string>() }
        const outcomes: StepOutcome[] = entries.map(() => ({ id: '', status: 'applied' as const }))
        send.forEach((x, k) => (outcomes[x.i] = step.withdrawn.has(step.ids[k]!) ? { id: step.ids[k]!, status: 'withdrawn', why: withdrawnWhy(step.outcomes[k]) } : step.outcomes[k]!))
        const wrote = new Map<string, string[]>()
        try {
          for (const { ask, j } of judged) {
            if (j.pending) continue
            if (ask.entry != null && outcomes[ask.entry]?.status !== 'applied') {
              notUndone.push(ask.day)
              continue
            }
            const read = await this.log.readDay(ask.day)
            const { ctx, laid } = await this.barDay(ask.day, read, now, false, null, await this.dayFile(ask.day), inp)
            const inPlan = new Set(ctx.plan.map((b) => b.id))
            const gone = j.u.undone.filter((b) => !inPlan.has(b))
            const drafts = j.u.drafts.filter((d) => gone.includes(j.blockOf.get(String(d.target)) ?? ''))
            if (drafts.length || laid.length) wrote.set(ask.day, (await this.writeOn(ask.day, laid, drafts)).map((e) => e.id))
            undone.push({ day: ask.day, blocks: gone, stayed: j.u.undone.filter((b) => inPlan.has(b)) })
          }
        } catch (e) {
          const left: string[] = []
          for (const [day, ids] of wrote) {
            if (!ids.length) continue
            await this.writeOn(day, [], ids.map((target): TimerDraft => ({ k: 'undo', at: now, target, reason: 'user' }))).catch((x) => left.push(`zaliczenia ${day} (${errorText(x)})`))
          }
          // The inverses that went in, the other way – one turn of the queue for all of them.
          const backs: EditIn[] = []
          for (const [k, x] of send.entries()) {
            if (outcomes[x.i]?.status !== 'applied') continue
            const cur = await this.records.read(x.e.rel)
            const b = backOf(x.e, cur.status === 'ok' ? cur.value : null)
            if (b) backs.push(b)
            void k
          }
          if (backs.length) {
            const r = await this.editStep(backs, false).catch(() => null)
            if (!r || r.withdrawn.size) left.push('plan')
          }
          return { ok: false as const, why: left.length ? `${errorText(e)}; nie przywrócono: ${left.join(', ')}` : errorText(e) }
        }
        await this.oweEdit((list) => list.filter((f) => !asks.some((a) => a.pending === f.entry)))
        const closed: string[] = []
        const regradeLater: string[] = []
        const regradeFailed: string[] = []
        const game = this.lazyGame(judged.map((x) => x.ask.day), now)
        for (const { ask, j } of judged) {
          if (!j.closed || !undone.some((x) => x.day === ask.day && x.blocks.length)) continue
          if (!j.frozen) {
            closed.push(ask.day)
            continue
          }
          const g = await this.regrade(ask.day, now, game)
          if (!g) closed.push(ask.day)
          else (g.later ? regradeLater : regradeFailed).push(ask.day)
        }
        return { ok: true as const, outcomes, undone, notUndone, closed, regradeLater, regradeFailed }
      })
    )
  }

  /** A day's facts of „Zastosuj” judged for their „Cofnij” on the day as the bar shows it (a text – refused, why). */
  private async undoJudged(day: string, written: readonly string[], now: number, inp: Inputs): Promise<Omit<UndoJudged, 'pending'> | string> {
    if (!isIsoDate(day)) return 'zły dzień'
    const read = await this.log.readDay(day)
    if (!read.complete && !read.away) return `nie wszystkie logi dnia ${day} są teraz czytelne – spróbuj za chwilę`
    const { ctx, state } = await this.barDay(day, read, now, false, null, undefined, inp)
    const u = templateDoneUndo(state.facts, ctx.events, written, this.o.computer, now)
    if (typeof u === 'string') return u
    const blockOf = new Map(ctx.events.flatMap((e) => (written.includes(e.id) ? [[e.id, String((e as { block?: unknown }).block)] as const] : [])))
    return { u, closed: state.facts.closed != null || state.facts.frozen != null, frozen: state.facts.frozen != null, blockOf }
  }

  /**
   * The runs of a day's blocks in the foreground on the day as the bar shows it (`barDay` – with the ends the app's close made): what „coś
   * trwało” of „Zastosuj” is judged on in the window, the same as in its step (D547, T1951).
   */
  async dayRuns(day: string): Promise<DayRun[] | null> {
    if (!isIsoDate(day)) return null
    const read = await this.log.readDay(day)
    if (!read.complete && !read.away) return null
    const { state } = await this.barDay(day, read, this.clock.now())
    return foregroundRuns(state.facts, day, state.blocks)
  }

  /** Which step on the plans is under way (they may nest – the facts owed, written in a step's turn): a leader's pass that overlaps one writes nothing. */
  private planWrites = 0
  private planDepth = 0

  private async planWrite<T>(run: () => Promise<T>): Promise<T> {
    this.planWrites++
    this.planDepth++
    try {
      return await run()
    } finally {
      this.planDepth--
      this.planWrites++
    }
  }

  /**
   * D550: a frozen day whose facts „Zastosuj” changed (or took back) is graded again by these rules up to every event of it now – from the
   * folder's files, as `freezeTasks` grades (`dayContext`), only with its logs read whole: a line of grades and a `day.freeze` counting more
   * events than the one before (`betterFreeze`). Null – done (graded now, or nothing to do: not frozen, graded already up to now) – off the
   * list; else why it could not be now and whether the day is on the list for a later check (`later`, `regradeDue`). The game's inputs are
   * read inside (a failure is this day's). A failure of the log's write after the event is in the journal is no failure.
   */
  private async regrade(day: string, now: number, game?: () => Promise<(day: string) => GameDayInput>): Promise<{ why: string; later: boolean } | null> {
    try {
      const read = await this.log.readDay(day)
      if (!read.complete) return await this.regradeLater(day, 'nie wszystkie logi dnia są teraz czytelne')
      const was = foldFacts(gridOf(day), read.events).frozen
      const know = { ...read.lastByComputer }
      if (was && !Object.keys(know).every((c) => was.know[c] === know[c])) {
        const input = (await (game ? game() : this.gameInputs(day, logicalDayOf(now))))(day)
        const grade = await (this.o.worker ?? inProcess).run({ kind: 'grade', ctx: await this.dayContext(day, read, now), know, game: input })
        const line = { day, at: now, v: this.rulesVersion, how: was.how, know, missing: was.missing, grade }
        await this.appendGrade(day, line)
        this.append({ id: derivedId(day, 'freeze', this.o.computer, 'regrade', String(know[this.o.computer] ?? -1)), day, dom: 'game', k: 'day.freeze', at: now, how: was.how, know, missing: was.missing, grade })
        await this.log.flush().catch(() => undefined)
      }
      await this.stateEdit<string>(REGRADE_FILE, 'days', (days) => days.filter((d) => d !== day))
      return null
    } catch (e) {
      return this.regradeLater(day, errorText(e))
    }
  }

  /** A day to be graded again at a later check (T1952) – this computer wrote its facts; `later` – only when the list took it (T1961). */
  private async regradeLater(day: string, why: string): Promise<{ why: string; later: boolean }> {
    const later = await this.stateEdit<string>(REGRADE_FILE, 'days', (days) => (days.includes(day) ? days : [...days, day])).catch(() => false)
    return { why, later }
  }

  private stateWrites = new Map<string, Promise<unknown>>()

  /**
   * A list in a JSON file of this computer's state folder (`regrade.json`, `owed.json`) changed by `change`, one change of a file at a time
   * (as `markCelebrated`); a file that cannot be read is never written over (said in the log). True – the list is as `change` made it.
   */
  private stateEdit<T>(file: string, key: string, change: (items: T[]) => T[]): Promise<boolean> {
    const run = (this.stateWrites.get(file) ?? Promise.resolve()).then(async () => {
      let items: T[]
      try {
        items = this.stateItems<T>(file, key)
      } catch (e) {
        this.o.log?.('error', `${file} nieczytelny – nie zapisuję (${errorText(e)})`)
        return false
      }
      const next = change(items)
      if (JSON.stringify(next) === JSON.stringify(items)) return true
      await mkdir(this.o.stateDir, { recursive: true })
      await writeFileAtomic(join(this.o.stateDir, file), JSON.stringify({ [key]: next }))
      return true
    })
    this.stateWrites.set(file, run.catch(() => false))
    return run
  }

  /** The items of a list in a JSON file of the state folder: none – no file; a file that cannot be read or parsed throws. */
  private stateItems<T>(file: string, key: string): T[] {
    let text: string
    try {
      text = readFileSync(join(this.o.stateDir, file), 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw e
    }
    const v = JSON.parse(text) as Record<string, unknown>
    const list = v?.[key]
    if (!Array.isArray(list)) throw new Error(`${file}: brak listy`)
    return list as T[]
  }

  /**
   * The days `regradeLater` left (D550, T1952), graded again – at a check, unless a step on the plans runs (`stale`) or the day's file still
   * waits in the queue (its blocks are not in the folder yet).
   */
  private async regradeDue(now: number, stale: () => boolean): Promise<void> {
    let days: string[]
    try {
      days = this.stateItems<string>(REGRADE_FILE, 'days').filter((d) => typeof d === 'string')
    } catch {
      return
    }
    for (const day of days) {
      if (stale()) return
      if (this.queue.pending.some((e) => e.rel === paths.day(day))) continue
      await this.regrade(day, now)
    }
  }

  /**
   * The CSV export (spec „Eksport CSV”, D300): the days from `from` to `to` as this computer sees them (with your queued
   * edits; a day nobody worked has no rows), three files to `dir`, counted and written by the helper process.
   */
  async exportCsv(from: string, to: string, dir: string, at = this.clock.now()): Promise<string[]> {
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw new Error('zły zakres dat')
    const rd = rdFrom(await this.recordView(paths.settings))
    const routines = (await this.collection('routine')).map(routineFrom).filter((r): r is Routine => !!r)
    const requests = (await this.collection('request')).map(requestFrom).filter((r): r is RequestRecord => !!r)
    const inp = await this.inputs(true)
    const days: CsvDay[] = []
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const read = await this.log.readDay(d)
      if (!read.complete) throw new Error(`log dnia ${d} jest teraz nieczytelny – spróbuj za chwilę`)
      if (!read.events.length) continue
      const ctx = await this.ownContext(d, read, at, inp)
      days.push({ ctx, names: { rd, settings: ctx.snapshot.settings, routines, requests } })
    }
    return (this.o.worker ?? inProcess).run({ kind: 'csv', days, dir })
  }

  /** The days the morning shows to close (spec); `ritualFrom` – the first day with the ritual (null: none yet, T482). */
  async unclosedDays(ritualFrom: string | null, at = this.clock.now()): Promise<Array<{ date: string; presence: boolean }>> {
    if (ritualFrom == null) return []
    const today = logicalDayOf(at)
    const days: DayLog[] = []
    for (let i = 1; i <= Math.ceil(CLOSE_WINDOW_H / 24) + 1; i++) {
      const date = addDays(today, -i)
      // A day whose logs cannot all be read now is not taken for closed nor for open: it waits for the next look.
      const read = await this.log.readDay(date).catch(() => null)
      if (read?.complete) days.push({ date, events: read.events })
    }
    return unclosedDays(days, today, at, ritualFrom)
  }

  /**
   * An action on a day's log judged on the day as you see it now – as the bar shows it (`barDay`, D345) – (a text:
   * refused, why; a `DayRefusal` – with its code, T5200), one at a time like clicks.
   */
  private dayAction(day: string, act: (state: DayState, now: number, ctx: DayContext) => TimerDraft[] | string | DayRefusal): Promise<DayActionResult> {
    const run = async (): Promise<DayActionResult> => {
      if (!isIsoDate(day)) return { ok: false, why: 'zły dzień', confirm: null }
      const now = this.clock.now()
      const read = await this.log.readDay(day)
      if (!read.complete && !read.away) return { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', confirm: null }
      const { ctx, state, laid } = await this.barDay(day, read, now)
      const r = act(state, now, ctx)
      if (typeof r === 'string') return { ok: false, why: r, confirm: null }
      if (!Array.isArray(r)) return { ok: false, why: r.why, confirm: null, code: r.code, ...(r.detail ? { detail: r.detail } : {}) }
      const written = r.length ? await this.writeOn(day, laid, r) : []
      return { ok: true, events: r, confirm: null, written: written.map((e) => e.id) }
    }
    return this.serial(run)
  }

  /**
   * OneDrive's conflict copies of the records (spec „Kopie konfliktowe OneDrive są porównywane po treści”): the same
   * content goes, fields only one side has join, both versions go to the history; fields different on both sides stay
   * a question (`copyConflicts`) until you answer it. Every folder of records, the days of this year and the next.
   */
  private async joinCopies(day: string): Promise<void> {
    const year = Number(day.slice(0, 4))
    // Last year's days too (a copy of 31.12 seen on 1.01).
    const dirs = ['', ID_COLLECTIONS.template, ID_COLLECTIONS.schedule, ID_COLLECTIONS.request, ID_COLLECTIONS.routine, ID_COLLECTIONS.series, ID_COLLECTIONS.allDay, ID_COLLECTIONS.attachment, `days/${year - 1}`, `days/${year}`, `days/${year + 1}`]
    const scanned = new Set(dirs)
    const seen = new Set<string>()
    for (const dir of dirs) {
      let copies: Array<{ copy: string; canonical: string }>
      try {
        copies = await this.records.conflictCopies(dir)
      } catch {
        // A folder that cannot be listed now: its questions stay as they were.
        for (const k of this.copyConflicts.keys()) if ((k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '') === dir) seen.add(k)
        continue
      }
      for (const c of copies) {
        seen.add(c.copy)
        const r = await this.joinOne(c.copy, c.canonical)
        if (r === 'waits') continue
        if (r.joined) this.copyConflicts.delete(c.copy)
        else if (r.conflicts.length) this.copyConflicts.set(c.copy, { canonical: c.canonical, conflicts: r.conflicts })
      }
    }
    // A question goes only when its folder was looked at and the copy is not there any more (joined, removed).
    const dirOf = (rel: string) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '')
    for (const k of [...this.copyConflicts.keys()]) if (scanned.has(dirOf(k)) && !seen.has(k)) this.copyConflicts.delete(k)
    for (const k of [...this.phoneWaits.keys()]) if (scanned.has(dirOf(k)) && !seen.has(k)) this.phoneWaits.delete(k)
  }

  /**
   * One conflict copy joined into its file in a turn of the queue (`answer` – your answer to its question; the joining and
   * the answer the same way, T4713). A phone decides in that turn whether the file is there (T4715 – a change of the sync laid
   * between a look outside the turn and the turn would go unseen): missing – its own copy (`-IPHONE-`, D885) waits for a
   * computer to keep it in the history (D889); another copy waits for the record's history fetched from OneDrive now (D837,
   * outside the turn – the fetch takes one), then a second turn decides again. 'waits' – not joined now (no connection, its
   * own copy), tried again later. A phone's change kept in the history (`kept`) is said by the window (D889). A computer: a phone's
   * copy of a record never seen here waits for its file (`waits`, T4714) at most `PHONE_COPY_WAIT_MS` of this computer settled with
   * the OneDrive process running and OneDrive bringing files (`PHONE_COPY_DELIVERY_MS`, T4753, T4756; counted from the first such look –
   * `phoneWaits`), then the leader keeps it in the history all the same (T4727, T4754).
   */
  private async joinOne(copy: string, canonical: string, answer?: (c: MergeConflict) => 'mine' | 'theirs'): Promise<Awaited<ReturnType<RecordStore['joinCopy']>> | 'waits'> {
    const now = this.clock.now()
    const delivering = this.deliveredAt != null && now - this.deliveredAt < PHONE_COPY_DELIVERY_MS
    // The process's last answer, as the settling counts it (T4756) – not the lagging `oneDriveRunning`.
    const counts = this.device !== 'phone' && (this.o.oneDriveProcess ?? this.o.oneDriveRunning)() && this.settle.settled(now) && delivering
    const since = this.phoneWaits.get(copy)
    // Only the leader keeps it after the wait (T4754): every computer looks at the copies – two would put the change in the history twice.
    // Another keeps waiting (its count goes on) – the copy is gone once the leader's removal comes, or it keeps it on taking the lead.
    const waited = counts && this.leader.iLead && since != null && now - since >= PHONE_COPY_WAIT_MS
    const turn = (fetched: boolean) =>
      this.queue.exclusive(async () => {
        if (this.device === 'phone' && (await this.records.read(canonical)).status === 'missing') {
          if (isPhoneCopy(copy)) return 'waits' as const
          if (!fetched) return 'fetch' as const
        }
        return this.records.joinCopy(copy, canonical, answer, waited)
      })
    let r = await turn(false)
    if (r === 'fetch') {
      const k = classify(canonical)
      // Not fetched now – also the fetch's own error (the phone's sync ending, T4805): it waits, tried again later.
      if (!k || !(await this.history.fetched(historyKey(k).kind, historyKey(k).id, true).catch(() => false))) return 'waits'
      r = await turn(true)
    }
    if (r === 'fetch' || r === 'waits') return 'waits'
    if (r.waits) {
      // Not settled, OneDrive not running: the wait starts again from the next look that counts.
      if (!counts || since == null) this.phoneWaits.set(copy, now)
      return 'waits'
    }
    this.phoneWaits.delete(copy)
    if (r.kept) {
      this.phoneKept.push({ rel: canonical, at: this.clock.now() })
      // Said by what decided (T4757): the wait over, or the record known to have been here (also when the wait was over then).
      if (r.kept === 'waited') this.o.log?.('warn', `kopia z telefonu ${copy}: pliku rekordu nie było w folderze danych przez ${PHONE_COPY_WAIT_MS / 60_000} min – zmiana w historii (D889, T4727)`)
      else this.o.log?.('info', `kopia z telefonu ${copy}: rekordu nie ma w folderze danych – zmiana w historii (D889)`)
    }
    return r
  }

  /**
   * The leader's deletion of attachments (D410, T806): at most once per `ATTACHMENT_SWEEP_MS`, every record removed 30
   * days ago or more – its folder attachments/<id>/ first, then the record (its last version stays in the history). A
   * listing that fails deletes nothing (unknown is never empty); a record that cannot be read now, is broken, or has an
   * edit of this computer still in the queue („Cofnij”) is left; each is read again before it goes, beside the queue
   * (`queue.exclusive`). Answers how many went. Only a computer sweeps (P-18): a phone that leads (D805) has the files only on
   * demand (T4063) – a folder it cannot see would be „removed” while its file stays on OneDrive with no record for good; record
   * and file stay both until a computer leads.
   */
  async attachmentSweep(now = this.clock.now(), problems: string[] = []): Promise<number> {
    if (this.device === 'phone') return 0
    if (this.lastAttachmentSweep != null && now - this.lastAttachmentSweep < ATTACHMENT_SWEEP_MS) return 0
    const dir = ID_COLLECTIONS.attachment
    // Tried again in an hour also after a listing that failed (no warning every 15 s; 30 days are not counted to the minute).
    this.lastAttachmentSweep = now
    const entries = await this.o.fs.list(join(this.o.dataDir, dir))
    const files = this.o.attachmentFiles ?? nodeAttachmentFiles
    let gone = 0
    for (const e of entries) {
      if (e.dir || !e.name.endsWith('.json')) continue
      const rel = `${dir}/${e.name}`
      const c = classify(rel)
      if (!c || c.conflict || c.kind !== 'attachment' || !c.id) continue
      const id = c.id
      if (this.queue.relsUnder(dir).includes(rel)) continue
      try {
        const done = await this.queue.exclusive(async () => {
          const r = await this.records.read(rel)
          const a = r.status === 'ok' ? attachmentFrom(r.value) : null
          if (!a || !purgeDue(a, now) || this.queue.relsUnder(dir).includes(rel)) return false
          await files.removeDir(this.o.dataDir, id)
          await this.records.remove(rel)
          return true
        })
        if (done) gone++
      } catch (err) {
        problems.push(`załącznik ${id}: ${String(err)}`)
      }
    }
    if (gone) this.o.log?.('info', `załączniki: usunięto ${gone} (30 dni po usunięciu)`)
    return gone
  }

  /**
   * The records whose file was gone from the data folder when a phone's change of them came (D889): kept in their history, said by
   * the window once – those of the last `PHONE_KEPT_MS`.
   */
  keptFromPhone(now = this.clock.now()): Array<{ rel: string; at: number }> {
    while (this.phoneKept.length && now - this.phoneKept[0]!.at > PHONE_KEPT_MS) this.phoneKept.shift()
    return [...this.phoneKept]
  }

  /**
   * Your answer to a conflict copy: „mine” – the file's values, „theirs” – the copy's; then the copy goes. Joined as `joinCopies`
   * joins (`joinOne`, T4713): a phone without the history of a record whose file is gone now – `HISTORY_AWAY` (the question
   * stays); its own copy of such a record waits for a computer – the question goes and the answer says so (`PHONE_COPY_LATER`,
   * T4750; the next looks leave the waiting copy without one). Answers what the window says then (null – nothing).
   */
  async resolveCopy(copyRel: string, choice: 'mine' | 'theirs'): Promise<string | null> {
    const q = this.copyConflicts.get(copyRel)
    if (!q) return null
    const r = await this.joinOne(copyRel, q.canonical, () => choice)
    if (r === 'waits') {
      if (this.device === 'phone' && !isPhoneCopy(copyRel)) throw new Error(HISTORY_AWAY)
      if (this.device === 'phone') {
        this.copyConflicts.delete(copyRel)
        return PHONE_COPY_LATER
      }
      return null
    }
    if (r.joined) this.copyConflicts.delete(copyRel)
    return null
  }

  /**
   * What the bar says quietly of the computers (A8-02, A8-07): OneDrive not running here, leading without it (the others'
   * questions may come too), a computer seen with a fresh presence that stopped refreshing it, a clock ahead. `battery` –
   * the main process's own (the power of this computer).
   */
  syncState(now = this.clock.now()): Omit<SyncState, 'battery' | 'backupFailed'> {
    const name = (p: Peer) => deviceName(p.presence)
    const oneDriveDown = !this.o.oneDriveRunning()
    // A phone off the foreground is silent as one closed (D805) – also one gone silent on it (`phoneSilent`, T4028): never „Brak zmian z iPhone”.
    const awake = this.peers.filter((p) => !countsClosed(p.presence) && !phoneSilent(p, now, !oneDriveDown))
    return {
      oneDriveDown,
      sharedWith: oneDriveDown && this.leader.iLead ? awake.map(name) : [],
      // Taken for asleep only as the rules of leading take it: with OneDrive running here and the computer settled (after a
      // wake the others' files come first).
      asleep: oneDriveDown || !this.settle.settled(now) ? [] : awake.filter((p) => this.freshSeen.has(p.presence.computer) && now - p.fileSeenAt >= SILENT_MS).map((p) => ({ id: p.presence.computer, name: name(p), since: p.fileSeenAt })),
      clockAhead: this.peers.filter((p) => this.presence.clockAhead.has(p.presence.computer)).map((p) => ({ id: p.presence.computer, name: name(p), minutes: Math.round(this.presence.clockAhead.get(p.presence.computer)! / 60_000) })),
      dayAhead: this.dayAhead,
      // Changes waiting: while the folder is away, or for long with it there (A3-07).
      unsynced: this.unavailable || (this.unsyncedSince != null && now - this.unsyncedSince >= UNSYNCED_SAY_MS) ? this.unsynced : 0,
      folderAway: this.unavailable
    }
  }

  /**
   * The bar's tones play here (spec „Włączony dźwięk gra na jednym komputerze”, A8-04); `recorders` – recording a lecture now.
   * `asUsed` – this phone counted as in use whatever its state (the notices planned for iOS, given as it leaves the foreground:
   * they ring while it lies locked unless a computer present has the sound – D806, D819; P-4).
   */
  soundHere(recorders: readonly string[], now = this.clock.now(), opts: { asUsed?: boolean } = {}): boolean {
    const own = this.presence.own
    const state = opts.asUsed ? 'used' : own.state
    return soundComputer({ now, self: { computer: this.o.computer, lastPresence: own.lastPresence, soundPresence: own.soundPresence, device: this.device, state }, peers: this.peers, leader: this.leader.leader, recorders, oneDriveRunning: this.o.oneDriveRunning() }) === this.o.computer
  }

  /**
   * The computers for the settings (A3-13): this one first, then every other that wrote a presence – when this computer
   * last saw its file change (its own clock), its state, whether it is forgotten, its „last presence” (kept when it is
   * forgotten: a change of it means it is used again), its device (a phone named „iPhone”, D800).
   */
  async computerList(now = this.clock.now()): Promise<ComputerRow[]> {
    const own = this.presence.own
    // As you see rd.json – your „Zapomnij” shows at once, before the folder holds it.
    const forgotten = rdFrom(await this.recordView(paths.settings).catch(() => undefined)).forgotten
    const oneDrive = this.o.oneDriveRunning()
    return [
      { id: this.o.computer, name: deviceName({ name: this.o.computerName, computer: this.o.computer, device: this.device }), self: true, seenAt: null, state: own.state, forgotten: false, lastPresence: own.lastPresence, device: this.device },
      ...this.presence.all().map((s) => {
        const f = forgotten[s.presence.computer]
        // A phone gone silent – „w tle” only as this computer takes it so (with OneDrive running here, T4037).
        return { id: s.presence.computer, name: deviceName(s.presence), self: false, seenAt: s.fileSeenAt, state: s.presence.state, forgotten: !!f && stillForgotten(f.lastPresence, s.presence.lastPresence), lastPresence: s.presence.lastPresence, device: s.presence.device ?? 'pc', phoneSilent: phoneSilent(s, now, oneDrive) }
      })
    ]
  }

  /**
   * The computers that wrote a presence, this one first (names as each computer calls itself); another computer present
   * (not forgotten) carries the version of its app – the warning of a long note (D388) needs it. A phone: named „iPhone”, with its `device`.
   */
  get computers(): Array<{ id: string; name: string; appVersion?: string; device?: Device }> {
    // Forgotten ones too: their names stay in the history and on the lectures they record (A3-13 review).
    const out: Array<{ id: string; name: string; appVersion?: string; device?: Device }> = [{ id: this.o.computer, name: deviceName({ name: this.o.computerName, computer: this.o.computer, device: this.device }), device: this.device }]
    for (const s of this.presence.all()) if (s.presence.computer !== this.o.computer) out.push({ id: s.presence.computer, name: deviceName(s.presence), device: s.presence.device ?? 'pc', ...(s.forgotten ? {} : { appVersion: s.presence.appVersion }) })
    return out
  }

  /**
   * Actions of the main window as events of a day's log (spec: facts you set live only in the log): only the kinds a
   * window may write, each checked as a line of the log before it is written; an action without its instant gets now. A
   * snapshot „od dziś” or of a change of type takes the settings in force at its instant (with your queued changes). The ids of the
   * events written, in their order (D587: „Gorszy dzień” keeps the id of the approval it wrote).
   */
  async userEvents(drafts: ReadonlyArray<Record<string, unknown>>): Promise<string[]> {
    const now = this.clock.now()
    const ready: EventDraft[] = []
    for (const d of drafts) {
      const k = String(d.k ?? '')
      // The end of a paused work block a switch to a regeneration day writes (`applyTypeChange`) – of no other rule, never as done.
      const dom = k === 'block.end' && d.rule === 'type' && d.done === false ? 'timer' : USER_EVENTS[k]
      if (!dom) throw new Error(`zdarzenie ${k} nie pochodzi z okna`)
      if (typeof d.day !== 'string' || !isIsoDate(d.day)) throw new Error(`zdarzenie ${k}: dzień`)
      const at = typeof d.at === 'number' && Number.isFinite(d.at) ? d.at : now
      const draft: EventDraft = { ...d, day: d.day, dom, k, at }
      delete draft.id
      if (k === 'day.snapshot') {
        if (!isDayTypeId(d.dayType)) throw new Error('zdarzenie day.snapshot: typ dnia')
        // Your own action: the settings with your own queued change (a change „od dziś” just made, also offline), with the
        // sessions of the type's template (D511 – the rule of the maximum of a day without sessions reads them).
        const inp = await this.inputs(true)
        draft.settings = snapshotSettings(daySettings(settingsOn(inp.changes, d.day, at), inp.templates, d.dayType, d.day))
      }
      const check = parseEvent(JSON.stringify({ ...draft, id: 'x', c: this.o.computer, n: 0, t: now, l: now, v: this.rulesVersion }))
      if (!check.ok || !isKnown(check.event)) throw new Error(`zdarzenie ${k}: ${check.ok ? 'nieznane' : check.why}`)
      ready.push(draft)
    }
    const ids = ready.map((d) => this.append(d).id)
    await this.log.flush()
    return ids
  }

  /** The events of the given kinds of every day of a month ('RRRR-MM'), as this computer sees them now. */
  async monthEvents(month: string, kinds: readonly string[]): Promise<AnyEvent[]> {
    const out: AnyEvent[] = []
    const want = new Set(kinds)
    for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) {
      const read = await this.log.readDay(d).catch(() => null)
      if (read) for (const e of read.events) if (want.has(e.k)) out.push(e)
    }
    return out
  }

  /** The end of the Windows session: the observation's end as one synchronous line in the journal, without fsync. */
  systemEnd(): void {
    // Asked and then ended (or asked in every window): one line.
    if (!this.observing) return
    const now = this.clock.now()
    if (this.atComputer) this.append({ day: logicalDayOf(now), dom: 'meta', k: 'observe.to', at: now, why: 'system' }, { system: true })
    this.observing = false
  }

  /** Closing the folder: the observation's end, the presence „closed”, everything written that can be. */
  async close(why: 'quit' | 'system' = 'quit'): Promise<void> {
    const now = this.clock.now()
    if (this.atComputer) this.append({ day: logicalDayOf(now), dom: 'meta', k: 'observe.to', at: now, why }, { system: why === 'system' })
    if (why === 'system') return
    this.presence.update({ state: 'closed' })
    await this.log.flush()
    await this.presence.tick(true).catch(() => undefined)
  }

  /**
   * Your own changes not yet in the folder (spec „N zmian zapisze się po powrocie folderu”, A3-07): your events not in its
   * logs (no bookkeeping of the app's own – A3-07 review) and the queue's edits waiting for the folder – none that waits for
   * your answer (`answerBound`: a question, one behind it for its file, one that goes with these – T927).
   */
  get unsynced(): number {
    const asked = this.queue.answerBound()
    return this.log.pendingEvents + this.queue.pending.filter((e) => !asked.has(e.id)).length
  }

  /**
   * The oldest of those changes (ms, null: none): one waiting longer than `UNSYNCED_SAY_MS` with the folder there (a file
   * held by OneDrive or an antivirus, a share failing) is said too – nothing pretends to be saved.
   */
  get unsyncedSince(): number | null {
    const asked = this.queue.answerBound()
    const times = [this.log.pendingSince, ...this.queue.pending.filter((e) => !asked.has(e.id)).map((e) => e.at)].filter((x): x is number => x != null)
    return times.length ? Math.min(...times) : null
  }

  /** The events of a day as this computer sees them now. */
  readDay(day: string): Promise<DayRead> {
    return this.log.readDay(day)
  }

  /** Whether an event of a day is known (for tests and the simulator). */
  static hasKind(events: readonly AnyEvent[], k: string): boolean {
    return events.some((e) => isKnown(e) && e.k === k)
  }
}
