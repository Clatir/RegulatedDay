/**
 * The mode of the look 6a in the settings of this computer and in the main process (D1032, D1034): „Tryb” (Systemowy / Jasny /
 * Ciemny, the system's by default) and „Pasy energii przy osi” (off by default) checked like every setting; the choice handed to
 * Chromium (`nativeTheme.themeSource`); every window made with the ground of the mode, and the main window, the icon's panel and
 * „Do Skrzynki” repainted when it changes – the desktop bar keeps the ground it was made with (D229). Electron faked.
 */
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_MACHINE_PREFS, machinePrefsFrom, patchMachinePrefs } from '@shared/machine'
import { THEME_TOKENS } from '@shared/theme'

const display = { id: 1, label: 'Dell', bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 }, scaleFactor: 1, size: { width: 1920, height: 1080 } }
const native = vi.hoisted(() => ({ themeSource: 'system' as string, shouldUseDarkColors: false, listeners: [] as Array<() => void> }))

vi.mock('electron', () => {
  class BrowserWindow {
    grounds: string[] = []
    webContents = { setWindowOpenHandler() {}, on() {}, send() {} }
    constructor(public o: { backgroundColor?: string }) {}
    on() {}
    isDestroyed() {
      return false
    }
    isVisible() {
      return false
    }
    setBounds() {}
    setBackgroundColor(c: string) {
      this.grounds.push(c)
    }
    destroy() {}
  }
  const nativeTheme = {
    get themeSource() {
      return native.themeSource
    },
    set themeSource(v: string) {
      native.themeSource = v
      native.shouldUseDarkColors = v === 'dark'
    },
    get shouldUseDarkColors() {
      return native.shouldUseDarkColors
    },
    on: (_: string, cb: () => void) => void native.listeners.push(cb)
  }
  return { BrowserWindow, nativeTheme, globalShortcut: { register: () => true, unregister: () => undefined }, screen: { getPrimaryDisplay: () => display, getAllDisplays: () => [display], getCursorScreenPoint: () => ({ x: 0, y: 0 }) } }
})

const { createMainWindow } = await import('../../src/main/windows/mainWindow')
const { DesktopBar } = await import('../../src/main/windows/desktopBar')
const { IconPanel } = await import('../../src/main/windows/iconPanel')
const { QuickWindow } = await import('../../src/main/windows/quickWindow')
const { onThemeUpdated, setThemeSource, themeNow } = await import('../../src/main/windows/windowTheme')

type Fake = { o: { backgroundColor?: string }; grounds: string[] }
const winOf = (w: unknown): Fake => (w as { win: Fake }).win

describe('ustawienia: tryb i pasy energii przy osi (D1032, D1034)', () => {
  it('domyślnie Systemowy i pasy przy osi wyłączone', () => {
    expect(DEFAULT_MACHINE_PREFS.theme).toBe('system')
    expect(DEFAULT_MACHINE_PREFS.energyLanes).toBe(false)
    expect(machinePrefsFrom({})).toMatchObject({ theme: 'system', energyLanes: false })
  })

  it('każdy z trzech trybów zostaje; nieznana wartość – domyślna, nigdy błąd startu', () => {
    for (const theme of ['system', 'light', 'dark'] as const) expect(machinePrefsFrom({ theme }).theme).toBe(theme)
    for (const theme of ['lofi', 'Dark', 1, null, true]) expect(machinePrefsFrom({ theme }).theme).toBe('system')
    expect(machinePrefsFrom({ energyLanes: true }).energyLanes).toBe(true)
    expect(machinePrefsFrom({ energyLanes: 'tak' }).energyLanes).toBe(false)
  })

  it('zmiana z okna: sprawdzona – zła wartość odrzucona, reszta ustawień nietknięta', () => {
    const dark = patchMachinePrefs(DEFAULT_MACHINE_PREFS, { theme: 'dark', energyLanes: true })
    expect(dark).toMatchObject({ theme: 'dark', energyLanes: true, brightness: DEFAULT_MACHINE_PREFS.brightness })
    expect(patchMachinePrefs(dark, { theme: 'sepia' }).theme).toBe('system')
    expect(patchMachinePrefs(dark, { energyLanes: 0 }).energyLanes).toBe(false)
  })
})

describe('tryb w procesie głównym (nativeTheme)', () => {
  it('wybór idzie do Chromium (themeSource); tryb rysowany to jego rozstrzygnięcie; ten sam wybór drugi raz nic nie zmienia', () => {
    native.themeSource = 'system'
    native.shouldUseDarkColors = false
    expect(themeNow()).toBe('light')
    expect(setThemeSource('dark')).toBe(true)
    expect(native.themeSource).toBe('dark')
    expect(themeNow()).toBe('dark')
    expect(setThemeSource('dark')).toBe(false)
    expect(setThemeSource('system')).toBe(true)
  })

  it('zmiana systemu albo wyboru (zdarzenie updated) woła odmalowanie okien', () => {
    const cb = vi.fn()
    onThemeUpdated(cb)
    for (const l of native.listeners) l()
    expect(cb).toHaveBeenCalledTimes(1)
  })
})

describe('tło okien według trybu (D1034)', () => {
  const load = async () => undefined

  it('okno główne – tło trybu; pasek, panel ikony i „Do Skrzynki” – panel trybu', () => {
    for (const theme of ['light', 'dark'] as const) {
      const main = createMainWindow({ preload: '', title: 'RD', saved: null, load, savePlace: () => undefined, quitting: () => false, externalClose: () => undefined, log: () => undefined, warn: () => undefined, theme }) as unknown as Fake
      expect(main.o.backgroundColor, theme).toBe(THEME_TOKENS[theme].bg)
      expect(winOf(new DesktopBar('', load, theme)).o.backgroundColor, theme).toBe(THEME_TOKENS[theme].panel)
      expect(winOf(new IconPanel('', load, { place: () => ({ x: 0, y: 0, width: 300, height: 300 }), helperRunning: () => true, hideFromCapture: () => true, log: () => undefined, theme: () => theme })).o.backgroundColor, theme).toBe(THEME_TOKENS[theme].panel)
      expect(winOf(new QuickWindow('', load, { zoom: () => 1, hideFromCapture: () => true, changed: () => undefined, log: () => undefined, theme: () => theme })).o.backgroundColor, theme).toBe(THEME_TOKENS[theme].panel)
    }
  })

  it('panel ikony i „Do Skrzynki” przemalowują tło przy zmianie trybu', () => {
    const panel = new IconPanel('', load, { place: () => ({ x: 0, y: 0, width: 300, height: 300 }), helperRunning: () => true, hideFromCapture: () => true, log: () => undefined, theme: () => 'light' })
    const quick = new QuickWindow('', load, { zoom: () => 1, hideFromCapture: () => true, changed: () => undefined, log: () => undefined, theme: () => 'light' })
    panel.recolor('dark')
    quick.recolor('dark')
    expect(winOf(panel).grounds).toEqual([THEME_TOKENS.dark.panel])
    expect(winOf(quick).grounds).toEqual([THEME_TOKENS.dark.panel])
  })

  it('pasek pulpitu nie ma odmalowania – jego okno zmienia tylko apply (D229), stronę maluje jego strona', () => {
    expect('recolor' in DesktopBar.prototype).toBe(false)
  })
})
