// adapted from FI src/renderer/components/ui.tsx @ e2cd030
/**
 * The shared pieces of the interface conventions (spec „Konwencje interfejsu”): one look of a field's row, a switch, a
 * segmented choice, the counter „x z y”, the read-only mark and the empty state that says why nothing is there.
 * The look 6a (D1030, T5750–T5753): a line of 1 px, a radius of 8 px, no shadows, Inter 400 / 600, one accent.
 */
import { createContext, useContext, type ReactNode } from 'react'
import { useCompact } from './compact'
import { ofLabel } from '@shared/format'
import { FIELD_TERMS } from '../features/help/glossary'
import { FIELD_HINTS } from '../lib/fieldHints'
import { HelpMark } from './HelpMark'

/**
 * The width of the panel at the right of the axis (D9): „Dziś” beside the plan (the side panel and the block's panel) and „Szablony”
 * (the block's panel) – one width, so the axis does not jump when a block is opened. A whole class: Tailwind reads it here.
 */
export const SIDE_PANEL_WIDTH = 'w-[320px]'

/** D1010: a window narrower than this (px) – the block's panel of „Dziś” is an overlay over the right part of the axis, not a column that squeezes it. */
export const NARROW_WINDOW_PX = 1000

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** A card whose body is rows (the settings, T5752): inside it a `Field` is a row – the name and its description on the left, the control on the right. */
const RowsContext = createContext(false)

/**
 * The row of a field; the `data-testid` of the settings' fields is the id the search of the settings and Ctrl K scroll to (UX14).
 * Its description (UX15, E3) is the `hint` given or, without one, the table `FIELD_HINTS` by that id – marked `data-hint`, which
 * the test of the page looks for; a field with a concept of „Jak to działa” (`FIELD_TERMS`) has a „?” after its label.
 * In a card of rows (`Section rows`) the control stands at the right edge (6a, the settings); `stack` – a wide control (a map, a table,
 * a path, several switches) keeps the label above it and the whole row's width.
 */
export function Field({ label, children, hint, labelWidth = 180, stack, ...rest }: { label: ReactNode; children: ReactNode; hint?: ReactNode; labelWidth?: number; stack?: boolean; 'data-testid'?: string }) {
  const id = rest['data-testid']
  // The phone (TEL5, T4252): the label above the control – no column of a fixed width in a narrow screen.
  const compact = useCompact()
  const inRows = useContext(RowsContext)
  const term = id ? FIELD_TERMS[id] : undefined
  const text = hint ?? (id ? FIELD_HINTS[id] : undefined)
  if (inRows && !compact && !stack)
    return (
      <div className="flex items-center justify-between gap-4" data-testid={id}>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] leading-snug text-fg">
            {label}
            {term && <HelpMark term={term} />}
          </div>
          {text && (
            <div className="mt-0.5 text-[12px] leading-snug text-muted" data-hint="">
              {text}
            </div>
          )}
        </div>
        <div className="min-w-0 max-w-[60%] shrink-0" data-row-control="">
          {children}
        </div>
      </div>
    )
  return (
    <div className={cx('grid gap-x-3 gap-y-0.5', compact ? 'grid-cols-1 gap-y-1' : 'items-center')} data-testid={id} style={compact ? undefined : { gridTemplateColumns: `${labelWidth}px minmax(0,1fr)` }}>
      <span className="text-[12.5px] leading-snug text-muted">
        {label}
        {term && <HelpMark term={term} />}
      </span>
      <div className="min-w-0">{children}</div>
      {text && (
        <div className={cx('text-[12px] leading-snug text-muted', !compact && 'col-start-2')} data-hint="">
          {text}
        </div>
      )}
    </div>
  )
}

/**
 * A switch (6a: 36 × 20 px, the accent when on, the thumb in on-accent). `once`: the second click of a double click does nothing (C8) – for a switch
 * whose first click changes what it shows from elsewhere (the main process), so the second would undo it; a key (detail 0) always acts.
 * `aria-label`: the name of the switch when its visible label is only its state („tak / nie”, „włączony”).
 * Off (`disabled`): the switch is dimmed, its label stays in the muted text – readable (T5750).
 */
