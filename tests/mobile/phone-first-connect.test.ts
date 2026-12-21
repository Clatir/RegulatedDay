// @vitest-environment jsdom
// P-21 (review A-4, X-3; D841) and P-45: the first connection's dead ends. The sign-in refused before the first copy is done –
// the state „auth” (as the sync's scheduler, T4182), „Zaloguj ponownie” on the first copy's screen and the folder's screen, the
// copy going on once signed in again; a failed search for the folders – „Szukaj ponownie” (never „Szukam folderów…” that
// searches nothing), searched again by itself when the app comes back to the front; no message sends to the phone's
// settings the connecting screens do not reach. The real `phone.ts` over the fake OneDrive, the real screens.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as PhoneModule from '../../src/mobile/phone'
import type * as ConnectModule from '../../src/mobile/app/Connect'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { SIGN_IN_AGAIN_TEXT } from '../../src/mobile/sync/config'
import { FakeDrive } from './fakeGraph'

const A = 'Dokumenty/Regulated Day'
const B = 'Archiwum/RD stary'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let connect: typeof ConnectModule
let host: PhoneHost
let front: (f: boolean) => void
let root: Root | null = null
let el: HTMLElement
/** One request held on its way to OneDrive (the first whose address matches) until `wait` settles. */
let gate: { match: RegExp; wait: Promise<void> } | null = null

const presence = (computer: string, state: string, at: number) => JSON.stringify({ format: 1, computer, name: computer.toUpperCase(), appVersion: '1.48.0', rulesVersion: 1, lastPresence: at, state, seenLeader: computer, settled: true, lastEvents: {}, writtenAt: at })

function platform(): Platform {
  return {
    native: false,
    version: '1.48.0',
    kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
    notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: async () => undefined },
    openUrl: async () => undefined,
    copyText: async () => undefined,
    graphHttp: async (req) => {
      const g = gate
      if (g && g.match.test(req.url)) {
        gate = null
        await g.wait
      }
      return drive.http(req)
    },
    tokenHttp: (req) => drive.http(req),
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
const byId = (id: string) => el.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
const buttons = () => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim())

/** A fresh app over the same kv (the app closed and opened again): new modules, a new host, an empty mirror. */
async function boot(): Promise<void> {
  vi.resetModules()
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
}

