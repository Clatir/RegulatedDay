/**
 * What the engine needs to know of each block of a day (spec „Bloki”, „Klasy bloków”): its category's rules, where it is
 * planned, whether it waits for „Zacznij” (a fixed session – by its category only, D467), whether it is a block of the
 * plan of lectures or a „zjazd” (never an extension), whether it counts after the end of work as a project (D195) and
 * whether it has the mark „po pracy” (D209). Built from the plan and, for blocks started outside the plan, from their
 * start events.
 */
import { REGEN_CATEGORY, selfRunOf, type CategoryRules, type Costs } from '../model/categories'
import { PLAN_MAX, selfRunFrom, selfRunJson, type PlanBlock } from '../model/plan'
import { routineCostApplies, routineCostOf, type RoutineCosts } from '../model/routines'
import type { RulesSettings } from '../model/settings'
import type { DaySnapshot } from '../model/events'
import type { BlockFact, DayFacts, Run } from './facts'
import { atOf, idxOfLogical, type Grid } from './grid'
import { logicalMinuteOf } from '../time/day'
import { besideOffset, groupRootOf, placedAfter } from './parallel'
import { derivedId } from '../model/ids'
import { selfStartSkipped } from './selfRun'

/** T3380: whether `id` is the regeneration put in after a block of `plan` (`regenAfterId` of one of its ids). */
export const isRegenAfterIn = (date: string, id: string, plan: ReadonlyArray<{ id: string }>): boolean => plan.some((x) => x.id !== id && regenAfterId(date, x.id) === id)

const afterIds = new Map<string, string>()
/**
 * The id of the regeneration put in after block `sourceId` of day `date` (D708 p. 5, D712: „Regeneracja po „X” · Wstaw” – the same on every computer;
 * `decompress.ts` `decompressBlockId` is this rule), remembered – the forecast asks it often.
 */
export function regenAfterId(date: string, sourceId: string): string {
  const key = `${date}|${sourceId}`
  let id = afterIds.get(key)
  if (id == null) {
    id = derivedId(date, 'dek', sourceId)
    if (afterIds.size > 4000) afterIds.clear()
    afterIds.set(key, id)
  }
  return id
}

