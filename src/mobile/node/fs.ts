// adapted from FI src/mobile/node/fs.ts @ adfd8dd
/**
 * `node:fs` on the phone (T4000): what the data folder of the computers uses (`main/data/`, `main/datastore/atomic.ts`) over
 * the mirror of the OneDrive folder (`vfs/vfs.ts`) – the promise API (records, logs, presence, history; the atomic write's
 * `open`/`sync`/`rename`) and the synchronous one (the journal and the queue of edits: `openSync`/`writeSync`/`fsyncSync`,
 * `appendFileSync`, `renameSync`). `useVfs` sets the mirror the calls go to.
 *
 * Bytes come back as Node's `Buffer` (the data folder reads them with `toString('utf8')`): the phone's build gives the web view
 * a global `Buffer` (T4060). `fsync` makes nothing more durable here – the mirror's IndexedDB write follows in the next turn
 * (`Vfs.flushed`). Streams and watching the folder do not exist on the phone (the sync brings the changes).
 */
import { FsError, type FsDirent, type FsStats, type Vfs } from '../vfs/vfs'

let current: Vfs | null = null

export function useVfs(vfs: Vfs | null): void {
  current = vfs
  fds.clear()
}

function vfs(): Vfs {
  if (!current) throw new FsError('ENOENT', 'open', '/')
  return current
}

type Encoding = string | { encoding?: string | null; flag?: string } | null | undefined

function encodingOf(opts: Encoding): string | null {
  if (!opts) return null
  if (typeof opts === 'string') return opts
  return opts.encoding ?? null
}

const asBuffer = (bytes: Uint8Array): Buffer => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)

function decoded(bytes: Uint8Array, opts: Encoding): string | Buffer {
  const enc = encodingOf(opts)
  if (!enc) return asBuffer(bytes)
  if (enc === 'utf8' || enc === 'utf-8') return new TextDecoder('utf-8').decode(bytes)
  return asBuffer(bytes).toString(enc as BufferEncoding)
}

const bytesOf = (data: string | Uint8Array): Uint8Array => (typeof data === 'string' ? new TextEncoder().encode(data) : data)

/** A file opened: what `writeFileAtomic` (write) and the data store's probes (read) do with it. */
class FileHandle {
  private chunks: Uint8Array[] = []
  /** Written since the last `sync` (closing writes only what is not written yet). */
  private unsynced = false
  constructor(
    private readonly path: string,
    private readonly mode: 'r' | 'w'
  ) {}
  async stat(): Promise<FsStats> {
    return vfs().stat(this.path)
  }
  async readFile(opts?: Encoding): Promise<string | Buffer> {
    return decoded(await vfs().readFile(this.path), opts)
  }
  async writeFile(data: string | Uint8Array): Promise<void> {
    if (this.mode !== 'w') throw new FsError('EBADF', 'write', this.path)
    this.chunks.push(new Uint8Array(bytesOf(data)))
    this.unsynced = true
  }
  async write(data: string | Uint8Array): Promise<{ bytesWritten: number }> {
    await this.writeFile(data)
    return { bytesWritten: bytesOf(data).length }
  }
  async sync(): Promise<void> {
    if (this.mode !== 'w' || !this.unsynced) return
    this.unsynced = false
    const total = this.chunks.reduce((n, c) => n + c.length, 0)
    const all = new Uint8Array(total)
    let at = 0
    for (const c of this.chunks) {
      all.set(c, at)
      at += c.length
    }
    await vfs().writeFile(this.path, all)
  }
  async close(): Promise<void> {
    await this.sync()
    this.chunks = []
  }
}

export const promises = {
  async stat(path: string): Promise<FsStats> {
    return vfs().stat(path)
  },
  async lstat(path: string): Promise<FsStats> {
    return vfs().stat(path)
  },
  async access(path: string, _mode?: number): Promise<void> {
    return vfs().access(path)
  },
  async readFile(path: string, opts?: Encoding): Promise<string | Buffer> {
    return decoded(await vfs().readFile(path), opts)
  },
  async writeFile(path: string, data: string | Uint8Array, _opts?: Encoding): Promise<void> {
    return vfs().writeFile(path, data)
  },
  async appendFile(path: string, data: string | Uint8Array, _opts?: Encoding): Promise<void> {
    return vfs().appendFile(path, data)
  },
  async mkdir(path: string, opts?: { recursive?: boolean }): Promise<string | undefined> {
    return vfs().mkdir(path, opts)
  },
  async readdir(path: string, opts?: { withFileTypes?: boolean }): Promise<string[] | FsDirent[]> {
    return opts?.withFileTypes ? vfs().readdirEntries(path) : vfs().readdir(path)
  },
  async rm(path: string, opts?: { force?: boolean; recursive?: boolean }): Promise<void> {
    return vfs().rm(path, opts)
  },
  /** An empty directory only (`attachments.ts` after a failed copy, `backup.ts` before a restore's rename). */
  async rmdir(path: string): Promise<void> {
    return vfs().rmdir(path)
  },
  /** The path normalized when it is there – the mirror has no links (`attachments.ts` `realInside`). */
  async realpath(path: string, _opts?: Encoding): Promise<string> {
    return vfs().realpath(path)
  },
  async unlink(path: string): Promise<void> {
    return vfs().unlink(path)
  },
  async rename(from: string, to: string): Promise<void> {
    return vfs().rename(from, to)
  },
  async copyFile(from: string, to: string): Promise<void> {
    return vfs().copyFile(from, to)
  },
  async open(path: string, flags: string = 'r'): Promise<FileHandle> {
    // 'r+': a write probe – opened and closed, never written (a write through it fails, EBADF).
    if (flags === 'r' || flags === 'r+') {
      // Opening a missing file fails at once, as the system's does.
      await vfs().stat(path)
      return new FileHandle(path, 'r')
    }
    if (flags === 'w') {
      await vfs().create(path)
      return new FileHandle(path, 'w')
    }
    throw new FsError('EINVAL', 'open', path)
  }
}

