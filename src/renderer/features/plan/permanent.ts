/**
 * „Na stałe w szablonie” for the hour of a block, a new block and one called off (D1119) – the saves of the block's panel („Dziś”, the phone's sheet) and of
 * the block's menu („Dziś”, „Tydzień”, „3 dni”, „Agenda”, the month). The mechanism and the words of the cost and the length (`templateCost.ts`, D640, D649):
 * the template's record changed in the turn of the window's saves, from the day's block as the day has it then; the toast says the template and the date,
 * with „Cofnij”. The template's change is `engine/templatePermanent.ts`.
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { dayRaw, setCancelled } from '@shared/data/dayEdits'
import { runsOf } from '@shared/engine/anchorCascade'
import { dayPlan, templateBlockId } from '@shared/engine/createDay'
import { freedByEdit, type Freed } from '@shared/engine/gaps'
import { fieldsUndoOf, patchedDay, undoFields, type FieldsUndo } from '@shared/engine/groupEdit'
import {
  cancelledFrom,
  dayFrameOf,
  fromWords,
  judgePermanent,
  permanentLabel,
  releasedInDay,
  stayedWords,
  templateWithAdded,
  templateWithHour,
  templateWithoutBlock,
  type PermanentJudged,
  type PermanentKind,
  type PermanentState,
  type PermanentTarget
} from '@shared/engine/templatePermanent'
import { isOfTemplate } from '@shared/engine/templateApply'
import { ATTACHMENTS_UNREAD_TEXT, attachmentUndoOf, ownAttachmentIds, removalEdits, restoreEdits, type AttachmentUndo } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { dayFilesNow, editOf, isSaved, readDayFiles, saveAnswer, trySaveWith, useData, withOwner, type SaveAnswer, type SendState } from '../../store/data'
import { countedDay, plannedDay, type DayModel, type PlannedDay } from '../../store/day'
import { toast, undoToast } from '../../store/ui'
import { withAttachments } from '../templates/templateActions'
import { dayFileEdit, tellFreed } from '../today/dayActions'
import { moveUncountedText, moveUnreadableText } from '../week/weekMove'
import { saveTemplateChange, templateNow } from './templateCost'

/** One entry of the menu, one button of the panel: its words (the template and the date in them) and its save. */
export interface PermanentOffer {
  kind: PermanentKind
  label: string
  run: () => Promise<SaveAnswer>
}

/** The block a change is asked for: its day, its id in the day and where the view shows it in its day. */
export interface PermanentAsk {
  date: string
  id: string
  state: PermanentState
  /** The logical day of the view: the one day the words and the save count from (as D640). */
  today: string
}

/** What the view offers for a block judged (`judgePermanent`), in the order of the menu. */
export const permanentOffers = (j: PermanentJudged, ask: PermanentAsk): PermanentOffer[] =>
  (['hour', 'add', 'cancel'] as const).flatMap((kind) => {
    const t = j[kind]
    return t ? [{ kind, label: permanentLabel(kind, t, ask.today), run: () => SAVES[kind](t, ask) }] : []
  })

/** The block of „Dziś” judged on the day the view counted (D1119): its hour only when the template would change by it (`DayContext.movedBlocks`). */
export function permanentOfDay(model: DayModel, b: PlanBlock, today: string, state: PermanentState, templates: readonly Template[]): PermanentJudged {
  const { ctx } = model
  return judgePermanent({ templates, block: b, date: ctx.date, today, templateId: ctx.snapshot.templateId, state, moved: ctx.movedBlocks?.includes(b.id) === true })
}

const GONE = 'tego bloku nie ma już w planie.'

