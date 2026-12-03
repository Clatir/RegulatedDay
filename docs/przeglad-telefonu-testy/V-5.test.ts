// Docelowo: tests/mobile/ (np. tests/mobile/phone-first-copy-broken.test.ts albo dopisać do tests/mobile/phone.test.ts – ta sama
// atrapa OneDrive; tu dodatkowo FakeIdb, żeby „restart” aplikacji widział to samo lustro w IndexedDB)
// Uruchomienie: npx vitest run tests/mobile/phone-first-copy-broken.test.ts --reporter=dot
// Na fa5417cc pada:
//   V-5 po ponownym starcie: {"phase":"ready","message":null,"hub":"open","requests":48} (48 z 80 spraw w lustrze)
//   AssertionError: expected false to be true // Object.is equality
//   ❯ expect(seen.phase === 'first-sync' || seen.message != null).toBe(true)
// (pierwsza kopia przerwana NetworkError po 50 pobraniach – rd.json, obecność pca i 48 spraw; następny start bez sieci otwiera
//  folder z lustra 48/80 spraw: faza „ready”, bez komunikatu, hub „open”).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const REQUESTS = 80

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
let fake: FakeIdb
/** Downloads let through before the connection goes (null – no limit). */
let downloadsLeft: number | null

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req: HttpRequest) => {
      if (downloadsLeft != null && req.url.includes('/__download/')) {
        if (downloadsLeft <= 0) throw new NetworkError()
        downloadsLeft--
      }
      return drive.http(req)
    },
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: () => undefined,
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()

/** The app's modules loaded anew (a start of the app): the same OneDrive, the same `kv`, the same IndexedDB. */
async function boot(): Promise<void> {
  vi.resetModules()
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
}

async function mirrorRequests(): Promise<number> {
  const fs = await import('../../src/mobile/node/fs')
  return fs.existsSync('/rd/requests') ? fs.readdirSync('/rd/requests').filter((f: string) => f.endsWith('.json')).length : 0
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: () => undefined }
  kv = new Map()
  downloadsLeft = null
  fake = new FakeIdb()
  ;(globalThis as { indexedDB?: unknown }).indexedDB = { open: (name: string, version: number) => fake.open(name, version) }
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${A}/.presence/pca.json`, presence('pca', 'idle', at))
  for (let i = 0; i < REQUESTS; i++) {
    const id = `sprawa-${String(i).padStart(3, '0')}`
    drive.put(`${A}/requests/${id}.json`, JSON.stringify({ id, title: `Sprawa ${i}` }))
  }
  await boot()
}, 60_000)

afterEach(async () => {
  downloadsLeft = null
  try {
    await host.close()
  } catch {
    /* nothing open */
  }
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('V-5: przerwana pierwsza kopia, w której zdążył przyjść rd.json', () => {
  it('następny start bez sieci: nie otwiera folderu z niepełnego lustra bez słowa', async () => {
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('signin')
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    // The connection goes after the first batch of 50 downloads (`rd.json` among them).
    downloadsLeft = 50
    expect(await phone.chooseFolder(state().found![0]!)).toBe(false)
    expect(state().phase).toBe('first-sync')
    expect(state().message).toMatch(/Brak połączenia/)
    expect(host.hasFolder()).toBe(true)
    const fetched = await mirrorRequests()
    expect(fetched).toBeGreaterThan(0)
    expect(fetched).toBeLessThan(REQUESTS)
    // The app closed by iOS (or by the user) – the mirror stored.
    await vi.waitFor(async () => expect(fake.names()).toContain('rd-phone'))
    await new Promise((r) => setTimeout(r, 50))

    // The next start, still offline.
    drive.offline = true
    downloadsLeft = null
    await boot()
    await phone.startPhone(host, platform())
    const after = await mirrorRequests()
    const seen = { phase: state().phase, message: state().message, hub: host.hub?.status ?? null, requests: after }
    console.log('V-5 po ponownym starcie:', JSON.stringify(seen), `(${after} z ${REQUESTS} spraw w lustrze)`)
    // Still incomplete:
    expect(after).toBeLessThan(REQUESTS)
    // Expected: the first copy's screen (with „Spróbuj ponownie”) or a word that the copy is incomplete – never the folder
    // open as a whole one with no message.
    expect(seen.phase === 'first-sync' || seen.message != null).toBe(true)
  })
})
