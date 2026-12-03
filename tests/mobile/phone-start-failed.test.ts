// @vitest-environment jsdom
// P-36 (review H-4; D852): the mirror's read failing at the phone's start (the database opened, its first read failed – WebKit's
// „UnknownError” of the IndexedDB server) – a screen „Nie udało się wczytać kopii folderu” with the cause and „Spróbuj ponownie”
// (the start again), never the sign-in's screen saying the build has no Azure registration (it would send the user to rebuild or
// reinstall the app – the copy lost); nothing of the copy deleted. The real `main.tsx` with the real screens; stand-ins: the
// platform (Capacitor) and the folder's window (Shell).
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Platform } from '../../src/mobile/platform'

const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const kv = new Map<string, string>()

const stub: Platform = {
  native: false,
  version: '1.48.0',
  kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
  notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true },
  openUrl: async () => undefined,
  copyText: async () => undefined,
  graphHttp: async () => {
    throw new Error('bez sieci w teście')
  },
  tokenHttp: async () => {
    throw new Error('bez sieci w teście')
  },
  graphBase: 'https://graph.invalid',
  authority: 'https://login.invalid',
  signIn: async () => 'x',
  onForeground: () => undefined,
  // A real build with the Azure registration (D807).
  clientId: CLIENT
}

vi.mock('../../src/mobile/platform', () => ({ createPlatform: () => stub }))
// The open folder's window is not under test (the start fails before it).
vi.mock('../../src/mobile/app/Shell', () => ({ Shell: () => null }))

let reload: ReturnType<typeof vi.fn>

// The app's modules transformed once before the tests (the first start in a test would wait for it – each test starts the app anew).
beforeAll(async () => {
  await Promise.all([import('../../src/mobile/host/host'), import('../../src/mobile/phone'), import('../../src/mobile/app/PhoneApp')])
}, 120_000)

