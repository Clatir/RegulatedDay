/**
 * T5203: a trace of every red toast in main.log. The window says it to its console with this mark at the start (`store/ui.ts` `toast`),
 * the main process hears the console of the main window and writes the line (`windows/mainWindow.ts`) – what you saw and on which screen,
 * so a report „a red message came up” can be told from the log afterwards.
 */

/** The mark a console message of a red toast starts with. */
export const ERROR_TOAST_MARK = '[rd-dymek]'

/** The most characters of a toast's words in the log (a toast may carry an error's whole message). */
const TEXT_MAX = 300

/** What the window says to its console: the mark, the screen, the words of the toast. */
export const errorToastMessage = (screen: string, text: string): string => `${ERROR_TOAST_MARK} ${screen}: ${text}`

/** The line of main.log for a console message of the window – null: not a red toast's. One line, the words cut to `TEXT_MAX`. */
export function errorToastLine(message: string): string | null {
  if (!message.startsWith(`${ERROR_TOAST_MARK} `)) return null
  const said = message.slice(ERROR_TOAST_MARK.length + 1).replace(/\s*[\r\n]+\s*/g, ' ')
  if (!said) return null
  return `okno: czerwony dymek – ${said.length > TEXT_MAX ? `${said.slice(0, TEXT_MAX)}…` : said}`
}
