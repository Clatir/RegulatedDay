// Docelowy katalog: tests/mobile/ (np. tests/mobile/sync-log.test.ts; importy względne jak z tests/mobile – `./fakeGraph`).
// Uruchomienie: npx vitest run tests/mobile/sync-log.test.ts --reporter=dot
// Na fa5417cc pada (2/2), sprawdzenia pomocnicze (plik pominięty, polski komunikat, stan bez kodu błędu) przechodzą:
//   AssertionError: expected 'rd.phone.id=iphone-a1b2c3\nrd.phone.a…' to contain 'fail403'
//   AssertionError: expected 'rd.phone.id=iphone-a1b2c3\nrd.phone.a…' to contain 'fail400'
// S-11: `phone.ts` tworzy `SyncScheduler` bez `onError` – surowy błąd Graph (status, kod, tekst) pliku odrzuconego
// i przebiegu przerwanego nie trafia nigdzie (T4081 zakłada „surowy błąd do onError”). Asercje sprawdzają tylko, że kod
// błędu Graph zostaje w pamięci telefonu (kv) między uruchomieniami; nazwa klucza i postać wpisu – według poprawki.
// Uwaga dla poprawki: kv trzyma też `rd.phone.auth` z tokenem odświeżania – dziennik do kopiowania nie może go zawierać.
// The phone's start and connection (TEL3, `phone.ts`) over the fake OneDrive: the folder chosen again or another one, the
// background and the front in a quick switch, signing out while the sync runs, signing in again with `/me` unreadable, a
// folder opened by the hub's retry, the sync's state that would not load (review TEL3, round 1).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
let front: (f: boolean) => void
/** Requests to OneDrive matching `holdMatch` (`<method> <url>`) wait for `hold`. */
let hold: Promise<void> | null
let holdMatch: RegExp
let held: number
/** The plan of notices given to iOS waits for it (null – at once). */
let planGate: Promise<void> | null
let plans: number
/** The folder's start fails (the hub retries by itself). */
let startFails: boolean
let reload: ReturnType<typeof vi.fn>

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: {
      show: async () => true,
      plan: async () => {
        plans++
        if (planGate) await planGate
      },
      onTap: () => undefined,
      permissionState: async () => 'granted',
      permission: async () => true
    },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req: HttpRequest) => {
      if (hold && holdMatch.test(`${req.method} ${req.url}`)) {
        held++
        await hold
      }
      return drive.http(req)
    },
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: (cb) => {
      front = cb
    },
    clientId: CLIENT
  }
}

/** A gate for the requests matching `match`; its opening. */
function holdRequests(match: RegExp): () => void {
  let open!: () => void
  hold = new Promise<void>((r) => (open = r))
  holdMatch = match
  held = 0
  return () => {
    hold = null
    open()
  }
}

const state = () => phone.usePhone.getState()
const deltas = () => drive.log.filter((l) => /\/delta$/.test(l)).length
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
const presenceOn = (folder: string) => JSON.parse(drive.read(`${folder}/${paths.presence(PHONE)}`) ?? 'null') as { state: string } | null

async function signedIn(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('signin')
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
}

const foundAt = (path: string) => state().found!.find((f) => f.path === path)!

/** Signed in, the folder `path` chosen and open, its first sync through. */
async function connect(path = A): Promise<void> {
  await signedIn()
  expect(await phone.chooseFolder(foundAt(path))).toBe(true)
  expect(state().phase).toBe('ready')
  await settled()
}

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  reload = vi.fn()
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload }
  kv = new Map()
  hold = null
  holdMatch = /$^/
  held = 0
  planGate = null
  plans = 0
  startFails = false
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  phone = await import('../../src/mobile/phone')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    // The folder's own checks only when a test asks (`check`).
    start: (o: ServiceOptions) => (startFails ? Promise.reject(new Error('folder jest niedostępny')) : DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } })),
    log: () => undefined,
    newId: () => PHONE
  })
}, 60_000)

afterEach(async () => {
  hold = null
  try {
    if (state().phase !== 'starting') await phone.signOut()
  } catch {
    /* a test that left no phone to sign out */
  }
  await host.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Everything the phone keeps between its starts (kv), in one text. */
const kept = () => [...kv.entries()].map(([k, v]) => `${k}=${v}`).join('\n')

describe('S-11: dziennik synchronizacji na telefonie (T4081 – surowy błąd do onError)', () => {
  it('plik odrzucony przez OneDrive (403): status i kod Graph zostają w dzienniku telefonu', async () => {
    await connect()
    drive.failWhen(/^PUT /, 403, 50)
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await phone.syncNow()
    await settled()
    // Sanity: the run skipped files – the user sees only the Polish text.
    expect(state().sync.failed.length).toBeGreaterThan(0)
    expect(state().sync.message).toMatch(/OneDrive odmówił dostępu/)
    // The raw error (status, Graph's code) kept somewhere the user can copy from.
    expect(kept()).toContain('fail403')
  })

  it('przebieg przerwany błędem Graph (400 na delcie): status i kod zostają w dzienniku telefonu', async () => {
    await connect()
    drive.failWhen(/\/delta$/, 400, 50)
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    expect(state().sync.message).toBe('OneDrive odrzucił żądanie (błąd 400).')
    // Nothing of the error but its Polish text – not in the state, not in kv.
    expect(JSON.stringify(state())).not.toContain('fail400')
    expect(kept()).toContain('fail400')
  })
})
