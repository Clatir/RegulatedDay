/**
 * Access to the data folder, behind one interface (spec „Zapis jest atomowy, z ponowieniem przy blokadzie OneDrive albo
 * antywirusa”): the real one on node:fs, and in tests a faulty one over it (the sync simulator of E1 fails listings,
 * locks files and shows other computers' clocks). A file that cannot be read now is read again; only a syntax error
 * makes a file broken, and an unreadable one is never taken as empty. A failed listing is „unknown”, never an empty
 * folder (in FI an empty list from a read error gave an empty day).
 */
import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import { readOnlyOr, withRetry, writeFileAtomic } from '../datastore/atomic'

export interface Entry {
  name: string
  dir: boolean
}

export interface Stat {
  size: number
  mtimeMs: number
}

export interface DataFs {
  /** The file's bytes; ENOENT → null; other errors after the retries throw (never „empty”). */
  read(abs: string): Promise<Buffer | null>
  /** The folder's entries; a missing folder → []; any other failure throws („unknown”). */
  list(abs: string): Promise<Entry[]>
  stat(abs: string): Promise<Stat | null>
  writeAtomic(abs: string, data: string | Uint8Array): Promise<void>
  /** Appends to a file (made with its folder when missing). */
  append(abs: string, text: string): Promise<void>
  remove(abs: string): Promise<void>
}

const code = (e: unknown) => (e as NodeJS.ErrnoException).code

export const nodeFs: DataFs = {
  async read(abs) {
    try {
      return await withRetry(() => fs.readFile(abs), 10)
    } catch (e) {
      if (code(e) === 'ENOENT') return null
      throw e
    }
  },
  async list(abs) {
    try {
      const entries = await withRetry(() => fs.readdir(abs, { withFileTypes: true }), 10)
      return entries.map((d) => ({ name: d.name, dir: d.isDirectory() }))
    } catch (e) {
      if (code(e) === 'ENOENT') return []
      throw e
    }
  },
  async stat(abs) {
    try {
      const st = await withRetry(() => fs.stat(abs), 10)
      return { size: st.size, mtimeMs: st.mtimeMs }
    } catch (e) {
      if (code(e) === 'ENOENT') return null
      throw e
    }
  },
  writeAtomic: (abs, data) => writeFileAtomic(abs, data),
  async append(abs, text) {
    await fs.mkdir(dirname(abs), { recursive: true })
    try {
      await withRetry(() => fs.appendFile(abs, text, 'utf8'), 10)
    } catch (e) {
      // A log with the attribute „read-only” (copied from a medium, restored by a tool): said as `writeFileAtomic` says it.
      throw await readOnlyOr(abs, e)
    }
  },
  async remove(abs) {
    await withRetry(() => fs.rm(abs, { force: true }), 10)
  }
}

/** The error of a data folder whose root is not there (`rootGuarded`): unavailable, not a file missing nor unreadable. */
export const isRootGone = (e: unknown): boolean => !!e && typeof e === 'object' && code(e) === 'ENOROOT'

/**
 * The data folder whose root may go away (spec „W niedostępnym folderze niczego nie tworzy”, „nieznane nigdy nie jest
 * puste”, A3-01): a write into it fails – it waits in the journal or the queue – instead of making a new, empty folder in
 * its place, which OneDrive would send to the other computers; a read that finds nothing there is „unknown” (it
 * throws), never a missing file or an empty folder. The root itself is looked at only when something is missing.
 */
export function rootGuarded(base: DataFs, root: string): DataFs {
  const present = async () => {
    if (!(await base.stat(root))) throw Object.assign(new Error(`folder danych niedostępny: ${root}`), { code: 'ENOROOT' })
  }
  return {
    read: async (abs) => {
      const bytes = await base.read(abs)
      if (bytes === null) await present()
      return bytes
    },
    list: async (abs) => {
      const entries = await base.list(abs)
      if (!entries.length && abs !== root) await present()
      return entries
    },
    stat: async (abs) => {
      const st = await base.stat(abs)
      if (st === null && abs !== root) await present()
      return st
    },
    writeAtomic: async (abs, data) => {
      await present()
      return base.writeAtomic(abs, data)
    },
    append: async (abs, text) => {
      await present()
      return base.append(abs, text)
    },
    remove: (abs) => base.remove(abs)
  }
}
