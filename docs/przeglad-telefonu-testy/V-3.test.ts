// Docelowo: tests/mobile/ (np. tests/mobile/history-mirror.test.ts albo (A) dopisać do tests/mobile/folder.test.ts, (B) do tests/mobile/host.test.ts)
// Uruchomienie: npx vitest run tests/mobile/history-mirror.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   (A) AssertionError: expected '{\n  "schema": 1,\n  "id": "r1",\n  "…' to be null
//       (requests/r1.json na OneDrive = treść kopii r1-DESKTOP-A.json z note „z drugiego komputera” – rekord usunięty
//        celowo na komputerze wrócił przez telefon)
//   (B) AssertionError: expected { note: 'z telefonu', …(2) } to match object { schema: 1, id: 'r1', …(3) }
//       (requests/r1.json na OneDrive = { note, updatedAt, updatedBy } – bez id, schema, title, state)
// Przegląd V-3: `.history/` poza lustrem telefonu (T4002, T4063) – `history.lastReason`/`history.list` widzą na telefonie
// pustą historię, więc `RecordStore.joinCopy` łączy kopię rekordu usuniętego celowo jako plik (A3-11), a `hub.resolve`
// przy `removedElsewhere` + „mine” odtwarza rekord z `{}` zamiast z ostatniej wersji.
// V-3: `.history/` poza lustrem telefonu – historia rekordu na telefonie wygląda na pustą.
// (A) kopia konfliktowa rekordu usuniętego celowo na komputerze: telefon ją łączy jako plik (przywraca rekord) i wysyła na OneDrive.
// (B) „Przywróć z moją zmianą” przy rekordzie usuniętym gdzie indziej: na telefonie powstaje rekord bez id, schematu i tytułu.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { nodeFs } from '../../src/main/data/fsio'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-a1b2c3'
const STATE = '/state/rd'
const REQ = paths.record('request', 'r1')
const FULL = { schema: 1, id: 'r1', title: 'Zakupy', state: 'open', note: 'a', updatedAt: 1, updatedBy: 'pca' }

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null

const presence = (at: number) =>
  JSON.stringify({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })

const snapshot = (reason: string, record: unknown, at: number) => JSON.stringify({ savedAt: at, savedBy: 'pca', reason, record }, null, 2)

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, presence(now - 3 * 3_600_000))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [] }))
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

describe('V-3: historia rekordu poza lustrem telefonu', () => {
  it('(A) kopia konfliktowa rekordu usuniętego celowo na komputerze nie wraca jako plik przez telefon (A3-11)', async () => {
    // Usunięty celowo na komputerze: migawka `delete` w historii (na OneDrive), pliku rekordu brak; kopia OneDrive czeka.
    const at = placeLogical(DAY, 9 * 60)
    drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`, snapshot('edit', FULL, at - 60_000))
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, at))
    drive.put(`${FOLDER}/requests/r1-DESKTOP-A.json`, JSON.stringify({ ...FULL, note: 'z drugiego komputera' }))
    await engine.pull()
    const folder = await DataFolder.open({
      fs: nodeFs,
      dataDir: MIRROR,
      stateDir: STATE,
      computer: PHONE,
      device: 'phone',
      computerName: 'iPhone',
      appVersion: '1.48.0',
      clock: { wall: () => now, mono: () => now },
      holidays: marketDay,
      oneDriveRunning: () => true
    })
    await folder.check()
    await folder.close()
    await engine.push()
    // Na komputerze (ten sam układ – tests/fs/folder.test.ts „kopia konfliktowa rekordu usuniętego celowo…”) r1 zostaje usunięty.
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })

  it('(B) „Przywróć z moją zmianą” przy rekordzie usuniętym gdzie indziej: rekord z ostatniej wersji historii, nie same pola edycji', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify(FULL))
    const at = placeLogical(DAY, 9 * 60)
    drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`, snapshot('edit', FULL, at - 60_000))
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, at))
    await engine.pull()
    const kv = new Map<string, string>()
    const store: KeyValue = { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
    const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
    host = new PhoneHost({
      version: '1.48.0',
      kv: store,
      notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted' },
      openUrl: async () => undefined,
      copyText: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => PHONE
    })
    await host.load()
    expect(await host.open()).toBe(true)
    // Komputer usunął r1 (plik zniknął z OneDrive i z lustra), zanim edycja z telefonu doszła do pliku.
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    expect(vfs.get(absOf(REQ))).toBeFalsy()
    const [out] = await host.api.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'z telefonu' }] }])
    expect(out!.status).toBe('removedElsewhere')
    const q = host.folder()!.queue.questions()[0]!
    await host.api.resolve(q.edit.id, 'mine')
    await engine.push()
    const text = drive.read(`${FOLDER}/${REQ}`)
    expect(text).not.toBeNull()
    expect(JSON.parse(text!)).toMatchObject({ schema: 1, id: 'r1', title: 'Zakupy', state: 'open', note: 'z telefonu' })
  })
})
