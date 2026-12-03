/**
 * The phone's bars of the touch of a block (TEL6, D813): „Kopiuj” at the top of the screen while a block is grabbed (the phone's Ctrl of D513 –
 * pressed with another finger; the drop is then a copy) and the bar of the selection at the bottom while the screen selects by taps (the pick
 * mode, over the menu at the bottom as the toolbar of a selection on an iPhone): what is selected, „Działania” (the menu of the right button for
 * the selection) and „Gotowe”. Only inside the phone's window; a computer has neither.
 */
import { useState, type ReactNode } from 'react'
import { groupCount } from '@shared/groupText'
import { createPortal } from 'react-dom'
import { useCompact } from './compact'
import { cx } from './ui'

/** What the bar of the selection says without a summary of the blocks (one selected, or none). */
export const pickedText = (n: number): string => (n === 0 ? PICK_HINT : `Zaznaczone: ${groupCount(n, 'block')}`)
/** The bar of the selection with nothing selected. */
export const PICK_HINT = 'Dotknij bloków, by je zaznaczyć'

/**
 * „Kopiuj” of a grab: a switch at the top, pressed by its press (a second finger's tap may bring no click – iOS), never a part of the block's drag.
 * `on` – the drop copies.
 */
export function CopyToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center pt-[max(0.5rem,env(safe-area-inset-top))]" data-testid="grab-bar">
      <button
        type="button"
        aria-pressed={on}
        className={cx('pointer-events-auto rounded-full border px-4 text-[15px] shadow-lg [touch-action:none]', on ? 'border-lamp bg-lamp text-bg' : 'border-line-strong bg-panel text-fg')}
        style={{ minHeight: 44 }}
        onPointerDown={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onChange(!on)
        }}
        // The keyboard's click (no pointer) – the press did not come.
        onClick={(e) => {
          e.stopPropagation()
          if (e.detail === 0) onChange(!on)
        }}
        data-testid="grab-copy"
      >
        {on ? '+ Kopiuj' : 'Kopiuj'}
      </button>
    </div>,
    document.body
  )
}

/** The pick mode of a screen (TEL6): on for its `scope` only – another day or week ends it (back on the day it was started in, it stays off). */
export function usePickMode(scope: string): { picking: boolean; start: () => void; stop: () => void } {
  const compact = useCompact()
  const [on, setOn] = useState<string | null>(null)
  // The scope changed: the mode is over (set in the render – no frame of the mode on the other scope).
  if (on != null && on !== scope) setOn(null)
  return { picking: compact && on === scope, start: () => setOn(scope), stop: () => setOn(null) }
}

/**
 * The bar of the selection at the bottom of the screen: `summary` (the screen's „Zaznaczone: 3 · 2 h · energia …”, or the count), „Działania”
 * (`onActions` – the menu for the selection; off with none selected) and „Gotowe” (`onDone` – the mode ends, the selection with it).
 */
export function PickBar({ count, summary, onActions, onDone, testId = 'pick-bar' }: { count: number; summary: string | null; onActions: () => void; onDone: () => void; testId?: string }): ReactNode {
  return createPortal(
    <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-line-strong bg-panel px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-2xl" role="toolbar" aria-label="Zaznaczanie" data-testid={testId}>
      <span className="min-w-0 flex-1 text-[13px] text-fg" data-testid={`${testId}-text`}>
        {summary ?? pickedText(count)}
      </span>
      <button type="button" className="btn" disabled={count === 0} onClick={onActions} data-testid={`${testId}-actions`}>
        Działania
      </button>
      <button type="button" className="btn btn-accent" onClick={onDone} data-testid={`${testId}-done`}>
        Gotowe
      </button>
    </div>,
    document.body
  )
}
