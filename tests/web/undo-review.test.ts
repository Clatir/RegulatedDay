// @vitest-environment jsdom
/**
 * N23, review round 1 (T2818–T2824): a redo takes back exactly the entries the undo sent (another computer's change in the same file stays; no
 * read after the save can spoil it), with their owner (`after`); it writes nothing when a log of its days or the logical day changed since; another
 * data folder empties the stack; an undo not done (refused, `UNDO_KEPT`, a retry message of its own) stays the same change; an undo whose save
 * came after an `await` says „Cofnięto” without „Ponów”; Ctrl+Y during a Ctrl+Z waits for it; a new change during an undo ends its „Ponów”;
 * the keys follow the letter of the layout (QWERTZ). Files and logs in memory.
 */
import { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EditOutcome, RawRecord } from '@shared/api'
import { recordEdit, setAt } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { undoKey } from '@renderer/lib/undoKey'
import { resetUndoStack, UNDO_DONE, UNDO_KEPT, useUndoLock, useUndoStack } from '@renderer/lib/undoStack'
import { trySaveEdits, trySaveWith, useData, withOwner } from '@renderer/store/data'
import { closeToast, toast, undoToast, useUi } from '@renderer/store/ui'
import { REDO_CHANGED_TEXT, undoSettled } from '@renderer/store/undo'

const D = '2026-11-24'
const D2 = '2026-11-25'
let files: Map<string, RawRecord>
let logs: Map<string, unknown[]>
let sentLists: EditEntry[][]
/** What the next edit of the queue answers instead of „applied” (one edit). */
let answerNext: EditOutcome['status'] | null
/** Another computer's change merged into the day's file with the next edit. */
let foreignNext: Record<string, unknown> | null
let failReads: boolean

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
  files = new Map([
    [D, { schema: 1, date: D, dayType: 'zwykly', wakeMin: 420 }],
    [D2, { schema: 1, date: D2, dayType: 'zwykly' }]
  ])
  logs = new Map()
  sentLists = []
  answerNext = null
  foreignNext = null
  failReads = false
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => {
      if (failReads) throw new Error('folder')
      return Object.fromEntries(dates.map((d) => [d, files.get(d) ?? null]))
    },
    dayData: async (date: string) => ({ date, dayFile: files.get(date) ?? null, nextFile: null, prevFile: null, events: logs.get(date) ?? [], complete: true, unknown: false, away: false }),
    edit: async (list: EditEntry[]) => {
      sentLists.push(list)
      const status = answerNext
      answerNext = null
      if (status && status !== 'applied') return list.map(() => ({ status }))
      list.forEach(applyEdit)
      if (foreignNext) files.set(D, { ...files.get(D)!, ...foreignNext })
      foreignNext = null
      return list.map(() => ({ status: 'applied' }))
    },
    dataView: async () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
  useData.setState({ view: { today: D, folder: 'A' } as unknown as DataView })
  window.addEventListener('keydown', undoKey)
})
afterEach(async () => {
  window.removeEventListener('keydown', undoKey)
  await undoSettled()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState({ view: null })
})

