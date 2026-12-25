// The phone's start and connection (TEL3, `phone.ts`) over the fake OneDrive: the folder chosen again or another one, the
// background and the front in a quick switch, signing out while the sync runs, signing in again with `/me` unreadable, a
// folder opened by the hub's retry, the sync's state that would not load (review TEL3, round 1).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { HttpRequest } from '../../src/mobile/sync/http'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'
import { FRONT_ASK_EVERY_MS } from '../../src/mobile/sync/scheduler'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let host: PhoneHost
let front: (f: boolean) => void
/** Requests to OneDrive matching `holdMatch` (`<method> <url>`) wait for `hold`. */
let hold: Promise<void> | null
let holdMatch: RegExp
let held: number
/** The plan of notices given to iOS waits for it (null – at once). */
let planGate: Promise<void> | null
let plans: number
/** The folder's start fails (the hub retries by itself). */
let startFails: boolean
let reload: ReturnType<typeof vi.fn>

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: {
      show: async () => true,
      plan: async () => {
        plans++
        if (planGate) await planGate
      },
      onTap: () => undefined,
      permissionState: async () => 'granted',
      permission: async () => true,
      clearDelivered: async () => undefined
    },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req: HttpRequest) => {
      if (hold && holdMatch.test(`${req.method} ${req.url}`)) {
        held++
        await hold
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
    clientId: CLIENT
  }
}

/** A gate for the requests matching `match`; its opening. */
function holdRequests(match: RegExp): () => void {
  let open!: () => void
  hold = new Promise<void>((r) => (open = r))
  holdMatch = match
  held = 0
  return () => {
    hold = null
    open()
  }
}

const state = () => phone.usePhone.getState()
const deltas = () => drive.log.filter((l) => /\/delta$/.test(l)).length
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
const presenceOn = (folder: string) => JSON.parse(drive.read(`${folder}/${paths.presence(PHONE)}`) ?? 'null') as { state: string } | null

async function signedIn(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('signin')
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
}

const foundAt = (path: string) => state().found!.find((f) => f.path === path)!

/** Signed in, the folder `path` chosen and open, its first sync through. */
async function connect(path = A): Promise<void> {
  await signedIn()
  expect(await phone.chooseFolder(foundAt(path))).toBe(true)
  expect(state().phase).toBe('ready')
  await settled()
}

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  reload = vi.fn()
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined }
  ;(globalThis as { location?: unknown }).location = { reload }
  // The phone's IndexedDB (without it the mirror lives in memory and the red bar asks for a restart – D834).
  ;(globalThis as { indexedDB?: unknown }).indexedDB = new FakeIdb()
  kv = new Map()
  hold = null
  holdMatch = /$^/
  held = 0
  planGate = null
  plans = 0
  startFails = false
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  phone = await import('../../src/mobile/phone')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  host = new PhoneHost({
    version: '1.48.0',
    kv: platform().kv,
    notifications: platform().notifications,
    openUrl: async () => undefined,
    // The folder's own checks only when a test asks (`check`).
    start: (o: ServiceOptions) => (startFails ? Promise.reject(new Error('folder jest niedostępny')) : DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } })),
    log: () => undefined,
    newId: () => PHONE,
    // Read at every call, not once: a test that fakes `Date` (the night's quiet of the bar) is followed.
    now: () => Date.now()
  })
}, 60_000)

