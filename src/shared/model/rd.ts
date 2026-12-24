/**
 * rd.json (spec „Pliki na OneDrive”): the shared settings with the dates they apply from, the shared settings that work
 * at once (the modules, the water reminder, the break and solitude suggestions), the names, colours and archive of
 * categories, and the people. Read tolerantly: a broken field falls back, unknown fields stay in the file (edits go
 * field by field through the queue, so two computers changing different things never meet).
 *
 * Lists of records with ids (settings changes, people) are lists of objects with `id`: the queue edits them item by
 * item (`#id` paths), so two computers adding different items merge without a question.
 */
import { BOOKKEEPING, deepEqual } from '../data/merge'
import { BLOCK_COLORS } from '../theme'
import { calendarsFrom, categoryCalendarFrom, type Calendar } from './calendars'
import { DEFAULT_CATEGORIES } from './categories'
import { categoryGroupsFrom, type CategoryGroup } from './categoryTree'
import { ALL_FEATURES, featuresFrom, type Features } from './features'
import { goalsFrom, type MonthGoals } from './goals'
import { changeFrom, changeOrder, type SettingsChange } from './settings'
import { isIsoDate } from '../time/zone'

export const RD_SCHEMA = 1

/** The modules you switch on and off (spec „Moduły”): they work at once, all on at the start. */
export type ModuleId = 'energy' | 'requests' | 'projects' | 'game' | 'water'
export const MODULES: readonly ModuleId[] = ['energy', 'requests', 'projects', 'game', 'water']
export const MODULE_NAMES: Record<ModuleId, string> = {
  energy: 'Energia i sygnały',
  requests: 'Prośby',
  projects: 'Projekty',
  game: 'Gra',
  water: 'Przypomnienie o wodzie'
}

/** Shared settings without a date: they work from the moment you change them (spec „Macierz ustawień”). */
export interface GeneralSettings {
  modules: Record<ModuleId, boolean>
  /** „Czego nie używasz?” (D1130, `model/features.ts`): the functions shown – only the views read them, never the engine. */
  features: Features
  /** The water reminder every this many minutes (at a transition after 2/3 of it). */
  waterEveryMin: number
  /** The break proposal after this much continuous work (0 = off), and the break's length. */
  breakAfterMin: number
  breakMin: number
  /** The solitude suggestion after contact longer than this (0 = off). */
  solitudeAfterMin: number
  /** The morning plan's card of due dates (D409): the sprawy due within this many days after today (2: today to the day after). */
  deadlineDays: number
  /** The most blocks at once in a group of parallel blocks (D476, D492): one more dropped on the group stands right after it. */
  parallelMax: number
  /**
   * „Podpowiedzi długości z historii” (N6, D569, D625): by „Długość” of a block and „Szacunek” of a sprawa „zwykle trwa … · Przyjmij” when
   * the median of at least `durationHintBlocks` blocks finished in 90 days differs from the value by `durationHintPct` % and by
   * `durationHintMin` minutes (both). Only a hint of the window – no engine reads it, so it works at once.
   */
  durationHints: boolean
  /** D1111: „Check-in „jak zwykle” przyjmuje się sam” – off by default. */
  checkinAuto: boolean
  durationHintBlocks: number
  durationHintPct: number
  durationHintMin: number
}

export const GENERAL_RANGES = {
  waterEveryMin: [15, 120],
  breakAfterMin: [30, 240],
  breakMin: [5, 60],
  solitudeAfterMin: [10, 180],
  deadlineDays: [1, 7],
  parallelMax: [1, 5],
  durationHintBlocks: [3, 30],
  durationHintPct: [5, 100],
  durationHintMin: [5, 60]
} as const

export const DEFAULT_GENERAL: GeneralSettings = {
  modules: { energy: true, requests: true, projects: true, game: true, water: true },
  features: ALL_FEATURES,
  waterEveryMin: 45,
  breakAfterMin: 90,
  breakMin: 15,
  solitudeAfterMin: 30,
  deadlineDays: 2,
  parallelMax: 3,
  checkinAuto: false,
  durationHints: true,
  durationHintBlocks: 5,
  durationHintPct: 20,
  durationHintMin: 10
}

/** What a category is called and how it looks; its rules are dated settings (RulesSettings.categories). */
export interface CategoryMeta {
  name: string
  /** One of CATEGORY_COLORS; null: the colour of its class. */
  color: string | null
  archived: boolean
  /** The calendar it belongs to (D419, `model/calendars.ts`); none: „Moje”. Present only when the file names one. */
  calendar?: string
  /** Its category in the tree (D510, `model/categoryTree.ts`); none: its group of D510, else „Inne”. Present only when the file names one. */
  group?: string
}

