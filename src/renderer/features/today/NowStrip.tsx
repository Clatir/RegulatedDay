/**
 * The strip „Teraz” over the axis of „Dziś” (D1030, T5720–T5723; like „Na dziś zostało” of FI): three cells on the accent's soft ground – „Teraz” (the block
 * running in front and „zostało N min”), „Do końca pracy” (the minutes to the forecast end of work; „—” without one – T5692), „Najniższa prognoza” („Bodźce
 * 15 o 17:30”, ochre at the reserve or below – D689). Today and on a computer only (the phone has its bar at the top – the mock-up bp-3); the third cell
 * only with the energy (the module on – `dayCourse`). Only words: it changes nothing.
 */
import type { DayCourse } from '@shared/engine/dayCourse'
import { timerNow } from '@shared/engine/timer'
import { durationLabel, logicalClock } from '@shared/format'
import { cx } from '../../components/ui'
import { Whole } from '../../components/Whole'
import type { DayModel } from '../../store/day'
import type { TimelineItem } from '../plan/Timeline'
import { BAND_NAME } from './EnergyBands'

/** What the strip says (pure – `tests/web/now-strip.test.ts`). */
export interface NowStripView {
  /** The block in front: its name and the minutes to its planned end (negative – past it); null – nothing runs. */
  now: { title: string; leftMin: number } | null
  /** Nothing runs: the next block of the axis from now – its start and name (null – none). */
  next: { at: number; title: string } | null
  /** „Do końca pracy” – the minutes left (null – „—”). */
  workLeftMin: number | null
  /** „Najniższa prognoza” – null: no energy (the cell is not shown) or no curve from now. */
  lowest: { text: string; at: number; low: boolean } | null
  /** The energy is on (the third cell stands). */
  energy: boolean
}

/**
 * T5721: the strip of `model` at the axis' now (`nowAt`, logical minute). „Teraz” – the timer's block in front (`timerNow`, the one the bar shows), its minutes
 * to the planned end in real minutes (the grid's – a day of 23/25 h); nothing in front – the next tile of the axis that starts after now (not dimmed, not in the
 * background); a block off the axis (begun outside the plan) – its name by `nameOf`. „Do końca pracy” – `course.workEnd` (T5692); without the energy the same rule from the day (the end of work ahead of now). „Najniższa
 * prognoza” – `course.lowest` (T5693).
 */
export function nowStripOf(model: Pick<DayModel, 'state'>, items: readonly TimelineItem[], nowAt: number, course: DayCourse | null, nameOf: (id: string) => string): NowStripView {
  const s = model.state
  const t = timerNow(s)
  const front = t.fg ? items.find((i) => i.id === t.fg!.info.id) : undefined
  const now = t.fg ? { title: front?.title ?? nameOf(t.fg.info.id), leftMin: t.fg.plannedEnd - s.now } : null
  const ahead = now ? undefined : [...items].filter((i) => i.startMin > nowAt && !i.dim && !i.background).sort((a, b) => a.startMin - b.startMin)[0]
  const workIdx = s.noWorkDay ? null : s.forecastWorkEnd
  const workLeftMin = course ? (course.workEnd?.leftMin ?? null) : workIdx != null && workIdx > s.now ? workIdx - s.now : null
  const lowest = course?.lowest ? { text: `${BAND_NAME[course.lowest.pool]} ${course.lowest.value} o ${logicalClock(course.lowest.at)}`, at: course.lowest.at, low: course.lowest.low } : null
  return { now, next: ahead ? { at: ahead.startMin, title: ahead.title } : null, workLeftMin, lowest, energy: course != null }
}

/** „zostało 40 min” – past the planned end „40 min ponad plan”. */
export const leftText = (leftMin: number): string => (leftMin >= 0 ? `zostało ${durationLabel(leftMin)}` : `${durationLabel(-leftMin)} ponad plan`)

export function NowStrip({ view }: { view: NowStripView }) {
  return (
    <div className={cx('grid gap-px overflow-hidden rounded-lg bg-tint', view.energy ? 'grid-cols-[1.25fr_1fr_1fr]' : 'grid-cols-[1.25fr_1fr]')} data-testid="now-strip">
      <div className="min-w-0 px-2.5 py-2">
        <small className="mb-[3px] block text-[11.5px] leading-tight text-muted">Teraz</small>
        {view.now ? (
          <>
            <div className="truncate text-[15px] leading-tight font-medium text-fg" data-testid="now-strip-block">
              {view.now.title}
            </div>
            <small className="mt-0.5 block text-[11.5px] leading-tight text-muted" data-testid="now-strip-left">
              <Whole>{leftText(view.now.leftMin)}</Whole>
            </small>
          </>
        ) : (
          <>
            <div className="text-[15px] leading-tight font-medium text-fg" data-testid="now-strip-block">
              nic nie trwa
            </div>
            {view.next && (
              <small className="mt-0.5 block truncate text-[11.5px] leading-tight text-muted" data-testid="now-strip-next">
                <Whole>{`dalej ${logicalClock(view.next.at)}`}</Whole> · {view.next.title}
              </small>
            )}
          </>
        )}
      </div>
      <div className="min-w-0 px-2.5 py-2">
        <small className="mb-[3px] block text-[11.5px] leading-tight text-muted">Do końca pracy</small>
        <div className="text-[20px] leading-tight font-medium text-fg" data-testid="now-strip-work">
          {view.workLeftMin != null ? <Whole>{durationLabel(view.workLeftMin)}</Whole> : '—'}
        </div>
      </div>
      {view.energy && (
        <div className="min-w-0 px-2.5 py-2">
          <small className="mb-[3px] block text-[11.5px] leading-tight text-muted">Najniższa prognoza</small>
          <div className={cx('text-[15px] leading-tight font-medium', view.lowest?.low ? 'text-warn' : 'text-fg')} data-testid="now-strip-lowest" data-low={view.lowest?.low ? 'true' : undefined}>
            {view.lowest ? <Whole>{view.lowest.text}</Whole> : '—'}
          </div>
        </div>
      )}
    </div>
  )
}
