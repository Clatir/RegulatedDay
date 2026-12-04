// @vitest-environment jsdom
/**
 * The phone's „Tydzień” and „Agenda” (D874 / FX-17, D875 / FX-18, T4604, T4605): the name of an agenda block on the whole width with its category
 * under it; the three goals in one line; the legend of the energy strip folded under „?”; „Skopiuj tydzień do…” in a „⋯” of the heading.
 */
import { act, createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { daysViewOf, threeDays, agendaDates, weekDates, weekViewOf, type HorizonBlock, type HorizonDay } from '@shared/engine/week'
import { allDayDraft } from '@shared/model/allDay'
import { weekStart } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { EnergyStripLegend } from '@renderer/features/week/EnergyStrip'
import { GoalsPanel } from '@renderer/features/week/GoalsPanel'
import { WeekPage } from '@renderer/features/week/WeekPage'
import { useDaysView, useGoalsView, useWeekView } from '@renderer/store/horizon'
import { useData } from '@renderer/store/data'
import { NO_MEMORY, useUi } from '@renderer/store/ui'

vi.mock('@renderer/store/horizon', () => ({ useWeekView: vi.fn(), useDaysView: vi.fn(), useGoalsView: vi.fn(() => ({ view: null, failed: false })), useMonthView: vi.fn() }))

const TODAY = '2026-11-18'
const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
const day = (date: string, blocks: HorizonBlock[] = []): HorizonDay => ({
  date,
  when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future',
  read: 'full',
  dayType: null,
  templateId: null,
  frozen: false,
  blocks,
  wakeMin: null,
  bedtimeMin: null,
  boundary: null,
  extensionMin: 0,
  regen: null,
  studyMin: 0,
  sessions: { clean: 0, extended: 0, outsidePlan: 0 },
  energy: null,
  budget: null
})
/** Every day has no blocks, but 18.11 (10:00–11:30, „Inne obowiązki”) and 20.11 (a lecture at 09:00). */
const blocksOf = (date: string): HorizonBlock[] => (date === TODAY ? [block('a', 600, 690)] : date === '2026-11-20' ? [block('l', 540, 600, { fixed: true, categoryId: 'nauka', named: { ...named, categoryId: 'nauka', name: 'Wykład z fizyki jądrowej' } })] : [])

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => undefined
})
let root: Root | null = null
let host: HTMLElement | null = null
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (id: string) => act(async () => q(id)!.click())

beforeEach(() => {
  localStorage.clear()
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView, allDay: [] })
  useUi.setState({ page: 'week', day: null, pick: null, toasts: [], from: null, memory: NO_MEMORY })
  vi.mocked(useWeekView).mockImplementation((date) => {
    const week = weekStart(date)
    return { view: weekViewOf(week, TODAY, weekDates(week).map((d) => day(d, blocksOf(d)))), failed: false }
  })
  vi.mocked(useDaysView).mockImplementation((dates) => ({ view: daysViewOf(dates, TODAY, dates.map((d) => day(d, blocksOf(d)))), failed: false }))
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  useData.setState({ view: null, allDay: [] })
})

async function mount(node: ReturnType<typeof createElement>, compact = true): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}

describe('„Agenda” na telefonie (D874)', () => {
  it('blok z kategorią: nazwa w całości (bez ucinania), kategoria pod nią w drugiej linii siatki', async () => {
    localStorage.setItem('rd.weekMode', 'agenda')
    await mount(createElement(WeekPage))
    const row = q('agenda-block-2026-11-20-l')!
    expect(row.className).toContain('grid-cols-[48px_minmax(0,1fr)_auto]')
    expect(row.className).not.toContain('150px')
    const name = row.querySelector('[data-testid="agenda-name"]')!
    expect(name.className).not.toContain('truncate')
    const cat = row.querySelector('[data-testid="agenda-category"]')!
    expect(cat.textContent).not.toBe('')
    expect(cat.className).toContain('col-start-2')
  })
  it('bez podkategorii (nazwa jak kategoria): nie ma drugiej linii', async () => {
    localStorage.setItem('rd.weekMode', 'agenda')
    await mount(createElement(WeekPage))
    expect(q('agenda-block-2026-11-18-a')!.querySelector('[data-testid="agenda-category"]')).toBeNull()
  })
  it('komputer: stała kolumna kategorii 150 px jak dotąd', async () => {
    localStorage.setItem('rd.weekMode', 'agenda')
    await mount(createElement(WeekPage), false)
    expect(q('agenda-block-2026-11-20-l')!.className).toContain('150px')
  })
})

describe('„Tydzień” na telefonie (D875)', () => {
  it('„Skopiuj tydzień do…” w „⋯”: przycisk nagłówka to „⋯”, pozycja menu ma tygodnie w podmenu', async () => {
    localStorage.setItem('rd.weekMode', 'week')
    await mount(createElement(WeekPage))
    expect(q('week-copy')).toBeNull()
    expect(q('week-menu')!.textContent).toBe('⋯')
    await click('week-menu')
    await click('week-copy')
    expect(q('week-copy-next-1')).not.toBeNull()
    expect(q('week-copy-next-pick')).not.toBeNull()
  })
  it('komputer: przycisk „Skopiuj tydzień do…” w nagłówku', async () => {
    localStorage.setItem('rd.weekMode', 'week')
    await mount(createElement(WeekPage), false)
    expect(q('week-copy')!.textContent).toBe('Skopiuj tydzień do…')
    expect(q('week-menu')).toBeNull()
  })
  it('cele w jednej linii (trzy kolumny)', async () => {
    useData.setState({ rd: { ...useData.getState().rd, goals: { '2026-11': { study: 40, regen: 10, trading: 5 } } } } as never)
    vi.mocked(useGoalsView).mockReturnValue({
      view: { month: '2026-11', goals: { study: 40, regen: 10, trading: 5 }, previous: null, progress: { month: '2026-11', preliminary: 0, unknown: [], partial: [], study: { min: 600, goalMin: 2400 }, regen: { days: 3, goal: 10 }, trading: { clean: 1, goal: 5, extended: 0, outsidePlan: 0 } } },
      failed: false
    } as never)
    await mount(createElement(GoalsPanel, { month: '2026-11' }))
    expect(q('goals-rows')!.className).toContain('grid-cols-3')
    act(() => root?.unmount())
    await mount(createElement(GoalsPanel, { month: '2026-11' }), false)
    expect(q('goals-rows')!.className).not.toContain('grid-cols-3')
  })
  it('legenda paska energii: zwinięta pod „?”, rozwija się dotknięciem; na komputerze od razu', async () => {
    await mount(createElement(EnergyStripLegend))
    expect(q('week-energy-legend')).toBeNull()
    expect(q('week-energy-legend-toggle')).not.toBeNull()
    await click('week-energy-legend-toggle')
    expect(q('week-energy-legend')!.textContent).toContain('najsłabsza pula')
    await click('week-energy-legend-toggle')
    expect(q('week-energy-legend')).toBeNull()
    act(() => root?.unmount())
    await mount(createElement(EnergyStripLegend), false)
    expect(q('week-energy-legend')).not.toBeNull()
    expect(q('week-energy-legend-toggle')).toBeNull()
  })
})
