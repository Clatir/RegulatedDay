/**
 * D1047 – „Zaparkowane: N” under the heading of each day of „Tydzień” and „3 dni” (D1040: the day's list „Zaparkowane”), unfolded with a click: the names
 * with what waits of them; a name dragged onto a column (the pointer's gesture of the sprawy, `weekDropAt`) goes to that day's axis at the hour of the drop
 * – on its own day as the drag from the list of „Dziś” (`dropParked`), to another day as „Przenieś na…” at that hour (a begun one – its rest, T5943).
 * A day gone by takes no drop (said).
 */
import { useState, type CSSProperties } from 'react'
import { blockName, type Names } from '@shared/blockName'
import { ASK_CANCEL_TEXT, parkedDetail, parkedItems } from '@shared/engine/parked'
import type { HorizonDay } from '@shared/engine/week'
import { cx } from '../../components/ui'
import { isSaved } from '../../store/data'
import { toast } from '../../store/ui'
import { usePointerDrag } from '../cases/usePointerDrag'
import { moveDayBlock, patchDayBlock } from '../today/dayActions'
import { dropParked, moveParkedRest } from '../today/parkedActions'
import { parkedName } from '../today/ParkedList'
import { tellMoved } from './weekActions'
import { bandOf, modelOf, PAST_CASE_DROP_TEXT, weekDropAt, type WeekDrop } from './weekCaseDrop'

/** The key of a dragged name: its day and its block. */
const keyOf = (date: string, id: string) => `${date}|${id}`
const split = (key: string): [string, string] => {
  const i = key.indexOf('|')
  return [key.slice(0, i), key.slice(i + 1)]
}

/** A parked block of day `from` dropped on `target` (D1047): its own day – back on the axis at that hour; another day – moved there at that hour. */
export async function dropParkedOnDay(o: { today: string; from: string; id: string; target: WeekDrop; namesOf: (date: string) => Names }): Promise<void> {
  if (o.target.date < o.today) return void toast(PAST_CASE_DROP_TEXT, 'info', 5000)
  const model = await modelOf(o.from)
  if (!model) return
  const it = parkedItems(model.ctx, model.state).find((x) => x.id === o.id)
  if (!it) return void toast('Tego bloku nie ma już w „Zaparkowanych”.')
  const names = o.namesOf(o.from)
  const name = parkedName(it, model.ctx.plan, model.date, names)
  if (o.target.date === o.from) return void (await dropParked(model, it, o.target.minute, name))
  if (it.how === 'begun') return void (await moveParkedRest(model, it, o.target.date, name, o.target.minute))
  if (!it.block) return
  // Not begun: its hour set to the drop's first (the anchor dropped), then moved as „Przenieś na…” moves it – it keeps that hour there.
  let block = it.block
  if (block.startMin !== o.target.minute || block.anchor != null) {
    if (!isSaved(await patchDayBlock(model.date, model.data.dayFile, block, { startMin: o.target.minute, anchor: null }))) return
    block = { ...block, startMin: o.target.minute, anchor: null }
  }
  const r = await moveDayBlock(model.date, null, model.ctx.plan, block, o.target.date, null, true, { name: blockName(block, names), names })
  if (isSaved(r.out) && r.push) tellMoved(r.push)
}

/** The row under the headings of the columns: „Zaparkowane: N” of each day with blocks parked; none at all – nothing. */
export function WeekParkedRow({ days, cols, today, namesOf }: { days: readonly HorizonDay[]; cols: CSSProperties; today: string; namesOf: (date: string) => Names }) {
  const [open, setOpen] = useState<string | null>(null)
  const { drag, grab, started } = usePointerDrag<WeekDrop>(weekDropAt, (key, target) => {
    const [from, id] = split(key)
    void dropParkedOnDay({ today, from, id, target, namesOf })
  })
  if (!days.some((d) => d.parked?.length)) return null
  const held = drag ? split(drag.id) : null
  const heldItem = held ? days.find((d) => d.date === held[0])?.parked?.find((x) => x.id === held[1]) : undefined
  const target = drag?.target ?? null
  const band = target && heldItem ? bandOf(target, heldItem.restMin) : null
  const denied = target != null && target.date < today
  return (
    <div className="mt-1 grid gap-x-1" style={cols} data-testid="week-parked">
      <span />
      {days.map((d) => {
        const list = d.parked ?? []
        if (!list.length) return <span key={d.date} />
        const unfolded = open === d.date
        return (
          <div key={d.date} className="flex min-w-0 flex-col gap-0.5 text-[11.5px]">
            <button type="button" className="truncate rounded border border-line px-1 text-left text-muted hover:text-fg" aria-expanded={unfolded} onClick={() => setOpen(unfolded ? null : d.date)} data-testid={`week-parked-${d.date}`}>
              Zaparkowane: {list.length}
            </button>
            {unfolded &&
              list.map((p) => (
                <span
                  key={p.id}
                  className={cx('cursor-grab truncate rounded bg-panel px-1', d.when === 'past' && 'cursor-default')}
                  // The keyboard's way: the list of „Dziś” (the day's „Zacznij”, „Przenieś na…”, „Odwołaj”) – the names here are the mouse's drag only.
                  title={`${parkedDetail(p)}${p.askCancel ? ` · ${ASK_CANCEL_TEXT}` : ''} – przeciągnij na kolumnę dnia, żeby wrócił na oś`}
                  onPointerDown={(e) => grab(keyOf(d.date, p.id), e)}
                  onClick={() => {
                    if (started.current) started.current = false
                  }}
                  data-testid={`week-parked-item-${p.id}`}
                >
                  {blockName(p.named, namesOf(d.date))}
                  <span className="ml-1 text-muted">{parkedDetail(p)}</span>
                  {p.askCancel && <span className="ml-1 text-warn">{ASK_CANCEL_TEXT}</span>}
                </span>
              ))}
          </div>
        )
      })}
      {band && target && (
        <div
          className={cx('pointer-events-none fixed z-40 overflow-hidden rounded-[3px] border border-dashed', denied ? 'border-rose bg-rose/10' : 'border-lamp bg-lamp/20')}
          style={{ left: band.left, width: band.width, top: band.top, height: band.height }}
          data-testid="week-parked-drop"
          data-date={target.date}
          data-start={target.minute}
          data-denied={denied ? 'true' : undefined}
        />
      )}
    </div>
  )
}
