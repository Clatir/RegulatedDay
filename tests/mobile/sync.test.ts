// adapted from FI tests/mobile/sync.test.ts @ adfd8dd
// The phone's sync with OneDrive (T4000–T4002): what the mirror keeps (records, logs of 98 days, grades, presence, notes of
// removals), the computers' changes in, the phone's changes out with the version they replace, the phone's own files whole,
// conflicts kept as copies `-IPHONE-`, files on demand, folders, links and failures.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient, idOf } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
import { LOG_WINDOW_DAYS, MIRROR, RootGoneError, SyncEngine, absOf, copyStamp, isOwnFile, mirrored, sameTag, syncedPath, uploaded } from '../../src/mobile/sync/engine'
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

function engineFor(
  o: Pick<Setup, 'drive' | 'vfs' | 'state' | 'rootId'>,
  hooks: { slept?: number[]; renew?: () => Promise<boolean>; http?: Http; apply?: (rels: string[], write: () => Promise<void>) => Promise<void> } = {}
): Promise<SyncEngine> {
  const graph = new GraphClient({ http: hooks.http ?? o.drive.http, token: async () => o.drive.token, renew: hooks.renew ?? (async () => false), base: o.drive.base, sleep: async (ms) => void hooks.slept?.push(ms) })
  const engine = new SyncEngine({ vfs: o.vfs, graph, state: o.state, rootId: o.rootId, now: () => s.now, apply: hooks.apply })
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

  it('w górę idzie każdy log, dodany tu plik załącznika i wersja rekordu z historii (D837); stan telefonu nigdy', () => {
    expect(uploaded(paths.log('2025-01-01', PHONE))).toBe(true)
    expect(uploaded('attachments/a1/zdjecie.jpg')).toBe(true)
    expect(uploaded('.history/request/r1/a.json')).toBe(true)
    // Versions of records: on demand (their names from the delta), never kept whole by the pulls.
    expect(mirrored('.history/request/r1/a.json', DAY)).toBe(false)
    expect(uploaded('.history/request/.r1/a.json')).toBe(false)
    expect(uploaded('.history/request/r1/x/a.json')).toBe(false)
    expect(syncedPath(absOf(REQ))).toBe(true)
    expect(syncedPath('/state/rd/journal.v1.jsonl')).toBe(false)
    expect(syncedPath(absOf('.history/day/2026-10-21/a.json'))).toBe(true)
  })

  it('pliki jednego urządzenia (obecność, log, oceny, notatki usunięć) idą w całości; rekordy z wersją, którą zastępują', () => {
    expect(isOwnFile(paths.presence(PHONE))).toBe(true)
    expect(isOwnFile(paths.log(DAY, PHONE))).toBe(true)
    expect(isOwnFile(paths.grades('2026', PHONE))).toBe(true)
    expect(isOwnFile('.history/.removed/a.json')).toBe(true)
    expect(isOwnFile('.history/request/r1/20261021T080000000Z_edit_ab12.json')).toBe(true)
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

  it('OneDrive Personal: identyfikatory delty małymi literami, bez linków pobrania – pełna kopia, potem zmiany (T4373, T4374)', async () => {
    s.drive.personal = true
    await s.engine.pull()
    expect(mirrorFiles()).toEqual(['.presence/pca.json', paths.log(DAY, 'pca'), 'rd.json', REQ].sort())
    expect(local('rd.json')).toBe(s.drive.read(`${FOLDER}/rd.json`))
    // A change there comes; a change here goes up and is not taken for another item's file when it comes back.
    s.drive.put(`${FOLDER}/${REQ}`, record('b'))
    await s.engine.pull()
    expect(local(REQ)).toBe(record('b'))
    await writeHere(REQ, record('c'))
    await s.engine.push()
    await s.engine.pull()
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('c'))
    expect(mirrorFiles().filter((f) => f.includes('-IPHONE-'))).toEqual([])
    expect(s.vfs.dirtyEntries()).toEqual([])
  })

  it('stan zapisany przed T4373 (identyfikatory jak przyszły): po aktualizacji zmiany, przeniesienia i usunięcia dalej trafiają (przegląd)', async () => {
    s.drive.put(`${FOLDER}/days/2026/a.json`, '{}')
    await s.engine.pull()
    // The ids the old version kept: as the item endpoint gave them (upper case).
    const up = (id: string) => id.toUpperCase()
    const folders = await s.state.loadFolders()
    await s.state.saveFolders(folders.map((f) => ({ ...f, id: up(f.id), parentId: f.parentId && up(f.parentId) })), folders.map((f) => f.id))
    for (const e of s.vfs.entriesUnder(MIRROR)) if (e.meta) await s.vfs.setMeta(e.path, { ...e.meta, id: up(e.meta.id) })
    s.drive.personal = true
    const engine = await engineFor(s)
    // What the old form passed by is listed again: the next pull is a whole one.
    expect(await s.state.get('deltaLink')).toBeUndefined()
    s.drive.put(`${FOLDER}/days/2026/a.json`, '{"b":1}')
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${paths.record("request", "r2")}`)
    s.drive.remove(`${FOLDER}/.presence/pca.json`)
    await engine.pull()
    expect(local('days/2026/a.json')).toBe('{"b":1}')
    expect(local(paths.record('request', 'r2'))).toBe(record('a'))
    expect(local(REQ)).toBeNull()
    expect(local('.presence/pca.json')).toBeNull()
    expect((await s.state.loadFolders()).every((f) => f.id === idOf(f.id))).toBe(true)
  })

  it('identyfikator: bez wielkości liter; zera wiodące części dysku nie są zgadywane (T4373)', () => {
    expect(idOf('D4648F06C91D9D3D!123')).toBe(idOf('d4648f06c91d9d3d!123'))
    expect(idOf('D4648F06C91D9D3D!s1A2b')).toBe('d4648f06c91d9d3d!s1a2b')
    expect(idOf('01BYE5RZ6QN3ZWBTUFOFD3GSPGOHDJD36K')).toBe('01bye5rz6qn3zwbtufofd3gspgohdjd36k')
  })

  it('znacznik wersji OneDrive Personal (a + base64 „id.wersja”): ten sam przy innej wielkości liter id; inna wersja – inny (przegląd T4373)', () => {
    const tag = (text: string) => `a${btoa(text)}`
    expect(sameTag(tag('D4648F06C91D9D3D!54927.3'), tag('d4648f06c91d9d3d!54927.3'))).toBe(true)
    expect(sameTag(tag('D4648F06C91D9D3D!54927.3'), tag('d4648f06c91d9d3d!54927.4'))).toBe(false)
    // The cTag: a prefix before the id.
    expect(sameTag(tag('t:0D4648F06C91D9D3!12.637'), tag('t:0d4648f06c91d9d3!12.637'))).toBe(true)
    expect(sameTag(tag('t:0D4648F06C91D9D3!12.637'), tag('t:0D4648F06C91D9D3!12.638'))).toBe(false)
    // A GUID's tag: its case means nothing; other tags as they came.
    expect(sameTag('"c:{AC2EB2D3-11AA-4F00-9B1C-0123456789AB},5"', '"c:{ac2eb2d3-11aa-4f00-9b1c-0123456789ab},5"')).toBe(true)
    expect(sameTag('"{ITEM-1},2"', '"{ITEM-1},2"')).toBe(true)
    expect(sameTag('"{ITEM-1},2"', '"{item-1},2"')).toBe(false)
  })

  it('migracja starego stanu: bliźniak folderu w nowej postaci wygrywa; link delty skasowany przed zapisem (przegląd T4373)', async () => {
    s.drive.put(`${FOLDER}/days/2026/a.json`, '{}')
    await s.engine.pull()
    const days = (await s.state.loadFolders()).find((f) => f.name === '2026')!
    // The old form of the same folder with an outdated parent, beside the new one.
    await s.state.saveFolders([{ ...days, id: days.id.toUpperCase(), name: 'stary' }], [])
    const failing = Object.assign(Object.create(Object.getPrototypeOf(s.state)) as MemorySyncPersistence, s.state)
    failing.saveFolders = async () => {
      throw new Error('zabity w trakcie')
    }
    await expect(engineFor({ ...s, state: failing })).rejects.toThrow('zabity')
    expect(await s.state.get('deltaLink')).toBeUndefined()
    const engine = await engineFor(s)
    const after = await s.state.loadFolders()
    expect(after.filter((f) => f.id === days.id)).toEqual([days])
    expect(after.some((f) => f.id !== idOf(f.id))).toBe(false)
    s.drive.put(`${FOLDER}/days/2026/a.json`, '{"c":1}')
    await engine.pull()
    expect(local('days/2026/a.json')).toBe('{"c":1}')
  })

  it('strona delty bez listy: przebieg staje, nic nie znika z kopii (przegląd T4373)', async () => {
    await s.engine.pull()
    const before = mirrorFiles()
    const empty: Http = async (req) => (/\/delta$/.test(new URL(req.url).pathname) ? { status: 200, headers: { 'content-type': 'application/json' }, json: {} } : s.drive.http(req))
    await s.state.set('deltaLink', undefined)
    const engine = await engineFor(s, { http: empty })
    await expect(engine.pull()).rejects.toMatchObject({ code: 'badDelta' })
    expect(mirrorFiles()).toEqual(before)
  })

  it('plik bez linku pobrania ani w elemencie: treść przez /content z tokenem (T4374)', async () => {
    const strip: Http = async (req) => {
      const res = await s.drive.http(req)
      if (res.json && typeof res.json === 'object') {
        const j = res.json as { value?: Array<Record<string, unknown>> } & Record<string, unknown>
        delete j['@microsoft.graph.downloadUrl']
        for (const v of j.value ?? []) delete v['@microsoft.graph.downloadUrl']
      }
      return res
    }
    const engine = await engineFor(s, { http: strip })
    await engine.pull()
    expect(local('rd.json')).toBe(s.drive.read(`${FOLDER}/rd.json`))
    expect(s.drive.log.some((l) => /^GET \/me\/drive\/items\/[^/]+\/content$/.test(l))).toBe(true)
  })

  it('/content odrzucone w WebView (CORS – brak połączenia): błąd pliku, reszta folderu przychodzi (przegląd T4374)', async () => {
    const strip: Http = async (req) => {
      if (/\/content$/.test(new URL(req.url).pathname)) throw new NetworkError('Load failed')
      const res = await s.drive.http(req)
      const j = res.json as ({ value?: Array<Record<string, unknown>> } & Record<string, unknown>) | undefined
      const name = (v: Record<string, unknown>) => v.name === 'rd.json'
      if (j && typeof j === 'object') {
        if (name(j)) delete j['@microsoft.graph.downloadUrl']
        for (const v of j.value ?? []) if (name(v)) delete v['@microsoft.graph.downloadUrl']
      }
      return res
    }
    const engine = await engineFor(s, { http: strip })
    const res = await engine.pull()
    expect(res.failed.map((f) => f.rel)).toEqual(['rd.json'])
    expect(local(REQ)).toBe(record('a'))
    expect(local('rd.json')).toBeNull()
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

  it('usunięty na komputerze, zmieniony na telefonie: nie wraca – zmiana zostaje kopią -IPHONE- na OneDrive (D885)', async () => {
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.remove(`${FOLDER}/${REQ}`)
    const res = await s.engine.pull()
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    expect(res.left).toEqual([{ rel: REQ, copy }])
    expect(local(REQ)).toBeNull()
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBeNull()
    expect(s.drive.read(`${FOLDER}/${copy}`)).toBe(record('telefon'))
  })

  it('własne pliki telefonu (obecność, log) idą w całości z If-Match znanej wersji; inna wersja na OneDrive (lustro za nią) – log połączony liniami, obecność telefonu, bez kopii (P-3)', async () => {
    await s.engine.pull()
    const matches: Array<string | undefined> = []
    const engine = await engineFor(s, { http: async (req) => (req.method === 'PUT' && matches.push(req.headers?.['If-Match']), s.drive.http(req)) })
    const log = paths.log(DAY, PHONE)
    await writeHere(paths.presence(PHONE), '{"computer":"iphone-abc123","n":1}')
    await writeHere(log, '{"n":0}\n')
    await engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":0}\n')
    // New files: no version to replace.
    expect(matches).toEqual([undefined, undefined])
    // Another version there the mirror does not know (a write to IndexedDB lost, a restored backup): nothing of it is lost –
    // the log joined by line, the presence this phone's.
    s.drive.put(`${FOLDER}/${log}`, 'inny\n')
    s.drive.put(`${FOLDER}/${paths.presence(PHONE)}`, '{"stary":true}')
    await s.vfs.appendFile(absOf(log), '{"n":1}\n')
    await s.vfs.writeFile(absOf(paths.presence(PHONE)), '{"computer":"iphone-abc123","n":2}')
    matches.length = 0
    const res = await engine.push()
    expect(res.copies).toEqual([])
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('inny\n{"n":0}\n{"n":1}\n')
    expect(s.drive.read(`${FOLDER}/${paths.presence(PHONE)}`)).toBe('{"computer":"iphone-abc123","n":2}')
    expect(local(log)).toBe('inny\n{"n":0}\n{"n":1}\n')
    // Each sent over a version: refused (412), joined, sent again over OneDrive's.
    expect(matches).toHaveLength(4)
    expect(matches.every((m) => typeof m === 'string' && m.length > 0)).toBe(true)
    expect(engine.pending()).toBe(0)
  })

  it('brakujący folder nowego dnia logów powstaje (serwer bez tworzenia folderów)', async () => {
    await s.engine.pull()
    s.drive.autoFolders = false
    const log = paths.log('2026-10-22', PHONE)
    await writeHere(log, '{"n":5}\n')
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":5}\n')
  })

  it('logi telefonu idą przed jego obecnością – także zmienione po niej i w nowym folderze dnia (obecność nie wyprzedza logu, który wskazuje, T4045)', async () => {
    await s.engine.pull()
    s.drive.autoFolders = false
    const day = '2026-10-22'
    const log = paths.log(day, PHONE)
    const pres = paths.presence(PHONE)
    // The log, then the presence naming its next line, then the log with that line (the presence's change is the older one).
    await writeHere(log, '{"n":5}\n')
    await writeHere(pres, JSON.stringify({ computer: PHONE, lastEvents: { [day]: 6 } }))
    await s.vfs.appendFile(absOf(log), '{"n":6}\n')
    await writeHere(REQ, record('telefon'))
    s.drive.log.length = 0
    // The run stops after its first file (no connection – the folder of the new day made on the way): what went up first is what OneDrive has.
    const http = s.drive.http
    let first: string | null = null
    const engine = await engineFor(s, {
      http: async (req) => {
        const path = new URL(req.url).pathname
        if (req.method === 'PUT' && (first ??= path) !== path) throw new NetworkError('brak sieci')
        return http(req)
      }
    })
    await expect(engine.push()).rejects.toBeInstanceOf(NetworkError)
    expect(s.drive.read(`${FOLDER}/${pres}`)).toBeNull()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('{"n":5}\n{"n":6}\n')
    // The next run: the rest in its order, the presence last.
    s.drive.log.length = 0
    await s.engine.push()
    const order = s.drive.log.filter((l) => l.startsWith('PUT')).map((l) => (l.includes(PHONE) ? 'presence' : l.includes('r1') ? 'record' : l))
    expect(order).toEqual(['record', 'presence'])
    expect(s.drive.read(`${FOLDER}/${pres}`)).toContain('"2026-10-22":6')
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
    expect((await s.engine.fetchDir(paths.logDir(old))).files.sort()).toEqual([paths.log(old, 'pca'), paths.log(old, 'pcb')])
    expect(local(paths.log(old, 'pcb'))).toBe('b\n')
    expect(await s.engine.fetchDir(paths.logDir('2025-01-01'))).toEqual({ files: [], failed: [] })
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

describe('telefon: zmiany folderów w jednej delcie (przegląd TEL2)', () => {
  it('przemianowany folder i jego podfolder naraz: plik pod pełną nową ścieżką (w obu kolejnościach delty)', async () => {
    s.drive.put(`${FOLDER}/a/b/x.json`, '{"x":1}')
    await s.engine.pull()
    s.drive.rename(`${FOLDER}/a`, `${FOLDER}/d`)
    s.drive.rename(`${FOLDER}/d/b`, `${FOLDER}/d/c`)
    await s.engine.pull()
    expect(mirrorFiles().filter((f) => f.endsWith('x.json'))).toEqual(['d/c/x.json'])
    s.drive.reverseDelta = true
    s.drive.rename(`${FOLDER}/d/c`, `${FOLDER}/d/e`)
    s.drive.rename(`${FOLDER}/d`, `${FOLDER}/f`)
    await s.engine.pull()
    expect(mirrorFiles().filter((f) => f.endsWith('x.json'))).toEqual(['f/e/x.json'])
    expect(local('f/e/x.json')).toBe('{"x":1}')
  })

  it('przemianowany folder i usunięty w nim plik albo podfolder naraz: znikają, bez ducha pod nową ścieżką', async () => {
    s.drive.put(`${FOLDER}/a/x.json`, '1')
    s.drive.put(`${FOLDER}/a/y.json`, '2')
    s.drive.put(`${FOLDER}/a/s/z.json`, '3')
    await s.engine.pull()
    s.drive.rename(`${FOLDER}/a`, `${FOLDER}/d`)
    s.drive.remove(`${FOLDER}/d/x.json`)
    s.drive.remove(`${FOLDER}/d/s`)
    const res = await s.engine.pull()
    expect(mirrorFiles().filter((f) => /^[ad]\//.test(f))).toEqual(['d/y.json'])
    // Removed where the mirror had them (they never moved here).
    expect(res.changed).toEqual(expect.arrayContaining(['a/x.json', 'a/s/z.json']))
  })

  it('pobieranie przerwane po nowym folderze: folder zapisany w stanie dopiero z udanym pobraniem – po restarcie jego pliki dalej przychodzą', async () => {
    await s.engine.pull()
    let offline = true
    const engine = await engineFor(s, {
      http: async (req) => {
        if (offline && req.url.includes('__download')) throw new NetworkError()
        return s.drive.http(req)
      }
    })
    s.drive.put(`${FOLDER}/notatki/2026/n1.json`, '{"n":1}')
    await expect(engine.pull()).rejects.toBeInstanceOf(NetworkError)
    offline = false
    await engine.pull()
    expect(local('notatki/2026/n1.json')).toBe('{"n":1}')
    await s.vfs.flushed()
    const again = new Vfs(s.persistence, { synced: syncedPath })
    await again.load()
    useVfs(again)
    const restarted = await engineFor({ ...s, vfs: again })
    s.drive.put(`${FOLDER}/notatki/2026/n2.json`, '{"n":2}')
    await restarted.pull()
    expect(again.get(absOf('notatki/2026/n2.json'))?.data).toBeTruthy()
  })

  it('plik zastąpiony na OneDrive nowym elementem pod tą samą ścieżką: folder widzi tylko nową treść, nigdy usunięcia', async () => {
    await s.engine.pull()
    const seen: Array<{ rels: string[]; after: string | null }> = []
    const engine = await engineFor(s, {
      apply: async (rels, write) => {
        await write()
        seen.push({ rels, after: local(REQ) })
      }
    })
    s.drive.remove(`${FOLDER}/${REQ}`)
    s.drive.put(`${FOLDER}/${REQ}`, record('nowy element'))
    await engine.pull()
    expect(local(REQ)).toBe(record('nowy element'))
    expect(seen.filter((x) => x.rels.includes(REQ)).map((x) => x.after)).toEqual([record('nowy element')])
    expect(s.vfs.get(absOf(REQ))!.meta!.id).toBe(idOf(s.drive.find(`${FOLDER}/${REQ}`)!.id))
    // Replaced again and the new one gone before its download: removed here as well.
    s.drive.remove(`${FOLDER}/${REQ}`)
    const third = s.drive.put(`${FOLDER}/${REQ}`, record('trzeci'))
    const gone = await engineFor(s, {
      http: async (req) => {
        if (req.url.includes(`__download/${third.id}`) && !third.deleted) s.drive.remove(`${FOLDER}/${REQ}`)
        return s.drive.http(req)
      }
    })
    await gone.pull()
    expect(local(REQ)).toBeNull()
  })
})

describe('telefon: pliki odrzucone przez OneDrive nie zatrzymują reszty (przegląd TEL2)', () => {
  it('wysyłanie: plik odrzucony (423, 413, 403…) zgłoszony po polsku i pominięty – następne idą, on czeka na następny raz', async () => {
    await s.engine.pull()
    const a = paths.record('request', 'r2')
    const b = paths.record('request', 'r3')
    await writeHere(a, record('a'))
    await writeHere(b, record('b'))
    s.drive.failWhen(/^PUT .*r2\.json/, 423)
    const res = await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${b}`)).toBe(record('b'))
    expect(res.sent).toBe(1)
    expect(res.failed).toEqual([expect.objectContaining({ rel: a, message: expect.stringMatching(/zablokowany/) })])
    expect(s.engine.pending()).toBe(1)
    const again = await s.engine.push()
    expect(again.failed).toEqual([])
    expect(s.drive.read(`${FOLDER}/${a}`)).toBe(record('a'))
    expect(s.engine.pending()).toBe(0)
  })

  it('wysyłanie: usunięcie odrzucone (403) też pominięte; serwer chwilowo niedostępny (503) zatrzymuje przebieg', async () => {
    await s.engine.pull()
    const day = paths.day(DAY)
    s.drive.put(`${FOLDER}/${day}`, '{}')
    await s.engine.pull()
    await s.vfs.rm(absOf(day))
    await s.vfs.writeFile(absOf(REQ), record('b'))
    s.drive.failWhen(/^DELETE /, 403)
    const res = await s.engine.push()
    expect(res.failed.map((f) => f.rel)).toEqual([day])
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('b'))
    await s.vfs.writeFile(absOf(REQ), record('c'))
    s.drive.failWhen(/^PUT /, 503, 10)
    await expect(s.engine.push()).rejects.toMatchObject({ status: 503 })
  })

  it('pobieranie: plik, którego OneDrive nie daje pobrać (403), pominięty – reszta przychodzi, on przy następnym pobraniu', async () => {
    await s.engine.pull()
    const req = s.drive.put(`${FOLDER}/${REQ}`, record('b'))
    s.drive.put(`${FOLDER}/${paths.day(DAY)}`, '{"d":1}')
    s.drive.failWhen(new RegExp(`^GET /__download/${req.id}`), 403, 2)
    const res = await s.engine.pull()
    expect(local(paths.day(DAY))).toBe('{"d":1}')
    expect(local(REQ)).toBe(record('a'))
    expect(res.failed).toEqual([expect.objectContaining({ rel: REQ, message: expect.stringMatching(/odmówił dostępu/) })])
    const again = await s.engine.pull()
    expect(again.failed).toEqual([])
    expect(local(REQ)).toBe(record('b'))
    // Nothing left to fetch again.
    s.drive.log.length = 0
    await s.engine.pull()
    expect(s.drive.log.filter((l) => l.includes('__download'))).toEqual([])
  })

  it('duży plik (ponad 4 MiB) idzie sesją wysyłania w częściach po 320 KiB × n', async () => {
    await s.engine.pull()
    const big = new Uint8Array(9 * 1024 * 1024).map((_, i) => i % 251)
    const rel = 'attachments/a3/film.mp4'
    await s.vfs.mkdir(absOf('attachments/a3'), { recursive: true })
    await s.vfs.writeFile(absOf(rel), big)
    s.drive.log.length = 0
    const res = await s.engine.push()
    expect(res.failed).toEqual([])
    expect(Buffer.from(s.drive.find(`${FOLDER}/${rel}`)!.data!).equals(big)).toBe(true)
    expect(s.drive.log.filter((l) => l.startsWith('PUT /__upload/'))).toHaveLength(3)
    expect(s.drive.log.some((l) => l.includes('film.mp4:/content'))).toBe(false)
    expect(s.engine.pending()).toBe(0)
    // Changed here and on OneDrive: the session refuses the old version too (412 → OneDrive's version wins for a non-record).
    await s.vfs.writeFile(absOf(rel), big.map((x) => x ^ 1))
    s.drive.put(`${FOLDER}/${rel}`, 'inny')
    await s.engine.push()
    expect(local(rel)).toBe('inny')
  })
})

