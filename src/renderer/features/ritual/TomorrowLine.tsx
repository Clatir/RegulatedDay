/**
 * D1112: tomorrow in one line at the foot of the ritual's card – „Jutro cz 24.12 · [Zwykły ▾] · pobudka [07:00] · pierwszy stały blok 08:00 · 9 bloków” –
 * the day as „Otwórz jutro” would show it. The type and the wake change right there, written as everywhere (`setDayType`, `setDayWake`: the morning's
 * blocks move, tonight's bedtime is counted again), each with „Cofnij”. The phone has it in three rows. Closing the day from the bar shows no card and no
 * line (D1067).
 */
import { useRef, useState } from 'react'
import { plannedStartMin } from '@shared/engine/planEdit'
import { countLabel, logicalClock } from '@shared/format'
import { DAY_TYPES, DAY_TYPE_NAMES, RANGES, type DayTypeId } from '@shared/model/settings'
import type { PlanBlock } from '@shared/model/plan'
import { shortDay } from '@shared/quickDates'
import { useCompact } from '../../components/compact'
import { ContextMenu, menuPoint } from '../../components/ContextMenu'
import { TimeField } from '../../components/fields'
import { cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { dayTypeNow, dayUsable, useDay, type DayModel } from '../../store/day'
import { openDay } from '../../store/ui'
import { setDayWake } from '../today/dayActions'
import { setDayType } from '../today/dayTypeEdit'

/** The hour of the plan's first fixed block (one after another block – where that one ends); null – none. */
export function firstFixedAt(plan: readonly PlanBlock[]): number | null {
  const starts = plan.flatMap((b) => (b.fixed ? [plannedStartMin(b, plan)] : [])).filter((m) => m != null)
  return starts.length ? Math.min(...starts) : null
}

const TYPE_BUTTON = '[data-testid="ritual-tomorrow-type"]'

export function TomorrowLine({ date, today }: { date: string; today: string }) {
  const compact = useCompact()
  const counted = useDay(date)
  const model = counted && dayUsable(counted.data) ? counted : null
  const open = (
    <button type="button" className="btn ml-auto h-[24px] px-2 text-[12px]" onClick={() => openDay(date)} data-testid="ritual-tomorrow">
      Otwórz jutro
    </button>
  )
  const day = <span className="font-medium">Jutro {shortDay(date, today)}</span>
  // Not read (yet), or its file is not readable now: the day by its name alone – no numbers that nobody counted.
  if (!model)
    return (
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[12.5px]" data-testid="ritual-tomorrow-line">
        {day}
        {open}
      </div>
    )
  const fixed = firstFixedAt(model.ctx.plan)
  const first = fixed != null && `pierwszy stały blok ${logicalClock(fixed)}`
  const count = countLabel(model.ctx.plan.length, 'blok', 'bloki', 'bloków')
  const edits = <TomorrowEdits model={model} />
  if (compact)
    return (
      <div className="flex flex-col gap-2 border-t border-line pt-2 text-[12.5px]" data-testid="ritual-tomorrow-line">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {day} · {count}
          </span>
          {open}
        </div>
        <div className="flex flex-wrap items-center gap-2">{edits}</div>
        {first && <span className="text-muted">{first}</span>}
      </div>
    )
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-line pt-2 text-[12.5px]" data-testid="ritual-tomorrow-line">
      {day}
      {edits}
      <span className="text-muted">
        {first && `${first} · `}
        {count}
      </span>
      {open}
    </div>
  )
}

/** The type and the wake of tomorrow, changed where they stand. */
function TomorrowEdits({ model }: { model: DayModel }) {
  const compact = useCompact()
  const { date, snapshot } = model
  const raw = model.data.dayFile
  const type = dayTypeNow(model)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [busy, run] = useBusy()
  const pick = (t: DayTypeId) => t !== type && void run(() => setDayType(date, raw, t, 'jutro'))
  // As the field of „Dziś”: the type's own wake, with none of the day's, is none.
  const wake = (v: number) => void setDayWake([date], () => raw, v === snapshot.wakeMin && !model.dayFile?.wakeMin ? null : v, { [date]: { snapshot, keep: new Set() } }, undefined, 'jutro')
  // Enter in the field: the focus to the card – its keys go on (Ctrl+Enter – „Zamknij dzień”).
  const label = useRef<HTMLLabelElement>(null)
  const toCard = () => label.current?.closest<HTMLElement>('[data-testid="ritual"]')?.focus({ preventScroll: true })
  return (
    <>
      <button type="button" className="btn h-[24px] px-2 text-[12px]" aria-haspopup="menu" aria-expanded={menu != null} aria-label={`Typ dnia jutro: ${DAY_TYPE_NAMES[type]}`} aria-busy={busy || undefined} onClick={(e) => setMenu(menu ? null : menuPoint(null, e.currentTarget))} data-testid="ritual-tomorrow-type">
        {DAY_TYPE_NAMES[type]} ▾
      </button>
      {/* The phone: the field is 34 px („Gęsta”), its label's 44 px take the tap. */}
      <label ref={label} className={cx('flex items-center gap-1.5 text-muted', compact && 'min-h-11')}>
        pobudka
        <TimeField value={model.ctx.wakeMin} range={RANGES.wakeMin} onCommit={wake} onEnter={compact ? undefined : toCard} shellClassName="w-[76px]" aria-label="Pobudka jutro" data-testid="ritual-tomorrow-wake" />
      </label>
      {menu && (
        <ContextMenu
          title="Typ dnia jutro"
          at={menu}
          keep={TYPE_BUTTON}
          onClose={() => setMenu(null)}
          items={DAY_TYPES.map((t) => ({ label: DAY_TYPE_NAMES[t], check: t === type ? 'all' : undefined, onPick: () => pick(t), testId: `ritual-tomorrow-type-${t}` }))}
          testId="ritual-tomorrow-types"
        />
      )}
    </>
  )
}
