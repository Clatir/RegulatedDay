/**
 * The cost of a block changed in the window of its tile (D501) – one path for „Dziś”, „3 dni” and „Tydzień”. A block of a series not begun
 * asks its scope with the question and the code of the panel's fields (`changeScope`) – once a window: the scope picked by its first change
 * is used by the next ones until it closes (`CostAsk`); a begun one is changed alone, from now on, without a question (the series stays).
 * Then, in the turn of the window's saves, the day as it is at that moment decides (never what the view knew when the window opened):
 * - a block not begun – its own cost (null: the category's again) in the day's file, over the block as the file holds it then
 *   (`patchedBlock`; a block of the template never written to the file is put in with it);
 * - a block begun and not ended – `block.cost` in the day's log (the window's events, `logEvents`): the engine counts the new cost from
 *   that minute to the block's end, the minutes gone by stay counted by the old one (the start's costs never change);
 * - a block ended, a day gone by, a block whose time passed by the clock, one taken off (parked, cancelled) or gone from the plan –
 *   refused, the toast says why (`costEditable`).
 * „To i następne” and „Cała seria” change the series (its blocks to come and today's occurrence, not begun). The day is read once a check,
 * without counting it (`plannedDay`: its plan, the facts of its log and its file).
 */
import type { RegenAfter } from '@shared/model/categories'
import { dayRaw } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { blockInfos } from '@shared/engine/blocks'
import { begunBasis, begunCosts, COST_DAY_GONE_TEXT, COST_ENDED_TEXT, COST_PASSED_TEXT, COST_TAKEN_OFF_TEXT, costChangesOf, costEditable, windowPassed } from '@shared/engine/costChange'
import { routineCostsIn, settingsAtMinute, wholeSettingsAt } from '@shared/engine/day'
import { idxOf } from '@shared/engine/grid'
import type { SeriesScope } from '@shared/api'
import type { Costs } from '@shared/model/categories'
import { blockCosts } from '@shared/model/blockCosts'
import { sameOwnCosts, type PlanBlock } from '@shared/model/plan'
import { logicalDayOf } from '@shared/time/day'
import type { RawRecord } from '@shared/api'
import { editOf, logEvents, saveAnswer, trySaveWith, useData, type SaveAnswer, type SendState } from '../../store/data'
import { plannedDay, type PlannedDay } from '../../store/day'
import { toast } from '../../store/ui'
import { MOVE_GONE_TEXT } from '../../store/weekPush'
import { changeInSeries, changeScope } from '../series/seriesScope'
import { touchesSeries } from '../series/seriesForm'
import { patchedBlock } from '../today/dayActions'
import { moveUncountedText, moveUnreadableText } from '../week/weekMove'
import { blockName, type Names } from './blockView'

/** Why the cost of a block is not changed any more – said after „Nie zapisano: ” (one text with the bar's „Koszt ▸”, `costChange.ts`). */
export { COST_DAY_GONE_TEXT, COST_ENDED_TEXT, COST_PASSED_TEXT, COST_TAKEN_OFF_TEXT }

/** The block whose cost changes: its day, its id, and what names it (the question of a series says its name). */
export interface CostTarget {
  date: string
  blockId: string
  names: Names
  /** The view says it is a block of a series (`origin`): the day is read before the question, so the question knows the block as it is. */
  ofSeries: boolean
}

/** What one open window of a tile remembers (D501): the scope of its series picked by its first change (null – not asked yet). */
export interface CostAsk {
  scope: SeriesScope | null
  /**
   * D656 (przegląd 2, uwaga 2): the write only while the block's own cost is this one in the turn of the save (a „Cofnij” of „Przywróć z szablonu”) – another one
   * (a change since, on any computer) stays, said (`COST_KEPT_TEXT`); left out – any.
   */
  expect?: Costs
}

/** A write of a tile's cost that waited for its own cost to be one it no longer is: nothing written (D656). */
export const COST_KEPT_TEXT = 'Koszt tego bloku zmienił się od tego czasu – został.'