/** The day of the block read in the turn of the save; a string – why not. */
async function dayOfBlock(ask: PermanentAsk): Promise<PlannedDay | string> {
  const day = await plannedDay(ask.date)
  return day === 'file' ? moveUnreadableText(ask.date) : day === 'log' ? moveUncountedText(ask.date) : day
}
/** The same with the block as the day has it then. */
async function blockOfDay(ask: PermanentAsk): Promise<{ day: PlannedDay; block: PlanBlock } | string> {
  const day = await dayOfBlock(ask)
  if (typeof day === 'string') return day
  const block = day.ctx.plan.find((x) => x.id === ask.id)
  return block ? { day, block } : GONE
}
const frameOf = (day: PlannedDay) => dayFrameOf(day.ctx.snapshot, day.file ? dayFileFrom(day.file, day.ctx.date) : null, day.ctx.date)

/** „Zapisz godzinę na stałe w szablonie „X” od …” – the hour (or the block it follows, stands beside) the day's block has, to its template. */
const saveHour = (t: PermanentTarget, ask: PermanentAsk): Promise<SaveAnswer> =>
  saveTemplateChange(
    t.templateId,
    async (tpl) => {
      const at = await blockOfDay(ask)
      return typeof at === 'string' ? at : templateWithHour(tpl, at.block, at.day.ctx.plan, frameOf(at.day), t.blockId ?? '', ask.today)
    },
    'godzinę',
    ask.today,
    { nothing: (name) => `Szablon „${name}” ma już tę godzinę.` }
  )

/** „Zapisz blok na stałe w szablonie „X” od …” – the day's block of yours in the template from the next day on. */
const saveBlock = (t: PermanentTarget, ask: PermanentAsk): Promise<SaveAnswer> =>
  saveTemplateChange(
    t.templateId,
    async (tpl) => {
      const at = await blockOfDay(ask)
      return typeof at === 'string' ? at : templateWithAdded(tpl, at.block, at.day.ctx.plan, frameOf(at.day))
    },
    'blok',
    ask.today,
    { nothing: (name) => `Ten blok jest już w szablonie „${name}”.` }
  )

/** A day a block called off for good changes: its file before and after. */
export interface DayWithout {
  date: string
  before: RawRecord | null
  /** The file with the blocks „po bloku” of it at their hours – and, the block taken off the day itself (`off`), without it. */
  loosed: RawRecord | null
  after: RawRecord | null
  /** The block taken off by the day's own file, by its id there. */
  off: string | null
  /** What the blocks that kept their hours had before. */
  fields: FieldsUndo[]
  /** Those blocks – a template's one by its id there (`PermanentChange.stayed`). */
  stayed: string[]
}

/** What a block called off for good left in its turn: for its words and its „Cofnij”. */
interface Cancelled {
  /** The template's record before and after; the same one – it had the block no more. */
  before: RawRecord
  after: RawRecord
  words: string
  days: DayWithout[]
  attachments: AttachmentUndo[]
  freed: Freed | null
}

/**
 * The day without its block `id` (D1119): the blocks set after it, and the rest of its group, at the hours they stood at – every one when the day's own file
 * takes it off (`off` – a snapshot, a file that holds it), else those of the day's file (the others are the template's, `templateWithoutBlock`).
 */
function dayWithout(day: PlannedDay, templateId: string, id: string, off: boolean): DayWithout {
  const { date, plan } = day.ctx
  const held = new Set(day.file ? dayFileFrom(day.file, date).blocks.map((b) => b.id) : [])
  const loose = releasedInDay(plan, id, runsOf({ facts: day.facts, grid: day.facts.grid }).startedAt).filter((p) => off || held.has(p.id))
  const loosed = loose.length ? patchedDay(day.file, date, plan, loose) : day.file
  const byId = new Map(plan.map((b) => [b.id, b]))
  return {
    date,
    before: day.file,
    loosed,
    after: off ? setCancelled(dayRaw(loosed, date), id, true) : loosed,
    off: off ? id : null,
    fields: loose.length ? fieldsUndoOf(day.file, dayRaw(loosed, date), date, plan) : [],
    stayed: loose.map((p) => (isOfTemplate(byId.get(p.id)!, date, templateId) ? (byId.get(p.id)!.sourceId ?? p.id) : p.id))
  }
}

