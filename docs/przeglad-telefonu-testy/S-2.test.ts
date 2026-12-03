// Docelowy katalog: tests/mobile/ (np. tests/mobile/sync-copy-race.test.ts albo dopisać do tests/mobile/sync.test.ts).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc oba testy padają:
//   takeRemote: AssertionError: expected [] to not deeply equal []  (kopia -IPHONE- ma „telefon 1”, plik „komputer” z dirty 0,
//               „telefon 2” nie ma nigdzie w lustrze)
//   moveFiles:  AssertionError: expected [] to not deeply equal []  (kopia „telefon 1”, plik „dwa”, „telefon 2” nigdzie)
// S-2: takeRemote and moveFiles wait for the IndexedDB write of the -IPHONE- copy before laying OneDrive's version –
// a change of the same file made in that pause (the edit queue laying an edit, any write of the data folder) is lost.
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
const R2 = paths.record('request', 'r2')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let persistence: MemoryPersistence
let vfs: Vfs
let engine: SyncEngine

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state, rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
})

/** While IndexedDB keeps the -IPHONE- copy (an asynchronous write), the data folder writes `rel` again (a tap, the queue's run). */
function editDuringCopyWrite(rel: string, text: string): { done: () => boolean } {
  let fired = false
  const write = persistence.write.bind(persistence)
  persistence.write = async (puts: readonly StoredEntry[], deletes: readonly string[]) => {
    if (!fired && puts.some((p) => p.path.includes('-IPHONE-'))) {
      fired = true
      await new Promise<void>((r) =>
        setTimeout(() => {
          vfs.writeFileSync(absOf(rel), text)
          r()
        }, 0)
      )
    }
    return write(puts, deletes)
  }
  return { done: () => fired }
}

const contents = () => vfs.files().map((p) => ({ rel: p.slice(MIRROR.length + 1), text: dec.decode(vfs.get(p)!.data!) }))

describe('S-2: zmiana telefonu w przerwie zapisu kopii -IPHONE- nie ginie', () => {
  it('takeRemote (pull, konflikt rekordu): „telefon 2” zapisany w czasie zapisu kopii zostaje w lustrze', async () => {
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    const hook = editDuringCopyWrite(REQ, record('telefon 2'))
    const res = await engine.pull()
    expect(hook.done()).toBe(true)
    expect(res.copies).toEqual(['requests/r1-IPHONE-20261021T101500.json'])
    // Today: the copy holds „telefon 1”, the file „komputer”, „telefon 2” nowhere and nothing left to send.
    expect(contents().filter((c) => c.text === record('telefon 2'))).not.toEqual([])
  })

  it('moveFiles (przeniesienie na miejsce niewysłanej zmiany): „telefon 2” zapisany w czasie zapisu kopii zostaje w lustrze', async () => {
    drive.put(`${FOLDER}/${R2}`, record('dwa'))
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    drive.remove(`${FOLDER}/${REQ}`)
    drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/${REQ}`)
    const hook = editDuringCopyWrite(REQ, record('telefon 2'))
    const res = await engine.pull()
    expect(hook.done()).toBe(true)
    expect(res.copies).toEqual(['requests/r1-IPHONE-20261021T101500.json'])
    expect(contents().filter((c) => c.text === record('telefon 2'))).not.toEqual([])
  })
})
