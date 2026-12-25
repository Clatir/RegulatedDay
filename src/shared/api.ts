/**
 * The contract between the main process and the windows (preload `window.rd`). Every channel name lives here; the
 * main process answers `invoke` channels and pushes the `on*` events.
 */
import type { CalibrationPeriod, CostProposal, FeltCounts, FeltEstimate, ReviewPrompt, TimeProposal } from './engine/calibration'
import type { Celebration, GameView } from './engine/progress'
import type { CheckinWriteResult } from './engine/checkin'
import type { SideB } from './engine/sideB'
import type { StatsPeriod, StatsResult } from './engine/stats'
import type { DurationHistory } from './engine/durationHistory'
import type { PastBlock, PastTask, TaskLike } from './similar'
import type { GoalsView } from './engine/goals'
import type { DaysView, WeekView } from './engine/week'
import type { MonthView } from './engine/calendarViews'
import type { GoalsPatch } from './model/goals'
import type { CloseOptions, RitualValue, RitualView } from './engine/ritual'
import type { CasesRitual } from './engine/cases'
import type { QuickPeople } from './quickRequest'
import type { QuickCategory } from './quickDates'
import { priorityFrom, type Priority } from './model/requests'
import { isIsoDate } from './time/zone'
import type { ResultCode } from './engine/timer'
import type { LateWakeShown, LateWakeUndo } from './engine/lateWakeApply'
import type { PastAct, PastHours, PastUndo } from './engine/pastFix'
import type { WokeNowUndo } from './engine/wokeNow'
import type { GroupSkip } from './engine/groupEdit'
import type { DayRun, DoneSkipWhy } from './engine/templateApply'
import type { Answer, CloseHow } from './model/events'
import type { LoggedPools } from './model/categories'
import type { DayTypeId } from './model/settings'
import type { ZjazdDay, ZjazdWarning } from './import/zjazdy'
import type { SeriesRule, SpecialDays } from './model/series'
import type { SeriesPatch } from './engine/series'
import type { Device } from './sync/presence'
import type { AttachmentOwner } from './model/attachment'
import type { IdentityKind } from './identity'
import type { Rect } from './bounds'
import type { BarKey, BarSpot, KeyOwner, MachinePrefs } from './machine'
import type { WidgetView } from './widget'
import type { UpdateView } from './updateView'

export const CH = {
  appInfo: 'rd:appInfo',
  prefs: 'rd:prefs',
  setPrefs: 'rd:setPrefs',
  onPrefs: 'rd:onPrefs',
  autostart: 'rd:autostart',
  setAutostart: 'rd:setAutostart',
  openLogs: 'rd:openLogs',
  widget: 'rd:widget',
  onWidget: 'rd:onWidget',
  widgetAction: 'rd:widgetAction',
  barLayout: 'rd:barLayout',
  barDrag: 'rd:barDrag',
  onBarDragOver: 'rd:onBarDragOver',
  barScreens: 'rd:barScreens',
  placeBar: 'rd:placeBar',
  panelTouch: 'rd:panelTouch',
  panelClose: 'rd:panelClose',
  barClose: 'rd:barClose',
  barAction: 'rd:barAction',
  update: 'rd:update',
  onUpdate: 'rd:onUpdate',
  updateAction: 'rd:updateAction',
  onNavigate: 'rd:onNavigate',
  showMain: 'rd:showMain',
  copyText: 'rd:copyText',
  dataView: 'rd:dataView',
  onData: 'rd:onData',
  dayData: 'rd:dayData',
  dayFiles: 'rd:dayFiles',
  dayDatesFrom: 'rd:dayDatesFrom',
  edit: 'rd:edit',
  logEvents: 'rd:logEvents',
  resolve: 'rd:resolve',
  monthEvents: 'rd:monthEvents',
  requestCounters: 'rd:requestCounters',
  historyList: 'rd:historyList',
  historyVersions: 'rd:historyVersions',
  historyRestore: 'rd:historyRestore',
  historyRemoved: 'rd:historyRemoved',
  folderDefault: 'rd:folderDefault',
  folderPick: 'rd:folderPick',
  folderProbe: 'rd:folderProbe',
  wizardFinish: 'rd:wizardFinish',
  pinFolder: 'rd:pinFolder',
  openSystemSettings: 'rd:openSystemSettings',
  openDataFolder: 'rd:openDataFolder',
  openLink: 'rd:openLink',
  setNightInstall: 'rd:setNightInstall',
  timer: 'rd:timer',
  answer: 'rd:answer',
  seen: 'rd:seen',
  ritual: 'rd:ritual',
  ritualAnswer: 'rd:ritualAnswer',
  closeDay: 'rd:closeDay',
  undoClose: 'rd:undoClose',
  checkin: 'rd:checkin',
  undoCheckin: 'rd:undoCheckin',
  groupLog: 'rd:groupLog',
  undoGroupLog: 'rd:undoGroupLog',
  confirmPast: 'rd:confirmPast',
  undoConfirmPast: 'rd:undoConfirmPast',
  restStarts: 'rd:restStarts',
  undoRestStarts: 'rd:undoRestStarts',
  wokeNow: 'rd:wokeNow',
  undoWokeNow: 'rd:undoWokeNow',
  lateWake: 'rd:lateWake',
  undoLateWake: 'rd:undoLateWake',
  pastChange: 'rd:pastChange',
  undoPastChange: 'rd:undoPastChange',
  undoTypeChange: 'rd:undoTypeChange',
  applyTemplateDays: 'rd:applyTemplateDays',
  judgeTemplateUndo: 'rd:judgeTemplateUndo',
  undoTemplateDays: 'rd:undoTemplateDays',
  dayRuns: 'rd:dayRuns',
  unclosedDays: 'rd:unclosedDays',
  computerList: 'rd:computerList',
  exportCsv: 'rd:exportCsv',
  backups: 'rd:backups',
  backupContents: 'rd:backupContents',
  restoreRecords: 'rd:restoreRecords',
  restoreWhole: 'rd:restoreWhole',
  moveTo: 'rd:moveTo',
  game: 'rd:game',
  celebrated: 'rd:celebrated',
  sideB: 'rd:sideB',
  calibration: 'rd:calibration',
  zjazdyRead: 'rd:zjazdyRead',
  zjazdySave: 'rd:zjazdySave',
  zjazdyUndo: 'rd:zjazdyUndo',
  weekView: 'rd:weekView',
  daysView: 'rd:daysView',
  monthView: 'rd:monthView',
  goals: 'rd:goals',
  setGoals: 'rd:setGoals',
  stats: 'rd:stats',
  durationHistory: 'rd:durationHistory',
  pastBlocks: 'rd:pastBlocks',
  pastTasks: 'rd:pastTasks',
  planPushed: 'rd:planPushed',
  morningCard: 'rd:morningCard',
  planArranged: 'rd:planArranged',
  searchDays: 'rd:searchDays',
  seriesCreate: 'rd:seriesCreate',
  seriesChange: 'rd:seriesChange',
  seriesRemove: 'rd:seriesRemove',
  seriesEnd: 'rd:seriesEnd',
  seriesAnswer: 'rd:seriesAnswer',
  seriesUndo: 'rd:seriesUndo',
  attachFiles: 'rd:attachFiles',
  attachPick: 'rd:attachPick',
  attachCommit: 'rd:attachCommit',
  attachCopy: 'rd:attachCopy',
  addLink: 'rd:addLink',
  openAttachment: 'rd:openAttachment',
  openAttachments: 'rd:openAttachments',
  showAttachment: 'rd:showAttachment',
  quickAdd: 'rd:quickAdd',
  quickPeople: 'rd:quickPeople',
  quickAddMany: 'rd:quickAddMany',
  quickUndo: 'rd:quickUndo',
  quickClose: 'rd:quickClose',
  quickGrow: 'rd:quickGrow',
  quickToday: 'rd:quickToday',
  quickCategories: 'rd:quickCategories',
  onQuickShown: 'rd:onQuickShown',
  quickShortcut: 'rd:quickShortcut',
  onQuickShortcut: 'rd:onQuickShortcut',
  barShortcuts: 'rd:barShortcuts',
  onBarShortcuts: 'rd:onBarShortcuts',
  casesRitual: 'rd:casesRitual',
  caseDays: 'rd:caseDays'
} as const

/**
 * The days „Sprawy” look at (T760): each day's file (null – none) and the blocks parked or cancelled in its log before they
 * began; a day not readable now is left out of each (unknown, never „none”).
 */
export interface CaseDays {
  files: Record<string, RawRecord | null>
  gone: Record<string, string[]>
  /** The blocks begun by the log (of a day whose log is known – read in full or `away`; T769: an old block not begun may go). */
  begun: Record<string, string[]>
  /** The logical minute each begun block began at (by day, by block; T3146). Absent – a main process before it (the plan's start then). */
  started?: Record<string, Record<string, number>>
  /**
   * The days whose file is broken (it will never be read as it is – restored from the history at most), apart from those
   * that cannot be read now (left out of `files` too, but read again in a moment). Absent – none, or a main process before it.
   */
  broken?: string[]
}