function render(screen: FunctionComponent): void {
  act(() => root?.unmount())
  act(() => {
    root = createRoot(el)
    root.render(createElement(screen))
  })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperty(globalThis, 'location', { value: { reload: vi.fn() }, configurable: true, writable: true })
  kv = new Map()
  gate = null
  drive = new FakeDrive()
  const at = Date.now() - 3 * 3_600_000
  for (const folder of [A, B]) {
    drive.put(`${folder}/rd.json`, JSON.stringify({ schema: 1, settings: [] }))
    drive.put(`${folder}/.presence/pca.json`, presence('pca', 'idle', at))
  }
  await boot()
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

/** Signed in, folder A chosen, its first copy broken off (no network); then the refresh token revoked and the app opened again. */
async function firstCopyBrokenThenRevoked(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  drive.offline = true
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(false)
  expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
  // Later: the password changed / 90 days – Microsoft refuses the refresh token (invalid_grant); the network is back.
  drive.offline = false
  drive.token = 'token-2'
  drive.refresh.clear()
  await boot()
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('first-sync')
}

describe('P-21 (a): logowanie odrzucone przed ukończeniem pierwszej kopii', () => {
  it('stan synchronizacji „auth” (jak harmonogram), komunikat bez odsyłania do ustawień telefonu', async () => {
    await firstCopyBrokenThenRevoked()
    expect(state().sync.state).toBe('auth')
    // The sign-in's own text (D867, T4745): it names the screen's button.
    expect(state().sync.message).toBe(SIGN_IN_AGAIN_TEXT)
    expect(state().sync.message).not.toContain('Ustawienia')
  })

  it('ekran „Pobieranie przerwane”: „Zaloguj ponownie” – po zalogowaniu pierwsza kopia idzie dalej i folder się otwiera', async () => {
    await firstCopyBrokenThenRevoked()
    render(connect.FirstSyncScreen)
    expect(el.textContent).toContain('Pobieranie przerwane')
    expect(buttons()).toContain('Zaloguj ponownie')
    expect(el.textContent).not.toContain('Ustawienia telefonu')
    // Microsoft gives the new tokens for the next sign-in.
    drive.refresh.set('refresh-2', 'token-2')
    await act(async () => byId('phone-first-signin')!.click())
    await vi.waitFor(() => expect(state().phase).toBe('ready'), { timeout: 10_000 })
    expect(host.hasFolder()).toBe(true)
  })

  it('„Inny folder” po odrzuconym tokenie: szukanie pada – „Szukaj ponownie” i „Zaloguj ponownie” zamiast „Szukam folderów…”', async () => {
    await firstCopyBrokenThenRevoked()
    render(connect.FirstSyncScreen)
    const other = [...el.querySelectorAll('button')].find((b) => b.textContent === 'Inny folder')!
    act(() => other.click())
    await vi.waitFor(() => expect(state()).toMatchObject({ phase: 'folder', searching: false }))
    await vi.waitFor(() => expect(state().message).not.toBeNull())
    expect(state().found).toBeNull()
    render(connect.FolderScreen)
    expect(byId('phone-folder-searching')).toBeNull()
    expect(byId('phone-folder-search')).not.toBeNull()
    expect(byId('phone-folder-signin')?.textContent).toBe('Zaloguj ponownie')
    expect([...el.querySelectorAll('button')].filter((b) => b.textContent === 'Zaloguj ponownie')).toHaveLength(1)
    expect(el.textContent).not.toContain('Ustawienia telefonu')
    // Signed in again: the folders are searched at once.
    drive.refresh.set('refresh-2', 'token-2')
    await act(async () => byId('phone-folder-signin')!.click())
    await vi.waitFor(() => expect(state().found?.length).toBe(2), { timeout: 10_000 })
    expect(byId('phone-folder-signin')).toBeNull()
  })
})

describe('P-21 (b): nieudane szukanie folderów', () => {
  it('start bez sieci z zapisanym logowaniem i bez folderu: „Szukaj ponownie”; powrót aplikacji na pierwszy plan szuka sam', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    // The app closed before a folder was chosen; opened again without network.
    drive.offline = true
    await boot()
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('folder')
    await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, message: expect.stringContaining('Brak połączenia') }))
    expect(state().found).toBeNull()
    render(connect.FolderScreen)
    expect(byId('phone-folder-searching')).toBeNull()
    expect(byId('phone-folder-search')?.textContent).toBe('Szukaj ponownie')
    // No „Zaloguj ponownie” for a network's failure.
    expect(byId('phone-folder-signin')).toBeNull()
    // The network back, the app back in front: searched again by itself (D841).
    drive.offline = false
    front(false)
    front(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2), { timeout: 10_000 })
    expect(state().message).toBeNull()
  })

  it('błąd OneDrive przy szukaniu: „Szukaj ponownie” szuka od nowa', async () => {
    await phone.startPhone(host, platform())
    drive.failWhen(/search/, 403)
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state()).toMatchObject({ found: null, searching: false, message: expect.stringContaining('OneDrive') }))
    render(connect.FolderScreen)
    expect(byId('phone-folder-searching')).toBeNull()
    await act(async () => byId('phone-folder-search')!.click())
    await vi.waitFor(() => expect(state().found?.length).toBe(2), { timeout: 10_000 })
  })
})

/**
 * Folder A open, then the app in the background – its scheduler stopped, no run of its own races the checks. `offlineRun` – the
 * background's last run without the network (the line says „Bez sieci” before what follows).
 */
async function openInBackground(offlineRun = false): Promise<void> {
  await phone.startPhone(host, platform())
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(2))
  expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
  expect(state().phase).toBe('ready')
  const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
  const stops = vi.spyOn(SyncScheduler.prototype, 'stop')
  drive.offline = offlineRun
  front(false)
  await vi.waitFor(() => expect(stops).toHaveBeenCalled())
  await vi.waitFor(() => expect(state().sync.state).toBe(offlineRun ? 'offline' : 'idle'))
  drive.offline = false
}

/** „Inny folder” – the search refused with the sign-in (the token itself still works). */
async function searchRefused(): Promise<void> {
  drive.failWhen(/search/, 401, 2)
  phone.changeFolder()
  await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, expired: true, sync: { state: 'auth' } }))
}

