/**
 * The handle of a panel of „Dziś” (D883, TELN4): an arrow in an amber frame (`--color-lamp` on `--color-lamp-soft`) on the panel's edge – its tap
 * puts the panel away; put away, the panel leaves only its handle by the device's edge, whose tap brings it back. A drag of the handle in its arrow's
 * direction does the same, and so does a swipe of the panel itself toward the nearest edge of the device (`useSwipe` – a finger on the phone; the
 * gesture starts on the panel or the handle only, never on the axis). The phone: a pill of 44×22 / 22×44 (the strip of the pools away – a tab of
 * 26×64), a hit area of at least 44 pt (`hit` – a transparent area around the pill, the look stays; wholly in the handle's own strip – never on
 * the axis, the bar's line or the menu, T4498); a computer: a square of 22 px. By the keyboard (Enter, Space) the focus goes on to the handle that
 * stands for the panel after it (`useHandleFocus`, T4693); `aria-expanded` says whether the panel is shown, `aria-controls` which panel it is – only
 * while that panel is in the window (T4812: shown, or the top kept mounted away).
 */
import { useLayoutEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { focusHandleOf, panelId, useDayPanels, type DayPanel } from '../store/dayPanels'
import { cx } from './ui'

export type Toward = 'up' | 'down' | 'left' | 'right'

/** How far a finger (or the handle dragged by a mouse) goes toward the edge before the panel goes (or, toward the middle, comes back). */
export const SWIPE_PX = 32
/** A move up to this far is still a tap of the handle. */
const TAP_SLOP_PX = 8

const ARROW: Record<Toward, string> = { up: '▲', down: '▼', left: '◀', right: '▶' }

/** A move of (`dx`, `dy`) px is the swipe `toward`: far enough that way and mostly that way (a scroll across it is no swipe). */
export function swipeReached(toward: Toward, dx: number, dy: number): boolean {
  const along = toward === 'up' ? -dy : toward === 'down' ? dy : toward === 'left' ? -dx : dx
  const across = toward === 'up' || toward === 'down' ? Math.abs(dx) : Math.abs(dy)
  return along >= SWIPE_PX && along > across * 1.5
}

export interface SwipeHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
  onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void
  onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void
  onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void
}

/**
 * A swipe `toward` an edge on an element: `onSwipe` once, the moment the pointer has gone far enough (the panel goes under the finger). `touchOnly` –
 * a finger only (a panel's body: a mouse there selects and clicks as before); else any pointer (a handle – a mouse drags it too, captured). `moved` – the
 * last press went past a tap (its click is no tap).
 */
export function useSwipe(toward: Toward, onSwipe: () => void, touchOnly: boolean): { handlers: SwipeHandlers; moved: () => boolean } {
  const at = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null)
  const moved = useRef(false)
  const swipe = useRef(onSwipe)
  swipe.current = onSwipe
  const end = (e: ReactPointerEvent<HTMLElement>) => {
    if (at.current?.id === e.pointerId) at.current = null
  }
  const handlers: SwipeHandlers = {
    onPointerDown: (e) => {
      if (touchOnly && e.pointerType !== 'touch') return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      // Another finger while one swipes: the first one decides.
      if (at.current && !e.isPrimary && at.current.id !== e.pointerId) return
      at.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false }
      moved.current = false
      if (e.pointerType === 'mouse') {
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // No capture (a pointer already gone): the drag ends where the pointer leaves.
        }
      }
    },
    onPointerMove: (e) => {
      const a = at.current
      if (!a || a.id !== e.pointerId) return
      const dx = e.clientX - a.x
      const dy = e.clientY - a.y
      if (Math.hypot(dx, dy) > TAP_SLOP_PX) moved.current = true
      if (!a.done && swipeReached(toward, dx, dy)) {
        a.done = true
        swipe.current()
      }
    },
    onPointerUp: end,
    onPointerCancel: end
  }
  return { handlers, moved: () => moved.current }
}

