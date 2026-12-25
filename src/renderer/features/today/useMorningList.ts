/**
 * The morning plan's list as the window has it (D1108, D1110): what waits – the check-in, the days not closed, the plan's questions, the due sprawy, „Strona B”
 * and the goals – gathered into the pure list of `shared/engine/morningList.ts`, with your answers (`store/ui.ts` `morning`) and what „Zatwierdź” writes for them.
 * One hook for the card and for the palette's „Zatwierdź plan” (Ctrl K, D1081).
 *
 * What the day would be with the answers (the energy after the check-in for „Ułóż pod energię” and „Gorszy dzień?”, the boundary after a session called off)
 * is counted beforehand on a copy of the day (`previewDay`) – nothing is written by it.
 */
import { useMemo } from 'react'
import { paths } from '@shared/data/paths'
import { morningMinutes, type morningCases } from '@shared/engine/cases'
import { checkinPreset, checkinSkipId, CHECKIN_QUESTIONS } from '@shared/engine/checkin'
import { approvedByYouOf, morningAhead, morningBase, morningCounted, morningDates, morningDayOf, morningDeadlines, morningInputsOf, morningOffered, NO_ASKED, previewDay, previewNeed, typeNowOf } from '@shared/engine/morningInput'
import { CHECKIN_ROW, morningClosing, type MorningPicks, type MorningRow, type MorningWrite } from '@shared/engine/morningList'
import type { ShortNight } from '@shared/engine/shortNight'
import type { Variant } from '@shared/engine/variants'
import type { WeekFix } from '@shared/engine/weekFixes'
import { monthOfDate } from '@shared/model/goals'
import { addDays } from '@shared/time/zone'
import { useCases, type CasesView, type MorningResult } from '../../store/cases'
import { useData } from '../../store/data'
import { useDay, useDayFiles, type DayModel } from '../../store/day'
import { morningOf, useUi } from '../../store/ui'
import { morningChosen } from '../cases/casesLogic'
import type { Names } from '../plan/blockView'
import { useUnclosedDays, type UnclosedDays } from '../ritual/useUnclosedDays'
import { checkinAnswersOf, checkinOpen, shortNightNote } from './checkinLogic'
import { energyOrderCached } from './dayActions'
import { stepPatch, suggestedGoalsOf } from './goalsStepLogic'
import type { MorningQueue } from './morningApprove'
import { useCheckinHint, useShortNight } from './shortNight'
import { useWeekFixes, worldNow } from './useWeekFixes'

export { morningDayOf } from '@shared/engine/morningInput'

/** The place of „Spałem krócej niż zwykle?” among the questions. */
const SLEEP_Q = CHECKIN_QUESTIONS.findIndex((q) => q.shortSleep)

const NO_FIXES: readonly WeekFix[] = []

/**
 * What the days around today ask: the holidays, the day after a „zjazd”, the notice of the shift of the sessions; yesterday counted (its blocks left running).
 * The files of the week around the day are read here.
 */
export function usePlanAsks(model: DayModel) {
  const { templates, lectures, seriesPlans, rd } = useData()
  const date = model.date
  const dates = useMemo(() => morningDates(date), [date])
  const raws = useDayFiles(dates)
  const inputs = useMemo(() => raws && morningInputsOf(model, raws, worldNow()), [raws, date, rd.settings, templates, lectures, seriesPlans, model.dayFile])
  const currentType = typeNowOf(model)
  // Each of these counts days of the week ahead: once per change of the data, not at every render.
  const ahead = useMemo(() => morningAhead(inputs, currentType), [inputs, currentType])
  // D715 (2): yesterday – its blocks left running behind.
  const before = useDay(addDays(date, -1))
  return { before, ...ahead }
}

/** The open list „Sprawy do planu”: what it offers, what is ticked, and the ones „Rozłóż w luki” takes. */
export interface MorningQueueView {
  cases: CasesView
  offered: ReturnType<typeof morningCases>
  /** What you changed against the list's own choice (D408); null – closed: nothing of it goes in. */
  toggled: string[] | null
  chosen: { requests: string[]; tasks: string[] }
}

export interface MorningList {
  rows: MorningRow[]
  picks: MorningPicks
  write: MorningWrite
  approvedByYou: boolean
  /** The check-in's row stands, with the words of the short night; `accepted` – it accepted itself (D1111: no question any more). */
  checkin: boolean
  accepted: boolean
  hint: ShortNight | null
  unclosed: UnclosedDays
  /** The boundary as „Zatwierdź” would approve it (null – none, or not counted before the click). */
  boundary: string | null
  /** „Ułóż pod energię” – its changes, listed on the row. */
  variant: Variant | null
  shift: ReturnType<typeof usePlanAsks>['shift']
  /** „Co poprawić” of Monday's „Strona B” (D1129) – none, or still counted: empty. */
  fixes: readonly WeekFix[]
  /** Today as the card has it read (another object with every read). */
  data: DayModel['data']
  queue: MorningQueueView
  /** The ticked sprawy as „Zatwierdź” takes them; null – none. */
  queueGo: (said: (r: MorningResult) => void) => MorningQueue | null
}

