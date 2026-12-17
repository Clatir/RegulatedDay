/**
 * D1071 (T6131–T6134): which categories „Jak poszło?” still teaches something – the answers given by a click as the statistics count them (D939:
 * a day's answer of the category with a minute given by a click, `clickedFeltsOf`), the last one by the day, then the log's order; the history of
 * the 28 days before today (`feltHistoryOf`) and the days the bar counts live on top of it (`feltLearns`).
 */
import { describe, expect, it } from 'vitest'
import { clickedFeltsOf } from '@shared/engine/felt'
import { dayClickedFelts, feltHistoryFrom, feltHistoryOf, feltLearns, type FeltHistory } from '@shared/engine/feltLearn'
import { MIN_FELT_ANSWERS, periodFrom } from '@shared/engine/stats'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28'

/** Two blocks of `inne` (a, c) and one of `posilek` (b), each run 20 min. */
function day(date = DATE) {
  const s = new Scenario({ date, plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'posilek', at: '09:00', min: 30 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 30 })] }).observe('07:00', null)
  s.ran('a', '08:00', '08:20').ran('b', '09:00', '09:20').ran('c', '10:00', '10:20')
  return s
}
const felts = (s: Scenario, time = '23:00') => clickedFeltsOf(s.contextAt(s.at(time)), s.state(time))
const felt = (s: Scenario, at: string, ids: string[], feel: 'lighter' | 'usual' | 'heavier' | null) => s.raw({ k: 'block.felt', at: s.at(at), ids, feel, src: 'bar' }, at)

describe('odpowiedzi dane kliknięciem w dniu (clickedFeltsOf)', () => {
  it('bez ocen – nic; ocena bloku – jego kategoria z tą oceną', () => {
    const s = day()
    expect(felts(s)).toEqual({})
    felt(s, '08:21', ['a'], 'heavier')
    expect(felts(s)).toEqual({ inne: 'heavier' })
  })

  it('ostatnia w kolejności logu – nie średnia minut: „ciężej” a, potem „jak zwykle” c → „jak zwykle”; odwrotnie → „ciężej”', () => {
    const s = day()
    felt(s, '08:21', ['a'], 'heavier')
    felt(s, '10:21', ['c'], 'usual')
    expect(felts(s)).toEqual({ inne: 'usual' })
    const t = day()
    felt(t, '10:21', ['c'], 'usual')
    felt(t, '10:30', ['a'], 'heavier')
    expect(felts(t)).toEqual({ inne: 'heavier' })
  })

  it('ocena zdjęta (null) – liczy się wcześniejsza ocena innego bloku; jedyna zdjęta – kategoria bez odpowiedzi', () => {
    const s = day()
    felt(s, '08:21', ['a'], 'lighter')
    felt(s, '10:21', ['c'], 'heavier')
    felt(s, '10:22', ['c'], null)
    expect(felts(s)).toEqual({ inne: 'lighter' })
    felt(s, '10:23', ['a'], null)
    expect(felts(s)).toEqual({})
  })

  it('odpowiedź dnia dana kliknięciem liczy się dla kategorii bez własnych ocen; odpowiedź kategorii sprzed 1.52 – też kliknięta', () => {
    const s = day()
    felt(s, '08:21', ['a'], 'heavier')
    s.raw({ k: 'day.felt', at: s.at('22:00'), feel: 'lighter' }, '22:00')
    // c (inne) takes the day's answer, later in the log than a's rating; b (posilek) – only the day's answer.
    expect(felts(s)).toEqual({ inne: 'lighter', posilek: 'lighter' })
    s.raw({ k: 'cost.felt', at: s.at('22:10'), category: 'posilek', feel: 'heavier' }, '22:10')
    expect(felts(s)).toEqual({ inne: 'lighter', posilek: 'heavier' })
  })

  it('domyślna „jak zwykle” zamknięcia dnia (D929) się nie liczy – dzień tylko domyślny nie daje żadnej kategorii', () => {
    const s = day()
    s.raw({ k: 'day.felt', at: s.at('22:00'), feel: 'usual', byDefault: true }, '22:00')
    s.raw({ k: 'ritual.close', at: s.at('22:00'), how: 'ritual', felt: true }, '22:00')
    expect(felts(s)).toEqual({})
    // One block rated by a click: its category counts, the rest of the day stays the default's.
    felt(s, '22:05', ['b'], 'usual')
    expect(felts(s)).toEqual({ posilek: 'usual' })
  })

  it('dzień miniony liczony jak w Statystykach (`dayClickedFelts`): zamrożony – tylko zdarzenia, które nazywa zamrożenie', () => {
    const s = day()
    felt(s, '08:21', ['a'], 'usual')
    const ctx = s.contextAt(s.at('23:00'))
    const know = { pca: Math.max(...ctx.events.map((e) => e.n)) }
    felt(s, '23:30', ['c'], 'heavier')
    const later = s.contextAt(s.at('23:59'))
    expect(dayClickedFelts(later, know)).toEqual({ inne: 'usual' })
    expect(dayClickedFelts(later, { pca: Number.MAX_SAFE_INTEGER })).toEqual({ inne: 'heavier' })
  })
})