export interface Person {
  id: string
  name: string
  archived: boolean
}

export interface RdFile {
  schema: number
  settings: SettingsChange[]
  general: GeneralSettings
  categories: Record<string, CategoryMeta>
  /** The calendars (D419): „Moje” first, then the file's in its order; groups of categories, only the views of the window read them. */
  calendars: Calendar[]
  /**
   * The categories of the tree (D510, `model/categoryTree.ts`): the groups of D510 and the file's, by order, „Inne” last – the archived ones
   * too. Old data without them reads as the tree of D510; the engine never reads them.
   */
  categoryGroups: CategoryGroup[]
  people: Person[]
  /** The first computer's wizard finished (when, on which computer): the folder holds this app's data. */
  setup: { at: number; by: string } | null
  /**
   * The first day of the closing ritual (D320): the day the first version with its screen ran on any computer – written
   * once by the leader; earlier days close themselves „jak zapisano”. Null: none yet.
   */
  ritualFrom: string | null
  /**
   * The first day in the game (T509): the day after the first version with the game's screens ran on any computer –
   * written once by the leader; earlier days are outside the game. Null: no game yet.
   */
  gameFrom: string | null
  /**
   * The review of the calibration (spec „Kalibracja”, D119): how many times „Nie teraz” put it off (from the third on
   * the morning stops asking – it waits in the settings), the day it was done (null – not yet) and the proposals
   * approved so far (`proposalKey` – a review opened again never takes one in twice).
   */
  calibrationReview: { deferrals: number; reviewed: string | null; applied: string[] }
  /**
   * Computers forgotten in the settings (spec „Zapomnij komputer”, A3-13): by id, the „last presence” its file had when
   * it was forgotten – nobody waits for it (freezing, leading) until that presence changes (it is used again).
   */
  forgotten: Record<string, { lastPresence: number | null; at: number }>
  /** The goals of months (D356, `model/goals.ts`): by 'RRRR-MM'; a month without an entry has none. */
  goals: Record<string, MonthGoals>
  /** „×” of the line „Uzupełnij ciało” in „Kategorie” (D623): hidden for good, on every computer; absent in the file = shown. */
  bodyFillHidden: boolean
}

/** The key of a proposal of the review: its kind, category and variant – the same when counted again on the changed values. */
export const proposalKey = (kind: 'time' | 'cost', category: string, variant: string | null = null): string => `${kind}:${category}:${variant ?? ''}`

/**
 * rd.json's days written once by the leader (D320, T509): the ritual's and the game's first day. Never taken away – also
 * not by a restore of an older rd.json (its version from before them lacks them).
 */
export const WRITE_ONCE_FIELDS = ['ritualFrom', 'gameFrom'] as const
export type WriteOnceField = (typeof WRITE_ONCE_FIELDS)[number]

/**
 * Two days of a field written once that met (two leaders apart in a pause of sync): the earlier wins – the same rule on
 * every computer, never a question about a technical field (T513, A3-10). null: no such field, or not two days.
 */
export function earlierOnce(path: readonly unknown[], a: unknown, b: unknown): string | null {
  if (path.length !== 1 || !(WRITE_ONCE_FIELDS as readonly unknown[]).includes(path[0]) || !isIsoDate(a) || !isIsoDate(b)) return null
  return a <= b ? a : b
}

/**
 * rd.json's fields of the cost configurator (D732 p. 2, T3501): its draft, its scale and the hint of the last run – shared by the computers,
 * the later write wins, never a question. Each is written whole (`costWizard.<field>`); a conflict copy's merge meets them leaf by leaf.
 */
export const LATER_WINS_FIELDS = ['draft', 'scale', 'hint'] as const

/**
 * Whether a field of rd.json (its path – the field or a part of it) is one where the later write wins (T3501): the queue lays the value without
 * a question, a conflict copy keeps the file's. Only `costWizard.draft`, `.scale`, `.hint` – every other field asks as ever.
 */
export function laterWins(path: readonly unknown[]): boolean {
  return path.length >= 2 && path[0] === 'costWizard' && (LATER_WINS_FIELDS as readonly unknown[]).includes(path[1])
}

/**
 * T3534: rd.json's fields whose change alone keeps no version in the history – the cost configurator's (its draft saved every 15 s would push
 * the settings' versions out of the 40 kept, `MAX_PER_RECORD`). A change of anything else with it keeps the version as ever.
 */
export const HISTORY_QUIET_FIELDS: readonly string[] = ['costWizard']

