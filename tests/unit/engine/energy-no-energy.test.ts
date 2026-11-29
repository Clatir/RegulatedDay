/**
 * D648: „Nie licz do energii” – a block not begun counts in no energy (the lanes, the strip, the forecast, the warnings) until you begin it. Its own
 * switch (the window of its tile's cost) on any block of the plan, and it wins; else, in the background only, its routine's (a block of a routine
 * in a category of the kind „rutyna”) or its subcategory's (`noEnergyInBackground`). Begun – counted from the facts as any.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { dayContextOf } from '@shared/engine/context'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { columnEnergy } from '@shared/engine/energyTrack'
import { idxOf } from '@shared/engine/grid'
import { horizonDay } from '@shared/engine/week'
import type { Pool } from '@shared/model/categories'
import { REGRADE_FROM_RULES, RULES_VERSION, type Answer } from '@shared/model/events'
import { planBlockFrom, type PlanBlock } from '@shared/model/plan'
import { routineFrom, routinesNoEnergyOf } from '@shared/model/routines'
import { seriesBlockFrom } from '@shared/model/series'
import { settingsFrom } from '@shared/model/settings'
import { Scenario, block, lm } from './dsl'

const DATE = '2026-11-25'
const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const costs = (head: number, emotions: number, senses: number, body: number) => ({ head, emotions, senses, body })
const BACKGROUND = { categories: { rutyny: { startsInBackground: true }, regeneracja: { startsInBackground: true } } }
const own = (id: string, cat: string, at: string, min: number, c: ReturnType<typeof costs>, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), costs: c, ...o })
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[], categories: Record<string, Record<string, unknown>> = {}, date = DATE) =>
  new Scenario({ date, plan, wake: '06:30', settings: { transitionBufferMin: 0, categories: { ...BACKGROUND.categories, ...categories } } }).checkin('06:30', FULL)

/** The energy at `now` (with the drawing's option or without), the routines counted in no energy given as the day's context gives them. */
function energyAt(s: Scenario, now: string, o: { assumePlan?: boolean; routinesNoEnergy?: string[] } = {}) {
  const ctx = s.contextAt(s.at(now), o.routinesNoEnergy ? { routinesNoEnergy: o.routinesNoEnergy } : {})
  const day = computeDay(ctx)
  const e = computeEnergy(ctx, day, { moduleOn: true, assumePlan: o.assumePlan === true })
  return { day, e, head: (hhmm: string) => e.series.head[idxOf(day.grid, s.at(hhmm))] }
}

describe('D648 – „Nie licz do energii” (jeden blok)', () => {
  const a = (o: Partial<PlanBlock> = {}) => own('a', 'inne', '09:00', 60, costs(10, 0, 0, 0), o)

  it('blok z przodu po „teraz”: bez przełącznika 100 − 30 = 70 o 10:00; z nim – 100 (prognoza, rysunek i ostrzeżenia)', () => {
    expect(energyAt(sc([a(), LATER]), '08:00').head('10:00')).toBe(70)
    const off = sc([a({ noEnergy: true }), LATER])
    expect(energyAt(off, '08:00').head('10:00')).toBe(100)
    const drawn = energyAt(off, '08:00', { assumePlan: true })
    expect(drawn.head('10:00')).toBe(100)
    expect(drawn.e.runs!.some((r) => r.id === 'a')).toBe(false)
  })

  it('zaczęty liczy się z faktów jak każdy – przełącznik działa tylko do „Zacznij”', () => {
    // 30 min at 10 an hour (3 points each): 100 − 15.
    const s = sc([a({ noEnergy: true }), LATER]).start('a', '09:00')
    expect(energyAt(s, '09:30').head('09:30')).toBe(85)
  })

  it('blok w tle przed „teraz” (D641, D647): z przełącznikiem nie jest zakładany – głowa 100, nie 86,25', () => {
    const r = (o: Partial<PlanBlock> = {}) => own('r', 'rutyny', '06:35', 55, costs(5, 0, 5, 5), o)
    expect(energyAt(sc([r(), LATER]), '07:35', { assumePlan: true }).head('07:35')).toBe(86.25)
    const off = energyAt(sc([r({ noEnergy: true }), LATER]), '07:35', { assumePlan: true })
    expect(off.head('07:35')).toBe(100)
    expect(off.e.supposed).toBeUndefined()
  })

  it('kolumna dnia przyszłego i kropka miesiąca: blok z przełącznikiem nic nie kosztuje', () => {
    const NEXT = '2026-11-26'
    const s = sc([a({ noEnergy: true }), LATER], {}, NEXT)
    const ctx = s.contextAt(placeAt(DATE, '20:00'))
    const state = computeDay(ctx)
    expect(columnEnergy(ctx, state, 'future', true, true)!.samples.find((x) => x.at === lm('10:00'))!.head).toBe(100)
    expect(columnEnergy(ctx, state, 'future', true)!.samples.find((x) => x.at === lm('10:00'))!.head).toBe(100)
  })
})

