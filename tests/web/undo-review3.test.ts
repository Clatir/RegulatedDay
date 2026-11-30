// @vitest-environment jsdom
/**
 * N23, review round 3 (T2835–T2842): an undo of a line that writes by its own way says „Cofnięto” (also with its words, `undoneWith`); a file the
 * view has among its problems is never written over by a redo (the change leaves the stack with the word); an attachment while the list of
 * attachments cannot be read is not „no file”; an undo that met a question leaves the stack whatever the place answered. Files in memory.
 */
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { undoKey } from '@renderer/lib/undoKey'
import { resetUndoStack } from '@renderer/lib/undoStack'
import { BROKEN_FILE_TEXT, isSaved, recordsNow, trySaveEdits, useData } from '@renderer/store/data'
import { clearGroupLine, showGroupLine, UndoNotDone, undoneWith } from '@renderer/store/groupLine'
import { closeToast, undoToast, useUi } from '@renderer/store/ui'
import { undoSettled } from '@renderer/store/undo'

const D = '2026-11-24'
const REL = paths.day(D)
let files: Map<string, RawRecord>
let answerNext: EditOutcome['status'] | null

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
beforeEach(() => {
  files = new Map([[D, { schema: 1, date: D, dayType: 'zwykly', wakeMin: 420 }]])
  answerNext = null
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, files.get(d) ?? null])),
    dayData: async (date: string) => ({ date, dayFile: files.get(date) ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (list: EditEntry[]) => {
      const status = answerNext
      answerNext = null
      if (status) return list.map(() => ({ status }))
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
  for (const t of useUi.getState().toasts) closeToast(t.id)
  clearGroupLine('week')
  useData.setState({ view: null })
})

const day = (): RawRecord => files.get(D)!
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
const expire = () => {
  for (const t of useUi.getState().toasts) closeToast(t.id)
}

describe('N23 – przegląd, runda 3', () => {
  it('linia, której cofnięcie pisze swoją drogą (`undoneWith`): po Ctrl+Z jej słowa i „Cofnięto” bez „Ponów”', async () => {
    showGroupLine('settings', { text: 'Przeliczono 4 koszty ×2', undo: async () => undoneWith('1 koszt zmieniony od tego czasu – został') })
    clearGroupLine('settings')
    await undo()
    expect(said()).toEqual(['1 koszt zmieniony od tego czasu – został', 'Cofnięto: Przeliczono 4 koszty ×2'])
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('plik z problemem widoku (uszkodzony): ponowienie go nie nadpisuje – komunikat, zmiana schodzi ze stosu', async () => {
    const before = day()
    applyEdit(recordEdit(REL, before, { ...before, dayType: 'wolne' })!)
    undoToast('Typ dnia: Wolne', () => trySaveEdits([recordEdit(REL, day(), before)]), { redo: true })
    expire()
    await undo()
    useData.setState({ view: { today: D, folder: 'A', problems: [`${REL}: uszkodzony`] } as unknown as DataView })
    await redo()
    expect(day().dayType).toBe('zwykly')
    // A broken file is said so (T2844, earlier the words of a change since).
    expect(said()).toContain(BROKEN_FILE_TEXT)
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('lista załączników nieczytelna: rekord załącznika nie jest „brakiem pliku”', async () => {
    useData.setState({ view: { today: D, folder: 'A', problems: [], attachmentsUnread: true, attachments: [] } as unknown as DataView })
    const now = await recordsNow(['attachments/a1.json'])
    expect(now.has('attachments/a1.json')).toBe(false)
  })

  it('cofnięcie, które spotkało pytanie kolejki, schodzi ze stosu, choć miejsce rzuciło (linia zostaje do następnej próby)', async () => {
    const before = day()
    applyEdit(recordEdit(REL, before, { ...before, dayType: 'wolne' })!)
    showGroupLine('week', {
      text: 'Skopiowano tydzień: 1 dzień',
      undo: async () => {
        const out = await trySaveEdits([recordEdit(REL, day(), before)])
        if (!isSaved(out)) throw new UndoNotDone()
      },
      redo: true
    })
    clearGroupLine('week')
    answerNext = 'conflict'
    expect((await undo()).defaultPrevented).toBe(true)
    expect((await undo()).defaultPrevented).toBe(false)
  })
})
