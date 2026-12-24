/**
 * „Zmień na regeneracyjny” of the morning plan after a „zjazd” (D1104): the change of the day's type in one click, as the window of the
 * change proposes it by default (the future flexible work parked, the fixed blocks kept, the accepted requests back to the queue); a day not
 * made yet simply takes the type in its file. „Cofnij” takes back the whole day: the file, the requests and the day's events.
 */
import { dayRaw, setDayField } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { dayFactsOf } from '@shared/engine/cases'
import { applyTypeChange, planTypeChange } from '@shared/engine/typeChange'
import { withWorseOf } from '@shared/engine/worseDay'
import { logicalClock } from '@shared/format'
import { atOf } from '@shared/engine/grid'
import { daySnapshotOf, type AnyEvent } from '@shared/model/events'
import type { Template } from '@shared/model/plan'
import type { RdFile } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { logicalMinuteOf } from '@shared/time/day'
import { weekday } from '@shared/time/zone'
import { change, DAY_UNREADABLE, daysNow, undoFiles, undoStands } from '../../store/cases'
import { dayFilesNow, reloadData } from '../../store/data'
import { PLAN_CHANGED_TEXT } from '../../store/dayUndo'
import type { DayModel } from '../../store/day'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { toast, undoToast } from '../../store/ui'
import { saveTypeChange, typeChangeInput, type TypeChangeSaved } from './typeChangeSave'

const REGEN = 'regeneracyjny' as const
const MADE_TEXT = 'Dzień jest już założony jako regeneracyjny – typ zmienisz przyciskiem typu u góry.'

/** Where the change says itself with its „Cofnij”: its own toast, or the morning's „Zatwierdź” that takes back all of its click at once (D1108). */
export type SayUndo = (text: string, undo: () => unknown) => unknown

export async function toRegenDay(model: DayModel, rd: RdFile, templates: readonly Template[], say: SayUndo = undoToast): Promise<void> {
  const date = model.date
  const seen = model.data.dayFile
  if (!model.fromLog) {
    const weekdayType = settingsOn(rd.settings, date).weekTypes[weekday(date) - 1]
    const out = await change(async (put) => {
      const before = (await dayFilesNow([date], () => seen))[date] ?? null
      put(paths.day(date), before, setDayField(dayRaw(before, date), 'dayType', weekdayType === REGEN ? null : REGEN))
      return null
    })
    if (out.saved) say('Dzień regeneracyjny', () => undoRegenDay(date, { files: out.undo, events: [] }))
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
  say(words.join(' · '), () => undoRegenDay(date, done))
}

/** The type a day made has by its log – the last change of type or of the settings in force, else the one it was made with (as `dayTypeNow`); null – not made. */
const typeInLog = (date: string, events: readonly AnyEvent[]): string | null => dayFactsOf(date, events).facts.snapshots.at(-1)?.dayType ?? daySnapshotOf(events)?.dayType ?? null

/**
 * The whole change or nothing: the day's file and each request of it stand as the change left them (`undoStands`; one changed since – a request planned
 * again or done – nothing, said, T6463). A day made: the files looked at first, then the change's events taken back by the main process, which judges
 * them on the day as it stands, then the files – a refusal leaves the day whole. A day not made at the click and made since as regeneracyjny keeps
 * its type: its file changes it no more (said, T6465). „Gorszy dzień” of the day is no part of the change (`withWorseOf`, D1108): accepted by the same
 * „Zatwierdź” and taken back a step before, it leaves its ended period in the file. `false` – refused for good (said): it stays.
 */
async function undoRegenDay(date: string, done: TypeChangeSaved): Promise<typeof UNDO_KEPT | typeof UNDO_DONE | false | void> {
  const events = done.events.length > 0
  if (!events) {
    const data = await window.rd.dayData(date).catch(() => null)
    if (!data?.complete) return kept(DAY_UNREADABLE)
    if (typeInLog(date, data.events as AnyEvent[]) === REGEN) {
      toast(MADE_TEXT, 'info', 8000)
      return false
    }
  }
  const day = paths.day(date)
  const own = done.files.some((f) => f.rel === day) ? await daysNow([date]) : {}
  if (!own) return kept(DAY_UNREADABLE)
  const files = done.files.map((f) => (f.rel === day ? { ...f, before: withWorseOf(own[date] ?? null, f.before, date), after: withWorseOf(own[date] ?? null, f.after, date) } : f))
  const stands = await undoStands(files)
  if (stands === null) return kept(DAY_UNREADABLE)
  if (!stands) {
    toast(PLAN_CHANGED_TEXT, 'info', 6000)
    return false
  }
  if (events) {
    const r = await window.rd.undoTypeChange(date, done.events).catch(() => null)
    // A final refusal of the day (`clickGone`) – said, the change leaves the stack; otherwise it stays for another try.
    if (r?.code === 'clickGone') {
      toast(`Nie cofnięto: ${r.why}`, 'error', 6000)
      return false
    }
    if (!r?.ok) return kept(`Nie cofnięto: ${r?.why ?? 'spróbuj za chwilę'}`)
    await reloadData()
  }
  if (files.length) {
    const r = await undoFiles(files, ['day', 'request'])
    if (r.error === DAY_UNREADABLE || (events && !r.saved)) return UNDO_KEPT
    if (!r.saved || (files.some((f) => f.rel === day) && !r.undo.some((f) => f.rel === day))) return false
  }
  toast('Dzień przywrócony', 'info', 4000)
  // Events taken back by the main process: never done again by the files alone (T2826).
  if (events) return UNDO_DONE
}

function kept(why: string): typeof UNDO_KEPT {
  toast(why, 'error', 6000)
  return UNDO_KEPT
}
