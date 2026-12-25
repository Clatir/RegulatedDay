// adapted from FI src/main/datastore/history.ts @ 39d14e8
/**
 * Earlier versions of records (spec „Historia zapisuje migawki tylko przy Twoich edycjach i usunięciach, łącząc zmiany
 * z jednej minuty”): before a record is overwritten or removed by your edit, the version on disk goes to
 * `.history/<kind>/<id>/<time>_<reason>_<rand>.json` (a dot folder: never scanned at the start, never in backups; synced,
 * so every computer has the same history). Changed against FI: edits of one minute make one snapshot (FI: 10 min), the
 * folder goes through DataFs (the sync simulator), a merge of conflict copies keeps both versions.
 */
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { HISTORY_DIR, historyDir, historyName } from '@shared/data/paths'
import { REMOVED_MS, type DayRemoval } from '@shared/data/removed'
import type { DataFs } from './fsio'

export const MAX_PER_RECORD = 40
/**
 * A version kept by „Zostaw moje” for a field of an item removed elsewhere (DA-1, `RecordStore.keepGone`): the only place that change is, so
 * its name carries this mark (`<time>_conflict_kept-<rand>.json` – a version from a conflict to every reader) and the record's edits never push
 * it out – the last `MAX_PER_RECORD` of them are kept beside the record's other versions.
 */
export const KEPT_MARK = 'kept-'
const isKept = (name: string): boolean => name.split('_')[2]?.startsWith(KEPT_MARK) === true
const EDIT_MERGE_MS = 60_000

/** `archive` – a series archived, i.e. removed (D381, N24): kept whole, never merged with the minute's edits; not `delete` – its file stays. */
export type HistoryReason = 'edit' | 'delete' | 'archive' | 'merge' | 'restore' | 'conflict'

export interface Snapshot {
  savedAt: number
  savedBy: string
  reason: HistoryReason
  record: unknown
  /** A removal: when you made it (the queue's entry – it may be written later, the folder away; N24). */
  at?: number
  /** A removal: the attachments its edit took with it, id → the `removedAt` written (N24). */
  taken?: Record<string, number>
}

/**
 * The removals of blocks from days' plans (N24, „Ostatnio usunięte”): one file for each edit of a day that took blocks out of
 * it, `.history/.removed/<time>_delete_<rand>.json`, kept `REMOVED_MS` from the removal (older ones go at the next removal).
 * A dot folder of files: `records()` passes it over (an older version too – it lists only folders of records there).
 */
export const REMOVED_DIR = '.removed'

/** A removal of blocks from a day's plan as kept: when, by which computer, the day and its blocks (`DayRemoval`). */
export interface Removal {
  savedAt: number
  savedBy: string
  date: string
  removed: DayRemoval[]
  /** The attachments the edit took with these blocks, id → the `removedAt` written. */
  taken?: Record<string, number>
  /** Of those, the ones of a block: id → the block's id. */
  takenBy?: Record<string, string>
}

/**
 * The history of records on OneDrive as a phone knows it (D837 – the phone keeps no copy of it, T4002): the names of the
 * versions from the sync's listing (nothing read), their content brought into the folder on demand.
 */
export interface HistoryRemote {
  /** The names of a record's versions there (`<time>_<reason>_<rand>.json`) as last listed; none known – none. */
  names(kind: string, id: string): string[]
  /** Every record with versions there, as last listed. */
  all(): Array<{ kind: string; id: string; names: string[] }>
  /**
   * A record's versions brought into the folder now (the names listed there afresh); false – not now (no connection, no sync
   * running): unknown. Throws – not now, in its own words (a phone's sync ended: its folder closing – T4805). Never from inside a
   * turn of the folder's queue (its writes take one).
   */
  fetch(kind: string, id: string): Promise<boolean>
  /**
   * The names are of every version there (a listing of the whole folder kept since – T4711); false – not listed yet (an older
   * mirror, no sync running): a record with no names may have versions there all the same – never „none”.
   */
  known(): boolean
}

/** A phone's history before its sync runs (D837): nothing known there, nothing fetched now. */
export const NO_REMOTE_HISTORY: HistoryRemote = { names: () => [], all: () => [], fetch: async () => false, known: () => false }

