// @vitest-environment jsdom
/**
 * D883 (TELN4): on „Dziś” everything but the axis, the day's row and the cards that ask can be put away. The state of this device (`rd.dayPanels`
 * in `localStorage`, never the data folder), stays until shown again; other screens show everything. A computer: the top of the window, the side
 * menu and the panel „Dzień” – handles of 22 px on their edges, strips of 16 px (the rail of „Dzień” 34 px: the warnings, a routine waiting) while
 * away; Ctrl+\ – all at once. The phone's top (the window's part – `PhoneHead`) and the strip of the pools: a pill handle, a swipe of a finger.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import type { Routine } from '@shared/model/routines'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
import { rdFrom } from '@shared/model/rd'
import { noFolderView, type WidgetView } from '@shared/widget'
import { App, WindowHead } from '@renderer/app/App'
import { CompactContext } from '@renderer/components/compact'
import { PhoneSlotsContext } from '@renderer/components/phoneSlots'
import { SWIPE_PX, swipeReached } from '@renderer/components/PanelHandle'
import { DayRail, PoolsAway, PoolsPanel, railLabel, SideFrame } from '@renderer/features/today/DayPanels'
import { installEscape, onEscapeLayer, onModal } from '@renderer/lib/escape'
import { onAxis } from '@renderer/features/plan/groupMenu'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { allToggled, DAY_PANELS_KEY, PC_PANELS, panelsFrom, readDayPanels, setPanelHidden, toggleAllPanels, useDayPanels } from '@renderer/store/dayPanels'
import { useData } from '@renderer/store/data'
import type { DayModel } from '@renderer/store/day'
import { closeNow, openNow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { navigate, useUi } from '@renderer/store/ui'
import { useWidget } from '@renderer/store/widget'
import { block as dslBlock, hourlyToWhole, Scenario } from '../unit/engine/dsl'

let uninstallEscape: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  uninstallEscape = installEscape()
})
afterAll(() => uninstallEscape())

let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  localStorage.clear()
  useDayPanels.setState({ hidden: [] })
  useUi.setState({ page: 'today', day: null, pick: null, from: null })
  usePhoneChrome.setState({ now: null, hidden: false, quickText: '', quickAsRequest: false })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
})

function mount(node: ReactNode, compact = false): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
/** A tap of a pointer: its press, its lift and the click. */
function tap(el: Element, pointerType: 'touch' | 'mouse' = 'touch'): void {
  pointer(el, 'pointerdown', 10, 10, pointerType)
  pointer(el, 'pointerup', 10, 10, pointerType)
  click(el)
}
const key = (init: KeyboardEventInit) => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })))
/** A pointer's event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function pointer(target: EventTarget, type: string, x: number, y: number, pointerType: 'touch' | 'mouse' = 'touch', pointerId = 2): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: pointerType }, isPrimary: { value: true } })
  act(() => void target.dispatchEvent(e))
}
/** A swipe from (`x`, `y`) by (`dx`, `dy`) in four moves. */
function swipe(target: Element, dx: number, dy: number, pointerType: 'touch' | 'mouse' = 'touch', x = 100, y = 100): void {
  pointer(target, 'pointerdown', x, y, pointerType)
  for (let k = 1; k <= 4; k++) pointer(target, 'pointermove', x + (dx * k) / 4, y + (dy * k) / 4, pointerType)
  pointer(target, 'pointerup', x + dx, y + dy, pointerType)
}
const hidden = () => [...useDayPanels.getState().hidden]
const stored = () => localStorage.getItem(DAY_PANELS_KEY)

