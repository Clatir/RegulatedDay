// adapted from FI src/main/index.ts @ de81f2b
/**
 * The main process: loaded by start.ts once the identity of this run is fixed. It owns the windows (main, icon panel,
 * desktop bar), the tray icon, the helper, updates, the life marker and, from E1 on, the timer and the
 * deadlines (spec „Baza kodu i technika”: the timer, the deadlines and the widget's writes belong to the main process).
 */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, readFileSync } from 'node:fs'
import { rename } from 'node:fs/promises'
import { hostname, release } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { BrowserWindow, Menu, app, clipboard, crashReporter, dialog, ipcMain, net, powerMonitor, powerSaveBlocker, protocol, screen, session, shell, utilityProcess, type IpcMainInvokeEvent, type MenuItemConstructorOptions } from 'electron'
import {
  CH,
  type AppInfo,
  type BarLayout,
  type BarScreens,
  type QuickAddManyResult,
  type QuickAddResult,
  type SystemSettingsPage,
  type BarActionId,
  type UpdateAction,
  type ViewKind,
  type WidgetAction,
  type WizardFinish
} from '@shared/api'
import type { BarSpot, MachinePrefs } from '@shared/machine'
import { quickListSavedText } from '@shared/quickList'
import { likeFrom } from '@shared/similar'
import { iconTip } from '@shared/barKeyAct'
import { quitNotice } from '@shared/sync/syncLines'
import { peerVersionsOf } from '@shared/nightInstall'
import { BAR_SPOTS, patchMachinePrefs } from '@shared/machine'
import { displayAt, type DisplayInfo, type Rect } from '@shared/bounds'
import { barRect, barWidth, draggedBounds, dragHolds, panelDisplay, panelRect, placementAfterDrag, spotPlacement } from '@shared/placement'
import { urlFromArgv, type PanelTarget } from '@shared/protocol'
import { notesDue, notesSeenAt, versionNotes } from '@shared/changelogNotes'
import { systemSettingsUrl } from '@shared/systemSettings'
import { safeLinkUrl } from '@shared/noteLink'
import { fetchPageMeta, type Fetcher } from './data/linkFetch'
import { ATTACHMENT_SCHEME } from '@shared/model/attachment'
import type { UpdateView } from '@shared/updateView'
import { BAR_NOTE_FAILED, BAR_NOTE_HELPER, type WidgetView } from '@shared/widget'
import { identity } from './identity'
import { flushLog, initLog, log } from './log'
import { ConfigStore, computerId, presenceWindowsId, renewComputerId, windowsMachineId } from './config'
import { Autostart, HIDDEN_ARG } from './autostart'
import { AppTray, trayMenuItems } from './tray'
import { displays, primaryDisplay } from './displays'
import { createMainWindow, revealMainWindow } from './windows/mainWindow'
import { DesktopBar, barBackWithMain, barCloseOf, barFromPanel, barHiddenAgain, barWant, unclosesBar } from './windows/desktopBar'
import { IconPanel, panelCloseOf } from './windows/iconPanel'
import { QUICK_RETRY_MS, QuickWindow, shortcutOf, touchesShortcut } from './windows/quickWindow'
import { BarKeys, NO_BAR_KEYS, touchesBarKeys } from './barKeys'
import { onThemeUpdated, setThemeSource, themeNow } from './windows/windowTheme'
import { windowBackground } from '@shared/theme'
import { HelperClient, type HelperMessage } from './helper/client'
import { helperProgram } from './helper/program'
import { notify } from './notify'
import { runStartup, type Banner, type StartupResult } from './update/startup'
import { cleanUpdateFolders, emptyPlanAtStart, fsDeps, manifestOf, planBlocking, writeLaunched, writePlan } from './update/files'
import { UpdateController } from './update/controller'
import { QUIT_DATA_CLOSE_MS, closedByInstaller } from './installerClose'
import { guardMode, ownerGuardExe, startDetached } from './update/install'
import { LifeKeeper, judge } from './crash/lifeMarker'
import { sessionAtStart } from './crash/session'
import { readVersions, recordRun, releaseCrash } from './crash/versions'
import { NightInstaller } from './update/night'
import { marketDay } from '@shared/calendar/holidays'
import { type DataService } from './data/service'
import { DataHub } from './data/hub'
import { DATA_CHANNELS, dataApi } from './data/dataApi'
import { PowerKeeper } from './power'
import { OneDriveWatch } from './onedrive'
import { morningCardIpc, planArrangedIpc, planPushedIpc, toneOnChange, WidgetEngine } from './widget'
import { SoundWindow } from './windows/soundWindow'
import { afterOutsideClose } from './windows/outsideClose'
import { WorkerHost, type WorkerChild } from './worker/host'
import { readZjazdyPdf, zjazdyLogLine } from './import/zjazdy'

// Crash dumps of every process stay on this computer (no upload); only the main process's („browser”) count as a crash.
crashReporter.start({ uploadToServer: false, submitURL: '', compress: false })

const APP_TITLE = identity.name
const userData = app.getPath('userData')
const updateDir = join(userData, 'update')
const helperDir = app.isPackaged ? join(process.resourcesPath, 'helper') : join(app.getAppPath(), 'build', 'helper')
const config = new ConfigStore(userData, Number(process.env.RD_CONFIG_WRITE_DELAY_MS) || 0)
// Images of attachments in the window (T837): a scheme of its own, before the app is ready (Electron's rule).
protocol.registerSchemesAsPrivileged([{ scheme: ATTACHMENT_SCHEME, privileges: { standard: true, secure: true, stream: true } }])
/** An unreadable config.json is read again this often (held by an antivirus or a backup at the start with Windows). */
const CONFIG_RETRY_MS = 10_000
const preload = join(__dirname, '../preload/index.js')
const runId = randomBytes(8).toString('hex')
const life = new LifeKeeper(userData)

let mainWindow: BrowserWindow | null = null
let bar: DesktopBar | null = null
let panel: IconPanel | null = null
let tray: AppTray | null = null
let sound: SoundWindow | null = null
/** „Do Skrzynki” (D385): on top only on your shortcut. */
let quick: QuickWindow | null = null
/** The retry of a shortcut another program holds (T759, T767): stopped at the quit. */
let quickRetry: ReturnType<typeof setInterval> | null = null
/** The global shortcuts of the bar's buttons (D1116). */
let barKeys: BarKeys | null = null
let helper: HelperClient | null = null
let autostart: Autostart | null = null
let updates: UpdateController | null = null
let thisComputer = ''
/** Windows' own id of this computer (its presence names it, A3-05). */
let thisWindowsId: string | null = null
/**
 * The data folder at work: the one the wizard chose on this computer (config.json), or RD_DATA_DIR (tests and the
 * developer's version), which wins.
 */
let hub: DataHub | null = null
let dataClosing = false
/** The version that ran on this computer before this start (read before it is overwritten): a backup after an update. */
let lastRunVersion: string | null = null
const data = (): DataService | null => hub?.service ?? null
/** The block of sleep: the helper holds the system, the app the screen (T290, T301). */
const power = new PowerKeeper({
  request: (cmd, args, timeoutMs) => (helper ? helper.request(cmd, args, timeoutMs) : Promise.reject(new Error('pomocnik nie działa'))),
  blocker: { start: (type) => powerSaveBlocker.start(type), stop: (id) => powerSaveBlocker.stop(id) },
  log: (level, msg) => log(level, msg)
})
/** OneDrive in this session (the helper), for the folder's decisions of who leads. */
const oneDrive = new OneDriveWatch({
  ask: async () => {
    if (!helper?.running) throw new Error('pomocnik nie działa')
    return (await helper.request('oneDrive', {}, 5000)).running === true
  },
  inOneDrive: () => {
    const dir = dataFolderNow()
    return !!dir && DataHub.inOneDrive(dir)
  },
  // Every 10 s while the folder's computer is unsettled (a start, a wake), else every 5 min (spec, A3-14).
  unsettled: () => {
    const f = hub?.service?.folder
    return !!f && !f.settle.settled(f.clock.now())
  },
  log: (level, msg) => log(level, msg)
})
let quitting = false
/** When this quit began (quitApp or before-quit): an installer's marker after it belongs to this quit (E4a.13). */
let quitStartedAt: number | null = null
/**
 * Something outside closed a hidden window of a running app (an installer's or your taskkill, E4a.13). A quitting app's
 * windows close without telling it (their handlers let the close through) – then only the installer's marker after
 * quitStartedAt tells (closedByInstaller): this exit installs nothing and its record says „installer”.
 */
let closedFromOutside = false
/** Windows ends the session (logoff, shutdown): never an installer now (spec), the record of closing written at once. */
let sessionEnding = false
/** A session that was only asked to end and still runs after this was cancelled (Windows ends one within seconds). */
const SESSION_RESUME_MS = 60_000
let sessionResume: ReturnType<typeof setTimeout> | null = null
/** The bar's content height now (CSS px), whether something in it is unfolded, and its height folded. */
let barLayoutNow: BarLayout = { height: 64, unfolded: false }
let barFoldedHeight = 64
/** Why the desktop bar is hidden although it is on (the settings and the panel say it) – changed only by `setBarProblem`. */
let barProblem: 'helper' | 'failed' | null = null
/**
 * The bar hidden by its „×” (D559): until „Pasek pulpitu” in the icon's menu, the panel's „pokaż”, the bar switched on or its place
 * chosen in the settings (D564 P16), the main window going (D560) or the next start.
 */
let barClosed = false

const prefs = (): MachinePrefs => config.get().prefs

function loadView(win: BrowserWindow): Promise<void> {
  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) win.webContents.setZoomFactor(prefs().zoom)
  })
  const devUrl = process.env.ELECTRON_RENDERER_URL
  return devUrl ? win.loadURL(devUrl) : win.loadFile(join(__dirname, '../renderer/index.html'))
}

const appWindows = (): Electron.WebContents[] =>
  [mainWindow?.isDestroyed() ? null : mainWindow?.webContents, bar?.webContents, panel?.webContents, quick?.webContents].filter((w): w is Electron.WebContents => !!w && !w.isDestroyed())

function broadcast(channel: string, payload: unknown): void {
  for (const w of appWindows()) w.send(channel, payload)
}

/**
 * The mode changed (the choice or the system's, D1034): the ground of the main window, the icon's panel and „Do Skrzynki”. The
 * desktop bar keeps the ground it was made with – only `DesktopBar.apply` changes its window (D229); its page paints over it.
 */
function recolorWindows(): void {
  const theme = themeNow()
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBackgroundColor(windowBackground('main', theme))
  panel?.recolor(theme)
  quick?.recolor(theme)
}

function viewOf(sender: Electron.WebContents): ViewKind {
  if (bar && sender === bar.webContents) return 'bar'
  if (panel && sender === panel.webContents) return 'panel'
  if (quick && sender === quick.webContents) return 'quick'
  return 'main'
}

// ------------------------------------------------------------------ the widget

