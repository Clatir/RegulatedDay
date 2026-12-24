/**
 * „Tydzień” (D356, E10 Horyzont): the month's goals at the top, then seven columns Monday to Sunday on one axis of hours –
 * above each its type, the boundary (kept, not kept, in progress, free, no data) and the regeneration against the minimum;
 * the blocks as planned, on days gone by as it was (`DayGrid`). A click on the heading of a day or on a block opens its plan, as
 * in the calendar (D295); a click on an empty place of a column (or a drag over it) opens the small window of a new block
 * there (D366); a block that may be moved is dragged to another hour or day (D417). The arrows move by a week; the goals shown
 * are the month of the week (`goalsMonthOfWeek`); „Skopiuj tydzień do…” copies the week shown to the same days of other weeks (N16, `WeekCopyFlow`).
 *
 * The heading of the page switches the view (SNT1, T936; remembered by this computer): „Tydzień”, „3 dni” (D417 – yesterday,
 * today and tomorrow in a larger scale, the arrows move by a day) and „Agenda” (D418 – seven days from today as a list).
 * Each view starts with the chips of the calendars (D419: `CalendarChips`, „ukryte: N” of the days it shows) and draws the blocks and
 * all-day events of the checked calendars only (`useVisibleDays` for the days' blocks, `useVisibleAllDayIn` for the events and their
 * count – it also keeps the event Ctrl K opened, `revealedId`, D427).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { agendaOf } from '@shared/engine/calendarViews'
import { eventsOn } from '@shared/model/allDay'
import { settingsOn } from '@shared/model/settings'
import { threeDays, agendaDates } from '@shared/engine/week'
import { weekStart } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { useCompact } from '../../components/compact'
import { useDense } from '../../store/density'
import { useOnView } from '../../lib/onView'
import { useData } from '../../store/data'
import { useFeature } from '../../store/features'
import { useDaysView, useWeekView } from '../../store/horizon'
import { useDeleteSelected } from '../../lib/deleteKey'
import { usePeriodKeys } from '../../lib/periodKeys'
import { setMemory, takeFoundPick, useUi } from '../../store/ui'
import { pendingCard } from '../allday/allDayView'
import { AllDayLines } from '../allday/AllDayLines'
import { CalendarChips } from '../calendars/CalendarChips'
import { useVisibleAllDayIn, useVisibleDays } from '../calendars/visibleViews'
import { SEG_GROUP, segButton } from './segStyle'
import { AgendaView } from './AgendaView'
import { DayGrid } from './DayGrid'
import { EnergyStripLegend, type LegendSlots } from './EnergyStrip'
import { hasEnergy } from '../plan/energyDraw'
import type { Names } from '../plan/blockView'
import { GoalsPanel } from './GoalsPanel'
import { THREE_DAYS_PPM, THREE_DAYS_PPM_DENSE, goalsMonthOfWeek } from './weekLayout'
import { weekTitle } from './weekText'
import { inAgenda, useWeekGroup } from './weekSelect'
import { WeekPushLine } from './WeekPushLine'
import { GroupLine } from '../../components/GroupLine'
import { cx } from '../../components/ui'
import { WeekCasesPanel } from './WeekCasesPanel'
import { WeekCopyButton } from './WeekCopyFlow'
import { casesOpen, lastWeekMode, rememberCasesOpen, rememberWeekMode, shiftDay, threeDaysTitle, WEEK_MODES, type WeekMode } from './weekViews'
import { agendaTitle, AGENDA_STEP } from './weekPeriod'
import { RegenHereDayHint } from '../today/RegenHere'
import type { ReserveCause } from '@shared/engine/reserveCause'

export function WeekPage() {
  const today = useData((s) => s.view?.today ?? '')
  // The phone (TEL5, T4253): „3 dni” first, the list and the seven columns (a swipe to the side) one tap away; no panel „Sprawy” (it is in the menu, and a drag from it is no touch).
  const compact = useCompact()
  // D901 (T4960, T4961): the phone's „Gęsta” – smaller paddings and gaps, the hint and the legend's „?” in one row.
  const dense = useDense()
  // Where the legend's „?” stands in the dense hint row (the legend itself is drawn inside the body: it knows whether a column has energy).
  const [legendToggle, setLegendToggle] = useState<HTMLElement | null>(null)
  const [legendBody, setLegendBody] = useState<HTMLElement | null>(null)
  const legendSlots = useMemo<LegendSlots>(() => ({ toggle: legendToggle, body: legendBody }), [legendToggle, legendBody])
  const [mode, setMode] = useState<WeekMode>(() => lastWeekMode(compact))
  // The periods are the session's (D2, UX8: `useUi.memory` – coming back from a day of „Dziś” finds them where they were); null – the current one.
  const memory = useUi((s) => s.memory)
  const thisWeek = weekStart(today)
  const week = memory.week ?? thisWeek
  const setWeek = (w: string) => setMemory({ week: w === thisWeek ? null : w })
  // The middle day of „3 dni”: today until the arrows move it.
  const anchor = memory.anchor
  const setAnchor = (d: string | null) => setMemory({ anchor: d === today ? null : d })
  const middle = anchor ?? today
  // The first day of „Agenda” (D6): today until the arrows move it; never before today – it is the list of what is to come.
  const agendaFrom = memory.agenda && memory.agenda > today ? memory.agenda : today
  const setAgenda = (d: string) => setMemory({ agenda: d <= today ? null : d })
  // Ctrl K on an all-day event (D405, as the other results): the week of its first day, set once; its card the strip of that
  // week opens (`card`, until it has). One that is gone says so (`takeFoundPick`). The ask is forgotten as soon as it cannot be
  // met – the event gone before the week was counted, or another week shown (the arrows): the card never opens later by itself.
  // The card is the strip of the week's: the page shows „Tydzień” for it, whatever view it was in.
  const pick = useUi((s) => s.pick)
  const events = useData((s) => s.allDay)
  const [card, setCard] = useState<string | null>(null)
  useEffect(() => {
    const p = takeFoundPick((x) => x.kind === 'allDay', (x) => events.some((e) => e.id === x.id), 'Tego wydarzenia już nie ma.')
    const e = p ? events.find((x) => x.id === p.id) : undefined
    if (!e) return
    setMode('week')
    setMemory({ week: weekStart(e.startDate) === thisWeek ? null : weekStart(e.startDate) })
    setCard(e.id)
  }, [pick, events])
  const waiting = mode === 'week' ? pendingCard(card, week, events) : null
  useEffect(() => {
    if (card != null && waiting == null) setCard(null)
  }, [card, waiting])
  // D563 (P6): the view whose axis the page has put at its hour – once per opening of the page and per change of the view.
  const opened = useRef<string | null>(null)
  // The small window of a new block is open in the grid (Ctrl+N or a click): the keys of the period wait (they would take the week from under it).
  const [picking, setPicking] = useState(false)
  // PgUp / PgDn / Home (D6, P8): the period of the view shown, as its arrows and its „today”.
  usePeriodKeys(
    {
    prev: () => (mode === 'week' ? setWeek(addDays(week, -7)) : mode === '3days' ? setAnchor(shiftDay(middle, -1)) : setAgenda(shiftDay(agendaFrom, -AGENDA_STEP))),
    next: () => (mode === 'week' ? setWeek(addDays(week, 7)) : mode === '3days' ? setAnchor(shiftDay(middle, 1)) : setAgenda(shiftDay(agendaFrom, AGENDA_STEP))),
    today: () => (mode === 'week' ? setWeek(thisWeek) : mode === '3days' ? setAnchor(null) : setAgenda(today))
    },
    !picking
  )
  // UX19 (P27): the panel „Sprawy” beside the columns – folded until opened, remembered by this computer; the list „Agenda” has no columns to drop on.
  const [cases, setCases] = useState(casesOpen)
  const toggleCases = () => {
    rememberCasesOpen(!cases)
    setCases(!cases)
  }
  const columns = mode !== 'agenda'
  const casesHere = columns && !compact
  const choose = (m: WeekMode) => {
    setMode(m)
    rememberWeekMode(m)
  }
  return (
    <div className={cx('flex flex-col', dense ? 'gap-2 px-3 pt-2.5 pb-3' : compact ? 'gap-3 p-3' : 'gap-3 p-4')} data-testid="week" data-mode={mode}>
      <div className="flex flex-wrap items-center gap-2">
        <div className={cx(SEG_GROUP, compact ? 'w-full [&>button]:flex-1' : 'mr-2')} role="group" aria-label="Widok" data-testid="week-modes">
          {WEEK_MODES.map((m) => (
            <button key={m.id} type="button" className={cx('btn', segButton(mode === m.id))} aria-pressed={mode === m.id} onClick={() => choose(m.id)} data-testid={`week-mode-${m.id}`}>
              {m.label}
            </button>
          ))}
        </div>
        {mode === 'week' && (
          <>
            <button type="button" className="btn" onClick={() => setWeek(addDays(week, -7))} aria-label="Poprzedni tydzień" data-testid="week-prev">
              ‹
            </button>
            <span className="num min-w-[150px] text-center text-[14px] font-medium" data-testid="week-title" data-week={week}>
              {weekTitle(week)}
            </span>
            <button type="button" className="btn" onClick={() => setWeek(addDays(week, 7))} aria-label="Następny tydzień" data-testid="week-next">
              ›
            </button>
            <button type="button" className="btn" disabled={week === thisWeek} onClick={() => setWeek(thisWeek)} data-testid="week-today">
              Ten tydzień
            </button>
            {/* N16 (D634): the week shown copied to the same days of other weeks. */}
            <WeekCopyButton week={week} today={today} />
          </>
        )}
        {mode === '3days' && (
          <>
            <button type="button" className="btn" onClick={() => setAnchor(shiftDay(middle, -1))} aria-label="Poprzedni dzień" data-testid="three-prev">
              ‹
            </button>
            <span className="num min-w-[190px] text-center text-[14px] font-medium" data-testid="three-title" data-middle={middle}>
              {threeDaysTitle(threeDays(middle))}
            </span>
            <button type="button" className="btn" onClick={() => setAnchor(shiftDay(middle, 1))} aria-label="Następny dzień" data-testid="three-next">
              ›
            </button>
            <button type="button" className="btn" disabled={middle === today} onClick={() => setAnchor(null)} data-testid="three-today">
              Dziś
            </button>
          </>
        )}
        {mode === 'agenda' && (
          <>
            <button type="button" className="btn" disabled={agendaFrom === today} onClick={() => setAgenda(shiftDay(agendaFrom, -AGENDA_STEP))} aria-label="Poprzednie 7 dni" data-testid="agenda-prev">
              ‹
            </button>
            <span className="num min-w-[190px] text-center text-[14px] font-medium" data-testid="agenda-title" data-from={agendaFrom}>
              {agendaTitle(agendaFrom, today)}
            </span>
            <button type="button" className="btn" onClick={() => setAgenda(shiftDay(agendaFrom, AGENDA_STEP))} aria-label="Następne 7 dni" data-testid="agenda-next">
              ›
            </button>
            <button type="button" className="btn" disabled={agendaFrom === today} onClick={() => setAgenda(today)} data-testid="agenda-today">
              Dziś
            </button>
          </>
        )}
        {casesHere && (
          <button type="button" className="btn ml-auto" aria-expanded={cases} onClick={toggleCases} title="Panel spraw: przeciągnij sprawę na kolumnę dnia" data-testid="week-cases-toggle">
            Sprawy {cases ? '▾' : '▸'}
          </button>
        )}
      </div>
      {/* D10: what the gestures on the grid do (the list of „Agenda” has none). */}
      {mode !== 'agenda' && <WeekHint compact={compact} dense={dense} toggleRef={setLegendToggle} bodyRef={setLegendBody} />}
      <WeekPushLine />
      <GroupLine view="week" />
      <AllDayLines page="week" />
      {/* The columns and the panel „Sprawy” side by side (the panel is not in the grid: its keys and the grid's are apart). */}
      <div className={cx('flex items-start', dense ? 'gap-2' : 'gap-3')}>
        <div className={cx('flex min-w-0 flex-1 flex-col', dense ? 'gap-2' : 'gap-3')}>
          {mode === 'week' && <WeekBody week={week} today={today} openCard={waiting} onCardOpened={() => setCard(null)} opened={opened} onPicking={setPicking} legendSlots={legendSlots} />}
          {mode === '3days' && <ThreeDaysBody middle={middle} opened={opened} onPicking={setPicking} legendSlots={legendSlots} />}
          {mode === 'agenda' && <AgendaBody from={agendaFrom} today={today} opened={opened} />}
        </div>
        {casesHere && cases && <WeekCasesPanel today={today} />}
      </div>
    </div>
  )
}

