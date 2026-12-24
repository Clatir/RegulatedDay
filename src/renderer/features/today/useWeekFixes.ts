/**
 * „Co poprawić” of Monday's „Strona B” in the window (D1129): the days of the week that ended read as any day (`dayData` – their logs and files), counted by the
 * shared count of the bar's „Zatwierdź” too (`morningHabits`, `morningFixes`). Read only while the row stands (Monday, not answered), again with the window's
 * data and – as any day gone by – every `REREAD_MS`: a day closed on this very morning, a log another computer brought, one not readable a moment ago. The week read
 * last is kept by the window: the palette and a fold of the card show the list at once.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DayData } from '@shared/api'
import { fixesNeedHistory, morningFixes, morningHabits, sideBShown, type MorningWorld } from '@shared/engine/morningInput'
import { SIDE_B_ASKED } from '@shared/engine/morningList'
import { habitDates, type WeekFix } from '@shared/engine/weekFixes'
import { featureOn } from '@shared/model/features'
import { useNow } from '../../lib/clock'
import { useData } from '../../store/data'
import { useDurationHistory } from '../../store/durationHistory'
import type { Names } from '../plan/blockView'

const REREAD_MS = 30_000

type Week = Record<string, DayData>
interface Read {
  key: string
  days: Week
}
let last: Read | null = null

/**
 * The fixes of the Monday `date`: undefined – no such row; null – not counted yet, or a day of the week (or the history its lengths need) cannot be read now.
 */
export function useWeekFixes(date: string, asked: Readonly<Record<string, string>>, names: Names, world: () => MorningWorld): WeekFix[] | null | undefined {
  const { rd, templates, lectures, seriesPlans, allDay, stamp } = useData()
  // „Strona B” put away in „Czego nie używasz?” (D1130): no row, so nothing of the week is read.
  const on = featureOn(rd, 'sideB') && sideBShown(date, asked[SIDE_B_ASKED] != null)
  const folder = useData((s) => s.view?.folder ?? null)
  const open = useData((s) => s.view?.status === 'open')
  const reread = useNow(REREAD_MS)
  const key = `${folder}|${date}`
  const [read, setRead] = useState<Read | null>(() => last)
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
          last = { key: of.key, days: Object.fromEntries(await Promise.all(habitDates(of.date).map(async (d) => [d, await window.rd.dayData(d)] as const))) }
          setRead(last)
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
  const habits = useMemo(() => days && morningHabits(date, days, world(), Date.now()), [days, date, rd.settings, templates, lectures, seriesPlans, allDay])
  // The lengths are the hint's („zwykle trwa …”): its history of 90 days is read only when the week has a length to say – till then (or not readable now, tried again
  // each minute) the list is not known.
  const history = useDurationHistory(open && fixesNeedHistory(habits, { rd }))
  const fixes = useMemo(() => morningFixes(date, habits, { rd, templates }, names, history), [habits, date, rd, templates, names, history])
  return on ? fixes : undefined
}
