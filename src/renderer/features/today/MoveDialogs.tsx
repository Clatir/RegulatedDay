/**
 * „Przenieś na…” (a block to another day: its id stays, one move more – spec „Przeniesienie”) and „Skopiuj ten dzień
 * do…” (the plan of this day to the days you mark in the window of days `DaysDialog` – the same as „Zastosuj do…” of a template; spec „Szablony dnia …, kopiowanie dnia”).
 */
import { useState } from 'react'
import { blockName, type Names } from '@shared/blockName'
import { judgeGroup } from '@shared/engine/groupEdit'
import { parkedItems, type ParkedItem } from '@shared/engine/parked'
import { durationLabel, logicalClock, plDate, plDateWithWeekday } from '@shared/format'
import { shortDay } from '@shared/quickDates'
import type { PlanBlock } from '@shared/model/plan'
import { addDays } from '@shared/time/zone'
import { Dialog } from '../../components/Dialog'
import { DateField } from '../../components/fields'
import type { DayModel } from '../../store/day'
import { isSaved } from '../../store/data'
import { useBusy } from '../../lib/busy'
import { DaysDialog } from '../calendar/DaysDialog'
import { monthOf } from '../calendar/MonthGrid'
import { APPLY_DAYS_MAX } from '../templates/applyDays'
import { tellMoved } from '../week/weekActions'
import { copyDayTo, moveDayBlock } from './dayActions'
import { moveParkedRest } from './parkedActions'

/** The shortcuts of „Przenieś na…” (A6): counted from today (the logical day of the clock), never from the day shown; each says its weekday and date. */
const SHORTCUTS = [
  { n: 1, word: 'Jutro' },
  { n: 2, word: 'Pojutrze' },
  { n: 7, word: 'Za tydzień' }
] as const

/** A shortcut that points at the day shown or at a day gone by is disabled – the reason is its tooltip (D72: nothing is hidden or refused silently). */
export function moveShortcuts(viewed: string, today: string): Array<{ date: string; label: string; disabled?: string }> {
  return SHORTCUTS.map(({ n, word }) => {
    const date = addDays(today, n)
    const disabled = date === viewed ? 'To jest oglądany dzień.' : date < today ? 'Ten dzień już minął.' : undefined
    return { date, label: `${word} (${shortDay(date, today)})`, ...(disabled ? { disabled } : {}) }
  })
}

/** D1049: a block of the list „Zaparkowane” not begun goes to the target day's axis – not to its list – at its hour, one move more. */
export function parkedMoveText(block: PlanBlock, to: string): string {
  const at = block.startMin != null ? ` o ${logicalClock(block.startMin)}` : ' na swoim miejscu w planie'
  return `Blok stanie na osi dnia ${plDateWithWeekday(to)}${at} i dostanie licznik przeniesień +1 (przeniesiony ${block.moves + 1}×).`
}

/**
 * A block of the panel to day `to`, as „Przenieś na…” moves it (the window and the phone's „Na jutro”, D1101): the line „Przeniesiono: …
 * · Cofnij”. false – not saved (the window stays, the toast says why).
 */
export async function moveBlockTo(model: DayModel, block: PlanBlock, names: Names, to: string): Promise<boolean> {
  const rest = restOfListed(model, block)
  if (rest) return moveParkedRest(model, rest, to, blockName(block, names))
  // The blocks anchored to it go with it, one that stays is said – the day counted in the turn of the write (D424, D426,
  // T964); the day as the window sees it stands in only for a day that cannot be counted then.
  const r = await moveDayBlock(model.date, model.data.dayFile, model.ctx.plan, block, to, null, true, { name: blockName(block, names), names, seen: model })
  if (!isSaved(r.out)) return false
  if (r.push) tellMoved(r.push)
  return true
}

/**
 * D1101: the day „Na jutro” of the phone's sheet footer moves the block to – tomorrow of the clock; null – no such button: the block is
 * on that day already, or „Na jutro” of the menu leaves it (`judgeGroup`, one rule – begun, a session, a lecture, a class, cancelled, anchored, gone
 * by; T6460). A block of the list „Zaparkowane” goes as its „Przenieś na…” takes it (a begun one – its rest).
 */
export function tomorrowFor(model: DayModel, block: PlanBlock, today: string): string | null {
  const to = addDays(today, 1)
  if (model.date === to) return null
  if (parkedItems(model.ctx, model.state).some((x) => x.id === block.id)) return to
  return judgeGroup(model, [block.id], { k: 'moveTo', date: to }, today).take.length ? to : null
}

/** D1040 (T5943): a begun block of the list „Zaparkowane” – its rest moves; what ran stays on its day. */
function restOfListed(model: DayModel, block: PlanBlock): ParkedItem | null {
  const listed = parkedItems(model.ctx, model.state).find((x) => x.id === block.id)
  return listed?.how === 'begun' ? listed : null
}