/**
 * D10: what the gestures on the grid do. On the phone's „Gęsta” (D901, T4961) the hint shares its row with the legend's „?” – `toggleRef` is the place the legend
 * draws it into, `bodyRef` the one under the row for the opened legend (`EnergyStripLegend slots`, T4972); elsewhere the hint is a line of its own.
 */
function WeekHint({ compact, dense, toggleRef, bodyRef }: { compact: boolean; dense: boolean; toggleRef: (el: HTMLElement | null) => void; bodyRef: (el: HTMLElement | null) => void }) {
  const hint = (
    <p className={cx('text-[11.5px] text-muted', dense ? 'min-w-0 flex-1' : '-mt-1')} data-testid="week-hint">
      {compact ? 'Dotknij pustej godziny – nowy blok · dotknij bloku – otwiera dzień' : 'Kliknij pustą godzinę albo przeciągnij po niej – nowy blok · przeciągnij blok – przeniesienie · z Ctrl – kopia · z Shiftem – z resztą dnia · klik w blok – otwiera dzień'}
    </p>
  )
  if (!dense) return hint
  return (
    <div className="flex flex-col gap-2" data-testid="week-hint-block">
      <div className="flex items-center gap-2" data-testid="week-hint-row">
        {hint}
        <span ref={toggleRef} className="shrink-0 empty:hidden" />
      </div>
      <div ref={bodyRef} className="empty:hidden" data-testid="week-legend-slot" />
    </div>
  )
}

