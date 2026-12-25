/**
 * The window „Do Skrzynki” (D385, D402, D961 – one name): one small field over every window – only on your shortcut (Win+Alt+N by
 * default, changed or switched off in the settings of this computer) or your click of „+ Do Skrzynki” on the desktop bar
 * (D564 P15), an exception of D229 like „Zawsze na wierzchu” (D291). It never comes up by itself: the one way up is
 * `raise`, called only by the global shortcut registered here and by `openFromBar` (scripts/check-code.mjs checks this
 * file – show, focus and „on top” only in `raise`, `raise` only from the shortcut's callback and `openFromBar`). Enter
 * saves the task into „Skrzynka” and hides it half a second later – „✓ W Skrzynce” stands under its field meanwhile (D985, `closeSoon`) –, Esc hides it;
 * losing the focus hides it too – its text stays for the next time (the window's own state). Hidden, it is no longer on top. Never destroyed while the app runs.
 */
import { BrowserWindow, globalShortcut, screen } from 'electron'
import { CH, type QuickShortcut } from '@shared/api'
import type { MachinePrefs } from '@shared/machine'
import { QUICK_NAME, QUICK_SAVED_MS } from '@shared/quickName'
import { windowBackground, type Theme } from '@shared/theme'
import { windowArgs } from '@shared/clockArg'
import { keepOnPage } from './navigation'

/** The shortcut this computer's settings ask for: its keys, null – switched off. */
export const shortcutOf = (p: Pick<MachinePrefs, 'quickOn' | 'quickKey'>): string | null => (p.quickOn ? p.quickKey : null)

/**
 * A change of the settings that concerns the shortcut (its keys or its switch) – also the same keys typed again: it is
 * registered again then, one Windows refused before too (T759).
 */
export const touchesShortcut = (patch: unknown): boolean => !!patch && typeof patch === 'object' && ('quickKey' in patch || 'quickOn' in patch)

/** A shortcut Windows refused (another program holds it) is tried again this often while the app runs (T759). */
export const QUICK_RETRY_MS = 60_000

/** Its size (DIP, before the interface's scale) and its place: the upper third of the monitor with the cursor. */
export const QUICK_SIZE = { width: 440, height: 92 } as const
/** The most the window grows by (D1122) – a few rows of people's buttons. */
export const QUICK_GROW_MAX = 160

export interface QuickDeps {
  /** The interface's scale (90–150 %). */
  zoom: () => number
  /** Out of recordings and screen sharing (this computer's setting, on by default). */
  hideFromCapture: () => boolean
  /** The shortcut's state changed (the settings say it). */
  changed: (s: QuickShortcut) => void
  log: (msg: string) => void
  /** Electron's global shortcuts (a fake in the tests). */
  shortcuts?: Pick<typeof globalShortcut, 'register' | 'unregister'>
  /** The mode now (D1034) – the window's ground before its page paints. */
  theme?: () => Theme
}

export class QuickWindow {
  private readonly win: BrowserWindow
  private key: string | null = null
  private registered = false
  private state: QuickShortcut['state'] = 'off'
  /** The last refusal's words (an exception of `register`): said once, not at every retry. */
  private lastError: string | null = null
  /** Destroyed (the quit): nothing is registered again. */
  private destroyed = false
  /** The app quits: the window may close for real. */
  quitting = false
  /** Called when something outside closes the hidden window (an installer's taskkill): the app quits. */
  onExternalClose: (() => void) | null = null
  /** D1122: the next showing is a request's („+ Prośba do kolejki” of the desktop bar) – said to the page once. */
  private asRequest = false
  /** D1122: what the page needs over `QUICK_SIZE` (DIP before the scale) – the row of the people's buttons. */
  private extra = 0
  /** D985: the close waiting half a second after a save (`closeSoon`) – any other close or a new opening drops it. */
  private closing: ReturnType<typeof setTimeout> | null = null

