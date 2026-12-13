/**
 * D1040 – the list „Zaparkowane” of a day („Dziś”'s side panel, the phone's fold „Dzień”): every block parked now, begun or not, with what waits of it
 * („reszta 25 min”), „przez Koniec pracy” (D1047), how many times it moved and „Odwołać?” after the third move (D1046). Its actions: „Zacznij” (today – a
 * begun block goes on as the same block), „Przenieś na…”, „Odwołaj”, and on the computer the drag onto the axis (`grab` – the gesture of the sprawy, D384).
 */
import { blockName, type Names } from '@shared/blockName'
import { ASK_CANCEL_TEXT, parkedDetail, parkedItems, restBlockOf, type ParkedItem } from '@shared/engine/parked'
import type { PlanBlock } from '@shared/model/plan'
import { cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import type { DayModel } from '../../store/day'
import type { GrabEvent } from '../cases/usePointerDrag'
import { cancelParked, startParked } from './parkedActions'

/** The name of a block of the list (one outside the plan – „Pracuję”, „Przerwa” – by its category). */
export function parkedName(it: ParkedItem, plan: readonly PlanBlock[], date: string, names: Names): string {
  return blockName(it.block ?? restBlockOf(it, plan, date), names)
}

/** The block „Przenieś na…” opens with: its entry of the plan; one outside the plan – a stand-in of its rest with its id (the window moves the rest, T5943). */
export function parkedMoveBlock(it: ParkedItem, plan: readonly PlanBlock[], date: string): PlanBlock {
  return it.block ?? { ...restBlockOf(it, plan, date), id: it.id }
}

export function ParkedList({ model, names, today, onSelect, onMove, grab, started }: { model: DayModel; names: Names; today: string; onSelect: (id: string) => void; onMove: (b: PlanBlock) => void; grab?: (id: string, e: GrabEvent) => void; started?: { current: boolean } }) {
  const [busy, run] = useBusy()
  const items = parkedItems(model.ctx, model.state)
  if (!items.length) return null
  const isToday = model.date === today
  return (
    <div className="flex flex-col gap-2" data-testid="parked-list" role="list" aria-label="Zaparkowane">
      <h4 className="text-[12px] text-muted">Zaparkowane</h4>
      {items.map((it) => {
        const name = parkedName(it, model.ctx.plan, model.date, names)
        return (
          <div key={it.id} role="listitem" className="flex flex-col gap-0.5" data-testid={`parked-${it.id}`} data-how={it.how} data-ask-cancel={it.askCancel ? 'true' : undefined}>
            {/* The name: a click selects the block, a press past 4 px drags it onto the axis (a `button` would not start the gesture – `ownControl`). */}
            <span
              role="button"
              tabIndex={0}
              className={cx('min-w-0 truncate text-left hover:text-lamp', grab && 'cursor-grab')}
              onClick={() => {
                // The click that follows a drag answers once – never a selection.
                const was = started?.current === true
                if (started) started.current = false
                if (!was && it.block) onSelect(it.id)
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !it.block) return
                e.preventDefault()
                onSelect(it.id)
              }}
              onPointerDown={grab ? (e) => grab(it.id, e) : undefined}
              title={grab ? 'Przeciągnij na oś, żeby wrócił na tę godzinę' : undefined}
              data-testid={`parked-name-${it.id}`}
            >
              {name}
            </span>
            <div className="text-[11.5px] text-muted" data-testid={`parked-detail-${it.id}`}>
              {parkedDetail(it)}
              {it.askCancel && (
                <span className="text-warn" data-testid={`parked-ask-${it.id}`}>
                  {' · '}
                  {ASK_CANCEL_TEXT}
                </span>
              )}
            </div>
            {/* The actions on their own line: the panel is narrow and the phone's fold narrower – three buttons never squeeze the name. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {isToday && (
                <button type="button" className="text-[12px] text-muted hover:text-fg" disabled={busy} onClick={() => void run(() => startParked(model.date, it.id, name))} data-testid={`parked-start-${it.id}`}>
                  Zacznij
                </button>
              )}
              <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => onMove(parkedMoveBlock(it, model.ctx.plan, model.date))} data-testid={`parked-move-${it.id}`}>
                Przenieś na…
              </button>
              <button type="button" className={cx('text-[12px] hover:text-fg', it.askCancel ? 'text-warn' : 'text-muted')} disabled={busy} onClick={() => void run(() => cancelParked(model.date, it.id, name))} data-testid={`parked-cancel-${it.id}`}>
                Odwołaj
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
