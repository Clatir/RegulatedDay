// A small IndexedDB for the tests of the phone's database (`vfs/idb.ts`): databases by name, object stores with or without
// a key path, transactions that commit in the next turn (or abort on demand – a full disk), requests answered in the next
// turn, values cloned as IndexedDB does. Only what `idb.ts` uses.

type Handler = ((ev?: unknown) => void) | null

class FakeRequest<T = unknown> {
  result: T | undefined = undefined
  error: Error | null = null
  onsuccess: Handler = null
  onerror: Handler = null
  onupgradeneeded: Handler = null
  onblocked: Handler = null
}

interface StoreData {
  keyPath: string | null
  rows: Map<string, unknown>
}

class FakeStore {
  constructor(
    private readonly tx: FakeTransaction,
    private readonly name: string
  ) {}
  private data(): StoreData {
    return this.tx.db.stores.get(this.name)!
  }
  private answer<T>(value: () => T): FakeRequest<T> {
    const r = new FakeRequest<T>()
    setTimeout(() => {
      r.result = value()
      r.onsuccess?.()
    }, 0)
    return r
  }
  put(value: unknown, key?: string): FakeRequest {
    const d = this.data()
    const k = d.keyPath ? String((value as Record<string, unknown>)[d.keyPath]) : String(key)
    const copy = structuredClone(value)
    this.tx.ops.push(() => d.rows.set(k, copy))
    return this.answer(() => k)
  }
  delete(key: string): FakeRequest {
    const d = this.data()
    this.tx.ops.push(() => d.rows.delete(key))
    return this.answer(() => undefined)
  }
  clear(): FakeRequest {
    const d = this.data()
    this.tx.ops.push(() => d.rows.clear())
    return this.answer(() => undefined)
  }
  get(key: string): FakeRequest {
    return this.answer(() => structuredClone(this.data().rows.get(key)))
  }
  /** The rows in a key range (`IDBKeyRange.bound`; none – all), counted in `FakeIdb.rowsRead`. */
  private rows(query?: { includes(key: string): boolean }): Array<[string, unknown]> {
    const out = [...this.data().rows].filter(([k]) => !query || query.includes(k))
    this.tx.db.factory.rowsRead += out.length
    return out
  }
  getAll(query?: { includes(key: string): boolean }): FakeRequest {
    return this.answer(() => this.rows(query).map(([, v]) => structuredClone(v)))
  }
  /** In the order of `getAll` (IndexedDB: both by key). */
  getAllKeys(query?: { includes(key: string): boolean }): FakeRequest {
    return this.answer(() => this.rows(query).map(([k]) => k))
  }
}

/** `IDBKeyRange.bound` as `idb.ts` uses it (Node has no IndexedDB): string keys from `lower` to `upper`, both in. */
class FakeKeyRange {
  constructor(
    readonly lower: string,
    readonly upper: string
  ) {}
  static bound(lower: string, upper: string): FakeKeyRange {
    return new FakeKeyRange(lower, upper)
  }
  includes(key: string): boolean {
    return key >= this.lower && key <= this.upper
  }
}
const scope = globalThis as { IDBKeyRange?: unknown }
if (scope.IDBKeyRange === undefined) scope.IDBKeyRange = FakeKeyRange

class FakeTransaction {
  readonly ops: Array<() => void> = []
  error: Error | null = null
  oncomplete: Handler = null
  onerror: Handler = null
  onabort: Handler = null
  constructor(
    readonly db: FakeDb,
    abort: boolean | Error
  ) {
    setTimeout(() => {
      if (abort) {
        // The transaction's error as WebKit gives it (a full disk – `QuotaExceededError`); none – aborted by itself.
        if (abort instanceof Error) this.error = abort
        this.onabort?.()
        return
      }
      for (const op of this.ops) op()
      this.oncomplete?.()
    }, 0)
  }
  objectStore(name: string): FakeStore {
    if (!this.db.stores.has(name)) throw new Error(`NotFoundError: ${name}`)
    return new FakeStore(this, name)
  }
}

class FakeDb {
  readonly stores = new Map<string, StoreData>()
  version = 0
  constructor(readonly factory: FakeIdb) {}
  get objectStoreNames(): { contains(name: string): boolean } {
    return { contains: (name: string) => this.stores.has(name) }
  }
  createObjectStore(name: string, opts: { keyPath?: string } = {}): void {
    this.stores.set(name, { keyPath: opts.keyPath ?? null, rows: new Map() })
  }
  transaction(_names: string | string[], mode: 'readonly' | 'readwrite' = 'readonly'): FakeTransaction {
    const abort = mode === 'readwrite' ? this.factory.abortNext : false
    if (abort) this.factory.abortNext = false
    return new FakeTransaction(this, abort)
  }
  close(): void {
    /* nothing held open in the fake */
  }
}

export class FakeIdb {
  private readonly dbs = new Map<string, FakeDb>()
  /** The next write transaction aborts (a full disk) – with this error as the transaction's (`tx.error`) when one is given. */
  abortNext: boolean | Error = false
  /** Rows handed out by `getAll` and `getAllKeys` (each row once per call). */
  rowsRead = 0
  /** `deleteDatabase` fails (WebKit's IndexedDB server in trouble). */
  failDelete = false
  /** `deleteDatabase` says `blocked` first (another connection still closing), then succeeds. */
  blockDelete = false
  /** The opens from this count on never answer (counted from 0 over every `open`; null – all answer). */
  hangOpenFrom: number | null = null
  private opens = 0

  names(): string[] {
    return [...this.dbs.keys()]
  }

  deleteDatabase(name: string): FakeRequest<undefined> {
    const r = new FakeRequest<undefined>()
    setTimeout(() => {
      if (this.failDelete) {
        r.error = new Error('UnknownError: deleteDatabase')
        r.onerror?.()
        return
      }
      if (this.blockDelete) r.onblocked?.()
      setTimeout(() => {
        this.dbs.delete(name)
        r.onsuccess?.()
      }, 0)
    }, 0)
    return r
  }

  open(name: string, version: number): FakeRequest<FakeDb> {
    const r = new FakeRequest<FakeDb>()
    const n = this.opens++
    if (this.hangOpenFrom != null && n >= this.hangOpenFrom) return r
    setTimeout(() => {
      let db = this.dbs.get(name)
      if (!db) this.dbs.set(name, (db = new FakeDb(this)))
      r.result = db
      if (version > db.version) {
        db.version = version
        r.onupgradeneeded?.()
      }
      r.onsuccess?.()
    }, 0)
    return r
  }
}
