// P-1 (review of the phone, FV-1): the phone's IndexedDB lost for good (every transaction of every connection fails – WebKit's
// network process gone, 273827/277615): a change made after the return still goes to OneDrive (D834 – the push goes when the
// storage refuses), then the red bar asks for a restart; a storage that works again takes it away. A storage that did not
// open at the start is said at once. Real phone.ts and idb.ts over FakeIdb.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { IdbVfsPersistence, openPhoneDb } from '../../src/mobile/vfs/idb'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const TITLE = 'Kupić baterie po powrocie'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
let front: (f: boolean) => void
let idb: FakeIdb
/** The network process died: every transaction on the connection held since the start fails (WebKit 277615). */
let lost = false

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: async () => undefined },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req: HttpRequest) => drive.http(req),
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: (cb) => {
      front = cb
    },
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()
const deltas = () => drive.log.filter((l) => /\/delta$/.test(l)).length
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))
/** The red bars shown: the connecting screens' message and the storage's own bar (D834). */
const bars = () => [state().message, state().storageBar]
/** No run of the sync under way (the runs a change asked for 1,5 s later – done too). */
const quiet = async () => {
  await tick(1600)
  await vi.waitFor(() => expect(state().sync.state).not.toBe('syncing'), { timeout: 10_000 })
}

async function load(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => PHONE
  })
}

const onDrive = (text: string) => drive.files(A).some((f) => (drive.read(`${A}/${f}`) ?? '').includes(text))
async function inDb(text: string): Promise<boolean> {
  const rows = await new IdbVfsPersistence(await openPhoneDb(undefined, idb as unknown as IDBFactory)).load()
  const dec = new TextDecoder()
  return rows.some((r) => !!r.data && dec.decode(r.data).includes(text))
}

beforeAll(async () => {
  // The fake database's class: its transactions fail once the connection is lost.
  const probe = new FakeIdb()
  const r = probe.open('probe', 1) as unknown as { result: object }
  await tick()
  const proto = Object.getPrototypeOf(r.result) as { transaction: (...a: unknown[]) => unknown }
  const orig = proto.transaction
  proto.transaction = function (this: unknown, ...a: unknown[]) {
    if (lost) throw Object.assign(new Error('Connection to Indexed Database server lost. Refresh the page to try again'), { name: 'UnknownError' })
    return orig.apply(this, a)
  }
})

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: vi.fn() }
  idb = new FakeIdb()
  ;(globalThis as { indexedDB?: unknown }).indexedDB = idb
  lost = false
  kv = new Map()
  drive = new FakeDrive()
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  drive.put(`${A}/.presence/pca.json`, presence('pca', 'idle', Date.now() - 3 * 3_600_000))
  await load()
}, 60_000)

