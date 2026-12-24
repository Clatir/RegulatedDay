/**
 * The reminders of the morning plan and of the ritual (UX13, D565 P21; spec „Plan poranny”, „Macierz ustawień” –
 * „Przypomnienia”, „Cisza”, „Powiadomienia i dźwięki”). Each is a quiet line of the bar (no dot, D240) and – on the leader,
 * outside „mniej pytań” – one silent Windows notification (`main/widget.ts`). Pure: the day's settings (dated, as in force
 * now), its plan and its log give the same on every computer.
 *
 * - The morning plan: `morningAfterWakeMin` after the wake (the day's own wake too), at the latest `morningBeforeFixedMin`
 *   before the first fixed block of work, never before the wake (then at the wake). 0 after the wake – no reminder; 0 before
 *   the fixed block – no such bound. It holds for `REMINDER_LINE_MIN` while the plan is still to do (`morningToDo`): a boundary
 *   proposed and not approved (any approval closes it – also the first work block's, which the card does not call
 *   „zatwierdzony”). D1069: the check-in goes first – while it is to do (`checkinDue`: the energy module on, no check-in that
 *   counts – one taken back by the bar's „Cofnij” is none – and no „Pomiń”, `checkinSkipId`, written by the window, its „Cofnij”
 *   takes it back), in a day with a boundary to approve too, the line is „Jak się czujesz? · jak zwykle · pytania ▸”
 *   (`remind:<dzień>:checkin`, no „nie dziś”); after the check-in a boundary still waiting brings „Plan poranny czeka” back.
 * - The ritual: `ritualBeforeBedMin` before the effective bedtime (0 – none), up to the bedtime (the night's quiet), while
 *   the ritual is due (`ritualDue` – the bar's „Rytuał”: no work runs) and the day is not closed.
 *
 * Both only today, never in the night, „Odcinam się”, a session or classes – the last two by the day's facts (a session block
 * runs or waits for „Zacznij”, a block of the class mode or the commute runs), whatever this computer's modes: the reminder
 * is the day's, the same on every computer. They wait for the end – the line comes after it while it holds. In „mniej pytań”
 * only the line (`quiet`, spec „Cisza”: the ritual's reminder a quiet icon). „nie dziś” (`question.answer` on the line) closes
 * it for the day.
 */
import type { CategoryRules } from '../model/categories'
import { logicalDayOf } from '../time/day'
import { plannedSpan } from './blocks'
import { answered } from './care'
import { acceptedCheckin, CHECKIN_ACCEPTED_LINE_MIN, CHECKIN_LINE_TEXT, CHECKIN_QUESTIONS_LABEL, checkinAcceptedLineId, checkinDue } from './checkin'
import type { DayContext, DayState } from './day'
import { OPEN } from './facts'
import { atOf, idxOf } from './grid'
import type { Modes } from './modes'
import { ritualDue } from './ritual'
import { timerNow, type TimerNow } from './timer'

export type ReminderKind = 'morning' | 'ritual'

export interface Reminder {
  kind: ReminderKind
  /** The bar's line (and the line its notification's click opens the panel on). */
  line: string
  /** Its moment (ms). */
  at: number
  /** „mniej pytań”: the line only, no notification. */
  quiet: boolean
  /**
   * The morning plan's reminder is of the check-in (D1069: while it is to do – its line `remind:<dzień>:checkin` „Jak się czujesz? · jak zwykle ·
   * pytania ▸”); false for the boundary's „Plan poranny czeka” and for the ritual.
   */
  checkin: boolean
}

/** The morning plan's line lasts this long after its moment (as the lines of routines and tasks – 3 h). */
export const REMINDER_LINE_MIN = 180
/** A reminder's notification comes within this long after its moment – never hours late (the app started later, a mode held it). */
export const REMINDER_NOTICE_MIN = 60

const MIN = 60_000

/** The line of a reminder: the morning plan's (`morning`), the check-in's (`checkin` – D1069, of the morning plan's reminder) and the ritual's. */
export const reminderLineId = (date: string, kind: ReminderKind | 'checkin'): string => `remind:${date}:${kind}`

/** The words of the morning plan's line (D1109: with „Zatwierdź” and what it writes – `main/widget.ts` `morningView`). */
export const MORNING_LINE_TEXT = 'Plan poranny czeka'

// D1069: the check-in's rule lives with the check-in (`engine/checkin.ts`) – the bar's line, its write and the card read one.
export { checkinSkipId } from './checkin'

/** The moment of the morning plan's reminder (an index of the day), null – off. */
export function morningReminderAt(state: DayState): number | null {
  const { morningAfterWakeMin: after, morningBeforeFixedMin: before } = state.settings.reminders
  if (after <= 0) return null
  let at = state.wake + after
  if (before > 0) {
    const byId = new Map(state.blocks.map((b) => [b.id, b]))
    for (const b of state.blocks) {
      if (!b.inPlan || !b.fixed || !b.isWork || state.facts.blocks.get(b.id)?.cancelledAt != null) continue
      const span = plannedSpan(b, byId)
      if (span) at = Math.min(at, span.start - before)
    }
  }
  return Math.max(at, state.wake)
}

/** The moment of the ritual's reminder (an index of the day), null – off. */
export function ritualReminderAt(state: DayState): number | null {
  const before = state.settings.reminders.ritualBeforeBedMin
  return before > 0 ? state.bedtime.effective - before : null
}

/**
 * What of the morning plan is still to do – the check-in first (D1069: while it is to do – `checkinDue` –, whatever the boundary; the card asks it
 * the same), then the boundary proposed and not approved. Any approval closes the boundary's – yours and the one the first work block's start
 * makes; the card says „zatwierdzony” only for yours, after an automatic approval „zatwierdzony sam” with the rows still to decide, while the reminder is gone (the
 * work has begun – a reminder to plan would come too late). Null – nothing.
 */
