// P-18 (przegląd telefonu – FV-4, V-4, FS-7): sprzątanie załączników 30 dni po usunięciu (D410, T806) robi tylko komputer.
// Telefon prowadzący (D805) nie zna pliku pobieranego na żądanie (T4063) – usunięcie folderu w lustrze „udawało się”, rekord
// znikał z OneDrive, a plik `attachments/<id>/…` zostawał na zawsze (komputer folderu bez rekordu nie sprząta). Teraz rekord i
// plik zostają oba, aż poprowadzi komputer.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { ATTACHMENT_KEEP_MS, attachmentJson, extOf } from '@shared/model/attachment'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, type KeyValue } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const DAY_MS = 24 * 3_600_000
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null

const store = (): KeyValue => {
  const kv = new Map<string, string>()
  return { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) }
}
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })
const presence = (computer: string, at: number) =>
  JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

/** An attachment removed `removedAgoMs` ago: its record and its file, only on OneDrive (a computer put them there). */
function removedAttachment(id: string, fileName: string, removedAgoMs: number): void {
  const a = { id, kind: 'file' as const, name: fileName, file: { fileName, size: 4, ext: extOf(fileName) }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'w1' }, addedAt: 1, removedAt: now - removedAgoMs }
  drive.put(`${FOLDER}/attachments/${id}.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${FOLDER}/attachments/${id}/${fileName}`, 'SKAN')
}

async function openHost(): Promise<PhoneHost> {
  await engine.pull()
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: { show: async () => true, permissionState: async () => 'granted', plan: async () => undefined, onTap: () => undefined },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => PHONE
  })
  await host.load()
  expect(await host.open()).toBe(true)
  host.fetchFile = (rel) => engine.fetchFile(rel)
  return host
}

/** The phone on the foreground for `minutes` minutes, a check each minute (it leads – no computer present, D805), then sent. */
async function leadFor(h: PhoneHost, minutes: number): Promise<boolean> {
  let led = false
  for (let i = 0; i < minutes; i++) {
    h.toForeground()
    await h.check()
    if (h.folder()!.leader.leader === PHONE) led = true
    now += 60_000
  }
  await vfs.flushed()
  await engine.push()
  return led
}

const onDrive = (rel: string) => drive.read(`${FOLDER}/${rel}`) != null

beforeEach(async () => {
  now = placeLogical(DAY, 13 * 60)
  host = null
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/${paths.day(DAY)}`, JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 'w1', categoryId: 'inne', startMin: 660, durationMin: 60, fixed: false, origin: 'user' }] }))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

afterEach(async () => {
  await host?.close()
})

describe('P-18: telefon prowadzący nie sprząta załączników (D410, T806 – tylko komputer)', () => {
  it('FV-4: plik nigdy nie pobrany – rekord i plik zostają oba na OneDrive', async () => {
    removedAttachment('a1', 'skan.pdf', 31 * DAY_MS)
    const h = await openHost()
    expect(vfs.files().some((f) => f.startsWith('/rd/attachments/a1/'))).toBe(false)
    expect(await leadFor(h, 12)).toBe(true)
    expect({ record: onDrive('attachments/a1.json'), file: onDrive('attachments/a1/skan.pdf') }).toEqual({ record: true, file: true })
  })

  it('FV-4: plik raz podejrzany na telefonie – ani rekord nie znika, ani folder nie zostaje pusty', async () => {
    removedAttachment('a2', 'foto.png', 31 * DAY_MS)
    const h = await openHost()
    expect(await engine.fetchFile('attachments/a2/foto.png')).toBe(true)
    expect(await leadFor(h, 12)).toBe(true)
    const folder = drive.find(`${FOLDER}/attachments/a2`)
    expect({ record: onDrive('attachments/a2.json'), folder: folder != null && !folder.deleted, file: onDrive('attachments/a2/foto.png') }).toEqual({ record: true, folder: true, file: true })
  })

  it('V-4: komputer obecny 3 h temu (nie prowadzi) – telefon prowadzi, rekord i plik usunięty 31 dni temu zostają', async () => {
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', now - 3 * 3_600_000))
    removedAttachment('a1', 'zdjecie.jpg', ATTACHMENT_KEEP_MS + DAY_MS)
    const h = await openHost()
    expect(vfs.get('/rd/attachments/a1/zdjecie.jpg')).toBeUndefined()
    expect(await leadFor(h, 16)).toBe(true)
    expect({ record: onDrive('attachments/a1.json'), file: onDrive('attachments/a1/zdjecie.jpg') }).toEqual({ record: true, file: true })
  })

  it('FS-7: na OneDrive nie zostaje plik załącznika bez rekordu (usunięty 40 dni temu)', async () => {
    removedAttachment('zz7', 'umowa.pdf', 40 * DAY_MS)
    const h = await openHost()
    expect(vfs.get('/rd/attachments/zz7.json')).toBeTruthy()
    expect(await leadFor(h, 10)).toBe(true)
    const record = onDrive('attachments/zz7.json')
    const file = onDrive('attachments/zz7/umowa.pdf')
    expect(!record && file, 'na OneDrive został plik attachments/zz7/umowa.pdf bez rekordu attachments/zz7.json').toBe(false)
    expect(record).toBe(true)
  })
})
