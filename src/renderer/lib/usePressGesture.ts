/**
 * The phone's touch on a block (TEL6, D813): the one press gesture of the axis of „Dziś”, of „Szablony” and of the columns of „Tydzień” / „3 dni”.
 * A tap is a click (the browser's own); a finger moved before the hold scrolls the view (the browser's pan – a block never moves); a finger
 * held still `HOLD_MS` (no more than `HOLD_SLOP_PX` off) is the grab – from then on the finger drags the block (the screen's own drag, the same
 * rules and save as the mouse on a computer), and let go without a move it is the menu of the right button. A hold on what does not move (`onHold`
 * answers false) stays a hold: the finger's moves drag nothing, its release is the menu. While a block is grabbed the view scrolls at its edges
 * (`edgeSpeed`). Only a touch of the phone's window (`pointerType === 'touch'` inside `CompactContext`): the mouse, and every computer, go the old way.
 *
 * The browser keeps the pan until the grab: the tile has `touch-action: pan-y` (`pan-x pan-y` in the columns) and the moves are left alone;
 * from the grab on `touch-action` is `none` and a `touchmove` listener on the screen's root (`PressGesture.area` – not passive, there from the
 * mount: iOS and Chrome cancel a pan only from a listener that was there before the touch began) cancels the pan; while a tile is held one on the
 * document cancels it too (a second finger begun outside the root). The click a browser may send after a held finger is swallowed (`muteClick`) –
 * not when a new finger down ended the press (its tap is its own) – so is its `contextmenu` (Chrome's long press). A press whose tile is gone from
 * the page (the day read anew) ends at the first sign of it – the hold's timer, a frame of the scroll at an edge, the finger's end, which the
 * browser sends to the tile it began on, never to the window.
 */
import { useCallback, useEffect, useRef, type RefCallback } from 'react'

/** How long a still finger makes a grab (ms). */
export const HOLD_MS = 450
/** How far a finger may wander before the grab and still be still – and after it, before it drags (px). */
export const HOLD_SLOP_PX = 8
/** The touch zone of a block's edge (px from the edge into the tile): a grab there changes the length, as the handles of a computer do (D365). */
export const TOUCH_EDGE_PX = 24
/** The same on the phone's „Gęsta” (D902): 16 px – a block of about 45 min (a tile of 32 px) has its bottom edge by touch on the axis of 44 px an hour. */
export const TOUCH_EDGE_DENSE_PX = 16
/** The band at an edge of the view where a grabbed block scrolls it (px), and the speed at the very edge (px a frame). */
export const SCROLL_ZONE_PX = 48
export const SCROLL_MAX_PX = 14
/** The click a held finger may still bring (iOS) is no click for this long, unless another press comes first (ms). */
export const MUTE_CLICK_MS = 700
/** The mouse's events of a tap the browser makes after a touch – none of them is the held finger's. */
const MUTED = ['mousedown', 'mouseup', 'click'] as const
/** The ends of a finger the pressed tile hears itself (a tile gone from the page gets them – the window does not). */
const TILE_ENDS = ['pointerup', 'pointercancel', 'touchend', 'touchcancel'] as const

export interface Point {
  x: number
  y: number
}

/** `pressing` – down, waiting for the hold; `held` – held (grabbed and not moved past the slop, or nothing to grab); `dragging` – grabbed and moved past the slop. */
export type PressPhase = 'idle' | 'pressing' | 'held' | 'dragging'
/** How a press ended: a tap (up before the hold), a scroll (moved before it, or the browser took it), the menu, a drop, or cancelled after the hold. */
export type PressEnd = 'tap' | 'scroll' | 'menu' | 'drop' | 'cancel'

export interface PressEvents {
  /**
   * The finger held still `HOLD_MS` at `at`: true – the screen grabbed something (a move past the slop drags it); false – nothing to grab (a block that
   * does not move, a day of the month): the hold stays a hold – its moves drag nothing, its release is the menu.
   */
  onHold: (at: Point) => boolean
  /** Let go after the grab without a move past the slop – the menu of the right button (left out: nothing). */
  onMenu?: (at: Point) => void
  /** The finger moved past the slop after the grab: the drag begins (the screen's drag reads the pointer's moves itself). */
  onDrag?: (at: Point) => void
  /** The press is over, however (`tap` and `scroll` – before any grab). */
  onEnd?: (how: PressEnd) => void
}

const far = (a: Point, b: Point, px: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) > px

/**
 * The press of one finger as a machine of its phases (pure but for its timer – `setTimeout`, so the tests' clock drives it). Another finger
 * (a second pointer) is never its own: it is the screen's (the „Kopiuj” of a grab).
 */
