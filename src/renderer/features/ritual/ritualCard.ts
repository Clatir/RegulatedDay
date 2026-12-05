/**
 * The words and keys of the ritual's card (D907, D909, D910, D912; T5100–T5110, T5114–T5120), pure – the card (`RitualPanel`, `FeltCard`)
 * only draws them: the felt cost's words („lżej · jak zwykle · ciężej” and their keys 1 / 2 / 3), the note under „Jak minął dzień?”, how
 * many blocks are rated, a click on the chosen rating (it takes it off), the rating of a selection, „N zadania zrobione”, which key of the
 * card is which action, and which of the card's writes still stand over the view read. 1.53.0 (D928, D931, D933, D937; T5143): „domyślnie”, the
 * message of „Wszystkie domyślnie” and the ratings its „Cofnij” gives back.
 */
import type { FeltItem, OwnFelt } from '@shared/engine/felt'
import { countLabel, plural } from '@shared/format'
import { MAX_FELT_IDS, type FeltCost } from '@shared/model/events'
import type { EventIn } from '@shared/api'
import { FELT_DEFAULT_TEXT } from '@shared/widget'

/** The words of a felt cost (as the old rows of the categories said them, D319). */
export const FELT_WORD: Readonly<Record<FeltCost, string>> = { lighter: 'lżej', usual: 'jak zwykle', heavier: 'ciężej' }

/** The key of each answer on the computer (D912): 1 – lighter, 2 – as usual, 3 – heavier. */
export const FELT_DIGIT: Readonly<Record<FeltCost, string>> = { lighter: '1', usual: '2', heavier: '3' }

/** Beside the answer shown while nobody answered (D928): the default (the ritual's card and the block's panel; the screen reader hears it too) – one word with the bar's (`shared/widget.ts`). */
export { FELT_DEFAULT_TEXT }

/** The button of the unfolded list that takes every block's own rating off (D931): „Wszystkie domyślnie” – back to the default, which may be the day's answer (D937). */
export const ALL_DEFAULT_TEXT = 'Wszystkie domyślnie'

/** The same button when no rating is left chosen after it (D950): „Zdejmij oceny”. */
export const TAKE_OFF_TEXT = 'Zdejmij oceny'

/**
 * Does „Wszystkie domyślnie” leave nothing chosen (D950)? Only on a day closed without the default's marker (`noDefault`, T5166) with no answer of the
 * day you gave (`day`) and no rating of the category from before 1.52 (`legacy`) behind a row it takes off (`rows` – the rows with a rating of their own):
 * `feltShownDefault` (T5175) shows exactly those as the default a row goes back to. Then the button says „Zdejmij oceny” and its message „N ocen zdjętych”;
 * else „Wszystkie domyślnie” and „N bloków wróciło do domyślnej oceny” as ever. One rule for both.
 */
export const takesOff = (noDefault: boolean, day: FeltCost | null, rows: ReadonlyArray<{ legacy: FeltCost | null }>): boolean => noDefault && day == null && rows.every((x) => x.legacy == null)

/** The name of the button that takes every row's own rating off: `ALL_DEFAULT_TEXT`, `TAKE_OFF_TEXT` when `off` (`takesOff`, D950). */
export const allDefaultName = (off: boolean): string => (off ? TAKE_OFF_TEXT : ALL_DEFAULT_TEXT)

/** „Wszystkie zrobione (N)” stands from this many questions „Zadanie zrobione?” without an answer (D912). */
export const ALL_DONE_FROM = 2

/** The items with a rating: their own (one taken off – none) or their category's answer of before 1.52 (`legacy`, what counts for them). */
const ratedOf = (items: readonly FeltItem[]): FeltItem[] => items.filter((x) => x.own?.feel != null || x.legacy != null)

/** The note of an item rated only by its category's answer of before 1.52: „kategoria: ciężej (przed 1.52)”. */
export const legacyText = (feel: FeltCost): string => `kategoria: ${FELT_WORD[feel]} (przed 1.52)`

/** „z 1 bloku”, „z 6 bloków”. */
const ofBlocks = (m: number): string => `${m} ${plural(m, 'bloku', 'bloków', 'bloków')}`

/**
 * „N z M bloków …” agrees with N (T5122), as „N bloków”: 1 – „oceniony” (jeden z sześciu bloków został oceniony), 2–4 and 22–24… – „ocenione”
 * (dwa … zostały ocenione), 0, 5–21, 25… – „ocenionych” (pięć … zostało ocenionych).
 */
const ratedWord = (n: number): string => plural(n, 'oceniony', 'ocenione', 'ocenionych')

