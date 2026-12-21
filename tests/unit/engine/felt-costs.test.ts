/**
 * „Pokaż na skali” – podpowiedź z kalibracji (D734 p. 2, D735 p. 4; T3565–): ile wydarzenie faktycznie męczyło według check-inów. Ta sama matematyka
 * co propozycje kosztów (`costProposals`: reszta kotwic na bloki dowodów, od kosztu w mocy) – bez kroku najwyżej 5 i bez progu 5 dni, z liczbą bloków
 * z check-inem (`CostEvidence.count`), z dni kwalifikujących się z ostatnich 28 (w okresie kalibracji – jego dni). Propozycje przeglądu bez zmian.
 */
import { describe, expect, it } from 'vitest'
import { costEvidence, costProposals, feltCosts, feltDays, FELT_DAYS, type CalibrationDay, type CostEvidence } from '@shared/engine/calibration'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { DEFAULT_SETTINGS, type RulesSettings } from '@shared/model/settings'
import { dayEnd } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
/** A day of evidence: `blocks` whole blocks of `key` (`count` of them with a check-in), the senses' residual. */
const day = (residualSenses: number, key = 'analiza', count = 2): CostEvidence => ({ minutes: { [key]: 120 }, blocks: { [key]: 2 }, count: { [key]: count }, residual: { [key]: { head: 0, emotions: 0, senses: residualSenses, body: 0 } } })
const five = (residual: number, key?: string) => [0, 1, 2, 3, 4].map(() => day(residual, key))

describe('szacunek „faktycznie” (D734 p. 2)', () => {
  it('ta sama matematyka co propozycja, bez kroku 5: −300 jednostek na 10 bloków – +30 (propozycja: +5)', () => {
    expect(feltCosts(five(-60), DEFAULT_SETTINGS)).toEqual({ analiza: { costs: { head: 9, emotions: 3, senses: 33, body: 0 }, blocks: 10 } })
    expect(costProposals(five(-60), DEFAULT_SETTINGS)[0]!.to.senses).toBe(8)
    // −10 units over 10 blocks: +1 – the same as the proposal.
    expect(feltCosts(five(-2), DEFAULT_SETTINGS).analiza!.costs.senses).toBe(costProposals(five(-2), DEFAULT_SETTINGS)[0]!.to.senses)
  })

  it('bez progu dni: jeden dzień – szacunek z liczbą jego bloków (próg 5 bloków stawia znak, nie silnik)', () => {
    expect(feltCosts([day(-4, 'analiza', 3)], DEFAULT_SETTINGS)).toEqual({ analiza: { costs: { head: 9, emotions: 3, senses: 5, body: 0 }, blocks: 3 } })
  })

  it('w zakresie −100…100; bez zmian – też szacunek (równy kosztowi)', () => {
    expect(feltCosts(five(-9000), DEFAULT_SETTINGS).analiza!.costs.senses).toBe(100)
    expect(feltCosts(five(9000), DEFAULT_SETTINGS).analiza!.costs.senses).toBe(-100)
    expect(feltCosts(five(0), DEFAULT_SETTINGS).analiza!.costs).toEqual({ head: 9, emotions: 3, senses: 3, body: 0 })
  })

  it('klucz wariantu z własnym kosztem – jego koszty; klucz bez kosztu w mocy – bez szacunku; dzień bez minut klucza się nie liczy', () => {
    expect(feltCosts(five(-2, 'regeneracja:drzemka'), DEFAULT_SETTINGS)['regeneracja:drzemka']).toEqual({ costs: { head: -3, emotions: -1, senses: -1, body: -3 }, blocks: 10 })
    expect(feltCosts(five(-2, 'sprawy:przy-komputerze'), DEFAULT_SETTINGS)).toEqual({})
    expect(feltCosts(five(-2, 'nieznana'), DEFAULT_SETTINGS)).toEqual({})
    const none: CostEvidence = { minutes: { inne: 0 }, blocks: { inne: 0 }, count: { inne: 0 }, residual: {} }
    expect(feltCosts([none], DEFAULT_SETTINGS)).toEqual({})
  })

  it('dowody starszej postaci (bez `count`) – liczba bloków 0', () => {
    const old: CostEvidence = { minutes: { analiza: 120 }, blocks: { analiza: 2 }, residual: { analiza: { head: 0, emotions: 0, senses: -2, body: 0 } } }
    expect(feltCosts([old], DEFAULT_SETTINGS).analiza!.blocks).toBe(0)
  })
})

