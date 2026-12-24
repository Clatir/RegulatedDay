// @vitest-environment jsdom
/**
 * Ekrany okna głównego na telefonie (TEL5, T4250–T4264): gałęzie trybu kompaktowego (`CompactContext`) – ustawienia bez sekcji tylko
 * komputera (D812), tabele jako karty, okna jako arkusze od dołu, szukanie na cały ekran, pomoc bez skrótów klawiszowych, „3 dni”
 * jako pierwszy widok tygodnia. Na komputerze nic z tego się nie zmienia (te same testy bez kontekstu).
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, RdApi } from '@shared/api'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { Dialog } from '@renderer/components/Dialog'
import { Field } from '@renderer/components/ui'
import { HelpHost } from '@renderer/features/help/HelpDialog'
import { Palette } from '@renderer/features/search/Palette'
import { searchRecords } from '@renderer/features/search/records'
import { openSearch, useSearch } from '@renderer/features/search/searchStore'
import { PAGE_LABEL, pageKeys } from '@renderer/app/pages'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'
import { settingRecords } from '@renderer/features/settings/settingsIndex'
import { PC_ONLY_LINE, SETTINGS_GROUPS, settingsItems } from '@renderer/features/settings/settingsLayout'
import { Row, Table } from '@renderer/features/stats/StatsPage'
import { lastWeekMode } from '@renderer/features/week/weekViews'
import { useData } from '@renderer/store/data'
import { closeHelp, showHelp } from '@renderer/store/help'
import { useMachine } from '@renderer/store/machine'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const PC_ONLY_SECTIONS = ['settings-bar', 'settings-data', 'settings-updates', 'settings-info']
/** T4267: sekcje, które telefon ma w części (powiadomienia per rodzaj, jasność i animacje okna); reszta pól – tylko komputer. */
const SHARED_SECTIONS = ['settings-notices', 'settings-machine']
const PC_ONLY_FIELDS = ['field-sound', 'field-autostart', 'field-quick-key', 'field-hide-capture', 'field-zoom', 'field-stationary']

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
const remount = async (node: ReactNode, compact: boolean) => {
  await act(async () => root!.unmount())
  host!.remove()
  await mount(node, compact)
}
const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => undefined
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
  closeHelp()
  useSearch.setState({ open: false })
  delete (window as unknown as { rd?: unknown }).rd
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

