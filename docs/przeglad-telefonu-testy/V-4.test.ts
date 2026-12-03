// Docelowy katalog: tests/mobile/ (np. jako nowy przypadek w tests/mobile/host.test.ts albo osobny plik tests/mobile/attachment-sweep-phone.test.ts).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada: AssertionError: expected { record: false, file: true } to deeply equal { record: false, file: false }
//   (rekord attachments/a1.json usunięty z OneDrive przez telefon prowadzący, plik attachments/a1/zdjecie.jpg zostaje).
// V-4: sprzątanie załączników (D410, T806) przez telefon prowadzący – plik nigdy nie pobrany do lustra zostaje na OneDrive.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { ATTACHMENT_KEEP_MS, attachmentJson, extOf } from '@shared/model/attachment'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null

const store = (): KeyValue => {
  const kv = new Map<string, string>()
  return { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
}
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
const presence = (computer: string, at: number) =>
  JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

async function openHost(): Promise<PhoneHost> {
  await engine.pull()
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: { show: async () => true, permissionState: async () => 'granted', plan: async () => undefined, onTap: () => undefined },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3'
  })
  await host.load()
  expect(await host.open()).toBe(true)
  return host
}

beforeEach(async () => {
  now = placeLogical(DAY, 13 * 60)
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', now - 3 * 3_600_000))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 660, durationMin: 60, fixed: false, origin: 'user' }] }))
  // Usunięty 31 dni temu; plik nigdy nie otwierany na telefonie (w lustrze tylko na żądanie – T4002/T4063).
  const a = {
    id: 'a1',
    kind: 'file' as const,
    name: 'zdjecie.jpg',
    file: { fileName: 'zdjecie.jpg', size: 8, ext: extOf('zdjecie.jpg') },
    link: null,
    owner: { scope: 'day' as const, date: DAY, blockId: 'w1' },
    addedAt: 1,
    removedAt: now - ATTACHMENT_KEEP_MS - 24 * 3_600_000
  }
  drive.put(`${FOLDER}/attachments/a1.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'JPGBYTES')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

afterEach(async () => {
  await host?.close()
})

describe('V-4 – sprzątanie załączników przez telefon prowadzący', () => {
  it('rekord usunięty po 30 dniach – plik załącznika też znika z OneDrive (dziś zostaje)', async () => {
    const h = await openHost()
    expect(vfs.get('/rd/attachments/a1/zdjecie.jpg')).toBeUndefined()
    for (let i = 0; i < 4; i++) {
      now += 4 * 60_000
      await h.check()
    }
    expect(h.folder()!.leader.leader).toBe('iphone-a1b2c3')
    await engine.push()
    const state = { record: drive.read(`${FOLDER}/attachments/a1.json`) != null, file: drive.read(`${FOLDER}/attachments/a1/zdjecie.jpg`) != null }
    expect(state.record).toBe(false)
    expect(state).toEqual({ record: false, file: false })
  })
})
