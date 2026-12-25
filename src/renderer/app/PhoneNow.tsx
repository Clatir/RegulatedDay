/**
 * The phone's sheet „Teraz” (D1127): a tap of the folded line of the bar opens it from the bottom – the block and its time, under them what is clicked most, at once and big
 * („Skończyłem”, „Dalej: <nazwa>”, „Pauza” / „Wznów”, „Zaparkuj”, „Przedłuż” +15 · +30 · +60, „Prośba teraz:” with the people, „Sygnał:” with „wypite”), and lower all the rest the full bar has.
 * Phone only; the computer's bar keeps its unfold. The buttons, their words and when they stand are the bar's own (`WidgetView`, `barRules`, the pieces of `widget/Bar.tsx`) – nothing is
 * listed here twice.
 *
 * A click that did something closes the sheet (its „… · Cofnij” stands in the row under the line); one that asks for more – a cost with „Potwierdź”, the estimate of „Pilne”, the field, a
 * pool, the variants, the steps of a routine – shows that step in place of the buttons and closes after it; a refusal stays with its reason. A click names the block it is shown for
 * (`act`'s argument), and for `ROW_GUARD_MS` after the buttons under the finger changed (the block ended, a line came) they take no tap: never the button of another block.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { WidgetAction, WidgetActResult } from '@shared/api'
import { ASSESS_GROUP_TEXT, barLines, END_WORK_TODAY_TEXT, EXTEND_CAPTION, EXTEND_LABEL, EXTEND_MIN, EXTEND_SHEET, extendLabel, FEWER_LABEL, finishedLabel, nextLabel, type BarLine, type WidgetView } from '@shared/widget'
import { QUICK_BUTTON_TEXT } from '@shared/quickName'
import { Sheet, SHEET_BACKDROP } from '../components/sheet'
import { cx } from '../components/ui'
import { Whole } from '../components/Whole'
import { BAR_ACT_FAILED_TEXT } from '../features/today/blockNow'
import { FRONT_TEXT } from '../features/plan/ParallelSheet'
import { countdown, useNow } from '../lib/clock'
import { onModal, useEscapeLayer } from '../lib/escape'
import { DIALOG_BACKDROP } from '../lib/outside'
import { guardClock, guardPointer, TOUCH_SPOT_PX, watchPresses, type Spot } from '../lib/pressGuard'
import { restoreFocus, useDialogFocus } from '../lib/useDialogFocus'
import { termHolds } from '../lib/viewTerms'
import { nowFieldSaved, openNowField, usePhoneChrome } from '../store/phoneChrome'
import { toast } from '../store/ui'
import { askedBy, barRules } from '../widget/barRules'
import { AssessPools, AutosList, BarButton, BarInSheet, BehindRow, blockProgress, CostUnfold, countdownColor, CutOffButton, Line, PendingCost, PhoneWords, pickRequest, QuickField, RequestPeople, REQUEST_QUEUE_TEXT, RequestWords, ROW_GUARD_MS, RoutineUnfold, SignalRow, StepLine, UrgentEstimate, useSeen, VariantsPanel, WokeNowButton, type SheetAct } from '../widget/Bar'
import { phoneKind, phoneRow } from '../widget/phoneLine'

/** What stands in place of the buttons until it is answered. */
type Step = { k: 'routine'; line: string } | { k: 'cost'; block: string } | { k: 'assess' } | { k: 'urgent'; person: { id: string; name: string } } | { k: 'quick' }

/** Clicks quick one after another, each an intent of its own (as in the bar): ±1 of a cost, ±15 min of an extension waiting for „Potwierdź”, the version of a routine. */
const STEPPING: ReadonlySet<WidgetAction> = new Set(['cost', 'extendStep', 'routineVersion'])
/** … and the clicks after which there is still something to do here: those, a tick of the block's step, „Anuluj” of a cost, the variants opened or put away. */
const staysOpen = (action: WidgetAction, arg: string | undefined): boolean => STEPPING.has(action) || action === 'step' || action === 'cancelPending' || (action === 'variants' && !arg?.startsWith('pick|'))

