/**
 * 1.39.0 – what a block of today is for now, in its panel and in the menu of its tile (`MenuCtx.now`): the block running in front has
 * „Skończyłem: <nazwa>” (D666, D669 – the bar's own action with the block's id, so its line „Skończono: … · Cofnij” stands in the bar; it ends the
 * block now, done, beginning nothing), a block gone by not begun has „Odbył się wg planu” (D670 – the write of „Potwierdź minione wg planu”,
 * `pastToConfirm`: also a block behind, also one whose hours passed with the app off, with the energy module or without; one „Cofnij” in the toast).
 */
import { pastToConfirm } from '@shared/engine/confirmPast'
import { timerNow } from '@shared/engine/timer'
import { finishedLabel } from '@shared/widget'
import { useBusy } from '../../lib/busy'
import type { DayModel } from '../../store/day'
import { HAPPENED_LABEL } from '../plan/groupMenu'
import { confirmPast } from './ConfirmPast'

/** Today now: the block running in front (null – none) and today's blocks gone by not begun „Odbył się wg planu” takes. */
export interface BlockNow {
  front: string | null
  past: ReadonlySet<string>
}

const NOTHING: BlockNow = { front: null, past: new Set() }

/** What the day `model` has now (D666, D670) – only today; another day – nothing. */
export function blockNowOf(model: DayModel, today: string): BlockNow {
  if (model.date !== today) return NOTHING
  return { front: timerNow(model.state).fg?.info.id ?? null, past: new Set(pastToConfirm(model.state).map((x) => x.id)) }
}

/** „Skończyłem: <nazwa>” (D666, D669): the main process ends the block as the bar's button does – the bar says „Skończono: … · Cofnij”. */
export const finishBlock = (id: string): void => void window.rd.widgetAction('finished', id)

/** „Odbył się wg planu” of `ids` (D670): the write and the toast with „Cofnij” of „Potwierdź minione wg planu” (D655). */
export const happenedByPlan = (date: string, ids: readonly string[]): Promise<boolean> => confirmPast(date, ids)

/** The buttons of the block's panel (`id` – the block, `name` – its name, `date` – its day): none, one or the other. */
export function BlockNowActions({ now, id, name, date }: { now: BlockNow; id: string; name: string; date: string }) {
  const [busy, run] = useBusy()
  return (
    <>
      {now.front === id && (
        <button type="button" className="btn btn-accent max-w-full truncate" title={finishedLabel(name)} onClick={() => finishBlock(id)} data-testid="block-finish">
          {finishedLabel(name)}
        </button>
      )}
      {now.past.has(id) && (
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => happenedByPlan(date, [id]))} data-testid="block-happened">
          {HAPPENED_LABEL}
        </button>
      )}
    </>
  )
}
