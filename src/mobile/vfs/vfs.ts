// adapted from FI src/mobile/vfs/vfs.ts @ adfd8dd
/**
 * The mirror of the data folder on the phone (T4000, T4002): files in memory, kept in IndexedDB, every local change marked
 * for the upload to OneDrive. The data folder of the computers (`main/data/`) runs over it through `node/fs.ts` – the same
 * journal, logs, records, queue, history and presence as on Windows; the sync engine (`sync/engine.ts`) brings the other
 * computers' changes in.
 *
 * A file changed here carries `dirty` (the order of the change) until its upload succeeds; a file removed here stays as a
 * tombstone (`data` null) until the removal reached OneDrive. Temp files of atomic writes never leave memory.
 *
 * Changed against FI: every operation has a synchronous core (`…Sync`) – the journal and the queue of edits of `main/data`
 * write with Node's synchronous calls (`appendFileSync`, `openSync`/`writeSync`, `renameSync`). The memory changes at
 * once; the IndexedDB write follows in the next turn (`flushed()` waits for it, a failure goes to `onPersistError` – the
 * asynchronous calls also reject with it). `appendFile` for the logs.
 *
 * A failed write (a transaction aborted when iOS suspends the app, a full phone) is never lost (P-3): its paths go again,
 * as memory has them then, each in a transaction of its own (one entry IndexedDB keeps refusing never takes the other writes
 * down with it) – with the next writes `RETRY_WITH_WRITES` times, then when `flushed()` asks for them or the path changes
 * again; `flushed()` rejects while one of them is still not kept.
 */

export interface RemoteMeta {
  /** The OneDrive item. */
  id: string
  eTag: string
  /** The content's tag: another value = another content (a rename changes the eTag only). */
  cTag: string | null
}

export interface StoredEntry {
  path: string
  /** null = removed here, the removal not yet on OneDrive. */
  data: Uint8Array | null
  mtimeMs: number
  /** 0 = as on OneDrive; else the order of the local change still to upload. */
  dirty: number
  /** The OneDrive item this path was last synced with (null = never). */
  meta: RemoteMeta | null
  /**
   * The SHA-1 of the content last in step with OneDrive – taken from it or sent and confirmed (null / missing = not kept:
   * only records and settings keep it, `sync/engine.ts`). OneDrive's version with it is no other device's change (P-2).
   */
  base?: string | null
  /** The SHA-1 of the content whose upload went out last, unconfirmed (its answer may be lost – P-2). */
  sent?: string | null
}

/** How many times a path whose write failed goes again with the next writes by itself (then only when asked – `flushed()`). */
export const RETRY_WITH_WRITES = 3

export interface VfsPersistence {
  load(): Promise<StoredEntry[]>
  write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void>
  clear(): Promise<void>
}

/** Tests and the first start: nothing kept between runs. */
export class MemoryPersistence implements VfsPersistence {
  readonly entries = new Map<string, StoredEntry>()
  /** Test hook: the next write fails (a full disk). */
  failNext: Error | null = null
  writes = 0
  async load(): Promise<StoredEntry[]> {
    return [...this.entries.values()].map((e) => ({ ...e }))
  }
  async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.failNext) {
      const e = this.failNext
      this.failNext = null
      throw e
    }
    this.writes++
    for (const p of puts) this.entries.set(p.path, { ...p, data: p.data ? new Uint8Array(p.data) : null })
    for (const d of deletes) this.entries.delete(d)
  }
  async clear(): Promise<void> {
    this.entries.clear()
  }
}

export interface FsStats {
  mtimeMs: number
  ctimeMs: number
  birthtimeMs: number
  mtime: Date
  size: number
  isFile(): boolean
  isDirectory(): boolean
  isSymbolicLink(): boolean
}

export interface FsDirent {
  name: string
  isFile(): boolean
  isDirectory(): boolean
  isSymbolicLink(): boolean
}

