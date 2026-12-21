/**
 * Property tests – a new block at night (D1086, D1087; spec „Konwencje interfejsu”, „Nowy blok z ostatnio użytą podkategorią”):
 * the nearest free place of its length; with no room before 04:00 it ends at 04:00, but it never starts before „now” – in the last
 * hour it starts at the next quarter (after 03:45 the next whole minute) and runs past 04:00. One rule for „Dziś”, „Tydzień”
 * (`freeHourStart`) and „Zaplanuj…” (`newStartIn`). Days of every season, the nights the clock changes (Europe/Warsaw, 2024–2030).
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeDay, type DayState } from '@shared/engine/day'
import { PLAN_MAX, PLAN_MIN } from '@shared/model/plan'
import { dayEnd, dayLengthMin, isClockChangeDay, LOGICAL_DAY_END_MIN, placeLogical, resolveLogical } from '@shared/time/day'
import { addDays, MINUTE } from '@shared/time/zone'
import { block, Scenario } from '../engine/dsl'

// A fixed seed (the same runs in CI and locally); FC_SEED reproduces another.
const RUN = { seed: Number(process.env.FC_SEED ?? 20261221), numRuns: 300 }

/*
 * The rule lives in the renderer (`features/cases/casesUi.ts`, `features/week/weekNew.ts`), outside this project's type check (`tsconfig.node.json`
 * has no renderer files): imported at run time by a path the compiler does not follow, with the signatures restated here – the run itself checks
 * them (a renamed export fails every test below).
 */
interface StartWhere {
  isToday: boolean
  nowMin: number
  wakeMin: number
}
interface BusySpan {
  startMin: number
  endMin: number
  forecastAt?: { startMin: number; endMin: number } | undefined
  background?: boolean
  state?: string
}
interface CasesUi {
  earliestNewStart(w: StartWhere): number
  latestNewStart(date: string, lengthMin: number): number
  newStartIn(date: string, w: StartWhere, free: number, lengthMin: number): number
  nextFreeStart(state: DayState, w: StartWhere, lengthMin?: number): number
}
interface WeekNew {
  freeHourStart(blocks: readonly BusySpan[], where: StartWhere & { date: string }, lengthMin?: number): number
}
const CASES_UI: string = '@renderer/features/cases/casesUi'
const WEEK_NEW: string = '@renderer/features/week/weekNew'
const { earliestNewStart, latestNewStart, newStartIn, nextFreeStart } = (await import(/* @vite-ignore */ CASES_UI)) as CasesUi
const { freeHourStart } = (await import(/* @vite-ignore */ WEEK_NEW)) as WeekNew

/** The logical days the clock changes on (the Saturday before the last Sunday of March and of October), 2024–2030. */
function clockChangeDays(): string[] {
  const out: string[] = []
  for (let y = 2024; y <= 2030; y++) {
    for (const m of [3, 10]) {
      const last = new Date(Date.UTC(y, m, 0)) // the last day of month m
      const sunday = new Date(Date.UTC(y, m - 1, last.getUTCDate() - last.getUTCDay()))
      out.push(addDays(sunday.toISOString().slice(0, 10), -1))
    }
  }
  return out
}
const CHANGE_DAYS = clockChangeDays()
const BACK_DAYS = CHANGE_DAYS.filter((d) => dayLengthMin(d) === 1500)

/** Any date 2024–2030 (every season), or a night of a clock change – one in four. */
const anyDate = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 7 * 365 + 1 }).map((n) => addDays('2024-01-01', n)) },
  { weight: 1, arbitrary: fc.constantFrom(...CHANGE_DAYS) }
)
const plainDate = fc.integer({ min: 0, max: 7 * 365 + 1 }).map((n) => addDays('2024-01-01', n)).filter((d) => !isClockChangeDay(d))

