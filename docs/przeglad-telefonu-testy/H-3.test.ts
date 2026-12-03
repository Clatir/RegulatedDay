// H-3 – docelowo: tests/mobile/ (np. dopisać do tests/mobile/host.test.ts; importy jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   1) AssertionError: expected [ '/rd/log/2026/2026-06-23/pca.jsonl' ] to deeply equal []
//      (log folderu A pobrany przez stary silnik po close() i vfs.reset zostaje w pierwszej kopii folderu B, także po kolejnej delcie)
//   2) AssertionError: expected [] to deeply equal [ 'log/2026/2026-06-23' ]
//      (ensureLogs dopisuje katalog do fetchedDirs po close() – w folderze B dzień spoza okna nie pobiera swoich logów do końca przebiegu aplikacji)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, dayLogDir, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const A = 'Dokumenty/Regulated Day'
const B = 'Dokumenty/Inny RD'
const OLD = addDays(DAY, -120)

let drive: FakeDrive
let vfs: Vfs
let now: number
let kv: Map<string, string>
let host: PhoneHost | null
/** Downloads wait for it while set (a slow network). */
let hold: Promise<void> | null
let held: string[]

const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

function makeHost(): PhoneHost {
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted' },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3'
  })
  return host
}

function engineFor(folder: string, state = new MemorySyncPersistence(), apply?: (rels: string[], write: () => Promise<void>) => Promise<void>): SyncEngine {
  const http: Http = async (req) => {
    if (hold && req.url.includes('__download')) {
      held.push(req.url)
      await hold
    }
    return drive.http(req)
  }
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  return new SyncEngine({ vfs, graph, state, rootId: drive.find(folder)!.id, now: () => now, ...(apply ? { apply } : {}) })
}

const dayJson = (d: string) => JSON.stringify({ schema: 1, date: d, wakeMin: 420, blocks: [] })
const line = (d: string, k: string) => `${JSON.stringify({ k, at: placeLogical(d, 8 * 60) })}\n`

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  kv = new Map()
  host = null
  hold = null
  held = []
  drive = new FakeDrive()
  for (const f of [A, B]) {
    drive.put(`${f}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${f}/${paths.day(DAY)}`, dayJson(DAY))
    drive.put(`${f}/${paths.day(OLD)}`, dayJson(OLD))
  }
  // The old day's log: folder A – computer pca, folder B – computer pcb.
  drive.put(`${A}/${paths.log(OLD, 'pca')}`, line(OLD, 'app.start'))
  drive.put(`${B}/${paths.log(OLD, 'pcb')}`, line(OLD, 'app.start'))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
})

afterEach(async () => {
  hold = null
  await host?.close()
})

describe('H-3: close() nie czeka na pobieranie logów dnia (ensureLogs)', () => {
  it('folder A zamknięty w trakcie pobierania logów starego dnia, lustro wyczyszczone, pierwsza kopia B: nic z A w lustrze, logi B pobrane', async () => {
    const h = makeHost()
    await h.load()
    const engineA = engineFor(A, new MemorySyncPersistence(), h.applyExternal)
    await engineA.init()
    await engineA.pull()
    expect(await h.open()).toBe(true)
    h.fetchDayLogs = (dir) => engineA.fetchDir(dir)

    // A slow network: the old day's log of A hangs on its download.
    let release!: () => void
    hold = new Promise<void>((r) => (release = r))
    const reading = h.api.dayData(OLD).catch(() => 'nie wczytany')
    await vi.waitFor(() => expect(held).toHaveLength(1))

    // forgetMirror (phone.ts): stopSync → host.close → (last run) → vfs.reset → state.clear.
    h.fetchDayLogs = null
    h.fetchFile = null
    await h.close()
    await vfs.flushed()
    await vfs.reset()

    // firstSync of B: a new engine, the whole folder listed.
    const stateB = new MemorySyncPersistence()
    hold = null
    const engineB = engineFor(B, stateB, h.applyExternal)
    await engineB.init()
    await engineB.pull()

    // The old engine's download comes now.
    release()
    await reading
    await vfs.flushed()
    await engineB.pull()

    // Nothing of folder A in B's copy.
    expect(vfs.files().filter((f) => f.includes(`${OLD}/pca`))).toEqual([])

    // B opened by the same host: its old day's logs fetched at its read.
    expect(await h.open()).toBe(true)
    const asked: string[] = []
    h.fetchDayLogs = (dir) => {
      asked.push(dir)
      return engineB.fetchDir(dir)
    }
    await h.api.dayData(OLD)
    expect(asked).toEqual([dayLogDir(OLD)])
    expect(vfs.get(absOf(paths.log(OLD, 'pcb')))?.data).toBeTruthy()
  })

  it('pobieranie A kończy się po close(), przed vfs.reset: dzień B i tak pobiera swoje logi (fetchedDirs nie przenosi A do B)', async () => {
    const h = makeHost()
    await h.load()
    const engineA = engineFor(A, new MemorySyncPersistence(), h.applyExternal)
    await engineA.init()
    await engineA.pull()
    expect(await h.open()).toBe(true)
    h.fetchDayLogs = (dir) => engineA.fetchDir(dir)
    let release!: () => void
    hold = new Promise<void>((r) => (release = r))
    const reading = h.api.dayData(OLD).catch(() => 'nie wczytany')
    await vi.waitFor(() => expect(held).toHaveLength(1))

    h.fetchDayLogs = null
    h.fetchFile = null
    await h.close()
    // The download ends before the copy goes (its file goes with it).
    release()
    await reading
    hold = null
    await vfs.flushed()
    await vfs.reset()
    const engineB = engineFor(B, new MemorySyncPersistence(), h.applyExternal)
    await engineB.init()
    await engineB.pull()
    expect(vfs.files().filter((f) => f.includes(`${OLD}/pca`))).toEqual([])

    expect(await h.open()).toBe(true)
    const asked: string[] = []
    h.fetchDayLogs = (dir) => {
      asked.push(dir)
      return engineB.fetchDir(dir)
    }
    await h.api.dayData(OLD)
    expect(asked).toEqual([dayLogDir(OLD)])
    expect(vfs.get(absOf(paths.log(OLD, 'pcb')))?.data).toBeTruthy()
  })
})
