/**
 * Własności kosztów: źródło kosztu bloku (D512), „Przelicz koszty ×N” (D566–D568, D696 p. 4), długość regeneracji po bloku (D696 p. 9),
 * zmiana kosztu w trakcie bloku (D696 p. 2 – „Koszt bloku” i ustawienia dnia „od dziś”) i propozycje kalibracji (spec „Kalibracja”).
 *
 * Wyrocznia ze specyfikacji i decyzji, nie z kodu:
 * - „własny koszt bloku, a bez niego koszt jego rutyny, wariantu albo podkategorii – w tej kolejności (D512)”; wariant bez kosztu – podkategorii;
 * - „Przelicz koszty ×N”: „v × N, zaokrąglone do całości połówkami od zera (1,5 → 2, −1,5 → −2), potem przycięte do −100…100 (D568)”;
 * - regeneracja po bloku: 5 min na każde 6 punktów kosztu całości, 5–20 min (D696 p. 9, reguły `dekompresja.md`, `koszt-calosci.md`);
 * - „Koszt bloku” zaczętego bloku i zmiana kosztu podkategorii „od dziś”: nowa liczba to koszt CAŁEGO bloku (D696 p. 2) – na końcu bloku spadek
 *   = nowa liczba; minione minuty bez zmian („zużyte ponad nią wraca od razu” – od minuty zmiany);
 * - kalibracja: propozycja kosztu z co najmniej 5 dni z daną kategorią; jeden przegląd rusza koszt najwyżej o 5 (T2440), w zakresie −100…100.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { bufferMinutes } from '@shared/engine/bufferLength'
import { COST_STEP_MAX, costProposals, type CostEvidence } from '@shared/engine/calibration'
import { scaleCost, scaleCosts } from '@shared/engine/costScale'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { blockCosts } from '@shared/model/blockCosts'
import { POOLS, REGEN_CATEGORY, type CategoryRules, type Costs, type Pool, type Variant } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { suggestRegen } from '@shared/engine/reserve'
import { templateCostsOn, withCostSteps, type CostStep } from '@shared/model/plan'
import { DEFAULT_SETTINGS, deepMerge, settingsFrom, type RulesSettings } from '@shared/model/settings'
import { block, Scenario } from '../engine/dsl'

const RUNS = (numRuns: number): fc.Parameters<unknown> => ({ numRuns, ...(process.env.CI ? { seed: 20261223 } : {}) })

const cost = fc.integer({ min: -100, max: 100 })
const costsArb: fc.Arbitrary<Costs> = fc.record({ head: cost, emotions: cost, senses: cost, body: cost })

describe('D512 – źródło kosztu bloku: własny → rutyny → wariantu → podkategorii', () => {
  it('kafelek pokazuje pierwszy koszt, który jest; wariant bez własnego kosztu – podkategorii; podkategoria nieznana ustawieniom – zapasowa', async () => {
    const cats = Object.keys(DEFAULT_SETTINGS.categories)
    await fc.assert(
      fc.property(
        fc.constantFrom(...cats),
        fc.option(costsArb, { nil: null }),
        fc.option(costsArb, { nil: null }),
        fc.option(costsArb, { nil: undefined }),
        costsArb,
        fc.boolean(),
        costsArb,
        (cat, own, routine, variantCosts, catCosts, known, fallbackCosts) => {
          const base = DEFAULT_SETTINGS.categories[cat]!
          const rules: CategoryRules = { ...base, costs: catCosts, variants: [{ id: 'w', name: 'Wariant', ...(variantCosts ? { costs: variantCosts } : {}) }] }
          const fallback: CategoryRules = { ...base, costs: fallbackCosts, variants: [] }
          const categories = known ? { [cat]: rules } : {}
          const r = blockCosts({ costs: own, categoryId: cat, variantId: 'w', routineCosts: routine }, categories, fallback)
          const want = own ?? routine ?? (known ? (variantCosts ?? catCosts) : fallbackCosts)
          expect(r.costs).toEqual(want)
          expect(r.own).toBe(own != null)
          // „Jak podkategoria” (the reset) gives what the tile shows without its own cost.
          expect(r.base).toEqual(routine ?? (known ? (variantCosts ?? catCosts) : fallbackCosts))
        }
      ),
      RUNS(300)
    )
  })
})

describe('D567, D568 – „Przelicz koszty ×N”', () => {
  /** N as an exact decimal: digits / 10^scale (0 < N ≤ 50, up to three decimals – what a person types or picks from the list 0,5–3 co 0,25). */
  const factor = fc.record({ digits: fc.integer({ min: 1, max: 50_000 }), scale: fc.integer({ min: 0, max: 3 }) }).filter((f) => f.digits / 10 ** f.scale <= 50)
  /** The spec's rule in exact integers: v × N rounded to whole numbers, halves away from zero, then clipped to −100…100. */
  function expected(v: number, digits: number, scale: number): { value: number; clipped: boolean } {
    const q = BigInt(v) * BigInt(digits)
    const d = 10n ** BigInt(scale)
    const a = q < 0n ? -q : q
    const abs = (2n * a + d) / (2n * d)
    const r = Number(q < 0n ? -abs : abs)
    return { value: Math.max(-100, Math.min(100, r)) + 0, clipped: Math.abs(r) > 100 }
  }

  it('v × N zaokrąglone połówkami od zera, przycięte do −100…100; `clipped` – gdy przekroczyłoby zakres', async () => {
    await fc.assert(
      fc.property(cost, factor, (v, f) => {
        const n = Number(`${f.digits}e-${f.scale}`)
        const r = scaleCost(v, n)
        const want = expected(v, f.digits, f.scale)
        expect(r.value, `${v} × ${n}`).toBe(want.value)
        expect(Object.is(r.value, -0), `${v} × ${n}: −0`).toBe(false)
        expect(r.clipped, `${v} × ${n} clipped`).toBe(want.clipped)
      }),
      RUNS(1000)
    )
  })

  it('×1 nic nie zmienia; znak zostaje; przeliczane są tylko wybrane pule', async () => {
    await fc.assert(
      fc.property(costsArb, factor, fc.subarray([...POOLS] as Pool[]), (c, f, pools) => {
        const n = Number(`${f.digits}e-${f.scale}`)
        expect(scaleCosts(c, 1, POOLS).costs).toEqual(c)
        const r = scaleCosts(c, n, pools)
        for (const p of POOLS) {
          if (!pools.includes(p)) expect(r.costs[p]).toBe(c[p])
          else expect(Math.sign(r.costs[p]) === Math.sign(c[p]) || r.costs[p] === 0).toBe(true)
        }
        expect(r.clipped.every((p) => pools.includes(p))).toBe(true)
      }),
      RUNS(300)
    )
  })
})

