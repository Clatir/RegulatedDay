// P-3 (review of the phone, FS-2): a failed IndexedDB write of the mirror never lets the delta link move past it – after a
// restart the mirror has OneDrive's version; the phone's own log goes up over the version it knows (If-Match), so a mirror
// behind OneDrive (a push before any pull) never takes a line away there. P-1: a mark that cannot be kept never stops a push.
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

describe('P-3 (FS-2): nieudany zapis lustra a link delty', () => {
  it('(a) jeden nieudany zapis zmienionego rekordu: po restarcie lustro ma wersję z OneDrive', async () => {
    const a = await start()
    await a.engine.pull()
    await a.vfs.flushed()
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    persistence.broken = true
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    persistence.broken = false
    // The scheduler's retry: the record in memory has OneDrive's version – skipped, its write goes again, then the link.
    await a.engine.pull()
    await a.vfs.flushed()
    expect(text(a.vfs, REQ)).toBe(record('komputer'))
    // iOS ends the app; the next start.
    const b = await start()
    await b.engine.pull()
    expect(text(b.vfs, REQ)).toBe(record('komputer'))
  })

  /**
   * The phone's log sent from memory while the store refuses every write of the mirror (a full iPhone), then space freed
   * and the app ended: the next start reads the log without its last line, OneDrive has it.
   */
  async function logSentWhileBroken(): Promise<{ vfs: Vfs; engine: SyncEngine }> {
    const a = await start()
    await a.engine.pull()
    a.vfs.mkdirSync(absOf(paths.logDir(DAY)), { recursive: true })
    a.vfs.appendFileSync(absOf(LOG), '{"n":1}\n')
    await a.vfs.flushed()
    await a.engine.push()
    await a.engine.pull()
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n')
    // The iPhone full: the mirror's writes fail (the synchronous append – nobody told).
    persistence.broken = true
    a.vfs.appendFileSync(absOf(LOG), '{"n":2}\n')
    await tick()
    await expect(a.vfs.flushed()).rejects.toThrow('QuotaExceededError')
    // A run: the pull never moves on while the store is behind memory; the push sends the log from memory.
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    await a.engine.push().catch(() => undefined)
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n{"n":2}\n')
    // The echo of the upload, its meta in memory already: still no delta link past it.
    await expect(a.engine.pull()).rejects.toThrow('QuotaExceededError')
    expect(persistence.refused).toBeGreaterThan(0)
    // Space freed; iOS ends the app; the next start from the store.
    persistence.broken = false
    const b = await start()
    expect(text(b.vfs, LOG)).toBe('{"n":1}\n')
    return b
  }

  it('(b) zapisy plików nie dochodzą, własny log wysłany z pamięci: po restarcie pobranie przynosi brakującą linię, nic nie ginie na OneDrive', async () => {
    const b = await logSentWhileBroken()
    await b.engine.pull()
    expect(text(b.vfs, LOG)).toBe('{"n":1}\n{"n":2}\n')
    b.vfs.appendFileSync(absOf(LOG), '{"n":3}\n')
    await b.vfs.flushed()
    await b.engine.pull()
    await b.engine.push()
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n{"n":2}\n{"n":3}\n')
  })

  it('(c) jak (b), ale wysłanie przed pobraniem (zejście w tło): log idzie na znaną wersję – linia z OneDrive zostaje', async () => {
    const b = await logSentWhileBroken()
    b.vfs.appendFileSync(absOf(LOG), '{"n":3}\n')
    await b.vfs.flushed()
    const res = await b.engine.push()
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"n":1}\n{"n":2}\n{"n":3}\n')
    expect(text(b.vfs, LOG)).toBe('{"n":1}\n{"n":2}\n{"n":3}\n')
    expect(b.engine.pending()).toBe(0)
  })
})

describe('P-1: pamięć telefonu odmawia zapisu w trakcie wysyłania (D834)', () => {
  it('jedno wysłanie niesie wszystkie zmiany – nieudany zapis znaku po wysłaniu nie zatrzymuje następnych; odrzuca dopiero na końcu', async () => {
    const R2 = paths.record('request', 'r2')
    const a = await start()
    await a.engine.pull()
    a.vfs.writeFileSync(absOf(REQ), record('telefon'))
    a.vfs.writeFileSync(absOf(R2), `${JSON.stringify({ schema: 1, id: 'r2' })}\n`)
    await a.vfs.flushed()
    // The phone's storage gone: every write of a mark fails (memory has it).
    persistence.broken = true
    await expect(a.engine.push()).rejects.toThrow('QuotaExceededError')
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(`${JSON.stringify({ schema: 1, id: 'r2' })}\n`)
    expect(a.engine.pending()).toBe(0)
  })
})