export function morningToDo(ctx: DayContext, state: DayState, energyOn: boolean): 'approve' | 'checkin' | null {
  if (checkinDue(ctx.events, state, energyOn)) return 'checkin'
  if (state.boundary.approved != null) return null
  return state.boundary.proposal != null ? 'approve' : null
}

/** A session or classes now by the day's facts (spec „Cisza”; as the notifications' `inClass`), not this computer's modes. */
function sessionOrClass(t: TimerNow): boolean {
  const running = [...(t.fg ? [t.fg] : []), ...t.bg]
  return running.some((x) => silent(x.info.rules)) || t.waiting.some((b) => b.rules.kind === 'session')
}
const silent = (r: CategoryRules): boolean => r.kind === 'session' || r.classMode || r.kind === 'commute'

export interface RemindersInput {
  ctx: DayContext
  state: DayState
  now: number
  /** The night, „Odcinam się” and „mniej pytań” of the day (`modesOf`). */
  modes: Modes
  /** The first day of the ritual (D320): none before it. */
  ritualFrom: string | null
  /** The energy module: off – no check-in to do. */
  energyOn: boolean
  /** `timerNow` of this state, when the caller has it. */
  timer?: TimerNow
}

/** The reminders holding now, the morning plan's first. */
export function remindersDue(i: RemindersInput): Reminder[] {
  const { ctx, state, now, modes } = i
  const date = state.grid.date
  if (date !== logicalDayOf(now) || modes.night || modes.disconnect != null || sessionOrClass(i.timer ?? timerNow(state))) return []
  const out: Reminder[] = []
  const add = (kind: ReminderKind, idx: number, checkin: boolean) => {
    const line = reminderLineId(date, checkin ? 'checkin' : kind)
    // „nie dziś” of the morning plan's line closes its reminder for the day – the check-in's line too (D1069: it has no „nie dziś” of its own).
    if (!answered(ctx.events, line) && !(checkin && answered(ctx.events, reminderLineId(date, kind)))) out.push({ kind, line, at: atOf(state.grid, idx), quiet: modes.fewer, checkin })
  }
  const morning = morningReminderAt(state)
  if (morning != null && now >= atOf(state.grid, morning) && now < atOf(state.grid, morning) + REMINDER_LINE_MIN * MIN) {
    const todo = morningToDo(ctx, state, i.energyOn)
    if (todo) add('morning', morning, todo === 'checkin')
  }
  const ritual = ritualReminderAt(state)
  if (ritual != null && now >= atOf(state.grid, ritual) && now < atOf(state.grid, state.bedtime.effective) && !state.facts.closed && ritualDue(state, date, i.ritualFrom)) add('ritual', ritual, false)
  return out
}

/**
 * D1111: „Check-in przyjęty: jak zwykle · Zmień · ×” stands in the bar – for `CHECKIN_ACCEPTED_LINE_MIN` from the acceptance while no answer of yours took its place;
 * only today, never in the night, „Odcinam się” nor while a session, classes or a commute run – the first work of the day is often one of them, so the hour counts
 * anew from the end of one that ran in it. The acceptance is the write of it (`said`, T6541), often long after the start of the work it counts from. „×” (`question.answer` on the line) closes it for the day on every device.
 */
export function checkinAcceptedStands({ ctx, state, now, modes, energyOn }: Omit<RemindersInput, 'ritualFrom' | 'timer'>): boolean {
  const date = state.grid.date
  if (!energyOn || date !== logicalDayOf(now) || modes.night || modes.disconnect != null) return false
  const accepted = acceptedCheckin(ctx.events, state)
  if (!accepted || now < accepted.at || answered(ctx.events, checkinAcceptedLineId(date))) return false
  const rules = new Map(state.blocks.map((b) => [b.id, b.rules]))
  const quiet = [...state.facts.blocks.values()].flatMap((f) => (rules.has(f.id) && silent(rules.get(f.id)!) ? f.runs : [])).sort((a, b) => a.from - b.from)
  let from = idxOf(state.grid, accepted.said)
  for (const r of quiet) {
    if (r.from >= from + CHECKIN_ACCEPTED_LINE_MIN || r.to <= from) continue
    if (r.to >= OPEN) return false
    from = r.to
  }
  return now < atOf(state.grid, from) + CHECKIN_ACCEPTED_LINE_MIN * MIN
}

const clockOf = (ms: number) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms)

/**
 * The words of a reminder: its bar's line, the label of its „open” and its notification. The check-in's (D1069): „Jak się czujesz?”, its „open” –
 * „pytania ▸” (its line's answers – `checkinActions`); its notification (still one a day – `notice:<dzień>:remind:morning`) names the bar's answer.
 */
export function reminderWords(r: Pick<Reminder, 'kind' | 'checkin'>, state: DayState): { text: string; open: string; title: string; body: string } {
  if (r.kind === 'morning' && r.checkin) return { text: CHECKIN_LINE_TEXT, open: CHECKIN_QUESTIONS_LABEL, title: CHECKIN_LINE_TEXT, body: 'Check-in czeka w pasku – „jak zwykle” albo pytania o objawy.' }
  if (r.kind === 'morning') return { text: MORNING_LINE_TEXT, open: 'Otwórz', title: 'Plan poranny', body: 'Plan dnia czeka w pasku i w oknie głównym.' }
  const bed = clockOf(atOf(state.grid, state.bedtime.effective))
  return { text: `Pora snu o ${bed} – rytuał zamknięcia`, open: 'Rytuał', title: 'Rytuał zamknięcia', body: `Pora snu o ${bed} – czas zamknąć dzień.` }
}
