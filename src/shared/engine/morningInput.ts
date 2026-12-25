/**
 * What waits for a decision in the morning, gathered from the data (D1108, D1109): the day as counted, yesterday, the files of the week around it, the days not
 * closed, the sprawy – into the pure list of `morningList.ts`, and what „Zatwierdź” would write for its answers. One way for the window's card and palette
 * (`useMorningList` – with your answers, each part memoized) and for the bar's „Zatwierdź” in the main process (`main/data/morning.ts` – without any): the
 * same data give the same rows, the same words and the same write.
 */
import type { DayData, EventIn, RawRecord, UnclosedDay } from '../api'
import { blockName, type Names } from '../blockName'
import { marketDay } from '../calendar/holidays'
import { listUnread, mayBeThere, type ParsedData } from '../data/parsedView'
import { paths } from '../data/paths'
import { hintRulesOf } from '../durationHint'
import { logicalClock, monthName, plDayMonth } from '../format'
import { featureOn } from '../model/features'
import { monthOfDate, type MonthGoals } from '../model/goals'
import type { AnyEvent, CloseHow } from '../model/events'
import { dayFileFrom, type PlanBlock } from '../model/plan'
import { categoryName, personName } from '../model/rd'
import type { DayTypeId } from '../model/settings'
import { logicalMinuteOf } from '../time/day'
import { addDays, weekday } from '../time/zone'
import { deadlineCases, dueBadge } from './caseDates'
import { caseName, morningCases, taskOfBlock, type CaseItem } from './cases'
import { checkinEvent } from './checkin'
import type { PlanInputs } from './context'
import { countDay, type DayModel } from './dayModel'
import type { DurationHistory } from './durationHistory'
import { goalsStepShown } from './goals'
import { atOf, gridOf } from './grid'
import { behindQuestions, holidayQuestions, lighterDay, sessionQuestions, shiftNotice, type MorningInputs } from './morning'
import { answerOf, GOALS_ASKED, LIGHTER_ROW, morningRows, morningWrite, ORDER_ROW, SIDE_B_ASKED, WORSE_ROW, type MorningDay, type MorningListInput, type MorningPicks, type MorningRow, type MorningWrite } from './morningList'
import { seriesQuestions } from './series'
import { simEvents } from './sim'
import type { Variant } from './variants'
import { habitDates, habitDay, needsHistory, weekFixes, type HabitDay, type WeekFix } from './weekFixes'
import { worseDayProposal } from './worseDay'

/** The records the morning is counted with (the window's store, or `parsedView` of the main process's view). */
export type MorningWorld = Pick<ParsedData, 'rd' | 'templates' | 'lectures' | 'series' | 'seriesPlans' | 'routines' | 'requests' | 'allDay' | 'unread' | 'gone'> & {
  /** The calibration period (reactions of energy only inform). */
  calibration: boolean
}

export const planInputsOf = (w: MorningWorld): PlanInputs => ({ changes: w.rd.settings, templates: w.templates, lectures: w.lectures, series: w.seriesPlans, routines: w.routines })

/** The days whose files the plan's questions read: yesterday, today and the week ahead. */
export const morningDates = (date: string): string[] => Array.from({ length: 9 }, (_, i) => addDays(date, i - 1))

/** The questions of the days ahead read the files `raws` of `morningDates` (one not read – as none); today's – the one the day is counted with. */
export const morningInputsOf = (model: DayModel, raws: Readonly<Record<string, RawRecord | null>>, w: MorningWorld): MorningInputs => ({
  date: model.date,
  changes: w.rd.settings,
  templates: w.templates,
  lectures: w.lectures,
  series: w.seriesPlans,
  holidays: marketDay,
  files: (d) => (d === model.date ? model.dayFile : raws[d] ? dayFileFrom(raws[d], d) : null)
})

/** The day's type now, as its last snapshot has it. */
export const typeNowOf = (model: DayModel): DayTypeId => model.state.facts.snapshots.at(-1)?.dayType ?? model.snapshot.dayType

