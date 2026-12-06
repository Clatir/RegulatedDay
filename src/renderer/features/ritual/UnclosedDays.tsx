/**
 * The days not closed, first in the morning (spec „Rano aplikacja pokazuje wszystkie niezamknięte dni naraz”, D318):
 * each with „Jak zapisano” (what it changes, before the click), „Popraw” – the same ritual for that day, back to the
 * morning after „Zamknij dzień” – „Wolne” and „Nie pamiętam” (a day without data); a day without a confirmed end of work
 * has one click „Koniec pracy o … ✓”, with „Pracowałem do …” (after a block counted as a project „Projekt do …”) when
 * time to explain follows it. A day without your presence, left unanswered, freezes as free. Yesterday closed, with
 * what came after its close, has one line of information with „Popraw”. A close from here says so in a toast with
 * „Cofnij” (D468): the events of that close undone, the day is back on the list. The ritual's own „Zamknij dzień” says the
 * same (D563 P1, `offerUndo`).
 */
import { useEffect, useState } from 'react'
import type { UnclosedDay } from '@shared/api'
import type { RitualRow } from '@shared/engine/ritual'
import type { ResultCode } from '@shared/engine/timer'
import { atOf, gridOf } from '@shared/engine/grid'
import { countLabel, logicalClock, plDate } from '@shared/format'
import type { CloseHow } from '@shared/model/events'
import { logicalMinuteOf } from '@shared/time/day'
import { weekday } from '@shared/time/zone'
import { useData } from '../../store/data'
import { openDay, skipUnclosed, toast, undoToast, useUi } from '../../store/ui'
import { sayRefused, useKeyGuard, useReadWaiters, useSettled } from './answerGuard'
import { DayTime, typedOf, useTypedTime } from './dayTime'
import { effectWords } from './RitualPanel'
import { CHOICE_EFFECTS } from './choiceEffects'
import { Term } from '../../components/Term'

const WEEKDAYS = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']

/** How the morning closes a day (the evening ritual is the card in „Dziś”). */
export type MorningClose = Exclude<CloseHow, 'ritual'>

const CLOSED_AS: Record<CloseHow, string> = { asWritten: 'jak zapisano', free: 'wolny', unknown: 'bez danych', ritual: 'po rytuale' }

/** A day of the list as its row names it: „piątek 13.11.2026”. */
export const dayTitle = (date: string): string => `${WEEKDAYS[weekday(date) - 1]} ${plDate(date)}`

/** The toast after a close from the list (D468) or the ritual (D563): „Zamknięto piątek 13.11.2026: wolny”. */
export const closedToastText = (date: string, how: CloseHow): string => `Zamknięto ${dayTitle(date)}: ${CLOSED_AS[how]}`

/**
 * The toast with „Cofnij” after a close (D468, D563 P1) – one for the list and the ritual: „Cofnij” undoes the events of that close
 * (`written`, T1081) through `run`, which says a refusal and reads the day again. Nothing written – no toast.
 */
export function offerUndo(date: string, how: CloseHow, written: readonly string[], run: (what: () => Promise<{ ok: boolean; why: string | null }>) => unknown): void {
  if (written.length) undoToast(closedToastText(date, how), () => run(() => window.rd.undoClose(date, [...written])))
}

