/**
 * Plans (spec „Bloki”, „Typy dni i szablony”): templates of a day type and weekday, the plan of lectures as recurring
 * fixed blocks, and a day's own edits (days/RRRR/RRRR-MM-DD.json – only your changes; facts like starts and the approved
 * boundary live only in the log). Times are logical minutes of the day. Records are read tolerantly: a broken field
 * falls back, a broken block is left out (and reported), unknown fields stay in the file – also the marks of a block an
 * older version wrote (`tag` – „druga zmiana”, „analiza tygodniowa” – and `waitUntilMin`, D467): never read, kept as written.
 */
import { isIsoDate } from '../time/zone'
import { NOTE_MAX } from './note'
import { poolCostsFrom, sameCosts } from './blockCosts'
import { regenAfterFrom, ROUTINE_CATEGORY, startingBody, type Costs, type RegenAfter } from './categories'
import { DAY_TYPES, isSessionMarket, isZone, type DayTypeId, type SessionChoice, type SessionMarket } from './settings'
import { routineStepsEntries, type RoutineStepsEntry } from './routineSteps'
import { doneSetFrom, stepsFrom, type Step } from './steps'
import { WORSE_DAY_KEY, worseDayMarkFrom, type WorseDayMark } from './worseDay'

/**
 * A block of a template that is a session (D511, D515, `model/templateSessions.ts`): its hour is Polish time as usual (as the
 * axis of „Szablony” shows it), kept „według czasu” of `zone` – New York, London or Poland – so it moves with that zone's
 * clock; `markets` – whose holidays and early closes concern it; `days` – the answer of each weekday (Monday first): „tak” –
 * the day has it, „pytaj” – the morning asks („pytaj rano”), „nie” – none (a weekday the template does not make – no
 * meaning). `id` – the session's own id when the entry's block has another one (an ordinary block of the template has the
 * session's, T1406); none – the block's. Only in templates: a day's block of it is a session of origin „session”
 * (`sessionBlock`), without the field.
 */
export interface BlockSession {
  zone: string
  markets: SessionMarket[]
  days: SessionChoice[]
  id?: string
}

/** Every weekday „tak” – a session new in a template (T1404). */
export const ALL_DAYS_YES: readonly SessionChoice[] = ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes']

const isChoice = (v: unknown): v is SessionChoice => v === 'yes' || v === 'no' || v === 'ask'

/**
 * The field „według czasu” of a block as read from a file: a zone the calendar knows, else none (an ordinary block). Its
 * days: seven answers, a broken one „tak”; none at all – „tak” every day, or „pytaj” where the file has the „pytaj rano” of
 * a working build before D515 (`ask`, T1400).
 */
export function blockSessionFrom(v: unknown): BlockSession | null {
  if (!isPlain(v) || !isZone(v.zone)) return null
  const fill: SessionChoice = v.ask === true ? 'ask' : 'yes'
  const days = Array.isArray(v.days) && v.days.length === 7 ? v.days.map((x) => (isChoice(x) ? x : 'yes')) : ALL_DAYS_YES.map(() => fill)
  const id = typeof v.id === 'string' && v.id ? { id: v.id } : {}
  return { zone: v.zone, markets: Array.isArray(v.markets) ? [...new Set(v.markets.filter(isSessionMarket))] : [], days, ...id }
}

/** The session a template's block is (D511): its own id (`BlockSession.id`), else the block's. */
export const sessionIdOf = (b: Pick<PlanBlock, 'id' | 'session'>): string => b.session?.id ?? b.id

/** A template's block that is a session (`isSessionEntry`). */
export type SessionEntry = PlanBlock & { session: BlockSession; startMin: number }

/**
 * The one rule of what a session of a template is (D511, T1416): a block with the field „według czasu” and its own hour –
 * whatever its category (the field goes with a category of sessions in „Szablony”, `templateBlockPatch`; a category whose
 * kind changed later keeps its sessions). The day, the move, the attachments, the markets and the axis of „Szablony” ask it.
 */
export const isSessionEntry = (b: PlanBlock): b is SessionEntry => !!b.session && b.startMin != null

/**
 * What a template's session gives its day's block (T1419): the fields `sessionBlock` reads – a session of a day's snapshot
 * (`SessionDef.block`) carries nothing else of the entry (its hour, field, anchor …).
 */
export interface SessionBlockFields {
  categoryId: string
  variantId: string | null
  background: boolean | null
  costs: PlanBlock['costs']
  bgCostPct: number | null
  note: string
  name: string | null
  routine: string | null
  steps: Step[]
  /** D1083 (T6250): the entry's own „Zaczyna i kończy się sam” – its day's session has it (absent – the subcategory's). */
  autoStart?: boolean
}

export function sessionBlockFields(b: PlanBlock): SessionBlockFields {
  const own = selfRunFrom(b).autoStart
  return {
    categoryId: b.categoryId,
    variantId: b.variantId,
    background: b.background,
    costs: b.costs,
    bgCostPct: b.bgCostPct,
    note: b.note,
    name: b.name,
    routine: b.routine,
    steps: b.steps,
    // T6251: the day's snapshot is written to the log – with the mirror an older version reads.
    ...(own !== undefined ? selfRunJson(own) : {})
  }
}

/** The fields of a session's block as read from a snapshot (a whole block an earlier build wrote reads the same), null – none. */
export function sessionBlockFieldsFrom(v: unknown): SessionBlockFields | null {
  if (!isPlain(v) || typeof v.categoryId !== 'string' || !v.categoryId) return null
  const variantId = typeof v.variantId === 'string' && v.variantId ? v.variantId : null
  return {
    categoryId: v.categoryId,
    variantId,
    background: typeof v.background === 'boolean' ? v.background : null,
    costs: ownCostsFrom(v.costs, v.categoryId, variantId),
    bgCostPct: intIn(v.bgCostPct, 0, 100),
    note: str(v.note).slice(0, NOTE_MAX),
    name: blockNameFrom(v.name),
    routine: typeof v.routine === 'string' && v.routine ? v.routine : null,
    steps: stepsFrom(v.steps),
    ...selfRunFrom(v)
  }
}

