/**
 * Property tests – „Przesuń resztę dnia o…” (N17; D584, D672, D677, D736–D739; spec „Bloki stałe… Sztywna oś”, rules `zmiany-grupowe.md`):
 * from the earliest selected block every block after it moves rigidly by exactly ±N (the breaks stay), whatever its kind – flexible,
 * fixed, protected, in the background; sessions, lectures (and classes of a „zjazd”) and begun, parked, cancelled blocks stay; never
 * before now nor 04:00, never past 03:59 (the order kept); 0 min or a day gone by – the file as it is. Plus: a block written to the day's
 * file and read back is the same block (`blockJson` → JSON → `planBlockFrom`).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { blockJson, dayRaw, type Raw } from '@shared/data/dayEdits'
import { computeDay } from '@shared/engine/day'
import type { GroupDay } from '@shared/engine/groupEdit'
import { shiftedRestDay } from '@shared/engine/shiftRest'
import { dayFileFrom, planBlock, planBlockFrom, PLAN_MAX, PLAN_MIN, type PlanBlock } from '@shared/model/plan'
import { dayLengthMin, isClockChangeDay, placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { Scenario } from '../engine/dsl'

const RUN = { seed: Number(process.env.FC_SEED ?? 20261221), numRuns: 120 }

/** The logical days the clock changes on (the Saturday before the last Sunday of March and of October), 2024–2030. */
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

type Kind = 'flex' | 'fixed' | 'protected' | 'background' | 'session' | 'lecture'
/** The kinds the rest of the day never moves (D737–D739): a session of the market, a lecture. */
const STAYS: ReadonlySet<Kind> = new Set(['session', 'lecture'])

function blockOf(id: string, kind: Kind, startMin: number, durationMin: number): PlanBlock {
  const base = { id, durationMin, startMin, origin: 'user' as const }
  switch (kind) {
    case 'flex':
      return planBlock({ ...base, categoryId: 'inne' })
    case 'fixed':
      return planBlock({ ...base, categoryId: 'inne', fixed: true })
    case 'protected':
      return planBlock({ ...base, categoryId: 'posilek' })
    case 'background':
      return planBlock({ ...base, categoryId: 'inne', background: true })
    case 'session':
      return planBlock({ ...base, categoryId: 'sesja', fixed: true })
    case 'lecture':
      return planBlock({ ...base, categoryId: 'inne', fixed: true, origin: 'lecture' })
  }
}

interface Gen {
  plan: PlanBlock[]
  kinds: Map<string, Kind>
}
/** 1–7 blocks of their own hour, distinct starts on the 5-min grid between `from` and `to` (logical minutes). */
const planGen = (from: number, to: number, kinds: readonly Kind[] = ['flex', 'fixed', 'protected', 'background', 'session', 'lecture']): fc.Arbitrary<Gen> =>
  fc
    .uniqueArray(fc.integer({ min: Math.ceil(from / 5), max: Math.floor(to / 5) }), { minLength: 1, maxLength: 7 })
    .chain((slots) =>
      fc.tuple(
        fc.constant(slots.map((s) => s * 5).sort((a, b) => a - b)),
        fc.array(fc.constantFrom(...kinds), { minLength: slots.length, maxLength: slots.length }),
        fc.array(fc.integer({ min: 5, max: 120 }), { minLength: slots.length, maxLength: slots.length })
      )
    )
    .map(([starts, ks, lens]) => {
      const kinds = new Map<string, Kind>()
      const plan = starts.map((s, i) => {
        kinds.set(`b${i}`, ks[i]!)
        return blockOf(`b${i}`, ks[i]!, s, lens[i]!)
      })
      return { plan, kinds }
    })

const fileOf = (date: string, plan: readonly PlanBlock[]): Raw => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const startsOf = (raw: Raw, date: string): Record<string, number | null> => Object.fromEntries(dayFileFrom(raw, date).blocks.map((b) => [b.id, b.startMin]))

/** A day to come, counted the day before (no „now” in it); all of its plan the day's file. */
function future(date: string, plan: PlanBlock[]): GroupDay {
  const s = new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0, decompress: { on: false } } })
  const ctx = s.contextAt(placeLogical(addDays(date, -1), 720), { snapshot: { ...s.snapshot, blocks: [] } })
  return { ctx, state: computeDay(ctx) }
}
const again = (d: GroupDay, plan: PlanBlock[]): GroupDay => {
  const ctx = { ...d.ctx, plan }
  return { ctx, state: computeDay(ctx) }
}

