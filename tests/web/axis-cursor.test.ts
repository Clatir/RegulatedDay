// @vitest-environment jsdom
/**
 * Oś „Dziś” dla pasów B+ (D1030–D1032, T5710–T5719): kursor myszy nad osią (`Timeline.cursor` – minuta na siatce 5 min albo blok pod nim; nic w trakcie
 * wciśnięcia, przeciągania i po wyjściu), przytrzymany palcem kafelek telefonu (koniec bloku, póki trzymany) – menu po puszczeniu bez ruchu i chwyt
 * z przeciąganiem działają jak dotąd; pasy 1.24 przy osi tylko z `lanes` (D1032); kafelek bloku z przodu (`current`) na miękkim tle akcentu.
 */
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import { CompactContext } from '@renderer/components/compact'
import { Timeline, tileLook, type TimelineItem } from '@renderer/features/plan/Timeline'
import type { AxisPointer } from '@renderer/features/today/axisCursor'
import { HOLD_MS } from '@renderer/lib/usePressGesture'

let root: Root | null = null
let host: HTMLElement | null = null
const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  vi.useRealTimers()
})
afterAll(() => vi.restoreAllMocks())

function mount(node: ReactNode, compact = false): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** A pointer event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function pointer(target: EventTarget, type: string, y: number, o: { kind?: 'mouse' | 'touch'; buttons?: number; x?: number; to?: EventTarget } = {}): void {
  const kind = o.kind ?? 'mouse'
  const buttons = o.buttons ?? (kind === 'touch' && type !== 'pointerup' && type !== 'pointercancel' ? 1 : 0)
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: o.x ?? 50, clientY: y, button: 0, buttons, relatedTarget: o.to ?? null })
  Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: kind } })
  act(() => void target.dispatchEvent(e))
}
const hold = () => act(() => void vi.advanceTimersByTime(HOLD_MS))

const item: TimelineItem = { id: 'a', startMin: 600, endMin: 660, title: 'A', marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true }
const sample = (at: number, v: number) => ({ at, head: v, emotions: v, senses: v, body: v })
const TRACK: EnergyTrack = { samples: [sample(360, 90), sample(600, 60), sample(900, 40)], reserve: 30 }

function axis(o: { onMove?: (id: string, s: number) => void; onContext?: (id: string, at: { x: number; y: number }) => void; cursor?: (at: AxisPointer | null) => void; lanes?: boolean; current?: string | null; energy?: EnergyTrack | null; onCreate?: (min: number) => void }) {
  return createElement(Timeline, {
    items: [item],
    markers: [],
    selected: null,
    onSelect: () => undefined,
    onMove: o.onMove ?? (() => undefined),
    onResize: () => false,
    onContext: o.onContext,
    onCreate: o.onCreate,
    energy: o.energy ?? null,
    lanes: o.lanes,
    current: o.current,
    cursor: o.cursor ? { onMove: o.cursor } : undefined,
    from: 360,
    to: 1320
  } as Parameters<typeof Timeline>[0])
}
const ppm = () => Number(q('timeline-axis')!.dataset.ppm)

describe('kursor myszy nad osią (T5715)', () => {
  it('pusty kawałek osi – minuta pod myszą na siatce 5 min; nad kafelkiem – jego id; wyjście – null', () => {
    const cursor = vi.fn()
    mount(axis({ cursor }))
    const grid = q('timeline-axis')!
    // jsdom: the axis' top is 0 – 17:32 is (1052 − 360) × ppm px down; on the grid – 17:30.
    pointer(grid, 'pointermove', (1052 - 360) * ppm())
    expect(cursor).toHaveBeenLastCalledWith({ minute: 1050, blockId: null })
    pointer(q('block-a')!, 'pointermove', (630 - 360) * ppm())
    expect(cursor).toHaveBeenLastCalledWith({ minute: 630, blockId: 'a' })
    // React's `onPointerLeave` listens to `pointerout` towards an element outside.
    pointer(grid, 'pointerout', 0, { to: document.body })
    expect(cursor).toHaveBeenLastCalledWith(null)
  })

  it('z wciśniętym przyciskiem (przeciąganie, zakres nowego bloku) – null; palec – nic', () => {
    const cursor = vi.fn()
    mount(axis({ cursor, onCreate: () => undefined }))
    const grid = q('timeline-axis')!
    pointer(grid, 'pointermove', 300, { buttons: 1 })
    expect(cursor).toHaveBeenLastCalledWith(null)
    cursor.mockClear()
    pointer(grid, 'pointermove', 300, { kind: 'touch' })
    pointer(grid, 'pointerout', 300, { kind: 'touch', to: document.body })
    expect(cursor).not.toHaveBeenCalled()
  })

  it('poza osią minuta przycięta do jej zakresu', () => {
    const cursor = vi.fn()
    mount(axis({ cursor }))
    pointer(q('timeline-axis')!, 'pointermove', 5000 * ppm())
    expect(cursor).toHaveBeenLastCalledWith({ minute: 1320, blockId: null })
  })
})

