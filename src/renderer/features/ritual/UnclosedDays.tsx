/**
 * The days not closed, first in the morning (spec „Rano aplikacja pokazuje wszystkie niezamknięte dni naraz”, D318):
 * each with „Jak zapisano” (what it changes, before the click), „Popraw” – the same ritual for that day, back to the
 * morning after „Zamknij dzień” – „Wolne” and „Nie pamiętam” (a day without data); a day without a confirmed end of work
 * has one click „Koniec pracy o … ✓”, with „Pracowałem do …” (after a block counted as a project „Projekt do …”) when
 * time to explain follows it. A day without your presence, left unanswered, freezes as free. Yesterday closed, with
 * what came after its close, has one line of information with „Popraw”. A close from here says so in a toast with
 * „Cofnij” (D468): the events of that close undone, the day is back on the list. The ritual's own „Zamknij dzień” says the
 * same (D563 P1, `offerUndo`). D1074: with two or more days open „Wszystkie jak zapisano (N)” on top closes each of them the way its own „Jak
 * zapisano” does (`closeDay`, one after another, in the order of the list) and says „Zamknięto N dni · Cofnij” once; the four sentences of what
 * a choice changes stand once above the list (also for one day); each day is still settled on its own.
 */
import { useEffect, useState } from 'react'
import type { UnclosedDay } from '@shared/api'
import type { RitualRow } from '@shared/engine/ritual'
import type { ResultCode } from '@shared/engine/timer'
import { atOf, gridOf } from '@shared/engine/grid'
import { countLabel, logicalClock, plDate } from '@shared/format'
import { CONFIRM_PAST_KEPT_TEXT } from '@shared/groupText'
import type { CloseHow } from '@shared/model/events'
import { byPlanText } from '@shared/widget'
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

/** The toast after a close from the list (D468) or the ritual (D563): „Zamknięto piątek 13.11.2026: wolny”; with blocks taken by their plan (D1097) – „… po rytuale · 9 według planu”. */
export const closedToastText = (date: string, how: CloseHow, byPlan = 0): string => `Zamknięto ${dayTitle(date)}: ${CLOSED_AS[how]}${byPlan > 0 ? ` · ${byPlanText(byPlan)}` : ''}`

/**
 * The toast with „Cofnij” after a close (D468, D563 P1) – one for the list and the ritual: „Cofnij” undoes the events of that close
 * (`written`, T1081) through `run`, which says a refusal and reads the day again; a block it took „według planu” and changed since stays – said, as the
 * „Cofnij” of the confirmation alone says it (T6397). Nothing written – no toast.
 */
export function offerUndo(date: string, how: CloseHow, written: readonly string[], run: (what: () => Promise<{ ok: boolean; why: string | null }>) => unknown, byPlan = 0): void {
  const undo = async () => {
    const r = await window.rd.undoClose(date, [...written])
    if (r.ok && r.kept) toast(CONFIRM_PAST_KEPT_TEXT, 'info', 6000)
    return r
  }
  if (written.length) undoToast(closedToastText(date, how, byPlan), () => run(undo))
}

/** The toast of the bulk close (D1074): „Zamknięto 5 dni”; some left – „Zamknięto 2 z 3 dni”. */
export const closedAllText = (closed: number, of: number): string => (closed === of ? `Zamknięto ${countLabel(closed, 'dzień', 'dni', 'dni')}` : `Zamknięto ${closed} z ${countLabel(of, 'dnia', 'dni', 'dni')}`)

/** The key „Wszystkie jak zapisano” holds while it runs (no day's own key). */
const ALL_KEY = '*'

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
  /**
   * An action of the day `date` – one at a time for a day (D946); the toast's „Cofnij” goes by `run`, as before. While „Wszystkie jak zapisano”
   * runs, a click on a day is skipped quietly too (DZ-2: the loop settles that day – never a second close racing it).
   */
  const once = async (date: string, what: () => Promise<{ ok: boolean; why: string | null; code?: ResultCode }>) => {
    if (guard.held(ALL_KEY)) return
    await guard.run(date, () => run(what, true))
  }
  const close = (date: string, how: MorningClose) =>
    once(date, async () => {
      const r = await window.rd.closeDay(date, how)
      // „Cofnij” (D468) undoes the events of this close (their ids, T1081); a refusal is said as the others are.
      if (r.ok) offerUndo(date, how, r.written, run)
      return r
    })
  /**
   * D1074: „Wszystkie jak zapisano (N)” – each open day closed as „Jak zapisano” closes it (the same `closeDay`), one after another in the order
   * of the list; a refusal is said as a single one is and the rest goes on, a call that threw stops it (the folder is not there). One toast, one
   * „Cofnij”: the events of each close it wrote, taken back newest day first, as the single one does (`undoClose`). While an action of a day
   * is saved (its key held until the list is read again), the click is skipped quietly, as a second click on that day is (D946, DZ-2).
   */
  const closeAll = async () => {
    if (days.some((d) => guard.held(d.date))) return
    await guard.run(ALL_KEY, async () => {
      setEditing(null)
      const todo = days.filter((d) => !d.closed).map((d) => d.date)
      const written: Array<{ date: string; ids: string[] }> = []
      let closed = 0
      for (const date of todo) {
        try {
          const r = await window.rd.closeDay(date, 'asWritten')
          if (!r.ok) {
            sayRefused(r)
            continue
          }
          closed++
          if (r.written.length) written.push({ date, ids: r.written })
        } catch (e) {
          toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
          break
        }
      }
      const read = waiters.wait()
      setTick((x) => x + 1)
      await read
      if (!closed) return
      const text = closedAllText(closed, todo.length)
      if (!written.length) return void toast(text)
      undoToast(text, async () => {
        let back = 0
        for (const w of [...written].reverse()) {
          try {
            const r = await window.rd.undoClose(w.date, [...w.ids])
            if (r.ok) back++
            else sayRefused(r)
          } catch (e) {
            toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error')
            break
          }
        }
        setTick((x) => x + 1)
        if (back < written.length) toast(`Cofnięto ${back} z ${countLabel(written.length, 'dnia', 'dni', 'dni')}`)
      })
    })
  }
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

  // The days that wait for a choice (a closed one shows only what came after its close).
  const open = days.filter((d) => !d.closed)
  return (
    <section className="flex flex-col gap-2 rounded-lg border border-line bg-panel px-4 py-3" data-testid="unclosed-days" data-prompt-card="true">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[13px] font-medium">Niezamknięte dni</h2>
        <span className="flex-1" />
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => skipUnclosed(today)} data-testid="unclosed-skip">
          Pomiń
        </button>
      </div>
      {open.length >= 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-accent h-[26px] px-2 text-[12px]" onClick={() => void closeAll()} data-testid="unclosed-all-aswritten">
            Wszystkie jak zapisano ({open.length})
          </button>
        </div>
      )}
      {/* UX-PC-9 (D1000), D1074: the one short sentence of what each choice does – once, above the list (also for one day). */}
      {open.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-[12px] text-muted" data-testid="unclosed-effects">
          {Object.values(CHOICE_EFFECTS).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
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
        // D946: while an action of the day (or „Wszystkie jak zapisano”) is saved and the list read again it looks as ever – a click on it is skipped (`aria-busy` only).
        const held = guard.busy.has(d.date) || guard.busy.has(ALL_KEY)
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
