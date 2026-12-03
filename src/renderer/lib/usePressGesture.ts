/**
 * The phone's touch on a block (TEL6, D813): the one press gesture of the axis of „Dziś”, of „Szablony” and of the columns of „Tydzień” / „3 dni”.
 * A tap is a click (the browser's own); a finger moved before the hold scrolls the view (the browser's pan – a block never moves); a finger
 * held still `HOLD_MS` (no more than `HOLD_SLOP_PX` off) is the grab – from then on the finger drags the block (the screen's own drag, the same
 * rules and save as the mouse on a computer), and let go without a move it is the menu of the right button. While a block is grabbed the view
 * scrolls at its edges (`edgeSpeed`). Only a touch of the phone's window (`pointerType === 'touch'` inside `CompactContext`): the mouse, and
 * every computer, go the old way.
 *
 * The browser keeps the pan until the grab: the tile has `touch-action: pan-y` (`pan-x pan-y` in the columns) and the moves are left alone;
 * from the grab on `touch-action` is `none` and a window `touchmove` listener (not passive – iOS needs one from the start, see `holdTouch`)
 * cancels the pan. The click a browser may send after a held finger is swallowed (`muteClick`), so is its `contextmenu` (Chrome's long press).
 */
import { useEffect, useRef } from 'react'

/** How long a still finger makes a grab (ms). */
export const HOLD_MS = 450
/** How far a finger may wander before the grab and still be still – and after it, before it drags (px). */
export const HOLD_SLOP_PX = 8
/** The touch zone of a block's edge (px from the edge into the tile): a grab there changes the length, as the handles of a computer do (D365). */
export const TOUCH_EDGE_PX = 24
/** The band at an edge of the view where a grabbed block scrolls it (px), and the speed at the very edge (px a frame). */
export const SCROLL_ZONE_PX = 48
export const SCROLL_MAX_PX = 14
/** The click a held finger may still bring (iOS) is no click for this long, unless another press comes first (ms). */
export const MUTE_CLICK_MS = 700
/** The mouse's events of a tap the browser makes after a touch – none of them is the held finger's. */
const MUTED = ['mousedown', 'mouseup', 'click'] as const

export interface Point {
  x: number
  y: number
}

/** `pressing` – down, waiting for the hold; `held` – grabbed, not moved; `dragging` – grabbed and moved past the slop. */
export type PressPhase = 'idle' | 'pressing' | 'held' | 'dragging'
/** How a press ended: a tap (up before the hold), a scroll (moved before it, or the browser took it), the menu, a drop, or cancelled after the hold. */
export type PressEnd = 'tap' | 'scroll' | 'menu' | 'drop' | 'cancel'

export interface PressEvents {
  /** The grab: the finger held still `HOLD_MS` at `at`. */
  onHold: (at: Point) => void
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
    this.timer = setTimeout(() => {
      this.timer = null
      if (this.phase !== 'pressing') return
      this.phase = 'held'
      this.holdAt = this.last
      this.on.onHold(this.last)
    }, this.o.holdMs)
    return true
  }

  /** The finger moved: before the grab, past the slop – a scroll (the press is over); after it, past the slop – the drag. */
  move(pointer: number, at: Point): PressPhase {
    if (pointer !== this.pointer) return this.phase
    this.last = at
    if (this.phase === 'pressing' && far(at, this.from, this.o.slop)) this.finish('scroll')
    else if (this.phase === 'held' && this.holdAt && far(at, this.holdAt, this.o.slop)) {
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
    this.on.onEnd?.(how)
  }
}

/**
 * A block's edge under a finger (TEL6, D365 on a touch): the top or the bottom `TOUCH_EDGE_PX` of a tile `height` px high, `offset` px from its
 * top – only an edge the block has (`has`). A tile under two zones and a body (`3 × 24` px) has no top edge by touch, one under two zones no edge at
 * all (its length – in the block's sheet): the body of a low tile stays big enough to grab.
 */
