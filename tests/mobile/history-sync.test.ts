// P-17 (przegląd telefonu – FS-5, V-3, FV-5; D837): historia rekordów wspólna dla telefonu i komputerów. Telefon wysyła swoje
// migawki na OneDrive, zna nazwy wersji z listy zmian (bez treści), treść wersji rekordu pobiera na żądanie; bez sieci łączenie
// kopii konfliktowej rekordu, którego pliku nie ma, czeka. Kopia rekordu usuniętego celowo na komputerze nie przywraca go przez
// telefon (A3-11), „Przywróć z moją zmianą” odtwarza rekord z ostatniej wersji historii, a nie z samych pól edycji.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { eventLine } from '@shared/data/logText'
import { paths } from '@shared/data/paths'
import type { AnyEvent } from '@shared/model/events'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { nodeFs } from '../../src/main/data/fsio'
import { HISTORY_AWAY, NO_REMOTE_HISTORY, PHONE_COPY_LATER, type HistoryRemote } from '../../src/main/data/history'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const PHONE = 'iphone-abc123'
const STATE = '/state/rd'
const REQ = paths.record('request', 'r1')
const COPY = 'requests/r1-DESKTOP-ABC.json'
const FULL = { schema: 1, id: 'r1', title: 'Zakupy', state: 'open', note: 'a', updatedAt: 1, updatedBy: 'pca' }

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let state: MemorySyncPersistence
let now: number
let host: PhoneHost | null

const pcEvent = (n: number, at: number): AnyEvent => ({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: 1, day: DAY, dom: 'meta', k: 'observe.alive', at }) as unknown as AnyEvent
const pcPresence = (at: number) => JSON.stringify({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.47.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: 'pca', settled: true, lastEvents: {}, writtenAt: at })
const snapshot = (reason: string, record: unknown, at: number) => JSON.stringify({ savedAt: at, savedBy: 'pca', reason, record }, null, 2)

/** What the phone's host gives its folder's history (`phone.ts` – the sync engine's names and fetch). */
const remoteOf = (e: SyncEngine): HistoryRemote => ({ names: (k, i) => e.historyNames(k, i), all: () => e.historyRecords(), fetch: (k, i) => e.fetchHistory(k, i), known: () => e.historyKnown() })

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  drive = new FakeDrive()
  const at = placeLogical(DAY, 9 * 60)
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, pcPresence(at - 3 * 3_600_000))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [] }))
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, eventLine(pcEvent(0, at)))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  state = new MemorySyncPersistence()
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state, rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

afterEach(async () => {
  await host?.close()
})

async function open(remote: HistoryRemote | null = remoteOf(engine)): Promise<DataFolder> {
  const f = await DataFolder.open({
    fs: nodeFs,
    dataDir: MIRROR,
    stateDir: STATE,
    computer: PHONE,
    device: 'phone',
    computerName: 'iPhone',
    appVersion: '1.48.0',
    clock: { wall: () => now, mono: () => now },
    holidays: marketDay,
    oneDriveRunning: () => true
  })
  if (remote) f.history.remote = remote
  return f
}

const onDrive = (rel: string) => drive.read(`${FOLDER}/${rel}`)

