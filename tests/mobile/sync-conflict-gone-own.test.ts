// TE-4 (review 1.69.2): the phone's own file gone on OneDrive with a change here not sent (`resolveConflict` – no item) – sent again as a new item,
// it must stay in the mirror when the delta brings the old item's removal later (OneDrive's delta behind its paths).
import { describe, expect, it } from 'vitest'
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
const PHONE = 'iphone-abc123'
const LOG = paths.log(DAY, PHONE)
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()

describe('TE-4: własny plik zniknął z OneDrive przy niewysłanej zmianie', () => {
  it('log wysłany ponownie pod nowym id zostaje w lustrze, gdy delta przyniesie później „deleted” starego id', async () => {
    const drive = new FakeDrive()
    drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
    drive.put(`${FOLDER}/${LOG}`, '{"id":"e1"}\n')
    // OneDrive's delta behind its paths: while `lag`, no change is told (the same link back – nothing is lost, only later).
    let lag = false
    const http: Http = async (req) => {
      if (lag && /\/delta/.test(req.url) && /token=\d/.test(req.url)) return { status: 200, headers: { 'content-type': 'application/json' }, json: { value: [], '@odata.deltaLink': req.url } }
      return drive.http(req)
    }
    const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
    await vfs.load()
    useVfs(vfs)
    const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => NOW })
    await engine.init()
    await engine.pull()
    const local = () => {
      const e = vfs.get(absOf(LOG))
      return e?.data ? dec.decode(e.data) : null
    }
    expect(local()).toBe('{"id":"e1"}\n')

    // Removed on OneDrive (a computer's cleanup); a line added here meanwhile.
    drive.remove(`${FOLDER}/${LOG}`)
    lag = true
    await vfs.writeFile(absOf(LOG), '{"id":"e1"}\n{"id":"e2"}\n')
    await engine.push() // If-Match → 412 → resolveConflict: no item → meta cleared
    await engine.pull()
    await engine.push() // a new item of the path
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n{"id":"e2"}\n')

    lag = false
    await engine.pull() // the old id's „deleted” comes now
    expect(drive.read(`${FOLDER}/${LOG}`)).toBe('{"id":"e1"}\n{"id":"e2"}\n')
    expect(local()).toBe('{"id":"e1"}\n{"id":"e2"}\n')
  })
})
