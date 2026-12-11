/**
 * Rutyny (spec „Rutyna”): a sequence of steps with the time of each, in two versions – the usual one and one for worse
 * days. You set the order here; the app never changes it, at most it moves the whole routine in time. A block of the
 * plan points at its routine (the panel of a block of the „Rutyny” category). Ctrl+N makes a new routine. D512: the routine's own cost
 * of the whole block (D695) – the label and window of a tile's cost (`TileCost`), or none („jak podkategoria”); the field and its save are those of ✎
 * (`routineCost.tsx`): a begun block of the routine counts the new cost from now on (D514, T1430).
 */
import { useEffect, useMemo, useState } from 'react'
import { paths } from '@shared/data/paths'
import { routineKey } from '@shared/engine/costWizard'
import { durationLabel } from '@shared/format'
import { newId } from '@shared/model/ids'
import { ROUTINE_SCHEMA, routineFrom, routineMinutes, type Routine, type RoutineVersion } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'
import { useCompact } from '../../components/compact'
import { TextField } from '../../components/fields'
import { HistoryButton } from '../../components/HistoryButton'
import { EmptyState, Toggle, cx } from '../../components/ui'
import { ROUTINE_NO_ENERGY_TEXT, RoutineCostField, saveRoutineRecord } from './routineCost'
import { RoutineSteps } from './RoutineSteps'
import { routineUses, usesText } from './routineUses'
import { THING_KINDS_HINT } from '../../lib/thingKinds'
import { blockName } from '../plan/blockView'
import { seriesBlockOf } from '../series/seriesForm'
import { saveRecord, tryRemoveRecord, updateRecord, useData } from '../../store/data'
import { useBusy } from '../../lib/busy'
import { useNewShortcut } from '../../lib/escape'
import { removeTarget, useDeleteResolver } from '../../lib/deleteKey'
import { takeFoundPick, undoToast, useUi } from '../../store/ui'
import { REGEN_AFTER_NAME, RegenAfterChoice } from '../plan/RegenAfterField'

/** The routine leaves (with „Cofnij”): the one code of „Usuń” and of Del (D462). */
async function removeRoutine(routine: Routine): Promise<boolean> {
  const rel = paths.record('routine', routine.id)
  const { saved, before } = await tryRemoveRecord(rel)
  if (!saved) return false
  undoToast(`Usunięta rutyna: ${routine.name}`, () => saveRecord(rel, null, before), { redo: true })
  return true
}

export function RoutinesPage() {
  // The phone (TEL5, T4261): the list or the routine opened from it, one at a time – „‹ Rutyny” goes back.
  const compact = useCompact()
  const routines = useData((s) => s.routines)
  const [selected, setSelected] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [busy, run] = useBusy()
  const create = () =>
    // One at a time (A5): a second click or Ctrl+N while this still saves would make a second routine.
    run(async () => {
      const id = newId()
      await saveRecord(paths.record('routine', id), null, { schema: ROUTINE_SCHEMA, id, name: 'Nowa rutyna', normal: [{ id: newId(10), name: '', min: 5 }], worse: [], archived: false })
      setSelected(id)
    })
  useNewShortcut(() => void create())
  // A routine picked in the search (Ctrl K): open for editing once (an archived one shows with the archive).
  const pick = useUi((s) => s.pick)
  useEffect(() => {
    const p = takeFoundPick((x) => x.kind === 'routine', (x) => routines.some((r) => r.id === x.id), 'Tej rutyny nie ma już.')
    if (!p) return
    setSelected(p.id)
    if (routines.find((r) => r.id === p.id)?.archived) setShowArchived(true)
  }, [pick, routines])
  const list = routines.filter((r) => showArchived || !r.archived).sort((a, b) => a.name.localeCompare(b.name, 'pl'))
  const current = routines.find((r) => r.id === selected) ?? null
  // D462: Del on the selected routine (its row of the list, clicked) removes it, as „Usuń” does; a row only focused (Tab) is
  // not selected – nothing.
  const targetOf = (r: Routine) => removeTarget(r.name, async () => void ((await removeRoutine(r)) && setSelected((now) => (now === r.id ? null : now))))
  useDeleteResolver('routine', (id) => {
    const r = id === selected ? routines.find((x) => x.id === id) : undefined
    return r ? targetOf(r) : null
  })
  return (
    <div className="flex min-h-0 flex-1" data-testid="routines" data-opened={compact && current ? 'true' : undefined}>
      <div className={cx('flex flex-col gap-2 p-3', compact ? (current ? 'hidden' : 'w-full') : 'w-[280px] shrink-0 border-r border-line')} data-testid="routines-list">
        <button type="button" className="btn btn-accent" onClick={() => void create()} disabled={busy} data-testid="routine-new">
          + Rutyna
        </button>
        {list.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelected(r.id)}
            data-del={`routine:${r.id}`}
            className={cx('flex flex-col rounded-lg border px-2.5 py-1.5 text-left', selected === r.id ? 'border-lamp bg-lamp-soft' : 'border-line hover:bg-hover', r.archived && 'border-dashed text-muted')}
            data-testid="routine-item"
          >
            <span>{r.name}</span>
            <span className="text-[11.5px] text-muted">
              <span className="num">{durationLabel(routineMinutes(r))}</span>
              {r.worse.length ? (
                <>
                  {' · na gorsze dni '}
                  <span className="num">{durationLabel(routineMinutes(r, 'worse'))}</span>
                </>
              ) : (
                ''
              )}
              {r.archived ? ' · w archiwum' : ''}
            </span>
          </button>
        ))}
        {routines.some((r) => r.archived) && (
          <button type="button" className="text-left text-[12px] text-muted hover:text-fg" onClick={() => setShowArchived(!showArchived)}>
            {showArchived ? 'Ukryj archiwum' : 'Pokaż archiwum'}
          </button>
        )}
      </div>
      <div className={cx('min-w-0 flex-1 overflow-y-auto', compact ? 'p-3' : 'p-4', compact && !current && 'hidden')}>
        {compact && current && (
          <button type="button" className="btn mb-3" onClick={() => setSelected(null)} data-testid="routines-back">
            ‹ Rutyny
          </button>
        )}
        {current ? <Editor routine={current} onRemoved={() => setSelected(null)} /> : <EmptyState why={routines.length ? 'Wybierz rutynę z listy.' : `Nie ma jeszcze rutyn (np. poranna: woda, karmienie kota, prysznic). ${THING_KINDS_HINT}`} action={{ label: '+ Rutyna', run: () => void create() }} />}
      </div>
    </div>
  )
}

