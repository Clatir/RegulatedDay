/**
 * The panels of „Dziś” that belong to the day (D883, TELN4): on a computer the panel „Dzień” beside the axis (`SidePanel`) – a handle on its left
 * edge; away, a rail of 34 px with the handle, „Dzień” written down it, the count of the day's warnings (pink) and an amber dot while a routine
 * waits for its ticks. On the phone the strip of the pools G E B C beside the axis – a handle on its left edge, a swipe of the strip to the right;
 * away, a tab at the screen's right edge with the four dots of the pools. The block's panel is no panel of the day: it opens as before.
 */
import type { ReactNode } from 'react'
import { plural } from '@shared/format'
import { routinesDue } from '@shared/engine/routineCheck'
import { PanelHandle, handleLook, useHandleFocus, useSwipe } from '../../components/PanelHandle'
import { useDueRoutines } from '../../store/features'
import { focusHandleOf, panelId, setPanelHidden } from '../../store/dayPanels'
import { useData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { PANELS_KEYS } from '../../app/DayPanels'
import { poolColor, POOL_NAME, POOLS } from '../plan/energyDraw'
import { dayWarningTexts } from './DayWarnings'
import { useTheme } from '../../store/machine'

export const SIDE_HIDE = 'Schowaj panel „Dzień”'
export const SIDE_SHOW = 'Pokaż panel „Dzień”'
export const POOLS_HIDE = 'Schowaj pule energii'
export const POOLS_SHOW = 'Pokaż pule energii'
/**
 * What stays beside the axis of the phone where the pools stood: the tab at the screen's edge and its hit area of 44 pt lie on no tile – 44 px less
 * the page's 16 px (T4499: no handle's area on the axis, D883 p. 5).
 */
export const POOLS_GUTTER = 28

/** The gutter between the axis and the panel beside it on a computer – the panel „Dzień” and the block's panel that replaces it alike (UX1.4). */
const SIDE_GUTTER = 'pl-[11px]'

/**
 * The panel „Dzień” shown on a computer: its handle in the middle of its left edge – half on the panel's padding, half in a gutter of 11 px between
 * the panel and the axis (T4695: the axis' scrollbar stands at its right edge; a press on it never takes the handle).
 */
export function SideFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`relative flex shrink-0 ${SIDE_GUTTER}`} id={panelId('side')} data-day-panel="side" data-testid="day-side-frame">
      {children}
      <PanelHandle toward="right" onAct={() => setPanelHidden('side', true)} label={SIDE_HIDE} keys={PANELS_KEYS} shape="pc" place="absolute top-1/2 left-0 -translate-y-1/2" testId="day-side-hide" panel="side" expanded />
    </div>
  )
}

/**
 * The block's panel in the column of a computer (not the narrow window's overlay, not the phone's sheet): the same gutter as the panel „Dzień” (`SideFrame`)
 * – the axis keeps its width when the block's panel replaces it (UX1.4: both 320 px, the axis 11 px wider with the block's panel before).
 */
export function BlockPanelFrame({ children }: { children: ReactNode }) {
  return (
    <div className={`flex shrink-0 ${SIDE_GUTTER}`} data-testid="block-panel-frame">
      {children}
    </div>
  )
}

/** What the rail says besides „Dzień”: the warnings of the day and whether a routine waits for its ticks (today only – `routines`). */
export function railNews(model: DayModel, routines: boolean, past: boolean, all: Parameters<typeof routinesDue>[2]): { warnings: number; routine: boolean } {
  return { warnings: dayWarningTexts(model, past).length, routine: routines && routinesDue(model.ctx, model.state, all, model.dayFile).length > 0 }
}

/** The rail's name with what it says (no colour alone). */
export function railLabel(warnings: number, routine: boolean): string {
  const news = [warnings > 0 ? `${warnings} ${plural(warnings, 'ostrzeżenie', 'ostrzeżenia', 'ostrzeżeń')}` : null, routine ? 'rutyna czeka na kroki' : null].filter(Boolean)
  return news.length ? `${SIDE_SHOW} – ${news.join(', ')}` : SIDE_SHOW
}

/**
 * The panel „Dzień” away: the whole rail is its button (a click anywhere on it, or a drag of it to the left, brings the panel back); the handle at its
 * top is its look. By the keyboard the focus goes on to the panel's handle (T4693). No `aria-controls`: the panel is not in the window (T4812).
 */