describe('telefon: wersje i nagrobki (przegląd TEL2)', () => {
  it('własny log z niewysłanymi liniami: wersja z OneDrive (wysłanie, którego odpowiedź zginęła) daje tylko znacznik – linie zostają i idą w całości', async () => {
    await s.engine.pull()
    const log = paths.log(DAY, PHONE)
    await writeHere(log, 'a\n')
    await s.engine.push()
    await s.vfs.appendFile(absOf(log), 'b\n')
    s.drive.put(`${FOLDER}/${log}`, 'a\nb\n')
    await s.vfs.appendFile(absOf(log), 'c\n')
    const res = await s.engine.pull()
    expect(res.copies).toEqual([])
    expect(local(log)).toBe('a\nb\nc\n')
    expect(s.vfs.get(absOf(log))!.dirty).toBeGreaterThan(0)
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('a\nb\nc\n')
    expect(s.engine.pending()).toBe(0)
  })

  it('412 przy zmianie samego eTag (ta sama treść – przemianowany tam i z powrotem): bez kopii, zmiana telefonu idzie z nowym eTag', async () => {
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/requests/tmp.json`)
    s.drive.rename(`${FOLDER}/requests/tmp.json`, `${FOLDER}/${REQ}`)
    const res = await s.engine.push()
    expect(res.copies).toEqual([])
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('telefon'))
    expect(s.engine.pending()).toBe(0)
    // Another content there: still the conflict copy.
    await s.vfs.writeFile(absOf(REQ), record('telefon 2'))
    s.drive.put(`${FOLDER}/${REQ}`, record('komputer'))
    expect((await s.engine.push()).copies).toEqual(['requests/r1-IPHONE-20261021T101500.json'])
  })

  it('plik usunięty na telefonie (usunięcie jeszcze nie wysłane) nie wraca z pobraniem na żądanie', async () => {
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
    await s.engine.pull()
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(true)
    await s.vfs.rm(absOf('attachments/a1/zdjecie.jpg'))
    await s.engine.fetchFile('attachments/a1/zdjecie.jpg')
    expect((await s.engine.fetchDir('attachments/a1')).files).toEqual([])
    expect(local('attachments/a1/zdjecie.jpg')).toBeNull()
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/attachments/a1/zdjecie.jpg`)).toBeNull()
  })
})

