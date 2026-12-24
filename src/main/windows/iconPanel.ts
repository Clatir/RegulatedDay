/**
 * The icon's panel (spec „Widget”): opened by a click of the icon or of a notification, by the icon (or the cursor),
 * always inside the work area. It closes when the window in the foreground changes – also a click elsewhere – except to
 * the shell's windows (the taskbar, the hidden icons' arrow, the notifications) and except the first 500 ms after it
 * opened; when the icon is clicked while it is open; on Esc and on its „×” (with Shift the app ends); after 60 s untouched, counted only while the cursor is
 * outside it and nothing is unfolded. Losing the focus alone closes it only while the helper does not run. It never
 * opens by itself, and a click of the icon right after such a closing does not open it again. Never destroyed.
 */
import { BrowserWindow, screen } from 'electron'
import type { Rect } from '@shared/bounds'
import type { PanelOpening } from '@shared/api'
import type { PanelTarget } from '@shared/protocol'
import { windowBackground, type Theme } from '@shared/theme'
import { windowArgs } from '@shared/clockArg'
import { keepOnPage } from './navigation'

export const PANEL_GRACE_MS = 500
export const PANEL_IDLE_MS = 60_000
/** A click of the icon this soon after the panel closed itself does not reopen it (the click that closed it). */
export const REOPEN_BLOCK_MS = 500

/**
 * Losing the focus closes the panel only without the helper (with it, the change of the foreground window decides – a
 * notification's click may leave the panel without the focus at all), never in its first 500 ms, and never while it is
 * kept on top (D291): then it stays until you close it (A4-08).
 */
export const closesOnBlur = (o: { helperRunning: boolean; stayOnTop: boolean; sinceOpenMs: number }): boolean => !o.helperRunning && !o.stayOnTop && o.sinceOpenMs > PANEL_GRACE_MS

/**
 * How the panel's closing asked by a window goes (D558, T1974): Esc (no argument), „×” (`x`) hide the panel; „×” with Shift
 * (`quit`) ends the app – only from the panel's own window, another one only hides the panel (and the log says so).
 */
export function panelCloseOf(how: unknown, from: string): { why: string; quit: boolean } {
  if (how === 'quit') return from === 'panel' ? { why: '× z Shift – wyjście', quit: true } : { why: `× z Shift – odmowa wyjścia (okno ${from})`, quit: false }
  return { why: how === 'x' ? '×' : 'Esc', quit: false }
}

export interface PanelDeps {
  /** The rectangle to open at for a content height (CSS px); `cursor` – where it was when the panel opened. */
  place: (height: number, cursor: { x: number; y: number }) => Rect
  helperRunning: () => boolean
  /** Out of recordings and screen sharing (this computer's setting, on by default). */
  hideFromCapture: () => boolean
  /** „Zawsze na wierzchu” with the panel (D291): it stays on top until you close it (no closing by the foreground or 60 s). */
  stayOnTop?: () => boolean
  log: (msg: string) => void
  /** The mode now (D1034) – the window's ground before its page paints. */
  theme?: () => Theme
}

export class IconPanel {
  private readonly win: BrowserWindow
  private openedAt = 0
  private closedAt = 0
  private touchedAt = 0
  private unfolded = false
  private contentHeight = 320
  /** The cursor when the panel opened: by it the panel keeps its place (icon under the hidden icons' arrow) as it grows. */
  private cursorAtOpen = { x: 0, y: 0 }
  private idleTimer: NodeJS.Timeout | null = null
  quitting = false
  onExternalClose: (() => void) | null = null

  constructor(
    preload: string,
    load: (win: BrowserWindow) => Promise<void>,
    private readonly d: PanelDeps
  ) {
    this.win = new BrowserWindow({
      show: false,
      frame: false,
      type: 'toolbar',
      skipTaskbar: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      thickFrame: false,
      backgroundColor: windowBackground('panel', d.theme?.() ?? 'light'),
      title: 'Regulated Day – panel',
      webPreferences: {
        preload,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
        additionalArguments: windowArgs('panel')
      }
    })
    // A file or a link dropped on it never loads in it, no window opens from it (as every window, T755).
    keepOnPage(this.win.webContents)
    this.win.on('page-title-updated', (e) => e.preventDefault())
    this.win.on('blur', () => {
      if (closesOnBlur({ helperRunning: this.d.helperRunning(), stayOnTop: this.d.stayOnTop?.() === true, sinceOpenMs: Date.now() - this.openedAt })) this.close('utrata fokusu')
    })
    this.win.on('close', (e) => {
      if (this.quitting) return
      e.preventDefault()
      // Open, its close is yours (Alt+F4): only the panel goes. Hidden, nobody could click it – a close from outside (an
      // installer, taskkill) ends the app (A4-05).
      const open = this.isOpen
      this.close(open ? 'Alt+F4' : 'zamknięcie okna')
      if (!open) this.onExternalClose?.()
    })
    void load(this.win)
  }

