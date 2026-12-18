/**
 * Small rules of the screens of „Sprawy” that more than one place needs, without a DOM (tests in `tests/web/cases-screens.test.ts`):
 * the place a new block is looked for from („następne wolne miejsce” – Ctrl+N of „Dziś”, „Zaplanuj” of the panel and of the
 * page), the one line a sprawa is offered by in the morning plan, and a title field that saves once.
 */
import type { DayState } from '@shared/engine/day'
import { newBlockStart } from '@shared/engine/planEdit'
import type { RdFile } from '@shared/model/rd'
import { PLAN_MAX } from '@shared/model/plan'
import { dayEnd, LOGICAL_DAY_END_MIN, logicalMinuteOf } from '@shared/time/day'
import { MINUTE } from '@shared/time/zone'
import type { CaseItem } from '@shared/engine/cases'
import type { oneAtATime } from '../../lib/busy'
import type { SaveAnswer } from '../../store/data'
import { caseTitle } from './casesLogic'

/** Where the day stands for the search: is it today, the logical minute now (only today's), and the day's wake. */
export interface StartWhere {
  isToday: boolean
  nowMin: number
  wakeMin: number
}

/**
 * The minute a free place is looked for from (spec „Tworzenie”, A6-24): today the next quarter after now (not before the wake),
 * another day an hour after the wake.
 */
export const startSearchFrom = (w: StartWhere): number => (w.isToday ? Math.ceil(Math.max(w.nowMin, w.wakeMin) / 15) * 15 : w.wakeMin + 60)

/**
 * D1087: the earliest start of a new block – never before now. The search's minute (`startSearchFrom`); today after 03:45, when the next
 * quarter is 04:00 already, the next whole minute (as `minuteUp` of the free places – 03:50:40 gives 03:51), never past the day's last
 * minute (03:59 – a grid whose „today” has not moved on yet at 04:00:30 still keeps the block in its day, T6257).
 */
export const earliestNewStart = (w: StartWhere): number => {
  const from = startSearchFrom(w)
  return from < LOGICAL_DAY_END_MIN ? from : Math.min(Math.ceil(w.nowMin), PLAN_MAX)
}

/**
 * D1086: the latest start of a new block of `lengthMin` on the logical day `date` – it ends at 04:00 at the latest, so it stays on the axis.
 * Counted on the clock (T6258): on the night the clock goes forward (27.03.2027) a block of 90 min starts at 01:30, not in the skipped hour.
 */
export const latestNewStart = (date: string, lengthMin: number): number => logicalMinuteOf(date, dayEnd(date) - lengthMin * MINUTE)

/**
 * Where a new block of `lengthMin` goes, from the nearest free start `free` (one rule for „Dziś”, „Zaplanuj…” and „Tydzień”): it ends at
 * 04:00 at the latest (D1086), but never starts before now (D1087) – with no room left before 04:00 even from now, it starts now and runs past it.
 */
export const newStartIn = (date: string, w: StartWhere, free: number, lengthMin: number): number => Math.max(earliestNewStart(w), Math.min(free, latestNewStart(date, lengthMin)))

/**
 * The nearest free place of the day for a block of `lengthMin` – never over a block planned or running there; with no such place before
 * 04:00 – `newStartIn` (D1086, D1087), as `freeHourStart` of „Tydzień”.
 */
export const nextFreeStart = (state: DayState, w: StartWhere, lengthMin = 60): number =>
  newStartIn(state.grid.date, w, newBlockStart(state, earliestNewStart(w), lengthMin), lengthMin)

/** The one text a sprawa is offered by in the morning plan's step: a task by its title, a request by its person and note (once). */
export const queueRowText = (x: CaseItem, rd: Pick<RdFile, 'people'>): string => caseTitle(x.record, rd)

/**
 * A title field that saves once (a second Enter, or Enter and „Dodaj”, while the save runs does nothing): the field is cleared
 * at once; `done` runs after a save; the title comes back only when nothing was saved (`false`) – sent and its answer not
 * known (`'asked'`, `caseAnswer`) it stays away, the field open: a second Enter must not make the sprawa twice. `run` is the
 * screen's `useBusy` runner.
 */
export async function submitTitle(run: ReturnType<typeof oneAtATime>, title: string, o: { set: (title: string) => void; save: (title: string) => Promise<SaveAnswer>; done: () => void }): Promise<void> {
  await run(async () => {
    if (!title.trim()) return
    o.set('')
    const answer = await o.save(title)
    if (answer === true) o.done()
    else if (answer === false) o.set(title)
  })
}
