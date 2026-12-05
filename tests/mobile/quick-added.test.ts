// @vitest-environment jsdom
/**
 * D975 (UX-WSP-2, UX-TEL-5): the phone's quick entry says „Dodano do Skrzynki: X · Cofnij” – the message is a change of the window's stack
 * (`undoToast`), its „Cofnij” is `quickUndo` of the batch the save returned; one „Cofnij” message at a time (D976). Without a batch – the plain
 * message as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QUICK_UNDO_NOTHING, quickAddedToast, undoQuickAdd } from '../../src/mobile/app/quickAdded'
import { resetUndoStack, UNDO_DONE, UNDO_KEPT, useUndoStack } from '@renderer/lib/undoStack'
import { undoToast, UNDO_PHONE_MS, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import type { QuickUndoResult } from '@shared/api'

const shown = () => useUi.getState().toasts
let quickUndo: ReturnType<typeof vi.fn<(batch: string) => Promise<QuickUndoResult>>>
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  document.documentElement.dataset.phone = ''
  resetUndoStack()
  useUi.setState({ toasts: [] })
  quickUndo = vi.fn(async () => ({ ok: true, error: null, undone: 1, kept: 0 }))
  ;(window as unknown as { rd: unknown }).rd = { quickUndo }
})
afterEach(() => {
  delete document.documentElement.dataset.phone
  useUi.setState({ toasts: [] })
  vi.useRealTimers()
})

describe('szybki wpis telefonu – dymek z „Cofnij” (D975)', () => {
  it('z batchem: „Dodano do Skrzynki: X” z „Cofnij”, 20 s, zmiana na stosie; „Cofnij” woła quickUndo z tym batchem', async () => {
    quickAddedToast('Kupić baterie', 'b1')
    expect(shown().map((t) => [t.text, t.action?.label, t.ms])).toEqual([['Dodano do Skrzynki: Kupić baterie', 'Cofnij', UNDO_PHONE_MS]])
    expect(useUndoStack.getState().done).toHaveLength(1)
    // Ctrl+Z / „⋯ → Cofnij ostatnią zmianę” is the same step as the button.
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(quickUndo).toHaveBeenCalledWith('b1')
    expect(quickUndo).toHaveBeenCalledTimes(1)
    // The entry's message is gone; what stands is the stack's own „Cofnięto: …” (Ctrl+Z says it).
    expect(shown().map((t) => t.text)).toEqual(['Cofnięto: Dodano do Skrzynki: Kupić baterie'])
  })

  it('bez batcha (nic do cofnięcia): zwykły dymek 3,5 s, bez przycisku', () => {
    quickAddedToast('Kupić baterie', null)
    expect(shown().map((t) => [t.text, t.action, t.ms])).toEqual([['Dodano do Skrzynki: Kupić baterie', undefined, 3500]])
  })

  it('jeden „Cofnij” naraz: dymek szybkiego wpisu zastępuje stojący, a tamta zmiana zostaje na stosie (D976)', () => {
    undoToast('Usunięto blok', () => undefined)
    quickAddedToast('Kupić baterie', 'b1')
    expect(shown().map((t) => t.text)).toEqual(['Dodano do Skrzynki: Kupić baterie'])
    expect(useUndoStack.getState().done).toHaveLength(2)
  })

  it('odpowiedź quickUndo: zdjęte – UNDO_DONE; zmienione od zapisu – słowa i zejście ze stosu; błąd do ponowienia – UNDO_KEPT; wyjątek – UNDO_KEPT', async () => {
    expect(await undoQuickAdd('b1')).toBe(UNDO_DONE)
    quickUndo.mockResolvedValueOnce({ ok: true, error: null, undone: 0, kept: 1 })
    expect(await undoQuickAdd('b1')).toBeUndefined()
    expect(shown().at(-1)!.text).toContain('zmienion')
    // Nothing went away (the sprawa was taken off already): not „Cofnięto” – it is said, the step leaves the stack.
    quickUndo.mockResolvedValueOnce({ ok: true, error: null, undone: 0, kept: 0 })
    expect(await undoQuickAdd('b1')).toBeUndefined()
    expect(shown().at(-1)!.text).toBe(QUICK_UNDO_NOTHING)
    quickUndo.mockResolvedValueOnce({ ok: false, error: 'Nie cofnięto – spróbuj jeszcze raz.', undone: 0, kept: 0, again: true })
    expect(await undoQuickAdd('b1')).toBe(UNDO_KEPT)
    quickUndo.mockResolvedValueOnce({ ok: false, error: 'Tego zapisu nie da się już cofnąć.', undone: 0, kept: 0 })
    expect(await undoQuickAdd('b1')).toBeUndefined()
    quickUndo.mockRejectedValueOnce(new Error('sieć'))
    expect(await undoQuickAdd('b1')).toBe(UNDO_KEPT)
  })
})
