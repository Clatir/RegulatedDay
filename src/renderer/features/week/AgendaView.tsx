/**
 * „Agenda” (D418): the days from today as a list, one day after another – the all-day events on top, then the blocks by the
 * hour (its hour, its name, its length, its category); a day with nothing is one line. A click on a day opens it (`openDay`, as in
 * „Tydzień”), a click on a block opens the block in its day (`openPick`, as the result of Ctrl K does – D418). Ctrl or Shift on a block selects it
 * instead (N18, D596: `group` – the selection of `useWeekGroup`, ringed, the menu of the right button). The right button on a day's heading (the phone – a finger held on it)
 * opens the menu of the day (D1118, `useDayMenu`). A block that shares time with
 * others says „równolegle z „…”” (D1026, `parallelNote`).
 */
import type { AgendaDay } from '@shared/engine/calendarViews'
import { logicalClock } from '@shared/format'
import { rangeText } from '@shared/model/allDay'
import { settingsOn } from '@shared/model/settings'
import { ALL_DAY_COLOR_HEX, categoryStrong } from '@shared/theme'
import { useCompact } from '../../components/compact'
import { useDense } from '../../store/density'
import { useTheme } from '../../store/machine'
import { menuBind } from '../../components/ContextMenu'
import { cx } from '../../components/ui'
import { usePressGesture, type PressGesture } from '../../lib/usePressGesture'
import { useData } from '../../store/data'
import { openDay, openPick } from '../../store/ui'
import { useDayMenu } from '../calendar/useDayMenu'
import { blockColor, type Names } from '../plan/blockView'
import { parallelNote } from './agendaParallel'
import { blockStateText } from './weekText'
import { AGENDA_EMPTY, agendaHeading, agendaRow } from './weekViews'
import type { WeekGroup } from './weekSelect'

/** `agenda` – the days as `agendaOf` makes them, with what the calendar filter lets through (D419, D425: `AgendaBody` of the page). */
export function AgendaView({ agenda, hiddenByDate, today, group }: { agenda: readonly AgendaDay[]; hiddenByDate: Readonly<Record<string, number>>; today: string; group: WeekGroup }) {
  const { rd, routines, requests } = useData()
  const namesOf = (date: string): Names => ({ rd, settings: settingsOn(rd.settings, date), routines, requests })
  // D1118: the menu of a day on its heading – the one of the columns' headings (its lines stand in the same place, „week”).
  const dayMenu = useDayMenu('week', { testId: 'week-day-menu' })
  const press = usePressGesture(useCompact())
  return (
    <div ref={press.area} className="flex flex-col gap-2" data-testid="agenda">
      {agenda.map((d) => (
        <AgendaDayCard key={d.date} day={d} hidden={hiddenByDate[d.date] ?? 0} today={today} names={namesOf(d.date)} group={group} press={press} onContext={(at) => dayMenu.open([d.date], at)} />
      ))}
      {dayMenu.node}
    </div>
  )
}

/** `hidden` – what the unchecked calendars hid of the day (blocks and events): a day with nothing left says so, not „nic” (D419). */
/** „02:00 +1” as its clock and the mark of the next day. */
const clockOf = (min: number): { time: string; next: string } => {
  const [time = '', next = ''] = logicalClock(min).split(' ')
  return { time, next }
}