export function Toggle({ checked, onChange, label, disabled, once, ...rest }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean; once?: boolean; 'data-testid'?: string; 'aria-label'?: string }) {
  // The phone keeps its switch of 32 × 18 px (D901, the screens of its block; the touch area is the 44 px label) – the colours of 6a are the same. Some of the
  // phone's screens stand outside `CompactContext` (the settings of the phone), so the sizes follow `html[data-phone]` too (`phone:`, T5874).
  const compact = useCompact()
  return (
    <label className={cx('inline-flex cursor-default items-center gap-2 phone:min-h-[44px]', disabled && 'text-muted')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={rest['aria-label']}
        disabled={disabled}
        data-testid={rest['data-testid']}
        onClick={(e) => (!once || e.detail <= 1) && onChange(!checked)}
        className={cx('relative shrink-0 rounded-full border transition-colors duration-150', compact ? 'h-[18px] w-[32px]' : 'h-[20px] w-[36px] phone:h-[18px] phone:w-[32px]', checked ? 'border-accent bg-accent' : 'border-line-strong bg-line', disabled && 'opacity-50')}
      >
        <span
          className={cx(
            'absolute rounded-full transition-all duration-150',
            compact ? 'top-[3px] h-[10px] w-[10px]' : 'top-[2px] h-[14px] w-[14px] phone:top-[3px] phone:h-[10px] phone:w-[10px]',
            checked ? (compact ? 'left-[17px]' : 'left-[18px] phone:left-[17px]') + ' bg-on-accent' : (compact ? 'left-[3px]' : 'left-[2px] phone:left-[3px]') + ' bg-muted'
          )}
        />
      </button>
      <span>{label}</span>
    </label>
  )
}

/**
 * A segmented choice: a frame of 1 px and 8 px, the chosen one on the soft accent in the text colour, 600. A choice that is off (`disabled`)
 * lies on the hover ground in the muted text (the pair „tekst przygaszony na wskazany element”, 4.5 : 1) – readable, not hoverable, no opacity.
 */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  ...rest
}: {
  value: T | null
  options: Array<{ value: T; label: ReactNode; disabled?: boolean }>
  onChange: (v: T) => void
  'aria-label'?: string
  'data-testid'?: string
}) {
  return (
    <div role="radiogroup" aria-label={rest['aria-label']} data-testid={rest['data-testid']} className="inline-flex flex-wrap overflow-hidden rounded-lg border border-line-strong bg-panel">
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex min-h-[28px] items-center justify-center px-3 py-1 leading-tight transition-colors duration-100 phone:min-h-[44px]',
              i > 0 && 'border-l border-line-strong',
              active ? 'bg-accent-soft font-medium text-fg' : o.disabled ? 'cursor-not-allowed bg-hover text-muted' : 'text-muted hover:bg-hover hover:text-fg'
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** The one format of counters (spec „Liczniki”). */
export function Counter({ x, y, ...rest }: { x: number; y: number; 'data-testid'?: string }) {
  return (
    <span className="num text-[12px] text-muted" data-testid={rest['data-testid']}>
      {ofLabel(x, y)}
    </span>
  )
}

/** „Tylko do odczytu”: marked clearly (spec „Tylko do odczytu”); such a view never says a save succeeded. */
export function ReadOnlyMark({ why }: { why: string }) {
  return (
    <span className="inline-flex h-[20px] items-center rounded-md border border-danger/60 px-1.5 text-[12px] text-danger" data-testid="read-only">
      tylko do odczytu · {why}
    </span>
  )
}

/** An empty state says why nothing is seen and proposes what to do (spec „Puste stany”). */
export function EmptyState({ why, action, ...rest }: { why: ReactNode; action?: { label: string; run: () => void }; 'data-testid'?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center text-muted" data-empty="" data-testid={rest['data-testid'] ?? 'empty-state'}>
      <p className="max-w-[460px] leading-relaxed">{why}</p>
      {action && (
        <button type="button" className="btn btn-accent" onClick={action.run}>
          {action.label}
        </button>
      )}
    </div>
  )
}

/** The mark of a section of the settings whose changes work at once, without a date (UX14, E2): the quiet note at the right of the card's title. */
export function NowTag() {
  return (
    <span className="text-[12px] font-normal text-muted" title="Zmiana działa od razu, bez daty." data-testid="now-tag">
      od razu
    </span>
  )
}

/**
 * A card of 6a: a line of 1 px, a radius of 8 px, the title (14 px, 600) over a line, the tag at the right edge of the title. `rows` – a card of
 * the settings: its body is rows separated by lines, a `Field` in it has the control at the right (`stack` – a wide one under its label).
 */
export function Section({ title, tag, rows, children, ...rest }: { title: ReactNode; tag?: ReactNode; rows?: boolean; children: ReactNode; 'data-testid'?: string }) {
  // The phone's cards stay the stacked ones (its fields are label over control).
  const compact = useCompact()
  const asRows = rows && !compact
  return (
    <section className="scroll-mt-[4.5rem] rounded-lg border border-line bg-panel" data-section="" data-testid={rest['data-testid']}>
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[14px] font-medium text-fg phone:text-[13px]">
        {title}
        {tag && <span className="ml-auto">{tag}</span>}
      </h2>
      {asRows ? (
        <RowsContext.Provider value>
          <div className="flex flex-col px-4" data-rowcard="">
            {children}
          </div>
        </RowsContext.Provider>
      ) : (
        <div className="flex flex-col gap-3 px-4 py-3">{children}</div>
      )}
    </section>
  )
}
