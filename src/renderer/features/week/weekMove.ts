/**
 * A block dragged in the columns of „Tydzień” and „3 dni” (D417, D422, D424): to another day – the move of „Przenieś na…”
 * (its id stays, one move more, the day it came from; a block of the template or of a series leaves its day by `movedTo`,
 * its steps' ticks go with it, its own attachments see it by its id; the blocks anchored to it that have not begun go with
 * it, one begun stays on its day with its own hour – `moveBetweenDays`) at the hour it was dropped at – or to another hour of
 * its own day (the drag of „Dziś”, D305). On the taken place the flexible blocks after it are pushed apart (D367, as „Dodaj”
 * of „Tydzień” counts them – D400). One edit of the queue (T952) and one „Cofnij” for both days (`WeekPush.move`).
 */
import type { EditEntry, EditOutcome, RawRecord } from '@shared/api'
import type { Names } from '@shared/blockName'
import { dayRaw } from '@shared/data/dayEdits'
import { paths } from '@shared/data/paths'
import { movableBlock, plannedSpan } from '@shared/engine/blocks'
import { aheadDropOk, isAhead, movedAheadText, unanchored, withoutRun } from '@shared/engine/moveAhead'
import { UndoNotDone, undoneWith } from '../../store/groupLine'
import { toast, type AlsoAction } from '../../store/ui'
import { dayAsked, MOVE_ASKED_TEXT, moveAskedText, moveFate, moveFateSaid, PLAN_CHANGED_TEXT, unrunAfter } from '../today/dayActions'
import { pushedText } from '@shared/engine/pushApart'
import { stayedText } from './weekText'
import { undoWeekPush } from './weekActions'
import { mayMoveBetween } from '@shared/engine/calendarViews'
import { dayPlan } from '@shared/engine/createDay'
import { restBeside } from '@shared/engine/dragRest'
import { moveBetweenDays, movedBlock, onlySelected, stayRuleOf } from '@shared/engine/planEdit'
import { pushApart, withBlock } from '@shared/engine/pushApart'
import { logicalClock, plDateWithWeekday } from '@shared/format'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { logicalDayOf, ownLogicalMinuteOf } from '@shared/time/day'
import { countedDay, dayTypeNow, type DayModel } from '../../store/day'
import { editOf, isSaved, trySaveWith, useData, withOwner, type SendState, outcomeFate } from '../../store/data'
import { hiddenBlocksAmong } from '../calendars/calendarFilter'
import { MOVE_GONE_TEXT, movedDay, stayedOf, type Stayed, type WeekPush, type WeekPushedDay } from '../../store/weekPush'
import { blockNow, movedText, putChange, withPushed, type PushedStart } from '../today/dayActions'
import { axisEndOf, dragChange, moveOverlap, moveSpread, onUnsettled, parallelChange, planAfter, pushedStarts } from '../today/dayPush'
import { overlapAfter, overlapWords, SPREAD_LABEL } from '@shared/engine/rigid'
import { daySpread, energyOptions, spreadDays, type DaySpread } from '../today/groupActions'
import { blockName } from '../plan/blockView'
import { copyBlockTo } from '../plan/blockCopy'
import { restAlso } from '../plan/restDrag'
import { dayPlace } from '../attachments/attachView'
import { dayHeading } from './weekText'
import { weekday } from '@shared/time/zone'
import { groupEndMin, parallelDrop, parallelFullText, parallelJoinText } from '@shared/engine/parallel'

/** Where a block was dropped: its day (`from`), the day of the column it was dropped on (`to`) and its new start there. */
export interface WeekMove {
  blockId: string
  /** What the window calls it (`blockName`) – the line „Przeniesiono: <name> na <dzień>” (D422). */
  name: string
  from: string
  to: string
  /** Logical minutes of the target day (the 5-min grid of the drag). */
  startMin: number
  /** D1117: where its tile stood (the minutes of „Resztę też o ±N min” are counted from there); left out – no such button. */
  shownMin?: number
  /** The names of the source day (D424: a block anchored to it that stays is named in the line); none – „blok”. */
  names?: Names
  /**
   * Dropped onto block `target` of the column (D492): beside its group, or right after it when the group holds `max` blocks
   * (`startMin` is then the preview's – counted again here from the day as it is).
   */
  onto?: { target: string; max: number }
  /**
   * D706: a block of today gone by (`HorizonBlock.ahead`): to now or later today (the step of now counts), or to a day to come – else refused; a begun
   * one leaves its run off the day after the write (`unrunMoved`).
   */
  ahead?: true
}

