// @vitest-environment jsdom
/**
 * N23, review round 2 (T2825–T2833): the buttons of the stack are off while a step runs; another data folder opened during a step – the step
 * writes nothing more on the stack and the lines of the folder before go; the log's events that count are those of the timer's facts (a
 * boundary approved since blocks a redo, a glass of water does not); a log not readable after a step – the change stays and waits for it;
 * a message of an error with „Cofnij” goes when its button starts the step; „Skopiuj tydzień do…” (N16) is on the stack with Ctrl+Y; a
 * record the view cannot read is never „no file”. Files and logs in memory.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { Toasts } from '@renderer/components/Toasts'
import { tell, type DaysDone } from '@renderer/features/templates/applyDays'
import { undoKey } from '@renderer/lib/undoKey'
import { resetUndoStack, UNDO_KEPT, useUndoStack } from '@renderer/lib/undoStack'
import { recordsNow, trySaveEdits, useData } from '@renderer/store/data'
import { clearGroupLine, showGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { closeToast, toast, undoToast, useUi } from '@renderer/store/ui'
import { REDO_CHANGED_TEXT, runUndo, undoSettled } from '@renderer/store/undo'

const D = '2026-11-24'
const D2 = '2026-11-25'
let files: Map<string, RawRecord>
let logs: Map<string, unknown[]>
let logsFail: boolean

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
beforeEach(() => {
  files = new Map([
    [D, { schema: 1, date: D, dayType: 'zwykly', wakeMin: 420 }],
    [D2, { schema: 1, date: D2, dayType: 'zwykly' }]
  ])
  logs = new Map()
  logsFail = false
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, files.get(d) ?? null])),
    dayData: async (date: string) => {
      if (logsFail) throw new Error('log')
      return { date, dayFile: files.get(date) ?? null, nextFile: null, prevFile: null, events: logs.get(date) ?? [], complete: true, unknown: false, away: false }
    },
    edit: async (list: EditEntry[]) => {
      list.forEach(applyEdit)
      return list.map(() => ({ status: 'applied' }))
    },
    dataView: async () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
  useData.setState({ view: { today: D, folder: 'A', problems: [] } as unknown as DataView })
  window.addEventListener('keydown', undoKey)
})
afterEach(async () => {
  window.removeEventListener('keydown', undoKey)
  await undoSettled()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  for (const t of useUi.getState().toasts) closeToast(t.id)
  clearGroupLine('week')
  useData.setState({ view: null })
})

const day = (d = D): RawRecord => files.get(d)!
const edit = (d: string, fields: Record<string, unknown>): EditEntry => recordEdit(paths.day(d), day(d), { ...day(d), ...fields })!
/** A change written and offered with „Cofnij” (`undo` – its own; else the entry sent back at once). */
function change(fields: Record<string, unknown>, text: string, undo?: () => unknown): void {
  const before = day()
  applyEdit(edit(D, fields))
  undoToast(text, undo ?? (() => trySaveEdits([recordEdit(paths.day(D), day(), before)])), { redo: true })
}
const expire = () => {
  for (const t of useUi.getState().toasts) closeToast(t.id)
}
async function press(init: KeyboardEventInit): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { ctrlKey: true, bubbles: true, cancelable: true, ...init })
  act(() => void window.dispatchEvent(e))
  await act(async () => {
    await undoSettled()
  })
  return e
}
const undo = () => press({ code: 'KeyZ', key: 'z' })
const redo = () => press({ code: 'KeyY', key: 'y' })
const said = () => useUi.getState().toasts.map((t) => (t.action ? `${t.text} · ${t.action.label}` : t.text))
const gate = () => {
  let open!: () => void
  const p = new Promise<void>((r) => (open = r))
  return { p, open }
}
async function mountToasts(): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Toasts)))
}
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-testid="toast-action"]')]

