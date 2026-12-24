/**
 * „Podobne z przeszłości” (D1120, D1121): what was added before, offered for what is being added now – one mechanism for a new block and a new
 * task. A new block: the blocks you added by hand on the days of the files (`pastBlockSamples` → `pastBlocksOf`), before you type the six most
 * frequent, after two letters the ones whose name the words begin. A new task: the subcategory and the estimate of a task with a similar title
 * (`similarTask`). Nothing here reads a file or keeps state: the caller reads the index once, when the field opens, never at a keystroke. A
 * subcategory gone or in the archive is never offered again. Pure.
 */
import { blockName, type Names } from './blockName'
import { newBlockMin } from './engine/planEdit'
import { durationLabel } from './format'
import { pickTree } from './model/categoryTree'
import type { CategoryRules } from './model/categories'
import { categoryName } from './model/rd'
import { isDerivedId } from './model/ids'
import type { DayFile, PlanBlock } from './model/plan'
import { DEFAULT_TASK_CATEGORY, DEFAULT_TASK_MIN, type RequestRecord } from './model/requests'
import { fold, queryWords } from './search'

/** How far back the day files are looked at for past blocks (today and the days to come with them). */
export const PAST_BLOCK_DAYS = 365
/** The blocks offered before anything is typed (D1120), and at most in the list after two letters. */
export const TOP_BLOCKS = 6
export const LISTED_BLOCKS = 6
/** How many letters typed before the list of matching blocks takes the place of the most frequent ones. */
export const LIST_FROM_LETTERS = 2

/** A block added by hand, as the day file holds it: what a new one can take from it. */
export interface PastBlockSample {
  name: string | null
  categoryId: string
  variantId: string | null
  routine: string | null
  durationMin: number
}

/** The samples of one thing (same name, subcategory, variant, routine): how often, when last, its usual length. */
export interface PastBlock extends PastBlockSample {
  count: number
  /** The latest day it stands on. */
  last: string
}

/**
 * The blocks of a day file you added yourself: not of a template, series, session, lecture or „zjazdy” (those come back by themselves) – also moved
 * to another day, where they read as yours (`movedBlock`: the source and the id stay) –, not one the app made (a derived id: a regeneration put in by
 * its proposal, a day or a week copied), not of a sprawa or a request (their record names them), not the rest of a parked block, not cancelled or
 * moved away. A block with neither a name, nor a variant, nor a routine in the default subcategory says nothing – left out.
 */
export function pastBlockSamples(file: Pick<DayFile, 'blocks' | 'cancelled' | 'movedTo'>): PastBlockSample[] {
  const gone = new Set(file.cancelled)
  const mine = (b: PlanBlock) => b.origin === 'user' && b.sourceId == null && !isDerivedId(b.id) && !b.task && b.requests.length === 0 && !b.restOf && !gone.has(b.id) && !(b.id in file.movedTo)
  return file.blocks
    .filter((b) => mine(b) && (b.name != null || b.variantId != null || b.routine != null || b.categoryId !== DEFAULT_TASK_CATEGORY))
    .map((b) => ({ name: b.name?.trim() || null, categoryId: b.categoryId, variantId: b.variantId, routine: b.routine, durationMin: b.durationMin }))
}

/** The order of the most frequent: more often first, then the later used, then by name (the same on every device). */
const byUse = (a: { count: number; last: string; name: string | null; categoryId: string }, b: typeof a): number =>
  b.count - a.count || b.last.localeCompare(a.last) || (a.name ?? '').localeCompare(b.name ?? '', 'pl') || a.categoryId.localeCompare(b.categoryId)

/**
 * The samples of the days put together: one entry per name (without case and Polish letters), subcategory, variant and routine; its length the
 * most frequent one (two as frequent – the latest), its spelling the latest.
 */
export function pastBlocksOf(days: ReadonlyArray<{ date: string; samples: readonly PastBlockSample[] }>): PastBlock[] {
  const all = new Map<string, PastBlock & { lengths: Map<number, number> }>()
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const s of day.samples) {
      const key = JSON.stringify([s.name == null ? null : fold(s.name).text, s.categoryId, s.variantId, s.routine])
      const e = all.get(key)
      if (!e) {
        all.set(key, { ...s, count: 1, last: day.date, lengths: new Map([[s.durationMin, 1]]) })
        continue
      }
      e.count++
      e.last = day.date
      e.name = s.name
      const n = (e.lengths.get(s.durationMin) ?? 0) + 1
      e.lengths.set(s.durationMin, n)
      // The days go oldest first: an equal count wins for the later one.
      if (n >= (e.lengths.get(e.durationMin) ?? 0)) e.durationMin = s.durationMin
    }
  }
  return [...all.values()].map(({ lengths: _lengths, ...e }) => e).sort(byUse)
}

/** A past block as it can be offered now: named as the axis would name it, with what it takes to make it again. */
export interface BlockSuggestion extends PastBlock {
  key: string
  /** Its name on the axis: its own, else its routine's, variant's or subcategory's. */
  title: string
  categoryName: string
}