const day = (d = D): RawRecord => files.get(d)!
const edit = (d: string, fields: Record<string, unknown>): EditEntry => recordEdit(paths.day(d), day(d), { ...day(d), ...fields })!
/** A change written and offered with „Cofnij”: its undo sends the entries back at once (`trySaveEdits`). */
function change(fields: Record<string, unknown>, text: string, o: { redo?: boolean; undo?: () => unknown } = {}): EditEntry {
  const before = day()
  const entry = edit(D, fields)
  applyEdit(entry)
  undoToast(text, o.undo ?? (() => trySaveEdits([recordEdit(paths.day(D), day(), before)])), { redo: o.redo ?? true })
  return entry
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

describe('N23 – przegląd, runda 1', () => {
  it('A: ponowienie bierze tylko wpisy cofnięcia – zmiana z innego komputera w tym samym pliku zostaje', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    foreignNext = { wakeMin: 999 }
    await undo()
    expect(day()).toMatchObject({ dayType: 'zwykly', wakeMin: 999 })
    await redo()
    expect(day()).toMatchObject({ dayType: 'wolne', wakeMin: 999 })
  })

  it('B: nic nie czyta się po zapisie cofnięcia – odczyt, który by się nie udał, nie psuje jego wyniku', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    failReads = true
    await undo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne · Ponów'])
  })

  it('C: ponowienie zachowuje właściciela wpisów (pytanie o niego wstrzymuje resztę, jak w cofnięciu)', async () => {
    const before = { [D]: day(D), [D2]: day(D2) }
    applyEdit(edit(D, { dayType: 'wolne' }))
    applyEdit(edit(D2, { dayType: 'wolne' }))
    undoToast('Przeniesiono: Analiza na 25.11', () => trySaveEdits(withOwner(recordEdit(paths.day(D), day(D), before[D]!), [recordEdit(paths.day(D2), day(D2), before[D2]!)!])), { redo: true })
    expire()
    await undo()
    expect(sentLists.at(-1)!.map((e) => e.after)).toEqual([undefined, [0]])
    await redo()
    expect(day(D).dayType).toBe('wolne')
    expect(day(D2).dayType).toBe('wolne')
    expect(sentLists.at(-1)!.map((e) => e.after)).toEqual([undefined, [0]])
  })

  it('D: log dnia zmieniony od cofnięcia (blok się zaczął) albo inny dzień logiczny – Ctrl+Y nic nie zapisuje i mówi to', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    await undo()
    // Events that come every minute (presence, foreground) are not a change of the day's blocks.
    logs.set(D, [{ k: 'observe.alive', day: D }, { k: 'block.fg', day: D }])
    const quiet = await redo()
    expect(quiet.defaultPrevented).toBe(true)
    expect(day().dayType).toBe('wolne')
    await undo()
    logs.set(D, [...logs.get(D)!, { k: 'block.start', day: D }])
    await redo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toContain(REDO_CHANGED_TEXT)
    logs.clear()
    change({ wakeMin: 480 }, 'Pobudka 8:00')
    await undo()
    useData.setState({ view: { today: D2, folder: 'A' } as unknown as DataView })
    await redo()
    expect(day().wakeMin).toBe(420)
    expect(said()).toContain(REDO_CHANGED_TEXT)
  })

  it('E: inny folder danych czyści stos i jego dymki', async () => {
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    change({ wakeMin: 480 }, 'Pobudka 8:00')
    expire()
    await undo()
    expect(said()).toEqual(['Cofnięto: Pobudka 8:00 · Ponów'])
    act(() => useData.setState({ view: { today: D, folder: 'B' } as unknown as DataView }))
    expect(said()).toEqual([])
    expect((await redo()).defaultPrevented).toBe(false)
    expect((await undo()).defaultPrevented).toBe(false)
  })

  it('F: cofnięcie niewysłane (odczyt w turze zapisu się nie udał) albo z UNDO_KEPT zostaje na stosie; odmowa (uszkodzony plik) i pytanie – schodzi', async () => {
    const before = day()
    applyEdit(edit(D, { dayType: 'wolne' }))
    let fail = true
    const notSent = vi.fn(() =>
      trySaveWith(() => {
        if (fail) throw new Error('folder')
        return [recordEdit(paths.day(D), day(), before)]
      })
    )
    undoToast('Typ dnia: Wolne', notSent, { redo: true })
    expire()
    expect((await undo()).defaultPrevented).toBe(true)
    expect(day().dayType).toBe('wolne')
    fail = false
    expect((await undo()).defaultPrevented).toBe(true)
    expect(notSent).toHaveBeenCalledTimes(2)
    expect(day().dayType).toBe('zwykly')

    const kept = vi.fn(() => UNDO_KEPT)
    undoToast('Usunięto kalendarz „Praca”', kept)
    await undo()
    await undo()
    expect(kept).toHaveBeenCalledTimes(2)

    for (const status of ['broken', 'conflict'] as const) {
      resetUndoStack()
      const refused = vi.fn(() => trySaveEdits([edit(D, { dayType: 'regeneracyjny' })]))
      undoToast('Typ dnia: Regeneracyjny', refused, { redo: true })
      answerNext = status
      await undo()
      expect((await undo()).defaultPrevented).toBe(false)
      expect(refused).toHaveBeenCalledTimes(1)
    }
  })

  it('G: dymek błędu z „Cofnij” pokazany w cofnięciu to ta sama zmiana, nie nowa', async () => {
    const retry = vi.fn()
    const place = vi.fn(() => {
      toast('Nie da się teraz cofnąć usunięcia – ustawień nie można odczytać. Spróbuj za chwilę.', 'error', 10_000, { label: 'Cofnij', run: retry })
      return UNDO_KEPT
    })
    undoToast('Usunięto kalendarz „Praca”', place)
    await undo()
    expect(useUndoStack.getState().done).toHaveLength(1)
    const error = useUi.getState().toasts.find((t) => t.kind === 'error')!
    expect(error.undoId).toBe(useUndoStack.getState().done[0]!.id)
    await undo()
    expect(place).toHaveBeenCalledTimes(2)
    expect(retry).not.toHaveBeenCalled()
  })

  it('H: cofnięcie, które zapisuje dopiero po await – bez znacznika nie mówi „Cofnięto”; z UNDO_DONE – „Cofnięto” bez „Ponów”', async () => {
    const late = (marker: boolean) => async () => {
      await Promise.resolve()
      await trySaveEdits([recordEdit(paths.day(D), day(), { ...day(), dayType: 'zwykly' })])
      return marker ? UNDO_DONE : undefined
    }
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne', { undo: late(false) })
    expire()
    await undo()
    expect(day().dayType).toBe('zwykly')
    expect(said()).toEqual([])
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne', { undo: late(true) })
    expire()
    await undo()
    expect(said()).toEqual(['Cofnięto: Typ dnia: Wolne'])
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('I: w trakcie kroku Ctrl+Z i Ctrl+Y są połykane i nic nie robią; potem Ctrl+Z bierze następną zmianę', async () => {
    const g = gate()
    const s0 = day()
    change({ wakeMin: 480 }, 'Pobudka 8:00')
    const before = day()
    applyEdit(edit(D, { dayType: 'wolne' }))
    undoToast(
      'Typ dnia: Wolne',
      () => {
        const saved = trySaveEdits([recordEdit(paths.day(D), day(), before)])
        return g.p.then(() => saved)
      },
      { redo: true }
    )
    expire()
    const key = (code: string, k: string) => {
      const e = new KeyboardEvent('keydown', { ctrlKey: true, code, key: k, bubbles: true, cancelable: true })
      act(() => void window.dispatchEvent(e))
      return e
    }
    key('KeyZ', 'z')
    expect(useUndoLock.getState().busy).toBe(true)
    expect(key('KeyZ', 'z').defaultPrevented).toBe(true)
    expect(key('KeyY', 'y').defaultPrevented).toBe(true)
    g.open()
    await act(async () => {
      await undoSettled()
    })
    expect(useUndoLock.getState().busy).toBe(false)
    expect(day()).toEqual(before)
    await undo()
    expect(day()).toEqual(s0)
  })

  it('J: nowa zmiana w trakcie cofnięcia – cofnięta zmiana nie ma „Ponów”', async () => {
    const g = gate()
    const before = day()
    applyEdit(edit(D, { dayType: 'wolne' }))
    undoToast(
      'Typ dnia: Wolne',
      () => {
        const saved = trySaveEdits([recordEdit(paths.day(D), day(), before)])
        return g.p.then(() => saved)
      },
      { redo: true }
    )
    expire()
    const z = new KeyboardEvent('keydown', { ctrlKey: true, code: 'KeyZ', key: 'z', bubbles: true, cancelable: true })
    act(() => void window.dispatchEvent(z))
    undoToast('Usunięto blok', vi.fn())
    g.open()
    await act(async () => {
      await undoSettled()
    })
    expect(said().some((t) => t.endsWith('· Ponów'))).toBe(false)
    expect((await redo()).defaultPrevented).toBe(false)
  })

  it('L: klawisze idą za literą układu (QWERTZ: Z tam, gdzie QWERTY ma Y)', async () => {
    const s0 = day()
    change({ dayType: 'wolne' }, 'Typ dnia: Wolne')
    expire()
    await press({ code: 'KeyY', key: 'z' })
    expect(day()).toEqual(s0)
    await press({ code: 'KeyZ', key: 'y' })
    expect(day().dayType).toBe('wolne')
  })
})
