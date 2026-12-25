/**
 * Records of the data folder – rd.json, templates, the plan of lectures, days, requests, routines (spec „Pliki na
 * OneDrive”). Written atomically with retries; a broken file goes to the list of problems and is never written over (it
 * can be brought back from the history); a file that cannot be read now is read again and never taken as empty.
 * Conflict copies are compared by content: the same content goes, different ones are joined field by field and list
 * items by id; both versions go to the history; fields changed to different values on both sides stay a question
 * (E3 asks, „Przyjmij nowsze” answers many at once). Fields this version does not know stay in the file.
 */
import { join } from 'node:path'
import { BROKEN_WHY, classify, historyKey, isPhoneCopy, paths } from '@shared/data/paths'
import { deepEqual, intoGoneItem, merge3, setAt, type MergeConflict, type Path } from '@shared/data/merge'
import { dayRemovals, type RemovalMarks } from '@shared/data/removed'
import { isChosenCost } from '@shared/model/plan'
import { earlierOnce, laterWins, quietChange } from '@shared/model/rd'
import { earlierTick } from '@shared/model/requests'
import { isRootGone, type DataFs } from './fsio'
import type { RecordHistory } from './history'

export type RecordRead =
  | { status: 'ok'; value: Record<string, unknown> }
  | { status: 'missing' }
  | { status: 'broken'; why: string }
  /** `gone`: not read because the data folder itself is not there (`rootGuarded`, E8b.1) – not a file held. */
  | { status: 'unreadable'; why: string; gone: boolean }

/**
 * A record of the folder written or removed by this computer: always called (its cached copy is stale at once); `now` only
 * once the write or removal is done – the content the file holds now (null: removed), never after a write that failed – with
 * `before`, what it held just before (null: no file; for a conflict copy removed – the copy's own content).
 */
export type Written = (rel: string, now?: { value: Record<string, unknown> | null; before: Record<string, unknown> | null }) => void

export class BrokenRecordError extends Error {
  constructor(readonly rel: string) {
    super(`Uszkodzony plik ${rel} nie jest nadpisywany`)
  }
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** `root` with every item `path` goes into made with its id where it is not there (a version kept never holds an item without its id). */
function withItems(root: unknown, path: Path): unknown {
  let out = root
  for (let i = 0; i < path.length - 1; i++) if (path[i]!.startsWith('#') && intoGoneItem(out, path.slice(0, i + 2))) out = setAt(out, path.slice(0, i + 1), { id: path[i]!.slice(1) })
  return out
}

export { historyKey }

export class RecordStore {
  readonly problems = new Map<string, string>()
  /**
   * Records whose file this run read or wrote (T4714): known to have been in the folder – a phone's copy of one gone now is kept
   * in its history (D889); of one never seen here (its file not come from OneDrive yet) – it waits.
   */
  private readonly seen = new Set<string>()

  /** `written`: a record this computer wrote or removed – every write of a record's file here goes through it. */
  constructor(private readonly o: { fs: DataFs; dataDir: string; computer: string; history: RecordHistory; now: () => number; written?: Written }) {}

  async read(rel: string): Promise<RecordRead> {
    let bytes: Buffer | null
    try {
      bytes = await this.o.fs.read(join(this.o.dataDir, rel))
    } catch (e) {
      return { status: 'unreadable', why: e instanceof Error ? e.message : String(e), gone: isRootGone(e) }
    }
    if (!bytes) return { status: 'missing' }
    try {
      const value = JSON.parse(bytes.toString('utf8')) as unknown
      if (!isPlain(value)) throw new Error('nie obiekt')
      this.problems.delete(rel)
      this.seen.add(rel)
      return { status: 'ok', value }
    } catch (e) {
      const why = `${BROKEN_WHY}: ${e instanceof Error ? e.message : String(e)}`
      this.problems.set(rel, why)
      this.seen.add(rel)
      return { status: 'broken', why }
    }
  }

  /**
   * Writes a record; `reason` 'edit' (your edit) keeps the version before it in the history. A broken file is never
   * written over. `at` – when the edit was made (the queue's entry; a removal of blocks is kept with it), `marks` – what its edit
   * removed with it (the attachments, a series' change – `removalMarks`).
   */
  async write(rel: string, value: Record<string, unknown>, reason: 'edit' | 'auto' | 'merge' = 'edit', at?: number, marks: RemovalMarks = {}): Promise<void> {
    const before = await this.read(rel)
    if (before.status === 'broken') throw new BrokenRecordError(rel)
    if (before.status === 'unreadable') throw new Error(before.why)
    const c = classify(rel)
    // T3534: rd.json changed only in the cost configurator's fields (its draft every 15 s) keeps no version – the 40 kept are the settings'.
    const quiet = c?.kind === 'settings' && !c.conflict && before.status === 'ok' && quietChange(before.value, value)
    if (before.status === 'ok' && c && reason !== 'auto' && !quiet && !deepEqual(before.value, value)) {
      const { kind, id } = historyKey(c)
      // A series archived is a series removed (D381): its version just before it is kept whole, never merged with the minute's
      // edits (N24 – „Przywróć” takes its end from it), with when you removed it – as `archive`, never `delete` (its file stays: a
      // conflict copy of it found with no file is no removal on purpose – `joinCopy`).
      const archived = c.kind === 'series' && reason === 'edit' && before.value.archived !== true && value.archived === true
      await this.o.history.snapshot(kind, id, before.value, archived ? 'archive' : reason === 'merge' ? 'merge' : 'edit', archived ? at : undefined, archived ? marks.taken : undefined)
    }
    const was = before.status === 'ok' ? before.value : null
    await this.put(rel, value, was)
    // Your edit of a day that took blocks out of its plan: kept for „Ostatnio usunięte” (N24) – also on a day without a file yet;
    // only once the file is written (a write that failed is tried again by the queue – one note, not one per try).
    // (An edit that changes a series too removes no block of yours: none.)
    if (c?.kind === 'day' && c.date && !c.conflict && reason === 'edit' && !marks.series) await this.o.history.removal(c.date, dayRemovals(was, value), at, marks)
  }

