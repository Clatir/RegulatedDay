/**
 * The type of one day to come set at once, with its „Cofnij” (D1112) – the line of tomorrow in the ritual and the button of the type of a day to come on
 * „Dziś” (`TypeChangeDialog`), written as the calendar writes it (`zjazdTypeRaw`: a type that is no „zjazd” takes the day's import away with it). Today
 * made already changes with its proposals instead (`typeChangeSave.ts`).
 */
import type { RawRecord } from '@shared/api'
import { dayRaw } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { zjazdTypeRaw } from '@shared/import/zjazdDay'
import { DAY_TYPE_NAMES, settingsOn, type DayTypeId } from '@shared/model/settings'
import { weekday } from '@shared/time/zone'
import { dayFilesNow, editOf, isSaved, trySaveWith, useData } from '../../store/data'
import { undoToast } from '../../store/ui'
import { movedDay, type WeekPushedDay } from '../../store/weekPush'
import { undoDaysToast } from '../calendar/dayGroup'

/** The weekday's own type is stored as none – the day follows its week again. `words` – how the line names the day. False – not saved. */
export async function setDayType(date: string, seen: RawRecord | null, type: DayTypeId, words: string): Promise<boolean> {
  const own = settingsOn(useData.getState().rd.settings, date).weekTypes[weekday(date) - 1]
  let days: WeekPushedDay[] = []
  const out = await trySaveWith(async () => {
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    const after = zjazdTypeRaw(dayRaw(before, date), date, type === own ? null : type)
    const edit = editOf(paths.day(date), before, after)
    days = movedDay(date, edit, after)
    return [edit]
  })
  if (!isSaved(out)) return false
  if (days.length) undoToast(`Typ dnia ${words}: ${DAY_TYPE_NAMES[type]}`, () => undoDaysToast(days, 'Nie cofnięto – zapis się nie udał.'), { redo: true })
  return true
}
