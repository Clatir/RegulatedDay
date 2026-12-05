/**
 * What the closing ritual says of „Sprawy” (D383, D384, D402; the main process counts it from the records, T757): the
 * sprawy of „Dziś” left not done (they return to „W tym tygodniu” at 04:00), the questions „Zadanie zrobione?” nobody
 * answered (Tak · Wraca na listę – the same answer the bar takes; from 2 of them „Wszystkie zrobione (N)”, D912), and on Sunday how
 * many wait in „Kiedyś / Może”. Information and shortcuts – it never counts among the rows that wait for a choice.
 */
import { useEffect, useState } from 'react'
import { TASK_ANSWERS, caseName, listOf, type CasesRitual } from '@shared/engine/cases'
import { keptText, skippedText } from '@shared/groupText'
import { personName } from '@shared/model/rd'
import type { RequestRecord } from '@shared/model/requests'
import { useCompact } from '../../components/compact'
import { useNow } from '../../lib/clock'
import { answerTask, moveCase } from '../../store/cases'
import { doneCases, undoGroup, type GroupResult } from '../../store/casesGroup'
import { useData } from '../../store/data'
import { navigate, toast, undoToast } from '../../store/ui'
import { ALL_DONE_FROM, tasksDoneText } from '../ritual/ritualCard'
import { backText, somedayText } from './casesLogic'
import { noteCaseMove } from './doneFrom'

/** The ritual's part for sprawy of a day, read again when the data change and every minute; null until read (or when it fails). */
export function useCasesRitual(date: string): CasesRitual | null {
  const stamp = useData((s) => s.stamp)
  const tick = useNow(60_000)
  const [view, setView] = useState<CasesRitual | null>(null)
  useEffect(() => setView(null), [date])
  useEffect(() => {
    let alive = true
    window.rd
      .casesRitual(date)
      .then((v) => alive && setView(v))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [date, stamp, tick])
  return view
}

/**
 * „Wszystkie zrobione (N)” (D912): „Tak” for every task still asked – the step of one „Tak” (`taskAnswerRaw` „done” is `listedRaw` to
 * „Zrobione”, as `doneStep`), all in one edit (`doneCases`); the phone remembers their lists first (D886, as one „Tak”). Then the message
 * „N zadania zrobione · Cofnij” – a change of the window's stack (Ctrl+Z too); its „Cofnij” takes the answers back (`undoGroup`, what changed
 * since stays and is said). The ones left out say why, as the line of a group change (D72, T5121: „· pominięto 1: zrobiona”); none changed –
 * the same words without „Cofnij”. A refusal is said by the save itself (its toast), as for every group change.
 */
async function allDone(tasks: readonly string[], note: (ids: readonly string[]) => void): Promise<GroupResult> {
  note(tasks)
  const r = await doneCases(tasks)
  if (!r.saved) return r
  const skipped = skippedText(r.skipped.map((x) => x.reason))
  const text = skipped ? `${tasksDoneText(r.changed)} · ${skipped}` : tasksDoneText(r.changed)
  if (r.changed > 0)
    undoToast(
      text,
      async () => {
        const back = await undoGroup(r.undo)
        if (back.kept > 0) toast(keptText(back.kept, 'case'))
        return back
      },
      { redo: true }
    )
  else if (skipped) toast(text)
  return r
}

export function CasesRitualPart({ date }: { date: string }) {
  const rd = useData((s) => s.rd)
  const today = useData((s) => s.view?.today ?? '')
  const c = useCasesRitual(date)
  const compact = useCompact()
  const requests = useData((s) => s.requests)
  // The phone (D886, T4619): „Zrobione” and „Tak” of the ritual remember the list too – the box unchecked in „Zrobione” takes the sprawa back there.
  const noteDone = (r: RequestRecord | undefined) => compact && r && noteCaseMove([{ id: r.id, list: listOf(r, today) }], 'done')
  const noteAll = (ids: readonly string[]) => {
    if (!compact) return
    const of = requests.filter((r) => ids.includes(r.id))
    if (of.length) noteCaseMove(of.map((r) => ({ id: r.id, list: listOf(r, today) })), 'done')
  }
  const [busy, setBusy] = useState(false)
  if (!c) return null
  const person = (id: string | null) => personName(rd, id)
  const someday = c.someday != null && c.someday > 0 ? c.someday : null
  if (!c.back.length && !c.questions.length && someday == null) return null
  const asked = [...new Set(c.questions.map((q) => q.task))]
  const doAll = async () => {
    setBusy(true)
    try {
      await allDone(asked, noteAll)
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="ritual-cases">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-muted">Sprawy:</span>
        {asked.length >= ALL_DONE_FROM && (
          <button type="button" className="btn h-[24px] px-2 text-[12px]" disabled={busy} title="Najpierw odpowiedz na wyjątki („Wraca na listę”) – ten przycisk bierze resztę." onClick={() => void doAll()} data-testid="ritual-tasks-all-done">
            Wszystkie zrobione ({asked.length})
          </button>
        )}
      </div>
      {c.questions.map((q) => (
        <div key={q.id} className="flex flex-wrap items-center gap-1.5 text-[13px]" data-testid="ritual-task-question" data-task={q.task}>
          <span>Zadanie zrobione? „{q.title}”</span>
          {TASK_ANSWERS.map((a) => (
            <button key={a.id} type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void (a.id === 'done' && noteDone(requests.find((r) => r.id === q.task)), answerTask(q.task, a.id))} data-testid={`ritual-task-${a.id}`}>
              {a.label}
            </button>
          ))}
        </div>
      ))}
      {c.back.length > 0 && (
        <div className="flex flex-col gap-1" data-testid="ritual-cases-back">
          <span className="text-[12.5px]">{backText(date >= today)}</span>
          {c.back.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-1.5 pl-3 text-[13px]" data-testid="ritual-case-back" data-case={r.id}>
              <span>{caseName(r, person)}</span>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => void (noteDone(r), moveCase(r.id, 'done'))} data-testid="ritual-case-done">
                Zrobione
              </button>
            </div>
          ))}
        </div>
      )}
      {someday != null && (
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]" data-testid="ritual-someday">
          <span>{somedayText(someday)}</span>
          <button type="button" className="btn h-[24px] px-2 text-[12px]" onClick={() => navigate('requests')} data-testid="ritual-someday-open">
            Przejrzyj
          </button>
        </div>
      )}
    </div>
  )
}
