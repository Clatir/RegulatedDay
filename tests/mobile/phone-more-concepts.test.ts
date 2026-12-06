// @vitest-environment jsdom
/**
 * „Więcej” → „Jak to działa” (UX-TEL-17, D1002): pozycja otwiera ten sam słownik co F1 na komputerze; okno wraca na ekran, bo jego
 * `HelpHost` stoi w oknie głównym, schowanym pod „Więcej”. Układ „Więcej” bez zmian – tylko jedna pozycja.
 */
import { describe, expect, it } from 'vitest'
import { useHelp, closeHelp } from '@renderer/store/help'
import { MORE_CONCEPTS_LABEL, openConceptsFromMore, usePhoneTab } from '../../src/mobile/app/Shell'

describe('„Więcej” → „Jak to działa” (D1002)', () => {
  it('pozycja ma nazwę słownika', () => {
    expect(MORE_CONCEPTS_LABEL).toBe('Jak to działa')
  })

  it('otwiera słownik na oknie głównym (z „Więcej” okno jest ukryte)', () => {
    usePhoneTab.setState({ tab: 'more' })
    closeHelp()
    openConceptsFromMore()
    expect(usePhoneTab.getState().tab).toBe('main')
    expect(useHelp.getState().open).toBe('concepts')
    closeHelp()
  })
})