describe('D812: ustawienia na telefonie', () => {
  it('układ: bez sekcji tylko komputera, grupa „Pasek i powiadomienia” znika; komputer – bez zmian', () => {
    const phone = settingsItems(true, true)
    const ids = phone.flatMap((i) => (i.type === 'section' ? [i.section.id] : []))
    for (const id of PC_ONLY_SECTIONS) expect(ids).not.toContain(id)
    for (const id of SHARED_SECTIONS) expect(ids).toContain(id)
    expect(ids).toContain('settings-computers')
    expect(phone.find((i) => i.type === 'group' && i.group.id === 'bar')).toMatchObject({ group: { title: 'Powiadomienia i wygląd' } })
    expect(phone.flatMap((i) => (i.type === 'section' && SHARED_SECTIONS.includes(i.section.id) ? [i.section.title] : []))).toEqual(['Powiadomienia', 'Wygląd'])
    const pc = settingsItems(true).flatMap((i) => (i.type === 'section' ? [i.section.id] : []))
    for (const id of [...PC_ONLY_SECTIONS, ...SHARED_SECTIONS]) expect(pc).toContain(id)
    expect(settingsItems(true).find((i) => i.type === 'group' && i.group.id === 'bar')).toMatchObject({ group: { title: 'Pasek i powiadomienia' } })
    expect(
      SETTINGS_GROUPS.flatMap((g) => g.sections)
        .filter((s) => s.pcOnly)
        .map((s) => s.id)
    ).toEqual(PC_ONLY_SECTIONS)
  })

  it('szukanie ustawień nie zna pól tylko komputera (autostart, pasek, kopie, wersja), komputer – zna', () => {
    const phone = settingRecords(true, true).map((r) => r.id)
    for (const id of ['field-bar', 'field-backups', 'field-version', ...PC_ONLY_FIELDS]) expect(phone, id).not.toContain(id)
    // T4267: powiadomienia per rodzaj, jasność i animacje telefon ma – pod swoimi nazwami, bez Windows.
    for (const id of ['settings-notices', 'settings-machine', 'field-notices', 'field-brightness', 'field-animations']) expect(phone, id).toContain(id)
    expect(phone).toContain('field-module-energy')
    const named = settingRecords(true, true)
    expect(named.find((r) => r.id === 'field-notices')).toMatchObject({ title: 'Powiadomienia', hint: 'w ustawieniach · Powiadomienia' })
    expect(named.find((r) => r.id === 'settings-machine')?.title).toBe('Wygląd')
    expect(named.filter((r) => ['settings-notices', 'settings-machine', 'field-notices', 'field-brightness', 'field-animations'].includes(r.id)).some((r) => /Windows|komputer/i.test(`${r.title} ${r.hint ?? ''} ${r.keys ?? ''}`))).toBe(false)
    const pc = settingRecords(true).map((r) => r.id)
    for (const id of ['field-bar', 'field-backups', 'field-version', 'settings-machine', ...PC_ONLY_FIELDS]) expect(pc, id).toContain(id)
    expect(settingRecords(true).find((r) => r.id === 'field-notices')?.title).toBe('Powiadomienia Windows')
  })

  it('strona na telefonie: bez sekcji komputera, jedna linia „na komputerze”, typy dni jako karty, spis zwinięty', async () => {
    await mount(createElement(SettingsPage), true)
    for (const id of PC_ONLY_SECTIONS) expect(q(id), id).toBeNull()
    expect(q('settings-pc-only')?.textContent).toBe(PC_ONLY_LINE)
    // T4267: powiadomienia (cztery rodzaje, bez Windows i bez dźwięku) i wygląd (jasność, animacje) zostają.
    for (const id of [...SHARED_SECTIONS, 'field-notices', 'pref-notice-start5', 'pref-notice-hardend', 'pref-notice-reserve', 'pref-notice-reminders', 'field-brightness', 'field-animations']) expect(q(id), id).not.toBeNull()
    for (const id of PC_ONLY_FIELDS) expect(q(id), id).toBeNull()
    expect(q('settings-notices')?.textContent).not.toContain('Windows')
    expect(q('settings-notices')?.textContent).toContain('Powiadomienia')
    expect(q('settings-computers')).not.toBeNull()
    expect(q('daytype-cards')).not.toBeNull()
    expect(q('daytype-card-zwykly')?.querySelectorAll('input').length).toBeGreaterThan(3)
    expect(q('settings-toc')?.querySelector('nav')).toBeNull()
    await click(q('settings-toc-toggle'))
    expect(q('settings-toc')?.querySelector('nav')).not.toBeNull()
    expect(q('toc-settings-bar')).toBeNull()
    expect(q('toc-settings-machine')?.textContent).toBe('Wygląd')
  })

  it('strona na komputerze: wszystkie sekcje, bez linii i kart', async () => {
    await mount(createElement(SettingsPage), false)
    for (const id of [...PC_ONLY_SECTIONS, ...SHARED_SECTIONS, ...PC_ONLY_FIELDS]) expect(q(id), id).not.toBeNull()
    expect(q('settings-notices')?.textContent).toContain('Powiadomienia Windows')
    expect(q('settings-pc-only')).toBeNull()
    expect(q('daytype-cards')).toBeNull()
    expect(q('settings-toc-toggle')).toBeNull()
  })
})

