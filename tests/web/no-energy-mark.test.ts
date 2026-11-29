// @vitest-environment jsdom
/**
 * D661 in the window: the struck-through bolt on the label of a tile's cost (`TileCost.noEnergy`, `NoEnergyIcon`) – on the axis of „Dziś” (`Timeline`) and in
 * the columns of „Tydzień” (`DayGrid`): its words, its place before the mark „zmieniony” (D656), its room in the row of the hours (`costRoom`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { TileCost } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import { CHANGED_MARK, costRoom, NO_ENERGY_TEXT, ROOM_NO_ENERGY_PX } from '@renderer/features/plan/TileCost'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { WEEK_PPM } from '@renderer/features/week/weekLayout'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'

vi.mock('@renderer/features/plan/costSave', () => ({ saveTileCosts: vi.fn(async () => true) }))

const TODAY = '2026-11-18'
const C = (head: number, emotions = 1, senses = 1, body = 0): Costs => ({ head, emotions, senses, body })
const rd = rdFrom({})

let root: Root | null = null
let host: HTMLElement | null = null
let removeEscape: (() => void) | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  useUi.setState({ page: 'today', day: null, toasts: [] })
  useData.setState({ rd, templates: [], routines: [], view: { today: TODAY, allDay: [], computers: [], problems: [] } as unknown as DataView })
  Element.prototype.scrollIntoView = () => undefined
  removeEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  document.body.innerHTML = ''
  removeEscape?.()
  removeEscape = null
})
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const render = async (el: ReturnType<typeof createElement>) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(el))
}
const cost = (costs: Costs, o: Partial<TileCost> = {}): TileCost => ({ costs, base: C(3), own: true, edit: true, ...o })
const item = (id: string, c: TileCost, startMin: number): TimelineItem => ({ id, startMin, endMin: startMin + 60, title: `Blok ${id}`, marks: [], color: '#F2B66D', categoryId: 'analiza', background: false, movable: true, cost: c })
const axis = (items: TimelineItem[], changed?: string) =>
  render(createElement(Timeline, { items, markers: [], selected: null, onSelect: vi.fn(), onMove: vi.fn(), onCosts: vi.fn(async () => true), from: 6 * 60, to: 22 * 60, costChanged: () => changed }))

describe('ikonka „nie liczy się do energii” na kafelku (D661)', () => {
  it('„Dziś”: blok ze znacznikiem – ikonka ze słowami w `title`, słowa także na końcu `title` i `aria-label` napisu, `data-no-energy`; bez znacznika albo zaczęty – nic', async () => {
    await axis([item('ne', cost(C(2), { noEnergy: true }), 600), item('plain', cost(C(2), { noEnergy: false }), 720), item('begun', cost(C(2)), 840)])
    const icon = q('block-ne-cost-no-energy')!
    expect(icon).not.toBeNull()
    expect(icon.title).toBe('Nie liczy się do energii')
    expect(NO_ENERGY_TEXT).toBe('Nie liczy się do energii')
    expect(icon.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    const label = q('block-ne-cost')!
    expect(label.title.endsWith(' · Nie liczy się do energii')).toBe(true)
    expect(label.getAttribute('aria-label')!.endsWith(' · Nie liczy się do energii')).toBe(true)
    expect(label.getAttribute('data-no-energy')).toBe('true')
    expect(label.textContent).toBe('2 · 1 · 1 · 0')
    for (const id of ['plain', 'begun']) {
      expect(q(`block-${id}-cost-no-energy`), id).toBeNull()
      expect(q(`block-${id}-cost`)!.hasAttribute('data-no-energy'), id).toBe(false)
      expect(q(`block-${id}-cost`)!.title).not.toContain('Nie liczy się do energii')
    }
  })

  it('razem ze znakiem „zmieniony”: ikonka, potem „*”, potem liczby; tekst napisu bez zmian poza „*”; słowa po słowach „zmieniony”', async () => {
    await axis([item('ne', cost(C(5), { noEnergy: true }), 600)], 'Zmieniony – koszt inny niż w podkategorii')
    const label = q('block-ne-cost')!
    const icon = q('block-ne-cost-no-energy')!
    const mark = q('block-ne-cost-changed')!
    expect(icon.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(label.firstElementChild).toBe(icon)
    expect(label.textContent).toBe(`${CHANGED_MARK}5 · 1 · 1 · 0`)
    expect(label.title.endsWith('Zmieniony – koszt inny niż w podkategorii · Nie liczy się do energii')).toBe(true)
  })

  it('„Tydzień”: kolumna dnia pokazuje ikonkę przy bloku ze znacznikiem – i tylko przy nim', async () => {
    const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
    const block = (id: string, o: Partial<HorizonBlock>): HorizonBlock => ({ id, named, categoryId: 'analiza', startMin: 600, endMin: 660, state: 'planned', outsidePlan: false, background: false, ...o })
    const hDay: HorizonDay = {
      date: TODAY,
      when: 'today',
      read: 'full',
      dayType: null,
      templateId: null,
      frozen: false,
      blocks: [block('ne', { cost: cost(C(2), { noEnergy: true }) }), block('plain', { startMin: 700, endMin: 760, cost: cost(C(2)) })],
      wakeMin: null,
      bedtimeMin: null,
      boundary: null,
      extensionMin: 0,
      regen: null,
      studyMin: 0,
      sessions: { clean: 0, extended: 0, outsidePlan: 0 },
      energy: null,
      budget: null
    }
    await render(createElement(DayGrid, { days: [hDay], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    const icon = q(`week-block-${TODAY}-ne-cost-no-energy`)!
    expect(icon.title).toBe('Nie liczy się do energii')
    expect(q(`week-block-${TODAY}-ne-cost`)!.getAttribute('data-no-energy')).toBe('true')
    expect(q(`week-block-${TODAY}-plain-cost-no-energy`)).toBeNull()
  })

  it('przegląd 1: wiersz godzin kafelka „Dziś” i „Tygodnia” zostawia ikonce miejsce (`costRoom(…, noEnergy)` w obu wywołaniach)', async () => {
    const room = (el: Element | null | undefined) => parseFloat((el as HTMLElement).style.paddingRight)
    const hoursOf = (id: string) => Array.from(q(`block-${id}`)!.querySelectorAll<HTMLElement>('div')).find((d) => d.style.paddingRight !== '')
    await axis([item('ne', cost(C(2), { noEnergy: true }), 600), item('plain', cost(C(2), { noEnergy: false }), 720)])
    expect(room(hoursOf('ne')) - room(hoursOf('plain'))).toBe(ROOM_NO_ENERGY_PX)
    act(() => root!.unmount())
    const named = { categoryId: 'analiza', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
    const block = (id: string, startMin: number, c: TileCost): HorizonBlock => ({ id, named, categoryId: 'analiza', startMin, endMin: startMin + 60, state: 'planned', outsidePlan: false, background: false, cost: c })
    const hDay = { date: TODAY, when: 'today', read: 'full', dayType: null, templateId: null, frozen: false, blocks: [block('ne', 600, cost(C(2), { noEnergy: true })), block('plain', 720, cost(C(2)))], wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null } as HorizonDay
    await render(createElement(DayGrid, { days: [hDay], from: 360, to: 1320, ppm: WEEK_PPM, mode: 'week', openCard: null, onCardOpened: () => undefined }))
    expect(room(q(`week-hours-${TODAY}-ne`)) - room(q(`week-hours-${TODAY}-plain`))).toBe(ROOM_NO_ENERGY_PX)
  })

  it('przegląd 1: napis bez okienka (dzień miniony) z ikonką – obraz ze słowami (`role="img"`), żeby czytnik ekranu przeczytał `aria-label`', async () => {
    await axis([item('ne', cost(C(2), { noEnergy: true, edit: false }), 600), item('plain', cost(C(2), { edit: false }), 720)])
    expect(q('block-ne-cost')!.getAttribute('role')).toBe('img')
    expect(q('block-ne-cost')!.getAttribute('aria-label')!.endsWith(NO_ENERGY_TEXT)).toBe(true)
    expect(q('block-plain-cost')!.hasAttribute('role')).toBe(false)
  })

  it('miejsce w wierszu godzin: z ikonką szerzej o `ROOM_NO_ENERGY_PX`, także razem ze znakiem „zmieniony”', () => {
    expect(ROOM_NO_ENERGY_PX).toBe(12)
    expect(costRoom(false, C(3), false, true) - costRoom(false, C(3))).toBe(ROOM_NO_ENERGY_PX)
    expect(costRoom(true, C(-100, -100, -100, -100), false, true) - costRoom(true, C(-100, -100, -100, -100))).toBe(ROOM_NO_ENERGY_PX)
    expect(costRoom(false, C(3), true, true) - costRoom(false, C(3), true)).toBe(ROOM_NO_ENERGY_PX)
    expect(costRoom(false, C(3), true, true) - costRoom(false, C(3))).toBe(8 + ROOM_NO_ENERGY_PX)
  })
})
