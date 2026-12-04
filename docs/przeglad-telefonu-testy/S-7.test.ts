// Docelowo: tests/mobile/ (np. tests/mobile/sync-personal-forms.test.ts – ta sama atrapa FakeDrive z tests/mobile/fakeGraph.ts)
// Uruchomienie: npx vitest run tests/mobile/sync-personal-forms.test.ts --reporter=dot
// UWAGA: tryby atrapy (personalHttp, strictCaseHttp) to HIPOTEZY S-7, niepotwierdzone na prawdziwym koncie – zostawić
//   tylko te przypadki, które potwierdzi sprawdzenie w Graph Explorer (raport przeglądu, S-7 realCheck).
// Na fa5417cc:
//   (2)+(3) zmiana rekordu – PRZECHODZI: tagKey zrównuje cTag z delty (id małymi literami w base64) i z elementu,
//       T4077 ponawia PUT z eTag elementu – bez kopii -IPHONE- (część (3) znaleziska obalona dla różnicy wielkości liter).
//   (2) usunięcie – PADA: AssertionError: expected '{"schema":1,"id":"r1","note":"a"}\n' to be null (local(REQ))
//       DELETE z If-Match w postaci z delty → 412 → pushRemoval przywraca rekord (to samo co S-3 b).
//   (1) małe litery w adresie odrzucane – PADA z konstrukcji atrapy: RootGoneError: Folderu danych nie ma już na OneDrive
//       (usunięty albo przeniesiony do Kosza)… (engine.ts:461 – delta /me/drive/items/{id małymi}/delta → 404).
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http, HttpRequest } from '../../src/mobile/sync/http'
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

const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** A fake id (`ITEM-00003`) as a OneDrive Personal id (`D4648F06C91D9D3D!3`) – upper case in an item's answer, lower in the delta. */
const DRIVE = 'D4648F06C91D9D3D'
const personalId = (fakeId: string, lower: boolean) => {
  const s = `${DRIVE}!${Number(fakeId.replace(/^item-/i, ''))}`
  return lower ? s.toLowerCase() : s
}
const b64 = (s: string) => btoa(s).replace(/=+$/, '')

/** Personal's tags: eTag `a`+base64(`id.version`), cTag `a`+base64(`c:id.content`) – the id in the answer's case. */
function personalTags(v: Record<string, unknown>, lower: boolean): void {
  if (typeof v.eTag === 'string') {
    const m = /^"\{(.+)\},(\d+)"$/.exec(v.eTag)
    if (m) v.eTag = `a${b64(`${personalId(m[1]!, lower)}.${m[2]}`)}`
  }
  if (typeof v.cTag === 'string') {
    const m = /^"c:\{(.+)\},(\d+)"$/.exec(v.cTag)
    if (m) v.cTag = `a${b64(`c:${personalId(m[1]!, lower)}.${m[2]}`)}`
  }
}

/** If-Match: the item's form (upper case) taken; another form (the delta's) compared literally – 412 (hypothesis). */
function ifMatchBack(req: HttpRequest): HttpRequest {
  const tag = req.headers?.['If-Match']
  if (!tag || !tag.startsWith('a')) return req
  const text = atob(tag.slice(1))
  const m = /^([0-9A-F]+)!(\d+)\.(\d+)$/.exec(text)
  if (!m || m[1] !== DRIVE) return req
  const fakeId = `ITEM-${m[2]!.padStart(5, '0')}`
  return { ...req, headers: { ...req.headers, 'If-Match': `"{${fakeId}},${m[3]}"` } }
}

const personalHttp: Http = async (req) => {
  const res = await drive.http(ifMatchBack(req))
  const body = res.json as { value?: Array<Record<string, unknown>> } & Record<string, unknown>
  if (!body || typeof body !== 'object') return res
  const isDelta = /\/delta(\?|$)/.test(req.url)
  if (Array.isArray(body.value)) for (const v of body.value) personalTags(v, isDelta)
  else personalTags(body, false)
  return res
}

/** Hypothesis (1): Graph takes an item's id in a request only in upper case. */
const strictCaseHttp: Http = async (req) => {
  const p = new URL(req.url).pathname
  const m = /\/me\/drive\/items\/([^/:?]+)/.exec(p)
  if (m && m[1] !== m[1]!.toUpperCase()) return { status: 404, headers: { 'content-type': 'application/json' }, json: { error: { code: 'itemNotFound', message: 'itemNotFound' } } }
  return personalHttp(req)
}

async function engineWith(http: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.personal = true
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  rootId = drive.find(FOLDER)!.id
})

describe('S-7: postacie identyfikatorów i znaczników OneDrive Personal', () => {
  it('(2)+(3) eTag i cTag z delty z id małymi literami, If-Match porównywany dosłownie: zmiana rekordu idzie bez kopii -IPHONE-', async () => {
    const engine = await engineWith(personalHttp)
    await engine.pull()
    expect(local(REQ)).toBe(record('a'))
    const meta = vfs.get(absOf(REQ))!.meta!
    // The mark kept is the delta's (lower-case id inside the base64).
    expect(atob(meta.eTag.slice(1))).toMatch(/^d4648f06c91d9d3d!/)
    await vfs.writeFile(absOf(REQ), record('telefon'))
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(res.failed).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
    expect(drive.log.filter((l) => l.startsWith('PUT')).length).toBe(2) // 412, then again with the item's eTag (T4077)
  })

  it('(2) to samo przy usunięciu: pierwsze usunięcie pobranego pliku idzie (pada – jak S-3 b)', async () => {
    const engine = await engineWith(personalHttp)
    await engine.pull()
    await vfs.rm(absOf(REQ))
    await engine.push()
    expect(local(REQ)).toBeNull()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
  })

  it('(1) Graph nie przyjmuje małych liter w adresie: pierwsza kopia działa (pada z RootGoneError)', async () => {
    const engine = await engineWith(strictCaseHttp)
    await engine.pull()
    expect(local('rd.json')).not.toBeNull()
  })
})