/**
 * What the move came to: `saved` – written (or waiting for the folder); `pending` – a part met a change from another
 * computer (a question – the queue lays the rest only as it allows, T952), or its outcome is not known; `failed` – nothing
 * written (the toast said why); `refused` – a day gone by among the days (D417: never changed by dragging) – nothing asked.
 */
export type WeekMoveStatus = 'saved' | 'pending' | 'failed' | 'refused'

export interface WeekMoved {
  status: WeekMoveStatus
  /**
   * For the line with „Cofnij” (`showWeekPush`) – only when saved (a begun block gone by – D706 – also its line of `unrunMoved`; a write not saved at once
   * takes nothing off, T3359, T3360): a move to another day (`move`, D422, D424), or a drag within the day that pushed blocks apart or lies on others; null –
   * nothing to take back (a drag within the day that pushed nothing has no line, as in „Dziś”).
   */
  push: WeekPush | null
  /** The blocks the move pushed apart on the target day. */
  pushed: number
  /** D708: the moved block lies on others (said in the line – `WeekPush.lies`, with „Rozsuń”). */
  lies?: string
  /**
   * A drop onto a block (D492): what to say („Równolegle z …”, the note of a full group) and – nothing pushed within the day, so
   * no line – the edit its „Cofnij” takes back; null – the line takes it back.
   */
  parallel?: { text: string; undo: { date: string; entry: EditEntry; made: RawRecord | null } | null }
  /**
   * D975: a move that left nothing for a line – within its day: nothing pushed, nothing under it, no drop onto a block; to another day: no block stayed,
   * nothing pushed, nothing under it; never a begun one: the message with „Cofnij” says it („Przeniesiono „X” na 09:15” / „… na wt 06.01 09:15”) and
   * `push` is what its „Cofnij” takes back (`tellMoved`). Otherwise null – the line (`push`) is all there is, as before.
   */
  said?: { text: string; push: WeekPush; also?: AlsoAction }
  /** D706: the block moved had begun (its run is still in the day – `unrunMoved` takes it off). */
  begun?: true
  /** The days written (for a „Cofnij” of a move with no line of its own – D706). */
  wrote?: WeekPushedDay[]
}

/** The texts of a move refused in its turn (the toast says „Nie zapisano: …”). */
export { MOVE_GONE_TEXT }
export const MOVE_BEGUN_TEXT = 'blok już się zaczął albo nie da się go przeciągnąć'
export const moveUnreadableText = (date: string): string => `plik dnia ${plDateWithWeekday(date)} jest teraz nieczytelny – spróbuj za chwilę`
export const moveUncountedText = (date: string): string => `log dnia ${plDateWithWeekday(date)} jest teraz nieczytelny – spróbuj za chwilę`

/**
 * The block as the source day has it now, still to be dragged (D305, D417 – `movableBlock`): in its plan, not begun nor
 * taken off, of its own hour, not passed – today where the forecast shows it, another day at its planned time. Throws why
 * not. What is anchored to it is not judged here (D424: the begun ones stay, the rest go; within the day they follow it). D720: the two blocks
 * of a swap are judged by it in the turn of their write too (`plan/groupDrag.ts` `swapJudged`).
 */
