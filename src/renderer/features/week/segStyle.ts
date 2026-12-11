/**
 * The segmented switch of 6a (D1030, the mock-ups' `segc`): one frame of 1 px line and 8 px radius, the buttons inside without their own edges, the chosen one on the accent's
 * soft ground in the window's text (600). The classes override `.btn` (a utility beats the component layer); `aria-pressed` stays the buttons' state.
 */
import { cx } from '../../components/ui'

export const SEG_GROUP = 'inline-flex overflow-hidden rounded-lg border border-line bg-panel'

export const segButton = (active: boolean): string =>
  cx('rounded-none border-0', active ? 'bg-accent-soft font-medium text-fg hover:bg-accent-soft' : 'bg-transparent text-muted hover:bg-hover hover:text-fg')
