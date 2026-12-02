// adapted from FI tests/mobile/sync.test.ts @ adfd8dd
// The phone's sync with OneDrive (T4000–T4002): what the mirror keeps (records, logs of 98 days, grades, presence, notes of
// removals), the computers' changes in, the phone's changes out with the version they replace, the phone's own files whole,
// conflicts kept as copies `-IPHONE-`, files on demand, folders, links and failures.
import { beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
import { LOG_WINDOW_DAYS, MIRROR, RootGoneError, SyncEngine, absOf, copyStamp, isOwnFile, mirrored, syncedPath, uploaded } from '../../src/mobile/sync/engine'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const PHONE = 'iphone-abc123'
const REQ = paths.record('request', 'r1')
const dec = new TextDecoder()
const NOW = placeLogical(DAY, 10 * 60 + 15)

interface Setup {
  drive: FakeDrive
  vfs: Vfs
  persistence: MemoryPersistence
  state: MemorySyncPersistence
  engine: SyncEngine
  rootId: string
  slept: number[]
  renewals: number
  now: number
}

let s: Setup

function engineFor(o: Pick<Setup, 'drive' | 'vfs' | 'state' | 'rootId'>, hooks: { slept?: number[]; renew?: () => Promise<boolean>; http?: Http } = {}): Promise<SyncEngine> {
  const graph = new GraphClient({ http: hooks.http ?? o.drive.http, token: async () => o.drive.token, renew: hooks.renew ?? (async () => false), base: o.drive.base, sleep: async (ms) => void hooks.slept?.push(ms) })
  const engine = new SyncEngine({ vfs: o.vfs, graph, state: o.state, rootId: o.rootId, now: () => s.now })
  return engine.init().then(() => engine)
}

const record = (note: string) => `${JSON.stringify({ schema: 1, id: 'r1', note })}\n`

beforeEach(async () => {
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${REQ}`, record('a'))
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, '{"id":"pca-0"}\n')
  drive.put(`${FOLDER}/.presence/pca.json`, '{"computer":"pca"}')
  drive.put(`${FOLDER}/.history/request/r1/20261020T100000Z_edit_ab.json`, '{}')
  drive.put(`${FOLDER}/backups/daily/2026-10-20.zip`, 'zip')
  drive.put(`${FOLDER}/days/2026/.2026-10-21.json.tmp-1a2b`, 'half')
  drive.put('Inne/plik.json', '{}')
  const persistence = new MemoryPersistence()
  const vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const state = new MemorySyncPersistence()
  const rootId = drive.find(FOLDER)!.id
  const slept: number[] = []
  s = { drive, vfs, persistence, state, rootId, slept, renewals: 0, now: NOW, engine: undefined as unknown as SyncEngine }
  s.engine = await engineFor(s, { slept, renew: async () => (s.renewals++, true) })
})

const local = (rel: string) => {
  const e = s.vfs.get(absOf(rel))
  return e?.data ? dec.decode(e.data) : null
}
const writeHere = async (rel: string, text: string) => {
  await s.vfs.mkdir(absOf(rel.slice(0, rel.lastIndexOf('/'))), { recursive: true })
  await s.vfs.writeFile(absOf(rel), text)
}
const mirrorFiles = () =>
  s.vfs
    .files()
    .map((p) => p.slice(MIRROR.length + 1))
    .sort()

describe('telefon: co trzyma lustro (T4002)', () => {
  it('rekordy, logi z 98 dni, oceny, obecność i notatki usunięć tak; kopie, reszta historii, pliki tymczasowe i ukryte, załączniki nie', () => {
    const today = DAY
    expect(mirrored('rd.json', today)).toBe(true)
    expect(mirrored('rd-DESKTOP-ABC.json', today)).toBe(true)
    expect(mirrored(REQ, today)).toBe(true)
    expect(mirrored(paths.day(DAY), today)).toBe(true)
    expect(mirrored('attachments/a1.json', today)).toBe(true)
    expect(mirrored('.presence/pca.json', today)).toBe(true)
    expect(mirrored('.history/.removed/20261020T100000Z_ab.json', today)).toBe(true)
    expect(mirrored(paths.grades('2025', 'pca'), today)).toBe(true)
    expect(mirrored(paths.log(DAY, 'pca'), today)).toBe(true)
    expect(mirrored(paths.log('2026-10-22', 'pca'), today)).toBe(true)
    expect(mirrored(paths.log('2026-07-15', 'pca'), today)).toBe(true)
    expect(mirrored(paths.log('2026-07-14', 'pca'), today)).toBe(false)
    expect(mirrored('attachments/a1/zdjecie.jpg', today)).toBe(false)
    expect(mirrored('attachments/a1/notatki.json', today)).toBe(false)
    expect(mirrored('.history/request/r1/a.json', today)).toBe(false)
    expect(mirrored('.history/.removed/.x.json', today)).toBe(false)
    expect(mirrored('backups/daily/a.json', today)).toBe(false)
    expect(mirrored('days/2026/.2026-10-21.json.tmp-12', today)).toBe(false)
    expect(mirrored('requests/.ukryty/a.json', today)).toBe(false)
    expect(mirrored('.inny/a.json', today)).toBe(false)
    expect(mirrored('notatki.txt', today)).toBe(false)
    expect(mirrored('inne.jsonl', today)).toBe(false)
    expect(LOG_WINDOW_DAYS).toBe(98)
  })

  it('w górę idzie każdy log i dodany tu plik załącznika; stan telefonu i reszta historii nigdy', () => {
    expect(uploaded(paths.log('2025-01-01', PHONE))).toBe(true)
    expect(uploaded('attachments/a1/zdjecie.jpg')).toBe(true)
    expect(uploaded('.history/request/r1/a.json')).toBe(false)
    expect(syncedPath(absOf(REQ))).toBe(true)
    expect(syncedPath('/state/rd/journal.v1.jsonl')).toBe(false)
    expect(syncedPath(absOf('.history/day/2026-10-21/a.json'))).toBe(false)
  })

  it('pliki jednego urządzenia (obecność, log, oceny, notatki usunięć) idą w całości; rekordy z wersją, którą zastępują', () => {
    expect(isOwnFile(paths.presence(PHONE))).toBe(true)
    expect(isOwnFile(paths.log(DAY, PHONE))).toBe(true)
    expect(isOwnFile(paths.grades('2026', PHONE))).toBe(true)
    expect(isOwnFile('.history/.removed/a.json')).toBe(true)
    expect(isOwnFile(REQ)).toBe(false)
    expect(isOwnFile('rd.json')).toBe(false)
    expect(isOwnFile('attachments/a1/zdjecie.jpg')).toBe(false)
  })

  it('nazwa kopii: zegar strefy aplikacji RRRRMMDDTHHMMSS (także przy zmianie czasu)', () => {
    expect(copyStamp(NOW)).toBe('20261021T101500')
    expect(copyStamp(Date.UTC(2026, 9, 25, 0, 59, 7))).toBe('20261025T025907')
    expect(copyStamp(Date.UTC(2026, 9, 25, 1, 0, 0))).toBe('20261025T020000')
  })
})

describe('telefon: pierwsza kopia folderu z OneDrive', () => {
  it('tylko pliki lustra; postęp; nic do wysłania', async () => {
    const progress: Array<[number, number]> = []
    const res = await s.engine.pull((done, total) => progress.push([done, total]))
    expect(mirrorFiles()).toEqual(['.presence/pca.json', paths.log(DAY, 'pca'), 'rd.json', REQ].sort())
    expect(res.changed.sort()).toEqual(mirrorFiles())
    expect(progress.at(-1)).toEqual([4, 4])
    expect(local(REQ)).toBe(s.drive.read(`${FOLDER}/${REQ}`))
    expect(s.vfs.dirtyEntries()).toEqual([])
  })

  it('strony delty i kolejność (dziecko przed nowym rodzicem) nie mają znaczenia', async () => {
    s.drive.pageSize = 2
    await s.engine.pull()
    s.drive.reverseDelta = true
    s.drive.put(`${FOLDER}/${paths.day('2027-01-05')}`, '{}')
    const res = await s.engine.pull()
    expect(res.changed).toEqual([paths.day('2027-01-05')])
    expect(local(paths.day('2027-01-05'))).toBe('{}')
  })
})

describe('telefon: zmiany z komputera', () => {
  it('nowy, zmieniony i usunięty plik; bez zmian nic się nie pobiera', async () => {
    await s.engine.pull()
    s.drive.put(`${FOLDER}/${paths.day(DAY)}`, '{"date":"2026-10-21"}')
    s.drive.put(`${FOLDER}/${REQ}`, record('b'))
    s.drive.remove(`${FOLDER}/.presence/pca.json`)
    const res = await s.engine.pull()
    expect(res.changed.sort()).toEqual(['.presence/pca.json', paths.day(DAY), REQ].sort())
    expect(local(REQ)).toBe(record('b'))
    expect(local('.presence/pca.json')).toBeNull()
    s.drive.log.length = 0
    expect((await s.engine.pull()).changed).toEqual([])
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
  })

  it('przeniesiony plik i przemianowany folder idą za swoim id', async () => {
    await s.engine.pull()
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/r1-DESKTOP-ABC.json`)
    await s.engine.pull()
    expect(local(REQ)).toBeNull()
    expect(local('requests/r1-DESKTOP-ABC.json')).toBe(record('a'))
    s.drive.rename(`${FOLDER}/log/2026/${DAY}`, `${FOLDER}/log/2026/2026-10-22`)
    await s.engine.pull()
    expect(local(paths.log(DAY, 'pca'))).toBeNull()
    expect(local(paths.log('2026-10-22', 'pca'))).not.toBeNull()
  })

  it('usunięty cały folder usuwa jego pliki (delta zgłasza tylko folder)', async () => {
    await s.engine.pull()
    s.drive.remove(`${FOLDER}/requests`)
    await s.engine.pull()
    expect(local(REQ)).toBeNull()
  })

  it('przeterminowany link delty (410) – cały folder porównany od nowa, usunięte w międzyczasie znikają (też pobrane na żądanie)', async () => {
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
    await s.engine.pull()
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(true)
    s.drive.remove(`${FOLDER}/${REQ}`)
    s.drive.remove(`${FOLDER}/attachments/a1/zdjecie.jpg`)
    s.drive.expireBefore = Number.MAX_SAFE_INTEGER
    const res = await s.engine.pull()
    expect(res.changed).toContain(REQ)
    expect(local(REQ)).toBeNull()
    expect(local('attachments/a1/zdjecie.jpg')).toBeNull()
    expect(local('rd.json')).not.toBeNull()
  })

  it('log wychodzący z okna 98 dni zostaje w lustrze i dalej dostaje zmiany; starszy niż okno nie przychodzi sam', async () => {
    const old = '2026-07-14'
    s.drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, 'old\n')
    await s.engine.pull()
    expect(local(paths.log(old, 'pca'))).toBeNull()
    s.now = placeLogical('2027-01-30', 600)
    s.drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, '{"id":"pca-0"}\n{"id":"pca-1"}\n')
    await s.engine.pull()
    expect(local(paths.log(DAY, 'pca'))).toBe('{"id":"pca-0"}\n{"id":"pca-1"}\n')
  })

  it('zmiany idą do folderu w jego kolejce (apply): najpierw zapis lustra, potem ścieżki', async () => {
    await s.engine.pull()
    const seen: Array<{ rels: string[]; before: string | null; after: string | null }> = []
    const graph = new GraphClient({ http: s.drive.http, token: async () => s.drive.token, renew: async () => false, base: s.drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({
      vfs: s.vfs,
      graph,
      state: s.state,
      rootId: s.rootId,
      now: () => s.now,
      apply: async (rels, write) => {
        const before = local(REQ)
        await write()
        seen.push({ rels, before, after: local(REQ) })
      }
    })
    await engine.init()
    s.drive.put(`${FOLDER}/${REQ}`, record('z komputera'))
    await engine.pull()
    expect(seen).toEqual([{ rels: [REQ], before: record('a'), after: record('z komputera') }])
  })
})

