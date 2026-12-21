// P-14 (review of the phone, FS-8): an HTTP request of the sync that never ends (a connection dead without an error – WebKit's
// own limit on iOS is endless, `fetch` has none) never holds the sync nor `stop()` (another folder, signing out): `fetchHttp`
// aborts it – no answer within `REPLY_MS` (more for a large body), no bytes of a body for `REPLY_MS` – as a `NetworkError`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { REPLY_MS, capacitorHttp, fetchHttp, NetworkError, TimeoutError, type Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const FOLDER = 'Regulated Day'

/**
 * `fetch` as WKWebView's over a dead connection: the requests matching `hang` never answer – only an abort (`signal`) ends
 * them, as a real `fetch` does; the rest go to the fake OneDrive.
 */
function fetchOver(drive: FakeDrive, hang: (url: string) => boolean) {
  const hung: string[] = []
  const fn = async (input: string | URL, init: RequestInit = {}): Promise<Response> => {
    const url = String(input)
    if (hang(url)) {
      hung.push(url)
      return new Promise<Response>((_, reject) => {
        const signal = init.signal
        if (signal?.aborted) return reject(new DOMException('The operation was aborted.', 'AbortError'))
        signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')))
      })
    }
    const headers: Record<string, string> = {}
    new Headers(init.headers as HeadersInit | undefined).forEach((v, k) => (headers[k === 'authorization' ? 'Authorization' : k] = v))
    const res = await drive.http({ method: (init.method ?? 'GET') as 'GET', url, headers, body: init.body as Uint8Array | string | undefined })
    const body = res.status === 204 || res.status === 304 ? null : res.bytes ? res.bytes : res.json !== undefined ? JSON.stringify(res.json) : null
    return new Response(body as BodyInit | null, { status: res.status, headers: res.headers })
  }
  return { fn, hung }
}

let drive: FakeDrive
let rootId: string
let vfs: Vfs

