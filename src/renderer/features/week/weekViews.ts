/**
 * The views of the page „Tydzień” (SNT1, D417, D418): which one is shown („Tydzień”, „3 dni”, „Agenda” – remembered by this
 * computer), the title of the three days, and where a block dragged over the columns would land (D305 in many columns). Pure
 * apart from the storage – the screens only draw what these give.
 */
import { mayMoveBetween } from '@shared/engine/calendarViews'
import { aheadDropOk } from '@shared/engine/moveAhead'
import { swapHintText, swapPlaces, type SwapPlace } from '@shared/engine/swap'
import { forecastPlace } from '@shared/engine/energy'
import { groupEndMin, groupRootOf, PARALLEL_SAME_TEXT, parallelDrop, parallelFullText, parallelJoinText } from '@shared/engine/parallel'
import type { HorizonBlock } from '@shared/engine/week'
import type { AgendaBlock } from '@shared/engine/calendarViews'
import { durationLabel, plDayMonth } from '@shared/format'
import { categoryName } from '@shared/model/rd'
import { DRAG_STEP_MIN, type PlanBlock } from '@shared/model/plan'
import { addDays, weekday } from '@shared/time/zone'
import { blockName, type Names } from '../plan/blockView'
import { snapMinute } from '../plan/gridCreate'
import { dayHeading, WEEKDAY_FULL } from './weekText'

export type WeekMode = 'week' | '3days' | 'agenda'

/** The switch of the page's heading, in its order. */
export const WEEK_MODES: ReadonlyArray<{ id: WeekMode; label: string }> = [
  { id: 'week', label: 'Tydzień' },
  { id: '3days', label: '3 dni' },
  { id: 'agenda', label: 'Agenda' }
]

const MODE_KEY = 'rd.weekMode'

/** A stored value as a mode: anything but a known one is the week (the page as it was before the views). */
export const parseWeekMode = (raw: string | null | undefined): WeekMode => (WEEK_MODES.some((m) => m.id === raw) ? (raw as WeekMode) : 'week')

/**
 * The view this computer showed last, in the window's own storage (T936: a habit of this window, not data – as the category of
 * a new block). Storage that cannot be read or written is no memory, never an error.
 */
export function lastWeekMode(compact = false): WeekMode {
  // The phone (TEL5, T4253): without a remembered view „3 dni” – seven columns do not fit a narrow screen (a swipe to the side is „Tydzień”).
  const first: WeekMode = compact ? '3days' : 'week'
  try {
    const raw = localStorage.getItem(MODE_KEY)
    return raw == null ? first : parseWeekMode(raw)
  } catch {
    return first
  }
}

/** Remembers the view just chosen. */
export function rememberWeekMode(mode: WeekMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // No storage: the page opens with „Tydzień” again.
  }
}

const GOALS_KEY = 'rd.goalsFolded'

