/**
 * N23 (D638, review round 2): „Cofnij” of the template's line „Przesunięto N bloków” taken from the window's stack after the line is gone writes
 * only while the template stands as the push left it; changed since – nothing written, „Szablon zmienił się od tej zmiany – zostaje tak, jak jest.”
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord } from '@shared/api'
import { defaultTemplates, templateJson } from '@shared/model/defaults'
import { paths } from '@shared/data/paths'
import { TEMPLATE_CHANGED_TEXT, TEMPLATE_UNREADABLE_TEXT, undoTemplatePush } from '@renderer/features/templates/templateActions'
import { UNDO_KEPT } from '@renderer/lib/undoStack'
import { BROKEN_FILE_TEXT, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

let sent: EditEntry[][]
beforeEach(() => {
  sent = []
  ;(globalThis as unknown as { window: unknown }).window = {
    rd: {
      edit: async (list: EditEntry[]) => {
        sent.push(list)
        return list.map(() => ({ status: 'applied' }))
      },
      dataView: async () => undefined
    }
  }
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState({ view: null })
})

const t = defaultTemplates()[0]!
const rel = paths.record('template', t.id)
const before = templateJson(t)
const after: RawRecord = { ...before, name: `${t.name} po` }
const view = (raw: RawRecord, problems: string[] = []) => useData.setState({ view: { today: '2026-11-24', templates: [raw], problems } as unknown as DataView })

describe('linia szablonu ze stosu', () => {
  it('szablon stoi jak po zmianie – zapis stanu sprzed (jak „Cofnij” linii)', async () => {
    view(after)
    await undoTemplatePush(rel, { before, after })
    expect(sent).toHaveLength(1)
    expect(sent[0]![0]!.edits).toEqual([{ path: ['name'], base: after.name, value: before.name }])
  })

  it('szablon zmieniony od tej zmiany – nic nie zapisane, komunikat', async () => {
    view({ ...after, name: 'Inny' })
    await undoTemplatePush(rel, { before, after })
    expect(sent).toHaveLength(0)
    expect(useUi.getState().toasts.map((x) => x.text)).toEqual([TEMPLATE_CHANGED_TEXT])
  })

  it('szablon nieczytelny teraz (problem widoku) – nic nie zapisane, dymek błędu z „Cofnij”, zmiana zostaje (UNDO_KEPT)', async () => {
    view(after, [`${rel}: nie można odczytać`])
    expect(await undoTemplatePush(rel, { before, after })).toBe(UNDO_KEPT)
    expect(sent).toHaveLength(0)
    const t = useUi.getState().toasts.at(-1)!
    expect([t.text, t.kind, t.action?.label]).toEqual([TEMPLATE_UNREADABLE_TEXT, 'error', 'Cofnij'])
  })

  it('szablon uszkodzony – nic nie zapisane, komunikat o uszkodzonym pliku, zmiana schodzi (bez UNDO_KEPT)', async () => {
    view(after, [`${rel}: uszkodzony: zły JSON`])
    expect(await undoTemplatePush(rel, { before, after })).toBeUndefined()
    expect(sent).toHaveLength(0)
    expect(useUi.getState().toasts.map((x) => x.text)).toEqual([BROKEN_FILE_TEXT])
  })
})
