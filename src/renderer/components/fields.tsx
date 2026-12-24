// adapted from FI src/renderer/components/ui.tsx @ de81f2b (NumberField, useTextDraft)
/**
 * Fields that save on leaving them or on Enter, never at every key (spec „Edycja pól”): Esc throws the edit away (the
 * next Esc closes what is around), a refused value goes back with its message, the field of whole numbers refuses a
 * fraction. Durations („90”, „1:30”, „1h30”), times of the logical day („+1” before 04:00) and dates without a year
 * („3.01” – the nearest such date) are parsed by @shared/format.
 */
import { useContext, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type ReactNode } from 'react'
import { clock, durationLabel, logicalClock, DATE_EXAMPLES, parseDate, parseDuration, parseInteger, parseLogicalTime, plDate, type Parsed } from '@shared/format'
import { parseField } from '@shared/model/fields'
import { nextDayNote, parseEnd } from '@shared/blockEnd'
import { useEscapeLayer } from '../lib/escape'
import { trackWheel, wheelClaim, wheelInput, wheelSteps } from '../lib/wheel'
import { FieldFocusContext, useCompact } from './compact'
import { sayRefusedWhileClosing } from '../lib/closing'
import { cx } from './ui'

interface CommitFieldProps<T> {
  value: T | null
  onCommit: (value: T) => void
  parse: (text: string) => Parsed<T>
  format: (value: T) => string
  placeholder?: string
  /** The input's own look (a text size …). */
  className?: string
  /** The field's place in the layout (a width, `flex-1`, `min-w-0` …): on the shell, the input fills it. */
  shellClassName?: string
  /** Where the reason of a refused value sits (D347): `'float'` by default. */
  errorPlacement?: ErrorPlacement
  /** The field of a window that a click outside closes (the new block): a refusal in the commit of a closing of its window is said in a red message (`closingCommit`, D981, T5325). Off by default. */
  sayWhenGone?: boolean
  readOnly?: boolean
  /** A value parsed but still refused (a skipped hour of the change of time): its message, null – accepted. */
  check?: (value: T) => string | null
  /** A refused text: the saved value came back (an answer waiting for „Zapisz” must not take it, A6-14). */
  onReject?: (message: string) => void
  /** Every text accepted – also one equal to the value – and an edit cancelled (Esc): what the field holds now. */
  onAccept?: (value: T) => void
  /**
   * A text typed and accepted is committed even when it equals the value: the field of a new block not saved yet (D461 – its first
   * committed field saves it, also with the value the field showed already).
   */
  commitSame?: boolean
  /**
   * Enter: the text committed as always, then this – only when it was accepted (a refused text stays refused, nothing follows). The
   * field of an answer waiting for „Zapisz” writes it with Enter (UX4, B8).
   */
  onEnter?: () => void
  /** Esc in a field with no typed text (the first Esc already threw it away): the editor around it is cancelled (UX4, B8). A refused text's message goes first. */
  onEscape?: () => void
  /**
   * The mouse wheel over the field (N8): one call per step (`lib/wheel.ts`), `dir` +1 for a turn up (a number up), −1 down; `big` with
   * Shift. The holder shows and sends the number itself (`useWheelValue`: one save per gesture). The page does not scroll over the field (a native non-passive listener – React's `onWheel` is passive) – except while a page
   * scroll is in progress, and not with Ctrl / Meta; a typed text and a refusal are dropped first, the handler counts from the saved
   * value. Without it the wheel scrolls as usual.
   */
  onWheelStep?: (dir: 1 | -1, big: boolean) => void
  /** The focus left the field (before its typed text is committed): what the wheel has not sent yet goes now (N8). */
  onLeave?: () => void
  'aria-label'?: string
  'data-testid'?: string
  /** The on-screen keyboard (D880, FX-21, T4609): `'numeric'` – the digits' pad for the hour and length fields of the phone (`useNumberPad`). */
  inputMode?: 'numeric'
  /**
   * How the app reads a typed text, said under the field while it is typed – the phone's fields of an hour and a length (D894, T4614): a digits pad
   * cannot type „:” or „h”, so „705” says „= 7:05” before it is saved. A computer's fields: nothing.
   */
  readAs?: (value: T) => string
}

