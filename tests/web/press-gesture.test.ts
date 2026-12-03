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
import { edgeSpeed, HOLD_MS, HOLD_SLOP_PX, MUTE_CLICK_MS, PressMachine, SCROLL_MAX_PX, SCROLL_ZONE_PX, touchEdgeAt, usePressGesture, type PressEnd, type PressGesture, type PressStart } from '@renderer/lib/usePressGesture'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function machine() {
  const log: string[] = []
  const m = new PressMachine({
    onHold: (at) => (log.push(`hold ${at.x},${at.y}`), true),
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

  it('przytrzymanie, które niczego nie chwyta (`onHold` → false) – ruch nie przeciąga; puszczenie – menu', () => {
    const log: string[] = []
    const m = new PressMachine({ onHold: () => (log.push('hold'), false), onMenu: (at) => log.push(`menu ${at.x},${at.y}`), onDrag: () => log.push('drag'), onEnd: (how) => log.push(`end ${how}`) })
    m.down(1, { x: 10, y: 100 })
    vi.advanceTimersByTime(HOLD_MS)
    expect(m.move(1, { x: 10, y: 160 })).toBe('held')
    expect(m.up(1)).toBe('menu')
    expect(log).toEqual(['hold', 'menu 10,100', 'end menu'])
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

  /** The hook in a screen whose root (`press.area`, the probe) holds the tiles. */
  function mount(enabled: boolean): PressGesture {
    let api: PressGesture | null = null
    function Probe() {
      api = usePressGesture(enabled)
      return createElement('div', { 'data-testid': 'probe', ref: api.area })
    }
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    act(() => root!.render(createElement(Probe)))
    return api!
  }
  /** A tile of the screen (inside its root). */
  const tile = (touchAction = '') => {
    const el = document.createElement('button')
    el.style.touchAction = touchAction
    document.querySelector('[data-testid="probe"]')!.append(el)
    return el
  }
  const fire = (type: string, x: number, y: number, pointerId = 1, target: EventTarget = window) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 })
    Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } })
    act(() => void target.dispatchEvent(e))
    return e
  }
  /** A finger's move over `target` (it starts on a tile of the screen): true – the browser's pan cancelled. */
  const touchMove = (target: EventTarget) => {
    const e = new Event('touchmove', { bubbles: true, cancelable: true })
    target.dispatchEvent(e)
    return e.defaultPrevented
  }
  /** The click a browser sends after a finger (its `detail` 1); `detail` 0 – the keyboard's. */
  const clickOf = (detail = 1) => new MouseEvent('click', { bubbles: true, cancelable: true, detail })
  const held = (press: PressGesture, el: HTMLElement, o: Partial<PressStart> = {}) => {
    expect(press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold: () => true, ...o })).toBe(true)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(press.phase()).toBe('held')
  }

  it('dotyk w oknie telefonu: chwyt blokuje przesuwanie widoku (touch-action none, touchmove anulowany), puszczenie – menu, kolejny klik połknięty', () => {
    const press = mount(true)
    const el = tile('pan-y')
    const onHold = vi.fn(() => true)
    const onMenu = vi.fn()
    expect(press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold, onMenu })).toBe(true)
    // Before the grab the browser's pan goes on.
    expect(touchMove(el)).toBe(false)
    // Chrome's long press: no menu of its own while the finger is down.
    const menuEvent = new MouseEvent('contextmenu', { bubbles: true, cancelable: true })
    el.dispatchEvent(menuEvent)
    expect(menuEvent.defaultPrevented).toBe(true)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(onHold).toHaveBeenCalledWith({ x: 10, y: 100 })
    expect(press.phase()).toBe('held')
    expect(el.style.touchAction).toBe('none')
    expect(touchMove(el)).toBe(true)
    fire('pointerup', 10, 100)
    expect(onMenu).toHaveBeenCalledWith({ x: 10, y: 100 })
    expect(press.phase()).toBe('idle')
    expect(el.style.touchAction).toBe('pan-y')
    expect(touchMove(el)).toBe(false)
    // The click the browser may still send after the held finger lands on nothing.
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    el.dispatchEvent(clickOf())
    expect(onClick).not.toHaveBeenCalled()
    // The next one is a click again.
    el.dispatchEvent(clickOf())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('połykanie kliku kończy następne naciśnięcie albo upływ czasu', () => {
    const press = mount(true)
    const el = tile()
    held(press, el)
    fire('pointerup', 10, 100)
    act(() => void vi.advanceTimersByTime(MUTE_CLICK_MS))
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    el.dispatchEvent(clickOf())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('klik klawiatury (`detail` 0) po przytrzymaniu nie jest połykany; klik palca – tak', () => {
    const press = mount(true)
    const el = tile()
    held(press, el)
    fire('pointerup', 10, 100)
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    el.dispatchEvent(clickOf(0))
    expect(onClick).toHaveBeenCalledTimes(1)
    // The finger's click is still muted.
    el.dispatchEvent(clickOf())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('ruch palca po chwycie – przeciąganie (`onDrag`), puszczenie – upuszczenie bez menu', () => {
    const press = mount(true)
    const el = tile()
    const onDrag = vi.fn()
    const onMenu = vi.fn()
    const onEnd = vi.fn()
    press.start({ pointerId: 7, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold: () => true, onDrag, onMenu, onEnd })
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    fire('pointermove', 10, 140, 7)
    expect(onDrag).toHaveBeenCalledWith({ x: 10, y: 140 })
    expect(press.phase()).toBe('dragging')
    fire('pointerup', 10, 140, 7)
    expect(onMenu).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledWith('drop', false)
  })

  it('przytrzymanie, które niczego nie chwyta – ruch palca nie przeciąga i nie przewija przy krawędzi; puszczenie – menu', () => {
    const press = mount(true)
    const el = tile()
    const onDrag = vi.fn()
    const onMenu = vi.fn()
    const frame = vi.spyOn(window, 'requestAnimationFrame')
    held(press, el, { onHold: () => false, onDrag, onMenu })
    // Down to the bottom edge of the window and kept there.
    fire('pointermove', 10, 100 + HOLD_SLOP_PX * 4)
    fire('pointermove', 10, window.innerHeight)
    expect(press.phase()).toBe('held')
    expect(onDrag).not.toHaveBeenCalled()
    expect(frame).not.toHaveBeenCalled()
    // The pan stays cancelled while the finger is down.
    expect(touchMove(el)).toBe(true)
    fire('pointerup', 10, window.innerHeight)
    expect(onMenu).toHaveBeenCalledWith({ x: 10, y: 100 })
  })

  it('ruch przed chwytem – przewijanie: nic się nie dzieje, touchmove nie jest anulowany', () => {
    const press = mount(true)
    const el = tile()
    const onHold = vi.fn(() => true)
    const onEnd = vi.fn()
    press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold, onEnd })
    fire('pointermove', 10, 130)
    act(() => void vi.advanceTimersByTime(HOLD_MS * 2))
    expect(onHold).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledWith('scroll', false)
    expect(touchMove(el)).toBe(false)
  })

  it('touchmove poza ekranem z gestem (jego korzeniem `area`) jest przeglądarki – poza przytrzymaniem; w przytrzymaniu anulowany i tam (drugi palec)', () => {
    const press = mount(true)
    const el = tile()
    // A touch begun elsewhere (the bottom menu, a sheet) – its pan is the browser's.
    const other = document.createElement('div')
    document.body.append(other)
    expect(press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold: () => true })).toBe(true)
    expect(touchMove(other)).toBe(false)
    act(() => void vi.advanceTimersByTime(HOLD_MS))
    expect(touchMove(el)).toBe(true)
    // A second finger begun outside the screen's root while a block is held: its pan would scroll the view under the held finger.
    expect(touchMove(other)).toBe(true)
    fire('pointerup', 10, 100)
    expect(touchMove(other)).toBe(false)
    expect(touchMove(el)).toBe(false)
    other.remove()
  })

  describe('kafelek zniknął w trakcie naciśnięcia (synchronizacja) – naciśnięcie się kończy', () => {
    it('`touchend` na odłączonym kafelku (iOS nie niesie go do okna): naciśnięcie anulowane, widok znów się przewija, następne naciśnięcie działa', () => {
      const press = mount(true)
      const el = tile()
      const onEnd = vi.fn()
      const onMenu = vi.fn()
      held(press, el, { onEnd, onMenu })
      el.remove()
      act(() => void el.dispatchEvent(new Event('touchend', { bubbles: true })))
      expect(press.phase()).toBe('idle')
      expect(onEnd).toHaveBeenCalledWith('cancel', false)
      // No menu of a block that is gone.
      expect(onMenu).not.toHaveBeenCalled()
      const next = tile()
      expect(touchMove(next)).toBe(false)
      expect(touchMove(document.body)).toBe(false)
      held(press, next)
      expect(touchMove(next)).toBe(true)
      fire('pointerup', 10, 100)
      expect(touchMove(next)).toBe(false)
    })

    it('`touchcancel` i `pointerup` na odłączonym kafelku – też', () => {
      const press = mount(true)
      const a = tile()
      held(press, a)
      a.remove()
      act(() => void a.dispatchEvent(new Event('touchcancel', { bubbles: true })))
      expect(press.phase()).toBe('idle')
      const b = tile()
      held(press, b)
      b.remove()
      fire('pointerup', 10, 100, 1, b)
      expect(press.phase()).toBe('idle')
    })

    it('`lostpointercapture` (dokument dostaje go, gdy cel przechwycenia zniknął): naciśnięcie anulowane; na kafelku, który jest – nic', () => {
      const press = mount(true)
      const el = tile()
      held(press, el)
      // A capture moved within the tile (the screen captures the pointer on its tile) – the press goes on.
      fire('lostpointercapture', 10, 100, 1, el)
      expect(press.phase()).toBe('held')
      el.remove()
      fire('lostpointercapture', 10, 100, 1, document)
      expect(press.phase()).toBe('idle')
      expect(touchMove(tile())).toBe(false)
    })

    it('nowe naciśnięcie palca przy żywym starym: kafelek odłączony albo ten sam palec (jego puszczenie zginęło) – stare się kończy; drugi palec przy chwycie („Kopiuj”) – nie', () => {
      const press = mount(true)
      const el = tile()
      held(press, el)
      // „Kopiuj” of the grab: another finger while the block is held.
      fire('pointerdown', 200, 20, 2, document.body)
      expect(press.phase()).toBe('held')
      el.remove()
      fire('pointerdown', 200, 20, 3, document.body)
      expect(press.phase()).toBe('idle')
      const next = tile()
      held(press, next)
      // The same finger down again: its release was never heard.
      fire('pointerdown', 50, 50, 1, document.body)
      expect(press.phase()).toBe('idle')
      expect(touchMove(next)).toBe(false)
    })

    it('naciśnięcie zakończone nowym palcem (ten sam palec jeszcze raz, inny przy zniknięciu kafelka) – klik tego palca nie jest połykany', () => {
      const press = mount(true)
      const el = tile()
      const onEnd = vi.fn()
      held(press, el, { onEnd })
      const onClick = vi.fn()
      const next = tile()
      next.addEventListener('click', onClick)
      // The same finger down again on another tile (its release never heard): the old press is over – the tap that follows is a click.
      fire('pointerdown', 50, 50, 1, next)
      expect(press.phase()).toBe('idle')
      fire('pointerup', 50, 50, 1, next)
      next.dispatchEvent(clickOf())
      expect(onClick).toHaveBeenCalledTimes(1)
      // The screen hears it was a new finger (no mute of its own either).
      expect(onEnd).toHaveBeenCalledWith('cancel', true)
      // Another finger down by a tile gone from the page – the same.
      held(press, next)
      next.remove()
      const third = tile()
      third.addEventListener('click', onClick)
      fire('pointerdown', 60, 60, 3, third)
      expect(press.phase()).toBe('idle')
      fire('pointerup', 60, 60, 3, third)
      third.dispatchEvent(clickOf())
      expect(onClick).toHaveBeenCalledTimes(2)
    })

    it('kafelek zniknął przed upływem przytrzymania – nic nie jest chwytane (`onHold` nie przychodzi), naciśnięcie się kończy', () => {
      const press = mount(true)
      const el = tile('pan-y')
      const onHold = vi.fn(() => true)
      const onEnd = vi.fn()
      expect(press.start({ pointerId: 1, pointerType: 'touch', clientX: 10, clientY: 100 }, { el, axes: 'y', onHold, onEnd })).toBe(true)
      el.remove()
      act(() => void vi.advanceTimersByTime(HOLD_MS))
      expect(onHold).not.toHaveBeenCalled()
      expect(press.phase()).toBe('idle')
      expect(onEnd).toHaveBeenCalledWith('cancel', false)
      expect(el.style.touchAction).toBe('pan-y')
      const next = tile()
      expect(touchMove(next)).toBe(false)
      expect(touchMove(document.body)).toBe(false)
      // Nothing was held: the next tap is a click.
      const onClick = vi.fn()
      next.addEventListener('click', onClick)
      next.dispatchEvent(clickOf())
      expect(onClick).toHaveBeenCalledTimes(1)
    })

    it('kafelek zniknął w trakcie przewijania przy krawędzi – widok nie przewija się dalej, naciśnięcie się kończy', () => {
      const frames: FrameRequestCallback[] = []
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
      vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
      const press = mount(true)
      // The view that scrolls (600 px of 2000) with the tile in it.
      const box = document.createElement('div')
      box.style.overflowY = 'auto'
      Object.defineProperties(box, { scrollHeight: { value: 2000 }, clientHeight: { value: 600 } })
      box.getBoundingClientRect = () => ({ left: 0, top: 0, right: 400, bottom: 600, width: 400, height: 600, x: 0, y: 0, toJSON: () => ({}) })
      document.querySelector('[data-testid="probe"]')!.append(box)
      const el = document.createElement('button')
      box.append(el)
      const onScroll = vi.fn()
      const onEnd = vi.fn()
      held(press, el, { onScroll, onEnd })
      // Dragged down to the bottom band of the view: it scrolls a frame at a time.
      fire('pointermove', 10, 590)
      expect(press.phase()).toBe('dragging')
      expect(frames).toHaveLength(1)
      act(() => frames.shift()!(0))
      const top = box.scrollTop
      expect(top).toBeGreaterThan(0)
      expect(onScroll).toHaveBeenCalledTimes(1)
      expect(frames).toHaveLength(1)
      // The day read anew: the tile is gone – the next frame scrolls nothing and ends the press.
      el.remove()
      act(() => frames.shift()!(0))
      expect(box.scrollTop).toBe(top)
      expect(onScroll).toHaveBeenCalledTimes(1)
      expect(frames).toHaveLength(0)
      expect(press.phase()).toBe('idle')
      expect(onEnd).toHaveBeenCalledWith('cancel', false)
    })
  })

  it('mysz i okno komputera nie biorą gestu (start – false)', () => {
    const el = document.createElement('button')
    const phone = mount(true)
    expect(phone.start({ pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 }, { el, axes: 'y', onHold: () => true })).toBe(false)
    act(() => root?.unmount())
    host?.remove()
    const pc = mount(false)
    expect(pc.start({ pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 }, { el, axes: 'y', onHold: () => true })).toBe(false)
    expect(pc.phase()).toBe('idle')
  })
})
