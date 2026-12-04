// The phone's question of its own conflict copy (P-6, D836, T4480–T4484), over its mirror of OneDrive: the phone changed a
// record without network, a computer changed the same field meanwhile – the computer's version becomes the file, the phone's
// goes beside it as `-IPHONE-`. On the phone the copy is „mine” („ten telefon”, the computer by its name), so „Zostaw moje”
// leaves the phone's change on OneDrive and the copy goes.
import { beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { isPhoneCopy, paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataHub } from '../../src/main/data/hub'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-abc123'
const REQ = paths.record('request', 'r1')

let drive: FakeDrive
let engine: SyncEngine
let now: number

const task = (title: string, at: number, by: string) => JSON.stringify({ schema: 1, id: 'r1', kind: 'task', title, note: '', updatedAt: at, updatedBy: by }, null, 2)
const onDrive = (rel: string) => drive.read(`${FOLDER}/${rel}`)

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  drive = new FakeDrive()
  const at = now - 3_600_000
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1 }))
  drive.put(`${FOLDER}/.presence/pca.json`, JSON.stringify({ format: 1, computer: 'pca', name: 'PC-DOM', appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at }))
  drive.put(`${FOLDER}/${REQ}`, task('Wymienić filtr', at, 'pca'))
  const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
  await engine.pull()
})

/** The phone's data hub over the mirror (as `PhoneHost` opens it): the checks only when the test asks. */
async function phoneHub(): Promise<DataHub> {
  const hub = new DataHub({
    userData: '/state',
    computer: () => PHONE,
    computerName: 'iPhone',
    device: 'phone',
    appVersion: '1.48.0',
    runId: 'run-1',
    holidays: marketDay,
    idleSeconds: () => 0,
    oneDriveRunning: () => true,
    log: () => undefined,
    writeGuardPlan: false,
    extraBackupDir: () => null,
    previousVersion: () => null,
    onChange: () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
  })
  expect(await hub.open(MIRROR)).toBe(true)
  // Its first check done: the sync's writes below never meet a check in the middle (the phone's own order – `apply`).
  await hub.service!.tick()
  return hub
}

describe('telefon: konflikt z własną kopią -IPHONE- (D836)', () => {
  it('pytanie: „ten telefon” = zmiana telefonu, „PC-DOM” = komputera; „Zostaw moje” zostawia na OneDrive zmianę telefonu, kopia znika', async () => {
    const hub = await phoneHub()
    try {
      const [out] = await hub.edit([{ rel: REQ, edits: [{ path: ['title'], base: 'Wymienić filtr', value: 'Wymienić filtr w kuchni' }] }])
      expect(out!.status).toBe('applied')
      // Meanwhile the computer changes the same field on OneDrive.
      drive.put(`${FOLDER}/${REQ}`, task('Wymienić filtr wody', now, 'pca'))
      const first = await engine.push()
      expect(first.copies).toHaveLength(1)
      const copy = first.copies[0]!
      // The name the sync gives it is the one the question knows for the phone's own (T4480).
      expect(isPhoneCopy(copy)).toBe(true)
      await engine.push()
      expect(JSON.parse(onDrive(copy)!)).toMatchObject({ title: 'Wymienić filtr w kuchni' })
      expect(JSON.parse(onDrive(REQ)!)).toMatchObject({ title: 'Wymienić filtr wody' })

      now += 61_000
      await hub.service!.tick()
      const [q] = (await hub.view()).questions
      expect(q).toMatchObject({ rel: REQ, kind: 'conflict', fields: [{ path: ['title'], mine: 'Wymienić filtr w kuchni', theirs: 'Wymienić filtr wody' }], sides: { mine: 'ten telefon', theirs: 'PC-DOM' } })

      await hub.resolve(q!.id, 'mine')
      expect((await hub.view()).questions).toEqual([])
      await engine.push()
      expect(JSON.parse(onDrive(REQ)!)).toMatchObject({ title: 'Wymienić filtr w kuchni' })
      expect(onDrive(copy)).toBeNull()
    } finally {
      await hub.close('quit')
    }
  })
})
