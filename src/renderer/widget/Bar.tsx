/**
 * The bar (spec „Widget”, „Cisza”): the same content at the top of the main window, in the icon's panel and on the
 * desktop bar – the engine's view from the main process (one neutral line without a data folder, D327). „Dalej?” has its fixed
 * place at the start, and the row under it never repeats its answers (C5); the row of a block of work is „Dalej: <nazwa>”, Pauza,
 * „Przedłuż +15” (D1100 – at once), „Skończyłem: <nazwa>” (D666), „+ Do Skrzynki” (D961) and „⋯” (D564 P17 – one line of the desktop bar at 100%),
 * and „⋯” holds the four signals at its top (D1070 – a click writes one and folds „⋯”), Odcinam się with a grey line of what it does (D984), „Prośba ▸”,
 * „Ocena puli ▸” (D1070), „Koszt ▸” (D585) – each of them with „‹ Wstecz” to „⋯” –,
 * „Kończę pracę na dziś” (D960 – „Koniec pracy” out of the row; in the night's quiet, without „⋯”, „Koniec pracy” and „Prośba ▸” stand in the row,
 * D346); the other questions and lines at the end, and what does not fit gathers in „⋯” with a count. Everything is chosen by a
 * click inside the bar – groups, the steps of „Skończył się o …” unfold within the bar itself, never as a separate window
 * (D229). A first click with a cost shows it in place of its button; the second within 10 s does it, „Anuluj” drops it (C6). After a click it can take
 * back the main process gives a line „<akcja> · Cofnij” (D564 P18).
 * The second click of a double click on a button never acts again (C8). On the desktop bar the buttons act on the
 * mouse button's release and there are no tooltips – the buttons without words say what they do over the bar's first line (D982); its „↗” opens the
 * main window with one click (D564 P12), and so does a double click on a free spot of it (D560).
 */
