// @vitest-environment jsdom
// P-5 (review A-1, D-2; D825 p. 2, D835) and D850 (FV-12, H-7): „wyloguj” on the folder's screen (Więcej → Telefon → „Inny
// folder”) asks like „Wyloguj” in the phone's settings – the first touch says how many changes would be lost, the copy and the
// changes stay; the number counts the folder's queue and journal too; more changes left after the last run – asked again; the
// first connection (no copy) – one touch. The real `phone.ts` over the fake OneDrive, the real `FolderScreen`.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as ConnectModule from '../../src/mobile/app/Connect'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import type { QueuedEdit } from '../../src/main/data/editQueue'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { changesLost } from '../../src/mobile/changeText'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'
const FOLDER_KEY = 'rd.phone.folder'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let connect: typeof ConnectModule
let host: PhoneHost
let reload: ReturnType<typeof vi.fn>
let clearDelivered: ReturnType<typeof vi.fn<() => Promise<void>>>
let root: Root | null = null
let el: HTMLElement

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: () => clearDelivered() },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: (req) => drive.http(req),
    tokenHttp: (req) => drive.http(req),
    graphBase: drive.base,
    authority: drive.base,
    signIn: async (url) => `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`,
    onForeground: () => undefined,
    clientId: CLIENT
  }
}

const state = () => phone.usePhone.getState()
const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const render = () =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(connect.FolderScreen))
  })

beforeEach(async () => {
  vi.resetModules()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  reload = vi.fn()
  clearDelivered = vi.fn(async () => undefined)
  Object.defineProperty(globalThis, 'location', { value: { reload }, configurable: true, writable: true })
  kv = new Map()
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  phone = await import('../../src/mobile/phone')
  connect = await import('../../src/mobile/app/Connect')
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
  el = document.createElement('div')
  document.body.appendChild(el)
}, 60_000)

afterEach(async () => {
  act(() => root?.unmount())
  root = null
  el.remove()
  await host.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Signed in, folder A open and synced; then „Inny folder” (Więcej → Telefon), the folder's screen with „wyloguj”. */
async function openFolderScreen(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
  await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
  phone.changeFolder()
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(state()).toMatchObject({ phase: 'folder', back: true, account: expect.any(String) })
}

describe('P-5: „wyloguj” na ekranie folderu przy niewysłanych zmianach', () => {
  for (const cause of ['offline', 'auth'] as const) {
    it(`${cause}: pierwsze dotknięcie pyta z liczbą zmian – kopia, folder i zmiany zostają na telefonie`, async () => {
      await openFolderScreen()
      if (cause === 'offline') drive.offline = true
      else {
        // The refresh token revoked (the sign-in expired): the access token refused, the renewal too.
        drive.token = 'token-2'
        drive.refresh.clear()
      }
      expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
      await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
      await phone.syncNow()
      await vi.waitFor(() => expect(state().sync.state).toBe(cause))
      const pending = phone.pendingChanges()
      render()
      expect(byId('phone-folder-signout')?.textContent?.trim()).toBe('wyloguj')
      await act(async () => byId('phone-folder-signout')!.click())
      expect(reload).not.toHaveBeenCalled()
      expect(kv.has(FOLDER_KEY)).toBe(true)
      expect(host.hasFolder()).toBe(true)
      expect(byId('phone-folder-signout-confirm')?.textContent).toBe(`Wyloguj – ${changesLost(pending)}`)
      // The sign-in expired: „Zaloguj ponownie” first (D835) – the screen's one, never a second (T4746); offline – none.
      expect([...el.querySelectorAll('button')].filter((x) => x.textContent === 'Zaloguj ponownie')).toHaveLength(cause === 'auth' ? 1 : 0)
      expect(!!byId('phone-folder-signin')).toBe(cause === 'auth')
      // The second touch signs out (the changes lost, as asked).
      await act(async () => byId('phone-folder-signout-confirm')!.click())
      await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce(), { timeout: 10_000 })
      expect(kv.has(FOLDER_KEY)).toBe(false)
    }, 60_000)
  }

  it('bez zmian: pierwsze dotknięcie – „Wyloguj – kopia folderu zniknie z telefonu”, drugie wylogowuje', async () => {
    await openFolderScreen()
    render()
    await act(async () => byId('phone-folder-signout')!.click())
    expect(reload).not.toHaveBeenCalled()
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – kopia folderu zniknie z telefonu')
    await act(async () => byId('phone-folder-signout-confirm')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce(), { timeout: 10_000 })
  }, 60_000)

  it('pierwsze łączenie (bez kopii folderu): jedno dotknięcie wylogowuje', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect(state().folder).toBeNull()
    render()
    await act(async () => byId('phone-folder-signout')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce(), { timeout: 10_000 })
  }, 60_000)

  it('więcej zmian po ostatnim przebiegu niż w pytaniu: nic nie wylogowane, pytanie z nową liczbą', async () => {
    await openFolderScreen()
    drive.offline = true
    render()
    await act(async () => byId('phone-folder-signout')!.click())
    expect(byId('phone-folder-signout-confirm')?.textContent).toBe('Wyloguj – kopia folderu zniknie z telefonu')
    // A change made after the question (it would be lost without being asked about).
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
    await act(async () => byId('phone-folder-signout-confirm')!.click())
    await vi.waitFor(() => expect(byId('phone-folder-signout-confirm')?.textContent).toMatch(/^Wyloguj – \d+ zmian(a|y)? przepadn(ie|ą)$/), { timeout: 10_000 })
    expect(reload).not.toHaveBeenCalled()
    expect(host.hasFolder()).toBe(true)
    expect(kv.has(FOLDER_KEY)).toBe(true)
  }, 60_000)

  it('komunikat „inne konto” podaje, ile zmian przepadnie przy wylogowaniu', async () => {
    await openFolderScreen()
    drive.offline = true
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await phone.syncNow()
    const pending = phone.pendingChanges()
    expect(pending).toBeGreaterThan(0)
    drive.offline = false
    // Signed in again with another account (another `/me` id).
    drive.userId = 'user-2'
    expect(await phone.signIn()).toBe(false)
    expect(state().message).toContain(`albo wyloguj (${changesLost(pending)})`)
  }, 60_000)
})

