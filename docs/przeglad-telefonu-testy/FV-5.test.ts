// Docelowy katalog: tests/mobile/ (np. tests/mobile/przeglad-FV-5.test.ts; importy względne jak z tests/mobile/).
// Uruchomienie: npx vitest run tests/mobile/przeglad-FV-5.test.ts --reporter=dot
// Na fa5417cc pierwszy test pada (kontrola przechodzi):
//   AssertionError: expected '{\n  "schema": 1,\n  "id": "r1",\n  "…' to be null
//   - Expected: null
//   + Received: "{ \"schema\": 1, \"id\": \"r1\", \"note\": \"kopia\" }"
//   ❯ expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
// Przegląd FV-5: `.history/` komputerów spoza lustra telefonu (T4002, T4063) – `RecordStore.joinCopy` na telefonie pyta
// historię o powód ostatniej wersji brakującego pliku, dostaje „brak” zamiast „nieznane” i zapisuje rekord z kopii
// konfliktowej od nowa: sprawa usunięta celowo na komputerze wraca na OneDrive (wbrew A3-11, `tests/fs/folder.test.ts`).
import { beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-abc123'
const STATE = '/state/rd'
const REQ = paths.record('request', 'r1')
/** OneDrive's conflict copy made on a computer (Windows: `-<NAZWA KOMPUTERA>`). */
const COPY = 'requests/r1-DESKTOP-ABC.json'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number

const pcPresence = (at: number) => JSON.stringify({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.47.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, pcPresence(now - 60_000))
  drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
  // A conflict copy with a field different on both sides: a question the computer asks, the copy stays meanwhile.
  drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ schema: 1, id: 'r1', note: 'kopia' }))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

function open(): Promise<DataFolder> {
  return DataFolder.open({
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
}

describe('przegląd FV-5: kopia konfliktowa sprawy usuniętej celowo na komputerze', () => {
  it('telefon nie przywraca na OneDrive sprawy usuniętej na komputerze, gdy jej kopia jeszcze leży w folderze (A3-11)', async () => {
    await engine.pull()
    const folder = await open()
    await folder.check()
    // The phone sees the same question as a computer – nothing written yet.
    expect(folder.copyConflicts.get(COPY)?.conflicts.map((c) => c.path)).toEqual([['note']])

    // On the computer: the request removed on purpose instead of answering – its deletion goes to the (synced) history and
    // the file goes; the computer's next scan of copies (≤ 60 s, `COPY_SCAN_MS`) has not come yet, the copy is still there.
    drive.put(`${FOLDER}/.history/request/r1/20261021T080030000Z_delete_ab12.json`, JSON.stringify({ savedAt: now + 30_000, savedBy: 'pca', reason: 'delete', record: { schema: 1, id: 'r1', note: 'a' } }))
    drive.remove(`${FOLDER}/${REQ}`)
    now += 30_000
    await engine.pull()
    now += 31_000
    await folder.check()
    await folder.close()
    await engine.push()

    // Today: the phone takes the missing file for no history at all (T4002: no `.history/<rodzaj>/` in the mirror) and writes
    // the record again from the copy – on OneDrive for every computer.
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })

  it('kontrola: z migawką usunięcia w lustrze (jak na komputerze) kopia idzie do historii, rekord zostaje usunięty', async () => {
    await engine.pull()
    const folder = await open()
    await folder.check()
    drive.remove(`${FOLDER}/${REQ}`)
    now += 30_000
    await engine.pull()
    // The computer's deletion as the phone would know it, had its history been mirrored.
    await nodeFs.writeAtomic(`${MIRROR}/.history/request/r1/20261021T080030000Z_delete_ab12.json`, JSON.stringify({ savedAt: now, savedBy: 'pca', reason: 'delete', record: { schema: 1, id: 'r1', note: 'a' } }))
    now += 31_000
    await folder.check()
    await folder.close()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })
})