/**
 * N3 in N20's hint of a column's tile (T2963): today's proposal „Wstaw regenerację tutaj” – the day counted when the hint opens; a day to come
 * or gone by – nothing (`RegenHereDayHint`).
 */
const regenDayAction = (id: string, cause: ReserveCause, date: string) => <RegenHereDayHint date={date} id={id} cause={cause} />

/** The least a column of a day is on the phone (TEL5, T4253): the seven of „Tydzień” are wider than the screen – they scroll to the side in a scroll of their own, the hours stay at the left. */
export const PHONE_COLUMN_PX = 96
const PHONE_AXIS_PX = 48
/**
 * The scroll of the seven columns has a height of its own (T4267): a box that scrolls to the side is a scroll box in both axes, so the sticky
 * heading of the days (`sticky top-0`) holds only in a box that scrolls down itself – and the axis is set to the hour of „teraz” in it.
 * The screen less the bar, the controls over the columns and the menu at the bottom.
 */
export const PHONE_SCROLL_HEIGHT = 'h-[max(24rem,calc(100dvh-17rem))]'
/** The same on the phone's „Gęsta” (D901, T4962): the bar, the controls and the menu above and under the columns are lower by about 2 rem. */
export const PHONE_SCROLL_HEIGHT_DENSE = 'h-[max(24rem,calc(100dvh-15rem))]'