describe('D850: „N zmian przepadnie” liczy też kolejkę edycji i dziennik', () => {
  it('pendingChanges = zmiany synchronizacji + edycje w kolejce (także czekające na odpowiedź) + zdarzenia dziennika poza logiem', async () => {
    await openFolderScreen()
    const base = phone.pendingChanges()
    const f = host.folder()!
    vi.spyOn(f.log, 'pendingEvents', 'get').mockReturnValue(2)
    vi.spyOn(f.queue, 'pending', 'get').mockReturnValue([{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }] as unknown as QueuedEdit[])
    expect(phone.pendingChanges()).toBe(base + 5)
  }, 60_000)
})

// adapted from FI tests/mobile/phone.test.ts @ 8ebcf98 (przegląd R1–R3 G5 pkt 2 – clearDelivered przy wylogowaniu)
describe('dryf FI #15: wylogowanie zdejmuje powiadomienia już dostarczone (ekran blokady, centrum powiadomień)', () => {
  it('wylogowanie: dostarczone zdjęte po usunięciu logowania, przed przeładowaniem', async () => {
    await openFolderScreen()
    clearDelivered.mockImplementation(async () => {
      expect(reload).not.toHaveBeenCalled()
      expect(kv.has(FOLDER_KEY)).toBe(false)
    })
    expect(await phone.signOut()).toBeNull()
    expect(clearDelivered).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledOnce()
  }, 60_000)

  it('wylogowanie odmówione (zostaje więcej zmian niż w pytaniu): dostarczone zostają', async () => {
    await openFolderScreen()
    drive.offline = true
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
    expect(await phone.signOut({ lose: 0 })).toBeGreaterThan(0)
    expect(clearDelivered).not.toHaveBeenCalled()
  }, 60_000)

  it('wtyczka odmawia: wylogowanie idzie dalej', async () => {
    await openFolderScreen()
    clearDelivered.mockRejectedValue(new Error('LocalNotifications: odmowa'))
    expect(await phone.signOut()).toBeNull()
    expect(reload).toHaveBeenCalledOnce()
  }, 60_000)

  it('wtyczka nie odpowiada: wylogowanie czeka najwyżej CLEAR_DELIVERED_MS', async () => {
    await openFolderScreen()
    clearDelivered.mockImplementation(() => {
      // The limit's timer starts right after this call: a fake one, advanced below.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      return new Promise<void>(() => undefined)
    })
    void phone.signOut()
    await vi.waitFor(() => expect(clearDelivered).toHaveBeenCalledOnce(), { timeout: 10_000 })
    await vi.advanceTimersByTimeAsync(phone.CLEAR_DELIVERED_MS)
    expect(reload).toHaveBeenCalledOnce()
  }, 60_000)
})

