// @vitest-environment jsdom
// Docelowy katalog: tests/web/ (np. tests/web/tel6-touch-drift.test.ts)
// Uruchomienie: npx vitest run tests/web/tel6-touch-drift.test.ts --reporter=dot
// Na fa5417cc pada test „telefon: dotknięcie z drżeniem 6 px (klik w miejscu końca dotyku) otwiera blok”:
//   AssertionError: expected "vi.fn()" to be called with arguments: [ 'a', { ctrl: false, shift: false } ]
//   Number of calls: 0
// UWAGA (weryfikacja U-2): test zakłada, że klik po dotknięciu ma współrzędne KOŃCA dotyku. Chromium z prawdziwym dotykiem (CDP
// Input.dispatchTouchEvent) daje klik w miejscu POCZĄTKU dotyku (pointerdown 450.5, pointerup 456.5, click 451.0) – tam błędu nie ma.
// WebKit na iOS: klik w miejscu `[UITapGestureRecognizer locationInView:]` z chwili rozpoznania (WKContentViewInteraction `_singleTapIdentified`
// → WebPage::potentialTapAtPosition → commitPotentialTap) – czy to początek, czy koniec dotyku, rozstrzyga tylko iPhone. Test przenieść do
// tests/web dopiero, gdy iPhone potwierdzi klik w miejscu końca dotyku.
/**
 * U-2 (przegląd telefonu): dotknięcie bloku na osi „Dziś” z drżeniem palca 4–8 px. `PressMachine` uznaje je za dotknięcie (`tap`, próg
 * `HOLD_SLOP_PX` 8), ale `onClick` kafelka porównuje miejsce kliku z miejscem `pointerdown` progiem myszy `DRAG_FROM_PX` (4) i klik pomija.
 * Klik ma tu współrzędne końca dotyku (Chromium tak NIE robi – klik w miejscu początku dotyku); czy WebKit na iOS tak robi – do sprawdzenia
 * na iPhonie (WKContentView: `potentialTapAtPosition([tap locationInView:])` przy rozpoznaniu dotknięcia).
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_SLOP_PX } from '@renderer/lib/usePressGesture'
import { DRAG_FROM_PX } from '@renderer/features/plan/gridCreate'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { useUi } from '@renderer/store/ui'

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void = () => undefined
const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  offEsc = installEscape()
  for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function mount(node: ReactNode, compact = true): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
function pointer(target: EventTarget, type: string, x: number, y: number, pointerType: 'touch' | 'mouse', pointerId = 2): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: pointerType } })
  act(() => void target.dispatchEvent(e))
}
const click = (el: Element, init: MouseEventInit = {}) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...init })))
const item: TimelineItem = { id: 'a', startMin: 600, endMin: 660, title: 'A', marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true }
const axis = (onSelect: (id: string, m: { ctrl: boolean; shift: boolean }) => void) =>
  createElement(Timeline, { items: [item], markers: [], selected: null, onSelect, onMove: () => undefined, onResize: () => false, onContext: () => undefined, from: 360, to: 1320 } as Parameters<typeof Timeline>[0])
const tileA = () => q('block-a')!

describe('U-2: dotknięcie z drżeniem palca', () => {
  it('progi: drżenie 4–8 px jest dotknięciem dla gestu, a przeciągnięciem dla kliku', () => {
    expect(DRAG_FROM_PX).toBe(4)
    expect(HOLD_SLOP_PX).toBe(8)
  })

  it('telefon: dotknięcie z drżeniem 6 px (klik w miejscu końca dotyku) otwiera blok', () => {
    const onSelect = vi.fn()
    mount(axis(onSelect))
    pointer(tileA(), 'pointerdown', 50, 100, 'touch')
    pointer(tileA(), 'pointermove', 50, 106, 'touch')
    pointer(tileA(), 'pointerup', 50, 106, 'touch')
    click(tileA(), { clientX: 50, clientY: 106 })
    expect(onSelect).toHaveBeenCalledWith('a', { ctrl: false, shift: false })
  })

  it('telefon: to samo dotknięcie z klikiem w miejscu początku dotyku (jeśli iOS tak daje) otwiera blok', () => {
    const onSelect = vi.fn()
    mount(axis(onSelect))
    pointer(tileA(), 'pointerdown', 50, 100, 'touch')
    pointer(tileA(), 'pointermove', 50, 106, 'touch')
    pointer(tileA(), 'pointerup', 50, 106, 'touch')
    click(tileA(), { clientX: 50, clientY: 100 })
    expect(onSelect).toHaveBeenCalledWith('a', { ctrl: false, shift: false })
  })

  it('komputer (mysz): klik po ruchu 6 px nadal pomijany (przeciągnięcie)', () => {
    const onSelect = vi.fn()
    mount(axis(onSelect), false)
    pointer(tileA(), 'pointerdown', 50, 100, 'mouse', 1)
    pointer(tileA(), 'pointermove', 50, 106, 'mouse', 1)
    pointer(tileA(), 'pointerup', 50, 106, 'mouse', 1)
    click(tileA(), { clientX: 50, clientY: 106 })
    expect(onSelect).not.toHaveBeenCalled()
  })
})