afterEach(async () => {
  lost = false
  try {
    if (state().phase !== 'starting') await phone.signOut()
  } catch {
    /* nothing */
  }
  await host.close()
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('P-1 (FV-1): połączenie z IndexedDB zerwane w tle', () => {
  /** Connected, to the background (everything sent), the storage lost for good, back in front: a task added. */
  async function addedAfterLoss(): Promise<{ ok: boolean }> {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await settled()
    // The mirror really is in the (fake) IndexedDB.
    expect(await inDb('"settings"')).toBe(true)

    // To the background: everything kept and sent; iOS then kills WebKit's network process.
    const before = deltas()
    front(false)
    await vi.waitFor(() => expect(deltas()).toBeGreaterThan(before))
    await settled()
    await tick(50)
    lost = true

    // Back in front: the user adds a task – the screen takes it.
    front(true)
    const added = await host.api.quickAdd(TITLE)
    // A run or two (the change's and the user's „now”).
    await phone.syncNow().catch(() => undefined)
    await tick(2000)
    await phone.syncNow().catch(() => undefined)
    return added
  }

  it('zmiana po powrocie idzie na OneDrive albo zostaje w bazie po ponownym starcie', async () => {
    const added = await addedAfterLoss()
    const sent = onDrive(TITLE)
    // iOS kills the app (or the user closes it after the error): a new start with a working connection.
    lost = false
    const kept = await inDb(TITLE)
    expect(added.ok).toBe(true)
    // Either sent or kept – otherwise the change is gone.
    expect(sent || kept, `zmiana „${TITLE}” zginęła: nie ma jej ani na OneDrive, ani w IndexedDB`).toBe(true)
  }, 60_000)

  it('D834: pamięć nie wraca – zmiany idą na OneDrive, potem czerwony pasek „zamknij i otwórz”; pamięć działa znowu – pasek znika', async () => {
    await addedAfterLoss()
    expect(onDrive(TITLE)).toBe(true)
    const sync = state().sync
    expect(sync).toMatchObject({ state: 'error', pending: 0 })
    expect(sync.message).toMatch(/^Pamięć telefonu/)
    expect(bars()).toContain(phone.STORAGE_RESTART)
    // The storage works again (a new connection): the next run keeps what memory has, the bar goes.
    lost = false
    await phone.syncNow()
    expect(state().sync.state).toBe('idle')
    expect(bars()).toEqual([null, null])
    expect(await inDb(TITLE)).toBe(true)
  }, 60_000)

  it('pamięć odcięta, a przebieg dotarł do OneDrive (zmiana wysłana): telefon łączy się z OneDrive – bez linii „nie łączy się” (D868, przegląd scalenia TELN1, T4803)', async () => {
    await addedAfterLoss()
    expect(onDrive(TITLE)).toBe(true)
    expect(state().sync.state).toBe('error')
    expect(host.online).toBe(true)
    // A change made here before the next run: its status between the runs (`kick` – still „error”) says nothing of the connection (T4820).
    expect(state().sync.pending).toBe(0)
    expect((await host.api.quickAdd('Druga zmiana po powrocie')).ok).toBe(true)
    expect(state().sync).toMatchObject({ state: 'error', pending: expect.any(Number) })
    expect(state().sync.pending).toBeGreaterThan(0)
    expect(host.online).toBe(true)
    // The storage back, the connection gone: the run that found no connection says so – the line of the connection may come.
    lost = false
    drive.offline = true
    await phone.syncNow()
    expect(state().sync.state).toBe('offline')
    expect(host.online).toBe(false)
  }, 60_000)

  it('pamięć nie otworzyła się przy starcie: lustro w pamięci od razu ze stałym banerem D896 – bez paska D834 obok (T4779)', async () => {
    delete (globalThis as { indexedDB?: unknown }).indexedDB
    await phone.startPhone(host, platform())
    expect(state().memoryOnly).toBe(true)
    expect(bars()).toEqual([null, null])
  })
})

describe('D834: pasek pamięci obok innych komunikatów', () => {
  async function connected(): Promise<void> {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await settled()
    await quiet()
  }

  it('pamięć nie otworzyła się przy starcie: baner D896 zostaje po zalogowaniu i otwarciu folderu, pasek D834 nie dochodzi (T4779)', async () => {
    delete (globalThis as { indexedDB?: unknown }).indexedDB
    await phone.startPhone(host, platform())
    expect(state().memoryOnly).toBe(true)
    expect(await phone.signIn()).toBe(true)
    expect(state().memoryOnly).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    expect(state().phase).toBe('ready')
    await settled()
    expect(state().memoryOnly).toBe(true)
    expect(state().storageBar).toBeNull()
  }, 60_000)

  it('inny komunikat stoi: pasek pamięci go nie zastępuje ani nie gasi', async () => {
    await connected()
    const OTHER = 'Folder danych nie otworzył się.'
    phone.usePhone.setState({ message: OTHER })
    lost = true
    expect((await host.api.quickAdd(TITLE)).ok).toBe(true)
    await phone.syncNow().catch(() => undefined)
    await quiet()
    await phone.syncNow().catch(() => undefined)
    await quiet()
    expect(state().sync).toMatchObject({ state: 'error', pending: 0 })
    expect(bars()).toEqual([OTHER, phone.STORAGE_RESTART])
    lost = false
    await phone.syncNow()
    await quiet()
    expect(bars()).toEqual([OTHER, null])
  }, 60_000)

  it('pamięć odcięta, a zauważa to tylko stan synchronizacji (nic nie czeka, żaden zapis lustra): pasek', async () => {
    await connected()
    lost = true
    await phone.syncNow()
    await quiet()
    expect(state().sync.state).toBe('error')
    expect(bars()).toContain(phone.STORAGE_RESTART)
  }, 60_000)

  it('stan synchronizacji nie wczytał się, bo pamięć odcięta: komunikat pamięci (bez „Stan synchronizacji…” przed nim)', async () => {
    await connected()
    // iOS ends the app; the next start finds the storage working for the mirror's load, then lost before the sync's state.
    await host.close()
    await load()
    const plat = platform()
    const get = plat.kv.get
    plat.kv.get = async (k) => {
      if (k === 'rd.phone.folder') lost = true
      return get(k)
    }
    await phone.startPhone(host, plat)
    await phone.syncNow()
    await quiet()
    expect(state().sync.message).toMatch(/^Pamięć telefonu/)
    expect(bars()).toContain(phone.STORAGE_RESTART)
  }, 60_000)

  it('stan synchronizacji nie wczytał się, bo pamięć odcięta: zmiana zrobiona tutaj i tak idzie na OneDrive (D834)', async () => {
    await connected()
    await host.close()
    await load()
    const plat = platform()
    const get = plat.kv.get
    plat.kv.get = async (k) => {
      if (k === 'rd.phone.folder') lost = true
      return get(k)
    }
    await phone.startPhone(host, plat)
    expect((await host.api.quickAdd(TITLE)).ok).toBe(true)
    await phone.syncNow().catch(() => undefined)
    await quiet()
    expect(state().sync.message).toMatch(/^Pamięć telefonu/)
    expect(onDrive(TITLE)).toBe(true)
  }, 60_000)

  it('zapis lustra nieudany między przebiegami, potem zmiana bez niczego do wysłania (obecność): pasek, nie „pamięć znowu działa”', async () => {
    await connected()
    const fs = await import('../../src/mobile/node/fs')
    const own = `/rd/.presence/${PHONE}.json`
    const told = () => vi.mocked(console.error).mock.calls.filter((c) => c[0] === 'pamięć telefonu nie zapisała zmian').length
    lost = true
    fs.writeFileSync(own, presence(PHONE, 'used', Date.now()))
    await vi.waitFor(() => expect(told()).toBeGreaterThan(0))
    await tick(20)
    // A change not counted as waiting (the phone's presence): the line's update is no run that went through.
    fs.writeFileSync(own, presence(PHONE, 'used', Date.now() + 1))
    expect(state().sync).toMatchObject({ state: 'idle', pending: 0 })
    expect(bars()).toContain(phone.STORAGE_RESTART)
  }, 60_000)
})
