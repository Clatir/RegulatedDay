// @vitest-environment jsdom
// CO-5: „Cofnij” of the toast of „Przenieś na…” (tellMoved) while a day's file cannot be read now must keep the change on the stack
// (N23, .claude/rules/cofanie.md: „Część na później (dni nieczytelne) – UNDO_KEPT: zostaje”), as `showWeekLine` does.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { resetUndoStack, useUndoStack } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { tellMoved } from '@renderer/features/week/weekActions'

const FROM = '2026-11-24'
const TO = '2026-11-25'
let readable: boolean
let sent: EditEntry[][]

beforeEach(() => {
  readable = true
  sent = []
  ;(window as unknown as { rd: unknown }).rd = {
    dayFiles: async (dates: string[]) => (readable ? Object.fromEntries(dates.map((d) => [d, null])) : {}),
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

describe('CO-5', () => {
  it('CO-5: tellMoved – Ctrl+Z with the target day unreadable keeps the change on the stack', async () => {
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
    readable = false
    expect(undoLast()).toBe(true)
    await undoSettled()
    expect(sent.length).toBe(0)
    expect(useUi.getState().toasts.some((t) => /nieczyteln|Spróbuj/i.test(t.text))).toBe(true)
    // The change could not be tried: it must stay for another try.
    expect(useUndoStack.getState().done.length).toBe(1)
  })
})