/** D837: a record's history is on OneDrive and this phone could not fetch it now. */
export const HISTORY_AWAY = 'Historii tego rekordu nie ma jeszcze na telefonie – połącz się z siecią, żeby pobrać ją z OneDrive.'

/**
 * A phone's answer to the question of its own copy (`-IPHONE-`) of a record whose file left the mirror since (T4750): the question
 * goes, the copy waits for a computer to keep it in the record's history (D889).
 */
export const PHONE_COPY_LATER = 'Komputer zachowa tę zmianę w Historii rekordu, gdy znów będzie połączony.'

/** The time a version's file name starts with (`stamp`), 0 when it cannot be read. */
function stampTime(name: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z/.exec(name)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), Number(m[7])) : 0
}

export class RecordHistory {
  private readonly last = new Map<string, number>()
  /**
   * The history on OneDrive (D837; a phone – set by its host once its sync runs; a computer – none, its folder has it all):
   * its names join the folder's own, a record's versions are fetched before they are read.
   */
  remote: HistoryRemote | null = null
  /** A record's names on OneDrive when they were last fetched whole (`kind/id` → the names): no fetch again for the same. */
  private readonly fetchedNames = new Map<string, string>()

  constructor(
    private readonly o: { fs: DataFs; dataDir: string; computer: string; now: () => number; failed?: (e: unknown) => void }
  ) {}

  /**
   * A record's versions all in the folder (D837): a computer – always; a phone – those listed on OneDrive here already or
   * fetched now (`fresh` – fetched now in any case: OneDrive's state now, not the last listing's). The names there not known
   * yet (`HistoryRemote.known` – an older mirror, no sync running; T4711): fetched now, as `fresh`. false – not fetched now
   * (no connection, no sync yet): the history is not whole. The fetch's own error goes on (T4805): its words, not „connect”.
   */
  async fetched(kind: string, id: string, fresh = false): Promise<boolean> {
    const remote = this.remote
    if (!remote) return true
    const key = `${kind}/${id}`
    if (!fresh) {
      const there = remote.names(kind, id)
      if (this.fetchedNames.get(key) === there.join('|')) return true
      if (remote.known()) {
        const here = new Set(await this.names(this.dir(kind, id)))
        if (there.every((n) => here.has(n))) return true
      }
    }
    const ok = await remote.fetch(kind, id)
    if (ok) this.fetchedNames.set(key, remote.names(kind, id).join('|'))
    return ok
  }

  /** The names of a record's versions in the folder and – on a phone – on OneDrive (D837), in order. */
  private async allNames(kind: string, id: string, unread?: () => void): Promise<string[]> {
    const here = await this.names(this.dir(kind, id), unread)
    const there = this.remote?.names(kind, id) ?? []
    return there.length ? [...new Set([...here, ...there])].sort() : here
  }

  private dir(kind: string, id: string): string {
    return join(this.o.dataDir, ...historyDir(kind, id).split('/'))
  }

  /**
   * Keeps `record` (the version about to be replaced or removed). Never throws – a failed snapshot never blocks the
   * save (it is reported). Edits of one minute keep one snapshot: the version from before the first of them. `kept` – a version
   * of yours with nowhere else to go (`KEPT_MARK`): never pruned with the edits' versions, no part of the minute's merging.
   */
  async snapshot(kind: string, id: string, record: unknown, reason: HistoryReason, at?: number, taken?: Record<string, number>, kept = false): Promise<string | null> {
    try {
      const key = `${kind}/${id}`
      const now = this.o.now()
      if (reason === 'edit') {
        const last = this.last.get(key)
        if (last != null && now - last < EDIT_MERGE_MS) return null
      }
      const name = historyName(now, reason, `${kept ? KEPT_MARK : ''}${randomBytes(2).toString('hex')}`)
      const file = join(this.dir(kind, id), name)
      const body: Snapshot = { savedAt: now, savedBy: this.o.computer, reason, record, ...(at != null ? { at } : {}), ...(taken && Object.keys(taken).length ? { taken } : {}) }
      await this.o.fs.writeAtomic(file, `${JSON.stringify(body, null, 2)}\n`)
      if (!kept) this.last.set(key, now)
      await this.prune(this.dir(kind, id)).catch(() => undefined)
      return file
    } catch (e) {
      this.o.failed?.(e)
      return null
    }
  }

