// @vitest-environment jsdom
// P-36 (review H-4; D852): the mirror's read failing at the phone's start (the database opened, its first read failed – WebKit's
// „UnknownError” of the IndexedDB server) – a screen „Nie udało się wczytać kopii folderu” with the cause and „Spróbuj ponownie”
// (the start again), never the sign-in's screen saying the build has no Azure registration (it would send the user to rebuild or
// reinstall the app – the copy lost); nothing of the copy deleted. The real `main.tsx` with the real screens; stand-ins: the
// platform (Capacitor) and the folder's window (Shell).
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

let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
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
})

describe('P-36: start telefonu, gdy odczyt kopii folderu z IndexedDB zawodzi', () => {
  it('ekran „Nie udało się wczytać kopii folderu” z przyczyną i „Spróbuj ponownie” (start od nowa), bez ekranu „brak rejestracji w Azure”', async () => {
    const { Vfs } = await import('../../src/mobile/vfs/vfs')
    const reset = vi.spyOn(Vfs.prototype, 'reset')
    // WebKit: the database opens, its first read fails (UnknownError of the IndexedDB server).
    vi.spyOn(Vfs.prototype, 'load').mockRejectedValue(new Error('UnknownError: An internal error was encountered in the Indexed Database server'))
    const { usePhone } = await import('../../src/mobile/phone')
    await act(async () => {
      await import('../../src/mobile/main')
    })
    await vi.waitFor(() => expect(usePhone.getState().phase).toBe('failed'))
    await act(async () => undefined)
    const root = document.getElementById('root')!
    expect(root.textContent).toContain('Nie udało się wczytać kopii folderu')
    // The cause is said on the screen…
    expect(root.querySelector('[data-testid="phone-message"]')?.textContent).toContain('UnknownError')
    // …the build has its client id: the screen never says it has none.
    expect(root.querySelector('[data-testid="phone-no-client"]')).toBeNull()
    // „Spróbuj ponownie” starts the app again; nothing of the copy is deleted.
    const retry = root.querySelector<HTMLButtonElement>('[data-testid="phone-start-retry"]')!
    expect(retry.textContent).toBe('Spróbuj ponownie')
    act(() => retry.click())
    expect(reload).toHaveBeenCalledOnce()
    expect(reset).not.toHaveBeenCalled()
    expect(root.querySelectorAll('button')).toHaveLength(1)
  })
})