describe('pamięć schowanych paneli (D883 p. 3)', () => {
  it('zapis w `localStorage` tego urządzenia; ostatni pokazany zdejmuje klucz', () => {
    setPanelHidden('top', true)
    setPanelHidden('side', true)
    expect(hidden()).toEqual(['top', 'side'])
    expect(JSON.parse(stored()!)).toEqual(['top', 'side'])
    expect(readDayPanels()).toEqual(['top', 'side'])
    setPanelHidden('top', false)
    setPanelHidden('side', false)
    expect(hidden()).toEqual([])
    expect(stored()).toBeNull()
  })

  it('odczyt: tylko znane panele, raz, w stałej kolejności; zepsuta wartość – wszystko widoczne', () => {
    expect(panelsFrom('["nav","top","nav","x",3]')).toEqual(['top', 'nav'])
    expect(panelsFrom('{"top":true}')).toEqual([])
    expect(panelsFrom('nie json')).toEqual([])
    expect(panelsFrom(null)).toEqual([])
  })

  it('Ctrl+\\ (wszystkie naraz): któryś widoczny – chowa wszystkie; wszystkie schowane – pokazuje; panele telefonu w wartości zostają', () => {
    expect(allToggled([], PC_PANELS)).toEqual(['top', 'menu', 'side'])
    expect(allToggled(['menu'], PC_PANELS)).toEqual(['top', 'menu', 'side'])
    expect(allToggled(['top', 'menu', 'side'], PC_PANELS)).toEqual([])
    expect(allToggled(['top', 'menu', 'side', 'pools'], PC_PANELS)).toEqual(['pools'])
    toggleAllPanels(PC_PANELS)
    expect(JSON.parse(stored()!)).toEqual(['top', 'menu', 'side'])
  })
})

describe('gest chowania (D883 p. 2, p. 5)', () => {
  it('przeciągnięcie w stronę krawędzi: dość daleko i głównie w tę stronę', () => {
    expect(swipeReached('up', 0, -SWIPE_PX)).toBe(true)
    expect(swipeReached('up', 0, -(SWIPE_PX - 1))).toBe(false)
    expect(swipeReached('up', 30, -40)).toBe(false)
    expect(swipeReached('right', 40, 10)).toBe(true)
    expect(swipeReached('right', -40, 0)).toBe(false)
    expect(swipeReached('down', 0, 50)).toBe(true)
    expect(swipeReached('left', -50, 5)).toBe(true)
  })
})