/** The notification state of Windows from the helper (`accepts`, `busy`…); null – no helper or no answer. */
async function notificationStateNow(): Promise<string | null> {
  const s = helper?.running ? await helper.request('notificationState', {}, 3000).catch(() => null) : null
  return typeof s?.state === 'string' ? s.state : null
}

/**
 * The widget's engine (E4b): the engine's view once a data folder is open (one neutral line while none is, D327), the
 * bar's clicks as actions of the timer, the notifications of the leader.
 */
const widget = new WidgetEngine({
  folder: () => hub?.service?.folder ?? null,
  folderStatus: () => (hub?.status === 'opening' ? 'opening' : hub?.status === 'failed' ? 'failed' : 'none'),
  timer: (click) => (hub ? hub.timer(click) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', confirm: null })),
  edit: (entries) => (hub ? hub.edit(entries) : Promise.reject(new Error('folder danych nie jest otwarty'))),
  cost: (c) => (hub ? hub.barCost(c) : Promise.resolve({ ok: false as const, why: 'folder danych nie jest otwarty' })),
  felt: (c) => (hub ? hub.barFelt(c) : Promise.resolve({ ok: false as const, why: 'folder danych nie jest otwarty' })),
  // D1067: the bar's „Jak minął dzień?” – the answer as the ritual's card writes it (`day.felt`), then its close (`ritual`).
  closeDayFelt: (day, feel, o) => (hub ? hub.closeWithFelt(day, feel, o) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', written: [] })),
  undoCloseDay: (day, ids) => (hub ? hub.undoClose(day, ids) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty' })),
  // D1069: „jak zwykle” of „Jak się czujesz?” and its „Cofnij” – through the hub, so the windows hear the check-in at once.
  checkin: (day) => (hub ? hub.barCheckin(day) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', written: [] })),
  undoCheckin: (day, ids) => (hub ? hub.undoBarCheckin(day, ids) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty' })),
  // D1109: „Zatwierdź” of the morning plan – the hub's, so the windows hear every write at once.
  morning: () => hub?.morning ?? null,
  // D1113: „Wstałem teraz” of „⋯” and the „Cofnij” of its line.
  wokeNow: (day) => (hub ? hub.wokeNow(day) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', confirm: null, text: '', undo: null })),
  undoWokeNow: (undo) => (hub ? hub.undoWokeNow(undo) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', confirm: null })),
  // D1115: „Przesuń resztę o N min” of „Nachodzi na „X”” and the „Cofnij” of its line.
  shiftRest: (day, shown) => (hub ? hub.shiftRest(day, shown) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty' })),
  undoShiftRest: (undo) => (hub ? hub.undoShiftRest(undo) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', confirm: null })),
  answer: (id, a, value) => (hub ? hub.answer(id, a, value) : Promise.resolve({ ok: false, why: 'folder danych nie jest otwarty', confirm: null })),
  check: () => void hub?.service?.tick(),
  seen: (ids, how) => hub?.seen(ids, how) ?? Promise.resolve(0),
  clickedApp: () => hub?.clickedApp(),
  modePrefs: () => ({ sessionMode: prefs().sessionMode, classMode: prefs().classMode }),
  notices: () => prefs().notices,
  notify: (n, onFailed) => notify(n, log, onFailed),
  notificationState: async () => (await notificationStateNow()) ?? 'unknown',
  present: () => powerMonitor.getSystemIdleTime() < 120 && powerMonitor.getSystemIdleState(120) !== 'locked',
  showMain: (page) => showMainWindow(page),
  emit: (view) => showWidget(view),
  log,
  batterySaver: () => batterySaverOn && inOneDriveNow(),
  backup: () => hub?.service?.backup ?? null,
  quickAdd: (title, like, asRequest) => quickAdd(title, like, asRequest),
  quickUndo: (batch) => (hub ? hub.quickUndo(batch) : Promise.resolve({ ok: false, error: 'Aplikacja jeszcze się uruchamia – nic nie cofnięto.', undone: 0, kept: 0 })),
  // „+ Do Skrzynki” of the desktop bar (D564 P15): the bar takes no keys (D229) – the window „Do Skrzynki”, as by its shortcut.
  openQuick: () => quick?.openFromBar(),
  quickAsRequest: () => quick?.openAsRequest()
})

/** The quick capture (D385): a task into „Skrzynka” – the window „Do Skrzynki” and the bar's field. */
function quickAdd(title: unknown, like?: unknown, asRequest?: unknown): Promise<QuickAddResult> {
  return hub ? hub.quickAdd(title, { like: likeFrom(like), asRequest: asRequest === true }) : Promise.resolve({ ok: false, error: 'Aplikacja jeszcze się uruchamia – nic nie zapisano.', id: null, title: null })
}

function widgetView(): WidgetView {
  const view = widget.current()
  const barNote = !prefs().desktopBar || barClosed || view.hidden ? null : barProblem === 'failed' ? BAR_NOTE_FAILED : barProblem === 'helper' ? BAR_NOTE_HELPER : null
  // Hidden by its „×” only while it is on: switched off, the settings and the panel say „wyłączony” (D564 P16).
  return { ...view, barNote, barClosed: barClosed && prefs().desktopBar }
}

/** Why the bar is hidden although it is on, changed: the windows hear it at once (its note, D270). */
function setBarProblem(problem: 'helper' | 'failed' | null): void {
  if (barProblem === problem) return
  barProblem = problem
  broadcast(CH.onWidget, widgetView())
}

/**
 * The battery saver on a battery (spec „Oszczędzanie baterii może wstrzymać OneDrive”): asked of the helper every 5 min –
 * into this computer's presence too (its power) – and shown only for a data folder in OneDrive.
 */
let batterySaverOn = false
async function refreshPower(): Promise<void> {
  const caps = helper?.running ? await helper.request('powerState', {}, 3000).catch(() => null) : null
  const battery = typeof caps?.onMains === 'boolean' ? !caps.onMains : powerMonitor.isOnBatteryPower()
  batterySaverOn = battery && caps?.batterySaver === true
  hub?.service?.folder.presence.update({ power: { source: battery ? 'battery' : 'ac', saver: caps?.batterySaver === true } })
}
const inOneDriveNow = () => {
  const dir = dataFolderNow()
  return !!dir && DataHub.inOneDrive(dir)
}
setInterval(() => void refreshPower(), 5 * 60_000).unref?.()

/** The block and the step of the warning last shown (a tone plays when the step of the same block turns to 5 or 0 min). */
let lastWarn: { block: string; warn: string } | null = null

function showWidget(view: WidgetView): void {
  // D1116: what a global shortcut did – in the tooltip while the desktop bar is not on the screen.
  tray?.set({ color: view.iconColor, dot: view.dot, drop: view.drop }, iconTip(view, !!bar?.isVisible))
  broadcast(CH.onWidget, widgetView())
  layoutBar()
  const tone = toneOnChange(lastWarn, view)
  lastWarn = tone.next
  // One computer plays (A8-04): the one with the latest presence among those awake, never the recording one.
  const folder = hub?.service?.folder
  if (tone.play && prefs().sound && (!folder || folder.soundHere(view.recorders))) sound?.play(tone.play, prefs().soundVolume)
  // The open icon's panel shows the questions: they count as seen (spec D231).
  if (panel?.isOpen) {
    const ids = widget.shownQuestions()
    if (ids.length) void hub?.seen(ids, 'panel').catch(() => undefined)
  }
  sightNotification()
}

/** The line of a notification clicked, waiting to be shown by the bar (its sighting). */
let notificationSighting: { line: string; until: number } | null = null

function sightNotification(): void {
  const n = notificationSighting
  if (!n) return
  if (Date.now() > n.until) {
    notificationSighting = null
    return
  }
  const ids = hub?.service ? widget.notificationSighting(n.line) : []
  if (!ids.length) return
  notificationSighting = null
  void hub?.seen(ids, 'notification').catch(() => undefined)
}

/** A window on full screen covers the bar's monitor (the helper's event): a bar „na wierzchu” hides over it (D291). */
let fullscreenNow = false
/** The desktop bar is „na wierzchu” now. */
let barTop = false

/**
 * The desktop bar being dragged by its handle (D303): the cursor and the bar where the drag began (and the monitors then),
 * whether it moved, and the last word of the bar's view on the monotonic clock – a drag whose end never came holds the
 * layout at most `DRAG_HOLD_MS` (`dragHolds`, A4-12). Begun by a move (`byMove`, T1500) the page never heard the press:
 * the helper watches the button and says its release (`mouse.watch`) – the drag then holds as long as the button does;
 * without the helper only the page's release ends it (the bar follows the cursor back under it).
 */
interface BarDrag {
  id: number
  cursor: { x: number; y: number }
  bounds: Rect
  areas: DisplayInfo[]
  moved: boolean
  last: number
  moves: number
  byMove: boolean
  watched: boolean
  to: { x: number; y: number } | null
  at: Rect | null
}
let barDrag: BarDrag | null = null
let barDragCount = 0
/**
 * The main process's own frame of a drag (T1500): the bar follows the cursor without waiting for its view – a press
 * Windows never handed the page leaves the window without the cursor's capture, so the view hears the cursor only while
 * it is over the bar.
 */
let barDragFrame: ReturnType<typeof setInterval> | null = null
const BAR_DRAG_FRAME_MS = 16

/** The drag is over: the bar no longer follows the cursor, the helper no longer watches the button. */
function dropBarDrag(): void {
  if (barDrag?.watched) helper?.send('mouse.unwatch')
  barDrag = null
  if (barDragFrame) clearInterval(barDragFrame)
  barDragFrame = null
}

/** The bar where the cursor's way puts it now (past 4 px: a click on the handle moves nothing); a cursor that stood still changes nothing. */
function followBarDrag(drag: BarDrag): void {
  const to = screen.getCursorScreenPoint()
  if (drag.to && drag.to.x === to.x && drag.to.y === to.y) return
  drag.to = to
  drag.moved ||= Math.hypot(to.x - drag.cursor.x, to.y - drag.cursor.y) >= 4
  if (!drag.moved) return
  drag.at = draggedBounds(drag.bounds, drag.cursor, to, drag.areas)
  bar?.apply({ bounds: drag.at })
}

/** A frame of the drag: the bar after the cursor; a drag gone silent ends (see `BarDrag`). */
function barDragFrameTick(): void {
  const drag = barDrag
  if (!drag || !bar?.alive) return dropBarDrag()
  // The helper gone mid-drag: its release will not come – from now on the drag holds as long as the page speaks.
  if (drag.watched && !helper?.running) {
    drag.watched = false
    drag.last = performance.now()
  }
  if (!drag.watched && !dragHolds(drag.last, performance.now())) {
    log('info', 'pasek: przeciąganie bez wieści od paska – wraca na swoje miejsce')
    dropBarDrag()
    tellBarDragOver()
    return layoutBar()
  }
  followBarDrag(drag)
}

/** The drag ended without the page's word (the helper's release, no word for long): the page lets go of its grip too. */
function tellBarDragOver(): void {
  bar?.webContents?.send(CH.onBarDragOver)
}

/** Let go („up”, „cancel”, „lost” from the view, the helper's release): the bar stays at the cursor of this moment, its place saved. */
function endBarDrag(why: string, fromPage = true): void {
  const drag = barDrag
  if (!drag || !bar?.alive) return
  followBarDrag(drag)
  dropBarDrag()
  if (!fromPage) tellBarDragOver()
  const to = drag.to ?? screen.getCursorScreenPoint()
  const at = drag.at
  log('info', `pasek: puszczony (${why}) po ${drag.moves} ruchach, kursor ${to.x},${to.y}${at ? ` – pasek ${at.x},${at.y}` : ' – bez przesunięcia'}`)
  if (at) void setPrefs({ barPlacement: placementAfterDrag(at, displays(), barFolded(), barGrowsUp) })
  else layoutBar()
}
/** The desktop bar unfolds upwards where it stands now (its folded part is then the bottom of the window). */
let barGrowsUp = true

/** The folded desktop bar's height at the interface's scale (DIP). */
const barFolded = (): number => Math.ceil(barFoldedHeight * prefs().zoom)

/** The monitors and the desktop bar on them (D304: the settings' mock-up). */
function barScreens(): BarScreens {
  const all = displays()
  const primary = primaryDisplay()
  const r = barRect(prefs().barPlacement, all, primary, prefs().zoom, barFolded())
  return { displays: all.map((d) => ({ id: d.id, label: d.label, bounds: d.bounds, workArea: d.workArea, primary: d.id === primary.id })), bar: { bounds: r.bounds, display: r.display.id, spot: r.spot } }
}

/** The main window is in front (focused and shown): it has the same bar at its top. */
const mainInFront = (): boolean => !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized() && mainWindow.isFocused()

/**
 * The settings and the widget want the desktop bar shown now; „na wierzchu” it hides over a full screen and while the
 * main window is in front (D291, D302).
 */
const barWanted = (): boolean => prefs().desktopBar && !barClosed && !widgetView().hidden && !(prefs().onTop !== 'off' && (fullscreenNow || mainInFront()))

/**
 * The desktop bar as the settings, the widget and the helper allow: laid under the windows before it shows – or, with
 * „Zawsze na wierzchu” chosen on this computer (D291), above them, still without activation, hidden over a full screen.
 */
function layoutBar(): void {
  // Destroyed at the quit: the helper's last status and events come after the windows. Dragged now: it follows the cursor.
  if (!bar?.alive) return
  if (barDrag && dragHolds(barDrag.last, performance.now())) return
  dropBarDrag()
  // „Na wierzchu”: the helper watches the bar's monitor for a full screen (and says it at once); else nothing to watch.
  if (prefs().onTop !== 'off') helper?.send('fullscreen.watch', { hwnd: bar.hwnd })
  else {
    helper?.send('fullscreen.unwatch')
    fullscreenNow = false
  }
  if (!barWanted()) {
    setBarProblem(null)
    bar.apply({ visible: false })
    helper?.send('bar.unwatch')
    return
  }
  const primary = primaryDisplay()
  const zoom = prefs().zoom
  const r = barRect(prefs().barPlacement, displays(), primary, zoom, barFolded(), Math.ceil(barLayoutNow.height * zoom))
  barGrowsUp = r.growsUp
  const onTop = prefs().onTop !== 'off'
  // Off again: hidden first – dropping „topmost” would leave it above the windows until the helper lays it under them.
  if (!onTop && barTop) bar.apply({ visible: false })
  barTop = onTop
  bar.apply({ bounds: r.bounds, contentProtection: prefs().hideFromCapture, onTop })
  bar.webContents?.send('rd:barGrows', r.growsUp ? 'up' : 'down')
  if (onTop) {
    // Above the windows: nothing to lay under them, no confirmation needed.
    setBarProblem(null)
    helper?.send('bar.unwatch')
    bar.apply({ visible: true })
    return
  }
  if (!helper?.running) {
    setBarProblem('helper')
    bar.apply({ visible: false })
    return
  }
  helper.send('bar.watch', { hwnd: bar.hwnd })
}

/** A window on full screen over the bar's monitor or not (the helper watches it for a bar „na wierzchu”, D291). */
function onFullscreen(full: boolean): void {
  if (fullscreenNow === full) return
  fullscreenNow = full
  if (prefs().onTop !== 'off') layoutBar()
}

let lastBarState = ''
const helperKindsLogged = new Set<string>(['hello'])
function onHelperEvent(m: HelperMessage): void {
  if (m.type === 'bar') {
    if (m.state !== lastBarState) log('info', `pasek pulpitu: ${String(m.state)}${m.detail ? ` (${String(m.detail)})` : ''}`)
    lastBarState = String(m.state)
    // Its note follows the helper's word (`setBarProblem` tells the windows when it changes).
    if (m.state === 'confirmed') {
      setBarProblem(null)
      // A confirmation of a watch sent just before the bar was switched off or hidden: it stays hidden.
      if (barWanted()) bar?.apply({ visible: true })
    } else if (m.state === 'failed') {
      setBarProblem('failed')
      bar?.apply({ visible: false })
    }
  } else if (m.type === 'foreground') {
    const hwnd = String(m.hwnd ?? '')
    panel?.foreground(hwnd, m.shell === true)
  } else if (m.type === 'fullscreen') {
    // Over the bar's monitor: a full screen entered or left (also in place – a film in a browser – or on another monitor).
    log('info', `monitor paska: ${m.fullscreen === true ? 'pełny ekran' : 'bez pełnego ekranu'}`)
    onFullscreen(m.fullscreen === true)
  } else if (m.type === 'mouse') {
    // The left button let go during a drag the bar's page may not hear the end of (T1500).
    if (m.event === 'up' && barDrag?.watched && m.drag === barDrag.id) endBarDrag('pomocnik', false)
  } else if (m.type === 'shell') {
    log('info', 'Eksplorator uruchomiony ponownie – ikona ustawiona jeszcze raz')
    tray?.refresh()
    layoutBar()
  } else if (m.type === 'power') {
    // The helper answers every request of power (each check of the folder) with its state: only the system's own events.
    if (m.event !== 'requests') log('info', `zasilanie: ${String(m.event)}${m.value !== undefined ? ` = ${String(m.value)}` : ''}`)
  } else if (m.type === 'session' || m.type === 'display') {
    log('info', `${m.type === 'session' ? 'sesja' : 'ekrany'}: ${String(m.event ?? 'zmiana')}`)
  } else {
    // Another message of the helper: once per kind (the log never fills with a repeated one).
    const kind = String(m.type)
    if (!helperKindsLogged.has(kind)) {
      helperKindsLogged.add(kind)
      log('info', `pomocnik: ${JSON.stringify(m).slice(0, 300)}`)
    }
  }
}

/** The data folder of this computer: RD_DATA_DIR (tests, the developer), else the wizard's choice; none – the wizard. */
const dataFolderNow = (): string | null => process.env.RD_DATA_DIR || config.get().dataFolder

/** The helper process for the heavy work of the data folder (T190): made at its first task, stopped at the quit. */
const worker = new WorkerHost({
  fork: () => utilityProcess.fork(join(__dirname, 'worker.js'), [], { serviceName: 'Regulated Day – zadania w tle', stdio: 'ignore' }) as unknown as WorkerChild,
  log: (level, msg) => log(level, msg)
})

/**
 * The page of a link attachment read in a session of its own (D410, T807): in memory only (no „persist:”), never the
 * windows' session – no cookies of anything else, nothing kept on the disk; the network as the system's proxy has it.
 */
const linkFetcher: Fetcher = (url, init) => session.fromPartition('rd-link-meta', { cache: false }).fetch(url, init)

/**
 * An image of an attachment for the window's `<img src="rd-attachment://img/<id>">` (T837): the main process finds the file
 * from the record (`hub.attachmentImage` – an image kind, in its own folder) and streams it from the disk; the window decodes
 * and scales it. Nothing is decoded nor read whole here – a file only in the cloud is brought by the read on a worker
 * thread, never holding the main one.
 */
async function attachmentImageResponse(address: string): Promise<Response> {
  const r = hub ? await hub.attachmentImage(address).catch(() => null) : null
  if (!r?.ok) return new Response(null, { status: r?.status ?? 404 })
  const body = Readable.toWeb(createReadStream(r.abs)) as unknown as ReadableStream
  return new Response(body, { headers: { 'content-type': r.type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' } })
}

function createHub(): DataHub {
  return new DataHub({
    userData,
    computer: () => thisComputer,
    computerName: hostname(),
    windowsId: () => thisWindowsId,
    appVersion: app.getVersion(),
    runId,
    holidays: marketDay,
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    appFocused: () => (!!mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused()) || (!!panel?.isOpen && !!panel.webContents?.isFocused()),
    oneDriveRunning: () => oneDrive.running,
    oneDriveProcess: () => oneDrive.processRunning,
    onPower: (need) => power.want(need),
    versions: () => readVersions(userData),
    log,
    writeGuardPlan: identity.updates && process.env.RD_TEST_KEEP_PLAN !== '1',
    extraBackupDir: () => prefs().backupDir,
    previousVersion: () => config.get().updates.dataVersion ?? lastRunVersion,
    dataOpened: (version) => {
      const u = config.get().updates
      if (u.dataVersion !== version && !config.loadFailed) void config.update({ updates: { ...u, dataVersion: version } }).catch(() => undefined)
    },
    worker,
    // The ritual's screens are here: its first day comes from rd.json, written once by the leader (D320, T504).
    ritualScreens: true,
    // The game's screens (T509): its first day from rd.json, written once by the leader.
    gameScreens: true,
    // RD_DATA_DIR wins at every start (tests, the developer): another folder only for this run, config.json untouched.
    onFolder: (dir) =>
      process.env.RD_DATA_DIR
        ? log('warn', `folder danych ustawiony zmienną RD_DATA_DIR – ${dir} tylko do końca tego uruchomienia`)
        : void config.update({ dataFolder: dir }).catch((e) => log('error', 'nowy folder danych nie zapisał się w ustawieniach', e)),
    onChange: () => {
      broadcast(CH.onData, null)
      void widget.refresh()
    },
    // D410: files open in their programs, links in the browser – after the checks of `main/data/attachments.ts`.
    attachments: {
      shell: { openPath: (abs) => shell.openPath(abs), showItemInFolder: (abs) => shell.showItemInFolder(abs), openExternal: (url) => shell.openExternal(url) },
      // The test identity (E2E, CI) never asks the network for a page's title: the link shows its domain (T813).
      fetchMeta: identity.kind === 'test' ? async () => null : (url) => fetchPageMeta(linkFetcher, url)
    }
  })
}

/**
 * The wizard's end (spec „Kreator pierwszego komputera”, „Kreator kolejnego komputera”): this computer's settings, the
 * folder opened, and – on the first computer only – the shared data written then, never before; the next computer
 * writes nothing shared.
 */
async function wizardFinish(w: WizardFinish): Promise<{ ok: boolean; error: string | null }> {
  if (!hub || !thisComputer) return { ok: false, error: 'Aplikacja jeszcze się uruchamia.' }
  if (process.env.RD_DATA_DIR) return { ok: false, error: 'Folder danych jest ustawiony zmienną RD_DATA_DIR.' }
  // The folder this computer already works in may be written there: no second folder chosen beside it meanwhile.
  if (config.loadFailed) return { ok: false, error: 'Ustawienia tego komputera (config.json) są teraz nieczytelne – spróbuj ponownie za chwilę.' }
  const probe = await DataHub.probe(w.folder)
  if (probe.unreadable) return { ok: false, error: `Nie mogę odczytać folderu: ${probe.unreadable}` }
  if (w.first && probe.hasData) return { ok: false, error: 'W tym folderze są już dane Regulated Day – ten komputer może do nich dołączyć.' }
  if (!w.first && !probe.hasData) return { ok: false, error: 'W tym folderze nie ma danych Regulated Day.' }
  if (w.first) {
    // The shared data before the folder opens (its first check makes today's day from them).
    try {
      await DataHub.createFirst(probe.path, w.records, thisComputer, Date.now())
    } catch (e) {
      log('error', 'kreator: zapis danych wspólnych nie udał się', e)
      return { ok: false, error: `Nie zapisano danych: ${e instanceof Error ? e.message : String(e)}` }
    }
  }
  await setPrefs(w.prefs)
  if (w.autostart != null && autostart?.read().supported) {
    autostart.set(w.autostart)
    await config.update({ autostart: { enabled: w.autostart } }).catch(() => undefined)
  }
  if (!(await hub.open(probe.path))) return { ok: false, error: hub.error ?? 'Folder danych nie otworzył się.' }
  await config.update({ dataFolder: probe.path })
  if (w.pin && probe.inOneDrive && process.platform === 'win32') {
    await DataHub.pin(probe.path).then(
      () => log('info', `folder danych przypięty („Zawsze przechowuj na tym urządzeniu”): ${probe.path}`),
      (e) => log('warn', 'przypięcie folderu danych nie udało się', e)
    )
  }
  log('info', `kreator zakończony (${w.first ? 'pierwszy komputer' : 'kolejny komputer'}): ${probe.path}`)
  return { ok: true, error: null }
}

function openPanel(target: PanelTarget | null): void {
  panel?.open(target)
}

// ------------------------------------------------------------------ quitting

function quitApp(): void {
  if (quitting) return
  quitting = true
  quitStartedAt ??= Date.now()
  log('info', 'zamykanie: wyjście z aplikacji')
  if (bar) bar.quitting = true
  if (panel) panel.quitting = true
  if (sound) sound.quitting = true
  if (quick) quick.quitting = true
  tray?.destroy()
  void config
    .flush()
    .catch(() => undefined)
    .finally(() => app.quit())
}

/** The quit asked from outside comes after the window's close event (afterOutsideClose). */
let quitFromOutsideAsked = false

/**
 * A close from outside – WM_CLOSE to a hidden window nobody could click (T396): an installer run by hand asks the app to
 * end its own way (taskkill without /F, E4a.13). Only a running app hears it – a quitting one lets its windows close.
 * Called inside that window's close event, whose default the window prevents: the quit waits for the event's end
 * (afterOutsideClose) – begun within it, Electron cancels it on the prevented close, and the app went on without windows.
 */
function quitFromOutside(): void {
  closedFromOutside = true
  if (quitting || quitFromOutsideAsked) return
  quitFromOutsideAsked = true
  log('info', 'zamknięcie z zewnątrz (instalator albo taskkill) – kończę pracę')
  afterOutsideClose(quitApp)
}

/** A double click on the icon (D559): the main window, always – the panel its first click opened closes. */
function openMainFromIcon(): void {
  panel?.close('dwuklik ikony')
  showMainWindow()
}

function showMainWindow(page?: string): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  revealMainWindow(mainWindow)
  mainWindow.focus()
  if (page) mainWindow.webContents.send(CH.onNavigate, page)
}

/**
 * The end of the Windows session, from any window (spec „Pliki na OneDrive”): the app never holds Windows up – the record
 * of closing goes out at once, one synchronous write without fsync; no installer starts now. Only asked (another app or
 * you may still cancel it): the app goes on as before, and once the session has not ended in a while the life marker
 * beats again. When it does end, the record is written once more (a marker beaten again made the first one stale).
 */
function onSystemEnd(ending: boolean): void {
  if (!sessionEnding) log('info', 'koniec sesji Windows – zapis zamknięcia')
  sessionEnding = true
  life.close('system')
  // One synchronous line in the folder's journal (no fsync): Windows may end the process right after.
  try {
    data()?.systemEnd()
  } catch {
    /* the journal could not be written – nothing to hold Windows up for */
  }
  if (sessionResume) clearTimeout(sessionResume)
  sessionResume = null
  if (ending) return
  sessionResume = setTimeout(() => {
    sessionResume = null
    sessionEnding = false
    life.resume()
    data()?.systemResumed()
    log('info', 'koniec sesji Windows odwołany – działam dalej')
  }, Number(process.env.RD_TEST_SESSION_RESUME_MS) || SESSION_RESUME_MS)
  sessionResume.unref?.()
}

// ------------------------------------------------------------------ the tray's menu

function trayMenu(): MenuItemConstructorOptions[] {
  return trayMenuItems(
    { barClosed, desktopBar: prefs().desktopBar, ready: updates?.updater?.readyRelease?.version ?? null },
    {
      showMain: () => showMainWindow(),
      bar: (want) => void setBarWant(barWant(want, barState(), 'z menu ikony')),
      install: () => void updates?.action('installNow'),
      quit: () => quitApp()
    }
  )
}

/** What „pokaż / schowaj” goes by (`barWant`): the „×”, the switch, the widget hidden („Odcinam się”), the bar on the screen now. */
const barState = () => ({ closed: barClosed, desktopBar: prefs().desktopBar, hidden: widgetView().hidden, onScreen: !!bar?.isVisible })

/** A place chosen (the settings' mock-up, the wizard's corner) shows the bar hidden by its „×” – at its new place (D564 P16). */
function showClosedAt(where: string): void {
  if (!barClosed || !prefs().desktopBar) return
  log('info', `pasek pulpitu pokazany ponownie po „×” – miejsce wybrane ${where}`)
  setBarClosed(false)
}

/**
 * „Pokaż / schowaj” of the panel and „Pasek pulpitu” of the icon's menu (D564 P13, P16), one way: switched on in the settings
 * (`setPrefs` shows one hidden by its „×” too) or hidden / shown again as by its „×”.
 */
async function setBarWant(r: { closed: boolean; switchOn: boolean; why: string }): Promise<void> {
  log('info', r.why)
  if (r.switchOn) await setPrefs({ desktopBar: true })
  else setBarClosed(r.closed)
}

/** The main window minimized or closed into the tray: the bar hidden by its „×” comes back, when you chose so (D560). */
function mainGone(how: 'minimize' | 'hide'): void {
  const after = how === 'minimize' ? 'minimalizacji' : 'zamknięciu'
  if (barBackWithMain(barClosed, prefs().barBackWithMain, prefs().desktopBar, quitting)) {
    log('info', `pasek pulpitu wraca po ${after} okna głównego`)
    setBarClosed(false)
  } else if (barClosed && prefs().desktopBar && !quitting) log('info', `pasek pulpitu zostaje schowany po ${after} okna głównego (przełącznik wyłączony)`)
}

/** The bar hidden by its „×” or not (D559): laid again, and the windows hear the view – its note („Pokaż pasek”) follows. */
function setBarClosed(closed: boolean): void {
  if (barClosed === closed) return
  barClosed = closed
  broadcast(CH.onWidget, widgetView())
  layoutBar()
}

// ------------------------------------------------------------------ the bar's actions

/**
 * The desktop bar laid again (its „Pokaż pasek”), put in a corner (the wizard), the icon's panel opened (tests), shown or
 * hidden by the panel's „▣ Pasek pulpitu: pokaż / schowaj” (D564 P13), hidden again by the main window's „Cofnij” (D1124).
 */
async function barAction(action: BarActionId, arg: string | undefined, from: string): Promise<void> {
  if (action === 'placeBar') {
    setBarProblem(null)
    helper?.send('bar.retry')
    layoutBar()
  } else if (action === 'corner') {
    const all = displays()
    const current = bar?.currentBounds
    const now = (current ? displayAt(all, (d) => d.workArea, { x: current.x + current.width / 2, y: current.y + current.height / 2 }) : null) ?? primaryDisplay()
    const spot = BAR_SPOTS.includes(arg as BarSpot) ? (arg as BarSpot) : 'bottom-left'
    await setPrefs({ barPlacement: spotPlacement(now, spot, { width: barWidth(now.workArea, prefs().zoom), height: barFolded() }) })
    showClosedAt('w kreatorze')
  } else if (action === 'openPanel') {
    openPanel({ line: null, day: null })
  } else if (action === 'showBar' || action === 'hideBar' || action === 'hideAgain') {
    const r = action === 'hideAgain' ? barHiddenAgain(from, barState()) : barFromPanel(action, from, barState())
    if (r.ok) await setBarWant(r)
    else log('info', r.why)
  }
}

// ------------------------------------------------------------------ settings

/** The global shortcuts of this computer (D402, D1116): the bar's let go of the keys they lose before „Do Skrzynki” takes its own. */
const setShortcuts = (p: MachinePrefs, quickToo = true): void => {
  const setQuick = () => void (quickToo && quick?.setShortcut(shortcutOf(p)))
  if (barKeys) barKeys.apply(p, setQuick)
  else setQuick()
}

/** `by`: `settings` – the window's own change (`CH.setPrefs`: the settings' switch, „Pokaż pasek”); `app` – the wizard, the drag, the panel. */
async function setPrefs(patch: unknown, by: 'settings' | 'app' = 'app'): Promise<MachinePrefs> {
  const before = prefs()
  const next = patchMachinePrefs(before, patch)
  const saved = config.update({ prefs: next })
  saved.catch((e) => log('warn', 'zapis ustawień komputera nie udał się', e))
  if (next.zoom !== before.zoom) for (const w of appWindows()) w.setZoomFactor(next.zoom)
  // D1034: „Tryb” changed – Chromium hears it (the pages' system mode), the windows' ground follows.
  if (next.theme !== before.theme && setThemeSource(next.theme)) recolorWindows()
  // D402, T759: the shortcut of the quick capture changed, switched off or on, or typed again – registered again at once
  // (the same keys again: one Windows refused is tried once more).
  if (touchesBarKeys(patch)) setShortcuts(next, touchesShortcut(patch))
  // The bar switched on – from off by anyone, on already only by the settings (D564 P16, C3; never the wizard's prefs): one hidden by
  // its „×” shows too (D559).
  const shown = unclosesBar({ closed: barClosed, before: before.desktopBar, after: next.desktopBar }, patch, by)
  if (shown) {
    barClosed = false
    log('info', `pasek pulpitu pokazany ponownie po „×” – włączony${by === 'settings' ? ' w ustawieniach' : ''}`)
  }
  // Switched on or off, or shown again: the windows hear it at once (the note – `barNote`, the line of the bar hidden by its „×”;
  // the panel reads the switch from the settings).
  if (next.desktopBar !== before.desktopBar || shown) broadcast(CH.onWidget, widgetView())
  broadcast(CH.onPrefs, next)
  layoutBar()
  await saved.catch(() => undefined)
  return config.get().prefs
}

// ------------------------------------------------------------------ IPC

function handle<A extends unknown[], R>(channel: string, fn: (e: IpcMainInvokeEvent, ...args: A) => Promise<R> | R): void {
  ipcMain.handle(channel, async (e, ...args) => {
    try {
      return await fn(e, ...(args as A))
    } catch (err) {
      log('error', `IPC ${channel}`, err)
      throw err
    }
  })
}

function registerIpc(): void {
  const appInfo = (): AppInfo => ({
    version: app.getVersion(),
    electron: process.versions.electron ?? '',
    identity: identity.kind,
    name: identity.name,
    userData,
    computerId: thisComputer,
    helper: helper?.status ?? { state: 'off', note: null },
    platform: process.platform,
    nightInstall: config.get().updates.nightInstall
  })
  handle(CH.appInfo, appInfo)
  handle(CH.setNightInstall, async (_e, on: unknown) => {
    await config.update({ updates: { ...config.get().updates, nightInstall: on === true } })
    return appInfo()
  })
  handle(CH.prefs, () => prefs())
  handle(CH.setPrefs, (_e, patch: unknown) => setPrefs(patch, 'settings'))
  handle(CH.autostart, () => autostart!.read())
  handle(CH.setAutostart, async (_e, on: unknown) => {
    const value = on === true
    autostart!.set(value)
    await config.update({ autostart: { enabled: value } })
    return autostart!.read()
  })
  handle(CH.openLogs, async () => {
    await shell.openPath(join(userData, 'logs'))
  })
  handle(CH.widget, () => widgetView())
  handle(CH.copyText, (_e, text: unknown) => {
    if (typeof text === 'string') clipboard.writeText(text.slice(0, 200_000))
  })
  handle(CH.widgetAction, async (e, action: WidgetAction, arg?: string) => {
    const from = viewOf(e.sender)
    // 1.43.0: the result goes back – the main window says a refusal of its panel's or menu's click itself (the bar may be hidden).
    return widget.act(String(action), typeof arg === 'string' ? arg.slice(0, 200) : undefined, from)
  })
  ipcMain.on(CH.barLayout, (e, layout: BarLayout) => {
    if (!layout || typeof layout.height !== 'number') return
    const view = viewOf(e.sender)
    if (view === 'bar') {
      barLayoutNow = { height: Math.max(24, Math.min(900, layout.height)), unfolded: layout.unfolded === true }
      if (!barLayoutNow.unfolded) barFoldedHeight = barLayoutNow.height
      layoutBar()
    } else if (view === 'panel') panel?.layout(Math.max(80, Math.min(900, layout.height)), prefs().zoom, layout.unfolded === true)
  })
  // D303: the desktop bar dragged by its handle – it follows the cursor's way (past 4 px: a click on the handle moves
  // nothing); where it is let go, it stays – at the cursor of that moment, also when the last frame's move never came.
  ipcMain.on(CH.barDrag, (e, phase: unknown, why: unknown) => {
    if (viewOf(e.sender) !== 'bar' || !bar?.alive) return
    if (phase === 'start') {
      // A drag still going (its release unheard): it ends where it is, its place saved, before the new one.
      endBarDrag('nowe chwycenie')
      const from = bar.currentBounds
      const cursor = screen.getCursorScreenPoint()
      const byMove = why === 'move'
      // The page heard no press, so it may not hear the release either: the helper watches the button (T1500).
      const watched = byMove && !!helper?.running
      if (from) {
        barDrag = { id: ++barDragCount, cursor, bounds: from, areas: displays(), moved: false, last: performance.now(), moves: 0, byMove, watched, to: null, at: null }
        if (watched) helper?.send('mouse.watch', { drag: barDrag.id })
        barDragFrame = setInterval(barDragFrameTick, BAR_DRAG_FRAME_MS)
      }
      // The trace of a drag (E4b.12: on a real mouse the bar never moved) – its start, and at its end what came.
      const heard = byMove ? ` (ruchem – wciśnięcie nie doszło do paska${watched ? '' : ', bez pomocnika'})` : ''
      log('info', `pasek: chwycony za uchwyt${heard} – pasek ${from ? `${from.x},${from.y}` : 'bez miejsca'}, kursor ${cursor.x},${cursor.y}, na wierzchu: ${prefs().onTop}`)
      return
    }
    const drag = barDrag
    if (!drag || (phase !== 'move' && phase !== 'end')) return
    // The page's word keeps the drag (the main process's frame moves the bar); its end ends it.
    drag.last = performance.now()
    if (phase === 'move') drag.moves++
    else endBarDrag(typeof why === 'string' ? why : '?')
  })
  handle(CH.barScreens, () => barScreens())
  handle(CH.placeBar, async (_e, id: unknown, spot: unknown) => {
    const d = displays().find((x) => x.id === id)
    if (!d || !BAR_SPOTS.includes(spot as BarSpot)) return barScreens()
    await setPrefs({ barPlacement: spotPlacement(d, spot as BarSpot, { width: barWidth(d.workArea, prefs().zoom), height: barFolded() }) })
    // One switched off stays off.
    showClosedAt('w ustawieniach')
    return barScreens()
  })
  ipcMain.on(CH.panelTouch, (_e, unfolded?: boolean) => panel?.touch(typeof unfolded === 'boolean' ? unfolded : undefined))
  ipcMain.on(CH.panelClose, (e, how?: unknown) => {
    // „×” hides the panel, the app goes on in the tray; with Shift it ends the app as the menu's „Zakończ” does.
    const c = panelCloseOf(how, viewOf(e.sender))
    panel?.close(c.why)
    if (c.quit) quitApp()
  })
  ipcMain.on(CH.barClose, (e, how?: unknown) => {
    // „×” hides the desktop bar until the icon's menu shows it again, with Shift it ends the app (D559).
    const c = barCloseOf(how, viewOf(e.sender))
    log('info', c.why)
    if (c.hide) setBarClosed(true)
    if (c.quit) quitApp()
  })
  ipcMain.on(CH.showMain, (_e, page?: string) => {
    panel?.close('otwarcie okna głównego')
    showMainWindow(typeof page === 'string' ? page : undefined)
  })
  handle(CH.barAction, (e, action: BarActionId, arg?: string) => barAction(action, typeof arg === 'string' ? arg.slice(0, 40) : undefined, viewOf(e.sender)))
  handle(CH.update, () => updates!.view())
  handle(CH.updateAction, (_e, action: UpdateAction) => updates!.action(action))

  // The data folder for the main window (E3): the plain calls of the data hub, the same as the phone's `window.rd` (TEL3, T4160).
  const needHub = (): DataHub => {
    if (!hub) throw new Error('Aplikacja jeszcze się uruchamia.')
    return hub
  }
  const data = dataApi({ hub: needHub, log })
  for (const name of DATA_CHANNELS) handle(CH[name], (_e, ...args: unknown[]) => (data[name] as (...a: unknown[]) => unknown)(...args))
  // D367: blocks pushed apart, saved by the window – the bar's „Przesunięto N bloków · Cofnij” and the marker's trigger;
  // the answer never waits for the bar to be counted again.
  handle(CH.planPushed, (_e, day: unknown, count: unknown, entry: unknown, made: unknown, line: unknown) => planPushedIpc(widget, log, day, count, entry, made, line))
  // D1109: the answers chosen on the card „Plan poranny” and not written yet – the bar's „Zatwierdź” waits for them.
  handle(CH.morningCard, (_e, card: unknown) => morningCardIpc(widget, log, card))
  // D369: „Ułóż pod energię” saved by the morning plan – the bar's „Przestawiono: … · Cofnij” (no wait for the bar).
  handle(CH.planArranged, (_e, day: unknown, label: unknown, entry: unknown, made: unknown) => planArrangedIpc(widget, log, day, label, entry, made))
  // A folder picked in a window of Windows over the window that asked (the wizard's data folder, „Dane” in the settings).
  const pickDir = async (e: Electron.IpcMainInvokeEvent, title: string, defaultPath?: string): Promise<string | null> => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { title, defaultPath, properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'> }
    const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return r.canceled ? null : (r.filePaths[0] ?? null)
  }
  // A question in a window of Windows over the main window: the first button does it, „Anuluj” (and Esc) does not.
  const confirm = async (e: Electron.IpcMainInvokeEvent, message: string, detail: string, ok: string): Promise<boolean> => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { type: 'warning' as const, message, detail, buttons: [ok, 'Anuluj'], defaultId: 1, cancelId: 1, noLink: true }
    const r = win ? await dialog.showMessageBox(win, opts) : await dialog.showMessageBox(opts)
    return r.response === 0
  }
  // „Wczytaj PDF zjazdów” (D357): a PDF picked over the main window, read into a preview (nothing saved); „Zapisz” then
  // writes the days to come. The log gets only counts – never the subjects nor the lecturers of the schedule.
  handle(CH.zjazdyRead, async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { title: 'Wczytaj PDF zjazdów', properties: ['openFile'] as Array<'openFile'>, filters: [{ name: 'PDF', extensions: ['pdf'] }] }
    // The test identity (E2E, CI) takes the file from RD_E2E_PDF – the dialog of Windows cannot be driven by a test.
    const r = identity.kind === 'test' && process.env.RD_E2E_PDF ? { canceled: false, filePaths: [process.env.RD_E2E_PDF] } : win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    const file = r.canceled ? null : (r.filePaths[0] ?? null)
    if (!file) return null
    const read = await readZjazdyPdf(file)
    // Only numbers and the kind of a failure: the message of a file not read has its path in it.
    log('info', zjazdyLogLine(read))
    if (!read.ok) return { ok: false, error: read.error }
    return { ok: true, preview: await needHub().zjazdyPreview(read) }
  })
  handle(CH.exportCsv, async (e, from: unknown, to: unknown) => {
    const dir = await pickDir(e, 'Folder na eksport CSV')
    if (!dir) return null
    // The files of an earlier export there are replaced only when you say so (D323).
    const there = await DataHub.csvFilesIn(dir)
    if (there.length && !(await confirm(e, 'W tym folderze są już pliki eksportu', `${there.join(', ')} – zastąpić je nowym eksportem?`, 'Zastąp'))) return null
    const files = await needHub().exportCsv(String(from), String(to), dir)
    return { dir, files: files.length }
  })
  handle(CH.restoreWhole, async (e, path: unknown) => {
    const dir = await pickDir(e, 'Pusty folder na przywróconą kopię')
    if (!dir) return null
    // A folder the other computers will not see: said first, restored only when you say so (D323).
    if (!DataHub.inOneDrive(dir) && !(await confirm(e, 'Ten folder nie leży w OneDrive', 'Inne komputery go nie zobaczą – zostaną przy obecnym folderze. Przywrócić mimo to?', 'Przywróć'))) return null
    try {
      const r = await needHub().restoreWhole(String(path), dir)
      return { ok: r.ok, restored: true, to: r.to, error: r.error }
    } catch (err) {
      return { ok: false, restored: false, to: null, error: err instanceof Error ? err.message : String(err) }
    }
  })
  handle(CH.attachPick, async (e, owner: unknown) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = { title: 'Dołącz plik', properties: ['openFile', 'multiSelections'] as Array<'openFile' | 'multiSelections'> }
    // The test identity (E2E, CI) takes the files from RD_E2E_ATTACH (paths split by ; or |) – the dialog of Windows cannot be driven by a test (T812).
    const fromTest = identity.kind === 'test' && process.env.RD_E2E_ATTACH ? process.env.RD_E2E_ATTACH.split(/[;|]/).filter(Boolean) : null
    const r = fromTest ? { canceled: false, filePaths: fromTest } : win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    return r.canceled || !r.filePaths.length ? { ids: [], failed: [] } : needHub().prepareFiles(owner, r.filePaths)
  })
  // „Sprawy” (D383–D385, D402): the quick capture – saved from „Do Skrzynki”, the window hides half a second later („✓ W Skrzynce”, D985); its
  // shortcut for the settings.
  handle(CH.quickAdd, async (e, title: unknown, like?: unknown, asRequest?: unknown) => {
    const r = await quickAdd(typeof title === 'string' ? title.slice(0, 1000) : '', like, asRequest)
    if (viewOf(e.sender) === 'quick') {
      // D601: the queue asks about the day's file – the window stays and says it under the field (the bar says it too), never a silent success;
      // a refusal stays too – also when an earlier save's hiding waits (D985, `afterSave`).
      // D1122: a request stays with its „Cofnij” under the field, as a pasted list does.
      quick?.afterSave(r, r.request ? 'list' : 'title')
      // D470: the bar says where it went – a task's quick window is gone already.
      if (r.ok) void widget.quickSaid(r.title ?? '', r)
    }
    return r
  })
  // A pasted list (N11, D605, D606): saved at once as one edit. The window „Do Skrzynki” stays open (its „Cofnij” is under its field) and the bar
  // only says it; the main window's bar and the panel's say it as a line with its own „Cofnij” (`quickUndo`).
  handle(CH.quickAddMany, async (e, lines: unknown, asRequest?: unknown) => {
    const r = hub ? await hub.quickAddMany(Array.isArray(lines) ? lines.map((x) => (typeof x === 'string' ? x.slice(0, 1000) : '')).slice(0, 500) : [], asRequest === true) : ({ ok: false, error: 'Aplikacja jeszcze się uruchamia – nic nie zapisano.', count: 0, notPlaced: 0, batch: null } satisfies QuickAddManyResult)
    // The window's list stays with its „Cofnij” under the field: a hiding an earlier title's save started waits no more (D985).
    if (viewOf(e.sender) === 'quick') quick?.afterSave(r, 'list')
    if (r.ok) {
      const text = quickListSavedText(r.count, { notPlaced: r.notPlaced, ...(r.asked ? { asked: true } : {}) })
      void widget.quickListSaid(text, viewOf(e.sender) === 'quick' ? null : r.batch)
    }
    return r
  })
  ipcMain.on(CH.quickClose, () => quick?.close('Esc'))
  ipcMain.on(CH.quickGrow, (e, extra: unknown) => {
    if (viewOf(e.sender) === 'quick') quick?.grow(Number(extra))
  })
  // The settings ask for its state (opened, T759): one Windows refused is tried again first.
  handle(CH.quickShortcut, () => quick?.retry() ?? { key: shortcutOf(prefs()), state: 'off' })
  // D1116: the shortcuts of the bar's buttons – the same (`own`, `taken` – the settings say it).
  handle(CH.barShortcuts, () => barKeys?.retry() ?? NO_BAR_KEYS)
  ipcMain.on(CH.seen, (e, ids: unknown) => {
    // Seen only in the main window in the foreground (spec D231); the panel counts while it is open (E4b).
    const view = viewOf(e.sender)
    const shown = view === 'main' ? !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused() : view === 'panel' && !!panel?.isOpen
    if (!shown || !Array.isArray(ids)) return
    void hub?.seen(ids.filter((x): x is string => typeof x === 'string'), view === 'panel' ? 'panel' : 'main').catch((err) => log('warn', 'zapis zobaczenia pytania nie udał się', err))
  })
  handle(CH.folderDefault, () => dataFolderNow() ?? DataHub.defaultFolder(app.getPath('documents')))
  handle(CH.folderPick, (e, current: string | null) => pickDir(e, 'Folder danych Regulated Day', typeof current === 'string' ? current : undefined))
  handle(CH.folderProbe, (_e, path: string) => DataHub.probe(String(path)))
  handle(CH.wizardFinish, (_e, w: WizardFinish) => wizardFinish(w))
  handle(CH.pinFolder, async () => {
    const dir = dataFolderNow()
    if (!dir || process.platform !== 'win32') return { ok: false, error: 'Przypięcie działa tylko w folderze OneDrive na Windows.' }
    try {
      await DataHub.pin(dir)
      log('info', `folder danych przypięty („Zawsze przechowuj na tym urządzeniu”): ${dir}`)
      return { ok: true, error: null }
    } catch (err) {
      log('warn', 'przypięcie folderu danych nie udało się', err)
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
  handle(CH.openSystemSettings, async (_e, page: SystemSettingsPage) => {
    if (process.platform === 'win32') await shell.openExternal(systemSettingsUrl(page === 'taskbar' ? 'taskbar' : 'notifications', release()))
  })
  handle(CH.openDataFolder, async () => {
    const dir = dataFolderNow()
    if (dir) await shell.openPath(dir)
  })
  // A link of a note (D388, T663): checked here again – whatever the window sends, only http and https reach the browser.
  handle(CH.openLink, async (_e, url: unknown) => {
    const safe = typeof url === 'string' ? safeLinkUrl(url) : null
    if (safe) await shell.openExternal(safe)
  })
}

// ------------------------------------------------------------------ the start

/**
 * The windows need no permission at all; „notifications” above all is refused in every session of every identity – only
 * the main process shows notifications, through notify.ts (spec „Powiadomienia i dźwięki”).
 */
function denyPermissions(s: Electron.Session): void {
  s.setPermissionRequestHandler((_wc, _permission, cb) => cb(false))
  s.setPermissionCheckHandler(() => false)
}

function handleArgv(argv: readonly string[], firstStart: boolean): void {
  const target = identity.protocol ? urlFromArgv(argv, identity.protocol) : null
  if (target) {
    log('info', `adres aplikacji: panel${target.line ? ` (linia ${target.line})` : ''}`)
    openPanel(target)
    // A notification's click is a sighting of its line (a question, the reserve's message – D241) once the bar shows it –
    // also when the click started the app and the folder opens only now (within 10 min).
    notificationSighting = target.line ? { line: target.line, until: Date.now() + 10 * 60_000 } : null
    sightNotification()
    return
  }
  if (!firstStart && !argv.includes(HIDDEN_ARG)) showMainWindow()
}

/** The guard for its one-line modes (`--kill`, `--run-entry`): its copy in `dir`, else the installation's. An owner – ownerGuardExe. */
const guardExe = (dir: string): string => (existsSync(join(dir, 'rd-guard.exe')) ? join(dir, 'rd-guard.exe') : join(helperDir, 'rd-guard.exe'))

/** The start sequence of the production app (update/startup.ts): before the lock of one copy, without the helper. */
async function startupGate(): Promise<StartupResult> {
  if (!identity.updates || process.platform !== 'win32') return { kind: 'normal', banner: null, afterLock: null, confirmed: null }
  return runStartup({
    updateDir,
    version: app.getVersion(),
    argv: process.argv,
    protocol: identity.protocol ?? 'regulatedday',
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    ...fsDeps(),
    startGuard: (dir) => {
      // The owner runs from its copy in update\<X>, never from under the installation folder its installer replaces.
      const exe = ownerGuardExe(dir, helperDir, log)
      if (!exe) {
        log('error', 'strażnik nie wystartował: brak jego programu')
        return null
      }
      let child: ReturnType<typeof spawn>
      try {
        child = spawn(exe, ['--task', join(dir, 'task.json'), '--hidden'], { cwd: dir, detached: true, stdio: 'ignore' })
      } catch (e) {
        // Node throws at once for some failures (a file that is no program): no guard, never the end of the start.
        log('error', 'strażnik nie wystartował', e)
        return null
      }
      child.on('error', (e) => log('error', `strażnik nie wystartował: ${e.message}`))
      child.unref()
      let exited = false
      child.on('exit', () => {
        exited = true
      })
      return child.pid ? { pid: child.pid, exited: () => exited } : null
    },
    killOwner: (pid, startMs) => guardMode(guardExe(updateDir), ['--kill', '--pid', String(pid), '--start', String(startMs)]).killed === true,
    removeGuardEntry: () => void guardMode(guardExe(updateDir), ['--run-entry', 'remove']),
    log
  })
}

/** „Co nowego” after an update: this version's section of CHANGELOG (bundled), one line in the window until „×” (D1099). */
function whatsNew(): UpdateView['whatsNew'] {
  const version = app.getVersion()
  if (!notesDue(config.get().updates, version)) return null
  const file = join(app.getAppPath(), 'CHANGELOG.md')
  let notes = ''
  try {
    notes = versionNotes(readFileSync(file, 'utf8'), version)
  } catch {
    notes = ''
  }
  return { version, notes }
}

/**
 * The previous run's end from the life marker (a crash or not), then this run's marker. `unfinished`: the version whose
 * files the start found disagreeing with its manifest – its crash is no crash of the release.
 */
async function judgePreviousRun(unfinished: string | null): Promise<void> {
  // The marker is read once, before any wait (the helper's answer): the same file for the verdict and for „unreadable”.
  const { marker: prev, unreadable } = life.read()
  const close = life.closeRecord()
  const installerAt = life.installerMarker()
  const dumps = LifeKeeper.mainDumpSince(app.getPath('crashDumps'), prev?.startedAt ?? Number.MAX_SAFE_INTEGER)
  const sessionInfo = process.platform === 'win32' ? await sessionAtStart(helper, runId, 5000, log) : null
  const verdict = judge(prev, close, sessionInfo, installerAt, dumps.found, unreadable)
  if (dumps.types.length) log('info', `nowe zrzuty awarii: ${dumps.types.join(', ')}`)
  log(verdict.kind === 'crash' ? 'warn' : 'info', `poprzednie uruchomienie: ${verdict.kind} (${verdict.why})`)
  life.start(runId, app.getVersion())
  const crashed = verdict.kind === 'crash' && verdict.previous ? verdict.previous.version : null
  const counted = releaseCrash(crashed, app.getVersion(), unfinished)
  if (crashed && !counted) log('warn', `awaria wersji ${crashed} przy plikach niezgodnych z manifestem – nie liczy się jako awaria wydania`)
  recordRun(userData, app.getVersion(), counted, log)
}

async function main(): Promise<void> {
  initLog(userData)
  const startup = await startupGate()
  if (startup.kind === 'exit') {
    log('info', `start zakończony: ${startup.reason}`)
    flushLog()
    app.exit(0)
    return
  }
  // One instance per identity (the lock is tied to the folder of app data): a second start only shows the window – one
  // from the autostart (--hidden) not even that – or opens the panel for an address.
  if (!app.requestSingleInstanceLock()) {
    // The second copy only hands its start over: its argv went to the running app (`second-instance`) within the call.
    // It started nothing and owns nothing of the running app's, so it ends without the ways out (`before-quit`,
    // `will-quit`) – their „aplikacja zamknięta” in the shared log would read as the running app's.
    log('info', 'druga kopia – przekazano do działającej')
    flushLog()
    app.exit(0)
    return
  }
  app.on('second-instance', (_e, argv) => handleArgv(argv, false))
  await app.whenReady()
  // A quit during the start (the tray's „Zakończ”, the end of the session, a test) stops it at every wait: nothing
  // starts after the record of closing.
  if (quitting) return
  Menu.setApplicationMenu(null)
  log('info', `start v${app.getVersion()} (${identity.kind}, ${identity.name}) Electron ${process.versions.electron}`)
  // The files of the installation after the lock: one that fails (held, gone) is logged – the start goes on (A5-11).
  const step = <T,>(what: string, fn: () => T, fallback: T): T => {
    try {
      return fn()
    } catch (e) {
      log('error', `start: ${what} nie powiódł się – idę dalej`, e)
      return fallback
    }
  }
  let banner: Banner | null = startup.kind === 'normal' ? step('stan zadania instalacji', () => startup.afterLock?.() ?? startup.banner, startup.banner) : null
  if (startup.kind === 'normal' && startup.confirmed) {
    const confirmed = startup.confirmed
    // Logged only when written: the owner reads the file, not the log.
    if (step('zapis „uruchomiono wersję”', () => (writeLaunched(userData, confirmed.version, confirmed.attemptId), true), false)) log('info', `uruchomiono wersję ${confirmed.version} (próba ${confirmed.attemptId})`)
  }
  if (identity.updates) {
    step('sprzątanie folderów aktualizacji', () => cleanUpdateFolders(updateDir, app.getVersion(), (m) => log('info', m)), undefined)
    // The first start of a new version: its version and Electron's against the manifest; a mismatch repairs like an
    // interrupted installation (the guard).
    const m = manifestOf(updateDir, app.getVersion())
    if (m && (m.version !== app.getVersion() || m.electron !== process.versions.electron)) {
      log('warn', `wersja niezgodna z manifestem (${m.version}/${m.electron}) – strażnik naprawia instalację`)
      // A guard that cannot start (a broken file, an antivirus) is logged – never the end of the start (A5-11).
      const dir = join(updateDir, app.getVersion())
      const exe = ownerGuardExe(dir, helperDir, (level, msg) => log(level, msg))
      if (exe) startDetached(exe, ['--task', join(dir, 'task.json'), '--hidden'], dir, 'strażnik naprawy', (level, msg) => log(level, msg))
      else log('error', 'strażnik naprawy nie wystartował: brak jego programu')
    }
  }
  // Windows' id of this computer is read beside the rest of the start (a slow reg.exe never holds it back).
  const windowsIdRead = windowsMachineId()
  await config.load()
  lastRunVersion = config.get().updates.lastRunVersion
  if (config.setAside) log('warn', `config.json uszkodzony – odłożony jako ${config.setAside}, ustawienia domyślne`)
  if (config.loadFailed) {
    log('warn', `config.json nieczytelny: ${config.loadFailed} – nic nie jest nadpisywane, czytam ponownie co ${CONFIG_RETRY_MS / 1000} s`)
    config.retryLoad(CONFIG_RETRY_MS, (c) => {
      log('info', 'config.json przeczytany – zmiany z tej sesji zapisane')
      lastRunVersion = c.updates.lastRunVersion
      // The folder was unknown until now: it opens (or the wizard of a computer without one comes).
      const dir = dataFolderNow()
      if (hub && dir && thisComputer && hub.status === 'failed' && hub.folder === null) void hub.open(dir)
      else if (!dir) hub?.noFolder()
      if (thisComputer && c.computerId !== thisComputer) void config.update({ computerId: thisComputer }).catch(() => undefined)
      if (c.updates.lastRunVersion !== app.getVersion()) void config.update({ updates: { ...c.updates, lastRunVersion: app.getVersion(), dataVersion: c.updates.dataVersion ?? c.updates.lastRunVersion, notesSeen: notesSeenAt(c.updates, app.getVersion()) } }).catch(() => undefined)
      for (const w of appWindows()) w.setZoomFactor(c.prefs.zoom)
      if (setThemeSource(c.prefs.theme)) recolorWindows()
      broadcast(CH.onPrefs, c.prefs)
      setShortcuts(c.prefs)
      layoutBar()
    })
  }
  try {
    thisWindowsId = await windowsIdRead
    let id = await computerId(userData, config.get().computerId, thisWindowsId)
    // A profile copied before 0.17.0 has no Windows id of its own: the folder's presence of this id tells whose it is.
    const dir = dataFolderNow()
    if (!id.copiedFrom && thisWindowsId && dir) {
      const other = await presenceWindowsId(dir, id.id)
      if (other && other !== thisWindowsId) id = await renewComputerId(userData, thisWindowsId, id.id)
    }
    thisComputer = id.id
    if (id.copiedFrom) {
      // The app data came from another computer: its folders' state (journal, queue) is that computer's – set aside;
      // when it cannot be, no folder opens this session (never its queue written as this computer's).
      log('warn', `dane aplikacji skopiowane z innego komputera (${id.copiedFrom}) – nowy identyfikator ${id.id}`)
      const aside = join(userData, `folders-${id.copiedFrom}-${Date.now()}`)
      await rename(join(userData, 'folders'), aside).catch((e: NodeJS.ErrnoException) => {
        if (e.code === 'ENOENT') return
        log('error', `stan folderów innego komputera nie został odłożony (${aside}) – folder danych otworzy się po ponownym uruchomieniu`, e)
        thisComputer = ''
      })
    } else if (id.created) log('info', `nowy identyfikator komputera ${id.id}`)
    if (thisComputer && config.get().computerId !== id.id && !config.loadFailed) await config.update({ computerId: id.id })
  } catch (e) {
    log('error', 'identyfikator komputera nieczytelny', e)
  }
  hub = createHub()
  // E2E: the helper process answers from the built app (its script in app.asar, T190).
  if (process.env.RD_E2E_WORKER === '1') {
    worker.run({ kind: 'ping' }).then(
      (r) => log('info', `proces pomocniczy: ${r}`),
      (e) => log('error', 'proces pomocniczy nie odpowiada', e)
    )
  }
  const folderAtStart = dataFolderNow()
  if (folderAtStart) hub.expect(folderAtStart)
  else if (config.loadFailed) hub.unknownFolder('ustawienia tego komputera (config.json) są nieczytelne – czytam je ponownie')
  if (quitting) return
  denyPermissions(session.defaultSession)
  session.defaultSession.protocol.handle(ATTACHMENT_SCHEME, (req) => attachmentImageResponse(req.url))
  app.on('session-created', denyPermissions)
  if (identity.kind === 'test' && identity.protocol && process.platform === 'win32') app.setAsDefaultProtocolClient(identity.protocol)

  autostart = new Autostart({ supported: identity.systemIntegration, switchedOn: () => config.get().autostart.enabled, log })
  autostart.checkPath()

  helper = new HelperClient({
    program: helperProgram(),
    cwd: userData,
    init: { identity: identity.name, aumid: identity.appUserModelId, userData, logs: join(userData, 'logs'), parentPid: process.pid },
    log
  })
  helper.on('event', onHelperEvent)
  helper.on('status', (s) => {
    if (s.state === 'running') {
      helper?.send('foreground.watch')
      oneDrive.start()
      // The helper (re)started: it gets the state of the sleep block at once (T301).
      void data()?.tick()
    } else {
      // Nobody watches the full screen now: the bar is not kept hidden by a state that can no longer change.
      fullscreenNow = false
    }
    layoutBar()
    broadcast(CH.onWidget, widgetView())
    broadcast(CH.onUpdate, updates?.view())
  })
  helper.start()

  updates = new UpdateController({
    enabled: identity.updates && app.isPackaged && process.platform === 'win32',
    version: app.getVersion(),
    userData,
    helperDir,
    fetch: (url, init) => net.fetch(url, init),
    helperRunning: () => !!helper?.running,
    autostartOn: () => config.get().autostart.enabled,
    nightInstall: () => config.get().updates.nightInstall,
    notesClosed: () => void config.update({ updates: { ...config.get().updates, notesSeen: app.getVersion() } }).catch((e: unknown) => log('warn', 'nie zapisano zamknięcia „Co nowego”', e)),
    beforeInstall: () => life.close('update'),
    installFailed: () => life.resume(),
    sessionOrClass: () => planBlocking(userData),
    quit: quitApp,
    openExternal: (url) => void shell.openExternal(url),
    broadcast: (v) => {
      broadcast(CH.onUpdate, v)
      tray?.refresh()
    },
    log
  })
  // The night installation (D162): judged every minute and at the lock of the screen (modern standby sleeps after it).
  const night = new NightInstaller({
    now: () => Date.now(),
    me: () => thisComputer,
    ready: () => updates?.automaticReady() ?? null,
    peers: () => (data()?.folder.presence.peers() ?? []).map((p) => peerVersionsOf(p.presence)),
    unknownTimerEvents: async () => (await data()?.folder.unknownTimerEvents()) ?? false,
    state: async () => {
      const f = data()?.folder
      const notificationState = await notificationStateNow()
      const caps = helper?.running ? await helper.request('powerState', {}, 3000).catch(() => null) : null
      return {
        now: Date.now(),
        quiet: f ? await f.nightQuiet().catch(() => false) : false,
        locked: powerMonitor.getSystemIdleState(1) === 'locked',
        idleMs: powerMonitor.getSystemIdleTime() * 1000,
        onMains: typeof caps?.onMains === 'boolean' ? caps.onMains : !powerMonitor.isOnBatteryPower(),
        blockRunning: f ? await f.anyBlockRunning().catch(() => true) : false,
        notificationState,
        enabled: config.get().updates.nightInstall,
        helperRunning: !!helper?.running,
        modernStandby: caps?.modernStandby === true
      }
    },
    claim: (v) => data()?.folder.setInstalling(v),
    install: () => !!updates?.install('night', 'hidden'),
    log: (level, msg) => log(level, msg)
  })
  if (identity.updates && app.isPackaged && process.platform === 'win32') {
    setInterval(() => void night.check(), 60_000).unref?.()
    powerMonitor.on('lock-screen', () => void night.check())
  }
  // The local plan of sessions and classes for the guard: the data folder writes it every hour. Only a computer without
  // a folder gets an empty one here – the last real plan is never written over before the folder opens (A5-02).
  // RD_TEST_KEEP_PLAN=1 (CI): the plan a test wrote for the guard stays.
  if (identity.updates && process.env.RD_TEST_KEEP_PLAN !== '1' && emptyPlanAtStart({ dataFolder: dataFolderNow(), configUnreadable: config.loadFailed != null })) {
    try {
      writePlan(userData, [])
    } catch (e) {
      log('warn', 'plan strażnika nie zapisany', e)
    }
  }

  registerIpc()
  tray = new AppTray({ title: APP_TITLE, iconDir: join(userData, 'icons'), click: () => panel?.toggle(), doubleClick: () => openMainFromIcon(), menu: trayMenu, log })
  tray.ensure()

  const startHidden = process.argv.includes(HIDDEN_ARG)
  // D1034: this computer's „Tryb” before the first window – each is made with the ground of the mode, and follows it.
  setThemeSource(prefs().theme)
  onThemeUpdated(recolorWindows)
  mainWindow = createMainWindow({
    preload,
    title: APP_TITLE,
    saved: config.get().window,
    load: loadView,
    savePlace: (place) => void config.update({ window: place }).catch(() => undefined),
    quitting: () => quitting,
    externalClose: quitFromOutside,
    log: (m) => log('info', m),
    warn: (m) => log('warn', m),
    theme: themeNow()
  })
  mainWindow.once('ready-to-show', () => {
    if (startHidden) log('info', 'start w zasobniku (uruchomienie z Windows)')
    else showMainWindow()
  })
  // D302: a bar „na wierzchu” steps aside while the main window – with the same bar at its top – is in front; under the
  // windows nothing changes. Closed only at the quit: the bar is going too.
  const mainMoved = () => {
    if (!quitting && prefs().onTop !== 'off') layoutBar()
  }
  mainWindow.on('closed', () => {
    mainWindow = null
    mainMoved()
  })
  mainWindow.on('focus', mainMoved)
  mainWindow.on('blur', mainMoved)
  mainWindow.on('hide', mainMoved)
  mainWindow.on('minimize', mainMoved)
  mainWindow.on('hide', () => mainGone('hide'))
  mainWindow.on('minimize', () => mainGone('minimize'))
  mainWindow.on('query-session-end', () => onSystemEnd(false))
  mainWindow.on('session-end', () => onSystemEnd(true))

  bar = new DesktopBar(preload, loadView, themeNow())
  bar.onExternalClose = quitFromOutside
  bar.onSystemEnd(onSystemEnd)
  // The bar's view reloaded mid-drag (no crash, no end from the page): the drag is over, the bar lays out again.
  bar.webContents?.on('did-start-loading', () => {
    if (!barDrag) return
    dropBarDrag()
    layoutBar()
  })
  panel = new IconPanel(preload, loadView, {
    place: (height, cursor) => {
      const all = displays()
      const icon = tray?.bounds() ?? null
      // The display the panel opens on – the same one its rectangle is put on (an icon under the arrow: the cursor's).
      const wa = panelDisplay(icon, cursor, all).workArea
      const width = Math.floor(Math.min(480 * prefs().zoom, wa.width - 16))
      return panelRect(icon, cursor, all, { width, height: Math.min(height, wa.height) })
    },
    helperRunning: () => !!helper?.running,
    hideFromCapture: () => prefs().hideFromCapture,
    stayOnTop: () => prefs().onTop === 'barPanel',
    log: (m) => log('info', `panel: ${m}`),
    theme: themeNow
  })
  panel.onExternalClose = quitFromOutside
  panel.onSystemEnd(onSystemEnd)

  sound = new SoundWindow(preload, loadView)
  sound.onExternalClose = quitFromOutside
  quick = new QuickWindow(preload, loadView, {
    zoom: () => prefs().zoom,
    hideFromCapture: () => prefs().hideFromCapture,
    changed: (s) => broadcast(CH.onQuickShortcut, s),
    log: (m) => log('info', m),
    theme: themeNow
  })
  quick.onExternalClose = quitFromOutside
  // D1116: a pressed one is a click of the bar's button on view – no window comes up by it, no notification.
  barKeys = new BarKeys({ press: (k) => void widget.key(k), changed: (s) => broadcast(CH.onBarShortcuts, s), log: (m) => log('info', m) })
  setShortcuts(prefs())
  // A shortcut another program held at the start is tried again now and then (T759).
  quickRetry = setInterval(() => {
    quick?.retry()
    barKeys?.retry()
  }, QUICK_RETRY_MS)
  quickRetry.unref?.()
  showWidget(widgetView())
  widget.start()

  screen.on('display-metrics-changed', () => {
    tray?.refresh()
    layoutBar()
  })
  screen.on('display-added', () => layoutBar())
  screen.on('display-removed', () => layoutBar())
  powerMonitor.on('resume', () => {
    layoutBar()
    data()?.resume()
  })
  powerMonitor.on('unlock-screen', () => {
    layoutBar()
    data()?.unlock()
  })
  powerMonitor.on('suspend', () => data()?.suspend())
  powerMonitor.on('lock-screen', () => data()?.lock())

  await judgePreviousRun(banner?.kind === 'unfinished' ? banner.version : null)
  if (quitting) return
  // The folder opens beside the rest of the start (a slow folder never holds the updates or an address back).
  const folderNow = dataFolderNow()
  if (folderNow && thisComputer) void hub?.open(folderNow)
  if (banner) log('warn', `aktualizacja do ${banner.version}: ${banner.kind === 'failed' ? 'nie udała się' : 'nie dokończyła się'}`)
  updates.init(banner, whatsNew())
  banner = null
  // The version before this one stays the folder's until the backup before the update is there (A3-17).
  if (config.get().updates.lastRunVersion !== app.getVersion() && !config.loadFailed) {
    const u = config.get().updates
    void config.update({ updates: { ...u, lastRunVersion: app.getVersion(), dataVersion: u.dataVersion ?? u.lastRunVersion, notesSeen: notesSeenAt(u, app.getVersion()) } })
  }
  // Started by the autostart with a downloaded update: the guard installs it at the start of Windows – unless its entry is
  // switched off in Task Manager (the guard's answer is waited for, at most 15 s).
  if (startHidden && (await updates.atAutostart(() => quitting))) return
  if (quitting) return
  handleArgv(process.argv, true)
}

// The windows are hidden, never closed, while the app runs: this fires only when it quits.
app.on('window-all-closed', () => {
  if (!quitting) quitApp()
})

app.on('before-quit', (e) => {
  quitting = true
  quitStartedAt ??= Date.now()
  if (bar) bar.quitting = true
  if (panel) panel.quitting = true
  if (sound) sound.quitting = true
  if (quick) quick.quitting = true
  // The data folder closes first, by any way out (its journal is on the disk already: this writes what OneDrive can take
  // now and the presence „closed”), also while it is still opening – once, with a limit of time, and never at the end of
  // the Windows session, which the app does not hold up.
  if (hub && (hub.service || hub.status === 'opening') && !sessionEnding && !dataClosing) {
    dataClosing = true
    e.preventDefault()
    // A folder that is not there: the app does not wait for it – it says what will be written on its return (spec
    // „N zmian zapisze się po powrocie folderu … nic nie udaje sukcesu”, A3-07).
    // Whether the folder is there is looked at now (the last check may be 15 s old).
    const f = hub.service?.folder
    const dir = dataFolderNow()
    const say = f && dir ? quitNotice(f.unsynced, existsSync(dir)) : null
    if (say) notify({ id: `unsynced:${Date.now()}`, title: 'Folder danych niedostępny', body: say, line: null, day: null }, log)
    void Promise.race([hub.close('quit'), new Promise((r) => setTimeout(r, QUIT_DATA_CLOSE_MS))])
      .catch((err) => log('warn', 'zamykanie folderu danych', err))
      .finally(() => app.quit())
  }
})

app.on('will-quit', () => {
  // Closed by a hand-run installer – also one that came while „Zakończ” waited for the data folder: it installs itself, and
  // the install helper of a ready download does not stop at its mutex (it would show its window beside it). Your own
  // taskkill is an ordinary exit.
  const byInstaller = closedByInstaller(closedFromOutside, life.installerMarker(), Date.now(), quitStartedAt)
  if (byInstaller) log('info', 'zamknięte przez instalator')
  // A ready download installs at the full exit (never at the end of the Windows session nor when an installer closed it).
  // Whatever fails there is logged: the rest of the way out – the record of closing above all – always runs (A5-11).
  try {
    updates?.onQuit(sessionEnding, byInstaller)
  } catch (e) {
    log('error', 'instalacja przy wyjściu nie wystartowała', e)
  }
  power.stop()
  oneDrive.stop()
  widget.stop()
  sound?.destroy()
  // The global shortcut given back to Windows; no retry after it.
  if (quickRetry) clearInterval(quickRetry)
  quickRetry = null
  barKeys?.stop()
  quick?.destroy()
  helper?.stop()
  worker.stop()
  if (!sessionEnding) life.close(byInstaller ? 'installer' : 'quit')
  // Not „koniec pracy”: that is the button of the day (F2).
  log('info', 'aplikacja zamknięta')
  flushLog()
})

process.on('uncaughtException', (e) => log('error', 'nieobsłużony wyjątek w procesie głównym', e))
process.on('unhandledRejection', (reason) => log('error', 'nieobsłużone odrzucenie w procesie głównym', reason))
app.on('render-process-gone', (_e, contents, details) => {
  log('error', `okno przestało działać (${viewOf(contents)}): ${details.reason}, kod ${details.exitCode}`)
  // The bar's drag ends with its view: the layout is free again.
  if (viewOf(contents) === 'bar') dropBarDrag()
  if (details.reason !== 'clean-exit' && !quitting && !contents.isDestroyed()) contents.reload()
})
// A window that stops answering leaves a line in the log, for every window (the bar and the panel too).
app.on('browser-window-created', (_e, win) => {
  win.on('unresponsive', () => log('warn', `okno nie odpowiada: ${win.getTitle()}`))
  win.on('responsive', () => log('info', `okno znów odpowiada: ${win.getTitle()}`))
})
app.on('child-process-gone', (_e, details) => log('warn', `proces pomocniczy Electrona zakończył się: ${details.type} ${details.name ?? ''} ${details.reason}, kod ${details.exitCode}`))

// Test hooks of CI (RD_TEST_CRASH): a crash of the main process, the renderer or the GPU – only the first is a crash.
if (process.env.RD_TEST_CRASH) {
  app.whenReady().then(() =>
    setTimeout(() => {
      const kind = process.env.RD_TEST_CRASH
      log('info', `RD_TEST_CRASH=${kind}`)
      if (kind === 'main') process.crash()
      else if (kind === 'renderer') mainWindow?.webContents.forcefullyCrashRenderer()
      else if (kind === 'gpu') void new BrowserWindow({ show: false }).loadURL('chrome://gpucrash').catch(() => undefined)
    }, Number(process.env.RD_TEST_CRASH_MS) || 3000)
  )
}

main().catch((e) => {
  log('error', 'start aplikacji nie udał się', e)
  flushLog()
  app.exit(1)
})
