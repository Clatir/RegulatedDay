/**
 * The palette's rows and moves without a DOM (Ctrl K): the groups of results as rows (a heading, five results, „jeszcze
 * N” for the rest), the arrow keys' wrap, what Enter does with a record, and the last chosen results of this computer.
 */
import { logicalDayOf } from '@shared/time/day'
import { addDays, isIsoDate } from '@shared/time/zone'
import { GROUP_SIZE, GROUPS, parseRecents, recordKey, rememberRecent, type GroupId, type SearchGroup, type SearchRecord } from '@shared/search'
import { showHelp } from '../../store/help'
import { navigate, openDay, openPick, openRitual, type Page } from '../../store/ui'

export type Row =
  | { type: 'head'; label: string }
  | { type: 'hit'; record: SearchRecord; title?: boolean }
  | { type: 'more'; group: GroupId; rest: number }

/** The rows of the groups: a group opened (`open`) shows all its results, else five and the count of the rest. */
export function rowsOf(groups: readonly SearchGroup[], open: ReadonlySet<GroupId>): Row[] {
  const rows: Row[] = []
  for (const g of groups) {
    rows.push({ type: 'head', label: g.label })
    const shown = open.has(g.id) ? g.hits : g.hits.slice(0, GROUP_SIZE)
    for (const h of shown) rows.push({ type: 'hit', record: h.record, title: h.title })
    if (shown.length < g.hits.length) rows.push({ type: 'more', group: g.id, rest: g.hits.length - shown.length })
  }
  return rows
}

/**
 * The results without the settings whose row says why nothing is changed („Pasek pulpitu” – już włączony, D1124): that row stands instead of the
 * plain one – the group's five and its „jeszcze N” count the rest.
 */
export function withoutReasoned(groups: readonly SearchGroup[], reasoned: readonly SearchRecord[]): SearchGroup[] {
  if (!reasoned.length) return [...groups]
  const gone = new Set(reasoned.map(recordKey))
  return groups.map((g) => ({ ...g, hits: g.hits.filter((h) => !gone.has(recordKey(h.record))) })).filter((g) => g.hits.length > 0)
}

/**
 * A setting changed from Ctrl K (D1124): `changes` – the rows that change it, on top under „Działania”; `leads` – the ways to the fields, among
 * „Ekrany i ustawienia” (one the whole words found already stays in its place). A change is where the selection starts, so „bufor 10” and Enter
 * changes – unless the whole words name something else (a block, a sprawa of that name): then that stays first.
 */
export function withChanges(rows: readonly Row[], changes: readonly SearchRecord[], leads: readonly SearchRecord[]): Row[] {
  if (!changes.length && !leads.length) return [...rows]
  const named = rows.some((r) => r.type === 'hit' && r.title === true && r.record.kind !== 'setting' && r.record.kind !== 'action')
  const hit = (record: SearchRecord): Row => ({ type: 'hit', record, title: !named })
  const shown = new Set(rows.flatMap((r) => (r.type === 'hit' ? [recordKey(r.record)] : [])))
  const out = [...rows]
  /** `added` at the start of the group `label`, else the group itself at `else_`. */
  const into = (label: string, added: readonly Row[], else_: number) => {
    if (!added.length) return
    const head = out.findIndex((r) => r.type === 'head' && r.label === label)
    if (head >= 0) out.splice(head + 1, 0, ...added)
    else out.splice(else_, 0, { type: 'head', label }, ...added)
  }
  into(groupLabel('action'), changes.map(hit), 0)
  // Behind the group of the changes (the first one, when there is one).
  const after = out.findIndex((r, i) => i > 0 && r.type === 'head')
  into(groupLabel('screen'), leads.filter((r) => !shown.has(recordKey(r))).map(hit), changes.length ? (after < 0 ? out.length : after) : 0)
  return out
}

const groupLabel = (id: GroupId): string => GROUPS.find((g) => g.id === id)!.label

/** Rows the keys can stop at (not the headings), as indexes into `rows`. */
export const selectable = (rows: readonly Row[]): number[] => rows.flatMap((r, i) => (r.type === 'head' ? [] : [i]))

/**
 * Where the selection starts (UX15.2): the first result whose title answers the query, though its group stands lower – a
 * phrase found only in the keys of a field above („twardy koniec” in „Powiadomienia Windows”) gives way to the concept of
 * that name; with no such result (or no query), the first row. The groups keep their order (spec „Wyszukiwarka Ctrl K”).
 */
