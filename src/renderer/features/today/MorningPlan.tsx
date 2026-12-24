/**
 * The morning plan (spec „Plan poranny”): in order „Strona B tygodnia” on Monday and „Cele na <miesiąc>” (D360), the questions about symptoms (the first check-in – D73), then the
 * plan – the day's wake (in the header), blocks moved from yesterday, the questions of the session layer and of
 * holidays, a lighter day after a stationary „zjazd”, the announcement of the session shift, requests chosen from the
 * queue, the boundary to approve (approving it approves the plan – also from the header, D8) and its exception. The day's warnings
 * are not here: the side panel and the block's panel have them (D563 P10). „Gorszy dzień” (D587) – its button in the header always, its
 * proposal at the top of the plan (`WorseDay.tsx`). Every step can be skipped; nothing is blocked.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { marketDay } from '@shared/calendar/holidays'
import { setAsked, setCancelled, setSessionAnswer } from '@shared/data/dayEdits'
import { dueBadge } from '@shared/engine/caseDates'
import { checkinStates } from '@shared/engine/energy'
import { checkinSkipId } from '@shared/engine/reminders'
import { CHECKIN_DIFFERENT_TEXT, CHECKIN_ROW_TEXT, checkinEvent } from '@shared/engine/checkin'
import { keepText, morningKeep, type MorningKeep } from '@shared/engine/morningKeep'
import { worseDayProposal } from '@shared/engine/worseDay'
import { atOf } from '@shared/engine/grid'
import { behindAskKey, behindQuestions, behindText, fromYesterday, holidayQuestions, lighterDay, sessionQuestions, shiftNotice, type MorningInputs } from '@shared/engine/morning'
import { morningCases, morningMinutes, taskOfBlock } from '@shared/engine/cases'
import { dayPlan } from '@shared/engine/createDay'
import { freeStart } from '@shared/engine/planEdit'
import { seriesQuestions } from '@shared/engine/series'
import { durationLabel, logicalClock, plDate } from '@shared/format'
import { POOLS, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { dayFileFrom } from '@shared/model/plan'
import { categoryName } from '@shared/model/rd'
import { DAY_TYPE_NAMES } from '@shared/model/settings'
import { seriesAskText } from '@shared/seriesText'
import { monthOfDate } from '@shared/model/goals'
import { logicalMinuteOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { useCompact } from '../../components/compact'
import { Segmented, cx } from '../../components/ui'
import { morningAllDayLine } from './morningAllDay'
import { CalibrationCard } from '../calibration/CalibrationEntry'
import { SideBStep, sideBShown } from './SideBStep'
import { GoalsStep } from './GoalsStep'
import { checkinAnswersOf, checkinOpen, shortNightNote, shownAnswers } from './checkinLogic'
import { useCheckinHint, useShortNight } from './shortNight'
import type { ShortNight } from '@shared/engine/shortNight'
import { goalsStepOpen } from './goalsStepLogic'
import { WorseDayHead, WorseDayProposal } from './WorseDay'
import { isSaved, logEvents, useData } from '../../store/data'
import { useDay, useDayFiles, type DayModel } from '../../store/day'
import { useDense } from '../../store/density'
import { useBusy, useHeldBusy } from '../../lib/busy'
import { moveCase, planMorning, useCases, type MorningResult } from '../../store/cases'
import { caseTitle, isMorningChosen, morningChosen, morningDeadlines, morningPriorityLine } from '../cases/casesLogic'
import { rememberCasesView, rememberMatrixFilter } from '../cases/casesView'
import { queueRowText } from '../cases/casesUi'
import { DueMark } from '../cases/DueMark'
import { GapFillButton } from '../cases/GapFillButton'
import { gapCases } from '../cases/gapFill'
import { navigate, setCheckinAnswers, setCheckinSaved, toast, unfoldCheckin, useUi } from '../../store/ui'
import { blockName, type Names } from '../plan/blockView'
import { answerSeries } from '../series/seriesActions'
import { endBlockAt } from './blockNow'
import { arrangeDayBlocks, energyOrderCached, energyOrderKey, leaveEnergyOrder, saveDay, skipCheckinDay, skipDeadline, variantStarts } from './dayActions'
import { toRegenDay } from './regenDay'
import { approveEvents, approveMorning, approveShown } from './morningApprove'

/**
 * What the screen says after „Dodaj do planu” (`planMorning`, D384): nothing made (every chosen sprawa was planned or done meanwhile)
 * – the choice stays and the note says why; some left out – the choice is cleared as before and the note names them.
 */
export function morningOutcome(r: Pick<MorningResult, 'saved' | 'made' | 'skipped'>, name: (id: string) => string): { clear: boolean; note: string | null } {
  if (!r.saved) return { clear: false, note: null }
  if (r.made === 0) return { clear: false, note: 'Nic nie dodano – wybrane sprawy są już zaplanowane albo zrobione.' }
  return { clear: true, note: r.skipped.length ? `Pominięto: ${r.skipped.map(name).join(', ')} – są już zaplanowane albo zrobione.` : null }
}

/** No answers asked in the day's file yet (a stable value for the memo of the card „Terminy”). */
const NO_ASKED: Readonly<Record<string, string>> = {}

/** `shortSleep` – the question of a short night (D571): its hint and „tak” beforehand stand at it. */
const QUESTIONS: Array<{ pool: Pool; text: string; shortSleep?: true }> = [
  { pool: 'head', text: 'Trudno zebrać myśli?' },
  { pool: 'head', text: 'Spałem krócej niż zwykle?', shortSleep: true },
  { pool: 'emotions', text: 'Drażnią mnie pytania i rozmowy?' },
  { pool: 'emotions', text: 'Wczoraj było dużo kontaktu z ludźmi?' },
  { pool: 'senses', text: 'Potrzebuję ciemnych okularów?' },
  { pool: 'senses', text: 'Potrzebuję zatyczek?' },
  { pool: 'body', text: 'Ciało jest ciężkie, bolą mięśnie?' },
  { pool: 'body', text: 'Spałem niespokojnie?' }
]
/** The place of „Spałem krócej niż zwykle?” among the answers. */
const SLEEP_Q = QUESTIONS.findIndex((q) => q.shortSleep)
/** The row's „Zapisz” (D1068): every question „nie” – `poolsOf` of it is `USUAL_ANSWERS`, what the bar's „jak zwykle” writes (D1069). */
const NO_SYMPTOMS: readonly Answer[] = QUESTIONS.map(() => 0 as Answer)
/** The answers of the questions by pool, as the check-in's event holds them. */
const poolsOf = (answers: readonly Answer[]) => Object.fromEntries(POOLS.map((p) => [p, QUESTIONS.flatMap((q, i) => (q.pool === p ? [answers[i]!] : []))])) as Record<Pool, [Answer, Answer]>
const POOL_NAMES: Record<Pool, string> = { head: 'głowa', emotions: 'emocje', senses: 'bodźce', body: 'ciało' }
const EXCEPTION_REASONS = ['NFP', 'CPI', 'FOMC', 'inne dane']

