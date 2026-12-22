// @vitest-environment jsdom
/**
 * CO-5: „Cofnij” of a toast over days – „Przenieś na…” (`tellMoved`), one day's type and „Skopiuj ten dzień do…” (`undoDaysToast`) – while a day's file cannot
 * be read now writes nothing, says so and keeps the change on the stack for another try (N23, `cofanie.md`: „Część na później (dni nieczytelne) – UNDO_KEPT:
 * zostaje”), as the lines do (`showWeekLine`, `undoDayEdits`).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { resetUndoStack, useUndoStack } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { tellMoved } from '@renderer/features/week/weekActions'
import { undoDaysToast } from '@renderer/features/calendar/dayGroup'
import { undoToast } from '@renderer/store/ui'
import { UNDO_KEPT } from '@renderer/lib/undoStack'
import { undoUnreadableText } from '@renderer/store/dayUndo'

const FROM = '2026-11-24'
const TO = '2026-11-25'
let readable: boolean
let files: Record<string, RawRecord | null> = {}
let sent: EditEntry[][]

beforeEach(() => {
  readable = true
  files = {}
  sent = []
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => (readable ? Object.fromEntries(dates.map((d) => [d, files[d] ?? null])) : {}),
    edit: async (list: EditEntry[]) => (sent.push(list), list.map(() => ({ status: 'applied' }))),
    dataView: async () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
  useData.setState({ view: { today: FROM, folder: 'A' } as unknown as DataView })
})
afterEach(async () => {
  await undoSettled()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState({ view: null })
})

describe('„Cofnij” dymka przy dniu nieczytelnym (CO-5)', () => {
  it('„Przenieś na…” (tellMoved): Ctrl+Z przy nieczytelnym dniu – nic nie wysłane, dymek, zmiana zostaje na stosie; potem – cofnięta', async () => {
    const block = { id: 'b1', categoryId: 'praca', startMin: 600, durationMin: 60, origin: 'user' }
    const src: RawRecord = { schema: 1, date: FROM, blocks: [block] }
    const dst: RawRecord = { schema: 1, date: TO, blocks: [{ ...block, moves: 1, movedFrom: FROM }] }
    const srcAfter: RawRecord = { schema: 1, date: FROM, blocks: [], movedTo: { b1: TO } }
    tellMoved({
      days: [
        { date: FROM, entry: recordEdit(paths.day(FROM), src, srcAfter)!, made: null, moved: 0 },
        { date: TO, entry: recordEdit(paths.day(TO), null, dst)!, made: dst, moved: 0 }
      ],
      move: { blockId: 'b1', name: 'Praca', from: FROM, to: TO }
    })
    expect(useUndoStack.getState().done.length).toBe(1)
    files = { [FROM]: srcAfter, [TO]: dst }
    readable = false
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(sent.length).toBe(0)
    expect(useUi.getState().toasts.some((t) => /nieczyteln|Spróbuj/i.test(t.text))).toBe(true)
    // The change could not be tried: it must stay for another try.
    expect(useUndoStack.getState().done.length).toBe(1)
    // Readable again: the next Ctrl+Z takes it back.
    readable = true
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(sent.length).toBe(1)
    expect(useUndoStack.getState().done.length).toBe(0)
  })

  it('typ jednego dnia / kopia dnia (undoDaysToast): dzień nieczytelny – UNDO_KEPT i dymek, nic nie wysłane; zmiana zostaje na stosie', async () => {
    const before: RawRecord = { schema: 1, date: TO }
    const after: RawRecord = { schema: 1, date: TO, dayType: 'free' }
    const days = [{ date: TO, entry: recordEdit(paths.day(TO), before, after)!, made: null }]
    readable = false
    expect(await undoDaysToast(days)).toBe(UNDO_KEPT)
    expect(sent).toEqual([])
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([undoUnreadableText([TO])])
    undoToast('Typ dnia 25.11.2026: Wolne', () => undoDaysToast(days), { redo: true })
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(useUndoStack.getState().done.length).toBe(1)
  })
})
