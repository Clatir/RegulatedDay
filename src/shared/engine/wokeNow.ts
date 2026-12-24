/**
 * D1113: „Wstałem teraz” – you got up later than planned and say so with one click: the day's wake becomes now (down to the 5-minute grid), the
 * blocks of the morning move with it as they move with the field „pobudka” (D334: the flexible ones before the first fixed one – yours too), and the
 * starts the app made by itself while you slept go back to „not begun” – those of the morning come at their new hour, one behind the first fixed block
 * keeps its planned hour. Fixed blocks stay, begun or not. One change with one „Cofnij” that brings back the wake, the hours and the starts, whole or
 * not at all.
 *
 * Offered only until 12:00, at least `LATE_WAKE_MIN` after the day's wake, and only while nothing was begun by hand. Not where „Wstałeś później?”
 * (`lateWake.ts`) has none either – a stationary „zjazd” and a free day – nor while that card stands or once it was answered: then the morning has been
 * moved already, and it never moves twice. The app does not guess a late wake from the use of the computer (D488): you click.
 *
 * Judged here, for every place that shows the button (the window, the bar on the computer and on the phone, Ctrl K) and again in the main process on
 * the day as it is at the click (`DataFolder.wokeNow`), which writes it.
 */
import { dayRaw, putBlock, setAsked, setDayField, type Raw } from '../data/dayEdits'
import { countLabel, logicalClock } from '../format'
import { dayFileFrom, LATE_WAKE_NOW, type DayFile, type PlanBlock } from '../model/plan'
import { isPlain } from '../model/settings'
import { logicalDayOf, logicalMinuteOf } from '../time/day'
import { isIsoDate } from '../time/zone'
import { dayPlan } from './createDay'
import { computeDay, type DayContext, type DayState } from './day'
import { atOf, idxOfLogical } from './grid'
import { detectLateWake, LATE_WAKE_MIN, MORNING_END_MIN } from './lateWake'
import { plannedStartMin, wakeChange } from './planEdit'
import { appCourse, backDrafts, courseBack, REST_BACK_REASON, REST_BACK_RULES, restStartsAgain, type RestBack } from './restStarts'
import { simEvents } from './sim'
import { timerNow, type TimerDraft } from './timer'

/** The wake is read down to this grid (T6551): the blocks that move land on hours the plan uses, and two devices clicked in one minute agree. */
const WOKE_STEP_MIN = 5

/** What „Wstałem teraz” would do now. */
export interface WokeNow {
  /** The new wake (a logical minute on the grid of 5) and how much later than the day's wake it is. */
  wakeMin: number
  byMin: number
  /** The blocks whose planned hour changes – of the day's snapshot (they follow the wake) and yours. */
  blocks: string[]
  /** Yours among them, with their new hours – the ones the day's file is written with. */
  own: PlanBlock[]
  /** The blocks whose start by itself goes back (one behind the first fixed block too – its hour stays), and the events that do it. */
  taken: string[]
  drafts: TimerDraft[]
  /** The planned hour of each of them all after the change. */
  hours: PlannedHour[]
}

/** A block's planned hour (a logical minute; null – no hour, or not in the plan). */
interface PlannedHour {
  id: string
  at: number | null
}

/** What the change left – for its „Cofnij”. */
export interface WokeNowUndo {
  day: string
  /** The day's own wake before (null – the type's) and the one it set. */
  was: number | null
  wakeMin: number
  /** The blocks it moved or took back, each with its planned hour after it; `moved` – yours, from and to. */
  blocks: PlannedHour[]
  moved: Array<{ id: string; from: number; to: number }>
  /** Those the wake alone moved: no copy of them stood in the day's file. */
  follow: string[]
  /** The events that took the starts back. */
  written: string[]
}

/** Something of today was begun by hand: a block (or one the app began that you touched since – `appCourse`), a request, „Odcinam się”. */
const begunByHand = (ctx: DayContext, state: DayState): boolean =>
  state.facts.requests.length > 0 || state.facts.disconnect.length > 0 || [...state.facts.blocks].some(([id, f]) => f.startedAt != null && !appCourse(ctx, state, id))

const hourIn = (plan: readonly PlanBlock[], id: string): number | null => {
  const b = plan.find((x) => x.id === id)
  return b ? plannedStartMin(b, plan) : null
}

