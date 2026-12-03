// P-19 (przegląd telefonu – FV-6, D844): załączniki i logi dni starszych niż 98 dni, nieotwierane na telefonie od 30 dni,
// znikają z lustra (nie z OneDrive – bez nagrobka) i pobierają się ponownie przy otwarciu, gdy jest sieć. Start nie wczytuje
// już ich bajtów. Logi dnia idą razem (cały folder dnia), zmiana niewysłana zostaje.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { attachmentJson, extOf } from '@shared/model/attachment'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { GraphClient } from '../../src/mobile/sync/graph'
import { KEEP_UNOPENED_MS, MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Regulated Day'
const MB = 1024 * 1024
const DAY_MS = 24 * 3_600_000

let drive: FakeDrive
let persistence: MemoryPersistence
let vfs: Vfs
let engine: SyncEngine
let now = placeLogical(DAY, 10 * 60 + 15)
let host: PhoneHost | null

async function makeEngine(apply?: (rels: string[], write: () => Promise<void>) => Promise<void>): Promise<SyncEngine> {
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  const e = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now, ...(apply ? { apply } : {}) })
  await e.init()
  return e
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60 + 15)
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, '{"schema":1,"settings":[]}')
  drive.put(`${FOLDER}/${paths.log(DAY, 'pca')}`, '{"id":"pca-0"}\n')
  persistence = new MemoryPersistence()
  vfs = new Vfs(persistence, { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  engine = await makeEngine()
})

afterEach(async () => {
  await host?.close()
})

const has = (rel: string) => !!vfs.get(absOf(rel))?.data

describe('FV-6 / D844: pliki pobrane na żądanie znikają z telefonu po 30 dniach bez otwarcia', () => {
  it('załącznik i log sprzed okna, raz pobrane i nieotwierane 250 dni – znikają z lustra, na OneDrive zostają', async () => {
    const att = 'attachments/a1/slajdy.pdf'
    drive.put(`${FOLDER}/${att}`, new Uint8Array(2 * MB).fill(7))
    const old = '2026-05-01'
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, '{"id":"old"}\n')
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, '{"id":"old-b"}\n')
    await engine.pull()
    expect(await engine.fetchFile(att)).toBe(true)
    expect((await engine.fetchDir(paths.logDir(old))).files.sort()).toEqual([paths.log(old, 'pca'), paths.log(old, 'pcb')])

    now = placeLogical('2027-06-28', 10 * 60)
    const r = await engine.pull()
    expect(has(att)).toBe(false)
    expect(has(paths.log(old, 'pca'))).toBe(false)
    expect(has(paths.log(old, 'pcb'))).toBe(false)
    expect(r.changed).toEqual(expect.arrayContaining([att, paths.log(old, 'pca'), paths.log(old, 'pcb')]))
    // Never from OneDrive: no tombstone, nothing to send.
    expect(vfs.dirtyEntries()).toEqual([])
    await engine.push()
    expect(drive.read(`${FOLDER}/${att}`)).not.toBeNull()
    expect(drive.read(`${FOLDER}/${paths.log(old, 'pca')}`)).not.toBeNull()
    // The next pulls leave them on OneDrive (never fetched again by themselves) – opened again, fetched again.
    drive.put(`${FOLDER}/${att}`, new Uint8Array(10).fill(8))
    await engine.pull()
    expect(has(att)).toBe(false)
    expect(await engine.fetchFile(att)).toBe(true)
    expect(vfs.get(absOf(att))!.data!.length).toBe(10)
  })

  it('20 podejrzanych załączników: po 250 dniach start (load) nie czyta ich bajtów', async () => {
    await engine.pull()
    for (let i = 0; i < 20; i++) {
      const rel = `attachments/a${i}/skan.pdf`
      drive.put(`${FOLDER}/${rel}`, new Uint8Array(MB).fill(i))
      expect(await engine.fetchFile(rel)).toBe(true)
    }
    now = placeLogical('2027-06-28', 10 * 60)
    await engine.pull()
    await vfs.flushed()
    let loaded: StoredEntry[] = []
    const spy = new (class extends MemoryPersistence {
      override async load() {
        loaded = await persistence.load()
        return loaded
      }
    })()
    await new Vfs(spy).load()
    const bytes = loaded.filter((e) => e.path.startsWith(`${MIRROR}/attachments/`)).reduce((n, e) => n + (e.data?.length ?? 0), 0)
    expect(bytes).toBeLessThan(5 * MB)
  })

  it('otwarty w ciągu 30 dni zostaje; log z niewysłaną zmianą zostaje; log, który dopiero wyszedł z okna – liczony od pierwszego przeglądu', async () => {
    const att = 'attachments/a1/foto.png'
    drive.put(`${FOLDER}/${att}`, 'PNG')
    await engine.pull()
    expect(await engine.fetchFile(att)).toBe(true)
    // The phone's own log of an old day, changed here and not sent.
    const own = paths.log('2026-05-02', 'iphone-a1b2c3')
    vfs.mkdirSync(`${MIRROR}/${paths.logDir('2026-05-02')}`, { recursive: true })
    await vfs.writeFileSync(absOf(own), '{"id":"x"}\n')
    now += 20 * DAY_MS
    engine.touch([att])
    now += 20 * DAY_MS
    await engine.pull()
    expect(has(att)).toBe(true)
    expect(has(own)).toBe(true)
    // DAY's log left the window (98 days) – kept for 30 days from the first look, then gone.
    now = placeLogical(DAY, 10 * 60) + 100 * DAY_MS
    await engine.pull()
    expect(has(paths.log(DAY, 'pca'))).toBe(true)
    now += KEEP_UNOPENED_MS + DAY_MS
    await engine.pull()
    expect(has(paths.log(DAY, 'pca'))).toBe(false)
    expect(has(own)).toBe(true)
    expect(has(att)).toBe(false)
  })
})

