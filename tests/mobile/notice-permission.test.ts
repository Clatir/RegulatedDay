// The phone's notifications before iOS asked the user (review TEL3, round 3): the permission „not asked yet” is no „allowed” –
// a notice not shown is never written as shown (a computer shows it). D892 (review of TELN2): only the settings' card „Włącz
// powiadomienia” asks iOS – a notice shown or planned never does, and without the permission nothing is planned. The platform's
// own notifications (Capacitor's LocalNotifications, here a stand-in) under the host, as on the iPhone.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { placeLogical } from '@shared/time/day'
import type { AnyEvent } from '@shared/model/events'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

/** iOS's permission of the app's notifications: now, and the user's answer to its question. */
const ios = vi.hoisted(() => ({ display: 'prompt', answer: 'denied', asked: 0, shown: [] as unknown[], planned: [] as Array<{ id: number }> }))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { request: async () => ({ status: 200, headers: {}, data: null }) } }))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: async () => ({ remove: async () => undefined }),
    checkPermissions: async () => ({ display: ios.display }),
    requestPermissions: async () => {
      ios.asked++
      ios.display = ios.answer
      return { display: ios.display }
    },
    cancel: async (o: { notifications: Array<{ id: number }> }) => {
      ios.planned = ios.planned.filter((p) => !o.notifications.some((c) => c.id === p.id))
    },
    getPending: async () => ({ notifications: ios.planned }),
    // Shown at once (no moment of its own); the planned ones – iOS's pending list.
    schedule: async (o: { notifications: Array<{ id: number; schedule?: unknown }> }) => {
      ios.shown.push(...o.notifications.filter((n) => !n.schedule))
      ios.planned.push(...o.notifications.filter((n) => n.schedule))
    }
  }
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/browser', () => ({ Browser: { open: async () => undefined, close: async () => undefined, addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined } }))

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'

let now: number
let host: PhoneHost | null
let engine: SyncEngine

beforeEach(async () => {
  ios.display = 'prompt'
  ios.answer = 'denied'
  ios.asked = 0
  ios.shown = []
  ios.planned = []
  vi.stubGlobal('window', { __RD_PHONE_TEST__: { version: '1.48.0' } })
  now = placeLogical(DAY, 10 * 60)
  host = null
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(
    `${FOLDER}/${paths.day(DAY)}`,
    JSON.stringify({ schema: 1, date: DAY, wakeMin: 420, blocks: [{ id: 's1', categoryId: 'sesja', startMin: 15 * 60 + 30, durationMin: 90, fixed: true, origin: 'user' }] })
  )
  const vfs = new Vfs(new MemoryPersistence(), { synced: syncedPath })
  await vfs.load()
  useVfs(vfs)
  const graph = new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
  engine = new SyncEngine({ vfs, graph, state: new MemorySyncPersistence(), rootId: drive.find(FOLDER)!.id, now: () => now })
  await engine.init()
  await engine.pull()
})

afterEach(async () => {
  await host?.close()
  vi.unstubAllGlobals()
})

async function openHost(signing?: () => Promise<number | null>): Promise<PhoneHost> {
  const { createPlatform } = await import('../../src/mobile/platform')
  const platform = createPlatform()
  host = new PhoneHost({
    ...(signing ? { signing } : {}),
    version: '1.48.0',
    kv: { get: async () => null, set: async () => undefined, remove: async () => undefined },
    notifications: platform.notifications,
    openUrl: async () => undefined,
    now: () => now,
    start: (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => 'iphone-a1b2c3'
  })
  await host.load()
  expect(await host.open()).toBe(true)
  return host
}

const start5Shown = async (h: PhoneHost) => (await h.folder()!.readDay(DAY)).events.filter((e: AnyEvent) => e.k === 'notice.shown' && String((e as unknown as { notice: string }).notice).includes(':start5:s1:'))

describe('powiadomienia, zanim iOS zapytał o zgodę (przegląd TEL3, runda 3)', () => {
  it('„jeszcze nie pytano” to nie „wolno”: pierwsze powiadomienie nie pyta iOS (D892), nie jest pokazane ani zapisane jako pokazane', async () => {
    const h = await openHost()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    now += 15_000
    await h.widget!.refresh()
    expect(ios.asked).toBe(0)
    expect(await start5Shown(h)).toEqual([])
    expect(ios.shown).toEqual([])
  })

  it('zgoda dana kartą (pytanie iOS), potem powrót na pierwszy plan: powiadomienie pokazane i zapisane raz', async () => {
    const h = await openHost()
    // The card's button: iOS asked, the user allowed (D842, D892).
    ios.answer = 'granted'
    const { createPlatform } = await import('../../src/mobile/platform')
    expect(await createPlatform().notifications.permission()).toBe(true)
    h.toForeground()
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    await vi.waitFor(async () => expect(await start5Shown(h)).toHaveLength(1))
    now += 15_000
    await h.widget!.refresh()
    expect(ios.asked).toBe(1)
    expect(ios.shown).toHaveLength(1)
    expect(await start5Shown(h)).toHaveLength(1)
  })
})

describe('D892: o zgodę pyta tylko karta „Włącz powiadomienia”', () => {
  it('bez zgody (jeszcze nie pytano): plan z podpisem, wyłączone „za 5 min” i zamknięcie folderu nie wywołują pytania iOS i nic nie planują', async () => {
    const h = await openHost(async () => now + 3 * 86_400_000)
    // A plan with the signature's notice (D861) – before D892 every plan asked iOS.
    await h.planNotices()
    await h.api.setPrefs!({ notices: { ...h.prefs.notices, start5: false } })
    await h.planNotices()
    await h.close()
    host = null
    expect(ios.asked).toBe(0)
    expect(ios.planned).toEqual([])
  })

  it('bez zgody: „za 5 min”, którego chwila minęła po planie, nie jest zapisane jako pokazane przez iOS – nic nie dostał', async () => {
    const h = await openHost()
    expect((await h.planNotices()).some((n) => n.key.includes(':start5:s1:'))).toBe(true)
    now = placeLogical(DAY, 15 * 60 + 26)
    await h.check()
    await h.widget!.refresh()
    for (let i = 0; i < 20; i++) await Promise.resolve()
    await h.widget!.refresh()
    expect(await start5Shown(h)).toEqual([])
    expect(ios.asked).toBe(0)
  })

  it('ze zgodą: plan trafia do iOS (z podpisem), bez pytania', async () => {
    ios.display = 'granted'
    const h = await openHost(async () => now + 3 * 86_400_000)
    await h.planNotices()
    expect(ios.planned.length).toBeGreaterThan(0)
    expect(ios.asked).toBe(0)
  })
})