/** The step is still about something the view has – else the buttons come back. */
function stepStands(step: Step, view: WidgetView): boolean {
  if (step.k === 'quick') return true
  if (view.day == null || view.hidden) return false
  if (step.k === 'routine') return view.routines.some((r) => r.line === step.line)
  if (step.k === 'cost') return view.cost?.block === step.block
  return step.k === 'urgent' || (view.signals && !view.night && !view.noAssess)
}

export function PhoneNow({ view, receivedAt, steps, onClose }: { view: WidgetView; receivedAt: number; steps: string | null; onClose: () => void }) {
  const now = useNow()
  const box = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  // The line and the row under it stay on view over the sheet (D1127) – as they stood when it opened: a row that comes or goes later never moves the buttons under a finger.
  const [top] = useState(() => Math.ceil(document.querySelector('[data-testid="phone-header"]')?.getBoundingClientRect().bottom ?? 0))
  const [asked, setStep] = useState<Step | null>(steps ? { k: 'routine', line: steps } : null)
  const step = asked && stepStands(asked, view) ? asked : null
  useEffect(() => {
    if (asked && !step) setStep(null)
  }, [asked, step])
  const [failed, setFailed] = useState<string | null>(null)
  const [autosOpen, setAutosOpen] = useState<string | null>(null)
  const quickText = usePhoneChrome((s) => s.quickText)
  const asRequest = usePhoneChrome((s) => s.quickAsRequest)
  const quickInput = useRef<HTMLInputElement>(null)

  const pending = view.pending && termHolds(receivedAt, view.pending.left, performance.now()) ? view.pending : null
  const variants = view.hidden || view.day == null ? null : view.variants.open
  const screen = pending ? 'pending' : variants ? 'variants' : (step?.k ?? 'main')

  // --- what stands on the buttons now
  const row = phoneRow(view, pending)
  const { shown, extra } = barLines(view.lines, view.quiet)
  const lines = view.day == null ? [] : view.hidden ? view.lines.filter((l) => /^(clickUndo|quick):/.test(l.id)) : view.night ? shown : [...shown, ...extra]
  // „Dalej?”: its „Dalej” and „Przedłuż +15” are the big buttons themselves (one button for one thing, C5) – beside the question stand its other answers.
  const question = view.hidden ? null : view.question
  const answers = question?.actions.filter((a) => !(a.id === 'next' && view.buttons.next) && !(a.id === 'extend' && view.buttons.extend)) ?? []
  const rules = barRules(view, null, lines, askedBy(question ? { actions: answers } : null))
  const pausedLine = view.paused ? lines.find((l) => l.id === `paused:${view.paused!.block}`) : undefined
  // What the row under the line does not hold (the line and the row stay where they are, over the sheet). A line once here stays till it goes from the view, also when the row takes it
  // (the 10 s of a result over): what you are answering – „Skończył się o …” set to its hour – never goes from under the finger.
  const kept = useRef<ReadonlySet<string>>(new Set())
  const rest = lines.filter((l) => l !== pausedLine && (kept.current.has(l.id) || !row?.lines.some((r) => r.id === l.id)))
  const restIds = rest.map((l) => l.id).join('|')
  useLayoutEffect(() => {
    kept.current = new Set(restIds.split('|'))
  }, [restIds])
  useSeen(view, 'main', screen === 'main' ? lines : [], 0, screen === 'main' ? question : null)

  // --- the buttons under the finger changed: for a moment they take no tap (the field „Do Skrzynki” is about no block: nothing under it changes)
  const what = screen === 'quick' ? screen : [screen, view.day, view.hidden, view.block?.id ?? view.block?.name, view.buttons.nextName, view.buttons.start, view.paused?.block, view.requests.running?.id, question?.id, step?.k === 'cost' ? step.block : '', restIds, ...view.background.map((b) => b.id)].join('|')
  const was = useRef(what)
  const held = useRef(false)
  const [still, setStill] = useState(true)
  useLayoutEffect(() => {
    if (was.current === what) return
    was.current = what
    held.current = true
    setStill(false)
    // The button that had the focus is gone with its block: the focus stays in the sheet.
    if (document.activeElement === document.body) box.current?.focus({ preventScroll: true })
    const timer = setTimeout(() => {
      held.current = false
      setStill(true)
    }, ROW_GUARD_MS)
    return () => clearTimeout(timer)
  }, [what])

  // --- a click
  const writing = useRef(false)
  const [busy, setBusy] = useState(false)
  const variantsOpen = useRef(false)
  variantsOpen.current = variants != null
  /** … and asked for, not on view yet: a sheet closed meanwhile puts them away too. */
  const variantsAsked = useRef(false)
  if (variants) variantsAsked.current = false
  /** The block whose step was ticked last: its last step ends it (D474) – then the sheet is done too. */
  const ticked = useRef<string | null>(null)
  /**
   * The result standing in the row under the line – now, and before the last click here. Not the same one while a cost waits: that click did something already („Dalej” ended the block,
   * the next one costs), so „Anuluj” closes the sheet and leaves it on view; an older result says nothing about this cost.
   */
  const result = row?.kind === 'result' ? row.lines[0]!.id : null
  const resultNow = useRef(result)
  resultNow.current = result
  const resultBefore = useRef(result)
  const act = useCallback<SheetAct>(
    async (action, arg) => {
      // What goes with the title of the field comes in a call of its own right before it (`QuickField`) – not while a write runs: the title itself
      // is dropped then, and what was sent for it would wait for the next one (T6806).
      if (action === 'quickLike' || action === 'quickAsRequest') return writing.current ? false : (void window.rd.widgetAction(action, arg), true)
      const stepping = STEPPING.has(action)
      // „Enter” of the field is no tap of a finger: a title written is saved at any moment.
      if ((held.current && action !== 'quickAdd') || (!stepping && writing.current)) return false
      if (!stepping) {
        writing.current = true
        setBusy(true)
      }
      setFailed(null)
      if (action === 'step') ticked.current = (arg ?? '').split('|')[0] || null
      if (action === 'variants') variantsAsked.current = arg === 'open'
      const leave = action === 'cancelPending' && resultNow.current != null && resultNow.current !== resultBefore.current
      if (!stepping && action !== 'cancelPending') resultBefore.current = resultNow.current
      let r: WidgetActResult | null | void
      try {
        r = await window.rd.widgetAction(action, arg)
      } catch (e) {
        console.warn(`arkusz „Teraz”: ${action}`, e)
        r = { ok: false, why: null }
        // The sheet closed meanwhile: nobody else says it.
        if (!alive.current) toast(BAR_ACT_FAILED_TEXT, 'error')
      } finally {
        if (!stepping) writing.current = false
        if (alive.current && !stepping) setBusy(false)
      }
      if (r && !r.ok) {
        if (action === 'variants') variantsAsked.current = false
        if (alive.current) setFailed(r.why ?? BAR_ACT_FAILED_TEXT)
        return false
      }
      if (action === 'quickAdd') nowFieldSaved(arg ?? '')
      if (!alive.current) return true
      if (leave || (!r?.waits && !staysOpen(action, arg))) {
        if (action === 'variants') variantsOpen.current = false
        onClose()
      }
      return true
    },
    [onClose]
  )
  // The block ended by its last step: „Skończono: … · Cofnij” stands under the line.
  const front = view.block?.id ?? null
  useEffect(() => {
    if (ticked.current && ticked.current !== front) onClose()
  }, [front, onClose])

  // --- a sheet as the others
  const back = useCallback(() => {
    setFailed(null)
    if (variants) void act('variants', 'close')
    else setStep(null)
  }, [variants, act])
  useEscapeLayer(true, () => (screen === 'main' || screen === 'pending' ? onClose() : back()))
  useDialogFocus(box)
  useEffect(() => {
    alive.current = true
    const modal = onModal()
    return () => {
      alive.current = false
      modal.off()
      // The opener gone with its row („Kroki ▸”): the focus goes to the line.
      const line = document.querySelector<HTMLElement>('[data-now-line]')
      if (line && (!document.activeElement || document.activeElement === document.body)) restoreFocus(line)
    }
  }, [])
  // The variants belong to the engine (D313): they never stay open behind a closed sheet (one picked closed them itself).
  useEffect(() => () => void ((variantsOpen.current || variantsAsked.current) && window.rd.widgetAction('variants', 'close')), [])

  const openQuick = (request: boolean) => {
    openNowField(request)
    setStep({ k: 'quick' })
  }
  const routine = step?.k === 'routine' ? view.routines.find((r) => r.line === step.line) : undefined
  const body: ReactNode =
    screen === 'pending' ? (
      <PendingCost pending={pending!} mode="main" />
    ) : screen === 'variants' ? (
      <VariantsPanel open={variants!} mode="main" />
    ) : routine ? (
      <RoutineUnfold key={routine.line} routine={routine} mode="main" close={() => undefined} />
    ) : step?.k === 'cost' ? (
      <CostUnfold key={step.block} cost={view.cost!} mode="main" close={onClose} />
    ) : step?.k === 'assess' ? (
      <AssessPools mode="main" />
    ) : step?.k === 'urgent' ? (
      <UrgentEstimate person={step.person} mode="main" onStart={(m) => void act('request', `urgent|${step.person.id}|${m}`)} />
    ) : step?.k === 'quick' ? (
      <QuickField mode="main" close={() => setStep(null)} saved={onClose} text={quickText} setText={(t) => usePhoneChrome.setState({ quickText: t })} asRequest={asRequest} setAsRequest={(on) => usePhoneChrome.setState({ quickAsRequest: on })} takeFocus={() => true} input={quickInput} />
    ) : (
      <Buttons view={view} rules={rules} question={question} answers={answers} pausedLine={pausedLine} rest={rest} now={now} act={act} setStep={setStep} openQuick={openQuick} autosOpen={autosOpen} setAutosOpen={setAutosOpen} />
    )
  return createPortal(
    <div className={SHEET_BACKDROP} {...{ [DIALOG_BACKDROP]: '' }} data-testid="phone-now" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <Sheet title={<Head view={view} now={now} />} aria-label={`Teraz: ${headName(view)}`} boxRef={box} onClose={onClose} top={top} actions={failed ? <p role="alert" className="w-full text-[13px] leading-snug text-rose" data-testid="phone-now-failed">{failed}</p> : undefined}>
        <BarInSheet act={act}>
          {/* The words whole: what the bar cuts to its line wraps here. */}
          <div
            className={cx('flex flex-col gap-3 pb-[env(safe-area-inset-bottom)] [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]', (busy || !still) && 'pointer-events-none')}
            aria-busy={busy || undefined}
            data-testid="phone-now-body"
            data-screen={screen}
            data-held={still ? undefined : 'on'}
          >
            {screen !== 'main' && screen !== 'pending' && (
              <div className="flex">
                <BarButton mode="main" testId="bar-more-back" onAct={back}>
                  ‹ Wstecz
                </BarButton>
              </div>
            )}
            {body}
          </div>
        </BarInSheet>
      </Sheet>
    </div>,
    document.body
  )
}