/** The app's window with no folder yet (the screens' empty states) – the window's top and menu as they are drawn. */
function app(): void {
  ;(window as unknown as { rd: RdApi }).rd = new Proxy({} as RdApi, { get: (_t, name) => (String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
  useData.setState({ view: null })
  mount(createElement(App))
}

describe('komputer: góra okna i menu boczne (D883)', () => {
  it('„Dziś”: uchwyty na krawędziach; strzałka chowa – pasek 16 px i szyna z uchwytem; inne ekrany bez zmian; powrót do „Dziś” – nadal schowane', () => {
    app()
    expect(q('top-frame')).not.toBeNull()
    expect(q('menu-frame')!.contains(q('side-menu'))).toBe(true)
    expect(q('top-hide')!.getAttribute('aria-label')).toBe('Schowaj górę okna')
    click(q('top-hide')!)
    expect(q('top-away')).not.toBeNull()
    // Away the top stays mounted, hidden (T4691).
    expect(q('app-name')!.closest('[hidden]')).not.toBeNull()
    click(q('menu-hide')!)
    expect(q('menu-away')).not.toBeNull()
    expect(q('side-menu')).toBeNull()
    expect(JSON.parse(stored()!)).toEqual(['top', 'menu'])
    // Another screen: everything as before – no handles, no strips.
    act(() => navigate('week'))
    expect(q('app-name')!.closest('[hidden]')).toBeNull()
    expect(q('side-menu')).not.toBeNull()
    expect(document.body.querySelector('[data-panel-handle]')).toBeNull()
    expect(q('top-away')).toBeNull()
    expect(q('menu-away')).toBeNull()
    act(() => navigate('today'))
    expect(q('top-away')).not.toBeNull()
    click(q('top-show')!)
    click(q('menu-show')!)
    expect(q('app-name')).not.toBeNull()
    expect(q('side-menu')).not.toBeNull()
    expect(stored()).toBeNull()
    // Shown, the top and the menu are not mounted again by a change of the screen (only the handles go).
    const name = q('app-name')
    const menu = q('side-menu')
    act(() => navigate('week'))
    expect(q('app-name')).toBe(name)
    expect(q('side-menu')).toBe(menu)
    expect(document.body.querySelector('[data-panel-handle]')).toBeNull()
  })

  it('Ctrl+\\: wszystko naraz i z powrotem – tylko w „Dziś”, nie przy otwartym oknie', () => {
    app()
    key({ key: '\\', code: 'Backslash', ctrlKey: true })
    expect(hidden()).toEqual(['top', 'menu', 'side'])
    expect(q('top-away')).not.toBeNull()
    expect(q('menu-away')).not.toBeNull()
    key({ key: '\\', code: 'Backslash', ctrlKey: true })
    expect(hidden()).toEqual([])
    // Another screen: the key does nothing.
    act(() => navigate('week'))
    key({ key: '\\', code: 'Backslash', ctrlKey: true })
    expect(hidden()).toEqual([])
    act(() => navigate('today'))
    // A dialog open (its Esc layer is a modal one): nothing behind it changes.
    const modal = onModal()
    key({ key: '\\', code: 'Backslash', ctrlKey: true })
    modal.off()
    expect(hidden()).toEqual([])
    expect(SHORTCUTS.find(([k]) => k === 'Ctrl+\\')?.[1]).toContain('panel „Dzień”')
  })

  it('przeciągnięcie uchwytu myszą w stronę krawędzi chowa (bez kliknięcia po nim); w drugą stronę – nic', () => {
    app()
    const handle = q('menu-hide')!
    swipe(handle, 10, 0, 'mouse')
    click(handle)
    // A drag past a tap the wrong way: its click is none; a tap after it is a tap.
    expect(hidden()).toEqual([])
    tap(handle, 'mouse')
    expect(hidden()).toEqual(['menu'])
    tap(q('menu-show')!, 'mouse')
    expect(hidden()).toEqual([])
    swipe(q('menu-hide')!, -40, 0, 'mouse')
    expect(hidden()).toEqual(['menu'])
  })
})

/** A day with a routine's block begun (its card asks for ticks) and a work block that outruns the budget (the engine warns). */
function day(): DayModel {
  const routine: Routine = { id: 'r', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }], worse: [], archived: false }
  const s = new Scenario({ date: '2026-10-21', plan: [{ ...dslBlock({ id: 'rut', cat: 'rutyny', at: '07:00', min: 10 }), routine: 'r' }, hourlyToWhole(dslBlock({ id: 'a', cat: 'analiza', at: '08:00', min: 13 * 60 }))] }).observe('06:30', null)
  const t = s.at('07:30')
  useData.setState({ routines: [routine], rd: rdFrom({}), settings: DEFAULT_SETTINGS } as never)
  return { date: '2026-10-21', state: s.stateAt(t), ctx: s.contextAt(t), energy: { warnings: [] }, dayFile: null, data: { dayFile: null } } as unknown as DayModel
}

describe('komputer: panel „Dzień” (D883 p. 4)', () => {
  it('uchwyt na lewej krawędzi chowa; szyna 34 px: „Dzień”, liczba ostrzeżeń (róż), kropka rutyny; klik w szynę pokazuje', () => {
    mount(createElement(SideFrame, null, createElement('aside', { 'data-testid': 'day-side' })))
    click(q('day-side-hide')!)
    expect(hidden()).toEqual(['side'])
    act(() => root!.unmount())
    const model = day()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(DayRail, { model, routines: true, past: false })))
    const rail = q('day-rail')!
    expect(rail.className).toContain('w-[34px]')
    expect(rail.textContent).toContain('Dzień')
    const n = Number(q('day-rail-warnings')!.textContent)
    expect(n).toBeGreaterThan(0)
    expect(q('day-rail-warnings')!.className).toContain('text-rose')
    expect(q('day-rail-routine')!.className).toContain('bg-lamp')
    expect(rail.getAttribute('aria-label')).toBe(railLabel(n, true))
    expect(rail.getAttribute('aria-label')).toContain('rutyna czeka na kroki')
    click(q('day-side-show')!)
    expect(hidden()).toEqual([])
  })

  it('bez rutyny (dzień nie dzisiejszy) i bez ostrzeżeń: sama szyna', () => {
    expect(railLabel(0, false)).toBe('Pokaż panel „Dzień”')
    expect(railLabel(1, false)).toBe('Pokaż panel „Dzień” – 1 ostrzeżenie')
    expect(railLabel(5, true)).toBe('Pokaż panel „Dzień” – 5 ostrzeżeń, rutyna czeka na kroki')
  })
})

