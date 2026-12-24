// adapted from FI src/shared/merge.ts @ 130345b
/**
 * Field-level differences and three-way merges of records (JSON values).
 * - Objects are compared key by key; arrays of objects with a string `id` (split lines, categories,
 *   accounts…) item by item; any other array, and scalars, as one value.
 * - merge3(base, mine, theirs): a field changed on one side only takes that side; changed on both sides to different
 *   values it is a conflict (`choose` decides, by default "mine"). Bookkeeping fields (updatedAt, updatedBy,
 *   schemaVersion, computed) never conflict: `updatedAt` and `updatedBy` of the later save (by `updatedAt`), the rest theirs.
 * Changed against FI: the labels for the interface stay in FI (this app shows conflicts from E3 on), `setAt` added for
 * the queue of edits; the bookkeeping fields of this app (`updatedAt`, `updatedBy`, `schema`).
 */
import type { EditEntry } from '../api'
import { classify, type FileKind } from './paths'

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type Path = Array<string>

export interface FieldChange {
  path: Path
  before: unknown
  after: unknown
}

export interface MergeConflict {
  path: Path
  base: unknown
  mine: unknown
  theirs: unknown
}

export type Side = 'mine' | 'theirs'

/** Never shown nor in conflict: written by the app on every save. */
export const BOOKKEEPING: ReadonlySet<string> = new Set(['updatedAt', 'updatedBy', 'schema', 'schemaVersion'])

const isObject = (v: unknown): v is Record<string, unknown> => v != null && typeof v === 'object' && !Array.isArray(v)
const isIdArray = (v: unknown): v is Array<{ id: string }> =>
  Array.isArray(v) && v.every((x) => isObject(x) && typeof x.id === 'string')

export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== typeof b || a == null || b == null) return a === b || (a == null && b == null)
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((x, i) => deepEqual(x, b[i]))
  }
  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) if (!deepEqual(a[k], b[k])) return false
    return true
  }
  return false
}

/** The same content, the save stamps aside (`BOOKKEEPING` at the top level). */
export function sameContentAs(a: unknown, b: unknown): boolean {
  if (!isObject(a) || !isObject(b)) return deepEqual(a, b)
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!BOOKKEEPING.has(k) && !deepEqual(a[k], b[k])) return false
  return true
}

export const pathKey = (p: Path) => p.join('\u0001')

/** Leaf-level changes from `a` to `b` (bookkeeping fields at the top level are left out). */
export function diffRecords(a: unknown, b: unknown, path: Path = []): FieldChange[] {
  if (deepEqual(a, b)) return []
  if (isObject(a) && isObject(b)) {
    const out: FieldChange[] = []
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (path.length === 0 && BOOKKEEPING.has(k)) continue
      out.push(...diffRecords(a[k], b[k], [...path, k]))
    }
    return out
  }
  if (isIdArray(a) && isIdArray(b) && (a.length || b.length)) {
    const ma = byIds(a)
    const mb = byIds(b)
    // The order changed (the steps of a routine moved up): item by item it would be no change at all – the whole array
    // is the change (A6-02).
    if (!deepEqual(commonOrder(a, mb), commonOrder(b, ma))) return [{ path, before: a, after: b }]
    const out: FieldChange[] = []
    const ids = [...new Set([...a.map((x) => x.id), ...b.map((x) => x.id)])]
    for (const id of ids) {
      const x = ma.get(id)
      const y = mb.get(id)
      // The same item (an array of thousands – the import's rules – changed in one place): nothing to look into (W36).
      if (x && y) {
        if (x !== y) out.push(...diffRecords(x, y, [...path, `#${id}`]))
      } else out.push({ path: [...path, `#${id}`], before: x, after: y })
    }
    return out
  }
  return [{ path, before: a, after: b }]
}

/** An array's items by id – the first of an id, as `find` would (W36: one map, not a pass over the array per id). */
function byIds<T extends { id: string }>(arr: readonly T[]): Map<string, T> {
  const out = new Map<string, T>()
  for (const x of arr) if (!out.has(x.id)) out.set(x.id, x)
  return out
}

/** The order of the ids of `arr` that `other` has too. */
function commonOrder(arr: ReadonlyArray<{ id: string }>, other: ReadonlyMap<string, unknown>): string[] {
  return [...new Set(arr.map((x) => x.id))].filter((id) => other.has(id))
}

