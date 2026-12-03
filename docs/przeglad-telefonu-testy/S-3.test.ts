// Docelowo: tests/mobile/ (dopisać do tests/mobile/sync.test.ts, describe „telefon: wersje i nagrobki” – ta sama atrapa OneDrive,
//   obok testu T4077 „412 przy zmianie samego eTag…”; albo osobny plik tests/mobile/sync-removal-etag.test.ts)
// Uruchomienie: npx vitest run tests/mobile/sync-removal-etag.test.ts --reporter=dot
// Na fa5417cc padają dwa pierwsze przypadki (trzeci – kontrola T4077 dla zmiany – przechodzi):
//   (a) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   (tests/mobile/…:58 – local(REQ))
//       DELETE z If-Match starego eTag → 412 → pushRemoval pobiera wersję z OneDrive i applyRemote – rekord wraca, na OneDrive zostaje
//   (b) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   (tests/mobile/…:76 – local(REQ))
//       hipoteza S-7: eTag z delty w innej postaci niż ta, którą If-Match przyjmuje – pierwsze usunięcie pobranego pliku wraca
// S-3 (przegląd telefonu): usunięcie z telefonu cofane po cichu przy 412, choć treść na OneDrive się nie zmieniła
// (zmienił się tylko eTag) – brak odpowiednika T4077 dla usunięć (src/mobile/sync/engine.ts pushRemoval).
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

async function engineWith(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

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

describe('S-3: usunięcie z telefonu, a na OneDrive zmienił się tylko eTag', () => {
  it('przemianowany tam i z powrotem (ta sama treść, ten sam cTag) – usunięcie idzie, rekord nie wraca', async () => {
    const engine = await engineWith()
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
    await vfs.rm(absOf(REQ))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/tmp.json`)
    drive.rename(`${FOLDER}/requests/tmp.json`, `${FOLDER}/${REQ}`)
    await engine.push()
    expect(local(REQ)).toBeNull()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })

  it('eTag z delty w innej postaci niż ten, który If-Match przyjmuje (hipoteza S-7): pierwsze usunięcie pobranego pliku idzie', async () => {
    // The delta gives the eTag in another form (here: lower case), DELETE/PUT compare If-Match with the item's form exactly.
    const http: Http = async (req) => {
      const res = await drive.http(req)
      if (/\/delta(\?|$)/.test(req.url) && res.json && typeof res.json === 'object') {
        const page = res.json as { value?: Array<Record<string, unknown>> }
        for (const v of page.value ?? []) if (typeof v.eTag === 'string') v.eTag = v.eTag.toLowerCase()
      }
      return res
    }
    const engine = await engineWith(http)
    await engine.pull()
    await vfs.rm(absOf(REQ))
    await engine.push()
    expect(local(REQ)).toBeNull()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })

  it('kontrola: ta sama sytuacja przy zmianie (nie usunięciu) – T4077 ponawia wysłanie, bez kopii', async () => {
    const http: Http = async (req) => {
      const res = await drive.http(req)
      if (/\/delta(\?|$)/.test(req.url) && res.json && typeof res.json === 'object') {
        const page = res.json as { value?: Array<Record<string, unknown>> }
        for (const v of page.value ?? []) if (typeof v.eTag === 'string') v.eTag = v.eTag.toLowerCase()
      }
      return res
    }
    const engine = await engineWith(http)
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })
})
