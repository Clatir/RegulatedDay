/**
 * The computer's panels of „Dziś” put away (D883, TELN4): the top of the window (the name and the bar „Teraz”) and the side menu – each with its
 * handle (a square of 22 px on its edge) while shown, a strip of 16 px with the handle in the middle while away. Ctrl+\ (`useHotkeys`) – all of the
 * computer's panels at once, the panel „Dzień” too (`today/DayRail.tsx`). Only on „Dziś”: other screens draw the top and the menu as before. The
 * desktop bar (D229) is another window – untouched.
 */
import type { ReactNode } from 'react'
import { PanelHandle } from '../components/PanelHandle'
import { commitActiveField } from '../lib/commit'
import { OnView } from '../lib/onView'
import { focusHandleOf, PC_PANELS, panelId, setPanelHidden, toggleAllPanels, type DayPanel } from '../store/dayPanels'

/** The shortcut of all the panels at once – in the handles' hints. */
export const PANELS_KEYS = 'Ctrl+\\ – wszystkie panele'

export const TOP_HIDE = 'Schowaj górę okna'
export const TOP_SHOW = 'Pokaż górę okna'
export const MENU_HIDE = 'Schowaj menu boczne'
export const MENU_SHOW = 'Pokaż menu boczne'

/**
 * The top of the window: on „Dziś” (`handle`) its handle in the middle of its bottom edge. The frame stays on every screen – the top is not
 * mounted again by a change of the screen – and away too (`away`: hidden and inert, T4691): the bar „Teraz” keeps what it holds (a text being
 * written, an open cost, what is unfolded). Away it is not on view (`OnView`, T4810, T4811): its Esc layers let the key through, its bar says no
 * question as seen.
 */
export function TopFrame({ children, handle, away }: { children: ReactNode; handle: boolean; away: boolean }) {
  return (
    <div className="relative shrink-0" id={panelId('top')} hidden={away} inert={away} data-day-panel="top" data-testid="top-frame">
      <OnView when={!away}>{children}</OnView>
      {handle && <PanelHandle toward="up" onAct={() => setPanelHidden('top', true)} label={TOP_HIDE} keys={PANELS_KEYS} shape="pc" place="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2" testId="top-hide" panel="top" expanded />}
    </div>
  )
}

/** The top away: a strip of 16 px, the handle in its middle (hanging a little over what is below – the strip is thinner than it). */
export function TopAway() {
  return (
    <div className="relative h-4 shrink-0 border-b border-line bg-bg" data-day-panel="top" data-testid="top-away">
      <PanelHandle toward="down" onAct={() => setPanelHidden('top', false)} label={TOP_SHOW} keys={PANELS_KEYS} shape="pc" place="absolute top-0 left-1/2 -translate-x-1/2" testId="top-show" panel="top" expanded={false} controls />
    </div>
  )
}

/**
 * The side menu: on „Dziś” (`handle`) its handle at the middle of its right edge – wholly beside the menu, in a gutter of 22 px (T4695: the menu's
 * own scrollbar stands at its right edge; a press on it never takes the handle). The frame stays on every screen, as `TopFrame`.
 */
export function MenuFrame({ children, handle }: { children: ReactNode; handle: boolean }) {
  return (
    <div className={handle ? 'relative flex shrink-0 pr-[22px]' : 'relative flex shrink-0'} id={panelId('menu')} data-day-panel="menu" data-testid="menu-frame">
      {children}
      {handle && <PanelHandle toward="left" onAct={() => setPanelHidden('menu', true)} label={MENU_HIDE} keys={PANELS_KEYS} shape="pc" place="absolute top-1/2 right-0 -translate-y-1/2" testId="menu-hide" panel="menu" expanded />}
    </div>
  )
}

/** The side menu away: a rail of 16 px, the handle in its middle. */
export function MenuAway() {
  return (
    <div className="relative w-4 shrink-0 border-r border-line bg-panel" data-day-panel="menu" data-testid="menu-away">
      <PanelHandle toward="right" onAct={() => setPanelHidden('menu', false)} label={MENU_SHOW} keys={PANELS_KEYS} shape="pc" place="absolute top-1/2 left-0 -translate-y-1/2" testId="menu-show" panel="menu" expanded={false} />
    </div>
  )
}

/** The panel of the window the focus is in (its own element or the strip in its place), if any. */
function panelOfFocus(): DayPanel | null {
  const el = document.activeElement
  const panel = el instanceof Element ? el.closest('[data-day-panel]')?.getAttribute('data-day-panel') : null
  return PC_PANELS.find((p) => p === panel) ?? null
}

/**
 * Ctrl+\ on the computer's „Dziś” (D883 p. 6): what is on view decides (the panel „Dzień” replaced by a block's panel is not – T4694); the field being
 * edited commits first (`keep`); the focus in a panel that goes or comes goes on to its handle drawn now (T4693). In a field – nothing (T4690: the key
 * is the field's; `useHotkeys`).
 */
export function toggleWindowPanels(): void {
  const onView = PC_PANELS.filter((p) => document.querySelector(`[data-day-panel="${p}"]`) != null)
  const from = panelOfFocus()
  commitActiveField()
  toggleAllPanels(PC_PANELS, onView)
  if (from) focusHandleOf(from)
}
