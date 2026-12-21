/**
 * Property tests of the app's time (spec „Model dnia” – „Dzień i czas”; T1, T585, T6257, T6258; D601, D603, D1086, D1087): the
 * logical day 04:00–04:00 Polish time, its logical minutes and „+1”, a typed time and the doubled / skipped hour of the change
 * of time, the week from Monday. The oracle of the Polish clock is the EU rule written out here (summer time from the last
 * Sunday of March 01:00 UTC to the last Sunday of October 01:00 UTC) – never the code under test. Fixed seed (FC_SEED overrides).
 */
import { beforeAll, describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import {
  dayEnd,
  dayLengthMin,
  dayStart,
  isClockChangeDay,
  LOGICAL_DAY_END_MIN,
  LOGICAL_DAY_START_MIN,
  logicalDayOf,
  logicalMinuteOf,
  ownLogicalMinuteOf,
  placeLogical,
  resolveLogical,
  weekStart
} from '@shared/time/day'
import { addDays, daysBetween, instantsOfWall, MINUTE, PL_ZONE, weekday } from '@shared/time/zone'
import { clock, logicalClock, parseLogicalTime, plDate, plDateTime } from '@shared/format'
import { notPlacedBefore } from '@shared/quickSaid'
import { templateDoneDrafts } from '@shared/engine/templateApply'
import { idxOfLogical, gridOf, atOf } from '@shared/engine/grid'
import { ownMinuteIdx } from '@shared/engine/pushApart'
import type { DayState } from '@shared/engine/day'
import { block, Scenario } from '../engine/dsl'

// The window's rules of a new block's start (D1086, D1087 – `cases/casesUi`, `week/weekNew`, `cases/gapSlots`) are read at run time: the
// renderer is outside this folder's type project (`tsconfig.node.json`), so their shapes are written here.
type StartWhere = { isToday: boolean; nowMin: number; wakeMin: number }
interface CasesUi {
  earliestNewStart: (w: StartWhere) => number
  nextFreeStart: (state: DayState, w: StartWhere, lengthMin?: number) => number
}
interface WeekNew {
  freeHourStart: (blocks: ReadonlyArray<{ startMin: number; endMin: number }>, where: StartWhere & { date: string }, lengthMin?: number) => number
}
interface GapSlots {
  slotGone: (s: { date: string; startMin: number }, today: string, at: number) => boolean
}
const load = <T>(id: string): Promise<T> => import(/* @vite-ignore */ id) as Promise<T>
let earliestNewStart: CasesUi['earliestNewStart']
let nextFreeStart: CasesUi['nextFreeStart']
let freeHourStart: WeekNew['freeHourStart']
let slotGone: GapSlots['slotGone']
beforeAll(async () => {
  ;({ earliestNewStart, nextFreeStart } = await load<CasesUi>('@renderer/features/cases/casesUi'))
  ;({ freeHourStart } = await load<WeekNew>('@renderer/features/week/weekNew'))
  ;({ slotGone } = await load<GapSlots>('@renderer/features/cases/gapSlots'))
})

const SEED = Number(process.env.FC_SEED ?? 20261221)
const run = (numRuns: number) => ({ seed: SEED, numRuns })

// ---- The oracle: the Polish clock by the EU rule ----

const DAY = 86_400_000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
/** The last Sunday of a month (1–12) as a UTC midnight. */
const lastSunday = (y: number, month: number): number => {
  const last = Date.UTC(y, month, 0)
  return last - new Date(last).getUTCDay() * DAY
}
/** Warsaw's offset from UTC in minutes at `at` (EU: the change at 01:00 UTC). */
const plOffset = (at: number): number => {
  const y = new Date(at).getUTCFullYear()
  const on = lastSunday(y, 3) + 3_600_000
  const off = lastSunday(y, 10) + 3_600_000
  return at >= on && at < off ? 120 : 60
}
/** The wall date and minutes of `at` on the Polish clock. */
const plWall = (at: number) => {
  const local = at + plOffset(at) * MINUTE
  const date = iso(local)
  return { date, minutes: (local - Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10))) / MINUTE }
}
const oracleDay = (at: number): string => {
  const w = plWall(at)
  return w.minutes < LOGICAL_DAY_START_MIN ? iso(Date.parse(w.date) - DAY) : w.date
}
/** The logical days (Saturdays) whose night the clock changes: spring – 1380 minutes, autumn – 1500. */
const SPRING_DAYS: string[] = []
const AUTUMN_DAYS: string[] = []
for (let y = 2024; y <= 2030; y++) {
  SPRING_DAYS.push(iso(lastSunday(y, 3) - DAY))
  AUTUMN_DAYS.push(iso(lastSunday(y, 10) - DAY))
}

