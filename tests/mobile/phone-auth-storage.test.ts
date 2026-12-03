// P-37 (review A-3): the refresh token (Files.ReadWrite – the whole OneDrive, up to 90 days) in the iOS keychain
// (`Platform.secret`, the app's own plugin `RdNative`), never in Capacitor's Preferences (`Platform.kv` – UserDefaults, a plist
// in iCloud and iTunes backups). Kept from a version before: moved at the start; a keychain left from a removed install (iOS
// keeps it, the Preferences go with the app): forgotten. A keychain that refuses a write – the values, as before.
// The real `phone.ts` over the fake OneDrive; the keychain a map.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { KeyValue, PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const AUTH = 'rd.phone.auth'
const MARK = 'rd.phone.secret'

let drive: FakeDrive
let kv: Map<string, string>
let keychain: Map<string, string>
/** The keychain refuses writes (a build without its entitlement). */
let refuse: boolean
let phone: typeof PhoneModule
let host: PhoneHost

const presence = (computer: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

const values = (m: Map<string, string>): KeyValue => ({ get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v), remove: async (k) => void m.delete(k) })

function platform(withSecret = true): Platform {
  const secret: KeyValue = {
    ...values(keychain),
    set: async (k, v) => {
      if (refuse) throw new Error('Keychain write failed (-34018)')
      keychain.set(k, v)
    }
  }
  return {
    native: withSecret,
    version: '1.48.0',
    kv: values(kv),
    ...(withSecret ? { secret } : {}),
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

const saved = (refreshToken: string) => JSON.stringify({ clientId: CLIENT, refreshToken, account: 'konto@example.com', accountId: 'user-1' })
const leaked = () => [...kv.entries()].filter(([, v]) => /refreshToken/.test(v)).map(([k]) => k)

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: vi.fn() }
  kv = new Map()
  keychain = new Map()
  refuse = false
  drive = new FakeDrive()
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${A}/.presence/pca.json`, presence('pca', Date.now() - 3 * 3_600_000))
  phone = await import('../../src/mobile/phone')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: values(kv),
    notifications: platform().notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => PHONE
  })
}, 60_000)

describe('P-37: token odświeżania w pęku kluczy, nie w Preferences', () => {
  it('po zalogowaniu żaden wpis kv nie ma tokenu – jest w pęku kluczy', async () => {
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState().phase).toBe('signin')
    expect(await phone.signIn()).toBe(true)
    expect(leaked()).toEqual([])
    expect(JSON.parse(keychain.get(AUTH) ?? 'null')).toMatchObject({ refreshToken: expect.any(String), account: expect.any(String) })
    // This install's mark: the next start keeps the keychain's sign-in.
    expect(kv.get(MARK)).toBe('1')
  })

  it('logowanie z wersji sprzed P-37 (w kv) przechodzi do pęku kluczy przy starcie – bez ponownego logowania', async () => {
    kv.set(AUTH, saved('refresh-1'))
    await phone.startPhone(host, platform())
    // Signed in still (the folder's screen, not the sign-in's).
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'konto@example.com' })
    expect(leaked()).toEqual([])
    expect(JSON.parse(keychain.get(AUTH)!)).toMatchObject({ refreshToken: 'refresh-1' })
  })

  it('pęk kluczy po usuniętej instalacji (kv puste, bez znaku instalacji): logowanie zapomniane, aplikacja startuje wylogowana', async () => {
    keychain.set(AUTH, saved('refresh-old'))
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'signin', account: null })
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.get(MARK)).toBe('1')
  })

  it('ta sama instalacja (znak w kv): logowanie z pęku kluczy zostaje', async () => {
    keychain.set(AUTH, saved('refresh-1'))
    kv.set(MARK, '1')
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState()).toMatchObject({ phase: 'folder', account: 'konto@example.com' })
    expect(keychain.has(AUTH)).toBe(true)
  })

  it('wylogowanie usuwa logowanie z pęku kluczy', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await phone.signOut()
    expect(keychain.has(AUTH)).toBe(false)
    expect(kv.has(AUTH)).toBe(false)
  })

  it('pęk kluczy odmawia zapisu: logowanie działa jak przed P-37 (kv), a następny start próbuje przenieść je jeszcze raz', async () => {
    refuse = true
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    expect(leaked()).toEqual([AUTH])
    refuse = false
    vi.resetModules()
    const again = (await import('../../src/mobile/phone')) as typeof PhoneModule
    await again.startPhone(host, platform())
    expect(leaked()).toEqual([])
    expect(keychain.has(AUTH)).toBe(true)
    expect(again.usePhone.getState().account).not.toBeNull()
  })

  it('bez pęku kluczy (przeglądarka, testy E2E) – logowanie w kv jak dotąd', async () => {
    await phone.startPhone(host, platform(false))
    expect(await phone.signIn()).toBe(true)
    expect(leaked()).toEqual([AUTH])
    expect(kv.has(MARK)).toBe(false)
  })
})
