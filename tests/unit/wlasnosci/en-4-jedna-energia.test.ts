/**
 * Własności „jednej energii dziś” (D688–D691, N19 – D529, D593, D594): te same liczby w każdym miejscu.
 *
 * Wyrocznia ze specyfikacji i decyzji, nie z kodu:
 * - D688: dziś od teraz – pasy, ostrzeżenie, N3, N22, „Ułóż” i podpis N19 liczą jak pasy przy osi: minione NIEZACZĘTE bloki planu jak odbyte
 *   według planu; gdy takich nie ma, rysunek i fakty to ta sama krzywa;
 * - N19 / D594: podpis „najniższa energia X → Y” mówi o zmianie – bez zmiany (albo zmiana na to samo) X = Y i podpisu nie ma; „X” to najniższa
 *   energia, którą pokazuje ostrzeżenie dnia (ta sama energia dziś – D688);
 * - D690: najniższa energia – od teraz do końca osi.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, energyNow } from '@shared/engine/energy'
import { costTrial, lowestOf, trialLowest } from '@shared/engine/trialEnergy'
import { POOLS, type Costs, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { planBlockFrom, type PlanBlock } from '@shared/model/plan'
import { block, Scenario } from '../engine/dsl'

const RUNS = (numRuns: number): fc.Parameters<unknown> => ({ numRuns, ...(process.env.CI ? { seed: 20261224 } : {}) })

const iso = (d: Date) => d.toISOString().slice(0, 10)
function lastSunday(y: number, m: number): Date {
  const d = new Date(Date.UTC(y, m, 0))
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d
}
const DATES: readonly string[] = (() => {
  const out: string[] = []
  for (let y = 2024; y <= 2030; y++) {
    for (const m of [3, 10]) {
      const sun = lastSunday(y, m)
      out.push(iso(new Date(sun.getTime() - 86_400_000)), iso(sun))
    }
    out.push(`${y}-01-20`, `${y}-04-15`, `${y}-07-25`, `${y}-11-10`)
  }
  return out
})()

function wall(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  const s = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return min >= 1440 ? `${s}+1` : s
}

const CATS = ['analiza', 'projekty', 'nauka', 'inne', 'journaling', 'sprawy', 'posilek', 'regeneracja'] as const
const cost = fc.integer({ min: -100, max: 100 })
const costsArb: fc.Arbitrary<Costs> = fc.record({ head: cost, emotions: cost, senses: cost, body: cost })
const answer = fc.constantFrom<Answer>(0, 1, 2)
const pair = fc.tuple(answer, answer)
const answersArb = fc.record({ head: pair, emotions: pair, senses: pair, body: pair })

interface Day {
  date: string
  checkin: number
  answers: Record<Pool, [Answer, Answer]>
  specs: Array<{ gap: number; min: number; cat: (typeof CATS)[number]; own: Costs | null }>
  /** Minutes after the check-in of „now”. */
  after: number
}
const dayArb: fc.Arbitrary<Day> = fc.record({
  date: fc.constantFrom(...DATES),
  checkin: fc.integer({ min: 72, max: 120 }).map((x) => x * 5),
  answers: answersArb,
  specs: fc.array(fc.record({ gap: fc.integer({ min: 0, max: 40 }), min: fc.integer({ min: 5, max: 150 }), cat: fc.constantFrom(...CATS), own: fc.option(costsArb, { nil: null, freq: 3 }) }), { minLength: 1, maxLength: 6 }),
  after: fc.integer({ min: 1, max: 700 })
})

interface Laid {
  id: string
  from: number
  to: number
}

/** Blocks one after another from 5 min after the check-in, valid records of the plan; a fixed work block at 21:00. */
function lay(d: Day): { plan: PlanBlock[]; laid: Laid[] } {
  const plan: PlanBlock[] = []
  const laid: Laid[] = []
  let at = d.checkin + 5
  d.specs.forEach((sp, i) => {
    const from = at + sp.gap
    const to = from + sp.min
    if (to > 20 * 60) return
    const b: PlanBlock = { ...block({ id: `b${i}`, cat: sp.cat, at: wall(from), min: sp.min, origin: 'user' }), costs: sp.own }
    expect(planBlockFrom(JSON.parse(JSON.stringify(b)), 'user')).not.toBeNull()
    plan.push(b)
    laid.push({ id: b.id, from, to })
    at = to
  })
  return { plan: [...plan, block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })], laid }
}

const scenario = (d: Day, plan: PlanBlock[]) =>
  new Scenario({ date: d.date, plan, wake: wall(d.checkin), settings: { transitionBufferMin: 0 } }).checkin(wall(d.checkin), d.answers)

