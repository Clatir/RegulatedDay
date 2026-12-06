// @vitest-environment jsdom
/**
 * D1020, D1022, D1023, D1025 (telefon, „Dziś”): bloki, które na siebie nachodzą, są kafelkiem grupy „N naraz · od–do” z wierszem na każdy blok (z przodu pierwszy,
 * „z przodu” / „w tle”, pasek mini-osi); gdy wiersze się nie mieszczą – kafelek bloku z przodu i pasek 36 px z liczbą pozostałych, który otwiera arkusz. Wiersz działa
 * jak kafelek: dotknięcie – panel, przytrzymanie – chwyt (przesunięty – blok wychodzi z grupy, ten sam element), puszczenie bez ruchu – menu. „Na pierwszy plan” tylko
 * przy bloku biegnącym w tle grupy z przodu. Komputer – pasy obok siebie jak dotąd.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DragPreview } from '@shared/engine/groupDrag'
import type { ReserveCause } from '@shared/engine/reserveCause'
import type { TileCost } from '@shared/model/blockCosts'
import { CompactContext } from '@renderer/components/compact'
import { GROUP_STRIP_PX } from '@renderer/features/plan/phoneGroups'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { installEscape } from '@renderer/lib/escape'
import { HOLD_MS } from '@renderer/lib/usePressGesture'

let root: Root | null = null
let host: HTMLElement | null = null
let offEsc: () => void = () => undefined
const capture = ['setPointerCapture', 'releasePointerCapture', 'hasPointerCapture'] as const
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  vi.useFakeTimers()
  offEsc = installEscape()
  for (const name of capture) Object.defineProperty(Element.prototype, name, { value: name === 'hasPointerCapture' ? () => false : () => undefined, configurable: true, writable: true })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  vi.useRealTimers()
})

const item = (id: string, title: string, startMin: number, endMin: number, background: boolean, more: Partial<TimelineItem> = {}): TimelineItem => ({ id, title, startMin, endMin, marks: [], color: '#F2B66D', categoryId: 'inne', background, ...more })
/** Praca 9:00–11:00 in front, Pranie 9:15–9:45 behind: 120 min × 1,1 px = 132 px – the two rows (112 px) fit. */
const FITS = [item('a', 'Praca', 540, 660, false), item('b', 'Pranie', 555, 585, true)]
/** Praca 9:00–10:00: 66 px – the rows do not fit. */
const TIGHT = [item('a', 'Praca', 540, 600, false), item('b', 'Pranie', 555, 585, true)]
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })))
/** A finger's pointer event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function touch(target: EventTarget, type: string, y: number, pointerId = 1): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 40, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
  act(() => void target.dispatchEvent(e))
}
type Props = Parameters<typeof Timeline>[0]
function mount(items: TimelineItem[], more: Partial<Props> = {}, compact = true): { onSelect: ReturnType<typeof vi.fn>; onContext: ReturnType<typeof vi.fn>; rerender: (items: TimelineItem[]) => void } {
  const onSelect = vi.fn()
  const onContext = vi.fn()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const draw = (list: TimelineItem[]) => {
    const props: Props = { items: list, markers: [], selected: null, onSelect, onContext, from: 8 * 60, to: 13 * 60, phone: compact, ...more }
    act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(Timeline, props))))
  }
  draw(items)
  return { onSelect, onContext, rerender: draw }
}
/** A mouse's pointer event at (`x`, `y`). */
function mouse(target: EventTarget, type: string, x: number, y: number): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 })
  Object.defineProperty(e, 'pointerId', { value: 7 })
  act(() => void target.dispatchEvent(e))
}
const topOf = (el: HTMLElement) => parseFloat(el.style.top)