export interface PlanBlock {
  id: string
  categoryId: string
  variantId: string | null
  /** Planned start, a logical minute; null with an anchor. */
  startMin: number | null
  /** Starts at the real end of this block (e.g. journaling „po sesji NY”), without a transition buffer. */
  anchor: string | null
  durationMin: number
  /** Fixed blocks keep their start; flexible ones keep their order and follow the real end of the one before. */
  fixed: boolean
  /** Planned in the background (null: from the category). */
  background: boolean | null
  /** Its own costs instead of the category's (four pools – D520; a file of an older version without the body: T1520). */
  costs: Costs | null
  /**
   * Its own share of the cost in the background, 0–100 % (null: the setting) – counted only for a block begun before 1.38.1 (D654); since D650, D651
   * every block in the background costs whole.
   */
  bgCostPct: number | null
  /**
   * D648: its own „Nie licz do energii” (the window of its tile's cost) – true: not counted in the energy while not begun, in the background or
   * not; false: counted whatever its routine and subcategory say. Absent / null – as its routine, then its subcategory (only in the background).
   * Begun, it counts from the facts as any. A version without the field keeps it in the file and counts the block.
   */
  noEnergy?: boolean | null
  /**
   * D711: „Regeneracja po bloku” of its own – „auto” (by the thresholds), „zawsze”, „nigdy”; absent – its routine's, then its subcategory's
   * (`regenAfterOf`). A version without the field keeps it in the file.
   */
  regenAfter?: RegenAfter
  /**
   * D1083 (T6250): its own „Zaczyna i kończy się sam” – true (it starts and ends by itself) / false (neither); absent / null – its subcategory's,
   * else by the block (`selfRunOf`: a fixed block starts and ends by itself, a session only ends, a flexible block neither – as before 1.64). Read by
   * `selfRunFrom` (a file of 1.64–1.68 with two fields too), written with its mirror `autoEnd` (`selfRunJson`, T6251).
   */
  autoStart?: boolean | null
  note: string
  /**
   * Its own name instead of its variant's or category's (a class imported from the PDF of „zjazdy”: „<przedmiot> ·
   * <forma>”, D357); null – named as before. A version that does not know the field names it by its category.
   */
  name: string | null
  /**
   * Where it comes from: the template, the plan of lectures, the session layer, you, the import of „zjazdy” from a PDF
   * (D357: a fixed class of a „zjazd”), a series (D381: an occurrence) or a buffer of decompression (D386 – the day's plan makes it, a file
   * has one you changed); a version that does not know one reads it as yours.
   */
  origin: 'template' | 'lecture' | 'session' | 'user' | 'zjazd' | 'series' | 'decompress'
  /** The session of the session layer, the lecture series, the template block it was made from, the series' root (D381). */
  sourceId: string | null
  /** The computer that records a lecture (spec „Plan wykładów”). */
  recorder: string | null
  /** Moves you made yourself (spec „Licznik przeniesień”). */
  moves: number
  /** Requests from the queue done in this block (several chosen in the morning are one block, one contact). */
  requests: string[]
  /**
   * The task of „Sprawy” this block is for (D384: a task put on the axis – its title names the block, its end asks
   * „Zadanie zrobione?”); null – none. A version that does not know the field names the block by its category.
   */
  task: string | null
  /** The routine whose steps this block is (spec „Rutyna”). */
  routine: string | null
  /**
   * T6694: what the routines of a block put in after the fact cost when it was put in or when they were chosen for it (null – none of its own), by the routine's
   * id: the block counts it, whatever the routine costs later (D512; `addedAsPlanned`). Only such a block of a day has it, from the start ({} – none yet); the
   * first cost of a routine stays (`routineCostNoted`).
   */
  chosenRoutineCosts?: Record<string, Costs | null>
  /**
   * Its list „Kroki” (D440, `model/steps.ts`): in memory with the ticks of its day (`dayPlan` – a block of a file or a
   * template has none ticked); a version that does not know the field keeps it in the file. A block of a snapshot written
   * by such a version has none (`dayPlan` makes it an empty list).
   */
  steps: Step[]
  /** The day this block was moved from (the morning plan shows „z wczoraj”). */
  movedFrom: string | null
  /**
   * D1040 (T6053): the rest of a begun parked block as a block of another day (`restBlockOf`) – the id of the begun block it is the rest of (the first one of
   * a chain: a rest's rest keeps it), whatever days it moves through after (`isRestOf`). Present only then; a copy has none (`asCopy`).
   */
  restOf?: string
  /** A variant of a change of the plan shortened it or moved it (the game: „niezmieniony przez warianty”). */
  byVariant: boolean
  /**
   * Parallel blocks (D476, D492): the block of the plan this one stands beside – the first block of its group, the one the
   * others were dropped on; null – none. A block of a group starts with that block and keeps its own length (`engine/parallel.ts`;
   * its own `startMin` is the group's start written at the drop, for a version that does not know the field: it shows the
   * block there, one after another, and keeps the field in the file).
   */
  alongside: string | null
  /**
   * D963, D965 (T5280): a block beside another with a start of its own inside it – it starts `besideMin` minutes after its group's first block
   * and goes with it (moved, late). Counts only while `besideOf` names the block `alongside` names (`besideMinOf`): a change of `alongside`
   * by a version that does not know the two fields (or forgot them) leaves a pair that no longer counts – the block starts with its group, as
   * before D963. Both left out – it starts with its group (the default). A version that does not know them keeps them in the file.
   */
  besideOf?: string
  besideMin?: number
  /**
   * A template's session (D511, D515): „według czasu” and the answers of the weekdays – a block of a category of sessions
   * with it is the day's session; null (or left out – a block made before D511, a day's block) – none. A version that does
   * not know the field keeps it in the file and shows the block as an ordinary fixed block of its category on every day of
   * its template (T1403).
   */
  session?: BlockSession | null
  /**
   * A session of a day whose place a change of the day's type set (T1451): the type whose template gave it – a later change
   * of type moves it again or takes it out of the day's file (`typeChange.ts` `sessionMoves`); none – the morning's or yours.
   * Only on such a block (no block else gets a new field in its file).
   */
  byType?: DayTypeId
  /**
   * A buffer of decompression the day's plan has (D386, D403, T2450 – `engine/decompress.ts`, never in a file): the cost an hour of the
   * block it follows (the head's, the emotions' or the senses', the highest – its length is counted again by it after „Przedłuż”) and the
   * logical minute it ends by at the latest (the plan's bedtime). A buffer you changed is written to the day's file without it (D582: yours,
   * not counted again).
   */
  decompress?: { cost: number; untilMin: number }
  /**
   * A block of a template's version whose own cost changed from dates inside the version (D640, „Też w szablonie” in a tile's window): the
   * days before each step's `until` cost that step's cost, the days from the last one – `costs`. Only in templates (a day's block never has it –
   * `templateDayBlocks` gives the cost of its date, `templateCostsOn`); none – `costs` on every day of the version.
   */
  costsFrom?: CostsFrom
  /**
   * The same for its length (D649, „Zapisz długość na stałe w szablonie” in the panel of a day's block): the days before each step's `until` last that
   * step's `durationMin`, the days from the last one – `durationMin`. Only in templates (`templateDurationOn` in `templateDayBlocks`).
   */
  durationFrom?: DurationFrom
  /**
   * The same for its place (D1119, „Zapisz godzinę na stałe w szablonie”): the days before each step's `until` have it at that step's hour (or after /
   * beside that step's block), the days from the last one – where its own fields say. Only in templates (`templatePlaceOn` in `templateBlockFor`).
   */
  placeFrom?: PlaceFrom
  /**
   * D1119: a block put into a version from a date inside it („Zapisz blok na stałe w szablonie”) – no day before `since` has it – or taken out of it from one
   * („Odwołaj na stałe w szablonie”) – no day from `until` on. Only in templates (`templateBlockIn`); absent – on every day of the version.
   */
  since?: string
  until?: string
}

/**
 * Where a block of a template stands (D1119): its own hour, „po bloku” (`anchor`), or beside another block (`alongside`, `besideMin` minutes after it –
 * its `startMin` is then the mirror an older version reads, never its place).
 */
export interface BlockPlace {
  startMin: number | null
  anchor: string | null
  alongside: string | null
  besideMin: number
}

/** A step of a template block's place from dates (D1119): the days before `until` – and from the step before it – have it at `place`. */
export interface PlaceStep {
  until: string
  place: BlockPlace
}

/** The place of a template's block from dates (D1119): as `CostsFrom` – sorted steps, `after` the place it was written with. */
export interface PlaceFrom {
  steps: PlaceStep[]
  after: BlockPlace
}

/** A step of a template block's length from dates (D649): the days before `until` – and from the step before it – last `durationMin`. */
export interface DurationStep {
  until: string
  durationMin: number
}

/** The length of a template's block from dates (D649, T3024): as `CostsFrom` – sorted steps, `after` the `durationMin` it was written with. */
export interface DurationFrom {
  steps: DurationStep[]
  after: number
}

/** A step of a template block's cost from dates (D640): the days before `until` – and from the step before it – cost `costs` (null – „jak podkategoria”). */
export interface CostStep {
  until: string
  costs: Costs | null
}

/**
 * The cost of a template's block from dates (D640, T2971): `steps` – sorted by `until`, never two neighbours of one cost, never a last one of the
 * block's `costs` (`withCostSteps`); `after` – the `costs` it was written with: an older version, which changes `costs` without knowing the field,
 * leaves it dead – `costs` on every day (every way of this one writes the field itself: D640, its „Cofnij”, „Przelicz koszty”; the others drop it).
 */
export interface CostsFrom {
  steps: CostStep[]
  after: Costs | null
}

/** Two own costs of a block are the same (null – none: „jak podkategoria”). */
export const sameOwnCosts = (a: Costs | null, b: Costs | null): boolean => (a == null || b == null ? a === b : sameCosts(a, b))