/** The block as its day is now: in the plan (null – begun outside it), begun or not, and the day's file the edit is made on; `own` – its own cost at `at`. */
export interface Now {
  block: PlanBlock | null
  begun: boolean
  file: RawRecord | null
  own: () => Costs | null
  /** Added (1.46.0, T3577): the block's whole cost at `at` as its tile tells it (own, else its routine's, variant's, subcategory's); null – not known. */
  costs: () => Costs | null
}

/** A block of today not begun whose time passed by the clock (`windowPassed` – as the forecast drops it). */
function passedNow(day: PlannedDay, id: string, at: number): boolean {
  const g = day.facts.grid
  const infos = blockInfos(g, day.ctx.plan, day.facts, day.ctx.snapshot.settings, routineCostsIn(day.ctx))
  const byId = new Map(infos.map((b) => [b.id, b]))
  const b = byId.get(id)
  return b != null && windowPassed(b, byId, idxOf(g, at))
}

/**
 * The day read now and what it says of the block; a string – why its cost may not be changed. `costGate` false – a field that is not the cost
 * („Regeneracja po bloku”, D713: also of a block over or gone by today): only a day gone by and a block no more refuse it (review xhigh r3).
 */
export async function blockNowOf(date: string, id: string, at = Date.now(), costGate = true): Promise<Now | string> {
  const today = logicalDayOf(at)
  if (date < today) return COST_DAY_GONE_TEXT
  const day = await plannedDay(date, at)
  if (day === 'file') return moveUnreadableText(date)
  if (day === 'log') return moveUncountedText(date)
  const block = day.ctx.plan.find((b) => b.id === id) ?? null
  const f = day.facts.blocks.get(id)
  const begun = f?.startedAt != null
  if (!begun && !block) return MOVE_GONE_TEXT
  const passed = costGate && !begun && date === today && passedNow(day, id, at)
  if (costGate && !costEditable(f, false, passed)) return begun ? COST_ENDED_TEXT : passed ? COST_PASSED_TEXT : COST_TAKEN_OFF_TEXT
  return { block, begun, file: day.file, own: () => ownNow(day, id, block, begun, at), costs: () => costsNow(day, id, begun, at) }
}

/** The block's whole cost at `at` (T3577): a begun one as its tile (`begunCosts`), one not begun – `blockCosts` with the whole settings of the minute. */
function costsNow(day: PlannedDay, id: string, begun: boolean, at: number): Costs | null {
  const g = day.facts.grid
  const k = idxOf(g, at)
  const info = blockInfos(g, day.ctx.plan, day.facts, day.ctx.snapshot.settings, routineCostsIn(day.ctx)).find((b) => b.id === id)
  if (!info) return null
  if (!begun) return blockCosts(info, wholeSettingsAt(day.ctx.snapshot, day.facts, k).categories, info.rules).costs
  return begunCosts(day.ctx, { facts: day.facts, settings: settingsAtMinute(day.ctx.snapshot, day.facts, k).settings, now: k }, info, undefined, k).costs
}

/** The block's own cost now: one not begun – its plan's; a begun one – from its start and its changes at this minute (`begunBasis`, as its tile). */
function ownNow(day: PlannedDay, id: string, block: PlanBlock | null, begun: boolean, at: number): Costs | null {
  if (!begun) return block?.costs ?? null
  const g = day.facts.grid
  const info = blockInfos(g, day.ctx.plan, day.facts, day.ctx.snapshot.settings, routineCostsIn(day.ctx)).find((b) => b.id === id)
  if (!info) return null
  return begunBasis(info, day.facts.blocks.get(id)?.planned, costChangesOf(day.ctx, day.facts).get(id), idxOf(g, at)).own
}

