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
/** Keys whose removal fails (the phone's values refuse it). */
const refuseRemove = new Set<string>()
/** Keys whose write fails. */
const refuseSet = new Set<string>()
/** iOS's removals of the delivered notices (signing out – dryf FI #15). */
const cleared: string[] = []

const stub: Platform = {
  native: false,
  version: '1.48.0',
  kv: {
    get: async (k) => kv.get(k) ?? null,
    set: async (k, v) => {
      if (refuseSet.has(k)) throw new Error('Preferences: zapis nie powiódł się')
      kv.set(k, v)
    },
    remove: async (k) => {
      if (refuseRemove.has(k)) throw new Error('Preferences: zapis nie powiódł się')
      kv.delete(k)
    }
  },
  notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: async () => void cleared.push(String(reload.mock.calls.length)) },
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
  refuseRemove.clear()
  refuseSet.clear()
  cleared.length = 0
  delete stub.signingExpiry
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
/** The sync's log of the account (D840): the files it names. */
const SYNC_LOG = JSON.stringify([{ at: 1, text: 'requests/zakupy.json: Graph 423 locked – x', count: 1 }])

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
    kv.set('rd.phone.syncLog', SYNC_LOG)
    const root = await failedStart()
    // D835-like: the first touch asks (T4673), the second gives the copy up.
    act(() => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-other"]')!.click())
    await act(async () => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-other-confirm"]')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.get('rd.phone.auth')).toBe(AUTH)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
    // The same account: its sync's log stays (T4806).
    expect(kv.get('rd.phone.syncLog')).toBe(SYNC_LOG)
  })

  it('„Wyloguj”: także logowanie usunięte – i dziennik synchronizacji konta (przegląd scalenia TELN1, T4806)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    kv.set('rd.phone.syncLog', SYNC_LOG)
    const root = await failedStart()
    act(() => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-signout"]')!.click())
    await act(async () => root.querySelector<HTMLButtonElement>('[data-testid="phone-start-signout-confirm"]')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.has('rd.phone.auth')).toBe(false)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
    expect(kv.has('rd.phone.syncLog')).toBe(false)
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

describe('przegląd TELN2 r2: porzucenie kopii po nieudanym starcie (T4671–T4673)', () => {
  const button = (root: HTMLElement, id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)

  it('„Wyloguj” pada po drodze (folder nie usunięty): znak porzucenia kopii zdjęty – „Spróbuj ponownie” nie czyści kopii; przyczyna na ekranie', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    await failedStart()
    refuseRemove.add('rd.phone.folder')
    const { giveUpCopy, usePhone } = await import('../../src/mobile/phone')
    await act(async () => giveUpCopy('signout'))
    expect(reload).not.toHaveBeenCalled()
    expect(kv.get('rd.phone.folder')).toBe(FOLDER)
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
    expect(usePhone.getState().message).toMatch(/Preferences/)
  })

  it('zamknięcie folderu wisi: porzucenie nie czeka na nie dłużej niż chwilę – folder zapomniany, start od nowa', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.startFailures', '1')
    const { PhoneHost } = await import('../../src/mobile/host/host')
    vi.spyOn(PhoneHost.prototype, 'close').mockImplementation(() => new Promise<void>(() => undefined))
    await failedStart()
    const { giveUpCopy, GIVE_UP_CLOSE_MS } = await import('../../src/mobile/phone')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      void giveUpCopy('folder')
      await vi.advanceTimersByTimeAsync(GIVE_UP_CLOSE_MS)
    } finally {
      vi.useRealTimers()
    }
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('kopia porzucona, a jej czyszczenie w IndexedDB pada: ekran nieudanego startu (nie lustro w pamięci po cichu)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const { IdbVfsPersistence } = await import('../../src/mobile/vfs/idb')
    vi.spyOn(IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    kv.set('rd.phone.dropCopy', '1')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('failed'), { timeout: 10_000 })
    expect(usePhone.getState().message).toMatch(/UnknownError: clear/)
    // Tried again at the next start.
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('„Inny folder” i „Wyloguj”: pierwsze dotknięcie tylko pyta (jak D835), drugie porzuca kopię; w trakcie przyciski nieczynne', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    const { PhoneHost } = await import('../../src/mobile/host/host')
    let closed!: () => void
    vi.spyOn(PhoneHost.prototype, 'close').mockImplementation(() => new Promise<void>((r) => (closed = r)))
    const root = await failedStart()
    act(() => button(root, 'phone-start-other')!.click())
    expect(reload).not.toHaveBeenCalled()
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
    expect(kv.get('rd.phone.folder')).toBe(FOLDER)
    expect(button(root, 'phone-start-other-confirm')?.textContent).toBe('Inny folder – kopia folderu zniknie z telefonu')
    // The other one asked instead: its own question.
    act(() => button(root, 'phone-start-signout')!.click())
    expect(button(root, 'phone-start-other-confirm')).toBeNull()
    expect(button(root, 'phone-start-signout-confirm')?.textContent).toBe('Wyloguj – kopia folderu zniknie z telefonu')
    await act(async () => button(root, 'phone-start-signout-confirm')!.click())
    // Giving up under way: nothing to touch twice, no „Spróbuj ponownie” over the copy being given up.
    expect(button(root, 'phone-start-retry')!.disabled).toBe(true)
    expect(button(root, 'phone-start-other')!.disabled).toBe(true)
    expect(button(root, 'phone-start-signout-confirm')!.disabled).toBe(true)
    await act(async () => closed())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(kv.has('rd.phone.auth')).toBe(false)
  })

  it('uzbrojone „Inny folder” i „Wyloguj” mają „Anuluj” (D876): odkłada pytanie bez porzucenia kopii (przegląd scalenia, T4795)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    const root = await failedStart()
    for (const id of ['phone-start-other', 'phone-start-signout']) {
      act(() => button(root, id)!.click())
      expect(button(root, `${id}-confirm`)).not.toBeNull()
      expect(button(root, `${id}-cancel`)?.textContent).toBe('Anuluj')
      act(() => button(root, `${id}-cancel`)!.click())
      expect(button(root, `${id}-confirm`)).toBeNull()
      expect(button(root, `${id}-cancel`)).toBeNull()
      expect(button(root, id)).not.toBeNull()
    }
    // Nothing given up: the copy, the folder and the sign-in as they were, no reload.
    expect(reload).not.toHaveBeenCalled()
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
    expect(kv.get('rd.phone.folder')).toBe(FOLDER)
    expect(kv.get('rd.phone.auth')).toBe(AUTH)
    // Armed and confirmed: its „Anuluj” is not touchable while the copy is given up (T4673, T4734).
    act(() => button(root, 'phone-start-other')!.click())
    await act(async () => button(root, 'phone-start-other-confirm')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    await act(async () => undefined)
    expect(button(root, 'phone-start-other-cancel')!.disabled).toBe(true)
  })
})

describe('przegląd TELN2 r3: porzucenie kopii – znaki dni, kolejność wylogowania, zamknięcie przerwane, czyszczenie bez wyjścia (T4730–T4736)', () => {
  const button = (root: HTMLElement, id: string) => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)
  const PARTIAL = JSON.stringify(['2026-06-01'])
  const NO_LOGS = JSON.stringify(['2026-05-01'])

  it('porzucenie nieudane (folder nie usunięty): znaki dni pobranych w części i dni bez logów zostają z kopią (T4730)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.startFailures', '1')
    kv.set('rd.phone.partialLogs', PARTIAL)
    kv.set('rd.phone.noLogs', NO_LOGS)
    await failedStart()
    refuseRemove.add('rd.phone.folder')
    const { giveUpCopy } = await import('../../src/mobile/phone')
    await act(async () => void (await giveUpCopy('folder')))
    expect(reload).not.toHaveBeenCalled()
    expect(kv.get('rd.phone.folder')).toBe(FOLDER)
    // The copy stays – read again by „Spróbuj ponownie” with its marks: a day fetched in part is never read as whole.
    expect(kv.get('rd.phone.partialLogs')).toBe(PARTIAL)
    expect(kv.get('rd.phone.noLogs')).toBe(NO_LOGS)
  })

  it('„Wyloguj” pada przy usuwaniu folderu: logowanie zostaje – folder i kopia nadal z kontem do sprawdzenia przy logowaniu (T4731, T4183)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    await failedStart()
    refuseRemove.add('rd.phone.folder')
    const { giveUpCopy, usePhone } = await import('../../src/mobile/phone')
    await act(async () => void (await giveUpCopy('signout')))
    expect(reload).not.toHaveBeenCalled()
    expect(kv.get('rd.phone.folder')).toBe(FOLDER)
    expect(kv.get('rd.phone.auth')).toBe(AUTH)
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
    expect(usePhone.getState().message).toMatch(/Preferences/)
  })

  it('„Wyloguj”: folder usunięty, a wylogowanie pada – znak porzucenia zostaje (kopia czyszczona przy następnym starcie), przyczyna na ekranie, bez przeładowania (T4731)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    const root = await failedStart()
    refuseRemove.add('rd.phone.auth')
    act(() => button(root, 'phone-start-signout')!.click())
    await act(async () => button(root, 'phone-start-signout-confirm')!.click())
    const { usePhone } = await import('../../src/mobile/phone')
    await vi.waitFor(() => expect(usePhone.getState().message).toMatch(/Preferences/))
    expect(reload).not.toHaveBeenCalled()
    expect(kv.has('rd.phone.folder')).toBe(false)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
    // The folder forgotten: the screen no longer says its copy stays; „Wyloguj” can be tried again.
    expect(usePhone.getState().folder).toBeNull()
    expect(root.textContent).not.toContain('Kopia folderu i zmiany zostają na telefonie')
    expect(button(root, 'phone-start-signout')!.disabled).toBe(false)
  })

  it('zamknięcie folderu nie zdążyło przed przeładowaniem: następny start z porzuconą kopią opróżnia plan powiadomień iOS i usuwa znaki dni (T4732)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.partialLogs', PARTIAL)
    kv.set('rd.phone.noLogs', NO_LOGS)
    const plan = vi.spyOn(stub.notifications, 'plan')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    expect(plan).toHaveBeenCalledWith([])
    expect(kv.has('rd.phone.partialLogs')).toBe(false)
    expect(kv.has('rd.phone.noLogs')).toBe(false)
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
  })

  it('czyszczenie porzuconej kopii pada drugi raz z rzędu: baza IndexedDB usunięta w całości, start idzie dalej na pustej (T4733)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    const factory = new FakeIdb()
    vi.stubGlobal('indexedDB', factory)
    let idb = await import('../../src/mobile/vfs/idb')
    const db = await idb.openPhoneDb()
    await new idb.IdbVfsPersistence(db).write([{ path: '/rd/rd.json', data: new TextEncoder().encode('{}'), mtimeMs: 1, meta: null, dirty: 1 }], [])
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    kv.set('rd.phone.dropCopy', '1')
    let phone = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    // The first failure: the failed start's screen, as before (T4672) – counted.
    await vi.waitFor(() => expect(phone.usePhone.getState().phase).toBe('failed'), { timeout: 10_000 })
    expect(kv.get('rd.phone.dropFailures')).toBe('1')
    // „Spróbuj ponownie” (a reload – the modules fresh, the values and IndexedDB as they are): the clearing fails again – the
    // database goes whole.
    vi.resetModules()
    document.body.innerHTML = '<div id="root"></div>'
    idb = await import('../../src/mobile/vfs/idb')
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    phone = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(phone.usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    expect(await new idb.IdbVfsPersistence(await idb.openPhoneDb()).load()).toEqual([])
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
    expect(kv.has('rd.phone.dropFailures')).toBe(false)
    expect(phone.usePhone.getState().memoryOnly).toBe(false)
  })

  it('baza nie daje się ani wyczyścić, ani usunąć: kopia tylko w pamięci z widocznym komunikatem, że zmiany nie zostaną zachowane – nie po cichu (T4733)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    const factory = new FakeIdb()
    factory.failDelete = true
    vi.stubGlobal('indexedDB', factory)
    const idb = await import('../../src/mobile/vfs/idb')
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.dropFailures', '1')
    const { usePhone, MEMORY_ONLY_TEXT } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    await act(async () => undefined)
    expect(usePhone.getState().memoryOnly).toBe(true)
    expect(document.querySelector('[data-testid="phone-memory-only"]')?.textContent).toBe(MEMORY_ONLY_TEXT)
    expect(MEMORY_ONLY_TEXT).toMatch(/przepadną/)
    // Tried again at the next start (the old copy is never read while the mark stands).
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('porzucenie udane: przyciski zostają nieczynne do przeładowania (T4734)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.startFailures', '1')
    const root = await failedStart()
    act(() => button(root, 'phone-start-other')!.click())
    await act(async () => button(root, 'phone-start-other-confirm')!.click())
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce())
    await act(async () => undefined)
    expect(button(root, 'phone-start-retry')!.disabled).toBe(true)
    expect(button(root, 'phone-start-other-confirm')!.disabled).toBe(true)
    expect(button(root, 'phone-start-signout')!.disabled).toBe(true)
  })
})

