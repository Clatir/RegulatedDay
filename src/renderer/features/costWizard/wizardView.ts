/**
 * The configurator's screens without the DOM (D725–D729, T3484): what a row of the list says (its state, the numbers, the words), the filter and
 * the search of the list, the keys of a row, the changes of the draft the screens make, and the texts of the first step and the summary.
 * The plan itself – the words, the numbers, the summary – is `shared/engine/costWizard.ts`; here only how the window shows and edits it.
 */
import { countLabel } from '@shared/format'
import { fold } from '@shared/search'
import { COST_WORDS, NEUTRAL_WORD, REGEN_WORDS, ownValue, scaleFrom, shownValue, wordOf, wordValue, type PoolPatterns, type SummaryRow, type WizardDraft, type WizardItem, type WizardScale, type WizardStep, type WordStep } from '@shared/engine/costWizard'
import { costNumber } from '@shared/model/blockCosts'
import { POOLS, type Pool } from '@shared/model/categories'
import { PL_ZONE, wallOf } from '@shared/time/zone'

export const STEP_NAMES = ['Wzorce', 'Głowa', 'Emocje', 'Bodźce', 'Ciało', 'Podsumowanie'] as const
export const POOL_FULL_NAME: Record<Pool, string> = { head: 'Głowa', emotions: 'Emocje', senses: 'Bodźce', body: 'Ciało' }
export const LAST_STEP: WizardStep = 5

/** The pool of a step 1–4 (steps 0 and 5 have none). */
export const poolOfStep = (step: WizardStep): Pool | null => (step >= 1 && step <= 4 ? POOLS[step - 1]! : null)
export const stepOfPool = (pool: Pool): WizardStep => (POOLS.indexOf(pool) + 1) as WizardStep

/** „Dalej: Głowa” … „Dalej: Podsumowanie”. */
export const nextLabel = (step: WizardStep): string => (step >= LAST_STEP ? '' : `Dalej: ${STEP_NAMES[step + 1]}`)

/** „krok 2 z 6 · Głowa” of the header. */
export const stepLine = (step: WizardStep): string => `krok ${step + 1} z 6 · ${STEP_NAMES[step]}`

/** A time of the draft or the hint as „D.MM” (12.11) – the day in Warsaw. */
export function dayMonth(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const date = wallOf(PL_ZONE, t).date
  return `${Number(date.slice(8, 10))}.${date.slice(5, 7)}`
}

/** The typical block beside a name: „30 min”, „1 h”, „1,5 h”, „2 h”, „1 h 15 min”; a length of none of its own – „1 h (domyślnie)” (D732 p. 3). */
export function lengthText(it: Pick<WizardItem, 'typicalMin' | 'typicalDefault'>): string {
  const m = Math.round(it.typicalMin)
  const h = Math.floor(m / 60)
  const rest = m % 60
  const text = m < 60 ? `${m} min` : rest === 0 ? `${h} h` : rest === 30 ? `${h},5 h` : `${h} h ${rest} min`
  return it.typicalDefault ? `${text} (domyślnie)` : text
}

// --- the words of the first step (D726) ---

export type PatternSlot = 'light' | 'heavy' | 'regen'
export const PATTERN_SLOTS: readonly PatternSlot[] = ['light', 'heavy', 'regen']
export const SLOT_NAMES: Record<PatternSlot, string> = { light: 'Lekki', heavy: 'Ciężki', regen: 'Regeneruje' }
/** The word a pattern gets when its event is picked: light – „lekko”, heavy – „bardzo ciężko”, regeneration – „regeneruje mocno”. */
export const DEFAULT_WORD: Record<PatternSlot, WordStep> = { light: 2, heavy: 5, regen: -4 }

/** The words a pattern's list offers: the cost words 1…6, for the regeneration −1…−6. */
export const wordSteps = (slot: PatternSlot): WordStep[] => (slot === 'regen' ? [-1, -2, -3, -4, -5, -6] : [1, 2, 3, 4, 5, 6])

/** A word as the list shows it (the regeneration without the „regeneruje” – the row says it): „lekko”, „mocno”. */
export const wordLabel = (w: WordStep): string => (w === 0 ? NEUTRAL_WORD : w > 0 ? COST_WORDS[w - 1]! : REGEN_WORDS[-w - 1]!.replace(/^regeneruje /, ''))

/** „bardzo słabo −3 · słabo −6 …” – the regeneration's words with the scale's numbers below zero (the line under the scale). */
export const regenLine = (scale: WizardScale): string => REGEN_WORDS.map((w, i) => `${w.replace(/^regeneruje /, '')} ${costNumber(-scale[i]!)}`).join(' · ')

