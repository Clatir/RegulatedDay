/**
 * The list a sprawa was on before the phone's „zrobione” (D886, T4616): the phone remembers it in its own storage (nothing in the data folder – the
 * record keeps only „done”), so the box unchecked in „Zrobione” takes the sprawa back to that list. Done before the phone knew (on the computer) or the
 * storage gone: „Dziś” (D878). Written by the box „zrobione” (the phone's, and a computer's since D1080) and by the phone's other ways to „Zrobione”; the computer's menu „Zrobione” and its lists do not remember.
 */
import { isCaseList, type CaseList } from '@shared/model/requests'

const KEY = 'rd.caseDoneFrom'
/** The memory keeps the newest of this many sprawy; older ones fall back to „Dziś”. */
export const DONE_FROM_MAX = 300
/**
 * How far the record's `doneAt` may be from the moment its list was remembered (T4620): further – the sprawa was done anew elsewhere (a computer)
 * after it left „Zrobione”, the memory is not of that done („Dziś”, D878).
 */
export const DONE_FROM_SLACK_MS = 10 * 60_000

/** A list remembered and when (`at` null – written by a version that kept no time: taken as it is). */
interface Remembered {
  list: CaseList
  at: number | null
}

function read(): Record<string, Remembered> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
    const out: Record<string, Remembered> = {}
    for (const [id, e] of Object.entries(v)) {
      if (isCaseList(e) && e !== 'done') out[id] = { list: e, at: null }
      else if (typeof e === 'object' && e !== null && isCaseList((e as { list?: unknown }).list) && (e as { list: CaseList }).list !== 'done') {
        const at = (e as { at?: unknown }).at
        out[id] = { list: (e as { list: CaseList }).list, at: typeof at === 'number' && Number.isFinite(at) ? at : null }
      }
    }
    return out
  } catch {
    return {}
  }
}

function write(all: Record<string, Remembered>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(all).slice(-DONE_FROM_MAX))))
  } catch {
    // No storage: the box unchecked takes the sprawa to „Dziś”.
  }
}

/** The sprawa `id` leaves `list` for „Zrobione”. */
export function rememberDoneFrom(id: string, list: CaseList): void {
  noteCaseMove([{ id, list }], 'done')
}

/**
 * The phone's move of sprawy to `to` (D886, T4619, T4620) – every path of the phone to and out of „Zrobione” (the box, „Zrobione” of the row and of the
 * menu, the move after the question of a rule not saved, the group's „Przywróć” and „Przenieś na listę”): to „Zrobione” – the list each came from is
 * remembered; out of it – the memory of each is let go (it was used, or the sprawa left another way).
 */
export function noteCaseMove(items: ReadonlyArray<{ id: string; list: CaseList }>, to: CaseList): void {
  const all = read()
  const at = Date.now()
  let changed = false
  for (const x of items) {
    if (to === 'done' && x.list !== 'done') {
      delete all[x.id]
      all[x.id] = { list: x.list, at }
      changed = true
    } else if (to !== 'done' && x.list === 'done' && x.id in all) {
      delete all[x.id]
      changed = true
    }
  }
  if (changed) write(all)
}

/**
 * `move` (a write of the move: `moveCase`, `moveCases`, `restoreCases`…) with the phone's memory kept (T4777): a move to „Zrobione” remembers the lists
 * first (the box shows the sprawa done at once); a move out of it lets them go only once the move is saved – a write the folder refused or that failed
 * would leave the sprawa in „Zrobione” without its list (a later „odznacz” would take it to „Dziś”); a sprawa a group move left out (`skipped`) keeps its own.
 */
export async function movedNoting<R extends { saved: boolean; skipped?: ReadonlyArray<{ id: string }> }>(items: ReadonlyArray<{ id: string; list: CaseList }>, to: CaseList, move: () => Promise<R>): Promise<R> {
  if (to === 'done') noteCaseMove(items, to)
  const r = await move()
  if (to !== 'done' && r.saved) {
    const left = new Set((r.skipped ?? []).map((x) => x.id))
    noteCaseMove(items.filter((x) => !left.has(x.id)), to)
  }
  return r
}

/**
 * The list to take the sprawa `id` back to from „Zrobione” (D886): its remembered one, „Dziś” when none – or when the record's `doneAt` is not the
 * done remembered (done anew elsewhere, T4620). Not let go here – a move that is asked about first (`ask`) may not happen; the move out of „Zrobione”
 * lets it go (`noteCaseMove`), the oldest fall out of the memory.
 */
export function doneFromOf(id: string, doneAt?: number | null): CaseList {
  const e = read()[id]
  if (!e) return 'today'
  if (doneAt != null && e.at != null && Math.abs(doneAt - e.at) > DONE_FROM_SLACK_MS) return 'today'
  return e.list
}