describe('historia 28 dni i liczenie na żywo (feltHistoryOf, feltLearns)', () => {
  it('okno to domyślny okres Statystyk; próg – ten sam co Statystyki (D939)', () => {
    expect(feltHistoryFrom(DATE)).toBe(periodFrom('4w', DATE))
    expect(MIN_FELT_ANSWERS).toBe(3)
  })

  it('dni z odpowiedzią kliknięciem liczone po dniach, ostatnia z najpóźniejszego dnia (kolejność wejścia bez znaczenia)', () => {
    const h = feltHistoryOf(
      [
        { date: '2026-10-20', felts: { inne: 'heavier' } },
        { date: '2026-10-05', felts: { inne: 'usual', posilek: 'lighter' } },
        { date: '2026-10-12', felts: { inne: 'usual' } }
      ],
      DATE,
      false
    )
    expect(h).toEqual({ to: DATE, categories: { inne: { days: 3, last: 'heavier' }, posilek: { days: 1, last: 'lighter' } }, unsure: false })
  })

  it('feltLearns: < 3 – tak; ≥ 3 i ostatnia „jak zwykle” – nie; ostatnia inna – tak; bez historii albo niepewna – tak', () => {
    const s = day()
    const live = [{ ctx: s.contextAt(s.at('07:30')), state: s.state('07:30') }]
    const h = (days: number, last: 'usual' | 'heavier', unsure = false): FeltHistory => ({ to: DATE, categories: { inne: { days, last } }, unsure })
    expect(feltLearns(h(2, 'usual'), 'inne', live)).toBe(true)
    expect(feltLearns(h(3, 'usual'), 'inne', live)).toBe(false)
    expect(feltLearns(h(3, 'heavier'), 'inne', live)).toBe(true)
    expect(feltLearns(h(3, 'usual'), 'posilek', live)).toBe(true)
    expect(feltLearns(null, 'inne', live)).toBe(true)
    expect(feltLearns(undefined, 'inne', live)).toBe(true)
    expect(feltLearns(h(9, 'usual', true), 'inne', live)).toBe(true)
  })

  it('dzień liczony na żywo dokłada się tylko od `to` (dziś); dzień już w historii (wczoraj na pasku po 04:00) nie liczy się drugi raz', () => {
    const today = day()
    felt(today, '08:21', ['a'], 'usual')
    const live = [{ ctx: today.contextAt(today.at('23:00')), state: today.state('23:00') }]
    const h: FeltHistory = { to: DATE, categories: { inne: { days: 2, last: 'usual' } }, unsure: false }
    expect(feltLearns(h, 'inne', live)).toBe(false)
    // The same day twice (the bar's day and the day before given the same) – once.
    expect(feltLearns({ ...h, categories: { inne: { days: 1, last: 'usual' } } }, 'inne', [...live, ...live])).toBe(true)
    // A history counted tomorrow already has this day: not counted again.
    expect(feltLearns({ ...h, to: '2026-10-29' }, 'inne', live)).toBe(true)
    // Today's last answer given by a click outweighs the history's.
    felt(today, '10:21', ['c'], 'lighter')
    expect(feltLearns({ ...h, categories: { inne: { days: 6, last: 'usual' } } }, 'inne', [{ ctx: today.contextAt(today.at('23:00')), state: today.state('23:00') }])).toBe(true)
  })
})