export class FsError extends Error {
  constructor(
    readonly code: string,
    readonly syscall: string,
    readonly path: string
  ) {
    const what: Record<string, string> = {
      ENOENT: 'no such file or directory',
      EEXIST: 'file already exists',
      ENOTDIR: 'not a directory',
      EISDIR: 'illegal operation on a directory',
      ENOTEMPTY: 'directory not empty',
      EINVAL: 'invalid argument',
      EBUSY: 'resource busy or locked',
      EBADF: 'bad file descriptor'
    }
    super(`${code}: ${what[code] ?? 'error'}, ${syscall} '${path}'`)
    this.name = 'Error'
  }
}

/** A local change: the sync engine uploads it (paths it never syncs – temp files, the phone's own state – are not told). */
export type LocalChange = { path: string; removed: boolean }

const encoder = new TextEncoder()

export function normalizeAbs(p: string): string {
  if (!p.startsWith('/')) throw new FsError('EINVAL', 'path', p)
  const parts: string[] = []
  for (const part of p.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return `/${parts.join('/')}`
}

function parentOf(p: string): string {
  const i = p.lastIndexOf('/')
  return i <= 0 ? '/' : p.slice(0, i)
}

function nameOf(p: string): string {
  return p.slice(p.lastIndexOf('/') + 1)
}

/** A temp file of an atomic write (`atomic.ts` `tempPathFor`, the queue's and the journal's `.tmp-…`): never kept, never synced. */
export const isTempPath = (p: string): boolean => nameOf(p).includes('.tmp-')

export function toBytes(data: string | Uint8Array): Uint8Array {
  return typeof data === 'string' ? encoder.encode(data) : new Uint8Array(data)
}

function joinBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length)
  out.set(a, 0)
  out.set(b, a.length)
  return out
}

export interface VfsOptions {
  /** The paths whose local changes go to OneDrive (the data folder's mirrored files – `sync/engine.ts` `uploaded`). */
  synced?: (path: string) => boolean
  /** A write to IndexedDB failed (a full disk): the memory is ahead of what the next start finds. */
  onPersistError?: (e: unknown) => void
}

export class Vfs {
  private readonly entries = new Map<string, StoredEntry>()
  /** Directories made here or holding a file (a removed file's directory stays, like on a disk). */
  private readonly dirs = new Set<string>(['/'])
  private readonly pending = new Set<string>()
  /**
   * Paths whose last IndexedDB write failed (written again by themselves until one goes through), with the number of failures
   * in a row, and the last failure.
   */
  private readonly unsaved = new Map<string, number>()
  private failure: unknown = null
  /** The next batch, made in the next turn: the write of each of its paths. */
  private scheduled: Promise<(path: string) => Promise<void>> | null = null
  private chain: Promise<void> = Promise.resolve()
  private clock = 0
  private seq = 0
  private readonly listeners = new Set<(c: LocalChange) => void>()
  private readonly synced: (path: string) => boolean

  constructor(
    private readonly persistence: VfsPersistence,
    private readonly opts: VfsOptions = {}
  ) {
    this.synced = opts.synced ?? (() => true)
  }

  /** Everything kept from the last run. */
  async load(): Promise<void> {
    const all = await this.persistence.load()
    this.entries.clear()
    this.dirs.clear()
    this.dirs.add('/')
    for (const e of all) {
      this.entries.set(e.path, e)
      if (e.data) this.addDirs(parentOf(e.path))
      if (e.mtimeMs > this.clock) this.clock = e.mtimeMs
      if (e.dirty > this.seq) this.seq = e.dirty
    }
  }

  /** Everything forgotten (the account signed out, another folder chosen). */
  async reset(): Promise<void> {
    // The writes under way end first (a failed one is cleared below with everything else).
    await this.flushed().catch(() => undefined)
    this.entries.clear()
    this.dirs.clear()
    this.dirs.add('/')
    this.pending.clear()
    this.unsaved.clear()
    this.failure = null
    await this.persistence.clear()
  }

