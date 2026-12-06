/**
 * Licznik próśb w „Sprawach” (UX-PC-8, D999): „Prośby – dziś: 0 · w tym tygodniu: 3 (1 h) · Ania: 3 (1 h)” – to samo słowo i ta sama
 * linia na komputerze i telefonie; osoba bez wpisanej mówi „bez osoby” (D1003).
 */
import { describe, expect, it } from 'vitest'
import { countersLine, countText } from '@renderer/features/cases/requestCounts'

const names: Record<string, string> = { ania: 'Ania', bartek: 'Bartek' }
const nameOf = (id: string) => names[id] ?? id

describe('licznik próśb (UX-PC-8, D999)', () => {
  it('linia jak w raporcie: słowo „Prośby”, dziś, w tym tygodniu, osoby po imieniu', () => {
    const line = countersLine(
      { today: { count: 0, minutes: 0 }, week: { count: 3, minutes: 60 }, byPerson: { ania: { count: 3, minutes: 60 } } },
      nameOf
    )
    expect(line).toBe('Prośby – dziś: 0 · w tym tygodniu: 3 (1 h) · Ania: 3 (1 h)')
  })

  it('zero bez minut; osoba „?” – „bez osoby”, na końcu; osoby po nazwie', () => {
    const line = countersLine(
      { today: { count: 1, minutes: 20 }, week: { count: 4, minutes: 95 }, byPerson: { '?': { count: 1, minutes: 5 }, bartek: { count: 1, minutes: 20 }, ania: { count: 2, minutes: 70 } } },
      nameOf
    )
    expect(line).toBe('Prośby – dziś: 1 (20 min) · w tym tygodniu: 4 (1 h 35 min) · Ania: 2 (1 h 10 min) · Bartek: 1 (20 min) · bez osoby: 1 (5 min)')
  })

  it('countText: bez minut przy zerze', () => {
    expect(countText({ count: 0, minutes: 0 })).toBe('0')
    expect(countText({ count: 2, minutes: 35 })).toBe('2 (35 min)')
  })
})