// TE-2 (review 1.69.2; dryf #2, #10): a run waiting out OneDrive's `Retry-After` (here 100 s) never holds signing out – `stopSync` ends the
// wait (the sync's `Sleeper` – `SyncScheduler.stop`), the run under way gives up at once; the folders' search waits `SCREEN_WAIT_MAX_S` at most.
describe('TE-2: wylogowanie i szukanie folderów nie czekają minut na Retry-After', () => {
  it('przebieg czeka 100 s na OneDrive – „Wyloguj” kończy się od razu', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
    await vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })
    const asked = drive.log.length
    drive.throttleNext(1, 100)
    void phone.syncNow()
    // The run's request got its 429: the run waits 100 s now.
    await vi.waitFor(() => expect(drive.log.length).toBeGreaterThan(asked))
    expect(state().sync.state).toBe('syncing')
    const t0 = Date.now()
    expect(await phone.signOut()).toBeNull()
    expect(reload).toHaveBeenCalledOnce()
    expect(Date.now() - t0).toBeLessThan(10_000)
  }, 30_000)

  it('szukanie folderów przy dławieniu (Retry-After 100 s) – ekran czeka najwyżej SCREEN_WAIT_MAX_S, nie minuty', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    drive.throttleNext(1000, 100)
    const t0 = Date.now()
    await phone.searchFolders()
    expect(Date.now() - t0).toBeLessThan(10_000)
    expect(state()).toMatchObject({ searching: false, message: expect.stringContaining('activityLimitReached') })
  }, 30_000)
})

// adapted from FI src/mobile/phone.ts @ 8ebcf98 (signOut, sendFirst – `syncWithin(SIGN_OUT_WAIT_MS)`); dryf FI #5 (część wylogowania)
describe('dryf FI #5: przebieg przed wylogowaniem i przed innym folderem czeka na OneDrive najwyżej SIGN_OUT_WAIT_MS', () => {
  it('„Wyloguj” z pytaniem i „Inny folder”: przebieg z terminem (syncWithin), nie bez końca', async () => {
    await openFolderScreen()
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    const within = vi.spyOn(SyncScheduler.prototype, 'syncWithin')
    drive.offline = true
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
    expect(await phone.signOut({ lose: 0 })).toBeGreaterThan(0)
    expect(within).toHaveBeenCalledWith(phone.SIGN_OUT_WAIT_MS)
    within.mockClear()
    expect(await phone.chooseFolder(state().found!.find((f) => f.path === B)!)).toBe(false)
    expect(state().discard).toMatchObject({ pending: expect.any(Number) })
    expect(within).toHaveBeenCalledWith(phone.SIGN_OUT_WAIT_MS)
  }, 60_000)

  it('przebieg czeka 100 s na Retry-After: „Wyloguj” z pytaniem odpowiada po terminie z liczbą zmian, nie po minutach', async () => {
    await openFolderScreen()
    expect((await host.api.quickAdd('Kupić baterie')).ok).toBe(true)
    await vi.waitFor(() => expect(phone.pendingChanges()).toBeGreaterThan(0))
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    // The limit itself short in this test (the run's wait is OneDrive's real 100 s).
    const real = SyncScheduler.prototype.syncWithin
    vi.spyOn(SyncScheduler.prototype, 'syncWithin').mockImplementation(function (this: InstanceType<typeof SyncScheduler>) {
      return real.call(this, 300)
    })
    drive.throttleNext(1000, 100)
    const t0 = Date.now()
    expect(await phone.signOut({ lose: 0 })).toBeGreaterThan(0)
    expect(Date.now() - t0).toBeLessThan(10_000)
    expect(reload).not.toHaveBeenCalled()
  }, 30_000)
})
