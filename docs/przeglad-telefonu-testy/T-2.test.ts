// Docelowy katalog: tests/mobile/ (np. tests/mobile/vfs-persist-pull.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają wszystkie trzy (pamięć przed restartem ma 'b' / brak rekordu – asercje przed restartem przechodzą):
//  1) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be '{"schema":1,"id":"r1","note":"b"}\n'
//  2) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null
//  3) AssertionError: expected '{"schema":1,"id":"r1","note":"edytowa…' to be null
// T-2 (ta sama przyczyna co FV-2): Vfs.queue nie oddaje ścieżek nieudanej paczki do `pending`, flushed() połyka błąd,
// SyncEngine.applyChanges pomija plik po meta w pamięci i zapisuje deltaLink.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let persistence: MemoryPersistence
let state: MemorySyncPersistence
let rootId: string
let vfs: Vfs
let engine: SyncEngine

async function engineFor(v: Vfs): Promise<SyncEngine> {
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const e = new SyncEngine({ vfs: v, graph, state, rootId, now: () => NOW })
  await e.init()
  return e
}

async function restart(): Promise<{ vfs: Vfs; engine: SyncEngine }> {
  await vfs.flushed()
  const again = new Vfs(persistence, { synced: syncedPath })
  await again.load()
  useVfs(again)
  return { vfs: again, engine: await engineFor(again) }
}

const localIn = (v: Vfs, rel: string) => {
  const e = v.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
  engine = await engineFor(vfs)
  await engine.pull()
  await vfs.flushed()
})

describe('przegląd T-2: zapis lustra w IndexedDB nie udał się raz w trakcie pobierania', () => {
  it('zmiana z komputera: po następnym przebiegu i restarcie jest w kopii', async () => {
    drive.put(`${FOLDER}/${REQ}`, record('b'))
    persistence.failNext = new Error('QuotaExceededError')
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    await engine.pull()
    expect(localIn(vfs, REQ)).toBe(record('b'))
    const r = await restart()
    await r.engine.pull()
    expect(localIn(r.vfs, REQ)).toBe(record('b'))
  })

  it('rekord usunięty na komputerze: po następnym przebiegu i restarcie nie wraca', async () => {
    drive.remove(`${FOLDER}/${REQ}`)
    persistence.failNext = new Error('QuotaExceededError')
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    await engine.pull()
    expect(localIn(vfs, REQ)).toBeNull()
    const r = await restart()
    await r.engine.pull()
    expect(localIn(r.vfs, REQ)).toBeNull()
  })

  it('rekord usunięty na komputerze, po restarcie edytowany tutaj: nie wraca na OneDrive', async () => {
    drive.remove(`${FOLDER}/${REQ}`)
    persistence.failNext = new Error('QuotaExceededError')
    await expect(engine.pull()).rejects.toThrow('QuotaExceededError')
    await engine.pull()
    const r = await restart()
    await r.engine.pull()
    if (localIn(r.vfs, REQ) != null) {
      await r.vfs.writeFile(absOf(REQ), record('edytowany'))
      await r.engine.push()
      await r.engine.push()
    }
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })
})
