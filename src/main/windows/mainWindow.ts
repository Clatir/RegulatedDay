// adapted from FI src/main/index.ts @ de81f2b (createWindow)
/**
 * The main window: at least 1024×700 (or the whole work area when it is smaller – the content then scrolls vertically),
 * its place kept for this computer and brought back to a visible screen. Closing it hides the app to the tray; the
 * icon and the desktop bar keep working. Its renderer is not throttled in the background: it works hidden in the tray
 * too (spec „Baza kodu i technika”). A close from outside while it is hidden (an installer's taskkill) quits the app.
 */
import { BrowserWindow } from 'electron'
import { minimumSize, windowBounds } from '@shared/bounds'
import type { WindowPlace } from '@shared/config'
import { errorToastLine } from '@shared/errorToast'
import { windowBackground, type Theme } from '@shared/theme'
import { displays, primaryDisplay } from '../displays'
import { windowArgs } from '@shared/clockArg'
import { keepOnPage } from './navigation'

export interface MainWindowDeps {
  preload: string
  title: string
  saved: WindowPlace | null
  load: (win: BrowserWindow) => Promise<void>
  savePlace: (place: WindowPlace) => void
  /** Quitting for real: closing the window closes it. */
  quitting: () => boolean
  /** A close from outside while hidden: quit the app. */
  externalClose: () => void
  log: (msg: string) => void
  /** A line of main.log at `warn` – a red toast of the window (T5203). */
  warn: (msg: string) => void
  /** The mode at the window's making (D1034): its ground before the page paints (`windowTheme.ts`); later changes – `setBackgroundColor`. */
  theme?: Theme
}

/** Main windows to maximize at their first showing (kept maximized when last closed to the tray). */
const maximizeAtShow = new WeakSet<BrowserWindow>()

/** Shows the main window – the first time maximized when it was so (maximize() shows it). */
export function revealMainWindow(win: BrowserWindow): void {
  if (maximizeAtShow.delete(win)) win.maximize()
  else win.show()
}

export function createMainWindow(d: MainWindowDeps): BrowserWindow {
  const primary = primaryDisplay()
  const all = displays()
  const bounds = windowBounds(d.saved, all.map((x) => x.workArea), primary.workArea)
  const min = minimumSize(primary.workArea)
  const win = new BrowserWindow({
    ...bounds,
    minWidth: min.width,
    minHeight: min.height,
    show: false,
    backgroundColor: windowBackground('main', d.theme ?? 'light'),
    title: d.title,
    autoHideMenuBar: true,
    webPreferences: {
      preload: d.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false,
      additionalArguments: windowArgs('main')
    }
  })
  // A work area smaller than the minimum (RD_WORK_AREA in tests): the window takes it whole.
  if (bounds.width > primary.workArea.width || bounds.height > primary.workArea.height || process.env.RD_WORK_AREA) {
    win.setBounds({ ...primary.workArea })
  }
  // Maximized at its first showing, never now: maximize() shows a hidden window – a start in the tray would open it (A4-02).
  if (d.saved?.maximized && !process.env.RD_WORK_AREA) maximizeAtShow.add(win)
  keepOnPage(win.webContents)
  // T5203: every red toast of the window in main.log – the page says it to its console with a mark (Electron 44: the details object).
  win.webContents.on('console-message', (e) => {
    const line = errorToastLine(e.message)
    if (line) d.warn(line)
  })
  // The window keeps its own title (the identity's name), not the page's.
  win.on('page-title-updated', (e) => e.preventDefault())
  const place = () => {
    const b = win.getNormalBounds()
    // Never shown since a start in the tray: still maximized for its first showing.
    d.savePlace({ ...b, maximized: win.isMaximized() || maximizeAtShow.has(win) })
  }
  // Shown to you – minimized too – or hidden in the tray (a hidden window keeps its minimized state).
  let shown = false
  win.on('show', () => void (shown = true))
  // A restore shows a hidden, minimized window without 'show'.
  win.on('restore', () => void (shown = true))
  win.on('hide', () => void (shown = false))
  win.on('close', (e) => {
    if (d.quitting()) {
      place()
      return
    }
    e.preventDefault()
    // Minimized, it is no hidden window (Electron's `isVisible` is false for it on Windows): its close from the taskbar is
    // yours. Hidden after a minimize it stays minimized – only `shown` tells the two apart.
    if (!win.isVisible() && !(shown && win.isMinimized())) {
      // Nobody can click the close of a hidden window: an installer or taskkill asks the app to end.
      d.log('okno ukryte dostało polecenie zamknięcia z zewnątrz – kończę pracę')
      d.externalClose()
      return
    }
    place()
    win.hide()
    d.log('okno ukryte w zasobniku')
  })
  void d.load(win)
  return win
}