export interface BlockInfo {
  id: string
  categoryId: string
  variantId: string | null
  rules: CategoryRules
  /** In the plan (false: started outside it, e.g. „Pracuję” or a project begun by hand). */
  inPlan: boolean
  fixed: boolean
  /** Planned in the background. */
  bg: boolean
  /** Planned start (index), null when anchored. */
  start: number | null
  anchor: string | null
  /**
   * The block of the plan it runs beside (D476, D492, T1161): the first block of its group – its start is that block's, its
   * length its own (`plannedSpan`, the forecast); null – none, or the block it names is not in the plan (a block of its own).
   */
  alongside: string | null
  /**
   * D963, D965 (T5281): beside its group's first block (`alongside`) it starts this many minutes after it (`parallel.ts` `besideOffset`) – its
   * planned start, the forecast's place and the timer's start of the group count with it; left out – with it.
   */
  besideMin?: number
  durationMin: number
  /**
   * A fixed block that does not start by itself (`autoStart` false – by default a block of a category of the kind „sesja”, D192, D467; D1083 –
   * one set „nie”, or „Nie zaczynaj” today, D1046): starts only after „Zacznij”, up to its planned end.
   */
  waits: boolean
  /**
   * D1083 (T5991, T6250, `selfRunOf`): it starts by itself at its hour – a fixed block (`fixedStart`), a flexible one (`autoStart`, D1045); false after
   * „Nie zaczynaj” of the day (D1046). By default as before 1.64: a fixed block yes, a session and a flexible block no.
   */
  autoStart: boolean
  /**
   * The end in force, not a setting (D1083): it ends by itself at its planned end (`plan`, `fixedNoReaction`, `autoEnd`) – „Zaczyna i kończy się sam”
   * („tak” – yes, „nie” – no); by default a fixed block and a session yes (a session's start waits for „Zacznij”).
   */
  autoEnd: boolean
  /** „Zaczyna i kończy się sam: nie” set (its own or its subcategory's, not „domyślnie”): no start by itself of its kind either (`awayStart`, `besideStart`). */
  selfStartOff?: true
  /** „Zaczyna i kończy się sam: nie” set: no end by the plan of its kind either (`groupPlan`, `fixedBeside`, `regenPlan`, `awayPlan`, `awayChain`). */
  selfEndOff?: true
  /**
   * D1046, D1054 (T6013): „Nie zaczynaj” of the day given – no start by itself today by any rule (its own `autoStart` false, `fixedStart` – it waits,
   * `groupStart`, `besideStart`, `awayStart`).
   */
  selfSkipped?: true
  /** D1043 (T6013): it starts by itself by its own setting („Zaczyna i kończy się sam” in force – a fixed block by default), „Nie zaczynaj” or not. */
  selfStarts?: true
  /** From the plan of lectures or a „zjazd” (commute, class, a class imported from the PDF): work, but never an extension (spec). */
  lectureOrCommute: boolean
  /** A lecture recorded on a computer (it runs on in „Odcinam się”). */
  recorded: boolean
  origin: PlanBlock['origin']
  sourceId: string | null
  isWork: boolean
  isLife: boolean
  isRegen: boolean
  isProject: boolean
  isRequestCat: boolean
  /** The mark „po pracy” (D209): planned at least 30 min after the last other work block. */
  afterWorkMark: boolean
  protectedLife: boolean
  /** The block's own costs and share of them in the background (null: the category's, the setting). */
  costs: Costs | null
  /**
   * The cost of its routine (D512: `PlanBlock.routine` with a cost of its own, `DayContext.routineCosts`) – before its variant's and
   * category's (`blockCosts`); only a block of a category of the kind „rutyna” has it (T1371: the panel offers the routine only there – one
   * left on a block whose category changed costs nothing). null – no routine, or one without; undefined – the routine's file cannot be
   * read now (T1372: costs as none, its start writes no routine's cost). A block begun outside the plan – none (its start says what it costs).
   */
  routineCosts: Costs | null | undefined
  bgCostPct: number | null
  /**
   * D648: counted in no energy while not begun – its own „Nie licz do energii” (`PlanBlock.noEnergy`, any block: `noEnergyOwn`), else, in the
   * background, its routine's (`markRoutinesNoEnergy`) or its subcategory's (`noEnergyInBackground`); absent – counted.
   */
  noEnergy?: boolean
  /** D648: its own switch, when the block has one (true / false) – it wins over its routine's and subcategory's. */
  noEnergyOwn?: boolean
  /** D655: „Nie licz do energii” in force, begun or not – its runs „odbył się” (`Run.byPlan` 'plan') count in no energy (`leftOutRun`). */
  noEnergyRuns?: true
  routine?: string | null
  /**
   * A buffer of decompression (D386, T2450): the block it follows (null – begun outside the plan), the cost an hour its length is counted
   * by again after that block's „Przedłuż” and the latest minute (index) it ends by – both null for a buffer you changed (D582: as it is).
   * None – no buffer. Its minutes count to no minimum of regeneration nor reward (T2452).
   */
  decompress?: { source: string | null; cost: number | null; until: number | null }
  /**
   * D713: a regeneration put in by „Regeneracja po „X” · Wstaw” (its id `decompressBlockId` of a block of the plan – a buffer of 1.42 too) is the
   * break itself: no transition buffer after it (`forecast.ts`). Absent – the transition as after any block.
   */
  restAfter?: true
  /**
   * D583 (T2461): the buffer of decompression of the block this one is anchored to – it stands after that buffer on the axis (`plannedSpan`,
   * the forecast) while the buffer has a place; the anchor (`anchor`) stays the block, for every other rule (`Dalej`, the bar, „Koniec pracy”).
   */
  after?: string
}

const CAT_FALLBACK: CategoryRules = {
  cls: 'work',
  kind: 'other',
  place: 'computer',
  background: false,
  startsInBackground: false,
  protected: false,
  noMoveTomorrow: false,
  noSleep: false,
  contact: false,
  classMode: false,
  keepsRegen: false,
  afterWorkAsProject: false,
  costs: { head: 0, emotions: 0, senses: 0, body: 0 },
  variants: []
}

