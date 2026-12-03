/**
 * D830: the content scrolled down takes the phone's sync line and its bar „Teraz” away, scrolled up (or at its top) brings them back – as
 * Safari's address bar. One listener for every screen: `scroll` does not bubble, so the shell's root hears each scrolling element (the day's
 * axis, a page's `main`, the week's own scroll, „Więcej”) in the capture phase; the room closes with `ScrollAway` (`usePhoneChrome.hidden`).
 *
 * `awayStep` – the pure machine. Hysteresis: away after `AWAY_HIDE_PX` down from the highest point since it was last on view, back after
 * `AWAY_SHOW_PX` up from the lowest since it went – a finger's small back-and-forth never flickers; at the top (≤ `AWAY_TOP_PX`) always back.
 * Content that scrolls less than `AWAY_ROOM_PX` keeps it (nothing to win, and nothing to scroll back with). Only a scroll of a finger counts:
 * while it is on the screen, and its momentum after the lift (D831 – as Safari; `flingStep`: the element the finger scrolled, scrolls coming
 * without a pause longer than `AWAY_FLING_GAP_MS`, `AWAY_FLING_MS` at most, the next touch ends it) – a wheel's the same way. The axis set to
 * „now” by the code, a tile scrolled into view before a tap (a tap scrolls nothing: no momentum), a position restored, an element seen for
 * the first time only re-anchor; so does a scroll sideways (`scrollTop` unchanged) and one of an element with no more than `AWAY_TOP_PX`
 * to scroll up and down (a strip swiped sideways, rounding). After each change the layout settles for `AWAY_SETTLE_MS`: the content grew or shrank by
 * the strip's height and the browser may clamp its position (at the end of the content) – that is no finger's scroll back. Something open
 * over the content (a sheet, a dialog, a held tile) holds it as it is: nothing goes and nothing comes back under it; what the window has
 * open (its dialogs, the unfolded bar) – only while the window is in front, never under „Więcej” or „Telefon”.
 */
import { useEffect, useRef, type RefObject } from 'react'
import { modalOpen } from '@renderer/lib/escape'
import { setChromeHidden, usePhoneChrome } from '@renderer/store/phoneChrome'
import { useUi } from '@renderer/store/ui'

export const AWAY_HIDE_PX = 32
export const AWAY_SHOW_PX = 24
export const AWAY_TOP_PX = 4
export const AWAY_ROOM_PX = 120
export const AWAY_SETTLE_MS = 300
/** The momentum of a lifted finger (or a wheel's smooth scroll) goes on while its scrolls keep coming this close to one another… */
export const AWAY_FLING_GAP_MS = 120
/** …and this long at most (iOS slows a flick down within ~1–2 s). */
export const AWAY_FLING_MS = 2000

/** `anchor` – the extreme point of the current direction (the highest while on view, the lowest while away); `quietUntil` – the settling's end. */
export interface Away {
  hidden: boolean
  anchor: number
  quietUntil: number
}
export const AWAY_START: Away = { hidden: false, anchor: 0, quietUntil: 0 }

/**
 * One scroll of an element: `from` – its position at the scroll before (null – unknown: another element than the last one, or the first),
 * `to` – now (kept in 0…`max`: the rubber band of iOS is no scroll), `max` – how far it scrolls, `at` – ms, `user` – a finger or a wheel
 * moved it, `hold` – something open holds the state.
 */
export interface AwaySample {
  from: number | null
  to: number
  max: number
  at: number
  user: boolean
  hold: boolean
}

