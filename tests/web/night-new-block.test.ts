/**
 * D1086, D1087: a new block of „Dziś” at night, when no free place for its whole length is left before 04:00 – as in „Tydzień”
 * (`freeHourStart`): it ends at 04:00 at the latest, so it stays on the axis, but never starts before now (D1087) – in the last hour
 * it starts at the next quarter (after 03:45 – the minute now, T6257) and runs past 04:00. One rule of the nearest free place for
 * „+ Blok”, Ctrl+N, Ctrl K „Nowy blok” and the phone (`freshPlace`), the hour „Zaplanuj…” proposes (`nextFreeStart` – `caseFreeStart`,
 * `groupFreeStart`) and „Tydzień” / „3 dni” / the calendar (`freeHourStart`). The latest start is counted on the clock (T6258).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LOGICAL_DAY_END_MIN, ownLogicalMinuteOf, placeLogical, resolveLogical } from '@shared/time/day'
import { newBlockStart } from '@shared/engine/planEdit'
import { latestNewStart, nextFreeStart, startSearchFrom } from '@renderer/features/cases/casesUi'
import { freshPlace } from '@renderer/features/today/blockDraft'
import { freeHourStart } from '@renderer/features/week/weekNew'
import { minuteUp, slotGone } from '@renderer/features/cases/gapSlots'
import { timingAt } from '@renderer/features/templates/applyDays'
import { block, lm, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-13'
/** The night the clock goes forward (28.03.2027 02:00 → 03:00): the logical day 27.03 has 1380 minutes. */
const SPRING = '2027-03-27'

/** A day whose foreground is taken until 04:00: a block of the evening runs into the night. */
const fullNight = () => new Scenario({ date: DATE, plan: [block({ id: 'n', cat: 'analiza', at: '22:00', min: 360, origin: 'user' })] })
const todayAt = (day: Scenario, hm: string) => ({ isToday: true, nowMin: lm(hm), wakeMin: day.snapshot.wakeMin })

describe('D1086: nowy blok w nocy kończy się najpóźniej o 04:00 (jak w „Tygodniu”)', () => {
  it('ostatni start nowego bloku – tak, by skończył się o 04:00', () => {
    expect(latestNewStart(DATE, 60)).toBe(LOGICAL_DAY_END_MIN - 60)
    expect(latestNewStart(DATE, 30)).toBe(lm('03:30'))
  })

  it('noc zmiany czasu na letni (T6258): blok 90 min najpóźniej o 01:30, nie w pominiętej godzinie 02:30', () => {
    expect(latestNewStart(SPRING, 90)).toBe(lm('01:30'))
    expect(latestNewStart(SPRING, 60)).toBe(lm('03:00'))
    const where = { isToday: true, nowMin: lm('23:30'), wakeMin: lm('06:00'), date: SPRING }
    expect(freeHourStart([{ startMin: lm('22:00'), endMin: LOGICAL_DAY_END_MIN }], where, 90)).toBe(lm('01:30'))
  })

  it('„+ Blok” / Ctrl+N o 01:30, dzień zajęty do 04:00: blok 03:00–04:00, nie „03:58 +1”', () => {
    const day = fullNight()
    const state = day.state('01:30')
    const place = freshPlace(state, todayAt(day, '01:30'), state.settings.categories)
    expect(place.durationMin).toBe(60)
    expect(place.startMin).toBe(lm('03:00'))
    expect(place.startMin + place.durationMin).toBe(LOGICAL_DAY_END_MIN)
  })

  it('ta sama godzina co okienko nowego bloku w „Tygodniu” (jedna reguła)', () => {
    const day = fullNight()
    const busy = [{ startMin: lm('22:00'), endMin: LOGICAL_DAY_END_MIN }]
    for (const [now, want] of [['01:30', '03:15'], ['03:30', '03:30']] as const) {
      const where = todayAt(day, now)
      const week = freeHourStart(busy, { ...where, date: DATE }, 45)
      expect(nextFreeStart(day.state(now), where, 45)).toBe(week)
      expect(week).toBe(lm(want))
    }
  })
})