// ---- Generators ----

const FROM = Date.UTC(2024, 0, 2)
const TO = Date.UTC(2030, 11, 30)
/** A logical day of 2024–2030: any (all seasons), a night of a change of time, or a day next to one. */
const dateArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: FROM / DAY, max: TO / DAY }).map((n) => iso(n * DAY)) },
  { weight: 2, arbitrary: fc.constantFrom(...SPRING_DAYS, ...AUTUMN_DAYS) },
  { weight: 1, arbitrary: fc.tuple(fc.constantFrom(...SPRING_DAYS, ...AUTUMN_DAYS), fc.integer({ min: -1, max: 1 })).map(([d, n]) => addDays(d, n)) }
)
/** Any instant of 2024–2030 – with weight on the nights of the change of time (01:00 UTC ± 3 h). */
const instantArb = fc.oneof(
  fc.integer({ min: FROM, max: TO }),
  fc.tuple(fc.constantFrom(...SPRING_DAYS, ...AUTUMN_DAYS), fc.integer({ min: -3 * 3600, max: 3 * 3600 })).map(([d, s]) => Date.parse(d) + DAY + 3_600_000 + s * 1000)
)
/** A day and a whole minute of it (index from 04:00). */
const minuteOfDayArb = dateArb.chain((date) => fc.integer({ min: 0, max: dayLengthMin(date) - 1 }).map((k) => ({ date, at: dayStart(date) + k * MINUTE })))
const logicalMinArb = fc.integer({ min: LOGICAL_DAY_START_MIN, max: LOGICAL_DAY_END_MIN - 1 })

const isSpring = (d: string) => SPRING_DAYS.includes(d)
const isAutumn = (d: string) => AUTUMN_DAYS.includes(d)
/** 02:00–02:59 of the night after, as logical minutes. */
const inChangeHour = (m: number) => m >= 1560 && m < 1620

describe('Dzień logiczny 04:00–04:00 (T1): jedna funkcja „jaki to dzień”', () => {
  it('logicalDayOf zgadza się z zegarem polskim liczonym regułą UE – każda chwila, także noce zmiany czasu', async () => {
    await fc.assert(
      fc.property(instantArb, (at) => logicalDayOf(at) === oracleDay(at)),
      run(400)
    )
  })

  it('logicalDayOf jest monotoniczne: późniejsza chwila nigdy nie należy do wcześniejszego dnia', async () => {
    await fc.assert(
      fc.property(instantArb, fc.integer({ min: 0, max: 3 * DAY }), (at, d) => logicalDayOf(at) <= logicalDayOf(at + d)),
      run(300)
    )
  })

  it('dzień zaczyna się o 04:00, kończy początkiem następnego; 1380 / 1500 min tylko w noce zmiany czasu', async () => {
    await fc.assert(
      fc.property(dateArb, (date) => {
        const start = dayStart(date)
        const w = plWall(start)
        expect(w).toEqual({ date, minutes: LOGICAL_DAY_START_MIN })
        expect(dayEnd(date)).toBe(dayStart(addDays(date, 1)))
        expect(logicalDayOf(start)).toBe(date)
        expect(logicalDayOf(dayEnd(date) - 1)).toBe(date)
        expect(logicalDayOf(dayEnd(date))).toBe(addDays(date, 1))
        expect(dayLengthMin(date)).toBe(isSpring(date) ? 1380 : isAutumn(date) ? 1500 : 1440)
        expect(isClockChangeDay(date)).toBe(isSpring(date) || isAutumn(date))
      }),
      run(300)
    )
  })
})

