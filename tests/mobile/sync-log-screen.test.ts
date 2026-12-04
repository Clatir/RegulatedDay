// @vitest-environment jsdom
// D840 (P-16): „Dziennik synchronizacji” w Więcej → „Telefon i synchronizacja” – zwinięty, wpisy od najnowszego, „Kopiuj” daje
// cały dziennik do schowka (z wersją i telefonem na początku).
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { useSyncLog } from '../../src/mobile/syncLog'

let copied: string[]
let root: Root | null = null
let el: HTMLElement

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({
    computerId: 'iphone-a1b2c3',
    notifyOn: true,
    appVersion: '1.48.0',
    phoneOut: { on: () => () => undefined },
    setNotify: async () => undefined,
    // The settings read iOS's permission as they open (D842, TELN3).
    refreshNoticePermission: () => undefined,
    api: { copyText: async (t: string) => void copied.push(t) }
  } as unknown as PhoneHost)
})

beforeEach(() => {
  copied = []
  el = document.createElement('div')
  document.body.appendChild(el)
  usePhone.setState({ account: 'konto@example.com', busy: false, sync: { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [], left: [] } })
})

afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
  useSyncLog.setState({ entries: [] })
})

const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('Dziennik synchronizacji (D840)', () => {
  it('zwinięty, z liczbą wpisów; lista od najnowszego; „Kopiuj” – cały dziennik do schowka', async () => {
    useSyncLog.setState({
      entries: [
        { at: new Date(2026, 11, 3, 10, 0, 0).getTime(), text: 'Graph 400 invalidRequest – bad', count: 1 },
        { at: new Date(2026, 11, 3, 10, 5, 0).getTime(), text: 'brak połączenia – Load failed', count: 3 }
      ]
    })
    act(() => {
      root = createRoot(el)
      root.render(createElement(PhoneSettings))
    })
    expect(byId('phone-sync-log')?.hasAttribute('open')).toBe(false)
    expect(byId('phone-sync-log-toggle')?.textContent).toBe('Dziennik synchronizacji (2)')
    const items = [...el.querySelectorAll('[data-testid="phone-sync-log-list"] li')].map((li) => li.textContent)
    expect(items).toEqual(['2026-12-03 10:05:00 · brak połączenia – Load failed (×3)', '2026-12-03 10:00:00 · Graph 400 invalidRequest – bad'])
    await act(async () => byId('phone-sync-log-copy')!.click())
    expect(copied).toEqual(['Regulated Day 1.48.0 · iphone-a1b2c3\n2026-12-03 10:05:00 · brak połączenia – Load failed (×3)\n2026-12-03 10:00:00 · Graph 400 invalidRequest – bad\n'])
    expect(byId('phone-sync-log-copied')?.textContent).toBe('Skopiowano dziennik.')
  })

  it('pusty dziennik: „Brak błędów synchronizacji”, „Kopiuj” nieczynne', () => {
    act(() => {
      root = createRoot(el)
      root.render(createElement(PhoneSettings))
    })
    expect(byId('phone-sync-log-toggle')?.textContent).toBe('Dziennik synchronizacji (0)')
    expect((byId('phone-sync-log-copy') as HTMLButtonElement).disabled).toBe(true)
  })
})