/**
 * The past blocks that can be added today: a subcategory gone or archived – not offered; a variant or a routine gone or archived goes (an entry
 * named by it alone goes with it). `noSession` – „Szablony” (a block of a template becomes a session only with its session's data, D511).
 */
export function availableBlocks(past: readonly PastBlock[], names: Names, o: { noSession?: boolean } = {}): BlockSuggestion[] {
  const open = new Set(pickTree(names.rd, names.settings.categories).flatMap((g) => g.categories))
  const out = new Map<string, BlockSuggestion>()
  for (const p of past) {
    const rules = names.settings.categories[p.categoryId]
    if (!rules || !open.has(p.categoryId) || (o.noSession && rules.kind === 'session')) continue
    const variantId = p.variantId != null && rules.variants.some((v) => v.id === p.variantId && !v.archived) ? p.variantId : null
    const routine = p.routine != null && names.routines.some((r) => r.id === p.routine && !r.archived) ? p.routine : null
    if (p.name == null && ((p.variantId != null && variantId == null) || (p.routine != null && routine == null))) continue
    const title = p.name ?? blockName({ categoryId: p.categoryId, variantId, routine, requests: [], note: '' }, names)
    const key = JSON.stringify([fold(title).text, p.categoryId, variantId, routine])
    // Two that became one (a variant gone): the more frequent stands.
    if (!out.has(key)) out.set(key, { ...p, variantId, routine, key, title, categoryName: categoryName(names.rd, p.categoryId) })
  }
  return [...out.values()]
}

/** The letters of what is typed (spaces and marks aside). */
const lettersOf = (typed: string): number => queryWords(typed).join('').length

/**
 * What the new block offers: under two letters the six most frequent, from two letters on the ones every typed word begins a word of their name
 * (the words as Ctrl K takes them – D387), the most frequent first.
 */
export function suggestBlocks(list: readonly BlockSuggestion[], typed: string): { mode: 'top' | 'list'; items: BlockSuggestion[] } {
  if (lettersOf(typed) < LIST_FROM_LETTERS) return { mode: 'top', items: list.slice(0, TOP_BLOCKS) }
  const words = queryWords(typed)
  const items = list.filter((s) => {
    const of = queryWords(s.title)
    return words.every((w) => of.some((x) => x.startsWith(w)))
  })
  return { mode: 'list', items: items.slice(0, LISTED_BLOCKS) }
}

/** Whose the length of a new block is: `yours` – a range dragged, a length typed; `given` – the one the suggestion taken before gave it. */
export interface LengthOf {
  yours?: boolean
  given?: number | null
}

/** Whether a suggestion sets the length of a new block: the block still has the default of what it holds now, or the length of the suggestion taken before. */
export const takesLength = (now: Pick<PlanBlock, 'categoryId' | 'variantId' | 'durationMin'>, categories: Readonly<Record<string, CategoryRules | undefined>>, length: LengthOf = {}): boolean =>
  !length.yours && (now.durationMin === length.given || now.durationMin === newBlockMin(categories, now.categoryId, now.variantId))

/**
 * The fields a new block takes from a suggestion: its name, subcategory, variant, routine and place (the subcategory's), and its usual length –
 * unless the length is yours (`takesLength`).
 */
export function suggestedPatch(
  s: BlockSuggestion,
  now: Pick<PlanBlock, 'categoryId' | 'variantId' | 'durationMin'>,
  categories: Readonly<Record<string, CategoryRules | undefined>>,
  length: LengthOf = {}
): Partial<PlanBlock> {
  return {
    name: s.name,
    categoryId: s.categoryId,
    variantId: s.variantId,
    routine: s.routine,
    background: categories[s.categoryId]?.startsInBackground ? true : null,
    ...(takesLength(now, categories, length) ? { durationMin: s.durationMin } : {})
  }
}

/** The line of a suggestion: „Spacer · Regeneracja · 20 min” (the subcategory once; without the length when it would not be taken). */
export function suggestionText(s: BlockSuggestion, withLength = true): string {
  return [s.title, fold(s.categoryName).text === fold(s.title).text ? null : s.categoryName, withLength ? durationLabel(s.durationMin) : null].filter(Boolean).join(' · ')
}

// --- tasks (D1121) ---

/** A past task with something to learn from it: its title, subcategory and estimate. */
export interface PastTask {
  title: string
  categoryId: string
  estimateMin: number
  at: number
}

/** What a new task takes from a similar one; a field left out – not taken (you wrote it yourself). */
export interface TaskLike {
  categoryId?: string
  estimateMin?: number
}

/** The tasks a new one can learn from: of a subcategory there is now (`available`), with more than the defaults („Inne”, 30 min) on them. */
export function pastTasksOf(requests: readonly RequestRecord[], available: ReadonlySet<string>): PastTask[] {
  const out: PastTask[] = []
  for (const r of requests) {
    if (r.kind !== 'task' || !r.title) continue
    const categoryId = r.categoryId ?? DEFAULT_TASK_CATEGORY
    const estimateMin = r.estimateMin ?? DEFAULT_TASK_MIN
    if (categoryId !== DEFAULT_TASK_CATEGORY && !available.has(categoryId)) continue
    if (categoryId === DEFAULT_TASK_CATEGORY && estimateMin === DEFAULT_TASK_MIN) continue
    out.push({ title: r.title, categoryId, estimateMin, at: r.createdAt })
  }
  return out
}