/**
 * The steps of a block's cost from dates that hold (D640; written with its present `costs` – none when an older version changed them) and reach the
 * days from `from` (left out – every one): a step that ends by `from` says nothing of those days.
 */
export function costSteps(b: Pick<PlanBlock, 'costs' | 'costsFrom'>, from?: string): CostStep[] {
  const f = b.costsFrom
  if (!f || !sameOwnCosts(f.after, b.costs)) return []
  return from == null ? f.steps : f.steps.filter((s) => s.until > from)
}

/**
 * The own cost a block of a template's version gives the day `date` (D640): the cost of the first step it is before, else `costs`. The one reader of
 * the field for a day – every way a version's block becomes a block of a day goes through `templateDayBlocks`.
 */
export function templateCostsOn(b: Pick<PlanBlock, 'costs' | 'costsFrom'>, date: string): Costs | null {
  for (const s of costSteps(b)) if (date < s.until) return s.costs
  return b.costs
}

/**
 * The block with its own cost `costs` and the steps before it (D640): sorted, neighbours of one cost joined, the last ones of `costs` dropped (they say
 * nothing); none left – no field. One rule for every write of the field.
 */
export function withCostSteps<B extends PlanBlock>(b: B, costs: Costs | null, steps: readonly CostStep[]): B {
  const out: CostStep[] = []
  for (const s of [...steps].sort((x, y) => (x.until < y.until ? -1 : x.until > y.until ? 1 : 0))) {
    const last = out.at(-1)
    if (last && last.until === s.until) continue
    if (last && sameOwnCosts(last.costs, s.costs)) out[out.length - 1] = { until: s.until, costs: s.costs }
    else out.push({ until: s.until, costs: s.costs })
  }
  while (out.length && sameOwnCosts(out.at(-1)!.costs, costs)) out.pop()
  const { costsFrom: _old, ...rest } = b
  return (out.length ? { ...rest, costs, costsFrom: { steps: out, after: costs } } : { ...rest, costs }) as B
}

/** A template's block with one own cost on every day of its version (any change of its cost but D640's – the template's page, a group's, a copy): its steps go. */
export const withOwnTemplateCosts = <B extends PlanBlock>(b: B, costs: Costs | null): B => withCostSteps(b, costs, [])

/** The steps of a block's length from dates that hold (D649; written with its present `durationMin`) and reach the days from `from` (left out – every one). */
export function durationSteps(b: Pick<PlanBlock, 'durationMin' | 'durationFrom'>, from?: string): DurationStep[] {
  const f = b.durationFrom
  if (!f || f.after !== b.durationMin) return []
  return from == null ? f.steps : f.steps.filter((s) => s.until > from)
}

/** The length a block of a template's version has on the day `date` (D649): the first step it is before, else `durationMin` – read in `templateDayBlocks`. */
export function templateDurationOn(b: Pick<PlanBlock, 'durationMin' | 'durationFrom'>, date: string): number {
  for (const s of durationSteps(b)) if (date < s.until) return s.durationMin
  return b.durationMin
}

/** The block with its length `durationMin` and the steps before it (D649) – the rule of `withCostSteps`: sorted, joined, the last ones of the length dropped. */
export function withDurationSteps<B extends PlanBlock>(b: B, durationMin: number, steps: readonly DurationStep[]): B {
  const out: DurationStep[] = []
  for (const s of [...steps].sort((x, y) => (x.until < y.until ? -1 : x.until > y.until ? 1 : 0))) {
    const last = out.at(-1)
    if (last && last.until === s.until) continue
    if (last && last.durationMin === s.durationMin) out[out.length - 1] = { until: s.until, durationMin: s.durationMin }
    else out.push({ until: s.until, durationMin: s.durationMin })
  }
  while (out.length && out.at(-1)!.durationMin === durationMin) out.pop()
  const { durationFrom: _old, ...rest } = b
  return (out.length ? { ...rest, durationMin, durationFrom: { steps: out, after: durationMin } } : { ...rest, durationMin }) as B
}

/** A template's block with one length on every day of its version (its page, a copy): its steps of length go. */
export const withOwnTemplateDuration = <B extends PlanBlock>(b: B, durationMin: number): B => withDurationSteps(b, durationMin, [])

type Placed = Pick<PlanBlock, 'startMin' | 'anchor' | 'alongside' | 'besideOf' | 'besideMin'>

/** Where the block stands by its own fields (D1119; a block of a snapshot of an older version may lack `alongside`). */
export const placeOf = (b: Placed): BlockPlace => ({ startMin: b.anchor ? null : b.startMin, anchor: b.anchor ?? null, alongside: b.alongside ?? null, besideMin: besideMinOf(b) })

/** Two places are one (D1119): the hour says nothing of a block „po bloku” nor of one beside another (its mirror). */
export const samePlace = (a: BlockPlace, b: BlockPlace): boolean =>
  a.anchor === b.anchor && a.alongside === b.alongside && a.besideMin === b.besideMin && (a.anchor != null || a.alongside != null || a.startMin === b.startMin)

/** Two steps of a place are one (T6675): the hour of one beside another counts too – a day without that block has it there. */
export const sameStep = (a: BlockPlace, b: BlockPlace): boolean => samePlace(a, b) && (a.anchor != null || a.startMin === b.startMin)

/** The block put at `place` (its steps of place stay as they are). */
function atPlace<B extends PlanBlock>(b: B, place: BlockPlace): B {
  const { besideOf: _of, besideMin: _min, ...rest } = b
  return { ...rest, startMin: place.startMin, anchor: place.anchor, alongside: place.alongside, ...(place.alongside != null && place.besideMin > 0 ? { besideOf: place.alongside, besideMin: place.besideMin } : {}) } as B
}

/** The steps of a block's place from dates that hold (D1119; written with its present place) and reach the days from `from` (left out – every one). */
export function placeSteps(b: Placed & Pick<PlanBlock, 'placeFrom'>, from?: string): PlaceStep[] {
  const f = b.placeFrom
  if (!f || !samePlace(f.after, placeOf(b))) return []
  return from == null ? f.steps : f.steps.filter((s) => s.until > from)
}

/** Where a block of a template's version stands on the day `date` (D1119): the first step it is before, else its own place. */
export function templatePlaceOn(b: Placed & Pick<PlanBlock, 'placeFrom'>, date: string): BlockPlace {
  for (const s of placeSteps(b)) if (date < s.until) return s.place
  return placeOf(b)
}

/** The block at `place` with the steps before it (D1119) – the rule of `withCostSteps`: sorted, joined, the last ones of the place dropped. */
export function withPlaceSteps<B extends PlanBlock>(b: B, place: BlockPlace, steps: readonly PlaceStep[]): B {
  const out: PlaceStep[] = []
  for (const s of [...steps].sort((x, y) => (x.until < y.until ? -1 : x.until > y.until ? 1 : 0))) {
    const last = out.at(-1)
    if (last && last.until === s.until) continue
    if (last && sameStep(last.place, s.place)) out[out.length - 1] = { until: s.until, place: s.place }
    else out.push({ until: s.until, place: s.place })
  }
  while (out.length && sameStep(out.at(-1)!.place, place)) out.pop()
  const { placeFrom: _old, ...rest } = atPlace(b, place)
  return (out.length ? { ...rest, placeFrom: { steps: out, after: place } } : rest) as B
}

/** A template's block at one place on every day of its version (any change of its place but D1119's – the template's page, a group's, a copy): its steps of place go. */
export const withOwnTemplatePlace = <B extends PlanBlock>(b: B): B => (b.placeFrom ? withPlaceSteps(b, placeOf(b), []) : b)

const PLACE_KEYS = ['startMin', 'anchor', 'alongside', 'besideOf', 'besideMin'] as const satisfies ReadonlyArray<keyof PlanBlock>

/**
 * A template's block with a change `patch` made where the day `on` shows it (D1119 – the page of the template, its axis): a change of its place is its one
 * place on every day of the version – over the place it has on `on`, its steps of place gone; any other change leaves them.
 */