import { createContext, Fragment, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import type { WidgetAction } from '@shared/api'
import { REQUEST_ESTIMATE_MAX_MIN, REQUEST_ESTIMATE_MIN } from '@shared/engine/requests'
import { COST_MAX, COST_MIN, costNumber, resetLabel } from '@shared/model/blockCosts'
import type { Pool } from '@shared/model/categories'
import { checkField, formatField, parseField } from '@shared/model/fields'
import { TITLE_MAX } from '@shared/model/requests'
import { RANGES } from '@shared/model/settings'
import { pickPerson, quickEntry, quickEntryPreview, type QuickPerson } from '@shared/quickRequest'
import { QUICK_BUTTON_TEXT, QUICK_NAME } from '@shared/quickName'
import { likeArg } from '@shared/similar'
import { EntryPreview, PersonChips } from '../features/cases/QuickRequest'
import { useTaskLike } from '../features/cases/TaskLikeHint'
import { barBackground, TONE_SETS, type Theme, type WarnStep } from '@shared/theme'
import { ALL_STEPS_TEXT, ASSESS_GROUP_TEXT, ASSESS_TEXT, BAR_CLOSED_TEXT, BAR_HINT, barCostArg, barLines, barStepText, cutOffHint, END_WORK_TODAY_TEXT, EXTEND_LABEL, EXTEND_MIN, FEWER_LABEL, finishedLabel, nextLabel, OPEN_MAIN_TEXT, pausedHead, SIGNAL_LABEL, SIGNAL_TEXT, seenIds, SHOW_BAR_AFTER_BACK_TEXT, SHOW_BAR_TEXT, type AutoItem, type BarAction, type BarAllDay, type BarCost, type BarCostOp, type BarLine, type BarPending, type BarRoutine, type BarSteps, type RunningRequest, type WidgetView, WINDOW_EDGE, WOKE_NOW_LABEL } from '@shared/widget'
import { countdown, useNow } from '../lib/clock'
import { useMachine, useTheme } from '../store/machine'
import { CommitField } from '../components/fields'
import { cx } from '../components/ui'
import { Whole } from '../components/Whole'
import { useStepPicks } from '../lib/stepPicks'
import { termHolds } from '../lib/viewTerms'
import { useEscapeLayer } from '../lib/escape'
import { useOnView } from '../lib/onView'
import { useQuickToday } from './quickToday'
import { usePasteList } from './usePasteList'
import { pressFromMove, releasedUnheard, type GripState } from './barGrip'
import { freeSpot, secondRelease, type BarRelease } from './barDouble'
import { barRules } from './barRules'
import { phoneDot, phoneKind, phoneMain, phoneRow, type PhoneKind, type PhoneRow } from './phoneLine'

export type BarMode = 'main' | 'panel' | 'desktop'
type Unfold = 'request' | 'assess' | 'more' | 'variants' | 'routine' | 'quick' | 'parallel' | 'cost' | null

const SIGNALS = Object.entries(SIGNAL_TEXT)
const POOLS: Array<[Pool, string]> = [
  ['head', 'głowa'],
  ['emotions', 'emocje'],
  ['senses', 'bodźce'],
  ['body', 'ciało']
]

/** The width of the bar's stripe of its tone (px) by the step of the warning (D225, D1035): the steps 5 and 0 min stand out by it too, with no motion. */
const STRIPE_PX: Readonly<Record<WarnStep, number>> = { none: 3, warm: 3, five: 4, zero: 6 }

/**
 * The look of the bar's ground (6a, D1030, D1035): its tone laid thinly over the panel of the mode (`barBackground`), the stripe of the tone
 * on the left (wider at the steps 5 and 0 min) and – in the panel and on the desktop bar, whose root has no border of its own (a border would
 * grow the window) – the 1 px line of the mode as an inner ring. The line is the style sheet's variable: it follows the mode and the brightness
 * with the page, so a change of the mode in flight repaints the bar without a change of its window (D229).
 */
export function barSkin(view: Pick<WidgetView, 'tone' | 'warn' | 'color' | 'toneSet'>, quiet: boolean, theme: Theme, brightness: number, ring: boolean, edge = 'var(--color-line)'): CSSProperties {
  const stripe = `inset ${STRIPE_PX[view.warn]}px 0 0 ${view.color}`
  return { background: barBackground(view.tone, view.warn, quiet, theme, brightness, TONE_SETS[view.toneSet].tones), boxShadow: ring ? `${stripe}, inset 0 0 0 1px ${edge}` : stripe }
}

/**
 * The colour of the countdown (D225, D1035): the text colour; „warmer” at 15 min – the warning colour of the mode (ochre); at 5 min, at 0 min and past
 * the end – the danger of the mode. Each pair is in `contrastPairs` (the text on every ground of the bar).
 */
export const countdownColor = (warn: WarnStep, overrun: boolean): string => (overrun || warn === 'five' || warn === 'zero' ? 'text-rose' : warn === 'warm' ? 'text-warn' : 'text-fg')

/**
 * How far the block is (0–1) – the line of progress under the first row; null – nothing to say (no start, no end). With the block's `lengthMs` (the time it runs
 * with no pause, P37) it is `1 − left / length` – as the countdown beside it counts; without – between its start and its planned end.
 */
export function blockProgress(startsAt: number | undefined, endsAt: number | null, now: number, lengthMs?: number): number | null {
  if (startsAt == null || endsAt == null || endsAt <= startsAt) return null
  if (lengthMs != null && lengthMs > 0) return Math.min(1, Math.max(0, 1 - (endsAt - now) / lengthMs))
  return Math.min(1, Math.max(0, (now - startsAt) / (endsAt - startsAt)))
}

function act(action: WidgetAction, arg?: string): void {
  void window.rd.widgetAction(action, arg)
}

/**
 * D1127: the bar's pieces drawn in the phone's sheet „Teraz” (`app/PhoneNow.tsx`) – their clicks go its way (`true` once done: the sheet closes itself; refused – it stays with
 * the reason, a field keeps its text) and their buttons are a finger's (`SHEET_LOOK`). Null – the bar itself: a click is sent and nobody waits.
 */
export type SheetAct = (action: WidgetAction, arg?: string) => Promise<boolean>
const InSheet = createContext<SheetAct | null>(null)
const useAct = (): SheetAct | typeof act => useContext(InSheet) ?? act

/** The sheet's own frame for the bar's pieces: its way to act and its memory of the last click (the second click of a double click never acts, C8). */
export function BarInSheet({ act, children }: { act: SheetAct; children: ReactNode }) {
  const clicks = useRef<LastClick>({ button: null, release: null })
  return (
    <ButtonClicks.Provider value={clicks}>
      <InSheet.Provider value={act}>{children}</InSheet.Provider>
    </ButtonClicks.Provider>
  )
}

/** The clock of the bar's hours (also the phone's sheet of a group, D1024). */
export const clockOf = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

/** The bar's last click on a button – on the desktop bar its release too (where and when). */
interface LastClick {
  button: EventTarget | null
  release: BarRelease | null
}

/**
 * The bar's last click on a button (C8): the second click of a double click – Chromium's `detail` in the window and the
 * panel, two releases within `BAR_DOUBLE_MS` and `BAR_DOUBLE_PX` on the desktop bar – never acts again, also on another
 * button that came in the place of the first (the layout changed after „Dalej”, „Skończył się o…” put its −5 there). One
 * per bar; a part of the bar drawn alone (tests) has none – every click acts.
 */
const ButtonClicks = createContext<{ current: LastClick } | null>(null)

/**
 * D982 (UX-PC-10): the hint of a button without words („↗”, „×”, the handle ⠿, „⋯”) in the words of the icon's panel's footer – drawn in the bar
 * itself over its first line while the pointer is over the button (`BarView`: one line, never changing the bar's height – T748; a tooltip or `title`
 * would be a window of its own over every other, D229). One per bar (`Bar`); a part of the bar drawn alone (tests) has none.
 */
const BarHintSet = createContext<Dispatch<SetStateAction<string | null>> | null>(null)

/**
 * The pointer's handlers that show `text` as the bar's hint: over the element – shown; off it, its press let go or cancelled – gone (a click opens
 * a window or folds the bar: nothing left behind). The element gone while its hint stands (the layout changed under the pointer) takes it along.
 */
function useHint(text: string | undefined): { onPointerEnter?: () => void; onPointerLeave?: () => void; onPointerCancel?: () => void; onPointerUpCapture?: () => void } {
  const set = useContext(BarHintSet)
  useEffect(() => {
    if (!text || !set) return
    return () => set((h) => (h === text ? null : h))
  }, [text, set])
  if (!text || !set) return {}
  const off = () => set((h) => (h === text ? null : h))
  return { onPointerEnter: () => set(text), onPointerLeave: off, onPointerCancel: off, onPointerUpCapture: off }
}

/**
 * The buttons of the row under the phone's folded bar (D1126) – a finger's size (`phone.css` reaches out to 44 pt), their words whole: they wrap inside the button,
 * never cut. `answer` – an answer (with the bar's own colours: chosen, the main one); `undo` – what takes the click back, words alone as in a message at the
 * bottom of the screen; `close` – „×” at the right end of the question's words, its area the whole right edge of the row, so it lies over no answer.
 */
const ROW_LOOK = {
  answer: 'inline-flex min-h-[30px] min-w-[44px] max-w-full items-center justify-center rounded-lg border px-1.5 py-1 text-center text-[12.5px] leading-tight',
  undo: 'inline-flex min-h-[30px] min-w-[44px] items-center justify-center rounded-lg px-1.5 text-[12.5px] font-medium text-lamp',
  close: 'absolute inset-y-0 right-0 flex min-h-[44px] w-[44px] items-start justify-end pr-2 text-[17px] leading-none text-muted'
} as const

/** A button of the bar in the phone's sheet „Teraz” (D1127): a finger's 44 px, its words whole – they wrap inside it, never cut. */
const SHEET_LOOK = 'inline-flex min-h-[44px] min-w-[44px] max-w-full items-center justify-center rounded-lg border px-2.5 py-1.5 text-center text-[14px] leading-tight [overflow-wrap:anywhere]'

/**
 * A button of the bar: on the desktop bar it acts on the release of the mouse button (no activation, D229). The second
 * click of a double click does nothing (C8) – in the window and the panel Chromium counts it (`detail` 2 and more: the
 * clicks of one spot; a key gives 0), on the desktop bar the releases do (its window often never hears the press, T1500).
 * `repeat`: a step (±5 min) – a quick click counts too, when the click before it was on this very step. `fit`: a label with a name
 * („Dalej: <nazwa>”, „Start: <nazwa>”) – it takes the room the row has left, at least „Dalej: X…”, and its name is cut (C4): the
 * row of a block of work stays one line of the desktop bar. `fit="wrap"` – two such labels in the row („Dalej: <nazwa>” and „Skończyłem:
 * <nazwa>”, D666, D673): each as long as its label (cut only to the line's width) – the row may go on in a second line, the names readable. `onAct` hears whether Shift was held (the click's own state of the key – also on
 * the desktop bar, which never has the focus: „Koszt ▸” steps by 10 with it, D585). `disabled`: it does nothing (the end of a cost's range).
 * `className` – the phone's folded line only (a finger's size, D827); `main` – its data attribute there (which action, for the tests).
 * `primary` – the main action of the bar (6a: the accent's fill, the text on the accent – „Skończyłem”); `accent` – an answer (the accent's outline). `chosen` – an answer that looks chosen without being a toggle (D928 – „Jak poszło?”): the chosen look, kept under the cursor too (its hover – a border of
 * the accent, never the others' fill, T5153), `data-chosen`, no `aria-pressed`. `hint` – a button without words says what it does over the bar's first line
 * while the pointer is over it (D982, `useHint`). `look` – a button of the row under the phone's folded bar (`ROW_LOOK`, D1126); in the phone's sheet
 * every one is `SHEET_LOOK` (D1127 – a name is never cut there: no `fit`), but the bare ones of a line.
 */
export function BarButton({ mode, onAct, children, testId, pressed, chosen, accent, primary, label, repeat, fit, disabled, className, main, hint, look }: { mode: BarMode; onAct: (how: { shift: boolean }) => void; children: ReactNode; testId?: string; pressed?: boolean; chosen?: BarAction['chosen']; accent?: boolean; primary?: boolean; label?: string; repeat?: boolean; fit?: boolean | 'wrap' | 'rest'; disabled?: boolean; className?: string; main?: string; hint?: string; look?: keyof typeof ROW_LOOK }) {
  const last = useContext(ButtonClicks)
  const hinted = useHint(hint)
  const bare = look === 'undo' || look === 'close'
  const sheet = useContext(InSheet) != null
  const fits = sheet ? undefined : fit
  /** This click again on the button clicked just before (a step clicked quickly once more). */
  const again = (button: EventTarget) => !last || last.current.button === button
  const props =
    mode === 'desktop'
      ? {
          onPointerUp: (e: React.PointerEvent) => {
            if (e.button !== 0 || disabled) return
            const how = { shift: e.shiftKey }
            if (!last) return onAct(how)
            const now = { at: e.timeStamp, x: e.screenX, y: e.screenY }
            const second = secondRelease(last.current.release, now) && !(repeat && again(e.currentTarget))
            last.current = { button: e.currentTarget, release: now }
            if (!second) onAct(how)
          }
        }
      : {
          onClick: (e: React.MouseEvent) => {
            if (disabled) return
            const second = e.detail > 1 && !(repeat && again(e.currentTarget))
            if (last) last.current = { ...last.current, button: e.currentTarget }
            if (!second) onAct({ shift: e.shiftKey })
          }
        }
  return (
    <button
      type="button"
      data-testid={testId}
      data-main={main}
      data-chosen={chosen}
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      className={cx(
        sheet && !bare ? SHEET_LOOK : look ? ROW_LOOK[look] : 'inline-flex h-[24px] items-center rounded-lg border px-2 text-[12px] leading-none whitespace-nowrap',
        // Its basis 0 and least width break the row's lines; it grows to its whole label where the row has room. „wrap” (D673): its label's
        // width breaks them – a line of its own at most, cut only there.
        // „rest” (D993, the phone's line): beside a short fixed word it takes the room left first (the growth of 100 against the 1 of the word's button), never more than its label.
        fits === 'wrap' ? 'max-w-full min-w-[4.5rem] flex-[0_1_auto] overflow-hidden' : fits === 'rest' ? 'max-w-max min-w-[4.5rem] flex-[100_1_0%] overflow-hidden' : fits ? 'max-w-max min-w-[4.5rem] flex-[1_1_0%] overflow-hidden' : !look && !sheet && 'shrink-0',
        // 6a (D1030): the panel and the line of the mode; a main action (`primary`) the accent with the text on it; an answer (`accent`) the accent's outline;
        // a pressed or chosen button the accent's soft ground. The text is the text colour of the mode (or the one on the accent) – never dimmed.
        !bare && (primary ? 'border-accent font-medium' : accent ? 'border-accent font-medium' : pressed ? 'border-accent' : chosen ? 'border-line hover:border-accent' : 'border-line'),
        !bare && (disabled ? 'bg-panel text-fg opacity-40' : primary || (accent && pressed) ? 'bg-accent text-on-accent hover:bg-accent/90' : pressed || chosen ? 'bg-accent-soft text-fg' : 'bg-panel text-fg hover:bg-hover'),
        className
      )}
      {...hinted}
      {...props}
    >
      {fits ? <span className="min-w-0 truncate">{children}</span> : children}
    </button>
  )
}

/**
 * Why the desktop bar is not on the screen – in the window and the panel, never on the bar itself: hidden although on
 * (`barNote`, D270 – „Pokaż pasek” lays it again) or, in the panel only, hidden by its „×” (D564 P16 – „Pasek pulpitu schowany
 * · Pokaż pasek” takes the „×” off; also with the widget hidden, „Odcinam się” – then „Pokaż po „Wracam””: the bar comes back
 * after it). The two never stand together: the main process gives no note to a bar hidden by „×”. `className` – its place in the
 * row of the hidden widget.
 */
function BarNote({ view, mode, className }: { view: WidgetView; mode: BarMode; className?: string }) {
  if (mode === 'desktop') return null
  if (view.barNote)
    return (
      <div className={cx('flex flex-wrap items-center gap-1.5 text-[12px] text-muted', className)} data-testid="bar-note">
        {view.barNote}
        <BarButton mode={mode} onAct={() => void window.rd.barAction('placeBar')}>
          {SHOW_BAR_TEXT}
        </BarButton>
      </div>
    )
  if (mode !== 'panel' || !view.barClosed) return null
  return (
    <div className={cx('flex flex-wrap items-center gap-1.5 text-[12px] text-muted', className)} data-testid="bar-closed">
      {BAR_CLOSED_TEXT}
      <BarButton mode={mode} testId="bar-closed-show" onAct={() => void window.rd.barAction('showBar')}>
        {view.hidden ? SHOW_BAR_AFTER_BACK_TEXT : SHOW_BAR_TEXT}
      </BarButton>
    </div>
  )
}

/** A drag of the handle: held now (by which pointer), its frame's message waiting, and what the page last heard of the pointer. */
interface Grip extends GripState {
  held: boolean
  pointer: number
  frame: number
}

/** The grip let go – its end told to the main process (`why`, logged: the trace of a drag that never moved, E4b.12) or not. */
function endGrip(g: Grip, why: 'up' | 'cancel' | 'lost' | null): void {
  if (!g.held) return
  g.held = false
  cancelAnimationFrame(g.frame)
  g.frame = 0
  if (why) window.rd.barDrag('end', why)
}

/** „↗” and „×” of the desktop bar: 24 × 24 px (D982 – they were 20). */
const CORNER_BUTTON = 'flex h-6 w-6 items-center justify-center rounded-md text-[14px] leading-none text-muted hover:bg-hover hover:text-fg'

/**
 * The desktop bar's own strip of 24 px on the right (D559, D564 P12; the bar is wider by it – the content stays as before),
 * above the content: „↗” on top opens the main window with one click (C2), „×” under it hides the bar until „Pokaż pasek
 * pulpitu” in the icon's menu, with Shift ends the app. Like every button of the desktop bar both act on the release (the
 * window without activation often never hears the press – no `click`, T1500). The pointer over either draws its hint in the bar
 * itself in the words of the icon's panel's footer (D982, `useHint`; C6: a tooltip would be a window of its own, D229) – over the first line, never
 * over the buttons beside them, never changing the bar's height (T748).
 */
function BarCorner() {
  const openHint = useHint(OPEN_MAIN_TEXT)
  const closeHint = useHint(BAR_HINT.close)
  return (
    <div className="absolute top-1 right-1 z-10 flex flex-col gap-0.5" data-testid="bar-corner">
      <button type="button" className={CORNER_BUTTON} aria-label={OPEN_MAIN_TEXT} {...openHint} onPointerUp={(e) => e.button === 0 && window.rd.showMain()} data-testid="bar-open-main">
        ↗
      </button>
      <button
        type="button"
        className={CORNER_BUTTON}
        aria-label={BAR_HINT.close}
        {...closeHint}
        // Its release hides the bar or ends the app (its hint goes with the press – `useHint`).
        onPointerUp={(e) => {
          if (e.button === 0) window.rd.barClose(e.shiftKey ? 'quit' : 'x')
        }}
        data-testid="bar-close"
      >
        ×
      </button>
    </div>
  )
}

/**
 * The handle the desktop bar is dragged by (D303), always seen in the muted text – no transparency, ≥ 3 : 1 on every background of the bar (D982; it was
 * dimmed until hovered, D564 P17) – with its hint over the bar's first line on hover (`useHint`), over the left padding of the bar's main part: the
 * main process moves the bar after the cursor and remembers where it is let go. The drag begins at the press – or, when
 * Windows never handed the page the press (T1500), at the first move over the handle with the button held; while it is
 * held the whole page listens to the pointer that grabbed it: a move without the left button or a release anywhere ends it,
 * and the release clicks nothing.
 */
function DragHandle() {
  const ref = useRef<HTMLSpanElement>(null)
  const hint = useHint(BAR_HINT.drag)
  const grip = useRef<Grip>({ held: false, pointer: -1, frame: 0, prevButtons: null, prevOnHandle: false, pressHeard: false })
  // A drag begins (its press, or a move with the button held – T1500): the hint goes – it would stand over the moving bar; while it is held the
  // pointer coming over the handle again (the bar follows it) brings no hint back.
  const hideHint = useRef(hint.onPointerLeave)
  hideHint.current = hint.onPointerLeave
  useEffect(() => {
    const g = grip.current
    // Held: only the pointer that grabbed it; else only the mouse – a pen or a touch never grabs the handle by a move.
    const other = (e: PointerEvent) => (g.held ? e.pointerId !== g.pointer : e.pointerType !== 'mouse')
    const down = (e: PointerEvent) => void (e.pointerType === 'mouse' && (g.pressHeard = true))
    const move = (e: PointerEvent) => {
      if (other(e)) return
      const before: GripState = { prevButtons: g.prevButtons, prevOnHandle: g.prevOnHandle, pressHeard: g.pressHeard }
      g.prevButtons = e.buttons
      g.prevOnHandle = e.target instanceof Node && !!ref.current?.contains(e.target)
      // No button: no press is held, heard or not (its release may have come where the page could not hear it).
      if (releasedUnheard(e.buttons)) g.pressHeard = false
      if (!g.held) {
        if (pressFromMove(e.buttons, before)) {
          Object.assign(g, { held: true, pointer: e.pointerId })
          hideHint.current?.()
          window.rd.barDrag('start', 'move')
        }
        return
      }
      if (releasedUnheard(e.buttons)) return endGrip(g, 'up')
      if (g.frame) return
      g.frame = requestAnimationFrame(() => {
        g.frame = 0
        if (g.held) window.rd.barDrag('move')
      })
    }
    const up = (e: PointerEvent) => {
      if (other(e)) return
      g.pressHeard = false
      g.prevButtons = e.buttons
      if (!g.held) return
      // Let go anywhere in the bar (it may lag behind the cursor): the drag's end – never the click of a button there.
      e.stopPropagation()
      endGrip(g, 'up')
    }
    const cancel = (e: PointerEvent) => {
      if (other(e)) return
      g.pressHeard = false
      endGrip(g, 'cancel')
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointermove', move, true)
    document.addEventListener('pointerup', up, true)
    document.addEventListener('pointercancel', cancel, true)
    // The cursor left the window: its last move here says nothing of where the next one comes from (the button may be
    // pressed outside and dragged in).
    const left = () => void Object.assign(g, { prevButtons: null, prevOnHandle: false })
    document.documentElement.addEventListener('pointerleave', left)
    // The main process ended the drag by itself (the helper heard the release): the grip goes too, without a word back.
    const over = window.rd.onBarDragOver(() => endGrip(g, null))
    return () => {
      over()
      document.documentElement.removeEventListener('pointerleave', left)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('pointerup', up, true)
      document.removeEventListener('pointercancel', cancel, true)
      endGrip(g, 'lost')
    }
  }, [])
  return (
    <span
      ref={ref}
      aria-label="przeciągnij pasek"
      data-testid="bar-drag"
      className="absolute top-0 left-0 z-10 flex h-full w-3 cursor-grab items-center justify-center text-[12px] text-muted active:cursor-grabbing"
      {...hint}
      onPointerEnter={() => void (!grip.current.held && hint.onPointerEnter?.())}
      onPointerDown={(e) => {
        hint.onPointerLeave?.()
        if (e.button !== 0) return
        e.stopPropagation()
        // The cursor's capture: a heard press gives the window the moves beyond it too.
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // No capture – the main process follows the cursor by itself.
        }
        Object.assign(grip.current, { held: true, pointer: e.pointerId })
        window.rd.barDrag('start', 'press')
      }}
      // A click on the handle is never a click of the bar.
      onPointerUp={(e) => e.stopPropagation()}
      onLostPointerCapture={() => endGrip(grip.current, 'lost')}
    >
      ⠿
    </span>
  )
}

/**
 * Today's all-day events at the left of the desktop bar (D405): the colour of the first one as a dot, its title cut to
 * about 20 characters with „+N” for the others. Read only – a click is the bar's own click; on hover the label shows
 * every full title in place (no tooltip: it would be a window of its own, D229). It takes its room from the block's
 * name (the flexible part): never wider than 55% of the row, truncated; on hover only that cap rises (80%) – the label
 * never shrinks (`shrink-0` in both states: a neighbour without `flex-1`, as in the request line, would leave it narrower),
 * still one line – the row never changes its height (the bar's window would be re-sized at every pass of the pointer, T748).
 */
export function AllDayLabel({ allDay, open }: { allDay: BarAllDay; open?: boolean }) {
  const [hover, setHover] = useState(false)
  const shown = open ?? hover
  return (
    <span
      className={cx('flex min-w-0 items-center gap-1.5 text-[12px] text-fg', shown ? 'max-w-[80%] shrink-0' : 'max-w-[55%] shrink-0')}
      data-testid="bar-allday"
      data-open={shown ? 'on' : 'off'}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <span className="h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: allDay.color }} data-testid="bar-allday-dot" />
      <span className="min-w-0 truncate" data-testid="bar-allday-text">
        {shown ? allDay.full : allDay.text}
      </span>
    </span>
  )
}

/** The time of a request so far as „0:12” (D312). */
function elapsed(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000))
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** The words of a request running now (D312, D564 P20): „Pilne · Mama · 0:12 z 30 min”, „Prośba: Ola · 0:04” – the bar's and the phone's line's. */
export function RequestWords({ run, now }: { run: RunningRequest; now: number }) {
  return (
    <>
      {run.mode === 'urgent' ? `Pilne · ${run.person}` : `Prośba: ${run.person}`} · <span className="num">{elapsed(now - run.from)}</span>
      {run.mode === 'urgent' && run.estimateMin != null ? ` z ${run.estimateMin} min` : ''}
    </>
  )
}

