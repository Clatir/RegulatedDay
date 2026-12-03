// Docelowy katalog: tests/mobile/ (np. nowy plik tests/mobile/attachments-sweep.test.ts albo przypadek w tests/mobile/host-attachments.test.ts)
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   1) AssertionError: expected { recordThere: false, fileThere: true } to deeply equal { recordThere: true, fileThere: true }
//   2) AssertionError: expected { recordThere: false, …(1) } to deeply equal { Object (recordThere, folderThere) }  (folderThere: true)
// Przyczyna: host telefonu nie podaje `attachmentFiles`, więc attachmentSweep (folder.ts) woła nodeAttachmentFiles.removeDir =
// fs.rm('/rd/attachments/<id>', { recursive: true, force: true }) na lustrze; katalogu pliku pobieranego na żądanie (T4063) lustro
// nie zna – Vfs.rmSync z force nic nie robi, potem records.remove usuwa rekord, a push wysyła tylko usunięcie rekordu. Silnik nigdy nie
// usuwa folderów na OneDrive, a komputer folderu bez rekordu nie sprząta (T806) – plik zostaje na zawsze (łamie D410: „potem aplikacja go kasuje”).
// FV-4: sprzątanie załączników przez prowadzący telefon (D410, T806) – rekord i plik oba znikają z OneDrive albo oba zostają.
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

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const DAY_MS = 24 * 3_600_000
const PHONE = 'iphone-a1b2c3'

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

/** An attachment removed `removedDaysAgo` days ago: its record and its file, only on OneDrive (a computer put them there). */
function removedAttachment(id: string, fileName: string, removedDaysAgo: number): void {
  const a = { id, kind: 'file' as const, name: fileName, file: { fileName, size: 4, ext: extOf(fileName) }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'w1' }, addedAt: 1, removedAt: now - removedDaysAgo * DAY_MS }
  drive.put(`${FOLDER}/attachments/${id}.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${FOLDER}/attachments/${id}/${fileName}`, 'SKAN')
}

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
    newId: () => PHONE
  })
  await host.load()
  expect(await host.open()).toBe(true)
  host.fetchFile = (rel) => engine.fetchFile(rel)
  return host
}

/** The phone on the foreground for `minutes` minutes, a check each minute (settled after 3 min – the leader's tasks run then). */
async function leadFor(h: PhoneHost, minutes: number): Promise<void> {
  for (let i = 0; i < minutes; i++) {
    h.toForeground()
    await h.check()
    expect(h.folder()!.leader.leader).toBe(PHONE)
    now += 60_000
  }
  await vfs.flushed()
  await engine.push()
}

beforeEach(async () => {
  now = placeLogical(DAY, 13 * 60)
  host = null
  drive = new FakeDrive()
  // No computer present (none in the folder at all): the phone on the foreground leads (D805).
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 660, durationMin: 60, fixed: false, origin: 'user' }] }))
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

describe('FV-4: telefon prowadzący sprząta załącznik usunięty 30 dni temu (D410, T806)', () => {
  it('plik nigdy nie pobrany na telefon: po sprzątaniu i wysłaniu rekord i plik na OneDrive oba zniknęły albo oba zostały', async () => {
    removedAttachment('a1', 'skan.pdf', 31)
    const h = await openHost()
    // The file is on OneDrive only (on demand, T4063): the mirror does not know its folder.
    expect(vfs.files().some((f) => f.startsWith('/rd/attachments/a1/'))).toBe(false)
    await leadFor(h, 12)
    const recordThere = drive.read(`${FOLDER}/attachments/a1.json`) != null
    const fileThere = drive.read(`${FOLDER}/attachments/a1/skan.pdf`) != null
    // A file without its record is never deleted later (T806): the two must go together (spec: „prowadzący kasuje plik i rekord”).
    expect({ recordThere, fileThere }).toEqual({ recordThere: fileThere, fileThere })
  })

  it('plik raz podejrzany na telefonie: po sprzątaniu folder attachments/<id>/ nie zostaje pusty na OneDrive', async () => {
    removedAttachment('a2', 'foto.png', 31)
    const h = await openHost()
    expect(await engine.fetchFile('attachments/a2/foto.png')).toBe(true)
    await leadFor(h, 12)
    const recordThere = drive.read(`${FOLDER}/attachments/a2.json`) != null
    const folder = drive.find(`${FOLDER}/attachments/a2`)
    const folderThere = folder != null && !folder.deleted
    expect({ recordThere, folderThere }).toEqual({ recordThere: folderThere, folderThere })
  })
})
