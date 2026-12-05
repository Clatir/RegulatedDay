// @vitest-environment jsdom
/**
 * The phone's touch of a block (TEL6, D813): on the axis of „Dziś” and in the columns of „Tydzień” / „3 dni” a tap is a click, a finger moved before
 * the hold scrolls (no block moves), a finger held 450 ms grabs the block – a move then drags it (the screen's own `onMove` / `onResize` /
 * `moveWeekBlock`, the rules of a computer's drag), the release without a move is the menu of the right button (as a sheet from the bottom), „Kopiuj”
 * of the grab makes the drop a copy; the edge's zone (24 px) changes the length; „Zaznacz” of the menu – the pick mode (a tap selects, the bar
 * at the bottom, „Działania”, „Gotowe”); the cost of a tile is no button on the phone. A computer's window (no `CompactContext`) as before.
 */
import { act, createElement, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import { planBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { CompactContext } from '@renderer/components/compact'
import { ContextMenu, type MenuEntry } from '@renderer/components/ContextMenu'
import { leaveWindow } from '@renderer/store/phoneChrome'
import { PICK_HINT, usePickMode } from '@renderer/components/touchBars'
import { SWAP_CURSOR } from '@renderer/features/plan/parallelDrag'
import { installEscape } from '@renderer/lib/escape'
import { useSelection } from '@renderer/lib/useSelection'
import { MonthGrid } from '@renderer/features/calendar/MonthGrid'
import { HOLD_MS } from '@renderer/lib/usePressGesture'
import { menuCtxOf } from '@renderer/features/plan/groupMenu'
import { Timeline, type TimelineItem } from '@renderer/features/plan/Timeline'
import { useAxisGroup } from '@renderer/features/plan/useAxisGroup'
import { DayGrid } from '@renderer/features/week/DayGrid'
import { THREE_DAYS_PPM } from '@renderer/features/week/weekLayout'
import { copyDayBlock, moveWeekBlock } from '@renderer/features/week/weekMove'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { useWeekPush } from '@renderer/store/weekPush'

vi.mock('@renderer/features/week/weekMove', async (orig) => ({ ...(await orig<typeof import('@renderer/features/week/weekMove')>()), moveWeekBlock: vi.fn(), copyDayBlock: vi.fn(), afterMoveWeek: vi.fn(async () => false) }))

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
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  document.body.innerHTML = ''
  offEsc()
  for (const name of capture) Reflect.deleteProperty(Element.prototype, name)
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function mount(node: ReactNode, compact = true): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** A finger's pointer event (jsdom has no PointerEvent: a mouse event with the pointer's id and type). */
function touch(target: EventTarget, type: string, x: number, y: number, pointerId = 1): void {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 })
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
  act(() => void target.dispatchEvent(e))
}
const hold = () => act(() => void vi.advanceTimersByTime(HOLD_MS))
const click = (el: Element, init: MouseEventInit = {}) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...init })))
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect

const COST = { costs: { head: 3, emotions: 1, senses: 1, body: 0 }, base: { head: 3, emotions: 1, senses: 1, body: 0 }, own: false, edit: true }
const item: TimelineItem = { id: 'a', startMin: 600, endMin: 660, title: 'A', marks: [], color: '#79AFAB', categoryId: 'inne', background: false, movable: true }

function axis(o: { onMove?: (id: string, s: number) => void; onResize?: (...a: unknown[]) => false; onCopy?: (id: string, s: number) => void; onContext?: (id: string, at: { x: number; y: number }) => void; onSelect?: (id: string, m: { ctrl: boolean; shift: boolean }) => void; items?: TimelineItem[]; onCosts?: () => void }) {
  return createElement(Timeline, { items: o.items ?? [item], markers: [], selected: null, onSelect: o.onSelect ?? (() => undefined), onMove: o.onMove ?? (() => undefined), onResize: o.onResize ?? (() => false), onCopy: o.onCopy, onContext: o.onContext, onCosts: o.onCosts, from: 360, to: 1320 } as Parameters<typeof Timeline>[0])
}
const tileA = () => q('block-a')!