  constructor(
    preload: string,
    load: (win: BrowserWindow) => Promise<void>,
    private readonly d: QuickDeps
  ) {
    this.win = new BrowserWindow({
      show: false,
      frame: false,
      // No taskbar button, no place in Alt+Tab; it takes the keys while it is shown.
      type: 'toolbar',
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      thickFrame: false,
      width: QUICK_SIZE.width,
      height: QUICK_SIZE.height,
      backgroundColor: windowBackground('quick', d.theme?.() ?? 'light'),
      title: `Regulated Day – ${QUICK_NAME}`,
      webPreferences: {
        preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
        additionalArguments: windowArgs('quick')
      }
    })
    // A file or a link dropped on it never loads in it, no window opens from it (as the main window, T755).
    keepOnPage(this.win.webContents)
    this.win.on('page-title-updated', (e) => e.preventDefault())
    this.win.on('blur', () => this.close('utrata fokusu'))
    this.win.on('close', (e) => {
      if (this.quitting) return
      e.preventDefault()
      // Open, its close is yours (Alt+F4): it only hides. Hidden, nobody could close it – one from outside ends the app.
      const open = this.isOpen
      this.close(open ? 'Alt+F4' : 'zamknięcie okna')
      if (!open) this.onExternalClose?.()
    })
    void load(this.win)
  }

  private get shortcuts(): Pick<typeof globalShortcut, 'register' | 'unregister'> {
    return this.d.shortcuts ?? globalShortcut
  }

  /** False once the window is destroyed too (at the quit). */
  get isOpen(): boolean {
    return !this.win.isDestroyed() && this.win.isVisible()
  }

  get webContents(): Electron.WebContents | null {
    return this.win.isDestroyed() ? null : this.win.webContents
  }

  /** The shortcut now, for the settings. */
  get shortcut(): QuickShortcut {
    return { key: this.key, state: this.state }
  }

  /**
   * This computer's shortcut (null – off), registered again only when it changes (or when Windows refused it before):
   * Windows refusing it (another program holds it) – `taken` (D402: „Skrót zajęty przez inny program”).
   */
  setShortcut(key: string | null): QuickShortcut {
    if (this.destroyed || (key === this.key && this.state !== 'taken')) return this.shortcut
    const was = `${this.key}|${this.state}`
    this.stop()
    this.key = key
    if (!key) this.state = 'off'
    else {
      let ok = false
      let error: string | null = null
      try {
        ok = this.shortcuts.register(key, () => this.raise('skrótem'))
      } catch (e) {
        error = `skrót ${key}: ${e instanceof Error ? e.message : String(e)}`
      }
      if (error && error !== this.lastError) this.d.log(error)
      this.lastError = error
      this.registered = ok
      this.state = ok ? 'on' : 'taken'
    }
    // Said once per change: a retry that finds it still taken writes no line and tells no window (T759).
    if (was === `${this.key}|${this.state}`) return this.shortcut
    this.d.log(this.state === 'on' ? `skrót „${QUICK_NAME}”: ${key}` : this.state === 'taken' ? `skrót „${QUICK_NAME}” ${key} zajęty przez inny program` : `skrót „${QUICK_NAME}” wyłączony`)
    this.d.changed(this.shortcut)
    return this.shortcut
  }

  /**
   * A shortcut Windows refused (`taken`) registered again – the other program may have let it go (every
   * `QUICK_RETRY_MS`, when the settings ask for its state, T759); one that works or is off – nothing changes.
   */
  retry(): QuickShortcut {
    return this.state === 'taken' ? this.setShortcut(this.key) : this.shortcut
  }

  /** The mode changed (D1034): the window's ground of it – what shows before and around its page. */
  recolor(theme: Theme): void {
    if (!this.win.isDestroyed()) this.win.setBackgroundColor(windowBackground('quick', theme))
  }

  /** The shortcut given back to Windows (the quit, a change of it). */
  stop(): void {
    if (this.registered && this.key) this.shortcuts.unregister(this.key)
    this.registered = false
  }