/** The phone's digits pad (D880, T4609) for a field of an hour or a length: the parsers take „705”, „1730”, „90” as well as „7:05”; a computer – nothing. */
export const useNumberPad = (): 'numeric' | undefined => (useCompact() ? 'numeric' : undefined)

/** An hour as the phone's reading says it („= 7:05”, „= 0:30 +1”): the hour without its leading zero, as the placeholders write it (D894). */
export const readClock = (minutes: number): string => logicalClock(minutes).replace(/^0(\d)/, '$1')

/** A field's placeholder on the phone (digits for the pad, D894) or on a computer. */
export const usePadHint = (phone: string, computer: string): string => (useCompact() ? phone : computer)

/**
 * What leaving a field with `draft` does: refused (its message – also a value parsed but failing `check`), or accepted
 * – `changed` when it differs from `value` (only then is it committed; an equal one is still accepted, ending a refusal).
 */
export function fieldCommit<T>(draft: string, value: T | null, parse: (t: string) => Parsed<T>, format: (v: T) => string, check?: (v: T) => string | null): { refused: string } | { value: T; changed: boolean } {
  const parsed = parse(draft)
  if (!parsed.ok) return { refused: parsed.message }
  const refused = check?.(parsed.value) ?? null
  if (refused != null) return { refused }
  return { value: parsed.value, changed: value == null || format(parsed.value) !== format(value) }
}

/** Where the reason of a refused value sits: in the flow under the field (the row grows), or floating under it (the layout stays). */
export type ErrorPlacement = 'below' | 'float'

/**
 * A field with the reason it was refused under it (D347, E8k.3), for as long as the value stays refused – the only place it is said (D959:
 * no message in the corner of the window, on the phone neither). Every field of the common handling goes through it. The shell is the field's
 * element in the layout (`.field-shell`: the row's width, unless `className` – a width, `flex-1`, `min-w-0` … – says
 * otherwise); the input fills it. `placement` is the field's choice, never guessed: `'float'` (the default; never moves
 * what is around, takes no clicks) for fields in rows and grids, `'below'` for a form where there is room for a line.
 */
export function FieldShell({ error, errorId, className, placement = 'float', testId, children }: { error: string | null; errorId: string; className?: string; placement?: ErrorPlacement; testId?: string; children: ReactNode }) {
  return (
    <span className={cx('field-shell', className)}>
      {children}
      {error != null && (
        <span
          id={errorId}
          role="alert"
          data-testid={testId ? `${testId}-error` : undefined}
          className={cx('text-[11px] leading-snug text-rose', placement === 'float' ? 'pointer-events-none absolute left-0 top-full z-10 mt-0.5 w-max max-w-[260px] rounded-md bg-panel px-1' : 'mt-0.5 block')}
        >
          {error}
        </span>
      )}
    </span>
  )
}