export function useMorningList(model: DayModel, names: Names): MorningList {
  const date = model.date
  const s = model.state
  const rd = useData((d) => d.rd)
  const requests = useData((d) => d.requests)
  const asked = model.dayFile?.asked ?? NO_ASKED
  const approvedByYou = approvedByYouOf(model)
  // D1111: accepted by itself – its row only says so, with „Zmień”.
  const accepted = model.energy.accepted === true
  const needCheckin = names.rd.general.modules.energy && (model.energy.checkinAt == null || accepted)
  const checkinSkipped = useUi((u) => u.checkinSkipped)
  // „Pomiń” here (the window) or in the day's log (UX13: the facts' answer, a „Cofnij” undoes it).
  const checkin = checkinOpen(needCheckin, checkinSkipped, date, s.facts.answers.has(checkinSkipId(date)))
  // D571: yesterday is read while the check-in is to come; the hint of this showing is kept (T2526).
  const own = checkinAnswersOf(useUi((u) => u.checkinAnswers), date)
  const kept = useUi((u) => u.morning)
  const { picks: chosen, queue: toggled } = morningOf(kept, date)
  const said = chosen.choice?.[CHECKIN_ROW]
  const hint = useCheckinHint(date, useShortNight(date, checkin && !accepted), own[SLEEP_Q] != null || said === 'usual' || said === 'short')
  const unclosed = useUnclosedDays(rd.ritualFrom != null)
  const series = useData((d) => d.series)
  const settingsUnread = useData((d) => d.unread.has(paths.settings))
  const { before, holidays, lighter, shift } = usePlanAsks(model)
  // The goals: „ustaw ▸” starts with the month before's numbers (D360) – yours over them.
  const month = monthOfDate(date)
  const picks: MorningPicks = useMemo(() => {
    const goals = stepPatch({ ...suggestedGoalsOf(month, rd.goals), ...chosen.goals })
    // „krótko spałem” chosen before the check-in accepted itself (D1111) is not lost: „Zmień” stands open with it as the questions have it.
    if (accepted && said === 'short') return { ...chosen, choice: { ...chosen.choice, [CHECKIN_ROW]: 'ask' }, answers: checkinPreset(true).map((p, i) => own[i] ?? p), goals }
    return { ...chosen, answers: own, goals }
  }, [chosen, own, month, rd.goals, accepted, said])

  // D409: the sprawy past their date and due within the threshold with no block today; D384, D408: what may go into the plan.
  const cases = useCases()
  const requestsOn = names.rd.general.modules.requests
  const offered = useMemo(() => morningOffered(cases.items, requestsOn), [cases.items, requestsOn])
  const deadlines = useMemo(() => morningDeadlines(cases.items, requestsOn, model.ctx.plan, cases.today, rd.general.deadlineDays, asked, offered), [cases.items, requestsOn, model.ctx.plan, cases.today, rd.general.deadlineDays, asked, offered])

  // D1129: the week as the click leaves it – with the days it closes (T6889).
  const week = useWeekFixes(date, asked, names, morningClosing(date, unclosed.open.map(morningDayOf), picks))
  const base = morningBase({ model, names, requests, series, checkin: checkin ? { shortNight: hint && !accepted ? shortNightNote(hint) : null, ...(accepted ? { accepted: true as const } : {}) } : null, unclosed: unclosed.open, before, ahead: { holidays, lighter }, deadlines, casesToday: cases.today, settingsUnread, ...week })
  // The day with the check-in and the sessions or occurrences called off – counted once per change of the day or of those answers.
  const need = previewNeed(base, picks)
  const preview = useMemo(() => previewDay(model, need, worldNow(), (e) => console.warn('plan poranny: dzień z odpowiedziami nie policzony', e)), [model, need.key])
  const variant = useMemo(() => (preview?.ctx ? energyOrderCached(preview, names) : null), [preview, names])
  const queueIds = toggled ? morningChosen(offered, toggled) : { requests: [], tasks: [] }
  const queued = queueIds.requests.length + queueIds.tasks.length
  const { rows, write, boundary } = morningCounted({ base, model, preview: preview?.ctx ? preview : null, order: variant, picks, queued })

  const queueGo = (said: (r: MorningResult) => void): MorningQueue | null => {
    if (!queued) return null
    const reqs = offered.requests.filter((x) => queueIds.requests.includes(x.record.id))
    const tasks = offered.tasks.filter((x) => queueIds.tasks.includes(x.record.id))
    return { ...queueIds, minutes: morningMinutes(reqs.map((x) => x.record), tasks.map((x) => x.record)), said }
  }
  return { rows, picks, write, approvedByYou, checkin, accepted: checkin && accepted, hint, unclosed, boundary, variant, shift, fixes: week.fixes ?? NO_FIXES, data: model.data, queue: { cases, offered, toggled, chosen: queueIds }, queueGo }
}