describe('D844: telefon – plik, który zniknął, pobiera się przy otwarciu (gdy jest sieć)', () => {
  const kvStore = (): KeyValue => {
    const kv = new Map<string, string>()
    return { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
  }
  const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

  it('załącznik: po zniknięciu – bez sieci komunikat, z siecią pobrany i pokazany; dzień sprzed okna – logi pobrane od nowa', async () => {
    const a = { id: 'a1', kind: 'file' as const, name: 'foto.png', file: { fileName: 'foto.png', size: 3, ext: extOf('foto.png') }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'w1' }, addedAt: 1, removedAt: null }
    drive.put(`${FOLDER}/attachments/a1.json`, JSON.stringify(attachmentJson(a)))
    drive.put(`${FOLDER}/attachments/a1/foto.png`, 'PNG')
    const old = '2026-05-01'
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, '{"id":"old"}\n')
    let h: PhoneHost | null = null
    engine = await makeEngine((rels, write) => (h ? h.applyExternal(rels, write) : write()))
    await engine.pull()
    const shown: string[] = []
    let offline = false
    h = host = new PhoneHost({
      version: '1.48.0',
      kv: kvStore(),
      notifications: { show: async () => true, permissionState: async () => 'granted', plan: async () => undefined, onTap: () => undefined },
      openUrl: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => 'iphone-a1b2c3',
      showFile: (f) => void shown.push(f.name)
    })
    if (!h) throw new Error('no host')
    await h.load()
    expect(await h.open()).toBe(true)
    h.fetchFile = (rel) => (offline ? Promise.reject(new Error('offline')) : engine.fetchFile(rel))
    h.fetchDayLogs = (dir) => engine.fetchDir(dir)
    h.touchFiles = (rels) => engine.touch(rels)
    expect((await h.api.openAttachment('a1')).ok).toBe(true)
    await h.api.dayData(old)
    expect(has(paths.log(old, 'pca'))).toBe(true)

    now += 40 * DAY_MS
    await engine.pull()
    expect(has('attachments/a1/foto.png')).toBe(false)
    expect(has(paths.log(old, 'pca'))).toBe(false)
    // The day counted again among those whose logs are not here (the line „Pobierz”, T4190).
    expect(h.oldLogs().days).toBe(1)
    offline = true
    const refused = await h.api.openAttachment('a1')
    expect(refused).toMatchObject({ ok: false, code: 'failed' })
    offline = false
    expect((await h.api.openAttachment('a1')).ok).toBe(true)
    expect(shown).toEqual(['foto.png', 'foto.png'])
    // The day older than the window read again: its logs fetched again (the host forgot it had them).
    await h.api.dayData(old)
    expect(has(paths.log(old, 'pca'))).toBe(true)
  })
})
