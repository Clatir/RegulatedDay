/**
 * The morning plan (spec „Plan poranny”, D1108): one card with one list „do decyzji” – the check-in, the days not closed (D1110), the questions of today's plan
 * and of the days ahead, the due sprawy, „Strona B” on Monday, the goals of the month – a row each with its answer „bez zmian” chosen; one „Zatwierdź” writes
 * them all with the boundary's approval (`approveMorning`) and says beforehand what, one „Cofnij” takes it back. Nothing that changes the plan goes in without
 * your click. Under the rows – what only informs (the blocks from yesterday, the shift of the sessions, the review of the calibration) and the tools of the plan
 * (the sprawy to put in, the boundary with its exception). The day's warnings are not here: the side panel and the block's panel have them (D563 P10). „Gorszy
 * dzień” (D587) – its button in the header always. Nothing is blocked: a row left alone stays, the day goes on without the card.
 */
import { useEffect, useRef, useState } from 'react'
import { featureOn } from '@shared/model/features'
import { dueBadge } from '@shared/engine/caseDates'
import { morningMinutes } from '@shared/engine/cases'
import { dayPlan } from '@shared/engine/createDay'
import { atOf } from '@shared/engine/grid'
import { fromYesterday } from '@shared/engine/morning'
import { dayRow, decisions, morningHeadText } from '@shared/engine/morningList'
import { freeStart } from '@shared/engine/planEdit'
import { countLabel, durationLabel, logicalClock, plDate } from '@shared/format'
import { logicalMinuteOf } from '@shared/time/day'
import { useCompact } from '../../components/compact'
import { Segmented, cx } from '../../components/ui'
import { morningAllDayLine } from './morningAllDay'
import { CalibrationCard } from '../calibration/CalibrationEntry'
import { WorseDayHead } from './WorseDay'
import { logEvents, useData } from '../../store/data'
import { type DayModel } from '../../store/day'
import { useDense } from '../../store/density'
import { useBusy, useHeldBusy } from '../../lib/busy'
import { planMorning, type MorningResult } from '../../store/cases'
import { caseTitle, isMorningChosen, morningPriorityLine } from '../cases/casesLogic'
import { rememberCasesView, rememberMatrixFilter } from '../cases/casesView'
import { queueRowText } from '../cases/casesUi'
import { DueMark } from '../cases/DueMark'
import { GapFillButton } from '../cases/GapFillButton'
import { gapCases } from '../cases/gapFill'
import { clearCheckin, navigate, openDay, setMorningQueue, skipUnclosed, toast, chooseMorning, useUi } from '../../store/ui'
import { blockName, type Names } from '../plan/blockView'
import { dayTitle } from '../ritual/dayTitle'
import { approveEvents, approveMorning, approveShown } from './morningApprove'
import { Choice, MorningRows, RowLine } from './MorningRows'
import { useMorningList, type MorningList } from './useMorningList'

/**
 * What the screen says after the ticked sprawy went into the plan (`planMorning`, D384): nothing made (every chosen sprawa was planned or done meanwhile)
 * – the choice stays and the note says why; some left out – the choice is cleared as before and the note names them.
 */
export function morningOutcome(r: Pick<MorningResult, 'saved' | 'made' | 'skipped'>, name: (id: string) => string): { clear: boolean; note: string | null } {
  if (!r.saved) return { clear: false, note: null }
  if (r.made === 0) return { clear: false, note: 'Nic nie dodano – wybrane sprawy są już zaplanowane albo zrobione.' }
  return { clear: true, note: r.skipped.length ? `Pominięto: ${r.skipped.map(name).join(', ')} – są już zaplanowane albo zrobione.` : null }
}

const EXCEPTION_REASONS = ['NFP', 'CPI', 'FOMC', 'inne dane']

/** The busy state of the card's writes: one for „Zatwierdź”, „Gorszy dzień”, „Cofnij zatwierdzenie” and the exception (a second click in the time of a save does nothing). */
type Busy = ReturnType<typeof useBusy>

