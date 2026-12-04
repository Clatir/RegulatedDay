// @vitest-environment jsdom
/**
 * D898, D899: the phone's „Gęstość”. „Gęsta” (inside the phone's window only): the axis 44 px an hour – the tiles, the drags and the drops count
 * with the one scale –, the strip of the pools 34 px, the tiles tighter (padding 3 px 8 px, the name 12 px, a tile lower than 32 px one line);
 * „Zwykła” and every computer – as before (66 px an hour, 63 px, the usual tiles).
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import { CompactContext } from '@renderer/components/compact'
import { EnergyLanes, LANE_WIDTH, laneLeft, LANES_DENSE, LANES_NORMAL, LANES_WIDTH, nowChipBox, NOW_CHIP_HEIGHT } from '@renderer/features/plan/EnergyLanes'
import { draggedEnd, draggedStart, draggedTopStart, PPM, Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { HOLD_MS, TOUCH_EDGE_DENSE_PX, TOUCH_EDGE_PX, touchEdgeAt } from '@renderer/lib/usePressGesture'
import { PPM_DENSE, PPM_NORMAL, useDensity, usePpm } from '@renderer/store/density'

let root: Root | null = null
let host: HTMLElement | null = null
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  for (const name of ['setPointerCapture', 'releasePointerCapture']) Object.defineProperty(Element.prototype, name, { value: () => undefined, configurable: true, writable: true })
  useDensity.setState({ density: 'normal' })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  vi.useRealTimers()
})

function mount(node: ReactNode, compact = true): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
function touch(target: EventTarget, type: string, x: number, y: number): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'touch' } })
  act(() => void target.dispatchEvent(e))
}

const item = (o: Partial<TimelineItem> & { id: string; startMin: number; endMin: number }): TimelineItem => ({ title: 'Raport', marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true, ...o })
const axis = (items: TimelineItem[], extra: Partial<Parameters<typeof Timeline>[0]> = {}) =>
  createElement(Timeline, { items, markers: [], selected: null, onSelect: () => undefined, from: 360, to: 1320, ...extra } as Parameters<typeof Timeline>[0])
const dense = () => useDensity.setState({ density: 'dense' })

function Scale() {
  return createElement('span', { 'data-testid': 'scale' }, String(usePpm()))
}

describe('skala osi (D898)', () => {
  it('„Gęsta” w oknie telefonu: 44 px na godzinę; „Zwykła” i komputer: 66 px (1,1)', () => {
    expect(PPM_DENSE).toBeCloseTo(44 / 60, 10)
    expect(PPM).toBe(1.1)
    expect(PPM_NORMAL).toBe(1.1)
    mount(createElement(Scale))
    expect(q('scale')!.textContent).toBe('1.1')
    act(() => dense())
    expect(q('scale')!.textContent).toBe(String(44 / 60))
    act(() => useDensity.setState({ density: 'normal' }))
    expect(q('scale')!.textContent).toBe('1.1')
    // A computer's window (no `CompactContext`) is never dense, whatever the store says.
    act(() => root!.unmount())
    host!.remove()
    dense()
    mount(createElement(Scale), false)
    expect(q('scale')!.textContent).toBe('1.1')
  })

  it('przeciąganie liczy tą samą skalą: dy w pikselach → minuty (domyślnie 1,1, na telefonie „Gęsta” 44/60)', () => {
    expect(draggedStart(600, 33)).toBe(630)
    expect(draggedStart(600, 22, PPM_DENSE)).toBe(630)
    expect(draggedStart(600, -44, PPM_DENSE)).toBe(540)
    expect(draggedEnd(600, 660, 22, {}, PPM_DENSE)).toBe(690)
    expect(draggedEnd(600, 660, 33)).toBe(690)
    expect(draggedTopStart(600, 660, -22, PPM_DENSE)).toBe(570)
    expect(draggedTopStart(600, 660, -33)).toBe(570)
  })

  it('oś w „Gęstej”: wysokość doby, `data-ppm` (czyta go upuszczenie z zewnątrz), kafelek godziny ≈ 43 px; „Zwykła” – 66 px', () => {
    mount(axis([item({ id: 'a', startMin: 600, endMin: 660 })]))
    const axisEl = () => q('timeline-axis')!
    expect(axisEl().dataset.ppm).toBe('1.1')
    expect(axisEl().style.height).toBe(`${16 * 60 * 1.1}px`)
    expect(q('block-a')!.style.height).toBe('65px')
    act(() => dense())
    expect(Number(axisEl().dataset.ppm)).toBeCloseTo(44 / 60, 10)
    expect(parseFloat(axisEl().style.height)).toBeCloseTo(16 * 44, 6)
    expect(parseFloat(q('block-a')!.style.top)).toBeCloseTo(240 * (44 / 60), 6)
    expect(parseFloat(q('block-a')!.style.height)).toBeCloseTo(43, 6)
    act(() => useDensity.setState({ density: 'normal' }))
    expect(axisEl().dataset.ppm).toBe('1.1')
    expect(q('block-a')!.style.height).toBe('65px')
  })

  it('przeciągnięcie bloku palcem w „Gęstej”: 55 px = 75 min (nie 50); w „Zwykłej” 55 px = 50 min', () => {
    const onMove = vi.fn()
    for (const [d, minutes] of [['dense', 75], ['normal', 50]] as const) {
      onMove.mockClear()
      useDensity.setState({ density: d })
      mount(axis([item({ id: 'a', startMin: 600, endMin: 660 })], { onMove }))
      const tile = q('block-a')!
      touch(tile, 'pointerdown', 50, 100)
      act(() => void vi.advanceTimersByTime(HOLD_MS))
      touch(tile, 'pointermove', 50, 120)
      touch(tile, 'pointermove', 50, 155)
      touch(tile, 'pointerup', 50, 155)
      expect(onMove, d).toHaveBeenCalledWith('a', 600 + minutes)
      act(() => root!.unmount())
      host!.remove()
    }
    root = null
  })
})

describe('kafelki w „Gęstej” (D898)', () => {
  it('odstęp 3 px 8 px, nazwa 12 px; niski kafelek (< 32 px) – nazwa i godzina w jednym wierszu, wyższy – godziny pod nazwą', () => {
    // 20 min = 14.7 px (drawn 20 px), 60 min = 43 px.
    mount(axis([item({ id: 'low', startMin: 600, endMin: 620 }), item({ id: 'tall', startMin: 700, endMin: 760 })]))
    expect(q('block-tall')!.className).toContain('px-1.5')
    act(() => dense())
    const tall = q('block-tall')!
    expect(tall.className).toContain('px-2')
    expect(tall.className).toContain('py-[3px]')
    expect(tall.className).not.toContain('px-1.5')
    expect(q('block-tall-row')!.className).toContain('text-[12px]')
    expect(q('block-tall-row')!.className).not.toContain('pt-0.5')
    // The tall tile has its hours under the name; the low one – the hour in the name's row.
    expect(tall.textContent).toContain('11:40–12:40')
    const low = q('block-low')!
    expect(low.className).toContain('py-0.5')
    expect(low.textContent).toBe('10:00Raport')
    expect(q('block-low-row')!.textContent).toBe('10:00Raport')
  })

  it('próg niskiego kafelka: poniżej 35 px (dwie linie z marginesem się nie mieszczą) jedna linia, od 35 px – dwie (w „Zwykłej” próg 34 px)', () => {
    mount(axis([item({ id: 'a', startMin: 600, endMin: 650 }), item({ id: 'b', startMin: 700, endMin: 745 })]))
    act(() => dense())
    // 50 min × 44/60 − 1 = 35.7 px: two lines. 45 min × 44/60 − 1 = 32 px: one.
    expect(q('block-a')!.textContent).toContain('10:00–10:50')
    expect(q('block-b')!.textContent).toBe('11:40Raport')
  })

  it('strefa brzegu dotyku (D902): 16 px w „Gęstej”, 24 px w „Zwykłej” – blok ~45 min (kafelek 32 px) rozciąga się palcem tylko w „Gęstej”', () => {
    const both = { top: true, end: true }
    expect(TOUCH_EDGE_DENSE_PX).toBe(16)
    expect(TOUCH_EDGE_PX).toBe(24)
    expect(touchEdgeAt(20, 32, both)).toBeNull()
    expect(touchEdgeAt(20, 32, both, TOUCH_EDGE_DENSE_PX)).toBe('end')
    expect(touchEdgeAt(15, 32, both, TOUCH_EDGE_DENSE_PX)).toBeNull()
    expect(touchEdgeAt(5, 48, both, TOUCH_EDGE_DENSE_PX)).toBe('top')
    for (const [d, edge] of [['dense', true], ['normal', false]] as const) {
      useDensity.setState({ density: d })
      const onResize = vi.fn(() => false as const)
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
        const h = this.getAttribute('data-testid') === 'block-a' ? 32 : 0
        return { left: 0, top: 0, width: h ? 200 : 0, height: h, right: h ? 200 : 0, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect
      })
      mount(axis([item({ id: 'a', startMin: 600, endMin: 645 })], { onResize, onMove: () => undefined }))
      touch(q('block-a')!, 'pointerdown', 50, 24)
      act(() => void vi.advanceTimersByTime(HOLD_MS))
      touch(q('block-a')!, 'pointermove', 50, 40)
      touch(q('block-a')!, 'pointermove', 50, 62)
      expect(q('edge-hint') != null, d).toBe(edge)
      touch(q('block-a')!, 'pointerup', 50, 62)
      expect(onResize.mock.calls.length > 0, d).toBe(edge)
      act(() => root!.unmount())
      host!.remove()
      vi.restoreAllMocks()
    }
    root = null
  })

  it('komputer (bez okna telefonu) i „Zwykła”: kafelek jak był', () => {
    dense()
    mount(axis([item({ id: 'a', startMin: 600, endMin: 660 })]), false)
    expect(q('block-a')!.className).toContain('px-1.5')
    expect(q('block-a')!.className).not.toContain('py-[3px]')
    expect(q('timeline-axis')!.dataset.ppm).toBe('1.1')
  })
})

describe('pas pul w „Gęstej” (D898)', () => {
  const t: EnergyTrack = { samples: [{ at: 360, head: 100, emotions: 50, senses: 20, body: 80 }, { at: 420, head: 40, emotions: 50, senses: 60, body: 40 }], reserve: 30 }
  const lanes = (nowAt: number | null = null) => mount(createElement(EnergyLanes, { track: t, lo: 360, ppm: 1, height: 60, nowAt, nowColor: '#EEE3D6' }))

  it('miary: 63 px (4 × 12 + 5 × 3) w „Zwykłej”, 34 px (4 × 6 + 5 × 2) w „Gęstej”', () => {
    expect(LANES_NORMAL).toEqual({ width: LANES_WIDTH, lane: LANE_WIDTH, gap: 3 })
    expect(LANES_NORMAL.width).toBe(4 * LANES_NORMAL.lane + 5 * LANES_NORMAL.gap)
    expect(LANES_DENSE.width).toBe(34)
    expect(LANES_DENSE.width).toBe(4 * LANES_DENSE.lane + 5 * LANES_DENSE.gap)
    expect(laneLeft(3) + LANE_WIDTH + 3).toBe(63)
    expect(laneLeft(3, LANES_DENSE) + LANES_DENSE.lane + LANES_DENSE.gap).toBe(34)
  })

  it('kolumna 34 px i pasy 6 px na telefonie „Gęsta”; „Zwykła” i komputer – 63 px', () => {
    lanes()
    expect(q('energy-track')!.style.width).toBe('63px')
    act(() => dense())
    expect(q('energy-track')!.style.width).toBe('34px')
    expect(q('energy-track')!.querySelector('svg')!.getAttribute('width')).toBe('34')
    const bar = q('energy-bar-head')!.getAttribute('d')!
    // The head's lane: from its left edge (2) 6 px wide at the full value (100).
    expect(bar).toContain('2.0,')
    expect(bar).toContain('8.0,')
    act(() => root!.unmount())
    host!.remove()
    mount(createElement(EnergyLanes, { track: t, lo: 360, ppm: 1, height: 60, nowAt: null, nowColor: '#EEE3D6' }), false)
    expect(q('energy-track')!.style.width).toBe('63px')
  })

  it('liczby przy „teraz” w „Gęstej”: na zmianę nad linią i pod nią, 14 px szerokie, w obrębie kolumny, żadne dwie w jednym rzędzie się nie stykają', () => {
    const boxes = [0, 1, 2, 3].map((i) => nowChipBox(i, 100, LANES_DENSE))
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.left + b.width).toBeLessThanOrEqual(34)
      expect(b.height).toBe(NOW_CHIP_HEIGHT)
    }
    expect(boxes[0]!.top + NOW_CHIP_HEIGHT).toBe(100)
    expect(boxes[2]!.top + NOW_CHIP_HEIGHT).toBe(100)
    expect(boxes[1]!.top).toBe(100)
    expect(boxes[3]!.top).toBe(100)
    expect(boxes[0]!.left + boxes[0]!.width).toBeLessThanOrEqual(boxes[2]!.left)
    expect(boxes[1]!.left + boxes[1]!.width).toBeLessThanOrEqual(boxes[3]!.left)
    // „Zwykła”: centred on the line, 14 px, as before.
    expect(nowChipBox(1, 100, LANES_NORMAL)).toEqual({ top: 100 - NOW_CHIP_HEIGHT / 2, height: NOW_CHIP_HEIGHT, left: laneLeft(1) - 1, width: LANE_WIDTH + 2 })
    lanes(390)
    act(() => dense())
    expect(q('energy-now-head')!.style.top).toBe(`${30 - NOW_CHIP_HEIGHT}px`)
    expect(q('energy-now-emotions')!.style.top).toBe('30px')
  })
})
