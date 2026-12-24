// @vitest-environment jsdom
// D883 (TELN4), D898 on the phone's shell: on „Dziś” the top (the bar „Teraz” with the sync's short state in its row) and the menu at the bottom
// can be put away – the top by the icon ⌃ in the day's row (the window's `PhoneSlot` – the shell's `PhoneTopToggle`), the menu by the line on its
// upper edge; a swipe of a finger on the panel toward the screen's edge. Away, the top leaves only the icon ⌄ with the sync's dot (pink – an error,
// amber – changes waiting), the menu a round button in the bottom right corner above the home indicator. Other tabs and screens show everything;
// the state is this phone's (`rd.dayPanels`), the bar of the selection stands above whatever is at the bottom.
import { act, createElement, type FunctionComponent } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PHONE_NAV_VAR } from '@renderer/components/touchBars'
import { DAY_PANELS_KEY, panelId, setPanelHidden, useDayPanels } from '@renderer/store/dayPanels'
import { openNow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { useSearch } from '@renderer/features/search/searchStore'
import { useUi } from '@renderer/store/ui'
import type { PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { failedFilesText, filesNoun, syncDot, syncLine, syncShort } from '../../src/mobile/app/PhoneSettings'
import { BarSync, BottomNav, NAV_AWAY_HEIGHT, PhoneTop, PhoneTopToggle, QuickSheet, usePhoneTab } from '../../src/mobile/app/Shell'

const SYNC = { pending: 0, lastSync: '2026-12-03T09:15:00.000Z', progress: null, copies: [], failed: [], left: [], message: null }
/** The warning's sign as text, never the emoji (iOS draws a bare ⚠ as a yellow picture). */
const WARN = '⚠\uFE0E'
const LONG = 'Folder danych został usunięty albo przeniesiony na OneDrive (np. do Kosza na komputerze) – otwórz Regulated Day na komputerze albo wybierz folder jeszcze raz.'
const F = (rel: string) => ({ rel, message: 'Plik jest zablokowany na OneDrive.' })
/** „9:15” in this machine's zone (the line's clock is the phone's). */
const AT = new Date(SYNC.lastSync).toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' })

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
  useSearch.setState({ open: false })
  usePhoneChrome.setState({ now: null, hidden: false })
  usePhone.setState({ message: null, busy: false, expired: false, sync: { ...SYNC, state: 'idle' } })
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
const setSync = (patch: object) => act(() => usePhone.setState({ sync: { ...SYNC, state: 'idle', ...patch } as never }))

describe('kropka uchwytu schowanej góry (D883 p. 4)', () => {
  it('różowa – błąd albo logowanie; bursztynowa – zmiany czekają albo odrzucone pliki; inaczej żadnej', () => {
    expect(syncDot({ ...SYNC, state: 'error' })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'auth', pending: 3 })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'offline', pending: 2 })).toBe('waiting')
    expect(syncDot({ ...SYNC, state: 'idle', failed: [{ rel: 'a.json', message: 'x' }] })).toBe('waiting')
    expect(syncDot({ ...SYNC, state: 'syncing', failed: [{ rel: 'a.json', message: 'x' }] })).toBeNull()
    expect(syncDot({ ...SYNC, state: 'offline' })).toBeNull()
    expect(syncDot({ ...SYNC, state: 'idle' })).toBeNull()
    // The sign-in refused outside the runs (D841, T4796) – pink, as the bar's short state says „Zaloguj”; not while a run goes.
    expect(syncDot({ ...SYNC, state: 'idle', expired: true })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'offline', expired: true })).toBe('error')
    expect(syncDot({ ...SYNC, state: 'syncing', expired: true })).toBeNull()
  })

  it('jedna reguła liczby plików (D839, D898): rzeczownik i czasownik', () => {
    expect([0, 1, 2, 4, 5, 12, 14, 21, 22, 112, 122].map(filesNoun)).toEqual(['plików', 'plik', 'pliki', 'pliki', 'plików', 'plików', 'plików', 'plików', 'pliki', 'plików', 'pliki'])
    expect(failedFilesText(1)).toBe('1 plik nie przeszedł')
    expect(failedFilesText(3)).toBe('3 pliki nie przeszły')
    expect(failedFilesText(13)).toBe('13 plików nie przeszło')
  })
})

