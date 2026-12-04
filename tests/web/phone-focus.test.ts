// @vitest-environment jsdom
/**
 * D898 (the phone's day row) and D900 (the focus mode of „Dziś”): the row `[← back] ‹ date › [gap] [⌃] ⋯` is 40 px, the arrows and „⋯” borderless
 * 32×32, the icon of the top the phone shell's (`PhoneSlot`). A double tap of the row's empty part puts the top and the menu at the bottom away
 * together, the next one brings both back (one away and the other not – both back); a tap of the date still brings today back (D895), taps of the
 * date or of an arrow are never the row's double tap, and a press that moved is no tap.
 */
import { act, createElement, Fragment } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { PhoneSlotsContext } from '@renderer/components/phoneSlots'
import { DayMenu } from '@renderer/features/today/DayMenu'
import { PHONE_ROW_BUTTON, PhoneDayRow } from '@renderer/features/today/PhoneDayRow'
import { DOUBLE_TAP_MS, DOUBLE_TAP_SLOP_PX, tapStep } from '@renderer/lib/useDoubleTap'
import { focusToggled, setPanelHidden, togglePhoneFocus, useDayPanels } from '@renderer/store/dayPanels'
import { usePhoneChrome } from '@renderer/store/phoneChrome'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  localStorage.clear()
  useDayPanels.setState({ hidden: [] })
  usePhoneChrome.setState({ barOpen: false, hidden: false })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const hidden = () => [...useDayPanels.getState().hidden]

describe('tryb skupienia (D900): góra i dolne menu razem', () => {
  it('oba widoczne – oba precz; oba schowane albo jedno – oba z powrotem; pule i panele komputera bez zmian', () => {
    expect(focusToggled([])).toEqual(['top', 'nav'])
    expect(focusToggled(['top', 'nav'])).toEqual([])
    expect(focusToggled(['top'])).toEqual([])
    expect(focusToggled(['nav'])).toEqual([])
    expect(focusToggled(['pools'])).toEqual(['top', 'pools', 'nav'])
    expect(focusToggled(['top', 'pools', 'nav'])).toEqual(['pools'])
    expect(focusToggled(['menu'])).toEqual(['top', 'menu', 'nav'])
  })

  it('pokazana góra wraca też spod przewinięcia (D830), zapamiętane na telefonie', () => {
    togglePhoneFocus()
    expect(hidden()).toEqual(['top', 'nav'])
    expect(localStorage.getItem('rd.dayPanels')).toBe('["top","nav"]')
    act(() => usePhoneChrome.setState({ hidden: true }))
    togglePhoneFocus()
    expect(hidden()).toEqual([])
    expect(usePhoneChrome.getState().hidden).toBe(false)
  })
})

describe('dwukrotne dotknięcie (D900)', () => {
  it('dwa dotknięcia w ≤ 300 ms i blisko siebie – podwójne; później albo dalej – nowe pierwsze; trzecie zaczyna od nowa', () => {
    const first = { x: 100, y: 20, at: 1000 }
    expect(tapStep(null, first)).toEqual({ last: first, double: false })
    expect(tapStep(first, { x: 104, y: 22, at: 1000 + DOUBLE_TAP_MS })).toEqual({ last: null, double: true })
    const late = { x: 100, y: 20, at: 1001 + DOUBLE_TAP_MS }
    expect(tapStep(first, late)).toEqual({ last: late, double: false })
    const far = { x: 100 + DOUBLE_TAP_SLOP_PX + 1, y: 20, at: 1100 }
    expect(tapStep(first, far)).toEqual({ last: far, double: false })
  })
})