describe('D696 p. 9 – długość regeneracji po bloku z kosztu całości', () => {
  it('5 min na każde 6 punktów, 5–20 min, co 5 min, nie maleje z kosztem (3 → 5, 12 → 10, 18 → 15, 24 → 20)', async () => {
    expect([3, 12, 18, 24].map(bufferMinutes)).toEqual([5, 10, 15, 20])
    await fc.assert(
      fc.property(cost, cost, (a, b) => {
        const m = bufferMinutes(a)
        expect(m % 5).toBe(0)
        expect(m).toBeGreaterThanOrEqual(5)
        expect(m).toBeLessThanOrEqual(20)
        expect(m).toBe(Math.min(20, Math.max(5, Math.round(Math.max(0, a) / 6) * 5)))
        if (a <= b) expect(m).toBeLessThanOrEqual(bufferMinutes(b))
      }),
      RUNS(300)
    )
  })
})

describe('D696 p. 2 – zmiana kosztu w trakcie bloku: nowa liczba to koszt całego bloku', () => {
  const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
  const DATES = ['2024-03-30', '2025-10-25', '2026-01-15', '2026-07-01', '2027-03-27', '2028-10-28', '2030-12-01'] as const
  const gen = fc.record({
    date: fc.constantFrom(...DATES),
    cat: fc.constantFrom('analiza', 'projekty', 'nauka', 'inne', 'sprawy', 'regeneracja'),
    min: fc.integer({ min: 4, max: 180 }),
    at: fc.double({ min: 0.01, max: 0.99, noNaN: true }),
    old: costsArb,
    // The state after the block stays within 0–100 from 65 (the spec's „poza obcięciem stanu do 0–100”: a clipped minute is lost to the sum).
    neu: fc.record({ head: fc.integer({ min: -35, max: 65 }), emotions: fc.integer({ min: -35, max: 65 }), senses: fc.integer({ min: -35, max: 65 }), body: fc.integer({ min: -35, max: 65 }) }),
    /** „Koszt bloku” on the tile (its own), or the subcategory's cost changed „od dziś” (a new snapshot of the day's settings). */
    way: fc.constantFrom<'tile' | 'settings'>('tile', 'settings')
  })

  it('na końcu bloku spadek = nowa liczba (gdy nic nie obcina stanu do 0–100); minuty przed zmianą – bez zmian', async () => {
    await fc.assert(
      fc.property(gen, (g) => {
        // en-1 (fixed): a change of the day's settings in the block's last minute was lost – now every minute of the block, as the tile's change.
        const m = Math.max(1, Math.min(g.min - 1, Math.round(g.min * g.at)))
        // Nothing clipped before the change either: the old cost's straight line up to the minute of the change stays within 0–100.
        fc.pre(POOLS.every((p) => 65 - (g.old[p] * m) / g.min >= 0 && 65 - (g.old[p] * m) / g.min <= 100))
        const make = (change: boolean) => {
          const own = g.way === 'tile' ? g.old : null
          const plan = [
            { ...block({ id: 'a', cat: g.cat, at: '09:00', min: g.min, origin: 'user' }), costs: own },
            block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })
          ]
          const settings = g.way === 'settings' ? { transitionBufferMin: 0, categories: { [g.cat]: { costs: g.old } } } : { transitionBufferMin: 0 }
          const s = new Scenario({ date: g.date, plan, wake: '08:00', settings }).checkin('08:00', MID).start('a', '09:00')
          const t = s.at('09:00') + m * 60_000
          if (change) {
            if (g.way === 'tile') s.write([{ k: 'block.cost', block: 'a', at: t, costs: g.neu }], t)
            else {
              const next = settingsFrom(deepMerge<unknown>(s.settings, { categories: { [g.cat]: { costs: g.neu } } }), DEFAULT_SETTINGS)
              s.write([{ k: 'day.snapshot', at: t, dayType: 'zwykly', settings: next, reason: 'today' }], t)
            }
          }
          const end = s.at('09:00') + g.min * 60_000
          s.write([{ k: 'block.end', block: 'a', at: end, done: true, rule: null }], end)
          const ctx = s.contextAt(end + 30 * 60_000)
          const day = computeDay(ctx)
          return { e: computeEnergy(ctx, day, { moduleOn: true }), k0: idxOf(day.grid, s.at('09:00')), kEnd: idxOf(day.grid, end) }
        }
        const was = make(false)
        const now = make(true)
        for (const p of POOLS) {
          const want = 65 - g.neu[p]
          const got = now.e.series[p][now.kEnd]!
          if (Math.abs(got - want) > 1e-9) expect.fail(`${g.date} ${g.way} ${g.cat} ${g.min} min, zmiana w minucie ${m}: ${p} na końcu ${got}, oczekiwane ${want} (65 − ${g.neu[p]})`)
          for (let k = 0; k < now.k0 + m; k++) {
            const a = was.e.series[p][k]!
            const b = now.e.series[p][k]!
            if (!(Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)))) expect.fail(`${g.date} ${g.way}: ${p} minuta ${k} (przed zmianą) ${a} → ${b}`)
          }
        }
      }),
      RUNS(40)
    )
  })
})

