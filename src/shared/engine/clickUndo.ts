/**
 * „Cofnij” of a click of the bar (D564 P18, UX12): after „Dalej”, „Skończyłem” (in front or behind, D680), „Zaparkuj” of a running block (D682), „Przedłuż +15” (D1100), „Koniec pracy” and a signal or
 * a pool's assessment („⋯”, „Ocena puli ▸” – D1070) – and on the phone after every answer given to a question under its folded bar (D1126) – the bar says
 * „<akcja> · Cofnij” for a while; its „Cofnij” is an `undo` of each event that click wrote (`ids` – what the write answered, never from a window), so the day folds as if the click never happened
 * (`foldFacts`, the energy – `liveEnergyEvent`). Judged on the day as it is now, like the click itself.
 */
import { compareEvents, isKnown, type AnyEvent } from '../model/events'
import type { DayState } from './day'
import { BEGINS, begunSince, isPassive } from './facts'
import type { TimerDraft } from './timer'

export const CLICK_UNDO_TEXT = {
  frozen: 'ten dzień jest już zamrożony',
  gone: 'tego kliknięcia nie ma już w logu dnia',
  undone: 'to kliknięcie jest już cofnięte',
  foreign: 'to nie są zdarzenia kliknięcia paska',
  later: 'tego już nie cofniesz – po kliknięciu zmieniło się coś w dniu'
} as const

/** What the bar's clicks with „Cofnij” write: the ends, the starts and the moves they bring, the parking of „Koniec pracy”, the extensions, the anchors of energy. */
const CLICK_KINDS = new Set(['block.end', 'block.start', 'block.resume', 'block.pause', 'block.fg', 'block.park', 'block.extend', 'work.end', 'energy.signal', 'energy.relative'])
/**
 * … and what the answers of its questions write (D1126, the phone's „Cofnij” after each of them): the answer itself, „Odwołaj”, the rating „Jak poszło?”, the boundary moved by a
 * regeneration the reserve asked for, what an absence was (a request, no rest) – and „wypite” (D1127: the phone says it with „Cofnij” too).
 */
const ANSWER_KINDS = new Set(['question.answer', 'block.cancel', 'block.felt', 'boundary.approve', 'request.start', 'request.end', 'rest.not', 'water.drink'])
/**
 * The `undo` a click writes of an earlier event: „Przedłuż +15” – of the end by the plan of a fixed block over already (D227, D1100); an answer about a return, an absence,
 * a closed app or a request – of the end (the pause, the resume) it corrects (`answerEvents` – the reason is the answer). Undone, that event stands again.
 */
const CLICK_UNDOS = new Set(['extend', 'untilNow', 'endedAt', 'ongoing', 'leave', 'end', 'subtract', 'meal', 'regen', 'request'])
const isAnswerUndo = (e: AnyEvent): boolean => e.k === 'undo' && CLICK_UNDOS.has(String((e as { reason?: unknown }).reason))
const clickKind = (e: AnyEvent): boolean => CLICK_KINDS.has(e.k) || ANSWER_KINDS.has(e.k) || isAnswerUndo(e)
/**
 * What „Przedłuż +15” and „+15” / „+30” of its line write (D1100): the extension – and the `undo` of the end by the plan of a fixed block over already
 * (D227): undone, that end stands again.
 */
const isExtension = (e: AnyEvent): boolean => e.k === 'block.extend' || (e.k === 'undo' && (e as { reason?: unknown }).reason === 'extend')
/** Events nothing in the day stands on: an anchor of the energy, a rating, an answer that moved nothing, a drink. */
const standsAlone = (e: AnyEvent): boolean => e.k.startsWith('energy.') || e.k === 'block.felt' || e.k === 'question.answer' || e.k === 'water.drink'
/**
 * Later events the click's events depend on: what begins something (a block whose end is taken back would run beside it) and the end
 * of a request or of „Odcinam się” – it resumes what it held; a block taken back paused after it would wait paused for good. What only says
 * what was – when it reaches past the click's first minute (`begunSince`, T6693).
 */
const DEPENDS = new Set([...BEGINS, 'request.end', 'disconnect.end', 'work.end'])

const blockOf = (e: AnyEvent): string | null => {
  const b = (e as { block?: unknown }).block
  return typeof b === 'string' ? b : null
}

/**
 * The undos of a click (`ids`), or why not: on a frozen day (later events are outside its grade), for events not in the day's log or
 * not of such a click, a click undone already – and, for a click of the timer, when after it something began or ended that holds
 * blocks (a block, a request, „Odcinam się”), another „Koniec pracy” came or a block it touched changed (paused, ended, parked …): the click's blocks would stand
 * beside it. A click that only extended (D1100) depends on its own block alone (T6467): another block, a request or „Odcinam się” that began or ended since
 * stands as it is. A signal, an assessment, a rating or an answer alone („Kontynuuję”) depends on nothing – only it goes. An event of it undone on its own is skipped. A block of the
 * click whose rest went to another day since (D1040, T5943 – `restMoved`, the ids of the day's `DayContext.restMoved`) changed too: the click stays (D313).
 */
