/**
 * 1.39.0 – what a block of today is for now, in its panel and in the menu of its tile (`MenuCtx.now`): the block running in front has
 * „Skończyłem: <nazwa>” (D666, D669 – the bar's own action with the block's id, so its line „Skończono: … · Cofnij” stands in the bar; it ends the
 * block now, done, beginning nothing; in the menu also a block running behind, D675), a block gone by not begun has „Odbył się wg planu” (D670 – the
 * write of „Potwierdź minione wg planu”, `pastHappened`: also a block behind, also one whose hours passed with the app off, also one whose place another
 * block took as planned – D674, with the energy module or without; one „Cofnij” in the toast). A running block (not a fixed one nor a session) has
 * „Zaparkuj” (D682 – the bar's action `park` with its id: it stops now, not done, „Zaparkowano: … · Cofnij” in the bar).
 */
import { pastHappened } from '@shared/engine/confirmPast'
import { timerNow } from '@shared/engine/timer'
import { finishedLabel } from '@shared/widget'
import { useBusy } from '../../lib/busy'
import type { DayModel } from '../../store/day'
import { HAPPENED_LABEL } from '../plan/groupMenu'
import { confirmPast } from './ConfirmPast'

/**
 * Today now: the block running in front (null – none), those running behind (D675), the running ones „Zaparkuj” stops (D682 – not a fixed block nor a
 * session) and today's blocks gone by not begun „Odbył się wg planu” takes.
 */
export interface BlockNow {
  front: string | null
  behind: ReadonlySet<string>
  parkable: ReadonlySet<string>
  past: ReadonlySet<string>
}

const NOTHING: BlockNow = { front: null, behind: new Set(), parkable: new Set(), past: new Set() }

/** What the day `model` has now (D666, D670, D674, D675) – only today; another day – nothing. */
export function blockNowOf(model: DayModel, today: string): BlockNow {
  if (model.date !== today) return NOTHING
  const t = timerNow(model.state)
  const parkable = [t.fg, ...t.bg].filter((x) => x != null && !x.info.fixed && x.info.rules.kind !== 'session').map((x) => x!.info.id)
  return { front: t.fg?.info.id ?? null, behind: new Set(t.bg.map((x) => x.info.id)), parkable: new Set(parkable), past: new Set(pastHappened(model.state).map((x) => x.id)) }
}

/** „Skończyłem: <nazwa>” (D666, D669): the main process ends the block as the bar's button does – the bar says „Skończono: … · Cofnij”. */
export const finishBlock = (id: string): void => void window.rd.widgetAction('finished', id)

/** „Zaparkuj” of a running block (D682): the main process parks it – it stops now, not done; the bar says „Zaparkowano: … · Cofnij”. */
export const parkBlock = (id: string): void => void window.rd.widgetAction('park', id)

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
      {now.parkable.has(id) && (
        <button type="button" className="btn" onClick={() => parkBlock(id)} data-testid="block-park">
          Zaparkuj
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