describe('„Przesuń resztę dnia o…” – własności (D672, D677, D736)', () => {
  it('dzień przyszły: każdy blok od zaznaczonego dalej (poza sesją i wykładem) dokładnie o +N, reszta na miejscu; −N wraca do planu (tożsamość)', async () => {
    await fc.assert(
      fc.property(anyDate, planGen(7 * 60, 20 * 60), fc.nat(), fc.integer({ min: 1, max: 180 }), (date, g, pick, n) => {
        const today = addDays(date, -1)
        const sel = g.plan[pick % g.plan.length]!
        const d = future(date, g.plan)
        const raw = fileOf(date, g.plan)
        const up = shiftedRestDay(d, raw, [sel.id], n, today)
        const after = startsOf(up.raw, date)
        for (const b of g.plan) {
          const moves = b.startMin! >= sel.startMin! && !STAYS.has(g.kinds.get(b.id)!)
          expect(after[b.id], `${b.id} (${g.kinds.get(b.id)})`).toBe(moves ? b.startMin! + n : b.startMin)
        }
        expect([...up.moved].sort()).toEqual(g.plan.filter((b) => b.startMin! >= sel.startMin! && !STAYS.has(g.kinds.get(b.id)!)).map((b) => b.id).sort())
        // „−N” from the same block on the day as it is now – every start as it was.
        const down = shiftedRestDay(again(d, up.plan), up.raw, [sel.id], -n, today)
        expect(startsOf(down.raw, date)).toEqual(startsOf(raw, date))
      }),
      RUN
    )
  })

  it('granice: każde przesunięcie (także o wiele godzin) zostawia starty w dniu 04:00–03:59, kolejność ruszonych z pierwszego planu zostaje', async () => {
    await fc.assert(
      fc.property(anyDate, planGen(PLAN_MIN, PLAN_MAX - 5, ['flex', 'fixed', 'protected', 'background']), fc.nat(), fc.integer({ min: -1440, max: 1440 }).filter((x) => x !== 0), (date, g, pick, n) => {
        const sel = g.plan[pick % g.plan.length]!
        const c = shiftedRestDay(future(date, g.plan), fileOf(date, g.plan), [sel.id], n, addDays(date, -1), () => undefined)
        const after = startsOf(c.raw, date)
        for (const v of Object.values(after)) {
          expect(v).not.toBeNull()
          expect(v!).toBeGreaterThanOrEqual(PLAN_MIN)
          expect(v!).toBeLessThanOrEqual(PLAN_MAX)
        }
        // The order of the moved ones of the foreground (one in the background is never a floor of the next ones, T3701 – it may stand before them).
        const moved = g.plan.filter((b) => c.moved.includes(b.id) && g.kinds.get(b.id) !== 'background')
        for (let i = 1; i < moved.length; i++) expect(after[moved[i - 1]!.id]!).toBeLessThanOrEqual(after[moved[i]!.id]!)
      }),
      RUN
    )
  })

  it('0 min i dzień miniony – plik bez zmian, nic nie ruszone', async () => {
    await fc.assert(
      fc.property(anyDate, planGen(7 * 60, 20 * 60), fc.nat(), fc.integer({ min: -300, max: 300 }), (date, g, pick, n) => {
        const sel = g.plan[pick % g.plan.length]!
        const raw = fileOf(date, g.plan)
        const zero = shiftedRestDay(future(date, g.plan), raw, [sel.id], 0, addDays(date, -1))
        expect(zero.moved).toEqual([])
        expect(zero.raw).toEqual(dayRaw(raw, date))
        // The day gone by: counted as of the day after it.
        const s = new Scenario({ date, plan: g.plan, wake: '06:30', settings: { transitionBufferMin: 0 } })
        const ctx = s.contextAt(placeLogical(addDays(date, 1), 720), { snapshot: { ...s.snapshot, blocks: [] } })
        const past = shiftedRestDay({ ctx, state: computeDay(ctx) }, raw, [sel.id], n, addDays(date, 1))
        expect(past.moved).toEqual([])
        expect(past.raw).toEqual(dayRaw(raw, date))
      }),
      { ...RUN, numRuns: 25 }
    )
  })

  it('dziś: zaczęte (trwające, skończone) i zaparkowane zostają; wcześniej – ruszone nigdy przed „teraz” (D677)', async () => {
    const date = '2026-10-28'
    await fc.assert(
      fc.property(planGen(7 * 60, 20 * 60, ['flex', 'fixed', 'protected']), fc.integer({ min: 7 * 60 + 30, max: 21 * 60 }), fc.nat(), fc.integer({ min: -240, max: 240 }).filter((x) => x !== 0), fc.array(fc.constantFrom('none', 'ran', 'running', 'parked'), { minLength: 7, maxLength: 7 }), (g, now, pick, n, fates) => {
        const hh = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
        const s = new Scenario({ date, plan: g.plan, wake: '06:30', settings: { transitionBufferMin: 0, decompress: { on: false } } }).observe('06:30', null)
        const stays = new Set<string>()
        let running = false
        for (const [i, b] of g.plan.entries()) {
          const st = b.startMin!
          if (st >= now) continue
          const fate = fates[i]!
          if (fate === 'ran' && st + 1 < now) {
            s.ran(b.id, hh(st), hh(Math.min(st + b.durationMin, now - 1)))
            stays.add(b.id)
          } else if (fate === 'running' && !running) {
            s.start(b.id, hh(st))
            running = true
            stays.add(b.id)
          } else if (fate === 'parked') {
            s.raw({ k: 'block.park', block: b.id, at: s.at(hh(st)), rule: 'user' }, hh(st))
            stays.add(b.id)
          }
        }
        const ctx = s.contextAt(s.at(hh(now)), { snapshot: { ...s.snapshot, blocks: [] } })
        const d = { ctx, state: computeDay(ctx) }
        const sel = g.plan[pick % g.plan.length]!
        const c = shiftedRestDay(d, fileOf(date, g.plan), [sel.id], n, date, () => undefined)
        const after = startsOf(c.raw, date)
        for (const b of g.plan) {
          if (stays.has(b.id)) {
            expect(after[b.id], `${b.id} zaczęty / zaparkowany`).toBe(b.startMin)
            expect(c.moved).not.toContain(b.id)
          }
          // Earlier: never before now (D677). Later moves each by N from where the axis shows it – a fixed block whose hour went by unbegun is
          // drawn at its hour (not at now), so +N may still leave it before now; that is the rule, not a floor.
          if (n < 0 && c.moved.includes(b.id)) expect(after[b.id]!).toBeGreaterThanOrEqual(now)
        }
      }),
      { ...RUN, numRuns: 80 }
    )
  })
})