describe('krótki stan synchronizacji w wierszu paska „Teraz” (D898)', () => {
  it('„✓ 9:15” po przebiegu; czekające, bez sieci, w toku, błąd, logowanie, odrzucone pliki – po kilka znaków', () => {
    expect(syncShort({ ...SYNC, state: 'idle' })).toBe(`✓ ${AT}`)
    // D1061: the first run after the return to the front.
    expect(syncShort({ ...SYNC, state: 'syncing', checking: true })).toBe('↻ Sprawdzam…')
    expect(syncShort({ ...SYNC, state: 'syncing' })).toBe('↻ …')
    expect(syncLine({ ...SYNC, state: 'syncing', checking: true })).toBe('Sprawdzam zmiany…')
    expect(syncShort({ ...SYNC, state: 'idle', lastSync: null })).toBe('✓')
    expect(syncShort({ ...SYNC, state: 'idle', pending: 2 })).toBe('↑ 2')
    expect(syncShort({ ...SYNC, state: 'offline' })).toBe('Bez sieci')
    expect(syncShort({ ...SYNC, state: 'offline', pending: 3 })).toBe('Bez sieci · ↑ 3')
    expect(syncShort({ ...SYNC, state: 'syncing', pending: 1 })).toBe('↻ …')
    expect(syncShort({ ...SYNC, state: 'error', message: LONG })).toBe(`${WARN} Błąd`)
    expect(syncShort({ ...SYNC, state: 'auth', pending: 2 })).toBe(`${WARN} Zaloguj`)
    // The sign-in refused outside the runs (D841, T4796) – said as „auth”, not while a run goes.
    expect(syncShort({ ...SYNC, state: 'idle', expired: true })).toBe(`${WARN} Zaloguj`)
    expect(syncShort({ ...SYNC, state: 'syncing', expired: true })).toBe('↻ …')
    // Files OneDrive refused (D839) – after a run only (T4640).
    expect(syncShort({ ...SYNC, state: 'idle', failed: [F('a')] })).toBe(`${WARN} 1 plik`)
    expect(syncShort({ ...SYNC, state: 'idle', pending: 4, failed: [F('a'), F('b')] })).toBe(`${WARN} 2 pliki`)
    expect(syncShort({ ...SYNC, state: 'idle', failed: [F('a'), F('b'), F('c'), F('d'), F('e')] })).toBe(`${WARN} 5 plików`)
    expect(syncShort({ ...SYNC, state: 'syncing', failed: [F('a')] })).toBe('↻ …')
  })

  it('w wierszu paska: krótki tekst, pełne słowa linii w nazwie, ton linii; dotknięcie – ustawienia telefonu; tylko na karcie okna', () => {
    render(BarSync)
    const s = () => byId('phone-sync')!
    expect(s().textContent).toBe(`✓ ${AT}`)
    expect(s().getAttribute('aria-label')).toBe(syncLine({ ...SYNC, state: 'idle' }))
    expect(s().className).toContain('text-muted')
    expect(s().className).toContain('h-[30px]')
    // Never wider than its share of the row: one line, cut (the full text of a problem is the banner under the top).
    // The cut is the span's inside the button (T4945): the button itself does not clip – its area of 44 pt is its pseudo-element.
    expect(s().className).not.toContain('truncate')
    expect(s().querySelector('span.truncate')).not.toBeNull()
    expect(s().className).toContain('whitespace-nowrap')
    expect(s().getAttribute('data-state')).toBe('idle')
    expect(s().getAttribute('data-pending')).toBe('0')
    setSync({ state: 'idle', pending: 2 })
    expect(s().className).toContain('text-warn')
    expect(s().className).not.toContain('text-accent')
    expect(s().getAttribute('data-pending')).toBe('2')
    setSync({ state: 'error', message: LONG })
    expect(s().textContent).toBe(`${WARN} Błąd`)
    expect(s().getAttribute('aria-label')).toBe('Błąd synchronizacji.')
    expect(s().className).toContain('text-rose')
    act(() => s().click())
    expect(usePhoneTab.getState().tab).toBe('phone')
    // „Więcej” and „Telefon” have the line of their own (`PhoneTop`) – one `phone-sync` on the screen.
    expect(byId('phone-sync')).toBeNull()
  })
})

describe('góra telefonu (D898): pod wycięciem sam odstęp', () => {
  it('karta okna: bez linii synchronizacji i bez wiersza uchwytu (stan stoi w wierszu paska, uchwyt w wierszu daty); „Więcej” i „Telefon” – linia jak dotąd', () => {
    render(PhoneTop)
    expect(byId('phone-sync')).toBeNull()
    expect(byId('phone-top-away')).toBeNull()
    expect(byId('phone-top-show')).toBeNull()
    expect(el.firstElementChild!.className).toContain('pt-[env(safe-area-inset-top)]')
    // The top away on „Dziś”: the same – no row under the notch.
    act(() => setPanelHidden('top', true))
    expect(el.firstElementChild!.children).toHaveLength(0)
    act(() => usePhoneTab.setState({ tab: 'more' }))
    expect(byId('phone-sync')).not.toBeNull()
    expect(byId('phone-sync-away')).not.toBeNull()
    act(() => usePhoneTab.setState({ tab: 'phone' }))
    expect(byId('phone-sync')).not.toBeNull()
  })
})

