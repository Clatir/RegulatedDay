// @vitest-environment jsdom
// The phone's window kept mounted under „Więcej” and the phone's settings (`hidden`, the window's state kept – TEL4): not on view there
// (`OnView`, T4810, T4811 – przegląd scalenia r2, T4825). The question in the row under the bar's line („Dalej?”, D231, D1126) is not reported as seen while
// another tab covers the window – neither at once, nor at the window's focus, nor every 15 s – and is at once when the window is back;
// the sheet „Teraz” (D1127) never stays open behind another tab. The real shell; the window stands in for its top with the real bar.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { noFolderView, type WidgetView } from '@shared/widget'
import { onEscapeLayer } from '@renderer/lib/escape'
import { useDayPanels } from '@renderer/store/dayPanels'
import { usePhoneChrome } from '@renderer/store/phoneChrome'
import { useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { Shell, usePhoneTab } from '../../src/mobile/app/Shell'

const QUESTION = 'next:2026-10-21:a:1'
/** The bar with „Dalej?” (an engine's question – D231: seen only where it is shown). */
const asking = (): WidgetView => ({
  ...noFolderView(),
  day: '2026-10-21',
  lines: [],
  requests: { people: [], running: null, interrupted: null },
  // The block in front: the line's button is its „Skończyłem”, the row under the line asks.
  block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: null },
  buttons: { ...noFolderView().buttons, finished: true },
  question: { id: QUESTION, text: 'Dalej?', actions: [{ id: 'next', label: 'Dalej' }], dot: true }
})

// The window: its top with the real bar (the phone's `PhoneHead` – the rest of the window is not this test's).
vi.mock('@renderer/app/App', async (orig) => {
  const m = await orig<typeof import('@renderer/app/App')>()
  const { createElement: h } = await import('react')
  const { useWidget: widget } = await import('@renderer/store/widget')
  function Window() {
    const view = widget((s) => s.view)
    return h(m.WindowHead, { compact: true, view })
  }
  return { ...m, App: Window }
})

const SYNC = { pending: 0, lastSync: '2026-12-03T09:15:00.000Z', progress: null, copies: [], failed: [], left: [], message: null }
let seen: ReturnType<typeof vi.fn<RdApi['seen']>>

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
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  seen = vi.fn<RdApi['seen']>()
  // The main process: `seen` heard; the rest never answers (the window's loads are not this test's).
  const own: Partial<RdApi> = { seen, widgetAction: vi.fn(() => Promise.resolve()) }
  ;(window as unknown as { rd: RdApi }).rd = new Proxy(own as RdApi, { get: (t, name) => (name in t ? t[name as keyof RdApi] : String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
  // The window in the foreground: the bar says what it shows only then.
  vi.spyOn(document, 'hasFocus').mockReturnValue(true)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  localStorage.clear()
  useDayPanels.setState({ hidden: [] })
  useUi.setState({ page: 'today', day: null })
  usePhoneTab.setState({ tab: 'main', quick: false })
  usePhoneChrome.setState({ now: null, hidden: false, quickText: '', quickAsRequest: false })
  usePhone.setState({ phase: 'ready', message: null, busy: false, expired: false, sync: { ...SYNC, state: 'idle' } })
  useWidget.setState({ view: asking() })
  el = document.createElement('div')
  document.body.appendChild(el)
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
  act(() => useWidget.setState({ view: null }))
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const render = () =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(Shell))
  })
const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** The sheet is a portal: it stands in the body. */
const inSheet = (id: string) => document.querySelector<HTMLElement>(`[data-testid="phone-now"] [data-testid="${id}"]`)
const tab = (t: 'main' | 'more' | 'phone') => act(() => usePhoneTab.setState({ tab: t }))

describe('okno schowane pod „Więcej” i ustawieniami telefonu nie jest na widoku (przegląd scalenia r2, T4825)', () => {
  for (const other of ['more', 'phone'] as const)
    it(`${other}: pytanie paska w schowanym oknie nie jest „widziane” (D231) – ani przy fokusie, ani co 15 s; po powrocie do okna od razu`, () => {
      render()
      expect(seen).toHaveBeenCalledWith([QUESTION])
      seen.mockClear()
      tab(other)
      // The window kept, hidden under the other tab.
      expect(el.querySelector('[data-phone-window]')!.classList.contains('hidden')).toBe(true)
      expect(byId('bar-phone-row')).not.toBeNull()
      act(() => void window.dispatchEvent(new Event('focus')))
      act(() => void vi.advanceTimersByTime(15_000))
      expect(seen).not.toHaveBeenCalled()
      tab('main')
      expect(seen).toHaveBeenCalledWith([QUESTION])
    })

  it('arkusz „Teraz” (D1127) zamyka się z wyjściem z okna: pod „Więcej” go nie ma, Esc idzie dalej; po powrocie sam się nie otwiera, a tekst wpisany w polu czeka', () => {
    render()
    const lower = vi.fn()
    const off = onEscapeLayer(lower)
    act(() => byId('bar-phone-open')!.click())
    expect(document.querySelector('[data-testid="phone-now"]')).not.toBeNull()
    act(() => inSheet('bar-quick')!.click())
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inSheet('bar-quick-title'), 'Mleko')
      inSheet('bar-quick-title')!.dispatchEvent(new Event('input', { bubbles: true }))
    })
    tab('more')
    expect(document.querySelector('[data-testid="phone-now"]')).toBeNull()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(lower).toHaveBeenCalledTimes(1)
    tab('main')
    expect(document.querySelector('[data-testid="phone-now"]')).toBeNull()
    act(() => byId('bar-phone-open')!.click())
    act(() => inSheet('bar-quick')!.click())
    expect((inSheet('bar-quick-title') as HTMLInputElement).value).toBe('Mleko')
    off()
  })
})