beforeEach(async () => {
  vi.useFakeTimers()
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  rootId = drive.find(FOLDER)!.id
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

async function engineOver(): Promise<SyncEngine> {
  const graph = new GraphClient({ http: fetchHttp, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId })
  await engine.init()
  return engine
}

describe('P-14 (FS-8): żądanie bez odpowiedzi nie zatrzymuje synchronizacji na zawsze', () => {
  it('kontrola: bez zawieszenia przebieg przez fetchHttp i atrapę OneDrive przechodzi', async () => {
    const f = fetchOver(drive, () => false)
    vi.stubGlobal('fetch', f.fn)
    const engine = await engineOver()
    const sched = new SyncScheduler(engine)
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status).toMatchObject({ state: 'idle', message: null })
    expect(sched.status.lastSync).not.toBeNull()
    await sched.stop()
  })

  it('fetchHttp: żądanie, na które nic nie przychodzi, kończy się NetworkError w rozsądnym czasie (≤ 5 min)', async () => {
    const f = fetchOver(drive, () => true)
    vi.stubGlobal('fetch', f.fn)
    let outcome: unknown = 'w toku'
    void fetchHttp({ method: 'GET', url: `${drive.base}/me/drive/items/${rootId}/delta` }).then(
      () => (outcome = 'odpowiedź'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(f.hung).toHaveLength(1)
    expect(outcome).toBeInstanceOf(NetworkError)
  })

  it('harmonogram: zawieszona delta – po 5 min stan nie „syncing”, następny przebieg rusza, stop() się kończy', async () => {
    let first = true
    const f = fetchOver(drive, (url) => {
      if (first && /\/delta/.test(url)) {
        first = false
        return true
      }
      return false
    })
    vi.stubGlobal('fetch', f.fn)
    const engine = await engineOver()
    const sched = new SyncScheduler(engine, { backoffMs: [10_000] })
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(sched.status.state).toBe('syncing')
    expect(f.hung).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(5 * 60_000)
    // A run that cannot end within minutes is told as no connection, and the sync goes on with the next one.
    expect(sched.status.state).not.toBe('syncing')
    expect(sched.status.lastSync).not.toBeNull()

    let stopped = false
    void sched.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(stopped).toBe(true)
  })

  it('„Inny folder” i „Wyloguj” (stopSync → stop()): przy zawieszonym żądaniu stop() kończy się w ≤ 5 min', async () => {
    const f = fetchOver(drive, (url) => /\/delta/.test(url))
    vi.stubGlobal('fetch', f.fn)
    const engine = await engineOver()
    const sched = new SyncScheduler(engine)
    sched.start()
    await vi.advanceTimersByTimeAsync(0)
    expect(f.hung).toHaveLength(1)
    let stopped = false
    void sched.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(stopped).toBe(true)
  })

  it('fetchHttp: odpowiedź zaczęta, a jej treść staje – NetworkError po REPLY_MS bez nowych bajtów, nie surowy błąd WebKit', async () => {
    let pull!: ReadableStreamDefaultController<Uint8Array>
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit = {}) => {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          pull = c
          init.signal?.addEventListener('abort', () => c.error(new DOMException('The operation was aborted.', 'AbortError')))
        }
      })
      return new Response(body, { status: 200, headers: { 'content-type': 'application/octet-stream' } })
    })
    let outcome: unknown = 'w toku'
    void fetchHttp({ method: 'GET', url: `${drive.base}/__download/x`, responseType: 'bytes' }).then(
      (r) => (outcome = r),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(0)
    // Bytes keep coming for longer than the limit in all: no abort while they come.
    for (let i = 0; i < 3; i++) {
      pull.enqueue(new Uint8Array([i]))
      await vi.advanceTimersByTimeAsync(REPLY_MS - 1000)
    }
    expect(outcome).toBe('w toku')
    await vi.advanceTimersByTimeAsync(1000)
    expect(outcome).toBeInstanceOf(NetworkError)
  })

  it('fetchHttp: duże wysyłanie czeka dłużej niż REPLY_MS na odpowiedź (sekunda na 16 KiB treści)', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit = {}) => {
      return new Promise<Response>((resolve, reject) => {
        const t = setTimeout(() => resolve(new Response(JSON.stringify({ id: 'x' }), { status: 201, headers: { 'content-type': 'application/json' } })), REPLY_MS + 30_000)
        init.signal?.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        })
      })
    })
    let outcome: unknown = 'w toku'
    void fetchHttp({ method: 'PUT', url: `${drive.base}/me/drive/items/x:/a.bin:/content`, body: new Uint8Array(1024 * 1024) }).then(
      (r) => (outcome = r),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 30_000)
    expect(outcome).toMatchObject({ status: 201, json: { id: 'x' } })
  })

  it('fetchHttp: wysyłanie 4 MiB po wolnym łączu (ok. 5 KiB/s) dochodzi – nie jest przerywane co raz', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit = {}) => {
      return new Promise<Response>((resolve, reject) => {
        const t = setTimeout(() => resolve(new Response(JSON.stringify({ id: 'x' }), { status: 201, headers: { 'content-type': 'application/json' } })), 800_000)
        init.signal?.addEventListener('abort', () => {
          clearTimeout(t)
          reject(new DOMException('The operation was aborted.', 'AbortError'))
        })
      })
    })
    let outcome: unknown = 'w toku'
    void fetchHttp({ method: 'PUT', url: `${drive.base}/me/drive/items/x:/a.bin:/content`, body: new Uint8Array(4 * 1024 * 1024) }).then(
      (r) => (outcome = r),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(800_000)
    expect(outcome).toMatchObject({ status: 201, json: { id: 'x' } })
  })

  it('fetchHttp: brak odpowiedzi w czasie – TimeoutError (rodzaj NetworkError)', async () => {
    vi.stubGlobal('fetch', fetchOver(drive, () => true).fn)
    let outcome: unknown = 'w toku'
    void fetchHttp({ method: 'GET', url: `${drive.base}/me/drive/root` }).then(
      () => (outcome = 'odpowiedź'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS)
    expect(outcome).toBeInstanceOf(TimeoutError)
    expect(outcome).toBeInstanceOf(NetworkError)
  })
})

