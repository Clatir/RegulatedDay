/**
 * The default answer „jak zwykle” (1.53.0: D928, D929, D932–D934; T5141–T5146): the answer of the day as the log has it – given by a click
 * or written by „Zamknij dzień” for the question left untouched (`byDefault`), an undone one is none; what a block without its own rating shows
 * and counts (its category's answer of before 1.52, else the day's, else as usual); the close writing the default (and its „Cofnij” taking it
 * back); the minutes of each category's answer given by a click and by the default – the statistics show both, the calibration weighs a day
 * only the default gave by half; the line still read by 1.52 as a plain answer of the day.
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_FELT_WEIGHT, feltCountsOf } from '@shared/engine/calibration'
import { lastEventsOf } from '@shared/engine/freeze'
import { blockFeltDefault, byDefaultOnly, categoryFelts, categoryFeltsOf, dayAnswer, dayFelt, DEFAULT_FELT, feltCategoryOf, feltDefault, feltItems, feltShownDefault, noDayDefault, ownFelts } from '@shared/engine/felt'
import { feltRated } from '@shared/engine/feltAsk'
import { closeEvents, closeFeltDraft, closeUndoEvents, ritualView } from '@shared/engine/ritual'
import { dayStats, statsOf, type DayStats } from '@shared/engine/stats'
import { compareEvents, FELT_COSTS, parseEvent, type FeltCost } from '@shared/model/events'
import { dayEnd } from '@shared/time/day'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'

function day(): Scenario {
  const plan = [
    block({ id: 'a', cat: 'analiza', at: '08:00', min: 120 }),
    block({ id: 'b', cat: 'analiza', at: '11:00', min: 120 }),
    block({ id: 'c', cat: 'inne', at: '14:00', min: 60 })
  ]
  return new Scenario({ date: DATE, plan }).using('07:00', '23:59')
}

const rate = (s: Scenario, ids: string[], feel: FeltCost | null, at = '20:00', src = 'ritual') => s.raw({ k: 'block.felt', dom: 'energy', at: s.at(at), ids, feel, src }, at)
const rateDay = (s: Scenario, feel: FeltCost | null, at = '20:00', computer?: string) => s.raw({ k: 'day.felt', dom: 'energy', at: s.at(at), feel }, at, computer)
/** „Zamknij dzień” of the ritual with the question untouched: the default „jak zwykle” and the close, one write (`closeEvents`). */
const closeDefault = (s: Scenario, at = '21:00') => s.raw({ k: 'day.felt', dom: 'energy', at: s.at(at), feel: 'usual', byDefault: true }, at).raw({ k: 'ritual.close', at: s.at(at), how: 'ritual', felt: true }, at)
const close = (s: Scenario, how: 'ritual' | 'asWritten', at = '21:00') => s.raw({ k: 'ritual.close', at: s.at(at), how }, at)
const old = (s: Scenario, category: string, feel: FeltCost, at = '20:00') => s.raw({ k: 'cost.felt', dom: 'energy', at: s.at(at), category, feel }, at)
const lastId = (s: Scenario) => s.events.at(-1)!.id
const undo = (s: Scenario, target: string, at = '21:30') => s.raw({ k: 'undo', at: s.at(at), target, reason: 'close' }, at)
const of = (s: Scenario, at = '22:00') => {
  const t = s.at(at)
  return { ctx: s.contextAt(t), state: s.stateAt(t), t }
}