describe('Kalibracja – propozycje kosztów (spec „Kalibracja”, T2440)', () => {
  const KEYS = ['analiza', 'projekty', 'nauka:sluchanie', 'regeneracja:drzemka', 'sesja'] as const
  const residual = fc.record({ head: fc.integer({ min: -400_000, max: 400_000 }), emotions: fc.integer({ min: -400_000, max: 400_000 }), senses: fc.integer({ min: -400_000, max: 400_000 }), body: fc.integer({ min: -400_000, max: 400_000 }) })
  const dayEv: fc.Arbitrary<CostEvidence> = fc
    .array(fc.record({ key: fc.constantFrom(...KEYS), minutes: fc.integer({ min: 0, max: 600 }), blocks: fc.double({ min: 0, max: 6, noNaN: true }), residual }), { maxLength: 5 })
    .map((xs) => {
      const ev: CostEvidence = { minutes: {}, blocks: {}, residual: {} }
      for (const x of xs) {
        ev.minutes[x.key] = x.minutes
        ev.blocks[x.key] = x.blocks
        ev.residual[x.key] = x.residual
      }
      return ev
    })

  it('krok najwyżej 5 w każdej puli, w zakresie −100…100; „przed” = koszt w mocy; tylko klucze z ≥ 5 dniami; kierunek wg reszty', async () => {
    await fc.assert(
      fc.property(fc.array(dayEv, { maxLength: 9 }), fc.dictionary(fc.constantFrom('analiza', 'projekty', 'sesja'), costsArb), (days, catCosts) => {
        const settings = settingsFrom(deepMerge<unknown>(DEFAULT_SETTINGS, { categories: Object.fromEntries(Object.entries(catCosts).map(([k, c]) => [k, { costs: c }])) }), DEFAULT_SETTINGS)
        const out = costProposals(days, settings)
        for (const pr of out) {
          const key = pr.variant ? `${pr.category}:${pr.variant}` : pr.category
          const rules = settings.categories[pr.category]!
          const inForce = pr.variant ? rules.variants.find((v) => v.id === pr.variant)!.costs! : rules.costs
          expect(pr.from).toEqual(inForce)
          const withIt = days.filter((d) => (d.minutes[key] ?? 0) > 0)
          expect(withIt.length, key).toBeGreaterThanOrEqual(5)
          expect(pr.days).toBe(withIt.length)
          expect(POOLS.some((p) => pr.to[p] !== pr.from[p])).toBe(true)
          for (const p of POOLS) {
            expect(Math.abs(pr.to[p] - pr.from[p]), `${key} ${p}`).toBeLessThanOrEqual(COST_STEP_MAX)
            expect(Number.isInteger(pr.to[p]) && pr.to[p] >= -100 && pr.to[p] <= 100, `${key} ${p}`).toBe(true)
            // A signal the model did not foresee (a negative residual – the anchors said less energy) never lowers the cost, and the other way.
            const r = withIt.reduce((s, d) => s + (d.residual[key]?.[p] ?? 0), 0)
            if (r < 0) expect(pr.to[p], `${key} ${p}`).toBeGreaterThanOrEqual(pr.from[p])
            if (r > 0) expect(pr.to[p], `${key} ${p}`).toBeLessThanOrEqual(pr.from[p])
            if (r === 0) expect(pr.to[p], `${key} ${p}`).toBe(pr.from[p])
          }
        }
      }),
      RUNS(300)
    )
  })
})

