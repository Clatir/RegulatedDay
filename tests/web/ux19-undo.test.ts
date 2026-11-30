// @vitest-environment jsdom
/**
 * UX19 (D565 P29), N23 (D635–D639): Ctrl+Z in the main window takes back the newest change of the window's stack – a message of the corner or a
 * line of a page (the newest by its time of change). Not in a text field (its own undo), not under a dialog, and nothing when the stack is empty.
 * The stack itself (order, 20, redo) – `undo-stack.test.ts`, `undo-redo.test.ts`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { GroupLine } from '@renderer/components/GroupLine'
import { Toasts } from '@renderer/components/Toasts'
import { onModal } from '@renderer/lib/escape'
import { useUndoKey } from '@renderer/lib/undoKey'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { clearGroupLine, showGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { toast, undoToast, useUi } from '@renderer/store/ui'
import { undoSettled } from '@renderer/store/undo'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:00:00Z'))
  resetUndoStack()
})
afterEach(() => {
  vi.useRealTimers()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  for (const v of ['today', 'template', 'week', 'cases', 'calendar'] as const) clearGroupLine(v)
  for (const t of useUi.getState().toasts) useUi.setState({ toasts: [] })
})

function Probe() {
  useUndoKey()
  return createElement('div', null, createElement(Toasts), createElement(GroupLine, { view: 'week' }), createElement('input', { 'data-testid': 'field' }))
}
async function mount() {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Probe)))
}
const press = (target: EventTarget = window, init: KeyboardEventInit = {}): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { code: 'KeyZ', key: 'z', ctrlKey: true, bubbles: true, cancelable: true, ...init })
  act(() => void target.dispatchEvent(e))
  return e
}
/** The step of the stack the key started, ended. */
const settle = () => act(async () => void (await undoSettled()))

describe('Ctrl+Z = najnowsza zmiana stosu „Cofnij”', () => {
  it('dymek z „Cofnij”: Ctrl+Z uruchamia jego akcję i zamyka dymek', async () => {
    const undo = vi.fn()
    await mount()
    act(() => void undoToast('Usunięto blok', undo))
    const e = press()
    expect(undo).toHaveBeenCalledTimes(1)
    expect(e.defaultPrevented).toBe(true)
    expect(useUi.getState().toasts).toHaveLength(0)
  })

  it('dymek bez akcji i bez „Cofnij” nic nie cofa; klawisz zostaje przeglądarce', async () => {
    await mount()
    act(() => void toast('Zapisano'))
    const e = press()
    expect(e.defaultPrevented).toBe(false)
    expect(useUi.getState().toasts).toHaveLength(1)
  })

  it('dymek z inną akcją niż „Cofnij” nie jest cofnięciem', async () => {
    const run = vi.fn()
    await mount()
    act(() => void toast('Typ dzisiejszego dnia zmienisz w „Dziś”', 'info', 5000, { label: 'Otwórz Dziś', run }))
    press()
    expect(run).not.toHaveBeenCalled()
  })

  it('linia strony: Ctrl+Z cofa ją raz i linia znika', async () => {
    const undo = vi.fn()
    await mount()
    act(() => void showGroupLine('week', { text: 'Zmieniono 3 bloki', undo }))
    press()
    await act(async () => undefined)
    expect(undo).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[data-testid="group-line-week"]')).toBeNull()
  })

  it('dwa „Cofnij”: wygrywa nowszy – linia nowsza od dymku, dymek nowszy od linii', async () => {
    const toastUndo = vi.fn()
    const lineUndo = vi.fn()
    await mount()
    act(() => void undoToast('Usunięto blok', toastUndo))
    vi.setSystemTime(new Date('2026-11-21T10:00:05Z'))
    act(() => void showGroupLine('week', { text: 'Zmieniono 3 bloki', undo: lineUndo }))
    press()
    await settle()
    expect(lineUndo).toHaveBeenCalledTimes(1)
    expect(toastUndo).not.toHaveBeenCalled()
    // The line is gone; the older message is the last one left.
    press()
    await settle()
    expect(toastUndo).toHaveBeenCalledTimes(1)
  })

  it('dymek nowszy od linii wygrywa z linią', async () => {
    const toastUndo = vi.fn()
    const lineUndo = vi.fn()
    await mount()
    act(() => void showGroupLine('week', { text: 'Zmieniono 3 bloki', undo: lineUndo }))
    vi.setSystemTime(new Date('2026-11-21T10:00:05Z'))
    act(() => void undoToast('Usunięto blok', toastUndo))
    press()
    expect(toastUndo).toHaveBeenCalledTimes(1)
    expect(lineUndo).not.toHaveBeenCalled()
  })

  it('czas linii grupowej to czas jej zmiany: przedłużony po nieudanym cofnięciu koniec nie czyni jej nowszą od dymku', async () => {
    const toastUndo = vi.fn()
    const lineUndo = vi.fn()
    await mount()
    act(() => void showGroupLine('week', { text: 'Zmieniono 3 bloki', undo: lineUndo }))
    expect(useGroupLine.getState().lines.week!.at).toBe(Date.parse('2026-11-21T10:00:00Z'))
    vi.setSystemTime(new Date('2026-11-21T10:00:05Z'))
    act(() => void undoToast('Usunięto blok', toastUndo))
    // The undo failed once and the line's end was moved on (`undoGroupLine`): its change is still the older one.
    act(() => useGroupLine.setState((s) => ({ lines: { week: { ...s.lines.week!, until: s.lines.week!.until + 10 * 60_000 } } })))
    press()
    expect(toastUndo).toHaveBeenCalledTimes(1)
    expect(lineUndo).not.toHaveBeenCalled()
  })

  it('w polu tekstowym Ctrl+Z zostaje polu (jego własne cofnięcie), nic nie jest cofane', async () => {
    const undo = vi.fn()
    await mount()
    act(() => void undoToast('Usunięto blok', undo))
    const field = document.querySelector<HTMLElement>('[data-testid="field"]')!
    field.focus()
    const e = press(field)
    expect(undo).not.toHaveBeenCalled()
    expect(e.defaultPrevented).toBe(false)
  })

  it('bez Ctrl, z Shift (ponów) albo z Alt (AltGr) – nic', async () => {
    const undo = vi.fn()
    await mount()
    act(() => void undoToast('Usunięto blok', undo))
    press(window, { ctrlKey: false })
    press(window, { shiftKey: true })
    press(window, { altKey: true })
    expect(undo).not.toHaveBeenCalled()
  })

  it('okno dialogowe otwarte: Ctrl+Z nie cofa spod niego', async () => {
    const undo = vi.fn()
    await mount()
    act(() => void undoToast('Usunięto blok', undo))
    const modal = onModal()
    press()
    modal.off()
    expect(undo).not.toHaveBeenCalled()
  })
})

it('lista skrótów (F1) ma Ctrl+Z i Ctrl+Y', () => {
  const row = SHORTCUTS.find(([k]) => k === 'Ctrl+Z')
  expect(row?.[1]).toContain('Cofnij')
  expect(SHORTCUTS.find(([k]) => k.startsWith('Ctrl+Y'))?.[1]).toContain('ponawia')
})
