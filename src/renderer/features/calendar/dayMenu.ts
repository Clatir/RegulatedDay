/**
 * The menu of a day (D528, D1118): one list of entries for every view – the right button on the days of the calendar, on the heading of a day in „Tydzień”,
 * „3 dni”, „Agenda” and „Dziś”, a hold on the phone and the „⋯” of „Dziś”. „Typ dnia” (a submenu with a ✓ for the type all the selected days have, „—” for
 * some, and „Typ z tygodnia”), „Pobudka” (a field with its Enter), „Pobudka z typu”, „Zastosuj szablon”, „Skopiuj na jutro”, „Skopiuj ten dzień do…”, „Zapisz jako
 * szablon…”, „Zapisz jako rutynę…”. An item no selected day fits is disabled with the reason under it; the copy and the saves are of one day; while a save runs
 * every one is („Zapisuję…” – an action asked then would be lost). Pure: the view gives what each day is (`MenuDay`) and the actions (`useDayMenu`).
 */
import { RANGES, DAY_TYPES, DAY_TYPE_NAMES, type DayTypeId } from '@shared/model/settings'
import { parseField } from '@shared/model/fields'
import { shortDay } from '@shared/quickDates'
import { triState } from '@shared/selection'
import type { Template } from '@shared/model/plan'
import { addDays } from '@shared/time/zone'
import type { MenuEntry } from '../../components/ContextMenu'
import { applyTemplateEntry } from '../templates/applyMenu'

/** What the menu needs of a day: the type it has (its own, else its weekday's), whether it is its own, its own wake (null – the type's). */
export interface MenuDay {
  type: DayTypeId
  own: boolean
  wake: number | null
}

export interface DayMenuActions {
  /** null – the weekday's own type. Today made already: the window with its proposals (as the button of the type in „Dziś”). */
  setType: (type: DayTypeId | null, dates: readonly string[]) => void
  setWake: (wakeMin: number | null, dates: readonly string[]) => void
  /** UX19 (P28): the template applied to the days (the screen runs the flow of „Zastosuj do…”). */
  applyTemplate: (template: Template, dates: readonly string[]) => void
  copyTomorrow: (date: string) => void
  copyTo: (date: string) => void
  saveAs: (kind: 'template' | 'routine', date: string) => void
  addTypeBlocks: (date: string) => void
}

export interface DayMenuLook {
  /** The test id of the entry `key` („type”, „type-wolne”, „copy-tomorrow”, …). */
  testId: (key: string) => string
  /** Today is made already: its type changes through the window with its proposals. */
  todayMade?: boolean
  /** Today changed its type in the day: „Dodaj bloki typu …” of that type. */
  addType?: DayTypeId | null
  /** „Rutyny” put away in „Czego nie używasz?” (D1130): no „Zapisz jako rutynę…”. */
  noRoutines?: boolean
}

export const BUSY_WHY = 'Zapisuję…'
export const TYPE_WHY = 'Typ zmienisz tylko dniom od jutra – dzisiejszy zmieniasz osobno (menu samego dzisiejszego dnia), minione mają typ z planu z rana'
export const TYPE_PAST_WHY = 'Dzień minął – ma typ z planu z rana'
export const WAKE_WHY = 'Pobudkę zmienisz tylko dniom od dziś'
export const ONE_DAY_WHY = 'Tylko dla jednego dnia'
export const TOMORROW_WHY = 'To jest jutro'
export const TODAY_TYPE_NOTE = 'Najpierw okno z propozycjami zmian w planie'

const calendarId = (key: string): string => `calendar-menu-${key}`

const check = (values: boolean[]): 'all' | 'some' | undefined => {
  const s = triState(values)
  return s === 'none' ? undefined : s
}

export function dayMenu(ids: readonly string[], days: ReadonlyMap<string, MenuDay>, today: string, busy: boolean, act: DayMenuActions, templates: readonly Template[] = [], look: DayMenuLook = { testId: calendarId }): MenuEntry[] {
  const of = (d: string): MenuDay => days.get(d) ?? { type: 'zwykly', own: false, wake: null }
  const id = look.testId
  const one = ids.length === 1 ? ids[0]! : null
  // Today alone changes its type too (D1118) – among other days it is left out, as before (its proposals are of one day).
  const typeWhy = busy ? BUSY_WHY : one === today || ids.some((d) => d > today) ? undefined : one != null ? TYPE_PAST_WHY : TYPE_WHY
  const wakeWhy = busy ? BUSY_WHY : ids.some((d) => d >= today) ? undefined : WAKE_WHY
  const oneWhy = busy ? BUSY_WHY : one == null ? ONE_DAY_WHY : undefined
  const tomorrow = addDays(today, 1)
  const changed = one === today && look.addType ? look.addType : null
  return [
    {
      label: 'Typ dnia',
      disabled: typeWhy,
      ...(one === today && look.todayMade ? { note: TODAY_TYPE_NOTE } : {}),
      testId: id('type'),
      submenu: [
        ...DAY_TYPES.map((t): MenuEntry => ({ label: DAY_TYPE_NAMES[t], check: check(ids.map((d) => of(d).type === t)), onPick: () => act.setType(t, ids), testId: id(`type-${t}`) })),
        { kind: 'separator' },
        { label: 'Typ z tygodnia', check: check(ids.map((d) => !of(d).own)), onPick: () => act.setType(null, ids), testId: id('type-default') }
      ]
    },
    ...(changed && !busy ? [{ label: `Dodaj bloki typu ${DAY_TYPE_NAMES[changed].toLowerCase()}…`, onPick: () => act.addTypeBlocks(today), testId: id('add-type') }] : []),
    { kind: 'separator' },
    {
      kind: 'field',
      label: 'Pobudka',
      placeholder: 'np. 7:30',
      disabled: wakeWhy,
      testId: id('wake'),
      onSubmit: (text) => {
        const r = parseField({ kind: 'time', range: RANGES.wakeMin, offAllowed: false }, text)
        if (!r.ok) return r.message
        act.setWake(r.value, ids)
      }
    },
    { label: 'Pobudka z typu', check: check(ids.map((d) => of(d).wake == null)), disabled: wakeWhy, onPick: () => act.setWake(null, ids), testId: id('wake-default') },
    { kind: 'separator' },
    applyTemplateEntry(templates, busy, (t) => act.applyTemplate(t, ids), id('apply')),
    { kind: 'separator' },
    { label: `Skopiuj na jutro (${shortDay(tomorrow, today)})`, disabled: oneWhy ?? (one === tomorrow ? TOMORROW_WHY : undefined), onPick: () => act.copyTomorrow(one!), testId: id('copy-tomorrow') },
    { label: 'Skopiuj ten dzień do…', disabled: oneWhy, onPick: () => act.copyTo(one!), testId: id('copy') },
    { kind: 'separator' },
    // N15 (D615): the whole plan of the day as a template's version from a date, or as a new routine.
    { label: 'Zapisz jako szablon…', disabled: oneWhy, onPick: () => act.saveAs('template', one!), testId: id('save-template') },
    ...(look.noRoutines ? [] : [{ label: 'Zapisz jako rutynę…', disabled: oneWhy, onPick: () => act.saveAs('routine', one!), testId: id('save-routine') }])
  ]
}