export function PhoneScroll({ days, children }: { days: number; children: ReactNode }) {
  const compact = useCompact()
  const dense = useDense()
  if (!compact) return <>{children}</>
  return (
    <div className={cx('overflow-auto', dense ? PHONE_SCROLL_HEIGHT_DENSE : PHONE_SCROLL_HEIGHT)} data-hscroll="" data-testid="week-scroll">
      <div style={{ minWidth: PHONE_AXIS_PX + days * (PHONE_COLUMN_PX + 4) }}>{children}</div>
    </div>
  )
}

/**
 * The view to draw: the one read, or – while the next period is still counted – the last one read from the same data folder (an arrow does not
 * blank the page, T2005). Not when the read of the new period failed (it has no view of its own): the page says so rather than going on with the
 * old days under the new title – a new block, a drag or Del there would go to the old dates; nor across a change of the folder.
 */
function useShownWhileCounted<T>(read: { view: T | null; failed: boolean }): T | null {
  const folder = useData((s) => s.view?.folder ?? null)
  const last = useRef<{ folder: string | null; view: T } | null>(null)
  if (read.view) last.current = { folder, view: read.view }
  if (read.view) return read.view
  return !read.failed && last.current?.folder === folder ? last.current.view : null
}

/** „Tydzień”: the month's goals, then the seven columns. */
function WeekBody({ week, today, openCard, onCardOpened, opened, onPicking, legendSlots }: { week: string; today: string; openCard: string | null; onCardOpened: () => void; opened: MutableRefObject<string | null>; onPicking: (open: boolean) => void; legendSlots: LegendSlots }) {
  const read = useWeekView(week)
  // The last week shown stays while the next is counted, as in „3 dni”: an arrow (PgUp / PgDn) does not blank the page – the page would grow short
  // and lose its scroll, the axis would come back at its top instead of the hour it stood at (T2005, UX7.2). The grid is replaced when the week comes.
  const view = useShownWhileCounted(read)
  const failed = read.failed
  const goalsOn = useFeature('goals')
  // What the page draws is the week shown (its goals, chips and card too), not the one an arrow has just asked for.
  const shown = view?.days[0]?.date ?? week
  const seen = useVisibleDays(view?.days)
  const { hiddenInRange } = useVisibleAllDayIn(shown, addDays(shown, 6))
  return (
    <>
      <CalendarChips hiddenCount={seen.hiddenCount + hiddenInRange} />
      {goalsOn && <GoalsPanel month={goalsMonthOfWeek(shown, today)} />}
      {view ? (
        // Keyed by the week: another week is another grid – a window of a new block or a drag never goes with it (D371).
        <>
          {/* Some column shows the strip of energy (D500) – the legend of its shades stands over the columns. */}
          {view.days.some((d) => hasEnergy(d.energy)) && <EnergyStripLegend slots={legendSlots} />}
          <PhoneScroll days={seen.days.length}>
            <DayGrid key={view.days[0]?.date} days={seen.days} from={view.from} to={view.to} openCard={shown === week ? openCard : null} onCardOpened={onCardOpened} opened={opened} onPicking={onPicking} allDays={view.days} reserveAction={regenDayAction} />
          </PhoneScroll>
        </>
      ) : (
        <span className="text-[12.5px] text-muted" data-testid="week-loading">
          {failed ? 'Nie da się teraz policzyć tego tygodnia.' : 'Liczę tydzień…'}
        </span>
      )}
      {view && failed && <span className="text-[12px] text-muted">Odświeżenie tygodnia się nie udało – widać ostatni odczyt.</span>}
    </>
  )
}

