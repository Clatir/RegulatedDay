/**
 * The phone's list of a day under the month's grid (D864, P-31, T4606): a tap on a cell (a cell is only the number, the colour of the day's type and
 * dots) shows what the day holds – its type and marks, all-day events, the blocks by the hour, what the dots say – and „Otwórz dzień” opens the day.
 * Nothing on a computer (a click there opens the day at once).
 */
import { useDense } from '../../store/density'
import { useTheme } from '../../store/machine'
import type { MonthBlock } from '@shared/engine/calendarViews'
import { logicalClock } from '@shared/format'
import { rangeText, type AllDayEvent } from '@shared/model/allDay'
import { ALL_DAY_COLOR_HEX, categoryStrong } from '@shared/theme'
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
  // D901 (T4966): the phone's „Gęsta” – smaller paddings, „Otwórz dzień” in the heading's row (it was a row of its own under the list), the hours of a row in one line (a block over midnight: „02:00 +1–03:00 +1” took two).
  const dense = useDense()
  const theme = useTheme()
  const open = (
    <button type="button" className={dense ? 'btn shrink-0' : 'btn self-start'} onClick={onOpen} data-testid="day-peek-open">
      Otwórz dzień
    </button>
  )
  return (
    <section className={dense ? 'flex flex-col gap-1.5 rounded-lg border border-line bg-panel px-3 py-1.5' : 'flex flex-col gap-2 rounded-lg border border-line bg-panel px-3 py-2'} data-testid="day-peek" data-date={peek.date}>
      <div className={dense ? 'flex items-center gap-2' : 'flex items-baseline gap-2'}>
        <span className="tabular-nums min-w-0 flex-1 text-[13px] font-medium" data-testid="day-peek-heading">
          {peek.heading}
        </span>
        {dense && open}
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
        // „Gęsta” (T4971): one grid for the list – the hours' column is as wide as the widest row's hours, so the names of all rows stand under one another.
        <ul className={dense ? 'grid grid-cols-[auto_minmax(0,1fr)] gap-y-1' : 'flex flex-col gap-1'}>
          {peek.rows.map((r) => (
            <li key={r.key} className={dense ? 'col-span-2 grid grid-cols-subgrid items-baseline gap-2 border-l-4 pl-1.5 text-[12.5px]' : 'grid grid-cols-[84px_minmax(0,1fr)] items-baseline gap-2 border-l-4 pl-1.5 text-[12.5px]'} style={{ borderLeftColor: categoryStrong(r.color, theme) }} data-testid="day-peek-row">
              {/* 1.49.0: the hours of a block over midnight wrap in the „Zwykła” (84 px) – between the clocks; `.num` is nowrap. */}
              <span className="tabular-nums text-muted">{r.when}</span>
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
      {!dense && open}
    </section>
  )
}
