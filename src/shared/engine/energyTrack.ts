/**
 * The energy's curve beside a day's axis (E2; „Dziś” – D293, the columns of „Tydzień” and „3 dni” – D417): the four pools
 * sampled every `ENERGY_SAMPLE_MIN` minutes and at their bends (T2440) of the day's series (the past from the log, from now on the forecast), and the
 * reserve. One sampling for every place that draws it.
 *
 * A day to come has no check-in (spec: without one the energy is „nieznana”), so its column's forecast starts from the
 * assumed check-in `ASSUMED_CHECKIN` at the day's first minute (T903) – marked `assumed`; so does today until its own check-in
 * (none yet, or skipped – T2430), in its column and beside the axis of „Dziś”; a day gone by only with its own check-in.
 */
import type { AnyEvent, Answer } from '../model/events'
import type { Pool } from '../model/categories'
import type { DayContext, DayState } from './day'
import { computeEnergy, type EnergyState } from './energy'
import { OPEN } from './facts'
import { atOf, logicalSpan, type Grid } from './grid'
import type { HorizonWhen } from './week'
import { logicalMinuteOf } from '../time/day'

/** The step of the samples (minutes of the day). */
export const ENERGY_SAMPLE_MIN = 10
/** Two changes of a minute differ (the engine's unit is 1/2000 of a point – far above this). */
const BEND_EPS = 1e-9

export interface EnergyTrack {
  /** Samples of the four pools (0–100) at logical minutes (`body` – D520). */
  samples: Array<{ at: number; head: number; emotions: number; senses: number; body: number }>
  reserve: number
  /** Counted from the assumed check-in (a day to come – T903; today before its own check-in – T2430), not from one you gave. */
  assumed?: true
  /**
   * The runs of blocks the curve was counted from, as the axis counts minutes (T2571: the cause of a pool going below the reserve is the block that
   * runs at that minute – where the log put it, or the forecast, which may run a block elsewhere than its plan: a block under a fixed session
   * waits). `forecast` – a run still to come; `supposed` – a part of a block of the plan not begun counted at its plan's place (D641), `planStartMin`
   * – `planEndMin` that place. Absent – the plan's hours stand in (`reserveCauses`).
   */
  runs?: Array<{ id: string; startMin: number; endMin: number; background: boolean; forecast: boolean; supposed?: true; planStartMin?: number; planEndMin?: number }>
  /**
   * D641: where the curve stands on blocks of the plan not begun counted as if they ran by the plan (today's drawing – `assumePlan`), in logical
   * minutes, in time order and apart – drawn as assumed (dashed, „ · zakładane” in the hover). Absent – none.
   */
  supposed?: Array<{ from: number; to: number }>
  /**
   * D690, D691: the descents of each pool from now on (`EnergyState.drops`: „now” – a pool at the reserve now, its block the costliest in it now; the
   * next one after now – the block that costs the most in that pool in the minute before it) at their logical minutes – the rings of the cause
   * (`reserveCauses`). Absent – a track without them (built by hand): the descents read from the samples.
   */
  drops?: Array<{ pool: Pool; at: number; id: string | null }>
  /** D710: the spans of „Odcinam się” (`cutoffSpans`) – drawn over the lanes, the hover in one says „odcięcie – koszty stoją”. Absent – none. */
  cutoffs?: ReadonlyArray<{ from: number; to: number }>
}

/**
 * D710 (D702): the spans of „Odcinam się” of a counted day in logical minutes, in time order – one going on up to now (`state.now`); an empty
 * one (ended at its start) – none. The axis of „Dziś” and the lanes of G · E · B · C draw them („Odcięcie HH:MM–HH:MM”).
 */
export function cutoffSpans(state: Pick<DayState, 'grid' | 'facts' | 'now'>): Array<{ from: number; to: number }> {
  return state.facts.disconnect
    .flatMap((d) => {
      const to = Math.min(d.to === OPEN ? state.now : d.to, state.grid.length)
      if (to <= d.from) return []
      const at = logicalSpan(state.grid, d.from, to)
      return [{ from: at.startMin, to: at.endMin }]
    })
    .sort((a, b) => a.from - b.from)
}

/**
 * The curve of a counted day's energy: only when it is known (a check-in) and the module is on – as „Dziś” draws it. A sample every
 * `ENERGY_SAMPLE_MIN` minutes and at every minute where a pool's change of a minute changes (a block's edge, a floor or a ceiling, an
 * anchor, a one-off cost): with costs up to ±100 an hour (D568, T2440) a pool may go down 40 and up again between two samples of the step,
 * or bend from −5 to −0,05 a minute – the curve would smooth over it. Between two such minutes a pool is straight, so the samples hold
 * every low, high and bend. A change of a minute is a whole number of the engine's units: the tolerance only absorbs the division.
 */
