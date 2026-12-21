// The iPhone's platform over the app's own plugin `RdNative` (ios/App/App/RdNative.swift; its Swift is built only in CI's `ios`
// job): D860 (review H-11) – a `mailto:` address opens in iOS's Mail (Capacitor's Browser shows only web pages – its English
// error before); P-37 – the sign-in's keychain; D861 – the signature's expiry. Capacitor's modules stand-ins.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const native = vi.hoisted(() => ({
  browser: [] as string[],
  external: [] as string[],
  opened: true,
  /** The plugin's own (English) rejection – a build without `RdNative`, an address iOS cannot parse. */
  reject: null as string | null,
  keychain: new Map<string, string>(),
  expiresAt: null as number | null,
  /** The notices iOS shows (the lock screen, the notification centre). */
  delivered: [] as Array<{ id: number; title: string; body: string; extra?: unknown }>,
  removedAll: 0
}))

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  CapacitorHttp: { request: async () => ({ status: 200, headers: {}, data: null }) },
  registerPlugin: (name: string) => {
    if (name !== 'RdNative') throw new Error(`unknown plugin ${name}`)
    return {
      openExternal: async ({ url }: { url: string }) => {
        if (native.reject) throw new Error(native.reject)
        native.external.push(url)
        return { opened: native.opened }
      },
      secretGet: async ({ key }: { key: string }) => (native.keychain.has(key) ? { value: native.keychain.get(key) } : {}),
      secretSet: async ({ key, value }: { key: string; value: string }) => void native.keychain.set(key, value),
      secretRemove: async ({ key }: { key: string }) => void native.keychain.delete(key),
      signing: async () => (native.expiresAt == null ? {} : { expiresAt: native.expiresAt })
    }
  }
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: async () => ({ remove: async () => undefined }),
    getDeliveredNotifications: async () => ({ notifications: [...native.delivered] }),
    removeDeliveredNotifications: async ({ notifications }: { notifications: Array<{ id: number }> }) => {
      native.delivered = native.delivered.filter((n) => !notifications.some((x) => x.id === n.id))
    },
    removeAllDeliveredNotifications: async () => {
      native.removedAll++
      native.delivered = []
    }
  }
}))
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/browser', () => ({
  Browser: {
    open: async ({ url }: { url: string }) => {
      if (native.reject) throw new Error(native.reject)
      native.browser.push(url)
    },
    close: async () => undefined,
    addListener: async () => ({ remove: async () => undefined })
  }
}))
vi.mock('@capacitor/preferences', () => ({ Preferences: { get: async () => ({ value: null }), set: async () => undefined, remove: async () => undefined } }))

beforeEach(() => {
  native.browser = []
  native.external = []
  native.opened = true
  native.reject = null
  native.keychain = new Map()
  native.expiresAt = null
  native.delivered = []
  native.removedAll = 0
  vi.stubGlobal('window', { __RD_PHONE_TEST__: { version: '1.48.0' } })
})

const platform = async () => (await import('../../src/mobile/platform')).createPlatform()

describe('D860: adres mailto: na iPhonie', () => {
  it('mailto: – Poczta iOS (aplikacja systemu), nie przeglądarka aplikacji; http i https – przeglądarka', async () => {
    const p = await platform()
    await p.openUrl('mailto:ktos@example.com?subject=Plan')
    await p.openUrl('https://example.com/a')
    expect(native.external).toEqual(['mailto:ktos@example.com?subject=Plan'])
    expect(native.browser).toEqual(['https://example.com/a'])
  })

  it('żadna aplikacja nie otworzyła adresu – polski błąd (okno mówi „Nie otworzono adresu: …”)', async () => {
    native.opened = false
    const p = await platform()
    const { NO_APP_TEXT } = await import('../../src/mobile/platform')
    await expect(p.openUrl('mailto:ktos@example.com')).rejects.toThrow(NO_APP_TEXT)
  })

  it('wtyczka odrzuca adres po angielsku (brak RdNative w buildzie, adres nieczytelny dla iOS) – błąd po polsku, nie jej tekst', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const p = await platform()
    const { OPEN_FAILED_TEXT } = await import('../../src/mobile/platform')
    const said = async (url: string): Promise<string> => ((await p.openUrl(url).then(() => null, (e: unknown) => e)) as Error).message
    native.reject = 'Must provide an address'
    expect(await said('mailto:ktos@example.com')).toBe(OPEN_FAILED_TEXT)
    native.reject = '"RdNative" plugin is not implemented on ios'
    expect(await said('mailto:ktos@example.com')).toBe(OPEN_FAILED_TEXT)
    native.reject = 'Invalid URL'
    expect(await said('https://example.com/a')).toBe(OPEN_FAILED_TEXT)
    expect(OPEN_FAILED_TEXT).toMatch(/^iPhone/)
  })
})

describe('P-37 i D861: pęk kluczy i podpis aplikacji przez RdNative', () => {
  it('secret – pęk kluczy (odczyt, zapis, usunięcie)', async () => {
    const p = await platform()
    expect(await p.secret!.get('rd.phone.auth')).toBeNull()
    await p.secret!.set('rd.phone.auth', '{"refreshToken":"r"}')
    expect(native.keychain.get('rd.phone.auth')).toBe('{"refreshToken":"r"}')
    expect(await p.secret!.get('rd.phone.auth')).toBe('{"refreshToken":"r"}')
    await p.secret!.remove('rd.phone.auth')
    expect(native.keychain.size).toBe(0)
  })

  it('wygaśnięcie podpisu: chwila z profilu albo null (brak profilu – symulator)', async () => {
    const p = await platform()
    expect(await p.signingExpiry!()).toBeNull()
    native.expiresAt = 1_800_000_000_000
    expect(await p.signingExpiry!()).toBe(1_800_000_000_000)
  })
})

// adapted from FI tests/mobile/platform-native.test.ts @ 8ebcf98
describe('dryf FI #15: powiadomienia dostarczone (wylogowanie)', () => {
  it('iPhone: clearDelivered zdejmuje dostarczone powiadomienia folderu, a ostrzeżenie o podpisie AltStore (D861, T4738) zostaje', async () => {
    native.delivered = [
      { id: 1, title: 'Za 5 min: Praca', body: '9:00', extra: { key: 'notice:2026-12-21:start5:b1:0', line: null, day: '2026-12-21' } },
      { id: 2, title: 'Podpis RD może wygasnąć jutro', body: 'Jeśli AltStore go nie odświeżył, otwórz AltStore.', extra: { key: 'signing:1767000000000', line: null, day: '2026-12-28' } },
      { id: 3, title: 'Bez klucza', body: '' }
    ]
    const p = await platform()
    await p.notifications.clearDelivered()
    expect(native.delivered.map((n) => n.id)).toEqual([2])
    expect(native.removedAll).toBe(0)
  })
})
