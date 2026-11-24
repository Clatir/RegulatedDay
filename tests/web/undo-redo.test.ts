// @vitest-environment jsdom
/**
 * N23 (D635–D639): Ctrl+Z takes back the changes of this window's session one after another – also after their message or line is gone – and
 * Ctrl+Y / Ctrl+Shift+Z do them again: three changes of a day taken back and two done again leave the day's file as it was after the second;
 * a file changed meanwhile – nothing written, the message says so and the change leaves the stack; a new change ends what could be done again;
 * at most 20 changes; not in a text field. The day's files are in memory (the queue applies each edit at once).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditEntry, RawRecord } from '@shared/api'
import { recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { Toasts } from '@renderer/components/Toasts'
import { PLAN_CHANGED_TEXT, undoEditToast } from '@renderer/features/today/dayActions'
import { onModal } from '@renderer/lib/escape'
import { undoKey } from '@renderer/lib/undoKey'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { trySaveWith } from '@renderer/store/data'
import { clearGroupLine, showGroupLine } from '@renderer/store/groupLine'
import { closeToast, undoToast, useUi } from '@renderer/store/ui'
import { REDO_CHANGED_TEXT, undoSettled } from '@renderer/store/undo'

const D = '2026-11-24'
const REL = paths.day(D)
let files: Map<string, RawRecord>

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
  files = new Map([[D, { schema: 1, date: D, dayType: 'zwykly', wakeMin: 420 }]])
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, files.get(d) ?? null])),
    edit: async (list: EditEntry[]) => {
      list.forEach(applyEdit)
      return list.map(() => ({ status: 'applied' }))
    },
    dataView: async () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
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
})

const day = (): RawRecord => files.get(D)!
/** A change of the day written, with its message „<text> · Cofnij” (the very helper of „Równolegle z …”, „Zamieniono …”). */
function change(fields: Record<string, unknown>, text: string): RawRecord {
  const before = day()
  const after = { ...before, ...fields }
  const entry = recordEdit(REL, before, after)!
  applyEdit(entry)
  undoEditToast(D, entry, null, text)
  return after
}
/** The messages of the corner gone – their time is over. */
const expire = () => {
  for (const t of useUi.getState().toasts) closeToast(t.id)
}
async function press(init: KeyboardEventInit, target: EventTarget = window): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { ctrlKey: true, bubbles: true, cancelable: true, ...init })
  act(() => void target.dispatchEvent(e))
  await act(async () => {
    await undoSettled()
  })
  return e
}
const undo = (target?: EventTarget) => press({ code: 'KeyZ', key: 'z' }, target)
const redo = (target?: EventTarget) => press({ code: 'KeyY', key: 'y' }, target)
const shiftRedo = () => press({ code: 'KeyZ', key: 'Z', shiftKey: true })
const said = () => useUi.getState().toasts.map((t) => (t.action ? `${t.text} · ${t.action.label}` : t.text))

