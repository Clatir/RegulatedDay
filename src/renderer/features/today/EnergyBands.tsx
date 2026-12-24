/**
 * The bands of the energy B+ over the axis of „Dziś” (D1031, T5710–T5719), a computer and the phone: the four pools G · E · B · C two by two – „Głowa 51”
 * (the state now), the bar of the pool's colour up to it, the full marker – the state after work, the empty one – at the end of the day, under the bar
 * „▮ po pracy 35  ▯ 22:00 41”; a value at the reserve or below in ochre (D689: the exact value). The bar of a pool is a button: the pointer over it (a
 * computer) or a tap (the phone), Enter or Space – the hint „<pula> – przebieg dnia” (the chart from the check-in to the end of the day, the table of
 * the moments); a computer closes it when the pointer leaves, the phone with a second tap or a tap elsewhere, both with Esc. The pointer over the axis
 * (`axisCursor.ts`: a computer's mouse, a finger held on a block of the phone) gives each band a dark marker of the state at that moment and „o 17:30:
 * 15”, and the line „Kursor na osi: …” / „Przytrzymany blok: …”. Everything is read from `dayCourse` (the one curve of the lanes – T5690); only a view.
 */
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { CHECKIN_ACCEPTED_SHORT } from '@shared/engine/checkin'
import { courseAt, type CourseMoment, type CourseValue, type DayCourse } from '@shared/engine/dayCourse'
import { logicalClock } from '@shared/format'
import type { Pool } from '@shared/model/categories'
import { poolColor, THEME_TOKENS, type Theme } from '@shared/theme'
import { useCompact } from '../../components/compact'
import { Term } from '../../components/Term'
import { cx } from '../../components/ui'
import { Whole } from '../../components/Whole'
import { useEscapeLayer } from '../../lib/escape'
import { useOutsidePointer } from '../../lib/outside'
import { useStickyHead } from '../../lib/stickyHead'
import { useTheme } from '../../store/machine'
import { POOLS } from '../plan/energyDraw'
import type { TimelineItem } from '../plan/Timeline'
import { axisMomentOf, useAxisCursor, type AxisMoment } from './axisCursor'

/** The pools by their names on the bands (as the bar says them – „Bodźce 36”). */
export const BAND_NAME: Record<Pool, string> = { head: 'Głowa', emotions: 'Emocje', senses: 'Bodźce', body: 'Ciało' }
export const COURSE_FOOT = 'było – wyliczone z check-inu, sygnałów i odbytych bloków; prognoza – z planu'
export const TIP_CLOSE_PC = 'Esc zamyka'
export const TIP_CLOSE_PHONE = 'dotknij, by zamknąć'
/** The width of the hint on a computer (the mock-up's 360 px). */
const TIP_W = 360

/**
 * T5711: what the band of a pool shows as its number and bar – today the state now; a day gone by its state at the end of the day (there is no „now”;
 * the end of the day is the last thing known – „było”), else at the chart's end; a day to come – at the chart's start (the assumed check-in, „prognoza”).
 */
export function bandHead(course: DayCourse, pool: Pool): CourseMoment | null {
  const pc = course.pools[pool]
  if (course.when === 'today') return pc.now
  if (course.when === 'past') return pc.dayEnd ?? momentAt(course, pool, course.to)
  return momentAt(course, pool, course.from)
}

const momentAt = (course: DayCourse, pool: Pool, at: number): CourseMoment | null => {
  const v = courseAt(course, at)?.[pool]
  return v ? { at, ...v } : null
}

/** A row of the hint's table: the minute, the value, its words („było · check-in”, „teraz”, „prognoza · koniec pracy · rezerwa”). */
export interface TipRow {
  at: number
  value: number
  low: boolean
  now: boolean
  words: string[]
}

/**
 * T5712: the rows of the hint of a pool – the check-in, 12:00, now, the lowest, the end of work and the end of the day (the mock-up's table), one row a
 * minute, by time. The words: „teraz” at now, else „było” / „prognoza” (T5694, T5696); then „check-in”, „najniższa” (the lowest – not at now), „koniec
 * pracy”, „rezerwa” (at the reserve or below, D689).
 */
