/**
 * The computer's panels of „Dziś” put away (D883, TELN4): the top of the window (the name and the bar „Teraz”) and the side menu – each with its
 * handle (a square of 22 px on its edge) while shown, a strip of 16 px with the handle in the middle while away. Ctrl+\ (`useHotkeys`) – all of the
 * computer's panels at once, the panel „Dzień” too (`today/DayRail.tsx`). Only on „Dziś”: other screens draw the top and the menu as before. The
 * desktop bar (D229) is another window – untouched.
 */
import type { ReactNode } from 'react'
import { PanelHandle } from '../components/PanelHandle'
import { setPanelHidden } from '../store/dayPanels'

/** The shortcut of all the panels at once – in the handles' hints. */
export const PANELS_KEYS = 'Ctrl+\\ – wszystkie panele'

export const TOP_HIDE = 'Schowaj górę okna'
export const TOP_SHOW = 'Pokaż górę okna'
export const MENU_HIDE = 'Schowaj menu boczne'
export const MENU_SHOW = 'Pokaż menu boczne'

/**
 * The top of the window: on „Dziś” (`handle`) its handle in the middle of its bottom edge. The frame stays on every screen – the top is not
 * mounted again by a change of the screen.
 */
export function TopFrame({ children, handle }: { children: ReactNode; handle: boolean }) {
  return (
    <div className="relative shrink-0" data-testid="top-frame">
      {children}
      {handle && <PanelHandle toward="up" onAct={() => setPanelHidden('top', true)} label={TOP_HIDE} keys={PANELS_KEYS} shape="pc" place="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2" testId="top-hide" />}
    </div>
  )
}

/** The top away: a strip of 16 px, the handle in its middle (hanging a little over what is below – the strip is thinner than it). */
export function TopAway() {
  return (
    <div className="relative h-4 shrink-0 border-b border-line bg-bg" data-testid="top-away">
      <PanelHandle toward="down" onAct={() => setPanelHidden('top', false)} label={TOP_SHOW} keys={PANELS_KEYS} shape="pc" place="absolute top-0 left-1/2 -translate-x-1/2" testId="top-show" />
    </div>
  )
}

/** The side menu: on „Dziś” (`handle`) its handle in the middle of its right edge (the frame stays on every screen, as `TopFrame`). */
export function MenuFrame({ children, handle }: { children: ReactNode; handle: boolean }) {
  return (
    <div className="relative flex shrink-0" data-testid="menu-frame">
      {children}
      {handle && <PanelHandle toward="left" onAct={() => setPanelHidden('menu', true)} label={MENU_HIDE} keys={PANELS_KEYS} shape="pc" place="absolute top-1/2 right-0 translate-x-1/2 -translate-y-1/2" testId="menu-hide" />}
    </div>
  )
}

/** The side menu away: a rail of 16 px, the handle in its middle. */
export function MenuAway() {
  return (
    <div className="relative w-4 shrink-0 border-r border-line bg-panel" data-testid="menu-away">
      <PanelHandle toward="right" onAct={() => setPanelHidden('menu', false)} label={MENU_SHOW} keys={PANELS_KEYS} shape="pc" place="absolute top-1/2 left-0 -translate-y-1/2" testId="menu-show" />
    </div>
  )
}
