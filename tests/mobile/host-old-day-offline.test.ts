// P-35 (review H-2; D854): a day older than the mirror's window (98 days) read alone without a connection – from the copy when
// the phone has its logs (fetched while the day was still in the window, or by „Pobierz” earlier), no note; refused only
// without them. After a fresh start (`fetchedDirs` empty) with the sync's engine running.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient, GraphError } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { OLD_LOGS_FAILED, PhoneHost, outsideLogWindow } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let host: PhoneHost | null
/** The phone's values – the same over a start of the app again (`openHost(false)`). */
let kv: Map<string, string>
/** Downloads of files let through before the connection drops (null – no drop). */
let downloadsLeft: number | null
/** The plans given to iOS. */
let plans: unknown[]

const presence = (computer: string, at: number) =>
  JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state: 'idle', seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

/** The folder opened on the phone; `pull` false – the app started again (iOS ended it) over the same mirror and values, no pull first. */
async function openHost(pull = true): Promise<PhoneHost> {
  if (pull) await engine.pull()
  host = new PhoneHost({
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async (list) => void plans.push(list), onTap: () => undefined, permissionState: async () => 'granted' },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3'
  })
  await host.load()
  expect(await host.open()).toBe(true)
  host.fetchDayLogs = (dir) => engine.fetchDir(dir)
  return host
}

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  kv = new Map()
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', now - 3 * 3_600_000))
  vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  downloadsLeft = null
  plans = []
  const http: typeof drive.http = async (req) => {
    if (downloadsLeft != null && req.url.includes('/__download/') && downloadsLeft-- <= 0) throw new NetworkError()
    return drive.http(req)
  }
  const graph = new GraphClient({ http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
})

afterEach(async () => {
  await host?.close()
})

describe('P-35: dzień spoza okna 98 dni bez sieci', () => {
  it('logi dnia w lustrze (pobrane, gdy był w oknie): otwiera się z kopii; tydzień też', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    const logRel = paths.log(old, 'pca')
    drive.put(`${FOLDER}/${logRel}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}\n`)
    // Two days ago the day was still in the window: its log came to the mirror.
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    expect(outsideLogWindow(old, addDays(DAY, -2))).toBe(false)
    await engine.pull()
    expect(vfs.get(absOf(logRel))?.data).toBeTruthy()
    // Today: out of the window; a fresh start of the app.
    now = placeLogical(DAY, 10 * 60)
    expect(outsideLogWindow(old, DAY)).toBe(true)
    const h = await openHost()
    drive.offline = true
    await expect(h.api.weekView(old)).resolves.toBeDefined()
    await expect(h.api.dayData(old)).resolves.toBeDefined()
  })

  it('bez logów dnia w telefonie: odmowa jak dotąd („są tylko na OneDrive”)', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}\n`)
    const h = await openHost()
    drive.offline = true
    await expect(h.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
  })

  it('z siecią po powrocie: dzień przeczytany z kopii bez sieci jest pobierany od nowa (nie liczony jako pobrany)', async () => {
    const old = addDays(DAY, -99)
    const logRel = paths.log(old, 'pca')
    drive.put(`${FOLDER}/${logRel}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}\n`)
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    await engine.pull()
    now = placeLogical(DAY, 10 * 60)
    const h = await openHost()
    drive.offline = true
    await h.api.dayData(old)
    drive.offline = false
    // Another computer's log of that day arrived on OneDrive meanwhile.
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 9 * 60) })}\n`)
    await h.api.dayData(old)
    expect(vfs.get(absOf(paths.log(old, 'pcb')))?.data).toBeTruthy()
  })

  it('pobieranie przerwane w połowie (sieć zniknęła po pierwszym logu), a wcześniej logów dnia w telefonie nie było: odmowa, nie dzień z części logów', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}
`)
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 9 * 60) })}
`)
    const h = await openHost()
    downloadsLeft = 1
    await expect(h.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
    // One of the logs came before the drop – the day is still not read from it.
    expect([paths.log(old, 'pca'), paths.log(old, 'pcb')].filter((rel) => vfs.get(absOf(rel))?.data)).toHaveLength(1)
  })

  it('log odmówiony przez OneDrive (403) przy sieci – odmowa także z logami dnia w telefonie (T4088: kopia może go nie mieć)', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}
`)
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    await engine.pull()
    now = placeLogical(DAY, 10 * 60)
    const h = await openHost()
    // Another computer's log of that day on OneDrive, refused to this account.
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 9 * 60) })}
`)
    drive.failWhen(/^GET \/__download\//, 403, 5)
    await expect(h.api.dayData(old)).rejects.toThrow(/OneDrive odmówił 1 z logów dnia/)
  })
})

