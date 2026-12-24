/**
 * The rows of the morning plan's list „do decyzji” (D1108, D1110): the matter on the left, its answers on the right as chips – the chosen one lit (on the phone the
 * chips stand under the matter). A click only chooses; „Zatwierdź” writes. What needs more than a chip unfolds under its row in place: the questions of the
 * check-in, the time of „pracowałem do …”, the table of „Strona B” with its „Co poprawić” (D1129 – a list with buttons of its own), the fields of the goals.
 */
import type { ReactNode } from 'react'
import type { UnclosedDay } from '@shared/api'
import { ANNOYED_Q, CHECKIN_QUESTIONS, checkinPools } from '@shared/engine/checkin'
import { checkinStates } from '@shared/engine/energy'
import { answerOf, checkinAnswersFor, NO_ANSWER, type MorningChoice, type MorningPicks, type MorningRow } from '@shared/engine/morningList'
import { POOLS, type Pool } from '@shared/model/categories'
import type { Answer } from '@shared/model/events'
import { useCompact } from '../../components/compact'
import { Term } from '../../components/Term'
import { cx, Segmented } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { chooseMorning, morningOf, openDay, setCheckinAnswers, setMorningPicks, useUi } from '../../store/ui'
import { CHOICE_EFFECTS } from '../ritual/choiceEffects'
import { DayTime, instantOf, typedOf, type Typed } from '../ritual/dayTime'
import { effectWords } from '../ritual/RitualPanel'
import { checkinAnswersOf } from './checkinLogic'
import { skipCheckinDay } from './dayActions'
import { GoalsStep } from './GoalsStep'
import { SideBStep } from './SideBStep'
import type { MorningList } from './useMorningList'
import { morningDayOf } from './useMorningList'
import { WeekFixes } from './WeekFixes'

const POOL_NAMES: Record<Pool, string> = { head: 'głowa', emotions: 'emocje', senses: 'bodźce', body: 'ciało' }

/** The test ids of a row and of its answers. */
function idsOf(row: MorningRow): { row: string; choice: (id: string) => string } {
  const ref = row.ref ?? ''
  switch (row.kind) {
    case 'checkin':
      return { row: 'checkin', choice: (id) => (id === 'ask' ? 'checkin-unfold' : `checkin-${id}`) }
    case 'day':
      return { row: `unclosed-${ref}`, choice: (id) => `unclosed-${id === 'asWritten' ? 'aswritten' : id}-${ref}` }
    case 'worse':
      return { row: 'worse-day-proposal', choice: (id) => (id === 'yes' ? 'worse-day-accept' : 'worse-day-dismiss') }
    case 'behind':
      return { row: `ask-behind-${ref}`, choice: (id) => `ask-behind-${id}` }
    case 'session':
      return { row: `ask-session-${ref}`, choice: (id) => `ask-session-${ref}-${id}` }
    case 'holiday':
      return { row: 'ask-holiday', choice: (id) => `ask-holiday-${id}` }
    case 'series':
      return { row: 'ask-series', choice: (id) => `ask-series-${id}` }
    case 'lighter':
      return { row: 'ask-lighter', choice: (id) => `ask-lighter-${id}` }
    case 'deadline':
      return { row: 'deadline-item', choice: (id) => `deadline-${id}` }
    case 'order':
      return { row: 'energy-order', choice: (id) => `energy-order-${id}` }
    case 'sideB':
      return { row: 'side-b', choice: (id) => `side-b-${id}` }
    case 'goals':
      return { row: 'goals-row', choice: (id) => `goals-${id}` }
  }
}

/** One answer as a chip: the chosen one lit (`aria-pressed`). */
export function Choice({ on, choice, onPick, disabled, testId }: { on: boolean; choice: Pick<MorningChoice, 'label' | 'title' | 'opens'>; onPick: () => void; disabled: boolean; testId: string }) {
  return (
    <button type="button" className="btn" aria-pressed={on} aria-expanded={choice.opens ? on : undefined} title={choice.title} disabled={disabled} onClick={onPick} data-testid={testId}>
      {choice.label}
    </button>
  )
}

/** A matter and its answers in one line; the phone – the answers under it, or (`beside` – a row of one button) beside it while both fit. */
export function RowLine({ label, note, children, group, labelId, beside = false }: { label: ReactNode; note?: ReactNode; children: ReactNode; group: string; labelId?: string; beside?: boolean }) {
  const compact = useCompact()
  return (
    <div className={cx('flex', !compact ? 'items-center justify-between gap-x-4' : beside ? 'flex-wrap items-center justify-between gap-x-2 gap-y-1.5' : 'flex-col items-start gap-1.5')}>
      <span className={cx('min-w-0 text-[13px] [overflow-wrap:anywhere]', !(compact && beside) && 'flex-1')} data-testid={labelId}>
        {label}
        {note != null && <span className="text-[12px] text-muted"> {note}</span>}
      </span>
      <span role="group" aria-label={group} className={cx('flex flex-wrap items-center', compact ? 'gap-x-2 gap-y-3.5' : 'max-w-[62%] shrink-0 justify-end gap-1.5')}>
        {children}
      </span>
    </div>
  )
}