/** The busy state of the card's writes that approve or undo the boundary: one for the header's „Zatwierdź” and the card's (a second click in the time of a save does nothing). */
type Busy = ReturnType<typeof useBusy>

export function MorningPlan({ model, names, anchor }: { model: DayModel; names: Names; anchor?: React.Ref<HTMLElement> }) {
  // The phone (D888, T4621): the fold and the opening by itself are of one day – another day starts them anew (a fold of yesterday is no fold of today).
  const compact = useCompact()
  return <MorningCard key={compact ? model.date : 'computer'} model={model} names={names} anchor={anchor} />
}

/**
 * The step the morning card is on (D8, D360): the check-in (the energy module on, not answered nor skipped), „Strona B tygodnia” on Monday, „Cele na
 * <miesiąc>”, else the plan itself (`planStep` – where „Zatwierdź” stands). One place for the card and for the palette's „Zatwierdź plan” (D1081).
 */
export function useMorningStep(model: DayModel, names: Names) {
  const s = model.state
  // The approval in force is yours (not one the first work block made, nor one opened again by „Cofnij”).
  const approvedByYou = s.boundary.approved != null && !s.boundary.auto
  const energyOn = names.rd.general.modules.energy
  const needCheckin = energyOn && model.energy.checkinAt == null
  const checkinSkipped = useUi((u) => u.checkinSkipped)
  // „Pomiń” here (the window) or in the day's log (UX13: the facts' answer, a „Cofnij” undoes it) – counted once per change.
  const skippedInLog = s.facts.answers.has(checkinSkipId(model.date))
  const checkin = useMemo(() => checkinOpen(needCheckin, checkinSkipped, model.date, skippedInLog), [needCheckin, checkinSkipped, model.date, skippedInLog])
  // On Monday „Strona B tygodnia” comes first (spec „Plan poranny”), until „Dalej” on any computer.
  const sideBClosed = useUi((u) => u.sideBClosed)
  const sideB = sideBShown(model.date, !!model.dayFile?.asked.sideB, sideBClosed)
  // Then „Cele na <miesiąc>” (D360): at every morning plan of the month until the goals are set or the step skipped – not
  // once the plan is approved by you (the morning is over).
  const month = monthOfDate(model.date)
  const goalsClosed = useUi((u) => u.goalsClosed)
  const goals = goalsStepOpen(names.rd.goals[month], month, goalsClosed, approvedByYou)
  return { approvedByYou, checkin, sideB, month, goals, planStep: !sideB && !goals && !checkin }
}

function MorningCard({ model, names, anchor }: { model: DayModel; names: Names; anchor?: React.Ref<HTMLElement> }) {
  const busy = useBusy()
  const s = model.state
  // The step the card is on (D1081: the palette's „Zatwierdź plan” reads the very same one – `useMorningStep`).
  const { approvedByYou, checkin, sideB, month, goals, planStep } = useMorningStep(model, names)
  // The phone (D879, X-9, T4608): the card starts folded – „Plan poranny · do zrobienia ▸”; opened, it covered the axis on opening „Dziś”.
  const compact = useCompact()
  const dense = useDense()
  // D888 (T4618): unless a check-in or a question of the plan waits – then it opens by itself (when one comes later too), never against a fold of yours.
  // The plan's questions are read once (`PlanAsksProbe`) – the step of the plan takes them (T4622).
  const [planAsks, setPlanAsks] = useState(false)
  // D571: yesterday is read while the check-in is to come (also during „Strona B” and „Cele”), so it shows with its hint at once; the
  // hint of this showing is kept here (T2526), so folding the card is no return to the screen.
  const night = useShortNight(model.date, checkin)
  const answeredSleep = checkinAnswersOf(useUi((u) => u.checkinAnswers), model.date)[SLEEP_Q] != null
  const hint = useCheckinHint(model.date, night, answeredSleep)
  // The day has its check-in now: the form saved here is gone (were it ever back – a check-in undone – it comes clean, never frozen).
  const checkinAt = model.energy.checkinAt
  useEffect(() => {
    if (checkinAt != null) setCheckinSaved(model.date, null)
  }, [checkinAt, model.date])
  // „Strona B” and „Cele” are steps, not questions to answer now: they wait folded (D888 names the check-in and the plan's questions). A plan approved by you
  // has answered its morning: a question of a day ahead (a holiday in 5 days) waits in the plan's step, it does not open the card at every visit (T4623).
  const waiting = compact && (checkin || (planAsks && !approvedByYou))
  const [open, setOpen] = useState(compact ? waiting : !approvedByYou)
  // Opened by a check-in that waits: its step first, before „Strona B” and „Cele” (T4623).
  const [byCheckin, setByCheckin] = useState(compact && checkin)
  const folded = useRef(false)
  useEffect(() => {
    if (!waiting || folded.current) return
    setOpen(true)
    if (checkin) setByCheckin(true)
  }, [waiting, checkin])
  // D1069: the bar's „pytania ▸” – the card open on the check-in's questions (before „Strona B” and „Cele”); the screen brings it into view and clears
  // `focus` after this (a child's effect runs first).
  const focus = useUi((u) => u.focus)
  useEffect(() => {
    if (focus !== 'checkin') return
    setOpen(true)
    setByCheckin(true)
    unfoldCheckin(model.date)
  }, [focus, model.date])
  // Today's all-day events: one information line under the header – no question, no step (D405).
  const allDayLine = morningAllDayLine(useData((d) => d.allDay), model.date)
  // The card's step; `asks` – the plan's questions read already (the phone), null – the plan's step reads them itself (a computer).
  const step = (asks: PlanAsks | null, keep: MorningKeep | null) => {
    if (checkin && byCheckin) return <Checkin key={model.date} model={model} hint={hint} />
    if (sideB) return <SideBStep model={model} />
    if (goals) return <GoalsStep key={month} month={month} />
    if (checkin) return <Checkin key={model.date} model={model} hint={hint} />
    return asks ? <Plan model={model} names={names} busy={busy} asks={asks} keep={keep} /> : <OwnPlan model={model} names={names} busy={busy} />
  }
  // D1076: „Zatwierdź” says beforehand what stays as it is – the plan's questions are read for it while it may stand (the plan not approved), also
  // with the card folded on a computer; once approved – only open, as before (the phone: always, D888).
  const probe = compact || (planStep && (open || s.boundary.approved == null))
  const body = (asks: PlanAsks | null, keep: MorningKeep | null) => (
    <>
      <MorningHeader model={model} open={open} plan={planStep} onToggle={() => (setOpen(!open), (folded.current = open))} busy={busy} keep={planStep ? keep : null} />
      {allDayLine && (
        <div className="px-4 pb-2.5 text-[12.5px] text-muted" data-testid="morning-allday">
          {allDayLine}
        </div>
      )}
      {/* D1076: folded – the words of the header's „Zatwierdź” under it (open, they stand by the card's own „Zatwierdź”). */}
      {!open && planStep && keep && keep.parts.length > 0 && approveShown(model, keep) && <KeepLine keep={keep} className="px-4 pb-2.5" />}
      {open && <div className="flex flex-col gap-3 border-t border-line px-4 py-3">{step(asks, keep)}</div>}
    </>
  )
  return (
    // D978 („Gęsta”): the folded card is 36 px, so the reach of its 30 px button (7 px out to 44 pt) pokes out of it – 2 px over it and 4 under keep it clear of the buttons beside (T4942).
    <section ref={anchor} className={cx('rounded-lg border border-line bg-panel', dense && 'mt-0.5 mb-1')} data-testid="morning-plan" data-prompt-card={approvedByYou ? undefined : 'true'}>
      {probe ? (
        <PlanAsksProbe model={model} names={names} onWaiting={setPlanAsks}>
          {(asks, keep) => body(asks, keep)}
        </PlanAsksProbe>
      ) : (
        body(null, null)
      )}
    </section>
  )
}

