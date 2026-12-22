// TE-5 (review 1.69.2): going to the background (`syncNow(true, true)`, T4416) while a run's pull is under way – the delta's
// pages of the daily full listing, the downloads – the change made here goes up at once: the pull gives way (`PullCutError`,
// its requests under way left, their answers dropped, nothing of it kept), the run's push goes, the run asked for follows.
// iOS suspends the app a few seconds after it leaves the front (no `beginBackgroundTask` – T4416, H-5).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const PHONE = 'iphone-abc123'
const LOG = paths.log(DAY, PHONE)
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let sched: SyncScheduler
/** Requests held (never answered until let go) – those `hold` matches. */
let hold: ((req: HttpRequest) => boolean) | null
let held: Array<() => void>

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${LOG}`, '{"id":"e1"}\n')
  drive.put(`${FOLDER}/requests/r1.json`, '{"id":"r1","v":1}')
  hold = null
  held = []
  const http: Http = async (req) => {
    if (hold?.(req)) await new Promise<void>((r) => held.push(r))
    return drive.http(req)
  }
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
  await engine.pull()
  sched = new SyncScheduler(engine, {})
})

afterEach(async () => {
  hold = null
  for (const go of held.splice(0)) go()
  await sched.stop()
})

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

describe('TE-5: zejście w tło w trakcie pobierania – zmiana idzie od razu', () => {
  it('pobieranie listy zmian trwa – wysłanie nie czeka na jego koniec; potem przebieg zamówiony pobiera i kończy „idle”', async () => {
    hold = (req) => /\/delta/.test(req.url)
    const running = sched.start()
    await vi.waitFor(() => expect(held.length).toBe(1))
    await vfs.writeFile(absOf(LOG), '{"id":"e1"}\n{"id":"e2"}\n')
    drive.put(`${FOLDER}/requests/r1.json`, '{"id":"r1","v":2}')
    const background = sched.syncNow(true, true)
    // The change is on OneDrive while the delta still has no answer.
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n{"id":"e2"}\n'))
    expect(held.length).toBeGreaterThanOrEqual(1)
    hold = null
    for (const go of held.splice(0)) go()
    await running
    await background
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0, copies: [] })
    expect(local('requests/r1.json')).toBe('{"id":"r1","v":2}')
    expect(local(LOG)).toBe('{"id":"e1"}\n{"id":"e2"}\n')
    expect(drive.files(FOLDER).filter((p) => p.includes('-IPHONE-'))).toEqual([])
  })

  it('pobieranie pliku trwa – wysłanie nie czeka; pobrany po puszczeniu nic nie zapisuje, następny przebieg bierze plik', async () => {
    drive.put(`${FOLDER}/requests/r1.json`, '{"id":"r1","v":3}')
    hold = (req) => /__download/.test(req.url)
    const running = sched.start()
    await vi.waitFor(() => expect(held.length).toBe(1))
    await vfs.writeFile(absOf(LOG), '{"id":"e1"}\n{"id":"e3"}\n')
    const background = sched.syncNow(true, true)
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n{"id":"e3"}\n'))
    expect(local('requests/r1.json')).toBe('{"id":"r1","v":1}')
    hold = null
    for (const go of held.splice(0)) go()
    await running
    await background
    expect(sched.status).toMatchObject({ state: 'idle', pending: 0 })
    expect(local('requests/r1.json')).toBe('{"id":"r1","v":3}')
  })

  it('bez przejścia w tło (zwykłe „teraz” w trakcie) – pobieranie nie jest przerywane', async () => {
    hold = (req) => /\/delta/.test(req.url)
    const running = sched.start()
    await vi.waitFor(() => expect(held.length).toBe(1))
    await vfs.writeFile(absOf(LOG), '{"id":"e1"}\n{"id":"e4"}\n')
    const now = sched.syncNow(true)
    await new Promise((r) => setTimeout(r, 50))
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n')
    hold = null
    for (const go of held.splice(0)) go()
    await running
    await now
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n{"id":"e4"}\n')
  })
})
