/**
 * Routines (spec „Rutyna”, routines/<id>.json): a sequence of steps with the time of each, in two versions – the usual
 * one and one for worse days. The app never changes the order of steps; at most it moves the whole routine in time. A
 * block of the plan points at its routine (PlanBlock.routine); the version is chosen with one click when you tick the
 * steps off. D512: a routine may have its own cost per hour (`costs`) – a block of it without its own costs that, before
 * its variant's and category's; none (null, no field in the file) – „jak podkategoria”.
 */
import { poolCostsFrom } from './blockCosts'
import { regenAfterFrom, ROUTINE_CATEGORY, startingBody, type CategoryRules, type Costs, type RegenAfter } from './categories'

export const ROUTINE_SCHEMA = 1

export interface RoutineStep {
  id: string
  name: string
  min: number
}

export type RoutineVersion = 'normal' | 'worse'
export const ROUTINE_VERSIONS: readonly RoutineVersion[] = ['normal', 'worse']
export const ROUTINE_VERSION_NAMES: Record<RoutineVersion, string> = { normal: 'zwykła', worse: 'na gorsze dni' }

export interface Routine {
  id: string
  name: string
  normal: RoutineStep[]
  worse: RoutineStep[]
  archived: boolean
  /**
   * The routine's own cost per hour (D512: four pools of −100…100 (D568) – the body since D520), null – none („jak podkategoria”: a block of it costs its variant's or
   * category's). Additive: a file without the field (an older version's) has none; an older version keeps the field when it changes the
   * routine (the editor writes over the raw record) and counts without it. Absent (a routine made in code) – none.
   */
  costs?: Costs | null
  /** D648: its blocks not begun in the background count in no energy (until begun); absent – counted. */
  noEnergy?: boolean
  /** D711: „Regeneracja po bloku” of its blocks without one of their own; absent – their subcategory's. */
  regenAfter?: RegenAfter
}

/** A step's time: 1–240 min; a routine has at most 40 steps. */
export const STEP_RANGE = [1, 240] as const
export const MAX_STEPS = 40

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

function stepsFrom(v: unknown): RoutineStep[] {
  const out: RoutineStep[] = []
  for (const x of Array.isArray(v) ? v : []) {
    if (!isPlain(x) || typeof x.id !== 'string' || !x.id || out.some((s) => s.id === x.id)) continue
    const min = typeof x.min === 'number' && Number.isInteger(x.min) && x.min >= STEP_RANGE[0] && x.min <= STEP_RANGE[1] ? x.min : null
    if (min == null) continue
    out.push({ id: x.id, name: typeof x.name === 'string' ? x.name.slice(0, 80) : '', min })
    if (out.length >= MAX_STEPS) break
  }
  return out
}

export function routineFrom(v: unknown): Routine | null {
  if (!isPlain(v) || typeof v.id !== 'string' || !v.id) return null
  return {
    id: v.id,
    name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 80) : 'Rutyna',
    normal: stepsFrom(v.normal),
    worse: stepsFrom(v.worse),
    archived: v.archived === true,
    // Written before the body (D520, ≤ 1.26): the body of the starting „Rutyny i opieka nad zwierzętami” (T1520).
    costs: poolCostsFrom(v.costs, startingBody(ROUTINE_CATEGORY)),
    ...(v.noEnergy === true ? { noEnergy: true } : {}),
    ...(regenAfterFrom(v.regenAfter) ? { regenAfter: regenAfterFrom(v.regenAfter)! } : {})
  }
}

/** D711: „Regeneracja po bloku” of the routines that have one, by id (`DayContext.routinesRegenAfter`). */
export const routinesRegenAfterOf = (routines: readonly Routine[]): Record<string, RegenAfter> =>
  Object.fromEntries(routines.flatMap((r) => (r.regenAfter ? [[r.id, r.regenAfter] as const] : [])))

/** D648: the routines whose blocks not begun in the background count in no energy, by id (`DayContext.routinesNoEnergy`). */
export const routinesNoEnergyOf = (routines: readonly Routine[]): string[] => routines.filter((r) => r.noEnergy === true).map((r) => r.id)

/**
 * The costs of the routines that have their own (D512), by id – what a block of a routine costs without its own (`DayContext.routineCosts`,
 * `BlockInfo.routineCosts`); 'unknown' – a routine whose file cannot be read now and was not read before in this run (T1372). An archived
 * routine counts too: its blocks still point at it.
 */
export type RoutineCosts = Readonly<Record<string, Costs | 'unknown'>>
export const NO_ROUTINE_COSTS: RoutineCosts = Object.freeze({})

/**
 * The map of the routines with a cost of their own and of the routines not known now (`unknown` – their ids). `Object.fromEntries`: an id
 * such as „__proto__” is a key, never the prototype.
 */
