/**
 * 1.39.0 – what a block of today is for now, in its panel and in the menu of its tile (`MenuCtx.now`): the block running in front has
 * „Skończyłem: <nazwa>” (D666, D669 – the bar's own action with the block's id, so its line „Skończono: … · Cofnij” stands in the bar; it ends the
 * block now, done, beginning nothing; in the menu also a block running behind, D675), a block gone by not begun has „Odbył się wg planu” (D670 – the
 * write of „Potwierdź minione wg planu”, `pastHappened`: also a block behind, also one whose hours passed with the app off, also one whose place another
 * block took as planned – D674, with the energy module or without; one „Cofnij” in the toast). A running block (not a fixed one nor a session) has
 * „Zaparkuj” (D682, D1040 – the bar's action `park` with its id: it stops now, not done, its rest waits in „Zaparkowane”, „Zaparkowano: … · Cofnij” in the bar). A running block (in front or
 * behind) has „Zakończ o…” (D700, D706 – never on the bar): a field of an hour from its start to now; the block ends there, done, nothing moves (the gap
 * stays), the line of „Dziś” says „Zakończono o HH:MM · Cofnij”.
 */
import { useState } from 'react'
import type { TimerResult, WidgetActResult } from '@shared/api'
import { END_AT_LABEL, endAtLineText, endAtWritten, parseEndAt, type EndAtRange } from '@shared/blockEnd'
import { pastHappened } from '@shared/engine/confirmPast'
import { atOf } from '@shared/engine/grid'
import { timerNow } from '@shared/engine/timer'
import { clock } from '@shared/format'
import { logicalMinuteOf, placeLogical } from '@shared/time/day'
import { finishedLabel, TICKED_TASK_CHANGED, TICKED_TASK_KEPT, taskTickText } from '@shared/widget'
import { TASK_BACK_LABEL } from '@shared/engine/cases'
import { useBusy } from '../../lib/busy'
import { useEscapeLayer } from '../../lib/escape'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { answerTask, undoCaseStep, type CaseUndoFile } from '../../store/cases'
import { reloadData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { showGroupLine, undoneWith, UndoNotDone, type GroupAnswer } from '../../store/groupLine'
import { toast } from '../../store/ui'
import { HAPPENED_LABEL, PARK_NOTE, PAUSE_LABEL } from '../plan/groupMenu'
import { confirmPast } from './ConfirmPast'
import { frontableBehind, nightAt, pausableFront, resumablePaused } from '@shared/engine/modes'
import { costText } from '@shared/costText'

/**
 * Today now: the block running in front (null – none), those running behind (D675), the running ones „Zaparkuj” stops (D682 – not a fixed block nor a
 * session) and today's blocks gone by not begun „Odbył się wg planu” takes.
 */
export interface BlockNow {
  front: string | null
  behind: ReadonlySet<string>
  parkable: ReadonlySet<string>
  past: ReadonlySet<string>
  /** D700: the running blocks (in front and behind) – where the field of „Zakończ o…” may go (from the start to now; first – the planned end, at most now). */
  endAt: ReadonlyMap<string, EndAtRange>
  /** D714: the block in front „Pauza” stops (`pausableFront` – as the bar); null – none. */
  pausable: string | null
  /** D714: today's paused blocks „Wznów” of the menu resumes – only on the bar's conditions (`resumablePaused`: nothing in front, no request, no „Odcinam się”, not night). */
  resumable: ReadonlySet<string>
  /**
   * D1025 (T5610): the blocks running in the background of the group in front – „Na pierwszy plan” brings one in front (`frontBlock`); the bar's condition of the
   * same button (`engineView` – `background[].group`, `frontableBehind`): a block of a group, not in the background by its nature, of the group of the block in
   * front; none with „Odcinam się” open or in the night's quiet (T5640).
   */
  toFront: ReadonlySet<string>
}

const NOTHING: BlockNow = { front: null, behind: new Set(), parkable: new Set(), past: new Set(), endAt: new Map(), pausable: null, resumable: new Set(), toFront: new Set() }

/** What the day `model` has now (D666, D670, D674, D675) – only today; another day – nothing. */
export function blockNowOf(model: DayModel, today: string): BlockNow {
  if (model.date !== today) return NOTHING
  const t = timerNow(model.state)
  const parkable = [t.fg, ...t.bg].filter((x) => x != null && !x.info.fixed && x.info.rules.kind !== 'session').map((x) => x!.info.id)
  const lm = (idx: number) => logicalMinuteOf(model.date, atOf(model.state.grid, idx))
  const nowMin = lm(model.state.now)
  const endAt = new Map(
    [t.fg, ...t.bg].flatMap((x): Array<[string, EndAtRange]> => {
      if (!x) return []
      const from = lm(x.startedAt)
      const runs = x.fact.runs
      const gaps = runs.slice(1).flatMap((r, i) => (r.from > runs[i]!.to ? [{ from: lm(runs[i]!.to), to: lm(r.from) }] : []))
      return [[x.info.id, { from, to: Math.max(from, nowMin), initial: Math.max(from, Math.min(lm(x.plannedEnd), nowMin)), cap: x.info.fixed ? lm(x.plannedEnd) : null, gaps }]]
    })
  )
  const night = nightAt(model.state, model.ctx.now)
  return {
    front: t.fg?.info.id ?? null,
    behind: new Set(t.bg.map((x) => x.info.id)),
    parkable: new Set(parkable),
    past: new Set(pastHappened(model.state).map((x) => x.id)),
    endAt,
    pausable: pausableFront(t.fg, night) ? t.fg!.info.id : null,
    resumable: new Set(resumablePaused(model.state, t, night)),
    toFront: new Set(frontableBehind(model.state, t, night))
  }
}

/** A call of the main process that failed (IPC): our words, never Electron's (as T3197). */
export const END_AT_FAILED_TEXT = 'Nie zakończono – sprawdź oś.'
/** D949 (T5225): „Skończyłem o planowanym końcu” of a block that is over already – what you wanted is so (its hour may be another): grey, never red. */
export const ALREADY_ENDED_TEXT = 'Ten blok jest już zakończony.'

/** The field's range with now read again (the day is counted every half a minute: the minute of now is always allowed). */
export const liveEndAt = (date: string, range: EndAtRange, now = Date.now()): EndAtRange => ({ ...range, to: Math.max(range.to, logicalMinuteOf(date, now)) })

/**
 * „Zakończ o…” (D700, D706): the running block `id` of `date` ended at the logical minute `minute` (the main process judges it on the day as it is then – a
 * block over meanwhile is said); the line of „Dziś” „Zakończono o HH:MM · Cofnij” – its „Cofnij” takes the end back (the block runs on). True – written.
 * `overDone` (D949, T5225 – only the morning's card of yesterday's block): a block over already (`alreadyOver` – the same click a moment before, another device) is
 * the card's goal – the data read again, the grey `ALREADY_ENDED_TEXT`, true; other refusals red as ever.
 * `task` (D1095 – the same card's „Skończyłem o planowanym końcu”): the task of the block, ticked off with the end – the line says „· zadanie zrobione” with
 * „Wraca na listę”, and its „Cofnij” takes back both. „Zakończ o…” itself ticks nothing: „Zadanie zrobione?” asks.
 */
export async function endBlockAt(date: string, id: string, minute: number, range?: EndAtRange, opts: { overDone?: boolean; task?: string | null } = {}): Promise<boolean> {
  let r: TimerResult
  try {
    r = await window.rd.timer({ a: 'finishAt', block: id, day: date, to: placeLogical(date, minute) })
  } catch (e) {
    console.warn('„Zakończ o…”: zapis nie powiódł się', e)
    toast(END_AT_FAILED_TEXT, 'error')
    return false
  }
  if (!r.ok) {
    if (opts.overDone && r.code === 'alreadyOver') {
      await reloadData()
      toast(ALREADY_ENDED_TEXT, 'info')
      return true
    }
    toast(`Nie zakończono: ${r.why ?? 'nie udało się zapisać'}`, 'error')
    return false
  }
  // Review r1: the end as written – in a pause its start, a fixed block at most its planned end (`endAtWritten`).
  const text = endAtLineText(range ? endAtWritten(range, minute) : minute)
  const ticked = opts.task ? await answerTask(opts.task, 'done', true) : null
  if (opts.task && ticked?.saved && ticked.undo.length) endedTaskLine(date, id, opts.task, text, ticked.undo)
  else showGroupLine('today', { text, undo: () => undoEndAt(date, id) })
  // 1.43.0: the window reads the data again at once (never only by the main process's signal).
  await reloadData()
  return true
}

/** The line after „Skończyłem o planowanym końcu” of a block of a task (D1095); `back` – after its „Wraca na listę”: „Cofnij” alone. */
function endedTaskLine(date: string, id: string, task: string, text: string, files: CaseUndoFile[], back = false): void {
  /** The task as before the click; false – it changed since and stays. */
  const taskBack = async () => {
    const r = await undoCaseStep(files)
    return r !== UNDO_KEPT && r.undo.length > 0
  }
  showGroupLine('today', {
    text: `${text} · ${taskTickText(back)}`,
    undo: async () => {
      const said = await undoEndAt(date, id)
      // Refused – nothing more is taken back (D482): the task stays, and the message says so.
      if (said !== UNDO_DONE) return typeof said === 'string' && !back ? `${said} · ${TICKED_TASK_KEPT}` : said
      return undoneWith((await taskBack()) ? undefined : TICKED_TASK_CHANGED)
    },
    ...(back
      ? {}
      : {
          act: {
            label: TASK_BACK_LABEL,
            run: async () => {
              if (!(await taskBack())) return TICKED_TASK_CHANGED
              const r = await answerTask(task, 'back')
              if (r.saved && r.undo.length) endedTaskLine(date, id, task, text, r.undo, true)
            }
          }
        })
  })
}

/** Its „Cofnij”: the end taken back (refused – said: something began since); the IPC failing – the line stays for another try. */
async function undoEndAt(date: string, id: string): Promise<GroupAnswer> {
  let r: TimerResult
  try {
    r = await window.rd.timer({ a: 'undoFinishAt', block: id, day: date })
  } catch (e) {
    console.warn('„Zakończ o…”: cofnięcie nie powiodło się', e)
    toast('Nie cofnięto – sprawdź oś.', 'error')
    throw new UndoNotDone()
  }
  if (!r.ok) return `Nie cofnięto: ${r.why ?? 'nie udało się zapisać'}`
  await reloadData()
  return UNDO_DONE
}

/** The button „Zakończ o…” of the panel and, open, its field (Enter or „Zakończ” – the end; Esc or „Anuluj” – nothing). */
function EndAtButton({ id, date, range }: { id: string; date: string; range: EndAtRange }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [why, setWhy] = useState<string | null>(null)
  const [busy, run] = useBusy()
  useEscapeLayer(open, () => setOpen(false))
  if (!open)
    return (
      <button
        type="button"
        className="btn"
        onClick={() => {
          setText(clock(range.initial % 1440))
          setWhy(null)
          setOpen(true)
        }}
        data-testid="block-end-at"
      >
        {END_AT_LABEL}
      </button>
    )
  const submit = () => {
    const p = parseEndAt(text, liveEndAt(date, range), date)
    if (!p.ok) {
      setWhy(p.message)
      return
    }
    void run(async () => {
      if (await endBlockAt(date, id, p.value, range)) setOpen(false)
    })
  }
  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      data-testid="block-end-at-form"
    >
      <input className="input w-20" autoFocus value={text} aria-label="Godzina końca" onChange={(e) => setText(e.currentTarget.value)} data-testid="block-end-at-field" />
      <button type="submit" className="btn btn-accent" disabled={busy} data-testid="block-end-at-ok">
        Zakończ
      </button>
      <button type="button" className="btn" onClick={() => setOpen(false)}>
        Anuluj
      </button>
      {why && (
        <span className="w-full text-[12px] text-rose" data-testid="block-end-at-why">
          {why}
        </span>
      )}
    </form>
  )
}

