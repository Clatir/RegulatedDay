/**
 * The data folder for the main window (E3): which folder this computer works in (chosen in the wizard, kept in its
 * config.json; RD_DATA_DIR wins in tests and the developer's version), whether it is open, and what the window reads and
 * does with it – the records with your queued edits laid over them, a day with its log, edits through the queue, actions
 * as events of the log, the questions of the queue, the history of records, the wizard's end.
 *
 * The folder's own work (presence, who leads, the leader's tasks, backups) stays in DataService; this only opens and
 * closes it and answers the window.
 */
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { BarCostClick, BarCostResult, BarFeltClick, BarFeltResult } from '@shared/widget'
import type { CheckinWriteResult } from '@shared/engine/checkin'
import type { QuickClock, AddLinkResult, AttachPrepared, AttachResult, AttachmentOpen, CaseDays, CloseResult, CloseUndone, ConfirmPastResult, GroupLogResult, GroupLogUndone, PastResult, QuickAddManyResult, QuickAddResult, QuickExtra, QuickUndoResult, TemplateApplyResult, TemplateDoneAsk, TemplateUndoAsk, TemplateUndoJudged, TemplateUndoResult, BackupRecord, CalibrationScreen, SeriesResult, ComputerRow, DataView, SearchCorpus, DayData, EditEntry, EditOutcome, EditQuestion, EventIn, FolderProbe, GameScreen, HistoryRecord, HistoryVersion, MovedTo, RawRecord, RemovedList, RequestCounters, RestoreOutcome, TimerIn, TimerResult, UnclosedDay, ZjazdPreview, ZjazdSaveResult, ZjazdSkipReason, ZjazdUndoDay, LateWakeResult, WokeNowResult } from '@shared/api'
import type { LateWakeShown, LateWakeUndo } from '@shared/engine/lateWakeApply'
import type { PastAct, PastUndo } from '@shared/engine/pastFix'
import type { WokeNowUndo } from '@shared/engine/wokeNow'
import type { RestLateShown, RestLateUndo } from '@shared/engine/restLate'
import type { CloseOptions, RitualValue, RitualView } from '@shared/engine/ritual'
import type { ResultCode } from '@shared/engine/timer'
import { blockFactsOf, casePlan, type CasesRitual } from '@shared/engine/cases'
import { newId } from '@shared/model/ids'
import { CASE_NOTE_MAX, DEFAULT_ESTIMATE_MIN, newRequest, newTask, requestFrom, type RequestRecord } from '@shared/model/requests'
import { pastTasksOf, type PastBlock, type PastTask, type TaskLike } from '@shared/similar'
import { dayWord, type QuickCategory } from '@shared/quickDates'
import { quickCategories } from '@shared/quickCategories'
import { NO_PERSON_NAME, quickEntry, quickPeopleOf, type QuickPeople } from '@shared/quickRequest'
import { LIST_MAX, quickUndoPartialText } from '@shared/quickList'
import { NOT_PLACED, notPlacedBefore, quickNowMin, QUICK_NOTHING_TEXT } from '@shared/quickSaid'
import { logicalClock } from '@shared/format'
import { settingsOn } from '@shared/model/settings'
import type { Answer, CloseHow, FeltCost } from '@shared/model/events'
import type { LoggedPools } from '@shared/model/categories'
import { deepEqual, diffRecords, editStands, inverseEdit, recordEdit } from '@shared/data/merge'
import { isRaw } from '@shared/data/dayEdits'
import { hasZjazdImport, sameDayFile, ZJAZD_SKIP_TEXT, zjazdDayRaw, zjazdSkipOf } from '@shared/import/zjazdDay'
import { zjazdDayFrom, type ZjazdDay, type ZjazdWarning } from '@shared/import/zjazdy'
import { dayFileFrom } from '@shared/model/plan'
import { classify, ID_COLLECTIONS, isPhoneCopy, paths, SETTINGS_FILE, type IdKind } from '@shared/data/paths'
import type { HolidayLookup } from '@shared/engine/createDay'
import { CSV_HEADERS } from '@shared/engine/csv'
import { reviewPrompt } from '@shared/engine/calibration'
import type { SideB } from '@shared/engine/sideB'
import type { StatsPeriod, StatsResult } from '@shared/engine/stats'
import type { DurationHistory } from '@shared/engine/durationHistory'
import type { GoalsView } from '@shared/engine/goals'
import { DAYS_VIEW_MAX, type DaysView, type WeekView } from '@shared/engine/week'
import type { MonthView } from '@shared/engine/calendarViews'
import { goalsPatchFrom, isMonth } from '@shared/model/goals'
import { keptOnRestore, rdFrom, type RdFile } from '@shared/model/rd'
import { deviceName, type Device } from '@shared/sync/presence'
import { requestCounters } from '@shared/engine/requests'
import type { AnyEvent } from '@shared/model/events'
import { logicalDayOf, placeLogical, weekStart } from '@shared/time/day'
import { addDays, isIsoDate } from '@shared/time/zone'
import { compareVersions } from '@shared/update'
import { oneLine } from '@shared/oneLine'
import { writeFileAtomic } from '../datastore/atomic'
import { attachmentFileRelOf, backupEntries, createUpdateBackup, fillAttachmentFiles, listBackups, readBackupFiles, restoreAttachmentFiles, restoreToFolder, type BackupInfo } from './backup'
import { addLink, attachmentImage, commitFiles, nodeAttachmentFiles, openAttachment, openAttachments, prepareCopies, prepareFiles, showAttachment, type AttachmentFiles, type AttachmentIo, type AttachmentShell, type MetaFetch, type PreparedFile } from './attachments'
import { attachmentFrom, ownerFrom, type AttachmentOwner } from '@shared/model/attachment'
import { dayContextOf } from '@shared/engine/context'
import { seriesFrom } from '@shared/model/series'
import { templateBlockAlive, templateFrom } from '@shared/model/plan'
import { BEHIND_QUESTION, type Outcome, type QueuedEdit } from './editQueue'
import type { DayRead } from './eventLog'
import { FILE_UNREAD_TEXT, UnknownRecordError, type DataFolder, type EditIn, type RestLateDone, type StepOutcome, type TimerClick } from './folder'
import type { DayRun } from '@shared/engine/templateApply'
import { nodeFs, rootGuarded, type DataFs } from './fsio'
import { HISTORY_AWAY } from './history'
import { historyKey, type RecordRead } from './records'
import { BarMorningPlan } from './morning'
import { seriesAnswer, seriesChange, seriesCreate, seriesEnd, seriesRemove, seriesUndo, type SeriesIo } from './series'
import { DataService, STOP_TIMEOUT_MS, type ServiceOptions } from './service'

/** A copy for a block whose record the window never wrote (`commitFiles`) goes after this (T839). */
export const PREPARED_MS = 10 * 60_000
const FOLDER_CHANGED = 'folder danych zmienił się w trakcie – plik nie został dołączony'
const EXPIRED = 'kopia pliku wygasła – dołącz go jeszcze raz'
/** How long a close waits for the copies whose records will never be written to go (best effort, T839). */
const CLOSE_DROP_MS = 300
/** 1.43.0: a count of `changed()` longer than this (ms, its own – not the checks before it in its turn) – a line in the log (the windows wait for it). */
export const CHANGED_SLOW_MS = 2000

/** No daily backup for this many days: the window warns (spec „po 3 dniach bez kopii także w oknie głównym”). */
export const BACKUP_STALE_DAYS = 3
/** The most days `caseDays` and `dayFiles` read at once (a guard; `caseDays`: today and later first). */
export const CASE_DAYS_MAX = 62
/** The most days gone by whose facts `caseDays` remembers (the oldest leave first). */
export const CASE_DAY_MEMO_MAX = 400

/**
 * The backups as the window shows them (A3-06): the last own failure, the newest daily backup and „none for 3 days” – 3
 * whole days from the newest one (made after 12:00 of its day), or without any from the folder's setup (a folder of a day
 * or two has none yet by right); not known yet (the first look at the backups comes with the first check) – no warning.
 */
export function backupStatus(b: { failed: { error: string } | null; lastOk: string | null; known?: boolean }, setupAt: number | null, now: number): DataView['backup'] {
  const since = b.lastOk ? placeLogical(b.lastOk, 12 * 60) : setupAt
  return { failed: b.failed?.error ?? null, lastOk: b.lastOk, stale: b.known !== false && since != null && now - since >= BACKUP_STALE_DAYS * 86_400_000 }
}

export interface HubOptions {
  userData: string
  computer: () => string
  computerName: string
  /** Windows' own id of this computer (its presence names it, A3-05). */
  windowsId?: () => string | null
  /** The device (T4001; default – a PC): the phone's host opens the folder as „phone” (D809). */
  device?: ServiceOptions['device']
  appVersion: string
  runId: string
  holidays: HolidayLookup
  idleSeconds: () => number
  /** The main window or the icon's panel has the focus (input then is not use). */
  appFocused?: () => boolean
  /** OneDrive runs in this session (the helper). */
  oneDriveRunning?: () => boolean
  /** The OneDrive process runs by the last answer (the unsettled state counts from it). */
  oneDriveProcess?: () => boolean
  /** A phone: when its last whole sync ended (T6899). */
  syncedAt?: () => number | null
  /** What this computer must hold against sleep (after every check). */
  onPower?: ServiceOptions['onPower']
  /** The versions that ran here (into the presence). */
  versions?: ServiceOptions['versions']
  log: (level: 'info' | 'warn' | 'error', msg: string, e?: unknown) => void
  writeGuardPlan: boolean
  extraBackupDir: () => string | null
  /** The version that ran here before this one (config.json): a newer one backs the folder up before opening it. */
  previousVersion: () => string | null
  /** The folder opened by this version, its backup before the update there (config.json's `dataVersion`, A3-17). */
  dataOpened?: (version: string) => void
  /** Something the window shows changed (the hub tells it once per change of what it would read). */
  onChange: () => void
  /** Starts the folder's service (tests: a slow or failing folder). */
  start?: (o: ServiceOptions) => Promise<DataService>
  /** The helper process for the heavy work (T190). */
  worker?: ServiceOptions['worker']
  /** The first day of the ritual (none before its screens, T482). */
  ritualFrom?: string | null
  /** The ritual's screens: its first day from rd.json (D320). */
  ritualScreens?: boolean
  /** The first day in the game (none before its screens, T492). */
  gameFrom?: string | null
  /** The game's screens: its first day from rd.json (T509). */
  gameScreens?: boolean
  /** This computer now works in another folder (a whole backup restored into a new one): its config remembers it. */
  onFolder?: (dir: string) => void
  /**
   * What attachments need of Electron (D410): `shell` opens files and links, `fetchMeta` reads a page's title and icon
   * (a session of its own); `files` – the files in the folder (tests: faulty). Images go to the window by their own scheme
   * (`attachmentImage`, T837).
   * Without `shell` nothing opens (the answer says so).
   */
  attachments?: { shell?: AttachmentShell; fetchMeta?: MetaFetch; files?: AttachmentFiles }
}

/** `a` is a newer version than `b` (versions that cannot be compared: no). */
function isNewer(a: string, b: string): boolean {
  try {
    return compareVersions(a, b) > 0
  } catch {
    return false
  }
}

/** The questions of conflict copies have ids of their own (the copy's path after this). */
const COPY_PREFIX = 'copy:'

/**
 * The names of the two versions in the phone's questions (D836, D884; T4483, T4485): this phone, and the computer whose save a
 * file holds – one not known by its presence is „komputer”. Both versions of one device: the file's is „(teraz)” (T4486).
 */
const THIS_PHONE_SIDE = 'ten telefon'
const UNKNOWN_COMPUTER_SIDE = 'komputer'
const FILE_NOW = ' (teraz)'

/** The two names of a question: the file's side marked „(teraz)” when both are the same device (never two equal names). */
function sidesOf(mine: string, theirs: string, fileIs: 'mine' | 'theirs'): { mine: string; theirs: string } {
  if (mine !== theirs) return { mine, theirs }
  return fileIs === 'mine' ? { mine: mine + FILE_NOW, theirs } : { mine, theirs: theirs + FILE_NOW }
}

/** A record's own stamp of its last save (written with every edit), or null. */
const stampOf = (r: RecordRead | null): number | null => (r?.status === 'ok' && typeof r.value.updatedAt === 'number' ? r.value.updatedAt : null)

/**
 * The fields a question shows: a conflict – yours and theirs; a removal of a record changed elsewhere – what changed
 * since you saw it (as you removed it, as it is now, A3-09 review); else your change.
 */
export function questionFields(edit: QueuedEdit, outcome: Outcome, now: unknown): EditQuestion['fields'] {
  if (outcome.status === 'conflict') return outcome.fields.map((x) => ({ path: x.path, mine: x.value, theirs: x.now }))
  if (outcome.status === 'changedElsewhere' && now !== undefined) return diffRecords(edit.base, now).map((x) => ({ path: x.path, mine: x.before, theirs: x.after }))
  return edit.edits.map((x) => ({ path: x.path, mine: x.value, theirs: undefined }))
}

/** A folder that did not open is tried again this often (spec: „ponawia otwarcie co 30 s”). */
const RETRY_MS = 30_000

/** A question in the window counts as seen when this computer had input this recently (presence at it). */
const SEEN_PRESENCE_MS = 60_000

/** Files OneDrive and Windows put in any folder: they do not make it „not empty”. */
const NOISE = new Set(['desktop.ini', 'thumbs.db', '.ds_store'])

/** The marker „przeniesiono do …” in a folder whose backup was restored into a new one (hidden: never in a backup). */
export const MOVED_FILE = '.moved.json'
/** In this computer's app data: a restored backup whose folder did not open yet – it waits there also after a restart. */
export const PENDING_MOVE_FILE = 'pending-move.json'

/** Where a record kind of the history lives. */
function relOf(kind: string, id: string): string | null {
  if (kind === 'settings') return SETTINGS_FILE
  if (kind === 'day') return isIsoDate(id) ? paths.day(id) : null
  if (kind in ID_COLLECTIONS) return paths.record(kind as IdKind, id)
  return null
}

const isPlain = (v: unknown): v is RawRecord => !!v && typeof v === 'object' && !Array.isArray(v)

/** The file of the routine a block names (null: it names none). */
const routineRel = (b: { routine?: string | null }): string | null => (b.routine ? paths.record('routine', b.routine) : null)

/** A record a backup can give back one by one: settings, templates, lectures, requests, routines, all-day events, days. */
function isRecordRel(rel: string): boolean {
  const c = classify(rel)
  return !!c && !c.conflict && c.kind !== 'log' && c.kind !== 'presence' && c.kind !== 'grades'
}

/** `dir` is `root` or lies inside it (Windows: letters of either case). */
export function within(dir: string, root: string): boolean {
  const r = relative(resolve(root), resolve(dir))
  return r === '' || (r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r))
}

/** The edits a window sent, as the queue takes them: only records a window may edit, every field path a list of strings. */
function cleanEntries(entries: readonly EditEntry[]): EditIn[] {
  return entries.map((e) => {
    const c = classify(e.rel)
    if (!c || c.conflict || c.kind === 'log' || c.kind === 'presence' || c.kind === 'grades') throw new Error(`nie można edytować ${e.rel}`)
    const after = Array.isArray(e.after) ? e.after.filter((i): i is number => Number.isInteger(i)) : []
    return { rel: c.canonical, edits: e.edits.map((x) => ({ path: x.path.map(String), base: x.base, value: x.value })), create: e.create === true, remove: e.remove === true, ...(e.remove === true && e.base !== undefined ? { base: e.base } : {}), ...(after.length ? { after } : {}) }
  })
}

