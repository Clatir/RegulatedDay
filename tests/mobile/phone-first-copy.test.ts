// P-11 (przegląd telefonu – S-6, V-5; D838, D855) i D851: przerwana pierwsza kopia folderu. Następny start nie otwiera niepełnego
// lustra jak gotowego folderu – wraca ekran pierwszej kopii z postępem i dokańcza ją przed „Dziś”; bez sieci – „Spróbuj ponownie”;
// wznawia się sama po powrocie do aplikacji i po powrocie sieci. Telefon prosi iOS o trwałą pamięć; kopia, która zniknęła z pamięci
// (iOS ją usunął), pobiera się od nowa z komunikatem o możliwej utracie niewysłanych zmian.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { NetworkError } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const REQUESTS = 80

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
let fake: FakeIdb
/** Downloads let through before the connection goes (null – no limit). */
let downloadsLeft: number | null
/** Requests for the delta wait for this gate (null – at once); how many came. */
let deltaGate: Promise<void> | null
let deltaAsked: number
let front: (f: boolean) => void
let online: (() => void) | null
let persist: ReturnType<typeof vi.fn>
/** The data folder's opening fails (the hub's start refused). */
let failStart: boolean
/** Keys of the phone's values whose write fails (Preferences refusing). */
let refuseSet: Set<string>

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: {
      get: async (k) => kv.get(k) ?? null,
      set: async (k, v) => {
        if (refuseSet.has(k)) throw new Error('Preferences: zapis nie powiódł się')
        kv.set(k, v)
      },
      remove: async (k) => void kv.delete(k)
    },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: async () => undefined },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req: HttpRequest) => {
      if (downloadsLeft != null && req.url.includes('/__download/')) {
        if (downloadsLeft <= 0) throw new NetworkError()
        downloadsLeft--
      }
      if (/\/delta(\?|$)/.test(req.url)) {
        deltaAsked++
        if (deltaGate) await deltaGate
      }
      return drive.http(req)
    },
    tokenHttp: drive.http,
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: (cb) => {
      front = cb
    },
    onOnline: (cb) => {
      online = cb
    },
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()

/** The app's modules loaded anew (a start of the app): the same OneDrive, the same `kv`, the same IndexedDB. */
async function boot(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => (failStart ? Promise.reject(new Error('folder jest niedostępny')) : DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } })),
    log: () => undefined,
    newId: () => PHONE
  })
}

async function mirrorRequests(): Promise<number> {
  const fs = await import('../../src/mobile/node/fs')
  return fs.existsSync('/rd/requests') ? fs.readdirSync('/rd/requests').filter((f) => String(f).endsWith('.json')).length : 0
}

async function mirrorHas(rel: string): Promise<boolean> {
  const fs = await import('../../src/mobile/node/fs')
  return fs.existsSync(`/rd/${rel}`)
}

/** Signed in, the folder chosen; its first copy broken off after the first batch of 50 downloads (`rd.json` among them). */
async function brokenFirstCopy(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('signin')
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(1))
  downloadsLeft = 50
  expect(await phone.chooseFolder(state().found![0]!)).toBe(false)
  expect(state().phase).toBe('first-sync')
  expect(state().message).toMatch(/Brak połączenia/)
  expect(host.hasFolder()).toBe(true)
  const fetched = await mirrorRequests()
  expect(fetched).toBeGreaterThan(0)
  expect(fetched).toBeLessThan(REQUESTS)
  // The app closed by iOS (or by the user) – the mirror stored.
  await vi.waitFor(async () => expect(fake.names()).toContain('rd-phone'))
  await new Promise((r) => setTimeout(r, 50))
  downloadsLeft = null
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload: () => undefined }
  persist = vi.fn(async () => true)
  vi.stubGlobal('navigator', { storage: { persist } })
  kv = new Map()
  failStart = false
  refuseSet = new Set()
  downloadsLeft = null
  deltaGate = null
  deltaAsked = 0
  online = null
  fake = new FakeIdb()
  ;(globalThis as { indexedDB?: unknown }).indexedDB = { open: (name: string, version: number) => fake.open(name, version) }
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  // rd.json first (in the first batch of downloads); 80 requests and the computer's presence – a part of them in the second.
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
  for (let i = 0; i < REQUESTS; i++) {
    const id = `sprawa-${String(i).padStart(3, '0')}`
    drive.put(`${A}/requests/${id}.json`, JSON.stringify({ id, title: `Sprawa ${i}` }))
  }
  drive.put(`${A}/.presence/pca.json`, presence('pca', 'idle', at))
  await boot()
}, 60_000)

