/**
 * „Co poprawić” of Monday's „Strona B” in the window (D1129): the days of the week that ended read as any day (`dayData` – their logs and files), counted by the
 * shared count of the bar's „Zatwierdź” too (`morningHabits`, `morningFixes`). Read only while the row stands (Monday, not answered), again with the window's
 * data and – as any day gone by – every `REREAD_MS`: a day closed on this very morning, a log another computer brought, one not readable a moment ago. The week read
 * last is kept by the window: the palette and a fold of the card show the list at once. „Zatwierdź” counts it once more at the click (`weekFixesNow`).
 */
import { useEffect, useMemo, useRef } from 'react'
import { create } from 'zustand'
import type { DayData, RawRecord } from '@shared/api'
import { fixesNeedHistory, fixesOpen, morningFixes, morningHabits, sideBShown, type MorningParts, type MorningWorld } from '@shared/engine/morningInput'
import { SIDE_B_ASKED, sideBAnswered } from '@shared/engine/morningList'
import { habitDates, type WeekFix } from '@shared/engine/weekFixes'
import { featureOn } from '@shared/model/features'
import type { CloseHow } from '@shared/model/events'
import { useNow } from '../../lib/clock'
import { dayFilesNow, useData } from '../../store/data'
import { loadDurationHistory, useDurationHistory } from '../../store/durationHistory'
import type { Names } from '../plan/blockView'

const REREAD_MS = 30_000

type Week = Record<string, DayData>
const NO_ROW = {}
interface Read {
  key: string
  days: Week
}
const useWeek = create<{ read: Read | null }>(() => ({ read: null }))
const weekKey = (folder: string | null, date: string): string => `${folder}|${date}`

/** The window's records as the shared count of the morning reads them. */
export const worldNow = (): MorningWorld => {
  const d = useData.getState()
  return { ...d, calibration: d.view?.calibration === true }
}

const readWeek = async (date: string): Promise<Week> => Object.fromEntries(await Promise.all(habitDates(date).map(async (d) => [d, await window.rd.dayData(d)] as const)))

/**
 * The fixes of the Monday `date` as the folder has the week at this very moment (T6890) – the click of „Zatwierdź” asks after its closes, `seen` – today's file as the
 * card has it (used when it cannot be read now): the card's own count may be of half a minute ago, of a day whose close was refused, of a log not come yet. As
 * `useWeekFixes`; anything of it not readable now – null, never thrown (T6891): what the click wrote before it keeps its „Cofnij”. What it read is the card's from then
 * on: the list it leaves waiting stands there at once.
 */
export async function weekFixesNow(date: string, seen: RawRecord | null, names: Names): Promise<WeekFix[] | null | undefined> {
  const world = worldNow()
  if (!featureOn(world.rd, 'sideB')) return undefined
  try {
    if (!sideBShown(date, sideBAnswered((await dayFilesNow([date], () => seen))[date] ?? null))) return undefined
    const { folder = null, today = date } = useData.getState().view ?? {}
    const days = await readWeek(date)
    useWeek.setState({ read: { key: weekKey(folder, date), days } })
    const habits = morningHabits(date, days, world, Date.now())
    // Only what this read brings: one that failed leaves the history of before – a fix it does not know would go unseen for the week (T6896, as on the bar).
    return morningFixes(date, habits, world, names, fixesNeedHistory(habits, world) ? await loadDurationHistory(today, folder, Date.now(), true) : null)
  } catch (e) {
    console.warn('„Co poprawić”: tygodnia nie da się teraz policzyć', e)
    return null
  }
}

/**
 * The fixes of the Monday `date`: undefined – no such row; null – not counted yet, or a day of the week (or the history its lengths need) cannot be read now, or is still
 * open and would bring some. `fixesOpen` – the days still open that may add one more to the list. `closing` – the days „Zatwierdź” closes with your answers as they stand
 * (`morningClosing`).
 */
export function useWeekFixes(date: string, asked: Readonly<Record<string, string>>, names: Names, closing: Readonly<Record<string, CloseHow>>): Pick<MorningParts, 'fixes' | 'fixesOpen'> {
  const { rd, templates, lectures, seriesPlans, allDay, unread, gone, stamp } = useData()
  // „Strona B” put away in „Czego nie używasz?” (D1130): no row, so nothing of the week is read.
  const on = featureOn(rd, 'sideB') && sideBShown(date, asked[SIDE_B_ASKED] != null)
  const folder = useData((s) => s.view?.folder ?? null)
  const open = useData((s) => s.view?.status === 'open')
  const reread = useNow(REREAD_MS)
  const key = weekKey(folder, date)
  const read = useWeek((s) => s.read)
  // One read at a time: a change of the data during it is one more read after it.
  const wanted = useRef<{ key: string; date: string } | null>(null)
  const reading = useRef(false)
  useEffect(() => {
    if (!on) return
    wanted.current = { key, date }
    const run = async (): Promise<void> => {
      reading.current = true
      for (let of = wanted.current; of; of = wanted.current === of ? null : wanted.current) {
        try {
          const days = await readWeek(of.date)
          useWeek.setState({ read: { key: of.key, days } })
        } catch (e) {
          console.warn('„Co poprawić”: tygodnia nie da się teraz odczytać', e)
        }
      }
      reading.current = false
    }
    if (!reading.current) void run()
    return () => {
      wanted.current = null
    }
  }, [on, key, date, stamp, reread])
  const days = on && read?.key === key ? read.days : null
  const closes = JSON.stringify(closing)
  const habits = useMemo(() => days && morningHabits(date, days, worldNow(), Date.now(), closing), [days, date, rd.settings, rd.ritualFrom, templates, lectures, seriesPlans, allDay, unread, gone, closes])
  // The lengths are the hint's („zwykle trwa …”): its history of 90 days is read only when the week has a length to say – till then (or not readable now, tried again
  // each minute) the list is not known.
  const history = useDurationHistory(open && fixesNeedHistory(habits, { rd }))
  const counted = useMemo(() => ({ fixes: morningFixes(date, habits, { rd, templates }, names, history), fixesOpen: fixesOpen(date, habits, { rd, templates }, names, history) }), [habits, date, rd, templates, names, history])
  return on ? counted : NO_ROW
}
