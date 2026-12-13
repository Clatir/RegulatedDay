/**
 * Block categories (spec „Kategorie”, „Koszty startowe kategorii”): every block has a category with a class (work, life
 * and care, free), costs of the whole block for the four pools (D695; before it an hour) and the properties the engine reads. Ids are stable; removing a
 * category archives it. The values are shared settings with a date they apply from (rd.json, spec „Macierz ustawień”).
 */

/** The three classes (spec „Klasy bloków”): only work sets the boundary and uses the work budget. */
export type BlockClass = 'work' | 'life' | 'free'

/** Where a block happens: at the computer, passively at the computer, away from it. */
export type Place = 'computer' | 'passive' | 'away'

/**
 * What a category means to the rules beyond its class: a session waits for „Zacznij” and has the session mode, a lecture
 * comes from the plan of lectures, regeneration and projects are the two kinds of free time, a request is a request.
 */
export type CategoryKind = 'session' | 'lecture' | 'remoteClass' | 'commute' | 'meal' | 'routine' | 'request' | 'regen' | 'project' | 'other'

/** Cost of the whole block for the cognitive, emotional, sensory and physical pool, −100…100 (D568, D695 – 1 = 1 point; spec „Model energii”; `body` – D520). */
export interface Costs {
  head: number
  emotions: number
  senses: number
  body: number
}

/** The four pools (spec „Pule”): „głowa”, „emocje”, „bodźce”, „ciało” (D520). */
export type Pool = keyof Costs
export const POOLS: readonly Pool[] = ['head', 'emotions', 'senses', 'body']
/** The letter of a pool wherever the interface abbreviates it (D500, D520, D524: G · E · B · C); in this order every text and drawing names the four. */
export const POOL_LETTER: Record<Pool, string> = { head: 'G', emotions: 'E', senses: 'B', body: 'C' }
/** A state of the four pools, 0–100. */
export type PoolValues = Record<Pool, number>

/**
 * The pools as a log of a version before the body (D520, ≤ 1.26) may hold them: the three first always, the body only from 1.27 on –
 * the answers of a check-in (`energy.checkin`), the state before an anchor (`before`) and the costs of an event (`block.start.planned`,
 * `block.cost`, `routine.cost`). Costs read through `startingBody` (T1520), the answers and `before` as the energy says (T1522, T1523).
 */
export type LoggedPools<T> = Omit<Record<Pool, T>, 'body'> & { body?: T }

export interface Variant {
  id: string
  name: string
  /** A variant may sit elsewhere (listening is passive, a game is at the computer). */
  place?: Place
  costs?: Costs
  /** D662 (T3096): the length a new block of the variant gets (and one whose choice changes to it, T3098); absent – its subcategory's. */
  defaultMin?: number
  /** D713: „Regeneracja po bloku” of its blocks with none of their own (nor their routine's); absent – its subcategory's. */
  regenAfter?: 'always' | 'never'
  /** Removed: out of the choice, kept in the history and the counters (spec „Usunięcie to archiwizacja”). */
  archived?: boolean
}