export function movingOf(day: DayModel, id: string, today: string, ahead?: { to: string; startMin: number; at: number }): PlanBlock {
  const was = day.ctx.plan.find((b) => b.id === id)
  const info = day.state.blocks.find((b) => b.id === id)
  if (!was || !info) throw new Error(MOVE_GONE_TEXT)
  const nowIdx = day.date === today ? day.state.now : null
  const placed = nowIdx != null ? day.state.forecast.find((p) => p.block.id === id) : undefined
  const end = placed?.to ?? plannedSpan(info, new Map(day.state.blocks.map((b) => [b.id, b])))?.end
  const f = day.state.facts.blocks.get(id)
  if (end != null && movableBlock(info, f, end, nowIdx)) return was
  // D706: a block of today gone by (`isAhead` – the axes' own rule of its end) – to now or later today (the step of now counts as now), or to a day to come.
  const planEnd = plannedSpan(info, new Map(day.state.blocks.map((b) => [b.id, b])))?.end ?? null
  if (ahead && nowIdx != null && isAhead(info, f, placed, planEnd, nowIdx, end ?? null) && (ahead.to > today || aheadDropOk(ahead.startMin, ownLogicalMinuteOf(today, ahead.at)))) return was
  throw new Error(MOVE_BEGUN_TEXT)
}

/** What `movingOf` is asked for a move (`m.ahead` – D706). */
const aheadOf = (m: WeekMove, at: number) => (m.ahead ? { to: m.to, startMin: m.startMin, at } : undefined)

/**
 * D706: a begun block of today gone by moved („Tydzień”, „3 dni” – `moveWeekBlock` saved it, `res.begun`): its run off the day (the timer's `unrun` on its
 * day). Refused – the move goes back (`undoWeekPush`) and it is said. Taken off – the line of the columns „Przeniesiono: <nazwa>[ na <dzień>] · przebieg
 * zdjęty z dnia[ · Nakłada się…] · [Rozsuń ·] Cofnij”: its „Cofnij” brings the run back first (`rerun`), then the plan of the day(s).
 */
export async function unrunMoved(m: WeekMove, res: WeekMoved): Promise<void> {
  const push: WeekPush = res.push ?? { days: res.wrote ?? [], ...(m.from !== m.to ? { move: { blockId: m.blockId, name: m.name, from: m.from, to: m.to } } : {}) }
  const name = m.from === m.to ? m.name : `${m.name} na ${dayHeading(m.to, weekday(m.to) - 1)}`
  // A block whose start was taken back meanwhile (`notBegun`) had no run to take off: the line says the move alone. As any move (`weekPushLineText`): the
  // blocks anchored to it that stayed on its day and the ones it pushed (review r4).
  const moved = push.days.reduce((n, d) => n + d.moved, 0)
  const hidden = push.days.reduce((n, d) => n + (d.hidden ?? 0), 0)
  const act = res.push?.act
  await unrunAfter({
    view: 'week',
    date: m.from,
    id: m.blockId,
    text: (ran) => [`${movedAheadText(name, ran)}${stayedText(push.move?.stayed ?? [])}`, ...(moved > 0 ? [pushedText(moved, hidden).toLowerCase()] : []), ...(res.lies ? [res.lies] : [])].join(' · '),
    ...(act ? { act } : {}),
    back: async () => {
      const r = await undoWeekPush(push)
      if (!r.saved) throw new UndoNotDone()
      return undoneWith(r.changed.length ? PLAN_CHANGED_TEXT : undefined)
    },
    refused: () => undoWeekPush(push)
  })
}

/**
 * What the columns do after a move of a block gone by („Tydzień”, „3 dni”, D706): a begun one written into the files (`res.begun` – `moveFate` 'saved') – its
 * run off the day (`unrunMoved`). True – handled here (the caller shows no line of its own). A move not written (a question, `waiting`, a fate not known, an
 * empty edit) takes nothing off – the move said it once itself (T3360, T3361: `moveFateSaid`); refused while a day had a question – `moveAskedText`.
 */
export async function afterMoveWeek(m: WeekMove, res: WeekMoved): Promise<boolean> {
  if (!res.begun || res.status !== 'saved') return false
  await unrunMoved(m, res)
  return true
}

/**
 * The block dropped (D417). `at` – the window's clock (ms): today is counted from it at the drop (never a „today” read
 * before 04:00, T916). A day gone by among the days – refused, nothing read. To another day: `moveToDay`; within its day:
 * the drag of „Dziś” with its pushing (`moveWithinDay`).
 */