export function routineCostsOf(routines: readonly Routine[], unknown: readonly string[] = []): RoutineCosts {
  return Object.fromEntries([...unknown.map((id) => [id, 'unknown'] as const), ...routines.flatMap((r) => (r.costs ? [[r.id, r.costs] as const] : []))])
}

/**
 * The cost of the routine `id`: null – no routine, or one without a cost of its own; undefined – not known now (its file cannot be read).
 * Only the map's own keys („constructor” is none).
 */
export function routineCostOf(map: RoutineCosts | undefined, id: string | null): Costs | null | undefined {
  if (id == null || map == null || !Object.hasOwn(map, id)) return null
  const c = map[id]
  return c === 'unknown' ? undefined : (c ?? null)
}

/**
 * Whether a routine's cost is a block's cost (T1371): only a block of a category of the kind „rutyna” in `categories` (own keys) has its
 * routine's cost – one left on a block whose category changed costs nothing. The one rule of `blockInfos`, the engine's changes of a
 * routine's cost (`costChangesOf`), the count of ✎ (`reaches`) and the field of „Rutyny” (`routineCostShown`).
 */
export const routineCostApplies = (categories: Readonly<Record<string, CategoryRules | undefined>>, categoryId: string): boolean =>
  Object.hasOwn(categories, categoryId) && categories[categoryId]?.kind === 'routine'

/** The steps of a version as a block counts them (the worse days' version empty: the usual one). */
export const routineSteps = (r: Routine, version: RoutineVersion = 'normal'): RoutineStep[] => (version === 'worse' && r.worse.length ? r.worse : r.normal)

/** „krok”, „kroki”, „kroków” (no import of `format` here – it imports the plan, which imports this module's ranges). */
const stepsWord = (n: number): string => (n === 1 ? 'krok' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'kroki' : 'kroków')

/**
 * D663 (T3130, T3131): the steps of a routine's version scaled to `total` minutes – each step's share of the sum kept (quota `min · total / sum`), whole
 * minutes, never below 1 nor above `STEP_RANGE[1]`; what the rounding leaves goes by the largest remainders (a tie – the earlier step), what raising a
 * step to 1 minute took back – from the smallest remainders of the steps above 1 (a tie – the later step). The sum is `total`, the order and the names
 * stay. A string – why not: no steps, `total` below one minute a step, a step past 240 min.
 */
export function scaleSteps(steps: readonly RoutineStep[], total: number): RoutineStep[] | string {
  if (!steps.length) return 'rutyna nie ma kroków.'
  if (!Number.isInteger(total) || total < steps.length * STEP_RANGE[0]) return `rutyna ma ${steps.length} ${stepsWord(steps.length)} – najkrócej ${steps.length * STEP_RANGE[0]} min.`
  const sum = steps.reduce((s, x) => s + x.min, 0)
  const quota = steps.map((x) => (x.min * total) / sum)
  const out = quota.map((q) => Math.max(STEP_RANGE[0], Math.floor(q)))
  // A step raised to the minimum has had more than its share already: its remainder is spent (przegląd 1 – [9, 15, 16] to 4 gave it a second minute).
  const rest = quota.map((q, i) => (out[i]! > Math.floor(q) ? 0 : q - Math.floor(q)))
  let d = total - out.reduce((s, x) => s + x, 0)
  // The largest remainders first (a tie – the earlier step); one minute each, round after round while some is left – the steps raised to the minimum
  // last of all (only when nothing else is left to take it).
  const raised = (i: number) => out[i]! > Math.floor(quota[i]!)
  const up = steps.map((_, i) => i).sort((a, b) => Number(raised(a)) - Number(raised(b)) || rest[b]! - rest[a]! || a - b)
  for (let k = 0; d > 0; k = (k + 1) % up.length) {
    out[up[k]!]!++
    d--
  }
  // Too much (steps raised to one minute): back from the smallest remainders of the steps above one (a tie – the later step), round after round. Some
  // step is above one while the sum is past `total` (it is at least one minute a step).
  const down = steps.map((_, i) => i).sort((a, b) => rest[a]! - rest[b]! || b - a)
  for (let k = 0; d < 0; k = (k + 1) % down.length) {
    const j = down[k]!
    if (out[j]! > STEP_RANGE[0]) {
      out[j]!--
      d++
    }
  }
  const long = out.findIndex((m) => m > STEP_RANGE[1])
  if (long >= 0) return `krok „${steps[long]!.name || long + 1}” wyszedłby ${out[long]} min – najdłużej ${STEP_RANGE[1]}.`
  return steps.map((x, i) => ({ ...x, min: out[i]! }))
}

/** The time of a version: the sum of its steps (the worse days' version empty: the usual one). */
export function routineMinutes(r: Routine, version: RoutineVersion = 'normal'): number {
  return routineSteps(r, version).reduce((s, x) => s + x.min, 0)
}
