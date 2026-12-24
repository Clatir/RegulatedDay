/**
 * „Ułóż pod energię” as the morning plan asks it (D369, D374, D377) – one count for the window's card and for the bar's „Zatwierdź” in the main process (D1109).
 */
import { nameById, type Names } from '../blockName'
import type { DayFile } from '../model/plan'
import { namingOf } from './context'
import type { DayContext, DayState } from './day'
import { energyNow, type EnergyState } from './energy'
import { energyOrderVariant, lowestEnergy } from './energyOrder'
import { ENERGY_ORDER_ASKED } from './morningList'
import type { Variant } from './variants'

/**
 * The morning plan's „Ułóż pod energię” (D369, D374, D377): the variant of today's plan, or null – none, or left („Zostaw”)
 * for the day (its answer in the day's file, as the plan's other questions: on every computer, to the day's end).
 */
export function energyOrderFor(m: EnergyOrderDay, names: Names): Variant | null {
  if (m.dayFile?.asked[ENERGY_ORDER_ASKED] != null) return null
  const naming = namingOf(m.ctx, m.state.facts)
  return energyOrderVariant(m.ctx, m.state, m.energy, (b) => nameById(b.id, naming, names))
}

/** What the morning plan counts „Ułóż pod energię” on: the day as counted (`DayModel`). */
export type EnergyOrderDay = { ctx: DayContext; state: DayState; energy: EnergyState; dayFile: DayFile | null }

/** The minutes of the clock one count of „Ułóż pod energię” holds for at most (T616). */
export const ENERGY_ORDER_HOLD_MIN = 5

/**
 * What „Ułóż pod energię” depends on in the day counted at a minute (T616): the plan and the snapshot, the routines' costs (D512,
 * T2627), the wake of the day and of the next one and the bedtime's forecast (where the lowest energy is looked for), the log, the energy module and
 * the calibration, the lowest energy from now, the answer „Zostaw”, where the forecast places the blocks (a running one by
 * its end – its start is now) and the clock in steps of `ENERGY_ORDER_HOLD_MIN` (the lowest from now moves with the time).
 * The window's count every 30 s changes it at most every 5 min, a block due now (placed at now) – each minute.
 */
export function energyOrderKey(m: EnergyOrderDay): string {
  const places = m.state.forecast.map((p) => `${p.block.id}:${p.running ? '' : p.from}:${p.to}:${p.bg ? 1 : 0}`).join(',')
  const last = m.ctx.events.at(-1) as { id?: unknown } | undefined
  return [
    JSON.stringify(m.ctx.plan),
    JSON.stringify(m.ctx.snapshot),
    // The costs of the routines (D512): a cost changed in „Rutyny” changes the blocks' costs, not the plan nor the log.
    JSON.stringify(m.ctx.routineCosts ?? null),
    // D648: the routines counted in no energy while not begun in the background – a switch in „Rutyny” changes neither the plan nor the log.
    JSON.stringify(m.ctx.routinesNoEnergy ?? null),
    m.ctx.wakeMin,
    m.ctx.nextWakeMin,
    m.state.bedtime.forecast,
    Math.floor(m.state.now / ENERGY_ORDER_HOLD_MIN),
    m.ctx.events.length,
    String(last?.id ?? ''),
    m.energy.enabled,
    m.energy.variants,
    // D688: today from now on as the lanes count it (what the search counts).
    lowestEnergy(energyNow(m.ctx, m.state, m.energy)) ?? '',
    m.dayFile?.asked[ENERGY_ORDER_ASKED] ?? '',
    places
  ].join('|')
}

/** The same names: the settings are in the key; the window makes `Names` anew at each count, its lists stay. */
const sameNames = (a: Names, b: Names) => a.rd === b.rd && a.routines === b.routines && a.requests === b.requests

/**
 * `energyOrderFor` counted again only when its key changes (T616): the search (orders of each gap, the day counted again)
 * runs in the caller's thread – not for a count of the day that only moved the clock within its step. One memory a caller (the phone's window and host live in one).
 */
export function energyOrderMemo(): { of: (m: EnergyOrderDay, names: Names) => Variant | null; reset: () => void } {
  let last: { key: string; names: Names; value: Variant | null } | null = null
  return {
    of: (m, names) => {
      const key = energyOrderKey(m)
      if (last && last.key === key && sameNames(last.names, names)) return last.value
      const value = energyOrderFor(m, names)
      last = { key, names, value }
      return value
    },
    reset: () => {
      last = null
    }
  }
}