/** The request running now, in place of the block (D312): „Pilne · Mama · 0:12 z 30 min · Koniec”, „Prośba: Ola · 0:04 · Koniec” (D564 P20). */
function RequestLine({ run, mode, now, before }: { run: RunningRequest; mode: BarMode; now: number; before?: ReactNode }) {
  return (
    <span className="flex min-w-[120px] flex-1 items-center gap-1.5" data-testid="bar-request">
      {before}
      <span className="min-w-0 truncate text-fg">
        <RequestWords run={run} now={now} />
      </span>
      <BarButton mode={mode} accent testId="bar-request-end" onAct={() => act('requestEnd')}>
        Koniec
      </BarButton>
    </span>
  )
}

/** An automatic action in „Zrobione automatycznie” with its „Cofnij” (not the information-only ones, D350). */
function AutoRow({ item, mode, indent }: { item: AutoItem; mode: BarMode; indent?: boolean }) {
  const act = useAct()
  return (
    <div className={cx('flex flex-wrap items-center gap-1.5', indent && 'pl-3')} data-testid="bar-auto">
      <span className="min-w-0 text-[12px] text-fg">{item.text}</span>
      {item.undo && (
        <BarButton mode={mode} testId="bar-auto-undo" onAct={() => act('undo', item.id)}>
          Cofnij
        </BarButton>
      )}
    </div>
  )
}

/** How many of the other rows of „Zrobione automatycznie” the bar shows (the unfolded group shows all of its actions: each has „Cofnij”, D350). */
const AUTOS_SHOWN = 8

/**
 * „Zrobione automatycznie” (D350): the row of the actions as the plan said them unfolds (`open` – its id) into the list of
 * them, each with „Cofnij”; the other actions, a flexible block's pause at a fixed start too, each in a row of its own.
 */
export function AutosList({ autos, mode, open, onToggle }: { autos: WidgetView['autos']; mode: BarMode; open: string | null; onToggle: (id: string) => void }) {
  if (autos.groups.length === 0 && autos.items.length === 0) return null
  return (
    <div className="flex flex-col gap-1" data-testid="bar-autos">
      <span className="text-[12px] text-muted">Zrobione automatycznie:</span>
      {autos.groups.map((g) => (
        <div key={g.id} className="flex flex-col gap-1" data-testid={`bar-autos-group-${g.id}`}>
          <BarButton mode={mode} testId={`bar-autos-toggle-${g.id}`} pressed={open === g.id} onAct={() => onToggle(g.id)}>
            {g.text} {open === g.id ? '▾' : '▸'}
          </BarButton>
          {open === g.id && g.items.map((a) => <AutoRow key={a.id} item={a} mode={mode} indent />)}
        </div>
      ))}
      {autos.items.slice(0, AUTOS_SHOWN).map((a) => (
        <AutoRow key={a.id} item={a} mode={mode} />
      ))}
    </div>
  )
}

/** The estimates of „Pilne” to pick (D311), then ±5. */
const ESTIMATES = [5, 15, 30, 60]

/**
 * A row of „Prośba ▸” (D311): the 3 people asked most often and „inna…” – a click picks the person, null another one. One row for the bar's unfold and the phone's sheet
 * (D1127 – „Prośba teraz:” at once in it).
 */
export function RequestPeople({ view, mode, kind, caption, onPick }: { view: WidgetView; mode: BarMode; kind: 'now' | 'urgent'; caption: string; onPick: (person: { id: string; name: string } | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[12px] text-muted">{caption}</span>
      {view.requests.people.map((p) => (
        <BarButton key={p.id} mode={mode} testId={`bar-request-${kind}-${p.id}`} onAct={() => onPick(p)}>
          {p.name}
        </BarButton>
      ))}
      <BarButton mode={mode} testId={`bar-request-${kind}-other`} onAct={() => onPick(null)}>
        inna…
      </BarButton>
    </div>
  )
}

/** The estimate „Pilne” asks for before it begins (D311). */
export function UrgentEstimate({ person, mode, onStart }: { person: { id: string; name: string }; mode: BarMode; onStart: (minutes: number) => void }) {
  const [estimate, setEstimate] = useState(REQUEST_ESTIMATE_MIN)
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="bar-request-estimate">
      <span className="text-[12px] text-muted">Pilne · {person.name} · szacunek:</span>
      {ESTIMATES.map((m) => (
        <BarButton key={m} mode={mode} testId={`bar-request-estimate-${m}`} pressed={estimate === m} onAct={() => setEstimate(m)}>
          {m}
        </BarButton>
      ))}
      <BarButton mode={mode} repeat onAct={() => setEstimate((x) => Math.max(5, x - 5))}>
        −5
      </BarButton>
      <span className="num text-[12px]" data-testid="bar-request-estimate-value">
        {estimate} min
      </span>
      <BarButton mode={mode} repeat onAct={() => setEstimate((x) => Math.min(REQUEST_ESTIMATE_MAX_MIN, x + 5))}>
        +5
      </BarButton>
      <BarButton mode={mode} accent testId="bar-request-start" onAct={() => onStart(estimate)}>
        Zacznij
      </BarButton>
    </div>
  )
}

/**
 * What a person picked in a row of „Prośba ▸” does: „Zrobione teraz” begins at once, „Pilne” asks for its estimate first (`onUrgent`). In the quiet modes (and „Odcinam się”)
 * everything works without a window: another person is „osoba: ?” and „Pilne” takes its default 15 min (spec „Przerwania”); otherwise another person opens the screen of requests.
 */
export function pickRequest(view: WidgetView, act: (action: WidgetAction, arg?: string) => unknown, onUrgent: (person: { id: string; name: string }) => void): (kind: 'now' | 'urgent', person: { id: string; name: string } | null) => boolean {
  const quiet = view.quiet || view.hidden
  return (kind, person) => {
    if (person && kind === 'urgent' && !quiet) return (onUrgent(person), false)
    if (!person && !quiet) act('openMain', 'requests')
    else act('request', `${kind}|${person?.id ?? ''}|`)
    return true
  }
}

/** „Prośba ▸” unfolded (D311): „Zrobione teraz:” and „Pilne:” with the people (`RequestPeople`, `pickRequest`) and „+ Prośba do kolejki” (the field „Do Skrzynki” as a request's, D1122). */
function RequestUnfold({ view, mode, close, asRequest }: { view: WidgetView; mode: BarMode; close: () => void; asRequest: () => void }) {
  const [urgent, setUrgent] = useState<{ id: string; name: string } | null>(null)
  const picked = pickRequest(view, act, setUrgent)
  // „+ Prośba do kolejki” (D1122): the field of „Do Skrzynki” with the people's buttons – the desktop bar takes no keys, so its window.
  const queue = () => {
    if (mode !== 'desktop') return asRequest()
    act('quickOpen', 'request')
    close()
  }
  if (urgent) return <UrgentEstimate person={urgent} mode={mode} onStart={(m) => (act('request', `urgent|${urgent.id}|${m}`), close())} />
  return (
    <div className="flex flex-col gap-1.5" data-testid="bar-request-group">
      {(['now', 'urgent'] as const).map((m) => (
        <RequestPeople key={m} view={view} mode={mode} kind={m} caption={m === 'now' ? 'Zrobione teraz:' : 'Pilne:'} onPick={(p) => picked(m, p) && close()} />
      ))}
      <div className="flex flex-wrap gap-1.5">
        <BarButton mode={mode} testId="bar-request-queue" onAct={queue}>
          {REQUEST_QUEUE_TEXT}
        </BarButton>
      </div>
    </div>
  )
}

/** „+ Prośba do kolejki” (D1122) – the bar's unfold and the phone's sheet. */
export const REQUEST_QUEUE_TEXT = '+ Prośba do kolejki'

/**
 * The field of the quick capture (D385, D402): a title, Enter saves it as a task into „Skrzynka” (the main process says
 * why when it cannot), Esc folds it – in the main window's bar and in the icon's panel (the desktop bar takes no keys: its
 * „+ Do Skrzynki” opens the window „Do Skrzynki”, D564 P15). The words of dates at the end of the title (`!jutro`, `@pt` – D409) are told in a line
 * under the field before Enter – the field is never in the desktop bar itself, so its height does not change (D229). A list of lines pasted into it
 * (N11, D605) is asked about under the field first (`usePasteList`); Enter saves the lines as sprawy – the bar then says „Dodano 5 spraw · Cofnij” as a
 * line of its own (the main process), a refusal is said under the field. D607: what was typed before the paste stays – the field neither clears nor
 * folds; one empty at Enter clears and folds after the save, but only while it is still empty (what was typed meanwhile is never taken).
 * „Imię: treść” of a known person, or a field opened by „+ Prośba do kolejki” (`asRequest`), makes a request (D1122): the line says it before
 * Enter, the people's buttons and „bez osoby” stand under it, and the bar's line of the save has „Cofnij” (the main process).
 */
