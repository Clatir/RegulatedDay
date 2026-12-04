// @vitest-environment jsdom
// P-22 (D839): a file OneDrive refused to take – the sync line and the phone settings say it (T4081: state `idle` with `failed` and a message).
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
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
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
    expect(t).not.toBe('Zmiany czekające na telefonie: 1.')
  })

  it('pobieranie odmówione (pending 0): linia nie mówi „Zsynchronizowano”', () => {
    const t = syncText({ state: 'idle', pending: 0, message: MSG, lastSync: LAST })
    expect(t).not.toMatch(/^Zsynchronizowano/)
  })

  it('ustawienia telefonu pokazują przyczynę odmowy', () => {
    usePhone.setState({ account: 'konto@example.com', busy: false, sync: { state: 'idle', pending: 1, lastSync: LAST, progress: null, copies: [], failed: FAILED as never, left: [], message: MSG } })
    el = document.createElement('div')
    document.body.appendChild(el)
    act(() => {
      root = createRoot(el!)
      root.render(createElement(PhoneSettings))
    })
    expect(el.textContent).toContain('zablokowany')
  })
})