export class PressMachine {
  phase: PressPhase = 'idle'
  pointer: number | null = null
  private from: Point = { x: 0, y: 0 }
  private last: Point = { x: 0, y: 0 }
  private holdAt: Point | null = null
  private grabbed = false
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly on: PressEvents,
    private readonly o: { holdMs: number; slop: number } = { holdMs: HOLD_MS, slop: HOLD_SLOP_PX }
  ) {}

  /** A finger down; false – a press is going on already (the finger is not taken). */
  down(pointer: number, at: Point): boolean {
    if (this.phase !== 'idle') return false
    this.phase = 'pressing'
    this.pointer = pointer
    this.from = at
    this.last = at
    this.holdAt = null
    this.grabbed = false
    this.timer = setTimeout(() => {
      this.timer = null
      if (this.phase !== 'pressing') return
      this.phase = 'held'
      this.holdAt = this.last
      this.grabbed = this.on.onHold(this.last)
    }, this.o.holdMs)
    return true
  }

  /** The finger moved: before the grab, past the slop – a scroll (the press is over); after it, past the slop – the drag (a hold that grabbed nothing stays held). */
  move(pointer: number, at: Point): PressPhase {
    if (pointer !== this.pointer) return this.phase
    this.last = at
    if (this.phase === 'pressing' && far(at, this.from, this.o.slop)) this.finish('scroll')
    else if (this.phase === 'held' && this.grabbed && this.holdAt && far(at, this.holdAt, this.o.slop)) {
      this.phase = 'dragging'
      this.on.onDrag?.(at)
    }
    return this.phase
  }

  /** The finger let go: a tap, the menu (held, not moved) or a drop. */
  up(pointer: number): PressEnd | null {
    if (pointer !== this.pointer) return null
    const how: PressEnd = this.phase === 'pressing' ? 'tap' : this.phase === 'held' ? 'menu' : 'drop'
    if (how === 'menu' && this.holdAt) this.on.onMenu?.(this.holdAt)
    this.finish(how)
    return how
  }

  /** The browser took the touch (its pan, `pointercancel`) or the screen ends it: before the grab – a scroll, after it – cancelled. */
  cancel(pointer?: number): void {
    if (this.phase === 'idle' || (pointer != null && pointer !== this.pointer)) return
    this.finish(this.phase === 'pressing' ? 'scroll' : 'cancel')
  }

  private finish(how: PressEnd): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.phase = 'idle'
    this.pointer = null
    this.holdAt = null
    this.grabbed = false
    this.on.onEnd?.(how)
  }
}

/**
 * A block's edge under a finger (TEL6, D365 on a touch): the top or the bottom `TOUCH_EDGE_PX` of a tile `height` px high, `offset` px from its
 * top – only an edge the block has (`has`). A tile under two zones and a body (`3 × 24` px) has no top edge by touch, one under two zones no edge at
 * all (its length – in the block's sheet): the body of a low tile stays big enough to grab.
 */
export function touchEdgeAt(offset: number, height: number, has: { top: boolean; end: boolean }, zone = TOUCH_EDGE_PX): 'top' | 'end' | null {
  if (height < 2 * zone) return null
  if (has.top && height >= 3 * zone && offset < zone) return 'top'
  if (has.end && offset >= height - zone) return 'end'
  return null
}

/**
 * How fast a grabbed block scrolls its view (px a frame, signed): the finger at `pos` within `SCROLL_ZONE_PX` of the view's `lo` or `hi` edge
 * – faster the nearer it is (`SCROLL_MAX_PX` at the edge and past it); elsewhere 0.
 */
export function edgeSpeed(pos: number, lo: number, hi: number): number {
  if (hi - lo <= 2 * SCROLL_ZONE_PX) return 0
  if (pos < lo + SCROLL_ZONE_PX) return -Math.ceil(SCROLL_MAX_PX * Math.min(1, (lo + SCROLL_ZONE_PX - pos) / SCROLL_ZONE_PX))
  if (pos > hi - SCROLL_ZONE_PX) return Math.ceil(SCROLL_MAX_PX * Math.min(1, (pos - (hi - SCROLL_ZONE_PX)) / SCROLL_ZONE_PX))
  return 0
}

/** The nearest ancestor of `el` that scrolls along `axis` (has more to show than it shows and lets it scroll). */
export function scrollBox(el: HTMLElement, axis: 'x' | 'y'): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p)
    const over = axis === 'y' ? s.overflowY : s.overflowX
    if ((over === 'auto' || over === 'scroll') && (axis === 'y' ? p.scrollHeight > p.clientHeight : p.scrollWidth > p.clientWidth)) return p
  }
  return null
}

