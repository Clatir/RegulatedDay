/**
 * The review of the calibration (spec „Kalibracja”, D119): plan against the real time and cost for each category, the
 * proposals approved one by one – „Zatwierdź” takes one in from today (remembered in rd.json: a review opened again shows
 * it done, never offers it twice), „Pomiń” leaves it; the felt cost of the ritual beside each cost. „Zakończ przegląd”
 * marks it done (not proposed again); closing it before leaves it waiting. Nothing pretends a success (T511).
 * D1073: at two or more proposals still unanswered „Zatwierdź wszystkie (N)” stands on top (after an answer „Zatwierdź pozostałe (M)”): it
 * approves each by the very function of its own „Zatwierdź”, one after another, and says „Zatwierdzono N propozycji · Cofnij” in the card;
 * „Cofnij” takes back only what that click approved and is still as it left it (`undoApproved`) – and is on the window's stack (Ctrl+Z) too.
 */
import { useEffect, useState } from 'react'
import type { CalibrationScreen } from '@shared/api'
import { countLabel } from '@shared/format'
import { proposalKey } from '@shared/model/rd'
import { settingsOn, type DayTypeId } from '@shared/model/settings'
import { UNDO_LINE_MS } from '@shared/widget'
import { Dialog } from '../../components/Dialog'
import { useData } from '../../store/data'
import { toast } from '../../store/ui'
import { registerUndo, UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { runUndo } from '../../store/undo'
import { applyCost, applyTime, costPatch, finishReview, undoApproved, type Approved } from './apply'
import { costLine, costTitle, feltLine, timeLines, timeTitle } from './calibrationText'

type Choice = 'approved' | 'skipped'

/** The line „Zatwierdzono N propozycji · Cofnij” of a bulk approval: the proposals it approved, kept for its „Cofnij” (D1073). */
interface BulkLine {
  /** Its change on the window's stack (`runUndo`). */
  id: number
  text: string
  made: Approved[]
  until: number
}

/** „Zatwierdzono 12 propozycji” – the count declined (2–4 propozycje, 5+ propozycji). */
export const bulkApprovedText = (n: number): string => `Zatwierdzono ${countLabel(n, 'propozycję', 'propozycje', 'propozycji')}`

/** The button on top: „Zatwierdź wszystkie (N)”, once something is answered „Zatwierdź pozostałe (M)”; none under two proposals waiting. */
export const bulkApproveLabel = (waiting: number, answered: boolean): string | null => (waiting < 2 ? null : `${answered ? 'Zatwierdź pozostałe' : 'Zatwierdź wszystkie'} (${waiting})`)

export function CalibrationReview({ todayType, initial, onClose }: { todayType: DayTypeId; initial?: CalibrationScreen | null; onClose: () => void }) {
  const { rd, templates } = useData()
  const today = useData((s) => s.view?.today ?? '')
  const [c, setC] = useState<CalibrationScreen | null>(initial ?? null)
  const [failed, setFailed] = useState(false)
  const [choice, setChoice] = useState<Record<string, Choice>>({})
  const [busy, setBusy] = useState(false)
  const [line, setLine] = useState<BulkLine | null>(null)
  // The line whose „Cofnij” runs now – a second click (or Ctrl+Z) meanwhile does nothing.
  const [undoing, setUndoing] = useState<BulkLine | null>(null)
  useEffect(() => {
    if (!line) return
    const t = setTimeout(() => setLine((l) => (l === line ? null : l)), Math.max(0, line.until - Date.now()))
    return () => clearTimeout(t)
  }, [line])
  useEffect(() => {
    if (initial) return
    void window.rd
      .calibration()
      .then(setC)
      .catch(() => setFailed(true))
  }, [initial])
  // The settings now – with every change „od dziś” made today, the approvals of this review among them (a variant's
  // list goes whole: an older list would undo the approval before).
  const settingsNow = () => settingsOn(useData.getState().rd.settings, today, Date.now())
  const run = async (key: string, apply: () => Promise<boolean>) => {
    if (busy) return
    setBusy(true)
    try {
      if (await apply()) setChoice((x) => ({ ...x, [key]: 'approved' }))
      else toast('Nie zapisano – propozycja czeka (szczegóły w poprzednim komunikacie).', 'error', 8000)
    } finally {
      setBusy(false)
    }
  }
  /**
   * Each proposal that still applies (a category or a variant gone has no „Zatwierdź”): its key, whether it is answered, and the save of its own
   * button – the same functions as „Zatwierdź”.
   */
  const entries = (): Array<{ key: string; answered: boolean; apply: (made: Approved[]) => Promise<boolean> }> => {
    if (!c) return []
    const list: Array<{ key: string; apply: (made: Approved[]) => Promise<boolean> }> = []
    for (const p of c.time) list.push({ key: proposalKey('time', p.category), apply: (made) => applyTime(p, useData.getState().templates, today, made) })
    for (const p of c.costs) if (costPatch(settings, p)) list.push({ key: proposalKey('cost', p.category, p.variant), apply: (made) => applyCost(p, settingsNow(), today, todayType, made) })
    return list.map((x) => ({ ...x, answered: c.applied.includes(x.key) || choice[x.key] != null }))
  }
  const approveAll = async () => {
    if (busy) return
    const todo = entries().filter((x) => !x.answered)
    setBusy(true)
    const made: Approved[] = []
    try {
      // One after another, each as its own button would (templates and settings are read in the turn of each save); the first refusal stops – the rest waits.
      for (const x of todo) {
        let ok = false
        try {
          ok = await x.apply(made)
        } catch {
          ok = false
        }
        if (!ok) break
      }
    } finally {
      setBusy(false)
    }
    if (made.length) {
      setChoice((x) => ({ ...x, ...Object.fromEntries(made.map((m) => [m.key, 'approved' as const])) }))
      const bulk: BulkLine = { id: 0, text: bulkApprovedText(made.length), made, until: Date.now() + UNDO_LINE_MS }
      bulk.id = registerUndo({ text: bulk.text, undo: () => takeBack(bulk) })
      setLine(bulk)
    }
    if (made.length < todo.length) toast(`Zatwierdzono ${made.length} z ${todo.length} – reszta czeka (szczegóły w poprzednim komunikacie).`, 'error', 8000)
  }
  /** „Cofnij” of the line: only what that click approved and still is as it left it goes back; what stays is said. */
  const takeBack = async (bulk: BulkLine): Promise<typeof UNDO_DONE | typeof UNDO_KEPT> => {
    if (undoing === bulk) return UNDO_KEPT
    setUndoing(bulk)
    try {
      const r = await undoApproved(bulk.made)
      const back = new Set(r.undone)
      setChoice((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !back.has(k))))
      setC((x) => (x ? { ...x, applied: x.applied.filter((k) => !back.has(k)) } : x))
      setLine(null)
      if (r.kept.length) toast(`Cofnięto ${r.undone.length} z ${bulk.made.length} – ${countLabel(r.kept.length, 'propozycja zmieniona', 'propozycje zmienione', 'propozycji zmienionych')} od tego czasu, ${r.kept.length === 1 ? 'zostaje' : 'zostają'} zatwierdzone.`, 'info', 8000)
      if (!r.forgotten) toast('Zmiany cofnięte, ale przegląd nadal oznacza je jako zatwierdzone (nie zapisało się) – zamknij i otwórz przegląd.', 'error', 8000)
      return r.undone.length ? UNDO_DONE : UNDO_KEPT
    } catch {
      toast('Nie udało się cofnąć zatwierdzenia – spróbuj jeszcze raz.', 'error', 8000)
      return UNDO_KEPT
    } finally {
      setUndoing(null)
    }
  }
  const finish = async () => {
    if (!(await finishReview(today))) return void toast('Przegląd nie zapisał się jako zakończony – spróbuj jeszcze raz.', 'error', 8000)
    toast('Przegląd kalibracji zakończony – zatwierdzone zmiany obowiązują od dziś.', 'success', 8000)
    onClose()
  }
  const buttons = (key: string, apply: () => Promise<boolean>, stale = false) => {
    const state = c?.applied.includes(key) ? 'approved' : choice[key]
    if (state)
      return (
        <span className="text-[12px] text-muted" data-testid={`calibration-${key}-state`}>
          {state === 'approved' ? 'zatwierdzone – od dziś' : 'pominięte'}
        </span>
      )
    if (stale) return <span className="text-[12px] text-muted">kategorii albo wariantu już nie ma – propozycja nie ma zastosowania</span>
    return (
      <span className="flex gap-2">
        <button type="button" className="btn btn-accent h-[26px]" disabled={busy} onClick={() => void run(key, apply)} data-testid={`calibration-${key}-approve`}>
          Zatwierdź
        </button>
        <button type="button" className="btn h-[26px]" onClick={() => setChoice((x) => ({ ...x, [key]: 'skipped' }))} data-testid={`calibration-${key}-skip`}>
          Pomiń
        </button>
      </span>
    )
  }
  const settings = settingsOn(rd.settings, today, Date.now())
  const open = entries()
  const bulkLabel = bulkApproveLabel(open.filter((x) => !x.answered).length, open.some((x) => x.answered))
  return (
    <Dialog
      title="Przegląd kalibracji"
      wide
      onClose={onClose}
      data-testid="calibration-review"
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zamknij – wrócę do niego
          </button>
          <button type="button" className="btn btn-accent" disabled={!c || busy} onClick={() => void finish()} data-testid="calibration-finish">
            Zakończ przegląd
          </button>
        </>
      }
    >
      {failed && <p className="text-[12.5px] text-muted">Kalibracji nie da się teraz policzyć – spróbuj za chwilę.</p>}
      {!c && !failed && <p className="text-[12.5px] text-muted">Liczę propozycje…</p>}
      {c && (
        <>
          <p className="text-[12.5px] text-muted">
            Plan wobec realnego czasu i kosztu z dni okresu kalibracji ({c.period?.days.length ?? 0}). Zatwierdzona propozycja obowiązuje od dziś i nie przelicza dni przeszłych.
          </p>
          {!c.time.length && !c.costs.length && <p className="text-[12.5px]">Za mało danych na propozycje – czasy i koszty zostają, jak są.</p>}
          {bulkLabel && (
            <div className="flex justify-end">
              <button type="button" className="btn btn-accent h-[26px]" disabled={busy} onClick={() => void approveAll()} data-testid="calibration-approve-all">
                {bulkLabel}
              </button>
            </div>
          )}
          {line && (
            <p className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-1.5 text-[12.5px]" data-testid="calibration-bulk-line">
              <span className="flex-1">{line.text}</span>
              <button type="button" className="btn h-[24px] px-2 text-[12px]" disabled={undoing === line} onClick={() => void (runUndo(line.id) || takeBack(line))} data-testid="calibration-bulk-undo">
                Cofnij
              </button>
            </p>
          )}
          {c.time.map((p) => {
            const key = proposalKey('time', p.category)
            return (
              <div key={key} className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2 text-[12.5px]" data-testid={`calibration-${key}`}>
                <span className="font-medium">{timeTitle(p, rd)}</span>
                {timeLines(p, templates).map((l) => (
                  <span key={l} className="text-muted">
                    {l}
                  </span>
                ))}
                <div className="flex justify-end">{buttons(key, () => applyTime(p, useData.getState().templates, today))}</div>
              </div>
            )
          })}
          {c.costs.map((p) => {
            const key = proposalKey('cost', p.category, p.variant)
            return (
              <div key={key} className="flex flex-col gap-1 rounded-lg border border-line px-3 py-2 text-[12.5px]" data-testid={`calibration-${key}`}>
                <span className="font-medium">{costTitle(p, rd, settings)}</span>
                <span>{costLine(p)}</span>
                {feltLine(c.felt, p.category, p.variant != null) && <span className="text-muted">{feltLine(c.felt, p.category, p.variant != null)}</span>}
                <div className="flex justify-end">{buttons(key, () => applyCost(p, settingsNow(), today, todayType), !costPatch(settings, p))}</div>
              </div>
            )
          })}
        </>
      )}
    </Dialog>
  )
}