  /** The file's content written whole (atomically), said to `written` – with the content only once it is there (`before` – what it held). */
  private async put(rel: string, value: Record<string, unknown>, before: Record<string, unknown> | null): Promise<void> {
    const text = `${JSON.stringify(value, null, 2)}\n`
    let done = false
    try {
      await this.o.fs.writeAtomic(join(this.o.dataDir, rel), text)
      done = true
      this.seen.add(rel)
    } finally {
      // As a read of the file would give it (JSON drops what it cannot hold).
      this.o.written?.(rel, done ? { value: JSON.parse(text) as Record<string, unknown>, before } : undefined)
    }
  }

  /** A file removed, said to `written` like a write (null: not there once the removal is done; `before` – what it held). */
  private async drop(rel: string, before: Record<string, unknown> | null): Promise<void> {
    let done = false
    try {
      await this.o.fs.remove(join(this.o.dataDir, rel))
      done = true
    } finally {
      this.o.written?.(rel, done ? { value: null, before } : undefined)
    }
  }

  /**
   * Removes a record, keeping its last version in the history – with `at`, when you removed it (the queue's entry), and `taken`,
   * the attachments its edit removed with it.
   */
  async remove(rel: string, at?: number, taken?: Record<string, number>): Promise<void> {
    const before = await this.read(rel)
    const c = classify(rel)
    if (before.status === 'ok' && c) {
      const { kind, id } = historyKey(c)
      await this.o.history.snapshot(kind, id, before.value, 'delete', at, taken)
    }
    await this.drop(rel, before.status === 'ok' ? before.value : null)
  }

  /**
   * Your change of items removed elsewhere („Zostaw moje” for a block taken off the day on another computer, DA-1): nowhere in the file to
   * lay it, so it is kept in the record's history – the newest of `versions` (the record's history listed by the caller before the queue's
   * turn this runs in: listing it may fetch from OneDrive, whose writes take a turn – never from inside one) that still had the items, your
   * fields laid over it, as a version from a conflict marked kept (`KEPT_MARK` – never pruned with the edits' versions; „Przywróć” in
   * „Historia” brings it back); none had them – the file now with each item made with its id (never one without it). The paths kept: only
   * fields whose item is still not in the file (one back meanwhile is laid by the queue as ever); null – not kept now (the file not readable,
   * the version not written): the question stays.
   */
  async keepGone(rel: string, fields: ReadonlyArray<{ path: Path; value: unknown }>, versions: readonly unknown[]): Promise<Path[] | null> {
    const c = classify(rel)
    if (!c) return null
    const cur = await this.read(rel)
    if (cur.status === 'unreadable') return null
    const now = cur.status === 'ok' ? cur.value : undefined
    const still = fields.filter((f) => now === undefined || intoGoneItem(now, f.path))
    if (!still.length) return []
    const { kind, id } = historyKey(c)
    const had = versions.find((v) => isPlain(v) && still.every((f) => !intoGoneItem(v, f.path)))
    let value: unknown = had ?? now ?? {}
    for (const f of still) value = setAt(withItems(value, f.path), f.path, f.value)
    return (await this.o.history.snapshot(kind, id, value, 'conflict', undefined, undefined, true)) ? still.map((f) => f.path) : null
  }

  /** Conflict copies in a folder of the data (relative paths with the file each is a copy of). */
  async conflictCopies(dirRel: string): Promise<Array<{ copy: string; canonical: string }>> {
    const out: Array<{ copy: string; canonical: string }> = []
    for (const e of await this.o.fs.list(join(this.o.dataDir, dirRel))) {
      if (e.dir) continue
      const rel = dirRel ? `${dirRel}/${e.name}` : e.name
      const c = classify(rel)
      if (c?.conflict && c.kind !== 'log' && c.kind !== 'presence' && c.kind !== 'grades') out.push({ copy: rel, canonical: c.canonical })
    }
    return out
  }