// ------------------------------------------------------------------ the synchronous API (the journal, the queue)

interface Fd {
  path: string
  flags: 'r' | 'w' | 'a'
}

const fds = new Map<number, Fd>()
let nextFd = 100

function fdOf(fd: number, syscall: string): Fd {
  const f = fds.get(fd)
  if (!f) throw new FsError('EBADF', syscall, String(fd))
  return f
}

export function existsSync(path: string): boolean {
  try {
    return vfs().existsSync(path)
  } catch {
    return false
  }
}

export function statSync(path: string): FsStats {
  return vfs().statSync(path)
}

export function readFileSync(path: string, opts?: Encoding): string | Buffer {
  return decoded(vfs().readFileSync(path), opts)
}

export function writeFileSync(path: string, data: string | Uint8Array, _opts?: Encoding): void {
  void vfs().writeFileSync(path, data)
}

export function appendFileSync(path: string, data: string | Uint8Array, _opts?: Encoding): void {
  void vfs().appendFileSync(path, data)
}

export function mkdirSync(path: string, opts?: { recursive?: boolean }): string | undefined {
  return vfs().mkdirSync(path, opts)
}

export function readdirSync(path: string, opts?: { withFileTypes?: boolean }): string[] | FsDirent[] {
  return opts?.withFileTypes ? vfs().readdirEntriesSync(path) : vfs().readdirSync(path)
}

export function renameSync(from: string, to: string): void {
  void vfs().renameSync(from, to)
}

export function rmSync(path: string, opts?: { force?: boolean; recursive?: boolean }): void {
  void vfs().rmSync(path, opts)
}

export function unlinkSync(path: string): void {
  void vfs().unlinkSync(path)
}

/** 'r' (a missing file fails), 'w' (made or emptied now), 'a' (made when missing; every write goes at the end). */
export function openSync(path: string, flags: string = 'r'): number {
  const v = vfs()
  if (flags === 'r' || flags === 'r+') v.statSync(path, 'open')
  else if (flags === 'w') void v.writeFileSync(path, new Uint8Array(0))
  else if (flags === 'a') {
    if (!v.existsSync(path)) void v.appendFileSync(path, new Uint8Array(0))
    else v.statSync(path, 'open')
  } else throw new FsError('EINVAL', 'open', path)
  const fd = nextFd++
  fds.set(fd, { path, flags: flags === 'r+' ? 'r' : (flags as Fd['flags']) })
  return fd
}

/** Written through to the mirror at once: 'w' and 'a' both write after what is there (a file opened 'w' starts empty). */
export function writeSync(fd: number, data: string | Uint8Array): number {
  const f = fdOf(fd, 'write')
  if (f.flags === 'r') throw new FsError('EBADF', 'write', f.path)
  const bytes = bytesOf(data)
  void vfs().appendFileSync(f.path, bytes)
  return bytes.length
}

export function readSync(fd: number, buffer: Uint8Array, offset: number, length: number, position: number | null): number {
  const f = fdOf(fd, 'read')
  const data = vfs().readFileSync(f.path)
  const from = position ?? 0
  const part = data.subarray(from, Math.min(data.length, from + length))
  buffer.set(part, offset)
  return part.length
}

export function fstatSync(fd: number): FsStats {
  return vfs().statSync(fdOf(fd, 'fstat').path)
}

/** Nothing more to make durable: the mirror's IndexedDB write is already on its way (`Vfs.flushed`). */
export function fsyncSync(fd: number): void {
  fdOf(fd, 'fsync')
}

export function closeSync(fd: number): void {
  fdOf(fd, 'close')
  fds.delete(fd)
}

/** The modes of `access`: the mirror has no rights, so every mode is granted. */
export const constants = { F_OK: 0, R_OK: 4, W_OK: 2, X_OK: 1 } as const

function unsupported(what: string): never {
  throw new Error(`${what} nie działa na telefonie – zmiany folderu przynosi synchronizacja z OneDrive, pliki załączników zapisuje host telefonu.`)
}

export function watch(): never {
  return unsupported('Obserwacja folderu')
}

export function createReadStream(): never {
  return unsupported('Odczyt strumieniem')
}

export function createWriteStream(): never {
  return unsupported('Zapis strumieniem')
}

export default {
  promises,
  constants,
  existsSync,
  statSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  openSync,
  writeSync,
  readSync,
  fstatSync,
  fsyncSync,
  closeSync,
  watch,
  createReadStream,
  createWriteStream
}
