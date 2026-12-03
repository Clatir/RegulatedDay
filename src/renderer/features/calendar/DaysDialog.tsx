/**
 * The one window of days (D544, D565 P24, F6): „Zastosuj do…” / „Odwołaj w…” of a template and „Skopiuj ten dzień do…” choose days in it. A month
 * like the Calendar's (`MonthGrid`: a click – that day, Ctrl+click – one more or one less, Shift+click – the range from the last one, a drag – a
 * range) and the fields „Od” and „Do” (DD.MM.RRRR – the typing of every field of a date: dots, dashes, slashes, eight digits, „3.01”); a range typed
 * replaces the selection, the selection in the month shows its first and last day in the fields.
 * „Skopiuj tydzień do…” (N16, D634) chooses weeks in it (`unit: 'week'`): every pick of the month and every range typed takes whole weeks,
 * Monday to Sunday (`weekPick`, `wholeWeeks`), and the quick picks are the caller's (`quick` – „Następny tydzień”, …).
 */
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { useCompact } from '../../components/compact'
import { daysFromTo, dmy, isBadDmy, parseDmy, typedDmy } from '@shared/dateInput'
import { countLabel, WEEKDAY_SHORT } from '@shared/format'
import { Dialog } from '../../components/Dialog'
import { weekdaysOfMonth, weekPick, wholeWeeks, workdaysOfMonth } from './dayQuick'
import { MONTH_NAMES, MonthGrid, monthOf, shiftMonth } from './MonthGrid'

/** The most days a range typed may have when the caller gives no `max`: a range of centuries is never built (ten years). */
const TYPED_MAX = 3660

/** Digits only and fewer than eight: on the way to eight while typing, so no date yet – the date they mean (D660: 3, 4, 6 digits) comes when the field is left. */
const isPendingDigits = (s: string): boolean => /^\d{1,7}$/.test(s.trim())

/**
 * A field of a date: eight digits become the date (DD.MM.RRRR) as soon as they are typed; a text that is no date is marked – also digits
 * typed so far (the same for every prefix, no blinking); leaving the field (or Enter) takes 3, 4 and 6 digits as the date they name.
 */
function DmyField({ label, value, today, onChange, onDone, testId }: { label: string; value: string; today: string; onChange: (v: string) => void; onDone: (enter: boolean) => void; testId: string }) {
  const bad = isPendingDigits(value) || isBadDmy(value, today)
  return (
    <label className="flex items-center gap-2 text-[12.5px]">
      <span className="text-muted">{label}</span>
      <input
        className={`input num w-[120px] ${bad ? 'border-rose' : ''}`}
        value={value}
        placeholder="DD.MM.RRRR"
        inputMode="numeric"
        // „poniedziałek” (12) is the longest word of a day the field takes (D660).
        maxLength={12}
        aria-label={label}
        aria-invalid={bad}
        onChange={(e) => onChange(typedDmy(e.target.value))}
        onBlur={() => onDone(false)}
        onKeyDown={(e) => e.key === 'Enter' && onDone(true)}
        data-testid={testId}
      />
    </label>
  )
}