/**
 * The note under „Jak minął dzień?” (D909): with an answer you gave – where it goes („„jak zwykle” trafi do bloków bez własnej oceny · 2 z 6
 * ocenione”); without (or only the close's default) – how many are rated, „z biegu” when every rating came from the bar or the block's panel,
 * „· reszta domyślnie” only while some are left (T5122; D929 – the rest takes the default); none rated – short: „5 bloków · domyślnie” (D937).
 * `noDefault` – a day closed without the default's marker (T5166): no „domyślnie” – „0 z 5 bloków ocenionych”, „2 z 5 bloków ocenione”.
 */
export function feltNote(day: FeltCost | null, items: readonly FeltItem[], noDefault = false): string {
  const n = ratedOf(items).length
  const m = items.length
  if (day) return `„${FELT_WORD[day]}” trafi do bloków bez własnej oceny · ${n} z ${m} ${ratedWord(n)}`
  if (!n && !noDefault) return `${countLabel(m, 'blok', 'bloki', 'bloków')} · ${FELT_DEFAULT_TEXT}`
  const onTheRun = n > 0 && ratedOf(items).every((x) => x.own?.feel != null && (x.own.src === 'bar' || x.own.src === 'panel'))
  return `${n} z ${ofBlocks(m)} ${ratedWord(n)}${onTheRun ? ' z biegu' : ''}${n < m && !noDefault ? ' · reszta domyślnie' : ''}`
}

/** The unfolded list's summary (D910): „3 z 6 bloków ocenione”, „1 z 6 bloków oceniony”, „5 z 6 bloków ocenionych”. */
export const ratedText = (items: readonly FeltItem[]): string => {
  const n = ratedOf(items).length
  return `${n} z ${ofBlocks(items.length)} ${ratedWord(n)}`
}

/**
 * The message of „Wszystkie domyślnie” (D931, D937): „1 blok wrócił”, „3 bloki wróciły”, „5 bloków wróciło do domyślnej oceny”. `off` (`takesOff`, D950: „Zdejmij oceny”,
 * nothing left chosen): „1 ocena zdjęta”, „2 oceny zdjęte”, „5 ocen zdjętych”.
 */
export const feltResetText = (n: number, off = false): string =>
  off ? countLabel(n, 'ocena zdjęta', 'oceny zdjęte', 'ocen zdjętych') : `${countLabel(n, 'blok', 'bloki', 'bloków')} ${plural(n, 'wrócił', 'wróciły', 'wróciło')} do domyślnej oceny`

/** „Wszystkie domyślnie” (D950: „Zdejmij oceny” – the same message) with nothing to take off while a rating of the card is still being written (T5162) – a grey message, not silence. */
export const NOTHING_TO_RESET_TEXT = 'Nic do zdjęcia – oceny jeszcze się zapisują.'

/**
 * What „Wszystkie domyślnie” takes off and what its „Cofnij” may give back (D931, D937; T5149, T5155, T5156, T5162): the items the card shows (`shown`
 * – a block ended since its read stays as it is) with a rating of their own in `fresh` (the ritual read just before the reset is written – a rating
 * the bar gave since the card's read is the one given back) – `ids`, with their ratings as the log has them (`before`); never one with the card's
 * write still going (`live` – a rating just clicked, not read back yet: it stays as clicked).
 */
export function feltReset(fresh: readonly FeltItem[], shown: ReadonlyArray<{ id: string }>, live: (id: string) => boolean): { ids: string[]; before: Array<{ id: string; own: OwnFelt }> } {
  const inCard = new Set(shown.map((x) => x.id))
  const before = fresh.filter((x) => inCard.has(x.id) && x.own?.feel != null && !live(x.id)).map((x) => ({ id: x.id, own: x.own! }))
  return { ids: before.map((x) => x.id), before }
}

/**
 * What „Cofnij” of „Wszystkie domyślnie” writes (D931, T5143, T5149): the ratings taken off (`before`) back – one `block.felt` for each rating, place
 * and instant (its own instant: a rating of the bar still says „z paska HH:MM”; the log's order makes it the last), in portions of `MAX_FELT_IDS`.
 * Only the items whose rating `now` (read afresh when „Cofnij” is clicked) is still the one the reset wrote – taken off at its instant `at`; one rated
 * or taken off again since (the bar, the panel, another computer) stays as it is.
 */
export function feltRestoreEvents(date: string, before: ReadonlyArray<{ id: string; own: OwnFelt }>, now: readonly FeltItem[], at: number): EventIn[] {
  const bare = new Set(now.filter((x) => x.own != null && x.own.feel == null && x.own.at === at).map((x) => x.id))
  const groups = new Map<string, { own: OwnFelt; ids: string[] }>()
  for (const b of before) {
    if (b.own.feel == null || !bare.has(b.id)) continue
    const key = `${b.own.feel}|${b.own.src ?? ''}|${b.own.at}`
    const g = groups.get(key) ?? { own: b.own, ids: [] }
    g.ids.push(b.id)
    groups.set(key, g)
  }
  const out: EventIn[] = []
  for (const { own, ids } of groups.values())
    for (let i = 0; i < ids.length; i += MAX_FELT_IDS) out.push({ k: 'block.felt', day: date, at: own.at, ids: ids.slice(i, i + MAX_FELT_IDS), feel: own.feel, ...(own.src ? { src: own.src } : {}) })
  return out
}

