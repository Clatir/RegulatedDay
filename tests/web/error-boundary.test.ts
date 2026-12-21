// @vitest-environment jsdom
// Wzór: FI tests/unit/g6-2-window-boundary-store.test.ts @ 8ebcf98 (G6-2, T707).
// Granice błędów okien (dryf FI #3, #6): wyjątek przy rysowaniu ekranu albo części globalnej okna nie odmontowuje całego okna
// (React 19 – pusty korzeń, biała strona do restartu). Ekran mówi „Ten widok napotkał błąd” z „Spróbuj ponownie” i „Wróć do „Dziś””;
// część globalna (pytanie o usunięcie, świętowanie, komunikaty) zamyka się w swoim sklepie z komunikatem – reszta okna działa.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { App } from '@renderer/app/App'
import { ErrorBoundary, VIEW_ERROR_HOME, VIEW_ERROR_TITLE } from '@renderer/app/ErrorBoundary'
import { WindowBoundary, windowErrorText, windowGiveUpText } from '@renderer/app/WindowBoundary'
import { askDelete, useDeleteAsk } from '@renderer/lib/deleteKey'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'
import { useWizard } from '@renderer/features/wizard/wizardStore'

const fail = vi.hoisted(() => ({ settings: false, celebration: false, deleteAsk: false }))

vi.mock('@renderer/features/settings/SettingsPage', () => ({
  SettingsPage: () => {
    if (fail.settings) throw new Error('Cannot read properties of null (reading "name")')
    return 'Ustawienia'
  }
}))
vi.mock('@renderer/features/game/Celebration', () => ({
  Celebration: () => {
    if (fail.celebration) throw new Error('celebration broke')
    return null
  }
}))
vi.mock('@renderer/components/DeleteDialog', async () => {
  const { useDeleteAsk: asks } = await import('@renderer/lib/deleteKey')
  return {
    DeleteDialog: () => {
      const ask = asks((s) => s.ask)
      if (ask && fail.deleteAsk) throw new Error('dialog broke')
      return null
    }
  }
})

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
const toasts = () => useUi.getState().toasts.map((t) => t.text)

function mount(node: Parameters<Root['render']>[0]): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(node))
}

beforeEach(() => {
  fail.settings = fail.celebration = fail.deleteAsk = false
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  ;(window as unknown as { rd: RdApi }).rd = new Proxy({} as RdApi, { get: (_t, name) => (String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
  useData.setState({ view: null })
  useWizard.setState({ open: false, asked: true })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useDeleteAsk.setState({ ask: null })
  vi.restoreAllMocks()
})

describe('dryf FI #3, #6: ekran, który się nie rysuje, nie zabiera okna', () => {
  it('wyjątek w ekranie: „Ten widok napotkał błąd” z przyczyną, menu i reszta okna zostają; „Wróć do „Dziś”” prowadzi do „Dziś”', () => {
    fail.settings = true
    useUi.setState({ page: 'settings' })
    mount(createElement(App))
    expect(q('main-window')).not.toBeNull()
    expect(q('error-boundary')?.textContent).toContain(VIEW_ERROR_TITLE)
    expect(q('error-boundary-message')?.textContent).toContain('Cannot read properties of null')
    expect(q('error-boundary')?.textContent).toContain('Dane na dysku nie zostały naruszone.')
    expect(q('error-boundary-logs')).not.toBeNull()
    // The side menu is still there.
    expect(document.body.querySelector('nav, [data-testid^="menu-"]')).not.toBeNull()
    click(q('error-boundary-home')!)
    expect(useUi.getState().page).toBe('today')
    expect(q('page-today')).not.toBeNull()
    expect(q('error-boundary')).toBeNull()
  })

  it('„Spróbuj ponownie” rysuje ekran jeszcze raz (błąd minął – ekran wraca); na „Dziś” bez „Wróć do „Dziś””', () => {
    fail.settings = true
    useUi.setState({ page: 'settings' })
    mount(createElement(App))
    expect(q('error-boundary')).not.toBeNull()
    fail.settings = false
    click(q('error-boundary-retry')!)
    expect(q('error-boundary')).toBeNull()
    expect(q('page-settings')?.textContent).toBe('Ustawienia')
    // The boundary on „Dziś” itself: no way back to it.
    act(() => root!.render(createElement(ErrorBoundary, { home: true, onHome: () => undefined }, createElement(Thrower))))
    expect(q('error-boundary')).not.toBeNull()
    expect(q('error-boundary-home')).toBeNull()
    expect(q('error-boundary')?.textContent).not.toContain(VIEW_ERROR_HOME)
  })

  it('mały widok (pasek pulpitu, panel ikony): jedna linia z „Spróbuj ponownie”', () => {
    mount(createElement(ErrorBoundary, { small: true }, createElement(Thrower)))
    expect(q('error-boundary')?.textContent).toContain(VIEW_ERROR_TITLE)
    expect(q('error-boundary-retry')).not.toBeNull()
    expect(q('error-boundary-home')).toBeNull()
    expect(q('error-boundary-logs')).toBeNull()
  })
})

describe('dryf FI #6: część globalna okna zamyka się po błędzie widoku – okno działa dalej', () => {
  it('pytanie o usunięcie pada przy rysowaniu: zamknięte jak „Anuluj” (nic nie usunięte), komunikat w rogu, okno zostaje', async () => {
    fail.deleteAsk = true
    mount(createElement(App))
    let answer: boolean | null = null
    await act(async () => {
      void askDelete('Usunąć blok?').then((ok) => (answer = ok))
    })
    expect(answer).toBe(false)
    expect(useDeleteAsk.getState().ask).toBeNull()
    expect(q('main-window')).not.toBeNull()
    expect(toasts()).toEqual([windowErrorText({ closed: 'Pytanie o usunięcie zamknięte', after: 'Nic nie zostało usunięte.' }, new Error('dialog broke'))])
    expect(toasts()[0]).toBe('Pytanie o usunięcie zamknięte po błędzie widoku (dialog broke). Nic nie zostało usunięte. Dane na dysku nie zostały naruszone.')
  })

  it('część bez sklepu (świętowanie) ukryta do zmiany ekranu – okno i ekran działają', () => {
    fail.celebration = true
    mount(createElement(App))
    expect(q('main-window')).not.toBeNull()
    expect(q('page-today')).not.toBeNull()
    expect(toasts()).toEqual(['Świętowanie ukryte po błędzie widoku (celebration broke). Dane na dysku nie zostały naruszone.'])
  })

  it('część pada znowu zaraz po zamknięciu: porzucona i ukryta, powiedziane raz (bez pętli)', () => {
    const onClose = vi.fn()
    mount(createElement(WindowBoundary, { closed: 'Okno testowe zamknięte', onClose }, createElement(Thrower)))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(toasts()).toEqual([
      'Okno testowe zamknięte po błędzie widoku (zawsze). Dane na dysku nie zostały naruszone.',
      windowGiveUpText({ closed: 'Okno testowe zamknięte' }, new Error('zawsze'))
    ])
    expect(toasts()[1]).toBe('Okno testowe zamknięte do ponownego uruchomienia aplikacji – widok pada znowu (zawsze). Dane na dysku nie zostały naruszone.')
  })
})

function Thrower(): null {
  throw new Error('zawsze')
}
