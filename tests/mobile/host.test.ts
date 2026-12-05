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
import type { OldLogs } from '@shared/api'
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
/** iOS's answer whether the app's notifications are refused waits for it (null – at once). */
let blockedGate: Promise<void> | null
/** A showing of a notification waits for it (null – at once). */
let showGate: Promise<void> | null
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
        if (showGate) await showGate
        if (failShow > 0 && failShow--) throw new Error('iOS: błąd pokazania')
        if (allowed) shown.push(n)
        return allowed
      },
      plan: async (list) => void planned.push([...list]),
      onTap: () => undefined,
      permissionState: async () => {
        if (blockedGate) await blockedGate
        return allowed ? 'granted' : 'denied'
      }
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

/** The app killed by iOS: nothing of the host closed (no `close`) – its folder only let go for the next start of this test. */
async function crash(h: PhoneHost): Promise<void> {
  await h.toBackground()
  h.widget!.stop()
  await h.hub!.close('quit')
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
  blockedGate = null
  showGate = null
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

  it('bez łączności z OneDrive pasek „Teraz” mówi o telefonie (D868): „Telefon nie łączy się teraz z OneDrive” z „×”; „×” chowa do powrotu łączności', async () => {
    const h = await openHost()
    const line = async () => (await h.api.widget()).lines.find((l) => l.id === 'sync:onedrive')
    expect(await line()).toBeUndefined()
    h.online = false
    await h.widget!.refresh()
    expect(await line()).toEqual({ id: 'sync:onedrive', text: 'Telefon nie łączy się teraz z OneDrive', actions: [{ id: 'close', label: '×' }], dot: false })
    expect((await h.api.widget()).lines.map((l) => l.text).join(' | ')).not.toContain('na tym komputerze')
    await h.api.widgetAction('line', 'sync:onedrive|close')
    expect(await line()).toBeUndefined()
    await h.widget!.refresh()
    expect(await line(), 'closed – stays away while the connection is down').toBeUndefined()
    // The connection back and lost again: the line comes again.
    h.online = true
    await h.widget!.refresh()
    h.online = false
    await h.widget!.refresh()
    expect((await line())?.text).toBe('Telefon nie łączy się teraz z OneDrive')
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
      return { files: [], failed: [] }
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
      return { files: [], failed: [{ rel: `${dir}/pcb.jsonl` }] }
    }
    const oldest = addDays(DAY, -300)
    // Said as OneDrive's refusal, not the network's (T4669).
    await expect(h.api.dayData(oldest)).rejects.toThrow(`OneDrive odmówił 1 z logów dnia ${oldest}`)
    await expect(h.api.dayData(oldest)).rejects.toThrow(`OneDrive odmówił 1 z logów dnia ${oldest}`)
    expect(refused).toEqual([dayLogDir(oldest), dayLogDir(oldest)])
    // A view of several days goes on without them.
    await expect(h.api.daysView([older])).resolves.toBeDefined()
  })

  it('T4722: widok wielu starszych dni – czasy otwarcia ich logów zapisane jednym wywołaniem (nie dniem po dniu)', async () => {
    const h = await openHost()
    const touched: string[][] = []
    h.touchFiles = (rels) => touched.push([...rels])
    h.fetchDayLogs = async () => ({ files: [], failed: [] })
    const may = Array.from({ length: 31 }, (_, i) => `2026-05-${String(i + 1).padStart(2, '0')}`)
    await h.api.monthView('2026-05')
    expect(touched).toEqual([may.map(dayLogDir)])
    // Days inside the mirror's window are never „opened” files.
    touched.length = 0
    await h.api.daysView([DAY])
    expect(touched).toEqual([])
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

  it('plan iOS przy zejściu w tło i w tle: bez komputera „za 5 min” z dźwiękiem, przy obecnym cichy (D806, D819; przegląd telefonu P-4)', async () => {
    const start5 = (list: readonly PlannedNotice[]) => list.find((n) => n.key.includes(':start5:s1:'))
    const h = await openHost()
    expect(start5(await h.planNotices())).toMatchObject({ silent: false })
    // Hidden at 10:00 – the plan iOS keeps while the phone lies locked: the session at 15:30, no computer present.
    await h.toBackground()
    expect(h.folder()!.presence.own.state).toBe('idle')
    expect(start5(planned.at(-1)!)).toMatchObject({ silent: false })
    // The live sound (the bar's engine, its tones) stays the foreground's only (T4027).
    expect(h.soundHere()).toBe(false)
    // A plan made again in the background (a change of the data, the plan's timer) – the same.
    expect(start5(await h.planNotices())).toMatchObject({ silent: false })
    // Front, then background again.
    h.toForeground()
    await h.toBackground()
    expect(start5(planned.at(-1)!)).toMatchObject({ silent: false })
    // A computer present: the sound is its – the plan from the background silent whole.
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.48.0', 'used', now))
    await engine.pull()
    h.toForeground()
    await h.check()
    await h.toBackground()
    expect(planned.at(-1)!.length).toBeGreaterThan(0)
    expect(planned.at(-1)!.every((n) => n.silent)).toBe(true)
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
    // Opened just after the notice's moment (15:25): the opening's plan for iOS – given `PLAN_DEBOUNCE_MS` of the real clock later,
    // on a slow machine before the lines below – never holds it, so iOS did not „show” it by itself and the showing here fails (T5229).
    now = placeLogical(DAY, 15 * 60 + 25) + 10_000
    const h = await openHost()
    await h.check()
    // Settled after the start (3 min, the folder scanned and quiet) – the session's „za 5 min” still holds.
    now += 3 * 60_000 + 10_000
    await h.check()
    await h.widget!.refresh()
    expect(planned.flat().filter((n) => n.key.includes(':start5:s1:'))).toEqual([])
    expect(await start5Shown(h)).toHaveLength(1)
    now += 15_000
    await h.widget!.refresh()
    // The engine's one retry (A4-07) – the first showing failed, so it was „not taken”.
    expect(logged.filter((l) => /^powiadomienie ponowione: .*:start5:s1:/.test(l))).toHaveLength(1)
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
      return { files: [], failed: [] }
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

  it('zamknięcie folderu w trakcie pobierania logów starszych dni: przerywa je bez czekania na pobierany dzień – nic dalej (przegląd TEL3, runda 2; T4445)', async () => {
    const days = [addDays(DAY, -150), addDays(DAY, -151)]
    for (const d of days) drive.put(`${FOLDER}/${paths.day(d)}`, JSON.stringify({ schema: 1, date: d, wakeMin: 420, blocks: [] }))
    const h = await openHost()
    const asked: string[] = []
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      await gate
      return { files: [], failed: [] }
    }
    const fetching = h.api.fetchOldLogs!()
    await vi.waitFor(() => expect(asked).toHaveLength(1))
    // The folder closes (its plan for iOS emptied) while the day is still fetched – never waited for (T4445).
    await h.close()
    expect(planned.at(-1)).toEqual([])
    release()
    await fetching
    // Nothing more of the closed folder: no next day, no day remembered as without logs.
    expect(asked).toEqual([dayLogDir(days[0]!)])
    expect(kv.has('rd.phone.noLogs')).toBe(false)
  })

  it('starsze dni tylko na żądanie: statystyki i szukanie niczego nie pobierają; „Pobierz” – logi przychodzą, dni bez logów zapamiętane (przegląd TEL3, runda 2)', async () => {
    const withLogs = addDays(DAY, -150)
    const without = addDays(DAY, -160)
    for (const d of [withLogs, without, addDays(DAY, -10)]) drive.put(`${FOLDER}/${paths.day(d)}`, JSON.stringify({ schema: 1, date: d, wakeMin: 420, blocks: [] }))
    const logRel = paths.log(withLogs, 'pca')
    drive.put(`${FOLDER}/${logRel}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(withLogs, 8 * 60) })}\n`)
    const h = await openHost()
    const asked: string[] = []
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      return engine.fetchDir(dir)
    }
    await h.api.stats('all')
    expect((await h.api.searchDays()).complete).toBe(true)
    expect(asked).toEqual([])
    expect(await h.api.oldLogs!()).toEqual({ days: 2, windowDays: 98, fetching: false, error: null })
    // No connection: said, the days stay to be fetched.
    h.fetchDayLogs = async () => {
      throw new Error('offline')
    }
    expect(await h.api.fetchOldLogs!()).toMatchObject({ days: 2, fetching: false, error: expect.stringMatching(/połącz się z internetem/) })
    h.fetchDayLogs = async (dir) => {
      asked.push(dir)
      return engine.fetchDir(dir)
    }
    const seen: Array<{ days: number; fetching: boolean }> = []
    h.api.onOldLogs!((s) => seen.push(s))
    expect(await h.api.fetchOldLogs!()).toEqual({ days: 0, windowDays: 98, fetching: false, error: null })
    expect(asked).toEqual([dayLogDir(withLogs), dayLogDir(without)])
    expect(vfs.get(absOf(logRel))?.data).toBeTruthy()
    expect(seen[0]).toMatchObject({ fetching: true })
    expect(seen.at(-1)).toMatchObject({ days: 0, fetching: false })
    expect(JSON.parse(kv.get('rd.phone.noLogs')!)).toEqual([without])
    // The next start: the day OneDrive has no logs of is not asked about again.
    await crash(h)
    const again = makeHost()
    await again.load()
    expect(await again.open()).toBe(true)
    expect(await again.api.oldLogs!()).toMatchObject({ days: 0 })
  })

  it('„Pobierz” starszych dni, gdy synchronizacja nie działa: powód w stanie linii, nie cisza (przegląd TEL3, runda 3)', async () => {
    const old = addDays(DAY, -150)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    const h = await openHost()
    // No sync engine yet (its fetch not set): nothing can be fetched.
    expect(h.fetchDayLogs).toBeNull()
    const seen: OldLogs[] = []
    h.api.onOldLogs!((s) => seen.push(s))
    const after = await h.api.fetchOldLogs!()
    expect(after).toMatchObject({ days: 1, fetching: false, error: expect.stringMatching(/Synchronizacja z OneDrive/) })
    expect(seen.at(-1)).toEqual(after)
    // The sync running: the next „Pobierz” fetches – the reason goes.
    h.fetchDayLogs = async (dir) => engine.fetchDir(dir)
    expect(await h.api.fetchOldLogs!()).toEqual({ days: 0, windowDays: 98, fetching: false, error: null })
  })

  it('iOS jeszcze nie powiedział, czy powiadomienia wolno: odmowa przy pierwszym pokazaniu nie zapisuje „pokazane” (przegląd TEL3, runda 2)', async () => {
    allowed = false
    let answer!: () => void
    blockedGate = new Promise<void>((r) => (answer = r))
    const h = await openHost()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(await start5Shown(h)).toEqual([])
    answer()
    await h.widget!.refresh()
    expect(await start5Shown(h)).toEqual([])
    expect(shown).toEqual([])
  })

  it('iOS jeszcze nie powiedział, a pokazanie się udało: zapisane jako pokazane raz, bez drugiego pokazania (przegląd TEL3, runda 2)', async () => {
    blockedGate = new Promise<void>(() => undefined)
    let show!: () => void
    showGate = new Promise<void>((r) => (show = r))
    const h = await openHost()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    // A refresh while iOS asks the user (the first showing on its way): no second showing.
    now += 15_000
    await h.widget!.refresh()
    expect(await start5Shown(h)).toEqual([])
    show()
    await vi.waitFor(async () => expect(await start5Shown(h)).toHaveLength(1))
    now += 15_000
    await h.widget!.refresh()
    expect(shown.map((n) => n.key)).toEqual([expect.stringContaining(':start5:s1:')])
    expect(await start5Shown(h)).toHaveLength(1)
  })

  it('odpowiedź iOS przyszła, gdy pierwsze pokazanie jeszcze w drodze: odświeżenie nie pokazuje drugiego (przegląd TEL3, runda 3)', async () => {
    let answer!: () => void
    blockedGate = new Promise<void>((r) => (answer = r))
    let show!: () => void
    showGate = new Promise<void>((r) => (show = r))
    const h = await openHost()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    // iOS says now that it allows them (the user allowed them at the question of the first showing, still on its way).
    answer()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    now += 15_000
    await h.widget!.refresh()
    show()
    await vi.waitFor(async () => expect(await start5Shown(h)).toHaveLength(1))
    now += 15_000
    await h.widget!.refresh()
    expect(shown.map((n) => n.key)).toEqual([expect.stringContaining(':start5:s1:')])
    expect(await start5Shown(h)).toHaveLength(1)
  })

  it('powiadomienie zaplanowane dla iOS i pokazane przez niego: po zimnym starcie aplikacji nie drugi raz (przegląd TEL3, runda 2)', async () => {
    const h = await openHost()
    expect((await h.planNotices()).some((n) => n.key.includes(':start5:s1:'))).toBe(true)
    // The app killed by iOS (nothing closed); started again just after iOS showed the notice at its moment (15:25).
    await crash(h)
    now = placeLogical(DAY, 15 * 60 + 25) + 10_000
    const again = makeHost()
    await again.load()
    expect(await again.open()).toBe(true)
    await again.check()
    // Settled after the start (3 min, the folder scanned and quiet) – the session's „za 5 min” still holds.
    now += 3 * 60_000 + 10_000
    await again.check()
    await again.widget!.refresh()
    expect(await start5Shown(again)).toHaveLength(1)
    expect(shown).toEqual([])
  })

  it('przełącznik rodzaju powiadomień (Ustawienia – powiadomienia) od razu przeplanowuje powiadomienia iOS (przegląd TEL3, runda 2)', async () => {
    await openHost()
    // The plan of the opening given (its own moment after the start).
    await vi.waitFor(() => expect(planned.at(-1)?.length).toBeGreaterThan(0), { timeout: 5000 })
    const given = planned.length
    await host!.api.setPrefs({ notices: { ...host!.prefs.notices, start5: false } })
    await vi.waitFor(() => expect(planned.length).toBeGreaterThan(given), { timeout: 5000 })
    expect(planned.at(-1)).toEqual([])
  })

  it('pierwszą obecność dnia zapisuje działanie (dotknięcie) – nie otwarcie, odświeżanie „used” co 30 s ani powrót na pierwszy plan (D822)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const h = await openHost()
      const firsts = () => h.folder()!.log.ownEvents(DAY).filter((e) => e.k === 'presence.first')
      expect(h.folder()!.presence.own.state).toBe('used')
      // The refresh of „used” on the foreground keeps the presence, yet is no action of yours.
      now += USE_EVERY_MS
      await vi.advanceTimersByTimeAsync(USE_EVERY_MS)
      expect(h.folder()!.presence.own.lastPresence).toBe(now)
      await h.toBackground()
      now += USE_EVERY_MS
      h.toForeground()
      expect(h.folder()!.presence.own).toMatchObject({ state: 'used', lastPresence: now })
      expect(firsts()).toEqual([])
      // A touch a moment after the refresh (within its 30 s): the day's first presence at once – once a day.
      now += 1000
      h.touch()
      expect(firsts().map((e) => (e as { at: number }).at)).toEqual([now])
      now += USE_EVERY_MS
      h.touch()
      expect(firsts()).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('przed tłem log z pierwszą obecnością dnia trafia do lustra przed obecnością, która ją wskazuje – na OneDrive obecność nie wyprzedza logu (D822, T4045)', async () => {
    const h = await openHost()
    await vfs.flushed()
    await engine.push()
    // The next morning, the app still open: the first action of the day, then at once to the background (before any check of the folder).
    const next = addDays(DAY, 1)
    now = placeLogical(next, 9 * 60)
    h.touch()
    await h.toBackground()
    await vfs.flushed()
    await engine.push()
    const pres = JSON.parse(drive.read(`${FOLDER}/${paths.presence('iphone-a1b2c3')}`)!) as { lastEvents: Record<string, number> }
    const last = pres.lastEvents[next]
    expect(last).toBeTypeOf('number')
    const lines = (drive.read(`${FOLDER}/${paths.log(next, 'iphone-a1b2c3')}`) ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { n: number; k: string })
    expect(lines.some((e) => e.k === 'presence.first')).toBe(true)
    expect(lines.some((e) => e.n === last)).toBe(true)
  })

  it('obecność „used” odświeżana z zapasem wobec minuty `hub.seen`: zegar folderu chwilę za timerem nie przesuwa jej o drugie 30 s (przegląd TEL3, runda 2)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const h = await openHost()
      const first = h.folder()!.presence.own.lastPresence!
      // The timer's 30 s come a moment before the folder's clock has them.
      now = first + USE_EVERY_MS - 10
      await vi.advanceTimersByTimeAsync(USE_EVERY_MS)
      now = first + USE_EVERY_MS + USE_EVERY_MS / 2 - 10
      await vi.advanceTimersByTimeAsync(USE_EVERY_MS / 2)
      // Refreshed by then – never older than 45 s before it is (well within the minute of `hub.seen`).
      expect(h.folder()!.presence.own.lastPresence).toBe(now)
    } finally {
      vi.useRealTimers()
    }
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
