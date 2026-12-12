/**
 * Historia (spec „Historia: każdy rekord ma historię zmian z przywracaniem”, „Historia zmian i Cofnij po usunięciu dla
 * każdego rekordu”): the records with earlier versions – settings, templates, the plan of lectures, days' plans,
 * requests, routines – also removed ones. A version shows what differs from the record now, in the interface's words
 * (never keys, ids, UTC or milliseconds), and „Przywróć” makes it the record again (an edit: the version replaced goes to
 * the history too). The filter „Usunięte · 30 dni” (N24) lists what was removed in the last 30 days instead – `RemovedList`.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { HistoryRecord, HistoryVersion } from '@shared/api'
import { diffRecords } from '@shared/data/merge'
import { countLabel, plDate, plDateTime } from '@shared/format'
import { personName } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { fold } from '@shared/search'
import { SERIES_MARK } from '@shared/seriesText'
import { FilterBar, useFilters, type FilterOption } from '../../components/FilterBar'
import { useCompact } from '../../components/compact'
import { EmptyState, cx } from '../../components/ui'
import { fieldText, keyOf, valueText } from '../../lib/recordText'
import { useBusy } from '../../lib/busy'
import { rawRecord, reloadData, useData } from '../../store/data'
import { closeToast, takePick, takeFoundPick, toast, useUi } from '../../store/ui'
import { blockName } from '../plan/blockView'
import { seriesBlockOf } from '../series/seriesForm'
import { RemovedList, RemovedToggle } from './RemovedList'
import { REMOVED_ABOUT_TEXT } from './removedText'

const KIND_NAMES: Record<string, string> = { settings: 'Ustawienia', template: 'Szablony', series: 'Serie', schedule: 'Plan wykładów', day: 'Plany dni', request: 'Sprawy', routine: 'Rutyny', allDay: 'Wydarzenia', attachment: 'Załączniki' }
const READ_FAILED_TEXT = 'Nie udało się odczytać historii – spróbuj za chwilę.'
const REASONS: Record<string, string> = { edit: 'przed edycją', delete: 'przed usunięciem', archive: 'przed usunięciem', merge: 'przed scaleniem', conflict: 'wersja z konfliktu', restore: 'przed przywróceniem' }

/** The record chosen, by its key, from the list as it is now – after „Przywróć” no longer „usunięty” (A7-10). */
export const recordKey = (r: { kind: string; id: string }): string => `${r.kind}/${r.id}`
export const chosenRecord = (records: readonly HistoryRecord[] | null, key: string | null): HistoryRecord | null => (key && records?.find((r) => recordKey(r) === key)) || null