/** The name of the sheet for a screen reader – without the time (it would be read anew every second). */
function headName(view: WidgetView): string {
  const run = view.requests.running
  return view.hidden ? (view.stateLine ?? 'Odcinam się') : view.block ? view.block.name : run ? `${run.mode === 'urgent' ? 'Pilne' : 'Prośba'}: ${run.person}` : view.paused ? `Pauza: ${view.paused.name}` : 'Bez bloku'
}

/** „Analiza · 42:10 do końca” – past its end „+5 min”, as on the line; the class of the block and the line of progress as in the full bar. */
function Head({ view, now }: { view: WidgetView; now: number }) {
  const kind = phoneKind(view)
  const block = view.hidden || view.day == null ? null : view.block
  if (!block) return <span className="[overflow-wrap:anywhere]">{kind === 'free' ? 'Teraz' : <PhoneWords view={view} kind={kind} now={now} />}</span>
  const left = (block.endsAt ?? now) - now
  const progress = blockProgress(block.startsAt, block.endsAt, now, block.lengthMs)
  return (
    <span className="flex flex-col gap-1.5">
      <span className="flex flex-wrap items-baseline gap-x-2" data-testid="phone-now-head">
        <span className="min-w-0 [overflow-wrap:anywhere]">{block.name}</span>
        <span className={cx('num text-[13px] font-normal', view.warn === 'none' && left >= 0 ? 'text-muted' : countdownColor(view.warn, left < 0))} data-testid="phone-now-time">
          <Whole>{left < 0 ? `+${Math.floor(-left / 60_000)} min` : `${countdown(left)} do końca`}</Whole>
        </span>
        {!view.quiet && <span className="text-[12px] font-normal text-muted">{block.className}</span>}
      </span>
      {progress != null && (
        <span className="h-[2px] overflow-hidden rounded-full bg-line" aria-hidden="true">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </span>
      )}
    </span>
  )
}

