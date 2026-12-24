// D1128: the iPhone's addresses through Capacitor's App plugin (built into the .ipa – no new native code). The app's link reaches its
// listener from the start; the sign-in's listener still takes only its own redirect.
import { describe, expect, it, vi } from 'vitest'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'

const native = vi.hoisted(() => ({ listeners: new Map<string, Set<(e: { url: string }) => void>>() }))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, CapacitorHttp: {}, registerPlugin: () => ({}) }))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name: string, cb: (e: { url: string }) => void) => {
      const all = native.listeners.get(name) ?? new Set()
      native.listeners.set(name, all.add(cb))
      return { remove: async () => void all.delete(cb) }
    }
  }
}))
vi.mock('@capacitor/browser', () => ({ Browser: { open: async () => undefined, close: async () => undefined, addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: { addListener: async () => ({ remove: async () => undefined }) } }))
vi.mock('@capacitor/preferences', () => ({ Preferences: {} }))

const iosOpens = (url: string) => native.listeners.get('appUrlOpen')?.forEach((cb) => cb({ url }))

describe('D1128: adresy, którymi iOS otwiera aplikację', () => {
  it('link trafia do nasłuchu od startu; logowanie przyjmuje tylko swój adres i przyjmuje go jak dotąd', async () => {
    vi.stubGlobal('window', { __RD_PHONE_TEST__: { version: '1.71.0' } })
    const platform = (await import('../../src/mobile/platform')).createPlatform()
    const got: string[] = []
    platform.onLink!((url) => got.push(url))
    let back: string | null = null
    const signing = platform.signIn('https://login.example/authorize').then((url) => (back = url))
    iosOpens('regulatedday://dodaj?tekst=A')
    await new Promise((r) => setImmediate(r))
    expect(back).toBeNull()
    iosOpens(`${REDIRECT_URI}?code=c&state=s`)
    await signing
    expect(back).toBe(`${REDIRECT_URI}?code=c&state=s`)
    expect(got).toEqual(['regulatedday://dodaj?tekst=A', `${REDIRECT_URI}?code=c&state=s`])
  })
})
