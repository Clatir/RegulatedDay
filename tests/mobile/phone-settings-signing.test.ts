// @vitest-environment jsdom
// D861 (review X-18): „Podpis ważny do …” in Więcej → Telefon – the expiry of AltStore's signature read at the start; red with what
// to do within its last day; none when not known (the browser, no profile).
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'

const H = 3_600_000
const host = { computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', signingExpiry: null as number | null, phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost(host as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  el = document.createElement('div')
  document.body.appendChild(el)
  usePhone.setState({ account: 'konto@example.com', folder: { id: 'A', name: 'Regulated Day', path: 'Dokumenty/Regulated Day' }, busy: false, sync: { state: 'idle', pending: 0, lastSync: null, message: null, progress: null, copies: [], failed: [], left: [] } })
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
  vi.useRealTimers()
})

const render = () =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(PhoneSettings))
  })
const line = () => el.querySelector('[data-testid="phone-signing"]')

describe('D861: „Podpis ważny do …” w Więcej → Telefon', () => {
  it('podpis znany: data i godzina; w ostatniej dobie – czerwona linia z AltStore; nieznany – bez linii', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-21T08:00:00Z'))
    host.signingExpiry = Date.parse('2026-10-24T12:30:00Z')
    render()
    expect(line()?.textContent).toBe('Podpis ważny do 24 października, 14:30')
    expect(line()?.className).not.toContain('text-rose')
    act(() => root?.unmount())
    host.signingExpiry = Date.now() + 5 * H
    render()
    expect(line()?.textContent).toContain('odśwież aplikację w AltStore')
    expect(line()?.className).toContain('text-rose')
    act(() => root?.unmount())
    host.signingExpiry = null
    render()
    expect(line()).toBeNull()
  })
})