describe('odpowiedź dnia z logu (D909, D929)', () => {
  it('kliknięta albo zapisana domyślnie przy zamknięciu; zdjęta (null) – żadna', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    expect(dayAnswer(s.events)).toBeNull()
    rateDay(s, 'heavier', '20:00')
    expect(dayAnswer(s.events)).toEqual({ feel: 'heavier', byDefault: false })
    rateDay(s, null, '20:01')
    expect(dayAnswer(s.events)).toBeNull()
    closeDefault(s, '21:00')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    expect(dayFelt(s.events)).toBe('usual')
  })

  it('cofnięta („Cofnij” zamknięcia) się nie liczy – wraca odpowiedź sprzed niej; cofnięcie cofnięcia – znowu jest', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    closeDefault(s, '21:00')
    const [felt, shut] = s.events.slice(-2).map((e) => e.id)
    undo(s, felt!, '21:30')
    undo(s, shut!, '21:30')
    expect(dayAnswer(s.events)).toBeNull()
    expect(categoryFelts(of(s).ctx, of(s).state)).toEqual({})
    for (const u of s.events.slice(-2).map((e) => e.id)) s.raw({ k: 'undo', at: s.at('21:40'), target: u, reason: 'user' }, '21:40')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
  })

  it('domyślna z zamknięcia nigdy nie zastępuje klikniętej – także kliknięcia stojącego w logu przed nią (zapis w toku, drugi komputer)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const t = s.at('21:00')
    s.write(closeEvents(of(s).state, 'ritual', t, of(s).ctx), t)
    // „ciężej” clicked on the other computer while the close went: written later, its logical clock lower – before the default in the log's order.
    rateDay(s, 'heavier', '20:59', 'pcb')
    const felts = s.events.filter((e) => e.k === 'day.felt')
    expect(felts.map((e) => [e.c, (e as { feel?: unknown }).feel])).toEqual([
      ['pca', 'usual'],
      ['pcb', 'heavier']
    ])
    expect(felts[1]!.l).toBeLessThan(felts[0]!.l)
    expect(dayAnswer(s.events)).toEqual({ feel: 'heavier', byDefault: false })
    expect(categoryFeltsOf(of(s, '22:00').ctx, of(s, '22:00').state).minutes).toEqual({ analiza: { clicked: 60, byDefault: 0 } })
  })

  it('po zamknięciu z domyślną (pytanie bez odpowiedzi) zdjęta później odpowiedź dnia – znowu domyślne „jak zwykle” (jak pokazuje karta)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const t = s.at('21:00')
    s.write(closeEvents(of(s).state, 'ritual', t, of(s).ctx), t)
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    rateDay(s, 'heavier', '21:05')
    expect(dayAnswer(s.events)).toEqual({ feel: 'heavier', byDefault: false })
    rateDay(s, null, '21:10')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    expect(dayFelt(s.events)).toBe('usual')
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBeNull()
    expect(categoryFeltsOf(of(s).ctx, of(s).state).minutes).toEqual({ analiza: { clicked: 0, byDefault: 60 } })
    // Clicked again – that one.
    rateDay(s, 'lighter', '21:20')
    expect(dayAnswer(s.events)).toEqual({ feel: 'lighter', byDefault: false })
  })

  it('T5160: zamknięcie rytuałem z modułem energii przy klikniętej odpowiedzi, zdjętej później – domyślne „jak zwykle” (znacznik zamknięcia, bez nowej linii)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rateDay(s, 'heavier', '20:00')
    const t = s.at('21:00')
    const written = closeEvents(of(s).state, 'ritual', t, of(s).ctx)
    // Answered by a click: the close writes no default line – only its marker.
    expect(written.map((e) => e.k)).not.toContain('day.felt')
    s.write(written, t)
    expect(dayAnswer(s.events)).toEqual({ feel: 'heavier', byDefault: false })
    rateDay(s, null, '21:10')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBeNull()
    expect(categoryFeltsOf(of(s).ctx, of(s).state).minutes).toEqual({ analiza: { clicked: 0, byDefault: 60 } })
  })

  it('T5160: zamknięcie cofnięte – bez domyślnej, choćby linia domyślna została w logu (liczy się znacznik niecofniętego zamknięcia)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    closeDefault(s, '21:00')
    expect(dayAnswer(s.events)).toEqual({ feel: 'usual', byDefault: true })
    undo(s, s.events.at(-1)!.id, '21:30')
    expect(dayAnswer(s.events)).toBeNull()
    expect(categoryFelts(of(s).ctx, of(s).state)).toEqual({})
  })

  it('T5154: dzień z 1.52 (odpowiedź zdjęta, potem „Zamknij dzień” bez domyślnej) i zamknięcie bez modułu energii – bez zmian, bez odpowiedzi', () => {
    const v152 = day()
    v152.ran('a', '08:00', '09:00')
    rateDay(v152, 'heavier', '20:00')
    rateDay(v152, null, '20:01')
    close(v152, 'ritual')
    expect(dayAnswer(v152.events)).toBeNull()
    expect(categoryFelts(of(v152).ctx, of(v152).state)).toEqual({})
    const off = day()
    off.ran('a', '08:00', '09:00')
    rateDay(off, 'lighter', '20:00')
    rateDay(off, null, '20:01')
    // The energy module off at the close: no events of the day's question (`closeEvents` without `felt`).
    const t = off.at('21:00')
    off.write(closeEvents(of(off).state, 'ritual', t), t)
    expect(dayAnswer(off.events)).toBeNull()
  })

  it('dni bez pytania dnia w logu (sprzed 1.52), zamknięcia rano i dni niezamknięte – bez domyślnej (D929)', () => {
    const old = day()
    old.ran('a', '08:00', '09:00')
    close(old, 'ritual')
    expect(dayAnswer(old.events)).toBeNull()
    expect(categoryFelts(of(old).ctx, of(old).state)).toEqual({})
    const morning = day()
    morning.ran('a', '08:00', '09:00')
    rateDay(morning, 'heavier', '20:00')
    rateDay(morning, null, '20:01')
    close(morning, 'asWritten')
    expect(dayAnswer(morning.events)).toBeNull()
    const open = day()
    open.ran('a', '08:00', '09:00')
    rateDay(open, 'heavier', '20:00')
    rateDay(open, null, '20:01')
    expect(dayAnswer(open.events)).toBeNull()
  })

  it('ocena bloku cofnięta – jak nigdy niezapisana (ta sama reguła co fakty)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rate(s, ['a'], 'lighter', '20:00')
    rate(s, ['a'], 'heavier', '20:01')
    undo(s, lastId(s), '20:02')
    expect(ownFelts(s.events).get('a')).toMatchObject({ feel: 'lighter' })
  })
})