describe('telefon: przeniesienia, zastąpienia i ponowienia w jednej delcie (przegląd TEL2, runda 2)', () => {
  const R2 = paths.record('request', 'r2')
  const R3 = paths.record('request', 'r3')
  const R4 = paths.record('request', 'r4')
  const R5 = paths.record('request', 'r5')
  const idAt = (rel: string) => s.drive.find(`${FOLDER}/${rel}`)!.id

  for (const reverse of [false, true]) {
    it(`zamiana nazw dwóch plików (A↔B): każdy z treścią i id drugiego, następna zmiana trafia na swoją ścieżkę${reverse ? ' (delta w odwrotnej kolejności)' : ''}`, async () => {
      s.drive.put(`${FOLDER}/${R2}`, record('dwa'))
      s.drive.put(`${FOLDER}/${R3}`, record('trzy'))
      await s.engine.pull()
      s.drive.reverseDelta = reverse
      s.drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/requests/tmp.json`)
      s.drive.rename(`${FOLDER}/${R3}`, `${FOLDER}/${R2}`)
      s.drive.rename(`${FOLDER}/requests/tmp.json`, `${FOLDER}/${R3}`)
      await s.engine.pull()
      expect(local(R2)).toBe(record('trzy'))
      expect(local(R3)).toBe(record('dwa'))
      expect(s.vfs.get(absOf(R2))!.meta!.id).toBe(idOf(idAt(R2)))
      expect(s.vfs.get(absOf(R3))!.meta!.id).toBe(idOf(idAt(R3)))
      s.drive.put(`${FOLDER}/${R2}`, record('trzy-b'))
      await s.engine.pull()
      expect(local(R2)).toBe(record('trzy-b'))
      expect(local(R3)).toBe(record('dwa'))
    })

    it(`łańcuch przeniesień (A→B, B→C) w jednej delcie${reverse ? ' (delta w odwrotnej kolejności)' : ''}`, async () => {
      s.drive.put(`${FOLDER}/${R2}`, record('dwa'))
      s.drive.put(`${FOLDER}/${R3}`, record('trzy'))
      await s.engine.pull()
      s.drive.reverseDelta = reverse
      s.drive.rename(`${FOLDER}/${R3}`, `${FOLDER}/${R4}`)
      s.drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/${R3}`)
      await s.engine.pull()
      expect(local(R2)).toBeNull()
      expect(local(R3)).toBe(record('dwa'))
      expect(local(R4)).toBe(record('trzy'))
      expect(s.vfs.get(absOf(R3))!.meta!.id).toBe(idOf(idAt(R3)))
      expect(s.vfs.get(absOf(R4))!.meta!.id).toBe(idOf(idAt(R4)))
    })
  }

  it('niewysłana zmiana telefonu w miejscu usuniętego pliku, na które przenosi się inny: zostaje jako kopia -IPHONE-, nadpisany element zapomniany', async () => {
    s.drive.put(`${FOLDER}/${R2}`, record('dwa'))
    await s.engine.pull()
    const oldId = idAt(REQ)
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.remove(`${FOLDER}/${REQ}`)
    s.drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/${REQ}`)
    const res = await s.engine.pull()
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    expect(res.copies).toEqual([copy])
    expect(local(REQ)).toBe(record('dwa'))
    expect(local(copy)).toBe(record('telefon'))
    expect(s.vfs.get(absOf(REQ))!.meta!.id).toBe(idOf(idAt(REQ)))
    expect(s.vfs.get(absOf(REQ))!.meta!.id).not.toBe(oldId)
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${copy}`)).toBe(record('telefon'))
    expect(s.drive.read(`${FOLDER}/${REQ}`)).toBe(record('dwa'))
  })

  it('niewysłana zmiana telefonu w miejscu usuniętego pliku, na które przenosi się inny ze zmienioną treścią: kopia -IPHONE-, potem nowa treść', async () => {
    s.drive.put(`${FOLDER}/${R2}`, record('dwa'))
    await s.engine.pull()
    await s.vfs.writeFile(absOf(REQ), record('telefon'))
    s.drive.remove(`${FOLDER}/${REQ}`)
    s.drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/${REQ}`)
    s.drive.put(`${FOLDER}/${REQ}`, record('dwa zmienione'))
    const res = await s.engine.pull()
    const copy = 'requests/r1-IPHONE-20261021T101500.json'
    expect(res.copies).toEqual([copy])
    expect(local(copy)).toBe(record('telefon'))
    expect(local(REQ)).toBe(record('dwa zmienione'))
    expect(local(R2)).toBeNull()
    expect(s.vfs.get(absOf(REQ))!.meta!.id).toBe(idOf(idAt(REQ)))
  })

  it('nowy plik telefonu (jeszcze niewysłany) w miejscu, na które komputer przemianował inny: kopia, nie utrata', async () => {
    s.drive.put(`${FOLDER}/${R2}`, record('dwa'))
    await s.engine.pull()
    await writeHere(R3, record('telefon'))
    s.drive.rename(`${FOLDER}/${R2}`, `${FOLDER}/${R3}`)
    const res = await s.engine.pull()
    const copy = 'requests/r3-IPHONE-20261021T101500.json'
    expect(res.copies).toEqual([copy])
    expect(local(R3)).toBe(record('dwa'))
    expect(local(copy)).toBe(record('telefon'))
  })

  it('własny log telefonu (niewysłany) w miejscu, na które przenosi się inny jego log: linie połączone, nic nie ginie', async () => {
    await s.engine.pull()
    const day2 = '2026-10-22'
    await writeHere(paths.log(DAY, PHONE), 'a\n')
    await s.engine.push()
    await writeHere(paths.log(day2, PHONE), 'b\n')
    s.drive.rename(`${FOLDER}/${paths.logDir(DAY)}`, `${FOLDER}/${paths.logDir(day2)}`)
    const res = await s.engine.pull()
    expect(res.copies).toEqual([])
    expect(local(paths.log(day2, PHONE))).toBe('a\nb\n')
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${paths.log(day2, PHONE)}`)).toBe('a\nb\n')
    expect(s.engine.pending()).toBe(0)
  })

  it('plik zastąpiony nowym elementem, którego pobrania odmówiono: stary zostaje do przyjścia następcy, a gdy następca znika – znika i on', async () => {
    await s.engine.pull()
    s.drive.remove(`${FOLDER}/${REQ}`)
    const next = s.drive.put(`${FOLDER}/${REQ}`, record('nowy'))
    s.drive.failWhen(new RegExp(`^GET /__download/${next.id}`), 403, 2)
    const first = await s.engine.pull()
    expect(first.failed.map((f) => f.rel)).toEqual([REQ])
    expect(local(REQ)).toBe(record('a'))
    s.drive.remove(`${FOLDER}/${REQ}`)
    const res = await s.engine.pull()
    expect(local(REQ)).toBeNull()
    expect(res.changed).toContain(REQ)
  })

  it('plik zastąpiony nowym elementem, którego pobrania odmówiono, a następca przeniesiony gdzie indziej: stary znika, następca na swojej ścieżce', async () => {
    await s.engine.pull()
    s.drive.remove(`${FOLDER}/${REQ}`)
    const next = s.drive.put(`${FOLDER}/${REQ}`, record('nowy'))
    s.drive.failWhen(new RegExp(`^GET /__download/${next.id}`), 403, 2)
    await s.engine.pull()
    s.drive.rename(`${FOLDER}/${REQ}`, `${FOLDER}/${R5}`)
    await s.engine.pull()
    expect(local(REQ)).toBeNull()
    expect(local(R5)).toBe(record('nowy'))
  })

  it('plik zastąpiony, którego następcy odmówiono, wraca z Kosza (następca usunięty): zostaje – na swojej ścieżce i przeniesiony (przegląd TEL2, runda 3)', async () => {
    for (const back of [REQ, R5]) {
      s.drive.put(`${FOLDER}/${REQ}`, record('a'))
      await s.engine.pull()
      const old = idAt(REQ)
      s.drive.remove(`${FOLDER}/${REQ}`)
      const next = s.drive.put(`${FOLDER}/${REQ}`, record('nowy'))
      s.drive.failWhen(new RegExp(`^GET /__download/${next.id}`), 403, 2)
      await s.engine.pull()
      expect(local(REQ)).toBe(record('a'))
      // The successor removed, the replaced file brought back from the recycle bin (where it was, or elsewhere).
      s.drive.remove(`${FOLDER}/${REQ}`)
      s.drive.restore(old, `${FOLDER}/${back}`)
      await s.engine.pull()
      expect(local(back)).toBe(record('a'))
      expect(s.vfs.get(absOf(back))!.meta!.id).toBe(idOf(old))
      if (back !== REQ) expect(local(REQ)).toBeNull()
      // Still the live file: a change made on the phone goes to it.
      await s.vfs.writeFile(absOf(back), record('telefon'))
      expect((await s.engine.push()).failed).toEqual([])
      expect(s.drive.read(`${FOLDER}/${back}`)).toBe(record('telefon'))
      s.drive.remove(`${FOLDER}/${back}`)
      await s.engine.pull()
    }
  })

  it('ponowienie, którego OneDrive znowu nie daje (403 na samym elemencie): zgłoszenie ze ścieżką pliku, nie z id OneDrive', async () => {
    await s.engine.pull()
    const r7 = paths.record('request', 'r7')
    const seven = s.drive.put(`${FOLDER}/${r7}`, record('siedem'))
    s.drive.failWhen(new RegExp(`^GET /__download/${seven.id}`), 403, 2)
    expect((await s.engine.pull()).failed.map((f) => f.rel)).toEqual([r7])
    s.drive.failWhen(new RegExp(`^GET /me/drive/items/${seven.id}$`), 403, 1)
    expect((await s.engine.pull()).failed.map((f) => f.rel)).toEqual([r7])
    expect((await s.engine.pull()).failed).toEqual([])
    expect(local(r7)).toBe(record('siedem'))
  })

  it('własny log z niewysłaną linią, a na OneDrive inna nowsza wersja (nie jego początek – lustro ze starszej kopii): linie połączone, nic nie ginie', async () => {
    await s.engine.pull()
    const log = paths.log(DAY, PHONE)
    await writeHere(log, 'a\n')
    await s.engine.push()
    s.drive.put(`${FOLDER}/${log}`, 'a\nb\nc\n')
    await s.vfs.appendFile(absOf(log), 'x\n')
    const res = await s.engine.pull()
    expect(res.copies).toEqual([])
    expect(local(log)).toBe('a\nb\nc\nx\n')
    expect(s.vfs.get(absOf(log))!.dirty).toBeGreaterThan(0)
    await s.engine.push()
    expect(s.drive.read(`${FOLDER}/${log}`)).toBe('a\nb\nc\nx\n')
    expect(s.engine.pending()).toBe(0)
    // Presence (.json): this phone's version stays.
    const presence = paths.presence(PHONE)
    await writeHere(presence, '{"n":1}')
    await s.engine.push()
    s.drive.put(`${FOLDER}/${presence}`, '{"stary":true}')
    await s.vfs.writeFile(absOf(presence), '{"n":2}')
    await s.engine.pull()
    expect(local(presence)).toBe('{"n":2}')
  })
})

