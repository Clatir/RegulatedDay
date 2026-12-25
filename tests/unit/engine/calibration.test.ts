/**
 * The calibration (spec „Kalibracja”, D99, D119, T53): the period from the first closed ritual (14 qualifying days, at
 * most 28 calendar days), the prompt of the review, the samples of time and the evidence of costs of a day, and the
 * proposals – the median multiplier of time with new lengths rounded to 5 min, the costs that would have foreseen the
 * signals.
 */
import { describe, expect, it } from 'vitest'
import { calibrationPeriod, costEvidence, costProposals, inCalibration, lengthSetSince, reviewPrompt, timeProposals, timeSamples, type CalibrationDay, type CostEvidence } from '@shared/engine/calibration'
import type { Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { templateWithDuration } from '@shared/engine/templateCost'
import { templateWithAdded } from '@shared/engine/templatePermanent'
import { durationSteps, planBlock, withTemplateVersion, type PlanBlock, type Template } from '@shared/model/plan'
import { DEFAULT_SETTINGS, type RulesSettings } from '@shared/model/settings'
import { modulesOfDay } from '@shared/engine/sideB'
import { dayEnd } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }

const days = (from: string, n: number, o: Partial<CalibrationDay> = {}): CalibrationDay[] => Array.from({ length: n }, (_, i) => ({ date: addDays(from, i), closed: 'ritual', dayType: 'zwykly', ...o }))

describe('okres kalibracji', () => {
  it('od pierwszego zamkniętego rytuału, 14 dni kwalifikujących się; przed nim – brak okresu', () => {
    expect(calibrationPeriod([...days('2026-11-01', 3, { closed: 'asWritten' })], '2026-11-04')).toBeNull()
    const p = calibrationPeriod([...days('2026-11-01', 2, { closed: 'asWritten' }), ...days('2026-11-03', 20)], '2026-11-25')
    expect(p).toMatchObject({ from: '2026-11-03', done: true, to: '2026-11-16' })
    expect(p!.days).toHaveLength(14)
  })

  it('bez zjazdów stacjonarnych, dni regeneracyjnych, wolnych i dni zamkniętych inaczej niż rytuałem; najwyżej 28 dni', () => {
    const list = [...days('2026-11-02', 28)].map((d, i) => (i % 2 ? { ...d, dayType: i % 4 === 1 ? 'regeneracyjny' : 'wolne' } : i % 3 === 0 ? { ...d, closed: 'asWritten' as const } : d))
    const open = calibrationPeriod(list, '2026-11-20')
    // The first closed ritual (3.11, a regeneration day) starts it, though the day does not qualify.
    expect(open).toMatchObject({ from: '2026-11-03', done: false })
    expect(inCalibration(open)).toBe(true)
    // 28 calendar days passed without 14 qualifying days: over after the 28th (30.11).
    expect(calibrationPeriod(list, '2026-11-30')?.done).toBe(false)
    const over = calibrationPeriod(list, '2026-12-01')
    expect(over).toMatchObject({ done: true, to: '2026-11-30' })
    expect(over!.days.length).toBeLessThan(14)
    expect(inCalibration(over)).toBe(false)
  })

  it('przegląd: dzień po końcu okresu w planie porannym, po trzecim „Nie teraz” w ustawieniach, po przeglądzie – nigdzie', () => {
    const p = calibrationPeriod(days('2026-11-02', 14), '2026-11-16')!
    expect(p.to).toBe('2026-11-15')
    expect(reviewPrompt(p, '2026-11-15', { deferrals: 0, reviewed: false })).toBe('none')
    expect(reviewPrompt(p, '2026-11-16', { deferrals: 2, reviewed: false })).toBe('morning')
    expect(reviewPrompt(p, '2026-11-20', { deferrals: 3, reviewed: false })).toBe('settings')
    expect(reviewPrompt(p, '2026-11-20', { deferrals: 1, reviewed: true })).toBe('none')
    expect(reviewPrompt(calibrationPeriod(days('2026-11-02', 5), '2026-11-08'), '2026-11-08', { deferrals: 0, reviewed: false })).toBe('none')
  })
})