describe('telefon: góra okna „Dziś” (D883, D830)', () => {
  const view = () => ({ ...noFolderView(), day: '2026-10-21', lines: [], requests: { people: [], running: null, interrupted: null } })

  it('„Dziś” (D898): bez pasa uchwytu pod paskiem – w wierszu paska linia paska i stan synchronizacji z powłoki; schowana góra – pasek ukryty, inne ekrany – widoczny', () => {
    const Sync = () => createElement('button', { type: 'button', 'data-testid': 'phone-sync' }, '✓ 9:10')
    mount(createElement(PhoneSlotsContext.Provider, { value: { sync: Sync } }, createElement(WindowHead, { compact: true, view: view() })), true)
    expect(q('phone-top-grip')).toBeNull()
    expect(q('phone-top-hide')).toBeNull()
    const header = q('phone-header')!
    // 40 px: the line of 30 px (and its frame) in a padding of 4 px.
    expect(header.className).toContain('py-1')
    const row = [...header.querySelectorAll('[data-testid="bar-phone-line"], [data-testid="phone-sync"]')].map((e) => e.getAttribute('data-testid'))
    expect(row).toEqual(['bar-phone-line', 'phone-sync'])
    act(() => setPanelHidden('top', true))
    expect(hidden()).toEqual(['top'])
    expect(q('phone-header')!.closest('[hidden]')).not.toBeNull()
    act(() => navigate('week'))
    expect(q('phone-header')!.closest('[hidden]')).toBeNull()
  })

  it('arkusz „Teraz” otwarty (D1127): stan synchronizacji stoi dalej w linii paska, nie w arkuszu; komputer bez powłoki – nic', () => {
    const Sync = () => createElement('button', { type: 'button', 'data-testid': 'phone-sync' }, '✓ 9:10')
    mount(createElement(PhoneSlotsContext.Provider, { value: { sync: Sync } }, createElement(WindowHead, { compact: true, view: view() })), true)
    act(() => openNow())
    expect(q('phone-now')).not.toBeNull()
    const header = q('phone-header')!
    const row = [...header.querySelectorAll('[data-testid="bar-phone-line"], [data-testid="phone-sync"]')].map((e) => e.getAttribute('data-testid'))
    expect(row).toEqual(['bar-phone-line', 'phone-sync'])
    expect(q('phone-now')!.querySelector('[data-testid="phone-sync"]')).toBeNull()
    act(() => root!.unmount())
    root = null
    mount(createElement(WindowHead, { compact: true, view: view() }), true)
    expect(q('phone-sync')).toBeNull()
  })

  it('przesunięcie palcem góry w górę chowa ją; myszą albo w dół – nic; przewinięcie (D830) nie zmienia stanu D883', () => {
    mount(createElement(WindowHead, { compact: true, view: view() }), true)
    const panel = q('phone-top-panel')!
    expect(panel.className).toContain('[touch-action:pan-x]')
    swipe(panel, 0, -60, 'mouse')
    swipe(panel, 0, 60)
    expect(hidden()).toEqual([])
    act(() => usePhoneChrome.setState({ hidden: true }))
    expect(hidden()).toEqual([])
    act(() => usePhoneChrome.setState({ hidden: false }))
    swipe(q('phone-top-panel')!, 4, -60)
    expect(hidden()).toEqual(['top'])
  })
})

describe('telefon: pas pul G E B C (D883 p. 4)', () => {
  it('pigułka 22×44 przy lewej krawędzi pasa; przesunięcie palcem w prawo chowa, pionowe (przewijanie osi) – nie', () => {
    mount(createElement(PoolsPanel, null, createElement('div', { 'data-testid': 'energy-track' })), true)
    const panel = q('pools-panel')!
    expect(panel.className).toContain('[touch-action:pan-y]')
    expect(q('pools-hide')!.className).toContain('h-[44px] w-[22px]')
    swipe(q('energy-track')!, 0, 120)
    swipe(q('energy-track')!, -60, 0)
    expect(hidden()).toEqual([])
    swipe(q('energy-track')!, 60, 6)
    expect(hidden()).toEqual(['pools'])
  })

  it('schowane: uchwyt 26×64 przy prawej krawędzi z czterema kropkami pul; dotknięcie albo przeciągnięcie w lewo pokazuje', () => {
    setPanelHidden('pools', true)
    mount(createElement(PoolsAway), true)
    const tab = q('pools-show')!
    expect(tab.className).toContain('h-[64px] w-[26px]')
    expect(tab.querySelectorAll('[data-testid^="pools-dot-"]')).toHaveLength(4)
    swipe(tab, -40, 0)
    expect(hidden()).toEqual([])
    setPanelHidden('pools', true)
    tap(q('pools-show')!)
    expect(hidden()).toEqual([])
  })
})

