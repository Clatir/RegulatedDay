/**
 * The data folder's records as the model reads them: the raw view of the main process (`DataView` – the files with this computer's queued edits over them) by the
 * model's own parsers. One reading for the main window (`store/data.ts`) and for the main process's morning plan of the bar (D1109).
 */
import type { DataView } from '../api'
import { marketDay } from '../calendar/holidays'
import { allDayFrom, type AllDayEvent } from '../model/allDay'
import { attachmentFrom, type Attachment } from '../model/attachment'
import { lectureFrom, templateFrom, type LectureSeries, type Template } from '../model/plan'
import { rdFrom, type RdFile } from '../model/rd'
import { requestFrom, type RequestRecord } from '../model/requests'
import { routineFrom, type Routine } from '../model/routines'
import { seriesFrom, seriesPlans, typeOfDays, type Series, type SeriesPlan } from '../model/series'
import { isDayTypeId } from '../model/settings'

export interface ParsedData {
  rd: RdFile
  templates: Template[]
  lectures: LectureSeries[]
  requests: RequestRecord[]
  routines: Routine[]
  /** The series (D381) – also the ended and removed ones (`archived`): their days gone by keep their occurrences. */
  series: Series[]
  /** The series as days are made from them (`PlanInputs.series`: their last days by the same files as the main process). */
  seriesPlans: SeriesPlan[]
  /** All-day events (D405), in no order (`eventsOn`, `eventsInRange` sort them). */
  allDay: AllDayEvent[]
  /** Attachments of blocks (D410) – also the removed ones (`attachmentsOfBlock` leaves them out), in no order. */
  attachments: Attachment[]
  /** Attachments whose file is not on this computer yet (`DataView.attachmentsMissing`). */
  attachmentsMissing: ReadonlySet<string>
}

const isDefined = <T>(v: T | null): v is T => v != null

export function parsedView(view: DataView): ParsedData {
  const rd = rdFrom(view.rd ?? undefined)
  const series = view.series.map(seriesFrom).filter(isDefined)
  const ownType = (d: string) => {
    const t = view.seriesDays[d]
    return isDayTypeId(t) ? t : null
  }
  return {
    rd,
    templates: view.templates.map(templateFrom).filter(isDefined),
    lectures: view.lectures.map(lectureFrom).filter(isDefined),
    requests: view.requests.map(requestFrom).filter(isDefined),
    routines: view.routines.map(routineFrom).filter(isDefined),
    series,
    seriesPlans: seriesPlans(series, typeOfDays(rd.settings, ownType), marketDay),
    allDay: (view.allDay ?? []).map(allDayFrom).filter(isDefined),
    attachments: (view.attachments ?? []).map(attachmentFrom).filter(isDefined),
    attachmentsMissing: new Set(view.attachmentsMissing ?? [])
  }
}