/** The columns of the big buttons: little room at their sides – „Skończyłem” stays one word also at 320 px with the text at 130 %. */
const GRID = 'grid gap-2 [&>button]:min-h-[48px] [&>button]:px-1'

/** The buttons of the state that is on now: the big ones, then all the rest of the full bar. */
function Buttons({ view, rules, question, answers, pausedLine, rest, now, act, setStep, openQuick, autosOpen, setAutosOpen }: { view: WidgetView; rules: ReturnType<typeof barRules>; question: BarLine | null; answers: BarLine['actions']; pausedLine: BarLine | undefined; rest: readonly BarLine[]; now: number; act: SheetAct; setStep: (s: Step) => void; openQuick: (request: boolean) => void; autosOpen: string | null; setAutosOpen: (id: string | null) => void }) {
  const b = view.buttons
  const block = view.block
  const id = block?.id
  const run = view.requests.running
  const picked = pickRequest(view, act, (person) => setStep({ k: 'urgent', person }))
  const quick = (
    <BarButton mode="main" testId="bar-quick" accent onAct={() => openQuick(false)}>
      {QUICK_BUTTON_TEXT}
    </BarButton>
  )
  const ritual = view.ritual && (
    <BarButton mode="main" testId="bar-ritual" onAct={() => act('openMain', 'ritual')}>
      Rytuał
    </BarButton>
  )
  // Without a day: its line and the field (D402) – no actions of the day (D327).
  if (view.day == null)
    return (
      <>
        {view.lines.map((l) => (
          <p key={l.id} className="text-[13px] leading-snug text-fg" data-testid={`bar-line-${l.id}`}>
            {l.text}
          </p>
        ))}
        <div className="flex">{quick}</div>
      </>
    )
  const requestNow = <RequestPeople view={view} mode="main" kind="now" caption="Prośba teraz:" onPick={(p) => void picked('now', p)} />
  const requestMore = (
    <>
      <RequestPeople view={view} mode="main" kind="urgent" caption="Pilne:" onPick={(p) => void picked('urgent', p)} />
      <div className="flex flex-wrap gap-1.5">
        <BarButton mode="main" testId="bar-request-queue" onAct={() => openQuick(true)}>
          {REQUEST_QUEUE_TEXT}
        </BarButton>
        {quick}
      </div>
    </>
  )
  const more = rest.length > 0 && (
    <div className="flex flex-col gap-3" data-testid="phone-now-lines">
      {rest.map((l) => (
        <Line key={l.id} line={l} mode="main" row={l.actions.length ? 'question' : undefined} onSteps={(line) => setStep({ k: 'routine', line })} />
      ))}
    </div>
  )
  const running = run && (
    <div className="flex flex-wrap items-center gap-2" data-testid="bar-request">
      {/* Without a block the header says the request already. */}
      {(block || view.hidden) && (
        <span className="min-w-0 text-[13px] text-fg">
          <RequestWords run={run} now={now} />
        </span>
      )}
      <BarButton key={run.id} mode="main" accent testId="bar-request-end" onAct={() => act('requestEnd', run.id)}>
        Koniec
      </BarButton>
    </div>
  )
  if (view.hidden)
    return (
      <>
        <div className={GRID}>
          <BarButton mode="main" testId="bar-back" primary onAct={() => act('back')}>
            Wracam
          </BarButton>
        </div>
        {running}
        {requestNow}
        {requestMore}
        {ritual && <div className="flex">{ritual}</div>}
        {more}
      </>
    )
  const big = [
    b.finished && (
      // The block is named over the button; its whole name is the button's for a screen reader.
      <BarButton key={`finished:${id}`} mode="main" testId="bar-finished" primary label={finishedLabel(block?.name ?? null)} onAct={() => act('finished', id)}>
        {finishedLabel(null)}
      </BarButton>
    ),
    rules.next && (
      <BarButton key={`next:${id}:${b.nextName}`} mode="main" testId="bar-next" onAct={() => act('next', id)}>
        {nextLabel(b.nextName)}
      </BarButton>
    ),
    b.pause && (
      <BarButton key={`pause:${id}`} mode="main" testId="bar-pause" onAct={() => act('pause', id)}>
        Pauza
      </BarButton>
    ),
    b.park && (
      <BarButton key={`park:${id}`} mode="main" testId="bar-park" onAct={() => act('park', id)}>
        Zaparkuj
      </BarButton>
    ),
    // A block paused with nothing in front: „Wznów · Zaparkuj” of its line.
    ...(pausedLine?.actions ?? []).map((a) => (
      <BarButton key={`${pausedLine!.id}:${a.id}`} mode="main" testId={`bar-act-paused-${a.id}`} primary={a.id === 'start'} onAct={() => act('line', `${pausedLine!.id}|${a.id}`)}>
        {a.label}
      </BarButton>
    )),
    b.start && !rules.resumeShown && (
      <BarButton key={`start:${b.startBlock ?? b.start}`} mode="main" testId="bar-start" accent={!pausedLine} onAct={() => act('start', b.startBlock)}>
        {b.start}
      </BarButton>
    )
  ].filter(Boolean)
  return (
    <>
      {question && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="bar-question">
          <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-fg" />
          <span className="font-medium text-fg">{question.text}</span>
          {answers.map((a) => (
            <BarButton key={`${question.id}:${a.id}`} mode="main" accent testId={`bar-q-${a.id}`} onAct={() => act('line', `${question.id}|${a.id}${a.id === 'endedAt' && question.at != null ? `|${question.at}` : ''}`)}>
              {a.label}
            </BarButton>
          ))}
        </div>
      )}
      {running}
      {view.requests.interrupted && (
        <p className="text-[12px] text-muted" data-testid="bar-interrupted">
          {view.requests.interrupted}
        </p>
      )}
      {/* An odd one at the end takes the whole width. */}
      {big.length > 0 && (
        <div className={cx(GRID, 'grid-cols-2 [&>button:last-child:nth-child(odd)]:col-span-2')} data-testid="bar-buttons">
          {big}
        </div>
      )}
      {rules.extend && (
        <div className="flex flex-col gap-1.5" data-testid="phone-now-extend">
          <span className="text-[12px] text-muted">{EXTEND_CAPTION}</span>
          <div className={cx(GRID, 'grid-cols-3')}>
            {EXTEND_SHEET.map((m) => (
              <BarButton key={`${id}:${m}`} mode="main" testId={m === EXTEND_MIN ? 'bar-extend' : `bar-extend-${m}`} label={extendLabel(m)} onAct={() => act('extend', `${m}|${id ?? ''}`)}>
                +{m}
              </BarButton>
            ))}
          </div>
        </div>
      )}
      {requestNow}
      {rules.more && (view.signals ? <SignalRow mode="main">{water(view, act)}</SignalRow> : view.waterOn && <div className="flex">{water(view, act)}</div>)}
      <div className="flex flex-col gap-3 border-t border-line pt-3" data-testid="phone-now-rest">
        {view.steps && block && <StepLine steps={view.steps} mode="main" />}
        {more}
        {view.background.map((x) => (
          <BehindRow key={x.id} block={x} mode="main">
            <BarButton mode="main" testId={`bar-bg-extend-${x.id}`} onAct={() => act('bgExtend', `${x.id}|${EXTEND_MIN}`)}>
              {EXTEND_LABEL}
            </BarButton>
            {x.group && (
              <BarButton mode="main" testId={`bar-front-${x.id}`} onAct={() => act('front', x.id)}>
                {FRONT_TEXT}
              </BarButton>
            )}
          </BehindRow>
        ))}
        {rules.more && view.wokeNow && <WokeNowButton hint={view.wokeNow} mode="main" />}
        {requestMore}
        {b.cutOff && <CutOffButton view={view} mode="main" />}
        <div className="flex flex-wrap gap-1.5" data-testid="bar-more-actions">
          {rules.assess && (
            <BarButton mode="main" testId="bar-group-assess" onAct={() => setStep({ k: 'assess' })}>
              {ASSESS_GROUP_TEXT}
            </BarButton>
          )}
          {rules.more && view.cost && (
            <BarButton mode="main" testId="bar-group-cost" onAct={() => setStep({ k: 'cost', block: view.cost!.block })}>
              Koszt ▸
            </BarButton>
          )}
          {(rules.moreWorkEnd || rules.rowWorkEnd) && (
            <BarButton mode="main" testId="bar-end-work" onAct={() => act('endWork')}>
              {rules.moreWorkEnd ? END_WORK_TODAY_TEXT : 'Koniec pracy'}
            </BarButton>
          )}
          {rules.more && (
            <BarButton mode="main" testId="bar-fewer" onAct={() => act(view.fewer ? 'better' : 'fewer')}>
              {view.fewer ? 'Jest lepiej' : FEWER_LABEL}
            </BarButton>
          )}
          {view.variants.marker && (
            <BarButton mode="main" testId="bar-variants" onAct={() => act('variants', 'open')}>
              ◆ warianty
            </BarButton>
          )}
          {rules.more && (
            <BarButton mode="main" testId="bar-replan" onAct={() => act('variants', 'open')}>
              Przestaw plan
            </BarButton>
          )}
          {ritual}
        </div>
        {rules.more && <AutosList autos={view.autos} mode="main" open={autosOpen} onToggle={(x) => setAutosOpen(autosOpen === x ? null : x)} />}
      </div>
    </>
  )
}

