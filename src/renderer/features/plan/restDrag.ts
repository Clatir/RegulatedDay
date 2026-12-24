/**
 * The rest of the day dragged by hand (D1117) in the window: the drop of a block held with Shift (`dropRest` – „Dziś”, the columns of „Tydzień” and „3 dni”)
 * and „Resztę też o ±N min” beside „Cofnij” after a plain drag (`restAlso`). Both are „Przesuń resztę dnia o…” of the menu (`changeDaysGroup`: the same
 * blocks, the same count in the turn of the write, the same line „Przesunięto 4 bloki · najniższa energia 52 → 44 · Cofnij”) from the blocks dragged. After a plain drag
 * the rest is one change with it: the line of both has one „Cofnij”, the drag's own message and its step of Ctrl+Z give way to it once it is written.
 */
import { restAlsoLabel, restBeside } from '@shared/engine/dragRest'
import type { GroupDay } from '@shared/engine/groupEdit'
import type { RawRecord } from '@shared/api'
import type { DayEdit } from '../../store/dayUndo'
import type { GroupView } from '../../store/groupLine'
import type { AlsoAction } from '../../store/ui'
import { changeDaysGroup, SPREAD_CHANGED_TEXT, type DayIds, type GroupDone } from '../today/groupActions'
import { sayGroupDone } from './groupRun'

type RestView = Extract<GroupView, 'today' | 'week'>

/** The drop of blocks held with Shift: they and the rest of their days `minutes` away, said in the line of `view`. */
export async function dropRest(view: RestView, days: readonly DayIds[], minutes: number, at?: number): Promise<GroupDone> {
  const done = await changeDaysGroup(days, { k: 'shiftRest', minutes }, { drag: {}, ...(at != null ? { at } : {}) })
  sayGroupDone(view, { kind: 'shiftRest', minutes }, done)
  return done
}

/** The button after a plain drag by `minutes` that wrote `wrote` (an edit of each of its days); `by` – how far the blocks beside really go (`restBeside`). */
export function restAlso(view: RestView, days: readonly DayIds[], minutes: number, wrote: readonly DayEdit[], by: readonly number[]): AlsoAction {
  return {
    label: restAlsoLabel(by),
    run: async () => {
      const done = await changeDaysGroup(days, { k: 'shiftRest', minutes }, { drag: { wrote } })
      // The drag no longer stands (taken back, changed on another computer): nothing is written.
      if (done.stale) return SPREAD_CHANGED_TEXT
      sayGroupDone(view, { kind: 'shiftRest', minutes }, done)
      return done.changed > 0
    }
  }
}

/** The button of a drag of `ids` within the day `day` (as it was before the drag, `raw` its file); undefined – nothing beside them would move. */
export function restAlsoOf(view: RestView, day: GroupDay, raw: RawRecord | null, ids: readonly string[], minutes: number, today: string, wrote: DayEdit): AlsoAction | undefined {
  const by = restBeside(day, raw, ids, minutes, today)
  return by.length ? restAlso(view, [{ date: day.ctx.date, ids }], minutes, [wrote], by) : undefined
}