describe('Minuty logiczne i „+1” – spójne z wyświetlaną godziną', () => {
  it('logicalMinuteOf każdej minuty dnia mieści się w 04:00 – 03:59 +1 i pokazuje tę godzinę, którą pokazuje zegar (z „+1” po północy)', async () => {
    await fc.assert(
      fc.property(minuteOfDayArb, ({ date, at }) => {
        const m = logicalMinuteOf(date, at)
        expect(m).toBeGreaterThanOrEqual(LOGICAL_DAY_START_MIN)
        expect(m).toBeLessThan(LOGICAL_DAY_END_MIN)
        const shown = plDateTime(at) // „25.10.2026 02:30”
        const [day, hm] = shown.split(' ')
        expect(logicalClock(m)).toBe(day === plDate(date) ? hm : `${hm} +1`)
      }),
      run(400)
    )
  })

  it('godzina pokazana jest wpisywalna z powrotem: parseLogicalTime(logicalClock(m)) = m, także bez „+1”', async () => {
    await fc.assert(
      fc.property(logicalMinArb, (m) => {
        const a = parseLogicalTime(logicalClock(m))
        const b = parseLogicalTime(clock(m))
        return a.ok && a.value === m && b.ok && b.value === m
      }),
      run(400)
    )
  })
})

describe('Godzina wpisana ↔ chwila (spec: godzina podwójna – pierwsza z wyborem drugiej, nieistniejąca – odrzucana)', () => {
  it('każda minuta dnia wraca z wpisanej godziny: pierwsza albo – gdy podwójna – druga z wyboru', async () => {
    await fc.assert(
      fc.property(minuteOfDayArb, ({ date, at }) => {
        const m = logicalMinuteOf(date, at)
        const first = resolveLogical(date, m, 'first')
        if (!first.ok) return false
        const pick = first.at === at ? 'first' : 'second'
        const r = resolveLogical(date, m, pick)
        return r.ok && r.at === at && first.ambiguous === (isAutumn(date) && inChangeHour(m))
      }),
      run(400)
    )
  })

  it('wpisana minuta: odrzucona tylko 02:00–02:59 nocy na czas letni, podwójna tylko 02:00–02:59 nocy na zimowy; chwila pokazuje wpisaną godzinę', async () => {
    await fc.assert(
      fc.property(dateArb, logicalMinArb, fc.constantFrom('first' as const, 'second' as const), (date, m, pick) => {
        const r = resolveLogical(date, m, pick)
        expect(r.ok).toBe(!(isSpring(date) && inChangeHour(m)))
        if (!r.ok) {
          // The first instant after the gap: 03:00, where a template's time is placed anyway.
          expect(logicalMinuteOf(date, r.next)).toBe(1620)
          expect(placeLogical(date, m)).toBe(r.next)
          return
        }
        expect(r.ambiguous).toBe(isAutumn(date) && inChangeHour(m))
        expect(logicalMinuteOf(date, r.at)).toBe(m)
        if (r.other != null) {
          expect(logicalMinuteOf(date, r.other)).toBe(m)
          expect(Math.abs(r.other - r.at)).toBe(60 * MINUTE)
          expect(pick === 'first' ? r.at < r.other : r.at > r.other).toBe(true)
        }
        expect(placeLogical(date, m)).toBe(resolveLogical(date, m, 'first').ok ? (resolveLogical(date, m, 'first') as { at: number }).at : NaN)
      }),
      run(400)
    )
  })

  it('placeLogical jest monotoniczne i zostaje w swoim dniu logicznym', async () => {
    await fc.assert(
      fc.property(dateArb, logicalMinArb, logicalMinArb, (date, a, b) => {
        const [lo, hi] = a <= b ? [a, b] : [b, a]
        const pl = placeLogical(date, lo)
        const ph = placeLogical(date, hi)
        return pl <= ph && pl >= dayStart(date) && ph < dayEnd(date) && logicalDayOf(ph) === date
      }),
      run(400)
    )
  })

  it('instantsOfWall: 0, 1 albo 2 chwile, każda pokazuje na zegarze tę godzinę (wyrocznia UE)', async () => {
    await fc.assert(
      fc.property(dateArb, fc.integer({ min: 0, max: 1439 }), (date, min) => {
        const all = instantsOfWall(PL_ZONE, date, min)
        for (const at of all) expect(plWall(at)).toEqual({ date, minutes: min })
        const sunday = SPRING_DAYS.map((d) => addDays(d, 1)).includes(date) || AUTUMN_DAYS.map((d) => addDays(d, 1)).includes(date)
        expect(all.length).toBe(sunday && min >= 120 && min < 180 ? (SPRING_DAYS.map((d) => addDays(d, 1)).includes(date) ? 0 : 2) : 1)
      }),
      run(400)
    )
  })

  it('T585: na siatce minuta z własnym numerem wraca z minuty logicznej; druga 02:xx doby 25-godzinnej – do 03:00', async () => {
    await fc.assert(
      fc.property(minuteOfDayArb, ({ date, at }) => {
        const g = gridOf(date)
        const k = Math.round((at - g.start) / MINUTE)
        const m = logicalMinuteOf(date, atOf(g, k))
        const back = idxOfLogical(g, m)
        if (back === k) return ownMinuteIdx(g, k) === k
        // Only the repeated hour has minutes without their own number: they go back an hour, and their own minute is 03:00.
        return isAutumn(date) && inChangeHour(m) && back === k - 60 && logicalMinuteOf(date, atOf(g, ownMinuteIdx(g, k))) === 1620
      }),
      run(300)
    )
  })
})