/** What the buttons of the phone's sheet „Dodaj” add to the title (D1125): „Ważne”, and „Na oś” – the place on the axis counted at the save. */
export interface QuickExtra {
  priority?: Priority
  at?: { date: string; startMin: number }
}

/** What came over the bridge as `QuickExtra` – only its fields of the right kind; undefined – none. */
export function quickExtraFrom(v: unknown): QuickExtra | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { priority, at } = v as Record<string, unknown>
  const p = priorityFrom(priority)
  const a = at && typeof at === 'object' ? (at as Record<string, unknown>) : null
  const place = a && typeof a.date === 'string' && isIsoDate(a.date) && typeof a.startMin === 'number' && Number.isInteger(a.startMin) && a.startMin >= 0 && a.startMin < 1680 ? { date: a.date, startMin: a.startMin } : null
  return p || place ? { ...(p ? { priority: p } : {}), ...(place ? { at: place } : {}) } : undefined
}

/** The quick capture saved (D385): the new task's id and its title as saved (D470 – without the words of dates); refused – why (no folder, no title). */
export interface QuickAddResult {
  ok: boolean
  error: string | null
  id: string | null
  title: string | null
  /** D601: put on the axis at once – „jutro 15:00” (its day and hour); absent – not asked for or not put. */
  placed?: string
  /** D601: the queue asks about the day's file (a change on another computer) – saved, the block waits for the answer (never „placed”). */
  asked?: true
  /** D601: „@jutro 15:00” asked for, but the block was not put (saved in „Skrzynka” with its date) – why („ten dzień już minął”). */
  notPlaced?: string
  /** D975: the id of its „Cofnij” (`quickUndo`) – the phone's quick entry asks for it, and every request has one (D1122). */
  batch?: string
  /** D1122: a request was made, not a task – `title` is its person and note. */
  request?: true
}

/**
 * A pasted list saved (N11, D605, D606): how many sprawy it made, how many of them asked for a place on the axis that could not be given
 * (saved without a block – the reasons of `quickSavedText`), the id of its „Cofnij” (`quickUndo`); `asked` – the queue asks about a change
 * on another computer (saved, waiting – no „Cofnij”, `batch` null). Refused – why (no folder, no title, a file that could not be written).
 */
export interface QuickAddManyResult {
  ok: boolean
  error: string | null
  count: number
  notPlaced: number
  asked?: true
  batch: string | null
}

/** „Cofnij” of a pasted list: how many sprawy went away and how many stayed because they (or their day's file) changed since the save (D606). */
export interface QuickUndoResult {
  ok: boolean
  error: string | null
  undone: number
  kept: number
  /** The queue asks about a change on another computer (D607): the undo waits for the answer – said as such, never „try again”. */
  asked?: true
  /** Nothing of the undo was written and the list was given back (a refusal in full, a read that failed): „Cofnij” can be pressed again (runda 2). */
  again?: true
}

/**
 * The clock the quick capture saves with (D454, T869, D604) as the main process has it: the logical day and the logical minute now (null – not
 * known). The preview under the field counts from both, never from the window's own `Date.now()` – the day goes over at 04:00 and the night after
 * the date (00:00–03:59) counts for a bare „@15:00”.
 */
export interface QuickClock {
  today: string
  nowMin: number | null
}

/**
 * The global shortcut of the quick capture on this computer (D385, D402): its keys (an accelerator, „Super+Alt+N” (Win+Alt+N); null –
 * switched off in the settings) and whether Windows took it – `taken`: another program holds it („Skrót zajęty przez inny
 * program”), `off`: switched off.
 */
export interface QuickShortcut {
  key: string | null
  state: 'on' | 'off' | 'taken'
}

/**
 * The global shortcuts of the bar's buttons on this computer (D1116), each as „Do Skrzynki”'s – and `own`: the same keys are another shortcut of the app
 * (`by`), so this one is not registered.
 */
export type BarShortcuts = Record<BarKey, { key: string | null; state: QuickShortcut['state'] | 'own'; by?: KeyOwner }>

/** The game for the window (D322): its view and the full-screen celebrations not shown on this computer yet. */
export interface GameScreen extends GameView {
  due: Celebration[]
}

/**
 * The calibration for the window (spec „Kalibracja”): its period, the review's proposals, the felt cost gathered, where
 * the review waits today and its state in rd.json (D119).
 */
export interface CalibrationScreen {
  period: CalibrationPeriod | null
  time: TimeProposal[]
  costs: CostProposal[]
  felt: FeltCounts
  prompt: ReviewPrompt
  deferrals: number
  reviewed: string | null
  /** The proposals approved so far (`proposalKey`): shown as done, never offered again. */
  applied: string[]
  /**
   * 1.46.0 („Pokaż na skali”, D734 p. 2, D735 p. 4; T3565–T3567): only when asked (`calibration({ felt: true })`) – what each event actually cost by the
   * check-ins, by the calibration's key (`subcategory`, `subcategory:variant`), from the qualifying days of the last 28.
   */
  feltCosts?: Record<string, FeltEstimate>
}

/** A day the morning shows to close: your presence that day, and its ritual (the effect of „Jak zapisano”, its rows). */
export interface UnclosedDay {
  date: string
  presence: boolean
  /** Closed already – shown for what came after its close (one line of information). */
  closed: boolean
  ritual: RitualView
}

/** Requests counted from the logs of the days (T479): today, this week, per person in the week („?” – no person). */
export interface RequestCounters {
  today: { count: number; minutes: number }
  week: { count: number; minutes: number }
  byPerson: Record<string, { count: number; minutes: number }>
  /** Every log of the week was read (false: the numbers may be short now). */
  complete: boolean
}

/** A backup of the folder (D321): daily or weekly, its file, size and time. */
export interface BackupItem {
  kind: 'daily' | 'weekly'
  name: string
  path: string
  bytes: number
  mtimeMs: number
}

/** A record of a backup as the window lists it: its kind, a day's date, the name it has in the interface. */
export interface BackupRecord {
  rel: string
  kind: string
  date: string | null
  name: string | null
  /** A request's person (its id – the window names it) and when it was added: requests with one note told apart. */
  person: string | null
  at: number | null
  /** A sprawa that is a task of your own (D384) – named by its title, not as a request. */
  task?: boolean
}

/** Which window a renderer is (the preload reads it from its arguments); `sound` – the hidden window of sound. */
export type ViewKind = 'main' | 'bar' | 'panel' | 'sound' | 'quick'

/** How the icon's panel is closed: Esc (none), its „×” – the app stays in the tray, „×” with Shift – the app ends. */
export type PanelCloseHow = 'x' | 'quit'

/**
 * The icon's panel opened (`IconPanel.open`): the line a click opened it for (a notification), null – none; `reopened` – it
 * was hidden and shows now (a new opening folds what stayed unfolded, C8), false – asked again while open (a notification's
 * click, a test): nothing folds.
 */
export interface PanelOpening {
  target: { line: string | null; day: string | null } | null
  reopened: boolean
}

/** How the desktop bar is closed (D559): its „×” hides it until it is shown again (the icon's menu, the panel, the settings – D564 P16) or the next start, with Shift – the app ends. */
export type BarCloseHow = 'x' | 'quit'

export interface HelperStatus {
  /** running – answering; starting – (re)starting after a crash; unavailable – 3 crashes in 10 min; missing – no program. */
  state: 'running' | 'starting' | 'unavailable' | 'missing' | 'off'
  /** Why it is not running, in the interface's words. */
  note: string | null
}

export interface AppInfo {
  version: string
  electron: string
  identity: IdentityKind
  name: string
  userData: string
  computerId: string
  helper: HelperStatus
  platform: string
  /** „Automatyczna instalacja aktualizacji w nocy” on this computer (on by default). */
  nightInstall: boolean
}

/** The real state of „Uruchamiaj z Windows” (spec „Instalacja”): also off in Task Manager. */
export interface AutostartState {
  /** This identity may have a Run entry at all (production; the test identity only in CI). */
  supported: boolean
  /** The switch in the app (what was set here). */
  switchedOn: boolean
  /** Windows will start the app at login: the entry is there and not off in Task Manager. */
  willStart: boolean
  /** The entry is there but switched off in Task Manager (StartupApproved). */
  disabledInTaskManager: boolean
}

/** What the desktop bar's renderer says it needs: its content's height and what is unfolded. */
export interface BarLayout {
  /** The content's height in CSS px (the main process multiplies by the zoom). */
  height: number
  /** A group or the variants are unfolded: the panel's 60 s do not run, the bar grows within the work area. */
  unfolded: boolean
}

