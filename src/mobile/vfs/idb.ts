// adapted from FI src/mobile/vfs/idb.ts @ adfd8dd
/**
 * The phone's IndexedDB (T4000): the mirror's files with their marks for the upload (also the phone's own state of the
 * folder – its journal and queue of edits), the OneDrive folders and the sync's small values – one database `rd-phone`,
 * each write one transaction (a file and its mark never apart).
 *
 * Changed against FI (P-1, D834): one connection for both stores (`PhoneDb`), opened again when iOS takes it away – WebKit's
 * network process killed while the app is in the background leaves every later transaction of the old connection failing
 * (WebKit 273827, 277615; after 309386 only a new `open` works). A failure is said in Polish (`StorageError`).
 */
import type { FolderNode, SyncPersistence } from '../sync/state'
import type { StoredEntry, VfsPersistence } from './vfs'

export const PHONE_DB = 'rd-phone'
const VERSION = 1

/** How long a new connection may take to open before the storage counts as gone. */
export const REOPEN_MS = 5000

/** The storage gone (no new connection): every work refused at once for this long – or until `PhoneDb.retry()`. */
export const LOST_RETRY_MS = 30_000

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error ?? new Error('IndexedDB'))
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'))
    // Aborted with no error of its own (iOS broke it off): an `AbortError`, its words say so (D853).
    tx.onabort = () => reject(tx.error ?? Object.assign(new Error('IndexedDB: zapis przerwany'), { name: 'AbortError' }))
  })
}

export async function openPhoneDb(name = PHONE_DB, factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  const open = factory.open(name, VERSION)
  open.onupgradeneeded = () => {
    const db = open.result
    if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'path' })
    if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' })
    if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv')
  }
  return request(open)
}

/**
 * The phone's database deleted whole (a copy given up whose clearing keeps failing – T4733); the caller closes its connection first.
 * Another connection holding it (`blocked` – one still closing, a transaction of it under way) – the deletion goes on once it closes
 * (T4741): waited for, the caller bounds the wait (`phone.ts` `DROP_DELETE_MS`).
 */
export function deletePhoneDb(name = PHONE_DB, factory: IDBFactory = indexedDB): Promise<void> {
  return new Promise((resolve, reject) => {
    const r = factory.deleteDatabase(name)
    r.onsuccess = () => resolve()
    r.onerror = () => reject(r.error ?? new Error('IndexedDB'))
    r.onblocked = () => console.warn('IndexedDB: baza telefonu jeszcze w użyciu – usuwanie czeka na jej zamknięcie')
  })
}

/** What WebKit says of a connection whose server is gone (`UnknownError`) or that is closed (`InvalidStateError`). */
const isConnectionLost = (e: unknown): boolean => {
  const name = typeof e === 'object' && e !== null ? (e as { name?: unknown }).name : null
  return name === 'UnknownError' || name === 'InvalidStateError'
}

