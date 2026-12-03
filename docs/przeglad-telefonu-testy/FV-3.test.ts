// Docelowy katalog: tests/mobile/ (osobny plik, np. tests/mobile/sync-race.test.ts, albo dwa przypadki w tests/mobile/sync.test.ts)
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   AssertionError: expected false to be true // Object.is equality
//   1) pobranie: REQ = {"note":"komputer"}, dirty 0, kopia r1-IPHONE-… = „telefon 1”, „telefon 2” nie ma nigdzie
//   2) odrzucone usunięcie: REQ = {"note":"komputer"}, dirty 0, bez kopii – „telefon przywrócony” nie ma nigdzie
// Przyczyna: SyncEngine.takeRemote czyta wpis `e` przed `await vfs.writeFile(kopia)` (czeka na IndexedDB – makrozadanie),
// po nim woła `applyRemote` bez sprawdzenia, czy `dirty` się zmienił; pushRemoval po itemUnder + download woła
// `applyRemote` bez ponownego odczytu wpisu. Vfs.applyRemote ustawia dirty 0 bezwarunkowo.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

/** IndexedDB that holds a write until released – armed by a predicate on the write's paths. */
class GatedPersistence extends MemoryPersistence {
  hold: ((puts: readonly StoredEntry[]) => boolean) | null = null
  held: Promise<void> | null = null
  private release: (() => void) | null = null
  private reached: (() => void) | null = null
  readonly reachedP = new Promise<void>((r) => (this.reached = r))
  open(): void {
    this.release?.()
  }
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.hold && this.hold(puts)) {
      this.hold = null
      this.held = new Promise<void>((r) => (this.release = r))
      this.reached?.()
      await this.held
    }
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let vfs: Vfs
let persistence: GatedPersistence
let rootId: string

function engineFor(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId, now: () => NOW })
  return engine.init().then(() => engine)
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  persistence = new GatedPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  rootId = drive.find(FOLDER)!.id
})

const text = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** The data folder's atomic write of a record (`main/data` over `node/fs`): a temp file, then a rename – all synchronous. */
const atomicWrite = (rel: string, content: string) => {
  const tmp = `${absOf(rel)}.tmp-zz1`
  void vfs.writeFileSync(tmp, content)
  void vfs.renameSync(tmp, absOf(rel))
}

describe('FV-3: zmiana na telefonie w trakcie pracy synchronizacji', () => {
  it('pobranie: druga zmiana rekordu zapisana, gdy kopia -IPHONE- czeka na IndexedDB, nie ginie', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    await vfs.flushed()
    persistence.hold = (puts) => puts.some((p) => p.path.includes('-IPHONE-'))
    const pulling = engine.pull()
    await persistence.reachedP
    // The user saves the next change of the same record now (the UI's event – a macrotask while IndexedDB writes).
    atomicWrite(REQ, record('telefon 2'))
    expect(text(REQ)).toBe(record('telefon 2'))
    persistence.open()
    await pulling
    await vfs.flushed()
    const here = vfs.files().filter((p) => dec.decode(vfs.readFileSync(p)) === record('telefon 2'))
    const reqEntry = vfs.get(absOf(REQ))!
    // „telefon 2” kept: in the file still to send, or in a copy.
    expect(here.length > 0 && (here.some((p) => p !== absOf(REQ)) || reqEntry.dirty > 0)).toBe(true)
  })

  it('odrzucone usunięcie: plik zapisany znowu, gdy telefon pobiera wersję komputera, nie ginie bez kopii', async () => {
    let armed = false
    let gate: Promise<void> | null = null
    let release: (() => void) | null = null
    let reached: (() => void) | null = null
    const reachedP = new Promise<void>((r) => (reached = r))
    const http: Http = async (req) => {
      if (armed && gate === null && req.method === 'GET' && req.url.includes('/__download/')) {
        gate = new Promise<void>((r) => (release = r))
        reached!()
        await gate
      }
      return drive.http(req)
    }
    const engine = await engineFor(http)
    await engine.pull()
    // Removed here (tombstone), changed on a computer before the removal went.
    await vfs.rm(absOf(REQ))
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    armed = true
    const pushing = engine.push()
    await reachedP
    // Meanwhile the removal undone here: the phone's version written again.
    atomicWrite(REQ, record('telefon przywrócony'))
    release!()
    await pushing
    await vfs.flushed()
    const here = vfs.files().filter((p) => dec.decode(vfs.readFileSync(p)) === record('telefon przywrócony'))
    const reqEntry = vfs.get(absOf(REQ))!
    expect(here.length > 0 && (here.some((p) => p !== absOf(REQ)) || reqEntry.dirty > 0)).toBe(true)
  })
})
