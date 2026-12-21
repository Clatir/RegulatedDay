// adapted from FI src/mobile/sync/engine.ts @ adfd8dd
/**
 * The phone's sync with the data folder on OneDrive (T4000–T4002): the changes of OneDrive come in (Graph's delta, by the
 * ids of folders – a change's path comes from its parents), the changes made here go up (each with the version it
 * replaces – `If-Match`). The same record changed on a computer and here before either saw the other's: OneDrive keeps the
 * computer's version, the phone's goes beside it as a conflict copy `<nazwa>-IPHONE-<RRRRMMDDTHHMMSS>.json` – the
 * computer joins it like OneDrive's own copies (`isConflictSuffix`, `joinCopies`), field by field, a difference is a
 * question.
 *
 * Changed against FI: RD's files (T4002) – records `.json`, the logs `.jsonl` of the last `LOG_WINDOW_DAYS` days (older ones
 * and the attachments' files only on demand – `fetchFile`, `fetchDir`), the grades, `.presence/` and the notes of removals
 * `.history/.removed/`; the phone's own files (its presence, log, grades and notes) go up whole – Graph cannot append, and
 * no other device writes them (T4001) – over the version this phone knows: a newer one there (the mirror behind OneDrive)
 * is joined first. A file OneDrive refuses (too large for one request – an
 * upload session then, locked, no access) is reported and skipped, the rest of the run goes on. A record gone from the data
 * folder on a computer (moved out of it, into the recycle bin) is never brought back by a change made here: that change
 * stays a copy `-IPHONE-` beside it – its folder gone too, a version in the record's history (T4716) – told to the user (D885,
 * `LeftRecord`).
 */
import { BACKUPS_DIR, HISTORY_DIR, PHONE_COPY_MARK, PRESENCE_DIR, attachmentFileOf, classify, historyDir, historyKey, historyName, isPhoneCopy } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { PL_ZONE, addDays, wallOf } from '@shared/time/zone'
import { randomBytes, sha1Hex } from '../node/crypto'
import type { Vfs, RemoteMeta, StoredEntry } from '../vfs/vfs'
import { GraphError, UPLOAD_TIMEOUT, UploadBodyTimeout, graphErrorText, idOf, isItemError, type DriveItem, type GraphClient } from './graph'
import type { FolderNode, SyncPersistence } from './state'

/** Where the data folder lives in the phone's mirror. */
export const MIRROR = '/rd'

/** The logs kept in the mirror: the last 98 days, as the memory of days of the data folder (`folder.ts` `HORIZON_MEMO_DAYS`). */
export const LOG_WINDOW_DAYS = 98

/** The notes of removals of „Ostatnio usunięte” (`history.ts`): the only part of `.history/` the phone keeps whole. */
export const REMOVED_DIR = `${HISTORY_DIR}/.removed`

/** The mark of the phone's conflict copies (`shared/data/paths.ts` – upper case: a computer tells it from an id, `isConflictSuffix`; `isPhoneCopy` knows it too, D889). */
export { PHONE_COPY_MARK }

export const absOf = (rel: string): string => `${MIRROR}/${rel}`
export const relOf = (abs: string): string | null => (abs.startsWith(`${MIRROR}/`) ? abs.slice(MIRROR.length + 1) : null)

type Place = 'presence' | 'removal' | 'history' | 'log' | 'grades' | 'attachmentFile' | 'file'

const endsWith = (name: string, ext: string) => name.toLowerCase().endsWith(ext)

/**
 * What a path of the data folder is to the sync (null: never synced – backups, temp and hidden files). `history` – a version
 * of a record (`.history/<kind>/<id>/<name>.json`, D837): sent, fetched on demand.
 */
function placeOf(rel: string): Place | null {
  if (!rel || rel.includes('.tmp-')) return null
  const parts = rel.split('/')
  const top = parts[0]!
  const last = parts[parts.length - 1]!
  if (top === BACKUPS_DIR) return null
  if (top === HISTORY_DIR) {
    if (last.startsWith('.') || !endsWith(last, '.json')) return null
    if (parts.length === 3 && `${top}/${parts[1]}` === REMOVED_DIR) return 'removal'
    return parts.length === 4 && !parts[1]!.startsWith('.') && !parts[2]!.startsWith('.') ? 'history' : null
  }
  if (top === PRESENCE_DIR) return parts.length === 2 && !last.startsWith('.') && endsWith(last, '.json') ? 'presence' : null
  if (parts.some((p) => p.startsWith('.'))) return null
  if (attachmentFileOf(rel)) return 'attachmentFile'
  if (endsWith(last, '.jsonl')) {
    const kind = classify(rel)?.kind
    return kind === 'log' ? 'log' : kind === 'grades' ? 'grades' : null
  }
  return endsWith(last, '.json') ? 'file' : null
}

/**
 * The files the phone keeps a copy of (T4002): records and settings, the logs of the last `LOG_WINDOW_DAYS` days before
 * `today` (and later ones), the grades, the presence of every device and the notes of removals – not the backups, no temp
 * files; the versions of records (their names only – `historyNames`, D837) and attachments' files on demand.
 */
export function mirrored(rel: string, today: string): boolean {
  const place = placeOf(rel)
  if (place === 'log') return classify(rel)!.date! >= addDays(today, -LOG_WINDOW_DAYS)
  return place != null && place !== 'attachmentFile' && place !== 'history'
}

/**
 * The files whose change made here goes up: the mirrored ones, a log of any day, an attachment's file added here, a version of
 * a record kept here (D837 – the history is the same on every device).
 */
export function uploaded(rel: string): boolean {
  return placeOf(rel) != null
}

/** For `Vfs` `synced`: a path of the mirror whose change goes up (the phone's own state outside `MIRROR` never does). */
export function syncedPath(abs: string): boolean {
  const rel = relOf(abs)
  return rel != null && uploaded(rel)
}

/**
 * Files of one device only (its presence, log, grades; a note of a removal and a version of a record have their own names):
 * sent whole, over what is there.
 */
export function isOwnFile(rel: string): boolean {
  const place = placeOf(rel)
  return place === 'presence' || place === 'log' || place === 'grades' || place === 'removal' || place === 'history'
}

/** A record or the settings: a conflict keeps the phone's version beside OneDrive's as a copy. */
const isDataFile = (rel: string): boolean => placeOf(rel) === 'file' && classify(rel) != null

/** The hash of a content in step with OneDrive (`StoredEntry.base`, P-2): kept for records and the settings only. */
const baseOf = (rel: string, bytes: Uint8Array): string | null => (isDataFile(rel) ? sha1Hex(bytes) : null)

/** A record written here with OneDrive's last content (`base`) – a save of the same, no change of this phone's (D885). */
const unchangedHere = (rel: string, e: StoredEntry): boolean => e.base != null && e.data != null && baseOf(rel, e.data) === e.base

/** The folder of a path ('' – the data folder). */
const dirOf = (rel: string): string => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '')

/**
 * OneDrive's version of a record with a change made here (or removed here) is no other device's change (P-2): the same item
 * with the content the change was made on (`base`) or this phone's own upload whose answer was lost (`sent`) – a record made
 * here, no item known yet (its first upload landed, the answer lost): the content it sent.
 */
function ownVersion(rel: string, e: StoredEntry, meta: RemoteMeta, bytes: Uint8Array): string | null {
  if (!isDataFile(rel)) return null
  const known = e.meta ? (e.meta.id === meta.id ? [e.base, e.sent] : []) : [e.sent]
  if (!known.some((h) => h != null)) return null
  const hash = sha1Hex(bytes)
  return known.includes(hash) ? hash : null
}

