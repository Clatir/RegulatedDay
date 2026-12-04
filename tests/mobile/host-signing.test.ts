// D861 (review X-18): the app's signature from AltStore (7 days with a free account) – its expiry read from the app's profile
// (`Platform.signingExpiry`, `RdNative.signing`), a notification a day before it in the plan given to iOS (with sound: the phone's
// own, never a computer's), none with the phone's notifications off or the day before passed; „Podpis ważny do …” in
// Więcej → Telefon (red within the last day).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlannedNotice } from '@shared/notifyPlan'
import { placeLogical } from '@shared/time/day'
import { DataService, type ServiceOptions } from '../../src/main/data/service'
import { useVfs } from '../../src/mobile/node/fs'
import { GraphClient } from '../../src/mobile/sync/graph'
import { SyncEngine, syncedPath } from '../../src/mobile/sync/engine'
import { MemorySyncPersistence } from '../../src/mobile/sync/state'
import { MemoryPersistence, Vfs } from '../../src/mobile/vfs/vfs'
import { PhoneHost, signingLine } from '../../src/mobile/host/host'
import { FakeDrive } from './fakeGraph'

const DAY = '2026-10-21'
const FOLDER = 'Dokumenty/Regulated Day'
const H = 3_600_000

let now: number
let engine: SyncEngine
let host: PhoneHost | null
let planned: PlannedNotice[][]

const start = (o: ServiceOptions) => DataService.start({ ...o, clock: { wall: () => now, mono: () => now }, timers: { set: () => 0, clear: () => undefined } })

async function openHost(signing: (() => Promise<number | null>) | undefined): Promise<PhoneHost> {
  const kv = new Map<string, string>()
  host = new PhoneHost({
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async (list) => void planned.push([...list]), onTap: () => undefined, permissionState: async () => 'granted' },
    openUrl: async () => undefined,
    now: () => now,
    start,
    log: () => undefined,
    newId: () => 'iphone-a1b2c3',
    ...(signing ? { signing } : {})
  })
  await host.load()
  expect(await host.open()).toBe(true)
  return host
}

const signingIn = (list: PlannedNotice[] | undefined) => (list ?? []).filter((n) => n.key.startsWith('signing:'))