/** D1076: what „Zatwierdź” leaves as it is – „Zatwierdź zostawi: Sesja NY – jak w planie · Terminy – pominięte”. */
function KeepLine({ keep, className }: { keep: MorningKeep; className?: string }) {
  return (
    <div className={cx('text-[12px] text-muted', className)} data-testid="morning-keep">
      Zatwierdź zostawi: {keepText(keep)}
    </div>
  )
}

// The event that approves the boundary at its proposal (D8) – with „Zatwierdź”'s answers „bez zmian” (D1076) in `morningApprove.ts`.
export { approveEvents }

/**
 * The card's header (D8): its title and state, the fold on the left. `plan` – the step shown is the plan itself (not the questions
 * before it): with the boundary proposed and not approved, „Zatwierdź” stands here, so the plan is approved without scrolling the card down
 * to its end. It is a button of its own beside the fold's (a button in a button is none).
 */
export function MorningHeader({ model, open, plan, onToggle, busy: shared, keep = null }: { model: DayModel; open: boolean; plan: boolean; onToggle: () => void; busy?: Busy; keep?: MorningKeep | null }) {
  const own = useBusy()
  const compact = useCompact()
  const dense = useDense()
  const [busy, run] = shared ?? own
  const approvedByYou = model.state.boundary.approved != null && !model.state.boundary.auto
  // D1076: with the cards' answers „bez zmian” (`keep`) – also on a day without a boundary to approve, when cards wait.
  const approve = plan && approveShown(model, keep)
  const kept = keep && keep.parts.length ? keepText(keep) : null
  return (
    // The phone (T4814): the header wraps – „Gorszy dzień” and „Zatwierdź” go under the name when they do not fit beside it (at 130 % the name's
    // words were squeezed and broke mid-word: `overflow-wrap: anywhere` of the phone's page); its words never break.
    // D978: on „Gęsta” the folded card is 36 px (the 30 px button of „Gorszy dzień” between 2 px and the card's border), not 52.
    <div className={cx('flex items-center gap-2 px-4', dense ? 'py-0.5' : 'py-2.5', compact && 'flex-wrap justify-end')} data-testid="morning-plan-head">
      <button type="button" className={cx('flex min-w-0 items-center gap-2 text-left', compact ? 'flex-auto [overflow-wrap:normal]' : 'flex-1')} onClick={onToggle} aria-expanded={open} data-testid="morning-toggle">
        <span className="text-[13px] font-medium">Plan poranny</span>
        <span className="text-[12px] text-muted">{approvedByYou ? 'zatwierdzony' : 'do zrobienia'}</span>
        <span className="flex-1" />
        <span className="text-muted">{open ? '▴' : compact ? '▸' : '▾'}</span>
      </button>
      {/* „Gorszy dzień” (D587): always, while the card stands – whatever the step; accepted – its mark with „Cofnij”. */}
      <WorseDayHead model={model} busy={shared ?? own} />
      {approve && (
        <button type="button" className="btn btn-accent" disabled={busy} title={kept ? `Zatwierdź zostawi: ${kept}` : undefined} onClick={() => void run(async () => void (await approveMorning(model, keep ?? NO_KEEP)))} data-testid="morning-approve">
          Zatwierdź
        </button>
      )}
    </div>
  )
}

/** The first check-in: 8 questions, two per pool (D521: the body's too), no / a little / yes (spec „Pierwszy check-in”). */
/**
 * The first check-in; „Pomiń” – `skipCheckinDay` (the window at once, the day's log behind it, UX13) unless the caller gives its own;
 * „Pomiń” and „Zapisz” share the card's `useBusy` – one at a time. `hint` – the short night's hint of this showing (D571:
 * `useShortNight` and `useCheckinHint` in the morning plan, T2526).
 *
 * D1068: it starts with one row – „Czuję się jak zwykle · Zapisz · Coś jest inaczej ▸”; its „Zapisz” is the questions' „Zapisz” at eight „nie” (the
 * same function, the same event – `checkinEvent`). The questions show after „Coś jest inaczej ▸” (or the bar's „pytania ▸”), after a short night
 * (its „tak” beforehand – no row), with an answer of yours kept, or saved from them; „Pomiń” is theirs.
 */