  /** The mode changed (D1034): the window's ground of it – what shows before and around its page. */
  recolor(theme: Theme): void {
    if (!this.win.isDestroyed()) this.win.setBackgroundColor(windowBackground('panel', theme))
  }

  /** The end of the Windows session, in this window too; `ending`: it ends (else only asked). */
  onSystemEnd(cb: (ending: boolean) => void): void {
    this.win.on('query-session-end', () => cb(false))
    this.win.on('session-end', () => cb(true))
  }

  /** False once the window is destroyed too (at the quit; the helper's events still come after it). */
  get isOpen(): boolean {
    return !this.win.isDestroyed() && this.win.isVisible()
  }

  get hwnd(): string {
    if (this.win.isDestroyed()) return '0'
    const buf = this.win.getNativeWindowHandle()
    return buf.length >= 8 ? buf.readBigUInt64LE(0).toString() : String(buf.readUInt32LE(0))
  }

  /** null once the window is destroyed (at the quit; the helper's last status comes after it). */
  get webContents(): Electron.WebContents | null {
    return this.win.isDestroyed() ? null : this.win.webContents
  }

  get bounds(): Rect {
    return this.win.isDestroyed() ? { x: 0, y: 0, width: 0, height: 0 } : this.win.getBounds()
  }

  /** A click of the icon: open, or close when open – but not right after the panel closed itself. */
  toggle(target: PanelTarget | null = null): void {
    if (this.isOpen) return this.close('kliknięcie ikony')
    if (Date.now() - this.closedAt < REOPEN_BLOCK_MS) return
    this.open(target)
  }

  open(target: PanelTarget | null = null): void {
    if (this.win.isDestroyed()) return
    const reopened = !this.isOpen
    this.cursorAtOpen = screen.getCursorScreenPoint()
    const r = this.d.place(this.contentHeight, this.cursorAtOpen)
    this.win.setBounds(r)
    this.win.setContentProtection(this.d.hideFromCapture())
    this.openedAt = Date.now()
    this.touchedAt = this.openedAt
    // A new opening: its page folds (C8). Asked again while open: nothing folds – what is unfolded keeps the 60 s from running.
    if (reopened) this.unfolded = false
    // Said at every opening (also without a line); only one of a hidden panel folds what stayed unfolded when it hid (C8) –
    // asked again while open (a notification's click), what you unfolded or typed now stays.
    const opening: PanelOpening = { target, reopened }
    this.win.webContents.send('rd:panelTarget', opening)
    // Opened by your click: shown on top with the focus (an exception of D229); Windows may refuse the focus after a
    // notification's click – the panel is there anyway, and the foreground's change still closes it. With „Zawsze na
    // wierzchu” for the panel (D291) it stays on top until you close it.
    this.win.setAlwaysOnTop(this.d.stayOnTop?.() === true)
    this.win.show()
    this.win.focus()
    this.armIdle()
    this.d.log(`panel otwarty${target?.line ? ` (linia ${target.line})` : ''}`)
  }

  close(why: string): void {
    if (!this.isOpen) return
    this.win.hide()
    this.closedAt = Date.now()
    if (this.idleTimer) clearInterval(this.idleTimer)
    this.idleTimer = null
    this.d.log(`panel zamknięty: ${why}`)
  }

  /** The window in the foreground changed (the helper's event). */
  foreground(hwnd: string, shell: boolean): void {
    if (!this.isOpen || hwnd === this.hwnd || shell || this.d.stayOnTop?.() === true) return
    if (Date.now() - this.openedAt <= PANEL_GRACE_MS) return
    this.close('zmiana okna na pierwszym planie')
  }

  /** A move or a key in the panel; `unfolded`: a group or the variants are open. */
  touch(unfolded?: boolean): void {
    this.touchedAt = Date.now()
    if (unfolded !== undefined) this.unfolded = unfolded
  }

  /** The content's height changed (CSS px): the panel keeps its place by the icon. */
  layout(height: number, zoom: number, unfolded: boolean): void {
    this.contentHeight = Math.ceil(height * zoom)
    this.unfolded = unfolded
    if (this.isOpen) this.win.setBounds(this.d.place(this.contentHeight, this.cursorAtOpen))
  }

  private armIdle(): void {
    if (this.idleTimer) clearInterval(this.idleTimer)
    this.idleTimer = setInterval(() => {
      if (!this.isOpen) return
      const c = screen.getCursorScreenPoint()
      const b = this.win.getBounds()
      const inside = c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height
      if (inside || this.unfolded || this.d.stayOnTop?.() === true) {
        this.touchedAt = Date.now()
        return
      }
      if (Date.now() - this.touchedAt >= PANEL_IDLE_MS) this.close('60 s bez dotknięcia')
    }, 1000)
    this.idleTimer.unref?.()
  }
}