/** „3 dni” (D417): the day before, the day, the day after on one axis in a larger scale – the same columns as „Tydzień”. */
function ThreeDaysBody({ middle, opened, onPicking, legendSlots }: { middle: string; opened: MutableRefObject<string | null>; onPicking: (open: boolean) => void; legendSlots: LegendSlots }) {
  // D901 (T4962): „3 dni” on the phone's „Gęsta” draws the axis as „Dziś” does – 48 px an hour, not 72.
  const want = useDense() ? THREE_DAYS_PPM_DENSE : THREE_DAYS_PPM
  // A change of the density (Więcej → Telefon: the window stays mounted, away) is another scale: the axis is put at its hour again – the view is another grid (`key`) and its
  // opening is asked for anew. Only once the window is on view: away it has no size to put the axis by, and the tap that brings it back would end the following (T4973).
  const onView = useOnView()
  const scaled = useRef(want)
  if (onView && scaled.current !== want) {
    scaled.current = want
    opened.current = null
  }
  const ppm = scaled.current
  const read = useDaysView(threeDays(middle))
  // The last days shown stay while the next are counted (an arrow does not blank the page): the grid is replaced when they come.
  const view = useShownWhileCounted(read)
  const failed = read.failed
  const seen = useVisibleDays(view?.days)
  // The days the page shows are the last read's (`view`) – the blocks and the events are counted over the same ones (not over the
  // days an arrow has just asked for, which are not drawn until they are read).
  const shownDates = view ? view.days.map((d) => d.date) : threeDays(middle)
  const { hiddenInRange } = useVisibleAllDayIn(shownDates[0]!, shownDates.at(-1)!)
  return (
    <>
      <CalendarChips hiddenCount={seen.hiddenCount + hiddenInRange} />
      {view ? (
        <>
          {/* Some column shows the strip of energy (D500) – the legend of its shades stands over the columns. */}
          {view.days.some((d) => hasEnergy(d.energy)) && <EnergyStripLegend slots={legendSlots} />}
          <DayGrid key={`${view.days[0]?.date}|${ppm}`} days={seen.days} from={view.from} to={view.to} ppm={ppm} mode="3days" openCard={null} onCardOpened={() => undefined} opened={opened} onPicking={onPicking} allDays={view.days} reserveAction={regenDayAction} />
        </>
      ) : (
        <span className="text-[12.5px] text-muted" data-testid="three-loading">
          {failed ? 'Nie da się teraz policzyć tych dni.' : 'Liczę dni…'}
        </span>
      )}
      {view && failed && <span className="text-[12px] text-muted">Odświeżenie dni się nie udało – widać ostatni odczyt.</span>}
    </>
  )
}

