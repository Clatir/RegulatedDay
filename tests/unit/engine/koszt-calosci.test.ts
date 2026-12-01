/**
 * D695, D696 – koszt bloku to koszt CAŁEGO bloku (1 = 1 punkt), nie na godzinę: schodzi równo przez minuty bloku, zmiana długości
 * nie zmienia sumy (reszta na nowy koniec, wcześniejszy koniec – schodek), „Koszt bloku” w trakcie to nowa całość (nadwyżka wraca od
 * razu), każdy blok grupy równoległej – pełny koszt, luka bez bloku – 0, bez −2 przełączenia i kontaktu, bez obcięcia sumy (`SUM_CAP`).
 * Dzień sprzed reguł 26 (`WHOLE_COST_FROM`) i blok zaczęty przez starszą wersję – po staremu.
 *
 * Przykład 1.12 (zgłoszenie „koszty kafelków ≠ spadek na pasie”, dane zanonimizowane: godziny, kategorie i liczby z planu, check-in
 * „pełny” o pobudce): przeniesiony z odtworzenia Fable 30.11 – suma kosztów kafelków = spadek na pasie, co do punktu.
 */
import { describe, expect, it } from 'vitest'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { idxOf } from '@shared/engine/grid'
import type { Costs, Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import type { PlanBlock } from '@shared/model/plan'
import { lm, Scenario, block, type ScenarioOptions } from './dsl'

const FULL: Record<Pool, [Answer, Answer]> = { head: [0, 0], emotions: [0, 0], senses: [0, 0], body: [0, 0] }
const MID: Record<Pool, [Answer, Answer]> = { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] }
const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const own = (id: string, cat: string, at: string, min: number, costs: Costs, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat, at, min, origin: 'user' }), costs, ...o })

/** The four pools at the start of the minute `time`, as the engine counts the day at `at` (the past, then the forecast). */
function poolsAt(s: Scenario, at: string, time: string): number[] {
  const ctx = s.contextAt(s.at(at))
  const day = computeDay(ctx)
  const e = computeEnergy(ctx, day, { moduleOn: true })
  const k = idxOf(day.grid, s.at(time))
  return [e.series.head[k]!, e.series.emotions[k]!, e.series.senses[k]!, e.series.body[k]!]
}

/** The same, counted the next day (the day gone by: everything from the log, nothing of a forecast). */
function pastPoolsAt(s: Scenario, time: string): number[] {
  const ctx = s.contextAt(s.at('05:00+1') + 24 * 3600_000)
  const day = computeDay(ctx)
  const e = computeEnergy(ctx, day, { moduleOn: true })
  const k = idxOf(day.grid, s.at(time))
  return [e.series.head[k]!, e.series.emotions[k]!, e.series.senses[k]!, e.series.body[k]!]
}

describe('D695 – przykład 1.12: suma kosztów kafelków = spadek na pasie', () => {
  const PLAN: PlanBlock[] = [
    own('rutyna', 'rutyny', '06:35', 55, c(5, 0, 5, 5)),
    own('tlo', 'inne', '07:30', 55, c(10, 10, 0, -10), { background: true }),
    own('projekt', 'projekty', '08:25', 50, c(15, 0, 15, 0)),
    own('regen1', 'regeneracja', '09:20', 15, c(-5, -5, -5, 0)),
    own('nauka', 'nauka', '09:40', 60, c(10, -10, 10, -10)),
    own('regen2', 'regeneracja', '10:40', 20, c(-30, -30, -30, -20)),
    block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
  ]
  const day = () =>
    new Scenario({ date: '2026-12-01', plan: PLAN, wake: '06:30', settings: { transitionBufferMin: 0, categories: { rutyny: { startsInBackground: true }, regeneracja: { startsInBackground: true } } } }).checkin('06:30', FULL)

  it('po każdym bloku stan = check-in − suma kosztów bloków do tej chwili (luka bez bloku – 0, bez −2 przełączenia, stan w 0–100)', () => {
    const s = day()
    expect(poolsAt(s, '06:31', '06:35')).toEqual([100, 100, 100, 100]) // luka 06:30–06:35 – nic
    expect(poolsAt(s, '06:31', '07:30')).toEqual([95, 100, 95, 95]) // rutyna 5 · 0 · 5 · 5
    expect(poolsAt(s, '06:31', '08:25')).toEqual([85, 90, 95, 100]) // + w tle 10 · 10 · 0 · −10 (ciało 105 → 100)
    expect(poolsAt(s, '06:31', '09:15')).toEqual([70, 90, 80, 100]) // + projekt 15 · 0 · 15 · 0, bez −2 głowy
    expect(poolsAt(s, '06:31', '09:20')).toEqual([70, 90, 80, 100]) // luka 09:15–09:20 – nic
    expect(poolsAt(s, '06:31', '09:35')).toEqual([75, 95, 85, 100]) // + regeneracja −5 · −5 · −5 · 0
    expect(poolsAt(s, '06:31', '10:40')).toEqual([65, 100, 75, 100]) // + nauka 10 · −10 · 10 · −10
    expect(poolsAt(s, '06:31', '11:00')).toEqual([95, 100, 100, 100]) // + regeneracja −30 · −30 · −30 · −20
  })

  it('koszt schodzi równo przez blok: w połowie bloku – połowa kosztu', () => {
    const s = day()
    // projekt 08:25–09:15 (50 min), 15 · 0 · 15 · 0: o 08:50 zeszło 7,5 (głowa 85 → 77,5; bodźce 95 → 87,5).
    expect(poolsAt(s, '06:31', '08:50')).toEqual([77.5, 90, 87.5, 100])
  })
})