describe('ikona góry w wierszu daty (D898)', () => {
  it('⌃ chowa górę; schowana – ⌄ z kropką stanu i jego słowami w nazwie; dotknięcie pokazuje (także po przewinięciu)', () => {
    render(PhoneTopToggle)
    const hide = byId('phone-top-hide')!
    expect(hide.getAttribute('aria-label')).toBe('Schowaj górę ekranu')
    expect(hide.getAttribute('aria-expanded')).toBe('true')
    expect(hide.getAttribute('aria-controls')).toBe(panelId('top'))
    // 32×32, bare like the other glyphs of the row (6a, D1030; the transparent frame keeps the box); its hit area 44 wide, the day's row tall (T4901).
    expect(hide.className).toContain('h-[32px] w-[32px]')
    expect(hide.className).toContain('bg-transparent')
    expect(hide.className).toContain('border-transparent')
    expect(hide.className).not.toContain('bg-panel')
    expect(hide.querySelector('span[aria-hidden="true"]')!.className).toContain('-inset-x-[7px]')
    expect(byId('phone-top-dot')).toBeNull()
    tap(hide)
    expect(hidden()).toEqual(['top'])
    expect(localStorage.getItem(DAY_PANELS_KEY)).toBe('["top"]')
    const show = () => byId('phone-top-show')!
    expect(show().getAttribute('aria-label')).toBe('Pokaż górę ekranu')
    expect(show().getAttribute('aria-expanded')).toBe('false')
    // The top away stays mounted (T4691, T4812): the icon names it.
    expect(show().getAttribute('aria-controls')).toBe(panelId('top'))
    expect(byId('phone-top-dot')).toBeNull()
    setSync({ pending: 2 })
    expect(byId('phone-top-dot')!.getAttribute('data-dot')).toBe('waiting')
    expect(byId('phone-top-dot')!.className).toContain('bg-warn')
    expect(show().getAttribute('aria-label')).toBe('Pokaż górę ekranu – zmiany czekają na wysłanie')
    setSync({ state: 'error', message: 'Błąd' })
    expect(byId('phone-top-dot')!.className).toContain('bg-rose')
    expect(show().getAttribute('aria-label')).toBe('Pokaż górę ekranu – błąd synchronizacji')
    // Scrolled away (D830) meanwhile: the icon's tap brings the top shown, not folded by the scroll.
    act(() => usePhoneChrome.setState({ hidden: true }))
    tap(show())
    expect(hidden()).toEqual([])
    expect(usePhoneChrome.getState().hidden).toBe(false)
    expect(byId('phone-top-hide')).not.toBeNull()
    expect(byId('phone-top-dot')).toBeNull()
  })

  it('góra schowana przewinięciem (D830) to dla ikony góra schowana: ⌄ z kropką, jedno dotknięcie ją pokazuje; arkusz „Teraz” otwiera się z górą na widoku – ⌃', () => {
    setSync({ pending: 2 })
    render(PhoneTopToggle)
    act(() => usePhoneChrome.setState({ hidden: true }))
    const show = byId('phone-top-show')!
    expect(byId('phone-top-hide')).toBeNull()
    expect(show.getAttribute('aria-expanded')).toBe('false')
    expect(show.getAttribute('aria-label')).toBe('Pokaż górę ekranu – zmiany czekają na wysłanie')
    expect(byId('phone-top-dot')!.getAttribute('data-dot')).toBe('waiting')
    tap(show)
    expect(usePhoneChrome.getState().hidden).toBe(false)
    expect(hidden()).toEqual([])
    expect(byId('phone-top-hide')!.getAttribute('aria-expanded')).toBe('true')
    // The sheet „Teraz” opens with its line on view (D1127): ⌃.
    act(() => usePhoneChrome.setState({ hidden: true }))
    expect(byId('phone-top-hide')).toBeNull()
    act(() => openNow())
    expect(byId('phone-top-hide')).not.toBeNull()
  })

  it('wygasłe logowanie poza przebiegiem (D841): kropka schowanej góry różowa, jak „⚠ Zaloguj” w wierszu paska', () => {
    act(() => setPanelHidden('top', true))
    render(PhoneTopToggle)
    expect(byId('phone-top-dot')).toBeNull()
    act(() => usePhone.setState({ expired: true }))
    expect(byId('phone-top-dot')!.getAttribute('data-dot')).toBe('error')
    expect(byId('phone-top-dot')!.className).toContain('bg-rose')
    expect(byId('phone-top-show')!.getAttribute('aria-label')).toBe('Pokaż górę ekranu – błąd synchronizacji')
  })

  it('przeciągnięcie ikony w stronę jej strzałki robi to, co dotknięcie (gest uchwytu z D883); w drugą stronę – nic', () => {
    render(PhoneTopToggle)
    swipe(byId('phone-top-hide')!, 0, 50)
    expect(hidden()).toEqual([])
    swipe(byId('phone-top-hide')!, 0, -50)
    expect(hidden()).toEqual(['top'])
    // The click after a drag is no tap.
    act(() => void byId('phone-top-show')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
    expect(hidden()).toEqual(['top'])
    swipe(byId('phone-top-show')!, 0, 50, 'mouse')
    expect(hidden()).toEqual([])
  })

  it('z klawiatury (Enter): ta sama ikona, fokus zostaje na niej', () => {
    render(PhoneTopToggle)
    const icon = byId('phone-top-hide')!
    icon.focus()
    act(() => void icon.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })))
    expect(hidden()).toEqual(['top'])
    expect(document.activeElement).toBe(byId('phone-top-show'))
  })
})