/** „wypite” beside the signals (D987 – one way only: with the drop while water is due); water off (D81) – none. */
const water = (view: WidgetView, act: SheetAct): ReactNode =>
  view.waterOn || view.drop ? (
    <BarButton mode="main" testId={view.drop ? 'bar-drop' : 'bar-water'} accent={view.drop} onAct={() => act('water')}>
      <span aria-label="woda – wypite">{view.drop ? '💧 wypite' : 'wypite'}</span>
    </BarButton>
  ) : null

/** The guard lies this far around the last tap (a finger's second tap lands less exactly than the first). */
const SHIELD_PX = TOUCH_SPOT_PX + 8

/**
 * The second tap of a double tap never goes to what came under the finger (D1127): when the sheet opens or closes (`on`), the spot of the last tap takes no tap for `ROW_GUARD_MS` –
 * neither the backdrop just come nor the axis, the menu or the row under a sheet just gone. Only that spot; everything else answers at once (D72).
 */
export function TapShield({ on }: { on: boolean }) {
  const was = useRef(on)
  const [spot, setSpot] = useState<Spot | null>(null)
  useEffect(watchPresses, [])
  useLayoutEffect(() => {
    if (was.current === on) return
    was.current = on
    const last = guardPointer.last
    if (!last || (last.at != null && guardClock.now() - last.at > 2 * ROW_GUARD_MS)) return setSpot(null)
    setSpot(last)
    const timer = setTimeout(() => setSpot(null), ROW_GUARD_MS)
    return () => clearTimeout(timer)
  }, [on])
  if (!spot) return null
  return createPortal(<div className="fixed z-[60]" style={{ left: spot.x - SHIELD_PX, top: spot.y - SHIELD_PX, width: 2 * SHIELD_PX, height: 2 * SHIELD_PX }} aria-hidden="true" data-testid="tap-shield" />, document.body)
}