/** The eight questions under „pytania ▸”: yours over the ones beforehand (D571); „Pomiń” leaves the check-in out for the day at once. */
function CheckinQuestions({ date, list, disabled }: { date: string; list: MorningList; disabled: boolean }) {
  const own = list.picks.answers ?? checkinAnswersOf(null, date)
  const answers = checkinAnswersFor('ask', list.hint != null, own)
  const result = checkinStates(checkinPools(answers))
  const [busy, run] = useBusy()
  const compact = useCompact()
  const set = (i: number, v: Answer) => setCheckinAnswers(date, own.map((a, j) => (j === i ? v : a)))
  const resultLine = (
    <span className="min-w-0 text-[12px] text-muted phone:flex-[1_1_9rem] phone:leading-[1.25]" data-testid="checkin-result">
      Wynik: {POOLS.map((p) => `${POOL_NAMES[p]} ${result[p]}`).join(' · ')}
    </span>
  )
  return (
    <div className="flex flex-col gap-2 phone:gap-1" data-testid="checkin-questions">
      {/* D991: the phone – the questions with „Pomiń” on one screen over „Zatwierdź”: without this sentence, the result beside „Pomiń”. */}
      {!compact && <span className="text-[12.5px] text-muted">Pytania o objawy – z nich aplikacja wylicza energię na dziś (nie oceniasz jej liczbą).</span>}
      {CHECKIN_QUESTIONS.map((q, i) => (
        // D991 (phone): one question = one row – the name on the left (it takes what is left, wraps), the three answers side by side on the right (`flex-nowrap`);
        // on a narrow screen or a larger text the answers go under the name, never one under another.
        <div key={q.text} className="flex items-center gap-3 phone:flex-wrap phone:gap-x-2 phone:gap-y-1 phone:[&>[role=radiogroup]]:shrink-0 phone:[&>[role=radiogroup]]:flex-nowrap" data-checkin-row>
          <span className="w-[300px] phone:min-w-0 phone:flex-[1_1_9rem] phone:text-[13.5px] phone:leading-[1.2]" data-testid={`checkin-name-${i}`}>
            {q.text}
          </span>
          <Segmented
            value={answers[i]!}
            options={[
              { value: 0 as Answer, label: 'nie', disabled },
              { value: 1 as Answer, label: 'trochę', disabled },
              { value: 2 as Answer, label: 'tak', disabled }
            ]}
            onChange={(v) => set(i, v)}
            aria-label={q.text}
            data-testid={`checkin-${i}`}
          />
        </div>
      ))}
      {!compact && resultLine}
      <div className="flex flex-wrap items-center gap-2">
        {compact && resultLine}
        {/* „Drażnią mnie pytania” – tak: the proposal of „mniej pytań” is here, in the check-in itself (spec „Cisza”). */}
        {answers[ANNOYED_Q] === 2 && (
          <button type="button" className="btn" aria-pressed={list.picks.fewer === true} disabled={disabled} onClick={() => setMorningPicks(date, { fewer: list.picks.fewer !== true })} data-testid="checkin-fewer">
            włącz „mniej pytań”
          </button>
        )}
        {/* One accepted by itself (D1111) stands as it is – there is nothing to skip. */}
        {!list.accepted && (
          <button type="button" className="btn" disabled={disabled || busy} onClick={() => void run(() => skipCheckinDay(date))} title="Dziś bez check-inu – energia nieznana" data-testid="checkin-skip">
            Pomiń pytania dziś
          </button>
        )}
      </div>
    </div>
  )
}

/** The time of „pracowałem do …” / „projekt do …”: a wrong text is refused and nothing goes with it; a doubled hour is chosen (A6-14, A8-09); Esc – the field closed, without the answer. */
function DayUntil({ today, date, from, label, picks, onClose }: { today: string; date: string; from: number; label: string; picks: MorningPicks; onClose: () => void }) {
  const now = picks.until?.[date]
  const typed = (x: Typed) => {
    const at = 'refused' in x ? x : instantOf(date, x)
    setMorningPicks(today, { until: { ...picks.until, [date]: 'refused' in at ? at : at.ok ? at.at : { refused: at.message } } })
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" data-testid={`unclosed-until-${date}`}>
      <span className="text-[12.5px] text-muted">{label}</span>
      <DayTime date={date} value={typedOf(date, typeof now === 'number' ? now : from)} onTyped={typed} onEscape={onClose} label={label} testId={`unclosed-time-${date}`} />
    </span>
  )
}

/**
 * What „jak zapisano” of the day changes, before the click (D318); the sentence of each choice – its tooltip and the word „co się zmieni”. A day whose end of
 * work is clear and that changes nothing says nothing (D1110 – its row has the end of work).
 */