/** `pill-h` 44×22 (the phone's top and menu), `pill-v` 22×44 (the strip of the pools), `tab` 26×64 (the pools away, at the screen's edge), `pc` – 22 px. */
export type HandleShape = 'pill-h' | 'pill-v' | 'tab' | 'pc'

const SHAPE: Record<HandleShape, string> = {
  'pill-h': 'h-[22px] w-[44px] rounded-full gap-1',
  'pill-v': 'h-[44px] w-[22px] rounded-full flex-col gap-1',
  tab: 'h-[64px] w-[26px] rounded-l-md border-r-0 flex-col gap-1',
  pc: 'h-[22px] w-[22px] rounded-[4px]'
}

/** The handle's look (also of a handle drawn inside a bigger button – the rail of „Dzień” away). */
export const handleLook = (shape: HandleShape): string =>
  cx('z-30 flex shrink-0 items-center justify-center border border-lamp bg-lamp-soft p-0 text-[9px] leading-none text-lamp select-none', SHAPE[shape])

/**
 * The focus asked for `panel`'s handle (`focusHandleOf` – a toggle by the keyboard) lands on this one when the panel is as it stands for: `expanded`
 * – the handle of the panel shown (it puts it away), else the handle (or the rail) of the panel away.
 */
export function useHandleFocus<T extends HTMLElement>(panel: DayPanel, expanded: boolean): RefObject<T | null> {
  const ref = useRef<T>(null)
  const want = useDayPanels((s) => s.focus === panel && s.hidden.includes(panel) !== expanded)
  useLayoutEffect(() => {
    if (!want || !ref.current) return
    ref.current.focus()
    useDayPanels.setState({ focus: null })
  }, [want])
  return ref
}

/**
 * The handle: `toward` – its arrow and the drag that does what its tap does (`onAct`: the panel away toward that edge, or back toward the middle).
 * `hit` – the classes of the area around it that takes a finger too (the phone, ≥ 44 pt); `children` – what the handle of a panel away says (dots);
 * `keys` – the computer's shortcut in its hint (Ctrl+\); `place` – its position (`relative`, `absolute …`, `sticky …` – the hit area stands against it);
 * `panel`, `expanded` – whose handle it is and whether that panel is shown; `controls` – the panel is in the window (`aria-controls`; by default while
 * shown – a panel away is unmounted, but for the top kept mounted, T4812). Never „on the axis” for the keys of the axis' selection (`data-no-axis`,
 * T4697 – the handle of the pools stands in the axis' root).
 */
export function PanelHandle({ toward, onAct, label, keys, shape, hit, place, style, testId, panel, expanded, controls = expanded, children }: { toward: Toward; onAct: () => void; label: string; keys?: string; shape: HandleShape; hit?: string; place: string; style?: CSSProperties; testId: string; panel: DayPanel; expanded: boolean; controls?: boolean; children?: ReactNode }) {
  const drag = useSwipe(toward, onAct, false)
  const ref = useHandleFocus<HTMLButtonElement>(panel, expanded)
  return (
    <button
      ref={ref}
      type="button"
      className={cx(handleLook(shape), 'cursor-pointer [touch-action:none] hover:brightness-125', place)}
      style={style}
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={controls ? panelId(panel) : undefined}
      title={shape === 'pc' ? (keys ? `${label} (${keys})` : label) : undefined}
      // A drag past a tap did its work (or went the other way) – its click is none; a key's click (`detail` 0) always acts, and the focus goes on
      // to the handle drawn for the panel after it (this one is gone or hidden).
      onClick={(e) => {
        if (e.detail === 0) {
          onAct()
          focusHandleOf(panel)
        } else if (!drag.moved()) onAct()
      }}
      {...drag.handlers}
      data-dense=""
      data-no-axis=""
      data-panel-handle={toward}
      data-testid={testId}
    >
      {hit && <span className={cx('absolute', hit)} aria-hidden="true" />}
      <span aria-hidden="true">{ARROW[toward]}</span>
      {children}
    </button>
  )
}
