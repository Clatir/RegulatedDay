// Przegląd S-6 – docelowo: tests/mobile/phone-first-copy.test.ts (importy względne jak z tests/mobile/).
// Uruchomienie: npx vitest run tests/mobile/phone-first-copy.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: expected { phase: 'ready', hub: 'open' } to deeply equal { phase: 'first-sync', hub: null }
// Pierwsza kopia przerwana po partii pobrań z rd.json (iOS zabił aplikację) – następny start nie otwiera niepełnego
// lustra jak gotowego folderu (najpierw dokończenie kopii; link delty / znacznik ukończonej kopii).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
/** Pobrania po `cutAfter` udanych kończą się błędem sieci (iOS zawiesił i zabił aplikację). */
let cutAfter: number | null
let downloads: number
/** Zapytania o deltę czekają na `deltaGate`. */
let deltaGate: Promise<void> | null
let deltaAsked: number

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
      if (/\/__download\//.test(req.url) && cutAfter != null) {
        if (downloads >= cutAfter) throw new (await import('../../src/mobile/sync/http')).NetworkError()
        downloads++
      }
      if (/\/delta(\?|$)/.test(req.url)) {
        deltaAsked++
        if (deltaGate) await deltaGate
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

/** Start aplikacji od zera (nowe moduły, nowy host) – lustro i kv te same, jak po zabiciu przez iOS. */
async function boot(): Promise<void> {
  await (await prepare())()
}

/** Moduły i host gotowe; start zwrócony do wywołania (bez czekania na jego koniec). */
async function prepare(): Promise<() => Promise<void>> {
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
  return () => phone.startPhone(host, platform())
}

const state = () => phone.usePhone.getState()

async function mirrorHas(rel: string): Promise<boolean> {
  const fs = await import('../../src/mobile/node/fs')
  return fs.existsSync(`/rd/${rel}`)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: () => undefined }
  ;(globalThis as { indexedDB?: unknown }).indexedDB = new FakeIdb()
  kv = new Map()
  cutAfter = null
  downloads = 0
  deltaGate = null
  deltaAsked = 0
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  // rd.json najpłycej – w pierwszej partii pobrań (50); 60 rekordów i obecność komputera głębiej – część w drugiej.
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  for (let i = 0; i < 60; i++) drive.put(`${A}/requests/x${String(i).padStart(2, '0')}.json`, JSON.stringify({ id: `x${i}` }))
  drive.put(`${A}/.presence/pca.json`, presence('pca', 'idle', at))
}, 60_000)

afterEach(async () => {
  deltaGate = null
  try {
    await host.close()
  } catch {
    /* nic otwartego */
  }
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('przegląd S-6: przerwana pierwsza kopia', () => {
  it('następny start nie otwiera niepełnego lustra jako gotowego folderu – najpierw dokończenie kopii', async () => {
    await boot()
    expect(state().phase).toBe('signin')
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    // Pierwsza kopia: pierwsza partia (z rd.json) przychodzi, druga zrywa się (iOS zawiesza i zabija aplikację).
    cutAfter = 50
    expect(await phone.chooseFolder(state().found![0]!)).toBe(false)
    expect(state().phase).toBe('first-sync')
    expect(host.hasFolder()).toBe(true)
    // Zapis pierwszej partii do IndexedDB (następna tura) zdążył przed zabiciem.
    await new Promise((r) => setTimeout(r, 50))

    // Następny start: sieć jest, ale delta jeszcze nie odpowiedziała.
    cutAfter = null
    let open!: () => void
    deltaGate = new Promise<void>((r) => (open = r))
    deltaAsked = 0
    const start = await prepare()
    void start()
    // Pierwsze pytanie o deltę: po otwarciu folderu (dziś) albo w dokańczanej kopii (po poprawce).
    await vi.waitFor(() => expect(deltaAsked).toBeGreaterThan(0), { timeout: 10_000 })
    // Lustro niepełne: obecność komputera i część rekordów nie przyszły.
    const missing = !(await mirrorHas('.presence/pca.json')) || !(await mirrorHas('requests/x55.json'))
    const phase = state().phase
    const hub = host.hub?.status ?? null
    open()
    deltaGate = null
    expect(missing).toBe(true)
    // Oczekiwane: dalej ekran pierwszej kopii (albo otwarcie dopiero po jej dokończeniu); dziś – „ready” i folder otwarty.
    expect({ phase, hub }).toEqual({ phase: 'first-sync', hub: null })
  })

})