export async function moveWeekBlock(m: WeekMove, at = Date.now()): Promise<WeekMoved> {
  const today = logicalDayOf(at)
  if (!mayMoveBetween(m.from, m.to, today)) return { status: 'refused', push: null, pushed: 0 }
  return m.from === m.to ? moveWithinDay(m, today, at) : moveToDay(m, today, at)
}

/**
 * What the write came to (T952, T919, T986): every entry written or waiting for the folder – saved; nothing sent, or a broken
 * file with nothing written and no question that may still write (a broken file is never written over, and what goes with it
 * waits with it) – failed; else pending.
 */
export function statusOf(out: readonly EditOutcome[] | null, state: SendState): WeekMoveStatus {
  if (out == null) return state.afterSend ? 'pending' : 'failed'
  if (isSaved(out)) return 'saved'
  const asked = out.some((o) => outcomeFate(o) === 'asked')
  return out.some((o) => outcomeFate(o) === 'refused') && !asked && !out.some((o) => o.status === 'applied') ? 'failed' : 'pending'
}

/**
 * Within its day: its new start and the blocks it pushes (D305, D367) – one edit in its turn, made from the file as it is
 * then; what is anchored to it follows it, as in „Dziś” (D424). Pushed – the window's line „Przesunięto N bloków w 1 dniu ·
 * Cofnij” (as „Dodaj” of „Tydzień”) and, today, the bar's marker of variants; nothing pushed – no line (as „Dziś”, T917).
 */