/** A click of the bar's action from the window that never reached the main process (IPC): our words, never Electron's (as T3197). */
export const BAR_ACT_FAILED_TEXT = 'Nie zapisano – sprawdź oś.'

/**
 * A click of the bar's own action with the block's id, from the block's panel or the menu of its tile (1.43.0): its line „… · Cofnij” stands in the bar as
 * before; a refusal is said in the window too (the bar's words – the bar may be hidden), and after a write the window reads the data again at once (never
 * only by the main process's signal of a change). True – written.
 */
async function barAction(action: 'finished' | 'park' | 'pause' | 'front' | 'next', id?: string): Promise<boolean> {
  let r: WidgetActResult | null | void
  try {
    r = await window.rd.widgetAction(action, id)
  } catch (e) {
    console.warn(`okno: akcja paska ${action}`, e)
    toast(BAR_ACT_FAILED_TEXT, 'error')
    return false
  }
  if (r && !r.ok) {
    toast(r.why ?? BAR_ACT_FAILED_TEXT, r.why ? 'info' : 'error', 8000)
    return false
  }
  await reloadData()
  return true
}

/** „Skończyłem: <nazwa>” (D666, D669): the main process ends the block as the bar's button does – the bar says „Skończono: … · Cofnij”. */
export const finishBlock = (id: string): Promise<boolean> => barAction('finished', id)

