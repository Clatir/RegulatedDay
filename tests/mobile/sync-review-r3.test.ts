// Review of TELN1 group 3 (xhigh, c69aee02..e2b43c7b): the sync engine. An older mirror with no list of the versions of records
// lists the whole folder once (D837); a pull that fails never loses the list's change; a record whose folder a computer removed
// keeps the phone's change in its history, not as a copy elsewhere (D885, coordinator's decision); a change that waits for the
// pull is not „sent”; the list of versions is kept per record; a folder of versions moved in is listed; a token's timeout is no
// file's failure; many openings at once write the times of opening once or twice.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, UploadBodyTimeout } from '../../src/mobile/sync/graph'
import { NetworkError, TimeoutError, type Http } from '../../src/mobile/sync/http'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { leftText } from '../../src/mobile/sync/scheduler'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const DAY_REL = `days/2026/${DAY}.json`
/** A version kept by this phone in the day's history (`<time>_conflict_<rand>.json`, as `RecordHistory.snapshot` names it). */
const KEPT = new RegExp(`^\\.history/day/${DAY}/\\d{8}T\\d{9}Z_conflict_[0-9a-f]{4}\\.json$`)
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

let drive: FakeDrive
let vfs: Vfs
let state: MemorySyncPersistence
let rootId: string