/** The day of `date` counted now, or an error with the reason it cannot be. */
async function dayRead(date: string): Promise<PlannedDay> {
  const day = await plannedDay(date)
  if (typeof day === 'string') throw new Error(day === 'file' ? moveUnreadableText(date) : moveUncountedText(date))
  return day
}
/** The same day under another state of its file: its plan with it. */
const withFile = (day: PlannedDay, file: RawRecord | null): PlannedDay => ({ ...day, file, ctx: { ...day.ctx, plan: dayPlan(day.ctx.snapshot, file ? dayFileFrom(file, day.ctx.date) : null) } })

/**
 * The later days, from `from` on (`skip` – those already seen to), whose files have a block set after a template's block of `gone` or beside it, and not the block
 * itself: made from the template without it, the day would lose that block with it. Several blocks going at once (D1129) – each day as each of them in turn leaves
 * it, one change of its file. A folder or a day that cannot be read now – an error (nothing is written).
 */
export async function daysAfterBlocks(gone: ReadonlyArray<{ templateId: string; blockId: string }>, from: string, skip: (date: string) => boolean = () => false): Promise<DayWithout[]> {
  let dates: string[]
  try {
    dates = (await window.rd.dayDatesFrom(from)).filter((d) => !skip(d))
  } catch {
    throw new Error('folderu dni nie da się teraz odczytać – spróbuj za chwilę')
  }
  const files = await readDayFiles(dates)
  const out: DayWithout[] = []
  for (const date of dates) {
    if (!(date in files)) throw new Error(moveUnreadableText(date))
    let day: PlannedDay | null = null
    let made: DayWithout | null = null
    for (const { templateId, blockId } of gone) {
      const id = templateBlockId(date, templateId, blockId)
      const file: RawRecord | null = made ? made.after : (files[date] ?? null)
      const blocks = file ? dayFileFrom(file, date).blocks : []
      if (blocks.some((b) => b.id === id) || !blocks.some((b) => b.anchor === id || b.alongside === id)) continue
      day = day ? withFile(day, file) : await dayRead(date)
      const next = dayWithout(day, templateId, id, false)
      made = made ? { ...next, before: made.before, fields: [...made.fields, ...next.fields], stayed: [...made.stayed, ...next.stayed] } : next
    }
    if (made) out.push(made)
  }
  return out
}

/**
 * „Odwołaj na stałe w szablonie „X” od …” – the block out of its template from its day on, and out of the day itself: today's (its snapshot has the block
 * already) and another day's whose file holds it; one begun or gone by today stays, the template's is out from tomorrow. The blocks „po bloku” of it stay
 * where they stood, with their hours – in the template, on the day and in the files of the later days (`daysAfterBlocks`). One edit: the days and the
 * attachments go with the template's change (`withOwner`) – all of it or none, „Cofnij” too.
 */
