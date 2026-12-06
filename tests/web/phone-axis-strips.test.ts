// @vitest-environment jsdom
/**
 * The phone's „Dziś” (D957, D958, D973, D978, D1020): the bars of the cost, the short words of the budget's line, and the Timeline with `phone` – blocks at once are
 * a group tile with a row for each (a tap opens it; the strips of D977 and their line „w tle: …” are gone, T5615), a computer's Timeline keeps its tiles side by side.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { daySummaryShort } from '@renderer/features/plan/dayItems'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { barHeight, BARS_ROOM_PX } from '@renderer/features/plan/TileCostBars'
import { ROOM_MARK_PX, ROOM_NO_ENERGY_PX } from '@renderer/features/plan/TileCost'
import type { TileCost } from '@shared/model/blockCosts'
import type { DayModel } from '@renderer/store/day'

describe('słupki kosztu (D973)', () => {
  it('the bar grows with the cost: 3 px at 0, 14 px from 9; a regeneration as tall as its size', () => {
    expect(barHeight(0)).toBe(3)
    expect(barHeight(9)).toBe(14)
    expect(barHeight(30)).toBe(14)
    expect(barHeight(3)).toBeGreaterThan(barHeight(0))
    expect(barHeight(3)).toBeLessThan(barHeight(9))
    expect(barHeight(-3)).toBe(barHeight(3))
  })
})

describe('daySummaryShort (D978)', () => {
  const model = (used: number, limit: number, regen: number, pool: number, unreachable = false) =>
    ({ state: { budgetUsedMin: used, budget: { forecastMin: 0, limitMin: limit }, regen: { requiredMin: regen }, hardEnd: { unreachable }, pool: { min: pool } } }) as unknown as DayModel
  it('„2 z 9 h · regen. 1 h 30 · proj. 4 h”', () => {
    expect(daySummaryShort(model(120, 540, 90, 240))).toEqual(['2 z 9 h', 'regen. 1 h 30', 'proj. 4 h'])
  })
  it('„h” przy budżecie tylko, gdy obie liczby są pełnymi godzinami: 120 z 570 min → „2 h z 9 h 30”', () => {
    expect(daySummaryShort(model(120, 570, 60, 60))[0]).toBe('2 h z 9 h 30')
    expect(daySummaryShort(model(120, 540, 60, 60))[0]).toBe('2 z 9 h')
  })
  it('użyte 0 → „0” (bez „min”), także przy limicie niepełnych godzin', () => {
    expect(daySummaryShort(model(0, 570, 60, 60))[0]).toBe('0 z 9 h 30')
  })
  it('minutes and not whole hours keep their unit; the pool is left out when the hard end is out of reach', () => {
    expect(daySummaryShort(model(150, 540, 45, 0, true))).toEqual(['2 h 30 z 9 h', 'regen. 45 min'])
    expect(daySummaryShort(model(0, 540, 60, 15))).toEqual(['0 z 9 h', 'regen. 1 h', 'proj. 15 min'])
  })
})

describe('Timeline phone (D973, D1020)', () => {
  let root: Root | null = null
  const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
  beforeAll(() => void ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true))
  beforeEach(() => {
    for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
  })
  afterEach(() => {
    for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
  })
  const item = (id: string, title: string, startMin: number, endMin: number, background: boolean): TimelineItem => ({ id, title, startMin, endMin, marks: [], color: '#F2B66D', categoryId: 'inne', background })
  const items = [item('front', 'Analiza', 555, 675, false), item('bg', 'Pranie', 555, 585, true)]
  const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  async function render(phone: boolean, onSelect = vi.fn()): Promise<void> {
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Timeline, { items, markers: [], selected: null, onSelect, from: 8 * 60, to: 13 * 60, phone })))
  }

  it('D1020 (zastępuje pasek D977): blok w tle i blok z przodu to wiersze kafelka grupy; dotknięcie wiersza otwiera jego blok', async () => {
    const onSelect = vi.fn()
    await render(true, onSelect)
    expect(q('block-bg-strip')).toBeNull()
    expect(q('block-front-back')).toBeNull()
    expect(q('group-front')).not.toBeNull()
    expect(q('block-front')!.dataset.groupRow).toBe('0')
    const row = q('block-bg')!
    expect(row.dataset.groupRow).toBe('1')
    act(() => void row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
    expect(onSelect).toHaveBeenCalledWith('bg', { ctrl: false, shift: false })
  })

  it('D1020: blok z przodu przeciągany wychodzi z grupy (ten sam element) – blok w tle zostaje sam, kafelkiem na całą szerokość', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const moving = [{ ...items[0]!, movable: true }, items[1]!]
    await act(async () => root!.render(createElement(Timeline, { items: moving, markers: [], selected: null, onSelect: vi.fn(), onMove: () => undefined, from: 8 * 60, to: 13 * 60, phone: true })))
    const front = q('block-front')!
    const ptr = (type: string, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: y, button: 0, buttons: 1 })
      Object.defineProperty(e, 'pointerId', { value: 1 })
      act(() => void front.dispatchEvent(e))
    }
    ptr('pointerdown', 100)
    ptr('pointermove', 180)
    expect(q('drag-hours')).not.toBeNull()
    expect(q('block-front')).toBe(front)
    expect(front.dataset.groupRow).toBeUndefined()
    expect(q('group-front')).toBeNull()
    expect(q('block-bg')!.dataset.groupRow).toBeUndefined()
    expect(q('block-bg')!.getAttribute('data-lane')).toBeNull()
    ptr('pointerup', 180)
  })

  it('przeciągany blok z przodu: pasy pozostałych liczone bez niego – blok rozsunięty na jego stare miejsce ma całą szerokość', async () => {
    // A 10–11 in front, B 9–10; A held and dragged up to 9:00, B pushed to 10–11 (where A stood): B is alone there – the whole width.
    const list = [{ ...item('a', 'A', 600, 660, false), movable: true }, item('b', 'B', 540, 600, false)]
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const render = (its: TimelineItem[]) => act(async () => root!.render(createElement(Timeline, { items: its, markers: [], selected: null, onSelect: vi.fn(), onMove: () => undefined, from: 8 * 60, to: 13 * 60, phone: true })))
    await render(list)
    const a = q('block-a')!
    const ptr = (type: string, y: number) => {
      const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 50, clientY: y, button: 0, buttons: 1 })
      Object.defineProperty(e, 'pointerId', { value: 1 })
      act(() => void a.dispatchEvent(e))
    }
    ptr('pointerdown', 100)
    ptr('pointermove', 20)
    await render([list[0]!, item('b', 'B', 600, 660, false)])
    expect(q('block-b')!.getAttribute('data-lane'), 'B stands alone: no shared lanes').toBeNull()
    ptr('pointerup', 20)
  })

  it('D1020: łańcuch nakładań to jedna grupa (wiersz na każdy blok); blok daleko od niej – zwykły kafelek na całą szerokość', async () => {
    const list = [item('f', 'Przód', 540, 660, false), item('b1', 'Pierwsze', 570, 630, true), item('b2', 'Drugie', 600, 690, true), item('z', 'Później', 720, 780, false)]
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Timeline, { items: list, markers: [], selected: null, onSelect: vi.fn(), from: 8 * 60, to: 14 * 60, phone: true })))
    expect(q('group-f')!.dataset.group).toBe('f b1 b2')
    expect(['f', 'b1', 'b2'].map((id) => q(`block-${id}`)!.dataset.groupRow)).toEqual(['0', '1', '2'])
    expect(q('block-z')!.dataset.groupRow).toBeUndefined()
    expect(q('block-z')!.style.width).toBe('calc(100% - 0px)')
  })

  it('pasek grupy, która się nie mieści: dotknięcie po ruchu palca (≥ progu przeciągnięcia) nic nie otwiera; bez ruchu – otwiera arkusz', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const tight = [item('front', 'Analiza', 555, 615, false), items[1]!]
    await act(async () => root!.render(createElement(Timeline, { items: tight, markers: [], selected: null, onSelect: vi.fn(), from: 8 * 60, to: 13 * 60, phone: true })))
    const strip = q('group-strip-front')!
    const down = (y: number) => act(() => void strip.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 10, clientY: y })))
    const click = (y: number) => act(() => void strip.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: 10, clientY: y })))
    down(100)
    click(160)
    expect(q('parallel-sheet')).toBeNull()
    down(100)
    click(101)
    expect(q('parallel-sheet')).not.toBeNull()
  })

  it('słupki kosztu wiersza: pole obok paska mini-osi liczy też znak „zmieniony” i ikonkę „nie liczy się” (D973, przegląd r2)', async () => {
    const cost = (noEnergy: boolean) => ({ costs: { head: 9, emotions: 3, senses: 3, body: 3 }, edit: false, own: false, ...(noEnergy ? { noEnergy: true } : {}) }) as unknown as TileCost
    const mount = async (front: TimelineItem, changed?: string) => {
      const host = document.createElement('div')
      document.body.append(host)
      root = createRoot(host)
      await act(async () => root!.render(createElement(Timeline, { items: [front, items[1]!], markers: [], selected: null, onSelect: vi.fn(), from: 8 * 60, to: 13 * 60, phone: true, costChanged: () => changed })))
    }
    await mount({ ...items[0]!, cost: cost(false) })
    expect(q('block-front-cost')!.getAttribute('data-place')).toBe('bars')
    expect(q('block-front-sub')!.style.paddingRight).toBe(`${BARS_ROOM_PX}px`)
    act(() => root?.unmount())
    document.body.innerHTML = ''
    await mount({ ...items[0]!, cost: cost(true) }, 'zmieniony')
    expect(q('block-front-sub')!.style.paddingRight).toBe(`${BARS_ROOM_PX + ROOM_MARK_PX + ROOM_NO_ENERGY_PX}px`)
  })

  it('a computer\'s Timeline keeps both as tiles side by side', async () => {
    await render(false)
    expect(q('block-bg')).not.toBeNull()
    expect(q('block-bg-strip')).toBeNull()
    expect(q('block-front')!.getAttribute('data-lane')).toBe('1/2')
  })
})
