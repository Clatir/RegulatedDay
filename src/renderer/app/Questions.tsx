/**
 * The questions of the queue (spec „Kopie konfliktowe…”, „Edycje …”): a field you changed here was changed elsewhere
 * too, or the record was removed on another computer – never decided quietly. Each one: „Zostaw moje” or „Przyjmij z
 * innego komputera”; „Przyjmij nowsze” answers all of them at once by the time of each change. The two versions are „tutaj” /
 * „tam” – or named by their devices when the question names them (`sides`: every field question on the phone, D836, D884),
 * its buttons too („Zostaw: ten telefon” / „Przyjmij: PC-DOM”, T4654). The phone's window never says „innego komputera” – both
 * versions may be this phone's (its copy and its later save).
 */
import { useEffect, useMemo, useState } from 'react'
import type { EditQuestion } from '@shared/api'
import { countLabel, plural } from '@shared/format'
import { dayFileFrom } from '@shared/model/plan'
import type { RequestRecord } from '@shared/model/requests'
import { Dialog } from '../components/Dialog'
import { useBusy } from '../lib/busy'
import { fieldText, keyOf, valueText } from '../lib/recordText'
import { useCompact } from '../components/compact'
import { reloadData, useData } from '../store/data'
import { historyKeyOfRel, openHistoryOf, toast } from '../store/ui'
import { seriesTitle } from '../features/series/seriesForm'

/** One empty list: a selector must answer the same value for the same state (a new [] each time loops React). */
const NONE: EditQuestion[] = []
const NO_PROBLEMS: string[] = []

/** Records that cannot be read now or are broken (never written over): named, so a change that waits is not a surprise. */
export function ProblemsBanner() {
  const problems = useData((s) => s.view?.problems ?? NO_PROBLEMS)
  const names = useRecordNames()
  if (!problems.length) return null
  // „Historia” by each record that has one (a folder that cannot be listed has none): with its name when there are several.
  const rels = [...new Set(problems.map((p) => p.slice(0, p.indexOf(':'))))].filter((rel) => historyKeyOfRel(rel))
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-rose/40 bg-rose-soft px-4 py-1.5 text-[12px]" data-testid="banner-problems">
      <span>
        Nie mogę teraz odczytać: {[...new Set(problems.map((p) => recordTitle(p.slice(0, p.indexOf(':')), names)))].join(', ')}. Zmiany tych zapisów poczekają; uszkodzony plik przywrócisz z historii.
      </span>
      {rels.map((rel) => (
        <button key={rel} type="button" className="btn" onClick={() => openHistoryOf(rel)} data-testid="problems-history">
          {rels.length > 1 ? `Historia: ${recordTitle(rel, names)}` : 'Historia'}
        </button>
      ))}
    </div>
  )
}

/** The notices of a phone's change kept in the history (D889) already shown in this window: `<rel>@<at>`. */
const keptShown = new Set<string>()

/** The words of a phone's change of a record gone from the data folder, kept in its history (D889). */
export function phoneKeptText(title: string): string {
  return `Zmiana z telefonu: ${title} – tego pliku nie ma w folderze danych (przeniesiony albo usunięty poza RD), więc rekord nie wrócił. Zmiana jest w Historii.`
}

/** D889: a phone's change of a record gone from the data folder went to its history – said once, with „Historia”. */
export function PhoneKeptNotice() {
  const kept = useData((s) => s.view?.phoneKept)
  const names = useRecordNames()
  useEffect(() => {
    for (const k of kept ?? []) {
      const key = `${k.rel}@${k.at}`
      if (keptShown.has(key)) continue
      keptShown.add(key)
      toast(phoneKeptText(recordTitle(k.rel, names)), 'info', 12_000, historyKeyOfRel(k.rel) ? { label: 'Historia', run: () => openHistoryOf(k.rel) } : undefined)
    }
  }, [kept, names])
  return null
}

/** A field question about a block of a day or a template – the banner then offers „Przyjmij nowsze” at once (D1107). */
const blockConflict = (q: EditQuestion): boolean => q.kind === 'conflict' && q.fields.some((f) => f.path.includes('blocks'))

/**
 * „Przyjmij nowsze” (the banner's and the window's): every answer is tried; `onDone` only when all went through (a failure
 * says so – A6-05).
 */
