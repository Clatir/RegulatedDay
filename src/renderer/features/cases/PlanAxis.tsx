/**
 * The small axis of the day under the fields of „Zaplanuj…” (D658) – only to look at, a horizontal band of the whole day (T3061: not
 * `Timeline` nor `DayGrid` – a vertical axis of 1.1 px a minute, with their drags, menus and panels, would not fit a form): the day's blocks in
 * the colours of their categories (one in the background – a thin lane under them), its free gaps (D624) – the places of D659's buttons marked
 * in them –, the shadow of the sprawa (of a group – each one after another) where it would stand at the day and the hour of the fields, the
 * blocks it pushes apart at their new places with their old places dashed (`planPreview.ts` – the write's own count, T3060). A click on a
 * gap puts the hour of that point into the field (`onPick`, as typed – nothing is planned until „Zaplanuj” / „Postaw na osi”); on a block
 * (one moved over the gap and the shadow too – T3072), outside a gap or on a place gone by – nothing. A shadow on a block it cannot push is
 * rose, never refused (D72). A day not read yet – „Liczę dzień…”, one that cannot be read (its log not known, its read failed – T3073) – its
 * line, no axis guessed (T3065).
 */
import { useMemo, useRef, type MouseEvent } from 'react'
import { groupBlockMinutes } from '@shared/engine/casesGroup'
import type { SlotsFound } from '@shared/engine/gapSlots'
import { logicalClock } from '@shared/format'
import type { RequestRecord } from '@shared/model/requests'
import { blockEdgeDim, blockFill, blockFillDim } from '@shared/theme'
import { cx } from '../../components/ui'
import { useNow } from '../../lib/clock'
import { useData } from '../../store/data'
import { dayUsable, type DayModel } from '../../store/day'
import { useMachine } from '../../store/machine'
import type { BlockSpan } from '../plan/Timeline'
import { minuteUp, searchStep, slotGone } from './gapSlots'
import { AXIS_COUNTING_TEXT, AXIS_UNREADABLE_TEXT, axisGaps, axisPreview, coveredAt, gapStartAt, plannedOf, previewText, type AxisTile, type Planned } from './planPreview'

/**
 * The count of a preview, never the form's end: a record the count cannot make a block of – no shadow (T3066); the failure goes to `said`,
 * a count that went well to `well` (T3075: the console of a development build, once till the same count goes well again).
 */
function safely<T>(count: () => T, say: { said: (e: unknown) => void; well: () => void }): T | null {
  try {
    const out = count()
    say.well()
    return out
  } catch (e) {
    say.said(e)
    return null
  }
}

