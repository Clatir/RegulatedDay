/**
 * Własności energii – pule w granicach, brak NaN, kotwice i zejścia do rezerwy, na dniach o dowolnym przebiegu (bloki zachodzące na siebie,
 * w tle, stałe, przedłużone, skończone wcześniej, trwające, „Koszt bloku” w trakcie, prośby, „Odcinam się”, sygnały, oceny względne), także przez
 * noc zmiany czasu (Europe/Warsaw, ostatnia niedziela marca i października 2024–2030 – dzień logiczny soboty ma 23 albo 25 h).
 *
 * Wyrocznia ze specyfikacji („Model energii”):
 * - „Cztery pule w skali 0–100”; „Stan jest liczony w sposób ciągły i obcinany do zakresu 0–100”;
 * - check-in: wynik puli 0…4 → 100, 85, 65, 45, 25; od niego liczy się energia (wcześniej „nieznana”);
 * - sygnały: „Okulary” i „Zatyczki” bodźce −10, „Więcej bujania” G · E · B −5 (ciało bez zmiany, D522), „Drażnią pytania” emocje −10;
 *   ocena względna −10 / 0 / +10 wybranej puli; „Check-in i sygnały to kotwice” – stan po kotwicy liczy się od stanu zapisanego przy niej;
 * - „Pula jest na poziomie rezerwy, gdy jej stan jest równy rezerwie albo niższy … Zejście do rezerwy to pierwsza taka chwila dnia albo pierwsza
 *   po wzroście puli powyżej rezerwy plus 5. Pasek … zostaje taki, dopóki pula nie wzrośnie powyżej rezerwy plus 5” (D689).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, type EnergyState } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { POOLS, type Costs, type Pool } from '@shared/model/categories'
import type { Answer, Signal } from '@shared/model/events'
import { planBlockFrom, type PlanBlock } from '@shared/model/plan'
import { dayEnd } from '@shared/time/day'
import { block, Scenario } from '../engine/dsl'

const RUNS = (numRuns: number): fc.Parameters<unknown> => ({ numRuns, ...(process.env.CI ? { seed: 20261222 } : {}) })

const iso = (d: Date) => d.toISOString().slice(0, 10)
function lastSunday(y: number, m: number): Date {
  const d = new Date(Date.UTC(y, m, 0))
  d.setUTCDate(d.getUTCDate() - d.getUTCDay())
  return d
}
/** The logical days of the changes of the clock (the Saturday before the last Sunday of March and October – 23 and 25 h) and days of every season. */
const DATES: readonly string[] = (() => {
  const out: string[] = []
  for (let y = 2024; y <= 2030; y++) {
    for (const m of [3, 10]) {
      const sun = lastSunday(y, m)
      out.push(iso(new Date(sun.getTime() - 86_400_000)), iso(sun))
    }
    out.push(`${y}-02-10`, `${y}-06-21`, `${y}-09-01`, `${y}-12-24`)
  }
  return out
})()
const DST_DAYS: readonly string[] = DATES.filter((_, i) => i % 8 === 0 || i % 8 === 2)

function wall(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  const s = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  return min >= 1440 ? `${s}+1` : s
}

const CHECKIN_STATES = [100, 85, 65, 45, 25] as const
const clamp = (v: number) => Math.max(0, Math.min(100, v))
/** Spec „Sygnały w ciągu dnia” – what a signal does to each pool. */
const SIGNAL_EFFECT: Record<Signal, Record<Pool, number>> = {
  glasses: { head: 0, emotions: 0, senses: -10, body: 0 },
  earplugs: { head: 0, emotions: 0, senses: -10, body: 0 },
  rocking: { head: -5, emotions: -5, senses: -5, body: 0 },
  questions: { head: 0, emotions: -10, senses: 0, body: 0 }
}

