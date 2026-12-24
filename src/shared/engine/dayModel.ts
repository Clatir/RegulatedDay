/**
 * A day counted by the engine's own functions from its data (`DayData`) – one count for the main window (`store/day.ts`) and for the main process's morning plan
 * of the bar (D1109, `main/data/morning.ts`): the same data give the same day.
 */
import type { DayData } from '../api'
import { marketDay } from '../calendar/holidays'
import type { AnyEvent, DaySnapshot } from '../model/events'
import { dayFileFrom, type DayFile } from '../model/plan'
import { addDays } from '../time/zone'
import { dayContextOf, snapshotOf, type PlanInputs } from './context'
import { computeDay, type DayContext, type DayState } from './day'
import { computeEnergy, type EnergyState } from './energy'

export interface DayModel {
  date: string
  data: DayData
  dayFile: DayFile | null
  snapshot: DaySnapshot
  /** The snapshot is the day's own (the leader made the day); otherwise computed now from the files. */
  fromLog: boolean
  ctx: DayContext
  state: DayState
  energy: EnergyState
  events: AnyEvent[]
}

/**
 * The day from its data and the plan's inputs at `at` (also for previews: the wizard counts a day it has not written);
 * `calibration` – the calibration period (reactions of energy only inform).
 */
export function countDay(date: string, data: DayData, inputs: PlanInputs, at: number, energyOn = true, calibration = false): DayModel {
  const events = data.events as AnyEvent[]
  const dayFile = data.dayFile ? dayFileFrom(data.dayFile, date) : null
  const nextFile = data.nextFile ? dayFileFrom(data.nextFile, addDays(date, 1)) : null
  const src = { date, events, dayFile, nextFile }
  const { snapshot, fromLog } = snapshotOf(inputs, src, marketDay, at)
  const ctx = dayContextOf(inputs, src, marketDay, at)
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: energyOn, calibration })
  return { date, data, dayFile, snapshot, fromLog, ctx, state, energy, events }
}