/** The background rule of the day (the block's own, else its category's). */
export const inBackground = (b: PlanBlock, snapshot: Pick<DaySnapshot, 'settings'>): boolean => b.background ?? snapshot.settings.categories[b.categoryId]?.startsInBackground ?? false

/** Which blocks of a day's plan stand behind, by their id – for the fold of the day (`foldFacts`, T6667). */
export const behindIn = (ctx: { plan: readonly PlanBlock[]; snapshot: Pick<DaySnapshot, 'settings'> }): ReadonlyMap<string, boolean> => new Map(ctx.plan.map((b) => [b.id, inBackground(b, ctx.snapshot)]))

/** The types of a day of „zjazd”: on them a remote class is a block of the „zjazd” (D359). */
export const ZJAZD_DAY_TYPES: ReadonlySet<string> = new Set(['zjazd-stacjonarny', 'zjazd-zdalny'])

/** A remote class on a day of `dayType` is a block of the „zjazd” (D359): on a day of „zjazd” only. */
export const zjazdRemoteClass = (rules: Pick<CategoryRules, 'kind'>, dayType: string): boolean => rules.kind === 'remoteClass' && ZJAZD_DAY_TYPES.has(dayType)

/**
 * The blocks of a day: the plan's, then the ones that only the log knows (with what their start said). `routines` – the costs of
 * the routines with their own (D512, `DayContext.routineCosts`); `typeAt`: the day's type in force at a minute (index) – a day
 * switched in its course has its snapshots of type.
 */
