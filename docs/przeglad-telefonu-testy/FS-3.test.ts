// Docelowo: tests/mobile/ (np. tests/mobile/sync-ids.test.ts obok przypadku B z T-4 albo dopisać do tests/mobile/sync.test.ts;
// lepiej jako pokrętło FakeDrive zamiast owijki http). UWAGA: rozjazd postaci parentReference.id i id folderu (tu zero
// wiodące) to HIPOTEZA o OneDrive Personal – po T4373 (wielkość liter) niepotwierdzona; test sprawdza tylko, że silnik
// nie gubi danych po cichu, gdy folderu pliku nie da się ustalić. Włączyć do zestawu w postaci zgodnej z poprawką.
// Uruchomienie: npx vitest run tests/mobile/sync-ids.test.ts --reporter=dot
// Na fa5417cc padają wszystkie trzy (ten sam plik bez rozjazdu id – `skewed = null` w beforeEach – przechodzi 3/3):
//   1) AssertionError: {"threw":false,"failed":[],"linkMoved":true,"local":null}: expected false to be true
//      (nowy requests/r2.json z komputera nie przychodzi, przebieg „udany”, deltaLink przesunięty – plik nie wróci)
//   2) AssertionError: expected { threw: false, files: [ …(2) ] } to deeply equal { threw: false, files: [ …(3) ] }
//      (pełna lista po utracie linku: requests/r1.json znika z lustra telefonu, na OneDrive zostaje)
//   3) AssertionError: expected { …(3) } to deeply equal { copies: [], failed: [], …(1) }
//      (+ copies: ["requests/r1-IPHONE-20261021T101500.json"], drive: note "a" – niewysłana zmiana r1 traci znacznik,
//       idzie jako nowy plik, 409 i ląduje w kopii -IPHONE-, a na OneDrive zostaje stara treść)
// Przegląd FS-3: element delty, którego folderu nie da się ustalić (parentReference.id w innej postaci niż id folderu) –
// po cichu pominięty, link delty idzie dalej; w pełnej liście pliki takiego folderu znikają z lustra.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest, HttpResponse } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const REQ2 = paths.record('request', 'r2')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (id: string, note: string) => `${JSON.stringify({ schema: 1, id, note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let engine: SyncEngine
/** The id of `requests/` whose files the delta gives with their parent's id in another form (a leading zero) – when set. */
let skewed: string | null = null

/** The delta's files of one folder with `parentReference.id` = `0<id>` (the folder's own `id` as it is). */
const http: Http = async (req: HttpRequest): Promise<HttpResponse> => {
  const res = await drive.http(req)
  if (!skewed || !/\/delta/.test(new URL(req.url).pathname)) return res
  const body = res.json as { value?: Array<Record<string, unknown>> } | undefined
  if (!body || !Array.isArray(body.value)) return res
  const value = body.value.map((it) => {
    const p = it.parentReference as { id?: string } | undefined
    if (!it.file || !p?.id || p.id.toLowerCase() !== skewed!.toLowerCase()) return it
    return { ...it, parentReference: { ...p, id: `0${p.id}` } }
  })
  return { ...res, json: { ...body, value } }
}

const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

beforeEach(async () => {
  skewed = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('r1', 'a'))
  drive.put(`${FOLDER}/.presence/pca.json`, '{"computer":"pca"}')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => {} })
  engine = new SyncEngine({ vfs, graph, state, rootId: drive.find(FOLDER)!.id, now: () => NOW })
  await engine.init()
  // The first copy as it should be (the ids in one form).
  await engine.pull()
  expect(mirrorFiles()).toEqual(['.presence/pca.json', 'rd.json', REQ].sort())
  skewed = drive.find(`${FOLDER}/requests`)!.id
})

describe('przegląd FS-3: plik delty bez ustalonego folderu', () => {
  it('przyrostowo: nowy plik w folderze, którego id nie pasuje – pobrany albo przebieg nieudany i link bez zmian', async () => {
    drive.put(`${FOLDER}/${REQ2}`, record('r2', 'z komputera'))
    const linkBefore = await state.get<string>('deltaLink')
    let threw = false
    let failed: string[] = []
    try {
      failed = (await engine.pull()).failed.map((f) => f.rel)
    } catch {
      threw = true
    }
    const linkMoved = (await state.get<string>('deltaLink')) !== linkBefore
    const got = vfs.get(absOf(REQ2))?.data
    const local = got ? dec.decode(got) : null
    // Either the file came, or the run said so (thrown / failed) and kept the link to try again.
    const ok = local === record('r2', 'z komputera') || ((threw || failed.length > 0) && !linkMoved)
    expect(ok, JSON.stringify({ threw, failed, linkMoved, local })).toBe(true)
  })

  it('pełna lista (po 410): plik folderu, którego id nie pasuje, nie znika z lustra', async () => {
    await state.set('deltaLink', undefined)
    let threw = false
    try {
      await engine.pull()
    } catch {
      threw = true
    }
    expect({ threw, files: mirrorFiles() }).toEqual({ threw: false, files: ['.presence/pca.json', 'rd.json', REQ].sort() })
  })

  it('pełna lista: niewysłana zmiana pliku takiego folderu zostaje zmianą tego pliku (bez kopii -IPHONE-)', async () => {
    await vfs.writeFile(absOf(REQ), record('r1', 'telefon'))
    await state.set('deltaLink', undefined)
    try {
      await engine.pull()
    } catch {
      // a run that stops is fine here – the push below says what became of the change
    }
    skewed = null
    const pushed = await engine.push()
    expect({ copies: pushed.copies, failed: pushed.failed.map((f) => f.rel), drive: drive.read(`${FOLDER}/${REQ}`) }).toEqual({
      copies: [],
      failed: [],
      drive: record('r1', 'telefon'),
    })
  })
})
