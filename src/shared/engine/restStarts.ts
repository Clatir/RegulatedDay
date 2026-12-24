/**
 * D1082: „Przesuń resztę dnia o…” later takes back the starts of today's blocks of the rest that began by themselves and that only the app ran
 * since – they go back to „not begun” and move with the rest by the same minutes, as „Wstałeś później?” takes such starts back (D488, T6017); a
 * block begun by you stays where it ran (D736). Its „Cofnij” gives them their starts again (`restStartsAgain`). The window writes the events
 * before the day's file (`window.rd.restStarts`), judged again in the main process on the day as you see it now; the rest itself counts the day
 * with them taken back (`restDayOf` in `groupEdit.ts`).
 */
import { compareEvents, isKnown, type AnyEvent } from '../model/events'
import { BESIDE_START_RULE, isPassive, type AutoAction } from './facts'
import type { DayContext, DayState } from './day'
import { SELF_START_RULE } from './selfRun'
import { RUN_KINDS, timerAction, untouched, type TimerDraft } from './timer'

/**
 * The rules of a start by itself the rest takes back (T6242): away from the computer (D475), „Zaczyna i kończy się sam” (D1083), a fixed block by its plan,
 * the rest of a parallel group begun with its first one and a block beside it (D493, D970). Not „jednym ciągiem” at the computer (D570 – it goes on
 * from what you did there) nor a buffer of decompression (it follows its block, `restKeepsKind`).
 */
export const REST_BACK_RULES: ReadonlySet<string> = new Set(['awayStart', SELF_START_RULE, 'fixedStart', 'groupStart', BESIDE_START_RULE])

/**
 * The reason of the `undo` the rest writes (T6242) – not your „Cofnij” (`reason: 'user'`): a block so taken back may begin by itself again at its new
 * hour (`userUndone` keeps one you took back from ever starting by itself that day), and its end by the plan is not one you took back (D1044).
 */
export const REST_BACK_REASON = 'rest'

/** A block the rest takes back to „not begun”, with the events that do it. */
export interface RestBack {
  block: string
  drafts: TimerDraft[]
}

/**
 * The events taking back block `id`'s start (T6242): a start by itself (`REST_BACK_RULES`) of a block only the app ran since (`untouched` – no
 * click, pause, „Przedłuż” nor shortening since; running, or ended by itself), with what the timer's „Cofnij” of it takes along (its automatic
 * end, the flexible block a fixed start sent behind or paused – while it stands so, the rest of a group begun with it) and its automatic end
 * (a fixed block's end by its plan too: the block never began). Null – not begun, begun by you, touched since, or a „Cofnij” the timer refuses.
 */
export function restStartBack(ctx: DayContext, state: DayState, id: string, at: number): TimerDraft[] | null {
  const f = state.facts.blocks.get(id)
  if (!f || f.startedAt == null || f.parkedBegun != null || !untouched(state, id)) return null
  const start = state.facts.autos.find((a) => a.k === 'block.start' && a.block === id && a.rule != null && REST_BACK_RULES.has(a.rule))
  if (!start) return null
  const r = timerAction(ctx, state, { a: 'undo', target: start.id }, at)
  if (!r.ok) return null
  const targets = r.events.flatMap((d) => (d.k === 'undo' ? [d.target] : []))
  if (f.endId != null && !targets.includes(f.endId) && state.facts.autos.some((a) => a.id === f.endId)) targets.push(f.endId)
  return targets.map((target) => ({ k: 'undo', at, target, reason: REST_BACK_REASON }))
}

/** Events tagged as the app's that your own click wrote along: „Odcinam się”, a request, „Koniec pracy”, your answer to an absence. */
const YOUR_RULES: ReadonlySet<string> = new Set(['disconnect', 'requestResume', 'workEnd', 'absenceMeal', 'absenceRegen'])

/** What the app alone made of a block it began: that start and every event of the block in the log. */
export interface AppCourse {
  start: AutoAction
  ids: string[]
}