export function MorningPlan({ model, names, anchor }: { model: DayModel; names: Names; anchor?: React.Ref<HTMLElement> }) {
  // The fold and the opening by itself are of one day – another day starts them anew (a fold of yesterday is no fold of today; D888, T4621).
  return <MorningCard key={model.date} model={model} names={names} anchor={anchor} />
}

/** The rows that open the phone's card by themselves (D888): a question of you and of the days – „Strona B”, the goals and the due sprawy wait folded. */
const PHONE_ASKS = new Set(['checkin', 'day', 'behind', 'session', 'holiday', 'series'])

function MorningCard({ model, names, anchor }: { model: DayModel; names: Names; anchor?: React.Ref<HTMLElement> }) {
  const date = model.date
  const compact = useCompact()
  const dense = useDense()
  const list = useMorningList(model, names)
  const [writing, write] = useHeldBusy([model.data, list.unclosed.open], date)
  const [other, run] = useBusy()
  const busy = writing || other
  const approvedByYou = list.approvedByYou
  // The check-in is there (the bar's, another device's): what was ticked for it here is done with – its row comes clean if it ever comes back (T2526).
  // Not one accepted by itself (D1111): the answers you are giving stay, yours take its place.
  const checkinAt = model.energy.checkinAt == null || model.energy.accepted ? null : atOf(model.state.grid, model.energy.checkinAt)
  useEffect(() => {
    if (checkinAt != null) clearCheckin(date, checkinAt)
  }, [checkinAt, date])
  // Open by itself: a computer – until the plan is approved (a plan the first work block approved with nothing to decide folds, D8); the phone – while a question
  // waits (D888), a plan you approved never (T4623). A click of yours wins, until „Zatwierdź”.
  const asked = decisions(list.rows)
  const phoneAsks = asked.filter((r) => PHONE_ASKS.has(r.kind))
  const asks = phoneAsks.some((r) => r.kind === 'checkin' || !approvedByYou)
  const auto = compact ? asks : !approvedByYou && (model.state.boundary.approved == null || asked.length > 0)
  const [own, setOwn] = useState<boolean | null>(null)
  const open = own ?? auto
  // D1069: the bar's „pytania ▸” – the card open with the check-in's questions unfolded; the screen brings it into view and clears `focus` after this (a
  // child's effect runs first).
  const focus = useUi((u) => u.focus)
  useEffect(() => {
    if (focus !== 'checkin') return
    setOwn(true)
    chooseMorning(date, 'checkin', 'ask')
  }, [focus, date])
  // Today's all-day events: one information line under the header – no question (D405).
  const allDayLine = morningAllDayLine(useData((d) => d.allDay), date)
  // What the last ticked sprawy left out or did not do (`morningOutcome`); gone with the next change of the choice.
  const [note, setNote] = useState<string | null>(null)
  const queueDone = (r: MorningResult) => {
    const all = [...list.queue.offered.requests, ...list.queue.offered.tasks]
    const out = morningOutcome(r, (id) => {
      const x = all.find((o) => o.record.id === id)
      return x ? caseTitle(x.record, names.rd) : 'sprawa'
    })
    if (out.clear) setMorningQueue(date, null)
    setNote(out.note)
  }
  // The latest list at the click: a time typed is committed by leaving its field – right before the click.
  const latest = useRef(list)
  latest.current = list
  const sent = useRef<MorningList | null>(null)
  const approve = () =>
    void write(async () => {
      const now = latest.current
      sent.current = now
      const whole = await approveMorning(model, names, now.write, now.queueGo(queueDone))
      if (whole) setOwn(null)
      return whole
    })
  // While it writes, and until the day is read again: the list as you clicked it – its answers are written, never „bez zmian” for a moment.
  const shownList = writing ? (sent.current ?? list) : list
  const shown = approveShown(model, list.write) || list.queue.chosen.requests.length + list.queue.chosen.tasks.length > 0
  // Folded, „Zatwierdź” stands in the header with its words under it. The phone's folded card is one row of 36 px (D978) – no room for the words: while a question
  // of you or of the days waits, „Zatwierdź” is only in the list, beside them – never a check-in written without a word (D1108).
  const headApprove = !open && shown && !(compact && phoneAsks.length > 0)
  const button = (wide: boolean) => (
    <button type="button" className={cx('btn btn-accent', wide && 'w-full justify-center phone:h-[44px]')} disabled={busy} title={!open && list.write.words.length > 0 ? `Zapisze: ${list.write.words.join(', ')}` : undefined} onClick={approve} data-testid="morning-approve">
      Zatwierdź
    </button>
  )
  return (
    // D978 („Gęsta”): the folded card is 36 px, so the reach of its 30 px button (7 px out to 44 pt) pokes out of it – 2 px over it and 4 under keep it clear of the buttons beside (T4942).
    <section ref={anchor} className={cx('rounded-lg border border-line bg-panel', dense && 'mt-0.5 mb-1')} data-testid="morning-plan" data-prompt-card={approvedByYou ? undefined : 'true'}>
      <MorningHeader model={model} rows={asked.length} accepted={list.accepted} open={open} onToggle={() => setOwn(!open)} busy={[busy, run]} approve={headApprove ? button(false) : null} />
      {allDayLine && (
        <div className="px-4 pb-2.5 text-[12.5px] text-muted" data-testid="morning-allday">
          {allDayLine}
        </div>
      )}
      {/* Folded – the words of the header's „Zatwierdź” under it (open, they stand by the list's own „Zatwierdź”). */}
      {headApprove && !compact && <WriteLine list={shownList} className="px-4 pb-2.5" />}
      {open && (
        <div className="flex flex-col gap-3 border-t border-line px-4 py-3 text-[12.5px]" data-testid="morning-steps">
          <UnclosedNotes list={shownList} today={date} disabled={busy} />
          {shownList.rows.length > 0 && <MorningRows date={date} list={shownList} disabled={busy} />}
          <Notes model={model} names={names} list={list} />
          <Queue model={model} names={names} list={shownList} busy={[busy, run]} note={note} setNote={setNote} done={queueDone} />
          <Boundary model={model} busy={[busy, run]} preview={shownList.boundary} />
          <WriteLine list={shownList} onSkipDays={busy ? undefined : () => skipUnclosed(date)} />
          {shown && (
            // The phone: „Zatwierdź” alone stays at the bottom of the screen while the list is longer than it (the mock-up of D1108) – its words stand in the list,
            // so that at 320 px and at a text of 130 % the rows keep the screen.
            <div className={cx('flex items-center gap-3', compact && 'sticky -bottom-px -mx-4 -mb-3 rounded-b-lg border-t border-line bg-panel px-4 pt-2 pb-2.25')} data-testid="morning-foot">
              {button(compact)}
              {asked.length > 0 && !compact && <span className="text-[12px] text-muted">reszta bez zmian</span>}
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * What „Zatwierdź” writes, said before it (D1108): „Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica 17:45”; the rows without an answer stay –
 * `onSkipDays`: the days among them can be put off to tomorrow („Pomiń dni”, D318).
 */
export function WriteLine({ list, className, onSkipDays }: { list: Pick<MorningList, 'write' | 'unclosed'>; className?: string; onSkipDays?: () => void }) {
  const { words, waits } = list.write
  if (!words.length && !waits.length) return null
  const daysWait = waits.some((w) => list.unclosed.open.some((d) => dayRow(d.date) === w.row))
  return (
    <div className={cx('flex flex-col gap-0.5 text-[12px] text-muted', className)}>
      {words.length > 0 && <span data-testid="morning-words">Zapisze: {words.join(', ')}</span>}
      {waits.length > 0 && (
        <span className="flex flex-wrap items-center gap-x-2">
          <span className="min-w-0" data-testid="morning-waits">
            Bez odpowiedzi zostaje: {waits.map((w) => (w.why ? `${w.label} (${w.why})` : w.label)).join(' · ')}
          </span>
          {daysWait && onSkipDays && (
            <button type="button" className="btn btn-ghost" title="Ukrywa niezamknięte dni do jutra" onClick={onSkipDays} data-testid="unclosed-skip">
              Pomiń dni
            </button>
          )}
        </span>
      )}
    </div>
  )
}

/**
 * The card's header (D8, D1108): its name and state („do decyzji 5”; the phone – the number alone), the fold on the left, „Gorszy dzień” on the right; folded –
 * `approve` („Zatwierdź”) beside it. The fold and „Zatwierdź” are buttons of their own (a button in a button is none).
 */
export function MorningHeader({ model, rows, accepted = false, open, onToggle, busy, approve }: { model: DayModel; rows: number; accepted?: boolean; open: boolean; onToggle: () => void; busy: Busy; approve: React.ReactNode }) {
  const compact = useCompact()
  const dense = useDense()
  const s = model.state
  const approved = s.boundary.approved == null ? null : s.boundary.auto ? 'auto' : 'you'
  const words = morningHeadText({ rows, approved, toApprove: approveEvents(model) != null, accepted })
  return (
    // The phone (T4814): the header wraps – „Gorszy dzień” and „Zatwierdź” go under the name when they do not fit beside it (at 130 % the name's
    // words were squeezed and broke mid-word: `overflow-wrap: anywhere` of the phone's page); its words never break.
    // D978: on „Gęsta” the folded card is 36 px (the 30 px button of „Gorszy dzień” between 2 px and the card's border), not 52.
    <div className={cx('flex items-center gap-2 px-4', dense ? 'py-0.5' : 'py-2.5', compact && 'flex-wrap justify-end')} data-testid="morning-plan-head">
      <button type="button" className={cx('flex min-w-0 items-center gap-2 text-left', compact ? 'flex-auto [overflow-wrap:normal]' : 'flex-1')} onClick={onToggle} aria-expanded={open} data-testid="morning-toggle">
        <span className="text-[13px] font-medium">Plan poranny</span>
        <span className="text-[12px] text-muted" data-testid="morning-state" aria-label={words}>
          {compact ? words.replace(/do decyzji (?=\d)/, '· ').replace('· ·', '·') : words}
        </span>
        <span className="flex-1" />
        <span className="text-muted">{open ? '▴' : compact ? '▸' : '▾'}</span>
      </button>
      {/* „Gorszy dzień” (D587): always, while the card stands; accepted – its mark with „Cofnij”. */}
      <WorseDayHead model={model} busy={busy} />
      {approve}
    </div>
  )
}

/** What the days not closed say beside their rows (D318): a list that could not be read, „jak zapisano” for all of them, a day closed with something after its close. */
function UnclosedNotes({ list, today, disabled }: { list: MorningList; today: string; disabled: boolean }) {
  const { open, later, failed, retry } = list.unclosed
  const asked = list.rows.filter((r) => r.kind === 'day' && list.write.waits.some((w) => w.row === r.id))
  return (
    <>
      {failed && open.length + later.length === 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded border border-rose/40 bg-rose-soft px-3 py-2" data-testid="unclosed-failed">
          <span className="flex-1">Nie da się teraz sprawdzić niezamkniętych dni – spróbuj ponownie za chwilę.</span>
          <button type="button" className="btn" onClick={retry}>
            Spróbuj ponownie
          </button>
        </div>
      )}
      {failed && open.length + later.length > 0 && (
        <p className="text-[12px] text-rose" data-testid="unclosed-stale">
          Nie da się teraz odświeżyć niezamkniętych dni – widać stan sprzed chwili (dzień mógł zostać zamknięty na innym komputerze).
        </p>
      )}
      {later.map((d) => (
        <div key={d.date} className="flex flex-wrap items-center gap-1.5" data-testid={`closed-later-${d.date}`}>
          <span className="min-w-0 flex-1 text-muted">
            {dayTitle(d.date)}: po zamknięciu {countLabel(d.ritual.rows.filter((r) => r.afterClose).length, 'wiersz czeka', 'wiersze czekają', 'wierszy czeka')} – zostaną jak zapisano
          </span>
          <button type="button" className="btn" onClick={() => openDay(d.date)}>
            popraw
          </button>
        </div>
      ))}
      {/* D1074: chooses „jak zapisano” on every row of a day without an answer – „Zatwierdź” writes them. */}
      {asked.length >= 2 && (
        <div className="flex flex-wrap items-center gap-2" data-testid="unclosed-tools">
          <span className="min-w-0 flex-1 text-[12px] text-muted">{countLabel(asked.length, 'dzień', 'dni', 'dni')} bez zaznaczonej odpowiedzi</span>
          <button type="button" className="btn" disabled={disabled} onClick={() => asked.forEach((r) => chooseMorning(today, r.id, 'asWritten'))} data-testid="unclosed-all-aswritten">
            Wszystkie jak zapisano ({asked.length})
          </button>
        </div>
      )}
    </>
  )
}

/** What the morning only says: the review of the calibration, the blocks from yesterday, the shift of the sessions, the important sprawy without a place (D450). */
function Notes({ model, names, list }: { model: DayModel; names: Names; list: MorningList }) {
  const { cases } = list.queue
  const yesterday = fromYesterday(model.ctx.plan, model.date)
  const matrixOn = featureOn(names.rd, 'matrix')
  const priorityLine = morningPriorityLine(cases.items, names.rd.general.modules.requests, model.ctx.plan, cases.today)
  const { shift } = list
  return (
    <>
      <CalibrationCard model={model} />
      {yesterday.length > 0 && (
        <Card>
          Z wczoraj: {yesterday.map((b) => blockName(b, names)).join(', ')} (+{durationLabel(yesterday.reduce((m, b) => m + b.durationMin, 0))})
        </Card>
      )}
      {shift && (
        <Card data-testid="shift-notice">
          Od {plDate(shift.from)} sesje zaczynają się godzinę wcześniej ({shift.starts.map((x) => `${x.name} ${x.at}`).join(', ')}); pobudka w dni z sesjami też o godzinę wcześniej.
          {shift.collisions.length > 0 && ` Kolizje: ${shift.collisions.map((c) => c.text).join('; ')}.`}
        </Card>
      )}
      {priorityLine && (
        <Card data-testid="priority-line">
          <span className="flex-1" data-testid="priority-line-text">
            {priorityLine}
          </span>
          {/* The matrix puts them all under „Ważne i pilne”, whichever list they stand on – the page opens on it (put away, D1130: on the lists). */}
          <button type="button" className="btn" onClick={() => (matrixOn && (rememberCasesView('matrix'), rememberMatrixFilter('all')), navigate('requests'))} data-testid="priority-line-open">
            Pokaż w „Sprawach”
          </button>
        </Card>
      )}
    </>
  )
}

/**
 * „Sprawy do planu” (D384, D408, D1108): the requests of the queue and the tasks of „Dziś” without a block. Closed – nothing of it goes in; „wybierz ▸” unfolds the
 * list (the tasks ticked, the requests not) and what is ticked goes in with „Zatwierdź” – or at once by „Dodaj do planu”.
 */
function Queue({ model, names, list, busy: [busy, run], note, setNote, done }: { model: DayModel; names: Names; list: MorningList; busy: Busy; note: string | null; setNote: (n: string | null) => void; done: (r: MorningResult) => void }) {
  const date = model.date
  const { cases, offered, toggled, chosen } = list.queue
  const all = [...offered.requests, ...offered.tasks]
  const gapItems = gapCases(cases.items, names.rd.general.modules.requests)
  if (!all.length && !gapItems.length) return note ? <QueueNote note={note} /> : null
  // In its turn (`planMorning`): only what is still not planned and not done (a second click adds nothing); the requests
  // as one block, then each task, one after another from the first free place of the day.
  const addChosen = () =>
    run(async () => {
      const reqs = offered.requests.filter((x) => chosen.requests.includes(x.record.id))
      const tasks = offered.tasks.filter((x) => chosen.tasks.includes(x.record.id))
      const start = freeStart(model.state, model.state.now, morningMinutes(reqs.map((x) => x.record), tasks.map((x) => x.record)))
      // T3149: the day's whole plan (its snapshot with the file) for the start a begun block „po:” an old block taken out keeps.
      done(await planMorning(date, model.data.dayFile, chosen, start, (d, file) => (d === date ? dayPlan(model.ctx.snapshot, file) : undefined)))
    })
  const open = toggled != null
  return (
    <div className="flex flex-col gap-1.5 rounded border border-line px-3 py-2" data-testid="queue-pick">
      <RowLine label={`Sprawy do planu: ${all.length || gapItems.length}`} group="Sprawy do planu">
        <Choice choice={{ label: 'nie teraz' }} on={!open} disabled={busy} onPick={() => (setNote(null), setMorningQueue(date, null))} testId="queue-later" />
        <Choice choice={{ label: 'wybierz ▸', opens: true }} on={open} disabled={busy} onPick={() => (setNote(null), setMorningQueue(date, toggled ?? []))} testId="queue-open" />
      </RowLine>
      {open && (
        <>
          {all.length > 0 && (
            <span className="text-muted">
              {offered.requests.length > 0 && offered.tasks.length > 0
                ? 'Prośby z kolejki i zadania z „Dziś” – wybrane prośby będą jednym blokiem, każde zadanie swoim:'
                : offered.requests.length > 0
                  ? 'Prośby z kolejki – wybrane razem będą jednym blokiem:'
                  : 'Zadania z „Dziś” – każde wybrane będzie swoim blokiem:'}
            </span>
          )}
          {all.map((x) => {
            const badge = dueBadge(x.record, cases.today)
            const id = x.record.id
            return (
              <label key={id} className="flex items-center gap-2" data-testid="queue-item" data-case={id}>
                <input
                  type="checkbox"
                  checked={isMorningChosen(x.record.kind, id, toggled)}
                  disabled={busy}
                  onChange={() => (setNote(null), setMorningQueue(date, toggled.includes(id) ? toggled.filter((y) => y !== id) : [...toggled, id]))}
                />
                <span>{queueRowText(x, names.rd)}</span>
                {badge && <DueMark badge={badge} />}
                <span className="num ml-auto text-muted">{durationLabel(x.estimateMin)}</span>
              </label>
            )
          })}
          <div className="flex flex-wrap items-center gap-2">
            {all.length > 0 && (
              <button type="button" className="btn" disabled={!(chosen.requests.length + chosen.tasks.length) || busy} onClick={() => void addChosen()} data-testid="queue-add">
                Dodaj do planu
              </button>
            )}
            {/* D624: every sprawa of „Dziś” without a block, in the list's order, into today's gaps – the choice above does not matter. */}
            <GapFillButton model={model} items={gapItems} busy={[busy, run]} />
          </div>
        </>
      )}
      {note && <QueueNote note={note} />}
    </div>
  )
}

function QueueNote({ note }: { note: string }) {
  return (
    <span className="text-[12px] text-rose" role="status" data-testid="queue-note">
      {note}
    </span>
  )
}

function Card({ children, ...rest }: { children: React.ReactNode; 'data-testid'?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border border-line px-3 py-2" data-testid={rest['data-testid']}>
      {children}
    </div>
  )
}

/**
 * The boundary „Zatwierdź” approves (approving it approves the plan) with its reasons, and its exception, up to +3 h with a reason (spec); approved by you –
 * „Cofnij zatwierdzenie”. `preview` – where it stands after the answers of the list (a session called off).
 */
export function Boundary({ model, busy: [busy, run], preview = null }: { model: DayModel; busy: Busy; preview?: string | null }) {
  const s = model.state
  const date = model.date
  const lm = (idx: number) => logicalClock(logicalMinuteOf(date, atOf(s.grid, idx)))
  const { approved, proposal } = s.boundary
  const [exception, setException] = useState(false)
  const [minutes, setMinutes] = useState(60)
  const [reason, setReason] = useState('NFP')
  const [thisMonth, setThisMonth] = useState<number | null>(null)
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
        <span>
          Propozycja granicy: <span className="num text-lamp">{lm(proposal)}</span> (koniec ostatniego bloku pracy + {s.settings.boundaryBufferMin} min, najpóźniej {lm(s.boundary.max)}
          {/* D587: on a worse day the proposal is earlier – the card says by how much it is now (none – no note). */}
          {s.boundary.worseMin ? <span data-testid="boundary-worse">; gorszy dzień – {durationLabel(s.boundary.worseMin)} wcześniej</span> : null}){preview && preview !== lm(proposal) ? <span data-testid="boundary-preview"> · po tych odpowiedziach {preview}</span> : null}
        </span>
      ) : (
        <span>Dzień bez pracy – granica jest dotrzymana, dopóki nie dodasz bloku pracy.</span>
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