/** What „Wstałem teraz” does at the day's `now`; null – not offered. */
export function wokeNow(ctx: DayContext, state: DayState, dayFile: DayFile | null): WokeNow | null {
  if (logicalDayOf(ctx.now) !== ctx.date) return null
  const nowMin = logicalMinuteOf(ctx.date, ctx.now)
  const wakeMin = Math.floor(nowMin / WOKE_STEP_MIN) * WOKE_STEP_MIN
  const byMin = wakeMin - ctx.wakeMin
  if (nowMin >= MORNING_END_MIN || byMin < LATE_WAKE_MIN) return null
  const dayType = state.facts.snapshots.at(-1)?.dayType ?? ctx.snapshot.dayType
  if (dayType === 'zjazd-stacjonarny' || dayType === 'wolne') return null
  if (state.facts.closed || state.facts.frozen || dayFile?.asked.lateWake) return null
  if (begunByHand(ctx, state) || detectLateWake(ctx, state, dayFile)) return null
  const file = dayFile ?? dayFileFrom({}, ctx.date)
  // Each flexible block begun by itself that can go back, wherever it stands: you slept through it. A fixed one stays as it ran, and so does one that
  // follows what ran at the computer (D570).
  const fixed = new Set(state.blocks.flatMap((b) => (b.fixed ? [b.id] : [])))
  const back = new Map<string, TimerDraft[]>()
  const keep = new Set<string>()
  for (const [id, f] of state.facts.blocks) {
    if (f.startedAt == null) continue
    const start = appCourse(ctx, state, id)?.start
    const drafts = start && !fixed.has(id) && REST_BACK_RULES.has(start.rule) ? courseBack(ctx, state, id, ctx.now) : null
    if (drafts) back.set(id, drafts)
    else keep.add(id)
  }
  const own = wakeChange(ctx.snapshot, file, wakeMin, keep)
  const mine = new Map(own.map((b) => [b.id, b]))
  const before = dayPlan(ctx.snapshot, file)
  const after = dayPlan(ctx.snapshot, { ...file, wakeMin, blocks: file.blocks.map((b) => mine.get(b.id) ?? b) })
  const was = new Map(before.map((b) => [b.id, plannedStartMin(b, before)]))
  const blocks = after
    .filter((b) => {
      const f = state.facts.blocks.get(b.id)
      return !keep.has(b.id) && f?.parkedAt == null && f?.cancelledAt == null && plannedStartMin(b, after) !== was.get(b.id)
    })
    .map((b) => b.id)
  const moving = new Set(blocks)
  const wakeIdx = idxOfLogical(state.grid, wakeMin)
  const taken: RestBack[] = [...back].flatMap(([block, drafts]) => (moving.has(block) || state.facts.blocks.get(block)!.startedAt! < wakeIdx ? [{ block, drafts }] : []))
  const hours = [...new Set([...blocks, ...taken.map((t) => t.block)])].map((id) => ({ id, at: hourIn(after, id) }))
  return { wakeMin, byMin, blocks, own, taken: taken.map((t) => t.block), drafts: backDrafts(taken), hours }
}

/** The day's file with the change laid on it. */
export function wokeNowRaw(raw: Raw | null, date: string, w: Pick<WokeNow, 'wakeMin' | 'own'>): Raw {
  let after = setDayField(dayRaw(raw, date), 'wakeMin', w.wakeMin)
  for (const b of w.own) after = putBlock(after, b)
  return setAsked(after, 'lateWake', LATE_WAKE_NOW)
}

/** What its „Cofnij” needs, from the file it was laid on. */
export function wokeNowUndoOf(date: string, file: DayFile | null, w: Pick<WokeNow, 'wakeMin' | 'own' | 'blocks' | 'hours'>, written: readonly string[]): WokeNowUndo {
  const from = new Map((file?.blocks ?? []).map((b) => [b.id, b.startMin]))
  return {
    day: date,
    was: file?.wakeMin ?? null,
    wakeMin: w.wakeMin,
    blocks: w.hours.map((h) => ({ ...h })),
    moved: w.own.flatMap((b) => {
      const at = from.get(b.id)
      return at != null && b.startMin != null ? [{ id: b.id, from: at, to: b.startMin }] : []
    }),
    follow: w.blocks.filter((id) => !from.has(id)),
    written: [...written]
  }
}