/** What a click of the bar's action made (`RdApi.widgetAction`): written, or refused with the words the bar says (null – no words). */
export interface WidgetActResult {
  ok: boolean
  why: string | null
  /** The phone only (D1127): a cost waits for „Potwierdź” after this click – the sheet „Teraz” shows it instead of closing. */
  waits?: true
}

export type WidgetAction =
  | 'next'
  | 'pause'
  | 'extend'
  | 'endWork'
  | 'cutOff'
  | 'back'
  | 'finished'
  /** „Zaparkuj” of a running block from the block's panel (D682): `arg` – its id; the bar says „Zaparkowano: <nazwa> · Cofnij”. */
  | 'park'
  | 'water'
  | 'fewer'
  | 'better'
  | 'start'
  | 'bgEnd'
  | 'front'
  | 'bgExtend'
  | 'undo'
  | 'signal'
  | 'relative'
  | 'confirm'
  /** „Anuluj” of a cost waiting for its second click (C6): it goes at once. */
  | 'cancelPending'
  | 'line'
  | 'openMain'
  | 'request'
  | 'requestEnd'
  | 'variants'
  | 'wokeNow'
  | 'routine'
  | 'barClick'
  | 'extendStep'
  /** The bar's field of the quick capture (D385): its title into „Skrzynka”. */
  | 'quickAdd'
  /** The suggestion of a similar task accepted in that field (D1121), sent right before its `quickAdd`: `<estimate or empty>|<subcategory or empty>`. */
  | 'quickLike'
  /** The bar's field was opened as a request („+ Prośba do kolejki”, D1122), sent right before its `quickAdd`. */
  | 'quickAsRequest'
  /** „+ Do Skrzynki” of the desktop bar (D564 P15): the window „Do Skrzynki” as the shortcut shows it – only from the desktop bar. */
  | 'quickOpen'
  /** The tick of the bar's step line (D440): `<block>|<step>` ticked off on the bar's day. */
  | 'step'
  /** The version of a routine picked in „Kroki ▸” (D481): `<block>|<version>` – the day's version of the block at once. */
  | 'routineVersion'
  /** „Koszt ▸” of „⋯” (D585): the cost of the bar's block from now on – `barCostArg` (`<block>|<pool>|<±n>`, `<block>|<pool>|=<n>`, `<block>|reset`). */
  | 'cost'

/**
 * The bar's own actions: laid again („Pokaż pasek”), put in a corner (the wizard), the icon's panel opened (tests), the
 * desktop bar shown or hidden by the panel's „▣ Pasek pulpitu: pokaż / schowaj” (D564 P13), hidden again by „Cofnij” of the main window
 * after Ctrl K showed one hidden by its „×” (D1124).
 */
export type BarActionId = 'placeBar' | 'corner' | 'openPanel' | 'showBar' | 'hideBar' | 'hideAgain'

export type UpdateAction = 'check' | 'installNow' | 'retry' | 'download' | 'dismissNotes'

/** A record as stored (JSON, unknown fields kept): the window edits it field by field. */
export type RawRecord = Record<string, unknown>

/**
 * The data folder as the main window sees it: its records with this computer's queued edits laid over them (your change
 * shows at once, also while the folder is away), the questions the queue left, who leads.
 */
export interface DataView {
  /** none – no folder chosen on this computer (the wizard); opening; open; failed – it did not open (why in `error`). */
  status: 'none' | 'opening' | 'open' | 'failed'
  folder: string | null
  error: string | null
  computer: string
  computerName: string
  /** rd.json (null: none yet – the defaults). */
  rd: RawRecord | null
  templates: RawRecord[]
  lectures: RawRecord[]
  requests: RawRecord[]
  routines: RawRecord[]
  /** The series (D381, series/<id>.json) – all of them, also the ended and removed ones. */
  series: RawRecord[]
  /**
   * The own types of the days the counts of the series read (date → type, from the days' files): the window counts the
   * series' last days from them as the main process does (`seriesPlans`).
   */
  seriesDays: Record<string, string>
  /** All-day and multi-day events (D405, allday/<id>.json) – never read by the engine of the day. */
  allDay: RawRecord[]
  /** Attachments of blocks (D410, attachments/<id>.json) – also the removed ones (their „Cofnij”, 30 days). */
  attachments: RawRecord[]
  /**
   * The list of attachments could not be read now (`attachments` is then empty, not „none”): a change that takes
   * attachments with it waits for it (T848).
   */
  attachmentsUnread?: boolean
  /**
   * Attachments whose file is not on this computer yet (the record came first – OneDrive brings the file later, T802):
   * the window shows them as „not here yet”; opening one says so instead of failing.
   */
  attachmentsMissing: string[]
  /**
   * What the lists above leave out because it cannot be read now and never was here (T6892): files of records, the folder of a list that could not be listed,
   * `rd.json` – unknown, never „none”: whoever counts or writes from a list asks it first. A broken record is not among them: it is as none, and `problems` says so.
   */
  unread?: string[]
  /**
   * Templates and routines known to be gone (T6892, `DataFolder.goneRecords`): one named by a block or a day that is neither in its list nor here may be on its way
   * from OneDrive (`mayBeThere`). Left out – not told (an older main process): one not in its list is taken for gone.
   */
  gone?: string[]
  /**
   * Computers that have written a presence (for „komputer nagrywający”), this one first; another one still present carries
   * the version of its app (D388: the warning under a long note). A phone (`device: 'phone'`, T4001) is named „iPhone” (D800).
   */
  computers: Array<{ id: string; name: string; appVersion?: string; device?: Device }>
  /** Own changes not yet in the folder (events and edits waiting for it, A3-07). */
  unsynced: number
  /** The data folder is not there now (its changes wait in the journal and the queue). */
  away: boolean
  /**
   * The backups (A3-06): this computer's last try failed (why), the newest daily backup of the folder, and none for 3 days
   * or more (the window warns then).
   */
  backup: { failed: string | null; lastOk: string | null; stale: boolean }
  questions: EditQuestion[]
  /** Records that cannot be read now or are broken (never written over). */
  problems: string[]
  leader: string | null
  /** The logical day now (by the main process's clock). */
  today: string
  /** In the calibration period (spec „Kalibracja”): reactions of energy only inform, without variants. */
  calibration: boolean
  /** The marker „przeniesiono do …” of the open folder (another computer restored a whole backup, D321), or null. */
  moved: MovedTo | null
  /** A whole backup restored here into a folder that did not open: this computer stayed in its folder („Spróbuj ponownie”). */
  pendingMove: { to: string; error: string } | null
  /**
   * Records whose file was gone from the data folder (moved out, deleted in Explorer) when a phone's change of them came (D889): the
   * change kept in the record's history, not the record made again – the window says it once (the last 10 min).
   */
  phoneKept?: Array<{ rel: string; at: number }>
}

/**
 * A computer of the folder in the settings (A3-13): this one first, the others by their presence – when this computer last
 * saw its file change (its own clock, null for itself), its state, whether it is forgotten, its „last presence”.
 */
export interface ComputerRow {
  id: string
  name: string
  self: boolean
  seenAt: number | null
  state: string
  forgotten: boolean
  lastPresence: number | null
  /** The device (T4001; left out – a PC): a phone is named „iPhone” (D800). */
  device?: Device
  /**
   * A phone gone silent (`phoneSilent`, T4028): its file unchanged for 10 min while OneDrive runs on this computer – „w tle” (T4037).
   * Left out or false – a PC, or no OneDrive here (nobody taken for asleep for lack of changes).
   */
  phoneSilent?: boolean
}

/** Where the data of a folder moved: the new folder (as found from this computer), when and by which computer. */
export interface MovedTo {
  to: string
  at: number
  by: string
}

/** A question of the queue (spec „pola zmienione po obu stronach dają zwykłe pytanie”). */
export interface EditQuestion {
  id: string
  rel: string
  /**
   * conflict – a field changed here and elsewhere; removed – the record was removed elsewhere; changed – you removed it
   * here while it changed elsewhere (A3-09); broken – the file is broken.
   */
  kind: 'conflict' | 'removed' | 'changed' | 'broken'
  /** When you made your change, and when the file was changed elsewhere (null: unknown) – „Przyjmij nowsze” compares them. */
  at: number
  theirsAt: number | null
  fields: Array<{ path: string[]; mine: unknown; theirs: unknown }>
  /**
   * The two versions named by their devices – every field question on the phone (D836, D884; T4483, T4485): „ten telefon” and the
   * computer's name (both of one device – the file's „(teraz)”); absent – „tutaj” / „tam” (every question on a PC).
   */
  sides?: { mine: string; theirs: string }
  /**
   * „Przyjmij nowsze” of this question given by the folder (the phone's own copy – its roles reversed, T4487: the copy only when it is the
   * later one); absent – by `at` / `theirsAt` („theirs” only when strictly later).
   */
  newer?: 'mine' | 'theirs'
}