describe('D696 p. 2 – zmiana kosztu podkategorii „od dziś” w trakcie bloku (przykłady)', () => {
  const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
  const head = (k: number): Costs => ({ head: k, emotions: 0, senses: 0, body: 0 })
  /** Analiza 09:00–09:10 at head 20 (the subcategory's cost), the cost changed „od dziś” to `neu` at `at`; the head at 09:00 + each minute. */
  function headCurve(neu: number, at: string): number[] {
    const plan = [block({ id: 'a', cat: 'analiza', at: '09:00', min: 10, origin: 'user' }), block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })]
    const s = new Scenario({ date: '2026-12-02', plan, wake: '08:00', settings: { transitionBufferMin: 0, categories: { analiza: { costs: head(20) } } } }).checkin('08:00', MID).start('a', '09:00')
    const next = settingsFrom(deepMerge<unknown>(s.settings, { categories: { analiza: { costs: head(neu) } } }), DEFAULT_SETTINGS)
    s.write([{ k: 'day.snapshot', at: s.at(at), dayType: 'zwykly', settings: next, reason: 'today' }], s.at(at))
    s.end('a', '09:10')
    const ctx = s.contextAt(s.at('09:30'))
    const day = computeDay(ctx)
    const e = computeEnergy(ctx, day, { moduleOn: true })
    const k0 = idxOf(day.grid, s.at('09:00'))
    return Array.from(e.series.head.subarray(k0, k0 + 12))
  }

  // en-1 (fixed): a change of the day's settings counted from the minute after its minute (`settingsAtMinute`: `s.at < k`), so its cost reached the strip one
  // minute late, and in the block's last minute never: the block paid the old whole (20), the tile said 10 – „suma kosztów kafelków ≠ spadek na pasie” (D695).
  // The same change as „Koszt bloku” (`block.cost`) is in the state of its own minute (`koszt-calosci.md`: „stan minuty zmiany już ją ma”) – now both
  // (`wholeSettingsAt` – the settings in force at the minute inclusive).
  it('zmiana na 10 o 09:09 (zużyte 18): nadwyżka 8 wraca w minucie zmiany, na końcu bloku 65 − 10 = 55', () => {
    const c = headCurve(10, '09:09')
    expect(c[9]).toBe(55)
    expect(c[10]).toBe(55)
  })

  it('zmiana na 30 o 09:05 (zużyte 10): od minuty zmiany reszta 20 rozkłada się na 5 minut – 4 na minutę', () => {
    const c = headCurve(30, '09:05')
    expect(c.slice(5, 11)).toEqual([55, 51, 47, 43, 39, 35])
  })

  it('ta sama zmiana z „Koszt bloku” (kafelek) – w minucie zmiany i do całości 10', () => {
    const plan = [{ ...block({ id: 'a', cat: 'analiza', at: '09:00', min: 10, origin: 'user' }), costs: head(20) }, block({ id: 'later', cat: 'analiza', at: '21:00', min: 30, fixed: true })]
    const s = new Scenario({ date: '2026-12-02', plan, wake: '08:00', settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).start('a', '09:00')
    s.write([{ k: 'block.cost', block: 'a', at: s.at('09:09'), costs: head(10) }], s.at('09:09')).end('a', '09:10')
    const ctx = s.contextAt(s.at('09:30'))
    const day = computeDay(ctx)
    const e = computeEnergy(ctx, day, { moduleOn: true })
    const k0 = idxOf(day.grid, s.at('09:00'))
    expect(e.series.head[k0 + 9]).toBe(55)
    expect(e.series.head[k0 + 10]).toBe(55)
  })
})

