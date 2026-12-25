/**
 * „Na stałe w szablonie” for the hour of a block, a new block and one called off (D1119) – the saves of the block's panel („Dziś”, the phone's sheet) and of
 * the block's menu („Dziś”, „Tydzień”, „3 dni”, „Agenda”, the month). The mechanism and the words of the cost and the length (`templateCost.ts`, D640, D649):
 * the template's record changed in the turn of the window's saves, from the day's block as the day has it then; the toast says the template and the date,
 * with „Cofnij”. The template's change is `engine/templatePermanent.ts`.
 */
import type { EditEntry, RawRecord } from '@shared/api'
import { paths } from '@shared/data/paths'
import { dayRaw, setCancelled } from '@shared/data/dayEdits'
import { marketDay } from '@shared/calendar/holidays'
import { runsOf } from '@shared/engine/anchorCascade'
import { templateBlockId } from '@shared/engine/createDay'
import { freedByEdit, type Freed } from '@shared/engine/gaps'
import { fieldsUndoOf, patchedDay, undoFields, type FieldsUndo } from '@shared/engine/groupEdit'
import {
  addedBlockId,
  cancelledFrom,
  dayAnchorOf,
  dayFrameOf,
  dayMaker,
  fromWords,
  judgePermanent,
  movesOthers,
  permanentLabel,
  releasedInDay,
  stayedWords,
  templateWithAdded,
  templateWithHour,
  templateWithoutBlock,
  type LaterDays,
  type PermanentChange,
  type PermanentJudged,
  type PermanentKind,
  type PermanentState,
  type PermanentTarget
} from '@shared/engine/templatePermanent'
import { isOfTemplate } from '@shared/engine/templateApply'
import { ATTACHMENTS_UNREAD_TEXT, attachmentUndoOf, ownAttachmentIds, removalEdits, restoreEdits, type AttachmentUndo } from '@shared/model/attachment'
import { templateJson } from '@shared/model/defaults'
import { dayFileFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { addDays } from '@shared/time/zone'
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

/**
 * The files of the days from `from` on but today's (made already), by date. A folder or a day that cannot be read now – an error (nothing is written); `must`
 * false (the change moves no other block of the template) – the change goes without that day.
 */
export async function laterFiles(from: string, today: string, must = true): Promise<Map<string, RawRecord>> {
  const out = new Map<string, RawRecord>()
  let dates: string[]
  try {
    dates = (await window.rd.dayDatesFrom(from)).filter((d) => d !== today)
  } catch {
    if (!must) return out
    throw new Error('folderu dni nie da się teraz odczytać – spróbuj za chwilę')
  }
  const files = await readDayFiles(dates)
  for (const date of dates) {
    const raw = files[date]
    if (raw) out.set(date, raw)
    else if (must && !(date in files)) throw new Error(moveUnreadableText(date))
  }
  return out
}

/** The later days as the template's change reads them (T6664), made as the app makes them; `after` – the files the change itself writes. */
function laterDays(files: ReadonlyMap<string, RawRecord>, after: ReadonlyMap<string, DayWithout> = new Map()): LaterDays {
  const { rd, templates, lectures, seriesPlans } = useData.getState()
  return {
    files: new Map([...files].map(([d, raw]) => [d, { before: dayFileFrom(raw, d), after: dayFileFrom(after.get(d)?.after ?? raw, d) }])),
    made: dayMaker({ changes: rd.settings, templates, lectures, series: seriesPlans, holidays: marketDay, at: Date.now() })
  }
}

/** „Zapisz godzinę na stałe w szablonie „X” od …” – the hour (or the block it follows, stands beside) the day's block has, to its template. */
const saveHour = (t: PermanentTarget, ask: PermanentAsk): Promise<SaveAnswer> =>
  saveTemplateChange(
    t.templateId,
    async (tpl) => {
      const at = await blockOfDay(ask)
      if (typeof at === 'string') return at
      const kept = (later?: LaterDays) => templateWithHour(tpl, at.block, at.day.ctx.plan, frameOf(at.day), t.blockId ?? '', ask.today, later)
      const r = kept()
      if (typeof r === 'string' || r.template === tpl) return r
      return kept(laterDays(await laterFiles(ask.date, ask.today, !!(at.block.anchor || at.block.alongside) || movesOthers(tpl, r.template, t.blockId ?? ''))))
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
      if (typeof at === 'string') return at
      return templateWithAdded(tpl, at.block, at.day.ctx.plan, frameOf(at.day), laterDays(await laterFiles(addDays(ask.date, 1), ask.today, !!(at.block.anchor || at.block.alongside))))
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

/** What `dayWithout` reads of a day: its plan, its file and where its begun blocks began (today). */
interface DayRead {
  date: string
  plan: readonly PlanBlock[]
  file: RawRecord | null
  startedAt?: ((id: string) => number | undefined) | undefined
  /** The block out of the plan that keeps the one called off out of it too – none: `null`. */
  waited?: string | null
}

/**
 * The day without its block `id` (D1119): the blocks set after it, and the rest of its group, at the hours they stood at – every one today (`all`: the day is made
 * already, only its file changes it), else those its file holds (the others are the template's – `placesOn`); one that is out of the plan with it goes after what
 * the block waited for (`waited`), to come back with that one. `off` – the block taken off the day itself too.
 */
function dayWithout({ date, plan, file, startedAt, waited }: DayRead, tpl: Template, id: string, off: boolean, all: boolean): DayWithout {
  const byId = new Map(plan.map((b) => [b.id, b]))
  const held = new Map(file ? dayFileFrom(file, date).blocks.map((b) => [b.id, b]) : [])
  const out = waited ? [...held.values()].filter((b) => b.anchor === id && !byId.has(b.id)) : []
  const loose = [...releasedInDay(plan, id, startedAt).filter((p) => all || held.has(p.id)), ...out.map((b) => ({ id: b.id, patch: { anchor: waited! } }))]
  const loosed = loose.length ? patchedDay(file, date, [...plan, ...out], loose) : file
  // One of yours the template has too (kept for good on that day) – the one block of the words, by its id there.
  const inTemplate = (blockId: string): string => {
    const b = byId.get(blockId)!
    if (isOfTemplate(b, date, tpl.id)) return b.sourceId ?? b.id
    const added = addedBlockId(tpl, b.id, date)
    return added.has ? added.id : b.id
  }
  return {
    date,
    before: file,
    loosed,
    after: off ? setCancelled(dayRaw(loosed, date), id, true) : loosed,
    off: off ? id : null,
    fields: loose.length ? fieldsUndoOf(file, dayRaw(loosed, date), date, plan) : [],
    stayed: byId.has(id) ? loose.map((p) => inTemplate(p.id)) : []
  }
}

/**
 * What a block called off for good (`blockId`) changes in the files of the later days: a day whose file has a block set after it or beside it, and no copy of the
 * block itself (that day would lose that block with it), gives those their hours (`dayWithout`); one with a copy of its own keeps everything (T6664).
 */
function daysAfterBlock(tpl: Template, blockId: string, files: ReadonlyMap<string, RawRecord>): DayWithout[] {
  const { made } = laterDays(files)
  return [...files].flatMap(([date, file]) => {
    const id = templateBlockId(date, tpl.id, blockId)
    const day = dayFileFrom(file, date)
    const { plan } = made(tpl, date, day)
    const inPlan = (x: string | null): boolean => plan.some((b) => b.id === x)
    const own = day.blocks.some((b) => b.id === id)
    if (own && inPlan(id)) return []
    // What follows its own copy, out of the plan for now, comes back with that one.
    const after = own || inPlan(id) ? null : dayAnchorOf(tpl, blockId, date)
    const out = dayWithout({ date, plan, file, waited: inPlan(after) ? null : after }, tpl, id, false, false)
    return out.fields.length ? [out] : []
  })
}

/**
 * The template's block `blockId` called off for good from `from` on, with the later days your files change (T6664; `files` – theirs, `laterFiles`): the files leave
 * the block first, the template then keeps every other block of them in place. `own` – the block's own day, changed already.
 */
export function calledOff(tpl: Template, blockId: string, from: string, files: ReadonlyMap<string, RawRecord>, own: DayWithout | null = null): { change: PermanentChange | string; days: DayWithout[] } {
  const days = daysAfterBlock(tpl, blockId, new Map([...files].filter(([d]) => d !== own?.date)))
  const after = new Map([...(own ? [own] : []), ...days].map((d) => [d.date, d]))
  return { change: templateWithoutBlock(tpl, blockId, from, files.size ? laterDays(files, after) : null), days }
}

/**
 * „Odwołaj na stałe w szablonie „X” od …” – the block out of its template from its day on, and out of the day itself: today's (its snapshot has the block
 * already) and another day's whose file holds it; one begun or gone by today stays, the template's is out from tomorrow. The blocks „po bloku” of it stay
 * where they stood, with their hours – in the template, on the day and in the files of the later days (`daysAfterBlock`); a later day with a copy of the
 * block of its own stays whole. One edit: the days and the attachments go with the template's change (`withOwner`) – all of it or none, „Cofnij” too.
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
    const plain = templateWithoutBlock(tpl, t.blockId ?? '', from)
    if (typeof plain === 'string') throw new Error(plain)
    // The day of the block: today's has it from its snapshot; another day is made from the template – only a block its file holds stays there. One cancelled
    // or parked already stands as it is.
    const touched = block != null && from <= date && fact?.cancelledAt == null && fact?.parkedAt == null
    const off = touched && (date === today || (day.file != null && dayFileFrom(day.file, date).blocks.some((b) => b.id === id)))
    const own = off ? dayWithout({ date, plan: day.ctx.plan, file: day.file, startedAt: runsOf({ facts: day.facts, grid: day.facts.grid }).startedAt }, tpl, id, true, date === today) : null
    // The days made from the template from then on, with their files.
    const files = plain.template === tpl ? new Map<string, RawRecord>() : await laterFiles(plain.from, today)
    const { change: r, days: later } = calledOff(tpl, t.blockId ?? '', from, files, own)
    if (typeof r === 'string') throw new Error(r)
    const days = [...(own ? [own] : []), ...later]
    const after = r.template === tpl ? raw : templateJson(r.template, raw)
    const counted = off && date === today ? await countedDay(date, own!.loosed) : null
    const at2 = Date.now()
    // Of the day the block leaves; every later day that keeps its own block keeps its attachments (`withAttachments`, T6660).
    const gone = off ? removalEdits(view?.attachments ?? [], ownAttachmentIds(list, id), at2) : []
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