/** The holidays ahead, the day after a „zjazd”, the notice of the shift of the sessions – days of the week ahead counted (long: once per change of the data). */
export const morningAhead = (inputs: MorningInputs | null, currentType: DayTypeId): { holidays: ReturnType<typeof holidayQuestions>; lighter: boolean; shift: ReturnType<typeof shiftNotice> } =>
  inputs ? { holidays: holidayQuestions(inputs), lighter: lighterDay(inputs, currentType), shift: shiftNotice(inputs) } : { holidays: [], lighter: false, shift: null }

/** A day not closed as its row needs it. */
export function morningDayOf(d: UnclosedDay): MorningDay {
  const work = d.ritual.rows.find((r) => r.kind === 'workEnd')
  const explain = work?.kind === 'workEnd' && !work.confirmed && work.explain ? { from: atOf(gridOf(d.date), work.explain.from), asProject: work.explain.asProject } : null
  return { date: d.date, presence: d.presence, ...(d.ritual.end ? { end: d.ritual.end } : {}), explain }
}

/** The approval in force is yours – not one the first work block made, nor one opened again by „Cofnij”. */
export const approvedByYouOf = (model: DayModel): boolean => model.state.boundary.approved != null && !model.state.boundary.auto

/** The row of the goals stands: goals of the month not set, not skipped for the month, not left for today („nie teraz”), the plan not approved by you yet. */
export function goalsStepOpen(goals: MonthGoals | null | undefined, leftToday: boolean, approvedByYou: boolean): boolean {
  return !approvedByYou && !leftToday && goalsStepShown(goals)
}

/** The Monday row „Strona B” stands: Monday, not answered in the day's file. */
export function sideBShown(date: string, asked: boolean): boolean {
  return weekday(date) === 1 && !asked
}

/** The first day the fixes of „Co poprawić” take (D1129): tomorrow – today is made from its template already and keeps its plan. */
export const fixesFrom = (date: string): string => addDays(date, 1)

/**
 * The week that ended as its logs have it (D1129, `habitDay`): `days` – the days of `habitDates` read. Null – something it is counted from cannot be read whole now: the
 * week is not known, so nothing of it is counted (a list without that day would say „0 z 4 dni” of a block that took place on it) and „Zatwierdź” leaves the row waiting.
 * The same for each input (T6892): a day, the settings, the all-day events (they tell an ordinary day; a broken one is as none, as everywhere – never read again, it
 * would stop the list for good), a template a day was made from that is not among the templates and not known to be gone.
 *
 * `closing` – the days the click closes, and how (`morningClosing`): they count as closed (T6889), so what their close brings stands in the list before the click. A day
 * it leaves open (no answer, „Pomiń dni”, the days not read yet, the freeze of the oldest one still to come) carries `whenClosed` too – `morningFixes`.
 */
export function morningHabits(date: string, days: Readonly<Record<string, DayData | null>>, w: MorningWorld, at: number, closing: Readonly<Record<string, CloseHow>> = {}): HabitDay[] | null {
  if (w.unread.has(paths.settings) || listUnread(w, 'allDay')) return null
  const inputs = planInputsOf(w)
  const file = (raw: RawRecord | null, on: string) => (raw ? dayFileFrom(raw, on) : null)
  const out: HabitDay[] = []
  for (const d of habitDates(date)) {
    const data = days[d]
    if (!data || data.unknown || !(data.complete || data.away)) return null
    const src = { date: d, events: data.events as AnyEvent[], dayFile: file(data.dayFile, d), nextFile: file(data.nextFile, addDays(d, 1)) }
    const count = (how: CloseHow | null) => habitDay(src, inputs, marketDay, at, w.allDay, how)
    const day = count(closing[d] ?? null)
    const template = day.ordinary ? day.blocks[0]?.template : undefined
    if (template && !w.templates.some((t) => t.id === template) && mayBeThere(w, 'template', template)) return null
    // Only a day with the ritual is ever closed by you (`unclosedDays`).
    out.push(day.open && w.rd.ritualFrom != null && d >= w.rd.ritualFrom ? { ...day, whenClosed: count('asWritten') } : day)
  }
  return out
}