export const patchedPlace = <B extends PlanBlock>(b: B, patch: Partial<PlanBlock>, on: string): B =>
  ({ ...(b.placeFrom && PLACE_KEYS.some((k) => k in patch) ? withPlaceSteps(b, templatePlaceOn(b, on), []) : b), ...patch }) as B

/** The block where the day `date` has it (D1119 – the page of the template shows the day of its axis); its other fields as they are. */
export const templateBlockPlaced = (b: PlanBlock, date: string): PlanBlock => (b.placeFrom ? atPlace(b, templatePlaceOn(b, date)) : b)

/** The day `date` has the block of the version in force on it (D1119): not before it was put in, not from the date it is taken out. */
export const templateBlockIn = (b: Pick<PlanBlock, 'since' | 'until'>, date: string): boolean => (b.since == null || b.since <= date) && (b.until == null || date < b.until)

/**
 * The block of a version as the day `date` has it: its own cost (D640), length (D649) and place (D1119) of that date, none of the dated fields – null: the
 * day does not have it (`templateBlockIn`). Its ids are the version's. The one reader of the dated fields for a day (`templateDayBlocks`).
 */
export function templateBlockFor(b: PlanBlock, date: string): PlanBlock | null {
  if (!templateBlockIn(b, date)) return null
  const { costsFrom: _costs, durationFrom: _lengths, placeFrom: _places, since: _since, until: _until, ...own } = b
  return { ...(b.placeFrom ? atPlace(own, templatePlaceOn(b, date)) : own), costs: templateCostsOn(b, date), durationMin: templateDurationOn(b, date) }
}

/** The blocks of a version on the day `date`, as that day has them (`templateBlockFor`) – with the version's ids. */
export const templateBlocksOn = (v: Pick<TemplateVersion, 'blocks'>, date: string): PlanBlock[] => v.blocks.flatMap((b) => templateBlockFor(b, date) ?? [])

/**
 * A template's block as a copy of its version from `from` holds it (D640, D649, D1119): the steps of cost, of length and of place that end by `from` – and
 * a date it was put in by then – say nothing of its days – they go (a dead split too).
 */
export function blockFromDate<B extends PlanBlock>(b: B, from: string): B {
  let out = b
  if (out.costsFrom) {
    const steps = costSteps(out, from)
    if (steps.length !== out.costsFrom.steps.length || !sameOwnCosts(out.costsFrom.after, out.costs)) out = withCostSteps(out, out.costs, steps)
  }
  if (out.durationFrom) {
    const steps = durationSteps(out, from)
    if (steps.length !== out.durationFrom.steps.length || out.durationFrom.after !== out.durationMin) out = withDurationSteps(out, out.durationMin, steps)
  }
  if (out.placeFrom) {
    const steps = placeSteps(out, from)
    if (steps.length !== out.placeFrom.steps.length || !samePlace(out.placeFrom.after, placeOf(out))) out = withPlaceSteps(out, placeOf(out), steps)
  }
  if (out.since != null && out.since <= from) {
    const { since: _past, ...rest } = out
    out = rest as B
  }
  return out
}

/**
 * The block as this version writes it to its template's file (D640, D649, D1119, T3025): a split left dead (its `after` no longer the block's value – a change
 * by another way, an older version) goes; a live one stays as it is.
 */
export function withoutDeadSplits<B extends PlanBlock>(b: B): B {
  let out = b
  if (out.costsFrom && !sameOwnCosts(out.costsFrom.after, out.costs)) {
    const { costsFrom: _dead, ...rest } = out
    out = rest as B
  }
  if (out.durationFrom && out.durationFrom.after !== out.durationMin) {
    const { durationFrom: _dead, ...rest } = out
    out = rest as B
  }
  if (out.placeFrom && !samePlace(out.placeFrom.after, placeOf(out))) {
    const { placeFrom: _dead, ...rest } = out
    out = rest as B
  }
  return out
}

export interface TemplateVersion {
  /** The version applies from this date (a change of a template applies from a date, by default tomorrow). */
  from: string
  blocks: PlanBlock[]
  /** From this version on the template may override its type's budget and maximum. */
  budgetMin: number | null
  maxMin: number | null
  /**
   * A version made after the move of the layer of sessions (D511, T1413): the move's date – the move writes it into every
   * version from its date, and a new version made from one that has it (a copy of the version in force) keeps it. A version
   * of a moved template from the move's date on without it was made from a view before the move (a computer offline, a
   * version before D511): the leader gives it its entries (`staleVersionFixes`), the day till then the layer (`daySettingsOf`).
   */
  sessionsMoved?: string
}

export interface Template {
  id: string
  name: string
  dayType: DayTypeId
  /** 1 = Monday … 7 = Sunday; empty = the type's default template (the fallback). */
  weekdays: number[]
  versions: TemplateVersion[]
  archived: boolean
  /**
   * The template was written by the move of the layer of sessions (D511, `model/sessionMigration.ts`): its date. Only
   * there; a day of a template the move wrote whose file lacks it (OneDrive brought rd.json first) is made as before the
   * move (`daySettingsOf`, T1405).
   */
  sessionsMoved?: string
}

/** A series of the plan of lectures: cyclic fixed blocks (spec „Plan wykładów”). */
export interface LectureSeries {
  id: string
  name: string
  categoryId: string
  variantId: string | null
  weekday: number
  startMin: number
  durationMin: number
  from: string
  to: string
  /** Dates without the lecture. */
  exceptions: string[]
  recorder: string | null
  background: boolean | null
  archived: boolean
}

/** The answer `asked.lateWake` „Wstałem teraz” writes (D1113): the morning has moved – nothing asks of it nor offers it again that day. */
export const LATE_WAKE_NOW = 'now'

/**
 * Your edits of a day: the type planned for it, its own wake time, the session answers, blocks you added or changed
 * (a block of the template changed or cancelled keeps the template block's derived id) and blocks moved away.
 */
export interface DayFile {
  schema: 1
  date: string
  dayType: DayTypeId | null
  wakeMin: number | null
  /** Per session of the layer: kept or not on this day (an answer to „pytaj”, or a change). */
  sessions: Record<string, 'yes' | 'no'>
  /** Blocks of this day: new ones whole, changes of the snapshot's blocks as whole blocks too. */
  blocks: PlanBlock[]
  /** Blocks of the snapshot cancelled for this day. */
  cancelled: string[]
  /** Blocks moved to another day (id → date); their ids stay. */
  movedTo: Record<string, string>
  /**
   * D1040 (T5943): begun blocks parked whose rest went to another day (id → that date) – „Przenieś na…”, „Inny dzień” of the ritual, the move at 04:00;
   * the block stays on this day with its runs, the rest is a block of that day (`engine/parked.ts` `restBlockId`). Present only then; unknown to older
   * versions (kept in the file).
   */
  restMoved?: Record<string, string>
  /**
   * D1051 (T5951): the blocks of this day's list „Zaparkowane” the move at 04:00 took to another day (id → where it went: the day, its id there – the same,
   * or `restBlockId` of a begun one –, what waited of it, its counter after the move, parked by „Koniec pracy”) – the ritual done after 04:00 still has
   * their rows. Present only then; unknown to older versions (kept in the file).
   */
  carried?: Record<string, CarriedEntry>
  /**
   * Questions asked once for this day and their answers (e.g. „lateWake” → „yes”, „holiday” → „no”): a question
   * answered on any computer is never asked again. `lateWake` = `LATE_WAKE_NOW`: the morning moved by „Wstałem teraz” (D1113).
   */
  asked: Record<string, string>
  /** The steps ticked off on this day (D440, T786): block id → its ticked step ids (in the file a map block → step → true). */
  stepsDone: Record<string, string[]>
  /**
   * The lists of its blocks' routines the day keeps (D473, T1100: written at the first tick or the version picked – `model/
   * routineSteps.ts`); a block not in it shows its routine as the routine is now. Unknown to older versions (kept in the file).
   */
  routineSteps?: Record<string, RoutineStepsEntry>
  /** „Gorszy dzień” accepted for this day (D570, D587; `model/worseDay.ts`) – present only then. Unknown to older versions (kept in the file). */
  worseDay?: WorseDayMark
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const intIn = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null)

