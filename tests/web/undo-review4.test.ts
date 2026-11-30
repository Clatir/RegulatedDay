// @vitest-environment jsdom
/**
 * N23, review round 4 (T2843–T2849): while a step runs, only the stack's buttons are off (another message's button works); a broken file is
 * never written over (the change leaves the stack with the word), one not readable now keeps the change; an error's „Cofnij” of a change goes
 * when the change is tried again, never registers a new change (also outside a step) and, orphaned, only closes; after the queue's answer
 * nothing makes a saved edit „not saved”. Files in memory.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { Toasts } from '@renderer/components/Toasts'
import { undoKey } from '@renderer/lib/undoKey'
import { resetUndoStack, UNDO_KEPT, useUndoStack } from '@renderer/lib/undoStack'
import { BROKEN_FILE_TEXT, saveAnswer, trySaveEdits, trySaveWith, useData, type SendState } from '@renderer/store/data'
import { closeToast, toast, undoToast, useUi } from '@renderer/store/ui'
import { undoSettled } from '@renderer/store/undo'

const D = '2026-11-24'
const REL = paths.day(D)
let files: Map<string, RawRecord>
/** What the queue answers instead of its plain outcomes (one edit). */
let answer: ((list: EditEntry[]) => unknown[]) | null

function applyEdit(e: EditEntry): void {
  const date = /(\d{4}-\d\d-\d\d)\.json$/.exec(e.rel)![1]!
  if (e.remove) return void files.delete(date)
  let rec = (e.create ? { schema: 1, date } : { ...files.get(date)! }) as unknown
  for (const x of e.edits) rec = setAt(rec, x.path, x.value)
  files.set(date, rec as RawRecord)
}

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(async () => {
  files = new Map([[D, { schema: 1, date: D, dayType: 'zwykly' }]])
  answer = null
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, files.get(d) ?? null])),
    dayData: async (date: string) => ({ date, dayFile: files.get(date) ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (list: EditEntry[]) => {
      list.forEach(applyEdit)
      const a = answer
      answer = null
      return a ? a(list) : list.map(() => ({ status: 'applied' }))
    },
    dataView: async () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
  useData.setState({ view: { today: D, folder: 'A', problems: [] } as unknown as DataView })
  window.addEventListener('keydown', undoKey)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Toasts)))
})
afterEach(async () => {
  window.removeEventListener('keydown', undoKey)
  await undoSettled()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState({ view: null })
})

const day = (): RawRecord => files.get(D)!
async function press(init: KeyboardEventInit): Promise<void> {
  act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, bubbles: true, cancelable: true, ...init })))
  await act(async () => {
    await undoSettled()
  })
}
const undo = () => press({ code: 'KeyZ', key: 'z' })
const redo = () => press({ code: 'KeyY', key: 'y' })
const said = () => useUi.getState().toasts.map((t) => t.text)
const buttonOf = (text: string) => [...document.querySelectorAll('[role="status"], [role="alert"]')].find((el) => el.textContent?.includes(text))?.querySelector<HTMLButtonElement>('[data-testid="toast-action"]')
/** A change of the day written and offered with „Cofnij” (its entry sent back at once). */
function change(fields: Record<string, unknown>, text: string): void {
  const before = day()
  applyEdit(recordEdit(REL, before, { ...before, ...fields })!)
  act(() => void undoToast(text, () => trySaveEdits([recordEdit(REL, day(), before)]), { redo: true }))
}
const expire = () => act(() => useUi.getState().toasts.forEach((t) => closeToast(t.id)))