/** „Agenda” (D418): the seven days from today – a list, no curves of energy to count (T954). */
function AgendaBody({ from, today, opened }: { from: string; today: string; opened: MutableRefObject<string | null> }) {
  // The list has no axis: coming back to „Tydzień” or „3 dni” from it is an opening of that view again (D563, P6).
  useEffect(() => {
    opened.current = null
  }, [opened])
  const dates = agendaDates(from)
  const { view, failed } = useDaysView(dates, { energy: false })
  const allDay = useData((s) => s.allDay)
  const events = useVisibleAllDayIn(dates[0]!, dates.at(-1)!)
  // The list as it is drawn (the blocks taken off a day are not on it), then the blocks of the unchecked calendars out of it.
  const listed = useMemo(() => (view ? agendaOf(view.days, events.shown) : null), [view, events.shown])
  const seen = useVisibleDays(listed)
  // What each day hides (its blocks and its events): a day with nothing left says so instead of „nic” (D419).
  const hiddenByDate = useMemo(() => {
    const out: Record<string, number> = {}
    for (const [i, d] of (listed ?? []).entries()) out[d.date] = (seen.hiddenByDay[i] ?? 0) + eventsOn(allDay, d.date).length - eventsOn(events.shown, d.date).length
    return out
  }, [listed, seen.hiddenByDay, allDay, events.shown])
  // N18, D596: the blocks of the list are selected as those of the columns (Ctrl+click, Shift+click, Ctrl+A, Esc, the menu of the right button, Del) – the energy
  // is not counted here (T954). The selection is of these seven days: another period starts without it.
  const horizon = view?.days
  const listedDays = useMemo(() => {
    const byDay = new Map((horizon ?? []).map((d) => [d.date, new Map(d.blocks.map((b) => [b.id, b]))]))
    const made = new Map((horizon ?? []).map((d) => [d.date, d.templateId]))
    return seen.days.map((d) => ({ date: d.date, templateId: made.get(d.date) ?? null, blocks: d.blocks.flatMap((a) => byDay.get(d.date)?.get(a.id) ?? []) }))
  }, [seen.days, horizon])
  const { rd, routines, requests } = useData()
  const namesOf = useCallback((date: string): Names => ({ rd, settings: settingsOn(rd.settings, date), routines, requests }), [rd, routines, requests])
  const group = useWeekGroup({ days: listedDays, scope: `agenda|${dates[0]}`, today, energy: false, namesOf, when: inAgenda, costsKnown: false })
  useDeleteSelected(group.removeTarget)
  return (
    <>
      <CalendarChips hiddenCount={seen.hiddenCount + events.hiddenInRange} />
      {view ? (
        <>
          {group.summary && (
            <div className="text-[12px] text-muted" data-testid="agenda-selection">
              {group.summary}
            </div>
          )}
          <AgendaView agenda={seen.days} hiddenByDate={hiddenByDate} today={today} group={group} />
          {group.overlay}
        </>
      ) : (
        <span className="text-[12.5px] text-muted" data-testid="agenda-loading">
          {failed ? 'Nie da się teraz policzyć tych dni.' : 'Liczę dni…'}
        </span>
      )}
      {view && failed && <span className="text-[12px] text-muted">Odświeżenie dni się nie udało – widać ostatni odczyt.</span>}
    </>
  )
}