describe('D648 – podkategoria i rutyna: „Nie licz do energii, gdy niezaczęta w tle”', () => {
  const g = (o: Partial<PlanBlock> = {}) => own('g', 'regeneracja', '09:00', 60, costs(-10, 0, 0, 0), o)
  const heavy = own('h', 'inne', '09:00', 60, costs(10, 0, 0, 0))

  it('podkategoria z przełącznikiem: jej blok w tle nie liczy się (regeneracja nie podnosi), z przodu – liczy się', () => {
    // h in front costs 30 in the hour, g beside it gives 30 back – the sum 0; g not counted – 70.
    expect(energyAt(sc([heavy, g(), LATER]), '08:00').head('10:00')).toBe(100)
    expect(energyAt(sc([heavy, g(), LATER], { regeneracja: { startsInBackground: true, noEnergyInBackground: true } }), '08:00').head('10:00')).toBe(70)
    // The same subcategory in front (the block's own „z przodu”): counted – the switch is of the background only.
    const front = sc([own('f', 'regeneracja', '09:00', 60, costs(10, 0, 0, 0), { background: false }), LATER], { regeneracja: { startsInBackground: true, noEnergyInBackground: true } })
    expect(energyAt(front, '08:00').head('10:00')).toBe(70)
  })

  it('własny przełącznik wygrywa: „licz” (false) liczy blok mimo podkategorii, „nie licz” (true) – bez niej', () => {
    const cats = { regeneracja: { startsInBackground: true, noEnergyInBackground: true } }
    expect(energyAt(sc([heavy, g({ noEnergy: false }), LATER], cats), '08:00').head('10:00')).toBe(100)
    expect(energyAt(sc([heavy, g({ noEnergy: true }), LATER]), '08:00').head('10:00')).toBe(70)
  })

  it('rutyna z przełącznikiem: jej blok w tle w kategorii rodzaju „rutyna” nie liczy się; z przodu albo w innej kategorii – liczy się', () => {
    const r = (o: Partial<PlanBlock> = {}) => own('r', 'rutyny', '09:00', 60, costs(10, 0, 0, 0), { routine: 'rt', ...o })
    expect(energyAt(sc([r(), LATER]), '08:00').head('10:00')).toBe(70)
    expect(energyAt(sc([r(), LATER]), '08:00', { routinesNoEnergy: ['rt'] }).head('10:00')).toBe(100)
    expect(energyAt(sc([r(), LATER]), '08:00', { routinesNoEnergy: ['inna'] }).head('10:00')).toBe(70)
    expect(energyAt(sc([r({ background: false }), LATER]), '08:00', { routinesNoEnergy: ['rt'] }).head('10:00')).toBe(70)
    expect(energyAt(sc([own('x', 'inne', '09:00', 60, costs(10, 0, 0, 0), { routine: 'rt', background: true }), LATER]), '08:00', { routinesNoEnergy: ['rt'] }).head('10:00')).toBe(70)
    // Its own switch wins over the routine's.
    expect(energyAt(sc([r({ noEnergy: false }), LATER]), '08:00', { routinesNoEnergy: ['rt'] }).head('10:00')).toBe(70)
  })

  it('jedna reguła: pominięty blok w tle, stały czy elastyczny, to od „teraz” czas bez bloku („gra, film”, gdy nic z przodu) – stały nie daje 0', () => {
    const cats = { rutyny: { startsInBackground: true, noEnergyInBackground: true } }
    const tired = (plan: PlanBlock[]) =>
      new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0, categories: { ...BACKGROUND.categories, ...cats } } }).checkin('06:30', { ...FULL, head: [1, 1] })
    const r = (fixed: boolean) => own('r', 'rutyny', '09:00', 120, costs(10, 0, 0, 0), { fixed })
    const fixed = energyAt(tired([r(true), LATER]), '08:00')
    const flexible = energyAt(tired([r(false), LATER]), '08:00')
    // 65 at 09:00, then „gra, film” (−1 an hour on the head: 3 points) – not 0 for the fixed one.
    expect([fixed.head('09:00'), fixed.head('10:00'), fixed.head('11:00')]).toEqual([65, 68, 71])
    // In the block's minutes (after it, what the day's time makes of the gap is its own).
    for (const at of ['09:30', '10:00', '11:00']) expect(flexible.head(at), at).toBe(fixed.head(at))
  })

  it('kafelek „Tygodnia” mówi, czy blok się liczy (przełącznik okienka): podkategoria, własny, zaczęty – bez przełącznika', () => {
    const s = sc([g(), own('b', 'inne', '12:00', 30, costs(1, 0, 0, 0), { noEnergy: true }), LATER], { regeneracja: { startsInBackground: true, noEnergyInBackground: true } })
    const ctx = s.contextAt(s.at('08:00'))
    const day = horizonDay(ctx, 'today')
    const cost = (id: string) => day.blocks.find((b) => b.id === id)!.cost
    expect(cost('g')!.noEnergy).toBe(true)
    expect(cost('b')!.noEnergy).toBe(true)
    expect(cost('later')!.noEnergy).toBe(false)
  })
})