export function PlanAxis({
  model,
  failed = false,
  date,
  today,
  records,
  startMin,
  lengthMin,
  group = false,
  slots,
  onPick,
  className
}: {
  /** The day of the field „Dzień” as `useDay` counts it (null – not read yet). */
  model: DayModel | null
  /**
   * The last read of the day failed (`useDayCount`, T3073): it cannot be read now – never „being read”, and never the day read before shown
   * as if it were now's (T3078).
   */
  failed?: boolean
  date: string
  today: string
  /** The sprawy planned, in their order (a group: the ones „Zaplanuj” puts on the axis). */
  records: readonly RequestRecord[]
  /** The hour of the field (typed or proposed); null – none yet: no shadow. */
  startMin: number | null
  /** One sprawa's length typed (D464); left out – its estimate. */
  lengthMin?: number
  group?: boolean
  /** The places of D659's buttons – the ones of this day are marked on the axis. */
  slots?: SlotsFound | null
  onPick: (startMin: number) => void
  className?: string
}) {
  const now = useNow(30_000)
  const rd = useData((s) => s.rd)
  const routines = useData((s) => s.routines)
  const requests = useData((s) => s.requests)
  const brightness = useMachine((s) => s.prefs.brightness)
  const ready = !failed && model && model.date === date && dayUsable(model.data) ? model : null
  // The sprawy by what makes their blocks (a new array each draw of the form must not count the day again).
  const what = records.map((r) => [r.id, r.kind, r.estimateMin, r.categoryId, r.day, r.block, r.title].join(':')).join('|')
  const latest = useRef(records)
  latest.current = records
  // T3075: a failed count said once for the same sprawy, day and count – not at each count of the day again (every 30 s), nor when another
  // day or count failed between; the same count gone well forgets it (a failure after it is said again, the set never grows for ever).
  const warned = useRef(new Set<string>())
  const said = (count: string) => {
    const key = `${count}#${date}#${what}`
    return {
      said: (e: unknown) => {
        if (warned.current.has(key)) return
        warned.current.add(key)
        if (import.meta.env?.DEV) console.warn('oś dnia pod „Zaplanuj…”: liczenie podglądu nie powiodło się', e)
      },
      well: () => void warned.current.delete(key)
    }
  }
  const names = useMemo(() => (ready ? { rd, settings: ready.state.settings, routines, requests } : null), [ready, rd, routines, requests])
  const planned: Planned | null = useMemo(() => (ready && startMin != null ? safely(() => plannedOf(ready, today, latest.current, startMin, { group, ...(lengthMin != null ? { lengthMin } : {}) }), said('plan')) : null), [ready, today, what, startMin, group, lengthMin])
  // The gaps from now on: counted again at each point of the grid of 5 min (as the search of D659).
  const step = searchStep(now)
  const gaps = useMemo(() => (ready ? (safely(() => axisGaps(ready, latest.current, today, Date.now()), said('gaps')) ?? []) : []), [ready, today, what, step])
  const preview = useMemo(() => (ready && names ? safely(() => axisPreview(ready, today, names, planned, gaps, now), said('axis')) : null), [ready, today, names, planned, gaps, now])
  if (failed) return <AxisNote text={AXIS_UNREADABLE_TEXT} className={className} />
  if (!model || model.date !== date) return <AxisNote text={AXIS_COUNTING_TEXT} className={className} />
  if (!ready) return <AxisNote text={AXIS_UNREADABLE_TEXT} className={className} />
  // A count that failed (T3066): no axis rather than a wrong one – the fields and the buttons stay.
  if (!preview) return null
  const span = Math.max(1, preview.to - preview.from)
  const x = (m: number) => `${((Math.min(preview.to, Math.max(preview.from, m)) - preview.from) / span) * 100}%`
  const w = (s: BlockSpan) => `${(Math.max(0, Math.min(preview.to, s.endMin) - Math.max(preview.from, s.startMin)) / span) * 100}%`
  const total = planned ? planned.blocks.reduce((sum, b) => sum + b.durationMin, 0) : (lengthMin ?? groupBlockMinutes(records))
  const marked = (slots?.slots ?? []).filter((s) => s.date === date && !slotGone(s, today, now))
  const pick = (gap: BlockSpan, e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    // The keyboard (a click without a point) – the gap's beginning; the mouse – the minute under it.
    const keyboard = e.detail === 0 || rect.width <= 0
    const min = keyboard ? gap.startMin : gap.startMin + ((e.clientX - rect.left) / rect.width) * (gap.endMin - gap.startMin)
    // T3072: the mouse on a block moved there or on a shadow – a click on a block, nothing.
    if (!keyboard && coveredAt(preview, min)) return
    const at = gapStartAt(gap, min, total, date === today ? minuteUp(today, Date.now()) : Number.NEGATIVE_INFINITY)
    if (at != null) onPick(at)
  }
  const hours: number[] = []
  // Every second hour, inside the band (a label on its very edge would be cut in half).
  for (let h = Math.floor(preview.from / 120) * 120 + 120; h < preview.to; h += 120) hours.push(h)
  const tile = (t: AxisTile) => (
    <div
      key={t.id}
      className={cx('pointer-events-none absolute overflow-hidden rounded-[2px] border-l-2', t.background ? 'bottom-[2px] h-[5px]' : 'top-[4px] h-[22px]', t.gone ? 'border border-dashed bg-transparent' : t.was && 'border border-dashed', t.supposed && 'border border-dashed')}
      style={{ left: x(t.startMin), width: w(t), minWidth: 2, background: t.gone ? 'transparent' : t.dim && !t.supposed ? blockFillDim(t.color, brightness) : blockFill(t.color, brightness), borderColor: t.dim && !t.supposed ? blockEdgeDim(t.color) : t.color }}
      title={t.gone ? `${t.title} – zejdzie z osi` : t.was ? `${t.title}: ${logicalClock(t.was.startMin)} → ${logicalClock(t.startMin)}` : `${t.title} ${logicalClock(t.startMin)}–${logicalClock(t.endMin)}`}
      data-testid="plan-axis-block"
      data-id={t.id}
      data-start={t.startMin}
      data-end={t.endMin}
      {...(t.was ? { 'data-was-start': t.was.startMin, 'data-was-end': t.was.endMin } : {})}
      {...(t.gone ? { 'data-gone': 'true' } : {})}
    />
  )
  const text = previewText(preview)
  return (
    <div className={cx('flex min-w-0 flex-col gap-0.5', className)} data-testid="plan-axis" data-date={preview.date} data-from={preview.from} data-to={preview.to}>
      <div className="relative h-[32px] overflow-hidden rounded-[3px] border border-line bg-bg" aria-label={`Oś dnia ${logicalClock(preview.from)}–${logicalClock(preview.to)}`}>
        {preview.nowMin != null && preview.nowMin > preview.from && <div className="pointer-events-none absolute top-0 bottom-0 left-0 bg-black/25" style={{ width: x(preview.nowMin) }} aria-hidden="true" />}
        {preview.gaps.map((g) => (
          <button
            // By its end (T3076): today its start follows the clock – the same button stays (the focus with it).
            key={`gap-${g.endMin}`}
            type="button"
            className="absolute top-[2px] bottom-[2px] cursor-pointer rounded-[2px] border border-sea/40 bg-sea-soft hover:bg-sea/30 focus-visible:bg-sea/30"
            style={{ left: x(g.startMin), width: w(g) }}
            onClick={(e) => pick(g, e)}
            aria-label={`Wolne ${logicalClock(g.startMin)}–${logicalClock(g.endMin)}`}
            title={`Wolne ${logicalClock(g.startMin)}–${logicalClock(g.endMin)} – kliknij, by wpisać godzinę`}
            data-testid="plan-axis-gap"
            data-start={g.startMin}
            data-end={g.endMin}
          />
        ))}
        {marked.map((s) => (
          <div key={`slot-${s.startMin}`} className="pointer-events-none absolute top-[2px] h-[3px] rounded-full bg-lamp" style={{ left: x(s.startMin), width: w(s) }} aria-hidden="true" data-testid="plan-axis-slot" data-start={s.startMin} />
        ))}
        {preview.tiles.filter((t) => t.was).map((t) => (
          <div key={`was-${t.id}`} className="pointer-events-none absolute top-[4px] h-[22px] rounded-[2px] border border-dashed" style={{ left: x(t.was!.startMin), width: w(t.was!), borderColor: blockEdgeDim(t.color) }} aria-hidden="true" data-testid="plan-axis-was" data-of={t.id} data-start={t.was!.startMin} data-end={t.was!.endMin} />
        ))}
        {preview.tiles.map(tile)}
        {preview.shadows.map((s, k) => (
          <div
            key={`shadow-${k}`}
            className={cx('pointer-events-none absolute top-[2px] z-10 h-[26px] rounded-[2px] border-2 border-dashed', s.clash ? 'border-rose bg-rose-soft' : 'border-lamp bg-lamp/20')}
            style={{ left: x(s.startMin), width: w(s), minWidth: 3 }}
            title={`${s.title} ${logicalClock(s.startMin)}–${logicalClock(s.endMin)}${s.clash ? ` · nachodzi na „${s.clash}”` : ''}`}
            data-testid="plan-axis-shadow"
            data-start={s.startMin}
            data-end={s.endMin}
            data-clash={s.clash ? 'true' : 'false'}
          />
        ))}
        {preview.nowMin != null && preview.nowMin >= preview.from && preview.nowMin <= preview.to && <div className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-fg" style={{ left: x(preview.nowMin) }} aria-hidden="true" />}
      </div>
      <div className="num relative h-[12px] text-[10px] leading-[12px] text-muted" aria-hidden="true">
        {hours.map((h) => (
          <span key={h} className="absolute -translate-x-1/2" style={{ left: x(h) }}>
            {Math.floor(h / 60) % 24}
          </span>
        ))}
      </div>
      {text && (
        <span className="text-[11.5px] text-muted" data-testid="plan-axis-text">
          {text}
        </span>
      )}
    </div>
  )
}

function AxisNote({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cx('text-[11.5px] text-muted', className)} data-testid="plan-axis-note">
      {text}
    </span>
  )
}