describe('przegląd TELN2 r4: porzucona kopia – plan podpisu, baza bez odpowiedzi, licznik czyszczeń (T4737–T4744)', () => {
  const PARTIAL = JSON.stringify(['2026-06-01'])
  const NO_LOGS = JSON.stringify(['2026-05-01'])
  const H = 3_600_000

  /** The app's start with the timers faked (IndexedDB that never answers): the time moved on until `done` or 2 min. */
  async function startTimed(done: () => boolean): Promise<void> {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      await act(async () => {
        await import('../../src/mobile/main')
      })
      for (let i = 0; i < 120 && !done(); i++) await vi.advanceTimersByTimeAsync(1_000)
    } finally {
      vi.useRealTimers()
    }
    await act(async () => undefined)
  }

  it('porzucona kopia wyczyszczona przy starcie: plan iOS zostaje z powiadomieniem o podpisie (D861) – znaki dni zapomniane po wczytaniu hosta (T4737)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const expires = Date.now() + 3 * 24 * H
    stub.signingExpiry = async () => expires
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.partialLogs', PARTIAL)
    kv.set('rd.phone.noLogs', NO_LOGS)
    const plan = vi.spyOn(stub.notifications, 'plan')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    await vi.waitFor(() => expect(plan).toHaveBeenCalled())
    expect(plan.mock.calls.at(-1)![0].map((n) => n.key)).toEqual([`signing:${expires}`])
    expect(kv.has('rd.phone.partialLogs')).toBe(false)
    expect(kv.has('rd.phone.noLogs')).toBe(false)
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
  })

  it('porzucona kopia wyczyszczona przy starcie: znaki jej pierwszej kopii (`rd.phone.copied`, `rd.phone.copyGone`) też zapomniane (D851, T4780, T4807)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.copied', 'F1')
    kv.set('rd.phone.copyGone', 'F1')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    // The same folder chosen again: its first copy is no copy iOS removed.
    expect(kv.has('rd.phone.copied')).toBe(false)
    expect(kv.has('rd.phone.copyGone')).toBe(false)
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
  })

  it('odczyt kopii z IndexedDB nie odpowiada: start nie wisi na „Uruchamianie…” – ekran nieudanego startu (D852, przegląd scalenia TELN1, T4804)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    vi.spyOn(Vfs.prototype, 'load').mockImplementation(() => new Promise<void>(() => undefined))
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('failed')
    expect(usePhone.getState().message).toContain('IndexedDB')
  })

  it('kopia wczytuje się 12 s (duże lustro, wolny telefon): start przechodzi – bez ekranu nieudanego startu (przegląd scalenia r2, T4821)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    const load = Vfs.prototype.load
    vi.spyOn(Vfs.prototype, 'load').mockImplementation(function (this: InstanceType<typeof Vfs>) {
      return new Promise<void>((r) => setTimeout(r, 12_000)).then(() => load.call(this))
    })
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('signin')
  })

  it('kopia nie odpowiada: ekran tylko ze „Spróbuj ponownie” – wolny odczyt nie liczy się do nieudanych startów, bez „Inny folder” i „Wyloguj” (przegląd scalenia r2, T4821)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    kv.set('rd.phone.folder', FOLDER)
    // A start failed before (its read refused): the next one too slow is not the second.
    kv.set('rd.phone.startFailures', '1')
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    vi.spyOn(Vfs.prototype, 'load').mockImplementation(() => new Promise<void>(() => undefined))
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('failed')
    expect(kv.get('rd.phone.startFailures')).toBe('1')
    const root = document.getElementById('root')!
    expect(root.querySelector('[data-testid="phone-start-retry"]')).not.toBeNull()
    expect(root.textContent).toContain('Kopia folderu i zmiany zostają na telefonie')
    expect(root.querySelector('[data-testid="phone-start-other"]')).toBeNull()
    expect(root.querySelector('[data-testid="phone-start-signout"]')).toBeNull()
    expect(root.querySelector('[data-testid="phone-start-warning"]')).toBeNull()
  })

  it('stan synchronizacji z IndexedDB nie odpowiada przy starcie: kopia nie wisi – folder z lustra, jak przy stanie nieczytelnym (T4804)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const idb = await import('../../src/mobile/vfs/idb')
    const db = await idb.openPhoneDb()
    await new idb.IdbVfsPersistence(db).write([{ path: '/rd/rd.json', data: new TextEncoder().encode('{"schema":1,"settings":[]}'), mtimeMs: 1, meta: null, dirty: 0 }], [])
    db.close()
    vi.spyOn(idb.IdbSyncPersistence.prototype, 'get').mockImplementation(() => new Promise<never>(() => undefined))
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('ready')
  })

  it('baza telefonu się nie otwiera, a kopia porzucona: znaki dni zapomniane, kopia w pamięci z komunikatem, znak porzucenia zostaje (T4739)', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('UnknownError: open')
      }
    })
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.partialLogs', PARTIAL)
    kv.set('rd.phone.noLogs', NO_LOGS)
    const { usePhone, MEMORY_ONLY_TEXT } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    await act(async () => undefined)
    expect(kv.has('rd.phone.partialLogs')).toBe(false)
    expect(kv.has('rd.phone.noLogs')).toBe(false)
    expect(usePhone.getState().memoryOnly).toBe(true)
    expect(document.querySelector('[data-testid="phone-memory-only"]')?.textContent).toBe(MEMORY_ONLY_TEXT)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('baza telefonu się nie otwiera (bez porzuconej kopii): kopia w pamięci z komunikatem, nie po cichu (T4739)', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new Error('UnknownError: open')
      }
    })
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    await act(async () => undefined)
    expect(usePhone.getState().memoryOnly).toBe(true)
    expect(document.querySelector('[data-testid="phone-memory-only"]')).not.toBeNull()
  })

  it('baza usunięta, a jej ponowne otwarcie nie odpowiada: start nie wisi – kopia w pamięci z komunikatem (T4740)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    const factory = new FakeIdb()
    // The start's open answers, the one after the deletion never does.
    factory.hangOpenFrom = 1
    vi.stubGlobal('indexedDB', factory)
    const idb = await import('../../src/mobile/vfs/idb')
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    kv.set('rd.phone.dropCopy', '1')
    kv.set('rd.phone.dropFailures', '1')
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('signin')
    expect(usePhone.getState().memoryOnly).toBe(true)
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('pierwsze otwarcie bazy nie odpowiada: start nie wisi – kopia w pamięci z komunikatem (T4744)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    const factory = new FakeIdb()
    factory.hangOpenFrom = 0
    vi.stubGlobal('indexedDB', factory)
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('signin')
    expect(usePhone.getState().memoryOnly).toBe(true)
  })

  it('czyszczenie porzuconej kopii nie odpowiada: liczone jak nieudane – ekran nieudanego startu, licznik 1 (T4744)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const idb = await import('../../src/mobile/vfs/idb')
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockImplementation(() => new Promise<void>(() => undefined))
    kv.set('rd.phone.dropCopy', '1')
    const { usePhone } = await import('../../src/mobile/phone')
    await startTimed(() => usePhone.getState().phase !== 'starting')
    expect(usePhone.getState().phase).toBe('failed')
    expect(kv.get('rd.phone.dropFailures')).toBe('1')
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
  })

  it('nowe porzucenie zeruje licznik nieudanych czyszczeń poprzedniego (T4743)', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.startFailures', '1')
    kv.set('rd.phone.dropFailures', '1')
    await failedStart()
    const { giveUpCopy } = await import('../../src/mobile/phone')
    await act(async () => void (await giveUpCopy('folder')))
    expect(reload).toHaveBeenCalledOnce()
    expect(kv.get('rd.phone.dropCopy')).toBe('1')
    expect(kv.has('rd.phone.dropFailures')).toBe(false)
  })

  it('licznik nieudanych czyszczeń nie zapisuje się: liczone jak ostatnia próba – baza usunięta, start idzie dalej (T4743)', async () => {
    const { FakeIdb } = await import('./fakeIdb')
    vi.stubGlobal('indexedDB', new FakeIdb())
    const idb = await import('../../src/mobile/vfs/idb')
    const db = await idb.openPhoneDb()
    await new idb.IdbVfsPersistence(db).write([{ path: '/rd/rd.json', data: new TextEncoder().encode('{}'), mtimeMs: 1, meta: null, dirty: 1 }], [])
    vi.spyOn(idb.IdbVfsPersistence.prototype, 'clear').mockRejectedValue(new Error('UnknownError: clear'))
    kv.set('rd.phone.dropCopy', '1')
    refuseSet.add('rd.phone.dropFailures')
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'), { timeout: 10_000 })
    expect(usePhone.getState().memoryOnly).toBe(false)
    vi.mocked(idb.IdbVfsPersistence.prototype.clear).mockRestore()
    expect(await new idb.IdbVfsPersistence(await idb.openPhoneDb()).load()).toEqual([])
    expect(kv.has('rd.phone.dropCopy')).toBe(false)
  })
})

describe('dryf FI #15: „Wyloguj” po nieudanym starcie zdejmuje powiadomienia dostarczone – jak wylogowanie w ustawieniach', () => {
  it('„Wyloguj”: dostarczone zdjęte przed przeładowaniem', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.auth', AUTH)
    kv.set('rd.phone.startFailures', '1')
    await failedStart()
    const { giveUpCopy } = await import('../../src/mobile/phone')
    await act(async () => void (await giveUpCopy('signout')))
    expect(reload).toHaveBeenCalledOnce()
    // Once, while the page was not reloaded yet.
    expect(cleared).toEqual(['0'])
  })

  it('„Inny folder”: dostarczone zostają', async () => {
    kv.set('rd.phone.folder', FOLDER)
    kv.set('rd.phone.startFailures', '1')
    await failedStart()
    const { giveUpCopy } = await import('../../src/mobile/phone')
    await act(async () => void (await giveUpCopy('folder')))
    expect(reload).toHaveBeenCalledOnce()
    expect(cleared).toEqual([])
  })
})