beforeEach(() => {
  vi.resetModules()
  kv.clear()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  reload = vi.fn()
  Object.defineProperty(window, 'location', { value: { ...window.location, reload }, configurable: true, writable: true })
  document.body.innerHTML = '<div id="root"></div>'
  // The build's notes of the version (`__APP_NOTES__`) – none in the tests.
  window.__RD_PHONE_TEST__ = { notes: '' }
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const FOLDER = JSON.stringify({ id: 'F1', name: 'Regulated Day', path: 'Dokumenty/Regulated Day' })
const AUTH = JSON.stringify({ clientId: CLIENT, refreshToken: 'r1', account: 'konto@example.com', accountId: 'user-1' })

/** The app's start (main.tsx) whose read of the mirror fails; resolves on the failed start's screen. */
async function failedStart(): Promise<HTMLElement> {
  const { Vfs } = await import('../../src/mobile/vfs/vfs')
  vi.spyOn(Vfs.prototype, 'load').mockRejectedValue(new Error('UnknownError: An internal error was encountered in the Indexed Database server'))
  const { usePhone } = await import('../../src/mobile/phone')
  await act(async () => {
    await import('../../src/mobile/main')
  })
  await vi.waitFor(() => expect(usePhone.getState().phase).toBe('failed'), { timeout: 10_000 })
  await act(async () => undefined)
  return document.getElementById('root')!
}

describe('P-36: start telefonu, gdy odczyt kopii folderu z IndexedDB zawodzi', () => {
  it('ekran „Nie udało się wczytać kopii folderu” z przyczyną i „Spróbuj ponownie” (start od nowa), bez ekranu „brak rejestracji w Azure”', async () => {
    kv.set('rd.phone.folder', FOLDER)
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    const reset = vi.spyOn(Vfs.prototype, 'reset')
    // WebKit: the database opens, its first read fails (UnknownError of the IndexedDB server).
    vi.spyOn(Vfs.prototype, 'load').mockRejectedValue(new Error('UnknownError: An internal error was encountered in the Indexed Database server'))
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('failed'), { timeout: 10_000 })
    await act(async () => undefined)
    const root = document.getElementById('root')!
    expect(root.textContent).toContain('Nie udało się wczytać kopii folderu')
    // The cause is said on the screen…
    expect(root.querySelector('[data-testid="phone-message"]')?.textContent).toContain('UnknownError')
    // …the build has its client id: the screen never says it has none.
    expect(root.querySelector('[data-testid="phone-no-client"]')).toBeNull()
    // A folder chosen before: its copy and changes stay (D890: said only then).
    expect(root.textContent).toContain('Kopia folderu i zmiany zostają na telefonie')
    // „Spróbuj ponownie” starts the app again; nothing of the copy is deleted.
    const retry = root.querySelector<HTMLButtonElement>('[data-testid="phone-start-retry"]')!
    expect(retry.textContent).toBe('Spróbuj ponownie')
    act(() => retry.click())
    expect(reload).toHaveBeenCalledOnce()
    expect(reset).not.toHaveBeenCalled()
    expect(root.querySelectorAll('button')).toHaveLength(1)
  })
})

describe('D890: ekran nieudanego startu', () => {
  it('bez folderu wybranego na telefonie: nie mówi, że kopia folderu zostaje', async () => {
    const root = await failedStart()
    expect(root.textContent).not.toContain('Kopia folderu i zmiany zostają na telefonie')
    expect(root.querySelector('[data-testid="phone-start-retry"]')).not.toBeNull()
  })

  it('pierwsza nieudana próba: tylko „Spróbuj ponownie”; druga: też „Inny folder” i „Wyloguj” z ostrzeżeniem o niewysłanych zmianach', async () => {
    kv.set('rd.phone.folder', FOLDER)
    let root = await failedStart()
    expect(root.querySelector('[data-testid="phone-start-other"]')).toBeNull()
    expect(root.querySelector('[data-testid="phone-start-signout"]')).toBeNull()
    // „Spróbuj ponownie” – the app's start again (a reload), failing again.
    act(() => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-retry"]')!.click())
    vi.resetModules()
    document.body.innerHTML = '<div id="root"></div>'
    root = await failedStart()
    expect(root.querySelector('[data-testid="phone-start-other"]')?.textContent).toBe('Inny folder')
    expect(root.querySelector('[data-testid="phone-start-signout"]')?.textContent).toBe('Wyloguj')
    expect(root.querySelector('[data-testid="phone-start-warning"]')?.textContent).toMatch(/niewysłane zmiany mogą przepaść/)
  })

  it('„Inny folder”: folder zapomniany, logowanie zostaje, kopia wyczyszczona przy następnym starcie; aplikacja startuje od nowa', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    const root = await failedStart()
    await act(async () => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-other"]')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.get('rd.phone.auth')).toBe(AUTH)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('„Wyloguj”: także logowanie usunięte', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    const root = await failedStart()
    await act(async () => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-signout"]')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.has('rd.phone.auth')).toBe(false)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('kopia porzucona: następny start czyści ją przed odczytem (bez pobierania nowego folderu na stare pliki); udany start zeruje licznik prób', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    const factory = new FakeIdb()
    vi.stubGlobal('indexedDB', factory)
    const { IdbVfsPersistence, IdbSyncPersistence, openPhoneDb } = await import('../../src/mobile/vfs/idb')
    const db = await openPhoneDb()
    await new IdbVfsPersistence(db).write([{ path: '/rd/rd.json', data: new TextEncoder().encode('{}'), mtimeMs: 1, meta: null, dirty: 1 }], [])
    await new IdbSyncPersistence(db).set('deltaLink', 'https://graph.invalid/delta?token=1')
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.startFailures', '2')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    await vi.waitFor(() => expect(kv.has('rd.phone.startFailures')).toBe(false))
    expect(await new IdbVfsPersistence(db).load()).toEqual([])
    expect(await new IdbSyncPersistence(db).get('deltaLink')).toBeUndefined()
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
  })
})
