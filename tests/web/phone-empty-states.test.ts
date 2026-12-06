/**
 * Puste stany telefonu (UX-TEL-16, D1001): puste „Sprawy” bez skrótu Win+Alt+N (na telefonie – „+” na dole); pusty „Dziś” mówi, jak dodać
 * pierwszy blok; puste „Statystyki” słowami interfejsu, nie silnika. Komputer zostaje ze skrótem.
 */
import { describe, expect, it } from 'vitest'
import { CASES_EMPTY_WHY, CASES_EMPTY_WHY_PHONE } from '@renderer/features/cases/casesLogic'
import { COMPACT_EMPTY_DAY_HINT } from '@renderer/features/today/TodayPage'
import { PLAIN_NO_DAYS_TEXT, tooLittle } from '@renderer/features/stats/statsView'

describe('puste stany telefonu (UX-TEL-16, D1001)', () => {
  it('puste „Sprawy”: telefon wskazuje „+” na dole, komputer – skrót', () => {
    expect(CASES_EMPTY_WHY_PHONE).not.toContain('Win+Alt+N')
    expect(CASES_EMPTY_WHY_PHONE).toContain('przyciskiem „+” na dole')
    expect(CASES_EMPTY_WHY).toContain('Win+Alt+N')
  })

  it('pusty „Dziś”: jak dodać pierwszy blok', () => {
    expect(COMPACT_EMPTY_DAY_HINT).toContain('Dotknij kolumny godzin')
    expect(COMPACT_EMPTY_DAY_HINT).toContain('„+ Blok”')
    expect(COMPACT_EMPTY_DAY_HINT).toContain('pierwszy blok')
  })

  it('puste „Statystyki” na telefonie: bez „zamrożony” i „okno korekty”', () => {
    const none = { enough: false, days: 0, unreadable: 0 }
    expect(tooLittle(none, 5, true)).toBe(PLAIN_NO_DAYS_TEXT)
    expect(PLAIN_NO_DAYS_TEXT).not.toMatch(/zamrożon|korekty|silnik/)
    // r1: a few frozen days too – the words of the window, no „zamrożony” (the phone's own text).
    const few = tooLittle({ enough: false, days: 2, unreadable: 0 }, 5, true)!
    expect(few).toContain('dni liczone')
    expect(few).toContain('najpóźniej w ciągu 3 dni')
    expect(few).not.toMatch(/zamrożon|korekty|potwierdz/)
    // Komputer bez zmian.
    expect(tooLittle(none, 5)).toContain('zamrożonego dnia')
  })
})