describe('wysyłanie i pobieranie, które nie zdążyło', () => {
  it('duży plik nie zdążył się wysłać (wolne łącze): błąd tego pliku, następne zmiany idą', async () => {
    vi.useRealTimers()
    const BIG = 'attachments/a1/zdjecie.jpg'
    const REQ = 'requests/r1.json'
    const http: Http = async (req) => {
      if (req.method === 'PUT' && req.url.includes('zdjecie.jpg')) throw new TimeoutError()
      return drive.http(req)
    }
    const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId })
    await engine.init()
    await engine.pull()
    vfs.mkdirSync(absOf('attachments/a1'), { recursive: true })
    vfs.mkdirSync(absOf('requests'), { recursive: true })
    vfs.writeFileSync(absOf(BIG), new Uint8Array(1024 * 1024))
    vfs.writeFileSync(absOf(REQ), `${JSON.stringify({ schema: 1, id: 'r1' })}
`)
    const res = await engine.push()
    expect(res.failed.map((f) => f.rel)).toEqual([BIG])
    expect(res.failed[0]!.message).toMatch(/wolne połączenie/)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(`${JSON.stringify({ schema: 1, id: 'r1' })}
`)
    expect(engine.pending()).toBe(1)
  })

  it('treść pliku przez /content nie przyszła w czasie: brak połączenia (przebieg staje), nie „OneDrive nie podał adresu”', async () => {
    vi.useRealTimers()
    const http: Http = async (req) => {
      const u = new URL(req.url)
      if (u.pathname.endsWith('/items/X1')) return { status: 200, headers: { 'content-type': 'application/json' }, json: { id: 'X1', name: 'a.json', file: {} } }
      if (u.pathname.endsWith('/items/X1/content')) throw new TimeoutError()
      return drive.http(req)
    }
    const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    await expect(graph.read({ id: 'X1', name: 'a.json', file: {} } as never)).rejects.toBeInstanceOf(TimeoutError)
  })
})

// TE-1 (review 1.69.2; dryf #4, #9 – FI T685): the token's requests on the phone go through Capacitor's native HTTP (`capacitorHttp`, `platform.tokenHttp`)
// – with no `connectTimeout` / `readTimeout` Capacitor 8 waits 600 s, holding the run, signing out and another folder (`stop()`).
describe('TE-1: żądanie tokenu na telefonie (capacitorHttp) ma ten sam limit co fetchHttp', () => {
  const TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token'

  it('Capacitor dostaje connectTimeout i readTimeout (ms); własny zegar dłuższy dla większej treści', async () => {
    const seen: Array<Record<string, unknown>> = []
    const http = capacitorHttp(async (opts) => {
      seen.push(opts)
      return { status: 200, headers: { 'content-type': 'application/json' }, data: '{"access_token":"a"}' }
    })
    const res = await http({ method: 'POST', url: TOKEN_URL, body: 'grant_type=refresh_token' })
    expect(res.json).toEqual({ access_token: 'a' })
    await http({ method: 'PUT', url: TOKEN_URL, body: new Uint8Array(40 * 1024) })
    expect(seen[0]).toMatchObject({ connectTimeout: REPLY_MS, readTimeout: REPLY_MS })
    expect(seen[1]).toMatchObject({ connectTimeout: REPLY_MS, readTimeout: REPLY_MS })
    // A body of 40 KiB: given up after REPLY_MS + 10 s, not before.
    const slow = capacitorHttp(() => new Promise(() => undefined))
    let outcome: unknown = 'pending'
    void slow({ method: 'PUT', url: TOKEN_URL, body: new Uint8Array(40 * 1024) }).then(
      () => (outcome = 'answered'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS + 9_000)
    expect(outcome).toBe('pending')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('brak odpowiedzi – TimeoutError po limicie, nie czekanie bez końca', async () => {
    const http = capacitorHttp(() => new Promise(() => undefined))
    let outcome: unknown = 'pending'
    void http({ method: 'POST', url: TOKEN_URL, body: 'grant_type=refresh_token' }).then(
      () => (outcome = 'answered'),
      (e: unknown) => (outcome = e)
    )
    await vi.advanceTimersByTimeAsync(REPLY_MS - 1)
    expect(outcome).toBe('pending')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(outcome).toBeInstanceOf(TimeoutError)
  })

  it('błąd natywny przed limitem – NetworkError (nie TimeoutError), zegar nie zostaje', async () => {
    const http = capacitorHttp(async () => {
      throw new Error('The Internet connection appears to be offline.')
    })
    const e = await http({ method: 'POST', url: TOKEN_URL, body: 'x' }).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(NetworkError)
    expect(e).not.toBeInstanceOf(TimeoutError)
    expect(vi.getTimerCount()).toBe(0)
  })
})