/**
 * D1113 (T6564): block `id` begun by the app and changed by nobody but the app since – every event of it is the app's own: also sent behind or paused by a
 * fixed start (D701, D350) and paused for an absence, which `untouched` counts as a change (it judges the „Cofnij” of that start alone). Null – not
 * begun, or you began, confirmed, paused, extended or ended it, or interrupted it by a request or „Odcinam się”.
 */
export function appCourse(ctx: Pick<DayContext, 'events'>, state: DayState, id: string): AppCourse | null {
  const start = state.facts.autos.find((a) => a.k === 'block.start' && a.block === id)
  if (!start || state.facts.requests.some((r) => r.splits.includes(id))) return null
  const own = ctx.events.filter((e) => (e as Logged).block === id && RUN_KINDS.has(e.k) && isKnown(e) && !state.facts.undone.has(e.id)) as Logged[]
  return own.every((e) => typeof e.autoRule === 'string' && !YOUR_RULES.has(e.autoRule)) ? { start, ids: own.map((e) => e.id) } : null
}

/** The events that take such a block back to „not begun”, with the rest of its group begun with it while only the app ran that too; null – no such block (`appCourse`). */
export function courseBack(ctx: Pick<DayContext, 'events'>, state: DayState, id: string, at: number): TimerDraft[] | null {
  const own = appCourse(ctx, state, id)
  if (!own) return null
  const group = own.start.rule === 'groupStart' || own.start.rule === BESIDE_START_RULE ? null : state.facts.blocks.get(id)?.group
  const mates = group == null ? [] : state.facts.autos.filter((x) => x.rule === 'groupStart' && x.k === 'block.start' && x.at === own.start.at && x.block != null && x.block !== id && state.facts.blocks.get(x.block)?.group === group)
  return [...own.ids, ...mates.flatMap((x) => appCourse(ctx, state, x.block!)?.ids ?? [])].map((target) => ({ k: 'undo', at, target, reason: REST_BACK_REASON }))
}

/** The drafts of several blocks once each (a block of a group taken back with its first one is among that one's events too). */
export function backDrafts(back: readonly RestBack[]): TimerDraft[] {
  const seen = new Set<string>()
  const out: TimerDraft[] = []
  for (const b of back) {
    for (const d of b.drafts) {
      const key = d.k === 'undo' && typeof d.target === 'string' ? d.target : null
      if (key != null && seen.has(key)) continue
      if (key != null) seen.add(key)
      out.push(d)
    }
  }
  return out
}

/**
 * The starts of today's blocks `ids` the rest takes back, judged on the day as you see it now (the main process – `folder.restStarts`): `taken` –
 * the blocks whose start goes back, `skipped` – those whose start stays (begun by you, touched since, not begun).
 */
export function restStartsDrafts(ctx: DayContext, state: DayState, ids: readonly string[], at: number): { drafts: TimerDraft[]; taken: string[]; skipped: string[] } {
  const back: RestBack[] = []
  const skipped: string[] = []
  for (const id of new Set(ids)) {
    const drafts = restStartBack(ctx, state, id, at)
    if (drafts) back.push({ block: id, drafts })
    else skipped.push(id)
  }
  return { drafts: backDrafts(back), taken: back.map((b) => b.block), skipped }
}

/** Why the „Cofnij” of the starts the rest took back is refused (the day's log said otherwise). */
export const REST_AGAIN_TEXT = {
  frozen: 'ten dzień jest już zamrożony',
  gone: 'tych zmian nie ma już w logu dnia',
  foreign: 'to nie są starty cofnięte przy przesunięciu reszty dnia'
} as const

type Logged = AnyEvent & { k: string; block?: unknown; at?: unknown; target?: unknown; reason?: unknown; autoRule?: unknown }

