/**
 * D1076: what the morning plan's „Zatwierdź” writes – the answer „bez zmian” of each card not answered yet (each the very write of the card's own
 * button: „Tak” of a session, „Tak, zostaw” of a holiday, „Zostaw” of a series, of yesterday's block and of „Ułóż pod energię”, „Rozumiem” of the
 * lighter day, „Pomiń” of „Terminy”, „×” of „Gorszy dzień?”), and its words beforehand in the cards' order.
 */
import { describe, expect, it } from 'vitest'
import { dayRaw, setAsked, setSessionAnswer } from '@shared/data/dayEdits'
import { deadlineSkippedRaw } from '@shared/engine/caseDates'
import { behindAskKey } from '@shared/engine/morning'
import { ENERGY_ORDER_ASKED, keepText, morningKeep, type MorningKeepInput } from '@shared/engine/morningKeep'
import { seriesAnswerRaw } from '@shared/engine/series'
import { WORSE_DAY_ASKED } from '@shared/engine/worseDay'

const DATE = '2026-10-21'
const NONE: MorningKeepInput = { date: DATE, worseDay: false, behind: [], sessions: [], holidays: [], series: [], lighter: false, deadlines: [], energyOrder: false }

describe('„Zatwierdź” planu porannego – odpowiedzi „bez zmian” (D1076)', () => {
  it('żadnej karty: same słowa puste, nic do zapisania poza zatwierdzeniem', () => {
    expect(morningKeep(NONE)).toEqual({ parts: [], today: null, days: [] })
    expect(keepText(morningKeep(NONE))).toBe('')
  })

  it('opis z góry – po jednym na kartę, w kolejności kart', () => {
    const k = morningKeep({ ...NONE, sessions: [{ id: 'ny', name: 'NY' }], deadlines: ['t1', 't2'], energyOrder: true })
    expect(keepText(k)).toBe('Sesja NY – jak w planie · Terminy – pominięte · kolejność – bez zmian')
    const all = morningKeep({
      ...NONE,
      worseDay: true,
      behind: [{ day: '2026-10-20', block: 'b', name: 'Pisanie' }],
      sessions: [{ id: 'ny', name: 'NY' }],
      holidays: [{ date: '2026-10-26' }],
      series: [{ blockId: 's1', name: 'Angielski' }],
      lighter: true,
      deadlines: ['t1'],
      energyOrder: true
    })
    expect(all.parts).toEqual(['gorszy dzień – nie', '„Pisanie” – biegnie dalej', 'Sesja NY – jak w planie', 'święto 26.10 – jak w planie', 'Angielski – jak w planie', 'typ dnia – bez zmian', 'Terminy – pominięte', 'kolejność – bez zmian'])
  })

  it('jeden plik dnia ze wszystkimi odpowiedziami – każda to zapis przycisku karty; święto w pliku swojego dnia', () => {
    const k = morningKeep({
      ...NONE,
      worseDay: true,
      behind: [{ day: '2026-10-20', block: 'b', name: 'Pisanie' }],
      sessions: [{ id: 'ny', name: 'NY' }],
      holidays: [{ date: '2026-10-26' }],
      series: [{ blockId: 's1', name: 'Angielski' }],
      lighter: true,
      deadlines: ['t1', 't2'],
      energyOrder: true
    })
    const file = { schema: 1, date: DATE, blocks: [], asked: { sideB: 'done' } }
    // The cards' own buttons one after another.
    let byCards = setAsked(dayRaw(file, DATE), WORSE_DAY_ASKED, 'no')
    byCards = setAsked(byCards, behindAskKey('2026-10-20', 'b'), 'keep')
    byCards = setSessionAnswer(byCards, 'ny', 'yes')
    byCards = seriesAnswerRaw(byCards, DATE, 's1', true)
    byCards = setAsked(byCards, 'lighterDay', 'seen')
    byCards = deadlineSkippedRaw(deadlineSkippedRaw(byCards, DATE, 't1'), DATE, 't2')
    byCards = setAsked(byCards, ENERGY_ORDER_ASKED, 'leave')
    expect(k.today!(file)).toEqual(byCards)
    // An answer kept before stays; no block added, none taken away.
    expect(k.today!(file).asked).toMatchObject({ sideB: 'done' })
    expect(k.today!(file).blocks).toEqual([])
    // A day without its file yet – made.
    expect(k.today!(null)).toMatchObject({ date: DATE })
    expect(k.days.map((d) => [d.date, d.edit(null).asked])).toEqual([['2026-10-26', { holiday: 'yes' }]])
  })

  it('tylko święto: plik dzisiejszy bez zmian (null), sam plik dnia święta', () => {
    const k = morningKeep({ ...NONE, holidays: [{ date: '2026-10-26' }] })
    expect(k.today).toBeNull()
    expect(k.days).toHaveLength(1)
  })
})