/**
 * A block of its day's own layers (D401, D424, T980): a session of the layer, a lecture of the plan, a class of a „zjazd” –
 * never a series, never moved to another day with the block it is anchored to. The one structural rule.
 */
export const layerKept = (b: Pick<PlanBlock, 'origin'>): boolean => b.origin === 'session' || b.origin === 'lecture' || b.origin === 'zjazd'

/** Logical minutes a plan may use: 04:00 to 03:59 of the night after. */
export const PLAN_MIN = 240
export const PLAN_MAX = 1679

/** The longest block (minutes): a planned length, one „Przedłuż”, one shortening, an exchange – the one limit. */
export const MAX_BLOCK_MIN = 24 * 60
/** A block on the axis (D305, D365): its start and its edges move in steps of 5 min. */
export const DRAG_STEP_MIN = 5
/** The shortest block a drag of its edge leaves (D365) – the field „Długość” takes from 1 min. */
export const MIN_BLOCK_MIN = 5
/** The longest own name of a block. */
export const BLOCK_NAME_MAX = 120
/** A block's own name as read from a file or a log (D430, D431): trimmed, at most `BLOCK_NAME_MAX`; anything else or empty – none. */
export const blockNameFrom = (v: unknown): string | null => (typeof v === 'string' ? v.trim().slice(0, BLOCK_NAME_MAX) || null : null)
/** The requests of a block as read from a file or a log: their ids, each once, at most 50. */
export const requestIdsFrom = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x))].slice(0, 50) : [])

/**
 * A block's own cost as a file holds it: the schema's range of a pool's cost (`RANGES.cost`, `poolCostsFrom`), as the settings' categories
 * read it; written before the body (D520, ≤ 1.26 – three pools) – the body of its subcategory and variant's starting cost (T1520).
 */
export const ownCostsFrom = (v: unknown, categoryId: unknown, variantId: unknown): PlanBlock['costs'] =>
  isPlain(v) ? poolCostsFrom(v, startingBody(typeof categoryId === 'string' ? categoryId : null, typeof variantId === 'string' ? variantId : null)) : null

/** T6694: a path of `PlanBlock.chosenRoutineCosts` in a day's file – chosen on two computers at once, the later write wins, never a question. */
export const isChosenCost = (path: readonly unknown[]): boolean => path[0] === 'blocks' && path[2] === 'chosenRoutineCosts'

/** The name a buffer of decompression got before D712 – read as none (the block named as any of Regeneracja). */
export const OLD_BUFFER_NAME = 'Dekompresja'

/** A block from a file, or null when it cannot be one (no id, no category, no start nor anchor, no length). */
export function planBlockFrom(v: unknown, origin: PlanBlock['origin'] = 'user'): PlanBlock | null {
  if (!isPlain(v) || typeof v.id !== 'string' || !v.id || typeof v.categoryId !== 'string' || !v.categoryId) return null
  const startMin = intIn(v.startMin, PLAN_MIN, PLAN_MAX)
  const anchor = typeof v.anchor === 'string' && v.anchor ? v.anchor : null
  const durationMin = intIn(v.durationMin, 1, MAX_BLOCK_MIN)
  if ((startMin == null && !anchor) || durationMin == null) return null
  const origins = ['template', 'lecture', 'session', 'user', 'zjazd', 'series', 'decompress']
  // D712: a buffer of decompression a file holds (put in by „Wstaw” of 1.42, changed or begun before) is a block of Regeneracja as any – yours, named
  // by its way or its category (its starting name „Dekompresja” gone), of its own length; the file is not written again for it.
  const buffer = v.origin === 'decompress'
  const variantId = typeof v.variantId === 'string' && v.variantId ? v.variantId : null
  return {
    id: v.id,
    categoryId: v.categoryId,
    variantId,
    startMin: anchor ? null : startMin,
    anchor,
    durationMin,
    fixed: v.fixed === true,
    background: typeof v.background === 'boolean' ? v.background : null,
    costs: ownCostsFrom(v.costs, v.categoryId, variantId),
    bgCostPct: intIn(v.bgCostPct, 0, 100),
    note: str(v.note).slice(0, NOTE_MAX),
    name: buffer && blockNameFrom(v.name) === OLD_BUFFER_NAME ? null : blockNameFrom(v.name),
    origin: buffer ? 'user' : origins.includes(v.origin as string) ? (v.origin as PlanBlock['origin']) : origin,
    sourceId: !buffer && typeof v.sourceId === 'string' ? v.sourceId : null,
    recorder: typeof v.recorder === 'string' ? v.recorder : null,
    moves: intIn(v.moves, 0, 1_000_000) ?? 0,
    requests: requestIdsFrom(v.requests),
    task: typeof v.task === 'string' && v.task ? v.task : null,
    routine: typeof v.routine === 'string' && v.routine ? v.routine : null,
    steps: stepsFrom(v.steps),
    movedFrom: isIsoDate(v.movedFrom) ? v.movedFrom : null,
    ...(typeof v.restOf === 'string' && v.restOf ? { restOf: v.restOf } : {}),
    ...(origin !== 'template' && isPlain(v.chosenRoutineCosts)
      ? { chosenRoutineCosts: Object.fromEntries(Object.entries(v.chosenRoutineCosts).map(([id, c]) => [id, poolCostsFrom(c, startingBody(ROUTINE_CATEGORY))])) }
      : {}),
    byVariant: v.byVariant === true,
    alongside: typeof v.alongside === 'string' && v.alongside && v.alongside !== v.id ? v.alongside : null,
    // D963 (T5280): only a pair that counts is read (its block beside the one it names, at a minute of the day after it) – else none.
    ...besideFrom(v),
    ...(typeof v.noEnergy === 'boolean' ? { noEnergy: v.noEnergy } : {}),
    ...(regenAfterFrom(v.regenAfter) ? { regenAfter: regenAfterFrom(v.regenAfter)! } : {}),
    ...selfRunFrom(v),
    // Only a template's session has the field (D511): no block else gets a new field in its file.
    ...withSession(blockSessionFrom(v.session)),
    ...(isDayType(v.byType) ? { byType: v.byType } : {}),
    // Only a template's block has it (D640): a day's file is read without it.
    ...(origin === 'template' ? withCostsFrom(costsFromOf(v.costsFrom, v.categoryId, variantId)) : {}),
    ...(origin === 'template' ? withDurationFrom(durationFromOf(v.durationFrom)) : {}),
    ...(origin === 'template' ? withPlaceFrom(placeFromOf(v.placeFrom)) : {}),
    ...(origin === 'template' && isIsoDate(v.since) ? { since: v.since } : {}),
    ...(origin === 'template' && isIsoDate(v.until) ? { until: v.until } : {})
  }
}

/**
 * D1083 (T6250): a block's own „Zaczyna i kończy się sam” as a file (an event, a series, a session's entry) holds it: `autoStart` a boolean – it; else
 * „nie” when a version of 1.64–1.68 wrote „Kończy się sam: nie” alone (`autoEnd` false); else none (its subcategory's). Its „Kończy się sam: tak”
 * alone is no value (the block takes its subcategory's); „Zaczyna się sam: nie” with „Kończy się sam: tak” is „nie” (`autoStart` false).
 */
export function selfRunFrom(v: { readonly autoStart?: unknown; readonly autoEnd?: unknown }): { autoStart?: boolean } {
  return typeof v.autoStart === 'boolean' ? { autoStart: v.autoStart } : v.autoEnd === false ? { autoStart: false } : {}
}

/**
 * T6251 (D1083): the own „Zaczyna i kończy się sam” as a file or an event gets it – `autoStart` and its mirror `autoEnd` with the same value
 * (true / true, false / false, null / null – null clears both; undefined – nothing). A version of 1.64–1.68 (a phone, another computer) reads the
 * pair as the same behaviour (start on turns its end on; both off – neither, with the rules of its kind off; none – the defaults), and a legacy
 * `autoEnd` of its own never outlives a change of the switch. The only writer of `autoEnd` – every file and event of the value goes through it.
 */
