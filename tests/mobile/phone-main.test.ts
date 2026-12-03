// @vitest-environment jsdom
// The phone's start (`src/mobile/main.tsx`): the screens mount without waiting for the closed banners (review, round 1) – a slow or stuck
// read of the phone's values never holds the first screen (the banners wait for it themselves, `loaded` in `banners.ts`).
import { describe, expect, it, vi } from 'vitest'

const mount = vi.fn()
const loadBanners = vi.fn(() => new Promise<void>(() => undefined))
const startPhone = vi.fn(async () => undefined)

vi.mock('../../src/mobile/globals', () => ({}))
vi.mock('../../src/mobile/platform', () => ({ createPlatform: () => ({ version: '1.48.0', kv: {}, notifications: {}, openUrl: async () => undefined, copyText: async () => undefined }) }))
vi.mock('../../src/mobile/host/host', () => ({ PhoneHost: class { api = {} } }))
vi.mock('../../src/mobile/hostRef', () => ({ setPhoneHost: () => undefined }))
vi.mock('../../src/mobile/banners', () => ({ loadBanners }))
vi.mock('../../src/mobile/phone', () => ({ startPhone, usePhone: { setState: () => undefined } }))
vi.mock('../../src/mobile/app/PhoneApp', () => ({ mount }))

describe('start telefonu', () => {
  it('ekrany montują się, choć odczyt zamkniętych banerów jeszcze trwa', async () => {
    ;(window as { __RD_PHONE_TEST__?: { notes: string } }).__RD_PHONE_TEST__ = { notes: 'Nowość.' }
    await import('../../src/mobile/main')
    await vi.waitFor(() => expect(mount).toHaveBeenCalledTimes(1))
    expect(loadBanners).toHaveBeenCalledWith({}, '1.48.0', 'Nowość.')
    await vi.waitFor(() => expect(startPhone).toHaveBeenCalledTimes(1))
  })
})