beforeEach(async () => {
  now = placeLogical(DAY, 10 * 60)
  host = null
  planned = []
  const drive = new FakeDrive()
  drive.put(`${FOLDER}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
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
})

describe('D861: podpis aplikacji z AltStore', () => {
  it('powiadomienie dzień przed wygaśnięciem w planie dla iOS (z dźwiękiem); data wygaśnięcia w hoście', async () => {
    const expires = now + 3 * 24 * H
    const h = await openHost(async () => expires)
    expect(h.signingExpiry).toBe(expires)
    await h.planNotices()
    const [n] = signingIn(planned.at(-1))
    // D891: AltStore may have refreshed it meanwhile (its own background refresh) – said as „może”, with what to do.
    expect(n).toMatchObject({ at: expires - 24 * H, silent: false, line: null, title: 'Podpis RD może wygasnąć jutro', body: 'Jeśli AltStore go nie odświeżył, otwórz AltStore.' })
  })

  it('D891: termin podpisu czytany od nowa po powrocie na pierwszy plan (AltStore odświeżył podpis) – plan z nowym terminem', async () => {
    let expires = now + 3 * 24 * H
    const h = await openHost(async () => expires)
    await h.planNotices()
    expect(signingIn(planned.at(-1)).map((n) => n.key)).toEqual([`signing:${expires}`])
    // AltStore signed the app again in the background: 7 days more.
    expires = now + 7 * 24 * H
    let told = 0
    h.phoneOut.on(() => told++)
    h.toForeground()
    await vi.waitFor(() => expect(h.signingExpiry).toBe(expires))
    // Więcej → Telefon hears it („Podpis ważny do …”).
    expect(told).toBeGreaterThan(0)
    await vi.waitFor(() => expect(signingIn(planned.at(-1)).map((n) => n.key)).toEqual([`signing:${expires}`]), { timeout: 5_000 })
  })

  it('bez powiadomień telefonu, bez znanego podpisu albo w ostatniej dobie – bez powiadomienia o podpisie', async () => {
    const h = await openHost(async () => now + 3 * 24 * H)
    await h.setNotify(false)
    expect(signingIn(planned.at(-1))).toEqual([])
    await h.close()
    planned = []
    const unknown = await openHost(async () => null)
    await unknown.planNotices()
    expect(unknown.signingExpiry).toBeNull()
    expect(signingIn(planned.at(-1))).toEqual([])
    await unknown.close()
    planned = []
    const soon = await openHost(async () => now + 5 * H)
    await soon.planNotices()
    expect(signingIn(planned.at(-1))).toEqual([])
  })

  it('odczyt podpisu zawodzi po powrocie na pierwszy plan: znany termin zostaje (T4670)', async () => {
    const expires = now + 3 * 24 * H
    let fails = false
    const h = await openHost(async () => {
      if (fails) throw new Error('profil nieczytelny')
      return expires
    })
    expect(h.signingExpiry).toBe(expires)
    fails = true
    let told = 0
    h.phoneOut.on(() => told++)
    h.toForeground()
    // The read failed: the date known before stays (Więcej → Telefon and the plan keep it), nothing said as changed.
    await new Promise((r) => setTimeout(r, 0))
    await vi.waitFor(() => expect(told).toBe(0))
    expect(h.signingExpiry).toBe(expires)
  })

  it('odczyt podpisu, który zawodzi, nie zatrzymuje startu', async () => {
    const h = await openHost(async () => {
      throw new Error('profil nieczytelny')
    })
    expect(h.signingExpiry).toBeNull()
  })

  it('bez kopii folderu na telefonie (wylogowany, inny folder): plan dla iOS z samym powiadomieniem o podpisie – także po zmianie terminu (T4738)', async () => {
    let expires = now + 3 * 24 * H
    // The mirror holds no folder (signed out, the copy given up): no folder's notices to keep in iOS's plan.
    const empty = new Vfs(new MemoryPersistence(), { synced: syncedPath })
    await empty.load()
    useVfs(empty)
    const kv = new Map<string, string>()
    host = new PhoneHost({
      version: '1.48.0',
      kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
      notifications: { show: async () => true, plan: async (list) => void planned.push([...list]), onTap: () => undefined, permissionState: async () => 'granted' },
      openUrl: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => 'iphone-a1b2c3',
      signing: async () => expires
    })
    await host.load()
    expect(host.hasFolder()).toBe(false)
    await host.toBackground()
    expect(planned.at(-1)?.map((n) => n.key)).toEqual([`signing:${expires}`])
    // D891: AltStore signed the app again meanwhile – the plan made anew with the new date.
    expires = now + 7 * 24 * H
    host.toForeground()
    await vi.waitFor(() => expect(planned.at(-1)?.map((n) => n.key)).toEqual([`signing:${expires}`]), { timeout: 5_000 })
  })

  it('kopia folderu jest, a folder (jeszcze) nieotwarty: plan iOS nietknięty – jego powiadomienia z poprzedniego planu zostają (T4738)', async () => {
    const kv = new Map<string, string>()
    host = new PhoneHost({
      version: '1.48.0',
      kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
      notifications: { show: async () => true, plan: async (list) => void planned.push([...list]), onTap: () => undefined, permissionState: async () => 'granted' },
      openUrl: async () => undefined,
      now: () => now,
      start,
      log: () => undefined,
      newId: () => 'iphone-a1b2c3',
      signing: async () => now + 3 * 24 * H
    })
    await host.load()
    expect(host.hasFolder()).toBe(true)
    await host.toBackground()
    expect(planned).toEqual([])
  })

  it('linia „Podpis ważny do …”: data i godzina; w ostatniej dobie – ostrzeżenie z AltStore; bez podpisu – brak', () => {
    const at = placeLogical('2026-10-24', 14 * 60 + 30)
    expect(signingLine(at, now)).toEqual({ text: 'Podpis ważny do 24 października, 14:30', soon: false })
    expect(signingLine(at, at - 2 * H)).toEqual({ text: 'Podpis ważny do 24 października, 14:30 – odśwież aplikację w AltStore', soon: true })
    expect(signingLine(at, at + 1)).toEqual({ text: 'Podpis wygasł 24 października, 14:30 – odśwież aplikację w AltStore', soon: true })
    expect(signingLine(null, now)).toBeNull()
  })
})
