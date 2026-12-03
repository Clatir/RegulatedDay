// D859 (review H-10): a tap of the phone's notification – „Dziś”, without the line's panel opened, and the sighting of its line
// written (`seen(…, 'notification')`) once the bar's view shows it, as a computer does (`index.ts` `sightNotification`, D241) –
// also when the tap started the app and its folder opens only after it (within 10 min).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { DataHub } from '../../src/main/data/hub'
import { WidgetEngine } from '../../src/main/widget'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const LINE = `reserve:${DAY}:body:600`

let now: number
let engine: SyncEngine
let host: PhoneHost | null
let tap: ((n: { line: string | null; day: string | null }) => void) | null

const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

function makeHost(): PhoneHost {
  const kv = new Map<string, string>()
  host = new PhoneHost({
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: {
      show: async () => true,
      plan: async () => undefined,
      onTap: (cb) => {
        tap = cb
      },
      permissionState: async () => 'granted'
    },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3'
  })
  return host
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  tap = null
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
  await engine.pull()
})

afterEach(async () => {
  await host?.close()
  vi.restoreAllMocks()
})

describe('D859: dotknięcie powiadomienia na telefonie', () => {
  it('„Dziś” bez panelu linii i zapis zobaczenia linii (jak na komputerze)', async () => {
    // The bar shows the reserve's line now (a sighting of a question or the reserve's message – D241).
    const sighting = vi.spyOn(WidgetEngine.prototype, 'notificationSighting').mockImplementation((line) => (line === LINE ? [LINE] : []))
    const seen = vi.spyOn(DataHub.prototype, 'seen').mockResolvedValue(1)
    const h = makeHost()
    await h.load()
    expect(await h.open()).toBe(true)
    const pages: string[] = []
    h.navigateOut.on((p) => pages.push(p))
    tap!({ line: LINE, day: DAY })
    expect(pages).toEqual(['today'])
    expect(sighting).toHaveBeenCalledWith(LINE)
    expect(seen).toHaveBeenCalledWith([LINE], 'notification')
  })

  it('powiadomienie bez linii (albo linia już nie w pasku) – tylko „Dziś”, nic nie zapisane', async () => {
    vi.spyOn(WidgetEngine.prototype, 'notificationSighting').mockReturnValue([])
    const seen = vi.spyOn(DataHub.prototype, 'seen').mockResolvedValue(0)
    const h = makeHost()
    await h.load()
    expect(await h.open()).toBe(true)
    tap!({ line: null, day: DAY })
    tap!({ line: 'wait:s1', day: DAY })
    expect(seen).not.toHaveBeenCalled()
  })

  it('dotknięcie uruchomiło aplikację: zobaczenie zapisane, gdy folder się otworzy i pasek pokaże linię (do 10 min)', async () => {
    vi.spyOn(WidgetEngine.prototype, 'notificationSighting').mockImplementation((line) => (line === LINE ? [LINE] : []))
    const seen = vi.spyOn(DataHub.prototype, 'seen').mockResolvedValue(1)
    const h = makeHost()
    await h.load()
    tap!({ line: LINE, day: DAY })
    expect(seen).not.toHaveBeenCalled()
    expect(await h.open()).toBe(true)
    await vi.waitFor(() => expect(seen).toHaveBeenCalledWith([LINE], 'notification'))
    expect(seen).toHaveBeenCalledOnce()
  })
})