describe('próbki czasu', () => {
  const at = dayEnd(DATE)
  const state = (s: Scenario) => s.stateAt(at, { asWritten: true })

  it('skończony elastyczny blok ze startem i końcem z kliknięcia (albo poprawionym); bez stałych, automatycznych i dopisanych z planu', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), block({ id: 'f', cat: 'inne', at: '10:00', min: 60, fixed: true }), block({ id: 'b', cat: 'analiza', at: '12:00', min: 30 }), block({ id: 'c', cat: 'analiza', at: '14:00', min: 30 })], settings: { transitionBufferMin: 0 } })
    s.ran('a', '08:00', '09:20').ran('f', '10:00', '11:00')
    s.start('b', '12:00').write([{ k: 'block.end', block: 'b', at: s.at('12:40'), done: null, rule: 'idle', autoRule: 'idle' }], s.at('12:50'))
    // „Odbył się o planowanej porze” in the ritual: its times are the plan's – no sample, until both are corrected.
    s.write([{ k: 'block.start', block: 'c', at: s.at('14:00'), bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 30, tag: null, fixed: false }, confirmUntil: null, how: 'plan' }, { k: 'block.end', block: 'c', at: s.at('14:30'), done: true, rule: null }], s.at('22:00'))
    expect(timeSamples({ ...s.contextAt(at), now: at, asWritten: true }, state(s))).toEqual([{ category: 'analiza', plannedMin: 60, realMin: 80 }])
    s.write([{ k: 'block.fix', block: 'c', at: s.at('22:05'), start: s.at('14:05'), end: null }], s.at('22:05'))
    expect(timeSamples({ ...s.contextAt(at), now: at, asWritten: true }, state(s)).map((x) => x.realMin)).toEqual([80])
    s.write([{ k: 'block.fix', block: 'c', at: s.at('22:06'), start: null, end: s.at('14:50') }], s.at('22:06'))
    expect(timeSamples({ ...s.contextAt(at), now: at, asWritten: true }, state(s)).map((x) => x.realMin)).toEqual([80, 45])
  })
})

describe('dowody kosztów', () => {
  const at = dayEnd(DATE)
  function day(v?: number): Scenario {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '10:00', min: 60 })], settings: { transitionBufferMin: 0 }, ...(v != null ? { v } : {}) })
    return s.checkin('08:00', MID).ran('a', '09:00', '10:00').ran('b', '10:00', '11:00')
  }
  const evidence = (s: Scenario, energyOn = true) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), energyOn)

  it('sygnał rozkłada się na kategorie z czasu przed nim (od poprzedniej kotwicy, najwyżej 3 h) według minut', () => {
    const s = day().signal('glasses', '11:00')
    const e = evidence(s)!
    expect(e.minutes).toEqual({ analiza: 60, inne: 60 })
    // D695: each minute a share of its block – a whole block of 60 min is 1.
    expect(e.blocks.analiza).toBeCloseTo(1, 10)
    expect(e.blocks.inne).toBeCloseTo(1, 10)
    expect(e.residual.analiza).toEqual({ head: 0, emotions: 0, senses: -5, body: 0 })
    expect(e.residual.inne).toEqual({ head: 0, emotions: 0, senses: -5, body: 0 })
    // A later anchor counts only the time since the one before (11:00–11:30: no block).
    s.relative('head', -10, '11:30')
    expect(evidence(s)!.residual.analiza!.head).toBe(0)
  })

  it('D695: dzień sprzed kosztu całości (bloki zaczęte regułami < 26, koszt na godzinę) nie jest dowodem – propozycje w jednej jednostce', () => {
    const e = evidence(day(25).signal('glasses', '11:00'))!
    expect(e.minutes).toEqual({})
    expect(e.blocks).toEqual({})
    expect(e.residual).toEqual({})
  })

  it('bez check-inu albo z modułem energii wyłączonym choćby na chwilę – brak dowodów', () => {
    const none = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })], settings: { transitionBufferMin: 0 } }).ran('a', '09:00', '10:00')
    expect(evidence(none)).toBeNull()
    expect(evidence(day(), false)).toBeNull()
    // The module switched off for a while: off „all day” for the evidence (as the measure sees it).
    const off = day().module(false, '12:00').module(true, '12:10')
    expect(modulesOfDay(off.events, { energy: true, projects: true, requests: true }).energy).toBe(false)
  })
})