async function moveWithinDay(m: WeekMove, today: string, at: number): Promise<WeekMoved> {
  let day: WeekPushedDay | null = null
  let begun = false
  let asked = false
  let lies: { text: string; spread?: DaySpread } | null = null
  let text: string | null = null
  let same = false
  // D1117: the minutes from where its tile stood, and how far each block of the rest really goes by them (none – nothing to move).
  let by = 0
  let beside: number[] = []
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(async () => {
    const files = await window.rd.dayFiles([m.from])
    if (!(m.from in files)) throw new Error(moveUnreadableText(m.from))
    const file = files[m.from] ?? null
    const source = await countedDay(m.from, file, at)
    if (!source) throw new Error(moveUncountedText(m.from))
    const was = movingOf(source, m.blockId, today, aheadOf(m, at))
    begun = source.state.facts.blocks.get(m.blockId)?.startedAt != null
    // T3360: a begun block – never with a question about its day waiting; its fate it says itself (`saysPending`).
    if (begun && dayAsked([m.from])) {
      asked = true
      return []
    }
    if (begun) state.saysPending = true
    const span = { startMin: m.startMin, endMin: m.startMin + was.durationMin }
    // D492: onto a block of the day – beside its group (or after it, full), counted from the day as it is now.
    const onto = m.onto ? parallelChange(source, m.blockId, m.onto.target, m.onto.max, axisEndOf(source, m.from === today), (b) => (m.names ? blockName(b, m.names) : 'blok'), true) : null
    if (m.onto && onto == null) throw new Error(MOVE_GONE_TEXT)
    if (onto === 'same') {
      same = true
      return []
    }
    if (onto) text = onto.text
    else if (m.shownMin != null && !begun) {
      by = m.startMin - m.shownMin
      // Counted as the click counts it: from the tiles as the axis draws them with the module on (D642).
      beside = restBeside({ ...source, energy: { enabled: energyOptions().moduleOn === true } }, file, [m.blockId], by, today)
    }
    // D706: a block „po bloku” gone by – its anchor becomes the hour it is put at (D708 p. 3).
    const dragged = dragChange(source, m.blockId, span, null, span, true)!
    const c = onto ?? (m.ahead ? unanchored(dragged) : dragged)
    // D708: what it lies on there and what „Rozsuń” writes – counted on the day before the move (D706: a begun one – without its run).
    const counted = begun ? { ...source, state: withoutRun(source.state, m.blockId) } : source
    const overlap = moveOverlap(counted, c, m.from === today ? 'forecast' : 'plan')
    const words = overlapWords(overlap)
    if (words) lies = { text: words, ...(overlap.blocks.length ? { spread: daySpread(m.from, planAfter(source.ctx.plan, c), moveSpread(counted, c), [c.block.id]) } : {}) }
    // D583 (T2485): with the blocks the buffers of the day after the move push – as in „Dziś”.
    const starts = pushedStarts(source.ctx.plan, c)
    // Its start over the block as the file holds it then (as `draggedBlock` of „Dziś” is saved) – out of its group, the others of
    // it together (D492, T1166) – then the pushed ones.
    // D582: the block laid on a buffer of decompression takes it – in the same edit.
    const after = withPushed(dayRaw(file, m.from), m.from, (r) => putChange(r, m.from, source.ctx.plan, { ...c, was }), starts)
    const entry = editOf(paths.day(m.from), file, after)
    if (entry) day = { date: m.from, entry, made: entry.create ? after : null, moved: starts.length, hidden: hiddenBlocksAmong(starts.map((s) => s.block)) }
    return [entry]
  }, state)
  if (same) return { status: 'saved', push: null, pushed: 0 }
  const status = statusOf(out, state)
  const d = day as WeekPushedDay | null
  // T3360: a day with a question waiting – refused before the write, said.
  if (asked) {
    toast(MOVE_ASKED_TEXT, 'info', 8000)
    return { status: 'failed', push: null, pushed: 0 }
  }
  // D706: a begun block – only a move written into the file (`moveFate` 'saved', T3361) is what `unrunMoved` takes off (its line and „Cofnij”); anything
  // else – its run stays, said once (`moveFateSaid`), no line of the columns.
  const li = lies as { text: string; spread?: DaySpread } | null
  if (begun) {
    const fate = moveFate(out, state)
    if (fate !== 'saved') {
      moveFateSaid(fate)
      return { status: fate === 'refused' ? 'failed' : fate === 'empty' ? 'saved' : 'pending', push: null, pushed: 0 }
    }
    if (d && d.moved > 0) await tellBar(d, today)
    return { status, push: d && (d.moved > 0 || li) ? { days: [d], ...(li ? liesOf(li) : {}) } : null, pushed: d?.moved ?? 0, begun: true, wrote: d ? [d] : [], ...(li ? { lies: li.text } : {}) }
  }
  const said = text
  const l = lies as { text: string; spread?: DaySpread } | null
  const parallel = status === 'saved' && d && said != null ? { parallel: { text: said, undo: d.moved === 0 && !l ? { date: d.date, entry: d.entry, made: d.made } : null } } : {}
  const also = d && beside.length ? { also: restAlso('week', [{ date: m.from, ids: [m.blockId] }], by, [d], beside) } : {}
  // D708: nothing pushed, but it lies on others – the line with „Rozsuń” and the move's „Cofnij”.
  if (status === 'saved' && d && d.moved === 0 && l) return { status, push: { days: [d], ...liesOf(l), ...also, within: said ?? movedText(m.name, m.startMin) }, pushed: 0, lies: l.text, ...parallel }
  // D975: a plain move (nothing pushed, nothing under it, no drop onto a block) – the message with „Cofnij”, no line.
  if (status === 'saved' && d && d.moved === 0 && said == null) return { status, push: null, pushed: 0, said: { text: movedText(m.name, m.startMin), push: { days: [d] }, ...also } }
  if (status !== 'saved' || !d || d.moved === 0) return { status, push: null, pushed: 0, ...parallel }
  await tellBar(d, today)
  return { status, push: { days: [d] }, pushed: d.moved, ...parallel }
}

/**
 * To another day – ONE edit of the queue in the turn of the window's edits (T952): both days read and counted side by side,
 * checked and written with no break between. Its owner is the target's half that brings the block (and the blocks going with
 * it); the source's half that lets it go and the blocks the target pushes apart go with it (`after`): laid only once the
 * owner is – a question about the owner writes nothing of it (T960) and keeps them waiting, „theirs” takes them out with
 * it. So the block never stands on neither day, nor on both after your answer about the target: the source lets it go only
 * after the target has it; a question about the source's half leaves it on both days only until you answer (its `movedTo` is
 * laid with what did not meet the change, so even „theirs” leaves the plan with it on the target alone).
 */
