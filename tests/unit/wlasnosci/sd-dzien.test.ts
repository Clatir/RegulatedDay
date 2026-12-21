/**
 * Property tests – the day as `computeDay` counts it (spec „Model dnia”, „Dzień i czas”, „Bloki” – „Lista „Zaparkowane””, „Timer”; rules
 * `silnik.md`, `silnik-liczenie.md`, `zaparkowane.md`): the logical day 04:00–04:00 (23, 24 or 25 h), a forecast that stays in it, a count
 * that does not depend on the order the log was read in (several computers, OneDrive) nor on being counted again, a parked block that is
 * no work of the plan and waits with its rest (D1040), a pause that stops the run, „Koniec pracy” that ends the work.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay, type DayContext, type DayState } from '@shared/engine/day'
import { ranMinutes } from '@shared/engine/facts'
import { parkedItems } from '@shared/engine/parked'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { dayLengthMin, placeLogical } from '@shared/time/day'
import { addDays, MINUTE } from '@shared/time/zone'
import { Scenario } from '../engine/dsl'

const RUN = { seed: Number(process.env.FC_SEED ?? 20261221), numRuns: 25 }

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
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 7 * 365 + 1 }).map((n) => addDays('2024-01-01', n)) },
  { weight: 1, arbitrary: fc.constantFrom(...CHANGE_DAYS) }
)

const hh = (m: number): string => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}${m >= 1440 ? '+1' : ''}`
const CATS = ['inne', 'projekty', 'posilek', 'nauka'] as const

/** 1–6 blocks of their own hour (07:00–23:00), some fixed or in the background; distinct starts on the 5-min grid. */
const planGen: fc.Arbitrary<PlanBlock[]> = fc
  .uniqueArray(fc.integer({ min: 84, max: 276 }), { minLength: 1, maxLength: 6 })
  .chain((slots) =>
    fc.tuple(
      fc.constant(slots.map((s) => s * 5).sort((a, b) => a - b)),
      fc.array(fc.record({ cat: fc.constantFrom(...CATS), fixed: fc.boolean(), bg: fc.boolean(), min: fc.integer({ min: 10, max: 120 }) }), { minLength: slots.length, maxLength: slots.length })
    )
  )
  .map(([starts, xs]) => starts.map((s, i) => planBlock({ id: `b${i}`, categoryId: xs[i]!.cat, startMin: s, durationMin: xs[i]!.min, fixed: xs[i]!.fixed && !xs[i]!.bg, background: xs[i]!.bg ? true : null, origin: 'user' })))

/**
 * A day with some of its blocks lived: each block before `now` ran (part of it), was parked before its start, or is left alone; the computer on.
 * Events by the clock, in order – as the leader writes them.
 */
const dayGen = fc.record({
  date: anyDate,
  plan: planGen,
  now: fc.integer({ min: 9 * 60, max: 1500 }),
  fates: fc.array(fc.constantFrom('none', 'ran', 'parked', 'paused'), { minLength: 6, maxLength: 6 }),
  cut: fc.integer({ min: 1, max: 100 })
})
type DayIn = typeof dayGen extends fc.Arbitrary<infer T> ? T : never