/** Words that say nothing of what a task is about. */
const EMPTY_WORDS: ReadonlySet<string> = new Set(['dla', 'oraz', 'przez', 'nad', 'pod', 'przy', 'bez', 'jak', 'czy', 'ten', 'the'])
const taskWords = (title: string): string[] => queryWords(title).filter((w) => w.length >= 3 && !EMPTY_WORDS.has(w))

/** The same word, or a form of it („baterie” – „baterii”). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true
  const short = Math.min(a.length, b.length)
  let n = 0
  while (n < short && a[n] === b[n]) n++
  return short >= 4 && n >= short - 1 && n >= 4 && Math.max(a.length, b.length) - n <= 2
}

/** How much of two titles is the same (Dice: 0–1); the last word typed may still be unfinished. */
const SIMILAR_FROM = 0.5

/**
 * The subcategory and the estimate of the most similar past task: half of the words of both titles shared or more; among the most similar the
 * pair used most often, then the latest. Null – nothing similar enough.
 */
export function similarTask(title: string, past: readonly PastTask[]): Required<TaskLike> | null {
  const typed = taskWords(title)
  if (!typed.length) return null
  const unfinished = /[\p{L}\p{N}]$/u.test(title) ? queryWords(title).at(-1) : undefined
  let best = 0
  let found: PastTask[] = []
  for (const p of past) {
    const of = taskWords(p.title)
    if (!of.length) continue
    const free = [...of]
    let shared = 0
    for (const w of typed) {
      const i = free.findIndex((x) => sameWord(w, x) || (w === unfinished && x.startsWith(w)))
      if (i < 0) continue
      free.splice(i, 1)
      shared++
    }
    const score = (2 * shared) / (typed.length + of.length)
    if (score < SIMILAR_FROM || score < best) continue
    if (score > best) found = []
    best = score
    found.push(p)
  }
  if (!found.length) return null
  const pairs = new Map<string, { categoryId: string; estimateMin: number; count: number; at: number }>()
  for (const p of found) {
    const key = JSON.stringify([p.categoryId, p.estimateMin])
    const e = pairs.get(key) ?? { categoryId: p.categoryId, estimateMin: p.estimateMin, count: 0, at: 0 }
    pairs.set(key, { ...e, count: e.count + 1, at: Math.max(e.at, p.at) })
  }
  const top = [...pairs.values()].sort((a, b) => b.count - a.count || b.at - a.at || a.categoryId.localeCompare(b.categoryId))[0]!
  return { categoryId: top.categoryId, estimateMin: top.estimateMin }
}

/**
 * What the field offers: the similar task's fields but those you wrote yourself in the title („1h30”, „#anal” – they always win); a field that
 * would only say the default is no offer. Null – nothing to offer.
 */
export function offeredLike(similar: TaskLike | null, written: { estimateMin: number | null; categoryId: string | null }): TaskLike | null {
  if (!similar) return null
  const like: TaskLike = {}
  if (written.categoryId == null && similar.categoryId != null) like.categoryId = similar.categoryId
  if (written.estimateMin == null && similar.estimateMin != null) like.estimateMin = similar.estimateMin
  const says = (like.categoryId != null && like.categoryId !== DEFAULT_TASK_CATEGORY) || (like.estimateMin != null && like.estimateMin !== DEFAULT_TASK_MIN)
  return says ? like : null
}

/** What came over IPC as an offer accepted – only its fields of the right kind; undefined – none. The save checks the values. */
export function likeFrom(v: unknown): TaskLike | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { categoryId, estimateMin } = v as Record<string, unknown>
  const like: TaskLike = {
    ...(typeof categoryId === 'string' && categoryId ? { categoryId } : {}),
    ...(typeof estimateMin === 'number' && Number.isInteger(estimateMin) ? { estimateMin } : {})
  }
  return like.categoryId != null || like.estimateMin != null ? like : undefined
}

/** The offer accepted in the bar's field as an argument of its action (`quickLike`): `<estimate or empty>|<subcategory or empty>`. */
export const likeArg = (like: TaskLike): string => `${like.estimateMin ?? ''}|${like.categoryId ?? ''}`
export function likeFromArg(arg: string): TaskLike | undefined {
  const at = arg.indexOf('|')
  if (at < 0) return undefined
  const est = arg.slice(0, at)
  return likeFrom({ estimateMin: /^\d+$/.test(est) ? Number(est) : null, categoryId: arg.slice(at + 1) })
}

/** „Zakupy · 15 min” – what the offer brings. */
export function likeText(like: TaskLike, categoryName: (id: string) => string): string {
  return [like.categoryId != null ? categoryName(like.categoryId) : null, like.estimateMin != null ? durationLabel(like.estimateMin) : null].filter(Boolean).join(' · ')
}
