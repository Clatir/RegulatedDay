// FS-6 – docelowo: tests/mobile/ (np. dopisać do tests/mobile/sync.test.ts i tests/mobile/host.test.ts; importy jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Wolny zapis IndexedDB (jak na iOS – milisekundy) modeluje SlowIdb: jeden zapis czeka na release().
// Na fa5417cc padają oba przypadki:
//   (a) AssertionError: expected [ …(2) ] to include '{"schema":1,"id":"r1","note":"telefon…'
//       (plik = wersja komputera z dirty 0, kopia -IPHONE- = „telefon 1”; druga zmiana telefonu nigdzie – takeRemote
//       czeka na zapis kopii, potem applyRemote kładzie OneDrive na nowszą zmianę)
//   (c) AssertionError: {"status":"applied","wakeMin":450,"w1":60,"copies":[]}: expected false to be true
//       (kolejka edycji czyta dzień, czeka na migawkę historii; w tym czasie pobranie kładzie wersję komputera (w1 = 90);
//       zapis kolejki ją nadpisuje i dziedziczy jej eTag – If-Match przechodzi, zmiana komputera ginie bez kopii i pytania;
//       PhoneHost.applyExternal nie idzie przez queue.exclusive)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const dec = new TextDecoder()

/** IndexedDB as slow as on iOS, on demand: a write whose paths match `holdWhen` waits for `release()`. */
class SlowIdb extends MemoryPersistence {
  holdWhen: ((path: string) => boolean) | null = null
  held = 0
  private gate: Promise<void> | null = null
  private open: (() => void) | null = null
  release(): void {
    this.open?.()
    this.gate = null
    this.open = null
  }
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    const match = this.holdWhen
    if (match && [...puts.map((p) => p.path), ...deletes].some(match)) {
      this.holdWhen = null
      this.held++
      this.gate = new Promise<void>((r) => (this.open = r))
      await this.gate
    }
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let idb: SlowIdb
let vfs: Vfs
let now: number

const graphOf = () => new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })

describe('FS-6 (a): takeRemote – zmiana telefonu w czasie zapisu kopii -IPHONE-', () => {
  const FOLDER = 'Regulated Day'
  const REQ = paths.record('request', 'r1')
  const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

  beforeEach(async () => {
    now = placeLogical(DAY, 10 * 60 + 15)
    drive = new FakeDrive()
    drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
    drive.put(`${FOLDER}/${REQ}`, record('a'))
    idb = new SlowIdb()
    vfs = new Vfs(idb, { synced: syncedPath })
    await vfs.load()
    useVfs(vfs)
  })

  it('druga edycja telefonu w trakcie zapisu kopii zostaje (w pliku, w kopii albo do wysłania)', async () => {
    const engine = new SyncEngine({ vfs, graph: graphOf(), state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
    await engine.init()
    await engine.pull()
    // The phone's first change, not sent yet; the computer changes the same record meanwhile.
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    // IndexedDB slow at the copy's write (as on iOS – milliseconds).
    idb.holdWhen = (p) => p.includes('-IPHONE-')
    const pulling = engine.pull()
    await vi.waitFor(() => expect(idb.held).toBe(1))
    // The queue of edits lays the user's next change of the same record now (writeAtomic: temp + rename).
    vfs.writeFileSync(`${absOf(REQ)}.tmp-zz`, record('telefon 2'))
    const laid = vfs.renameSync(`${absOf(REQ)}.tmp-zz`, absOf(REQ))
    idb.release()
    await laid
    const pulled = await pulling
    await vfs.flushed()
    const texts = [REQ, ...pulled.copies].map((rel) => {
      const e = vfs.get(absOf(rel))
      return e?.data ? dec.decode(e.data) : null
    })
    // On fa5417cc: the file is the computer's (dirty 0 – nothing to send), the copy the first change; „telefon 2” nowhere.
    expect(texts).toContain(record('telefon 2'))
  })
})

describe('FS-6 (c): kolejka edycji telefonu i pobranie zmiany komputera tego samego rekordu', () => {
  const FOLDER = 'Dokumenty/Regulated Day'
  let kv: Map<string, string>
  let host: PhoneHost | null = null
  const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })
  const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
  const dayJson = (w1: number) =>
    JSON.stringify({
      schema: 1,
      date: DAY,
      wakeMin: 420,
      blocks: [{ id: 'w1', categoryId: 'inne', startMin: 11 * 60, durationMin: w1, fixed: false, origin: 'user' }]
    })

  beforeEach(async () => {
    now = placeLogical(DAY, 10 * 60)
    kv = new Map()
    drive = new FakeDrive()
    drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${FOLDER}/${paths.day(DAY)}`, dayJson(60))
    idb = new SlowIdb()
    vfs = new Vfs(idb, { synced: syncedPath })
    await vfs.load()
    useVfs(vfs)
  })

  afterEach(async () => {
    idb.release()
    await host?.close()
    host = null
  })

  it('edycja telefonu (wakeMin) i zmiana komputera (durationMin) tego samego dnia: obie na OneDrive albo pytanie/kopia', async () => {
    host = new PhoneHost({
      version: '1.48.0',
      kv: store(),
      notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted' },
      openUrl: async () => undefined,
      copyText: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => 'iphone-a1b2c3'
    })
    const h = host
    // As phone.ts startSync: the sync's writes go through the host (`apply: host.applyExternal`).
    const engine = new SyncEngine({ vfs, graph: graphOf(), state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now, apply: h.applyExternal })
    await engine.init()
    await engine.pull()
    await h.load()
    expect(await h.open()).toBe(true)
    await vfs.flushed()
    const rel = paths.day(DAY)
    // The computer lengthens block w1 (60 → 90), not on the phone yet.
    drive.put(`${FOLDER}/${rel}`, dayJson(90))
    // IndexedDB slow at the history's write of the edit (the version before it – milliseconds on iOS).
    idb.holdWhen = (p) => p.startsWith('/rd/.history/')
    const editing = h.api.edit([{ rel, edits: [{ path: ['wakeMin'], base: 420, value: 450 }] }])
    await vi.waitFor(() => expect(idb.held).toBe(1))
    // The sync's pull runs now: the computer's version lands in the mirror (memory at once).
    const pulling = engine.pull()
    await vi.waitFor(() => expect(dec.decode(vfs.get(absOf(rel))!.data!)).toContain('"durationMin":90'))
    idb.release()
    const [out] = await editing
    const pulled = await pulling
    await vfs.flushed()
    await engine.push()
    const remote = JSON.parse(drive.read(`${FOLDER}/${rel}`)!) as { wakeMin: number; blocks: Array<{ durationMin: number }> }
    const copies = drive.files(FOLDER).filter((f) => f.includes('-IPHONE-'))
    // Nothing lost: both changes in the file, or the phone's kept beside it as a copy / a question.
    const bothInFile = remote.wakeMin === 450 && remote.blocks[0]!.durationMin === 90
    const nothingLost = bothInFile || copies.length > 0 || pulled.copies.length > 0 || out!.status === 'conflict'
    const seen = JSON.stringify({ status: out!.status, wakeMin: remote.wakeMin, w1: remote.blocks[0]!.durationMin, copies })
    // On fa5417cc: {"status":"applied","wakeMin":450,"w1":60,"copies":[]} – the computer's 90 gone, no copy, no question.
    expect(nothingLost, seen).toBe(true)
  })
})
