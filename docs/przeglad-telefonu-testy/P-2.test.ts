// Przegląd telefonu P-2: plan iOS przy zejściu w tło jest zawsze cichy, także bez obecnego PC (D806, D819, T4027, T4163).
// Docelowy katalog: tests/mobile/ (np. jako tests/mobile/p2-plan-w-tle.test.ts albo nowy przypadek w tests/mobile/host.test.ts).
// Uruchomienie: npx vitest run tests/mobile/p2-plan-w-tle.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: expected true to be false // Object.is equality
//   ❯ expect(s1.silent).toBe(false)  (pozycja start5:s1 z planned.at(-1) po h.toBackground())
// Przyczyna: toBackground → f.noteIdle() (state 'idle') przed planNotices() → planNow → soundHere() → soundComputer:
// selfPlays wymaga self.state === 'used' (T4027), więc plan dla iOS – ten, który iOS trzyma w tle – zawsze ma silent: true.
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

describe('P-2: plan iOS przy zejściu w tło', () => {
  it('plan przy zejściu w tło: bez komputera z dźwiękiem, przy obecnym PC cichy (D806, D819)', async () => {
    const h = await openHost()
    // Na pierwszym planie, bez obecnego PC: „za 5 min” przed sesją o 15:30 z dźwiękiem (jak w host.test.ts).
    const front = await h.planNotices()
    expect(front.find((n) => n.key.includes(':start5:s1:'))!.silent).toBe(false)
    // Aplikacja schowana o 10:00 – to ten plan iOS trzyma, gdy telefon leży w kieszeni (D819: plan przy każdym przejściu w tło).
    await h.toBackground()
    const back = planned.at(-1)!
    const s1 = back.find((n) => n.key.includes(':start5:s1:'))!
    expect(s1.at - now).toBeLessThan(12 * 3_600_000)
    expect(s1.silent).toBe(false)
    // Obecny PC: wtedy plan przy zejściu w tło cichy w całości.
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.48.0', 'used', now))
    await engine.pull()
    h.toForeground()
    await h.check()
    await h.toBackground()
    expect(planned.at(-1)!.every((n) => n.silent)).toBe(true)
  })
})

