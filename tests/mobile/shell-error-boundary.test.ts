// @vitest-environment jsdom
// Dryf FI #3 (FI PhoneApp @ adfd8dd – `<ErrorBoundary>` wokół powłoki; T707): ekran telefonu, który się nie rysuje, nie zostawia
// białej strony – „Ten widok napotkał błąd” z „Spróbuj ponownie”, a w powłoce dolne menu dalej prowadzi gdzie indziej i „Wróć do
// „Dziś”” wraca do okna. Część globalna powłoki („Do Skrzynki”) zamyka się z komunikatem.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { closeToast, useUi } from '@renderer/store/ui'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'

const fail = vi.hoisted(() => ({ settings: false, quick: false, splash: false }))

vi.mock('@renderer/app/App', async (orig) => {
  const m = await orig<typeof import('@renderer/app/App')>()
  return { ...m, App: () => 'okno' }
})
vi.mock('../../src/mobile/app/PhoneSettings', async (orig) => {
  const m = await orig<typeof import('../../src/mobile/app/PhoneSettings')>()
  return {
    ...m,
    PhoneSettings: () => {
      if (fail.settings) throw new Error('ustawienia pękły')
      return 'ustawienia'
    }
  }
})
vi.mock('@renderer/widget/QuickApp', () => ({
  QuickApp: () => {
    if (fail.quick) throw new Error('pole pękło')
    return null
  }
}))
vi.mock('../../src/mobile/app/Connect', async (orig) => {
  const m = await orig<typeof import('../../src/mobile/app/Connect')>()
  return {
    ...m,
    Splash: () => {
      if (fail.splash) throw new Error('start pękł')
      return 'start'
    }
  }
})

const SYNC = { pending: 0, lastSync: null, progress: null, copies: [], failed: [], left: [], message: null }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({
    computerId: 'iphone-a1b2c3',
    notifyOn: true,
    appVersion: '1.48.0',
    signingExpiry: null,
    phoneOut: { on: () => () => undefined },
    navigateOut: { on: () => () => undefined },
    setNotify: async () => undefined,
    refreshNoticePermission: () => undefined
  } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  fail.settings = fail.quick = fail.splash = false
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(window as unknown as { rd: RdApi }).rd = new Proxy({} as RdApi, { get: (_t, name) => (String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
  useUi.setState({ page: 'today', day: null })
  usePhone.setState({ phase: 'ready', message: null, busy: false, expired: false, sync: { ...SYNC, state: 'idle' } })
  el = document.createElement('div')
  el.id = 'root'
  document.body.appendChild(el)
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ''
  for (const t of useUi.getState().toasts) closeToast(t.id)
  vi.restoreAllMocks()
})

const byId = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (e: Element) => act(() => void e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))

describe('dryf FI #3: granice błędów telefonu', () => {
  it('„Telefon i synchronizacja” pada przy rysowaniu: ekran błędu, dolne menu zostaje; „Wróć do „Dziś”” – okno', async () => {
    fail.settings = true
    const { Shell, usePhoneTab } = await import('../../src/mobile/app/Shell')
    usePhoneTab.setState({ tab: 'phone', quick: false })
    act(() => {
      root = createRoot(el)
      root.render(createElement(Shell))
    })
    expect(byId('phone-shell')).not.toBeNull()
    expect(byId('error-boundary')?.textContent).toContain('Ten widok napotkał błąd')
    expect(byId('phone-nav-today')).not.toBeNull()
    // The phone has no folder of logs.
    expect(byId('error-boundary-logs')).toBeNull()
    click(byId('error-boundary-home')!)
    expect(usePhoneTab.getState().tab).toBe('main')
    expect(byId('error-boundary')).toBeNull()
  })

  it('arkusz „Do Skrzynki” pada: zamknięty z komunikatem, powłoka działa', async () => {
    fail.quick = true
    const { Shell, usePhoneTab } = await import('../../src/mobile/app/Shell')
    usePhoneTab.setState({ tab: 'main', quick: false })
    act(() => {
      root = createRoot(el)
      root.render(createElement(Shell))
    })
    act(() => usePhoneTab.setState({ quick: true }))
    expect(usePhoneTab.getState().quick).toBe(false)
    expect(byId('phone-shell')).not.toBeNull()
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Okno „Do Skrzynki” zamknięte po błędzie widoku (pole pękło). Dane na dysku nie zostały naruszone.'])
  })

  it('ekran łączenia pada (korzeń aplikacji): „Ten widok napotkał błąd” z „Spróbuj ponownie”, nie biała strona', async () => {
    fail.splash = true
    usePhone.setState({ phase: 'starting' })
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const { mount } = await import('../../src/mobile/app/PhoneApp')
    act(() => mount())
    expect(byId('error-boundary')?.textContent).toContain('Ten widok napotkał błąd')
    expect(byId('error-boundary-retry')).not.toBeNull()
  })
})