/** What the engine reads of a category – shared settings with a date (rd.json). */
export interface CategoryRules {
  cls: BlockClass
  kind: CategoryKind
  place: Place
  /** May run alongside another block („w tle”). */
  background: boolean
  /** Starts in the background unless placed otherwise (the lecture recording). */
  startsInBackground: boolean
  /** D648: its blocks not begun in the background count in no energy (until begun); absent – counted. */
  noEnergyInBackground?: boolean
  /** Variants never shorten nor move it. */
  protected: boolean
  noMoveTomorrow: boolean
  /** The computer does not sleep while it runs (spec „nie usypiaj komputera”). */
  noSleep: boolean
  /** Contact with people: a solitude suggestion after more than 30 min. */
  contact: boolean
  /** The class mode runs during the block. */
  classMode: boolean
  /** A background block that takes no regeneration away and counts only to the work budget (spec „nie przerywa regeneracji”). */
  keepsRegen: boolean
  /** Started after the first end of work it counts as a project (D195): learning, watching a lecture, journaling. */
  afterWorkAsProject: boolean
  costs: Costs
  /** D662 (T3096): the length a new block of the subcategory gets (and one whose choice changes to it, T3098); absent – none (60 min of a new block). */
  defaultMin?: number
  /** D711: „Regeneracja po bloku” of its blocks that have none of their own (nor their routine); absent – „auto” (by the thresholds of the settings). */
  regenAfter?: 'always' | 'never'
  /**
   * D1041, D1043 (T5990): „Zaczyna się sam” of its blocks without one of their own – true / false; absent – „auto”: by the block, as before 1.64
   * (`selfRunOf`: a fixed block yes, a session and a flexible block no). A version without the field keeps it in the change.
   */
  autoStart?: boolean
  /** D1041, D1043: „Kończy się sam” of its blocks without one of their own; absent – „auto” (a fixed block and a session yes, a flexible block no). */
  autoEnd?: boolean
  variants: Variant[]
}

/**
 * D1041, D1043 (T5991): whether a block starts and ends by itself – its own value (`PlanBlock.autoStart` / `autoEnd`), else its subcategory's, else
 * „auto” as before 1.64: a fixed block starts by itself at its hour (a session waits for „Zacznij”, D192), a fixed block and a session end by their
 * plan, a flexible block does neither. A block that starts by itself ends by itself too (D1041 – „Zaczyna się sam” turns „Kończy się sam” on).
 * `startOff` / `endOff` – the value is „nie” and set (the block's or its subcategory's), not „auto”: the rules of a block's own kind that start or end it
 * by itself without the plan's word (a group behind, a regeneration at the computer, a block away from the computer) step back only then.
 */
export function selfRunOf(
  b: { fixed: boolean; autoStart?: boolean | null; autoEnd?: boolean | null },
  rules: Pick<CategoryRules, 'kind' | 'autoStart' | 'autoEnd'> | undefined
): { start: boolean; end: boolean; startOff: boolean; endOff: boolean } {
  const session = rules?.kind === 'session'
  const ownStart = typeof b.autoStart === 'boolean' ? b.autoStart : rules?.autoStart
  const ownEnd = typeof b.autoEnd === 'boolean' ? b.autoEnd : rules?.autoEnd
  const start = ownStart ?? (b.fixed && !session)
  const end = start || (ownEnd ?? (b.fixed || session))
  return { start, end, startOff: ownStart === false, endOff: !end && ownEnd === false }
}

/** Where a block's „Zaczyna się sam” / „Kończy się sam” comes from (D1043): its own, its subcategory's, or „auto” (by the block). */
export function selfRunSource(b: { autoStart?: boolean | null; autoEnd?: boolean | null }, rules: Pick<CategoryRules, 'autoStart' | 'autoEnd'> | undefined): { start: 'own' | 'category' | 'auto'; end: 'own' | 'category' | 'auto' } {
  const of = (own: boolean | null | undefined, cat: boolean | undefined) => (typeof own === 'boolean' ? 'own' : typeof cat === 'boolean' ? 'category' : 'auto')
  return { start: of(b.autoStart, rules?.autoStart), end: of(b.autoEnd, rules?.autoEnd) }
}

/**
 * D711, D712: „Regeneracja po bloku” – „auto” (proposed when the block's whole cost in some pool reaches that pool's threshold), „zawsze” (whatever
 * the cost), „nigdy” (whatever the cost).
 */
export type RegenAfter = 'auto' | 'always' | 'never'
export const REGEN_AFTER: readonly RegenAfter[] = ['auto', 'always', 'never']
/** The words of the switch, in its order. */
export const REGEN_AFTER_LABEL: Record<RegenAfter, string> = { auto: 'auto', always: 'zawsze', never: 'nigdy' }
export const regenAfterFrom = (v: unknown): RegenAfter | null => (v === 'auto' || v === 'always' || v === 'never' ? v : null)

