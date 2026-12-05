/**
 * The words and keys of the ritual's card (D907, D909, D910, D912; T5100–T5110, T5114–T5120), pure – the card (`RitualPanel`, `FeltCard`)
 * only draws them: the felt cost's words („lżej · jak zwykle · ciężej” and their keys 1 / 2 / 3), the note under „Jak minął dzień?”, how
 * many blocks are rated, a click on the chosen rating (it takes it off), the rating of a selection, „N zadania zrobione”, which key of the
 * card is which action, and which of the card's writes still stand over the view read.
 */
import type { FeltItem } from '@shared/engine/felt'
import { countLabel, plural } from '@shared/format'
import type { FeltCost } from '@shared/model/events'

/** The words of a felt cost (as the old rows of the categories said them, D319). */
export const FELT_WORD: Readonly<Record<FeltCost, string>> = { lighter: 'lżej', usual: 'jak zwykle', heavier: 'ciężej' }

/** The key of each answer on the computer (D912): 1 – lighter, 2 – as usual, 3 – heavier. */
export const FELT_DIGIT: Readonly<Record<FeltCost, string>> = { lighter: '1', usual: '2', heavier: '3' }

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
 * The note under „Jak minął dzień?” (D909): with an answer – where it goes („„jak zwykle” trafi do bloków bez własnej oceny · 2 z 6
 * ocenione”); without – how many are rated, „z biegu” when every rating came from the bar or the block's panel, „– reszta bez oceny” only
 * while some are left (T5122); none rated – short.
 */
export function feltNote(day: FeltCost | null, items: readonly FeltItem[]): string {
  const n = ratedOf(items).length
  const m = items.length
  if (day) return `„${FELT_WORD[day]}” trafi do bloków bez własnej oceny · ${n} z ${m} ${ratedWord(n)}`
  if (!n) return `${countLabel(m, 'blok', 'bloki', 'bloków')} bez oceny`
  const onTheRun = ratedOf(items).every((x) => x.own?.feel != null && (x.own.src === 'bar' || x.own.src === 'panel'))
  return `${n} z ${ofBlocks(m)} ${ratedWord(n)}${onTheRun ? ' z biegu' : ''}${n < m ? ' – reszta bez oceny' : ''}`
}

/** The unfolded list's summary (D910): „3 z 6 bloków ocenione”, „1 z 6 bloków oceniony”, „5 z 6 bloków ocenionych”. */
export const ratedText = (items: readonly FeltItem[]): string => {
  const n = ratedOf(items).length
  return `${n} z ${ofBlocks(items.length)} ${ratedWord(n)}`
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