describe('poprawki przeglądu TELN4 (T4498, T4690–T4698, T4760)', () => {
  /** A key's click of a handle (Enter, Space: `detail` 0). */
  const keyClick = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })))
  const backslashOn = (target: EventTarget) => act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', code: 'Backslash', ctrlKey: true, bubbles: true, cancelable: true })))

  it('Ctrl+\\ w polu tekstowym nic nie chowa (pole, obszar tekstu, edytor notatki)', () => {
    app()
    const field = document.createElement('input')
    const area = document.createElement('textarea')
    const note = document.createElement('div')
    note.setAttribute('contenteditable', 'true')
    q('page-today')!.append(field, area, note)
    for (const el of [field, area, note]) {
      el.focus()
      backslashOn(el)
      expect(hidden()).toEqual([])
    }
  })

  it('schowanie panelu zatwierdza pole, które edytujesz (iPhone nie zdejmuje fokusu dotknięciem)', () => {
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    expect(document.activeElement).toBe(field)
    act(() => setPanelHidden('top', true))
    expect(document.activeElement).not.toBe(field)
  })

  it('komputer: schowana góra okna zostaje zamontowana (stan paska „Teraz”) – ukryta i bezczynna, po pokazaniu ta sama', () => {
    app()
    const name = q('app-name')!
    click(q('top-hide')!)
    expect(q('top-frame')!.hidden).toBe(true)
    expect(q('top-frame')!.hasAttribute('inert')).toBe(true)
    expect(q('top-frame')!.contains(name)).toBe(true)
    click(q('top-show')!)
    expect(q('top-frame')!.hidden).toBe(false)
    expect(q('app-name')).toBe(name)
  })

  it('telefon: schowana góra zostaje zamontowana – pasek „Teraz” wraca ten sam', () => {
    const view = { ...noFolderView(), day: '2026-10-21', lines: [], requests: { people: [], running: null, interrupted: null } }
    mount(createElement(WindowHead, { compact: true, view }), true)
    const header = q('phone-header')!
    act(() => setPanelHidden('top', true))
    expect(hidden()).toEqual(['top'])
    expect(header.closest('[hidden]')).not.toBeNull()
    act(() => setPanelHidden('top', false))
    expect(q('phone-header')).toBe(header)
    expect(header.closest('[hidden]')).toBeNull()
  })

  it('uchwyt z klawiatury: fokus przechodzi na uchwyt po drugiej stronie; aria-expanded i aria-controls', () => {
    app()
    const hide = q('top-hide')!
    expect(hide.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(hide.getAttribute('aria-controls')!)).toBe(q('top-frame'))
    hide.focus()
    keyClick(hide)
    expect(hidden()).toEqual(['top'])
    expect(document.activeElement).toBe(q('top-show'))
    expect(q('top-show')!.getAttribute('aria-expanded')).toBe('false')
    expect(q('top-show')!.getAttribute('aria-controls')).toBe(hide.getAttribute('aria-controls'))
    keyClick(q('top-show')!)
    expect(hidden()).toEqual([])
    expect(document.activeElement).toBe(q('top-hide'))
    // The menu: its handle away and back.
    q('menu-hide')!.focus()
    keyClick(q('menu-hide')!)
    expect(document.activeElement).toBe(q('menu-show'))
    keyClick(q('menu-show')!)
    expect(document.activeElement).toBe(q('menu-hide'))
    // A mouse's click moves no focus by itself (the pointer is where it is).
    tap(q('menu-hide')!, 'mouse')
    expect(document.activeElement).not.toBe(q('menu-show'))
  })

  it('Ctrl+\\ z fokusem w panelu, który się chowa – fokus na jego uchwyt (nie na stronę, gdzie Delete działa jak na osi)', () => {
    app()
    q('nav-search')!.focus()
    backslashOn(q('nav-search')!)
    expect(hidden()).toEqual(['top', 'menu', 'side'])
    expect(document.activeElement).toBe(q('menu-show'))
    backslashOn(q('menu-show')!)
    expect(hidden()).toEqual([])
    expect(document.activeElement).toBe(q('menu-hide'))
  })

  it('Ctrl+\\ liczy tylko panele na widoku: panel „Dzień” zastąpiony panelem bloku nie jest „widoczny”', () => {
    expect(allToggled(['top', 'menu'], PC_PANELS, ['top', 'menu'])).toEqual([])
    expect(allToggled(['top'], PC_PANELS, ['top', 'menu'])).toEqual(['top', 'menu', 'side'])
    // The window with no folder: no panel „Dzień” and no rail on view – the top and the menu away, the first Ctrl+\ brings them back.
    app()
    act(() => {
      setPanelHidden('top', true)
      setPanelHidden('menu', true)
    })
    key({ key: '\\', code: 'Backslash', ctrlKey: true })
    expect(hidden()).toEqual([])
    expect(q('top-away')).toBeNull()
  })

  it('telefon: przesunięcie palcem w górę po arkuszu „Teraz” przewija go, nie chowa góry (D1127); po linii – chowa', () => {
    const view = { ...noFolderView(), day: '2026-10-21', lines: [], requests: { people: [], running: null, interrupted: null } }
    mount(createElement(WindowHead, { compact: true, view }), true)
    act(() => openNow())
    swipe(q('phone-now-body')!, 0, -60)
    swipe(q('phone-now')!, 0, -60)
    expect(hidden()).toEqual([])
    act(() => closeNow())
    expect(q('phone-top-panel')!.className).toContain('[touch-action:pan-x]')
    swipe(q('phone-header')!, 0, -60)
    expect(hidden()).toEqual(['top'])
  })

  it('uchwyt pul w korzeniu osi nie jest „na osi” (Delete nie usuwa bloku, gdy fokus jest na uchwycie)', () => {
    const axis = createElement('div', { 'data-axis': 'true' }, createElement(PoolsPanel, null, createElement('div', { 'data-testid': 'energy-track' })))
    mount(axis, true)
    const handle = q('pools-hide')!
    handle.focus()
    const ev = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true })
    let seen: boolean | null = null
    handle.addEventListener('keydown', (e) => (seen = onAxis(e)), { once: true })
    handle.dispatchEvent(ev)
    expect(seen).toBe(false)
    let onTile: boolean | null = null
    q('energy-track')!.addEventListener('keydown', (e) => (onTile = onAxis(e)), { once: true })
    q('energy-track')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }))
    expect(onTile).toBe(true)
  })
})

