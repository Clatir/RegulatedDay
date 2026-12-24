/**
 * The columns of days on one axis of hours (D356; „Tydzień” – seven of them, „3 dni” – three, D417, in a larger scale): above
 * each its type, the boundary (kept, not kept, in progress, free, no data) and the regeneration against the minimum; the
 * blocks as planned, on days gone by as it was, the energy as a strip at the left edge of a column (D500). A click on the
 * heading of a day or on a block opens its plan, as in the calendar (D295); a click on an empty place of a column (or a drag over it) opens
 * the small window of a new block there (D366). A block that may be moved (`HorizonBlock.movable`) is dragged to another hour
 * or another day (D305, D417, D422): the place it would take is shown while it is held, the drop is `moveWeekBlock`; with Ctrl
 * held when it is let go (D513) – a copy there (`copyDayBlock`), the block stays: the cursor has „+” while Ctrl is held. A block of a selection
 * of two and more drags the whole group (D531): every selected block by the same difference of days and minutes, each shown at its new place
 * while it is held (`week-group-drop`), Esc ends it, the drop is `dragDayGroup` (with Ctrl – the group's copy).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent, type ReactNode } from 'react'
import type { HorizonBlock, HorizonDay } from '@shared/engine/week'
import type { PastHours } from '@shared/engine/pastFix'
import type { Costs } from '@shared/model/categories'
import { featureOn } from '@shared/model/features'
import type { PlanBlock } from '@shared/model/plan'
import { logicalClock } from '@shared/format'
import { ownSteps } from '@shared/model/routineSteps'
import { whole } from '@shared/nowrap'
import type { DragKey } from '@shared/engine/groupDrag'
import type { GroupDay } from '@shared/engine/groupEdit'
import { logicalMinuteOf, ownLogicalMinuteOf } from '@shared/time/day'
import { daysBetween } from '@shared/time/zone'
import { attachmentsOfBlock, type BlockPlace } from '@shared/model/attachment'
import { settingsOn, DAY_TYPE_NAMES, type DayTypeId } from '@shared/model/settings'
import { stepsCounter } from '@shared/model/steps'
import { SERIES_MARK } from '@shared/seriesText'
import { categoryStrong } from '@shared/theme'
import { weekday } from '@shared/time/zone'
import { menuBind } from '../../components/ContextMenu'
import { useCompact } from '../../components/compact'
import { useDense } from '../../store/density'
import { CopyToggle } from '../../components/touchBars'
import { usePressGesture, type PressGesture } from '../../lib/usePressGesture'
import { useDayMenu } from '../calendar/useDayMenu'
import { cx } from '../../components/ui'
import { contentTop, followAxis, scrollAxis, scrollParent } from '../../lib/axisScroll'
import { LINE_TOP_VAR, useStickyHead } from '../../lib/stickyHead'
import { useDeleteSelected } from '../../lib/deleteKey'
import { useNewShortcut } from '../../lib/escape'
import { useData, type SaveAnswer } from '../../store/data'
import { useNow } from '../../lib/clock'
import { useMachine, useTheme } from '../../store/machine'
import { tileLook } from './tileLook'
import { openDay, openPick, setBlockDraft, toast } from '../../store/ui'
import { DAY_TYPE_COLORS, dayTypeSwatch } from '../calendar/dayTypes'
import { blockColor, blockKind, blockName, type Names } from '../plan/blockView'
import { DEFAULT_NEW_BLOCK_MIN, dragStarted, snapMinute, type GridRange } from '../plan/gridCreate'
import { NO_GRID, RangeBand, useGridCreate } from '../plan/gridDrag'
import { AllDayBar } from '../allday/AllDayBar'
import { attachBadge, attachBadgeTitle, dayPlace } from '../attachments/attachView'
import { EnergyStrip, STRIP_WIDTH } from './EnergyStrip'
import { costRoom, noEnergyMarked, TileCost, type CostTrial } from '../plan/TileCost'
import { BARS_EDGE_PX, barsRoom, TileCostBars } from '../plan/TileCostBars'
import { useCostBars } from './useCostFit'
import { costTrial } from '@shared/engine/trialEnergy'
import { hasEnergy, SUPPOSED_TILE_TEXT } from '../plan/energyDraw'
import { ReserveCauseHint, ReserveRing, reserveTileProps, useReserveHint } from '../plan/ReserveCauseHint'
import { reserveCauses, type ReserveCause } from '@shared/engine/reserveCause'
import { NewBlockPopover, newBlockStart } from './NewBlockPopover'
import { freeHourStart, newBlockDay, NO_NEW_DAY_TEXT, dayWakeMin } from './weekNew'
import { axisHeight, axisRange, axisY, blockSpan, columnAt, dayIndexes, hourMarks, laneLayout, NEW_BLOCK_WIDTH, popoverPlace, sameDrag, WEEK_PPM } from './weekLayout'
import { saveTileCosts, saveTileNoEnergy, saveTileRegenAfter, type CostAsk } from '../plan/costSave'
import { regenAfterOfBlock } from '../plan/RegenAfterField'
import type { RegenAfter } from '@shared/model/categories'
import { blockScale } from '../plan/blockScale'
import { horizonSource, tileSource, type TileSource } from '../plan/costSourceSave'
import { sourceDiff, sourceDiffText, templateIndexOn, type SourceBlock } from '@shared/engine/costSource'
import { renameDayBlock } from '../plan/nameSave'
import { onTileName, renameInfo, TileNameField, useOpenWait, useTileRename, type OpenWait, type RenameInfo, type TimelineRename } from '../plan/tileRename'
import { afterMoveWeek, copyDayBlock, moveWeekBlock } from './weekMove'
import { aheadDropOk } from '@shared/engine/moveAhead'
import { showWeekLine, tellMoved } from './weekActions'
import { TileHours } from './TileHours'
import { blockDashed, blockRinged, blockStateText, boundaryLine, columnLabel, dayHeading, dayStateLine, regenLine, WEEKDAY_FULL, type ColumnLine, type Tone } from './weekText'
import { BEFORE_NOW_TEXT, COPY_ONLY_TEXT, DENIED_TEXT, dropOn, dropStart, dropStays, sameDrop, weekOnto, weekSwap, type BlockDrop, type WeekSwap } from './weekViews'
import { grabHalf, inParallelZone, SWAP_CURSOR, tileAt } from '../plan/parallelDrag'
import { swappedText, undoEditToast } from '../today/dayActions'
import { inWeek, stateOfWeek, useWeekGroup, type WeekGroup } from './weekSelect'
import { clipText } from '@shared/engine/blockPaste'
import { focusIn, useBlockClipboard } from '../../lib/useBlockClipboard'
import { clipCopiedText, pasteBlocks, PASTE_WHERE_TEXT } from '../plan/blockPaste'
import { blockKey, parseBlockKey } from '../plan/groupMenu'
import { WeekDays, WeekTrial, type WeekTrialDrop } from './WeekTrial'
import { GroupBadge, GroupHead, GroupStrip, openBlockOf, RowBar, RowFront, WeekGroupSheet } from './WeekGroupTiles'
import { WeekParkedRow } from './WeekParked'
import { useWeekEdges, WeekEdgeHint, WeekGap } from './WeekPast'
import { usePastEdit, type PastTile } from '../plan/pastEdit'
import { behindKeyOf, behindSetOf, columnGroups, groupDraw, GROUP_SIDE_PX, ROW_FRONT_ROOM, rowStates, rowTop, runsBehind, STRIP_ROOM_PX } from './weekGroups'
import { useWidget } from '../../store/widget'
import { GROUP_ROW_PX } from '../plan/phoneGroups'
import { PARALLEL_STATE_TEXT } from '../plan/ParallelSheet'
import { countDragDays, dragDayGroup, dragDaySwap, dragGoing } from '../plan/groupDrag'
import { dropRest } from '../plan/restDrag'
import { restDragPreview, restHintText } from '@shared/engine/dragRest'

const AXIS_PX = 48
const NO_GAPS: readonly PastHours[] = []
/** D1030: a heading of a day – no frame (the column under it has one); the day of today in an accent pill. */
const HEADING_CLASS = 'border-transparent bg-transparent hover:bg-hover'
const TODAY_PILL = 'rounded-full bg-accent px-2 py-0.5 text-on-accent'
const TONE_CLASS: Record<Tone, string> = { ok: 'text-sea', bad: 'text-rose', muted: 'text-muted', plain: 'text-fg' }

/** N19: the window of a tile's cost in a column says the lowest energy of that day before and with the cost – the day counted by the grid when the window is open (`WeekDays`). */
const weekCostTrial = (days: WeekDays, date: string, id: string): CostTrial => ({ day: () => days.of(date), change: (day, costs) => costTrial(day, id, costs) })

/** The drop of a block into a day gone by changes nothing (D417) – said when the save is refused after all (the day turned over). */
export const PAST_DROP_TEXT = 'Dni minionych nie zmieniasz przeciąganiem.'

/**
 * The new block asked for on the grid (D366, D371): the days in a row it is for (one, or those a drag crossed), its span, and
 * where its small window stands (pixels from the grid's corner); `seq` – which ask it is (a new ask is a new window).
 */
interface NewPick {
  seq: number
  dates: string[]
  startMin: number
  durationMin: number
  /** Dragged out (a range, also across days) – intended: saved by a click outside even untouched (D461); a bare click is not. */
  dragged: boolean
  /** Its length is yours (`rangedPick`): dragged up or down – a change of the subcategory keeps it (D662, T3098). */
  ranged: boolean
  place: { left: number; top: number }
}

/** A drag over the columns in progress (D371): the column it began in, the one under the pointer now, its span of hours. */
interface Held {
  from: number
  to: number
  range: GridRange
}

/** A block lifted by the pointer (D417): where it was, how it was grasped, and the last place it would take. */
interface Lift {
  id: string
  date: string
  name: string
  durationMin: number
  startMin: number
  /** The column it came from. */
  col: number
  pointer: number
  x0: number
  y0: number
  /** Pixels from the top of the block where it was grasped – the block follows the hand, not the pointer's point. */
  grabPx: number
  moved: boolean
  last: BlockDrop | null
  /** The last place at its hour, never beside another block (D513: a copy goes there, D492's drop onto a block is a move's only). */
  plain: BlockDrop | null
  /** A block of a selection of two and more (D531): every selected block goes with it (its key, its day, its block); null – it alone. */
  members: GroupMember[] | null
  /** The days of the group counted for its places (`countDragDays`, read once it is dragged); null – not yet. */
  counted: ReadonlyMap<string, GroupDay> | null
  /** What the places of the group were last judged for (the column, the start, Ctrl; the days counted) – judged again only when it changes. */
  placedFor: string | null
  /** D706: a block of today gone by (`HorizonBlock.ahead`) – it goes alone to now or later today, or to a day to come; never onto another block. */
  ahead: boolean
  /** D707 (review r1): a block of the plan that does not move (a day gone by, running, „po bloku”…) grabbed with Ctrl – it only copies. */
  copyOnly: boolean
  /** Where a copy would go (D513, D707): any day from today on; a block gone by of today – not before now. */
  copyAt: BlockDrop | null
  /** D720: grabbed by the right half of its tile (alone, a block that moves) – dropped onto a block that takes a swap, the two swap places. */
  grabRight: boolean
  /** D1117: what Shift held shows for the place last counted – where the grabbed block itself goes (never before now) and the words of its band; null – not counted yet. */
  rest: { startMin: number; text: string } | null
  /** TEL6: grabbed by a finger held still on the phone – it moves once the finger dragged past the slop; „Kopiuj” is its Ctrl; never the swap of D720. */
  touch?: true
}

/** Where a block is grabbed: the press of a mouse, or the hold of a finger (TEL6 – `touch`: where it was held). */
interface GrabAt {
  /** D1020: where the block's own tile would stand (a row of a group tile is drawn elsewhere) – the drag counts its grip from there. */
  ownTop?: number
  button: number
  ctrlKey: boolean
  pointerId: number
  clientX: number
  clientY: number
  /** The tile's rectangle then. */
  rect: DOMRect
  touch?: true
}

/** What a move of a held block reads of its pointer (a window's `pointermove`, or the last one again after the view scrolled under it – TEL6). */
interface MoveAt {
  pointerId: number
  buttons: number
  clientX: number
  clientY: number
  ctrlKey: boolean
  /** D1117: the rest of the day goes with the block. */
  shiftKey: boolean
}