/** The most ids of one list in a line of main.log (T5201); the rest is counted. */
const LOG_IDS_MAX = 20
/** T5208: the most characters of one value from the caller (an id, a choice, a day) in a line of main.log; why and the folder's words – `LOG_TEXT_MAX`. */
const LOG_VALUE_MAX = 120
const LOG_TEXT_MAX = 600

/**
 * A value for a line of main.log (T5208) – as the caller sent it, so: one line (`oneLine` – the same clean-up as the trace of a red toast: a
 * line break – a space, never a line forged after it; no control characters), at most `max` characters with „…”.
 */
export function logValue(v: unknown, max = LOG_VALUE_MAX): string {
  // Cut before the clean-up (T5208): a value of any length costs the same – more than the limit, for what the clean-up takes away.
  const s = oneLine(String(v).slice(0, max * 4))
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

/** Ids for a line of main.log: comma-separated, at most `LOG_IDS_MAX` and „+N”, each through `logValue`. */
const idList = (ids: readonly string[]): string => [...ids.slice(0, LOG_IDS_MAX).map((id) => logValue(id)), ...(ids.length > LOG_IDS_MAX ? [`+${ids.length - LOG_IDS_MAX}`] : [])].join(',')

/**
 * T5201: the line of main.log of a refused action of a day – „działanie dnia odrzucone: ritualAnswer 2026-12-04 wiersz=… wybór=cancel – tego
 * wiersza już nie ma (kod gone); wiersze teraz: …”. Ids, the day, the choice, why and the code only – the reasons are the app's fixed words.
 * `what` – made of values already through `logValue`; the day, why, the code and `detail` go through it here (T5208).
 */
export function dayRefusalLine(action: string, day: string, what: string, r: { why: string; code?: string; detail?: string }): string {
  return `działanie dnia odrzucone: ${action} ${logValue(day)}${what ? ` ${what}` : ''} – ${logValue(r.why, LOG_TEXT_MAX)}${r.code ? ` (kod ${logValue(r.code)})` : ''}${r.detail ? `; ${logValue(r.detail, LOG_TEXT_MAX)}` : ''}`
}

/** The code of a refusal for the window (T5200), when it has one. */
const codeOf = (r: { code?: ResultCode }): { code?: ResultCode } => (r.code ? { code: r.code } : {})

/** What became of an edit, as a window reads it. */
const outcomeOut = (o: StepOutcome): EditOutcome => ({ status: o.status, ...(o.status === 'waiting' || o.status === 'withdrawn' ? { why: o.why } : {}), ...('routineCostKept' in o && o.routineCostKept ? { routineCostKept: true as const } : {}) })

/** One sprawa of a quick capture before it is written: its record (with its block when it has one), the day and the words that say where it stands. */
interface QuickLine {
  id: string
  title: string
  /** D1122: a request – `title` is its person and note. */
  request: boolean
  record: RawRecord
  /** The day whose axis holds its block; null – none. */
  date: string | null
  placed: string | null
  notPlaced: string | null
}

/** The sprawy of a quick capture and the days' files the blocks of them need – each day once, as the lines left it. */
interface QuickDraft {
  lines: QuickLine[]
  days: Array<{ date: string; entry: EditEntry; made: RawRecord | null }>
}

/** What `quickUndo` needs of a pasted list: the entries as written (a day's file, the records – each with the place of its day's entry) and what they made. */
interface QuickBatch {
  days: Array<{ entry: EditEntry; made: RawRecord | null }>
  records: Array<{ entry: EditEntry; made: RawRecord; day: number | null }>
}

/** How many pasted lists keep their „Cofnij” in the main process (the oldest go first). */
const QUICK_BATCHES_KEPT = 8

export class DataHub {
  status: DataView['status'] = 'none'
  folder: string | null = null
  error: string | null = null
  service: DataService | null = null
  private opening: Promise<boolean> | null = null
  private closing = false
  private lastSignature = ''
  /** The series the window saw last, of its folder (`records`: a read that fails gives these). */
  private lastSeries: { folder: string | null; records: RawRecord[]; days: Record<string, string> } | null = null
  /** The pasted lists a „Cofnij” can still take back (N11, D606), by the id `quickAddMany` gave. */
  private readonly quickBatches = new Map<string, QuickBatch>()
  /** The facts of the days gone by `caseDays` read, by the signature of their logs (T768). */
  private readonly caseDayMemo = new Map<string, { key: string; facts: ReturnType<typeof blockFactsOf> }>()
  /** How many days `caseDays` folded the facts of (the tests: its memory works). */
  caseDayFolds = 0
  private retry: ReturnType<typeof setTimeout> | null = null
  private backedUp = false
  private openingDir: string | null = null
  /** The app quits: nothing opens any more. */
  private shutdown = false
  /**
   * A whole backup restored into a new folder that did not open yet (then the old one gets its marker): the window offers
   * „Spróbuj ponownie” with why it did not open.
   */
  private moving: { from: string | null; to: string; at: number; error: string | null } | null = null
  /** Why the last opening failed (also when the folder before stayed open). */
  private lastOpenError: string | null = null
  /** The waiting move of a restored backup was looked for (once, at the first folder opened). */
  private pendingLoaded = false

  /** D1109: „Zatwierdź” of the morning plan on the bar – what it writes, the click and its „Cofnij”. */
  readonly morning = new BarMorningPlan(this, () => this.service?.folder?.clock.now() ?? Date.now())

  constructor(private readonly o: HubOptions) {}

  /**
   * The folder this computer will open as soon as the start allows (it opens beside the rest of the start): from now
   * the window shows „opening”, never the wizard of a computer without a folder (no flash of a wrong view).
   */
  expect(dir: string): void {
    if (this.status !== 'none') return
    this.status = 'opening'
    this.folder = dir
  }

  /**
   * This computer's own settings (config.json) cannot be read now, so the folder it works in is unknown: „failed”, never
   * the wizard of a computer without a folder (it would start a second folder beside the real one). The config is read
   * again by itself; then `open` or `noFolder`.
   */
  unknownFolder(why: string): void {
    if (this.status !== 'none') return
    this.status = 'failed'
    this.error = why
    this.changed()
  }

  /** The settings read at last, without a folder in them: a computer without a folder after all (the wizard). */
  noFolder(): void {
    if (this.status !== 'failed' || this.folder !== null) return
    this.status = 'none'
    this.error = null
    this.changed()
  }

  /**
   * Opens `dir` (the data folder chosen here); a folder that cannot be opened leaves the app working without it. An
   * opening of another folder under way (a retry of the one before) finishes first – this one opens after it, never
   * answered by it.
   */
  open(dir: string): Promise<boolean> {
    if (this.shutdown) return Promise.resolve(false)
    if (this.opening && this.openingDir === dir) return this.opening
    if (!this.opening && this.status === 'open' && this.folder === dir && this.service) return Promise.resolve(true)
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    const before = this.opening ?? Promise.resolve(false)
    this.openingDir = dir
    const run = before
      .catch(() => false)
      .then(() => this.openNow(dir))
      .finally(() => {
        if (this.opening === run) {
          this.opening = null
          this.openingDir = null
        }
      })
    this.opening = run
    return run
  }

  private async openNow(dir: string): Promise<boolean> {
    if (this.shutdown) return false
    // Another folder open before (the wizard, „Przejdź”, a restored backup): it keeps working until the new one opens and
    // closes only after (spec „najpierw otwiera nowy folder, a stary zamyka dopiero po sukcesie”).
    const old = this.service
    const oldFolder = this.folder
    this.status = 'opening'
    this.folder = dir
    this.error = null
    this.lastOpenError = null
    this.changed()
    try {
      // A folder that is not there (OneDrive not ready yet): nothing is created in its place (spec „W niedostępnym folderze
      // niczego nie tworzy”) – it is tried again.
      const st = await stat(dir).catch(() => null)
      if (!st?.isDirectory()) throw new Error('folder jest niedostępny')
      // The first opening by a newer version: a backup before it touches anything (the data still in the old format).
      const prev = this.o.previousVersion()
      const due = !!prev && isNewer(this.o.appVersion, prev)
      if (due && !this.backedUp) {
        const r = await createUpdateBackup(dir, join(dir, 'backups'), prev, this.o.appVersion, {
          log: (level, msg) => this.o.log(level, msg)
        })
        // Made (or there already): not again; failed: tried again at the next opening.
        if (!r || r.ok) this.backedUp = true
        if (r?.ok) this.o.log('info', `kopia przed aktualizacją ${prev} → ${this.o.appVersion}: ${r.files} plików`)
        else if (r) this.o.log('error', `kopia przed aktualizacją nie powiodła się: ${r.error}`)
      }
      // Only with the backup there the folder counts as this version's: a session that never opened it (OneDrive not
      // ready after a night's install) leaves the backup to the next one (A3-17).
      if (!due || this.backedUp) this.o.dataOpened?.(this.o.appVersion)
      const s = await (this.o.start ?? ((o: ServiceOptions) => DataService.start(o)))({
        dataDir: dir,
        userData: this.o.userData,
        computer: this.o.computer(),
        computerName: this.o.computerName,
        windowsId: this.o.windowsId?.() ?? null,
        ...(this.o.device ? { device: this.o.device } : {}),
        appVersion: this.o.appVersion,
        runId: this.o.runId,
        holidays: this.o.holidays,
        idleSeconds: this.o.idleSeconds,
        appFocused: this.o.appFocused,
        oneDriveRunning: this.o.oneDriveRunning,
        oneDriveProcess: this.o.oneDriveProcess,
        syncedAt: this.o.syncedAt,
        onPower: this.o.onPower,
        versions: this.o.versions,
        log: this.o.log,
        writeGuardPlan: this.o.writeGuardPlan,
        extraBackupDir: this.o.extraBackupDir,
        worker: this.o.worker,
        ritualFrom: this.o.ritualFrom ?? null,
        ritualScreens: this.o.ritualScreens === true,
        gameFrom: this.o.gameFrom ?? null,
        gameScreens: this.o.gameScreens === true,
        onChecked: () => this.changed()
      })
      if (this.closing || this.shutdown) {
        await s.stop('quit')
        return false
      }
      this.service = s
      this.status = 'open'
      if (old) {
        await old.stop('quit')
        // Its stop let the computer sleep: the new folder says at once what it holds.
        s.hint()
      }
      void s.refreshGuardPlan()
      this.o.log('info', `folder danych otwarty: ${dir}`)
      await this.loadPendingMove(dir)
      this.changed()
      return true
    } catch (e) {
      this.lastOpenError = e instanceof Error ? e.message : String(e)
      this.o.log('error', `folder danych ${dir} nie otworzył się`, e)
      if (old && this.service === old) {
        // The folder before stays as it was – nothing of it closed.
        this.status = 'open'
        this.folder = oldFolder
        this.changed()
        return false
      }
      this.status = 'failed'
      this.error = this.lastOpenError
      this.changed()
      // OneDrive not ready at the start: the app tries again every 30 s by itself (spec „czekam na folder”).
      if (!this.closing && !this.shutdown) {
        this.retry = setTimeout(() => {
          this.retry = null
          if (this.status === 'failed' && this.folder === dir) void this.open(dir)
        }, RETRY_MS)
        this.retry.unref?.()
      }
      return false
    }
  }

  /**
   * Closes the folder (the quit waits for it within its limit): also while it is still opening – the opening then stops
   * the folder it opened at once.
   */
  async close(why: 'quit' | 'system'): Promise<void> {
    // The quit: for good – an opening that ends after the wait below (a slow folder, the backup before an update) stops
    // the folder it opened, and no retry is armed any more.
    this.shutdown = true
    this.closing = true
    // Copies whose records the window will never write now (T839): beside the folder's stop, best effort – a file held
    // never eats the time the quit has (`QUIT_DATA_CLOSE_MS`); one left stays a folder without a record.
    const drops = Promise.allSettled([...this.prepared.keys()].map((id) => this.dropPrepared(id)))
    if (this.retry) clearTimeout(this.retry)
    this.retry = null
    try {
      if (this.opening) await Promise.race([this.opening, new Promise((r) => setTimeout(r, STOP_TIMEOUT_MS))])
      const s = this.service
      this.service = null
      if (s) await s.stop(why)
    } finally {
      this.closing = false
    }
    await Promise.race([drops, new Promise((r) => setTimeout(r, CLOSE_DROP_MS).unref?.())])
  }

  /**
   * The window reads again only when what it would read changed (every check of the folder calls this). The signatures are
   * counted one after another (T934): an older one finishing after a newer one never stands as the last – the window would
   * be told twice. Done once this one is counted (tests wait for it).
   */
  changed(): Promise<void> {
    // Review xhigh r4: from the start of its own count (the checks before it in its turn are theirs).
    // Null – its count never began (the turn before it failed): nothing to measure.
    let from: number | null = null
    const run = this.signing
      .then(() => {
        from = performance.now()
        return this.signature()
      })
      .then((sig) => {
        if (sig === this.lastSignature) return
        this.lastSignature = sig
        this.o.onChange()
      })
      .catch(() => this.o.onChange())
      .then(() => {
        // 1.43.0: a check of the data slower than this holds back what the windows are told (their view stays as it was meanwhile) – noted, no data.
        const ms = from == null ? 0 : performance.now() - from
        if (ms > CHANGED_SLOW_MS) this.o.log('warn', `sprawdzenie zmian danych dla okien trwało ${Math.round(ms)} ms`)
      })
    this.signing = run
    return run
  }

  private signing: Promise<void> = Promise.resolve()

  private async signature(): Promise<string> {
    const f = this.service?.folder
    const head = `${this.status}|${this.folder}|${this.error}|${JSON.stringify(this.pendingMove())}`
    if (!f) return head
    const today = logicalDayOf(f.clock.now())
    const read = await f.readDay(today)
    // The day files the window reads with today (yesterday's and tomorrow's beside it): a change of the plan made on
    // another computer reaches the window like a change of the settings.
    const days = await Promise.all([-1, 0, 1].map((d) => f.recordView(paths.day(addDays(today, d))).catch((e: unknown) => `?${String(e)}`)))
    // The marker „przeniesiono do …” OneDrive brings from another computer shows without any other change.
    const moved = await this.movedTo()
    return `${head}|${today}|${JSON.stringify(await this.records())}|${JSON.stringify(days)}|${read.events.length}|${f.unsynced}|${f.unavailable}|${JSON.stringify(this.service?.backup ?? null)}|${f.queue.questions().length}|${f.copyConflicts.size}|${JSON.stringify(f.keptFromPhone())}|${f.leader.leader}|${JSON.stringify(moved)}|${f.computers.map((c) => `${c.id}:${c.appVersion ?? ''}`).join(',')}`
  }

  private async records(): Promise<Pick<DataView, 'rd' | 'templates' | 'lectures' | 'requests' | 'routines' | 'series' | 'seriesDays' | 'allDay' | 'attachments' | 'attachmentsUnread' | 'attachmentsMissing' | 'unread' | 'gone'>> {
    const f = this.service?.folder
    if (!f) return { rd: null, templates: [], lectures: [], requests: [], routines: [], series: [], seriesDays: {}, allDay: [], attachments: [], attachmentsMissing: [], unread: [], gone: [] }
    const settled = async <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback)
    let rd: RawRecord | null = null
    let rdKnown = true
    try {
      rd = (await f.recordView(SETTINGS_FILE)) ?? null
    } catch {
      rdKnown = false
    }
    // Attachments not readable now: none shown, and a change that takes them with it waits (T848).
    let attachments: RawRecord[] = []
    let attachmentsUnread = false
    try {
      attachments = await f.collection('attachment')
    } catch {
      attachmentsUnread = true
    }
    // The series as last seen when they cannot be read now (T717): never „none” – the days to come would lose their
    // occurrences and the panel its „Powtarzaj”.
    let series = this.lastSeries?.folder === this.folder ? this.lastSeries : { folder: this.folder, records: [], days: {} }
    try {
      if (!rdKnown) throw new Error(SETTINGS_FILE)
      series = { folder: this.folder, ...(await f.seriesView(rdFrom(rd ?? undefined).settings)) }
      this.lastSeries = series
    } catch {
      /* the last known */
    }
    const templates = await settled(f.collection('template'), [])
    const lists = {
      rd,
      templates,
      lectures: await settled(f.collection('schedule'), []),
      requests: await settled(f.collection('request'), []),
      routines: await settled(f.collection('routine'), []),
      series: series.records,
      seriesDays: series.days,
      allDay: await settled(f.collection('allDay'), []),
      attachments,
      attachmentsUnread,
      attachmentsMissing: await this.missingFiles(attachments)
    }
    const named = [...this.namedIn(this.folder), ...templates.map(templateFrom).flatMap((t) => t?.versions.flatMap((v) => v.blocks) ?? []).map(routineRel), ...series.records.map(seriesFrom).flatMap((s) => s?.versions ?? []).map((v) => routineRel(v.block))]
    return { ...lists, unread: [...(rdKnown ? [] : [SETTINGS_FILE]), ...f.unreadRecords()], gone: await f.goneRecords(named.filter((x) => x != null)) }
  }

  /** The routines and templates the days read in this folder name by their ids – `goneRecords` waits for the ones not here (T6892). */
  private named: { folder: string | null; rels: Set<string> } = { folder: null, rels: new Set() }
  private namedIn(folder: string | null): Set<string> {
    if (this.named.folder !== folder) this.named = { folder, rels: new Set() }
    return this.named.rels
  }

  /** Files of attachments seen here in this folder (they never change: once here, here – until the record goes). */
  private readonly seenFiles = new Set<string>()

  /**
   * The attachments not removed whose file is not on this computer yet (T802: OneDrive brings the record first); a file
   * that cannot be looked at now is not „missing” (opening it says why).
   */
  private async missingFiles(raws: readonly RawRecord[]): Promise<string[]> {
    const dir = this.folder
    if (!dir) return []
    const files = this.o.attachments?.files ?? nodeAttachmentFiles
    const out: string[] = []
    for (const raw of raws) {
      const a = attachmentFrom(raw)
      if (!a?.file || a.removedAt != null) continue
      const key = `${dir}|${a.id}|${a.file.fileName}`
      if (this.seenFiles.has(key)) continue
      const at = await files.realInside(dir, a.id, a.file.fileName).catch(() => null)
      if (at === 'missing') out.push(a.id)
      else if (at) this.seenFiles.add(key)
    }
    return out.sort()
  }

  async view(): Promise<DataView> {
    const f = this.service?.folder
    const records = await this.records()
    const problems = f ? [...f.records.problems.entries()].map(([rel, why]) => `${rel}: ${why}`) : []
    if (f) {
      // rd.json there but not readable now: the window must not take its defaults for it (a change waits for it).
      try {
        await f.recordView(SETTINGS_FILE)
      } catch (e) {
        problems.push(`${SETTINGS_FILE}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    const questions = f ? await this.questions() : []
    return {
      status: this.status,
      folder: this.folder,
      error: this.error,
      computer: this.o.computer(),
      computerName: this.o.computerName,
      ...records,
      computers: f?.computers ?? [this.selfRow()],
      unsynced: f?.unsynced ?? 0,
      away: f?.unavailable ?? false,
      backup: this.backupView(records.rd, f ? f.clock.now() : Date.now()),
      questions,
      problems,
      leader: f?.leader.leader ?? null,
      today: logicalDayOf(f ? f.clock.now() : Date.now()),
      calibration: f ? await f.calibrating() : false,
      moved: f ? await this.movedTo() : null,
      pendingMove: this.pendingMove(),
      phoneKept: f?.keptFromPhone() ?? []
    }
  }

  /** The backups for the window (A3-06), from what the data service knows and the folder's setup. */
  private backupView(rd: RawRecord | null, now: number): DataView['backup'] {
    return backupStatus(this.service?.backup ?? { failed: null, lastOk: null, known: false }, rdFrom(rd ?? undefined).setup?.at ?? null, now)
  }

  /** The restored backup's folder that did not open (once tried): where it is and why. */
  private pendingMove(): DataView['pendingMove'] {
    const m = this.moving
    return m?.error != null ? { to: m.to, error: m.error } : null
  }

  private async questions(): Promise<EditQuestion[]> {
    const f = this.service!.folder
    const out: EditQuestion[] = []
    for (const { edit, outcome } of f.queue.questions()) {
      // The file's own stamp of its last save (written with every edit), for „Przyjmij nowsze”.
      const now = await f.records.read(edit.rel).catch(() => null)
      const theirsAt = now?.status === 'ok' && typeof now.value.updatedAt === 'number' ? now.value.updatedAt : null
      const kind = outcome.status === 'conflict' ? 'conflict' : outcome.status === 'removedElsewhere' ? 'removed' : outcome.status === 'changedElsewhere' ? 'changed' : 'broken'
      out.push({
        id: edit.id,
        rel: edit.rel,
        kind,
        at: edit.at,
        theirsAt,
        fields: questionFields(edit, outcome, now?.status === 'ok' ? now.value : undefined),
        // D884 (T4485): on the phone this phone's change against the file's writer, by their names (a removal's question says „<writer> teraz”);
        // the file this phone's own save too – its side „(teraz)”, never two equal names (T4486, T4659).
        ...(this.phone() && (kind === 'conflict' || kind === 'changed') ? { sides: sidesOf(THIS_PHONE_SIDE, this.writerName(f, now), 'theirs') } : {})
      })
    }
    // OneDrive's conflict copies with fields different on both sides: the file („tutaj”) against the copy („tam”) – except the
    // phone's own copy `-IPHONE-` on the phone (D836, T4481): it holds this phone's change, the file the computer's, so the copy
    // is „mine” – its fields and the answer (`resolve`) reversed together, „Przyjmij nowsze” given as before the reversal (`newer`:
    // the copy only when it is the later one – a tie or no stamps leave the file, T4487). On the phone the versions are named by
    // their devices (D836, D884).
    for (const [copy, q] of f.copyConflicts) {
      const st = await f.records.read(copy).catch(() => null)
      const now = await f.records.read(q.canonical).catch(() => null)
      const id = `${COPY_PREFIX}${copy}`
      const fileAt = stampOf(now)
      const copyAt = stampOf(st)
      if (this.ownCopy(copy)) {
        const fields = q.conflicts.map((c) => ({ path: c.path, mine: c.theirs, theirs: c.mine }))
        const copyNewer = copyAt != null && copyAt > (fileAt ?? 0)
        out.push({ id, rel: q.canonical, kind: 'conflict', at: copyAt ?? 0, theirsAt: fileAt, fields, sides: sidesOf(THIS_PHONE_SIDE, this.writerName(f, now), 'theirs'), newer: copyNewer ? 'mine' : 'theirs' })
      } else {
        const fields = q.conflicts.map((c) => ({ path: c.path, mine: c.mine, theirs: c.theirs }))
        out.push({ id, rel: q.canonical, kind: 'conflict', at: fileAt ?? 0, theirsAt: copyAt, fields, ...(this.phone() ? { sides: sidesOf(this.writerName(f, now), this.writerName(f, st), 'mine') } : {}) })
      }
    }
    return out
  }

  /** This device is the phone (its questions name the versions by their devices – D836, D884). */
  private phone(): boolean {
    return this.o.device === 'phone'
  }

  /**
   * A conflict copy of this device's own change (D836, T4481): on the phone its copies `-IPHONE-` – the file there is the
   * computer's version. A computer's own OneDrive copies stay as they are asked (D836: the question on a PC unchanged).
   */
  private ownCopy(copy: string): boolean {
    return this.phone() && isPhoneCopy(copy)
  }

  /**
   * The device whose save a file holds (its `updatedBy`), by the name the folder knows it by (T4483): this phone – „ten telefon”
   * (its own change after the copy, T4486 – never „komputer”); a computer not known by its presence, or no writer – „komputer”.
   */
  private writerName(f: DataFolder, r: RecordRead | null): string {
    const by = r?.status === 'ok' && typeof r.value.updatedBy === 'string' ? r.value.updatedBy : null
    if (by != null && by === this.o.computer()) return THIS_PHONE_SIDE
    return (by != null ? f.computers.find((x) => x.id === by)?.name : undefined) ?? UNKNOWN_COMPUTER_SIDE
  }

  private need() {
    const f = this.service?.folder
    if (!f) throw new Error('Folder danych nie jest otwarty.')
    return f
  }

  async day(date: string): Promise<DayData> {
    if (!isIsoDate(date)) throw new Error('data dnia')
    const f = this.need()
    const read = await f.readDay(date)
    let unknown = false
    const file = async (d: string, main = false) => {
      try {
        return (await f.recordView(paths.day(d))) ?? null
      } catch {
        // There but not readable now: never shown as a day without changes (and never edited as a new one).
        if (main) unknown = true
        return null
      }
    }
    const dayFile = await file(date, true)
    const named = this.namedIn(this.folder)
    for (const rel of (dayFile ? dayFileFrom(dayFile, date).blocks : []).map(routineRel)) if (rel) named.add(rel)
    for (const e of read.events) {
      const template = e.k === 'day.create' || e.k === 'day.reissue' ? (e as { snapshot?: { templateId?: string | null } }).snapshot?.templateId : null
      if (template) named.add(paths.record('template', template))
    }
    return { date, dayFile, nextFile: await file(addDays(date, 1)), prevFile: await file(addDays(date, -1)), events: read.events, complete: read.complete && !unknown, unknown, away: read.away && !unknown }
  }

  async dayFiles(dates: string[]): Promise<Record<string, RawRecord | null>> {
    return (await this.dayFilesRead(dates)).files
  }

  /**
   * The days from `from` on that have a file (also one still in the queue), in order – „Przelicz koszty ×N” (D567) reads the days planned
   * from the change's date. A folder of days that cannot be listed now throws (unknown is never „none”).
   */
  dayDatesFrom(from: string): Promise<string[]> {
    if (!isIsoDate(from)) throw new Error('data dnia')
    return this.need().dayDatesFrom(from)
  }

  /**
   * The days' files as `dayFiles` gives them, and the days whose file is broken (`UnknownRecordError.broken` – never read as
   * it is) apart from those unreadable for a moment: both left out of `files` (unknown is never „no file”).
   */
  private async dayFilesRead(dates: string[]): Promise<{ files: Record<string, RawRecord | null>; broken: string[] }> {
    const f = this.need()
    const files: Record<string, RawRecord | null> = {}
    const broken: string[] = []
    // A file that cannot be read now is left out: unknown is never „no file” (an edit made against nothing would meet it).
    for (const d of dates.slice(0, CASE_DAYS_MAX)) {
      if (!isIsoDate(d)) continue
      try {
        files[d] = (await f.recordView(paths.day(d))) ?? null
      } catch (e) {
        if (e instanceof UnknownRecordError && e.broken) broken.push(d)
      }
    }
    return { files, broken }
  }

  /**
   * The days „Sprawy” look at (T760): their files as `dayFiles` gives them, and the blocks of each parked or cancelled in
   * its log before they began (`goneBlocks`) – a sprawa planned in one is not „zaplanowane”. A day whose file or log
   * cannot be read now is left out of that part.
   */
  async caseDays(dates: string[]): Promise<CaseDays> {
    const f = this.need()
    const today = logicalDayOf(f.clock.now())
    // Today and the days to come first, then the days gone by from the newest – the limit (a guard) drops the oldest.
    const unique = [...new Set(dates.filter((d) => isIsoDate(d)))]
    const list = [...unique.filter((d) => d >= today).sort(), ...unique.filter((d) => d < today).sort().reverse()].slice(0, CASE_DAYS_MAX)
    const gone: Record<string, string[]> = {}
    const begun: Record<string, string[]> = {}
    const started: Record<string, Record<string, number>> = {}
    for (const d of list) {
      try {
        // Only a log known: read in full, or – the folder away for a moment – as read in full before (`away`, as `dayUsable`,
        // T773). A part missing (another computer's log) could hold the „Cofnij” of a parking – such a day is unknown, its
        // sprawy „zaplanowane” as its file says, never freed by it (T766).
        const read = await f.readDay(d)
        if (!read.complete && !read.away) continue
        const facts = this.caseDayFacts(d, d < today, read)
        gone[d] = facts.gone
        begun[d] = facts.begun
        started[d] = facts.started
      } catch {
        /* the log unreadable now */
      }
    }
    // The memory bounded by its size, the oldest days out first – never by the list of the last call (a planning asks for
    // one or two days, T773).
    if (this.caseDayMemo.size > CASE_DAY_MEMO_MAX) for (const d of [...this.caseDayMemo.keys()].sort().slice(0, this.caseDayMemo.size - CASE_DAY_MEMO_MAX)) this.caseDayMemo.delete(d)
    const { files, broken } = await this.dayFilesRead(list)
    return { files, gone, begun, started, ...(broken.length ? { broken } : {}) }
  }

  /** The blocks of a day gone and begun by its log; a day gone by from memory while its log is as it was (T768). */
  private caseDayFacts(date: string, past: boolean, read: DayRead): ReturnType<typeof blockFactsOf> {
    const key = JSON.stringify([read.lastByComputer, read.events.length, read.copies, read.complete])
    const was = past ? this.caseDayMemo.get(date) : undefined
    if (was?.key === key) return was.facts
    this.caseDayFolds++
    const out = blockFactsOf(date, read.events)
    if (past) this.caseDayMemo.set(date, { key, facts: out })
    return out
  }

  /**
   * The schedule read from a PDF of „zjazdy” (D357) with what „Zapisz” would do to each day: left as it is (today, a day
   * gone), an import of the date before replaced, the day's own type now, a file that cannot be read now. Writes nothing.
   */
  async zjazdyPreview(read: { file: string; days: readonly ZjazdDay[]; warnings: readonly ZjazdWarning[] }): Promise<ZjazdPreview> {
    const f = this.need()
    const today = logicalDayOf(f.clock.now())
    const days: ZjazdPreview['days'] = []
    for (const d of read.days) {
      let raw: RawRecord | null | undefined
      try {
        raw = (await f.recordView(paths.day(d.date))) ?? null
      } catch {
        raw = undefined
      }
      days.push({ ...d, skip: zjazdSkipOf(d.date, today), replaces: hasZjazdImport(raw), ownType: raw ? dayFileFrom(raw, d.date).dayType : null, unreadable: raw === undefined })
    }
    return { file: read.file, today, days, warnings: [...read.warnings] }
  }

  /**
   * „Zapisz” of the import of „zjazdy” (D357): every day to come of the list (as the window corrected it) into its file –
   * its type, its classes, the template's classes replaced and its commute moved (`zjazdDayRaw`), an import of the date
   * before replaced – as one edit of the queue (all of them or none, A3-15); today, the days gone, a day that is not one
   * and a file that cannot be read now are left as they are, each with its reason.
   */
  async zjazdySave(list: readonly unknown[]): Promise<ZjazdSaveResult> {
    const inp = { ...(await this.need().inputs(true)), holidays: this.o.holidays }
    return this.zjazdyWrite(
      list.map((v) => {
        const day = zjazdDayFrom(v)
        const date = isRaw(v) && typeof v.date === 'string' ? v.date.slice(0, 10) : ''
        return { date: day?.date ?? date, next: day ? (raw: RawRecord | null) => zjazdDayRaw(raw, day, inp) : null }
      }),
      true
    )
  }

  /**
   * „Cofnij” of one save of the import (the toast after „Zapisz”, with that save's `undo`): every day back as before
   * THAT save – an import it replaced comes back too – and only a day whose file still stands as the save left it (a
   * change made since, here or on another computer, is never written over: `changed`); one edit of the queue. Today and
   * the days gone are left as they are.
   */
  async zjazdyUndo(list: readonly unknown[]): Promise<ZjazdSaveResult> {
    return this.zjazdyWrite(
      list.map((v) => {
        const ok = isRaw(v) && isIsoDate(v.date) && isRaw(v.after) && (v.before === null || isRaw(v.before))
        const date = isRaw(v) && typeof v.date === 'string' ? v.date.slice(0, 10) : ''
        if (!ok) return { date, next: null }
        const { before, after } = v as unknown as ZjazdUndoDay
        return { date, next: (now: RawRecord | null) => (sameDayFile(now, after) ? before : ('changed' as const)) }
      }),
      false
    )
  }

  /**
   * The edits of an import or of its „Cofnij”, one per day to come (`next`: the day's file after it – null: no file –
   * or why it stays as it is; null instead of a function: not a day). They go into the queue at once (A3-15: on its disk
   * all of them or none) and are laid on the files one by one, as every edit of the window: written or waiting – saved;
   * a field that met a change made elsewhere – a question, and the rest of that day's edit is written (the day is saved
   * in part: its „Cofnij” takes back the day as this computer sees it now – the file with the question still queued –
   * and waits behind the question for the same file); a broken file – left out, nothing written.
   */
  private async zjazdyWrite(days: ReadonlyArray<{ date: string; next: ((raw: RawRecord | null) => RawRecord | null | 'changed') | null }>, undoable: boolean): Promise<ZjazdSaveResult> {
    const f = this.need()
    const today = logicalDayOf(f.clock.now())
    const unchanged: string[] = []
    const skipped: ZjazdSaveResult['skipped'] = []
    const skip = (date: string, reason: ZjazdSkipReason) => skipped.push({ date, reason, text: ZJAZD_SKIP_TEXT[reason] })
    const entries: EditEntry[] = []
    const edits: ZjazdUndoDay[] = []
    const seen = new Set<string>()
    for (const { date, next } of days.slice(0, 366)) {
      if (!next || seen.has(date)) {
        skip(date, 'invalid')
        continue
      }
      seen.add(date)
      const why = zjazdSkipOf(date, today)
      if (why) {
        skip(date, why)
        continue
      }
      let before: RawRecord | null
      try {
        before = (await f.recordView(paths.day(date))) ?? null
      } catch {
        // There but not readable now: never edited as a new file (its every field would meet the one on the disk).
        skip(date, 'unreadable')
        continue
      }
      const after = next(before)
      if (after === 'changed') {
        skip(date, 'changed')
        continue
      }
      const entry = recordEdit(paths.day(date), before, after)
      if (!entry) {
        unchanged.push(date)
        continue
      }
      entries.push(entry)
      edits.push({ date, before, after: after ?? {} })
    }
    const outcomes = entries.length ? await this.edit(entries) : []
    const saved: string[] = []
    const questions: string[] = []
    const undo: ZjazdUndoDay[] = []
    for (let i = 0; i < outcomes.length; i++) {
      const o = outcomes[i]!
      const e = edits[i]!
      if (o.status === 'applied' || o.status === 'waiting') {
        saved.push(e.date)
        if (undoable) undo.push(e)
      } else if (o.status === 'broken') skip(e.date, 'broken')
      else {
        questions.push(e.date)
        // Saved in part (the fields that met no change are written): „Cofnij” takes back the day as it is seen now.
        if (undoable && o.status === 'conflict') {
          const seen = await f.recordView(paths.day(e.date)).catch(() => undefined)
          if (seen) undo.push({ date: e.date, before: e.before, after: seen })
        }
      }
    }
    return { saved: saved.sort(), unchanged: unchanged.sort(), questions, skipped, outcomes, undo }
  }

  /** The series' changes (D381): the folder as this computer sees it, written through `edit` – one edit of the queue each. */
  private seriesIo(): SeriesIo {
    return { folder: this.need(), holidays: this.o.holidays, edit: (entries) => this.edit(entries) }
  }

  /** „Powtarzaj”: a new series from a block of a day (`main/data/series.ts`). */
  seriesCreate(input: unknown): Promise<SeriesResult> {
    return seriesCreate(this.seriesIo(), input)
  }

  /** A change of a series by its scope („Tylko to · To i następne · Cała seria”). */
  seriesChange(target: unknown, scope: unknown, patch: unknown): Promise<SeriesResult> {
    return seriesChange(this.seriesIo(), target, scope, patch)
  }

  /** A removal of a series by its scope. */
  seriesRemove(target: unknown, scope: unknown): Promise<SeriesResult> {
    return seriesRemove(this.seriesIo(), target, scope)
  }

  /** „Koniec serii”: its last day. */
  seriesEnd(seriesId: unknown, last: unknown): Promise<SeriesResult> {
    return seriesEnd(this.seriesIo(), seriesId, last)
  }

  /** The morning's answer about an occurrence on a special day (D382). */
  seriesAnswer(date: unknown, blockId: unknown, keep: unknown): Promise<SeriesResult> {
    return seriesAnswer(this.seriesIo(), date, blockId, keep)
  }

  /** „Cofnij” of one change of a series. */
  seriesUndo(undo: unknown): Promise<SeriesResult> {
    return seriesUndo(this.seriesIo(), undo)
  }

  /** The page's title of the last link added still being fetched (tests wait for it). */
  linkMeta: Promise<void> = Promise.resolve()

  private attachmentIo(): AttachmentIo {
    const f = this.need()
    const dataDir = this.folder!
    const env = this.o.attachments ?? {}
    const refused = async () => Promise.reject(new Error('otwieranie niedostępne'))
    return {
      folder: f,
      dataDir,
      files: env.files ?? nodeAttachmentFiles,
      // Only into the folder it began in (T839): another one opened meanwhile never gets records of files it has not.
      edit: (entries) => (this.service?.folder === f && this.folder === dataDir ? this.edit(entries) : Promise.reject(new Error(FOLDER_CHANGED))),
      now: () => f.clock.now(),
      shell: env.shell ?? { openPath: async () => 'otwieranie niedostępne', showItemInFolder: () => undefined, openExternal: refused },
      fetchMeta: env.fetchMeta,
      log: (level, msg) => this.o.log(level, msg)
    }
  }

  /** Copies made for blocks, their records not written yet (`prepareFiles` → `commitFiles`), with the folder they went to. */
  private readonly prepared = new Map<string, { file: PreparedFile; io: AttachmentIo; timer: ReturnType<typeof setTimeout> }>()

  /**
   * Files for a block (D410), the first half (T839): copied into the folder – no records yet. The window writes them in
   * its turn (`commitFiles`); copies never written within `PREPARED_MS` (a window gone) go.
   */
  async prepareFiles(owner: unknown, sources: unknown): Promise<AttachPrepared> {
    const io = this.attachmentIo()
    return this.keepPrepared(io, await prepareFiles(io, owner, sources))
  }

  /**
   * Copies of attachments for a block copied by Ctrl + drag (D513), the first half as `prepareFiles`: new files and records of
   * their own (never a shared file), written by the window in its turn (`commitFiles`).
   */
  async prepareCopies(owner: unknown, ids: unknown): Promise<AttachPrepared> {
    const io = this.attachmentIo()
    return this.keepPrepared(io, await prepareCopies(io, owner, ids))
  }

  /** Copies made, kept for `commitFiles` – those never written within `PREPARED_MS` go. */
  private keepPrepared(io: AttachmentIo, p: { made: PreparedFile[]; failed: AttachPrepared['failed'] }): AttachPrepared {
    for (const file of p.made) {
      const timer = setTimeout(() => void this.dropPrepared(file.id), PREPARED_MS)
      timer.unref?.()
      this.prepared.set(file.id, { file, io, timer })
    }
    return { ids: p.made.map((m) => m.id), failed: p.failed }
  }

  /** A copy whose record was never written: its folder goes. */
  private async dropPrepared(id: string): Promise<void> {
    const p = this.prepared.get(id)
    if (!p) return
    this.prepared.delete(id)
    clearTimeout(p.timer)
    // Its name for the message of a late `commitFiles` (the last ones only).
    this.droppedNames.set(id, String(p.file.raw.name))
    while (this.droppedNames.size > 200) this.droppedNames.delete(this.droppedNames.keys().next().value!)
    await p.io.files.removeDir(p.io.dataDir, id).catch(() => undefined)
  }

  /** The names of copies dropped before their records were written (`dropPrepared`). */
  private readonly droppedNames = new Map<string, string>()

  /**
   * The records of copies made (`prepareFiles`), in the window's turn (T839): in the folder they were copied to – another
   * one open since: none, the copies go; their block gone meanwhile (a day's block removed while they were copied) – the
   * records are written removed at once (the files go after 30 days, D410).
   */
  async commitFiles(ids: unknown): Promise<AttachResult> {
    const asked = (Array.isArray(ids) ? ids : []).map(String)
    const list = asked.map((id) => this.prepared.get(id)).filter((p): p is NonNullable<typeof p> => !!p)
    for (const p of list) {
      this.prepared.delete(p.file.id)
      clearTimeout(p.timer)
    }
    // A copy no longer waiting (gone after `PREPARED_MS` or at a close, or written already): said, never silence.
    const failed: AttachResult['failed'] = asked.filter((id) => !list.some((p) => p.file.id === id)).map((id) => ({ name: this.droppedNames.get(id) ?? 'plik', error: EXPIRED }))
    const added: string[] = []
    const byFolder = new Map<AttachmentIo, PreparedFile[]>()
    for (const p of list) byFolder.set(p.io, [...(byFolder.get(p.io) ?? []), p.file])
    for (const [io, files] of byFolder) {
      if (this.service?.folder !== io.folder || this.folder !== io.dataDir) {
        for (const f of files) {
          await io.files.removeDir(io.dataDir, f.id).catch(() => undefined)
          failed.push({ name: String(f.raw.name), error: FOLDER_CHANGED })
        }
        continue
      }
      const alive = new Map<string, boolean>()
      for (const f of files) {
        const key = JSON.stringify(f.owner)
        if (!alive.has(key)) alive.set(key, await this.ownerAlive(f.owner))
      }
      const now = io.now()
      for (const gone of [false, true]) {
        const part = files.filter((f) => !alive.get(JSON.stringify(f.owner)) === gone)
        if (!part.length) continue
        const r = await commitFiles(io, part, gone ? now : null)
        added.push(...r.added)
        failed.push(...r.failed)
      }
    }
    return { added, failed }
  }

  /** Files for a block at once (both halves – tests, a caller outside the window). */
  async attachFiles(owner: unknown, sources: unknown): Promise<AttachResult> {
    const p = await this.prepareFiles(owner, sources)
    const r = await this.commitFiles(p.ids)
    return { added: r.added, failed: [...p.failed, ...r.failed] }
  }

  /**
   * The block an attachment is added to is still there (T839, T844, T847): a day's – in that day's plan or moved from it
   * to another day; a template's – `templateBlockAlive` from tomorrow, the rule its removal goes by (D415: one taken out
   * had its attachments removed, though the days gone by keep it); a series' – a series of that root not removed („Cała
   * seria”). Not known now (a file unreadable) – yes: a record shown is better than one removed by mistake.
   */
  private async ownerAlive(owner: AttachmentOwner): Promise<boolean> {
    try {
      const f = this.need()
      if (owner.scope === 'template') {
        const t = templateFrom(await f.recordView(paths.record('template', owner.templateId)))
        return !!t && templateBlockAlive(t, owner.blockId, addDays(logicalDayOf(f.clock.now()), 1))
      }
      if (owner.scope === 'series') {
        return (await f.collection('series')).some((r) => {
          const s = seriesFrom(r)
          return !!s && s.root === owner.root && !s.archived
        })
      }
      const read = await f.readDay(owner.date)
      const dayFile = await f.dayFile(owner.date, true)
      if (dayFile?.movedTo[owner.blockId]) return true
      const nextFile = await f.dayFile(addDays(owner.date, 1), true).catch(() => null)
      const ctx = dayContextOf(await f.inputs(true), { date: owner.date, events: read.events, dayFile, nextFile }, this.o.holidays, f.clock.now())
      return ctx.plan.some((b) => b.id === owner.blockId)
    } catch {
      return true
    }
  }

  /** A link for a block: written at once, the page's title and icon afterwards (`linkMeta`); a block gone meanwhile – no link. */
  async addLink(owner: unknown, url: unknown): Promise<AddLinkResult> {
    const o = ownerFrom(owner)
    if (o && !(await this.ownerAlive(o))) return { ok: false, id: null, error: 'tego bloku już nie ma' }
    const { result, meta } = await addLink(this.attachmentIo(), owner, url)
    this.linkMeta = meta
    return result
  }

  openAttachment(id: unknown): Promise<AttachmentOpen> {
    return openAttachment(this.attachmentIo(), id)
  }

  openAttachments(ids: unknown): Promise<AttachmentOpen[]> {
    return openAttachments(this.attachmentIo(), ids)
  }

  showAttachment(id: unknown): Promise<AttachmentOpen> {
    return showAttachment(this.attachmentIo(), id)
  }

  /** The file of an image attachment for an address of `rd-attachment://img/<id>` (the window's `<img>`, T837). */
  async attachmentImage(address: string): Promise<{ ok: true; abs: string; type: string } | { ok: false; status: 400 | 403 | 404 | 413 }> {
    if (!this.service?.folder || !this.folder) return { ok: false, status: 404 }
    return attachmentImage(this.attachmentIo(), address)
  }

  async edit(entries: EditEntry[]): Promise<EditOutcome[]> {
    const out = await this.need().edit(cleanEntries(entries))
    this.changed()
    return out.map(outcomeOut)
  }

  /** „Zastosuj szablon” in one step (D547, D552): the edit of the days' files and the facts of the blocks gone by (now or once laid). */
  async applyTemplateDays(entries: EditEntry[], asks: TemplateDoneAsk[]): Promise<TemplateApplyResult> {
    const r = await this.need().applyTemplateDays(cleanEntries(entries), asks)
    this.changed()
    void this.service?.tick()
    return { outcomes: r.outcomes.map(outcomeOut), facts: r.facts }
  }

  /** Whether „Cofnij” of „Zastosuj” may take its facts back (the blocks changed since stay). */
  judgeTemplateUndo(asks: Array<{ day: string; written: string[]; pending?: string }>): Promise<TemplateUndoJudged> {
    return this.need().judgeTemplateUndo(asks)
  }

  /** „Cofnij” of „Zastosuj” in one step: a waiting entry taken out, the inverses, then the facts. */
  async undoTemplateDays(entries: EditEntry[], asks: TemplateUndoAsk[], kept: Array<{ day: string; blocks: string[] }>): Promise<TemplateUndoResult> {
    const r = await this.need().undoTemplateDays(cleanEntries(entries), asks, kept)
    this.changed()
    if (!r.ok) return r
    void this.service?.tick()
    return { ...r, outcomes: r.outcomes.map(outcomeOut) }
  }

  /** The runs of a day's blocks in the foreground as the bar shows it (D547 – „coś trwało” of „Zastosuj” in the window). */
  dayRuns(day: string): Promise<DayRun[] | null> {
    return this.need().dayRuns(day)
  }

  /** The window's events written; the ids of those written, in their order. */
  async events(drafts: EventIn[]): Promise<string[]> {
    const ids = await this.need().userEvents(drafts)
    this.changed()
    return ids
  }

  /** A click of the bar's „Koszt ▸” (D585): judged and written by the folder in its turn; the windows hear it at once (its tile, T2503). */
  async barCost(c: BarCostClick): Promise<BarCostResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty' }
    const r = await f.barCost(c)
    if (!r.ok || !r.wrote) return r
    this.changed()
    // Its write lays the ends a close interrupted first (`writeOn`), as a click of the timer: the leader's consequences without 15 s.
    void this.service?.tick()
    return r
  }

  /** An answer of the bar's „Jak poszło?” (D911): judged and written by the folder in its turn; the windows hear it at once (the block's panel). */
  async barFelt(c: BarFeltClick): Promise<BarFeltResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty' }
    const r = await f.barFelt(c)
    // As „Koszt ▸”: the windows hear it at once; its write lays the ends a close interrupted first (`writeOn`) – the leader's consequences without 15 s (T5070).
    if (r.ok) {
      this.changed()
      void this.service?.tick()
    }
    return r
  }

  /**
   * A click of the timer (spec „Akcje widgetu wykonuje proces główny”): written at once, then a check of the folder, so
   * the leader's automatic consequences (a fixed block waiting behind a regeneration, the boundary) follow without 15 s.
   */
  async timer(click: TimerIn): Promise<TimerResult> {
    const r = await this.need().timerClick(click as TimerClick)
    // A probe (the cost of a step of „Przedłuż”) says why too (D621, T2862: `moved` with the block in front).
    if (click.probe) return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}), ...(!r.ok && r.front ? { front: r.front } : {}) }
    this.changed()
    if (r.ok) void this.service?.tick()
    return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(!r.ok && r.code ? { code: r.code } : {}), ...(!r.ok && r.front ? { front: r.front } : {}), ...(r.wrote ? { wrote: r.wrote } : {}) }
  }

  /**
   * The quick capture (D385, D402): a task of your own – only its title – into „Skrzynka”, from the window „Do Skrzynki”
   * and the bar's field, or a request of a person (D1122: „Imię: treść”, or `asRequest` – the field opened by „+ Prośba do kolejki”); the words at the title's end (`parseQuickWords`: „!jutro”, „@pt”, „!20.11” – D409; a length „1h30”,
   * „#anal” – its subcategory, D600, D602) set its due date, its date of doing, its estimate and its subcategory and leave
   * the title. „@jutro 15:00” (D601): the task is put on that day's axis at once, as „Zaplanuj” of one sprawa does (`casePlan`,
   * nothing pushed apart) – a day gone by, a file of the day or the settings that cannot be read now: saved without a block,
   * `notPlaced` says why. Without an open folder, or without a title – not saved, with why; a folder away – it waits in the
   * queue as every new record (saved). `undo` – the phone's quick entry (D975): the result has `batch`, the id of its „Cofnij” (`quickUndo`).
   * `like` – the subcategory and the estimate of a similar task you accepted beside the field (D1121): the words of the title win over it, and a
   * subcategory gone or archived meanwhile is left out. `priority` – „Ważne” of the phone's sheet; `at` – its „Na oś” (D1125): the place counted
   * at this save, whatever hour the words name; put on the axis by the rules of „@jutro 15:00”.
   * `id`, `saidAt` – a link of the phone (D1128): the id of its sprawa, and when it came – the words of dates count from then.
   */
  async quickAdd(title: unknown, o: { undo?: boolean; like?: TaskLike; asRequest?: boolean; id?: string; saidAt?: number } & QuickExtra = {}): Promise<QuickAddResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, error: 'Folder danych nie jest otwarty – nic nie zapisano.', id: null, title: null }
    // `id` – a link of the phone's list (D1128): its sprawa there already was saved by a try cut off before the link left the list.
    const made = o.id ? await f.recordView(paths.record('request', o.id)) : null
    if (o.id && made) return { ok: true, error: null, id: o.id, title: String((made as RawRecord).title || (made as RawRecord).note) }
    const draft = await this.quickDraft(f, [typeof title === 'string' ? title : ''], f.clock.now(), o.like, o.asRequest, o, o)
    const line = draft.lines[0]
    if (!line) return { ok: false, error: QUICK_NOTHING_TEXT, id: null, title: null }
    // `undo` (the phone's sheet, D975): the write is kept for `quickUndo` – its `batch` comes back. A request always has its „Cofnij” (D1122).
    const w = await this.quickWrite(draft, o.undo === true || line.request)
    return { ok: w.ok, error: w.ok ? null : 'Nie zapisano – spróbuj jeszcze raz.', id: w.ok ? line.id : null, title: w.ok ? line.title : null, ...(w.ok && line.request ? { request: true as const } : {}), ...(w.ok && line.placed && !w.asked ? { placed: line.placed } : {}), ...(w.ok && w.asked ? { asked: true as const } : {}), ...(w.ok && line.notPlaced ? { notPlaced: line.notPlaced } : {}), ...(w.batch ? { batch: w.batch } : {}) }
  }

  /**
   * A list pasted into the quick capture (N11, D605, D606): each line is taken as `quickAdd` takes a title – the words of dates, the length,
   * the subcategory, the hour with its block on the axis (the blocks of one day in that day's one edit, as the lines come, nothing pushed apart) –
   * at most `LIST_MAX` lines, those left without a title (only words) left out; all of it one edit of the queue, one „Cofnij” (`quickUndo` of
   * the `batch` returned). A line whose hour cannot be put on the axis is saved without a block and counted in `notPlaced`.
   */
  async quickAddMany(lines: unknown, asRequest = false): Promise<QuickAddManyResult> {
    const none = (error: string): QuickAddManyResult => ({ ok: false, error, count: 0, notPlaced: 0, batch: null })
    const f = this.service?.folder
    if (!f) return none('Folder danych nie jest otwarty – nic nie zapisano.')
    const titles = (Array.isArray(lines) ? lines : []).filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, LIST_MAX)
    const draft = titles.length ? await this.quickDraft(f, titles, f.clock.now(), undefined, asRequest) : null
    if (!draft || !draft.lines.length) return none('Wpisz, co zapisać.')
    const w = await this.quickWrite(draft, true)
    if (!w.ok) return none('Nie zapisano – spróbuj jeszcze raz.')
    return { ok: true, error: null, count: draft.lines.length, notPlaced: draft.lines.filter((l) => l.notPlaced).length, ...(w.asked ? { asked: true as const } : {}), batch: w.batch }
  }

  /**
   * The sprawy of `titles` as the quick capture makes them, nothing written yet: each title through its words (a title left empty – no
   * sprawa; „Imię: …” of a known person, or any title of a field opened as a request, makes a request – D1122, `quickEntry`), the day's file of a „@dzień godzina” read once and carried from line to line (`casePlan` on what the lines before it left), so
   * the blocks of a day are one edit of its file. A day, the settings or a placement that cannot be had – the sprawa without its block, why in `notPlaced`.
   */
  private async quickDraft(f: DataFolder, titles: readonly string[], now: number, like?: TaskLike, asRequest?: boolean, extra: QuickExtra = {}, link: { id?: string; saidAt?: number } = {}): Promise<QuickDraft> {
    const today = logicalDayOf(now)
    const saidAt = link.saidAt ?? now
    const saidDay = logicalDayOf(saidAt)
    const rd = await this.quickRd(f)
    const categories = rd ? quickCategories(rd, today) : []
    const nowMin = quickNowMin(saidDay, saidAt)
    const people = quickPeopleOf(rd)
    const origin = new Map<string, RawRecord | null>()
    const working: Record<string, RawRecord | null> = {}
    const lines: QuickLine[] = []
    for (const title of titles) {
      const { request, words: q } = quickEntry(title, { today: saidDay, categories, nowMin, people, asRequest })
      const id = link.id ?? newId()
      const likeCategory = categories.some((c) => c.id === like?.categoryId) ? like?.categoryId : undefined
      const note = q.title.slice(0, CASE_NOTE_MAX)
      const raw = request
        ? note
          ? newRequest(id, now, { person: request.person?.id ?? null, estimateMin: q.estimateMin ?? DEFAULT_ESTIMATE_MIN, note, dueDate: q.dueDate, doDate: q.doDate, priority: extra.priority })
          : null
        : newTask(id, now, today, { title: q.title, dueDate: q.dueDate, doDate: q.doDate, estimateMin: q.estimateMin ?? like?.estimateMin, categoryId: q.categoryId ?? likeCategory, priority: extra.priority })
      if (!raw) continue
      const line: QuickLine = { id, title: request ? `${request.person?.name ?? NO_PERSON_NAME} – ${note}` : String(raw.title), request: !!request, record: raw, date: null, placed: null, notPlaced: null }
      lines.push(line)
      const date = extra.at?.date ?? q.doDate
      const startMin = extra.at?.startMin ?? q.startMin
      if (startMin == null || !date) continue
      line.notPlaced = notPlacedBefore(date, startMin, now) ?? (rd ? null : NOT_PLACED.settingsUnreadable)
      if (!line.notPlaced && !(date in working)) {
        try {
          const file = (await f.recordView(paths.day(date))) ?? null
          origin.set(date, file)
          working[date] = file
        } catch {
          line.notPlaced = NOT_PLACED.dayUnreadable
        }
      }
      if (!rd || line.notPlaced) continue
      const p = casePlan({ record: raw, date, startMin, files: working, rules: settingsOn(rd.settings, date).categories, at: now, begun: () => undefined })
      const ready = p && !('refused' in p) && recordEdit(paths.day(date), working[date] ?? null, p.days[date]!) != null ? p : null
      if (!ready) {
        line.notPlaced = NOT_PLACED.refused
        continue
      }
      working[date] = ready.days[date]!
      line.record = ready.record
      line.date = date
      line.placed = `${dayWord(date, today)} ${logicalClock(startMin)}`
    }
    const days: QuickDraft['days'] = []
    for (const date of new Set(lines.flatMap((l) => (l.date ? [l.date] : [])))) {
      const entry = recordEdit(paths.day(date), origin.get(date) ?? null, working[date]!)
      if (entry) days.push({ date, entry, made: entry.create ? working[date]! : null })
    }
    return { lines, days }
  }

  /**
   * The draft written as one edit: the days' files with their blocks first, then each sprawa after the day that holds its block (T923 – the
   * record only after the day's file). The outcomes read as the window's `outcomeFate`: written or waiting for the folder – saved; a question
   * about a change on another computer – it waits for the answer (never „try again”: a second Enter would make a second sprawa), no „Cofnij”;
   * only a refusal or a broken file is no save. `undo` – the written is kept for `quickUndo`; the id of that „Cofnij” comes back.
   */
  private async quickWrite(draft: QuickDraft, undo: boolean): Promise<{ ok: boolean; asked: boolean; batch: string | null }> {
    const dayAt = new Map(draft.days.map((x, i) => [x.date, i]))
    const records = draft.lines.map((l) => ({ line: l, entry: recordEdit(paths.record('request', l.id), null, l.record)! }))
    const entries = [...draft.days.map((x) => x.entry), ...records.map((r) => (r.line.date != null && dayAt.has(r.line.date) ? { ...r.entry, after: [dayAt.get(r.line.date)!] } : r.entry))]
    const out = await this.edit(entries)
    const ok = out.every((o) => o.status === 'applied' || o.status === 'waiting' || o.status === 'conflict' || o.status === 'removedElsewhere' || o.status === 'changedElsewhere')
    // Any entry put or waiting for the folder – the block stands; a question about one of them (the day's file, the sprawa) – nothing is „put” yet:
    // the answer „ich wersja” takes the sprawa with its block (the record goes after the day's file), so it is said as waiting, never „Dodano na oś”.
    const asked = ok && out.some((o) => o.status !== 'applied' && o.status !== 'waiting')
    let batch: string | null = null
    if (ok && !asked && undo) {
      batch = newId()
      this.quickBatches.set(batch, { days: draft.days.map((x) => ({ entry: x.entry, made: x.made })), records: records.map((r) => ({ entry: r.entry, made: r.line.record, day: r.line.date != null ? (dayAt.get(r.line.date) ?? null) : null })) })
      // Only the latest few lists can be taken back: a „Cofnij” is offered for minutes, not for good.
      for (const old of [...this.quickBatches.keys()].slice(0, -QUICK_BATCHES_KEPT)) this.quickBatches.delete(old)
    }
    return { ok, asked, batch }
  }

  /**
   * „Cofnij” of a pasted list (N11, D606, D607): each sprawa the list made is taken away only while it stands as the save made it (`editStands` –
   * the record whole); a day's file is turned back only while the fields the save set hold (the blocks of the list; the blocks of others stay)
   * AND every sprawa of the list tied to that day goes – one that stays (changed since) keeps the day, and then all the sprawy of the list on that
   * day stay with it (a list never plans a sprawa again – no old day to follow, as in `undoGroup`), counted in `kept`: never a sprawa pointing at a block that was taken off, nor a block of the list left without its sprawa.
   * A sprawa gone already is no one's to take. One edit for all of it; nothing that stands – `ok` with 0. The list is given back for another
   * „Cofnij” only when nothing of the edit was written nor waits for a question (all entries refused); a question of the queue about a change
   * on another computer is `asked` – the list is spent (the answer decides, as for a save).
   */
  async quickUndo(batch: unknown): Promise<QuickUndoResult> {
    const b = typeof batch === 'string' ? this.quickBatches.get(batch) : undefined
    const fail = (error: string, again = false): QuickUndoResult => ({ ok: false, error, undone: 0, kept: 0, ...(again ? { again: true as const } : {}) })
    const f = this.service?.folder
    // Nothing was tried: the list stays for another „Cofnij” (the line of the bar and of the window keeps its button).
    if (!f) return fail('Folder danych nie jest otwarty – nic nie cofnięto.', b != null)
    if (!b || typeof batch !== 'string') return fail('Tego zapisu nie da się już cofnąć.')
    this.quickBatches.delete(batch)
    const view = async (rel: string): Promise<RawRecord | null> => ((await f.recordView(rel)) as RawRecord | undefined) ?? null
    const back: EditEntry[] = []
    const recordAt: number[] = []
    let undone = 0
    let kept = 0
    try {
      // Each sprawa of the list: gone already, standing as the save made it, or changed since.
      const state: Array<{ now: RawRecord | null; stands: boolean }> = []
      for (const r of b.records) {
        const now = await view(r.entry.rel)
        state.push({ now, stands: now != null && editStands(r.entry, now, r.made) })
      }
      const dayAt: Array<number | null> = []
      for (const [i, d] of b.days.entries()) {
        const now = await view(d.entry.rel)
        const tiedStay = b.records.some((r, j) => r.day === i && state[j]!.now != null && !state[j]!.stands)
        const inv = !tiedStay && editStands(d.entry, now, d.made) ? inverseEdit(d.entry, now, d.made) : null
        dayAt.push(inv ? back.push(inv) - 1 : null)
      }
      for (const [j, r] of b.records.entries()) {
        const { now, stands } = state[j]!
        if (!now) continue
        const inv = stands && (r.day == null || dayAt[r.day] != null) ? inverseEdit(r.entry, now, r.made) : null
        if (!inv) {
          kept++
          continue
        }
        recordAt.push(back.push(r.day != null ? { ...inv, after: [dayAt[r.day]!] } : inv) - 1)
        undone++
      }
    } catch {
      // A read failed before anything was written: the list is given back for another „Cofnij”.
      this.quickBatches.set(batch, b)
      return fail('Nie cofnięto – spróbuj jeszcze raz.', true)
    }
    let out: EditOutcome[] = []
    try {
      out = back.length ? await this.edit(back) : []
    } catch {
      // The edit threw: whether any of it was written is not known – the list is spent, never offered again (the user looks at the list).
      return fail('Nie wiadomo, co cofnięto – sprawdź listę spraw.')
    }
    const saved = (o: { status: string }) => o.status === 'applied' || o.status === 'waiting'
    const asked = (o: { status: string }) => o.status === 'conflict' || o.status === 'removedElsewhere' || o.status === 'changedElsewhere'
    if (out.length && !out.some((o) => saved(o) || asked(o))) {
      this.quickBatches.set(batch, b)
      return fail('Nie cofnięto – spróbuj jeszcze raz.', true)
    }
    if (out.some((o) => !saved(o) && !asked(o))) {
      // Only a part was written: the real count – only what was written, not what waits for a question – and what became of the rest; the list is spent.
      const of = (pick: (o: { status: string }) => boolean) => recordAt.filter((i) => out[i] != null && pick(out[i]!)).length
      const done = of(saved)
      const refused = of((o) => !saved(o) && !asked(o))
      return { ok: false, error: quickUndoPartialText({ done, total: undone + kept, kept, waiting: of(asked), refused, dayRefused: refused === 0 }), undone: done, kept }
    }
    return { ok: true, error: null, undone, kept, ...(out.some(asked) ? { asked: true as const } : {}) }
  }

  /** The settings file as the quick capture reads it (the subcategories of „#…”, the rules of the day's block); null – not readable now. */
  private async quickRd(f: DataFolder): Promise<RdFile | null> {
    try {
      return rdFrom(((await f.recordView(SETTINGS_FILE)) ?? undefined) as RawRecord | undefined)
    } catch {
      return null
    }
  }

  /** The subcategories „#…” may name, in the order of the tree, as the settings of today have them (the preview under the field – D600). */
  async quickCategories(): Promise<QuickCategory[]> {
    const f = this.service?.folder
    const rd = f ? await this.quickRd(f) : null
    return rd ? quickCategories(rd, logicalDayOf(f ? f.clock.now() : Date.now())) : []
  }

  /** The people „Imię: …” may name (D1122), as the settings have them now. */
  async quickPeople(): Promise<QuickPeople> {
    const f = this.service?.folder
    return quickPeopleOf(f ? await this.quickRd(f) : null)
  }

  /** The logical day of the clock `quickAdd` saves with (D454: the preview of the words of dates counts from it, not from the window's clock). */
  quickToday(): string {
    return this.quickClock().today
  }

  /** The day and the logical minute of that clock, taken at one moment – the preview counts both from it (T869, D604). */
  quickClock(): QuickClock {
    const f = this.service?.folder
    const at = f ? f.clock.now() : Date.now()
    const today = logicalDayOf(at)
    return { today, nowMin: quickNowMin(today, at) }
  }

  /** What a day's evening ritual says about „Sprawy” (D383, D384, D402). */
  casesRitual(day: string): Promise<CasesRitual> {
    if (!isIsoDate(day)) throw new Error('data dnia')
    return this.need().casesRitual(day)
  }

  /** A day's ritual (D318) – counted by the helper process. */
  ritual(day: string): Promise<RitualView> {
    return this.need().ritual(day)
  }

  /**
   * T5201: a refused action of a day in main.log – the action, the day, the ids and the choice, why, its code and what the folder adds for
   * the log (`detail`); never a block's name. Done – nothing.
   */
  private refused(action: string, day: string, what: string, r: { ok: boolean; why?: string | null; code?: string; detail?: string }): void {
    if (!r.ok) this.o.log('info', dayRefusalLine(action, day, what, { why: r.why ?? '', code: r.code, detail: r.detail }))
  }

  /** An answer to a row of a day's ritual, written to its log. */
  async ritualAnswer(day: string, row: string, choice: string, value: RitualValue, item: string | null): Promise<TimerResult> {
    const r = await this.need().ritualAnswer(day, row, choice, value, item)
    this.changed()
    // The leader's own effects of an answer (an automatic end undone, the end of work) at once, not at the next check.
    if (r.ok) void this.service?.tick()
    this.refused('ritualAnswer', day, `wiersz=${logValue(row)} wybór=${logValue(choice)}`, r)
    // T5200: the code goes to the window – `gone` is no error there (D947: nothing said, the list read again).
    // D1075: `wrote` – the ids of the events of the answer, for the „Cofnij” of „Wszystkie odbyły się wg planu” (the one of „Potwierdź minione wg planu”).
    return r.ok ? { ok: true, why: null, confirm: null, wrote: { day, ids: r.written } } : { ok: false, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** A day closed (the ritual, „Jak zapisano”, „Wolne”, „Nie pamiętam”), with the ids of its events for „Cofnij” (D468). */
  async closeDay(day: string, how: CloseHow, o: CloseOptions = {}): Promise<CloseResult> {
    const r = await this.need().closeDay(day, how, o)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('closeDay', day, `sposób=${logValue(how)}`, r)
    // D1097: how many blocks it took „według planu” – the line after the close says it.
    return r.ok ? { ok: true, why: null, confirm: null, written: r.written, ...(r.confirmed?.length ? { confirmed: r.confirmed.length } : {}) } : { ok: false, why: r.why, confirm: null, written: [], ...codeOf(r) }
  }

  /**
   * D1067: the bar's „Jak minął dzień?” – the answer written as the ritual card writes it (`day.felt`), then the day closed by the ritual's way. The answer
   * stays when the close is refused (as the card's: it is the day's answer either way). D1097: `feel` null – „Zamknij bez nich” and „Według planu i
   * zamknij”, a close without an answer; `o` – the blocks „według planu” and the end of work that go with it (D1106).
   */
  async closeWithFelt(day: string, feel: FeltCost | null, o: CloseOptions = {}): Promise<CloseResult> {
    // The folder's clock, as the close's own `at` (a test clock, a logical clock ahead of the wall).
    if (feel) await this.events([{ k: 'day.felt', day, at: this.need().clock.now(), feel }])
    return this.closeDay(day, 'ritual', o)
  }

  /**
   * D1069: „jak zwykle” of the bar's „Jak się czujesz?” – the check-in of eight „nie” judged and written by the folder in its turn (`barCheckin`); the
   * windows hear it at once (the card), the leader's consequences without 15 s.
   */
  async barCheckin(day: string): Promise<CheckinWriteResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', written: [] }
    const r = await f.barCheckin(day)
    if (r.ok) {
      this.changed()
      void this.service?.tick()
    }
    this.refused('barCheckin', day, 'jak zwykle', r)
    return r
  }

  /** D1108 (T6493): the check-in of the morning plan's „Zatwierdź”, with its answers (`folder.checkin`) – the windows and the leader hear it as the bar's. */
  async checkin(day: string, answers: LoggedPools<[Answer, Answer]>): Promise<CheckinWriteResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', written: [] }
    const r = await f.checkin(day, answers)
    if (r.ok) {
      this.changed()
      void this.service?.tick()
    }
    this.refused('checkin', day, 'plan poranny', r)
    return r
  }

  /** „Cofnij” of the bar's „Check-in: jak zwykle” (D1069): the check-in it wrote taken back (`barCheckinUndo`). */
  async undoBarCheckin(day: string, ids: string[]): Promise<{ ok: boolean; why: string | null; code?: ResultCode }> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty' }
    const r = await f.barCheckinUndo(day, ids)
    if (r.ok) {
      this.changed()
      void this.service?.tick()
    }
    this.refused('undoBarCheckin', day, `zdarzenia=${idList(ids)}`, r)
    return r
  }

  /** „Cofnij” of a close (D468): its events undone – the day is among the days not closed again; `kept` – how many of its blocks „według planu” stay (T6397). */
  async undoClose(day: string, ids: string[]): Promise<CloseUndone> {
    const r = await this.need().undoClose(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoClose', day, `zdarzenia=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, ...(r.kept ? { kept: r.kept.length } : {}) } : { ok: false, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** „Cofnij” of a change of type (D1104): its events undone. */
  async undoTypeChange(day: string, ids: string[]): Promise<TimerResult> {
    const r = await this.need().undoTypeChange(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoTypeChange', day, `zdarzenia=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null } : { ok: false, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** „Odwołaj” / „Zaparkuj” of a group of today's blocks (D528), with the ids of its events for „Cofnij”. */
  async groupLog(day: string, kind: 'cancel' | 'park', ids: string[]): Promise<GroupLogResult> {
    const r = await this.need().groupLog(day, kind, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('groupLog', day, `rodzaj=${logValue(kind)} bloki=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, written: r.written, taken: r.taken, skipped: r.skipped } : { ok: false, why: r.why, confirm: null, written: [], taken: [], skipped: [], ...codeOf(r) }
  }

  /** D655 „Potwierdź minione wg planu”: today's blocks assumed before now taken as done by their plan, with the ids of its facts for „Cofnij”. */
  async confirmPast(day: string, ids: string[]): Promise<ConfirmPastResult> {
    const r = await this.need().confirmPast(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('confirmPast', day, `bloki=${idList(ids)}`, r)
    // T5200: `gone` goes to the window – „the axis is current”, no error (D943).
    return r.ok ? { ok: true, why: null, confirm: null, written: r.written, taken: r.taken, skipped: r.skipped } : { ok: false, why: r.why, confirm: null, written: [], taken: [], skipped: [], ...codeOf(r) }
  }

  /** „Cofnij” of „Potwierdź minione wg planu” (D655): its facts undone; a block changed since stays (`kept`). */
  async undoConfirmPast(day: string, ids: string[]): Promise<GroupLogUndone> {
    const r = await this.need().undoConfirmPast(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoConfirmPast', day, `zdarzenia=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, restored: r.restored, kept: r.kept } : { ok: false, why: r.why, confirm: null, restored: [], kept: [], ...codeOf(r) }
  }

  /** D1082: the starts by themselves of today's blocks „Przesuń resztę dnia o…” takes back, with the ids of its events for „Cofnij”. */
  async restStarts(day: string, ids: string[]): Promise<ConfirmPastResult> {
    const r = await this.need().restStarts(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('restStarts', day, `bloki=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, written: r.written, taken: r.taken, skipped: r.skipped } : { ok: false, why: r.why, confirm: null, written: [], taken: [], skipped: [], ...codeOf(r) }
  }

  /** „Cofnij” of `restStarts` (D1082): the starts given again; a block begun since, or one in `keep`, stays (`kept`). */
  async undoRestStarts(day: string, ids: string[], keep: string[]): Promise<GroupLogUndone> {
    const r = await this.need().undoRestStarts(day, ids, keep)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoRestStarts', day, `zdarzenia=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, restored: r.restored, kept: r.kept } : { ok: false, why: r.why, confirm: null, restored: [], kept: [], ...codeOf(r) }
  }

  /**
   * D1113: „Wstałem teraz” – from the window, Ctrl K and the bar alike: the day's file and its events in the folder's one step; the windows hear it at
   * once, the leader's pass comes without its 15 s (the routine may be due at its new hour).
   */
  async wokeNow(day: string): Promise<WokeNowResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null, text: '', undo: null }
    const r = await f.wokeNow(day)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('wokeNow', day, 'wstałem teraz', r)
    return r.ok ? { ok: true, why: null, confirm: null, text: r.text, undo: r.undo } : { ok: false, why: r.why, confirm: null, text: '', undo: null, ...codeOf(r) }
  }

  /** „Cofnij” of `wokeNow` (D1113), whole or not at all. */
  async undoWokeNow(undo: WokeNowUndo | null): Promise<TimerResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null }
    if (!undo) return { ok: false, why: 'nie ma czego cofnąć', confirm: null, code: 'clickGone' }
    const r = await f.undoWokeNow(undo)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoWokeNow', undo.day, `zdarzenia=${idList(undo.written)}`, r)
    return { ok: r.ok, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** D1114: the past of a day corrected, in the folder's one step; heard by the windows and the leader as `wokeNow`. */
  async pastChange(day: string, act: PastAct | null): Promise<PastResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null, hours: null, undo: null }
    if (!act) return { ok: false, why: 'nieznana poprawka', confirm: null, hours: null, undo: null }
    const r = await f.pastChange(day, act)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('pastChange', day, act.k, r)
    return r.ok ? { ok: true, why: null, confirm: null, hours: r.hours, undo: r.undo } : { ok: false, why: r.why, confirm: null, hours: null, undo: null, ...codeOf(r) }
  }

  /** „Cofnij” of `pastChange` (D1114), whole or not at all. */
  async undoPastChange(undo: PastUndo | null): Promise<TimerResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null }
    if (!undo) return { ok: false, why: 'nie ma czego cofnąć', confirm: null, code: 'clickGone' }
    const r = await f.undoPastChange(undo)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoPastChange', undo.day, `zdarzenia=${idList(undo.written)}`, r)
    return { ok: r.ok, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** „Zastosuj” of „Wstałeś później?” (D1113): what the card showed, in the folder's one step, heard by the windows and the leader as `wokeNow`. */
  async lateWake(day: string, shown: LateWakeShown | null): Promise<LateWakeResult> {
    const f = this.service?.folder
    if (!f || !shown) return { ok: false, why: f ? 'nie ma czego zastosować' : 'folder danych nie jest otwarty', confirm: null, text: '', undo: null }
    const r = await f.lateWake(day, shown)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('lateWake', day, 'wstałeś później', r)
    return r.ok ? { ok: true, why: null, confirm: null, text: r.text, undo: r.undo } : { ok: false, why: r.why, confirm: null, text: '', undo: null, ...codeOf(r) }
  }

  /** „Cofnij” of `lateWake`, whole or not at all. */
  async undoLateWake(undo: LateWakeUndo | null): Promise<TimerResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null }
    if (!undo) return { ok: false, why: 'nie ma czego cofnąć', confirm: null, code: 'clickGone' }
    const r = await f.undoLateWake(undo)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoLateWake', undo.day, `zdarzenia=${idList([...undo.written, ...undo.parks])}`, r)
    return { ok: r.ok, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** D1115: „Przesuń resztę o N min” of the bar, in the folder's one step, heard by the windows and the leader as `wokeNow`. */
  async shiftRest(day: string, shown: RestLateShown): Promise<RestLateDone> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty' }
    const r = await f.shiftRest(day, shown)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('shiftRest', day, `od=${shown.onto} o=${shown.minutes}`, r)
    return r
  }

  /** „Cofnij” of `shiftRest`, whole or not at all. */
  async undoShiftRest(undo: RestLateUndo): Promise<TimerResult> {
    const f = this.service?.folder
    if (!f) return { ok: false, why: 'folder danych nie jest otwarty', confirm: null }
    const r = await f.undoShiftRest(undo)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoShiftRest', undo.day, `zdarzenia=${idList(undo.written)}`, r)
    return { ok: r.ok, why: r.why, confirm: null, ...codeOf(r) }
  }

  /** „Cofnij” of a group's „Odwołaj” / „Zaparkuj” (D529): its events undone; a block begun since stays (`kept`). */
  async undoGroupLog(day: string, ids: string[]): Promise<GroupLogUndone> {
    const r = await this.need().undoGroupLog(day, ids)
    this.changed()
    if (r.ok) void this.service?.tick()
    this.refused('undoGroupLog', day, `zdarzenia=${idList(ids)}`, r)
    return r.ok ? { ok: true, why: null, confirm: null, restored: r.restored, kept: r.kept } : { ok: false, why: r.why, confirm: null, restored: [], kept: [], ...codeOf(r) }
  }

  /** The computers of the folder for the settings (A3-13); without a folder only this one. */
  async computerList(): Promise<ComputerRow[]> {
    return (await this.service?.folder?.computerList()) ?? [{ ...this.selfRow(), self: true, seenAt: null, state: 'used', forgotten: false, lastPresence: null }]
  }

  /** This device without a folder open: named as the folder would name it (a phone – „iPhone”, T4018), with its device. */
  private selfRow(): { id: string; name: string; device: Device } {
    const device = this.o.device ?? 'pc'
    return { id: this.o.computer(), name: deviceName({ name: this.o.computerName, computer: this.o.computer(), device }), device }
  }

  /** The days the morning shows to close, each with its ritual (from the ritual's first day, D320). */
  async unclosedDays(): Promise<UnclosedDay[]> {
    const f = this.need()
    const from = await f.ritualDay()
    const out: UnclosedDay[] = []
    const open = await f.unclosedDays(from)
    // A day that cannot be counted now (its log not readable) waits; the others are shown.
    for (const d of open) {
      const ritual = await f.ritual(d.date).catch(() => null)
      if (ritual) out.push({ ...d, closed: false, ritual })
    }
    // Yesterday closed, with what came after the close (spec „rano widać je w jednym wierszu informacji”).
    const yesterday = addDays(logicalDayOf(f.clock.now()), -1)
    if (from && yesterday >= from && !open.some((d) => d.date === yesterday)) {
      const ritual = await f.ritual(yesterday).catch(() => null)
      if (ritual?.closed && ritual.rows.some((r) => r.afterClose)) out.push({ date: yesterday, presence: true, closed: true, ritual })
    }
    return out
  }

  /**
   * The game for the window (D322): the streak, the notes, the room, the cassettes, and the full-screen celebrations not
   * shown on this computer yet; null – no game (before its first day is written, no ritual yet).
   */
  game(): Promise<GameScreen | null> {
    const f = this.need()
    // One count at a time for the window's asks (every change of the data, every minute): a slow first count – days
    // graded by the helper process – is never started again beside itself.
    if (this.gameRun?.folder === f) return this.gameRun.run
    const run = (async () => {
      const view = await f.gameState()
      if (!view) return null
      return { ...view, due: await f.celebrationsDue(view, logicalDayOf(f.clock.now())) }
    })().finally(() => {
      if (this.gameRun?.run === run) this.gameRun = null
    })
    this.gameRun = { folder: f, run }
    return run
  }

  private gameRun: { folder: DataFolder; run: Promise<GameScreen | null> } | null = null

  /** Celebrations the main window showed (or let go): never again on this computer. */
  celebrated(keys: readonly string[]): Promise<void> {
    return this.need().markCelebrated(keys)
  }

  /** „Strona B tygodnia” of the week that ended (spec „Plan poranny”): its days and the week before, each as its grade counts it. */
  sideB(): Promise<SideB> {
    return this.need().sideB()
  }

  /** The blocks of every day with a file, for the global search (Ctrl K, T651). */
  searchDays(): Promise<SearchCorpus> {
    return this.need().searchDays()
  }

  /** The statistics of the frozen days of a period (D358, spec „Etap 2”). */
  stats(period: StatsPeriod): Promise<StatsResult> {
    return this.need().stats(period)
  }

  /** „Długość z historii” (N6, D625): the minutes the blocks finished in the last 90 days ran, by subcategory. */
  durationHistory(): Promise<DurationHistory> {
    return this.need().durationHistory()
  }

  /** The blocks added by hand before, for the suggestions of a new block (D1120). */
  pastBlocks(): Promise<PastBlock[]> {
    return this.need().pastBlocks()
  }

  /**
   * The tasks a new one can learn its subcategory and estimate from (D1121) – for the bar's field and the window „Do Skrzynki”, which load no
   * data of their own: of the subcategories there are today, never one gone or archived.
   */
  async pastTasks(): Promise<PastTask[]> {
    const f = this.service?.folder
    const rd = f ? await this.quickRd(f) : null
    if (!f || !rd) return []
    const requests = (await f.collection('request')).map(requestFrom).filter((r): r is RequestRecord => !!r)
    return pastTasksOf(requests, new Set(quickCategories(rd, logicalDayOf(f.clock.now())).map((c) => c.id)))
  }

  /** The week of a date (D356): seven days from Monday on one axis – type, blocks, boundary, regeneration. */
  async weekView(date: string): Promise<WeekView> {
    if (!isIsoDate(date)) throw new Error('data tygodnia')
    return this.need().weekView(date)
  }

  /**
   * Days of the horizon on one axis (D417 „3 dni”, D418 „Agenda”): 1 to `DAYS_VIEW_MAX` dates, each a date, none twice
   * (checked here – the window never asks the helper process for an unbounded count); `opts.energy` false – without the
   * curves of energy (T954; anything else – with them).
   */
  async daysView(dates: unknown, opts?: unknown): Promise<DaysView> {
    if (!Array.isArray(dates) || !dates.length || dates.length > DAYS_VIEW_MAX || !dates.every(isIsoDate) || new Set(dates).size !== dates.length) throw new Error('dni widoku')
    const energy = !(opts && typeof opts === 'object' && (opts as { energy?: unknown }).energy === false)
    return this.need().daysView(dates as string[], undefined, energy)
  }

  /** The month shown in „Kalendarz” (D418, 'RRRR-MM'): its days' blocks (all of them, D429) and load. */
  async monthView(month: unknown): Promise<MonthView> {
    if (typeof month !== 'string' || !isMonth(month)) throw new Error('miesiąc kalendarza')
    return this.need().monthView(month)
  }

  /** A month's goals (D356) with the month before's and the progress so far. */
  async goals(month: string): Promise<GoalsView> {
    if (!isMonth(month)) throw new Error('miesiąc celów')
    return this.need().goalsView(month)
  }

  /** A change of a month's goals from the window (checked here: numbers in their ranges, null – no goal, the step skipped). */
  async setGoals(month: unknown, patch: unknown): Promise<EditOutcome[]> {
    const p = goalsPatchFrom(month, patch)
    if (!p.ok) throw new Error(p.why)
    const out = await this.need().setGoals(p.month, p.patch)
    this.changed()
    return out.map((o) => ({ status: o.status, ...(o.status === 'waiting' ? { why: o.why } : {}) }))
  }

  /**
   * The calibration (spec „Kalibracja”): its period, the proposals of its review with the felt cost gathered, and where
   * the review waits today – the morning plan, the settings after 3 × „Nie teraz” (D119), or nowhere.
   */
  async calibration(o: { felt?: boolean } = {}): Promise<CalibrationScreen> {
    const f = this.need()
    const c = await f.calibration(undefined, o)
    // rd.json not readable now: its review's state is unknown – proposed nowhere (a review done would come back).
    const raw = await f.recordView(SETTINGS_FILE).then(
      (v) => ({ ok: true as const, v }),
      () => ({ ok: false as const, v: undefined })
    )
    const review = rdFrom(raw.v).calibrationReview
    const prompt = raw.ok ? reviewPrompt(c.period, logicalDayOf(f.clock.now()), { deferrals: review.deferrals, reviewed: review.reviewed != null }) : 'none'
    return { ...c, prompt, ...review }
  }

  /** Your answer to a question of the timer (its id names its day). */
  async answer(id: string, answer: string, value: number | null): Promise<TimerResult> {
    const r = await this.need().answer(id, answer, value)
    this.changed()
    if (r.ok) void this.service?.tick()
    return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
  }

  /**
   * Questions the window showed (spec D231: seen only in the open icon's panel or the main window in the foreground with
   * presence at this computer): written when this computer had input in the last minute.
   */
  async seen(ids: string[], how: 'panel' | 'main' | 'notification' | 'bar'): Promise<number> {
    const s = this.service
    if (!s || !ids.length) return 0
    const last = s.lastInput
    if (how !== 'notification' && how !== 'bar' && (last == null || s.folder.clock.now() - last > SEEN_PRESENCE_MS)) return 0
    const n = await s.folder.markSeen(ids.slice(0, 20), how)
    if (n) this.changed()
    return n
  }

  /** A click of the desktop bar or the icon (input in the next 10 s is the app's own). */
  clickedApp(): void {
    this.service?.clickedApp()
  }

  /** Your answer to a question; what the window says then (a phone's own copy waiting for a computer – T4750), none – nothing. */
  async resolve(id: string, choice: 'mine' | 'theirs'): Promise<string | void> {
    const f = this.need()
    if (id.startsWith(COPY_PREFIX)) {
      const copy = id.slice(COPY_PREFIX.length)
      // `resolveCopy` takes „mine” for the file: this device's own copy is „mine” in its question (T4481).
      const said = await f.resolveCopy(copy, this.ownCopy(copy) ? (choice === 'mine' ? 'theirs' : 'mine') : choice)
      this.changed()
      return said ?? undefined
    }
    const q = f.queue.questions().find((x) => x.edit.id === id)
    let restoreFrom: RawRecord | undefined
    // A record removed elsewhere comes back from its last version in the history, your fields laid over it. A phone fetches
    // the history from OneDrive first (D837); not now – the question stays (never a record of your fields alone).
    if (q && q.outcome.status === 'removedElsewhere' && choice === 'mine') {
      const c = classify(q.edit.rel)
      if (c) {
        const { kind, id: rid } = historyKey(c)
        if (!(await f.history.fetched(kind, rid))) throw new Error(HISTORY_AWAY)
        const last = (await f.history.list(kind, rid))[0]
        if (isPlain(last?.record)) restoreFrom = last.record
      }
    }
    // „Zostaw moje” for a field of a block removed elsewhere (DA-1): your version goes to the record's history, laid on the newest version that
    // had the block – the history listed here, before the queue's turn (a phone fetches it from OneDrive first, D837, and the fetch's writes
    // take a turn of the queue: never from inside one). Not fetched, not readable, not written – the question stays and the window says why.
    // The question as the turn finds it decides: one that became a question about a removed block meanwhile (a run of the queue between this
    // look and the turn) was answered with no history listed – nothing kept (never a version of your fields alone), listed now, answered again.
    const goneIn = (x: typeof q) => !!x && x.outcome.status === 'conflict' && choice === 'mine' && x.outcome.fields.some((y) => y.gone)
    let asked = q
    for (let listed = false; ; listed = true) {
      let versions: unknown[] | null = null
      if (goneIn(asked)) {
        const c = classify(asked!.edit.rel)
        versions = []
        if (c) {
          const { kind, id: rid } = historyKey(c)
          if (!(await f.history.fetched(kind, rid))) throw new Error(HISTORY_AWAY)
          let unread = false
          versions = (
            await f.history.list(kind, rid, () => {
              unread = true
            })
          ).map((v) => v.record)
          if (unread) throw new Error(FILE_UNREAD_TEXT)
        }
      }
      const known = versions
      if (await f.queue.resolve(id, choice, restoreFrom, (edit, fields) => (known ? f.records.keepGone(edit.rel, fields, known) : Promise.resolve(null)))) break
      asked = f.queue.questions().find((x) => x.edit.id === id)
      if (!goneIn(asked)) break
      if (known || listed) throw new Error(FILE_UNREAD_TEXT)
    }
    await f.queue.apply(f.records)
    this.changed()
  }

  async monthEvents(month: string, kinds: string[]): Promise<unknown[]> {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('miesiąc')
    return this.need().monthEvents(month, kinds)
  }

  /**
   * The counters of requests – today, this week (from Monday), per person in the week – from the logs of the days (T479,
   * A6-03): requests from the bar are there, the queue's estimates are not the time. `complete` false: a day's logs could
   * not all be read now (the numbers may be short).
   */
  async requestCounters(): Promise<RequestCounters> {
    const f = this.need()
    const now = f.clock.now()
    const today = logicalDayOf(now)
    const from = weekStart(today)
    const dates: string[] = []
    for (let d = from; d <= today; d = addDays(d, 1)) dates.push(d)
    // The days of the week read side by side (a slow folder never waits for seven reads in a row).
    const reads = await Promise.all(dates.map(async (date) => ({ date, read: await f.readDay(date) })))
    const days = reads.map(({ date, read }) => ({ date, events: read.events as AnyEvent[] }))
    return { ...requestCounters(days, today, from, now), complete: reads.every((r) => r.read.complete) }
  }

  async historyList(): Promise<HistoryRecord[]> {
    const f = this.need()
    const out: HistoryRecord[] = []
    for (const r of await f.history.records()) {
      const rel = relOf(r.kind, r.id)
      const exists = rel ? (await f.recordView(rel).catch(() => undefined)) !== undefined : false
      out.push({ ...r, rel, exists })
    }
    return out
  }

  async historyVersions(kind: string, id: string): Promise<HistoryVersion[]> {
    // A phone: the record's versions on OneDrive fetched first (D837); not now – said, never a part of them.
    if (!(await this.need().history.fetched(kind, id))) throw new Error(HISTORY_AWAY)
    return (await this.need().history.list(kind, id)).map((v) => ({ file: v.file, savedAt: v.savedAt, savedBy: v.savedBy, reason: v.reason, record: v.record }))
  }

  /** „Ostatnio usunięte” (N24): `DataFolder.removedItems`. */
  historyRemoved(): Promise<RemovedList> {
    return this.need().removedItems()
  }

  /** A version from the history becomes the record again: your edit of the fields it differs in (or the record anew). */
  async historyRestore(kind: string, id: string, file: string): Promise<EditOutcome[]> {
    const f = this.need()
    const rel = relOf(kind, id)
    if (!rel) throw new Error('nieznany rekord')
    if (!(await f.history.fetched(kind, id))) throw new Error(HISTORY_AWAY)
    const v = (await f.history.list(kind, id)).find((x) => x.file === file)
    if (!v || !isPlain(v.record)) throw new Error('nie ma takiej wersji')
    const entry = await this.restoreEntry(rel, v.record)
    return entry ? this.edit([entry]) : []
  }

  /** The edit that makes `rel` hold `value` again: the fields it differs in, or the record anew; null – the same already. */
  private async restoreEntry(rel: string, value: RawRecord): Promise<EditEntry | null> {
    const now = await this.need().recordView(rel)
    // The days written once (the ritual's and the game's first, D320, T509) and the review's state: an older version of
    // rd.json never takes them away nor back (T504, A3-02) – the game would start again, a done review be proposed again.
    if (rel === SETTINGS_FILE && now) value = keptOnRestore(now, value)
    const entry: EditEntry = now
      ? { rel, edits: diffRecords(now, value).map((c) => ({ path: c.path, base: c.before, value: c.after })) }
      : { rel, create: true, edits: Object.entries(value).map(([k, x]) => ({ path: [k], base: undefined, value: x })) }
    return entry.edits.length ? entry : null
  }

  /** The backups of the open folder, newest first (spec „Kopie zapasowe”). */
  async backups(): Promise<BackupInfo[]> {
    if (!this.folder) return []
    return listBackups(join(this.folder, 'backups'))
  }

  /** The records a backup holds that can be taken back one by one (settings, templates, lectures, requests, routines, all-day events, days). */
  async backupRecords(zipFile: string): Promise<string[]> {
    return (await backupEntries(zipFile)).filter(isRecordRel)
  }

  /**
   * The records of a backup as the window lists them (D321): each with its kind and what names it in the interface –
   * a day its date, a template, routine or lecture its name, an all-day event its title, a request its note, person and day it was added – never an
   * id. The ZIP is read once.
   */
  async backupContents(zipFile: string): Promise<BackupRecord[]> {
    const named = (rel: string) => isRecordRel(rel) && !['settings', 'day'].includes(classify(rel)!.kind)
    const { entries, files } = await readBackupFiles(zipFile, named)
    return entries.filter(isRecordRel).map((rel) => {
      const c = classify(rel)!
      let v: unknown = null
      try {
        v = JSON.parse(files.get(rel)?.toString('utf8') ?? 'null')
      } catch {
        v = null
      }
      const r = isPlain(v) ? v : {}
      const text = (x: unknown) => (typeof x === 'string' && x.trim()) || null
      const inner = (x: unknown): Record<string, unknown> => (isPlain(x) ? x : {})
      return {
        rel,
        kind: c.kind,
        date: c.date,
        // A task of „Sprawy” by its title (D384), a request by its note; an attachment with no name of its own (D410) by its
        // file, its page's title or its domain.
        name: text(r.name) ?? text(r.title) ?? text(r.note) ?? (c.kind === 'attachment' ? (text(inner(r.file).fileName) ?? text(inner(r.link).title) ?? text(inner(r.link).domain)) : null),
        person: c.kind === 'request' && r.kind !== 'task' ? text(r.person) : null,
        ...(c.kind === 'request' && r.kind === 'task' ? { task: true } : {}),
        // 0 – the model's „unknown” (`requestFrom`), never a date.
        at: c.kind === 'request' && typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) && r.createdAt > 0 ? r.createdAt : null
      }
    })
  }

  /**
   * This computer to another folder (the banner „Dane przeniesiono do …”, D321, or the move of a restored backup tried
   * again): opened, and config.json remembers it; the folder it worked in stays when the new one does not open.
   */
  async moveTo(dir: string): Promise<{ ok: boolean; error: string | null }> {
    const to = resolve(dir)
    const r = await this.switchTo(to)
    if (!r.ok) {
      if (this.moving?.to === to) {
        this.moving.error = r.error
        await this.savePendingMove()
        this.changed()
      }
      return r
    }
    const m = this.moving
    if (m?.to === to) {
      this.moving = null
      await this.savePendingMove()
      if (m.from) await this.markMoved(m.from, to, m.at)
    }
    this.o.onFolder?.(to)
    return r
  }

  /** The restored backup's folder that did not open, kept in this computer's app data (gone once it opened). */
  private async savePendingMove(): Promise<void> {
    const file = join(this.o.userData, PENDING_MOVE_FILE)
    const m = this.moving
    await (m?.error != null ? mkdir(this.o.userData, { recursive: true }).then(() => writeFileAtomic(file, JSON.stringify(m))) : rm(file, { force: true })).catch((e) =>
      this.o.log('warn', 'stan przywróconej kopii nie zapisał się', e)
    )
  }

  /** After a restart: the restored backup's folder that did not open waits again in „Dane” of the folder it came from. */
  private async loadPendingMove(dir: string): Promise<void> {
    if (this.pendingLoaded || this.moving) return
    this.pendingLoaded = true
    try {
      const v = JSON.parse(await readFile(join(this.o.userData, PENDING_MOVE_FILE), 'utf8')) as unknown
      if (!isPlain(v) || v.from !== dir || typeof v.to !== 'string' || typeof v.at !== 'number') return
      // The restored folder removed meanwhile: nothing left to move to.
      if (!(await stat(v.to).catch(() => null))) return void (await rm(join(this.o.userData, PENDING_MOVE_FILE), { force: true }).catch(() => undefined))
      this.moving = { from: dir, to: v.to, at: v.at, error: typeof v.error === 'string' ? v.error : 'folder nie otworzył się' }
    } catch {
      // None (or unreadable): nothing waits.
    }
  }

  /**
   * Opens another folder the way the spec changes it („najpierw otwiera nowy folder, a stary zamyka dopiero po
   * sukcesie”): one without this app's data – not there, or OneDrive still bringing its rd.json – is refused at once;
   * one that still does not open leaves the folder before working (`openNow`) – or, when that one was not open either,
   * tried again instead of the new one.
   */
  private async switchTo(to: string): Promise<{ ok: boolean; error: string | null }> {
    const probe = await DataHub.probe(to)
    if (!probe.exists) return { ok: false, error: 'tego folderu nie ma na tym komputerze (OneDrive mógł go jeszcze nie pobrać)' }
    if (probe.unreadable) return { ok: false, error: `nie mogę go teraz odczytać (${probe.unreadable})` }
    if (!probe.hasData) return { ok: false, error: 'nie ma w nim (jeszcze) danych Regulated Day – gdy OneDrive je pobierze, spróbuj ponownie' }
    const before = this.folder
    if (await this.open(to)) return { ok: true, error: null }
    const error = this.lastOpenError ?? 'folder nie otworzył się'
    if (!this.service && before && before !== to) void this.open(before)
    return { ok: false, error }
  }

  /** The CSV export of a range of days into a folder (D300, D321): the paths of its files. */
  exportCsv(from: string, to: string, dir: string): Promise<string[]> {
    return this.need().exportCsv(from, to, dir)
  }

  /**
   * Chosen records of a backup taken back (spec „Przywracanie w aplikacji: wybrane rekordy”): each is your edit of the
   * fields it differs in (or the record anew), through the queue – so the history keeps what it was before.
   */
  async restoreRecords(zipFile: string, rels: readonly string[]): Promise<RestoreOutcome[]> {
    const wanted = new Set(rels)
    const backup = await readBackupFiles(zipFile, (rel) => wanted.has(rel))
    const files = backup.files
    const allowed = new Set(backup.entries.filter(isRecordRel))
    for (const rel of rels) if (!allowed.has(rel)) throw new Error(`w kopii nie ma rekordu ${rel}`)
    const entries: EditEntry[] = []
    const same: string[] = []
    for (const rel of [...wanted]) {
      const bytes = files.get(rel)
      let value: unknown
      try {
        value = bytes ? JSON.parse(bytes.toString('utf8')) : null
      } catch {
        throw new Error(`rekord ${rel} w kopii jest uszkodzony`)
      }
      if (!isPlain(value)) throw new Error(`rekord ${rel} w kopii jest uszkodzony`)
      const entry = await this.restoreEntry(rel, value)
      if (entry) entries.push(entry)
      else same.push(rel)
    }
    // One outcome per record chosen: what the queue did with it – waiting behind a question is its own (it never goes by
    // itself) – or „the same already” (nothing written).
    const done = entries.length ? await this.edit(entries) : []
    const statusOf = (o: EditOutcome | undefined): RestoreOutcome['status'] => (!o ? 'waiting' : o.status === 'waiting' && o.why === BEHIND_QUESTION ? 'behindQuestion' : o.status)
    const out: RestoreOutcome[] = [...entries.map((e, i) => ({ rel: e.rel, status: statusOf(done[i]) })), ...same.map((rel) => ({ rel, status: 'same' as const }))]
    // The files of the attachments chosen (T838, T839) – only of a record written, waiting for the folder or the same
    // already (one behind a question gets none: a folder without its record is never cleaned up): from the backup when it
    // has them (a weekly one, D410), else from the folder's weekly backups; never over a file there.
    const wantedFiles = new Set(
      out.flatMap((o) => {
        const c = classify(o.rel)
        const file = c?.kind === 'attachment' && (o.status === 'applied' || o.status === 'waiting' || o.status === 'same') ? attachmentFileRelOf(files.get(o.rel) ?? null) : null
        return file ? [file] : []
      })
    )
    if (wantedFiles.size && this.folder) {
      const folder = this.folder
      const ids = new Set([...wantedFiles].map((rel) => rel.split('/')[1]!))
      // Two steps apart (T838): a backup whose files cannot be read now never keeps the weekly ones from bringing theirs.
      await restoreAttachmentFiles(zipFile, ids, folder, wantedFiles).catch((e) => this.o.log('warn', 'pliki załączników z wybranej kopii nie wróciły', e))
      await fillAttachmentFiles(folder, wantedFiles, { backupsDir: join(folder, 'backups') }).catch((e) => this.o.log('warn', 'pliki załączników z kopii tygodniowych nie wróciły', e))
    }
    return out
  }

  /**
   * The whole backup into a new folder (spec „cały folder do nowego folderu”, T117): written there – never over a folder
   * with anything in it, nor inside the open folder (each of its backups would carry the copy) – then the folder it came
   * from gets the marker „przeniesiono do …” (the other computers propose the move) and this computer works in the new
   * one. A new folder that does not open leaves this computer in the one before; the move waits for `moveTo` (its
   * „Spróbuj ponownie”).
   */
  async restoreWhole(zipFile: string, target: string, at = Date.now()): Promise<{ to: string; ok: boolean; error: string | null }> {
    const to = resolve(target)
    if (this.folder && within(to, this.folder)) throw new Error('Nowy folder leży w obecnym folderze danych – wybierz folder poza nim.')
    // The attachments' files a daily backup lacks: from this folder, else its weekly backups (T838).
    const files = await restoreToFolder(zipFile, to, this.folder ? { from: this.folder, backupsDir: join(this.folder, 'backups') } : {})
    this.o.log('info', `kopia ${zipFile} przywrócona do ${to}: ${files} plików`)
    this.moving = { from: this.folder, to, at, error: null }
    return { to, ...(await this.moveTo(to)) }
  }

  /**
   * The marker „przeniesiono do …” in the folder moved from (best effort – the restore stands): the new folder also by
   * its path from the old one, so a computer whose OneDrive lies elsewhere (another user's profile) finds it.
   */
  private async markMoved(from: string, to: string, at: number): Promise<void> {
    const marker = { to, rel: relative(from, to), at, by: this.o.computer() }
    // A folder no longer there (OneDrive unlinked, the folder removed – the very reason a backup was restored) is never made again just for
    // the marker (T515, DA-4): OneDrive would send an empty folder to the other computers.
    await rootGuarded(nodeFs, from)
      .writeAtomic(join(from, MOVED_FILE), `${JSON.stringify(marker, null, 2)}\n`)
      .catch((e) => this.o.log('warn', `znacznik „przeniesiono do …” w ${from} nie zapisał się`, e))
  }

  /**
   * The marker „przeniesiono do …” in the open folder (another computer restored a backup into a new one), or null:
   * the new folder found from this one by the marker's relative path (the absolute one of the computer that wrote it
   * only without it).
   */
  async movedTo(): Promise<MovedTo | null> {
    const folder = this.folder
    if (!folder) return null
    try {
      const v = JSON.parse(await readFile(join(folder, MOVED_FILE), 'utf8')) as unknown
      if (!isPlain(v) || typeof v.to !== 'string' || typeof v.at !== 'number' || typeof v.by !== 'string') return null
      return { to: typeof v.rel === 'string' && v.rel ? resolve(folder, v.rel) : v.to, at: v.at, by: v.by }
    } catch {
      return null
    }
  }

  /**
   * The first computer's folder and shared data, made at „Zakończ” (the only place the app creates a data folder) and
   * before the folder opens: its first check – the leader making today's day – sees the wizard's settings, never the
   * defaults. rd.json goes last, so a folder with it holds the whole set. A file already there is never written over: the
   * same content is skipped (a „Zakończ” again after a failed one), another refuses – OneDrive may still be bringing
   * the data of a folder whose rd.json has not come yet.
   */
  static async createFirst(dir: string, records: ReadonlyArray<{ rel: string; value: RawRecord }>, computer: string, at: number, fs: DataFs = nodeFs): Promise<void> {
    await mkdir(dir, { recursive: true })
    const stamp = (v: RawRecord) => {
      const { updatedAt: _a, updatedBy: _b, ...rest } = v
      return rest
    }
    const ordered = [...records.filter((r) => r.rel !== SETTINGS_FILE), ...records.filter((r) => r.rel === SETTINGS_FILE)]
    for (const r of ordered) {
      const c = classify(r.rel)
      if (!c || c.conflict || c.kind === 'log' || c.kind === 'presence' || c.kind === 'grades') throw new Error(`nie można utworzyć ${r.rel}`)
      const abs = join(dir, c.canonical)
      const now = await fs.read(abs)
      if (now) {
        let same = false
        try {
          const old = JSON.parse(now.toString('utf8')) as unknown
          same = isPlain(old) && deepEqual(stamp(old), stamp(r.value))
        } catch {
          // A broken file is someone's data too: refused below.
        }
        if (same) continue
        throw new Error(`w folderze jest już ${c.canonical} – jeśli to dane z innego komputera, poczekaj, aż OneDrive je pobierze, i dołącz do nich`)
      }
      await fs.writeAtomic(abs, `${JSON.stringify({ ...r.value, updatedAt: at, updatedBy: computer }, null, 2)}\n`)
    }
  }

  /** Where the wizard proposes the data folder: OneDrive\RegulatedDay, else Documents\RegulatedDay. */
  static defaultFolder(documents: string): string {
    const od = process.env.OneDrive || process.env.OneDriveConsumer || process.env.OneDriveCommercial
    return join(od || documents, 'RegulatedDay')
  }

  /**
   * The files of a CSV export (D300) already in `dir`: an earlier export there. A folder that is not there has none; one
   * whose list cannot be read rejects – never taken for an empty one (its files would be replaced without the question).
   */
  static async csvFilesIn(dir: string): Promise<string[]> {
    let list: string[]
    try {
      list = await readdir(dir)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw new Error(`nie mogę odczytać folderu ${dir} (${e instanceof Error ? e.message : String(e)})`)
    }
    const names = new Set(list.map((n) => n.toLowerCase()))
    return Object.keys(CSV_HEADERS).filter((n) => names.has(n))
  }

  /** Inside one of this user's OneDrive folders (by the environment; E4a reads the registry). */
  static inOneDrive(dir: string): boolean {
    return [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].filter((x): x is string => !!x).some((root) => within(dir, root))
  }

  /** What is in a folder the wizard is pointed at: nothing, this app's data (rd.json), or something else. */
  static async probe(dir: string): Promise<FolderProbe> {
    const path = resolve(dir)
    const base: FolderProbe = { path, exists: false, empty: true, hasData: false, unreadable: null, entries: 0, inOneDrive: DataHub.inOneDrive(path) }
    const st = await stat(path).catch(() => null)
    if (!st) return base
    if (!st.isDirectory()) return { ...base, exists: true, empty: false, unreadable: 'To jest plik, nie folder.' }
    let names: string[]
    try {
      names = await readdir(path)
    } catch (e) {
      return { ...base, exists: true, empty: false, unreadable: e instanceof Error ? e.message : String(e) }
    }
    const entries = names.filter((n) => !NOISE.has(n.toLowerCase()))
    const out: FolderProbe = { ...base, exists: true, empty: entries.length === 0, entries: entries.length }
    if (!names.includes(SETTINGS_FILE)) return out
    // rd.json there: this app's data – read to be sure (a file OneDrive is still fetching is unknown, never missing).
    try {
      JSON.parse(await readFile(join(path, SETTINGS_FILE), 'utf8'))
      return { ...out, hasData: true }
    } catch (e) {
      return { ...out, hasData: true, unreadable: e instanceof Error ? e.message : String(e) }
    }
  }

  /**
   * „Zawsze przechowuj na tym urządzeniu” (spec „Kilka komputerów”): the folder and everything in it pinned in OneDrive,
   * backups/ left as OneDrive decides (each computer would otherwise fetch every backup). attrib, no administrator.
   */
  static pin(dir: string): Promise<void> {
    const run = (args: string[]) =>
      new Promise<void>((done, fail) => execFile('attrib.exe', args, { windowsHide: true, timeout: 120_000 }, (e) => (e ? fail(e) : done())))
    return (async () => {
      await run(['+P', '-U', dir])
      await run(['+P', '-U', join(dir, '*'), '/S', '/D'])
      const backups = join(dir, 'backups')
      if (await stat(backups).catch(() => null)) {
        await run(['-P', backups])
        await run(['-P', join(backups, '*'), '/S', '/D'])
      }
    })()
  }
}