describe('D1087: nowy blok nigdy nie zaczyna się przed „teraz”', () => {
  it('o 03:30 bez miejsca do 04:00: blok od 03:30 i wychodzi poza 04:00 (nie 03:00 – byłby wstecz)', () => {
    const day = fullNight()
    const state = day.state('03:30')
    const place = freshPlace(state, todayAt(day, '03:30'), state.settings.categories)
    expect(place.startMin).toBe(lm('03:30'))
    expect(place.durationMin).toBe(60)
  })

  it('pusta noc o 03:30: blok godzinny i półgodzinny od następnego kwadransa (03:30)', () => {
    const day = new Scenario({ date: DATE, plan: [] })
    const state = day.state('03:30')
    expect(nextFreeStart(state, todayAt(day, '03:30'), 60)).toBe(lm('03:30'))
    expect(nextFreeStart(state, todayAt(day, '03:30'), 30)).toBe(lm('03:30'))
  })

  it('po 03:45 (następny kwadrans to już 04:00) – od następnej pełnej minuty (T6257)', () => {
    const day = new Scenario({ date: DATE, plan: [] })
    expect(nextFreeStart(day.state('03:50'), todayAt(day, '03:50'), 60)).toBe(lm('03:50'))
    expect(freeHourStart([], { ...todayAt(day, '03:50'), date: DATE }, 60)).toBe(lm('03:50'))
    // 03:50:40 – 03:51, not 03:50 (that minute has begun – a free place starting there is gone, `minuteUp`).
    const late = { ...todayAt(day, '03:50'), nowMin: lm('03:50') + 40 / 60 }
    expect(nextFreeStart(day.state('03:50'), late, 60)).toBe(lm('03:51'))
    expect(freeHourStart([], { ...late, date: DATE }, 60)).toBe(lm('03:51'))
  })

  it('„dziś” siatki jeszcze bez nowego dnia o 04:00:30 – blok zostaje w swoim dniu (najpóźniej 03:59), nie znika przy odczycie', () => {
    const where = { isToday: true, nowMin: LOGICAL_DAY_END_MIN + 0.5, wakeMin: lm('06:00'), date: DATE }
    expect(freeHourStart([], where, 60)).toBe(LOGICAL_DAY_END_MIN - 1)
  })

  it('długa grupa w „Zaplanuj…” wieczorem (8 h o 21:00): od 21:00, nie wcześniej', () => {
    const day = new Scenario({ date: DATE, plan: [] })
    const state = day.state('20:55')
    expect(nextFreeStart(state, todayAt(day, '20:55'), 8 * 60)).toBe(lm('21:00'))
  })

  it('długość ponad dobę: od następnego kwadransa, nigdy przed początkiem dnia (240)', () => {
    const day = new Scenario({ date: DATE, plan: [] })
    expect(nextFreeStart(day.state('10:07'), todayAt(day, '10:07'), 1500)).toBe(lm('10:15'))
    expect(freeHourStart([], { isToday: false, nowMin: 0, wakeMin: lm('07:00'), date: DATE }, 1500)).toBe(lm('08:00'))
  })
})

describe('reszta bez zmian', () => {
  it('w dzień: wolne miejsce po blokach, jak dotąd', () => {
    const day = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'analiza', at: '08:00', min: 120, origin: 'user' })] })
    const state = day.state('08:05')
    const where = todayAt(day, '08:05')
    const before = newBlockStart(state, startSearchFrom(where), 60)
    expect(before).toBeGreaterThanOrEqual(lm('10:00'))
    expect(nextFreeStart(state, where, 60)).toBe(before)
  })

  it('inny dzień zajęty od pobudki do 04:00 (propozycja „Zaplanuj…” na jutro): koniec o 04:00', () => {
    const day = new Scenario({ date: DATE, plan: [block({ id: 'w', cat: 'analiza', at: '06:00', min: 22 * 60, origin: 'user' })] })
    const state = day.state('05:00')
    const where = { isToday: false, nowMin: 0, wakeMin: day.snapshot.wakeMin }
    expect(nextFreeStart(state, where, 90)).toBe(LOGICAL_DAY_END_MIN - 90)
  })
})

describe('CZ-1: noc cofnięcia zegara – druga 02:30 to „teraz” 03:00 dla nowego bloku (D1087, T585)', () => {
  const AUTUMN = '2026-10-24'
  const second0230 = () => {
    const r = resolveLogical(AUTUMN, lm('02:30'))
    return r.ok ? r.other! : 0
  }

  it('nextFreeStart, freeHourStart i freshPlace o drugiej 02:30 nie stawiają bloku godzinę wstecz – najwcześniej 03:00', () => {
    const now = second0230()
    const day = new Scenario({ date: AUTUMN, plan: [] })
    const w = { isToday: true, nowMin: ownLogicalMinuteOf(AUTUMN, now), wakeMin: day.snapshot.wakeMin }
    for (const start of [nextFreeStart(day.stateAt(now), w, 60), freeHourStart([], { ...w, date: AUTUMN }, 60), freshPlace(day.stateAt(now), w, day.settings.categories, 'inne').startMin]) {
      expect(placeLogical(AUTUMN, start)).toBeGreaterThanOrEqual(now)
      expect(start).toBe(lm('03:00'))
    }
  })

  it('„Zaplanuj…” (D659) i szablon „od teraz” / „minione” (D546): o drugiej 02:30 „teraz” to 03:00 – miejsce 02:40 minione, minuta „teraz” 1620', () => {
    const now = second0230()
    expect(minuteUp(AUTUMN, now)).toBe(lm('03:00'))
    expect(slotGone({ date: AUTUMN, startMin: lm('02:40') }, AUTUMN, now)).toBe(true)
    expect(slotGone({ date: AUTUMN, startMin: lm('03:00') }, AUTUMN, now)).toBe(false)
    expect(timingAt({ hours: 'plan', past: 'done' }, now)).toEqual({ hours: 'plan', past: 'done', today: AUTUMN, nowMin: lm('03:00'), at: now })
    // The first pass: as the clock shows it.
    expect(minuteUp(AUTUMN, placeLogical(AUTUMN, lm('02:30')))).toBe(lm('02:30'))
  })

  it('każde miejsce okna, które liczy „teraz” do startu albo porównania ze startem, bierze ownLogicalMinuteOf', () => {
    const files = ['today/TodayPage.tsx', 'cases/CasesPage.tsx', 'cases/PlanGroupDialog.tsx', 'week/weekCaseDrop.ts', 'week/DayGrid.tsx', 'calendar/CalendarPage.tsx', 'week/weekMove.ts']
    for (const f of files) {
      const text = readFileSync(`src/renderer/features/${f}`, 'utf8')
      expect(text, f).not.toMatch(/nowMin: (isToday \? )?logicalMinuteOf\(/)
      expect(text, f).not.toMatch(/aheadDropOk\([^)]*, logicalMinuteOf\(/)
      expect(text, f).not.toMatch(/(daySwap|weekSwap)\([^]*?logicalMinuteOf\(\w+, Date\.now\(\)\)/)
    }
  })
})