const CATS = ['analiza', 'projekty', 'nauka', 'inne', 'journaling', 'sprawy', 'posilek', 'regeneracja', 'rutyny', 'prosby', 'sesja', 'wyklad', 'zajecia-zdalne', 'dojazd', 'ogladanie'] as const
const cost = fc.integer({ min: -100, max: 100 })
const costsArb: fc.Arbitrary<Costs> = fc.record({ head: cost, emotions: cost, senses: cost, body: cost })
const answer = fc.constantFrom<Answer>(0, 1, 2)
const pair = fc.tuple(answer, answer)
const answersArb = fc.record({ head: pair, emotions: pair, senses: pair, body: pair })
const poolsArb = fc.record({ head: fc.integer({ min: 0, max: 100 }), emotions: fc.integer({ min: 0, max: 100 }), senses: fc.integer({ min: 0, max: 100 }), body: fc.integer({ min: 0, max: 100 }) })

/** Logical minutes 05:00 – 03:30 of the night after (across the change of the clock at 02:00 / 03:00). */
const minute = fc.integer({ min: 300, max: 1650 })

interface BlockGen {
  cat: (typeof CATS)[number]
  at: number
  min: number
  own: Costs | null
  bg: boolean
  fixed: boolean
  /** null – never begun; else minutes after its planned start it began. */
  late: number | null
  /** How it went: ran its length, ended early / late by `by`, „Przedłuż” by `by`, still running. */
  how: 'plan' | 'end' | 'extend' | 'open'
  by: number
  /** „Koszt bloku” clicked at this share of its run (null – none) with these costs (null – „Jak podkategoria”). */
  change: { share: number; costs: Costs | null } | null
}
const blockGen: fc.Arbitrary<BlockGen> = fc.record({
  cat: fc.constantFrom(...CATS),
  at: minute,
  min: fc.integer({ min: 1, max: 240 }),
  own: fc.option(costsArb, { nil: null }),
  bg: fc.boolean(),
  fixed: fc.boolean(),
  late: fc.option(fc.integer({ min: -20, max: 60 }), { nil: null, freq: 4 }),
  how: fc.constantFrom('plan', 'end', 'extend', 'open'),
  by: fc.integer({ min: -200, max: 120 }),
  change: fc.option(fc.record({ share: fc.double({ min: 0, max: 1, noNaN: true }), costs: fc.option(costsArb, { nil: null }) }), { nil: null, freq: 4 })
})

type AnchorGen = { at: number; kind: 'signal'; signal: Signal; before: Record<Pool, number> | null } | { at: number; kind: 'relative'; pool: Pool; delta: -10 | 0 | 10; before: Record<Pool, number> | null }
const anchorGen: fc.Arbitrary<AnchorGen> = fc.oneof(
  fc.record({ at: minute, kind: fc.constant('signal' as const), signal: fc.constantFrom<Signal>('glasses', 'earplugs', 'rocking', 'questions'), before: fc.option(poolsArb, { nil: null, freq: 4 }) }),
  fc.record({ at: minute, kind: fc.constant('relative' as const), pool: fc.constantFrom<Pool>(...POOLS), delta: fc.constantFrom<-10 | 0 | 10>(-10, 0, 10), before: fc.option(poolsArb, { nil: null, freq: 4 }) })
)

interface DayGen {
  date: string
  checkin: number | null
  answers: Record<Pool, [Answer, Answer]>
  blocks: BlockGen[]
  anchors: AnchorGen[]
  requests: Array<{ at: number; min: number }>
  cutoffs: Array<{ at: number; min: number }>
  /** Minutes after 05:00 of „now”; past the day's end – the day gone by. */
  now: number
  assume: boolean
}
const dayGen = (dates: readonly string[]): fc.Arbitrary<DayGen> =>
  fc.record({
    date: fc.constantFrom(...dates),
    checkin: fc.option(fc.integer({ min: 300, max: 900 }), { nil: null, freq: 8 }),
    answers: answersArb,
    blocks: fc.array(blockGen, { maxLength: 7 }),
    anchors: fc.array(anchorGen, { maxLength: 5 }),
    requests: fc.array(fc.record({ at: minute, min: fc.integer({ min: 1, max: 90 }) }), { maxLength: 2 }),
    cutoffs: fc.array(fc.record({ at: minute, min: fc.integer({ min: 1, max: 120 }) }), { maxLength: 2 }),
    now: fc.integer({ min: 0, max: 1500 }),
    assume: fc.boolean()
  })