describe('propozycje przeglądu', () => {
  const template: Template = {
    id: 't',
    name: 'Zwykły',
    dayType: 'zwykly',
    weekdays: [1, 2, 3, 4, 5],
    archived: false,
    versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [planBlock({ id: 'x', categoryId: 'analiza', startMin: 480, durationMin: 60 }), planBlock({ id: 'y', categoryId: 'analiza', startMin: 600, durationMin: 25 }), planBlock({ id: 'z', categoryId: 'analiza', startMin: 700, durationMin: 60, fixed: true })] }]
  }

  it('czas: mediana realny ÷ plan z co najmniej 5 bloków, nowe długości w szablonach do 5 min (bez bloków stałych)', () => {
    const s = (realMin: number) => ({ category: 'analiza', plannedMin: 60, realMin })
    const [p] = timeProposals([s(80), s(85), s(84), s(90), s(60)], [template], '2026-11-20')
    expect(p).toMatchObject({ category: 'analiza', samples: 5, multiplier: 1.4 })
    expect(p!.blocks).toEqual([
      { template: 't', block: 'x', fromMin: 60, toMin: 85 },
      { template: 't', block: 'y', fromMin: 25, toMin: 35 }
    ])
    expect(timeProposals([s(80), s(85), s(84), s(90)], [template], '2026-11-20')).toEqual([])
  })

  it('długość bloku ta sama co „zwykle trwa …”; ustawiona po początku pomiaru („Co poprawić”, „Na stałe w szablonie”) nie wraca (D1129)', () => {
    const s = { category: 'analiza', plannedMin: 60, realMin: 84 }
    const samples = [s, s, s, s, s]
    // 60 × 1.4 = 85 by the multiplier; the hint's 75 – the same change, its number. Of „y” (25 → 35) the hint says something else: the review keeps its own.
    const usual = (_c: string, minutes: number) => (minutes === 60 ? 75 : 60)
    expect(timeProposals(samples, [template], '2026-11-20', { usual })[0]!.blocks.map((b) => [b.block, b.fromMin, b.toMin])).toEqual([['x', 60, 75], ['y', 25, 35]])
    // As planned by the multiplier – no proposal, whatever the hint of the whole subcategory says of a shorter block.
    const same = { ...s, realMin: 60 }
    expect(timeProposals([same, same, same, same, same], [template], '2026-11-20', { usual })[0]!.blocks).toEqual([])
    const set = (blocks: string[], date: string): Template =>
      blocks.reduce((t, blockId) => {
        const r = templateWithDuration(t, { date, blockId, today: date }, 75)
        if (typeof r === 'string') throw new Error(r)
        return r.template
      }, template)
    const left = (t: Template) => timeProposals(samples, [t], '2026-11-20', { since: '2026-11-02' })
    // Accepted for tomorrow: today still has 60 min, the review leaves the block alone all the same.
    expect(left(set(['x'], '2026-11-21'))[0]!.blocks.map((b) => b.block)).toEqual(['y'])
    expect(left(set(['x'], '2026-11-10'))[0]!.blocks.map((b) => b.block)).toEqual(['y'])
    // Set before the measuring began: measured with it – a proposal as any.
    expect(left(set(['x'], '2026-10-20'))[0]!.blocks.map((b) => b.block)).toEqual(['x', 'y'])
    expect(left(set(['x', 'y'], '2026-11-10'))).toEqual([])
  })

  it('długość ustawiona po początku pomiaru: każda droga, także po następnej wersji szablonu; blok dodany od tego czasu i inna zmiana bloku – mierzone jak zwykle (T6887)', () => {
    const since = '2026-11-02'
    const at = (t: Template, from: string, patch: (id: string) => object, more: PlanBlock[] = []) =>
      withTemplateVersion(t, from, (v) => ({ blocks: [...v.blocks.map((b) => ({ ...b, ...patch(b.id) })), ...more] }))
    const only = (id: string, patch: object) => (x: string) => (x === id ? patch : {})
    const set = (t: Template) => ['x', 'y'].filter((id) => lengthSetSince(t, id, since))
    const accepted = templateWithDuration(template, { date: '2026-11-10', blockId: 'x', today: '2026-11-09' }, 75)
    if (typeof accepted === 'string') throw new Error(accepted)
    expect(set(template)).toEqual([])
    expect(set(accepted.template)).toEqual(['x'])
    // A version made later has the block's 75 min and no step of the 60 gone by.
    const later = at(accepted.template, '2026-11-15', only('y', { startMin: 610 }))
    expect(durationSteps(later.versions.at(-1)!.blocks[0]!)).toEqual([])
    expect(set(later)).toEqual(['x'])
    // Changed in „Szablony”: a version of its own, of now or of a day to come.
    expect(set(at(template, '2026-11-12', only('y', { durationMin: 40 })))).toEqual(['y'])
    expect(set(at(template, '2026-11-24', only('y', { durationMin: 40 })))).toEqual(['y'])
    expect(set(at(template, '2026-11-12', only('y', { startMin: 610, note: 'n' })))).toEqual([])
    // Before the measuring began, or on its first day: every length measured is of the new one.
    expect(set(at(template, '2026-10-20', only('x', { durationMin: 75 })))).toEqual([])
    expect(set(at(template, since, only('x', { durationMin: 75 })))).toEqual([])
    // A block put in since: one length on all its days; changed again after that – set.
    const added = at(template, '2026-11-10', () => ({}), [planBlock({ id: 'w', categoryId: 'analiza', startMin: 900, durationMin: 30 })])
    expect(lengthSetSince(added, 'w', since)).toBe(false)
    expect(lengthSetSince(at(added, '2026-11-14', only('w', { durationMin: 45 })), 'w', since)).toBe(true)

    // Put in from a day inside its version (D1119, T6898): „Na stałe w szablonie” – 45 min from 15.11 –, then „Na stałe” 60 min from 20.11.
    const mine = planBlock({ id: 'nowy', categoryId: 'analiza', startMin: 900, durationMin: 45, origin: 'user' })
    const put = templateWithAdded(template, mine, [mine], { date: '2026-11-14', delta: 0, holidays: [] })
    if (typeof put === 'string') throw new Error(put)
    const own = put.template.versions.at(-1)!.blocks.find((b) => b.since === '2026-11-15')!
    expect([put.template.versions.length, own.durationMin]).toEqual([template.versions.length, 45])
    expect(lengthSetSince(put.template, own.id, since)).toBe(false)
    const longer = templateWithDuration(put.template, { date: '2026-11-20', blockId: own.id, today: '2026-11-19' }, 60)
    if (typeof longer === 'string') throw new Error(longer)
    expect(lengthSetSince(longer.template, own.id, since)).toBe(true)
    // Measured from a day it was in the template already, before the change – and from one after it.
    expect(lengthSetSince(longer.template, own.id, '2026-11-16')).toBe(true)
    expect(lengthSetSince(longer.template, own.id, '2026-11-20')).toBe(false)

    // The review: the block left alone; a category approved here stays on its list, with nothing more to change.
    const s = { category: 'analiza', plannedMin: 60, realMin: 84 }
    const both = at(later, '2026-11-16', only('y', { durationMin: 35 }))
    const ask = (approved: boolean) => timeProposals([s, s, s, s, s], [both], '2026-11-20', { since, approved: () => approved })
    expect(ask(false)).toEqual([])
    expect(ask(true).map((p) => [p.category, p.blocks])).toEqual([['analiza', []]])
  })

  it('koszty: z co najmniej 5 dni z kategorią – zmiana kosztu bloku (całości, D695), która przewidziałaby sygnały, w zakresie −100…100 (D568)', () => {
    const day = (residualSenses: number, key = 'analiza'): CostEvidence => ({ minutes: { [key]: 120 }, blocks: { [key]: 2 }, residual: { [key]: { head: 0, emotions: 0, senses: residualSenses, body: 0 } } })
    // 10 blocks of analysis (9 / 3 / 3 – the starting cost of the whole block, D697 p. 3), −10 units of senses the model did not foresee: +1 a block.
    const [p] = costProposals([day(-2), day(-2), day(-2), day(-2), day(-2)], DEFAULT_SETTINGS)
    expect(p).toEqual({ category: 'analiza', variant: null, days: 5, hours: 10, from: { head: 9, emotions: 3, senses: 3, body: 0 }, to: { head: 9, emotions: 3, senses: 4, body: 0 } })
    expect(costProposals([day(-2), day(-2), day(-2), day(-2)], DEFAULT_SETTINGS)).toEqual([])
    // Nothing to change: no proposal; never beyond 100 (D568; was 5).
    expect(costProposals([day(0), day(0), day(0), day(0), day(0)], DEFAULT_SETTINGS)).toEqual([])
    // −300 units over 10 blocks: +30 a block – one review moves a cost by at most 5 (T2440: with ±100 the range no longer keeps it near).
    expect(costProposals([day(-60), day(-60), day(-60), day(-60), day(-60)], DEFAULT_SETTINGS)[0]!.to.senses).toBe(8)
    expect(costProposals([day(-9000), day(-9000), day(-9000), day(-9000), day(-9000)], DEFAULT_SETTINGS)[0]!.to.senses).toBe(8)
    expect(costProposals([day(9000), day(9000), day(9000), day(9000), day(9000)], DEFAULT_SETTINGS)[0]!.to.senses).toBe(-2)
    // A cost near the end of the range: the step stops at 100 / −100 (D568).
    const near = (senses: number): RulesSettings => ({ ...DEFAULT_SETTINGS, categories: { ...DEFAULT_SETTINGS.categories, analiza: { ...DEFAULT_SETTINGS.categories.analiza!, costs: { ...DEFAULT_SETTINGS.categories.analiza!.costs, senses } } } })
    expect(costProposals([day(-9000), day(-9000), day(-9000), day(-9000), day(-9000)], near(98))[0]!.to.senses).toBe(100)
    expect(costProposals([day(9000), day(9000), day(9000), day(9000), day(9000)], near(-97))[0]!.to.senses).toBe(-100)
    // A variant with its own costs: its costs change, not the category's (drzemka −3 / −1 / −2).
    const [v] = costProposals([0, 1, 2, 3, 4].map(() => day(-2, 'regeneracja:drzemka')), DEFAULT_SETTINGS)
    expect(v).toMatchObject({ category: 'regeneracja', variant: 'drzemka', from: { head: -3, emotions: -1, senses: -2, body: -3 }, to: { senses: -1, body: -3 } })
  })
})