function AgendaDayCard({ day, hidden, today, names, group, press, onContext }: { day: AgendaDay; hidden: number; today: string; names: Names; group: WeekGroup; press: PressGesture; onContext: (at: { x: number; y: number }) => void }) {
  // A day that cannot be read now has no blocks to show – its all-day events (not part of any day's count) still are (as in the month).
  const unknown = day.read === 'unknown'
  const theme = useTheme()
  // The phone (D874, T4604): the name has the whole width of the row, the category under it – a column of 150 px took the name's room.
  const compact = useCompact()
  // D901 (T4964): the phone's „Gęsta” – the day's card and its rows closer; the time column wide enough for „02:00 +1” in one line (it wrapped into two and made the row taller).
  const dense = useDense()
  const empty = day.allDay.length === 0 && day.blocks.length === 0
  // D1026: the row of a block that shares time with others names the other one – by the name the row itself shows (T5620).
  const rows = day.blocks.map((b) => agendaRow(b, names))
  // A block that never ran (`missed`) took no time: it neither gets a note nor makes one for the others (T5622).
  const parallel = parallelNote(day.blocks.flatMap((b, i) => (b.state === 'missed' ? [] : [{ id: b.id, name: rows[i]!.name, startMin: b.startMin, endMin: b.startMin + b.durationMin }])))
  return (
    <section className={cx('rounded-lg border', dense ? 'px-2.5 py-1.5' : 'px-3 py-2', day.date === today ? 'border-lamp bg-lamp-soft' : 'border-line bg-panel')} data-testid={`agenda-day-${day.date}`} data-when={day.when}>
      <button type="button" className={cx('num text-left text-[13px] font-medium hover:underline', day.date === today && 'text-lamp')} onClick={() => openDay(day.date)} {...menuBind(onContext)} onPointerDown={(e) => void press.start(e, { el: e.currentTarget, axes: 'y', onHold: () => false, onMenu: onContext })} title="Otwórz plan dnia (prawy przycisk – menu dnia: typ, pobudka, szablon, kopia)" data-testid={`agenda-heading-${day.date}`}>
        {agendaHeading(day.date, today)}
      </button>
      {empty && !unknown ? (
        hidden > 0 ? (
          <p className="mt-1 text-[12.5px] text-muted" data-testid={`agenda-hidden-${day.date}`}>
            ukryte: {hidden}
          </p>
        ) : (
          <div className="mt-1 flex items-center gap-2">
            <p className="text-[12.5px] text-muted" data-testid={`agenda-empty-${day.date}`}>
              {AGENDA_EMPTY}
            </p>
            {/* The empty day's own action (D6): its plan with a new block begun there (as Ctrl+N of the day). */}
            <button
              type="button"
              className="btn h-[22px] px-2 text-[12px]"
              onClick={() => openPick({ page: 'today', day: day.date === today ? null : day.date }, { kind: 'command', id: 'newBlock', date: day.date })}
              data-testid={`agenda-add-${day.date}`}
            >
              + Blok
            </button>
          </div>
        )
      ) : (
        <ul className="mt-1 flex flex-col gap-0.5">
          {day.allDay.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-[12.5px]" data-testid={`agenda-allday-${e.id}`}>
              <span className="inline-block h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: categoryStrong(ALL_DAY_COLOR_HEX[e.color], theme) }} aria-hidden="true" />
              <span className="min-w-0 truncate text-fg">{e.title}</span>
              <span className="num shrink-0 text-muted">{rangeText(e)}</span>
            </li>
          ))}
          {unknown && (
            <li className="text-[12.5px] text-muted" data-testid={`agenda-unknown-${day.date}`}>
              nie da się teraz odczytać
            </li>
          )}
          {day.blocks.map((b, i) => {
            const row = rows[i]!
            const together = parallel.get(b.id)
            // A block named after its category would say it twice.
            const category = (row.name.startsWith('+ ') ? row.name.slice(2) : row.name) === row.category ? '' : row.category
            const marked = group.isMarked(day.date, b.id)
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={(e) => {
                    // D596: Ctrl and Shift select the block – it stays closed; a plain click opens it in its day.
                    if (e.ctrlKey || e.shiftKey) return group.mark(day.date, b.id, e)
                    openPick({ page: 'today', day: day.date === today ? null : day.date }, { kind: 'block', id: b.id, date: day.date })
                  }}
                  // The right button and the menu key: the menu of the selection (this block is put into it first).
                  {...menuBind((at) => group.context(day.date, b.id, at))}
                  className={cx(
                    'grid w-full items-center gap-2 rounded-md border-l-4 px-1.5 py-0.5 text-left text-[12.5px] hover:bg-hover',
                    compact ? (dense ? 'grid-cols-[64px_minmax(0,1fr)_auto] gap-y-0' : 'grid-cols-[48px_minmax(0,1fr)_auto]') : 'grid-cols-[48px_minmax(0,1fr)_auto_minmax(0,150px)]',
                    marked && 'ring-2 ring-lamp'
                  )}
                  style={{ borderLeftColor: categoryStrong(blockColor(b.categoryId, names), theme) }}
                  data-testid={`agenda-block-${day.date}-${b.id}`}
                  data-state={b.state}
                  data-marked={marked ? 'true' : undefined}
                >
                  {/* The clock is a whole (`.num`), the day's „+1” after it may wrap (the 48 px column of the „Zwykła”, 1.49.0): `.num` on the whole cell would keep them in one line. */}
                  <span className="tabular-nums text-fg">
                    <span className="num">{clockOf(b.startMin).time}</span>
                    {clockOf(b.startMin).next ? ` ${clockOf(b.startMin).next}` : ''}
                  </span>
                  <span className={cx('min-w-0 text-fg', compact ? 'break-words' : 'truncate')} data-testid="agenda-name" title={together && !compact ? `${row.name} ${together}` : undefined}>
                    {row.name}
                    {b.state !== 'planned' && <span className="ml-1 text-muted">{`· ${blockStateText(b.state, b.outsidePlan)}`}</span>}
                    {/* The computer: in the name's cell, cut with it (T5621). */}
                    {together && !compact && (
                      <span className="ml-1 text-muted" data-testid={`agenda-parallel-${day.date}-${b.id}`}>
                        {` ${together}`}
                      </span>
                    )}
                  </span>
                  <span className="num text-muted">{row.length}</span>
                  {compact ? (
                    category && (
                      <span className="col-span-2 col-start-2 min-w-0 break-words text-[11.5px] text-muted" data-testid="agenda-category">
                        {category}
                      </span>
                    )
                  ) : (
                    <span className="min-w-0 truncate text-muted" data-testid="agenda-category">
                      {category}
                    </span>
                  )}
                  {/* The phone: its own line under the name (columns 2–3), as the category – the row only gets taller (T5621). */}
                  {together && compact && (
                    <span className="col-span-2 col-start-2 min-w-0 break-words text-[11.5px] text-muted" data-testid={`agenda-parallel-${day.date}-${b.id}`}>
                      {` ${together}`}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
