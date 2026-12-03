// Docelowo: tests/mobile/ (np. tests/mobile/sync-base.test.ts albo dopisać do tests/mobile/sync.test.ts – ta sama atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/sync-base.test.ts --reporter=dot
// Na fa5417cc padają oba przypadki:
//   (a) AssertionError: expected [ Array(1) ] to deeply equal []  (+ "requests/r1-IPHONE-20261021T101500.json")
//       stan po pull: plik r1 = „telefon 1” (cofnięty), kopia = „telefon 2”, OneDrive = „telefon 1”
//   (b) AssertionError: expected [ Array(1) ] to deeply equal []  (+ "requests/r1-IPHONE-20261021T101500.json")
//       stan po pull: plik r1 = „komputer 2”, kopia = „telefon na komputer 2” – zmiana zrobiona dokładnie na treści z OneDrive
// FS-1 (przegląd telefonu): telefon nie rozpoznaje własnego wysłania ani treści bazowej – fałszywa kopia -IPHONE-.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

const engineFor = async (http?: Http): Promise<SyncEngine> => {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`
const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('FS-1: własne wysłanie i treść bazowa rekordu', () => {
  it('(a) PUT doszedł, odpowiedź zginęła, druga zmiana przed pobraniem: bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    const first = await engineFor()
    await first.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    // The upload lands on OneDrive, its answer never comes back (signal lost, the app suspended).
    const http = drive.http
    const lossy = await engineFor(async (req) => {
      const res = await http(req)
      if (req.method === 'PUT' && req.url.includes('r1.json')) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 1'))
    // Still offline: the user goes on editing the same record.
    await vfs.writeFile(absOf(REQ), record('telefon 2'))
    // Back online: the scheduler's run – pull, then push.
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(local(REQ)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })

  it('(b) OneDrive Personal: komputer zapisuje między listą delty a pobraniem, telefon zmienia pobraną treść: bez kopii', async () => {
    drive.personal = true
    const first = await engineFor()
    await first.pull()
    const http = drive.http
    let raced = false
    const id = drive.find(`${FOLDER}/${REQ}`)!.id.toLowerCase()
    const engine = await engineFor(async (req) => {
      const u = new URL(req.url)
      // The download link asked for (the delta of Personal has none): the computer saves just before it is read.
      if (!raced && req.method === 'GET' && u.pathname.toLowerCase().endsWith(`/me/drive/items/${id}`)) {
        raced = true
        drive.put(`${FOLDER}/${REQ}`, record('komputer 2'))
      }
      return http(req)
    })
    drive.put(`${FOLDER}/${REQ}`, record('komputer 1'))
    await engine.pull()
    expect(raced).toBe(true)
    expect(local(REQ)).toBe(record('komputer 2'))
    // The phone edits exactly the content it has from OneDrive.
    await vfs.writeFile(absOf(REQ), record('telefon na komputer 2'))
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon na komputer 2'))
  })
})
