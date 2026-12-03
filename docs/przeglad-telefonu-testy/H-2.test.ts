// Przegląd telefonu, znalezisko H-2: bez sieci dzień spoza okna 98 dni jest odrzucany, choć jego logi są w lustrze.
// Docelowy katalog: tests/mobile/ (np. tests/mobile/host-logi-lustro.test.ts albo jako przypadek w tests/mobile/host.test.ts).
// Uruchomienie: npx vitest run tests/mobile/<plik>.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: promise rejected "Error: Logi dnia 2026-07-14 są tylko na O…" instead of resolving
//   Caused by: Error: Logi dnia 2026-07-14 są tylko na OneDrive – połącz się z internetem, żeby je pobrać.
//    ❯ PhoneHost.ensureLogs src/mobile/host/host.ts:668:27
// Szkielet (makeHost, openHost, beforeEach) przepisany z tests/mobile/host.test.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type { PlannedNotice } from '@shared/notifyPlan'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, absOf, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, outsideLogWindow, type KeyValue, type PhoneNotice } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'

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

describe('H-2 – dzień spoza okna, logi w lustrze, bez sieci', () => {
  it('bez sieci dzień sprzed 99 dni otwiera się z lustra, gdy jego logi są w telefonie', async () => {
    const old = addDays(DAY, -99)
    drive.put(`${FOLDER}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    const logRel = paths.log(old, 'pca')
    drive.put(`${FOLDER}/${logRel}`, `${JSON.stringify({ k: 'app.start', at: placeLogical(old, 8 * 60) })}\n`)
    // Wczoraj (i przedwczoraj) dzień był jeszcze w oknie 98 dni: jego log przyszedł do lustra.
    now = placeLogical(addDays(DAY, -2), 10 * 60)
    expect(outsideLogWindow(old, addDays(DAY, -2))).toBe(false)
    await engine.pull()
    expect(vfs.get(absOf(logRel))?.data).toBeTruthy()
    // Dziś: dzień wypadł z okna; nowe uruchomienie aplikacji (fetchedDirs puste).
    now = placeLogical(DAY, 10 * 60)
    expect(outsideLogWindow(old, DAY)).toBe(true)
    const h = await openHost()
    h.fetchDayLogs = (dir) => engine.fetchDir(dir)
    expect(vfs.get(absOf(logRel))?.data).toBeTruthy()
    // Brak sieci (prawdziwy NetworkError z klienta Graph).
    drive.offline = true
    // Widok tygodnia (bez odmowy) czyta dzień z lustra...
    await expect(h.api.weekView(old)).resolves.toBeDefined()
    // ...i otwarcie tego dnia też: logi są w telefonie (na fa5417cc odmowa „są tylko na OneDrive”).
    await expect(h.api.dayData(old)).resolves.toBeDefined()
  })
})
