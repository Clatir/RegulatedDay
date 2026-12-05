/**
 * T5203: a trace of every red toast in main.log. The window says it to its console with this mark at the start (`store/ui.ts` `toast`),
 * the main process hears the console of the main window and writes the line (`windows/mainWindow.ts`) – what you saw and on which screen,
 * so a report „a red message came up” can be told from the log afterwards.
 *
 * T5208: never the content of a record (the log's rule): a red toast quotes names of blocks, routines and subcategories, a text typed into
 * a field and raw messages of exceptions. Every fragment in quotes becomes „…”, a path of a file (or an address) and everything after it
 * `<ścieżka>` – in the window already (the console never hears the words), and once more in the main process (a message without it). A toast
 * that names things without quotes gives its trace in words of its own (`tracedToast`).
 *
 * The phone runs this too (iOS 16.0): no lookbehind and no flag `v` in the expressions here (`checkPhoneSyntax` of `scripts/check-code.mjs`).
 */
import { oneLine } from './oneLine'

/** The mark a console message of a red toast starts with. */
export const ERROR_TOAST_MARK = '[rd-dymek]'

/** The most characters of a toast's words in the log (a toast may carry an error's whole message). */
const TEXT_MAX = 300

const QUOTE_MASK = '„…”'
const PATH_MASK = '<ścieżka>'

/** In typographic quotes: „…” (closed by ” “ " – or by the end, cut), “…”, «…», ‘…’ (each closed by its own or by the end). */
const CURLY = /„[^”“"]*(?:[”“"]|$)|“[^”]*(?:”|$)|«[^»]*(?:»|$)|‘[^’]*(?:’|$)/g

/** A letter or a digit of any script. */
const WORD = /[\p{L}\p{N}]/u
const inWord = (c: string | undefined): boolean => c != null && WORD.test(c)

/** Straight double quotes: from the first to the last (a name with a quote inside never shows its middle); a single one – to the end. */
function maskDouble(text: string): string {
  const first = text.indexOf('"')
  if (first < 0) return text
  const last = text.lastIndexOf('"')
  return `${text.slice(0, first)}${QUOTE_MASK}${last > first ? text.slice(last + 1) : ''}`
}

/**
 * Straight single quotes: only a pair out of a word – the opening `'` with no letter or digit before it, the closing one with none after it.
 * An apostrophe in a word („Jan's”, „rock'n'roll”, „users' files”) opens nothing; an opening never closed – to the end.
 */
function maskSingle(text: string): string {
  let out = ''
  let from = 0
  for (let i = text.indexOf("'"); i >= 0; i = text.indexOf("'", i + 1)) {
    if (inWord(text[i - 1])) continue
    let end = text.indexOf("'", i + 1)
    while (end >= 0 && inWord(text[end + 1])) end = text.indexOf("'", end + 1)
    out += `${text.slice(from, i)}${QUOTE_MASK}`
    if (end < 0) return out
    from = end + 1
    i = end
  }
  return out + text.slice(from)
}

/**
 * Where a path or an address begins – group 1 is what stands before it (kept). Everything from there to the end of the words is the path's
 * (round 2 of T5208: „OneDrive - Firma”, „Dokumenty. Kopia”, „Jan Kowalski, kopia” – a folder may hold anything that used to end a path in
 * a sentence). `X:\` or `X:/` not inside a word, `\\server\`, `/a/` or `//a/` not inside a word, a number or a path (`tak/nie`, `1/2`,
 * `days/2026` stay), `~/`, an address with a scheme (`https://…`, `file:///…`) and `mailto:` – an address may hold a name too.
 */
const PATH_STARTS: readonly RegExp[] = [
  /(^|[^\p{L}\p{N}])[A-Za-z]:[\\/]/u,
  /()\\\\[^\s\\]+\\/,
  /(^|[^\p{L}\p{N}_./~])\/{1,2}[^\s/]+\//u,
  /(^|[^\p{L}\p{N}_./~])~\//u,
  /()[A-Za-z][A-Za-z0-9+.-]*:\/\//,
  /(^|[^\p{L}\p{N}])mailto:/iu
]

/** The first place a path or an address begins (-1 – none). */
function pathStart(text: string): number {
  let at = -1
  for (const re of PATH_STARTS) {
    const m = re.exec(text)
    if (!m) continue
    const here = m.index + (m[1]?.length ?? 0)
    if (at < 0 || here < at) at = here
  }
  return at
}

/**
 * The words of a toast fit for the log (T5208): one line (`oneLine` – the same clean-up as the log's values), quotes → „…”, a path or an
 * address and the rest of the words → `<ścieżka>`. The same words again give the same.
 */
export function maskToastText(text: string): string {
  const quoted = maskSingle(maskDouble(oneLine(text).replace(CURLY, QUOTE_MASK)))
  const at = pathStart(quoted)
  return at < 0 ? quoted : `${quoted.slice(0, at)}${PATH_MASK}`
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
