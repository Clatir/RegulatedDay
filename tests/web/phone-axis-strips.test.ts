// @vitest-environment jsdom
/**
 * The phone's „Dziś” (D957, D958, D973, D977, D978): the layout of the strips of the background (`phoneLayout`), the words of the line „w tle: …”, the bars of the cost, the
 * short words of the budget's line, and the Timeline with `phone` – a block in the background is a strip (a tap opens it), a computer's Timeline keeps its tiles.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { behindText, phoneLayout, type StripSpan } from '@renderer/features/plan/axisStrips'
import { daySummaryShort } from '@renderer/features/plan/dayItems'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { barHeight, BARS_ROOM_PX } from '@renderer/features/plan/TileCostBars'
import { ROOM_MARK_PX, ROOM_NO_ENERGY_PX } from '@renderer/features/plan/TileCost'
import type { TileCost } from '@shared/model/blockCosts'
import type { DayModel } from '@renderer/store/day'

const span = (id: string, startMin: number, endMin: number, background = false): StripSpan => ({ id, startMin, endMin, background })

describe('phoneLayout (D973, D977)', () => {
  it('a block in the background of a block in front is a strip; the block in front keeps the whole width', () => {
    const l = phoneLayout([span('front', 555, 675), span('bg', 555, 585, true)])
    expect(l.strips.get('bg')).toEqual({ lane: 0, lanes: 1 })
    expect(l.tiles.get('front')).toEqual({ lane: 0, lanes: 1 })
    expect(l.tiles.has('bg')).toBe(false)
    expect(l.behind.get('front')).toEqual(['bg'])
  })

  it('several at once: strips side by side in the order of their starts; a strip that starts where another ends shares its lane', () => {
    const l = phoneLayout([span('front', 540, 660), span('b', 570, 600, true), span('a', 540, 570, true), span('c', 570, 630, true)])
    expect(l.strips.get('a')).toEqual({ lane: 0, lanes: 2 })
    expect(l.strips.get('b')).toEqual({ lane: 0, lanes: 2 })
    expect(l.strips.get('c')).toEqual({ lane: 1, lanes: 2 })
    expect(l.behind.get('front')).toEqual(['a', 'b', 'c'])
  })

  it('a cluster with no block in front stays as it is (side by side); a block in the background no block in front overlaps is a tile', () => {
    const all = phoneLayout([span('a', 540, 600, true), span('b', 570, 630, true)])
    expect(all.strips.size).toBe(0)
    expect([...all.tiles.values()].map((t) => t.lanes)).toEqual([2, 2])
    // front 9:00–10:00, bg1 9:30–10:30 (behind it), bg2 10:15–11:00 (behind only bg1): bg2 is a tile of its own, the whole width.
    const chain = phoneLayout([span('front', 540, 600), span('bg1', 570, 630, true), span('bg2', 615, 660, true)])
    expect(chain.strips.has('bg1')).toBe(true)
    expect(chain.strips.has('bg2')).toBe(false)
    expect(chain.tiles.get('bg2')).toEqual({ lane: 0, lanes: 1 })
    expect(chain.behind.get('front')).toEqual(['bg1'])
  })

  it('a short block counts as `minMin` long: a block of 5 min in the background of a front one still overlaps by the room it covers', () => {
    const l = phoneLayout([span('front', 540, 600), span('bg', 599, 604, true)], 20)
    expect(l.strips.has('bg')).toBe(true)
    const apart = phoneLayout([span('front', 540, 600), span('bg', 610, 615, true)], 0)
    expect(apart.strips.size).toBe(0)
    expect(apart.tiles.get('bg')).toEqual({ lane: 0, lanes: 1 })
  })

  it('two blocks in front that collide keep their lanes (the strips stand over the first lane)', () => {
    const l = phoneLayout([span('f1', 540, 600), span('f2', 560, 620), span('bg', 540, 570, true)])
    expect(l.tiles.get('f1')!.lanes).toBe(2)
    expect(l.tiles.get('f2')!.lanes).toBe(2)
    expect(l.behind.get('f1')).toEqual(['bg'])
    expect(l.behind.get('f2')).toEqual(['bg'])
  })
})

describe('phoneLayout: kafelek nad paskiem (D977)', () => {
  it('blok w tle, który nachodzi tylko na pasek (nie na blok z przodu), zostaje kafelkiem, ale zostawia strefę pasków wolną (`nearStrip`)', () => {
    const l = phoneLayout([span('f', 540, 600), span('b1', 570, 630, true), span('b2', 600, 660, true)])
    expect(l.strips.has('b1')).toBe(true)
    expect(l.tiles.has('b2')).toBe(true)
    expect(l.nearStrip.has('b2')).toBe(true)
    expect(l.nearStrip.has('f')).toBe(true)
    expect(l.behind.has('b2')).toBe(false)
    // A tile far from the strips keeps its whole width.
    const apart = phoneLayout([span('f', 540, 600), span('b1', 570, 630, true), span('later', 660, 720)])
    expect(apart.nearStrip.has('later')).toBe(false)
  })
})

describe('behindText (D977)', () => {
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  it('one block – its name; two and more – how many, the latest end', () => {
    expect(behindText(['Pranie w tle'], 585, clock)).toBe('w tle: Pranie w tle · do 09:45')
    expect(behindText(['Pranie', 'Zmywarka'], 600, clock)).toBe('w tle: 2 bloki · do 10:00')
    expect(behindText(['a', 'b', 'c', 'd', 'e'], 660, clock)).toBe('w tle: 5 bloków · do 11:00')
    expect(behindText(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'], 660, clock)).toBe('w tle: 12 bloków · do 11:00')
    expect(behindText(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v'], 660, clock)).toBe('w tle: 22 bloki · do 11:00')
  })
})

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