function DayEffect({ day }: { day: UnclosedDay }) {
  const effect = effectWords(day.ritual.asWritten)
  if (!effect || (day.ritual.end?.clear === true && day.presence && !day.ritual.asWritten.changes.length)) return null
  return (
    <span className="text-[12px] text-muted">
      „Jak zapisano” – <Term id="effect">co się zmieni</Term>: {effect}
    </span>
  )
}

/** The rows, each under the other; `disabled` – „Zatwierdź” is writing them. */
export function MorningRows({ date, list, disabled }: { date: string; list: MorningList; disabled: boolean }) {
  return (
    <div className="flex flex-col divide-y divide-line" data-testid="morning-rows">
      {list.rows.map((row) => (
        <Row key={row.id} date={date} row={row} list={list} disabled={disabled} />
      ))}
    </div>
  )
}

function Row({ date, row, list, disabled }: { date: string; row: MorningRow; list: MorningList; disabled: boolean }) {
  const { picks } = list
  const now = answerOf(row, picks)
  const ids = idsOf(row)
  const day = row.kind === 'day' ? list.unclosed.open.find((d) => d.date === row.ref) : undefined
  // A day not closed: its chosen answer clicked again – none (the day stays open); „Zmień” of an accepted check-in, „Cała tabela ▸”
  // over the fixes of „Strona B” (D1129) – folded again, nothing changes.
  // Back as the day's row had it (D1109, T6542): no answer of yours any more – the bar's „Zatwierdź” would wait for it.
  const choose = (id: string) => chooseMorning(date, row.id, row.kind === 'day' && id === (row.preset ?? NO_ANSWER) ? null : id)
  const pick = (id: string) => (now === id && row.kind === 'sideB' && row.preset == null ? chooseMorning(date, row.id, null) : choose(now === id && (row.kind === 'day' || row.info) ? NO_ANSWER : id))
  const title = (c: MorningChoice) => (day && c.id in CHOICE_EFFECTS ? CHOICE_EFFECTS[c.id as keyof typeof CHOICE_EFFECTS] : c.title)
  const chip = (c: MorningChoice) => <Choice key={c.id} choice={{ ...c, title: title(c) }} on={now === c.id} disabled={disabled} onPick={() => pick(c.id)} testId={ids.choice(c.id)} />
  const cut = day ? row.choices.findIndex((c) => c.id === 'free') : row.choices.length
  return (
    <div className="flex flex-col gap-1.5 py-2 first:pt-0" data-morning-row={row.id} data-answer={now ?? ''} data-testid={ids.row} data-case={row.kind === 'deadline' ? (row.ref ?? undefined) : undefined}>
      <RowLine label={row.label} note={row.note} group={row.label} beside={row.choices.length === 1 && row.kind === 'sideB'} labelId={row.kind === 'order' ? 'energy-order-label' : row.kind === 'worse' ? 'worse-day-proposal-text' : undefined}>
        {row.choices.slice(0, cut).map(chip)}
        {/* „popraw” goes to that day's ritual (its own „Zamknij dzień”) – no answer of this list. */}
        {day && (
          <button type="button" className="btn" title={CHOICE_EFFECTS.fix} disabled={disabled} onClick={() => openDay(day.date)} data-testid={`unclosed-fix-${day.date}`}>
            popraw
          </button>
        )}
        {row.choices.slice(cut).map(chip)}
      </RowLine>
      {row.kind === 'checkin' && now === 'ask' && <CheckinQuestions date={date} list={list} disabled={disabled} />}
      {day && (now === 'workedUntil' || now === 'projectUntil') && <DayUntil today={date} date={day.date} from={morningDayOf(day).explain!.from} label={now === 'workedUntil' ? 'Pracowałem do' : 'Projekt do'} picks={picks} onClose={() => choose(row.preset ?? NO_ANSWER)} />}
      {day && <DayEffect day={day} />}
      {row.kind === 'order' && list.variant?.details?.length ? (
        <ul className="flex flex-col gap-0.5 text-[12px] text-muted" data-testid="energy-order-details">
          {list.variant.details.map((d, i) => (
            <li key={`${i}:${d}`}>{d}</li>
          ))}
        </ul>
      ) : null}
      {row.kind === 'sideB' && list.fixes.length > 0 && <WeekFixes date={date} list={list} disabled={disabled} />}
      {row.kind === 'sideB' && now === 'show' && <SideBStep date={date} />}
      {row.kind === 'goals' && now === 'set' && <GoalsFields date={date} month={row.ref!} />}
    </div>
  )
}

/** The fields of the goals: the numbers you changed over the month before's. */
function GoalsFields({ date, month }: { date: string; month: string }) {
  const own = morningOf(useUi((u) => u.morning), date).picks.goals ?? {}
  return <GoalsStep month={month} own={own} onChange={(goals) => setMorningPicks(date, { goals })} />
}