describe('przegląd TELN2 r2: odmowa logowania minęła (T4677)', () => {
  it('pierwsza kopia odmówiona przez logowanie (401), ponowiona z powodzeniem: logowanie nie jest już „wygasłe”', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    // OneDrive refuses the token twice (and the renewed one): the first copy stops on the sign-in.
    drive.failWhen(/delta/, 401, 2)
    expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', expired: true })
    expect(await phone.retryFirstSync()).toBe(true)
    expect(state()).toMatchObject({ phase: 'ready', expired: false })
  })

  it('szukanie folderów odmówione przez logowanie, „Wróć” do folderu, przebieg synchronizacji udany: „Zaloguj ponownie” znika', async () => {
    // The scheduler stopped by the background (as T4746's): no run of its own goes through before the checks.
    await openInBackground()
    drive.failWhen(/search/, 401, 2)
    phone.changeFolder()
    await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, expired: true }))
    phone.backToFolder()
    expect(state()).toMatchObject({ phase: 'ready', expired: true })
    await phone.syncNow()
    expect(state().sync.state).toBe('idle')
    expect(state().expired).toBe(false)
  })
})


describe('TELN2 + TELN3: odmowa logowania poza przebiegiem – `expired` i stan „auth” razem (T4746)', () => {
  /**
   * Folder A open, then the app in the background (its scheduler stopped – no run of its own races the checks); „Inny folder” – the
   * search refused with the sign-in (the token itself still works); „Wróć”.
   */
  async function refusedThenBack(): Promise<void> {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    expect(await phone.chooseFolder(state().found!.find((f) => f.path === A)!)).toBe(true)
    const { SyncScheduler } = await import('../../src/mobile/sync/scheduler')
    const stops = vi.spyOn(SyncScheduler.prototype, 'stop')
    front(false)
    await vi.waitFor(() => expect(stops).toHaveBeenCalled())
    drive.failWhen(/search/, 401, 2)
    phone.changeFolder()
    await vi.waitFor(() => expect(state().searching).toBe(false))
    // The banner's state (D867) and the connecting screens' flag (D841) – both.
    expect(state()).toMatchObject({ expired: true, sync: { state: 'auth' }, message: SIGN_IN_AGAIN_TEXT })
    phone.backToFolder()
    expect(phone.signInNeeded(state())).toBe(true)
  }

  it('przebieg bez sieci po odmowie: linia mówi „offline”, ale „Zaloguj ponownie” zostaje (expired)', async () => {
    await refusedThenBack()
    drive.offline = true
    await phone.syncNow()
    expect(state().sync.state).toBe('offline')
    expect(state().expired).toBe(true)
    expect(phone.signInNeeded(state())).toBe(true)
  })

  it('własny przebieg harmonogramu (nie „Synchronizuj teraz” – krótki nie pokazuje „Synchronizacja…”, D881) przechodzi: odmowa minęła', async () => {
    await refusedThenBack()
    // Back in front: the scheduler's own run – read from its own states (`was`), not the screens' that may hold „syncing” back.
    front(true)
    await vi.waitFor(() => expect(state().expired).toBe(false), { timeout: 10_000 })
    expect(state().sync.state).toBe('idle')
    expect(phone.signInNeeded(state())).toBe(false)
  })
})