describe('oś „Dziś” na telefonie (TEL6)', () => {
  it('przytrzymanie i ruch – blok idzie za palcem, puszczenie zapisuje nowy start (`onMove`), jak przeciąganie myszą', () => {
    const onMove = vi.fn()
    mount(axis({ onMove }))
    touch(tileA(), 'pointerdown', 50, 100)
    // Not held yet: nothing lifted; the tile lets the browser pan (pan-y).
    expect(tileA().getAttribute('data-held')).toBeNull()
    expect(tileA().style.touchAction).toBe('pan-y')
    hold()
    expect(tileA().getAttribute('data-held')).toBe('true')
    expect(tileA().style.touchAction).toBe('none')
    // Within the slop – still held, not moved.
    touch(tileA(), 'pointermove', 50, 106)
    expect(tileA().getAttribute('data-held')).toBe('true')
    // 55 px down from the hold: 50 minutes (1.1 px a minute) – 10:50.
    touch(tileA(), 'pointermove', 50, 120)
    touch(tileA(), 'pointermove', 50, 155)
    expect(tileA().textContent).toContain('10:50')
    touch(tileA(), 'pointerup', 50, 155)
    expect(onMove).toHaveBeenCalledWith('a', 650)
  })

  it('ruch palca bez przytrzymania przewija: blok nie rusza się nawet po czasie przytrzymania', () => {
    const onMove = vi.fn()
    const onContext = vi.fn()
    mount(axis({ onMove, onContext }))
    touch(tileA(), 'pointerdown', 50, 100)
    touch(tileA(), 'pointermove', 50, 140)
    hold()
    touch(tileA(), 'pointermove', 50, 200)
    touch(tileA(), 'pointerup', 50, 200)
    expect(tileA().getAttribute('data-held')).toBeNull()
    expect(onMove).not.toHaveBeenCalled()
    expect(onContext).not.toHaveBeenCalled()
  })

  it('przytrzymanie bez ruchu i puszczenie – menu prawego przycisku (`onContext`), bez przesunięcia', () => {
    const onMove = vi.fn()
    const onContext = vi.fn()
    mount(axis({ onMove, onContext }))
    touch(tileA(), 'pointerdown', 50, 100)
    hold()
    touch(tileA(), 'pointerup', 50, 100)
    expect(onContext).toHaveBeenCalledWith('a', { x: 50, y: 100 })
    expect(onMove).not.toHaveBeenCalled()
    expect(tileA().getAttribute('data-held')).toBeNull()
  })

  it('dotknięcie – klik: blok otwiera się (`onSelect`)', () => {
    const onSelect = vi.fn()
    mount(axis({ onSelect }))
    touch(tileA(), 'pointerdown', 50, 100)
    touch(tileA(), 'pointerup', 50, 100)
    click(tileA(), { clientX: 50, clientY: 100 })
    expect(onSelect).toHaveBeenCalledWith('a', { ctrl: false, shift: false })
  })

  it('przytrzymanie w dolnej strefie (24 px) – zmiana długości (`onResize`), jak uchwyt krawędzi', () => {
    const onResize = vi.fn(() => false as const)
    const onMove = vi.fn()
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.getAttribute('data-testid') === 'block-a' ? rect(0, 0, 200, 100) : rect(0, 0, 0, 0)
    })
    mount(axis({ onResize, onMove }))
    touch(tileA(), 'pointerdown', 50, 90)
    hold()
    touch(tileA(), 'pointermove', 50, 120)
    touch(tileA(), 'pointermove', 50, 145)
    expect(q('edge-hint')).not.toBeNull()
    touch(tileA(), 'pointerup', 50, 145)
    // 55 px down: the end 50 minutes later on the 5-minute grid – 11:50.
    expect(onResize).toHaveBeenCalledWith('a', { startMin: 600, endMin: 710 }, 'end', { startMin: 600, endMin: 660 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('„Kopiuj” w trakcie chwytu (drugi palec) – upuszczenie robi kopię (`onCopy`), oryginał zostaje', () => {
    const onMove = vi.fn()
    const onCopy = vi.fn()
    mount(axis({ onMove, onCopy }))
    touch(tileA(), 'pointerdown', 50, 100)
    hold()
    const toggle = q('grab-copy')!
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    touch(tileA(), 'pointermove', 50, 155)
    // The second finger on the switch.
    touch(toggle, 'pointerdown', 200, 20, 2)
    expect(q('grab-copy')!.getAttribute('aria-pressed')).toBe('true')
    expect(q('copy-ghost')!.getAttribute('data-start')).toBe('650')
    touch(tileA(), 'pointerup', 50, 155)
    expect(onCopy).toHaveBeenCalledWith('a', 650)
    expect(onMove).not.toHaveBeenCalled()
    expect(q('grab-copy')).toBeNull()
  })

  it('komputer (bez `CompactContext`): dotyk przeciąga od razu, jak dotąd – bez przytrzymania', () => {
    const onMove = vi.fn()
    mount(axis({ onMove }), false)
    touch(tileA(), 'pointerdown', 50, 100)
    touch(tileA(), 'pointermove', 50, 155)
    touch(tileA(), 'pointerup', 50, 155)
    expect(onMove).toHaveBeenCalledWith('a', 650)
    // jsdom keeps no `touch-action` of its own: none set by the screen reads as nothing.
    expect(tileA().style.touchAction ?? '').toBe('')
  })

  it('koszt na kafelku: na telefonie nie jest przyciskiem (dotknięcie – kafelek); na komputerze otwiera okienko', () => {
    mount(axis({ items: [{ ...item, cost: COST }], onCosts: () => undefined }))
    expect(q('block-a-cost')!.getAttribute('role')).toBeNull()
    expect(q('block-a-cost')!.getAttribute('data-editable')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    mount(axis({ items: [{ ...item, cost: COST }], onCosts: () => undefined }), false)
    expect(q('block-a-cost')!.getAttribute('role')).toBe('button')
  })
})

describe('menu jako arkusz od dołu (TEL6)', () => {
  const items = (picked: string[]): MenuEntry[] => [
    { label: 'Odwołaj', onPick: () => picked.push('cancel'), testId: 'm-cancel' },
    { kind: 'separator' },
    { label: 'Przesuń o…', submenu: [{ label: 'później o 15 min', onPick: () => picked.push('later15'), testId: 'm-later-15' }], testId: 'm-shift' },
    { label: 'Zaparkuj', disabled: 'Żaden blok nie jest niezaczęty', testId: 'm-park' }
  ]
  function Host({ picked }: { picked: string[] }) {
    const [open, setOpen] = useState(true)
    return open ? createElement(ContextMenu, { title: 'Zmień 1 blok', at: { x: 10, y: 10 }, items: items(picked), onClose: () => setOpen(false), testId: 'm' }) : null
  }

  it('te same pozycje w arkuszu; powód wyłączonej pod nią; podmenu w miejscu z „‹ Wstecz”; wybór zamyka', () => {
    const picked: string[] = []
    mount(createElement(Host, { picked }))
    expect(q('m-sheet')).not.toBeNull()
    expect(q('m')!.getAttribute('role')).toBe('menu')
    expect(q('m-park')!.getAttribute('aria-disabled')).toBe('true')
    expect(q('m-park')!.textContent).toContain('Żaden blok nie jest niezaczęty')
    click(q('m-park')!)
    expect(picked).toEqual([])
    click(q('m-shift')!)
    expect(q('m-shift-menu')).not.toBeNull()
    click(q('context-menu-back')!)
    expect(q('m-shift-menu')).toBeNull()
    click(q('m-shift')!)
    click(q('m-later-15')!)
    expect(picked).toEqual(['later15'])
    expect(q('m-sheet')).toBeNull()
  })

  it('D967: opis pod pozycją (`note`) i „Usuń” w kolorze ostrzeżenia także w arkuszu', () => {
    mount(createElement(ContextMenu, { title: 'Zmień 1 blok', at: { x: 10, y: 10 }, items: [{ label: 'Zaparkuj', note: 'Blok czeka', testId: 'm-park' }, { kind: 'separator' }, { label: 'Usuń', danger: true, testId: 'm-remove' }], onClose: () => undefined, testId: 'm' }))
    expect(q('m-park-note')!.textContent).toBe('Blok czeka')
    expect(q('m-remove')!.className).toContain('text-rose')
  })

  it('dotknięcie tła zamyka bez wyboru', () => {
    const picked: string[] = []
    mount(createElement(Host, { picked }))
    click(q('m-sheet')!)
    expect(q('m-sheet')).toBeNull()
    expect(picked).toEqual([])
  })

  it('na komputerze – menu przy wskaźniku, jak dotąd', () => {
    mount(createElement(Host, { picked: [] }), false)
    expect(q('m-sheet')).toBeNull()
    expect(q('m')!.getAttribute('role')).toBe('menu')
  })
})

describe('zaznaczanie na telefonie: „Zaznacz” z menu, dotknięcia, pasek, „Gotowe” (TEL6)', () => {
  const TODAY = '2026-11-18'
  const tiles = ['a', 'b', 'c'].map((id, i): TimelineItem => ({ ...item, id, title: id.toUpperCase(), startMin: 540 + i * 60, endMin: 570 + i * 60, cost: COST }))
  function Harness() {
    const rd = rdFrom({})
    const names = { rd, settings: settingsOn(rd.settings, TODAY), routines: [], requests: [] }
    const [opened, setOpened] = useState<string | null>(null)
    const group = useAxisGroup({ view: 'today', where: { date: TODAY }, tiles, present: tiles.map((t) => t.id), scope: TODAY, today: TODAY, moveFrom: TODAY, energy: true, ctx: menuCtxOf(names), plan: tiles.map((t) => planBlock({ id: t.id, categoryId: 'inne', startMin: t.startMin, durationMin: 30, origin: 'user' })) })
    return createElement(
      'div',
      null,
      createElement('span', { 'data-testid': 'opened' }, opened ?? ''),
      createElement(Timeline, {
        items: tiles,
        markers: [],
        selected: null,
        marked: group.marked,
        onContext: group.onContext,
        onSelect: (id: string, mods: { ctrl: boolean; shift: boolean }) => {
          if (group.onSelect(id, mods)) setOpened(id)
        },
        onMove: () => undefined,
        from: 480,
        to: 780
      }),
      group.overlay
    )
  }
  const marked = () => [...document.body.querySelectorAll('[data-marked="true"]')].map((e) => e.getAttribute('data-tile-id'))
  const tap = (id: string) => {
    const t = q(`block-${id}`)!
    touch(t, 'pointerdown', 50, 100)
    touch(t, 'pointerup', 50, 100)
    click(t, { clientX: 50, clientY: 100 })
  }

  it('przytrzymanie → menu z „Zaznacz” → dotknięcia dodają i zdejmują bloki, pasek mówi zaznaczenie, „Działania” – menu grupy, „Gotowe” kończy', () => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    mount(createElement(Harness))
    touch(q('block-a')!, 'pointerdown', 50, 100)
    hold()
    touch(q('block-a')!, 'pointerup', 50, 100)
    expect(q('block-menu-sheet')).not.toBeNull()
    // The click the browser may send after the held finger is swallowed – the next press ends that.
    touch(q('block-menu-pick')!, 'pointerdown', 50, 400, 2)
    click(q('block-menu-pick')!)
    expect(q('block-menu-sheet')).toBeNull()
    expect(q('pick-bar')).not.toBeNull()
    expect(marked()).toEqual(['a'])
    tap('b')
    expect(marked()).toEqual(['a', 'b'])
    // No block opened by the taps.
    expect(q('opened')!.textContent).toBe('')
    expect(q('pick-bar-text')!.textContent).toMatch(/^Zaznaczone: 2/)
    tap('a')
    expect(marked()).toEqual(['b'])
    tap('a')
    click(q('pick-bar-actions')!)
    expect(q('block-menu-sheet')).not.toBeNull()
    expect(q('block-menu')!.querySelector('[data-testid="block-menu-pick"]')).toBeNull()
    click(q('block-menu-sheet')!)
    click(q('pick-bar-done')!)
    expect(q('pick-bar')).toBeNull()
    expect(marked()).toEqual([])
    // After the mode a tap opens the block again.
    tap('c')
    expect(q('opened')!.textContent).toBe('c')
  })

  /** Held on `id` (no move) and let go: the menu of the right button. */
  const holdOn = (id: string) => {
    touch(q(`block-${id}`)!, 'pointerdown', 50, 100)
    hold()
    touch(q(`block-${id}`)!, 'pointerup', 50, 100)
  }
  /** „Zaznacz” of the menu open – the pick mode with the block held. */
  const pickFrom = (id: string) => {
    holdOn(id)
    touch(q('block-menu-pick')!, 'pointerdown', 50, 400, 2)
    click(q('block-menu-pick')!)
  }

  it('D870: w trybie „Zaznacz” przytrzymanie niezaznaczonego bloku dokłada go i otwiera menu „Działania” całości', () => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    mount(createElement(Harness))
    pickFrom('a')
    expect(marked()).toEqual(['a'])
    // The next press of another finger ends the swallowing of the click after the hold.
    touch(q('block-b')!, 'pointerdown', 50, 100, 3)
    touch(q('block-b')!, 'pointerup', 50, 100, 3)
    holdOn('b')
    expect(marked()).toEqual(['a', 'b'])
    expect(q('block-menu')!.getAttribute('aria-label')).toBe('Zmień 2 bloki')
    expect(q('pick-bar')).not.toBeNull()
    // Held on a block already selected: the selection stays, the menu is for it.
    click(q('block-menu-sheet')!)
    holdOn('a')
    expect(marked()).toEqual(['a', 'b'])
    expect(q('block-menu')!.getAttribute('aria-label')).toBe('Zmień 2 bloki')
  })

  it('D871: wyjście z okna (Więcej, Telefon – `leaveWindow`) kończy tryb „Zaznacz” i czyści zaznaczenie', () => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    mount(createElement(Harness))
    pickFrom('a')
    tap('b')
    expect(marked()).toEqual(['a', 'b'])
    act(() => leaveWindow())
    expect(q('pick-bar')).toBeNull()
    expect(marked()).toEqual([])
    // Back in the window: a tap opens the block (no mode).
    tap('c')
    expect(q('opened')!.textContent).toBe('c')
  })

  it('pasek bez zaznaczenia mówi, co zrobić; „Działania” wyłączone', () => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    mount(createElement(Harness))
    touch(q('block-a')!, 'pointerdown', 50, 100)
    hold()
    touch(q('block-a')!, 'pointerup', 50, 100)
    touch(q('block-menu-pick')!, 'pointerdown', 50, 400, 2)
    click(q('block-menu-pick')!)
    tap('a')
    expect(q('pick-bar-text')!.textContent).toBe(PICK_HINT)
    expect((q('pick-bar-actions') as HTMLButtonElement).disabled).toBe(true)
  })

  it('D871: pasek zaznaczenia stoi nad dolnym menu telefonu (wysokość menu – `--phone-nav-h`), nie na nim – „Więcej” zostaje pod palcem (przegląd TELN3)', () => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    mount(createElement(Harness))
    pickFrom('a')
    const bar = q('pick-bar')!
    expect(bar.getAttribute('style')).toContain('bottom: var(--phone-nav-h, 0px)')
    expect(bar.className).not.toContain('bottom-0')
  })
})

