/**
 * The phone's keyboard from the native plugin (D954, T5240): `@capacitor/keyboard` with `resize: none` (`capacitor.config.json`) – iOS leaves the
 * web view whole and says the keyboard's height; `useKeyboardInset` (`renderer/lib`) turns it into `--kb-inset`. Where the plugin is not in the
 * app (an old shell – the web part says nothing of it, D833; the browser of the tests) – `null`: the hook reads the visual viewport.
 */
import { Capacitor } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import type { KeyboardSource } from '@renderer/lib/useKeyboardInset'
import { useTextSize } from './textSize'

/**
 * The plugin hides the form bar over the keyboard (◀ ▶ ✓) by itself – it is the system's and stays as it was. Said once at the start (T5249), before any screen
 * with a field (the connecting screen, the first copy) – not when the shell mounts; a refusal is in the log, not swallowed.
 */
export function startKeyboard(): void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('Keyboard')) return
  Keyboard.setAccessoryBarVisible({ isVisible: true }).catch((e: unknown) => console.warn('klawiatura: pasek formularza nie wrócił', e))
}

export function nativeKeyboard(): KeyboardSource | null {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('Keyboard')) return null
  return {
    subscribe(cb) {
      // The plugin's points are CSS px divided by the page's scale – the text size 115 / 130 % itself (`textSize.ts`, T5246); only the visual viewport's fallback guesses it from the screen.
      const px = (points: number) => points / useTextSize.getState().size
      // „Will” – the sheet starts moving with the keyboard; „Did” – the final height (a keyboard of another kind, a floating one).
      const handles = [
        Keyboard.addListener('keyboardWillShow', (e) => cb(px(e.keyboardHeight))),
        Keyboard.addListener('keyboardDidShow', (e) => cb(px(e.keyboardHeight))),
        Keyboard.addListener('keyboardWillHide', () => cb(0)),
        Keyboard.addListener('keyboardDidHide', () => cb(0))
      ]
      return () => {
        for (const h of handles) void h.then((x) => x.remove(), () => undefined)
      }
    }
  }
}
