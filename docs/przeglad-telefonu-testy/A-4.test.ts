// @vitest-environment jsdom
// Docelowo: tests/mobile/ (np. tests/mobile/phone-first-sync-auth.test.ts albo dopisać do tests/mobile/phone.test.ts i
// phone-screens.test.ts – ta sama atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/phone-first-sync-auth.test.ts --reporter=dot
// Na fa5417cc padają wszystkie 4 testy:
//   1) AssertionError: expected 'error' to be 'auth'            ❯ expect(state().sync.state).toBe('auth')
//   2) AssertionError: expected [ 'Spróbuj ponownie', 'Inny folder' ] to include 'Zaloguj ponownie'
//   3) i 4) AssertionError: expected <p …(2)></p> to be null    ❯ expect(byId('phone-folder-searching')).toBeNull()
//      (FolderScreen przy found === null, searching === false: „Szukam folderów z danymi Regulated Day…”, brak „Szukaj ponownie”).
// Przegląd A-4: logowanie odrzucone (token odświeżania unieważniony) przed ukończeniem pierwszej kopii folderu, i nieudane
// szukanie folderów przy starcie bez sieci – prawdziwy phone.ts nad atrapą OneDrive, prawdziwe FirstSyncScreen i FolderScreen.
// Oczekiwane: stan „auth” (jak w harmonogramie synchronizacji, T4182), „Zaloguj ponownie” na ekranie pierwszej kopii,
// po nieudanym szukaniu – „Szukaj ponownie” zamiast „Szukam folderów…”, który niczego nie szuka.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as ConnectModule from '../../src/mobile/app/Connect'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let connect: typeof ConnectModule
let host: PhoneHost
let root: Root | null = null
let el: HTMLElement

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: (req) => drive.http(req),
    tokenHttp: (req) => drive.http(req),
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: () => undefined,
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()
const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const buttons = () => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim())

/** A fresh app over the same kv (the app closed and opened again): new modules, a new host, an empty mirror. */
async function boot(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  connect = await import('../../src/mobile/app/Connect')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => PHONE
  })
}

function render(screen: FunctionComponent): void {
  act(() => root?.unmount())
  act(() => {
    root = createRoot(el)
    root.render(createElement(screen))
  })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperty(globalThis, 'location', { value: { reload: vi.fn() }, configurable: true, writable: true })
  kv = new Map()
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  await boot()
  el = document.createElement('div')
  document.body.appendChild(el)
}, 60_000)

afterEach(async () => {
  act(() => root?.unmount())
  root = null
  el.remove()
  await host.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Signed in, folder A chosen, its first copy broken off (no network); then the refresh token revoked and the app opened again. */
async function firstCopyBrokenThenRevoked(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  drive.offline = true
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(false)
  expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
  expect(kv.has('rd.phone.auth') && kv.has('rd.phone.folder')).toBe(true)
  // Later: the password changed / 90 days – Microsoft refuses the refresh token (invalid_grant); the network is back.
  drive.offline = false
  drive.token = 'token-2'
  drive.refresh.clear()
  await boot()
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('first-sync')
}

describe('przegląd A-4: logowanie odrzucone przed pierwszą kopią; nieudane szukanie folderów', () => {
  it('start z odrzuconym tokenem przed pierwszą kopią: stan synchronizacji „auth” (jak harmonogram), nie „error”', async () => {
    await firstCopyBrokenThenRevoked()
    expect(state().sync.message).toContain('Zaloguj się ponownie')
    expect(state().sync.state).toBe('auth')
  })

  it('ekran „Pobieranie przerwane” przy odrzuconym tokenie: jest „Zaloguj ponownie”', async () => {
    await firstCopyBrokenThenRevoked()
    render(connect.FirstSyncScreen)
    expect(el.textContent).toContain('Pobieranie przerwane')
    expect(buttons()).toContain('Zaloguj ponownie')
  })

  it('„Inny folder” po odrzuconym tokenie: szukanie pada, a ekran nie zostaje na „Szukam folderów…” bez „Szukaj ponownie”', async () => {
    await firstCopyBrokenThenRevoked()
    render(connect.FirstSyncScreen)
    const other = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Inny folder')!
    act(() => other.click())
    await vi.waitFor(() => expect(state()).toMatchObject({ phase: 'folder', searching: false }))
    await vi.waitFor(() => expect(state().message).not.toBeNull())
    expect(state().found).toBeNull()
    render(connect.FolderScreen)
    expect(byId('phone-folder-searching')).toBeNull()
    expect(byId('phone-folder-search')).not.toBeNull()
  })

  it('start bez sieci z zapisanym logowaniem i bez folderu: po nieudanym szukaniu „Szukaj ponownie”', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    // The app closed before a folder was chosen; opened again without network.
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('folder')
    await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, message: expect.stringContaining('Brak połączenia') }))
    expect(state().found).toBeNull()
    render(connect.FolderScreen)
    // Network back: nothing on the screen asks again (the foreground's return does not search either).
    drive.offline = false
    expect(byId('phone-folder-searching')).toBeNull()
    expect(byId('phone-folder-search')).not.toBeNull()
  })
})