/** Whether „Co poprawić” has lengths to count – then it needs the history of 90 days, the one the hint „zwykle trwa …” reads (switched off in the settings – no lengths). */
export const fixesNeedHistory = (habits: readonly HabitDay[] | null, w: Pick<MorningWorld, 'rd'>): boolean => habits != null && hintRulesOf(w.rd.general) != null && needsHistory(habits)

/** A history with a day read in it or remembered: a count that read none of them (the data folder away) is as none. */
const historyRead = (h: DurationHistory | null): boolean => h != null && (h.days > 0 || h.missing < h.unreadable)

/**
 * „Co poprawić” of Monday `date` against the templates as they are now; null – not known: the week (`morningHabits`) or the history its lengths need (not read yet, or
 * not readable now) – never a list that has lost its lengths without a word; nor one empty only because a day of the week is still open (`whenClosed`): the row waits
 * for that day, or the fix it brings would come after the list was closed for the week.
 */
export function morningFixes(date: string, habits: readonly HabitDay[] | null, w: Pick<MorningWorld, 'rd' | 'templates'>, names: Names, history: DurationHistory | null): WeekFix[] | null {
  if (!habits || (fixesNeedHistory(habits, w) && !historyRead(history))) return null
  const fixes = countFixes(date, habits, w, names, history)
  return !fixes.length && fixesOpen(date, habits, w, names, history).length ? null : fixes
}

const countFixes = (date: string, days: readonly HabitDay[], w: Pick<MorningWorld, 'rd' | 'templates'>, names: Names, history: DurationHistory | null): WeekFix[] =>
  weekFixes({ days, templates: w.templates, history, rules: hintRulesOf(w.rd.general), from: fixesFrom(date), nameOf: (b) => blockName(b, names) })

/**
 * The days of the week still open whose close would bring a fix the list has not (`whenClosed`): with a list standing it is said under it (T6897, `fixesMoreText`) – the
 * list, once answered, is closed for the week. None of them brings one alone, all of them do – all. Nothing known – none.
 */
export function fixesOpen(date: string, habits: readonly HabitDay[] | null, w: Pick<MorningWorld, 'rd' | 'templates'>, names: Names, history: DurationHistory | null): string[] {
  const open = habits?.filter((d) => d.whenClosed) ?? []
  if (!habits || !open.length || (fixesNeedHistory(habits, w) && !historyRead(history))) return []
  const ids = (closed: readonly HabitDay[]) => countFixes(date, habits.map((d) => (closed.includes(d) ? d.whenClosed! : d)), w, names, history).map((f) => f.id)
  const now = new Set(ids([]))
  const brings = (closed: readonly HabitDay[]) => ids(closed).some((id) => !now.has(id))
  const alone = open.filter((d) => brings([d]))
  return (alone.length || !brings(open) ? alone : open).map((d) => d.date)
}

/** What the morning offers to put into the plan (`morningCases`), the module of requests off – the tasks alone (T763). */
export const morningOffered = (items: readonly CaseItem[], requestsOn: boolean): ReturnType<typeof morningCases> => {
  const o = morningCases(items)
  return { ...o, requests: requestsOn ? o.requests : [] }
}

/**
 * The morning plan's rows „Terminy” (D409): `deadlineCases` of the sprawy the page shows (the module of requests off – the tasks'
 * alone, as the page and the panel have it – T763). `offered` – what the step of requests and tasks offers (`morningOffered`, counted once
 * by the morning plan): its requests have their badge there, not on the card (D454). Empty – no row.
 */
export const morningDeadlines = (items: readonly CaseItem[], requestsOn: boolean, blocks: readonly Pick<PlanBlock, 'task' | 'requests'>[], today: string, thresholdDays: number, asked: Readonly<Record<string, string>>, offered: { requests: readonly CaseItem[] }): CaseItem[] =>
  deadlineCases(items.filter((x) => requestsOn || x.record.kind === 'task'), blocks, today, thresholdDays, asked, new Set(offered.requests.map((x) => x.record.id)))

/** No answers asked in the day's file yet (a stable value). */
export const NO_ASKED: Readonly<Record<string, string>> = {}

