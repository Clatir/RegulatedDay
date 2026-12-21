// @vitest-environment jsdom
// DZ-2: while „Wszystkie jak zapisano (N)” is closing the days, a click on a single day's action must be skipped (D946, T5202).
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { CloseResult, UnclosedDay } from '@shared/api'
import { UnclosedDays } from '@renderer/features/ritual/UnclosedDays'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const DAYS = ['2026-11-11', '2026-11-12', '2026-11-13']
const unclosed = (date: string): UnclosedDay => ({ date, presence: true, closed: false, ritual: { rows: [], effects: {}, asWritten: { changes: [], forecast: false }, closed: null, feel: { day: null, items: [] } } })

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  useUi.setState({ toasts: [], unclosedSkipped: null })
  useData.setState({ view: undefined })
})
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const el = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('DZ-2 klik dnia w czasie „Wszystkie jak zapisano”', () => {
  it('DZ-2: „Wolne” przy dniu kliknięte, gdy trwa zamykanie wszystkich – pominięte (nie idzie drugie closeDay)', async () => {
    let open = DAYS.map(unclosed)
    let release: () => void = () => undefined
    const first = new Promise<void>((r) => (release = r))
    const rd = {
      unclosedDays: vi.fn(async () => open),
      closeDay: vi.fn(async (date: string, how: string): Promise<CloseResult> => {
        // The first close of „Wszystkie” takes long (each day's ritual is counted).
        if (date === DAYS[0] && how === 'asWritten') await first
        open = open.filter((d) => d.date !== date)
        return { ok: true, why: null, confirm: null, written: [`w-${date}-${how}`] }
      }),
      undoClose: vi.fn(async () => ({ ok: true, why: null, confirm: null }))
    }
    ;(window as unknown as { rd: unknown }).rd = rd
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(UnclosedDays)))
    await flush()
    await act(async () => void el('unclosed-all-aswritten')!.click())
    await flush()
    expect(rd.closeDay).toHaveBeenCalledWith(DAYS[0], 'asWritten')
    // Meanwhile: „Wolne” at day 3 (not reached yet by the loop) – D946 says it is skipped quietly while the list's action is saved.
    expect(el(`unclosed-free-${DAYS[2]}`)).not.toBeNull()
    await act(async () => void el(`unclosed-free-${DAYS[2]}`)!.click())
    await flush()
    release()
    await flush()
    await flush()
    expect(rd.closeDay.mock.calls.filter(([, how]) => how === 'free')).toEqual([])
  })
})
