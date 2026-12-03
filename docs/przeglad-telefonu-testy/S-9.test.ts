// Docelowo: tests/mobile/ (np. tests/mobile/sync-abort.test.ts albo dopisać pierwszy przypadek do tests/mobile/sync.test.ts,
// drugi do tests/mobile/phone.test.ts – ta sama atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/sync-abort.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   silnik:  AssertionError: expected [ [ 1, 13 ], [ 2, 13 ], …(10) ] to deeply equal []   (12 wywołań postępu po odrzuceniu pull())
//   telefon: AssertionError: expected { state: 'syncing', pending: +0, …(5) } to match object { state: 'error' }
// Przegląd S-9: pierwsze pobranie odpowiada 500 (po 4 ponowieniach GraphError 500 zatrzymuje przebieg), pozostałe 7 wątków
// czeka na bramkę. Promise.all odrzuca, firstSync ustawia sync.state 'error' (ekran „Pobieranie przerwane” ze „Spróbuj
// ponownie”). Po zwolnieniu bramki wątki kończą swoje pliki i biorą resztę partii, a każdy woła progress – callback
// firstSync ustawia { state: 'syncing', progress } i ekran wraca do paska bez przycisku, bez dalszego ruchu.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest } from '../../src/mobile/sync/http'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'

const FILES = 12
const record = (i: number) => `${JSON.stringify({ schema: 1, id: `r${i}`, note: 'x' })}\n`

/** Downloads: the first one asked for answers 500 every time; the others wait for the gate. */
function failingDownloads(drive: FakeDrive) {
  let open!: () => void
  const gate = new Promise<void>((r) => (open = r))
  let failing: string | null = null
  const c = { started: 0, finished: 0 }
  const http: Http = async (req: HttpRequest) => {
    const m = /\/__download\/([^?]+)/.exec(req.url)
    if (!m) return drive.http(req)
    failing ??= m[1]!
    if (m[1] === failing) return { status: 500, headers: { 'content-type': 'application/json' }, json: { error: { code: 'generalException', message: 'boom' } } }
    c.started++
    await gate
    const res = await drive.http(req)
    c.finished++
    return res
  }
  return { http, open, c }
}

describe('S-9 silnik: postęp po odrzuceniu pull()', () => {
  it('po błędzie zatrzymującym przebieg (500 po ponowieniach) pozostałe wątki nie wołają postępu', async () => {
    const drive = new FakeDrive()
    drive.put('Regulated Day/rd.json', '{"schema":1,"settings":[]}')
    for (let i = 1; i <= FILES; i++) drive.put(`Regulated Day/${paths.record('request', `r${i}`)}`, record(i))
    const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
    await vfs.load()
    useVfs(vfs)
    const state = new MemorySyncPersistence()
    const { http, open, c } = failingDownloads(drive)
    const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs, graph, state, rootId: drive.find('Regulated Day')!.id })
    await engine.init()

    let rejected = false
    const after: Array<[number, number]> = []
    const run = engine.pull((done, total) => {
      if (rejected) after.push([done, total])
    })
    await expect(run).rejects.toThrow()
    rejected = true
    open()
    // Every download still under way ends (the workers take the rest of the batch too).
    await vi.waitFor(() => expect(c.finished).toBe(c.started))
    await new Promise((r) => setTimeout(r, 20))
    expect(c.finished).toBe(c.started)
    expect(after).toEqual([])
  })
})

// ---- The phone's first copy (setup as in tests/mobile/phone.test.ts) ----

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

describe('S-9 telefon: pierwsza kopia', () => {
  let drive: FakeDrive
  let kv: Map<string, string>
  let phone: typeof PhoneModule
  let host: PhoneHost
  let graphHttp: Http

  function platform(): Platform {
    return {
      native: false,
      version: '1.48.0',
      kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
      notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true },
      openUrl: async () => undefined,
      copyText: async () => undefined,
      graphHttp: (req: HttpRequest) => graphHttp(req),
      tokenHttp: (req: HttpRequest) => drive.http(req),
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
    graphHttp = (req) => drive.http(req)
    drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    for (let i = 1; i <= FILES; i++) drive.put(`${A}/${paths.record('request', `r${i}`)}`, record(i))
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

  afterEach(async () => {
    try {
      if (phone.usePhone.getState().phase !== 'starting') await phone.signOut()
    } catch {
      /* nothing to sign out */
    }
    await host.close()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('jedno pobranie 500, pozostałe wstrzymane: po ich zwolnieniu ekran zostaje w błędzie z „Spróbuj ponownie”', async () => {
    const state = () => phone.usePhone.getState()
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    const { http, open, c } = failingDownloads(drive)
    graphHttp = http
    expect(await phone.chooseFolder(state().found![0]!)).toBe(false)
    expect(state().phase).toBe('first-sync')
    expect(state().sync.state).toBe('error')
    open()
    await vi.waitFor(() => expect(c.finished).toBe(c.started))
    await new Promise((r) => setTimeout(r, 20))
    expect(state().phase).toBe('first-sync')
    expect(state().sync).toMatchObject({ state: 'error' })
  })
})