describe('Ctrl+Z i Ctrl+Y – stos zmian okna', () => {
  it('trzy zmiany cofnięte po kolei (dymki już zniknęły), dwie ponowione – plik dnia jak po drugiej', async () => {
    const s0 = day()
    const s1 = change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    const s2 = change({ wakeMin: 480 }, 'Pobudka 8:00')
    change({ dayType: 'regeneracyjny' }, 'Typ dnia: Regeneracyjny')
    expire()
    expect((await undo()).defaultPrevented).toBe(true)
    expect(day()).toEqual(s2)
    expect(said()).toEqual(['Cofnięto: Typ dnia: Regeneracyjny · Ponów'])
    await undo()
    expect(day()).toEqual(s1)
    await undo()
    expect(day()).toEqual(s0)
    // One message of the stack at a time: the last „Ponów” stands (the others are Ctrl+Y away).
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne · Ponów'])
    expect((await redo()).defaultPrevented).toBe(true)
    expect(day()).toEqual(s1)
    expect(said()).toEqual(['Ponowiono: Typ dnia: Wolne · Cofnij'])
    await shiftRedo()
    expect(day()).toEqual(s2)
    // The change done again is on the stack again: Ctrl+Z takes it back over the file the same way.
    await undo()
    expect(day()).toEqual(s1)
  })

  it('konflikt przy ponowieniu: plik zmieniony po cofnięciu – nic nie zapisane, komunikat, zmiana schodzi ze stosu', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    await undo()
    files.set(D, { ...day(), dayType: 'regeneracyjny' })
    const changed = day()
    await redo()
    expect(day()).toEqual(changed)
    expect(said()).toContain(REDO_CHANGED_TEXT)
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('konflikt przy cofnięciu: komunikat jak dziś („Plan zmienił się…”), bez „Cofnięto”, zmiana schodzi ze stosu', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    files.set(D, { ...day(), dayType: 'regeneracyjny' })
    await undo()
    expect(day().dayType).toBe('regeneracyjny')
    expect(said()).toEqual([PLAN_CHANGED_TEXT])
    expect((await undo()).defaultPrevented).toBe(false)
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('nowa zmiana czyści ponawianie; Ctrl+Z bierze wtedy ją', async () => {
    const s0 = day()
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    await undo()
    const s2 = change({ wakeMin: 480 }, 'Pobudka 8:00')
    expect((await redo()).defaultPrevented).toBe(false)
    expect(day()).toEqual(s2)
    await undo()
    expect(day()).toEqual(s0)
  })

  it('w polu tekstowym i pod oknem Ctrl+Z i Ctrl+Y zostają polu / nic nie robią', async () => {
    const s1 = change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    expect((await undo(field)).defaultPrevented).toBe(false)
    expect((await redo(field)).defaultPrevented).toBe(false)
    const modal = onModal()
    expect((await undo()).defaultPrevented).toBe(false)
    modal.off()
    expect(day()).toEqual(s1)
  })

  it('linia grupy po swoim czasie: Ctrl+Z dalej ją cofa (jej cofnięcie, jej komunikat)', async () => {
    const lineUndo = vi.fn(async () => '1 blok zmieniony od tego czasu – został')
    showGroupLine('week', { text: 'Zmieniono 3 bloki · najniższa energia 52 → 44', undo: lineUndo })
    clearGroupLine('week')
    await undo()
    expect(lineUndo).toHaveBeenCalledTimes(1)
    expect(said()).toContain('1 blok zmieniony od tego czasu – został')
  })

  it('najwyżej 20 zmian: 21. – najstarsza – odpadła', async () => {
    const undos = Array.from({ length: 21 }, () => vi.fn())
    undos.forEach((fn, i) => undoToast(`Zmiana ${i + 1}`, fn))
    expire()
    for (let i = 0; i < 20; i++) expect((await undo()).defaultPrevented).toBe(true)
    expect((await undo()).defaultPrevented).toBe(false)
    expect(undos[0]).not.toHaveBeenCalled()
    expect(undos.slice(1).every((fn) => fn.mock.calls.length === 1)).toBe(true)
  })

  it('miejsce, które nie umie ponowić: dymek „Cofnięto: …” bez „Ponów”, Ctrl+Y nic', async () => {
    const before = day()
    const entry = recordEdit(REL, before, { ...before, dayType: 'wolne' })!
    applyEdit(entry)
    undoToast('Typ dnia: Wolne', () => trySaveWith(() => [recordEdit(REL, day(), before)]))
    expire()
    await undo()
    expect(day()).toEqual(before)
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne'])
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('klik „Cofnij” w dymku to ten sam krok: bez dymku „Cofnięto”, a Ctrl+Y go ponawia', async () => {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Toasts)))
    const s0 = day()
    let s1 = s0
    act(() => void (s1 = change({ dayType: 'wolne' }, 'Typ dnia: Wolne')))
    await act(async () => document.querySelector<HTMLElement>('[data-testid="toast-action"]')!.click())
    await act(async () => {
      await undoSettled()
    })
    expect(day()).toEqual(s0)
    expect(said()).toEqual([])
    await redo()
    expect(day()).toEqual(s1)
    expect(document.querySelector('[data-testid="toast-action"]')?.textContent).toBe('Cofnij')
  })
})
