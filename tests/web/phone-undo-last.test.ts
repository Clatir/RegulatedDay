// @vitest-environment jsdom
/**
 * D862 / P-29 (FX-13, T4600): on the phone the „⋯” of the day has „Cofnij ostatnią zmianę” (the stack's newest change – what Ctrl+Z does),
 * and a „Cofnij” message stands 20 s there (10 s at a computer, which the menu does not get).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompactContext } from '@renderer/components/compact'
import { DayMenu, UNDO_LAST_LABEL } from '@renderer/features/today/DayMenu'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { UNDO_MS, UNDO_PHONE_MS, undoToast, useUi } from '@renderer/store/ui'
import { undoSettled } from '@renderer/store/undo'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  resetUndoStack()
})
afterEach(() => {
  vi.useRealTimers()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  delete document.documentElement.dataset.phone
  useUi.setState({ toasts: [] })
})

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
async function mount(compact: boolean) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(DayMenu, { items: [{ label: 'Skopiuj ten dzień do…', onPick: () => {}, testId: 'day-copy' }] }))))
}
const openMenu = () => act(async () => void q('day-menu')!.click())

describe('„Cofnij ostatnią zmianę” w „⋯” (telefon)', () => {
  it('telefon: pierwsza pozycja menu; z pustym stosem wyłączona', async () => {
    await mount(true)
    await openMenu()
    const item = q('day-undo-last')!
    expect(item.textContent).toContain(UNDO_LAST_LABEL)
    expect(item.hasAttribute('disabled') || item.getAttribute('aria-disabled') === 'true').toBe(true)
  })

  it('telefon: wywołuje cofnięcie ostatniej zmiany stosu (po zniknięciu dymku)', async () => {
    await mount(true)
    const undo = vi.fn()
    act(() => void undoToast('Usunięto blok', undo))
    await act(async () => void vi.advanceTimersByTime(UNDO_PHONE_MS + 100))
    expect(useUi.getState().toasts).toHaveLength(0)
    await openMenu()
    await act(async () => void q('day-undo-last')!.click())
    await act(async () => void (await undoSettled()))
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('komputer: menu bez tej pozycji', async () => {
    await mount(false)
    await openMenu()
    expect(q('day-copy')).not.toBeNull()
    expect(q('day-undo-last')).toBeNull()
  })

  it('dymek „Cofnij” na telefonie stoi 20 s, na komputerze 10 s', async () => {
    document.documentElement.dataset.phone = ''
    act(() => void undoToast('Usunięto blok', () => {}))
    await act(async () => void vi.advanceTimersByTime(UNDO_MS + 100))
    expect(useUi.getState().toasts).toHaveLength(1)
    await act(async () => void vi.advanceTimersByTime(UNDO_PHONE_MS - UNDO_MS))
    expect(useUi.getState().toasts).toHaveLength(0)
    delete document.documentElement.dataset.phone
    act(() => void undoToast('Usunięto inny blok', () => {}))
    await act(async () => void vi.advanceTimersByTime(UNDO_MS + 100))
    expect(useUi.getState().toasts).toHaveLength(0)
  })
})