export function HistoryPage() {
  // The phone (TEL5, T4262): the list or the record opened from it, one at a time – „‹ Historia” goes back; the versions' changes one under another.
  const compact = useCompact()
  const [records, setRecords] = useState<HistoryRecord[] | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const selected = chosenRecord(records, chosen)
  const stamp = useData((s) => s.stamp)
  const nameOf = useRecordName()
  // UX18 (E7): the kinds to show (`FilterBar`, remembered on this computer) and the words searched in a record's name and kind.
  const [chosenKinds, setChosenKinds] = useFilters('history')
  const [query, setQuery] = useState('')
  // N24: „Usunięte · 30 dni” – the removed things instead of the records with versions (not remembered: Historia opens on versions).
  const [removedOn, setRemovedOn] = useState(false)
  // A read that fails is no „empty” history and no „no versions”: said as it is (UX18) – the screen and a message – and a record picked waits for nothing.
  const [failed, setFailed] = useState(false)
  const failedToast = useRef<number | null>(null)
  useEffect(() => {
    void window.rd
      .historyList()
      .then((r) => {
        if (failedToast.current != null) closeToast(failedToast.current)
        failedToast.current = null
        setFailed(false)
        setRecords(r)
      })
      .catch(() => {
        takePick((x) => x.kind === 'history')
        failedToast.current = toast(READ_FAILED_TEXT, 'error')
        setFailed(true)
      })
  }, [stamp])
  // A record picked by a message („Historia” by a broken file, UX3, A9; „Historia” beside a record, UX18): chosen once the list is read; one without
  // versions – said, never left waiting. The filters and the search are cleared then: the record chosen is never hidden by them.
  const pick = useUi((s) => s.pick)
  useEffect(() => {
    if (!records) return
    const p = takeFoundPick((x) => x.kind === 'history', (x) => !!chosenRecord(records, x.id), 'Ten rekord nie ma jeszcze wersji w historii.')
    if (!p) return
    setChosen(p.id)
    setRemovedOn(false)
    if (chosenKinds.length) setChosenKinds([])
    setQuery('')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `setChosenKinds` is a new function at every render; only a new pick or list matters
  }, [pick, records])
  if (!records) return failed ? <EmptyState why={READ_FAILED_TEXT} /> : <div className="p-6 text-muted">Czytam historię…</div>
  if (!records.length && !removedOn)
    return (
      // The phone (D882, FX-23, T4611): the window has no margin of its own – the toggle stood against the screen's edge.
      <div className={cx('flex flex-col items-center', compact && 'p-3')} data-testid="history-empty">
        <EmptyState why="Historia jest pusta: wersje zapisują się, gdy zmieniasz albo usuwasz plan, szablon, sprawę, rutynę czy ustawienia." />
        <RemovedToggle on={removedOn} set={setRemovedOn} />
      </div>
    )
  // Only the records the list has a name for (the counter, the filters and the list say the same); a day is found by its ISO date too.
  const known = records.filter((r) => KIND_NAMES[r.kind])
  const kinds = [...new Set(known.map((r) => r.kind))]
  const words = fold(query.trim()).text.split(/\s+/).filter(Boolean)
  const found = words.length
    ? known.filter((r) => {
        const text = fold(r.kind === 'day' ? `${nameOf(r)} ${r.id}` : nameOf(r)).text
        return words.every((w) => text.includes(w))
      })
    : known
  const options: FilterOption[] = kinds.map((k) => ({ id: k, label: KIND_NAMES[k]!, count: found.filter((r) => r.kind === k).length }))
  const active = chosenKinds.filter((k) => kinds.includes(k))
  const shown = active.length ? found.filter((r) => active.includes(r.kind)) : found
  return (
    <div className="flex min-h-0 flex-1" data-testid="history" data-opened={compact && selected && !removedOn ? 'true' : undefined}>
      <div className={cx('flex flex-col gap-3 overflow-y-auto p-3', compact ? (selected && !removedOn ? 'hidden' : 'w-full') : 'w-[300px] shrink-0 border-r border-line')} data-testid="history-list">
        <input type="search" className="input" value={query} placeholder="Szukaj w historii" aria-label="Szukaj w historii" onChange={(e) => setQuery(e.currentTarget.value)} data-testid="history-search" />
        <RemovedToggle on={removedOn} set={setRemovedOn} />
        {removedOn && <RemovedList query={query} />}
        {!removedOn && <FilterBar listKey="history" options={options} shown={shown.length} total={known.length} />}
        {!removedOn && !shown.length && (
          <p className="text-[12.5px] text-muted" data-testid="history-none">
            Nic nie pasuje – zmień szukane słowa albo wyczyść filtry.
          </p>
        )}
        {kinds
          .filter((k) => !removedOn && shown.some((r) => r.kind === k))
          .map((k) => (
          <div key={k} className="flex flex-col gap-1">
            <span className="text-[11.5px] text-muted">{KIND_NAMES[k]}</span>
            {shown
              .filter((r) => r.kind === k)
              .map((r) => (
                <button
                  key={recordKey(r)}
                  type="button"
                  onClick={() => setChosen(recordKey(r))}
                  className={cx('flex flex-col rounded-lg border px-2.5 py-1.5 text-left', selected?.id === r.id && selected.kind === r.kind ? 'border-lamp bg-lamp-soft' : 'border-line hover:bg-hover')}
                  data-testid="history-record"
                >
                  <span>{nameOf(r)}</span>
                  <span className="text-[11.5px] text-muted">
                    {countLabel(r.versions, 'wersja', 'wersje', 'wersji')} · {plDateTime(r.last)}
                    {r.exists ? '' : ' · usunięty'}
                  </span>
                </button>
              ))}
          </div>
        ))}
      </div>
      <div className={cx('min-w-0 flex-1 overflow-y-auto', compact ? 'p-3' : 'p-4', compact && (removedOn || !selected) && 'hidden')}>
        {compact && selected && !removedOn && (
          <button type="button" className="btn mb-3" onClick={() => setChosen(null)} data-testid="history-back">
            ‹ Historia
          </button>
        )}
        {removedOn ? <EmptyState why={REMOVED_ABOUT_TEXT} /> : selected ? <Versions key={recordKey(selected)} r={selected} /> : <EmptyState why="Wybierz rekord, żeby zobaczyć jego wcześniejsze wersje." />}
      </div>
    </div>
  )
}

