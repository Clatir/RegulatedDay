// @vitest-environment jsdom
// „Wersja ekranów” in Więcej → Telefon (D833): „Wersja ekranów: X (pobrana) / wbudowana Y”, „Aktualizuj automatycznie” (on by default),
// „Sprawdź teraz”, the state of the check; with the placeholder key – only a line about AltStore; in the browser – nothing.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { startWebUpdate, useWebUpdate, type WebNativeState } from '../../src/mobile/webUpdate'

const host = { computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.51.0', signingExpiry: null, phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined }
const base: WebNativeState = { enabled: true, test: false, auto: true, native: '1.50.0', builtin: '1.50.0', running: '1.51.0', current: '1.51.0', trial: null, suspect: null, bad: [], failed: null }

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
  useWebUpdate.setState({ native: null, status: { kind: 'idle' }, busy: false })
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
})

const render = () =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(PhoneSettings))
  })
const q = (id: string) => el.querySelector(`[data-testid="${id}"]`)

describe('D833: „Wersja ekranów” w Więcej → Telefon', () => {
  it('bez aktualizacji na tej platformie (przeglądarka) – nic', () => {
    render()
    expect(q('phone-web-update')).toBeNull()
  })

  it('pobrana i wbudowana, przełącznik włączony, „Sprawdź teraz” sprawdza; stan sprawdzenia pod spodem', async () => {
    const calls: string[] = []
    let s = { ...base }
    startWebUpdate({
      web: {
        state: async () => s,
        check: async () => {
          calls.push('check')
          return { manifest: { version: '1.52.0', minNative: '1.52.0', size: 10, sha256: 'a'.repeat(64) } }
        },
        install: async () => ({ error: 'network' }),
        boot: async () => ({}),
        setAuto: async (on) => {
          calls.push(`auto ${on}`)
          s = { ...s, auto: on }
        }
      },
      kv: { get: async () => null, set: async () => undefined, remove: async () => undefined },
      onForeground: () => undefined,
      watchPhase: () => () => undefined,
      notify: () => undefined
    })
    await vi.waitFor(() => expect(useWebUpdate.getState().native).not.toBeNull())
    render()
    expect(q('phone-web-version')?.textContent).toBe('Wersja ekranów: 1.51.0 (pobrana) / wbudowana 1.50.0')
    expect(q('phone-web-auto')?.getAttribute('aria-checked')).toBe('true')
    await act(async () => (q('phone-web-check') as HTMLButtonElement).click())
    await vi.waitFor(() => expect(q('phone-web-status')?.textContent).toBe('Nowa wersja 1.52.0 wymaga aktualizacji w AltStore (My Apps → Update).'))
    expect(calls).toEqual(['check'])
    await act(async () => (q('phone-web-auto') as HTMLButtonElement).click())
    await vi.waitFor(() => expect(q('phone-web-auto')?.getAttribute('aria-checked')).toBe('false'))
    expect(calls).toEqual(['check', 'auto false'])
    expect((q('phone-web-check') as HTMLButtonElement).disabled).toBe(true)
    expect(q('phone-web-update')?.textContent).toContain('od następnego uruchomienia używa wersji wbudowanej')
  })

  it('wersja, która nie wstała – własny wiersz obok stanu sprawdzenia, dopóki część natywna ją podaje (T4534)', () => {
    useWebUpdate.setState({ native: { ...base, running: '1.50.5', current: '1.50.5', failed: '1.51.0', bad: ['1.51.0'] }, status: { kind: 'current' } })
    render()
    expect(q('phone-web-failed')?.textContent).toBe('Wersja 1.51.0 nie uruchomiła się na tym telefonie – działa poprzednia; telefon poczeka na następną.')
    expect(q('phone-web-status')?.textContent).toBe('Ekrany są aktualne.')
    // The check's own „bad” of the same version – said once.
    act(() => useWebUpdate.setState({ status: { kind: 'bad', version: '1.51.0' } }))
    expect(q('phone-web-failed')).not.toBeNull()
    expect(q('phone-web-status')).toBeNull()
    act(() => useWebUpdate.setState({ native: { ...base, failed: null } }))
    expect(q('phone-web-failed')).toBeNull()
  })

  it('klucz-zaślepka – linia wersji i informacja o AltStore, bez przełącznika i przycisku', () => {
    useWebUpdate.setState({ native: { ...base, enabled: false, running: null, current: null } })
    render()
    expect(q('phone-web-version')?.textContent).toBe('Wersja ekranów: 1.50.0 (wbudowana)')
    expect(q('phone-web-off')?.textContent).toContain('AltStore')
    expect(q('phone-web-auto')).toBeNull()
    expect(q('phone-web-check')).toBeNull()
  })
})
