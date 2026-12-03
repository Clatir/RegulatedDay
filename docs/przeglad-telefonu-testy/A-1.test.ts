// @vitest-environment jsdom
// Docelowo: tests/mobile/ (np. tests/mobile/phone-signout-folder.test.ts albo dopisać do tests/mobile/phone.test.ts – ta sama atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/phone-signout-folder.test.ts --reporter=dot
// Na fa5417cc pada w obu przypadkach (offline i auth):
//   AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
//   ❯ expect(reload).not.toHaveBeenCalled()
// (jedno dotknięcie „wyloguj” = signOut(): zmiana „Kupić baterie” nie trafia na OneDrive, host.hasFolder() === false,
//  pendingChanges() === 0, klucze rd.phone.folder i rd.phone.auth usunięte – zmiany przepadły bez pytania).
// Przegląd A-1: „wyloguj” na ekranie folderu (Więcej → Telefon → „Inny folder”) przy niewysłanych zmianach (bez sieci;
// logowanie wygasło) – prawdziwy phone.ts nad atrapą OneDrive, prawdziwy FolderScreen. Oczekiwane (D825 p. 2, jak
// „Wyloguj – N zmian przepadnie” w ustawieniach telefonu): pierwsze dotknięcie pyta z liczbą zmian, kopia zostaje.
import { act, createElement } from 'react'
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
let reload: ReturnType<typeof vi.fn>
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

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  reload = vi.fn()
  Object.defineProperty(globalThis, 'location', { value: { reload }, configurable: true, writable: true })
  kv = new Map()
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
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
  el = document.createElement('div')
  document.body.appendChild(el)
}, 60_000)

afterEach(async () => {
  act(() => root?.unmount())
  root = null
  el.remove()
  try {
    if (state().phase !== 'starting') await phone.signOut()
  } catch {
    /* nothing to sign out */
  }
  await host.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Signed in, folder A open and synced; then „Inny folder” (Więcej → Telefon), the folder's screen with „wyloguj”. */
async function openFolderScreen(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
  await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
  phone.changeFolder()
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(state()).toMatchObject({ phase: 'folder', back: true, account: expect.any(String) })
}

describe('przegląd A-1: „wyloguj” na ekranie folderu przy niewysłanych zmianach', () => {
  for (const cause of ['offline', 'auth'] as const) {
    it(`${cause}: pierwsze dotknięcie „wyloguj” pyta z liczbą zmian – kopia i zmiany zostają na telefonie`, async () => {
      await openFolderScreen()
      if (cause === 'offline') drive.offline = true
      else {
        // The refresh token revoked (the sign-in expired): the access token refused, the renewal too.
        drive.token = 'token-2'
        drive.refresh.clear()
      }
      expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
      await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
      await phone.syncNow()
      await vi.waitFor(() => expect(state().sync.state).toBe(cause))
      const pending = phone.pendingChanges()
      expect(pending).toBeGreaterThan(0)
      act(() => {
        root = createRoot(el)
        root.render(createElement(connect.FolderScreen))
      })
      // The link „wyloguj” under the list (the same test id as the first step in the phone's settings).
      expect(byId('phone-signout')?.textContent?.trim()).toBe('wyloguj')
      await act(async () => byId('phone-signout')!.click())
      // Settled: either signed out (reload) or a question shown.
      await vi.waitFor(() => expect(reload.mock.calls.length > 0 || (el.textContent ?? '').includes('przepadnie')).toBe(true), { timeout: 10_000 })
      expect(reload).not.toHaveBeenCalled()
      expect(host.hasFolder()).toBe(true)
      expect(el.textContent).toContain(`${pending} zmian przepadnie`)
    })
  }
})
