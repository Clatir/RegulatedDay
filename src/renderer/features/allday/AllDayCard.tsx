/**
 * The card of an all-day event (D405, D406): a small window beside the strip – the title, the days from and to, one of six
 * colours, the calendar (D425; only with two or more – „Moje” is none), the note (the block's Markdown editor, D388), „To wolne (urlop, wyjazd)”; „Zapisz” · „Anuluj” · „Usuń” (only an
 * event that exists). Esc and „Anuluj” close it and save nothing; a click outside saves what is written when the title is not empty (an event with nothing changed
 * and an empty title just close, D563 P4 – it changes D405; days the wrong way round keep the card open under the problem); a removal asks nothing (its line „Cofnij”
 * is the strip's). After a „Zapisz” that turns „To wolne” on or changes the days of such an event the same window asks once
 * about the type „Wolne” for its days (T733: a mended title asks nothing).
 */
import { useEffect, useRef, useState } from 'react'
import type { RawRecord } from '@shared/api'
import { ALL_DAY_COLORS, ALL_DAY_COLOR_NAMES, ALL_DAY_TITLE_MAX, allDayProblem, type AllDayEvent } from '@shared/model/allDay'
import { DEFAULT_CALENDAR_ID, calendarOfEvent } from '@shared/model/calendars'
import { olderComputers } from '@shared/model/note'
import { ALL_DAY_COLOR_HEX, blockFill, categoryStrong } from '@shared/theme'
import { Choice, DateField } from '../../components/fields'
import { Field, cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { commitActiveField } from '../../lib/commit'
import { useEscapeLayer } from '../../lib/escape'
import { removeTarget, useDeleteSelected } from '../../lib/deleteKey'
import { holdGesture, useOutsidePointer } from '../../lib/outside'
import { allDayGone, removeAllDay, saveAllDay } from '../../store/allDay'
import { useData } from '../../store/data'
import { useTheme } from '../../store/machine'
import { NoteEditor } from '../note/NoteEditor'
import { asksFreeAfter, freeAskText } from './allDayView'
import { askFreeDays, freeAnswerSettled, setFreeDays, type FreeDaysResult } from './freeDays'

export const ALL_DAY_CARD_WIDTH = 320

/** Why the title is not accepted (null: it is), and why the days are not – each under its own field. */
export function cardProblems(e: Pick<AllDayEvent, 'title' | 'startDate' | 'endDate'>): { title: string | null; dates: string | null } {
  return {
    title: e.title.trim() ? null : allDayProblem({ ...e, startDate: '2000-01-01', endDate: '2000-01-01' }),
    dates: allDayProblem({ ...e, title: 'x' })
  }
}

export function AllDayCard({
  event,
  base,
  today,
  place,
  brightness,
  onClose: closeWindow,
  onRemoved,
  onFree
}: {
  /** The event as the card opens it (a new one: a draft with no title). */
  event: AllDayEvent
  /** The event as it is saved (null: a new one – „Usuń” is not there, „Zapisz” creates it). */
  base: AllDayEvent | null
  today: string
  place: { left: number; top: number }
  brightness: number
  onClose: () => void
  /** „Usuń” done: the title and the record as it was – for the line „Cofnij”. */
  onRemoved: (title: string, raw: RawRecord) => void
  /** „Tak” on the question „Wolne” answered (what it wrote, and today's day made, left to the dialog). */
  onFree: (result: FreeDaysResult) => void
}) {
  const theme = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  // The fields live in a ref too: a field left by the click on „Zapisz” has told its value before the click is handled.
  const form = useRef(event)
  const [shown, setShown] = useState(event)
  const set = (patch: Partial<AllDayEvent>) => {
    form.current = { ...form.current, ...patch }
    setShown(form.current)
  }
  // The card gone (another one opened by a click, Esc): a save, „Tak” or „Usuń” that ends later changes nothing here and closes no other card –
  // what they wrote stays written (`onRemoved`, `onFree` say it in the window, they do not need the card).
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  const onClose = () => alive.current && closeWindow()
  const [tried, setTriedNow] = useState(false)
  const setTried = (v: boolean) => alive.current && setTriedNow(v)
  const [ask, setAskNow] = useState<string[] | null>(null)
  const setAsk = (v: string[] | null) => alive.current && setAskNow(v)
  const [busy, runBusy] = useBusy()
  // The click held while a save, „Tak” or „Usuń” runs – one per run: it starts again with the next (the end of the run, not an effect on `busy`:
  // a run that ends in the tick it began would show no change of `busy` at all).
  const heldOnce = useRef(false)
  const run = <T,>(fn: () => Promise<T>) =>
    runBusy(async () => {
      try {
        return await fn()
      } finally {
        heldOnce.current = false
      }
    })
  const computers = useData((s) => s.view?.computers)
  const calendars = useData((s) => s.rd.calendars)
  useEscapeLayer(true, onClose)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  // A click outside (D563 P4): saves what is written when the title is not empty, closes at once with nothing written otherwise
  // (the answer „Nie” on the question „Wolne”). The latest render's function – it reads the fields from the ref, never from a stale one.
  // Heard before what the press starts where it lands (`useOutsidePointer`: the left button only; a dialog over the card with its overlay –
  // Del's question, D462 – and a toast are no „outside”); a press the card does not let go (`holdGesture`) reaches nothing below.
  const awayRef = useRef<(e: PointerEvent) => void>(() => undefined)
  useOutsidePointer(true, ref, (e) => e.button > 0 || awayRef.current(e))
  const problems = cardProblems(shown)

  const save = () =>
    run(async () => {
      commitActiveField()
      const e = { ...form.current, title: form.current.title.trim() }
      const p = cardProblems(e)
      if (p.title || p.dates) {
        setTried(true)
        return
      }
      const saved = await saveAllDay(e, base)
      if (!saved) {
        // Removed meanwhile (the toast said so): nothing left to edit – the card ends as after „Usuń”. Any other refusal leaves it.
        if (base && allDayGone(base.id)) onClose()
        return
      }
      // The question once (D405): when this save turned „To wolne” on or changed the days of such an event – the days from today on
      // that are not „Wolne” and not closed. Of the event as it stands after the save (another computer's fields included).
      const days = asksFreeAfter(base, saved) ? await askFreeDays(saved, today) : []
      if (days.length) setAsk(days)
      else onClose()
    })
  awayRef.current = (press) => {
    // A save, „Tak” or „Usuń” runs (the fields are read-only meanwhile – nothing is written after it took its copy): its first click waits – the
    // card is still needed for the question – and the next closes the card, the run ends in the background (D72: one that hangs never freezes
    // the window). Then the question „Wolne”: the click elsewhere is its „Nie”.
    if (busy) {
      if (heldOnce.current) return onClose()
      heldOnce.current = true
      return holdGesture(press)
    }
    if (ask) return onClose()
    const e = { ...form.current, title: form.current.title.trim() }
    if (!e.title || (base && (Object.keys(e) as Array<keyof AllDayEvent>).every((k) => base[k] === e[k]))) return onClose()
    // Days the wrong way round: the card stays with the message, and the click goes nowhere – another card opened by it would end this one.
    if (cardProblems(e).dates) return (setTried(true), holdGesture(press))
    // A save that asks the question „Wolne” stays in the card until it is answered (the next click elsewhere is its „Nie”); the click that
    // started it goes nowhere for the same reason.
    // The held click is the one this save lets go: the next click while it runs closes the card.
    if (asksFreeAfter(base, e)) return (holdGesture(press), (heldOnce.current = true), void save())
    // Closed at once: the click goes on to what it hit (another event, a day of the strip), the write follows.
    onClose()
    void saveAllDay(e, base)
  }
  const remove = () =>
    run(async () => {
      if (!base) return
      const raw = await removeAllDay(base.id)
      if (!raw) {
        // Gone meanwhile (the toast said so): nothing left to edit here. A removal that did not go through leaves the card.
        if (allDayGone(base.id)) onClose()
        return
      }
      onRemoved(base.title, raw)
      onClose()
    })
  // D462: the card is the selected event (a click on it opened it): Del removes it, as „Usuń” does.
  useDeleteSelected(base ? removeTarget(base.title, () => remove()) : null)
  const yes = () =>
    run(async () => {
      if (!ask) return
      const r = await setFreeDays(ask, today)
      if (r.change || r.duringDay) onFree(r)
      // Nothing written (a refused save, every day unreadable – the toast said so): the question stays for another „Tak”.
      if (freeAnswerSettled(r)) onClose()
    })

  return (
    <div
      ref={ref}
      className="absolute z-30 flex flex-col gap-2 rounded-lg border border-line-strong bg-raised p-3 text-[12.5px]"
      style={{ left: place.left, top: place.top, width: ALL_DAY_CARD_WIDTH }}
      data-testid="allday-card"
      data-event={event.id}
      data-new={base ? undefined : 'true'}
    >
      {ask ? (
        <>
          <p data-testid="allday-free-ask">{freeAskText(ask)}</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void yes()} data-testid="allday-free-yes">
              Tak
            </button>
            <button type="button" className="btn" onClick={onClose} data-testid="allday-free-no">
              Nie
            </button>
          </div>
        </>
      ) : (
        <>
          <h3 className="text-[13px] font-medium">{base ? 'Wydarzenie' : 'Nowe wydarzenie'}</h3>
          <div className="flex flex-col gap-0.5">
            <input
              className="input"
              value={shown.title}
              maxLength={ALL_DAY_TITLE_MAX}
              readOnly={busy}
              placeholder="Tytuł"
              aria-label="Tytuł"
              aria-invalid={tried && problems.title != null}
              autoFocus
              spellCheck={false}
              onChange={(e) => set({ title: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save()
              }}
              data-testid="allday-title"
            />
            {tried && problems.title && (
              <span className="text-[12px] text-rose" role="alert" data-testid="allday-title-problem">
                {problems.title}
              </span>
            )}
          </div>
          <Field label="Od" labelWidth={34}>
            <DateField value={shown.startDate} onCommit={(v) => set({ startDate: v })} today={today} past aria-label="Od" readOnly={busy} errorPlacement="below" data-testid="allday-start" />
          </Field>
          <Field label="Do" labelWidth={34}>
            <DateField value={shown.endDate} onCommit={(v) => set({ endDate: v })} today={today} past aria-label="Do" readOnly={busy} errorPlacement="below" data-testid="allday-end" />
          </Field>
          {problems.dates && (
            <span className="text-[12px] text-rose" role="alert" data-testid="allday-dates-problem">
              {problems.dates}
            </span>
          )}
          <div className="flex items-center gap-2" role="group" aria-label="Kolor">
            {ALL_DAY_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={ALL_DAY_COLOR_NAMES[c]}
                title={ALL_DAY_COLOR_NAMES[c]}
                aria-pressed={shown.color === c}
                disabled={busy}
                onClick={() => set({ color: c })}
                className={cx('h-[20px] w-[20px] rounded-full border', shown.color === c ? 'ring-2 ring-lamp ring-offset-1 ring-offset-raised' : 'border-line-strong')}
                style={{ background: blockFill(ALL_DAY_COLOR_HEX[c], theme, brightness), borderColor: categoryStrong(ALL_DAY_COLOR_HEX[c], theme) }}
                data-testid={`allday-color-${c}`}
              />
            ))}
          </div>
          {calendars.length > 1 && (
            <Field label="Kalendarz" labelWidth={64}>
              <Choice
                value={calendarOfEvent({ calendars }, shown)}
                options={calendars.map((c) => ({ value: c.id, label: c.name }))}
                onChange={(id) => set({ calendarId: id === DEFAULT_CALENDAR_ID ? null : id })}
                aria-label="Kalendarz"
                disabled={busy}
                data-testid="allday-calendar"
              />
            </Field>
          )}
          <NoteEditor value={shown.note} onCommit={(note) => set({ note })} olderComputers={olderComputers(computers ?? [])} readOnly={busy} />
          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={busy} checked={shown.free} onChange={(e) => set({ free: e.currentTarget.checked })} data-testid="allday-free" />
            To wolne (urlop, wyjazd)
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void save()} data-testid="allday-save">
              Zapisz
            </button>
            <button type="button" className="btn" onClick={onClose} data-testid="allday-cancel">
              Anuluj
            </button>
            {base && (
              <button type="button" className="btn ml-auto" disabled={busy} onClick={() => void remove()} data-testid="allday-remove">
                Usuń
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