/** Whether this computer folded the goals panel over the columns (UX19, P28): unfolded until it is. Storage that cannot be read is no memory. */
export function goalsFolded(): boolean {
  try {
    return localStorage.getItem(GOALS_KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers the goals panel folded or unfolded. */
export function rememberGoalsFolded(folded: boolean): void {
  try {
    if (folded) localStorage.setItem(GOALS_KEY, '1')
    else localStorage.removeItem(GOALS_KEY)
  } catch {
    // No storage: the panel opens unfolded again.
  }
}

const CASES_KEY = 'rd.weekCases'

/** Whether this computer left the panel „Sprawy” beside the columns open (UX19, P27): folded until it is opened. */
export function casesOpen(): boolean {
  try {
    return localStorage.getItem(CASES_KEY) === '1'
  } catch {
    return false
  }
}

/** Remembers the panel „Sprawy” open or folded. */
export function rememberCasesOpen(open: boolean): void {
  try {
    if (open) localStorage.setItem(CASES_KEY, '1')
    else localStorage.removeItem(CASES_KEY)
  } catch {
    // No storage: the panel is folded again.
  }
}

/** The title of „3 dni”: „wt 17.11 – cz 19.11.2026” (the year of each end when they differ). */
export function threeDaysTitle(dates: readonly string[]): string {
  const first = dates[0]
  const last = dates.at(-1)
  if (!first || !last) return ''
  const heading = (d: string) => dayHeading(d, weekday(d) - 1)
  const year = (d: string) => d.slice(0, 4)
  return year(first) === year(last) ? `${heading(first)} – ${heading(last)}.${year(last)}` : `${heading(first)}.${year(first)} – ${heading(last)}.${year(last)}`
}

/** The arrows of „3 dni” move by a day; the days stay around the one asked for. */
export const shiftDay = (date: string, n: number): string => addDays(date, n)

/** Where a block dragged over the columns would land: the column under the pointer, its start there, whether that day may take it. */
export interface BlockDrop {
  index: number
  startMin: number
  /** A day gone by (D417): the block is shown refused and a drop there changes nothing. */
  denied: boolean
  /**
   * Why it is refused when it is not a day gone by – the band says it: before now of today (D706, D707 – a block gone by, its copy, a copy of a block that
   * only copies, `BEFORE_NOW_TEXT`), a block that only copies held without Ctrl (`COPY_ONLY_TEXT`). Absent – „dzień minął”.
   */
  why?: string
  /** Dropped onto a block of the column (D492): beside it, or after its full group; absent – a move to `startMin`. */
  onto?: WeekOnto
  /** D720: grabbed by the right half and dropped onto a block of the column it swaps places with (`startMin` – where the dragged one goes); absent – none. */
  swap?: WeekSwap
  /** D1117: held with Shift – the rest of the day goes too: the words over the band („Z resztą dnia +30 min · 4 bloki”); absent – not held so. */
  rest?: string
}

/**
 * D720: a swap of two blocks of the columns – the block dropped onto (`target` of day `date`, its name `name`), the words over it (`text`, „⇄ Zamień z
 * „…””), where the dragged one goes (`a`) and where the target goes (`b`); `durationMin` – the dragged one's length in its plan (what the swap writes and
 * the band shows, T3463).
 */
export interface WeekSwap {
  target: string
  date: string
  name: string
  text: string
  a: SwapPlace
  b: SwapPlace
  durationMin: number
}

/** D720: a block of the columns that takes part in a swap – dragged by its body (D305, D417 – `movable`) or gone by today (D706, begun too – T3454). */
const swaps = (b: HorizonBlock): boolean => !b.outsidePlan && (b.movable === true || b.ahead === true)

/**
 * D720: block `from.block` of its day grabbed by the right half of its tile and held over block `onto.block` of its day – their swap: the rule of the
 * places on where their tiles stand (`swapPlaces`, each with its plan's length; across days too). Null – no swap (the drag stays a move): either block
 * cannot be dragged by its body, the same block, two blocks of one group of parallel blocks (T3452), a day gone
 * by either goes to (`mayMoveBetween`, `today`), a block gone by of today that would go before now (`nowMin` – the logical minute now, D706, T3454).
 */
export function weekSwap(from: { date: string; block: HorizonBlock }, onto: { date: string; block: HorizonBlock }, today: string, nowMin: number, nameOf: (b: HorizonBlock) => string): WeekSwap | null {
  const a = from.block
  const b = onto.block
  if ((a.id === b.id && from.date === onto.date) || !swaps(a) || !swaps(b)) return null
  if (from.date === onto.date && (a.alongside ?? a.id) === (b.alongside ?? b.id)) return null
  const length = (x: HorizonBlock) => x.durationMin ?? x.endMin - x.startMin
  const places = swapPlaces({ date: from.date, startMin: a.startMin, endMin: a.endMin, durationMin: length(a) }, { date: onto.date, startMin: b.startMin, endMin: b.endMin, durationMin: length(b) })
  if (!mayMoveBetween(from.date, places.a.date, today) || !mayMoveBetween(onto.date, places.b.date, today)) return null
  const late = (x: HorizonBlock, p: SwapPlace) => x.movable !== true && p.date === today && !aheadDropOk(p.startMin, nowMin)
  if (late(a, places.a) || late(b, places.b)) return null
  const name = nameOf(b)
  return { target: b.id, date: onto.date, name, text: swapHintText(name), a: places.a, b: places.b, durationMin: length(a) }
}

/** A drop onto a block of a column (D492): the block, where the dragged one would start, what is said; `same` – its own group, nothing changes. */
export interface WeekOnto {
  target: string
  startMin: number
  text: string
  same: boolean
}

/** A block of a column that takes no drop onto it: begun outside the plan, run already, passed, parked or cancelled. */
const NO_ONTO: ReadonlySet<HorizonBlock['state']> = new Set(['ran', 'missed', 'parked', 'cancelled'])

/**
 * The dragged block over the right part of block `target` of a column (`blocks` – the column's, D492; the group by the rules of
 * `engine/parallel.ts`): beside the target's group at the start of its first block – „Równolegle z <its name>”; the group holding
 * `max` blocks – right after the group, with the note of a full group; a block of its own group – nothing changes. Null – the
 * target takes no drop (the drag stays a move). The save counts it again from the day's plan (`moveWeekBlock`).
 */
export function weekOnto(blocks: readonly HorizonBlock[], dragged: string, target: string, max: number, nameOf: (b: HorizonBlock) => string): WeekOnto | null {
  const t = blocks.find((b) => b.id === target)
  // D712: a regeneration put in after a block is a group's block as any (T2482 gone).
  if (!t || t.id === dragged || t.outsidePlan || NO_ONTO.has(t.state)) return null
  // The rules of the drop are `parallelDrop`'s (T1263): the column's blocks as a plan – where each stands, beside whom.
  const inPlan = blocks.filter((b) => !b.outsidePlan)
  const plan = inPlan.map((b) => ({ id: b.id, alongside: b.alongside ?? null, anchor: null, startMin: b.startMin, durationMin: Math.max(1, b.endMin - b.startMin) }) as unknown as PlanBlock)
  // A block from another day comes into the column on its own (beside nobody).
  if (!plan.some((b) => b.id === dragged)) plan.push({ id: dragged, alongside: null, anchor: null, startMin: null, durationMin: 1 } as unknown as PlanBlock)
  // A full group: the dragged block after its end where the forecast puts it (D642: not where an assumed tile is drawn).
  const ends = new Map(blocks.map((b) => [b.id, forecastPlace(b).endMin]))
  const linked = inPlan.map((b) => ({ id: b.id, alongside: b.alongside ?? null }))
  const drop = parallelDrop(plan, dragged, target, max, (root) => groupEndMin(linked, root, (id) => ends.get(id) ?? null))
  if (!drop) return null
  const rootId = drop.kind !== 'same' ? drop.root : (groupRootOf(new Map(linked.map((b) => [b.id, b])), target) ?? target)
  const root = blocks.find((b) => b.id === rootId) ?? t
  if (drop.kind === 'same') return { target, startMin: root.startMin, text: PARALLEL_SAME_TEXT, same: true }
  if (drop.kind === 'full') return { target, startMin: drop.patch.startMin ?? root.startMin, text: parallelFullText(max), same: false }
  return { target, startMin: drop.patch.startMin ?? root.startMin, text: parallelJoinText(nameOf(root)), same: false }
}

/**
 * The start the dragged block would have (D305: the 5-minute grid, as the axis of „Dziś”): from where the pointer is in the
 * column, less where the block was grabbed (`grabPx` from its top – it follows the hand); never before the axis nor with
 * its end beyond it.
 */
export function dropStart(o: { pointerY: number; colTop: number; grabPx: number; ppm: number; lo: number; hi: number; durationMin: number }): number {
  const raw = o.lo + (o.pointerY - o.colTop - o.grabPx) / o.ppm
  // The last start on the grid that leaves the block's end on the axis (the axis itself ends on a full hour).
  const latest = Math.max(o.lo, Math.floor((o.hi - o.durationMin) / DRAG_STEP_MIN) * DRAG_STEP_MIN)
  return Math.min(Math.max(snapMinute(raw), o.lo), latest)
}

/** The drop under the pointer: its column's date decides whether it is allowed (`mayMoveBetween`, from the clock of the page). */
export function dropOn(index: number, startMin: number, from: string, to: string, today: string): BlockDrop {
  return { index, startMin, denied: !mayMoveBetween(from, to, today) }
}

/** A drop that has not changed: nothing to draw again (the pointer moves a good deal more often than a minute of the grid). */
export const sameDrop = (a: BlockDrop | null, b: BlockDrop | null): boolean =>
  a === b ||
  (a != null && b != null && a.index === b.index && a.startMin === b.startMin && a.denied === b.denied && a.why === b.why && a.onto?.target === b.onto?.target && a.onto?.text === b.onto?.text && a.swap?.target === b.swap?.target && a.rest === b.rest)

/** What a drop that changes nothing is: the same day and the same start. */
export const dropStays = (from: string, to: string, was: number, now: number): boolean => from === to && was === now

/** The words over the band of a refused drop. */
export const DENIED_TEXT = 'dzień minął'
/** D706, D707: the band of a place before now of today a block gone by (or a copy that is no move) may not take. */
export const BEFORE_NOW_TEXT = 'przed „teraz”'
/** D707 (review r3): a block that does not move held without Ctrl – it only copies. */
export const COPY_ONLY_TEXT = 'tylko kopia (Ctrl)'

/** The first line of a day of „Agenda”: „Dziś · środa 18.11”, „Jutro · czwartek 19.11”, else „piątek 20.11”. */
export function agendaHeading(date: string, today: string): string {
  const day = `${WEEKDAY_FULL[weekday(date) - 1]} ${plDayMonth(date)}`
  if (date === today) return `Dziś · ${day}`
  return date === addDays(today, 1) ? `Jutro · ${day}` : day
}

/** The line of a day without anything in „Agenda”. */
export const AGENDA_EMPTY = 'nic'

/** What a block says in „Agenda”: its name, its length and its category (the hour stands apart, in its own column). */
export interface AgendaRow {
  name: string
  length: string
  category: string
}

export function agendaRow(b: AgendaBlock, names: Names): AgendaRow {
  const category = categoryName(names.rd, b.categoryId)
  return { name: `${b.outsidePlan ? '+ ' : ''}${blockName(b.named, names)}`, length: durationLabel(b.durationMin), category }
}
