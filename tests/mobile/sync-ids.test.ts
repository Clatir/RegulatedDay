// P-8 (review of the phone, FS-3): a file of the delta whose folder cannot be placed (`parentReference.id` in another form than
// the folder's id – here a leading zero; a hypothesis, the real account's forms agree, 3.12) – never lost silently: the delta's
// link stays where it was (the change comes when the forms agree again), a whole listing keeps the file and its change.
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

describe('P-8 (FS-3): plik delty bez ustalonego folderu', () => {
  it('przyrostowo: nowy plik w folderze, którego id nie pasuje – pobrany albo link bez zmian (przyjdzie, gdy postać się zgodzi)', async () => {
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
    // Either the file came, or the link stayed where it was – the next pull asks for the same changes again.
    const ok = local === record('r2', 'z komputera') || !linkMoved
    expect(ok, JSON.stringify({ threw, failed, linkMoved, local })).toBe(true)
    // The ids in one form again: the file comes now.
    skewed = null
    await engine.pull()
    const now = vfs.get(absOf(REQ2))?.data
    expect(now ? dec.decode(now) : null).toBe(record('r2', 'z komputera'))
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