/** D662: the default length of a choice – the variant's own, else its subcategory's; undefined – none. */
export function defaultMinOf(rules: CategoryRules | undefined, variantId: string | null): number | undefined {
  if (!rules) return undefined
  const v = variantId ? rules.variants.find((x) => x.id === variantId) : undefined
  return v?.defaultMin ?? rules.defaultMin
}

export interface Category extends CategoryRules {
  id: string
  name: string
  archived: boolean
}

const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })

const base: Omit<CategoryRules, 'cls' | 'kind' | 'place' | 'costs'> = {
  background: false,
  startsInBackground: false,
  protected: false,
  noMoveTomorrow: false,
  noSleep: false,
  contact: false,
  classMode: false,
  keepsRegen: false,
  afterWorkAsProject: false,
  variants: []
}

const cat = (id: string, name: string, rules: Partial<CategoryRules> & Pick<CategoryRules, 'cls' | 'kind' | 'place' | 'costs'>): Category => ({
  id,
  name,
  archived: false,
  ...base,
  ...rules
})

/**
 * The starting categories (spec tables „Kategorie startowe” and „Koszty startowe kategorii”). D697 p. 3: their costs – of the whole block since
 * 1.40.0 – are the costs an hour of 1.39 (`HOURLY_COSTS`) × 3 × the typical length of the block (h), rounded – a typical block spends as it did:
 * a session 3 h (the starting sessions), a lecture 90 min (a new lecture of the plan), a regeneration 20 min (N3 15, the variant at the reserve 20,
 * the bar's break 15, a buffer 5–20 – × 1: its numbers as in 1.39), the rest 60 min (no default length, none in the starting templates but
 * Saturday's analysis of 60 min).
 */
export const DEFAULT_CATEGORIES: readonly Category[] = [
  cat('sesja', 'Sesja tradingowa', { cls: 'work', kind: 'session', place: 'computer', background: true, noSleep: true, costs: c(18, 18, 18, 0) }),
  cat('analiza', 'Analiza', { cls: 'work', kind: 'other', place: 'computer', costs: c(9, 3, 3, 0) }),
  cat('nauka', 'Nauka (NotebookLM)', {
    cls: 'work',
    kind: 'other',
    place: 'computer',
    afterWorkAsProject: true,
    costs: c(9, 0, 3, 0),
    variants: [{ id: 'sluchanie', name: 'Nauka — słuchanie', place: 'passive', costs: c(6, 0, 0, 0) }]
  }),
  cat('wyklad', 'Wykład online (nagrywanie)', {
    cls: 'work',
    kind: 'lecture',
    place: 'passive',
    background: true,
    startsInBackground: true,
    noSleep: true,
    keepsRegen: true,
    costs: c(5, 0, 5, 0)
  }),
  cat('ogladanie', 'Oglądanie wykładu', { cls: 'work', kind: 'other', place: 'passive', afterWorkAsProject: true, costs: c(6, 0, 3, 0) }),
  cat('zajecia-zdalne', 'Zajęcia zdalne', { cls: 'work', kind: 'remoteClass', place: 'passive', contact: true, classMode: true, costs: c(6, 6, 6, 0) }),
  cat('inne', 'Inne obowiązki', { cls: 'work', kind: 'other', place: 'computer', costs: c(3, 3, 3, 3) }),
  cat('posilek', 'Posiłek', { cls: 'life', kind: 'meal', place: 'away', protected: true, costs: c(0, 3, 3, 0) }),
  cat('rutyny', 'Rutyny i opieka nad zwierzętami', { cls: 'life', kind: 'routine', place: 'away', protected: true, noMoveTomorrow: true, costs: c(3, 0, 3, 3) }),
  cat('prosby', 'Prośby domowe', { cls: 'life', kind: 'request', place: 'away', contact: true, costs: c(3, 9, 6, 3) }),
  cat('dojazd', 'Dojazd, zajęcia stacjonarne', {
    cls: 'work',
    kind: 'commute',
    place: 'away',
    contact: true,
    costs: c(6, 12, 12, 3),
    variants: [
      { id: 'dojazd', name: 'Dojazd', costs: c(3, 6, 12, 3) },
      { id: 'zajecia', name: 'Zajęcia', costs: c(6, 12, 12, 3) }
    ]
  }),
  cat('regeneracja', 'Regeneracja', {
    cls: 'free',
    kind: 'regen',
    place: 'away',
    protected: true,
    costs: c(-1, -2, -3, -1),
    variants: [
      { id: 'cisza', name: 'Cisza, koc obciążeniowy, ciepłe światło', costs: c(-1, -2, -3, -1) },
      { id: 'spacer', name: 'Samotny spacer', costs: c(-1, -3, -2, 1) },
      { id: 'prysznic', name: 'Gorący prysznic', costs: c(0, -1, -3, -2) },
      { id: 'drzemka', name: 'Leżenie, drzemka', costs: c(-3, -1, -2, -3) },
      { id: 'przerwa-od-ekranu', name: 'Przerwa od ekranu', costs: c(-1, 0, -2, 0) },
      { id: 'gra', name: 'Gra, film', place: 'computer', costs: c(-1, -1, 0, 0) }
    ]
  }),
  cat('projekty', 'Projekty', { cls: 'free', kind: 'project', place: 'computer', costs: c(9, 0, 3, 0) }),
  cat('journaling', 'Journaling', { cls: 'work', kind: 'other', place: 'computer', afterWorkAsProject: true, costs: c(9, 3, 3, 0) }),
  cat('sprawy', 'Sprawy domowe', {
    cls: 'life',
    kind: 'other',
    place: 'away',
    costs: c(3, 3, 3, 3),
    variants: [{ id: 'przy-komputerze', name: 'Opłaty, zamówienia, wizyty', place: 'computer' }]
  })
]