export function awayStep(s: Away, x: AwaySample): Away {
  if (x.from == null || x.hold || x.max <= AWAY_TOP_PX) return { ...s, anchor: x.to }
  if (x.to === x.from) return s
  if (x.to <= AWAY_TOP_PX) return s.hidden ? { hidden: false, anchor: x.to, quietUntil: x.at + AWAY_SETTLE_MS } : { ...s, anchor: x.to }
  if (x.at < s.quietUntil || !x.user) return { ...s, anchor: x.to }
  if (!s.hidden) {
    const top = Math.min(s.anchor, x.to)
    return x.to - top >= AWAY_HIDE_PX && x.max >= AWAY_ROOM_PX ? { hidden: true, anchor: x.to, quietUntil: x.at + AWAY_SETTLE_MS } : { ...s, anchor: top }
  }
  const bottom = Math.max(s.anchor, x.to)
  return bottom - x.to >= AWAY_SHOW_PX ? { hidden: false, anchor: x.to, quietUntil: x.at + AWAY_SETTLE_MS } : { ...s, anchor: bottom }
}

/**
 * The momentum a finger left scrolling (or a wheel): `el` – the element the finger scrolled (null – a wheel's: any), `at` – the lift or the
 * fling's last scroll, `until` – its end at the latest.
 */
export interface Fling {
  el: EventTarget | null
  at: number
  until: number
}
export const flingFrom = (el: EventTarget | null, at: number): Fling => ({ el, at, until: at + AWAY_FLING_MS })

/**
 * A scroll of `el` at `at` without a finger on the screen: the fling's (`user` – it goes on, its `at` moved) or not. The fling ends at a pause
 * longer than `AWAY_FLING_GAP_MS` (the velocity stopped) and past `until`; another element's scroll (the code's) is not its, the fling stays.
 */
export function flingStep(f: Fling | null, el: EventTarget, at: number): { fling: Fling | null; user: boolean } {
  if (!f || at - f.at > AWAY_FLING_GAP_MS || at > f.until) return { fling: null, user: false }
  if (f.el && f.el !== el) return { fling: f, user: false }
  return { fling: { ...f, at }, user: true }
}

/** What open over the content holds the state: the block's sheet, a panel over the screen, a dialog or sheet (`aria-modal`), a tile held by a finger (TEL6). */
const HOLDERS = '[aria-modal="true"], [data-phone-sheet], [data-testid="phone-panel"], [data-held]'

/** One of them on the screen now – one left open in the window (`data-phone-window`, hidden while „Więcej” or „Telefon” stands in front) does not count then. */
const shownHolder = (doc: Document, inWindow: boolean): boolean => [...doc.querySelectorAll(HOLDERS)].some((h) => inWindow || !h.closest('[data-phone-window]'))

/**
 * The shell's listener (`root` – the content's element). `tab` – the shell's tab: another one brings everything back, as does a new screen
 * or day of the window; the window's own holders (its dialogs, the unfolded bar) count only while it is in front. `held` – the shell's own
 * overlays (the quick entry's sheet).
 */
