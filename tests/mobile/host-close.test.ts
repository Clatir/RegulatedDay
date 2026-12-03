// The phone's folder closed (another folder, signed out – T4179) while a read fetches from OneDrive (przegląd telefonu P-20,
// H-3; review of TELN2, T4445, T4446): as `forgetMirror` does it – the engine's fetches ended first (`endFetches`), then `close()`,
// which never waits for a download under way (a large attachment on a slow link); the days fetched for the closed folder never
// count for the next one (`gen`), nothing of the closed folder lands in the next one's copy, and a fetch the ended engine refuses
// is said as the folder closing – never as a network's failure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { attachmentJson, extOf } from '@shared/model/attachment'
import type { PlannedNotice } from '@shared/notifyPlan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import type { Http } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, dayLogDir, type KeyValue } from '../../src/mobile/host/host'
import type { PreviewFile } from '../../src/mobile/host/preview'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const A = 'Dokumenty/Regulated Day'
const B = 'Dokumenty/Inny RD'
const OLD = addDays(DAY, -120)

let drive: FakeDrive
let vfs: Vfs
let now: number
let kv: Map<string, string>
let host: PhoneHost | null
let planned: PlannedNotice[][]
let shown: PreviewFile[]
/** Downloads wait for it while set (a slow network). */
let hold: Promise<void> | null
let held: string[]
/** The held downloads let go (also by `afterEach` – a failed assertion never leaves them hanging). */
let release: (() => void) | null

const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

function makeHost(): PhoneHost {
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: { show: async () => true, plan: async (list) => void planned.push([...list]), onTap: () => undefined, permissionState: async () => 'granted' },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3',
    showFile: (f) => void shown.push(f)
  })
  return host
}

function engineFor(folder: string, apply?: (rels: string[], write: () => Promise<void>) => Promise<void>): SyncEngine {
  const http: Http = async (req) => {
    if (hold && req.url.includes('__download')) {
      held.push(req.url)
      await hold
    }
    return drive.http(req)
  }
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  return new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(folder)!.id, now: () => now, ...(apply ? { apply } : {}) })
}

const dayJson = (d: string) => JSON.stringify({ schema: 1, date: d, wakeMin: 420, blocks: [] })
const line = (d: string, k: string) => `${JSON.stringify({ k, at: placeLogical(d, 8 * 60) })}\n`

/** The host open on folder A (its first copy made), the day's logs fetched by A's engine. */
async function openOnA(): Promise<{ h: PhoneHost; engineA: SyncEngine }> {
  const h = makeHost()
  await h.load()
  const engineA = engineFor(A, h.applyExternal)
  await engineA.init()
  await engineA.pull()
  expect(await h.open()).toBe(true)
  h.fetchDayLogs = (dir) => engineA.fetchDir(dir)
  h.fetchFile = (rel) => engineA.fetchFile(rel)
  return { h, engineA }
}

/** The downloads hang from now till the returned release. */
function slowNetwork(): () => void {
  let open!: () => void
  hold = new Promise<void>((r) => (open = r))
  release = () => {
    hold = null
    open()
  }
  return release
}

/** `stopSync` as `phone.ts` does it: the pointers gone, the engine's fetches ended (none writes into the mirror any more). */
async function stopSync(h: PhoneHost, engine: SyncEngine): Promise<void> {
  h.fetchDayLogs = null
  h.fetchFile = null
  await engine.endFetches()
}

/** `close` started (as `forgetMirror` does after `stopSync`) – with a flag set once it ended. */
async function startClose(h: PhoneHost, engine: SyncEngine): Promise<{ closing: Promise<void>; closed: () => boolean }> {
  await stopSync(h, engine)
  let done = false
  const closing = h.close().then(() => void (done = true))
  return { closing, closed: () => done }
}

/** The folder's copy cleared and folder B's first copy made; the host opened on it, the day's logs fetched by B's engine. */
async function switchToB(h: PhoneHost): Promise<string[]> {
  await vfs.flushed()
  await vfs.reset()
  hold = null
  const engineB = engineFor(B, h.applyExternal)
  await engineB.init()
  await engineB.pull()
  // Nothing of folder A in B's copy.
  expect(vfs.files().filter((f) => f.includes(`${OLD}/pca`))).toEqual([])
  expect(await h.open()).toBe(true)
  const asked: string[] = []
  h.fetchDayLogs = (dir) => {
    asked.push(dir)
    return engineB.fetchDir(dir)
  }
  return asked
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  kv = new Map()
  host = null
  planned = []
  shown = []
  hold = null
  held = []
  release = null
  drive = new FakeDrive()
  for (const f of [A, B]) {
    drive.put(`${f}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${f}/${paths.day(DAY)}`, dayJson(DAY))
    drive.put(`${f}/${paths.day(OLD)}`, dayJson(OLD))
  }
  // The old day's log: folder A – computer pca, folder B – computer pcb.
  drive.put(`${A}/${paths.log(OLD, 'pca')}`, line(OLD, 'app.start'))
  drive.put(`${B}/${paths.log(OLD, 'pcb')}`, line(OLD, 'app.start'))
  // An attachment of folder A, its file only on OneDrive.
  const a = { id: 'a1', kind: 'file' as const, name: 'foto.png', file: { fileName: 'foto.png', size: 3, ext: extOf('foto.png') }, link: null, owner: { scope: 'day' as const, date: DAY, blockId: 'w1' }, addedAt: 1, removedAt: null }
  drive.put(`${A}/attachments/a1.json`, JSON.stringify(attachmentJson(a)))
  drive.put(`${A}/attachments/a1/foto.png`, 'PNG')
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
})

