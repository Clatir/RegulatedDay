// Docelowy katalog: tests/mobile/ (np. tests/mobile/phone-auth-storage.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: expected [ Array(1) ] to deeply equal []
//   + "rd.phone.auth = {\"clientId\":\"0a1b2c3d-…\",\"refreshToken\":\"refresh-1\",\"account\":\"konto@example.com\",\"accountId\":\"user-1\"}"
// Po poprawce (osobny magazyn tajny, np. `Platform.secret` → pęk kluczy iOS) test powinien sprawdzać też, że token jest
// w tym magazynie, oraz migrację starego `rd.phone.auth` z kv przy starcie.
// Przegląd A-3: token odświeżania (dostęp Files.ReadWrite do całego OneDrive) nie powinien leżeć jawnym tekstem w
// `Platform.kv` (Capacitor Preferences = UserDefaults, plik Library/Preferences/<bundle>.plist, wchodzi do kopii iCloud
// i iTunes). Na fa5417cc pada: `authStore` (src/mobile/phone.ts:88-103) zapisuje `{ clientId, refreshToken, … }` w kv.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost

const presence = (computer: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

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

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: vi.fn() }
  kv = new Map()
  drive = new FakeDrive()
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${A}/.presence/pca.json`, presence('pca', Date.now() - 3 * 3_600_000))
  phone = await import('../../src/mobile/phone')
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
}, 60_000)

describe('A-3: token odświeżania poza Preferences', () => {
  it('po zalogowaniu żaden wpis kv (Preferences/UserDefaults) nie zawiera token odświeżania', async () => {
    await phone.startPhone(host, platform())
    expect(phone.usePhone.getState().phase).toBe('signin')
    expect(await phone.signIn()).toBe(true)
    // Dowód, że logowanie przeszło i token istnieje (FakeDrive wydaje refresh_token).
    const leaked = [...kv.entries()].filter(([, v]) => /refreshToken/.test(v))
    expect(leaked.map(([k, v]) => `${k} = ${v}`)).toEqual([])
  })
})