/** The name of IndexedDB's error of a failure (a `DOMException` – `QuotaExceededError`, `AbortError`…), '' – none. */
const errorName = (e: unknown): string => (typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string' ? (e as { name: string }).name : '')

/**
 * The words of the phone's storage refusing, with its cause (D853): no space left, a write broken off (iOS suspended the app), the
 * storage taken away – the changes wait in memory and go to OneDrive all the same.
 */
export function storageText(cause: unknown, lost: boolean): string {
  if (lost) return 'Pamięć telefonu nie zapisuje zmian (iOS odciął do niej dostęp) – zmiany idą na OneDrive.'
  const name = errorName(cause)
  if (name === 'QuotaExceededError' || (cause as { code?: unknown } | null)?.code === 22) return 'Brak miejsca w pamięci telefonu – zwolnij miejsce, zmiany czekają.'
  if (name === 'AbortError') return 'Zapis w pamięci telefonu został przerwany (iOS wstrzymał aplikację) – zmiany czekają i zapiszą się ponownie.'
  if (name === 'VersionError' || name === 'DataError' || name === 'DataCloneError') return `Pamięć telefonu odrzuciła zapis (${name}) – zmiany czekają i idą na OneDrive.`
  return `Pamięć telefonu nie zapisała zmian${name ? ` (${name})` : ''} – zmiany czekają i idą na OneDrive.`
}

/**
 * The phone's storage refused (P-1): `lost` – the connection gone and no new one works (iOS took the storage away), else the
 * write itself failed (a full phone, an aborted transaction – its cause in the words, D853). The memory still has every change;
 * the sync sends it.
 */
export class StorageError extends Error {
  constructor(
    override readonly cause: unknown,
    readonly lost: boolean
  ) {
    super(storageText(cause, lost))
    this.name = 'StorageError'
  }
}

/**
 * The connection to the phone's database, shared by the mirror and the sync's state: each piece of work runs on the
 * connection held now; one that finds it lost (or closed by the browser – `onclose`) runs once more over a new one. One new
 * connection at a time for every caller; none within `REOPEN_MS` – `StorageError` (`lost`), remembered: every work refused
 * at once for `LOST_RETRY_MS` or until `retry()` (the sync's next run) – a write waits 5 s for a new connection once, never
 * one after another (the background has ~30 s).
 */
export class PhoneDb {
  private db: IDBDatabase
  /** The held connection closed by the browser: the next work opens a new one first. */
  private closed = false
  private opening: Promise<IDBDatabase> | null = null
  /** No new connection opened (the storage gone): when, and why. */
  private gone: { at: number; error: StorageError } | null = null

  constructor(
    db: IDBDatabase,
    /** A new connection (null – none can be opened: a connection given as it is). */
    private readonly reopen: (() => Promise<IDBDatabase>) | null = null,
    private readonly reopenMs = REOPEN_MS,
    private readonly retryMs = LOST_RETRY_MS
  ) {
    this.db = db
    this.watch(db)
  }

  /** The storage gone: the next work tries a new connection again (the sync's run, the return to the front). */
  retry(): void {
    this.gone = null
  }

  static async open(name = PHONE_DB, factory: IDBFactory = indexedDB): Promise<PhoneDb> {
    return new PhoneDb(await openPhoneDb(name, factory), () => openPhoneDb(name, factory))
  }

  private watch(db: IDBDatabase): void {
    try {
      db.onclose = () => {
        if (this.db === db) this.closed = true
      }
    } catch {
      /* a connection without the event: its loss is found by the next work */
    }
  }

  /** One transaction's work: the connection lost – once more over a new one. Any failure – `StorageError`. */
  async run<T>(work: (db: IDBDatabase) => Promise<T>): Promise<T> {
    if (this.gone) {
      if (Date.now() - this.gone.at < this.retryMs) throw this.gone.error
      this.gone = null
    }
    let db = this.closed ? await this.renew(this.db) : this.db
    try {
      return await work(db)
    } catch (e) {
      if (!isConnectionLost(e)) throw new StorageError(e, false)
      db = await this.renew(db)
    }
    try {
      return await work(db)
    } catch (e) {
      const error = new StorageError(e, isConnectionLost(e))
      // A new connection lost too (WebKit before 309386: no connection works any more) – as none opened.
      if (error.lost) this.gone = { at: Date.now(), error }
      throw error
    }
  }

  /** A new connection instead of `failed` (another caller's already – that one). */
  private renew(failed: IDBDatabase): Promise<IDBDatabase> {
    if (this.db !== failed && !this.closed) return Promise.resolve(this.db)
    this.opening ??= this.openNew().finally(() => {
      this.opening = null
    })
    return this.opening
  }

  private async openNew(): Promise<IDBDatabase> {
    if (!this.reopen) throw new StorageError(null, true)
    const opening = this.reopen()
    let timer: ReturnType<typeof setTimeout> | null = null
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('IndexedDB: brak odpowiedzi')), this.reopenMs)
    })
    let db: IDBDatabase
    try {
      db = await Promise.race([opening, late])
    } catch (e) {
      // One that opens after the time is up is never used.
      opening.then((d) => d.close(), () => undefined).catch(() => undefined)
      const error = new StorageError(e, true)
      this.gone = { at: Date.now(), error }
      throw error
    } finally {
      if (timer) clearTimeout(timer)
    }
    const old = this.db
    this.db = db
    this.closed = false
    this.watch(db)
    try {
      old.close()
    } catch {
      /* the old connection is gone anyway */
    }
    return db
  }
}