function useTakeNewer(questions: readonly EditQuestion[], onDone?: () => void) {
  const [busy, run] = useBusy()
  const take = () =>
    run(async () => {
      const failed: string[] = []
      const said = new Set<string>()
      for (const { id, choice } of newerChoices(questions)) {
        try {
          const s = await window.rd.resolve(id, choice)
          if (s) said.add(s)
        } catch (e) {
          failed.push(e instanceof Error ? e.message : String(e))
        }
      }
      await reloadData()
      for (const s of said) toast(s, 'info', 8000)
      if (failed.length) toast(`Nie udało się odpowiedzieć na ${countLabel(failed.length, 'pytanie', 'pytania', 'pytań')}: ${failed[0]}`, 'error', 8000)
      else onDone?.()
    })
  return { busy, take: () => void take() }
}

export function QuestionsBanner() {
  const questions = useData((s) => s.view?.questions ?? NONE)
  const [open, setOpen] = useState(false)
  const phone = useCompact()
  const newer = useTakeNewer(questions)
  if (!questions.length) return null
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-lamp/40 bg-lamp-soft px-4 py-2 text-[12.5px]" data-testid="banner-questions">
        <span>{questionsText(questions.length, phone)}</span>
        <button type="button" className="btn" onClick={() => setOpen(true)} data-testid="questions-open">
          Pokaż
        </button>
        {questions.some(blockConflict) && (
          <button type="button" className="btn" disabled={newer.busy} onClick={newer.take} data-testid="banner-newer">
            Przyjmij nowsze
          </button>
        )}
      </div>
      {open && <QuestionsDialog questions={questions} onClose={() => setOpen(false)} />}
    </>
  )
}

function QuestionsDialog({ questions, onClose }: { questions: EditQuestion[]; onClose: () => void }) {
  const rd = useData((s) => s.rd)
  const titles = useRecordNames()
  const answer = async (q: EditQuestion, choice: 'mine' | 'theirs') => {
    try {
      const said = await window.rd.resolve(q.id, choice)
      await reloadData()
      if (said) toast(said, 'info', 8000)
    } catch (e) {
      toast(`Nie udało się: ${e instanceof Error ? e.message : String(e)}`, 'error')
    }
  }
  // The window closes only when every answer went through (A6-05).
  const newer = useTakeNewer(questions, onClose)
  const names = { rd, blockName: () => null }
  const phone = useCompact()
  return (
    <Dialog
      title={phone ? PHONE_QUESTIONS_TITLE : 'Zmiany z innego komputera'}
      onClose={onClose}
      wide
      data-testid="questions"
      actions={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Zamknij
          </button>
          <button type="button" className="btn btn-accent" disabled={newer.busy || !newerChoices(questions).length} onClick={newer.take} data-testid="questions-newer">
            Przyjmij nowsze
          </button>
        </>
      }
    >
      {questions.map((q) => (
        <div key={q.id} className="flex flex-col gap-1.5 rounded-lg border border-line p-3 text-[12.5px]">
          <span className="font-medium">{recordTitle(q.rel, titles)}</span>
          {q.kind === 'removed' && <span>Ten rekord usunięto na innym komputerze, a tutaj go zmieniłeś.</span>}
          {q.kind === 'changed' && <span>{phone ? 'Ten rekord usunąłeś, a w tym czasie go zmieniono.' : 'Ten rekord usunąłeś tutaj, a na innym komputerze go w tym czasie zmieniono.'}</span>}
          {q.kind === 'broken' && <span>Plik jest uszkodzony – przywróć go z historii; Twoja zmiana czeka.</span>}
          {q.kind === 'broken' && historyKeyOfRel(q.rel) && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  onClose()
                  openHistoryOf(q.rel)
                }}
                data-testid="question-history"
              >
                Historia
              </button>
            </div>
          )}
          {(q.kind === 'conflict' || q.kind === 'changed') &&
            q.fields.map((f) => (
              <div key={f.path.join('.')} className="grid grid-cols-[1fr_1fr_1fr] gap-2">
                <span className="text-muted">{fieldText(q.rel, f.path, names, [f.mine, f.theirs])}</span>
                <span>
                  {q.kind === 'changed' ? 'gdy usuwałeś: ' : q.sides ? `${q.sides.mine}: ` : 'tutaj: '}
                  {valueText(keyOf(f.path), f.mine, names, f.path)}
                </span>
                <span>
                  {q.kind === 'changed' ? (q.sides ? `${nowSide(q.sides.theirs)}: ` : 'tam teraz: ') : q.sides ? `${q.sides.theirs}: ` : 'tam: '}
                  {valueText(keyOf(f.path), f.theirs, names, f.path)}
                </span>
              </div>
            ))}
          {q.kind !== 'broken' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" onClick={() => void answer(q, 'mine')}>
                {q.kind === 'removed' ? 'Przywróć z moją zmianą' : q.kind === 'changed' ? 'Usuń mimo to' : q.sides ? `Zostaw: ${q.sides.mine}` : 'Zostaw moje'}
              </button>
              <button type="button" className="btn" onClick={() => void answer(q, 'theirs')}>
                {q.kind === 'removed' ? 'Zostaw usunięty' : q.kind === 'changed' ? 'Zostaw zmieniony' : q.sides ? `Przyjmij: ${q.sides.theirs}` : phone ? 'Przyjmij drugą wersję' : 'Przyjmij z innego komputera'}
              </button>
            </div>
          )}
        </div>
      ))}
    </Dialog>
  )
}

