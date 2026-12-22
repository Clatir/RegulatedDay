/**
 * Property tests – the places „Zaplanuj…” offers (D659, with „Rozłóż w luki” D624; spec „Sprawy”): in each free gap of a day one place – the
 * first start on the grid of 5 min that holds the sprawa or the whole group one after another – from now and the wake to the maximum, nothing
 * else moved (a gap is where the forecast shows no block of the foreground). Days of every season, the nights the clock changes.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import type { GapCase } from '@shared/engine/gapFill'
import { dayPlaces, type SlotDay } from '@shared/engine/gapSlots'
import { idxOfLogical } from '@shared/engine/grid'
import { newUserBlock } from '@shared/engine/planEdit'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { Scenario } from '../engine/dsl'

const RUN = { seed: Number(process.env.FC_SEED ?? 20261221), numRuns: 40 }

const CHANGE_DAYS = (() => {
  const out: string[] = []
  for (let y = 2024; y <= 2030; y++)
    for (const m of [3, 10]) {
      const last = new Date(Date.UTC(y, m, 0))
      out.push(addDays(new Date(Date.UTC(y, m - 1, last.getUTCDate() - last.getUTCDay())).toISOString().slice(0, 10), -1))
    }
  return out
})()
const anyDate = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 7 * 365 + 1 }).map((n) => addDays('2024-01-01', n)) },
  { weight: 1, arbitrary: fc.constantFrom(...CHANGE_DAYS) }
)

/** Up to 5 blocks of yours between 06:00 and 21:00, some in the background. */
const planGen: fc.Arbitrary<PlanBlock[]> = fc
  .array(fc.record({ at: fc.integer({ min: 72, max: 252 }), min: fc.integer({ min: 10, max: 180 }), bg: fc.boolean(), fixed: fc.boolean() }), { maxLength: 5 })
  .map((xs) => xs.map((x, i) => planBlock({ id: `p${i}`, categoryId: 'inne', startMin: x.at * 5, durationMin: x.min, background: x.bg ? true : null, fixed: x.fixed && !x.bg, origin: 'user' })))

const casesGen: fc.Arbitrary<GapCase[]> = fc
  .array(fc.integer({ min: 5, max: 120 }), { minLength: 1, maxLength: 3 })
  .map((lens) => lens.map((min, i) => ({ id: `t${i}`, block: (startMin: number) => newUserBlock('inne', startMin, min, undefined, { task: `t${i}` }) })))

/** A day to come, counted the day before at noon: the wake 06:00, the maximum of an ordinary day. */
function dayOf(date: string, plan: PlanBlock[]): SlotDay {
  const s = new Scenario({ date, plan, wake: '06:00', settings: { transitionBufferMin: 0 } })
  const ctx = s.contextAt(placeLogical(addDays(date, -1), 720), { snapshot: { ...s.snapshot, blocks: [] } })
  const state = computeDay(ctx)
  return { ctx, state, energy: computeEnergy(ctx, state, { moduleOn: false }) }
}

describe('„Zaplanuj…” – wolne miejsca (D659, D624) – własności', () => {
  it('każde miejsce: od pobudki do maksimum, start na siatce 5 min, mieści całą grupę, nie nachodzi na blok pierwszego planu; miejsca po kolei i rozłączne', async () => {
    let seen = 0
    await fc.assert(
      fc.property(anyDate, planGen, casesGen, (date, plan, cases) => {
        const day = dayOf(date, plan)
        const places = Array.from(dayPlaces(day, cases))
        seen += places.length
        const g = day.state.grid
        const total = cases.reduce((s, c) => s + c.block(600).durationMin, 0)
        const busy = day.state.forecast.filter((p) => !p.bg)
        let last = -Infinity
        for (const p of places) {
          expect(p.startMin).toBeGreaterThanOrEqual(day.ctx.wakeMin)
          expect(p.endMin).toBeLessThanOrEqual(day.state.params.maxMin)
          expect(p.startMin % 5).toBe(0)
          expect(p.endMin - p.startMin).toBeGreaterThanOrEqual(total)
          const from = idxOfLogical(g, p.startMin)
          const to = idxOfLogical(g, p.endMin)
          for (const b of busy) expect(b.to <= from || b.from >= to, `${p.startMin}–${p.endMin} na ${b.block.id} ${b.from}–${b.to}`).toBe(true)
          expect(p.startMin).toBeGreaterThanOrEqual(last)
          last = p.endMin
          // The day's plan with them put there: every other block where it was (nothing else moved).
          for (const b of plan) expect(p.plan.find((x) => x.id === b.id)?.startMin).toBe(b.startMin)
        }
      }),
      RUN
    )
    // Not vacuous: the days give places (several a day on average).
    expect(seen).toBeGreaterThan(RUN.numRuns)
  })

  it('dzień pusty: jedno miejsce od pobudki (pierwszy start, który mieści grupę)', async () => {
    await fc.assert(
      fc.property(anyDate, casesGen, (date, cases) => {
        const day = dayOf(date, [])
        const places = Array.from(dayPlaces(day, cases))
        expect(places).toHaveLength(1)
        expect(places[0]!.startMin).toBe(day.ctx.wakeMin)
      }),
      { ...RUN, numRuns: 20 }
    )
  })
})