/** The category id the session layer uses. */
export const SESSION_CATEGORY = 'sesja'
/** The analysis of the default Saturday template. */
export const ANALYSIS_CATEGORY = 'analiza'
export const LECTURE_CATEGORY = 'wyklad'
export const REMOTE_CLASS_CATEGORY = 'zajecia-zdalne'
export const COMMUTE_CATEGORY = 'dojazd'
export const REGEN_CATEGORY = 'regeneracja'
/** The costs of a request (spec: „Prośby domowe”, plus the cost of contact). */
export const REQUEST_CATEGORY = 'prosby'
export const PROJECT_CATEGORY = 'projekty'
export const OTHER_WORK_CATEGORY = 'inne'
/** The starting subcategory of the kind „rutyna” – the one a routine's cost (D512) stands before in the starting settings. */
export const ROUTINE_CATEGORY = 'rutyny'

/** The rules part of a category (what a day's snapshot keeps). */
export function rulesOf(cat: Category): CategoryRules {
  const { id: _id, name: _name, archived: _archived, ...rules } = cat
  return rules
}

/** Where a block of this category and variant sits. */
export function placeOf(rules: CategoryRules, variantId?: string | null): Place {
  return (variantId && rules.variants.find((v) => v.id === variantId)?.place) || rules.place
}

/** The costs of a block of this category and variant (a block may still carry its own). */
export function costsOf(rules: CategoryRules, variantId?: string | null): Costs {
  return (variantId && rules.variants.find((v) => v.id === variantId)?.costs) || rules.costs
}

/** Whether the variant has a cost of its own – `costsOf` gives it, not the category's (D510: „Jak wariant” on the tile's window). */
export function variantHasCosts(rules: CategoryRules, variantId?: string | null): boolean {
  return !!(variantId && rules.variants.find((v) => v.id === variantId)?.costs)
}

const STARTING = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]))

/**
 * The starting costs as 1.39 had them – an hour (D568), before the cost of the whole block (D695) and its starting costs × the typical length
 * (D697 p. 3). What a day gone by counts with where nothing of yours stands for them: a cost written before the body (`startingBody`, T1520),
 * the settings an older version's snapshot lacks (`HOURLY_SETTINGS`). Frozen – never the starting costs of today.
 */