export interface MorningParts {
  model: DayModel
  names: Names
  requests: MorningWorld['requests']
  series: MorningWorld['series']
  /** The check-in to do (the energy on, none that counts, not skipped) with the words of the short night; null – none. */
  checkin: MorningListInput['checkin']
  unclosed: readonly UnclosedDay[]
  /** Yesterday counted; null – not read: nothing asked of its blocks. */
  before: DayModel | null
  ahead: Pick<ReturnType<typeof morningAhead>, 'holidays' | 'lighter'>
  deadlines: readonly CaseItem[]
  /** The day the sprawy are read on. */
  casesToday: string
  /** „Co poprawić” of Monday (D1129, `morningFixes`); null – not counted yet, or the week not readable now. */
  fixes?: readonly WeekFix[] | null
  /** … the days still open that may add one more (`fixesOpen`). */
  fixesOpen?: readonly string[]
  /** The settings cannot be read now (the bar has no list then): whether the month has goals, or their row is put away, is not known – no question, so nothing written (T6892). */
  settingsUnread?: boolean
}

/** Everything but what depends on the answers: „Gorszy dzień?”, „Ułóż pod energię” and the boundary (`morningCounted`). */
export function morningBase(p: MorningParts): MorningListInput {
  const { model, names, before } = p
  const { date, state: s } = model
  const asked = model.dayFile?.asked ?? NO_ASKED
  const currentType = typeNowOf(model)
  const month = monthOfDate(date)
  const begunToday = [...s.facts.blocks.values()].some((f) => f.startedAt != null)
  const behindName = (id: string) => {
    const b = before?.ctx.plan.find((x) => x.id === id)
    if (b) return blockName(b, names)
    const info = before?.state.blocks.find((x) => x.id === id)
    return info ? categoryName(names.rd, info.categoryId) : 'blok'
  }
  const planName = (id: string) => {
    const b = model.ctx.plan.find((x) => x.id === id)
    return b ? blockName(b, names) : 'blok'
  }
  return {
    date,
    checkin: p.checkin,
    days: p.unclosed.map(morningDayOf),
    worse: null,
    // D715 (2): yesterday – its blocks left running behind.
    behind: before ? behindQuestions(before.state, asked, begunToday).map((q) => ({ ...q, name: behindName(q.block), task: taskOfBlock(before.ctx.plan, p.requests, q.block)?.id ?? null })) : [],
    sessions: sessionQuestions(model.snapshot, model.dayFile, date).map((x) => ({ id: x.id, name: x.name })),
    holidays: p.ahead.holidays,
    // D382: an occurrence of a series on a „zjazd” or a day of regeneration (its field „W dni szczególne” says „pytaj”) – kept or called off for the day.
    series: seriesQuestions(p.series, model.ctx.plan, model.dayFile, currentType, date).map((q) => ({ blockId: q.blockId, name: planName(q.blockId) })),
    dayType: currentType,
    lighter: p.ahead.lighter,
    deadlines: p.deadlines.map((x) => ({
      id: x.record.id,
      title: caseName(x.record, (id) => personName(names.rd, id)),
      due: dueBadge(x.record, p.casesToday)?.text.replace(/^Termin /, '').toLowerCase() ?? null
    })),
    order: null,
    // D1130: a row put away in „Czego nie używasz?” is no row here, so neither the window nor the bar's „Zatwierdź” writes anything for it.
    sideB: featureOn(names.rd, 'sideB') && sideBShown(date, asked[SIDE_B_ASKED] != null) ? `${plDayMonth(addDays(date, -7))}–${plDayMonth(addDays(date, -1))}` : null,
    ...(p.fixes !== undefined && featureOn(names.rd, 'sideB') ? { fixes: p.fixes, ...(p.fixesOpen?.length ? { fixesOpen: p.fixesOpen } : {}) } : {}),
    goals: !p.settingsUnread && featureOn(names.rd, 'goals') && goalsStepOpen(names.rd.goals[month], asked[GOALS_ASKED] != null, approvedByYouOf(model)) ? { month, name: monthName(month) } : null,
    boundary: null,
    ...(featureOn(names.rd, 'routines') ? {} : { noRoutines: true as const })
  }
}

