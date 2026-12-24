/**
 * D1115: a delay made up from the bar – „Nachodzi na „X” · Przesuń resztę o N min” of every bar (the window's, the icon's panel, the desktop bar, the
 * phone's). What moves is the button's of „Dziś” (`shiftedRestDay` from that block, D736–D739, with the starts by themselves D1082 takes back); written
 * by the main process as one step – the day's file, then the starts – with one „Cofnij” that takes all of it back or nothing, as „Wstałem teraz”
 * (`wokeNow.ts`).
 *
 * Judged on the day as it is at the click (`DataFolder.shiftRest`): the block in front still runs into the block the line named, and that one stands where
 * it stood then – else the rest was moved already (another computer, „Dziś”, a drag) and it never moves twice.
 */
import type { Raw } from '../data/dayEdits'
import type { SettingsChange } from '../model/settings'
import { logicalDayOf } from '../time/day'
import type { DayContext, DayState } from './day'
import { fieldsUndoOf, overrunOn, undoFields, type FieldsUndo, type GroupDay } from './groupEdit'
import { pushedText } from './pushApart'
import { backDrafts } from './restStarts'
import { restOverText, shiftedRestDay } from './shiftRest'
import type { TimerDraft } from './timer'
import { morningStartsAgain, WOKE_TEXT } from './wokeNow'

/** What the line said when it was clicked: the block run into, its hour then (null – as the plan has it, not known to the bar) and the minutes of the button. */
export interface RestLateShown {
  onto: string
  from: number | null
  minutes: number
}

/** What the shift left – for its „Cofnij”. */
export interface RestLateUndo {
  day: string
  fields: FieldsUndo[]
  /** The blocks it moved. */
  blocks: string[]
  /** The events that took the starts by themselves back (D1082). */
  written: string[]
}

export interface RestLate {
  after: Raw
  moved: string[]
  drafts: TimerDraft[]
  text: string
}

/** Why it is not done; why its „Cofnij” is refused – `WOKE_TEXT` (the same reasons). */
export const REST_LATE_GONE = 'plan dnia zmienił się w międzyczasie'

/** The button's change of the day's file and log; null – there is nothing (left) to move so. */
export function restLate(day: GroupDay, raw: Raw | null, shown: RestLateShown, changes: readonly SettingsChange[] = []): RestLate | null {
  const { ctx, state } = day
  const today = logicalDayOf(ctx.now)
  if (ctx.date !== today || state.facts.frozen || !Number.isInteger(shown.minutes) || shown.minutes < 1) return null
  if (overrunOn(day, today)?.onto !== shown.onto) return null
  if (shown.from != null && ctx.plan.find((b) => b.id === shown.onto)?.startMin !== shown.from) return null
  const r = shiftedRestDay(day, raw, [shown.onto], shown.minutes, today, undefined, changes, [], true)
  if (!r.moved.length) return null
  return { after: r.raw, moved: r.moved, drafts: backDrafts(r.back), text: [pushedText(r.moved.length), ...(r.over ? [restOverText(r.over)] : [])].join(' · ') }
}

/** What its „Cofnij” needs, from the file it was laid on and the events it wrote. */
export const restLateUndoOf = (ctx: DayContext, raw: Raw | null, r: Pick<RestLate, 'after' | 'moved'>, written: readonly string[]): RestLateUndo => ({
  day: ctx.date,
  fields: fieldsUndoOf(raw, r.after, ctx.date, ctx.plan),
  blocks: [...r.moved],
  written: [...written]
})

/**
 * „Cofnij” of the shift: the file with every block back at its hour and the events that give the starts again. What the app did since with a moved block (it
 * began by itself at its new hour) goes back with it. A text – refused, nothing is written: a moved block changed since, or you began, parked or cancelled one.
 */
export function restLateBack(ctx: DayContext, state: DayState, raw: Raw | null, u: RestLateUndo, at: number): { after: Raw; drafts: TimerDraft[] } | string {
  if (state.facts.frozen) return WOKE_TEXT.frozen
  const was = undoFields(raw, u.day, u.fields)
  if (was.kept.length) return WOKE_TEXT.hours
  const again = morningStartsAgain(ctx, state, u.blocks, u.written, at)
  return typeof again === 'string' ? again : { after: was.raw, drafts: again.drafts }
}
