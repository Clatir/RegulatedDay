// Docelowy katalog: tests/mobile/ (np. tests/mobile/vfs-persist-retry.test.ts; importy względne jak z tests/mobile).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc padają wszystkie trzy:
//  1) AssertionError: expected [ '/rd/b.json' ] to deeply equal [ '/rd/a.json', '/rd/b.json' ]
//  2) AssertionError: expected [ 'rd.json' ] to deeply equal [ 'rd.json', 'requests/r1.json' ]
//  3) AssertionError: expected [ 'rd.json', 'requests/r1.json' ] to deeply equal [ 'rd.json' ]
// FV-2: a failed IndexedDB batch is never written again; flushed() hides it; the delta link goes on.
import { beforeEach, describe, expect, it } from 'vitest'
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
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

/** IndexedDB refusing once the batch that touches one path (a full disk, a transaction aborted). */
class FailOnce extends MemoryPersistence {
  failPath: string | null = null
  failures = 0
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (this.failPath && (puts.some((p) => p.path === this.failPath) || deletes.includes(this.failPath))) {
      this.failPath = null
      this.failures++
      throw new Error('QuotaExceededError')
    }
    return super.write(puts, deletes)
  }
}

interface S {
  drive: FakeDrive
  persistence: FailOnce
  state: MemorySyncPersistence
  rootId: string
}
let s: S

async function start(): Promise<{ vfs: Vfs; engine: SyncEngine }> {
  const vfs = new Vfs(s.persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: s.drive.http, token: async () => s.drive.token, renew: async () => false, base: s.drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state: s.state, rootId: s.rootId, now: () => NOW })
  await engine.init()
  return { vfs, engine }
}

const files = (vfs: Vfs) =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

beforeEach(() => {
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  s = { drive, persistence: new FailOnce(), state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id }
})

describe('FV-2: nieudana paczka zapisu do IndexedDB', () => {
  it('Vfs: nieudana paczka wraca do kolejki – po następnym udanym zapisie baza ma oba pliki', async () => {
    const p = new MemoryPersistence()
    const vfs = new Vfs(p, { synced: (x) => x.startsWith('/rd/') })
    await vfs.load()
    await vfs.mkdir('/rd', { recursive: true })
    p.failNext = new Error('QuotaExceededError')
    await expect(vfs.writeFile('/rd/a.json', '1')).rejects.toThrow('QuotaExceededError')
    await vfs.writeFile('/rd/b.json', '2')
    await vfs.flushed()
    expect([...p.entries.keys()].sort()).toEqual(['/rd/a.json', '/rd/b.json'])
  })

  it('pobranie: zapis nowego pliku padł, ponowione pobranie zapisuje link delty – po restarcie plik jest w lustrze', async () => {
    const first = await start()
    await first.engine.pull()
    await first.vfs.flushed()
    s.drive.put(`${FOLDER}/${REQ}`, record('a'))
    s.persistence.failPath = absOf(REQ)
    await expect(first.engine.pull()).rejects.toThrow('QuotaExceededError')
    // The scheduler tries again: the file is in memory with OneDrive's version – skipped, the link saved.
    await first.engine.pull()
    await first.vfs.flushed()
    expect(s.persistence.failures).toBe(1)
    expect(await s.state.get('deltaLink')).toBeTruthy()
    // iOS ends the app; the next start.
    const again = await start()
    await again.engine.pull()
    expect(files(again.vfs)).toEqual(['rd.json', REQ].sort())
  })

  it('pobranie: zapis usunięcia padł, ponowione pobranie zapisuje link delty – po restarcie plik-duch nie wraca', async () => {
    s.drive.put(`${FOLDER}/${REQ}`, record('a'))
    const first = await start()
    await first.engine.pull()
    await first.vfs.flushed()
    expect(files(first.vfs)).toEqual(['rd.json', REQ].sort())
    s.drive.remove(`${FOLDER}/${REQ}`)
    s.persistence.failPath = absOf(REQ)
    await expect(first.engine.pull()).rejects.toThrow('QuotaExceededError')
    await first.engine.pull()
    await first.vfs.flushed()
    expect(files(first.vfs)).toEqual(['rd.json'])
    const again = await start()
    await again.engine.pull()
    expect(files(again.vfs)).toEqual(['rd.json'])
  })
})