/** Your answers that change the plan by themselves (a file's answer): the day is counted with them for the words. */
const planPick = (row: MorningRow, picks: MorningPicks) => (row.kind === 'session' && answerOf(row, picks) === 'no') || (row.kind === 'series' && answerOf(row, picks) === 'cancel')

/** What the day has to be counted with before the list is whole: the check-in and the sessions or occurrences called off. */
export interface PreviewNeed {
  write: MorningWrite
  withFile: boolean
  /** Nothing of these – the day as it is. */
  needed: boolean
  /** Changes with what the preview depends on (besides the day). */
  key: string
}

export function previewNeed(base: MorningListInput, picks: MorningPicks = {}): PreviewNeed {
  const write = morningWrite(base, picks)
  const answered = morningRows(base).filter((r) => planPick(r, picks))
  return { write, withFile: answered.length > 0, needed: write.checkin != null || answered.length > 0, key: JSON.stringify([write.checkin?.answers ?? null, answered.map((r) => r.id)]) }
}

/**
 * The day counted as it would be with the check-in and the answers written into today's file – on a copy, nothing is written by it; null – it cannot be counted
 * (`failed` hears why).
 */
export function previewDay(model: DayModel, need: PreviewNeed, w: MorningWorld, failed?: (e: unknown) => void): DayModel | null {
  if (!need.needed) return model
  const file = need.withFile ? need.write.files.find((f) => f.date === model.date)?.edit(model.data.dayFile).raw : undefined
  const at = model.ctx.now
  try {
    const events = need.write.checkin ? [...model.data.events, ...simEvents(model.ctx, [{ ...checkinEvent(model.date, need.write.checkin.answers), at }], at)] : model.data.events
    return countDay(model.date, { ...model.data, events, ...(file ? { dayFile: file } : {}) }, planInputsOf(w), at, w.rd.general.modules.energy, w.calibration)
  } catch (e) {
    failed?.(e)
    return null
  }
}

/** The event that approves the boundary at its proposal – the plan with it (D8); null – nothing to approve. */
export function approveEvents(model: DayModel): EventIn[] | null {
  const s = model.state
  if (s.boundary.approved != null || s.boundary.proposal == null) return null
  return [{ k: 'boundary.approve', day: model.date, boundary: atOf(s.grid, s.boundary.proposal), auto: false, plan: model.ctx.plan.map((b) => b.id) }]
}

/** The boundary as the clock shows it. */
export const boundaryClock = (m: Pick<DayModel, 'date' | 'state'>, idx: number): string => logicalClock(logicalMinuteOf(m.date, atOf(m.state.grid, idx)))

/**
 * The list whole: with „Gorszy dzień?” and „Ułóż pod energię” (`order` – the variant of the day of the preview) and the boundary „Zatwierdź” approves – of the
 * day with the answers; a change of the plan counted only at the click (its blocks are made then, `queued` – the sprawy ticked) – no hour beforehand.
 */
export function morningCounted(o: { base: MorningListInput; model: DayModel; preview: DayModel | null; order: Variant | null; picks?: MorningPicks; queued?: number }): { rows: MorningRow[]; write: MorningWrite; boundary: string | null } {
  const { base, model, preview, order, picks = {}, queued = 0 } = o
  const withPlan: MorningListInput = { ...base, worse: preview ? worseDayProposal({ on: model.state.settings.worseDay.propose, events: preview.ctx.events, file: model.dayFile }) : null, order: order?.label ?? null }
  const rows = morningRows(withPlan)
  const picked = (id: string, answer: string) => rows.some((r) => r.id === id && answerOf(r, picks) === answer)
  const later = picked(LIGHTER_ROW, 'change') || picked(WORSE_ROW, 'yes') || picked(ORDER_ROW, 'apply') || queued > 0
  const boundary = !later && preview && approveEvents(preview) ? boundaryClock(preview, preview.state.boundary.proposal!) : null
  const write = morningWrite({ ...withPlan, boundary: boundary ?? (approveEvents(model) ? 'po tych zmianach' : null) }, picks)
  if (queued) write.words.push(queued === 1 ? '1 sprawa do planu' : `sprawy do planu: ${queued}`)
  return { rows, write, boundary }
}