  /** The versions' file names of a folder, in order; a folder that cannot be listed now – none, said to `unread` (unknown, not „none”). */
  private async names(dir: string, unread?: () => void): Promise<string[]> {
    try {
      return (await this.o.fs.list(dir)).filter((e) => !e.dir && e.name.endsWith('.json') && !e.name.startsWith('.')).map((e) => e.name).sort()
    } catch {
      unread?.()
      return []
    }
  }

  /**
   * Why the newest version of a record was kept, from the file names (nothing is read), passing over `ignore` (e.g. the
   * conflict copies kept on the way); null – no other version. Versions that cannot be listed now are said to `unread` (DA-2:
   * unknown, never „no version”).
   */
  async lastReason(kind: string, id: string, ignore: readonly HistoryReason[] = [], unread?: () => void): Promise<HistoryReason | null> {
    for (const name of (await this.allNames(kind, id, unread)).reverse()) {
      const reason = name.split('_')[1] as HistoryReason | undefined
      if (reason && !ignore.includes(reason)) return reason
    }
    return null
  }

  /**
   * The ids of the records of `kind` with versions kept – the names of their folders, nothing else is listed – and on a phone those on OneDrive (D837). Not
   * known now (the folder cannot be listed, a phone's names not listed yet) – said to `unread`.
   */
  async ids(kind: string, unread?: () => void): Promise<string[]> {
    if (this.remote && !this.remote.known()) unread?.()
    const there = (this.remote?.all() ?? []).filter((r) => r.kind === kind && r.names.length > 0).map((r) => r.id)
    try {
      const here = (await this.o.fs.list(join(this.o.dataDir, HISTORY_DIR, kind))).filter((e) => e.dir && !e.name.startsWith('.')).map((e) => e.name)
      return [...new Set([...here, ...there])]
    } catch {
      unread?.()
      return there
    }
  }

  /** The oldest versions past `MAX_PER_RECORD` go – the versions of yours kept with `KEPT_MARK` counted apart (DA-1). */
  private async prune(dir: string): Promise<void> {
    const names = await this.names(dir)
    const over = (list: string[]) => list.slice(0, Math.max(0, list.length - MAX_PER_RECORD))
    for (const n of [...over(names.filter((x) => !isKept(x))), ...over(names.filter(isKept))]) await this.o.fs.remove(join(dir, n))
  }

  /**
   * Every record with versions kept: its kind and id, how many and the newest one's time (from the file names – nothing
   * is read). Listed on demand only (the history screen), never at the start. `only` – only these kinds are looked at (the
   * others never listed). A folder that cannot be listed now is passed over and said to `unread` (the list is not whole then),
   * as a phone's names on OneDrive not known yet.
   */
  async records(unread?: () => void, only?: readonly string[]): Promise<Array<{ kind: string; id: string; versions: number; last: number }>> {
    const root = join(this.o.dataDir, HISTORY_DIR)
    const out: Array<{ kind: string; id: string; versions: number; last: number }> = []
    // A phone: the records with versions on OneDrive too (D837), their names joined with the folder's own; those names not known
    // yet (T4711) – the list is not whole.
    if (this.remote && !this.remote.known()) unread?.()
    const there = new Map<string, string[]>()
    for (const r of this.remote?.all() ?? []) if (r.names.length && !r.kind.startsWith('.') && (!only || only.includes(r.kind))) there.set(`${r.kind}/${r.id}`, r.names)
    const joined = (): typeof out => {
      for (const [key, names] of there) {
        const [kind, id] = key.split('/') as [string, string]
        out.push({ kind, id, versions: names.length, last: stampTime([...names].sort().at(-1)!) })
      }
      return out.sort((a, b) => b.last - a.last)
    }
    let kinds: Array<{ name: string; dir: boolean }>
    try {
      kinds = await this.o.fs.list(root)
    } catch {
      unread?.()
      return joined()
    }
    for (const k of kinds) {
      if (!k.dir || k.name.startsWith('.') || (only && !only.includes(k.name))) continue
      let ids: Array<{ name: string; dir: boolean }>
      try {
        ids = await this.o.fs.list(join(root, k.name))
      } catch {
        unread?.()
        continue
      }
      for (const i of ids) {
        if (!i.dir) continue
        const key = `${k.name}/${i.name}`
        const remote = there.get(key)
        there.delete(key)
        const local = await this.names(join(root, k.name, i.name), unread)
        const names = remote ? [...new Set([...local, ...remote])].sort() : local
        if (!names.length) continue
        out.push({ kind: k.name, id: i.name, versions: names.length, last: stampTime(names.at(-1)!) })
      }
    }
    return joined()
  }

