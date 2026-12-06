// @vitest-environment jsdom
/**
 * D864 (P-31, FX-15, T4606): the phone's calendar cell is the number, the colour of the day's type and dots; a tap shows the day's list under the
 * grid with „Otwórz dzień”; a computer opens the day at once and keeps the bars with their words.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { MonthDay, MonthView } from '@shared/engine/calendarViews'
import { rdFrom } from '@shared/model/rd'
import { CompactContext } from '@renderer/components/compact'
import { CalendarPage } from '@renderer/features/calendar/CalendarPage'
import { useCalendarFilter } from '@renderer/features/calendars/calendarFilter'
import { useData } from '@renderer/store/data'
import { OnView } from '@renderer/lib/onView'
import { useMonthView } from '@renderer/store/horizon'
import { NO_MEMORY, useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))

const TODAY = '2026-11-18'
const DAY: MonthDay = {
  date: TODAY,
  when: 'today',
  read: 'full',
  dayType: null,
  blocks: [{ id: 'a', named: { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user', sourceId: null, name: 'Raport z komputera' }, categoryId: 'inne', startMin: 600, endMin: 660, fixed: false, session: false, state: 'planned', background: false, outsidePlan: false, movable: true }],
  load: null,
  workMin: null,
  limitMin: null,
  energy: null
} as never

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => undefined
})
let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const tap = async (id: string) => {
  const el = q(id)!
  await act(async () => void el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })))
  await act(async () => void el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 })))
}

beforeEach(() => {
  vi.mocked(useMonthView).mockReturnValue({ view: { month: '2026-11', today: TODAY, days: [DAY] } as MonthView, failed: false })
  ;(window as unknown as { rd: unknown }).rd = { dayFiles: async (dates: string[]) => Object.fromEntries(dates.map((d) => [d, null])), edit: async () => [], dataView: async () => undefined }
  useData.setState({ rd: rdFrom({ schema: 1 }), view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'calendar', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  useCalendarFilter.setState({ hidden: [], revealed: null })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  useData.setState({ view: null, allDay: [], rd: rdFrom(undefined) })
})

/** `onView` – the window is on the phone's „Dziś” side (false: under „Więcej”, still mounted). */
async function render(compact: boolean, onView = true): Promise<void> {
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(OnView, { when: onView, children: createElement(CalendarPage) }))))
  await act(async () => undefined)
}
async function mount(compact: boolean): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await render(compact)
}

