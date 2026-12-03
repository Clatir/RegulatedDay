// Docelowy katalog: tests/mobile/ (np. tests/mobile/vfs-persist-edit.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//  AssertionError: expected { note: 'a', dirty: false } to deeply equal { note: 'z telefonu', dirty: true }
// V-2: a failed IndexedDB write of a record is never retried nor undone in memory – the edit queue then finds the new value
// in memory, takes the entry for applied and stores the queue empty; after a restart (no network meanwhile) the edit is gone.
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
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-abc123'
/** The phone's own state of the folder (journal, queue): in the mirror's database, outside the data folder – never synced. */
const STATE = '/state/rd'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()

let drive: FakeDrive
let vfs: Vfs
let persistence: MemoryPersistence
let engine: SyncEngine
let now: number

const pcEvent = (n: number, at: number, k = 'observe.alive'): AnyEvent => ({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: 1, day: DAY, dom: 'meta', k, at }) as unknown as AnyEvent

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
  drive.put(`${FOLDER}/${paths.log('2026-06-01', 'pca')}`, eventLine(pcEvent(0, placeLogical('2026-06-01', 600))))
  drive.put(`${FOLDER}/${paths.grades('2026', 'pca')}`, '{"day":"2026-10-01"}\n')
  drive.put(`${FOLDER}/.history/.removed/20261020T100000Z_ab12cd34.json`, '{}')
  drive.put(`${FOLDER}/.history/request/r1/20261020T100000Z_edit_ab.json`, '{}')
  drive.put(`${FOLDER}/backups/daily/2026-10-20.zip`, 'zip')
  drive.put(`${FOLDER}/attachments/a1.json`, JSON.stringify({ schema: 1, id: 'a1' }))
  drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

/** The folder opened on the phone as the phone's data folder (`device: 'phone'`, T4010). */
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

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}



describe('V-2: nieudany zapis do IndexedDB', () => {
  it('edycja, której zapis rekordu do bazy padł raz, nie znika po restarcie bez sieci', async () => {
    await engine.pull()
    const folder = await open()
    await folder.check()
    await vfs.flushed()
    // The next IndexedDB batch holding the record fails once (a full phone / a transaction aborted).
    const real = persistence.write.bind(persistence)
    let failed = 0
    persistence.write = async (puts, deletes) => {
      if (!failed && puts.some((p) => p.path === absOf(REQ))) {
        failed++
        throw new DOMException('quota', 'QuotaExceededError')
      }
      return real(puts, deletes)
    }
    const [out] = await folder.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'z telefonu' }] }])
    expect(failed).toBe(1)
    expect(out!.status).toBe('waiting')
    // Memory already holds the new content and its mark.
    expect(JSON.parse(local(REQ)!)).toMatchObject({ note: 'z telefonu' })
    expect(JSON.parse(dec.decode(persistence.entries.get(absOf(REQ))!.data!))).toMatchObject({ note: 'a' })
    now += 20_000
    await folder.check()
    await folder.close()
    await vfs.flushed()
    // iOS ends the app (no network meanwhile): the next start reads IndexedDB.
    const again = new Vfs(persistence, { synced: syncedPath })
    await again.load()
    useVfs(again)
    vfs = again
    now += 5 * 60_000
    const reopened = await open()
    const view = await reopened.recordView(REQ)
    const dirty = again.dirtyEntries().map((e) => e.path).includes(absOf(REQ))
    await reopened.close()
    expect({ note: (view as { note?: string }).note, dirty }).toEqual({ note: 'z telefonu', dirty: true })
  })
})
