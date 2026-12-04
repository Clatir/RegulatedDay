/**
 * T5203: a trace of every red toast in main.log. The window says it to its console with this mark at the start (`store/ui.ts` `toast`),
 * the main process hears the console of the main window and writes the line (`windows/mainWindow.ts`) – what you saw and on which screen,
 * so a report „a red message came up” can be told from the log afterwards.
 *
 * T5208: never the content of a record (the log's rule): a red toast quotes names of blocks, routines and subcategories, a text typed into
 * a field and raw messages of exceptions. Every fragment in quotes becomes „…”, everything that looks like a path of a file `<ścieżka>` –
 * in the window already (the console never hears the words), and once more in the main process (a message without it).
 */

/** The mark a console message of a red toast starts with. */
export const ERROR_TOAST_MARK = '[rd-dymek]'

/** The most characters of a toast's words in the log (a toast may carry an error's whole message). */
const TEXT_MAX = 300

/** In quotes: „…” (closed by ” “ " – or by the end, cut), “…”, «…», ‘…’, and the straight "…" and '…' (closed only). */
const QUOTED = /„[^”“"]*(?:[”“"]|$)|“[^”]*(?:”|$)|«[^»]*(?:»|$)|‘[^’]*(?:’|$)|"[^"]*"|'[^']*'/g

/**
 * A path: `X:\…` (or `X:/…`), `\\server\…`, `/a/…` or `~/a/…` (not inside a word, a URL or a fraction – `days/2026`, `1/2`, `https://…`
 * stay). It runs on over spaces (a folder „Jan Kowalski”) to what ends a path in a sentence: „ – ”, a comma, a semicolon, a bracket or a
 * dot, colon, „!” or „?” before a space or the end, a quote.
 */
const PATH = /(?:(?<![\p{L}\p{N}])[A-Za-z]:[\\/]|\\\\[^\s\\]+\\|(?<![\p{L}\p{N}_:/.~])~?\/[^\s/]+\/)(?:(?!\s[–—-]\s|[,;)](?:\s|$)|[.:!?](?:\s|$)|["'„”“«»‘’<>|]).)*/gu

/** The words of a toast fit for the log: one line, quotes → „…”, paths → `<ścieżka>` (T5208). The same words again give the same. */
export function maskToastText(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ').replace(QUOTED, '„…”').replace(PATH, '<ścieżka>')
}

/** What the window says to its console: the mark, the screen, the words of the toast – masked (T5208). */
export const errorToastMessage = (screen: string, text: string): string => `${ERROR_TOAST_MARK} ${screen}: ${maskToastText(text)}`

/** The line of main.log for a console message of the window – null: not a red toast's. One line, masked again, the words cut to `TEXT_MAX`. */
export function errorToastLine(message: string): string | null {
  if (!message.startsWith(`${ERROR_TOAST_MARK} `)) return null
  const said = maskToastText(message.slice(ERROR_TOAST_MARK.length + 1))
  if (!said) return null
  return `okno: czerwony dymek – ${said.length > TEXT_MAX ? `${said.slice(0, TEXT_MAX)}…` : said}`
}
