/**
 * Własności energii – koszt całego bloku (D695, D696, D697) i jedna energia dziś (D688, D690).
 *
 * Wyrocznia ze specyfikacji („Model energii” → **Koszty**, „Pierwszy check-in”), nie z kodu:
 * - check-in: wynik puli 0…4 → 100, 85, 65, 45, 25;
 * - koszt bloku to koszt CAŁEGO bloku: 1 = 1 punkt, suma kosztów bloków = spadek na pasie (poza obcięciem do 0–100);
 *   koszt bloku: własny, a bez niego rutyny, wariantu albo podkategorii (D512);
 * - koszt schodzi równo przez minuty bloku; „Przedłuż” i wcześniejsze „Skończyłem” nie zmieniają sumy (D696 p. 1);
 * - luka bez bloku nic nie kosztuje (D696 p. 5);
 * - dziś od teraz – minione niezaczęte bloki planu jak odbyte według planu (D688), prognoza od teraz do końca osi (D690).
 *
 * Dni z różnych pór roku, także doby zmiany czasu (Europe/Warsaw: noc z soboty na ostatnią niedzielę marca i października
 * należy do dnia logicznego soboty – 23 i 25 h).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay, type DayState } from '@shared/engine/day'
import { computeEnergy, type EnergyState } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { costsOf, POOLS, type Costs, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { planBlockFrom, type PlanBlock } from '@shared/model/plan'
import { block, Scenario } from '../engine/dsl'

// A fixed seed in CI (a failure there replays); locally a fresh one each run.
const RUNS = (numRuns: number): fc.Parameters<unknown> => ({ numRuns, ...(process.env.CI ? { seed: 20261221 } : {}) })

const iso = (d: Date) => d.toISOString().slice(0, 10)
/** The last Sunday of a month (1-based). */
function lastSunday(y: number, m: number): Date {
  const d = new Date(Date.UTC(y, m, 0))
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d
}
const minusDay = (d: Date) => new Date(d.getTime() - 86_400_000)
/** Days of every season 2024–2030, with the logical days of both changes of the clock (the Saturday before the last Sunday) and the Sundays. */
const DATES: readonly string[] = (() => {
  const out: string[] = []
  for (let y = 2024; y <= 2030; y++) {
    for (const m of [3, 10]) {
      const sun = lastSunday(y, m)
      out.push(iso(minusDay(sun)), iso(sun))
    }
    out.push(`${y}-01-15`, `${y}-05-20`, `${y}-08-10`, `${y}-11-25`)
  }
  return out
})()

/** Logical minutes → the DSL's wall time („HH:MM”, past midnight „HH:MM+1”). */
function wall(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  const s = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return min >= 1440 ? `${s}+1` : s
}

const CHECKIN_STATES = [100, 85, 65, 45, 25] as const
const clamp = (v: number) => Math.max(0, Math.min(100, v))
/**
 * „Równo” within what never shows (the screen rounds to whole points): each minute the engine rounds what is left over the minutes left to its
 * units (1/2000 – `koszt-calosci.md`), which drifts from the straight line by at most ~d/8 units in a block of d minutes (the worst fraction ¼).
 */
const evenTol = (dur: number) => (dur / 8 + 1) / 2000

/** Categories without a rule of their own on the energy (no session layer, no routine cost, no requests of the bar). */
const CATS = ['analiza', 'projekty', 'nauka', 'inne', 'journaling', 'sprawy', 'posilek', 'regeneracja'] as const
const cost = fc.integer({ min: -100, max: 100 })
const costsArb: fc.Arbitrary<Costs> = fc.record({ head: cost, emotions: cost, senses: cost, body: cost })
const answer = fc.constantFrom<Answer>(0, 1, 2)
const pair = fc.tuple(answer, answer)
const answersArb = fc.record({ head: pair, emotions: pair, senses: pair, body: pair })

interface Spec {
  gap: number
  min: number
  cat: (typeof CATS)[number]
  own: Costs | null
}
const specArb: fc.Arbitrary<Spec> = fc.record({
  gap: fc.integer({ min: 0, max: 40 }),
  min: fc.integer({ min: 5, max: 150 }),
  cat: fc.constantFrom(...CATS),
  own: fc.option(costsArb, { nil: null, freq: 3 })
})