/** „Zaparkuj” of a running block (D682): the main process parks it – it stops now, not done; the bar says „Zaparkowano: … · Cofnij”. */
export const parkBlock = (id: string): Promise<boolean> => barAction('park', id)

/** D714: „Pauza” of the block in front – the bar's own action (`pause`), with the block's id (another one in front by then – refused, T3389). */
export const pauseBlock = (id: string): Promise<boolean> => barAction('pause', id)

/** D1081: „Dalej: <nazwa>” of the bar from the window (the palette) – the bar's own action without a block (it begins what the bar's button names; its cost waits for the second click in the bar). */
export const nextBlock = (): Promise<boolean> => barAction('next')

/** D1025 (T5610): „Na pierwszy plan” of a block running in the background of a group – the action of the unfolded bar (`front`); a refusal is said, the data read again. */
export const frontBlock = (id: string): Promise<boolean> => barAction('front', id)

/**
 * D714: „Wznów” of a paused block (and „Start” of the panel): the main process starts it; a cost after the boundary asks the second click. True –
 * the start written now (the phone's sheet footer holds its button till the day is read again, T5291); the cost asked, a refusal, an error – false.
 */
export async function startBlockNow(date: string, block: string): Promise<boolean> {
  const failed = (e: unknown) => void toast(`Nie zaczęto bloku: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
  // 1.43.0: a start written – the window reads the data again at once.
  const confirmed = async () => {
    try {
      if ((await window.rd.timer({ a: 'start', block, day: date, confirm: true })).ok) await reloadData()
    } catch (e) {
      failed(e)
    }
  }
  try {
    const r = await window.rd.timer({ a: 'start', block, day: date })
    if (r.confirm) toast(costText('Start', r.confirm), 'info', 10_000, { label: 'Potwierdź', run: () => void confirmed() })
    else if (!r.ok && r.why) toast(r.why, 'info')
    else if (r.ok) {
      await reloadData()
      return true
    }
  } catch (e) {
    failed(e)
  }
  return false
}

/** „Odbył się wg planu” of `ids` (D670): the write and the toast with „Cofnij” of „Potwierdź minione wg planu” (D655). */
export const happenedByPlan = (date: string, ids: readonly string[]): Promise<boolean> => confirmPast(date, ids)

/** The buttons of the block's panel (`id` – the block, `name` – its name, `date` – its day): none, one or the other. */
export function BlockNowActions({ now, id, name, date, noFinish = false }: { now: BlockNow; id: string; name: string; date: string; /** D966: „Skończyłem” stands in the phone's sheet footer. */ noFinish?: boolean }) {
  const [busy, run] = useBusy()
  return (
    <>
      {now.front === id && !noFinish && (
        <button type="button" className="btn btn-accent max-w-full truncate" title={finishedLabel(name)} onClick={() => void finishBlock(id)} data-testid="block-finish">
          {finishedLabel(name)}
        </button>
      )}
      {now.endAt.has(id) && <EndAtButton id={id} date={date} range={now.endAt.get(id)!} />}
      {/* D714: „Pauza” of the block in front – the bar's rule and action. */}
      {now.pausable === id && (
        <button type="button" className="btn" onClick={() => void pauseBlock(id)} data-testid="block-pause">
          {PAUSE_LABEL}
        </button>
      )}
      {now.parkable.has(id) && (
        <button type="button" className="btn" title={PARK_NOTE} onClick={() => void parkBlock(id)} data-testid="block-park">
          Zaparkuj
        </button>
      )}
      {now.past.has(id) && (
        <button type="button" className="btn" disabled={busy} onClick={() => void run(() => happenedByPlan(date, [id]))} data-testid="block-happened">
          {HAPPENED_LABEL}
        </button>
      )}
    </>
  )
}