/** The phone's clock in the copy's name: `RRRRMMDDTHHMMSS` of the app's zone (as the day's files – no zone letter). */
export function copyStamp(at: number): string {
  const w = wallOf(PL_ZONE, at)
  const secs = Math.floor(Math.round(w.minutes * 60_000) / 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${w.date.replace(/-/g, '')}T${two(Math.floor(secs / 3600))}${two(Math.floor((secs % 3600) / 60))}${two(secs % 60)}`
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i])

const beginsWith = (data: Uint8Array, head: Uint8Array): boolean => head.length <= data.length && head.every((x, i) => x === data[i])

const decoder = new TextDecoder()
const encoder = new TextEncoder()

/** The lines of a log or grades (`.jsonl`): every non-empty one, as it is. */
const linesOf = (bytes: Uint8Array): string[] => decoder.decode(bytes).split('\n').filter((l) => l.trim() !== '')

/**
 * The phone's own file changed here and not sent yet, another version of it from OneDrive (`remote`): what goes up
 * (T4075, T4086). OneDrive's bytes the start of this phone's and the same item (`sameItem` – an earlier upload of this
 * phone whose answer was lost) – this phone's bytes; a log or grades (`.jsonl`) – the sum of both by line: OneDrive's lines
 * in their order, then this phone's not among them (a line twice in one of them stays twice); presence and a note of a
 * removal (`.json`) – this phone's version.
 */
function joinOwn(rel: string, local: Uint8Array, remote: Uint8Array, sameItem: boolean): Uint8Array {
  if (sameItem && beginsWith(local, remote)) return local
  if (!endsWith(rel, '.jsonl')) return local
  const out = linesOf(remote)
  const left = new Map<string, number>()
  for (const l of out) left.set(l, (left.get(l) ?? 0) + 1)
  for (const l of linesOf(local)) {
    const n = left.get(l) ?? 0
    if (n > 0) left.set(l, n - 1)
    else out.push(l)
  }
  return encoder.encode(out.map((l) => `${l}\n`).join(''))
}

const metaOf = (item: DriveItem): RemoteMeta => ({ id: item.id, eTag: item.eTag ?? '', cTag: item.cTag ?? null })

/** The same content as known (cTag – a rename changes only the eTag). */
/**
 * A version tag in the form it is compared in (T4373): OneDrive Personal's tag is `a` + base64 of `<id>.<version>` – the
 * id given in one case or the other changes the whole base64; decoded, its id in `idOf`'s form. Other tags as they came.
 */
export function tagKey(tag: string): string {
  // A tag of a GUID (`"{…},N"`, `"c:{…},N"` – business, new ids): hex – its case means nothing.
  if (/^"?(c:)?\{[0-9a-f-]+\},\d+"?$/i.test(tag)) return tag.toLowerCase()
  const m = /^"?a([A-Za-z0-9+/_-]+=*)"?$/.exec(tag)
  if (!m) return tag
  try {
    const text = atob(m[1]!.replace(/-/g, '+').replace(/_/g, '/'))
    // The cTag's text has a prefix (`t:<id>.<ticks>`): the id after it.
    const v = /^([a-z]:)?(.+)\.(\d+)$/i.exec(text)
    return v && v[2]!.includes('!') ? `a:${(v[1] ?? '').toLowerCase()}${idOf(v[2]!)}.${v[3]}` : tag
  } catch {
    return tag
  }
}

/** Two version tags of one item (`tagKey`). */
export const sameTag = (a: string | undefined, b: string | undefined): boolean => a === b || (a != null && b != null && tagKey(a) === tagKey(b))
const sameVersion = (meta: RemoteMeta, item: DriveItem): boolean => (item.cTag && meta.cTag ? sameTag(item.cTag, meta.cTag) : sameTag(item.eTag, meta.eTag))

/** The files whose download OneDrive refused (`RetryDownload[]`): tried again in the next pull, the delta does not bring them again. */
const RETRY_KEY = 'retryDownloads'

/** When the folder was last listed whole (ISO, the phone's clock – P-46). */
const FULL_KEY = 'lastFull'

/** The longest time between two listings of the whole folder (P-46). */
export const FULL_EVERY_MS = 24 * 3_600_000

/** When the daily listing of the whole folder was last begun (ISO – P-46): one that failed waits `FULL_RETRY_MS`. */
const FULL_TRY_KEY = 'fullTry'

/** The pause after a daily listing of the whole folder that failed (the saved delta link brings the changes meanwhile). */
export const FULL_RETRY_MS = 3_600_000

/** Folders new to the mirror listed one by one at most in a pull (P-46); more of them – the whole folder listed instead. */
export const NEW_FOLDERS_LISTED = 20

/** More new folders to list than `NEW_FOLDERS_LISTED`: the pull lists the whole folder instead (`pull`). */
class ManyNewFolders extends Error {}

/** A file's upload under this size given up for no answer in time is no connection; from it – that file's failure (P-14). */
const SLOW_UPLOAD_FROM = 256 * 1024

/**
 * The versions of records on OneDrive (D837), kept per record (T4719): `historyIndex/<kind>/<id>` → the record's items (id → the
 * version's name) – a pull writes only the records whose versions changed.
 */
const HISTORY_PREFIX = 'historyIndex/'

/** The names of versions are all of them: a listing of the whole folder was kept with them (T4711). */
const HISTORY_LISTED_KEY = 'historyListed'

/** The list of versions as one value (a build before T4719): not read – dropped, the whole folder listed again. */
const OLD_HISTORY_KEY = 'historyIndex'

/** The record of a version's path (`.history/<kind>/<id>/<name>` → `<kind>/<id>`). */
const recordOfVersion = (rel: string): string => rel.split('/').slice(1, 3).join('/')

/** When each file fetched on demand (an attachment's file, an older day's logs – by its folder) was last opened here (D844). */
const OPENED_KEY = 'opened'

/** When the files fetched on demand were last looked over (ISO, the phone's clock – D844). */
const SWEPT_KEY = 'lastSweep'

/** D844: an attachment's file and an older day's logs not opened here for this long go from the phone (never from OneDrive). */
export const KEEP_UNOPENED_MS = 30 * 24 * 3_600_000

/** The files fetched on demand are looked over at most this often (in a pull). */
export const SWEEP_EVERY_MS = 24 * 3_600_000

/** A day's folder of logs (`log/RRRR/RRRR-MM-DD`). */
const LOG_DIR = /^log\/\d{4}\/\d{4}-\d{2}-\d{2}$/

/**
 * What of the mirror goes and comes back as one (D844): an attachment's file – itself; a log of a day older than the mirror's
 * window – the day's folder (all devices' logs of a day together: a day with a part of its logs would count wrong); null – kept.
 */
function onDemandUnit(rel: string, today: string): string | null {
  if (LOG_DIR.test(rel)) return rel
  const place = placeOf(rel)
  if (place === 'attachmentFile') return rel
  if (place === 'log' && !mirrored(rel, today)) return rel.slice(0, rel.lastIndexOf('/'))
  return null
}

/** The same item more than once in one delta (Graph: „use the last occurrence”, P-34): its last state only, in that order. */
function lastOccurrences(items: readonly DriveItem[]): DriveItem[] {
  const last = new Map<string, DriveItem>()
  for (const it of items) {
    last.delete(it.id)
    last.set(it.id, it)
  }
  return [...last.values()]
}

/**
 * A folder whose files the mirror may keep (`mirrored`) or whose names it lists (the versions of records, D837): not the
 * backups, of the history the notes of removals and the folders of records' versions, of the hidden ones only the presence – a
 * new one of them is listed when the delta lacks its files (P-46).
 */
function mirroredDir(rel: string): boolean {
  const parts = rel.split('/')
  if (parts[0] === BACKUPS_DIR) return false
  // Of the history: the notes of removals, and the folders of versions of records (their names listed – D837, T4723).
  if (parts[0] === HISTORY_DIR)
    return parts.length === 1 || (parts.length === 2 && `${parts[0]}/${parts[1]}` === REMOVED_DIR) || (parts.length <= 3 && parts.slice(1).every((p) => !p.startsWith('.') && !p.includes('.tmp-')))
  if (parts[0] === PRESENCE_DIR) return parts.length === 1
  return !parts.some((p) => p.startsWith('.') || p.includes('.tmp-'))
}

/** A download OneDrive refused, asked for again in the next pull. */
interface RetryDownload {
  /** The OneDrive item. */
  id: string
  /** Its path when refused (what the user reads of a failure). */
  rel: string
  /**
   * The item it replaced at that path (removed on OneDrive): its file stays in the mirror until this one comes there, and
   * goes when this one is no longer awaited there (gone, moved elsewhere – T4072, T4085).
   */
  replaced?: string
}

export class RootGoneError extends Error {
  constructor() {
    super('Folderu danych nie ma już na OneDrive (usunięty albo przeniesiony do Kosza). Wybierz folder ponownie w Więcej → Telefon i synchronizacja.')
    this.name = 'RootGoneError'
  }
}

/**
 * A pull given way to the push (`pull(…, cut)` – the app going to the background, TE-5): its requests under way are left, their
 * answers dropped, nothing of it kept (as a pull that lost the connection) – the changes made here go up at once.
 */
export class PullCutError extends Error {
  constructor() {
    super('Pobieranie przerwane – najpierw wysłanie zmian z telefonu.')
    this.name = 'PullCutError'
  }
}

/** `p`, or `PullCutError` as soon as `cut` aborts (the request under way goes on unheard – its answer dropped). */
function unlessCut<T>(p: Promise<T>, cut: AbortSignal | undefined): Promise<T> {
  if (!cut) return p
  if (cut.aborted) {
    p.catch(() => undefined)
    return Promise.reject(new PullCutError())
  }
  return new Promise<T>((resolve, reject) => {
    const onCut = () => reject(new PullCutError())
    cut.addEventListener('abort', onCut, { once: true })
    p.then(resolve, reject).finally(() => cut.removeEventListener('abort', onCut))
  })
}

/** A fetch on demand of an engine whose sync stopped (`endFetches` – another folder, signed out; P-20). */
export class FetchesEndedError extends Error {
  constructor() {
    super('Synchronizacja tego folderu zatrzymała się – plik nie został pobrany.')
    this.name = 'FetchesEndedError'
  }
}

/** A file OneDrive refused in a run (too large, locked, no access…): the rest went on, this one is tried again. */
export interface FailedFile {
  /** Its path in the data folder. */
  rel: string
  /** What the user reads (Polish – `graphErrorText`). */
  message: string
  /** Graph's error as it came (the log). */
  error: GraphError
}

/** A record gone from the data folder on a computer (moved out, into the recycle bin) whose change made here stayed a copy (D885). */
export interface LeftRecord {
  /** Its path in the data folder (no file there now). */
  rel: string
  /**
   * The copy `-IPHONE-` of this phone's version beside it (in `copies` too) – or, `history`, that version kept in the record's
   * history (`.history/<kind>/<id>/…_conflict_….json`, T4716): the record's folder is gone too, no copy goes anywhere else.
   */
  copy: string
  history?: true
}

export interface PullResult {
  /** Paths written or removed here (relative to the data folder). */
  changed: string[]
  /** Copies made of this phone's changes that met a computer's. */
  copies: string[]
  /** Files OneDrive did not give now (tried again in the next pull). */
  failed: FailedFile[]
  /** Records gone from the data folder whose change made here stayed a copy (D885). */
  left: LeftRecord[]
}

/** Files fetched on demand (`fetchDir`). */
export interface FetchResult {
  /** The folder's files there are to read here now. */
  files: string[]
  /** Files OneDrive refused now (the rest came). */
  failed: FailedFile[]
}

/**
 * What a run did so far, kept by its caller (the scheduler): the copies and the records left (D885) go there also when the pull
 * or the push fails after them – the record is gone here then, its word must not be lost.
 */
export interface RunSink {
  copies: string[]
  left: LeftRecord[]
}

export interface PushResult {
  sent: number
  copies: string[]
  /** Changes OneDrive refused (they stay to be sent; the rest went). */
  failed: FailedFile[]
  /** Records gone from the data folder whose change made here stayed a copy (D885). */
  left: LeftRecord[]
}

export interface EngineDeps {
  vfs: Vfs
  graph: GraphClient
  state: SyncPersistence
  /** The data folder's OneDrive item. */
  rootId: string
  /**
   * Files written by the sync in the data folder's turn (the phone's host): `write` changes the mirror, then the folder
   * reads those paths as a change from outside.
   */
  apply?: (relPaths: string[], write: () => Promise<void>) => Promise<void>
  /** The phone's clock (ms): the window of logs and the copies' names. */
  now?: () => number
  /** This phone's id (`savedBy` of a version it keeps in a record's history – T4716); none – „iphone”. */
  computer?: string
  /** Downloads at once. */
  parallel?: number
}

const BATCH = 50

/**
 * The IndexedDB write of the sync's change of the mirror (memory has it at once, `Vfs`): its failure never stops the sync's
 * work – the other changes still go up, a conflict keeps its copy (P-1, D834); the pull's or the push's end (`Vfs.flushed`)
 * says it, the write goes again with the next one.
 */
const memoryFirst = (write: Promise<void>): Promise<void> => write.catch(() => undefined)

/**
 * A push whose changes went up, but whose marks the phone's storage did not keep (`Vfs.flushed` refused – P-1, D834): what it
 * did (`result` – its copies and the files OneDrive refused are told all the same) and that failure (`cause`, its message).
 */
export class UnkeptPushError extends Error {
  constructor(
    override readonly cause: unknown,
    readonly result: PushResult
  ) {
    super(cause instanceof Error ? cause.message : String(cause))
    this.name = 'UnkeptPushError'
  }
}

const failure = (rel: string, error: GraphError): FailedFile => ({ rel, message: graphErrorText(error), error })

/** A change (or removal) of a file moved there that waits for the pull (P-13): nothing went up – not counted as sent (T4718). */
const DEFERRED = 'deferred' as const
type Pushed = typeof DEFERRED | void

/** What a pull kept in the state already (T4726): the folder tree (`saveFolders`), the lists of versions (`setMany`). */
interface PullSaved {
  folders: boolean
  versions: boolean
}

export class SyncEngine {
  private readonly folders = new Map<string, FolderNode>()
  /** File item id → its path (from the mirror's marks and the pulls). */
  private readonly byId = new Map<string, string>()
  private paths = new Map<string, string | null>()
  private readonly now: () => number
  private readonly parallel: number
  /** The folder's id in the form of the client's items (`idOf`, T4373) – a folder chosen before keeps it as it came. */
  private readonly rootId: string
  /** Its fetches on demand ended (`endFetches`): none writes into the mirror any more. */
  private fetchesEnded = false
  /** The pull under way gives way to the push when this aborts (`pull`'s `cut`, TE-5). */
  private pullCut: AbortSignal | undefined
  /** Fetches on demand writing into the mirror now (`endFetches` waits for them). */
  private readonly fetchWrites = new Set<Promise<void>>()
  /** D844: each file fetched on demand (`onDemandUnit`) → when it was last opened here (ms, the phone's clock). */
  private readonly openedAt = new Map<string, number>()
  /** D837: each version of a record on OneDrive (an item of `.history/<kind>/<id>/`) → its path, as listed by the pulls. */
  private readonly historyIndex = new Map<string, string>()
  /** The names of versions are all of them – a listing of the whole folder kept with them (T4711). */
  private historyListed = false
  /** D844: the times of opening changed since their last write (`touch`) – written once the write under way ends (T4722). */
  private openedDirty = false
  private openedSaving: Promise<void> | null = null
  /** A large file's upload of this push gave up for no answer in time already (P-14): the next one stops the push. */
  private slowUpload = false

  constructor(private readonly d: EngineDeps) {
    this.rootId = idOf(d.rootId)
    this.now = d.now ?? (() => Date.now())
    this.parallel = d.parallel ?? 8
  }

  async init(): Promise<void> {
    await this.normalizeIds()
    this.folders.clear()
    for (const f of await this.d.state.loadFolders()) this.folders.set(f.id, f)
    this.byId.clear()
    for (const e of this.d.vfs.entriesUnder(MIRROR)) {
      const rel = relOf(e.path)
      if (rel && e.meta) this.byId.set(e.meta.id, rel)
    }
    this.paths.clear()
    this.openedAt.clear()
    const opened = (await this.d.state.get<Record<string, number>>(OPENED_KEY)) ?? {}
    for (const [unit, at] of Object.entries(opened)) if (typeof at === 'number') this.openedAt.set(unit, at)
    this.historyIndex.clear()
    for (const [key, items] of await this.d.state.getUnder<Record<string, unknown>>(HISTORY_PREFIX)) {
      const record = key.slice(HISTORY_PREFIX.length)
      for (const [id, name] of Object.entries(items ?? {})) {
        const rel = `${HISTORY_DIR}/${record}/${String(name)}`
        if (typeof name === 'string' && placeOf(rel) === 'history') this.historyIndex.set(id, rel)
      }
    }
    this.historyListed = (await this.d.state.get<boolean>(HISTORY_LISTED_KEY)) === true
    // A list kept whole by an earlier build: dropped – the next pull lists the whole folder (T4711).
    if ((await this.d.state.get(OLD_HISTORY_KEY)) !== undefined) {
      await this.d.state.setMany([
        [OLD_HISTORY_KEY, undefined],
        [HISTORY_LISTED_KEY, undefined]
      ])
      this.historyListed = false
    }
  }

  /**
   * D837, T4711: the names of versions are of every version on OneDrive (a listing of the whole folder kept since); false – a
   * mirror of an earlier version not listed whole since (its next pull does it): a record with no names may have some there.
   */
  historyKnown(): boolean {
    return this.historyListed
  }

  /** D837: the names of a record's versions on OneDrive, as the pulls listed them (nothing fetched). */
  historyNames(kind: string, id: string): string[] {
    const dir = `${HISTORY_DIR}/${kind}/${id}/`
    const out: string[] = []
    for (const rel of this.historyIndex.values()) if (rel.startsWith(dir)) out.push(rel.slice(dir.length))
    return out.sort()
  }

  /** D837: every record with versions on OneDrive, as the pulls listed them. */
  historyRecords(): Array<{ kind: string; id: string; names: string[] }> {
    const by = new Map<string, { kind: string; id: string; names: string[] }>()
    for (const rel of this.historyIndex.values()) {
      const [, kind, id, name] = rel.split('/') as [string, string, string, string]
      const key = `${kind}/${id}`
      const r = by.get(key) ?? { kind, id, names: [] }
      r.names.push(name)
      by.set(key, r)
    }
    return [...by.values()]
  }

  /**
   * D837: a record's versions on OneDrive brought into the mirror now (a version there already – only when it changed): true –
   * all of them here; false – not now (no connection, OneDrive refused one). Never from inside a turn of the folder's queue. This
   * sync ended (another folder, signed out – P-20): `FetchesEndedError`, never „not now – connect” (T4805).
   */
  async fetchHistory(kind: string, id: string): Promise<boolean> {
    try {
      const { failed } = await this.fetchDir(`${HISTORY_DIR}/${kind}/${id}`)
      return !failed.length
    } catch (e) {
      if (e instanceof FetchesEndedError) throw e
      return false
    }
  }

  /**
   * Files fetched on demand opened here now (D844 – an attachment's file shown, an older day read; a day's folder of logs or a
   * file of it, an attachment's file): they stay `KEEP_UNOPENED_MS` from now. Kept in the sync's state at once (not waited for);
   * many at once – one write, the next one after it with all of them (T4722).
   */
  touch(rels: readonly string[]): void {
    const today = logicalDayOf(this.now())
    let any = false
    for (const rel of rels) {
      const unit = onDemandUnit(rel, today)
      if (!unit) continue
      this.openedAt.set(unit, this.now())
      any = true
    }
    if (any) this.saveOpened()
  }

  /**
   * The times of opening written: one write at a time, the changes made meanwhile together after it (T4722). The write counts as
   * done in the same step its loop finds nothing more (T4729): a touch right after starts a new one, never lost in between.
   */
  private saveOpened(): void {
    this.openedDirty = true
    if (this.openedSaving) return
    this.openedSaving = (async () => {
      // Each write begins in a later step (even one that throws at once): `openedSaving` is this promise when it is cleared.
      while (this.openedDirty) {
        this.openedDirty = false
        await Promise.resolve()
          .then(() => this.d.state.set(OPENED_KEY, Object.fromEntries(this.openedAt)))
          .catch(() => undefined)
      }
      this.openedSaving = null
    })()
  }

  /**
   * D844: the files fetched on demand not opened here for `KEEP_UNOPENED_MS` go from the mirror (never from OneDrive – no
   * tombstone, their items forgotten: the next pulls leave them there; opened again – fetched again). At most once in
   * `SWEEP_EVERY_MS`, in a pull. One never seen opened (fetched by an earlier version, a log that left the window) counts from
   * now; a day's folder or an attachment with a change not sent stays. Laid in the folder's turn of their paths (`write`); the
   * paths gone go to `changed`.
   */
  private async sweep(today: string, changed: string[]): Promise<boolean> {
    const now = this.now()
    const last = Date.parse((await this.d.state.get<string>(SWEPT_KEY)) ?? '')
    if (Math.abs(now - last) < SWEEP_EVERY_MS) return false
    const units = new Map<string, string[]>()
    for (const e of this.d.vfs.entriesUnder(MIRROR)) {
      const rel = relOf(e.path)
      const unit = rel ? onDemandUnit(rel, today) : null
      if (!rel || !unit) continue
      const list = units.get(unit)
      if (list) list.push(rel)
      else units.set(unit, [rel])
    }
    const gone: string[] = []
    for (const [unit, rels] of units) {
      if (rels.some((rel) => (this.d.vfs.get(absOf(rel))?.dirty ?? 0) > 0)) continue
      const at = this.openedAt.get(unit)
      if (at == null || now < at) this.openedAt.set(unit, now)
      else if (now - at >= KEEP_UNOPENED_MS) {
        gone.push(...rels)
        this.openedAt.delete(unit)
      }
    }
    // Units no longer in the mirror (removed, gone now) are forgotten – unless opened while their fetch is under way.
    for (const [unit, at] of [...this.openedAt]) if (!units.has(unit) && now - at >= SWEEP_EVERY_MS) this.openedAt.delete(unit)
    if (gone.length)
      await this.write(gone, async () => {
        for (const rel of gone) {
          const e = this.d.vfs.get(absOf(rel))
          // Opened or changed meanwhile: stays.
          if (!e || e.dirty > 0 || (this.openedAt.get(onDemandUnit(rel, today) ?? '') ?? 0) > now - KEEP_UNOPENED_MS) continue
          if (e.meta && this.byId.get(e.meta.id) === rel) this.byId.delete(e.meta.id)
          await memoryFirst(this.d.vfs.applyRemote(absOf(rel), null, null))
        }
        // Their folders left empty go too (a day's logs not here – the line „Pobierz” counts it again, T4190).
        for (const dir of new Set(gone.map((rel) => rel.slice(0, rel.lastIndexOf('/'))))) {
          try {
            this.d.vfs.rmdirSync(absOf(dir))
          } catch {
            /* not empty (a file came meanwhile) or not there */
          }
        }
      })
    changed.push(...gone)
    return true
  }

  /**
   * Ids kept by a version before T4373 (as OneDrive gave them) in the form the client gives now (`idOf`): the folders, the
   * marks of the mirror's files and the downloads to try again – once; the files and their changes stay as they are.
   */
  private async normalizeIds(): Promise<void> {
    const folders = await this.d.state.loadFolders()
    const isStale = (f: FolderNode) => f.id !== idOf(f.id) || (f.parentId != null && f.parentId !== idOf(f.parentId))
    const stale = folders.filter(isStale)
    const metas = this.d.vfs.entriesUnder(MIRROR).filter((e) => e.meta && e.meta.id !== idOf(e.meta.id))
    const retry = (await this.d.state.get<RetryDownload[]>(RETRY_KEY)) ?? []
    const staleRetry = retry.some((r) => r.id !== idOf(r.id) || (r.replaced != null && r.replaced !== idOf(r.replaced)))
    if (!stale.length && !metas.length && !staleRetry) return
    // First of all: the changes the old form could not place were passed by its delta link – the next pull lists the
    // folder whole (a stop in between leaves at worst one more whole listing, never the old link).
    await this.d.state.set('deltaLink', undefined)
    // A folder kept already in the new form wins over its twin in the old one (it came later).
    const current = new Set(folders.filter((f) => !isStale(f)).map((f) => f.id))
    if (stale.length)
      await this.d.state.saveFolders(
        stale.filter((f) => !current.has(idOf(f.id))).map((f) => ({ ...f, id: idOf(f.id), parentId: f.parentId == null ? null : idOf(f.parentId) })),
        stale.filter((f) => f.id !== idOf(f.id)).map((f) => f.id)
      )
    for (const e of metas) await this.d.vfs.setMeta(e.path, { ...e.meta!, id: idOf(e.meta!.id) })
    if (staleRetry)
      await this.d.state.set(
        RETRY_KEY,
        retry.map((r) => ({ ...r, id: idOf(r.id), ...(r.replaced != null ? { replaced: idOf(r.replaced) } : {}) }))
      )
  }

  /**
   * The user's changes still to go up – the one count of the sync's line and of the question before another folder or signing
   * out (T4365). The file of a presence (`.presence/`) is none: only this phone's own is ever written here, again at every opening
   * and touch (T4192). The day's first presence is a line of its log – one not sent yet counts as any line of it (D825, T4044).
   */
  pending(): number {
    return this.d.vfs.dirtyEntries().filter((e) => {
      const rel = relOf(e.path)
      return rel != null && placeOf(rel) !== 'presence'
    }).length
  }

  private write(rels: string[], fn: () => Promise<void>): Promise<void> {
    return this.d.apply ? this.d.apply(rels, fn) : fn()
  }

  private folderPath(id: string | undefined): string | null {
    if (!id) return null
    if (id === this.rootId) return ''
    const known = this.paths.get(id)
    if (known !== undefined) return known
    const f = this.folders.get(id)
    let out: string | null = null
    if (f && f.parentId) {
      const parent = this.folderPath(f.parentId)
      out = parent == null ? null : parent ? `${parent}/${f.name}` : f.name
    }
    this.paths.set(id, out)
    return out
  }

  private filePath(item: DriveItem): string | null {
    const dir = this.folderPath(item.parentReference?.id)
    if (dir == null || !item.name) return null
    return dir ? `${dir}/${item.name}` : item.name
  }

  /**
   * The folder of `rel` in the folder tree as the pull left it (the data folder – always): a record whose folder a computer
   * removed too keeps this phone's change in its history, never as a copy making that folder again or lying elsewhere (D885, T4716).
   */
  private folderKept(rel: string): boolean {
    const dir = dirOf(rel)
    if (!dir) return true
    for (const id of this.folders.keys()) if (this.folderPath(id) === dir) return true
    return false
  }

  /** `folderKept` as OneDrive has it now (a push before the pull – the tree here may still have a folder removed there). */
  private async folderThere(rel: string): Promise<boolean> {
    const dir = dirOf(rel)
    if (!dir) return true
    const it = await this.d.graph.itemUnder(this.rootId, dir)
    return !!it?.folder && !it.deleted
  }

  /** A copy of this phone's version beside the computer's: a name no file has (T4001). */
  private copyPath(rel: string): string {
    const dot = rel.lastIndexOf('.')
    const slash = rel.lastIndexOf('/')
    const [stem, ext] = dot > slash ? [rel.slice(0, dot), rel.slice(dot)] : [rel, '']
    const base = `${stem}-${PHONE_COPY_MARK}-${copyStamp(this.now())}`
    let name = `${base}${ext}`
    for (let n = 2; this.d.vfs.get(absOf(name)); n++) name = `${base}-${n}${ext}`
    return name
  }

  /**
   * OneDrive's version of a file taken here. A change made here and not sent yet: the same content – only the mark goes;
   * the phone's own file (its log, presence, grades, notes – no other device writes it) – the version learned, the change
   * stays and goes up whole over it: as it is when OneDrive's is its start (an upload whose answer was lost), else a log
   * joined with OneDrive's by line (`joinOwn` – a mirror older than OneDrive never takes lines away), a removal made here
   * as it is; a record's or the settings' version that is the content the change (or removal) was made on or this phone's
   * own upload whose answer was lost (`base`, `sent` – P-2) – only its item learned, the change goes over it; another content
   * of a record or the settings – this phone's version is kept as a copy and OneDrive's becomes the file.
   */
  private async takeRemote(rel: string, bytes: Uint8Array, meta: RemoteMeta, copies: string[]): Promise<void> {
    const abs = absOf(rel)
    const e = this.d.vfs.get(abs)
    // Another item had this path (replaced on OneDrive by a new one): the old id no longer leads here.
    if (e?.meta && e.meta.id !== meta.id && this.byId.get(e.meta.id) === rel) this.byId.delete(e.meta.id)
    if (e && e.dirty > 0) {
      if (e.data && sameBytes(e.data, bytes)) {
        this.byId.set(meta.id, rel)
        await memoryFirst(this.d.vfs.markSynced(abs, e.dirty, meta, baseOf(rel, bytes)))
        return
      }
      // A record's version there the change made here was made on, or its own upload (P-2): no copy – only the item learned.
      const own = ownVersion(rel, e, meta, bytes)
      if (own) {
        this.byId.set(meta.id, rel)
        await memoryFirst(this.d.vfs.rebase(abs, meta, own))
        return
      }
      if (isOwnFile(rel)) {
        const kept = e.data ? joinOwn(rel, e.data, bytes, e.meta?.id === meta.id) : null
        // A removal made here and this phone's bytes stay with the version learned, joined bytes go up as a new change –
        // unless OneDrive's version holds all of this phone's change (then it becomes the file below, nothing to send).
        if (!kept || !sameBytes(kept, bytes)) {
          this.byId.set(meta.id, rel)
          await memoryFirst(!kept || sameBytes(kept, e.data!) ? this.d.vfs.setMeta(abs, meta) : this.d.vfs.keepJoined(abs, kept, meta))
          return
        }
      } else if (e.data && isDataFile(rel)) {
        // The copy and OneDrive's version laid in one turn, their IndexedDB writes awaited after (P-10): a change of the
        // file made while a write waits is never laid over unseen – it stays a change made here, over OneDrive's version.
        const copy = this.copyPath(rel)
        const kept = this.d.vfs.writeFileSync(absOf(copy), e.data)
        copies.push(copy)
        const taken = this.d.vfs.applyRemote(abs, bytes, meta, baseOf(rel, bytes))
        this.byId.set(meta.id, rel)
        await memoryFirst(Promise.all([kept, taken]).then(() => undefined))
        return
      }
    }
    this.byId.set(meta.id, rel)
    await memoryFirst(this.d.vfs.applyRemote(abs, bytes, meta, baseOf(rel, bytes)))
  }

  /**
   * A file gone from OneDrive (or from the data folder): gone here too – unless changed here since: a record or the settings stay
   * a copy `-IPHONE-` beside the path, or a version in the record's history when its folder is gone too (D885, T4716 – a change
   * made here never brings back what a computer moved out or removed), other files (the phone's own) go up again as new files.
   */
  private async dropRemote(rel: string, copies: string[], left: LeftRecord[]): Promise<void> {
    const abs = absOf(rel)
    const e = this.d.vfs.get(abs)
    if (!e) return
    if (e.meta) this.byId.delete(e.meta.id)
    if (e.dirty > 0 && e.data && isDataFile(rel)) {
      // Written here with its content as OneDrive's last (a save of the same): no change of this phone's – gone as an unchanged one.
      if (unchangedHere(rel, e)) return memoryFirst(this.d.vfs.applyRemote(abs, null, null))
      return this.leaveCopy(rel, e.data, copies, left)
    }
    await memoryFirst(e.dirty > 0 && e.data ? this.d.vfs.setMeta(abs, null) : this.d.vfs.applyRemote(abs, null, null))
  }

  /**
   * A record gone from the data folder on a computer, changed here (D885): this phone's version a copy `-IPHONE-` beside its path
   * (a new file, sent with the next push); its folder gone too (`folderKept` false) – that version goes to the record's history
   * instead (`keepInHistory`, T4716), no copy anywhere else. The record itself gone here – both laid in one turn, their IndexedDB
   * writes after (P-10). Called in the folder's turn of its path (`write`), the copy told to it after.
   */
  private async leaveCopy(rel: string, data: Uint8Array, copies: string[], left: LeftRecord[], folderKept: boolean = this.folderKept(rel)): Promise<void> {
    if (!folderKept) {
      const version = this.keepInHistory(rel, data)
      const gone = this.d.vfs.applyRemote(absOf(rel), null, null)
      left.push({ rel, copy: version.rel, history: true })
      await memoryFirst(Promise.all([version.write, gone]).then(() => undefined))
      return
    }
    const copy = this.copyPath(rel)
    const kept = this.d.vfs.writeFileSync(absOf(copy), data)
    const gone = this.d.vfs.applyRemote(absOf(rel), null, null)
    copies.push(copy)
    left.push({ rel, copy })
    await memoryFirst(Promise.all([kept, gone]).then(() => undefined))
  }

  /**
   * This phone's version of a record kept in the record's history (D837, the coordinator's decision for D885 – T4716): a version
   * `conflict` (`.history/<kind>/<id>/<time>_conflict_<rand>.json`, as `RecordHistory.snapshot` writes one – `savedBy` this
   * phone), a new file of this phone's own sent with the next push; shown by the history of every device, restored from there.
   * Its content not JSON (never written so by RD) – kept as its text.
   */
  private keepInHistory(rel: string, data: Uint8Array): { rel: string; write: Promise<void> } {
    const { kind, id } = historyKey(classify(rel)!)
    const text = decoder.decode(data)
    let record: unknown
    try {
      record = JSON.parse(text) as unknown
    } catch {
      record = text
    }
    const at = this.now()
    const dir = historyDir(kind, id)
    let name: string
    do name = `${dir}/${historyName(at, 'conflict', randomBytes(2).toString('hex'))}`
    while (this.d.vfs.get(absOf(name)))
    this.d.vfs.mkdirSync(absOf(dir), { recursive: true })
    const body = { savedAt: at, savedBy: this.d.computer ?? 'iphone', reason: 'conflict', record }
    return { rel: name, write: this.d.vfs.writeFileSync(absOf(name), encoder.encode(`${JSON.stringify(body, null, 2)}\n`)) }
  }

  /**
   * A copy of this phone's (`-IPHONE-`) whose record's folder is gone on OneDrive before the copy went up (D897, T4728): its content
   * goes to the record's history (`keepInHistory`) and the copy from the mirror (never on OneDrive – no tombstone), in the folder's
   * turn of its path; `left` says so of the record. Nothing sent (`DEFERRED`): the version goes up with the next push.
   */
  private async copyToHistory(rel: string, left: LeftRecord[]): Promise<Pushed> {
    const record = classify(rel)!.canonical
    await this.write([rel], async () => {
      const now = this.d.vfs.get(absOf(rel))
      // Joined or removed here meanwhile, sent by now, the mirror cleared: nothing to keep.
      if (!now?.data || now.meta) return
      const version = this.keepInHistory(record, now.data)
      const gone = this.d.vfs.applyRemote(absOf(rel), null, null)
      left.push({ rel: record, copy: version.rel, history: true })
      await memoryFirst(Promise.all([version.write, gone]).then(() => undefined))
    })
    return DEFERRED
  }

  /**
   * An item still in the data folder (anywhere under it – its parents asked for up to the folder or the drive's root): a file
   * moved by a computer, found by its id (P-13). Gone (null, the recycle bin) or out of the data folder – false.
   */
  private async inFolder(item: DriveItem | null): Promise<boolean> {
    for (let cur = item, depth = 0; cur && !cur.deleted && depth < 64; depth++) {
      const parent = cur.parentReference?.id
      if (!parent) return false
      if (idOf(parent) === this.rootId) return true
      cur = await this.d.graph.item(parent)
    }
    return false
  }

  /**
   * Files moved on OneDrive, all at once (`Vfs.moveEntries` – two names swapped, a chain A→B, B→C). What a move lands on
   * and no move takes away (a file removed there, a new file of this phone, a file replaced) is replaced – its item no
   * longer leads there; a change made here and not sent yet stays (T4084, as in `takeRemote`): a record or the settings
   * as a copy `-IPHONE-` beside it, the phone's own log joined with the moved file by line (its presence, a note – this
   * phone's bytes) and sent over it; other files – the moved one (T4064). Everything laid in one turn, the IndexedDB writes
   * awaited after (P-10): a change made here while one waits is never laid over by the move.
   */
  private async moveFiles(moves: ReadonlyArray<{ id: string; from: string; to: string }>, copies: string[]): Promise<void> {
    const sources = new Set(moves.map((m) => m.from))
    const joined: Array<{ rel: string; bytes: Uint8Array }> = []
    const writes: Array<Promise<void>> = []
    for (const m of moves) {
      if (sources.has(m.to)) continue
      const under = this.d.vfs.get(absOf(m.to))
      if (!under) continue
      if (under.meta && this.byId.get(under.meta.id) === m.to) this.byId.delete(under.meta.id)
      if (under.dirty === 0 || !under.data) continue
      const moved = this.d.vfs.get(absOf(m.from))?.data ?? null
      if (moved && sameBytes(moved, under.data)) continue
      if (isOwnFile(m.to)) {
        const bytes = moved ? joinOwn(m.to, under.data, moved, false) : under.data
        if (!moved || !sameBytes(bytes, moved)) joined.push({ rel: m.to, bytes })
      } else if (isDataFile(m.to)) {
        const copy = this.copyPath(m.to)
        writes.push(this.d.vfs.writeFileSync(absOf(copy), under.data))
        copies.push(copy)
      }
    }
    writes.push(this.d.vfs.moveEntries(moves.map((m) => ({ from: absOf(m.from), to: absOf(m.to) }))))
    for (const m of moves) this.byId.set(m.id, m.to)
    for (const j of joined) writes.push(this.d.vfs.keepJoined(absOf(j.rel), j.bytes, this.d.vfs.get(absOf(j.rel))?.meta ?? null))
    await memoryFirst(Promise.all(writes).then(() => undefined))
  }

  /**
   * The changes of OneDrive since the last pull (everything the first time), each file read as it is there now: the files
   * of the mirror (`mirrored`) and those fetched on demand before (an older log, an attachment's file). A file OneDrive
   * refuses to give is reported (`failed`) and tried again in the next pull; no connection, the token and the server's
   * trouble stop the pull.
   */
  async pull(progress?: (done: number, total: number) => void, sink?: RunSink, cut?: AbortSignal): Promise<PullResult> {
    // `cut` (TE-5): the delta's pages and the downloads – the long waits of a pull – end at once with `PullCutError` when it aborts.
    this.pullCut = cut
    try {
      return await this.pullRun(progress, sink)
    } finally {
      this.pullCut = undefined
    }
  }

  private async pullRun(progress?: (done: number, total: number) => void, sink?: RunSink): Promise<PullResult> {
    const today = logicalDayOf(this.now())
    const listing = await this.listChanges()
    try {
      return await this.pullFrom(listing, today, progress, sink)
    } catch (e) {
      if (!(e instanceof ManyNewFolders)) throw e
    }
    // Many folders new to the mirror at once (moved in from outside the data folder – P-46): one listing of the whole folder
    // instead of a request for the children of each – noted as begun (`FULL_TRY_KEY`), one that failed not again for
    // `FULL_RETRY_MS`: meanwhile the changes are taken without the new folders (their link not kept – they stay new).
    if (await this.fullAllowed()) return this.pullFrom(await this.listChanges(true), today, progress, sink)
    return this.pullFrom(listing, today, progress, sink, false)
  }

  /** A listing of the whole folder may begin now (none begun for `FULL_RETRY_MS`) – noted as begun. */
  private async fullAllowed(): Promise<boolean> {
    const now = this.now()
    const tried = Date.parse((await this.d.state.get<string>(FULL_TRY_KEY)) ?? '')
    if (Math.abs(now - tried) < FULL_RETRY_MS) return false
    await this.d.state.set(FULL_TRY_KEY, new Date(now).toISOString())
    return true
  }

  /**
   * The folder tree changes in memory with this pull and is kept (`saveFolders`) only at its end: a pull that fails leaves the
   * tree as it was – the same changes come again (the delta link is not kept either). The list of versions of records the same
   * (T4712 – the changes coming again change it again, and it is kept then). What memory took of them already is skipped then;
   * its IndexedDB write goes again before anything is kept as done (`Vfs.flushed`, P-3). Each goes back only when it failed before
   * its own write to the state (`saved`, T4726): kept there, memory stays as the state is (the next start reads it so).
   */
  private async pullFrom(listing: { items: DriveItem[]; full: boolean; deltaLink: string | null }, today: string, progress?: (done: number, total: number) => void, sink?: RunSink, listNew = true): Promise<PullResult> {
    const tree = new Map(this.folders)
    const versions = new Map(this.historyIndex)
    const did: RunSink = { copies: [], left: [] }
    const saved: PullSaved = { folders: false, versions: false }
    try {
      return await this.applyChanges(listing.items, listing.full, listing.deltaLink, today, progress, did, listNew, saved)
    } catch (e) {
      if (!saved.folders) {
        this.folders.clear()
        for (const [id, f] of tree) this.folders.set(id, f)
        this.paths = new Map()
      }
      if (!saved.versions) {
        this.historyIndex.clear()
        for (const [id, rel] of versions) this.historyIndex.set(id, rel)
      }
      throw e
    } finally {
      sink?.copies.push(...did.copies)
      sink?.left.push(...did.left)
    }
  }

  /**
   * Every page of the delta since the last link (from the start when none, too old or `whole`) – and at least once a day
   * (`FULL_EVERY_MS`, P-46): a file moved out of the data folder never comes in the delta, only a listing of the whole folder
   * shows it gone (checked on OneDrive Personal 3.12). No time of the last one kept (a mirror of an earlier version) – listed
   * whole now. A daily listing that failed is tried again after `FULL_RETRY_MS`: meanwhile the saved link brings the changes.
   * The versions of records not listed whole yet (a mirror of an earlier version – T4711): listed whole at once (as a daily one
   * that failed – not again for `FULL_RETRY_MS`).
   */
  private async listChanges(whole = false): Promise<{ items: DriveItem[]; full: boolean; deltaLink: string | null }> {
    let link = whole ? null : ((await this.d.state.get<string>('deltaLink')) ?? null)
    if (link && (this.historyListed ? await this.fullDue() : await this.fullAllowed())) link = null
    let full = !link
    const items: DriveItem[] = []
    for (;;) {
      let page
      try {
        page = await unlessCut(this.d.graph.delta(this.rootId, link), this.pullCut)
      } catch (e) {
        // The link too old (410 resyncRequired): the whole folder listed again and compared.
        if (e instanceof GraphError && e.status === 410 && link) {
          link = null
          full = true
          items.length = 0
          continue
        }
        // The folder's item not there (removed to the recycle bin with everything in it): never „no changes”.
        if (e instanceof GraphError && e.status === 404) throw new RootGoneError()
        throw e
      }
      items.push(...page.value)
      if (page['@odata.nextLink']) {
        link = page['@odata.nextLink']
        continue
      }
      return { items, full, deltaLink: page['@odata.deltaLink'] ?? null }
    }
  }

  /**
   * The daily listing of the whole folder due now (P-46) – noted as begun first: one that fails (a server's trouble, no
   * connection, a file refused on the way) is not begun again for `FULL_RETRY_MS`. The phone's clock set back or forth by more
   * than a day counts as a day gone by too.
   */
  private async fullDue(): Promise<boolean> {
    const last = Date.parse((await this.d.state.get<string>(FULL_KEY)) ?? '')
    if (Math.abs(this.now() - last) < FULL_EVERY_MS) return false
    return this.fullAllowed()
  }

  /**
   * A folder new to the mirror is listed (P-46) when the mirror may keep its files (`mirroredDir`) and the changes do not bring
   * all of its children (`folder.childCount` – unknown: listed): a folder made with its files, or back from the recycle bin
   * with them, costs no request.
   */
  private wantsListing(folder: DriveItem, items: readonly DriveItem[]): boolean {
    const rel = this.folderPath(folder.id)
    if (rel == null || !mirroredDir(rel)) return false
    const count = folder.folder?.childCount
    if (typeof count !== 'number') return true
    return count > items.filter((it) => !it.deleted && it.parentReference?.id === folder.id).length
  }

  /**
   * The children of folders new to the mirror the changes lack (P-46), deeper folders too (added to the tree and to `puts`):
   * taken as items of the delta. A folder gone meanwhile – nothing; one OneDrive refuses to list (403…) – `skipped` (the pull
   * takes the rest, its delta link stays – the next one asks again); no connection, the token, the server's trouble – the pull
   * stops. More than `NEW_FOLDERS_LISTED` of them – `ManyNewFolders` (the whole folder listed instead).
   */
  private async listNewFolders(fresh: readonly string[], items: readonly DriveItem[], puts: FolderNode[]): Promise<{ items: DriveItem[]; skipped: string[] }> {
    if (fresh.length > NEW_FOLDERS_LISTED) throw new ManyNewFolders()
    const known = new Set(items.map((it) => it.id))
    const out: DriveItem[] = []
    const skipped: string[] = []
    const queue = [...fresh]
    let asked = 0
    while (queue.length) {
      const id = queue.shift()!
      if (++asked > NEW_FOLDERS_LISTED) throw new ManyNewFolders()
      let children: DriveItem[]
      try {
        children = await this.d.graph.children(id)
      } catch (e) {
        if (e instanceof GraphError && (e.status === 404 || e.status === 410)) continue
        if (isItemError(e)) {
          skipped.push(id)
          continue
        }
        throw e
      }
      for (const it of children) {
        if (known.has(it.id) || it.deleted) continue
        known.add(it.id)
        out.push(it.parentReference?.id ? it : { ...it, parentReference: { ...it.parentReference, id } })
        if (!it.folder || this.folders.has(it.id)) continue
        const node: FolderNode = { id: it.id, name: it.name ?? '', parentId: id }
        this.folders.set(it.id, node)
        puts.push(node)
        this.paths = new Map()
        if (this.wantsListing(it, [])) queue.push(it.id)
      }
    }
    return { items: out, skipped }
  }

  private async applyChanges(listed: DriveItem[], full: boolean, deltaLink: string | null, today: string, progress: ((done: number, total: number) => void) | undefined, did: RunSink, listNew: boolean, saved: PullSaved): Promise<PullResult> {
    const rootId = this.rootId
    let items = lastOccurrences(listed)
    /**
     * An item of the changes in no known place (its parent's id in another form in one answer – P-8): its change is not taken
     * now, nothing of it leaves the mirror, and the delta's link stays where it was (the next pull asks for it again – the
     * daily listing of the whole folder too). A whole listing keeps its link: listed again, it would be the same.
     */
    let unplaced = false
    // The folders first (a file's path comes from them): the latest state of each one changed or removed.
    const folderChanges = new Map<string, FolderNode | null>()
    const folderItems = new Map<string, DriveItem>()
    for (const it of items) {
      if (it.id === rootId) {
        if (it.deleted) throw new RootGoneError()
        continue
      }
      if (it.deleted) {
        if (this.folders.has(it.id)) folderChanges.set(it.id, null)
        else folderChanges.delete(it.id)
        continue
      }
      if (it.folder) {
        folderChanges.set(it.id, { id: it.id, name: it.name ?? '', parentId: it.parentReference?.id ?? null })
        folderItems.set(it.id, it)
      }
    }
    for (const [id, node] of folderChanges) {
      const known = this.folders.get(id)
      if (node && known && known.name === node.name && known.parentId === node.parentId) folderChanges.delete(id)
    }
    // Listed whole: a folder of the tree the list lacks is gone from the data folder (moved out of it – no delta tells it):
    // removed with its subtree, as one the delta reports removed – moved back in, it is new again (its files listed, P-46).
    if (full) {
      const listedNow = new Set(items.filter((it) => !it.deleted).map((it) => it.id))
      for (const id of this.folders.keys()) if (id !== rootId && !listedNow.has(id)) folderChanges.set(id, null)
    }
    // Their paths before any of them changes (the tree as it was), then the changes.
    const before = new Map<string, string | null>()
    for (const id of folderChanges.keys()) if (this.folders.has(id)) before.set(id, this.folderPath(id))
    const removedFolders: string[] = []
    const was = new Map<string, FolderNode | undefined>()
    for (const [id, node] of folderChanges) {
      if (node) {
        was.set(id, this.folders.get(id))
        this.folders.set(id, node)
      } else removedFolders.push(id)
    }
    // A folder changed to no known place (P-8): its change waits – the folder stays as it was (a new one is not there yet),
    // never taking its files out of the mirror; a folder under it then too.
    const settle = (): void => {
      for (let again = true; again; ) {
        again = false
        this.paths = new Map()
        for (const [id, prev] of was) {
          if (this.folderPath(id) != null) continue
          if (prev) this.folders.set(id, prev)
          else this.folders.delete(id)
          was.delete(id)
          folderChanges.delete(id)
          before.delete(id)
          unplaced = true
          again = true
        }
      }
    }
    settle()
    // A folder new to the mirror in a delta (moved in from outside the data folder – its files never come with it, checked
    // 3.12) whose files the delta lacks: listed now, as the files of the delta (P-46). One OneDrive refuses to list waits as a
    // change in no known place (the delta link stays – the next pull finds it new again): out of the tree, what is under it too.
    const listedPuts: FolderNode[] = []
    if (!full) {
      const fresh = [...was].filter(([id, prev]) => !prev && this.wantsListing(folderItems.get(id)!, items)).map(([id]) => id)
      if (fresh.length) {
        // Listed now – or, within the pause after a whole listing that failed (`pull`), not: they wait as refused ones.
        const listed = listNew ? await this.listNewFolders(fresh, items, listedPuts) : { items: [], skipped: fresh }
        items = [...items, ...listed.items]
        if (listed.skipped.length) {
          // A folder refused (or one found under a new folder by its listing): the new folder of the changes it is under waits
          // whole – not kept, so the next pull finds it new and lists it again (a known one would never be listed again).
          const undo = new Set<string>()
          for (const id of listed.skipped) {
            let top = id
            for (let p: string | null | undefined = id, depth = 0; p && depth < 64; p = this.folders.get(p)?.parentId, depth++) if (fresh.includes(p)) top = p
            undo.add(top)
          }
          for (const id of undo) {
            this.folders.delete(id)
            was.delete(id)
            folderChanges.delete(id)
            before.delete(id)
          }
          unplaced = true
          settle()
          // The folders its listing found under it: out of the tree too (listed again with it next time).
          for (const f of listedPuts) if (this.folders.get(f.id) === f && this.folderPath(f.id) == null) this.folders.delete(f.id)
          this.paths = new Map()
        }
      }
    }
    const folderPuts = [...[...was.keys()].map((id) => this.folders.get(id)!), ...listedPuts.filter((f) => this.folders.get(f.id) === f && this.folderPath(f.id) != null)]
    // A folder removed: its whole subtree as it is now (a folder moved out of it in the same changes stays).
    const folderDeletes = new Set<string>()
    for (const id of removedFolders) {
      folderDeletes.add(id)
      for (const [fid, f] of this.folders) {
        let p: string | null = f.parentId
        while (p && p !== id) p = this.folders.get(p)?.parentId ?? null
        if (p === id) folderDeletes.add(fid)
      }
    }
    for (const id of folderDeletes) this.folders.delete(id)
    this.paths = new Map()

    // Where each file of the mirror is now (null – gone), by its id: under a folder changed – the deepest one's new path
    // (null – removed with it); a file of the changes – its own path; a file removed – null.
    const relocated: Array<{ old: string; now: string | null }> = []
    for (const [id, old] of before) if (old) relocated.push({ old, now: folderDeletes.has(id) ? null : this.folderPath(id) })
    relocated.sort((a, b) => b.old.length - a.old.length)
    const targets = new Map<string, string | null>()
    if (relocated.length)
      for (const [id, rel] of this.byId) {
        const r = relocated.find((x) => rel.startsWith(`${x.old}/`))
        if (r) targets.set(id, r.now == null ? null : `${r.now}${rel.slice(r.old.length)}`)
      }

    // D837: the versions of records listed by name – moved with their folder, gone with it. The records whose versions changed
    // are kept at the end (each one's list – T4719).
    const versionsOf = new Set<string>()
    const putVersion = (id: string, rel: string): void => {
      const was = this.historyIndex.get(id)
      if (was === rel) return
      if (was != null) versionsOf.add(recordOfVersion(was))
      this.historyIndex.set(id, rel)
      versionsOf.add(recordOfVersion(rel))
    }
    const dropVersion = (id: string): void => {
      const was = this.historyIndex.get(id)
      if (was == null) return
      this.historyIndex.delete(id)
      versionsOf.add(recordOfVersion(was))
    }
    if (relocated.length)
      for (const [id, rel] of [...this.historyIndex]) {
        const r = relocated.find((x) => rel.startsWith(`${x.old}/`))
        if (!r) continue
        const now = r.now == null ? null : `${r.now}${rel.slice(r.old.length)}`
        if (now != null && placeOf(now) === 'history') putVersion(id, now)
        else dropVersion(id)
      }

    const downloads: Array<{ item: DriveItem; rel: string }> = []
    const metaOnly: Array<{ rel: string; meta: RemoteMeta }> = []
    const seen = new Set<string>()
    for (const it of items) {
      if (it.id === rootId || it.folder || folderChanges.has(it.id) || folderDeletes.has(it.id)) continue
      if (it.deleted) {
        targets.set(it.id, null)
        dropVersion(it.id)
        continue
      }
      if (!it.file) continue
      // On OneDrive (listed): never „gone there” in a whole listing – also when its place is not known now (P-8).
      seen.add(it.id)
      const rel = this.filePath(it)
      if (rel == null) {
        unplaced = true
        continue
      }
      targets.set(it.id, rel)
      if (placeOf(rel) === 'history') putVersion(it.id, rel)
      else dropVersion(it.id)
      const prev = this.byId.get(it.id)
      // What the mirror has of it (where it was).
      const e = this.d.vfs.get(absOf(prev ?? rel))
      // Not in the mirror's set and never fetched here: left on OneDrive.
      if (!mirrored(rel, today) && !e && !prev) continue
      if (e?.meta && e.meta.id === it.id && sameVersion(e.meta, it)) {
        if (e.meta.eTag !== it.eTag) metaOnly.push({ rel, meta: metaOf(it) })
        continue
      }
      downloads.push({ item: it, rel })
    }
    // Listed whole: a version of a record the list lacks is gone there (D837).
    if (full)
      for (const id of [...this.historyIndex.keys()]) if (!seen.has(id)) dropVersion(id)
    // Listed whole: what the phone has from OneDrive and the list lacks is gone there.
    if (full)
      for (const e of this.d.vfs.entriesUnder(MIRROR)) {
        const rel = relOf(e.path)
        if (!rel || !e.meta || seen.has(e.meta.id)) continue
        if (!this.byId.has(e.meta.id)) this.byId.set(e.meta.id, rel)
        targets.set(e.meta.id, null)
      }

    // The files OneDrive refused to give before: asked for again (the delta brings them only when they change).
    const failed: FailedFile[] = []
    const retryBefore = (await this.d.state.get<RetryDownload[]>(RETRY_KEY)) ?? []
    const retryById = new Map(retryBefore.map((r) => [r.id, r]))
    const retry = new Map<string, RetryDownload>()
    const incoming = new Set(downloads.map((w) => w.rel))
    for (const r of retryBefore) {
      const id = r.id
      if (seen.has(id) || targets.get(id) === null) continue
      let it: DriveItem | null
      try {
        it = await this.d.graph.item(id)
      } catch (e) {
        if (!isItemError(e)) throw e
        retry.set(id, r)
        failed.push(failure(r.rel, e))
        continue
      }
      if (!it?.file) continue
      const rel = this.filePath(it)
      if (rel == null || incoming.has(rel)) continue
      const e = this.d.vfs.get(absOf(rel))
      if (e?.meta && e.meta.id === it.id && sameVersion(e.meta, it) && e.data) continue
      downloads.push({ item: it, rel })
      incoming.add(rel)
    }

    // A file removed where another one comes (replaced on OneDrive by a new item of the name): removed only with the new
    // one's download – the folder never sees it gone in between; where another file moves – removed before it moves in.
    const moves: Array<{ id: string; from: string; to: string }> = []
    const removals: Array<{ id: string; rel: string }> = []
    for (const [id, to] of targets) {
      const from = this.byId.get(id)
      if (from === undefined || from === to) continue
      // Not in the mirror any more (a stale mark): nothing to move or remove.
      if (!this.d.vfs.get(absOf(from))) this.byId.delete(id)
      else if (to === null) removals.push({ id, rel: from })
      else moves.push({ id, from, to })
    }
    const moveTargets = new Set(moves.map((m) => m.to))
    // A path whose file comes again as a new item → the removed one (it stays until the new one's download).
    const replaced = new Map(removals.filter((r) => incoming.has(r.rel)).map((r) => [r.rel, r.id]))
    const early = removals.filter((r) => !replaced.has(r.rel) && moveTargets.has(r.rel)).map((r) => r.rel)
    const dropped = removals.filter((r) => !replaced.has(r.rel) && !moveTargets.has(r.rel)).map((r) => r.rel)

    const changed: string[] = []
    const copies = did.copies
    const left = did.left
    if (early.length || moves.length || metaOnly.length) {
      const rels = [...early, ...moves.flatMap((m) => [m.from, m.to])]
      await this.write(rels, async () => {
        // Laid in one turn with the moves (P-10), their IndexedDB writes awaited after: a change made here meanwhile is never
        // laid over by them.
        const drops = early.map((rel) => this.dropRemote(rel, copies, left))
        await this.moveFiles(moves, copies)
        await Promise.all(drops)
        for (const m of metaOnly) await memoryFirst(this.d.vfs.setMeta(absOf(m.rel), m.meta))
      })
      // The copies kept of what the moves landed on are read by the folder too.
      if (copies.length && this.d.apply) await this.write([...copies], async () => undefined)
      changed.push(...rels)
    }
    for (let i = 0; i < dropped.length; i += BATCH) {
      const batch = dropped.slice(i, i + BATCH)
      const before = copies.length
      await this.write(batch, async () => {
        for (const rel of batch) await this.dropRemote(rel, copies, left)
      })
      // The copies kept of records gone (D885) are read by the folder too.
      if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
      changed.push(...batch)
    }

    let done = 0
    progress?.(0, downloads.length)
    // A download that stops the pull (no connection, the server's trouble) stops the whole pool at once (P-15): the pull is
    // rejected now, the downloads still under way take no other file, their answers are dropped and say no progress.
    let halted = false
    for (let i = 0; i < downloads.length; i += BATCH) {
      const batch = downloads.slice(i, i + BATCH)
      const got = new Array<{ bytes: Uint8Array; item: DriveItem } | 'gone' | 'failed'>(batch.length).fill('failed')
      let next = 0
      const worker = async () => {
        while (!halted && next < batch.length) {
          const k = next++
          const { item, rel } = batch[k]!
          try {
            const read = await unlessCut(this.d.graph.read(item), this.pullCut)
            if (halted) return
            got[k] = read
          } catch (e) {
            if (halted) return
            // Gone meanwhile: the next pull reports its removal (a file it replaced goes now).
            if (e instanceof GraphError && (e.status === 404 || e.status === 410)) got[k] = 'gone'
            else if (isItemError(e)) {
              // The file it replaces (here or in an earlier pull) waits for it – while it is still at this path.
              const was = replaced.get(rel) ?? retryById.get(item.id)?.replaced
              retry.set(item.id, was != null && this.byId.get(was) === rel ? { id: item.id, rel, replaced: was } : { id: item.id, rel })
              failed.push(failure(rel, e))
            } else {
              halted = true
              throw e
            }
          }
          progress?.(++done, downloads.length)
        }
      }
      await Promise.all(Array.from({ length: Math.min(this.parallel, batch.length) }, worker))
      const rels = batch.filter((b, k) => typeof got[k] === 'object' || (got[k] === 'gone' && replaced.has(b.rel))).map((b) => b.rel)
      if (!rels.length) continue
      const before = copies.length
      await this.write(rels, async () => {
        for (let k = 0; k < batch.length; k++) {
          const read = got[k]
          const { rel } = batch[k]!
          // The tags of the version read (written there after the delta listed it – its own, P-2).
          if (typeof read === 'object') await this.takeRemote(rel, read.bytes, metaOf(read.item), copies)
          else if (read === 'gone' && replaced.has(rel)) await this.dropRemote(rel, copies, left)
        }
      })
      // The copies made in this batch are read by the folder too.
      if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
      changed.push(...rels)
    }

    // A file kept for the new item that replaced it, whose download OneDrive refused before: that item no longer awaited
    // at its path (gone, moved elsewhere, come) – the old file goes too, unless the new one already took its place. The
    // old item back on OneDrive (from the recycle bin, moved there and back – in this delta, moved by it) is a live file
    // again: it stays, as it stays where it is no longer at that path (T4091).
    const orphans: string[] = []
    const movedIds = new Set(moves.map((m) => m.id))
    for (const r of retryBefore) {
      if (!r.replaced || retry.get(r.id)?.replaced === r.replaced) continue
      if (seen.has(r.replaced) || movedIds.has(r.replaced)) continue
      const rel = this.byId.get(r.replaced)
      if (rel === r.rel && this.d.vfs.get(absOf(rel))?.meta?.id === r.replaced) orphans.push(rel)
    }
    if (orphans.length) {
      const before = copies.length
      await this.write(orphans, async () => {
        for (const rel of orphans) await this.dropRemote(rel, copies, left)
      })
      if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
      changed.push(...orphans)
    }

    // D844: the files fetched on demand not opened for long go from the phone (with this pull's writes below).
    const swept = await this.sweep(today, changed).catch(() => false)

    // Every file of this pull kept in IndexedDB first (P-3): the folders, the downloads to try again and the delta link
    // never run ahead of the mirror the next start finds – a write that failed rejects the pull.
    await this.d.vfs.flushed()
    await this.d.state.saveFolders(
      folderPuts.filter((f) => this.folders.has(f.id)),
      [...folderDeletes]
    )
    saved.folders = true
    if (retry.size || retryBefore.length) await this.d.state.set(RETRY_KEY, retry.size ? [...retry.values()] : undefined)
    // The lists of the records whose versions changed (T4719), and – listed whole – that the names are all of them (T4711).
    const lists = new Map<string, Record<string, string>>([...versionsOf].map((r) => [r, {}]))
    for (const [id, rel] of this.historyIndex) {
      const list = lists.get(recordOfVersion(rel))
      if (list) list[id] = rel.slice(rel.lastIndexOf('/') + 1)
    }
    const versionWrites: Array<readonly [string, unknown]> = [...lists].map(([r, list]) => [`${HISTORY_PREFIX}${r}`, Object.keys(list).length ? list : undefined] as const)
    if (full && !this.historyListed) versionWrites.push([HISTORY_LISTED_KEY, true])
    await this.d.state.setMany(versionWrites)
    saved.versions = true
    if (full) this.historyListed = true
    if (deltaLink && (full || !unplaced)) await this.d.state.set('deltaLink', deltaLink)
    if (full) await this.d.state.set(FULL_KEY, new Date(this.now()).toISOString())
    if (swept) {
      await this.d.state.set(OPENED_KEY, Object.fromEntries(this.openedAt))
      await this.d.state.set(SWEPT_KEY, new Date(this.now()).toISOString())
    }
    await this.d.state.set('lastPull', new Date(this.now()).toISOString())
    return { changed, copies, failed, left }
  }

  /**
   * The changes made here sent to OneDrive, the oldest first – the phone's presence after all of them: it names the day's last
   * event of its log (`lastEvents`), and a presence there ahead of its log would hold a computer's freeze of that day (T4045) –
   * also when the log changed after it or its new day's folder is made on the way. A change OneDrive refuses (too large,
   * locked, no access…) is reported (`failed`) and stays to be sent – the next ones still go; no connection, the token and the
   * server's trouble stop the run.
   */
  async push(sink?: RunSink): Promise<PushResult> {
    const copies: string[] = []
    const left: LeftRecord[] = []
    this.slowUpload = false
    try {
      return await this.pushAll(copies, left)
    } finally {
      sink?.copies.push(...copies)
      sink?.left.push(...left)
    }
  }

  private async pushAll(copies: string[], left: LeftRecord[]): Promise<PushResult> {
    let sent = 0
    const failed: FailedFile[] = []
    const dirty = this.d.vfs.dirtyEntries()
    const isPresence = (e: StoredEntry) => {
      const rel = relOf(e.path)
      return rel != null && placeOf(rel) === 'presence'
    }
    for (const listed of [...dirty.filter((e) => !isPresence(e)), ...dirty.filter(isPresence)]) {
      const rel = relOf(listed.path)
      if (rel == null) continue
      const e = this.d.vfs.get(listed.path)
      if (!e || e.dirty === 0) continue
      try {
        // A change that waits for the pull (its file moved there – P-13) went nowhere: not counted as sent (T4718).
        const done = e.data == null ? await this.pushRemoval(rel, e, copies) : await this.pushFile(rel, e, copies, left)
        if (done !== DEFERRED) sent++
      } catch (err) {
        if (!isItemError(err)) throw err
        failed.push(failure(rel, err))
      }
    }
    // The marks of the sent changes kept in IndexedDB before the push counts as done (P-3); not kept – what it did is told
    // with that failure (D834).
    try {
      await this.d.vfs.flushed()
    } catch (e) {
      throw new UnkeptPushError(e, { sent, copies, failed, left })
    }
    if (sent) await this.d.state.set('lastPush', new Date(this.now()).toISOString())
    return { sent, copies, failed, left }
  }

  private async pushFile(rel: string, e: StoredEntry, copies: string[], left: LeftRecord[], again = false): Promise<Pushed> {
    const abs = absOf(rel)
    // The phone's own files too: written whole (a log too – Graph does not append, T4001) over the version this phone knows,
    // none known – as a new file: OneDrive's ahead of the mirror (a write to IndexedDB lost, P-3; an upload whose answer was
    // lost) is joined first (412, 409 → `resolveConflict`, `joinOwn`) – never replaced unseen.
    const opts = { ifMatch: e.meta?.eTag ?? null, newOnly: !e.meta }
    // A copy of this phone's (`-IPHONE-`) not sent yet whose record's folder a computer removed meanwhile (moved out, deleted):
    // its change goes to the record's history (D897, T4728) – an upload would make that folder again (OneDrive makes the folders
    // of a path; a stricter server's 404 – `ensureFolders`). Asked on OneDrive first (a copy is rare – one request).
    if (!e.meta && isPhoneCopy(rel) && dirOf(rel) && !(await this.folderThere(rel))) return this.copyToHistory(rel, left)
    // A record's upload known before it goes (P-2): a version there with this content is this phone's, its answer lost. Its
    // IndexedDB write goes first (kept in milliseconds – the upload takes longer); the upload never waits for it (a storage
    // gone or slow, D834 – the background has ~30 s), nor for the mark after it.
    const hash = baseOf(rel, e.data!)
    const unconfirmed = this.d.vfs.get(abs)?.sent ?? null
    if (hash) void memoryFirst(this.d.vfs.setSent(abs, hash))
    const upload = async () => {
      try {
        return await this.d.graph.upload(this.rootId, rel, e.data!, opts)
      } catch (err) {
        // A large file's content with no answer in time (a slow uplink – P-14): this file's failure, tried again in the next run –
        // the changes after it still go. A small one, a second one in this push (the connection is dead, each would wait its whole
        // time), the requests around the content (the session made, asked where it stands): no connection, the push stops.
        if (err instanceof UploadBodyTimeout && e.data!.length >= SLOW_UPLOAD_FROM && !this.slowUpload) {
          this.slowUpload = true
          throw new GraphError(499, UPLOAD_TIMEOUT, `${rel}: ${err.message}`)
        }
        throw err
      }
    }
    let res = await upload()
    if (!res.ok && res.status === 404) {
      // A folder of the path missing there (a new day of logs, a new year of days): made, then the upload again.
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
      if (dir) await this.d.graph.ensureFolders(this.rootId, dir)
      res = await upload()
    }
    if (res.ok) {
      const meta = metaOf(res.item)
      this.byId.set(meta.id, rel)
      const now = this.d.vfs.get(abs)
      if (!now?.data) {
        // Removed here while it went up: removed there too – with the removal's tombstone (a record made here keeps one, its
        // upload's answer may be lost – P-2); changed there meanwhile – the tombstone learns this version, the next push decides.
        const r = await this.d.graph.remove(meta.id, meta.eTag)
        const gone = r === 'ok' || r === 'gone'
        if (gone) this.byId.delete(meta.id)
        if (now) void memoryFirst(gone ? this.d.vfs.markSynced(abs, now.dirty, null) : this.d.vfs.setMeta(abs, meta))
        return
      }
      void memoryFirst(this.d.vfs.markSynced(abs, e.dirty, meta, hash))
      return
    }
    // Refused (412, 409, 404): sent once, this upload never landed – an earlier one whose answer was lost stays what this phone sent
    // (P-2). Sent again by the client after OneDrive's 5xx (`resent`, FI T637–T638): OneDrive may have taken the first sending and
    // refused the second over the old version – its hash stays among the sent until OneDrive's version is read (`resolveConflict`):
    // this phone's own – no copy, a change made since goes over it; another device's – a copy (`takeRemote` clears it either way);
    // nothing there – out of the list.
    const refused = (): void => {
      if (hash && this.d.vfs.get(abs)?.sent === hash) void memoryFirst(this.d.vfs.setSent(abs, unconfirmed))
    }
    if (!res.resent || res.status === 404) refused()
    if (res.status === 404) throw new GraphError(404, 'itemNotFound', `Nie udało się wysłać ${rel} – brak folderu na OneDrive.`)
    return this.resolveConflict(rel, e, copies, left, again, res.resent ? refused : undefined)
  }

  /**
   * The upload refused – the file changed (or appeared) there since: OneDrive's version here, this phone's as a copy; a change
   * kept over it (`takeRemote`: the phone's own file joined with it, a record's version this phone's own – P-2) is sent again at
   * once. Only its eTag changed there (renamed and back, its details – the same content, cTag): the change goes again over it.
   * No file at its path any more – the item it was made on looked for by its id (a push before the pull, P-13): moved within
   * the data folder – the change waits for the pull (it moves it there – `DEFERRED`, not sent now), then goes over it; gone from
   * the data folder (moved out, the recycle bin) – a record's change stays a copy (its folder gone too – a version in its history,
   * T4716), the record is not brought back (D885).
   */
  private async resolveConflict(rel: string, e: StoredEntry, copies: string[], left: LeftRecord[], again: boolean, refused?: () => void): Promise<Pushed> {
    const abs = absOf(rel)
    const remote = await this.d.graph.itemUnder(this.rootId, rel)
    if (!remote) {
      // Nothing at its path: an upload sent again (`resent`) did not land here either – its hash out of the sent (FI T638).
      refused?.()
      if (e.meta) {
        if (await this.inFolder(await this.d.graph.item(e.meta.id))) return DEFERRED
        if (isDataFile(rel)) {
          const id = e.meta.id
          const before = copies.length
          // Its folder removed there too: the change goes to the record's history (T4716 – never a copy making that folder again).
          const folderKept = await this.folderThere(rel)
          await this.write([rel], async () => {
            const now = this.d.vfs.get(abs)
            // Removed here meanwhile, the mirror cleared (another folder, signed out): nothing to keep.
            if (!now?.data) return
            if (this.byId.get(id) === rel) this.byId.delete(id)
            // Saved here with OneDrive's last content (no change of this phone's): gone as an unchanged one, no copy.
            if (unchangedHere(rel, now)) return memoryFirst(this.d.vfs.applyRemote(abs, null, null))
            await this.leaveCopy(rel, now.data, copies, left, folderKept)
          })
          if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
          return
        }
      }
      // Gone there meanwhile: this phone's version goes up as a new file next time. The old item's id no longer names the path
      // (TE-4): its „deleted” coming later in the delta never drops the file sent again under a new id.
      if (e.meta && this.byId.get(e.meta.id) === rel) this.byId.delete(e.meta.id)
      await memoryFirst(this.d.vfs.setMeta(abs, null))
      return
    }
    if (!again && e.meta && remote.id === e.meta.id && remote.cTag && e.meta.cTag && sameTag(remote.cTag, e.meta.cTag)) {
      this.byId.set(remote.id, rel)
      await memoryFirst(this.d.vfs.setMeta(abs, metaOf(remote)))
      const fresh = this.d.vfs.get(abs)
      if (fresh && fresh.dirty > 0 && fresh.data) return this.pushFile(rel, fresh, copies, left, true)
      return
    }
    const read = await this.d.graph.read(remote)
    const before = copies.length
    await this.write([rel], () => this.takeRemote(rel, read.bytes, metaOf(read.item), copies))
    if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
    // The change kept over OneDrive's version (the phone's own file joined with it; a record's version this phone's – P-2):
    // it goes up over it now (once – a second 412 waits for the next run).
    if (!again) {
      const fresh = this.d.vfs.get(abs)
      if (fresh && fresh.dirty > 0 && fresh.data) return this.pushFile(rel, fresh, copies, left, true)
    }
  }

  private async pushRemoval(rel: string, e: StoredEntry, copies: string[]): Promise<Pushed> {
    const abs = absOf(rel)
    // The removal done (or nothing to remove there): the tombstone goes (its IndexedDB write – not waited for, as a change's mark).
    const removed = (id?: string): void => {
      if (id) this.byId.delete(id)
      void memoryFirst(this.d.vfs.markSynced(abs, e.dirty, null))
    }
    let remote: DriveItem | null
    if (e.meta) {
      const r = await this.d.graph.remove(e.meta.id, e.meta.eTag || null)
      if (r === 'ok' || r === 'gone') return removed(e.meta.id)
      // Changed there since it was read here: that version comes back (nothing a computer wrote is removed unseen).
      remote = await this.d.graph.itemUnder(this.rootId, rel)
      let moved = false
      if (!remote) {
        // No file at its path: the item looked for by its id (a push before the pull, P-13) – moved within the data folder, the
        // removal goes there; gone from it (moved out, the recycle bin) – nothing of the data folder to remove.
        const item = await this.d.graph.item(e.meta.id)
        if (!item || !(await this.inFolder(item))) return removed(e.meta.id)
        remote = item
        moved = true
      }
      // Only its eTag changed there (renamed and back, its details – the same content, cTag): removed over that version, once
      // (P-7, as T4077 for a change) – a second refusal goes on below.
      if (remote.id === e.meta.id && remote.cTag && e.meta.cTag && sameTag(remote.cTag, e.meta.cTag)) {
        const again = await this.d.graph.remove(remote.id, remote.eTag || null)
        if (again === 'ok' || again === 'gone') return removed(remote.id)
      }
      // Moved and changed there: the removal waits for the pull (it moves the tombstone to the file's path, the next push asks
      // there) – its content never lands at the old path here.
      if (moved) return DEFERRED
    } else {
      // No item known: never on OneDrive – unless made here and its first upload's answer lost (`sent`, P-2): the file there
      // with the content it sent is this phone's own, removed below; another content there comes back.
      if (e.sent == null) return removed()
      remote = await this.d.graph.itemUnder(this.rootId, rel)
      if (!remote?.file) return removed()
    }
    const read = await this.d.graph.read(remote)
    const meta = metaOf(read.item)
    // A record there with the content it was removed on, or this phone's own upload whose answer was lost (P-2): no other
    // device's change – removed over that version (once).
    if (ownVersion(rel, e, meta, read.bytes)) {
      const again = await this.d.graph.remove(meta.id, meta.eTag || null)
      if (again === 'ok' || again === 'gone') return removed(meta.id)
    }
    // Looked at again in the folder's turn (P-10): the file written here again while OneDrive was asked is a change made here
    // over that version (`takeRemote` – a record's kept as a copy beside it), never laid over unseen.
    const before = copies.length
    await this.write([rel], async () => {
      const now = this.d.vfs.get(abs)
      // The mirror cleared meanwhile (another folder, signed out): nothing of this one is written into it.
      if (!now) return
      if (now.data) return this.takeRemote(rel, read.bytes, meta, copies)
      this.byId.set(meta.id, rel)
      await memoryFirst(this.d.vfs.applyRemote(abs, read.bytes, meta, baseOf(rel, read.bytes)))
    })
    if (copies.length > before && this.d.apply) await this.write(copies.slice(before), async () => undefined)
  }

  /**
   * One file of the folder fetched now (T4002 – an attachment's file, a log older than the window): OneDrive's version in
   * the mirror, followed by the next pulls. false – no file to read here (none there, gone meanwhile, removed here and the
   * removal not sent yet); OneDrive refusing it (403, 423…) – its error.
   */
  async fetchFile(rel: string): Promise<boolean> {
    if (this.fetchesEnded) throw new FetchesEndedError()
    this.touch([rel])
    if (this.removedHere(rel)) return false
    const item = await this.d.graph.itemUnder(this.rootId, rel)
    if (!item || !item.file) return false
    const { failed } = await this.fetchItems([{ item, rel }])
    if (failed.length) throw failed[0]!.error
    return !!this.d.vfs.get(absOf(rel))?.data
  }

  /**
   * The files of one folder fetched now (a day's logs of every device, an attachment's folder): those there are to read
   * here now (`files`; none – no such folder there) and those OneDrive refused (`failed` – the rest still came; one known
   * here before is listed with that version). A file removed here (the removal not on OneDrive yet) stays removed and is
   * not listed, one gone meanwhile neither.
   */
  async fetchDir(rel: string): Promise<FetchResult> {
    if (this.fetchesEnded) throw new FetchesEndedError()
    this.touch([rel])
    const dir = await this.d.graph.itemUnder(this.rootId, rel)
    if (!dir || !dir.folder) return { files: [], failed: [] }
    const files = (await this.d.graph.children(dir.id)).filter((it) => it.file && it.name && !it.name.includes('.tmp-'))
    const wanted = files.map((item) => ({ item, rel: `${rel}/${item.name!}` }))
    const { failed } = await this.fetchItems(wanted)
    return { files: wanted.map((w) => w.rel).filter((r) => !!this.d.vfs.get(absOf(r))?.data), failed }
  }

  /** Removed here, the removal not sent yet (a tombstone): OneDrive's version must not bring it back. */
  private removedHere(rel: string): boolean {
    const e = this.d.vfs.get(absOf(rel))
    return !!e && e.dirty > 0 && e.data == null
  }

  /**
   * Files fetched on demand, as a pull does: one gone meanwhile skipped, one OneDrive refuses reported (`failed`), the
   * rest written; no connection, the token and the server's trouble stop it – what came before is written first.
   */
  private async fetchItems(list: ReadonlyArray<{ item: DriveItem; rel: string }>): Promise<{ failed: FailedFile[] }> {
    const copies: string[] = []
    const failed: FailedFile[] = []
    const fresh = list.filter(({ item, rel }) => {
      if (this.removedHere(rel)) return false
      const e = this.d.vfs.get(absOf(rel))
      return !(e?.meta && e.meta.id === item.id && sameVersion(e.meta, item) && e.data)
    })
    const got: Array<{ item: DriveItem; rel: string; bytes: Uint8Array }> = []
    let stop: { error: unknown } | null = null
    for (const w of fresh) {
      if (this.fetchesEnded) break
      try {
        const read = await this.d.graph.read(w.item)
        got.push({ rel: w.rel, item: read.item, bytes: read.bytes })
      } catch (e) {
        if (e instanceof GraphError && (e.status === 404 || e.status === 410)) continue
        if (isItemError(e)) failed.push(failure(w.rel, e))
        else {
          stop = { error: e }
          break
        }
      }
    }
    // Its sync stopped while it downloaded (another folder, signed out): nothing of it lands in the mirror – maybe cleared by
    // now, or another engine's (one engine at a time over the mirror, T4179; P-20).
    if (this.fetchesEnded) throw new FetchesEndedError()
    if (got.length) {
      const writing = (async () => {
        await this.write(
          got.map((g) => g.rel),
          async () => {
            for (const g of got) await this.takeRemote(g.rel, g.bytes, metaOf(g.item), copies)
          }
        )
        if (copies.length && this.d.apply) await this.write(copies, async () => undefined)
        // Its writes kept as far as the storage lets: one refused – this file or another one's – never keeps the file from being
        // read now (memory has it); the next pull and push say it and keep nothing past it (P-3).
        await this.d.vfs.flushed().catch(() => undefined)
      })()
      this.fetchWrites.add(writing)
      try {
        await writing
      } finally {
        this.fetchWrites.delete(writing)
      }
    }
    if (stop) throw stop.error
    return { failed }
  }

  /**
   * This engine's fetches on demand ended – its sync stopped (another folder, signed out; one engine at a time over the mirror,
   * T4179): none starts any more, one under way writes nothing after its download – it fails (`FetchesEndedError`), the read
   * tries again with the next engine. Resolves once those writing at this moment have written: the mirror may be cleared then.
   */
  async endFetches(): Promise<void> {
    this.fetchesEnded = true
    await Promise.allSettled([...this.fetchWrites])
  }
}