/** What a screen gives for a press it starts (`PressGesture.start`). */
export interface PressStart extends Omit<PressEvents, 'onEnd'> {
  /**
   * The press is over, however (`tap` and `scroll` – before any grab). `pressed` – a new finger down ended it (the same finger again, its release never
   * heard; another one by a tile gone): the click that follows is that finger's own – the screen mutes nothing for it.
   */
  onEnd?: (how: PressEnd, pressed: boolean) => void
  /** The tile pressed: its `touch-action` is `none` while it is held; its scrolling ancestors scroll at their edges. */
  el: HTMLElement
  /** The view scrolls along: the axis of a day – up and down (`y`), the columns – also sideways (`xy`). */
  axes: 'y' | 'xy'
  /** The view scrolled under a held finger (the scroll at an edge): the screen counts the drag's place again (the finger did not move). */
  onScroll?: () => void
}

export interface PressGesture {
  /**
   * The screen's root (its `ref`), an ancestor of every tile it presses: its `touchmove` listener (not passive, there from the mount – iOS and Chrome cancel
   * a pan only from a listener that was there before the touch began) cancels the pan while a tile is held – only the touches of this screen wait for it.
   */
  area: RefCallback<HTMLElement>
  /** A touch of the phone on a block: the press is the gesture's (true) – the screen takes no mouse path for it; false – not a touch, or a press goes on. */
  start: (e: { pointerId: number; pointerType: string; clientX: number; clientY: number }, s: PressStart) => boolean
  phase: () => PressPhase
  /** How far the view scrolled since the grab (px; the scroll at the edges): the drag's place counts it in. */
  scrolled: () => Point
  /** Ends a press going on (unmounted, another screen) – a grab is cancelled. */
  cancel: () => void
}

