// @vitest-environment jsdom
// The phone's screens of the connection (TEL3, review round 1): the sign-in expired (`sync.state === 'auth'`) – „Zaloguj
// ponownie” in the phone's settings (the sync line leads there); another folder while changes made here could not go up –
// asked with their number before they are lost; „Wróć” from the folder's screen to the folder open.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { FoundFolder } from '../../src/mobile/sync/folders'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { backToFolder, chooseFolder, signIn, usePhone } from '../../src/mobile/phone'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'
import { FirstSyncScreen, FolderScreen } from '../../src/mobile/app/Connect'

vi.mock('../../src/mobile/phone', async (orig) => ({
  ...(await orig<typeof import('../../src/mobile/phone')>()),
  signIn: vi.fn(async () => true),
  chooseFolder: vi.fn(async () => true),
  backToFolder: vi.fn(),
  searchFolders: vi.fn(async () => undefined)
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

const render = (screen: FunctionComponent) =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(screen))
  })

const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const SYNC = { pending: 0, lastSync: null, progress: null, copies: [], failed: [], left: [] }
const folder = (id: string, path: string): FoundFolder => ({ id, name: path.split('/').pop()!, path, devices: [], settingsRead: true })

describe('ekrany połączenia telefonu (przegląd TEL3)', () => {
  it('logowanie wygasło (stan „auth”): ustawienia mówią stan bez odsyłania do „Ustawień telefonu”; przycisk logowania ma baner u góry (D867)', () => {
    usePhone.setState({ account: 'konto@example.com', busy: false, sync: { ...SYNC, state: 'auth', message: 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.' } })
    render(PhoneSettings)
    expect(byId('phone-sync-text')?.textContent).toBe('Logowanie do OneDrive wygasło – zaloguj się ponownie.')
    expect(byId('phone-signin-again')).toBeNull()
    expect(signIn).not.toHaveBeenCalled()
  })

  it('folder otwarty zapamiętany z identyfikatorem wielkimi literami: na liście zaznaczony ten sam (T4373)', () => {
    const a = folder('d4648f06c91d9d3d!1', 'Dokumenty/Regulated Day')
    const b = folder('d4648f06c91d9d3d!2', 'Archiwum/RD stary')
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'D4648F06C91D9D3D!1', name: a.name, path: a.path }, found: [a, b], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state: 'idle', message: null } })
    render(FolderScreen)
    expect(byId('phone-folder-0')?.getAttribute('aria-pressed')).toBe('true')
    expect(byId('phone-folder-1')?.getAttribute('aria-pressed')).toBe('false')
  })

  it('inny folder z niewysłanymi zmianami: liczba zmian i „Połącz – N zmian przepadnie” (potwierdzenie); „Wróć” do otwartego folderu', () => {
    const a = folder('A', 'Dokumenty/Regulated Day')
    const b = folder('B', 'Archiwum/RD stary')
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, found: [a, b], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state: 'offline', message: null } })
    render(FolderScreen)
    // The folder open is the one marked: no question for it.
    expect(byId('phone-folder-discard')).toBeNull()
    act(() => byId('phone-folder-1')!.click())
    // „Połącz” with changes that could not go up: asked.
    act(() => usePhone.setState({ discard: { id: 'B', pending: 3 } }))
    expect(byId('phone-folder-pending')?.textContent).toContain('czekają 3 zmiany')
    expect(byId('phone-folder-discard')?.textContent).toBe('Połącz – 3 zmiany przepadną')
    act(() => byId('phone-folder-discard')!.click())
    expect(chooseFolder).toHaveBeenCalledWith(b, { discard: true })
    act(() => byId('phone-folder-back')!.click())
    expect(backToFolder).toHaveBeenCalledOnce()
    act(() => usePhone.setState({ back: false }))
    expect(byId('phone-folder-back')).toBeNull()
  })

  it('pytanie o utratę zmian: „Spróbuj ponownie” – ten sam folder bez odrzucania; dotknięcie karty folderu zdejmuje pytanie (przegląd TEL3, runda 2)', () => {
    const a = folder('A', 'Dokumenty/Regulated Day')
    const b = folder('B', 'Archiwum/RD stary')
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, found: [a, b], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state: 'offline', message: null } })
    render(FolderScreen)
    act(() => byId('phone-folder-1')!.click())
    act(() => usePhone.setState({ discard: { id: 'B', pending: 2 } }))
    expect(byId('phone-folder-pending')?.textContent).toBe('Na telefonie czekają 2 zmiany, których nie udało się wysłać na OneDrive. Po zmianie folderu przepadną – połącz się z internetem i spróbuj ponownie albo zostań przy obecnym folderze.')
    expect(byId('phone-folder-retry')?.textContent).toBe('Spróbuj ponownie')
    act(() => byId('phone-folder-retry')!.click())
    expect(chooseFolder).toHaveBeenCalledWith(b)
    // Another card touched: the question goes – asked again once a folder is chosen.
    act(() => byId('phone-folder-0')!.click())
    expect(usePhone.getState().discard).toBeNull()
    expect(byId('phone-folder-pending')).toBeNull()
    expect(byId('phone-folder-connect')).not.toBeNull()
  })

  it('pytanie o utratę zmian przy wygasłym logowaniu: „Zaloguj ponownie” zamiast odrzucenia zmian (przegląd TEL3, runda 2)', () => {
    const a = folder('A', 'Dokumenty/Regulated Day')
    const b = folder('B', 'Archiwum/RD stary')
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: { id: 'A', name: a.name, path: a.path }, found: [a, b], searching: false, busy: false, message: null, discard: null, back: true, sync: { ...SYNC, state: 'auth', message: 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.' } })
    render(FolderScreen)
    act(() => byId('phone-folder-1')!.click())
    act(() => usePhone.setState({ discard: { id: 'B', pending: 4 } }))
    expect(byId('phone-folder-pending')?.textContent).toBe('Na telefonie czekają 4 zmiany, których nie udało się wysłać na OneDrive. Zaloguj się ponownie, żeby wysłać zmiany.')
    expect(byId('phone-folder-discard')).toBeNull()
    expect(byId('phone-folder-signin')?.textContent).toBe('Zaloguj ponownie')
    act(() => byId('phone-folder-signin')!.click())
    expect(signIn).toHaveBeenCalledOnce()
  })

  it('logowanie wygasło na ekranie folderów (szukanie folderów nie poszło, nic nie czeka na telefonie): „Zaloguj ponownie” jest na ekranie (D867, T4776)', () => {
    usePhone.setState({ phase: 'folder', account: 'konto@example.com', folder: null, found: null, searching: false, busy: false, message: 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.', discard: null, back: false, sync: { ...SYNC, state: 'auth', message: null } })
    render(FolderScreen)
    expect(byId('phone-folder-signin')?.textContent).toBe('Zaloguj ponownie')
    act(() => byId('phone-folder-signin')!.click())
    expect(signIn).toHaveBeenCalledOnce()
  })

  it('pierwsza kopia przerwana wygasłym logowaniem: „Zaloguj ponownie” zamiast „Spróbuj ponownie” (D867, T4776)', () => {
    usePhone.setState({ phase: 'first-sync', account: 'konto@example.com', folder: { id: 'A', name: 'Regulated Day', path: 'Dokumenty/Regulated Day' }, busy: false, message: null, sync: { ...SYNC, state: 'auth', message: 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.' } })
    render(FirstSyncScreen)
    expect(byId('phone-retry')).toBeNull()
    expect(byId('phone-first-signin')?.textContent).toBe('Zaloguj ponownie')
    act(() => byId('phone-first-signin')!.click())
    expect(signIn).toHaveBeenCalledOnce()
  })
})