describe('telefon: pobieranie na żądanie i sesja wysyłania (przegląd TEL2, runda 2)', () => {
  it('fetchFile na pliku usuniętym tutaj (usunięcie niewysłane): false – pliku do czytania nie ma', async () => {
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
    await s.engine.pull()
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(true)
    await s.vfs.rm(absOf('attachments/a1/zdjecie.jpg'))
    expect(await s.engine.fetchFile('attachments/a1/zdjecie.jpg')).toBe(false)
  })

  it('folder na żądanie: plik odrzucony (403) zgłoszony, zniknięty w trakcie pominięty – pobrane zapisane', async () => {
    const old = '2026-03-02'
    s.drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, 'a\n')
    const b = s.drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, 'b\n')
    const c = s.drive.put(`${FOLDER}/${paths.log(old, 'pcc')}`, 'c\n')
    await s.engine.pull()
    s.drive.failWhen(new RegExp(`^GET /__download/${b.id}`), 403, 2)
    const engine = await engineFor(s, {
      http: async (req) => {
        if (req.url.includes(`__download/${c.id}`) && !c.deleted) s.drive.remove(`${FOLDER}/${paths.log(old, 'pcc')}`)
        return s.drive.http(req)
      }
    })
    const res = await engine.fetchDir(paths.logDir(old))
    expect(res.files).toEqual([paths.log(old, 'pca')])
    expect(res.failed).toEqual([expect.objectContaining({ rel: paths.log(old, 'pcb'), message: expect.stringMatching(/odmówił dostępu/) })])
    expect(local(paths.log(old, 'pca'))).toBe('a\n')
    expect(local(paths.log(old, 'pcb'))).toBeNull()
  })

  const bigFile = async () => {
    await s.engine.pull()
    const big = new Uint8Array(9 * 1024 * 1024).map((_, i) => i % 251)
    const rel = 'attachments/a3/film.mp4'
    await s.vfs.mkdir(absOf('attachments/a3'), { recursive: true })
    await s.vfs.writeFile(absOf(rel), big)
    return { big, rel }
  }

  it('sesja wysyłania: część przyjęta, a odpowiedź zginęła (503, ponowienie dostaje 416) – wysyłanie idzie dalej od miejsca, które podaje OneDrive', async () => {
    const { big, rel } = await bigFile()
    s.drive.failAfter(/^PUT \/__upload\//, 503, 1)
    const res = await s.engine.push()
    expect(res.failed).toEqual([])
    expect(Buffer.from(s.drive.find(`${FOLDER}/${rel}`)!.data!).equals(big)).toBe(true)
    expect(s.engine.pending()).toBe(0)
  })

  it('sesja wysyłania, z której telefon rezygnuje (część odrzucona): sesja anulowana (DELETE adresu sesji)', async () => {
    const { rel } = await bigFile()
    s.drive.failWhen(/^PUT \/__upload\//, 403, 1)
    const res = await s.engine.push()
    expect(res.failed.map((f) => f.rel)).toEqual([rel])
    expect(s.drive.log.some((l) => /^DELETE \/__upload\//.test(l))).toBe(true)
    expect(s.drive.sessions.size).toBe(0)
    expect((await s.engine.push()).failed).toEqual([])
  })
})

describe('telefon: silnik zatrzymany w trakcie pobierania na żądanie (przegląd telefonu P-20, T4179)', () => {
  const old = '2026-03-02'

  /** An engine whose downloads hang till `release`, its writes into the mirror (`writing`) – till `writeGate` (when given). */
  const slowEngine = async (o: { writeGate?: Promise<void> } = {}) => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const held: string[] = []
    const writing: string[][] = []
    const engine = await engineFor(s, {
      http: async (req) => {
        if (req.url.includes('__download')) {
          held.push(req.url)
          await gate
        }
        return s.drive.http(req)
      },
      apply: async (rels, write) => {
        writing.push(rels)
        if (o.writeGate) await o.writeGate
        await write()
      }
    })
    return { engine, held, writing, release }
  }

  it('pobieranie w trakcie nic nie zapisuje do lustra po zatrzymaniu; nowe – odmowa', async () => {
    s.drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, 'a\n')
    s.drive.put(`${FOLDER}/attachments/a1/zdjecie.jpg`, 'jpeg')
    await s.engine.pull()
    const { engine, held, release } = await slowEngine()
    const fetching = engine.fetchDir(paths.logDir(old)).then(
      () => 'pobrane',
      (e: Error) => e.name
    )
    await vi.waitFor(() => expect(held).toHaveLength(1))
    await engine.endFetches()
    release()
    expect(await fetching).toBe('FetchesEndedError')
    expect(local(paths.log(old, 'pca'))).toBeNull()
    await expect(engine.fetchFile('attachments/a1/zdjecie.jpg')).rejects.toThrow('zatrzymała się')
    expect(local('attachments/a1/zdjecie.jpg')).toBeNull()
    // Its sync's own runs go on (the last run before the copy goes – T4179).
    s.drive.put(`${FOLDER}/${REQ}`, record('b'))
    await engine.pull()
    expect(local(REQ)).toBe(record('b'))
  })

  it('zatrzymanie czeka na zapis do lustra, który już trwa – potem lustro można wyczyścić', async () => {
    s.drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, 'a\n')
    await s.engine.pull()
    let letWrite!: () => void
    const writeGate = new Promise<void>((r) => (letWrite = r))
    const { engine, writing, release } = await slowEngine({ writeGate })
    release()
    const fetching = engine.fetchDir(paths.logDir(old))
    // The download came, its write into the mirror under way.
    await vi.waitFor(() => expect(writing).toEqual([[paths.log(old, 'pca')]]))
    let ended = false
    const ending = engine.endFetches().then(() => void (ended = true))
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(ended).toBe(false)
    letWrite()
    await ending
    expect((await fetching).files).toEqual([paths.log(old, 'pca')])
    expect(local(paths.log(old, 'pca'))).toBe('a\n')
  })
})
