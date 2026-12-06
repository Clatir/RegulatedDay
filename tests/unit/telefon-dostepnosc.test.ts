// Paczka H (D1005): krótsze formy daty w wierszu dnia telefonu.
import { describe, expect, it } from 'vitest'
import { dayTitleShorter, WEEKDAY_ABBR } from '@shared/format'

describe('dayTitleShorter (D1005): krótsze formy nagłówka dnia', () => {
  it('dziś: „Dziś, niedz. 6.12”, potem „Dziś 6.12”', () => {
    // 2026-12-06 to niedziela.
    expect(dayTitleShorter('2026-12-06', true)).toEqual(['Dziś, niedz. 6.12', 'Dziś 6.12'])
  })
  it('inny dzień: „sob. 5.12”, potem „5.12”; bez zer wiodących', () => {
    expect(dayTitleShorter('2026-12-05', false)).toEqual(['sob. 5.12', '5.12'])
    expect(dayTitleShorter('2026-03-02', false)).toEqual(['pon. 2.3', '2.3'])
  })
  it('skróty dni tygodnia mają kropkę i jest ich siedem', () => {
    expect(WEEKDAY_ABBR).toHaveLength(7)
    expect(WEEKDAY_ABBR[6]).toBe('niedz.')
  })
})