export function clickUndoEvents(state: DayState, events: readonly AnyEvent[], ids: readonly string[], at: number, kindOk: (e: AnyEvent) => boolean = clickKind, restMoved: readonly string[] = []): TimerDraft[] | string {
  if (state.facts.frozen) return CLICK_UNDO_TEXT.frozen
  const byId = new Map<string, AnyEvent>()
  for (const e of events) if (isKnown(e)) byId.set(e.id, e)
  const found = [...new Set(ids)].map((id) => byId.get(id))
  if (!found.length || found.some((e) => !e)) return CLICK_UNDO_TEXT.gone
  const list = found as AnyEvent[]
  if (!list.every(kindOk)) return CLICK_UNDO_TEXT.foreign
  const undone = state.facts.undone
  const live = list.filter((e) => !undone.has(e.id))
  if (!live.length) return CLICK_UNDO_TEXT.undone
  if (!list.every(standsAlone)) {
    const mine = new Set(list.map((e) => e.id))
    const last = list.reduce((a, b) => (compareEvents(a, b) >= 0 ? a : b))
    const blocks = new Set(list.map(blockOf).filter((b): b is string => b != null))
    // An answer that took events back names their block by them alone (an absence's end, D1126): only what you did to it since counts – the end the app writes itself
    // right after the answer (the planned one, passed already) is the answer's own consequence, and goes with it (T6484).
    const answered = new Set(list.filter(isAnswerUndo).map((e) => blockOf(byId.get(String((e as { target?: unknown }).target)) ?? e)).filter((b): b is string => b != null))
    const yours = (e: AnyEvent) => !isPassive(e) && (e as { autoRule?: unknown }).autoRule == null
    const extendsOnly = list.every(isExtension)
    const touches = (e: AnyEvent) => blockOf(e) != null && (blocks.has(blockOf(e)!) || (answered.has(blockOf(e)!) && yours(e)))
    if (restMoved.some((b) => blocks.has(b) || answered.has(b))) return CLICK_UNDO_TEXT.later
    if (!extendsOnly && begunSince(state.facts, events, list, (e) => mine.has(e.id), DEPENDS)) return CLICK_UNDO_TEXT.later
    if (events.some((e) => isKnown(e) && e.k !== 'block.told' && !mine.has(e.id) && !undone.has(e.id) && compareEvents(e, last) > 0 && touches(e))) return CLICK_UNDO_TEXT.later
  }
  return live.map((e): TimerDraft => ({ k: 'undo', at, target: e.id, reason: 'user' }))
}

/**
 * An event of energy that counts: a signal or an assessment taken back by „Cofnij” of the bar is none, and so is a check-in (D1069 – „Check-in: jak
 * zwykle · Cofnij” of the bar, rules 31): the energy is „nieznana” again until another one.
 */
export const liveEnergyEvent = (e: { id: string; k: string }, undone: ReadonlySet<string>): boolean => !((e.k === 'energy.signal' || e.k === 'energy.relative' || e.k === 'energy.checkin' || e.k === 'energy.checkinAuto') && undone.has(e.id))

/**
 * What the actions of the list „Zaparkowane” write (D1040, T5945): „Zacznij” (a block not begun – its parks undone and its start, with what the start does
 * to the block in front; a begun one – its restart), the drag back onto the axis (the parks undone; a begun one – a restart and its pause), „Odwołaj”.
 */
const PARKED_KINDS = new Set(['block.start', 'block.resume', 'block.restart', 'block.pause', 'block.fg', 'block.end', 'block.cancel'])

/**
 * „Cofnij” of an action of the list „Zaparkowane” (D1040, T5945): an `undo` of each event it wrote (`ids` – what the write answered) – the same rules as the
 * bar's „Cofnij” of a click (`clickUndoEvents`: not on a frozen day, not once something began or the block changed since – its rest moved too); its undos of the parks only
 * when they were written to take a block off the list (`UNPARK_REASON`) – undone, the block is parked again.
 */
export function parkedUndoEvents(state: DayState, events: readonly AnyEvent[], ids: readonly string[], at: number, restMoved: readonly string[] = []): TimerDraft[] | string {
  return clickUndoEvents(state, events, ids, at, (e) => PARKED_KINDS.has(e.k) || (e.k === 'undo' && (e as { reason?: unknown }).reason === 'unpark'), restMoved)
}
