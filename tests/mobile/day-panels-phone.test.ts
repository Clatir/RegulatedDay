// @vitest-environment jsdom
// D883 (TELN4) on the phone's shell: on „Dziś” the top (the sync line with the window's bar) and the menu at the bottom can be put away – a pill
// handle on the panel's edge (a hit area of 44 pt), a swipe of a finger on the panel toward the screen's edge; away, the top leaves its handle
// under the notch with the sync's dot (pink – an error, amber – changes waiting), the menu its handle above the home indicator. Other tabs and
// screens show everything; the state is this phone's (`rd.dayPanels`), the bar of the selection stands above whatever is at the bottom.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PHONE_NAV_VAR } from '@renderer/components/touchBars'
import { DAY_PANELS_KEY, setPanelHidden, useDayPanels } from '@renderer/store/dayPanels'
import { usePhoneChrome } from '@renderer/store/phoneChrome'
import { useUi } from '@renderer/store/ui'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { syncDot } from '../../src/mobile/app/PhoneSettings'
import { BottomNav, PhoneTop, usePhoneTab } from '../../src/mobile/app/Shell'

const SYNC = { pending: 0, lastSync: '2026-12-03T09:15:00.000Z', progress: null, copies: [], failed: [], left: [], message: null }

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn: true, appVersion: '1.48.0', phoneOut: { on: () => () => undefined } } as unknown as PhoneHost)
})

let root: Root | null = null
let el: HTMLElement
beforeEach(() => {
  localStorage.clear()
  useDayPanels.setState({ hidden: [] })
  useUi.setState({ page: 'today', day: null })
  usePhoneTab.setState({ tab: 'main', quick: false })
  usePhoneChrome.setState({ barOpen: false, hidden: false })
  usePhone.setState({ message: null, busy: false, sync: { ...SYNC, state: 'idle' } })
  el = document.createElement('div')
  document.body.appendChild(el)
})
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el.remove()
})
const render = (screen: FunctionComponent) =>
  act(() => {
    root = createRoot(el)
    root.render(createElement(screen))
  })
const byId = (id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** A finger's pointer event (jsdom has no PointerEvent). */
function finger(target: EventTarget, type: string, x: number, y: number, pointerType = 'touch'): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: 2 }, pointerType: { value: pointerType }, isPrimary: { value: true } })
  act(() => void target.dispatchEvent(e))
}
function swipe(target: Element, dx: number, dy: number, pointerType = 'touch'): void {
  finger(target, 'pointerdown', 150, 300, pointerType)
  for (let k = 1; k <= 4; k++) finger(target, 'pointermove', 150 + (dx * k) / 4, 300 + (dy * k) / 4, pointerType)
  finger(target, 'pointerup', 150 + dx, 300 + dy, pointerType)
}
const tap = (target: Element) => {
  finger(target, 'pointerdown', 10, 10)
  finger(target, 'pointerup', 10, 10)
  act(() => void target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
}
const hidden = () => [...useDayPanels.getState().hidden]

describe('kropka uchwytu schowanej góry (D883 p. 4)', () => {
  it('różowa – błąd albo logowanie; bursztynowa – zmiany czekają albo odrzucone pliki; inaczej żadnej', () => {
    expect(syncDot({ ...SYNC, state: 'error' })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'auth', pending: 3 })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'offline', pending: 2 })).toBe('waiting')
    expect(syncDot({ ...SYNC, state: 'idle', failed: [{ rel: 'a.json', message: 'x' }] })).toBe('waiting')
    expect(syncDot({ ...SYNC, state: 'syncing', failed: [{ rel: 'a.json', message: 'x' }] })).toBeNull()
    expect(syncDot({ ...SYNC, state: 'offline' })).toBeNull()
    expect(syncDot({ ...SYNC, state: 'idle' })).toBeNull()
  })
})