describe('przegląd TELN2 r2: logi dnia pobrane w części, OneDrive bez odmowy pliku (T4667–T4669)', () => {
  const log = (date: string, computer: string, minute: number) => `${JSON.stringify({ k: 'app.start', at: placeLogical(date, minute) })}\n`

  it('pobieranie przerwane w połowie, potem nowy start aplikacji bez sieci: odmowa – część logów z przerwanego pobierania nie jest „logami w telefonie”', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, log(old, 'pcb', 9 * 60))
    const first = await openHost()
    downloadsLeft = 1
    await expect(first.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
    expect([paths.log(old, 'pca'), paths.log(old, 'pcb')].filter((rel) => vfs.get(absOf(rel))?.data)).toHaveLength(1)
    // iOS ended the app; it starts again without a network.
    downloadsLeft = null
    drive.offline = true
    const again = await openHost(false)
    await expect(again.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
  })

  it('log odmówiony przez OneDrive przy pierwszym pobraniu, potem nowy start bez sieci: odmowa (dzień bez tamtego logu)', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, log(old, 'pcb', 9 * 60))
    const first = await openHost()
    // pcb's log refused (its link and the fresh one), pca's comes.
    drive.failWhen(new RegExp(`^GET /__download/${drive.find(`${FOLDER}/${paths.log(old, 'pcb')}`)!.id}`, 'i'), 403, 2)
    await expect(first.api.dayData(old)).rejects.toThrow()
    expect(vfs.get(absOf(paths.log(old, 'pca')))?.data).toBeTruthy()
    drive.offline = true
    const again = await openHost(false)
    await expect(again.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
  })

  it('„Pobierz” przerwane w połowie dnia: dzień zostaje do pobrania, a bez sieci po nowym starcie nie jest czytany z części logów', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, log(old, 'pcb', 9 * 60))
    const first = await openHost()
    expect(first.oldLogs().days).toBe(1)
    downloadsLeft = 1
    expect(await first.fetchOldLogs()).toMatchObject({ error: OLD_LOGS_FAILED })
    // The day's logs are not all here: „Pobierz” offers it still.
    expect(first.oldLogs().days).toBe(1)
    downloadsLeft = null
    drive.offline = true
    const again = await openHost(false)
    expect(again.oldLogs().days).toBe(1)
    await expect(again.api.dayData(old)).rejects.toThrow(/tylko na OneDrive/)
    // With the network back, „Pobierz” fetches it whole – read from the copy without a network afterwards.
    drive.offline = false
    expect(await again.fetchOldLogs()).toMatchObject({ days: 0, error: null })
    drive.offline = true
    const third = await openHost(false)
    await expect(third.api.dayData(old)).resolves.toBeDefined()
  })

  it('OneDrive chwilowo nie działa (503 po ponowieniach) przy sieci: dzień z logami w telefonie czytany z kopii', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    await engine.pull()
    now = placeLogical(DAY, 10 * 60)
    const h = await openHost()
    drive.failWhen(/children/, 503, 10)
    await expect(h.api.dayData(old)).resolves.toBeDefined()
  })

  it('serwer logowania Microsoft chwilowo nie działa (429) albo OneDrive nie podał adresu pliku (424): dzień z logami w telefonie czytany z kopii', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    await engine.pull()
    now = placeLogical(DAY, 10 * 60)
    const h = await openHost()
    h.fetchDayLogs = async () => {
      throw new Error('Logowanie Microsoft chwilowo nie odpowiada (błąd 429) – spróbuj ponownie za chwilę.')
    }
    await expect(h.api.dayData(old)).resolves.toBeDefined()
    const rel = paths.log(old, 'pcb')
    h.fetchDayLogs = async () => ({ files: [], failed: [{ rel, message: 'OneDrive nie podał adresu pliku.', error: new GraphError(424, 'noDownloadUrl', 'OneDrive nie podał adresu pliku.') }] })
    await expect(h.api.dayData(old)).resolves.toBeDefined()
  })

  it('log odmówiony przez OneDrive (403) przy sieci: komunikat mówi o odmowie, nie o braku internetu', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, log(old, 'pca', 8 * 60))
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    await engine.pull()
    now = placeLogical(DAY, 10 * 60)
    const h = await openHost()
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, log(old, 'pcb', 9 * 60))
    drive.failWhen(/^GET \/__download\//, 403, 5)
    const read = h.api.dayData(old)
    await expect(read).rejects.toThrow(`OneDrive odmówił 1 z logów dnia ${old} – spróbuj ponownie później.`)
    await expect(h.api.dayData(old)).rejects.not.toThrow(/połącz się z internetem/)
  })
})

describe('przegląd TELN2 r3: znaki dni idą tylko z kopią (T4730)', () => {
  it('zamknięcie folderu zostawia znaki dni (kopia może zostać – porzucenie nieudane); usuwa je dopiero wyczyszczenie kopii (`forgetCopy`), które opróżnia też plan iOS', async () => {
    const old = addDays(DAY, -120)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    drive.put(`${FOLDER}/${paths.log(old, 'pca')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}\n`)
    drive.put(`${FOLDER}/${paths.log(old, 'pcb')}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 9 * 60) })}\n`)
    const h = await openHost()
    downloadsLeft = 1
    expect(await h.fetchOldLogs()).toMatchObject({ error: OLD_LOGS_FAILED })
    const partial = kv.get('rd.phone.partialLogs')
    expect(JSON.parse(partial!)).toEqual([old])
    kv.set('rd.phone.noLogs', JSON.stringify([addDays(DAY, -200)]))
    await h.close()
    expect(kv.get('rd.phone.partialLogs')).toBe(partial)
    expect(kv.has('rd.phone.noLogs')).toBe(true)
    plans = []
    await h.forgetCopy()
    expect(kv.has('rd.phone.partialLogs')).toBe(false)
    expect(kv.has('rd.phone.noLogs')).toBe(false)
    expect(plans).toEqual([[]])
  })
})
