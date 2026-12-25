// adapted from FI src/renderer/store/machine.ts @ de81f2b
/**
 * This computer's settings in every window: the mode of the look (`data-theme` on `<html>`, D1034), the brightness (the theme's
 * variables, dark mode only), the animations; the scale is set by the main process on every window at once (setZoomFactor).
 * The phone always follows its system's mode (its prefs are never asked).
 */
import { create } from 'zustand'
import { DEFAULT_MACHINE_PREFS, type MachinePrefs } from '@shared/machine'
import { resolveTheme, themeColor, themeVars, type Theme } from '@shared/theme'

export const useMachine = create<{ prefs: MachinePrefs; loaded: boolean }>(() => ({ prefs: DEFAULT_MACHINE_PREFS, loaded: false }))

/** The mode drawn now – for the code that colours by it (`blockFill`, `poolColor`…); the classes follow `data-theme` by themselves. */
const useThemeStore = create<{ theme: Theme }>(() => ({ theme: 'light' }))

/** The mode the window is drawn in (D1034): light or dark. */
export const useTheme = (): Theme => useThemeStore((s) => s.theme)

/** The same outside React (a drawing counted in a handler). */
export const themeNow = (): Theme => useThemeStore.getState().theme

const DARK_QUERY = '(prefers-color-scheme: dark)'

/** The system's media query, where the window has one (the tests' DOM may not). */
const systemQuery = (): MediaQueryList | null => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null)

/** The phone's page (`html[data-phone]`, TEL5): its mode is always the system's. */
const onPhone = (): boolean => document.documentElement.dataset.phone !== undefined

/** The mode for these settings: the choice of this computer resolved with the system's – on the phone the system's alone. */
export function themeOf(prefs: MachinePrefs, systemDark: boolean, phone: boolean): Theme {
  return resolveTheme(phone ? 'system' : prefs.theme, systemDark)
}

function applyLook(prefs: MachinePrefs): void {
  const root = document.documentElement
  const theme = themeOf(prefs, systemQuery()?.matches ?? false, onPhone())
  root.dataset.theme = theme
  for (const [k, v] of Object.entries(themeVars(theme, prefs.brightness))) root.style.setProperty(k, v)
  root.dataset.motion = prefs.animations ? 'on' : 'off'
  // The phone's system bars around the page (`src/mobile/index.html`) take the window's ground of the mode.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor(theme))
  if (useThemeStore.getState().theme !== theme) useThemeStore.setState({ theme })
}

let watching = false

/** The system's mode changed (Windows, iOS): the window follows it when „Systemowy” is chosen – once per window. */
function watchSystem(): void {
  if (watching) return
  const q = systemQuery()
  if (!q) return
  watching = true
  q.addEventListener('change', () => applyLook(useMachine.getState().prefs))
}

/** The look before the settings are read (the phone's start screens): the defaults – the system's mode. */
export function startLook(): void {
  applyLook(useMachine.getState().prefs)
  watchSystem()
}

export async function loadMachinePrefs(): Promise<void> {
  startLook()
  const prefs = await window.rd.prefs()
  useMachine.setState({ prefs, loaded: true })
  applyLook(prefs)
  window.rd.onPrefs((p) => {
    useMachine.setState({ prefs: p })
    applyLook(p)
  })
}

export async function setMachinePrefs(patch: Partial<MachinePrefs>): Promise<void> {
  const prefs = await window.rd.setPrefs(patch)
  useMachine.setState({ prefs })
}

/**
 * Counts the changes of what the settings' page reads from the main process by itself („Uruchamiaj z Windows”, „Instalacja w nocy”) made past
 * its own switches (Ctrl K, D1124): the page reads them again.
 */
export const useShellChanges = create<{ n: number }>(() => ({ n: 0 }))
export const shellChanged = (): void => useShellChanges.setState((s) => ({ n: s.n + 1 }))