export function firstStop(rows: readonly Row[], stops: readonly number[]): number {
  const at = stops.findIndex((i) => {
    const r = rows[i]
    return r?.type === 'hit' && r.title === true
  })
  return Math.max(at, 0)
}

/** The next place of the selection among `count` rows, wrapping round both ends; nothing to select: −1. */
export function stepIndex(at: number, count: number, delta: 1 | -1): number {
  if (count <= 0) return -1
  if (at < 0 || at >= count) return delta === 1 ? 0 : count - 1
  return (at + delta + count) % count
}

/** Today for the palette: the data view's logical day, else (no view yet) the one of this computer's clock – never an empty date. */
export const todayOf = (viewToday: string | null | undefined, now = Date.now()): string => (viewToday && isIsoDate(viewToday) ? viewToday : logicalDayOf(now))

/** What Enter (or a click) does with a record: opens its screen with the record picked there (T653) or runs the command. */
export function choose(r: SearchRecord, today: string): void {
  switch (r.kind) {
    case 'command':
      if (r.id === 'newBlock') openPick({ page: 'today', day: null }, { kind: 'command', id: 'newBlock' }, false)
      else if (r.id === 'newRequest') openPick({ page: 'requests' }, { kind: 'command', id: 'newRequest' })
      else if (r.id === 'newTask') openPick({ page: 'requests' }, { kind: 'command', id: 'newTask' })
      // The days count from a real today; without one these two do nothing (the palette gives it from the clock at least).
      else if (r.id === 'tomorrow' && isIsoDate(today)) openDay(addDays(today, 1), false)
      else if (r.id === 'yesterday' && isIsoDate(today)) openDay(addDays(today, -1), false)
      else if (r.id === 'ritual') openRitual()
      // The help windows (UX15): the palette is the only dialog open and closes in the same step, so no guard.
      else if (r.id === 'concepts') showHelp('concepts')
      else if (r.id === 'shortcuts') showHelp('shortcuts')
      // „Przelicz koszty ×N” (D566): the settings with its window open.
      else if (r.id === 'costScale') openPick({ page: 'settings' }, { kind: 'command', id: 'costScale' })
      // „Konfigurator kosztów” (D733): the settings with the configurator open (a draft is resumed).
      else if (r.id === 'costWizard') openPick({ page: 'settings' }, { kind: 'command', id: 'costWizard' })
      return
    case 'screen':
      navigate(r.id as Page)
      return
    case 'help':
      showHelp('concepts', r.id)
      return
    case 'setting':
      openPick({ page: 'settings' }, { kind: 'setting', id: r.id })
      return
    case 'category':
      // The tree of „Kategorie” (D510): a category (`group:` id), a subcategory, or a variant (its subcategory is the `parent`).
      openPick({ page: 'settings' }, { kind: 'category', id: r.id, ...(r.parent ? { parent: r.parent } : {}) })
      return
    case 'block':
      openPick({ page: 'today', day: r.date === today ? null : r.date! }, { kind: 'block', id: r.id, date: r.date! }, false)
      return
    case 'allDay':
      openPick({ page: 'week' }, { kind: 'allDay', id: r.id })
      return
    case 'template':
      openPick({ page: 'templates' }, { kind: 'template', id: r.id })
      return
    case 'templateBlock':
      openPick({ page: 'templates' }, { kind: 'templateBlock', id: r.id, parent: r.parent! })
      return
    case 'series':
      // The list of series is in „Szablony” (D381).
      openPick({ page: 'templates' }, { kind: 'series', id: r.id })
      return
    case 'request':
      openPick({ page: 'requests' }, { kind: 'request', id: r.id })
      return
    case 'routine':
      openPick({ page: 'routines' }, { kind: 'routine', id: r.id })
  }
}

const RECENT_KEY = 'rd.searchRecent'

/** The keys of the last chosen results of this computer (the window's own storage, T652); unreadable storage – none. */
export function loadRecents(): string[] {
  try {
    return parseRecents(localStorage.getItem(RECENT_KEY))
  } catch {
    return []
  }
}

/** Remembers a chosen result (a storage that cannot be written is no memory, never an error). */
export function saveRecent(r: SearchRecord): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(rememberRecent(loadRecents(), recordKey(r))))
  } catch {
    // No storage: nothing is remembered.
  }
}

/** The records of the last chosen keys that still exist (a record gone is left out, the order is kept). */
export function recentRecords(keys: readonly string[], records: readonly SearchRecord[]): SearchRecord[] {
  const by = new Map(records.map((r) => [recordKey(r), r]))
  return keys.flatMap((k) => {
    const r = by.get(k)
    return r ? [r] : []
  })
}