export function blockInfos(grid: Grid, plan: readonly PlanBlock[], facts: DayFacts, settings: RulesSettings, routines: RoutineCosts, typeAt: (k: number) => string = () => ''): BlockInfo[] {
  const rulesOf = (id: string) => settings.categories[id] ?? (id === REGEN_CATEGORY ? { ...CAT_FALLBACK, cls: 'free' as const, kind: 'regen' as const } : CAT_FALLBACK)
  const out: BlockInfo[] = []
  // D713: the ids a regeneration put in after a block of the plan has (asked only of the blocks of Regeneracja).
  let after: Set<string> | null = null
  const restAfter = (p: PlanBlock): boolean => (after ??= new Set(plan.map((x) => regenAfterId(grid.date, x.id)))).has(p.id)
  const make = (p: PlanBlock, inPlan: boolean): BlockInfo => {
    const rules = rulesOf(p.categoryId)
    const start = p.anchor ? null : p.startMin != null ? idxOfLogical(grid, p.startMin) : null
    const bg = p.background ?? rules.startsInBackground
    // D1041, D1043, D1046 (T5991): by itself – its own, its subcategory's, else as before 1.64; „Nie zaczynaj” of the day turns the start off.
    const self = selfRunOf(p, rules)
    // D1054 (T6013): of any block of the plan – the start of its group, beside its group, away from the computer too.
    const skipped = inPlan && selfStartSkipped(facts.answers, grid.date, p.id)
    const autoStart = self.start && !skipped
    return {
      id: p.id,
      categoryId: p.categoryId,
      variantId: p.variantId,
      rules,
      inPlan,
      fixed: p.fixed,
      bg,
      start,
      anchor: p.anchor,
      alongside: null,
      durationMin: p.durationMin,
      // A mark an older version wrote („druga zmiana”, „analiza tygodniowa”) is never read: the category decides (D467) – and „Zaczyna i kończy się sam”
      // (D1043: a fixed block that does not start by itself waits for „Zacznij” as a session does; by default only a session).
      waits: p.fixed && !autoStart,
      autoStart,
      autoEnd: self.end,
      ...(self.startOff ? { selfStartOff: true as const } : {}),
      ...(skipped ? { selfSkipped: true as const } : {}),
      ...(self.start ? { selfStarts: true as const } : {}),
      ...(self.endOff ? { selfEndOff: true as const } : {}),
      // A class imported from the PDF of „zjazdy” (D357) is a block of a „zjazd” too, a remote one as well.
      lectureOrCommute: p.origin === 'lecture' || p.origin === 'zjazd' || rules.kind === 'commute' || rules.kind === 'lecture',
      recorded: p.recorder != null,
      origin: p.origin,
      sourceId: p.sourceId,
      isWork: rules.cls === 'work',
      isLife: rules.cls === 'life',
      isRegen: rules.kind === 'regen',
      isProject: rules.kind === 'project',
      isRequestCat: rules.kind === 'request',
      afterWorkMark: false,
      protectedLife: rules.cls === 'life' && rules.protected,
      costs: p.costs,
      routineCosts: routineCostApplies(settings.categories, p.categoryId) ? routineCostOf(routines, p.routine) : null,
      bgCostPct: p.bgCostPct,
      ...(typeof p.noEnergy === 'boolean' ? { noEnergyOwn: p.noEnergy } : {}),
      // Only while not begun (by the facts): a begun block counts from them as any – one rule for every reader (energy, „Ułóż”, the swap, variants).
      // D655: one taken as done by its plan („odbył się” – `how: 'plan'`, no time given by you) stays out of the energy.
      ...((typeof p.noEnergy === 'boolean' ? p.noEnergy : bg && rules.noEnergyInBackground === true) ? { noEnergyRuns: true as const, ...(byPlanOnly(facts.blocks.get(p.id)) ? { noEnergy: true } : {}) } : {}),
      ...(p.routine ? { routine: p.routine } : {}),
      ...(rules.kind === 'regen' && restAfter(p) ? { restAfter: true as const } : {}),
      ...(p.origin === 'decompress' ? { decompress: { source: p.sourceId, cost: p.decompress?.cost ?? null, until: p.decompress ? idxOfLogical(grid, p.decompress.untilMin) : null } } : {})
    }
  }
  const ids = new Set<string>()
  for (const p of plan) {
    out.push(make(p, true))
    ids.add(p.id)
  }
  for (const [id, f] of facts.blocks) {
    if (ids.has(id) || !f.planned) continue
    const begun = out.push(
      make(
        {
          id,
          categoryId: f.planned.categoryId,
          variantId: f.planned.variantId,
          startMin: null,
          anchor: null,
          durationMin: f.planned.durationMin,
          fixed: f.planned.fixed,
          background: f.runs[0]?.bg ?? null,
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
          // D655: taken out of the plan after „odbył się” began it with „Nie licz do energii” – its runs by the plan stay out of the energy.
          ...(f.planned.noEnergy === true ? { noEnergy: true } : {}),
          // D1083 (T6001): its own „Zaczyna i kończy się sam” of its start (a start of 1.64–1.68 with two fields too – `selfRunFrom`).
          ...selfRunFrom(f.planned)
        },
        false
      )
    )
  }
  const byId = new Map(out.map((b) => [b.id, b]))
  // D583: a block anchored to a block with a buffer of decompression stands after the buffer (`after`; `forecast.ts` – back to the block
  // when the buffer has no place); its anchor stays the block. T3376: the same after a regeneration put in after that block (`restAfter`, D712 –
  // a buffer of 1.42 of a file too) – one in the foreground only (T3385: one in the background takes no place a block could stand after).
  const bufferOf = new Map<string, string>()
  for (const b of out) if (b.inPlan && (b.decompress?.source != null || (b.restAfter && !b.bg)) && b.anchor != null) bufferOf.set(b.anchor, b.id)
  if (bufferOf.size) for (const b of out) if (b.inPlan && !b.decompress && b.anchor != null && bufferOf.has(b.anchor) && bufferOf.get(b.anchor) !== b.id) b.after = bufferOf.get(b.anchor)!
  // D492 (T1161): a block beside another block of the plan starts with the first block of its group – D963, D965: one with a start of its
  // own that many minutes after it.
  const planned = new Map(plan.map((p) => [p.id, p]))
  for (const b of out) {
    const root = b.inPlan ? groupRootOf(planned, b.id) : null
    // A group's block whose own start waits for this one (a file of another computer: anchored after it) – no group, no cycle.
    if (root == null || placedAfter(planned, root, b.id)) continue
    const off = besideOffset(planned, b.id)
    const rootStart = byId.get(root)!.start
    b.alongside = root
    // T5298: the offset is minutes of the clock (the file's hours) – a day of 23 or 25 hours keeps the hour; `besideMin` is then the minutes of the
    // grid after the group's block (plan, forecast, timer). Never before it (a doubled hour) – then the minutes as they are.
    const clock = rootStart != null && off > 0 ? idxOfLogical(grid, Math.min(PLAN_MAX, logicalMinuteOf(grid.date, atOf(grid, rootStart)) + off)) : null
    b.start = rootStart == null ? null : clock != null && clock > rootStart ? clock : rootStart + off
    const gridOff = rootStart == null || b.start == null ? off : b.start - rootStart
    if (gridOff > 0) b.besideMin = gridOff
    b.anchor = null
  }
  // D359: a remote class on a day of „zjazd” – of the import, of the template, added by you – is a block of the „zjazd”
  // (it moves the maximum, never an extension), by the type in force at its planned start (begun outside the plan: its
  // first run); on other days as before.
  for (const b of out) {
    if (b.lectureOrCommute || b.rules.kind !== 'remoteClass') continue
    const at = plannedSpan(b, byId)?.start ?? facts.blocks.get(b.id)?.runs[0]?.from ?? 0
    if (zjazdRemoteClass(b.rules, typeAt(at))) b.lectureOrCommute = true
  }
  // The approval in force (not opened again since): the plan it names (T321); one that names none – the plan as it is.
  const last = facts.approvals.at(-1)
  const inForce = last && last.undoneAt == null ? last : null
  markAfterWork(out, byId, inForce?.plan ? new Set(inForce.plan) : null)
  return out
}