describe('T3576: szacunek od kosztów w mocy w dniu dowodu', () => {
  const at = (senses: number) => ({ head: 9, emotions: 3, senses, body: 0 })
  const dated = (residual: number, senses: number): CostEvidence => ({ ...day(residual), costs: { analiza: at(senses) } })
  const changed = (senses: number): RulesSettings => ({ ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, costs: at(senses) } } })

  it('koszt zmieniony na wartość znaku – znak stoi w miejscu (nie ucieka o zmianę)', () => {
    const days = [0, 1, 2, 3, 4].map(() => dated(-60, 3))
    expect(feltCosts(days, DEFAULT_SETTINGS).analiza!.costs.senses).toBe(33)
    expect(feltCosts(days, changed(33)).analiza!.costs.senses).toBe(33)
    // The review's proposals stay against the costs in force now (unchanged rule).
    expect(costProposals(days, changed(33))[0]!.to.senses).toBe(38)
  })

  it('dni z różnymi kosztami – średnia ważona blokami dowodu, minus reszta kotwic; dzień bez kosztów klucza – koszt w mocy teraz', () => {
    // 2 blocks at 3, 2 blocks at 13, no residual: (2·3 + 2·13) / 4 = 8.
    expect(feltCosts([dated(0, 3), dated(0, 13)], DEFAULT_SETTINGS).analiza!.costs.senses).toBe(8)
    expect(feltCosts([day(0), dated(0, 13)], DEFAULT_SETTINGS).analiza!.costs.senses).toBe(8)
  })

  it('dowody dnia niosą koszty swoich kluczy z ustawień dnia', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).ran('a', '09:00', '10:00')
    const at = dayEnd(DATE)
    expect(costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!.felt!.costs).toEqual({ analiza: { head: 9, emotions: 3, senses: 3, body: 0 } })
  })

  const evidenceOf = (s: Scenario) => costEvidence({ ...s.contextAt(dayEnd(DATE)), now: dayEnd(DATE), asWritten: true }, s.stateAt(dayEnd(DATE), { asWritten: true }), true)!

  it('T3605: dzień aktualizacji (migawka godzinowa, zdarzenia kosztu całości) – koszty całego bloku (`wholeSettingsAt`), nie godzinowe', () => {
    const s = new Scenario({ date: DATE, v: 25, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).ran('a', '09:00', '10:00')
    // The update day: its snapshot made by 1.39 (an hour), its events written by the rules of the whole cost while it lasted.
    for (const e of s.events as Array<{ v: number }>) e.v = 28
    expect(s.snapshot.hourly).toBe(true)
    expect(evidenceOf(s).felt!.costs).toEqual({ analiza: { head: 9, emotions: 3, senses: 3, body: 0 } })
  })

  // en-1 (D696 p. 2): a change „od dziś” is a block's whole from its own minute on (`wholeSettingsAt`, as the energy charges it) – was from the minute after (31 / 29).
  it('T3605: zmiana „od dziś” w dniu dowodu – koszty minut odcinka ważone udziałem (30 minut po 9, 30 po 19 – zmiana od swojej minuty, jak energia), nie koszt z końca dnia', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).ran('a', '09:00', '10:00')
    const changed = { ...s.settings, categories: { ...s.settings.categories, analiza: { ...s.settings.categories.analiza!, costs: { head: 19, emotions: 3, senses: 3, body: 0 } } } }
    s.raw({ k: 'day.snapshot', at: s.at('09:30'), dayType: 'zwykly', settings: changed, reason: 'today' }, '09:30')
    expect(evidenceOf(s).felt!.costs!.analiza!.head).toBeCloseTo((30 * 9 + 30 * 19) / 60, 5)
  })
})

describe('propozycje przeglądu bez zmian (przegląd xhigh: ten sam wynik co przed `count`)', () => {
  it('te same dowody z `count` i bez – te same propozycje, z krokiem 5 i progiem 5 dni', () => {
    const without = (e: CostEvidence): CostEvidence => ({ minutes: e.minutes, blocks: e.blocks, residual: e.residual })
    for (const r of [-2, -60, 9000, 0]) expect(costProposals(five(r), DEFAULT_SETTINGS)).toEqual(costProposals(five(r).map(without), DEFAULT_SETTINGS))
    expect(costProposals(five(-2), DEFAULT_SETTINGS)).toEqual([{ category: 'analiza', variant: null, days: 5, hours: 10, from: { head: 9, emotions: 3, senses: 3, body: 0 }, to: { head: 9, emotions: 3, senses: 4, body: 0 } }])
    expect(costProposals(five(-2).slice(0, 4), DEFAULT_SETTINGS)).toEqual([])
  })
})

