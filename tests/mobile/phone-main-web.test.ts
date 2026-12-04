// @vitest-environment jsdom
// The phone's start with its own update (D833, `src/mobile/main.tsx`): the first screen up – `mounted`; a start that failed on a new web
// app's trial launch – the native part goes back to the last good one and reloads the page: no failure's screen (nor its count, D890) for
// a version that is not kept; any other failed start – its screen as before (D852).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: string[] = []
let reloading = false
const mount = vi.fn()
const startPhone = vi.fn(async () => {
  throw new Error('IndexedDB: kopia folderu nieczytelna')
})
const startFailed = vi.fn(async () => undefined)

vi.mock('../../src/mobile/globals', () => ({}))
const kv = { get: async () => null, set: async () => undefined, remove: async () => undefined }
const web = {
  state: async () => ({ enabled: true, test: false, auto: true, native: '1.50.0', builtin: '1.50.0', running: '1.51.0', current: null, trial: '1.51.0', bad: [], failed: null }),
  check: async () => ({ error: 'network' }),
  install: async () => ({ error: 'network' }),
  boot: async (stage: string) => {
    calls.push(stage)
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
vi.mock('../../src/mobile/phone', () => ({ startPhone, startFailed, usePhone: { getState: () => ({ phase: 'starting' }), subscribe: () => () => undefined } }))
vi.mock('../../src/mobile/app/PhoneApp', () => ({ mount }))

beforeEach(() => {
  vi.resetModules()
  calls.length = 0
  startFailed.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(window as { __RD_PHONE_TEST__?: { notes: string } }).__RD_PHONE_TEST__ = { notes: '' }
})

describe('start telefonu z aktualizacją ekranów (D833)', () => {
  it('nowa wersja na próbnym uruchomieniu nie wstała – część natywna wraca do poprzedniej, bez ekranu błędu', async () => {
    reloading = true
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(calls).toEqual(['mounted', 'failed']))
    await new Promise((r) => setTimeout(r, 20))
    expect(startFailed).not.toHaveBeenCalled()
  })

  it('wersja wbudowana albo już dobra – ekran nieudanego startu jak dotąd', async () => {
    reloading = false
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(startFailed).toHaveBeenCalledTimes(1))
    expect(calls).toEqual(['mounted', 'failed'])
  })
})