/** Every block whose planned start is before now began at it: ran as planned, or runs now. */
function runAsPlanned(s: Scenario, laid: readonly Laid[], now: number): void {
  for (const b of laid) {
    if (s.at(wall(b.from)) > now) continue
    s.start(b.id, wall(b.from))
    if (s.at(wall(b.to)) <= now) s.end(b.id, wall(b.to))
  }
}

const same = (a: Float64Array, b: Float64Array) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]) || (Number.isNaN(v) && Number.isNaN(b[i]!)))

describe('D688 – nic do zakładania: rysunek dziś = fakty', () => {
  it('każdy blok z minionym planowanym startem zaczęty o czasie – krzywa z `assumePlan` i bez niej ta sama, także prognoza i najniższa energia', async () => {
    await fc.assert(
      fc.property(dayArb, (d) => {
        const { plan, laid } = lay(d)
        const s = scenario(d, plan)
        // Before the evening block's start (21:00): it too would be a block of the plan not begun.
        const now = Math.min(s.at(wall(d.checkin)) + d.after * 60_000, s.at('20:59'))
        runAsPlanned(s, laid, now)
        const ctx = s.contextAt(now)
        const day = computeDay(ctx)
        const facts = computeEnergy(ctx, day, { moduleOn: true })
        const drawn = computeEnergy(ctx, day, { moduleOn: true, assumePlan: true })
        for (const p of POOLS) if (!same(facts.series[p], drawn.series[p])) expect.fail(`${d.date} teraz +${d.after} min: krzywa ${p} różni się (fakty / rysunek)`)
        expect(drawn.forecast?.min, d.date).toEqual(facts.forecast?.min)
        expect(drawn.forecast?.reserveAt, d.date).toEqual(facts.forecast?.reserveAt)
      }),
      RUNS(30)
    )
  })
})

describe('N19 (D529, D594) – podpis „najniższa energia X → Y”', () => {
  it('bez zmiany: X = Y, ta sama pula; X = najniższa energia ostrzeżenia dnia (`energyNow`)', async () => {
    await fc.assert(
      fc.property(dayArb, fc.boolean(), (d, run) => {
        const { plan, laid } = lay(d)
        const s = scenario(d, plan)
        const now = s.at(wall(d.checkin)) + d.after * 60_000
        if (run) runAsPlanned(s, laid, now)
        const ctx = s.contextAt(now)
        const state = computeDay(ctx)
        const energy = computeEnergy(ctx, state, { moduleOn: true })
        const t = trialLowest({ ctx, state, energy }, { at: now })
        const warn = lowestOf(energyNow(ctx, state, energy))
        expect(t, d.date).not.toBeNull()
        expect(t!.after, `${d.date} teraz +${d.after}`).toBe(t!.before)
        expect(t!.pool).toBe(t!.beforePool)
        expect(t!.before, `${d.date} teraz +${d.after}: podpis a ostrzeżenie`).toBe(warn!.value)
      }),
      RUNS(30)
    )
  })

  it('„Koszt bloku” trwającego bloku zmieniony na ten sam: X = Y (podpisu nie ma)', async () => {
    await fc.assert(
      fc.property(dayArb, (d) => {
        const { plan, laid } = lay(d)
        const s = scenario(d, plan)
        const now = s.at(wall(d.checkin)) + d.after * 60_000
        runAsPlanned(s, laid, now)
        const running = laid.find((b) => s.at(wall(b.from)) <= now && now < s.at(wall(b.to)))
        fc.pre(running != null)
        const p = plan.find((b) => b.id === running!.id)!
        fc.pre(p.costs != null)
        const ctx = s.contextAt(now)
        const state = computeDay(ctx)
        const energy = computeEnergy(ctx, state, { moduleOn: true })
        const change = costTrial({ ctx, state }, p.id, p.costs, now)
        expect(change).not.toBeNull()
        const t = trialLowest({ ctx, state, energy }, change!)
        expect(t!.after, `${d.date} ${p.id} ${JSON.stringify(p.costs)} teraz +${d.after}`).toBe(t!.before)
      }),
      RUNS(40)
    )
  })
})

