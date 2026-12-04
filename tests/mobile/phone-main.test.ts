// @vitest-environment jsdom
// The phone's start (`src/mobile/main.tsx`): the screens mount without waiting for the closed banners (review, round 1) – a slow or stuck
// read of the phone's values never holds the first screen (the banners wait for it themselves, `loaded` in `banners.ts`); nor does the
// read of „Rozmiar tekstu” (D863) – waited for a moment at most (review of the TELN2 + TELN3 merge, T4792).
import { describe, expect, it, vi } from 'vitest'

const mount = vi.fn()
const loadBanners = vi.fn(() => new Promise<void>(() => undefined))
const startPhone = vi.fn(async () => undefined)

vi.mock('../../src/mobile/globals', () => ({}))
/** The phone's values: a read that never answers (iOS's Preferences stuck). */
const kv = { get: () => new Promise<string | null>(() => undefined), set: async () => undefined, remove: async () => undefined }
vi.mock('../../src/mobile/platform', () => ({ createPlatform: () => ({ version: '1.48.0', kv, notifications: {}, openUrl: async () => undefined, copyText: async () => undefined }) }))
vi.mock('../../src/mobile/host/host', () => ({ PhoneHost: class { api = {} } }))
vi.mock('../../src/mobile/hostRef', () => ({ setPhoneHost: () => undefined }))
vi.mock('../../src/mobile/banners', () => ({ loadBanners }))
vi.mock('../../src/mobile/phone', () => ({ startPhone, usePhone: { setState: () => undefined } }))
vi.mock('../../src/mobile/app/PhoneApp', () => ({ mount }))

describe('start telefonu', () => {
  it('ekrany montują się, choć odczyt zamkniętych banerów i rozmiaru tekstu jeszcze trwa', async () => {
    ;(window as { __RD_PHONE_TEST__?: { notes: string } }).__RD_PHONE_TEST__ = { notes: 'Nowość.' }
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(mount).toHaveBeenCalledTimes(1), { timeout: 5_000 })
    expect(loadBanners).toHaveBeenCalledWith(kv, '1.48.0', 'Nowość.')
    await vi.waitFor(() => expect(startPhone).toHaveBeenCalledTimes(1))
  })
})