describe('kategoria oceny bloku – jedna reguła (T5151)', () => {
  it('start bez kategorii w planned: kategoria z planu – dla paska i panelu (feltRated), listy rytuału (feltItems) i domyślnej bloku', () => {
    const s = day()
    s.raw({ k: 'block.start', block: 'a', at: s.at('08:00'), bg: false, planned: { variantId: null, durationMin: 120, fixed: false }, confirmUntil: null, how: 'click' }, '08:00')
    s.end('a', '09:00')
    old(s, 'analiza', 'heavier', '20:00')
    const { ctx, state } = of(s)
    const fact = state.facts.blocks.get('a')!
    expect(feltRated(state, 'a')).toBe(true)
    expect(feltCategoryOf(state, fact)).toBe('analiza')
    expect(feltItems(ctx, state).map((x) => [x.id, x.category, x.legacy])).toEqual([['a', 'analiza', 'heavier']])
    expect(blockFeltDefault(ctx.events, feltCategoryOf(state, fact), state.facts.closed != null)).toBe('heavier')
  })
})

describe('co pokazuje blok bez własnej oceny (D928)', () => {
  it('ocena kategorii sprzed 1.52, inaczej odpowiedź dnia, inaczej „jak zwykle”', () => {
    expect(DEFAULT_FELT).toBe('usual')
    expect(feltDefault(null, null)).toBe('usual')
    expect(feltDefault(null, 'heavier')).toBe('heavier')
    expect(feltDefault('lighter', 'heavier')).toBe('lighter')
  })

  it('T5175: na dniu zamkniętym bez znacznika (noDefault) tylko to, co się liczy – ocena kategorii sprzed 1.52, inaczej Twoja odpowiedź dnia, inaczej nic', () => {
    expect(feltShownDefault(null, null, false)).toBe('usual')
    expect(feltShownDefault(null, 'heavier', false)).toBe('heavier')
    expect(feltShownDefault('lighter', 'heavier', false)).toBe('lighter')
    expect(feltShownDefault(null, null, true)).toBeNull()
    expect(feltShownDefault(null, 'heavier', true)).toBe('heavier')
    expect(feltShownDefault('lighter', 'heavier', true)).toBe('lighter')
  })

  it('T5175: dzień bez domyślnej = zamknięty bez niecofniętego znacznika; pasek i panel (blockFeltDefault) – ta sama reguła co karta i liczenie', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const shown = () => {
      const { ctx, state } = of(s)
      return { none: noDayDefault(state.facts.closed != null, ctx.events), shown: blockFeltDefault(ctx.events, 'analiza', state.facts.closed != null), counted: categoryFeltsOf(ctx, state).felt.analiza ?? null }
    }
    // Open – „jak zwykle” shown (the close will write it), nothing counted yet.
    expect(shown()).toEqual({ none: false, shown: 'usual', counted: null })
    // „Jak zapisano” in the morning: closed without the marker – nothing shown, nothing counted.
    close(s, 'asWritten', '21:00')
    expect(shown()).toEqual({ none: true, shown: null, counted: null })
    // Its „Cofnij” – open again.
    undo(s, lastId(s), '21:10')
    expect(shown()).toEqual({ none: false, shown: 'usual', counted: null })
    // A close of the ritual with the marker – its default shown and counted.
    closeDefault(s, '21:20')
    expect(shown()).toEqual({ none: false, shown: 'usual', counted: 'usual' })
    // A closed day without the marker with the day's answer you gave – shown and counted.
    const t = day()
    t.ran('a', '08:00', '09:00')
    rateDay(t, 'heavier', '20:00')
    close(t, 'ritual', '21:00')
    const { ctx, state } = of(t)
    expect([noDayDefault(state.facts.closed != null, ctx.events), blockFeltDefault(ctx.events, 'analiza', state.facts.closed != null), categoryFelts(ctx, state).analiza]).toEqual([true, 'heavier', 'heavier'])
  })
})