/**
 * D648, D655: a block whose facts leave „Nie licz do energii” in force – not begun, or begun only „według planu” (`how: 'plan'`: the ritual's
 * „odbył się”, „Potwierdź minione wg planu” – the plan said it, not you).
 */
export const byPlanOnly = (f: Pick<BlockFact, 'startedAt' | 'runs'> | undefined): boolean =>
  f?.startedAt == null || (f.runs.length > 0 && f.runs.every((r) => r.byPlan === 'plan'))

/** D655: a run that counts in no energy – one „odbył się” gave (`Run.byPlan` 'plan') of a block „Nie licz do energii” (`BlockInfo.noEnergyRuns`). */
export const leftOutRun = (b: Pick<BlockInfo, 'noEnergyRuns'>, r: Pick<Run, 'byPlan'>): boolean => b.noEnergyRuns === true && r.byPlan === 'plan'

/**
 * D648: the blocks in the background of a routine counted in no energy while not begun (`DayContext.routinesNoEnergy`) – only in a category of
 * the kind „rutyna”, as the routine's cost (`routineCostApplies`). In place.
 */
export function markRoutinesNoEnergy(blocks: readonly BlockInfo[], ids: readonly string[] | undefined, facts: Pick<DayFacts, 'blocks'>): void {
  if (!ids?.length) return
  for (const b of blocks) {
    if (b.noEnergyOwn !== undefined || !b.bg || b.routine == null || b.rules.kind !== 'routine' || !ids.includes(b.routine)) continue
    b.noEnergyRuns = true
    if (byPlanOnly(facts.blocks.get(b.id))) b.noEnergy = true
  }
}

/** Planned end by the plan's own times (anchors follow their anchor's planned end). */
export function plannedSpan(b: BlockInfo, byId: Map<string, BlockInfo>, depth = 0): { start: number; end: number } | null {
  // A block beside another (D492): from the start of its group's block (an anchored one too), as long as itself.
  const root = b.alongside != null && depth <= 20 ? byId.get(b.alongside) : undefined
  const along = root ? plannedSpan(root, byId, depth + 1) : null
  // D963, D965: a start of its own – that many minutes after the group's block.
  if (along) return { start: along.start + (b.besideMin ?? 0), end: along.start + (b.besideMin ?? 0) + b.durationMin }
  if (b.start != null) return { start: b.start, end: b.start + b.durationMin }
  if (!b.anchor || depth > 20) return null
  // D583: after the buffer of its anchor, when the plan has it.
  const a = (b.after != null ? byId.get(b.after) : undefined) ?? byId.get(b.anchor)
  const s = a ? plannedSpan(a, byId, depth + 1) : null
  return s ? { start: s.end, end: s.end + b.durationMin } : null
}

