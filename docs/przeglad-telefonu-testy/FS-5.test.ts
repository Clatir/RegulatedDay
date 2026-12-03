// Docelowo: tests/mobile/ (np. tests/mobile/history-sync.test.ts albo dopisać do tests/mobile/folder.test.ts)
// Uruchomienie: npx vitest run tests/mobile/history-sync.test.ts --reporter=dot
// Na fa5417cc padają oba:
//   (1) AssertionError: expected '{\n  "schema": 1,\n  "id": "r1",\n  "…' to be null   ❯ expect(onDrive(REQ)).toBeNull()
//       (na OneDrive wraca requests/r1.json z treścią kopii – note: 'b' – mimo migawki _delete_ komputera w .history/request/r1/)
//   (2) AssertionError: expected false to be true   ❯ expect(snaps.some((p) => p.includes('_delete_'))).toBe(true)
//       (po usunięciu na telefonie i push w .history/request/r1/ na OneDrive nie ma żadnej migawki)
// Przegląd FS-5: placeOf (src/mobile/sync/engine.ts:49) przepuszcza z .history/ tylko .history/.removed/*.json (T4002, T4063);
// RecordStore.joinCopy (src/main/data/records.ts) przy braku pliku kanonicznego pyta lastReason w historii lustra – na telefonie
// nie ma tam usunięcia zrobionego na komputerze, więc zapisuje rekord z kopii, a push (newOnly) wysyła go na OneDrive.
// FS-5: the history of records (`.history/<kind>/<id>/`) never goes between the phone and OneDrive (T4002, T4063).
import { beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { eventLine } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import type { AnyEvent } from '@shared/model/events'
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
const COPY = 'requests/r1-DESKTOP-ABC.json'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number

const pcEvent = (n: number, at: number): AnyEvent => ({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at }) as unknown as AnyEvent
const pcPresence = (at: number) => JSON.stringify({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.47.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  drive = new FakeDrive()
  const at = placeLogical(DAY, 9 * 60)
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, pcPresence(at - 3 * 3_600_000))
  drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [] }))
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, eventLine(pcEvent(0, at)))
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

const onDrive = (rel: string) => drive.read(`${FOLDER}/${rel}`)

describe('FS-5: historia rekordów a telefon', () => {
  it('rekord usunięty na komputerze przy kopii konfliktowej z pytaniem: telefon go nie przywraca z kopii', async () => {
    // An OneDrive copy with a field different on both sides: a question on the phone (and on the computer).
    drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ schema: 1, id: 'r1', note: 'b' }))
    await engine.pull()
    const folder = await open()
    await folder.check()
    expect(folder.copyConflicts.get(COPY)?.canonical).toBe(REQ)
    // The computer removes the record (its last version in the shared history – `delete`); its next joining of copies has not
    // run yet (≤ 60 s, or it was shut down meanwhile).
    drive.put(`${FOLDER}/.history/request/r1/20261021T080500000Z_delete_ab.json`, JSON.stringify({ savedAt: now, savedBy: 'pca', reason: 'delete', record: { schema: 1, id: 'r1', note: 'a' } }))
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    now += 61_000
    await folder.check()
    await engine.push()
    // The spec: „zapis nigdy po cichu nie przywraca rekordu usuniętego gdzie indziej” (A3-11, records.ts joinCopy).
    expect(onDrive(REQ)).toBeNull()
    await folder.close()
  })

  it('rekord usunięty na telefonie: migawka usunięcia trafia na OneDrive (komputer ją widzi w „Ostatnio usunięte”)', async () => {
    await engine.pull()
    const folder = await open()
    const [out] = await folder.edit([{ rel: REQ, edits: [], remove: true }])
    expect(out!.status).toBe('applied')
    await engine.push()
    expect(onDrive(REQ)).toBeNull()
    const snaps = drive.files(FOLDER).filter((p) => p.startsWith('.history/request/r1/'))
    expect(snaps.some((p) => p.includes('_delete_'))).toBe(true)
    await folder.close()
  })
})