export function MoveDialog({ model, block, names, today, onClose, onMoved }: { model: DayModel; block: PlanBlock; names: Names; today: string; onClose: () => void; /** D1051: the move saved (the ritual's row answers `other`); not called when the dialog is only closed. */ onMoved?: () => void }) {
  const [to, setTo] = useState(addDays(model.date, 1))
  const [busy, run] = useBusy()
  const listed = parkedItems(model.ctx, model.state).find((x) => x.id === block.id) ?? null
  const rest = restOfListed(model, block)
  // The window stays open when the move was not saved (the toast says why).
  const move = () =>
    run(async () => {
      if (to === model.date) return onClose()
      if (!(await moveBlockTo(model, block, names, to))) return
      onMoved?.()
      onClose()
    })
  return (
    <Dialog
      title="Przenieś blok na inny dzień"
      onClose={onClose}
      data-testid="move-dialog"
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void move()} data-testid="move-apply">
            Przenieś na {plDate(to)}
          </button>
        </>
      }
    >
      <p className="text-[12.5px] text-muted">
        {rest
          ? `Reszta bloku (${durationLabel(rest.restMin)}) trafi na wybrany dzień jako blok z licznikiem przeniesień +1 (przeniesiony ${rest.moves + 1}×); to, co już przebiegło, zostaje w tym dniu.`
          : listed
            ? parkedMoveText(block, to)
            : `Blok zachowa swoją godzinę i dostanie licznik przeniesień +1 (przeniesiony ${block.moves + 1}×).`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <DateField today={today} value={to} onCommit={setTo} shellClassName="w-[130px]" aria-label="Dzień" data-testid="move-date" />
        {moveShortcuts(model.date, today).map((s, i) => (
          <button key={s.date} type="button" className="chip" aria-pressed={to === s.date} disabled={!!s.disabled} title={s.disabled} onClick={() => setTo(s.date)} data-testid={`move-shortcut-${i}`}>
            {s.label}
          </button>
        ))}
      </div>
    </Dialog>
  )
}

/**
 * The days a copy goes to (D330): every marked day but the copied one, in order; `began` – today and the days gone (their
 * plan already ran: begun blocks become „poza planem”, the boundary and the budget change), `ahead` – the days after today.
 */
export function copyTargets(sel: ReadonlySet<string>, source: string, today: string): { targets: string[]; began: string[]; ahead: string[] } {
  const targets = [...sel].filter((d) => d !== source).sort()
  return { targets, began: targets.filter((d) => d <= today), ahead: targets.filter((d) => d > today) }
}

/** What a copy of the day takes with it (`copyDayTo`): its plan as counted, its own type and wake. */
export const copySource = (model: DayModel): { date: string; plan: readonly PlanBlock[]; dayType: string | null; wakeMin: number | null } => ({ date: model.date, plan: model.ctx.plan, dayType: model.dayFile?.dayType ?? null, wakeMin: model.dayFile?.wakeMin ?? null })

export function CopyDayDialog({ model, today, onClose }: { model: DayModel; today: string; onClose: () => void }) {
  // The window of days of the templates (`DaysDialog`, F6): the fields „Od” and „Do”, the month; the day copied from is marked and never a target.
  const [days, setDays] = useState<string[]>([])
  // A day that already ran among the targets: the warning waits for „Kopiuj mimo to” or „Tylko dni po dziś” (D330).
  const [warn, setWarn] = useState(false)
  const [busy, run] = useBusy()
  const { targets, began, ahead } = copyTargets(new Set(days), model.date, today)
  // One copy at a time (a double click made each target twice the blocks – A6-04); open until it is saved.
  const copy = (dates: readonly string[]) =>
    run(async () => {
      if (!dates.length) return
      if (await copyDayTo(copySource(model), [...dates], () => null)) onClose()
    })
  return (
    <DaysDialog
      title={`Skopiuj ${plDate(model.date)} do…`}
      verb="Skopiuj"
      today={today}
      busy={busy}
      onClose={onClose}
      month={monthOf(addDays(model.date, 1))}
      skip={model.date}
      cell={(d) => ({ tone: null, marks: d === model.date ? <span>ten dzień</span> : null })}
      note="Plan zaznaczonych dni zostanie zastąpiony kopią (sesje i wykłady zostają z ich własnych planów)."
      onChange={(list) => {
        setDays(list)
        setWarn(false)
      }}
      // The days the window gives (not the state: digits waiting in a field are settled by the same press, D660).
      onPick={(dates) => {
        const picked = copyTargets(new Set(dates), model.date, today)
        if (picked.began.length) setWarn(true)
        else void copy(picked.targets)
      }}
      testId="copy-dialog"
      okTestId="copy-apply"
      footer={
        warn && began.length ? (
          <>
            <span className="mr-auto text-[12px] text-rose" data-testid="copy-warning">
              Kopia zastąpi plan dnia, który już trwał ({began.map(plDate).join(', ')}) – zaczęte bloki będą „poza planem”, zmienią się granica i budżet.
            </span>
            <button type="button" className="btn" onClick={() => setWarn(false)} data-testid="copy-back">
              Anuluj
            </button>
            <button type="button" className="btn" disabled={busy || !targets.length} onClick={() => void copy(targets)} data-testid="copy-anyway">
              Kopiuj mimo to
            </button>
            <button type="button" className="btn btn-accent" disabled={!ahead.length || busy} onClick={() => void copy(ahead)} data-testid="copy-ahead">
              Tylko dni po dziś{ahead.length ? ` (${ahead.length})` : ''}
            </button>
          </>
        ) : undefined
      }
      past={(d) => d <= today}
      pastLabel="już trwały"
      max={APPLY_DAYS_MAX}
    />
  )
}