describe('kafelek grupy (D1020, D1023)', () => {
  it('wiersze się mieszczą: kafelek grupy z nagłówkiem, wiersz na każdy blok – z przodu pierwszy, „z przodu” / „w tle”, pasek mini-osi', () => {
    mount([FITS[1]!, FITS[0]!])
    expect(q('group-a')).not.toBeNull()
    expect(q('group-a-head')!.textContent).toBe('2 naraz · 09:00–11:00')
    const a = q('block-a')!
    const b = q('block-b')!
    expect(a.dataset.groupRow).toBe('0')
    expect(b.dataset.groupRow).toBe('1')
    expect(a.tagName).toBe('BUTTON')
    expect(b.dataset.tileId).toBe('b')
    expect(topOf(b)).toBeGreaterThan(topOf(a))
    expect(parseFloat(b.style.height)).toBeGreaterThanOrEqual(44)
    expect(q('block-a-state')!.textContent).toBe('z przodu')
    expect(q('block-b-state')!.textContent).toBe('w tle')
    expect(a.textContent).toContain('Praca')
    expect(a.textContent).toContain('09:00–11:00')
    const bar = b.querySelector<HTMLElement>('[data-bar-of="b"]')!
    expect(parseFloat(bar.style.left)).toBeCloseTo(12.5)
    expect(parseFloat(bar.style.width)).toBeCloseTo(25)
    expect(q('group-strip-a')).toBeNull()
  })

  it('kolizja dwóch bloków nie w tle – bez „z przodu”', () => {
    mount([item('a', 'A', 540, 660, false), item('c', 'C', 570, 690, false)])
    expect(q('group-a')).not.toBeNull()
    expect(q('block-a-state')).toBeNull()
    expect(q('block-c-state')).toBeNull()
  })

  it('wiersz ma pierścień zaznaczenia, pierścień przyczyny rezerwy (N20) i słupki kosztu', () => {
    const reserve = { drops: [{ pool: 'head', from: 28, to: 19 }] } as unknown as ReserveCause
    const cost = { costs: { head: 9, emotions: 3, senses: 3, body: 0 }, edit: false, own: false } as unknown as TileCost
    mount([FITS[0]!, { ...FITS[1]!, reserve, cost }], { selected: 'b' })
    const b = q('block-b')!
    expect(b.className).toContain('ring-1')
    expect(b.querySelector('[data-testid="reserve-ring"]')).not.toBeNull()
    expect(b.dataset.reserveCause).toBe('head')
    expect(b.querySelector('[data-testid="block-b-cost"]')).not.toBeNull()
  })

  it('wiersze się nie mieszczą: kafelek bloku z przodu węższy o pasek, obok pasek z liczbą; dotknięcie paska – arkusz; wiersz arkusza – panel i arkusz znika (T5607)', () => {
    const { onSelect } = mount(TIGHT)
    expect(q('group-a')).toBeNull()
    expect(q('block-b')).toBeNull()
    const a = q('block-a')!
    expect(a.dataset.groupRow).toBeUndefined()
    expect(a.style.width).toBe(`calc(100% - ${GROUP_STRIP_PX + 2}px)`)
    const strip = q('group-strip-a')!
    expect(strip.getAttribute('aria-label')).toBe('1 blok w tle – pokaż')
    expect(strip.textContent).toContain('+1')
    expect(strip.querySelector('[data-segment-of="b"]')).not.toBeNull()
    click(strip)
    const sheet = q('parallel-sheet')!
    expect(sheet.querySelector('[role="dialog"]')!.getAttribute('aria-label')).toBe('Równolegle z „Praca”')
    expect([...sheet.querySelectorAll<HTMLElement>('[data-parallel-row]')].map((r) => r.dataset.parallelRow)).toEqual(['a', 'b'])
    expect(q('parallel-row-b')!.textContent).toContain('09:15–09:45 · w tle')
    click(q('parallel-row-b')!)
    expect(onSelect).toHaveBeenCalledWith('b', { ctrl: false, shift: false })
    expect(q('parallel-sheet')).toBeNull()
  })

  it('komputer: bez kafelka grupy – pasy obok siebie jak dotąd', () => {
    mount(FITS, {}, false)
    expect(q('group-a')).toBeNull()
    expect(q('block-b')!.dataset.groupRow).toBeUndefined()
    expect(q('block-b')!.getAttribute('data-lane')).toBe('1/2')
  })
})