export function selfRunJson(v: boolean): { autoStart: boolean; autoEnd: boolean }
export function selfRunJson(v: boolean | null | undefined): { autoStart?: boolean | null; autoEnd?: boolean | null }
export function selfRunJson(v: boolean | null | undefined): { autoStart?: boolean | null; autoEnd?: boolean | null } {
  return v === undefined ? {} : { autoStart: v, autoEnd: v }
}

/** The longest offset of a block beside another (D963): within the logical day. */
export const BESIDE_MAX_MIN = PLAN_MAX - PLAN_MIN

type Beside = Pick<PlanBlock, 'alongside' | 'besideOf' | 'besideMin'>

/**
 * D963 (T5280, T5296): the pair of a block beside another with a start of its own as a file holds it – only one that counts (`besideMinOf`), else
 * none. It counts only at the start it was written with (`besideStart`, the block's `startMin` then – `besideJson`): a version that does not know the
 * pair writes the block's start as it places it (taken out of its group and back again – its group's start; its first block moved – that one's), the
 * pair then says nothing – the block stands as that version showed it.
 */
function besideFrom(v: Record<string, unknown>): Pick<PlanBlock, 'besideOf' | 'besideMin'> {
  const min = intIn(v.besideMin, 1, BESIDE_MAX_MIN)
  const written = typeof v.startMin === 'number' && v.besideStart === v.startMin
  return written && typeof v.besideOf === 'string' && v.besideOf && v.besideOf === v.alongside && v.besideOf !== v.id && min != null ? { besideOf: v.besideOf, besideMin: min } : {}
}

/**
 * D963, D965 (T5280): how many minutes after the start of the block it stands beside (`alongside`) this block starts – its own offset as
 * written; 0 – with it (no pair, or a pair of another block: `alongside` changed since). The group's rule (the first block of the group,
 * a block standing for one gone) – `engine/parallel.ts` `besideOffset`.
 */
export const besideMinOf = (b: Beside): number => (b.alongside != null && b.besideOf === b.alongside && (b.besideMin ?? 0) > 0 ? b.besideMin! : 0)

/** The fields of a block beside `root` that starts `min` minutes after it (D963) – 0: with it (the pair goes). */
export const besideAt = (root: string, min: number): Beside => (min > 0 ? { alongside: root, besideOf: root, besideMin: min } : { alongside: root, besideOf: undefined, besideMin: undefined })

/**
 * A block's pair as written (T5280): one that counts stays – with the start it is written at (`besideStart` = the raw block's `startMin`, T5296) –,
 * one that does not goes from the raw block (a block that left its group, joined another) – a version that does not know the fields keeps them as
 * they are.
 */
export function besideJson(out: Record<string, unknown>, b: Beside): Record<string, unknown> {
  const min = besideMinOf(b)
  if (min > 0) return { ...out, besideOf: b.besideOf, besideMin: min, besideStart: out.startMin }
  if (!('besideOf' in out) && !('besideMin' in out) && !('besideStart' in out)) return out
  const { besideOf: _of, besideMin: _min, besideStart: _start, ...rest } = out
  return rest
}

const withSession = (session: BlockSession | null): { session?: BlockSession } => (session ? { session } : {})
const withCostsFrom = (costsFrom: CostsFrom | null): { costsFrom?: CostsFrom } => (costsFrom ? { costsFrom } : {})
const withDurationFrom = (durationFrom: DurationFrom | null): { durationFrom?: DurationFrom } => (durationFrom ? { durationFrom } : {})
const withPlaceFrom = (placeFrom: PlaceFrom | null): { placeFrom?: PlaceFrom } => (placeFrom ? { placeFrom } : {})

/** A place as a file holds it (D1119): its own hour, or a block it comes after or stands beside; anything else – null. */
function blockPlaceFrom(v: unknown): BlockPlace | null {
  if (!isPlain(v)) return null
  const anchor = typeof v.anchor === 'string' && v.anchor ? v.anchor : null
  const alongside = typeof v.alongside === 'string' && v.alongside ? v.alongside : null
  const startMin = anchor ? null : intIn(v.startMin, PLAN_MIN, PLAN_MAX)
  if (startMin == null && !anchor) return null
  return { startMin, anchor, alongside, besideMin: alongside ? (intIn(v.besideMin, 1, BESIDE_MAX_MIN) ?? 0) : 0 }
}

/** The place of a template's block from dates as its file holds it (D1119); null – none, or one this version cannot read whole (it stays in the file). */
export function placeFromOf(v: unknown): PlaceFrom | null {
  if (!isPlain(v) || !Array.isArray(v.steps) || !v.steps.length) return null
  const after = blockPlaceFrom(v.after)
  if (!after) return null
  const steps: PlaceStep[] = []
  for (const x of v.steps) {
    const place = isPlain(x) ? blockPlaceFrom(x.place) : null
    if (!isPlain(x) || !isIsoDate(x.until) || !place) return null
    steps.push({ until: x.until, place })
  }
  for (let i = 1; i < steps.length; i++) if (steps[i - 1]!.until >= steps[i]!.until) return null
  return { steps, after }
}

/** The length of a template's block from dates as its file holds it (D649); null – none, or one this version cannot read whole (it stays in the file). */
export function durationFromOf(v: unknown): DurationFrom | null {
  if (!isPlain(v) || !Array.isArray(v.steps) || !v.steps.length) return null
  const after = intIn(v.after, 1, MAX_BLOCK_MIN)
  if (after == null) return null
  const steps: DurationStep[] = []
  for (const x of v.steps) {
    const durationMin = isPlain(x) ? intIn(x.durationMin, 1, MAX_BLOCK_MIN) : null
    if (!isPlain(x) || !isIsoDate(x.until) || durationMin == null) return null
    steps.push({ until: x.until, durationMin })
  }
  for (let i = 1; i < steps.length; i++) if (steps[i - 1]!.until >= steps[i]!.until) return null
  return { steps, after }
}

/**
 * The cost of a template's block from dates as its file holds it (D640); null – none, or one this version cannot read whole (it stays in the file as
 * it is – `templateJson`): a step without its date, a cost that is neither null nor a cost of the schema's range.
 */
export function costsFromOf(v: unknown, categoryId: unknown, variantId: unknown): CostsFrom | null {
  if (!isPlain(v) || !Array.isArray(v.steps) || !v.steps.length || !('after' in v)) return null
  const BAD = Symbol('bad')
  const cost = (x: unknown): Costs | null | typeof BAD => (x === null ? null : (ownCostsFrom(x, categoryId, variantId) ?? BAD))
  const after = cost(v.after)
  if (after === BAD) return null
  const steps: CostStep[] = []
  for (const x of v.steps) {
    if (!isPlain(x) || !isIsoDate(x.until) || !('costs' in x)) return null
    const c = cost(x.costs)
    if (c === BAD) return null
    steps.push({ until: x.until, costs: c })
  }
  for (let i = 1; i < steps.length; i++) if (steps[i - 1]!.until >= steps[i]!.until) return null
  return { steps, after }
}

/** A block with the defaults filled in (for building plans and tests). */
export function planBlock(p: Partial<PlanBlock> & Pick<PlanBlock, 'id' | 'categoryId' | 'durationMin'>): PlanBlock {
  return {
    variantId: null,
    startMin: null,
    anchor: null,
    fixed: false,
    background: null,
    costs: null,
    bgCostPct: null,
    note: '',
    name: null,
    origin: 'user',
    sourceId: null,
    recorder: null,
    moves: 0,
    requests: [],
    task: null,
    routine: null,
    steps: [],
    movedFrom: null,
    byVariant: false,
    alongside: null,
    ...p
  }
}

const isDayType = (v: unknown): v is DayTypeId => typeof v === 'string' && (DAY_TYPES as readonly string[]).includes(v)