export function energyTrack(date: string, grid: Grid, e: EnergyState): EnergyTrack | null {
  if (!e.known || !e.enabled) return null
  const samples: EnergyTrack['samples'] = []
  const n = Math.min(grid.length, e.series.head.length)
  const series = [e.series.head, e.series.emotions, e.series.senses, e.series.body]
  const bends = (k: number) => k > 0 && k < n - 1 && series.some((v) => !(Math.abs(v[k + 1]! - v[k]! - (v[k]! - v[k - 1]!)) < BEND_EPS))
  for (let k = 0; k < n; k++) {
    if (k % ENERGY_SAMPLE_MIN !== 0 && !bends(k)) continue
    const v = { head: e.series.head[k]!, emotions: e.series.emotions[k]!, senses: e.series.senses[k]!, body: e.series.body[k]! }
    if (Number.isFinite(v.head)) samples.push({ at: logicalMinuteOf(date, atOf(grid, k)), ...v })
  }
  const planOf = (plan: { from: number; to: number }) => {
    const at = logicalSpan(grid, plan.from, plan.to)
    return { planStartMin: at.startMin, planEndMin: at.endMin }
  }
  const runs = e.runs?.map((r) => ({ id: r.id, ...logicalSpan(grid, r.from, r.to), background: r.bg, forecast: r.forecast, ...(r.supposed ? { supposed: true as const, ...(r.plan ? planOf(r.plan) : {}) } : {}) }))
  const supposed = e.supposed?.map((x) => {
    const at = logicalSpan(grid, x.from, x.to)
    return { from: at.startMin, to: at.endMin }
  })
  const drops = e.drops?.map((d) => ({ pool: d.pool, at: logicalMinuteOf(date, atOf(grid, d.at)), id: d.id }))
  return { samples, reserve: e.reserve, ...(runs ? { runs } : {}), ...(supposed?.length ? { supposed } : {}), ...(drops ? { drops } : {}) }
}

/** The answers of the assumed check-in of a day to come (T903): „nie” to every question – each pool at 100. */
export const ASSUMED_CHECKIN: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }

/** The assumed check-in as an event of the day, at its first minute (energy only – the day's engine never reads it; also the trial of `trialEnergy.ts`). */
export function assumedCheckin(ctx: DayContext, grid: Grid): AnyEvent {
  const at = grid.start
  return { id: `assumed:${ctx.date}`, c: '', n: 0, t: at, l: at, v: 0, day: ctx.date, dom: 'energy', k: 'energy.checkin', at, answers: ASSUMED_CHECKIN } as AnyEvent
}

/**
 * The curve counted from the assumed check-in (T903, T2430): the day's events and the assumed check-in at its first minute, for
 * the energy only – the event is never logged nor written to a day's file, the day's state stays as counted without it (energy
 * events are passive for the day's engine). `moduleOn` – as in `computeEnergy`; `assumePlan` – today's drawing (D641: the plan's blocks not begun
 * before now as if they ran by the plan). Null: the module off.
 */
export function assumedEnergy(ctx: DayContext, state: DayState, moduleOn: boolean, assumePlan = false): EnergyTrack | null {
  const track = energyTrack(ctx.date, state.grid, computeEnergy({ ...ctx, events: [...ctx.events, assumedCheckin(ctx, state.grid)] }, state, { moduleOn, assumePlan }))
  return track && { ...track, assumed: true }
}

/**
 * The curve of a column (D417), counted by the same engine as „Dziś” (`computeEnergy` of the day as counted): a day gone by
 * from its log as its history, today live – before its own check-in (none yet, skipped) from the assumed one (T2430) –, a day
 * to come from its plan with the assumed check-in. `plan` – the strip of today's column (D641, D647, the drawing only: today's blocks of the plan not
 * begun before now as if they ran by the plan, the flexible ones planned in the background before now at their whole cost; the dot of the month and
 * its title stay with the facts); another day – none: a day to come counts its blocks planned in the background in the day's energy anyway (D652),
 * the dot of its month too. `moduleOn` – the module
 * as the settings have it (a day's own switches in its log win, as in `computeEnergy`). Null: a day gone by without a check-in, or the module off.
 */
export function columnEnergy(ctx: DayContext, state: DayState, when: HorizonWhen, moduleOn: boolean, plan = false): EnergyTrack | null {
  if (when === 'future') return assumedEnergy(ctx, state, moduleOn)
  const assumePlan = plan && when === 'today'
  const e = computeEnergy(ctx, state, { moduleOn, assumePlan })
  return withCutoffs(when === 'past' || e.known || !e.enabled ? energyTrack(ctx.date, state.grid, e) : assumedEnergy(ctx, state, moduleOn, assumePlan), state)
}

/** D710: a track with the day's spans of „Odcinam się” (`cutoffSpans`); none – the track itself. */
export function withCutoffs(track: EnergyTrack | null, state: Pick<DayState, 'grid' | 'facts' | 'now'>): EnergyTrack | null {
  const cutoffs = track ? cutoffSpans(state) : []
  return track && cutoffs.length ? { ...track, cutoffs } : track
}

/** What the dot of a day of the month and the strip share – the light module the window imports (`energyCurve.ts`, T2607). */
export type { DayEnergy, EnergyShade, OnScreen } from './energyCurve'