describe('„Zamknij dzień” zapisuje domyślne „jak zwykle” (D929)', () => {
  it('nieruszona odpowiedź dnia: day.felt „jak zwykle” z byDefault, energii, przed ritual.close – ta sama chwila', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const { ctx, state, t } = of(s)
    expect(closeFeltDraft(ctx, state, t)).toEqual({ k: 'day.felt', dom: 'energy', at: t, feel: 'usual', byDefault: true })
    const out = closeEvents(state, 'ritual', t, ctx)
    expect(out.map((e) => e.k)).toEqual(['work.end', 'day.felt', 'ritual.close'])
    expect(out[1]).toMatchObject({ feel: 'usual', byDefault: true, at: t })
  })

  it('T5160: ritual.close rytuału z modułem energii ma znacznik felt; bez modułu i inne zamknięcia – bez', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const { ctx, state, t } = of(s)
    expect(closeEvents(state, 'ritual', t, ctx).at(-1)).toEqual({ k: 'ritual.close', at: t, how: 'ritual', felt: true })
    rateDay(s, 'lighter', '20:00')
    expect(closeEvents(of(s).state, 'ritual', t, of(s).ctx).at(-1)).toEqual({ k: 'ritual.close', at: t, how: 'ritual', felt: true })
    expect(closeEvents(state, 'ritual', t).at(-1)).toEqual({ k: 'ritual.close', at: t, how: 'ritual' })
    for (const how of ['asWritten', 'free', 'unknown'] as const) expect(closeEvents(state, how, t, ctx).at(-1)).toEqual({ k: 'ritual.close', at: t, how })
  })

  it('T5164: zamknięcie dnia bez bloków do oceny – bez znacznika; blok 21–22 po nim nie dostaje domyślnej (jak warunek closeFeltDraft)', () => {
    const s = day()
    const t = s.at('20:00')
    const written = closeEvents(of(s).state, 'ritual', t, of(s).ctx)
    expect(written.at(-1)).toEqual({ k: 'ritual.close', at: t, how: 'ritual' })
    s.write(written, t)
    s.ran('a', '21:00', '22:00')
    expect(dayAnswer(s.events)).toBeNull()
    expect(categoryFelts(of(s, '22:30').ctx, of(s, '22:30').state)).toEqual({})
  })

  it('odpowiedź kliknięta albo już zapisana – nic; zdjęta – domyślna (karta pokazuje ją jako domyślną)', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    rateDay(s, 'lighter', '20:00')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toBeNull()
    rateDay(s, null, '20:01')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toMatchObject({ feel: 'usual', byDefault: true })
    closeDefault(s, '20:30')
    expect(closeFeltDraft(of(s).ctx, of(s).state, of(s).t)).toBeNull()
  })

  it('dzień bez bloków do oceny – nic; bez modułu energii (bez kontekstu) i inne zamknięcia niż rytuał – nic', () => {
    const empty = day()
    expect(closeFeltDraft(of(empty).ctx, of(empty).state, of(empty).t)).toBeNull()
    const s = day()
    s.ran('a', '08:00', '09:00')
    const { ctx, state, t } = of(s)
    expect(closeEvents(state, 'ritual', t).map((e) => e.k)).not.toContain('day.felt')
    for (const how of ['asWritten', 'free', 'unknown'] as const) expect(closeEvents(state, how, t, ctx).map((e) => e.k)).not.toContain('day.felt')
  })

  it('„Cofnij” zamknięcia cofa też domyślne „jak zwykle” (ta sama chwila i komputer); obcy day.felt – odmowa', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    const t = s.at('22:00')
    s.write(closeEvents(of(s).state, 'ritual', t, of(s).ctx), t)
    const written = s.events.slice(-3)
    expect(written.map((e) => e.k)).toEqual(['work.end', 'day.felt', 'ritual.close'])
    const after = of(s, '22:05')
    const undos = closeUndoEvents(after.state, after.ctx.events, written.map((e) => e.id), after.t)
    expect(undos).toEqual(written.map((e) => ({ k: 'undo', at: after.t, target: e.id, reason: 'close' })))
    // A day.felt clicked at the same instant is not the close's.
    s.raw({ k: 'day.felt', dom: 'energy', at: t, feel: 'heavier' }, '22:00')
    const clicked = lastId(s)
    const later = of(s, '22:06')
    expect(closeUndoEvents(later.state, later.ctx.events, [...written.map((e) => e.id), clicked], later.t)).toBe('to nie są zdarzenia tego zamknięcia')
  })

  it('T5166: widok rytuału mówi, że domyślna się nie liczy (noDefault) – dzień zamknięty bez znacznika: rano, bez modułu, w 1.52; otwarty i ze znacznikiem – liczy się', () => {
    const open = day()
    open.ran('a', '08:00', '09:00')
    expect(ritualView(of(open).ctx, of(open).t).feel.noDefault).toBeUndefined()
    const marked = day()
    marked.ran('a', '08:00', '09:00')
    closeDefault(marked, '21:00')
    expect(ritualView(of(marked).ctx, of(marked).t).feel.noDefault).toBeUndefined()
    for (const how of ['ritual', 'asWritten'] as const) {
      const s = day()
      s.ran('a', '08:00', '09:00')
      close(s, how)
      expect(ritualView(of(s).ctx, of(s).t).feel.noDefault).toBe(true)
    }
  })

  it('widok rytuału: odpowiedź dnia to tylko kliknięta – domyślna z zamknięcia jest „bez odpowiedzi”', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    closeDefault(s, '21:00')
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBeNull()
    rateDay(s, 'usual', '21:10')
    expect(ritualView(of(s).ctx, of(s).t).feel.day).toBe('usual')
  })
})