export function templateFrom(v: unknown): Template | null {
  if (!isPlain(v) || typeof v.id !== 'string' || !isDayType(v.dayType)) return null
  const versions: TemplateVersion[] = []
  // A list (E1), or a map by the date a version applies from (written by the app: one version per date).
  const rawVersions = Array.isArray(v.versions) ? v.versions : isPlain(v.versions) ? Object.entries(v.versions).map(([from, x]) => (isPlain(x) ? { from, ...x } : x)) : []
  for (const x of rawVersions) {
    if (!isPlain(x) || !isIsoDate(x.from) || versions.some((y) => y.from === x.from)) continue
    versions.push({
      from: x.from,
      blocks: blocksFrom(x.blocks, 'template'),
      budgetMin: intIn(x.budgetMin, 0, 16 * 60),
      maxMin: intIn(x.maxMin, 12 * 60, 23 * 60 + 59),
      ...(isIsoDate(x.sessionsMoved) ? { sessionsMoved: x.sessionsMoved } : {})
    })
  }
  versions.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))
  return {
    id: v.id,
    name: str(v.name, v.id).slice(0, 80),
    dayType: v.dayType,
    weekdays: Array.isArray(v.weekdays) ? [...new Set(v.weekdays.filter((d): d is number => intIn(d, 1, 7) != null))].sort() : [],
    versions,
    archived: v.archived === true,
    ...(isIsoDate(v.sessionsMoved) ? { sessionsMoved: v.sessionsMoved } : {})
  }
}

/** The version of a template in force on `date` (null before its first version). */
export function templateVersionOn(t: Template, date: string): TemplateVersion | null {
  let found: TemplateVersion | null = null
  for (const v of t.versions) if (v.from <= date) found = v
  return found
}

/**
 * A block of a template is alive (D415, T847): it still makes days from `tomorrow` on – the version in force then or a
 * later one has it (today is made already). One only in versions before stays in the days gone by – its attachments go
 * with its removal. The one rule of adding an attachment to it (`ownerAlive`) and of what its removal takes.
 */
export function templateBlockAlive(t: Template, blockId: string, tomorrow: string): boolean {
  const inForce = templateVersionOn(t, tomorrow)
  // D1119: one taken out from a date by then makes no day any more.
  return t.versions.some((v) => (v === inForce || v.from > tomorrow) && v.blocks.some((b) => b.id === blockId && (b.until == null || b.until > (v.from > tomorrow ? v.from : tomorrow))))
}

/** The version of `t` in force on `date` makes the block `blockId` (that day of origin „template” has it; D1119 – not before its `since`, not from its `until`). */
export const templateBlockOn = (t: Template, blockId: string, date: string): boolean => !!templateVersionOn(t, date)?.blocks.some((b) => b.id === blockId && templateBlockIn(b, date))

/**
 * The version a version from `from` is written over (a template's, a series'): its own of that date, else the last one
 * before it – a new version is a copy of the one in force then, and what that one keeps (items and fields this version does
 * not read) goes on in it. Undefined – none before it.
 */
export function sourceVersionKey(keys: Iterable<string>, from: string): string | undefined {
  let best: string | undefined
  for (const k of keys) {
    if (k === from) return k
    if (k < from && (best === undefined || k > best)) best = k
  }
  return best
}

/**
 * The template with its version from `from` changed by `patch` – the version made when it is not there yet, as a copy of
 * the one in force then (a change of a template applies from a date, by default tomorrow). One rule for the page of
 * templates and the steps of a template's block.
 */
export function withTemplateVersion(t: Template, from: string, patch: Partial<TemplateVersion> | ((v: TemplateVersion) => Partial<TemplateVersion>)): Template {
  const inForceThen = templateVersionOn(t, from)
  const v = t.versions.find((x) => x.from === from) ?? (inForceThen ? versionCopy(inForceThen, from) : { from, blocks: [], budgetMin: null, maxMin: null })
  const next = { ...v, ...(typeof patch === 'function' ? patch(v) : patch) }
  return { ...t, versions: [...t.versions.filter((x) => x.from !== from), next].sort((a, b) => (a.from < b.from ? -1 : 1)) }
}

/**
 * A copy of the version `v` from `from` (a new version made of the one in force then): its blocks without the steps from dates that end by `from` (D640), and
 * without those taken out by then (D1119).
 */
export const versionCopy = (v: TemplateVersion, from: string): TemplateVersion => ({ ...v, from, blocks: v.blocks.flatMap((b) => (b.until != null && b.until <= from ? [] : [blockFromDate(b, from)])) })

/** The template for a type and weekday on `date` (spec): the type's template for that weekday, else its default one. */
export function templateFor(templates: readonly Template[], dayType: DayTypeId, weekday: number, date: string): { template: Template; version: TemplateVersion } | null {
  const live = templates.filter((t) => !t.archived && t.dayType === dayType)
  const pick = (list: Template[]) => {
    for (const t of [...list].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const version = templateVersionOn(t, date)
      if (version) return { template: t, version }
    }
    return null
  }
  return pick(live.filter((t) => t.weekdays.includes(weekday))) ?? pick(live.filter((t) => t.weekdays.length === 0))
}

/**
 * A place a template stands on (D563 P3): a weekday of its type, `null` – the type's default (a template without weekdays). `other` is the
 * rival template there. Counted like `templateFor` chooses: among the live templates of one type on one place the smaller id wins – quietly,
 * that rule stays; this only says it. A default and a template of a weekday never meet (the weekday's own goes first by design); versions
 * are not looked at (a template that has none yet on a date is skipped by `templateFor` there – the warning stays, it is only a warning, D72).
 */
export interface TemplateClash {
  weekday: number | null
  other: Template
}

const templateSlots = (t: Template): Array<number | null> => (t.weekdays.length ? t.weekdays : [null])
const rivalsOn = (templates: readonly Template[], t: Template, slot: number | null): Template[] => templates.filter((x) => x.id !== t.id && !x.archived && x.dayType === t.dayType && templateSlots(x).includes(slot))

/** Where `t` loses (to the one that wins there) and where it wins (over each rival); an archived template takes part nowhere. */
export function templateClashes(templates: readonly Template[], t: Template): { loses: TemplateClash[]; wins: TemplateClash[] } {
  const out: { loses: TemplateClash[]; wins: TemplateClash[] } = { loses: [], wins: [] }
  if (t.archived) return out
  for (const slot of templateSlots(t)) {
    const rivals = rivalsOn(templates, t, slot)
    if (!rivals.length) continue
    const first = [...rivals].sort((a, b) => (a.id < b.id ? -1 : 1))[0]!
    if (first.id < t.id) out.loses.push({ weekday: slot, other: first })
    else for (const other of rivals) out.wins.push({ weekday: slot, other })
  }
  return out
}

/** A live template that loses on every place it stands on – no day is made from it (the mark „nieużywany” of the list). */
export function templateUnused(templates: readonly Template[], t: Template): boolean {
  return !t.archived && templateClashes(templates, t).loses.length === templateSlots(t).length
}

/**
 * The first weekday no live template of `dayType` has for its own – where a new template of the type starts, so it clashes with none (the
 * type's default does not hold a weekday); all seven taken – null (it starts without days).
 */
export function freeWeekday(templates: readonly Template[], dayType: DayTypeId): number | null {
  const taken = new Set(templates.filter((x) => !x.archived && x.dayType === dayType).flatMap((x) => x.weekdays))
  for (let d = 1; d <= 7; d++) if (!taken.has(d)) return d
  return null
}

/**
 * `id` for a new template that is never smaller than the id of any of `ids` (`templateFor` lets the smaller id win, quietly): `id` itself
 * when it is greater than all of them, else the greatest of them with its first character below „z” (the places of the whole greatest id are
 * looked at) one step up (base-36 order is the order of the strings), the characters before it kept and `id`'s own after it – at least `MIN_TAIL`
 * of them (when the bump falls so far into the id that fewer are left, the first characters of `id` are added). So an id keeps its length when the
 * bump falls within it; when it falls beyond the length of `id` (the greatest has „z” on all the places of `id`, or is longer) the new id is
 * longer by a character or more – now and then, never with every new template. The id names the record's file (a path in the data folder).
 * A new template never takes the days of an older one (D563 P3) – the rule of choosing stays as it is.
 */