export function DayRail({ model, routines, past }: { model: DayModel; routines: boolean; past: boolean }) {
  const all = useDueRoutines()
  const { warnings, routine } = railNews(model, routines, past, all)
  const show = () => setPanelHidden('side', false)
  const drag = useSwipe('left', show, false)
  const ref = useHandleFocus<HTMLButtonElement>('side', false)
  const label = railLabel(warnings, routine)
  return (
    <button
      ref={ref}
      type="button"
      className="flex w-[34px] shrink-0 cursor-pointer flex-col items-center gap-2 border-l border-line bg-panel py-2 text-[12px] select-none hover:bg-hover"
      aria-label={label}
      aria-expanded={false}
      title={`${label} (${PANELS_KEYS})`}
      onClick={(e) => {
        if (e.detail === 0) {
          show()
          focusHandleOf('side')
        } else if (!drag.moved()) show()
      }}
      {...drag.handlers}
      data-day-panel="side"
      data-testid="day-rail"
    >
      <span className={handleLook('pc')} aria-hidden="true" data-testid="day-side-show">
        ◀
      </span>
      <span className="text-muted [writing-mode:vertical-rl]">Dzień</span>
      {warnings > 0 && (
        <span className="num font-medium text-rose" data-testid="day-rail-warnings">
          {warnings}
        </span>
      )}
      {routine && <span className="h-[7px] w-[7px] rounded-full bg-lamp" data-testid="day-rail-routine" />}
    </button>
  )
}

/** The phone's strip of the pools on „Dziś”: its handle at its left edge (kept in sight while the axis scrolls), a swipe of the strip to the right. */
export function PoolsPanel({ children }: { children: ReactNode }) {
  const hide = () => setPanelHidden('pools', true)
  const swipe = useSwipe('right', hide, true)
  return (
    // `pan-y`: the axis scrolls up and down over the strip as before; a move sideways is the strip's own.
    <div className="relative flex shrink-0 [touch-action:pan-y]" id={panelId('pools')} {...swipe.handlers} data-testid="pools-panel">
      {children}
      <div className="pointer-events-none absolute inset-y-0 left-0 z-30 w-[44px]">
        <PanelHandle toward="right" onAct={hide} label={POOLS_HIDE} shape="pill-v" hit="-inset-y-px -left-px -right-[23px]" place="pointer-events-auto sticky top-[30vh]" testId="pools-hide" panel="pools" expanded />
      </div>
    </div>
  )
}

/** The page's padding right of the axis (`p-4` of the day's column) – the tab reaches over it to the screen's edge. */
const PAGE_PAD = 16
/** The tab's size (`tab` – 26×64). */
const TAB_W = 26
const TAB_H = 64

/**
 * The pools away: a tab at the screen's right edge with the four dots of the pools; its hit area of 44 pt in `POOLS_GUTTER`. It stands in the axis' gutter
 * (`PoolsGutter`), sticky in the middle of the day's view (`top` – half the scrollport less half the tab, T4813): never above the axis' top nor below
 * its end – never over a card or the budget's line above the axis; the axis' top below the middle – the tab at the axis' top.
 */
export function PoolsAway() {
  const theme = useTheme()
  return (
    <PanelHandle
      toward="left"
      onAct={() => setPanelHidden('pools', false)}
      label={POOLS_SHOW}
      shape="tab"
      hit="-inset-y-px right-0 -left-[19px]"
      place="sticky"
      style={{ top: `calc(50% - ${TAB_H / 2}px)`, marginLeft: POOLS_GUTTER + PAGE_PAD - TAB_W }}
      testId="pools-show"
      panel="pools"
      expanded={false}
    >
      {POOLS.map((p) => (
        <span key={p} className="h-[5px] w-[5px] shrink-0 rounded-full" style={{ background: poolColor(p, theme) }} title={POOL_NAME[p]} data-testid={`pools-dot-${p}`} />
      ))}
    </PanelHandle>
  )
}

/** What stays beside the axis of the phone where the pools stood (T4499): the gutter of `POOLS_GUTTER`, as tall as the axis, with the tab in it (T4813). */
export function PoolsGutter() {
  return (
    <div className="shrink-0" style={{ width: POOLS_GUTTER }} data-testid="pools-gutter">
      <PoolsAway />
    </div>
  )
}