/** The names of the records as the list shows them – also what the search looks in: a function over the data as it is now. */
function useRecordName(): (r: HistoryRecord) => string {
  const { templates, requests, routines, lectures, series, allDay, attachments, rd } = useData()
  const today = useData((s) => s.view?.today ?? '')
  return (r) => {
    if (r.kind === 'settings') return 'Ustawienia wspólne'
    if (r.kind === 'day') return `Plan dnia ${plDate(r.id)}`
    if (r.kind === 'template') return templates.find((t) => t.id === r.id)?.name ?? 'Szablon'
    if (r.kind === 'series') {
      const s = series.find((t) => t.id === r.id)
      // The series by its block's name, as the list in „Szablony” has it.
      return s ? `${SERIES_MARK} ${blockName(seriesBlockOf(s, today), { rd, settings: settingsOn(rd.settings, today), routines, requests })}` : 'Seria'
    }
    if (r.kind === 'routine') return routines.find((t) => t.id === r.id)?.name ?? 'Rutyna'
    if (r.kind === 'allDay') return allDay.find((t) => t.id === r.id)?.title ?? 'Wydarzenie'
    if (r.kind === 'attachment') return attachments.find((t) => t.id === r.id)?.name ?? 'Załącznik'
    if (r.kind === 'schedule') return lectures.find((t) => t.id === r.id)?.name || 'Wykład'
    if (r.kind === 'request') {
      const q = requests.find((t) => t.id === r.id)
      // A task by its title, a request by its person and note (D383).
      return q ? (q.kind === 'task' ? `Zadanie: ${q.title}` : `Prośba: ${personName(rd, q.person)}${q.note ? ` – ${q.note}` : ''}`) : 'Sprawa'
    }
    return 'Rekord'
  }
}

function Versions({ r }: { r: HistoryRecord }) {
  const view = useData((s) => s.view)
  const rd = useData((s) => s.rd)
  const [versions, setVersions] = useState<HistoryVersion[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  const [busy, run] = useBusy()
  // Read again when the record has a new version (a version restored adds „przed przywróceniem”, A7-10) – the list
  // says so – not at every change of the data; a read that fails says so with „Spróbuj ponownie”.
  useEffect(() => {
    let alive = true
    window.rd
      .historyVersions(r.kind, r.id)
      .then((v) => alive && (setVersions(v), setFailed(false)))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [r.kind, r.id, r.versions, r.last, tries])
  const current = r.rel ? rawRecord(r.rel) : null
  const [currentDay, setCurrentDay] = useState<Record<string, unknown> | null>(null)
  useEffect(() => {
    if (r.kind !== 'day') return
    let alive = true
    window.rd
      .dayFiles([r.id])
      .then((f) => alive && setCurrentDay(f[r.id] ?? null))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [r.kind, r.id, r.versions, r.last, tries])
  const now = r.kind === 'day' ? currentDay : current
  const names = useMemo(() => ({ rd }), [rd])
  const computer = (id: string) => view?.computers.find((c) => c.id === id)?.name ?? 'inny komputer'
  // One restore at a time (a double click restores once); the list read again brings the new version.
  const restore = (v: HistoryVersion) =>
    run(async () => {
      try {
        await window.rd.historyRestore(r.kind, r.id, v.file)
        await reloadData()
        toast('Wersja przywrócona.', 'success')
      } catch (e) {
        toast(`Nie przywrócono: ${e instanceof Error ? e.message : String(e)}`, 'error')
      }
    })
  if (!versions)
    return failed ? (
      <div className="flex items-center gap-2 text-[12.5px]" data-testid="history-failed">
        <span className="text-muted">Nie da się teraz odczytać wersji.</span>
        <button type="button" className="btn" onClick={() => setTries((x) => x + 1)}>
          Spróbuj ponownie
        </button>
      </div>
    ) : (
      <div className="text-muted">Czytam wersje…</div>
    )
  return (
    <div className="flex max-w-[820px] flex-col gap-3" data-testid="history-versions">
      {!r.exists && <p className="rounded-lg border border-rose/40 bg-rose-soft px-3 py-2 text-[12.5px]">Ten rekord jest usunięty – przywrócenie wersji tworzy go od nowa.</p>}
      {versions.map((v) => {
        const changes = now && v.record && typeof v.record === 'object' ? diffRecords(now, v.record).slice(0, 30) : []
        return (
          <div key={v.file} className="flex flex-col gap-1.5 rounded-lg border border-line bg-panel p-3 text-[12.5px]" data-testid="history-version">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{plDateTime(v.savedAt)}</span>
              <span className="text-muted">
                {REASONS[v.reason] ?? 'wersja'} · {computer(v.savedBy)}
              </span>
              <span className="flex-1" />
              <button type="button" className="btn" disabled={busy} onClick={() => void restore(v)} data-testid="history-restore">
                Przywróć tę wersję
              </button>
            </div>
            {now ? (
              changes.length ? (
                <ul className="flex flex-col gap-0.5">
                  {changes.map((c) => (
                    <li key={c.path.join('.')} className="grid grid-cols-[minmax(0,1.2fr)_1fr_1fr] gap-2 phone:grid-cols-1 phone:gap-0.5">
                      <span className="text-muted">{fieldText(r.rel ?? '', c.path, names, [c.before, c.after])}</span>
                      <span>teraz: {valueText(keyOf(c.path), c.before, names, c.path)}</span>
                      <span>w tej wersji: {valueText(keyOf(c.path), c.after, names, c.path)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="text-muted">Tak samo jak teraz.</span>
              )
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