// The refused value's message goes away with Esc – wherever the focus is (the layer is the newest, so it is first). Only the message
// and the frame: the value stays refused (A6-14: `onAccept` is not called, „Zapisz” of an answer still refuses).
export function CommitField<T>({ value, onCommit, parse, format, placeholder, className, shellClassName, errorPlacement, sayWhenGone, readOnly, check, onReject, onAccept, commitSame, onEnter, onEscape, onWheelStep, onLeave, readAs, ...rest }: CommitFieldProps<T>) {
  const compact = useCompact()
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()
  const input = useRef<HTMLInputElement>(null)
  const wheelStep = useRef(onWheelStep)
  useLayoutEffect(() => {
    wheelStep.current = onWheelStep
  })
  const wheelOn = onWheelStep != null && !readOnly
  useEffect(() => {
    const el = input.current
    if (!wheelOn || !el) return
    trackWheel()
    const wheel = (e: WheelEvent) => {
      // Ctrl / Meta (the zoom), a horizontal scroll without Shift or of a touchpad are not the field's: the event goes on as it is.
      const read = wheelInput(e)
      if (!read) return
      // A page scroll in progress wins over the field the cursor came to (D590).
      if (!wheelClaim(el)) return
      // Over the field the page does not scroll, a turn that is no step yet (a touchpad's small deltas) included.
      e.preventDefault()
      const n = wheelSteps(el, read)
      if (n === 0) return
      setDraft(null)
      setError(null)
      for (let i = 0; i < Math.abs(n); i++) wheelStep.current?.(n > 0 ? 1 : -1, e.shiftKey)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [wheelOn])
  useEscapeLayer(error != null, () => setError(null))
  // The value changed from outside while the refusal stood (a step [−] / [+] beside the field, another save): the reason was about the
  // text before it – it goes (T2440: a window whose action waits on the field's refusal would stay dead under a valid number).
  const shownValue = value == null ? null : format(value)
  const refusedAt = useRef<string | null>(null)
  useEffect(() => {
    if (error == null) return
    if (refusedAt.current === null) refusedAt.current = shownValue ?? ''
    else if (refusedAt.current !== (shownValue ?? '')) {
      refusedAt.current = null
      setError(null)
    }
  }, [error, shownValue])
  useEffect(() => {
    if (error == null) refusedAt.current = null
  }, [error])
  // Esc: the blur it causes runs with this render's draft – it must not apply it.
  const cancelled = useRef(false)
  // Enter with a typed text: the blur it causes commits, and only an accepted text goes on to `onEnter`.
  const entered = useRef(false)
  const shown = draft ?? (value == null ? '' : format(value))
  const commit = () => {
    onLeave?.()
    const enter = entered.current
    entered.current = false
    if (cancelled.current) {
      cancelled.current = false
      setDraft(null)
      setError(null)
      if (value != null) onAccept?.(value)
      return
    }
    if (draft == null || readOnly) return
    const r = fieldCommit(draft, value, parse, format, check)
    setDraft(null)
    if ('refused' in r) {
      // Refused: the saved value comes back, the message says why.
      setError(r.refused)
      if (sayWhenGone) sayRefusedWhileClosing(r.refused)
      onReject?.(r.refused)
      return
    }
    setError(null)
    onAccept?.(r.value)
    if (r.changed || commitSame) onCommit(r.value)
    if (enter) onEnter?.()
  }
  // The phone's reading of the typed text (D894): only a text that parses and passes `check`, never beside a refusal.
  const parsedDraft = compact && readAs && draft != null && error == null && draft.trim() !== '' ? parse(draft) : null
  const reading = parsedDraft?.ok && (check?.(parsedDraft.value) ?? null) == null && parsedDraft.value != null ? readAs!(parsedDraft.value) : null
  return (
    <FieldShell error={error} errorId={errorId} className={shellClassName} placement={errorPlacement} testId={rest['data-testid']}>
      <input
        ref={input}
        className={cx('input num', className)}
        value={shown}
        placeholder={placeholder}
        readOnly={readOnly}
        spellCheck={false}
        inputMode={rest.inputMode}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        aria-label={rest['aria-label']}
        data-testid={rest['data-testid']}
        data-error={error ?? undefined}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          setDraft(e.currentTarget.value)
          setError(null)
        }}
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') {
            // No typed text: nothing to commit – the saved value stands and `onEnter` follows at once (an edited one: after its commit).
            if (draft == null) onEnter?.()
            else entered.current = true
            e.currentTarget.blur()
          }
          if (e.key === 'Escape' && draft != null && onEscape) {
            // An editor around the field (`onEscape`): the first Esc throws the text away and the focus stays, so the next Esc comes
            // to this field again and cancels the editor (a blur would send it to the window).
            e.stopPropagation()
            e.preventDefault()
            setDraft(null)
            setError(null)
            if (value != null) onAccept?.(value)
          } else if (e.key === 'Escape' && draft != null) {
            // The first Esc only cancels the edit; the next one goes to whatever is around.
            e.stopPropagation()
            e.preventDefault()
            cancelled.current = true
            e.currentTarget.blur()
          } else if (e.key === 'Escape' && onEscape && error == null) {
            e.stopPropagation()
            e.preventDefault()
            onEscape()
          }
        }}
      />
      {reading && (
        <span className="pointer-events-none absolute left-0 top-full z-10 mt-0.5 w-max max-w-[260px] rounded-md bg-panel px-1 text-[11px] leading-snug text-muted" data-testid={rest['data-testid'] ? `${rest['data-testid']}-reads` : undefined}>
          {`= ${reading}`}
        </span>
      )}
    </FieldShell>
  )
}