export const morningMovedText = (blocks: number, byMin: number): string => `Przesunięto ${countLabel(blocks, 'blok', 'bloki', 'bloków')} o ${byMin} min`

/** Of the blocks taken back those that keep their hour: „2 bloki wracają do planu”; null – none. */
function backOnly(w: Pick<WokeNow, 'blocks' | 'taken'>): string | null {
  const n = w.taken.filter((id) => !w.blocks.includes(id)).length
  return n ? `${countLabel(n, 'blok wraca', 'bloki wracają', 'bloków wraca')} do planu` : null
}

/** „Przesunięto 4 bloki o 70 min” (and „ · 2 bloki wracają do planu”); nothing stood in the morning – the new wake first. */
export const wokeNowText = (w: Pick<WokeNow, 'wakeMin' | 'byMin' | 'blocks' | 'taken'>): string =>
  [w.blocks.length ? morningMovedText(w.blocks.length, w.byMin) : `Pobudka ${logicalClock(w.wakeMin)}`, backOnly(w)].filter((x) => x).join(' · ')

/** What the button does, said before the click (its tooltip, the line under it in „⋯”). */
export const wokeNowHint = (w: Pick<WokeNow, 'wakeMin' | 'byMin' | 'blocks' | 'taken'>): string => {
  const does = [w.blocks.length ? `poranne bloki ${w.byMin} min później` : null, backOnly(w)].filter((x) => x)
  return [`Pobudka ${logicalClock(w.wakeMin)}`, ...does].join(', ') + (does.length ? '; stałe zostają' : '')
}

/** Why it is not done, and why its „Cofnij” is refused (whole – nothing of it is taken back). */
export const WOKE_TEXT = {
  gone: 'plan poranka zmienił się w międzyczasie',
  frozen: 'ten dzień jest już zamrożony',
  wake: 'pobudka zmieniła się od tamtej pory',
  hours: 'przesunięty blok zmienił się od tamtej pory',
  begun: 'przesunięty blok został od tamtej pory zaczęty albo zmieniony',
  folder: 'plan dnia spotkał się ze zmianą z innego urządzenia – spróbuj za chwilę'
} as const

/**
 * „Cofnij” of „Wstałem teraz”: the events that give the starts back. What the app itself did since is no change of yours: a moved block that began by
 * itself at its new hour, and that only the app ran, is taken back first (it stands over the old start), then the old starts come again. A text –
 * refused, nothing is written: the wake or the hour of a block it moved or took back changed since – of the template's too, also when it only came to
 * the day's file (its hour would no longer follow the wake) – or you began, ended, parked or cancelled one.
 */
export function wokeNowBack(ctx: DayContext, state: DayState, file: DayFile | null, u: WokeNowUndo, at: number): { drafts: TimerDraft[] } | string {
  if (state.facts.frozen) return WOKE_TEXT.frozen
  if (file?.wakeMin !== u.wakeMin) return WOKE_TEXT.wake
  const plan = dayPlan(ctx.snapshot, file)
  const mine = new Map(file.blocks.map((b) => [b.id, b.startMin]))
  if (u.blocks.some((b) => hourIn(plan, b.id) !== b.at) || u.follow.some((id) => mine.has(id)) || u.moved.some((m) => mine.get(m.id) !== m.to)) return WOKE_TEXT.hours
  return morningStartsAgain(ctx, state, u.blocks.map((b) => b.id), u.written, at)
}

/**
 * The starts by themselves a change of the morning took back (`written` – its `undo` events) given again, with what the app did since with its blocks
 * taken back first (`courseBack`: at the new hour, also sent behind by a fixed block that began meanwhile – that one stays) – also for „Cofnij” of
 * „Wstałeś później?” (`lateWakeApply.ts`). A text – refused, whole.
 */