afterEach(async () => {
  downloadsLeft = null
  deltaGate = null
  try {
    await host.close()
  } catch {
    /* nothing open */
  }
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('P-11: przerwana pierwsza kopia (D838, D855)', () => {
  it('S-6: następny start z siecią – ekran pierwszej kopii (folder nieotwarty), dokończona przed „Dziś”', async () => {
    await brokenFirstCopy()
    let open!: () => void
    deltaGate = new Promise<void>((r) => (open = r))
    deltaAsked = 0
    await boot()
    const started = phone.startPhone(host, platform())
    await vi.waitFor(() => expect(deltaAsked).toBeGreaterThan(0), { timeout: 10_000 })
    const missing = !(await mirrorHas('.presence/pca.json')) || !(await mirrorHas('requests/sprawa-079.json'))
    const seen = { phase: state().phase, hub: host.hub?.status ?? null }
    open()
    deltaGate = null
    expect(missing).toBe(true)
    expect(seen).toEqual({ phase: 'first-sync', hub: null })
    await started
    expect(state().phase).toBe('ready')
    expect(host.hub?.status).toBe('open')
    expect(await mirrorRequests()).toBe(REQUESTS)
  })

  it('V-5: następny start bez sieci – ekran pierwszej kopii z „Brak połączenia”, folder nieotwarty', async () => {
    await brokenFirstCopy()
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(await mirrorRequests()).toBeLessThan(REQUESTS)
    expect({ phase: state().phase, hub: host.hub?.status ?? null, sync: state().sync.state }).toEqual({ phase: 'first-sync', hub: null, sync: 'offline' })
    expect(state().message).toMatch(/Brak połączenia/)
  })

  it('D855: wraca sama po powrocie do aplikacji', async () => {
    await brokenFirstCopy()
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('first-sync')
    drive.offline = false
    front(true)
    await vi.waitFor(() => expect(state().phase).toBe('ready'), { timeout: 10_000 })
    expect(await mirrorRequests()).toBe(REQUESTS)
  })

  it('D855: wraca sama po powrocie sieci (zdarzenie online) – jedna kopia naraz', async () => {
    await brokenFirstCopy()
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('first-sync')
    drive.offline = false
    // The copy held at its delta while the other asks come: one copy runs. Counted before it goes on – the folder opened after it starts
    // the scheduler, whose own first run asks for the delta too (a race with the phase „ready” – T4832).
    let open!: () => void
    deltaGate = new Promise<void>((r) => (open = r))
    deltaAsked = 0
    online!()
    online!()
    front(true)
    await vi.waitFor(() => expect(deltaAsked).toBeGreaterThan(0), { timeout: 10_000 })
    await new Promise((r) => setTimeout(r, 50))
    const asked = deltaAsked
    open()
    deltaGate = null
    expect(asked).toBe(1)
    await vi.waitFor(() => expect(state().phase).toBe('ready'), { timeout: 10_000 })
    expect(await mirrorRequests()).toBe(REQUESTS)
  })

  it('pełna kopia z wcześniejszej wersji (bez znacznika): start otwiera folder od razu, także bez sieci', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await new Promise((r) => setTimeout(r, 50))
    kv.delete('rd.phone.copied')
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(host.hub?.status).toBe('open')
    expect(kv.get('rd.phone.copied')).toBe(state().folder!.id)
  })
})

describe('D851: trwała pamięć i kopia, która zniknęła', () => {
  it('telefon prosi iOS o trwałą pamięć przy starcie', async () => {
    await phone.startPhone(host, platform())
    expect(persist).toHaveBeenCalled()
  })

  it('kopia usunięta przez iOS (pusta pamięć przy znanym folderze): pobrana od nowa, potem komunikat o możliwej utracie zmian', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    expect(state().message).toBeNull()
    await host.close()
    // iOS removed the app's storage (IndexedDB) – Preferences (kv) stay.
    fake = new FakeIdb()
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(await mirrorRequests()).toBe(REQUESTS)
    expect(state().message).toBe(phone.COPY_GONE)
    // Said once: the next start opens without it.
    await host.close()
    await new Promise((r) => setTimeout(r, 50))
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(state().message).toBeNull()
  })

  it('T4717: folder po nowej kopii się nie otworzył (komunikat zajęty) – informacja o zniknięciu kopii czeka i jest przy następnym otwarciu', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await host.close()
    fake = new FakeIdb()
    await boot()
    failStart = true
    await phone.startPhone(host, platform())
    expect(await mirrorRequests()).toBe(REQUESTS)
    expect(state().message).toMatch(/nie otworzył się/)
    // The next start opens the folder: the word of the copy that vanished is said then (never lost unseen).
    await new Promise((r) => setTimeout(r, 50))
    failStart = false
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(state().message).toBe(phone.COPY_GONE)
  })

  it('T4717: folder otwarty dopiero przy ponowieniu huba – wtedy informacja o zniknięciu kopii', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await host.close()
    fake = new FakeIdb()
    await boot()
    failStart = true
    await phone.startPhone(host, platform())
    expect(state().message).toMatch(/nie otworzył się/)
    failStart = false
    // The hub's own retry (every 30 s) opens it.
    expect(await host.hub!.open('/rd')).toBe(true)
    await host.hub!.changed()
    await vi.waitFor(() => expect(state().message).toBe(phone.COPY_GONE))
    expect(kv.has('rd.phone.copyGone')).toBe(false)
  })
})

