// @vitest-environment jsdom
/**
 * „Więcej” → „Jak to działa” (UX-TEL-17, D1002): pozycja otwiera ten sam słownik co F1 na komputerze; okno wraca na ekran, bo jego
 * `HelpHost` stoi w oknie głównym, schowanym pod „Więcej”. Układ „Więcej” bez zmian – tylko jedna pozycja.
 */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { rdFrom } from '@shared/model/rd'
import { useData } from '@renderer/store/data'
import { useHelp, closeHelp } from '@renderer/store/help'
import { MORE_CONCEPTS_LABEL, MoreScreen, openConceptsFromMore, usePhoneTab } from '../../src/mobile/app/Shell'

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

describe('„Więcej” bez ekranów schowanych w „Czego nie używasz?” (D1130)', () => {
  it('„Rutyny”, „Pokój” i „Statystyki” znikają z listy, reszta w tej samej kolejności; włączone wracają od razu', async () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    const items = () => [...host.querySelectorAll('[data-testid="more-list"] [data-testid]')].map((b) => b.getAttribute('data-testid'))
    try {
      await act(async () => root.render(createElement(MoreScreen)))
      const all = items()
      const gone = ['phone-more-routines', 'phone-more-room', 'phone-more-stats']
      expect(all).toEqual(expect.arrayContaining(gone))
      await act(async () => useData.setState({ rd: rdFrom({ general: { features: { routines: false, room: false, stats: false } } }) }))
      expect(items()).toEqual(all.filter((x) => !gone.includes(x!)))
      await act(async () => useData.setState({ rd: rdFrom({}) }))
      expect(items()).toEqual(all)
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })
})