  /**
   * „+ Do Skrzynki” of the desktop bar clicked (D564 P15): the same window the shortcut shows – the desktop bar takes no keys
   * (D229), so its field is this window. The main process calls it only for the desktop bar's own click (`WidgetEngine`:
   * `quickOpen` from the bar's window).
   */
  openFromBar(): void {
    this.raise('przyciskiem „+ Do Skrzynki” paska pulpitu')
  }

  /** D1122: „+ Prośba do kolejki” of the desktop bar – the `openFromBar` that follows it shows the field as a request's. It raises nothing itself. */
  openAsRequest(): void {
    this.asRequest = true
  }

  /** The page is higher than `QUICK_SIZE` by `extra` (the people's buttons under the field): the window grows downwards, hidden or shown. */
  grow(extra: number): void {
    const next = Number.isFinite(extra) ? Math.max(0, Math.min(QUICK_GROW_MAX, Math.round(extra))) : 0
    if (next === this.extra) return
    this.extra = next
    if (!this.isOpen) return
    const { x, y, width } = this.win.getBounds()
    this.win.setBounds({ x, y, width, height: this.height() })
  }

  private height(): number {
    return Math.round((QUICK_SIZE.height + this.extra) * this.d.zoom())
  }

  /**
   * Your shortcut pressed or „+ Do Skrzynki” of the desktop bar clicked (the only callers – the global shortcut's callback and
   * `openFromBar`): over every window with the focus, in the upper third of the monitor with the cursor, its field taking the
   * keys. Windows lets the app that got the shortcut – or the input of your click – take the foreground.
   */
  private raise(how: string): void {
    if (this.win.isDestroyed()) return
    // Opened again within the half second after a save (D985): it stays for the next title.
    this.dropClosing()
    const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    const z = this.d.zoom()
    const width = Math.min(Math.round(QUICK_SIZE.width * z), area.width - 16)
    const height = this.height()
    this.win.setBounds({ x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + area.height / 3 - height / 2), width, height })
    this.win.setContentProtection(this.d.hideFromCapture())
    this.win.setAlwaysOnTop(true, 'floating')
    this.win.show()
    this.win.focus()
    this.win.webContents.send(CH.onQuickShown, this.asRequest)
    this.asRequest = false
    this.d.log(`okienko „${QUICK_NAME}” otwarte ${how}`)
  }

  /** Hidden – and no longer on top (Esc, saved, the focus gone). */
  close(why: string): void {
    this.dropClosing()
    if (!this.isOpen) return
    this.win.setAlwaysOnTop(false)
    this.win.hide()
    this.d.log(`okienko „${QUICK_NAME}” zamknięte: ${why}`)
  }

  /**
   * D985: Enter saved – the window hides `QUICK_SAVED_MS` later, „✓ W Skrzynce” stands under its field meanwhile (`QuickApp`). Hidden before
   * (Esc, the focus gone) – nothing more; opened again by the shortcut meanwhile – it stays open (`raise` drops the waiting close).
   */
  closeSoon(why: string): void {
    this.dropClosing()
    if (!this.isOpen) return
    this.closing = setTimeout(() => {
      this.closing = null
      this.close(why)
    }, QUICK_SAVED_MS)
  }

  /**
   * D985: what a save from the window's own field answered (`CH.quickAdd`, `CH.quickAddMany` of the view `quick`). A title saved without a question
   * – the window hides half a second later (`closeSoon`). Anything else stays under the field – a refusal, the queue's question (D601), a pasted
   * list with its „Cofnij” (N11) – and drops the hiding an earlier save still waits for: it would take the words along.
   */
  afterSave(r: { ok: boolean; asked?: boolean | undefined }, kind: 'title' | 'list'): void {
    if (kind === 'title' && r.ok && !r.asked) this.closeSoon('zapisano')
    else this.dropClosing()
  }

  private dropClosing(): void {
    if (this.closing) clearTimeout(this.closing)
    this.closing = null
  }

  destroy(): void {
    this.dropClosing()
    this.stop()
    this.destroyed = true
    if (!this.win.isDestroyed()) this.win.destroy()
  }
}