async function moveToDay(m: WeekMove, today: string, at: number): Promise<WeekMoved> {
  const days: WeekPushedDay[] = []
  let begun = false
  let asked = false
  let askedDay: string | null = null
  let lies: { text: string; spread?: DaySpread } | null = null
  let stayed: Stayed[] = []
  let pushed = 0
  let text: string | null = null
  const state: SendState = { afterSend: false }
  const out = await trySaveWith(async () => {
    const files = await window.rd.dayFiles([m.from, m.to])
    for (const d of [m.from, m.to]) if (!(d in files)) throw new Error(moveUnreadableText(d))
    const fromFile = files[m.from] ?? null
    const toFile = files[m.to] ?? null
    const [source, there] = await Promise.all([countedDay(m.from, fromFile, at), countedDay(m.to, toFile, at)])
    if (!source) throw new Error(moveUncountedText(m.from))
    const was = movingOf(source, m.blockId, today, aheadOf(m, at))
    begun = source.state.facts.blocks.get(m.blockId)?.startedAt != null
    // T3360: a begun block – never with a question about either day waiting; its fate it says itself (`saysPending`).
    if (begun && dayAsked([m.from, m.to])) {
      asked = true
      askedDay = dayAsked([m.from]) ? m.from : m.to
      return []
    }
    if (begun) state.saysPending = true
    // As the source's file holds it (a change made a moment before stays), as „Przenieś na…” moves it.
    const b = blockNow(dayRaw(fromFile, m.from), m.from, was)
    // D492: onto a block of the target – beside its group at its start (or right after it, full), counted from that day.
    const onto = m.onto && there ? ontoOtherDay(there, movedBlock(b, source.ctx.plan, m.from, true, m.startMin), m.onto, m.to === today, m.names) : null
    const startMin = onto?.startMin ?? m.startMin
    const alongside = onto?.alongside ?? null
    if (onto) text = onto.text
    const { two, starts, toAll } = movedAcross(source, there, fromFile, toFile, b, m, startMin, alongside)
    // D708: what the block (and what goes with it) lies on there – said, „Rozsuń” on a click (the push apart of before, D367).
    if (there) {
      const plan = dayPlan(there.ctx.snapshot, dayFileFrom(toAll, m.to))
      const moved = new Set([b.id, ...two.followers.map((f) => f.id)])
      const overlap = overlapAfter(there.ctx, there.state, plan, moved, m.to === today ? 'forecast' : 'plan')
      const words = overlapWords(overlap)
      if (words) lies = { text: words, ...(overlap.blocks.length ? { spread: daySpread(m.to, plan, pushApart(there.ctx, there.state, plan, b.id, { onUnsettled }), moved, toAll) } : {}) }
    }
    stayed = stayedOf(two.stayers, { ctx: source.ctx, facts: source.state.facts }, m.names)
    // The target in two entries: the block with its followers (the owner), then the pushed starts over it.
    const bring = editOf(paths.day(m.to), toFile, two.target)
    const push = editOf(paths.day(m.to), two.target, toAll)
    const leave = editOf(paths.day(m.from), fromFile, two.source)
    // What „Cofnij” takes back: each day's whole change – the target's from its content before and after both entries (T968;
    // their paths may nest: a list of blocks made and a pushed block in it).
    const whole = editOf(paths.day(m.to), toFile, toAll)
    days.push(...movedDay(m.from, leave, two.source), ...movedDay(m.to, whole, toAll, starts.length, hiddenBlocksAmong(starts.map((s) => s.block))))
    pushed = starts.length
    return withOwner(bring, [leave, push].filter((e): e is EditEntry => e != null))
  }, state)
  const status = statusOf(out, state)
  // T3360: a day with a question waiting – refused before the write, said (T3361: the day it goes to named).
  if (asked) {
    toast(askedDay === m.to ? moveAskedText(m.to) : MOVE_ASKED_TEXT, 'info', 8000)
    return { status: 'failed', push: null, pushed: 0 }
  }
  // D706: a begun block – only a move written into the files (`moveFate` 'saved', T3361) takes its run off; anything else – said once, no line.
  if (begun) {
    const fate = moveFate(out, state)
    if (fate !== 'saved') {
      moveFateSaid(fate)
      return { status: fate === 'refused' ? 'failed' : fate === 'empty' ? 'saved' : 'pending', push: null, pushed: 0 }
    }
  }
  if (status !== 'saved') return { status, push: null, pushed: 0 }
  const target = days.find((d) => d.date === m.to)
  if (target) await tellBar(target, today)
  const said = text
  const l = lies as { text: string; spread?: DaySpread } | null
  const push: WeekPush | null = days.length ? { days, move: { blockId: m.blockId, name: m.name, from: m.from, to: m.to, ...(stayed.length ? { stayed } : {}) }, ...(l ? liesOf(l) : {}) } : null
  // D975: a plain move to another day – the message with „Cofnij” (the hour in it), no line; blocks that stayed, pushed or lain on – the line says it.
  const plain = push != null && !begun && said == null && !stayed.length && pushed === 0 && !l
  return {
    status,
    push,
    pushed,
    ...(plain ? { said: { text: `Przeniesiono „${m.name}” na ${dayHeading(m.to, weekday(m.to) - 1)} ${logicalClock(m.startMin)}`, push } } : {}),
    ...(l ? { lies: l.text } : {}),
    ...(said != null ? { parallel: { text: said, undo: null } } : {}),
    ...(begun ? { begun: true as const, wrote: days } : {})
  }
}

