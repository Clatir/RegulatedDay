/**
 * Edits of a day's plan from the main window, as edits of its file (spec „Przyszłe dni przechowują tylko Twoje zmiany”):
 * a block put in (a new one or a change of one), taken out (yours) or cancelled (the template's, a session, a lecture) –
 * with „Cofnij” for 10 s – moved to another day, the day copied to other days. Actions of the day (approval, exception,
 * parking) are events of its log. Every edit is made in its turn from the file as it is then (A6-01); the window's
 * version (`seen`) only stands in for a file that cannot be read now.
 */
import type { EditEntry, EditOutcome, RawRecord, TimerIn, TimerResult } from '@shared/api'
import { blockJson, blockNow, dayRaw, patchedBlock, putBlock, setAsked, setCancelled, setDayField, takeBlock } from '@shared/data/dayEdits'
import { editStands, inverseEdit } from '@shared/data/merge'
import { pushedStarts, type DayChange, type ParallelChange } from './dayPush'
import { pushedText } from '@shared/engine/pushApart'
import { hiddenBlocksAmong } from '../calendars/calendarFilter'
import { paths } from '@shared/data/paths'
import { marketDay } from '@shared/calendar/holidays'
import { deadlineSkippedRaw } from '@shared/engine/caseDates'
import { namingOf, snapshotOf } from '@shared/engine/context'
import { begunIds, foldFacts } from '@shared/engine/facts'
import type { Freed } from '@shared/engine/gaps'
import { gridOf } from '@shared/engine/grid'
import type { AnyEvent } from '@shared/model/events'
import { createDay, dayPlan } from '@shared/engine/createDay'
import { copiedDay, moveBetweenDays, NO_STAY, onlySelected, stayRuleOf, wakeChange } from '@shared/engine/planEdit'
import type { DayContext, DayState } from '@shared/engine/day'
import { energyNow, type EnergyState } from '@shared/engine/energy'
import { cheapestSwap, energyOrderVariant, lowestEnergy, reserveWarned, type CheapestSwap } from '@shared/engine/energyOrder'
import type { Variant } from '@shared/engine/variants'
import { nameById, type Names } from '@shared/blockName'
import { besideMinOf, dayFileFrom, type DayFile, type PlanBlock } from '@shared/model/plan'
import { countLabel, logicalClock, plDate, plDateWithWeekday, plural } from '@shared/format'
import { keptText } from '@shared/groupText'
import type { DaySnapshot } from '@shared/model/events'
import { attachmentUndoOf, ownAttachmentIds, removalEdits, restoreEdits, type AttachmentUndo } from '@shared/model/attachment'
import { dayFilesNow, editOf, isSaved, outcomeFate, reloadData, trySaveWith, useData, withOwner, type SendState } from '../../store/data'
import { countedDay, dayUsable, type DayModel } from '../../store/day'
import { skipCheckin, toast, undoToast, useUi, type AlsoAction } from '../../store/ui'
import { pastToast, takePastAdd, undoPast } from '../../store/past'
import { ADDED_DONE_TEXT } from '@shared/pastText'
import { showGroupLine, UndoNotDone, undoneWith, type GroupAct, type GroupAnswer, type GroupView } from '../../store/groupLine'
import { runOffText } from '@shared/engine/moveAhead'
import { checkinSkipId } from '@shared/engine/reminders'
import { selfStartLineId, SELF_START_SKIP } from '@shared/engine/selfRun'
import { ENERGY_ORDER_ASKED } from '@shared/engine/morningKeep'
import { PLAN_CHANGED_TEXT, type DayEdit } from '../../store/dayUndo'
import { UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { undoDaysToast } from '../calendar/dayGroup'
import { MOVE_GONE_TEXT, movedDay, stayedOf, type Stayed, type WeekPush, type WeekPushedDay } from '../../store/weekPush'
import { GONE_DAYS, proposalMemory, type ProposalDay } from './proposalMemory'

/** The edit of a day's file `before` (null: none yet, it is made) by `next` – null when it changes nothing. */
export function dayFileEdit(date: string, before: RawRecord | null, next: (raw: RawRecord) => RawRecord): EditEntry | null {
  return editOf(paths.day(date), before, next(dayRaw(before, date)))
}

/** The day's file changed by `next` from its version in its turn; null when nothing could be sent (the toast said why). */
export function saveDay(date: string, seen: RawRecord | null, next: (raw: RawRecord) => RawRecord, state?: SendState): Promise<EditOutcome[] | null> {
  return trySaveWith(async () => {
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    return [dayFileEdit(date, before, next)]
  }, state)
}

/**
 * A new block saved by itself (D461) says so for 10 s with „Cofnij”: the blocks taken out of their days' files again (each day in its
 * own edit, as the file is then – a change made meanwhile to another block stays). Nothing for a save that pushed blocks apart: the
 * bar's or the week's line „Cofnij” takes the whole edit back.
 */
export function newBlocksToast(added: ReadonlyArray<{ date: string; id: string }>): void {
  const n = added.length
  if (!n) return
  const text = n === 1 ? 'Dodano blok' : `Dodano ${n} ${plural(n, 'blok', 'bloki', 'bloków')}`
  // D1114: a block put in at hours gone by is done too – taken back with its facts, in the main process.
  const past = new Map(added.flatMap((a) => { const u = takePastAdd(a.date, a.id); return u ? [[a.id, u] as const] : [] }))
  const plain = added.filter((a) => !past.has(a.id))
  const take = () => Promise.all(plain.map((a) => saveDay(a.date, null, (raw) => takeBlock(raw, a.id))))
  if (past.size) pastToast(n === 1 ? ADDED_DONE_TEXT : text, [...past.values()].map((u) => () => undoPast(u)), plain.length ? take : undefined)
  else undoToast(text, take, { redo: true })
}

// The block as the day's file holds it, and its fields changed over it – pure, in `dayEdits` (the group's changes use them too, D528).
export { blockNow, patchedBlock }

/**
 * Fields of a block changed (the panel of a block): over the block as the file holds it in its turn, so a change made a
 * moment before stays (A6-01).
 */
export function patchDayBlock(date: string, seen: RawRecord | null, b: PlanBlock, patch: Partial<PlanBlock>, state?: SendState): Promise<EditOutcome[] | null> {
  return saveDay(date, seen, (raw) => patchedBlock(raw, date, b, patch), state)
}

/**
 * A change of a block saved (D305, D365, D492): its fields over the block as the file holds it in its turn (a new block – whole),
 * after the other blocks of its group the change writes (`others` – it left the group as its first block, T1166), each over
 * the block as the file holds it then.
 */
export function putChange(raw: RawRecord, date: string, plan: readonly PlanBlock[], c: { was: PlanBlock | null; block: PlanBlock; patch: Partial<PlanBlock>; others: ReadonlyArray<{ id: string; patch: Partial<PlanBlock> }> }): RawRecord {
  let r = raw
  for (const o of c.others) {
    const b = plan.find((x) => x.id === o.id)
    if (b) r = patchedBlock(r, date, b, o.patch)
  }
  return c.was ? patchedBlock(r, date, c.was, c.patch) : putBlock(r, c.block)
}

/** A block the change pushes apart (D367): the block as the window knows it, and its new planned start. */
export interface PushedStart {
  block: PlanBlock
  startMin: number
}

/**
 * The day's file with a change (`change`, made over the file as it is in its turn – a block put in, or one block's
 * fields) and the starts of the blocks it pushes apart (D367), each over that block as the file holds it then.
 */
export function withPushed(raw: RawRecord, date: string, change: (raw: RawRecord) => RawRecord, pushed: readonly PushedStart[]): RawRecord {
  let after = change(raw)
  for (const p of pushed) after = putBlock(after, { ...blockNow(after, date, p.block), startMin: p.startMin })
  return after
}

/** The fields of a block the day's forecast lays it by (T2927): what two plans must agree on to be one plan. */
const PLAN_FIELDS = ['startMin', 'durationMin', 'anchor', 'fixed', 'categoryId', 'variantId', 'background', 'alongside'] as const

/** A plan by what the forecast lays it by – every block's id and `PLAN_FIELDS`, in the order of the ids (T2927). */
// D963 (T5280): a start of its own beside another block too – the offset that counts (`besideMinOf`), 0 as none.
const planKey = (plan: readonly PlanBlock[]): string =>
  JSON.stringify([...plan].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map((b) => [b.id, ...PLAN_FIELDS.map((k) => b[k] ?? null), besideMinOf(b) || null]))

/** What a save counted on the window's plan finds in the day's file in its turn (T2927). */
export type PlanStanding = 'stands' | 'already' | 'changed'

/** The day the window counted a change on: its snapshot and the plan of its file (`basePlan ?? plan` – without the buffers). */
export type CountedDay = Pick<DayContext, 'plan' | 'basePlan' | 'snapshot'>

/** The plan the change was counted on (`basePlan ?? plan`) with `starts` (by id) laid on and the blocks it puts in (`added`). */
export function planAfter(ctx: CountedDay, starts: readonly PushedStart[], added: readonly PlanBlock[] = []): PlanBlock[] {
  const at = new Map(starts.map((p) => [p.block.id, p.startMin]))
  return [...(ctx.basePlan ?? ctx.plan).map((b) => (at.has(b.id) ? { ...b, startMin: at.get(b.id)! } : b)), ...added]
}

/**
 * The one rule of a save counted on the window's plan („Ułóż”, „Zamień”, „Wstaw regenerację tutaj” – T2927, replaces T2870, T2878,
 * T2920–T2924): the day's plan counted from the file as it is in the turn of the save, by the very function the window's plan was
 * counted with (`dayPlan` of the model's snapshot – the template, the series, the sessions' answers, cancelled and moved blocks, anchors),
 * compared with the window's plan by what the forecast lays the blocks by (`PLAN_FIELDS`, the order of the ids aside): the same –
 * `stands` (it may be written); the plan after the change (`after`) – `already` („Plan już jest tak ułożony.”: another computer, an earlier
 * click, T622); anything else – `changed` (nothing written: „Plan zmienił się…”).
 */
export function countedPlan(raw: RawRecord, date: string, ctx: CountedDay, after: readonly PlanBlock[]): PlanStanding {
  const now = planKey(dayPlan(ctx.snapshot, dayFileFrom(raw, date)))
  if (now === planKey(ctx.basePlan ?? ctx.plan)) return 'stands'
  return now === planKey(after) ? 'already' : 'changed'
}

/**
 * A change of the plan that pushes blocks apart (D367, rozsuwanie): the change and the pushed blocks' new starts as one
 * edit of the day's file, in its turn. Saved – the bar keeps „Przesunięto N bloków · Cofnij” (the main process, as after
 * a variant, D313): its „Cofnij” takes this one edit back, the day's file as it was before it. Nothing pushed – the change
 * alone, as before. `line` false – the window says it with its own „Cofnij” (N3 „Wstaw regenerację tutaj”, as „Dodaj” of the week,
 * D400): the bar gets the marker's trigger only, no second „Cofnij”. `stands` – what the file in its turn says of the plan the change was
 * counted on (`countedPlan`, T2927): anything but `stands` – nothing is written, `sent.standing` says why.
 */
export async function pushDayBlocks(
  date: string,
  seen: RawRecord | null,
  change: (raw: RawRecord) => RawRecord,
  pushed: readonly PushedStart[],
  sent: { entry: EditEntry | null; made: RawRecord | null; standing?: PlanStanding; state?: SendState; guard?: () => boolean; blocked?: boolean } = { entry: null, made: null },
  line = true,
  stands?: (raw: RawRecord) => PlanStanding
): Promise<EditOutcome[] | null> {
  const out = await trySaveWith(async () => {
    // T3361: `guard` – asked in the turn of the write (a question about the day waiting): nothing written, `blocked` says so.
    sent.blocked = sent.guard?.() === true
    if (sent.blocked) return []
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    sent.standing = stands?.(dayRaw(before, date)) ?? 'stands'
    if (sent.standing !== 'stands') return []
    const after = withPushed(dayRaw(before, date), date, change, pushed)
    sent.entry = editOf(paths.day(date), before, after)
    sent.made = sent.entry?.create ? after : null
    return [sent.entry]
    // `sent.state` – whether it was sent (a fate not known after the send is a question to its caller, `saveAnswer`).
  }, sent.state)
  if (isSaved(out) && sent.entry && pushed.length) {
    try {
      await (line ? window.rd.planPushed(date, pushed.length, sent.entry, sent.made) : window.rd.planPushed(date, pushed.length, sent.entry, sent.made, false))
    } catch {
      // The plan is saved; only the bar's „Cofnij” of it is missing (the main process is closing).
    }
  }
  return out
}

/**
 * A block dropped onto another one saved (D492): the change and the blocks it pushes apart as one edit of the day (`pushDayBlocks`),
 * then said – `text` („Równolegle z …”, or the note of a full group): nothing pushed – with „Cofnij” for 10 s (the edit taken back
 * while the file stands as it left it); pushed – the bar's line „Przesunięto N bloków · Cofnij” takes it back, the window only
 * says it (as a new block, `newBlocksToast`).
 */
export async function saveParallel(date: string, seen: RawRecord | null, plan: readonly PlanBlock[], c: ParallelChange, openId: string | null, lies?: MoveLies): Promise<EditOutcome[] | null> {
  const sent: { entry: EditEntry | null; made: RawRecord | null } = { entry: null, made: null }
  const pushed = pushedStarts(plan, c)
  // D428: blocks of an unchecked calendar pushed too – the window says so (the bar's line never does), as after a drag.
  const hidden = hiddenBlocksAmong(pushed.map((p) => p.block), openId)
  const text = hidden ? `${c.text} · ${pushedText(pushed.length, hidden)}` : c.text
  const out = await pushDayBlocks(date, seen, (r) => putChange(r, date, plan, c), pushed, sent)
  if (!isSaved(out) || !sent.entry) return out
  // D708: it lies on other blocks – the line of „Dziś” with „Rozsuń” and „Cofnij”.
  if (lies?.text) showMoveLine(date, sent.entry, sent.made, `${text} · ${lies.text}`, lies.act)
  else if (pushed.length) toast(text, 'info')
  else undoEditToast(date, sent.entry, sent.made, text)
  return out
}

/**
 * D720: two blocks of the day dragged to swap places, saved – the change of the one dragged with the other among its others (`swapChange`) as one edit
 * of the day (`pushDayBlocks`, nothing pushed – D708), then said as the cheapest swap says it (`swappedText`, `swapToastText` – a block of an unchecked
 * calendar counted, D428): nothing under them – „Zamieniono: A ↔ B” for 10 s with „Cofnij” (`undoEditToast`); lying on other blocks – the line of „Dziś”
 * with „Rozsuń” and „Cofnij” (`showMoveLine`, as a move, D708). No proposal is done by it (T3453: `swapGone` is the cheapest swap's – a swap of yours is
 * no proposal; the next count of the day finds the proposal anew). `begun` – one of the two is a begun block gone by (D706, T3454): the way of its move
 * (`moveBegunBlock`) – the plan first, then its run off the day, the line „Zamieniono: A ↔ B · przebieg zdjęty z dnia · Cofnij”. Saved – true.
 */
export async function saveSwap(date: string, seen: RawRecord | null, plan: readonly PlanBlock[], c: DayChange, pair: { other: PlanBlock; names: readonly [string, string] }, openId: string | null, lies?: MoveLies, begun?: string | null): Promise<boolean> {
  if (!c.was) return false
  const at = (id: string) => c.others.find((o) => o.id === id)?.patch.startMin ?? null
  const starts: PushedStart[] = [{ block: c.was, startMin: c.block.startMin ?? 0 }, { block: pair.other, startMin: at(pair.other.id) ?? pair.other.startMin ?? 0 }]
  const text = swapToastText(swappedText(pair.names[0], pair.names[1]), starts, [c.was.id, pair.other.id], openId)
  const write = async (sent: MoveSent) => ({ out: await pushDayBlocks(date, seen, (r) => putChange(r, date, plan, c), [], sent) })
  if (begun) return moveBegunBlock({ date, id: begun, name: pair.names[0], said: text, save: write, lies: lies ?? { text: null } })
  const sent: MoveSent = { entry: null, made: null }
  const { out } = await write(sent)
  if (!isSaved(out) || !sent.entry) return false
  if (lies?.text) showMoveLine(date, sent.entry, sent.made, `${text} · ${lies.text}`, lies.act)
  else undoEditToast(date, sent.entry, sent.made, text)
  return true
}

/** What a moved block lies on (D708): the words of the line and „Rozsuń” (none – no button). */
export interface MoveLies {
  text: string | null
  act?: GroupAct
}

/**
 * The line of „Dziś” after a move of one block that left it on others (D708 p. 2): `text` („Nakłada się na 2 bloki”), „Rozsuń” (`act`) and
 * „Cofnij” – the move taken back while the file stands as it left it (`undoEditAnswer`). `also` – „Resztę też o ±N min” (D1117).
 */
export function showMoveLine(date: string, entry: EditEntry, made: RawRecord | null, text: string, act?: GroupAct, also?: AlsoAction): void {
  showGroupLine('today', { text, undo: () => undoEditAnswer(date, entry, made), redo: true, ...(act ? { act } : {}), ...(also ? { also } : {}) })
}

/**
 * A saved edit of a day taken back for a line's „Cofnij” (D708; the rule of `undoEditToast`): in its turn, while the file stands as it left it;
 * changed since – it stays, and the answer says so; not saved – `UndoNotDone` (the save said why: the line stays).
 */
export async function undoEditAnswer(date: string, entry: EditEntry, made: RawRecord | null): Promise<string | void> {
  let stood = true
  const o = await trySaveWith(async () => {
    const now = (await dayFilesNow([date], () => null))[date] ?? null
    stood = editStands(entry, now, made)
    return [stood ? inverseEdit(entry, now, made) : null]
  })
  if (!isSaved(o)) throw new UndoNotDone()
  return stood ? undefined : PLAN_CHANGED_TEXT
}

/**
 * A saved edit of a day said for 10 s with „Cofnij” (D492): the edit taken back in its turn while the file stands as it left it
 * (`editStands`, `inverseEdit` – a field changed since is a question); changed since – it stays, and the toast says so.
 */
export function undoEditToast(date: string, entry: EditEntry, made: RawRecord | null, text: string, onUndone?: () => void, also?: AlsoAction): void {
  undoToast(text, () => {
    let stood = true
    void trySaveWith(async () => {
      const now = (await dayFilesNow([date], () => null))[date] ?? null
      stood = editStands(entry, now, made)
      return [stood ? inverseEdit(entry, now, made) : null]
    }).then((o) => {
      if (isSaved(o) && !stood) toast(PLAN_CHANGED_TEXT, 'info', 6000)
      // `onUndone` – the edit taken back (the cheapest swap's proposal comes back at once, T2643).
      else if (isSaved(o)) onUndone?.()
    })
  }, { redo: true, ...(also ? { also } : {}) })
}

/**
 * D975: what one block moved or stretched by hand says when nothing lies on it and nothing is pushed (`undoEditToast`): „Przeniesiono „X” na 09:15”,
 * „Zmieniono długość „X”: 09:15–10:45” (the start and the end as the axis shows them). A moved block of the week on another day – `weekMoveText`.
 */
export const movedText = (name: string, startMin: number): string => `Przeniesiono „${name}” na ${logicalClock(startMin)}`
export const resizedText = (name: string, startMin: number | undefined, durationMin: number): string =>
  startMin == null ? `Zmieniono długość „${name}”` : `Zmieniono długość „${name}”: ${logicalClock(startMin)}–${logicalClock(startMin + durationMin)}`

export { PLAN_CHANGED_TEXT }

// The key of the morning plan's answer „Zostaw” to „Ułóż pod energię” in the day's `asked` (D377) – with the answers of „Zatwierdź” (D1076).
export { ENERGY_ORDER_ASKED }

/**
 * The morning plan's „Ułóż pod energię” (D369, D374, D377): the variant of today's plan, or null – none, or left („Zostaw”)
 * for the day (its answer in the day's file, as the plan's other questions: on every computer, to the day's end).
 */
export function energyOrderFor(m: EnergyOrderDay, names: Names): Variant | null {
  if (m.dayFile?.asked[ENERGY_ORDER_ASKED] != null) return null
  const naming = namingOf(m.ctx, m.state.facts)
  return energyOrderVariant(m.ctx, m.state, m.energy, (b) => nameById(b.id, naming, names))
}

/** What the morning plan counts „Ułóż pod energię” on: the day as counted (`DayModel`). */
type EnergyOrderDay = { ctx: DayContext; state: DayState; energy: EnergyState; dayFile: DayFile | null }

/** The minutes of the clock one count of „Ułóż pod energię” holds for at most (T616). */
export const ENERGY_ORDER_HOLD_MIN = 5

/**
 * What „Ułóż pod energię” depends on in the day counted at a minute (T616): the plan and the snapshot, the routines' costs (D512,
 * T2627), the wake of the day and of the next one and the bedtime's forecast (where the lowest energy is looked for), the log, the energy module and
 * the calibration, the lowest energy from now, the answer „Zostaw”, where the forecast places the blocks (a running one by
 * its end – its start is now) and the clock in steps of `ENERGY_ORDER_HOLD_MIN` (the lowest from now moves with the time).
 * The window's count every 30 s changes it at most every 5 min, a block due now (placed at now) – each minute.
 */
export function energyOrderKey(m: EnergyOrderDay): string {
  const places = m.state.forecast.map((p) => `${p.block.id}:${p.running ? '' : p.from}:${p.to}:${p.bg ? 1 : 0}`).join(',')
  const last = m.ctx.events.at(-1) as { id?: unknown } | undefined
  return [
    JSON.stringify(m.ctx.plan),
    JSON.stringify(m.ctx.snapshot),
    // The costs of the routines (D512): a cost changed in „Rutyny” changes the blocks' costs, not the plan nor the log.
    JSON.stringify(m.ctx.routineCosts ?? null),
    // D648: the routines counted in no energy while not begun in the background – a switch in „Rutyny” changes neither the plan nor the log.
    JSON.stringify(m.ctx.routinesNoEnergy ?? null),
    m.ctx.wakeMin,
    m.ctx.nextWakeMin,
    m.state.bedtime.forecast,
    Math.floor(m.state.now / ENERGY_ORDER_HOLD_MIN),
    m.ctx.events.length,
    String(last?.id ?? ''),
    m.energy.enabled,
    m.energy.variants,
    // D688: today from now on as the lanes count it (what the search counts).
    lowestEnergy(energyNow(m.ctx, m.state, m.energy)) ?? '',
    m.dayFile?.asked[ENERGY_ORDER_ASKED] ?? '',
    places
  ].join('|')
}

/** The last variant counted for the morning plan, by its key and the names it was named with. */
let lastOrder: { key: string; names: Names; value: Variant | null } | null = null

/** The same names: the settings are in the key; the window makes `Names` anew at each count, its lists stay. */
const sameNames = (a: Names, b: Names) => a.rd === b.rd && a.routines === b.routines && a.requests === b.requests

/**
 * `energyOrderFor` counted again only when its key changes (T616): the search (orders of each gap, the day counted again)
 * runs in the window's thread – not for a count of the day that only moved the clock within its step.
 */
export function energyOrderCached(m: EnergyOrderDay, names: Names): Variant | null {
  const key = energyOrderKey(m)
  if (lastOrder && lastOrder.key === key && sameNames(lastOrder.names, names)) return lastOrder.value
  const value = energyOrderFor(m, names)
  lastOrder = { key, names, value }
  return value
}

/** The memory of `energyOrderCached` emptied (tests: one file's day never answers for another's). */
export function resetEnergyOrderCache(): void {
  lastOrder = null
}

/** The window's note when „Ułóż” finds the plan as it would make it (D379). */
export const PLAN_ALREADY_TEXT = 'Plan już jest tak ułożony.'

/** „Zostaw” of the morning plan's „Ułóż pod energię” (D377): the card does not come back that day. */
export function leaveEnergyOrder(date: string, seen: RawRecord | null): Promise<EditOutcome[] | null> {
  return saveDay(date, seen, (r) => setAsked(r, ENERGY_ORDER_ASKED, 'leave'))
}

/**
 * „Pomiń” of a sprawa on the morning plan's card of due dates (D409, T855): its answer in the day's `asked` – the card
 * leaves it out to the day's end, on every computer (`deadlineCases`). „Na Dziś” is `moveCase(id, 'today')`.
 */
export function skipDeadline(date: string, seen: RawRecord | null, id: string): Promise<EditOutcome[] | null> {
  return saveDay(date, seen, (r) => deadlineSkippedRaw(r, date, id))
}

/** The new starts of „Ułóż pod energię” (D369) as blocks of the plan the window knows (one gone from it meanwhile – left out). */
export function variantStarts(plan: readonly PlanBlock[], v: Pick<Variant, 'changes'>): PushedStart[] {
  return v.changes.flatMap((c) => {
    const block = c.k === 'start' ? plan.find((b) => b.id === c.block) : undefined
    return block && c.k === 'start' ? [{ block, startMin: c.startMin }] : []
  })
}

/**
 * „Ułóż pod energię” from the morning plan (D369, D374): the new starts as one edit of today's file, in its turn, each over
 * the block as the file holds it then. Saved – the bar keeps „Przestawiono: <label> · Cofnij” (the main process, as after
 * a variant picked in the bar, D313): its „Cofnij” takes this one edit back.
 */
export async function arrangeDayBlocks(date: string, seen: RawRecord | null, starts: readonly PushedStart[], label: string, ctx?: CountedDay): Promise<{ out: EditOutcome[] | null; already: boolean }> {
  const { out, sent } = await saveStarts(date, seen, starts, ctx)
  if (sent.already) return { out, already: true }
  if (isSaved(out) && sent.entry) {
    try {
      await window.rd.planArranged(date, label, sent.entry, sent.after)
    } catch {
      // The plan is saved; only the bar's „Cofnij” of it is missing (the main process is closing).
    }
  }
  return { out, already: false }
}

/**
 * New starts of blocks as one edit of the day's file, in its turn, each over the block as the file holds it then („Ułóż”, „Zamień”).
 * `sent.already` – the file in its turn already so (another computer, an earlier click): nothing written, the note said (D379, T622);
 * `sent.changed` – the plan the starts were counted on is no more in the file (a block moved meanwhile – an earlier click, another
 * computer, `countedPlan` on the model's day `ctx`, T2927): nothing written, the window says `PLAN_CHANGED_TEXT`; `sent.entry` – the edit sent,
 * `sent.after` – the file it made when it had none.
 */
async function saveStarts(date: string, seen: RawRecord | null, starts: readonly PushedStart[], ctx?: CountedDay): Promise<{ out: EditOutcome[] | null; sent: { already: boolean; changed: boolean; entry: EditEntry | null; after: RawRecord | null } }> {
  const sent: { made: boolean; already: boolean; changed: boolean; entry: EditEntry | null; after: RawRecord | null } = { made: false, already: false, changed: false, entry: null, after: null }
  const out = await trySaveWith(async () => {
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    const raw = dayRaw(before, date)
    // T2927: the file in its turn counted to the plan the starts were counted on (`ctx` – the model's day; none – as before T2870).
    const standing: PlanStanding = ctx ? countedPlan(raw, date, ctx, planAfter(ctx, starts)) : 'stands'
    sent.changed = standing === 'changed'
    if (sent.changed) return []
    // Already so (another computer, an earlier click): as an edit that changes nothing – „Plan już jest tak ułożony.”.
    sent.made = true
    if (standing === 'already') return []
    const after = withPushed(raw, date, (r) => r, starts)
    sent.entry = editOf(paths.day(date), before, after)
    sent.after = sent.entry?.create ? after : null
    return [sent.entry]
  })
  if (sent.changed) toast(PLAN_CHANGED_TEXT, 'info', 6000)
  else if (sent.made && !sent.entry) {
    sent.already = true
    toast(PLAN_ALREADY_TEXT, 'info')
  }
  return { out, sent }
}

/** The words of „Najtańsza zamiana” (N22, T2624): the line by the warning of energy and the toast after „Zamień”. */
export const swapLineText = (a: string, b: string, s: Pick<CheapestSwap, 'before' | 'after'>): string => `Najtańsza zamiana: ${a} ↔ ${b} – najniższa energia dnia ${s.before} → ${s.after}`
export const swappedText = (a: string, b: string): string => `Zamieniono: ${a} ↔ ${b}`

/**
 * „Zamień” of the cheapest swap (N22, D598, T2625): its new starts as one edit of the day's file, the way of „Ułóż” (`saveStarts`) –
 * but no line in the bar (D229: the bar stays as it is): the window says „Zamieniono: A ↔ B” for 10 s with „Cofnij” (the edit taken
 * back while the file stands as it left it, `undoEditToast`; a block changed since – it stays, and the toast says so) – with the
 * blocks of an unchecked calendar it moves said (`swapToastText`, D428, T2630, T2637); `openId` – the block whose panel is open (shown
 * in spite of its calendar, D427). The swap is done (`swapGone`, T2643) before the save starts – no line shows it while the save
 * runs, nor after (a new file or a new key on the way) – and not done again when the save fails, or when its „Cofnij” takes it back
 * (the proposal comes back at once).
 */
export async function swapDayBlocks(date: string, seen: RawRecord | null, starts: readonly PushedStart[], swap: Pick<CheapestSwap, 'a' | 'b' | 'changes'>, text: string, openId: string | null = null, ctx?: CountedDay): Promise<{ out: EditOutcome[] | null; already: boolean; saved: boolean }> {
  swapGone(date, swap)
  const { out, sent } = await saveStarts(date, seen, starts, ctx)
  if (sent.already) return { out, already: true, saved: false }
  const saved = isSaved(out) && sent.entry != null
  if (saved) undoEditToast(date, sent.entry!, sent.after, swapToastText(text, starts, [swap.a, swap.b], openId), () => swapBack(date, swap))
  else swapBack(date, swap)
  return { out, already: false, saved }
}

/**
 * The toast of „Zamień” with what an unchecked calendar hides among the blocks it moves (D428, T2637), as the window's other lines
 * say it: one of the pair hidden – at the pair, „Zamieniono: A ↔ B (1 ukryty)”; hidden among the other blocks it moves (those after
 * `a` laid out anew, T2631) – „· Przesunięto 2 bloki (w tym 1 ukryty)”, counting only those other blocks. Nothing hidden – the words.
 */
export function swapToastText(text: string, starts: readonly PushedStart[], pair: readonly [string, string], openId: string | null = null): string {
  const inPair = starts.filter((p) => pair.includes(p.block.id)).map((p) => p.block)
  const others = starts.filter((p) => !pair.includes(p.block.id)).map((p) => p.block)
  const pairHidden = hiddenBlocksAmong(inPair, openId)
  const othersHidden = hiddenBlocksAmong(others, openId)
  const atPair = pairHidden ? ` (${countLabel(pairHidden, 'ukryty', 'ukryte', 'ukrytych')})` : ''
  return `${text}${atPair}${othersHidden ? ` · ${pushedText(others.length, othersHidden)}` : ''}`
}

/** What the cheapest swap is counted on: the day as counted (`DayModel`). */
type SwapDay = ProposalDay

/** The days the swaps done are kept for (T2640). */
export { GONE_DAYS }

/** A swap by what it does (T2643): its two blocks and the new starts it writes. */
export const swapSignature = (s: Pick<CheapestSwap, 'a' | 'b' | 'changes'>): string =>
  `${s.a}|${s.b}|${s.changes.map((c) => (c.k === 'start' ? `${c.block}@${c.startMin}` : c.k)).join(',')}`

/**
 * The memory of the cheapest swap (N22, `proposalMemory`): the last swap counted (T2624) by the day's key – as „Ułóż pod energię”
 * (T616) – and its date (T2633); the swaps done by date and their own words (`swapSignature`, T2628, T2634, T2638, T2640, T2643) –
 * „Zamień” saving it, saved, or finding the plan already so; no line of that day shows that swap, whatever key it is counted for. Held
 * while a new key is counted only with both its blocks in the plan (T2639).
 */
export const swapMemory = proposalMemory<CheapestSwap>({
  what: 'Najtańsza zamiana',
  search: (m) => cheapestSwap(m.ctx, m.state, m.energy),
  signature: swapSignature,
  holds: (m, s) => m.ctx.plan.some((b) => b.id === s.a) && m.ctx.plan.some((b) => b.id === s.b)
})

/**
 * What the cheapest swap of a day depends on (T2624, T2636): its date and what „Ułóż pod energię” depends on (`energyOrderKey`);
 * null – no warning of energy at the reserve, nothing to count (the side panel renders at every count of the day). Once per day
 * counted – the window passes it on to `cheapestSwapPeek` and `cheapestSwapCached`.
 */
export const cheapestSwapKeyOf = (m: SwapDay): string | null => (reserveWarned(energyNow(m.ctx, m.state, m.energy)) ? `${m.date}|${energyOrderKey(m)}` : null)

/**
 * The cheapest swap of a day (N22) counted again only when the day changes (`cheapestSwapKeyOf`, T616): the search runs in the
 * window's thread – not for a count of the day that only moved the clock within its step. Null – none (the engine says why). A
 * search that throws (T2641) is said in the console and remembered as none for its key – the line never waits on it again.
 */
export function cheapestSwapCached(m: SwapDay, key: string | null = cheapestSwapKeyOf(m)): CheapestSwap | null {
  return swapMemory.cached(m, key)
}

/** What the line of the cheapest swap shows without the search (T2632, T2633): `fresh` – counted for this key, `due` – to count. */
export interface SwapSeen {
  swap: CheapestSwap | null
  fresh: boolean
  due: boolean
}

/**
 * The cheapest swap as far as it is known without the search (T2632): counted for the day's key – that one; not yet – the swap
 * this line showed last (`shownKey`, T2639), while it is still the last counted, of the same day and both its blocks still in the
 * plan – not fresh (T2633: the line stays while the new key is counted, „Zamień” waits); anything else – none. A swap done that day
 * (`swapGone`, by its words – T2643) – none, fresh or held. `key` null – nothing (no warning).
 */
export function cheapestSwapPeek(m: SwapDay, key: string | null, shownKey: string | null = null): SwapSeen {
  const { value, fresh, due } = swapMemory.peek(m, key, shownKey)
  return { swap: value, fresh, due }
}

/**
 * The swap is done on its day (T2628, T2634, T2638, T2643): „Zamień” saving it (marked before the save), saved, or the plan already
 * so – no line of the day shows it, in any panel, for any key (another day's stays as it was – T2640).
 */
export function swapGone(date: string, swap: Pick<CheapestSwap, 'a' | 'b' | 'changes'>): void {
  swapMemory.done(date, swapSignature(swap))
}

/** The swap is not done after all (T2643): its save failed, or its „Cofnij” took it back – shown again (while it is the one marked). */
export function swapBack(date: string, swap: Pick<CheapestSwap, 'a' | 'b' | 'changes'>): void {
  swapMemory.back(date, swapSignature(swap))
}

/** The memory of `cheapestSwapCached` and of `swapGone` emptied (tests: one file's day never answers for another's). */
export function resetSwapCache(): void {
  swapMemory.reset()
}

/**
 * Time freed in today's plan, saved (D368: a block not begun removed or shortened – `freedByEdit`): the event `plan.freed`
 * in the day's log (D375 – the bars of every computer ask „Luka N min · Przesuń resztę wcześniej · Zostaw”, also after a
 * restart). Its failure loses only the question – the plan is saved, so no toast.
 */
export async function tellFreed(date: string, freed: Freed | null): Promise<void> {
  if (!freed) return
  try {
    await window.rd.logEvents([{ k: 'plan.freed', day: date, block: freed.block, how: freed.how, place: freed.place, minutes: freed.minutes }])
  } catch {
    // The plan is saved; only the bar's question about the gap is missing.
  }
}

/** The words of „Pomiń” of the check-in: written, not written (the window skips it all the same), „Cofnij” not written. */
export const CHECKIN_SKIPPED_TEXT = 'Pominięto pytania o objawy.'
export const CHECKIN_SKIP_UNSAVED_TEXT = 'Nie zapisano pominięcia – przypomnienie może jeszcze wrócić.'
export const CHECKIN_UNSKIP_UNSAVED_TEXT = 'Nie cofnięto pominięcia w zapisie dnia – spróbuj za chwilę.'

/**
 * „Pomiń” of the morning's check-in (UX13). Nothing waits on the log (D72): the window skips it at once (`skipCheckin`, D563 B5),
 * then the day's log gets its mark in the background (`checkinSkipId`, the timer's `mark`) – the card does not ask again after a
 * restart nor on another computer (`checkinOpen`), the morning plan's reminder counts the check-in as done. Written: a toast with
 * „Cofnij” (`unmark` and the window's skip taken off – the log has no other way back). Given before (`answered` – another
 * computer's „Pomiń”): nothing to say. Refused – the day's logs not all readable now (`timerClick`'s answer), or the IPC throws
 * (no data folder open, a write of the log failed): only a toast in our words (never the IPC's „Error invoking remote method”);
 * the card stays skipped here, the reminder may come back. True – in the log.
 */
export async function skipCheckinDay(date: string): Promise<boolean> {
  skipCheckin(date)
  const r = await timerClick({ a: 'mark', question: checkinSkipId(date), answer: 'skip', day: date })
  if (r.ok) {
    undoToast(CHECKIN_SKIPPED_TEXT, () => unskipCheckinDay(date))
    return true
  }
  if (r.code === 'answered') return true
  toast(CHECKIN_SKIP_UNSAVED_TEXT, 'error')
  return false
}

/** D1055: the toast of „Nie zaczynaj” given on a tile (with „Cofnij”). */
export const selfStartSkippedToast = (name: string): string => `${name} – nie zacznie się sam`
/** D1055: why „Nie zaczynaj” (or its „Cofnij”) of a tile did nothing – the log could not be written. */
export const SELF_START_UNSAVED_TEXT = 'Nie udało się zapisać „Nie zaczynaj” – spróbuj jeszcze raz.'

/**
 * D1055 (T6016): „Nie zaczynaj” of a block's start by itself today given on its tile – the same mark of the day as the bar's line (`question.answer`
 * `skip` of `autoStart:<dzień>:<blok>`), with „Cofnij” in the toast; `skipped` – taken off already: the click takes it back (`unmark`). True – in the log.
 */
export async function skipSelfStart(date: string, blockId: string, name: string, skipped: boolean): Promise<boolean> {
  const question = selfStartLineId(date, blockId)
  const undo = async () => {
    const r = await timerClick({ a: 'unmark', question, day: date })
    if (!r.ok) toast(SELF_START_UNSAVED_TEXT, 'error')
    return r.ok
  }
  if (skipped) return undo()
  const r = await timerClick({ a: 'mark', question, answer: SELF_START_SKIP, day: date })
  if (!r.ok) {
    // Given already (the bar, the other computer): it is so – nothing to say.
    if (r.code === 'answered') return true
    toast(SELF_START_UNSAVED_TEXT, 'error')
    return false
  }
  undoToast(selfStartSkippedToast(name), () => void undo())
  return true
}

/** „Cofnij” of „Pomiń”: the window asks the check-in again, and the log's mark is taken back (`unmark`). */
async function unskipCheckinDay(date: string): Promise<void> {
  if (useUi.getState().checkinSkipped === date) useUi.setState({ checkinSkipped: null })
  const r = await timerClick({ a: 'unmark', question: checkinSkipId(date), day: date })
  if (!r.ok) toast(CHECKIN_UNSKIP_UNSAVED_TEXT, 'error')
}

/**
 * A click of the timer whose failure (the IPC throws) is an answer, not an unhandled rejection. Written – the window reads the data again at once (1.43.0:
 * never only by the main process's signal of a change).
 */
async function timerClick(req: TimerIn): Promise<TimerResult> {
  let r: TimerResult
  try {
    r = await window.rd.timer(req)
  } catch (e) {
    return { ok: false, why: e instanceof Error ? e.message : String(e), confirm: null }
  }
  if (r.ok) await reloadData()
  return r
}

async function clickTimer(block: string, date: string, a: 'removeBegun' | 'undoRemove'): Promise<{ ok: boolean; why: string | null; code: TimerResult['code'] }> {
  const r = await timerClick({ a, block, day: date })
  return { ok: r.ok, why: r.why ?? null, code: r.code }
}

/**
 * The bottom edge of a running block dropped on the axis (D365): the click `resize` to the instant `to` (ms) – first without
 * `confirm` (up to the boundary it is written at once; past it nothing is written and the answer carries the cost), then
 * with it („Potwierdź”). The IPC throwing is an answer, not an unhandled rejection.
 */
export const clickResize = (block: string, date: string, to: number, confirm: boolean): Promise<TimerResult> => timerClick({ a: 'resize', block, day: date, to, ...(confirm ? { confirm: true } : {}) })

/**
 * D706: a begun block (ended, or paused) dragged on the axis of „Dziś” to now or later. The plan first – its new hour, the same edit as any move (`save`:
 * „Dziś”'s `saveChange`; meanwhile the block still stands where it ran, so nothing of the day starts it by its old hour) –, then its run off the day (the
 * timer's `unrun`: the day folds as if it never began – the energy, the grades); `unrun` refused – the plan goes back and it is said (a block that has not
 * begun meanwhile – the move alone). The line of „Dziś” „Przeniesiono: <nazwa> · przebieg zdjęty z dnia[ · Nakłada się …] · [Rozsuń ·] Cofnij”: its
 * „Cofnij” brings the run back first (`rerun`; refused – said, the plan stays), then the plan (while the file stands as the move left it).
 * T3360 (final review, replaces part of T3359): a day with a question about it waiting (`dayAsked` – the questions of the view; the queue's overlay of a
 * pending edit is no write) – the move is refused at once (`MOVE_ASKED_TEXT`), nothing saved, nothing taken off. A plan's write that is not saved at once
 * (`moveFate`: a question, or sent with its fate not known) takes nothing off, neither now nor later – one word (`moveFateSaid`), the save's own notice
 * not besides it (`SendState.saysPending`). An empty edit (the plan has this hour already) – the run off the day all the same, nothing of the plan to
 * take back.
 */
export async function moveBegunBlock(o: MoveBegun): Promise<boolean> {
  // T3361: the question is asked in the turn of the write (`guard` through `pushDayBlocks`, as `moveWithinDay`) – never one read before it.
  const sent: MoveSent = { entry: null, made: null, state: { afterSend: false, saysPending: true }, guard: () => dayAsked([o.date]) }
  const r = await o.save(sent)
  if (sent.blocked) {
    toast(MOVE_ASKED_TEXT, 'info', 8000)
    return false
  }
  const fate = moveFate(r.out, sent.state)
  if (fate !== 'saved') {
    moveFateSaid(fate)
    return false
  }
  return unrunAfterMove(o, sent.entry, sent.made)
}

/** T3360: a move of a begun block gone by is refused while a day it touches has a question waiting („Dziś”, „Tydzień”). */
export const MOVE_ASKED_TEXT = 'Najpierw odpowiedz na pytanie o ten dzień – potem przeniesiesz blok.'
/** T3361: … the question is about the day it goes to (another one): named. */
export const moveAskedText = (day?: string): string => (day ? `Najpierw odpowiedz na pytanie o dzień ${plDateWithWeekday(day)} – potem przeniesiesz blok.` : MOVE_ASKED_TEXT)
/** T3361: dropped where its plan has it already (nothing to write) – its run stays, nothing to take back. */
export const MOVE_EMPTY_TEXT = 'Blok już stoi w tym miejscu – przebieg został w dniu.'

/** T3360: whether one of the days `dates` has a question about its file waiting for your answer (the view's questions – never a file read through the queue's overlay). */
export function dayAsked(dates: readonly string[]): boolean {
  const rels = new Set(dates.map((d) => paths.day(d)))
  return (useData.getState().view?.questions ?? []).some((q) => rels.has(q.rel))
}

/** What became of the plan's write of a move of a begun block (T3360, T3361 – one rule for „Dziś” and „Tydzień”). */
export type MoveFate = 'saved' | 'asked' | 'unknown' | 'empty' | 'refused'

/**
 * T3361 (replaces part of T3360): the plan's write of a move as the run reads it – written into the files, every entry (`applied`): `saved`; nothing to write
 * (`out` empty – the plan has this hour already): `empty`; one refused (`outcomeFate` – a broken file, withdrawn): `refused` (its error said by the save);
 * a question or an edit `waiting` (for whatever reason – the folder away, behind a question, after its owner: no write of the file yet): `asked`; sent with
 * no whole answer (`out` null after the send): `unknown`. Only `saved` takes the run off the day.
 */
export function moveFate(out: readonly EditOutcome[] | null, state?: SendState): MoveFate {
  if (out == null) return state?.afterSend ? 'unknown' : 'refused'
  if (!out.length) return 'empty'
  if (out.every((o) => o.status === 'applied')) return 'saved'
  return out.some((o) => outcomeFate(o) === 'refused') ? 'refused' : 'asked'
}

/** T3360, T3361: the one word of a move not saved – its run stays in the day; refused – the save said why. */
export function moveFateSaid(fate: MoveFate): void {
  if (fate === 'asked') toast(UNRUN_ASKED_TEXT, 'info', 8000)
  else if (fate === 'unknown') toast(UNRUN_UNKNOWN_TEXT, 'info', 8000)
  else if (fate === 'empty') toast(MOVE_EMPTY_TEXT, 'info', 8000)
}

/** What the save of the move fills in: its edit, the file it made, whether it was sent (`SendState` – a fate not known after the send is no save). */
export interface MoveSent {
  entry: EditEntry | null
  made: RawRecord | null
  state?: SendState
  /** T3361: asked in the turn of the write – true: nothing is written (`blocked`). */
  guard?: () => boolean
  blocked?: boolean
}

/** What a move of a begun block gone by needs (`moveBegunBlock`). */
export interface MoveBegun {
  date: string
  id: string
  name: string
  /** The words of the line instead of „Przeniesiono: <name>” (D720: „Zamieniono: A ↔ B”). */
  said?: string
  save: (sent: MoveSent) => Promise<{ out: EditOutcome[] | null }>
  lies: MoveLies
}

/** T3360: the move of a begun block became a question – its run stays in the day (no promise of later). */
export const UNRUN_ASKED_TEXT = 'Przeniesienie czeka na zapis – przebieg został w dniu.'
/** T3360: the move was sent and its fate is not known – its run stays in the day. */
export const UNRUN_UNKNOWN_TEXT = 'Nie wiem, czy przeniesienie się zapisało – przebieg został w dniu.'
/** The timer could not be asked (IPC): our words, never Electron's. */
export const UNRUN_FAILED_TEXT = 'przebieg nie zszedł z dnia – sprawdź oś'
/** … and for its „Cofnij” (`rerun`): „Nie cofnięto: przebieg nie wrócił – sprawdź oś”. */
export const RERUN_FAILED_TEXT = 'przebieg nie wrócił – sprawdź oś'

/** A click of the timer whose IPC may throw: its answer – `failed` (our words, never Electron's, T3197) when it throws; the error to the console. */
export async function timerSaid(req: TimerIn, failed: string): Promise<TimerResult> {
  try {
    return await window.rd.timer(req)
  } catch (e) {
    console.warn('D706: przebieg przeniesionego bloku', e)
    return { ok: false, why: failed, confirm: null }
  }
}

/** After the move is written: the run off the day (`unrun`); refused – the plan goes back; the line with one „Cofnij” of both. */
function unrunAfterMove(o: MoveBegun, entry: EditEntry | null, made: RawRecord | null): Promise<boolean> {
  // Only a written move (`moveFate` 'saved' – never an empty edit, T3361) comes here.
  return unrunAfter({
    view: 'today',
    date: o.date,
    id: o.id,
    // A block whose start was taken back meanwhile (`notBegun`) had no run to take off: the line says the move alone.
    text: (ran) => [runOffText(o.said ?? `Przeniesiono: ${o.name}`, ran), o.lies.text].filter((x): x is string => !!x).join(' · '),
    ...(o.lies.act ? { act: o.lies.act } : {}),
    // An empty edit (the plan had this hour) – nothing of the plan to take back.
    back: async () => undoneWith(entry ? ((await undoEditAnswer(o.date, entry, made)) ?? undefined) : undefined),
    refused: async () => {
      if (entry) await undoEditAnswer(o.date, entry, made)
    }
  })
}

/** What the run of a moved block gone by needs once its plan is written (`unrunAfter`). */
export interface UnrunAfter {
  /** The view whose line says it („Dziś”, the columns). */
  view: Extract<GroupView, 'today' | 'week'>
  /** The block whose run leaves the day, and its day. */
  date: string
  id: string
  /** The words of the line – `ran` false: it had no run to take off (its start taken back meanwhile). */
  text: (ran: boolean) => string
  act?: GroupAct
  /** The plan's „Cofnij” (after the run is back). */
  back: () => Promise<GroupAnswer>
  /** The plan taken back when the run cannot leave the day. */
  refused: () => Promise<unknown>
}

/**
 * D706 – one way of „Dziś”, the columns and a swap (D720): after the plan of a move of a begun block gone by is written, its run off the day (the timer's
 * `unrun`); refused – the plan goes back (`refused`) and it is said. The line of `view` with one „Cofnij”: the run back first (`rerun`; refused – said, the
 * plan stays: e.g. the block began again since), then the plan (`back`). True – taken off (or there was no run).
 */
export async function unrunAfter(o: UnrunAfter): Promise<boolean> {
  const u = await timerSaid({ a: 'unrun', block: o.id, day: o.date }, UNRUN_FAILED_TEXT)
  if (!u.ok && u.code !== 'notBegun') {
    toast(`Nie przeniesiono: ${u.why ?? 'przebieg nie zszedł z dnia'}`, 'error', 6000)
    await o.refused().catch(() => undefined)
    return false
  }
  let runBack = u.ok
  const undo = async (): Promise<GroupAnswer> => {
    if (runBack) {
      const b = await timerSaid({ a: 'rerun', block: o.id, day: o.date }, RERUN_FAILED_TEXT)
      if (!b.ok) return `Nie cofnięto: ${b.why ?? RERUN_FAILED_TEXT}`
      runBack = false
    }
    return o.back()
  }
  showGroupLine(o.view, { text: o.text(u.ok), undo, ...(o.act ? { act: o.act } : {}) })
  return true
}

/** The edit of the plan did not go and will not: nothing was sent, or the file is broken (a conflict stays as a question and may still pass). */
const refusedEdit = (out: readonly EditOutcome[] | null): boolean => out == null || out.some((o) => o.status === 'broken')

/** T3388: the word of a removal's toast – „Odwołany” for a block of the snapshot cancelled before it began, else „Usunięty” (also one of yours cancelled – `asRemoved`). */
export const removalWord = (inSnapshot: boolean, begun: 'no' | 'over' | 'open', asRemoved = false): string => (inSnapshot && begun === 'no' && !asRemoved ? 'Odwołany' : 'Usunięty')

/**
 * A block leaves the day: one of yours is taken out of the file, one of the snapshot is cancelled for the day. „Cofnij”
 * for 10 s brings it back (spec „Usuwanie”) – the opposite of this one change on the file as it is then, so another
 * change made meanwhile stays (A6-07). Nothing says „usunięty” when it was not saved (A6-08).
 *
 * A block that has begun (`begunAs`, D336) is „usunięty”, its run staying in the day outside the plan; one that runs or
 * waits paused (`'open'`) ends now first. The half that can refuse comes first, both ways. Removing: the end first (refused:
 * nothing is removed; a block that is over meanwhile, or whose start was taken back, is only taken out of the plan); the
 * end is taken back only when the plan's edit is refused for good – a conflict stays a question that may pass later, and the
 * block then stays closed. „Cofnij”: the plan first (it may be refused), then the end; if the end cannot be taken back, the
 * plan goes as it was after the removal. Every failure is said.
 */
export async function removeDayBlock(date: string, seen: RawRecord | null, b: PlanBlock, inSnapshot: boolean, name: string, begunAs: 'no' | 'over' | 'open' = 'no', asRemoved = false): Promise<boolean> {
  let begun = begunAs
  let gone = b
  // The file as this removal left it: what „Cofnij” stands on while the file cannot be read (never „no file”).
  let left: RawRecord | null = null
  let ends = begun === 'open'
  // The clicks below can find the block otherwise than the view showed it (an end by the leader, a start taken back).
  if (ends) {
    const r = await clickTimer(b.id, date, 'removeBegun')
    if (!r.ok && r.code === 'alreadyOver') ends = false
    else if (!r.ok && r.code === 'notBegun') {
      ends = false
      begun = 'no'
    } else if (!r.ok) {
      toast(`Nie usunięto: ${r.why ?? 'blok nie skończył się'}`, 'error', 6000)
      return false
    }
  }
  // The block's own attachments go with it in the same edit (D410, T805), laid only once the day's file is (T923): a
  // question about the day keeps them until your answer, „theirs” – live. Its „Cofnij” brings them back.
  let attachments: AttachmentUndo | null = null
  const made = { day: false }
  const out = await trySaveWith(async () => {
    const before = (await dayFilesNow([date], () => seen))[date] ?? null
    const raw = dayRaw(before, date)
    if (!inSnapshot) gone = blockNow(raw, date, b)
    left = inSnapshot ? setCancelled(raw, b.id, true) : takeBlock(raw, b.id)
    const { view, attachments: list } = useData.getState()
    const at = Date.now()
    const removed = removalEdits(view?.attachments ?? [], ownAttachmentIds(list, b.id), at)
    attachments = attachmentUndoOf(removed, at)
    const day = editOf(paths.day(date), before, left)
    made.day = !!day
    return withOwner(day, removed)
  })
  // The day's own entry says what became of the removal (T931): a record of an attachment that met a question is not it.
  const plan = made.day && out ? out.slice(0, 1) : out
  if (!isSaved(plan)) {
    if (ends && refusedEdit(plan)) {
      const r = await clickTimer(b.id, date, 'undoRemove')
      if (!r.ok) toast(`Blok „${name}” nie otworzył się z powrotem: ${r.why ?? 'spróbuj „Pracuję”'} – został poza planem.`, 'error', 8000)
    }
    return false
  }
  const restore = async (): Promise<typeof UNDO_DONE | typeof UNDO_KEPT | undefined> => {
    // A run the removal ended opens again by the timer, after the plan: taken back is known only from its answer, so the plan's write is not the
    // step's own (written after a turn – the stack says „Cofnięto” only by `UNDO_DONE`, T2826).
    if (ends) await Promise.resolve()
    // One edit: the day back and, with it, its attachments (T931).
    const was = { day: false }
    const sent: SendState = { afterSend: false }
    const back = await trySaveWith(async () => {
      const before = (await dayFilesNow([date], () => left))[date] ?? null
      const day = dayFileEdit(date, before, (raw) => (inSnapshot ? setCancelled(raw, b.id, false) : putBlock(raw, gone)))
      was.day = !!day
      return withOwner(day, attachments ? restoreEdits(useData.getState().view?.attachments ?? [], attachments) : [])
    }, sent)
    // Not written: never sent – it stays for another try; refused, a question or an unknown result – said by the save, off the stack.
    if (!isSaved(was.day && back ? back.slice(0, 1) : back)) return ends && back == null && !sent.afterSend ? UNDO_KEPT : undefined
    if (!ends) return undefined
    const r = await clickTimer(b.id, date, 'undoRemove')
    if (r.ok) return UNDO_DONE
    toast(`Nie cofnięto: ${r.why ?? 'blok się nie otworzył'}`, 'error', 6000)
    // The plan goes as the removal left it – the block stays where its run is, outside it – and its attachments with it (D410, T805): never a mix.
    await trySaveWith(async () => {
      const before = (await dayFilesNow([date], () => left))[date] ?? null
      const day = dayFileEdit(date, before, (raw) => (inSnapshot ? setCancelled(raw, b.id, true) : takeBlock(raw, b.id)))
      return withOwner(day, attachments ? removalEdits(useData.getState().view?.attachments ?? [], attachments.ids, attachments.removedAt) : [])
    })
    return undefined
  }
  // A block that has begun is „usunięty” (its run stays), whatever it came from (D336).
  // Done again (Ctrl+Y, N23) only when its undo is edits alone: a block whose run the removal ended opens again by the timer.
  undoToast(`${removalWord(inSnapshot, begun, asRemoved)}: ${name}`, () => restore(), { redo: !ends })
  return true
}


/** What a change of wake counts a day from: its snapshot as the engine has it, and the blocks that stay where they ran. */
export interface WakeDay {
  snapshot: DaySnapshot
  keep: ReadonlySet<string>
}

/**
 * The day as the engine has it now, for a change of wake today: its snapshot (the log's, else computed now) and its begun
 * blocks from the facts folded from its log – no whole day counted (budget, energy), as the change needs neither.
 */
export async function wakeDayOf(date: string): Promise<WakeDay> {
  const { rd, templates, lectures, seriesPlans, routines } = useData.getState()
  const data = await window.rd.dayData(date)
  // A day that cannot be read whole now says nothing sure about its blocks that have begun: nothing is written – except
  // the day as last read with the data folder away (its change waits for the folder, E8b.1).
  if (!dayUsable(data)) throw new Error('log albo plik tego dnia jest teraz nieczytelny – spróbuj za chwilę')
  const events = data.events as AnyEvent[]
  const dayFile = data.dayFile ? dayFileFrom(data.dayFile, date) : null
  const { snapshot } = snapshotOf({ changes: rd.settings, templates, lectures, series: seriesPlans, routines }, { date, events, dayFile, nextFile: null }, marketDay, Date.now())
  return { snapshot, keep: begunIds(foldFacts(gridOf(date), events)) }
}

/**
 * A change of wake of days from the calendar (D334): today as the engine has it (`wakeDayOf`), the rest from the files. Whole
 * inside the caller's busy state; a day that cannot be read now, or a bridge that fails, is said and nothing is written.
 */
export async function setWakeOnDays(dates: readonly string[], today: string, seen: (date: string) => RawRecord | null, wakeMin: number | null, group?: WakeGroup): Promise<boolean> {
  try {
    const days = dates.includes(today) ? { [today]: await wakeDayOf(today) } : {}
    return await setDayWake(dates, seen, wakeMin, days, group)
  } catch (e) {
    toast(`Nie zapisano pobudki: ${e instanceof Error ? e.message : String(e)}`, 'error', 6000)
    return false
  }
}

/**
 * What a change of wake of two or more days says to the calendar's line (D529): how many days it changed and its „Cofnij” – every day back to
 * its wake (and its blocks to their places) only while it stands as this change left it; the answer is the words about the days changed since
 * (they stay as they are), or none. Given, the line replaces the toast of the moved blocks; a change of one day keeps the toast.
 */
export type WakeGroup = (line: { changed: number; undo: () => Promise<string | void> }) => void

type WakeWas = Map<string, { wake: number | null; next: number | null; after: RawRecord; moved: Array<{ id: string; from: number; to: number }> }>

/**
 * The wake of days set (`wakeMin`: the value to store, null – the day follows its type's wake again) and the blocks you
 * placed moved with it, once, in the same write (D334, replaces T450 for those blocks): the blocks of the snapshot follow
 * the wake on their own (`dayPlan`), the day's own flexible blocks before the first fixed one move by `wakeChange`.
 * `days` gives a day's engine snapshot and its begun blocks (which stay); a day without it is counted from the files as
 * a day to come. Every day from its file as it is then (A6-01). When blocks moved „Cofnij” for 10 s gives each day its
 * wake and those blocks back – only what is still as this change left it, so a later change stays (A6-07). D1112: the same „Cofnij” with no block of
 * yours moved – the wake alone moves the morning of the template and the bedtime of the day before. `day` – how the line calls the day („jutro”).
 */
export async function setDayWake(dates: readonly string[], seen: (date: string) => RawRecord | null, wakeMin: number | null, days: Readonly<Record<string, WakeDay>> = {}, group?: WakeGroup, day = ''): Promise<boolean> {
  const { rd, templates, lectures, seriesPlans } = useData.getState()
  const was: WakeWas = new Map()
  // The days this change really changed (a day already at this wake is no change).
  const changed = new Set<string>()
  const out = await trySaveWith(async () => {
    const now = await dayFilesNow(dates, seen)
    changed.clear()
    return dates.map((date) => {
      const before = now[date] ?? null
      const raw = dayRaw(before, date)
      const file = dayFileFrom(raw, date)
      const counted = days[date]
      const snapshot = counted?.snapshot ?? createDay({ date, changes: rd.settings, templates, lectures, series: seriesPlans, dayFile: file, holidays: marketDay, at: null })
      const moved = wakeChange(snapshot, file, wakeMin, counted?.keep)
      let after = setDayField(raw, 'wakeMin', wakeMin)
      for (const b of moved) after = putBlock(after, b)
      const from = new Map(file.blocks.map((b) => [b.id, b.startMin!]))
      was.set(date, { wake: file.wakeMin, next: wakeMin, after, moved: moved.map((b) => ({ id: b.id, from: from.get(b.id)!, to: b.startMin! })) })
      const edit = editOf(paths.day(date), before, after)
      if (edit) changed.add(date)
      return edit
    })
  })
  if (!isSaved(out)) return false
  if (group && changed.size >= 2) {
    const mine: WakeWas = new Map([...was].filter(([d]) => changed.has(d)))
    group({ changed: changed.size, undo: () => undoWakeGroup(mine) })
    return true
  }
  const count = [...was.values()].reduce((n, w) => n + w.moved.length, 0)
  if (changed.size) undoToast(`Pobudka ${day && `${day} `}${wakeMin != null ? logicalClock(wakeMin) : 'z typu dnia'}${count ? `: przesunięto ${countLabel(count, 'blok', 'bloki', 'bloków')}` : ''}`, () => undoWake(was), { redo: true })
  return true
}

/**
 * A change of wake taken back, over the file as it is now: the wake only when it is still the one this change set, and each
 * moved block only when it is still where this change put it – anything changed since stays.
 */
function undoWake(was: WakeWas, kept?: { n: number }): Promise<EditOutcome[] | null> {
  const dates = [...was.keys()]
  return trySaveWith(async () => {
    const now = await dayFilesNow(dates, (d) => was.get(d)?.after ?? null)
    if (kept) kept.n = 0
    return dates.map((date) => {
      const before = now[date] ?? null
      const w = was.get(date)!
      const raw = dayRaw(before, date)
      const file = dayFileFrom(raw, date)
      // The group's „Cofnij” (D529, T1582): a day stands whole or stays whole – its wake changed since, or a moved block of it, and nothing of it is touched.
      if (kept && !(file.wakeMin === w.next && w.moved.every((m) => file.blocks.find((x) => x.id === m.id)?.startMin === m.to))) {
        kept.n++
        return null
      }
      let after = file.wakeMin === w.next ? setDayField(raw, 'wakeMin', w.wake) : raw
      for (const m of w.moved) {
        const b = file.blocks.find((x) => x.id === m.id)
        if (b && b.startMin === m.to) after = putBlock(after, { ...b, startMin: m.from })
      }
      return editOf(paths.day(date), before, after)
    })
  })
}

/** „Cofnij” of the calendar's line after a change of wake of days (D529): a day changed since (its wake or a block it moved) stays whole, its count is the words said (`keptText`). A save that did not go through throws (the line stays). */
async function undoWakeGroup(was: WakeWas): Promise<string | void> {
  const kept = { n: 0 }
  const out = await undoWake(was, kept)
  if (!isSaved(out)) throw new Error('not saved')
  return kept.n ? keptText(kept.n, 'day') : undefined
}

/** What „Przenieś na…” came to: the write's outcome, and the move for its „Cofnij” (`tellMoved`; null – nothing saved). */
export interface DayMoved {
  out: EditOutcome[] | null
  push: WeekPush | null
}

/**
 * A block moved to another day (spec „Przeniesienie”): it leaves this day (its id stays, the move is noted), comes to
 * the target with the day it came from and one move more when you moved it – with the blocks anchored to it that go (D424,
 * D426, T951, T961, T980; one begun, parked, cancelled or of a kind that keeps its day stays with its own hour). The day is
 * counted in the turn of the write (T964): a block that began after the window was drawn stays, and a block no longer in its
 * plan (moved or removed elsewhere) is not moved – „Nie zapisano: …” (T983); a day that cannot be counted now – as the window
 * saw it (`opts.seen`: its plan, facts and names; else `plan`). The target is the owner of the edit, the source goes with it
 * (T952): the block never leaves its day before the target has it. `opts.name`, `opts.names` – the words of „Przeniesiono: …”
 * (`tellMoved`).
 */
export async function moveDayBlock(fromDate: string, fromRaw: RawRecord | null, plan: readonly PlanBlock[], b: PlanBlock, toDate: string, toRaw: RawRecord | null, byYou = true, opts: { name?: string; names?: Names; seen?: Pick<DayModel, 'ctx' | 'state'> } = {}): Promise<DayMoved> {
  const days: WeekPushedDay[] = []
  let stayed: Stayed[] = []
  const out = await trySaveWith(async () => {
    const now = await dayFilesNow([fromDate, toDate], (d) => (d === fromDate ? fromRaw : toRaw))
    const from = now[fromDate] ?? null
    const to = now[toDate] ?? null
    const counted = await countedDay(fromDate, from)
    const day = counted ?? opts.seen ?? null
    const dayPlan = day?.ctx.plan ?? plan
    const was = dayPlan.find((x) => x.id === b.id)
    if (counted && !was) throw new Error(MOVE_GONE_TEXT)
    const block = blockNow(dayRaw(from, fromDate), fromDate, was ?? b)
    const settings = day?.ctx.snapshot.settings ?? opts.names?.settings
    // D708 p. 3: what is anchored to it stays on its day with its hour (only the block moves).
    const two = moveBetweenDays(from, to, block, dayPlan, fromDate, toDate, byYou, { stay: onlySelected(settings ? stayRuleOf(day?.state.facts, settings) : NO_STAY, dayPlan, new Set([block.id])) })
    stayed = stayedOf(two.stayers, day ? { ctx: day.ctx, facts: day.state.facts } : null, opts.names)
    const bring = editOf(paths.day(toDate), to, two.target)
    const leave = editOf(paths.day(fromDate), from, two.source)
    days.push(...movedDay(fromDate, leave, two.source), ...movedDay(toDate, bring, two.target))
    return withOwner(bring, leave ? [leave] : [])
  })
  const move = { blockId: b.id, name: opts.name ?? 'blok', from: fromDate, to: toDate, ...(stayed.length ? { stayed } : {}) }
  return { out, push: isSaved(out) && days.length ? { days, move } : null }
}

/**
 * A day copied to other days (spec „Skopiuj ten dzień do…”): each target takes the copy's type, wake and blocks (new
 * ids), its own template blocks cancelled and its own blocks replaced; sessions and lectures stay the target's.
 * „Cofnij” takes each target back while it stands as the copy left it (`undoDaysToast` – the rule of „Skopiuj tydzień do…”):
 * a day changed since (here, on the phone, on another computer) stays as it is and is said (A6-07, T517, D313).
 */
export async function copyDayTo(source: { date: string; plan: readonly PlanBlock[]; dayType: string | null; wakeMin: number | null }, targets: readonly string[], rawOf: (date: string) => RawRecord | null): Promise<boolean> {
  const { rd, templates, lectures, seriesPlans } = useData.getState()
  const blocks = copiedDay(source.plan)
  const made: DayEdit[] = []
  const out = await trySaveWith(async () => {
    const now = await dayFilesNow(targets, rawOf)
    made.length = 0
    return targets.map((date) => {
      const before = now[date] ?? null
      const raw: RawRecord = { ...dayRaw(before, date), blocks: blocks.map((b) => blockJson(b)) }
      if (source.dayType) raw.dayType = source.dayType
      if (source.wakeMin != null) raw.wakeMin = source.wakeMin
      else delete raw.wakeMin
      const snap = createDay({ date, changes: rd.settings, templates, lectures, series: seriesPlans, dayFile: dayFileFrom(raw, date), holidays: marketDay, at: null })
      let after = raw
      for (const b of snap.blocks) if (b.origin === 'template') after = setCancelled(after, b.id, true)
      const entry = editOf(paths.day(date), before, after)
      if (entry) made.push({ date, entry, made: entry.create ? after : null })
      return entry
    })
  })
  if (!isSaved(out)) return false
  const days = [...made]
  undoToast(`Plan skopiowany do: ${targets.map(plDate).join(', ')}`, () => undoDaysToast(days), { redo: true })
  return true
}