/**
 * D1083 (T6250): a block's „Zaczyna i kończy się sam” as its panel shows it – the values in force (`start`, `end`: one setting, a session's default only
 * ends) and whether the value is the block's own (`own`: `autoStart` true or false; null / absent – from its subcategory, else by the block:
 * `categoryAutoDefaults`). The one rule of the engine (`selfRunOf`); „Nie zaczynaj” of a day (D1046) is not in it – the day's, not the block's.
 */
export function autoOf(block: Pick<PlanBlock, 'fixed' | 'autoStart'>, rules: Pick<CategoryRules, 'kind' | 'autoStart'> | undefined): { start: boolean; end: boolean; own: boolean } {
  const r = selfRunOf(block, rules)
  return { start: r.start, end: r.end, own: typeof block.autoStart === 'boolean' }
}

/**
 * D1083 (T6250): what a subcategory gives its blocks without a value of their own – its `autoStart` when set (both), else „domyślnie” by the block as
 * before 1.64: a block of a session start no, end yes; another fixed block (`fixed` – the screen's choice; left out – a flexible block) both yes; a
 * flexible one both no.
 */
export function categoryAutoDefaults(rules: Pick<CategoryRules, 'kind' | 'autoStart'> | undefined, fixed = false): { start: boolean; end: boolean } {
  const r = selfRunOf({ fixed: fixed || rules?.kind === 'session' }, rules)
  return { start: r.start, end: r.end }
}

/**
 * What a block's start writes of its plan (spec „Zdarzenie startu bloku zapisuje planowaną długość, kategorię, koszty i
 * miejsce z tej chwili”): the plan's entry (`plan`) wins over the block's info; with it, also what names it (D431, T1024).
 */
export function startPlanned(info: BlockInfo, plan: readonly PlanBlock[] = []): Record<string, unknown> {
  const p = plan.find((b) => b.id === info.id)
  const own = p ? selfRunFrom(p).autoStart : undefined
  return {
    // D431, T1024: what names it at the start – its own name, task, routine, requests (a block taken out of the plan after it
    // keeps them); known only with the plan given.
    ...(p ? { name: p.name, task: p.task, routine: p.routine, requests: p.requests } : {}),
    // D1083 (T6001, T6251): its own „Zaczyna i kończy się sam” – taken out of the plan after it, it still ends as it did; with the mirror an older version reads.
    ...(own !== undefined ? selfRunJson(own) : {}),
    categoryId: info.categoryId,
    variantId: info.variantId,
    durationMin: p?.durationMin ?? info.durationMin,
    fixed: info.fixed,
    costs: info.costs,
    // D512: the cost of its routine now – a later change of the routine never changes what the block began with; not known now (the
    // routine's file cannot be read, T1372) – no field: the block counts the routine's cost as known later, never an empty one for good.
    ...(info.routineCosts !== undefined ? { routineCosts: info.routineCosts } : {}),
    bgCostPct: info.bgCostPct,
    // T2452: a buffer of decompression stays one once out of the plan (no minimum of regeneration nor reward).
    ...(info.decompress ? { decompress: true } : {}),
    // T6006: its end by the plan in force at the start – one switched on later never ends it before that (`auto.ts`, `switchedOnLate`).
    selfEnd: info.autoEnd,
    ...(info.selfEndOff ? { selfEndOff: true } : {})
  }
}

/**
 * A block of the plan with its own hour, as the axis drags it (D305, D365): not after another block, not a session, a
 * lecture nor a class imported from the PDF of „zjazdy” (D357) – those keep „Przedłuż” on the bar.
 * Before its start its place and length move (`dayItems` – `movable`, with „not begun” and „not passed”), once running
 * the end of its planned length (`engine/resize.ts`).
 */
export const ownHourBlock = (b: BlockInfo): boolean => b.anchor == null && b.start != null && draggableKind(b)

/** A block of the plan of a kind the axis drags (D305): not a session, a lecture nor a class of a „zjazd”. */
export const draggableKind = (b: BlockInfo): boolean => b.inPlan && b.origin !== 'session' && b.origin !== 'lecture' && b.origin !== 'zjazd'

