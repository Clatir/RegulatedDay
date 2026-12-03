// Docelowy katalog: tests/mobile/ (np. tests/mobile/vfs-persist-delta.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają oba:
//  (a) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be '{"schema":1,"id":"r1","note":"kompute…'
//      (po restarcie lustro ma starą wersję rekordu, delta jej już nie przyniesie – ta sama przyczyna co FV-2/T-2)
//  (b) AssertionError: expected '{"n":1}\n{"n":3}\n' to contain '{"n":2}'
//      (własny log telefonu wysłany bez If-Match ze starego lustra kasuje na OneDrive linię {"n":2})
// Przyczyna: Vfs.queue czyści `pending` przed zapisem i nie ponawia ścieżek nieudanej paczki, flushed() połyka błąd;
// SyncEngine.applyChanges pomija plik po meta w pamięci i zapisuje deltaLink; pushFile własnych plików – ifMatch: null.
// FS-2: a failed IndexedDB write of the mirror never stops the delta link; after a restart the mirror is older than OneDrive.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const PHONE = 'iphone-abc123'
const REQ = paths.record('request', 'r1')
const LOG = paths.log(DAY, PHONE)
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

/** The mirror's store refusing while `broken` (a full iPhone: the files' writes fail, the sync's small values still go). */
class Broken extends MemoryPersistence {
  broken = false
  refused = 0
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.broken) {
      this.refused++
      throw new Error('QuotaExceededError')
    }
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let persistence: Broken
let state: MemorySyncPersistence
let rootId: string

async function start(): Promise<{ vfs: Vfs; engine: SyncEngine }> {
  // As phone.ts storage(): no onPersistError.
  const vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return { vfs, engine }
}

const text = (vfs: Vfs, rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const tick = () => new Promise<void>((r) => setTimeout(r, 0))

beforeEach(() => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  persistence = new Broken()
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('FS-2: nieudany zapis lustra a link delty', () => {
  it('(a) jeden nieudany zapis zmienionego rekordu: po restarcie lustro ma wersję z OneDrive', async () => {
    const a = await start()
    await a.engine.pull()
    await a.vfs.flushed()
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    persistence.broken = true
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    persistence.broken = false
    // The scheduler's retry: the record in memory has OneDrive's version – skipped, the link saved.
    await a.engine.pull()
    await a.vfs.flushed()
    expect(text(a.vfs, REQ)).toBe(record('komputer'))
    // iOS ends the app; the next start.
    const b = await start()
    await b.engine.pull()
    expect(text(b.vfs, REQ)).toBe(record('komputer'))
  })

  it('(b) zapisy plików nie dochodzą: własny log wysłany z pamięci, po restarcie wysłanie bez If-Match kasuje linię na OneDrive', async () => {
    const a = await start()
    await a.engine.pull()
    a.vfs.mkdirSync(absOf(paths.logDir(DAY)), { recursive: true })
    a.vfs.appendFileSync(absOf(LOG), '{"n":1}\n')
    await a.vfs.flushed()
    await a.engine.push()
    await a.engine.pull()
    await a.vfs.flushed()
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n')
    // The iPhone full: the mirror's writes fail (the synchronous append – nobody told).
    persistence.broken = true
    a.vfs.appendFileSync(absOf(LOG), '{"n":2}\n')
    await tick()
    await a.vfs.flushed()
    // A run: the pull has nothing to write, the push sends the log from memory (its mark gone in memory, the store refuses).
    await a.engine.pull()
    await a.engine.push().catch(() => undefined)
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n{"n":2}\n')
    // The next runs: the echo of the upload skipped by its meta in memory – the delta link moves past it.
    await a.engine.pull()
    await a.engine.pull()
    await a.vfs.flushed()
    expect(persistence.refused).toBeGreaterThan(0)
    // Space freed; iOS ends the app; the next start from the store.
    persistence.broken = false
    const b = await start()
    await b.engine.pull()
    b.vfs.appendFileSync(absOf(LOG), '{"n":3}\n')
    await b.vfs.flushed()
    await b.engine.pull()
    await b.engine.push()
    // The line {"n":2} must stay on OneDrive.
    expect(drive.read(`${FOLDER}/${LOG}`)).toContain('{"n":2}')
  })
})