describe('dolne menu w „Dziś” (D883, D898)', () => {
  it('kreska na górnej krawędzi (28×4 w pasie 8 px) chowa menu, przesunięcie menu palcem w dół też; schowane – okrągły przycisk 40 px w prawym dolnym rogu nad wskaźnikiem „do domu”', () => {
    render(BottomNav)
    const hide = () => byId('phone-nav-hide')!
    expect(hide().getAttribute('aria-label')).toBe('Schowaj dolne menu')
    expect(hide().querySelector('span[aria-hidden="true"]')!.className).toContain('h-[4px] w-[28px]')
    // The strip of the line: 8 px with the menu's top border (T4902) – the line's hit area is the strip, never the menu's places below.
    expect(byId('phone-nav-grip')!.className).toContain('h-[7px]')
    expect(byId('phone-nav-grip')!.contains(hide())).toBe(true)
    expect(byId('phone-nav')!.contains(hide())).toBe(false)
    expect(byId('phone-nav')!.className).toContain('h-[48px]')
    expect(byId('phone-nav-panel')!.className).toContain('border-t')
    // A tap of a menu's place still works; a mouse's drag of the menu is no swipe.
    swipe(byId('phone-nav-week')!, 0, 60, 'mouse')
    expect(hidden()).toEqual([])
    swipe(byId('phone-nav-week')!, 0, 60)
    expect(hidden()).toEqual(['nav'])
    expect(byId('phone-nav')).toBeNull()
    const show = byId('phone-nav-show')!
    expect(show.getAttribute('aria-label')).toBe('Pokaż dolne menu')
    expect(show.className).toContain('h-[40px] w-[40px]')
    expect(show.className).toContain('rounded-full')
    // Over the content, bottom right, 8 px above the home indicator's area – its hit area (44 pt) 6 px above it (T4498, T4903).
    expect(show.className).toContain('fixed')
    expect(show.className).toContain('right-3')
    expect(show.className).toContain('bottom-[calc(env(safe-area-inset-bottom)_+_8px)]')
    expect(show.querySelector('span[aria-hidden="true"]')!.className).toContain('-inset-[3px]')
    // The content ends above the home indicator (the room of the safe area stays).
    expect(byId('phone-nav-away')!.className).toContain('pb-[env(safe-area-inset-bottom)]')
    tap(show)
    expect(hidden()).toEqual([])
    tap(hide())
    expect(hidden()).toEqual(['nav'])
  })

  it('wiersz przycisków 48 px: ikony 20 px, podpisy 10 px, „+ Dodaj” – zwykła pozycja jak inne, bez koła (D951)', () => {
    render(BottomNav)
    const week = byId('phone-nav-week')!
    expect(week.querySelector('svg')!.getAttribute('width')).toBe('20')
    expect(week.className).toContain('text-[10px]')
    const plus = byId('phone-nav-quick')!
    // Six equal places: the same classes of the row as the others, the sign an icon of 20 px, the caption „Dodaj”, muted like the others (6a, D1030: only the place shown is in the accent); no circle.
    expect(plus.className).toContain('flex-1')
    expect(plus.className).toContain('text-[10px]')
    expect(plus.className).toContain('text-muted')
    expect(plus.className).not.toContain('text-accent')
    // The place shown: the accent in 600 (aria-current – „Dziś” on the window's day).
    const shown = byId('phone-nav-today')!
    expect(shown.getAttribute('aria-current')).toBe('page')
    expect(shown.className).toContain('text-accent')
    expect(shown.className).toContain('font-semibold')
    expect(week.className).toContain('text-muted')
    expect(plus.className).not.toContain('w-[56px]')
    expect(plus.querySelector('svg')!.getAttribute('width')).toBe('20')
    expect(plus.textContent).toBe('Dodaj')
    // WCAG 2.5.3: the name has the visible word in it.
    expect(plus.getAttribute('aria-label')).toBe('Dodaj – „Do Skrzynki”')
    expect(plus.querySelector('.rounded-full')).toBeNull()
  })

  it('podczas szukania menu nie da się schować: bez uchwytu i bez przesunięcia w dół (review r1 p. 4); po zamknięciu szukania wszystko wraca', () => {
    render(BottomNav)
    expect(byId('phone-nav-hide')).not.toBeNull()
    act(() => useSearch.setState({ open: true }))
    expect(byId('phone-nav-hide')).toBeNull()
    swipe(byId('phone-nav-panel')!, 0, 90)
    expect(hidden()).toEqual([])
    expect(byId('phone-nav-panel')).not.toBeNull()
    act(() => useSearch.setState({ open: false }))
    expect(byId('phone-nav-hide')).not.toBeNull()
    swipe(byId('phone-nav-panel')!, 0, 90)
    expect(hidden()).toEqual(['nav'])
  })

  it('aria-controls tylko do menu, które jest w oknie (T4812): uchwyt widocznego – tak, przycisk schowanego – bez', () => {
    render(BottomNav)
    const hide = byId('phone-nav-hide')!
    expect(document.getElementById(hide.getAttribute('aria-controls')!)).toBe(byId('phone-nav-panel'))
    tap(hide)
    expect(byId('phone-nav-show')!.hasAttribute('aria-controls')).toBe(false)
  })

  it('kreska z klawiatury: fokus przechodzi na przycisk schowanego menu i z powrotem', () => {
    render(BottomNav)
    const keyClick = (target: HTMLElement) => act(() => void target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })))
    byId('phone-nav-hide')!.focus()
    keyClick(byId('phone-nav-hide')!)
    expect(document.activeElement).toBe(byId('phone-nav-show'))
    keyClick(byId('phone-nav-show')!)
    expect(document.activeElement).toBe(byId('phone-nav-hide'))
  })

  it('pasek zaznaczania stoi nad tym, co jest na dole: wysokość menu liczona od nowa, schowane – nad okrągłym przyciskiem', () => {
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
      expect(set.at(-1)).toBe(NAV_AWAY_HEIGHT)
      act(() => setPanelHidden('nav', false))
    } finally {
      style.setProperty = orig
    }
    // The menu measured again (jsdom has no layout: 0 px – the count of the measures and the away value are what is checked).
    expect(set).toHaveLength(2)
    expect(NAV_AWAY_HEIGHT).toBe('calc(env(safe-area-inset-bottom) + 56px)')
  })

  it('poza „Dziś” menu zawsze widoczne, bez kreski (pas zostaje – ta sama wysokość)', () => {
    setPanelHidden('nav', true)
    useUi.setState({ page: 'requests' })
    render(BottomNav)
    expect(byId('phone-nav')).not.toBeNull()
    expect(byId('phone-nav-hide')).toBeNull()
    expect(byId('phone-nav-grip')).not.toBeNull()
    act(() => useUi.setState({ page: 'today' }))
    expect(byId('phone-nav')).toBeNull()
    act(() => usePhoneTab.setState({ tab: 'phone' }))
    expect(byId('phone-nav')).not.toBeNull()
  })
})

describe('Zasłona arkusza „Dodaj” (P-scrim, T5751)', () => {
  it('tło arkusza w klasie `.scrim` motywu, nie czarne `bg-black/50`', () => {
    // The sheet's field talks to the host (`window.rd`): every call a no-op answering nothing, the subscriptions an unsubscribe.
    ;(window as unknown as { rd: unknown }).rd = new Proxy({}, { get: (_t, k) => (String(k).startsWith('on') ? () => () => undefined : async () => null) })
    act(() => usePhoneTab.setState({ quick: true }))
    render(QuickSheet)
    const back = byId('phone-quick-backdrop')!
    expect(back.className).toContain('scrim')
    expect(back.className).not.toContain('bg-black')
    act(() => usePhoneTab.setState({ quick: false }))
    delete (window as unknown as { rd?: unknown }).rd
  })
})
