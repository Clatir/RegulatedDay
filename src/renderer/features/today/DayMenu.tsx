/**
 * The „⋯” of the day's bar (A3): a menu of the application (`ContextMenu`) under the button – Esc and a press elsewhere close it, the
 * keys work (the first entry has the focus, ↑ ↓, Enter), the focus goes back to „⋯”. Moving the mouse away does not close it. The phone (D898):
 * borderless, 32×32 – a button of the day's row.
 */
import { useState } from 'react'
import { useCompact } from '../../components/compact'
import { ContextMenu, type MenuEntry } from '../../components/ContextMenu'
import { useUndoStack } from '../../lib/undoStack'
import { undoLast } from '../../store/undo'
import { PHONE_ROW_BUTTON } from './PhoneDayRow'

const OPENER = '[data-day-menu-opener]'
/** The menu's least width (`ContextMenu` min-w): it opens with its right edge under the button's. */
const MENU_WIDTH = 220

/** The phone's first entry (D862, T4600): the stack's newest change taken back – what Ctrl+Z does at a computer (the dymek is gone after 20 s). */
export const UNDO_LAST_LABEL = 'Cofnij ostatnią zmianę'
/** D1007 (UX-TEL-14): the phone's „⋯” of the day is „Menu dnia” – „Więcej” is the bottom menu's place. */
export const DAY_MENU_LABEL = 'Menu dnia'
export const UNDO_LAST_NONE = 'Nie ma nic do cofnięcia'

export function DayMenu({ items }: { items: readonly MenuEntry[] }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const compact = useCompact()
  const has = useUndoStack((s) => s.done.length > 0)
  const all: readonly MenuEntry[] = compact
    ? [{ label: UNDO_LAST_LABEL, onPick: () => void undoLast(), testId: 'day-undo-last', ...(has ? {} : { disabled: UNDO_LAST_NONE }) }, ...items]
    : items
  return (
    <div className="relative">
      <button
        type="button"
        className={compact ? PHONE_ROW_BUTTON : 'btn h-[26px] px-2'}
        aria-label={compact ? DAY_MENU_LABEL : 'Więcej'}
        aria-haspopup="menu"
        aria-expanded={at != null}
        data-day-menu-opener=""
        data-testid="day-menu"
        onClick={(e) => {
          if (at) return setAt(null)
          const r = e.currentTarget.getBoundingClientRect()
          // The focus on the button first: the menu gives it back there (a click does not always focus a button).
          e.currentTarget.focus()
          setAt({ x: r.right - MENU_WIDTH, y: r.bottom + 4 })
        }}
      >
        ⋯
      </button>
      {at && <ContextMenu title="" label={compact ? DAY_MENU_LABEL : 'Więcej'} at={at} items={all} onClose={() => setAt(null)} keep={OPENER} testId="day-menu-list" />}
    </div>
  )
}
