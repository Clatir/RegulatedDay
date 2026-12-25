/**
 * A request straight from a field „Do Skrzynki” (D1122): „Ola: sprawdzić umowę 10m @jutro” – a title that begins with the name of a known
 * person and a colon – is a request of that person, the rest its note with the words of the quick capture (no subcategory: a request has
 * none). Only a known person: „Uwaga: …”, „10:30 …” and a web address stay tasks. `asRequest` – the field was opened as a request („+ Prośba
 * do kolejki”) or „bez osoby” was chosen: a title without a name is then a request without a person. One reading for the line under the field
 * (`quickEntryPreview`) and for the save (`hub.quickAdd`), pure and light.
 */
import type { RdFile } from './model/rd'
import { TITLE_MAX } from './model/requests'
import { parseQuickWords, plain, type QuickCategory, type QuickWords } from './quickDates'

export interface QuickPerson {
  id: string
  name: string
}

/** The people a title may name and whether it is read for them at all (the module „Prośby”). */
export interface QuickPeople {
  on: boolean
  people: readonly QuickPerson[]
}

export const NO_QUICK_PEOPLE: QuickPeople = { on: false, people: [] }

/** „bez osoby” – a request without one, on its chip, under the field and after the save. */
export const NO_PERSON_NAME = 'bez osoby'

/** The people of `rd` not archived, in the order of the settings. */
export function quickPeopleOf(rd: RdFile | null): QuickPeople {
  if (!rd) return NO_QUICK_PEOPLE
  return { on: rd.general.modules.requests, people: rd.people.filter((p) => !p.archived).map(({ id, name }) => ({ id, name })) }
}

/**
 * The person a title begins with („ola:”, „Lucja:” for „Łucja” too) and what follows the colon; null – no known person. The longest name wins (one may
 * hold a colon itself), then the one written exactly so: „Łukasz” and „Lukasz” are two people.
 */
export function splitPerson(text: string, people: readonly QuickPerson[]): { person: QuickPerson; rest: string } | null {
  for (let at = text.lastIndexOf(':'); at > 0; at = text.lastIndexOf(':', at - 1)) {
    const name = text.slice(0, at).trim()
    const person = name ? (people.find((p) => p.name.trim() === name) ?? people.find((p) => plain(p.name.trim()) === plain(name))) : undefined
    if (person) return { person, rest: text.slice(at + 1).trimStart() }
  }
  return null
}

/**
 * A person's button pressed (null – „bez osoby”; `selected` – the one chosen, by id): the name stands at the start of the text in place of another,
 * „bez osoby” takes it off; the one already chosen pressed again – no request any more.
 */
export function pickPerson(text: string, people: readonly QuickPerson[], o: { picked: QuickPerson | null; selected: string | null; asRequest: boolean }): { text: string; asRequest: boolean } {
  const rest = splitPerson(text, people)?.rest ?? text
  if ((o.picked?.id ?? null) === o.selected) return { text: rest, asRequest: false }
  return o.picked ? { text: `${o.picked.name}: ${rest}`.slice(0, TITLE_MAX), asRequest: o.asRequest } : { text: rest, asRequest: true }
}

/** One or two words with a capital letter before a colon and a space – what reads like a name. */
const NAME_LIKE = /^\s*(\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*)?):(?=\s|$)/u

export interface QuickEntry {
  /** A request and its person (null – „bez osoby”); null – a task. */
  request: { person: QuickPerson | null } | null
  /** The words at the end of the title (of a task) or of the note (of a request): `words.title` is that title or note. */
  words: QuickWords
  /** A name before a colon that is nobody on the list – said under the field, nothing is made for it. */
  unknown: string | null
}

export function quickEntry(text: string, o: { today: string; categories?: readonly QuickCategory[]; nowMin?: number | null; people: QuickPeople; asRequest?: boolean }): QuickEntry {
  const reads = o.people.on || !!o.asRequest
  const split = reads ? splitPerson(text, o.people.people) : null
  const request = split ? { person: split.person } : o.asRequest ? { person: null } : null
  const words = parseQuickWords(split ? split.rest : text, o.today, request ? [] : (o.categories ?? []), o.nowMin ?? null)
  return { request, words, unknown: !split && reads ? (NAME_LIKE.exec(text)?.[1] ?? null) : null }
}

/** The line under the field before Enter: `head` in bold („Prośba: Ola”), `rest` beside it; null – nothing to say. */
export function quickEntryPreview(e: QuickEntry): { head: string | null; rest: string } | null {
  const unknown = e.unknown ? `„${e.unknown}” nie ma na liście osób` : null
  const rest = [unknown, e.words.preview].filter(Boolean).join(' · ')
  const head = e.request ? `Prośba: ${e.request.person?.name ?? NO_PERSON_NAME}` : unknown ? 'Zadanie' : null
  return head || rest ? { head, rest } : null
}