const handleOf = (db: PhoneDb | IDBDatabase): PhoneDb => (db instanceof PhoneDb ? db : new PhoneDb(db))

export class IdbVfsPersistence implements VfsPersistence {
  private readonly db: PhoneDb
  constructor(db: PhoneDb | IDBDatabase) {
    this.db = handleOf(db)
  }
  load(): Promise<StoredEntry[]> {
    return this.db.run((db) => request(db.transaction('entries', 'readonly').objectStore('entries').getAll() as IDBRequest<StoredEntry[]>))
  }
  write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    return this.db.run(async (db) => {
      const tx = db.transaction('entries', 'readwrite')
      const store = tx.objectStore('entries')
      for (const e of puts) store.put(e)
      for (const p of deletes) store.delete(p)
      await done(tx)
    })
  }
  clear(): Promise<void> {
    return this.db.run(async (db) => {
      const tx = db.transaction('entries', 'readwrite')
      tx.objectStore('entries').clear()
      await done(tx)
    })
  }
}

export class IdbSyncPersistence implements SyncPersistence {
  private readonly db: PhoneDb
  constructor(db: PhoneDb | IDBDatabase) {
    this.db = handleOf(db)
  }
  loadFolders(): Promise<FolderNode[]> {
    return this.db.run((db) => request(db.transaction('folders', 'readonly').objectStore('folders').getAll() as IDBRequest<FolderNode[]>))
  }
  async saveFolders(puts: readonly FolderNode[], deletes: readonly string[]): Promise<void> {
    if (!puts.length && !deletes.length) return
    await this.db.run(async (db) => {
      const tx = db.transaction('folders', 'readwrite')
      const store = tx.objectStore('folders')
      for (const f of puts) store.put(f)
      for (const id of deletes) store.delete(id)
      await done(tx)
    })
  }
  get<T>(key: string): Promise<T | undefined> {
    return this.db.run(async (db) => (await request(db.transaction('kv', 'readonly').objectStore('kv').get(key))) as T | undefined)
  }
  set(key: string, value: unknown): Promise<void> {
    return this.setMany([[key, value]])
  }
  getUnder<T>(prefix: string): Promise<Map<string, T>> {
    return this.db.run(async (db) => {
      const store = db.transaction('kv', 'readonly').objectStore('kv')
      // The keys and values under the prefix only (a range of keys, T4752) in one transaction – both in the order of the keys.
      const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`)
      const [keys, values] = await Promise.all([request(store.getAllKeys(range)), request(store.getAll(range))])
      const out = new Map<string, T>()
      keys.forEach((k, i) => {
        if (typeof k === 'string' && k.startsWith(prefix)) out.set(k, values[i] as T)
      })
      return out
    })
  }
  setMany(entries: ReadonlyArray<readonly [string, unknown]>): Promise<void> {
    if (!entries.length) return Promise.resolve()
    return this.db.run(async (db) => {
      const tx = db.transaction('kv', 'readwrite')
      const store = tx.objectStore('kv')
      for (const [key, value] of entries) {
        if (value === undefined) store.delete(key)
        else store.put(value, key)
      }
      await done(tx)
    })
  }
  clear(): Promise<void> {
    return this.db.run(async (db) => {
      const tx = db.transaction(['folders', 'kv'], 'readwrite')
      tx.objectStore('folders').clear()
      tx.objectStore('kv').clear()
      await done(tx)
    })
  }
}
