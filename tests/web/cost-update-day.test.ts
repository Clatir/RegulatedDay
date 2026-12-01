// @vitest-environment jsdom
/**
 * Dzień aktualizacji (przeglądy r1–r3, D695–D697, T3315, T3328): koszt na kafelku = koszt, którym liczy silnik. Każdy blok dnia z prawdziwym
 * zdarzeniem nowej wersji – także zaczęty przez 1.39 – to koszt całości: liczba kafelka bez przeliczania (startowe z migawki 1.39 przez nową tabelę,
 * `wholeSettingsAt`) – kafelek, „Tydzień”, „3 dni”, „Koszt ▸”, „Jak podkategoria”. To samo przy nowej migawce dnia i starym `day.snapshot` w ciągu
 * dnia, i przy migawce 1.39 ze `day.snapshot` 1.40.
 */
import { describe, expect, it } from 'vitest'
import { dayAxis } from '@renderer/features/plan/dayItems'
import { costTitle } from '@renderer/features/plan/TileCost'
import type { DayModel } from '@renderer/store/day'
import { barCostBasis, barCostOf } from '@shared/engine/costChange'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import { timerNow } from '@shared/engine/timer'
import { horizonDay } from '@shared/engine/week'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { rdFrom } from '@shared/model/rd'
import { DEFAULT_SETTINGS, HOURLY_SETTINGS } from '@shared/model/settings'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-12-02'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const names = { rd: rdFrom({}), settings: undefined, routines: [], requests: [] } as unknown as Parameters<typeof dayAxis>[1]
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })

/** „Dziś” at `now`: the tiles of the axis and the engine's series from now on (the forecast). */
function seen(s: Scenario, now: string) {
  const t = s.at(now)
  const ctx = s.contextAt(t)
  const state = computeDay(ctx)
  const energy = computeEnergy(ctx, state, { moduleOn: true })
  const axis = dayAxis({ date: DATE, ctx, state, energy } as unknown as DayModel, { ...names, settings: state.settings } as Parameters<typeof dayAxis>[1], t, DATE)
  const tile = (id: string) => axis.items.find((i) => i.id === id)!.cost!
  // What the engine spends in a pool over a run: the state at its start less the state at its end.
  const spent = (from: string, to: string, pool: Pool = 'head') => Math.round((energy.series[pool][idxOf(state.grid, s.at(from))]! - energy.series[pool][idxOf(state.grid, s.at(to))]!) * 100) / 100
  return { ctx, state, tile, spent }
}