describe('kolumny „3 dni” na telefonie (TEL6)', () => {
  const TODAY = '2026-11-18'
  const DATES = ['2026-11-17', TODAY, '2026-11-19']
  const COL_TOP = 100
  const colLeft = (i: number) => 60 + i * 100
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
  const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
  const days = (): HorizonDay[] => [day(DATES[0]!, [block('p', 540, 600)]), day(TODAY, [block('a', 600, 660, { movable: true })]), day(DATES[2]!, [block('f', 840, 900, { fixed: true })])]
  const ppm = THREE_DAYS_PPM
  const blockA = () => q(`week-block-${TODAY}-a`)!
  const aTop = COL_TOP + (600 - 360) * ppm
  beforeEach(() => {
    vi.mocked(moveWeekBlock).mockReset()
    vi.mocked(copyDayBlock).mockReset()
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    useUi.setState({ page: 'week', day: null, toasts: [] })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = this.getAttribute('data-testid') ?? ''
      if (id === 'week-body') return rect(60, COL_TOP, 400, 2000)
      const col = DATES.findIndex((d) => id === `week-col-${d}`)
      if (col >= 0) return rect(colLeft(col), COL_TOP, 96, 2000)
      if (id === `week-block-${TODAY}-a`) return rect(colLeft(1), aTop, 96, 60 * ppm)
      return rect(0, 0, 0, 0)
    })
  })
  afterEach(() => useWeekPush.setState({ line: null }))
  const grid = () => createElement(DayGrid, { days: days(), from: 360, to: 1320, ppm, mode: '3days', openCard: null, onCardOpened: () => undefined })

  it('przytrzymanie i przeniesienie na jutro – `moveWeekBlock` z godziną z kolumny; bez przytrzymania – nic', async () => {
    vi.mocked(moveWeekBlock).mockResolvedValue({ status: 'saved', push: null, pushed: 0 })
    mount(grid())
    // A finger moved at once: the columns scroll, no band, nothing moved.
    touch(blockA(), 'pointerdown', colLeft(1) + 20, aTop + 8)
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 8)
    hold()
    touch(window, 'pointerup', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(q('week-drop')).toBeNull()
    expect(moveWeekBlock).not.toHaveBeenCalled()
    // Held, then dragged to tomorrow two hours later: 12:00.
    touch(blockA(), 'pointerdown', colLeft(1) + 20, aTop + 8)
    hold()
    expect(blockA().getAttribute('data-held')).toBe('true')
    touch(window, 'pointermove', colLeft(1) + 20, aTop + 30)
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(q('week-drop')!.getAttribute('data-start')).toBe('720')
    touch(window, 'pointerup', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(moveWeekBlock).toHaveBeenCalledWith(expect.objectContaining({ blockId: 'a', from: TODAY, to: DATES[2], startMin: 720 }))
    await act(async () => undefined)
  })

  it('przytrzymanie bez ruchu – menu bloku jako arkusz z „Zaznacz”; „Kopiuj” przy chwycie – kopia (`copyDayBlock`)', async () => {
    vi.mocked(copyDayBlock).mockResolvedValue('saved' as never)
    mount(grid())
    touch(blockA(), 'pointerdown', colLeft(1) + 20, aTop + 8)
    hold()
    touch(window, 'pointerup', colLeft(1) + 20, aTop + 8)
    expect(q('block-menu-sheet')).not.toBeNull()
    expect(q('block-menu-pick')).not.toBeNull()
    // A tap on the backdrop (its press ends the mute of the click after the held finger) closes it.
    touch(q('block-menu-sheet')!, 'pointerdown', 20, 20, 2)
    click(q('block-menu-sheet')!)
    expect(q('block-menu-sheet')).toBeNull()
    act(() => void vi.advanceTimersByTime(1000))
    touch(blockA(), 'pointerdown', colLeft(1) + 20, aTop + 8)
    hold()
    touch(window, 'pointermove', colLeft(1) + 20, aTop + 30)
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 8)
    touch(q('grab-copy')!, 'pointerdown', 200, 20, 2)
    expect(q('week-grid')!.getAttribute('data-copying')).toBe('true')
    touch(window, 'pointerup', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(copyDayBlock).toHaveBeenCalledWith(expect.objectContaining({ blockId: 'a', from: TODAY, to: DATES[2], startMin: 720 }))
    expect(moveWeekBlock).not.toHaveBeenCalled()
    await act(async () => undefined)
  })
})