/** „3 zadania zrobione”, „5 zadań zrobionych” (D912: the message of „Wszystkie zrobione”). */
export const tasksDoneText = (n: number): string => countLabel(n, 'zadanie zrobione', 'zadania zrobione', 'zadań zrobionych')

/** A click on an answer (D910): the chosen one again takes it off (null), another one is chosen. */
export const pickedFeel = (current: FeltCost | null | undefined, picked: FeltCost): FeltCost | null => (current === picked ? null : picked)

/** One rating for the selected (D910): when every one of them has it already it is taken off (null), else every one gets it. */
export function groupFeel(items: readonly FeltItem[], ids: readonly string[], feel: FeltCost): FeltCost | null {
  const own = new Map(items.map((x) => [x.id, x.own?.feel ?? null]))
  return ids.length > 0 && ids.every((id) => own.get(id) === feel) ? null : feel
}

/**
 * What a key in the card does (D912); null – not the card's (the window's shortcuts, Shift+↓ of the selection, a field's keys). `held` – a
 * key of the card held down (its repeats): swallowed, it does nothing – one press is one rating, one ✓, one close (T5114).
 */
export type RitualKey = { kind: 'move'; step: 1 | -1 } | { kind: 'ok' } | { kind: 'close' } | { kind: 'rate'; feel: FeltCost } | { kind: 'select' } | { kind: 'held' }

const DIGIT_FEEL: Readonly<Record<string, FeltCost>> = { '1': 'lighter', '2': 'usual', '3': 'heavier' }

/**
 * The card's action of a key: ↑ ↓, Enter, Space and 1 / 2 / 3 without a modifier (the digit by its physical key – any layout – or the
 * numeric pad with NumLock: a pad key without it moves the cursor, it is no rating), Ctrl+Enter alone. Ctrl+1…9, Ctrl+K, Ctrl+Z, Shift+↓ and
 * AltGr stay the window's. Held down, only ↑ ↓ repeat; the others are `held`.
 */
export function ritualKey(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'repeat'>): RitualKey | null {
  const k = pressedKey(e)
  return k && e.repeat && k.kind !== 'move' ? { kind: 'held' } : k
}

function pressedKey(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>): RitualKey | null {
  if (e.altKey || e.metaKey || e.shiftKey) return null
  const enter = e.key === 'Enter'
  if (e.ctrlKey) return enter ? { kind: 'close' } : null
  if (enter) return { kind: 'ok' }
  if (e.key === 'ArrowDown') return { kind: 'move', step: 1 }
  if (e.key === 'ArrowUp') return { kind: 'move', step: -1 }
  if (e.key === ' ' || e.code === 'Space') return { kind: 'select' }
  const digit = /^Digit[123]$/.test(e.code) ? e.code.slice(-1) : /^Numpad[123]$/.test(e.code) && DIGIT_FEEL[e.key] ? e.key : null
  return digit ? { kind: 'rate', feel: DIGIT_FEEL[digit]! } : null
}

/**
 * The row ↑ / ↓ goes to (D912), in the order of the card: from a row – its neighbour; from elsewhere (a button between rows, the card
 * itself) – the first row after the focus going down, the last before it going up (`before(a, b)` – a stands before b in the document; the
 * card holding every row stands before them all); past the last, or nothing before the focus going up – none (the key is the page's, T5118).
 */
export function rowStep<T>(rows: readonly T[], current: T, step: 1 | -1, before: (a: T, b: T) => boolean): T | null {
  const i = rows.indexOf(current)
  if (i >= 0) return rows[i + step] ?? null
  if (step > 0) return rows.find((r) => before(current, r)) ?? null
  return [...rows].reverse().find((r) => before(r, current)) ?? null
}

/**
 * A write of the card not read back yet (T5115): `value` – what it wrote (a rating, a ✓, a close); `after` – null while it goes, then how many
 * reads of the ritual had begun when it ended; `token` – which write it is (a newer one of the same key replaces it).
 */
export interface Write<T> {
  value: T
  after: number | null
  token: number
}

/**
 * The writes that still stand over a view of the ritual got by its `read`-th read: the ones going, and the ones that ended when that read had
 * begun already (it may not hold them, `read <= after`). A read begun after the write's end holds it – the view says it from then on.
 */
export function liveWrites<T>(writes: ReadonlyMap<string, Write<T>>, read: number): Map<string, Write<T>> {
  return new Map([...writes].filter(([, w]) => w.after == null || read <= w.after))
}