/** One block of a day file for the global search (Ctrl K, T651): named like everywhere (never by id), with its note. */
export interface SearchBlock {
  date: string
  id: string
  title: string
  note: string
  /** Its steps (D440) – found as its text; absent from a main process without steps. */
  steps?: Array<{ title: string }>
}

/** The blocks of every day file of the data folder; `complete` false: some file could not be read now (never taken for none). */
export interface SearchCorpus {
  blocks: SearchBlock[]
  complete: boolean
}

/**
 * The phone (T4190): the days older than its copy's window of logs (`windowDays`) whose logs are on OneDrive only – their
 * statistics „od początku” and their search lack them till the user fetches them („Pobierz”).
 */
export interface OldLogs {
  days: number
  windowDays: number
  fetching: boolean
  /** The last fetch stopped (no connection, a log refused): why. */
  error: string | null
}

/** A day for the main window: its file, the next day's (its wake sets the bedtime) and the log of every computer. */
export interface DayData {
  date: string
  dayFile: RawRecord | null
  nextFile: RawRecord | null
  /** The previous day's file (blocks moved „z wczoraj”). */
  prevFile: RawRecord | null
  events: unknown[]
  /** Every log of the day was read (false: unknown – never shown as an empty day). */
  complete: boolean
  /** The day's file is there but cannot be read now: its own changes are not shown, and the day is not edited. */
  unknown: boolean
  /**
   * Not complete only because the data folder is away, the day as last read here (logs and file known): your changes of
   * it wait for the folder like the bar's clicks (E8b.1) – `dayUsable`.
   */
  away: boolean
}

export interface FieldEditIn {
  path: string[]
  base: unknown
  value: unknown
}

/** An edit of one record: fields with the values they had when you changed them; a new record; a removal. */
export interface EditEntry {
  rel: string
  edits: FieldEditIn[]
  create?: boolean
  remove?: boolean
  /** A removal: the record as you saw it when you removed it (A3-09). */
  base?: unknown
  /**
   * The entries before it in the same edit (by their place) it goes with (T923): laid only once they are; one of them a
   * question – it waits; answered „theirs” – it goes too (the attachments a removal of their block took).
   */
  after?: number[]
}

/**
 * What became of one entry of an edit; `routineCostKept` – a routine's record written with another cost whose `routine.cost` the journal
 * did not take (T1446): today's begun blocks of it count the cost they had (the window says so).
 */
/**
 * `withdrawn` – an entry of a step that writes a day whole or not at all (`applyTemplateDays`) taken out of the queue again: nothing of it
 * stays; its `why` – `changed` (on another computer), `removed`, `broken`, `behind` (a question before it).
 */
export type EditOutcome = { status: 'applied' | 'conflict' | 'removedElsewhere' | 'changedElsewhere' | 'broken' | 'waiting' | 'withdrawn'; why?: string; routineCostKept?: true }

/**
 * A record chosen from a backup: what the queue did with it, `behindQuestion` – it waits for your answer to an earlier
 * question about the file, `same` – it already was as in the backup.
 */
export type RestoreOutcome = { rel: string; status: EditOutcome['status'] | 'behindQuestion' | 'same' }

/** An action of the main window written to the day's log (spec: facts you set live only in the log). */
export interface EventIn {
  k: string
  day: string
  [field: string]: unknown
}

/**
 * A click of the timer (`a`: start, startNew, pause, next, extend, workEnd, finish, cancel, park, confirm, resize –
 * engine/timer.ts). `resize` (D365): the end of a running block dragged on the axis – `block`, `to` (ms of the new end),
 * `confirm` (the second call, „Potwierdź”, when the first returned a cost).
 */
export interface TimerIn {
  a: string
  day?: string
  block?: string
  minutes?: number
  done?: boolean
  confirm?: boolean
  /** Only judged (its cost or refusal), never written. */
  probe?: boolean
  /** „Dalej” and „Przedłuż +15” of the bar (D621): the block it showed in front (null – none); another one there now – refused (`moved`). */
  shown?: string | null
  /** „Przedłuż +15” of the bar (D1100): with the planned end gone by, `minutes` count from now (`extendBy`). */
  fromNow?: boolean
  categoryId?: string
  durationMin?: number
  variantId?: string | null
  /** „Cofnij”: the automatic action's event id. */
  target?: string
  /** „Pracowałem do teraz”: the time to explain it answers. */
  explain?: string
  /** An answer to a proposal of the bar (`mark`). */
  question?: string
  answer?: string
  /** Requests (`requestNow`, `requestEnd`, `requestAfter`): its id, the person, urgent with an estimate, after the fact [from, to). */
  request?: string
  person?: string | null
  urgent?: boolean
  estimateMin?: number | null
  from?: number
  to?: number
  /** A routine ticked off (`routineDone`, D328): its version and the steps done. */
  version?: 'normal' | 'worse'
  steps?: string[]
  /**
   * „Cofnij” of a click of the bar (`undoClick`, D564 P18): the ids of the events that click wrote – the main process's own, never a window's; „Cofnij” of an action of
   * the list „Zaparkowane” (`undoParked`, D1040): the ids its write answered (only the list's own kinds are undone).
   */
  ids?: string[]
  /** D1040: `unpark` – the instant a block of the list „Zaparkowane” was dropped at on the axis (a begun one waits paused there). */
  place?: number
}

/** What „Wstałem teraz” did (D1113). */
export interface WokeNowResult extends TimerResult {
  text: string
  undo: WokeNowUndo | null
}

/** What „Zastosuj” of „Wstałeś później?” did (D1113). */
export interface LateWakeResult extends TimerResult {
  text: string
  undo: LateWakeUndo | null
}

/** What a correction of the past did (D1114): the hours as written; `undo` null – the day stood so already. */
export interface PastResult extends TimerResult {
  hours: PastHours | null
  undo: PastUndo | null
}

/** What a click did: nothing (why), or a cost waiting for the second click within 10 s. */
export interface TimerResult {
  ok: boolean
  why: string | null
  /** `add` – an extension counted from now (`fromNow`): the minutes its second click writes. */
  confirm: { block: string; minutes: number; overrun: boolean; bedtime: boolean; add?: number } | null
  /**
   * What it wrote (a click that did something): its day and the ids of its events – the bar's „Cofnij” of the click (D564 P18) – and
   * the blocks it began or resumed, in front or behind (`begun`, in order; its line „…, zaczęto: <nazwa>”).
   */
  wrote?: { day: string; ids: string[]; begun?: string[] }
  /** Why it did nothing, when the caller must tell it from other refusals (D336, T1109): never read from `why`. */
  code?: ResultCode
  /** `moved` (D621): the block in front the refusal saw – the bar names it („Już biegnie: …”). */
  front?: string
}

/**
 * A day closed (D468): `written` – the ids of the events of the close, for its „Cofnij” (none when refused); `confirmed` (D1097) – how many blocks „bez
 * zapisu” it took „według planu” in the same write (absent – none).
 */
export interface CloseResult extends TimerResult {
  written: string[]
  confirmed?: number
}

/** „Cofnij” of a close: `kept` – how many of the blocks it took „według planu” changed since and stay as they are (absent – none; said, as D655's). */
export interface CloseUndone extends TimerResult {
  kept?: number
}

/**
 * „Odwołaj” / „Zaparkuj” of a group of blocks (D528): `written` – the ids of its events (for „Cofnij”), `taken` – the blocks it took,
 * `skipped` – the blocks left out and why (D529, `SkipWhy`); nothing when refused.
 */
export interface GroupLogResult extends TimerResult {
  written: string[]
  taken: string[]
  skipped: GroupSkip[]
}

/** D655 „Potwierdź minione wg planu”: `written` – the ids of its facts (for „Cofnij”), `taken` – the blocks written, `skipped` – not offered any more. */
export interface ConfirmPastResult extends TimerResult {
  written: string[]
  taken: string[]
  skipped: string[]
}

/**
 * „Cofnij” of a group's „Odwołaj” / „Zaparkuj” (D529): `restored` – the blocks whose events it undid now, `kept` – the blocks begun since,
 * left as they are (D313).
 */
export interface GroupLogUndone extends TimerResult {
  restored: string[]
  kept: string[]
}

/** „Zastosuj szablon” (D547): a day's blocks gone by to be done – `entry` – the place of the day's entry among the entries sent with it. */
export interface TemplateDoneAsk {
  day: string
  ids: string[]
  entry: number
  /** What the facts are owed to, kept with them while the entry waits for the folder (D552). */
  template?: string
  choice?: { hours: 'plan' | 'now'; past: 'done' | 'skip' }
}

/**
 * What „Zastosuj szablon” did on a day (D547, D550): `written` – the ids of its facts (for „Cofnij”), `taken` – the blocks done, `skipped`
 * – those asked and not done, with why; `closed` – the day was closed (the ritual) or frozen: its points counted again; `regradeFailed` –
 * frozen, and its grade could not be written again now (why; `regradeLater` – a later check does it); `pending` – its entry waits for the folder
 * (D552: the queue's id – the facts are written once it is laid).
 */