function Editor({ routine, onRemoved }: { routine: Routine; onRemoved: () => void }) {
  const compact = useCompact()
  const rel = paths.record('routine', routine.id)
  const rd = useData((s) => s.rd)
  const today = useData((s) => s.view?.today ?? '')
  const templates = useData((s) => s.templates)
  const series = useData((s) => s.series)
  const requests = useData((s) => s.requests)
  const routines = useData((s) => s.routines)
  const categories = useMemo(() => settingsOn(rd.settings, today).categories, [rd.settings, today])
  // F9: where the routine is used – the templates and series whose blocks point at it.
  const used = useMemo(() => {
    const names = { rd, settings: settingsOn(rd.settings, today), routines, requests }
    return usesText(routineUses(routine.id, templates, series, (s) => blockName(seriesBlockOf(s, today), names), today))
  }, [routine.id, templates, series, rd, today, routines, requests])
  /** The routine changed by `fn` from what it is when the change's turn comes (A6-01). */
  const change = (fn: (r: Routine) => Partial<Routine>) =>
    void updateRecord(rel, (raw) => {
      const r = routineFrom(raw)
      return r ? { ...raw, ...fn(r) } : raw
    })
  const save = (patch: Partial<Routine>) => change(() => patch)
  const remove = async () => {
    if (await removeRoutine(routine)) onRemoved()
  }
  return (
    <div className="flex max-w-[860px] flex-col gap-4" data-testid="routine-editor">
      <div className="flex flex-wrap items-center gap-2">
        <TextField value={routine.name} onCommit={(name) => save({ name })} required max={80} shellClassName="max-w-[320px]" className="text-[14px]" aria-label="Nazwa rutyny" data-testid="routine-name" />
        <span className="flex-1" />
        <HistoryButton rel={rel} />
        <button type="button" className="btn" onClick={() => save({ archived: !routine.archived })}>
          {routine.archived ? 'Przywróć z archiwum' : 'Archiwizuj'}
        </button>
        <button type="button" className="btn" onClick={() => void remove()} data-testid="routine-remove">
          Usuń
        </button>
      </div>
      {/* D512: the routine's own cost (null – „jak podkategoria”) over the record as it is when the change's turn comes; what became of it. */}
      <RoutineCostField id={`routine:${routine.id}`} costs={routine.costs ?? null} categories={categories} scale={routine.archived ? undefined : () => ({ target: { kind: 'item', key: routineKey(routine.id) } })} onChange={async (costs) => (await saveRoutineRecord(routine.id, { costs })).answer} />
      {/* D648: its blocks not begun in the background count in no energy (the record at once – a routine has no dates). */}
      <Toggle checked={routine.noEnergy === true} onChange={(v) => void saveRoutineRecord(routine.id, { noEnergy: v })} label={ROUTINE_NO_ENERGY_TEXT} data-testid="routine-no-energy" />
      {/* D711, D712: „Regeneracja po bloku” of its blocks without one of their own („auto” – as their subcategory; the record at once). */}
      <span className="flex items-center gap-2 text-[12.5px]">
        {REGEN_AFTER_NAME}:
        <RegenAfterChoice value={routine.regenAfter ?? 'auto'} onChange={(v) => void saveRoutineRecord(routine.id, { regenAfter: v === 'auto' ? undefined : v })} testId="routine-regen-after" />
      </span>
      <div className={cx('grid gap-4', compact ? 'grid-cols-1' : 'grid-cols-2')}>
        {(['normal', 'worse'] as RoutineVersion[]).map((v) => (
          <RoutineSteps key={v} version={v} steps={routine[v]} onChange={(fn) => change((r) => ({ [v]: fn(r[v]) }))} />
        ))}
      </div>
      <p className="text-[12px] text-muted" data-testid="routine-used">
        {used}
      </p>
      <p className="text-[12px] text-muted">Kroki odhaczasz po powrocie do komputera – w pasku („✓ Wszystkie · Kroki ▸ · gorsze dni”) albo na karcie w „Dziś”; tam jednym kliknięciem wybierasz też wersję. Wersja na gorsze dni bez kroków znaczy: jak zwykła.</p>
    </div>
  )
}
