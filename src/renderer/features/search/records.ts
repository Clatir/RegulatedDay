/**
 * What the global search (Ctrl K, D387, T652) can find, as plain records: the screens, the settings' sections and the
 * commands are a static list; blocks of the days come from the main process (`searchDays`), the rest from the data the
 * window already has – templates (name and blocks), „Sprawy” (a task by its title, a request by its person; the note –
 * every list, „Zrobione” of any day too, D402), routines (name, steps) and categories. The matching itself is
 * `shared/search.ts`.
 */
import type { SearchBlock } from '@shared/api'
import { blockName, type Names } from '@shared/blockName'
import { plDate, WEEKDAY_NAMES } from '@shared/format'
import { compareAllDay, rangeText, type AllDayEvent } from '@shared/model/allDay'
import { templateVersionOn, type Template } from '@shared/model/plan'
import { groupOfCategory } from '@shared/model/categoryTree'
import { personName, type RdFile } from '@shared/model/rd'
import { CASE_LIST_NAMES, CASE_LISTS, PRIORITY_NAMES, type RequestRecord } from '@shared/model/requests'
import { isDone, listOf } from '@shared/engine/cases'
import { shortDay } from '@shared/quickDates'
import { ownSteps } from '@shared/model/routineSteps'
import type { Routine } from '@shared/model/routines'
import { currentSeries, seriesVersionOn, type SeriesPlan } from '@shared/model/series'
import { occurrenceBlock } from '@shared/engine/series'
import { seriesText } from '@shared/seriesText'
import { settingsOn } from '@shared/model/settings'
import { textWithSteps } from '@shared/model/steps'
import type { SearchRecord } from '@shared/search'
import { addDays, weekday } from '@shared/time/zone'
import { pageShown } from '../../store/features'
import { PAGES, type Page } from '../../store/ui'
import { glossaryRecords } from '../help/glossary'
import { SECTION_KEYS, settingRecords } from '../settings/settingsIndex'
import { SETTINGS_SECTIONS } from '../settings/settingsLayout'

/** The id of a category of the tree (D510) among the records of kind 'category' – the subcategories keep their own ids, a variant has its subcategory as `parent`. */
export const GROUP_PICK = 'group:'

/** The commands (D387: they only navigate, nothing is moved): „nowe” finds both „Nowy …” (the spec's example). */
export const COMMANDS: SearchRecord[] = [
  { kind: 'command', id: 'newBlock', title: 'Nowy blok', hint: 'Ctrl+N w „Dziś”', keys: 'nowe' },
  { kind: 'command', id: 'newRequest', title: 'Nowa prośba', hint: 'w „Sprawach”', keys: 'nowe' },
  { kind: 'command', id: 'newTask', title: 'Nowe zadanie', hint: 'Ctrl+N w „Sprawach”', keys: 'nowe' },
  { kind: 'command', id: 'tomorrow', title: 'Jutro', hint: 'plan na jutro' },
  { kind: 'command', id: 'yesterday', title: 'Wczoraj', hint: 'plan wczorajszego dnia' },
  { kind: 'command', id: 'ritual', title: 'Rytuał', hint: 'rytuał dzisiejszego dnia', keys: 'wieczór podsumowanie' },
  { kind: 'command', id: 'concepts', title: 'Jak to działa', hint: 'pule, rezerwa, granica, nuty…', keys: 'pojęcia słowniczek pomoc' },
  { kind: 'command', id: 'shortcuts', title: 'Skróty klawiszowe', hint: 'F1', keys: 'klawisze lista pomoc' },
  { kind: 'command', id: 'costScale', title: 'Przelicz koszty ×N', hint: 'w ustawieniach · Kategorie', keys: 'mnożnik skala pomnóż kosztów' },
  { kind: 'command', id: 'costWizard', title: 'Konfigurator kosztów', hint: 'w ustawieniach · Kategorie', keys: 'koszty wzorce skala suwaki wywiad wznów szkic' }
]

