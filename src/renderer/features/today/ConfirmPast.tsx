/**
 * D655 „Potwierdź minione wg planu” at the line „teraz” of „Dziś”: today's blocks of the plan assumed before now whose planned end passed
 * (`pastToConfirm` – the one rule of the drawing, D641, D644, D647; those not counted in the energy, D648, too) taken as done by their plan in
 * one click, as the ritual's „odbył się” writes it. „▸” opens the list of them – each with its box, checked; one left unchecked stays assumed.
 * One „Cofnij” for all of them (the toast, Ctrl+Z). Only today, with the energy module on (where the tiles are drawn assumed); never on the bar.
 */
import { useEffect, useRef, useState } from 'react'
import { pastToConfirm, type PastToConfirm } from '@shared/engine/confirmPast'
import { countLabel, logicalClock } from '@shared/format'
import { logicalMinuteOf } from '@shared/time/day'
import { atOf } from '@shared/engine/grid'
import { useBusy } from '../../lib/busy'
import { useEscapeLayer } from '../../lib/escape'
import { useOutsidePointer } from '../../lib/outside'
import type { DayModel } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { blockName, type Names } from '../plan/blockView'

export const CONFIRM_PAST_TEXT = 'Potwierdź minione wg planu'
/** „Cofnij” met a block changed since (a start, a correction): it stays as it is. */
export const CONFIRM_PAST_KEPT_TEXT = 'Część bloków zmieniła się od potwierdzenia – zostaje tak, jak jest teraz.'

/** The toast of a confirmation: „Potwierdzono wg planu: 3 bloki”; `skipped` – asked, not offered any more („· 1 bloku nie było już do potwierdzenia”). */
export const confirmedText = (n: number, skipped = 0): string =>
  `Potwierdzono wg planu: ${countLabel(n, 'blok', 'bloki', 'bloków')}${skipped > 0 ? ` · ${countLabel(skipped, 'bloku', 'bloków', 'bloków')} nie było już do potwierdzenia` : ''}`

/** The blocks of `ids` taken as done by their plan (one write of the main process) – with one „Cofnij” in the toast. False – nothing written. */
export async function confirmPast(date: string, ids: readonly string[]): Promise<boolean> {
  const r = await window.rd.confirmPast(date, [...ids])
  if (!r.ok) {
    toast(`Nie potwierdzono: ${r.why ?? 'nie udało się zapisać'}`, 'error')
    return false
  }
  const written = [...r.written]
  undoToast(confirmedText(r.taken.length, r.skipped.length), () => undoConfirmPast(date, written))
  return true
}

/** „Cofnij” of a confirmation: its facts undone; a block changed since stays (said). */
export async function undoConfirmPast(date: string, written: readonly string[]): Promise<boolean> {
  const r = await window.rd.undoConfirmPast(date, [...written])
  if (!r.ok) {
    toast(`Nie cofnięto: ${r.why ?? 'nie udało się zapisać'}`, 'error', 8000)
    return false
  }
  if (r.kept.length) toast(CONFIRM_PAST_KEPT_TEXT, 'info', 6000)
  return true
}

/** What the button offers on the day shown (one rule for whether it stands – `TodayPage` – and for its list): only today, the energy module on. */
export const pastOffered = (model: DayModel, today: string): PastToConfirm[] => (model.date === today && model.energy.enabled ? pastToConfirm(model.state) : [])

export function ConfirmPast({ model, names, offered }: { model: DayModel; names: Names; offered: readonly PastToConfirm[] }) {
  const [open, setOpen] = useState(false)
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set())
  const [busy, run] = useBusy()
  const shown = offered.length > 0
  // Nothing left to confirm: the list and its unchecked boxes go – a new candidate never opens it by itself.
  useEffect(() => {
    if (shown) return
    setOpen(false)
    setOff(new Set())
  }, [shown])
  // The list is a layer while it is open with something in it: Esc and a press beside it close it (as the other windows of the axis).
  const box = useRef<HTMLDivElement>(null)
  useEscapeLayer(open && shown, () => setOpen(false))
  useOutsidePointer(open && shown, box, () => setOpen(false))
  if (!shown) return null
  const ids = offered.map((x) => x.id).filter((id) => !off.has(id))
  const plan = new Map(model.ctx.plan.map((b) => [b.id, b]))
  const hours = (x: { from: number; to: number }) => {
    const at = (k: number) => logicalClock(logicalMinuteOf(model.date, atOf(model.state.grid, k)))
    return `${at(x.from)}–${at(x.to)}`
  }
  const toggle = (id: string, on: boolean) =>
    setOff((was) => {
      const next = new Set(was)
      if (on) next.delete(id)
      else next.add(id)
      return next
    })
  // In the column of the hours (46 px): „✓” says its words in its title and to a reader of the screen; the list, while open, stands over the axis.
  const label = `${CONFIRM_PAST_TEXT}${ids.length !== offered.length ? ` (${ids.length} z ${offered.length})` : ` (${offered.length})`}`
  return (
    <div ref={box} className="relative flex items-center gap-px" data-testid="confirm-past-box">
      <button type="button" className="btn px-1 py-0 text-[11px] leading-[16px]" disabled={busy || !ids.length} onClick={() => void run(() => confirmPast(model.date, ids))} title={label} aria-label={label} data-testid="confirm-past">
        ✓
      </button>
      <button type="button" className="btn px-0.5 py-0 text-[11px] leading-[16px]" aria-expanded={open} aria-label="Lista bloków do potwierdzenia" title="Lista bloków do potwierdzenia" onClick={() => setOpen((o) => !o)} data-testid="confirm-past-more">
        {open ? '▾' : '▸'}
      </button>
      {open && (
        <ul className="absolute top-full left-0 z-40 mt-0.5 flex w-max max-w-[320px] flex-col gap-0.5 rounded-sm border border-line bg-bg px-2 py-1 text-[12px] shadow-lg" data-testid="confirm-past-list">
          <li className="text-muted">{CONFIRM_PAST_TEXT}</li>
          {offered.map((x) => {
            const b = plan.get(x.id)
            return (
              <li key={x.id}>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={!off.has(x.id)} onChange={(e) => toggle(x.id, e.currentTarget.checked)} data-testid={`confirm-past-item-${x.id}`} />
                  <span>{b ? blockName(b, names) : x.id}</span>
                  <span className="num text-muted">
                    {hours(x)}
                    {x.bg ? ' · w tle' : ''}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
