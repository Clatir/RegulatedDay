/**
 * D655 „Potwierdź minione wg planu” in the line over the axis of „Dziś”, beside the legend (D664 – the whole words with how many, only while there
 * is something to confirm; it stood as „✓ ▸” at the line „teraz” before): today's blocks of the plan assumed before now whose planned end passed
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
import { reloadData } from '../../store/data'
import type { DayModel } from '../../store/day'
import { useDense } from '../../store/density'
import { toast, undoToast } from '../../store/ui'
import { blockName, type Names } from '../plan/blockView'

export const CONFIRM_PAST_TEXT = 'Potwierdź minione wg planu'
/** „Cofnij” met a block changed since (a start, a correction): it stays as it is. */
export const CONFIRM_PAST_KEPT_TEXT = 'Część bloków zmieniła się od potwierdzenia – zostaje tak, jak jest teraz.'

/** D664: the words of the button – „Potwierdź minione wg planu (3)”, with some unchecked in its list „(2 z 3)”. */
export const confirmPastLabel = (taken: number, offered: number): string => `${CONFIRM_PAST_TEXT} (${taken === offered ? offered : `${taken} z ${offered}`})`

/** D898: the phone's „Gęsta” – „Potwierdź (3)” on the button (the whole words are its name, `aria-label`, and the list's head). */
export const confirmPastShort = (taken: number, offered: number): string => `Potwierdź (${taken === offered ? offered : `${taken} z ${offered}`})`

/** The toast of a confirmation: „Potwierdzono wg planu: 3 bloki”; `skipped` – asked, not offered any more („· 1 bloku nie było już do potwierdzenia”). */
export const confirmedText = (n: number, skipped = 0): string =>
  `Potwierdzono wg planu: ${countLabel(n, 'blok', 'bloki', 'bloków')}${skipped > 0 ? ` · ${countLabel(skipped, 'bloku', 'bloków', 'bloków')} nie było już do potwierdzenia` : ''}`

/** A call of the main process that failed (IPC – no data folder open, a write failed): said in our words, never Electron's (T3197, T3240). */
// Neutral words: no promise of a retry – the call fails as well with no data folder open, where waiting does not help (T3242, as the bar's
// T3241) – and no claim that nothing was written – the log's write takes each event on its own, a part may stand (T3244).
export const CONFIRM_PAST_FAILED_TEXT = 'Nie potwierdzono – sprawdź oś.'
export const UNDO_CONFIRM_PAST_FAILED_TEXT = 'Nie cofnięto – sprawdź oś.'
/** D943: none of them offered any more (begun or confirmed elsewhere) – the axis is read again; no error, nothing for you to put right. */
export const CONFIRM_PAST_GONE_TEXT = 'Tych bloków nie ma już do potwierdzenia – oś jest aktualna.'

/**
 * The blocks of `ids` taken as done by their plan (one write of the main process) – with one „Cofnij” in the toast. False – nothing written.
 * D943: written or already so, the window reads the data again before it answers (as `endBlockAt`, 1.43.0) – a button of `useBusy` waits for
 * the new view. The view only: the model of the day is counted from it later (`useRead` on the stamp), so the button itself holds what it
 * sent until the day offers something else (`ConfirmPast` `sent`, T5209).
 */
export async function confirmPast(date: string, ids: readonly string[]): Promise<boolean> {
  let r: Awaited<ReturnType<typeof window.rd.confirmPast>>
  try {
    r = await window.rd.confirmPast(date, [...ids])
  } catch (e) {
    // Never an unhandled rejection, never Electron's „Error invoking remote method …” in the toast: the error to the console.
    console.warn('„Odbył się wg planu”: zapis nie powiódł się', e)
    toast(CONFIRM_PAST_FAILED_TEXT, 'error')
    return false
  }
  if (!r.ok) {
    if (r.code !== 'gone') {
      toast(`Nie potwierdzono: ${r.why ?? 'nie udało się zapisać'}`, 'error')
      return false
    }
    await reloadData()
    toast(CONFIRM_PAST_GONE_TEXT, 'info')
    return false
  }
  // Nothing taken – each of them happened by its plan already (a second click, another device): as you wanted it, no toast.
  if (r.taken.length) {
    const written = [...r.written]
    undoToast(confirmedText(r.taken.length, r.skipped.length), () => undoConfirmPast(date, written))
  }
  await reloadData()
  return true
}