interface MergeResult<T> {
  merged: T
  conflicts: MergeConflict[]
}

/**
 * Three-way merge. `base` = the version both sides started from (undefined when unknown: then every difference
 * between mine and theirs is a conflict).
 */
export function merge3<T>(base: unknown, mine: T, theirs: T, choose: (conflict: MergeConflict) => Side = () => 'mine'): MergeResult<T> {
  const conflicts: MergeConflict[] = []
  const merged = mergeAt(base, mine, theirs, [], conflicts, choose) as T
  return { merged, conflicts }
}

const ABSENT = undefined
/** A key the known base did not have (B47): unlike an unknown base, a side that adds it alone is no conflict. */
const MISSING = Symbol('missing')

function mergeAt(rawBase: unknown, mine: unknown, theirs: unknown, path: Path, conflicts: MergeConflict[], choose: (c: MergeConflict) => Side): unknown {
  if (deepEqual(mine, theirs)) return mine
  const known = rawBase !== ABSENT
  const base = rawBase === MISSING ? undefined : rawBase
  if (known && deepEqual(base, mine)) return theirs
  if (known && deepEqual(base, theirs)) return mine
  if (isObject(mine) && isObject(theirs)) {
    const b = isObject(base) ? base : undefined
    const out: Record<string, unknown> = {}
    const keys = [...new Set([...Object.keys(theirs), ...Object.keys(mine)])]
    // The stamp of the last save and its writer from the later save (DA-3): the file's `updatedAt` never goes back – „Przyjmij nowsze”
    // and the queue's stamp count from it. Without a later stamp on my side – theirs, as ever.
    const [later, earlier] = path.length === 0 && laterSave(mine, theirs) === 'mine' ? [mine, theirs] : [theirs, mine]
    for (const k of keys) {
      if (path.length === 0 && BOOKKEEPING.has(k)) {
        out[k] = k === 'updatedAt' || k === 'updatedBy' ? (later[k] ?? earlier[k]) : (theirs[k] ?? mine[k])
        continue
      }
      const v = mergeAt(b ? (k in b ? b[k] : MISSING) : ABSENT, mine[k], theirs[k], [...path, k], conflicts, choose)
      if (v !== undefined) out[k] = v
    }
    return out
  }
  if (isIdArray(mine) && isIdArray(theirs)) {
    const b = isIdArray(base) ? base : !known ? undefined : []
    const mm = byIds(mine)
    const tm = byIds(theirs)
    const bm = b ? byIds(b) : undefined
    // Order: theirs, then items only I added (in my order).
    const ids = [...theirs.map((x) => x.id), ...mine.map((x) => x.id).filter((id) => !tm.has(id))]
    const out: unknown[] = []
    for (const id of ids) {
      const m = mm.get(id)
      const t = tm.get(id)
      const bi = bm?.get(id)
      const p = [...path, `#${id}`]
      if (m && t) {
        out.push(mergeAt(bi, m, t, p, conflicts, choose))
      } else if (m && !t) {
        // Theirs removed it (it was in base) or I added it.
        if (!bi && b !== undefined) out.push(m)
        else if (bi && deepEqual(bi, m)) continue
        else if (pick({ path: p, base: bi, mine: m, theirs: undefined }, conflicts, choose) === 'mine') out.push(m)
      } else if (t && !m) {
        if (!bi && b !== undefined) out.push(t)
        else if (bi && deepEqual(bi, t)) continue
        else if (pick({ path: p, base: bi, mine: undefined, theirs: t }, conflicts, choose) === 'theirs') out.push(t)
      }
    }
    // Removals on both sides, or of an item only in base: nothing to add.
    return out
  }
  return pick({ path, base: known ? base : undefined, mine, theirs }, conflicts, choose) === 'mine' ? mine : theirs
}

/** The side saved later by its `updatedAt` (a number); without one on my side or a tie – theirs. */
function laterSave(mine: Record<string, unknown>, theirs: Record<string, unknown>): Side {
  const ms = typeof mine.updatedAt === 'number' ? mine.updatedAt : null
  const ts = typeof theirs.updatedAt === 'number' ? theirs.updatedAt : null
  return ms != null && (ts == null || ms > ts) ? 'mine' : 'theirs'
}

