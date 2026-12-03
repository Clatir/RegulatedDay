// P-2 (review of the phone, FS-1): the phone knows its own upload whose answer was lost (`sent`) and the content its change
// was made on (`base`) – neither is another device's change: no false copy `-IPHONE-`, the newest change goes up.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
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

describe('P-2 (FS-1): własne wysłanie i treść bazowa rekordu', () => {
  it('(a) PUT doszedł, odpowiedź zginęła, druga zmiana przed pobraniem: bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    const first = await engineFor()
    await first.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    // The upload lands on OneDrive, its answer never comes back (signal lost, the app suspended).
    const http = drive.http
    const lossy = await engineFor(async (req) => {
      const res = await http(req)
      if (req.method === 'PUT' && req.url.includes('r1.json')) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 1'))
    // Still offline: the user goes on editing the same record.
    await vfs.writeFile(absOf(REQ), record('telefon 2'))
    // Back online: the scheduler's run – pull, then push.
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(local(REQ)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
  })

  it('(a) jak wyżej, ale od razu wysłanie (zejście w tło – 412 na starym znaczniku): bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    const first = await engineFor()
    await first.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    const http = drive.http
    const lossy = await engineFor(async (req) => {
      const res = await http(req)
      if (req.method === 'PUT' && req.url.includes('r1.json')) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    await vfs.writeFile(absOf(REQ), record('telefon 2'))
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(local(REQ)).toBe(record('telefon 2'))
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 2'))
    expect(engine.pending()).toBe(0)
  })

  it('(b) OneDrive Personal: komputer zapisuje między listą delty a pobraniem, telefon zmienia pobraną treść: bez kopii', async () => {
    drive.personal = true
    const first = await engineFor()
    await first.pull()
    const http = drive.http
    let raced = false
    const id = drive.find(`${FOLDER}/${REQ}`)!.id.toLowerCase()
    const engine = await engineFor(async (req) => {
      const u = new URL(req.url)
      // The download link asked for (the delta of Personal has none): the computer saves just before it is read.
      if (!raced && req.method === 'GET' && u.pathname.toLowerCase().endsWith(`/me/drive/items/${id}`)) {
        raced = true
        drive.put(`${FOLDER}/${REQ}`, record('komputer 2'))
      }
      return http(req)
    })
    drive.put(`${FOLDER}/${REQ}`, record('komputer 1'))
    await engine.pull()
    expect(raced).toBe(true)
    expect(local(REQ)).toBe(record('komputer 2'))
    // The phone edits exactly the content it has from OneDrive.
    await vfs.writeFile(absOf(REQ), record('telefon na komputer 2'))
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon na komputer 2'))
  })
})

describe('P-2: usunięcie po zgubionej odpowiedzi wysłania', () => {
  /** The record's upload lands on OneDrive, its answer is lost; offline, the user removes the record. */
  async function removedAfterLostAnswer(): Promise<void> {
    const first = await engineFor()
    await first.pull()
    await vfs.writeFile(absOf(REQ), record('telefon 1'))
    const http = drive.http
    const lossy = await engineFor(async (req) => {
      const res = await http(req)
      if (req.method === 'PUT' && req.url.includes('r1.json')) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon 1'))
    await vfs.rm(absOf(REQ))
  }

  it('pobranie, potem wysłanie: rekord nie wraca – usunięcie idzie na wersję, którą wysłał telefon', async () => {
    await removedAfterLostAnswer()
    const engine = await engineFor()
    const pulled = await engine.pull()
    expect(local(REQ)).toBeNull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('od razu wysłanie (412 na starym znaczniku): rekord nie wraca – usunięcie powtórzone na wersji telefonu', async () => {
    await removedAfterLostAnswer()
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(local(REQ)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('kontrola: komputer zmienił rekord po wysłaniu telefonu – usunięcie z telefonu nie kasuje jego wersji (wraca)', async () => {
    await removedAfterLostAnswer()
    drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('komputer'))
    expect(local(REQ)).toBe(record('komputer'))
  })
})

describe('P-2: nowy rekord telefonu – pierwsze wysłanie doszło, odpowiedź zginęła', () => {
  const R2 = paths.record('request', 'r2')
  const fresh = (note: string) => `${JSON.stringify({ schema: 1, id: 'r2', note })}\n`

  /** A record made here goes up as a new file (no item known yet); the upload lands, its answer is lost. */
  async function createdWithLostAnswer(): Promise<void> {
    const first = await engineFor()
    await first.pull()
    await vfs.writeFile(absOf(R2), fresh('telefon 1'))
    const http = drive.http
    const lossy = await engineFor(async (req) => {
      const res = await http(req)
      if (req.method === 'PUT' && req.url.includes('r2.json')) throw new NetworkError('odpowiedź zginęła')
      return res
    })
    await expect(lossy.push()).rejects.toBeInstanceOf(NetworkError)
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 1'))
  }

  it('druga zmiana przed pobraniem: bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await createdWithLostAnswer()
    await vfs.writeFile(absOf(R2), fresh('telefon 2'))
    const engine = await engineFor()
    const pulled = await engine.pull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(local(R2)).toBe(fresh('telefon 2'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 2'))
  })

  it('druga zmiana, od razu wysłanie (plik już jest – 409): bez kopii, na OneDrive najnowsza wersja telefonu', async () => {
    await createdWithLostAnswer()
    await vfs.writeFile(absOf(R2), fresh('telefon 2'))
    const engine = await engineFor()
    const pushed = await engine.push()
    expect(pushed.copies).toEqual([])
    expect(local(R2)).toBe(fresh('telefon 2'))
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('telefon 2'))
    expect(engine.pending()).toBe(0)
  })

  it('usunięty tu przed pobraniem: nie wraca – usunięty też na OneDrive', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    const engine = await engineFor()
    const pulled = await engine.pull()
    expect(local(R2)).toBeNull()
    const pushed = await engine.push()
    expect([...pulled.copies, ...pushed.copies]).toEqual([])
    expect(drive.read(`${FOLDER}/${R2}`)).toBeNull()
    expect(engine.pending()).toBe(0)
    await engine.pull()
    expect(local(R2)).toBeNull()
  })

  it('usunięty tu, od razu wysłanie: usunięty na OneDrive, nie wraca', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${R2}`)).toBeNull()
    expect(engine.pending()).toBe(0)
    await engine.pull()
    expect(local(R2)).toBeNull()
  })

  it('kontrola: komputer zmienił nowy rekord po wysłaniu telefonu – usunięcie z telefonu go nie kasuje (wraca)', async () => {
    await createdWithLostAnswer()
    await vfs.rm(absOf(R2))
    drive.put(`${FOLDER}/${R2}`, fresh('komputer'))
    const engine = await engineFor()
    await engine.push()
    expect(drive.read(`${FOLDER}/${R2}`)).toBe(fresh('komputer'))
    expect(local(R2)).toBe(fresh('komputer'))
  })
})
