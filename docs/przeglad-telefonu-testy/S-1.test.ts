// S-1 – docelowo: tests/mobile/ (np. dopisać do tests/mobile/host.test.ts albo osobny tests/mobile/host-sync-queue.test.ts;
// importy jak z tego katalogu).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   Error: expect(received).toSatisfy()
//   Received: { "asked": { "lateWake": "yes" }, "copies": [], "wakeMin": 420 }
//   (zmiana komputera wakeMin 420 → 480 znika z OneDrive: wpis kolejki telefonu zbudowany ze starej treści zapisuje się
//    na wersję komputera położoną przez synchronizację w trakcie zapisu migawki historii; push z If-Match = eTag komputera
//    przechodzi, bez kopii -IPHONE- i bez pytania)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const dec = new TextDecoder()

/** IndexedDB of the mirror: a write of a history version waits for `gate` while it is set (a slow IndexedDB). */
class GatedPersistence extends MemoryPersistence {
  gate: Promise<void> | null = null
  heldHistory = 0
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.gate && puts.some((p) => p.path.includes('/.history/'))) {
      this.heldHistory++
      await this.gate
    }
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let vfs: Vfs
let persistence: GatedPersistence
let engine: SyncEngine
let now: number
let kv: Map<string, string>
let host: PhoneHost | null

const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

const dayFile = (wakeMin: number) =>
  JSON.stringify({
    schema: 1,
    date: DAY,
    wakeMin,
    blocks: [{ id: 'w1', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }]
  })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  kv = new Map()
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, dayFile(420))
  persistence = new GatedPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  // As phone.ts: the sync's writes go through the host (`applyExternal`) once it is there.
  engine = new SyncEngine({
    vfs,
    graph,
    state: new MemorySyncPersistence(),
    rootId: drive.find(FOLDER)!.id,
    now: () => now,
    apply: (rels, write) => (host ? host.applyExternal(rels, write) : write())
  })
  await engine.init()
})

afterEach(async () => {
  persistence.gate = null
  await host?.close()
})

describe('S-1: zapis synchronizacji między odczytem a zapisem wpisu kolejki edycji', () => {
  it('komputer zmienia wakeMin, telefon w tej samej chwili inne pole dnia: na OneDrive oba albo kopia -IPHONE-', async () => {
    await engine.pull()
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
    await host.load()
    expect(await host.open()).toBe(true)
    await vfs.flushed()
    await engine.push()

    const rel = paths.day(DAY)
    // The computer changes field A (wakeMin) – on OneDrive, the phone does not have it yet.
    drive.put(`${FOLDER}/${rel}`, dayFile(480))

    // The phone changes field B of the same day; its history version (the minute's first edit) waits on IndexedDB.
    let release!: () => void
    persistence.gate = new Promise<void>((r) => (release = r))
    const editing = host.api.edit([{ rel, edits: [{ path: ['asked', 'lateWake'], base: undefined, value: 'yes' }] }])
    await vi.waitFor(() => expect(persistence.heldHistory).toBeGreaterThan(0))

    // Meanwhile a sync run lays the computer's version in the mirror.
    const pulling = engine.pull()
    await vi.waitFor(() => expect(JSON.parse(dec.decode(vfs.get(absOf(rel))!.data!)).wakeMin).toBe(480))

    // IndexedDB done: the queue writes its record, the sync goes on.
    release()
    const [out] = await editing
    expect(out!.status).toBe('applied')
    const pulled = await pulling
    await vfs.flushed()
    const pushed = await engine.push()

    const remote = JSON.parse(drive.read(`${FOLDER}/${rel}`)!) as { wakeMin: number; asked?: Record<string, string> }
    const copies = [...pulled.copies, ...pushed.copies, ...vfs.files().filter((f) => f.includes('-IPHONE-'))]
    // The computer's change kept on OneDrive (with the phone's), or the phone's version kept as a copy beside it.
    expect({ wakeMin: remote.wakeMin, asked: remote.asked ?? null, copies }).toSatisfy(
      (r: { wakeMin: number; asked: Record<string, string> | null; copies: string[] }) =>
        (r.wakeMin === 480 && r.asked?.lateWake === 'yes') || (r.wakeMin === 480 && r.copies.length > 0)
    )
  })
})