describe('wiersz daty na telefonie (D898, D900)', () => {
  const onToday = vi.fn()
  beforeEach(() => onToday.mockClear())

  function row(): void {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const button = (testId: string, text: string, onClick?: () => void) => createElement('button', { type: 'button', 'data-testid': testId, onClick }, text)
    const toggle = () => createElement('button', { type: 'button', 'data-testid': 'phone-top-hide' }, '⌃')
    act(() =>
      root!.render(
        createElement(
          PhoneSlotsContext.Provider,
          { value: { topToggle: toggle } },
          createElement(PhoneDayRow, { menu: button('day-menu', '⋯'), children: createElement(Fragment, null, button('day-prev', '‹'), button('day-title', 'Środa 3.12.2026', onToday), button('day-next', '›')) })
        )
      )
    )
  }

  /** One press of a pointer: down at (`x`, `y`), up `moved` px further, `at` ms (the events' own time, as WebKit gives it). */
  function press(target: Element, at: number, { x = 60, y = 20, moved = 0, pointerType = 'touch' } = {}): void {
    const fire = (type: string, px: number, t: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: px, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
      Object.defineProperties(e, { pointerId: { value: 2 }, pointerType: { value: pointerType }, isPrimary: { value: true }, timeStamp: { value: t } })
      act(() => void target.dispatchEvent(e))
    }
    fire('pointerdown', x, at)
    if (moved) fire('pointermove', x + moved, at + 30)
    fire('pointerup', x + moved, at + 60)
    if (!moved) act(() => void target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
  }

  it('40 px, bez powiększania dwukrotnym dotknięciem; ‹ data › – odstęp – ikona góry – ⋯', () => {
    row()
    const head = q('day-head')!
    expect(head.className).toContain('h-[40px]')
    expect(head.className).toContain('[touch-action:manipulation]')
    const order = [...head.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid'))
    expect(order).toEqual(['day-prev', 'day-title', 'day-next', 'day-head-gap', 'phone-top-hide', 'day-menu'])
    expect(q('day-head-gap')!.className).toContain('flex-1')
    expect(q('day-head-gap')!.className).toContain('min-w-[24px]')
    expect(PHONE_ROW_BUTTON).toContain('h-[32px] w-[32px]')
  })

  it('dwukrotne dotknięcie pustej części chowa górę i menu, kolejne pokazuje oba; gdy jedno schowane – pokazuje oba', () => {
    row()
    const gap = q('day-head-gap')!
    press(gap, 1000)
    expect(hidden()).toEqual([])
    press(gap, 1200)
    expect(hidden()).toEqual(['top', 'nav'])
    press(gap, 3000)
    press(gap, 3150)
    expect(hidden()).toEqual([])
    act(() => setPanelHidden('nav', true))
    press(gap, 5000)
    press(gap, 5100)
    expect(hidden()).toEqual([])
    // Too slow: two single taps.
    press(gap, 7000)
    press(gap, 7000 + DOUBLE_TAP_MS + 80)
    expect(hidden()).toEqual([])
    // A mouse's double click too (the same pointer events).
    press(gap, 9000, { pointerType: 'mouse' })
    press(gap, 9100, { pointerType: 'mouse' })
    expect(hidden()).toEqual(['top', 'nav'])
  })

  it('dotknięcia daty i strzałek nie są dwukrotnym dotknięciem wiersza; data wraca do dziś raz na dotknięcie (D895)', () => {
    row()
    press(q('day-title')!, 1000)
    press(q('day-title')!, 1100)
    expect(hidden()).toEqual([])
    expect(onToday).toHaveBeenCalledTimes(2)
    // The date, then the gap: no pair.
    press(q('day-title')!, 2000)
    press(q('day-head-gap')!, 2100)
    expect(hidden()).toEqual([])
    press(q('day-next')!, 3000)
    press(q('day-next')!, 3100)
    expect(hidden()).toEqual([])
  })

  it('naciśnięcie, które się przesunęło (palec po wierszu), nie jest dotknięciem', () => {
    row()
    const gap = q('day-head-gap')!
    press(gap, 1000, { moved: 30 })
    press(gap, 1100)
    expect(hidden()).toEqual([])
    press(gap, 1200)
    expect(hidden()).toEqual(['top', 'nav'])
  })

  it('„⋯” dnia na telefonie: bez ramki, 32×32; komputer – jak dotąd', () => {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(DayMenu, { items: [] }))))
    expect(q('day-menu')!.className).toBe(PHONE_ROW_BUTTON)
    act(() => root!.render(createElement(CompactContext.Provider, { value: false }, createElement(DayMenu, { items: [] }))))
    expect(q('day-menu')!.className).toBe('btn h-[26px] px-2')
  })
})