describe('wiersz jak kafelek (D1022)', () => {
  it('dotknięcie wiersza – panel tego bloku', () => {
    const { onSelect } = mount(FITS)
    click(q('block-b')!)
    expect(onSelect).toHaveBeenCalledWith('b', { ctrl: false, shift: false })
  })

  it('przytrzymanie i puszczenie bez ruchu – menu tego bloku, bez panelu', () => {
    const { onSelect, onContext } = mount(FITS)
    const b = q('block-b')!
    touch(b, 'pointerdown', 100)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    touch(b, 'pointerup', 100)
    click(b)
    expect(onContext).toHaveBeenCalledTimes(1)
    expect(onContext.mock.calls[0]![0]).toBe('b')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('przytrzymanie i ruch – chwyt bloku: wychodzi z grupy jako kafelek (ten sam element), puszczony – nowa godzina', () => {
    const onMove = vi.fn()
    mount([FITS[0]!, { ...FITS[1]!, movable: true }], { onMove })
    const b = q('block-b')!
    touch(b, 'pointerdown', 100)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(b.dataset.held, 'grabbed – still a row, lifted').toBe('true')
    expect(b.dataset.groupRow).toBe('1')
    // 66 px down – an hour on the axis of 1,1 px a minute.
    touch(b, 'pointermove', 166)
    expect(q('block-b')).toBe(b)
    expect(b.dataset.groupRow).toBeUndefined()
    expect(q('group-a'), 'Praca stands alone – no group').toBeNull()
    expect(q('drag-hours')!.textContent).toBe('10:15–10:45')
    touch(b, 'pointerup', 166)
    expect(onMove).toHaveBeenCalledWith('b', 615)
  })
})

describe('„Na pierwszy plan” (D1025)', () => {
  const runs = (onFront: (id: string) => void) => ({ running: (id: string) => id === 'a' || id === 'b', toFront: (id: string) => id === 'b', onFront })

  it('tylko przy wierszu bloku biegnącego w tle grupy z przodu; dotknięcie – akcja, nie panel', () => {
    const onFront = vi.fn()
    const { onSelect } = mount(FITS, { runs: runs(onFront) })
    expect(q('block-a-front')).toBeNull()
    const front = q('block-b-front')!
    // T5643: short on the row – its name for a screen reader stays whole.
    expect(front.textContent).toBe('↑ przód')
    expect(front.getAttribute('aria-label')).toBe('Na pierwszy plan')
    expect(q('block-b-state')!.textContent).toBe('w tle · trwa')
    expect(q('block-a-state')!.textContent).toBe('z przodu · trwa')
    click(front)
    expect(onFront).toHaveBeenCalledWith('b')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('bez `runs` – nigdzie; w arkuszu grupy, która się nie mieści – przy tym samym bloku', () => {
    mount(FITS)
    expect(q('block-b-front')).toBeNull()
    act(() => root?.unmount())
    document.body.innerHTML = ''
    const onFront = vi.fn()
    mount(TIGHT, { runs: runs(onFront) })
    click(q('group-strip-a')!)
    expect(q('parallel-front-a')).toBeNull()
    click(q('parallel-front-b')!)
    expect(onFront).toHaveBeenCalledWith('b')
  })
})

describe('przegląd fazy 2 i 3 (T5641–T5648)', () => {
  it('T5643: cała nazwa wiersza – do dwóch linii (bez ucięcia w jednej); godziny i „w tle” w mniejszej linii pod nią', () => {
    mount([FITS[0]!, { ...FITS[1]!, title: 'Spotkanie zespołu projektowego w sprawie budżetu' }])
    const name = q('block-b-row')!
    expect(name.className).toContain('line-clamp-2')
    expect(name.className).toContain('break-words')
    expect(name.className).not.toContain('truncate')
    expect(name.textContent).toBe('Spotkanie zespołu projektowego w sprawie budżetu')
    const sub = q('block-b-sub')!
    expect(sub.textContent).toContain('09:15–09:45')
    expect(sub.textContent).toContain('w tle')
  })

  it('T5645: arkusz grupy, której już nie ma, nie otwiera się sam, gdy grupa wraca', () => {
    const { rerender } = mount(TIGHT)
    click(q('group-strip-a')!)
    expect(q('parallel-sheet')).not.toBeNull()
    rerender([TIGHT[0]!])
    expect(q('parallel-sheet')).toBeNull()
    rerender(TIGHT)
    expect(q('group-strip-a')).not.toBeNull()
    expect(q('parallel-sheet')).toBeNull()
  })

  it('T5644: blok w ruchu – bez grup, kafelki w pasach jak na komputerze; upuszczenie na kafelek (D492); po nim grupy wracają', () => {
    const onParallel = vi.fn((): false => false)
    const parallelPreview = () => ({ text: 'Równolegle z „Pranie”', span: { startMin: 555, endMin: 585 }, pushed: null })
    const under = vi.fn((): Element[] => [])
    Object.defineProperty(document, 'elementsFromPoint', { value: under, configurable: true, writable: true })
    try {
      mount([...FITS, item('c', 'Mail', 720, 750, false, { movable: true })], { onMove: vi.fn(), parallelPreview, onParallel })
      expect(q('block-b')!.dataset.groupRow).toBe('1')
      const c = q('block-c')!
      mouse(c, 'pointerdown', 40, 300)
      mouse(c, 'pointermove', 40, 250)
      expect(document.querySelector('[data-group-row]'), 'no rows while a block moves').toBeNull()
      expect(q('group-a')).toBeNull()
      expect([q('block-a')!.getAttribute('data-lane'), q('block-b')!.getAttribute('data-lane')]).toEqual(['0/2', '1/2'])
      // Over the right part of Pranie's tile – a drop beside it, as on a computer.
      const tile = q('block-b')!
      under.mockImplementation(() => [tile])
      vi.spyOn(tile, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 100, top: 0, bottom: 400, width: 100, height: 400, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
      mouse(c, 'pointermove', 90, 200)
      mouse(c, 'pointermove', 90, 190)
      expect(tile.className).toContain('ring-2')
      mouse(c, 'pointerup', 90, 190)
      expect(onParallel).toHaveBeenCalledWith('c', 'b')
      // Nothing written (the preview's day changed): the drag is over – the group is back.
      expect(q('block-b')!.dataset.groupRow).toBe('1')
      expect(q('group-a')).not.toBeNull()
    } finally {
      Reflect.deleteProperty(document, 'elementsFromPoint')
    }
  })

  it('T5644: przeciąganie zaznaczenia (D531) – zaznaczone bloki jako kafelki na miejscach podglądu, nie wiersze; po upuszczeniu grupy wracają', () => {
    const drop = vi.fn()
    const preview = (_id: string, minutes: number): DragPreview => ({ moved: new Map([['a', { startMin: 540 + minutes, endMin: 660 + minutes }], ['c', { startMin: 720 + minutes, endMin: 750 + minutes }]]), pushed: new Map(), copies: new Map() })
    const groupDrag = { has: (id: string) => id === 'a' || id === 'c', preview, drop }
    mount([...FITS, item('c', 'Mail', 720, 750, false, { movable: true })], { onMove: vi.fn(), groupDrag })
    const c = q('block-c')!
    mouse(c, 'pointerdown', 40, 300)
    // 33 px down – 30 minutes.
    mouse(c, 'pointermove', 40, 333)
    const a = q('block-a')!
    expect(a.dataset.groupRow).toBeUndefined()
    expect(a.getAttribute('data-group-moved')).toBe('true')
    // Praca at 9:30 – its preview's place: 90 min × 1,1 px under 8:00.
    expect(topOf(a)).toBeCloseTo(99)
    expect(q('group-a')).toBeNull()
    mouse(c, 'pointerup', 40, 333)
    expect(drop).toHaveBeenCalledWith('c', 30, false)
    act(() => void vi.advanceTimersByTime(5000))
    expect(q('block-a')!.dataset.groupRow).toBe('0')
    expect(q('group-a')).not.toBeNull()
  })

  it('T5644: na początku przeciągania kafelki bez grupy nie skaczą w pasy – pasy z najniższą wysokością telefonu (16 px)', () => {
    // Kawa 9:00–9:10 drawn 16 px (to 9:14,5) and Mail from 9:16: apart on the phone (20 px of a computer would set them side by side).
    mount([item('a', 'Kawa', 540, 550, false), item('b', 'Mail', 556, 570, false), item('c', 'Spacer', 720, 750, false, { movable: true })], { onMove: vi.fn() })
    expect(q('block-a')!.getAttribute('data-lane')).toBeNull()
    const c = q('block-c')!
    mouse(c, 'pointerdown', 40, 300)
    mouse(c, 'pointermove', 40, 250)
    expect(q('drag-hours')).not.toBeNull()
    expect([q('block-a')!.getAttribute('data-lane'), q('block-b')!.getAttribute('data-lane')]).toEqual([null, null])
  })

  it('T5644: krawędź kafelka z przodu grupy ciągnięta – bez grup, pozostałe bloki jako kafelki w pasach; puszczona – grupa wraca', () => {
    const onResize = vi.fn((): false => false)
    const list = [item('a', 'Praca', 540, 600, false, { movable: true }), item('b', 'Pranie', 555, 585, true), item('c', 'Zmywarka', 560, 580, true)]
    mount(list, { onMove: vi.fn(), onResize })
    expect(q('group-strip-a')).not.toBeNull()
    expect(q('block-b')).toBeNull()
    const edge = q('block-a-edge-end')!
    mouse(edge, 'pointerdown', 40, 300)
    mouse(edge, 'pointermove', 40, 340)
    expect(q('edge-hint'), 'the edge is held').not.toBeNull()
    expect(q('group-strip-a')).toBeNull()
    expect(document.querySelector('[data-group-row]')).toBeNull()
    expect([q('block-b')!.getAttribute('data-lane'), q('block-c')!.getAttribute('data-lane')]).toEqual(['0/2', '1/2'])
    mouse(edge, 'pointerup', 40, 340)
    // Nothing written: the drag is over – the strip of the group is back.
    expect(q('group-strip-a')).not.toBeNull()
    expect(q('block-b')).toBeNull()
  })

  it('T5648: pole zmiany nazwy wiersza stoi na jego nazwie – jej góra i wysokość (dwie linie)', () => {
    const rename = { active: null as string | null, info: () => ({ text: 'Pranie', hint: 'Inne' }), start: vi.fn(), finish: vi.fn() }
    const { rerender } = mount(FITS, { rename })
    const name = q('block-b-row')!
    for (const [k, v] of Object.entries({ offsetTop: 1, offsetLeft: 11, offsetWidth: 200, offsetHeight: 28 })) Object.defineProperty(name, k, { value: v, configurable: true })
    rename.active = 'b'
    rerender(FITS)
    const field = q('tile-name')!
    // Pranie's row: the axis from 8:00 at 1,1 px a minute – the group from 9:00 (66 px), the second row 3 + 16 + 46 px under it.
    expect(parseFloat(field.style.top)).toBeCloseTo(66 + 65 + 1)
    expect(parseFloat(field.style.height)).toBe(28)
    expect(field.style.left).toBe('15px')
    expect(field.style.width).toBe('200px')
  })

  it('T5642: pasek grupy bez bloku w tle – „+N równolegle – pokaż”', () => {
    mount([item('a', 'Praca', 540, 600, false), item('c', 'Telefon', 555, 585, false)])
    expect(q('group-strip-a')!.getAttribute('aria-label')).toBe('+1 równolegle – pokaż')
  })

  it('T5641: bloki tylko rysowane na sobie (9:00–9:05 i 9:05–9:10) – nie grupa: dwa kafelki obok siebie', () => {
    mount([item('a', 'Kawa', 540, 545, false), item('b', 'Pranie', 545, 550, true)])
    expect(q('group-a')).toBeNull()
    expect(q('group-strip-a')).toBeNull()
    expect(q('block-a')!.dataset.groupRow).toBeUndefined()
    expect([q('block-a')!.getAttribute('data-lane'), q('block-b')!.getAttribute('data-lane')]).toEqual(['0/2', '1/2'])
  })

  it('wiersz bloku, którego koniec czeka na „Potwierdź · Anuluj” – przerywany dół i `data-waiting`, jak kafelek', () => {
    mount(FITS, { attached: { id: 'b', endMin: 600, seq: 1, node: null } })
    const b = q('block-b')!
    expect(b.dataset.groupRow).toBe('1')
    expect(b.dataset.waiting).toBe('true')
    expect(b.style.borderBottom).toContain('dashed')
    expect(q('block-b-sub')!.textContent).toContain('09:15–10:00')
  })
})
