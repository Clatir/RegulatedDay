// Docelowy katalog: tests/mobile/ (np. tests/mobile/attachments-sweep.test.ts; importy względne jak z tests/mobile/)
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: na OneDrive został plik attachments/zz7/umowa.pdf bez rekordu attachments/zz7.json: expected true to be false // Object.is equality
// Przyczyna: telefon prowadzący (D805) robi attachmentSweep (folder.ts:1604, bez wyłączenia dla device 'phone'); removeDir =
// fs.rm('/rd/attachments/<id>', { recursive, force }) na lustrze, które pliku pobieranego na żądanie (T4063) nie zna – Vfs.rmSync z force
// kończy się sukcesem bez zmian, records.remove usuwa rekord, push wysyła tylko DELETE rekordu. Komputer folderu bez rekordu nie sprząta (T806).
// FS-7: telefon prowadzący sprząta załącznik usunięty > 30 dni temu (D410, T806) – rekord nie może zniknąć z OneDrive bez pliku.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { attachmentJson, extOf } from '@shared/model/attachment'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-11-02'
const FOLDER = 'Dokumenty/Regulated Day'
const DAY_MS = 24 * 3_600_000
const PHONE = 'iphone-0f0f0f'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null

const kv = (): KeyValue => {
  const m = new Map<string, string>()
  return { get: async (k) => m.get(k) ?? null, set: async (k, v) => void m.set(k, v), remove: async (k) => void m.delete(k) }
}
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'b1', categoryId: 'inne', startMin: 600, durationMin: 30, fixed: false, origin: 'user' }] }))
  // A computer added the file and removed it 40 days ago: record + file on OneDrive.
  const name = 'umowa.pdf'
  const a = { id: 'zz7', kind: 'file' as const, name, file: { fileName: name, size: 5, ext: extOf(name) }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'b1' }, addedAt: 1, removedAt: now - 40 * DAY_MS }
  drive.put(`${FOLDER}/attachments/zz7.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${FOLDER}/attachments/zz7/${name}`, 'TAJNE')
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

describe('FS-7', () => {
  it('telefon prowadzi bez komputera: po sprzątaniu i wysłaniu na OneDrive nie zostaje plik załącznika bez rekordu', async () => {
    await engine.pull()
    // On demand only (T4063): the mirror has the record, not the file.
    expect(vfs.get('/rd/attachments/zz7.json')).toBeTruthy()
    expect(vfs.get('/rd/attachments/zz7/umowa.pdf')).toBeFalsy()
    host = new PhoneHost({
      version: '1.48.0',
      kv: kv(),
      notifications: { show: async () => true, permissionState: async () => 'granted', plan: async () => undefined, onTap: () => undefined },
      openUrl: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => PHONE
    })
    await host.load()
    expect(await host.open()).toBe(true)
    let led = false
    for (let i = 0; i < 10; i++) {
      host.toForeground()
      await host.check()
      if (host.folder()!.leader.leader === PHONE) led = true
      now += 60_000
    }
    expect(led).toBe(true)
    await vfs.flushed()
    await engine.push()
    const recordOnDrive = drive.read(`${FOLDER}/attachments/zz7.json`) != null
    const fileOnDrive = drive.read(`${FOLDER}/attachments/zz7/umowa.pdf`) != null
    // The sweep did run on the phone (the record went) …
    // … and T806: a folder that cannot be removed now keeps its record; a folder without a record is never removed later.
    expect(!recordOnDrive && fileOnDrive, 'na OneDrive został plik attachments/zz7/umowa.pdf bez rekordu attachments/zz7.json').toBe(false)
  })
})