/** The words of the line and its „Rozsuń” (D708) for a week's line; the button answers true once written (`AlsoAction`). */
function liesOf(l: { text: string; spread?: DaySpread }): Pick<WeekPush, 'lies' | 'act'> {
  const spread = l.spread
  return { lies: l.text, ...(spread?.pushed.length ? { act: { label: SPREAD_LABEL, run: async () => (await spreadDays('week', [spread])) ?? true } } : {}) }
}

/**
 * What the drop of `b` onto `m.to` writes there (T952): the block alone – the blocks anchored to it stay on its day with their hours (D708 p. 3,
 * `onlySelected`; a buffer of decompression goes with it, N7) – and nothing pushed apart on the target day (D708 p. 2: `starts` empty, „Rozsuń” on a
 * click), the target's file with it – one rule for the write (`moveToDay`) and for the energy on trial (`movedDayPlan`). `there` – the target day
 * counted (null: not counted).
 */
function movedAcross(source: DayModel, there: DayModel | null, fromFile: RawRecord | null, toFile: RawRecord | null, b: PlanBlock, m: Pick<WeekMove, 'from' | 'to'>, startMin: number, alongside: string | null) {
  // D708 p. 3: what is anchored to it stays on its day with its hour (only the block dragged moves).
  const two = moveBetweenDays(fromFile, toFile, b, source.ctx.plan, m.from, m.to, true, { startMin, alongside, stay: onlySelected(stayRuleOf(source.state.facts, source.ctx.snapshot.settings), source.ctx.plan, new Set([b.id])) })
  // D708 p. 2: the target's blocks on the place taken stay – nothing pushed apart by a move.
  const starts: PushedStart[] = []
  return { two, starts, toAll: withPushed(two.target, m.to, (r) => r, starts) }
}

/**
 * The plan of day `there` after block `m.blockId` of `source` is dropped on it at `m.startMin` (N19, the energy on trial): the written file's plan –
 * the block at its hour, nothing pushed apart (D708) – by the very functions of the drop (`movedAcross`), from the days as the window counts them
 * (their files and logs, not read again). Null – the block cannot be dragged now (it is gone, begun…).
 */
export function movedDayPlan(source: DayModel, there: DayModel, m: Pick<WeekMove, 'blockId' | 'from' | 'to' | 'startMin' | 'ahead'>, today: string, at = Date.now()): PlanBlock[] | null {
  let was: PlanBlock
  try {
    was = movingOf(source, m.blockId, today, m.ahead ? { to: m.to, startMin: m.startMin, at } : undefined)
  } catch {
    return null
  }
  const fromFile = source.data.dayFile ?? null
  const toFile = there.data.dayFile ?? null
  const b = blockNow(dayRaw(fromFile, m.from), m.from, was)
  const { toAll } = movedAcross(source, there, fromFile, toFile, b, m, m.startMin, null)
  return dayPlan(there.ctx.snapshot, dayFileFrom(toAll, m.to))
}

