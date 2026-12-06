/**
 * The one name of the quick capture (D961, UX-WSP-1): „Do Skrzynki” – the window of a computer, the phone's sheet, the bar's button „+ Do Skrzynki”,
 * the „+” of the phone's menu, the shortcuts, the settings and the logs (it was „Szybki wpis”, „szybki zapis”, „Do skrzynki”, „+ Skrzynka”). The names
 * in the code (`quickAdd`, `QuickApp`, …) stay. Plain words, no imports: the window „Do Skrzynki”, the bar and the phone take them alike.
 */

/** The name of the capture: the window's label and title, the phone's sheet, the shortcut. */
export const QUICK_NAME = 'Do Skrzynki'
/** Its button in the bar (every mode, D402) – the window's bar, the icon's panel, the desktop bar. */
export const QUICK_BUTTON_TEXT = `+ ${QUICK_NAME}`
/** D985: the grey line under the field of the window of a computer while nothing else is said there – the words it reads at the end of a title. */
export const QUICK_WORDS_HINT = '!jutro – termin · @pt – dzień · 30m – czas'
/** D985: what the window of a computer says for the half second after Enter saved, before it hides (`QUICK_SAVED_MS`). */
export const QUICK_SAVED_MARK = '✓ W Skrzynce'
/** D985: how long „✓ W Skrzynce” stands under the field after Enter saved – the main process hides the window then (`QuickWindow.closeSoon`); the page drops the mark at its `blur` (`QuickApp`). */
export const QUICK_SAVED_MS = 500
/**
 * T5375: the page's own end of „✓” comes this much after `QUICK_SAVED_MS` – only a spare for a hidden window that got no `blur` (the E2E's
 * emulated focus). The main process hides the window late when busy (`widget.quickSaid` → refresh): the field stays read-only till then (T5369).
 */
export const QUICK_SAVED_SPARE_MS = 1000