describe('przegląd scalenia TELN1 (T4800–T4808)', () => {
  /** Signed in, the folder chosen and its first copy made. */
  async function copied(): Promise<void> {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
  }

  it('p. 1: znak pierwszej kopii nie zapisuje się – kopia udana, folder otwarty (nie „pobieranie przerwane”, T4800)', async () => {
    refuseSet.add('rd.phone.copied')
    await copied()
    expect(state()).toMatchObject({ phase: 'ready', message: null })
    expect(host.hub?.status).toBe('open')
  })

  it('p. 1: znak kopii nie zapisuje się przy starcie (kopia z wcześniejszej wersji) – folder otwarty, nie nieudany start (T4800)', async () => {
    await copied()
    await new Promise((r) => setTimeout(r, 50))
    kv.delete('rd.phone.copied')
    refuseSet.add('rd.phone.copied')
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(host.hub?.status).toBe('open')
  })

  it('p. 1: kopia zniknęła, a znak zniknięcia nie zapisuje się – kopia pobrana od nowa, nie nieudany start (T4800)', async () => {
    await copied()
    await host.close()
    fake = new FakeIdb()
    refuseSet.add('rd.phone.copyGone')
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('ready')
    expect(await mirrorRequests()).toBe(REQUESTS)
  })

  it('p. 2: ten sam folder wybrany znowu po przerwanej pierwszej kopii – dokończona przed otwarciem, nie pół lustra jako gotowy folder (T4801)', async () => {
    await brokenFirstCopy()
    phone.changeFolder()
    await vi.waitFor(() => expect(state()).toMatchObject({ phase: 'folder', searching: false, found: [expect.anything()] }))
    let open!: () => void
    deltaGate = new Promise<void>((r) => (open = r))
    deltaAsked = 0
    const chosen = phone.chooseFolder(state().found![0]!)
    await vi.waitFor(() => expect(deltaAsked).toBeGreaterThan(0), { timeout: 10_000 })
    const seen = { phase: state().phase, hub: host.hub?.status ?? null }
    open()
    deltaGate = null
    expect(seen).toEqual({ phase: 'first-sync', hub: null })
    expect(await chosen).toBe(true)
    expect(state().phase).toBe('ready')
    expect(await mirrorRequests()).toBe(REQUESTS)
  })

  it('p. 3: wylogowanie zdejmuje znak pierwszej kopii, zanim czyści lustro – przerwane w połowie nie daje fałszywego „usunął ją iOS” (T4802)', async () => {
    await copied()
    expect(kv.get('rd.phone.copied')).toBe(state().folder!.id)
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    const reset = Vfs.prototype.reset
    const markAtReset: boolean[] = []
    vi.spyOn(Vfs.prototype, 'reset').mockImplementation(function (this: InstanceType<typeof Vfs>) {
      markAtReset.push(kv.has('rd.phone.copied'))
      return reset.call(this)
    })
    await phone.signOut()
    expect(markAtReset).toEqual([false])
  })

  it('p. 9: po pierwszej kopii linia trzyma jej godzinę – start synchronizacji folderu nie gubi „Zsynchronizowano o …” (T4808)', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(1))
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    const starts = vi.spyOn(SyncScheduler.prototype, 'start')
    const times: Array<string | null> = []
    const off = phone.usePhone.subscribe((s, prev) => {
      if (s.sync !== prev.sync && s.sync.state !== 'syncing') times.push(s.sync.lastSync)
    })
    expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
    await vi.waitFor(() => expect(starts).toHaveBeenCalled())
    await phone.syncNow()
    off()
    const copiedAt = times.findIndex((t) => t != null)
    expect(copiedAt).toBeGreaterThanOrEqual(0)
    expect(times.slice(copiedAt)).not.toContain(null)
  })
})
