/**
 * „Najtańsza zamiana” (N22, D598, T2621–T2623): when the day's forecast of energy reaches the reserve, one proposal – two
 * flexible blocks of one gap between fixed blocks change places – the swap that raises the lowest energy of the day most, by
 * `ENERGY_ORDER_GAIN` at least, judged by counting the day and its energy again under the rules of „Ułóż pod energię”.
 */
import { describe, expect, it, vi } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy, shownOf } from '@shared/engine/energy'
import { ENERGY_ORDER_BELOW, ENERGY_ORDER_GAIN, SWAP_COUNTS, cheapestSwap, energyOrderVariant, lowestEnergy, reserveWarned } from '@shared/engine/energyOrder'
import { planWith, type VariantChange } from '@shared/engine/variants'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { block, hourlyToWhole, lm, Scenario } from './dsl'

// A pass-through spy: how many times the search counts the day again.
vi.mock('@shared/engine/day', async (orig) => {
  const m = await orig<typeof import('@shared/engine/day')>()
  return { ...m, computeDay: vi.fn(m.computeDay) }
})

const DATE = '2026-10-28'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }

/**
 * The day (the reserve 20, no buffer) woken at `wake`, with a check-in (every pool 100) half an hour later, counted at `now`
 * (by default 07:30 of a day woken at 06:30), and its cheapest swap.
 */
function day(plan: PlanBlock[], o: { wake?: string; checkin?: string | false; now?: string; events?: (s: Scenario) => void; moduleOn?: boolean } = {}) {
  const wake = o.wake ?? '06:30'
  // D695: each block with its own cost of the whole block spending what its cost an hour spent over its length (`hourlyToWhole`).
  const s = new Scenario({ date: DATE, plan: plan.map(hourlyToWhole), wake, settings: { transitionBufferMin: 0, reserve: 20 } }).observe(wake, null)
  if (o.checkin !== false) s.checkin(o.checkin ?? '07:00', FULL)
  o.events?.(s)
  const ctx = s.contextAt(s.at(o.now ?? '07:30'))
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: o.moduleOn ?? true })
  return { s, ctx, state, energy, swap: cheapestSwap(ctx, state, energy) }
}
type Day = ReturnType<typeof day>

/** The lowest energy of the day (units) with `changes` laid on, counted again. */
function lowestWith(d: Day, changes: readonly VariantChange[]): number {
  const ctx = { ...d.ctx, plan: planWith(d.ctx, changes) }
  return lowestEnergy(computeEnergy(ctx, computeDay(ctx)))!
}
const starts = (...xs: Array<[string, string]>): VariantChange[] => xs.map(([b, t]) => ({ k: 'start', block: b, startMin: lm(t) }))
const placeOf = (d: Day, id: string) => {
  const p = d.state.forecast.find((x) => x.block.id === id)!
  return [p.from, p.to]
}
const placeWith = (d: Day, id: string) => {
  const p = computeDay({ ...d.ctx, plan: planWith(d.ctx, d.swap!.changes) }).forecast.find((x) => x.block.id === id)!
  return [p.from, p.to]
}

/**
 * Before a long fixed class (12:00–22:00): a nap 08:00 – on a full head it gives nothing –, „Inne” 09:00 and „Analiza” 2 h
 * right before the class, where the head goes down to the reserve: the dear block at the dip.
 */
const dipDay = (classMin = 600) => [
  block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '08:00', min: 60 }),
  block({ id: 'c', cat: 'inne', at: '09:00', min: 60 }),
  block({ id: 'e', cat: 'analiza', at: '10:00', min: 120 }),
  block({ id: 'w', cat: 'zajecia-zdalne', at: '12:00', min: classMin, fixed: true })
]