/** A length typed within `range`: one outside is refused with its message – never cut to the bound in silence (A6-19). */
export const durationParser =
  (range?: readonly [number, number]) =>
  (t: string): Parsed<number> => {
    const r = parseDuration(t, range?.[1])
    // Shorter than the range: refused too (the model's schema would drop it in silence).
    return r.ok && range && r.value < range[0] ? { ok: false, message: `Najkrócej ${durationLabel(range[0])}.` } : r
  }

export function DurationField({ range, ...p }: Omit<CommitFieldProps<number>, 'parse' | 'format'> & { range?: readonly [number, number] }) {
  const pad = useNumberPad()
  const hint = usePadHint('np. 90', 'np. 90, 1:30, 1h30')
  return <CommitField inputMode={pad} {...p} parse={durationParser(range)} format={durationLabel} readAs={durationLabel} placeholder={p.placeholder ?? hint} />
}

export function IntegerField({ min, max, ...p }: Omit<CommitFieldProps<number>, 'parse' | 'format'> & { min: number; max: number }) {
  return <CommitField {...p} parse={(t) => parseInteger(t, min, max)} format={(n) => String(n)} />
}

/**
 * A time of the logical day: minutes since 00:00 of its date (00:00–03:59 is the night after, „+1”); with `range`, a time
 * outside it is refused with its message (never saved to be dropped by the model's schema).
 */
export function TimeField({ range, ...p }: Omit<CommitFieldProps<number>, 'parse' | 'format'> & { range?: readonly [number, number] }) {
  const parse = range ? (t: string) => parseField({ kind: 'time', range, offAllowed: false }, t) : parseLogicalTime
  const pad = useNumberPad()
  const hint = usePadHint('np. 705', 'np. 7:05')
  return <CommitField inputMode={pad} {...p} parse={parse} format={logicalClock} readAs={readClock} placeholder={p.placeholder ?? hint} />
}

/**
 * The end of a block (D464): the hour it ends at, from its `startMin` and `durationMin`. Typing it commits the new length
 * (`onCommit(durationMin)` – the start stays); an end at or before the start is the next day's, said beside the field
 * („+1 dzień”, `data-testid` + „-day”). Refused (under 5 min, over 24 h) with the message under the field as every field.
 */
export function EndField({ startMin, durationMin, onCommit, ...p }: Omit<CommitFieldProps<number>, 'parse' | 'format' | 'value' | 'onCommit'> & { startMin: number; durationMin: number; onCommit: (durationMin: number) => void }) {
  const end = startMin + durationMin
  const note = nextDayNote(startMin, end)
  const id = p['data-testid']
  const pad = useNumberPad()
  const hint = usePadHint('np. 930', 'np. 9:30')
  return (
    <span className="flex items-center gap-2">
      <CommitField inputMode={pad} {...p} value={end} onCommit={(e) => onCommit(e - startMin)} parse={(t) => parseEnd(t, startMin)} format={logicalClock} readAs={readClock} placeholder={p.placeholder ?? hint} />
      {note && (
        <span className="shrink-0 text-[12px] text-muted" data-testid={id ? `${id}-day` : undefined}>
          {note}
        </span>
      )}
    </span>
  )
}

