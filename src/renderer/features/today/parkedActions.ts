/**
 * D1040 – the actions of the list „Zaparkowane” („Dziś”'s side panel, the phone's fold „Dzień”, „Tydzień”, the ritual's „Inny dzień”): „Zacznij” (a block
 * not begun – its start; a begun one goes on, the same block), the drag back onto the axis (a block not begun – its hour in the day's file, then off the list;
 * a begun one – paused at the place of the drop, with its rest), „Przenieś na…” of a begun block's rest (`moveParkedRest` – a block of that day, T5943),
 * „Odwołaj”. Each written action has „Cofnij” in its toast – the undo of what its write answered (`undoParked`, T5945); the move of a rest – of both days
 * it wrote (`tellMoved`).
 */
import type { TimerIn, TimerResult } from '@shared/api'
import { costText } from '@shared/costText'
import { moveRest, type ParkedItem } from '@shared/engine/parked'
import { paths } from '@shared/data/paths'
import { logicalClock } from '@shared/format'
import type { PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { dayFilesNow, editOf, isSaved, reloadData, trySaveWith, withOwner } from '../../store/data'
import type { DayModel } from '../../store/day'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { toast, undoToast } from '../../store/ui'
import { movedDay, type WeekPushedDay } from '../../store/weekPush'
import { tellMoved } from '../week/weekActions'
import { patchDayBlock } from './dayActions'

/** A write of the list that never reached the main process (IPC): our words. */
export const PARKED_FAILED_TEXT = 'Nie zapisano – sprawdź listę „Zaparkowane”.'

/** The words of the toast of each action (with „Cofnij”). */
export const parkedLine = {
  start: (name: string) => `Zaczęto: ${name} – z „Zaparkowanych”`,
  cancel: (name: string) => `Odwołano: ${name}`,
  drop: (name: string, minute: number) => `${name} wraca na oś o ${logicalClock(minute)}`,
  /** „Przenieś na…” of a begun block: the name its rest goes by in the words of the move (`tellMoved` – „Przeniesiono: <nazwa> (reszta) na <dzień>”). */
  restName: (name: string) => `${name} (reszta)`
} as const

/** A click of the timer for the list on day `date`: a cost asked – the toast's „Potwierdź”; written – the data read again, the toast with „Cofnij”. True – written. */
async function parkedTimer(date: string, act: TimerIn, line: string): Promise<boolean> {
  let r: TimerResult
  try {
    r = await window.rd.timer({ ...act, day: date })
  } catch (e) {
    console.warn(`okno: zaparkowane ${act.a}`, e)
    toast(PARKED_FAILED_TEXT, 'error', 8000)
    return false
  }
  if (r.confirm) {
    toast(costText('Start', r.confirm), 'info', 10_000, { label: 'Potwierdź', run: () => void parkedTimer(date, { ...act, confirm: true }, line) })
    return false
  }
  if (!r.ok) {
    toast(r.why ?? PARKED_FAILED_TEXT, r.why ? 'info' : 'error', 8000)
    return false
  }
  await reloadData()
  const ids = r.wrote?.ids ?? []
  if (ids.length) undoToast(line, () => undoAnswer(date, ids))
  return true
}

/**
 * „Cofnij” of an action of the list (T5945): its events undone, as the bar's „Cofnij” of a click is judged (`parkedUndoEvents`); refused – said. The answer
 * is the stack's (cofanie.md): `UNDO_DONE` – taken back by the main process's writes, `UNDO_KEPT` – the call failed, the change stays for another try,
 * nothing – refused (said).
 */
async function undoAnswer(date: string, ids: readonly string[]): Promise<typeof UNDO_DONE | typeof UNDO_KEPT | undefined> {
  let r: TimerResult
  try {
    r = await window.rd.timer({ a: 'undoParked', ids: [...ids], day: date })
  } catch (e) {
    console.warn('okno: cofnięcie akcji zaparkowanych', e)
    toast(PARKED_FAILED_TEXT, 'error', 8000)
    return UNDO_KEPT
  }
  if (!r.ok) toast(r.why ?? PARKED_FAILED_TEXT, 'info', 8000)
  await reloadData()
  return r.ok ? UNDO_DONE : undefined
}

/** True – the actions of `ids` taken back. */
export async function undoParked(date: string, ids: readonly string[]): Promise<boolean> {
  return (await undoAnswer(date, ids)) === UNDO_DONE
}

/** „Zacznij” of a block of the list (D1040): a begun one goes on as the same block (its runs, its cost – one block), one not begun begins. */
export const startParked = (date: string, id: string, name: string): Promise<boolean> => parkedTimer(date, { a: 'start', block: id }, parkedLine.start(name))

/** „Odwołaj” of a block of the list: off the list (a begun one – its rest not done, what ran stays). */
export const cancelParked = (date: string, id: string, name: string): Promise<boolean> => parkedTimer(date, { a: 'cancel', block: id }, parkedLine.cancel(name))

/**
 * A block of the list dropped on the axis of its day at logical minute `minute` (D1040): a begun one waits paused there with its rest (`unpark` with the
 * place); one not begun – its hour in the day's file first (the anchor dropped – it stands where you put it), then off the list. Its „Cofnij” puts it back
 * on the list (the hour in the file stays as the drop left it – the block waits parked anyway).
 */
export async function dropParked(model: DayModel, item: Pick<ParkedItem, 'id' | 'how' | 'block'>, minute: number, name: string): Promise<boolean> {
  const line = parkedLine.drop(name, minute)
  if (item.how === 'begun') return parkedTimer(model.date, { a: 'unpark', block: item.id, place: placeLogical(model.date, minute) }, line)
  if (item.block && (item.block.startMin !== minute || item.block.anchor != null)) {
    const out = await patchDayBlock(model.date, model.data.dayFile, item.block, { startMin: minute, anchor: null })
    if (!isSaved(out)) return false
  }
  return parkedTimer(model.date, { a: 'unpark', block: item.id }, line)
}

/**
 * „Przenieś na…” of a begun block of the list (D1040, T5943): its rest as a block of day `to` (a new id – the begun block stays on its day with its runs; one
 * move more), the source marks it gone there (`restMoved`) – one edit of both days, the target first (as `moveDayBlock`). Said as every move to another day
 * („Przeniesiono: <nazwa> (reszta) na <dzień> · Cofnij” – `tellMoved`): its „Cofnij” takes both days back or neither (D417 – `undoWeekPush`; the rest's block
 * moved or changed there since – both stay).
 */
export async function moveParkedRest(model: DayModel, item: ParkedItem, to: string, name: string, at?: number): Promise<boolean> {
  const from = model.date
  let rest: PlanBlock | null = null
  const days: WeekPushedDay[] = []
  const out = await trySaveWith(async () => {
    const now = await dayFilesNow([from, to], (d) => (d === from ? model.data.dayFile : null))
    const before = { source: now[from] ?? null, target: now[to] ?? null }
    const r = moveRest(before.source, before.target, item, model.ctx.plan, from, to, at)
    rest = r.block
    const bring = editOf(paths.day(to), before.target, r.target)
    const leave = editOf(paths.day(from), before.source, r.source)
    days.length = 0
    days.push(...movedDay(from, leave, r.source), ...movedDay(to, bring, r.target))
    return withOwner(bring, leave ? [leave] : [])
  })
  if (!isSaved(out) || !rest) return false
  await reloadData()
  tellMoved({ days, move: { blockId: (rest as PlanBlock).id, name: parkedLine.restName(name), from, to } })
  return true
}