describe('dzień aktualizacji: kafelek = koszt silnika', () => {
  /** The day made by 1.39 (its snapshot an hour), „a” begun by it at 11:30; the first event of 1.40 at 12:00; „n” (nauka) not begun at 13:00. */
  const day = () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '11:30', min: 60 }), block({ id: 'n', cat: 'nauka', at: '13:00', min: 30, fixed: true }), LATER], wake: '06:30', settings: { transitionBufferMin: 0 }, v: 25 })
      .checkin('11:30', MID)
      .start('a', '11:30')
    s.opts.v = 26
    return s.raw({ k: 'water.drink', at: s.at('12:00') }, '12:00')
  }

  it('blok niezaczęty: koszt całości z nowej tabeli (nauka 9 · 0 · 3 · 0, nie 3 · 0 · 1 · 0 z migawki) – tyle schodzi na pasie', () => {
    const v = seen(day(), '12:10')
    expect(v.tile('n').costs).toEqual({ head: 9, emotions: 0, senses: 3, body: 0 })
    expect(v.spent('13:00', '13:30')).toBe(v.tile('n').costs.head)
  })

  it('blok zaczęty przez 1.39: kafelek – koszt całości jak każdy blok dnia (analiza z migawki 1.39 przez `wholeOfHourly` – 9 · 3 · 3 · 0) – tyle schodzi na pasie', () => {
    const v = seen(day(), '12:10')
    expect(v.tile('a').costs).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
    expect(v.tile('a').base).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
    expect(costTitle(v.tile('a'), true)).toMatch(/^Koszt bloku: głowa 9,/)
    expect([v.spent('11:30', '12:30'), v.spent('11:30', '12:30', 'emotions')]).toEqual([9, 3])
  })

  it('T3328 (D695): blok 1.39 30 min z własnym kosztem 3 · 1 · 1 · 0 – liczba z kafelka to koszt całości (bez × 3 × godziny), reset do podkategorii – 9 · 3 · 3 · 0', () => {
    const s = new Scenario({ date: DATE, plan: [{ ...block({ id: 'a', cat: 'analiza', at: '11:30', min: 30, origin: 'user' }), costs: { head: 3, emotions: 1, senses: 1, body: 0 } }, block({ id: 'b', cat: 'analiza', at: '12:00', min: 30, origin: 'user' }), LATER], wake: '06:30', settings: { transitionBufferMin: 0 }, v: 25 })
      .checkin('11:30', MID)
      .start('a', '11:30')
      .end('a', '12:00')
      .start('b', '12:00')
    s.opts.v = 26
    s.raw({ k: 'water.drink', at: s.at('12:05') }, '12:05')
    const v = seen(s, '12:10')
    expect(v.tile('a').costs).toEqual({ head: 3, emotions: 1, senses: 1, body: 0 })
    expect(v.tile('a').base).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
    expect(v.spent('11:30', '12:00')).toBe(3)
    // „b” – begun by 1.39 too, 30 min, its subcategory's: the whole of the new table at once, never × its hours.
    expect(v.tile('b').costs).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
    expect(v.spent('12:00', '12:30')).toBe(9)
  })

  it('migawka dnia 1.39, a w ciągu dnia `day.snapshot` zapisany przez 1.40 – kafelek i silnik z jego ustawień (nowa tabela)', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'n', cat: 'nauka', at: '13:00', min: 30, fixed: true }), LATER], wake: '06:30', settings: { transitionBufferMin: 0 }, v: 25 }).checkin('08:00', MID)
    s.opts.v = 26
    s.raw({ k: 'day.snapshot', at: s.at('09:00'), dayType: 'zwykly', settings: DEFAULT_SETTINGS, reason: 'today', max: null, minRegen: null }, '09:00')
    const v = seen(s, '10:00')
    expect(v.tile('n').costs).toEqual({ head: 9, emotions: 0, senses: 3, body: 0 })
    expect(v.spent('13:00', '13:30')).toBe(9)
  })

  it('„Tydzień” i „3 dni” (`horizonDay`) – te same liczby', () => {
    const s = day()
    const t = s.at('12:10')
    const ctx = s.contextAt(t)
    const h = horizonDay(ctx, 'today', null, { curve: false, costs: true })
    const cost = (id: string) => h.blocks.find((b) => b.id === id)!.cost!
    expect(cost('n').costs).toEqual({ head: 9, emotions: 0, senses: 3, body: 0 })
    expect(cost('a').costs).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
  })

  it('pasek pulpitu („Koszt ▸”) – blok zaczęty przez 1.39: całość równoważna; +1 głowy podnosi tylko głowę', () => {
    const s = day()
    const t = s.at('12:10')
    const ctx = s.contextAt(t)
    const state = computeDay(ctx)
    const bar = barCostOf(ctx, state, timerNow(state), t)!
    expect(bar.block.id).toBe('a')
    expect(bar.costs.costs).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
    // The step the bar writes (`block.cost` from its basis, D585): the head one more.
    const from = barCostBasis(ctx, state, bar.block).now.costs
    s.write([{ k: 'block.cost', block: 'a', at: t, costs: { ...from, head: from.head + 1 } }], t)
    const v = seen(s, '12:11')
    expect([v.spent('11:30', '12:30'), v.spent('11:30', '12:30', 'emotions'), v.spent('11:30', '12:30', 'senses')]).toEqual([10, 3, 3])
  })

  it('nowa migawka dnia, a w ciągu dnia `day.snapshot` zapisany przez 1.39 (koszty na godzinę): kafelek i silnik – koszt całości nowej tabeli', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'n', cat: 'nauka', at: '13:00', min: 30, fixed: true }), LATER], wake: '06:30', settings: { transitionBufferMin: 0 } }).checkin('08:00', MID)
    s.opts.v = 25
    s.raw({ k: 'day.snapshot', at: s.at('09:00'), dayType: 'zwykly', settings: HOURLY_SETTINGS, reason: 'today', max: null, minRegen: null }, '09:00')
    s.opts.v = 26
    const v = seen(s, '10:00')
    expect(v.tile('n').costs).toEqual({ head: 9, emotions: 0, senses: 3, body: 0 })
    expect(v.spent('13:00', '13:30')).toBe(9)
  })
})
