/**
 * The phone's sheet „Dodaj” under its field (D1125): with a title – „Dziś · Jutro · 15 min · 30 min · Ważne” and the two saves „Do Skrzynki” and
 * „Na oś · HH:MM”; with an empty field – „Prośba teraz” and „+ Blok”. A button leaves the cursor in the field, so the keyboard stays.
 */
import { useEffect, useRef } from 'react'
import { caseFreeStart } from './gapSlots'
import { logicalClock } from '@shared/format'
import { logicalDayOf, ownLogicalMinuteOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { NO_PERSON_WORD } from '@shared/model/rd'
import { QUICK_NAME } from '@shared/quickName'
import type { QuickWordSet } from '@shared/quickDates'
import { CLICK_UNDO_MS, requestStartedText, type WidgetView } from '@shared/widget'
import { cx } from '../../components/ui'
import { useNow } from '../../lib/clock'
import { readDay, useDayCount, type DayModel } from '../../store/day'
import { closeToast, toast } from '../../store/ui'
import { useWidget } from '../../store/widget'
import { BAR_ACT_FAILED_TEXT } from '../today/blockNow'

/** The lengths the sheet offers beside the words („15m”, „30m”). */
export const QUICK_LENGTHS = [15, 30] as const

/** „Dziś” and „Jutro” set „Wykonać” (never „Termin”). */
const DAYS = ['dziś', 'jutro'] as const

/** A button of a row: 44 pt to touch; in „Gęsta” (D898) it looks small and takes a finger 7 px over and under it – the rows stand that far apart. */
const CHIP = 'min-h-[44px] rounded-full border text-[13px]'
const ROW = 'flex flex-wrap items-center gap-1 in-data-[density=dense]:gap-y-3.5 in-data-[density=dense]:py-[7px]'
const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault()

/** The place on `model`'s day for `lengthMin` at the instant `at` – the rule of „Zaplanuj…” (`caseFreeStart`); a day gone by – none. */
function freeStartOn(model: DayModel, lengthMin: number, at: number): number | null {
  const today = logicalDayOf(at)
  if (model.date < today) return null
  return caseFreeStart(model, today, [], { isToday: model.date === today, nowMin: ownLogicalMinuteOf(model.date, at), wakeMin: model.ctx.wakeMin }, lengthMin)
}

/** The same place counted again from the day as it is at `at` – for the save of „Na oś”; null – the day cannot be read now or no place. */
export async function freeStartNow(date: string, lengthMin: number, at: number): Promise<number | null> {
  const model = await readDay(date, at)
  return model ? freeStartOn(model, lengthMin, at) : null
}

/**
 * `estimateMin` – what the task would get: the words, else the similar task accepted (it lights its button too); `typedMin` – the words alone. A
 * lit button takes off what lit it: its word, or the length of the similar task (`onLikeLength`).
 */
export function QuickChips({ today, doDate, estimateMin, typedMin, important, onWord, onLikeLength, onImportant }: { today: string | null; doDate: string | null; estimateMin: number | null; typedMin: number | null; important: boolean; onWord: (set: QuickWordSet) => void; onLikeLength: () => void; onImportant: () => void }) {
  const chip = (id: string, label: string, on: boolean, press: () => void) => (
    <button
      key={id}
      type="button"
      className={cx(CHIP, 'flex-auto px-1.5 whitespace-nowrap', on ? 'border-lamp bg-lamp-soft text-fg-strong' : 'border-line-strong text-fg')}
      aria-pressed={on}
      disabled={today == null}
      onMouseDown={keepFocus}
      // The second click of a double click never takes off what the first one chose.
      onClick={(e) => e.detail < 2 && press()}
      data-testid={`quick-chip-${id}`}
    >
      {label}
    </button>
  )
  return (
    <div role="group" aria-label="Kiedy, ile i jak ważne" className={ROW} data-testid="quick-chips">
      {DAYS.map((day, i) => {
        const on = today != null && doDate === addDays(today, i)
        return chip(i === 0 ? 'today' : 'tomorrow', i === 0 ? 'Dziś' : 'Jutro', on, () => onWord({ kind: 'do', day: on ? null : day }))
      })}
      {QUICK_LENGTHS.map((m) => chip(String(m), `${m} min`, estimateMin === m, () => (estimateMin === m && typedMin == null ? onLikeLength() : onWord({ kind: 'length', minutes: typedMin === m ? null : m }))))}
      {chip('important', 'Ważne', important, onImportant)}
    </div>
  )
}

/**
 * „Do Skrzynki” and „Na oś · HH:MM”, at the bottom of the sheet (over the keyboard also when the sheet scrolls). The hour shown: the one typed,
 * else the nearest free place of `date` now; the save counts it again. `refused` – no block can stand there (the day or the typed hour gone by):
 * „Na oś” is off, the line under the field says why. The space under the buttons is theirs, so nothing scrolled shows below them.
 */
export function QuickSaves({ date, typedStart, refused, lengthMin, busy, onInbox, onAxis }: { date: string | null; typedStart: number | null; refused: boolean; lengthMin: number; busy: boolean; onInbox: () => void; onAxis: () => void }) {
  const now = useNow(30_000)
  const today = logicalDayOf(now)
  const { model, failed } = useDayCount(date ?? today)
  const start = typedStart ?? (date != null && model && !failed && model.date === date ? freeStartOn(model, lengthMin, now) : null)
  const button = 'h-[44px] min-w-0 rounded-md border px-2 text-[14px] whitespace-nowrap disabled:opacity-(--disabled-action)'
  return (
    <div className="sticky bottom-0 mt-auto grid grid-cols-2 gap-2 bg-panel pb-3">
      <button type="button" className={cx(button, 'border-lamp bg-lamp-soft text-fg-strong')} disabled={busy} onMouseDown={keepFocus} onClick={onInbox} data-testid="quick-save">
        {QUICK_NAME}
      </button>
      <button type="button" className={cx(button, 'num border-line-strong text-fg')} disabled={busy || refused || start == null} onMouseDown={keepFocus} onClick={onAxis} data-testid="quick-axis">
        {start == null ? 'Na oś' : `Na oś · ${logicalClock(start)}`}
      </button>
    </div>
  )
}

/** The bar's line „Teraz” is on view: neither under another tab nor with the top put away or scrolled away. */
function lineOnView(): boolean {
  const line = document.querySelector('[data-now-line]')
  return line != null && line.getClientRects().length > 0 && !line.closest('[inert]')
}

/** How long the bar's answer may come after the click is written (its view is counted in the background). */
const ANSWER_MS = 5000
const answers = (view: WidgetView | null, text: string) => view?.lines?.filter((l) => l.id.startsWith('clickUndo:') && l.text === text) ?? []

/**
 * The bar's answer to a click („Zaczęto: … · Cofnij”) stands under its line; with the line not on view a message says it (R2, T6807) and goes with it: the
 * bar's „Cofnij” takes nothing back once its line is gone. `before` – the same words that stood there before the click.
 */
function sayAnswer(text: string, before: ReadonlySet<string>): void {
  let shown: { line: string; toast: number } | null = null
  let off: () => void = () => undefined
  const follow = (view: WidgetView | null) => {
    if (shown) {
      // A view that could not count the day says nothing of the line: it comes back with the next one.
      if (!view || view.day == null || view.lines.some((l) => l.id === shown!.line)) return
      closeToast(shown.toast)
      return off()
    }
    const line = answers(view, text).find((l) => !before.has(l.id))?.id
    if (!line) return
    clearTimeout(timer)
    if (lineOnView()) return off()
    shown = { line, toast: toast(text, 'info', CLICK_UNDO_MS, { label: 'Cofnij', bar: true, run: () => (off(), undoLine(line)) }) }
  }
  const unsub = useWidget.subscribe((s) => follow(s.view))
  const timer = setTimeout(unsub, ANSWER_MS)
  off = () => (clearTimeout(timer), unsub())
  follow(useWidget.getState().view)
}

async function undoLine(line: string): Promise<void> {
  const r = await window.rd.widgetAction('line', `${line}|undo`).catch(() => ({ ok: false, why: null }))
  if (r && !r.ok) toast(r.why ?? BAR_ACT_FAILED_TEXT, 'error')
}

/**
 * „Prośba teraz: …” – a request begun now, as „Zrobione teraz” of the bar (D311): the people asked most often and „inna…” (the screen of
 * requests; in a quiet mode and „Odcinam się” a request of „osoba: ?”). Nothing without a day of the bar. The sheet closes once it is written;
 * a refusal stays under the field (`onFailed`), as in the sheet „Teraz”.
 */
export function RequestNow({ onDone, onFailed }: { onDone: () => void; onFailed: (why: string | null) => void }) {
  const view = useWidget((s) => s.view)
  const writing = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => void (alive.current = false)
  }, [])
  if (!view || view.day == null) return null
  const quiet = view.quiet || view.hidden
  const act = async (action: 'request' | 'openMain', arg: string, person = NO_PERSON_WORD) => {
    if (writing.current) return
    writing.current = true
    onFailed(null)
    const text = requestStartedText(person)
    const before = new Set(answers(useWidget.getState().view, text).map((l) => l.id))
    const r = await window.rd.widgetAction(action, arg).catch(() => ({ ok: false, why: null }))
    writing.current = false
    if (r && !r.ok) {
      const why = r.why ?? BAR_ACT_FAILED_TEXT
      // The sheet closed meanwhile: nobody else says it.
      if (alive.current) onFailed(why)
      else toast(why, 'error')
      return
    }
    if (alive.current) onDone()
    if (action === 'request') sayAnswer(text, before)
  }
  const chip = (id: string, label: string, press: () => void) => (
    <button key={id} type="button" className={cx(CHIP, 'max-w-full border-line-strong px-3 break-words text-fg')} onMouseDown={keepFocus} onClick={press} data-testid={`quick-now-${id}`}>
      {label}
    </button>
  )
  return (
    <div role="group" aria-label="Prośba teraz" className={ROW} data-testid="quick-now">
      <span className="mr-1 text-[13px] text-muted">Prośba teraz:</span>
      {view.requests.people.map((p) => chip(p.id, p.name, () => void act('request', `now|${p.id}|`, p.name)))}
      {chip('other', 'inna…', () => void (quiet ? act('request', 'now||') : act('openMain', 'requests')))}
    </div>
  )
}