/** „Now” as a logical minute, often in the night (the hours D1086/D1087 are about), with seconds. */
const nowMin = fc.oneof(
  fc.double({ min: PLAN_MIN, max: LOGICAL_DAY_END_MIN - 1e-6, noNaN: true }),
  fc.double({ min: 1320, max: LOGICAL_DAY_END_MIN - 1e-6, noNaN: true }),
  fc.integer({ min: 1600, max: PLAN_MAX })
)
const where: fc.Arbitrary<StartWhere> = fc.record({ isToday: fc.boolean(), nowMin, wakeMin: fc.integer({ min: PLAN_MIN, max: 720 }) })
const length = fc.oneof(fc.integer({ min: 1, max: 240 }), fc.constantFrom(15, 30, 45, 60, 90, 120))

/** The spec's earliest start (D1087, „Tworzenie”): today the next quarter after now (not before the wake), after 03:45 the next minute (≤ 03:59); else an hour after the wake. */
function specEarliest(w: StartWhere): number {
  if (!w.isToday) return w.wakeMin + 60
  const q = Math.ceil(Math.max(w.nowMin, w.wakeMin) / 15) * 15
  return q < LOGICAL_DAY_END_MIN ? q : Math.min(Math.ceil(w.nowMin), PLAN_MAX)
}

/** Brute force: the first minute from `from` where `len` minutes touch no busy span of the foreground (logical minutes of a plain day). */
function firstFree(busy: readonly BusySpan[], from: number, len: number): number {
  const spans = busy.filter((b) => !b.background && b.state !== 'parked' && b.state !== 'cancelled').map((b) => b.forecastAt ?? b)
  for (let s = from; ; s++) if (spans.every((b) => b.endMin <= s || b.startMin >= s + len)) return s
}

const span: fc.Arbitrary<BusySpan> = fc
  .record({
    startMin: fc.integer({ min: PLAN_MIN, max: PLAN_MAX }),
    len: fc.integer({ min: 1, max: 300 }),
    background: fc.boolean(),
    state: fc.constantFrom(undefined, 'planned', 'parked', 'cancelled', 'running'),
    shifted: fc.option(fc.integer({ min: -60, max: 120 }), { nil: undefined })
  })
  .map(({ startMin, len, background, state, shifted }) => {
    const endMin = Math.min(startMin + len, LOGICAL_DAY_END_MIN)
    const out: BusySpan = { startMin, endMin, background }
    if (state) out.state = state
    if (shifted != null) out.forecastAt = { startMin: Math.max(PLAN_MIN, startMin + shifted), endMin: Math.min(LOGICAL_DAY_END_MIN, Math.max(PLAN_MIN, startMin + shifted) + (endMin - startMin)) }
    return out
  })

