// adapted from FI src/shared/paths.ts @ 130345b
/**
 * The files of the data folder (spec „Pliki na OneDrive”): their paths, what kind each is, and which names are sync
 * conflict copies of which file. Names never carry editable fields – a day's id is its date, a log's is the computer's.
 * Changed against FI: the layout of this app (logs per day and computer, the presence folder), ids in lower case so a
 * conflict copy's suffix („-DESKTOP-ABC”, „ (1)”) is told from an id with a dash.
 */

export const SETTINGS_FILE = 'rd.json'
export const BACKUPS_DIR = 'backups'
export const PRESENCE_DIR = '.presence'
export const HISTORY_DIR = '.history'

export type FileKind = 'settings' | 'template' | 'schedule' | 'day' | 'log' | 'request' | 'routine' | 'series' | 'allDay' | 'attachment' | 'presence' | 'grades'

/**
 * Collections of records stored one file per id (`series` – D381, series/<id>.json; `allDay` – all-day events, D405:
 * allday/<id>.json; `attachment` – attachments of blocks, D410: attachments/<id>.json, its file in attachments/<id>/).
 */
export const ID_COLLECTIONS = { template: 'templates', schedule: 'schedule', request: 'requests', routine: 'routines', series: 'series', allDay: 'allday', attachment: 'attachments' } as const
export type IdKind = keyof typeof ID_COLLECTIONS

const ID = '[0-9a-z][0-9a-z_-]{0,63}'
const DATE = '\\d{4}-\\d{2}-\\d{2}'
const YEAR = '\\d{4}'

export const paths = {
  settings: SETTINGS_FILE,
  record: (kind: IdKind, id: string) => `${ID_COLLECTIONS[kind]}/${id}.json`,
  day: (date: string) => `days/${date.slice(0, 4)}/${date}.json`,
  logDir: (date: string) => `log/${date.slice(0, 4)}/${date}`,
  log: (date: string, computer: string) => `log/${date.slice(0, 4)}/${date}/${computer}.jsonl`,
  presence: (computer: string) => `${PRESENCE_DIR}/${computer}.json`,
  grades: (year: string, computer: string) => `grades/${year}/${computer}.jsonl`,
  /** The folder of an attachment's file (D410, T801): attachments/<id>/ – never a record of the collection. */
  attachmentDir: (id: string) => `${ID_COLLECTIONS.attachment}/${id}`
}

const ATTACHMENT_FILE = new RegExp(`^${ID_COLLECTIONS.attachment}/(${ID})/([^/]+)$`)

/**
 * A file of an attachment (D410, T801): attachments/<id>/<name> – its id, or null for any other path. Such a file is no
 * record (whatever its name – „notatki.json”, „x (1).json”), never in a daily backup, and the scanner never reads it.
 */
export function attachmentFileOf(rel: string): { id: string; name: string } | null {
  const m = ATTACHMENT_FILE.exec(toPosix(rel))
  return m ? { id: m[1]!, name: m[2]! } : null
}

export interface Classified {
  kind: FileKind
  /** The file's own path, or for a conflict copy the path of the file it is a copy of. */
  canonical: string
  /** A sync conflict copy (OneDrive keeps both versions beside each other). */
  conflict: boolean
  id: string | null
  date: string | null
  computer: string | null
}

export function toPosix(p: string): string {
  return p.replace(/\\/g, '/')
}

/** Files the scanner never treats as records: temp files of atomic writes, backups, hidden folders. */
export function isIgnoredPath(rel: string): boolean {
  const p = toPosix(rel)
  if (p === BACKUPS_DIR || p.startsWith(`${BACKUPS_DIR}/`)) return true
  if (p.includes('.tmp-')) return true
  return p.split('/').some((seg) => seg.startsWith('.') && seg !== PRESENCE_DIR)
}

/**
 * The suffix a sync tool adds to a conflict copy: OneDrive „-<COMPUTER-NAME>” (the name has upper-case letters; ids
 * here never do), „ (1)”, or a tool's words.
 */
export function isConflictSuffix(rest: string): boolean {
  if (/^ \(\d+\)$/.test(rest)) return true
  if (/sync-conflict|conflicted copy|kopia powoduj|konflikt/i.test(rest)) return true
  return /^-[A-Za-z0-9][A-Za-z0-9-]*$/.test(rest) && /[A-Z]/.test(rest)
}

/**
 * The mark of the phone's conflict copies (T4001, T4064): `<nazwa>-IPHONE-<RRRRMMDDTHHMMSS>[-n].json` – upper case, so a
 * computer takes it for a conflict copy (`isConflictSuffix`) and never for an id.
 */
export const PHONE_COPY_MARK = 'IPHONE'

const PHONE_COPY_SUFFIX = new RegExp(`^-${PHONE_COPY_MARK}-\\d{8}T\\d{6}(?:-\\d+)?$`)

/**
 * A conflict copy the phone made of its own version of a record or the settings (D836, T4480; the computer keeps it in history –
 * D885, D889): the phone's mark with the time after the file's name. A computer's OneDrive copy („-DESKTOP-ABC”, „ (1)”) – even
 * of a computer named „IPHONE” (no time) – is not one.
 */
export function isPhoneCopy(rel: string): boolean {
  const c = classify(rel)
  if (!c?.conflict) return false
  const p = toPosix(rel)
  const ext = c.canonical.slice(c.canonical.lastIndexOf('.'))
  // A copy's name is its file's stem, the suffix, the same extension (`classify` cuts the suffix off just so).
  const stem = c.canonical.slice(0, c.canonical.length - ext.length)
  if (!p.startsWith(stem) || !p.endsWith(ext)) return false
  return PHONE_COPY_SUFFIX.test(p.slice(stem.length, p.length - ext.length))
}

