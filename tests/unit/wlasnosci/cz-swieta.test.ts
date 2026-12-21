/**
 * Property tests of the built-in holiday calendar (spec „Sesje tradingowe”: „Wbudowany kalendarz świąt działa bez sieci: USA według
 * NYSE i kalendarza CME …, Wielka Brytania oraz Polska razem z 24.12”; D47, T90). The rules are the published ones (NYSE Rule 7.2,
 * the England & Wales bank holidays with substitute days, the Polish „dni wolne od pracy”) – written out here as the oracle, years
 * without exception rows. Fixed seed (FC_SEED overrides).
 */
import { describe, expect, it } from 'vitest'
import * as fc from 'fast-check'
import { easterSunday, HOLIDAY_EXCEPTIONS, MARKET_ZONE, marketDay, marketHolidays, type Market } from '@shared/calendar/holidays'

const SEED = Number(process.env.FC_SEED ?? 20261221)
const run = (numRuns: number) => ({ seed: SEED, numRuns })

const DAY = 86_400_000
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const js = (date: string) => new Date(Date.parse(date)).getUTCDay()
const plus = (date: string, n: number) => iso(Date.parse(date) + n * DAY)
const isWeekend = (date: string) => js(date) === 0 || js(date) === 6

const MARKETS: Market[] = ['NYSE', 'CME_FX', 'UK', 'PL']
const marketArb = fc.constantFrom(...MARKETS)
const yearArb = fc.integer({ min: 2000, max: 2100 })
const dateArb = fc.integer({ min: Date.UTC(2000, 0, 1) / DAY, max: Date.UTC(2100, 11, 31) / DAY }).map((n) => iso(n * DAY))
/** Years no exception row touches (one-off closures, moved bank holidays). */
const EXCEPTION_YEARS = new Set(HOLIDAY_EXCEPTIONS.map((r) => `${r.market} ${r.date.slice(0, 4)}`))
const plainYear = (market: Market) => yearArb.filter((y) => !EXCEPTION_YEARS.has(`${market} ${y}`))

describe('Wielkanoc (podstawa świąt ruchomych)', () => {
  it('easterSunday: niedziela między 22.03 a 25.04, pierwsza niedziela po pełni – rok gregoriański', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1583, max: 9999 }), (y) => {
        const e = easterSunday(y)
        const md = e.slice(5)
        return e.startsWith(`${y}-`) && js(e) === 0 && md >= '03-22' && md <= '04-25'
      }),
      run(400)
    )
  })
})

describe('Każdy rynek, każdy dzień', () => {
  it('marketDay: zamknięty albo skrócony, nigdy oba; godzina zamknięcia w strefie rynku; weekend zamknięty poza PL', async () => {
    await fc.assert(
      fc.property(marketArb, dateArb, (market, date) => {
        const d = marketDay(market, date)
        expect(d.market).toBe(market)
        expect(d.date).toBe(date)
        expect(d.closed && d.earlyClose != null).toBe(false)
        if (d.earlyClose) expect(d.earlyClose.zone).toBe(MARKET_ZONE[market])
        if (market !== 'PL' && isWeekend(date)) expect(d.closed).toBe(true)
        // A holiday has its name; a plain weekend has none.
        if (d.closed && !isWeekend(date)) expect(d.names.length).toBeGreaterThan(0)
      }),
      run(500)
    )
  })

  it('marketDay jest czysty: zmiana zwróconego obiektu nie zmienia następnej odpowiedzi', async () => {
    await fc.assert(
      fc.property(marketArb, dateArb, (market, date) => {
        const a = marketDay(market, date)
        const copy = JSON.parse(JSON.stringify(a))
        a.names.push('X')
        if (a.earlyClose) a.earlyClose.hour = 99
        a.closed = !a.closed
        expect(marketDay(market, date)).toEqual(copy)
      }),
      run(300)
    )
  })

  it('marketHolidays: posortowane, w zakresie, tylko dni zamknięte albo skrócone, zgodne z marketDay; poza PL – dni robocze', async () => {
    await fc.assert(
      fc.property(marketArb, dateArb, fc.integer({ min: 0, max: 800 }), (market, from, len) => {
        const to = plus(from, len)
        const list = marketHolidays(market, from, to)
        for (let i = 0; i < list.length; i++) {
          const d = list[i]!
          expect(d.date >= from && d.date <= to).toBe(true)
          if (i > 0) expect(list[i - 1]!.date < d.date).toBe(true)
          expect(d.closed || d.earlyClose != null).toBe(true)
          expect(d).toEqual(marketDay(market, d.date))
          if (market !== 'PL') expect(isWeekend(d.date)).toBe(false)
        }
      }),
      run(200)
    )
  })
})

describe('Polska – dni wolne od pracy, razem z 24.12', () => {
  it('święta stałe i ruchome zamknięte w każdym roku; Trzech Króli od 2011, Wigilia od 2025', async () => {
    await fc.assert(
      fc.property(yearArb, (y) => {
        const e = easterSunday(y)
        const fixed = ['01-01', '05-01', '05-03', '08-15', '11-01', '11-11', '12-25', '12-26'].map((md) => `${y}-${md}`)
        const moving = [e, plus(e, 1), plus(e, 49), plus(e, 60)]
        for (const d of [...fixed, ...moving]) expect(marketDay('PL', d).closed).toBe(true)
        expect(marketDay('PL', `${y}-01-06`).closed).toBe(y >= 2011)
        expect(marketDay('PL', `${y}-12-24`).closed).toBe(y >= 2025)
        // Zielone Świątki – a Sunday, Boże Ciało – a Thursday.
        expect(js(plus(e, 49))).toBe(0)
        expect(js(plus(e, 60))).toBe(4)
        // No make-up day in Poland: the year has exactly these closed dates.
        const count = new Set([...fixed, ...moving, ...(y >= 2011 ? [`${y}-01-06`] : []), ...(y >= 2025 ? [`${y}-12-24`] : [])]).size
        expect(marketHolidays('PL', `${y}-01-01`, `${y}-12-31`).filter((d) => d.closed).length).toBe(count)
      }),
      run(101)
    )
  })
})