export function morningStartsAgain(ctx: DayContext, state: DayState, blocks: readonly string[], written: readonly string[], at: number): { drafts: TimerDraft[] } | string {
  const since: RestBack[] = []
  for (const id of blocks) {
    const f = state.facts.blocks.get(id)
    if (f?.parkedAt != null || f?.cancelledAt != null) return WOKE_TEXT.begun
    if (f?.startedAt == null) continue
    const drafts = courseBack(ctx, state, id, at)
    if (!drafts) return WOKE_TEXT.begun
    since.push({ block: id, drafts })
  }
  const over = backDrafts(since)
  if (!written.length) return { drafts: over }
  const laid = (drafts: readonly TimerDraft[]) => computeDay({ ...ctx, events: [...ctx.events, ...simEvents(ctx, drafts, at)] })
  // What no longer counts is no change since: what goes back here, and what you or the leader took back meanwhile.
  const gone = new Set<unknown>([...state.facts.undone, ...over.map((d) => (d as { target?: unknown }).target)])
  const again = restStartsAgain(over.length ? laid(over) : state, ctx.events, takenElsewhere(ctx, state, written), at, [], gone)
  if (typeof again === 'string') return again
  if (again.kept.length) return WOKE_TEXT.begun
  const drafts = [...over, ...again.drafts]
  return { drafts: [...drafts, ...behindSince(laid(drafts), again.restored)] }
}

/** T6565: `written` with the `undo` events another device wrote of the same starts by the same click there – one of them left, the start would stay taken back. */
function takenElsewhere(ctx: DayContext, state: DayState, written: readonly string[]): string[] {
  const undos = ctx.events.flatMap((e) => {
    const x = e as { k: string; target?: unknown; reason?: unknown }
    return x.k === 'undo' && typeof x.target === 'string' ? [{ id: e.id, target: x.target, rest: x.reason === REST_BACK_REASON }] : []
  })
  const ids = new Set(written)
  const targets = new Set(undos.flatMap((u) => (ids.has(u.id) ? [u.target] : [])))
  return [...new Set([...written, ...undos.flatMap((u) => (u.rest && targets.has(u.target) && !state.facts.undone.has(u.id) ? [u.id] : []))])]
}

/**
 * T6566: a start given again that still runs in front while another block began in front since: behind that one from its start, as that start would have
 * sent it (D701) – past its planned end by then, paused (D350).
 */
function behindSince(after: DayState, restored: readonly string[]): TimerDraft[] {
  const t = timerNow(after)
  const from = t.fg?.fact.runs.at(-1)?.from
  if (!t.fg || from == null) return []
  const fixed = t.fg.info.fixed
  return t.bg.flatMap((b): TimerDraft[] => {
    const run = b.fact.runs.at(-1)!
    if (!restored.includes(b.info.id) || run.bg || run.from > from) return []
    const by = { block: b.info.id, at: atOf(after.grid, from), ...(fixed ? { autoRule: 'fixedStart' } : {}) }
    return [fixed && b.plannedEnd >= from ? { k: 'block.fg', ...by, bg: true } : { k: 'block.pause', ...by }]
  })
}

/** The day's file with the change taken back (judged by `wokeNowBack`). */
export function wokeNowBackRaw(raw: Raw, u: WokeNowUndo): Raw {
  let after = setDayField(raw, 'wakeMin', u.was)
  const own = new Map(dayFileFrom(raw, u.day).blocks.map((b) => [b.id, b]))
  for (const m of u.moved) if (own.has(m.id)) after = putBlock(after, { ...own.get(m.id)!, startMin: m.from })
  if (isPlain(after.asked) && after.asked.lateWake === LATE_WAKE_NOW) {
    const { lateWake: _asked, ...asked } = after.asked
    after = { ...after, asked }
  }
  return after
}

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 500) : [])
const minute = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** The change as a window gives it back for „Cofnij”; null – not such a change. */
export function wokeNowUndoFrom(v: unknown): WokeNowUndo | null {
  if (!isPlain(v) || !isIsoDate(v.day) || !minute(v.wakeMin) || !(v.was === null || minute(v.was))) return null
  const moved = (Array.isArray(v.moved) ? v.moved : []).flatMap((m) => (isPlain(m) && typeof m.id === 'string' && minute(m.from) && minute(m.to) ? [{ id: m.id, from: m.from, to: m.to }] : []))
  const blocks = (Array.isArray(v.blocks) ? v.blocks : []).flatMap((b) => (isPlain(b) && typeof b.id === 'string' && (b.at === null || minute(b.at)) ? [{ id: b.id, at: b.at }] : []))
  return { day: v.day, was: v.was, wakeMin: v.wakeMin, blocks, moved, follow: texts(v.follow), written: texts(v.written) }
}
