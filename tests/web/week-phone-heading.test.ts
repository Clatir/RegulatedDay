// @vitest-environment jsdom
/**
 * The phone's „3 dni” (D957, D980): a day's heading in two lines (the date with „dziś” and the type, one line of state – the regeneration and the minimum are in the day, not in the
 * heading) and a low tile that says its name, not the label of its cost (a taller one keeps it). The computer's column stays as it was.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { TileCost } from '@shared/model/blockCosts'
import { CompactContext } from '@renderer/components/compact'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { THREE_DAYS_PPM_DENSE, WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

const TODAY = '2026-11-18'
const NEXT = '2026-11-19'
const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
const cost: TileCost = { costs: { head: 3, emotions: 1, senses: 1, body: 0 }, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: false, edit: true }
const block = (id: string, startMin: number, endMin: number): HorizonBlock => ({ id, named, categoryId: 'analiza', startMin, endMin, state: 'planned', outsidePlan: false, background: false, cost })
const day = (date: string, o: Partial<HorizonDay>): HorizonDay => ({
  date,
  when: date === TODAY ? 'today' : 'future',
  read: 'full',
  dayType: 'zwykly',
  templateId: null,
  frozen: false,
  blocks: [],
  wakeMin: null,
  bedtimeMin: null,
  boundary: null,
  extensionMin: 0,
  regen: null,
  studyMin: 0,
  sessions: { clean: 0, extended: 0, outsidePlan: 0 },
  energy: null,
  budget: null,
  ...o
})
const DAYS = [day(TODAY, { boundary: 'open', regen: { towardMin: 30, requiredMin: 90, reached: false }, blocks: [block('low', 600, 630), block('mid', 660, 720), block('high', 780, 900)] }), day(NEXT, { regen: { towardMin: 0, requiredMin: 90, reached: false } })]

let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  removeEscape = installEscape()
})
afterAll(() => removeEscape?.())
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
  useUi.setState({ page: 'week', day: null, toasts: [] })
  Element.prototype.scrollIntoView = () => undefined
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  useData.setState({ view: null })
})
async function mount(compact: boolean, mode: 'week' | '3days' = '3days'): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const ppm = mode === 'week' ? WEEK_PPM : THREE_DAYS_PPM_DENSE
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(DayGrid, { days: DAYS, from: 360, to: 1320, ppm, mode, openCard: null, onCardOpened: () => undefined }))))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('nagłówek dnia w „3 dni” na telefonie (D980)', () => {
  it('data z „dziś” i typem w pierwszej linii, jedna linia stanu w drugiej; bez regeneracji i minimum', async () => {
    await mount(true)
    const head = q(`week-day-${TODAY}`)!
    expect([...head.children].map((c) => (c as HTMLElement).dataset.testid)).toEqual([`week-line1-${TODAY}`, `week-boundary-${TODAY}`])
    expect(q(`week-line1-${TODAY}`)!.textContent).toBe('śr 18.11dziśZwykły')
    expect(q(`week-boundary-${TODAY}`)!.textContent).toBe('granica w toku')
    expect(q(`week-regen-${TODAY}`)).toBeNull()
    expect(q(`week-regen-${NEXT}`)).toBeNull()
    // The rest is one tap away – and in the hint of the heading.
    expect(head.title).toContain('Regeneracja 30 min z minimum 90 min')
    // A day to come: the date and the type only.
    expect([...q(`week-day-${NEXT}`)!.children].map((c) => (c as HTMLElement).dataset.testid)).toEqual([`week-line1-${NEXT}`])
    expect(head.className).toContain('text-[12px]')
  })

  it('komputer i „Tydzień” na telefonie: nagłówek jak dotąd (regeneracja w nagłówku)', async () => {
    await mount(false)
    expect(q(`week-regen-${TODAY}`)).not.toBeNull()
    expect(q(`week-line1-${TODAY}`)).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    await mount(true, 'week')
    expect(q(`week-regen-${TODAY}`)).not.toBeNull()
    expect(q(`week-line1-${TODAY}`)).toBeNull()
  })
})

describe('kafelki w „3 dni” na telefonie: nazwa zamiast liczb kosztu na niskich (D957)', () => {
  const label = (id: string) => q(`week-block-${TODAY}-${id}-cost`)
  it('30 min (24 px) – sama nazwa; 60 i 120 min – koszt w rogu pod nazwą', async () => {
    await mount(true)
    expect(label('low')).toBeNull()
    expect(q(`week-block-${TODAY}-low`)!.querySelector('[data-tile-name]')!.textContent).toMatch(/^\p{L}/u)
    expect(label('mid')!.getAttribute('data-place')).toBe('corner')
    expect(label('high')!.getAttribute('data-place')).toBe('corner')
  })

  it('komputer: niski kafelek ma koszt w wierszu nazwy, jak dotąd', async () => {
    await mount(false)
    expect(label('low')!.getAttribute('data-place')).toBe('row')
  })

  it('„Tydzień” na telefonie (7 kolumn): niski kafelek – sama nazwa, wysoki (≥ 30 px) zostaje z kosztem w rogu', async () => {
    await mount(true, 'week')
    expect(label('low')).toBeNull()
    expect(label('high')!.getAttribute('data-place')).toBe('corner')
  })
})
