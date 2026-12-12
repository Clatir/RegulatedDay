/**
 * A month as a grid (D295): weeks from Monday, every day a cell with its colour and marks; several dates are selected
 * by dragging or with Ctrl (Shift extends from the last one), a plain click on a day opens it (when the host wants that).
 * A host that keeps its selection with `useSelection` (D527, the calendar) gives it as `selection`: the clicks, the drag and the right button
 * go through its model (anchor, the part kept before a Shift range, Ctrl+A, Shift+arrows, Esc are the hook's); the others (the wizard, the
 * copy of a day) keep `selected` / `onSelect`.
 * A host may give the day's all-day events (D405): the first one with its colour's dot and „+N” for the rest, read only – or the
 * detail of the day (D418, D422: up to three miniature bars, „+N” for all the rest, the dot of the load and, left of it, the dot of the
 * energy – N21), which takes their place.
 * The bar of a block can be picked (N18, D597): Ctrl or Shift on it selects the block and never reaches the cell (the day is not selected), the right
 * button on a bar of a selected block opens the menu of the selection – on any other bar the cell's own menu opens; a plain click on a bar opens the day.
 */
import { useRef, useState, type ReactNode } from 'react'
import { WEEKDAY_SHORT } from '@shared/format'
import type { AllDayEvent } from '@shared/model/allDay'
import { ALL_DAY_COLOR_HEX, blockEdgeDim, categoryStrong, hexToRgb, THEME_TOKENS, type Theme } from '@shared/theme'
import { addDays, weekday } from '@shared/time/zone'
import { menuBind, menuPoint } from '../../components/ContextMenu'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'
import { usePressGesture } from '../../lib/usePressGesture'
import { useTheme } from '../../store/machine'
import type { SelectionApi } from '../../lib/useSelection'
import { monthLabel } from '../allday/allDayText'
import type { MonthCellView } from './monthCellView'

export const MONTH_NAMES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień']
/** The dot of the load in three shades of one colour (D418): the more of the budget, the fuller its fill; its edge is always whole. */
const LOAD_FILL = { low: 0.3, mid: 0.65, high: 1 } as const
/** The load's colour – the accent of the mode – at `alpha`. */
const loadFill = (theme: Theme, alpha: number): string => {
  const { r, g, b } = hexToRgb(THEME_TOKENS[theme].accent)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const t = (y * 12 + (m - 1) + n)
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}

/** The dates of the month's grid: from the Monday of its first week to the Sunday of its last. */
export function gridDates(month: string): string[] {
  const first = `${month}-01`
  let d = addDays(first, -(weekday(first) - 1))
  const out: string[] = []
  while (out.length < 42) {
    out.push(d)
    d = addDays(d, 1)
    if (out.length >= 28 && out.length % 7 === 0 && !d.startsWith(month)) break
  }
  return out
}

/** What the bars of the blocks of a cell ask of the screen that selects them (N18, `useWeekGroup` – the keys are `blockKey(date, id)`). */
export interface BarPicking {
  isMarked: (date: string, id: string) => boolean
  /** Ctrl or Shift on a bar. */
  mark: (date: string, id: string, e: { ctrlKey: boolean; shiftKey: boolean }) => void
  /** The right button on a bar of a marked block: where the menu of the selection opens. */
  context: (date: string, id: string, at: { x: number; y: number }) => void
}

/** How the grid keeps its selection: a set the host owns, or the hook's model (then the right button and the menu key ask the host for its menu). */
type Picking =
  | { selected: ReadonlySet<string>; onSelect: (dates: Set<string>) => void; selection?: undefined; onContext?: undefined }
  | {
      selection: SelectionApi
      /** The right button (or Shift+F10, the menu key) on a day: the dates the menu is for (the whole selection, or only that day) and where to open it. */
      onContext?: (dates: readonly string[], at: { x: number; y: number }) => void
      selected?: undefined
      onSelect?: undefined
    }

