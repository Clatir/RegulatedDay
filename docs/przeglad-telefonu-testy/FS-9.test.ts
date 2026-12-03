// Docelowo: tests/mobile/ (np. tests/mobile/sync-tags.test.ts albo dopisać do tests/mobile/sync.test.ts – ta sama atrapa OneDrive)
// Uruchomienie: npx vitest run tests/mobile/sync-tags.test.ts --reporter=dot
// Na fa5417cc: obie kontrole przechodzą (ta sama postać; różna tylko wielkość liter – T4373), padają dwa przypadki:
//   (c) delta bez zera wiodącego w części dysku znacznika, odpowiedź PUT z zerem:
//       AssertionError: expected [ Array(1) ] to deeply equal []  (+ "requests/r1-IPHONE-20261021T101500.json")
//   (d) 412 po zmianie samych metadanych, GET elementu podaje cTag w innej postaci niż odpowiedź PUT:
//       AssertionError: expected [ Array(1) ] to deeply equal []  (+ "requests/r1-IPHONE-20261021T101500.json")
// Uwaga: test pokazuje mechanizm (tożsamość treści = sam cTag przez `tagKey`). Czy prawdziwy OneDrive Personal podaje
// ten sam cTag w różnych postaciach między PUT, deltą i GET – niepotwierdzone (realCheck w raporcie FS-9).
// FS-9 (przegląd telefonu): ten sam cTag w innej postaci w odpowiedzi wysłania, w delcie i w elemencie – fałszywa kopia -IPHONE-.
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

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

const engineFor = async (http?: Http): Promise<SyncEngine> => {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`
const local = (rel: string) => {
  const e = vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}

/** OneDrive Personal's cTag: `a` + base64 of `t:<drive>!<n>.<content>` (padding dropped, as Graph gives it). */
const personalCTag = (drivePart: string, fakeCTag: string): string => {
  const m = /^"c:\{ITEM-(\d+)\},(\d+)"$/.exec(fakeCTag)
  if (!m) return fakeCTag
  return `a${btoa(`t:${drivePart}!${Number(m[1])}.${m[2]}`).replace(/=+$/, '')}`
}

/**
 * Graph answering with Personal-style cTags: the delta in one form of the drive part, every other answer (the upload's,
 * the item's) in another – `deltaDrive` / `otherDrive`.
 */
const tagged =
  (deltaDrive: string, otherDrive: string): Http =>
  async (req: HttpRequest) => {
    const res = await drive.http(req)
    const isDelta = new URL(req.url).pathname.endsWith('/delta')
    const fix = (v: unknown) => {
      if (v && typeof v === 'object' && typeof (v as { cTag?: unknown }).cTag === 'string') {
        const o = v as { cTag: string }
        o.cTag = personalCTag(isDelta ? deltaDrive : otherDrive, o.cTag)
      }
    }
    const body = res.json as { value?: unknown[] } | undefined
    if (body && typeof body === 'object') {
      if (Array.isArray(body.value)) body.value.forEach(fix)
      else fix(body)
    }
    return res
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

/** The scheduler's runs (pull, then push) with a second edit between them. */
const editPushEditRun = async (engine: SyncEngine) => {
  await engine.pull()
  await vfs.writeFile(absOf(REQ), record('telefon 1'))
  const p1 = await engine.push()
  expect(p1.sent).toBe(1)
  // The user edits the same record again before the next run.
  await vfs.writeFile(absOf(REQ), record('telefon 2'))
  const pulled = await engine.pull()
  const pushed = await engine.push()
  return [...pulled.copies, ...pushed.copies]
}

describe('FS-9: postać cTag różna między odpowiedziami', () => {
  it('kontrola: ta sama postać cTag w delcie i w odpowiedzi wysłania – bez kopii', async () => {
    const engine = await engineFor(tagged('0D4648F06C91D9D3', '0D4648F06C91D9D3'))
    expect(await editPushEditRun(engine)).toEqual([])
    expect(local(REQ)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })

  it('kontrola: tylko wielkość liter różna (T4373) – bez kopii', async () => {
    const engine = await engineFor(tagged('d4648f06c91d9d3d', 'D4648F06C91D9D3D'))
    expect(await editPushEditRun(engine)).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })

  it('delta podaje część dysku bez zera wiodącego, odpowiedź wysłania z zerem: bez kopii, na OneDrive druga treść', async () => {
    const engine = await engineFor(tagged('D4648F06C91D9D3', '0D4648F06C91D9D3'))
    const copies = await editPushEditRun(engine)
    expect(copies).toEqual([])
    expect(local(REQ)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })

  it('412 po zmianie samych metadanych, element podaje cTag w innej postaci niż odpowiedź wysłania: bez kopii', async () => {
    // Delta and the upload in one form; the item read after 412 (by path) in the other.
    let afterConflict = false
    const base = tagged('0D4648F06C91D9D3', '0D4648F06C91D9D3')
    const other = tagged('0D4648F06C91D9D3', 'D4648F06C91D9D3')
    const engine = await engineFor(async (req) => (afterConflict && req.method === 'GET' ? other(req) : base(req)))
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    await engine.push()
    // A metadata-only change there (eTag new, cTag the same): renamed in place.
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${REQ}`)
    await vfs.writeFile(absOf(REQ), record('telefon 2'))
    afterConflict = true
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })
})
