/**
 * Ocena z biegu w panelu bloku „Dziś” (D911, T5064) – on a computer and on the phone (the same panel, `phone-block-panel`): a block that ran and ended
 * (`feltRated` – the bar's rule) has the row „Jak poszło? lżej · jak zwykle · ciężej” – three switches (`aria-pressed`), beside a rating given in the
 * bar „z paska HH:MM”; a click of the one chosen takes it off (`feel: null`). Written to the day's log by the window (`logEvents`, as the ritual's
 * felt cost) with `src: 'panel'`. Only a day not frozen, with the energy module on. No keys of its own (the phone has none).
 *
 * 1.53.0 (D928, D933; T5143): not rated, the row shows what counts for the block as chosen with „domyślnie” beside it (`FeltDefault`) – its
 * category's answer of before 1.52, else the day's answer, else „jak zwykle” (`blockFeltDefault` – the bar's rule too); a click on it gives it as the block's own rating.
 * T5175: on a day closed without the default's marker only what counts there (the ritual's card's rule, `feltShownDefault`) – without it nothing chosen,
 * no „domyślnie”.
 */
import { useId } from 'react'
import { blockFeltDefault, feltCategoryOf, ownFelts } from '@shared/engine/felt'
import { feltRated } from '@shared/engine/feltAsk'
import { clock } from '@shared/format'
import { FELT_COSTS, type FeltCost } from '@shared/model/events'
import { logicalMinuteOf } from '@shared/time/day'
import { FELT_PANEL_TEXT, FELT_TEXT, feltFromBarText } from '@shared/widget'
import { useBusy } from '../../lib/busy'
import { FeltDefault } from '../ritual/FeltDefault'
import { logEvents } from '../../store/data'
import type { DayModel } from '../../store/day'

/** The row of a block: its rating now (null – none), when the bar gave it its instant (ms), and the default shown without one (D928; null – none, T5175). */
export interface BlockFeltNow {
  feel: FeltCost | null
  bar: number | null
  defaultFeel: FeltCost | null
}

/** The row „Jak poszło?” of block `id` of the day `model` (D911); null – no row: not rated on the run, the day frozen, the energy module off. */
export function blockFeltOf(model: Pick<DayModel, 'ctx' | 'state' | 'energy'>, id: string): BlockFeltNow | null {
  if (!model.energy.enabled || model.state.facts.frozen || !feltRated(model.state, id)) return null
  const events = model.ctx.events
  const own = ownFelts(events).get(id)
  const feel = own?.feel ?? null
  const fact = model.state.facts.blocks.get(id)
  // The bar's rule (`blockFeltDefault`, T5152): the same default on the bar, in the panel and on the ritual's card (T5175 – a day closed without its marker).
  return { feel, bar: feel && own?.src === 'bar' ? own.at : null, defaultFeel: blockFeltDefault(events, fact ? feltCategoryOf(model.state, fact) : null, model.state.facts.closed != null) }
}

/** What a click of a switch writes: the answer, or – the one chosen clicked again – none (D910, D911). */
export const feltAfterClick = (now: FeltCost | null, clicked: FeltCost): FeltCost | null => (now === clicked ? null : clicked)

export function BlockFelt({ model, id, date }: { model: DayModel; id: string; date: string }) {
  const [busy, run] = useBusy()
  const tag = useId()
  const now = blockFeltOf(model, id)
  if (!now) return null
  const shown = now.feel ?? now.defaultFeel
  const pick = (k: FeltCost) => run(() => logEvents([{ k: 'block.felt', day: date, at: Date.now(), ids: [id], feel: feltAfterClick(now.feel, k), src: 'panel' }]))
  return (
    // `gap-2`: on the phone each switch's touch area reaches 44 pt without taking its neighbour's taps (D898, T4942).
    <div className="flex w-full flex-wrap items-center gap-2 text-[12.5px]" data-testid="block-felt">
      <span className="text-muted">{FELT_PANEL_TEXT}</span>
      {FELT_COSTS.map((k) => (
        <button key={k} type="button" className="btn" aria-pressed={shown === k} aria-describedby={now.feel == null && shown === k ? tag : undefined} disabled={busy} onClick={() => void pick(k)} data-testid={`block-felt-${k}`}>
          {FELT_TEXT[k]}
        </button>
      ))}
      {now.feel == null && shown != null && <FeltDefault id={tag} testId="block-felt-default" />}
      {now.bar != null && (
        <span className="text-[12px] text-muted" data-testid="block-felt-bar">
          {feltFromBarText(clock(logicalMinuteOf(date, now.bar)))}
        </span>
      )}
    </div>
  )
}