describe('Propozycja regeneracji przy rezerwie (spec „Reakcje aplikacji”: sposób o najniższym koszcie w tej puli, remis – pierwszy z listy)', () => {
  const way = (i: number): fc.Arbitrary<Variant> =>
    fc
      .record({ costs: fc.option(fc.record({ head: cost, emotions: cost, senses: cost, body: cost }), { nil: undefined }), archived: fc.boolean() })
      .map((v) => ({ id: `w${i}`, name: `Sposób ${i}`, ...(v.costs ? { costs: v.costs } : {}), ...(v.archived ? { archived: true } : {}) }))
  const withWays = (ways: Variant[], catCosts: Costs): RulesSettings => {
    const regen = DEFAULT_SETTINGS.categories[REGEN_CATEGORY]!
    return { ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, [REGEN_CATEGORY]: { ...regen, costs: catCosts, variants: ways } } }
  }

  it('sposób o najniższym koszcie w puli (sposób bez kosztu – koszt podkategorii), przy remisie pierwszy z listy; usunięte (archiwum) pominięte; bez sposobów – żaden', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 8 }).chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => way(i)))), costsArb, fc.constantFrom<Pool>(...POOLS), (ways, catCosts, pool) => {
        const got = suggestRegen(withWays(ways as Variant[], catCosts), pool)
        const list = (ways as Variant[]).filter((v) => !v.archived)
        if (!list.length) {
          expect(got).toBeNull()
          return
        }
        const costOf = (v: Variant) => (v.costs ?? catCosts)[pool]
        const min = Math.min(...list.map(costOf))
        expect(got).toBe(list.find((v) => costOf(v) === min)!.id)
      }),
      RUNS(300)
    )
  })

  // en-2 (fixed): an archived way of regeneration („Usunięcie to archiwizacja: pozycja znika z wyboru”, spec „Dane”) was still proposed – the reserve's message,
  // „Wstaw regenerację tutaj” (N3), the variants and the bar's line started a block of a way you removed.
  it('usunięty (zarchiwizowany) sposób nie jest proponowany – „Leżenie, drzemka” usunięte: dla głowy pierwszy z najtańszych pozostałych', () => {
    const regen = DEFAULT_SETTINGS.categories[REGEN_CATEGORY]!
    const ways = regen.variants.map((v) => (v.id === 'drzemka' ? { ...v, archived: true } : v))
    const got = suggestRegen(withWays(ways, regen.costs), 'head')
    expect(got).not.toBe('drzemka')
    expect(got).toBe('cisza')
  })
})

describe('D640 – koszt bloku szablonu od dat', () => {
  const day = fc.integer({ min: 0, max: 3000 }).map((n) => new Date(Date.UTC(2024, 0, 1) + n * 86_400_000).toISOString().slice(0, 10))
  it('dzień przed `until` kroku (i po poprzednim) kosztuje koszt tego kroku, od ostatniego kroku – koszt bloku; łączenie kroków niczego nie zmienia', async () => {
    await fc.assert(
      fc.property(
        fc.option(costsArb, { nil: null }),
        fc.uniqueArray(fc.record({ until: day, costs: fc.option(fc.constantFrom<Costs>({ head: 1, emotions: 0, senses: 0, body: 0 }, { head: 2, emotions: 0, senses: 0, body: 0 }), { nil: null }) }), { selector: (s) => s.until, maxLength: 5 }),
        day,
        (costs, steps: CostStep[], date) => {
          const b = withCostSteps(block({ id: 'x', cat: 'analiza', at: '09:00', min: 60 }), costs, steps)
          const sorted = [...steps].sort((x, y) => (x.until < y.until ? -1 : 1))
          const want = sorted.find((s) => date < s.until)
          expect(templateCostsOn(b, date)).toEqual(want ? want.costs : costs)
        }
      ),
      RUNS(300)
    )
  })
})