async function engineFor(http?: Http): Promise<SyncEngine> {
  const graph = new GraphClient({ http: http ?? drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const engine = new SyncEngine({ vfs, graph, state, rootId, now: () => NOW })
  await engine.init()
  return engine
}

beforeEach(async () => {
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_aa11.json`, '{}')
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
const phoneCopies = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .filter((p) => p.includes('-IPHONE-'))

describe('pkt 1 (D837): lustro bez listy wersji rekordów', () => {
  it('T4711: wcześniejsza wersja nie znała wersji – następne pobranie listuje cały folder raz, nazwy znane', async () => {
    drive.put(`${FOLDER}/.history/request/r2/20261021T070000000Z_delete_cd34.json`, '{}')
    const engine = await engineFor()
    await engine.pull()
    expect(engine.historyNames('request', 'r2')).toEqual(['20261021T070000000Z_delete_cd34.json'])
    // An earlier version's state: no list of versions (its delta link and its daily listing fresh).
    for (const k of [...state.kv.keys()]) if (k.startsWith('history')) state.kv.delete(k)
    const old = await engineFor()
    expect(old.historyNames('request', 'r2')).toEqual([])
    await old.pull()
    expect(old.historyNames('request', 'r2')).toEqual(['20261021T070000000Z_delete_cd34.json'])
    expect(old.historyKnown()).toBe(true)
  })
})

describe('pkt 2 i 9: lista wersji przy nieudanym pobraniu, zapis na rekord', () => {
  it('T4712: pobranie pada po zmianie listy wersji – następne udane ją zapisuje (nowy start ją zna)', async () => {
    let offline = false
    const engine = await engineFor(async (req) => {
      if (offline && req.url.includes('/__download/')) throw new NetworkError()
      return drive.http(req)
    })
    await engine.pull()
    drive.put(`${FOLDER}/.history/request/r1/20261021T090000000Z_edit_bb22.json`, '{}')
    drive.put(`${FOLDER}/requests/r2.json`, record('b'))
    offline = true
    await expect(engine.pull()).rejects.toBeInstanceOf(NetworkError)
    offline = false
    await engine.pull()
    const again = await engineFor()
    expect(again.historyNames('request', 'r1')).toEqual(['20261021T060000000Z_edit_aa11.json', '20261021T090000000Z_edit_bb22.json'])
  })

  it('T4719: nowa wersja jednego rekordu zapisuje tylko jego listę (nie całą)', async () => {
    for (const id of ['r2', 'r3']) drive.put(`${FOLDER}/.history/request/${id}/20261021T070000000Z_edit_${id}xx.json`, '{}')
    const engine = await engineFor()
    await engine.pull()
    const written: string[] = []
    const set = state.set.bind(state)
    state.set = async (k, v) => {
      written.push(JSON.stringify([k, v]))
      return set(k, v)
    }
    const setMany = (state as { setMany?: (e: ReadonlyArray<readonly [string, unknown]>) => Promise<void> }).setMany?.bind(state)
    if (setMany)
      (state as { setMany?: unknown }).setMany = async (entries: ReadonlyArray<readonly [string, unknown]>) => {
        written.push(JSON.stringify(entries))
        return setMany(entries)
      }
    drive.put(`${FOLDER}/.history/request/r1/20261021T090000000Z_edit_bb22.json`, '{}')
    await engine.pull()
    const all = written.join('\n')
    expect(all).toContain('bb22')
    expect(all).not.toContain('r2xx')
    expect(all).not.toContain('r3xx')
    expect((await engineFor()).historyRecords().map((r) => r.id).sort()).toEqual(['r1', 'r2', 'r3'])
  })
})

describe('pkt 6 (D885, decyzja koordynatora): folder rekordu usunięty na komputerze', () => {
  it('T4716: pobranie – zmiana telefonu w historii rekordu, żadnej kopii w innym folderze; folder nie wraca', async () => {
    drive.put(`${FOLDER}/${DAY_REL}`, '{"schema":1}\n')
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(DAY_REL), '{"schema":1,"x":1}\n')
    drive.remove(`${FOLDER}/days/2026`)
    const pulled = await engine.pull()
    expect(pulled.left).toHaveLength(1)
    const kept = pulled.left[0]!
    expect(kept).toMatchObject({ rel: DAY_REL, history: true })
    expect(kept.copy).toMatch(KEPT)
    expect(pulled.copies).toEqual([])
    expect(phoneCopies()).toEqual([])
    expect(local(DAY_REL)).toBeNull()
    expect(JSON.parse(local(kept.copy)!)).toMatchObject({ savedAt: NOW, reason: 'conflict', record: { schema: 1, x: 1 } })
    expect(leftText(pulled.left)).toContain('Historii')
    await engine.push()
    expect(drive.find(`${FOLDER}/days/2026`)).toBeFalsy()
    expect(JSON.parse(drive.read(`${FOLDER}/${kept.copy}`)!)).toMatchObject({ reason: 'conflict', record: { x: 1 } })
    expect(drive.files(FOLDER).filter((p) => p.includes('-IPHONE-'))).toEqual([])
    expect(engine.pending()).toBe(0)
  })

  it('T4716: wysłanie przed pobraniem – to samo (folder sprawdzony na OneDrive)', async () => {
    drive.put(`${FOLDER}/${DAY_REL}`, '{"schema":1}\n')
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(DAY_REL), '{"schema":1,"x":1}\n')
    drive.remove(`${FOLDER}/days/2026`)
    const pushed = await engine.push()
    expect(pushed.left).toHaveLength(1)
    expect(pushed.left[0]).toMatchObject({ rel: DAY_REL, history: true })
    expect(pushed.left[0]!.copy).toMatch(KEPT)
    expect(phoneCopies()).toEqual([])
    await engine.push()
    expect(drive.find(`${FOLDER}/days/2026`)).toBeFalsy()
    expect(JSON.parse(drive.read(`${FOLDER}/${pushed.left[0]!.copy}`)!)).toMatchObject({ reason: 'conflict', record: { x: 1 } })
    expect(drive.files(FOLDER).filter((p) => p.includes('-IPHONE-'))).toEqual([])
  })

  it('folder rekordu jest – kopia obok rekordu jak dotąd (T4436)', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    const pulled = await engine.pull()
    expect(pulled.left).toEqual([{ rel: REQ, copy: 'requests/r1-IPHONE-20261021T101500.json' }])
    expect(leftText(pulled.left)).toContain('kopia requests/r1-IPHONE-20261021T101500.json')
  })
})

describe('pkt 8: zmiana, która czeka na pobranie, nie jest wysłana', () => {
  it('T4718: usunięcie pliku przeniesionego i zmienionego na komputerze – bez „wysłano” i bez lastPush', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.rm(absOf(REQ))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/archiwum/r1.json`)
    drive.put(`${FOLDER}/requests/archiwum/r1.json`, record('komputer'))
    const pushed = await engine.push()
    expect(pushed.sent).toBe(0)
    expect(await state.get('lastPush')).toBeUndefined()
  })

  it('T4718: zmiana pliku przeniesionego w folderze danych – czeka bez „wysłano”; po pobraniu idzie na nowe miejsce', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/archiwum/r1.json`)
    const pushed = await engine.push()
    expect(pushed.sent).toBe(0)
    expect(await state.get('lastPush')).toBeUndefined()
    await engine.pull()
    expect((await engine.push()).sent).toBe(1)
    expect(drive.read(`${FOLDER}/requests/archiwum/r1.json`)).toBe(record('telefon'))
  })
})

describe('pkt 13: folder wersji rekordu wniesiony do .history', () => {
  it('T4723: nowy folder .history/<rodzaj>/<id> bez plików w delcie – listowany, nazwy wersji znane', async () => {
    drive.put('Inne/r7/20261021T080000000Z_delete_cd34.json', '{}')
    const engine = await engineFor()
    await engine.pull()
    drive.rename('Inne/r7', `${FOLDER}/.history/request/r7`)
    await engine.pull()
    expect(engine.historyNames('request', 'r7')).toEqual(['20261021T080000000Z_delete_cd34.json'])
  })
})

describe('pkt 10: limit czasu tokenu przy wysyłaniu', () => {
  it('T4720: token bez odpowiedzi w czasie – brak połączenia (TimeoutError), nie błąd treści pliku', async () => {
    const bytes = new TextEncoder().encode('{}')
    const graph = new GraphClient({
      http: drive.http,
      token: async () => {
        throw new TimeoutError()
      },
      renew: async () => false,
      base: drive.base,
      sleep: async () => undefined
    })
    const e = await graph.upload(rootId, 'requests/r9.json', bytes).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(TimeoutError)
    expect(e).not.toBeInstanceOf(UploadBodyTimeout)
    // The token refused, its renewal with no answer in time: the same.
    const renewing = new GraphClient({
      http: drive.http,
      token: async () => 'stary',
      renew: async () => {
        throw new TimeoutError()
      },
      base: drive.base,
      sleep: async () => undefined
    })
    const r = await renewing.upload(rootId, 'requests/r9.json', bytes).catch((x: unknown) => x)
    expect(r).toBeInstanceOf(TimeoutError)
    expect(r).not.toBeInstanceOf(UploadBodyTimeout)
    // The content's own PUT with no answer in time stays `UploadBodyTimeout` (P-14).
    const slow = new GraphClient({
      http: async (req) => {
        if (req.method === 'PUT') throw new TimeoutError()
        return drive.http(req)
      },
      token: async () => drive.token,
      renew: async () => false,
      base: drive.base,
      sleep: async () => undefined
    })
    expect(await slow.upload(rootId, 'requests/r9.json', bytes).catch((x: unknown) => x)).toBeInstanceOf(UploadBodyTimeout)
  })
})

describe('pkt 12: czasy otwarcia plików na żądanie', () => {
  it('T4722: wiele otwarć naraz – stan zapisany najwyżej dwa razy, z każdym otwarciem', async () => {
    const engine = await engineFor()
    let writes = 0
    const set = state.set.bind(state)
    state.set = async (k, v) => {
      if (k === 'opened') writes++
      return set(k, v)
    }
    for (let i = 0; i < 50; i++) engine.touch([`attachments/a${i}/foto.jpg`])
    await vi.waitFor(async () => expect(Object.keys((await state.get<Record<string, number>>('opened')) ?? {})).toHaveLength(50))
    expect(writes).toBeLessThanOrEqual(2)
  })
})