  onLocalChange(cb: (c: LocalChange) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  /**
   * Every write so far kept in IndexedDB. The paths of a write that failed (told to `onPersistError`) are written again now;
   * one still not kept – rejected with that failure (P-3: nothing moves past a change the next start would not find).
   */
  flushed(): Promise<void> {
    const settle = (): Promise<void> => {
      // A failed write's paths wait without a write of their own (past `RETRY_WITH_WRITES` – out of `pending` too).
      for (const path of this.unsaved.keys()) this.pending.add(path)
      if (this.pending.size) void this.schedule()
      return (this.scheduled ?? Promise.resolve()).then(() => this.chain)
    }
    // A write that failed while waiting (a transaction aborted once) gets one more try before the answer.
    return settle()
      .then(() => (this.unsaved.size ? settle() : undefined))
      .then(() => {
        if (this.unsaved.size) throw this.failure
      })
  }

  // ------------------------------------------------------------------ the sync engine's side

  get(path: string): StoredEntry | undefined {
    return this.entries.get(normalizeAbs(path))
  }

  /** Files and tombstones under a directory (deep). */
  entriesUnder(dir: string): StoredEntry[] {
    const prefix = `${normalizeAbs(dir).replace(/\/$/, '')}/`
    return [...this.entries.values()].filter((e) => e.path.startsWith(prefix))
  }

  /** The local changes still to upload, the oldest first. */
  dirtyEntries(): StoredEntry[] {
    return [...this.entries.values()].filter((e) => e.dirty > 0).sort((a, b) => a.dirty - b.dirty)
  }

  /**
   * OneDrive's version of a path (null = removed there): written without a mark for upload (`base` – its hash, kept for
   * records and settings). Directories are made as needed; a removal leaves no tombstone.
   */
  applyRemote(path: string, data: Uint8Array | null, meta: RemoteMeta | null, base: string | null = null): Promise<void> {
    const p = normalizeAbs(path)
    if (data == null) {
      if (!this.entries.has(p)) return Promise.resolve()
      this.entries.delete(p)
      return this.queue(p)
    }
    this.addDirs(parentOf(p))
    this.entries.set(p, { path: p, data: new Uint8Array(data), mtimeMs: this.tick(), dirty: 0, meta, base, sent: null })
    return this.queue(p)
  }

  /**
   * The upload of a change done (`base` – the hash of what went up): the mark goes – unless the path changed again meanwhile
   * (`seq` older).
   */
  markSynced(path: string, seq: number, meta: RemoteMeta | null, base: string | null = null): Promise<void> {
    const p = normalizeAbs(path)
    const e = this.entries.get(p)
    if (!e) return Promise.resolve()
    if (e.data == null) {
      // A removal on OneDrive done: the tombstone goes. Removed here while its upload ran: the removal goes with the
      // version just uploaded (an older one would be refused as changed there).
      if (e.dirty !== seq) {
        if (!meta) return Promise.resolve()
        this.entries.set(p, { ...e, meta })
      } else this.entries.delete(p)
      return this.queue(p)
    }
    this.entries.set(p, { ...e, dirty: e.dirty === seq ? 0 : e.dirty, meta, base, sent: null })
    return this.queue(p)
  }

  /**
   * An upload about to go (the hash of its content): kept before it goes – its answer may never come (P-2); refused by OneDrive
   * (it never landed) – the hash of the earlier one back.
   */
  setSent(path: string, sent: string | null): Promise<void> {
    const p = normalizeAbs(path)
    const e = this.entries.get(p)
    if (!e) return Promise.resolve()
    this.entries.set(p, { ...e, sent })
    return this.queue(p)
  }

  /**
   * OneDrive's version is the content the change made here was made on, or this phone's own upload (P-2): its item learned
   * and its hash the new base, the change (or the removal) stays to go over it.
   */
  rebase(path: string, meta: RemoteMeta, base: string): Promise<void> {
    const p = normalizeAbs(path)
    const e = this.entries.get(p)
    if (!e) return Promise.resolve()
    this.entries.set(p, { ...e, meta, base, sent: null })
    return this.queue(p)
  }

  /** A path's OneDrive item learned (an echo of our own upload, a rename) without touching the content. */
  setMeta(path: string, meta: RemoteMeta | null): Promise<void> {
    const p = normalizeAbs(path)
    const e = this.entries.get(p)
    if (!e) return Promise.resolve()
    this.entries.set(p, { ...e, meta })
    return this.queue(p)
  }

  /**
   * Files moved on OneDrive (renamed, another folder), all of one pull at once – two names swapped, a chain A→B, B→C: every
   * source taken out first, then every target written, so no move lands on a file another one still has to take away.
   * Content and marks go with each file; what a target held otherwise is replaced (the sync engine keeps what of it must
   * stay first).
   */
  moveEntries(moves: ReadonlyArray<{ from: string; to: string }>): Promise<void> {
    const taken: Array<{ to: string; e: StoredEntry }> = []
    const touched = new Set<string>()
    for (const m of moves) {
      const a = normalizeAbs(m.from)
      const b = normalizeAbs(m.to)
      const e = this.entries.get(a)
      if (!e || a === b) continue
      this.entries.delete(a)
      touched.add(a)
      taken.push({ to: b, e })
    }
    for (const { to, e } of taken) {
      if (e.data) this.addDirs(parentOf(to))
      this.entries.set(to, { ...e, path: to, mtimeMs: this.tick() })
      touched.add(to)
    }
    return Promise.all([...touched].map((p) => this.queue(p))).then(() => undefined)
  }

  /**
   * A change made here and not sent yet, joined with OneDrive's version (the phone's own log – its lines and OneDrive's):
   * the joined bytes go up (a new mark – an upload of the older bytes on its way never clears it), OneDrive's item learned.
   */
  keepJoined(path: string, data: Uint8Array, meta: RemoteMeta | null): Promise<void> {
    const p = normalizeAbs(path)
    this.addDirs(parentOf(p))
    const prev = this.entries.get(p)
    this.entries.set(p, { path: p, data: new Uint8Array(data), mtimeMs: this.tick(), dirty: ++this.seq, meta, base: prev?.base ?? null, sent: prev?.sent ?? null })
    return this.queue(p)
  }

  // ------------------------------------------------------------------ the file system (node/fs.ts)

  private live(p: string): StoredEntry | null {
    const e = this.entries.get(p)
    return e && e.data ? e : null
  }

  private isDir(p: string): boolean {
    return this.dirs.has(p)
  }

  private addDirs(dir: string): void {
    for (let d = dir; !this.dirs.has(d); d = parentOf(d)) {
      this.dirs.add(d)
      if (d === '/') break
    }
  }

  private tick(): number {
    // Unique and growing: the data folder tells a changed file by its time and size.
    const now = Date.now()
    this.clock = now > this.clock ? now : this.clock + 0.001
    return this.clock
  }

  /** The path's write to IndexedDB: in the next batch – the promise of the transaction that holds it. */
  private queue(p: string): Promise<void> {
    if (isTempPath(p)) return Promise.resolve()
    this.pending.add(p)
    return this.schedule().then((writeOf) => writeOf(p))
  }

  /**
   * The next batch of IndexedDB in the next turn: every pending path as memory has it when the batch is made – in one
   * transaction, except a path whose write failed before: in one of its own (P-3), so an entry IndexedDB keeps refusing never
   * takes the others down with it.
   */
  private schedule(): Promise<(path: string) => Promise<void>> {
    this.scheduled ??= new Promise<void>((r) => setTimeout(r, 0)).then(() => {
      this.scheduled = null
      const paths = [...this.pending]
      this.pending.clear()
      const fresh = paths.filter((path) => !this.unsaved.has(path))
      const groups = fresh.length ? [fresh] : []
      for (const path of paths) if (this.unsaved.has(path)) groups.push([path])
      const writes = new Map<string, Promise<void>>()
      for (const group of groups) {
        const run = this.write(group)
        for (const path of group) writes.set(path, run)
      }
      return (path: string) => writes.get(path) ?? Promise.resolve()
    })
    return this.scheduled
  }

  /** One transaction: the paths as memory has them now, after the writes before it. */
  private write(paths: readonly string[]): Promise<void> {
    const puts: StoredEntry[] = []
    const deletes: string[] = []
    for (const path of paths) {
      const e = this.entries.get(path)
      if (e) puts.push(e)
      else deletes.push(path)
    }
    const run = this.chain.then(() => this.persistence.write(puts, deletes))
    // One failed write never blocks the next ones (each caller is told of its own; the synchronous ones through
    // `onPersistError` – its own failure never stops the chain either). Its paths go again with the next writes (P-3).
    this.chain = run.then(
      () => {
        for (const path of paths) this.unsaved.delete(path)
      },
      (e: unknown) => {
        for (const path of paths) {
          const failures = (this.unsaved.get(path) ?? 0) + 1
          this.unsaved.set(path, failures)
          if (failures < RETRY_WITH_WRITES) this.pending.add(path)
        }
        this.failure = e
        try {
          this.opts.onPersistError?.(e)
        } catch {
          /* the handler's failure: the next writes go on */
        }
      }
    )
    return run
  }

  /** The IndexedDB write of a synchronous call: its failure reaches `onPersistError`, never an unhandled rejection. */
  private later(p: Promise<void>): void {
    p.catch(() => undefined)
  }

  /** A local write of a file (the data folder's): marked for the upload. */
  private writeLocal(p: string, data: Uint8Array): Promise<void> {
    const prev = this.entries.get(p)
    const track = this.synced(p) && !isTempPath(p)
    this.entries.set(p, { path: p, data, mtimeMs: this.tick(), dirty: track ? ++this.seq : (prev?.dirty ?? 0), meta: prev?.meta ?? null, base: prev?.base ?? null, sent: prev?.sent ?? null })
    if (track) this.tell({ path: p, removed: false })
    return this.queue(p)
  }

  /**
   * A local removal: a tombstone while OneDrive has the file – or may have it: made here, its first upload's answer lost
   * (`sent`, P-2) – else nothing.
   */
  private removeLocal(p: string): Promise<void> {
    const prev = this.entries.get(p)
    if (!prev) return Promise.resolve()
    const track = this.synced(p) && !isTempPath(p)
    if (track && (prev.meta || prev.sent != null)) {
      this.entries.set(p, { ...prev, data: null, mtimeMs: this.tick(), dirty: ++this.seq })
      this.tell({ path: p, removed: true })
    } else this.entries.delete(p)
    return this.queue(p)
  }

  private tell(c: LocalChange): void {
    for (const cb of this.listeners) cb(c)
  }

  private needParentDir(p: string, syscall: string): void {
    const parent = parentOf(p)
    if (this.live(parent)) throw new FsError('ENOTDIR', syscall, p)
    if (!this.isDir(parent)) throw new FsError('ENOENT', syscall, p)
  }

  private statOf(p: string, syscall: string): FsStats {
    const e = this.live(p)
    if (e) {
      const size = e.data!.length
      return { mtimeMs: e.mtimeMs, ctimeMs: e.mtimeMs, birthtimeMs: e.mtimeMs, mtime: new Date(e.mtimeMs), size, isFile: () => true, isDirectory: () => false, isSymbolicLink: () => false }
    }
    if (this.isDir(p)) return { mtimeMs: 0, ctimeMs: 0, birthtimeMs: 0, mtime: new Date(0), size: 0, isFile: () => false, isDirectory: () => true, isSymbolicLink: () => false }
    throw new FsError('ENOENT', syscall, p)
  }

  // Synchronous core: the memory changes at once, IndexedDB in the next turn.

  statSync(path: string, syscall = 'stat'): FsStats {
    return this.statOf(normalizeAbs(path), syscall)
  }

  existsSync(path: string): boolean {
    const p = normalizeAbs(path)
    return !!this.live(p) || this.isDir(p)
  }

  readFileSync(path: string): Uint8Array {
    const p = normalizeAbs(path)
    if (this.isDir(p) && !this.live(p)) throw new FsError('EISDIR', 'read', p)
    const e = this.live(p)
    if (!e) throw new FsError('ENOENT', 'open', p)
    return new Uint8Array(e.data!)
  }

  writeFileSync(path: string, data: string | Uint8Array): Promise<void> {
    const p = normalizeAbs(path)
    if (this.isDir(p)) throw new FsError('EISDIR', 'open', p)
    this.needParentDir(p, 'open')
    const write = this.writeLocal(p, toBytes(data))
    this.later(write)
    return write
  }

  /** Bytes added at the end of a file (made when missing – its folder must be there, as in Node). */
  appendFileSync(path: string, data: string | Uint8Array): Promise<void> {
    const p = normalizeAbs(path)
    if (this.isDir(p)) throw new FsError('EISDIR', 'open', p)
    const e = this.live(p)
    if (!e) this.needParentDir(p, 'open')
    const write = this.writeLocal(p, e ? joinBytes(e.data!, toBytes(data)) : toBytes(data))
    this.later(write)
    return write
  }

  mkdirSync(path: string, opts: { recursive?: boolean } = {}): string | undefined {
    const p = normalizeAbs(path)
    if (this.live(p)) throw new FsError('EEXIST', 'mkdir', p)
    if (this.isDir(p)) {
      if (opts.recursive) return undefined
      throw new FsError('EEXIST', 'mkdir', p)
    }
    if (opts.recursive) {
      // Node's answer: the first directory made (the highest missing one).
      let first: string | undefined
      for (let d = p; d !== '/' && !this.isDir(d); d = parentOf(d)) {
        if (this.live(d)) throw new FsError('ENOTDIR', 'mkdir', p)
        first = d
      }
      this.addDirs(p)
      return first
    }
    this.needParentDir(p, 'mkdir')
    this.dirs.add(p)
    return undefined
  }

  readdirSync(path: string): string[] {
    return this.list(normalizeAbs(path)).map((d) => d.name)
  }

  readdirEntriesSync(path: string): FsDirent[] {
    return this.list(normalizeAbs(path))
  }

  private list(p: string): FsDirent[] {
    if (this.live(p)) throw new FsError('ENOTDIR', 'scandir', p)
    if (!this.isDir(p)) throw new FsError('ENOENT', 'scandir', p)
    const prefix = p === '/' ? '/' : `${p}/`
    const names = new Map<string, boolean>()
    for (const e of this.entries.values()) {
      if (!e.data || !e.path.startsWith(prefix)) continue
      const rest = e.path.slice(prefix.length)
      const i = rest.indexOf('/')
      if (i < 0) names.set(rest, true)
      else if (!names.has(rest.slice(0, i))) names.set(rest.slice(0, i), false)
    }
    for (const d of this.dirs) {
      if (d === p || !d.startsWith(prefix)) continue
      const rest = d.slice(prefix.length)
      const first = rest.split('/')[0]!
      if (first && !names.has(first)) names.set(first, false)
    }
    return [...names.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, file]) => ({ name, isFile: () => file, isDirectory: () => !file, isSymbolicLink: () => false }))
  }

  rmSync(path: string, opts: { force?: boolean; recursive?: boolean } = {}): Promise<void> {
    const p = normalizeAbs(path)
    if (this.live(p)) {
      const remove = this.removeLocal(p)
      this.later(remove)
      return remove
    }
    if (this.isDir(p)) {
      if (!opts.recursive) throw new FsError('EISDIR', 'rm', p)
      const prefix = `${p}/`
      const jobs: Promise<void>[] = []
      for (const e of [...this.entries.values()]) if (e.data && e.path.startsWith(prefix)) jobs.push(this.removeLocal(e.path))
      for (const d of [...this.dirs]) if (d === p || d.startsWith(prefix)) this.dirs.delete(d)
      const all = Promise.all(jobs).then(() => undefined)
      this.later(all)
      return all
    }
    if (!opts.force) throw new FsError('ENOENT', 'rm', p)
    return Promise.resolve()
  }

  /** An empty directory removed (`attachments.ts` after a failed copy, the restore of a backup): as Node's `rmdir`. */
  rmdirSync(path: string): void {
    const p = normalizeAbs(path)
    if (this.live(p)) throw new FsError('ENOTDIR', 'rmdir', p)
    if (!this.isDir(p)) throw new FsError('ENOENT', 'rmdir', p)
    if (p === '/') throw new FsError('EBUSY', 'rmdir', p)
    if (this.list(p).length) throw new FsError('ENOTEMPTY', 'rmdir', p)
    this.dirs.delete(p)
  }

  /** The path itself when it is there (the mirror has no links): what `realpath` gives. */
  realpathSync(path: string): string {
    const p = normalizeAbs(path)
    if (!this.existsSync(p)) throw new FsError('ENOENT', 'realpath', p)
    return p
  }

  unlinkSync(path: string): Promise<void> {
    const p = normalizeAbs(path)
    if (!this.live(p)) throw new FsError(this.isDir(p) ? 'EISDIR' : 'ENOENT', 'unlink', p)
    const remove = this.removeLocal(p)
    this.later(remove)
    return remove
  }

  renameSync(from: string, to: string): Promise<void> {
    const a = normalizeAbs(from)
    const b = normalizeAbs(to)
    const src = this.live(a)
    if (!src && !this.isDir(a)) throw new FsError('ENOENT', 'rename', a)
    // Onto itself: nothing changes (a directory too – its files are never written over themselves and removed).
    if (a === b) return Promise.resolve()
    if (!src) return this.renameDir(a, b)
    if (this.isDir(b)) throw new FsError('EISDIR', 'rename', b)
    this.needParentDir(b, 'rename')
    const data = src.data!
    // The target first: a reader never sees the file gone in between (the atomic write's rename).
    const write = this.writeLocal(b, data)
    const remove = this.removeLocal(a)
    const both = Promise.all([write, remove]).then(() => undefined)
    this.later(both)
    return both
  }

  private renameDir(a: string, b: string): Promise<void> {
    if (this.live(b)) throw new FsError('ENOTDIR', 'rename', b)
    const prefix = `${a}/`
    // Into itself (as Node: EINVAL) – its files would be moved under their own new copies.
    if (b.startsWith(prefix)) throw new FsError('EINVAL', 'rename', a)
    const jobs: Promise<void>[] = []
    for (const e of [...this.entries.values()]) {
      if (!e.data || !e.path.startsWith(prefix)) continue
      const target = b + e.path.slice(a.length)
      this.addDirs(parentOf(target))
      jobs.push(this.writeLocal(target, e.data), this.removeLocal(e.path))
    }
    for (const d of [...this.dirs]) if (d === a || d.startsWith(prefix)) this.dirs.delete(d)
    this.addDirs(b)
    const all = Promise.all(jobs).then(() => undefined)
    this.later(all)
    return all
  }

  // Asynchronous: as the synchronous ones, then IndexedDB (its failure rejects).

  async stat(path: string): Promise<FsStats> {
    return this.statSync(path)
  }

  async access(path: string): Promise<void> {
    this.statSync(path, 'access')
  }

  async readFile(path: string): Promise<Uint8Array> {
    return this.readFileSync(path)
  }

  async writeFile(path: string, data: string | Uint8Array): Promise<void> {
    await this.writeFileSync(path, data)
  }

  async appendFile(path: string, data: string | Uint8Array): Promise<void> {
    await this.appendFileSync(path, data)
  }

  /** `open(path, 'w')` creates (truncates) the file at once – as the system does. */
  async create(path: string): Promise<void> {
    await this.writeFileSync(path, new Uint8Array(0))
  }

  async mkdir(path: string, opts: { recursive?: boolean } = {}): Promise<string | undefined> {
    return this.mkdirSync(path, opts)
  }

  async readdir(path: string): Promise<string[]> {
    return this.readdirSync(path)
  }

  async readdirEntries(path: string): Promise<FsDirent[]> {
    return this.readdirEntriesSync(path)
  }

  async rm(path: string, opts: { force?: boolean; recursive?: boolean } = {}): Promise<void> {
    await this.rmSync(path, opts)
  }

  async unlink(path: string): Promise<void> {
    await this.unlinkSync(path)
  }

  async rmdir(path: string): Promise<void> {
    this.rmdirSync(path)
  }

  async realpath(path: string): Promise<string> {
    return this.realpathSync(path)
  }

  async rename(from: string, to: string): Promise<void> {
    await this.renameSync(from, to)
  }

  async copyFile(from: string, to: string): Promise<void> {
    const data = this.readFileSync(from)
    await this.writeFileSync(to, data)
  }

  /** Every live file's path (tests, the status of the mirror). */
  files(): string[] {
    return [...this.entries.values()].filter((e) => e.data).map((e) => e.path)
  }
}