const DATE = '2026-12-02'
/** A work block late in the day: the morning is no day without work. */
const LATER = block({ id: 'later', cat: 'analiza', at: '20:00', min: 30, fixed: true })
const sc = (plan: PlanBlock[], o: Partial<ScenarioOptions> = {}) => new Scenario({ date: DATE, plan: [...plan, LATER], settings: { transitionBufferMin: 0 }, ...o })
/** The change of a begun block's cost as the window and the bar write it (`block.cost`). */
const change = (s: Scenario, id: string, time: string, costs: Costs | null) => s.write([{ k: 'block.cost', block: id, at: s.at(time), costs }], s.at(time))

describe('D696 (1) – zmiana długości nie zmienia kosztu całości', () => {
  const A = () => own('a', 'analiza', '09:00', 60, c(12, 0, 0, 0))

  it('bez zmiany: 12 punktów przez 60 min – w połowie 6, na końcu 12', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    expect(poolsAt(s, '09:01', '09:30')).toEqual([59, 65, 65, 65])
    expect(poolsAt(s, '09:01', '10:00')).toEqual([53, 65, 65, 65])
  })

  it('„Przedłuż” o 30 min w połowie: zużyte zostaje, reszta (6) rozkłada się na nowy koniec – suma 12', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00').extend('a', 30, '09:30')
    expect(poolsAt(s, '09:31', '09:30')).toEqual([59, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([56, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:30')).toEqual([53, 65, 65, 65])
    expect(poolsAt(s, '09:31', '11:00')).toEqual([53, 65, 65, 65])
    // Counted again later (the block ended at its new end): the same past.
    s.end('a', '10:30')
    expect(pastPoolsAt(s, '09:30')).toEqual([59, 65, 65, 65])
    expect(pastPoolsAt(s, '10:30')).toEqual([53, 65, 65, 65])
  })

  it('wcześniejsze „Skończyłem”: niezużyta reszta spada schodkiem w minucie końca', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00').end('a', '09:30')
    expect(poolsAt(s, '09:31', '09:29')).toEqual([59.2, 65, 65, 65])
    expect(poolsAt(s, '09:31', '09:30')).toEqual([53, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([53, 65, 65, 65])
  })

  it('blok bez znanego końca (regeneracja z „Dalej?”): rozkład na długość z planu, dłużej już nic nie kosztuje', () => {
    const s = sc([own('r', 'regeneracja', '09:00', 30, c(-6, 0, 0, 0))]).checkin('08:00', MID).start('r', '09:00')
    expect(poolsAt(s, '09:45', '09:30')).toEqual([71, 65, 65, 65])
    expect(poolsAt(s, '09:45', '09:45')).toEqual([71, 65, 65, 65])
    expect(poolsAt(s, '09:45', '10:30')).toEqual([71, 65, 65, 65])
  })
})

describe('D696 (2) – „Koszt bloku” zaczętego bloku: nowa liczba to koszt całego bloku', () => {
  const A = () => own('a', 'analiza', '09:00', 60, c(12, 0, 0, 0))

  it('większa: reszta do nowej całości rozkłada się na resztę bloku', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', c(20, 0, 0, 0))
    expect(poolsAt(s, '09:31', '09:30')).toEqual([59, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([45, 65, 65, 65])
  })

  it('mniejsza niż już zużyte: blok oddaje różnicę w chwili zmiany, potem nic', () => {
    const s = sc([A()]).checkin('08:00', MID).start('a', '09:00')
    change(s, 'a', '09:30', c(4, 0, 0, 0))
    expect(s.energy('09:30').now).toEqual({ head: 61, emotions: 65, senses: 65, body: 65 })
    expect(poolsAt(s, '09:31', '10:00')).toEqual([61, 65, 65, 65])
  })

  it('blok za innym z przodu (elastyczny pod stałym) do końca: nowa całość schodzi w jego końcu, nie stara', () => {
    const a = own('a', 'inne', '10:00', 60, c(3, 0, 0, 0))
    const f = own('f', 'analiza', '10:20', 60, c(30, 0, 0, 0), { fixed: true })
    const s = sc([a, f]).checkin('08:00', MID).start('a', '10:00')
    change(s, 'a', '10:20', c(13, 0, 0, 0))
    // a: 1 by 10:20, then behind f to its end – the rest of its new whole (12) at 11:00; f: 20 of its 30 by 11:00.
    expect(poolsAt(s, '10:20', '10:20')).toEqual([64, 65, 65, 65])
    expect(poolsAt(s, '10:20', '11:00')).toEqual([32, 65, 65, 65])
  })

  it('regeneracja: mniej regeneracji niż już oddała – różnica schodzi w chwili zmiany', () => {
    const s = sc([own('r', 'regeneracja', '09:00', 60, c(-12, 0, 0, 0))]).checkin('08:00', MID).start('r', '09:00')
    change(s, 'r', '09:30', c(-4, 0, 0, 0))
    expect(poolsAt(s, '09:31', '09:30')).toEqual([69, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([69, 65, 65, 65])
  })
})

describe('D696 (3), (5)–(7) – grupa, luka, przełączenia, suma', () => {
  it('(3) blok grupy równoległej za blokiem swojej grupy – pełny koszt (oba bloki)', () => {
    const a = own('a', 'analiza', '09:00', 60, c(6, 0, 0, 0))
    const b = { ...own('b', 'nauka', '09:00', 60, c(6, 0, 0, 0)), alongside: 'a' }
    const s = sc([a, b]).checkin('08:00', MID)
    expect(poolsAt(s, '08:01', '10:00')).toEqual([53, 65, 65, 65])
  })

  it('(5) luka bez bloku nic nie kosztuje – także przerwa od 30 min (było jak „gra, film”)', () => {
    const s = sc([block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 })]).checkin('08:00', MID).ran('a', '09:00', '10:00')
    // Analiza of the starting costs: 9 · 3 · 3 · 0 for the whole block (D697 p. 3).
    expect(poolsAt(s, '12:00', '10:00')).toEqual([56, 62, 62, 65])
    expect(poolsAt(s, '12:00', '12:00')).toEqual([56, 62, 62, 65])
  })

  it('(6) bez −2 głowy za przełączenie kategorii pracy i −2 emocji za kontakt prośby', () => {
    const plan = [own('a', 'analiza', '09:00', 60, c(6, 0, 0, 0)), own('n', 'nauka', '10:00', 60, c(6, 0, 0, 0))]
    const s = sc(plan).checkin('08:00', MID).ran('a', '09:00', '10:00').ran('n', '10:00', '11:00').request('q', '11:00', '11:30')
    expect(poolsAt(s, '12:00', '11:00')).toEqual([53, 65, 65, 65])
    // No contact −2 and (D697 p. 1) no cost of the request without a block either.
    expect(poolsAt(s, '12:00', '11:30')).toEqual([53, 65, 65, 65])
  })

  it('(7) bez obcięcia sumy: 80 punktów w 10 min schodzi całe (z obcięciem ±100/h zeszłoby 50)', () => {
    const s = sc([own('a', 'analiza', '09:00', 10, c(80, 0, 0, 0))]).checkin('08:00', FULL).ran('a', '09:00', '09:10')
    expect(poolsAt(s, '09:30', '09:10')).toEqual([20, 100, 100, 100])
  })
})

describe('D697 (1) – energia tylko z bloków: prośba bez bloku i „Odcinam się”', () => {
  it('prośba z paska (bez bloku) nic nie kosztuje – stan w jej trakcie stoi', () => {
    const s = sc([own('a', 'analiza', '09:00', 60, c(6, 0, 0, 0))]).checkin('08:00', MID).ran('a', '09:00', '10:00').request('q', '10:30', '11:00')
    expect(poolsAt(s, '11:30', '10:30')).toEqual([59, 65, 65, 65])
    expect(poolsAt(s, '11:30', '11:00')).toEqual([59, 65, 65, 65])
  })

  it('blok próśb na osi liczy się jak każdy blok: swój koszt całości', () => {
    const s = sc([own('p', 'prosby', '09:00', 30, c(0, 6, 0, 0))]).checkin('08:00', MID).ran('p', '09:00', '09:30')
    expect(poolsAt(s, '10:00', '09:15')).toEqual([65, 62, 65, 65])
    expect(poolsAt(s, '10:00', '09:30')).toEqual([65, 59, 65, 65])
  })

  it('„Odcinam się” zatrzymuje koszty dodatnie (bez własnej „ciszy”), także bloku w tle; ich część przechodzi na resztę bloku (T3272, D702)', () => {
    const w = own('w', 'wyklad', '09:00', 60, c(6, 0, 0, 0), { fixed: true, background: true })
    const s = sc([w]).checkin('08:00', MID).start('w', '09:00', { bg: true }).disconnect('09:00', '09:30')
    expect(poolsAt(s, '09:31', '09:30')).toEqual([65, 65, 65, 65])
    expect(poolsAt(s, '09:31', '09:45')).toEqual([62, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([59, 65, 65, 65])
  })

  it('D702: w „Odcinam się” odzysk regeneracji (koszt ujemny) biegnie dalej, jej koszt dodatni (ciało) stoi do końca odcięcia', () => {
    const r = own('r', 'regeneracja', '09:00', 60, c(-6, 0, 0, 6), { background: true })
    const s = sc([r]).checkin('08:00', MID).start('r', '09:00', { bg: true }).disconnect('09:00', '09:30')
    expect(poolsAt(s, '09:31', '09:30')).toEqual([68, 65, 65, 65])
    expect(poolsAt(s, '09:31', '10:00')).toEqual([71, 65, 65, 59])
  })
})

describe('D695 – dni minione po staremu (reguły < 26), granica w dniu aktualizacji', () => {
  const plan = () => [block({ id: 'a', cat: 'analiza', at: '09:00', min: 60 }), block({ id: 'n', cat: 'nauka', at: '10:00', min: 60 })]
  const lived = (v?: number) =>
    sc(plan(), v != null ? { v } : {})
      .checkin('08:00', MID)
      .ran('a', '09:00', '10:00')
      .ran('n', '10:00', '11:00')
      .request('q', '12:00', '12:30')

  it('dzień zapisany wersją sprzed 1.40.0: koszt na godzinę (×3), −2 przełączenia, kontakt, czas wolny jak „gra, film” – jak wtedy', () => {
    const s = lived(25)
    // 10:00 – after the switch into nauka (−2 head at its first minute).
    expect(pastPoolsAt(s, '10:00')).toEqual([54, 62, 62, 65])
    expect(pastPoolsAt(s, '11:00')).toEqual([45, 62, 59, 65])
    expect(pastPoolsAt(s, '12:30')).toEqual([46.5, 58.5, 56, 63.5])
  })

  it('ten sam dzień zapisany regułami 26: koszt całości, bez przełączeń, kontaktu, „gry” w luce i kosztu prośby bez bloku (D697)', () => {
    const s = lived()
    // Starting costs of the whole block (D697 p. 3): analiza 9 · 3 · 3 · 0, nauka 9 · 0 · 3 · 0.
    expect(pastPoolsAt(s, '10:00')).toEqual([56, 62, 62, 65])
    expect(pastPoolsAt(s, '11:00')).toEqual([47, 62, 59, 65])
    expect(pastPoolsAt(s, '12:30')).toEqual([47, 62, 59, 65])
  })

  it('dzień aktualizacji: przed pierwszym zdarzeniem reguł 26 – po staremu, od niego – koszt całości; blok zaczęty przez starszą wersję – na godzinę do końca', () => {
    const s = sc([block({ id: 'a', cat: 'analiza', at: '11:30', min: 60 }), block({ id: 'n', cat: 'nauka', at: '13:00', min: 30 })], { v: 25 })
      .checkin('11:30', MID)
      .start('a', '11:30')
    s.opts.v = 26
    // The first event of the new version (any – here „Wypite”) at 12:00.
    s.raw({ k: 'water.drink', at: s.at('12:00') }, '12:00').end('a', '12:30').ran('n', '13:00', '13:30')
    // a – started by 1.39 on the update day: the cost of the whole block as any block of the day (T3340 – analiza of the snapshot by `wholeOfHourly` 9 · 3 · 3 · 0); 12:30–13:00 free – nothing (new rules); n – not begun, the whole of the
    // new table (the snapshot of 1.39 says nauka 3 · 0 · 1 · 0 an hour – its whole now 9 · 0 · 3 · 0, D697 p. 3).
    expect(pastPoolsAt(s, '12:30')).toEqual([56, 62, 62, 65])
    expect(pastPoolsAt(s, '13:00')).toEqual([56, 62, 62, 65])
    expect(pastPoolsAt(s, '13:30')).toEqual([47, 62, 59, 65])
  })
})