/** A selected block of a group being dragged (D531). */
interface GroupMember {
  key: string
  date: string
  block: HorizonBlock
}

/** Where a selected block of the group would land while the grabbed one is held (D531): its column, its start, its length. */
export interface GroupBand {
  key: string
  index: number
  startMin: number
  durationMin: number
}

/**
 * The places of the other selected blocks of a group dragged with the grabbed one (D531, T1765): those the drop takes – `places`, the judgement of
 * the drop (`dragGoing`: a block taken at its new start, one anchored to it in its new day at where the column shows it plus the minutes `dm`), in
 * the columns of the view; the others stay (no band).
 */
export function groupBands(days: readonly HorizonDay[], members: readonly GroupMember[], grabbed: string, places: ReadonlyArray<DragKey & { to: string; startMin: number | null }>, dm: number): GroupBand[] {
  const byKey = new Map(members.map((m) => [m.key, m]))
  return places.flatMap((p) => {
    const key = blockKey(p.date, p.id)
    const m = byKey.get(key)
    const index = days.findIndex((d) => d.date === p.to)
    if (key === grabbed || !m || index < 0) return []
    return [{ key, index, startMin: p.startMin ?? m.block.startMin + dm, durationMin: m.block.endMin - m.block.startMin }]
  })
}

/** What a block needs to be dragged (`BlockBox`): the press, whether a drag has just ended on it (its click is not a click), whether it is the one held. */
export interface BlockGrab {
  down: (e: PointerEvent<HTMLElement>) => void
  consumed: () => boolean
  dragging: boolean
  /** TEL6: grabbed by a finger and not moved yet (lifted – a move drags it, the release opens its menu). */
  held?: boolean
}