afterEach(async () => {
  release?.()
  await host?.close()
})

describe('zamknięcie folderu w trakcie pobierania na żądanie (przegląd telefonu P-20)', () => {
  it('logi starego dnia pobierane przy odczycie: close() nie czeka na pobieranie – nic z folderu A w kopii B, dzień B pobiera swoje logi', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const reading = h.api.dayData(OLD).then(
      () => 'wczytany',
      (e: Error) => e.message
    )
    await vi.waitFor(() => expect(held).toHaveLength(1))
    const { closing, closed } = await startClose(h, engineA)
    // The folder closed while the day's logs still download (T4445).
    await closing
    expect(closed()).toBe(true)
    expect(planned.at(-1)).toEqual([])
    go()
    // The read of the closed folder goes no further; the bytes that came never land in the mirror.
    expect(await reading).toMatch(/nie jest jeszcze gotowy/)
    expect(vfs.get(absOf(paths.log(OLD, 'pca')))?.data).toBeFalsy()
    const asked = await switchToB(h)
    await h.api.dayData(OLD)
    expect(asked).toEqual([dayLogDir(OLD)])
    expect(vfs.get(absOf(paths.log(OLD, 'pcb')))?.data).toBeTruthy()
  })

  it('pobieranie logów dnia skończone po zamknięciu folderu: dzień nie liczy się jako pobrany dla następnego folderu (gen)', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const reading = h.api.dayData(OLD).catch(() => undefined)
    await vi.waitFor(() => expect(held).toHaveLength(1))
    const { closing } = await startClose(h, engineA)
    await closing
    go()
    await reading
    const asked = await switchToB(h)
    await h.api.dayData(OLD)
    expect(asked).toEqual([dayLogDir(OLD)])
    expect(vfs.get(absOf(paths.log(OLD, 'pcb')))?.data).toBeTruthy()
  })

  it('plik załącznika pobierany przy otwarciu (wolne łącze): close() nie czeka na niego, plik zamkniętego folderu nie pokazany ani zapisany', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const opening = h.api.openAttachment('a1').then(
      (r) => (r.ok ? 'otwarty' : r.text),
      (e: Error) => e.message
    )
    await vi.waitFor(() => expect(held).toHaveLength(1))
    const { closing, closed } = await startClose(h, engineA)
    await closing
    expect(closed()).toBe(true)
    go()
    expect(await opening).toMatch(/nie jest jeszcze gotowy/)
    expect(shown).toEqual([])
    expect(vfs.get(absOf('attachments/a1/foto.png'))?.data).toBeFalsy()
  })
})

describe('pobieranie skończone między końcem pobrań silnika a zamknięciem folderu (T4446)', () => {
  it('logi dnia: odczyt mówi „folder nie jest gotowy”, nie „połącz się z internetem”', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const reading = h.api.dayData(OLD).then(
      () => 'wczytany',
      (e: Error) => e.message
    )
    await vi.waitFor(() => expect(held).toHaveLength(1))
    await stopSync(h, engineA)
    go()
    const text = await reading
    expect(text).toMatch(/nie jest jeszcze gotowy/)
    expect(text).not.toMatch(/internetem/)
  })

  it('plik załącznika: bez odpowiedzi „połącz się z internetem” (code failed)', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const opening = h.api.openAttachment('a1').then(
      (r) => (r.ok ? 'otwarty' : `${r.code}: ${r.text}`),
      (e: Error) => e.message
    )
    await vi.waitFor(() => expect(held).toHaveLength(1))
    await stopSync(h, engineA)
    go()
    const text = await opening
    expect(text).toMatch(/nie jest jeszcze gotowy/)
    expect(text).not.toMatch(/internetem/)
  })

  it('„Pobierz” starszych dni: bez komunikatu o nieudanym pobraniu na ekranie', async () => {
    const { h, engineA } = await openOnA()
    const go = slowNetwork()
    const fetching = h.fetchOldLogs()
    await vi.waitFor(() => expect(held).toHaveLength(1))
    await stopSync(h, engineA)
    go()
    const after = await fetching
    expect(after.error).toBeNull()
    expect(h.oldLogs().error).toBeNull()
  })
})