describe('Nowy blok w nocy (D1086, D1087) – własności', () => {
  it('najwcześniejszy start: dziś nigdy przed „teraz” (najwyżej 03:59), inny dzień godzinę po pobudce; zawsze w dniu logicznym', async () => {
    await fc.assert(
      fc.property(where, (w) => {
        const e = earliestNewStart(w)
        expect(e).toBe(specEarliest(w))
        expect(e).toBeGreaterThanOrEqual(PLAN_MIN)
        expect(e).toBeLessThanOrEqual(PLAN_MAX)
        if (w.isToday) expect(e).toBeGreaterThanOrEqual(Math.min(w.nowMin, PLAN_MAX))
      }),
      RUN
    )
  })

  it('najpóźniejszy start (D1086, T6258): blok kończy się najpóźniej o 04:00 według chwil, nigdy w godzinie przeskoczonej; zwykły dzień – 04:00 − długość', async () => {
    await fc.assert(
      fc.property(anyDate, fc.integer({ min: 1, max: 1380 }), (date, len) => {
        const latest = latestNewStart(date, len)
        expect(placeLogical(date, latest) + len * MINUTE).toBeLessThanOrEqual(dayEnd(date))
        expect(resolveLogical(date, latest).ok).toBe(true)
        if (!isClockChangeDay(date)) expect(latest).toBe(LOGICAL_DAY_END_MIN - len)
        // The latest such start: a minute later it would end after 04:00 – not on the night of the doubled hour, where a start of the second
        // occurrence (61–120 min before 04:00) is read back as the first one: the block then ends an hour early (still on the axis, D1086 holds).
        if (!BACK_DAYS.includes(date) && latest < PLAN_MAX) expect(placeLogical(date, latest + 1) + len * MINUTE).toBeGreaterThan(dayEnd(date))
      }),
      RUN
    )
  })

  it('noc zmiany czasu na wiosnę (27.03.2027, 23 h): blok 90 min zaczyna się o 01:30 i kończy o 04:00 (T6258)', async () => {
    expect(dayLengthMin('2027-03-27')).toBe(1380)
    expect(latestNewStart('2027-03-27', 90)).toBe(1440 + 90)
    expect(placeLogical('2027-03-27', 1530) + 90 * MINUTE).toBe(dayEnd('2027-03-27'))
  })

  it('miejsce nowego bloku (newStartIn): nigdy przed najwcześniejszym; mieści się przed 04:00 – kończy się do 04:00, nie później niż wolne miejsce; nie mieści się – od najwcześniejszego', async () => {
    await fc.assert(
      fc.property(anyDate, where, fc.integer({ min: PLAN_MIN, max: PLAN_MAX }), length, (date, w, free0, len) => {
        const e = earliestNewStart(w)
        const free = Math.max(free0, e) // the search starts at the earliest
        const s = newStartIn(date, w, free, len)
        expect(s).toBeGreaterThanOrEqual(e)
        expect(s).toBeLessThanOrEqual(PLAN_MAX)
        const fits = placeLogical(date, e) + len * MINUTE <= dayEnd(date)
        if (fits) {
          expect(placeLogical(date, s) + len * MINUTE).toBeLessThanOrEqual(dayEnd(date))
          expect(s).toBeLessThanOrEqual(free)
        } else expect(s).toBe(e)
      }),
      RUN
    )
  })

  it('„Tydzień” – najbliższe wolne miejsce (freeHourStart) = wzorzec: pierwsza wolna minuta pierwszego planu; bez miejsca do 04:00 – koniec o 04:00, ale nie przed najwcześniejszym', async () => {
    await fc.assert(
      fc.property(plainDate, where, fc.array(span, { maxLength: 8 }), length, (date, w, busy, len) => {
        const e = specEarliest(w)
        const s = freeHourStart(busy, { ...w, date }, len)
        const free = firstFree(busy, e, len)
        expect(s).toBe(Math.max(e, Math.min(free, LOGICAL_DAY_END_MIN - len)))
        // Free and before 04:00: never over a block of the foreground (nor parked / cancelled / background counted).
        if (free + len <= LOGICAL_DAY_END_MIN) expect(s).toBe(free)
      }),
      RUN
    )
  })

  it('„Dziś” (nextFreeStart) na policzonym dniu: nigdy przed „teraz”, w dniu logicznym, kończy się do 04:00, gdy mieści się od najwcześniejszego', async () => {
    const plans = fc.array(
      fc.record({ at: fc.integer({ min: 0, max: 22 * 60 }), min: fc.integer({ min: 10, max: 180 }), fixed: fc.boolean() }),
      { maxLength: 6 }
    )
    await fc.assert(
      fc.property(plainDate, plans, fc.integer({ min: 1200, max: PLAN_MAX }), length, (date, p, now, len) => {
        const plan = p.map((x, i) => {
          const m = 300 + x.at
          const hh = Math.floor(m / 60) % 24
          return block({ id: `b${i}`, cat: 'inne', at: `${hh}:${String(m % 60).padStart(2, '0')}${m >= 1440 ? '+1' : ''}`, min: x.min, fixed: x.fixed, origin: 'user' })
        })
        const sc = new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
        const at = placeLogical(date, now)
        const state = computeDay(sc.contextAt(at))
        const w: StartWhere = { isToday: true, nowMin: now, wakeMin: sc.snapshot.wakeMin }
        const s = nextFreeStart(state, w, len)
        expect(s).toBeGreaterThanOrEqual(Math.min(now, PLAN_MAX))
        expect(s).toBeLessThanOrEqual(PLAN_MAX)
        if (earliestNewStart(w) + len <= LOGICAL_DAY_END_MIN) expect(s + len).toBeLessThanOrEqual(LOGICAL_DAY_END_MIN)
      }),
      { ...RUN, numRuns: 30 }
    )
  })
})
