/**
 * D1076: what the morning plan's „Zatwierdź” writes – the answer „bez zmian” of each card not answered yet (each the very write of the card's own
 * button: „Tak” of a session, „Tak, zostaw” of a holiday, „Zostaw” of a series, of yesterday's block and of „Ułóż pod energię”, „Rozumiem” of the
 * lighter day, „Pomiń” of „Terminy”, „×” of „Gorszy dzień?”), and its words beforehand in the cards' order.
 */
import { describe, expect, it } from 'vitest'
import { dayRaw, setAsked, setSessionAnswer } from '@shared/data/dayEdits'
import { deadlineAskKey, deadlineSkippedRaw } from '@shared/engine/caseDates'
import { behindAskKey } from '@shared/engine/morning'
import { ENERGY_ORDER_ASKED, keepText, morningKeep, type MorningKeepInput } from '@shared/engine/morningKeep'
import { seriesAnswerRaw } from '@shared/engine/series'
import { WORSE_DAY_ASKED } from '@shared/engine/worseDay'

const DATE = '2026-10-21'
const NONE: MorningKeepInput = { date: DATE, worseDay: false, behind: [], sessions: [], holidays: [], series: [], lighter: false, deadlines: [], energyOrder: false }

describe('„Zatwierdź” planu porannego – odpowiedzi „bez zmian” (D1076)', () => {
  it('żadnej karty: same słowa puste, nic do zapisania poza zatwierdzeniem', () => {
    expect(morningKeep(NONE)).toEqual({ parts: [], files: [] })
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
    expect(k.files.map((f) => f.date)).toEqual([DATE, '2026-10-26'])
    const today = k.files[0]!
    // Seven cards in today's file („Terminy” one card for its two sprawy), the holiday in its own.
    expect(today.edit(file)).toEqual({ raw: byCards, cards: 7 })
    // An answer kept before stays; no block added, none taken away.
    expect(today.edit(file).raw.asked).toMatchObject({ sideB: 'done' })
    expect(today.edit(file).raw.blocks).toEqual([])
    // A day without its file yet – made.
    expect(today.edit(null).raw).toMatchObject({ date: DATE })
    expect(k.files[1]!.edit(null)).toEqual({ raw: { schema: 1, date: '2026-10-26', asked: { holiday: 'yes' } }, cards: 1 })
  })

  it('tylko święto: pliku dzisiejszego nie ma na liście, sam plik dnia święta', () => {
    const k = morningKeep({ ...NONE, holidays: [{ date: '2026-10-26' }] })
    expect(k.files.map((f) => f.date)).toEqual(['2026-10-26'])
  })

  it('karta odpowiedziana w międzyczasie (zapis jej przycisku, inny komputer – opis jeszcze stary) zostaje przy swojej odpowiedzi: niezapisana, niepoliczona', () => {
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
    // Every card answered its other way – the file as the click finds it.
    let file = setSessionAnswer(dayRaw(null, DATE), 'ny', 'no')
    file = seriesAnswerRaw(file, DATE, 's1', false)
    file = setAsked(file, behindAskKey('2026-10-20', 'b'), 'done')
    file = setAsked(file, 'lighterDay', 'later')
    file = deadlineSkippedRaw(file, DATE, 't1')
    file = setAsked(file, deadlineAskKey('t2'), 'other')
    file = setAsked(file, ENERGY_ORDER_ASKED, 'arranged')
    file = { ...file, worseDay: { at: 1, earlierMin: 60 } }
    expect(k.files[0]!.edit(file)).toEqual({ raw: file, cards: 0 })
    // The holiday's sessions answered „Nie” – its „no” stays.
    const holiday = setAsked(dayRaw(null, '2026-10-26'), 'holiday', 'no')
    expect(k.files[1]!.edit(holiday)).toEqual({ raw: holiday, cards: 0 })
    // Only the session answered meanwhile: the rest written, the session's „Nie” kept, six cards.
    const one = k.files[0]!.edit(setSessionAnswer(dayRaw(null, DATE), 'ny', 'no'))
    expect(one.cards).toBe(6)
    expect(one.raw.sessions).toEqual({ ny: 'no' })
    expect(one.raw.asked).toMatchObject({ [WORSE_DAY_ASKED]: 'no', 'series:s1': 'yes', [ENERGY_ORDER_ASKED]: 'leave' })
    // One of „Terminy” skipped meanwhile: the other written, the card counted once.
    expect(morningKeep({ ...NONE, deadlines: ['t1', 't2'] }).files[0]!.edit(deadlineSkippedRaw(null, DATE, 't1')).cards).toBe(1)
  })
})
