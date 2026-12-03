// @vitest-environment jsdom
/**
 * The phone's press gesture (TEL6, D813): a finger held still `HOLD_MS` grabs, one moved past the slop before it scrolls, a release after the grab
 * without a move is the menu, a move past the slop after it the drag; the touch zones of a block's edges; the speed of the scroll at an edge; the
 * hook's window – a held finger cancels the browser's pan, its long press brings no `contextmenu`, the click after it is swallowed; a mouse and a
 * computer's window never take the gesture.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { edgeSpeed, HOLD_MS, HOLD_SLOP_PX, MUTE_CLICK_MS, PressMachine, SCROLL_MAX_PX, SCROLL_ZONE_PX, touchEdgeAt, usePressGesture, type PressEnd, type PressGesture } from '@renderer/lib/usePressGesture'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function machine() {
  const log: string[] = []
  const m = new PressMachine({
    onHold: (at) => log.push(`hold ${at.x},${at.y}`),
    onMenu: (at) => log.push(`menu ${at.x},${at.y}`),
    onDrag: (at) => log.push(`drag ${at.x},${at.y}`),
    onEnd: (how: PressEnd) => log.push(`end ${how}`)
  })
  return { m, log }
}

describe('przytrzymanie (PressMachine)', () => {
  it('palec nieruchomy 450 ms – chwyt; puszczenie bez ruchu – menu w miejscu chwytu', () => {
    const { m, log } = machine()
    expect(m.down(1, { x: 10, y: 100 })).toBe(true)
    vi.advanceTimersByTime(HOLD_MS - 1)
    expect(log).toEqual([])
    // A small wander (within the slop) is still a hold – it grabs where the finger is.
    m.move(1, { x: 12, y: 104 })
    vi.advanceTimersByTime(1)
    expect(m.phase).toBe('held')
    expect(log).toEqual(['hold 12,104'])
    expect(m.up(1)).toBe('menu')
    expect(log).toEqual(['hold 12,104', 'menu 12,104', 'end menu'])
    expect(m.phase).toBe('idle')
  })

  it('ruch ponad 8 px przed chwytem – przewijanie: chwyt nie przychodzi', () => {
    const { m, log } = machine()
    m.down(1, { x: 10, y: 100 })
    m.move(1, { x: 10, y: 100 + HOLD_SLOP_PX + 1 })
    expect(m.phase).toBe('idle')
    vi.advanceTimersByTime(HOLD_MS * 2)
    expect(log).toEqual(['end scroll'])
  })

  it('puszczenie przed chwytem – dotknięcie (klik przeglądarki), bez menu', () => {
    const { m, log } = machine()
    m.down(1, { x: 10, y: 100 })
    vi.advanceTimersByTime(200)
    expect(m.up(1)).toBe('tap')
    vi.advanceTimersByTime(HOLD_MS)
    expect(log).toEqual(['end tap'])
  })

  it('po chwycie ruch ponad 8 px od miejsca chwytu – przeciąganie; puszczenie – upuszczenie, bez menu', () => {
    const { m, log } = machine()
    m.down(1, { x: 10, y: 100 })
    vi.advanceTimersByTime(HOLD_MS)
    expect(m.move(1, { x: 10, y: 106 })).toBe('held')
    expect(m.move(1, { x: 10, y: 109 })).toBe('dragging')
    expect(m.move(1, { x: 10, y: 160 })).toBe('dragging')
    expect(m.up(1)).toBe('drop')
    expect(log).toEqual(['hold 10,100', 'drag 10,109', 'end drop'])
  })

  it('przeglądarka zabrała dotyk (pointercancel): przed chwytem – przewijanie, po chwycie – anulowane; inny palec nie jest tym naciśnięciem', () => {
    const { m, log } = machine()
    m.down(1, { x: 10, y: 100 })
    expect(m.down(2, { x: 50, y: 50 })).toBe(false)
    m.move(2, { x: 50, y: 300 })
    expect(m.up(2)).toBeNull()
    m.cancel(2)
    expect(m.phase).toBe('pressing')
    vi.advanceTimersByTime(HOLD_MS)
    m.cancel(1)
    expect(log).toEqual(['hold 10,100', 'end cancel'])
    m.down(3, { x: 0, y: 0 })
    m.cancel()
    expect(log.at(-1)).toBe('end scroll')
  })
})

describe('strefy krawędzi i przewijanie przy krawędzi', () => {
  it('krawędź dotykiem: 24 px od góry i od dołu wysokiego kafelka; niski – tylko dolna, bardzo niski – żadna', () => {
    const both = { top: true, end: true }
    expect(touchEdgeAt(5, 100, both)).toBe('top')
    expect(touchEdgeAt(23, 100, both)).toBe('top')
    expect(touchEdgeAt(24, 100, both)).toBeNull()
    expect(touchEdgeAt(76, 100, both)).toBe('end')
    expect(touchEdgeAt(99, 100, both)).toBe('end')
    // Under three zones: the top one is the body's (enough of it to grab); under two – no edge at all.
    expect(touchEdgeAt(5, 60, both)).toBeNull()
    expect(touchEdgeAt(50, 60, both)).toBe('end')
    expect(touchEdgeAt(40, 47, both)).toBeNull()
    // Only the edges the block has (a running block – the bottom one alone, D365).
    expect(touchEdgeAt(5, 100, { top: false, end: true })).toBeNull()
    expect(touchEdgeAt(90, 100, { top: true, end: false })).toBeNull()
  })

  it('prędkość przewijania: zero poza pasem przy krawędzi, rośnie ku krawędzi, pełna na niej i poza nią', () => {
    expect(edgeSpeed(300, 100, 700)).toBe(0)
    expect(edgeSpeed(100 + SCROLL_ZONE_PX, 100, 700)).toBe(0)
    expect(edgeSpeed(100, 100, 700)).toBe(-SCROLL_MAX_PX)
    expect(edgeSpeed(50, 100, 700)).toBe(-SCROLL_MAX_PX)
    expect(edgeSpeed(700, 100, 700)).toBe(SCROLL_MAX_PX)
    expect(edgeSpeed(700 - SCROLL_ZONE_PX / 2, 100, 700)).toBe(Math.ceil(SCROLL_MAX_PX / 2))
    // A view too low for two bands – no scroll at its edges.
    expect(edgeSpeed(100, 100, 100 + 2 * SCROLL_ZONE_PX)).toBe(0)
  })
})

describe('hak usePressGesture', () => {
  let root: Root | null = null
  let host: HTMLElement | null = null
  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    root = host = null
  })

  function mount(enabled: boolean): PressGesture {
    let api: PressGesture | null = null
    function Probe() {
      api = usePressGesture(enabled)
      return createElement('div', { 'data-testid': 'probe' })
    }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(Probe)))
    return api!
  }
  const fire = (type: string, x: number, y: number, pointerId = 1) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 })
    Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
    act(() => void window.dispatchEvent(e))
    return e
  }
  const touchMove = () => {
    const e = new Event('touchmove', { bubbles: true, cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }

  it('dotyk w oknie telefonu: chwyt blokuje przesuwanie widoku (touch-action none, touchmove anulowany), puszczenie – menu, kolejny klik połknięty', () => {
    const press = mount(true)
    const el = document.createElement('button')
    el.style.touchAction = 'pan-y'
    document.body.append(el)
    const onHold = vi.fn()
    const onMenu = vi.fn()
    expect(press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold, onMenu })).toBe(true)
    // Before the grab the browser's pan goes on.
    expect(touchMove()).toBe(false)
    // Chrome's long press: no menu of its own while the finger is down.
    const menuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    el.dispatchEvent(menuEvent)
    expect(menuEvent.defaultPrevented).toBe(true)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(onHold).toHaveBeenCalledWith({ x: 10, y: 100 })
    expect(press.phase()).toBe('held')
    expect(el.style.touchAction).toBe('none')
    expect(touchMove()).toBe(true)
    fire('pointerup', 10, 100)
    expect(onMenu).toHaveBeenCalledWith({ x: 10, y: 100 })
    expect(press.phase()).toBe('idle')
    expect(el.style.touchAction).toBe('pan-y')
    expect(touchMove()).toBe(false)
    // The click the browser may still send after the held finger lands on nothing.
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(onClick).not.toHaveBeenCalled()
    // The next one is a click again.
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(onClick).toHaveBeenCalledTimes(1)
    el.remove()
  })

  it('połykanie kliku kończy następne naciśnięcie albo upływ czasu', () => {
    const press = mount(true)
    const el = document.createElement('button')
    document.body.append(el)
    press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold: () => undefined })
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    fire('pointerup', 10, 100)
    act(() => void vi.advanceTimersByTime(MUTE_CLICK_MS))
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    expect(onClick).toHaveBeenCalledTimes(1)
    el.remove()
  })

  it('ruch palca po chwycie – przeciąganie (`onDrag`), puszczenie – upuszczenie bez menu', () => {
    const press = mount(true)
    const el = document.createElement('button')
    document.body.append(el)
    const onDrag = vi.fn()
    const onMenu = vi.fn()
    const onEnd = vi.fn()
    press.start({ pointerId: 7, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold: () => undefined, onDrag, onMenu, onEnd })
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    fire('pointermove', 10, 140, 7)
    expect(onDrag).toHaveBeenCalledWith({ x: 10, y: 140 })
    expect(press.phase()).toBe('dragging')
    fire('pointerup', 10, 140, 7)
    expect(onMenu).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledWith('drop')
    el.remove()
  })

  it('ruch przed chwytem – przewijanie: nic się nie dzieje, touchmove nie jest anulowany', () => {
    const press = mount(true)
    const el = document.createElement('button')
    document.body.append(el)
    const onHold = vi.fn()
    const onEnd = vi.fn()
    press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold, onEnd })
    fire('pointermove', 10, 130)
    act(() => void vi.advanceTimersByTime(HOLD_MS * 2))
    expect(onHold).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledWith('scroll')
    expect(touchMove()).toBe(false)
    el.remove()
  })

  it('mysz i okno komputera nie biorą gestu (start – false)', () => {
    const el = document.createElement('button')
    const phone = mount(true)
    expect(phone.start({ pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 }, { el, axes: 'y', onHold: () => undefined })).toBe(false)
    act(() => root?.unmount())
    host?.remove()
    const pc = mount(false)
    expect(pc.start({ pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 }, { el, axes: 'y', onHold: () => undefined })).toBe(false)
    expect(pc.phase()).toBe('idle')
  })
})
