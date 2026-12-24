/**
 * Getting up later (spec „Późne wstanie”, D488 – the day's first block moved later): one question that shows at once what it would do – the routines,
 * care and meals moved by the delay, the work shortened or parked so the day fits the boundary again – with „Zastosuj · Nie” (D1113; before it „Tak”
 * opened the proposal). „Zastosuj” makes exactly what is listed, with one „Cofnij”. Asked once a day (the answer is the day's, on every computer).
 */
import { setAsked } from '@shared/data/dayEdits'
import type { LateWake } from '@shared/engine/lateWake'
import { lateWakeShown } from '@shared/engine/lateWakeApply'
import { fixedOverlapText } from '@shared/engine/rigid'
import { durationLabel, logicalClock } from '@shared/format'
import { useHeldBusy } from '../../lib/busy'
import { isSaved } from '../../store/data'
import type { DayModel } from '../../store/day'
import { blockName, type Names } from '../plan/blockView'
import { saveDay } from './dayActions'
import { sayLateWake } from './morningChange'

export function LateWakeCard({ model, lw, names }: { model: DayModel; lw: LateWake; names: Names }) {
  const date = model.date
  // D949 (T5224): saved – the card goes only with the day read again (after the view), so its buttons hold until that read or 5 s.
  const [busy, run] = useHeldBusy([model.data])
  const no = () => run(async () => isSaved(await saveDay(date, model.data.dayFile, (r) => setAsked(r, 'lateWake', 'no'))))
  const changes = lw.shifts.length + lw.shortens.length + lw.parks.length > 0
  return (
    <section className="flex flex-col gap-1.5 rounded-lg border border-lamp/50 bg-lamp-soft px-4 py-3 text-[12.5px]" data-testid="late-wake" data-prompt-card="true">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-[200px] flex-1">
          Wstałeś później? {blockName(lw.first, names)} stoi o {logicalClock(lw.movedMin)}, {durationLabel(lw.delayMin)} później niż w planie.
          {!changes && ' Reszta planu mieści się bez zmian.'}
        </span>
        <span className="flex gap-2">
          {changes && (
            <button type="button" className="btn btn-accent" disabled={busy} onClick={() => void run(() => sayLateWake(date, lateWakeShown(lw)))} data-testid="late-wake-apply">
              Zastosuj
            </button>
          )}
          <button type="button" className="btn" disabled={busy} onClick={() => void no()} data-testid="late-wake-no">
            {changes ? 'Nie' : 'OK'}
          </button>
        </span>
      </div>
      {/* Over the list, not in the question: on the phone the answers stand between the two. */}
      {changes && <p className="text-muted">Po „Zastosuj”:</p>}
      {(changes || lw.passed.length > 0) && (
        <ul className="list-disc pl-5">
          {lw.shifts.map((s) => (
            <li key={s.block.id}>
              {blockName(s.block, names)}: {s.toStartMin === s.block.startMin ? logicalClock(s.toStartMin) : `${logicalClock(s.block.startMin!)} → ${logicalClock(s.toStartMin)}`}
              {s.undo ? ' · start cofnięty (zaczął się sam)' : ''}
              {s.fixedAt != null ? ` · ${fixedOverlapText(s.fixedAt)}` : ''}
            </li>
          ))}
          {lw.shortens.map((s) => (
            <li key={s.block.id}>
              {blockName(s.block, names)} krócej: {durationLabel(s.block.durationMin)} → {durationLabel(s.toMin)}
            </li>
          ))}
          {lw.parks.map((b) => (
            <li key={b.id}>{blockName(b, names)}: zaparkowany – czeka w „Zaparkowanych”</li>
          ))}
          {lw.passed.map((b) => (
            <li key={b.id} className="text-muted">
              {blockName(b, names)} ({logicalClock(b.startMin!)}) minął przed {logicalClock(lw.movedMin)} – do potwierdzenia
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
