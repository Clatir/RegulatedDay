/**
 * Plan wykładów (spec „Plan wykładów to cykliczne bloki stałe”): a weekday, an hour, the dates of the semester, the
 * dates without the lecture and the computer that records it. Each series is a record (schedule/<id>.json); removing
 * one has „Cofnij” for 10 s. D1105: „Skopiuj wykład” – all of one but its name; a new one takes the semester's dates of the one before.
 */
import { useEffect, useState } from 'react'
import { paths } from '@shared/data/paths'
import { plDate } from '@shared/format'
import { lectureJson } from '@shared/model/defaults'
import { newId } from '@shared/model/ids'
import type { LectureSeries } from '@shared/model/plan'
import { recorderChoices } from '@shared/sync/presence'
import { Choice, DateField, DurationField, EndField, TextField, TimeField } from '../../components/fields'
import { Section } from '../../components/ui'
import { saveRecord, tryRemoveRecord, updateRecord, useData } from '../../store/data'
import { undoToast } from '../../store/ui'
import { useBusy } from '../../lib/busy'

const WEEKDAY_NAMES = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']

/** D1105: the semester a new lecture takes – of the one that ends last and has not ended yet; none – today alone. */
export function semesterOf(lectures: readonly LectureSeries[], today: string): { from: string; to: string } {
  const last = lectures.filter((l) => !l.archived && l.to >= today).sort((a, b) => (a.to < b.to ? 1 : -1))[0]
  return last ? { from: last.from, to: last.to } : { from: today, to: today }
}

export function LecturesSection() {
  const lectures = useData((s) => s.lectures)
  const today = useData((s) => s.view?.today ?? '')
  const [busy, run] = useBusy()
  // D1105: a copy just made – the cursor in its name (once its row is there).
  const [naming, setNaming] = useState<string | null>(null)
  useEffect(() => {
    if (!naming) return
    const field = document.querySelector<HTMLInputElement>(`[data-lecture="${CSS.escape(naming)}"] input[aria-label="Nazwa wykładu"]`)
    if (!field) return
    field.scrollIntoView({ block: 'center' })
    field.focus({ preventScroll: true })
    setNaming(null)
  }, [naming, lectures])
  // One new lecture per click, however quick the second one (A7-14).
  const make = (l: Omit<LectureSeries, 'id'>) =>
    void run(async () => {
      const id = newId()
      await saveRecord(paths.record('schedule', id), null, lectureJson({ ...l, id }))
      setNaming(id)
    })
  const add = () => make({ name: '', categoryId: 'wyklad', variantId: null, weekday: 1, startMin: 18 * 60, durationMin: 90, ...semesterOf(lectures, today), exceptions: [], recorder: null, background: null, archived: false })
  return (
    <Section title="Plan wykładów" data-testid="settings-lectures">
      {lectures.filter((l) => !l.archived).map((l) => (
        <Lecture key={l.id} l={l} today={today} busy={busy} onCopy={() => make({ ...l, name: '' })} />
      ))}
      <button type="button" className="btn self-start" disabled={busy} onClick={add} data-testid="lecture-new">
        + Wykład
      </button>
    </Section>
  )
}

function Lecture({ l, today, busy, onCopy }: { l: LectureSeries; today: string; busy: boolean; onCopy: () => void }) {
  const view = useData((s) => s.view)
  const computers = view?.computers ?? []
  const rel = paths.record('schedule', l.id)
  const [ex, setEx] = useState<string | null>(null)
  // Over the record as it is in the change's turn (T517).
  const set = (patch: Partial<LectureSeries>) => void updateRecord(rel, (raw) => ({ ...raw, ...patch }))
  const remove = async () => {
    const { saved, before } = await tryRemoveRecord(rel)
    if (saved) undoToast(`Usunięty wykład: ${l.name || 'bez nazwy'}`, () => saveRecord(rel, null, before), { redo: true })
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line p-2.5" data-testid="lecture-row" data-lecture={l.id}>
      <div className="flex flex-wrap items-center gap-2">
        <TextField value={l.name} onCommit={(name) => set({ name })} placeholder="nazwa" shellClassName="w-[200px]" aria-label="Nazwa wykładu" />
        <Choice
          value={l.categoryId}
          options={[
            { value: 'wyklad', label: 'Wykład online (nagrywanie)' },
            { value: 'zajecia-zdalne', label: 'Zajęcia zdalne' }
          ]}
          onChange={(categoryId) => set({ categoryId })}
          className="w-[210px]"
          aria-label="Rodzaj"
        />
        {/* D816: no phone to choose (one chosen before stays shown). */}
        <Choice value={l.recorder ?? '-'} options={[{ value: '-', label: 'nagrywa: nie wskazano' }, ...recorderChoices(computers, l.recorder ?? null).map((c) => ({ value: c.id, label: `nagrywa: ${c.name}` }))]} onChange={(v) => set({ recorder: v === '-' ? null : v })} className="w-[200px]" aria-label="Komputer nagrywający" />
        <span className="flex-1" />
        <button type="button" className="btn text-[12px]" disabled={busy} onClick={onCopy} data-testid="lecture-copy">
          Skopiuj wykład
        </button>
        <button type="button" className="text-[12px] text-muted hover:text-rose" onClick={() => void remove()}>
          Usuń
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Choice value={String(l.weekday)} options={WEEKDAY_NAMES.map((n, i) => ({ value: String(i + 1), label: n }))} onChange={(v) => set({ weekday: Number(v) })} className="w-[140px]" aria-label="Dzień tygodnia" />
        <TimeField value={l.startMin} onCommit={(startMin) => set({ startMin })} shellClassName="w-[76px]" aria-label="Godzina" />
        <span className="text-muted">koniec</span>
        <EndField startMin={l.startMin} durationMin={l.durationMin} onCommit={(durationMin) => set({ durationMin })} shellClassName="w-[76px]" aria-label="Godzina końca" data-testid="lecture-end" />
        <DurationField value={l.durationMin} onCommit={(durationMin) => set({ durationMin })} shellClassName="w-[96px]" aria-label="Długość" />
        <span className="text-muted">od</span>
        <DateField today={today} value={l.from} onCommit={(from) => set({ from })} shellClassName="w-[110px]" aria-label="Od" />
        <span className="text-muted">do</span>
        <DateField today={today} value={l.to} onCommit={(to) => set({ to })} shellClassName="w-[110px]" aria-label="Do" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
        <span className="text-muted">Bez wykładu:</span>
        {l.exceptions.map((d) => (
          <span key={d} className="chip">
            {plDate(d)}
            <button type="button" className="ml-1 hover:text-rose" onClick={() => set({ exceptions: l.exceptions.filter((x) => x !== d) })} aria-label={`Usuń wyjątek ${plDate(d)}`}>
              ×
            </button>
          </span>
        ))}
        <DateField
          today={today}
          value={ex}
          onCommit={(d) => {
            setEx(null)
            set({ exceptions: [...new Set([...l.exceptions, d])].sort() })
          }}
          shellClassName="w-[110px]"
          placeholder="+ data"
          aria-label="Dodaj wyjątek"
        />
      </div>
    </div>
  )
}