export function UnclosedDays() {
  const stamp = useData((s) => s.stamp)
  const [days, setDays] = useState<UnclosedDay[]>([])
  // „Pomiń” stays for the day, in the store (B5, D563): another screen and back does not bring the list again; tomorrow it does.
  const today = useData((s) => s.view?.today) ?? ''
  const skipped = useUi((u) => u.unclosedSkipped) === today
  const [tick, setTick] = useState(0)
  const [editing, setEditing] = useState<{ date: string; choice: string } | null>(null)
  const time = useTypedTime()
  // A read that fails keeps the days read before and says so – the section never vanishes quietly (A6-09).
  const [failed, setFailed] = useState(false)
  // D946 (T5202, T5204): one action at a time for a day (a click meanwhile skipped quietly), held until the list is read again (the days are counted long – each day's ritual).
  const waiters = useReadWaiters()
  const guard = useKeyGuard(waiters)
  // T5206: „Zapisz” of a time comes up in place of „Pracowałem do …” – the second click of a double click never writes it (Enter does at once).
  const opened = useSettled()
  useEffect(() => {
    let alive = true
    const read = waiters.begin()
    window.rd
      .unclosedDays()
      .then((d) => alive && (setDays(d), setFailed(false)))
      .catch(() => alive && setFailed(true))
      .finally(read.end)
    return () => {
      alive = false
      read.drop()
    }
  }, [stamp, tick, waiters])
  if (skipped) return null
  if (!days.length)
    return failed ? (
      <section className="flex flex-wrap items-center gap-2 rounded-lg border border-rose/40 bg-rose-soft px-4 py-3 text-[12.5px]" data-testid="unclosed-failed">
        <span className="flex-1">Nie da się teraz sprawdzić niezamkniętych dni – spróbuj ponownie za chwilę.</span>
        <button type="button" className="btn" onClick={() => setTick((x) => x + 1)}>
          Spróbuj ponownie
        </button>
      </section>
    ) : null
  /** What an action answered said, the list read again; `wait` – answered once it is read (T5204: the guard of the day holds until then). */
  const run = async (what: () => Promise<{ ok: boolean; why: string | null; code?: ResultCode }>, wait = false) => {
    setEditing(null)
    try {
      const r = await what()
      // D947: a row gone – nothing said, the list read again; D942: the day closed already – grey; others red.
      if (!r.ok) sayRefused(r)
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
    const read = wait ? waiters.wait() : null
    setTick((x) => x + 1)
    await read
  }
  /** An action of the day `date` – one at a time for a day (D946); the toast's „Cofnij” goes by `run`, as before. */
  const once = (date: string, what: () => Promise<{ ok: boolean; why: string | null; code?: ResultCode }>) => guard.run(date, () => run(what, true))
  const close = (date: string, how: MorningClose) =>
    once(date, async () => {
      const r = await window.rd.closeDay(date, how)
      // „Cofnij” (D468) undoes the events of this close (their ids, T1081); a refusal is said as the others are.
      if (r.ok) offerUndo(date, how, r.written, run)
      return r
    })
  const answer = (date: string, row: string, choice: string, value: number | null = null) => once(date, () => window.rd.ritualAnswer(date, row, choice, value))
  const clockOf = (date: string, idx: number) => logicalClock(logicalMinuteOf(date, atOf(gridOf(date), idx)))

  /** „Pracowałem do …” / „Projekt do …”: the time set in the field, written by „Zapisz”. */
  const until = (d: UnclosedDay, row: RitualRow, choice: string, label: string, at: number) => {
    // Never the field's start after a refused text (A6-14); a skipped hour is refused, a doubled one chosen (A8-09).
    const save = () => {
      const typed = time.take(d.date)
      if (typed != null) void answer(d.date, row.id, choice, typed)
    }
    return editing?.date === d.date && editing.choice === choice ? (
      <span className="inline-flex items-center gap-1.5">
        {time.shown && <DayTime date={d.date} value={time.shown} onTyped={time.onTyped} onEnter={save} onEscape={() => setEditing(null)} label={label} />}
        <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => opened.ready() && save()}>
          Zapisz
        </button>
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => setEditing(null)}>
          Anuluj
        </button>
      </span>
    ) : (
      <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => (opened.shown(), time.start(typedOf(d.date, at)), setEditing({ date: d.date, choice }))} data-testid={`unclosed-${choice}-${d.date}`}>
        {label}
      </button>
    )
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line bg-panel px-4 py-3" data-testid="unclosed-days" data-prompt-card="true">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[13px] font-medium">Niezamknięte dni</h2>
        <span className="flex-1" />
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => skipUnclosed(today)} data-testid="unclosed-skip">
          Pomiń
        </button>
      </div>
      {failed && <p className="text-[12px] text-rose" data-testid="unclosed-stale">Nie da się teraz odświeżyć listy – widać stan sprzed chwili (dzień mógł zostać zamknięty na innym komputerze).</p>}
      {days.map((d) => {
        const title = dayTitle(d.date)
        if (d.closed) {
          const later = d.ritual.rows.filter((r) => r.afterClose).length
          return (
            <div key={d.date} className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid={`closed-later-${d.date}`}>
              <span className="text-muted">
                {title}: po zamknięciu {countLabel(later, 'wiersz czeka', 'wiersze czekają', 'wierszy czeka')} – zostaną jak zapisano
              </span>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => openDay(d.date)}>
                Popraw
              </button>
            </div>
          )
        }
        const work = d.ritual.rows.find((r) => r.kind === 'workEnd')
        const end = work && work.kind === 'workEnd' && !work.confirmed ? work : null
        const effect = effectWords(d.ritual.asWritten)
        const explainFrom = end?.explain ? atOf(gridOf(d.date), end.explain.from) : null
        // D946: while an action of the day is saved and the list read again it looks as ever – a click on it is skipped (`aria-busy` only).
        const held = guard.busy.has(d.date)
        return (
          <div key={d.date} className="flex flex-col gap-1" aria-busy={held || undefined} data-testid={`unclosed-${d.date}`}>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
              <span className="min-w-[170px] font-medium">{title}</span>
              {end && (
                <>
                  <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void answer(d.date, end.id, 'ok')} data-testid={`unclosed-workend-${d.date}`}>
                    Koniec pracy o {clockOf(d.date, end.end)} ✓
                  </button>
                  {explainFrom != null && until(d, end, 'workedUntil', 'Pracowałem do …', explainFrom)}
                  {explainFrom != null && end.explain?.asProject && until(d, end, 'projectUntil', 'Projekt do …', explainFrom)}
                </>
              )}
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void close(d.date, 'asWritten')} data-testid={`unclosed-aswritten-${d.date}`}>
                Jak zapisano
              </button>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => openDay(d.date)} data-testid={`unclosed-fix-${d.date}`}>
                Popraw
              </button>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void close(d.date, 'free')} data-testid={`unclosed-free-${d.date}`}>
                Wolne
              </button>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void close(d.date, 'unknown')} data-testid={`unclosed-unknown-${d.date}`}>
                Nie pamiętam
              </button>
            </div>
            {/* UX-PC-9 (D1000): one short sentence of what each choice does, under the buttons. */}
            <ul className="flex flex-col gap-0.5 text-[12px] text-muted" data-testid={`unclosed-effects-${d.date}`}>
              {Object.values(CHOICE_EFFECTS).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {effect && (
              <div className="text-[12px] text-muted">
                „Jak zapisano” – <Term id="effect">co się zmieni</Term>: {effect}
              </div>
            )}
            {!d.presence && <div className="text-[12px] text-muted">Bez Twojej obecności – bez odpowiedzi zamrozi się jako wolny.</div>}
          </div>
        )
      })}
    </section>
  )
}
