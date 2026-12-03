// @vitest-environment jsdom
// The phone's menu at the bottom (TEL4, D813; review TEL3 round 3): a screen tapped from „Więcej” or the phone's settings while the
// window already shows it only brings the window back – the day's new block, the way back („← Tydzień”) and the search's pick
// stay as they were; tapped on the window itself, „Dziś” brings today back as before.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { onLeaveBlockDraft, useUi } from '@renderer/store/ui'
import { closeSearch, useSearch } from '@renderer/features/search/searchStore'
import { usePhoneChrome } from '@renderer/store/phoneChrome'
import { goPage, setPhoneTab, showSearch, usePhoneTab } from '../../src/mobile/app/Shell'

let left: Mock<() => void>
let off: () => void

beforeEach(() => {
  left = vi.fn<() => void>()
  off = onLeaveBlockDraft(left)
})

afterEach(() => {
  off()
  usePhoneTab.setState({ tab: 'main' })
  closeSearch()
})

const FROM = { page: 'week', label: '← Tydzień' } as unknown as ReturnType<typeof useUi.getState>['from']
const PICK = { kind: 'block', id: 'b1' } as unknown as ReturnType<typeof useUi.getState>['pick']

describe('dolne menu telefonu: ekran, który okno już pokazuje (przegląd TEL3, runda 3)', () => {
  it('„Dziś” z „Więcej” przy oknie na „Dziś”: tylko wraca okno – dzień, szkic, powrót i wybór zostają', () => {
    useUi.setState({ page: 'today', day: '2026-10-20', from: FROM, pick: PICK })
    usePhoneTab.setState({ tab: 'more' })
    goPage('today')
    expect(usePhoneTab.getState().tab).toBe('main')
    expect(useUi.getState()).toMatchObject({ page: 'today', day: '2026-10-20', from: FROM, pick: PICK })
    expect(left).not.toHaveBeenCalled()
  })

  it('„Tydzień” z ustawień telefonu przy oknie na „Tygodniu”: tylko wraca okno', () => {
    useUi.setState({ page: 'week', from: FROM, pick: PICK })
    usePhoneTab.setState({ tab: 'phone' })
    goPage('week')
    expect(usePhoneTab.getState().tab).toBe('main')
    expect(useUi.getState()).toMatchObject({ page: 'week', from: FROM, pick: PICK })
    expect(left).not.toHaveBeenCalled()
  })

  it('inny ekran z „Więcej” – zmiana ekranu jak dotąd; „Dziś” na „Dziś” przy oknie na wierzchu – dzisiejszy dzień', () => {
    useUi.setState({ page: 'today', day: '2026-10-20', from: FROM, pick: PICK })
    usePhoneTab.setState({ tab: 'more' })
    goPage('stats')
    expect(useUi.getState()).toMatchObject({ page: 'stats', from: null, pick: null })
    expect(left).toHaveBeenCalledTimes(1)
    useUi.setState({ page: 'today', day: '2026-10-20' })
    goPage('today')
    expect(useUi.getState()).toMatchObject({ page: 'today', day: null })
    expect(left).toHaveBeenCalledTimes(2)
  })
})

describe('„Szukaj” w dolnym menu (D823)', () => {
  it('z „Więcej” i z ustawień telefonu: okno na wierzch i paleta otwarta; ekran okna się nie zmienia', () => {
    for (const tab of ['more', 'phone'] as const) {
      closeSearch()
      useUi.setState({ page: 'week', from: FROM, pick: PICK })
      usePhoneTab.setState({ tab })
      showSearch()
      expect(usePhoneTab.getState().tab).toBe('main')
      expect(useSearch.getState().open).toBe(true)
      expect(useUi.getState()).toMatchObject({ page: 'week', from: FROM, pick: PICK })
    }
  })
})

describe('wyjście z okna kończy tryb „Zaznacz” (D871)', () => {
  it('okno → „Więcej” albo „Telefon”: sygnał wyjścia (`left`) raz na wyjście; zmiany między nimi i powrót do okna – bez sygnału', () => {
    usePhoneTab.setState({ tab: 'main' })
    const before = usePhoneChrome.getState().left
    setPhoneTab('more')
    expect(usePhoneChrome.getState().left).toBe(before + 1)
    setPhoneTab('phone')
    expect(usePhoneChrome.getState().left).toBe(before + 1)
    goPage('today')
    expect(usePhoneChrome.getState().left).toBe(before + 1)
    setPhoneTab('phone')
    expect(usePhoneChrome.getState().left).toBe(before + 2)
  })
})