export function tipRows(course: DayCourse, pool: Pool): TipRow[] {
  const pc = course.pools[pool]
  const marks: Array<[CourseMoment | null, string | null]> = [
    [pc.checkIn, course.accepted ? CHECKIN_ACCEPTED_SHORT : 'check-in'],
    [pc.noon, null],
    [pc.now, null],
    [pc.min, 'najniższa'],
    [pc.afterWork, 'koniec pracy'],
    [pc.dayEnd, null]
  ]
  const byAt = new Map<number, { m: CourseMoment; extra: string[] }>()
  for (const [m, word] of marks) {
    if (!m) continue
    const row = byAt.get(m.at) ?? { m, extra: [] }
    if (word && !row.extra.includes(word)) row.extra.push(word)
    byAt.set(m.at, row)
  }
  return [...byAt.values()]
    .sort((a, b) => a.m.at - b.m.at)
    .map(({ m, extra }) => {
      const now = course.now != null && m.at === course.now
      const words = [now ? 'teraz' : m.past ? 'było' : 'prognoza', ...extra.filter((w) => !(now && w === 'najniższa')), ...(m.low ? ['rezerwa'] : [])]
      return { at: m.at, value: m.value, low: m.low, now, words }
    })
}

/** T5716: the words of the line over the bands – „Kursor na osi: Sesja NY · koniec o 17:30 · prognoza” (the phone: „Przytrzymany blok: …”). */
export function cursorWords(moment: AxisMoment, values: Record<Pool, CourseValue> | null): { lead: string; title: string | null; at: string; when: string | null } {
  return {
    lead: moment.held ? 'Przytrzymany blok' : 'Kursor na osi',
    title: moment.title,
    at: `${moment.title ? '· koniec ' : ''}o ${logicalClock(moment.minute)}`,
    when: values ? (values.head.past ? 'było' : 'prognoza') : null
  }
}

/** A value's colour as text: ochre at the reserve or below (D1031), else the text's. */
const valueClass = (low: boolean) => (low ? 'text-warn' : 'text-fg')

export function EnergyBands({
  course,
  items,
  rootRef
}: {
  course: DayCourse
  items: readonly Pick<TimelineItem, 'id' | 'endMin' | 'title'>[]
  /** The bands' box – the phone's row of a held block (`HeldPoolsRow`) asks whether it is on the screen. */
  rootRef?: Ref<HTMLDivElement>
}) {
  const compact = useCompact()
  const theme = useTheme()
  const at = useAxisCursor((s) => s.at)
  const moment = axisMomentOf(at, items)
  const values = moment ? courseAt(course, moment.minute) : null
  const [open, setOpen] = useState<Pool | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const tipId = useId()
  useEscapeLayer(open != null, () => setOpen(null))
  useOutsidePointer(open != null, box, () => setOpen(null))
  // T5850: a computer's bands are sticky – the scrolled day knows their height (`--sticky-head`), so the focus, the opening and a drop count the view under them.
  const own = useRef<HTMLDivElement | null>(null)
  useStickyHead(own, !compact)
  const setRoot = useCallback(
    (el: HTMLDivElement | null) => {
      own.current = el
      if (typeof rootRef === 'function') rootRef(el)
      else if (rootRef) rootRef.current = el
    },
    [rootRef]
  )
  const words = moment ? cursorWords(moment, values) : null
  const line = words && (
    <>
      {words.lead}:
      {words.title && (
        <>
          {' '}
          <b className="font-medium text-fg">{words.title}</b>
        </>
      )}{' '}
      <Whole>{words.at}</Whole>
      {words.when && (
        <>
          {' '}
          <Whole>{`· ${words.when}`}</Whole>
        </>
      )}
    </>
  )
  return (
    // T5717: a computer keeps the bands at the top of the scrolled day – the mouse anywhere on the axis below still sees its moment in them; the phone lets them scroll away (its room is the axis' –
    // D1036: they go with the top of the day, T5727; a block held while they are away – `HeldPoolsRow`).
    <div ref={setRoot} className={cx('relative', !compact && 'sticky top-0 z-20 bg-bg pb-1.5')} data-testid="energy-bands" data-when={course.when} data-assumed={course.assumed ? 'true' : undefined}>
      {/* The line of the pointer: a computer keeps its row (the axis under the mouse never moves – T5717), the phone lays it over the row above while held. */}
      {compact ? (
        line && (
          <div className="absolute inset-x-0 bottom-full z-20 truncate bg-bg pb-1 text-[12px] text-muted" data-testid="bands-cursor">
            {line}
          </div>
        )
      ) : (
        <div className="flex h-[18px] items-baseline gap-2 text-[12px] text-muted" data-testid="bands-cursor-row">
          <span className="min-w-0 flex-1 truncate" data-testid={line ? 'bands-cursor' : undefined}>
            {line}
          </span>
          {course.assumed && (
            <span className="shrink-0 text-[11px]" data-testid="bands-assumed">
              <Term id="assumed">przyjęte</Term>
            </span>
          )}
        </div>
      )}
      <div ref={box} className="relative" onMouseLeave={compact ? undefined : () => setOpen(null)}>
        <div className={cx('grid grid-cols-2', compact ? 'gap-x-3 gap-y-1.5' : 'gap-x-3.5 gap-y-1')}>
          {POOLS.map((p, i) => (
            <Band
              key={p}
              pool={p}
              course={course}
              theme={theme}
              cursor={values?.[p] ?? null}
              cursorAt={moment?.minute ?? null}
              open={open === p}
              tipId={tipId}
              onHover={compact ? undefined : () => setOpen(p)}
              onPress={(keyboard) => setOpen(compact || keyboard ? (open === p ? null : p) : p)}
              side={i % 2 === 0 ? 'left' : 'right'}
            />
          ))}
        </div>
        {open && (
          // T5855: the phone's hint says „dotknij, by zamknąć” – a tap on it closes it too (it lies over the axis, the nearest place to tap; D1031 – a tap beside the band).
          <div
            className={cx('absolute top-full z-40 pt-1.5', compact ? 'inset-x-0' : open === 'head' || open === 'senses' ? 'left-0' : 'right-0')}
            style={compact ? undefined : { width: TIP_W, maxWidth: '100%' }}
            onClick={compact ? () => setOpen(null) : undefined}
          >
            <CourseTip id={tipId} course={course} pool={open} theme={theme} compact={compact} />
          </div>
        )}
      </div>
      {compact && course.assumed && (
        <div className="mt-0.5 text-right text-[11px] text-muted" data-testid="bands-assumed">
          <Term id="assumed">przyjęte</Term>
        </div>
      )}
    </div>
  )
}