describe('kursor osi – poprawki po przeglądzie 6a (T5853, T5858, T5859)', () => {
  const costed: TimelineItem = { ...item, cost: { costs: { head: 3, emotions: 1, senses: 1, body: 0 }, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: false, edit: true } }
  const timeline = (cursor: (at: AxisPointer | null) => void, o: { items?: TimelineItem[]; markers?: Parameters<typeof Timeline>[0]['markers'] } = {}) =>
    createElement(Timeline, {
      items: o.items ?? [item],
      markers: o.markers ?? [],
      selected: null,
      onSelect: () => undefined,
      onMove: () => undefined,
      onResize: () => false,
      onCosts: async () => true,
      energy: null,
      cursor: { onMove: cursor },
      from: 360,
      to: 1320
    } as Parameters<typeof Timeline>[0])
  /** jsdom has no `elementFromPoint` – the element the test says is under the pointer. */
  let under: Element | null = null
  beforeEach(() => {
    under = null
    Object.defineProperty(document, 'elementFromPoint', { value: () => under, configurable: true, writable: true })
  })
  afterEach(() => Reflect.deleteProperty(document, 'elementFromPoint'))
  const scrolled = (top: number) => {
    const axisEl = q('timeline-axis')!
    axisEl.getBoundingClientRect = () => ({ top, bottom: top + 2000, left: 0, right: 400, width: 400, height: 2000, x: 0, y: top, toJSON: () => ({}) }) as DOMRect
    // A scroll does not bubble – the axis listens to it in the capture of the window (any scrolled box).
    act(() => void host!.dispatchEvent(new Event('scroll')))
  }

  it('przewinięcie kółkiem pod nieruchomą myszą – kursor czyta oś w tym samym miejscu ekranu od nowa (blok, który tam wjechał); pod pasami albo poza osią – null (T5858)', () => {
    const cursor = vi.fn()
    mount(timeline(cursor))
    const y = (480 - 360) * ppm()
    pointer(q('timeline-axis')!, 'pointermove', y)
    expect(cursor).toHaveBeenLastCalledWith({ minute: 480, blockId: null })
    // Oś przewinięta o 2,5 h: pod myszą 10:30 – kafelek „a” (10:00–11:00).
    under = q('block-a')
    scrolled(-150 * ppm())
    expect(cursor).toHaveBeenLastCalledWith({ minute: 630, blockId: 'a' })
    // Pod mysz wjechały przyklejone pasy (element spoza osi) – pasy wracają do „teraz”; kolejne przewinięcie nic już nie czyta.
    under = document.body
    scrolled(-200 * ppm())
    expect(cursor).toHaveBeenLastCalledWith(null)
    cursor.mockClear()
    under = q('block-a')
    scrolled(-150 * ppm())
    expect(cursor).not.toHaveBeenCalled()
  })

  it('po wyjściu myszy z osi przewinięcie nic nie czyta (T5858)', () => {
    const cursor = vi.fn()
    mount(timeline(cursor))
    pointer(q('timeline-axis')!, 'pointermove', 100)
    pointer(q('timeline-axis')!, 'pointerout', 100, { to: document.body })
    cursor.mockClear()
    under = q('block-a')
    scrolled(-100)
    expect(cursor).not.toHaveBeenCalled()
  })

  it('ruch myszy w okienku kosztu kafelka (portal nad osią) nie steruje kursorem – null, nie przypadkowa godzina (T5859)', () => {
    const cursor = vi.fn()
    mount(timeline(cursor, { items: [costed] }))
    act(() => void q('block-a-cost')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
    const pop = q('cost-pop')!
    expect(q('timeline-axis')!.contains(pop)).toBe(false)
    cursor.mockClear()
    pointer(pop, 'pointermove', 400)
    expect(cursor).toHaveBeenCalledTimes(1)
    expect(cursor).toHaveBeenLastCalledWith(null)
  })

  it('chip „teraz” komputera: czytnik słyszy „teraz 11:40” (ukryte słowo w treści, nie aria-label na zwykłym span) (T5853)', () => {
    mount(timeline(vi.fn(), { markers: [{ at: 700, label: 'teraz 11:40', tone: 'lamp', now: true }] }))
    const chip = q('marker-now-chip')!
    expect(chip.getAttribute('aria-label')).toBeNull()
    expect(chip.querySelector('.sr-only')!.textContent).toBe('teraz ')
    expect(chip.textContent).toBe('teraz 11:40')
  })
})

describe('telefon: przytrzymanie kafelka (T5718) – menu i chwyt jak dotąd', () => {
  it('przytrzymanie bez ruchu: pasy dostają koniec bloku, puszczenie – menu (`onContext`) i powrót do teraz', () => {
    const cursor = vi.fn()
    const onContext = vi.fn()
    const onMove = vi.fn()
    mount(axis({ cursor, onContext, onMove }), true)
    pointer(q('block-a')!, 'pointerdown', 100, { kind: 'touch' })
    expect(cursor).not.toHaveBeenCalled()
    hold()
    expect(cursor).toHaveBeenLastCalledWith({ minute: 660, blockId: 'a', held: true })
    expect(q('block-a')!.getAttribute('data-held')).toBe('true')
    pointer(q('block-a')!, 'pointerup', 100, { kind: 'touch' })
    expect(onContext).toHaveBeenCalledWith('a', { x: 50, y: 100 })
    expect(onMove).not.toHaveBeenCalled()
    expect(cursor).toHaveBeenLastCalledWith(null)
  })

  it('przytrzymanie i ruch: pierwszy ruch zdejmuje kursor, blok idzie za palcem, upuszczenie zapisuje (`onMove`), bez menu', () => {
    const cursor = vi.fn()
    const onContext = vi.fn()
    const onMove = vi.fn()
    mount(axis({ cursor, onContext, onMove }), true)
    const tile = q('block-a')!
    pointer(tile, 'pointerdown', 100, { kind: 'touch' })
    hold()
    expect(cursor).toHaveBeenLastCalledWith({ minute: 660, blockId: 'a', held: true })
    pointer(tile, 'pointermove', 120, { kind: 'touch' })
    expect(cursor).toHaveBeenLastCalledWith(null)
    pointer(tile, 'pointermove', 155, { kind: 'touch' })
    pointer(tile, 'pointerup', 155, { kind: 'touch' })
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onMove.mock.calls[0]![0]).toBe('a')
    expect(onContext).not.toHaveBeenCalled()
  })

  it('ruch palca przed przytrzymaniem przewija – kursor nic nie dostaje', () => {
    const cursor = vi.fn()
    mount(axis({ cursor, onContext: () => undefined }), true)
    pointer(q('block-a')!, 'pointerdown', 100, { kind: 'touch' })
    pointer(q('block-a')!, 'pointermove', 140, { kind: 'touch' })
    hold()
    pointer(q('block-a')!, 'pointerup', 140, { kind: 'touch' })
    expect(cursor.mock.calls.filter(([at]) => at != null)).toEqual([])
  })
})

