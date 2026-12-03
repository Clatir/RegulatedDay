/**
 * The phone's list of a day under the month's grid (D864, P-31, T4606): a tap on a cell (a cell is only the number, the colour of the day's type and
 * dots) shows what the day holds – its type and marks, all-day events, the blocks by the hour, what the dots say – and „Otwórz dzień” opens the day.
 * Nothing on a computer (a click there opens the day at once).
 */
import { useEffect, useRef } from 'react'
import type { MonthBlock } from '@shared/engine/calendarViews'
import { logicalClock } from '@shared/format'
import { rangeText, type AllDayEvent } from '@shared/model/allDay'
import { ALL_DAY_COLOR_HEX } from '@shared/theme'
import { blockColor, blockName, type Names } from '../plan/blockView'
import { agendaHeading } from '../week/weekViews'
import { blockStateText } from '../week/weekText'
import type { MonthCellView } from './monthCellView'

export interface PeekRow {
  key: string
  /** Its hours or „cały dzień”. */
  when: string
  name: string
  color: string
  /** The state of a block that is not planned any more („zrobiony”, …); empty otherwise. */
  state: string
}

export interface PeekView {
  date: string
  heading: string
  typeName: string
  marks: readonly string[]
  rows: readonly PeekRow[]
  /** What the cell's dots say (load, energy). */
  notes: readonly string[]
}

/** The day as the list under the grid has it: the all-day events first, then the blocks by their hour (`blocks` come so from the month's view). */
export function peekOf(o: { date: string; today: string; typeName: string; marks: readonly string[]; events: readonly AllDayEvent[]; blocks: readonly MonthBlock[]; names: Names; cell: MonthCellView | undefined }): PeekView {
  const rows: PeekRow[] = [
    ...o.events.map((e): PeekRow => ({ key: `allday-${e.id}`, when: rangeText(e), name: e.title, color: ALL_DAY_COLOR_HEX[e.color], state: '' })),
    ...o.blocks.map(
      (b): PeekRow => ({
        key: `block-${b.id}`,
        when: `${logicalClock(b.startMin)}–${logicalClock(b.endMin)}`,
        // `note` names nothing – the month does not carry it (T1015).
        name: blockName({ ...b.named, note: '' }, o.names),
        color: blockColor(b.categoryId, o.names),
        state: b.state === 'planned' ? '' : blockStateText(b.state, b.outsidePlan)
      })
    )
  ]
  return { date: o.date, heading: agendaHeading(o.date, o.today), typeName: o.typeName, marks: o.marks, rows, notes: [o.cell?.load?.title, o.cell?.energy?.title].filter((x): x is string => !!x) }
}

export function DayPeek({ peek, onOpen, onClose }: { peek: PeekView; onOpen: () => void; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null)
  // A tap on another day: the list comes into view when the grid filled the screen (it stands under the grid).
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'nearest' })
  }, [peek.date])
  return (
    <section ref={ref} className="flex flex-col gap-2 rounded border border-line bg-panel px-3 py-2" data-testid="day-peek" data-date={peek.date}>
      <div className="flex items-baseline gap-2">
        <span className="num min-w-0 flex-1 text-[13px] font-medium" data-testid="day-peek-heading">
          {peek.heading}
        </span>
        <button type="button" className="btn" onClick={onClose} aria-label="Zamknij listę dnia" data-testid="day-peek-close">
          ×
        </button>
      </div>
      <p className="text-[12px] text-muted" data-testid="day-peek-type">
        {[peek.typeName, ...peek.marks].join(' · ')}
      </p>
      {peek.rows.length === 0 ? (
        <p className="text-[12.5px] text-muted" data-testid="day-peek-empty">
          nic
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {peek.rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-2 border-l-[3px] pl-1.5 text-[12.5px]" style={{ borderLeftColor: r.color }} data-testid="day-peek-row">
              <span className="num text-muted">{r.when}</span>
              <span className="min-w-0 break-words text-fg">
                {r.name}
                {r.state && <span className="ml-1 text-muted">{`· ${r.state}`}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {peek.notes.map((n) => (
        <p key={n} className="text-[11.5px] text-muted" data-testid="day-peek-note">
          {n}
        </p>
      ))}
      <button type="button" className="btn self-start" onClick={onOpen} data-testid="day-peek-open">
        Otwórz dzień
      </button>
    </section>
  )
}