describe('N23 – przegląd, runda 4', () => {
  it('w trakcie kroku działa przycisk innego dymku („Otwórz Dziś”); przycisk stosu – nie', async () => {
    let open!: () => void
    const gate = new Promise<void>((r) => (open = r))
    const before = day()
    applyEdit(recordEdit(REL, before, { ...before, dayType: 'wolne' })!)
    act(() => void undoToast('Typ dnia: Wolne', () => gate.then(() => trySaveEdits([recordEdit(REL, day(), before)]))))
    expire()
    const other = vi.fn()
    act(() => void toast('Typ dzisiejszego dnia zmienisz w „Dziś”', 'info', 5000, { label: 'Otwórz Dziś', run: other }))
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, code: 'KeyZ', key: 'z', bubbles: true, cancelable: true })))
    expect(useUndoStack.getState().done).toHaveLength(0)
    await act(async () => void buttonOf('Otwórz')!.click())
    expect(other).toHaveBeenCalledTimes(1)
    open()
    await act(async () => {
      await undoSettled()
    })
  })

  it('plik uszkodzony: ponowienie nic nie pisze, mówi to i zmiana schodzi; nieczytelny teraz: zmiana zostaje', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    await undo()
    useData.setState({ view: { today: D, folder: 'A', problems: [`${REL}: nie można odczytać: EBUSY`] } as unknown as DataView })
    await redo()
    expect(day().dayType).toBe('zwykly')
    expect(useUndoStack.getState().undone).toHaveLength(1)
    useData.setState({ view: { today: D, folder: 'A', problems: [`${REL}: uszkodzony: zły JSON`] } as unknown as DataView })
    await redo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toContain(BROKEN_FILE_TEXT)
    expect(useUndoStack.getState().undone).toHaveLength(0)
  })

  it('dymek błędu z „Cofnij” znika przy następnej próbie tej zmiany; osierocony – klik tylko go zamyka; poza krokiem nie rejestruje zmiany', async () => {
    const retry = vi.fn()
    let tries = 0
    act(
      () =>
        void undoToast('Usunięto kalendarz „Praca”', () => {
          tries++
          toast(`Nie da się teraz cofnąć usunięcia (${tries}) – spróbuj za chwilę.`, 'error', 10_000, { label: 'Cofnij', run: retry })
          return UNDO_KEPT
        })
    )
    expire()
    await undo()
    await undo()
    expect(useUi.getState().toasts.filter((t) => t.kind === 'error').map((t) => t.text)).toEqual(['Nie da się teraz cofnąć usunięcia (2) – spróbuj za chwilę.'])
    act(() => resetUndoStack())
    await act(async () => void buttonOf('(2)')!.click())
    expect(retry).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.filter((t) => t.kind === 'error')).toHaveLength(0)
    act(() => void toast('Nie da się teraz cofnąć usunięcia – spróbuj za chwilę.', 'error', 10_000, { label: 'Cofnij', run: retry }))
    expect(useUndoStack.getState().done).toHaveLength(0)
  })

  it('po odpowiedzi kolejki błąd odczytu po niej (komunikat zapisu) nie robi z zapisanej edycji „nie zapisano”', async () => {
    answer = (list) =>
      list.map(() => ({
        status: 'applied',
        get routineCostKept(): boolean {
          throw new Error('odczyt po zapisie')
        }
      }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const out = await trySaveEdits([recordEdit(REL, day(), { ...day(), dayType: 'wolne' })])
    warn.mockRestore()
    expect(out?.map((o) => o.status)).toEqual(['applied'])
    expect(said().some((t) => t.startsWith('Nie zapisano'))).toBe(false)
  })

  it('odpowiedź kolejki niepełna (bez wyniku każdego wpisu): null, wynik nieznany („asked”, T670); krok stosu schodzi bez „Cofnięto”', async () => {
    answer = (list) => list.slice(1).map(() => ({ status: 'applied' }))
    const state: SendState = { afterSend: false }
    const out = await trySaveWith(() => [recordEdit(REL, day(), { ...day(), wakeMin: 480 })], state)
    expect(out).toBeNull()
    expect(saveAnswer(out, state)).toBe('asked')
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    answer = (list) => list.slice(1).map(() => ({ status: 'applied' }))
    await undo()
    expect(said().some((t) => t.startsWith('Cofnięto'))).toBe(false)
    expect(useUndoStack.getState()).toMatchObject({ done: [], undone: [] })
  })
})
