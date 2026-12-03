// Docelowy katalog: tests/mobile/ (np. tests/mobile/sync-scope.test.ts albo dopisać do tests/mobile/sync.test.ts).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc: 6 z 7 pada (kontrola – delta podaje też pliki folderu – przechodzi):
//   folder przywrócony z Kosza (delta podaje tylko folder) / po ponownym uruchomieniu:
//     AssertionError: expected null to be '{"schema":1,"id":"r1","note":"a"}\n' // Object.is equality
//   folder przeniesiony z zewnątrz: AssertionError: expected null to be '{"schema":1,"id":"r1","note":"z kopii…'
//   plik przeniesiony na zewnątrz (z rodzicem spoza drzewa / niezgłoszony):
//     AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null
//   duch pliku: AssertionError: expected '{"schema":1,"id":"r1","note":"telefon…' to be null
// Przesłanka: atrapa (restore/rename) zmienia tylko sam element – czy prawdziwa delta OneDrive Personal podaje dzieci
// folderu przywróconego/przeniesionego do środka i jak podaje plik przeniesiony na zewnątrz, wymaga sprawdzenia w Graph Explorer.
// Przegląd telefonu, znalezisko T-6: zmiany zakresu folderu danych (folder przywrócony z Kosza / przeniesiony do środka,
// plik przeniesiony na zewnątrz). Atrapa: restore()/rename() zmieniają tylko sam element – dzieci folderu nie są w delcie.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

async function engineFor(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put('Inne/plik.json', '{}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** Children of a folder brought back with it, unchanged (OneDrive's delta reporting only the folder – the premise of T-6). */
function restoreSubtreeQuietly(folderId: string): void {
  const stack = [folderId]
  while (stack.length) {
    const id = stack.pop()!
    for (const it of drive.items.values())
      if (it.parentId === id && it.deleted) {
        it.deleted = false
        stack.push(it.id)
      }
  }
}

describe('T-6: zmiany zakresu folderu danych', () => {
  it('kontrola: folder przywrócony z Kosza, delta podaje też jego pliki – plik wraca do lustra', async () => {
    const engine = await engineFor()
    await engine.pull()
    const fileId = drive.find(`${FOLDER}/${REQ}`)!.id
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    expect(local(REQ)).toBeNull()
    drive.restore(dirId)
    drive.restore(fileId)
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przywrócony z Kosza (delta podaje tylko folder): jego pliki wracają do lustra', async () => {
    const engine = await engineFor()
    await engine.pull()
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    expect(local(REQ)).toBeNull()
    drive.restore(dirId)
    restoreSubtreeQuietly(dirId)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('a'))
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przywrócony z Kosza: po ponownym uruchomieniu (nowy silnik, ten sam stan) pliku nadal brak', async () => {
    let engine = await engineFor()
    await engine.pull()
    const dirId = drive.find(`${FOLDER}/requests`)!.id
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    drive.restore(dirId)
    restoreSubtreeQuietly(dirId)
    await engine.pull()
    engine = await engineFor()
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
  })

  it('folder przeniesiony z zewnątrz do folderu danych: jego pliki przychodzą', async () => {
    // The folder outside existed before the phone's last pull (only the move comes after it).
    drive.put(`Kopia/requests/r1.json`, record('z kopii'))
    const engine = await engineFor()
    await engine.pull()
    drive.remove(`${FOLDER}/requests`)
    await engine.pull()
    drive.rename('Kopia/requests', `${FOLDER}/requests`)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('z kopii'))
    await engine.pull()
    expect(local(REQ)).toBe(record('z kopii'))
  })

  it('plik przeniesiony poza folder danych, delta podaje go z rodzicem spoza drzewa: znika z lustra', async () => {
    let inject: Record<string, unknown> | null = null
    const http: Http = async (req) => {
      const res = await drive.http(req)
      if (inject && /\/delta(\?|$)/.test(new URL(req.url).pathname + new URL(req.url).search) && res.json) {
        ;(res.json as { value: unknown[] }).value.push(inject)
        inject = null
      }
      return res
    }
    const engine = await engineFor(http)
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
    const id = drive.find(`${FOLDER}/${REQ}`)!.id
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    const item = await drive.http({ method: 'GET', url: `${drive.base}/me/drive/items/${id}`, headers: { Authorization: `Bearer ${drive.token}` } })
    inject = item.json as Record<string, unknown>
    expect((inject.parentReference as { id: string }).id).toBe(drive.find('Inne')!.id)
    await engine.pull()
    expect(inject).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('plik przeniesiony poza folder danych, delta go nie podaje: znika z lustra', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    await engine.pull()
    expect(local(REQ)).toBeNull()
  })

  it('duch pliku przeniesionego na zewnątrz: zmiana na telefonie wraca na OneDrive jako nowy plik na starej ścieżce', async () => {
    const engine = await engineFor()
    await engine.pull()
    drive.rename(`${FOLDER}/${REQ}`, 'Inne/r1.json')
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    await engine.push()
    await engine.push()
    // The file the user moved out stays where it went; nothing comes back into the data folder.
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })
})