describe('Kalendarz na telefonie: przytrzymanie dnia – menu dni (TEL6)', () => {
  function Month({ onContext }: { onContext: (dates: readonly string[], at: { x: number; y: number }) => void }) {
    const selection = useSelection({ order: ['2026-11-17', '2026-11-18'], arrows: 'grid' })
    return createElement(MonthGrid, { month: '2026-11', today: '2026-11-18', selection, onContext, onOpen: () => undefined, cell: () => ({ tone: null, marks: null }) })
  }
  it('przytrzymanie i puszczenie dnia – menu tego dnia; dotknięcie – nic z menu', () => {
    const onContext = vi.fn()
    mount(createElement(Month, { onContext }))
    const cell = q('day-2026-11-18')!
    touch(cell, 'pointerdown', 30, 30)
    touch(cell, 'pointerup', 30, 30)
    expect(onContext).not.toHaveBeenCalled()
    touch(cell, 'pointerdown', 30, 30)
    hold()
    touch(cell, 'pointerup', 30, 30)
    expect(onContext).toHaveBeenCalledWith(['2026-11-18'], { x: 30, y: 30 })
  })
})

describe('poprawki po przeglądzie TEL6', () => {
  /** A finger's move over `target` (it began on a tile): true – the browser's pan cancelled. */
  const touchMove = (target: EventTarget) => {
    const e = new Event('touchmove', { bubbles: true, cancelable: true })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  const escape = () => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))

  it('tryb zaznaczania kończy zmiana zakresu (dnia, tygodnia) – powrót do zakresu, w którym go włączono, nie przywraca go', () => {
    let pick: ReturnType<typeof usePickMode> | null = null
    function Probe({ scope }: { scope: string }) {
      pick = usePickMode(scope)
      return null
    }
    mount(createElement(Probe, { scope: '2026-11-18' }))
    act(() => pick!.start())
    expect(pick!.picking).toBe(true)
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(Probe, { scope: '2026-11-19' }))))
    expect(pick!.picking).toBe(false)
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(Probe, { scope: '2026-11-18' }))))
    expect(pick!.picking).toBe(false)
  })

  it('`start` i `stop` trybu zaznaczania te same między renderami – menu bloku (`onPickMode` w zależnościach) nie liczy się od nowa co render (T1720, przegląd TELN3)', () => {
    const seen: Array<ReturnType<typeof usePickMode>> = []
    function Probe({ n }: { n: number }) {
      seen.push(usePickMode('2026-11-18'))
      return createElement('span', null, n)
    }
    mount(createElement(Probe, { n: 1 }))
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(Probe, { n: 2 }))))
    expect(seen.length).toBeGreaterThanOrEqual(2)
    expect(seen.at(-1)!.start).toBe(seen[0]!.start)
    expect(seen.at(-1)!.stop).toBe(seen[0]!.stop)
  })

  it('oś: kafelek chwyconego bloku znika (synchronizacja) – chwyt się kończy („Kopiuj” znika), następny blok da się chwycić', () => {
    const onCopy = vi.fn()
    const b: TimelineItem = { ...item, id: 'b', startMin: 720, endMin: 780, title: 'B' }
    mount(axis({ onCopy, items: [item, b] }))
    const a = tileA()
    touch(a, 'pointerdown', 50, 100)
    hold()
    expect(q('grab-copy')).not.toBeNull()
    // The day read anew without „a”.
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, axis({ onCopy, items: [b] }))))
    expect(a.isConnected).toBe(false)
    // iOS sends the finger's end to the tile it began on – gone from the page, so never to the window.
    act(() => void a.dispatchEvent(new Event('touchend', { bubbles: true })))
    expect(q('grab-copy')).toBeNull()
    expect(touchMove(q('block-b')!)).toBe(false)
    touch(q('block-b')!, 'pointerdown', 50, 300, 2)
    hold()
    expect(q('block-b')!.getAttribute('data-held')).toBe('true')
    expect(onCopy).not.toHaveBeenCalled()
  })

  it('oś: przytrzymanie bloku, który się nie przesuwa, i ruch palca – nic nie jedzie, puszczenie to menu', () => {
    const onContext = vi.fn()
    const onMove = vi.fn()
    mount(axis({ items: [{ ...item, movable: false }], onContext, onMove }))
    touch(tileA(), 'pointerdown', 50, 100)
    hold()
    touch(tileA(), 'pointermove', 50, 130)
    touch(tileA(), 'pointermove', 50, 160)
    touch(tileA(), 'pointerup', 50, 160)
    expect(onContext).toHaveBeenCalledWith('a', { x: 50, y: 100 })
    expect(onMove).not.toHaveBeenCalled()
  })

  it('touchmove poza ekranem z chwytem (osią) – przeglądarki, gdy nic nie jest chwycone; w chwycie anulowany i tam (drugi palec)', () => {
    mount(axis({}))
    touch(tileA(), 'pointerdown', 50, 100)
    expect(touchMove(document.body)).toBe(false)
    hold()
    expect(touchMove(tileA())).toBe(true)
    expect(touchMove(document.body)).toBe(true)
    touch(tileA(), 'pointerup', 50, 100)
    expect(touchMove(document.body)).toBe(false)
  })

  it('komputer z ekranem dotykowym: palec nad prawą połową kafelka osi – kursor ⇄ jak dotąd (bramka `compact`)', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.getAttribute('data-testid') === 'block-a' ? rect(0, 0, 200, 100) : rect(0, 0, 0, 0)
    })
    const swap = { swapPreview: () => null, onSwap: () => false as const }
    mount(createElement(Timeline, { items: [item], markers: [], selected: null, onSelect: () => undefined, onMove: () => undefined, from: 360, to: 1320, ...swap } as Parameters<typeof Timeline>[0]), false)
    touch(tileA(), 'pointermove', 150, 10)
    expect(tileA().style.cursor).toBe(SWAP_CURSOR)
  })

  describe('menu jako arkusz – poziomy podmenu', () => {
    function Host({ items }: { items: () => MenuEntry[] }) {
      const [open, setOpen] = useState(true)
      return open ? createElement(ContextMenu, { title: 'Zmień 1 blok', at: { x: 10, y: 10 }, items: items(), onClose: () => setOpen(false), testId: 'm' }) : null
    }

    it('Esc w podmenu drugiego poziomu wraca o jeden poziom, potem o kolejny, dopiero potem zamyka arkusz', () => {
      const items = (): MenuEntry[] => [{ label: 'Przesuń o…', testId: 'm-shift', submenu: [{ label: 'później', testId: 'm-later', submenu: [{ label: 'o 15 min', testId: 'm-later-15', onPick: () => undefined }] }] }]
      mount(createElement(Host, { items }))
      click(q('m-shift')!)
      click(q('m-later')!)
      expect(q('m-later-menu')).not.toBeNull()
      escape()
      expect(q('m-later-menu')).toBeNull()
      expect(q('m-shift-menu')).not.toBeNull()
      escape()
      expect(q('m-shift-menu')).toBeNull()
      expect(q('m')).not.toBeNull()
      escape()
      expect(q('m-sheet')).toBeNull()
    })

    it('podmenu pokazuje bieżące pozycje menu (zmiana po wyborze z `keepOpen` widać od razu)', () => {
      function Live() {
        const [on, setOn] = useState(false)
        const items = (): MenuEntry[] => [{ label: 'Opcje', testId: 'm-opts', submenu: [{ label: 'Przyciągaj', testId: 'm-snap', keepOpen: true, onPick: () => setOn((v) => !v), ...(on ? { check: 'all' as const } : {}) }] }]
        return createElement(Host, { items })
      }
      mount(createElement(Live))
      click(q('m-opts')!)
      expect(q('m-snap')!.getAttribute('aria-checked')).toBeNull()
      click(q('m-snap')!)
      expect(q('m-snap')!.getAttribute('aria-checked')).toBe('true')
    })

    it('podmenu, którego pozycji już nie ma w menu – arkusz wraca do poziomu, który jest', () => {
      function Live() {
        const [gone, setGone] = useState(false)
        const items = (): MenuEntry[] => [{ label: 'Odwołaj', testId: 'm-cancel', onPick: () => undefined }, ...(gone ? [] : [{ label: 'Opcje', testId: 'm-opts', submenu: [{ label: 'Usuń opcje', testId: 'm-drop', keepOpen: true, onPick: () => setGone(true) }] }])]
        return createElement(Host, { items })
      }
      mount(createElement(Live))
      click(q('m-opts')!)
      click(q('m-drop')!)
      expect(q('m-opts-menu')).toBeNull()
      expect(q('m')).not.toBeNull()
      expect(q('m-cancel')).not.toBeNull()
    })

    it('pole podmenu w tym samym miejscu co pole menu nie przejmuje wpisanego tekstu (wiersze z kluczem poziomu)', () => {
      const items = (): MenuEntry[] => [
        { kind: 'field', label: 'Własna', testId: 'f-root', onSubmit: () => undefined },
        { label: 'Więcej', testId: 'm-more', submenu: [{ kind: 'field', label: 'Inna', testId: 'f-sub', onSubmit: () => undefined }] }
      ]
      mount(createElement(Host, { items }))
      ;(q('f-root') as HTMLInputElement).value = '45'
      click(q('m-more')!)
      expect((q('f-sub') as HTMLInputElement).value).toBe('')
    })
  })
})

