// @vitest-environment jsdom
/**
 * D976 (UX-TEL-6): one „Cofnij” message at a time – a new one takes the place of the one standing (computer and phone), the earlier change
 * stays on the window's stack (Ctrl+Z); on the phone it takes the place of an ordinary message without a button too, a red error that waits
 * for „×” stays; a finger dragging the message aside closes it (`pointer*`, no capture – a tap on „Cofnij” is still a click).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toasts } from '@renderer/components/Toasts'
import { SWIPE_PX } from '@renderer/components/PanelHandle'
import { resetUndoStack, useUndoStack } from '@renderer/lib/undoStack'
import { SAME_ACTION_MS, toast, undoToast, UNDO_PHONE_MS, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'

const shown = () => useUi.getState().toasts
let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  resetUndoStack()
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  delete document.documentElement.dataset.phone
  useUi.setState({ toasts: [] })
  vi.useRealTimers()
})
const phone = () => void (document.documentElement.dataset.phone = '')

describe('jeden dymek „Cofnij” naraz (D976) – komputer', () => {
  it('nowy „Cofnij” zastępuje stojący; wcześniejsza zmiana zostaje na stosie i Ctrl+Z cofa obie po kolei', async () => {
    const first = vi.fn()
    const second = vi.fn()
    undoToast('Usunięto blok A', first)
    undoToast('Przeniesiono „B” na 09:15', second)
    expect(shown().map((t) => t.text)).toEqual(['Przeniesiono „B” na 09:15'])
    expect(useUndoStack.getState().done).toHaveLength(2)
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(first).toHaveBeenCalledTimes(1)
  })

  it('zastąpiony dymek traci zegar – nie zamknie nowego i nie zostawia czasomierza', () => {
    undoToast('Usunięto blok A', () => undefined)
    vi.advanceTimersByTime(9000)
    undoToast('Usunięto blok B', () => undefined)
    vi.advanceTimersByTime(2000)
    expect(shown().map((t) => t.text)).toEqual(['Usunięto blok B'])
    vi.advanceTimersByTime(8100)
    expect(shown()).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('zwykły dymek bez przycisku i czerwony błąd stoją obok „Cofnij” (na komputerze nic z nich nie znika)', () => {
    toast('Zapisano', 'info')
    toast('Nie zapisano pliku', 'error')
    undoToast('Usunięto blok A', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Zapisano', 'Nie zapisano pliku', 'Usunięto blok A'])
    vi.advanceTimersByTime(SAME_ACTION_MS)
    toast('Zapisano inne', 'info')
    expect(shown().map((t) => t.text)).toEqual(['Zapisano', 'Nie zapisano pliku', 'Usunięto blok A', 'Zapisano inne'])
  })

  it('czerwony błąd z „Cofnij” (ponowienie kroku) nie jest zmianą – nowy „Cofnij” go nie zabiera', () => {
    toast('Nie cofnięto – spróbuj za chwilę', 'error', 8000, { label: 'Cofnij', run: () => undefined })
    undoToast('Usunięto blok A', () => undefined)
    expect(shown()).toHaveLength(2)
  })
})

describe('jeden dymek „Cofnij” naraz (D976) – telefon', () => {
  it('nowy „Cofnij” zastępuje też zwykły dymek bez przycisku; czerwony błąd, który czeka na „×”, zostaje', () => {
    phone()
    toast('Zapisano', 'info')
    toast('Nie zapisano pliku', 'error')
    vi.advanceTimersByTime(SAME_ACTION_MS)
    undoToast('Usunięto blok A', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Nie zapisano pliku', 'Usunięto blok A'])
    expect(shown()[1]!.ms).toBe(UNDO_PHONE_MS)
  })

  it('ostrzeżenie tej samej czynności (młodsze niż chwila) zostaje obok „Cofnij” (D701), starsze znika', () => {
    phone()
    toast('Dodano blok, ale nakłada się na „B”', 'info')
    undoToast('Dodano blok „A” · Cofnij', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Dodano blok, ale nakłada się na „B”', 'Dodano blok „A” · Cofnij'])
    // The next action, later: both of the first one go when a new „Cofnij” comes.
    vi.advanceTimersByTime(SAME_ACTION_MS)
    undoToast('Usunięto blok C', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Usunięto blok C'])
  })

  it('identyczne ostrzeżenie pokazane ponownie (drugi blok na ten sam stały) jest młode – „Cofnij” tej czynności go nie zdejmuje', () => {
    phone()
    toast('Dodano blok, ale nakłada się na „B”', 'info')
    vi.advanceTimersByTime(3000)
    toast('Dodano blok, ale nakłada się na „B”', 'info')
    expect(shown()).toHaveLength(1)
    undoToast('Dodano blok „A” · Cofnij', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Dodano blok, ale nakłada się na „B”', 'Dodano blok „A” · Cofnij'])
  })

  it('identyczne ostrzeżenie pokazane ponownie zastępuje też starsze zwykłe dymki (jeden dymek naraz), komputer – nie', () => {
    phone()
    toast('Stary', 'info')
    vi.advanceTimersByTime(500)
    toast('Ostrzeżenie', 'info')
    vi.advanceTimersByTime(2500)
    toast('Ostrzeżenie', 'info')
    expect(shown().map((t) => t.text)).toEqual(['Ostrzeżenie'])
    expect(vi.getTimerCount()).toBe(1)
    delete document.documentElement.dataset.phone
    toast('Inny', 'info')
    vi.advanceTimersByTime(2500)
    toast('Ostrzeżenie', 'info')
    expect(shown().map((t) => t.text)).toEqual(['Ostrzeżenie', 'Inny'])
  })

  it('zwykły dymek zastępuje stojący zwykły bez przycisku (jeden dymek naraz); „Cofnij” i czerwony błąd zostają', () => {
    phone()
    toast('Przeniesiono', 'info')
    toast('Nie zapisano pliku', 'error')
    undoToast('Usunięto blok A', () => undefined)
    vi.advanceTimersByTime(SAME_ACTION_MS)
    toast('Zapisano ustawienia', 'success')
    expect(shown().map((t) => t.text)).toEqual(['Nie zapisano pliku', 'Usunięto blok A', 'Zapisano ustawienia'])
    toast('Nowe ustawienia', 'info')
    // The same action (younger than the moment): they stand together.
    expect(shown().map((t) => t.text)).toEqual(['Nie zapisano pliku', 'Usunięto blok A', 'Zapisano ustawienia', 'Nowe ustawienia'])
    vi.advanceTimersByTime(SAME_ACTION_MS)
    toast('Zapisano inne', 'info')
    expect(shown().map((t) => t.text)).toEqual(['Nie zapisano pliku', 'Usunięto blok A', 'Zapisano inne'])
  })

  it('czerwony błąd, który czeka na „×”, nie zabiera niczego', () => {
    phone()
    toast('Zapisano', 'info')
    vi.advanceTimersByTime(SAME_ACTION_MS)
    toast('Nie zapisano pliku', 'error')
    expect(shown().map((t) => t.text)).toEqual(['Zapisano', 'Nie zapisano pliku'])
  })

  it('dwa usunięcia pod rząd – jeden dymek, obie zmiany na stosie', () => {
    phone()
    undoToast('Usunięto blok A', () => undefined)
    vi.advanceTimersByTime(300)
    undoToast('Usunięto blok B', () => undefined)
    expect(shown().map((t) => t.text)).toEqual(['Usunięto blok B'])
    expect(useUndoStack.getState().done).toHaveLength(2)
  })

  it('zwykły dymek po „Cofnij” nie zabiera przycisku zmiany', () => {
    phone()
    undoToast('Usunięto blok A', () => undefined)
    toast('Zapisano', 'info')
    expect(shown().map((t) => t.text)).toEqual(['Usunięto blok A', 'Zapisano'])
  })
})

describe('przesunięcie dymka w bok zamyka go (telefon)', () => {
  /** A finger's pointer event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
  const finger = (target: Element, type: string, x: number, y: number) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
    Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' }, isPrimary: { value: true } })
    act(() => void target.dispatchEvent(e))
  }
  const row = () => document.querySelector<HTMLElement>('[data-toast] [role="status"]')!
  async function mount() {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Toasts)))
  }

  it('w bok o próg – zamknięty; stos zostaje; krótki ruch i ruch w pionie – nie', async () => {
    phone()
    await mount()
    act(() => void undoToast('Usunięto blok A', () => undefined))
    finger(row(), 'pointerdown', 100, 100)
    finger(row(), 'pointermove', 100 + SWIPE_PX - 4, 100)
    expect(shown()).toHaveLength(1)
    finger(row(), 'pointerup', 100 + SWIPE_PX - 4, 100)
    finger(row(), 'pointerdown', 100, 100)
    finger(row(), 'pointermove', 100, 100 + SWIPE_PX + 40)
    expect(shown()).toHaveLength(1)
    finger(row(), 'pointerup', 100, 140)
    finger(row(), 'pointerdown', 100, 100)
    finger(row(), 'pointermove', 100 - SWIPE_PX - 2, 102)
    expect(shown()).toHaveLength(0)
    expect(useUndoStack.getState().done).toHaveLength(1)
  })

  it('klik w „Cofnij” po zwykłym dotknięciu działa (nic nie blokuje kliknięcia)', async () => {
    phone()
    await mount()
    const undo = vi.fn()
    act(() => void undoToast('Usunięto blok A', undo))
    const button = document.querySelector<HTMLElement>('[data-testid="toast-action"]')!
    finger(button, 'pointerdown', 100, 100)
    finger(button, 'pointerup', 100, 100)
    await act(async () => void button.click())
    await undoSettled()
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('komputer: przesunięcie myszą nie zamyka dymku', async () => {
    await mount()
    act(() => void undoToast('Usunięto blok A', () => undefined))
    finger(row(), 'pointerdown', 100, 100)
    finger(row(), 'pointermove', 300, 100)
    expect(shown()).toHaveLength(1)
  })
})