/**
 * „Cofnij” of the shift of the rest (T6243): the starts it took back given again – an `undo` of each of its `undo` events (`ids` – what
 * `restStarts` wrote; an undo of an undo, `undoneIds`). A block that began since (by itself at its new hour, or by you), and one whose hours the
 * „Cofnij” of the file left (`keep` – changed since, D313), stays as it is now (`kept`) – with it what went with its start (its end, the block a
 * fixed start sent behind); `restored` – the blocks begun again as before. Refused on a frozen day, when the events are not in the log (`gone`) or
 * not the rest's (`foreign`). `gone` – events the same „Cofnij” takes back first (D1113: a start by itself at the new hour): no change since.
 */
export function restStartsAgain(state: DayState, events: readonly AnyEvent[], ids: readonly string[], at: number, keep: readonly string[] = [], gone: ReadonlySet<unknown> = new Set()): { drafts: TimerDraft[]; restored: string[]; kept: string[] } | string {
  if (state.facts.frozen) return REST_AGAIN_TEXT.frozen
  const byId = new Map<string, Logged>()
  for (const e of events) if (isKnown(e)) byId.set(e.id, e as Logged)
  const found = [...new Set(ids)].map((id) => byId.get(id))
  if (!found.length || found.some((e) => !e)) return REST_AGAIN_TEXT.gone
  const list = (found as Logged[]).sort(compareEvents)
  if (!list.every((e) => e.k === 'undo' && e.reason === REST_BACK_REASON && typeof e.target === 'string')) return REST_AGAIN_TEXT.foreign
  const targets = list.flatMap((e) => {
    const t = byId.get(e.target as string)
    return t ? [{ undo: e, t }] : []
  })
  const starts = targets.filter((x) => x.t.k === 'block.start' && typeof x.t.block === 'string')
  // The start an event went back with: its block's own, else the fixed start of the same instant (the flexible block it sent behind or paused).
  const startOf = (t: Logged): Logged | undefined =>
    t.k === 'block.start' ? t : (starts.find((s) => s.t.block === t.block)?.t ?? starts.find((s) => s.t.at === t.at)?.t)
  const stays = new Set(keep)
  // T6245: a block with an event of its own after the rest took its start back – begun since (by itself at its new hour, or by you), parked,
  // cancelled, ended, paused – changed since: its start would come back under it.
  const last = list[list.length - 1]!
  const touched = new Set<string>()
  for (const e of events) {
    const b = isKnown(e) && !isPassive(e) && !gone.has(e.id) ? (e as Logged).block : undefined
    if (typeof b === 'string' && compareEvents(e, last) > 0) touched.add(b)
  }
  // The blocks of what went back with each start whose return would stop them – its own, the flexible block a fixed start paused (a block it sent
  // behind runs on there, whatever came since – D701): one of them changed since – the start stays taken back, and all of it with it.
  const partsOf = new Map<Logged, Set<string>>()
  for (const { t } of targets) {
    const s = startOf(t)
    if (!s || typeof s.block !== 'string') continue
    const set = partsOf.get(s) ?? new Set([s.block])
    if (typeof t.block === 'string' && t.k !== 'block.fg') set.add(t.block)
    partsOf.set(s, set)
  }
  const begunSince = (s: Logged) => typeof s.block === 'string' && (stays.has(s.block) || state.facts.blocks.get(s.block)?.startedAt != null)
  const changedSince = (s: Logged) => begunSince(s) || [...(partsOf.get(s) ?? [])].some((b) => touched.has(b))
  const drafts: TimerDraft[] = []
  const restored = new Set<string>()
  const kept = new Set<string>()
  for (const { undo, t } of targets) {
    if (state.facts.undone.has(undo.id)) continue
    const s = startOf(t)
    const block = typeof s?.block === 'string' ? s.block : null
    if (s && block != null && changedSince(s)) {
      kept.add(block)
      continue
    }
    drafts.push({ k: 'undo', at, target: undo.id, reason: 'user' })
    if (block != null && t === s) restored.add(block)
  }
  return { drafts, restored: [...restored], kept: [...kept] }
}