export function useScrollAway(root: RefObject<HTMLElement | null>, tab: string, held: () => boolean = () => false): void {
  const heldNow = useRef(held)
  heldNow.current = held
  const tabNow = useRef(tab)
  tabNow.current = tab
  useEffect(() => {
    const el = root.current
    if (!el) return
    let state = AWAY_START
    let last: EventTarget | null = null
    let lastTop = 0
    // What keeps the top away: the element whose finger's scroll took it away or kept it away (moved up or down, with room to scroll – a
    // strip swiped sideways never; a sheet's or a panel's own scroll, which holds the state, never).
    let hider: Element | null = null
    // Fingers on the screen now; what this touch scrolled; the momentum it left.
    let fingers = 0
    let scrolled: EventTarget | null = null
    let fling: Fling | null = null
    // A touch's end goes to the element it started on – also when that one left the page meanwhile (then nothing above it hears the end):
    // each touch listens to its own element until its end (`ends` – the touches not ended yet). A touch begun outside the content is
    // counted by the next touch's own list; the app going to the background (`visibilitychange`) starts from no finger.
    const ends = new Set<AbortController>()
    const touch = (e: Event) => {
      if (e.type === 'touchstart') {
        recheck()
        const own = e.target
        if (own) {
          const done = new AbortController()
          const end = (ev: Event) => {
            done.abort()
            ends.delete(done)
            touch(ev)
          }
          for (const type of ENDS) own.addEventListener(type, end, { passive: true, signal: done.signal })
          ends.add(done)
        }
      }
      const before = fingers
      fingers = 'touches' in e ? (e as TouchEvent).touches.length : e.type === 'touchstart' ? fingers + 1 : 0
      if (e.type === 'touchstart') {
        // A finger down stops the momentum (iOS stops the scroll under it).
        fling = null
        if (before === 0) scrolled = null
      } else if (fingers === 0 && before > 0) {
        // The lift: a finger that scrolled leaves its momentum; a tap leaves none.
        fling = scrolled ? flingFrom(scrolled, performance.now()) : null
        scrolled = null
      }
    }
    const away = () => {
      fingers = 0
      scrolled = null
      fling = null
    }
    const wheeled = () => void (fling = flingFrom(null, performance.now()))
    const holding = (): boolean => {
      const inWindow = tabNow.current === 'main'
      return heldNow.current() || (inWindow && (usePhoneChrome.getState().barOpen || modalOpen())) || shownHolder(el.ownerDocument, inWindow)
    }
    const onScroll = (e: Event) => {
      const t = e.target
      if (!(t instanceof Element)) return
      const at = performance.now()
      const max = Math.max(0, t.scrollHeight - t.clientHeight)
      const to = Math.min(Math.max(t.scrollTop, 0), max)
      // Brought back from outside (the bar unfolded, another tab or screen): the machine starts again from here.
      const shown = usePhoneChrome.getState().hidden
      const known = t === last && shown === state.hidden
      if (shown !== state.hidden) state = { ...state, hidden: shown }
      const hold = holding()
      let user = fingers > 0
      if (user) scrolled = t
      else ({ fling, user } = flingStep(fling, t, at))
      const moved = known && to !== lastTop
      state = awayStep(state, { from: known ? lastTop : null, to, max, at, user, hold })
      last = t
      lastTop = to
      if (state.hidden && moved && user && !hold && scrolls(t)) hider = t
      setChromeHidden(state.hidden)
    }
    // What keeps the top away gone (an empty state in place of the day's axis, a folder failed) or scrolling no more: no scroll could bring
    // the top back – it comes back itself. Checked on a change of the content and on a touch, only while away and nothing holds it (it
    // reads the layout).
    const recheck = () => {
      if (!usePhoneChrome.getState().hidden || !hider) return
      if ((hider.isConnected && scrolls(hider)) || holding()) return
      hider = null
      setChromeHidden(false)
    }
    const watch = new MutationObserver(recheck)
    watch.observe(el, { childList: true, subtree: true })
    const opts = { capture: true, passive: true } as const
    el.addEventListener('scroll', onScroll, opts)
    el.addEventListener('touchstart', touch, opts)
    el.ownerDocument.addEventListener('visibilitychange', away)
    el.addEventListener('wheel', wheeled, opts)
    // A new screen or day of the window starts at its top: everything back.
    const off = useUi.subscribe((s, prev) => {
      if (s.page !== prev.page || s.day !== prev.day) setChromeHidden(false)
    })
    return () => {
      off()
      watch.disconnect()
      el.removeEventListener('scroll', onScroll, opts)
      el.removeEventListener('touchstart', touch, opts)
      for (const done of ends) done.abort()
      ends.clear()
      el.ownerDocument.removeEventListener('visibilitychange', away)
      el.removeEventListener('wheel', wheeled, opts)
    }
  }, [root])
  useEffect(() => setChromeHidden(false), [tab])
}

const ENDS = ['touchend', 'touchcancel'] as const

/** An element with room to scroll up and down – one with `AWAY_TOP_PX` or less (a strip swiped sideways, rounding) has none. */
const scrolls = (e: Element): boolean => e.scrollHeight - e.clientHeight > AWAY_TOP_PX
