// adapted from FI src/mobile/host/host.ts @ adfd8dd
/**
 * The phone's `window.rd` (TEL3, T4160–T4166): what the main process of a computer does, in the app's web view – the data hub
 * of the computers (`main/data/hub.ts`, the same `dataApi` as the computer's IPC) over the mirror of OneDrive, opened as the
 * phone (`device: 'phone'`, D809), the bar's engine (`main/widget.ts` – the timer of the main window), this phone's presence
 * on the foreground (T4011), the notifications – live while the app is open, planned ahead for iOS (D806). The computers'
 * renderer runs over it unchanged; what only a computer does (the desktop bar, the autostart, the updates, the helper, the
 * logs, the dialogs of Windows) answers with a neutral value, never an error.
 */
import { existsSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { AppInfo, AttachmentOpen, AutostartState, BarScreens, OldLogs, QuickAddManyResult, QuickAddResult, QuickExtra, QuickShortcut, QuickUndoResult, RdApi, WidgetActResult } from '@shared/api'
import { quickExtraFrom } from '@shared/api'
import { blockName } from '@shared/blockName'
import { marketDay } from '@shared/calendar/holidays'
import { paths, SETTINGS_FILE } from '@shared/data/paths'
import { attachmentFileRel, attachmentFrom, attachmentRel, type Attachment } from '@shared/model/attachment'
import { snapshotOf } from '@shared/engine/context'
import { casesFrom } from '@shared/engine/cases'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom, NOTICE_KINDS, patchMachinePrefs, type MachinePrefs, type NoticeKind } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'
import { routineFrom, type Routine } from '@shared/model/routines'
import { safeLinkUrl } from '@shared/noteLink'
import { dayNotices, plannedNotices, PLAN_DAYS, SIGNING_NOTICE_PREFIX, type NoticeCandidate, type PlannedNotice } from '@shared/notifyPlan'
import { phoneVersionWarning, type PhoneVersionWarning } from '@shared/phoneVersion'
import { quickListSavedText } from '@shared/quickList'
import { likeFrom, type TaskLike } from '@shared/similar'
import { logicalDayOf, weekStart } from '@shared/time/day'
import { addDays, isIsoDate } from '@shared/time/zone'
import { UPDATES_OFF } from '@shared/updateView'
import { noFolderView, type WidgetView } from '@shared/widget'
import { rememberQuickBatch } from '../quickBatch'
import { dataApi, type DataApi } from '../../main/data/dataApi'
import type { DataFolder } from '../../main/data/folder'
import type { HistoryRemote } from '../../main/data/history'
import { ATTACH_MAX, GONE_TEXT, nodeAttachmentFiles, openAttachment } from '../../main/data/attachments'
import { DataHub, type HubOptions } from '../../main/data/hub'
import { morningCardIpc, planArrangedIpc, planPushedIpc, WidgetEngine } from '../../main/widget'
import { FetchesEndedError, LOG_WINDOW_DAYS, MIRROR } from '../sync/engine'
import { GraphError, isItemError } from '../sync/graph'
import { NO_PREVIEW_TEXT, PREVIEW_MAX_BYTES, previewOf, tooBigText, type PreviewFile } from './preview'

/** What only a computer does. */
export const PC_ONLY = 'To zrobisz na komputerze – na telefonie tej funkcji nie ma.'
/** The phone's name in the folder (T4018: the window calls every phone „iPhone”). */
export const PHONE_NAME = 'iPhone'
/** The phone's own state of the folder (journal, queue, life marker – T4062): in the mirror's database, never synced. */
export const STATE_ROOT = '/state'
/**
 * In use on the foreground: its presence „used” refreshed this often at most (T4011) – well within the minute a question
 * seen in the window needs presence (`hub.seen`, D231; T4188). Looked at twice as often (T4197): a timer a moment ahead of
 * the folder's clock never leaves it 60 s old.
 */
export const USE_EVERY_MS = 30_000
/** The notices planned again this long after a change of the data (several changes – one plan). */
export const PLAN_DEBOUNCE_MS = 1500
/** … and this often while the app is open (a new day, a block begun on a computer). */
export const REPLAN_EVERY_MS = 10 * 60_000

const ID_KEY = 'rd.phone.id'
const PREFS_KEY = 'rd.phone.prefs'
const NOTIFY_KEY = 'rd.phone.notify'
/** The notices iOS has in its plan and showed (key → moment, T4198): a cold start never shows one of them again. */
const PLANNED_KEY = 'rd.phone.planned'
/** The days older than the mirror's window OneDrive has no logs of (T4190): never offered to fetch again. */
const NO_LOGS_KEY = 'rd.phone.noLogs'
/**
 * The days older than the mirror's window whose logs' fetch did not end whole (T4667): marked before it, taken off once one ends
 * whole – a fetch broken off (no network, a log refused, iOS ending the app) leaves only a part of the day's logs here.
 */
const PARTIAL_LOGS_KEY = 'rd.phone.partialLogs'
/** No folder open here (the first copy, another folder being copied). */
const NOT_READY = 'Folder danych nie jest jeszcze gotowy – trwa pierwsza synchronizacja z OneDrive.'
/** „Pobierz” of the older days stopped (no connection, a log refused). */
export const OLD_LOGS_FAILED = 'Nie wszystkie dni się pobrały – połącz się z internetem i spróbuj ponownie.'
/** „Pobierz” of the older days while no sync runs (signing in, another folder being chosen – T4366). */
export const OLD_LOGS_NO_SYNC = 'Synchronizacja z OneDrive jeszcze nie działa – spróbuj ponownie za chwilę.'
const PHONE_ID = /^iphone-[0-9a-f]{6}$/
const DAY_MS = 86_400_000
/** A notification's tap that started the app: its line's sighting waits this long for the folder (as a computer – `index.ts`). */
const SIGHTING_MS = 10 * 60_000