afterEach(async () => {
  hold = null
  try {
    if (state().phase !== 'starting') await phone.signOut()
  } catch {
    /* a test that left no phone to sign out */
  }
  await host.close()
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('telefon: start i połączenie (przegląd TEL3)', () => {
  it('przebieg z interwału: „Synchronizacja…” w stanie telefonu dopiero po sekundzie; „Synchronizuj teraz” – od razu (D881, X-21)', async () => {
    await connect()
    const release = holdRequests(/\/delta/)
    await vi.advanceTimersByTimeAsync(30_000)
    await vi.waitFor(() => expect(held).toBe(1))
    expect(state().sync.state).toBe('idle')
    await vi.waitFor(() => expect(state().sync.state).toBe('syncing'), { timeout: 5000 })
    release()
    await settled()
    const release2 = holdRequests(/\/delta/)
    const asked = phone.syncNow()
    await vi.waitFor(() => expect(held).toBe(1))
    expect(state().sync.state).toBe('syncing')
    release2()
    await asked
  })

  it('pyta OneDrive co 10 s na pierwszym planie (D1061, T6083)', async () => {
    await connect()
    front(false)
    await settled()
    // The interval of the front set at the return (counting the runs is a race with a run of a change: the tick in a run is skipped).
    const every = vi.spyOn(globalThis, 'setInterval')
    front(true)
    await settled()
    expect(every.mock.calls.map((c) => c[1])).toContain(FRONT_ASK_EVERY_MS)
    expect(FRONT_ASK_EVERY_MS).toBe(10_000)
    // And it asks: a tick with no run under way reaches OneDrive.
    const asks = () => drive.log.filter((l) => /\/delta/.test(l)).length
    const before = asks()
    await vi.waitFor(async () => {
      await vi.advanceTimersByTimeAsync(FRONT_ASK_EVERY_MS)
      expect(asks()).toBeGreaterThan(before)
    }, { timeout: 10_000 })
  })

  it('powrót na pierwszy plan: „Sprawdzam zmiany…” od razu, do końca pierwszego przebiegu; następny z interwału – trzymany jak dotąd (D1061)', async () => {
    await connect()
    front(false)
    await settled()
    const release = holdRequests(/\/delta/)
    front(true)
    await vi.waitFor(() => expect(held).toBe(1))
    expect(state().sync).toMatchObject({ state: 'syncing', checking: true })
    release()
    await settled()
    expect(state().sync.checking).toBeUndefined()
    const release2 = holdRequests(/\/delta/)
    await vi.advanceTimersByTimeAsync(10_000)
    await vi.waitFor(() => expect(held).toBe(1))
    expect(state().sync.state).toBe('idle')
    release2()
    await settled()
  })

  it('szybko tło i z powrotem: koniec wysyłania „przed tłem” nie zatrzymuje synchronizacji pierwszego planu', async () => {
    await connect()
    const before = deltas()
    const release = holdRequests(/\/delta/)
    front(false)
    await vi.waitFor(() => expect(held).toBe(1))
    front(true)
    release()
    // The background's run and the front's one asked for meanwhile (a change's run may come too – the presence „used”).
    await vi.waitFor(() => expect(deltas()).toBeGreaterThanOrEqual(before + 2))
    await settled()
    // Every 30 s in front – the asking goes on (a stopped scheduler asks nothing, not even for a change).
    const after = deltas()
    await vi.advanceTimersByTimeAsync(30_000)
    await vi.waitFor(() => expect(deltas()).toBeGreaterThan(after))
  })

  it('inny folder, gdy zmiany telefonu nie mogą iść na OneDrive: najpierw pytanie z liczbą; potwierdzenie – kopia znika', async () => {
    await connect()
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    drive.offline = true
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
    const other = foundAt(B)
    expect(await phone.chooseFolder(other)).toBe(false)
    expect(state().discard).toEqual({ id: other.id, pending: phone.pendingChanges() })
    // Nothing gone yet: the folder open, its copy and its changes on the phone.
    expect(state().folder?.path).toBe(A)
    expect(host.hasFolder()).toBe(true)
    expect(host.hub?.status).toBe('open')
    // Confirmed: the copy goes (the first copy of the other one waits for the connection).
    expect(await phone.chooseFolder(other, { discard: true })).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', discard: null, folder: { path: B } })
    expect(host.hasFolder()).toBe(false)
    drive.offline = false
    expect(await phone.retryFirstSync()).toBe(true)
  })

  it('OneDrive Personal (identyfikatory w dwóch wielkościach liter, delta bez linków): pierwsza kopia i otwarcie folderu (T4373, T4374)', async () => {
    drive.personal = true
    await connect()
    expect(host.hasFolder()).toBe(true)
    expect(state().folder?.path).toBe(A)
  })

  it('pierwsza kopia przeszła cała, a bez rd.json: ponowienie zaczyna od nowa, nie od zapamiętanej delty (T4375)', async () => {
    await signedIn()
    const rd = drive.find(`${A}/rd.json`)!.id
    drive.hiddenFromDelta.add(rd)
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    expect(state().message).toMatch(/nie ma pliku rd\.json/)
    expect(host.hasFolder()).toBe(false)
    // OneDrive unchanged since: only a copy started anew brings the file.
    drive.hiddenFromDelta.delete(rd)
    expect(await phone.retryFirstSync()).toBe(true)
    expect(host.hasFolder()).toBe(true)
    expect(state().phase).toBe('ready')
  })

  it('pierwsza kopia bez rd.json, a w kopii zmiana telefonu: ponowienie niczego nie czyści, folder przychodzi (przegląd T4375)', async () => {
    await signedIn()
    const rd = drive.find(`${A}/rd.json`)!.id
    drive.hiddenFromDelta.add(rd)
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    const fs = await import('../../src/mobile/node/fs')
    fs.mkdirSync('/rd/requests', { recursive: true })
    fs.writeFileSync('/rd/requests/z-telefonu.json', '{"id":"z-telefonu"}')
    drive.hiddenFromDelta.delete(rd)
    expect(await phone.retryFirstSync()).toBe(true)
    expect(fs.existsSync('/rd/requests/z-telefonu.json')).toBe(true)
    expect(host.hasFolder()).toBe(true)
  })

  it('rd.json na liście, ale OneDrive go nie dał: powód odmowy, nie „sprawdź folder na komputerze” (przegląd T4374)', async () => {
    await signedIn()
    const rd = drive.find(`${A}/rd.json`)!.id
    drive.failWhen(new RegExp(`^GET /__download/${rd}$`), 403, 10)
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    expect(state().message).toMatch(/^Nie udało się pobrać rd\.json: OneDrive odmówił dostępu/)
  })

  it('folder zapamiętany z identyfikatorem wielkimi literami i ten sam z listy: powrót do niego, bez nowej kopii (T4373)', async () => {
    await connect()
    const folder = state().folder!
    phone.usePhone.setState({ folder: { ...folder, id: folder.id.toUpperCase() } })
    const phases: string[] = []
    const off = phone.usePhone.subscribe((s, prev) => s.phase !== prev.phase && phases.push(s.phase))
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect(await phone.chooseFolder(foundAt(A))).toBe(true)
    off()
    // Back to it – no first copy (`first-sync`) over a cleared mirror.
    expect(phases).toEqual(['folder', 'ready'])
    expect(host.hub?.status).toBe('open')
  })

  it('inny folder: zmiany telefonu i jego obecność „closed” idą na OneDrive starego folderu, zanim kopia zniknie', async () => {
    await connect()
    await host.check()
    await phone.syncNow()
    expect(['used', 'idle']).toContain(presenceOn(A)?.state)
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    expect(await phone.chooseFolder(foundAt(B))).toBe(true)
    expect(presenceOn(A)?.state).toBe('closed')
    expect(drive.files(A).some((f) => f.startsWith('requests/'))).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: B } })
  })

  it('ten sam folder wybrany jeszcze raz: powrót do niego, bez drugiej pierwszej kopii; „Wróć” z ekranu folderu', async () => {
    await connect()
    const phases: string[] = []
    const off = phone.usePhone.subscribe((s, prev) => s.phase !== prev.phase && phases.push(s.phase))
    phone.changeFolder()
    expect(state().back).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect(await phone.chooseFolder(foundAt(A))).toBe(true)
    expect(phases).toEqual(['folder', 'ready'])
    phone.changeFolder()
    phone.backToFolder()
    expect(state()).toMatchObject({ phase: 'ready', back: false })
    off()
    expect(host.hub?.status).toBe('open')
  })

  it('wylogowanie w trakcie przebiegu synchronizacji: czeka na jego koniec – nic z niego nie wraca do wyczyszczonej kopii', async () => {
    await connect()
    drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [], zmiana: 1 }))
    const release = holdRequests(/\/delta/)
    void phone.syncNow()
    await vi.waitFor(() => expect(held).toBe(1))
    // The phone's own timers by hand: signing out goes as far as it can while the run waits for OneDrive.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    let done = false
    const out = phone.signOut().then(() => (done = true))
    for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(100)
    expect(done).toBe(false)
    expect(host.hasFolder()).toBe(true)
    release()
    for (let i = 0; i < 200 && !done; i++) await vi.advanceTimersByTimeAsync(100)
    await out
    expect(host.hasFolder()).toBe(false)
    expect(reload).toHaveBeenCalledOnce()
    // The timers of the other tests again (the phone's IndexedDB answers in the next turn).
    vi.useRealTimers()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  })

  it('ponowne logowanie z folderem, gdy /me nie odpowiada: odmowa „spróbuj ponownie”, konto nie zgadywane', async () => {
    await connect()
    const saved = kv.get('rd.phone.auth')
    drive.userId = 'user-2'
    drive.failWhen(/^GET \/me$/, 403, 5)
    expect(await phone.signIn()).toBe(false)
    expect(state().message).toMatch(/spróbuj ponownie/)
    expect(kv.get('rd.phone.auth')).toBe(saved)
  })

  it('folder, który nie otworzył się od razu, a otworzył przy ponowieniu huba: czerwony komunikat znika', async () => {
    startFails = true
    await signedIn()
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    expect(state()).toMatchObject({ phase: 'ready', message: expect.stringMatching(/Folder danych nie otworzył się/) })
    startFails = false
    expect(await host.hub!.open('/rd')).toBe(true)
    await vi.waitFor(() => expect(state().message).toBeNull())
  })

  it('stan synchronizacji nie wczytał się: błąd zamiast „zsynchronizowano”; następny przebieg wczytuje go od nowa', async () => {
    const { SyncEngine } = await import('../../src/mobile/sync/engine')
    const init = SyncEngine.prototype.init
    let calls = 0
    vi.spyOn(SyncEngine.prototype, 'init').mockImplementation(function (this: InstanceType<typeof SyncEngine>) {
      // The first copy's engine first, then the open folder's (its first read, the first run's read again).
      calls++
      return calls === 2 || calls === 3 ? Promise.reject(new Error('baza zablokowana')) : init.call(this)
    })
    await signedIn()
    expect(await phone.chooseFolder(foundAt(A))).toBe(true)
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'error', message: 'Stan synchronizacji nie wczytał się: baza zablokowana' }))
    expect(calls).toBe(3)
    // „Synchronizuj teraz”: read again, then the run.
    await phone.syncNow()
    expect(state().sync).toMatchObject({ state: 'idle', message: null })
    expect(calls).toBe(4)
  })

  it('tło w trakcie wylogowania: wysłanie „przed tłem” nie idzie zatrzymanym harmonogramem do czyszczonej kopii (przegląd TEL3, runda 2)', async () => {
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    const stop = SyncScheduler.prototype.stop
    const stopped = new Set<InstanceType<typeof SyncScheduler>>()
    vi.spyOn(SyncScheduler.prototype, 'stop').mockImplementation(function (this: InstanceType<typeof SyncScheduler>) {
      stopped.add(this)
      return stop.call(this)
    })
    await connect()
    let open!: () => void
    planGate = new Promise<void>((r) => (open = r))
    const before = plans
    // Going to the background: the plan of notices for iOS waits – the background's send comes after it.
    front(false)
    await vi.waitFor(() => expect(plans).toBe(before + 1))
    const out = phone.signOut()
    // The sync stopped, the folder closing (its plan for iOS waits for the one on its way).
    await vi.waitFor(() => expect(host.hub).toBeNull())
    const d0 = deltas()
    open()
    await out
    // Whatever run the stopped schedulers still had ends now.
    for (const s of stopped) await stop.call(s)
    // Only the last run of signing out (the presence „closed”); nothing over the cleared copy.
    expect(deltas()).toBe(d0 + 1)
    expect(host.hasFolder()).toBe(false)
  })

  it('inny folder: zmiana zrobiona w trakcie trwającego przebiegu idzie z przebiegiem zamówionym – bez fałszywego pytania (przegląd TEL3, runda 2)', async () => {
    await connect()
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    const release = holdRequests(/^PUT .*:\/content/)
    void phone.syncNow()
    await vi.waitFor(() => expect(held).toBe(1))
    expect((await host.api.quickAdd('Kupić mleko')).ok).toBe(true)
    const chosen = phone.chooseFolder(foundAt(B))
    release()
    expect(await chosen).toBe(true)
    expect(state()).toMatchObject({ discard: null, phase: 'ready', folder: { path: B } })
    expect(drive.files(A).filter((f) => f.startsWith('requests/'))).toHaveLength(2)
  })

  it('inny folder bez sieci, gdy czeka tylko obecność telefonu: bez pytania o utratę zmian (przegląd TEL3, runda 2)', async () => {
    await connect()
    // The first presence of the day (D822) is a line of the phone's log – data the computers need, sent by the next run.
    await phone.syncNow()
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    drive.offline = true
    await host.folder()!.presence.tick(true)
    expect(phone.pendingChanges()).toBe(0)
    expect(await phone.chooseFolder(foundAt(B))).toBe(false)
    // Nothing of the user's to lose: the copy goes, the first copy of the other one waits for the connection.
    expect(state()).toMatchObject({ discard: null, phase: 'first-sync', folder: { path: B } })
  })

  it('liczba niewysłanych zmian jedna: linia synchronizacji liczy jak pytanie przed innym folderem – bez obecności telefonu (przegląd TEL3, runda 3)', async () => {
    await connect()
    // The first presence of the day (D822) is a line of the phone's log – data the computers need, sent by the next run.
    await phone.syncNow()
    drive.offline = true
    // Only the phone's own presence waits: no change of the user's.
    await host.folder()!.presence.tick(true)
    await phone.syncNow()
    expect(state().sync.state).toBe('offline')
    expect(phone.pendingChanges()).toBe(0)
    expect(state().sync.pending).toBe(0)
    // A change of the user's: both count it.
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await phone.syncNow()
    expect(phone.pendingChanges()).toBeGreaterThan(0)
    expect(state().sync.pending).toBe(phone.pendingChanges())
  })

  it('ponowne logowanie z ekranu folderu (zmiany czekały na logowanie): zostaje na wyborze folderu, pytanie zdjęte (przegląd TEL3, runda 2)', async () => {
    await connect()
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    phone.usePhone.setState({ discard: { id: foundAt(B).id, pending: 2 } })
    expect(await phone.signIn()).toBe(true)
    expect(state()).toMatchObject({ phase: 'folder', discard: null, back: true })
    expect(host.hub?.status).toBe('open')
  })

  it('folder, który nie otworzył się: „Inny folder” → „Wróć” i ten sam folder wybrany jeszcze raz zostawiają komunikat (przegląd TEL3, runda 2)', async () => {
    startFails = true
    await signedIn()
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    const message = state().message
    expect(message).toMatch(/Folder danych nie otworzył się/)
    phone.changeFolder()
    expect(state().back).toBe(true)
    phone.backToFolder()
    expect(state()).toMatchObject({ phase: 'ready', message })
    phone.changeFolder()
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    await phone.chooseFolder(foundAt(A))
    expect(state()).toMatchObject({ phase: 'ready', message })
  })

  it('szablon z rutyną, której pliku nie ma: „usunięta” dopiero po całej synchronizacji 10 minut po pierwszym braku – nie bez sieci ani z plikiem, którego OneDrive odmówił (T6899)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true })
    const block = { id: 'poranek', categoryId: 'rutyny', startMin: 540, durationMin: 30, origin: 'template', routine: 'r1' }
    drive.put(`${A}/${paths.record('template', 't1')}`, JSON.stringify({ schema: 1, id: 't1', name: 'T', dayType: 'zwykly', weekdays: [], archived: false, versions: { '2026-01-01': { blocks: [block] } } }))
    await connect()
    await phone.syncNow()
    const gone = async () => (await host.api.dataView()).gone
    expect(await gone()).toEqual([])
    vi.setSystemTime(Date.now() + 11 * 60_000)
    expect(await gone(), 'no sync since').toEqual([])
    drive.offline = true
    await phone.syncNow()
    expect(await gone(), 'no network').toEqual([])
    drive.offline = false
    drive.put(`${A}/${paths.record('routine', 'r1')}`, JSON.stringify({ schema: 1, id: 'r1', name: 'Poranna', normal: [], worse: [], archived: false }))
    drive.failWhen(/content|download/i, 423, 1000)
    await phone.syncNow()
    expect(state().sync.failed.map((f) => f.rel)).toEqual([paths.record('routine', 'r1')])
    expect(await gone(), 'the file refused').toEqual([])
    drive.remove(`${A}/${paths.record('routine', 'r1')}`)
    await phone.syncNow()
    expect(state().sync.failed).toEqual([])
    expect(await gone()).toEqual([paths.record('routine', 'r1')])
    // Another folder: its syncs say nothing of this one.
    expect(host.syncedAt).not.toBeNull()
    await phone.signOut()
    expect(host.syncedAt).toBeNull()
  })

  it('linia „Telefon nie łączy się teraz z OneDrive” zamknięta „×”: ponowienie, które nie dotarło do OneDrive, jej nie przywraca (D868, przegląd TELN3)', async () => {
    // The bar leaves the sync lines out at night (`syncView`; T4772): the clock stands at noon of today, whatever the time of the run (it goes on from there).
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], now: noon, shouldAdvanceTime: true })
    await connect()
    // The scheduler's own start (after the sync's state is read – slower since TELN1's engine reads more of it) asks a run of its own:
    // two runs asked for here leave none of it for the offline run below (T4781).
    await phone.syncNow()
    await phone.syncNow()
    const line = async () => (await host.api.widget()).lines.find((l) => l.id === 'sync:onedrive')
    drive.offline = true
    await phone.syncNow()
    expect(state().sync.state).toBe('offline')
    await host.widget!.refresh()
    expect((await line())?.text).toBe('Telefon nie łączy się teraz z OneDrive')
    await host.api.widgetAction('line', 'sync:onedrive|close')
    expect(await line()).toBeUndefined()
    // A retry while the connection is still down: its run („syncing”) has not reached OneDrive yet.
    const open = holdRequests(/./)
    const retry = phone.syncNow()
    await vi.waitFor(() => expect(state().sync.state).toBe('syncing'))
    const during = host.online
    await host.widget!.refresh()
    open()
    await retry
    expect(during, 'a run still without the connection is not „online”').toBe(false)
    expect(state().sync.state).toBe('offline')
    await host.widget!.refresh()
    expect(await line(), 'closed – a failed retry is no connection back').toBeUndefined()
    // Only a run that ended well reached OneDrive.
    drive.offline = false
    await phone.syncNow()
    expect(state().sync.state).toBe('idle')
    expect(host.online).toBe(true)
    await host.widget!.refresh()
    drive.offline = true
    await phone.syncNow()
    await host.widget!.refresh()
    expect((await line())?.text, 'the connection came back and went again: the line again').toBe('Telefon nie łączy się teraz z OneDrive')
  })

  it('logowanie wygasło poza przebiegiem harmonogramu („Inny folder” szuka folderów, pierwsza kopia): stan „auth” – baner i przyciski „Zaloguj ponownie” (D867, przegląd TELN3, T4776)', async () => {
    await connect()
    // The scheduler's own first run (started with the folder) ends before the refusal: still under way, it went through with the token
    // of before and its „idle” came after the search's „auth” (CI, T4850) – drained as in T4781.
    await phone.syncNow()
    await phone.syncNow()
    // The account's refresh token is revoked: the next token cannot be renewed.
    drive.refresh.clear()
    drive.token = 'token-revoked'
    phone.changeFolder()
    await vi.waitFor(() => expect(state().searching).toBe(false))
    expect(state().message).toBe('Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.')
    expect(state().sync.state, 'the state the sign-in banner and the buttons read').toBe('auth')
    // Signed in again: the state goes, the folder's screen goes on.
    drive.refresh.set('refresh-1', 'token-1')
    drive.token = 'token-1'
    expect(await phone.signIn()).toBe(true)
    expect(state().sync.state).not.toBe('auth')
  })

  it('pierwsza kopia przerwana wygasłym logowaniem: stan „auth” (nie „error”) – przycisk „Zaloguj ponownie” zamiast ponowienia (D867, T4776)', async () => {
    await signedIn()
    drive.refresh.clear()
    drive.token = 'token-revoked'
    expect(await phone.chooseFolder(foundAt(A))).toBe(false)
    expect(state().sync.state).toBe('auth')
    expect(state().message).toBe('Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.')
  })

  it('synchronizacja zastąpiona przed wczytaniem stanu (wylogowanie): nie rusza potem sama', async () => {
    const { SyncEngine } = await import('../../src/mobile/sync/engine')
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    const init = SyncEngine.prototype.init
    let calls = 0
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    vi.spyOn(SyncEngine.prototype, 'init').mockImplementation(async function (this: InstanceType<typeof SyncEngine>) {
      if (++calls === 2) await gate
      return init.call(this)
    })
    await signedIn()
    expect(await phone.chooseFolder(foundAt(A))).toBe(true)
    const starts = vi.spyOn(SyncScheduler.prototype, 'start')
    const out = phone.signOut()
    await vi.waitFor(() => expect(host.hub).toBeNull())
    open()
    await out
    await vi.advanceTimersByTimeAsync(0)
    expect(starts).not.toHaveBeenCalled()
  })

  it('inny folder w trakcie pobierania logów starego dnia: zatrzymany silnik nic nie zapisuje, zmiana nie czeka na pobieranie, dzień B pobiera swoje logi (przegląd telefonu P-20, T4445)', async () => {
    const { SyncEngine } = await import('../../src/mobile/sync/engine')
    const ends = vi.spyOn(SyncEngine.prototype, 'endFetches')
    const old = addDays(logicalDayOf(Date.now()), -150)
    const line = `${JSON.stringify({ k: 'app.start', at: Date.now() })}
`
    for (const folder of [A, B]) drive.put(`${folder}/${paths.day(old)}`, JSON.stringify({ schema: 1, date: old, wakeMin: 420, blocks: [] }))
    const logA = drive.put(`${A}/${paths.log(old, 'pca')}`, line)
    const logB = drive.put(`${B}/${paths.log(old, 'pcb')}`, line)
    await connect()
    // Only A's old log hangs (a slow link): B's first copy downloads meanwhile.
    const release = holdRequests(new RegExp(`__download/${logA.id}`))
    const reading = host.api.dayData(old).then(
      () => 'wczytany',
      (e: Error) => e.message
    )
    let chosen: boolean | null = null
    let choosing: Promise<unknown> = Promise.resolve()
    try {
      await vi.waitFor(() => expect(held).toBe(1))
      phone.changeFolder()
      await vi.waitFor(() => expect(state().found?.length).toBe(2))
      choosing = phone.chooseFolder(foundAt(B)).then((ok) => (chosen = ok))
      // The sync of A stopped – its fetch under way writes nothing more; the change goes on without waiting for it (T4445).
      await vi.waitFor(() => expect(ends).toHaveBeenCalledOnce())
      await choosing
      expect(chosen).toBe(true)
      expect(held).toBe(1)
    } finally {
      release()
    }
    expect(await reading).toMatch(/nie jest jeszcze gotowy/)
    // Nothing of A's log in B's copy.
    const nodeFs = await import('../../src/mobile/node/fs')
    expect(nodeFs.existsSync(`/rd/${paths.log(old, 'pca')}`)).toBe(false)
    expect(state()).toMatchObject({ phase: 'ready', folder: { path: B } })
    // B's old day: its own logs fetched at its read.
    drive.log.length = 0
    await host.api.dayData(old)
    expect(drive.log.filter((l) => l.includes('__download'))).toEqual([expect.stringContaining(logB.id)])
  })
})