export function MonthGrid({
  month,
  selected,
  onSelect,
  selection,
  onContext,
  onOpen,
  cell,
  today,
  bars,
  tapSelects = false,
  ...rest
}: Picking & {
  /** The phone's selecting (TEL5, T4255): a plain tap toggles the day in the selection (the hook's model) instead of opening it. */
  tapSelects?: boolean
  month: string
  /** A plain click: open the day (otherwise the click selects it). */
  onOpen?: (date: string) => void
  cell: (date: string) => {
    tone: string | null
    marks: ReactNode
    title?: string
    /** The day's events in their order (`eventsOn`); the wizard gives none. */
    events?: readonly AllDayEvent[]
    /** The bars, „+N” and the load of the day (D418, `monthCellView`); none – the first event's line, as the wizard has it. */
    detail?: MonthCellView
  }
  today: string
  /** The picking of the blocks' bars (the calendar); none – the bars only show. */
  bars?: BarPicking
  'data-testid'?: string
}) {
  const dates = gridDates(month)
  // The phone (TEL5, T4255): a cell is a narrow column – the bars of its blocks are lines of colour without text, the marks one to a line.
  const compact = useCompact()
  const theme = useTheme()
  // TEL6: a finger held on a day and let go – the menu of the right button (a phone has no right button); a tap and a scroll as they were.
  const press = usePressGesture(compact && selection != null && onContext != null)
  const [drag, setDrag] = useState<{ from: string; base: Set<string> } | null>(null)
  const last = useRef<string | null>(null)
  /** A drag of the selection model has entered another day (so it is a range, not a click). */
  const ranged = useRef(false)
  const range = (a: string, b: string) => {
    const [x, y] = a <= b ? [a, b] : [b, a]
    const out: string[] = []
    for (let d = x; d <= y; d = addDays(d, 1)) out.push(d)
    return out
  }
  return (
    <div ref={press.area} className="flex flex-col gap-1.5" data-testid={rest['data-testid'] ?? 'month-grid'} onMouseLeave={() => setDrag(null)} onMouseUp={() => setDrag(null)}>
      {/* D1030: the weekdays over the grid, left-aligned with the day numbers; the grid is one frame of 1 px lines (the cells have the right and the bottom edge, the grid the top and the left). */}
      <div className={cx('grid grid-cols-7 text-[12px] text-muted', compact ? 'px-1' : 'px-1.5')}>
        {WEEKDAY_SHORT.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 border-t border-l border-line">
        {dates.map((d) => {
          const c = cell(d)
          const inMonth = d.startsWith(month)
          const sel = selection ? selection.isSelected(d) : selected.has(d)
          const ev = monthLabel(c.events ?? [])
          return (
            <button
              key={d}
              type="button"
              data-testid={`day-${d}`}
              aria-pressed={sel}
              title={[c.title, ev?.title].filter(Boolean).join('\n') || undefined}
              {...(selection && onContext ? menuBind((at) => onContext(selection.onItemContext(d), at)) : {})}
              onPointerDown={(e) => {
                if (!selection || !onContext) return
                // A day is never grabbed: the hold's release is its menu.
                press.start(e, { el: e.currentTarget, axes: 'y', onHold: () => false, onMenu: (at) => onContext(selection.onItemContext(d), at) })
              }}
              onMouseDown={(e) => {
                if (e.button !== 0) return
                if (selection) {
                  // The model: Ctrl – toggles the day, Shift – the range from the anchor. A plain press only may start a drag: it changes nothing
                  // until the pointer enters another day (a click opens the day and leaves the selection as it is).
                  if (e.shiftKey || e.ctrlKey) return void selection.onItemClick(d, e)
                  ranged.current = false
                  setDrag({ from: d, base: new Set() })
                  return
                }
                if (e.shiftKey && last.current) {
                  onSelect(new Set([...selected, ...range(last.current, d)]))
                  return
                }
                if (e.ctrlKey) {
                  const next = new Set(selected)
                  if (next.has(d)) next.delete(d)
                  else next.add(d)
                  last.current = d
                  onSelect(next)
                  return
                }
                setDrag({ from: d, base: new Set() })
                last.current = d
              }}
              onMouseEnter={() => {
                if (!drag) return
                if (selection) {
                  // The first other day entered starts the range from the day pressed; back on that day the range is only it again.
                  if (drag.from === d) return void (ranged.current && selection.onItemClick(d, { ctrlKey: false, shiftKey: false }))
                  if (!ranged.current) {
                    ranged.current = true
                    selection.onItemClick(drag.from, { ctrlKey: false, shiftKey: false })
                  }
                  return void selection.onItemClick(d, { ctrlKey: false, shiftKey: true })
                }
                if (drag.from === d) return
                onSelect!(new Set([...drag.base, ...range(drag.from, d)]))
              }}
              onMouseUp={(e) => {
                if (!drag || e.ctrlKey || e.shiftKey) return
                // A plain click (no range was dragged): open the day, or select only it.
                if (drag.from === d && !(selection && ranged.current)) {
                  if (tapSelects && selection) selection.onItemClick(d, { ctrlKey: true, shiftKey: false })
                  else if (onOpen) onOpen(d)
                  else if (!selection) onSelect!(new Set([d]))
                }
                setDrag(null)
              }}
              className={cx(
                // The phone's cell has 4 px at the sides (as its dots' 4 px, T4463): `px-1.5` beside `px-1` won – the utility of the larger step comes later in the sheet (P15).
                'relative flex flex-col items-start border-r border-b border-line py-1 text-left',
                compact ? 'px-1' : 'px-1.5',
                c.detail ? (compact ? 'min-h-[56px]' : 'min-h-[84px]') : 'min-h-[58px]',
                compact && 'min-w-0',
                // A day without a tint of its type is on the panel; one outside the month – on the window's ground, its number muted (its text keeps its contrast – A8-05).
                c.tone == null && (inMonth ? 'bg-panel' : 'bg-bg'),
                sel && 'ring-2 ring-inset ring-lamp',
                !inMonth && 'text-muted',
                // P17: the focus of the keyboard stands over the next cells (the grid has no gaps – they covered its right and bottom side) and inside the selection's ring (the accent twice on the same pixels showed nothing); today is marked by its pill only, not by a frame in the colour of the selection.
                'focus-visible:z-10 focus-visible:-outline-offset-4'
              )}
              style={c.tone != null ? { background: c.tone } : undefined}
            >
              <span className={cx('num text-[13px] font-medium', d === today && cx('rounded-full bg-accent text-on-accent', compact ? 'px-0.5' : 'px-1.5'))} data-today-pill={d === today ? '' : undefined}>
                {Number(d.slice(8, 10))}
              </span>
              {c.detail?.load && (
                <span
                  // Phone (compact): 4 px from the edge – the day's two-digit number clears the dots at 375 pt (P-31, T4463); PC as it was.
                  className={cx('absolute top-1.5 inline-block h-[8px] w-[8px] rounded-full ring-1 ring-lamp', compact ? 'right-1' : 'right-1.5')}
                  style={{ background: loadFill(theme, LOAD_FILL[c.detail.load.level]) }}
                  title={c.detail.load.title}
                  aria-label={c.detail.load.title}
                  data-testid={`month-load-${d}`}
                  data-level={c.detail.load.level}
                />
              )}
              {c.detail?.energy && (
                // Left of the load dot's place (6 px from the edge + its 8 px + 6 px; on the phone 4 + 8 + 2, P-31): where it stands whether the load dot is there or not.
                <span
                  className={cx('absolute top-1.5 inline-block h-[8px] w-[8px] rounded-full', compact ? 'right-[14px]' : 'right-[20px]')}
                  style={{ background: c.detail.energy.fill, boxShadow: `0 0 0 1px ${c.detail.energy.edge}` }}
                  title={c.detail.energy.title}
                  aria-label={c.detail.energy.title}
                  data-testid={`month-energy-${d}`}
                  data-state={c.detail.energy.state}
                  data-pool={c.detail.energy.pool}
                  data-assumed={c.detail.energy.assumed ? 'true' : undefined}
                />
              )}
              {c.detail ? (
                // The phone (D864, T4606): the day's blocks and events are dots, as in the iOS Calendar – the list stands under the grid (`DayPeek`).
                <span className={cx('flex w-full min-w-0 gap-px', compact ? 'mt-auto flex-row flex-wrap items-center justify-center gap-[3px] pb-0.5' : 'flex-col')} data-testid={`month-bars-${d}`}>
                  {c.detail.bars.map((b) => {
                    const block = bars ? b.block : undefined
                    const marked = block ? bars!.isMarked(d, block.id) : false
                    return (
                      <span
                        key={b.key}
                        className={cx(compact ? 'block h-[6px] w-[6px] shrink-0 rounded-full text-[9.5px] text-fg' : 'flex min-w-0 items-center gap-[5px] rounded-[3px] text-[11.5px] leading-[1.45] text-fg', marked && 'ring-2 ring-lamp ring-inset')}
                        // The phone's dot is the category's colour whole (the bar's 15 % tint was all but invisible at 6 px); in a day outside the month – its dim edge (A8-05).
                        // The computer's bar (D1030): the dot of the strong colour and the name – no fill, no stripe.
                        style={compact ? { background: inMonth ? b.edge : blockEdgeDim(b.edge, theme), borderLeftColor: b.edge } : undefined}
                        title={b.title}
                        data-testid={`month-bar-${d}`}
                        data-block-id={block?.id}
                        data-marked={marked ? 'true' : undefined}
                        // N18: Ctrl or Shift on the bar of a block selects it – the press goes no further, so the day under it is not selected nor dragged from.
                        onMouseDown={block ? (e) => {
                          if (e.button !== 0 || !(e.ctrlKey || e.shiftKey)) return
                          e.stopPropagation()
                          bars!.mark(d, block.id, e)
                        } : undefined}
                        // The right button on a bar of a selected block: the menu of the selection; any other bar leaves it to the cell (the menu of the day).
                        onContextMenu={block ? (e) => {
                          if (!marked) return
                          e.preventDefault()
                          e.stopPropagation()
                          bars!.context(d, block.id, menuPoint(e.nativeEvent, e.currentTarget))
                        } : undefined}
                      >
                        {compact ? null : (
                          <>
                            <i className="inline-block h-[6px] w-[6px] shrink-0 rounded-full" style={{ background: inMonth ? b.edge : blockEdgeDim(b.edge, theme) }} data-dot="" aria-hidden="true" />
                            <span className="min-w-0 truncate">{b.label}</span>
                          </>
                        )}
                      </span>
                    )
                  })}
                  {c.detail.more > 0 && (
                    // The phone (D893): only „+N” next to the dots – the words of it stand in the list of the day.
                    <span className="num truncate text-[10px] leading-tight text-muted" title={c.detail.moreTitle} data-testid={`month-more-${d}`}>
                      {compact ? `+${c.detail.more}` : c.detail.moreText}
                    </span>
                  )}
                </span>
              ) : (
                ev && (
                  <span className="flex w-full min-w-0 items-center gap-1 text-[10px] leading-tight text-fg" data-testid={`day-events-${d}`}>
                    <span className="inline-block h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: categoryStrong(ALL_DAY_COLOR_HEX[ev.first.color], theme) }} aria-hidden="true" />
                    <span className="min-w-0 truncate">{ev.first.title}</span>
                    {ev.more > 0 && <span className="shrink-0 text-muted">+{ev.more}</span>}
                  </span>
                )
              )}
              {/* The phone: the marks („święto UK”, „+2 sesje”) were cut to „świ…” in a cell – they stand in the list of the day under the grid (D864). */}
              {!compact && <span className="mt-auto flex w-full flex-wrap gap-0.5 text-[10px] leading-tight text-fg">{c.marks}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