export function DayGrid({
  days,
  from,
  to,
  ppm = WEEK_PPM,
  mode = 'week',
  openCard,
  onCardOpened,
  opened,
  onPicking,
  allDays,
  reserveAction
}: {
  days: HorizonDay[]
  from: number
  to: number
  /** Pixels a minute (`WEEK_PPM`; „3 dni” – larger). */
  ppm?: number
  mode?: 'week' | '3days'
  openCard: string | null
  onCardOpened: () => void
  /**
   * The view the page has already put at its hour (D563, P6): the grid does it once per opening of a view – not at each week or day an arrow
   * brings (the grid is keyed by its first day). Left out – the grid never scrolls.
   */
  opened?: MutableRefObject<string | null>
  /** Says whether the small window of a new block is open (the page's keys of the period wait while it is). */
  onPicking?: (open: boolean) => void
  /** The days as counted, with the blocks of the unchecked calendars too (`days` has them taken out): the free hour of Ctrl+N is looked for among all. */
  allDays?: readonly HorizonDay[]
  /** An action under the words of a tile's reserve hint (N20 – a slot for the page; N3 puts „Wstaw regenerację tutaj” there); `date` – the column's day. Left out – the hint only tells. */
  reserveAction?: (id: string, cause: ReserveCause, date: string) => ReactNode
}) {
  const { rd, routines, requests, templates } = useData()
  // D1118: the right button on a day's heading (the phone – a finger held on it) – the one menu of a day.
  const dayMenu = useDayMenu('week', { testId: 'week-day-menu' })
  const today = useData((s) => s.view?.today ?? '')
  const bodyRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  // D1117: a new line of a change stands under the days' heading of the scrolled page (`useFreshLine`).
  useStickyHead(headRef, true, LINE_TOP_VAR)
  const asks = useRef(0)
  const [pick, setPick] = useState<NewPick | null>(null)
  const [held, setHeld] = useState<Held | null>(null)
  // D1020, D1021: the sheet of a group's blocks that a strip or a badge opened (the phone) – the day and a block of the group.
  const [sheet, setSheet] = useState<{ date: string; id: string } | null>(null)
  // D1025: the blocks of today running behind as blocks of a group – the timer's, as the bar tells them (not the plan's order).
  // A stable string (the view comes every 15 s – the computer's grid does not draw again for nothing).
  const compact = useCompact()
  const behindKey = useWidget((s) => (compact ? behindKeyOf(s.view?.background) : ''))
  const behind = useMemo(() => behindSetOf(behindKey), [behindKey])
  const brightness = useMachine((s) => s.prefs.brightness)
  const { lo, hi } = axisRange(from, to)
  const height = axisHeight(lo, hi, ppm)
  const marks = hourMarks(lo, hi)
  // D563 (P6): a range with today – „teraz” a third of the way down; any other – from an hour before the earliest wake. The sticky heading is not counted in;
  // what grows over the axis meanwhile (the strip of all-day events in the heading, the goals, the chips) is followed until you act.
  const axisIn = useRef({ days, lo, hi, ppm })
  axisIn.current = { days, lo, hi, ppm }
  useLayoutEffect(() => {
    if (!opened || opened.current === mode) return
    const body = bodyRef.current
    const box = body ? scrollParent(body) : null
    const content = box?.firstElementChild
    if (!body || !box || !(content instanceof HTMLElement)) return
    opened.current = mode
    const apply = () => {
      const a = axisIn.current
      const top = contentTop(body, box)
      const todayCol = a.days.find((d) => d.when === 'today')
      const nowMin = todayCol ? logicalMinuteOf(todayCol.date, Date.now()) : null
      const wakes = a.days.flatMap((d) => (d.wakeMin != null ? [d.wakeMin] : []))
      scrollAxis(box, {
        axisTop: top,
        nowY: nowMin != null && nowMin >= a.lo && nowMin <= a.hi ? top + axisY(nowMin, a.lo, a.ppm) : null,
        wakeY: wakes.length ? top + axisY(Math.min(...wakes), a.lo, a.ppm) : null,
        hourPx: 60 * a.ppm,
        reserved: headRef.current?.offsetHeight ?? 0
      })
    }
    apply()
    const stop = followAxis(box, content, apply)
    // Taken down before you acted (the effect run twice in development, a view replaced at once): the next one puts the axis again.
    return () => {
      if (stop()) opened.current = null
    }
  }, [])
  const namesOf = useMemo(() => (date: string): Names => ({ rd, settings: settingsOn(rd.settings, date), routines, requests }), [rd, routines, requests])
  const cols = { gridTemplateColumns: `${AXIS_PX}px repeat(${days.length}, minmax(0, 1fr))` }
  const dates = useMemo(() => days.map((d) => d.date), [days])
  // D527, D528: the selection of many blocks over the days (Ctrl+click, Shift+click, Shift+arrows, Ctrl+A, Esc, the menu of the right button); Del asks once for all.
  // N16 (D634): „Skopiuj do tygodni…” in the menu of the selection of the columns.
  // D657: the selected blocks of the columns as „Zapisz koszty na stałe w źródłach” reads them (a block begun outside the plan – no block of the plan).
  const sourcesOf = useCallback(
    (keys: readonly string[]): SourceBlock[] =>
      keys.flatMap((k) => {
        const { date } = parseBlockKey(k)
        const b = days.find((d) => d.date === date)?.blocks.find((x) => blockKey(date, x.id) === k)
        return b ? [{ key: k, date, block: b.outsidePlan ? null : horizonSource(b), cost: b.cost, state: stateOfWeek(b.state) }] : []
      }),
    [days]
  )
  const group = useWeekGroup({ days, scope: `${mode}|${dates[0]}`, today, energy: rd.general.modules.energy, namesOf, saveAs: true, copyWeeks: true, sources: sourcesOf, pick: true })
  useDeleteSelected(group.removeTarget)
  // N9: F2 on the one selected block (Ctrl+click) or a double click on a block's name – its name in place; the key of a block is `blockKey(date, id)`.
  const byKey = useMemo(() => new Map(days.flatMap((d) => d.blocks.map((b): [string, HorizonBlock] => [blockKey(d.date, b.id), b]))), [days])
  // D707: Ctrl+C – the selected blocks of the plans into the app's clipboard; Ctrl+V – onto the day under the pointer (the last column it was over), at their hours.
  const pointedDay = useRef<string | null>(null)
  useBlockClipboard({
    enabled: true,
    when: inWeek,
    pasteWhen: (e) => inWeek(e) || focusIn(e, 'week'),
    copy: () => {
      const tiles = group.sel.selected.flatMap((k) => {
        const b = byKey.get(k)
        if (!b || b.outsidePlan) return []
        const { date, id } = parseBlockKey(k)
        return [{ date, id, startMin: b.startMin, endMin: b.endMin, name: blockName({ ...b.named, note: '' }, namesOf(date)) }]
      })
      return tiles.length ? { keys: tiles.map((t) => ({ date: t.date, id: t.id })), text: clipText(tiles, logicalClock) } : null
    },
    paste: (keys) => {
      const to = pointedDay.current
      if (!to) return toast(PASTE_WHERE_TEXT, 'info')
      void pasteBlocks({ view: 'week', keys, to })
    },
    copied: (n) => toast(clipCopiedText(n), 'info')
  })
  const rename = useTileRename({
    target: () => (group.sel.count === 1 ? (group.sel.selected[0] ?? null) : null),
    info: (key) => {
      const b = byKey.get(key)
      // A block begun outside the plan has no plan block to carry a name.
      return renameInfo(b?.named, b != null && !b.outsidePlan, () => blockName({ ...b!.named, name: null }, namesOf(parseBlockKey(key).date)))
    },
    save: (key, name) => {
      const { date, id } = parseBlockKey(key)
      return renameDayBlock(date, id, name)
    },
    scope: `${mode}|${dates[0]}`
  })
  // The one wait for a second click on a block's name (see `BlockBox`): ended by another week or view, by the block going away (undone, changed from outside), by F2, Esc and any press.
  const openWait = useOpenWait()
  const waitScope = `${mode}|${dates[0]}`
  useEffect(() => openWait.cancel(), [waitScope])
  useEffect(() => {
    if (openWait.waiting != null && !byKey.has(openWait.waiting)) openWait.cancel()
  }, [byKey, openWait.waiting])
  /** The rectangle a column has on the screen; null when it is not there. */
  const columnRect = (i: number): DOMRect | null => bodyRef.current?.querySelector(`[data-testid="week-col-${days[i]?.date}"]`)?.getBoundingClientRect() ?? null
  // The columns' rectangles are read when the pointer first asks – with the column's distance from the top of the grid's body (`off`), so that a page
  // scrolled meanwhile is followed by one read of the body – and anew after any scroll while a block is held (`liftBlock`: sideways too).
  type ColumnBox = { left: number; right: number; off: number }
  const rects = useRef<ColumnBox[] | null>(null)
  const readRects = (): ColumnBox[] => {
    const out: ColumnBox[] = []
    const body = bodyRef.current?.getBoundingClientRect()
    if (!body) return []
    for (let i = 0; i < days.length; i++) {
      const r = columnRect(i)
      if (!r) return []
      out.push({ left: r.left, right: r.right, off: r.top - body.top })
    }
    return out
  }
  /** The column under `x` (the pointer of a drag may be in another one than where it began); `fallback` where the grid cannot be read. */
  const columnUnder = (x: number, fallback: number): number => columnAt(x, (rects.current ??= readRects()), fallback)
  /** A click (an hour long) or a drag over an empty place of the columns `first`–`last` asks for a new block there. */
  const pickOn = (first: number, last: number, r: GridRange, dragged = true) => {
    const body = bodyRef.current?.getBoundingClientRect()
    if (!body) return
    const idx = dayIndexes(first, last)
    const side = columnRect
    const a = side(idx[0]!)
    const b = side(idx.at(-1)!)
    if (!a || !b) return
    const place = popoverPlace({ gridWidth: body.width, colLeft: a.left - body.left, colRight: b.right - body.left, top: a.top - body.top + axisY(r.startMin, lo, ppm), width: NEW_BLOCK_WIDTH })
    setPick({ seq: ++asks.current, dates: idx.map((i) => days[i]!.date), startMin: r.startMin, durationMin: r.endMin - r.startMin, dragged, ranged: rangedPick(r, dragged), place })
  }
  const spanHeld = held ? dayIndexes(held.from, held.to) : []
  const picking = pick != null
  const onPickingRef = useRef(onPicking)
  useLayoutEffect(() => {
    onPickingRef.current = onPicking
  })
  useEffect(() => {
    onPickingRef.current?.(picking)
    return () => onPickingRef.current?.(false)
  }, [picking])
  // Ctrl+N (D6, P9): the window of a new block today – or on the first day shown from today – at the nearest free hour (`weekNew.ts`); one window at a time.
  useNewShortcut(() => {
    if (pick) return
    const date = newBlockDay(dates, today)
    const i = date ? dates.indexOf(date) : -1
    const d = days[i]
    if (!d) return void toast(NO_NEW_DAY_TEXT)
    const whole = allDays?.find((x) => x.date === d.date) ?? d
    const wakeMin = dayWakeMin(settingsOn(rd.settings, d.date), d.date, whole)
    // D662 (T3099): a free place as long as the new block will be (the default length of the subcategory the window starts with).
    const { length } = newBlockStart(namesOf(d.date))
    const startMin = freeHourStart(whole.blocks, { isToday: d.date === today, nowMin: ownLogicalMinuteOf(d.date, Date.now()), wakeMin, date: d.date }, length)
    pickOn(i, i, { startMin, endMin: startMin + length }, false)
  })

  // A block dragged (D417): its listeners are the window's (the pointer leaves the block at once), they read what the page has now.
  const latest = useRef({ days, lo, hi, ppm, today, max: rd.general.parallelMax })
  latest.current = { days, lo, hi, ppm, today, max: rd.general.parallelMax }
  const lift = useRef<Lift | null>(null)
  const unlisten = useRef<(() => void) | null>(null)
  const busy = useRef(false)
  const muted = useRef(false)
  const [flight, setFlight] = useState<string | null>(null)
  /** The block held, where it would land and how long it is (the band of its drop – kept from the lift, the view may change meanwhile). */
  // N19: the days counted for the energy on trial – one memory for the whole grid (the drag over the columns, the windows of the tiles' costs).
  const [trialDays] = useState(() => new WeekDays())
  // `rest` – D1117: the minutes the rest of the day goes by with the block (Shift held).
  const [drop, setDrop] = useState<{ blockId: string; at: BlockDrop; durationMin: number; from: string; fromStart: number; copy: boolean; group: boolean; ahead?: boolean; rest?: number } | null>(null)
  // D513: Ctrl held while a block is held – its drop is a copy (the cursor with „+”, the band at its hour).
  const [copying, setCopying] = useState(false)
  const copyingRef = useRef(false)
  // D531: the places of the other blocks of a group being dragged, and the group's keys (their tiles dimmed while it is held).
  const [bands, setBands] = useState<GroupBand[]>([])
  const [flightKeys, setFlightKeys] = useState<ReadonlySet<string>>(() => new Set())
  // TEL6: the phone's touch – a finger held still grabs a block (then drags it to another hour or day, or let go opens its menu), a finger moved scrolls.
  const press = usePressGesture(compact)
  // The block a finger holds (its key; null – none), „Kopiuj” of the grab (the phone's Ctrl, D513: the ref for the handlers, the state for the switch),
  // and what the hold in progress does when „Kopiuj” changes or the view scrolls under the finger.
  const [heldKey, setHeldKey] = useState<string | null>(null)
  const touchCopy = useRef(false)
  const [copySwitch, setCopySwitch] = useState(false)
  const recopy = useRef<((copy: boolean) => void) | null>(null)
  const rerun = useRef<(() => void) | null>(null)
  const clearDrops = () => {
    setDrop(null)
    setBands([])
  }
  const unmute = useRef<(() => void) | null>(null)
  useEffect(
    () => () => {
      unlisten.current?.()
      unmute.current?.()
    },
    []
  )
  const stop = () => {
    unlisten.current?.()
    unlisten.current = null
    lift.current = null
    recopy.current = null
    rerun.current = null
    setFlight(null)
    setFlightKeys(new Set())
    setCopying(false)
    setHeldKey(null)
  }
  /**
   * The click that follows a drag is no click on the block (it would open the day) – whenever the button is let go: the mute
   * lasts to the next click (the window hears it after the block) or the next press, not for one turn of the loop (Esc comes first).
   */
  const muteClick = () => {
    unmute.current?.()
    muted.current = true
    const off = () => {
      muted.current = false
      window.removeEventListener('click', off)
      window.removeEventListener('pointerdown', off, true)
      unmute.current = null
    }
    window.addEventListener('click', off)
    window.addEventListener('pointerdown', off, true)
    unmute.current = off
  }
  /** The block put down on `at`: the move, and the line with „Cofnij” it leaves (a refusal has said why by its toast); `copy` – Ctrl held (D513). */
  const land = async (h: Lift, at: BlockDrop, copy = false) => {
    busy.current = true
    try {
      if (copy) {
        // D513: a copy at that hour, the block stays; its „Cofnij” is the toast's.
        const status = await copyDayBlock({ blockId: h.id, name: h.name, from: h.date, to: latest.current.days[at.index]!.date, startMin: at.startMin })
        if (status === 'refused') toast(PAST_DROP_TEXT, 'info')
        return
      }
      const onto = at.onto ? { target: at.onto.target, max: latest.current.max } : undefined
      const m = { blockId: h.id, name: h.name, names: namesOf(h.date), from: h.date, to: latest.current.days[at.index]!.date, startMin: at.startMin, shownMin: h.startMin, ...(onto ? { onto } : {}), ...(h.ahead ? { ahead: true as const } : {}) }
      const res = await moveWeekBlock(m)
      // D706: a begun block gone by, written – its run off the day, the line of the columns with one „Cofnij” of both; not written at once (a question, a
      // fate not known) or refused while a day has a question waiting – its run stays, said by the move (T3359, T3360).
      // D975: a plain move (nothing pushed, nothing under it) – the message with „Cofnij”, not the line above the columns.
      if (res.said) tellMoved(res.said.push, res.said.text, res.said.also)
      else if (!(await afterMoveWeek(m, res)) && res.push) showWeekLine(res.push)
      // D492: „Równolegle z …” – with „Cofnij” when no line above the columns takes it back.
      if (res.parallel) {
        const u = res.parallel.undo
        if (u) undoEditToast(u.date, u.entry, u.made, res.parallel.text)
        else toast(res.parallel.text, 'info')
      }
      if (res.status === 'refused') toast(PAST_DROP_TEXT, 'info')
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    } finally {
      busy.current = false
      clearDrops()
    }
  }
  /** D720: the block put down onto the block it swaps places with – both days (or the one) in one change, „Zamieniono: A ↔ B · Cofnij”. */
  const landSwap = async (h: Lift, s: WeekSwap) => {
    busy.current = true
    try {
      await dragDaySwap({ view: 'week', a: { date: h.date, id: h.id, to: s.a.date, startMin: s.a.startMin }, b: { date: s.date, id: s.target, to: s.b.date, startMin: s.b.startMin }, text: swappedText(h.name, s.name) })
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    } finally {
      busy.current = false
      clearDrops()
    }
  }
  /** D531: the group put down with its grabbed block on `at` – every selected block by the same difference (`copy` – Ctrl: copied); the line says it. */
  const landGroup = async (h: Lift, members: readonly GroupMember[], at: BlockDrop, copy: boolean) => {
    busy.current = true
    try {
      const to = latest.current.days[at.index]!.date
      const shown = new Set(latest.current.days.map((d) => d.date))
      await dragDayGroup({ view: 'week', keys: members.map((m) => ({ date: m.date, id: m.block.id })), delta: { days: daysBetween(h.date, to), minutes: at.startMin - h.startMin }, copy, inView: (d) => shown.has(d) })
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    } finally {
      busy.current = false
      clearDrops()
    }
  }
  /** D1117: the blocks put down with Shift held – they and the rest of their days by the same minutes; the line of the columns says it, with its „Cofnij”. */
  const landRest = async (keys: readonly DragKey[], minutes: number) => {
    busy.current = true
    try {
      await dropRest('week', keys.map((k) => ({ date: k.date, ids: [k.id] })), minutes)
    } catch (e) {
      toast(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`, 'error', 8000)
    } finally {
      busy.current = false
      clearDrops()
    }
  }
  /** The selected blocks as the columns show them now (D531: the group a drag of one of them takes). */
  const membersOf = (): GroupMember[] =>
    group.sel.selected.flatMap((key) => {
      const { date, id } = parseBlockKey(key)
      const block = latest.current.days.find((d) => d.date === date)?.blocks.find((x) => x.id === id)
      return block ? [{ key, date, block }] : []
    })
  /** The block of column `day` under the pointer whose right part takes the dragged block `id` (D492), and what the drop does there. */
  const ontoAt = (id: string, day: HorizonDay, x: number, y: number, max: number) => {
    const tile = tileAt(x, y, id, day.date)
    return tile && inParallelZone(x, y, tile.rect) ? weekOnto(day.blocks, id, tile.id, max, (b) => blockName(b.named, namesOf(day.date))) : null
  }
  /**
   * D720: the block of column `day` under the pointer (any part of its tile) that the dragged block `h` swaps places with, and where each goes; null – none
   * there (the drag stays a move, D492).
   */
  const swapAt = (h: Lift, day: HorizonDay, x: number, y: number): WeekSwap | null => {
    const tile = tileAt(x, y, h.id, day.date)
    const target = tile ? day.blocks.find((b) => b.id === tile.id) : undefined
    const source = latest.current.days.find((d) => d.date === h.date)?.blocks.find((b) => b.id === h.id)
    const today = latest.current.today
    return target && source ? weekSwap({ date: h.date, block: source }, { date: day.date, block: target }, today, ownLogicalMinuteOf(today, Date.now()), (b) => blockName(b.named, namesOf(day.date))) : null
  }
  const grab = (b: HorizonBlock, date: string, col: number) => (e: PointerEvent<HTMLElement>) => {
    // TEL6: a finger on the phone – the press gesture (held still it grabs, let go then – the menu; moved before – the browser scrolls).
    if (compact && e.pointerType === 'touch') return touchGrab(b, date, col, e)
    liftBlock(b, date, col, { button: e.button, ctrlKey: e.ctrlKey, pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, rect: e.currentTarget.getBoundingClientRect(), ...ownTopOf(e.currentTarget, b, col) })
  }
  /** D1020: a row of a group tile stands in the group's rows, not at its block's hour – where its own tile would stand (the column's top and the block's start on the axis). */
  const ownTopOf = (el: HTMLElement, b: HorizonBlock, col: number): { ownTop: number } | undefined => {
    const c = el.hasAttribute('data-group-row') ? columnRect(col) : null
    return c ? { ownTop: c.top + axisY(b.startMin, latest.current.lo, latest.current.ppm) } : undefined
  }
  /**
   * TEL6: a finger down on a block of the columns. Held still – a block that moves (D417, D706) is lifted where the finger is (the same drag as the mouse's
   * from there on: another hour, another day, the group of the selection); let go without a move – the menu of the right button (any block). A block that
   * does not move only has its menu (its copy, D707, is the computer's Ctrl).
   */
  const touchGrab = (b: HorizonBlock, date: string, col: number, e: PointerEvent<HTMLElement>) => {
    if (busy.current || lift.current) return
    const el = e.currentTarget
    const pointerId = e.pointerId
    const moves = !b.outsidePlan && (b.movable || b.ahead)
    press.start(e, {
      el,
      axes: 'xy',
      onHold: (at) => {
        // A block that does not move (or a drag, a save going on): the hold stays a hold – its release is the menu.
        if (!moves) return false
        touchCopy.current = false
        setCopySwitch(false)
        const lifted = liftBlock(b, date, col, { button: 0, ctrlKey: false, pointerId, clientX: at.x, clientY: at.y, rect: el.getBoundingClientRect(), touch: true, ...ownTopOf(el, b, col) })
        if (lifted) setHeldKey(blockKey(date, b.id))
        return lifted
      },
      onMenu: (at) => {
        if (lift.current?.touch) {
          stop()
          clearDrops()
        }
        group.context(date, b.id, at)
      },
      onScroll: () => rerun.current?.(),
      // The press cancelled (the browser took the touch, the tile gone from the page – its release never comes to the window): the lift with it. Ended by a
      // new finger down (`pressed`) – no mute: the click after it is that finger's (muted, its tap would open nothing).
      onEnd: (how, pressed) => {
        const h = lift.current
        if (how !== 'cancel' || !h?.touch || h.pointer !== pointerId) return
        if (h.moved && !pressed) muteClick()
        stop()
        clearDrops()
      }
    })
  }
  /** A block grabbed at `e` (the mouse's press, or a finger's hold): its drag set up – false when it may not be (no block that moves, a drag or a save going on). */
  const liftBlock = (b: HorizonBlock, date: string, col: number, e: GrabAt): boolean => {
    // D707: with Ctrl any block of the plan – a copy (a block that does not move otherwise only copies).
    const copyOnly = !b.movable && !b.ahead && e.ctrlKey && !b.outsidePlan
    if (e.button !== 0 || !(b.movable || b.ahead || copyOnly) || busy.current || lift.current) return false
    // D531: a block of a selection of two and more – the whole group goes with it.
    const members = group.sel.count >= 2 && group.isMarked(date, b.id) ? membersOf() : null
    // D720: grabbed alone by the right half of its tile – a swap when dropped onto a block that takes it (a group, a block that only copies, a finger – never).
    const grabRight = !e.touch && !members && !copyOnly && grabHalf(e.clientX, e.rect) === 'right'
    const h: Lift = { id: b.id, date, name: blockName(b.named, namesOf(date)), durationMin: b.endMin - b.startMin, startMin: b.startMin, col, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, grabPx: e.clientY - (e.ownTop ?? e.rect.top), moved: false, last: null, plain: null, members, counted: null, placedFor: null, ahead: b.ahead === true && !b.movable, copyOnly, copyAt: null, grabRight, rest: null, ...(e.touch ? { touch: true as const } : {}) }
    // D513: Ctrl of the event – or, for a finger, „Kopiuj” of the grab.
    const ctrlOf = (ev: { ctrlKey: boolean }): boolean => ev.ctrlKey || (h.touch === true && touchCopy.current)
    const key = blockKey(date, b.id)
    // D1117: Shift held over the block's own day – the rest of the day goes with it (with the selection it is in). A begun block gone by goes alone, a finger has no Shift.
    const takesRest = (x: HorizonBlock): boolean => x.movable === true || (x.ahead === true && x.pushable === true)
    const restKeys: DragKey[] = members ? members.map((m) => ({ date: m.date, id: m.block.id })) : [{ date, id: b.id }]
    const restable = !e.touch && !copyOnly && (members ? members.some((m) => takesRest(m.block)) : takesRest(b))
    const restOn = (ev: { ctrlKey: boolean; shiftKey: boolean }): boolean => ev.shiftKey && restable && !ctrlOf(ev) && h.plain != null && !h.plain.denied && latest.current.days[h.plain.index]?.date === date
    let resting = false
    /**
     * D531 (T1765): where the group goes with the grabbed one at `at` – the judgement of the drop on its days, counted once when it was grabbed (until
     * then only the grabbed one): the bands of the others and their tiles dimmed; over a day gone by – nothing goes.
     */
    const placeGroup = (at: BlockDrop | null, copy: boolean) => {
      if (!h.members) {
        // D1117: Shift let go – the rest of the day is drawn no more.
        if (h.placedFor == null) return
        h.placedFor = null
        setBands([])
        setFlightKeys(new Set())
        return
      }
      if (!h.moved) return
      // T1775: judged only when what it depends on changes (the pointer moves a good deal more often than a column or 5 minutes).
      const placedFor = `${at ? `${at.index}|${at.startMin}|${at.denied}` : '-'}|${copy}|${h.counted != null}`
      if (placedFor === h.placedFor) return
      h.placedFor = placedFor
      const L = latest.current
      const to = at ? L.days[at.index]?.date : undefined
      if (!at || !to || at.denied || !h.counted) {
        setBands((was) => (was.length ? [] : was))
        setFlightKeys((was) => (was.size === 1 && was.has(key) ? was : new Set([key])))
        return
      }
      const shownDays = new Set(L.days.map((d) => d.date))
      const delta = { days: daysBetween(h.date, to), minutes: at.startMin - h.startMin }
      const { places } = dragGoing(h.counted, h.members.map((m) => ({ date: m.date, id: m.block.id })), delta, L.today, { inView: (d) => shownDays.has(d), copy })
      const next = groupBands(L.days, h.members, key, places, delta.minutes)
      setBands((was) => (was.length === next.length && was.every((x, k) => x.key === next[k]!.key && x.index === next[k]!.index && x.startMin === next[k]!.startMin) ? was : next))
      const going = new Set([key, ...places.map((p) => blockKey(p.date, p.id))])
      setFlightKeys((was) => (was.size === going.size && [...going].every((k) => was.has(k)) ? was : going))
    }
    /** T1774: the days of the selection counted for the judgement once it is dragged (never for a click) – the drop judges them again in its turn. */
    let counting = false
    const countGroup = () => {
      if (counting) return
      counting = true
      void countDragDays([...new Set(restKeys.map((k) => k.date))]).then(
        (days) => {
          if (lift.current !== h) return
          h.counted = days
          setKeys(copyingRef.current, resting)
        },
        () => undefined
      )
    }
    /**
     * D1117: where the rest of the day goes with the block held `minutes` away – the count of the drop (`restDragPreview`) on the days read once Shift is held: every
     * block it moves a band at its new place and its tile dimmed, as a group's (D531).
     */
    const placeRest = (minutes: number) => {
      const placedFor = `rest|${minutes}|${h.counted != null}`
      if (placedFor === h.placedFor) return
      h.placedFor = placedFor
      h.rest = null
      if (!h.counted) countGroup()
      const L = latest.current
      const next: GroupBand[] = []
      let count = 0
      const by: number[] = []
      let own = h.startMin + minutes
      for (const day of new Set(restKeys.map((k) => k.date))) {
        const model = h.counted?.get(day)
        const p = model ? restDragPreview(model, restKeys.flatMap((k) => (k.date === day ? [k.id] : [])), minutes, L.today, day === L.today ? 'forecast' : 'plan') : null
        if (!p) continue
        count += p.count
        by.push(...p.by)
        const index = L.days.findIndex((d) => d.date === day)
        for (const [id, span] of p.moved) {
          if (day === date && id === b.id) own = span.startMin
          else if (index >= 0) next.push({ key: blockKey(day, id), index, startMin: span.startMin, durationMin: span.endMin - span.startMin })
        }
      }
      if (count) h.rest = { startMin: own, text: restHintText(by, count) }
      setBands(next)
      setFlightKeys(new Set([key, ...next.map((x) => x.key)]))
    }
    /** The bands of what goes with the grabbed block: the rest of the day (`rest`), else the group's. */
    const place = (at: BlockDrop | null, copy: boolean, rest: boolean) => (rest && at ? placeRest(at.startMin - h.startMin) : placeGroup(at, copy))
    /**
     * The place the band shows: at its hour with Ctrl held (D513 – a copy), with Shift (D1117 – never beside another block), else where the drop puts it (a
     * block that only copies – nowhere).
     */
    const shown = (copy: boolean, rest: boolean): BlockDrop | null => (copy ? h.copyAt : rest && h.plain ? { ...h.plain, ...(h.rest ? { startMin: h.rest.startMin, rest: h.rest.text } : {}) } : h.last)
    /** The state of the band for `band`, held with Ctrl (`copy`) or Shift (`rest`). */
    const dropOf = (band: BlockDrop, copy: boolean, rest: boolean) => ({ blockId: h.id, at: band, durationMin: band.swap?.durationMin ?? h.durationMin, from: h.date, fromStart: h.startMin, copy, group: h.members != null, ahead: h.ahead, ...(rest && h.plain ? { rest: h.plain.startMin - h.startMin } : {}) })
    lift.current = h
    // The last move (TEL6: counted again when the view scrolls under a held finger – the columns' rectangles read anew).
    let lastMove: MoveAt | null = null
    const move = (ev: MoveAt) => {
      if (ev.pointerId !== h.pointer) return
      // TEL6: a finger's grab moves only once it dragged past the slop (still, the release is the menu).
      if (h.touch && press.phase() !== 'dragging') return
      lastMove = { pointerId: ev.pointerId, buttons: ev.buttons, clientX: ev.clientX, clientY: ev.clientY, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey }
      // No button held: the release was never heard (outside the window) – no drag without a button.
      if (ev.buttons === 0) {
        stop()
        clearDrops()
        return
      }
      if (!h.moved) {
        if (!dragStarted(ev.clientX - h.x0, ev.clientY - h.y0, 'xy')) return
        h.moved = true
        rects.current = null
        setFlight(h.id)
        if (h.members) {
          setFlightKeys(new Set([key]))
          countGroup()
        }
      }
      const L = latest.current
      const boxes = (rects.current ??= readRects())
      const body = bodyRef.current?.getBoundingClientRect()
      const i = columnAt(ev.clientX, boxes, h.col)
      if (!body || !boxes[i] || !L.days[i]) return
      const startMin = dropStart({ pointerY: ev.clientY, colTop: body.top + boxes[i]!.off, grabPx: h.grabPx, ppm: L.ppm, lo: L.lo, hi: L.hi, durationMin: h.durationMin })
      const on = dropOn(i, startMin, h.date, L.days[i].date, L.today)
      // D706: a block gone by – before now of today the drop is refused (it goes back, as before).
      const beforeNow = L.days[i].date === L.today && !aheadDropOk(startMin, ownLogicalMinuteOf(L.today, Date.now()))
      // A block that only copies (D707) moves nowhere without Ctrl.
      // D707: a copy goes to any day from today on, also from a day gone by; one of a block that is no move (gone by of today, only copying) – not before
      // now (review r2: one rule with the copy of „Dziś”).
      const lateCopy = (h.ahead || h.copyOnly) && beforeNow && L.days[i].date >= L.today
      h.copyAt = { index: i, startMin, denied: L.days[i].date < L.today || lateCopy, ...(lateCopy ? { why: BEFORE_NOW_TEXT } : {}) }
      // A block that only copies held without Ctrl: „tylko kopia (Ctrl)” where its copy may go, else why its copy may not (review r4).
      const plain: BlockDrop = h.copyOnly ? { ...on, denied: true, ...(h.copyAt.denied ? (h.copyAt.why ? { why: h.copyAt.why } : {}) : { why: COPY_ONLY_TEXT }) } : h.ahead && !on.denied && beforeNow ? { ...on, denied: true, why: BEFORE_NOW_TEXT } : on
      // D720: grabbed by the right half – over any part of a block it swaps places with, the swap (the band where the dragged one goes, in this column). Counted
      // with Ctrl held too (T3464): the band shows the copy then (`shown`), Ctrl let go without a move – the swap again.
      const swap = h.grabRight ? swapAt(h, L.days[i], ev.clientX, ev.clientY) : null
      // D492: over the right part of another block of the column – a drop onto it (beside it, or after its full group); a group never (D531), a block gone by never
      // (D706), one grabbed by the right half never (T3460 – there a block that takes no swap is a move to the hour).
      const onto = h.grabRight || plain.denied || h.members || h.ahead ? null : ontoAt(h.id, L.days[i], ev.clientX, ev.clientY, L.max)
      const next: BlockDrop = swap ? { index: i, startMin: swap.a.startMin, denied: false, swap } : onto ? { ...plain, startMin: onto.startMin, onto } : plain
      h.last = next
      h.plain = plain
      const ctrl = ctrlOf(ev)
      setCopying(ctrl)
      copyingRef.current = ctrl
      // A group held with Ctrl – the places of its copies (review r2: a block that only copies has no place to move to).
      resting = restOn(ev)
      place(ctrl ? h.copyAt : plain, ctrl, resting)
      const band = shown(ctrl, resting)
      if (!band) return
      setDrop((was) => (was && sameDrop(was.at, band) && was.copy === ctrl && (was.rest != null) === resting ? was : dropOf(band, ctrl, resting)))
    }
    /** D513, D1117: Ctrl or Shift pressed or let go while held (TEL6: „Kopiuj” switched) – the band and the cursor say what the drop will do. */
    const setKeys = (copy: boolean, rest: boolean) => {
      setCopying(copy)
      copyingRef.current = copy
      resting = rest
      // A copy takes no anchored block (T1756): the places of the group change with Ctrl.
      place(copy ? h.copyAt : h.plain, copy, rest)
      const band = shown(copy, rest)
      if (band) setDrop((was) => (was && sameDrop(was.at, band) && was.copy === copy && (was.rest != null) === rest ? was : dropOf(band, copy, rest)))
    }
    recopy.current = (copy) => {
      if (h.moved) setKeys(copy, false)
    }
    rerun.current = () => {
      if (!lastMove) return
      rects.current = null
      move(lastMove)
    }
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== h.pointer) return
      // D513: Ctrl held when it is let go – a copy at the hour under the pointer (never beside another block).
      const copy = ctrlOf(ev)
      // D1117: Shift held then – the rest of the day too.
      const rest = restOn(ev)
      const at = shown(copy, rest)
      stop()
      if (!h.moved) return
      muteClick()
      if (rest) {
        const minutes = h.plain!.startMin - h.startMin
        if (minutes === 0) clearDrops()
        else void landRest(restKeys, minutes)
        return
      }
      // A day gone by, the place it already has, or a block of its own group: nothing is written.
      if (!at || at.denied || at.onto?.same || (!at.onto && !at.swap && dropStays(h.date, latest.current.days[at.index]?.date ?? h.date, h.startMin, at.startMin))) {
        clearDrops()
        return
      }
      if (at.swap && !copy) void landSwap(h, at.swap)
      else if (h.members) void landGroup(h, h.members, at, copy)
      else void land(h, at, copy)
    }
    const cancel = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== h.pointer) return
      if (h.moved) muteClick()
      stop()
      clearDrops()
    }
    // Esc of a drag in progress is the drag's alone (heard first, in the capture phase): it must not close a layer under it too.
    const escape = (ev: KeyboardEvent) => {
      // D513: Ctrl pressed or let go while held – the band and the cursor say what the drop will do.
      if ((ev.key === 'Control' || ev.key === 'Shift') && h.moved) {
        setKeys(ev.ctrlKey, restOn(ev))
        return
      }
      // Esc only when pressed: letting it go (keyup, heard for Ctrl) changes nothing. A group's (T1771, as T1764 on the axis): also before the
      // 4 px – it never clears the selection, the click after it is muted.
      if (ev.type !== 'keydown' || ev.key !== 'Escape' || (!h.moved && !h.members)) return
      ev.preventDefault()
      ev.stopPropagation()
      muteClick()
      stop()
      clearDrops()
    }
    // Any scroll while held (the page, the columns sideways – TEL6: also one no finger of the drag made): the columns' rectangles are read anew at the next move.
    const scrolled = () => {
      rects.current = null
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('keyup', escape, true)
    window.addEventListener('scroll', scrolled, true)
    unlisten.current = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('keyup', escape, true)
      window.removeEventListener('scroll', scrolled, true)
    }
    return true
  }
  /** TEL6: „Kopiuj” of a finger's grab switched – the drop copies (or moves again); the band says it at once. */
  const switchCopy = (on: boolean) => {
    touchCopy.current = on
    setCopySwitch(on)
    recopy.current?.(on)
  }
  const refusing = drop?.at.denied === true && flight != null
  return (
    <div
      ref={press.area}
      className={cx('flex select-none flex-col', flight != null && (refusing ? '[&_*]:cursor-not-allowed!' : copying ? '[&_*]:cursor-copy!' : '[&_*]:cursor-grabbing!'))}
      data-testid="week-grid"
      // D707: the day under the pointer (a column or its heading) – where Ctrl+V pastes.
      onPointerMove={(e) => {
        const el = e.target instanceof Element ? e.target.closest('[data-week-col], [data-paste-day]') : null
        const at = el?.getAttribute('data-week-col') ?? el?.getAttribute('data-paste-day')
        if (at) pointedDay.current = at
      }}
      data-mode={mode}
      data-dragging={flight != null ? 'true' : undefined}
      data-copying={flight != null && copying ? 'true' : undefined}
    >
      {group.summary && !group.picking && (
        <div className="pb-1 text-[12px] text-muted" data-testid="week-selection">
          {group.summary}
        </div>
      )}
      {/* The headings stay in view while the axis scrolls. */}
      {/* The strip of all-day events (D405) stays with them, in the same columns. */}
      {/* P42: over everything the columns draw (the frame z-30, the line „teraz” z-25, the cost of a tile…) – it stays on top while the axis scrolls under it. */}
      <div className="sticky top-0 z-40 border-b border-line bg-bg pb-1" ref={headRef} data-testid="week-head">
        <div className="grid gap-x-1" style={cols}>
          <span className="phone:sticky phone:left-0 phone:z-[5] phone:bg-bg" />
          {days.map((d) => (
            <ColumnHeading key={d.date} day={d} brightness={brightness} short={compact && mode === '3days'} press={press} onContext={(at) => dayMenu.open([d.date], at)} />
          ))}
        </div>
        {/* D1047: „Zaparkowane: N” of each day – unfolded, a name dragged onto a column goes to that day's axis (the computer). */}
        {!compact && <WeekParkedRow days={days} cols={cols} today={today} namesOf={namesOf} />}
        <div className="mt-1">
          <AllDayBar dates={dates} page="week" today={today} axisPx={AXIS_PX} gapClass="gap-x-1" openId={openCard} onOpened={onCardOpened} />
        </div>
      </div>
      <div className="relative grid gap-x-1" style={cols} ref={bodyRef} data-testid="week-body">
        <div className="relative phone:sticky phone:left-0 phone:z-[35] phone:bg-bg" style={{ height }} aria-hidden="true">
          {marks.map((h) => (
            <span key={h} className="num absolute right-1.5 -translate-y-1/2 text-[11px] text-muted" style={{ top: Math.max(axisY(h, lo, ppm), 7) }} data-testid={`week-hour-${h}`}>
              {logicalClock(h)}
            </span>
          ))}
        </div>
        {days.map((d, i) => (
          <DayColumn
            key={d.date}
            day={d}
            index={i}
            lo={lo}
            hi={hi}
            ppm={ppm}
            height={height}
            marks={marks}
            names={namesOf(d.date)}
            brightness={brightness}
            columnUnder={columnUnder}
            onHold={(range, x) => {
              // Only a change of the columns or the hours is drawn again – the pointer moves on a good deal more often.
              if (!range) rects.current = null
              const next = range ? { from: i, to: columnUnder(x, i), range } : null
              setHeld((was) => (sameDrag(was, next) ? was : next))
            }}
            onPick={pickOn}
            held={held && spanHeld.includes(i) ? held.range : null}
            waiting={pick?.dates.includes(d.date) ? pick : null}
            grab={(b) => ({ down: grab(b, d.date, i), consumed: () => muted.current, dragging: (flight === b.id || flightKeys.has(blockKey(d.date, b.id))) && !copying, held: heldKey === blockKey(d.date, b.id) && flight == null })}
            drop={drop && drop.at.index === i ? { ...drop.at, durationMin: drop.durationMin } : null}
            // N19: only while the block is held (the drop lives on until the write is done – the day then has the change already) and only a drop that writes something.
            trial={flight != null && drop && drop.at.index === i && !drop.group && !drop.at.denied && !drop.at.onto && !drop.at.swap && !dropStays(drop.from, d.date, drop.fromStart, drop.at.startMin) ? { id: drop.blockId, from: drop.from, to: d.date, startMin: drop.at.startMin, copy: drop.copy, ...(drop.ahead ? { ahead: true } : {}), ...(drop.rest != null ? { rest: drop.rest } : {}) } : null}
            trialDays={rd.general.modules.energy ? trialDays : null}
            bands={bands.filter((x) => x.index === i)}
            tight={mode === 'week'}
            group={group}
            rename={rename}
            openWait={openWait}
            reserveAction={reserveAction}
            counted={allDays?.find((x) => x.date === d.date)?.blocks}
            lifted={() => lift.current != null || flight != null}
            mode={mode}
            behind={behind}
            onSheet={(id) => setSheet({ date: d.date, id })}
          />
        ))}
        {pick && (
          <NewBlockPopover
            key={pick.seq}
            dates={pick.dates}
            startMin={pick.startMin}
            durationMin={pick.durationMin}
            dragged={pick.dragged}
            ranged={pick.ranged}
            today={today}
            namesOf={namesOf}
            place={pick.place}
            onClose={() => setPick(null)}
            onDates={(dates) => setPick((p) => p && { ...p, dates })}
            onMore={(block) => {
              // The full editing of the day, the block not saved yet: the draft of „Dziś” (A6-17, D461) – saved at its first field or when you leave it.
              moreDraft(pick.dates[0]!, block, pick.ranged)
              setPick(null)
              openDay(pick.dates[0]!)
            }}
          />
        )}
      </div>
      {group.overlay}
      {compact && sheet && <WeekGroupSheet days={days} ppm={ppm} open={sheet} namesOf={namesOf} today={today} group={group} behind={behind} onClose={() => setSheet(null)} />}
      {/* TEL6: „Kopiuj” while a finger holds a block (the phone's Ctrl, D513). */}
      {heldKey != null && <CopyToggle on={copySwitch} onChange={switchCopy} />}
      {dayMenu.node}
    </div>
  )
}

/** D1009: a line of a heading as it is drawn; one whose text is shortened („granica: —”) has its whole sentence for a screen reader beside it. */
function lineText(l: ColumnLine): ReactNode {
  if (!l.label) return whole(l.text)
  return (
    <>
      <span aria-hidden="true">{whole(l.text)}</span>
      <span className="sr-only">{l.label}</span>
    </>
  )
}

function ColumnHeading({ day, brightness, short = false, press, onContext }: { day: HorizonDay; brightness: number; short?: boolean; press: PressGesture; onContext: (at: { x: number; y: number }) => void }) {
  const today = day.when === 'today'
  const theme = useTheme()
  // The weekday of the date, not the place of the column: „3 dni” does not start on a Monday.
  const index = weekday(day.date) - 1
  const type = day.dayType != null && day.dayType in DAY_TYPE_COLORS ? (day.dayType as DayTypeId) : null
  const boundary = boundaryLine(day)
  // D1009: the computer's longer „regeneracja 300 min ✓ (minimum 90)”; the phone's narrow columns keep the shorter words.
  const phone = useCompact()
  const regen = regenLine(day, phone)
  // D901 (T4963): the phone's „Gęsta” – the heading's lines closer (the day, its type, the boundary and the regeneration were five to six lines of a 96 px column).
  const dense = useDense()
  // D1118: the menu of the day – the right button and the menu key; on the phone the finger held still (iOS has no long press of its own).
  const menu = {
    ...menuBind(onContext),
    onPointerDown: (e: PointerEvent<HTMLElement>) => void press.start(e, { el: e.currentTarget, axes: 'xy', onHold: () => false, onMenu: onContext })
  }
  if (short) {
    // D980 (the phone's „3 dni”): two lines in a legible 12 px – the date with its type (the badge drops to the second line when it does not fit), then the one line of state; the rest (the regeneration, the
    // minimum of a day to come, „wolne” of a day of the type „Wolne” – the badge says it) is in the day, one tap away (the tap opens it) – and in the button's hint.
    const state = dayStateLine(day)
    const more = regen ? ` · ${regen.title}` : ''
    return (
      <button
        type="button"
        onClick={() => openDay(day.date)}
        {...menu}
        title={`${WEEKDAY_FULL[index]} – otwórz plan dnia${more}`}
        data-testid={`week-day-${day.date}`}
        data-paste-day={day.date}
        data-when={day.when}
        aria-current={today ? 'date' : undefined}
        className={cx('flex min-w-0 flex-col items-stretch gap-0.5 rounded-lg border px-1.5 py-1 text-left text-[12px] leading-tight [overflow-wrap:anywhere]', HEADING_CLASS)}
      >
        <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5" data-testid={`week-line1-${day.date}`}>
          {/* The date is never broken inside („sb” / „05.12”): what does not fit – „dziś”, the type – goes to the next line whole. */}
          <span className={cx('num whitespace-nowrap font-medium', today && TODAY_PILL)} data-today-pill={today ? '' : undefined}>{dayHeading(day.date, index)}</span>
          {today && <span className="whitespace-nowrap text-lamp">dziś</span>}
          {type && (
            <span className="rounded-md border px-1 text-fg" style={dayTypeSwatch(type, theme, brightness)} data-testid={`week-type-${day.date}`}>
              {DAY_TYPE_NAMES[type]}
            </span>
          )}
        </span>
        {state && (
          <span className={TONE_CLASS[state.tone]} title={state.title} data-testid={`week-boundary-${day.date}`}>
            {lineText(state)}
          </span>
        )}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={() => openDay(day.date)}
      {...menu}
      title={`${WEEKDAY_FULL[index]} – otwórz plan dnia (prawy przycisk – menu dnia: typ, pobudka, szablon, kopia)`}
      data-testid={`week-day-${day.date}`}
      data-paste-day={day.date}
      data-when={day.when}
      aria-current={today ? 'date' : undefined}
      className={cx('flex min-w-0 flex-col items-stretch rounded-lg border px-1.5 text-left text-[11.5px] [overflow-wrap:anywhere]', dense ? 'gap-0.5 py-1 leading-tight' : 'gap-1 py-1.5 leading-snug', HEADING_CLASS)}
    >
      {/* The box only sets the figures (`tabular-nums`): `.num` is nowrap and a box that holds „dziś” would not wrap it (1.49.0: the heading of the „Zwykła” is taller). */}
      <span className="tabular-nums text-[12.5px] font-medium">
        <span className={cx(today && TODAY_PILL)} data-today-pill={today ? '' : undefined}>
          {dayHeading(day.date, index)}
        </span>
        {today && <span className="ml-1 text-[11px] font-normal text-lamp">dziś</span>}
      </span>
      {type && (
        <span className="rounded-md border px-1 text-fg" style={dayTypeSwatch(type, theme, brightness)} data-testid={`week-type-${day.date}`}>
          {DAY_TYPE_NAMES[type]}
        </span>
      )}
      {boundary && (
        <span className={TONE_CLASS[boundary.tone]} title={boundary.title} data-testid={`week-boundary-${day.date}`}>
          {lineText(boundary)}
        </span>
      )}
      {regen && (
        <span className={TONE_CLASS[regen.tone]} title={regen.title} data-testid={`week-regen-${day.date}`}>
          {whole(regen.text)}
        </span>
      )}
    </button>
  )
}

/**
 * A column of a day (D366, D371): a click on an empty place of it asks for a new block there, on the 5-min grid and an hour
 * long; a drag over it for a block as long as the range, in as many days as the pointer crossed (`columnUnder`). `held` –
 * the band of a drag in progress that takes this day, `waiting` – the block whose small window is open (kept drawn). `drop` –
 * where the block being dragged would land in this day (D417), `grab` – what lets a block of it be dragged.
 */
function DayColumn({
  day,
  index,
  lo,
  hi,
  ppm,
  height,
  marks,
  names,
  brightness,
  columnUnder,
  onHold,
  onPick,
  held,
  waiting,
  grab,
  drop,
  trial,
  trialDays,
  bands,
  tight,
  group,
  rename,
  openWait,
  reserveAction,
  lifted,
  counted,
  mode,
  behind,
  onSheet
}: {
  day: HorizonDay
  index: number
  lo: number
  hi: number
  ppm: number
  height: number
  marks: number[]
  names: Names
  brightness: number
  columnUnder: (x: number, fallback: number) => number
  onHold: (range: GridRange | null, x: number) => void
  onPick: (first: number, last: number, range: GridRange, dragged?: boolean) => void
  held: GridRange | null
  waiting: NewPick | null
  grab: (b: HorizonBlock) => BlockGrab
  drop: (BlockDrop & { durationMin: number }) | null
  /** N19: the block held over this column as the energy on trial sees it – the caption stands under its band (none: a group, a day gone by, a drop onto a block, one that writes nothing). */
  trial: WeekTrialDrop | null
  /** N19: the grid's days counted for the energy on trial (the caption of a drop, the window of a tile's cost); null – the energy module is off: nothing is said of it. */
  trialDays: WeekDays | null
  /** D531: where the other selected blocks of a group being dragged would land in this day. */
  bands: readonly GroupBand[]
  /** The cost on a tile without spaces („3·1·1·0” – the week, D501, D524). */
  tight: boolean
  /** The selection of many blocks (D527): the ring, Ctrl / Shift on a block, the menu. */
  group: WeekGroup
  /** N9: the name of a block in place (the keys of its blocks are `blockKey(date, id)`). */
  rename: TimelineRename
  /** N9: the grid's one wait for a second click on a name. */
  openWait: OpenWait
  reserveAction?: (id: string, cause: ReserveCause, date: string) => ReactNode
  /** The day's blocks before the filter of the calendars (`allDays`): a block of an unchecked calendar is still a cause – no visible tile has its ring then. Left out – `day.blocks`. */
  counted?: readonly HorizonBlock[]
  /** Whether any block of the grid is held (a drag, a copy with Ctrl): no tile opens its hint then. */
  lifted?: () => boolean
  /** The view: „3 dni” draws a group of the phone's parallel blocks as rows or a strip, „Tydzień” as the front block's tile with „+N” (D1020, D1021). */
  mode: 'week' | '3days'
  /** D1025: today's blocks running behind a group (the widget view's), for „Na pierwszy plan”. */
  behind: ReadonlySet<string>
  /** D1020: a strip or a badge asks for the sheet of a group (the id of a block of it). */
  onSheet: (id: string) => void
}) {
  const lanes = useMemo(() => laneLayout(day.blocks), [day.blocks])
  // TEL6: on the phone a block begun outside the plan is pressed too – a finger's hold opens its menu (it never moves).
  const compact = useCompact()
  // D1020 (the phone): the groups of overlapping blocks – drawn as one tile of rows, a strip or a badge (`weekGroups.ts`); the computer has none (lanes).
  const parallel = useMemo(() => columnGroups(day.blocks, ppm, compact), [day.blocks, ppm, compact])
  const byBlock = useMemo(() => new Map(day.blocks.map((b) => [b.id, b])), [day.blocks])
  // D1023, D1025: what each row says – today by the timer („w tle” of a block behind, „z przodu” of the one in front), another day by the plan.
  const states = useMemo(() => new Map(parallel.groups.map((g) => [g.front, rowStates(g, byBlock, day.when === 'today' ? behind : null)])), [parallel, byBlock, behind, day.when])
  // D410: the attachments of each block (its own, the template's, the series') – 📎N on its tile.
  const attachments = useData((s) => s.attachments)
  const templates = useData((s) => s.templates)
  const today = useData((s) => s.view?.today ?? '')
  const place = useMemo<BlockPlace>(() => dayPlace(day.date, day.templateId, templates, day.dayType), [day.date, day.templateId, templates, day.dayType])
  const attachCount = (b: HorizonBlock): number => (b.outsidePlan ? 0 : attachmentsOfBlock(attachments, { id: b.id, origin: b.named.origin ?? 'user', sourceId: b.named.sourceId ?? null }, place).length)
  // D656 (T3082): the mark „zmieniony” of the column's tiles – once for the day's blocks, the templates of the day in one index; the settings of the day are
  // those its names are read with (`names.settings`).
  const changed = useMemo(() => {
    const out = new Map<string, string>()
    if (!day.blocks.some((b) => b.cost?.edit)) return out
    const o = { templates, routines: names.routines, categories: names.settings.categories, rd: names.rd, index: templateIndexOn(templates, day.date), today }
    for (const b of day.blocks) {
      if (b.outsidePlan) continue
      const d = sourceDiff(horizonSource(b), b.cost, day.date, o)
      if (d) out.set(b.id, sourceDiffText(d, featureOn(names.rd, 'routines')))
    }
    return out
  }, [day.blocks, day.date, templates, names.routines, names.settings, names.rd, today])
  // D1114: the past of the day corrected here as in „Dziś”: the edges of its blocks gone by, its gaps, the same card and line. `counted` – an overlap with a
  // block of an unchecked calendar is one too.
  const pastTiles = (counted ?? day.blocks).map((b): PastTile => ({ id: b.id, title: blockName(b.named, names), startMin: b.startMin, endMin: b.endMin, background: b.background, past: b.past }))
  const past = usePastEdit({ view: 'week', day: day.date, tiles: pastTiles, gaps: day.gaps ?? NO_GAPS, names, off: group.picking })
  const edges = useWeekEdges({ blocks: day.blocks, ppm, off: compact || group.picking, onHours: past.acts.hours })
  const grid = useGridCreate({
    lo,
    hi,
    ppm,
    axis: 'xy',
    flatMin: DEFAULT_NEW_BLOCK_MIN,
    onClick: (min, _rect, column) => {
      const gap = past.axis.gaps.find((g) => min >= g.startMin && min < g.endMin)
      if (gap) return past.axis.onGap(gap, column.querySelector(`[data-gap="${gap.startMin}"]`))
      const startMin = Math.min(Math.max(snapMinute(min), lo), hi)
      onPick(index, index, { startMin, endMin: startMin + DEFAULT_NEW_BLOCK_MIN }, false)
    },
    onHold,
    onRange: (r, _rect, x) => onPick(index, columnUnder(x, index), r)
  })
  const shown = held ?? (waiting ? { startMin: waiting.startMin, endMin: waiting.startMin + waiting.durationMin } : null)
  // Not at every move of a drag: once a day's energy (T1293).
  const stripped = useMemo(() => hasEnergy(day.energy), [day.energy])
  // N20: the block at whose time a pool first goes below the reserve – once a day's curve and blocks, not in the loop of the tiles; a block that is not on the curve (missed, parked, cancelled) is never one.
  // D641: a missed block today's curve assumes ran by the plan is on it (its runs `supposed`).
  const causes = useMemo(() => {
    const onCurve = new Set((day.energy?.runs ?? []).filter((r) => r.supposed).map((r) => r.id))
    return reserveCauses(day.energy, (counted ?? day.blocks).filter((b) => (b.state !== 'missed' || onCurve.has(b.id)) && b.state !== 'parked' && b.state !== 'cancelled'))
  }, [day.energy, day.blocks, counted])
  return (
    <div
      className={cx('relative overflow-hidden rounded-[5px] border-x border-transparent', day.when === 'today' ? 'bg-accent-soft' : 'bg-panel')}
      style={{ height }}
      {...grid.bind}
      data-testid={`week-col-${day.date}`}
      // UX19 (P27): what a sprawa dragged from the panel „Sprawy” reads to find the day and the hour under the pointer (`weekCaseDrop`).
      data-week-col={day.date}
      data-lo={lo}
      data-hi={hi}
      data-ppm={ppm}
      aria-label={columnLabel(weekday(day.date) - 1, day.blocks.length)}
    >
      {/* D1030: the column's frame – a layer over it (no border of its own on top and bottom: the hours of the tiles stay where the grid puts them); today's in the accent. P13: inside the column – its `overflow-hidden` cuts what is outside its padding box (with `-inset-x-px` the sides were cut off). */}
      <span aria-hidden="true" className={cx('pointer-events-none absolute inset-0 z-30 rounded-[4px] border', day.when === 'today' ? 'border-accent' : 'border-line')} data-column-edge="" />
      {day.when === 'today' && <NowLine date={day.date} lo={lo} hi={hi} ppm={ppm} />}
      {marks.map((h) => (
        <div key={h} className="pointer-events-none absolute right-0 left-0 border-t border-line/60" style={{ top: axisY(h, lo, ppm) }} />
      ))}
      {/* D500: the energy as a strip at the left edge; the blocks stand right of it (nothing under them). */}
      <EnergyStrip date={day.date} track={day.energy} lo={lo} ppm={ppm} height={height} />
      <div className="absolute inset-y-0 right-0" style={{ left: stripped ? STRIP_WIDTH + 1 : 0 }} data-testid={`week-blocks-${day.date}`}>
        {/* D1020 (the phone, „3 dni”): the head of a group tile whose rows fit stands under its rows. */}
        {parallel.groups.filter((g) => groupDraw(g, mode) === 'rows').map((g) => (
          <GroupHead key={`head-${g.front}`} group={g} date={day.date} lo={lo} ppm={ppm} onOpen={() => onSheet(g.front)} />
        ))}
        {/* D1114: the gaps under the tiles – a group of the phone drawn taller than its hours covers them. */}
        {past.axis.gaps.map((g) => (
          <WeekGap key={`gap-${g.startMin}`} gap={g} date={day.date} lo={lo} ppm={ppm} onAsk={(at) => past.axis.onGap(g, at)} />
        ))}
        {lanes.map(({ item, lane, lanes: n }) => {
          const box = (l: number, c: number, extra: BlockLook = {}) => (
            <BlockBox key={item.id} block={edges.shown(item)} edges={edges.of(item)} raised={edges.held?.id === item.id} swaps={!(group.sel.count >= 2 && group.isMarked(day.date, item.id))} swapTarget={drop?.swap?.target === item.id} reserve={causes.get(item.id)} reserveAction={reserveAction} lifted={lifted} lo={lo} ppm={ppm} lane={l} lanes={c} names={names} brightness={brightness} date={day.date} attach={attachCount(item)} grab={item.outsidePlan && !compact ? undefined : grab(item)} tight={tight} marked={group.isMarked(day.date, item.id)} picking={group.picking} onPick={(e) => group.mark(day.date, item.id, e)} onContext={(at) => group.context(day.date, item.id, at)} rename={renameOf(rename, day.date, item.id)} openWait={openWait} trial={trialDays ? weekCostTrial(trialDays, day.date, item.id) : undefined} changed={changed.get(item.id)} source={item.outsidePlan ? undefined : () => tileSource(horizonSource(item), day.date, today, { templates, routines: names.routines, rd: names.rd })} onCosts={(costs, ask) => saveTileCosts({ date: day.date, blockId: item.id, names, ofSeries: item.named.origin === 'series' }, costs, { ask })} onNoEnergy={(on, ask) => saveTileNoEnergy({ date: day.date, blockId: item.id, names, ofSeries: item.named.origin === 'series' }, on, { ask })} onRegenAfter={(mode, ask) => saveTileRegenAfter({ date: day.date, blockId: item.id, names, ofSeries: item.named.origin === 'series' }, mode, { ask })} {...extra} />
          )
          const g = parallel.byId.get(item.id)
          if (!g) return box(lane, n)
          const draw = groupDraw(g, mode)
          // D1020: a row of the group tile – a tile of its own, one under another (a tap, a hold and a drag are the tile's, D1022).
          if (draw === 'rows') {
            const i = g.ids.indexOf(item.id)
            // D1025: a row with „↑ przód” keeps its right column free for it.
            const room = day.when === 'today' && runsBehind(item, behind)
            return box(0, 1, { place: { top: rowTop(g, i, lo, ppm), height: GROUP_ROW_PX, left: `${GROUP_SIDE_PX}px`, width: `calc(100% - ${2 * GROUP_SIDE_PX}px)` }, row: { state: states.get(g.front)?.get(item.id) ?? null, ...(room ? { reserve: ROW_FRONT_ROOM } : {}), bar: <RowBar member={item} group={g} /> } })
          }
          // Only the front block is drawn beside the others' strip or badge; the others are in the sheet.
          if (item.id !== g.front) return null
          return box(0, 1, draw === 'strip' ? { place: { width: `calc(100% - ${STRIP_ROOM_PX + 2}px)` } } : {})
        })}
        {parallel.groups.map((g) => {
          const draw = groupDraw(g, mode)
          const front = byBlock.get(g.front)
          if (draw === 'strip') return <GroupStrip key={`strip-${g.front}`} group={g} date={day.date} others={g.ids.slice(1).flatMap((id) => byBlock.get(id) ?? [])} names={names} lo={lo} ppm={ppm} height={height} onOpen={() => onSheet(g.front)} />
          if (draw === 'badge' && front) return <GroupBadge key={`badge-${g.front}`} group={g} date={day.date} front={front} lo={lo} ppm={ppm} onOpen={() => onSheet(g.front)} />
          // D1025: „Na pierwszy plan” of a row whose block runs behind – today's column only.
          return day.when === 'today' ? g.ids.map((id, i) => (byBlock.get(id) && runsBehind(byBlock.get(id)!, behind) ? <RowFront key={`front-${id}`} group={g} index={i} id={id} date={day.date} lo={lo} ppm={ppm} /> : null)) : null
        })}
        {/* The place a new or a dragged block would take – where the blocks stand, right of the strip (T1288). */}
        {shown && <RangeBand range={shown} lo={lo} ppm={ppm} testId={held ? 'week-range' : 'week-range-waiting'} />}
        {drop && <DropBand range={{ startMin: drop.startMin, endMin: drop.startMin + drop.durationMin }} lo={lo} ppm={ppm} denied={drop.denied} why={drop.why} note={drop.onto?.text ?? drop.swap?.text} />}
        {/* D1117: Shift held – over the band, not in it: a block of half an hour has no room for the words. */}
        {drop?.rest && (
          <div className="pointer-events-none absolute right-0 left-0 z-30 -translate-y-full rounded-sm border border-line bg-bg/90 px-1 text-[10.5px] leading-[13px] text-fg tabular-nums" style={{ top: Math.max(REST_HINT_ROOM_PX, (drop.startMin - lo) * ppm) }} data-testid="rest-hint">
            {drop.rest}
          </div>
        )}
        {drop && trialDays && <WeekTrial want={trial} days={trialDays} top={(drop.startMin + drop.durationMin - lo) * ppm + 2} />}
        {bands.map((x) => (
          <DropBand key={x.key} range={{ startMin: x.startMin, endMin: x.startMin + x.durationMin }} lo={lo} ppm={ppm} denied={false} testId="week-group-drop" of={x.key} />
        ))}
        {edges.held && <WeekEdgeHint held={edges.held} title={pastTiles.find((t) => t.id === edges.held!.id)?.title ?? ''} notes={past.axis.notes(edges.held.id, edges.held.hours)} lo={lo} ppm={ppm} height={height} />}
      </div>
      {past.overlay}
    </div>
  )
}

/**
 * D1030: the line „teraz” in today's column – the accent, 2 px, across the column (the mock-ups' `now`); a layer (`pointer-events-none`, absolute – it takes no click and moves no tile),
 * set by the clock the window has (`useNow`, once a minute) and only while the minute is on the axis (`lo`–`hi`). Not in the other columns, not in another week.
 */
function NowLine({ date, lo, hi, ppm }: { date: string; lo: number; hi: number; ppm: number }) {
  const now = useNow(60_000)
  const min = logicalMinuteOf(date, now)
  if (min < lo || min > hi) return null
  return (
    <div className="pointer-events-none absolute right-0 left-0 z-[25]" style={{ top: axisY(min, lo, ppm) }} data-testid={`week-now-${date}`} data-minute={min}>
      <div className="-mt-px border-t-2 border-accent" />
    </div>
  )
}

/** N9: what a block's tile of the columns has of the name in place – `rename` of `useTileRename` for that one block; `info` null – its name cannot be changed. */
export interface BlockRename {
  info: RenameInfo | null
  active: boolean
  start: () => void
  finish: (text: string | null) => void
}
function renameOf(r: TimelineRename, date: string, id: string): BlockRename {
  const key = blockKey(date, id)
  return { info: r.info(key), active: r.active === key, start: () => r.start(key), finish: (text) => r.finish(key, text) }
}

/** The room the words of the rest of the day take over the band (three lines of „Tydzień”): a block held at the first hour of the columns has them no higher. */
const REST_HINT_ROOM_PX = 42

/** The place a block being dragged would take (D417): its hours; over a day gone by – refused, said in words. */
export function DropBand({ range, lo, ppm, denied, why, note, testId = 'week-drop', of }: { range: GridRange; lo: number; ppm: number; denied: boolean; why?: string | undefined; note?: string; testId?: string; of?: string }) {
  return (
    <div
      className={cx('tabular-nums pointer-events-none absolute right-0 left-0 z-20 overflow-hidden rounded-[3px] border border-dashed px-1 text-[11px] leading-[14px] text-fg', denied ? 'border-rose bg-rose/10' : 'border-lamp bg-lamp/20')}
      style={{ top: (range.startMin - lo) * ppm, height: Math.max(14, (range.endMin - range.startMin) * ppm) }}
      data-testid={testId}
      data-of={of}
      data-start={range.startMin}
      data-end={range.endMin}
      data-denied={denied ? 'true' : undefined}
      data-note={note}
    >
      {/* P08: only the hours stay in one line – the reason and the note wrap in the column (the box is no `.num`, its nowrap would be inherited by all the text). */}
      <span className="whitespace-nowrap">
        {logicalClock(range.startMin)}–{logicalClock(range.endMin)}
      </span>
      {denied ? ` · ${why ?? DENIED_TEXT}` : ''}
      {/* D492: a drop onto a block – „Równolegle z …”, or the note of a full group; D720 – „⇄ Zamień z „…””. */}
      {note ? ` · ${note}` : ''}
    </div>
  )
}

/**
 * „Więcej” of the window of a new block: the draft of „Dziś” for the full editing (D461, A6-17); `ranged` – it came from a range dragged, its length is
 * yours (D662, T3098, przegląd 2: a change of its subcategory keeps it).
 */
export const moreDraft = (date: string, block: PlanBlock, ranged: boolean): void => setBlockDraft(date, block, true, ranged)

/** D662 (T3098, przegląd 3): a range whose length is yours – dragged up or down; a click, or a drag across days only (`GridRange.flat`), is not. */
export const rangedPick = (r: GridRange, dragged: boolean): boolean => dragged && r.flat !== true

/**
 * D1020 (the phone): how a tile of a group differs from a lane – `place`: where it stands instead of its own span and lane; `row`: it is a row of a group tile (its name, a small „z przodu” / „w tle”, its bar
 * on the group's mini-axis – no hours, no cost: the row is 44 px, T5632).
 */
export interface BlockLook {
  place?: { top?: number; height?: number; left?: string; width?: string }
  row?: { state: 'front' | 'background' | null; bar: ReactNode; /** The right padding of the name line of a row with the icon „↑” (a CSS length). */ reserve?: string }
}

/** A block on the axis: its colour as on the day's axis; not begun on a day gone by – dimmed; taken off – dimmed too. A click opens its day (D366). */
export function BlockBox({ place, row, block: b, swaps = false, swapTarget = false, reserve, reserveAction, lifted, lo, ppm = WEEK_PPM, lane, lanes, names, brightness, date, attach, grab, tight = false, marked = false, picking = false, onPick, onContext, onCosts, onNoEnergy, onRegenAfter, rename, openWait, trial, source, changed, edges, raised = false }: BlockLook & { block: HorizonBlock; /** D1114: the edges of a block gone by. */ edges?: ReactNode; /** One of them is held: over the tiles beside. */ raised?: boolean; swaps?: boolean; swapTarget?: boolean; picking?: boolean; reserve?: ReserveCause; reserveAction?: (id: string, cause: ReserveCause, date: string) => ReactNode; lifted?: () => boolean; lo: number; ppm?: number; lane: number; lanes: number; names: Names; brightness: number; date: string; attach: number; grab?: BlockGrab; tight?: boolean; marked?: boolean; onPick?: (e: { ctrlKey: boolean; shiftKey: boolean }) => void; onContext?: (at: { x: number; y: number }) => void; onCosts?: (costs: Costs | null, ask: CostAsk) => void | Promise<SaveAnswer>; onNoEnergy?: (on: boolean, ask: CostAsk) => void | Promise<SaveAnswer>; onRegenAfter?: (mode: RegenAfter, ask: CostAsk) => void | Promise<SaveAnswer>; rename?: BlockRename; openWait?: OpenWait; trial?: CostTrial; source?: () => TileSource | undefined; changed?: string }) {
  const spanOf = blockSpan(b, lo, ppm)
  const top = place?.top ?? spanOf.top
  const height = place?.height ?? spanOf.height
  const left = place?.left ?? `calc(${(lane / lanes) * 100}% + 1px)`
  const width = place?.width ?? `calc(${100 / lanes}% - 2px)`
  // TEL6: the browser pans the columns under a finger until the block is grabbed (then the finger is the block's alone).
  const compact = useCompact()
  // D720 p. 5: the pointer over the right half of a tile that may be dragged (no block held) – the cursor „⇄”.
  const [swapHalf, setSwapHalf] = useState(false)
  // N20: the hint of a block that is a cause (its ring is in the tile's style).
  const reserveHint = useReserveHint(() => reserve != null)
  const color = blockColor(b.categoryId, names)
  const theme = useTheme()
  const edge = categoryStrong(color, theme)
  // D1030: the tile's look – the panel's ground, a line, the stripe of the category (`tileLook`); the running block on the accent's soft ground.
  // D644: a block assumed by its plan (today's column) is never dimmed – its dashed frame says it.
  const dim = !b.supposed && (b.state === 'missed' || b.state === 'parked' || b.state === 'cancelled')
  const look = tileLook(color, theme, { dim, running: blockRinged(b.state) })
  const name = blockName(b.named, names)
  // D430: a block with its own name says its category beside its hours.
  const kind = blockKind(b.named, names)
  // D440: the counter of the steps „✓ 3/4” (none – nothing).
  const counter = b.steps ? stepsCounter(ownSteps({ routine: b.named.routine, task: b.named.task ?? null, steps: b.steps }, names.routines, !featureOn(names.rd, 'routines'))) : null
  // D501: the cost in the tile's bottom right; a low tile has it at the end of the name's row, one beside another shows it only while the pointer is over it.
  // D957 (the phone): a low tile (under 30 px – the name's row is all it has) says its name, not the label of the cost – it stays on a taller tile (a corner under the name, in the seven columns too) and in the block's panel.
  const costAt = !b.cost || row ? null : lanes > 1 ? 'hover' : height >= 30 ? 'corner' : compact ? null : 'row'
  // D996 (the phone): the corner's four numbers that do not fit the tile's width become the four bars of the pools (`TileCostBars`, as „Dziś”).
  const tileRef = useRef<HTMLButtonElement>(null)
  const costFit = useCostBars(tileRef, compact && costAt === 'corner', b.cost ? `${b.cost.costs.head}|${b.cost.costs.emotions}|${b.cost.costs.senses}|${b.cost.costs.body}|${changed ?? ''}|${noEnergyMarked(b.cost) ? 1 : 0}|${b.cost.own ? 1 : 0}|${tight ? 1 : 0}` : '', barsRoom(changed != null, b.cost ? noEnergyMarked(b.cost) : false) - BARS_EDGE_PX)
  const costBars = costFit === 'bars'
  // D526: a tile beside another has its label without spaces („1·1·1·1”) also in „3 dni”, so most of its top row still drags the block.
  // D713: „Regeneracja po bloku” in the window of the cost – a block of the plan, not a regeneration (its own, else its routine's, variant's, subcategory's).
  const rules = names.settings.categories[b.categoryId]
  const regen = !b.outsidePlan && rules && rules.kind !== 'regen' ? regenAfterOfBlock({ regenAfter: b.regenAfter, routine: b.named.routine, variantId: b.named.variantId }, rules, names.routines, featureOn(names.rd, 'routines')) : undefined
  const costLabel = (className: string) => b.cost && <TileCost cost={b.cost} id={`week:${date}:${b.id}`} testId={`week-block-${date}-${b.id}-cost`} tight={tight || costAt === 'hover'} className={className} place={costAt ?? undefined} changed={changed} trial={trial} source={onCosts ? source : undefined} scale={onCosts && !b.outsidePlan ? () => blockScale({ where: 'day', ref: date, version: null, block: { id: b.id, durationMin: b.durationMin }, named: b.named, names }) : undefined} onNoEnergy={onCosts ? onNoEnergy : undefined} regenAfter={regen} onRegenAfter={onCosts && regen ? onRegenAfter : undefined} onChange={onCosts} />
  const title = `${name} · ${logicalClock(b.startMin)}–${logicalClock(b.endMin)} · ${blockStateText(b.state, b.outsidePlan)}${b.supposed ? ` · ${SUPPOSED_TILE_TEXT}` : ''}${b.background ? ' · w tle' : ''}${attach ? ` · ${attachBadgeTitle(attach)}` : ''}`
  const nameContent = (
    <>
      {b.outsidePlan ? '+ ' : ''}
      {name}
      {b.named.origin === 'series' && (
        <span className="ml-1 text-muted" title="Z serii" aria-label="z serii" data-testid="series-mark">
          {SERIES_MARK}
        </span>
      )}
      {counter && (
        <span className="num ml-1 text-muted" title="Kroki" data-testid="steps-counter">
          {counter}
        </span>
      )}
      {attach > 0 && (height < 30 || row) && (
        <span className="num ml-1 text-muted" data-testid="attach-badge">
          {attachBadge(attach)}
        </span>
      )}
    </>
  )
  // N9: a click on the name waits for a second one before the day opens (a double click renames – the first click would take you away); a click anywhere else, with
  // Ctrl or Shift, or of the keyboard (no pointer) acts at once. The wait is the grid's one (`openWait`): any press or click on any tile ends it – a Ctrl / Shift click or a drag
  // of another block too – and so do F2, Esc and another week; a block alone (tests) has a wait of its own.
  const own = useOpenWait()
  const wait = openWait ?? own
  const key = blockKey(date, b.id)
  const waiting = wait.waiting === key
  // The field opens (F2): the wait ends – the day never opens afterwards.
  const fieldOpen = rename?.active === true
  useEffect(() => {
    if (fieldOpen) wait.cancel()
  }, [fieldOpen])
  const open = () => {
    wait.cancel()
    // D462: the click selects the block – its day opens with it selected (as in „Agenda”); Del there removes it. A block outside the plan only opens the day.
    if (b.outsidePlan) openDay(date)
    else openPick({ page: 'today', day: date }, { kind: 'block', id: b.id, date })
  }
  const renamable = rename?.info != null
  const menu = onContext ? menuBind(onContext) : undefined
  const tile = (
    <button
      ref={tileRef}
      type="button"
      onClick={(e) => {
        wait.cancel()
        if (grab?.consumed()) return
        // D527: Ctrl and Shift select the block – the day stays closed (the selection is of the columns); TEL6: so does a tap in the phone's pick mode.
        if (onPick && (picking || e.ctrlKey || e.shiftKey)) return onPick(picking ? { ctrlKey: true, shiftKey: false } : e)
        if (renamable && e.detail > 0 && onTileName(e, e.currentTarget)) {
          if (e.detail === 1) wait.begin(key, open)
          return
        }
        open()
      }}
      onDoubleClick={(e) => {
        if (!rename || !renamable || e.ctrlKey || e.shiftKey || !onTileName(e, e.currentTarget)) return
        wait.cancel()
        rename.start()
      }}
      // D528: the right button and the menu key – the menu of the selection (this block is put into it first).
      {...(menu ? { onContextMenu: menu.onContextMenu } : {})}
      // N20: the hint of a tile that is a cause (its pointer, focus and Tab) – the key handler of the menu goes on through it. Not while any block of the grid is held.
      {...reserveTileProps(reserveHint, b.id, reserve, () => lifted?.() === true, menu?.onKeyDown)}
      onPointerDown={(e) => {
        wait.cancel()
        if (reserve) reserveHint.hide(true)
        if (swapHalf) setSwapHalf(false)
        grab?.down(e)
      }}
      onPointerMove={(e) => {
        // T3470: no cursor „⇄” here now (a block of a selection of two and more, one that does not drag, a finger on the phone – TEL6; a computer's touch
        // screen as before) – none kept for later either.
        if (!swaps || !grab || !(b.movable || b.ahead) || (compact && e.pointerType === 'touch')) {
          if (swapHalf) setSwapHalf(false)
          return
        }
        const right = !lifted?.() && grabHalf(e.clientX, e.currentTarget.getBoundingClientRect()) === 'right'
        if (right !== swapHalf) setSwapHalf(right)
      }}
      onPointerLeave={() => swapHalf && setSwapHalf(false)}
      {...NO_GRID}
      data-dense=""
      title={title}
      data-testid={`week-block-${date}-${b.id}`}
      data-tile-id={b.id}
      data-tile-date={date}
      data-state={b.state}
      data-outside={b.outsidePlan ? 'true' : undefined}
      data-marked={marked ? 'true' : undefined}
      data-open-wait={waiting ? 'true' : undefined}
      // D707: a block that only copies (Ctrl) is grabbed too – it is no block to move (no grab cursor).
      data-movable={grab && (b.movable || b.ahead) ? 'true' : undefined}
      data-reserve-cause={reserve?.drops[0]?.pool}
      data-supposed={b.supposed ? 'true' : undefined}
      data-swap-target={swapTarget ? 'true' : undefined}
      data-held={grab?.held ? 'true' : undefined}
      data-group-row={row ? 'true' : undefined}
      aria-description={b.supposed ? SUPPOSED_TILE_TEXT : undefined}
      className={cx('group absolute overflow-hidden rounded-[5px] border border-l-4 px-1 text-left text-[11px] leading-tight', grab && (b.movable || b.ahead) ? 'cursor-grab' : 'cursor-pointer', grab?.dragging && 'opacity-40', // P44: held – a dashed outline of the accent (no ring, no shadow: the ring is the selection's); selected – the ring.
      raised && 'z-20', grab?.held && 'z-20 outline-2 outline-offset-1 outline-dashed outline-lamp', (marked || swapTarget) && 'ring-2 ring-lamp', blockDashed(b.state) && 'border-dashed', b.state === 'cancelled' && 'line-through')}
      // Dimmed by its fill and edge, never its text (as on the day's axis, A8-05).
      style={{
        top,
        height,
        left,
        width,
        background: look.background,
        // P16: the colour of top, right and bottom is always set as a longhand (a shorthand `borderColor` with the dashed `borderTop` of an assumed block lost the colour when the frame went – React clears the shorthand, not the colour).
        borderTopColor: look.border,
        borderRightColor: look.border,
        borderBottomColor: look.border,
        borderLeftColor: look.stripe,
        // T3462: never over a block of a selection of two and more (`swaps` false – its drag is the group's, D531).
        ...(swaps && swapHalf ? { cursor: SWAP_CURSOR } : {}),
        // D644: assumed by its plan – a dashed frame in its own colour, as the dashed strip of the energy (its left edge stays as it is).
        ...(b.supposed
          ? { borderTopColor: edge, borderRightColor: edge, borderBottomColor: edge, borderTopStyle: 'dashed', borderRightStyle: 'dashed', borderBottomStyle: 'dashed', borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1 }
          : {}),
        // TEL6: a finger scrolls the columns both ways until it grabs the block; no callout of a held finger (iOS).
        ...(compact ? { touchAction: grab?.held || grab?.dragging ? 'none' : 'pan-x pan-y', WebkitTouchCallout: 'none' } : {})
      }}
    >
      {/* N20: the pool that first goes below the reserve in this block's time – a ring in its colour. */}
      <ReserveRing cause={reserve} />
      {row ? (
        <>
          <span className="block truncate pt-px leading-[13px] text-fg" style={row.reserve ? { paddingRight: row.reserve } : undefined} data-tile-name="">
            {nameContent}
          </span>
          {/* D1020: the hours – a line of their own (the row is ~100 px wide); then „z przodu” / „w tle”. */}
          <span className="num block truncate text-[10.5px] leading-[11px] text-muted" data-testid={`week-row-hours-${date}-${b.id}`}>
            {logicalClock(b.startMin)}–{logicalClock(b.endMin)}
          </span>
          {row.state && (
            <span className="block truncate text-[10px] leading-[11px] text-muted" data-testid={`week-row-state-${date}-${b.id}`}>
              {PARALLEL_STATE_TEXT[row.state]}
            </span>
          )}
          {row.bar}
        </>
      ) : costAt === 'row' ? (
        <span className="flex items-baseline gap-1 pt-px text-fg">
          <span className="min-w-0 flex-1 truncate" data-tile-name="">
            {nameContent}
          </span>
          {costLabel('shrink-0')}
        </span>
      ) : (
        <span className="block truncate pt-px text-fg" data-tile-name="">
          {nameContent}
        </span>
      )}
      {height >= 30 && !row && (
        // D1009: the hours whole or not at all (in the hint of the tile always).
        <TileHours
          clock={`${logicalClock(b.startMin)}–${logicalClock(b.endMin)}`}
          kind={kind}
          attach={
            attach > 0 ? (
              <span className="ml-1 shrink-0" data-testid="attach-badge">
                {attachBadge(attach)}
              </span>
            ) : undefined
          }
          padRight={costAt === 'corner' && b.cost && costFit !== 'none' ? (costBars ? barsRoom(changed != null, noEnergyMarked(b.cost)) : costRoom(tight, b.cost.costs, changed != null, noEnergyMarked(b.cost))) : undefined}
          testId={`week-hours-${date}-${b.id}`}
        />
      )}
      {costAt === 'corner' && costFit !== 'none' && (costBars && b.cost ? <TileCostBars cost={b.cost} testId={`week-block-${date}-${b.id}-cost`} changed={changed} className="absolute right-px bottom-px z-20" /> : costLabel('absolute right-px bottom-px z-20'))}
      {costAt === 'hover' && costLabel('absolute top-px right-px z-20 hidden group-hover:inline-block')}
      {edges}
    </button>
  )
  // N9: the name in place – a field over the tile's name row, in the tile's lane. Always a fragment: the tile's button is never mounted anew when the field comes or goes.
  return (
    <>
      {tile}
      {reserve && reserveHint.open?.key === b.id && (
        <ReserveCauseHint id={b.id} cause={reserve} anchor={reserveHint.open.anchor} hint={reserveHint}>
          {reserveAction?.(b.id, reserve, date)}
        </ReserveCauseHint>
      )}
      {rename?.active && rename.info && (
        <TileNameField
          text={rename.info.text}
          hint={rename.info.hint}
          compact
          style={{ top, height: Math.min(height, 22), left, width }}
          onDone={rename.finish}
        />
      )}
    </>
  )
}