function pick(c: MergeConflict, conflicts: MergeConflict[], choose: (c: MergeConflict) => Side): Side {
  conflicts.push(c)
  return choose(c)
}

/** The value at a path of `merge3` / `diffRecords` (a `#id` part = the array item of that id); undefined = none. */
export function valueAt(root: unknown, path: Path): unknown {
  let v: unknown = root
  for (const part of path) {
    if (part.startsWith('#') && isIdArray(v)) v = v.find((x) => x.id === part.slice(1))
    else if (isObject(v)) v = v[part]
    else return undefined
    if (v === undefined) return undefined
  }
  return v
}

/**
 * Whether `path` goes into an item of a list that `root` does not have (a block removed elsewhere – DA-1): a `#id` part with more parts
 * after it and no item of that id there (nor the object the list is in). Not for a list of `ITEM_LISTS`: an item of it that is not there
 * is made with its id (`setAt`, T992). The queue never lays such a field quietly – `setAt` would leave an item without its id in the list,
 * gone from the plan and ending the merge of the list by ids (T970).
 */
export function intoGoneItem(root: unknown, path: Path): boolean {
  let v: unknown = root
  let key: string | undefined
  for (let i = 0; i < path.length; i++) {
    const part = path[i]!
    if (part.startsWith('#')) {
      const item = Array.isArray(v) ? v.find((x) => isObject(x) && x.id === part.slice(1)) : undefined
      if (item === undefined) return i < path.length - 1 && !(key !== undefined && ITEM_LIST_KEYS.has(key))
      v = item
    } else {
      key = part
      v = isObject(v) ? v[part] : undefined
    }
  }
  return false
}

/** Choices keyed by the conflict path (from a dialog) as a `choose` function; unknown paths take `fallback`. */
export function chooser(choices: ReadonlyMap<string, Side> | Record<string, Side>, fallback: Side = 'mine'): (c: MergeConflict) => Side {
  const get = (k: string) => (choices instanceof Map ? choices.get(k) : (choices as Record<string, Side>)[k])
  return (c) => get(pathKey(c.path)) ?? fallback
}

/**
 * `root` with `value` at `path` (a `#id` part = the array item of that id; objects made on the way); undefined removes the
 * field (or the array item). The root is not changed. `listKey` (the key of the array the `#id` part is in – set by the recursion
 * itself) says the list is one of `ITEM_LISTS`: an item of it that is not there is made with its id (T992).
 */
export function setAt(root: unknown, path: Path, value: unknown, listKey?: string): unknown {
  if (!path.length) return value
  const [part, ...rest] = path as [string, ...string[]]
  if (part.startsWith('#')) {
    const id = part.slice(1)
    const arr = Array.isArray(root) ? root : []
    const i = arr.findIndex((x) => isObject(x) && x.id === id)
    // A list of ITEM_LISTS merges item by item only while every item has its id: an item that is not there is made with it (the
    // answer „mine” to a question about an item removed elsewhere), and there is nothing to take away from one that is not there.
    // Every other list (blocks of a day, of a template, of a series) is laid as it always was.
    const listed = listKey !== undefined && ITEM_LIST_KEYS.has(listKey)
    if (listed && i < 0 && value === undefined) return [...arr]
    // Its id taken away: an item left without its id would end the merge by items of the whole list (T970). With nothing else in it the
    // item goes; with other fields (written elsewhere) it stays as it is – they are never lost with the id (T1390). „Cofnij” of the
    // item's first edits takes it off as a whole item instead, after its other fields (`inverseEdit`).
    if (listed && i >= 0 && value === undefined && rest.length === 1 && rest[0] === 'id') {
      const item = arr[i] as Record<string, unknown>
      return Object.keys(item).every((k) => k === 'id') ? arr.filter((_, j) => j !== i) : [...arr]
    }
    const next = setAt(i >= 0 ? arr[i] : listed ? { id } : undefined, rest, value)
    const out = [...arr]
    if (next === undefined) {
      if (i >= 0) out.splice(i, 1)
    } else if (i >= 0) out[i] = next
    else out.push(next)
    return out
  }
  const obj = isObject(root) ? root : {}
  const next = setAt(obj[part], rest, value, part)
  const out: Record<string, unknown> = { ...obj }
  if (next === undefined) delete out[part]
  else out[part] = next
  return out
}

