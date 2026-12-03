// P-7 (review of the phone, S-3, FS-4, T-1): a removal made here refused with 412 while only the item's eTag changed on
// OneDrive (renamed and back, its details – the same content and cTag): removed over that version as an edit is (T4077), never
// brought back unseen. A record's base (P-2, T4406) covered it already; a file without one (an attachment's file, a record kept
// by an earlier version) did not. Real OneDrive Personal (3.12): DELETE with the delta's eTag – 204; with an eTag from before a
// rename – 412, the cTag the same.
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
const TMP = 'requests/zz-tmp.json'
const FILE = 'attachments/a1/zdjecie.txt'
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string
let engine: SyncEngine

async function engineWith(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const e = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await e.init()
  return e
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
  engine = await engineWith()
})

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** Only the item's details changed on OneDrive (a new eTag, the same cTag): renamed there and back. */
const metaOnly = (rel = REQ, tmp = TMP) => {
  drive.rename(`${FOLDER}/${rel}`, `${FOLDER}/${tmp}`)
  drive.rename(`${FOLDER}/${tmp}`, `${FOLDER}/${rel}`)
}

/** The delta's eTags in another form than the one If-Match takes (S-7's case: lower case). */
const lowerDeltaTags: Http = async (req) => {
  const res = await drive.http(req)
  if (/\/delta(\?|$)/.test(req.url) && res.json && typeof res.json === 'object') {
    const page = res.json as { value?: Array<Record<string, unknown>> }
    for (const v of page.value ?? []) if (typeof v.eTag === 'string') v.eTag = v.eTag.toLowerCase()
  }
  return res
}

/** Tags as OneDrive Personal's of the old ids (`a` + base64 of `ID.version`, the cTag with `t:`), as the item gives them. */
function personalTags(): void {
  const d = drive as unknown as { json: (it: unknown) => Record<string, unknown> }
  const json = d.json.bind(drive)
  const tag = (id: string, n: string, c: boolean) => `"a${btoa(`${c ? 't:' : ''}${id}!1.${n}`).replace(/=+$/, '')}"`
  d.json = (it: unknown) => {
    const v = json(it)
    const e = /,(\d+)"$/.exec(String(v.eTag))
    const c = /,(\d+)"$/.exec(String(v.cTag))
    return { ...v, eTag: e ? tag(String(v.id), e[1]!, false) : v.eTag, cTag: c ? tag(String(v.id), c[1]!, true) : v.cTag }
  }
}

/** Such a tag with the id inside in lower case – another form of the same version (T4373). */
const lowerInside = (t: string): string => {
  const m = /^"a(.+)"$/.exec(t)
  if (!m) return t
  const text = atob(m[1]!).replace(/^(t:)?([^.]+)/, (_, p: string | undefined, id: string) => `${p ?? ''}${id.toLowerCase()}`)
  return `"a${btoa(text).replace(/=+$/, '')}"`
}

describe('P-7 (S-3, FS-4, T-1): usunięcie z telefonu przy 412 z samą zmianą eTag', () => {
  it('plik załącznika (bez treści bazowej) usunięty na telefonie, przemianowany tam i z powrotem: usunięcie idzie, plik nie wraca', async () => {
    drive.put(`${FOLDER}/${FILE}`, 'zdjęcie')
    await engine.pull()
    expect(await engine.fetchFile(FILE)).toBe(true)
    await vfs.rm(absOf(FILE))
    metaOnly(FILE, 'attachments/a1/zz-tmp.txt')
    const res = await engine.push()
    expect(res.failed).toEqual([])
    expect(drive.read(`${FOLDER}/${FILE}`)).toBeNull()
    expect(local(FILE)).toBeNull()
    expect(vfs.get(absOf(FILE))).toBeUndefined()
  })

  it('rekord z lustra wcześniejszej wersji (znaczniki Personal z delty, bez treści bazowej): usunięcie idzie jak edycja (T4077)', async () => {
    drive.personal = true
    personalTags()
    await engine.pull()
    // As an earlier version kept it: the delta's form of the tags (the id inside in lower case), no base (before T4406).
    const e = vfs.get(absOf(REQ))!
    await vfs.applyRemote(absOf(REQ), e.data!, { ...e.meta!, eTag: lowerInside(e.meta!.eTag), cTag: lowerInside(e.meta!.cTag!) }, null)
    await vfs.rm(absOf(REQ))
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('(kontrola) te same znaczniki: edycja idzie (resolveConflict z sameTag), bez kopii', async () => {
    drive.personal = true
    personalTags()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    await engine.pull()
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })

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
    drive.hiddenFromDelta.add(drive.find(`${FOLDER}/${REQ}`)!.id)
    await engine.pull()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
  })

  it('eTag z delty w innej postaci niż ten, który If-Match przyjmuje (S-7): pierwsze usunięcie pobranego pliku idzie', async () => {
    const e = await engineWith(lowerDeltaTags)
    await e.pull()
    await vfs.rm(absOf(REQ))
    await e.push()
    expect(local(REQ)).toBeNull()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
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

  it('(kontrola zamysłu) plik załącznika zmieniony na OneDrive: usunięcie cofnięte, jego nowa treść wraca', async () => {
    drive.put(`${FOLDER}/${FILE}`, 'zdjęcie')
    await engine.pull()
    expect(await engine.fetchFile(FILE)).toBe(true)
    await vfs.rm(absOf(FILE))
    drive.put(`${FOLDER}/${FILE}`, 'inne zdjęcie')
    drive.hiddenFromDelta.add(drive.find(`${FOLDER}/${FILE}`)!.id)
    await engine.push()
    expect(drive.read(`${FOLDER}/${FILE}`)).toBe('inne zdjęcie')
    expect(local(FILE)).toBe('inne zdjęcie')
  })
})