describe('schowana góra nie jest na widoku (przegląd TELN4, runda 2; T4810, T4811)', () => {
  const QUESTION = 'next:2026-10-21:a:1'
  /** The bar with „Dalej?” (an engine's question – D231: seen only where it is shown). */
  const asking = (): WidgetView => ({
    ...noFolderView(),
    day: '2026-10-21',
    lines: [],
    requests: { people: [], running: null, interrupted: null },
    question: { id: QUESTION, text: 'Dalej?', actions: [{ id: 'next', label: 'Dalej' }], dot: true }
  })
  let seen: ReturnType<typeof vi.fn<RdApi['seen']>>
  /** The main process: `seen` heard; the window in the foreground (the bar says what it shows only then). */
  function stub(): void {
    seen = vi.fn<RdApi['seen']>()
    // The rest never answers (the preview of the quick field's words is not this test's).
    const own: Partial<RdApi> = { seen, widgetAction: vi.fn(() => Promise.resolve()) }
    ;(window as unknown as { rd: RdApi }).rd = new Proxy(own as RdApi, { get: (t, name) => (name in t ? t[name as keyof RdApi] : String(name).startsWith('on') ? () => () => undefined : () => new Promise(() => undefined)) })
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  }
  beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }))
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    act(() => useWidget.setState({ view: null }))
  })
  /** The computer's window on „Dziś” with the bar asking. */
  function pc(): void {
    stub()
    useData.setState({ view: null })
    useWidget.setState({ view: asking() })
    mount(createElement(App))
  }
  /** The phone's top with „Dalej?” in the row under the line (D1126 – the line's own button is „Skończyłem” of the block). */
  function phone(): void {
    stub()
    const view = asking()
    mount(createElement(WindowHead, { compact: true, view: { ...view, block: { id: 'a', name: 'Pisanie', className: 'praca', endsAt: null }, buttons: { ...view.buttons, finished: true } } }), true)
  }
  const focusWindow = () => act(() => void window.dispatchEvent(new Event('focus')))
  const typeInto = (input: HTMLInputElement, text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  const pasteInto = (input: HTMLInputElement, text: string) =>
    act(() => {
      const ev = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(ev, 'clipboardData', { value: { getData: () => text } })
      input.dispatchEvent(ev)
    })
  const esc = () => key({ key: 'Escape' })

  for (const [where, open, away, back] of [
    ['komputer', pc, () => click(q('top-hide')!), () => click(q('top-show')!)],
    ['telefon', phone, () => act(() => setPanelHidden('top', true)), () => act(() => setPanelHidden('top', false))]
  ] as const)
    it(`${where}: pytanie paska w schowanej górze nie jest „widziane” (D231) – ani przy fokusie okna, ani co 15 s; po pokazaniu od razu`, () => {
      open()
      expect(seen).toHaveBeenCalledWith([QUESTION])
      seen.mockClear()
      away()
      focusWindow()
      act(() => void vi.advanceTimersByTime(15_000))
      expect(seen).not.toHaveBeenCalled()
      back()
      expect(seen).toHaveBeenCalledWith([QUESTION])
    })

  it('komputer: Esc nie trafia do schowanej góry – pole „Do skrzynki” i pytanie o wklejoną listę czekają, Esc idzie dalej; po pokazaniu w tej samej kolejności', () => {
    pc()
    const lower = vi.fn()
    const off = onEscapeLayer(lower)
    click(q('bar-quick')!)
    const input = q('bar-quick-title') as HTMLInputElement
    typeInto(input, 'Zaczęte')
    pasteInto(input, '- jeden\n- dwa')
    expect(q('bar-quick-paste')).not.toBeNull()
    click(q('top-hide')!)
    esc()
    expect(lower).toHaveBeenCalledTimes(1)
    click(q('top-show')!)
    expect(q('bar-quick-paste')).not.toBeNull()
    expect((q('bar-quick-title') as HTMLInputElement).value).toBe('Zaczęte')
    // Back on view: the question answers first (one title), then the field folds – the layers in their places.
    esc()
    expect(q('bar-quick-paste')).toBeNull()
    expect((q('bar-quick-title') as HTMLInputElement).value).toBe('Zaczęte- jeden - dwa')
    esc()
    expect(q('bar-quick-field')).toBeNull()
    off()
  })

  it('telefon: pole „+ Do Skrzynki” stoi w arkuszu „Teraz” (D1127) – Esc wraca z niego do przycisków, drugi zamyka arkusz, dopiero trzeci idzie niżej', () => {
    phone()
    const lower = vi.fn()
    const off = onEscapeLayer(lower)
    act(() => openNow())
    click(q('bar-quick')!)
    typeInto(q('bar-quick-title') as HTMLInputElement, 'Mleko')
    esc()
    expect(q('bar-quick-title')).toBeNull()
    expect(q('phone-now')).not.toBeNull()
    esc()
    expect(q('phone-now')).toBeNull()
    expect(lower).not.toHaveBeenCalled()
    esc()
    expect(lower).toHaveBeenCalledTimes(1)
    // What was typed waits – also through the top put away and brought back.
    act(() => setPanelHidden('top', true))
    act(() => setPanelHidden('top', false))
    act(() => openNow())
    click(q('bar-quick')!)
    expect((q('bar-quick-title') as HTMLInputElement).value).toBe('Mleko')
    off()
  })
})