export function Checkin({ model, onSkip, hint: given = null }: { model: DayModel; onSkip?: () => void; hint?: ShortNight | null }) {
  // In the store, per day (B5, D563): a trip to another screen and back keeps what you ticked.
  const own = checkinAnswersOf(useUi((u) => u.checkinAnswers), model.date)
  // From „Zapisz” the form stays as saved until the day has its check-in (`checkinSaved` in the store, T2526 – a fold of the card or
  // another screen and back too): the answers kept are cleared once it is written, so without it the form would fall back to the
  // answers beforehand – and a second „Zapisz” would write a second check-in. Set before the write, taken back when it is refused.
  const stored = useUi((u) => u.checkinSaved)
  const saved = stored?.date === model.date ? stored : null
  const hint = saved ? saved.hint : given
  // D571: after a short night „tak” stands beforehand at „Spałem krócej niż zwykle?” – only the form's state, your answer wins.
  const answers = saved ? saved.answers : shownAnswers(own, QUESTIONS.map((q) => (q.shortSleep && hint ? 2 : 0)))
  const byPool = poolsOf(answers)
  const result = checkinStates(byPool)
  const [busy, run] = useBusy()
  const unfolded = useUi((u) => u.checkinUnfolded) === model.date
  const row = !hint && !unfolded && own.every((a) => a == null) && (!saved || saved.answers.every((a) => a === 0))
  // `given` – the answers saved: the questions' as they stand, the row's eight „nie”.
  const save = (fewer: boolean, given: readonly Answer[] = answers) =>
    run(async () => {
      if (useUi.getState().checkinSaved?.date === model.date) return
      setCheckinSaved(model.date, { answers: given, hint })
      let ok = false
      try {
        ok = await logEvents([checkinEvent(model.date, poolsOf(given))])
      } finally {
        if (!ok) setCheckinSaved(model.date, null)
      }
      if (!ok) return
      setCheckinAnswers(model.date, null)
      if (!fewer) return
      await window.rd.timer({ a: 'fewer', day: model.date }).catch((e: unknown) => toast(`Nie włączono „mniej pytań”: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000))
    })
  if (row)
    return (
      <div className="flex flex-wrap items-center gap-2" data-testid="checkin">
        <span className="text-[13px] phone:text-[13.5px]" data-testid="checkin-usual">
          {CHECKIN_ROW_TEXT}
        </span>
        <button type="button" className="btn btn-accent" disabled={busy || saved != null} onClick={() => void save(false, NO_SYMPTOMS)} data-testid="checkin-usual-save">
          Zapisz
        </button>
        <button type="button" className="btn" disabled={busy || saved != null} onClick={() => unfoldCheckin(model.date)} aria-expanded={false} data-testid="checkin-unfold">
          {CHECKIN_DIFFERENT_TEXT}
        </button>
      </div>
    )
  return (
    <div className="flex flex-col gap-2 phone:gap-1" data-testid="checkin">
      <span className="text-[12.5px] text-muted">Pytania o objawy – z nich aplikacja wylicza energię na dziś (nie oceniasz jej liczbą).</span>
      {QUESTIONS.map((q, i) => (
        <div key={q.text} className="flex flex-col gap-0.5" data-checkin-row>
          {/* D991 (phone): one question = one row – the name on the left (it takes what is left, wraps), the three answers side by side on the right (`flex-nowrap`);
              on a narrow screen or a larger text the answers go under the name, never one under another. */}
          <div className="flex items-center gap-3 phone:flex-wrap phone:gap-x-2 phone:gap-y-1 phone:[&>[role=radiogroup]]:shrink-0 phone:[&>[role=radiogroup]]:flex-nowrap">
            <span className="w-[300px] phone:min-w-0 phone:flex-[1_1_9rem] phone:text-[13.5px] phone:leading-[1.2]" data-testid={`checkin-name-${i}`}>{q.text}</span>
            <Segmented
              value={answers[i]!}
              options={[
                { value: 0 as Answer, label: 'nie' },
                { value: 1 as Answer, label: 'trochę' },
                { value: 2 as Answer, label: 'tak' }
              ]}
              onChange={(v) => saved || setCheckinAnswers(model.date, own.map((a, j) => (j === i ? v : a)))}
              aria-label={q.text}
              data-testid={`checkin-${i}`}
            />
          </div>
          {/* The hint stays after your answer: it is what yesterday's logs say, not a choice. */}
          {q.shortSleep && hint && (
            <span className="text-[12px] text-muted" data-testid="checkin-short-night">
              {shortNightNote(hint)}
            </span>
          )}
        </div>
      ))}
      <span className="text-[12px] text-muted">
        Wynik: {POOLS.map((p) => `${POOL_NAMES[p]} ${result[p]}`).join(' · ')}
      </span>
      <div className="flex gap-2">
        <button type="button" className="btn btn-accent" disabled={busy || saved != null} onClick={() => void save(false)} data-testid="checkin-save">
          Zapisz
        </button>
        {/* „Drażnią mnie pytania” – tak: the proposal of „mniej pytań” is here, in the check-in itself (spec „Cisza”). */}
        {answers[2] === 2 && (
          <button type="button" className="btn" disabled={busy || saved != null} onClick={() => void save(true)} data-testid="checkin-save-fewer">
            Zapisz i włącz „mniej pytań”
          </button>
        )}
        <button type="button" className="btn" disabled={busy || saved != null} onClick={() => void run(async () => (onSkip ? onSkip() : void (await skipCheckinDay(model.date))))} data-testid="checkin-skip">
          Pomiń
        </button>
      </div>
    </div>
  )
}

/**
 * What the plan step asks and tells of the days ahead (`Plan` shows it; the phone's folded card counts the questions of it, D888, T4618): the sessions asked,
 * the holidays, the series on a day of a kind that asks, and the two notices. The files of the week around the day are read here.
 */
export function usePlanAsks(model: DayModel) {
  const { templates, lectures, series, seriesPlans, rd } = useData()
  const date = model.date
  const s = model.state
  const dates = useMemo(() => Array.from({ length: 9 }, (_, i) => addDays(date, i - 1)), [date])
  const raws = useDayFiles(dates)
  const inputs: MorningInputs | null = useMemo(
    () =>
      raws && {
        date,
        changes: rd.settings,
        templates,
        lectures,
        series: seriesPlans,
        holidays: marketDay,
        files: (d) => (d === date ? model.dayFile : raws[d] ? dayFileFrom(raws[d], d) : null)
      },
    [raws, date, rd.settings, templates, lectures, seriesPlans, model.dayFile]
  )
  const currentType = s.facts.snapshots.at(-1)?.dayType ?? model.snapshot.dayType
  const sessionsAsk = sessionQuestions(model.snapshot, model.dayFile, date)
  // Each of these counts days of the week ahead: once per change of the data, not at every render.
  const ahead = useMemo(
    () =>
      inputs
        ? { holidays: holidayQuestions(inputs), lighter: lighterDay(inputs, currentType), shift: shiftNotice(inputs) }
        : { holidays: [], lighter: false, shift: null },
    [inputs, currentType]
  )
  // D382: an occurrence of a series on a „zjazd” or a day of regeneration (its field „W dni szczególne” says „pytaj”) – kept or called off for the day.
  const seriesAsk = seriesQuestions(series, model.ctx.plan, model.dayFile, currentType, date)
  // D715 (2): yesterday – its blocks left running behind (`BehindQuestions`).
  const before = useDay(addDays(date, -1))
  return { raws, currentType, sessionsAsk, seriesAsk, before, ...ahead }
}

export type PlanAsks = ReturnType<typeof usePlanAsks>

/**
 * D888 (T4618): the questions of the plan that wait for an answer (the sessions, the holidays, the series, a block left behind from yesterday) – the phone's
 * folded card opens by itself while any waits. Mounted only on the phone (it reads the week's files and yesterday on its own).
 */
function PlanAsksProbe({ model, names, onWaiting, children }: { model: DayModel; names: Names; onWaiting: (waiting: boolean) => void; children: (asks: PlanAsks, keep: MorningKeep) => ReactNode }) {
  const asks = usePlanAsks(model)
  const keep = useMorningKeep(model, names, asks)
  const { sessionsAsk, holidays, seriesAsk, before } = asks
  const begunToday = [...model.state.facts.blocks.values()].some((f) => f.startedAt != null)
  const behind = before ? behindQuestions(before.state, model.dayFile?.asked ?? NO_ASKED, begunToday).length : 0
  const waiting = sessionsAsk.length + holidays.length + seriesAsk.length + behind > 0
  useEffect(() => {
    onWaiting(waiting)
  }, [waiting, onWaiting])
  // The step of the plan (when the card is open) takes these – read once, not again by the step (T4622).
  return <>{children(asks, keep)}</>
}

/** Nothing for „Zatwierdź” to answer – the approval alone. */
const NO_KEEP: MorningKeep = { parts: [], files: [] }

/**
 * D1076: the cards of the plan waiting for an answer, as `Plan` shows them, and what „Zatwierdź” writes for them (`morningKeep`): „Gorszy dzień?”,
 * yesterday's blocks left behind, the sessions, the holidays and the series asked of, the lighter day, „Terminy”, „Ułóż pod energię”. Over the plan's
 * questions read already (`asks`) – the palette's „Zatwierdź plan” (Ctrl K) reads them with `usePlanAsks` and calls `approveMorning` with this.
 */
export function useMorningKeep(model: DayModel, names: Names, asks: PlanAsks): MorningKeep {
  const rd = useData((d) => d.rd)
  const { items, today: caseToday } = useCases()
  const requestsOn = names.rd.general.modules.requests
  const asked = model.dayFile?.asked ?? NO_ASKED
  const offered = useMemo(() => morningCases(items), [items])
  const deadlines = useMemo(() => morningDeadlines(items, requestsOn, model.ctx.plan, caseToday, rd.general.deadlineDays, asked, offered), [items, requestsOn, model.ctx.plan, caseToday, rd.general.deadlineDays, asked, offered])
  const order = useMemo(() => energyOrderCached(model, names), [model, names])
  const before = asks.before
  const begunToday = [...model.state.facts.blocks.values()].some((f) => f.startedAt != null)
  const behind = before ? behindQuestions(before.state, asked, begunToday) : []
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
  return morningKeep({
    date: model.date,
    worseDay: worseDayProposal({ on: model.state.settings.worseDay.propose, events: model.ctx.events, file: model.dayFile }) != null,
    behind: behind.map((q) => ({ day: q.day, block: q.block, name: behindName(q.block) })),
    sessions: asks.sessionsAsk.map((x) => ({ id: x.id, name: x.name })),
    holidays: asks.holidays.map((q) => ({ date: q.date })),
    series: asks.seriesAsk.map((q) => ({ blockId: q.blockId, name: planName(q.blockId) })),
    lighter: asks.lighter,
    deadlines: deadlines.map((x) => x.record.id),
    energyOrder: order != null
  })
}

/** The plan's step reading its questions itself – a computer (the card mounts it only open). */
function OwnPlan({ model, names, busy }: { model: DayModel; names: Names; busy: Busy }) {
  return <Plan model={model} names={names} busy={busy} asks={usePlanAsks(model)} />
}

function Plan({ model, names, busy: approving, asks, keep = null }: { model: DayModel; names: Names; busy: Busy; asks: PlanAsks; keep?: MorningKeep | null }) {
  const rd = useData((d) => d.rd)
  const templates = useData((d) => d.templates)
  const date = model.date
  const s = model.state
  const g = s.grid
  const lm = (idx: number) => logicalClock(logicalMinuteOf(date, atOf(g, idx)))
  const { raws, currentType, sessionsAsk, holidays, lighter, shift, seriesAsk, before } = asks
  const raw = model.data.dayFile
  const yesterday = fromYesterday(model.ctx.plan, date)
  // D384: the step of requests offers the requests not done and not planned (not those of „Kiedyś / Może”) and the tasks of
  // „Dziś” (`morningCases`); the requests chosen make one block, each task its own.
  const { items: caseItems, today: caseToday } = useCases()
  const requestsOn = names.rd.general.modules.requests
  const offered = useMemo(() => morningCases(caseItems), [caseItems])
  const queued = requestsOn ? offered.requests : []
  const dayTasks = offered.tasks
  // D624: what „Rozłóż w luki” takes – the sprawy of „Dziś” without a block (a part of what the step offers).
  const gapItems = useMemo(() => gapCases(caseItems, requestsOn), [caseItems, requestsOn])
  // D408: the tasks of „Dziś” are chosen at once, the requests are not – `toggled` is what you changed against that.
  // D409: the card „Terminy” – the sprawy past their date and due within the threshold (`general.deadlineDays`) that have no block today;
  // „Na Dziś” moves one to the list „Dziś” (then the step above offers it), „Pomiń” leaves it out to the day's end (the day's `asked`).
  const deadlines = useMemo(() => morningDeadlines(caseItems, requestsOn, model.ctx.plan, caseToday, rd.general.deadlineDays, model.dayFile?.asked ?? NO_ASKED, offered), [caseItems, requestsOn, model.ctx.plan, caseToday, rd.general.deadlineDays, model.dayFile, offered])
  // D450: one line of the sprawy „Ważne i pilne” of „Dziś” and „W tym tygodniu” that have no place in today's plan; nothing blocks.
  const priorityLine = useMemo(() => morningPriorityLine(caseItems, requestsOn, model.ctx.plan, caseToday), [caseItems, requestsOn, model.ctx.plan, caseToday])
  const [toggled, setToggled] = useState<string[]>([])
  // What the last „Dodaj do planu” left out or did not do (`morningOutcome`); gone with the next change of the choice.
  const [note, setNote] = useState<string | null>(null)
  const chosen = morningChosen({ requests: queued, tasks: dayTasks }, toggled)
  const approved = s.boundary.approved
  const proposal = s.boundary.proposal

  const answerHoliday = async (q: (typeof holidays)[number], keep: boolean) => {
    const before = raws?.[q.date] ?? null
    await saveDay(q.date, before, (r) => {
      let next = setAsked(r, 'holiday', keep ? 'yes' : 'no')
      if (!keep) {
        for (const id of q.sessions) next = setSessionAnswer(next, id, 'no')
        for (const id of q.lectures) next = setCancelled(next, id, true)
      }
      return next
    })
  }

  const [busy, run] = useBusy()
  const answerSeriesAsk = (blockId: string, name: string, keep: boolean) => run(() => answerSeries(date, blockId, keep, keep ? null : `Odwołany na dziś: ${name}`))
  // In its turn (`planMorning`): only what is still not planned and not done (a second click adds nothing); the requests
  // as one block, then each task, one after another from the first free place of the day.
  const addChosen = () =>
    run(async () => {
      const reqs = queued.filter((x) => chosen.requests.includes(x.record.id))
      const tasks = dayTasks.filter((x) => chosen.tasks.includes(x.record.id))
      const start = freeStart(s, s.now, morningMinutes(reqs.map((x) => x.record), tasks.map((x) => x.record)))
      // T3149: the day's whole plan (its snapshot with the file) for the start a begun block „po:” an old block taken out keeps.
      const r = await planMorning(date, raw, { requests: reqs.map((x) => x.record.id), tasks: tasks.map((x) => x.record.id) }, start, (d, file) => (d === date ? dayPlan(model.ctx.snapshot, file) : undefined))
      const offeredNow = [...queued, ...dayTasks]
      const out = morningOutcome(r, (id) => {
        const x = offeredNow.find((o) => o.record.id === id)
        return x ? caseTitle(x.record, names.rd) : 'sprawa'
      })
      if (out.clear) setToggled([])
      setNote(out.note)
    })

  return (
    <div className="flex flex-col gap-3 text-[12.5px]" data-testid="morning-steps">
      {/* D570, D587: after the check-in worse in two pools or more – only with the setting on. */}
      <WorseDayProposal model={model} busy={approving} />
      <CalibrationCard model={model} />
      {yesterday.length > 0 && (
        <Card>
          Z wczoraj: {yesterday.map((b) => blockName(b, names)).join(', ')} (+{durationLabel(yesterday.reduce((m, b) => m + b.durationMin, 0))})
        </Card>
      )}
      <BehindQuestions model={model} names={names} before={before} />
      {sessionsAsk.map((x) => (
        <Card key={x.id} data-testid={`ask-session-${x.id}`}>
          <span className="flex-1">Sesja {x.name} dziś?</span>
          <button type="button" className="btn" onClick={() => void saveDay(date, raw, (r) => setSessionAnswer(r, x.id, 'yes'))}>
            Tak
          </button>
          <button type="button" className="btn" onClick={() => void saveDay(date, raw, (r) => setSessionAnswer(r, x.id, 'no'))} data-testid={`ask-session-${x.id}-no`}>
            Nie
          </button>
        </Card>
      ))}
      {holidays.map((q) => (
        <Card key={q.date} data-testid="ask-holiday">
          <span className="flex-1">{q.text}</span>
          <button type="button" className="btn" onClick={() => void answerHoliday(q, true)}>
            Tak, zostaw
          </button>
          <button type="button" className="btn" onClick={() => void answerHoliday(q, false)}>
            Nie
          </button>
        </Card>
      ))}
      {seriesAsk.map((q) => {
        const name = blockName(model.ctx.plan.find((b) => b.id === q.blockId)!, names)
        return (
          <Card key={q.blockId} data-testid="ask-series">
            <span className="flex-1">
              {seriesAskText(name)} <span className="text-muted">– dziś: {DAY_TYPE_NAMES[currentType].toLowerCase()}</span>
            </span>
            <button type="button" className="btn" disabled={busy} onClick={() => void answerSeriesAsk(q.blockId, name, true)} data-testid="ask-series-keep">
              Zostaw
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => void answerSeriesAsk(q.blockId, name, false)} data-testid="ask-series-cancel">
              Odwołaj
            </button>
          </Card>
        )
      })}
      {/* D1104: the day changed here in one click („Cofnij” – the whole day back), or left as it is. */}
      {lighter && (
        <Card data-testid="ask-lighter">
          <span className="flex-1">Wczoraj był zjazd stacjonarny – może lżejszy dzień?</span>
          <button type="button" className="btn" disabled={busy} onClick={() => void run(() => toRegenDay(model, rd, templates))} data-testid="ask-lighter-change">
            Zmień na regeneracyjny
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void saveDay(date, raw, (r) => setAsked(r, 'lighterDay', 'seen'))} data-testid="ask-lighter-keep">
            Zostaw
          </button>
        </Card>
      )}
      {shift && (
        <Card data-testid="shift-notice">
          Od {plDate(shift.from)} sesje zaczynają się godzinę wcześniej ({shift.starts.map((x) => `${x.name} ${x.at}`).join(', ')}); pobudka w dni z sesjami też o godzinę wcześniej.
          {shift.collisions.length > 0 && ` Kolizje: ${shift.collisions.map((c) => c.text).join('; ')}.`}
        </Card>
      )}
      {deadlines.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded border border-line px-3 py-2" data-testid="deadline-card">
          <span className="text-muted">Terminy – sprawy po terminie i z terminem w najbliższych dniach, bez bloku na dziś:</span>
          {deadlines.map((x) => {
            const badge = dueBadge(x.record, caseToday)
            return (
              <div key={x.record.id} className="flex flex-wrap items-center gap-2" data-testid="deadline-item" data-case={x.record.id}>
                <span className="min-w-0 flex-1 truncate">{queueRowText(x, names.rd)}</span>
                {badge && <DueMark badge={badge} />}
                <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => void (await moveCase(x.record.id, 'today')))} data-testid="deadline-today">
                  Na Dziś
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => void (await skipDeadline(date, raw, x.record.id)))} data-testid="deadline-skip">
                  Pomiń
                </button>
              </div>
            )
          })}
        </div>
      )}
      {priorityLine && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-line px-3 py-2" data-testid="priority-line">
          <span className="flex-1" data-testid="priority-line-text">
            {priorityLine}
          </span>
          {/* The matrix puts them all under „Ważne i pilne”, whichever list they stand on – the page opens on it. */}
          <button type="button" className="btn" onClick={() => (rememberCasesView('matrix'), rememberMatrixFilter('all'), navigate('requests'))} data-testid="priority-line-open">
            Pokaż w „Sprawach”
          </button>
        </div>
      )}
      {(queued.length > 0 || dayTasks.length > 0) && (
        <div className="flex flex-col gap-1.5 rounded border border-line px-3 py-2" data-testid="queue-pick">
          <span className="text-muted">
            {queued.length > 0 && dayTasks.length > 0 ? 'Prośby z kolejki i zadania z „Dziś” – wybrane prośby będą jednym blokiem, każde zadanie swoim:' : queued.length > 0 ? 'Prośby z kolejki – wybrane razem będą jednym blokiem:' : 'Zadania z „Dziś” – każde wybrane będzie swoim blokiem:'}
          </span>
          {[...queued, ...dayTasks].map((x) => {
            // D454: the sprawy of this step are not on the card „Terminy” – their badge of the due date stands here.
            const badge = dueBadge(x.record, caseToday)
            return (
              <label key={x.record.id} className="flex items-center gap-2" data-testid="queue-item" data-case={x.record.id}>
                <input type="checkbox" checked={isMorningChosen(x.record.kind, x.record.id, toggled)} onChange={() => (setNote(null), setToggled(toggled.includes(x.record.id) ? toggled.filter((id) => id !== x.record.id) : [...toggled, x.record.id]))} />
                <span>{queueRowText(x, names.rd)}</span>
                {badge && <DueMark badge={badge} />}
                <span className="num ml-auto text-muted">{durationLabel(x.estimateMin)}</span>
              </label>
            )
          })}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn" disabled={!(chosen.requests.length + chosen.tasks.length) || busy} onClick={() => void addChosen()} data-testid="queue-add">
              Dodaj do planu
            </button>
            {/* D624: every sprawa of „Dziś” without a block, in the list's order, into today's gaps – the choice above does not matter. */}
            <GapFillButton model={model} items={gapItems} busy={[busy, run]} />
          </div>
          {note && (
            <span className="text-[12px] text-rose" role="status" data-testid="queue-note">
              {note}
            </span>
          )}
        </div>
      )}
      {/* D563 P10: the day's warnings are not here – the side panel and the block's panel have them (`DayWarnings`). */}
      <EnergyOrder model={model} names={names} />
      <Boundary model={model} lm={lm} approved={approved} proposal={proposal} busy={approving} keep={keep} />
    </div>
  )
}

/**
 * „Ułóż pod energię” (D369, D374, D377): today's plan in another order of its flexible blocks, when the lowest energy of the
 * day is low and the order clearly raises it – the variant with its changes of order; „Ułóż” changes the plan at once,
 * „Cofnij” in the bar (D313); „Zostaw” hides the card to the day's end (the day's `asked`, like the plan's other questions);
 * „Ułóż” on a plan already so – the note „Plan już jest tak ułożony.” and the card goes (D379, T622).
 * Counted again only when the plan, the log or the energy change (`energyOrderCached`, T616), not at each count of the clock.
 */
function EnergyOrder({ model, names }: { model: DayModel; names: Names }) {
  const variant = useMemo(() => energyOrderCached(model, names), [model, names])
  const key = useMemo(() => energyOrderKey(model), [model])
  // „Ułóż” found the plan already so (D379): the card goes – until the day changes (its key).
  const [gone, setGone] = useState<string | null>(null)
  const [busy, run] = useBusy()
  if (!variant || gone === key) return null
  const arrange = () =>
    run(async () => {
      if ((await arrangeDayBlocks(model.date, model.data.dayFile, variantStarts(model.ctx.plan, variant), variant.label, model.ctx)).already) setGone(key)
    })
  const leave = () => run(async () => void (await leaveEnergyOrder(model.date, model.data.dayFile)))
  return (
    <div className="flex flex-col gap-1.5 rounded border border-line px-3 py-2" data-testid="energy-order">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1" data-testid="energy-order-label">
          {variant.label}
        </span>
        <button type="button" className="btn" disabled={busy} onClick={() => void arrange()} data-testid="energy-order-apply">
          Ułóż
        </button>
        <button type="button" className="btn" disabled={busy} onClick={() => void leave()} data-testid="energy-order-leave">
          Zostaw
        </button>
      </div>
      {variant.details?.length ? (
        <ul className="flex flex-col gap-0.5 text-[12px] text-muted" data-testid="energy-order-details">
          {variant.details.map((d, i) => (
            <li key={`${i}:${d}`}>{d}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

/**
 * D715 (2): the flexible blocks of the day before left running behind with no end (they hold the bar no more; nothing ends by itself) – „„X” biegnie w tle
 * od wczoraj HH:MM · Skończyłem o planowanym końcu · Zostaw”; once something has begun today, its block in front too („„X” biegnie od wczoraj HH:MM”). „Skończyłem…” – its end that day at its planned end, done (`endBlockAt` – „Zakończ o…” with
 * the block's day; its line „Zakończono o HH:MM · Cofnij”; a block of a task – the task ticked off too, D1095); „Zostaw” – nothing written of the block, the answer in today's `asked` (asked once).
 */
export function BehindBefore({ model, names }: { model: DayModel; names: Names }) {
  return <BehindQuestions model={model} names={names} before={useDay(addDays(model.date, -1))} />
}

/** `BehindBefore` over yesterday read already (`before`; null – not yet). */
function BehindQuestions({ model, names, before }: { model: DayModel; names: Names; before: DayModel | null }) {
  const requests = useData((s) => s.requests)
  // D949 (T5224): „Skończyłem…” written – the card goes only with yesterday read again (after the view), so it holds until that read or 5 s; a click in
  // the gap would end it again (refused – the block is over). „Zostaw” written – the card goes with today read again (its `asked`): its own hold, on
  // today's read (yesterday's read would free „Skończyłem…” too early, and the other way round). Both buttons are off while either holds. T5227: free
  // again, the next card may stand where the pressed one was – a click in the same spot within 0,4 s, or the rest of a double click, is skipped (the
  // hooks' guard).
  const [finishing, finish] = useHeldBusy([before?.data])
  const [keeping, keep] = useHeldBusy([model.data])
  const busy = finishing || keeping
  if (!before) return null
  // Review xhigh r4: once something has begun today, yesterday's block in front holds the bar no more – it is asked of too.
  const begunToday = [...model.state.facts.blocks.values()].some((f) => f.startedAt != null)
  const questions = behindQuestions(before.state, model.dayFile?.asked ?? NO_ASKED, begunToday)
  const nameOf = (id: string) => {
    const b = before.ctx.plan.find((x) => x.id === id)
    if (b) return blockName(b, names)
    const info = before.state.blocks.find((x) => x.id === id)
    return info ? categoryName(names.rd, info.categoryId) : 'blok'
  }
  return (
    <>
      {questions.map((q) => (
        <Card key={q.block} data-testid={`ask-behind-${q.block}`}>
          <span className="flex-1">{behindText(nameOf(q.block), q.from, q.behind)}</span>
          <button type="button" className="btn" disabled={busy} onClick={() => void finish(() => endBlockAt(q.day, q.block, q.end, undefined, { overDone: true, task: taskOfBlock(before.ctx.plan, requests, q.block)?.id ?? null }))} data-testid="ask-behind-finish">
            Skończyłem o planowanym końcu
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void keep(() => saveDay(model.date, model.data.dayFile, (r) => setAsked(r, behindAskKey(q.day, q.block), 'keep')).then(isSaved))} data-testid="ask-behind-keep">
            Zostaw
          </button>
        </Card>
      ))}
    </>
  )
}

function Card({ children, ...rest }: { children: React.ReactNode; 'data-testid'?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border border-line px-3 py-2" data-testid={rest['data-testid']}>
      {children}
    </div>
  )
}

/** The boundary to approve (approving it approves the plan) and its exception, up to +3 h with a reason (spec). */
export function Boundary({ model, lm, approved, proposal, busy: shared, keep = null }: { model: DayModel; lm: (i: number) => string; approved: number | null; proposal: number | null; busy?: Busy; keep?: MorningKeep | null }) {
  const s = model.state
  const date = model.date
  const [exception, setException] = useState(false)
  const [minutes, setMinutes] = useState(60)
  const [reason, setReason] = useState('NFP')
  const [thisMonth, setThisMonth] = useState<number | null>(null)
  const own = useBusy()
  const [busy, run] = shared ?? own
  useEffect(() => {
    if (!exception) return
    // Unknown now: no count and no warning (the exception is still possible).
    void window.rd
      .monthEvents(date.slice(0, 7), ['boundary.exception'])
      .then((e) => setThisMonth(e.length))
      .catch(() => setThisMonth(null))
  }, [exception, date])
  const log = (events: Parameters<typeof logEvents>[0], then?: () => void) => run(async () => void ((await logEvents(events)) && then?.()))
  const maxMin = s.settings.exceptionMaxMin
  const steps = [30, 60, 90, 120, 180].filter((m) => m <= maxMin)
  const warnFrom = s.settings.exceptionWarnFrom
  const approvedByYou = approved != null && !s.boundary.auto
  // The bar's way (A6-11): the approvals leave the facts, not only the boundary opened again.
  const undo = () =>
    run(async () => {
      try {
        const r = await window.rd.timer({ a: 'undoApproval', day: date })
        if (!r.ok) toast(`Nie cofnięto: ${r.why ?? 'granica nie jest zatwierdzona'}`, 'info')
      } catch (e) {
        toast(`Nie cofnięto: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
      }
    })
  return (
    <div className="flex flex-col gap-2 rounded border border-line-strong px-3 py-2.5" data-testid="boundary">
      {approved != null ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Plan zatwierdzony · granica <span className="num text-lamp">{lm(approved)}</span>
            {s.boundary.auto ? ' (zatwierdzona sama przy starcie pierwszego bloku pracy)' : ''}
          </span>
          {approvedByYou && (
            <button type="button" className="btn" disabled={busy} onClick={() => void undo()} data-testid="boundary-undo">
              Cofnij zatwierdzenie
            </button>
          )}
        </div>
      ) : proposal != null ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            Propozycja granicy: <span className="num text-lamp">{lm(proposal)}</span> (koniec ostatniego bloku pracy + {s.settings.boundaryBufferMin} min, najpóźniej {lm(s.boundary.max)}
            {/* D587: on a worse day the proposal is earlier – the card says by how much it is now (none – no note). */}
            {s.boundary.worseMin ? <span data-testid="boundary-worse">; gorszy dzień – {durationLabel(s.boundary.worseMin)} wcześniej</span> : null})
          </span>
          {/* D1076: with the cards' answers „bez zmian”, said beforehand (`KeepLine`). */}
          <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void run(async () => void (await approveMorning(model, keep ?? NO_KEEP)))} data-testid="boundary-approve">
            Zatwierdź
          </button>
          {keep && keep.parts.length > 0 && <KeepLine keep={keep} className="basis-full" />}
        </div>
      ) : (
        <>
          <span>Dzień bez pracy – granica jest dotrzymana, dopóki nie dodasz bloku pracy.</span>
          {/* D1076: a day without a boundary to approve – „Zatwierdź” answers the cards that wait, nothing else. */}
          {keep && keep.parts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void run(async () => void (await approveMorning(model, keep)))} data-testid="boundary-approve">
                Zatwierdź
              </button>
              <KeepLine keep={keep} className="basis-full" />
            </div>
          )}
        </>
      )}
      {!exception ? (
        <button type="button" className={cx('self-start text-[12px] text-muted hover:text-fg')} onClick={() => setException(true)} data-testid="exception-open">
          + Wyjątek granicy (dni z danymi makro)
        </button>
      ) : (
        <div className="flex flex-col gap-2" data-testid="exception">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted">Przesuń maksimum o</span>
            <Segmented value={minutes} options={steps.map((m) => ({ value: m, label: `+${durationLabel(m)}` }))} onChange={setMinutes} aria-label="Wyjątek granicy" />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-muted">Powód</span>
            {EXCEPTION_REASONS.map((r) => (
              <button key={r} type="button" className="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>
                {r}
              </button>
            ))}
          </div>
          {thisMonth != null && thisMonth + 1 >= warnFrom && (
            <p className="text-rose" data-testid="exception-warning">
              To będzie {thisMonth + 1}. wyjątek w tym miesiącu – jest możliwy, ale granica traci swoją rolę, gdy przesuwa się co kilka dni.
            </p>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void log([{ k: 'boundary.exception', day: date, minutes, reason }], () => setException(false))} data-testid="exception-add">
              Dodaj wyjątek
            </button>
            <button type="button" className="btn" onClick={() => setException(false)}>
              Anuluj
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