describe('N23 – przegląd, runda 2', () => {
  it('blokada: w trakcie kroku przyciski „Cofnij” stosu są wyłączone, po nim – znowu czynne (D976: jeden dymek „Cofnij” naraz – przycisk „Ponów” po cofnięciu)', async () => {
    await mountToasts()
    const g = gate()
    // A's undo is held; B's toast takes the place of A's (D976) – A stays on the stack.
    act(() =>
      change({ wakeMin: 480 }, 'Pobudka 8:00', () => {
        const saved = trySaveEdits([recordEdit(paths.day(D), day(), { ...day(), wakeMin: 420 })])
        return g.p.then(() => saved)
      })
    )
    act(() => change({ dayType: 'wolne' }, 'Typ dnia: Wolne'))
    expect(buttons()).toHaveLength(1)
    await undo()
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne · Ponów'])
    // The step of A runs (held): the button of the message of the stack is off meanwhile.
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, code: 'KeyZ', key: 'z', bubbles: true, cancelable: true })))
    expect(buttons()).toHaveLength(1)
    expect(buttons()[0]!.disabled).toBe(true)
    g.open()
    await act(async () => {
      await undoSettled()
    })
    expect(buttons()[0]!.disabled).toBe(false)
  })

  it('inny folder w trakcie kroku: krok nic więcej nie kładzie na stos, linie poprzedniego folderu znikają, ich „Cofnij” nic nie robi', async () => {
    const g = gate()
    const lineUndo = vi.fn()
    showGroupLine('week', { text: 'Zmieniono 2 bloki', undo: lineUndo })
    const lineId = useGroupLine.getState().lines.week!.undoId!
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne', () => {
      const saved = trySaveEdits([recordEdit(paths.day(D), day(), { ...day(), dayType: 'zwykly' })])
      return g.p.then(() => saved)
    })
    expire()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, code: 'KeyZ', key: 'z', bubbles: true, cancelable: true })))
    act(() => useData.setState({ view: { today: D, folder: 'B', problems: [] } as unknown as DataView }))
    expect(useGroupLine.getState().lines.week).toBeUndefined()
    g.open()
    await act(async () => {
      await undoSettled()
    })
    expect(said().some((t) => t.endsWith('· Ponów'))).toBe(false)
    expect(useUndoStack.getState()).toMatchObject({ done: [], undone: [] })
    expect(runUndo(lineId)).toBe(true)
    expect(lineUndo).not.toHaveBeenCalled()
  })

  it('log: liczą się zdarzenia faktów timera – zatwierdzona granica blokuje ponowienie, szklanka wody nie', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    await undo()
    logs.set(D, [{ k: 'water.drink', day: D }])
    await redo()
    expect(day().dayType).toBe('wolne')
    await undo()
    logs.set(D, [...logs.get(D)!, { k: 'boundary.approve', day: D }])
    await redo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toContain(REDO_CHANGED_TEXT)
  })

  it('log nieczytelny po cofnięciu: cofnięte, dymek „Cofnięto” bez „Ponów”, zmiana nie trafia do ponawiania (T2835)', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    logsFail = true
    await undo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne'])
    logsFail = false
    expect((await redo()).defaultPrevented).toBe(false)
    expect(day().dayType).toBe('zwykly')
  })

  it('dymek błędu z „Cofnij” w trakcie kroku należy do tej zmiany i znika, gdy jego przycisk zaczyna krok', async () => {
    await mountToasts()
    const retry = vi.fn()
    const place = vi.fn(() => {
      toast('Nie da się teraz cofnąć usunięcia – ustawień nie można odczytać. Spróbuj za chwilę.', 'error', 10_000, { label: 'Cofnij', run: retry })
      return UNDO_KEPT
    })
    act(() => void undoToast('Usunięto kalendarz „Praca”', place))
    expire()
    await undo()
    const error = useUi.getState().toasts.find((t) => t.kind === 'error')!
    expect(error.undoId).toBe(useUndoStack.getState().done[0]!.id)
    await act(async () => void buttons()[0]!.click())
    await act(async () => {
      await undoSettled()
    })
    expect(place).toHaveBeenCalledTimes(2)
    expect(retry).not.toHaveBeenCalled()
    expect(useUi.getState().toasts.filter((t) => t.id === error.id)).toHaveLength(0)
  })

  it('„Skopiuj tydzień do…” (N16): linia na stosie – Ctrl+Z przywraca dni, Ctrl+Y kopiuje je znowu', async () => {
    const before = { [D]: day(D), [D2]: day(D2) }
    const edits = [D, D2].map((d) => {
      const entry = edit(d, { dayType: 'wolne' })
      applyEdit(entry)
      return { date: d, entry, made: null }
    })
    tell({ edits, days: 2, notSaved: [], waiting: 0, refused: 0 } as unknown as DaysDone, () => 'Skopiowano tydzień: 2 dni', () => '', undefined, 'week')
    clearGroupLine('week')
    await undo()
    expect(day(D)).toEqual(before[D])
    expect(day(D2)).toEqual(before[D2])
    await redo()
    expect(day(D).dayType).toBe('wolne')
    expect(day(D2).dayType).toBe('wolne')
  })

  it('rekord, którego widok nie może odczytać (rd.json z problemem), nie jest „brakiem pliku”', async () => {
    useData.setState({ view: { today: D, folder: 'A', rd: null, problems: ['rd.json: nie można odczytać'], templates: [] } as unknown as DataView })
    const now = await recordsNow(['rd.json'])
    expect(now.has('rd.json')).toBe(false)
  })
})
