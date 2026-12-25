/**
 * Fields and values of records in the interface's own words (spec „Historia i konflikty: widok pokazuje nazwy pól
 * i wartości tak jak w interfejsie, nigdy klucze, identyfikatory, UTC ani milisekundy”): the history's differences and
 * the questions of the queue use them.
 */
import { classify } from '@shared/data/paths'
import { countLabel, durationLabel, logicalClock, plDate, plDateTime } from '@shared/format'
import { ALL_DAY_COLOR_NAMES, type AllDayColor } from '@shared/model/allDay'
import { DEFAULT_CALENDAR_ID, DEFAULT_CALENDAR_NAME } from '@shared/model/calendars'
import { OTHER_GROUP } from '@shared/model/categoryTree'
import { FEATURE_INFO, type FeatureId } from '@shared/model/features'
import { fieldByKey, settingLabelOf, settingValueText, unitFieldAt } from '@shared/model/fields'
import { CASE_LIST_NAMES, isPriority, PRIORITY_NAMES, type CaseList } from '@shared/model/requests'
import { categoryName, MODULE_NAMES, personName, type ModuleId, type RdFile } from '@shared/model/rd'
import { DAY_TYPE_NAMES, type DayTypeId } from '@shared/model/settings'
import { onDaysText, SPECIAL_DAYS_TEXT } from '@shared/seriesText'