interface Day {
  date: string
  checkin: number
  answers: Record<Pool, [Answer, Answer]>
  specs: Spec[]
}
const dayArb: fc.Arbitrary<Day> = fc.record({
  date: fc.constantFrom(...DATES),
  // 06:00–10:00 in steps of 5 min.
  checkin: fc.integer({ min: 72, max: 120 }).map((x) => x * 5),
  answers: answersArb,
  specs: fc.array(specArb, { minLength: 1, maxLength: 6 })
})

interface Laid {
  id: string
  from: number
  to: number
  costs: Costs
}

/** A work block late in the evening, never reached by the measured minutes: a day with work (as the example tests have). */
const LATER = block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })
const LAST_END = 20 * 60

/** The plan of the day: blocks one after another from 5 min after the check-in, each a valid record of the plan (`planBlockFrom`). */
function lay(d: Day, s0: Scenario | null = null): { plan: PlanBlock[]; laid: Laid[] } {
  const settings = (s0 ?? new Scenario({ date: d.date, plan: [] })).settings
  const plan: PlanBlock[] = []
  const laid: Laid[] = []
  let at = d.checkin + 5
  d.specs.forEach((sp, i) => {
    const from = at + sp.gap
    const to = from + sp.min
    if (to > LAST_END) return
    const b: PlanBlock = { ...block({ id: `b${i}`, cat: sp.cat, at: wall(from), min: sp.min, origin: 'user' }), costs: sp.own }
    // The record is what the data folder accepts (the validator of the plan reads it back).
    const back = planBlockFrom(JSON.parse(JSON.stringify(b)), 'user')
    expect(back, `blok planu ${JSON.stringify(b)}`).not.toBeNull()
    plan.push(b)
    // D512: its own cost, else its subcategory's (no routine, no variant here) – the tile's number.
    laid.push({ id: b.id, from, to, costs: sp.own ?? costsOf(settings.categories[sp.cat]!, null) })
    at = to
  })
  return { plan: [...plan, LATER], laid }
}

const scenario = (d: Day, plan: PlanBlock[]) =>
  new Scenario({ date: d.date, plan, wake: wall(d.checkin), settings: { transitionBufferMin: 0 } }).checkin(wall(d.checkin), d.answers)

/** The pools after the check-in (spec: sum of the two answers 0…4 → 100, 85, 65, 45, 25). */
const fromCheckin = (d: Day): Record<Pool, number> =>
  Object.fromEntries(POOLS.map((p) => [p, CHECKIN_STATES[d.answers[p][0] + d.answers[p][1]]!])) as Record<Pool, number>

/** The expected state at each block's end: the state before minus its whole cost, clipped to 0–100 (the run of a block is monotone). */
function expectedEnds(d: Day, laid: readonly Laid[]): Array<Record<Pool, number>> {
  let st = fromCheckin(d)
  return laid.map((b) => {
    st = Object.fromEntries(POOLS.map((p) => [p, clamp(st[p] - b.costs[p])])) as Record<Pool, number>
    return st
  })
}

function energyAt(s: Scenario, at: number, o: { assumePlan?: boolean } = {}): { day: DayState; e: EnergyState } {
  const ctx = s.contextAt(at)
  const day = computeDay(ctx)
  return { day, e: computeEnergy(ctx, day, { moduleOn: true, ...o }) }
}
/** The day counted the next day: all of it from the log. */
const pastOf = (s: Scenario) => energyAt(s, s.at('05:00+1') + 24 * 3_600_000)
/** The day counted today, half an hour after its last block (the measured minutes all from the log; cheaper than the day gone by). */
const afterOf = (s: Scenario, lastTo: number) => energyAt(s, s.at(wall(lastTo + 30)) + 60_000)

const close = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol
function expectPoolsAt(e: EnergyState, k: number, want: Record<Pool, number>, what: string) {
  for (const p of POOLS) {
    const got = e.series[p][k]!
    if (!close(got, want[p])) expect.fail(`${what}: pula ${p} = ${got}, oczekiwane ${want[p]}`)
  }
}

