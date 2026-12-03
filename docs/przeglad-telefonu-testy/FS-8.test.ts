// Docelowo: tests/mobile/fs8-request-timeout.test.ts (projekt vitest „mobile”; importy względne jak z tests/mobile/).
// Uruchomienie: npx vitest run tests/mobile/fs8-request-timeout.test.ts --reporter=dot
// Na fa5417cc (kontrola przechodzi, trzy pozostałe padają):
//   × fetchHttp: żądanie, na które nic nie przychodzi, …  → expected 'w toku' to be an instance of NetworkError
//   × harmonogram: zawieszona delta – po 5 min stan nie „syncing” …  → expected 'syncing' not to be 'syncing'
//   × „Inny folder” i „Wyloguj” (stopSync → stop()) …  → expected false to be true
// FS-8: an HTTP request of the sync that never ends (a connection dead without an error – WKWebView's own timeout on iOS is
// INT_MAX, `fetch` has none) must not hold the sync, nor `stop()` (another folder, signing out) for ever.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { fetchHttp, NetworkError } from '../../src/mobile/sync/http'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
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

describe('FS-8: żądanie bez odpowiedzi nie zatrzymuje synchronizacji na zawsze', () => {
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
})
