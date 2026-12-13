/**
 * T6040: the instant a day's block's own „Zaczyna się sam” / „Kończy się sam” changed – stamped on the block (`autoEndSetAt`) by the one diff every
 * edit of a day's file goes through (`recordEdit`: the window, the phone, group changes, the app's own edits).
 */
import { describe, expect, it } from 'vitest'
import { recordEdit } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { planBlockFrom } from '@shared/model/plan'

const DATE = '2026-10-28'
const NOW = Date.UTC(2026, 9, 28, 9, 33)
const blk = (more: Record<string, unknown> = {}) => ({ id: 'b', categoryId: 'inne', startMin: 360, durationMin: 30, fixed: false, origin: 'user', ...more })
const day = (...blocks: Array<Record<string, unknown>>) => ({ schema: 1, date: DATE, blocks })
const stamp = (e: ReturnType<typeof recordEdit>) => e?.edits.find((x) => x.path.join('/') === 'blocks/#b/autoEndSetAt')

describe('chwila zmiany „Zaczyna się sam” / „Kończy się sam” bloku dnia (T6040)', () => {
  it('zmiana „Kończy się sam” albo „Zaczyna się sam” zapisuje chwilę zmiany w bloku', () => {
    expect(stamp(recordEdit(paths.day(DATE), day(blk()), day(blk({ autoEnd: true })), NOW))).toEqual({ path: ['blocks', '#b', 'autoEndSetAt'], base: undefined, value: NOW })
    expect(stamp(recordEdit(paths.day(DATE), day(blk({ autoStart: true })), day(blk({ autoStart: false })), NOW))?.value).toBe(NOW)
    // A later change: over the stamp of the one before (its base).
    expect(stamp(recordEdit(paths.day(DATE), day(blk({ autoEnd: true, autoEndSetAt: 1 })), day(blk({ autoEnd: null, autoEndSetAt: 1 })), NOW))).toMatchObject({ base: 1, value: NOW })
  })

  it('bez zmiany tych pól (inne pole, nowy blok, plik szablonu) – bez chwili', () => {
    expect(stamp(recordEdit(paths.day(DATE), day(blk({ autoEnd: true })), day(blk({ autoEnd: true, durationMin: 45 })), NOW))).toBeUndefined()
    expect(stamp(recordEdit(paths.day(DATE), day(), day(blk({ autoEnd: true })), NOW))).toBeUndefined()
    expect(recordEdit(paths.record('template', 't1'), { id: 't1', versions: [] }, { id: 't1', versions: [{ from: DATE, blocks: [blk({ autoEnd: true })] }] }, NOW)?.edits.some((x) => x.path.includes('autoEndSetAt'))).toBe(false)
  })

  it('plik dnia czyta chwilę (liczba), szablon – nie', () => {
    expect(planBlockFrom(blk({ autoEnd: true, autoEndSetAt: NOW }))?.autoEndSetAt).toBe(NOW)
    expect(planBlockFrom(blk({ autoEnd: true, autoEndSetAt: 'x' }))?.autoEndSetAt).toBeUndefined()
    expect(planBlockFrom(blk({ autoEnd: true, autoEndSetAt: NOW }), 'template')?.autoEndSetAt).toBeUndefined()
  })
})