/** The title of the questions' window on the phone (T4654): both versions may be this phone's – no „innego komputera”. */
export const PHONE_QUESTIONS_TITLE = 'Zmiany do rozstrzygnięcia'

/** The side of a removal's question as it is now: „PC-DOM teraz” – a side already marked „(teraz)” (both of one device, T4486) as it is. */
const nowSide = (side: string): string => (side.endsWith('(teraz)') ? side : `${side} teraz`)

/** The banner's sentence with the Polish forms of the number (A6-23); on the phone without „innego komputera” (T4654). */
export function questionsText(n: number, phone = false): string {
  const other = phone ? 'z inną zmianą' : 'ze zmianą z innego komputera'
  return n === 1 ? `Jedna Twoja zmiana spotkała się ${other}.` : `${n} ${plural(n, 'Twoja zmiana spotkała', 'Twoje zmiany spotkały', 'Twoich zmian spotkało')} się ${other}.`
}

/**
 * „Przyjmij nowsze”: each field conflict by the time of the two changes. A record removed elsewhere comes back only by
 * its own „Przywróć z moją zmianą” (T448), and a broken file waits for its restoring – neither is answered here (A6-05).
 */
export function newerChoices(questions: readonly EditQuestion[]): Array<{ id: string; choice: 'mine' | 'theirs' }> {
  return questions.filter((q) => q.kind === 'conflict').map((q) => ({ id: q.id, choice: q.newer ?? (q.theirsAt != null && q.theirsAt > q.at ? 'theirs' : 'mine') }))
}

/**
 * What the records are named by (one for every place that names a record – the banner's text and its „Historia”, the questions, a phone's
 * change kept; IE-2): the tasks and requests now (D383) and a series by its id (`seriesTitle`, IE-1).
 */
export interface RecordNames {
  requests?: readonly Pick<RequestRecord, 'id' | 'kind' | 'title'>[]
  series?: (id: string) => string
}

/** The names of the records from the window's data now – the same in each place `recordTitle` names one. */
export function useRecordNames(): RecordNames {
  const requests = useData((s) => s.requests)
  const series = useData((s) => s.series)
  const rd = useData((s) => s.rd)
  const routines = useData((s) => s.routines)
  const today = useData((s) => s.view?.today ?? '')
  return useMemo(() => ({ requests, series: (id: string) => seriesTitle(series.find((x) => x.id === id), today, { rd, routines, requests }) }), [requests, series, rd, routines, today])
}

/** The record a question is about, named for the interface. */
export function recordTitle(rel: string, names: RecordNames = {}): string {
  const requests = names.requests ?? []
  if (rel === 'rd.json') return 'Ustawienia'
  const m = /^days\/\d{4}\/(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)
  if (m) return `Plan dnia ${dayFileFrom({}, m[1]!).date.split('-').reverse().join('.')}`
  if (rel.startsWith('templates/')) return 'Szablon dnia'
  if (rel.startsWith('schedule/')) return 'Plan wykładów'
  if (rel.startsWith('requests/')) {
    // A task by its title, a request as a request; one that cannot be found (broken, removed) – a sprawa (D383).
    const r = requests.find((x) => rel === `requests/${x.id}.json`)
    return r ? (r.kind === 'task' ? `Zadanie: ${r.title}` : 'Prośba') : 'Sprawa'
  }
  // A series by its block's name (as „Historia” has it), one that cannot be found – „Seria” (DataSection's word, D1042).
  const series = /^series\/(.+)\.json$/.exec(rel)
  if (series) return names.series?.(series[1]!) ?? 'Seria'
  if (rel.startsWith('routines/')) return 'Rutyna'
  if (rel.startsWith('allday/')) return 'Wydarzenie'
  if (rel.startsWith('attachments/')) return 'Załącznik'
  return 'Rekord'
}
