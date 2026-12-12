/**
 * The mode of the windows in the main process (D1034): this computer's choice handed to Chromium (`nativeTheme.themeSource` –
 * the pages' `prefers-color-scheme` follows it too), the mode it resolves to with the system's, and the windows' ground of it
 * (`windowBackground` – what a window shows before its page paints). The pages set their own look (`store/machine.ts`).
 */
import { nativeTheme } from 'electron'
import type { Theme, ThemePref } from '@shared/theme'

/** The mode drawn now: the choice resolved by Chromium with the system's (Windows' „Tryb aplikacji”). */
export const themeNow = (): Theme => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light')

/** Hands the choice to Chromium; true – it changed. */
export function setThemeSource(pref: ThemePref): boolean {
  if (nativeTheme.themeSource === pref) return false
  nativeTheme.themeSource = pref
  return true
}

/** The system's mode or the choice changed (Electron's `updated`): `cb` repaints the windows' ground. */
export function onThemeUpdated(cb: () => void): void {
  nativeTheme.on('updated', cb)
}
