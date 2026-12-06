/**
 * The quiet modes and the states of the day the widget follows (spec „Cisza”, „Odcinam się”): the session mode (a
 * block of the session category runs, in the foreground or the background, or its planned
 * start came and it waits for its first „Zacznij · Odwołaj”), the class mode (a block of a category with the class mode
 * runs), „mniej pytań” (a state of the day on every computer: from „Mniej pytań” to „Jest lepiej” or 04:00), the
 * night's quiet (from the effective bedtime to the wake) and „Odcinam się” (until „Wracam”, at the latest 04:00).
 * Switching the session or the class mode off on this computer makes the widget behave as usual then.
 */
import { compareEvents, isKnown, type AnyEvent } from '../model/events'
import type { DayState } from './day'
import { OPEN } from './facts'
import { atOf, idxOf, type Grid } from './grid'
import { heldByRequests, type TimerNow } from './timer'

export interface Modes {
  session: boolean
  classMode: boolean
  fewer: boolean
  /** „Odcinam się” since this instant (ms), null: not now. */
  disconnect: number | null
  /** The night's quiet now. */
  night: boolean
  /** Any of the quiet modes of the bar (session, class, „mniej pytań”): the bar compact and dimmed. */
  quiet: boolean
}

export interface ModePrefs {
  /** The session mode on this computer (off: the widget behaves as usual in a session). */
  sessionMode: boolean
  classMode: boolean
}

/** „Mniej pytań” from the day's log: on from its start until „Jest lepiej” (the day ends it at 04:00 by itself). */
export function fewerOn(events: readonly AnyEvent[]): boolean {
  let on = false
  for (const e of [...events].sort(compareEvents)) {
    if (!isKnown(e)) continue
    if (e.k === 'fewer.start') on = true
    else if (e.k === 'fewer.end') on = false
  }
  return on
}

/** The stretches of „mniej pytań” in the day (indices, [from, to)); one still on lasts to the day's end. */
export function fewerSpans(events: readonly AnyEvent[], grid: Grid): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = []
  let from: number | null = null
  for (const e of [...events].sort(compareEvents)) {
    if (!isKnown(e)) continue
    if (e.k === 'fewer.start' && from == null) from = idxOf(grid, e.at)
    else if (e.k === 'fewer.end' && from != null) {
      out.push({ from, to: Math.max(from, idxOf(grid, e.at)) })
      from = null
    }
  }
  if (from != null) out.push({ from, to: OPEN })
  return out
}

/** „Mniej pytań” was on in the minute `idx` (from its start to its end, [from, to)). */
export function fewerAt(events: readonly AnyEvent[], grid: Grid, idx: number): boolean {
  // A stretch begun and ended in the very minute ([k, k)) counts for that minute.
  return fewerSpans(events, grid).some((s) => s.from <= idx && (idx < s.to || idx === s.from))
}

/**
 * The end (index) of the last stretch of the class mode that lasted in the minute `idx` or after it: of the runs of the
 * blocks with the class mode, from the day's facts (the same on every computer and after a restart). Null: none, or the
 * mode is off on this computer; a stretch still going on has no end yet (`OPEN`).
 */
export function classModeEnd(state: DayState, idx: number, prefs: ModePrefs): number | null {
  if (!prefs.classMode) return null
  const classBlocks = new Set(state.blocks.filter((b) => b.rules.classMode).map((b) => b.id))
  let end: number | null = null
  for (const [id, f] of state.facts.blocks) {
    if (!classBlocks.has(id)) continue
    for (const r of f.runs) if (r.to > idx) end = Math.max(end ?? r.to, r.to)
  }
  return end
}

export function modesOf(state: DayState, t: TimerNow, events: readonly AnyEvent[], now: number, prefs: ModePrefs = { sessionMode: true, classMode: true }): Modes {
  const running = [...(t.fg ? [t.fg] : []), ...t.bg]
  const sessionRuns = running.some((x) => x.info.rules.kind === 'session')
  const sessionWaits = t.waiting.some((b) => b.rules.kind === 'session')
  const session = prefs.sessionMode && (sessionRuns || sessionWaits)
  const classMode = prefs.classMode && running.some((x) => x.info.rules.classMode)
  const fewer = fewerOn(events)
  const open = state.facts.disconnect.find((d) => d.to === OPEN)
  const disconnect = open ? atOf(state.grid, open.from) : null
  const night = nightAt(state, now)
  return { session, classMode, fewer, disconnect, night, quiet: session || classMode || fewer }
}

/** The night's quiet at `now` (ms): from the effective bedtime to the wake. */
export const nightAt = (state: Pick<DayState, 'grid' | 'bedtime' | 'wake'>, now: number): boolean => now >= atOf(state.grid, state.bedtime.effective) || now < atOf(state.grid, state.wake)

/**
 * D714: whether „Pauza” stands for the block running in front – one rule for the bar (`engineView`), the panel of the block and the menu of its tile in
 * „Dziś” (`blockNowOf`): a block in front, not fixed nor a session, not in the night's quiet (the engine refuses a fixed one – `timer.ts` `pause`).
 */
export const pausableFront = (fg: Pick<TimerNow, 'fg'>['fg'], night: boolean): boolean => !!fg && !fg.info.fixed && fg.info.rules.kind !== 'session' && !night

/**
 * D714 (reviews r3, r4, control high): the paused blocks „Wznów” of the menu of a tile in „Dziś” stands for (`blockNowOf`) – where the bar has a „Wznów”
 * for them (its lines „Wznów · Zaparkuj”, `engineView`): nothing in front, no „Odcinam się” open (the bar shows only „Wracam”), not in the night's quiet,
 * and not a block a running request interrupted (`heldByRequests` – every one of them comes back after its request's „Koniec”). A request carried over
 * from before 04:00 runs on the day before – it interrupted no block of this day (the bar hides only its own „Wznów: <nazwa>” button then).
 */
export function resumablePaused(state: DayState, t: Pick<TimerNow, 'fg' | 'paused'>, night: boolean): string[] {
  if (t.fg || night || state.facts.disconnect.some((d) => d.to === OPEN)) return []
  const held = new Set(heldByRequests(state))
  return t.paused.filter((p) => !held.has(p.info.id)).map((p) => p.info.id)
}

/**
 * D1025 (T5640, T5647): the blocks running in the background of the group in front that „Na pierwszy plan” stands for – in „Dziś” of the phone (`blockNowOf`) and
 * in the unfolded bar (`engineView`, `background[].group`): a block of a group (`fact.group`), not in the background by its nature (`info.bg`), of the group of
 * the block in front; none while „Odcinam się” is open (the bar hides its background) or in the night's quiet.
 */
export function frontableBehind(state: DayState, t: Pick<TimerNow, 'fg' | 'bg'>, night: boolean): string[] {
  if (night || state.facts.disconnect.some((d) => d.to === OPEN)) return []
  return t.bg.filter((b) => b.fact.group != null && !b.info.bg && b.fact.group === t.fg?.fact.group).map((b) => b.info.id)
}