  /**
   * Joins a conflict copy into its file: the same content – the copy goes; otherwise fields and list items only one side
   * has are taken, the same ones stay, and fields with different values on both sides are the conflicts left to ask
   * (then nothing is written and the copy stays). Both versions go to the history.
   */
  async joinCopy(copyRel: string, canonicalRel: string, answer?: (c: MergeConflict) => 'mine' | 'theirs', waited = false): Promise<{ joined: boolean; conflicts: MergeConflict[]; kept?: true | 'waited'; waits?: boolean }> {
    const [copy, canon] = await Promise.all([this.read(copyRel), this.read(canonicalRel)])
    if (copy.status !== 'ok') return { joined: false, conflicts: [] }
    if (canon.status === 'missing') {
      // The record was removed on purpose (its last version in the history is the deletion): it stays removed and the
      // copy's content goes to the history – a copy never brings back quietly a record removed (spec, A3-11).
      // (Other copies kept on the way never count – a second copy of the record finds the deletion still.) A copy whose
      // content could not be kept stays where it is, tried again later. A phone's copy (`-IPHONE-`, D889) never brings back
      // a record whose file is gone otherwise either (moved out of the data folder, deleted in Explorer – D885): the phone's
      // change goes to the record's history (`kept` – the window says so), to be restored from there – only of a record known
      // to have been in the folder: its file seen by this run, or its last version a removal (a series archived – D381); any
      // other version proves nothing (a phone's edit sends the version before it first – T4725). One not known so may be a file
      // OneDrive has not brought yet (the copy came first): the copy waits (`waits`), joined once the file is there (T4714) –
      // or kept in the history all the same once its wait is over (`waited`, the folder counts it – T4727; `kept: 'waited'` –
      // that decided, not a record known, T4757).
      // History that cannot be listed now (held by OneDrive or an antivirus) is unknown, never „no versions” (DA-2): the removal may be
      // there – the copy waits for the next turn, joined nowhere.
      const c = classify(canonicalRel)
      const key = c ? historyKey(c) : null
      let unread = false
      const noteUnread = () => {
        unread = true
      }
      const last = key ? await this.o.history.lastReason(key.kind, key.id, ['conflict'], noteUnread) : null
      if (unread) return { joined: false, conflicts: [] }
      const removed = last === 'delete'
      const phone = !removed && isPhoneCopy(copyRel)
      const known = this.seen.has(canonicalRel) || last === 'archive'
      if (phone && !waited && !known) return { joined: false, conflicts: [], waits: true }
      if (key && (removed || phone)) {
        // The copy looked at again right before its version is kept (T4755): another computer's removal of it may have come while the
        // history was read – kept there already, not twice.
        if ((await this.read(copyRel)).status !== 'ok') return { joined: false, conflicts: [] }
        if (!(await this.o.history.snapshot(key.kind, key.id, copy.value, 'conflict'))) return { joined: false, conflicts: [] }
        await this.drop(copyRel, copy.value)
        return { joined: true, conflicts: [], ...(phone ? { kept: known ? (true as const) : ('waited' as const) } : {}) }
      }
      await this.put(canonicalRel, copy.value, null)
      await this.drop(copyRel, copy.value)
      return { joined: true, conflicts: [] }
    }
    if (canon.status !== 'ok') return { joined: false, conflicts: [] }
    if (deepEqual(copy.value, canon.value)) {
      await this.drop(copyRel, copy.value)
      return { joined: true, conflicts: [] }
    }
    // Without a common base: what only one side has is an addition, what both have differently is a question – unless
    // `answer` (your answer: „mine” the file, „theirs” the copy) decides it.
    const asked: MergeConflict[] = []
    const record = classify(canonicalRel)
    const { merged } = merge3<Record<string, unknown>>(undefined, canon.value, copy.value, (c) => {
      // The cost configurator's draft, scale and hint (D732 p. 2, T3501): the file's stand whole – what the copy has of them differently, or
      // only it has (a draft the file's run already removed), goes; never a question.
      if (canonicalRel === paths.settings && laterWins(c.path)) return 'mine'
      if (c.mine === undefined) return 'theirs'
      if (c.theirs === undefined || isChosenCost(c.path)) return 'mine'
      // A day of rd.json written once by two leaders apart: the earlier wins, never a question (T513, A3-10).
      const once = canonicalRel === paths.settings ? earlierOnce(c.path, c.mine, c.theirs) : null
      if (once != null) return once === c.mine ? 'mine' : 'theirs'
      // A sprawa ticked off here and there (D1095): the earlier tick, never a question.
      const tick = record?.kind === 'request' ? earlierTick(c.path, canon.value.doneAt, copy.value.doneAt) : null
      if (tick) return tick
      if (answer) return answer(c)
      asked.push(c)
      return 'mine'
    })
    if (asked.length) return { joined: false, conflicts: asked }
    if (record) {
      const { kind, id } = historyKey(record)
      await this.o.history.snapshot(kind, id, canon.value, 'conflict')
      await this.o.history.snapshot(kind, id, copy.value, 'conflict')
    }
    await this.put(canonicalRel, merged, canon.value)
    await this.drop(copyRel, copy.value)
    return { joined: true, conflicts: [] }
  }
}
