// @vitest-environment jsdom
/** „Statystyki” – 6a on the page (D1030): the chart of the requests' time by person is drawn in the colour of the pool „Emocje” of the mode, the others in the accent. */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { StatsResult } from '@shared/engine/stats'
import { DEFAULT_MACHINE_PREFS } from '@shared/machine'
import { poolColor } from '@shared/theme'
import { StatsPage } from '@renderer/features/stats/StatsPage'
import { startLook, useMachine } from '@renderer/store/machine'

const result: StatsResult = {
  period: '4w',
  days: 5,
  first: '2026-11-01',
  last: '2026-11-10',
  unreadable: 0,
  enough: true,
  energy: { checkins: 2, byHour: [{ key: 9, checkins: 2, mean: 70 }], byWeekday: [], felt: [], missing: 0 },
  accuracy: { blocks: 0, accurate: 0, rows: [], tolerancePct: null },
  requests: { count: 2, minutes: 50, people: [{ person: 'p1', count: 2, minutes: 50 }], missing: 0 },
  boundaries: { weeks: [], totals: { kept: 0, broken: 0, noData: 0, free: 0 } }
}
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useMachine.setState({ prefs: DEFAULT_MACHINE_PREFS })
  startLook()
  delete (window as unknown as { rd?: unknown }).rd
})

describe('Statystyki – kolory wykresów (D1030)', () => {
  it.each(['light', 'dark'] as const)('prośby na osobę w kolorze puli „Emocje” (%s), godziny w akcencie', async (theme) => {
    useMachine.setState({ prefs: { ...DEFAULT_MACHINE_PREFS, theme } })
    startLook()
    ;(window as unknown as { rd: unknown }).rd = { stats: vi.fn(async () => result) }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(StatsPage)))
    const rect = (id: string) => host!.querySelector(`[data-testid="${id}-bar"]`)!
    expect(rect('stats-requests-chart').getAttribute('fill')).toBe(poolColor('emotions', theme))
    expect(rect('stats-hour-chart').getAttribute('fill')).toBe('var(--color-accent)')
  })
})