describe('D512 i D648 w prognozie dnia (rutyny, „Nie licz do energii”)', () => {
  const CHECKIN_STATES = [100, 85, 65, 45, 25] as const
  const clamp = (v: number) => Math.max(0, Math.min(100, v))
  const gen = fc.record({
    date: fc.constantFrom(...DATES),
    answers: answersArb,
    min: fc.integer({ min: 5, max: 120 }),
    own: fc.option(costsArb, { nil: null }),
    routine: fc.option(costsArb, { nil: null }),
    cat: fc.constantFrom('rutyny', 'analiza', 'regeneracja')
  })

  it('blok rutyny bez własnego kosztu schodzi o koszt rutyny (tylko podkategoria rodzaju „rutyna”), własny wygrywa, bez obu – podkategoria', async () => {
    await fc.assert(
      fc.property(gen, (g) => {
        const b: PlanBlock = { ...block({ id: 'r', cat: g.cat, at: '09:00', min: g.min, origin: 'user' }), costs: g.own, routine: 'poranna' }
        expect(planBlockFrom(JSON.parse(JSON.stringify(b)), 'user')).not.toBeNull()
        const plan = [b, block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })]
        const s = new Scenario({ date: g.date, plan, wake: '08:00', settings: { transitionBufferMin: 0 }, ...(g.routine ? { routineCosts: { poranna: g.routine } } : {}) }).checkin('08:00', g.answers)
        const ctx = s.contextAt(s.at('08:01'))
        const day = computeDay(ctx)
        const e = computeEnergy(ctx, day, { moduleOn: true })
        const routineApplies = g.cat === 'rutyny'
        const tile = g.own ?? (routineApplies && g.routine ? g.routine : s.settings.categories[g.cat]!.costs)
        const k = Math.round((s.at('09:00') + g.min * 60_000 - day.grid.start) / 60_000)
        for (const p of POOLS) {
          const want = clamp(CHECKIN_STATES[g.answers[p][0] + g.answers[p][1]]! - tile[p])
          expect(e.series[p][k], `${g.date} ${g.cat} ${p} – kafelek ${JSON.stringify(tile)}`).toBe(want)
        }
      }),
      RUNS(60)
    )
  })

  it('„Nie licz do energii” na niezaczętym bloku: prognoza jak bez tego bloku', async () => {
    await fc.assert(
      fc.property(dayArb, fc.nat(), (d, pick) => {
        const { plan, laid } = lay(d)
        fc.pre(laid.length > 0)
        const id = laid[pick % laid.length]!.id
        const s = new Scenario({ date: d.date, plan: plan.map((b) => (b.id === id ? { ...b, noEnergy: true } : b)), wake: wall(d.checkin), settings: { transitionBufferMin: 0 } }).checkin(wall(d.checkin), d.answers)
        const w = new Scenario({ date: d.date, plan: plan.filter((b) => b.id !== id), wake: wall(d.checkin), settings: { transitionBufferMin: 0 } }).checkin(wall(d.checkin), d.answers)
        const at = s.at(wall(d.checkin)) + 60_000
        const e1 = computeEnergy(s.contextAt(at), computeDay(s.contextAt(at)), { moduleOn: true })
        const e2 = computeEnergy(w.contextAt(at), computeDay(w.contextAt(at)), { moduleOn: true })
        for (const p of POOLS) if (!same(e1.series[p], e2.series[p])) expect.fail(`${d.date} ${id}: krzywa ${p} z blokiem „Nie licz do energii” różni się od dnia bez niego`)
      }),
      RUNS(30)
    )
  })
})

describe('D512 – zaczęty blok rutyny liczy koszt rutyny zapisany przy starcie', () => {
  it('późniejsza zmiana kosztu rutyny w pliku rutyn (bez zdarzenia „routine.cost”) nie zmienia krzywej minionych minut', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...DATES), answersArb, costsArb, costsArb, fc.integer({ min: 5, max: 120 }), (date, answers, was, now, min) => {
        const b: PlanBlock = { ...block({ id: 'r', cat: 'rutyny', at: '09:00', min, origin: 'user' }), routine: 'poranna' }
        const plan = [b, block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })]
        const s = new Scenario({ date, plan, wake: '08:00', settings: { transitionBufferMin: 0 }, routineCosts: { poranna: was } }).checkin('08:00', answers).ran('r', '09:00', wall(9 * 60 + min))
        const at = s.at('20:00')
        const curve = (routineCosts: Record<string, Costs>) => {
          const ctx = { ...s.contextAt(at), routineCosts }
          return computeEnergy(ctx, computeDay(ctx), { moduleOn: true })
        }
        const a = curve({ poranna: was })
        const c = curve({ poranna: now })
        for (const p of POOLS) if (!same(a.series[p], c.series[p])) expect.fail(`${date}: krzywa ${p} zmieniła się po zmianie kosztu rutyny ${JSON.stringify(was)} → ${JSON.stringify(now)}`)
      }),
      RUNS(30)
    )
  })
})
