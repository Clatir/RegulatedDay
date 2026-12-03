// @vitest-environment jsdom
// D873 (FX-9, X-11, T4601): the phone's words about changes in the right Polish form; D876 (FX-19, U-11, X-20, T4602): „Anuluj” at the armed
// „Wyloguj”, and the screen's name in the messages that send the user to it.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { signOut, usePhone } from '../../src/mobile/phone'
import { PhoneSettings, syncText } from '../../src/mobile/app/PhoneSettings'
import { changesGo, changesLost, changesText, changesWait, changesWhich, filesOf, waitingChanges } from '../../src/mobile/changeText'

const state = vi.hoisted(() => ({ pending: 0 }))
vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signOut: vi.fn(async () => undefined),
  pendingChanges: () => state.pending
}))

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined } as unknown as PhoneHost)
})
let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  el = document.createElement('div')
  document.body.appendChild(el)
  vi.clearAllMocks()
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
})
const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const SYNC = { pending: 0, lastSync: null, progress: null, copies: [], failed: [], left: [] }
/** The settings stand over an open folder (`SignOutButton` asks only with a copy on the phone, D835). */
const FOLDER = { id: 'A', name: 'Regulated Day', path: 'Dokumenty/Regulated Day' }

describe('odmiana „zmiana” (D873)', () => {
  it('1 zmiana, 2 zmiany, 5 zmian, 12 zmian, 22 zmiany', () => {
    expect([1, 2, 5, 12, 22].map(changesText)).toEqual(['1 zmiana', '2 zmiany', '5 zmian', '12 zmian', '22 zmiany'])
  })
  it('czasownik i „której” zgodne z liczbą', () => {
    expect([1, 2, 5].map(changesWait)).toEqual(['1 zmiana czeka', '2 zmiany czekają', '5 zmian czeka'])
    expect([1, 2, 5].map(waitingChanges)).toEqual(['czeka 1 zmiana', 'czekają 2 zmiany', 'czeka 5 zmian'])
    expect([1, 3, 5].map(changesLost)).toEqual(['1 zmiana przepadnie', '3 zmiany przepadną', '5 zmian przepadnie'])
    expect([1, 2].map(changesWhich)).toEqual(['której', 'których'])
    expect([1, 2].map(changesGo)).toEqual(['przepadnie', 'przepadną'])
    expect([1, 2, 5].map(filesOf)).toEqual(['pliku', 'plików', 'plików'])
  })
  it('linia synchronizacji', () => {
    // In rest the count stands after a colon – one form for any number (T4658, `waitingText`): never „1 zmian”.
    const idle = (pending: number) => syncText({ state: 'idle', pending, message: null, lastSync: null })
    expect([1, 2, 5].map(idle)).toEqual(['Zmiany czekające na telefonie: 1.', 'Zmiany czekające na telefonie: 2.', 'Zmiany czekające na telefonie: 5.'])
    expect(syncText({ state: 'offline', pending: 5, message: null, lastSync: null })).toBe('Bez sieci – 5 zmian czeka na telefonie.')
    expect(syncText({ state: 'offline', pending: 1, message: null, lastSync: null })).toBe('Bez sieci – 1 zmiana czeka na telefonie.')
    expect(syncText({ state: 'offline', pending: 3, message: null, lastSync: null })).toBe('Bez sieci – 3 zmiany czekają na telefonie.')
  })
  it('„Wyloguj – N … przepadnie” w ustawieniach', () => {
    usePhone.setState({ account: 'konto@example.com', folder: FOLDER, busy: false, sync: { ...SYNC, state: 'idle', message: null } })
    state.pending = 2
    act(() => {
      root = createRoot(el)
      root.render(createElement(PhoneSettings))
    })
    act(() => byId('phone-signout')!.click())
    expect(byId('phone-signout-confirm')?.textContent).toBe('Wyloguj – 2 zmiany przepadną')
  })
})

describe('„Anuluj” przy potwierdzeniu wylogowania (D876)', () => {
  it('uzbrojone „Wyloguj” ma „Anuluj”, które je rozbraja bez wylogowania', () => {
    state.pending = 0
    usePhone.setState({ account: 'konto@example.com', folder: FOLDER, busy: false, sync: { ...SYNC, state: 'idle', message: null } })
    act(() => {
      root = createRoot(el)
      root.render(createElement(PhoneSettings))
    })
    expect(byId('phone-signout-cancel')).toBeNull()
    act(() => byId('phone-signout')!.click())
    expect(byId('phone-signout-confirm')).not.toBeNull()
    expect(byId('phone-signout-cancel')?.textContent).toBe('Anuluj')
    act(() => byId('phone-signout-cancel')!.click())
    expect(byId('phone-signout-confirm')).toBeNull()
    expect(byId('phone-signout')).not.toBeNull()
    expect(signOut).not.toHaveBeenCalled()
  })
})