export function idAfter(ids: Iterable<string>, id: string): string {
  let max = ''
  for (const x of ids) if (x > max) max = x
  if (id > max) return id
  for (let i = 0; i < max.length; i++) {
    const k = ID_CHARS.indexOf(max[i]!)
    if (k >= 0 && k < ID_CHARS.length - 1) {
      const tail = id.slice(i + 1)
      return `${max.slice(0, i)}${ID_CHARS[k + 1]}${tail.length >= MIN_TAIL ? tail : tail + id.slice(0, MIN_TAIL - tail.length)}`
    }
  }
  return `${max}${id.slice(0, MIN_TAIL)}`
}

/** The random characters of a new template's id kept after the place `idAfter` raised – so two new ids of one folder are not likely to meet. */
const MIN_TAIL = 8
const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz'

export function lectureFrom(v: unknown): LectureSeries | null {
  if (!isPlain(v) || typeof v.id !== 'string' || typeof v.categoryId !== 'string' || !isIsoDate(v.from) || !isIsoDate(v.to)) return null
  const weekday = intIn(v.weekday, 1, 7)
  const startMin = intIn(v.startMin, PLAN_MIN, PLAN_MAX)
  const durationMin = intIn(v.durationMin, 1, MAX_BLOCK_MIN)
  if (weekday == null || startMin == null || durationMin == null) return null
  return {
    id: v.id,
    name: str(v.name).slice(0, 80),
    categoryId: v.categoryId,
    variantId: typeof v.variantId === 'string' && v.variantId ? v.variantId : null,
    weekday,
    startMin,
    durationMin,
    from: v.from,
    to: v.to,
    exceptions: Array.isArray(v.exceptions) ? v.exceptions.filter(isIsoDate) : [],
    recorder: typeof v.recorder === 'string' ? v.recorder : null,
    background: typeof v.background === 'boolean' ? v.background : null,
    archived: v.archived === true
  }
}

export function dayFileFrom(v: unknown, date: string): DayFile {
  const r = isPlain(v) ? v : {}
  const sessions: Record<string, 'yes' | 'no'> = {}
  if (isPlain(r.sessions)) for (const [k, x] of Object.entries(r.sessions)) if (x === 'yes' || x === 'no') sessions[k] = x
  const movedTo = movedToFrom(r)
  const asked: Record<string, string> = {}
  if (isPlain(r.asked)) for (const [k, x] of Object.entries(r.asked)) if (typeof x === 'string') asked[k] = x.slice(0, 40)
  const stepsDone: Record<string, string[]> = {}
  if (isPlain(r.stepsDone))
    for (const [k, x] of Object.entries(r.stepsDone)) {
      const ids = [...doneSetFrom(x)]
      if (ids.length) stepsDone[k] = ids
    }
  const worse = worseDayMarkFrom(r[WORSE_DAY_KEY])
  const cancelled = cancelledFrom(r)
  return {
    schema: 1,
    date,
    dayType: isDayType(r.dayType) ? r.dayType : null,
    wakeMin: intIn(r.wakeMin, 4 * 60, 12 * 60),
    sessions,
    blocks: dayBlocksFrom(r.blocks, new Set([...cancelled, ...Object.keys(movedTo)])),
    cancelled,
    movedTo,
    asked,
    stepsDone,
    routineSteps: routineStepsEntries(r.routineSteps),
    ...(worse ? { worseDay: worse } : {}),
    ...restMovedOf(r),
    ...carriedOf(r)
  }
}

/** Where the move at 04:00 took a parked block (`DayFile.carried`, D1051). */
export interface CarriedEntry {
  to: string
  block: string
  restMin: number
  moves: number
  workEnd: boolean
}

function carriedOf(r: Record<string, unknown>): { carried?: Record<string, CarriedEntry> } {
  if (!isPlain(r.carried)) return {}
  const out: Record<string, CarriedEntry> = {}
  for (const [k, x] of Object.entries(r.carried)) {
    if (!isPlain(x) || !isIsoDate(x.to) || typeof x.block !== 'string' || !x.block) continue
    const num = (v: unknown, min: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.round(v)) : min)
    out[k] = { to: x.to, block: x.block, restMin: num(x.restMin, MIN_BLOCK_MIN), moves: num(x.moves, 0), workEnd: x.workEnd === true }
  }
  return Object.keys(out).length ? { carried: out } : {}
}

/** D1040 (T5943): the begun parked blocks whose rest a day's file sends to another day – only when there is one. */
function restMovedOf(r: Record<string, unknown>): { restMoved?: Record<string, string> } {
  if (!isPlain(r.restMoved)) return {}
  const out: Record<string, string> = {}
  for (const [k, x] of Object.entries(r.restMoved)) if (isIsoDate(x)) out[k] = x
  return Object.keys(out).length ? { restMoved: out } : {}
}

/**
 * The blocks of a file: a list (written by E1 tests and the generator) or a map by id (written by the app from E3 on:
 * two computers adding blocks to the same day merge field by field instead of meeting on one list).
 */
export function blocksFrom(v: unknown, origin: PlanBlock['origin'] = 'user'): PlanBlock[] {
  const raw = Array.isArray(v) ? v : isPlain(v) ? Object.entries(v).map(([id, b]) => (isPlain(b) ? { ...b, id: typeof b.id === 'string' ? b.id : id } : b)) : []
  const out: PlanBlock[] = []
  for (const b of raw) {
    const p = planBlockFrom(b, origin)
    if (p && !out.some((x) => x.id === p.id)) out.push(p)
  }
  return out
}

/** The blocks a day's file cancels for the day: a list (E1), or a map id → true written by the app (cancels from two computers merge). */
function cancelledFrom(r: Record<string, unknown>): string[] {
  if (Array.isArray(r.cancelled)) return r.cancelled.filter((x): x is string => typeof x === 'string')
  return isPlain(r.cancelled)
    ? Object.entries(r.cancelled)
        .filter(([, x]) => x === true)
        .map(([k]) => k)
    : []
}

/** The blocks a day's file moves to another day (id → its date). */
function movedToFrom(r: Record<string, unknown>): Record<string, string> {
  const movedTo: Record<string, string> = {}
  if (isPlain(r.movedTo)) for (const [k, x] of Object.entries(r.movedTo)) if (isIsoDate(x)) movedTo[k] = x
  return movedTo
}

/** T5304: the ids a day's file takes out of the day – cancelled for it or moved to another day (`dayPlan` leaves them out). */
export function dayGoneFrom(v: unknown): Set<string> {
  const r = isPlain(v) ? v : {}
  return new Set([...cancelledFrom(r), ...Object.keys(movedToFrom(r))])
}

/**
 * The blocks of a day's file (`blocksFrom`). T5296 (review r2): a version without the pair writes a block of a group at its first block's start
 * whenever that block moves (`putBlock` – also by just the offset, or the block taken out of the group and back): a pair at the very start of its
 * first block of the same file is none – 1.55 writes such a block at the first block's start and its offset (`putBlock`). A template's version
 * has no such mirror (a group moved whole – its first block only): its pairs as written. T5304 (review r3): a first block the file cancels or moves
 * away (`gone`, `dayGoneFrom`) is no block of the day – the block standing for it may stand at its start.
 */
export function dayBlocksFrom(v: unknown, gone: ReadonlySet<string> = new Set()): PlanBlock[] {
  const out = blocksFrom(v)
  const byId = new Map(out.map((p) => [p.id, p]))
  return out.map((p) => {
    const r = p.alongside != null && besideMinOf(p) > 0 && !gone.has(p.alongside) ? byId.get(p.alongside) : undefined
    if (!r || r.anchor != null || r.startMin == null || r.startMin !== p.startMin) return p
    const { besideOf: _of, besideMin: _min, ...rest } = p
    return rest
  })
}

export const emptyDayFile = (date: string): DayFile => dayFileFrom({}, date)
