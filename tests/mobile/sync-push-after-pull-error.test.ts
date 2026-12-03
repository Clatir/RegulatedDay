// P-12 (review of the phone, S-5): one file whose download keeps failing with 5xx made every pull fail, and the push went only
// after a pull that went through – the phone's changes never went up. A failed pull is followed by the push (If-Match keeps
// OneDrive's newer versions) – not without a connection or a sign-in (nothing would go), nor into a folder gone.
import { describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { SyncScheduler } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const REQ2 = paths.record('request', 'r2')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (id: string, note: string) => `${JSON.stringify({ schema: 1, id, note })}\n`

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine

async function setup(personal: boolean): Promise<void> {
  drive = new FakeDrive()
  drive.personal = personal
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('r1', 'a'))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
  await engine.pull()
}

describe('P-12 (S-5): trwały 5xx jednego pobrania a wysyłanie', () => {
  it('kontrola: bez błędu pobrania rekord telefonu idzie', async () => {
    await setup(true)
    drive.put(`${FOLDER}/${REQ}`, record('r1', 'b'))
    await vfs.mkdir(absOf('requests'), { recursive: true })
    await vfs.writeFile(absOf(REQ2), record('r2', 'telefon'))
    const sched = new SyncScheduler(engine)
    await sched.syncNow()
    await sched.stop()
    expect(sched.status.state).toBe('idle')
    expect(drive.read(`${FOLDER}/${REQ2}`)).toBe(record('r2', 'telefon'))
  })

  for (const personal of [false, true])
    it(`plik z trwałym 500 przy pobieraniu – rekord dodany na telefonie i tak trafia na OneDrive (personal=${personal})`, async () => {
      await setup(personal)
      // A computer changes r1; OneDrive keeps failing its download (500, every try: the link, the item, its /content).
      const it1 = drive.put(`${FOLDER}/${REQ}`, record('r1', 'b'))
      drive.failWhen(new RegExp(`^GET /(__download|me/drive/items)/${it1.id}(/content)?$`), 500, 1000)
      // A new record made on the phone.
      await vfs.mkdir(absOf('requests'), { recursive: true })
      await vfs.writeFile(absOf(REQ2), record('r2', 'telefon'))
      expect(engine.pending()).toBe(1)
      const sched = new SyncScheduler(engine)
      await sched.syncNow()
      await sched.syncNow()
      await sched.stop()
      expect({ state: sched.status.state, message: sched.status.message, pending: sched.status.pending }).toMatchObject({ pending: 0 })
      expect(drive.read(`${FOLDER}/${REQ2}`)).toBe(record('r2', 'telefon'))
    })

  it('kontrola: odrzucone logowanie przy pobieraniu – bez próby wysłania (stan „auth”)', async () => {
    await setup(false)
    await vfs.mkdir(absOf('requests'), { recursive: true })
    await vfs.writeFile(absOf(REQ2), record('r2', 'telefon'))
    drive.failWhen(/\/delta/, 401, 1000)
    const sched = new SyncScheduler(engine)
    await sched.syncNow()
    await sched.stop()
    expect(sched.status.state).toBe('auth')
    expect(drive.log.filter((l) => l.startsWith('PUT '))).toEqual([])
    expect(engine.pending()).toBe(1)
  })
})
