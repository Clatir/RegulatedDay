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
  getAll(): FakeRequest {
    return this.answer(() => [...this.data().rows.values()].map((v) => structuredClone(v)))
  }
  /** In the order of `getAll` (IndexedDB: both by key). */
  getAllKeys(): FakeRequest {
    return this.answer(() => [...this.data().rows.keys()])
  }
}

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
  constructor(private readonly factory: FakeIdb) {}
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
}

export class FakeIdb {
  private readonly dbs = new Map<string, FakeDb>()
  /** The next write transaction aborts (a full disk) – with this error as the transaction's (`tx.error`) when one is given. */
  abortNext: boolean | Error = false

  names(): string[] {
    return [...this.dbs.keys()]
  }

  open(name: string, version: number): FakeRequest<FakeDb> {
    const r = new FakeRequest<FakeDb>()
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
