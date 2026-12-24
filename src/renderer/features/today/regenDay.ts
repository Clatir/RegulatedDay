/**
 * „Zmień na regeneracyjny” of the morning plan after a „zjazd” (D1104): the change of the day's type in one click, as the window of the
 * change proposes it by default (the future flexible work parked, the fixed blocks kept, the accepted requests back to the queue); a day not
 * made yet simply takes the type in its file. „Cofnij” takes back the whole day: the file, the requests and the day's events.
 */
import { dayRaw, setDayField } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { applyTypeChange, planTypeChange } from '@shared/engine/typeChange'
import { logicalClock } from '@shared/format'
import { atOf } from '@shared/engine/grid'
import { compareEvents, type AnyEvent } from '@shared/model/events'
import type { Template } from '@shared/model/plan'
import type { RdFile } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { logicalMinuteOf } from '@shared/time/day'
import { weekday } from '@shared/time/zone'
import { change, DAY_UNREADABLE, daysStand, undoFiles } from '../../store/cases'
import { dayFilesNow, reloadData } from '../../store/data'
import { PLAN_CHANGED_TEXT } from '../../store/dayUndo'
import type { DayModel } from '../../store/day'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { toast, undoToast } from '../../store/ui'
import { saveTypeChange, typeChangeInput, type TypeChangeSaved } from './typeChangeSave'

const REGEN = 'regeneracyjny' as const
const MADE_TEXT = 'Dzień jest już założony jako regeneracyjny – typ zmienisz przyciskiem typu u góry.'

export async function toRegenDay(model: DayModel, rd: RdFile, templates: readonly Template[]): Promise<void> {
  const date = model.date
  const seen = model.data.dayFile
  if (!model.fromLog) {
    const weekdayType = settingsOn(rd.settings, date).weekTypes[weekday(date) - 1]
    const out = await change(async (put) => {
      const before = (await dayFilesNow([date], () => seen))[date] ?? null
      put(paths.day(date), before, setDayField(dayRaw(before, date), 'dayType', weekdayType === REGEN ? null : REGEN))
      return null
    })
    if (out.saved) said('Dzień regeneracyjny', date, { files: out.undo, events: [] })
    return
  }
  const inp = typeChangeInput(model, rd, templates, REGEN, false)
  const plan = planTypeChange(inp)
  const r = applyTypeChange(inp, plan, { park: plan.park.map((b) => b.id), cancel: [], returnRequests: plan.requests.map((b) => b.id), add: plan.add.filter((a) => a.checked).map((a) => a.block.id) })
  const done = await saveTypeChange(date, seen, r)
  if (!done) return
  const lm = (idx: number) => logicalClock(logicalMinuteOf(date, atOf(model.state.grid, idx)))
  const words = [
    'Dzień regeneracyjny',
    ...(plan.park.length ? [`zaparkowane bloki pracy: ${plan.park.length}`] : []),
    ...(r.boundary ? [`granica ${lm(r.boundary.before)} → ${lm(r.boundary.after)}`] : [])
  ]
  said(words.join(' · '), date, done)
}

function said(text: string, date: string, done: TypeChangeSaved): void {
  undoToast(text, () => undoRegenDay(date, done))
}

/**
 * Each file only while it stands as the change left it (a day changed since – nothing, said). A day made: its files looked at first, then the
 * change's events taken back by the main process, which judges them on the day as it stands, then the files – a refusal leaves the day whole.
 * A day not made at the click and made since as regeneracyjny keeps its type: its file changes it no more (said).
 */
async function undoRegenDay(date: string, done: TypeChangeSaved): Promise<typeof UNDO_KEPT | typeof UNDO_DONE | void> {
  const events = done.events.length > 0
  if (events) {
    const stands = await daysStand(done.files)
    if (stands === null) return kept(DAY_UNREADABLE)
    if (!stands) {
      toast(PLAN_CHANGED_TEXT, 'info', 6000)
      return
    }
    const r = await window.rd.undoTypeChange(date, done.events).catch(() => null)
    // A final refusal of the day (`clickGone`) – said, the change leaves the stack; otherwise it stays for another try.
    if (r?.code === 'clickGone') {
      toast(`Nie cofnięto: ${r.why}`, 'error', 6000)
      return
    }
    if (!r?.ok) return kept(`Nie cofnięto: ${r?.why ?? 'spróbuj za chwilę'}`)
    await reloadData()
  } else {
    const data = await window.rd.dayData(date).catch(() => null)
    if (!data?.complete) return kept(DAY_UNREADABLE)
    const made = (data.events as AnyEvent[]).filter((e) => e.k === 'day.snapshot').sort(compareEvents).at(-1)
    if (made && (made as { dayType?: unknown }).dayType === REGEN) {
      toast(MADE_TEXT, 'info', 8000)
      return
    }
  }
  if (done.files.length) {
    const r = await undoFiles(done.files, ['day', 'request'])
    if (r.error === DAY_UNREADABLE || (events && !r.saved)) return UNDO_KEPT
    const day = paths.day(date)
    if (!r.saved || (done.files.some((f) => f.rel === day) && !r.undo.some((f) => f.rel === day))) return
  }
  toast('Dzień przywrócony', 'info', 4000)
  // Events taken back by the main process: never done again by the files alone (T2826).
  if (events) return UNDO_DONE
}

function kept(why: string): typeof UNDO_KEPT {
  toast(why, 'error', 6000)
  return UNDO_KEPT
}