describe('komórka Kalendarza na telefonie (D864)', () => {
  it('po wejściu lista dzisiejszego dnia jest już rozwinięta (D989); dotknięcie innego dnia ją zmienia, „Otwórz dzień” otwiera dzień', async () => {
    await mount(true)
    expect(q('day-peek')!.getAttribute('data-date')).toBe(TODAY)
    expect(useUi.getState().page).toBe('calendar')
    expect(q('day-peek-heading')!.textContent).toBe('Dziś · środa 18.11')
    expect(q('day-peek-row')!.textContent).toContain('Raport z komputera')
    expect(q('day-peek-row')!.textContent).toContain('10:00–11:00')
    await tap('day-2026-11-19')
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-11-19')
    await act(async () => void q('day-peek-open')!.click())
    expect(useUi.getState().page).toBe('today')
  })
  it('dotknięcie dnia nie przewija ekranu – nazwa miesiąca i „‹ ›” zostają na miejscu (D989)', async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView')
    await mount(true)
    await tap(`day-${TODAY}`)
    await tap('day-2026-11-19')
    await act(async () => void q('calendar-pick')!.click())
    await act(async () => void q('calendar-pick')!.click())
    await tap('day-2026-11-20')
    expect(scrolled).not.toHaveBeenCalled()
    scrolled.mockRestore()
  })
  it('„×” zamyka listę i ona nie wraca sama; po „Zaznacz dni” wraca wybrany dzień (D989)', async () => {
    await mount(true)
    await act(async () => void q('day-peek-close')!.click())
    expect(q('day-peek')).toBeNull()
    await act(async () => void q('calendar-pick')!.click())
    await act(async () => void q('calendar-pick')!.click())
    expect(q('day-peek')).toBeNull()
    await tap('day-2026-11-19')
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-11-19')
    await act(async () => void q('calendar-pick')!.click())
    expect(q('day-peek')).toBeNull()
    await act(async () => void q('calendar-pick')!.click())
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-11-19')
  })
  it('po wyjściu na „Więcej” i powrocie lista dziś jest znów rozwinięta (D989, T5440) – po „×” i po dotknięciu innego dnia', async () => {
    await mount(true)
    await act(async () => void q('day-peek-close')!.click())
    expect(q('day-peek')).toBeNull()
    await render(true, false)
    await render(true, true)
    expect(q('day-peek')!.getAttribute('data-date')).toBe(TODAY)
    await tap('day-2026-11-10')
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-11-10')
    await render(true, false)
    await render(true, true)
    expect(q('day-peek')!.getAttribute('data-date')).toBe(TODAY)
  })
  it('północ: po zmianie dnia „dziś” wraca wybór do nowego dziś (D989)', async () => {
    await mount(true)
    await tap('day-2026-11-10')
    await act(async () => useData.setState({ view: { today: '2026-11-19', allDay: [], computers: [] } as unknown as DataView }))
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-11-19')
  })
  it('wybrany dzień spoza siatki miesiąca: lista dziś, gdy siatka je ma; po „×” zostaje zamknięta (T5440)', async () => {
    // Today is the grid's Monday of the last week: the grids of both November and December show it; 27.10 only the November's.
    const today = '2026-11-30'
    useData.setState({ view: { today, allDay: [], computers: [] } as unknown as DataView })
    vi.mocked(useMonthView).mockReturnValue({ view: { month: '2026-11', today, days: [{ ...DAY, date: today }] } as MonthView, failed: false })
    await mount(true)
    await tap('day-2026-10-27')
    expect(q('day-peek')!.getAttribute('data-date')).toBe('2026-10-27')
    await act(async () => void q('month-next')!.click())
    expect(q('day-peek')!.getAttribute('data-date')).toBe(today)
    await act(async () => void q('month-prev')!.click())
    await act(async () => void q('day-peek-close')!.click())
    await act(async () => void q('month-next')!.click())
    expect(q('day-peek')).toBeNull()
  })
  it('dzień bez niczego: „nic”', async () => {
    await mount(true)
    await tap('day-2026-11-19')
    expect(q('day-peek-empty')!.textContent).toBe('nic')
  })
  it('komórka: kropki zamiast pasków z napisem, bez znaczników tekstowych', async () => {
    await mount(true)
    const bar = q(`month-bar-${TODAY}`)!
    expect(bar.textContent).toBe('')
    expect(bar.className).toContain('rounded-full')
    expect(q(`day-${TODAY}`)!.className).toContain('min-h-[56px]')
  })
  it('kropka komórki ma pełny kolor kategorii, nie 15-procentowe tło (D864, przegląd 3.12)', async () => {
    await mount(true)
    const dot = q(`month-bar-${TODAY}`)!
    expect(dot.style.backgroundColor).not.toBe('')
    expect(dot.style.backgroundColor).toBe(dot.style.borderLeftColor)
  })
  it('więcej niż trzy pozycje: obok kropek „+N” (D893); trzy i mniej – bez znaku', async () => {
    const block = (id: string, startMin: number) => ({ ...DAY.blocks[0]!, id, startMin, endMin: startMin + 30 })
    vi.mocked(useMonthView).mockReturnValue({ view: { month: '2026-11', today: TODAY, days: [{ ...DAY, blocks: [block('a', 600), block('b', 660), block('c', 720), block('d', 780), block('e', 840)] }, { ...DAY, date: '2026-11-19', when: 'future', blocks: [block('f', 600), block('g', 660), block('h', 720)] }] } as MonthView, failed: false })
    await mount(true)
    expect(document.querySelectorAll(`[data-testid="month-bar-${TODAY}"]`)).toHaveLength(3)
    expect(q(`month-more-${TODAY}`)!.textContent).toBe('+2')
    expect(q('month-more-2026-11-19')).toBeNull()
  })
  it('komputer: klik otwiera dzień od razu, bez listy; pasek z nazwą', async () => {
    await mount(false)
    expect(q('day-peek')).toBeNull()
    expect(q(`month-bar-${TODAY}`)!.textContent).toBe('Raport z komputera')
    await tap(`day-${TODAY}`)
    expect(q('day-peek')).toBeNull()
    expect(useUi.getState().page).toBe('today')
  })
})