describe('D695 – suma kosztów kafelków = spadek na pasie (dzień miniony, wszystko z logu)', () => {
  it('po każdym bloku: stan = stan przed nim − jego koszt całości (obcięty do 0–100); luka bez bloku nic nie zmienia', async () => {
    await fc.assert(
      fc.property(dayArb, (d) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const s = scenario(d, plan)
        for (const b of laid) s.ran(b.id, wall(b.from), wall(b.to))
        const { day, e } = pastOf(s)
        const ends = expectedEnds(d, laid)
        let before = fromCheckin(d)
        laid.forEach((b, i) => {
          const kFrom = idxOf(day.grid, s.at(wall(b.from)))
          const kTo = idxOf(day.grid, s.at(wall(b.to)))
          // A gap before the block costs nothing (D696 p. 5).
          expectPoolsAt(e, kFrom, before, `${d.date} początek ${b.id}`)
          expectPoolsAt(e, kTo, ends[i]!, `${d.date} koniec ${b.id} (${wall(b.from)}–${wall(b.to)})`)
          before = ends[i]!
        })
        // After the last block nothing more (the evening block never began).
        const last = laid[laid.length - 1]!
        expectPoolsAt(e, idxOf(day.grid, s.at(wall(last.to))) + 3, before, `${d.date} po ostatnim bloku`)
      }),
      RUNS(12)
    )
  })

  it('koszt schodzi równo przez blok (D696 p. 1): w minucie j bloku d minut – j/d kosztu (z dokładnością zaokrąglenia jednostek silnika), gdy nic nie obcina', async () => {
    await fc.assert(
      fc.property(dayArb, (d) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const s = scenario(d, plan)
        for (const b of laid) s.ran(b.id, wall(b.from), wall(b.to))
        const { day, e } = afterOf(s, laid[laid.length - 1]!.to)
        const ends = expectedEnds(d, laid)
        let before = fromCheckin(d)
        laid.forEach((b, i) => {
          const k0 = idxOf(day.grid, s.at(wall(b.from)))
          const dur = idxOf(day.grid, s.at(wall(b.to))) - k0
          for (const p of POOLS) {
            const straight = before[p] - b.costs[p]
            if (straight < 0 || straight > 100) continue // clipped – only the end holds (the first test)
            for (let j = 0; j <= dur; j++) {
              const want = before[p] - (b.costs[p] * j) / dur
              const got = e.series[p][k0 + j]!
              if (!close(got, want, evenTol(dur))) expect.fail(`${d.date} ${b.id} pula ${p} minuta ${j}/${dur}: ${got}, oczekiwane ${want}`)
            }
          }
          before = ends[i]!
        })
      }),
      RUNS(40)
    )
  })
})

describe('D695 – prognoza dnia (nic jeszcze nie zaczęte) schodzi o sumę kosztów kafelków', () => {
  it('tuż po check-inie: prognoza na końcu każdego bloku = stan przed nim − koszt całości', async () => {
    await fc.assert(
      fc.property(dayArb, (d) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const s = scenario(d, plan)
        const { day, e } = energyAt(s, s.at(wall(d.checkin)) + 60_000)
        const ends = expectedEnds(d, laid)
        laid.forEach((b, i) => expectPoolsAt(e, idxOf(day.grid, s.at(wall(b.to))), ends[i]!, `${d.date} prognoza, koniec ${b.id} (${wall(b.from)}–${wall(b.to)})`))
      }),
      RUNS(60)
    )
  })
})

describe('D688 – dziś od teraz: minione niezaczęte bloki planu jak odbyte według planu', () => {
  it('z `assumePlan` stan na końcu każdego bloku = suma kosztów kafelków, w każdej chwili „teraz” (nic nie kliknięte)', async () => {
    await fc.assert(
      fc.property(dayArb, fc.integer({ min: 1, max: 600 }), (d, after) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const s = scenario(d, plan)
        const now = Math.min(s.at(wall(d.checkin)) + after * 60_000, s.at(wall(LAST_END)))
        const { day, e } = energyAt(s, now, { assumePlan: true })
        const ends = expectedEnds(d, laid)
        laid.forEach((b, i) => expectPoolsAt(e, idxOf(day.grid, s.at(wall(b.to))), ends[i]!, `${d.date} teraz +${after} min, koniec ${b.id} (${wall(b.from)}–${wall(b.to)})`))
      }),
      RUNS(30)
    )
  })
})

