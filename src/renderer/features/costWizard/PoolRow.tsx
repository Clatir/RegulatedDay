/**
 * One row of a pool's list (D727, D728, T3483, T3484): the name with its typical block, the axis with the slider, the number, the word and the
 * state. A click on the axis sets the number, the dot is dragged (the pointer is captured), ← → move it by 1, ↑ ↓ go to the next event. A hand-set
 * event with no answer shows a dashed circle where it stands and asks „Zostaw” or „Ustal od nowa” (a click or a key on it is „Ustal od nowa”).
 */
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { wordOf, type WizardDraft, type WizardItem } from '@shared/engine/costWizard'
import { costNumber } from '@shared/model/blockCosts'
import type { Pool } from '@shared/model/categories'
import { cx } from '../../components/ui'
import { poolColor } from '../plan/energyDraw'
import { nudged, posOf, valueAt } from './axis'
import { hintMark, hintTitle, keyAction, leavesRow, lengthText, patternTicks, POOL_FULL_NAME, rowName, rowView, startOf, type FeltShown, type RowView } from './wizardView'
import { useTheme } from '../../store/machine'

const pct = (n: number): string => `${n * 100}%`

export function PoolRow({
  it,
  items,
  draft,
  pool,
  parentName,
  parentShown,
  tail,
  hint,
  active,
  onFocus,
  onValue,
  onClear,
  onLeave,
  onChoice,
  onMove,
  view: given,
  felt,
  target,
  plain
}: {
  it: WizardItem
  items: readonly WizardItem[]
  draft: WizardDraft
  pool: Pool
  parentName: string | null
  parentShown: boolean
  /** Added to the state text – the first row with no number says where to click. */
  tail: string
  /** The place of the last run (the engine's `hintValue`) – a mark on the axis (T3531). */
  hint: number | null
  /** The row that takes Tab (the others are reached by ↑ ↓). */
  active: boolean
  onFocus: () => void
  onValue: (it: WizardItem, value: number) => void
  onClear: (it: WizardItem) => void
  /** The focus left the row (not for something in it). */
  onLeave: (key: string) => void
  onChoice: (it: WizardItem, choice: 'keep' | 'redo') => void
  onMove: (key: string, delta: 1 | -1) => void
  /** „Pokaż na skali” (D734): the row as the window shows it (always the number it has now) – instead of the configurator's `rowView` of the draft. */
  view?: RowView
  /** D734 p. 2, D735 p. 4: what the event actually cost by the check-ins – a small triangle under the axis; `value` null – too little data (an ⓘ by the name, with the words). */
  felt?: FeltShown | null
  /** The event the window was opened for – its name stands out. */
  target?: boolean
  /** No answers „Zostaw” / „Ustal od nowa” (the window has no hand-set events to ask about); the dashed circle shows where the number was. */
  plain?: boolean
}) {
  const theme = useTheme()
  const view = given ?? rowView(items, draft, it, pool)
  const scale = draft.scale
  const axis = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  // The number while the dot is dragged – shown at once, written when the pointer is let go.
  const [drag, setDrag] = useState<number | null>(null)
  const kept = view.kind === 'kept'
  const shown = drag ?? view.value
  const color = shown != null && shown < 0 ? poolColor('senses', theme) : poolColor(pool, theme)
  const at = (e: PointerEvent<HTMLElement>): number => {
    const r = axis.current!.getBoundingClientRect()
    return valueAt((e.clientX - r.left) / r.width, scale, r.width)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (kept || e.button !== 0) return
    dragging.current = true
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // A pointer that cannot be captured (no such pointer): the click still sets the number.
    }
    e.currentTarget.focus()
    setDrag(at(e))
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) setDrag(at(e))
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    dragging.current = false
    setDrag(null)
    onValue(it, at(e))
  }
  const cancel = () => {
    dragging.current = false
    setDrag(null)
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const a = keyAction(e.key, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey })
    if (!a) return
    e.preventDefault()
    if (a.type === 'move') onMove(it.key, a.delta)
    else if (a.type === 'clear') onClear(it)
    else if (!kept) onValue(it, nudged(startOf(view, it, pool), a.delta))
  }
  // The patterns of the pool as ticks (the row's own is the diamond): one number per item, a „Zostaw” one where it stands now.
  const patterns = patternTicks(items, draft, pool, it.key)
  const set = shown != null
  const text = drag != null ? wordOf(scale, drag) : `${view.text}${tail}`
  const hand = it.origin === 'manual'
  const mark = kept ? null : hintMark(hint, shown)
  const choice = draft.choices[it.key]
  // The button that was pressed goes away with the answer ("Zostaw" is no more offered): the focus is on the axis of the row first – ↑ ↓ go on from it.
  const answer = (c: 'keep' | 'redo') => {
    axis.current?.focus()
    onChoice(it, c)
  }
  return (
    <div
      className={cx('group grid grid-cols-[230px_minmax(300px,1fr)_56px_minmax(170px,240px)] items-center gap-x-4 border-b border-panel px-2 focus-within:bg-panel', kept && 'text-muted')}
      data-testid="cost-row"
      data-key={it.key}
      data-state={view.kind}
      onBlur={(e) => leavesRow(e.currentTarget.contains(e.relatedTarget as Node | null), e.relatedTarget != null, document.hasFocus()) && onLeave(it.key)}
    >
      <span className={cx('min-w-0 truncate py-1.5', (view.pattern || target) && 'font-medium', it.parentKey && 'pl-2')} title={it.name} data-target={target ? 'true' : undefined}>
        {view.pattern && <span style={{ color: poolColor(pool, theme) }}>◆ </span>}
        {rowName(it, parentName, parentShown)} <span className="text-muted">· {lengthText(it)}</span>
        {felt && felt.value == null && (
          <span className="ml-1 cursor-help text-muted" title={felt.title} aria-label={felt.title} data-testid="felt-few">
            ⓘ
          </span>
        )}
      </span>
      <div
        ref={axis}
        className={cx('relative h-8 touch-none select-none outline-none', kept ? 'cursor-default' : 'cursor-pointer')}
        role="slider"
        tabIndex={active ? 0 : -1}
        aria-label={`${it.name}: koszt (${POOL_FULL_NAME[pool].toLowerCase()})`}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={shown ?? undefined}
        aria-valuetext={shown != null ? `${costNumber(shown)} · ${wordOf(scale, shown)}` : 'nieustawione'}
        aria-disabled={kept}
        data-testid={`axis-${it.key}`}
        data-axis={it.key}
        onFocus={onFocus}
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
      >
        {set ? (
          <>
            <div className="absolute left-0 top-[15px] h-0.5 w-1/2 bg-sea/30" />
            <div className="absolute left-1/2 top-[15px] h-0.5 w-1/2 bg-lamp/30" />
            <div className="absolute left-1/2 top-2.5 h-3 w-px bg-muted" />
          </>
        ) : (
          <>
            <div className="absolute left-0 top-[15px] h-0.5 w-full bg-line" />
            <div className="absolute left-1/2 top-2.5 h-3 w-px bg-line-strong" />
          </>
        )}
        {!kept &&
          patterns.map((p) => (
            <div key={p.slot} className="absolute top-3 h-2 w-px" style={{ left: pct(posOf(p.value, scale)), background: p.value < 0 ? poolColor('senses', theme) : poolColor(pool, theme) }} data-testid="axis-tick" />
          ))}
        {mark != null && (
          <button
            type="button"
            tabIndex={-1}
            className="absolute top-0 flex -translate-x-1/2 cursor-pointer flex-col items-center text-muted hover:text-fg"
            style={{ left: pct(posOf(mark, scale)) }}
            title={hintTitle(mark)}
            aria-label={hintTitle(mark)}
            // The mark is its own click: the axis under it does not start a drag.
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              // The mark goes away with the number: the focus is on the axis already, not lost with it.
              axis.current?.focus()
              onValue(it, mark)
            }}
            data-testid="axis-hint"
            data-value={mark}
          >
            <span className="size-1.5 rounded-full border border-current" />
            <span className="h-1.5 w-px bg-current" />
          </button>
        )}
        {view.ghost != null && (!set || hand || plain) && (
          <div className="absolute top-[11px] size-2.5 -translate-x-1/2 rounded-full border border-dashed border-muted" style={{ left: pct(posOf(view.ghost, scale)) }} data-testid="axis-ghost" />
        )}
        {felt && felt.value != null && (
          // A small triangle under the axis (the hint's mark is a circle above it): where the event felt by the check-ins; it only says – the axis under it is clicked as always.
          <div className="absolute top-[24px] flex h-[8px] w-[10px] -translate-x-1/2 cursor-help items-end justify-center text-muted" style={{ left: pct(posOf(felt.value, scale)) }} title={felt.title} data-testid="axis-felt" data-value={felt.value}>
            <span className="h-0 w-0 border-x-[4px] border-b-[6px] border-x-transparent border-b-current" />
          </div>
        )}
        {set && (
          <div
            className={cx('absolute top-[9px] size-3.5 -translate-x-1/2 group-focus-within:ring-4 group-focus-within:ring-fg/20', view.pattern ? 'rotate-45' : 'rounded-full', drag != null && 'ring-4 ring-fg/20')}
            style={{ left: pct(posOf(shown, scale)), background: color }}
            data-testid="axis-dot"
          />
        )}
      </div>
      <span className="text-right font-mono" style={{ color: set ? color : undefined }} data-testid="cost-value">
        {set ? costNumber(shown) : <span className="text-muted">—</span>}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1 text-[12.5px] text-muted">
        <span data-testid="cost-state">{text}</span>
        {hand && !plain && choice !== 'keep' && (
          <button type="button" className="rounded-md border border-line px-1.5 text-[11px] hover:bg-hover hover:text-fg" onClick={() => answer('keep')} data-testid="cost-keep">
            Zostaw
          </button>
        )}
        {(hand || choice === 'keep') && !plain && choice !== 'redo' && (
          <button type="button" className="rounded-md border border-line px-1.5 text-[11px] hover:bg-hover hover:text-fg" onClick={() => answer('redo')} data-testid="cost-redo">
            Ustal od nowa
          </button>
        )}
      </span>
    </div>
  )
}
