// @vitest-environment jsdom
/**
 * D1020, D1022, D1025 (telefon): arkusz „Równolegle z „…”” – wiersz na każdy blok grupy (pełna nazwa, godziny, „z przodu” / „w tle”, „trwa”), wiersz to
 * przycisk ≥ 44 px: dotknięcie – panel bloku, przytrzymanie – menu bloku (bez przeciągania – arkusz zasłania oś); „Na pierwszy plan” tylko przy wierszu, któremu
 * wywołujący go daje; „×”, tło i Esc zamykają.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { ParallelSheet, type ParallelRow } from '@renderer/features/plan/ParallelSheet'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_MS } from '@renderer/lib/usePressGesture'

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void = () => undefined
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  offEsc = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  vi.useRealTimers()
})

const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
/** A finger's pointer event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function touch(target: EventTarget, type: string, pointerId = 1): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 20, clientY: 30, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
  act(() => void target.dispatchEvent(e))
}

type Calls = Record<'open' | 'menu' | 'front', string[]>
function rowsOf(calls: Calls): ParallelRow[] {
  const row = (id: string, name: string, hours: string, state: ParallelRow['state'], running: boolean, front: boolean): ParallelRow => ({
    id,
    name,
    hours,
    state,
    color: '#79AFAB',
    running,
    onOpen: () => calls.open.push(id),
    onMenu: () => calls.menu.push(id),
    ...(front ? { onFront: () => calls.front.push(id) } : {})
  })
  return [row('praca', 'Praca nad raportem kwartalnym dla działu', '09:00–11:00', 'front', false, false), row('pranie', 'Pranie', '09:15–10:45', 'background', true, true), row('inny', 'Inny', '10:00–10:30', null, false, false)]
}
function mount(calls: Calls, onClose = () => undefined, compact = true): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(ParallelSheet, { title: 'Równolegle z „Praca nad raportem kwartalnym dla działu”', rows: rowsOf(calls), onClose }))))
}
const fresh = (): Calls => ({ open: [], menu: [], front: [] })

describe('arkusz bloków równoległych (D1020)', () => {
  it('tytuł, wiersze w podanej kolejności – przyciski ≥ 44 px z pełną nazwą, godzinami, „z przodu” / „w tle” i „trwa”', () => {
    mount(fresh())
    const dialog = q('parallel-sheet')!.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.getAttribute('aria-label')).toBe('Równolegle z „Praca nad raportem kwartalnym dla działu”')
    const rows = [...document.body.querySelectorAll<HTMLElement>('[data-parallel-row]')]
    expect(rows.map((r) => r.dataset.parallelRow)).toEqual(['praca', 'pranie', 'inny'])
    for (const r of rows) {
      expect(r.tagName).toBe('BUTTON')
      expect(r.className).toContain('min-h-[44px]')
    }
    expect(q('parallel-row-praca')!.textContent).toContain('Praca nad raportem kwartalnym dla działu')
    expect(q('parallel-row-praca')!.textContent).toContain('09:00–11:00 · z przodu')
    expect(q('parallel-row-pranie')!.textContent).toContain('09:15–10:45 · w tle · trwa')
    expect(q('parallel-row-inny')!.textContent).not.toMatch(/z przodu|w tle/)
    expect(q('parallel-row-pranie')!.dataset.state).toBe('background')
    expect(q('parallel-row-pranie')!.dataset.running).toBe('true')
  })

  it('dotknięcie wiersza – panel tego bloku (`onOpen`)', () => {
    const calls = fresh()
    mount(calls)
    click(q('parallel-row-pranie')!)
    expect(calls).toEqual({ open: ['pranie'], menu: [], front: [] })
  })

  it('D1022: przytrzymanie wiersza – menu tego bloku; puszczenie nie otwiera panelu (klik po przytrzymaniu połknięty)', () => {
    const calls = fresh()
    mount(calls)
    const row = q('parallel-row-praca')!
    touch(row, 'pointerdown')
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    touch(row, 'pointerup')
    click(row)
    expect(calls).toEqual({ open: [], menu: ['praca'], front: [] })
  })

  it('palec przesunięty przed przytrzymaniem przewija listę – bez menu i bez panelu', () => {
    const calls = fresh()
    mount(calls)
    const row = q('parallel-row-praca')!
    touch(row, 'pointerdown')
    const e = new MouseEvent('pointermove', { bubbles: true, clientX: 20, clientY: 60 })
    Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' } })
    act(() => void window.dispatchEvent(e))
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    touch(row, 'pointerup')
    expect(calls).toEqual({ open: [], menu: [], front: [] })
  })

  it('prawy przycisk (komputer, test) – menu bloku', () => {
    const calls = fresh()
    mount(calls)
    act(() => void q('parallel-row-inny')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })))
    expect(calls.menu).toEqual(['inny'])
  })

  it('D1025: „Na pierwszy plan” tylko przy wierszu z `onFront`; dotknięcie – ta akcja, nie panel', () => {
    const calls = fresh()
    mount(calls)
    expect(q('parallel-front-praca')).toBeNull()
    expect(q('parallel-front-inny')).toBeNull()
    const front = q('parallel-front-pranie')!
    expect(front.tagName).toBe('BUTTON')
    expect(front.textContent).toBe('Na pierwszy plan')
    click(front)
    expect(calls).toEqual({ open: [], menu: [], front: ['pranie'] })
  })

  it('„×”, dotknięcie tła i Esc zamykają arkusz', () => {
    let closed = 0
    mount(fresh(), () => void closed++)
    click(q('sheet-close')!)
    expect(closed).toBe(1)
    click(q('parallel-sheet')!)
    expect(closed).toBe(2)
    // A tap inside the sheet is no tap of the backdrop.
    click(q('parallel-sheet')!.querySelector('[role="dialog"]')!)
    expect(closed).toBe(2)
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(closed).toBe(3)
  })
})
