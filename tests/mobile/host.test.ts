// adapted from FI tests/mobile/host.test.ts @ adfd8dd
// The phone's `window.rd` (TEL3, T4160–T4166): the data hub of the computers over the mirror of OneDrive, opened as the phone –
// the window's data calls go through the shared `dataApi`, what only a computer does answers neutrally, the phone keeps its
// presence „used” on the foreground and idle in the background (T4011), fetches the logs of old days before reading them
// (T4063), plans the notices of the next week for iOS (D806) and warns of versions (D810, D815).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { PlannedNotice } from '@shared/notifyPlan'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { MIRROR, SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PC_ONLY, PhoneHost, USE_EVERY_MS, dayLogDir, outsideLogWindow, type KeyValue, type PhoneNotice } from '../../src/mobile/host/host'
import type { AnyEvent } from '@shared/model/events'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const dec = new TextDecoder()

let drive: FakeDrive
let vfs: Vfs
let engine: SyncEngine
let now: number
let kv: Map<string, string>
let shown: PhoneNotice[]
let planned: PlannedNotice[][]
let host: PhoneHost | null
/** iOS allows the app's notifications. */
let allowed: boolean
/** Showings of a notification that fail (an error of iOS). */
let failShow: number
let logged: string[]

const store = (): KeyValue => ({ get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) })

const presence = (computer: string, appVersion: string, state: string, at: number) =>
  JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion, rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

/** The folder's service with this test's clock; the checks only when the test asks (`tick`). */
const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

function makeHost(startWith: (o: ServiceOptions) => Promise<DataService> = start): PhoneHost {
  host = new PhoneHost({
    version: '1.48.0',
    kv: store(),
    notifications: {
      show: async (n) => {
        if (failShow > 0 && failShow--) throw new Error('iOS: błąd pokazania')
        if (allowed) shown.push(n)
        return allowed
      },
      plan: async (list) => void planned.push([...list]),
      onTap: () => undefined,
      blocked: async () => !allowed
    },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    now: () => now,
    start: startWith,
    log: (_level, msg) => void logged.push(msg),
    newId: () => 'iphone-a1b2c3'
  })
  return host
}

async function openHost(): Promise<PhoneHost> {
  await engine.pull()
  const h = makeHost()
  await h.load()
  expect(await h.open()).toBe(true)
  return h
}

