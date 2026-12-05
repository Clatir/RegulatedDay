/**
 * A day as the week's „Strona B” and the calibration read it: counted once, as its grade counts it (the events the
 * freeze names, as written), with the modules it had – its measure (none for a day without your presence), its samples
 * of time, its evidence of costs, its felt cost by category. The helper process runs it (two weeks or a calibration period at once).
 */
import { isKnown, type FeltCost } from '../model/events'
import { dayEnd } from '../time/day'
import { activityOf } from './activity'
import { costEvidence, timeSamples, type CostEvidence, type TimeSample } from './calibration'
import { computeDay, type DayContext } from './day'
import { categoryFeltsOf, type FeltMinutes } from './felt'
import { countedEvents, isFreeDay } from './freeze'
import { atOf } from './grid'
import { dayMeasure, modulesOfDay, type DayMeasure, type MeasureModules } from './sideB'

export interface DaySummary {
  /** Null: a day without your presence on any computer – nothing measured. */
  measure: DayMeasure | null
  samples: TimeSample[]
  costs: CostEvidence | null
  /**
   * The felt cost of each category (D908, D909, T5001: composed of its blocks' ratings by minutes – `categoryFelts`), whatever the
   * modules (the calibration counts it so, as before 1.52).
   */
  felt: Record<string, FeltCost>
  /** The minutes of each category's felt cost given by a click and by the close's default (D932, `categoryFeltsOf`) – the calibration weighs the default's half. */
  feltMinutes: Record<string, FeltMinutes>
}

/**
 * The day's summary, counting the events `know` names (a day not frozen yet: all of them); `start` – the modules before
 * the day's first change of them (a frozen day's grade has them for the whole day).
 */
export function daySummary(ctx: DayContext, know: Readonly<Record<string, number>>, start: MeasureModules): DaySummary {
  const counted: DayContext = { ...ctx, events: countedEvents(ctx.events, know), now: Math.max(ctx.now, dayEnd(ctx.date)), asWritten: true }
  const state = computeDay(counted)
  const modules = modulesOfDay(counted.events, start)
  const felt = categoryFeltsOf(counted, state)
  const present = counted.events.some((e) => isKnown(e) && e.k === 'presence.first')
  const activity = present ? activityOf(counted.events, state.grid.start, atOf(state.grid, state.grid.length)) : null
  return {
    measure: activity ? dayMeasure(state, counted.events, activity, modules, isFreeDay(state, counted.events)) : null,
    samples: timeSamples(counted, state),
    costs: costEvidence(counted, state, modules.energy),
    felt: felt.felt,
    feltMinutes: felt.minutes
  }
}