/**
 * The edit that turns `before` into `after` (the window's writes and the bar's variants): the fields that differ, each
 * with its value before (its base); a new record – every field; none after – the record removed.
 */
export function recordEdit(rel: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null): EditEntry | null {
  // A removal carries the record as you saw it: changed elsewhere since, it is a question, never removed quietly (A3-09).
  if (!after) return before ? { rel, remove: true, edits: [], base: before } : null
  const kind = classify(rel)?.kind ?? 'settings'
  const maps = LEAF_MAPS[kind]
  const entries = ENTRY_MAPS[kind]
  const general = (path: Path) => !entries?.has(path[0] ?? '')
  if (!before) return { rel, create: true, edits: [...Object.entries(after).filter(([k]) => general([k])).flatMap(([k, v]) => itemEdits(kind, [k], undefined, v) ?? leafEdits(maps, [k], undefined, v)), ...entryEdits(entries, {}, after)] }
  const edits = [...diffRecords(before, after).filter((c) => general(c.path)).flatMap((c) => itemEdits(kind, c.path, c.before, c.after) ?? leafEdits(maps, c.path, c.before, c.after)), ...entryEdits(entries, before, after)]
  return edits.length ? { rel, edits } : null
}

/**
 * Maps whose entries are written whole, one edit each (T1123): a day's `routineSteps` – a block's routine list (its routine, its
 * version and its steps go together: a question about one field alone could leave a version beside another version's list).
 * The first entry of a map the file does not have yet is the edit of that entry, never of the whole map – two computers keeping
 * the lists of two blocks meet in no question; an entry taken back goes whole (no empty `{}` left of it).
 */
export const ENTRY_MAPS: Partial<Record<FileKind, ReadonlySet<string>>> = { day: new Set(['routineSteps']) }

/** The edits of the entries of `ENTRY_MAPS` that differ between `before` and `after` – each entry whole (path `[map, id]`). */
function entryEdits(keys: ReadonlySet<string> | undefined, before: Record<string, unknown>, after: Record<string, unknown>): Array<{ path: Path; base: unknown; value: unknown }> {
  const out: Array<{ path: Path; base: unknown; value: unknown }> = []
  for (const key of keys ?? []) {
    const b = before[key]
    const a = after[key]
    const was = isObject(b) ? b : {}
    const now = isObject(a) ? a : {}
    for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) if (!deepEqual(was[id], now[id])) out.push({ path: [key, id], base: was[id], value: now[id] })
  }
  return out
}

/**
 * Maps of independent leaves by the kind of record (T788): the steps ticked off – `stepsDone` of a day (block → step →
 * true) and of a sprawa (step → true). Written leaf by leaf even where the map (or a block's part of it) is new, so the
 * first tick on two computers is two fields that both stay – never one whole map meeting the other's as a question.
 * A day's answers too (T6507): `asked` and `sessions` – „Zatwierdź” of the morning plan writes many at once, and the
 * same answers given on two devices apart (the first of the day on each) are the same fields with the same values, never a question.
 * rd.json's `general` too (T6831, D1130): its maps `features` and `modules` – the first function put away on one device and another one on the
 * other are two switches, never two whole maps to choose from.
 */
export const LEAF_MAPS: Partial<Record<FileKind, ReadonlySet<string>>> = { day: new Set(['stepsDone', 'asked', 'sessions']), request: new Set(['stepsDone']), settings: new Set(['general']) }

/**
 * Lists of records with ids written item by item and field by field (T944, D419): rd.json's `calendars` and `categoryGroups` (D510, T1310). The first item of a
 * list the file does not have yet (an old folder), a new item, and the first change of an item the file does not have
 * (the default calendar) are edits of their fields – the `id` first, so the item exists for the ones after it – never one edit of
 * the whole list or item. Two computers adding the first calendar, or changing two fields of one, so meet in no question.
 */
export const ITEM_LISTS: Partial<Record<FileKind, ReadonlySet<string>>> = { settings: new Set(['calendars', 'categoryGroups']) }
/** The keys of those lists (`setAt` knows only the key of the array it is in). */
const ITEM_LIST_KEYS: ReadonlySet<string> = new Set(Object.values(ITEM_LISTS).flatMap((keys) => [...keys]))
/**
 * Maps of records by id in rd.json (T973, D419): `categories`. The first write of an entry the file does not have yet (the
 * first calendar of a default category) is the edits of its fields – two computers writing the first different fields of one
 * entry meet in no question. The entry's removal stays one edit. (A day's `routineSteps` – `ENTRY_MAPS`: entries whole.)
 */