describe('USA – NYSE (Rule 7.2) i CME FX', () => {
  /** The observed date of a US holiday: Saturday → Friday before, Sunday → Monday after. */
  const observed = (d: string) => (js(d) === 6 ? plus(d, -1) : js(d) === 0 ? plus(d, 1) : d)
  const nth = (y: number, m: number, wd: number, n: number) => {
    let d = iso(Date.UTC(y, m - 1, 1))
    while (js(d) !== wd) d = plus(d, 1)
    return plus(d, 7 * (n - 1))
  }
  const lastMon = (y: number, m: number) => {
    let d = iso(Date.UTC(y, m, 0))
    while (js(d) !== 1) d = plus(d, -1)
    return d
  }

  it('NYSE: dziewięć świąt (dziesięć od 2022 – Juneteenth) w dni obchodzone; Nowy Rok w sobotę – bez dnia zastępczego', async () => {
    await fc.assert(
      fc.property(plainYear('NYSE'), (y) => {
        const e = easterSunday(y)
        const want = [
          ...(js(`${y}-01-01`) === 6 ? [] : [observed(`${y}-01-01`)]),
          nth(y, 1, 1, 3),
          nth(y, 2, 1, 3),
          plus(e, -2),
          lastMon(y, 5),
          ...(y >= 2022 ? [observed(`${y}-06-19`)] : []),
          observed(`${y}-07-04`),
          nth(y, 9, 1, 1),
          nth(y, 11, 4, 4),
          observed(`${y}-12-25`)
        ].sort()
        const got = marketHolidays('NYSE', `${y}-01-01`, `${y}-12-31`)
          .filter((d) => d.closed)
          .map((d) => d.date)
        expect(got).toEqual(want)
      }),
      run(101)
    )
  })

  it('NYSE: skrócone o 13:00 ET – 3.07 (pn–czw), dzień po Święcie Dziękczynienia, 24.12 (pn–czw)', async () => {
    await fc.assert(
      fc.property(plainYear('NYSE'), (y) => {
        const monThu = (d: string) => js(d) >= 1 && js(d) <= 4
        const want = [...(monThu(`${y}-07-03`) ? [`${y}-07-03`] : []), plus(nth(y, 11, 4, 4), 1), ...(monThu(`${y}-12-24`) ? [`${y}-12-24`] : [])]
        const got = marketHolidays('NYSE', `${y}-01-01`, `${y}-12-31`).filter((d) => d.earlyClose)
        expect(got.map((d) => d.date)).toEqual(want)
        for (const d of got) expect(d.earlyClose).toEqual({ zone: 'America/New_York', hour: 13, minute: 0 })
      }),
      run(101)
    )
  })

  it('CME FX: zamknięty tylko w Nowy Rok, Wielki Piątek i Boże Narodzenie; inne święta NYSE – skrócone do 12:00 CT', async () => {
    await fc.assert(
      fc.property(plainYear('CME_FX').filter((y) => !EXCEPTION_YEARS.has(`NYSE ${y}`)), (y) => {
        const nyseClosed = marketHolidays('NYSE', `${y}-01-01`, `${y}-12-31`).filter((d) => d.closed)
        const cmeClosed = new Set(
          marketHolidays('CME_FX', `${y}-01-01`, `${y}-12-31`)
            .filter((d) => d.closed)
            .map((d) => d.date)
        )
        const e = easterSunday(y)
        const want = new Set([...(js(`${y}-01-01`) === 6 ? [] : [observed(`${y}-01-01`)]), plus(e, -2), observed(`${y}-12-25`)])
        expect(cmeClosed).toEqual(want)
        for (const d of nyseClosed) {
          if (cmeClosed.has(d.date)) continue
          expect(marketDay('CME_FX', d.date).earlyClose).toEqual({ zone: 'America/Chicago', hour: 12, minute: 0 })
        }
      }),
      run(101)
    )
  })
})

describe('Wielka Brytania – bank holidays Anglii i Walii (z dniami zastępczymi)', () => {
  it('osiem dni zamkniętych w roku, zawsze robocze; 25.12 i 26.12 w weekend – kolejne wolne dni robocze; pół dnia 24.12 i 31.12', async () => {
    await fc.assert(
      fc.property(plainYear('UK'), (y) => {
        const closed = marketHolidays('UK', `${y}-01-01`, `${y}-12-31`).filter((d) => d.closed)
        expect(closed.length).toBe(8)
        for (const d of closed) expect(isWeekend(d.date)).toBe(false)
        const e = easterSunday(y)
        const dates = new Set(closed.map((d) => d.date))
        for (const d of [plus(e, -2), plus(e, 1)]) expect(dates.has(d)).toBe(true)
        // Christmas and Boxing Day: two weekdays from 25.12 on, the first ones not on a weekend.
        const xmas: string[] = []
        for (let d = `${y}-12-25`; xmas.length < 2; d = plus(d, 1)) if (!isWeekend(d)) xmas.push(d)
        for (const d of xmas) expect(dates.has(d)).toBe(true)
        for (const md of ['12-24', '12-31']) {
          const d = `${y}-${md}`
          expect(marketDay('UK', d).earlyClose != null).toBe(!isWeekend(d))
        }
      }),
      run(101)
    )
  })
})