/** The commands of the palette: on the phone (P-39, T4466; T4258) no „Skróty klawiszowe” and no key in a hint („Ctrl+N w „Dziś”” → „w „Dziś””). */
export function commandsOf(phone: boolean): SearchRecord[] {
  if (!phone) return [...COMMANDS] // a copy: `searchRecords` pushes the other records after it
  return COMMANDS.filter((c) => c.id !== 'shortcuts').map((c) => (c.hint?.startsWith('Ctrl+N ') ? { ...c, hint: c.hint.slice('Ctrl+N '.length) } : c))
}

/** The command „Przelicz koszty ×N” (D566): it opens the settings with its window (`CategoriesSection` takes the pick). */
export const COST_SCALE_COMMAND = 'costScale'

/** The command „Konfigurator kosztów” (D733): the settings with the configurator open – a draft is resumed, else a new run starts (`CategoriesSection` takes the pick). */
export const COST_WIZARD_COMMAND = 'costWizard'

/** The sections of the settings by the test id of their box (the screen scrolls to it; the layout of the page is the source, UX14); words only searched. */
export const SETTING_SECTIONS: Array<{ id: string; title: string; keys?: string }> = SETTINGS_SECTIONS.map((s) => ({ id: s.id, title: s.title, ...(SECTION_KEYS[s.id] ? { keys: SECTION_KEYS[s.id] } : {}) }))

export interface RecordsInput {
  today: string
  rd: RdFile
  templates: readonly Template[]
  requests: readonly RequestRecord[]
  routines: readonly Routine[]
  /** The series with their last days (D381, `seriesPlans`) – each found once, by its name and rule; its occurrences are not blocks of the days here. */
  series: readonly SeriesPlan[]
  /** The all-day events (D405): found by title and note, shown with their dates. */
  allDay?: readonly AllDayEvent[]
  /** The blocks of the days (`searchDays`); none while they are read. */
  blocks: readonly SearchBlock[]
  /** The names of the screens and the keys shown beside them (the menu's own). */
  pageLabel: Record<Page, string>
  pageKeys: (page: Page) => string | null
  /** The phone (TEL5): no list of shortcuts and no sections of a computer among the settings. */
  phone?: boolean
}

/** „dziś · 10.11.2026 · wtorek” – the day of a block. */
export const dayHint = (date: string, today: string): string => `${date === today ? 'dziś · ' : ''}${plDate(date)} · ${WEEKDAY_NAMES[weekday(date) - 1]}`