/** The press gesture of a screen (on only inside the phone's window – `enabled`); one finger at a time. */
export function usePressGesture(enabled: boolean): PressGesture {
  const live = useRef<{ machine: PressMachine; off: () => void; scrolled: () => Point } | null>(null)
  // A tile of this screen is held: the pan of its touch is cancelled.
  const holding = useRef(false)
  const area = useCallback<RefCallback<HTMLElement>>(
    (el) => {
      if (!enabled || !el) return
      const holdTouch = (e: TouchEvent) => {
        if (holding.current && e.cancelable) e.preventDefault()
      }
      el.addEventListener('touchmove', holdTouch, { passive: false })
      return () => el.removeEventListener('touchmove', holdTouch)
    },
    [enabled]
  )
  const mute = useRef<(() => void) | null>(null)
  useEffect(
    () => () => {
      live.current?.machine.cancel()
      mute.current?.()
    },
    []
  )
  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  /**
   * The click a held finger may bring after it is let go (iOS – with the mouse's press and release before it) – swallowed until the next press or
   * `MUTE_CLICK_MS`: it would land on what the release opened (the menu's backdrop) or open the day under it.
   */
  const muteClick = () => {
    mute.current?.()
    const swallow = (e: MouseEvent) => {
      // The keyboard's click (Enter, Space – no pointer) is no finger's.
      if (e.type === 'click' && e.detail === 0) return
      e.preventDefault()
      e.stopPropagation()
      if (e.type === 'click') done()
    }
    const timer = setTimeout(() => done(), MUTE_CLICK_MS)
    const done = () => {
      clearTimeout(timer)
      for (const type of MUTED) window.removeEventListener(type, swallow, true)
      window.removeEventListener('pointerdown', done, true)
      mute.current = null
    }
    for (const type of MUTED) window.addEventListener(type, swallow, true)
    window.addEventListener('pointerdown', done, true)
    mute.current = done
  }
  const api = useRef<PressGesture | null>(null)
  api.current ??= {
    area,
    phase: () => live.current?.machine.phase ?? 'idle',
    scrolled: () => live.current?.scrolled() ?? { x: 0, y: 0 },
    cancel: () => live.current?.machine.cancel(),
    start: (e, s) => {
      if (!enabledRef.current || e.pointerType !== 'touch' || live.current) return false
      const boxes = { y: scrollBox(s.el, 'y'), x: s.axes === 'xy' ? scrollBox(s.el, 'x') : null }
      let base = { x: 0, y: 0 }
      let finger: Point = { x: e.clientX, y: e.clientY }
      let frame: number | null = null
      let held = false
      const touchAction = s.el.style.touchAction
      // A new finger down is ending the press (`down`): the click after it is that finger's – nothing is muted.
      let pressed = false
      const scrolled = (): Point => (held ? { x: (boxes.x?.scrollLeft ?? 0) - base.x, y: (boxes.y?.scrollTop ?? 0) - base.y } : { x: 0, y: 0 })
      /** One frame of the scroll at an edge while the block is dragged: on – the next one; the tile gone from the page – the press is over, nothing scrolls. */
      const scrollStep = () => {
        frame = null
        if (machine.phase !== 'dragging' || gone()) return
        const rectOf = (b: HTMLElement) => {
          const r = b.getBoundingClientRect()
          return { top: Math.max(r.top, 0), bottom: Math.min(r.bottom, window.innerHeight), left: Math.max(r.left, 0), right: Math.min(r.right, window.innerWidth) }
        }
        let moved = false
        if (boxes.y) {
          const r = rectOf(boxes.y)
          const v = edgeSpeed(finger.y, r.top, r.bottom)
          const was = boxes.y.scrollTop
          if (v) boxes.y.scrollTop = was + v
          moved ||= boxes.y.scrollTop !== was
        }
        if (boxes.x) {
          const r = rectOf(boxes.x)
          const v = edgeSpeed(finger.x, r.left, r.right)
          const was = boxes.x.scrollLeft
          if (v) boxes.x.scrollLeft = was + v
          moved ||= boxes.x.scrollLeft !== was
        }
        if (!moved) return
        s.onScroll?.()
        frame = requestAnimationFrame(scrollStep)
      }
      const machine = new PressMachine({
        onHold: (at) => {
          // The tile gone from the page while the finger waited (the day read anew): nothing is grabbed – the press is over.
          if (gone()) return false
          held = true
          holding.current = true
          base = { x: boxes.x?.scrollLeft ?? 0, y: boxes.y?.scrollTop ?? 0 }
          s.el.style.touchAction = 'none'
          document.addEventListener('touchmove', holdAll, { passive: false })
          return s.onHold(at)
        },
        onMenu: s.onMenu,
        onDrag: s.onDrag,
        onEnd: (how) => {
          off()
          if (held) {
            holding.current = false
            s.el.style.touchAction = touchAction
            if (!pressed) muteClick()
          }
          live.current = null
          s.onEnd?.(how, pressed)
        }
      })
      /**
       * Held: every finger's pan is cancelled – also a second finger's begun outside the screen's root (its moves never pass `area`), which would scroll
       * the view under the held one. On only while held (the browser waits for it: the first finger's touch began over `area`'s listener).
       */
      const holdAll = (ev: TouchEvent) => {
        if (ev.cancelable) ev.preventDefault()
      }
      /**
       * The tile gone from the page while pressed (the day read anew – a sync): the press is cancelled (no menu, no drop of a block that is not there).
       * The browser sends the finger's end to the tile it began on – detached, so never to the window: the tile's own listeners hear it.
       */
      const gone = (): boolean => {
        if (s.el.isConnected) return false
        machine.cancel()
        return true
      }
      // The window's listeners in the capture phase: the machine knows the phase of a move before the screen's handlers read it.
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== machine.pointer || gone()) return
        finger = { x: ev.clientX, y: ev.clientY }
        if (machine.move(ev.pointerId, finger) === 'dragging' && frame == null) frame = requestAnimationFrame(scrollStep)
      }
      const up = (ev: PointerEvent) => {
        if (ev.pointerId === machine.pointer && !gone()) machine.up(ev.pointerId)
      }
      const cancel = (ev: PointerEvent) => machine.cancel(ev.pointerId)
      // The capture of a removed tile is lost to the document (Chrome); a capture moved within a tile that is there – nothing.
      const lost = (ev: PointerEvent) => {
        if (ev.pointerId === machine.pointer) gone()
      }
      // Another finger down: the press goes on („Kopiuj” of a grab), unless its tile is gone; the same finger down again – its release was never heard.
      // Either end is no mute of a click: the listeners of a mute set up now would never hear this press – its tap would be lost.
      const down = (ev: PointerEvent) => {
        if (ev.pointerType !== 'touch') return
        pressed = true
        try {
          if (ev.pointerId === machine.pointer) machine.cancel()
          else gone()
        } finally {
          pressed = false
        }
      }
      const ended = (ev: Event) => {
        if (!('pointerId' in ev) || ev.pointerId === machine.pointer) gone()
      }
      // Chrome's long press is a `contextmenu` (a phone's has none): the gesture's menu is the screen's own, at the release.
      const menu = (ev: Event) => {
        ev.preventDefault()
        ev.stopPropagation()
      }
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', up, true)
      window.addEventListener('pointercancel', cancel, true)
      window.addEventListener('lostpointercapture', lost, true)
      window.addEventListener('pointerdown', down, true)
      window.addEventListener('contextmenu', menu, true)
      for (const type of TILE_ENDS) s.el.addEventListener(type, ended)
      const off = () => {
        if (frame != null) cancelAnimationFrame(frame)
        frame = null
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', up, true)
        window.removeEventListener('pointercancel', cancel, true)
        window.removeEventListener('lostpointercapture', lost, true)
        window.removeEventListener('pointerdown', down, true)
        window.removeEventListener('contextmenu', menu, true)
        document.removeEventListener('touchmove', holdAll)
        for (const type of TILE_ENDS) s.el.removeEventListener(type, ended)
      }
      live.current = { machine, off, scrolled }
      machine.down(e.pointerId, finger)
      return true
    }
  }
  api.current.area = area
  return api.current
}