export const HOURLY_COSTS: ReadonlyMap<string, { costs: Costs; variants: ReadonlyMap<string, Costs> }> = new Map(
  (
    [
      ['sesja', c(2, 2, 2, 0)],
      ['analiza', c(3, 1, 1, 0)],
      ['nauka', c(3, 0, 1, 0), { sluchanie: c(2, 0, 0, 0) }],
      ['wyklad', c(1, 0, 1, 0)],
      ['ogladanie', c(2, 0, 1, 0)],
      ['zajecia-zdalne', c(2, 2, 2, 0)],
      ['inne', c(1, 1, 1, 1)],
      ['posilek', c(0, 1, 1, 0)],
      ['rutyny', c(1, 0, 1, 1)],
      ['prosby', c(1, 3, 2, 1)],
      ['dojazd', c(2, 4, 4, 1), { dojazd: c(1, 2, 4, 1), zajecia: c(2, 4, 4, 1) }],
      [
        'regeneracja',
        c(-1, -2, -3, -1),
        { cisza: c(-1, -2, -3, -1), spacer: c(-1, -3, -2, 1), prysznic: c(0, -1, -3, -2), drzemka: c(-3, -1, -2, -3), 'przerwa-od-ekranu': c(-1, 0, -2, 0), gra: c(-1, -1, 0, 0) }
      ],
      ['projekty', c(3, 0, 1, 0)],
      ['journaling', c(3, 1, 1, 0)],
      ['sprawy', c(1, 1, 1, 1)]
    ] as Array<[string, Costs, Record<string, Costs>?]>
  ).map(([id, costs, variants]) => [id, { costs, variants: new Map(Object.entries(variants ?? {})) }])
)

/** The starting categories with their costs of 1.39 (`HOURLY_COSTS`) – the rules a day gone by takes where nothing of yours stands for them. */
export const HOURLY_CATEGORIES: readonly Category[] = DEFAULT_CATEGORIES.map((cat) => {
  const h = HOURLY_COSTS.get(cat.id)
  if (!h) return cat
  return { ...cat, costs: h.costs, variants: cat.variants.map((v) => (v.costs && h.variants.has(v.id) ? { ...v, costs: h.variants.get(v.id)! } : v)) }
})

/** Whether the subcategory is one of the starting ones (D523 gave each its starting body cost – a 0 there is a value, not a gap; „Uzupełnij ciało”, D623). */
export const isStartingCategory = (categoryId: string): boolean => STARTING.has(categoryId)

/** Whether the variant is one of the starting ones of its subcategory (D523: a variant of yours has no starting cost of the body – 0). */
export const isStartingVariant = (categoryId: string, variantId: string): boolean => !!STARTING.get(categoryId)?.variants.some((v) => v.id === variantId)

/**
 * The body's cost (D520) of a cost written before the body (≤ 1.26: three pools – an own cost of a block, a routine's, a start's, a change's;
 * T1520, T1536): the starting cost (D523) of its subcategory and variant; a subcategory or a variant not among the starting ones (yours, or
 * none known) – 0, never its subcategory's (D523, as the settings read it – T1521); a routine's – of the starting subcategory of routines
 * (`ROUTINE_CATEGORY`). By the ids only (`Map` – an id such as „constructor” is none): the reading of a file or an event knows no settings,
 * and a day's snapshot keeps the costs of its blocks as they were when it was made.
 */
export function startingBody(categoryId: string | null | undefined, variantId?: string | null): number {
  const c = categoryId != null ? STARTING.get(categoryId) : undefined
  if (!c || (variantId && !isStartingVariant(c.id, variantId))) return 0
  // D697 p. 3: a cost written before the body is of a day gone by (an hour) – the body of the starting costs of then (`HOURLY_COSTS`).
  const h = HOURLY_COSTS.get(c.id)!
  return ((variantId && h.variants.get(variantId)) || h.costs).body
}
