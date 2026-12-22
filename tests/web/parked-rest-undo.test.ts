// @vitest-environment jsdom
/**
 * CO-2 (D1040, T5943): „Przenieś na…” of a begun block of the list „Zaparkowane” is said as every move to another day – „Przeniesiono: <nazwa> (reszta)
 * na <dzień> · Cofnij” (`tellMoved`); its „Cofnij” takes both days back (the rest's block off the target, `restMoved` off the source) or neither (D417).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EditEntry, RawRecord, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { parkedItems } from '@shared/engine/parked'
import { moveParkedRest } from '@renderer/features/today/parkedActions'
import { useUndoStack } from '@renderer/lib/undoStack'
import { clearUndo } from '@renderer/store/undo'
import { useUi } from '@renderer/store/ui'
import { PARKED_DATE, parkedModel } from './parkedModel'

const reloadData = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@renderer/store/data', async (orig) => ({ ...(await orig<typeof import('@renderer/store/data')>()), reloadData }))

const TO = '2026-11-19'
let files: Record<string, RawRecord | null> = {}
const dateOf = (rel: string) => rel.slice(10, 20)

/** The queue as the folder lays it: a created file from its fields, a removed one gone, the rest field by field. */
function lay(e: EditEntry): void {
  const d = dateOf(e.rel)
  if (e.remove) return void (files[d] = null)
  let raw: unknown = e.create ? {} : (files[d] ?? {})
  for (const x of e.edits) raw = setAt(raw, x.path, x.value)
  files[d] = raw as RawRecord
}

beforeEach(() => {
  files = { [PARKED_DATE]: { schema: 1, date: PARKED_DATE } }
  clearUndo()
  useUndoStack.setState({ done: [], undone: [] })
  useUi.setState({ toasts: [] })
  ;(window as unknown as { rd: Partial<RdApi> }).rd = {
    dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    edit: async (entries: EditEntry[]) => (entries.forEach(lay), entries.map(() => ({ status: 'applied' as const })))
  } as unknown as Partial<RdApi>
})
afterEach(() => vi.restoreAllMocks())

async function moved() {
  const model = parkedModel()
  const item = parkedItems(model.ctx, model.state).find((x) => x.id === 'a')!
  expect(await moveParkedRest(model, item, TO, 'Raport')).toBe(true)
  const t = useUi.getState().toasts.at(-1)!
  expect(t.text).toMatch(/^Przeniesiono: Raport \(reszta\) na /)
  expect(t.action?.label).toBe('Cofnij')
  expect((files[PARKED_DATE]!.restMoved as Record<string, string>).a).toBe(TO)
  expect((files[TO]!.blocks as RawRecord[]).length).toBe(1)
  return t.action!
}

describe('„Przenieś na…” reszty zaczętego zaparkowanego – „Cofnij” (CO-2)', () => {
  it('dymek z „Cofnij” na stosie; „Cofnij” zdejmuje blok reszty z dnia docelowego i znacznik z dnia źródła', async () => {
    const undo = await moved()
    expect(useUndoStack.getState().done).toHaveLength(1)
    await undo.run()
    await vi.waitFor(() => expect(files[TO]).toBeNull())
    expect(files[PARKED_DATE]!.restMoved ?? {}).toEqual({})
  })

  it('blok reszty zmieniony od tego czasu: oba dni zostają (D417), dymek mówi dlaczego', async () => {
    const undo = await moved()
    const target = files[TO]!
    files[TO] = { ...target, blocks: (target.blocks as RawRecord[]).map((b) => ({ ...b, startMin: 900 })) }
    useUi.setState({ toasts: [] })
    await undo.run()
    await vi.waitFor(() => expect(useUi.getState().toasts.map((x) => x.text)).toEqual(['Część planu zmieniła się od przesunięcia – zostaje tak, jak jest teraz.']))
    expect((files[PARKED_DATE]!.restMoved as Record<string, string>).a).toBe(TO)
  })
})
