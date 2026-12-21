// P-16 (przegląd telefonu – S-11, D840): dziennik synchronizacji na telefonie. Surowy błąd Graph (status, kod, tekst) pliku
// odrzuconego i przebiegu przerwanego trafia do dziennika w pamięci telefonu (kv `rd.phone.syncLog`, ok. 200 wpisów), nigdy do
// stanu ekranów ani z tokenem (kv trzyma też `rd.phone.auth`) czy treścią pliku.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { GraphError } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'
import { SYNC_LOG_KEY, SYNC_LOG_MAX, SyncLog, errorLine, logText, scrub, useSyncLog } from '../../src/mobile/syncLog'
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
      permission: async () => true,
      clearDelivered: async () => undefined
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

  it('dziennik nie trzyma tokenu: wpisy w kv `rd.phone.syncLog` bez tokenu logowania', async () => {
    await connect()
    drive.failWhen(/\/delta$/, 400, 50)
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    const auth = JSON.parse(kv.get('rd.phone.auth') ?? '{}') as { refreshToken?: string; accessToken?: string }
    const log = kv.get(SYNC_LOG_KEY) ?? ''
    expect(log).toContain('fail400')
    for (const t of [auth.refreshToken, auth.accessToken]) if (t) expect(log).not.toContain(t)
    // The screen's list (its own store, apart from `usePhone`) has it too.
    const shown = (await import('../../src/mobile/syncLog')).useSyncLog.getState().entries
    expect(shown.some((e) => e.text.includes('Graph 400 fail400'))).toBe(true)
  })
})

describe('dziennik przy wylogowaniu (przegląd scalenia TELN1, T4806)', () => {
  it('inny folder tego samego konta: dziennik zostaje; wylogowanie: dziennik (pliki konta) znika z telefonu i z ekranu', async () => {
    await connect()
    drive.failWhen(/\/delta$/, 400, 1)
    await phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('error'))
    await vi.waitFor(() => expect(kv.get(SYNC_LOG_KEY) ?? '').toContain('fail400'))
    expect(await phone.chooseFolder(foundAt(B))).toBe(true)
    expect(state().folder?.path).toBe(B)
    expect(kv.get(SYNC_LOG_KEY) ?? '').toContain('fail400')
    // The screen's list – the store of the phone's own module (loaded anew for each test).
    const shown = (await import('../../src/mobile/syncLog')).useSyncLog
    expect(shown.getState().entries.some((e) => e.text.includes('fail400'))).toBe(true)
    expect(await phone.signOut()).toBeNull()
    expect(reload).toHaveBeenCalled()
    expect(kv.has(SYNC_LOG_KEY)).toBe(false)
    expect(shown.getState().entries).toEqual([])
  })
})

describe('dziennik synchronizacji – wpisy (D840)', () => {
  const store = () => {
    const m = new Map<string, string>()
    return { m, get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v), remove: async (k: string) => void m.delete(k) }
  }

  it('bez tokenów i treści pliku: Bearer, pola tokenu, JWT, cytat parsera JSON', () => {
    const jwt = 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlLWhlcmU'
    const out = scrub(`Bearer abc.def refresh_token=SEKRET1&code=SEKRET2 {"access_token":"SEKRET3"} ${jwt} Unexpected token 'x', "tajna notatka" is not valid JSON`)
    for (const secret of ['abc.def', 'SEKRET1', 'SEKRET2', 'SEKRET3', jwt, 'tajna notatka']) expect(out).not.toContain(secret)
    expect(scrub('x'.repeat(1000)).length).toBe(400)
  })

  it('T4721: błąd parsera JSON w postaci JavaScriptCore (iOS) – bez treści pliku; SyntaxError bez swojego tekstu', () => {
    const jsc = new SyntaxError('JSON Parse error: Unexpected identifier "tajna notatka"')
    expect(errorLine(jsc)).not.toContain('tajna')
    expect(errorLine(jsc, 'requests/a.json')).toContain('requests/a.json')
    expect(errorLine(new SyntaxError("Unexpected token 'z', \"zakupy\" is not valid JSON"))).not.toContain('zakupy')
    // Wrapped in another error's words (the sync's state not read): its quote goes too.
    expect(scrub('Stan synchronizacji nie wczytał się: JSON Parse error: Unexpected identifier "tajna notatka"')).not.toContain('tajna')
    expect(scrub('JSON Parse error: Unterminated string')).toContain('JSON Parse error')
  })

  it('błąd Graph z kodem i plikiem; ten sam błąd z rzędu – jeden wpis z licznikiem; najwyżej 200 wpisów', async () => {
    expect(errorLine(new GraphError(403, 'accessDenied', 'Access denied'), 'requests/a.json')).toBe('requests/a.json: Graph 403 accessDenied – Access denied')
    const s = store()
    let now = 1_000
    useSyncLog.setState({ entries: [] })
    const log = new SyncLog(s, () => now)
    await log.load()
    log.add(new NetworkError())
    now += 10_000
    log.add(new NetworkError())
    expect(useSyncLog.getState().entries).toMatchObject([{ count: 2, at: 11_000 }])
    for (let i = 0; i < SYNC_LOG_MAX + 5; i++) log.add(new GraphError(500, `e${i}`, 'x'))
    await log.saved()
    const kept = JSON.parse(s.m.get(SYNC_LOG_KEY)!) as unknown[]
    expect(kept.length).toBe(SYNC_LOG_MAX)
    expect(logText(useSyncLog.getState().entries).split('\n')[0]).toContain(`e${SYNC_LOG_MAX + 4}`)
    // The next start reads them back.
    useSyncLog.setState({ entries: [] })
    await new SyncLog(s, () => now).load()
    expect(useSyncLog.getState().entries.length).toBe(SYNC_LOG_MAX)
  })
})