describe('FS-5 / FV-5: kopia konfliktowa rekordu usuniętego celowo na komputerze (A3-11, D837)', () => {
  it('kopia z pytaniem, komputer usuwa rekord: telefon go nie przywraca – kopia idzie do historii (na OneDrive)', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
    drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ schema: 1, id: 'r1', note: 'b' }))
    await engine.pull()
    const folder = await open()
    await folder.check()
    expect(folder.copyConflicts.get(COPY)?.conflicts.map((c) => c.path)).toEqual([['note']])
    // The computer removes the record (its version in the shared history – `delete`); its next joining of copies has not run yet.
    drive.put(`${FOLDER}/.history/request/r1/20261021T080500000Z_delete_ab.json`, snapshot('delete', { schema: 1, id: 'r1', note: 'a' }, now))
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    // Known by name, not fetched (the history is on demand).
    expect(engine.historyNames('request', 'r1')).toEqual(['20261021T080500000Z_delete_ab.json'])
    expect(vfs.get(absOf('.history/request/r1/20261021T080500000Z_delete_ab.json'))).toBeFalsy()
    now += 61_000
    await folder.check()
    await folder.close()
    await engine.push()
    expect(onDrive(REQ)).toBeNull()
    expect(onDrive(COPY)).toBeNull()
    const snaps = drive.files(FOLDER).filter((p) => p.startsWith('.history/request/r1/'))
    expect(snaps.some((p) => p.includes('_conflict_'))).toBe(true)
  })

  it('bez sieci kopia rekordu, którego pliku nie ma, czeka (nie łączy się, rekord nie wraca); z siecią – do historii', async () => {
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, now - 3_600_000))
    drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ ...FULL, note: 'z drugiego komputera' }))
    await engine.pull()
    const folder = await open()
    drive.offline = true
    await folder.check()
    expect(vfs.get(absOf(COPY))?.data).toBeTruthy()
    expect(vfs.get(absOf(REQ))).toBeFalsy()
    drive.offline = false
    now += 61_000
    await folder.check()
    expect(vfs.get(absOf(COPY))?.data ?? null).toBeNull()
    expect(vfs.get(absOf(REQ))).toBeFalsy()
    await folder.close()
  })

  it('telefon bez działającej synchronizacji (historia OneDrive nieznana): kopia czeka', async () => {
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, now - 3_600_000))
    drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ ...FULL, note: 'z drugiego komputera' }))
    await engine.pull()
    const folder = await open(null)
    await folder.check()
    await folder.close()
    await engine.push()
    expect(onDrive(REQ)).toBeNull()
    expect(onDrive(COPY)).not.toBeNull()
  })
})

describe('FS-5: migawki telefonu na OneDrive (D837)', () => {
  it('rekord usunięty na telefonie: migawka usunięcia trafia na OneDrive (komputer widzi ją w „Ostatnio usunięte”)', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
    await engine.pull()
    const folder = await open()
    const [out] = await folder.edit([{ rel: REQ, edits: [], remove: true }])
    expect(out!.status).toBe('applied')
    await folder.close()
    await engine.push()
    expect(onDrive(REQ)).toBeNull()
    const snaps = drive.files(FOLDER).filter((p) => p.startsWith('.history/request/r1/'))
    expect(snaps.some((p) => p.includes('_delete_'))).toBe(true)
  })

  it('„Ostatnio usunięte” i Historia na telefonie: rekord usunięty na komputerze widać (nazwy z listy zmian, treść pobrana)', async () => {
    drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`, snapshot('edit', FULL, now - 2 * 3_600_000))
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, now - 3_600_000))
    await engine.pull()
    const folder = await open()
    expect((await folder.history.records()).map((r) => [r.kind, r.id, r.versions])).toEqual([['request', 'r1', 2]])
    const removed = await folder.removedItems()
    expect(removed.complete).toBe(true)
    expect(removed.items.map((i) => [i.kind, i.id, (i.value as { title?: string }).title])).toEqual([['request', 'r1', 'Zakupy']])
    // Offline the versions there already are read; a new one on OneDrive (listed, not fetched) – the list is not whole.
    drive.put(`${FOLDER}/.history/request/r1/20261021T075000000Z_restore_ef56.json`, snapshot('restore', FULL, now - 600_000))
    await engine.pull()
    drive.offline = true
    expect((await folder.removedItems()).complete).toBe(false)
    await folder.close()
  })

  it('wersja usunięta na OneDrive (przycięcie na komputerze) znika z listy nazw; pełna lista folderu też ją usuwa', async () => {
    drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`, snapshot('edit', FULL, now - 2 * 3_600_000))
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_edit_cd34.json`, snapshot('edit', FULL, now - 3_600_000))
    await engine.pull()
    expect(engine.historyNames('request', 'r1')).toHaveLength(2)
    drive.remove(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`)
    await engine.pull()
    expect(engine.historyNames('request', 'r1')).toEqual(['20261021T070000000Z_edit_cd34.json'])
    // Kept between starts (with the folders).
    const again = new SyncEngine({ vfs, graph: new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined }), state, rootId: drive.find(FOLDER)!.id, now: () => now })
    await again.init()
    expect(again.historyRecords()).toEqual([{ kind: 'request', id: 'r1', names: ['20261021T070000000Z_edit_cd34.json'] }])
  })
})