describe('telefon: zmiany z telefonu na OneDrive', () => {
  it('nowy rekord idzie w całości (bez nadpisania), bez ponownego pobrania przy następnej delcie', async () => {
    await s.engine.pull()
    const rel = paths.record('request', 'r2')
    await writeHere(rel, record('nowa'))
    expect(s.engine.pending()).toBe(1)
    const res = await s.engine.push()
    expect(res.sent).toBe(1)
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBe(record('nowa'))
    expect(s.engine.pending()).toBe(0)
    s.drive.log.length = 0
    expect((await s.engine.pull()).changed).toEqual([])
    expect(s.drive.log.some((l) => l.includes('__download'))).toBe(false)
  })

  it('zmiana rekordu zastępuje dokładnie wczytaną wersję (If-Match z jej eTag)', async () => {
    await s.engine.pull()
    const matches: Array<string | undefined> = []
    const engine = await engineFor(s, { http: async (req) => (req.method === 'PUT' && matches.push(req.headers?.['If-Match']), s.drive.http(req)) })
    const eTag = s.vfs.get(absOf(REQ))!.meta!.eTag
    await s.vfs.writeFile(absOf(REQ), record('b'))
    await engine.push()
    expect(matches).toEqual([eTag])
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('b'))
  })

  it('ten sam rekord zmieniony na komputerze i na telefonie (412): komputer zostaje, telefon obok jako kopia -IPHONE-', async () => {
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    const first = await s.engine.push()
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    expect(first.copies).toEqual([copy])
    expect(local(REQ)).toBe(record('komputer'))
    expect(local(copy)).toBe(record('telefon'))
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${copy}`)).toBe(record('telefon'))
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('komputer'))
    // A second conflict in the same second: a name no file has.
    await s.vfs.writeFile(absOf(REQ), record('telefon 2'))
    s.drive.put(`${FOLDER}/${REQ}`, record('komputer 2'))
    expect((await s.engine.push()).copies).toEqual(['requests/r1-IPHONE-20261021T101500-2.json'])
  })

  it('zmiana na telefonie bez sieci, w tym czasie inna na komputerze: delta robi kopię, a ta sama treść kopii nie robi', async () => {
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    const res = await s.engine.pull()
    expect(res.copies).toEqual(['requests/r1-IPHONE-20261021T101500.json'])
    expect(local(REQ)).toBe(record('komputer'))
    // The same bytes on both sides: no copy, the mark goes.
    const rel = paths.record('template', 't1')
    await writeHere(rel, '{"id":"t1"}')
    s.drive.put(`${FOLDER}/${rel}`, '{"id":"t1"}')
    const again = await s.engine.pull()
    expect(again.copies).toEqual([])
    expect(s.vfs.get(absOf(rel))!.dirty).toBe(0)
  })

  it('nowy plik o nazwie, którą w tym czasie zapisał komputer (dzień z dwóch miejsc, 409) – kopia, nie nadpisanie', async () => {
    await s.engine.pull()
    const rel = paths.day('2026-10-22')
    await writeHere(rel, '{"z":"telefon"}')
    s.drive.put(`${FOLDER}/${rel}`, '{"z":"komputer"}')
    const res = await s.engine.push()
    expect(res.copies).toEqual(['days/2026/2026-10-22-IPHONE-20261021T101500.json'])
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBe('{"z":"komputer"}')
    await s.engine.push()
    expect(s.drive.files(FOLDER).filter((f) => f.startsWith('days/') && !f.includes('.tmp-'))).toEqual(['days/2026/2026-10-22-IPHONE-20261021T101500.json', 'days/2026/2026-10-22.json'])
  })

  it('usunięcie z telefonu trafia do Kosza OneDrive; zmienione w tym czasie na komputerze wraca', async () => {
    await s.engine.pull()
    const rel = paths.record('request', 'r2')
    await writeHere(rel, record('x'))
    await s.engine.push()
    await s.vfs.rm(absOf(rel))
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    // Removed here, changed on a computer before the removal went: the computer's version comes back.
    await s.vfs.rm(absOf(REQ))
    s.drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    await s.engine.push()
    expect(local(REQ)).toBe(record('komputer'))
  })

  it('usunięty na komputerze, zmieniony na telefonie: zostaje i wraca na OneDrive jako nowy plik', async () => {
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.remove(`${FOLDER}/${REQ}`)
    await s.engine.pull()
    expect(local(REQ)).toBe(record('telefon'))
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
  })

  it('własne pliki telefonu (obecność, log) idą w całości bez If-Match – także gdy wersja na OneDrive jest inna; bez kopii', async () => {
    await s.engine.pull()
    const matches: Array<string | undefined> = []
    const engine = await engineFor(s, { http: async (req) => (req.method === 'PUT' && matches.push(req.headers?.['If-Match']), s.drive.http(req)) })
    const log = paths.log(DAY, PHONE)
    await writeHere(paths.presence(PHONE), '{"computer":"iphone-abc123","n":1}')
    await writeHere(log, '{"n":0}\n')
    await engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":0}\n')
    // Someone put another version there (a restored backup): the phone's whole log goes over it.
    s.drive.put(`${FOLDER}/${log}`, 'inny\n')
    s.drive.put(`${FOLDER}/${paths.presence(PHONE)}`, '{"stary":true}')
    await s.vfs.appendFile(absOf(log), '{"n":1}\n')
    await s.vfs.writeFile(absOf(paths.presence(PHONE)), '{"computer":"iphone-abc123","n":2}')
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":0}\n{"n":1}\n')
    expect(s.drive.read(`${FOLDER}/${paths.presence(PHONE)}`)).toBe('{"computer":"iphone-abc123","n":2}')
    expect(matches.every((m) => m === undefined)).toBe(true)
  })

  it('brakujący folder nowego dnia logów powstaje (serwer bez tworzenia folderów)', async () => {
    await s.engine.pull()
    s.drive.autoFolders = false
    const log = paths.log('2026-10-22', PHONE)
    await writeHere(log, '{"n":5}\n')
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":5}\n')
  })

  it('usunięty na telefonie w trakcie wysyłania – usunięty i na OneDrive', async () => {
    await s.engine.pull()
    const rel = paths.record('request', 'r3')
    await writeHere(rel, record('r3'))
    const http = s.drive.http
    const engine = await engineFor(s, {
      http: async (req) => {
        const res = await http(req)
        if (req.method === 'PUT' && req.url.includes('r3')) await s.vfs.rm(absOf(rel))
        return res
      }
    })
    await engine.push()
    expect(s.drive.read(`${FOLDER}/${rel}`)).toBeNull()
    expect(s.vfs.get(absOf(rel))).toBeUndefined()
  })
})

describe('telefon: pliki na żądanie (załączniki, starsze logi)', () => {
  it('plik załącznika pobrany na żądanie; potem dostaje zmiany z komputera; brak pliku – false', async () => {
    s.drive.put(`${FOLDER}/attachments/a1.json`, '{"id":"a1"}')
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg-1')
    await s.engine.pull()
    expect(local('attachments/a1/zdjecie.jpg')).toBeNull()
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(true)
    expect(local('attachments/a1/zdjecie.jpg')).toBe('jpeg-1')
    expect(s.vfs.dirtyEntries()).toEqual([])
    s.drive.log.length = 0
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(true)
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg-2')
    await s.engine.pull()
    expect(local('attachments/a1/zdjecie.jpg')).toBe('jpeg-2')
    expect(await s.engine.fetchFile('attachments/a9/nie-ma.jpg')).toBe(false)
  })

  it('logi starszego dnia wszystkich urządzeń pobrane na żądanie; brak folderu – nic', async () => {
    const old = '2026-03-02'
    s.drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, 'a\n')
    s.drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, 'b\n')
    await s.engine.pull()
    expect(local(paths.log(old, 'pca'))).toBeNull()
    expect((await s.engine.fetchDir(paths.logDir(old))).sort()).toEqual([paths.log(old, 'pca'), paths.log(old, 'pcb')])
    expect(local(paths.log(old, 'pcb'))).toBe('b\n')
    expect(await s.engine.fetchDir(paths.logDir('2025-01-01'))).toEqual([])
  })

  it('dodany na telefonie plik załącznika idzie na OneDrive', async () => {
    await s.engine.pull()
    await writeHere('attachments/a2/skan.pdf', 'pdf')
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/attachments/a2/skan.pdf`)).toBe('pdf')
  })
})

