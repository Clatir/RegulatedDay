// @vitest-environment jsdom
// Przegląd telefonu H-4: nieudany odczyt lustra (IndexedDB) przy starcie telefonu kończy się ślepym zaułkiem.
// Docelowy katalog: tests/mobile/ (np. tests/mobile/phone-start-failed.test.ts; importy względne jak z tests/mobile/).
// Uruchomienie: npx vitest run tests/mobile/phone-start-failed.test.ts --reporter=dot
// Na fa5417cc pada:
//   AssertionError: expected 0 to be greater than 0
//   ❯ expect(root.querySelectorAll('button').length).toBeGreaterThan(0)
// (po dodaniu przycisku pada następna asercja: `phone-no-client` – „Ta wersja aplikacji nie ma jeszcze rejestracji w Azure…”
// pokazane w buildzie z identyfikatorem klienta).
// Przyczyna: src/mobile/phone.ts startPhone – `await files.load()` (i `host.load()`) przed `ctx = …` i przed
// `set({ clientReady })`; src/mobile/main.tsx:22-27 – catch ustawia tylko `phase: 'signin'` z komunikatem błędu. `clientReady`
// zostaje domyślne `false`, więc SignInScreen (src/mobile/app/Connect.tsx) zamiast „Zaloguj w Microsoft” pokazuje
// `phone-no-client` i treść błędu – bez żadnego przycisku (brak „Spróbuj ponownie”). Gdyby przycisk był, signIn() i tak
// rzuciłby „Telefon jeszcze się uruchamia.” (need() poza try).
// Prawdziwy `main.tsx` z prawdziwymi ekranami; atrapy: platforma (Capacitor) i okno folderu (Shell).
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  document.body.innerHTML = '<div id="root"></div>'
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('H-4: start telefonu, gdy odczyt lustra z IndexedDB zawodzi', () => {
  it('ekran po nieudanym starcie daje wyjście (przycisk) i nie twierdzi, że wersja nie ma rejestracji w Azure', async () => {
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    // WebKit: the database opens, its first read fails (UnknownError of the IndexedDB server).
    vi.spyOn(Vfs.prototype, 'load').mockRejectedValue(new Error('UnknownError: An internal error was encountered in the Indexed Database server'))
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('signin'))
    await act(async () => undefined)
    const root = document.getElementById('root')!
    // The error is said on the screen…
    expect(root.querySelector('[data-testid="phone-message"]')?.textContent).toContain('UnknownError')
    // A way out: some button on the screen (a retry of the start, or the sign-in that works).
    expect(root.querySelectorAll('button').length).toBeGreaterThan(0)
    // …and the build has its client id: the screen must not say it has none (it would send the user to rebuild the app).
    expect(root.querySelector('[data-testid="phone-no-client"]')).toBeNull()
  })
})
