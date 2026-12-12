// @vitest-environment jsdom
/**
 * Poprawki po przeglądzie rewampu 6a, grupa G3 – „Kalendarz” (P15, P17, P43):
 * legenda typów dni rysuje „Zwykły” tak jak komórka dnia zwykłego (panel z linią, bez bursztynu); dzisiejszy dzień nie ma obrysu w kolorze zaznaczenia (znaczy go pastylka),
 * więc zaznaczenie i fokus są widoczne; fokus komórki nad sąsiadami; pastylka numeru na telefonie nie zachodzi na kropki.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { rdFrom } from '@shared/model/rd'
import { CalendarPage } from '@renderer/features/calendar/CalendarPage'
import { dayTypeSwatch } from '@renderer/features/calendar/dayTypes'
import { installEscape } from '@renderer/lib/escape'
import { clearGroupLine } from '@renderer/store/groupLine'
import { useData } from '@renderer/store/data'
import { useMonthView } from '@renderer/store/horizon'
import { NO_MEMORY, useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))

const TODAY = '2026-11-18'
let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.mocked(useMonthView).mockReturnValue({ view: null, failed: false })
  ;(window as unknown as { rd: unknown }).rd = { dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, null])), edit: async () => [], dataView: async () => undefined }
  useData.setState({ rd: rdFrom({ schema: 1 }), view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'calendar', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  offEsc = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  offEsc()
  clearGroupLine('calendar')
  useData.setState({ view: null, allDay: [], rd: rdFrom(undefined) })
})
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
async function mount(): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CalendarPage)))
  await act(async () => undefined)
}

describe('legenda typów dni (P43)', () => {
  it('„Zwykły” – panel z linią (jak komórka dnia zwykłego), inny typ – jasne tło jego koloru', async () => {
    await mount()
    const plain = q('calendar-legend-zwykly')!
    expect(plain.style.background).toBe('var(--color-panel)')
    expect(plain.getAttribute('style')).toContain('var(--color-line)')
    const weekend = q('calendar-legend-weekend')!
    expect(weekend.style.background).not.toBe('var(--color-panel)')
    expect(weekend.style.background).not.toBe('')
    expect(dayTypeSwatch('zwykly', 'light')).toEqual({ background: 'var(--color-panel)', borderColor: 'var(--color-line)' })
    expect(dayTypeSwatch('weekend', 'dark').background).not.toBe(dayTypeSwatch('weekend', 'light').background)
  })
})

describe('komórka dnia – dziś, zaznaczenie, fokus (P17)', () => {
  it('dziś bez obrysu w akcencie (znaczy je pastylka), żeby zaznaczenie i fokus były widoczne; fokus komórki nad sąsiadami i w środku', async () => {
    await mount()
    const today = q(`day-${TODAY}`)!
    expect(today.className).not.toContain('outline-lamp')
    expect(today.querySelector('[data-today-pill]')).not.toBeNull()
    for (const cell of [today, q('day-2026-11-19')!]) {
      expect(cell.className).toContain('focus-visible:z-10')
      expect(cell.className).toContain('focus-visible:-outline-offset-4')
    }
  })
})