export function QuickField({ mode, close, saved = close, text, setText, asRequest, setAsRequest, takeFocus, input }: { mode: BarMode; close: () => void; /** After a list pasted into it was saved – the phone's sheet closes whole (D1127), the bar only folds the field. */ saved?: () => void; text: string; setText: (t: string) => void; asRequest: boolean; setAsRequest: (v: boolean) => void; takeFocus: () => boolean; input: React.RefObject<HTMLInputElement | null> }) {
  const act = useAct()
  // In the phone's sheet (D1127) the name stands over the field: beside it nothing would be left for the words on a narrow screen.
  const sheet = useContext(InSheet) != null
  useEscapeLayer(true, close)
  // The keys come here when the field opens – not when the bar only changed its layout (no day now, the day back).
  useEffect(() => {
    if (takeFocus()) input.current?.focus()
  }, [])
  const { today, nowMin, categories, past, people } = useQuickToday(text)
  const entryOf = (t: string) => (today == null ? null : quickEntry(t, { today, categories, nowMin, people, asRequest }))
  const entry = entryOf(text)
  const preview = entry && quickEntryPreview(entry)
  const request = asRequest || !!entry?.request
  // D1121: „Zakupy · 15 min” of a similar task – taken with Tab or a tap; what was taken goes right before the title. A request takes none.
  const suggest = useTaskLike({ text: request ? '' : text, past, today, categories, nowMin })
  const save = () => {
    if (!text.trim()) return
    // A name (or words) alone is no request yet: the text stays in the field.
    if (entry?.request && !entry.words.title) return setListError('Wpisz, co zapisać.')
    if (asRequest) act('quickAsRequest')
    else if (suggest.like) act('quickLike', likeArg(suggest.like))
    const sent = act('quickAdd', text.slice(0, TITLE_MAX))
    // In the phone's sheet (D1127) a refusal is said there: the text stays in the field until the title is saved – the sheet takes it then (`nowFieldSaved`).
    if (sent) return
    setText('')
    close()
  }
  const [listError, setListError] = useState<string | null>(null)
  const saving = useRef(false)
  // The text of the field now – what a save finds in it when it is answered.
  const nowText = useRef(text)
  nowText.current = text
  // The field that saved may be gone when the answer comes (Esc folded it, „+” opened it again): its answer then touches nothing.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const saveList = (lines: string[]): boolean => {
    if (saving.current) return false
    saving.current = true
    setListError(null)
    // D607: what was typed before the paste stays – the field neither clears nor folds; an empty one does, as after a title.
    const at = text
    ;(asRequest ? window.rd.quickAddMany(lines, true) : window.rd.quickAddMany(lines)).then(
      (r) => {
        saving.current = false
        if (!alive.current) return
        if (!r.ok) return setListError(r.error)
        if (at.trim() !== '' || nowText.current !== at) return
        setText('')
        saved()
      },
      (e: unknown) => {
        saving.current = false
        if (!alive.current) return
        setListError(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`)
      }
    )
    return true
  }
  const paste = usePasteList({ value: text, setValue: setText, input, save: saveList, requests: (lines) => lines.filter((l) => entryOf(l)?.request).length })
  const pick = (person: QuickPerson | null) => {
    const next = pickPerson(text, people.people, { picked: person, selected: entry?.request?.person?.id ?? null, asRequest })
    setText(next.text)
    setAsRequest(next.asRequest)
    setListError(null)
    input.current?.focus()
  }
  return (
    <div className="flex flex-col gap-0.5" data-testid="bar-quick-field">
      <div className={cx('flex items-center gap-1.5', sheet && 'flex-wrap')}>
        <span className={cx('shrink-0 text-[12px] text-muted', sheet && 'basis-full')}>{QUICK_NAME}:</span>
        <input
          ref={input}
          className="input h-[24px] min-w-0 flex-1 text-[12px]"
          value={text}
          maxLength={TITLE_MAX}
          placeholder="Enter zapisuje"
          onChange={(e) => {
            setText(e.currentTarget.value)
            setListError(null)
          }}
          onPaste={paste.onPaste}
          onKeyDown={(e) => {
            if (paste.onKeyDown(e) || suggest.onKey(e, !paste.question && !listError)) return
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
          }}
          data-testid="bar-quick-title"
        />
        <BarButton mode={mode} accent testId="bar-quick-save" onAct={save}>
          Zapisz
        </BarButton>
      </div>
      {paste.question ? (
        <span className="text-[12px] text-muted" data-testid="bar-quick-paste">
          {paste.question}
        </span>
      ) : listError ? (
        <span className="text-[12px] text-rose" data-testid="bar-quick-error">
          {listError}
        </span>
      ) : (
        (suggest.hint || preview) && (
          <span className="flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-muted">
            {suggest.hint}
            {preview && <EntryPreview preview={preview} testId="bar-quick-preview" />}
          </span>
        )
      )}
      {request && !paste.question && <PersonChips people={people.people} selected={entry?.request?.person?.id ?? null} onPick={pick} />}
    </div>
  )
}

/**
 * „+ Do Skrzynki” of the quick capture (D961 – it was „+ Skrzynka”; D402: always – in the night's quiet, „Odcinam się”, a session and a class too;
 * D564 P15): in the window's bar and the panel the field unfolds in the bar; on the desktop bar (it takes no keys) the main process
 * opens the window „Do Skrzynki”, as its shortcut does.
 */
function QuickButton({ mode, open, toggle }: { mode: BarMode; open: boolean; toggle: () => void }) {
  return (
    <BarButton mode={mode} testId="bar-quick" accent pressed={open} onAct={() => (mode === 'desktop' ? act('quickOpen') : toggle())}>
      {QUICK_BUTTON_TEXT}
    </BarButton>
  )
}

/**
 * „Kroki ▸” of a routine unfolded (D328): its steps ticked one by one, the version („zwykła” or „gorsze dni”) and
 * „✓ Zapisz zaznaczone” – the same save as the card in „Dziś”. It starts as the day has the block (T1108: its version and
 * ticks, one state with the panel „Kroki”); the save writes the version and the change of the ticks against that start into the
 * day (T1112). The change goes as one sign per place of the version (an action's argument is short – 40 ids would not fit,
 * A6-10 review).
 */
export function RoutineUnfold({ routine, mode, close }: { routine: BarRoutine; mode: BarMode; close: () => void }) {
  const act = useAct()
  const { version, steps, done, setVersion, flip, change } = useStepPicks(routine)
  const save = () => {
    // The change against the day when unfolded (T1112): a step taken off here goes off, one ticked elsewhere meanwhile stays.
    const diff = change()
    if (!done.size && !diff.includes('r')) return
    act('routine', `${routine.block}|${version}|${diff}`)
    close()
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="bar-routine-steps">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-muted">{routine.name}</span>
        {routine.worse.length > 0 &&
          (['normal', 'worse'] as const).map((v) => (
            <BarButton
              key={v}
              mode={mode}
              pressed={version === v}
              testId={`bar-routine-version-${v}`}
              // D481: the day's version of the block at once – the panel „Kroki” and the card in „Dziś” switch with it.
              onAct={() => {
                setVersion(v)
                if (v !== version) act('routineVersion', `${routine.block}|${v}`)
              }}
            >
              {v === 'normal' ? 'zwykła' : 'gorsze dni'}
            </BarButton>
          ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {steps.map((s, k) => (
          <BarButton key={s.id} mode={mode} pressed={done.has(s.id)} testId={`bar-routine-step-${s.id}`} onAct={() => flip(s.id)}>
            {done.has(s.id) ? '✓ ' : ''}
            {s.name || `krok ${k + 1}`}
            {s.min > 0 ? ` · ${s.min} min` : ''}
          </BarButton>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <BarButton mode={mode} accent testId="bar-routine-save" onAct={save}>
          ✓ Zapisz zaznaczone{done.size ? ` (${done.size})` : ''}
        </BarButton>
      </div>
    </div>
  )
}

/** A pool's cost typed in the bar (D585): a whole number of `RANGES.cost`, as the tile's field (`CostInput`). */
const COST_FIELD = { kind: 'integer', range: RANGES.cost } as const

/**
 * „Koszt ▸” of „⋯” unfolded (D585, N12) – the window of a tile's cost for the bar's block, begun and not ended: „Koszt bloku: <nazwa>” (D696 p. 2 – the cost of the whole block),
 * głowa · emocje · bodźce · ciało each [−] number [+] (±1, with Shift ±10; quick clicks count, as the steps of ±5 min), „Jak podkategoria
 * (…)” – „Jak wariant (…)”, „Jak rutyna (…)” as the tile says it (`resetLabel`) – and „Gotowe”. In the window's bar and the icon's panel a
 * field takes a typed number between [−] and [+] (out of −100…100 – refused under it); the desktop bar never takes the focus (D229) – the
 * number only. Each click is an intent the main process puts, in its turn, over what is written (`block.cost` from now to the block's end);
 * the numbers are the view's.
 */
export function CostUnfold({ cost, mode, close }: { cost: BarCost; mode: BarMode; close: () => void }) {
  const act = useAct()
  const send = (op: BarCostOp) => act('cost', barCostArg(cost.block, op))
  return (
    <div className="flex flex-col gap-1.5" data-testid="bar-cost">
      <span className="min-w-0 truncate text-[12px] text-muted" data-testid="bar-cost-title">
        Koszt bloku: {cost.name}
      </span>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {POOLS.map(([pool, name]) => (
          <span key={pool} className="inline-flex items-center gap-1" data-testid={`bar-cost-${pool}`}>
            <span className="text-[12px] text-muted">{name}</span>
            <BarButton mode={mode} repeat testId={`bar-cost-${pool}-minus`} label={`${name}: mniej`} disabled={cost.costs[pool] <= COST_MIN} onAct={({ shift }) => send({ k: 'step', pool, by: shift ? -10 : -1 })}>
              −
            </BarButton>
            {mode === 'desktop' ? (
              <span className="num min-w-[2.2em] text-center text-[12px] text-fg" data-testid={`bar-cost-${pool}-value`}>
                {costNumber(cost.costs[pool])}
              </span>
            ) : (
              <CommitField
                value={cost.costs[pool]}
                parse={(t) => parseField(COST_FIELD, t)}
                format={(v) => formatField(COST_FIELD, v)}
                onCommit={(v) => checkField(COST_FIELD, v).ok && send({ k: 'set', pool, value: v })}
                className="h-[24px] text-[12px]"
                shellClassName="w-[46px]"
                aria-label={`${name}: koszt bloku`}
                data-testid={`bar-cost-${pool}-value`}
              />
            )}
            <BarButton mode={mode} repeat testId={`bar-cost-${pool}-plus`} label={`${name}: więcej`} disabled={cost.costs[pool] >= COST_MAX} onAct={({ shift }) => send({ k: 'step', pool, by: shift ? 10 : 1 })}>
              +
            </BarButton>
          </span>
        ))}
      </div>
      {/* D568: the tile's warning under a cost past ±5 while a computer of an older version is in the folder – the main process says it. */}
      {cost.warning && (
        <p role="note" className="text-[11px] leading-snug text-lamp" data-testid="bar-cost-old">
          {cost.warning}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        <BarButton mode={mode} testId="bar-cost-reset" pressed={!cost.own} onAct={() => send({ k: 'reset' })}>
          {resetLabel(cost, !cost.noRoutine)}
        </BarButton>
        <BarButton mode={mode} accent testId="bar-cost-done" onAct={close}>
          Gotowe
        </BarButton>
      </div>
    </div>
  )
}

/**
 * The step of the block in the foreground (D440): „☐ <krok> · krok 1/4” – the box is the tick (a click, also on the desktop
 * bar that takes no keys – D229), the next step comes with the view; after the last one „Wszystkie kroki ✓”. No sound.
 */
export function StepLine({ steps, mode }: { steps: BarSteps; mode: BarMode }) {
  const act = useAct()
  const step = steps.step
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[12.5px]" data-testid="bar-step">
      {step ? (
        <>
          <BarButton mode={mode} testId="bar-step-tick" label={`Odhacz: ${step.title}`} onAct={() => act('step', `${steps.block}|${step.id}`)}>
            ☐
          </BarButton>
          <span className="min-w-0 truncate text-fg" data-testid="bar-step-text">
            {barStepText(steps)}
          </span>
        </>
      ) : (
        <span className="text-muted" data-testid="bar-step-text">
          {ALL_STEPS_TEXT}
        </span>
      )}
    </div>
  )
}

/**
 * A line with its answers; „Skończył się o …” unfolds steps of ±5 min in the line itself, „Kroki ▸” a routine's steps, an answer with others under it
 * („jeszcze pracuję ▸” – `BarAction.more`, D1097, D1106) – those, in a row of the line's own under its answers: nothing beside the cursor moves. `row` – the same line
 * under the phone's folded bar (D1126): a question – its words in a row of their own with „×” at their end, the answers under them, short ones equally wide;
 * a result – its words and buttons in one row, no dot (it is on view, one at a time).
 */
export function Line({ line, mode, onSteps, row }: { line: BarLine; mode: BarMode; onSteps?: (line: string) => void; row?: PhoneRow['kind'] }) {
  const act = useAct()
  const [pick, setPick] = useState<number | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const kind = line.id.split(':')[0]
  const send = (actionId: string, value?: number) => act('line', `${line.id}|${actionId}${value != null ? `|${value}` : ''}`)
  // Gone from the line meanwhile (the question answered elsewhere) – nothing stands open.
  const more = line.actions.find((a) => a.id === open)?.more
  const close = row === 'question' ? line.actions.find((a) => a.label === '×') : undefined
  const answers = close ? line.actions.filter((a) => a !== close) : line.actions
  /** An answer of the phone's row: equal widths of short words (a third wraps where three do not fit), longer ones by their words. */
  const answer = (list: readonly BarAction[]) => (row ? { look: 'answer' as const, className: row === 'question' ? (list.every((a) => a.label.length <= ROW_SHORT_CHARS) ? 'flex-[1_1_4.75rem]' : 'flex-auto') : undefined } : {})
  const button = (a: BarAction) => (
    <BarButton
      key={a.id}
      mode={mode}
      testId={`bar-act-${kind}-${a.id}`}
      // „×” of a line is read by its name (`aria` – „Pomiń” of „Jak poszło?”, D911), else as „Zamknij” (the phone's line of the connection, D868).
      label={a.aria ?? (a.label === '×' ? 'Zamknij' : undefined)}
      // The answer of „Jak poszło?” that counts now looks chosen (D928, T5173) – a click writes it, never takes it off: no `aria-pressed`.
      chosen={a.chosen}
      accent={a.accent}
      pressed={a.more ? open === a.id : undefined}
      {...(a === close ? { look: 'close' as const } : row === 'result' && a.id === 'undo' ? { look: 'undo' as const } : answer(answers))}
      onAct={() => (a.more ? setOpen(open === a.id ? null : a.id) : a.id === 'endedAt' && line.at != null ? setPick(Math.round(line.at / 60_000) * 60_000) : a.id === 'steps' && onSteps ? onSteps(line.id) : send(a.id, a.value))}
    >
      {a.label}
    </BarButton>
  )
  const buttons = (
    <>
      {pick != null ? (
        <>
          <BarButton mode={mode} repeat {...answer([])} onAct={() => setPick(pick - 5 * 60_000)}>
            −5
          </BarButton>
          <span className="num text-[12px]">{clockOf(pick)}</span>
          <BarButton mode={mode} repeat {...answer([])} onAct={() => setPick(pick + 5 * 60_000)}>
            +5
          </BarButton>
          <BarButton mode={mode} accent {...answer([])} onAct={() => (send('endedAt', pick), setPick(null))}>
            Zapisz
          </BarButton>
        </>
      ) : (
        answers.map(button)
      )}
      {more && (
        <div className="flex min-w-0 basis-full flex-wrap items-center gap-1.5" data-row={row ? 'answers' : undefined} data-testid={`bar-more-of-${open}`}>
          {more.map((a) => (
            <BarButton key={a.id} mode={mode} testId={`bar-act-${kind}-${a.id}`} label={a.aria} accent={a.accent} {...answer(more)} onAct={() => (setOpen(null), send(a.id))}>
              {a.label}
            </BarButton>
          ))}
        </div>
      )}
    </>
  )
  // `data-busy`: its ±5 min stand open – a click beside them in the panel never opens the main window (D558).
  const busy = pick != null || more ? 'on' : undefined
  // D1109: what the button writes, said before the click – under the words (a row of its own; no tooltip: it would be a window of its own, D229).
  const detail = line.detail && (
    <span className={cx('min-w-0 text-[11.5px] leading-snug text-muted', row !== 'question' && 'basis-full')} data-testid={`bar-detail-${kind}`}>
      {line.detail}
    </span>
  )
  if (row === 'question')
    return (
      <div className={cx('relative flex min-w-0 flex-col gap-1.5', close && 'pr-[44px]')} data-testid={`bar-line-${line.id}`} data-busy={busy}>
        <span className="min-w-0 text-[12.5px] leading-snug text-fg">{line.text}</span>
        {detail}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-row="answers">
          {buttons}
        </div>
        {close && button(close)}
      </div>
    )
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid={`bar-line-${line.id}`} data-busy={busy} data-row={row ? 'answers' : undefined}>
      {line.dot && !row && <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-fg" aria-label="czeka na kliknięcie" />}
      <span className={cx('min-w-0 leading-snug text-fg', row ? 'text-[12.5px]' : 'text-[12px]')}>{line.text}</span>
      {buttons}
      {detail}
    </div>
  )
}

/** The answers of the phone's row equally wide (D1126): words this short („jak zwykle”, „✓ Wszystkie”). */
const ROW_SHORT_CHARS = 12

/**
 * The window of the desktop bar or the panel tells the main process its content's height (it sizes the window within
 * the work area) and whether something is unfolded (the panel's 60 s do not run then) – at every change, and at every new
 * opening of the icon's panel (`opening`: the main process takes a new opening for folded, but the panel of variants open
 * in the main window stays unfolded in it).
 */
export function useReportLayout(ref: React.RefObject<HTMLElement | null>, unfolded: boolean, opening = 0): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const report = () => window.rd.barLayout({ height: el.getBoundingClientRect().height, unfolded })
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, unfolded, opening])
}

/**
 * The main window tells which questions it shows while it is in the foreground (the main process checks presence,
 * D231), the icon's panel while it shows (the main process checks it is open – T333; at once at each opening and at an
 * unfolding of „⋯”, never only at the next refresh of the widget – OK-2): „Dalej?” and the lines on view (`barLines`, the
 * same rule as the main process's `shownQuestions`) – those folded in „⋯” only while it is unfolded. The bar in a top put
 * away (`OnView`, D883 – kept mounted, hidden) shows nothing: it says nothing until it is on view again, and then at once
 * (T4810). The desktop bar says nothing itself: its click counts in the main process (`actNow`). `question` – „Dalej?” as this view shows it (the phone's folded
 * bar: only when the row under it asks it, D1126).
 */
export function useSeen(view: WidgetView, mode: BarMode, lines: readonly BarLine[], opening = 0, question: BarLine | null = view.question): void {
  const ids = seenIds(question, lines)
  const key = ids.join(',')
  const onView = useOnView()
  useEffect(() => {
    if ((mode !== 'main' && mode !== 'panel') || !onView || !ids.length || view.day == null) return
    // The panel without the focus counts too: Windows may refuse it the focus (a notification's click), and it is open anyway.
    const report = () => {
      if (document.visibilityState === 'visible' && (mode === 'panel' || document.hasFocus())) window.rd.seen(ids)
    }
    report()
    window.addEventListener('focus', report)
    // A hidden panel shown again (its window's page stays mounted): said as it comes on view.
    document.addEventListener('visibilitychange', report)
    const timer = setInterval(report, 15_000)
    return () => {
      window.removeEventListener('focus', report)
      document.removeEventListener('visibilitychange', report)
      clearInterval(timer)
    }
    // The ids by their key; each new opening of the icon's panel says them again.
  }, [key, mode, onView, opening])
}

/**
 * The desktop bar's pulse (D225, on in this computer's settings): at 5 and at 0 min, each step its own class (the next
 * step beats again); never in a quiet mode, in the window or the panel. Without animations the CSS keeps the colour alone.
 */
export function pulseClass(warn: WidgetView['warn'], on: boolean, mode: BarMode, quiet: boolean): string | null {
  if (!on || mode !== 'desktop' || quiet) return null
  return warn === 'five' ? 'rd-bar-pulse-five' : warn === 'zero' ? 'rd-bar-pulse-zero' : null
}

/** The three beats of the pulse (`index.css`: 3 × 1.2 s). */
const PULSE_MS = 3_600

/**
 * The colour of the pulse's outline (P33, D225, D1030): the keyframes of `index.css` take `--color-lamp`, which is the accent now (green: „now / fine”) – the
 * bar says it is the danger of the mode while it beats, as the countdown beside it does at 5 and at 0 min (`countdownColor`). Only the bar's own, only for the beats.
 */
const PULSE_VARS = { '--color-lamp': 'var(--color-rose)' } as CSSProperties

/**
 * The pulse's class while its step beats – once for each step of each block: a bar drawn anew in the same step (a day not
 * counted for a while, „Odcinam się” and „Wracam”) does not beat it again.
 */
function usePulse(step: string | null, key: string): string | null {
  const beaten = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [beat, setBeat] = useState<string | null>(null)
  const id = step ? `${key}|${step}` : null
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )
  useEffect(() => {
    if (!beatsNow(beaten.current, id)) return
    beaten.current = id
    setBeat(id)
    // The beats end by their own time – a view that flips meanwhile never keeps the class on for good.
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setBeat(null), PULSE_MS)
  }, [id])
  return id && beat === id ? step : null
}

/** A step beats when it comes: a step of a block (`<block>|<step>`) once – never again when the bar is drawn anew in it. */
export const beatsNow = (beaten: string | null, id: string | null): boolean => id != null && id !== beaten

interface BarProps {
  view: WidgetView
  mode: BarMode
  grows?: 'up' | 'down'
  onUnfold?: (unfolded: boolean) => void
  /** The icon's panel's count of its openings: each new one folds what stayed unfolded when it hid (C8). */
  opening?: number
  /**
   * The phone's window only (D827, D1127): the bar is one line – what runs, its time, one button (`PhoneLine`) – and a tap of the line opens the sheet „Teraz”
   * (`open`, `app/PhoneNow.tsx`; `steps` – the routine whose „Kroki ▸” of the row under the line asks for them). Absent – the bar as ever (a computer).
   * `parallel` (D1024): the line says „+K w tle” of the blocks behind as a group as a button of its own, and its tap asks this – the window opens the
   * sheet of the group (`PhoneParallel`); left out – no such button.
   */
  fold?: { opened: boolean; open: (steps?: string) => void; parallel?: () => void }
}

/**
 * The bar with its own memory of the last click on a button (the second click of a double click on a button, C8), of the hint under the pointer (D982) and of the moment its
 * view reached the window: the view's terms (the cost waiting for „Potwierdź”, the note) count from it on the window's monotonic clock (`useReceivedAt`).
 */
export function Bar(props: BarProps) {
  const clicks = useRef<LastClick>({ button: null, release: null })
  // D982: the hint of the button without words under the pointer (`useHint`) – `BarView` draws it over its first line.
  const [hint, setHint] = useState<string | null>(null)
  // The window's focus gone or the bar hidden (its „×”, a rule – the desktop bar never has the focus): no hint left for its return.
  useEffect(() => {
    const off = () => setHint(null)
    window.addEventListener('blur', off)
    document.addEventListener('visibilitychange', off)
    return () => {
      window.removeEventListener('blur', off)
      document.removeEventListener('visibilitychange', off)
    }
  }, [])
  const receivedAt = useReceivedAt(props.view)
  const { fold } = props
  return (
    <ButtonClicks.Provider value={clicks}>
      <BarHintSet.Provider value={setHint}>{fold ? <PhoneLine view={props.view} receivedAt={receivedAt} fold={fold} /> : <BarView {...props} receivedAt={receivedAt} hint={hint} />}</BarHintSet.Provider>
    </ButtonClicks.Provider>
  )
}

/** The moment this view reached the window (monotonic) – the phone's sheet counts the terms of the view from the same one as the line above it (D1127). */
export function useReceivedAt<V>(view: V): number {
  const received = useRef<{ view: V; at: number }>({ view, at: performance.now() })
  if (received.current.view !== view) received.current = { view, at: performance.now() }
  return received.current.at
}

/** How long the finger is held off the window after the row under the folded bar came or went (D1126) – the axis has just moved by it. */
export const ROW_GUARD_MS = 400

/**
 * D1126: the row came, went or changed (`key`) – the day's axis under it has just moved, so a finger on its way to a tile would land on another one: for
 * `ROW_GUARD_MS` the window's content and the row take no tap (`html[data-row-fresh]`, `phone.css`; the screen still scrolls). Nothing longer (D72), nothing at
 * the first drawing nor while the top is away (nothing moved then).
 */
function useRowGuard(key: string): void {
  const was = useRef(key)
  const onView = useOnView()
  useLayoutEffect(() => {
    if (was.current === key) return
    was.current = key
    if (!onView) return
    const page = document.documentElement
    page.dataset.rowFresh = 'on'
    const free = () => void delete page.dataset.rowFresh
    const timer = setTimeout(free, ROW_GUARD_MS)
    return () => {
      clearTimeout(timer)
      free()
    }
    // Only a change of the row holds the finger off: the top coming back on view moves nothing by itself.
  }, [key])
}

/** The words of the state that is on now – the phone's line and the header of its sheet (D1127) say the same; „Bez bloku” with nothing in front. */
export function PhoneWords({ view, kind, now }: { view: WidgetView; kind: Exclude<PhoneKind, 'free'>; now: number }) {
  if (kind === 'hidden') return <>{view.stateLine}</>
  if (kind === 'request') return <RequestWords run={view.requests.running!} now={now} />
  if (kind === 'block') return <>{view.block!.name}</>
  if (kind === 'night') return <>{clockOf(now)}</>
  // D983: the header of the full bar – which block waits paused and how long.
  if (kind === 'paused') return <>{pausedHead(view.paused!, now)}</>
  return <>Bez bloku</>
}

/**
 * The phone's bar folded (D827): one line – the block's name (the request's words while one runs, the line of „Odcinam się”, of a missing
 * day), its countdown as the full bar has it, and one button (`phoneMain`); the icon's dot (D240) says something waits that is not on view here (`phoneDot`). A tap
 * of the line (not of its button) opens the sheet „Teraz” (D1127 – the line, its button and the row under it stay as they are). A refusal of a click (`note`) stands in the line in place of the name while it
 * holds – the line never wraps. D1126: under it, when something asks, one row (`phoneRow`) – one question with its answers, then what the answer (or a click of the line's
 * button) did with its „Cofnij”, 10 s, then nothing; „Kroki ▸” of a routine opens the sheet on its steps. The question on view counts as seen (`useSeen`) – as in the full
 * bar. The line and the row are two items of the head's row (`PhoneHead`): the row takes its whole width, under the sync's state too.
 */
function PhoneLine({ view, receivedAt, fold }: { view: WidgetView; receivedAt: number; fold: NonNullable<BarProps['fold']> }) {
  const { parallel } = fold
  const now = useNow()
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  // The terms of the view (the cost waiting, the note) count from the moment this view reached the window (`Bar`), as in the full bar.
  const holds = (left: number) => termHolds(receivedAt, left, performance.now())
  const pending = view.pending && holds(view.pending.left) ? view.pending : null
  const note = view.note && holds(view.note.left) ? view.note : null
  const main = phoneMain(view, pending)
  const under = phoneRow(view, pending)
  const asked = under?.kind === 'question' ? under.lines[0]! : null
  useSeen(view, 'main', asked && asked !== view.question ? [asked] : [], 0, asked === view.question ? asked : null)
  useRowGuard(under ? `${under.kind}:${under.lines.map((l) => l.id).join('|')}` : '')
  const block = view.block
  const run = view.requests.running
  const left = block ? (block.endsAt ?? now) - now : 0
  // The time only beside the block's name – a request's words have their own, the other lines none.
  const timed = !note && !view.hidden && view.day != null && !run && block
  // The kind of the line, counted once: its words and the layout of the row follow it.
  const kind = note ? 'note' : phoneKind(view)
  const words =
    kind === 'note' ? (
      note!.text
    ) : kind === 'free' ? (
      view.lines[0]?.text
    ) : kind === 'idle' && main?.kind === 'act' && main.text ? (
      // D1069: „Jak się czujesz?” (or „Check-in: jak zwykle”) – the words of the line whose answer the button is.
      main.text
    ) : (
      <PhoneWords view={view} kind={kind} now={now} />
    )
  // D993: nothing in front and „Start: <nazwa>” the button – „Bez bloku ▾” is as wide as its words (it gives way to the name when the row is short), the name beside it
  // has the rest of the row, up to its own words.
  const startRest = kind === 'idle' && main?.kind === 'act' && main.id === 'start'
  // D898: 30 px – the bar „Teraz” is a row of 40 px (the hit area of 44 pt is the phone's styles', `phone.css`).
  const big = 'min-h-[30px]'
  // D1024: „+K w tle” as in the unfolded bar (`bar-parallel`: the blocks behind as a group of the block in front) – beside a block in front only.
  const behind = kind === 'block' && parallel ? view.background.filter((b) => b.group).length : 0
  const row = (
    <div
      className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-line pr-1"
      style={view.hidden ? undefined : barSkin(view, view.quiet, theme, brightness, false)}
      data-testid="bar-phone-line"
      data-tone={view.tone}
      data-warn={view.warn}
    >
      <button type="button" className={cx('flex min-w-0 items-center gap-2 pl-3 text-left', startRest ? 'flex-[1_1_auto] pr-2' : 'flex-1', big)} aria-haspopup="dialog" aria-expanded={fold.opened} data-now-line="" onClick={() => fold.open()} data-testid="bar-phone-open">
        {phoneDot(view, under) && <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-fg" data-testid="bar-phone-dot" />}
        <span className={cx('min-w-0 truncate', note && !note.ok ? 'text-rose' : 'text-fg')} data-testid="bar-phone-text">
          {words}
        </span>
        {timed && (
          <span className={cx('num shrink-0 text-[14px] font-medium', countdownColor(view.warn, left < 0))} data-testid="bar-phone-time">
            {left < 0 ? <Whole>{`+${Math.floor(-left / 60_000)} min`}</Whole> : countdown(left)}
          </span>
        )}
        <span className="ml-auto shrink-0 text-[12px] text-muted" aria-hidden="true">
          ▾
        </span>
      </button>
      {behind > 0 && (
        // A button of its own – a tap of it never opens the sheet „Teraz” (`bar-phone-open`) nor is the line's main button's; `phone.css` gives it the area of a finger.
        // Grey words, no border (as the dopisek of the unfolded bar's line); the second click of a double tap never acts again – the sheet does not open and close at once.
        <button type="button" className={cx('shrink-0 rounded-md px-1.5 text-[12.5px] text-muted', big)} onClick={(e) => e.detail < 2 && parallel!()} data-testid="bar-phone-parallel">
          +{behind} w tle
        </button>
      )}
      {main?.kind === 'confirm' && (
        <>
          <BarButton mode="main" testId="bar-phone-confirm" accent fit className={big} onAct={() => act('confirm')}>
            {main.text} · Potwierdź
          </BarButton>
          <BarButton mode="main" testId="bar-phone-cancel" className={big} onAct={() => act('cancelPending')}>
            Anuluj
          </BarButton>
        </>
      )}
      {main?.kind === 'act' && (
        <BarButton mode="main" testId="bar-phone-main" main={main.id} accent={main.accent} primary={main.id === 'finished'} label={main.aria} fit={main.whole ? false : startRest ? 'rest' : true} className={big} onAct={() => act(main.action, main.arg)}>
          {main.label}
        </BarButton>
      )}
    </div>
  )
  return (
    <>
      {row}
      {under && (
        <div className="order-1 flex min-w-0 basis-full flex-col gap-1.5 px-1 pb-1" data-kind={under.kind} data-testid="bar-phone-row">
          {under.lines.map((l) => (
            <Line key={l.id} line={l} mode="main" row={under.kind} onSteps={fold.open} />
          ))}
        </div>
      )}
    </>
  )
}

/** The cost of a first click waiting for „Potwierdź” (C6, D86) – under the buttons when its button is not on view, and the phone's sheet's own step (D1127); ±15 min of an extension (T289). */
export function PendingCost({ pending, mode }: { pending: BarPending; mode: BarMode }) {
  const act = useAct()
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="bar-pending">
      <span className="text-[12px] text-fg">{pending.text}</span>
      {pending.steps && (
        <BarButton mode={mode} testId="bar-pending-less" onAct={() => act('extendStep', '-15')}>
          −15
        </BarButton>
      )}
      <BarButton mode={mode} accent testId="bar-confirm" onAct={() => act('confirm')}>
        Potwierdź
      </BarButton>
      {pending.steps && (
        <BarButton mode={mode} testId="bar-pending-more" onAct={() => act('extendStep', '15')}>
          +15
        </BarButton>
      )}
      <BarButton mode={mode} testId="bar-cancel" onAct={() => act('cancelPending')}>
        Anuluj
      </BarButton>
    </div>
  )
}

/** The open variants (D313). */
export function VariantsPanel({ open, mode }: { open: NonNullable<WidgetView['variants']['open']>; mode: BarMode }) {
  const act = useAct()
  return (
    <div className="flex flex-col gap-1" data-testid="bar-variants-panel">
      {open.map((v) => (
        // The buttons stay children of the panel as before (its full width); the changes of order of „Ułóż pod energię”
        // (D374) stand under the button, one under another (T615).
        <Fragment key={v.id}>
          <BarButton mode={mode} testId={`bar-variant-${v.id}`} onAct={() => act('variants', `pick|${v.id}`)}>
            {v.label}
          </BarButton>
          {v.details?.length ? (
            <div className="flex flex-col pl-2 text-[11.5px] text-muted" data-testid={`bar-variant-${v.id}-details`}>
              {v.details.map((d, i) => (
                <span key={`${i}:${d}`}>{d}</span>
              ))}
            </div>
          ) : null}
        </Fragment>
      ))}
    </div>
  )
}

/** The relative assessment of each pool (D1070 – „Ocena puli ▸”). */
export function AssessPools({ mode, onDone }: { mode: BarMode; onDone?: () => void }) {
  const act = useAct()
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="bar-assess">
      {POOLS.map(([pool, label]) => (
        <span key={pool} className="inline-flex items-center gap-1">
          <span className="text-[12px] text-muted">{label}</span>
          {([-10, 0, 10] as const).map((d) => (
            <BarButton key={d} mode={mode} testId={`bar-assess-${pool}-${d}`} onAct={() => (act('relative', `${pool}|${d}`), onDone?.())}>
              {ASSESS_TEXT[String(d) as keyof typeof ASSESS_TEXT]}
            </BarButton>
          ))}
        </span>
      ))}
    </div>
  )
}

/** „Sygnał:” with the four signals (D1070); `children` – beside them in the phone's sheet („wypite”, D1127). */
export function SignalRow({ mode, onDone, children }: { mode: BarMode; onDone?: () => void; children?: ReactNode }) {
  const act = useAct()
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="bar-signals">
      <span className="text-[12px] text-muted">{SIGNAL_LABEL}</span>
      {SIGNALS.map(([id, label]) => (
        <BarButton key={id} mode={mode} testId={`bar-signal-${id}`} onAct={() => (act('signal', id), onDone?.())}>
          {label}
        </BarButton>
      ))}
      {children}
    </div>
  )
}

/** „Wstałem teraz” (D1113) with what it does under it. */
export function WokeNowButton({ hint, mode, onDone }: { hint: string; mode: BarMode; onDone?: () => void }) {
  const act = useAct()
  return (
    <div className="flex flex-col items-start gap-0.5">
      <BarButton mode={mode} testId="bar-woke-now" onAct={() => (act('wokeNow'), onDone?.())}>
        {WOKE_NOW_LABEL}
      </BarButton>
      <span className="text-[11.5px] leading-snug text-muted" data-testid="bar-woke-now-hint">
        {hint}
      </span>
    </div>
  )
}

/** „Odcinam się” (D984): what it does and until when – a grey line right under it. */
export function CutOffButton({ view, mode }: { view: WidgetView; mode: BarMode }) {
  const act = useAct()
  return (
    <div className="flex flex-col items-start gap-0.5">
      <BarButton mode={mode} testId="bar-cut-off" onAct={() => act('cutOff')}>
        Odcinam się
      </BarButton>
      <span className="text-[11.5px] leading-snug text-muted" data-testid="bar-cut-off-hint">
        {cutOffHint(view.buttons.pause && view.block ? view.block.name : null)}
      </span>
    </div>
  )
}

/** A block in the background: until when, „Skończyłem: <nazwa>” and what the caller puts beside it („Przedłuż +15” with its cost; in the phone's sheet „Na pierwszy plan” too). */
export function BehindRow({ block, mode, children }: { block: WidgetView['background'][number]; mode: BarMode; children: ReactNode }) {
  const act = useAct()
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid={`bar-bg-${block.id}`}>
      <span className="text-[12px] text-muted">
        W tle: {block.name} do {clockOf(block.endsAt)}
      </span>
      {/* D680: the one name of the action – „Skończyłem: <nazwa>” (it was „Zakończ teraz”); as long as its label – a new line rather than a
          cut, cut only to the line's width (T3196, T3199). */}
      <BarButton mode={mode} testId={`bar-bg-finish-${block.id}`} fit="wrap" onAct={() => act('bgEnd', block.id)}>
        {finishedLabel(block.name)}
      </BarButton>
      {children}
    </div>
  )
}

function BarView({ view, mode, grows = 'up', onUnfold, opening, receivedAt, hint }: BarProps & { receivedAt: number; hint: string | null }) {
  const now = useNow()
  // D982: the hint (`useHint`) – one line over the first line of the content (the corner's strip and the handle stay free), cut to its width: the
  // bar's height never changes.
  const hintLine = hint && (
    <span className={cx('pointer-events-none absolute top-1 left-3 z-20 truncate rounded-md border border-line bg-panel px-1.5 py-1 text-[11px] leading-none text-fg', mode === 'desktop' ? 'right-8' : 'right-2')} data-testid="bar-hint">
      {hint}
    </span>
  )
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  const pulse = useMachine((s) => s.prefs.barPulse)
  const [unfold, setUnfold] = useState<Unfold>(null)
  const parallel = view.background.filter((b) => b.group)
  /** The field of the quick capture was just opened: its mount takes the focus (a mount after a change of layout does not). */
  const quickFocus = useRef(false)
  // The flag of an opening lives one commit: set by a click (after this effect – declared first), spent by
  // the field's mount in the next commit (children's effects run first) – never kept for a later one.
  useEffect(() => {
    quickFocus.current = false
  })
  // The row of the actions as the plan said them, unfolded into the list of them (D350).
  const [groupOpen, setGroupOpen] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  // The desktop bar's double click on a free spot opens the main window (D560): the first release waits for the second.
  const firstRelease = useRef<BarRelease | null>(null)
  // A press heard on a control (and slid off it): its release is the control's cancel, never a half of the double click.
  const pressOnControl = useRef(false)
  const freePress = (e: React.PointerEvent) => void (pressOnControl.current = !freeSpot(e.target))
  // A move without a button: no press is held, whatever was heard of it (its release came where the page could not hear it).
  const freeMove = (e: React.PointerEvent) => void (e.buttons === 0 && (pressOnControl.current = false))
  // A cancelled press (touch, pen) never comes back as a release: nothing of it waits.
  const freeCancel = () => {
    pressOnControl.current = false
    firstRelease.current = null
  }
  const freeRelease = (e: React.PointerEvent) => {
    const onControl = pressOnControl.current
    pressOnControl.current = false
    if (e.button !== 0 || onControl || !freeSpot(e.target)) return void (firstRelease.current = null)
    const now = { at: e.timeStamp, x: e.screenX, y: e.screenY }
    if (!secondRelease(firstRelease.current, now)) return void (firstRelease.current = now)
    firstRelease.current = null
    window.rd.showMain()
  }
  const quiet = view.quiet
  const beat = usePulse(pulseClass(view.warn, pulse, mode, quiet), `${view.block?.name ?? ''}|${view.block?.endsAt ?? ''}`)
  // The panel of variants belongs to the main process (D313): one for every window, open while the view has it.
  const variantsOpen = view.variants.open != null
  const toggle = (u: Exclude<Unfold, null>) => {
    // The field of the quick capture opened (not closed): it takes the keys at its mount.
    if (u === 'quick') quickFocus.current = unfold !== 'quick'
    if (u === 'variants') {
      act('variants', variantsOpen ? 'close' : 'open')
      setUnfold(null)
      return
    }
    setUnfold((x) => (x === u ? null : u))
  }
  // „Kroki ▸” of a routine's line (D328): its steps unfold – a second click of the same line folds them.
  const [routineLine, setRoutineLine] = useState<string | null>(null)
  const openRoutine = (line: string) => {
    setUnfold((x) => (x === 'routine' && routineLine === line ? null : 'routine'))
    setRoutineLine(line)
  }
  const routineOpen = unfold === 'routine' ? (view.routines.find((r) => r.line === routineLine) ?? null) : null
  // „Ocena puli” put away while it stands unfolded (D1130): it folds.
  useEffect(() => {
    if (view.noAssess) setUnfold((x) => (x === 'assess' ? null : x))
  }, [view.noAssess])
  // „Koszt ▸” (D585): the block it was opened for – another one in front (or none) folds it, a click never goes to a block not named.
  const [costFor, setCostFor] = useState<string | null>(null)
  const openCost = () => {
    setCostFor(view.cost?.block ?? null)
    setUnfold((x) => (x === 'cost' ? null : 'cost'))
  }
  const costOpen = unfold === 'cost' && view.cost?.block === costFor ? view.cost : null
  const running = view.requests.running
  const { shown: shownLines, extra } = barLines(view.lines, quiet)
  // The terms of the view (the cost waiting, the note) count from the moment this view reached the window (`Bar`), on its own monotonic clock.
  const holds = (left: number) => termHolds(receivedAt, left, performance.now())
  const pending = view.pending && holds(view.pending.left) ? view.pending : null
  useSeen(view, mode, unfold === 'more' ? view.lines : shownLines, opening)
  // What stands in the row and in „⋯” (`barRules` – one rule with the phone's sheet, D1127). „Dalej?” answers „Dalej”, „Przedłuż +15” (and „Koniec pracy” after the last work)
  // itself: the row under it leaves them out (C5).
  // D983: a block paused, nothing in front – its line „<nazwa> · Wznów · Zaparkuj” on view under the row resumes it: the row leaves out its
  // „Wznów: <nazwa>” (one „Wznów”). Folded into „⋯” the row keeps it – also while „⋯” is open (the row never moves under the cursor, T5373): the
  // line there goes without its own „Wznów”.
  const { next: rowNext, extend: rowExtend, more, assess, rowWorkEnd, moreWorkEnd, resumeShown, rowResumes } = barRules(view, pending, shownLines)
  const inMore = (l: BarLine): BarLine => (rowResumes && l.id === `paused:${view.paused!.block}` ? { ...l, actions: l.actions.filter((x) => x.id !== 'start') } : l)
  // What came out of „⋯” („Prośba ▸”, „Ocena puli ▸”, „Koszt ▸”) keeps it pressed; its click folds it, „‹ Wstecz” in it goes back to „⋯” (D984).
  const outOfMore = more && (unfold === 'request' || unfold === 'assess' || unfold === 'cost')
  const fromMore = unfold === 'more' || outOfMore
  // The cost stands in place of its button when that button is on view; otherwise in the row under the buttons.
  const inPlace =
    !!pending &&
    ((pending.button === 'next' && rowNext) ||
      (pending.button === 'extend' && rowExtend) ||
      (pending.button === 'start' && !!view.buttons.start && !resumeShown) ||
      (pending.button.startsWith('bgExtend:') && unfold === 'more' && view.background.some((b) => `bgExtend:${b.id}` === pending.button)))

  useEffect(() => {
    onUnfold?.(unfold != null || variantsOpen)
    if (mode === 'panel') window.rd.panelTouch()
  }, [mode, unfold, variantsOpen, onUnfold])
  // The icon's panel opened again (C8): nothing unfolded before it hid comes back – the field of the quick capture with its
  // text neither; the ±5 min of a line fold by its key (`opening` in it) and the group of „Zrobione automatycznie” with „⋯”.
  const foldedFor = useRef(opening)
  useEffect(() => {
    if (foldedFor.current === opening) return
    foldedFor.current = opening
    setUnfold(null)
    // The panel of variants is the main process's, one for every window: closed when the icon's panel opened it (the main
    // process says who – also while „Odcinam się” hides it), never one the main window's bar has open now.
    if (mode === 'panel' && view.variants.by === 'panel') act('variants', 'close')
  }, [opening])
  // The title typed into the field of the quick capture: the bar's own, so it stays when the layout changes (T763) – and
  // only then: the field closed (Esc, „+”, saved), it is gone (T767).
  const [quickText, setQuickText] = useState('')
  // D1122: the field opened as a request („+ Prośba do kolejki”) – it goes with the field, as its text does.
  const [asRequest, setAsRequest] = useState(false)
  useEffect(() => {
    if (unfold === 'quick') return
    setQuickText('')
    setAsRequest(false)
  }, [unfold])
  const openRequestField = () => {
    quickFocus.current = true
    setAsRequest(true)
    setUnfold('quick')
  }
  const takeQuickFocus = () => {
    const now = quickFocus.current
    quickFocus.current = false
    return now
  }
  const quickInput = useRef<HTMLInputElement>(null)
  const quickField = <QuickField mode={mode} close={() => setUnfold(null)} text={quickText} setText={setQuickText} asRequest={asRequest} setAsRequest={setAsRequest} takeFocus={takeQuickFocus} input={quickInput} />
  // A day gone from the view (no folder, a day not counted now): nothing of the day stays unfolded – the panel's 60 s run
  // again and the day's return shows no old unfold; the field of the quick capture stays, with its text (D402: „+” always).
  useEffect(() => {
    if (view.day == null) setUnfold((u) => (u === 'quick' ? u : null))
  }, [view.day])
  // „Odcinam się” (the same bar in the panel, T771): what was unfolded folds – the panel is not kept „unfolded”, „⋯” never
  // comes back after „Wracam”; only the field of the quick capture stays, with its text (T772).
  useEffect(() => {
    if (view.hidden) setUnfold((u) => (u === 'quick' ? u : null))
  }, [view.hidden])
  // The group of „Zrobione automatycznie” folds with its „⋯”, with the day gone from the view and with the group itself.
  const groupGone = !view.autos.groups.some((g) => g.id === groupOpen)
  useEffect(() => {
    if (groupOpen != null && (unfold !== 'more' || view.day == null || groupGone)) setGroupOpen(null)
  }, [groupOpen, unfold, view.day, groupGone])
  // A routine saved elsewhere (the card in „Dziś”, another computer): its line went – its steps fold.
  useEffect(() => {
    if (unfold === 'routine' && !routineOpen) setUnfold(null)
  }, [unfold, routineOpen])
  // The block of „Koszt ▸” ended, went behind or another came in front: its cost folds.
  useEffect(() => {
    if (unfold === 'cost' && !costOpen) setUnfold(null)
  }, [unfold, costOpen])

  /** A button of the bar's own, or its cost waiting for the second click in its place – with „Anuluj” (C6). `fit`: a label with a name. */
  const own = (id: string, label: string, action: WidgetAction, testId: string, arg?: string, fit?: boolean | 'wrap') =>
    pending?.button === id ? (
      <Fragment key={id}>
        <BarButton mode={mode} testId={`${testId}-confirm`} accent onAct={() => act('confirm')}>
          {pending.text} · Potwierdź
        </BarButton>
        <BarButton mode={mode} testId={`${testId}-cancel`} onAct={() => act('cancelPending')}>
          Anuluj
        </BarButton>
      </Fragment>
    ) : (
      <BarButton key={id} mode={mode} testId={testId} fit={fit} onAct={() => act(action, arg)}>
        {label}
      </BarButton>
    )

  const unfolded = (unfold || variantsOpen) && (
    <div className="flex flex-col gap-1.5 border-line px-2 py-2" data-testid={`bar-unfold-${unfold ?? 'variants'}`}>
      {/* D984: one click back from what unfolded out of „⋯” to „⋯” itself (it was „⋯” twice). */}
      {outOfMore && (
        <div className="flex">
          <BarButton mode={mode} testId="bar-more-back" onAct={() => setUnfold('more')}>
            ‹ Wstecz
          </BarButton>
        </div>
      )}
      {variantsOpen && (
        <VariantsPanel open={view.variants.open!} mode={mode} />
      )}
      {unfold === 'request' && <RequestUnfold view={view} mode={mode} close={() => setUnfold(null)} asRequest={openRequestField} />}
      {unfold === 'quick' && quickField}
      {routineOpen && <RoutineUnfold key={routineOpen.line} routine={routineOpen} mode={mode} close={() => setUnfold(null)} />}
      {costOpen && <CostUnfold key={costOpen.block} cost={costOpen} mode={mode} close={() => setUnfold(null)} />}
      {/* D1070: „Ocena puli ▸” – the relative assessment of each pool only (the signals stand at the top of „⋯”); a click writes it and folds. */}
      {unfold === 'assess' && <AssessPools mode={mode} onDone={() => setUnfold(null)} />}
      {unfold === 'parallel' && (
        <div className="flex flex-col gap-1.5" data-testid="bar-parallel-list">
          {parallel.map((b) => (
            <div key={b.id} className="flex flex-wrap items-center gap-1.5" data-testid={`bar-parallel-${b.id}`}>
              <span className="text-[12px] text-muted">
                {b.name} do {clockOf(b.endsAt)}
              </span>
              <BarButton mode={mode} testId={`bar-front-${b.id}`} onAct={() => (act('front', b.id), setUnfold(null))}>
                Na pierwszy plan
              </BarButton>
            </div>
          ))}
        </div>
      )}
      {unfold === 'more' && (
        <div className="flex flex-col gap-1.5">
          {/* The rarer actions of the row (D564 P17): „Prośba ▸” and „Ocena puli ▸” unfold in place of „⋯”. */}
          <div className="flex flex-col gap-1.5" data-testid="bar-more-actions">
            {/* D1070: the four signals at the very top of „⋯” – two clicks; one writes its signal („Sygnał: … · Cofnij”) and folds „⋯”. */}
            {view.signals && <SignalRow mode={mode} onDone={() => setUnfold(null)} />}
            {/* D1113: „Wstałem teraz” – while the engine offers it (a morning later than planned, nothing begun by hand); what it does stands under it. */}
            {view.wokeNow && <WokeNowButton hint={view.wokeNow} mode={mode} onDone={() => setUnfold(null)} />}
            {view.buttons.cutOff && <CutOffButton view={view} mode={mode} />}
            <div className="flex flex-wrap gap-1.5">
              <BarButton mode={mode} testId="bar-group-request" onAct={() => toggle('request')}>
                Prośba ▸
              </BarButton>
              {assess && (
                <BarButton mode={mode} testId="bar-group-assess" onAct={() => toggle('assess')}>
                  {ASSESS_GROUP_TEXT}
                </BarButton>
              )}
              {/* D585: the cost of the block in front from now on – only while one is begun and not ended. */}
              {view.cost && (
                <BarButton mode={mode} testId="bar-group-cost" onAct={openCost}>
                  Koszt ▸
                </BarButton>
              )}
            </div>
          </div>
          {view.background.map((b) => (
            <BehindRow key={b.id} block={b} mode={mode}>
              {own(`bgExtend:${b.id}`, EXTEND_LABEL, 'bgExtend', `bar-bg-extend-${b.id}`, `${b.id}|${EXTEND_MIN}`)}
            </BehindRow>
          ))}
          <div className="flex flex-wrap gap-1.5">
            {/* D960: the end of the day's work, out of the row – its words say it is not the end of the block. */}
            {moreWorkEnd && (
              <BarButton mode={mode} testId="bar-end-work" onAct={() => act('endWork')}>
                {END_WORK_TODAY_TEXT}
              </BarButton>
            )}
            <BarButton mode={mode} testId="bar-fewer" onAct={() => act(view.fewer ? 'better' : 'fewer')}>
              {view.fewer ? 'Jest lepiej' : FEWER_LABEL}
            </BarButton>
            <BarButton mode={mode} testId="bar-replan" onAct={() => toggle('variants')}>
              Przestaw plan
            </BarButton>
            {/* D984, D987: „Wypite” one way only – the drop of the row („💧 wypite”) while water is due, else here: last, never beside „Kończę pracę
                na dziś”, and its place kept while the drop stands (invisible) – the water coming due under the cursor moves no other button. Water
                off (D81) – none. */}
            {view.waterOn && (
              <span className={cx('flex', view.drop && 'invisible')} aria-hidden={view.drop || undefined}>
                <BarButton mode={mode} testId="bar-water" onAct={() => void (!view.drop && act('water'))}>
                  Wypite
                </BarButton>
              </span>
            )}
          </div>
          <AutosList autos={view.autos} mode={mode} open={groupOpen} onToggle={(id) => setGroupOpen((x) => (x === id ? null : id))} />
          {extra.map((l) => (
            <Line key={`${l.id}|${opening ?? 0}`} line={inMore(l)} mode={mode} onSteps={openRoutine} />
          ))}
        </div>
      )}
    </div>
  )

  if (view.hidden)
    return (
      <div className={cx('flex flex-wrap items-center gap-2 px-3 py-1.5', mode === 'main' ? 'rounded-lg border border-line' : '')} data-testid={`bar-${mode}`} data-tone={view.tone} data-warn={view.warn} data-quiet="off" data-hidden="on">
        <span className="text-[12.5px] text-fg" data-testid="bar-state">
          {view.stateLine}
        </span>
        <BarButton mode={mode} testId="bar-back" accent onAct={() => act('back')}>
          Wracam
        </BarButton>
        {/* „Odcinam się”: a request starts and ends without a window, „Koniec prośby” in the icon's panel (D245). */}
        {running && <RequestLine run={running} mode={mode} now={now} />}
        <BarButton mode={mode} testId="bar-group-request" pressed={unfold === 'request'} onAct={() => toggle('request')}>
          Prośba ▸
        </BarButton>
        <QuickButton mode={mode} open={unfold === 'quick'} toggle={() => toggle('quick')} />
        {view.ritual && (
          <BarButton mode={mode} testId="bar-ritual" onAct={() => act('openMain', 'ritual')}>
            Rytuał
          </BarButton>
        )}
        {unfold === 'request' && (
          <div className="w-full">
            <RequestUnfold view={view} mode={mode} close={() => setUnfold(null)} asRequest={openRequestField} />
          </div>
        )}
        {unfold === 'quick' && (
          <div className="w-full">
            {quickField}
          </div>
        )}
        {/* D1122: the field works here too – what it did (or why not) and the „Cofnij” of a request just added. */}
        {view.note && holds(view.note.left) && (
          <div className={cx('w-full text-[12px]', view.note.ok ? 'text-fg' : 'text-rose')} data-testid="bar-note-click">
            {view.note.text}
          </div>
        )}
        {view.lines
          .filter((l) => l.id.startsWith('clickUndo:'))
          .map((l) => (
            <div key={l.id} className="w-full">
              <Line line={l} mode={mode} />
            </div>
          ))}
        <BarNote view={view} mode={mode} className="w-full" />
      </div>
    )

  // Without a day (no data folder, a day that cannot be counted now): its line and the way to the window, nothing else –
  // no countdown, no actions of the day (D327).
  if (view.day == null)
    return (
      <div
        ref={root}
        className={cx('flex flex-col', mode === 'main' ? 'rounded-lg border border-line' : mode === 'panel' && 'rounded-lg')}
        style={barSkin(view, false, theme, brightness, mode !== 'main', mode === 'desktop' ? WINDOW_EDGE : undefined)}
        data-testid={`bar-${mode}`}
        data-tone={view.tone}
        data-warn={view.warn}
        data-quiet="off"
        data-day="none"
        onPointerDown={mode === 'desktop' ? freePress : undefined}
        onPointerMove={mode === 'desktop' ? freeMove : undefined}
        onPointerUp={mode === 'desktop' ? freeRelease : undefined}
        onPointerCancel={mode === 'desktop' ? freeCancel : undefined}
      >
        <div className={cx('relative flex flex-col gap-1.5 py-1.5 pl-3', mode === 'desktop' ? 'pr-8' : 'pr-2')}>
          {mode === 'desktop' && <DragHandle />}
          {mode === 'desktop' && <BarCorner />}
          {hintLine}
          {view.lines.map((l) => (
            <div key={l.id} className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid={`bar-line-${l.id}`}>
              <span className="min-w-0 text-[12.5px] leading-snug text-fg">{l.text}</span>
              {/* The window itself needs no way to the window. */}
              {mode !== 'main' &&
                l.actions.map((a) => (
                  <BarButton key={a.id} mode={mode} testId={`bar-act-${l.id}-${a.id}`} onAct={() => window.rd.showMain()}>
                    {a.label}
                  </BarButton>
                ))}
            </div>
          ))}
          <BarNote view={view} mode={mode} />
          {/* Why a click did nothing (T3198 – „Skończyłem” from the window while no day is counted), as in the bar with a day. */}
          {view.note && holds(view.note.left) && (
            <div className={cx('text-[12px]', view.note.ok ? 'text-fg' : 'text-rose')} data-testid="bar-note-click">
              {view.note.text}
            </div>
          )}
          {/* D402: „+” always – also without a day (the main process says why when nothing could be saved). */}
          <div className="flex flex-wrap items-center gap-1.5">
            <QuickButton mode={mode} open={unfold === 'quick'} toggle={() => toggle('quick')} />
          </div>
          {unfold === 'quick' && quickField}
        </div>
      </div>
    )

  const left = view.block ? (view.block.endsAt ?? now) - now : 0
  const skin = barSkin(view, quiet, theme, brightness, mode !== 'main', mode === 'desktop' ? WINDOW_EDGE : undefined)
  const progress = view.block ? blockProgress(view.block.startsAt, view.block.endsAt, now, view.block.lengthMs) : null
  // Today's all-day events (D405): only on the desktop bar, only when there is one – nothing else moves.
  const allDayLabel = mode === 'desktop' && view.allDay ? <AllDayLabel allDay={view.allDay} /> : null
  return (
    <div
      ref={root}
      className={cx('group flex flex-col overflow-hidden', mode === 'main' ? 'rounded-lg border border-line' : mode === 'panel' && 'rounded-lg', quiet && 'opacity-95', beat)}
      style={beat ? { ...skin, ...PULSE_VARS } : skin}
      data-testid={`bar-${mode}`}
      data-tone={view.tone}
      data-warn={view.warn}
      data-quiet={quiet ? 'on' : 'off'}
      // A cost waiting for „Potwierdź”: a click beside it in the panel never opens the main window (D558).
      data-busy={pending ? 'on' : undefined}
      onPointerMove={mode === 'panel' ? () => window.rd.panelTouch() : mode === 'desktop' ? freeMove : undefined}
      // A button's own click is its action – only a click beside the buttons is a click of the bar (A7-01).
      onPointerDown={mode === 'desktop' ? freePress : undefined}
      onPointerCancel={mode === 'desktop' ? freeCancel : undefined}
      onPointerUp={
        mode === 'desktop'
          ? (e) => {
              if (!(e.target as Element).closest('button')) act('barClick')
              freeRelease(e)
            }
          : undefined
      }
    >
      {grows === 'up' && unfolded}
      <div className={cx('relative flex flex-col gap-1.5 py-1.5 pl-3', mode === 'desktop' ? 'pr-8' : 'pr-2', quiet && 'gap-1 py-1')}>
        {mode === 'desktop' && <DragHandle />}
        {mode === 'desktop' && <BarCorner />}
        {hintLine}
        <div className="relative flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1" data-testid="bar-head">
          {view.question && (
            // It narrows to the row (`min-w-0`): a long name of its „Dalej: <nazwa>” is cut, its other answers stay on the bar.
            <div className="flex max-w-full min-w-0 items-center gap-1.5" data-testid="bar-question">
              <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-fg" />
              <span className="shrink-0 font-medium text-fg">{view.question.text}</span>
              {view.question.actions.map((a) =>
                a.id === 'extend' ? (
                  // D1100: at once, as the row's „Przedłuż +15” (whose place it takes) – the line after it adds more or takes it back.
                  <BarButton key={a.id} mode={mode} accent testId="bar-q-extend" onAct={() => act('extend', String(EXTEND_MIN))}>
                    {a.label}
                  </BarButton>
                ) : (
                  <BarButton key={a.id} mode={mode} accent fit={a.id === 'next'} testId={`bar-q-${a.id}`} onAct={() => act('line', `${view.question!.id}|${a.id}${a.id === 'endedAt' && view.question!.at != null ? `|${view.question!.at}` : ''}`)}>
                    {a.label}
                  </BarButton>
                )
              )}
            </div>
          )}
          {running && !view.block ? (
            // Today's all-day events (D405) stand here too: a request without a block is still today.
            <RequestLine run={running} mode={mode} now={now} before={allDayLabel} />
          ) : (
            <span className="flex min-w-[120px] flex-1 items-center gap-2">
              {allDayLabel}
              {/* 6a: the dot of the state – the colour of the tone (the stripe's), the name beside it. */}
              {view.block && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: view.color }} aria-hidden="true" data-testid="bar-dot" />}
              <span className={cx('min-w-0 flex-1 truncate text-fg', view.block && 'text-[14px] font-medium')} data-testid="bar-block">
                {view.block ? view.block.name : view.night ? clockOf(now) : view.paused ? pausedHead(view.paused, now) : 'Bez bloku'}
                {view.block && !quiet && <span className="ml-1.5 text-[12px] text-muted">{view.block.className}</span>}
              </span>
            </span>
          )}
          {view.block && parallel.length > 0 && (
            // D494: the blocks of the parallel group behind – the list unfolds, and any of them comes to the foreground.
            <BarButton mode={mode} testId="bar-parallel" pressed={unfold === 'parallel'} onAct={() => toggle('parallel')}>
              +{parallel.length} w tle
            </BarButton>
          )}
          {view.block && (
            <span className={cx('num shrink-0 text-[14px] font-medium', countdownColor(view.warn, left < 0))} data-testid="bar-countdown">
              {left < 0 ? <Whole>{`+${Math.floor(-left / 60_000)} min`}</Whole> : countdown(left)}
            </span>
          )}
          {/* 6a: the line of progress of the block in the gap under the first row (its 2 px stand in the row gap – the bar's height never changes, D229). */}
          {progress != null && (
            <span className="pointer-events-none absolute inset-x-0 top-full mt-px h-[2px] overflow-hidden rounded-full bg-line" aria-hidden="true" data-testid="bar-progress" data-progress={Math.round(progress * 100)}>
              <span className="block h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
            </span>
          )}
          {view.drop && (
            <BarButton mode={mode} testId="bar-drop" onAct={() => act('water')}>
              <span className="text-sea" aria-label="woda – wypite">
                💧 wypite
              </span>
            </BarButton>
          )}
          {view.variants.marker && (
            <BarButton mode={mode} testId="bar-variants" pressed={variantsOpen} onAct={() => toggle('variants')}>
              ◆ warianty
            </BarButton>
          )}
        </div>
        {/* A request while a block stays in the foreground (a block of requests, a fixed block started by the plan). */}
        {running && view.block && (
          <div className="flex min-w-0">
            <RequestLine run={running} mode={mode} now={now} />
          </div>
        )}
        {view.steps && view.block && <StepLine steps={view.steps} mode={mode} />}
        {view.requests.interrupted && (
          <div className="text-[12px] text-muted" data-testid="bar-interrupted">
            {view.requests.interrupted}
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="bar-buttons">
          {rowNext && own('next', nextLabel(view.buttons.nextName), 'next', 'bar-next', undefined, view.buttons.finished ? 'wrap' : true)}
          {view.buttons.pause && (
            <BarButton mode={mode} testId="bar-pause" onAct={() => act('pause')}>
              Pauza
            </BarButton>
          )}
          {/* D1040: „Zaparkuj” of the block in front – to the list „Zaparkowane” with its rest; the line „Zaparkowano: <nazwa> · Cofnij” as from the panel. */}
          {view.buttons.park && (
            <BarButton mode={mode} testId="bar-park" onAct={() => act('park')}>
              Zaparkuj
            </BarButton>
          )}
          {rowExtend &&
            (pending?.button === 'extend' ? (
              // Past the boundary (D86): before the second click the length goes by 15 min, each step with its own cost (T289).
              <span key="extend" className="inline-flex items-center gap-1">
                <BarButton mode={mode} testId="bar-extend-less" onAct={() => act('extendStep', '-15')}>
                  −15
                </BarButton>
                {own('extend', '', 'extend', 'bar-extend')}
                <BarButton mode={mode} testId="bar-extend-more" onAct={() => act('extendStep', '15')}>
                  +15
                </BarButton>
              </span>
            ) : (
              // D1100: at once – „Przedłużono do … · +15 · +30 · Cofnij” stands under the row.
              <BarButton mode={mode} testId="bar-extend" onAct={() => act('extend', String(EXTEND_MIN))}>
                {EXTEND_LABEL}
              </BarButton>
            ))}
          {rowWorkEnd && (
            <BarButton mode={mode} testId="bar-end-work" onAct={() => act('endWork')}>
              Koniec pracy
            </BarButton>
          )}
          {/* D666: „Skończyłem: <nazwa>” of the block in front – the main process ends the one it showed (`shownFront`); the name is cut. */}
          {view.buttons.finished && (
            <BarButton mode={mode} testId="bar-finished" primary fit={rowNext ? 'wrap' : true} onAct={() => act('finished')}>
              {finishedLabel(view.block?.name ?? null)}
            </BarButton>
          )}
          {view.buttons.start && !resumeShown && own('start', view.buttons.start, 'start', 'bar-start', undefined, true)}
          {view.ritual && (
            <BarButton mode={mode} testId="bar-ritual" onAct={() => act('openMain', 'ritual')}>
              Rytuał
            </BarButton>
          )}
          {/* In the night's quiet „⋯” is not there – „Prośba ▸” stands in the row: a request can start before 04:00 (D346). */}
          {!more && (
            <BarButton mode={mode} testId="bar-group-request" pressed={unfold === 'request'} onAct={() => toggle('request')}>
              Prośba ▸
            </BarButton>
          )}
          <QuickButton mode={mode} open={unfold === 'quick'} toggle={() => toggle('quick')} />
          {more && (
            <BarButton mode={mode} testId="bar-group-more" pressed={fromMore} hint={BAR_HINT.more} label={extra.length ? `${BAR_HINT.more} (${extra.length})` : BAR_HINT.more} onAct={() => setUnfold(fromMore ? null : 'more')}>
              ⋯{extra.length ? ` ${extra.length}` : ''}
            </BarButton>
          )}
        </div>
        {pending && !inPlace && (
          <PendingCost pending={pending} mode={mode} />
        )}
        {view.note && holds(view.note.left) && (
          <div className={cx('text-[12px]', view.note.ok ? 'text-fg' : 'text-rose')} data-testid="bar-note-click">
            {view.note.text}
          </div>
        )}
        {shownLines.map((l) => (
          <Line key={`${l.id}|${opening ?? 0}`} line={l} mode={mode} onSteps={openRoutine} />
        ))}
        <BarNote view={view} mode={mode} />
      </div>
      {grows === 'down' && unfolded}
    </div>
  )
}