describe('Tydzień od poniedziałku, daty kalendarzowe', () => {
  it('weekStart: poniedziałek, 0–6 dni wcześniej, idempotentny, przesuwa się o tydzień z datą', async () => {
    await fc.assert(
      fc.property(dateArb, (date) => {
        const ws = weekStart(date)
        const js = new Date(Date.parse(ws)).getUTCDay()
        return js === 1 && weekday(ws) === 1 && daysBetween(ws, date) >= 0 && daysBetween(ws, date) <= 6 && weekStart(ws) === ws && weekStart(addDays(date, 7)) === addDays(ws, 7)
      }),
      run(300)
    )
  })

  it('addDays i daysBetween są odwrotne; weekday zgadza się z kalendarzem UTC', async () => {
    await fc.assert(
      fc.property(dateArb, fc.integer({ min: -2000, max: 2000 }), (date, n) => {
        const d = addDays(date, n)
        const js = new Date(Date.parse(d)).getUTCDay()
        return daysBetween(date, d) === n && addDays(d, -n) === date && weekday(d) === (js === 0 ? 7 : js)
      }),
      run(300)
    )
  })
})

// ---- D1087 „Nie przed teraz” and „ta godzina już minęła” (D601, D603) against the Polish clock ----

/** The instants of the second 02:xx of autumn nights – the window gives their minute as `logicalMinuteOf` reads it. */
const second0230 = (date: string, min = 150): number => instantsOfWall(PL_ZONE, addDays(date, 1), min)[1]!
const AUTUMN_2026 = '2026-10-24'
const floorMinute = (at: number) => Math.floor(at / MINUTE) * MINUTE
/** An instant of a day as the window would read „now”, outside the repeated hour's second pass. */
const nowOutsideSecondPass = minuteOfDayArb
  .chain(({ date, at }) => fc.integer({ min: 0, max: 59_999 }).map((ms) => ({ date, now: at + ms })))
  .filter(({ date, now }) => !(isAutumn(date) && instantsOfWall(PL_ZONE, plWall(now).date, Math.floor(plWall(now).minutes)).length === 2 && instantsOfWall(PL_ZONE, plWall(now).date, Math.floor(plWall(now).minutes))[1]! <= now))