describe('kliknięte i domyślne w ocenie kategorii (D932)', () => {
  it('minuty z kliknięć (własna, sprzed 1.52, dzień kliknięty) i z domyślnego dnia; sama domyślna – byDefaultOnly', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    s.ran('b', '11:00', '11:30')
    s.ran('c', '14:00', '15:00')
    rate(s, ['a'], 'heavier', '20:00')
    closeDefault(s, '21:00')
    const r = categoryFeltsOf(of(s).ctx, of(s).state)
    // a heavier 60 (own), b usual 30 (the default day): +60 / 90 – heavier.
    expect(r.felt).toEqual({ analiza: 'heavier', inne: 'usual' })
    expect(r.minutes).toEqual({ analiza: { clicked: 60, byDefault: 30 }, inne: { clicked: 0, byDefault: 60 } })
    expect(byDefaultOnly(r.minutes.analiza)).toBe(false)
    expect(byDefaultOnly(r.minutes.inne)).toBe(true)
    // The same answer of the day clicked – every minute clicked.
    rateDay(s, 'usual', '21:10')
    expect(categoryFeltsOf(of(s).ctx, of(s).state).minutes).toEqual({ analiza: { clicked: 90, byDefault: 0 }, inne: { clicked: 60, byDefault: 0 } })
  })

  it('odpowiedź kategorii sprzed 1.52 to kliknięcie; kategoria z samą starą odpowiedzią – bez minut, nie domyślna', () => {
    const s = day()
    s.ran('a', '08:00', '09:00')
    old(s, 'analiza', 'lighter', '20:00')
    old(s, 'nauka', 'heavier', '20:00')
    closeDefault(s, '21:00')
    const r = categoryFeltsOf(of(s).ctx, of(s).state)
    expect(r.felt).toEqual({ analiza: 'lighter', nauka: 'heavier' })
    expect(r.minutes).toEqual({ analiza: { clicked: 60, byDefault: 0 } })
    expect(byDefaultOnly(r.minutes.nauka)).toBe(false)
    // `categoryFelts` – the same answers as before.
    expect(categoryFelts(of(s).ctx, of(s).state)).toEqual(r.felt)
  })

  it('Statystyki: odpowiedzi kategorii klikiem i domyślne – osobno, razem w „Odpowiedzi”', () => {
    const counted = (s: Scenario) => {
      const end = dayEnd(DATE)
      return dayStats({ ...s.contextAt(end), now: end }, lastEventsOf(s.events), { energy: true, projects: true, requests: true })
    }
    const a = day()
    a.ran('a', '08:00', '09:00')
    a.ran('c', '14:00', '15:00')
    rate(a, ['c'], 'heavier', '20:00')
    closeDefault(a, '21:00')
    const d = counted(a)
    expect(d.felt).toEqual({ analiza: 'usual', inne: 'heavier' })
    expect(d.feltMinutes).toEqual({ analiza: { clicked: 0, byDefault: 60 }, inne: { clicked: 60, byDefault: 0 } })
    const b = day()
    b.ran('a', '08:00', '09:00')
    rateDay(b, 'heavier', '20:00')
    const rows = statsOf('all', [d, counted(b)], 0).energy.felt
    // „inne” 1 of 1 heavier before „analiza” 1 of 2 (the share first, as before).
    expect(rows.map((r) => [r.category, r.answers, r.clicked, r.byDefault, r.heavier])).toEqual([
      ['inne', 1, 1, 0, 1],
      ['analiza', 2, 1, 1, 1]
    ])
  })

  it('Statystyki (D939): „Udział” waży dzień tylko domyślny połową, jak kalibracja; ranking („za mało odpowiedzi”) liczy kliknięte', () => {
    const at = (date: string, feel: FeltCost, byDefault: boolean): DayStats => ({
      date,
      energyOn: true,
      checkins: [],
      felt: { analiza: feel },
      feltMinutes: { analiza: byDefault ? { clicked: 0, byDefault: 60 } : { clicked: 60, byDefault: 0 } },
      estimates: [],
      requests: null,
      boundary: 'kept'
    })
    const days = [at('2026-10-01', 'heavier', false), at('2026-10-02', 'usual', false), at('2026-10-03', 'usual', true), at('2026-10-04', 'usual', true)]
    // heavier 1 of 1 + 1 + ½ + ½ = 3 – one third; 2 clicked – too few to rank.
    expect(statsOf('all', days, 0).energy.felt).toEqual([{ category: 'analiza', answers: 4, clicked: 2, byDefault: 2, heavier: 1, share: 1 / 3, reliable: false }])
    const more = [...days, at('2026-10-05', 'heavier', false)]
    expect(statsOf('all', more, 0).energy.felt).toEqual([{ category: 'analiza', answers: 5, clicked: 3, byDefault: 2, heavier: 2, share: 2 / 4, reliable: true }])
  })

  it('kalibracja: dzień, który dała sama domyślna, waży połowę (D934); liczy, ile takich dni', () => {
    expect(DEFAULT_FELT_WEIGHT).toBe(0.5)
    const counts = feltCountsOf([
      { felt: { analiza: 'usual', inne: 'heavier' }, feltMinutes: { analiza: { clicked: 0, byDefault: 60 }, inne: { clicked: 60, byDefault: 0 } } },
      { felt: { analiza: 'usual' }, feltMinutes: { analiza: { clicked: 30, byDefault: 90 } } },
      // A day of before 1.52 (only `cost.felt`, no minutes) – a click.
      { felt: { analiza: 'heavier' }, feltMinutes: {} }
    ])
    expect(counts).toEqual({ analiza: { lighter: 0, usual: 1.5, heavier: 1, byDefault: 1 }, inne: { lighter: 0, usual: 0, heavier: 1 } })
  })
})