describe('telefon: sieć i Graph', () => {
  it('ograniczenie (429) czeka tyle, ile każe Retry-After, i próbuje ponownie', async () => {
    s.drive.throttleNext(2, 7)
    await s.engine.pull()
    expect(s.slept).toEqual([7000, 7000])
    expect(local('rd.json')).not.toBeNull()
  })

  it('wygasły token odnowiony raz, potem żądanie jeszcze raz', async () => {
    s.drive.token = 'token-2'
    const graph = new GraphClient({ http: s.drive.http, token: async () => (s.renewals ? 'token-2' : 'token-1'), renew: async () => (s.renewals++, true), base: s.drive.base, sleep: async () => undefined })
    const engine = new SyncEngine({ vfs: s.vfs, graph, state: s.state, rootId: s.rootId })
    await engine.init()
    await engine.pull()
    expect(s.renewals).toBe(1)
    expect(local('rd.json')).not.toBeNull()
  })

  it('bez sieci – błąd sieci, nic nie zmienione; z siecią dokończone', async () => {
    s.drive.offline = true
    await expect(s.engine.pull()).rejects.toBeInstanceOf(NetworkError)
    expect(mirrorFiles()).toEqual([])
    s.drive.offline = false
    await s.engine.pull()
    expect(mirrorFiles()).toHaveLength(4)
  })

  it('stan synchronizacji zostaje między uruchomieniami: następna delta tylko od ostatniej', async () => {
    await s.engine.pull()
    await s.vfs.flushed()
    const again = new Vfs(s.persistence, { synced: syncedPath })
    await again.load()
    useVfs(again)
    const engine = await engineFor({ ...s, vfs: again })
    s.drive.log.length = 0
    expect((await engine.pull()).changed).toEqual([])
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
  })

  it('folder danych usunięty z OneDrive – RootGoneError', async () => {
    await s.engine.pull()
    s.drive.remove(FOLDER)
    await expect(s.engine.pull()).rejects.toBeInstanceOf(RootGoneError)
  })
})