export function searchRecords(i: RecordsInput): SearchRecord[] {
  const out: SearchRecord[] = commandsOf(i.phone === true)
  // A function put away (D1130): its screen and its records are not found – its field of the settings is, so it can be found and brought back.
  const on = i.rd.general.features
  for (const p of PAGES) if (pageShown(p, on)) out.push({ kind: 'screen', id: p, title: i.pageLabel[p], ...(i.pageKeys(p) ? { hint: i.pageKeys(p)! } : {}) })
  // The sections of the settings and their fields by the labels (UX14): Enter scrolls to the field.
  out.push(...settingRecords(true, i.phone === true, on))
  // The concepts of „Jak to działa” (UX15, E3): Enter opens the window at the concept.
  out.push(...glossaryRecords(on))
  // The tree of „Kategorie” (D510): categories, subcategories (the category in the hint) and variants – Enter opens it in the settings.
  const groupName = new Map(i.rd.categoryGroups.map((g) => [g.id, g.name]))
  for (const g of i.rd.categoryGroups) out.push({ kind: 'category', id: `${GROUP_PICK}${g.id}`, title: g.name, hint: g.archived ? 'kategoria w archiwum' : 'kategoria w ustawieniach' })
  for (const [id, meta] of Object.entries(i.rd.categories)) {
    const where = groupName.get(groupOfCategory(i.rd, id, { archived: true })) ?? 'Inne'
    out.push({ kind: 'category', id, title: meta.name, hint: meta.archived ? `podkategoria w archiwum · ${where}` : `podkategoria · ${where}` })
  }
  // The settings in force from tomorrow: the variants here, the names of the template blocks below. A variant whose subcategory has no name
  // in rd.json: never its id – the subcategory is what is missing (D510, T1426).
  const tomorrow = settingsOn(i.rd.settings, addDays(i.today, 1))
  for (const [id, r] of Object.entries(tomorrow.categories)) {
    const parent = i.rd.categories[id]?.name ?? 'podkategoria usunięta'
    for (const v of r.variants) out.push({ kind: 'category', id: v.id, parent: id, title: v.name, hint: `${v.archived ? 'wariant w archiwum' : 'wariant'} · ${parent}` })
  }

  // A template block is named as the template's editor shows it (the version in force from tomorrow).
  const names: Names = { rd: i.rd, settings: tomorrow, routines: i.routines, requests: i.requests }
  for (const t of [...i.templates].sort((a, b) => a.name.localeCompare(b.name, 'pl'))) {
    const hint = t.archived ? 'w archiwum' : undefined
    out.push({ kind: 'template', id: t.id, title: t.name, ...(hint ? { hint } : {}) })
    // D1119: a block taken out from a date by then is none of the template's any more; one put in from a later date is.
    for (const b of (templateVersionOn(t, addDays(i.today, 1))?.blocks ?? []).filter((x) => x.until == null || x.until > addDays(i.today, 1))) {
      out.push({ kind: 'templateBlock', id: b.id, parent: t.id, title: blockName(b, names), text: textWithSteps(b.note, ownSteps(b, i.routines, !on.routines)), hint: `szablon: ${t.name}` })
    }
  }

  // A series is one record (D401, `currentSeries` – one per root).
  const lastOf = new Map(i.series.map((p) => [p.series.id, p.last]))
  for (const s of currentSeries(i.series.map((p) => p.series), i.today)) {
    const v = seriesVersionOn(s, i.today) ?? s.versions[0]!
    // Ended by its date or its count (`SeriesPlan.last`), as the list of „Szablony” says it.
    const last = lastOf.get(s.id) ?? s.until
    const ended = last != null && last < i.today
    out.push({ kind: 'series', id: s.id, title: blockName(occurrenceBlock(s, v.block, i.today), names), text: textWithSteps(seriesText(s, i.today), ownSteps(v.block, i.routines, !on.routines)), hint: ended ? 'seria zakończona' : 'seria' })
  }

  // „Sprawy” (D383, SNT6): in the order of the lists, the newest first; the hint says what it is and where it lies. The
  // module of requests off: no request – the page would not show it (T763); the tasks stay.
  const shown = i.rd.general.modules.requests ? i.requests : i.requests.filter((r) => r.kind === 'task')
  const lists = shown.map((r) => ({ r, list: listOf(r, i.today) }))
  for (const { r, list } of lists.sort((a, b) => CASE_LISTS.indexOf(a.list) - CASE_LISTS.indexOf(b.list) || b.r.createdAt - a.r.createdAt)) {
    const title = r.kind === 'task' ? r.title || 'zadanie' : personName(i.rd, r.person)
    // Its due date (D409), as long as it is not done – the badge's rule.
    const due = r.dueDate && !isDone(r) ? ` · termin ${shortDay(r.dueDate, i.today)}` : ''
    // Its priority (D450) as long as it is not done, in lower case: „· ważne i pilne”.
    const priority = r.priority && !isDone(r) ? ` · ${PRIORITY_NAMES[r.priority].name.toLowerCase()}` : ''
    out.push({ kind: 'request', id: r.id, title, text: textWithSteps(r.note, r.steps), hint: `${r.kind === 'task' ? 'zadanie' : 'prośba'} · ${CASE_LIST_NAMES[list]}${r.state === 'dropped' ? ' · porzucone' : ''}${due}${priority}` })
  }
  for (const r of on.routines ? [...i.routines].sort((a, b) => a.name.localeCompare(b.name, 'pl')) : []) {
    out.push({ kind: 'routine', id: r.id, title: r.name, text: [...r.normal, ...r.worse].map((s) => s.name).filter(Boolean).join(' · '), ...(r.archived ? { hint: 'w archiwum' } : {}) })
  }
  // „Wydarzenie”: its dates are the hint („18–20.11”); Enter opens its card in „Tydzień” (D405).
  for (const e of [...(i.allDay ?? [])].sort(compareAllDay)) out.push({ kind: 'allDay', id: e.id, title: e.title, text: e.note, hint: rangeText(e) })
  for (const b of i.blocks) out.push({ kind: 'block', id: b.id, date: b.date, title: b.title, text: textWithSteps(b.note, b.steps), hint: dayHint(b.date, i.today) })
  return out
}