/** The first step's scale as typed (six texts): which fields are wrong (not an integer 1…100, or not above the one before). `scaleFrom` has the last word. */
export function scaleFieldErrors(texts: readonly string[]): boolean[] {
  let prev = 0
  return texts.map((t) => {
    const n = Number(t.trim().replace(',', '.'))
    const ok = t.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 100 && n > prev
    if (Number.isInteger(n) && n >= 1 && n <= 100) prev = n
    return !ok
  })
}

/** The scale of the typed texts: the engine's `scaleFrom` of the six numbers (a text that is no number is NaN – wrong); the wrong fields of it. */
export function typedScale(texts: readonly string[]): { scale: WizardScale | null; wrong: boolean[] } {
  const scale = scaleFrom(texts.map((t) => (t.trim() === '' ? NaN : Number(t.trim().replace(',', '.')))))
  const wrong = scaleFieldErrors(texts)
  // `scaleFrom` said no but no field stands out (a rule the fields do not know): they are all marked.
  return { scale, wrong: scale || wrong.some(Boolean) ? wrong : wrong.map(() => true) }
}

// --- the list of a pool (D727, D728, D733) ---

export type PoolFilter = 'all' | 'unset' | 'manual'
export const FILTERS: ReadonlyArray<{ value: PoolFilter; label: string }> = [
  { value: 'all', label: 'wszystkie' },
  { value: 'unset', label: 'nieustawione' },
  { value: 'manual', label: 'ustawione ręcznie' }
]

/** What a row of a pool shows: `set` – a number (the draft's, a pattern's, the subcategory's); `unset` – none yet; `ask` – set by hand, not asked yet; `kept` – „Zostaw”. */
export interface RowView {
  kind: 'set' | 'unset' | 'ask' | 'kept'
  /** The number on the axis; none – no dot. */
  value: number | null
  /** The dashed circle: where the cost is now (a hand-set one waiting for the answer, or asked to be redone). */
  ghost: number | null
  pattern: boolean
  /** „bardzo ciężko · wzorzec”, „było 8”, „nieustawione”… */
  text: string
}

/** Whether `key` is a pattern of the pool. */
export function isPattern(p: PoolPatterns, key: string): boolean {
  return p.light?.key === key || p.heavy?.key === key || p.regen?.key === key
}

export function rowView(items: readonly WizardItem[], draft: WizardDraft, it: WizardItem, pool: Pool): RowView {
  const now = it.current[pool]
  const choice = draft.choices[it.key]
  const pattern = isPattern(draft.patterns[pool], it.key)
  // „Zostaw” of any origin, as the engine reads it (`keptIn`): another computer may have changed the item to „jak podkategoria” since the answer.
  if (choice === 'keep') return { kind: 'kept', value: null, ghost: now, pattern, text: `zostaje · ${costNumber(now)}` }
  const shown = shownValue(items, draft, it.key, pool)
  if (shown != null) {
    const parts = [wordOf(draft.scale, shown)]
    if (pattern) parts.push('wzorzec')
    else if (draft.values[it.key]?.[pool] == null && it.parentKey) parts.push('jak podkategoria')
    if (it.origin === 'manual' && shown !== now) parts.push(`było ${costNumber(now)}`)
    return { kind: 'set', value: shown, ghost: it.origin === 'manual' ? now : null, pattern, text: parts.join(' · ') }
  }
  if (it.origin === 'manual') {
    if (choice === 'redo') return { kind: 'unset', value: null, ghost: now, pattern, text: `było ${costNumber(now)} · ustal na osi` }
    return { kind: 'ask', value: null, ghost: now, pattern, text: `ustawione ręcznie · było ${costNumber(now)}` }
  }
  return { kind: 'unset', value: null, ghost: null, pattern, text: 'nieustawione' }
}

/**
 * The ticks of the pool's patterns on a row's axis (the row's own pattern is its diamond): one number per item – the item's `ownValue` (a pattern
 * chosen twice is one tick, under the slot it was found first), a pattern with „Zostaw” at the cost it has now (T3541).
 */
export function patternTicks(items: readonly WizardItem[], draft: WizardDraft, pool: Pool, ownKey: string): Array<{ slot: PatternSlot; key: string; value: number }> {
  const out: Array<{ slot: PatternSlot; key: string; value: number }> = []
  for (const slot of PATTERN_SLOTS) {
    const p = draft.patterns[pool][slot]
    if (!p || p.key === ownKey || out.some((t) => t.key === p.key)) continue
    out.push({ slot, key: p.key, value: ownValue(draft, p.key, pool) ?? items.find((i) => i.key === p.key)?.current[pool] ?? wordValue(draft.scale, p.word) })
  }
  return out
}

/** Where a key or a click starts from on a row without a number: the dashed circle, else the cost the event has now (D728: from the present number). */
export const startOf = (v: RowView, it: WizardItem, pool: Pool): number => v.value ?? v.ghost ?? it.current[pool]