interface Built {
  s: Scenario
  nowAt: number
  /** Anchors with a known state before them, at a minute of their own (no other anchor there). */
  anchors: Array<{ at: number; want: Record<Pool, number> }>
}

/** The day: a valid plan (`planBlockFrom`) and its log in time order, as far as „now”. */
function build(g: DayGen): Built {
  const plan: PlanBlock[] = g.blocks.map((b, i) => {
    const p: PlanBlock = { ...block({ id: `b${i}`, cat: b.cat, at: wall(b.at), min: b.min, fixed: b.fixed, bg: b.bg, origin: 'user' }), costs: b.own }
    expect(planBlockFrom(JSON.parse(JSON.stringify(p)), 'user'), `blok planu ${JSON.stringify(p)}`).not.toBeNull()
    return p
  })
  // A work block in the evening: a day with work.
  plan.push(block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true }))
  const s = new Scenario({ date: g.date, plan, wake: wall(g.checkin ?? 360), settings: { transitionBufferMin: 0 } })
  const base = s.at('05:00')
  const nowAt = base + g.now * 60_000
  type Act = { t: number; o: number; run: () => void }
  const acts: Act[] = []
  const at = (min: number) => s.at(wall(min))
  const add = (t: number, run: () => void) => acts.push({ t, o: acts.length, run })
  if (g.checkin != null) add(at(g.checkin), () => s.checkin(wall(g.checkin!), g.answers))
  g.blocks.forEach((b, i) => {
    if (b.late == null) return
    const id = `b${i}`
    const from = at(b.at) + b.late * 60_000
    const len = b.how === 'end' ? Math.max(1, b.min + b.by) : b.min
    add(from, () => s.write([{ k: 'block.start', block: id, at: from, bg: b.bg, planned: { categoryId: b.cat, variantId: null, durationMin: b.min, fixed: b.fixed, costs: b.own, bgCostPct: null }, confirmUntil: null, how: 'click' }], from))
    if (b.how === 'extend') {
      const click = from + Math.max(1, Math.floor(b.min / 2)) * 60_000
      add(click, () => s.write([{ k: 'block.extend', block: id, at: click, minutes: Math.max(1, Math.abs(b.by)) }], click))
    }
    if (b.change) {
      const ch = from + Math.round(b.change.share * len) * 60_000
      const costs = b.change.costs
      add(ch, () => s.write([{ k: 'block.cost', block: id, at: ch, costs }], ch))
    }
    if (b.how !== 'open') {
      const end = from + (b.how === 'extend' ? b.min + Math.max(1, Math.abs(b.by)) : len) * 60_000
      add(end, () => s.write([{ k: 'block.end', block: id, at: end, done: true, rule: null }], end))
    }
  })
  g.requests.forEach((r, i) => {
    const t0 = at(r.at)
    add(t0, () => s.write([{ k: 'request.start', request: `r${i}`, at: t0, mode: 'now', person: null, estimateMin: null, hardEndAt: null }], t0))
    add(t0 + r.min * 60_000, () => s.write([{ k: 'request.end', request: `r${i}`, at: t0 + r.min * 60_000 }], t0 + r.min * 60_000))
  })
  g.cutoffs.forEach((c) => {
    const t0 = at(c.at)
    add(t0, () => s.write([{ k: 'disconnect.start', at: t0 }], t0))
    add(t0 + c.min * 60_000, () => s.write([{ k: 'disconnect.end', at: t0 + c.min * 60_000 }], t0 + c.min * 60_000))
  })
  const anchorMinutes = new Map<number, number>()
  for (const a of g.anchors) anchorMinutes.set(at(a.at), (anchorMinutes.get(at(a.at)) ?? 0) + 1)
  if (g.checkin != null) anchorMinutes.set(at(g.checkin), (anchorMinutes.get(at(g.checkin)) ?? 0) + 1)
  const anchors: Built['anchors'] = []
  for (const a of g.anchors) {
    const t = at(a.at)
    const before = a.before
    if (a.kind === 'signal') add(t, () => s.write([{ k: 'energy.signal', at: t, signal: a.signal, before, dom: 'energy' }], t))
    else add(t, () => s.write([{ k: 'energy.relative', at: t, pool: a.pool, delta: a.delta, before, dom: 'energy' }], t))
    const effect = a.kind === 'signal' ? SIGNAL_EFFECT[a.signal] : Object.fromEntries(POOLS.map((p) => [p, p === a.pool ? a.delta : 0]))
    if (before && g.checkin != null && t > at(g.checkin) && t <= nowAt && anchorMinutes.get(t) === 1)
      anchors.push({ at: t, want: Object.fromEntries(POOLS.map((p) => [p, clamp(before[p] + effect[p]!)])) as Record<Pool, number> })
  }
  acts.sort((a, b) => a.t - b.t || a.o - b.o)
  for (const a of acts) if (a.t <= nowAt) a.run()
  return { s, nowAt, anchors }
}