export interface TextNames {
  rd: RdFile
  /** A block's name by its id on a day (or in a template). */
  blockName?: (id: string) => string | null
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

const BLOCK_FIELDS: Record<string, string> = {
  categoryId: 'kategoria',
  variantId: 'wariant',
  startMin: 'początek',
  anchor: 'po bloku',
  durationMin: 'długość',
  fixed: 'rodzaj',
  background: 'miejsce',
  // Fields this version no longer reads (D467) but an older version on another computer still writes: a question about
  // its change says them by name.
  tag: 'oznaczenie',
  waitUntilMin: 'czeka do',
  note: 'notatka',
  name: 'nazwa',
  recorder: 'komputer nagrywający',
  moves: 'licznik przeniesień',
  requests: 'prośby',
  routine: 'rutyna',
  chosenRoutineCosts: 'koszt wybranej rutyny',
  steps: 'kroki',
  movedFrom: 'przeniesiony z',
  byVariant: 'zmieniony wariantem',
  byType: 'miejsce ze zmiany typu',
  // D511: a template's session.
  session: 'sesja (według czasu, dni)',
  // D1119: a template's block kept for good from a date.
  placeFrom: 'godzina od daty',
  since: 'w szablonie od',
  until: 'odwołany w szablonie od'
}

const REQUEST_FIELDS: Record<string, string> = { person: 'osoba', estimateMin: 'szacunek', note: 'notatka', state: 'stan', day: 'dzień', block: 'blok', title: 'tytuł', kind: 'rodzaj', categoryId: 'kategoria', list: 'lista', listDay: 'dzień na liście „Dziś”', doneAt: 'zrobione', dueDate: 'termin', doDate: 'wykonać', listSetDay: 'dzień przeniesienia na listę', priority: 'priorytet', steps: 'kroki', stepsDone: 'odhaczone kroki' }
const ROUTINE_FIELDS: Record<string, string> = { name: 'nazwa', normal: 'kroki (zwykła)', worse: 'kroki (na gorsze dni)', archived: 'archiwum' }
const SERIES_FIELDS: Record<string, string> = { start: 'pierwszy dzień', until: 'koniec (dzień)', count: 'koniec (liczba razy)', archived: 'usunięta z listy', root: 'seria' }
/** The kinds of a series' rule (D381) as the panel of a block says them. */
const RULE_KINDS: Record<string, string> = { daily: 'codziennie', workdays: 'w dni robocze', weekly: 'co tydzień lub co kilka tygodni', monthDay: 'wybranego dnia miesiąca', monthWeekday: 'wybranego dnia tygodnia miesiąca' }
const RULE_FIELDS: Record<string, string> = { kind: 'reguła', every: 'reguła: co ile tygodni', days: 'reguła: dni tygodnia', anchor: 'reguła: tydzień początkowy', day: 'reguła: dzień miesiąca', nth: 'reguła: który z kolei', weekday: 'reguła: dzień tygodnia' }
const ALL_DAY_FIELDS: Record<string, string> = { title: 'tytuł', startDate: 'od', endDate: 'do', color: 'kolor', note: 'notatka', free: 'to wolne', calendarId: 'kalendarz' }
/** An attachment's fields (D410): its name, the file or the link, whose it is, its removal. */
const ATTACHMENT_FIELDS: Record<string, string> = { kind: 'rodzaj', name: 'nazwa', file: 'plik', link: 'link', owner: 'do czego należy', addedAt: 'dodany', removedAt: 'usunięcie' }
const STATES: Record<string, string> = { queued: 'w kolejce', planned: 'w planie', done: 'zrobiona', dropped: 'porzucona' }

/** A value as shown: minutes and times as the fields show them, ids as names, objects briefly. */
export function valueText(key: string | undefined, v: unknown, n: TextNames, path?: readonly string[]): string {
  if (v === undefined || v === null || v === '') return '—'
  if (typeof v === 'boolean') {
    if (key === 'fixed') return v ? 'stały' : 'elastyczny'
    if (key === 'background') return v ? 'w tle' : 'pierwszy plan'
    return v ? 'tak' : 'nie'
  }
  if (typeof v === 'number') {
    if (key === 'startMin' || key === 'waitUntilMin' || key === 'wakeMin' || key === 'maxMin' || key === 'bedtimeMin') return logicalClock(v)
    if (key && /Min$/.test(key)) return durationLabel(v)
    if (key === 'savedAt' || key === 'createdAt' || key === 'at' || key === 'addedAt' || key === 'removedAt' || key === 'doneAt') return plDateTime(v)
    // A setting's whole number with its unit, as its field and „Zaplanowane zmiany” show it („20 %”, „3 /h”, „1 dzień”; T2934, T2938) –
    // the field by the whole path when it is known, else by its name.
    const field = path ? unitFieldAt(path) : key ? fieldByKey(key) : undefined
    if (field?.kind === 'integer' && field.unit) return settingValueText(field, v)
    return String(v)
  }
  if (typeof v === 'string') {
    if (key === 'categoryId') return categoryName(n.rd, v)
    if (key === 'person') return personName(n.rd, v)
    // A calendar by its name (D419): the category's `calendar`, an all-day event's `calendarId`; one the file no longer has is said so.
    if (key === 'calendar' || key === 'calendarId') return n.rd.calendars.find((c) => c.id === v)?.name ?? (v === DEFAULT_CALENDAR_ID ? DEFAULT_CALENDAR_NAME : 'kalendarz usunięty')
    // The category of the tree a subcategory is in (D510): by its name; one the file does not know is „Inne” (where the subcategory is).
    if (key === 'group') return (n.rd.categoryGroups.find((g) => g.id === v) ?? n.rd.categoryGroups.find((g) => g.id === OTHER_GROUP))?.name ?? 'Inne'
    if (key === 'dayType') return DAY_TYPE_NAMES[v as DayTypeId] ?? v
    if (key === 'color' && Object.hasOwn(ALL_DAY_COLOR_NAMES, v)) return ALL_DAY_COLOR_NAMES[v as AllDayColor]
    if (key === 'state') return STATES[v] ?? v
    if (key === 'kind' && (v === 'file' || v === 'link')) return v === 'file' ? 'plik' : 'link'
    // „Sprawy” (D383): the list by its name, the kind as a task or a request.
    if (key === 'list') return CASE_LIST_NAMES[v as CaseList] ?? v
    if (key === 'priority' && isPriority(v)) return PRIORITY_NAMES[v].name
    if (key === 'kind' && (v === 'task' || v === 'request')) return v === 'task' ? 'zadanie' : 'prośba'
    if (key === 'special') return SPECIAL_DAYS_TEXT[v as keyof typeof SPECIAL_DAYS_TEXT] ?? v
    if (key === 'kind' && RULE_KINDS[v]) return RULE_KINDS[v]!
    if (key === 'tag') return v === 'secondShift' ? 'druga zmiana' : v === 'weeklyAnalysis' ? 'analiza tygodniowa' : v
    if (key === 'anchor' || key === 'block') return n.blockName?.(v) ?? 'inny blok'
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return plDate(v)
    if (key === 'variantId' || key === 'routine' || key === 'recorder' || key === 'id') return 'wybrany'
    return v.length > 80 ? `${v.slice(0, 80)}…` : v
  }
  if (Array.isArray(v)) {
    if (!v.length) return 'brak'
    if (key === 'days' && v.every((x) => typeof x === 'number')) return onDaysText(v as number[])
    // Blocks of a day or a template: by their names – a count says nothing of which one changed (A6-20).
    if (v.every((x) => isPlain(x) && typeof x.categoryId === 'string')) {
      const names = v.slice(0, 3).map((x) => valueText(key, x, n))
      return v.length > 3 ? `${names.join(', ')} i ${countLabel(v.length - 3, 'inny', 'inne', 'innych')}` : names.join(', ')
    }
    return countLabel(v.length, 'pozycja', 'pozycje', 'pozycji')
  }
  if (isPlain(v)) {
    if (typeof v.categoryId === 'string') {
      const start = typeof v.startMin === 'number' ? ` ${logicalClock(v.startMin)}` : ''
      const dur = typeof v.durationMin === 'number' ? `, ${durationLabel(v.durationMin)}` : ''
      // A block with its own name (a class imported from the PDF of „zjazdy”, D357) by that name, as the plan shows it.
      const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim() : categoryName(n.rd, v.categoryId)
      return `${name}${start}${dur}`
    }
    // An attachment's parts (D410): the file by its name, the link by its title or domain, the owner by its kind.
    if (key === 'file' && typeof v.fileName === 'string') return v.fileName
    if (key === 'link') return typeof v.title === 'string' && v.title ? v.title : typeof v.domain === 'string' && v.domain ? v.domain : 'link'
    if (key === 'owner') return v.scope === 'day' ? 'blok dnia' : v.scope === 'template' ? 'blok szablonu' : v.scope === 'series' ? 'seria' : 'inny'
    if (typeof v.name === 'string') return v.name
    return 'zmienione ustawienia'
  }
  return String(v)
}

/** A field of a record (its path) as the interface names it. */
export function fieldText(rel: string, path: readonly string[], n: TextNames, values: readonly unknown[] = []): string {
  const c = classify(rel)
  const kind = c?.kind
  const [a, b, ...rest] = path
  const blockPart = (id: string | undefined, field: string | undefined) => {
    const name = id ? (n.blockName?.(id.replace(/^#/, '')) ?? 'blok') : 'blok'
    return field ? `${name}: ${BLOCK_FIELDS[field] ?? 'inne pole'}` : name
  }
  if (kind === 'day') {
    if (a === 'blocks') return blockPart(b, rest[0])
    if (a === 'dayType') return 'typ dnia'
    if (a === 'wakeMin') return 'pobudka dnia'
    if (a === 'cancelled') return b ? `${blockPart(b, undefined)}: odwołany` : 'odwołane bloki'
    if (a === 'movedTo') return b ? `${blockPart(b, undefined)}: przeniesiony na` : 'przeniesione bloki'
    if (a === 'sessions') return 'odpowiedzi o sesje'
    if (a === 'asked') return 'pytania tego dnia'
    if (a === 'classImport') return 'import zjazdów'
    if (a === 'stepsDone') return b ? `${blockPart(b, undefined)}: odhaczone kroki` : 'odhaczone kroki'
    if (a === 'routineSteps') return b ? `${blockPart(b, undefined)}: kroki rutyny` : 'kroki rutyn'
    if (a === 'seriesOff') return b ? `${blockPart(b, undefined)}: odwołany przez zmianę serii` : 'odwołane przez zmianę serii'
    return 'inne pole dnia'
  }
  if (kind === 'template') {
    if (a === 'name') return 'nazwa szablonu'
    if (a === 'weekdays') return 'dni tygodnia'
    if (a === 'dayType') return 'typ dnia'
    if (a === 'archived') return 'archiwum'
    if (a === 'sessionsMoved') return 'przeniesienie sesji z Ustawień'
    if (a === 'versions') return b ? `wersja od ${plDate(b)}${rest[0] === 'blocks' ? `: ${blockPart(rest[1], rest[2])}` : rest[0] === 'budgetMin' ? ': budżet' : rest[0] === 'maxMin' ? ': maksimum' : ''}` : 'wersje'
    return 'inne pole szablonu'
  }
  if (kind === 'series') {
    if (a === 'versions') {
      if (!b) return 'wersje'
      const part = rest[0] === 'block' ? `: blok${rest[1] ? ` – ${BLOCK_FIELDS[rest[1]] ?? 'inne pole'}` : ''}` : rest[0] === 'rule' ? `: ${RULE_FIELDS[rest[1] ?? ''] ?? 'reguła'}` : rest[0] === 'special' ? ': w dni szczególne' : ''
      return `wersja od ${plDate(b)}${part}`
    }
    return SERIES_FIELDS[a ?? ''] ?? 'inne pole serii'
  }
  if (kind === 'request') return REQUEST_FIELDS[a ?? ''] ?? 'inne pole sprawy'
  if (kind === 'routine') return ROUTINE_FIELDS[a ?? ''] ?? 'inne pole rutyny'
  if (kind === 'allDay') return ALL_DAY_FIELDS[a ?? ''] ?? 'inne pole wydarzenia'
  if (kind === 'attachment') return a === 'link' && b === 'title' ? 'tytuł linku' : a === 'link' && b === 'iconDataUrl' ? 'ikona linku' : (ATTACHMENT_FIELDS[a ?? ''] ?? 'inne pole załącznika')
  if (kind === 'schedule') return a === 'name' ? 'nazwa' : a === 'weekday' ? 'dzień tygodnia' : a === 'startMin' ? 'godzina' : a === 'durationMin' ? 'długość' : a === 'from' ? 'od' : a === 'to' ? 'do' : 'inne pole wykładu'
  if (kind === 'settings') {
    if (a === 'people') return b ? `osoba ${n.rd.people.find((p) => `#${p.id}` === b)?.name ?? ''}`.trim() : 'osoby'
    // D510: what the code calls a category is a subcategory of the tree; its `group` – the category (group) it is in.
    if (a === 'categories') return b ? `podkategoria ${categoryName(n.rd, b)}${rest[0] === 'name' ? ': nazwa' : rest[0] === 'color' ? ': kolor' : rest[0] === 'archived' ? ': archiwum' : rest[0] === 'calendar' ? ': kalendarz' : rest[0] === 'group' ? ': kategoria' : ''}` : 'podkategorie'
    // The categories of the tree (D510): the list by item and field (`ITEM_LISTS`), the name from the settings as they are now.
    if (a === 'categoryGroups') {
      if (!b) return 'kategorie'
      const group = n.rd.categoryGroups.find((g) => `#${g.id}` === b)
      return `${group ? `kategoria ${group.name}` : 'kategoria'}${rest[0] === 'name' ? ': nazwa' : rest[0] === 'order' ? ': kolejność' : rest[0] === 'archived' ? ': archiwum' : ''}`
    }
    // The calendars (D419): the list by item and field (the queue writes them so, `ITEM_LISTS`), the name from the settings as they are now.
    if (a === 'calendars') {
      if (!b) return 'kalendarze'
      const cal = n.rd.calendars.find((c) => `#${c.id}` === b)
      // A calendar the settings no longer have is named by the name in the question (its values: yours, theirs, before, after).
      const named = cal?.name ?? (rest[0] === 'name' ? values.find((v): v is string => typeof v === 'string' && v !== '') : undefined)
      return `${named ? `kalendarz ${named}` : 'kalendarz'}${rest[0] === 'name' ? ': nazwa' : rest[0] === 'color' ? ': kolor' : rest[0] === 'order' ? ': kolejność' : ''}`
    }
    if (a === 'general') {
      // D1130: its values are „tak” / „nie”, so the field asks „używasz” – the list's own title („Czego nie używasz?”) would turn them round.
      if (b === 'features') return rest[0] ? `używasz: ${FEATURE_INFO[rest[0] as FeatureId]?.name ?? 'inna funkcja'}` : 'używane funkcje'
      if (b === 'modules') return rest[0] ? `moduł ${MODULE_NAMES[rest[0] as ModuleId] ?? ''}`.trim() : 'moduły'
      return settingLabelOf(b ?? '') ?? 'ustawienie'
    }
    if (a === 'settings') return 'zmiana ustawień'
    // The cost configurator (D730, T3501): its draft, scale and hint – each one thing, whatever part of it a merge met.
    if (a === 'costWizard') return `konfigurator kosztów${b === 'draft' ? ': szkic' : b === 'scale' ? ': skala' : b === 'hint' ? ': podpowiedź' : ''}`
    return 'inne ustawienie'
  }
  return 'pole'
}

/** The last key of a path that names a value (for valueText). */
export function keyOf(path: readonly string[]): string | undefined {
  for (let i = path.length - 1; i >= 0; i--) if (!path[i]!.startsWith('#')) return path[i]
  return undefined
}