describe('dowody kosztów – szczegóły', () => {
  const at = dayEnd(DATE)
  const evidence = (s: Scenario) => costEvidence({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }), true)
  const base = () => new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '13:00', min: 60 })], settings: { transitionBufferMin: 0 } })

  it('dwie kotwice w tej samej minucie dzielą jedno okno – liczą się obie', () => {
    const s = base().checkin('08:00', MID).ran('a', '09:00', '10:00').signal('glasses', '10:00').signal('earplugs', '10:00')
    expect(evidence(s)!.residual.analiza).toEqual({ head: 0, emotions: 0, senses: -20, body: 0 })
  })

  it('kolejny check-in zaczyna okno od nowa: czas przed nim nie dostaje skutku następnego sygnału', () => {
    const s = base().checkin('08:00', MID).ran('a', '09:00', '10:00').checkin('12:00', MID).ran('b', '13:00', '14:00').signal('rocking', '14:00')
    const e = evidence(s)!
    expect(e.residual.analiza).toBeUndefined()
    expect(e.residual.inne).toEqual({ head: -5, emotions: -5, senses: -5, body: 0 })
    // Within 3 h of the signal too: analysis 09:00–10:00, the check-in at 10:30, the signal at 11:00.
    const near = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '10:30', min: 30 })], settings: { transitionBufferMin: 0 } })
    near.checkin('08:00', MID).ran('a', '09:00', '10:00').checkin('10:30', MID).ran('b', '10:30', '11:00').signal('rocking', '11:00')
    expect(evidence(near)!.residual.analiza).toBeUndefined()
  })

  it('EN-1: check-in między kotwicami z tej samej minuty – kotwica po nim nie dzieli okna z kotwicą przed nim', () => {
    // Only the first signal is evidence for 09:00–10:00: the second's window starts at the check-in of the same minute (empty).
    const s = base().checkin('08:00', MID).ran('a', '09:00', '10:00').signal('glasses', '10:00').checkin('10:00', MID).signal('earplugs', '10:00')
    expect(evidence(s)!.residual.analiza).toEqual({ head: 0, emotions: 0, senses: -10, body: 0 })
  })

  it('wspólna minuta należy do przebiegu zaczętego później, także przy wznowionym bloku zaczętym wcześniej', () => {
    // „b” begun first and resumed at 10:30 over „a” (begun at 09:00): 10:30–11:00 is b's.
    const s = base().checkin('08:00', MID)
    s.raw({ k: 'block.start', block: 'b', at: s.at('08:00'), bg: false, planned: { categoryId: 'inne', variantId: null, durationMin: 60, tag: null, fixed: false }, confirmUntil: null, how: 'click' }, '08:00')
    s.pause('b', '08:30').start('a', '09:00').resume('b', '10:30').end('b', '11:00').end('a', '11:00')
    expect(evidence(s)!.minutes).toEqual({ inne: 60, analiza: 90 })
  })

  it('skutek sygnału według ustawień z jego minuty (zmiana „od dziś” później go nie zmienia)', () => {
    const s = base().checkin('08:00', MID).ran('a', '09:00', '10:00').signal('glasses', '10:00')
    const changed = { ...s.settings, signalEffects: { ...s.settings.signalEffects, glassesSenses: 20 } }
    s.raw({ k: 'day.snapshot', at: s.at('15:00'), dayType: 'zwykly', settings: changed, reason: 'today' }, '15:00')
    expect(evidence(s)!.residual.analiza!.senses).toBe(-10)
  })

  it('wspólna minuta należy do bloku zaczętego później; blok z własnymi kosztami i wariant z własnymi kosztami osobno', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'r', cat: 'regeneracja', variant: 'drzemka', at: '09:30', min: 30 }), { ...block({ id: 'o', cat: 'inne', at: '11:00', min: 30 }), costs: { head: 1, emotions: 1, senses: 1, body: 1 } }], settings: { transitionBufferMin: 0 } })
    s.checkin('08:00', MID).start('a', '09:00').start('r', '09:30').end('r', '10:00').end('a', '10:00')
    s.ran('o', '11:00', '11:30')
    expect(evidence(s)!.minutes).toEqual({ analiza: 30, 'regeneracja:drzemka': 30 })
  })
})

