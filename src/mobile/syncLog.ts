/**
 * The phone's log of the sync (P-16, D840): the last `SYNC_LOG_MAX` errors of the sync – Graph's status, code and own words, the
 * file they were about – kept in the phone's small store (`kv`, between starts), shown in Więcej → „Telefon i synchronizacja”
 * („Dziennik synchronizacji”) and copied to the clipboard from there: the only way to see OneDrive's real answers on a phone
 * without a Mac (a Release build has no inspection of its WebView). Never a token nor a file's content (`scrub`); the same error
 * again in a row is one entry with a count (a phone without a connection retries every few seconds).
 */
import { create } from 'zustand'
import { AuthError, GraphError } from './sync/graph'
import { NetworkError, TimeoutError } from './sync/http'
import { SignInError } from './sync/auth'
import { StorageError } from './vfs/idb'

/** Where the log is kept (the platform's `kv` – Preferences on iOS). */
export const SYNC_LOG_KEY = 'rd.phone.syncLog'

/** The entries kept: the oldest go. */
export const SYNC_LOG_MAX = 200

/** The longest text of one entry. */
const TEXT_MAX = 400

export interface SyncLogEntry {
  /** When (ms, the phone's clock); for an entry repeated – the last time. */
  at: number
  text: string
  /** The same error this many times in a row (1 – once). */
  count: number
}

/**
 * What may never reach the log (D840): tokens (a bearer, the token's fields of a URL or a form, a JWT), a key of a URL, and a
 * file's content quoted by a parser's error (V8: `… "<text>" is not valid JSON`; JavaScriptCore of iOS: `JSON Parse error: …` –
 * the rest of its line goes, T4721).
 */
export function scrub(text: string): string {
  return text
    .replace(/Bearer\s+[^\s"',]+/gi, 'Bearer ***')
    .replace(/\b(access_token|refresh_token|id_token|code_verifier|client_secret|code|token|sig|tempauth)=([^&\s"',]+)/gi, '$1=***')
    .replace(/"(access_token|refresh_token|id_token)"\s*:\s*"[^"]*"/gi, '"$1":"***"')
    .replace(/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g, '***')
    .replace(/(Unexpected token[^,]*,\s*)?"(?:[^"\\]|\\.)*"\s+is not valid JSON/g, '(treść pliku pominięta) is not valid JSON')
    .replace(/JSON Parse error:[^\n]*/g, 'JSON Parse error: (treść pliku pominięta)')
    .slice(0, TEXT_MAX)
}

/** One error in the words of the log: its kind, Graph's status, code and words, the file (`rel`) when it was one file's. */
export function errorLine(e: unknown, rel?: string): string {
  const file = rel ? `${rel}: ` : ''
  if (e instanceof GraphError) return scrub(`${file}Graph ${e.status} ${e.code}${e.retryAfter != null ? ` (Retry-After ${e.retryAfter} s)` : ''} – ${e.message}`)
  if (e instanceof TimeoutError) return scrub(`${file}limit czasu – ${e.message}`)
  if (e instanceof NetworkError) return scrub(`${file}brak połączenia – ${e.message}`)
  if (e instanceof AuthError || e instanceof SignInError) return scrub(`${file}logowanie – ${e.message}`)
  if (e instanceof StorageError) {
    const cause = e.cause as { name?: unknown; message?: unknown } | null
    const why = cause && typeof cause === 'object' ? `${String(cause.name ?? '')} ${String(cause.message ?? '')}`.trim() : ''
    return scrub(`${file}pamięć telefonu${e.lost ? ' (dostęp odcięty)' : ''} – ${e.message}${why ? ` [${why}]` : ''}`)
  }
  // A parser's error quotes the file it read, in a form of each engine – never its words (T4721).
  if (e instanceof SyntaxError) return scrub(`${file}${e.name}: błąd odczytu JSON (treść pliku pominięta)`)
  if (e instanceof Error) return scrub(`${file}${e.name}: ${e.message}`)
  return scrub(`${file}${String(e)}`)
}

const two = (n: number) => String(n).padStart(2, '0')

/** An entry's time in the copied text: the phone's local `RRRR-MM-DD HH:MM:SS`. */
export function entryTime(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

/** The log as copied to the clipboard: the newest first, one entry a line. */
export function logText(entries: readonly SyncLogEntry[], head = ''): string {
  const lines = [...entries].reverse().map((e) => `${entryTime(e.at)} · ${e.text}${e.count > 1 ? ` (×${e.count})` : ''}`)
  return `${head ? `${head}\n` : ''}${lines.join('\n')}\n`
}

/** The entries of the log the screen shows (never in `usePhone`: its state holds no error but the Polish words). */
export const useSyncLog = create<{ entries: SyncLogEntry[] }>(() => ({ entries: [] }))

interface Store {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

function entriesFrom(raw: string | null): SyncLogEntry[] {
  try {
    const list = JSON.parse(raw ?? '[]') as unknown
    if (!Array.isArray(list)) return []
    return list
      .filter((x): x is SyncLogEntry => !!x && typeof x === 'object' && typeof (x as SyncLogEntry).at === 'number' && typeof (x as SyncLogEntry).text === 'string')
      .map((x) => ({ at: x.at, text: scrub(x.text), count: typeof x.count === 'number' && x.count > 0 ? x.count : 1 }))
      .slice(-SYNC_LOG_MAX)
  } catch {
    return []
  }
}

/** The log of one start of the app: read from `kv` once, every new entry kept there at once (one write at a time, in order). */
export class SyncLog {
  private saving: Promise<void> = Promise.resolve()

  constructor(
    private readonly store: Store,
    private readonly now: () => number = Date.now
  ) {}

  async load(): Promise<void> {
    const kept = entriesFrom(await this.store.get(SYNC_LOG_KEY).catch(() => null))
    // Entries of this start made before the load (none, but never lost) after the kept ones.
    const fresh = useSyncLog.getState().entries
    useSyncLog.setState({ entries: [...kept, ...fresh].slice(-SYNC_LOG_MAX) })
  }

  /** An error of the sync (`rel` – the file it was about). */
  add(e: unknown, rel?: string): void {
    const text = errorLine(e, rel)
    const entries = [...useSyncLog.getState().entries]
    const last = entries[entries.length - 1]
    if (last && last.text === text) entries[entries.length - 1] = { ...last, at: this.now(), count: last.count + 1 }
    else entries.push({ at: this.now(), text, count: 1 })
    const next = entries.slice(-SYNC_LOG_MAX)
    useSyncLog.setState({ entries: next })
    const raw = JSON.stringify(next)
    this.saving = this.saving.then(() => this.store.set(SYNC_LOG_KEY, raw)).catch(() => undefined)
  }

  /**
   * The log forgotten – signed out (T4806): its entries name the files and the folder of the account signed out of. After the writes
   * queued before it; another folder of the same account keeps it.
   */
  clear(): Promise<void> {
    useSyncLog.setState({ entries: [] })
    this.saving = this.saving.then(() => this.store.remove(SYNC_LOG_KEY))
    const done = this.saving
    this.saving = done.catch(() => undefined)
    return done
  }

  /** The writes so far kept (tests). */
  saved(): Promise<void> {
    return this.saving
  }
}