describe('kolumny i Kalendarz – poprawki po przeglądzie TEL6', () => {
  const TODAY = '2026-11-18'
  const DATES = ['2026-11-17', TODAY, '2026-11-19']
  const COL_TOP = 100
  const colLeft = (i: number) => 60 + i * 100
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
  const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
  const days = (): HorizonDay[] => [day(DATES[0]!, []), day(TODAY, [block('a', 600, 660, { movable: true })]), day(DATES[2]!, [block('f', 840, 900, { fixed: true })])]
  const ppm = THREE_DAYS_PPM
  const aTop = COL_TOP + (600 - 360) * ppm
  const touchMove = (target: EventTarget) => {
    const e = new Event('touchmove', { bubbles: true, cancelable: true })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  beforeEach(() => {
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    useUi.setState({ page: 'week', day: null, toasts: [] })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = this.getAttribute('data-testid') ?? ''
      if (id === 'week-body') return rect(60, COL_TOP, 400, 2000)
      const col = DATES.findIndex((d) => id === `week-col-${d}`)
      if (col >= 0) return rect(colLeft(col), COL_TOP, 96, 2000)
      if (id === `week-block-${TODAY}-a`) return rect(colLeft(1), aTop, 96, 60 * ppm)
      return rect(0, 0, 0, 0)
    })
  })
  afterEach(() => useWeekPush.setState({ line: null }))
  const grid = () => createElement(DayGrid, { days: days(), from: 360, to: 1320, ppm, mode: '3days', openCard: null, onCardOpened: () => undefined })

  it('przytrzymanie bloku stałego i ruch palca – nic nie jedzie, puszczenie to menu bloku', () => {
    mount(grid())
    const f = q(`week-block-${DATES[2]}-f`)!
    touch(f, 'pointerdown', colLeft(2) + 20, 300)
    hold()
    expect(touchMove(f)).toBe(true)
    touch(window, 'pointermove', colLeft(2) + 20, 340)
    touch(window, 'pointermove', colLeft(1) + 20, 380)
    expect(q('week-drop')).toBeNull()
    touch(window, 'pointerup', colLeft(1) + 20, 380)
    expect(q('block-menu-sheet')).not.toBeNull()
    expect(moveWeekBlock).not.toHaveBeenCalled()
    expect(touchMove(document.body)).toBe(false)
  })

  it('kafelek przeciąganego bloku znika (synchronizacja) – przeciąganie się kończy (pasmo i „Kopiuj” znikają), nic nie jest zapisane', () => {
    mount(grid())
    const a = q(`week-block-${TODAY}-a`)!
    touch(a, 'pointerdown', colLeft(1) + 20, aTop + 8)
    hold()
    touch(window, 'pointermove', colLeft(1) + 20, aTop + 30)
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(q('week-drop')).not.toBeNull()
    expect(q('grab-copy')).not.toBeNull()
    // The days read anew: „a” is gone from today.
    const without = days().map((d) => (d.date === TODAY ? { ...d, blocks: [] } : d))
    act(() => root!.render(createElement(CompactContext.Provider, { value: true }, createElement(DayGrid, { days: without, from: 360, to: 1320, ppm, mode: '3days', openCard: null, onCardOpened: () => undefined }))))
    expect(a.isConnected).toBe(false)
    act(() => void a.dispatchEvent(new Event('touchend', { bubbles: true })))
    expect(q('week-drop')).toBeNull()
    expect(q('grab-copy')).toBeNull()
    expect(q('week-grid')!.getAttribute('data-dragging')).toBeNull()
    expect(moveWeekBlock).not.toHaveBeenCalled()
  })

  it('komputer z ekranem dotykowym: palec nad prawą połową bloku w kolumnach – kursor ⇄ jak dotąd (bramka `compact`)', () => {
    mount(grid(), false)
    const a = q(`week-block-${TODAY}-a`)!
    touch(a, 'pointermove', colLeft(1) + 70, aTop + 8)
    expect(a.style.cursor).toBe(SWAP_CURSOR)
  })

  it('Kalendarz: przytrzymany dzień anuluje touchmove w siatce miesiąca i poza nią (drugi palec); bez przytrzymania – nic', () => {
    function Month() {
      const selection = useSelection({ order: ['2026-11-17', '2026-11-18'], arrows: 'grid' })
      return createElement(MonthGrid, { month: '2026-11', today: '2026-11-18', selection, onContext: () => undefined, onOpen: () => undefined, cell: () => ({ tone: null, marks: null }) })
    }
    mount(createElement(Month))
    const cell = q('day-2026-11-18')!
    touch(cell, 'pointerdown', 30, 30)
    expect(touchMove(cell)).toBe(false)
    expect(touchMove(document.body)).toBe(false)
    hold()
    expect(touchMove(cell)).toBe(true)
    expect(touchMove(document.body)).toBe(true)
    touch(cell, 'pointerup', 30, 30)
    expect(touchMove(cell)).toBe(false)
    expect(touchMove(document.body)).toBe(false)
  })
})