/** Whether a name (and the name of its subcategory) holds every word of the query – without diacritics and case (D733). */
export function matchesQuery(it: Pick<WizardItem, 'name'>, parentName: string, query: string): boolean {
  const words = fold(query).text.split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = fold(`${it.name} ${parentName}`).text
  return words.every((w) => hay.includes(w))
}

/** The rows of a pool's list: the filter and the search applied (D727, D733), in the order of the items. */
export function visibleItems(items: readonly WizardItem[], draft: WizardDraft, pool: Pool, filter: PoolFilter, query: string, pinned: readonly string[] = []): WizardItem[] {
  const names = new Map(items.map((i) => [i.key, i.name]))
  return items.filter((it) => {
    if (filter === 'manual' && it.origin !== 'manual') return false
    // A row set while the filter „nieustawione” is on stays (`pinned`) until the filter changes or the focus leaves it – the keys go on step by step (T3540).
    if (filter === 'unset' && !pinned.includes(it.key) && !['unset', 'ask'].includes(rowView(items, draft, it, pool).kind)) return false
    return matchesQuery(it, it.parentKey ? (names.get(it.parentKey) ?? '') : '', query)
  })
}

export interface RowGroup {
  groupId: string
  groupName: string
  items: WizardItem[]
}

/** The list under its groups' headings (the order of the items; a group is one run). */
export function groupRows(items: readonly WizardItem[]): RowGroup[] {
  const out: RowGroup[] = []
  for (const it of items) {
    const last = out[out.length - 1]
    if (last && last.groupId === it.groupId) last.items.push(it)
    else out.push({ groupId: it.groupId, groupName: it.groupName, items: [it] })
  }
  return out
}

/** The name of a row: a variant „↳ name” (under its subcategory); when its subcategory is not in the list (filtered out) the subcategory's name too. */
export function rowName(it: WizardItem, parentName: string | null, parentShown: boolean): string {
  if (!it.parentKey) return it.name
  return parentShown || !parentName ? `↳ ${it.name}` : `↳ ${parentName} – ${it.name}`
}

/** The mark of the last run's place on a row's axis (T3531): the number the engine's `hintValue` gives, unless the row shows it already (a click on it would change nothing). */
export const hintMark = (hint: number | null, shown: number | null): number | null => (hint != null && hint !== shown ? hint : null)

/** D734 p. 2, D735 p. 4: the mark of what an event actually cost by the check-ins (`feltMark`): the number (a triangle under the axis) or none – too little data (an ⓘ by the name). */
export interface FeltShown {
  value: number | null
  title: string
}

/** The mark's tooltip: „ostatnio 14”, a negative one with the minus sign. */
export const hintTitle = (n: number): string => `ostatnio ${costNumber(n)}`

// --- keys of a row ---

export type RowKeyAction = { type: 'step'; delta: 1 | -1 } | { type: 'move'; delta: 1 | -1 } | { type: 'clear' } | null

/** ← → – the number by 1; ↑ ↓ – the next event (the focus of the row); Delete and Backspace – the number of this pool taken off (T3530). Keys with Ctrl, Alt or Meta are not ours. */
export function keyAction(key: string, mods: { ctrl?: boolean; alt?: boolean; meta?: boolean } = {}): RowKeyAction {
  if (mods.ctrl || mods.alt || mods.meta) return null
  if (key === 'ArrowLeft') return { type: 'step', delta: -1 }
  if (key === 'ArrowRight') return { type: 'step', delta: 1 }
  if (key === 'ArrowUp') return { type: 'move', delta: -1 }
  if (key === 'ArrowDown') return { type: 'move', delta: 1 }
  if (key === 'Delete' || key === 'Backspace') return { type: 'clear' }
  return null
}

/**
 * The focus left a row (T3540): not for something inside it, and not when it went with the window (Alt+Tab: no element takes it and the document has lost
 * it – the row stays as it is, the focus comes back to it).
 */
export const leavesRow = (toInside: boolean, hasTarget: boolean, documentFocused: boolean): boolean => !toInside && (hasTarget || documentFocused)

/** The row `delta` away in the list (held to its ends – no wrap); a key not in the list – the first. */
export function movedKey(keys: readonly string[], from: string, delta: 1 | -1): string | null {
  if (!keys.length) return null
  const at = keys.indexOf(from)
  if (at < 0) return keys[0]!
  return keys[Math.min(keys.length - 1, Math.max(0, at + delta))]!
}

// --- the changes of the draft the screens make ---

export const withStep = (d: WizardDraft, step: WizardStep): WizardDraft => (d.step === step ? d : { ...d, step })