function lived(x: DayIn): { s: Scenario; ctx: DayContext } {
  const s = new Scenario({ date: x.date, plan: x.plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  let free = 0 // no two runs at once in the foreground (one block at a time)
  for (const [i, b] of x.plan.entries()) {
    const st = Math.max(b.startMin!, free)
    if (st + 2 >= x.now) continue
    const fate = x.fates[i]!
    const end = Math.min(st + Math.max(1, Math.round((b.durationMin * x.cut) / 100)), x.now - 1)
    if (fate === 'ran') s.ran(b.id, hh(st), hh(end))
    else if (fate === 'paused') s.start(b.id, hh(st)).pause(b.id, hh(end))
    else if (fate === 'parked') s.raw({ k: 'block.park', block: b.id, at: s.at(hh(st - 1)), rule: 'user' }, hh(st - 1))
    if (fate === 'ran' || fate === 'paused') free = end + 1
  }
  return { s, ctx: s.contextAt(s.at(hh(x.now)), { snapshot: { ...s.snapshot, blocks: [] } }) }
}

/** What a day counts to, in plain values (the parts the screens show). */
const summary = (st: DayState) => ({
  len: st.grid.length,
  workEnd: st.workEnd,
  firstEnd: st.firstEnd,
  boundary: st.boundary,
  budgetUsedMin: st.budgetUsedMin,
  budget: st.budget,
  regen: st.regen,
  bedtime: st.bedtime,
  pool: st.pool,
  forecast: st.forecast.map((p) => [p.block.id, p.from, p.to, p.bg, p.running]),
  runs: [...st.facts.blocks.values()].map((f) => [f.id, f.startedAt, f.endedAt, f.parkedAt, f.runs.map((r) => [r.from, r.to, r.bg])]).sort(),
  warnings: st.warnings
})

describe('Dzień logiczny i przeliczanie – własności', () => {
  it('dzień logiczny ma 1380 / 1440 / 1500 minut (zmiana czasu); prognoza zostaje w nim (od ≤ do, 0…długość)', async () => {
    await fc.assert(
      fc.property(dayGen, (x) => {
        const st = computeDay(lived(x).ctx)
        expect(st.grid.length).toBe(dayLengthMin(x.date))
        for (const p of st.forecast) {
          expect(p.from).toBeLessThanOrEqual(p.to)
          expect(p.from).toBeGreaterThanOrEqual(0)
          expect(p.to).toBeLessThanOrEqual(st.grid.length)
        }
      }),
      RUN
    )
  })

  it('przeliczenie jest idempotentne: drugi raz, z logu po JSON i z logu w innej kolejności (kilka komputerów, OneDrive) – ten sam dzień', async () => {
    await fc.assert(
      fc.property(dayGen, fc.nat(), (x, seed) => {
        const { ctx } = lived(x)
        const a = summary(computeDay(ctx))
        expect(summary(computeDay(ctx))).toEqual(a)
        const json = JSON.parse(JSON.stringify(ctx.events)) as DayContext['events']
        expect(summary(computeDay({ ...ctx, events: json }))).toEqual(a)
        // A deterministic shuffle of the log (Fisher–Yates on a small LCG).
        const shuffled = [...ctx.events]
        let r = seed || 1
        for (let i = shuffled.length - 1; i > 0; i--) {
          r = (r * 1103515245 + 12345) % 2 ** 31
          const j = r % (i + 1)
          ;[shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!]
        }
        expect(summary(computeDay({ ...ctx, events: shuffled }))).toEqual(a)
      }),
      RUN
    )
  })

  it('zaparkowany przed startem (D1040): nie jest w prognozie, czeka na liście „Zaparkowane” z całą długością; drugie „Zaparkuj” niczego nie zmienia', async () => {
    await fc.assert(
      fc.property(dayGen, fc.nat(), (x, pick) => {
        const b = x.plan[pick % x.plan.length]!
        const at = Math.min(b.startMin!, x.now) - 1
        const s = new Scenario({ date: x.date, plan: x.plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
        s.raw({ k: 'block.park', block: b.id, at: s.at(hh(at)), rule: 'user' }, hh(at))
        const ctx = s.contextAt(s.at(hh(x.now)), { snapshot: { ...s.snapshot, blocks: [] } })
        const st = computeDay(ctx)
        expect(st.forecast.some((p) => p.block.id === b.id)).toBe(false)
        const items = parkedItems(ctx, st).filter((i) => i.id === b.id)
        expect(items).toHaveLength(1)
        expect(items[0]).toMatchObject({ how: 'unstarted', restMin: b.durationMin })
        s.raw({ k: 'block.park', block: b.id, at: s.at(hh(at)) + 30_000, rule: 'user' }, hh(at))
        const twice = s.contextAt(s.at(hh(x.now)), { snapshot: { ...s.snapshot, blocks: [] } })
        const st2 = computeDay(twice)
        expect(summary(st2)).toEqual(summary(st))
        expect(parkedItems(twice, st2).filter((i) => i.id === b.id)).toHaveLength(1)
      }),
      RUN
    )
  })

  it('zaczęty i zaparkowany (D1040): poza prognozą i timerem, na liście z resztą jego minut – długość − przebiegło, na siatce 5 min, co najmniej 5', async () => {
    await fc.assert(
      fc.property(anyDate, planGen, fc.nat(), fc.integer({ min: 1, max: 130 }), (date, plan, pick, ran) => {
        const b = plan[pick % plan.length]!
        const st0 = b.startMin!
        const end = st0 + ran
        const s = new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
        s.start(b.id, hh(st0)).raw({ k: 'block.end', block: b.id, at: s.at(hh(end)), done: false, rule: 'park' }, hh(end))
        const ctx = s.contextAt(s.at(hh(end + 1)), { snapshot: { ...s.snapshot, blocks: [] } })
        const st = computeDay(ctx)
        expect(st.forecast.some((p) => p.block.id === b.id && p.running)).toBe(false)
        const item = parkedItems(ctx, st).find((i) => i.id === b.id)
        expect(item?.how).toBe('begun')
        expect(item!.ranMin).toBe(ran)
        expect(item!.restMin).toBe(Math.max(5, Math.ceil((b.durationMin - ran) / 5) * 5))
      }),
      RUN
    )
  })

  it('pauza zatrzymuje przebieg: po pauzie blok nie biegnie, przebiegł dokładnie od startu do pauzy', async () => {
    await fc.assert(
      fc.property(anyDate, planGen, fc.nat(), fc.integer({ min: 1, max: 200 }), fc.integer({ min: 1, max: 120 }), (date, plan, pick, ran, after) => {
        const b = plan[pick % plan.length]!
        const st0 = b.startMin!
        const s = new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
        s.start(b.id, hh(st0)).pause(b.id, hh(st0 + ran))
        const st = computeDay(s.contextAt(s.at(hh(st0 + ran + after)), { snapshot: { ...s.snapshot, blocks: [] } }))
        const f = st.facts.blocks.get(b.id)!
        expect(ranMinutes(f, Number.POSITIVE_INFINITY)).toBe(ran)
        expect(f.runs.every((r) => r.to <= (s.at(hh(st0 + ran)) - st.grid.start) / MINUTE)).toBe(true)
        expect(st.forecast.some((p) => p.block.id === b.id && p.running)).toBe(false)
      }),
      RUN
    )
  })

  it('„Koniec pracy” po bloku pracy: koniec pracy jest, nie później niż kliknięcie, i nie znika, gdy dzień liczy się później', async () => {
    await fc.assert(
      fc.property(anyDate, fc.integer({ min: 8 * 60, max: 18 * 60 }), fc.integer({ min: 15, max: 180 }), fc.integer({ min: 0, max: 30 }), fc.integer({ min: 1, max: 240 }), (date, from, len, gap, later) => {
        const plan = [planBlock({ id: 'w', categoryId: 'inne', startMin: from, durationMin: len, origin: 'user' })]
        const s = new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
        const click = from + len + gap
        s.ran('w', hh(from), hh(from + len)).workEnd(hh(click))
        const at = s.at(hh(click))
        for (const m of [click + 1, click + later]) {
          const st = computeDay(s.contextAt(placeLogical(date, m), { snapshot: { ...s.snapshot, blocks: [] } }))
          expect(st.workEnd, `o ${hh(m)}`).not.toBeNull()
          expect(st.workEnd!).toBeLessThanOrEqual(at)
        }
      }),
      RUN
    )
  })
})