describe('przegląd TELN1 gr. 3 (xhigh): historia nieznana, odpowiedź na kopię, decyzja w turze kolejki', () => {
  const versionsCleared = () => {
    for (const k of [...state.kv.keys()]) if (k.startsWith('history')) state.kv.delete(k)
  }

  it('T4711: lista wersji jeszcze nieznana (starsze lustro, synchronizacja nie ruszyła): historia nie jest „bez wersji” – pobierana, bez sieci niepełna', async () => {
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, now - 3_600_000))
    await engine.pull()
    // An earlier version of the app listed no versions of records: its state without them.
    versionsCleared()
    const old = new SyncEngine({ vfs, graph: new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined }), state, rootId: drive.find(FOLDER)!.id, now: () => now })
    await old.init()
    const folder = await open(remoteOf(old))
    drive.offline = true
    expect(await folder.history.fetched('request', 'r1')).toBe(false)
    expect((await folder.removedItems()).complete).toBe(false)
    // The phone's folder before its sync runs (nothing known there): the same.
    folder.history.remote = NO_REMOTE_HISTORY
    expect(await folder.history.fetched('request', 'r1')).toBe(false)
    folder.history.remote = remoteOf(old)
    drive.offline = false
    expect(await folder.history.fetched('request', 'r1')).toBe(true)
    expect((await folder.history.list('request', 'r1')).map((v) => v.reason)).toEqual(['delete'])
    await folder.close()
  })

  it('T4713: odpowiedź na pytanie o kopię, gdy pliku rekordu już nie ma – telefon najpierw pobiera historię (usunięty na komputerze – nie wraca); bez sieci – HISTORY_AWAY', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
    drive.put(`${FOLDER}/${COPY}`, JSON.stringify({ schema: 1, id: 'r1', note: 'b' }))
    await engine.pull()
    const folder = await open()
    await folder.check()
    expect(folder.copyConflicts.get(COPY)?.conflicts.map((c) => c.path)).toEqual([['note']])
    // The computer removes the record: its file goes first, the version of the removal reaches OneDrive after this phone's pull.
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    drive.put(`${FOLDER}/.history/request/r1/20261021T080500000Z_delete_ab.json`, snapshot('delete', { schema: 1, id: 'r1', note: 'a' }, now))
    drive.offline = true
    await expect(folder.resolveCopy(COPY, 'theirs')).rejects.toThrow(HISTORY_AWAY)
    expect(folder.copyConflicts.has(COPY)).toBe(true)
    drive.offline = false
    await folder.resolveCopy(COPY, 'theirs')
    expect(vfs.get(absOf(REQ))?.data ?? null).toBeNull()
    expect(vfs.get(absOf(COPY))?.data ?? null).toBeNull()
    expect(folder.copyConflicts.has(COPY)).toBe(false)
    await folder.close()
  })

  it('T4715: plik rekordu znika z lustra między sprawdzeniem a łączeniem – decyzja w turze kolejki: własna kopia telefonu czeka (nie idzie do historii)', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
    await engine.pull()
    const own = 'requests/r1-IPHONE-20261021T095900.json'
    await nodeFs.writeAtomic(`${MIRROR}/${own}`, JSON.stringify({ schema: 1, id: 'r1', note: 'z telefonu' }))
    const folder = await open()
    // The sync's removal of the record (a computer moved it out) lands right after the folder looked at the file – in the queue's
    // next turn, as `applyExternal` lays it.
    let armed = false
    const list = folder.records.conflictCopies.bind(folder.records)
    folder.records.conflictCopies = async (dir) => {
      if (dir === 'requests') armed = true
      return list(dir)
    }
    const read = folder.records.read.bind(folder.records)
    folder.records.read = async (rel) => {
      const r = await read(rel)
      if (armed && rel === REQ && r.status === 'ok') {
        armed = false
        void folder.queue.exclusive(() => vfs.applyRemote(absOf(REQ), null, null))
      }
      return r
    }
    await folder.check()
    await folder.queue.exclusive(async () => undefined)
    expect(vfs.get(absOf(REQ))?.data ?? null).toBeNull()
    expect(vfs.get(absOf(own))?.data).toBeTruthy()
    expect(vfs.files().some((p) => p.includes('/.history/request/r1/') && p.includes('_conflict_'))).toBe(false)
    await folder.close()
  })
})