describe('góra telefonu w „Dziś” (D883, niezależnie od D830)', () => {
  it('przesunięcie linii synchronizacji palcem w górę chowa górę; zostaje uchwyt pod wycięciem z kropką; dotknięcie pokazuje (także po przewinięciu)', () => {
    render(PhoneTop)
    expect(byId('phone-sync')).not.toBeNull()
    swipe(byId('phone-sync')!, 0, -50)
    expect(hidden()).toEqual(['top'])
    expect(localStorage.getItem(DAY_PANELS_KEY)).toBe('["top"]')
    expect(byId('phone-sync')).toBeNull()
    expect(byId('phone-top-show')!.className).toContain('h-[22px] w-[44px]')
    expect(byId('phone-top-dot')).toBeNull()
    act(() => usePhone.setState({ sync: { ...SYNC, state: 'idle', pending: 2 } }))
    expect(byId('phone-top-dot')!.getAttribute('data-dot')).toBe('waiting')
    expect(byId('phone-top-dot')!.className).toContain('bg-lamp')
    expect(byId('phone-top-show')!.getAttribute('aria-label')).toBe('Pokaż górę ekranu – zmiany czekają na wysłanie')
    act(() => usePhone.setState({ sync: { ...SYNC, state: 'error', message: 'Błąd' } }))
    expect(byId('phone-top-dot')!.className).toContain('bg-rose')
    // Scrolled away (D830) meanwhile: the handle's tap brings the top shown, not folded by the scroll.
    act(() => usePhoneChrome.setState({ hidden: true }))
    expect(byId('phone-top-show')).not.toBeNull()
    tap(byId('phone-top-show')!)
    expect(hidden()).toEqual([])
    expect(usePhoneChrome.getState().hidden).toBe(false)
    expect(byId('phone-sync')).not.toBeNull()
  })

  it('poza „Dziś” (inny ekran, „Więcej”): góra zawsze widoczna i bez gestu', () => {
    setPanelHidden('top', true)
    useUi.setState({ page: 'week' })
    render(PhoneTop)
    expect(byId('phone-sync')).not.toBeNull()
    swipe(byId('phone-sync')!, 0, -50)
    expect(hidden()).toEqual(['top'])
    act(() => useUi.setState({ page: 'today' }))
    expect(byId('phone-top-away')).not.toBeNull()
    act(() => usePhoneTab.setState({ tab: 'more' }))
    expect(byId('phone-sync')).not.toBeNull()
  })
})

describe('dolne menu w „Dziś” (D883)', () => {
  it('uchwyt nad menu chowa je (dotknięcie albo przesunięcie menu palcem w dół); schowane – uchwyt nad wskaźnikiem „do domu”, dotknięcie pokazuje', () => {
    render(BottomNav)
    expect(byId('phone-nav-hide')!.className).toContain('h-[22px] w-[44px]')
    // A tap of a menu's place still works; a mouse's drag of the menu is no swipe.
    swipe(byId('phone-nav-week')!, 0, 60, 'mouse')
    expect(hidden()).toEqual([])
    swipe(byId('phone-nav-week')!, 0, 60)
    expect(hidden()).toEqual(['nav'])
    expect(byId('phone-nav')).toBeNull()
    const show = byId('phone-nav-show')!
    // A row of 44 pt above the home indicator: the hit area is the row – never down into the indicator's swipe nor up over the day (T4498).
    expect(show.querySelector('span[aria-hidden="true"]')!.className).toContain('-inset-y-[12px]')
    expect(show.parentElement!.className).toContain('h-[44px]')
    expect(byId('phone-nav-away')!.className).toContain('pb-[env(safe-area-inset-bottom)]')
    tap(show)
    expect(hidden()).toEqual([])
    tap(byId('phone-nav-hide')!)
    expect(hidden()).toEqual(['nav'])
  })

  it('aria-controls tylko do menu, które jest w oknie (T4812): uchwyt widocznego – tak, uchwyt schowanego – bez', () => {
    render(BottomNav)
    const hide = byId('phone-nav-hide')!
    expect(document.getElementById(hide.getAttribute('aria-controls')!)).toBe(byId('phone-nav-panel'))
    tap(hide)
    expect(byId('phone-nav-show')!.hasAttribute('aria-controls')).toBe(false)
  })

  it('pasek zaznaczania stoi nad tym, co jest na dole: zmienna wysokości menu liczona od nowa po schowaniu', () => {
    render(BottomNav)
    const set: string[] = []
    const style = document.documentElement.style
    const orig = style.setProperty.bind(style)
    style.setProperty = (name: string, value: string | null) => {
      if (name === PHONE_NAV_VAR) set.push(String(value))
      orig(name, value)
    }
    try {
      act(() => setPanelHidden('nav', true))
      act(() => setPanelHidden('nav', false))
    } finally {
      style.setProperty = orig
    }
    // Measured again with each change (jsdom has no layout: the values are 0 px – the count of the measures is what is checked).
    expect(set.length).toBeGreaterThanOrEqual(2)
  })

  it('poza „Dziś” menu zawsze widoczne, bez uchwytu', () => {
    setPanelHidden('nav', true)
    useUi.setState({ page: 'requests' })
    render(BottomNav)
    expect(byId('phone-nav')).not.toBeNull()
    expect(byId('phone-nav-hide')).toBeNull()
    act(() => useUi.setState({ page: 'today' }))
    expect(byId('phone-nav')).toBeNull()
    act(() => usePhoneTab.setState({ tab: 'phone' }))
    expect(byId('phone-nav')).not.toBeNull()
  })
})