export interface TemplateDayDone {
  day: string
  written: string[]
  taken: string[]
  skipped: Array<{ id: string; why: DoneSkipWhy }>
  closed: boolean
  regradeFailed?: string | null
  regradeLater?: boolean
  pending?: string
}

/** „Zastosuj szablon” in one step (D547): what became of each entry (as `edit`; `withdrawn` with why), and the facts of each day asked. */
export interface TemplateApplyResult {
  outcomes: EditOutcome[]
  facts: TemplateDayDone[]
}

/** „Cofnij” of „Zastosuj szablon”: a day's facts to take back – `entry` – its entry among those sent (null – no file to take back). */
export interface TemplateUndoAsk {
  day: string
  written: string[]
  entry: number | null
  /** The day's entry of „Zastosuj” (the queue's id) while it waited for the folder (D552). */
  pending?: string
}

/** Whether „Cofnij” may take the facts back: the blocks of each day that stay as they are (another event since, D313), or a refusal. */
export type TemplateUndoJudged = { ok: true; kept: Array<{ day: string; blocks: string[] }> } | { ok: false; why: string }

/**
 * „Cofnij” of „Zastosuj szablon” in one step: what became of each entry, by day the blocks taken back and those still in the plan (`stayed`
 * – their facts stay), the days not taken back (`notUndone` – their inverse did not go in), the closed days counted again, those later.
 */
export type TemplateUndoResult =
  | { ok: true; outcomes: EditOutcome[]; undone: Array<{ day: string; blocks: string[]; stayed: string[] }>; notUndone: string[]; closed: string[]; regradeLater: string[]; regradeFailed: string[] }
  | { ok: false; why: string }

export interface FolderProbe {
  path: string
  exists: boolean
  /** No entries at all (or the folder is not there yet). */
  empty: boolean
  /** rd.json is there: this app's data – the next computer joins it. */
  hasData: boolean
  /** rd.json is there but cannot be read now (OneDrive still fetching it): never taken as missing. */
  unreadable: string | null
  entries: number
  /** Inside a OneDrive folder of this user (the pinning applies). */
  inOneDrive: boolean
}

export interface WizardFinish {
  folder: string
  /** The first computer writes the shared data; the next one only joins. */
  first: boolean
  /** The shared records the first computer creates (rel → content). */
  records: Array<{ rel: string; value: RawRecord }>
  /** This computer's settings. */
  prefs: Record<string, unknown>
  autostart: boolean | null
  /** „Zawsze przechowuj na tym urządzeniu” for the folder (in OneDrive only). */
  pin: boolean
}

export interface HistoryRecord {
  kind: string
  id: string
  rel: string | null
  versions: number
  /** The newest version's time (ms UTC). */
  last: number
  /** The record is there now (false: removed – „Przywróć”). */
  exists: boolean
}

export interface HistoryVersion {
  file: string
  savedAt: number
  savedBy: string
  reason: string
  record: unknown
}

/**
 * A block, sprawa, routine, template, series or all-day event removed in the last 30 days (N24, „Ostatnio usunięte”) and
 * still gone: what „Przywróć” puts back where it was.
 */
export interface RemovedItem {
  kind: 'block' | 'request' | 'routine' | 'template' | 'series' | 'allDay'
  /** The record's id; a block's id in its day. */
  id: string
  /** The record's file; a block's – its day's file. */
  rel: string
  /** A block's day (null – a record). */
  date: string | null
  /** When it was removed (ms UTC). */
  removedAt: number
  /**
   * A record as it was before its removal (a series – before it was archived); a block as its day's file held it, or (one of
   * the day's snapshot the file never changed) as the snapshot has it – a name to show, never written for a cancelled one.
   */
  value: RawRecord | null
  /** A block of the day's snapshot cancelled for the day: „Przywróć” takes the cancel back. */
  cancelled: boolean
  /** The block's day is frozen (`day.freeze`): it is not changed any more – „Przywróć” off with why. */
  frozen: boolean
  /** The block stood right after another one (`anchor`) that is not in the day's plan now: put back, it would not show. */
  anchorGone: boolean
  /**
   * The attachments this very removal took with it (D410 – soft, `removedAt`) and that are still so – named by its edit (kept with
   * the removal's note or version), `removedAt` – theirs; „Przywróć” brings them back with it. Null – none (or not known).
   */
  attachments: { ids: string[]; removedAt: number } | null
  /** Its removal took attachments, and their list cannot be read now: „Przywróć” waits (it would bring the block back without them). */
  attachmentsUnknown: boolean
  /** A block: where it would start put back (also one that starts after another – `anchor`); null – a record, or not known. */
  startMin: number | null
}

/** The list „Ostatnio usunięte”; `complete` false – something could not be read now (a day, the history), the list may be short. */
export interface RemovedList {
  items: RemovedItem[]
  complete: boolean
}

/** The monitors as Windows lays them out (DIP) and the desktop bar on them (D304). */
export interface BarScreens {
  displays: Array<{ id: number; label: string; bounds: Rect; workArea: Rect; primary: boolean }>
  /** The folded bar's rectangle, its monitor, and its place there (null: a place of your own, dragged). */
  bar: { bounds: Rect; display: number; spot: BarSpot | null }
}

/** Windows' settings the wizard opens with one button: priority notifications (D233), the icons beside the clock (D229). */
export type SystemSettingsPage = 'notifications' | 'taskbar'

/** A day of the schedule read from a PDF of „zjazdy” (D357) with what „Zapisz” would do to it. */
export interface ZjazdPreviewDay extends ZjazdDay {
  /** Not saved: the day has begun (today) or is gone – its plan stays; null – it will be saved. */
  skip: 'today' | 'past' | null
  /** An import of this date before is replaced by this one. */
  replaces: boolean
  /** The type the day's file gives it now (null: its weekday's) – the import makes it this day's „zjazd”. */
  ownType: DayTypeId | null
  /** The day's file cannot be read now (OneDrive still fetching it): „Zapisz” leaves the day out. */
  unreadable: boolean
}

/** The preview of „Wczytaj PDF zjazdów”: nothing of it is saved until „Zapisz”. */
export interface ZjazdPreview {
  /** The name of the file (without its folder). */
  file: string
  /** The logical today the skips are counted from. */
  today: string
  days: ZjazdPreviewDay[]
  /** Lines of the PDF that could not be read, hours turned round, overlaps – each with its message. */
  warnings: ZjazdWarning[]
}

/** A PDF read: its preview, or why it could not be read (not a PDF, with a password, no text, no dates). */
export type ZjazdyRead = { ok: true; preview: ZjazdPreview } | { ok: false; error: string }

/**
 * Why a day was left as it is: it has begun, it is gone, it is not a day that can be saved, its file cannot be read now,
 * its file is broken (the queue never writes over it), its file was changed after the import („Cofnij” never writes over
 * a change made since).
 */
export type ZjazdSkipReason = 'today' | 'past' | 'invalid' | 'unreadable' | 'broken' | 'changed'

/** What „Cofnij” of one save takes back for a day: its file before that save (null: there was none) and after it. */
export interface ZjazdUndoDay {
  date: string
  before: RawRecord | null
  after: RawRecord
}

export interface ZjazdSaveResult {
  /** Days this save changed – written, or waiting for the data folder (written on its return). */
  saved: string[]
  /** Days already as this save would make them: nothing written (also nothing to take back). */
  unchanged: string[]
  /** Days whose edit met a change made on another computer meanwhile: a question at the top of the window. */
  questions: string[]
  /** Days left as they are, each with its reason and a text for it. */
  skipped: Array<{ date: string; reason: ZjazdSkipReason; text: string }>
  /** The outcomes of the edits (for `editNotice`). */
  outcomes: EditOutcome[]
  /**
   * „Cofnij” of this save: every day in `saved` with its file before and after it, and every day of `questions` saved in
   * part (a field met a change elsewhere – the rest is written) with its file as this computer sees it; empty after a
   * „Cofnij” itself.
   */
  undo: ZjazdUndoDay[]
}

/**
 * What a change of a series applies to (D381): „Tylko to” – this occurrence; „To i następne” – this one and the ones after
 * it (the series splits); „Cała seria” – from today (today's occurrence while it has not begun).
 */
export type SeriesScope = 'only' | 'following' | 'all'

/** A series by its record (the list in „Szablony”), or by one of its occurrences – a block of a day. */
export type SeriesTarget = { seriesId: string } | { date: string; blockId: string }

/** A new series from a block of a day (the field „Powtarzaj”): the block becomes its first occurrence. */
export interface SeriesCreate {
  date: string
  blockId: string
  rule: SeriesRule
  /** „W dni szczególne” (D382) – default „pytaj”. */
  special?: SpecialDays
  /** Its end: the last day, the number of occurrences (both may be set – whichever comes first); none – never. */
  until?: string | null
  count?: number | null
}

