// Review of TELN1 (round 2, xhigh, ac630cda..c69aee02): the sync engine. A dead connection never makes each large file wait its
// whole time (P-14); the records left as copies (D885) are never lost by a run failing after them; a folder found under a new one
// whose listing OneDrive refused is listed again (P-46); many new folders – no whole listing on every run while it keeps failing;
// a record saved here with OneDrive's content leaves no copy; a copy never makes again a folder a computer removed; a removal of
// a file moved and changed there never writes its content at the old path; a `Retry-After` that cannot be read is no limit.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, GraphError, UPLOAD_TIMEOUT, isThrottled } from '../../src/mobile/sync/graph'
import { NetworkError, TimeoutError, type Http, type HttpResponse } from '../../src/mobile/sync/http'
import { MIRROR, NEW_FOLDERS_LISTED, SyncEngine, absOf, syncedPath, type RunSink } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const REQ = paths.record('request', 'r1')
const NOW = placeLogical(DAY, 10 * 60 + 15)
const COPY = 'requests/r1-IPHONE-20261021T101500.json'
const dec = new TextDecoder()
const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`
const fail500: HttpResponse = { status: 500, headers: { 'content-type': 'application/json' }, json: { error: { code: 'generalException', message: 'x' } } }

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
  drive.put('Inne/x.json', '{}')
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
const copiesHere = () =>
  vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .filter((p) => p.includes('-IPHONE-'))

describe('1: duże pliki przy zerwanym połączeniu (P-14)', () => {
  it('drugi duży plik bez odpowiedzi w jednym wysłaniu: brak połączenia – wysłanie staje (nie czeka na każdy z osobna)', async () => {
    let puts = 0
    const engine = await engineFor(async (req) => {
      if (req.method === 'PUT' && req.url.includes('/attachments/')) {
        puts++
        throw new TimeoutError()
      }
      return drive.http(req)
    })
    await engine.pull()
    for (const n of [1, 2, 3]) {
      vfs.mkdirSync(absOf(`attachments/a${n}`), { recursive: true })
      vfs.writeFileSync(absOf(`attachments/a${n}/foto.jpg`), new Uint8Array(1024 * 1024))
    }
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(puts).toBe(2)
    // The next push: one large file may again be a slow uplink (its own failure).
    puts = 0
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(puts).toBe(2)
  })

  it('jeden duży plik bez odpowiedzi: jego błąd, reszta idzie (jak dotąd)', async () => {
    const engine = await engineFor(async (req) => {
      if (req.method === 'PUT' && req.url.includes('/attachments/')) throw new TimeoutError()
      return drive.http(req)
    })
    await engine.pull()
    vfs.mkdirSync(absOf('attachments/a1'), { recursive: true })
    vfs.writeFileSync(absOf('attachments/a1/foto.jpg'), new Uint8Array(1024 * 1024))
    await vfs.writeFile(absOf(REQ), record('telefon'))
    const res = await engine.push()
    expect(res.failed.map((f) => [f.rel, f.error.code])).toEqual([['attachments/a1/foto.jpg', UPLOAD_TIMEOUT]])
    expect(drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })

  it('bez odpowiedzi na utworzenie sesji wysyłania (nie na treść): brak połączenia, nie błąd pliku', async () => {
    const engine = await engineFor(async (req) => {
      if (req.method === 'POST' && req.url.includes('createUploadSession')) throw new TimeoutError()
      return drive.http(req)
    })
    await engine.pull()
    vfs.mkdirSync(absOf('attachments/a1'), { recursive: true })
    vfs.writeFileSync(absOf('attachments/a1/film.mp4'), new Uint8Array(5 * 1024 * 1024))
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
  })
})

describe('2: rekordy zostawione jako kopie (D885) nie giną, gdy przebieg pada po nich', () => {
  it('pobranie pada (brak sieci przy pobieraniu) po zostawieniu kopii: kopia i rekord w zbiorniku przebiegu', async () => {
    let offlineDownloads = false
    const engine = await engineFor(async (req) => {
      if (offlineDownloads && req.url.includes('/__download/')) throw new NetworkError()
      return drive.http(req)
    })
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    drive.put(`${FOLDER}/requests/r2.json`, record('b'))
    offlineDownloads = true
    const sink: RunSink = { copies: [], left: [] }
    await expect(engine.pull(undefined, sink)).rejects.toBeInstanceOf(NetworkError)
    expect(sink.left).toEqual([{ rel: REQ, copy: COPY }])
    expect(sink.copies).toEqual([COPY])
    expect(local(COPY)).toBe(record('telefon'))
  })

  it('wysłanie pada (brak sieci) po zostawieniu kopii: kopia i rekord w zbiorniku przebiegu', async () => {
    let offlineAfter = false
    const engine = await engineFor(async (req) => {
      if (offlineAfter && req.method === 'PUT' && req.url.includes('r9.json')) throw new NetworkError()
      return drive.http(req)
    })
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('telefon'))
    drive.remove(`${FOLDER}/${REQ}`)
    await vfs.writeFile(absOf('requests/r9.json'), record('z'))
    offlineAfter = true
    const sink: RunSink = { copies: [], left: [] }
    await expect(engine.push(sink)).rejects.toBeInstanceOf(NetworkError)
    expect(sink.left).toEqual([{ rel: REQ, copy: COPY }])
  })
})

describe('3 i 4: nowe foldery w delcie (P-46)', () => {
  it('podfolder nowego folderu odmówiony (403): następne pobranie listuje go znowu (nie dopiero pełna lista)', async () => {
    drive.put('Kopia/projekt/sub/a.json', '{"a":1}')
    drive.put('Kopia/projekt/b.json', '{"b":1}')
    let refuse = true
    let refused = 0
    const engine = await engineFor(async (req) => {
      const sub = drive.find('Kopia/projekt/sub') ?? drive.find(`${FOLDER}/projekt/sub`)
      if (refuse && sub && req.url.toLowerCase().includes(`/items/${sub.id.toLowerCase()}/children`)) {
        refused++
        return { status: 403, headers: { 'content-type': 'application/json' }, json: { error: { code: 'accessDenied', message: 'no' } } }
      }
      return drive.http(req)
    })
    await engine.pull()
    drive.rename('Kopia/projekt', `${FOLDER}/projekt`)
    await engine.pull()
    expect(refused).toBe(1)
    refuse = false
    await engine.pull()
    expect(local('projekt/sub/a.json')).toBe('{"a":1}')
    expect(local('projekt/b.json')).toBe('{"b":1}')
  })

  it('wiele nowych folderów, pełna lista pada: kolejne pobrania bez pełnej listy do końca przerwy; zmiany przychodzą', async () => {
    const n = NEW_FOLDERS_LISTED + 5
    for (let i = 0; i < n; i++) drive.put(`Kopia/p${i}/a.json`, `{"p":${i}}`)
    let refuseFull = false
    let fulls = 0
    const engine = await engineFor(async (req) => {
      const u = new URL(req.url)
      const whole = /\/delta$/.test(u.pathname) && !u.searchParams.has('token')
      if (refuseFull && whole) {
        fulls++
        return fail500
      }
      return drive.http(req)
    })
    await engine.pull()
    for (let i = 0; i < n; i++) drive.rename(`Kopia/p${i}`, `${FOLDER}/p${i}`)
    refuseFull = true
    await expect(engine.pull()).rejects.toMatchObject({ status: 500 })
    const tried = fulls
    drive.put(`${FOLDER}/${REQ}`, record('b'))
    await engine.pull()
    await engine.pull()
    expect(fulls).toBe(tried)
    expect(local(REQ)).toBe(record('b'))
  })
})

describe('5 i 6: kopia rekordu zostawionego (D885)', () => {
  it('rekord zapisany tu bez zmiany treści (te same bajty co na OneDrive), usunięty na komputerze: bez kopii i komunikatu', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('a'))
    drive.remove(`${FOLDER}/${REQ}`)
    const pulled = await engine.pull()
    expect(pulled.left).toEqual([])
    expect(copiesHere()).toEqual([])
    expect(local(REQ)).toBeNull()
    expect(engine.pending()).toBe(0)
  })

  it('to samo przy wysłaniu przed pobraniem: bez kopii, rekord znika', async () => {
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(REQ), record('a'))
    drive.remove(`${FOLDER}/${REQ}`)
    const pushed = await engine.push()
    expect(pushed.left).toEqual([])
    expect(copiesHere()).toEqual([])
    expect(local(REQ)).toBeNull()
  })

  it('folder rekordu usunięty na komputerze (pobranie): kopia w najbliższym istniejącym folderze, folder nie wraca', async () => {
    drive.put(`${FOLDER}/days/2026/${DAY}.json`, '{"schema":1}\n')
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(`days/2026/${DAY}.json`), '{"schema":1,"x":1}\n')
    drive.remove(`${FOLDER}/days/2026`)
    const pulled = await engine.pull()
    expect(pulled.left).toEqual([{ rel: `days/2026/${DAY}.json`, copy: `days/${DAY}-IPHONE-20261021T101500.json` }])
    await engine.push()
    expect(drive.find(`${FOLDER}/days/2026`)).toBeFalsy()
    expect(drive.read(`${FOLDER}/days/${DAY}-IPHONE-20261021T101500.json`)).toBe('{"schema":1,"x":1}\n')
  })

  it('to samo przy wysłaniu przed pobraniem: kopia w najbliższym folderze na OneDrive', async () => {
    drive.put(`${FOLDER}/days/2026/${DAY}.json`, '{"schema":1}\n')
    const engine = await engineFor()
    await engine.pull()
    await vfs.writeFile(absOf(`days/2026/${DAY}.json`), '{"schema":1,"x":1}\n')
    drive.remove(`${FOLDER}/days/2026`)
    const pushed = await engine.push()
    expect(pushed.left).toEqual([{ rel: `days/2026/${DAY}.json`, copy: `days/${DAY}-IPHONE-20261021T101500.json` }])
    await engine.push()
    expect(drive.find(`${FOLDER}/days/2026`)).toBeFalsy()
    expect(drive.read(`${FOLDER}/days/${DAY}-IPHONE-20261021T101500.json`)).toBe('{"schema":1,"x":1}\n')
  })
})

describe('10: usunięcie pliku przeniesionego i zmienionego na komputerze', () => {
  it('wysłanie przed pobraniem: treść nie ląduje pod starą ścieżką; po pobraniu plik wraca tam, gdzie jest', async () => {
    const MOVED = 'requests/archiwum/r1.json'
    const engine = await engineFor()
    await engine.pull()
    await vfs.rm(absOf(REQ))
    drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${MOVED}`)
    drive.put(`${FOLDER}/${MOVED}`, record('komputer'))
    await engine.push()
    expect(local(REQ)).toBeNull()
    await engine.pull()
    await engine.push()
    await engine.pull()
    expect(local(REQ)).toBeNull()
    expect(local(MOVED)).toBe(record('komputer'))
    expect(drive.read(`${FOLDER}/${MOVED}`)).toBe(record('komputer'))
    expect(engine.pending()).toBe(0)
  })
})

describe('9: Retry-After, którego nie da się odczytać', () => {
  it('503 z nieczytelnym Retry-After: brak wartości (nie „od razu”), więc nie ograniczenie żądań', async () => {
    const graph = new GraphClient({
      http: async () => ({ status: 503, headers: { 'content-type': 'application/json', 'retry-after': 'wkrótce' }, json: { error: { code: 'serviceNotAvailable', message: 'x' } } }),
      token: async () => 't',
      renew: async () => false,
      base: drive.base,
      sleep: async () => undefined,
      retries: 0
    })
    const e = await graph.me().catch((x: unknown) => x)
    expect(e).toBeInstanceOf(GraphError)
    expect((e as GraphError).retryAfter).toBeNull()
    expect(isThrottled(e)).toBe(false)
  })
})
