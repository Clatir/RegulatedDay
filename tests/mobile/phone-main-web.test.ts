// @vitest-environment jsdom
// The phone's start with its own update (D833, `src/mobile/main.tsx`): the first screen up – `mounted`; a start that failed on a new web
// app's trial launch – the native part goes back to the last good one and reloads the page: no failure's screen (nor its count, D890) for
// a version that is not kept; any other failed start – its screen as before (D852). A copy read too slowly (`SlowLoadError`, T4821) is
// no failure of the version (T4525): its screen („Spróbuj ponownie”) on the spot, only „slow” – the trial has no verdict (T4532).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: string[] = []
let reloading = false
let slow = false
let silentSlow = false
const mount = vi.fn()
class SlowTest extends Error {}
const startPhone = vi.fn(async () => {
  throw slow ? new SlowTest('IndexedDB: kopia folderu nie wczytała się w ciągu minuty') : new Error('IndexedDB: kopia folderu nieczytelna')
})
const startFailed = vi.fn(async () => undefined)
const slowStart = (e: unknown) => e instanceof SlowTest

vi.mock('../../src/mobile/globals', () => ({}))
const kv = { get: async () => null, set: async () => undefined, remove: async () => undefined }
const web = {
  state: async () => ({ enabled: true, test: false, auto: true, native: '1.50.0', builtin: '1.50.0', running: '1.51.0', current: null, trial: '1.51.0', suspect: null, bad: [], failed: null }),
  check: async () => ({ error: 'network' }),
  install: async () => ({ error: 'network' }),
  boot: async (stage: string, page?: string) => {
    calls.push(`${stage} ${page}`)
    // A native part that never answers „slow” (T4546): the screen must not wait for it.
    if (stage === 'slow' && silentSlow) return new Promise<never>(() => undefined)
    return stage === 'failed' ? { reloading } : {}
  },
  setAuto: async () => undefined
}
vi.mock('../../src/mobile/platform', () => ({
  createPlatform: () => ({ version: '1.51.0', kv, notifications: {}, openUrl: async () => undefined, copyText: async () => undefined, onForeground: () => undefined, web })
}))
vi.mock('../../src/mobile/host/host', () => ({ PhoneHost: class { api = {} } }))
vi.mock('../../src/mobile/hostRef', () => ({ setPhoneHost: () => undefined }))
vi.mock('../../src/mobile/banners', () => ({ loadBanners: async () => undefined }))
vi.mock('../../src/mobile/textSize', () => ({ loadTextSize: async () => undefined }))
vi.mock('../../src/mobile/phone', () => ({ startPhone, startFailed, slowStart, usePhone: { getState: () => ({ phase: 'starting' }), subscribe: () => () => undefined } }))
vi.mock('../../src/mobile/app/PhoneApp', () => ({ mount }))

beforeEach(() => {
  vi.resetModules()
  calls.length = 0
  slow = false
  silentSlow = false
  startFailed.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  ;(window as { __RD_PHONE_TEST__?: { notes: string } }).__RD_PHONE_TEST__ = { notes: '' }
  // This page's web app, as its build writes it into index.html (T4524).
  document.head.innerHTML = '<meta name="rd-web-version" content="1.51.0">'
})

describe('start telefonu z aktualizacją ekranów (D833)', () => {
  it('nowa wersja na próbnym uruchomieniu nie wstała – część natywna wraca do poprzedniej, bez ekranu błędu', async () => {
    reloading = true
    // The start's whole course awaited – never a fixed wait.
    await (await import('../../src/mobile/main')).booted
    // Every signal names the page that sends it (T4524).
    expect(calls).toEqual(['mounted 1.51.0', 'failed 1.51.0'])
    expect(startFailed).not.toHaveBeenCalled()
  })

  it('wersja wbudowana albo już dobra – ekran nieudanego startu jak dotąd', async () => {
    reloading = false
    await (await import('../../src/mobile/main')).booted
    expect(startFailed).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['mounted 1.51.0', 'failed 1.51.0'])
  })

  it('kopia czytana za wolno (SlowLoadError) – ekran „Spróbuj ponownie” na miejscu, bez porażki i przeładowania; sygnał „slow” (T4525, T4532)', async () => {
    reloading = true
    slow = true
    await (await import('../../src/mobile/main')).booted
    // „slow” – the trial a trial again (its launch note gone): closing the app on this screen never makes it a suspect.
    expect(calls).toEqual(['mounted 1.51.0', 'slow 1.51.0'])
    expect(startFailed).toHaveBeenCalledTimes(1)
  })

  it('„slow” bez odpowiedzi części natywnej – ekran „Spróbuj ponownie” i tak od razu (T4546)', async () => {
    slow = true
    silentSlow = true
    void (await import('../../src/mobile/main')).booted
    await vi.waitFor(() => expect(startFailed).toHaveBeenCalledTimes(1))
    expect(calls).toEqual(['mounted 1.51.0', 'slow 1.51.0'])
  })
})
