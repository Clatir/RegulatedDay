// Docelowo: tests/mobile/ (dopisać do tests/mobile/sync.test.ts – ta sama atrapa OneDrive, albo osobny tests/mobile/sync-meta-race.test.ts)
// Uruchomienie: npx vitest run tests/mobile/sync-meta-race.test.ts --reporter=dot
// Na fa5417cc pada wszystkie 6 przypadków (3 tryby × pull+push / sam push), po sprawdzeniu, że lustro ma „komputer 2”:
//   AssertionError: expected [ Array(1) ] to deeply equal []
//   + [ "requests/r1-IPHONE-20261021T101500.json" ]
//   ❯ expect([...pulled.copies, ...pushed.copies]).toEqual([])   /   ❯ expect(pushed.copies).toEqual([])
// (bajty v2 zapisane w lustrze ze znacznikiem eTag/cTag v1 z delty – GraphClient.download porzuca świeżo przeczytany
//  element; następna edycja telefonu na v2 kończy się kopią -IPHONE- zamiast wysłania).
// Przegląd S-8: komputer zapisuje R w chwili, gdy telefon (po wylistowaniu delty z R w v1) czyta element albo treść R.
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
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('komputer 1'))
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

/** The computer writes R again the moment the phone first reads R's item or its content (after the delta listed it). */
async function racyEngine(): Promise<{ engine: SyncEngine; raced: () => boolean }> {
  const id = drive.find(`${FOLDER}/${REQ}`)!.id.toLowerCase()
  let raced = false
  const http: Http = async (req) => {
    const p = new URL(req.url).pathname.toLowerCase()
    if (!raced && req.method === 'GET' && (p.endsWith(`/me/drive/items/${id}`) || p.includes(`/__download/${id}`))) {
      raced = true
      drive.put(`${FOLDER}/${REQ}`, record('komputer 2'))
    }
    return drive.http(req)
  }
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return { engine, raced: () => raced }
}

describe('przegląd S-8: plik zmieniony na komputerze między listą delty a pobraniem', () => {
  for (const mode of ['personal (delta bez linku)', 'link z delty (wygasa przy nowej wersji)', 'link z delty (daje bieżącą treść)'] as const) {
    it(`zmiana telefonu na nowszej wersji idzie bez kopii -IPHONE- – pull, potem push – ${mode}`, async () => {
      if (mode.startsWith('personal')) drive.personal = true
      if (mode.includes('bieżącą')) drive.strictLinks = false
      const { engine, raced } = await racyEngine()
      await engine.pull()
      expect(raced()).toBe(true)
      // The phone shows the computer's newer version.
      expect(local(REQ)).toBe(record('komputer 2'))
      // The user changes that version on the phone.
      await vfs.writeFile(absOf(REQ), record('telefon'))
      const pulled = await engine.pull()
      const pushed = await engine.push()
      expect([...pulled.copies, ...pushed.copies]).toEqual([])
      expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
    })

    it(`zmiana telefonu na nowszej wersji idzie bez kopii -IPHONE- – od razu push (If-Match) – ${mode}`, async () => {
      if (mode.startsWith('personal')) drive.personal = true
      if (mode.includes('bieżącą')) drive.strictLinks = false
      const { engine, raced } = await racyEngine()
      await engine.pull()
      expect(raced()).toBe(true)
      expect(local(REQ)).toBe(record('komputer 2'))
      await vfs.writeFile(absOf(REQ), record('telefon'))
      const pushed = await engine.push()
      expect(pushed.copies).toEqual([])
      expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
    })
  }
})