interface Pattern {
  kind: FileKind
  re: RegExp
  /** The canonical name from the stem's matched part. */
  ext: '.json' | '.jsonl'
  fields: (m: RegExpExecArray) => Pick<Classified, 'id' | 'date' | 'computer'>
}

const PATTERNS: Pattern[] = [
  ...Object.entries(ID_COLLECTIONS).map(([kind, dir]) => ({
    kind: kind as FileKind,
    // The rest after the id never holds a „/”: a file in a subfolder of a collection (an attachment's own file,
    // attachments/<id>/notatki.json – T801) is never a record nor a conflict copy of one.
    re: new RegExp(`^${dir}/(${ID})([^/]*)\\.json$`),
    ext: '.json' as const,
    fields: (m: RegExpExecArray) => ({ id: m[1]!, date: null, computer: null })
  })),
  { kind: 'day', re: new RegExp(`^days/(${YEAR})/(${DATE})(.*)\\.json$`), ext: '.json', fields: (m) => ({ id: m[2]!, date: m[2]!, computer: null }) },
  { kind: 'log', re: new RegExp(`^log/(${YEAR})/(${DATE})/(${ID})(.*)\\.jsonl$`), ext: '.jsonl', fields: (m) => ({ id: null, date: m[2]!, computer: m[3]! }) },
  { kind: 'presence', re: new RegExp(`^\\.presence/(${ID})(.*)\\.json$`), ext: '.json', fields: (m) => ({ id: null, date: null, computer: m[1]! }) },
  { kind: 'grades', re: new RegExp(`^grades/(${YEAR})/(${ID})(.*)\\.jsonl$`), ext: '.jsonl', fields: (m) => ({ id: null, date: null, computer: m[2]! }) }
]

/**
 * The word a broken record's problem starts with in the window's view (`DataView.problems` – „<rel>: uszkodzony: …”; a record not readable now has
 * another one): the window never writes over a broken one (N23, T2844).
 */
export const BROKEN_WHY = 'uszkodzony'

/** What a file of the data folder is (null: not a file of this app). */
export function classify(rel: string): Classified | null {
  const p = toPosix(rel)
  if (p.includes('.tmp-')) return null
  if (p === SETTINGS_FILE) return { kind: 'settings', canonical: p, conflict: false, id: null, date: null, computer: null }
  const settingsCopy = /^rd(.+)\.json$/.exec(p)
  if (settingsCopy && isConflictSuffix(settingsCopy[1]!)) return { kind: 'settings', canonical: SETTINGS_FILE, conflict: true, id: null, date: null, computer: null }
  for (const pat of PATTERNS) {
    // The id may itself end in letters a suffix could start with: try the longest id first, then shorter ones.
    const m = pat.re.exec(p)
    if (!m) continue
    const groups = m.length - 1
    const rest = m[groups] ?? ''
    if (rest === '') return { kind: pat.kind, canonical: p, conflict: false, ...pat.fields(m) }
    if (isConflictSuffix(rest)) {
      const canonical = p.slice(0, p.length - rest.length - pat.ext.length) + pat.ext
      return { kind: pat.kind, canonical, conflict: true, ...pat.fields(m) }
    }
    // „abc-DESKTOP” matched as id „abc-” + „DESKTOP”? Regex took the longest id; a suffix starting inside the id:
    const stemStart = p.lastIndexOf('/') + 1
    const stem = p.slice(stemStart, p.length - pat.ext.length)
    for (let cut = stem.length - 1; cut > 0; cut--) {
      const tail = stem.slice(cut)
      if (!isConflictSuffix(tail)) continue
      const canonical = `${p.slice(0, stemStart)}${stem.slice(0, cut)}${pat.ext}`
      const c = classify(canonical)
      if (c && !c.conflict) return { ...c, canonical, conflict: true }
    }
  }
  return null
}

/** The history's key of a record: its kind and id (a day by its date, rd.json as „rd”). */
export function historyKey(c: Classified): { kind: string; id: string } {
  return { kind: c.kind, id: c.id ?? c.date ?? c.computer ?? 'rd' }
}

const historySafe = (s: string) => s.replace(/[^0-9A-Za-z_-]/g, '')

/** A record's folder of versions (`.history/<kind>/<id>`, `main/data/history.ts`): only letters, digits, `_` and `-` of each. */
export function historyDir(kind: string, id: string): string {
  return `${HISTORY_DIR}/${historySafe(kind)}/${historySafe(id)}`
}

/**
 * The name of a version kept at `at` (`<time>_<reason>_<rand>.json`, the time – ISO without its separators): the history of a
 * computer and the versions a phone keeps (D837, T4716) – one form, read by the time and the reason.
 */
export function historyName(at: number, reason: string, rand: string): string {
  return `${new Date(at).toISOString().replace(/[-:.]/g, '')}_${reason}_${rand}.json`
}

/** Reject absolute paths and traversal; a normalised posix relative path or null. */
export function sanitizeRelPath(rel: string): string | null {
  const p = toPosix(rel).replace(/^\.\/+/, '')
  if (!p || p.startsWith('/') || /^[A-Za-z]:/.test(p)) return null
  const parts = p.split('/')
  if (parts.some((s) => s === '..' || s === '' || s === '.')) return null
  return parts.join('/')
}