/** A wall time of another zone (a session's hours in New York time): 00:00–23:59, no „+1”. */
export function ClockField(p: Omit<CommitFieldProps<number>, 'parse' | 'format'>) {
  return (
    <CommitField
      {...p}
      parse={(t) => {
        const r = parseLogicalTime(t)
        return r.ok ? { ok: true, value: r.value % 1440 } : r
      }}
      format={clock}
      placeholder={p.placeholder ?? 'np. 8:00'}
    />
  )
}

/** A date: „21.10.2026”, or „3.01” – the nearest such date from `today` on. */
/** `past` – a date without its year goes back from today; `back` – a weekday word too (the export of past days; D660, T3045). */
export function DateField({ today, past, back, ...p }: Omit<CommitFieldProps<string>, 'parse' | 'format'> & { today: string; past?: boolean; back?: boolean }) {
  return <CommitField {...p} parse={(t) => parseDate(t, today, { past, back })} format={plDate} placeholder={p.placeholder ?? DATE_EXAMPLES} />
}

/** What a list of suggestions beside a field may do to it (D1120): throw away the text being typed – nothing of it is committed. */
export interface FieldHandle {
  drop: () => void
}

/** A text (a name, a note): saved on leaving the field or Enter, Esc throws the edit away; trimmed, at most `max` characters. */
export function TextField({ value, onCommit, max = 80, multiline, placeholder, className, shellClassName, errorPlacement, sayWhenGone, required, readOnly, autoFocus, onEnter, onType, onKey, handle, combo, ...rest }: {
  value: string
  onCommit: (v: string) => void
  max?: number
  multiline?: boolean
  placeholder?: string
  className?: string
  shellClassName?: string
  errorPlacement?: ErrorPlacement
  /** As in `CommitField`: a refusal still standing as the field goes is said in a red message (D981, T5325). Off by default. */
  sayWhenGone?: boolean
  /** An empty text is refused (a name). */
  required?: boolean
  readOnly?: boolean
  /** The cursor in the field when it appears (the name of a new block, D430) – without scrolling what is around it. */
  autoFocus?: boolean
  /**
   * Enter in a single-line field (not while a character is composed): the text committed, then this with it (trimmed) – the
   * name of a new block adds it (D431). `false`: nothing was done – the cursor stays in the field, Enter may come again.
   */
  onEnter?: (v: string) => boolean | void
  /** The text as typed, not committed yet; null – committed or thrown away (a list of suggestions follows it, D1120). */
  onType?: (text: string | null) => void
  /** The keys of such a list, before the field's own; true – taken. */
  onKey?: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => boolean
  handle?: MutableRefObject<FieldHandle | null>
  /** The list beside the field, for a screen reader. */
  combo?: { listId: string; activeId: string | null; expanded: boolean }
  'aria-label'?: string
  'data-testid'?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()
  useEscapeLayer(error != null, () => setError(null))
  const cancelled = useRef(false)
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  // The cursor in it once it appears; the page does not jump to it (a window that brings itself into view does that).
  // Only when it appears, as the attribute `autoFocus` does – and not in a phone's window not for typing (D872).
  const mayFocus = useContext(FieldFocusContext)
  useEffect(() => {
    if (autoFocus && mayFocus) input.current?.focus({ preventScroll: true })
  }, [])
  // Thrown away by a suggestion taken: also by a blur of the same moment, which still holds the old text.
  const dropped = useRef(false)
  useImperativeHandle(
    handle,
    () => ({
      drop: () => {
        dropped.current = true
        setDraft(null)
        setError(null)
      }
    }),
    []
  )
  const shown = draft ?? value
  const commit = () => {
    onType?.(null)
    if (dropped.current) return
    if (cancelled.current) {
      cancelled.current = false
      setDraft(null)
      setError(null)
      return
    }
    if (draft == null || readOnly) return
    const v = draft.trim().slice(0, max)
    setDraft(null)
    if (required && !v) {
      setError('To pole nie może być puste.')
      if (sayWhenGone) sayRefusedWhileClosing('To pole nie może być puste.')
      return
    }
    setError(null)
    if (v !== value) onCommit(v)
  }
  const common = {
    value: shown,
    placeholder,
    maxLength: max,
    spellCheck: false,
    readOnly,
    ref: input,
    'aria-label': rest['aria-label'],
    'data-testid': rest['data-testid'],
    onBlur: commit,
    'aria-invalid': !!error,
    'aria-describedby': error ? errorId : undefined,
    onChange: (e: { currentTarget: { value: string } }) => {
      dropped.current = false
      setDraft(e.currentTarget.value)
      setError(null)
      onType?.(e.currentTarget.value)
    },
    ...(combo ? { role: 'combobox', 'aria-expanded': combo.expanded, 'aria-controls': combo.expanded ? combo.listId : undefined, 'aria-activedescendant': combo.activeId ?? undefined, 'aria-autocomplete': 'list' as const } : {}),
    onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (!e.nativeEvent.isComposing && onKey?.(e)) return
      // A character being composed (IME): its Enter is the composition's, not the field's.
      if (e.key === 'Enter' && (!multiline || e.ctrlKey) && !e.nativeEvent.isComposing) {
        const v = (draft ?? value).trim().slice(0, max)
        const el = e.currentTarget
        el.blur()
        if (onEnter && !multiline && !readOnly && !(required && !v) && onEnter(v) === false) el.focus({ preventScroll: true })
      }
      // Esc while a character is composed (IME) is the composition's: the edit stays, nothing around closes.
      if (e.key === 'Escape' && e.nativeEvent.isComposing) e.stopPropagation()
      else if (e.key === 'Escape' && draft != null) {
        e.stopPropagation()
        e.preventDefault()
        cancelled.current = true
        e.currentTarget.blur()
      }
    }
  }
  return (
    <FieldShell error={error} errorId={errorId} className={shellClassName} placement={errorPlacement} testId={rest['data-testid']}>
      {multiline ? <textarea {...common} rows={3} className={cx('input h-auto py-1.5 leading-snug', className)} /> : <input {...common} className={cx('input', className)} />}
    </FieldShell>
  )
}