/**
 * T5716: the moment the bands show, across the axis (`Timeline.cursor.line`): a dashed line in the text's colour with its hour as a chip in the column of hours
 * (the mock-ups bp-2, bp-5); none without a pointer over the axis. Never takes the pointer – the axis under it keeps its clicks, drags and ranges.
 */
export function AxisCursorLine({ y, items }: { y: (min: number) => number; items: readonly Pick<TimelineItem, 'id' | 'endMin' | 'title'>[] }) {
  const at = useAxisCursor((s) => s.at)
  const m = axisMomentOf(at, items)
  if (!m) return null
  return (
    <div className="pointer-events-none absolute right-0 left-0 z-20" style={{ top: y(m.minute) }} data-testid="axis-cursor" data-minute={m.minute}>
      <div className="border-t-[1.5px] border-dashed border-fg" />
      <span className="num absolute top-0 right-full mr-1 -translate-y-1/2 rounded bg-fg px-1 text-[10.5px] leading-[15px] font-medium text-bg">{logicalClock(m.minute)}</span>
    </div>
  )
}

/** One pool: its button (the bar), the number now, the markers, the line under it, the cursor's marker and „o 17:30: 15”. */
function Band({
  pool,
  course,
  theme,
  cursor,
  cursorAt,
  open,
  tipId,
  onHover,
  onPress,
  side
}: {
  pool: Pool
  course: DayCourse
  theme: Theme
  cursor: CourseValue | null
  cursorAt: number | null
  open: boolean
  tipId: string
  onHover?: () => void
  onPress: (keyboard: boolean) => void
  side: 'left' | 'right'
}) {
  const pc = course.pools[pool]
  const head = bandHead(course, pool)
  const after = pc.afterWork
  const end = pc.dayEnd
  const pct = (v: number) => `${Math.min(100, Math.max(0, v))}%`
  // T5854: „o 17:30: 15” that does not fit beside „Głowa 100” (a text of 130 % on a narrow phone) – only the value; the line over the bands says the hour.
  // Measured with the whole words each new moment (a wrap would move the axis under a held finger).
  const row = useRef<HTMLSpanElement>(null)
  const [shortAt, setShortAt] = useState<number | null>(null)
  const short = cursorAt != null && shortAt === cursorAt
  useLayoutEffect(() => {
    const el = row.current
    if (cursorAt != null && !short && el && el.scrollWidth > el.clientWidth) setShortAt(cursorAt)
  }, [cursorAt, cursor?.value, short])
  return (
    // T5853: the name a reader hears is the button's words (no `aria-label` over them – „po pracy 35”, „22:00 41”, „o 17:30: 15” too); the open hint describes it.
    <button
      type="button"
      className={cx('-mx-1.5 block min-w-0 rounded-lg px-1.5 py-1 text-left', open ? 'bg-accent-soft outline-2 outline-accent' : 'hover:bg-hover')}
      aria-expanded={open}
      aria-controls={open ? tipId : undefined}
      aria-describedby={open ? tipId : undefined}
      data-side={side}
      // T5851: a move of the mouse opens the hint, not its entry – content scrolled under a resting mouse (a focus, a scroll) opens nothing (its Esc would close it first).
      onMouseMove={onHover}
      onClick={(e) => onPress(e.detail === 0)}
      data-testid={`band-${pool}`}
    >
      <span ref={row} className="flex items-baseline justify-between gap-2 text-[12px]" data-testid={`band-${pool}-row`}>
        <Whole className="font-medium text-fg" data-testid={`band-${pool}-head`}>
          {BAND_NAME[pool]} <span className={cx(head?.low && 'text-warn')}>{head ? head.value : '—'}</span>
        </Whole>
        {cursor && cursorAt != null && (
          <Whole className={cx(cursor.low ? 'text-warn' : 'text-muted')} data-testid={`band-${pool}-at`} data-short={short ? 'true' : undefined}>
            {short ? <span className="sr-only">o {logicalClock(cursorAt)}: </span> : <>o {logicalClock(cursorAt)}: </>}
            <b className={cx('font-medium', valueClass(cursor.low))}>{cursor.value}</b>
          </Whole>
        )}
      </span>
      <span className="relative mt-1 block h-[6px] rounded-[3px] bg-line" data-testid={`band-${pool}-track`}>
        {head && <span className="absolute inset-y-0 left-0 rounded-[3px]" style={{ width: pct(head.value), background: poolColor(pool, theme) }} data-testid={`band-${pool}-bar`} data-value={head.value} />}
        {after && <span className="absolute -top-[3px] -bottom-[3px] -ml-px w-[2px] bg-fg" style={{ left: pct(after.value) }} data-testid={`band-${pool}-after-mark`} />}
        {end && <span className="absolute -top-[3px] -bottom-[3px] -ml-[3px] w-[7px] rounded-[2px] border-[1.5px] border-fg bg-panel" style={{ left: pct(end.value) }} data-testid={`band-${pool}-end-mark`} />}
        {cursor && <span className="absolute -top-[5px] -bottom-[5px] -ml-[2px] w-[5px] rounded-[2px] bg-fg" style={{ left: pct(cursor.value) }} data-testid={`band-${pool}-cursor`} />}
      </span>
      <span className="mt-[5px] flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-muted">
        {after && (
          <Whole className={cx(after.low && 'text-warn')} data-testid={`band-${pool}-after`} data-low={after.low ? 'true' : undefined}>
            <i className="mr-1 inline-block h-[10px] w-[3px] bg-fg align-[-1px]" aria-hidden="true" />
            po pracy <b className={cx('font-medium', valueClass(after.low))}>{after.value}</b>
          </Whole>
        )}
        {end && (
          <Whole className={cx(end.low && 'text-warn')} data-testid={`band-${pool}-end`} data-low={end.low ? 'true' : undefined}>
            <i className="mr-1 inline-block h-[10px] w-[7px] rounded-[2px] border-[1.5px] border-fg align-[-1px]" aria-hidden="true" />
            {logicalClock(end.at)} <b className={cx('font-medium', valueClass(end.low))}>{end.value}</b>
          </Whole>
        )}
      </span>
      <span className="sr-only"> – przebieg dnia</span>
    </button>
  )
}

