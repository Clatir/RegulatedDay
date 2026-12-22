// adapted from FI src/shared/notifyPlan.ts @ adfd8dd
/**
 * The phone's notifications planned ahead (D806, TEL3, T4160–T4163): iOS runs no app in the background, so at every opening,
 * after a change of the data and before the app goes to the background the next days' notices are given to the system – the
 * ones a computer shows at their moment (`main/widget.ts` `notices`) that the plan alone foretells: 5 min before a block
 * waiting for „Zacznij” (a fixed session) and before a remote class and the commute (D230, D237). The reserve, the hard end
 * and the reminders depend on what happens until then – the open app's engine shows them live (the same ids, each once).
 * At most `PLANNED_MAX` (iOS keeps 64 of an app), nothing in the past, sorted by time; silent when the sound belongs to
 * a computer present (D806, `soundComputer`).
 */
import type { PlanBlock, DayFile } from './model/plan'
import type { AnyEvent, DaySnapshot } from './model/events'
import { NO_ROUTINE_COSTS } from './model/routines'
import { dayPlan } from './engine/createDay'
import { foldFacts } from './engine/facts'
import { blockInfos, plannedSpan } from './engine/blocks'
import { atOf, gridOf } from './engine/grid'

export interface PlannedNotice {
  /** The notice's id – the same as the open app's engine writes to the day's log (`notice.shown`): one of them, never both. */
  key: string
  /** When (ms). */
  at: number
  title: string
  body: string
  /** No sound: the sound is a computer's now (D806). */
  silent: boolean
  /** The bar's line its tap opens (as a computer's notification). */
  line: string | null
  day: string
}

/** A notice the plan of a day foretells (before the phone's switch, the sound and the time filter). */
export interface NoticeCandidate {
  key: string
  day: string
  at: number
  title: string
  body: string
  line: string | null
}

/** iOS keeps 64 planned notifications of an app: a margin for the ones shown at once. */
export const PLANNED_MAX = 60
/** Days planned ahead (today counts). */
export const PLAN_DAYS = 7
/** „Za 5 min” (D230). */
export const START_AHEAD_MS = 5 * 60_000
/**
 * With sound only this far ahead (D806, T4189): whether a computer will be present later is unknown when iOS gets the plan –
 * a notice further on goes silent (the plan is made again at every return to the background and every 10 min in front).
 */
export const SOUND_AHEAD_MS = 12 * 3_600_000

/** The id of the notice before a block's start (`main/widget.ts` – the grid index of its planned start). */
/**
 * The key of the phone's notice of the signature expiring (D861, `signing:<expiry>`): its own – no folder's; it stays through signing out
 * (T4738, the phone's `clearDelivered` leaves it).
 */
export const SIGNING_NOTICE_PREFIX = 'signing:'
export const isSigningKey = (key: unknown): boolean => typeof key === 'string' && key.startsWith(SIGNING_NOTICE_PREFIX)
export const start5Key = (day: string, blockId: string, startIdx: number): string => `notice:${day}:start5:${blockId}:${startIdx}`

const clockOf = (at: number): string => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)

export interface DayNoticeInput {
  date: string
  snapshot: DaySnapshot
  dayFile: DayFile | null
  /** The day's log (today: begun, parked, cancelled blocks and the notices shown; a day to come – none). */
  events: readonly AnyEvent[]
  /** The block's name as the bar says it (`blockName`). */
  name: (b: PlanBlock) => string
}

/**
 * The notices one day's plan foretells, as `main/widget.ts` words them: 5 min before a block of the plan waiting for „Zacznij”,
 * a remote class or the commute – not begun, parked or cancelled, not shown already (the day's `notice.shown`), and none whose
 * moment falls in a class or the commute (D858, as a computer – D236: `notices` stays silent while one runs) – by their planned
 * spans, those not cancelled, parked or ended.
 */
export function dayNotices(i: DayNoticeInput): NoticeCandidate[] {
  const grid = gridOf(i.date)
  const plan = dayPlan(i.snapshot, i.dayFile)
  const facts = foldFacts(grid, i.events)
  const shown = new Set(i.events.filter((e) => e.k === 'notice.shown').map((e) => (e as unknown as { notice: string }).notice))
  const infos = blockInfos(grid, plan, facts, i.snapshot.settings, NO_ROUTINE_COSTS)
  const byId = new Map(infos.map((b) => [b.id, b]))
  // The classes and the commute of the plan (`widget.ts` `inClass`: class mode or the commute) still ahead or running: [from, to).
  const quiet: Array<[number, number]> = []
  for (const b of infos) {
    const f = facts.blocks.get(b.id)
    if (!b.inPlan || !(b.rules.classMode || b.rules.kind === 'commute') || (f && (f.endedAt != null || f.parkedAt != null || f.cancelledAt != null))) continue
    const span = plannedSpan(b, byId)
    if (span) quiet.push([atOf(grid, span.start), atOf(grid, span.end)])
  }
  const out: NoticeCandidate[] = []
  for (const b of infos) {
    const f = facts.blocks.get(b.id)
    if (!b.inPlan || (f && (f.startedAt != null || f.parkedAt != null || f.cancelledAt != null))) continue
    const classLike = b.rules.kind === 'remoteClass' || b.rules.kind === 'commute'
    if (!b.waits && !classLike) continue
    const span = plannedSpan(b, byId)
    if (!span) continue
    const key = start5Key(i.date, b.id, span.start)
    if (shown.has(key)) continue
    const start = atOf(grid, span.start)
    const at = start - START_AHEAD_MS
    if (quiet.some(([from, to]) => at >= from && at < to)) continue
    const p = plan.find((x) => x.id === b.id)
    out.push({ key, day: i.date, at, title: `${p ? i.name(p) : b.categoryId} o ${clockOf(start)}`, body: b.waits ? 'Za 5 min – „Zacznij” czeka w pasku.' : 'Za 5 min.', line: `wait:${b.id}`})
  }
  return out
}

export interface PlanInput {
  now: number
  candidates: readonly NoticeCandidate[]
  /** The phone's switch „Powiadomienia na telefonie” and the kind's own switch (`MachinePrefs.notices.start5`). */
  on: boolean
  /** The sound plays here – no computer present has it (D806). */
  sound: boolean
}

/**
 * What iOS gets: the notices still ahead, the nearest first, at most `PLANNED_MAX`; none when switched off. With sound only
 * within `SOUND_AHEAD_MS` and while no computer present has it.
 */
export function plannedNotices(i: PlanInput): PlannedNotice[] {
  if (!i.on) return []
  const seen = new Set<string>()
  const out: PlannedNotice[] = []
  for (const c of [...i.candidates].sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))) {
    if (c.at <= i.now || seen.has(c.key)) continue
    seen.add(c.key)
    out.push({ key: c.key, at: c.at, title: c.title, body: c.body, silent: !i.sound || c.at - i.now > SOUND_AHEAD_MS, line: c.line, day: c.day })
    if (out.length >= PLANNED_MAX) break
  }
  return out
}