async function cancelBlock(t: PermanentTarget, ask: PermanentAsk): Promise<SaveAnswer> {
  const rel = paths.record('template', t.templateId)
  const { date, id, today } = ask
  let made: Cancelled | null = null
  let said: string | null = null
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(async () => {
    const { view, attachments: list } = useData.getState()
    if (view?.attachmentsUnread) {
      said = ATTACHMENTS_UNREAD_TEXT
      return []
    }
    const { raw, tpl } = templateNow(t.templateId)
    const day = await dayOfBlock(ask)
    if (typeof day === 'string') throw new Error(day)
    // One the day has no more (called off meanwhile, here or on another computer) – the template's still goes.
    const block = day.ctx.plan.find((x) => x.id === id)
    const fact = day.facts.blocks.get(id)
    const from = cancelledFrom(date, today, fact?.startedAt != null ? 'begun' : ask.state)
    const r = templateWithoutBlock(tpl, t.blockId ?? '', from)
    if (typeof r === 'string') throw new Error(r)
    const after = r.template === tpl ? raw : templateJson(r.template, raw)
    // The day of the block: today's has it from its snapshot; another day is made from the template – only a block its file holds stays there. One cancelled
    // or parked already stands as it is.
    const touched = block != null && from <= date && fact?.cancelledAt == null && fact?.parkedAt == null
    const off = touched && (date === today || (day.file != null && dayFileFrom(day.file, date).blocks.some((b) => b.id === id)))
    const own = touched ? dayWithout(day, t.templateId, id, off) : null
    const later = r.template === tpl ? [] : await daysAfterBlocks([{ templateId: t.templateId, blockId: t.blockId ?? '' }], r.from, (d) => d === today || d === own?.date)
    const days = [...(own ? [own] : []), ...later]
    const counted = off && date === today ? await countedDay(date, own!.loosed) : null
    const at2 = Date.now()
    const gone = off && date === today ? removalEdits(view?.attachments ?? [], ownAttachmentIds(list, id), at2) : []
    const edit = editOf(rel, raw, after)
    const dayEdits = days.flatMap((d) => (d.after ? (editOf(paths.day(d.date), d.before, d.after) ?? []) : []))
    const whole = edit ? await withAttachments(edit, t.templateId, tpl, r.template) : null
    if (!edit && !dayEdits.length) {
      said = `Szablon „${tpl.name}” nie ma już tego bloku.`
      return []
    }
    made = {
      before: raw,
      after,
      words: `Odwołano na stałe w szablonie „${tpl.name}” ${fromWords(r.from, today)}${stayedWords(new Set([...r.stayed, ...days.flatMap((d) => d.stayed)]).size)}`,
      days,
      attachments: [whole?.undo, attachmentUndoOf(gone, at2)].flatMap((u) => u ?? []),
      freed: counted && block ? freedByEdit(counted.state, block, null) : null
    }
    return edit ? withOwner(edit, [...dayEdits, ...gone, ...(whole?.entries.slice(1) ?? [])]) : withOwner(dayEdits[0] ?? null, [...dayEdits.slice(1), ...gone])
  }, state)
  if (said) {
    toast(said, said === ATTACHMENTS_UNREAD_TEXT ? 'error' : 'info', said === ATTACHMENTS_UNREAD_TEXT ? 8000 : undefined)
    return said !== ATTACHMENTS_UNREAD_TEXT
  }
  const done = made as Cancelled | null
  if (done && isSaved(out)) {
    undoToast(done.words, () => undoCancel(rel, done), { redo: true })
    void tellFreed(date, done.freed)
  }
  return saveAnswer(out, state)
}

/**
 * „Cofnij” of a block called off for good: the template as before it, the day's block back in it, the blocks after it as they were on every day (one changed
 * since stays), the attachments.
 */
const undoCancel = (rel: string, made: Cancelled) =>
  trySaveWith(async () => {
    const back = editOf(rel, made.after, made.before)
    const changed = made.days.filter((d) => d.off != null || d.fields.length)
    const files = await dayFilesNow(changed.map((d) => d.date), (date) => changed.find((d) => d.date === date)?.after ?? null)
    const days = changed.flatMap((d): EditEntry | [] => {
      const was = (raw: RawRecord): RawRecord => (d.off != null ? setCancelled(raw, d.off, false) : raw)
      return dayFileEdit(d.date, files[d.date] ?? null, (raw) => (d.fields.length ? undoFields(was(raw), d.date, d.fields).raw : was(raw))) ?? []
    })
    const restored = made.attachments.flatMap((u) => restoreEdits(useData.getState().view?.attachments ?? [], u))
    return back ? withOwner(back, [...days, ...restored]) : withOwner(days[0] ?? null, [...days.slice(1), ...restored])
  })

const SAVES: Readonly<Record<PermanentKind, (t: PermanentTarget, ask: PermanentAsk) => Promise<SaveAnswer>>> = { hour: saveHour, add: saveBlock, cancel: cancelBlock }