export const ITEM_MAPS: Partial<Record<FileKind, ReadonlySet<string>>> = { settings: new Set(['categories']) }

function itemEdits(kind: FileKind, path: Path, base: unknown, value: unknown): Array<{ path: Path; base: unknown; value: unknown }> | null {
  if (base !== undefined) return null
  const fields = (at: Path, item: Record<string, unknown>) =>
    Object.entries(item)
      .sort(([a], [b]) => (a === 'id' ? -1 : b === 'id' ? 1 : 0))
      .map(([k, v]) => ({ path: [...at, k], base: undefined, value: v }))
  if (ITEM_LISTS[kind]?.has(path[0] ?? '')) {
    if (path.length === 1 && isIdArray(value) && value.length) return value.flatMap((item) => fields([path[0]!, `#${item.id}`], item))
    if (path.length === 2 && path[1]!.startsWith('#') && isObject(value)) return fields(path, value)
  } else if (ITEM_MAPS[kind]?.has(path[0] ?? '') && isObject(value)) {
    // An entry: its fields; the whole map the file has no key for yet: each of its entries so (T993).
    if (path.length === 2 && Object.keys(value).length) return fields(path, value)
    if (path.length === 1 && Object.keys(value).length)
      return Object.entries(value).flatMap(([id, entry]) => (isObject(entry) && Object.keys(entry).length ? fields([path[0]!, id], entry) : [{ path: [path[0]!, id], base: undefined, value: entry }]))
  }
  return null
}

function leafEdits(maps: ReadonlySet<string> | undefined, path: Path, base: unknown, value: unknown): Array<{ path: Path; base: unknown; value: unknown }> {
  if (!maps?.has(path[0] ?? '')) return [{ path, base, value }]
  if (isObject(value) && !isObject(base)) return Object.entries(value).flatMap(([k, v]) => leafEdits(maps, [...path, k], undefined, v))
  if (isObject(base) && !isObject(value)) return Object.entries(base).flatMap(([k, v]) => leafEdits(maps, [...path, k], v, undefined))
  return [{ path, base, value }]
}

/**
 * The edit that takes an edit of the window or the bar back (T502, D400): each field to its value before, with its value
 * after as the base – a field changed since is a question, not overwritten; a file the edit created goes only while it is as
 * it made it (`made`; null – not taken). `now` – the file as it is.
 * An item of `ITEM_LISTS` the edit made (its `id` from none – the first edits of a default group or a new calendar, T1316) is taken off
 * as the whole item after its other fields, with the base `{ id }`: it goes only while nothing but its id is left – a field written in
 * it since (another computer renamed it) is a question about the item, never lost with it (T1390).
 */
export function inverseEdit(e: EditEntry, now: Record<string, unknown> | null, made: Record<string, unknown> | null): EditEntry | null {
  if (e.create) return now && sameContentAs(now, made) ? { rel: e.rel, remove: true, edits: [], base: made } : null
  const lists = ITEM_LISTS[classify(e.rel)?.kind ?? 'settings']
  const madeItem = (x: EditEntry['edits'][number]) => x.path.length === 3 && lists?.has(x.path[0]!) === true && x.path[1]!.startsWith('#') && x.path[2] === 'id' && x.base === undefined && x.value !== undefined
  const fields = e.edits.filter((x) => !madeItem(x)).map((x) => ({ path: x.path, base: x.value, value: x.base }))
  const items = e.edits.filter(madeItem).map((x) => ({ path: x.path.slice(0, 2), base: { id: x.value }, value: undefined }))
  return { rel: e.rel, edits: [...fields, ...items] }
}

/**
 * Whether the file `now` still stands as the edit `e` left it: a file it created – with the same content as `made`; else
 * every field it set holds the value it set. A later change of any of them (here or on another computer) ends it.
 */
export function editStands(e: EditEntry, now: Record<string, unknown> | null, made: Record<string, unknown> | null): boolean {
  if (!now) return false
  if (e.create) return sameContentAs(now, made)
  return e.edits.every((x) => deepEqual(valueAt(now, x.path), x.value))
}
