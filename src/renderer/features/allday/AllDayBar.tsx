/**
 * The strip of all-day events (D405) over the axis of „Dziś” (one column) and under the headings of „Tydzień” (seven): always
 * there, one line high while empty. Every event is a bar over the columns of its days – the first three rows, the rest „+N
 * więcej” in their column (a click unfolds them all, the next folds them); ‹ / › where it goes on beyond the days shown. Under
 * the bars there is always one free row (T747) – „+N więcej” stands in it, the rest of it is a place to click. A click
 * on an empty place opens the card of a new event on that day, in „Tydzień” a drag over several days – on that range; a click on a
 * bar – the card of that event. The gesture is the strip's own (a horizontal one, over the cells below): it never starts the
 * gestures of the axis, which stands in another element. The events never touch the plan (D405). A bar dragged with Ctrl held when
 * it is let go (D513) is copied – as many days later or earlier as the columns it was taken over (in „Dziś” the same day), the cursor
 * with „+” and the band of the copy while Ctrl is held; without Ctrl a drag of a bar changes nothing (an event has no move by drag).
 * D958 (the phone's „Dziś”): a day with no event has no strip at all (its empty row was 28 px of the axis' place); the new event is added from the day's „⋯”
 * (`askAllDay` – the strip appears with the card of a new event and goes again when it closes with nothing saved); with one event the strip is as ever.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { copiedAllDay } from '@shared/engine/copy'
import { allDayDraft, type AllDayEvent } from '@shared/model/allDay'
import { newId } from '@shared/model/ids'
import { addDays } from '@shared/time/zone'
import { ALL_DAY_COLOR_HEX, blockFill, categoryStrong } from '@shared/theme'
import { weekStart } from '@shared/time/day'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'
import { useData } from '../../store/data'
import { removeAllDay, saveAllDay } from '../../store/allDay'
import { useAllDayAsk } from '../../store/allDayAsk'
import { type AllDayLinePage } from '../../store/allDayLine'
import { showAllDayChange } from './allDayUndo'
import { undoToast } from '../../store/ui'
import { copiedText } from '../plan/blockCopy'
import { dragStarted } from '../plan/gridCreate'
import { useMachine, useTheme } from '../../store/machine'
import { calendarName, calendarOfEvent, filterAllDay } from '@shared/model/calendars'
import { useCalendarFilter, useVisibleAllDay } from '../calendars/calendarFilter'
import { columnAt, popoverPlace } from '../week/weekLayout'
import { ALL_DAY_CARD_WIDTH, AllDayCard } from './AllDayCard'
import { barTitle } from './allDayText'
import { allDayLayout, dragDates } from './allDayView'
import { FreeTodayDialog } from './FreeTodayDialog'
import type { FreeDaysResult } from './freeDays'

/** A bar's height and the gap between rows (px). */
const ROW_PX = 20
const ROW_GAP_PX = 2

interface Open {
  seq: number
  event: AllDayEvent
  base: AllDayEvent | null
  place: { left: number; top: number }
  /** Opened by Ctrl K (D427): its bar stays in the strip while the card is open, though its calendar is unchecked. */
  revealed?: boolean
}