export function DaysDialog({
  title,
  verb,
  today,
  busy,
  onClose,
  onPick,
  testId,
  okTestId,
  max,
  past: isPast,
  pastLabel = 'minione',
  month: firstMonth,
  skip,
  cell,
  note,
  onChange,
  footer,
  unit = 'day',
  quick
}: {
  title: string
  /** The accent button: „Zastosuj”, „Odwołaj”, „Skopiuj” – with the number of days chosen. */
  verb: string
  today: string
  busy: boolean
  onClose: () => void
  onPick: (dates: string[]) => void
  testId: string
  /** The test id of the accent button (`<testId>-ok` by default). */
  okTestId?: string
  /** The most days at once (a range longer is said and not taken). */
  max?: number
  /** Which days count as „minione” in the line below (a day before today by default; the copy: the days its warning names, today included). */
  past?: (date: string) => boolean
  /** What the line below calls those days: „minione” by default (the copy: „już trwały”). */
  pastLabel?: string
  /** The month shown first (the one of today by default). */
  month?: string
  /** Days that are never a target (the day copied from, the week copied from): they may stay marked in the month, they are not counted nor picked. */
  skip?: string | readonly string[]
  /** What the month shows in a day's cell (a mark on the day `skip`, …). */
  cell?: ComponentProps<typeof MonthGrid>['cell']
  /** A line under the month. */
  note?: string
  /** The days chosen changed (the grid or the fields). */
  onChange?: (dates: string[]) => void
  /** Replaces the buttons of the window (a warning that needs its own answer, as the copy of a day that already ran). */
  footer?: ReactNode
  /** What a pick takes: days, or whole weeks Monday to Sunday (N16). */
  unit?: 'day' | 'week'
  /** The quick picks instead of „pn–pt” and „każdy <dzień>” of the month: each puts its days into the selection (as a typed range does). */
  quick?: ReadonlyArray<{ label: string; title?: string; days: readonly string[]; testId: string }>
}) {
  const [month, setMonth] = useState(firstMonth ?? monthOf(today))
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [tooLong, setTooLong] = useState(false)
  // The press on the month that made its pick: with Ctrl a week is added or taken off (N16), any other gesture takes the weeks it touches.
  const ctrlPress = useRef(false)
  const skipped = new Set(skip == null ? [] : typeof skip === 'string' ? [skip] : skip)
  const compact = useCompact()
  const weeks = unit === 'week'
  const listOf = (days: Iterable<string>) => [...days].filter((d) => !skipped.has(d)).sort()

  const chosen = (days: string[]) => {
    setSel(new Set(days))
    onChange?.(listOf(days))
  }
  /** The date that a field of digits only names (3, 4 or 6 digits, D660) as DD.MM.RRRR; any other text as it stands. */
  const settled = (s: string) => {
    const d = isPendingDigits(s) ? parseDmy(s, today) : null
    return d ? dmy(d) : s
  }
  const notYet = (s: string) => isPendingDigits(s) || isBadDmy(s, today)
  /**
   * The days the fields name: both dates – the range, only „Od” – that day; none for an empty „Od” or a field that is no date (digits typed
   * so far included, D660), and `tooLong` for a range over the limit. Pure – the button reads it for digits that wait, `typed` for what it chooses.
   */
  const rangeOf = (f: string, t: string): { days: string[]; tooLong: boolean } => {
    // Nothing in „Od”, or a field that is no date: nothing chosen – the old selection would stay behind fields that do not show it (the grid, the
    // count and the caller's own state – the copy's warning – would go on with days no field names).
    if (!f.trim() || notYet(f) || notYet(t)) return { days: [], tooLong: false }
    const a = parseDmy(f, today)!
    const b = parseDmy(t, today)
    // Counted before the days are listed (without the day `skip`): a range of centuries is never built.
    const limit = max ?? TYPED_MAX
    const span = Math.abs(Date.parse(b ?? a) - Date.parse(a)) / 86_400_000 + 1
    const [x, y] = a <= (b ?? a) ? [a, b ?? a] : [b ?? a, a]
    if (span - [...skipped].filter((d) => d >= x && d <= y).length > limit) return { days: [], tooLong: true }
    const range = daysFromTo(a, b ?? a)
    // Whole weeks (N16): the range grows to its Mondays and Sundays – the longest it may be is counted again then, in weeks (T2955).
    const days = weeks ? listOf(wholeWeeks(range)) : range
    if (weeks && new Set(days.map((d) => wholeWeeks([d])[0]!)).size > Math.floor(limit / 7)) return { days: [], tooLong: true }
    return { days, tooLong: false }
  }
  /** The fields typed: what they name is chosen; the month shows the first day (not when `moveMonth` is off – a field left by a press on the grid must not turn the month under it). */
  const typed = (f: string, t: string, moveMonth = true) => {
    setFrom(f)
    setTo(t)
    const r = rangeOf(f, t)
    setTooLong(r.tooLong)
    chosen(r.days)
    if (moveMonth && r.days.length) setMonth(monthOf(r.days[0]!))
  }
  /** A field left or Enter with digits that wait: they become DD.MM.RRRR and the selection follows – only then, so a grid pick (not a range) stays when nothing waits. */
  const leave = (moveMonth: boolean) => {
    if ([from, to].some(isPendingDigits)) typed(settled(from), settled(to), moveMonth)
  }
  /** The grid picked: the fields show the first and the last day. */
  const picked = (got: Set<string>, ctrl = false) => {
    setTooLong(false)
    // Whole weeks (N16): a pick of the month becomes the weeks it means (`weekPick` – with Ctrl one week more or less), never with a day `skip`.
    const next = weeks ? new Set(listOf(weekPick(sel, got, ctrl))) : got
    chosen([...next])
    const list = listOf(next)
    setFrom(list.length ? dmy(list[0]!) : '')
    setTo(list.length > 1 ? dmy(list[list.length - 1]!) : '')
  }
  const list = listOf(sel)
  // Digits that wait in a field (D660) already count for the button: it takes what they name and settles the fields when pressed (the first press is not lost).
  const waiting = [from, to].some(isPendingDigits)
  const settledRange = waiting ? rangeOf(settled(from), settled(to)) : null
  const toPick = settledRange ? listOf(settledRange.days) : list
  const past = list.filter(isPast ?? ((d) => d < today)).length
  const weekCount = new Set(list.map((d) => wholeWeeks([d])[0]!)).size
  const chosenText = weeks
    ? `Wybrane: ${countLabel(weekCount, 'tydzień', 'tygodnie', 'tygodni')} (${countLabel(list.length, 'dzień', 'dni', 'dni')}${past ? `; ${pastLabel}: ${past}` : ''})`
    : `Wybrane: ${countLabel(list.length, 'dzień', 'dni', 'dni')}${past ? ` (${pastLabel}: ${past})` : ''}`
  // D866: no mouse and no keys on the phone – a touch picks, the range is the dialog's own fields.
  const hint = compact ? (weeks ? 'Dotknij dnia – wybierzesz jego tydzień.' : 'Dotknij dnia.') : weeks ? 'Kliknij dzień – jego tydzień; Ctrl+klik dokłada albo zdejmuje tydzień, Shift+klik – zakres.' : 'Kliknij dzień; Ctrl+klik dodaje, Shift+klik – zakres.'
  const [y, m] = month.split('-')
  return (
    <Dialog
      title={title}
      onClose={onClose}
      wide
      data-testid={testId}
      actions={
        footer ?? (
          <>
            <span className="mr-auto text-[12px] text-muted" data-testid={`${testId}-count`}>
              {tooLong ? `Zakres dłuższy niż ${weeks ? countLabel(Math.floor((max ?? TYPED_MAX) / 7), 'tydzień', 'tygodnie', 'tygodni') : `${max ?? TYPED_MAX} dni`} – wybierz krótszy.` : list.length ? chosenText : hint}
            </span>
            <button type="button" className="btn" onClick={onClose}>
              Anuluj
            </button>
            <button type="button" className="btn btn-accent" disabled={!toPick.length || busy || (settledRange ? settledRange.tooLong : tooLong) || isBadDmy(settled(from), today) || isBadDmy(settled(to), today)} onClick={() => (leave(false), onPick(toPick))} data-testid={okTestId ?? `${testId}-ok`}>
              {verb}
              {toPick.length ? ` (${toPick.length})` : ''}
            </button>
          </>
        )
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <DmyField label="Od" value={from} today={today} onChange={(v) => typed(v, to)} onDone={leave} testId={`${testId}-from`} />
        <DmyField label="Do" value={to} today={today} onChange={(v) => typed(from, v)} onDone={leave} testId={`${testId}-to`} />
        <span className="flex-1" />
        <button type="button" className="btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Poprzedni miesiąc">
          ‹
        </button>
        <span className="w-[150px] text-center">
          {MONTH_NAMES[Number(m) - 1]} {y}
        </span>
        <button type="button" className="btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Następny miesiąc">
          ›
        </button>
      </div>
      {/* UX19 (P28): the quick picks – the month shown, whole at once (or the caller's own – the weeks of N16); they replace the selection as a typed range does. */}
      <div className="flex flex-wrap items-center gap-1.5 text-[12px]" data-testid={`${testId}-quick`}>
        {quick ? (
          quick.map((q) => (
            <button key={q.testId} type="button" className="chip" onClick={() => picked(new Set(q.days))} title={q.title} data-testid={q.testId}>
              {q.label}
            </button>
          ))
        ) : (
          <>
            <button type="button" className="chip" onClick={() => picked(new Set(workdaysOfMonth(month)))} title="Zaznacza poniedziałek–piątek pokazanego miesiąca" data-testid={`${testId}-quick-workdays`}>
              pn–pt tego miesiąca
            </button>
            <span className="ml-2 text-muted">każdy:</span>
            {WEEKDAY_SHORT.map((w, i) => (
              <button key={w} type="button" className="chip" onClick={() => picked(new Set(weekdaysOfMonth(month, i + 1)))} title={`Zaznacza każdy dzień „${w}” pokazanego miesiąca`} data-testid={`${testId}-quick-weekday-${i + 1}`}>
                {w}
              </button>
            ))}
          </>
        )}
      </div>
      <div onMouseDownCapture={(e) => void (ctrlPress.current = e.ctrlKey)}>
        <MonthGrid month={month} today={today} selected={sel} onSelect={(got) => picked(got, ctrlPress.current)} cell={cell ?? (() => ({ tone: null, marks: null }))} data-testid={`${testId}-month`} />
      </div>
      {note && <p className="text-[12px] text-muted">{note}</p>}
    </Dialog>
  )
}
