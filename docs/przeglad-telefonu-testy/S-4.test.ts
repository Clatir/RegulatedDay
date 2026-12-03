// Docelowo: tests/mobile/ (np. tests/mobile/sync-unplaced.test.ts albo dopisać do tests/mobile/sync.test.ts; owijkę http
// można zastąpić pokrętłem FakeDrive, np. `otherParentForm`). Przyczyna (zmiana postaci id w odpowiedziach Graph w trakcie
// życia kopii – zero wiodące części dysku, abraunegg #3072; wielkość liter od 06.2025, T4373; format id korzenia 2024) jest
// odtworzona owijką – test dotyczy obsługi elementu, którego nie da się umieścić, nie samej postaci id.
// Uruchomienie: npx vitest run tests/mobile/sync-unplaced.test.ts --reporter=dot
// Na fa5417cc: kontrola przechodzi, a), b), c) padają:
//   a) AssertionError: expected { error: null, …(2) } to match object { changed: [] }
//      + "changed": [ "requests/r1.json" ]   (plik z listy uznany za usunięty na OneDrive – dropRemote zdejmuje go z lustra)
//   b) AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be '{"schema":1,"id":"r1","note":"kompute…'
//      (zmiana pominięta – `continue` przy rel == null – a link delty zapisany: zwykły przebieg już jej nie przynosi)
//   c) AssertionError: expected { error: null, req: null } to match object { Object (req) }
//      AssertionError: expected null to be '{"schema":1,"id":"r1","note":"b"}\n'
//      (folder z rodzicem w innej postaci: relocated → now null usuwa cały podkatalog w delcie przyrostowej, a zapisane
//       drzewo folderów zostaje zatrute – kolejna zmiana pliku w nim też nie przychodzi; w prawdziwym Graph folder
//       przodka wraca przy następnej zmianie w nim, ale niezmienione pliki podkatalogu zostają poza lustrem do pełnej listy)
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
const NOW = placeLogical(DAY, 10 * 60 + 15)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

async function engineWith(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => {} })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put(`${FOLDER}/.presence/pca.json`, '{"computer":"pca"}')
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
const mirrorFiles = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

/** Another form of an id (a leading zero of the drive's part, as abraunegg #3072) – in the answers only. */
const other = (id: string) => `0${id}`

/**
 * Graph's answers with `parentReference.id` of the items under `parentId` in another form than the one the stored tree
 * has (requests take both forms – the fake strips the zero again); `extra` – items added to an incremental delta.
 */
function otherParent(parentId: string, extra: () => Array<Record<string, unknown>> = () => []): Http {
  const low = parentId.toLowerCase()
  const fix = (it: Record<string, unknown>) => {
    const p = it.parentReference as { id?: string } | undefined
    return p?.id && p.id.toLowerCase() === low ? { ...it, parentReference: { ...p, id: other(p.id) } } : it
  }
  return async (req: HttpRequest): Promise<HttpResponse> => {
    const url = req.url.replace(/\/items\/0(ITEM-\d{5}|DRIVE-ROOT)/gi, '/items/$1')
    const res = await drive.http({ ...req, url })
    const body = res.json as ({ value?: Array<Record<string, unknown>> } & Record<string, unknown>) | undefined
    if (!body || typeof body !== 'object') return res
    if (Array.isArray(body.value)) {
      const incremental = /\/delta$/.test(new URL(url).pathname) && new URL(url).searchParams.get('token') !== null && new URL(url).searchParams.get('token') !== 'latest-full'
      return { ...res, json: { ...body, value: [...body.value.map(fix), ...(incremental ? extra() : [])] } }
    }
    if (typeof body.id === 'string') return { ...res, json: fix(body) }
    return res
  }
}

describe('przegląd S-4: element delty bez znanego folderu nadrzędnego', () => {
  it('kontrola: owijka bez zmiany postaci – pełna lista i delta przyrostowa jak zwykle', async () => {
    await (await engineWith()).pull()
    await state.set('deltaLink', undefined)
    expect((await (await engineWith(otherParent('__none__'))).pull()).changed).toEqual([])
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    await (await engineWith(otherParent('__none__', () => []))).pull()
    expect(local(REQ)).toBe(record('komputer'))
  })

  it('a) pełna lista (410 / ponowiona pierwsza kopia): plik z rodzicem w innej postaci nie znika z lustra', async () => {
    await (await engineWith()).pull()
    expect(local(REQ)).toBe(record('a'))
    const requests = drive.find(`${FOLDER}/requests`)!.id
    await state.set('deltaLink', undefined)
    const engine = await engineWith(otherParent(requests))
    let error: unknown = null
    let changed: string[] = []
    try {
      changed = (await engine.pull()).changed
    } catch (e) {
      error = e
    }
    // The file is on OneDrive (listed) – never „gone there”; a stop of the run is allowed, a removal here is not.
    expect({ error: error ? 'stopped' : null, changed, files: mirrorFiles() }).toMatchObject({ changed: [] })
    expect(local(REQ)).toBe(record('a'))
  })

  it('b) delta przyrostowa: zmiana pliku z rodzicem w innej postaci nie przepada (link delty nie idzie dalej)', async () => {
    await (await engineWith()).pull()
    const requests = drive.find(`${FOLDER}/requests`)!.id
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    try {
      await (await engineWith(otherParent(requests))).pull()
    } catch {
      // A stop of this run (the link kept as it was) is one of the allowed outcomes.
    }
    // The ids in the usual form again: the change from the computer must come now.
    await (await engineWith()).pull()
    expect(local(REQ)).toBe(record('komputer'))
  })

  it('c) delta przyrostowa z folderem nadrzędnym zmienionego pliku (jak prawdziwy Graph): rodzic folderu w innej postaci nie usuwa podkatalogu', async () => {
    await (await engineWith()).pull()
    const requests = drive.find(`${FOLDER}/requests`)!
    drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[1]}')
    // Real Graph reports the ancestors of a changed item; here `requests` comes with its parent (the data folder) in
    // another form.
    const ancestor = () => [{ id: requests.id, name: 'requests', folder: { childCount: 1 }, parentReference: { id: other(rootId), driveId: 'drive' } }]
    let error: unknown = null
    try {
      await (await engineWith(otherParent('__none__', ancestor))).pull()
    } catch (e) {
      error = e
    }
    expect.soft({ error: error ? 'stopped' : null, req: local(REQ) }).toMatchObject({ req: record('a') })
    // And the tree kept: the next usual pull still places the files of `requests`.
    drive.put(`${FOLDER}/${REQ}`, record('b'))
    await (await engineWith()).pull()
    expect(local(REQ)).toBe(record('b'))
  })
})
