/**
 * The change of a day's type during the day written (spec „Zmiana typu w trakcie dnia”): the day's file and the requests returned to the
 * queue in one turn, then the day's events – by the window of the change (`TypeChangeDialog`) and by „Zmień na regeneracyjny” of the day
 * after a „zjazd” (`regenDay.ts`, D1104).
 */
import { dayRaw, putBlock, setSessionAnswer, takeBlock } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import type { TypeChangeInput, TypeChangeResult } from '@shared/engine/typeChange'
import type { RawRecord } from '@shared/api'
import { dayFileFrom, type Template } from '@shared/model/plan'
import type { RdFile } from '@shared/model/rd'
import { settingsOn, type DayTypeId } from '@shared/model/settings'
import { daySettings } from '@shared/model/templateSessions'
import { change, undoFiles, type CaseUndoFile } from '../../store/cases'
import { dayFilesNow, logEventIds, rawRecord } from '../../store/data'
import type { DayModel } from '../../store/day'

/** The settings with the sessions of the new type's template (D511); the day's file for the sessions a change of type put there (T1415). */
export function typeChangeInput(model: DayModel, rd: RdFile, templates: readonly Template[], to: DayTypeId, withAdd: boolean): TypeChangeInput {
  const raw = model.data.dayFile
  return { ctx: model.ctx, state: model.state, energyNow: model.energy.known ? model.energy.now : null, to, settings: daySettings(settingsOn(rd.settings, model.date, model.ctx.now), templates, to, model.date), withAdd, dayFile: raw ? dayFileFrom(raw, model.date) : null }
}

/** What a change wrote – for its „Cofnij”. */
export interface TypeChangeSaved {
  files: CaseUndoFile[]
  events: string[]
}

/** The change written; null – the files or the events not saved (said), nothing of it left: files saved before refused events are taken back. */
export async function saveTypeChange(date: string, seen: RawRecord | null, r: TypeChangeResult): Promise<TypeChangeSaved | null> {
  const out = await change(async (put) => {
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    let next = dayRaw(before, date)
    for (const id of r.drop) next = takeBlock(next, id)
    for (const b of r.blocks) next = putBlock(next, b)
    for (const s of r.sessionsYes) next = setSessionAnswer(next, s, 'yes')
    for (const b of r.requestBlocks) next = takeBlock(next, b.id)
    put(paths.day(date), before, next)
    for (const id of r.requestBlocks.flatMap((b) => b.requests)) {
      const rel = paths.record('request', id)
      const was = rawRecord(rel)
      if (was) put(rel, was, { ...was, state: 'queued', day: null, block: null })
    }
    return null
  })
  if (!out.saved) return null
  if (!r.events.length) return { files: out.undo, events: [] }
  const events = await logEventIds(r.events.map((e) => ({ ...e, day: date }) as { k: string; day: string }))
  if (events) return { files: out.undo, events }
  if (out.undo.length) await undoFiles(out.undo, ['day', 'request'])
  return null
}