/** „Cofnij” of a confirmation: its facts undone; a block changed since stays (said). */
export async function undoConfirmPast(date: string, written: readonly string[]): Promise<boolean> {
  let r: Awaited<ReturnType<typeof window.rd.undoConfirmPast>>
  try {
    r = await window.rd.undoConfirmPast(date, [...written])
  } catch (e) {
    console.warn('„Odbył się wg planu”: cofnięcie nie powiodło się', e)
    toast(UNDO_CONFIRM_PAST_FAILED_TEXT, 'error', 8000)
    return false
  }
  if (!r.ok) {
    toast(`Nie cofnięto: ${r.why ?? 'nie udało się zapisać'}`, 'error', 8000)
    return false
  }
  if (r.kept.length) toast(CONFIRM_PAST_KEPT_TEXT, 'info', 6000)
  return true
}

/** What the button offers on the day shown (one rule for whether it stands – `TodayPage` – and for its list): only today, the energy module on. */
export const pastOffered = (model: DayModel, today: string): PastToConfirm[] => (model.date === today && model.energy.enabled ? pastToConfirm(model.state) : [])

/** T5209: the longest the button waits for the day counted again after a write (ms) – it never stays off for good (D72). */
const SENT_HOLD_MS = 5000

export function ConfirmPast({ model, names, offered }: { model: DayModel; names: Names; offered: readonly PastToConfirm[] }) {
  const [open, setOpen] = useState(false)
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set())
  // T5209: the blocks of the last write – while the day still offers any of them (its model counted before the write), the button takes no
  // click: a second one would send the old list, a block left unchecked with it. `holds` – false once `SENT_HOLD_MS` passed (the button free
  // again); the boxes and the list stay until the day offers none of them.
  const [sent, setSent] = useState<{ ids: readonly string[]; holds: boolean } | null>(null)
  const [busy, run] = useBusy()
  const dense = useDense()
  const shown = offered.length > 0
  const offersSent = sent != null && offered.some((x) => sent.ids.includes(x.id))
  const waiting = offersSent && sent.holds
  // Nothing left to confirm: the list and its unchecked boxes go – a new candidate never opens it by itself.
  useEffect(() => {
    if (shown) return
    setOpen(false)
    setOff(new Set())
  }, [shown])
  // Written: once the day offers none of what was sent (counted again) the list closes and its boxes start checked again (D664): what stays
  // offered (one left unchecked, one back after „Cofnij”) is offered whole. After `SENT_HOLD_MS` without it only the button is free again – a
  // box you left unchecked stays so, the list stays open.
  useEffect(() => {
    if (!sent) return
    if (!offersSent) {
      setSent(null)
      setOff(new Set())
      setOpen(false)
      return
    }
    if (!sent.holds) return
    const t = setTimeout(() => setSent((was) => (was === sent ? { ids: sent.ids, holds: false } : was)), SENT_HOLD_MS)
    return () => clearTimeout(t)
  }, [sent, offersSent])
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
  // Written: the button holds until the day is counted again (the effect above closes the list then).
  const confirmAndHold = async (chosen: readonly string[]) => {
    if (await confirmPast(model.date, chosen)) setSent({ ids: chosen, holds: true })
  }
  const toggle = (id: string, on: boolean) =>
    setOff((was) => {
      const next = new Set(was)
      if (on) next.delete(id)
      else next.add(id)
      return next
    })
  // D664: the whole words on the button, with how many it takes (of how many, while some are unchecked); the list, while open, stands over the axis.
  const label = confirmPastLabel(ids.length, offered.length)
  return (
    <div ref={box} className={`relative flex shrink-0 items-center ${dense ? 'gap-2' : 'gap-px'}`} data-testid="confirm-past-box">
      <button type="button" className="btn px-2 py-0 text-[12px] leading-[20px]" disabled={busy || waiting || !ids.length} onClick={() => void run(() => confirmAndHold(ids))} aria-label={dense ? label : undefined} data-testid="confirm-past">
        {dense ? confirmPastShort(ids.length, offered.length) : label}
      </button>
      <button type="button" className="btn px-1 py-0 text-[12px] leading-[20px]" aria-expanded={open} aria-label="Lista bloków do potwierdzenia" title="Lista bloków do potwierdzenia" onClick={() => setOpen((o) => !o)} data-testid="confirm-past-more">
        {open ? '▾' : '▸'}
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-40 mt-0.5 flex w-max max-w-[320px] flex-col gap-0.5 rounded-sm border border-line bg-bg px-2 py-1 text-[12px] shadow-lg" data-testid="confirm-past-list">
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