function energyOf(b: Built, assume: boolean): { e: EnergyState; grid: ReturnType<typeof computeDay>['grid']; now: number } {
  const ctx = b.s.contextAt(b.nowAt)
  const day = computeDay(ctx)
  return { e: computeEnergy(ctx, day, { moduleOn: true, assumePlan: assume }), grid: day.grid, now: Math.min(day.now, day.grid.length) }
}

const inRange = (v: number) => Number.isFinite(v) && v >= 0 && v <= 100

describe('Pule w granicach 0–100 i bez NaN – każdy przebieg dnia', () => {
  const check = (g: DayGen) => {
    const b = build(g)
    const { e, grid } = energyOf(b, g.assume)
    const what = `${g.date} teraz 05:00+${g.now} min`
    expect(e.known, what).toBe(g.checkin != null && b.s.at(wall(g.checkin)) <= b.nowAt)
    if (!e.known) return
    const k0 = e.checkinAt!
    for (const p of POOLS) {
      const series = e.series[p]
      expect(series.length, what).toBe(grid.length + 1)
      for (let k = k0; k <= grid.length; k++) if (!inRange(series[k]!)) expect.fail(`${what}: pula ${p}, minuta ${k} = ${series[k]}`)
      if (e.now) expect(inRange(e.now[p]), `${what} now ${p}`).toBe(true)
      if (e.shown) expect(Number.isInteger(e.shown[p]) && inRange(e.shown[p]), `${what} shown ${p}`).toBe(true)
      if (e.forecast) expect(inRange(e.forecast.min[p]), `${what} forecast.min ${p}`).toBe(true)
    }
    // „Wyświetlanie zaokrągla do pełnych jednostek, połówki w górę”: the number shown now is the exact state rounded so.
    if (e.now && e.shown) for (const p of POOLS) expect(e.shown[p], `${what} shown ${p}`).toBe(Math.floor(e.now[p] + 0.5 + 1e-9))
  }

  it('dni z różnych pór roku', async () => {
    await fc.assert(fc.property(dayGen(DATES), check), RUNS(40))
  })

  it('doby zmiany czasu (23 i 25 h), bloki także przez noc', async () => {
    await fc.assert(fc.property(dayGen(DST_DAYS), check), RUNS(30))
  })
})