describe('przegląd TELN1 gr. 3, runda 3: odpowiedź na własną kopię telefonu', () => {
  it('T4750: pytanie o własną kopię -IPHONE- rekordu, którego plik potem zniknął z lustra – odpowiedź mówi, że zmianę zachowa komputer; pytanie znika i nie wraca', async () => {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify({ schema: 1, id: 'r1', note: 'a' }))
    await engine.pull()
    const own = 'requests/r1-IPHONE-20261021T095900.json'
    await nodeFs.writeAtomic(`${MIRROR}/${own}`, JSON.stringify({ schema: 1, id: 'r1', note: 'z telefonu' }))
    const folder = await open()
    await folder.check()
    expect(folder.copyConflicts.get(own)?.conflicts.map((c) => c.path)).toEqual([['note']])
    // A computer moved the record out of the data folder: gone from the mirror with the next pull.
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    expect(await folder.resolveCopy(own, 'theirs')).toBe(PHONE_COPY_LATER)
    expect(folder.copyConflicts.has(own)).toBe(false)
    // The copy stays for a computer to keep in the record's history (D889).
    expect(vfs.get(absOf(own))?.data).toBeTruthy()
    now += 61_000
    await folder.check()
    expect(folder.copyConflicts.has(own)).toBe(false)
    await folder.close()
  })
})

describe('V-3 (B): „Przywróć z moją zmianą” przy rekordzie usuniętym gdzie indziej (D837)', () => {
  const kvStore = (): KeyValue => {
    const kv = new Map<string, string>()
    return { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
  }

  async function removedElsewhere(): Promise<string> {
    drive.put(`${FOLDER}/${REQ}`, JSON.stringify(FULL))
    drive.put(`${FOLDER}/.history/request/r1/20261021T060000000Z_edit_ab12.json`, snapshot('edit', FULL, now - 2 * 3_600_000))
    drive.put(`${FOLDER}/.history/request/r1/20261021T070000000Z_delete_cd34.json`, snapshot('delete', FULL, now - 3_600_000))
    await engine.pull()
    const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
    host = new PhoneHost({
      version: '1.48.0',
      kv: kvStore(),
      notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted' },
      openUrl: async () => undefined,
      copyText: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => 'iphone-a1b2c3'
    })
    await host.load()
    expect(await host.open()).toBe(true)
    host.historySource = remoteOf(engine)
    // The computer removed r1 (gone from OneDrive and the mirror) before the phone's edit reached its file.
    drive.remove(`${FOLDER}/${REQ}`)
    await engine.pull()
    expect(vfs.get(absOf(REQ))).toBeFalsy()
    const [out] = await host.api.edit([{ rel: REQ, edits: [{ path: ['note'], base: 'a', value: 'z telefonu' }] }])
    expect(out!.status).toBe('removedElsewhere')
    return host.folder()!.queue.questions()[0]!.edit.id
  }

  it('z siecią: rekord z ostatniej wersji historii (pobranej z OneDrive), moja zmiana na nim', async () => {
    const id = await removedElsewhere()
    await host!.api.resolve(id, 'mine')
    await engine.push()
    const text = onDrive(REQ)
    expect(text).not.toBeNull()
    expect(JSON.parse(text!)).toMatchObject({ schema: 1, id: 'r1', title: 'Zakupy', state: 'open', note: 'z telefonu' })
  })

  it('synchronizacja skończona w trakcie (inny folder, wylogowanie – P-20): folder nie jest gotowy – nie „połącz się z siecią” (przegląd scalenia TELN1, T4805)', async () => {
    const id = await removedElsewhere()
    await engine.endFetches()
    await expect(host!.api.resolve(id, 'mine')).rejects.toThrow(/nie jest jeszcze gotowy/)
    expect(host!.folder()!.queue.questions().map((q) => q.edit.id)).toEqual([id])
    // „Historia” of the record says the same – never „połącz się z siecią”.
    await expect(host!.api.historyVersions('request', 'r1')).rejects.toThrow(/nie jest jeszcze gotowy/)
  })

  it('bez sieci: pytanie zostaje z komunikatem (nigdy rekord z samych pól edycji)', async () => {
    const id = await removedElsewhere()
    drive.offline = true
    await expect(host!.api.resolve(id, 'mine')).rejects.toThrow(HISTORY_AWAY)
    expect(host!.folder()!.queue.questions().map((q) => q.edit.id)).toEqual([id])
    expect(vfs.get(absOf(REQ))).toBeFalsy()
  })
})
