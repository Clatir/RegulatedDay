/**
 * The buttons of the places under the fields of the day and the hour of „Zaplanuj…” (D659): up to three („dziś 15:40”, „jutro 09:00”,
 * „cz 13:30”), the full date and the energy in the title; a click puts its day and hour into the fields (`onPick`) – nothing is planned
 * until „Zaplanuj”; a start gone by meanwhile sets nothing. Nothing while they are counted; none in 7 days read – a short grey line (`NO_SLOTS_TEXT`), so the empty place is no
 * riddle; a day that could not be read – no line (its places are not known).
 */
import type { GapSlot, SlotsFound } from '@shared/engine/gapSlots'
import { cx } from '../../components/ui'
import { NO_SLOTS_TEXT, slotGone, slotLabel, slotTitle } from './gapSlots'

export function GapSlotButtons({ found, today, chosen, onPick, className }: { found: SlotsFound | null; today: string; chosen?: { date: string; startMin: number | null }; onPick: (slot: GapSlot) => void; className?: string }) {
  if (!found) return null
  if (!found.slots.length) {
    return found.unread ? null : (
      <span className={cx('text-[11.5px] text-muted', className)} data-testid="gap-slots-none">
        {NO_SLOTS_TEXT}
      </span>
    )
  }
  return (
    <div className={cx('flex flex-wrap items-center gap-1.5', className)} data-testid="gap-slots">
      {found.slots.map((s) => (
        <button
          key={`${s.date}:${s.startMin}`}
          type="button"
          className="btn h-[24px] px-2 text-[12px]"
          title={slotTitle(s)}
          aria-pressed={chosen ? chosen.date === s.date && chosen.startMin === s.startMin : undefined}
          onClick={() => {
            // A start gone by since the buttons were drawn (`slotGone`): the fields stay as they are.
            if (!slotGone(s, today, Date.now())) onPick(s)
          }}
          data-testid="gap-slot"
          data-date={s.date}
          data-start={s.startMin}
        >
          {slotLabel(s, today)}
        </button>
      ))}
    </div>
  )
}