/**
 * A block of the plan the axis lets you drag to another place (D305; between the days of „Tydzień” and „3 dni” the same –
 * D417): not begun, not taken off the day (parked, cancelled), of its own hour (`ownHourBlock`), and not passed – it ends
 * after now (`endIdx` – where the axis shows its end; `nowIdx` null: a day to come). A day gone by is never edited by
 * dragging (its axis has no `onMove`): the caller says so.
 */
export function movableBlock(b: BlockInfo, f: Pick<BlockFact, 'startedAt' | 'parkedAt' | 'cancelledAt'> | undefined, endIdx: number, nowIdx: number | null): boolean {
  return f?.startedAt == null && f?.parkedAt == null && f?.cancelledAt == null && ownHourBlock(b) && (nowIdx == null || endIdx > nowIdx)
}

/** Counts for the boundary, the end of work and its forecast (spec: no „nie przerywa regeneracji”, no „po pracy”). */
export const isBoundaryWork = (b: BlockInfo): boolean => b.isWork && !b.rules.keepsRegen && !b.afterWorkMark

/**
 * Work that sets the end of work: boundary work not counted as a project (`projects`, D195) – a block of „po końcu pracy
 * jak projekt” begun before the end of work is work. The one rule of `day.ts` (its ends) and the timer (G1).
 */
export const setsWorkEndBlock = (b: BlockInfo | undefined, projects: ReadonlySet<string>): boolean => !!b && isBoundaryWork(b) && !projects.has(b.id)

/**
 * The mark „po pracy” (D209), from the planned hours: a block of a category „po końcu pracy jak projekt” planned at
 * least 30 min after the planned end of the last other work block; never one anchored to a
 * work block. Other blocks with the mark are no work for this rule (spec: „blok pracy” has no mark), so two evening
 * blocks keep it both – the largest set of marks that holds, whatever the order of the plan: every candidate starts
 * marked, one too close to unmarked work loses it (which can only take marks away from others), and while no unmarked
 * work is left at all the earliest candidate is the day's work. A block of the plan approved with the boundary is judged
 * by the blocks of that plan (T321: set at the approval – a block added later never takes its mark away).
 */
function markAfterWork(blocks: BlockInfo[], byId: Map<string, BlockInfo>, approvedPlan: ReadonlySet<string> | null): void {
  const candidates: Array<{ b: BlockInfo; start: number }> = []
  for (const b of blocks) {
    if (!b.rules.afterWorkAsProject || !b.inPlan) continue
    const anchor = b.anchor ? byId.get(b.anchor) : undefined
    if (anchor?.isWork) continue
    const own = plannedSpan(b, byId)
    if (!own) continue
    candidates.push({ b, start: own.start })
    b.afterWorkMark = true
  }
  candidates.sort((x, y) => x.start - y.start || (x.b.id < y.b.id ? -1 : 1))
  // Work of the plan with a planned place (an anchor that leads nowhere has none).
  const work = (o: BlockInfo) => o.isWork && !o.rules.keepsRegen && o.inPlan && !o.afterWorkMark && plannedSpan(o, byId) != null
  const settle = (mine: typeof candidates, pool: readonly BlockInfo[]) => {
    for (;;) {
      for (let changed = true; changed; ) {
        changed = false
        for (const { b, start } of mine) {
          if (!b.afterWorkMark) continue
          let lastEnd = Number.NEGATIVE_INFINITY
          for (const o of pool) if (o !== b && work(o)) lastEnd = Math.max(lastEnd, plannedSpan(o, byId)!.end)
          if (start < lastEnd + 30) {
            b.afterWorkMark = false
            changed = true
          }
        }
      }
      if (pool.some(work)) return
      const first = mine.find((x) => x.b.afterWorkMark)
      if (!first) return
      first.b.afterWorkMark = false
    }
  }
  // The blocks of the approved plan as they were judged then, among themselves; the rest against the whole plan.
  if (approvedPlan) settle(candidates.filter((x) => approvedPlan.has(x.b.id)), blocks.filter((o) => approvedPlan.has(o.id)))
  settle(candidates.filter((x) => !approvedPlan?.has(x.b.id)), blocks)
}
