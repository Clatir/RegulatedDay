/**
 * „Niezamknięte dni” (UX-PC-9, D1000): pod czterema przyciskami po jednym krótkim zdaniu, co wybór zrobi z planem, ocenami i passą;
 * „skutek:” → „co się zmieni:” (w karcie i w rytuale). Przyciski i ich działanie bez zmian.
 */
import { describe, expect, it } from 'vitest'
import { CHOICE_EFFECTS } from '@renderer/features/ritual/choiceEffects'
import { effectText, effectWords } from '@renderer/features/ritual/RitualPanel'
import { GLOSSARY } from '@renderer/features/help/glossary'

describe('Niezamknięte dni – co się zmieni (UX-PC-9, D1000)', () => {
  it('każdy z czterech wyborów ma jedno krótkie zdanie o skutku', () => {
    expect(Object.keys(CHOICE_EFFECTS).sort()).toEqual(['asWritten', 'fix', 'free', 'unknown'])
    for (const line of Object.values(CHOICE_EFFECTS)) {
      expect(line.length).toBeLessThan(180)
      expect(line).not.toContain('\n')
    }
  })

  it('zdania mówią o tym, co wybierasz: wiersze rytuału, passa, dzień poza grą, dzień bez danych', () => {
    expect(CHOICE_EFFECTS.asWritten).toContain('rytuału')
    expect(CHOICE_EFFECTS.fix).toMatch(/rytuał/)
    expect(CHOICE_EFFECTS.free).toMatch(/poza grą/)
    expect(CHOICE_EFFECTS.unknown).toMatch(/passę trzyma/)
  })

  it('„Nie pamiętam” (r3): dzień bez danych trzyma passę, do 2 takich dni w tygodniu; nie obiecuje przerwania', () => {
    expect(CHOICE_EFFECTS.unknown).toBe('Nie pamiętam – nic nie potwierdza; dzień zwykle bez danych i passę trzyma (do 2 takich dni w tygodniu); minuty pracy po granicy liczą się jak zwykle.')
    expect(CHOICE_EFFECTS.unknown).not.toContain('przerywają')
    expect(CHOICE_EFFECTS.unknown).not.toContain('nie przerywa')
  })

  it('hasło „co się zmieni” zawiera każde z czterech zdań (jedno źródło)', () => {
    const effect = GLOSSARY.find((t) => t.id === 'effect')!.text
    for (const line of Object.values(CHOICE_EFFECTS)) expect(effect).toContain(line)
  })
  it('„Jak zapisano” mówi o potwierdzeniu końca pracy i wierszach, nie o ✓; „Wolne” – bez nut, nie „bez ocen”', () => {
    expect(CHOICE_EFFECTS.asWritten).toContain('potwierdza koniec pracy (gdy praca ani prośba już nie trwa)')
    expect(CHOICE_EFFECTS.asWritten).not.toContain('✓')
    expect(CHOICE_EFFECTS.free).toContain('bez nut')
  })

  it('skutek rytuału nazywa się „co się zmieni”', () => {
    expect(effectText({ changes: [], forecast: false })).toBe('co się zmieni: bez zmian')
    expect(effectWords({ changes: [], forecast: true })).toBe('bez zmian (prognoza)')
    expect(effectText(undefined)).toBeNull()
  })
})