/** In the turn: a begun block – the event; one not begun – its own cost in the plan. */
async function writeCost(t: CostTarget, costs: Costs | null, at: number | undefined, expect?: Costs): Promise<SaveAnswer> {
  const state: SendState = { afterSend: false }
  let logged: boolean | null = null
  let kept = false
  const out = await trySaveWith(async () => {
    const now = await blockNowOf(t.date, t.blockId, at)
    if (typeof now === 'string') throw new Error(now)
    // D656: the block no longer has the cost this write waits for – it stays.
    if (expect && !sameOwnCosts(now.own(), expect)) {
      kept = true
      return []
    }
    if (now.begun) {
      // D501: from this minute to the block's end – the main process stamps the instant (its clock, as every event of the window).
      logged = await logEvents([{ k: 'block.cost', day: t.date, block: t.blockId, costs }])
      return []
    }
    return [editOf(paths.day(t.date), now.file, patchedBlock(dayRaw(now.file, t.date), t.date, now.block!, { costs }))]
  }, state)
  if (kept) {
    toast(COST_KEPT_TEXT, 'info')
    return false
  }
  return logged ?? saveAnswer(out, state)
}

/** D648: why „Nie licz do energii” is not changed – a begun block counts from the facts. */
export const NO_ENERGY_BEGUN_TEXT = 'blok już się zaczął – liczy się z faktów'
/** D648: the toasts of the switch (with „Cofnij”). */
export const NO_ENERGY_ON_TEXT = 'Blok nie liczy się do energii'
export const NO_ENERGY_OFF_TEXT = 'Blok liczy się do energii'
/** D648: „Cofnij” of the switch that met another change of it since (another window, another computer): nothing changes. */
export const NO_ENERGY_CHANGED_TEXT = 'Nie cofnięto: „Nie licz do energii” zmieniono w międzyczasie – zostaje, jak jest.'

/**
 * D648: „Nie licz do energii” of a block not begun, in the window of its tile's cost – its own switch (`on`: true – not counted, false – counted
 * whatever its routine and subcategory say, null – as they say: what „Cofnij” puts back), the same way as its cost (`saveTileCosts`): a block of a
 * series asks the scope once per window (`ask`; „To i następne”, „Cała seria” – the series' change with its own „Cofnij”), the day's file in the
 * turn of the window's saves (the block as the file holds it then, `patchedBlock`) after the same checks (`blockNowOf`). Saved in the day – a
 * toast with „Cofnij” (the block's switch as it was, this block alone – only while the block still has the switch this change gave it, `undo`).
 * `at` – the instant the day is judged at (tests).
 */
export async function saveTileNoEnergy(t: CostTarget, on: boolean | null, o: { ask?: CostAsk; at?: number; undo?: { was: boolean | null } } = {}): Promise<SaveAnswer> {
  const patch = { noEnergy: on }
  if (t.ofSeries && !o.undo) {
    const seen = await blockNowOf(t.date, t.blockId, o.at)
    if (typeof seen === 'string') {
      toast(`Nie zapisano: ${seen}`, 'error', 8000)
      return false
    }
    if (seen.begun || !seen.block) {
      toast(`Nie zapisano: ${NO_ENERGY_BEGUN_TEXT}`, 'error', 8000)
      return false
    }
    const scope = await changeScope({ series: useData.getState().series, block: seen.block, date: t.date, today: logicalDayOf(o.at ?? Date.now()), name: blockName(seen.block, t.names), patch, picked: o.ask?.scope ?? null })
    if (!scope) return false
    if (o.ask) o.ask.scope = scope
    if (scope !== 'only') return changeInSeries(t.date, t.blockId, scope, patch)
  }
  const state: SendState = { afterSend: false }
  let was: boolean | null = null
  let changed = false
  const out = await trySaveWith(async () => {
    const now = await blockNowOf(t.date, t.blockId, o.at)
    if (typeof now === 'string') throw new Error(now)
    if (now.begun || !now.block) throw new Error(NO_ENERGY_BEGUN_TEXT)
    was = now.block.noEnergy ?? null
    // „Cofnij”: only over the switch the change gave (`undo.was` – what the change wrote); changed since – nothing.
    if (o.undo && was !== o.undo.was) {
      changed = true
      return []
    }
    return [editOf(paths.day(t.date), now.file, patchedBlock(dayRaw(now.file, t.date), t.date, now.block, patch))]
  }, state)
  if (changed) {
    toast(NO_ENERGY_CHANGED_TEXT, 'info', 8000)
    return false
  }
  const answer = saveAnswer(out, state)
  if (answer === true && !o.undo) {
    const back = was
    toast(on ? NO_ENERGY_ON_TEXT : NO_ENERGY_OFF_TEXT, 'info', 8000, { label: 'Cofnij', run: () => saveTileNoEnergy(t, back, { at: o.at, undo: { was: on } }) })
  }
  return answer
}

