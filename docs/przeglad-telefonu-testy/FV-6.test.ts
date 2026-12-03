// Docelowy katalog: tests/mobile/ (np. tests/mobile/przeglad-FV-6.test.ts; importy względne jak z tests/mobile/).
// Uruchomienie: npx vitest run tests/mobile/przeglad-FV-6.test.ts --reporter=dot
// Na fa5417cc oba testy padają:
//   1) AssertionError: expected true to be false // Object.is equality
//      ❯ expect(has(att)).toBe(false)   – plik załącznika (2 MiB) po 250 dniach bez otwarcia dalej w lustrze
//   2) AssertionError: expected 20971520 to be less than 5242880
//      ❯ expect(bytes).toBeLessThan(5 * MB) – 20 załączników po 1 MiB, wszystkie wczytane przez jedno load() startu
// Przegląd FV-6: lustro nie usuwa plików pobranych na żądanie (T4063 „plik raz pobrany dalej dostaje zmiany”) – jedyne
// applyRemote(…, null) to dropRemote (usunięcie na OneDrive); Vfs.load() czyta całą bazę jednym getAll() i trzyma bajty
// w pamięci. Oczekiwanie testu to propozycja znaleziska (usuwanie po N dniach bez otwarcia) – zmiana widoczna dla
// użytkownika (dziś plik raz pobrany otwiera się bez sieci, T4268), wymaga decyzji D.
// FV-6: the mirror never lets go of a file fetched on demand (an attachment's file, an older day's logs) – it stays in
// IndexedDB and in memory for good; the start reads every byte at once (`Vfs.load` → `persistence.load()` – getAll).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const MB = 1024 * 1024

let drive: FakeDrive
let persistence: MemoryPersistence
let vfs: Vfs
let engine: SyncEngine
let now = placeLogical(DAY, 10 * 60 + 15)

async function makeEngine(): Promise<SyncEngine> {
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const e = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await e.init()
  return e
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60 + 15)
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, '{"id":"pca-0"}\n')
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence)
  await vfs.load()
  useVfs(vfs)
  engine = await makeEngine()
})

const has = (rel: string) => !!vfs.get(absOf(rel))?.data

describe('FV-6: lustro bez usuwania plików pobranych na żądanie', () => {
  it('załącznik i log sprzed okna, raz pobrane i nieotwierane 250 dni, dalej siedzą w lustrze po kolejnym pobraniu', async () => {
    const att = 'attachments/a1/slajdy.pdf'
    drive.put(`${FOLDER}/${att}`, new Uint8Array(2 * MB).fill(7))
    const old = '2026-05-01'
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, '{"id":"old"}\n')
    await engine.pull()
    expect(await engine.fetchFile(att)).toBe(true)
    expect((await engine.fetchDir(paths.logDir(old))).files).toEqual([paths.log(old, 'pca')])

    now = placeLogical('2027-06-28', 10 * 60) // 250 days later – nothing of them opened since
    await engine.pull()
    // The expectation of the finding: files fetched on demand and untouched for long go (a later opening fetches again).
    expect(has(att)).toBe(false)
    expect(has(paths.log(old, 'pca'))).toBe(false)
  })

  it('20 podejrzanych załączników: start (load) trzyma w pamięci każdy bajt, nic nie znika', async () => {
    await engine.pull()
    for (let i = 0; i < 20; i++) {
      const rel = `attachments/a${i}/skan.pdf`
      drive.put(`${FOLDER}/${rel}`, new Uint8Array(MB).fill(i))
      expect(await engine.fetchFile(rel)).toBe(true)
    }
    now = placeLogical('2027-06-28', 10 * 60)
    await engine.pull()
    await vfs.flushed()
    // A new start: one `load()` of the whole store.
    let loaded: StoredEntry[] = []
    const spy = new (class extends MemoryPersistence {
      override async load() {
        loaded = await persistence.load()
        return loaded
      }
    })()
    const again = new Vfs(spy)
    await again.load()
    const bytes = loaded.filter((e) => e.path.startsWith(`${MIRROR}/attachments/`)).reduce((n, e) => n + (e.data?.length ?? 0), 0)
    // The expectation of the finding: attachments unopened for long are no longer in the store read at start.
    expect(bytes).toBeLessThan(5 * MB)
  })
})
