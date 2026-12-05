/**
 * T5203: a trace of every red toast in main.log. The window says it to its console with this mark at the start (`store/ui.ts` `toast`),
 * the main process hears the console of the main window and writes the line (`windows/mainWindow.ts`) – what you saw and on which screen,
 * so a report „a red message came up” can be told from the log afterwards.
 *
 * T5208: never the content of a record (the log's rule): a red toast quotes names of blocks, routines and subcategories, a text typed into
 * a field and raw messages of exceptions. The words from the first quote to the last become „…”, a path of a file (or an address) and
 * everything after it `<ścieżka>` – in the window already (the console never hears the words), and once more in the main process (a
 * message without it). A toast that names things without quotes gives its trace in words of its own (`tracedToast`).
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

/** A quote of any kind. */
const QUOTES = '„“”«»‚‘’"\''
/** Quotes that only open a name: the last quote one of them – the name runs to the end of the words. */
const OPENING = '„‚'

/** A letter or a digit of any script. */
const WORD = /[\p{L}\p{N}]/u
const inWord = (c: string | undefined): boolean => c != null && WORD.test(c)

/**
 * Where the quoted part of the words lies (T5208, round 3): from the first quote of any kind (an apostrophe – `'` or `’` – between letters
 * or digits, „Jan's”, opens nothing) to the last one of any kind, both in it – one part, however many names (a name with a quote inside
 * never shows its middle). A single quote, or the last one opening – to the end. Null – no quote.
 */
function quotedPart(text: string): { from: number; to: number } | null {
  const quote = (i: number, of = QUOTES) => of.includes(text.charAt(i))
  let from = 0
  const apostrophe = (i: number) => (text[i] === "'" || text[i] === '’') && inWord(text[i - 1]) && inWord(text[i + 1])
  while (from < text.length && (!quote(from) || apostrophe(from))) from++
  if (from === text.length) return null
  let last = text.length - 1
  while (last > from && !quote(last)) last--
  return { from, to: last === from || quote(last, OPENING) ? text.length : last + 1 }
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
 * The words of a toast fit for the log (T5208): one line (`oneLine` – the same clean-up as the log's values), the quoted part → „…”, a path
 * or an address and the rest of the words → `<ścieżka>`. Both found in the same words: a path begun in the quoted part – „…” to the end; a
 * quote in a path – the path's. The same words again give the same.
 */
export function maskToastText(text: string): string {
  const line = oneLine(text)
  const quoted = quotedPart(line)
  const path = pathStart(line)
  if (path >= 0 && (quoted == null || path < quoted.from)) return `${line.slice(0, path)}${PATH_MASK}`
  if (quoted == null) return line
  const head = `${line.slice(0, quoted.from)}${QUOTE_MASK}`
  if (path < 0) return `${head}${line.slice(quoted.to)}`
  return path < quoted.to ? head : `${head}${line.slice(quoted.to, path)}${PATH_MASK}`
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
