// Przegląd telefonu H-1: plan powiadomień iOS dany przy przejściu w tło jest zawsze cichy (także bez obecnego PC).
// Docelowy katalog: tests/mobile/ (np. nowy przypadek w tests/mobile/host.test.ts obok testu D806; tu – cała oprawa
// z host.test.ts skopiowana, by plik działał samodzielnie).
// Uruchomienie: npx vitest run tests/mobile/h1-plan-tla-dzwiek.test.ts --reporter=dot
// Na fa5417cc pada pierwszy przypadek (drugi – przy obecnym PC – przechodzi):
//   AssertionError: expected { …(7) } to match object { silent: false }
//   - "silent": false
//   + "silent": true
//   ❯ expect(s1).toMatchObject({ silent: false })  // plan z toBackground()
// Przyczyna: PhoneHost.toBackground (src/mobile/host/host.ts:453-462) woła f.noteIdle() przed planNotices(); planNow liczy
// `sound: this.soundHere()`, a soundComputer (src/shared/sync/leader.ts, T4027) daje telefonowi dźwięk tylko w stanie „used”.
// Plan z tła zastępuje w iOS cały plan z pierwszego planu (platform.ts `plan`: cancel pending + schedule), więc „za 5 min”
// w tle przychodzi bez dźwięku (Capacitor 8.3.1: bez `sound` → content.sound = nil). Sprzeczne z D806, D819, docs/iphone.md §4.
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

describe('H-1: plan iOS dany przy przejściu w tło', () => {
  it('bez obecnego komputera plan z tła ma dźwięk w ciągu 12 h (D806, D819)', async () => {
    const h = await openHost()
    const front = await h.planNotices()
    expect(front.find((n) => n.key.includes(':start5:s1:'))).toMatchObject({ silent: false })
    planned = []
    await h.toBackground()
    const s1 = planned.at(-1)!.find((n) => n.key.includes(':start5:s1:'))
    expect(s1).toBeDefined()
    // The plan that iOS keeps while the app sleeps: the session at 15:30 is 5.5 h ahead, no computer present.
    expect(s1).toMatchObject({ silent: false })
  })

  it('przy obecnym komputerze plan z tła cichy (bez zmian)', async () => {
    const h = await openHost()
    drive.put(`${FOLDER}/.presence/pca.json`, presence('pca', '1.48.0', 'used', now))
    await engine.pull()
    await h.check()
    planned = []
    await h.toBackground()
    expect(planned.at(-1)!.length).toBeGreaterThan(0)
    expect(planned.at(-1)!.every((n) => n.silent)).toBe(true)
  })
})