describe('aria-controls tylko do panelu, który jest w oknie (przegląd TELN4, runda 2; T4812)', () => {
  /** Every handle's `aria-controls` names an element of the window. */
  const resolved = () => [...document.querySelectorAll('[aria-controls]')].map((h) => [h.getAttribute('data-testid'), document.getElementById(h.getAttribute('aria-controls')!) != null])

  it('komputer: schowane menu – uchwyt bez aria-controls; schowana góra zostaje w oknie – jej uchwyt wskazuje ją', () => {
    app()
    click(q('top-hide')!)
    click(q('menu-hide')!)
    expect(q('menu-show')!.hasAttribute('aria-controls')).toBe(false)
    expect(q('top-show')!.getAttribute('aria-controls')).toBe('day-panel-top')
    for (const [id, ok] of resolved()) expect(ok, String(id)).toBe(true)
    click(q('menu-show')!)
    expect(q('menu-hide')!.getAttribute('aria-controls')).toBe('day-panel-menu')
    for (const [id, ok] of resolved()) expect(ok, String(id)).toBe(true)
  })

  it('szyna „Dzień” i schowane pule – bez aria-controls (ich panelu nie ma w oknie)', () => {
    mount(createElement(DayRail, { model: day(), routines: false, past: false }))
    expect(q('day-rail')!.hasAttribute('aria-controls')).toBe(false)
    act(() => root?.unmount())
    root = null
    mount(createElement(PoolsAway), true)
    expect(q('pools-show')!.hasAttribute('aria-controls')).toBe(false)
  })
})