describe('D1087: nowy blok nigdy nie zaczyna się przed „teraz”', () => {
  it('earliestNewStart i freeHourStart (pusty dzień) – start w chwili nie wcześniejszej niż bieżąca minuta (poza drugą 02:xx)', async () => {
    await fc.assert(
      fc.property(nowOutsideSecondPass, fc.integer({ min: 5, max: 240 }), ({ date, now }, len) => {
        const w = { isToday: true, nowMin: logicalMinuteOf(date, now), wakeMin: 360 }
        const e = earliestNewStart(w)
        const f = freeHourStart([], { ...w, date }, len)
        return placeLogical(date, e) >= floorMinute(now) && placeLogical(date, f) >= floorMinute(now)
      }),
      run(400)
    )
  })

  // cz-1 (fixed): on the night the clock goes back, at the second 02:30 the window's „now” was 1590 (02:30) – the start it proposed meant
  // the first 02:30, an hour before now (D1087, T585: a start the plan can hold is a minute with its own number – the second 02:xx → 03:00).
  // The window reads „now” by `ownLogicalMinuteOf` (03:00 there) – every place that proposes a start or compares one with now.
  it('cz-1: o drugiej 02:30 nocy 24/25.10.2026 „+ Blok” / Ctrl+N / „Tydzień” nie stawiają bloku godzinę wstecz', () => {
    const now = second0230(AUTUMN_2026)
    expect(logicalMinuteOf(AUTUMN_2026, now)).toBe(1590)
    expect(ownLogicalMinuteOf(AUTUMN_2026, now)).toBe(1620)
    const w = { isToday: true, nowMin: ownLogicalMinuteOf(AUTUMN_2026, now), wakeMin: 360 }
    const day = new Scenario({ date: AUTUMN_2026, plan: [] })
    expect(placeLogical(AUTUMN_2026, earliestNewStart(w))).toBeGreaterThanOrEqual(now)
    expect(placeLogical(AUTUMN_2026, nextFreeStart(day.stateAt(now), w, 30))).toBeGreaterThanOrEqual(now)
    expect(placeLogical(AUTUMN_2026, freeHourStart([], { ...w, date: AUTUMN_2026 }, 30))).toBeGreaterThanOrEqual(now)
  })
})

describe('D601, D603: szybki zapis „@dzień godzina” – godzina, która minęła, nie staje na osi', () => {
  it('notPlacedBefore przepuszcza dziś tylko start nie wcześniejszy niż bieżąca minuta (poza drugą 02:xx)', async () => {
    await fc.assert(
      fc.property(nowOutsideSecondPass, logicalMinArb, ({ date, now }, m) => {
        const why = notPlacedBefore(date, m, now)
        // A doubled minute typed means the first occurrence (spec „Dzień i czas”).
        return why != null || placeLogical(date, m) >= floorMinute(now)
      }),
      run(400)
    )
  })

  // cz-2 (fixed): at the second 02:30, „@dziś 02:45” means the first 02:45 (spec „Dzień i czas”) – 45 min ago – `notPlacedBefore` compared
  // logical minutes (1605 ≥ 1590) and let it on the axis in the past instead of „ta godzina już minęła”.
  it('cz-2: o drugiej 02:30 „@dziś 02:45” – „ta godzina już minęła”, nie blok 45 min wstecz', () => {
    const now = second0230(AUTUMN_2026)
    expect(notPlacedBefore(AUTUMN_2026, 1605, now)).not.toBeNull()
  })

  // cz-3 (fixed): the free places of „Zaplanuj…” (D659) – `slotGone` – compared logical minutes too: at the second 02:30 a place at 02:40
  // (the first – 50 min ago) was not gone, a click planned into the past.
  it('cz-3: o drugiej 02:30 wolne miejsce na 02:40 jest „minione” (godzina sprzed 50 min)', () => {
    const now = second0230(AUTUMN_2026)
    expect(slotGone({ date: AUTUMN_2026, startMin: 1600 }, AUTUMN_2026, now)).toBe(true)
  })

  // cz-4 (fixed): „Odbyło się” of the ritual (`templateDoneDrafts`) refused a block of the template that ended 50 min ago (02:10–02:40 the
  // first pass) as „notPast” at the second 02:30 – the end in logical minutes (1600) was compared with the minute the clock shows (1590).
  it('cz-4: o drugiej 02:30 blok 02:10–02:40 (pierwszej) „minął” dla „Odbyło się”', () => {
    const now = second0230(AUTUMN_2026)
    const plan = [block({ id: 'a', cat: 'analiza', at: '02:10', min: 30, origin: 'template' })]
    const state = new Scenario({ date: AUTUMN_2026, plan }).stateAt(now)
    expect(templateDoneDrafts({ date: AUTUMN_2026, plan }, state, ['a'], now).skipped).toEqual([])
  })
})