/** The hint „<pula> – przebieg dnia”: the chart, the hours under it, the table of the moments, the footnote. */
function CourseTip({ id, course, pool, theme, compact }: { id: string; course: DayCourse; pool: Pool; theme: Theme; compact: boolean }) {
  const rows = tipRows(course, pool)
  return (
    <div id={id} role="tooltip" className="rounded-lg border border-accent bg-panel px-3 py-2.5" data-testid="band-tip" data-pool={pool}>
      <div className="mb-1.5 flex items-baseline gap-2 text-[12.5px]">
        <b className="flex-1 font-medium text-fg" data-testid="band-tip-title">
          {BAND_NAME[pool]} – przebieg dnia
        </b>
        <span className="text-[11.5px] whitespace-nowrap text-muted">{compact ? TIP_CLOSE_PHONE : TIP_CLOSE_PC}</span>
      </div>
      <CourseChart course={course} pool={pool} theme={theme} height={compact ? 40 : 52} />
      <HourTicks from={course.from} to={course.to} every={compact ? 240 : 120} />
      <div className="mt-2 grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-3 gap-y-[3px] text-[12px]" data-testid="band-tip-rows">
        {rows.map((r) => (
          <TipLine key={r.at} row={r} />
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted" data-testid="band-tip-foot">
        {COURSE_FOOT}
      </p>
    </div>
  )
}

function TipLine({ row }: { row: TipRow }): ReactNode {
  return (
    <>
      <span className="num text-muted">{logicalClock(row.at)}</span>
      <b className={cx('num text-right font-medium', valueClass(row.low))} data-testid={`band-tip-value-${row.at}`}>
        {row.value}
      </b>
      {/* T5857: one colour class – with both, Tailwind's order made `text-muted` win and „teraz” was not marked. */}
      <span className={row.now ? 'font-medium text-fg' : 'text-muted'} data-testid={`band-tip-words-${row.at}`}>
        {row.words.map((w, k) => (
          <span key={w}>
            {k > 0 && ' · '}
            <Whole>{w}</Whole>
          </span>
        ))}
      </span>
    </>
  )
}

/**
 * The chart of a pool (the mock-up's `sparkSvg`): from the check-in to the end of the day, the solid line – „było” (the area under it faint), the dashed
 * one – the forecast from the point now on, the vertical – now (the accent, D1030), the horizontal dashed – the reserve (ochre), the short stroke – the
 * lowest.
 */
function CourseChart({ course, pool, theme, height: H }: { course: DayCourse; pool: Pool; theme: Theme; height: number }) {
  const W = 300
  const span = Math.max(1, course.to - course.from)
  const x = (m: number) => (((m - course.from) / span) * W).toFixed(1)
  const y = (v: number) => (H - 2 - (Math.min(100, Math.max(0, v)) / 100) * (H - 4)).toFixed(1)
  const pc = course.pools[pool]
  const col = poolColor(pool, theme)
  const t = THEME_TOKENS[theme]
  const past = pc.points.filter((p) => p.past)
  const last = past[past.length - 1]
  const future = [...(last ? [last] : []), ...pc.points.filter((p) => !p.past)]
  const pts = (list: typeof pc.points) => list.map((p) => `${x(p.at)},${y(p.value)}`).join(' ')
  return (
    <svg className="block w-full rounded-[3px]" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} aria-hidden="true" data-testid="band-tip-chart">
      {/* T5856: the hint's own ground (`--color-panel`, dimmed by the brightness in the dark mode) – never the raw token, a lighter box at 50 %. */}
      <rect width={W} height={H} className="fill-panel" data-testid="band-tip-ground" />
      <line x1={0} x2={W} y1={y(pc.reserve)} y2={y(pc.reserve)} stroke={t.warn} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" data-testid="band-tip-reserve" />
      {past.length > 1 && <polygon points={`${x(past[0]!.at)},${H} ${pts(past)} ${x(last!.at)},${H}`} fill={col} opacity={0.16} />}
      {past.length > 1 && <polyline points={pts(past)} fill="none" stroke={col} strokeWidth={2} vectorEffect="non-scaling-stroke" data-testid="band-tip-past" />}
      {future.length > 1 && <polyline points={pts(future)} fill="none" stroke={col} strokeWidth={2} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" data-testid="band-tip-forecast" />}
      {course.now != null && <line x1={x(course.now)} x2={x(course.now)} y1={0} y2={H} stroke={t.accent} strokeWidth={1.5} vectorEffect="non-scaling-stroke" data-testid="band-tip-now" />}
      {pc.min && <line x1={x(pc.min.at)} x2={x(pc.min.at)} y1={(+y(pc.min.exact) - 4).toFixed(1)} y2={(+y(pc.min.exact) + 4).toFixed(1)} stroke={t.fg} strokeWidth={2} vectorEffect="non-scaling-stroke" data-testid="band-tip-min" />}
    </svg>
  )
}

/** The full hours under the chart, every `every` minutes (a computer 2 h, the phone 4 h), at their places. */
function HourTicks({ from, to, every }: { from: number; to: number; every: number }) {
  const span = Math.max(1, to - from)
  const ticks: number[] = []
  for (let m = Math.ceil(from / every) * every; m <= to; m += every) ticks.push(m)
  return (
    <div className="relative h-[14px] text-[10.5px] text-muted" aria-hidden="true">
      {ticks.map((m) => (
        <span key={m} className="num absolute -translate-x-1/2" style={{ left: `${((m - from) / span) * 100}%` }}>
          {Math.floor(m / 60) % 24}
        </span>
      ))}
    </div>
  )
}
