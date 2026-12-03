// Docelowo: tests/mobile/ (np. tests/mobile/sync-removal-412.test.ts albo dopisać do tests/mobile/sync.test.ts, describe „wersje i nagrobki”)
// Uruchomienie: npx vitest run tests/mobile/sync-removal-412.test.ts --reporter=dot
// Na fa5417cc padają (a) i (b); trzy kontrole przechodzą:
//   (a) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   ❯ expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
//       (res.failed i res.copies puste – cofnięcie usunięcia jest ciche)
//   (b) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null   ❯ expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
// Przegląd FS-4 (duplikat T-1): SyncEngine.pushRemoval przy 412 zawsze przywraca wersję z OneDrive – brak gałęzi „ten sam
// id i cTag” z T4077, którą resolveConflict ma dla edycji (kontrola edycji w tych samych warunkach przechodzi bez kopii).
// (a) zmiana samych metadanych między pull a DELETE jednego przebiegu; (b) zmiana przed przebiegiem, której delta jeszcze nie
// podaje (opóźnienie delty) – harmonogram robi pull + push, a usunięcie i tak wraca. Gdy delta ją poda (kontrola), pull
// przejmuje nowy eTag do nagrobka i usunięcie idzie. Prawdziwa zmiana treści (inny cTag) – cofnięcie zamierzone (kontrola).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const TMP = 'requests/zz-tmp.json'
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const rootId = drive.find(FOLDER)!.id
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
})

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
/** Sama zmiana metadanych na OneDrive (eTag nowy, cTag ten sam): przemianowanie tam i z powrotem. */
const metaOnly = () => {
  drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${TMP}`)
  drive.rename(`${FOLDER}/${TMP}`, `${FOLDER}/${REQ}`)
}

describe('FS-4: usunięcie z telefonu przy 412 z samą zmianą eTag (brak odpowiednika T4077)', () => {
  it('(a) eTag zmieniony między pull a push: usunięcie trafia do Kosza, nie wraca bez słowa', async () => {
    await engine.pull()
    await vfs.rm(absOf(REQ))
    metaOnly()
    const res = await engine.push()
    expect(res.failed).toEqual([])
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(b) opóźniona delta (zmiana metadanych przed przebiegiem, delta jej jeszcze nie ma): pull + push jak harmonogram', async () => {
    await engine.pull()
    await vfs.rm(absOf(REQ))
    metaOnly()
    const id = drive.find(`${FOLDER}/${REQ}`)!.id
    drive.hiddenFromDelta.add(id)
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(kontrola) delta przynosi zmianę metadanych (pull przed push): usunięcie idzie', async () => {
    await engine.pull()
    await vfs.rm(absOf(REQ))
    metaOnly()
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(kontrola edycji) te same warunki co (b) dla zmiany treści: T4077 – idzie bez kopii', async () => {
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    metaOnly()
    drive.hiddenFromDelta.add(drive.find(`${FOLDER}/${REQ}`)!.id)
    await engine.pull()
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })

  it('(kontrola zamysłu) prawdziwa zmiana treści na OneDrive: usunięcie cofnięte, wersja komputera wraca', async () => {
    await engine.pull()
    await vfs.rm(absOf(REQ))
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    drive.hiddenFromDelta.add(drive.find(`${FOLDER}/${REQ}`)!.id)
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('komputer'))
    expect(local(REQ)).toBe(record('komputer'))
  })
})
