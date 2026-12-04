// adapted from FI src/mobile/sync/state.ts @ adfd8dd
/**
 * What the phone's sync keeps between runs (T4000): the folders of the data folder on OneDrive (a change's path comes
 * from its parents – Graph's delta gives ids, not paths), the delta link of the last pull and small values.
 */

export interface FolderNode {
  id: string
  name: string
  /** null = the data folder itself. */
  parentId: string | null
}

export interface SyncPersistence {
  loadFolders(): Promise<FolderNode[]>
  saveFolders(puts: readonly FolderNode[], deletes: readonly string[]): Promise<void>
  get<T>(key: string): Promise<T | undefined>
  set(key: string, value: unknown): Promise<void>
  /** Every value whose key starts with `prefix` (key → value) – the list of versions of records kept per record (T4719). */
  getUnder<T>(prefix: string): Promise<Map<string, T>>
  /** Many values at once, in one write (undefined – the key goes). */
  setMany(entries: ReadonlyArray<readonly [string, unknown]>): Promise<void>
  clear(): Promise<void>
}

export class MemorySyncPersistence implements SyncPersistence {
  readonly folders = new Map<string, FolderNode>()
  readonly kv = new Map<string, unknown>()
  async loadFolders(): Promise<FolderNode[]> {
    return [...this.folders.values()].map((f) => ({ ...f }))
  }
  async saveFolders(puts: readonly FolderNode[], deletes: readonly string[]): Promise<void> {
    for (const f of puts) this.folders.set(f.id, { ...f })
    for (const id of deletes) this.folders.delete(id)
  }
  async get<T>(key: string): Promise<T | undefined> {
    return structuredClone(this.kv.get(key)) as T | undefined
  }
  async set(key: string, value: unknown): Promise<void> {
    if (value === undefined) this.kv.delete(key)
    else this.kv.set(key, structuredClone(value))
  }
  async getUnder<T>(prefix: string): Promise<Map<string, T>> {
    const out = new Map<string, T>()
    for (const [k, v] of this.kv) if (k.startsWith(prefix)) out.set(k, structuredClone(v) as T)
    return out
  }
  async setMany(entries: ReadonlyArray<readonly [string, unknown]>): Promise<void> {
    for (const [k, v] of entries) await this.set(k, v)
  }
  async clear(): Promise<void> {
    this.folders.clear()
    this.kv.clear()
  }
}