describe('zgodność z 1.52 (D929)', () => {
  const base = { id: 'pca-1', c: 'pca', n: 1, t: 1, l: 1, v: 30, day: DATE, dom: 'energy' }
  /** The rule of `day.felt` fields in 1.52.0 (`NEEDS` of `model/events.ts` then) – frozen here: a later change of the rule must keep this. */
  const NEEDS_152: Record<string, (v: unknown) => boolean> = {
    at: (v) => typeof v === 'number' && Number.isFinite(v),
    feel: (v) => v === null || (FELT_COSTS as readonly unknown[]).includes(v)
  }
  const line = { ...base, k: 'day.felt', at: 1, feel: 'usual', byDefault: true }

  it('1.52 przyjmuje domyślne „jak zwykle” jako zwykłe day.felt: dodatkowe pole nie łamie żadnego jego warunku', () => {
    const raw = JSON.parse(JSON.stringify(line)) as Record<string, unknown>
    expect(Object.entries(NEEDS_152).every(([field, check]) => check(raw[field]))).toBe(true)
    // The fields 1.52 reads mean what they meant: the answer „jak zwykle”.
    expect(raw.feel).toBe('usual')
  })

  it('T5160: 1.52 przyjmuje ritual.close ze znacznikiem felt – sprawdza tylko at i how; ta wersja czyta felt, złe pole odrzuca', () => {
    /** The rule of `ritual.close` fields in 1.52.0 – frozen here. */
    const CLOSE_152: Record<string, (v: unknown) => boolean> = {
      at: (v) => typeof v === 'number' && Number.isFinite(v),
      how: (v) => ['ritual', 'asWritten', 'free', 'unknown'].includes(v as string)
    }
    const close = { ...base, dom: 'timer', k: 'ritual.close', at: 1, how: 'ritual', felt: true }
    const raw = JSON.parse(JSON.stringify(close)) as Record<string, unknown>
    expect(Object.entries(CLOSE_152).every(([field, check]) => check(raw[field]))).toBe(true)
    expect(parseEvent(JSON.stringify(close))).toMatchObject({ ok: true, event: { k: 'ritual.close', how: 'ritual', felt: true } })
    expect(parseEvent(JSON.stringify({ ...close, felt: 'tak' }))).toMatchObject({ ok: false, why: 'pole felt' })
    expect(parseEvent(JSON.stringify({ ...close, felt: undefined }))).toMatchObject({ ok: true })
  })

  it('ta wersja czyta byDefault; złe pole odrzuca', () => {
    expect(parseEvent(JSON.stringify(line))).toMatchObject({ ok: true, event: { k: 'day.felt', byDefault: true } })
    expect(parseEvent(JSON.stringify({ ...line, byDefault: 'tak' }))).toMatchObject({ ok: false, why: 'pole byDefault' })
    expect(parseEvent(JSON.stringify({ ...line, byDefault: undefined }))).toMatchObject({ ok: true })
  })
})