describe('poprawki drugiej rundy przeglądu TEL6', () => {
  const TODAY = '2026-11-18'
  const DATES = ['2026-11-17', TODAY, '2026-11-19']
  const COL_TOP = 100
  const colLeft = (i: number) => 60 + i * 100
  const named = { categoryId: 'inne', variantId: null, routine: null, requests: [], note: '', origin: 'user' as const, sourceId: null }
  const block = (id: string, startMin: number, endMin: number, o: Partial<HorizonBlock> = {}): HorizonBlock => ({ id, named, categoryId: 'inne', startMin, endMin, state: 'planned', outsidePlan: false, background: false, ...o })
  const day = (date: string, blocks: HorizonBlock[]): HorizonDay => ({ date, when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'future', read: 'full', dayType: null, templateId: null, frozen: false, blocks, wakeMin: null, bedtimeMin: null, boundary: null, extensionMin: 0, regen: null, studyMin: 0, sessions: { clean: 0, extended: 0, outsidePlan: 0 }, energy: null, budget: null })
  const days = (): HorizonDay[] => [day(DATES[0]!, []), day(TODAY, [block('a', 600, 660, { movable: true })]), day(DATES[2]!, [block('f', 840, 900, { fixed: true })])]
  const ppm = THREE_DAYS_PPM
  const aTop = COL_TOP + (600 - 360) * ppm
  // How far the columns are scrolled sideways (px; a positive shift – the columns moved to the right).
  let shift = 0
  beforeEach(() => {
    shift = 0
    vi.mocked(moveWeekBlock).mockReset()
    vi.mocked(moveWeekBlock).mockResolvedValue({ status: 'saved', push: null, pushed: 0 })
    useData.setState({ view: { today: TODAY, allDay: [], computers: [] } as unknown as DataView })
    useUi.setState({ page: 'week', day: null, toasts: [] })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const id = this.getAttribute('data-testid') ?? ''
      if (id === 'week-body') return rect(60 + shift, COL_TOP, 400, 2000)
      const col = DATES.findIndex((d) => id === `week-col-${d}`)
      if (col >= 0) return rect(colLeft(col) + shift, COL_TOP, 96, 2000)
      if (id === `week-block-${TODAY}-a`) return rect(colLeft(1) + shift, aTop, 96, 60 * ppm)
      return rect(0, 0, 0, 0)
    })
  })
  afterEach(() => useWeekPush.setState({ line: null }))
  const grid = () => createElement(DayGrid, { days: days(), from: 360, to: 1320, ppm, mode: '3days', openCard: null, onCardOpened: () => undefined })
  /** Block „a” of today held and dragged to tomorrow two hours later (the band there). */
  const dragAToTomorrow = () => {
    touch(q(`week-block-${TODAY}-a`)!, 'pointerdown', colLeft(1) + 20, aTop + 8)
    hold()
    touch(window, 'pointermove', colLeft(1) + 20, aTop + 30)
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 8)
    expect(q('week-drop')!.getAttribute('data-start')).toBe('720')
  }

  it('kolumny: chwyt przeciąganego bloku zakończony nowym palcem (ten sam palec jeszcze raz – jego puszczenie zginęło) – nic nie zapisane, dotknięcie bloku otwiera jego dzień', () => {
    mount(grid())
    dragAToTomorrow()
    const f = q(`week-block-${DATES[2]}-f`)!
    touch(f, 'pointerdown', colLeft(2) + 20, 300)
    expect(q('week-drop')).toBeNull()
    expect(q('week-grid')!.getAttribute('data-dragging')).toBeNull()
    touch(f, 'pointerup', colLeft(2) + 20, 300)
    click(f, { clientX: colLeft(2) + 20, clientY: 300 })
    expect(useUi.getState().page).toBe('today')
    expect(useUi.getState().day).toBe(DATES[2])
    expect(moveWeekBlock).not.toHaveBeenCalled()
  })

  it('oś: chwyt zakończony nowym palcem (ten sam palec jeszcze raz) – nic nie przesunięte, dotknięcie innego bloku go otwiera', () => {
    const onSelect = vi.fn()
    const onMove = vi.fn()
    const onCopy = vi.fn()
    const b: TimelineItem = { ...item, id: 'b', startMin: 720, endMin: 780, title: 'B' }
    mount(axis({ onSelect, onMove, onCopy, items: [item, b] }))
    touch(tileA(), 'pointerdown', 50, 100)
    hold()
    touch(tileA(), 'pointermove', 50, 120)
    touch(tileA(), 'pointermove', 50, 155)
    expect(q('grab-copy')).not.toBeNull()
    const tb = q('block-b')!
    touch(tb, 'pointerdown', 50, 300)
    expect(q('grab-copy')).toBeNull()
    touch(tb, 'pointerup', 50, 300)
    click(tb, { clientX: 50, clientY: 300 })
    expect(onSelect).toHaveBeenCalledWith('b', { ctrl: false, shift: false })
    expect(onMove).not.toHaveBeenCalled()
    expect(onCopy).not.toHaveBeenCalled()
  })

  it('kolumny przewinięte w trakcie chwytu nie przy krawędzi (np. drugim palcem) – czytane od nowa: upuszczenie na dzień pod palcem', async () => {
    mount(grid())
    dragAToTomorrow()
    // The columns scrolled 100 px to the right: today's column is now under the finger.
    shift = 100
    act(() => void q('week-body')!.dispatchEvent(new Event('scroll')))
    touch(window, 'pointermove', colLeft(2) + 20, aTop + 120 * ppm + 9)
    touch(window, 'pointerup', colLeft(2) + 20, aTop + 120 * ppm + 9)
    expect(moveWeekBlock).toHaveBeenCalledWith(expect.objectContaining({ blockId: 'a', from: TODAY, to: TODAY, startMin: 720 }))
    await act(async () => undefined)
  })
})

afterAll(() => undefined)