describe('Kotwice: check-in i sygnały (spec „Check-in i sygnały to kotwice”)', () => {
  it('w minucie check-inu stan = 100/85/65/45/25 wg wyniku puli; w minucie sygnału lub oceny ze znanym stanem przed nią – ten stan + skutek (0–100)', async () => {
    await fc.assert(
      fc.property(dayGen(DATES), (g) => {
        fc.pre(g.checkin != null)
        const b = build(g)
        fc.pre(b.s.at(wall(g.checkin!)) <= b.nowAt)
        const { e, grid } = energyOf(b, false)
        const kc = idxOf(grid, b.s.at(wall(g.checkin!)))
        if (!g.anchors.some((a) => b.s.at(wall(a.at)) === b.s.at(wall(g.checkin!))))
          for (const p of POOLS) expect(e.series[p][kc], `${g.date} check-in ${p}`).toBe(CHECKIN_STATES[g.answers[p][0] + g.answers[p][1]])
        for (const a of b.anchors) {
          const k = idxOf(grid, a.at)
          for (const p of POOLS) expect(e.series[p][k], `${g.date} kotwica minuta ${k} ${p}`).toBe(a.want[p])
        }
      }),
      RUNS(40)
    )
  })

  it('stan po kotwicy nie zależy od tego, co było przed nią (inne bloki i koszty przed sygnałem – ta sama krzywa od sygnału)', async () => {
    const before = fc.array(fc.record({ at: fc.integer({ min: 420, max: 690 }), min: fc.integer({ min: 1, max: 30 }), own: costsArb }), { maxLength: 4 })
    await fc.assert(
      fc.property(fc.constantFrom(...DATES), answersArb, before, before, poolsArb, fc.constantFrom<Signal>('glasses', 'earplugs', 'rocking', 'questions'), costsArb, (date, answers, xs, ys, known, signal, afterCost) => {
        // Blocks before the signal at 12:00 end by 11:59; one block after it (13:00–14:00) the same in both days.
        const curve = (pre: typeof xs) => {
          const plan = [
            ...pre.map((x, i) => ({ ...block({ id: `p${i}`, cat: 'inne', at: wall(x.at), min: x.min, origin: 'user' }), costs: x.own })),
            { ...block({ id: 'after', cat: 'analiza', at: '13:00', min: 60, origin: 'user' }), costs: afterCost },
            block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })
          ]
          const s = new Scenario({ date, plan, wake: '07:00', settings: { transitionBufferMin: 0 } }).checkin('07:00', answers)
          pre.forEach((x, i) => s.ran(`p${i}`, wall(x.at), wall(x.at + x.min)))
          s.signal(signal, '12:00', known).ran('after', '13:00', '14:00')
          const ctx = s.contextAt(s.at('15:00'))
          const day = computeDay(ctx)
          const e = computeEnergy(ctx, day, { moduleOn: true })
          const k = idxOf(day.grid, s.at('12:00'))
          return POOLS.map((p) => Array.from(e.series[p].subarray(k, idxOf(day.grid, s.at('15:00')))))
        }
        expect(curve(xs)).toEqual(curve(ys))
      }),
      RUNS(25)
    )
  })
})

describe('Zejście do rezerwy i kolor paska (D689, spec „Reakcje aplikacji”)', () => {
  it('zejścia = pierwsza minuta dnia (od check-inu) ze stanem ≤ rezerwa i pierwsza po wzroście powyżej rezerwy + 5; `atReserve` – od zejścia do wzrostu ponad rezerwę + 5', async () => {
    await fc.assert(
      fc.property(dayGen(DATES), (g) => {
        fc.pre(g.checkin != null)
        const b = build(g)
        const { e, now } = energyOf(b, false)
        fc.pre(e.known && e.checkinAt != null)
        for (const p of POOLS) {
          const want: number[] = []
          let armed = true
          for (let k = e.checkinAt!; k <= now; k++) {
            const v = e.series[p][k]!
            if (armed && v <= e.reserve) {
              want.push(k)
              armed = false
            } else if (!armed && v > e.reserve + 5) armed = true
          }
          const got = e.descents.filter((d) => d.pool === p).map((d) => d.at)
          expect(got, `${g.date} teraz 05:00+${g.now} min, zejścia ${p}`).toEqual(want)
          expect(e.atReserve[p], `${g.date} teraz 05:00+${g.now} min, atReserve ${p}`).toBe(!armed)
        }
      }),
      RUNS(40)
    )
  })
})

describe('Koniec dnia', () => {
  it('dzień miniony liczy się do końca swojej siatki (23, 24 albo 25 h): krzywa ma tyle minut, ile doba', () => {
    for (const date of DST_DAYS.slice(0, 4)) {
      const s = new Scenario({ date, plan: [block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })], wake: '07:00' }).checkin('07:00', { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] })
      const ctx = s.contextAt(dayEnd(date) + 3_600_000)
      const day = computeDay(ctx)
      const e = computeEnergy(ctx, day, { moduleOn: true })
      expect(e.series.head.length).toBe(Math.round((dayEnd(date) - s.at('04:00')) / 60_000) + 1)
    }
  })
})