  /**
   * Keeps the blocks an edit of `date`'s file took out of its plan (N24), at `at` – when you made the edit (it may be written
   * later, the folder away). Never throws – a failed note never undoes the save (it is reported); the notes older than
   * `REMOVED_MS` go then.
   */
  async removal(date: string, removed: readonly DayRemoval[], at: number = this.o.now(), marks: { taken?: Record<string, number>; takenBy?: Record<string, string> } = {}): Promise<void> {
    if (!removed.length) return
    try {
      const now = this.o.now()
      const dir = join(this.o.dataDir, HISTORY_DIR, REMOVED_DIR)
      const { taken, takenBy } = marks
      const body: Removal = { savedAt: at, savedBy: this.o.computer, date, removed: [...removed], ...(taken && Object.keys(taken).length ? { taken } : {}), ...(takenBy && Object.keys(takenBy).length ? { takenBy } : {}) }
      await this.o.fs.writeAtomic(join(dir, historyName(at, 'delete', randomBytes(4).toString('hex'))), `${JSON.stringify(body, null, 2)}\n`)
      for (const n of await this.names(dir)) if (stampTime(n) < now - REMOVED_MS) await this.o.fs.remove(join(dir, n)).catch(() => undefined)
    } catch (e) {
      this.o.failed?.(e)
    }
  }

  /**
   * The removals of blocks kept since `since` (by the time in their names – older ones are not read), newest first; a broken
   * note is skipped, one that cannot be read now is skipped and said to `unread`, a folder that cannot be listed now throws
   * (unknown is never „none”).
   */
  async removals(since: number, unread?: () => void): Promise<Removal[]> {
    const dir = join(this.o.dataDir, HISTORY_DIR, REMOVED_DIR)
    const names = (await this.o.fs.list(dir)).filter((e) => !e.dir && e.name.endsWith('.json') && !e.name.startsWith('.') && stampTime(e.name) >= since).map((e) => e.name)
    const out: Removal[] = []
    for (const name of names.sort().reverse()) {
      const bytes = await this.read(join(dir, name), unread)
      if (!bytes) continue
      try {
        const r = JSON.parse(bytes.toString('utf8')) as Removal
        if (r && typeof r.savedAt === 'number' && typeof r.date === 'string' && Array.isArray(r.removed)) out.push(r)
      } catch {
        /* a broken note is skipped */
      }
    }
    return out
  }

  /** A file's bytes; one that cannot be read now – null, said to `unread`. */
  private async read(abs: string, unread?: () => void): Promise<Buffer | null> {
    try {
      return await this.o.fs.read(abs)
    } catch {
      unread?.()
      return null
    }
  }

  /**
   * Versions of a record, newest first (broken ones skipped; one that cannot be read now – skipped and said to `unread`). A
   * phone fetches the record's versions on OneDrive first (D837); not now – those it has, `unread` said (the list not whole).
   * Never from inside a turn of the folder's queue on a phone (`HistoryRemote.fetch`).
   */
  async list(kind: string, id: string, unread?: () => void): Promise<Array<Snapshot & { file: string }>> {
    // Not fetched now – also the fetch's own error (T4805): the list not whole, as before.
    if (!(await this.fetched(kind, id).catch(() => false))) unread?.()
    const dir = this.dir(kind, id)
    const out: Array<Snapshot & { file: string }> = []
    for (const name of (await this.names(dir, unread)).reverse()) {
      const bytes = await this.read(join(dir, name), unread)
      if (!bytes) continue
      try {
        const s = JSON.parse(bytes.toString('utf8')) as Snapshot
        if (s && typeof s === 'object' && typeof s.savedAt === 'number') out.push({ ...s, file: name })
      } catch {
        /* a broken version is skipped */
      }
    }
    return out
  }
}