/** A change of a series (or of one occurrence – „Tylko to”: only `block`). */
export type { SeriesPatch }

/** A file a change of a series wrote, before and after it (null: none) – for its „Cofnij”. */
export interface SeriesUndoFile {
  rel: string
  before: RawRecord | null
  after: RawRecord | null
}

/** What a change of a series did. */
export interface SeriesResult {
  /** Saved: every file written or waiting for the data folder (as `isSaved`); nothing to write is saved too. */
  ok: boolean
  /** Why nothing was written (shown to you), null when it was. */
  error: string | null
  code: 'kind' | 'series' | 'requests' | 'task' | 'noStart' | 'ended' | 'notFound' | 'begun' | 'invalid' | null
  /** The series the change made or changed (a new one with „Powtarzaj”), null – none. */
  seriesId: string | null
  /** The outcomes of the edits (for `editNotice`): a question means part of it waits for your answer. */
  outcomes: EditOutcome[]
  /** „Cofnij” of this change (`seriesUndo`); empty after a „Cofnij” itself. */
  undo: SeriesUndoFile[]
}

/** What a drop or a choice of files for a block did (D410): the attachments made, and each file that did not go with why. */
export interface AttachResult {
  added: string[]
  failed: Array<{ name: string; error: string }>
}

/** Files copied for a block, their records not written yet (T839): the copies (`attachCommit` writes them) and each file that did not go. */
export interface AttachPrepared {
  ids: string[]
  failed: Array<{ name: string; error: string }>
}

/** A link added (D410): its attachment, or why not (an address that does not open, nothing saved). */
export interface AddLinkResult {
  ok: boolean
  id: string | null
  error: string | null
}

/**
 * An attachment opened (D410, T803, T804): `opened` – the file in its program, `link` – the address in the browser or the
 * mail program, `shown` – shown in its folder (a file Windows would run: the window says so with `text`). Not opened:
 * `missing` – the file is not on this computer yet, `gone` – no such attachment (any more), `refused` – an address or a
 * path that does not open, `failed` – Windows refused (its words in `text`).
 */
export interface AttachmentOpen {
  id: string
  ok: boolean
  how: 'opened' | 'link' | 'shown' | null
  code: 'missing' | 'gone' | 'refused' | 'failed' | null
  text: string | null
}