describe('próbki czasu – koniec podany przez Ciebie', () => {
  const at = dayEnd(DATE)
  it('koniec automatyczny poprawiony Twoją odpowiedzią („skończył się o …”) daje próbkę; „odbył się o planowanej porze” – nie', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 }), block({ id: 'c', cat: 'analiza', at: '14:00', min: 30 })], settings: { transitionBufferMin: 0 } })
    s.start('a', '08:00').write([{ id: 'auto-end', k: 'block.end', block: 'a', at: s.at('09:40'), done: null, rule: 'idle', autoRule: 'idle' }], s.at('09:40'))
    s.write([{ k: 'undo', at: s.at('21:00'), target: 'auto-end', reason: 'ritual' }, { k: 'block.end', block: 'a', at: s.at('09:10'), done: true, rule: null }], s.at('21:00'))
    s.write([{ k: 'block.start', block: 'c', at: s.at('14:00'), bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 30, tag: null, fixed: false }, confirmUntil: null, how: 'plan' }, { k: 'block.end', block: 'c', at: s.at('14:30'), done: true, rule: null }], s.at('21:05'))
    expect(timeSamples({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }))).toEqual([{ category: 'analiza', plannedMin: 60, realMin: 70 }])
  })

  it('blok niedokończony – bez próbki, także gdy jego czasy podałeś później', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })], settings: { transitionBufferMin: 0 } })
    s.write([{ k: 'block.start', block: 'a', at: s.at('08:00'), bg: false, planned: { categoryId: 'analiza', variantId: null, durationMin: 60, tag: null, fixed: false }, confirmUntil: null, how: 'click' }, { k: 'block.end', block: 'a', at: s.at('09:10'), done: false, rule: null }], s.at('21:00'))
    expect(timeSamples({ ...s.contextAt(at), now: at, asWritten: true }, s.stateAt(at, { asWritten: true }))).toEqual([])
  })
})

describe('D649 przegląd 1, uwaga 5: długość bloku szablonu od daty', () => {
  it('propozycja czasu z długości bloku w dniu przeglądu (45 do 05.12, 60 potem – z 45)', () => {
    const t: Template = { id: 't', name: 'Zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [{ ...planBlock({ id: 'x', categoryId: 'analiza', startMin: 480, durationMin: 60 }), durationFrom: { steps: [{ until: '2026-12-05', durationMin: 45 }], after: 60 } }] }] }
    const s = (realMin: number) => ({ category: 'analiza', plannedMin: 60, realMin })
    const [p] = timeProposals([s(72), s(72), s(72), s(72), s(72)], [t], '2026-11-20')
    expect(p!.blocks).toEqual([{ template: 't', block: 'x', fromMin: 45, toMin: 55 }])
  })
})
