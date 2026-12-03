/**
 * The list a sprawa was on before the phone's „zrobione” (D886, T4616): the phone remembers it in its own storage (nothing in the data folder – the
 * record keeps only „done”), so the box unchecked in „Zrobione” takes the sprawa back to that list. Done before the phone knew (on the computer) or the
 * storage gone: „Dziś” (D878). Never a computer's habit – only the phone's boxes and buttons write it.
 */
import { isCaseList, type CaseList } from '@shared/model/requests'

const KEY = 'rd.caseDoneFrom'
/** The memory keeps the newest of this many sprawy; older ones fall back to „Dziś”. */
export const DONE_FROM_MAX = 300

function read(): Record<string, CaseList> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, CaseList] => isCaseList(e[1]) && e[1] !== 'done'))
  } catch {
    return {}
  }
}

/** The sprawa `id` leaves `list` for „Zrobione”. */
export function rememberDoneFrom(id: string, list: CaseList): void {
  if (list === 'done') return
  try {
    const all = read()
    delete all[id]
    const kept = Object.entries({ ...all, [id]: list }).slice(-DONE_FROM_MAX)
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(kept)))
  } catch {
    // No storage: the box unchecked takes the sprawa to „Dziś”.
  }
}

/**
 * The list to take the sprawa `id` back to from „Zrobione” (D886): its remembered one, „Dziś” when none. Not let go here – a move that is asked about
 * first (`ask`) may not happen; the next „zrobione” writes over it, the oldest fall out of the memory.
 */
export function doneFromOf(id: string): CaseList {
  return read()[id] ?? 'today'
}