describe('dowody: liczba bloków z check-inem (`CostEvidence.count`)', () => {
  const at = dayEnd(DATE)
  const evidence = (s: Scenario) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!

  it('każdy blok z minutą po pierwszym check-inie raz pod swoim kluczem; blok sprzed check-inu – nie', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'p', cat: 'analiza', at: '07:00', min: 30 }), block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'a2', cat: 'analiza', at: '10:00', min: 30 }), block({ id: 'b', cat: 'inne', at: '11:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    s.ran('p', '07:00', '07:30').checkin('08:00', MID).ran('a', '09:00', '10:00').ran('a2', '10:00', '10:30').ran('b', '11:00', '12:00')
    const e = evidence(s)
    expect(e.felt!.count).toEqual({ analiza: 2, inne: 1 })
    // The shares as before (D695): a whole block is 1, half of one – a half.
    expect(e.blocks.analiza).toBeCloseTo(2, 10)
    expect(e.felt!.blocks.analiza).toBeCloseTo(2, 10)
    // The review's keying has no count (unchanged).
    expect(e.count).toBeUndefined()
  })

  it('blok z kosztem zmienionym w biegu (własny, potem znów podkategorii) – jeden blok pod kluczem; same minuty własnego kosztu – żaden', () => {
    const change = (s: Scenario, time: string, costs: { head: number; emotions: number; senses: number; body: number } | null) => s.write([{ k: 'block.cost', dom: 'timer', block: 'a', at: s.at(time), costs }], s.at(time))
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    s.checkin('08:00', MID).start('a', '09:00')
    change(s, '09:30', { head: 1, emotions: 1, senses: 1, body: 1 })
    change(s, '09:45', null)
    s.end('a', '10:00')
    expect(evidence(s).felt!.count).toEqual({ analiza: 1 })
    const mine = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    mine.checkin('08:00', MID).start('a', '09:00')
    change(mine, '09:00', { head: 1, emotions: 1, senses: 1, body: 1 })
    mine.end('a', '10:00')
    expect(evidence(mine).felt!.count).toEqual({})
  })
})

describe('T3609: klucz minuty z ustawień tej minuty (szacunek); przegląd na kluczu z ustawień dnia (bez zmian)', () => {
  const at = dayEnd(DATE)
  const evidence = (s: Scenario) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)!

  it('wariant dostaje własny koszt „od dziś” w środku bloku: szacunek – podkategoria do zmiany, wariant po niej; przegląd – cały blok pod wariantem, jak dotąd', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'w', cat: 'sprawy', variant: 'przy-komputerze', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).checkin('08:00', MID).ran('w', '09:00', '10:00')
    const own = { head: 5, emotions: 5, senses: 5, body: 5 }
    const changed = { ...s.settings, categories: { ...s.settings.categories, sprawy: { ...s.settings.categories.sprawy!, variants: s.settings.categories.sprawy!.variants.map((v) => (v.id === 'przy-komputerze' ? { ...v, costs: own } : v)) } } }
    s.raw({ k: 'day.snapshot', at: s.at('09:30'), dayType: 'zwykly', settings: changed, reason: 'today' }, '09:30').signal('glasses', '10:00')
    const e = evidence(s)
    // en-1: the minute of the change is the variant's (its cost from that minute on, as the energy).
    expect(e.felt!.minutes).toEqual({ sprawy: 30, 'sprawy:przy-komputerze': 30 })
    expect(e.felt!.count).toEqual({ sprawy: 1, 'sprawy:przy-komputerze': 1 })
    expect(e.felt!.costs).toEqual({ sprawy: { head: 3, emotions: 3, senses: 3, body: 3 }, 'sprawy:przy-komputerze': own })
    // The review's keying unchanged: the stretch's key from the day's settings.
    expect(e.minutes).toEqual({ 'sprawy:przy-komputerze': 60 })
    expect(Object.keys(e.residual)).toEqual(['sprawy:przy-komputerze'])
    expect(Object.keys(e.felt!.residual).sort()).toEqual(['sprawy', 'sprawy:przy-komputerze'])
  })
})

describe('dni podpowiedzi (T3566)', () => {
  const days = (from: string, n: number, o: Partial<CalibrationDay> = {}): CalibrationDay[] => Array.from({ length: n }, (_, i) => ({ date: addDays(from, i), closed: 'ritual', dayType: 'zwykly', ...o }))

  it(`dni kwalifikujące się z ostatnich ${FELT_DAYS} (z dziś), po dacie; bez rytuału, wolne, regeneracyjne i zjazdy stacjonarne – nie`, () => {
    const list = [...days('2026-10-01', 40), { date: '2026-11-12', closed: 'asWritten' as const, dayType: 'zwykly' }, { date: '2026-11-13', closed: 'ritual' as const, dayType: 'wolne' }, { date: '2026-11-14', closed: 'ritual' as const, dayType: 'regeneracyjny' }]
    const today = '2026-11-14'
    // 18.10–9.11 (23 days): the 28 days are 18.10–14.11; 12.11 closed otherwise, 13.11 free, 14.11 a regeneration day.
    expect(feltDays(list, today)).toEqual(days(addDays(today, -FELT_DAYS + 1), 23).map((d) => d.date))
    expect(feltDays(list, today)[0]).toBe('2026-10-18')
  })

  it('w okresie kalibracji to dokładnie jego dni (dni przed pierwszym rytuałem nie są zamknięte rytuałem)', () => {
    const list = [...days('2026-11-01', 3, { closed: 'asWritten' }), ...days('2026-11-04', 6)]
    expect(feltDays(list, '2026-11-09')).toEqual(days('2026-11-04', 6).map((d) => d.date))
  })
})