export function AllDayBar({
  dates,
  page,
  today,
  axisPx,
  endPx = 0,
  gapClass = '',
  openId = null,
  onOpened
}: {
  dates: readonly string[]
  page: AllDayLinePage
  today: string
  axisPx: number
  endPx?: number
  gapClass?: string
  /** The event whose card to open once (Ctrl K, D405) – by the strip of the week of its first day; `onOpened` says it was. */
  openId?: string | null
  onOpened?: () => void
}) {
  const events = useData((s) => s.allDay)
  const compact = useCompact()
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  const wrap = useRef<HTMLDivElement>(null)
  const asks = useRef(0)
  const [expanded, setExpanded] = useState(false)
  const [card, setCard] = useState<Open | null>(null)
  const [held, setHeld] = useState<{ from: number; to: number } | null>(null)
  const [typeToday, setTypeToday] = useState(false)
  // D513: a bar held with Ctrl – where its copy would go (the columns, clipped to the strip; `from`–`to` – the copy's own days).
  const [copyBand, setCopyBand] = useState<{ left: number; right: number; from: string; to: string } | null>(null)
  // The click that ends a copy's drag opens no card.
  const muted = useRef(false)
  const unlisten = useRef<(() => void) | null>(null)
  useEffect(() => () => unlisten.current?.(), [])
  // The bars of the unchecked calendars are not drawn (D425) – but the event Ctrl K found is, while its card is open (D427): the
  // card is set and the filter told (`revealed`, which the views count by) in the same event – `put`, the one way a card opens or
  // closes – so no frame draws the bar without it. A card of an event whose calendar is unchecked meanwhile closes (D428, its bar is
  // gone), unless Ctrl K opened it.
  const rd = useData((s) => s.rd)
  const hiddenCalendars = useCalendarFilter((s) => s.hidden)
  const reveal = useCalendarFilter((s) => s.reveal)
  const told = useRef(false)
  const current = useRef<number | null>(null)
  const put = (c: Open | null) => {
    current.current = c?.seq ?? null
    setCard(c)
    told.current = !!c?.revealed
    reveal(c?.revealed ? c.event.id : null)
  }
  useEffect(() => () => (told.current ? reveal(null) : undefined), [reveal])
  const { shown, revealedId } = useVisibleAllDay(events)
  const layout = allDayLayout(shown, dates, expanded)
  useEffect(() => {
    if (!card || card.revealed) return
    const now = events.find((e) => e.id === card.event.id)
    if (now && filterAllDay([now], hiddenCalendars, rd).hiddenCount > 0) put(null)
  }, [card, events, hiddenCalendars, rd])
  // D958: the phone's „Dziś” without an event (and no card, no question) has no strip; the day's „⋯” asks for the card of a new one (`askAllDay`) – the strip stands
  // for the commit it takes to place the card, the card keeps it standing while it is open.
  const ask = useAllDayAsk((s) => s.ask)
  const seen = useRef(useAllDayAsk.getState().ask?.seq ?? 0)
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    if (!ask || ask.seq === seen.current) return
    seen.current = ask.seq
    if (page === 'today' && ask.date === dates[0]) setAdding(true)
  }, [ask, page, dates])
  const away = compact && page === 'today' && layout.lanes.bars.length === 0 && !card && !typeToday && !adding
  const columns = `${axisPx}px repeat(${dates.length}, minmax(0, 1fr))${endPx ? ` ${endPx}px` : ''}`
  const col = (i: number) => i + 2

  const cellRect = (i: number): DOMRect | null => wrap.current?.querySelector(`[data-allday-cell="${i}"]`)?.getBoundingClientRect() ?? null
  /** Where the card stands: beside `left`–`right` (screen x), under the strip. */
  const placeAt = (left: number, right: number): { left: number; top: number } => {
    const w = wrap.current?.getBoundingClientRect()
    if (!w) return { left: 0, top: 0 }
    return popoverPlace({ gridWidth: w.width, colLeft: left - w.left, colRight: right - w.left, top: w.height + 4, width: ALL_DAY_CARD_WIDTH })
  }
  const openNew = (from: number, to: number, left: number, right: number) => {
    const { startDate, endDate } = dragDates(dates, from, to)
    put({ seq: ++asks.current, event: allDayDraft(newId(), startDate, endDate), base: null, place: placeAt(left, right) })
  }
  // A click on the bar Ctrl K showed opens its card as before – still shown in spite of its calendar (D427).
  const openEdit = (event: AllDayEvent, left: number, right: number) => put({ seq: ++asks.current, event, base: event, place: placeAt(left, right), ...(event.id === revealedId ? { revealed: true } : {}) })

  // Ctrl K (D405): the card of the event the page asked for – once, by the strip of the week of its first day.
  useEffect(() => {
    if (!openId || page !== 'week') return
    const e = events.find((x) => x.id === openId)
    if (!e || dates[0] !== weekStart(e.startDate)) return
    onOpened?.()
    const col0 = Math.max(0, dates.indexOf(e.startDate))
    const r = cellRect(col0)
    put({ seq: ++asks.current, event: e, base: e, place: placeAt(r?.left ?? 0, r?.right ?? 0), revealed: true })
  }, [openId, events, dates, page])

  /** The drag over several columns („Tydzień” only): from the column it began in to the one under the pointer. */
  const down = (e: PointerEvent<HTMLButtonElement>, from: number) => {
    if (e.button !== 0 || dates.length < 2) return
    const rects: Array<{ left: number; right: number }> = []
    for (let i = 0; i < dates.length; i++) {
      const r = cellRect(i)
      if (!r) return
      rects.push({ left: r.left, right: r.right })
    }
    const id = e.pointerId
    let to = from
    const end = () => {
      unlisten.current?.()
      unlisten.current = null
      setHeld(null)
    }
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return
      // No button held: the release was never heard (outside the window).
      if (ev.buttons === 0) return end()
      to = columnAt(ev.clientX, rects, from)
      setHeld((h) => (to === from ? null : h && h.from === from && h.to === to ? h : { from, to }))
    }
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return
      end()
      // The same column: a click, which the cell handles itself.
      if (to !== from) openNew(from, to, rects[Math.min(from, to)]!.left, rects[Math.max(from, to)]!.right)
    }
    unlisten.current?.()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
    unlisten.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
    }
  }

  /**
   * D513: a bar pressed – with Ctrl held when it is let go after a drag (past the threshold of a click), a copy of its event shifted
   * by the columns the pointer went over (`copiedAllDay`, saved as a new event; „Cofnij” in the toast removes it). Without Ctrl –
   * nothing: the click (if any) opens its card as before.
   */
  const grabBar = (e: PointerEvent<HTMLButtonElement>, ev: AllDayEvent, fromCol: number, toCol: number) => {
    if (e.button !== 0) return
    const rects: Array<{ left: number; right: number }> = []
    for (let i = 0; i < dates.length; i++) {
      const r = cellRect(i)
      if (!r) return
      rects.push({ left: r.left, right: r.right })
    }
    const id = e.pointerId
    const x0 = e.clientX
    const y0 = e.clientY
    const at = columnAt(x0, rects, fromCol)
    let moved = false
    let shift = 0
    const show = (ctrl: boolean) => {
      if (!ctrl || !moved) return setCopyBand(null)
      const a = Math.max(0, Math.min(dates.length - 1, fromCol + shift))
      const b = Math.max(0, Math.min(dates.length - 1, toCol + shift))
      setCopyBand({ left: a, right: b, from: addDays(ev.startDate, shift), to: addDays(ev.endDate, shift) })
    }
    const end = () => {
      unlisten.current?.()
      unlisten.current = null
      setCopyBand(null)
    }
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== id) return
      if (m.buttons === 0) return end()
      if (!moved && !dragStarted(m.clientX - x0, m.clientY - y0, 'xy')) return
      moved = true
      shift = columnAt(m.clientX, rects, at) - at
      show(m.ctrlKey)
    }
    const key = (k: KeyboardEvent) => {
      if (k.key === 'Control') show(k.ctrlKey)
    }
    const up = (u: globalThis.PointerEvent) => {
      if (u.pointerId !== id) return
      end()
      if (!moved || !u.ctrlKey) return
      muted.current = true
      setTimeout(() => (muted.current = false), 0)
      void copyEvent(ev, shift)
    }
    unlisten.current?.()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    unlisten.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }
  /** D513: the event copied `shift` days on (a new event; „Cofnij” in the toast removes it). */
  const copyEvent = async (ev: AllDayEvent, shift: number) => {
    const saved = await saveAllDay(copiedAllDay(ev, newId(), addDays(ev.startDate, shift)), null)
    if (saved) undoToast(copiedText(saved.title), () => removeAllDay(saved.id), { redo: true })
  }

  const band = held ?? (card && !card.base ? { from: Math.max(0, dates.indexOf(card.event.startDate)), to: Math.max(0, dates.indexOf(card.event.endDate)) } : null)
  useLayoutEffect(() => {
    if (!adding) return
    setAdding(false)
    const r = cellRect(0)
    const x = r ? (r.left + r.right) / 2 : 0
    openNew(0, 0, x, x)
  }, [adding])
  const onFree = (r: FreeDaysResult) => {
    if (r.change) showAllDayChange(page, { kind: 'free', change: r.change })
    // Today, the day made: its change of type is the one during the day, with its own proposals (D406).
    if (r.duringDay) setTypeToday(true)
  }

  if (away) return null
  return (
    <div ref={wrap} className={cx('relative select-none', copyBand && '[&_*]:cursor-copy!')} data-testid={`allday-${page}`} data-rows={layout.rows}>
      <div className={cx('grid', gapClass)} style={{ gridTemplateColumns: columns, gridTemplateRows: `repeat(${layout.rows}, ${ROW_PX}px)`, rowGap: ROW_GAP_PX }}>
        <span className="truncate pr-1.5 text-right text-[10px] leading-[20px] text-muted" style={{ gridColumn: 1, gridRow: 1 }} title="Wydarzenia całodniowe i wielodniowe">
          całodn.
        </span>
        {dates.map((d, i) => (
          <button
            key={d}
            type="button"
            data-allday-cell={i}
            data-testid={`allday-cell-${d}`}
            aria-label="Dodaj wydarzenie całodniowe"
            title="Kliknij, żeby dodać wydarzenie całodniowe"
            className="rounded-sm border-x border-line hover:bg-hover"
            style={{ gridColumn: col(i), gridRow: `1 / ${layout.rows + 1}` }}
            onPointerDown={(e) => down(e, i)}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect()
              // A click from the keyboard has no place: the cell's middle.
              const x = e.detail === 0 ? (r.left + r.right) / 2 : e.clientX
              openNew(i, i, x, x)
            }}
          />
        ))}
        {band && (
          <div
            className="pointer-events-none z-[1] rounded-sm border border-lamp bg-lamp/20"
            style={{ gridColumn: `${col(Math.min(band.from, band.to))} / ${col(Math.max(band.from, band.to)) + 1}`, gridRow: `1 / ${layout.rows + 1}` }}
            data-testid="allday-range"
            data-from={dates[Math.min(band.from, band.to)]}
            data-to={dates[Math.max(band.from, band.to)]}
          />
        )}
        {copyBand && (
          <div
            className="pointer-events-none z-[3] rounded-sm border border-dashed border-lamp bg-lamp/20"
            style={{ gridColumn: `${col(copyBand.left)} / ${col(copyBand.right) + 1}`, gridRow: `1 / ${layout.rows + 1}` }}
            data-testid="allday-copy"
            data-from={copyBand.from}
            data-to={copyBand.to}
          />
        )}
        {layout.lanes.bars.map((b) => {
          const hex = ALL_DAY_COLOR_HEX[b.event.color]
          // D427: where a bar shown in spite of its unchecked calendar comes from.
          const from = b.event.id === revealedId ? `z ukrytego kalendarza ${calendarName(rd, calendarOfEvent(rd, b.event))}` : null
          return (
            <button
              key={b.event.id}
              type="button"
              title={from ? `${barTitle(b.event)} · ${from}` : barTitle(b.event)}
              data-testid={`allday-bar-${b.event.id}`}
              data-hidden-calendar={from ?? undefined}
              data-lane={b.lane}
              data-from={dates[b.fromCol]}
              data-to={dates[b.toCol]}
              onPointerDown={(e) => grabBar(e, b.event, b.fromCol, b.toCol)}
              onClick={(e) => {
                if (muted.current) return
                const r = e.currentTarget.getBoundingClientRect()
                const x = e.detail === 0 ? (r.left + r.right) / 2 : e.clientX
                openEdit(b.event, x, x)
              }}
              className="relative z-[2] flex min-w-0 items-center gap-1 overflow-hidden rounded-[3px] border-l-[3px] px-1 text-left text-[11px] leading-[16px]"
              style={{ gridColumn: `${col(b.fromCol)} / ${col(b.toCol) + 1}`, gridRow: b.lane + 1, background: blockFill(hex, theme, brightness), borderLeftColor: categoryStrong(hex, theme) }}
            >
              {b.cutLeft && (
                <span className="shrink-0 text-muted" aria-hidden="true">
                  ‹
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-fg">{b.event.title}</span>
              {from && (
                <span className="shrink-0 truncate text-muted" data-testid="allday-hidden-calendar">
                  {from}
                </span>
              )}
              {b.cutRight && (
                <span className="shrink-0 text-muted" aria-hidden="true">
                  ›
                </span>
              )}
            </button>
          )
        })}
        {layout.moreRow != null &&
          layout.more.map((n, i) =>
            n > 0 ? (
              <button
                key={dates[i]}
                type="button"
                className="relative z-[2] max-w-full truncate rounded-sm px-1 text-left text-[11px] leading-[16px] text-muted hover:bg-hover hover:text-fg"
                // Only as wide as its words: the rest of the free row stays a place to click (T747).
                style={{ gridColumn: col(i), gridRow: layout.moreRow!, justifySelf: 'start' }}
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
                data-testid={`allday-more-${dates[i]}`}
              >
                {expanded ? 'Zwiń' : `+${n} więcej`}
              </button>
            ) : null
          )}
      </div>
      {card && (
        <AllDayCard
          key={card.seq}
          event={card.event}
          base={card.base}
          today={today}
          place={card.place}
          brightness={brightness}
          // Only its own card: a late `onClose` of one that was replaced (a save that ends after the next card opened) leaves the new one.
          onClose={() => current.current === card.seq && put(null)}
          onRemoved={(title, raw) => showAllDayChange(page, { kind: 'removed', title, raw })}
          onFree={onFree}
        />
      )}
      {typeToday && <FreeTodayDialog today={today} onClose={() => setTypeToday(false)} />}
    </div>
  )
}