describe('D648 – zapis w plikach (nieznane pola zostają)', () => {
  it('blok dnia, rutyna, podkategoria i blok serii czytają przełącznik; brak – bez pola', () => {
    const base = { id: 'x', categoryId: 'inne', startMin: lm('09:00'), durationMin: 30 }
    expect(planBlockFrom({ ...base, noEnergy: true })!.noEnergy).toBe(true)
    expect(planBlockFrom({ ...base, noEnergy: false })!.noEnergy).toBe(false)
    expect('noEnergy' in planBlockFrom({ ...base, noEnergy: 'tak' })!).toBe(false)
    expect(seriesBlockFrom({ ...base, noEnergy: true })!.noEnergy).toBe(true)
    expect('noEnergy' in seriesBlockFrom(base)!).toBe(false)
    const rt = routineFrom({ id: 'rt', name: 'Poranek', normal: [], worse: [], noEnergy: true })!
    expect(rt.noEnergy).toBe(true)
    expect(routinesNoEnergyOf([rt, routineFrom({ id: 'r2', name: 'Wieczór', normal: [], worse: [] })!])).toEqual(['rt'])
    expect(settingsFrom({ categories: { rutyny: { noEnergyInBackground: true } } }).categories.rutyny!.noEnergyInBackground).toBe(true)
    expect(settingsFrom({ categories: { rutyny: { noEnergyInBackground: false } } }).categories.rutyny!.noEnergyInBackground).toBeUndefined()
    expect(settingsFrom({}).categories.rutyny!.noEnergyInBackground).toBeUndefined()
  })

  it('kontekst dnia (prowadzący i okno – `dayContextOf`) bierze rutyny z przełącznikiem z `PlanInputs.routines`', () => {
    const inputs = { changes: [], templates: [], lectures: [], series: [], routines: [routineFrom({ id: 'rt', name: 'Poranek', normal: [], worse: [], noEnergy: true })!, routineFrom({ id: 'r2', name: 'Wieczór', normal: [], worse: [] })!] }
    const src = { date: DATE, events: [], dayFile: null, nextFile: null }
    const at = new Scenario({ date: DATE, plan: [] }).at('12:00')
    expect(dayContextOf(inputs, src, marketDay, at).routinesNoEnergy).toEqual(['rt'])
    expect('routinesNoEnergy' in dayContextOf({ ...inputs, routines: [] }, src, marketDay, at)).toBe(false)
  })
})

function placeAt(date: string, hhmm: string): number {
  return new Scenario({ date, plan: [] }).at(hhmm)
}

describe('wersja reguł (D647–D654)', () => {
  it('23 – starsza wersja (także wcześniejsza kompilacja 1.38.1 z 22) ustępuje prowadzenia; dni zamrożone regułami przed 22 zostają (D654)', () => {
    expect(RULES_VERSION).toBe(23)
    expect(REGRADE_FROM_RULES).toBe(22)
  })
})
