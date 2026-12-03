// Review of TELN1 group 1 (P-1, P-3, D834): the phone's storage refusing or slow never stops the sync's work in memory – a
// conflict in a push keeps its copy and lets the next changes go, the uploads never wait for IndexedDB, a file opened on demand
// opens while an unrelated write is not kept; the phone's own log not known here (a push before any pull) never takes a line
// away on OneDrive.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const PHONE = 'iphone-abc123'
const REQ = paths.record('request', 'r1')
const R2 = paths.record('request', 'r2')
const LOG = paths.log(DAY, PHONE)
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (id: string, note: string) => `${JSON.stringify({ schema: 1, id, note })}\n`

/** The mirror's store: refusing while `broken` (or a path in `refuse`), holding a write of a path `hold` matches until `release()`. */
class Store extends MemoryPersistence {
  broken = false
  refuse = new Set<string>()
  hold: ((path: string) => boolean) | null = null
  held = 0
  private open: (() => void) | null = null
  release(): void {
    this.hold = null
    this.open?.()
    this.open = null
  }
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    const touched = [...puts.map((p) => p.path), ...deletes]
    if (this.broken || touched.some((p) => this.refuse.has(p))) throw new Error('QuotaExceededError')
    if (this.hold && touched.some(this.hold)) {
      this.held++
      await new Promise<void>((r) => (this.open = r))
    }
    return super.write(puts, deletes)
  }
}

let drive: FakeDrive
let store: Store
let vfs: Vfs
let engine: SyncEngine

const text = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const copiesHere = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .filter((p) => p.includes('-IPHONE-'))

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('r1', 'a'))
  drive.put(`${FOLDER}/${R2}`, record('r2', 'a'))
  store = new Store()
  vfs = new Vfs(store, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
})

describe('pamięć telefonu odmawia w trakcie synchronizacji (D834)', () => {
  it('konflikt w wysłaniu: kopia i wersja komputera w pamięci, następne zmiany idą; wysłanie odrzuca dopiero na końcu, z wynikiem', async () => {
    await engine.pull()
    drive.put(`${FOLDER}/${REQ}`, record('r1', 'komputer'))
    vfs.writeFileSync(absOf(REQ), record('r1', 'telefon'))
    vfs.writeFileSync(absOf(R2), record('r2', 'telefon'))
    await vfs.flushed()
    store.broken = true
    await expect(engine.push()).rejects.toMatchObject({ message: 'QuotaExceededError', result: { copies: [expect.stringContaining('-IPHONE-')] } })
    // The change after the conflict went up; the conflict's copy and the computer's version are in memory.
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(record('r2', 'telefon'))
    expect(text(REQ)).toBe(record('r1', 'komputer'))
    expect(copiesHere().map(text)).toEqual([record('r1', 'telefon')])
    // The next run (the storage still refusing): no second copy; the copy goes up.
    await engine.pull().catch(() => undefined)
    await engine.push().catch(() => undefined)
    expect(copiesHere()).toHaveLength(1)
    expect(drive.files(FOLDER).filter((f) => f.includes('-IPHONE-'))).toHaveLength(1)
  })

  it('usunięcie odrzucone, rekord zmieniony na komputerze: wraca w pamięci, następne zmiany idą', async () => {
    await engine.pull()
    drive.put(`${FOLDER}/${REQ}`, record('r1', 'komputer'))
    await vfs.rm(absOf(REQ))
    vfs.writeFileSync(absOf(R2), record('r2', 'telefon'))
    await vfs.flushed()
    store.broken = true
    await expect(engine.push()).rejects.toThrow('QuotaExceededError')
    expect(text(REQ)).toBe(record('r1', 'komputer'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(record('r2', 'telefon'))
  })

  it('wysłanie nie czeka na zapis znaków w IndexedDB (wolna albo zawieszona baza) – czeka dopiero koniec', async () => {
    await engine.pull()
    vfs.writeFileSync(absOf(REQ), record('r1', 'telefon'))
    vfs.writeFileSync(absOf(R2), record('r2', 'telefon'))
    await vfs.flushed()
    // IndexedDB holds the first mark's write (`sent` before the upload) – as when iOS suspends its process.
    store.hold = (p) => p === absOf(REQ)
    let done = false
    const pushing = engine.push().then(() => (done = true))
    await vi.waitFor(() => expect(drive.read(`${FOLDER}/${R2}`)).toBe(record('r2', 'telefon')))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('r1', 'telefon'))
    // The push's end waits for the marks to be kept (P-3).
    expect(done).toBe(false)
    store.release()
    await pushing
    expect(engine.pending()).toBe(0)
  })

  it('pobranie pliku na żądanie (starszy log): niezwiązany zapis niezapisany w IndexedDB nie blokuje', async () => {
    const OLD = paths.log('2026-01-05', 'pca')
    drive.put(`${FOLDER}/${OLD}`, '{"n":1}\n')
    await engine.pull()
    store.refuse.add(absOf(R2))
    vfs.writeFileSync(absOf(R2), record('r2', 'telefon'))
    await expect(vfs.flushed()).rejects.toThrow('QuotaExceededError')
    await expect(engine.fetchFile(OLD)).resolves.toBe(true)
    expect(text(OLD)).toBe('{"n":1}\n')
    await expect(engine.fetchDir(paths.logDir('2026-01-05'))).resolves.toMatchObject({ files: [OLD], failed: [] })
  })
})

describe('własny log nieznany lustru (wysłanie przed pobraniem, D834)', () => {
  it('idzie jako nowy plik: plik telefonu już na OneDrive – łączony liniami, żadna linia nie ginie', async () => {
    // An earlier upload of this phone's log (its answer, or its mark in IndexedDB, lost): OneDrive has lines the mirror lacks.
    drive.put(`${FOLDER}/${LOG}`, '{"n":1}\n{"n":2}\n')
    vfs.mkdirSync(absOf(paths.logDir(DAY)), { recursive: true })
    vfs.appendFileSync(absOf(LOG), '{"n":1}\n{"n":3}\n')
    await vfs.flushed()
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n{"n":2}\n{"n":3}\n')
    expect(text(LOG)).toBe('{"n":1}\n{"n":2}\n{"n":3}\n')
    expect(engine.pending()).toBe(0)
  })
})