/** Whether `before` → `after` of rd.json changes only the quiet fields (and the save stamps, `BOOKKEEPING`) – no version kept. */
export function quietChange(before: Record<string, unknown>, after: Record<string, unknown>): boolean {
  let quiet = false
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (deepEqual(before[k], after[k]) || BOOKKEEPING.has(k)) continue
    if (!HISTORY_QUIET_FIELDS.includes(k)) return false
    quiet = true
  }
  return quiet
}

/**
 * An older rd.json (`older`, from a backup or the history) as it is restored over the one now (`now`) – the fields a
 * restore never takes away nor back: the days written once stay as they are, and the calibration review's state is
 * joined – the more „Nie teraz”, the later review, every proposal applied – so a review done is never proposed again,
 * nor a proposal applied twice (T511, A3-02).
 */
export function keptOnRestore(now: Record<string, unknown>, older: Record<string, unknown>): Record<string, unknown> {
  const out = { ...older }
  for (const k of WRITE_ONCE_FIELDS) if (now[k] !== undefined) out[k] = now[k]
  // „×” of „Uzupełnij ciało” (D623) is for good: an older rd.json does not bring the line back.
  if (now.bodyFillHidden === true) out.bodyFillHidden = true
  if (now.calibrationReview !== undefined) {
    const a = calibrationReviewFrom(now.calibrationReview)
    const b = calibrationReviewFrom(older.calibrationReview)
    const reviewed = a.reviewed && b.reviewed ? (a.reviewed > b.reviewed ? a.reviewed : b.reviewed) : (a.reviewed ?? b.reviewed)
    out.calibrationReview = { ...(isPlain(now.calibrationReview) ? now.calibrationReview : {}), deferrals: Math.max(a.deferrals, b.deferrals), reviewed, applied: [...new Set([...a.applied, ...b.applied])] }
  }
  return out
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const intIn = (v: unknown, [min, max]: readonly [number, number], fallback: number): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback

/** `breakAfterMin` and `solitudeAfterMin` take 0 for „off” besides their range. */
const intOrOff = (v: unknown, range: readonly [number, number], fallback: number): number => (v === 0 ? 0 : intIn(v, range, fallback))

export function generalFrom(v: unknown): GeneralSettings {
  const r = isPlain(v) ? v : {}
  const m = isPlain(r.modules) ? r.modules : {}
  const modules = Object.fromEntries(MODULES.map((id) => [id, typeof m[id] === 'boolean' ? (m[id] as boolean) : DEFAULT_GENERAL.modules[id]])) as Record<ModuleId, boolean>
  return {
    modules,
    features: featuresFrom(r.features),
    waterEveryMin: intIn(r.waterEveryMin, GENERAL_RANGES.waterEveryMin, DEFAULT_GENERAL.waterEveryMin),
    breakAfterMin: intOrOff(r.breakAfterMin, GENERAL_RANGES.breakAfterMin, DEFAULT_GENERAL.breakAfterMin),
    breakMin: intIn(r.breakMin, GENERAL_RANGES.breakMin, DEFAULT_GENERAL.breakMin),
    solitudeAfterMin: intOrOff(r.solitudeAfterMin, GENERAL_RANGES.solitudeAfterMin, DEFAULT_GENERAL.solitudeAfterMin),
    deadlineDays: intIn(r.deadlineDays, GENERAL_RANGES.deadlineDays, DEFAULT_GENERAL.deadlineDays),
    parallelMax: intIn(r.parallelMax, GENERAL_RANGES.parallelMax, DEFAULT_GENERAL.parallelMax),
    checkinAuto: typeof r.checkinAuto === 'boolean' ? r.checkinAuto : DEFAULT_GENERAL.checkinAuto,
    durationHints: typeof r.durationHints === 'boolean' ? r.durationHints : DEFAULT_GENERAL.durationHints,
    durationHintBlocks: intIn(r.durationHintBlocks, GENERAL_RANGES.durationHintBlocks, DEFAULT_GENERAL.durationHintBlocks),
    durationHintPct: intIn(r.durationHintPct, GENERAL_RANGES.durationHintPct, DEFAULT_GENERAL.durationHintPct),
    durationHintMin: intIn(r.durationHintMin, GENERAL_RANGES.durationHintMin, DEFAULT_GENERAL.durationHintMin)
  }
}

/**
 * The palette of category colours: warm, muted hues that keep the text readable on a block (the contrast test goes
 * through each, theme.ts). The classes' own colours come first.
 */
export const CATEGORY_COLORS = BLOCK_COLORS

/** The colour of a class (praca – lampka, życie i opieka – lawenda, wolne – morski), as the bar and the icon (D225). */
export const CLASS_COLORS = { work: '#F2B66D', life: '#B49FCC', free: '#79AFAB' } as const

function categoriesFrom(v: unknown): Record<string, CategoryMeta> {
  const out: Record<string, CategoryMeta> = {}
  for (const c of DEFAULT_CATEGORIES) out[c.id] = { name: c.name, color: null, archived: false }
  if (!isPlain(v)) return out
  for (const [id, x] of Object.entries(v)) {
    if (!isPlain(x)) continue
    const before = out[id]
    const name = typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : before?.name
    if (!name) continue
    const calendar = categoryCalendarFrom(x.calendar)
    out[id] = {
      name,
      color: typeof x.color === 'string' && (CATEGORY_COLORS as readonly string[]).includes(x.color) ? x.color : (before?.color ?? null),
      archived: x.archived === true,
      ...(calendar ? { calendar } : {}),
      ...(typeof x.group === 'string' && x.group ? { group: x.group } : {})
    }
  }
  return out
}

function peopleFrom(v: unknown): Person[] {
  const out: Person[] = []
  for (const x of Array.isArray(v) ? v : []) {
    if (!isPlain(x) || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string' || !x.name.trim()) continue
    if (out.some((p) => p.id === x.id)) continue
    out.push({ id: x.id, name: x.name.trim().slice(0, 60), archived: x.archived === true })
  }
  return out
}

/** rd.json as read (missing: the defaults – the app never writes them unless you change something). */
export function rdFrom(v: unknown): RdFile {
  const r = isPlain(v) ? v : {}
  // A list of changes (E1), or a map by id.
  const rawChanges = Array.isArray(r.settings) ? r.settings : isPlain(r.settings) ? Object.entries(r.settings).map(([id, x]) => (isPlain(x) ? { id, ...x } : x)) : []
  const settings = rawChanges.map(changeFrom).filter((c): c is SettingsChange => !!c)
  settings.sort(changeOrder)
  const setup = isPlain(r.setup) && typeof r.setup.at === 'number' && typeof r.setup.by === 'string' ? { at: r.setup.at, by: r.setup.by } : null
  return {
    schema: typeof r.schema === 'number' && Number.isInteger(r.schema) ? r.schema : RD_SCHEMA,
    settings,
    general: generalFrom(r.general),
    categories: categoriesFrom(r.categories),
    calendars: calendarsFrom(r.calendars),
    categoryGroups: categoryGroupsFrom(r.categoryGroups),
    people: peopleFrom(r.people),
    setup,
    ritualFrom: isIsoDate(r.ritualFrom) ? r.ritualFrom : null,
    gameFrom: isIsoDate(r.gameFrom) ? r.gameFrom : null,
    calibrationReview: calibrationReviewFrom(r.calibrationReview),
    forgotten: forgottenFrom(r.forgotten),
    goals: goalsFrom(r.goals),
    bodyFillHidden: r.bodyFillHidden === true
  }
}

function forgottenFrom(v: unknown): RdFile['forgotten'] {
  const out: RdFile['forgotten'] = {}
  if (!isPlain(v)) return out
  for (const [id, x] of Object.entries(v)) {
    if (!id || !isPlain(x) || typeof x.at !== 'number' || !Number.isFinite(x.at)) continue
    out[id] = { lastPresence: typeof x.lastPresence === 'number' && Number.isFinite(x.lastPresence) ? x.lastPresence : null, at: x.at }
  }
  return out
}

export function calibrationReviewFrom(v: unknown): RdFile['calibrationReview'] {
  const r = isPlain(v) ? v : {}
  return {
    deferrals: typeof r.deferrals === 'number' && Number.isInteger(r.deferrals) && r.deferrals >= 0 ? r.deferrals : 0,
    reviewed: isIsoDate(r.reviewed) ? r.reviewed : null,
    applied: Array.isArray(r.applied) ? r.applied.filter((x): x is string => typeof x === 'string') : []
  }
}

/** The name of a category for the interface (an unknown id: the id is never shown – „kategoria usunięta”). */
export function categoryName(rd: Pick<RdFile, 'categories'>, id: string): string {
  return rd.categories[id]?.name ?? 'kategoria usunięta'
}

/** D1003: the word for a request without a person (the filter, the counter, the ritual, the names – one place). */
export const NO_PERSON_WORD = 'bez osoby'

export function personName(rd: Pick<RdFile, 'people'>, id: string | null): string {
  if (!id) return NO_PERSON_WORD
  return rd.people.find((p) => p.id === id)?.name ?? 'osoba usunięta'
}