/**
 * A block moved to another day and dropped onto block `onto.target` there (D492): its start and the block it stands beside –
 * the first of the target's group, at its start – or, the group full, right after it as a block of its own. Null – the target
 * is not in that day's plan (the drop is a move to its hour), or a block of the same group already.
 */
function ontoOtherDay(there: DayModel, moved: PlanBlock, onto: { target: string; max: number }, isToday: boolean, names: Names | undefined): { startMin: number; alongside: string | null; text: string } | null {
  const plan = withBlock(there.ctx.plan, { ...moved, alongside: null })
  const end = axisEndOf(there, isToday)
  const drop = parallelDrop(plan, moved.id, onto.target, onto.max, (root) => groupEndMin(there.ctx.plan, root, end))
  if (!drop || drop.kind === 'same' || drop.patch.startMin == null || !Number.isFinite(drop.patch.startMin)) return null
  const root = there.ctx.plan.find((x) => x.id === drop.root)
  const text = drop.kind === 'join' ? parallelJoinText(root && names ? blockName(root, names) : 'blok') : parallelFullText(onto.max)
  return { startMin: drop.patch.startMin, alongside: drop.patch.alongside ?? null, text }
}

/**
 * The block dropped with Ctrl held (D513) – the one way of „Dziś”, „3 dni” and „Tydzień”: a copy at the hour of the drop – in its own
 * day or another one (today or later; D707, review r1: from any block of the plan, also of a day gone by) – the original stays where it is; the copy stands at its hour without pushing
 * anything apart (D707, T3306: as a paste – what it lies on said in the toast), the sprawy it is for copied as new ones, its attachments'
 * files copied in the background (`copyBlockTo`, one „Cofnij” in the toast). Both days are read and counted in the turn of the write (two quick copies:
 * the second counts the first; one gone meanwhile – nothing written). Resolves once the plan is saved.
 */
export async function copyDayBlock(m: Pick<WeekMove, 'blockId' | 'name' | 'from' | 'to' | 'startMin'>, at = Date.now()): Promise<WeekMoveStatus> {
  const today = logicalDayOf(at)
  // D707 (review r1): a copy goes to today or a day to come – the block it copies may be of any day.
  if (m.to < today) return 'refused'
  const r = await copyBlockTo({
    to: m.to,
    today,
    startMin: m.startMin,
    name: m.name,
    at,
    ...(m.from !== m.to ? { dayText: dayHeading(m.to, weekday(m.to) - 1) } : {}),
    read: async () => {
      const dates = [...new Set([m.from, m.to])]
      const files = await window.rd.dayFiles(dates)
      for (const d of dates) if (!(d in files)) throw new Error(moveUnreadableText(d))
      const [source, there] = await Promise.all(dates.map((d) => countedDay(d, files[d] ?? null, at)))
      if (!source) throw new Error(moveUncountedText(m.from))
      const target = m.from === m.to ? source : there
      if (!target) throw new Error(moveUncountedText(m.to))
      const was = source.ctx.plan.find((b) => b.id === m.blockId)
      if (!was) throw new Error(MOVE_GONE_TEXT)
      const fromFile = files[m.from] ?? null
      return { block: blockNow(dayRaw(fromFile, m.from), m.from, was), place: dayPlace(m.from, source.snapshot.templateId, useData.getState().templates, dayTypeNow(source)), day: target, file: files[m.to] ?? null }
    }
  })
  return r.saved ? 'saved' : statusOf(r.outcomes, r.sent ?? { afterSend: false })
}

/** Today's pushing told to the bar for the marker of variants only (D400: no line of its own – the one „Cofnij” is the window's). */
async function tellBar(d: WeekPushedDay, today: string): Promise<void> {
  if (d.date !== today || d.moved === 0) return
  try {
    await window.rd.planPushed(d.date, d.moved, d.entry, d.made, false)
  } catch {
    // The plan is saved; only the bar's marker is missing (the main process is closing).
  }
}