describe('arkusz od dołu i pełny ekran', () => {
  const dialog = () => createElement(Dialog, { title: 'Tytuł', onClose: () => undefined, 'data-testid': 'dlg', actions: createElement('button', { type: 'button' }, 'OK'), children: 'treść' })

  it('okno na telefonie to arkusz na całą szerokość, przyciągnięty do dołu; na komputerze – jak było', async () => {
    await mount(dialog(), true)
    expect(q('dlg')?.getAttribute('data-sheet')).toBe('sheet')
    expect(q('dlg')?.parentElement?.className).toContain('items-end')
    expect(q('dlg')?.className).toContain('w-full')
    await remount(dialog(), false)
    expect(q('dlg')?.getAttribute('data-sheet')).toBeNull()
    expect(q('dlg')?.parentElement?.className).toContain('items-start')
  })

  it('pole: na telefonie etykieta nad polem (jedna kolumna), na komputerze – dwie kolumny o stałej szerokości', async () => {
    const field = () => createElement(Field, { label: 'Nazwa', 'data-testid': 'f1', children: createElement('input') })
    await mount(field(), true)
    expect(q('f1')?.getAttribute('style')).toBeNull()
    expect(q('f1')?.className).toContain('grid-cols-1')
    await remount(field(), false)
    expect(q('f1')?.getAttribute('style')).toContain('180px')
  })

  it('szukanie: na telefonie cały ekran z „Zamknij”, bez podpowiedzi klawiszy; komputer – okno', async () => {
    openSearch()
    await mount(createElement(Palette), true)
    expect(q('search')?.getAttribute('data-sheet')).toBe('full')
    expect(q('search-close')).not.toBeNull()
    expect(q('search')?.textContent).not.toContain('Esc zamyka')
    await click(q('search-close'))
    expect(q('search')).toBeNull()
    openSearch()
    await remount(createElement(Palette), false)
    expect(q('search')?.getAttribute('data-sheet')).toBeNull()
    expect(q('search-close')).toBeNull()
    expect(q('search')?.textContent).toContain('Esc zamyka')
  })

  it('rekordy szukania na telefonie: bez „Skróty klawiszowe” i bez sekcji komputera, bez skrótów przy ekranach', () => {
    const input = { today: '2026-11-21', rd: rdFrom(undefined), templates: [], requests: [], routines: [], series: [], blocks: [], pageLabel: PAGE_LABEL, pageKeys }
    const phone = searchRecords({ ...input, pageKeys: () => null, phone: true })
    expect(phone.some((r) => r.kind === 'command' && r.id === 'shortcuts')).toBe(false)
    expect(phone.some((r) => r.kind === 'setting' && r.id === 'settings-bar')).toBe(false)
    expect(phone.filter((r) => r.kind === 'screen').every((r) => r.hint == null)).toBe(true)
    const pc = searchRecords(input)
    expect(pc.some((r) => r.kind === 'command' && r.id === 'shortcuts')).toBe(true)
    expect(pc.some((r) => r.kind === 'setting' && r.id === 'settings-bar')).toBe(true)
  })

  it('pomoc: na telefonie F1 / „Skróty” otwiera „Jak to działa”, bez przycisku do listy skrótów; komputer – lista', async () => {
    showHelp('shortcuts')
    await mount(createElement(HelpHost), true)
    expect(q('help-shortcuts')).toBeNull()
    expect(q('help-concepts')).not.toBeNull()
    expect(q('help-to-shortcuts')).toBeNull()
    await remount(createElement(HelpHost), false)
    expect(q('help-shortcuts')).not.toBeNull()
    await click(q('help-to-concepts'))
    expect(q('help-to-shortcuts')).not.toBeNull()
  })
})

describe('tabele i tydzień', () => {
  const table = () => createElement(Table, { head: ['Kategoria', 'Bloki', 'Trafne'], testId: 'tbl', children: createElement(Row, { cells: ['Analiza', 4, '3 z 4 · 75 %'] }) })

  it('tabela statystyk na telefonie to karty „nagłówek: wartość”, na komputerze – tabela', async () => {
    await mount(table(), true)
    expect(q('tbl')?.tagName).toBe('DIV')
    const card = q('stats-card')!
    expect(card.textContent).toContain('Analiza')
    expect(card.textContent).toContain('Bloki4')
    expect(card.textContent).toContain('Trafne3 z 4 · 75 %')
    await remount(table(), false)
    expect(q('tbl')?.tagName).toBe('TABLE')
    expect(q('stats-card')).toBeNull()
  })

  it('tydzień: bez zapamiętanego widoku telefon zaczyna od „3 dni”, zapamiętany wygrywa, komputer – tydzień', () => {
    localStorage.removeItem('rd.weekMode')
    expect(lastWeekMode(true)).toBe('3days')
    expect(lastWeekMode(false)).toBe('week')
    expect(lastWeekMode()).toBe('week')
    localStorage.setItem('rd.weekMode', 'agenda')
    expect(lastWeekMode(true)).toBe('agenda')
    expect(lastWeekMode(false)).toBe('agenda')
    localStorage.removeItem('rd.weekMode')
  })
})