describe('przegląd scalenia TELN2 + TELN3 (T4790–T4799)', () => {
  it('p. 1: odmowa przy szukaniu, potem udane „Szukaj ponownie”: stan „auth” spoza przebiegu znika – bez „Zaloguj ponownie” (T4790)', async () => {
    await openInBackground()
    await searchRefused()
    await phone.searchFolders()
    expect(state().found?.length).toBe(2)
    expect(state().sync.state).not.toBe('auth')
    expect(state().sync.message).toBeNull()
    expect(phone.signInNeeded(state())).toBe(false)
  })

  it('p. 1: odmowa w przebiegu harmonogramu zostaje po udanym szukaniu – jego „auth” zdejmuje tylko logowanie', async () => {
    await openInBackground()
    drive.failWhen(/delta/, 401, 2)
    await phone.syncNow()
    expect(state().sync.state).toBe('auth')
    phone.changeFolder()
    await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, found: [expect.anything(), expect.anything()] }))
    expect(state().sync.state).toBe('auth')
    expect(phone.signInNeeded(state())).toBe(true)
  })

  it('p. 2: szukanie, które kończy się po nowszym (zalogowano w trakcie), nie przywraca odmowy (T4791)', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    // The first search held on its way to OneDrive.
    let release!: () => void
    gate = { match: /search/, wait: new Promise<void>((r) => (release = r)) }
    const stale = phone.searchFolders()
    expect(state().searching).toBe(true)
    // Signed in meanwhile: its own search goes through.
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state()).toMatchObject({ searching: false, found: [expect.anything(), expect.anything()] }))
    // The held one refused with the sign-in – late.
    drive.failWhen(/search/, 401, 2)
    release()
    await stale
    expect(state()).toMatchObject({ searching: false, expired: false, message: null })
    expect(state().found?.length).toBe(2)
    expect(phone.signInNeeded(state())).toBe(false)
  })

  it('p. 4: odmowa przy szukaniu, potem szukanie bez sieci: odmowa zostaje (`expired`, T4790)', async () => {
    await openInBackground()
    await searchRefused()
    drive.offline = true
    await phone.searchFolders()
    expect(state().message).toContain('Brak połączenia')
    expect(state().expired).toBe(true)
    expect(phone.signInNeeded(state())).toBe(true)
  })

  it('p. 5: folder usunięty z OneDrive przed pierwszą kopią: komunikat ekranu „Pobieranie przerwane” wskazuje jego „Inny folder”, nie „Więcej → …” (D841, T4793)', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    const a = state().found!.find((f) => f.path === A)!
    drive.remove(A)
    expect(await phone.chooseFolder(a)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'error' } })
    expect(state().sync.message).not.toContain('Więcej')
    expect(state().sync.message).toContain('„Inny folder”')
    render(connect.FirstSyncScreen)
    expect(byId('phone-message')?.textContent).toBe(state().sync.message)
    expect(buttons()).toContain('Inny folder')
    expect(el.textContent).not.toContain('Więcej')
  })

  it('p. 8: odmowa przy szukaniu, potem krótki przebieg harmonogramu: linia trzyma „auth”, nie stan sprzed odmowy (D881, T4797)', async () => {
    await openInBackground()
    await searchRefused()
    phone.backToFolder()
    const seen: string[] = []
    const off = phone.usePhone.subscribe((s, prev) => {
      if (s.sync !== prev.sync) seen.push(s.sync.state)
    })
    // Back in front: the scheduler's own run – held by `SyncShow` for its first second.
    front(true)
    off()
    expect(seen[0]).toBe('auth')
  })

  it('p. 8: zalogowano ponownie po odmowie: krótki przebieg nie przywraca w linii stanu sprzed odmowy („Bez sieci”, T4797)', async () => {
    await openInBackground(true)
    await searchRefused()
    phone.backToFolder()
    expect(await phone.signIn()).toBe(true)
    expect(state().sync.state).toBe('idle')
    const seen: string[] = []
    const off = phone.usePhone.subscribe((s, prev) => {
      if (s.sync !== prev.sync) seen.push(s.sync.state)
    })
    front(true)
    off()
    expect(seen[0]).toBe('idle')
  })
})

describe('przegląd scalenia r2 (T4820–T4829)', () => {
  it('p. 3: odmowa przy szukaniu, potem pierwsza kopia folderu bez sieci: odmowa zostaje – „auth” i „Zaloguj ponownie” na ekranie pobierania (T4822)', async () => {
    await phone.startPhone(host, platform())
    expect(await phone.signIn()).toBe(true)
    await vi.waitFor(() => expect(state().found?.length).toBe(2))
    const a = state().found!.find((f) => f.path === A)!
    // The first copy broken off (no network).
    drive.offline = true
    expect(await phone.chooseFolder(a)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', sync: { state: 'offline' } })
    drive.offline = false
    // „Inny folder”: the search refused with the sign-in – the list found before stays.
    drive.failWhen(/search/, 401, 2)
    phone.changeFolder()
    await vi.waitFor(() => expect(state()).toMatchObject({ phase: 'folder', searching: false, expired: true }))
    expect(state().found?.length).toBe(2)
    // The same folder chosen again, its copy without the network: the refusal is not past.
    drive.offline = true
    expect(await phone.chooseFolder(a)).toBe(false)
    expect(state()).toMatchObject({ phase: 'first-sync', expired: true, sync: { state: 'auth' } })
    expect(phone.signInNeeded(state())).toBe(true)
    render(connect.FirstSyncScreen)
    expect(byId('phone-first-signin')?.textContent).toBe('Zaloguj ponownie')
    expect(byId('phone-retry')).toBeNull()
    // Signed in again (the network back): the copy goes on, the folder opens.
    drive.offline = false
    await act(async () => byId('phone-first-signin')!.click())
    await vi.waitFor(() => expect(state().phase).toBe('ready'), { timeout: 10_000 })
    expect(state().expired).toBe(false)
  })

  it('p. 4: odmowa przy szukaniu, potem udane szukanie: linia wraca do stanu harmonogramu („offline” ostatniego przebiegu), nie „idle” (T4823)', async () => {
    await openInBackground(true)
    await searchRefused()
    await phone.searchFolders()
    expect(state().found?.length).toBe(2)
    expect(state()).toMatchObject({ expired: false, sync: { state: 'offline' } })
    expect(phone.signInNeeded(state())).toBe(false)
  })
})