/** An option of `Choice`. */
export interface ChoiceOption<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

/**
 * A choice from a list (a native list: the main window only – the bar never opens one, D229). `groups` – options under headers
 * (`<optgroup>`: the subcategory list of a block, D510), `options` after them without a header (there the „+ Nowa…” item).
 */
export function Choice<T extends string>({ value, options = [], groups, onChange, className, disabled, ...rest }: {
  value: T | null
  options?: Array<ChoiceOption<T>>
  groups?: Array<{ label: string; options: Array<ChoiceOption<T>> }>
  onChange: (v: T) => void
  className?: string
  disabled?: boolean
  placeholder?: string
  'aria-label'?: string
  'data-testid'?: string
}) {
  const option = (o: ChoiceOption<T>) => (
    <option key={o.value} value={o.value} disabled={o.disabled}>
      {o.label}
    </option>
  )
  return (
    <select
      className={cx('input pr-6', className)}
      value={value ?? ''}
      disabled={disabled}
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      onChange={(e) => onChange(e.currentTarget.value as T)}
    >
      {value == null && <option value="">{rest.placeholder ?? '— wybierz —'}</option>}
      {groups?.map((g, i) => (
        <optgroup key={i} label={g.label}>
          {g.options.map(option)}
        </optgroup>
      ))}
      {options.map(option)}
    </select>
  )
}