export function touchEdgeAt(offset: number, height: number, has: { top: boolean; end: boolean }): 'top' | 'end' | null {
  if (height < 2 * TOUCH_EDGE_PX) return null
  if (has.top && height >= 3 * TOUCH_EDGE_PX && offset < TOUCH_EDGE_PX) return 'top'
  if (has.end && offset >= height - TOUCH_EDGE_PX) return 'end'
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

// One window listener for every grab (iOS cancels a pan only from a `touchmove` listener that was there before the touch began – it stays
// installed while any screen with the gesture is mounted, and cancels only while a block is held).
let holds = 0
let users = 0
const holdTouch = (e: TouchEvent): void => {
  if (holds > 0 && e.cancelable) e.preventDefault()
}
function useTouchHolder(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    if (users++ === 0) window.addEventListener('touchmove', holdTouch, { passive: false })
    return () => {
      if (--users === 0) window.removeEventListener('touchmove', holdTouch)
    }
  }, [enabled])
}

/** What a screen gives for a press it starts (`PressGesture.start`). */
export interface PressStart extends PressEvents {
  /** The tile pressed: its `touch-action` is `none` while it is held; its scrolling ancestors scroll at their edges. */
  el: HTMLElement
  /** The view scrolls along: the axis of a day – up and down (`y`), the columns – also sideways (`xy`). */
  axes: 'y' | 'xy'
  /** The view scrolled under a held finger (the scroll at an edge): the screen counts the drag's place again (the finger did not move). */
  onScroll?: () => void
}

export interface PressGesture {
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
  useTouchHolder(enabled)
  const live = useRef<{ machine: PressMachine; off: () => void; scrolled: () => Point } | null>(null)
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
      const scrolled = (): Point => (held ? { x: (boxes.x?.scrollLeft ?? 0) - base.x, y: (boxes.y?.scrollTop ?? 0) - base.y } : { x: 0, y: 0 })
      /** One frame of the scroll at an edge while the block is dragged: on – the next one. */
      const scrollStep = () => {
        frame = null
        if (machine.phase !== 'dragging') return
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
          held = true
          holds++
          base = { x: boxes.x?.scrollLeft ?? 0, y: boxes.y?.scrollTop ?? 0 }
          s.el.style.touchAction = 'none'
          s.onHold(at)
        },
        onMenu: s.onMenu,
        onDrag: s.onDrag,
        onEnd: (how) => {
          off()
          if (held) {
            holds--
            s.el.style.touchAction = touchAction
            muteClick()
          }
          live.current = null
          s.onEnd?.(how)
        }
      })
      // The window's listeners in the capture phase: the machine knows the phase of a move before the screen's handlers read it.
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== machine.pointer) return
        finger = { x: ev.clientX, y: ev.clientY }
        if (machine.move(ev.pointerId, finger) === 'dragging' && frame == null) frame = requestAnimationFrame(scrollStep)
      }
      const up = (ev: PointerEvent) => void machine.up(ev.pointerId)
      const cancel = (ev: PointerEvent) => machine.cancel(ev.pointerId)
      // Chrome's long press is a `contextmenu` (a phone's has none): the gesture's menu is the screen's own, at the release.
      const menu = (ev: Event) => {
        ev.preventDefault()
        ev.stopPropagation()
      }
      window.addEventListener('pointermove', move, true)
      window.addEventListener('pointerup', up, true)
      window.addEventListener('pointercancel', cancel, true)
      window.addEventListener('contextmenu', menu, true)
      const off = () => {
        if (frame != null) cancelAnimationFrame(frame)
        frame = null
        window.removeEventListener('pointermove', move, true)
        window.removeEventListener('pointerup', up, true)
        window.removeEventListener('pointercancel', cancel, true)
        window.removeEventListener('contextmenu', menu, true)
      }
      live.current = { machine, off, scrolled }
      machine.down(e.pointerId, finger)
      return true
    }
  }
  return api.current
}