/**
 * D713: „Regeneracja po bloku” of a block in the window of its tile's cost („Tydzień”, „3 dni”) – its own switch, the same way as „Nie licz do energii”
 * (`saveTileNoEnergy`): a block of a series asks the scope once per window, the day's file in the turn of the window's saves (`patchedBlock`). Also a
 * begun block, also one over or gone by today (its proposal comes after its end – no gate of the cost, review xhigh r3; a day gone by and a block no
 * more – refused as before). No toast – the switch shows what it saved.
 */
export async function saveTileRegenAfter(t: CostTarget, mode: RegenAfter, o: { ask?: CostAsk; at?: number } = {}): Promise<SaveAnswer> {
  const patch = { regenAfter: mode }
  // T3377: the series' question only when the series keeps the field (`touchesSeries`).
  if (t.ofSeries && touchesSeries(patch)) {
    const seen = await blockNowOf(t.date, t.blockId, o.at, false)
    if (typeof seen === 'string' || !seen.block) {
      toast(`Nie zapisano: ${typeof seen === 'string' ? seen : 'bloku już nie ma'}`, 'error', 8000)
      return false
    }
    // T3386: a begun occurrence – its own switch, no question (as `saveTileCosts`); the window's scope is not set by it.
    const scope = await changeScope({ series: useData.getState().series, block: seen.block, date: t.date, today: logicalDayOf(o.at ?? Date.now()), name: blockName(seen.block, t.names), patch, picked: o.ask?.scope ?? null, begun: seen.begun })
    if (!scope) return false
    if (o.ask && !seen.begun) o.ask.scope = scope
    if (scope !== 'only') return changeInSeries(t.date, t.blockId, scope, patch)
  }
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(async () => {
    const now = await blockNowOf(t.date, t.blockId, o.at, false)
    if (typeof now === 'string') throw new Error(now)
    if (!now.block) throw new Error('bloku już nie ma')
    return [editOf(paths.day(t.date), now.file, patchedBlock(dayRaw(now.file, t.date), t.date, now.block, patch))]
  }, state)
  return saveAnswer(out, state)
}

/**
 * `ask` – the window's memory of the scope (one object for as long as the window is open); `at` – the instant the day is judged at
 * (tests); left out – the clock at each read (the question may take its time).
 */
export async function saveTileCosts(t: CostTarget, costs: Costs | null, o: { ask?: CostAsk; at?: number } = {}): Promise<SaveAnswer> {
  if (t.ofSeries) {
    const seen = await blockNowOf(t.date, t.blockId, o.at)
    if (typeof seen === 'string') {
      toast(`Nie zapisano: ${seen}`, 'error', 8000)
      return false
    }
    // A begun block of a series changes alone, from now on (no question, the series as it was).
    if (seen.block && !seen.begun) {
      const patch = { costs }
      const scope = await changeScope({ series: useData.getState().series, block: seen.block, date: t.date, today: logicalDayOf(o.at ?? Date.now()), name: blockName(seen.block, t.names), patch, picked: o.ask?.scope ?? null })
      if (!scope) return false
      if (o.ask) o.ask.scope = scope
      if (scope !== 'only') return changeInSeries(t.date, t.blockId, scope, patch)
    }
  }
  return writeCost(t, costs, o.at, o.ask?.expect)
}
