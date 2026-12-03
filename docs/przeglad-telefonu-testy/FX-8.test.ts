// @vitest-environment jsdom
// Docelowy katalog: tests/mobile/ (np. tests/mobile/sync-failed-text.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/sync-failed-text.test.ts --reporter=dot
// Na fa5417cc pada (3/3):
//   AssertionError: expected '1 zmian do wysłania.' not to be '1 zmian do wysłania.' // Object.is equality
//   AssertionError: expected 'Zsynchronizowano o 10:15.' not to match /^Zsynchronizowano/
//   AssertionError: expected 'Konto i folderKonto: konto@example.co…' to contain 'zablokowany'
// FX-8: plik odmówiony przez OneDrive (T4081 – stan `idle` z `failed` i komunikatem) – `syncText` ignoruje `message`
// przy stanie `idle`, więc linia synchronizacji i Więcej → Telefon nie mówią o odmowie (przy odmowie pobrania –
// „Zsynchronizowano o …”). Asercje sprawdzają tylko, że odmowa jest widoczna; dokładny tekst – według decyzji użytkownika.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { PhoneSettings, syncText } from '../../src/mobile/app/PhoneSettings'

const MSG = 'Nie udało się zsynchronizować 1 pliku: requests/r2.json – Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.'
const FAILED = [{ rel: 'requests/r2.json', message: 'Plik jest zablokowany na OneDrive (otwarty gdzie indziej) – spróbuję ponownie.', error: new Error('423') }]
const LAST = '2026-12-03T09:15:00.000Z'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el?.remove()
})

describe('FX-8: plik, którego OneDrive nie przyjął (T4081 – stan idle z failed i komunikatem)', () => {
  it('wysyłanie odmówione: linia synchronizacji nie udaje zwykłego oczekiwania', () => {
    const t = syncText({ state: 'idle', pending: 1, message: MSG, lastSync: LAST })
    expect(t).not.toBe('1 zmian do wysłania.')
  })

  it('pobieranie odmówione (pending 0): linia nie mówi „Zsynchronizowano”', () => {
    const t = syncText({ state: 'idle', pending: 0, message: MSG, lastSync: LAST })
    expect(t).not.toMatch(/^Zsynchronizowano/)
  })

  it('ustawienia telefonu pokazują przyczynę odmowy', () => {
    usePhone.setState({ account: 'konto@example.com', busy: false, sync: { state: 'idle', pending: 1, lastSync: LAST, progress: null, copies: [], failed: FAILED as never, message: MSG } })
    el = document.createElement('div')
    document.body.appendChild(el)
    act(() => {
      root = createRoot(el!)
      root.render(createElement(PhoneSettings))
    })
    expect(el.textContent).toContain('zablokowany')
  })
})