describe('pasy przy osi (D1032) i kafelek bloku z przodu (D1030)', () => {
  it('`lanes` false – bez pasów 1.24 przy osi, mimo energii; domyślnie – są', () => {
    mount(axis({ energy: TRACK, lanes: false }))
    expect(q('energy-track')).toBeNull()
    act(() => root!.render(createElement(CompactContext.Provider, { value: false }, axis({ energy: TRACK }))))
    expect(q('energy-track')).not.toBeNull()
  })

  it('blok z przodu – miękkie tło akcentu w obwódce akcentu; inny – panel z linią; pasek kategorii 4 px z lewej', () => {
    mount(axis({ current: 'a' }))
    const tile = q('block-a')!
    expect(tile.dataset.current).toBe('true')
    expect(tile.className).toContain('bg-accent-soft')
    expect(tile.className).toContain('border-accent')
    expect(tile.className).toContain('border-l-4')
    act(() => root!.render(createElement(CompactContext.Provider, { value: false }, axis({ current: null }))))
    expect(q('block-a')!.dataset.current).toBeUndefined()
    expect(q('block-a')!.className).toContain('bg-panel')
  })

  it('`tileLook`: miniony / zaparkowany na tle okna, z tekstem bez przygaszenia', () => {
    expect(tileLook(false, true)).toContain('bg-bg')
    expect(tileLook(false, false)).toContain('bg-panel')
    expect(tileLook(true, true)).toContain('bg-accent-soft')
    expect(tileLook(false, true)).not.toContain('opacity')
  })
})
