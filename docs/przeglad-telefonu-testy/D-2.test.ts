// @vitest-environment jsdom
// D-2 – docelowo: tests/mobile/ (np. tests/mobile/phone-signout-folder.test.ts; importy względne jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/phone-signout-folder.test.ts --reporter=dot
// Na fa5417cc pada (jedno dotknięcie „wyloguj” na ekranie folderu od razu kasuje kopię i klucz folderu, jsdom loguje
// „Not implemented: navigation to another Document” z location.reload()):
//   AssertionError: expected false to be true // Object.is equality
//   ❯ expect(kv.has(FOLDER_KEY)).toBe(true)
// Pokrewne: U-1.test.ts i X-2.test.ts (te same ekrany z mockiem signOut); ten test idzie przez prawdziwy moduł telefonu
// nad atrapą OneDrive. Po poprawce zależnie od opcji: pytanie „Wyloguj – N zmian przepadnie” (ostatnia asercja) albo
// brak linku „wyloguj” przy otwartym folderze (wtedy test do przepisania).
// Przegląd D-2: „wyloguj” na ekranie folderu (Więcej → Telefon → „Inny folder”), folder otwarty, telefon bez sieci,
// zmiana użytkownika czeka – D825 p. 2: najpierw pytanie o utratę (jak „Wyloguj – N zmian przepadnie” w ustawieniach).
// Cały prawdziwy moduł telefonu nad atrapą OneDrive (bez mocków signOut / pendingChanges).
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
const PHONE = 'iphone-a1b2c3'
const FOLDER_KEY = 'rd.phone.folder'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let Connect: typeof ConnectModule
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
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: () => undefined,
    clientId: '0a1b2c3d-1111-2222-3333-444455556666'
  }
}

const state = () => phone.usePhone.getState()

beforeEach(async () => {
  vi.resetModules()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  kv = new Map()
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  phone = await import('../../src/mobile/phone')
  Connect = await import('../../src/mobile/app/Connect')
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
  await host.close()
  vi.restoreAllMocks()
})

describe('przegląd D-2: „wyloguj” na ekranie folderu (prawdziwy moduł telefonu)', () => {
  it('folder otwarty, bez sieci, 1 zmiana czeka: dotknięcie „wyloguj” nie kasuje kopii bez pytania o utratę', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    const a = state().found!.find((f) => f.path === A)!
    expect(await phone.chooseFolder(a)).toBe(true)
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
    await phone.syncNow()

    // No network: the user's change stays on the phone.
    drive.offline = true
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await phone.syncNow()
    expect(state().sync.state).toBe('offline')
    const pending = phone.pendingChanges()
    expect(pending).toBeGreaterThan(0)

    // Więcej → Telefon → „Inny folder”: the folder's screen with the account's „wyloguj”.
    phone.changeFolder()
    await vi.waitFor(() => expect(state().searching).toBe(false))
    expect(state().phase).toBe('folder')
    act(() => {
      root = createRoot(el)
      root.render(createElement(Connect.FolderScreen))
    })
    const out = el.querySelector<HTMLButtonElement>('[data-testid="phone-signout"]')!
    expect(out.textContent).toBe('wyloguj')
    act(() => out.click())

    // Either the screen asks (D825 p. 2) or the copy goes – whichever comes first.
    await vi.waitFor(() => expect(/przepadnie/.test(el.textContent ?? '') || !kv.has(FOLDER_KEY)).toBe(true), { timeout: 10_000 })
    // D825 p. 2: the loss is asked about first – the copy, the folder and the waiting change still on the phone.
    expect(kv.has(FOLDER_KEY)).toBe(true)
    expect(host.hasFolder()).toBe(true)
    expect(el.textContent).toContain(`${pending} zmian przepadnie`)
  }, 60_000)
})