const own = () => JSON.parse(dec.decode(vfs.get(absOf(paths.presence('iphone-a1b2c3')))!.data!)) as { state: string; lastPresence: number; device: string }

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  kv = new Map()
  shown = []
  planned = []
  host = null
  allowed = true
  failShow = 0
  logged = []
  drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.48.0', 'idle', now - 3 * 3_600_000))
  drive.put(
    `${FOLDER}/${paths.day(DAY)}`,
    JSON.stringify({
      schema: 1,
      date: DAY,
      wakeMin: 420,
      blocks: [
        { id: 'w1', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' },
        { id: 's1', categoryId: 'sesja', startMin: 15 * 60 + 30, durationMin: 90, fixed: true, origin: 'user' }
      ]
    })
  )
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

describe('PhoneHost – window.rd telefonu nad lustrem OneDrive', () => {
  it('kanały danych przez wspólny moduł: widok, dzień z pliku komputera, edycja idzie na OneDrive', async () => {
    const h = await openHost()
    const view = await h.api.dataView()
    expect(view).toMatchObject({ status: 'open', folder: MIRROR, computer: 'iphone-a1b2c3', computerName: 'iPhone' })
    const day = await h.api.dayData(DAY)
    expect((day.dayFile as { blocks: Array<{ id: string }> }).blocks.map((b) => b.id)).toEqual(['w1', 's1'])
    const rel = paths.day(DAY)
    const [out] = await h.api.edit([{ rel, edits: [{ path: ['wakeMin'], base: 420, value: 450 }] }])
    expect(out!.status).toBe('applied')
    await engine.push()
    expect(JSON.parse(drive.read(`${FOLDER}/${rel}`)!)).toMatchObject({ wakeMin: 450 })
    // The timer's clicks are checked as on a computer.
    await expect(h.api.timer({ a: 'undoClick' } as never)).rejects.toThrow('nieznane działanie timera')
    // The bar's engine runs on the phone (the main window's timer): its view of the open folder.
    expect((await h.api.widget()).lines).toBeDefined()
  })

  it('funkcje tylko komputera – neutralne wartości bez błędów; id telefonu zostaje między uruchomieniami (T4001)', async () => {
    const h = await openHost()
    const info = await h.api.appInfo()
    expect(info).toMatchObject({ platform: 'ios', computerId: 'iphone-a1b2c3', version: '1.48.0', nightInstall: false })
    expect(await h.api.autostart()).toMatchObject({ supported: false, willStart: false })
    expect((await h.api.update()).phase).toBe('off')
    expect((await h.api.barScreens()).displays).toEqual([])
    expect(await h.api.wizardFinish({} as never)).toEqual({ ok: false, error: PC_ONLY })
    expect(await h.api.exportCsv('2026-10-01', '2026-10-21')).toBeNull()
    expect(await h.api.folderPick(null)).toBeNull()
    expect(await h.api.zjazdyRead()).toBeNull()
    expect(await h.api.attachPick({ kind: 'block', day: DAY, block: 'w1' } as never)).toEqual({ ids: [], failed: [] })
    expect(await h.api.quickShortcut()).toEqual({ key: null, state: 'off' })
    expect(h.api.pathForFile({} as File)).toBe('')
    await expect(h.api.openLogs()).resolves.toBeUndefined()
    await expect(h.api.barAction('corner' as never)).resolves.toBeUndefined()
    expect(() => h.api.barDrag('start')).not.toThrow()
    const again = makeHost()
    await again.load()
    expect(again.computerId).toBe('iphone-a1b2c3')
    expect(kv.get('rd.phone.id')).toBe('iphone-a1b2c3')
  })

  it('pierwszy plan: „used” najwyżej co 30 s i przy dotknięciu; tło: idle zapisane od razu (T4011, T4188)', async () => {
    const h = await openHost()
    expect(h.folder()!.presence.own).toMatchObject({ state: 'used', lastPresence: now })
    const first = now
    now += USE_EVERY_MS / 2
    h.touch()
    expect(h.folder()!.presence.own.lastPresence).toBe(first)
    now += USE_EVERY_MS
    h.touch()
    expect(h.folder()!.presence.own.lastPresence).toBe(now)

    planned = []
    await h.toBackground()
    expect(h.foreground).toBe(false)
    // The week's notices given to iOS before it suspends the app.
    expect(planned.at(-1)?.some((n) => n.key.includes(':start5:s1:'))).toBe(true)
    expect(own()).toMatchObject({ state: 'idle', device: 'phone' })
    // Its presence goes up with the last sync before iOS suspends the app.
    await vfs.flushed()
    await engine.push()
    expect(JSON.parse(drive.read(`${FOLDER}/${paths.presence('iphone-a1b2c3')}`)!)).toMatchObject({ state: 'idle', device: 'phone' })
    // In the background a touch is nothing, nor the folder's check (no system's input sampled on the phone); back in front – „used” at once.
    now += USE_EVERY_MS
    h.touch()
    await h.check()
    expect(h.folder()!.presence.own.state).toBe('idle')
    h.toForeground()
    expect(h.folder()!.presence.own).toMatchObject({ state: 'used', lastPresence: now })
  })

  it('folder, który nie otworzył się od razu, a otworzył przy ponowieniu huba: pasek i obecność ruszają wtedy', async () => {
    await engine.pull()
    let fail = true
    const h = makeHost((o) => (fail ? Promise.reject(new Error('folder jest niedostępny')) : start(o)))
    await h.load()
    expect(await h.open()).toBe(false)
    expect((await h.api.widget()).lines.length).toBeGreaterThan(0)
    fail = false
    // The hub's own retry (every 30 s) opens it.
    expect(await h.hub!.open(MIRROR)).toBe(true)
    await h.hub!.changed()
    expect(h.folder()!.presence.own.state).toBe('used')
    await h.widget!.refresh()
    expect((await h.api.widget()).day).toBe(DAY)
  })

  it('telefon prowadzący nie robi kopii dziennej i nie patrzy na kopie (T4020) – bez ostrzeżenia o kopiach', async () => {
    now = placeLogical(DAY, 13 * 60)
    const h = await openHost()
    await h.check()
    expect(h.folder()!.leader.leader).toBe('iphone-a1b2c3')
    expect(h.hub!.service!.backup).toEqual({ failed: null, lastOk: null, known: false })
    expect((await h.api.dataView()).backup).toMatchObject({ failed: null, stale: false })
    expect(vfs.files().some((f) => f.includes('backups'))).toBe(false)
  })

  it('dzień spoza okna lustra: logi pobrane przed odczytem; bez sieci – odczyt dnia odmawia (T4063)', async () => {
    const h = await openHost()
    const old = addDays(DAY, -120)
    expect(outsideLogWindow(old, DAY)).toBe(true)
    expect(outsideLogWindow(addDays(DAY, -10), DAY)).toBe(false)
    const asked: string[] = []
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      return { failed: [] }
    }
    await h.api.dayData(old)
    await h.api.dayData(old)
    await h.api.dayData(DAY)
    expect(asked).toEqual([dayLogDir(old)])
    expect(dayLogDir(old)).toBe(`log/${old.slice(0, 4)}/${old}`)
    const older = addDays(DAY, -200)
    h.fetchDayLogs = async () => {
      throw new Error('offline')
    }
    await expect(h.api.dayData(older)).rejects.toThrow('połącz się z internetem')
    // A log refused by OneDrive (T4088): the day is not taken as fetched – refused now, asked again at the next read.
    const refused: string[] = []
    h.fetchDayLogs = async (dir) => {
      refused.push(dir)
      return { failed: [{ rel: `${dir}/pcb.jsonl` }] }
    }
    const oldest = addDays(DAY, -300)
    await expect(h.api.dayData(oldest)).rejects.toThrow('połącz się z internetem')
    await expect(h.api.dayData(oldest)).rejects.toThrow('połącz się z internetem')
    expect(refused).toEqual([dayLogDir(oldest), dayLogDir(oldest)])
    // A view of several days goes on without them.
    await expect(h.api.daysView([older])).resolves.toBeDefined()
  })

  it('powiadomienia na tydzień: „za 5 min” przed stałą sesją, z dźwiękiem bez komputera, ciche przy obecnym (D806)', async () => {
    const h = await openHost()
    const list = await h.planNotices()
    const s1 = list.find((n) => n.key.includes(':start5:s1:'))
    expect(s1).toMatchObject({ title: 'Sesja tradingowa o 15:30', silent: false, at: placeLogical(DAY, 15 * 60 + 25) })
    expect(planned.at(-1)).toEqual(list)
    // A computer present: the sound is its – the phone's notices go silent.
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.48.0', 'used', now))
    await engine.pull()
    await h.check()
    expect((await h.planNotices()).every((n) => n.silent)).toBe(true)
    // Switched off on the phone: nothing planned, nothing shown live.
    await h.setNotify(false)
    expect(planned.at(-1)).toEqual([])
    expect(kv.get('rd.phone.notify')).toBe('0')
    expect(shown).toEqual([])
  })

  it('ostrzeżenie o wersji: obecny komputer sprzed obsługi telefonu (D815), nowsza wersja gdzie indziej (D810)', async () => {
    const h = await openHost()
    const seen: Array<string | null> = []
    h.versionOut.on((w) => seen.push(w?.kind ?? null))
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.47.0', 'used', now))
    await engine.pull()
    await h.check()
    await h.hub!.changed()
    expect(h.versionWarning()).toMatchObject({ kind: 'old', appVersion: '1.47.0' })
    now += 60_000
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.49.0', 'used', now))
    await engine.pull()
    await h.check()
    await h.hub!.changed()
    expect(h.versionWarning()).toMatchObject({ kind: 'newer', appVersion: '1.49.0' })
    expect(seen).toEqual(['old', 'newer'])
  })

  const start5Shown = async (h: PhoneHost) => (await h.folder()!.readDay(DAY)).events.filter((e: AnyEvent) => e.k === 'notice.shown' && String((e as unknown as { notice: string }).notice).includes(':start5:s1:'))

  it('„za 5 min” zaplanowane dla iOS i dostarczone o swojej chwili: silnik paska nie pokazuje go drugi raz (przegląd TEL3)', async () => {
    const h = await openHost()
    expect((await h.planNotices()).some((n) => n.key.includes(':start5:s1:'))).toBe(true)
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    // Written as shown (no computer shows it either) – iOS showed the planned one.
    expect(await start5Shown(h)).toHaveLength(1)
    expect(shown).toEqual([])
  })

  it('powiadomienia niedozwolone w iOS: silnik paska nie zapisuje „pokazane” – komputer pokaże je sam (przegląd TEL3)', async () => {
    allowed = false
    const h = await openHost()
    // Five minutes before the session (the plan made at the opening had none of it to give – nothing planned).
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    expect(await start5Shown(h)).toEqual([])
    expect(shown).toEqual([])
  })

  it('pokazanie powiadomienia nie udało się (błąd iOS): jedno ponowienie przy następnym odświeżeniu (przegląd TEL3)', async () => {
    failShow = 1
    const h = await openHost()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    expect(await start5Shown(h)).toHaveLength(1)
    now += 15_000
    await h.widget!.refresh()
    // The engine's one retry (A4-07) – the first showing failed, so it was „not taken”.
    expect(logged.filter((l) => /^powiadomienie ponowione: .*:start5:s1:/.test(l))).toHaveLength(1)
    expect(shown.map((n) => n.key)).toEqual([expect.stringContaining(':start5:s1:')])
    expect(shown.map((n) => n.key)).toEqual([expect.stringContaining(':start5:s1:')])
  })

  it('zamknięcie folderu (wylogowanie, inny folder) i wyłączenie bez folderu zdejmują plan iOS (przegląd TEL3)', async () => {
    const h = await openHost()
    await h.planNotices()
    expect(planned.at(-1)!.length).toBeGreaterThan(0)
    await h.close()
    expect(planned.at(-1)).toEqual([])
    const bare = makeHost()
    await bare.load()
    planned = []
    await bare.setNotify(false)
    expect(planned).toEqual([[]])
  })

  it('kanały czytające dni spoza okna lustra (rytuał, sprawy, przebiegi, miesiąc) pobierają ich logi – bez odmowy bez sieci (przegląd TEL3)', async () => {
    const h = await openHost()
    const old = addDays(DAY, -120)
    const asked: string[] = []
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      return { failed: [] }
    }
    await h.api.ritual(old)
    await h.api.casesRitual(addDays(old, -1))
    await h.api.dayRuns(addDays(old, -2))
    await h.api.caseDays([addDays(old, -3), DAY])
    await h.api.monthEvents(addDays(old, -40).slice(0, 7), ['block.start'])
    expect(asked).toEqual(expect.arrayContaining([old, addDays(old, -1), addDays(old, -2), addDays(old, -3), `${addDays(old, -40).slice(0, 7)}-01`].map(dayLogDir)))
    expect(asked).not.toContain(dayLogDir(DAY))
    h.fetchDayLogs = async () => {
      throw new Error('offline')
    }
    await expect(h.api.ritual(addDays(DAY, -200))).resolves.toBeDefined()
  })

  it('szukanie i statystyki „od początku”: logi starych dni pobierane w tle – wynik szukania niepełny, póki trwa (przegląd TEL3)', async () => {
    const old = addDays(DAY, -150)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    const h = await openHost()
    const asked: string[] = []
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      await gate
      return { failed: [] }
    }
    expect((await h.api.searchDays()).complete).toBe(false)
    await h.api.stats('all')
    expect(asked).toEqual([dayLogDir(old)])
    release()
    await vi.waitFor(async () => expect((await h.api.searchDays()).complete).toBe(true))
    expect(asked).toEqual([dayLogDir(old)])
  })

  it('obecność „used” co 30 s zegarem folderu: pytanie zobaczone w oknie zapisuje się mimo różnicy zegarów (przegląd TEL3)', async () => {
    await engine.pull()
    // The folder's clock 20 s ahead of the phone's (its clock of events).
    const h = makeHost((o) => DataService.start({ ...o, clock: { wall: () => now + 20_000, mono: () => now }, timers: { set: () => 0, clear: () => undefined } }))
    await h.load()
    expect(await h.open()).toBe(true)
    now += 45_000
    expect(await h.hub!.seen([`lateWakeMoved:${DAY}:x`], 'main')).toBe(1)
    expect(USE_EVERY_MS).toBe(30_000)
    const at = h.folder()!.presence.own.lastPresence!
    now += USE_EVERY_MS + 1000
    h.touch()
    expect(h.folder()!.presence.own.lastPresence).toBeGreaterThan(at)
  })
})