describe('„Przesuń resztę dnia o…” – grupy, „po bloku”, noce zmiany czasu', () => {
  it('grupa równoległa jedzie cała (D736): bloki obok pierwszego – ta sama nowa godzina, dalej obok niego', async () => {
    await fc.assert(
      fc.property(anyDate, planGen(7 * 60, 15 * 60, ['flex', 'fixed', 'protected']), fc.integer({ min: 16 * 60, max: 19 * 60 }), fc.integer({ min: 1, max: 3 }), fc.integer({ min: -120, max: 180 }).filter((x) => x !== 0), (date, g, at, k, n) => {
        const root = planBlock({ id: 'r', categoryId: 'inne', startMin: at, durationMin: 60, origin: 'user' })
        const members = Array.from({ length: k }, (_, i) => planBlock({ id: `m${i}`, categoryId: 'inne', startMin: at, durationMin: 20 + 10 * i, origin: 'user', alongside: 'r' }))
        const plan = [...g.plan, root, ...members]
        const c = shiftedRestDay(future(date, plan), fileOf(date, plan), [g.plan[0]!.id], n, addDays(date, -1), () => undefined)
        const file = dayFileFrom(c.raw, date).blocks
        const r = file.find((b) => b.id === 'r')!
        expect(r.startMin).toBe(at + n)
        for (const m of members) {
          const b = file.find((x) => x.id === m.id)!
          expect(b.alongside).toBe('r')
          expect(b.startMin).toBe(r.startMin)
        }
      }),
      { ...RUN, numRuns: 60 }
    )
  })

  it('„po bloku” dostaje własną godzinę = obecne miejsce + N (D672), kotwica zdjęta; przerwy zostają', async () => {
    await fc.assert(
      fc.property(anyDate, fc.integer({ min: 8 * 60, max: 16 * 60 }), fc.integer({ min: 10, max: 120 }), fc.integer({ min: 10, max: 90 }), fc.integer({ min: 5, max: 240 }), fc.integer({ min: -180, max: 180 }).filter((x) => x !== 0), (date, at, len, ylen, gap, n) => {
        const x = planBlock({ id: 'x', categoryId: 'inne', startMin: at, durationMin: len, origin: 'user' })
        const y = planBlock({ id: 'y', categoryId: 'inne', startMin: null, anchor: 'x', durationMin: ylen, origin: 'user' })
        const z = planBlock({ id: 'z', categoryId: 'inne', startMin: at + len + ylen + gap, durationMin: 30, origin: 'user' })
        const plan = [x, y, z]
        const c = shiftedRestDay(future(date, plan), fileOf(date, plan), ['x'], n, addDays(date, -1), () => undefined)
        const file = new Map(dayFileFrom(c.raw, date).blocks.map((b) => [b.id, b]))
        expect(file.get('x')!.startMin).toBe(at + n)
        expect(file.get('y')!.anchor).toBeNull()
        expect(file.get('y')!.startMin).toBe(at + len + n)
        expect(file.get('z')!.startMin).toBe(at + len + ylen + gap + n)
      }),
      { ...RUN, numRuns: 60 }
    )
  })

  it('noce zmiany czasu: bloki nocne (20:00–03:00) o +N i z powrotem o −N – te same godziny, każdy dokładnie o N', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...CHANGE_DAYS), planGen(20 * 60, 1620, ['flex', 'fixed', 'protected', 'background']), fc.nat(), fc.integer({ min: 1, max: 55 }), (date, g, pick, n) => {
        // A start in the hour the clock skips (02:00–02:59 of the spring night) moves from where the axis shows it (03:00), not from its plan's
        // number – `sd-1` below.
        fc.pre(dayLengthMin(date) !== 1380 || g.plan.every((b) => b.startMin! < 1560 || b.startMin! >= 1620))
        const today = addDays(date, -1)
        const sel = g.plan[pick % g.plan.length]!
        const d = future(date, g.plan)
        const raw = fileOf(date, g.plan)
        const up = shiftedRestDay(d, raw, [sel.id], n, today, () => undefined)
        const after = startsOf(up.raw, date)
        for (const b of g.plan) expect(after[b.id], b.id).toBe(b.startMin! >= sel.startMin! ? b.startMin! + n : b.startMin)
        const down = shiftedRestDay(again(d, up.plan), up.raw, [sel.id], -n, today, () => undefined)
        expect(startsOf(down.raw, date)).toEqual(startsOf(raw, date))
      }),
      { ...RUN, numRuns: 80 }
    )
  })

  // sd-1 (fixed): on the spring night (23 h) a block of a day to come planned in the skipped hour (02:00–02:59 – a template's or a series' block) is
  // shown at 03:00, but „Przesuń resztę dnia o N” added N to its plan's minute (`planAxisStart` – `plannedStart` without the clock's own number):
  // with N below the rest of the skipped hour it stayed at 03:00 on the axis (counted as moved), the blocks after it went N later – the break grew
  // by N (D672: every one exactly N from where the axis shows it, the breaks stay). `planAxisStart` now gives the minute the axis draws it at.
  it('sd-1: noc zmiany czasu na wiosnę, dzień przyszły – blok z godziny przeskoczonej (02:05, oś 03:00) o +30 stoi na osi o 03:30, przerwa do następnego zostaje', () => {
    const date = '2027-03-27'
    const plan = [planBlock({ id: 'b1', categoryId: 'inne', startMin: 1565, durationMin: 5, origin: 'user' }), planBlock({ id: 'b2', categoryId: 'inne', startMin: 1630, durationMin: 5, origin: 'user' })]
    const d = future(date, plan)
    const shown = (st: ReturnType<typeof computeDay>) => new Map(st.forecast.map((p) => [p.block.id, p.from]))
    const before = shown(d.state)
    const c = shiftedRestDay(d, fileOf(date, plan), ['b1'], 30, addDays(date, -1))
    const after = shown(computeDay({ ...d.ctx, plan: c.plan }))
    expect(after.get('b1')! - before.get('b1')!).toBe(30) // was 0: it stayed at 03:00
    expect(after.get('b2')! - after.get('b1')!).toBe(before.get('b2')! - before.get('b1')!) // was 40 instead of 10
  })
})

