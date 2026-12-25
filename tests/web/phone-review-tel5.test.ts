// @vitest-environment jsdom
/**
 * Poprawki po przeglądzie TEL5 (T4267), ekrany telefonu: spis ustawień zamyka się przed przewinięciem, tło szukania nie zamyka go
 * na telefonie, przewijanie tygodnia ma własną wysokość (przyklejony nagłówek dni). Na komputerze nic się nie zmienia.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { Palette } from '@renderer/features/search/Palette'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'
import { PHONE_SCROLL_HEIGHT, PhoneScroll } from '@renderer/features/week/WeekPage'
import { useData } from '@renderer/store/data'
import { useMachine } from '@renderer/store/machine'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const mount = async (node: ReactNode, compact: boolean) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
  await act(async () => undefined)
}
const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}
const frame = () => act(async () => void (await new Promise((r) => requestAnimationFrame(() => r(null)))))

beforeEach(() => {
  useUi.setState({ page: 'settings', day: null, focus: null, pick: null, toasts: [] })
  useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, desktopBar: true }, loaded: true })
  const api = new Proxy(
    {
      appInfo: () => Promise.resolve({ version: '1.48.0', electron: '', identity: 'production', name: 'RD', userData: '', computerId: 'c1', helper: { state: 'off' }, platform: 'ios', nightInstall: false }),
      autostart: () => Promise.resolve({ supported: false, willStart: false, disabledInTaskManager: false }),
      update: () => Promise.resolve(null),
      onUpdate: () => () => undefined,
      barScreens: () => Promise.resolve({ displays: [] }),
      quickShortcut: () => Promise.resolve(null),
      barShortcuts: () => Promise.resolve(null),
      onBarShortcuts: () => () => undefined,
      onQuickShortcut: () => () => undefined,
      backups: () => Promise.resolve([]),
      computerList: () => Promise.resolve([]),
      searchDays: () => new Promise(() => undefined)
    } as Record<string, unknown>,
    { get: (t, k: string) => t[k] ?? (() => Promise.resolve(null)) }
  )
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api as never
  useData.setState({ view: { status: 'open', today: '2026-11-21', folder: '/rd' } as DataView, rd: rdFrom(undefined) })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useSearch.setState({ open: false })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

describe('T4267: spis ustawień na telefonie', () => {
  it('wybór sekcji ze zwiniętego spisu: najpierw spis się zamyka, dopiero potem przewinięcie', async () => {
    const calls: Array<{ id: string | null; listOpen: boolean }> = []
    Element.prototype.scrollIntoView = function (this: Element) {
      calls.push({ id: this.getAttribute('data-testid'), listOpen: q('settings-toc')?.querySelector('nav') != null })
    }
    await mount(createElement(SettingsPage), true)
    await click(q('settings-toc-toggle'))
    expect(q('settings-toc')?.querySelector('nav')).not.toBeNull()
    await click(q('toc-settings-modules'))
    // Closed at once, the scroll not yet (it waits for the page to be drawn again).
    expect(q('settings-toc')?.querySelector('nav')).toBeNull()
    await frame()
    await frame()
    expect(calls).toEqual([{ id: 'settings-modules', listOpen: false }])
  })

  it('komputer: spis rozwinięty zawsze, wybór przewija od razu', async () => {
    const calls: string[] = []
    Element.prototype.scrollIntoView = function (this: Element) {
      calls.push(this.getAttribute('data-testid') ?? '')
    }
    await mount(createElement(SettingsPage), false)
    await click(q('toc-settings-modules'))
    expect(calls).toEqual(['settings-modules'])
  })
})

describe('T4267: szukanie na telefonie', () => {
  it('dotknięcie tła (pasek pod wycięciem) nie zamyka szukania, „Zamknij” zamyka; komputer – tło zamyka', async () => {
    const press = async () => act(async () => void q('search')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))
    openSearch()
    await mount(createElement(Palette), true)
    await press()
    expect(q('search')).not.toBeNull()
    await click(q('search-close'))
    expect(q('search')).toBeNull()
    await act(async () => root!.unmount())
    host!.remove()
    openSearch()
    await mount(createElement(Palette), false)
    await press()
    expect(q('search')).toBeNull()
  })
})

describe('T4267: przewijanie tygodnia na telefonie', () => {
  it('własna wysokość i przewijanie w obie strony (nagłówek dni przykleja się w tym pudle); komputer – bez pudła', async () => {
    await mount(createElement(PhoneScroll, { days: 7, children: createElement('div', { 'data-testid': 'inside' }) }), true)
    const box = q('week-scroll')!
    expect(box.className).toContain('overflow-auto')
    expect(box.className).not.toContain('overflow-x-auto')
    expect(box.className).toContain(PHONE_SCROLL_HEIGHT)
    await act(async () => root!.unmount())
    host!.remove()
    await mount(createElement(PhoneScroll, { days: 7, children: createElement('div', { 'data-testid': 'inside' }) }), false)
    expect(q('week-scroll')).toBeNull()
    expect(q('inside')).not.toBeNull()
  })
})