describe('„Najtańsza zamiana” (N22)', () => {
  it('D648: blok „Nie licz do energii” nie wchodzi do zamiany – „Inne”, które się nie liczy, nie zamienia się z Analizą przy dołku', () => {
    // „Inne” not counted 08:00, a nap 09:00, „Analiza” 2 h before the class: the swap „Inne” ↔ „Analiza” would raise the dip, but its block is left out.
    const d = day([
      { ...block({ id: 'c', cat: 'inne', at: '08:00', min: 60 }), noEnergy: true },
      block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '09:00', min: 60 }),
      // „Analiza” 4 an hour (D695: no switch into it any more, D696 p. 6 – the dear block needs 2 more to reach the reserve).
      { ...block({ id: 'e', cat: 'analiza', at: '10:00', min: 120 }), costs: { head: 4, emotions: 1, senses: 1, body: 0 } },
      block({ id: 'w', cat: 'zajecia-zdalne', at: '12:00', min: 600, fixed: true })
    ])
    expect(reserveWarned(d.energy)).toBe(true)
    expect([d.swap?.a, d.swap?.b]).not.toContain('c')
  })

  it('drogi blok przy dołku: drzemka ↔ Analiza – najniższa energia dnia 19 → 28 (poprawa ≥ progu; D695 – bez przełączeń)', () => {
    const d = day(dipDay())
    expect(reserveWarned(d.energy)).toBe(true)
    expect(d.energy.warnings).toEqual(['prognoza energii na poziomie rezerwy'])
    expect(d.swap).toEqual({
      a: 'r',
      b: 'e',
      before: 19,
      after: 28,
      // Laid out as „Ułóż” lays an order (T610): „Analiza” takes the first place, „Inne” between them follows its 2 h, the nap
      // comes right before the class.
      changes: starts(['e', '08:00'], ['c', '10:00'], ['r', '11:00'])
    })
    expect(d.swap!.after - d.swap!.before).toBeGreaterThanOrEqual(ENERGY_ORDER_GAIN)
    expect(d.swap!.before).toBe(shownOf(lowestEnergy(d.energy)!))
    // Judged by counting the day and its energy again (D340): what it says is what the day then shows.
    expect(shownOf(lowestWith(d, d.swap!.changes))).toBe(28)
    expect(placeWith(d, 'w')).toEqual(placeOf(d, 'w'))
  })

  it('bez ostrzeżenia o rezerwie – bez zamiany, choć „Ułóż pod energię” (poniżej 60) ma wariant', () => {
    // The class to 17:00: the lowest energy 49 – under 60, above the reserve.
    const d = day(dipDay(300))
    expect(shownOf(lowestEnergy(d.energy)!)).toBe(49)
    expect(shownOf(lowestEnergy(d.energy)!)).toBeLessThan(ENERGY_ORDER_BELOW)
    expect(reserveWarned(d.energy)).toBe(false)
    expect(d.energy.warnings).toEqual([])
    expect(energyOrderVariant(d.ctx, d.state, d.energy, (b) => b.id)).not.toBeNull()
    expect(d.swap).toBeNull()
  })

  it('dzień bez poprawy – nic: same bloki pracy przed stałym (zamiana nie zmienia sumy kosztów)', () => {
    const d = day([
      block({ id: 'c', cat: 'inne', at: '08:00', min: 60 }),
      block({ id: 'e', cat: 'analiza', at: '09:00', min: 60 }),
      block({ id: 'w', cat: 'zajecia-zdalne', at: '10:00', min: 720, fixed: true })
    ])
    expect(reserveWarned(d.energy)).toBe(true)
    expect(d.swap).toBeNull()
  })

  it(`poprawa mniejsza niż próg (${ENERGY_ORDER_GAIN}) – nic: najlepsze zamiany dają 10 → 13`, () => {
    // „Inne” (2 of the head an hour), the nap, „Analiza” before a fixed „Analiza” of 9 h: the nap after „Inne” loses 3 of its 9 at 100 –
    // „Analiza” before it (either swap) saves those 3 only (D695: no switch any more – the gain is only what the top cut wastes).
    const d = day([
      { ...block({ id: 'c', cat: 'inne', at: '08:00', min: 60 }), costs: { head: 2, emotions: 1, senses: 1, body: 1 } },
      block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '09:00', min: 60 }),
      block({ id: 'e', cat: 'analiza', at: '10:00', min: 60 }),
      block({ id: 'w', cat: 'analiza', at: '11:00', min: 540, fixed: true })
    ])
    expect(reserveWarned(d.energy)).toBe(true)
    expect(shownOf(lowestEnergy(d.energy)!)).toBe(10)
    expect(shownOf(lowestWith(d, starts(['e', '08:00'], ['c', '10:00'])))).toBe(13)
    expect(shownOf(lowestWith(d, starts(['e', '09:00'], ['r', '10:00'])))).toBe(13)
    expect(d.swap).toBeNull()
  })

  it('stałe i zaczęte nie biorą udziału – zostają na miejscu', () => {
    // „s” (begun at 07:30) is „Analiza” without costs.
    const plan = [{ ...block({ id: 's', cat: 'analiza', at: '07:30', min: 30 }), costs: { head: 0, emotions: 0, senses: 0, body: 0 } }, ...dipDay()]
    const d = day(plan, { now: '07:40', events: (s) => s.start('s', '07:30') })
    expect(d.swap).toMatchObject({ a: 'r', b: 'e', before: 19, after: 28 })
    expect(d.swap!.changes.map((c) => (c as { block: string }).block)).not.toContain('s')
    for (const id of ['s', 'w']) expect(placeWith(d, id)).toEqual(placeOf(d, id))
  })

  it('zakotwiczone nie biorą udziału (T611): „Analiza” zakotwiczona do „Inne” – obie stoją, sama drzemka nie ma pary', () => {
    const d = day(dipDay().map((b) => (b.id === 'e' ? { ...b, startMin: null, anchor: 'c' } : b)))
    expect(reserveWarned(d.energy)).toBe(true)
    expect(d.swap).toBeNull()
  })

  it('tylko w jednej przerwie między stałymi: bloki z różnych przerw nie są parowane', () => {
    // A fixed class 10:00–11:00 splits the morning: the nap and „Inne” before it, „Inne” and „Analiza” after it. (D695, D696 p. 6: „Inne” first
    // 2 of the head an hour, „Analiza” 4 – without the switches the day reaches the reserve and the nap behind „Inne” saves 6 – the gain of before.)
    const d = day([
      block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '08:00', min: 60 }),
      { ...block({ id: 'c', cat: 'inne', at: '09:00', min: 60 }), costs: { head: 2, emotions: 1, senses: 1, body: 1 } },
      block({ id: 'w1', cat: 'zajecia-zdalne', at: '10:00', min: 60, fixed: true }),
      block({ id: 'x', cat: 'inne', at: '11:00', min: 60 }),
      { ...block({ id: 'e', cat: 'analiza', at: '12:00', min: 120 }), costs: { head: 4, emotions: 1, senses: 1, body: 0 } },
      block({ id: 'w', cat: 'zajecia-zdalne', at: '14:00', min: 480, fixed: true })
    ])
    expect(d.swap).toEqual({ a: 'r', b: 'c', before: 13, after: 19, changes: starts(['c', '08:00'], ['r', '09:00']) })
    for (const id of ['w1', 'x', 'e', 'w']) expect(placeWith(d, id)).toEqual(placeOf(d, id))
  })

  it('remis – deterministycznie: wcześniejszy pierwszy blok („Inne” ↔ „Analiza”, nie drzemka ↔ „Analiza”); ten sam dzień – ta sama zamiana', () => {
    // From 05:00: „Inne” 06:00, a nap 07:00, „Analiza” 08:00, the class 09:00–21:00. „Analiza” before the nap either way:
    // both swaps give the same lowest energy (to the unit) – the one of the earlier first block wins.
    const d = day(
      [
        block({ id: 'c', cat: 'inne', at: '06:00', min: 60 }),
        block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '07:00', min: 60 }),
        block({ id: 'e', cat: 'analiza', at: '08:00', min: 60 }),
        block({ id: 'w', cat: 'zajecia-zdalne', at: '09:00', min: 720, fixed: true })
      ],
      { wake: '05:00', checkin: '05:30', now: '05:45' }
    )
    const ce = starts(['e', '06:00'], ['c', '08:00'])
    const re = starts(['e', '07:00'], ['r', '08:00'])
    expect(lowestWith(d, ce)).toBe(lowestWith(d, re))
    expect(d.swap).toEqual({ a: 'c', b: 'e', before: 19, after: 25, changes: ce })
    expect(cheapestSwap(d.ctx, d.state, d.energy)).toEqual(d.swap)
  })

  it('T2629: remis na ekranie – wcześniejszy drugi blok (D695: koszty całości dają liczby całe, remis na ekranie to remis dokładny)', () => {
    // From 05:00: a quiet rest 06:00 (9 of the head lost at 100), „Inne” 45 min and „Analiza” 1,5 h – each dearer than the rest gives –, the
    // class 09:15–20:45. Both swaps of the rest save all of it: 20 → 29 either way – the earlier second block wins.
    const d = day(
      [
        { ...block({ id: 'p', cat: 'regeneracja', variant: 'cisza', at: '06:00', min: 60 }), costs: { head: -3, emotions: -2, senses: -3, body: -1 } },
        { ...block({ id: 'q', cat: 'inne', at: '07:00', min: 45 }), costs: { head: 12, emotions: 1, senses: 1, body: 1 } },
        { ...block({ id: 's', cat: 'analiza', at: '07:45', min: 90 }), costs: { head: 4, emotions: 1, senses: 1, body: 0 } },
        { ...block({ id: 'w', cat: 'zajecia-zdalne', at: '09:15', min: 690, fixed: true }), costs: { head: 1, emotions: 0, senses: 0, body: 0 } }
      ],
      { wake: '05:00', checkin: '05:30', now: '05:45' }
    )
    const pq = starts(['q', '06:00'], ['p', '06:45'])
    const ps = starts(['s', '06:00'], ['q', '07:30'], ['p', '08:15'])
    expect(shownOf(lowestWith(d, ps))).toBe(shownOf(lowestWith(d, pq)))
    expect(d.swap).toEqual({ a: 'p', b: 'q', before: 20, after: 29, changes: pq })
  })

  it(`dzień liczony ponownie najwyżej SWAP_COUNTS (${SWAP_COUNTS}) razy`, () => {
    const d = day(dipDay())
    const counted = vi.mocked(computeDay)
    counted.mockClear()
    expect(cheapestSwap(d.ctx, d.state, d.energy)).toEqual(d.swap)
    expect(counted.mock.calls.length).toBeLessThanOrEqual(SWAP_COUNTS)
    counted.mockClear()
    cheapestSwap(d.ctx, d.state, d.energy, { counts: 1 })
    expect(counted).toHaveBeenCalledTimes(1)
  })

  it('dzień miniony – nic', () => {
    const d = day(dipDay(), { now: '05:00+1' })
    expect(d.state.now).toBeGreaterThanOrEqual(d.state.grid.length)
    expect(d.swap).toBeNull()
  })

  it('dzień przyszły – liczony przed swoją pierwszą minutą, z check-inem o 04:00 (jak przyjęty, T903) – też ma zamianę', () => {
    // Counted the day before: every block is from „now” (the day's first minute).
    const s = new Scenario({ date: DATE, plan: dipDay().map(hourlyToWhole), wake: '06:30', settings: { transitionBufferMin: 0, reserve: 20 } }).checkin('04:00', FULL)
    const ctx = { ...s.contextAt(s.at('04:00') - 86_400_000), events: s.contextAt(s.at('04:00')).events }
    const state = computeDay(ctx)
    expect(state.now).toBe(0)
    const energy = computeEnergy(ctx, state)
    expect(reserveWarned(energy)).toBe(true)
    expect(cheapestSwap(ctx, state, energy)).toMatchObject({ a: 'r', b: 'e' })
  })

  it('bez check-inu (energia nieznana) i z wyłączonym modułem energii – nic', () => {
    expect(day(dipDay(), { checkin: false }).swap).toBeNull()
    expect(day(dipDay(), { moduleOn: false }).swap).toBeNull()
    expect(cheapestSwap(day(dipDay()).ctx, day(dipDay()).state, null)).toBeNull()
  })
})