export interface RdApi {
  view: ViewKind
  appInfo(): Promise<AppInfo>
  prefs(): Promise<MachinePrefs>
  setPrefs(patch: Partial<MachinePrefs>): Promise<MachinePrefs>
  onPrefs(cb: (prefs: MachinePrefs) => void): () => void
  autostart(): Promise<AutostartState>
  setAutostart(on: boolean): Promise<AutostartState>
  openLogs(): Promise<void>
  widget(): Promise<WidgetView>
  onWidget(cb: (view: WidgetView) => void): () => void
  /**
   * A click of the bar's own action; from the main window's panel or menu (an `arg` naming the block – „Skończyłem”, „Zaparkuj”, „Pauza”) its result too
   * (1.43.0: a refusal said in the window, the bar may be hidden); null or nothing – nothing to say (a double click dropped, an action of no result).
   */
  widgetAction(action: WidgetAction, arg?: string): Promise<WidgetActResult | null | void>
  barLayout(layout: BarLayout): void
  /**
   * The desktop bar dragged by its handle (D303): the main process follows the cursor between start and end. The start
   * says how it was heard – the press itself, or a move with the button held whose press never reached the page (T1500).
   */
  barDrag(phase: 'start' | 'move' | 'end', why?: 'press' | 'move' | 'up' | 'cancel' | 'lost'): void
  /** The monitors and where the desktop bar stands (D304): for the settings' mock-up. */
  barScreens(): Promise<BarScreens>
  /** The desktop bar to a place on a monitor (by its id), from the settings' mock-up. */
  placeBar(display: number, spot: BarSpot): Promise<BarScreens>
  panelTouch(): void
  /** The panel closes: Esc (none), its „×” (`x`), or „×” with Shift – the whole app ends (`quit`). */
  panelClose(how?: PanelCloseHow): void
  /** The desktop bar's „×” (D559): hidden (`x`), or with Shift the whole app ends (`quit`). */
  barClose(how: BarCloseHow): void
  barAction(action: BarActionId, arg?: string): Promise<void>
  update(): Promise<UpdateView>
  onUpdate(cb: (view: UpdateView) => void): () => void
  updateAction(action: UpdateAction): Promise<UpdateView>
  onNavigate(cb: (page: string) => void): () => void
  showMain(page?: string): void
  copyText(text: string): Promise<void>
  /** The icon's panel opened, or asked again while open (`PanelOpening`). */
  onPanelTarget(cb: (opening: PanelOpening) => void): () => void
  /** The desktop bar: which way it unfolds (up, or down when it stands at the top). */
  onBarGrows(cb: (dir: 'up' | 'down') => void): () => void
  /** The main process ended the bar's drag by itself (the helper's release, T1500): the page lets go of its grip. */
  onBarDragOver(cb: () => void): () => void
  dataView(): Promise<DataView>
  /** Something in the data changed (a check of the folder, an edit, another computer's file). */
  onData(cb: () => void): () => void
  /** A day's file and logs; `retry` – the window tries again after a failed read (1.43.0 – the main process notes it in its log). */
  dayData(date: string, retry?: number): Promise<DayData>
  /** The files of several days (the calendar's month), null where a day has none; a day whose file cannot be read now is left out. */
  dayFiles(dates: string[]): Promise<Record<string, RawRecord | null>>
  /** The days from `from` on that have a file (with your queued edits), in order – „Przelicz koszty ×N” (D567); a folder not listed now – an error. */
  dayDatesFrom(from: string): Promise<string[]>
  edit(entries: EditEntry[]): Promise<EditOutcome[]>
  /**
   * Blocks pushed apart (D367), already saved by the window as the one edit `entry` of the day's file (`made` – the file
   * it created, else null): the bar keeps „Przesunięto N bloków · Cofnij” – its „Cofnij” takes that edit back – and the
   * push checks the marker of variants of today.  false (D400: a „Dodaj” of the week, whose one „Cofnij” is the window's):
   * only the marker's trigger, no line of the bar. The bar's line never says how many of the blocks the window hides
   * (D428: that is the window's own line).
   */
  planPushed(day: string, count: number, entry: EditEntry, made: RawRecord | null, line?: boolean): Promise<void>
  /**
   * D1109: what the card „Plan poranny” of `date` holds that is not written yet – the rows with an answer of yours other than „bez zmian” (`ownRows`), and „Pomiń
   * dni” of the days not closed: the bar's „Zatwierdź” (which writes „bez zmian”) waits for the former and leaves out the latter. Null – nothing.
   */
  morningCard(card: { date: string; own: string[]; skipDays: boolean } | null): Promise<void>
  /**
   * „Ułóż pod energię” (D369) applied in the morning plan, already saved by the window as the one edit `entry` of today's
   * file (`made` – the file it created, else null): the bar keeps „Przestawiono: <label> · Cofnij” as after a variant (D313).
   */
  planArranged(day: string, label: string, entry: EditEntry, made: RawRecord | null): Promise<void>
  /** The window's events written to the day's log: the ids of those written, in their order (none – a bridge that does not say, as stubs). */
  logEvents(events: EventIn[]): Promise<string[] | void>
  /** Your answer to a question: a notice the window shows then (T4750 – a phone's own copy kept later by a computer), none – nothing. */
  resolve(id: string, choice: 'mine' | 'theirs'): Promise<string | void>
  /** The events of every day of a month (kinds asked) – e.g. the exceptions of the boundary this month. */
  monthEvents(month: string, kinds: string[]): Promise<unknown[]>
  requestCounters(): Promise<RequestCounters>
  historyList(): Promise<HistoryRecord[]>
  historyVersions(kind: string, id: string): Promise<HistoryVersion[]>
  historyRestore(kind: string, id: string, file: string): Promise<EditOutcome[]>
  /** „Ostatnio usunięte” (N24): what was removed in the last 30 days and is still gone, newest first. */
  historyRemoved(): Promise<RemovedList>
  folderDefault(): Promise<string>
  folderPick(current: string | null): Promise<string | null>
  folderProbe(path: string): Promise<FolderProbe>
  wizardFinish(w: WizardFinish): Promise<{ ok: boolean; error: string | null }>
  pinFolder(): Promise<{ ok: boolean; error: string | null }>
  openSystemSettings(page: SystemSettingsPage): Promise<void>
  openDataFolder(): Promise<void>
  /** A link of a note (D388, T663): opens in the default browser only when it is http or https – the main process checks it again. */
  openLink(url: string): Promise<void>
  setNightInstall(on: boolean): Promise<AppInfo>
  /** A click of the timer (written by the main process; the same click twice does nothing the second time). */
  timer(click: TimerIn): Promise<TimerResult>
  /** Your answer to a question of the timer. */
  answer(id: string, answer: string, value?: number | null): Promise<TimerResult>
  /** Questions this window showed (seen only in the main window in the foreground with presence, D231). */
  seen(ids: string[]): void
  /** A day's closing ritual (D318): its rows by time, what each ✓ changes, the felt cost, how it was closed. */
  ritual(day: string): Promise<RitualView>
  /** An answer to a row of a day's ritual (`value`: an instant, a person, a stretch; `item`: a block of the summary row); `wrote` – the ids of the events it wrote (D1075: „Cofnij” of the bulk „odbył się”). */
  ritualAnswer(day: string, row: string, choice: string, value?: RitualValue, item?: string | null): Promise<TimerResult>
  /** Closing a day: the ritual, or the morning's „Jak zapisano”, „Wolne”, „Nie pamiętam”; `options` – the ritual's „N według planu” (D1097). */
  closeDay(day: string, how: CloseHow, options?: CloseOptions): Promise<CloseResult>
  /** „Cofnij” of a close (D468): the events of that close (`ids` from `closeDay`) undone – the day is not closed again. */
  undoClose(day: string, ids: string[]): Promise<CloseUndone>
  /** D1108: the check-in of the morning plan's „Zatwierdź” – judged on the day as it is now (one there already – `done`, nothing written); `written` for „Cofnij”. */
  checkin(day: string, answers: LoggedPools<[Answer, Answer]>): Promise<CheckinWriteResult>
  /** „Cofnij” of `checkin`: the check-in it wrote taken back; `clickGone` – it cannot be any more (undone, a frozen day). */
  undoCheckin(day: string, ids: string[]): Promise<{ ok: boolean; why: string | null; code?: ResultCode }>
  /** „Odwołaj” / „Zaparkuj” of a group of today's blocks (D528): judged on the day as the bar shows it, as each block's alone. */
  groupLog(day: string, kind: 'cancel' | 'park', ids: string[]): Promise<GroupLogResult>
  /** „Cofnij” of `groupLog` (D529): its events (`ids` from `groupLog`) undone – a block begun since stays. */
  undoGroupLog(day: string, ids: string[]): Promise<GroupLogUndone>
  /** D655 „Potwierdź minione wg planu”: today's blocks assumed before now (`ids`) taken as done by their plan – `written` for „Cofnij”. */
  confirmPast(day: string, ids: string[]): Promise<ConfirmPastResult>
  /** „Cofnij” of `confirmPast` (D655): its facts (`ids` from `confirmPast`) undone – a block changed since stays (`kept`). */
  undoConfirmPast(day: string, ids: string[]): Promise<GroupLogUndone>
  /**
   * D1082: „Przesuń resztę dnia o…” later – the starts of today's blocks `ids` that began by themselves and that only the app ran since taken back
   * (judged on the day as the bar shows it), before the window writes the day's file: `written` for „Cofnij”, `taken` / `skipped` – the blocks whose
   * start went back and those whose start stays.
   */
  restStarts(day: string, ids: string[]): Promise<ConfirmPastResult>
  /** „Cofnij” of `restStarts` (D1082): the starts given again – a block begun since, or one in `keep` (its hours stay as changed since), stays (`kept`). */
  undoRestStarts(day: string, ids: string[], keep: string[]): Promise<GroupLogUndone>
  /**
   * D1113: „Wstałem teraz” – today's wake becomes now, the starts by themselves of the morning go back, its flexible blocks move by as much; judged on the
   * day as it is at the click. `text` – what it did, `undo` – for its one „Cofnij”.
   */
  wokeNow(day: string): Promise<WokeNowResult>
  /** „Cofnij” of `wokeNow`: the wake, the hours and the starts again, whole or not at all; `code: 'clickGone'` – refused for good (you changed the morning since). */
  undoWokeNow(undo: WokeNowUndo): Promise<TimerResult>
  /** D1113 (D488): „Zastosuj” of „Wstałeś później?” – exactly what the card showed, or nothing when the plan is not so any more; `undo` – for its „Cofnij”. */
  lateWake(day: string, shown: LateWakeShown): Promise<LateWakeResult>
  /** „Cofnij” of `lateWake`: the hours, the lengths, the starts and the parks, whole or not at all (`clickGone` as `undoWokeNow`). */
  undoLateWake(undo: LateWakeUndo): Promise<TimerResult>
  /** D1114: the past of a day corrected – the hours of a block gone by, a block put in at hours gone by (done at once), „Nie odbył się”, „Wolne” in a gap. */
  pastChange(day: string, act: PastAct): Promise<PastResult>
  /** „Cofnij” of `pastChange`: the events and the day's file, whole or not at all (`clickGone` as `undoWokeNow`). */
  undoPastChange(undo: PastUndo): Promise<TimerResult>
  /** „Cofnij” of the change of type made by the card after a „zjazd” (D1104): an `undo` of each of its events (`ids` – what `logEvents` answered). */
  undoTypeChange(day: string, ids: string[]): Promise<TimerResult>
  /**
   * „Zastosuj szablon” (D540–D550) in one step of the main process: the facts of the blocks gone by added as done (`asks`, judged on the day
   * as the bar shows it with the entry laid over it) and the edit of the days' files – a day whose entry does not go in keeps no facts.
   */
  applyTemplateDays(entries: EditEntry[], asks: TemplateDoneAsk[]): Promise<TemplateApplyResult>
  /** Whether „Cofnij” of „Zastosuj” may take its facts back, and which blocks stay as they are (changed since). */
  judgeTemplateUndo(asks: Array<{ day: string; written: string[]; pending?: string }>): Promise<TemplateUndoJudged>
  /** „Cofnij” of „Zastosuj” in one step: every day judged first (`kept` as told, else nothing), then the files, then the facts. */
  undoTemplateDays(entries: EditEntry[], asks: TemplateUndoAsk[], kept: Array<{ day: string; blocks: string[] }>): Promise<TemplateUndoResult>
  /** The runs of a day's blocks in the foreground as the bar shows it (with the ends the app's close made) – „coś trwało” of „Zastosuj” (null – not readable now). */
  dayRuns(day: string): Promise<DayRun[] | null>
  /** The days the morning shows to close (D318, spec „Rano aplikacja pokazuje wszystkie niezamknięte dni naraz”). */
  unclosedDays(): Promise<UnclosedDay[]>
  /** The computers of the folder for the settings (A3-13, „Zapomnij komputer”): this one first. */
  computerList(): Promise<ComputerRow[]>
  /** The CSV export of [from, to] (D300, D321): a folder picked in a window of Windows; null – none picked. */
  exportCsv(from: string, to: string): Promise<{ dir: string; files: number } | null>
  /** The backups of the folder, newest first (D321). */
  backups(): Promise<BackupItem[]>
  /** The records of a backup to take back one by one. */
  backupContents(path: string): Promise<BackupRecord[]>
  /** Chosen records of a backup taken back into the folder (each your edit: the history keeps what was). */
  restoreRecords(path: string, rels: string[]): Promise<RestoreOutcome[]>
  /**
   * The whole backup into a new, empty folder picked in a window of Windows; this computer then works in it. `restored`
   * without `ok`: the copy is in `to`, but that folder did not open – this computer stays in its folder (`moveTo(to)`
   * tries again). null – no folder picked.
   */
  restoreWhole(path: string): Promise<{ ok: boolean; restored: boolean; to: string | null; error: string | null } | null>
  /** This computer to the folder the data moved to (the banner's „Przejdź”); not opened – it stays in its folder. */
  moveTo(dir: string): Promise<{ ok: boolean; error: string | null }>
  /** The game (D322): streak, notes, room, cassettes, celebrations due; null – no game yet. */
  game(): Promise<GameScreen | null>
  /** Celebrations shown (or let go) in the main window – never again on this computer. */
  celebrated(keys: string[]): Promise<void>
  /** „Strona B tygodnia” of the week that ended (Monday's morning plan). */
  sideB(): Promise<SideB>
  /** The calibration: period, proposals of the review, felt cost, where the review waits. */
  /** `o.felt` (1.46.0): also `feltCosts` – a count of up to 28 days more once the period is over (only the dialog „Na skali” asks). */
  calibration(o?: { felt?: boolean }): Promise<CalibrationScreen>
  /** The statistics of the frozen days of a period (D358): energy, estimates, requests by person, boundaries. */
  stats(period: StatsPeriod): Promise<StatsResult>
  /** „Długość z historii” (N6, D625): the minutes the blocks finished in the last 90 days before today ran, by subcategory. */
  durationHistory(): Promise<DurationHistory>
  /** The blocks of all days with files, past and coming, for the global search (Ctrl K); read when the palette opens. */
  searchDays(): Promise<SearchCorpus>
  /** The blocks you added by hand before (D1120), read once when the field of a new block opens. */
  pastBlocks(): Promise<PastBlock[]>
  /** The tasks a new one can take its subcategory and estimate from (D1121) – for the bar and the window „Do Skrzynki”. */
  pastTasks(): Promise<PastTask[]>
  /** Only the phone (T4190; a computer has none): the older days whose logs are not on it. */
  oldLogs?(): Promise<OldLogs>
  /** Only the phone: those logs fetched now (the user's „Pobierz”); the state once done. */
  fetchOldLogs?(): Promise<OldLogs>
  /** Only the phone: their state as it changes (the fetch's start, each day, its end). */
  onOldLogs?(cb: (s: OldLogs) => void): () => void
  /**
   * The week of a date (D356, „Tydzień”): its seven days from Monday on one axis – each with its type, blocks (the plan;
   * days gone by – as it was), boundary and regeneration against the minimum; only a view.
   */
  weekView(date: string): Promise<WeekView>
  /**
   * Days on one axis as the week counts them (D417 „3 dni” – `threeDays`, D418 „Agenda” – `agendaDates`): 1 to
   * `DAYS_VIEW_MAX` dates, in their order; each with its blocks (`movable` – may be dragged, D417), the curve of its energy
   * (`energy: false` – none counted: „Agenda”, T954) and its work against the budget. Another list is refused (an error).
   */
  daysView(dates: string[], opts?: { energy?: boolean }): Promise<DaysView>
  /**
   * The month shown in „Kalendarz” ('RRRR-MM', D418): each of its days with its blocks, its load (`monthDayOf`, D429) and the energy
   * of its weakest pool – `MonthDay.energy`, the summary `DayEnergy` of its curve (N21, T2600–T2602, T2607); the curve itself never
   * leaves the main process. The cell with the all-day events – `monthCell`.
   */
  monthView(month: string): Promise<MonthView>
  /** A month's goals ('RRRR-MM', D356): as rd.json holds them, the month before's, the progress „x z y” so far. */
  goals(month: string): Promise<GoalsView>
  /**
   * A change of a month's goals (D356): a whole number per area in its range (`goalRange`), null – no goal; `skipped` – the
   * morning's step „Cele na <miesiąc>” skipped. Fields of rd.json through the queue, as `edit`; a value out of range is
   * refused (an error with why).
   */
  setGoals(month: string, patch: GoalsPatch): Promise<EditOutcome[]>
  /** The window of sound: a tone to play (5 min, 0 min). */
  onSound(cb: (s: { kind: 'five' | 'zero'; volume: number }) => void): () => void
  /**
   * „Wczytaj PDF zjazdów” (D357): a PDF picked in a window of Windows read into a preview – nothing is saved; null – no
   * file picked.
   */
  zjazdyRead(): Promise<ZjazdyRead | null>
  /** The days of the preview, as you corrected them, saved into their files – only days to come (D357). */
  zjazdySave(days: ZjazdDay[]): Promise<ZjazdSaveResult>
  /**
   * „Cofnij” of one save of the import (its toast, with that save's `undo`): every day to come back as before that save
   * (an import it replaced too) – only a day whose file still stands as the save left it (else `changed`); one edit of
   * the queue.
   */
  zjazdyUndo(undo: ZjazdUndoDay[]): Promise<ZjazdSaveResult>
  /**
   * A new series from a block of a day (D381, the field „Powtarzaj”, D401: a block of yours, flexible or fixed – not a
   * session, a lecture, a class of a „zjazd”, a block of requests): the series' record and the day's file as one edit. The
   * block becomes the first occurrence when the rule falls on its day; a day gone by keeps it – the series starts today.
   */
  seriesCreate(input: SeriesCreate): Promise<SeriesResult>
  /** A change of a series by its scope (the dialog „Tylko to · To i następne · Cała seria”; the list: `all`). */
  seriesChange(target: SeriesTarget, scope: SeriesScope, patch: SeriesPatch): Promise<SeriesResult>
  /** A removal by its scope; „To i następne” and „Cała seria” also take the occurrences changed on their days from today on. */
  seriesRemove(target: SeriesTarget, scope: SeriesScope): Promise<SeriesResult>
  /** The series ends on `last` (at least yesterday; today's occurrence stays when it has begun). */
  seriesEnd(seriesId: string, last: string): Promise<SeriesResult>
  /** The morning's answer about an occurrence on a special day (D382): `keep` – „zostaw”, else „odwołaj”. */
  seriesAnswer(date: string, blockId: string, keep: boolean): Promise<SeriesResult>
  /** „Cofnij” of one change of a series: each file back as before it, only while it stands as the change left it. */
  seriesUndo(undo: SeriesUndoFile[]): Promise<SeriesResult>
  /**
   * The path of a file dropped from Explorer (Electron's `webUtils.getPathForFile` – `File.path` is gone); '' – not a file
   * of the disk (a picture dragged from a page).
   */
  pathForFile(file: File): string
  /**
   * Files dropped on a block (D410): copied into the data folder – no records yet (T839); `attachCommit` writes them in the
   * turn of the window's edits (a block removed meanwhile gets them removed).
   */
  attachFiles(owner: AttachmentOwner, paths: string[]): Promise<AttachPrepared>
  /** „Dołącz plik…”: the main process asks for the files (its own dialog) and copies them; none chosen – none. */
  attachPick(owner: AttachmentOwner): Promise<AttachPrepared>
  /** The records of copies made (`attachFiles`, `attachPick`, `attachCopy`) – one edit (`AttachResult`). */
  attachCommit(ids: string[]): Promise<AttachResult>
  /**
   * Copies of the attachments `ids` for the block `owner` (D513: a block copied by Ctrl + drag): new files of their own in the data
   * folder, no records yet – `attachCommit` writes them in the window's turn.
   */
  attachCopy(owner: AttachmentOwner, ids: string[]): Promise<AttachPrepared>
  /** A link added (D410): written at once; the page's title and icon follow on their own (the view changes). */
  addLink(owner: AttachmentOwner, url: string): Promise<AddLinkResult>
  /** An attachment opened by its id – the main process takes its path or address from the record (`AttachmentOpen`). */
  openAttachment(id: string): Promise<AttachmentOpen>
  /** „Otwórz wszystko (N)”: one after another by the same rules. */
  openAttachments(ids: string[]): Promise<AttachmentOpen[]>
  /** „Pokaż w folderze” of a file attachment. */
  showAttachment(id: string): Promise<AttachmentOpen>
  /** The quick capture (D385): a task of your own with this title into „Skrzynka” (the window „Do Skrzynki”) – or a request, „Imię: treść” (D1122; `asRequest` – the field was opened as one). */
  quickAdd(title: string, like?: TaskLike, asRequest?: boolean, extra?: QuickExtra): Promise<QuickAddResult>
  /** A pasted list (N11, D605): each line as the quick capture takes a title, at most 50, in one edit; its „Cofnij” is `quickUndo(batch)`. */
  quickAddMany(lines: string[], asRequest?: boolean): Promise<QuickAddManyResult>
  /** The people „Imię: …” of the quick capture may name (D1122). */
  quickPeople(): Promise<QuickPeople>
  /** „Cofnij” of a pasted list saved by `quickAddMany` (D606): its sprawy and blocks taken away – except what changed since. */
  quickUndo(batch: string): Promise<QuickUndoResult>
  /** The window „Do Skrzynki” closes (Esc, after Enter saved). */
  quickClose(): void
  /** The window „Do Skrzynki” needs `extra` CSS px over its usual height (the people's buttons, D1122). */
  quickGrow(extra: number): void
  /** The logical day by the main process's clock – the one the quick capture saves with; the preview of its words counts from it (D454). */
  quickToday(): Promise<QuickClock>
  /** The subcategories „#…” of the quick capture may name, in the order of the tree of „Kategorie” (D600) – the preview names the one chosen. */
  quickCategories(): Promise<QuickCategory[]>
  /** The window „Do Skrzynki” was shown by the shortcut: its field takes the keys. `asRequest` – by „+ Prośba do kolejki” of the desktop bar (D1122). */
  onQuickShown(cb: (asRequest?: boolean) => void): () => void
  /** The global shortcut of the quick capture on this computer, for the settings (D402: „Skrót zajęty przez inny program”). */
  quickShortcut(): Promise<QuickShortcut>
  onQuickShortcut(cb: (s: QuickShortcut) => void): () => void
  /** The global shortcuts of the bar's buttons on this computer (D1116), for the settings. */
  barShortcuts(): Promise<BarShortcuts>
  onBarShortcuts(cb: (s: BarShortcuts) => void): () => void
  /** What a day's evening ritual says about „Sprawy” (D383, D384, D402): back from „Dziś”, „Zadanie zrobione?”, Sunday's „Kiedyś / Może”. */
  casesRitual(day: string): Promise<CasesRitual>
  /** The days' files and their blocks gone before they began (T760) – „zaplanowane” of „Sprawy” (at most 62 days). */
  caseDays(dates: string[]): Promise<CaseDays>
}