export const withScale = (d: WizardDraft, scale: WizardScale): WizardDraft => ({ ...d, scale })

export function withPattern(d: WizardDraft, pool: Pool, slot: PatternSlot, pick: { key: string; word: WordStep } | null): WizardDraft {
  return { ...d, patterns: { ...d.patterns, [pool]: { ...d.patterns[pool], [slot]: pick } } }
}

/** A number set on an item in a pool (D727); a hand-set item with no answer is asked to be redone (T3484: a click or a key on its row is „Ustal od nowa”). */
export function withValue(d: WizardDraft, it: Pick<WizardItem, 'key' | 'origin'>, pool: Pool, value: number): WizardDraft {
  // A „Zostaw” of any origin gives way to the new number (the engine ignores the numbers of a kept item).
  const had = d.choices[it.key]
  const choices = had === 'keep' || (it.origin === 'manual' && had !== 'redo') ? { ...d.choices, [it.key]: 'redo' as const } : d.choices
  return { ...d, choices, values: { ...d.values, [it.key]: { ...d.values[it.key], [pool]: value } } }
}

/** The number set on an item in a pool taken off (T3530): it is unset again – a pattern's, its subcategory's or none; the other pools of it stay. */
export function withoutValue(d: WizardDraft, key: string, pool: Pool): WizardDraft {
  const own = d.values[key]
  if (own?.[pool] == null) return d
  const { [pool]: _gone, ...rest } = own
  const values = { ...d.values }
  if (Object.keys(rest).length) values[key] = rest
  else delete values[key]
  return { ...d, values }
}

/** „Zostaw” (the numbers set for it in this run are dropped – nothing of it is written) or „Ustal od nowa”; the answer is the item's in every pool (T3484). */
export function withChoice(d: WizardDraft, key: string, choice: 'keep' | 'redo'): WizardDraft {
  const values = { ...d.values }
  if (choice === 'keep') delete values[key]
  return { ...d, choices: { ...d.choices, [key]: choice }, values }
}

/** A summary row ticked or unticked (D729). */
export function withTick(d: WizardDraft, key: string, ticked: boolean): WizardDraft {
  const rest = d.unticked.filter((k) => k !== key)
  return { ...d, unticked: ticked ? rest : [...rest, key] }
}

/** The word of a pattern's number (for the card): the number of its word on the scale, none – ''. */
export const patternNumber = (scale: WizardScale, pick: { word: WordStep } | null): string => (pick ? costNumber(wordValue(scale, pick.word)) : '')

// --- the summary (D729) ---

export interface SummaryCell {
  changed: boolean
  /** A pool of an item with no cost of its own that is written with the base's number – it stops inheriting (T3548). */
  copied: boolean
  before: number
  after: number
}

/** The tooltip of a copied pool (T3548). */
export const COPIED_TITLE = 'przestaje dziedziczyć z podkategorii'

export const cellOf = (row: SummaryRow, pool: Pool): SummaryCell => ({ changed: row.changed.includes(pool), copied: row.copied.includes(pool), before: row.before[pool], after: row.after[pool] })

/**
 * The tooltip of a cell that says „5 → 5” (T3545, T3536): the number of an item with no cost of its own is compared with what it would cost without the
 * row, so a change can show the same number as now – the base (`baseKey`: its subcategory or the routine's category) goes elsewhere, this one stays.
 * null – not such a cell, or the base has no row.
 */
export function sameCellHint(row: SummaryRow, rows: readonly SummaryRow[], items: readonly WizardItem[], pool: Pool): string | null {
  if (!row.changed.includes(pool) || row.before[pool] !== row.after[pool]) return null
  const baseKey = items.find((i) => i.key === row.key)?.baseKey
  const base = baseKey ? rows.find((r) => r.key === baseKey) : undefined
  return base ? `zostaje – podkategoria idzie na ${costNumber(base.after[pool])}` : null
}

/** „razem 14 wydarzeń, 31 zmian liczb” – of the rows that are written. */
export function summaryTotals(rows: readonly SummaryRow[]): { events: number; changes: number } {
  const written = rows.filter((r) => r.writes)
  return { events: written.length, changes: written.reduce((n, r) => n + r.changed.length, 0) }
}

/** The button of the summary: „Zapisz 13 wydarzeń”. */
export const saveLabel = (n: number): string => `Zapisz ${countLabel(n, 'wydarzenie', 'wydarzenia', 'wydarzeń')}`

/** „razem 14 wydarzeń, 31 zmian liczb” under the table. */
export function totalsText(t: { events: number; changes: number }): string {
  return `razem ${countLabel(t.events, 'wydarzenie', 'wydarzenia', 'wydarzeń')}, ${countLabel(t.changes, 'zmiana liczby', 'zmiany liczb', 'zmian liczb')}`
}
