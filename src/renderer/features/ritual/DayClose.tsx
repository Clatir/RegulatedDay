/**
 * „Jak minął dzień?” of the ritual's card (D907, D928; 1.66.0 – D1063, D1067): three buttons „Lżej · Jak zwykle · Ciężej” (keys 1 / 2 / 3 on the
 * computer, said beside them) – since D1085 of the app's usual size (`.btn`, as „Zamknij dzień” under them), as wide as their words. On a day not closed the answer closes the day – one click with „Cofnij” of the close (`closing`, the card's
 * `rateAndClose`; D1097: with the blocks „bez zapisu” by their plan, as the main button – the hint says how many); on a closed day it only changes the answer, and a click on the chosen takes it off (`pickedFeel`, as ever). While nobody answered the
 * default looks chosen with „domyślnie” beside it (D928; none on a day closed without its marker, T5166). The phone (`compact`): one under another,
 * full width, without keys, of the phone's usual height (44 pt – `phone.css`).
 */
import { useId } from 'react'
import { DEFAULT_FELT } from '@shared/engine/felt'
import { FELT_COSTS, type FeltCost } from '@shared/model/events'
import { byPlanText } from '@shared/widget'
import { cx } from '../../components/ui'
import { FeltDefault } from './FeltDefault'
import { FELT_DIGIT, FELT_WORD } from './ritualCard'

/** The hint beside the question: what an answer does (D1063). */
export const DAY_CLOSE_HINT = 'odpowiedź zamyka dzień'
/** … and what goes with it (D1097): „odpowiedź zamyka dzień · 9 według planu”. */
export const dayCloseHint = (byPlan: number): string => (byPlan > 0 ? `${DAY_CLOSE_HINT} · ${byPlanText(byPlan)}` : DAY_CLOSE_HINT)
export const DAY_CHANGE_HINT = 'dzień zamknięty – odpowiedź można zmienić'

/** „Lżej”, „Jak zwykle”, „Ciężej” – the words of `FELT_WORD` with a capital, as the buttons say them. */
export const dayWord = (k: FeltCost): string => FELT_WORD[k].charAt(0).toUpperCase() + FELT_WORD[k].slice(1)

export function DayClose({ day, noDefault, closing, byPlan = 0, compact, onPick }: { day: FeltCost | null; noDefault: boolean; closing: boolean; byPlan?: number; compact: boolean; onPick: (k: FeltCost, click: { detail: number }) => void }) {
  const tag = useId()
  const shown = day ?? (noDefault ? null : DEFAULT_FELT)
  return (
    <div className="flex flex-col gap-2" data-testid="ritual-day">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-[15px] font-medium">Jak minął dzień?</span>
        <span className="text-[12px] text-muted" data-testid="ritual-day-hint">
          {closing ? dayCloseHint(byPlan) : DAY_CHANGE_HINT}
        </span>
        {shown != null && day == null && <FeltDefault id={tag} testId="ritual-feel-day-default" />}
      </div>
      <div className={cx('flex gap-2', compact ? 'flex-col' : 'flex-wrap')}>
        {FELT_COSTS.map((k) => (
          <button
            key={k}
            type="button"
            className={cx('btn justify-center', compact && 'w-full')}
            aria-pressed={shown === k}
            aria-describedby={day == null && shown === k ? tag : undefined}
            onClick={(e) => onPick(k, { detail: e.detail })}
            data-testid={`ritual-feel-day-${k}`}
          >
            {dayWord(k)}
            {!compact && <span className="kbd">{FELT_DIGIT[k]}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