describe('Zapis → odczyt bloku dnia (plik JSON)', () => {
  const ids = fc.stringMatching(/^[a-z0-9]{1,12}$/)
  const blockGen: fc.Arbitrary<PlanBlock> = fc
    .record({
      id: ids,
      categoryId: fc.constantFrom('inne', 'posilek', 'sesja', 'projekty', 'rutyny'),
      start: fc.option(fc.integer({ min: PLAN_MIN, max: PLAN_MAX }), { nil: null }),
      anchor: ids,
      durationMin: fc.integer({ min: 1, max: 1440 }),
      fixed: fc.boolean(),
      background: fc.option(fc.boolean(), { nil: null }),
      costs: fc.option(fc.record({ head: fc.integer({ min: -100, max: 100 }), emotions: fc.integer({ min: -100, max: 100 }), senses: fc.integer({ min: -100, max: 100 }), body: fc.integer({ min: -100, max: 100 }) }), { nil: null }),
      bgCostPct: fc.option(fc.integer({ min: 0, max: 100 }), { nil: null }),
      note: fc.string({ maxLength: 40 }),
      name: fc.option(fc.string({ minLength: 1, maxLength: 30 }).map((x) => x.trim()).filter((x) => x.length > 0), { nil: null }),
      origin: fc.constantFrom('template', 'lecture', 'session', 'user', 'zjazd', 'series'),
      moves: fc.nat({ max: 50 }),
      requests: fc.uniqueArray(ids, { maxLength: 3 }),
      task: fc.option(ids, { nil: null }),
      routine: fc.option(ids, { nil: null }),
      noEnergy: fc.option(fc.boolean(), { nil: undefined }),
      autoStart: fc.option(fc.boolean(), { nil: undefined })
    })
    .map((r) => {
      const { start, anchor, noEnergy, autoStart, ...rest } = r
      return planBlock({
        ...rest,
        startMin: start,
        anchor: start == null ? `a${anchor}` : null,
        ...(noEnergy != null ? { noEnergy } : {}),
        ...(autoStart != null ? { autoStart } : {})
      })
    })

  it('blok zapisany do pliku dnia i odczytany jest tym samym blokiem', async () => {
    await fc.assert(
      fc.property(blockGen, (b) => {
        const back = planBlockFrom(JSON.parse(JSON.stringify(blockJson(b))), 'user')
        expect(back).toEqual(b)
      }),
      { ...RUN, numRuns: 300 }
    )
  })

  it('plik dnia: zapis → odczyt → zapis daje ten sam plik (dayRaw idempotentny)', async () => {
    await fc.assert(
      fc.property(anyDate, fc.uniqueArray(blockGen, { selector: (b) => b.id, maxLength: 6 }), (date, blocks) => {
        const raw = { schema: 1, date, blocks: blocks.map((b) => blockJson(b)) }
        const once = dayRaw(JSON.parse(JSON.stringify(raw)) as Raw, date)
        expect(dayRaw(once, date)).toEqual(once)
        expect(dayFileFrom(once, date).blocks).toEqual(blocks)
      }),
      { ...RUN, numRuns: 150 }
    )
  })

  it('dni zmiany czasu: długość dnia logicznego 23 / 25 h tylko w noc ostatniej niedzieli marca / października', async () => {
    for (const d of CHANGE_DAYS) expect(isClockChangeDay(d)).toBe(true)
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 7 * 365 + 1 }).map((n) => addDays('2024-01-01', n)), (date) => {
        expect(dayLengthMin(date)).toBe(CHANGE_DAYS.includes(date) ? (date.slice(5, 7) === '03' ? 1380 : 1500) : 1440)
      }),
      { ...RUN, numRuns: 400 }
    )
  })
})