/** This phone's small values (Capacitor Preferences; localStorage in the browser). */
export interface KeyValue {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** A notification of iOS: at once (the open app's engine) or planned (`PlannedNotice`). */
export interface PhoneNotice {
  key: string
  title: string
  body: string
  silent: boolean
  line: string | null
  day: string | null
}

/** iOS's permission of the app's notifications: allowed, refused – or `prompt`, the user not asked yet (only the settings' card asks – D892). */
export type NoticePermission = 'granted' | 'denied' | 'prompt'

export interface Notifications {
  /** At once (a planned one of the same key is cancelled – one of them, never both); false – iOS did not take it (not allowed). */
  show(n: PhoneNotice): Promise<boolean>
  /** The planned ones replaced by these. */
  plan(list: readonly PlannedNotice[]): Promise<void>
  onTap(cb: (n: { line: string | null; day: string | null }) => void): void
  /** The app's notifications in iOS, known without asking (T4361: „not asked yet” is no „allowed”). */
  permissionState(): Promise<NoticePermission>
  /** Asks iOS when the user was not asked yet (the system's one question), true – allowed. The settings' card calls it (D842, T4471). */
  permission?(): Promise<boolean>
}

export interface HostDeps {
  version: string
  kv: KeyValue
  notifications: Notifications
  openUrl: (url: string) => Promise<void>
  copyText?: (text: string) => Promise<void>
  /** The time (tests). */
  now?: () => number
  /** The run's id in the folder's life marker. */
  runId?: string
  log?: (level: 'info' | 'warn' | 'error', msg: string, e?: unknown) => void
  /** The folder's start (tests: the clocks and timers driven by hand). */
  start?: HubOptions['start']
  /** A new id of a phone (tests). */
  newId?: () => string
  /** An attachment's file shown in the app (TEL5, T4265): an image, a PDF or a text; none – the file cannot be opened here. */
  showFile?: (file: PreviewFile) => Promise<void> | void
  /** When the app's signature expires (AltStore's profile, D861; ms); null – not known. Read once at `load`. */
  signing?: () => Promise<number | null>
}

type Listener<A extends unknown[]> = (...args: A) => void

class Emitter<A extends unknown[]> {
  private readonly set = new Set<Listener<A>>()
  on(cb: Listener<A>): () => void {
    this.set.add(cb)
    return () => this.set.delete(cb)
  }
  emit(...args: A): void {
    for (const cb of [...this.set]) {
      try {
        cb(...args)
      } catch (e) {
        console.error(e)
      }
    }
  }
}

const NONE = (): (() => void) => () => undefined

/** A new phone's id (T4001): `iphone-` and 6 hex characters. */
export function newPhoneId(): string {
  const b = new Uint8Array(3)
  globalThis.crypto.getRandomValues(b)
  return `iphone-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

/** „24 października, 14:30” (Warsaw's time). */
const signingClock = (at: number): string =>
  `${new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long' }).format(at)}, ${new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)}`

/** Its notification this long before the signature expires (D861: a day before). */
export const SIGNING_AHEAD_MS = DAY_MS

/**
 * „Podpis ważny do …” of Więcej → Telefon (D861): the moment the app stops starting till AltStore signs it again; within the last
 * `SIGNING_AHEAD_MS` (or past) – said with what to do (`soon` – in red). None – not known (no profile, the browser).
 */
export function signingLine(at: number | null, now: number): { text: string; soon: boolean } | null {
  if (at == null) return null
  const when = signingClock(at)
  if (at <= now) return { text: `Podpis wygasł ${when} – odśwież aplikację w AltStore`, soon: true }
  return at - now <= SIGNING_AHEAD_MS ? { text: `Podpis ważny do ${when} – odśwież aplikację w AltStore`, soon: true } : { text: `Podpis ważny do ${when}`, soon: false }
}

/** The day's logs lie outside the mirror's window (T4063): older than `LOG_WINDOW_DAYS` before `today`. */
export const outsideLogWindow = (date: string, today: string): boolean => isIsoDate(date) && date < addDays(today, -LOG_WINDOW_DAYS)

/**
 * OneDrive refused a file (403, 423 … – T4088), never one whose link it did not give (424 `noDownloadUrl`: the network or the
 * WebView's CORS on its `/content`, T4374) – that is OneDrive not reached, as no connection, its 5xx and 429 after the retries and
 * the sign-in's server (T4668).
 */
const refusedFile = (e: unknown): boolean => isItemError(e) && e.status !== 424

/** A file of a day's fetch OneDrive did not give: refused (T4088) – unless it gave no link to it (424, T4668). */
const refusedEntry = (x: unknown): boolean => {
  const e = (x as { error?: unknown } | null)?.error
  return !(e instanceof GraphError && e.status === 424)
}

/** Logs of a day OneDrive refused (T4088, T4669): the day is never read without them; said as OneDrive's refusal, not the network's. */
class LogsRefusedError extends Error {
  constructor(date: string, count: number | null) {
    super(count ? `OneDrive odmówił ${count} z logów dnia ${date} – spróbuj ponownie później.` : `OneDrive odmówił logów dnia ${date} – spróbuj ponownie później.`)
  }
}

/** A failure of one day's fetch: OneDrive's refusal of its logs, or OneDrive not reached (T4668: every other error). */
const refusalOf = (e: unknown, date: string): LogsRefusedError | null => (e instanceof LogsRefusedError ? e : refusedFile(e) ? new LogsRefusedError(date, null) : null)

/** A list kept in the phone's values, as written (anything else – none). */
function keptList(raw: string | null): unknown[] {
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

/** The days of a month `RRRR-MM` (none for another value). */
const monthDates = (m: string): string[] => (/^\d{4}-\d{2}$/.test(m) ? Array.from({ length: 31 }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`).filter(isIsoDate) : [])

/** The folder of a day's logs (`log/RRRR/RRRR-MM-DD`). */
export const dayLogDir = (date: string): string => paths.log(date, 'x').replace(/\/x\.jsonl$/, '')

export class PhoneHost {
  hub: DataHub | null = null
  widget: WidgetEngine | null = null
  computerId = ''
  prefs: MachinePrefs = DEFAULT_MACHINE_PREFS
  /** „Powiadomienia na telefonie” (D806: on by default). */
  notifyOn = true
  /** When the app's signature expires (D861; read at `load`); null – not known. */
  signingExpiry: number | null = null
  /** The app in front (iOS: not suspended). */
  foreground = true
  /** The sync reaches OneDrive (its silence of a presence means absence only then). */
  online = true
  /** When the last sync of this folder that brought every file ended (T6899: what it did not bring is not on its way); null – none yet. */
  syncedAt: number | null = null
  /**
   * A day's logs outside the mirror's window fetched before its read (T4063; set by the start once the sync runs) – the sync
   * engine's `fetchDir` (T4088): the files there are here now (`files`; none – OneDrive has none), those refused in `failed`.
   */
  fetchDayLogs: ((dir: string) => Promise<{ files: readonly string[]; failed: readonly unknown[] }>) | null = null
  /** One file of the folder fetched from OneDrive now (an attachment's, T4265; set by the start once the sync runs); false – not there. */
  fetchFile: ((rel: string) => Promise<boolean>) | null = null
  /**
   * Files fetched on demand opened now (D844 – an attachment's file, an older day's folder of logs): they stay on the phone 30 days
   * from now (the sync engine's `touch`; set by the start once the sync runs).
   */
  touchFiles: ((rels: string[]) => void) | null = null
  /** The history of records on OneDrive (D837 – the sync engine's names and fetch; set by the start once the sync runs). */
  historySource: HistoryRemote | null = null
  /** What the open folder's history asks (`RecordHistory.remote`): the current `historySource`; none yet – nothing known, not fetched. */
  private readonly historyRemote: HistoryRemote = {
    names: (kind, id) => this.historySource?.names(kind, id) ?? [],
    all: () => this.historySource?.all() ?? [],
    // A fetch the sync's end cut off (another folder, signed out – P-20): the folder's own words, never „connect to fetch it” (T4805).
    fetch: (kind, id) =>
      (this.historySource?.fetch(kind, id) ?? Promise.resolve(false)).catch((e: unknown) => {
        throw e instanceof FetchesEndedError ? new Error(NOT_READY) : e
      }),
    known: () => this.historySource?.known() ?? false
  }

  readonly dataChanged = new Emitter<[]>()
  readonly widgetOut = new Emitter<[WidgetView]>()
  readonly prefsOut = new Emitter<[MachinePrefs]>()
  readonly navigateOut = new Emitter<[string]>()
  readonly versionOut = new Emitter<[PhoneVersionWarning | null]>()
  /** The phone's own settings changed (its screen reads them again). */
  readonly phoneOut = new Emitter<[]>()
  /** The folder open – at once or by the hub's own retry after a failed opening (the start's message goes, T4185). */
  readonly openedOut = new Emitter<[]>()
  /** The older days' logs not here (T4190): each day fetched, the fetch's start and end. */
  readonly oldLogsOut = new Emitter<[OldLogs]>()

  readonly api: RdApi
  private readonly data: DataApi
  private readonly now: () => number
  /** The open folder's work started (`opened`). */
  private running = false
  private lastUse = Number.NEGATIVE_INFINITY
  private useTimer: ReturnType<typeof setInterval> | null = null
  private planTimer: ReturnType<typeof setTimeout> | null = null
  private replanTimer: ReturnType<typeof setInterval> | null = null
  private planning: Promise<PlannedNotice[]> | null = null
  /** The notices in the plan iOS has (key → moment), and those it showed already at their moment (kept a day, in `PLANNED_KEY`). */
  private planned = new Map<string, number>()
  /**
   * iOS refuses the app's notifications: the bar's engine shows none (and writes none as shown – a computer shows it); false –
   * allowed (`granted`); null – not known yet (the opening, the return to the front, the user never asked – `prompt`, T4361):
   * shown, written as shown only once iOS took it (T4193).
   */
  private noticesBlocked: boolean | null = null
  /** iOS's permission as the settings say it (D842, T4471): null – not read yet. Heard through `phoneOut`. */
  noticePermission: NoticePermission | null = null
  /** Shown while iOS's answer was not known – written as shown at the engine's next look (T4193). */
  private lateShown = new Set<string>()
  /** On their way to iOS (a refresh meanwhile never shows a second – also once iOS's answer came meanwhile, T4361). */
  private showing = new Set<string>()
  private fetchedDirs = new Set<string>()
  /** The days older than the mirror's window OneDrive has no logs of (`NO_LOGS_KEY`, T4190). */
  private noLogs = new Set<string>()
  /** The days whose logs' fetch did not end whole (`PARTIAL_LOGS_KEY`, T4667): their logs here are no day to read. Kept over a close (T4730). */
  private partial = new Set<string>()
  /** The user's „Pobierz” of the older days' logs under way (T4190), the days it has still to fetch, its last failure. */
  private oldFetch: Promise<void> | null = null
  private oldLeft: number | null = null
  private oldError: string | null = null
  /** Each close of the folder counts: work of a folder closed meanwhile stops (T4191). */
  private gen = 0
  /** A notification's line tapped, its sighting written once the bar shows it (D859). */
  private sighting: { line: string; until: number } | null = null
  private version: PhoneVersionWarning | null = null
  private versionKey = ''
  private readonly log: NonNullable<HostDeps['log']>

  constructor(private readonly d: HostDeps) {
    this.now = d.now ?? Date.now
    this.log = d.log ?? ((level, msg, e) => console[level === 'info' ? 'log' : level](msg, e ?? ''))
    this.data = dataApi({ hub: () => this.needHub(), log: this.log })
    d.notifications.onTap((n) => this.tapped(n.line))
    this.api = this.buildApi()
  }

  /** The app's version on this phone. */
  get appVersion(): string {
    return this.d.version
  }

  /** This phone's id (made once, T4001), its preferences and its switch of notifications – kept between runs. */
  async load(): Promise<void> {
    const id = await this.d.kv.get(ID_KEY)
    if (id && PHONE_ID.test(id)) this.computerId = id
    else {
      this.computerId = (this.d.newId ?? newPhoneId)()
      await this.d.kv.set(ID_KEY, this.computerId)
    }
    let raw: unknown = null
    try {
      raw = JSON.parse((await this.d.kv.get(PREFS_KEY)) ?? 'null')
    } catch {
      raw = null
    }
    this.prefs = machinePrefsFrom(raw)
    this.notifyOn = (await this.d.kv.get(NOTIFY_KEY)) !== '0'
    const now = this.now()
    this.planned = new Map(
      keptList(await this.d.kv.get(PLANNED_KEY)).filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'number' && now - x[1] < DAY_MS)
    )
    this.noLogs = new Set(keptList(await this.d.kv.get(NO_LOGS_KEY)).filter((x): x is string => typeof x === 'string' && isIsoDate(x)))
    this.partial = new Set(keptList(await this.d.kv.get(PARTIAL_LOGS_KEY)).filter((x): x is string => typeof x === 'string' && isIsoDate(x)))
    await this.readSigning()
  }

  /**
   * When the app's signature expires, read again (D861; D891 – at the start and every return to the front: AltStore may have signed
   * the app again meanwhile); never in the start's way. A read that fails keeps the date known before (T4670) – none known: none.
   * Changed: Więcej → Telefon hears it.
   */
  private async readSigning(): Promise<boolean> {
    if (!this.d.signing) return false
    let at: number | null
    try {
      at = await this.d.signing()
    } catch (e) {
      this.log('warn', 'podpis aplikacji nieczytelny', e)
      return false
    }
    if (at === this.signingExpiry) return false
    this.signingExpiry = at
    this.phoneOut.emit()
    return true
  }

  // ------------------------------------------------------------------ the folder

  /** The mirror holds a data folder (rd.json came with the first copy). */
  hasFolder(): boolean {
    return existsSync(`${MIRROR}/${SETTINGS_FILE}`)
  }

  /** The folder of the computers this phone works with, or null (not opened, failed). Its history knows OneDrive's (D837). */
  folder(): DataFolder | null {
    const f = this.hub?.service?.folder ?? null
    if (f && f.history.remote !== this.historyRemote) f.history.remote = this.historyRemote
    return f
  }

  /**
   * Changes of yours not in the mirror's files yet (D850): the journal's events not in their log and every edit of the queue –
   * one waiting for your answer too (signing out or another folder would lose them; the folder's own `unsynced` leaves those out).
   */
  unsentHere(): number {
    const f = this.folder()
    return f ? f.log.pendingEvents + f.queue.pending.length : 0
  }

  private needHub(): DataHub {
    if (!this.hub) throw new Error(NOT_READY)
    return this.hub
  }

  /** The data hub over the mirror, opened as the phone (once; again after `close`). False – the folder did not open. */
  async open(): Promise<boolean> {
    if (this.hub?.status === 'open') return true
    if (!this.hub) {
      this.hub = new DataHub({
        userData: STATE_ROOT,
        computer: () => this.computerId,
        computerName: PHONE_NAME,
        device: 'phone',
        appVersion: this.d.version,
        runId: this.d.runId ?? newPhoneId().slice(7),
        holidays: marketDay,
        // The phone's presence is the host's (T4011) – no system's idle time here.
        idleSeconds: () => 0,
        appFocused: () => true,
        // A silent presence means an absent device only while the sync reaches OneDrive.
        oneDriveRunning: () => this.online,
        syncedAt: () => this.syncedAt,
        log: this.log,
        // T4020: no plan file for a guard, no backups (the computers make them), no backup before an update.
        writeGuardPlan: false,
        extraBackupDir: () => null,
        previousVersion: () => null,
        onChange: () => this.onDataChange(),
        ...(this.d.start ? { start: this.d.start } : {}),
        ritualScreens: true,
        gameScreens: true,
        attachments: {
          shell: { openPath: (abs) => this.showFileAt(abs), showItemInFolder: () => undefined, openExternal: (url) => this.d.openUrl(url) },
          fetchMeta: async () => null
        }
      })
      this.widget = new WidgetEngine({
        folder: () => this.folder(),
        folderStatus: () => (this.hub?.status === 'opening' ? 'opening' : this.hub?.status === 'failed' ? 'failed' : 'none'),
        timer: (click) => this.needHub().timer(click),
        edit: (entries) => this.needHub().edit(entries),
        cost: (c) => this.needHub().barCost(c),
        felt: (c) => this.needHub().barFelt(c),
        // D1067: „Jak minął dzień?” of the bar – the same close as the computer's (D1042).
        closeDayFelt: (day, feel, o) => this.needHub().closeWithFelt(day, feel, o),
        undoCloseDay: (day, ids) => this.needHub().undoClose(day, ids),
        // D1069: „jak zwykle” of „Jak się czujesz?” and its „Cofnij”.
        checkin: (day) => this.needHub().barCheckin(day),
        undoCheckin: (day, ids) => this.needHub().undoBarCheckin(day, ids),
        // D1109: „Zatwierdź” of the morning plan.
        morning: () => this.hub?.morning ?? null,
        // D1113: „Wstałem teraz” of the sheet „Teraz” (D1127) and the „Cofnij” of its line.
        wokeNow: (day) => this.needHub().wokeNow(day),
        undoWokeNow: (undo) => this.needHub().undoWokeNow(undo),
        // D1115: „Przesuń resztę o N min” of the row under the folded bar and of the sheet „Teraz”.
        shiftRest: (day, shown) => this.needHub().shiftRest(day, shown),
        undoShiftRest: (undo) => this.needHub().undoShiftRest(undo),
        answer: (id, a, value) => this.needHub().answer(id, a, value),
        check: () => void this.hub?.service?.tick(),
        seen: (ids, how) => this.hub?.seen(ids, how) ?? Promise.resolve(0),
        clickedApp: () => this.hub?.clickedApp(),
        modePrefs: () => ({ sessionMode: this.prefs.sessionMode, classMode: this.prefs.classMode }),
        notices: () => this.noticeKinds(),
        notify: (n, onFailed) => this.notifyNow(n, onFailed),
        present: () => this.foreground,
        showMain: (page) => {
          if (page) this.navigateOut.emit(page)
        },
        emit: (view) => {
          this.widgetOut.emit(view)
          this.sight()
        },
        log: this.log,
        now: this.now,
        backup: () => null,
        quickAdd: (title, like, asRequest) => this.needHub().quickAdd(title, { like, asRequest }),
        quickUndo: (batch) => this.needHub().quickUndo(batch),
        phone: true
      })
    }
    const ok = await this.hub.open(MIRROR)
    if (ok) this.opened()
    return ok
  }

  /** The folder open (at once, or by the hub's own retry after a failed opening): the bar, the presence, the plan of notices. */
  private opened(): void {
    // The folder's history asks OneDrive's from now on (D837).
    this.folder()
    if (this.running) return
    this.running = true
    this.checkNotices()
    this.widget?.start()
    this.keepUsed(true)
    if (this.foreground) this.startUse()
    this.schedulePlan()
    this.openedOut.emit()
  }

  /**
   * Signed out, another folder: nothing of this one any more (a closed hub never opens again – a new one does). The caller ends the
   * sync engine's fetches first (`phone.ts` `stopSync` – `endFetches`, T4442): a download under way then writes nothing into the
   * mirror, so `close` never waits for one (a large attachment on a slow link would hold „Wyloguj” for minutes – T4445).
   */
  async close(): Promise<void> {
    this.gen++
    this.running = false
    this.stopUse()
    if (this.planTimer) clearTimeout(this.planTimer)
    this.planTimer = null
    this.widget?.stop()
    this.widget = null
    const hub = this.hub
    this.hub = null
    this.fetchedDirs.clear()
    this.lateShown.clear()
    this.showing.clear()
    this.sighting = null
    if (hub) await hub.close('quit')
    // Nothing of this folder's plan stays with iOS (signed out, another folder – T4180); after a plan on its way.
    await this.givePlanInTurn([]).catch((e) => this.log('warn', 'plan powiadomień nie wyczyścił się', e))
    // The older days' fetch and the fetches for a read under way are not waited for (T4445): their engine's ended fetches keep their
    // bytes out of the mirror, `gen` keeps their days out of the next folder's lists (T4191, P-20), and a „Pobierz” of the next
    // folder starts its own run.
    this.oldFetch = null
    this.oldLeft = null
    this.oldError = null
    // The days' marks (`noLogs`, `partial`) stay: the copy may stay too (a give-up that failed – T4730); `forgetCopy` takes them.
  }

  /**
   * The copy cleared (`phone.ts`: another folder, signed out – after the mirror's reset; a copy given up – at the next start after
   * `load`, D890, T4737): its days' marks go with it (T4190, T4667) – only then, never with a close whose copy stays (T4730). iOS's
   * plan emptied as `close` does – a give-up's close the reload cut off left it (T4732); the signature's notice stays in it (D861).
   * Failures only said: a `partial` mark left only has its day fetched again; a `noLogs` one keeps its day out of the older days'
   * fetch (`oldLogDays`) for good – the next folder's logs of it never fetched – till a later forget takes it (a give-up's runs at every
   * start while its mark stands).
   */
  async forgetCopy(): Promise<void> {
    this.noLogs = new Set()
    await this.d.kv.remove(NO_LOGS_KEY).catch((e) => this.log('warn', 'lista dni bez logów nie wyczyściła się', e))
    this.partial = new Set()
    await this.d.kv.remove(PARTIAL_LOGS_KEY).catch((e) => this.log('warn', 'lista dni pobranych w części nie wyczyściła się', e))
    await this.givePlanInTurn([]).catch((e) => this.log('warn', 'plan powiadomień nie wyczyścił się', e))
  }

  /** The folder read again now (after the sync brought changes; back in front). */
  check(): Promise<void> {
    return this.hub?.service?.tick() ?? Promise.resolve()
  }

  /**
   * The sync's changes written to the mirror: the folder looks at them now (`SyncEngine` `apply`). Written in the turn of the
   * folder's queue of edits (P-9, A3-03) – never between an edit's read of a record and its write; no folder open – at once.
   * The folder's look after the turn (its run of the queue would wait for this write). The sync's fetches on demand
   * (`fetchDayLogs`, `fetchFile`) come only from this host's calls before the folder's, never from inside a run of the queue.
   */
  applyExternal = async (rels: string[], write: () => Promise<void>): Promise<void> => {
    const queue = this.folder()?.queue
    if (queue) await queue.exclusive(write)
    else await write()
    // A day's logs gone from the phone (D844 – not opened for long): fetched again at the day's next read.
    for (const rel of rels) {
      const dir = rel.slice(0, rel.lastIndexOf('/'))
      if (this.fetchedDirs.has(dir) && !existsSync(`${MIRROR}/${rel}`)) this.fetchedDirs.delete(dir)
    }
    if (rels.length) void this.check()
  }

  private onDataChange(): void {
    if (this.hub?.status === 'open') this.opened()
    this.dataChanged.emit()
    void this.widget?.refresh()
    this.updateVersion()
    this.schedulePlan()
  }

  /**
   * A notification tapped (D859): „Dziś” – never its line's panel – and the sighting of its line (a question, the reserve's message –
   * D241), as a computer's click of one (`index.ts` `sightNotification`): written once the bar shows the line, within
   * `SIGHTING_MS` (the tap may start the app, the folder opens after it).
   */
  private tapped(line: string | null): void {
    this.navigateOut.emit('today')
    this.sighting = line ? { line, until: this.now() + SIGHTING_MS } : null
    this.sight()
  }

  private sight(): void {
    const s = this.sighting
    if (!s) return
    if (this.now() > s.until) {
      this.sighting = null
      return
    }
    const ids = this.hub?.service && this.widget ? this.widget.notificationSighting(s.line) : []
    if (!ids.length) return
    this.sighting = null
    void this.hub?.seen(ids, 'notification').catch((e: unknown) => this.log('warn', 'zobaczenie z powiadomienia nie zapisało się', e))
  }

  // ------------------------------------------------------------------ presence and the foreground (T4011)

  /** The bar's tones and the notifications' sound are this phone's (D806, T4014: never while a computer is present). */
  soundHere(): boolean {
    const f = this.folder()
    return !!f && f.soundHere([])
  }

  /**
   * The sound of the notices planned for iOS (D806, D819, P-4): as if this phone were in use – iOS shows them while the app
   * sleeps, and the plan given as it leaves the foreground (its presence idle by then) or made again in the background replaces
   * the one made in front. Silent only while a computer present (or another phone in use later) has the sound. The live
   * notices and the bar's tones keep `soundHere` (T4027).
   */
  private planSound(f: DataFolder): boolean {
    return f.soundHere([], f.clock.now(), { asUsed: true })
  }

  /**
   * In use on the foreground: „used” at most every `USE_EVERY_MS` (forced – at once, the app back in front), in the folder's
   * clock – the one `hub.seen` measures the presence with (T4188). Being in front is no action of yours: no first presence of
   * the day (D822 – only `touch`).
   */
  keepUsed(force = false): void {
    const f = this.folder()
    if (!f || !this.foreground) return
    const now = f.clock.now()
    if (!force && now - this.lastUse < USE_EVERY_MS) return
    this.lastUse = now
    f.noteInput(now, false, { firstPresence: false })
  }

  /**
   * A touch of the screen – every action of yours in the app (a click, a timer's click, an edit): in use, and the day's first
   * presence at once, not after the refresh's 30 s (D822, D825).
   */
  touch(): void {
    this.keepUsed()
    const f = this.folder()
    if (f && this.foreground) f.noteFirstPresence(f.clock.now())
  }

  private startUse(): void {
    this.stopUse()
    this.useTimer = setInterval(() => this.keepUsed(), USE_EVERY_MS / 2)
    this.replanTimer = setInterval(() => this.schedulePlan(), REPLAN_EVERY_MS)
  }

  private stopUse(): void {
    if (this.useTimer) clearInterval(this.useTimer)
    if (this.replanTimer) clearInterval(this.replanTimer)
    this.useTimer = null
    this.replanTimer = null
  }

  /**
   * Off the foreground (T4011): idle now, the presence written at once (the computers see the phone „in the background” – it
   * leads no more), the notices planned for the time iOS keeps the app asleep. The caller then waits for the mirror and sends.
   * The journal's events go to the log first: the presence names the day's last event (`lastEvents`) – one the log lacks would
   * hold a computer's freeze of that day (T4045) while iOS keeps the app asleep.
   */
  async toBackground(): Promise<void> {
    this.foreground = false
    this.stopUse()
    const f = this.folder()
    if (f) {
      f.noteIdle()
      await f.log.flush().catch((e) => this.log('warn', 'log telefonu nie zapisał się przed tłem', e))
      await f.presence.tick(true).catch((e) => this.log('warn', 'obecność telefonu nie zapisała się przed tłem', e))
    }
    await this.planNotices().catch((e) => this.log('warn', 'plan powiadomień nie zapisał się', e))
  }

  /** Back on the foreground: in use at once; the folder checks after the sync's pull (`check`). */
  toForeground(): void {
    this.foreground = true
    // D891: the signature's expiry read again – its notice planned anew with it (the plan's moment of its own).
    void this.readSigning().then((changed) => {
      if (changed) this.schedulePlan()
    })
    if (!this.folder()) return
    // The user may have changed it in iOS meanwhile: not known till iOS says (T4193).
    this.noticesBlocked = null
    this.checkNotices()
    this.lastUse = Number.NEGATIVE_INFINITY
    this.keepUsed(true)
    this.startUse()
    this.schedulePlan()
  }

  // ------------------------------------------------------------------ versions (D810, D815)

  versionWarning(): PhoneVersionWarning | null {
    return this.version
  }

  private updateVersion(): void {
    const f = this.folder()
    const w = f ? phoneVersionWarning({ appVersion: this.d.version }, f.presence.all(), this.now()) : null
    const key = w ? `${w.kind}|${w.name}|${w.appVersion}` : ''
    if (key === this.versionKey) return
    this.versionKey = key
    this.version = w
    this.versionOut.emit(w)
  }

  // ------------------------------------------------------------------ notifications planned ahead (D806)

  private noticeKinds(): Record<NoticeKind, boolean> {
    return Object.fromEntries(NOTICE_KINDS.map((k) => [k, this.notifyOn && this.prefs.notices[k]])) as Record<NoticeKind, boolean>
  }

  /**
   * A notice of the bar's engine at its moment (T4162). Given to iOS in the plan and its moment come – iOS showed it (in
   * front too): not again (T4176, also after a cold start – T4198). Refused by iOS, or showing it failed: false / `onFailed` –
   * never written as shown while nothing was (a computer shows it; the engine's one retry – T4181). iOS's answer not known yet
   * (read again at the opening and the return to the front; a showing never asks – D892): shown, but false – written as shown
   * only once iOS took it, at the engine's next look (`lateShown`, a refresh at once), never while it may still refuse (T4193).
   * One on its way is never shown again before it arrives – whatever iOS said meanwhile (T4361).
   */
  private notifyNow(n: { id: string; title: string; body: string; line: string | null; day: string | null }, onFailed?: () => void): boolean {
    if (!this.notifyOn || this.noticesBlocked === true) return false
    if (this.lateShown.delete(n.id)) return true
    const at = this.planned.get(n.id)
    if (at != null && at <= this.now()) return true
    if (this.showing.has(n.id)) return false
    const known = this.noticesBlocked === false
    const silent = !this.soundHere()
    this.showing.add(n.id)
    void this.d.notifications
      .show({ key: n.id, title: n.title, body: n.body, silent, line: n.line, day: n.day })
      .then(
        (ok) => {
          this.noticesBlocked = !ok
          // Taken – allowed. Not taken – iOS's own answer for the settings (D842): a showing is refused also while not asked yet
          // (D892), so never „denied” by itself – the card that asks stays (T4748). Allowed by then (the refusal was passing, or the user
          // allowed it meanwhile): the next showings are tried, never held back until the return to the front (T4798); refused or not
          // asked yet – the refusal stands (a showing then is refused anyway, T4361).
          if (ok) this.setNoticePermission('granted')
          else
            void this.d.notifications.permissionState().then(
              (p) => {
                if (p === 'granted') this.noticesBlocked = false
                this.setNoticePermission(p)
              },
              () => undefined
            )
          if (known) {
            if (!ok) onFailed?.()
          } else if (ok && this.showing.has(n.id)) {
            this.lateShown.add(n.id)
            void this.widget?.refresh()
          }
        },
        (e) => {
          this.log('warn', 'powiadomienie nie udało się', e)
          if (known) onFailed?.()
        }
      )
      .finally(() => this.showing.delete(n.id))
    return known
  }

  /**
   * Whether iOS refuses the app's notifications (the opening, the return to the front – the user may change it meanwhile). Not
   * asked yet (`prompt`) is not known: a notice shown then is refused (only the settings' card asks iOS – D892), its answer says
   * (T4361).
   */
  private checkNotices(): void {
    void this.d.notifications.permissionState().then(
      (p) => {
        this.noticesBlocked = p === 'denied' ? true : p === 'granted' ? false : null
        this.setNoticePermission(p)
      },
      () => undefined
    )
  }

  private setNoticePermission(p: NoticePermission): void {
    if (this.noticePermission === p) return
    this.noticePermission = p
    this.phoneOut.emit()
  }

  /** The settings screen opened: what iOS says now (the user may have changed it in iOS's settings). */
  refreshNoticePermission(): void {
    this.checkNotices()
  }

  /**
   * The card's button (D842): iOS's own question, once – not asked yet; an answer given before stays (iOS asks no more – the refusal is changed only
   * in its settings). The answer is read again after it.
   */
  async askNotices(): Promise<void> {
    try {
      await this.d.notifications.permission?.()
    } catch (e) {
      this.log('warn', 'pytanie o powiadomienia nie udało się', e)
    }
    this.checkNotices()
    // The plan made while it was not allowed is made again.
    void this.planNotices().catch((e) => this.log('warn', 'plan powiadomień nie zapisał się', e))
  }

  /** „Powiadomienia na telefonie”: kept, the plan for iOS made again (off – emptied). */
  async setNotify(on: boolean): Promise<void> {
    this.notifyOn = on
    await this.d.kv.set(NOTIFY_KEY, on ? '1' : '0')
    this.phoneOut.emit()
    void this.widget?.refresh()
    await this.planNotices()
  }

  private schedulePlan(): void {
    if (this.planTimer) clearTimeout(this.planTimer)
    this.planTimer = setTimeout(() => {
      this.planTimer = null
      void this.planNotices().catch((e) => this.log('warn', 'plan powiadomień nie zapisał się', e))
    }, PLAN_DEBOUNCE_MS)
  }

  /** The next week's notices given to iOS now (one plan at a time; a later ask waits for it and plans again). */
  planNotices(): Promise<PlannedNotice[]> {
    const run = (this.planning ?? Promise.resolve([] as PlannedNotice[])).catch(() => []).then(() => this.planNow())
    this.planning = run
    return run
  }

  private async planNow(): Promise<PlannedNotice[]> {
    const f = this.folder()
    const on = this.notifyOn && this.prefs.notices.start5
    if (!f) {
      // Switched off with no folder open: nothing of an earlier plan stays (T4180). No folder's copy here (signed out, another
      // folder, a copy given up): no folder's notices to keep – the signature's alone (D861, T4738). A copy not open yet (opening,
      // failed) – the plan made before stays, its notices come.
      if (!on || !this.hasFolder()) await this.givePlan([])
      return []
    }
    const candidates = on ? await this.noticeCandidates(f) : []
    // The folder closed meanwhile (signed out, another folder): its plan is never given – `close` emptied it.
    if (this.folder() !== f) return []
    const list = plannedNotices({ now: this.now(), candidates, on, sound: this.planSound(f) })
    await this.givePlan(list)
    return list
  }

  /** A plan given to iOS in the turn of the plans (after one on its way). */
  private givePlanInTurn(list: readonly PlannedNotice[]): Promise<PlannedNotice[]> {
    const run = (this.planning ?? Promise.resolve([] as PlannedNotice[]))
      .catch(() => [])
      .then(async () => {
        await this.givePlan(list)
        return [...list]
      })
    this.planning = run
    return run
  }

  /**
   * iOS gets the plan; the notices it showed at their moment are remembered a day (`notifyNow` – never twice), kept between
   * runs of the app (`PLANNED_KEY`, T4198 – iOS may end the app any moment).
   */
  private async givePlan(list: readonly PlannedNotice[]): Promise<void> {
    // The signature's notice (D861) goes with every plan – iOS's plan is replaced whole.
    const all = [...list, ...this.signingNotices()]
    // D892: not allowed in iOS (refused, or not asked yet – only the settings' card asks) – nothing planned, iOS's plan emptied, and
    // none of it ever counted as shown by iOS at its moment (T4661).
    const allowed = all.length === 0 || (await this.d.notifications.permissionState().then((p) => p === 'granted', () => false))
    const given = allowed ? list : []
    await this.d.notifications.plan(allowed ? all : [])
    if (!this.folder()) {
      this.planned = new Map()
      return this.keepPlanned()
    }
    const now = this.now()
    const next = new Map(given.map((n) => [n.key, n.at]))
    for (const [key, at] of this.planned) if (at <= now && now - at < DAY_MS && !next.has(key)) next.set(key, at)
    this.planned = next
    return this.keepPlanned()
  }

  private async keepPlanned(): Promise<void> {
    const write = this.planned.size ? this.d.kv.set(PLANNED_KEY, JSON.stringify([...this.planned])) : this.d.kv.remove(PLANNED_KEY)
    await write.catch((e) => this.log('warn', 'plan powiadomień nie zapamiętał się', e))
  }

  /**
   * A day before the signature expires (D861): its notification, with sound – the phone's own, no computer shows it; none with the
   * phone's notifications off, the signature not known or that moment passed (Więcej → Telefon says it then).
   */
  private signingNotices(): PlannedNotice[] {
    const exp = this.signingExpiry
    if (!this.notifyOn || exp == null) return []
    const at = exp - SIGNING_AHEAD_MS
    if (at <= this.now()) return []
    // D891: AltStore refreshes the signature in the background by itself – „may”, and what to do when it did not.
    return [{ key: `${SIGNING_NOTICE_PREFIX}${exp}`, at, title: 'Podpis RD może wygasnąć jutro', body: 'Jeśli AltStore go nie odświeżył, otwórz AltStore.', silent: false, line: null, day: logicalDayOf(at) }]
  }

  /** The notices of the next `PLAN_DAYS` days by their plans as the window sees them (your queued edits too); a day not readable – none of it. */
  private async noticeCandidates(f: DataFolder): Promise<NoticeCandidate[]> {
    const today = logicalDayOf(f.clock.now())
    const inp = await f.inputs(true)
    const rd = rdFrom(await f.recordView(SETTINGS_FILE).catch(() => undefined))
    const routines = (await f.collection('routine').catch(() => [])).map(routineFrom).filter((x): x is Routine => !!x)
    const requests = casesFrom(await f.collection('request').catch(() => []))
    const out: NoticeCandidate[] = []
    for (let i = 0; i < PLAN_DAYS; i++) {
      const date = addDays(today, i)
      try {
        const dayFile = await f.dayFile(date, true)
        const events = i === 0 ? (await f.readDay(date)).events : []
        const snapshot = snapshotOf(inp, { date, events, dayFile, nextFile: null }, marketDay, null).snapshot
        out.push(...dayNotices({ date, snapshot, dayFile, events, name: (b) => blockName(b, { rd, settings: snapshot.settings, routines, requests }) }))
      } catch (e) {
        this.log('warn', `powiadomienia dnia ${date} nieplanowane – dzień nieczytelny`, e)
      }
    }
    return out
  }

  // ------------------------------------------------------------------ the logs outside the mirror (T4063)

  /**
   * The logs of days older than the mirror's window, fetched from OneDrive before the day is read – else the day would look
   * empty. `strict`: a day read alone fails without them (the window says it cannot read it now); a view of several days goes on.
   */
  private async ensureLogs(dates: readonly string[], strict: boolean): Promise<void> {
    const f = this.folder()
    const fetch = this.fetchDayLogs
    if (!f || !fetch) return
    const today = logicalDayOf(f.clock.now())
    const gen = this.gen
    const dirs = dates.filter((date) => outsideLogWindow(date, today)).map(dayLogDir)
    // Read now: the days' logs stay on the phone 30 days from now (D844) – all of them in one call (T4722).
    if (dirs.length) this.touchFiles?.(dirs)
    const todo = dates.filter((date) => outsideLogWindow(date, today) && !this.fetchedDirs.has(dayLogDir(date)))
    if (!todo.length) return
    // D854: the days whose logs the phone had whole before these fetches (fetched while the day was in the window, or by a fetch
    // that ended whole) – looked at before them: a fetch broken off midway leaves a part of them, never a day to read (T4457). The
    // others marked before their fetch – one broken off, or the app ended by iOS meanwhile, leaves them marked (T4667).
    const whole = new Set(todo.filter((date) => this.logsWhole(date)))
    await this.markPartial(todo.filter((date) => !whole.has(date)), gen)
    // The engine's fetches ended (`stopSync`, the folder closing – T4446): as the folder closed, never a network's failure.
    let ended = false
    let done = false
    try {
      for (const date of todo) {
        const dir = dayLogDir(date)
        if (this.fetchedDirs.has(dir)) continue
        try {
          const { failed } = await fetch(dir)
          if (gen !== this.gen) break
          // A log refused by OneDrive leaves the day partial: not fetched (T4088) – tried again at the next read; a link OneDrive did
          // not give (424) is OneDrive not reached (T4668).
          const refused = failed.filter(refusedEntry).length
          if (refused > 0) throw new LogsRefusedError(date, refused)
          if (failed.length > 0) throw new Error(`logi dnia ${date} bez adresu pobrania`)
          this.fetchedDirs.add(dir)
          done = this.partial.delete(date) || done
        } catch (e) {
          if (gen !== this.gen) break
          if (e instanceof FetchesEndedError) {
            ended = true
            break
          }
          // OneDrive not reached (no connection, its trouble, the sign-in – T4668) with the day's logs here whole before: the day from
          // the copy, without a note; not counted as fetched (the next read fetches it again). A log OneDrive refused – never (the
          // copy may lack it, T4088), said as its refusal (T4669).
          const refused = refusalOf(e, date)
          if (strict && refused) throw refused
          if (strict && !whole.has(date)) throw new Error(`Logi dnia ${date} są tylko na OneDrive – połącz się z internetem, żeby je pobrać.`)
          this.log('warn', `logi dnia ${date} niepobrane`, e)
        }
      }
    } finally {
      if (done) await this.keepPartial(gen)
    }
    // The folder closed meanwhile (another folder, signed out – P-20): nothing more of it, its fetched days never counted for the
    // next one, and the read goes no further – a folder opened by then is not read without its own logs.
    if (ended || gen !== this.gen) throw new Error(NOT_READY)
  }

  /** The mirror holds a day's logs whole (T4457, T4667): logs in its folder (`log/RRRR/RRRR-MM-DD`), no fetch of them broken off. */
  private logsWhole(date: string): boolean {
    if (this.partial.has(date)) return false
    const abs = `${MIRROR}/${dayLogDir(date)}`
    return existsSync(abs) && (readdirSync(abs) as string[]).some((name) => name.endsWith('.jsonl'))
  }

  /** Days marked as fetched in part before their fetch (T4667) – kept at once: iOS may end the app during it. */
  private async markPartial(dates: readonly string[], gen: number): Promise<void> {
    const fresh = dates.filter((date) => !this.partial.has(date))
    if (!fresh.length) return
    for (const date of fresh) this.partial.add(date)
    await this.keepPartial(gen)
  }

  /** The days fetched in part kept in the phone's values (T4667); a closed folder's – never (its copy goes). */
  private async keepPartial(gen: number): Promise<void> {
    if (gen !== this.gen) return
    await this.d.kv.set(PARTIAL_LOGS_KEY, JSON.stringify([...this.partial])).catch((e) => this.log('warn', 'lista dni pobranych w części nie zapisała się', e))
  }

  // ------------------------------------------------------------------ attachments' files (TEL5, T4265)

  /**
   * An attachment's file of the mirror shown in the app (`AttachmentShell.openPath`'s answer: '' – shown, else the words of why not)
   * – or handed to `show`, the one load of a preview of a list that asked for it (`loadPreview`, T4362). Only an image, a PDF and a
   * text – by the file's name (`previewOf`); the file is read whole (at most `PREVIEW_MAX_BYTES`).
   */
  private async showFileAt(abs: string, show = this.d.showFile): Promise<string> {
    const name = abs.slice(abs.lastIndexOf('/') + 1)
    const how = previewOf(name)
    if (how.kind === 'none' || !show) return NO_PREVIEW_TEXT
    const bytes = new Uint8Array(await readFile(abs))
    if (bytes.length > PREVIEW_MAX_BYTES) return tooBigText(bytes.length)
    await show({ name, bytes, kind: how.kind, type: how.type })
    return ''
  }

  /** The attachment of an id as the folder has it now (null – none, removed or unreadable). */
  private async attachmentOf(id: unknown): Promise<Attachment | null> {
    const f = this.folder()
    if (!f || typeof id !== 'string') return null
    const raw = await f.recordView(attachmentRel(id)).catch(() => undefined)
    const a = raw ? attachmentFrom(raw) : null
    return a && a.removedAt == null ? a : null
  }

  /** Why a file's attachment is not shown here, by its record alone – before anything is downloaded (T4267); null – it can be. */
  private refusal(a: Attachment): AttachmentOpen | null {
    const file = a.file
    if (!file) return null
    if (previewOf(file.fileName).kind === 'none' || !this.d.showFile) return { id: a.id, ok: false, how: null, code: 'refused', text: NO_PREVIEW_TEXT }
    if (file.size > PREVIEW_MAX_BYTES) return { id: a.id, ok: false, how: null, code: 'refused', text: tooBigText(file.size) }
    return null
  }

  /**
   * An attachment's file is on OneDrive only until it is asked for (T4063): fetched before the hub looks for it – and only when the
   * mirror does not have it yet (a file already there opens without a connection, T4267), and only a file the app can show, not
   * above `PREVIEW_MAX_BYTES` (the record says its size): else the answer says so and nothing is downloaded. No connection –
   * the answer says so, the hub is never asked (it would only say the file is not here yet).
   */
  private async ensureAttachment(id: unknown): Promise<AttachmentOpen | null> {
    const fetch = this.fetchFile
    if (!fetch || typeof id !== 'string') return null
    const gen = this.gen
    const a = await this.attachmentOf(id)
    const rel = a ? attachmentFileRel(a) : null
    if (!a || !rel) return null
    const refused = this.refusal(a)
    if (refused) return refused
    if (existsSync(`${MIRROR}/${rel}`)) {
      // Opened now: it stays on the phone 30 days from now (D844; one fetched again – by the fetch).
      this.touchFiles?.([rel])
      return null
    }
    // The folder closed meanwhile (P-20): nothing fetched for it any more, nothing opened from the next one.
    if (gen !== this.gen) throw new Error(NOT_READY)
    try {
      await fetch(rel)
    } catch (e) {
      // Closed meanwhile, or its engine's fetches ended as it closes (T4446): never „połącz się z internetem”.
      if (gen !== this.gen || e instanceof FetchesEndedError) throw new Error(NOT_READY)
      this.log('warn', `plik załącznika ${id} niepobrany`, e)
      return { id, ok: false, how: null, code: 'failed', text: 'Plik jest tylko na OneDrive – połącz się z internetem, żeby go pobrać.' }
    }
    if (gen !== this.gen) throw new Error(NOT_READY)
    return null
  }

  /**
   * The days older than the mirror's window (their files in `days/`) whose logs are not here: fetched in this run, in the
   * mirror already (fetched before, kept when they left the window) and those OneDrive has none of (`noLogs`) – not among them.
   */
  private oldLogDays(): string[] {
    const f = this.folder()
    const root = `${MIRROR}/days`
    if (!f || !existsSync(root)) return []
    const today = logicalDayOf(f.clock.now())
    const out: string[] = []
    for (const year of readdirSync(root) as string[]) {
      if (!/^\d{4}$/.test(year)) continue
      for (const name of readdirSync(`${root}/${year}`) as string[]) {
        const date = name.replace(/\.json$/, '')
        if (name !== `${date}.json` || !outsideLogWindow(date, today)) continue
        const dir = dayLogDir(date)
        // A day fetched in part (T4667) – offered again.
        if (!this.noLogs.has(date) && !this.fetchedDirs.has(dir) && (this.partial.has(date) || !existsSync(`${MIRROR}/${dir}`))) out.push(date)
      }
    }
    return out.sort().reverse()
  }

  /** The older days whose logs are not here (T4190): the line of „Statystyki” („od początku”) and of the search on the phone. */
  oldLogs(): OldLogs {
    const days = this.oldFetch && this.oldLeft != null ? this.oldLeft : this.folder() ? this.oldLogDays().length : 0
    return { days, windowDays: LOG_WINDOW_DAYS, fetching: this.oldFetch != null, error: this.oldError }
  }

  /**
   * The user's „Pobierz” (T4190 – never by itself: a read with no bound only says what is missing): the older days' logs
   * fetched now, the newest first; a day not fetched stops it (said – the next „Pobierz” goes on). A day OneDrive has no logs
   * of is remembered (`NO_LOGS_KEY`) – never offered again. One fetch at a time (a second ask waits for it); a close of the
   * folder stops it after the day under way (T4191). No sync to fetch with – said, never a silent nothing (T4366). Done – the
   * state after it.
   */
  fetchOldLogs(): Promise<OldLogs> {
    const fetch = this.fetchDayLogs
    if (!this.oldFetch && !fetch && this.folder()) {
      this.oldError = OLD_LOGS_NO_SYNC
      this.oldLogsOut.emit(this.oldLogs())
    }
    if (!this.oldFetch && fetch && this.folder()) {
      this.oldError = null
      const run: Promise<void> = this.fetchOld(this.gen, fetch).finally(() => {
        // A closed folder's run (`close` no longer waits for it, T4445): the next folder's state is not its.
        if (this.oldFetch !== run) return
        this.oldFetch = null
        this.oldLeft = null
        this.oldLogsOut.emit(this.oldLogs())
      })
      this.oldFetch = run
      this.oldLogsOut.emit(this.oldLogs())
    }
    return (this.oldFetch ?? Promise.resolve()).then(() => this.oldLogs())
  }

  private async fetchOld(gen: number, fetch: NonNullable<PhoneHost['fetchDayLogs']>): Promise<void> {
    const days = this.oldLogDays()
    this.oldLeft = days.length
    let got = 0
    let none = false
    // Days fetched whole taken off the marks (T4667): kept with the next day's mark, and at the end.
    let left = false
    try {
      for (const date of days) {
        // The folder closed meanwhile: nothing more of it (its copy goes now).
        if (gen !== this.gen) return
        const dir = dayLogDir(date)
        // Marked before its fetch (T4667): one broken off – or iOS ending the app – leaves it to fetch again, never a day to read.
        await this.markPartial([date], gen)
        const { files, failed } = await fetch(dir)
        if (gen !== this.gen) return
        // A log refused by OneDrive leaves the day partial: not fetched (T4088) – asked again at the next „Pobierz”.
        if (failed.length > 0) throw new Error(`${failed.length} z logów dnia ${date} odmówione`)
        this.fetchedDirs.add(dir)
        if (this.partial.delete(date)) left = true
        if (files.length) got++
        else {
          this.noLogs.add(date)
          none = true
        }
        this.oldLeft--
        this.oldLogsOut.emit(this.oldLogs())
      }
    } catch (e) {
      // Closed meanwhile, or its engine's fetches ended as it closes (T4446): no failure to say.
      if (gen !== this.gen || e instanceof FetchesEndedError) return
      this.oldError = OLD_LOGS_FAILED
      this.log('warn', 'logi starszych dni niepobrane', e)
    } finally {
      if (none && gen === this.gen) await this.d.kv.set(NO_LOGS_KEY, JSON.stringify([...this.noLogs])).catch((e) => this.log('warn', 'lista dni bez logów nie zapisała się', e))
      if (left) await this.keepPartial(gen)
    }
    // The screens read again (the days' logs came).
    if (got > 0 && gen === this.gen && this.folder()) this.dataChanged.emit()
  }

  /** One attachment opened by the hub's own rules (its checks, then the preview). */
  private async openOne(id: string): Promise<AttachmentOpen> {
    return (await this.ensureAttachment(id)) ?? this.data.openAttachment(id)
  }

  /**
   * The file of an attachment ready to be shown (fetched now if need be), not shown; throws with the words of why it cannot be.
   * The hub's own rules of opening (`openAttachment`: gone, a link, not here yet, outside its folder) over a shell of this load
   * alone – loads at once (quick ‹ ›, one attachment opened while a list loads) never take each other's file (T4362).
   */
  private async loadPreview(id: string): Promise<PreviewFile> {
    const refused = await this.ensureAttachment(id)
    if (refused) throw new Error(refused.text ?? NO_PREVIEW_TEXT)
    const f = this.folder()
    if (!f) throw new Error(GONE_TEXT)
    let got: PreviewFile | null = null
    const r = await openAttachment(
      {
        folder: f,
        dataDir: MIRROR,
        files: nodeAttachmentFiles,
        // Opening writes nothing.
        edit: () => Promise.reject(new Error(PC_ONLY)),
        now: () => f.clock.now(),
        shell: {
          openPath: (abs) => this.showFileAt(abs, (file) => void (got = file)),
          showItemInFolder: () => undefined,
          openExternal: () => Promise.reject(new Error(PC_ONLY))
        },
        log: (level, msg) => this.log(level, msg)
      },
      id
    )
    if (!r.ok || !got) throw new Error(r.text ?? NO_PREVIEW_TEXT)
    return got
  }

  /**
   * „Otwórz wszystko (N)” on the phone (T4267): at most `ATTACH_MAX` (as the hub does), one preview of the first file that can be
   * shown, the others one ‹ › away and fetched only when entered. A link is not opened (opening several would leave the app at
   * the first); a file without a preview, a too big one or a gone one – its answer says why.
   */
  private async openMany(idsIn: unknown): Promise<AttachmentOpen[]> {
    const ids = Array.isArray(idsIn) ? idsIn.slice(0, ATTACH_MAX) : []
    const out: AttachmentOpen[] = []
    const queue: Array<{ id: string; name: string; at: number }> = []
    for (const id of ids) {
      const a = await this.attachmentOf(id)
      const at = out.length
      if (!a) out.push({ id: String(id), ok: false, how: null, code: 'gone', text: GONE_TEXT })
      else if (a.kind === 'link') out.push({ id: a.id, ok: false, how: null, code: 'refused', text: 'Linków nie otwieram hurtem – otwórz każdy osobno.' })
      else {
        const refused = this.refusal(a)
        out.push(refused ?? { id: a.id, ok: true, how: 'opened', code: null, text: null })
        if (!refused) queue.push({ id: a.id, name: a.file?.fileName ?? a.name, at })
      }
    }
    const names = queue.map((q) => q.name)
    for (let i = 0; i < queue.length; i++) {
      try {
        const file = await this.loadPreview(queue[i]!.id)
        if (queue.length > 1) file.nav = { names, index: i, load: (to: number) => this.loadPreview(queue[to]!.id) }
        await this.d.showFile?.(file)
        return out
      } catch (e) {
        out[queue[i]!.at] = { id: queue[i]!.id, ok: false, how: null, code: 'failed', text: e instanceof Error ? e.message : String(e) }
      }
    }
    return out
  }

  // ------------------------------------------------------------------ this phone's preferences

  private async savePrefs(next: MachinePrefs): Promise<MachinePrefs> {
    this.prefs = next
    this.prefsOut.emit(next)
    await this.d.kv.set(PREFS_KEY, JSON.stringify(next))
    void this.widget?.refresh()
    // The kinds of notices switched (`notices`): the plan for iOS made again at once.
    this.schedulePlan()
    return next
  }

  // ------------------------------------------------------------------ the app's link (D1128)

  /** A link's sprawa can be saved: the folder is open and the app in front (iOS hands a link over a moment before that – `touch` would say nothing). */
  canAddFromLink(): boolean {
    return this.foreground && this.hub?.status === 'open'
  }

  /** The sprawa of a link, as the field „Do Skrzynki” takes its text at the moment it came (`at`), with the id of „Cofnij” – an action of yours (D822). */
  async addFromLink(link: { id: string; text: string; at?: number }): Promise<QuickAddResult> {
    this.touch()
    return this.needHub().quickAdd(link.text, { undo: true, id: link.id, saidAt: link.at })
  }

  /** The sprawa a link made is still there; not readable now – taken as there. */
  async linkStands(id: string): Promise<boolean> {
    const f = this.folder()
    if (!f) return true
    return f.recordView(paths.record('request', id)).then(
      (r) => r != null,
      () => true
    )
  }

  // ------------------------------------------------------------------ window.rd

  private appInfo(): AppInfo {
    return { version: this.d.version, electron: '', identity: 'production', name: 'Regulated Day', userData: '', computerId: this.computerId, helper: { state: 'off', note: null }, platform: 'ios', nightInstall: false }
  }

  private buildApi(): RdApi {
    // A call's error as a rejected promise (never thrown at once – the window awaits every call).
    const call =
      <A extends unknown[], R>(fn: (...args: A) => Promise<R> | R) =>
      async (...args: A): Promise<R> =>
        fn(...args)
    const data = this.data
    const updates = () => UPDATES_OFF(this.d.version, 'Na telefonie nowe wersje instaluje AltStore.')
    const autostart: AutostartState = { supported: false, switchedOn: false, willStart: false, disabledInTaskManager: false }
    const screens: BarScreens = { displays: [], bar: { bounds: { x: 0, y: 0, width: 0, height: 0 }, display: 0, spot: null } }
    const shortcut: QuickShortcut = { key: null, state: 'off' }
    const byData = Object.fromEntries(Object.entries(data).map(([name, fn]) => [name, call(fn as (...a: unknown[]) => unknown)])) as unknown as DataApi
    const api: RdApi = {
      view: 'main',
      ...byData,
      // T4063: a day's logs outside the mirror's window come before the day is read.
      dayData: call(async (date: string, retry?: number) => {
        await this.ensureLogs([String(date)], true)
        return data.dayData(date, retry)
      }),
      weekView: call(async (date: string) => {
        const day = String(date)
        await this.ensureLogs(isIsoDate(day) ? Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i)) : [], false)
        return data.weekView(date)
      }),
      monthView: call(async (month: string) => {
        await this.ensureLogs(monthDates(String(month)), false)
        return data.monthView(month)
      }),
      daysView: call(async (dates: string[], opts?: { energy?: boolean }) => {
        await this.ensureLogs(Array.isArray(dates) ? dates.map(String) : [], false)
        return data.daysView(dates, opts)
      }),
      openAttachment: call((id: string) => this.openOne(id)),
      openAttachments: call((ids: string[]) => this.openMany(ids)),
      // The reads of given days (T4187): their logs first, never a refusal (a day without them reads as on a computer).
      ritual: call(async (day: string) => {
        await this.ensureLogs([String(day)], false)
        return data.ritual(day)
      }),
      casesRitual: call(async (day: string) => {
        await this.ensureLogs([String(day)], false)
        return data.casesRitual(day)
      }),
      dayRuns: call(async (day: string) => {
        await this.ensureLogs([String(day)], false)
        return data.dayRuns(day)
      }),
      caseDays: call(async (dates: string[]) => {
        await this.ensureLogs(Array.isArray(dates) ? dates.map(String) : [], false)
        return data.caseDays(dates)
      }),
      monthEvents: call(async (month: string, kinds: string[]) => {
        await this.ensureLogs(monthDates(String(month)), false)
        return data.monthEvents(month, kinds)
      }),
      // No bound (`stats('all')`, `searchDays`): the older days' logs only when the user asks (T4190) – the screens say what is missing.
      oldLogs: call(() => this.oldLogs()),
      fetchOldLogs: call(() => this.fetchOldLogs()),
      onOldLogs: (cb) => this.oldLogsOut.on(cb),
      appInfo: call(() => this.appInfo()),
      setNightInstall: call(() => this.appInfo()),
      prefs: call(() => this.prefs),
      setPrefs: call((patch: Partial<MachinePrefs>) => this.savePrefs(patchMachinePrefs(this.prefs, patch))),
      onPrefs: (cb) => this.prefsOut.on(cb),
      autostart: call(() => autostart),
      setAutostart: call(() => autostart),
      openLogs: call(() => undefined),
      widget: call(() => this.widget?.current() ?? noFolderView(this.hub?.status === 'failed' ? 'failed' : 'opening')),
      onWidget: (cb) => this.widgetOut.on(cb),
      widgetAction: call(async (action: string, arg?: string): Promise<WidgetActResult | null> => (this.widget ? this.widget.act(String(action), typeof arg === 'string' ? arg.slice(0, 200) : undefined, 'main') : null)),
      barLayout: () => undefined,
      barDrag: () => undefined,
      barScreens: call(() => screens),
      placeBar: call(() => screens),
      panelTouch: () => undefined,
      panelClose: () => undefined,
      barClose: () => undefined,
      barAction: call(() => undefined),
      update: call(updates),
      onUpdate: NONE,
      updateAction: call(updates),
      onNavigate: (cb) => this.navigateOut.on(cb),
      showMain: (page) => {
        if (typeof page === 'string') this.navigateOut.emit(page)
      },
      copyText: call(async (text: string) => {
        if (typeof text === 'string') await (this.d.copyText ?? ((t: string) => navigator.clipboard.writeText(t)))(text.slice(0, 200_000))
      }),
      onPanelTarget: NONE,
      onBarGrows: NONE,
      onBarDragOver: NONE,
      onData: (cb) => this.dataChanged.on(cb),
      planPushed: call((day: string, count: number, entry, made, line?: boolean) => {
        if (this.widget) planPushedIpc(this.widget, this.log, day, count, entry, made, line)
      }),
      morningCard: call((card: unknown) => {
        if (this.widget) morningCardIpc(this.widget, this.log, card)
      }),
      planArranged: call((day: string, label: string, entry, made) => {
        if (this.widget) planArrangedIpc(this.widget, this.log, day, label, entry, made)
      }),
      folderDefault: call(() => MIRROR),
      folderPick: call(() => null),
      folderProbe: call((path: string) => DataHub.probe(String(path))),
      wizardFinish: call(() => ({ ok: false, error: PC_ONLY })),
      pinFolder: call(() => ({ ok: false, error: PC_ONLY })),
      openSystemSettings: call(() => undefined),
      openDataFolder: call(() => undefined),
      // A link of a note (D388, T663): only http and https leave the app.
      openLink: call(async (url: string) => {
        const safe = typeof url === 'string' ? safeLinkUrl(url) : null
        if (safe) await this.d.openUrl(safe)
      }),
      // Seen only in front (D231: the window on the foreground, with presence).
      seen: (ids) => {
        if (!this.foreground || !Array.isArray(ids)) return
        void this.hub?.seen(ids.filter((x): x is string => typeof x === 'string'), 'main').catch((e) => this.log('warn', 'zapis zobaczenia pytania nie udał się', e))
      },
      exportCsv: call(() => null),
      restoreWhole: call(() => null),
      onSound: NONE,
      zjazdyRead: call(() => null),
      pathForFile: () => '',
      attachPick: call(() => ({ ids: [], failed: [] })),
      // D975: the phone's quick entry says it with „Cofnij” – `batch` for `quickUndo`.
      quickAdd: call(async (title: string, like?: TaskLike, asRequest?: boolean, extra?: QuickExtra): Promise<QuickAddResult> => {
        const r = await this.needHub().quickAdd(typeof title === 'string' ? title.slice(0, 1000) : '', { undo: true, like: likeFrom(like), asRequest: asRequest === true, ...quickExtraFrom(extra) })
        rememberQuickBatch(r.ok ? r.batch : undefined)
        return r
      }),
      quickUndo: call((batch: string): Promise<QuickUndoResult> => this.needHub().quickUndo(typeof batch === 'string' ? batch : '')),
      quickAddMany: call(async (lines: string[], asRequest?: boolean): Promise<QuickAddManyResult> => {
        const r = await this.needHub().quickAddMany(Array.isArray(lines) ? lines.map((x) => (typeof x === 'string' ? x.slice(0, 1000) : '')).slice(0, 500) : [], asRequest === true)
        if (r.ok) void this.widget?.quickListSaid(quickListSavedText(r.count, { notPlaced: r.notPlaced, ...(r.asked ? { asked: true } : {}) }), r.batch)
        return r
      }),
      quickClose: () => undefined,
      quickGrow: () => undefined,
      onQuickShown: NONE,
      quickShortcut: call(() => shortcut),
      onQuickShortcut: NONE,
      // D1116: a phone has no global shortcuts of the bar.
      barShortcuts: call(() => ({ main: shortcut, next: shortcut, extend: shortcut })),
      onBarShortcuts: NONE
    }
    return api
  }
}