describe('D690 – najniższa energia prognozy: od teraz do końca osi', () => {
  it('`forecast.min` = najmniejszy stan krzywej od minuty „teraz” do końca osi; `reserveAt` – pierwsza minuta na rezerwie albo niżej (D689)', async () => {
    await fc.assert(
      fc.property(dayArb, fc.integer({ min: 1, max: 600 }), fc.boolean(), (d, after, assume) => {
        const { plan } = lay(d)
        const s = scenario(d, plan)
        const now = s.at(wall(d.checkin)) + after * 60_000
        const { day, e } = energyAt(s, now, { assumePlan: assume })
        expect(e.forecast).not.toBeNull()
        const k = idxOf(day.grid, now)
        for (const p of POOLS) {
          const tail = Array.from(e.series[p].subarray(k, day.grid.length + 1))
          expect(e.forecast!.min[p], `${d.date} ${p} min`).toBe(Math.min(...tail))
          const first = tail.findIndex((v) => v <= e.reserve)
          expect(e.forecast!.reserveAt[p], `${d.date} ${p} reserveAt`).toBe(first < 0 ? null : k + first)
        }
      }),
      RUNS(30)
    )
  })
})

describe('D696 p. 1 – zmiana długości nie zmienia kosztu całości', () => {
  const one = fc.record({
    date: fc.constantFrom(...DATES),
    answers: answersArb,
    costs: costsArb,
    min: fc.integer({ min: 10, max: 180 }),
    cat: fc.constantFrom(...CATS),
    // < 0: „Skończyłem” that many minutes before the planned end; > 0: „Przedłuż” by that many minutes, clicked inside the block.
    change: fc.integer({ min: -170, max: 120 }).filter((x) => x !== 0),
    clickAt: fc.double({ min: 0.05, max: 0.95, noNaN: true })
  })

  it('wcześniejsze „Skończyłem” albo „Przedłuż”: na końcu bloku spadek = koszt całości, potem nic', async () => {
    await fc.assert(
      fc.property(one, (o) => {
        const change = Math.max(o.change, 1 - o.min)
        const d: Day = { date: o.date, checkin: 8 * 60, answers: o.answers, specs: [{ gap: 0, min: o.min, cat: o.cat, own: o.costs }] }
        const { plan, laid } = lay(d)
        const b = laid[0]!
        const s = scenario(d, plan).start(b.id, wall(b.from))
        let end = b.to
        if (change > 0) {
          const click = b.from + Math.max(1, Math.min(o.min - 1, Math.round(o.min * o.clickAt)))
          s.extend(b.id, change, wall(click))
          end = b.to + change
        } else end = b.to + change
        s.end(b.id, wall(end))
        const { day, e } = afterOf(s, end)
        const want = expectedEnds(d, laid)[0]!
        expectPoolsAt(e, idxOf(day.grid, s.at(wall(end))), want, `${o.date} ${o.cat} ${o.min} min, zmiana ${change}`)
        expectPoolsAt(e, idxOf(day.grid, s.at(wall(end))) + 30, want, `${o.date} 30 min po końcu`)
      }),
      RUNS(80)
    )
  })
})

describe('Blok liczy się tak, jak się zaczął (spec „Zdarzenie startu bloku zapisuje … koszty … z tej chwili”, D512)', () => {
  it('zmiana własnego kosztu bloku w planie po jego starcie (bez „Koszt bloku”) nie zmienia krzywej dnia minionego', async () => {
    await fc.assert(
      fc.property(dayArb, fc.array(costsArb, { minLength: 6, maxLength: 6 }), (d, other) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const s = scenario(d, plan)
        for (const b of laid) s.ran(b.id, wall(b.from), wall(b.to))
        const a = pastOf(s)
        // The same log, the plan edited afterwards: other own costs (or none) on every begun block.
        const edited = plan.map((p, i) => (p.id === 'later' ? p : { ...p, costs: i % 2 ? other[i]! : null }))
        const ctx = { ...s.contextAt(s.at('05:00+1') + 24 * 3_600_000), plan: edited }
        const day = computeDay(ctx)
        const e = computeEnergy(ctx, day, { moduleOn: true })
        for (const p of POOLS) {
          const k = a.e.series[p].findIndex((v, i) => !Object.is(v, e.series[p][i]) && !(Number.isNaN(v) && Number.isNaN(e.series[p][i]!)))
          if (k >= 0) expect.fail(`${d.date} pula ${p}: minuta ${k} ${a.e.series[p][k]} → ${e.series[p][k]} po zmianie planu`)
        }
      }),
      RUNS(8)
    )
  })
})
