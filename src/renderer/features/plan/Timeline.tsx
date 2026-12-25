/**
 * The plan of a day as a vertical axis of time (D293): a block's height follows its length, gaps without a block are
 * seen, blocks that overlap – parallel ones (D476), in the background, collisions – stand side by side, the energy forecast runs beside the
 * axis, and the lines of the wake, the boundary, the maximum, the hard end, the bedtime and now cross it. A click on a
 * block selects it (its editing panel opens on the right), a click on a gap creates a block there; a movable block is
 * dragged with the left button to a new start, in steps of 5 min (D305), and by its edges to a new length (D365): the
 * bottom edge moves its end, the top one its start with the same end. A drag over a gap creates a block with that start
 * and end (D366); the column of hours counts as the axis for both. While a block is dragged, the blocks it pushes apart
 * stand at their new places (D367, `pushPreview`); dropped onto the right part of another block, it stands beside it (D492,
 * `parallelPreview` – „Równolegle z …”). Ctrl held when it is let go (D513, `onCopy`): the block stays, its copy stands there – the
 * cursor has „+” and a dashed tile shows the copy while Ctrl is held. A block of a selection of two and more (D531, `groupDrag`) drags the
 * whole group: every selected block moves by the same difference, each drawn at its new place dashed round while it is held, Esc ends it with
 * nothing changed; with Ctrl – the group's copy. A double click on a tile's name puts a field over it (N9, `rename`, `tileRename.tsx`). Grabbed by
 * the right half of its tile (D720, `swapPreview`, `onSwap`; the cursor „⇄” over that half) and dropped onto another block, the two swap places – the
 * target ringed, „⇄ Zamień z „…”” over the dragged one; dropped elsewhere it is the drag of the left half (D492 too). Shift held (D1117, `restDrag`): the
 * rest of the day goes with the block by the same minutes – every block it takes drawn dashed at its new place, „Z resztą dnia +30 min · 4 bloki” over it.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type FocusEvent as ReactFocusEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { isEditable } from '../../lib/deleteKey'
import { modalOpen, useEscapeLayer } from '../../lib/escape'
import { STICKY_HEAD_MARGIN } from '../../lib/stickyHead'
import { durationLabel, logicalClock } from '@shared/format'
import type { EnergyTrack } from '@shared/engine/energyTrack'
import { restHintText, type RestDragPreview } from '@shared/engine/dragRest'
import type { DragPreview } from '@shared/engine/groupDrag'
import type { TrialChange, TrialDay } from '@shared/engine/trialEnergy'
import type { TileCost as TileCostInfo } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import type { ReserveCause } from '@shared/engine/reserveCause'
import { DRAG_STEP_MIN, MAX_BLOCK_MIN, MIN_BLOCK_MIN } from '@shared/model/plan'
import type { DueBadge } from '@shared/engine/caseDates'
import type { Priority } from '@shared/model/requests'
import { SERIES_MARK } from '@shared/seriesText'
import { ALIAS_TOKENS, blockEdgeDim, categoryStrong, THEME_TOKENS, type Theme } from '@shared/theme'
import { menuBind } from '../../components/ContextMenu'
import { useCompact } from '../../components/compact'
import { Term } from '../../components/Term'

import { CopyToggle } from '../../components/touchBars'
import { cx } from '../../components/ui'
import { TOUCH_EDGE_DENSE_PX, touchEdgeAt, usePressGesture } from '../../lib/usePressGesture'
import { attachable, hasFiles, textTarget } from '../attachments/attachDrop'
import { attachBadge, attachBadgeTitle } from '../attachments/attachView'
import type { SaveAnswer } from '../../store/data'
import { PPM_NORMAL, useDense, usePpm } from '../../store/density'
import { useMachine, useTheme } from '../../store/machine'
import { DueMark } from '../cases/DueMark'
import { PriorityMark } from '../cases/PriorityMark'
import { EnergyLanes } from './EnergyLanes'
import { CUTOFF_FILL, cutoffText, hasEnergy, SUPPOSED_TILE_TEXT } from './energyDraw'
import { DEFAULT_NEW_BLOCK_MIN, DRAG_FROM_PX } from './gridCreate'
import { NO_GRID, RangeBand, useGridCreate } from './gridDrag'
import { arrowTarget, axisKeyStep, tabStopOf } from './axisKeys'
import { ReserveCauseHint, ReserveRing, reserveTileProps, useReserveHint } from './ReserveCauseHint'
import { grabHalf, inParallelZone, SWAP_CURSOR, tileAt, tileLanes, type TileLane } from './parallelDrag'
import { barOf, GROUP_ROW_PX, GROUP_STRIP_PX, groupHeadText, groupRowTopPx, groupSheetTitle, groupStripLabel, phoneGroups, type PhoneGroup, type PhoneGroups } from './phoneGroups'
import { FRONT_SHORT_TEXT, FRONT_TEXT, PARALLEL_STATE_TEXT, ParallelSheet, type ParallelRow } from './ParallelSheet'
import { laneLayout } from '../week/weekLayout'
import type { CostAsk } from './costSave'
import type { TileSource } from './costSourceSave'
import type { OnScaleOpen } from '../costWizard/onScaleStore'
import { costRoom, noEnergyMarked, TileCost } from './TileCost'
import { barsRoom, TileCostBars } from './TileCostBars'
import { TileFit } from './TileFit'
import { TrialCaption, trialText } from './TrialCaption'
import { useTrialLowest, type Trial } from './trialEnergy'
import { onTileName, TileNameField, type TimelineRename } from './tileRename'
import { GAP_QUESTION, hoursText, pastText } from '@shared/pastText'
import type { HoursAsk, PastEdges, PastHours } from '@shared/engine/pastFix'
import { COPY_SPAN_ID } from '../today/dayPush'
import type { AxisPointer } from '../today/axisCursor'

export interface TimelineItem {
  id: string
  /** Where it is drawn (logical minutes). */
  startMin: number
  endMin: number
  /** D642: where the forecast puts it when it is drawn elsewhere (`supposed`) – the place the logic reads (`forecastPlace`); absent – where it is drawn. */
  forecastAt?: { startMin: number; endMin: number }
  /**
   * D642, D644: a block of the plan not begun whose hour passed, drawn at its plan's place where the energy counts it (`supposedOf`) – the dashed
   * frame „zakładany”, never dimmed (its `dim` still says it passed to what reads it); absent – not.
   */
  supposed?: true
  title: string
  /**
   * A block with its own name (D430): what it is besides the name (its category or variant – `blockKind`), said small beside
   * its hours („09:00–09:45 · Analiza”); absent – no name of its own (the title is that already).
   */
  kind?: string
  marks: string[]
  /**
   * D1046, D1055 (T6016): a start by itself within 5 min – the note after the hours („zacznie się sam o 10:00”; after „Nie zaczynaj” – „nie zacznie się
   * sam o 10:00”); with `Timeline.onSelfStart` a click on it gives „Nie zaczynaj” (taken off – takes it back). Absent – none.
   */
  selfStart?: { text: string; skipped: boolean }
  color: string
  /** The block's category – the calendar it belongs to (D419: the views of the window hide the unchecked calendars' blocks). */
  categoryId: string
  /** Drawn in spite of its calendar being unchecked (D427: the block whose panel is open): the calendar's name, said on the tile. */
  hiddenIn?: string
  background: boolean
  /** Passed, parked or cancelled: shown dimmed (an assumed block – `supposed` – never). */
  dim?: boolean
  /** Done (D477): ended and not left unfinished – ✓ before its name, no strike-through (its tile dimmed as every ended one). */
  finished?: boolean
  /** Waits for „Zacznij” (a fixed session). */
  waits?: boolean
  /** An occurrence of a series: the mark `SERIES_MARK` stands by its name (D401). */
  series?: boolean
  /** The due date of the task the block is of (D409): „Po terminie” (red) or „Termin jutro” … (muted) by its name; none for days gone by. */
  badge?: DueBadge
  /** The priority of the task the block is of (D450): a narrow stripe on the tile's left, inside the category's edge; the colour of the block stays the category's. */
  priority?: Priority
  /** The counter of the block's steps „✓ 3/4” (D440, `stepsCounter`); none – no steps. */
  steps?: string
  /** Its planned start may be dragged (D305): not begun, with its own start time. */
  movable?: boolean
  /**
   * D706: a block of today gone by (begun, over, or passed not begun) its body drags to now or later only (`aheadBlock`): no edges, no drop onto
   * another block; where it may go the screen's `onMove` says (false – it goes back).
   */
  ahead?: true
  /**
   * A block that is not `movable` (D305) but whose planned length may be changed by its bottom edge alone (D365: one that
   * runs, of a kind that has its own hour) – no handle on its top, its start stays.
   */
  resize?: 'end'
  /**
   * The number of the block's attachments (D410: 📎N on the tile when above 0); any number, 0 too, makes the tile take files
   * and links dropped on it (`onAttachDrop`). Left out – a tile that takes no drop (a block begun outside the plan).
   */
  attach?: number
  /**
   * The cost (of the whole block, D695) on the tile's bottom right (D501, D524: four numbers in the colours of the pools); absent – none (a template's, the wizard's axis).
   * `edit` – a click on it opens the window that changes it (`Timeline.onCosts`).
   */
  cost?: TileCostInfo
  /**
   * The pools that first go below the reserve in this block's time (N20): the tile has a ring in the first one's colour and the hint
   * „Tu głowa schodzi do rezerwy (28 → 19)” (`dayAxis`, `reserveCauses`); absent – not a cause.
   */
  reserve?: ReserveCause
  /**
   * D1114: the block is gone by and stands where it was – its edges (on a computer under the pointer, on the phone the handles of the block picked)
   * give the hours it really had, within these limits (`pastEdges`); they win over the edges that plan (`movable`). Absent – no past of it to correct.
   */
  past?: PastEdges
}

/**
 * D1114: the past corrected on the axis – the edges of the blocks gone by (`TimelineItem.past`) and the gaps between them. `notes` – the lines under the
 * hours while an edge is held (the plan, what it lies on); `picked` / `onPick` – the phone: a tap picks the block and shows its handles, another opens it.
 */
export interface TimelinePast {
  gaps: ReadonlyArray<PastHours>
  onGap: (gap: PastHours, at: Element | null) => void
  onHours: (id: string, hours: HoursAsk) => void
  notes: (id: string, hours: PastHours) => string[]
  picked?: string | null
  onPick?: (id: string) => void
}

/**
 * The new block not saved yet (D466), drawn on the axis where it will stand: dashed all round, with its hours – it grows with
 * the panel's start, end and length, and gives way to the real tile when it is saved or goes when it is thrown away.
 */
export interface DraftTile {
  startMin: number
  endMin: number
  title: string
  color: string
  /** The category beside the hours when the block has its own name (D430). */
  kind?: string
}

/**
 * What bounds a block's bottom edge besides the 5 min and the day's length (D365: a running block – not before now, not past the day); of a block gone by
 * also its top one (D1114).
 */
export interface EdgeLimits {
  minStartMin?: number
  maxStartMin?: number
  minEndMin?: number
  maxEndMin?: number
}

/** A span of a block shown on the axis after an edge was dragged (logical minutes). */
export interface BlockSpan {
  startMin: number
  endMin: number
}

/**
 * A block dragged onto another one (D492): what the drop would do – said on the axis (`text`: „Równolegle z …”, or the note of
 * a full group), where the dragged block would stand (`span`) and the blocks it pushes apart (by id, null – none); `same` – a
 * block of its own group: the drop changes nothing.
 */
export interface ParallelHint {
  text: string
  span: BlockSpan
  pushed: ReadonlyMap<string, BlockSpan> | null
  same?: boolean
}

/**
 * D720: a block held by the right half of its tile over another block it may swap places with – the words over it („⇄ Zamień z „…””) and where it
 * will stand after the swap (`span`: the hold after the drop).
 */
export interface SwapHint {
  text: string
  span: BlockSpan
}

/** The edge of a block dragged by its handle: the top one moves its start, the bottom one its end (D365). */
export type DragEdge = 'top' | 'end'

export interface TimelineMarker {
  at: number
  label: string
  tone: 'lamp' | 'rose' | 'sea' | 'muted' | 'fg'
  dashed?: boolean
  /** The line „teraz” (D500: the four numbers of the energy stand at it). */
  now?: true
  /** Another line the label stands for (two at one hour, D5): it is found by `marker-<also>` as well as by the label's first word. */
  also?: string
}

/** The energy's curve beside the axis (the one sampling: `@shared/engine/energyTrack`). */
export type { EnergyTrack }

/** The colour of a line on the axis in a mode: the names of „Pokój lo-fi” – the lamp is the accent (the line „teraz”, D1030), the rose the danger. */
const toneOf = (tone: TimelineMarker['tone'], theme: Theme): string => {
  const t = THEME_TOKENS[theme]
  return { lamp: t.accent, rose: t.danger, sea: ALIAS_TOKENS[theme].sea, muted: t.muted, fg: t.fg }[tone]
}
/**
 * D1030 (T5710): a tile's ground and frame – the panel with a line of 1 px (the category's stripe of 4 px on the left is its `borderLeftColor`); the block running in
 * front on the accent's soft ground ringed in the accent; a block gone by, parked or cancelled on the window's ground (its text never dimmed – A8-05).
 */
export const tileLook = (current: boolean, dimmed: boolean | undefined): string =>
  current ? 'border-accent bg-accent-soft' : dimmed ? 'border-line bg-bg hover:bg-hover' : 'border-line bg-panel hover:bg-hover'
/** Pixels per minute of the axis on a computer (the phone's „Gęsta” has its own – `usePpm`, D898). */
export const PPM = PPM_NORMAL
const MIN_H = 20
/**
 * D973 (the phone's „Dziś”): the least height of a tile – a block of 15 min is 16 px; the tile under 32 px is one line of the name, from 32 px the name wraps to two
 * (45 min in „Gęsta”), the hours stand from 56 px (about 80 min – three lines) and the cost's bars from 32 px.
 */
const PHONE_MIN_H = 16
const PHONE_TWO_LINES_PX = 32
const PHONE_HOURS_PX = 56
/** D1020 (T5613): the gap between the front block's tile and the strip of its group. */
const GROUP_STRIP_GAP_PX = 2
/** D1020 (T5613): a group's rows stand this far in from the edges of its tile. */
const GROUP_ROW_INSET_PX = 4
/** D1025 (T5614, T5643): „↑ przód” in a row – its height, and the room the row leaves it at its right. */
const FRONT_BUTTON_PX = 30
const FRONT_ROOM_PX = 72
/** D1020: the segments of the others in the strip of a group – at most this many lanes side by side (more overlap the last). */
const STRIP_SEGMENT_LANES = 3
/** The hour labels this close (px) to the „teraz” line are hidden on the phone – its label has two lines (about 26 px tall, centred on the line). */
const NOW_LABEL_CLEAR_PX = 20
/** D1030 (T5714): a computer's chip „14:20” of the line „teraz” in the column of hours – one line (about 15 px, centred on the line). */
const NOW_CHIP_CLEAR_PX = 14
/** D1031 (T5715): the cursor of the axis on the 5-min grid – a move within the same 5 minutes says nothing new. */
const CURSOR_STEP_MIN = 5
/** D952: the button „+ Blok 9:15” of the axis – a press on it is no press „elsewhere”. */
const OFFER = '[data-axis-offer]'
/** A dropped block waits this long at its new start for the day to bring it there (the edit refused: it goes back). */
const DROP_HOLD_MS = 2000

/** The start of a block shown at `startMin` and dragged by `dy` pixels: the minute under its top, on the 5-min grid. */
export const draggedStart = (startMin: number, dy: number, ppm = PPM): number => Math.round((startMin + dy / ppm) / DRAG_STEP_MIN) * DRAG_STEP_MIN

/**
 * The end of a block shown over `startMin`–`endMin` and its bottom edge dragged by `dy` pixels (D365): the minute under
 * the edge, on the 5-min grid; never a block shorter than 5 min nor longer than the plan holds, within `limits` (a running
 * block: not before now rounded up, not past the day). A move up never lengthens the block – past a limit that lies
 * after its shown end (a block that ran over its plan, the end shown at now) the end stays where it is – and a move down
 * never shortens it (a limit before its shown end, off the grid or under 5 min, does not pull it back), nor ends it under
 * 5 min after its start.
 */
export const draggedEnd = (startMin: number, endMin: number, dy: number, limits: EdgeLimits = {}, ppm = PPM): number => {
  const shortest = Math.ceil(Math.max(startMin + MIN_BLOCK_MIN, limits.minEndMin ?? Number.NEGATIVE_INFINITY) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  const longest = Math.floor(Math.min(startMin + MAX_BLOCK_MIN, limits.maxEndMin ?? Number.POSITIVE_INFINITY) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  const under = Math.round((endMin + dy / ppm) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  if (under < endMin) return Math.min(Math.max(under, shortest), endMin)
  return Math.max(Math.min(under, longest), endMin, shortest)
}

/**
 * The hold of a dropped block ends when its end waits for a confirmation: the drop `d` is the one `attached` is about (the
 * same block, the end the drop asked for) – another, earlier wait does not end the hold of a new drop.
 */
/**
 * A drop that changes nothing: the block would stand where it stood when grabbed – compared at where it will stand (`at`,
 * after a template's morning found its place – D372), not under the pointer.
 */
export const staysPut = (at: BlockSpan, d: { from: number; fromEnd: number }): boolean => at.startMin === d.from && at.endMin === d.fromEnd

/**
 * Where the dragged block is drawn – or its copy (D513: under `COPY_SPAN_ID`, never the block's own key): beside the block it is
 * dropped onto (D492), where the preview puts it (D372), else under the pointer.
 */
export const shownSpan = (d: { id: string; copy: boolean; start: number; end: number }, hint: ParallelHint | null, pushed: ReadonlyMap<string, BlockSpan> | null): BlockSpan =>
  hint && !hint.same ? hint.span : (pushed?.get(d.copy ? COPY_SPAN_ID : d.id) ?? { startMin: d.start, endMin: d.end })

export const holdEnds = (d: { dropped: boolean; id: string; end: number }, attached: { id: string; endMin: number } | null | undefined): boolean =>
  d.dropped && attached != null && d.id === attached.id && d.end === attached.endMin

/**
 * The start of a block shown over `startMin`–`endMin` and its top edge dragged by `dy` pixels (D365): on the 5-min grid, the
 * end staying – never a block shorter than 5 min nor longer than the plan holds, within `limits` (D1114: a block gone by).
 */
export const draggedTopStart = (startMin: number, endMin: number, dy: number, ppm = PPM, limits: EdgeLimits = {}): number => {
  const latest = Math.floor(Math.min(endMin - MIN_BLOCK_MIN, limits.maxStartMin ?? Number.POSITIVE_INFINITY) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  const earliest = Math.ceil(Math.max(endMin - MAX_BLOCK_MIN, limits.minStartMin ?? Number.NEGATIVE_INFINITY) / DRAG_STEP_MIN) * DRAG_STEP_MIN
  return Math.max(Math.min(Math.round((startMin + dy / ppm) / DRAG_STEP_MIN) * DRAG_STEP_MIN, latest), Math.min(earliest, latest))
}

/**
 * A dropped block's hold ends when the day's items no longer show it at its old place (or at all) – items counted again
 * from the day before the edit came back would put it there for a moment (A6-16). Its new place may differ from the one
 * dropped on (kept in the logical day, a flexible block before now placed at now): any other place is the edit read back;
 * the edit refused – the hold's time runs out.
 */
export const dropSettled = (items: readonly TimelineItem[], d: { id: string; from: number; fromEnd?: number; exactEnd?: number }): boolean => {
  const i = items.find((x) => x.id === d.id)
  // A running block's end the timer sets exactly (`exactEnd`): until it stands there nothing is read back (its shown end
  // moves with the clock when it ran over its plan – not the edit).
  if (d.exactEnd != null) return !i || i.endMin === d.exactEnd
  return !i || i.startMin !== d.from || (d.fromEnd != null && i.endMin !== d.fromEnd)
}

/**
 * A block being dragged (`edge` null: the whole block – its start; else the edge – D365): its pointer, where it went down,
 * its span then (`from`, `fromEnd`) and now (`start`, `end`); dropped – waiting for the day.
 */
interface Drag {
  id: string
  pointer: number
  y0: number
  edge: DragEdge | null
  from: number
  fromEnd: number
  start: number
  end: number
  /** What bounds the bottom edge, taken when it was grabbed (now moves on while it is held). */
  limits: EdgeLimits
  /** The end is set exactly by the timer (a running block): the hold waits for it (`dropSettled`). */
  exact: boolean
  /** D1114: an edge of a block gone by – the hours it had, no change of the plan: nothing is pushed, no energy on trial. */
  past?: true
  moved: boolean
  dropped: boolean
  /** The block whose right part it is over (D492: dropped there, it stands beside it); null – a move to its hour. */
  onto: string | null
  /** Ctrl is held (D513): dropped so, the block stays and its copy goes to the hour (never beside another block). */
  copy: boolean
  /** A block of a selection of two and more dragged by its body (D531): the whole group goes (never beside another block). */
  group: boolean
  /** D1117: Shift is held (the body, Ctrl not) – the rest of the day goes with it by the same minutes (never beside another block, no swap). */
  rest: boolean
  /** D720: grabbed by the right half of its tile (the body, alone) – dropped onto a block that takes a swap (Ctrl not held), the two swap places. */
  grabRight: boolean
  /** D720: the block it is held over that takes the swap (`swapPreview`); null – no swap: a move, or D492's drop onto `onto`. Energy on trial: `TrialDrag.swap` (T3456). */
  swapWith: string | null
  /**
   * TEL6: grabbed by a finger held still on the phone (`usePressGesture`) – it moves only once the finger dragged past the slop, `y0` is where it
   * was held, the scroll of the view at the edges counts in, „Kopiuj” is the phone's Ctrl; never the right half's swap (D720 – a mouse's).
   */
  touch?: true
}

/**
 * A drag in progress as the energy on trial sees it (N19): the block, the edge (null – the body), where it is held (`span`) and was grabbed
 * (`shown`), Ctrl (`copy`), the block it is over (`onto`, D492; `swap` – the block it would swap places with, D720), and for a group (`group`) the
 * minutes it moved by.
 */
export interface TrialDrag {
  id: string
  edge: DragEdge | null
  span: BlockSpan
  shown: BlockSpan
  copy: boolean
  onto: string | null
  swap: string | null
  group: boolean
  /** D1117: held with Shift – the rest of the day goes too, by `minutes`. */
  rest: boolean
  minutes: number
}

/**
 * The energy on trial of an axis (N19): `day` – the day counted with its energy (null – nothing to say: a day gone by, the module off); `drag`
 * – the change a drag in progress would write, as a trial (its key and how it is built – null: nothing to try); `cost` – the same for the
 * window of a tile's cost (`costs` null – „Jak podkategoria”). Left out – the axis says nothing of energy while dragging.
 */
export interface TimelineTrial {
  day: TrialDay | null
  drag: (d: TrialDrag) => Trial | null
  cost?: (day: TrialDay, id: string, costs: Costs | null) => TrialChange | null
}

/**
 * D531: the drag of a block of the selection of many (two and more) is the group's. `has` – the block is in such a selection; `preview` – where
 * the group (`moved`, the grabbed one too), the blocks it pushes apart (`pushed`) and the copies (`copies`, Ctrl) would stand with every selected
 * block `minutes` later (earlier) – the grabbed one's drop less where its tile stood – null: nothing moves; `drop` – let go there.
 */
export interface TimelineGroupDrag {
  has: (id: string) => boolean
  preview: (id: string, minutes: number, copy: boolean) => DragPreview | null
  drop: (id: string, minutes: number, copy: boolean) => void
}

/**
 * D1117: a block (or the selection it is in) held with Shift takes the rest of its day. `has` – it may (`restGrabs`); `preview` – where they and what they
 * change would stand `minutes` away; `drop` – let go there (false – nothing is asked: it goes back). Left out – Shift does nothing here.
 */
export interface TimelineRestDrag {
  has: (id: string) => boolean
  preview: (id: string, minutes: number) => RestDragPreview | null
  drop: (id: string, minutes: number) => false | void
}

/**
 * The handlers of a tile that takes files and links dropped on it (D410): `dragover` is cancelled only for a file or a link (a
 * drag of text over a field is not taken), the tile is lit while they are over it, the drop goes to `take`.
 */
function tileDrop(id: string, take: (id: string, dt: DataTransfer) => void, over: string | null, setOver: (id: string | null) => void) {
  const accepts = (e: DragEvent): boolean => attachable(e.dataTransfer) && (hasFiles(e.dataTransfer) || !textTarget(e.target))
  const enter = (e: DragEvent) => {
    if (!accepts(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    if (over !== id) setOver(id)
  }
  return {
    onDragEnter: enter,
    onDragOver: enter,
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
    },
    onDrop: (e: DragEvent) => {
      setOver(null)
      if (!accepts(e)) return
      e.preventDefault()
      e.stopPropagation()
      take(id, e.dataTransfer)
    }
  }
}

/**
 * D997 (r1): the words of an axis label – „granica” / „propozycja granicy” explained in place. The word takes the pointer for its
 * explanation, but not the grid: `NO_GRID` – a press on it is no new block and no move of the block under it.
 */
export function MarkerText({ label }: { label: string }) {
  const word = boundaryWord(label)
  if (!word) return <>{label}</>
  return (
    <>
      <span className="pointer-events-auto" {...NO_GRID}>
        <Term id="boundary">{word}</Term>
      </span>
      {label.slice(word.length)}
    </>
  )
}

/** D997: the word of a boundary's label („granica”, „propozycja granicy”) – it gets its explanation in place; null for other labels. */
const boundaryWord = (label: string): string | null => /^(propozycja granicy|granica)(?= )/.exec(label)?.[1] ?? null

/**
 * D1055 (T6016): the tile's note of a start by itself – a click (Enter, space) on it gives „Nie zaczynaj” (taken off – its „Cofnij”); the press is the
 * note's (it neither opens nor drags the block, as the label of the cost). Without `onAct` – words only.
 */
function SelfStartNote({ id, note, onAct }: { id: string; note: { text: string; skipped: boolean }; onAct?: (id: string, skipped: boolean) => void }) {
  if (!onAct)
    return (
      <span data-testid={`block-${id}-self-start`} data-skipped={note.skipped ? 'true' : undefined}>
        {note.text}
      </span>
    )
  const act = (e: { stopPropagation: () => void; preventDefault?: () => void }) => {
    e.stopPropagation()
    onAct(id, note.skipped)
  }
  return (
    <span
      role="button"
      tabIndex={0}
      {...NO_GRID}
      data-testid={`block-${id}-self-start`}
      data-skipped={note.skipped ? 'true' : undefined}
      title={note.skipped ? SELF_START_UNSKIP_TITLE : SELF_START_SKIP_TITLE}
      className="cursor-pointer underline decoration-dotted underline-offset-2 hover:text-fg"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={act}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        act(e)
      }}
    >
      {note.text}
    </span>
  )
}

/** D1055: what a click on the tile's note does (its hint). */
export const SELF_START_SKIP_TITLE = 'Nie zaczynaj'
export const SELF_START_UNSKIP_TITLE = 'Cofnij „Nie zaczynaj”'

/** D1114: the phone's handle of a block gone by – its reach (44 pt) and how much of it lies on the tile. */
const HANDLE_REACH_PX = 44
const HANDLE_IN_PX = 8

/** D1114: the short thick handle in the middle of an edge of a block gone by – drawn while the pointer is over the tile or the edge is held. */
export function EdgeGrip({ edge, held }: { edge: DragEdge; held: boolean }) {
  return (
    <span
      className={cx('pointer-events-none absolute left-1/2 h-[4px] w-8 max-w-[60%] -translate-x-1/2 rounded-full bg-accent', edge === 'top' ? 'top-px' : 'bottom-px', held ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}
      data-edge-grip={edge}
    />
  )
}

export function Timeline({
  items,
  markers,
  energy,
  cutoffs,
  selected,
  onSelect,
  marked,
  onContext,
  onCreate,
  clickCreates = true,
  offer,
  onMove,
  copyDenied,
  onResize,
  resizeNote,
  edgeLimits,
  pushPreview,
  parallelPreview,
  onParallel,
  swapPreview,
  onSwap,
  onCopy,
  groupDrag,
  restDrag,
  attached,
  onAttachDrop,
  onCosts,
  onNoEnergy,
  onSelfStart,
  costSource,
  costScale,
  costChanged,
  energyTrial,
  reserveAction,
  rename,
  ghost,
  draft,
  from,
  to,
  extent,
  energyPanel,
  lanes: lanesDrawn = true,
  current = null,
  cursor,
  past,
  phone = false,
  runs,
  arrowKeys = false,
  ...rest
}: {
  items: TimelineItem[]
  /** The spans that bound the axis, when they are more than `items` (the blocks of an unchecked calendar are not drawn – D427). */
  extent?: ReadonlyArray<Pick<TimelineItem, 'startMin' | 'endMin'>>
  markers: TimelineMarker[]
  energy?: EnergyTrack | null
  /** D710: the spans of „Odcinam się” – a grey hatched band across the axis with „Odcięcie HH:MM–HH:MM”. */
  cutoffs?: ReadonlyArray<{ from: number; to: number }>
  selected: string | null
  /** A click on a block; `mods` – Ctrl and Shift held (D527: they select without opening, the screen decides what a plain click does). */
  onSelect: (id: string, mods: { ctrl: boolean; shift: boolean }) => void
  /**
   * The blocks of the selection of many (D527) – each is ringed. Left out: the ring is the open block's alone (`selected`), as before. The right
   * button or Shift+F10 on a block asks the screen for its menu (`onContext`, D528) – nothing on an empty place of the axis.
   */
  marked?: (id: string) => boolean
  onContext?: (id: string, at: { x: number; y: number }) => void
  /**
   * A new block from an empty place: a click gives its start (on the quarter, `durationMin` left out), a drag over it the
   * start and the length of the range (on the 5-min grid, D366).
   */
  onCreate?: (min: number, durationMin?: number) => void
  /** Whether a bare click on an empty place makes a draft too (D366); false – only a drag creates (D496, „Dziś”). */
  clickCreates?: boolean
  /**
   * D952, D953 b (ZP-3, „Dziś”): a click or tap of the column of hours – and with `axis` (the phone) a tap of an empty place of the axis – shows
   * „+ Blok 9:15” at that quarter; a press of it gives the minute to `pick`, `hours` – it was the column of hours (the screen makes the draft there,
   * or – the column over a block – beside that block, D963). A press elsewhere, a scroll or Esc hides it; so do the offer taken away and another
   * `scope` (the day, T5287). Left out – none (a click as `clickCreates` says).
   */
  offer?: { axis: boolean; pick: (min: number, hours: boolean) => void; scope?: string }
  /**
   * A movable block dragged with the left button to a new start (logical minute); it may return the span the block stands
   * at after it (a template's morning the day's wake moves – D372), where it is held until the day shows it.
   */
  onMove?: (id: string, startMin: number) => BlockSpan | false | void
  /** D706, D707 (review r2): why a copy (Ctrl) of block `id` may not stand at `startMin` – its ghost shows it refused; null – it may. */
  copyDenied?: (id: string, startMin: number) => string | null
  /**
   * A block's edge dragged (D365): its new span – the end moved alone (`end`) or the start with the same end (`top`) – and
   * the span it was shown over when grabbed (`shown`: what the drop is counted against, not what the day shows by then).
   * Returns the span the block is held at until the day shows the change, or false when nothing was asked (nothing to save):
   * the block then goes back at once.
   */
  onResize?: (id: string, span: BlockSpan, edge: DragEdge, shown: BlockSpan) => BlockSpan | false
  /**
   * What the drop would save, said beside the hours while an edge is dragged (D365: the saved length, the cost of a running
   * block's extension); null or left out – the length of the span the block is drawn over (where it will stand). Asked
   * only for a drop that changes something.
   */
  resizeNote?: (id: string, span: BlockSpan, edge: DragEdge, shown: BlockSpan) => string | null
  /** What bounds the bottom edge of a block when it is grabbed (D365: a running block – not before now, not past the day). */
  edgeLimits?: (id: string) => EdgeLimits | null
  /**
   * D367 (rozsuwanie): the blocks a drag pushes apart and where they would stand (by id) while a block is dragged by its
   * body (`edge` null) or an edge to `span`, grabbed at `shown`; null or empty – nothing pushed. They are drawn there,
   * dashed, until the day shows the drop. The dragged block's own id: where it will stand when that is not under the
   * pointer (D372) – drawn and said there.
   */
  pushPreview?: (id: string, span: BlockSpan, edge: DragEdge | null, shown: BlockSpan, copy: boolean) => ReadonlyMap<string, BlockSpan> | null
  /**
   * D492: what dropping the dragged block `id` onto block `target` does (null – `target` takes no drop: the drag stays a move to
   * its hour). Asked while the pointer is over the right part of another tile; with it the tile is drawn where the drop puts it.
   */
  parallelPreview?: (id: string, target: string) => ParallelHint | null
  /**
   * D492: the block `id` dropped onto block `target`: the span it is held at until the day shows it, or false when nothing was
   * asked (the day changed since the preview) – it goes back at once.
   */
  onParallel?: (id: string, target: string) => BlockSpan | false
  /**
   * D720: what the block `id` grabbed by the right half of its tile and dropped onto block `target` would do – they swap places (the words and where `id`
   * will stand); null – `target` takes no swap (the drag stays a move, or D492's drop onto its right part). Asked while the pointer is over another tile.
   * With `onSwap` – the gesture of the right half; left out – a tile has no halves (the wizard's axis).
   */
  swapPreview?: (id: string, target: string) => SwapHint | null
  /** D720: the swap let go – the span `id` is held at until the day shows it, or false when nothing was asked (it goes back at once). */
  onSwap?: (id: string, target: string) => BlockSpan | false
  /**
   * D513: a movable block dragged by its body and let go with Ctrl held – its copy at that start (logical minute); the block stays.
   * While Ctrl is held the preview (`pushPreview` with `copy`) is what the copy pushes apart and, under `COPY_SPAN_ID`, where the copy
   * will stand (none – under the pointer); the block itself is never drawn pushed (a copy never changes it). Left out – Ctrl changes nothing.
   */
  onCopy?: (id: string, startMin: number) => void
  /** D531: the drag of a selected block of a selection of two and more moves (with Ctrl – copies) the group; left out – every drag is one block's. */
  groupDrag?: TimelineGroupDrag
  /** D1117: a block's body dragged with Shift held takes the rest of the day; left out – Shift changes nothing. */
  restDrag?: TimelineRestDrag
  /**
   * A block's end waiting for a confirmation (D365: a running block's extension past the boundary): the block is drawn
   * down to `endMin` (its added part dashed), `node` – „Potwierdź · Anuluj” – stands at that edge. Gone: the block is at its end.
   */
  attached?: { id: string; endMin: number; seq: number; node: ReactNode } | null
  /**
   * Files or a link from outside the window dropped on a tile that has `attach` (D410): the block's id and the transfer. The tile
   * is lit while they are over it; the gestures of the axis (the drag of a block, the edges, a new block) are pointer ones and stay as they were.
   */
  onAttachDrop?: (id: string, dt: DataTransfer) => void
  /** The block's own cost set in the window of its tile (D501), or null – the category's again; left out – the cost is only told. */
  onCosts?: (id: string, costs: Costs | null, ask: CostAsk) => void | Promise<SaveAnswer>
  /** D648: „Nie licz do energii” of a tile's block not begun, in the window of its cost (left out – no row). */
  onNoEnergy?: (id: string, on: boolean, ask: CostAsk) => void | Promise<SaveAnswer>
  /** D1055 (T6016): a click on a tile's note of its start by itself (`TimelineItem.selfStart`) – „Nie zaczynaj”, or its „Cofnij” once taken off; left out – the note is only told. */
  onSelfStart?: (id: string, skipped: boolean) => void
  /** D640, D649: the source of a tile's block's cost – „Zapisz na stałe w <źródło>” in its window (undefined – none: no button). */
  costSource?: (id: string) => TileSource | undefined
  /** D735 p. 3: what „Pokaż na skali” in the window of a tile's cost opens for (undefined – none: no button). */
  costScale?: (id: string) => OnScaleOpen | undefined
  /** D656: the words of the mark „zmieniony” of a tile (its cost or length is not its source's); undefined – no mark. Counted by the screen once per render of the day. */
  costChanged?: (id: string) => string | undefined
  /** N19: the lowest energy before and with the change a drag, an edge or the window of a tile's cost has not written yet – said beside it. */
  energyTrial?: TimelineTrial
  /** An action under the words of a tile's reserve hint (N20 – a slot; N3 puts „Wstaw regenerację tutaj” there); left out – the hint only tells. */
  reserveAction?: (id: string, cause: ReserveCause) => ReactNode
  /**
   * The name changed in place (N9, `useTileRename`): a double click on a tile's name starts it, the field stands over the tile's name row while
   * `rename.active` is the tile's id. Left out – a tile's name is only told (the wizard's axis).
   */
  rename?: TimelineRename
  /** The span a sprawa dragged from outside the axis would take (D384) – drawn as a band while it is held; null – none. */
  ghost?: BlockSpan | null
  /** The new block not saved yet (D466): a dashed tile with its hours; null – none. The axis widens to hold it. */
  draft?: DraftTile | null
  /** The range shown (logical minutes); the blocks and lines widen it. */
  from: number
  to: number
  /** The phone's „Dziś” (D883): the lanes of the energy in its panel with a handle, or in its place what is left of it put away. */
  energyPanel?: (lanes: ReactNode) => ReactNode
  /** D1032: the lanes of the energy beside the axis (1.24) – „Dziś” draws them only with „Pasy energii przy osi” on; left out – drawn whenever there is energy. */
  lanes?: boolean
  /** D1030 (T5710): the block running in front now – its tile on the accent's soft ground, ringed in the accent; null – none. */
  current?: string | null
  /**
   * D1031 (T5715–T5717, „Dziś”): the pointer read for the bands B+ – a computer's mouse over the axis (`onMove` with the minute under it on the 5-min grid and the
   * block under it; null – it left, a press, a drag or a new block's range) and a finger held still on a tile of the phone (that block, `held`, until the press
   * ends or the block moves); `line` – what stands across the axis there (the screen resolves the moment: the block's end or the minute). Nothing of the axis'
   * gestures changes: it only listens.
   */
  cursor?: { onMove: (at: AxisPointer | null) => void; line?: (y: (min: number) => number) => ReactNode }
  /** D1114: the past corrected here – the edges of the blocks gone by and the gaps „co tu było?”; left out (the templates, the wizard) – none. */
  past?: TimelinePast
  /**
   * D973, D978 (the phone's „Dziś” only): the tiles with the name first – no hour on a tile (the axis says it; the hours from 80 min), the name over the whole
   * width and in two lines from about 45 min, the cost of a tall tile as four small bars, a block of 15 min at least 16 px high; D1020: blocks that overlap are one
   * group tile „N naraz · od–do” with a row for each (D1022: a row is its block's tile), or – the rows do not fit – the front block's tile and a strip that opens the
   * sheet of the others (`phoneGroups`); the line „teraz” says its hour in the column of hours; the letters over the lanes open the legend. Left out – the tiles as
   * ever (a computer, the templates).
   */
  phone?: boolean
  /**
   * D1020, D1025 (the phone's groups): the blocks running now – their rows say „trwa” – and those running in the background of the group in front (`toFront`): their
   * row and their line of the sheet have „Na pierwszy plan” (`onFront`). Left out – nothing said of what runs.
   */
  runs?: { running: (id: string) => boolean; toFront: (id: string) => boolean; onFront: (id: string) => void }
  /**
   * D1011 (UX-PC-17, „Dziś” of a computer): the axis is one stop of Tab (roving tabindex: 0 for the selected tile, else the one running, else the first from now, else the first;
   * `tabStopOf`) and ↑ / ↓ on a focused tile go to the previous / next block by the start – the focus and the selection together (`onSelect`, as a click). Left out – every tile a stop.
   */
  arrowKeys?: boolean
  'data-testid'?: string
}) {
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  // TEL6: the phone's touch – a tap is a click, a finger held still grabs a block (then drags it, or let go opens its menu), a finger moved scrolls.
  const compact = useCompact()
  const press = usePressGesture(compact)
  // D1031: the listener of the pointer for the bands B+ – the handlers of a press read the current one.
  const cursorRef = useRef(cursor)
  cursorRef.current = cursor
  // The axis gone (another screen, another day) – no pointer is over it any more.
  useEffect(() => () => cursorRef.current?.onMove(null), [])
  // D898: the scale of the axis (66 px an hour; the phone's „Gęsta” – 44) and the tighter tiles of „Gęsta” – the one scale of the tiles, the drags and the drops.
  const ppm = usePpm()
  const dense = useDense()
  const minH = phone ? PHONE_MIN_H : MIN_H
  // TEL6: „Kopiuj” of a grab – the phone's Ctrl (D513): the ref for the handlers, the state for the switch.
  const touchCopy = useRef(false)
  const [copySwitch, setCopySwitch] = useState(false)
  // The block being dragged (the ref for the handlers, the state for drawing).
  const dragRef = useRef<Drag | null>(null)
  const [drag, setDragState] = useState<Drag | null>(null)
  const setDrag = (d: Drag | null) => {
    dragRef.current = d
    setDragState(d)
  }
  // The click that ends a drag selects nothing.
  const dropped = useRef(false)
  // D531 (T1764): the click after a group's drag ended by Esc is no click either – to it, or to the next press (whatever comes first).
  const escaped = useRef<(() => void) | null>(null)
  useEffect(() => () => escaped.current?.(), [])
  const muteAfterEscape = () => {
    escaped.current?.()
    let timer: ReturnType<typeof setTimeout> | null = null
    const off = () => {
      window.removeEventListener('pointerdown', off, true)
      window.removeEventListener('pointerup', release, true)
      window.removeEventListener('lostpointercapture', release, true)
      if (timer) clearTimeout(timer)
      escaped.current = null
    }
    // T1777: the click of this press comes right after its release – the mute ends after it, also when the release is outside the window (no
    // click comes) or the capture is lost; the next press ends it too.
    const release = () => {
      timer ??= setTimeout(off, 0)
    }
    window.addEventListener('pointerdown', off, true)
    window.addEventListener('pointerup', release, true)
    window.addEventListener('lostpointercapture', release, true)
    escaped.current = off
  }
  // Where the last press on a tile went down (a click that is far from it ends a drag – D527).
  const pressed = useRef<{ x: number; y: number } | null>(null)
  // The tile a file or a link is dragged over (D410).
  const [dropOver, setDropOver] = useState<string | null>(null)
  // A dropped block stands at its new start until the day's items bring it there (the edit read back).
  useEffect(() => {
    const d = dragRef.current
    if (d?.dropped && dropSettled(items, { ...d, exactEnd: d.exact ? d.end : undefined })) setDrag(null)
  }, [items])
  // A running block's end waiting for „Potwierdź · Anuluj”: the block is drawn there by `attached`, the hold is over.
  // (`seq` counts the waits: a second drop to the same end is a new wait.)
  const waitingSeq = attached?.seq
  useEffect(() => {
    const d = dragRef.current
    if (d && attached && holdEnds(d, attached)) setDrag(null)
  }, [waitingSeq])
  // Let go anywhere (the block drawn anew in another column loses the pointer): the drag ends without a move.
  const holding = drag != null && !drag.dropped
  // Whether this axis has the energy on trial (the handler of Esc reads it – it is set up once for a hold).
  const trialOn = useRef(false)
  trialOn.current = energyTrial != null
  useEffect(() => {
    if (!holding) return
    const end = (e: PointerEvent) => {
      const d = dragRef.current
      if (d && !d.dropped && d.pointer === e.pointerId) setDrag(null)
    }
    // D513: Ctrl pressed or let go while the body is held (no move of the pointer) – the copy is shown or goes. D1117: Shift the same – the rest of the day.
    const key = (e: KeyboardEvent) => {
      const d = dragRef.current
      if ((e.key !== 'Control' && e.key !== 'Shift') || !d || d.dropped) return
      const copy = copyOn(d, e)
      const rest = restOnRef.current(d, e)
      // D720 (T3464): Ctrl let go over the block it was held over – the swap there again, from where the pointer stands (no move of it needed).
      const at = lastAt.current
      const again = !copy && !rest && d.moved && d.edge == null && !d.group && at != null
      const swapWith = copy || rest ? null : again && d.grabRight ? swapAtRef.current(d.id, at.x, at.y) : d.swapWith
      // T3469: the same for D492's drop onto a block (grabbed by the left half).
      const onto = copy || rest ? null : again && !d.grabRight ? ontoAtRef.current(d.id, at.x, at.y) : d.onto
      if (copy !== d.copy || rest !== d.rest) setDrag({ ...d, copy, rest, onto, swapWith })
    }
    // D531 (T1764): Esc while a group is held – moved or not yet past the 4 px – ends its gesture with nothing changed; it is the drag's alone
    // (heard first, in the capture phase): it never clears the selection under it, and the click after it is muted. N19 (T2581): the same for a block
    // or an edge once it has moved (as in „Tydzień”), on the axis that says the energy on trial („Dziś”: `energyTrial`; „Szablony” – as before) – the caption
    // goes with it, nothing is written.
    const escape = (e: KeyboardEvent) => {
      const d = dragRef.current
      if (e.key !== 'Escape' || !d || d.dropped || !(d.group || (d.moved && (trialOn.current || d.past)))) return
      e.preventDefault()
      e.stopPropagation()
      setDrag(null)
      muteAfterEscape()
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('keydown', escape, true)
    }
  }, [holding])
  // The range of the axis (and so the place a click or a drag creates a block in) is that of ALL the day's blocks, the hidden ones too
  // (D427): hiding a calendar never moves the hours.
  const span = [...(extent ?? items), ...(draft ? [draft] : [])]
  const lo = Math.floor(Math.min(from, ...span.map((i) => i.startMin), ...markers.map((m) => m.at)) / 60) * 60
  const hi = Math.ceil(Math.max(to, ...span.map((i) => i.endMin), ...markers.map((m) => m.at)) / 60) * 60
  // The line „teraz” of the axis: the lanes stand its numbers on it and draw it in its colour (D500).
  const nowMarker = markers.find((m) => m.now)
  // D1011: the tile that is the axis' stop of Tab (none without `arrowKeys`: every tile stays one). 1.61.0-DW.3: while the focus is in a tile (the tile or its cost) it
  // stays the stop with no selection too (Esc of the panel clears it) – Tab goes on to its cost; the focus out of the tiles – the stop by the rule again.
  const [focusedTile, setFocusedTile] = useState<string | null>(null)
  const stopId = arrowKeys ? tabStopOf(items, selected, nowMarker?.at ?? null, focusedTile) : null
  const tileIdOf = (t: EventTarget | null): string | null => (t instanceof Element ? (t.closest('[data-tile-id]')?.getAttribute('data-tile-id') ?? null) : null)
  const focusStop = arrowKeys
    ? {
        onFocus: (e: ReactFocusEvent<HTMLElement>) => setFocusedTile(tileIdOf(e.target)),
        onBlur: (e: ReactFocusEvent<HTMLElement>) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusedTile(null)
        }
      }
    : {}
  // D1011: a bare ↑ / ↓ on a focused tile – the neighbour in the order of the start gets the focus and the selection (the panel follows). Not in a field, with a dialog open, while a block is dragged.
  const arrowTo = (e: ReactKeyboardEvent<HTMLElement>, id: string) => {
    const step = axisKeyStep(e)
    if (step === 0 || e.defaultPrevented || e.target !== e.currentTarget || dragRef.current || modalOpen() || isEditable(e.target)) return
    const to = arrowTarget(items, id, step)
    if (to == null) return
    e.preventDefault()
    e.currentTarget.closest('[data-axis]')?.querySelector<HTMLElement>(`[data-tile-id="${CSS.escape(to)}"]`)?.focus()
    onSelect(to, { ctrl: false, shift: false })
  }
  // D366: a click on a gap (or in the column of hours) creates a block on the quarter, a drag one with its start and end;
  // with `clickCreates` off (D496, „Dziś”) a bare click makes nothing – only a drag does.
  const grid = useGridCreate({
    lo,
    hi,
    ppm,
    flatMin: DEFAULT_NEW_BLOCK_MIN,
    onClick: (min, _rect, column) => {
      const quarter = Math.round(min / 15) * 15
      // D952, D953 b: the column of hours (both) and the phone's axis offer „+ Blok” first – a computer's bare click of the axis stays nothing (D496).
      const hours = column === hoursEl.current
      // D1114: an empty stretch gone by asks „co tu było?” – on the axis (its hours still offer „+ Blok”).
      const gap = hours ? undefined : past?.gaps.find((g) => min >= g.startMin && min < g.endMin)
      if (gap) return past!.onGap(gap, column.querySelector(`[data-gap="${gap.startMin}"]`))
      if (offer && (offer.axis || hours)) return setOfferAt({ min: quarter, hours, scope: offer.scope ?? '' })
      if (clickCreates) onCreate?.(quarter)
    },
    onRange: (r) => onCreate?.(r.startMin, r.endMin - r.startMin)
  })
  const gridBind: Partial<typeof grid.bind> = onCreate ? grid.bind : {}
  /**
   * D1031 (T5715): the mouse over the axis – the minute under it on the 5-min grid (within the axis) and the tile under it (`data-tile-id`); a press held, a block
   * held or a new block's range – none (the bands go back to now while the axis is being changed). A finger says nothing here (the phone – a held tile, T5718).
   */
  const cursorOf = (axis: HTMLElement, clientY: number, target: EventTarget | null): AxisPointer | null => {
    // T5859: what is under the pointer must be in the axis' own DOM – an event of a portal (the cost's window, `fixed` over the axis) bubbles here through
    // React's tree; the bands over the axis (T5717) are not the axis either.
    if (!(target instanceof Node) || !axis.contains(target)) return null
    const minute = Math.round((lo + (clientY - axis.getBoundingClientRect().top) / ppm) / CURSOR_STEP_MIN) * CURSOR_STEP_MIN
    const tile = target instanceof Element ? target.closest<HTMLElement>('[data-tile-id]') : null
    return { minute: Math.min(hi, Math.max(lo, minute)), blockId: tile?.dataset.tileId ?? null }
  }
  // T5858: where the mouse last read the axis (the screen's coordinates) – a scroll under a resting mouse sends no move (Chromium), so it reads the axis there again.
  const axisEl = useRef<HTMLDivElement>(null)
  const lastPointer = useRef<{ x: number; y: number } | null>(null)
  const pointerOver = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!cursor || e.pointerType === 'touch') return
    lastPointer.current = null
    if (e.buttons !== 0 || dragRef.current || grid.range) return cursor.onMove(null)
    const at = cursorOf(e.currentTarget, e.clientY, e.target)
    if (at) lastPointer.current = { x: e.clientX, y: e.clientY }
    cursor.onMove(at)
  }
  const cursorOn = cursor != null
  useEffect(() => {
    if (!cursorOn) return
    const reread = () => {
      const p = lastPointer.current
      const axis = axisEl.current
      if (!p || !axis || dragRef.current) return
      const at = cursorOf(axis, p.y, typeof document.elementFromPoint === 'function' ? document.elementFromPoint(p.x, p.y) : null)
      if (!at) lastPointer.current = null
      cursorRef.current?.onMove(at)
    }
    window.addEventListener('scroll', reread, true)
    return () => window.removeEventListener('scroll', reread, true)
    // `cursorOf` reads `lo`, `hi` and `ppm` of the render it was made in – a new axis gives a new listener.
  }, [cursorOn, lo, hi, ppm])
  // D952, D953 b: the quarter „+ Blok” stands at (null – none); a press anywhere but on it, a scroll (also of the phone's page) or Esc hides it.
  const hoursEl = useRef<HTMLDivElement>(null)
  // T5287: it belongs to the axis it was shown on (`offer.scope` – the day) – never brought back by the offer given back (after „Zaznacz”) or another day.
  const [offerAt, setOfferAt] = useState<{ min: number; hours: boolean; scope: string } | null>(null)
  const offered = offer != null && offerAt != null && offerAt.scope === (offer.scope ?? '')
  const offerOn = offer != null
  useEffect(() => {
    if (!offerOn) setOfferAt(null)
  }, [offerOn])
  useEffect(() => {
    if (!offered) return
    const hide = (e: Event) => {
      if (e.type === 'pointerdown' && e.target instanceof Element && e.target.closest(OFFER)) return
      setOfferAt(null)
    }
    document.addEventListener('pointerdown', hide, true)
    window.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('scroll', hide, true)
    }
  }, [offered])
  useEscapeLayer(offered, () => setOfferAt(null))
  // N20: the hint of the tile that is a cause (one at a time) – opens under the pointer on it, never while a block is held.
  const reserveHint = useReserveHint((key) => items.find((x) => x.id === key)?.reserve != null)
  const y = (min: number) => (min - lo) * ppm
  const height = (hi - lo) * ppm

  const hours: number[] = []
  for (let h = lo; h <= hi; h += 60) hours.push(h)

  // D367: where the blocks the dragged one pushes apart would stand – while it is held, and after the drop until the day
  // shows it (the hold); counted once for each place of the drag on the day shown (`items`), not on every render.
  const previewOf = useRef(pushPreview)
  previewOf.current = pushPreview
  // D492: the drop onto another block – counted once for each block the dragged one is over during one drag on one count of
  // the day (`items`), not on every move of the pointer (a full count of the day and its push each time).
  const hints = useRef<{ items: TimelineItem[]; id: string; of: Map<string, ParallelHint | null> } | null>(null)
  const hintOf = (id: string, target: string): ParallelHint | null => {
    if (!parallelPreview) return null
    if (hints.current?.items !== items || hints.current.id !== id) hints.current = { items, id, of: new Map() }
    const of = hints.current.of
    if (!of.has(target)) of.set(target, parallelPreview(id, target))
    return of.get(target) ?? null
  }
  // D720: the swap with another block – counted once for each block the dragged one is over during one drag on one count of the day. While it is
  // held the dragged block stays under the pointer and the target where it stands (ringed, T3455): drawn at its new place it would leave the pointer.
  const swaps = useRef<{ items: TimelineItem[]; id: string; of: Map<string, SwapHint | null> } | null>(null)
  const swapHintOf = (id: string, target: string): SwapHint | null => {
    if (!swapPreview) return null
    if (swaps.current?.items !== items || swaps.current.id !== id) swaps.current = { items, id, of: new Map() }
    const of = swaps.current.of
    if (!of.has(target)) of.set(target, swapPreview(id, target))
    return of.get(target) ?? null
  }
  const swapsOn = !!swapPreview && !!onSwap
  // D720 (T3464): where the pointer of a held block last was – Ctrl let go without a move counts the swap there.
  const lastAt = useRef<{ x: number; y: number } | null>(null)
  // D720 p. 5: the tile whose right half the pointer is over (no block held) – its cursor „⇄”.
  const [swapOver, setSwapOver] = useState<string | null>(null)
  // Kept after the drop until the day shows it (the hold): the pushed blocks stay drawn where the drop puts them.
  const onto = drag?.moved ? drag.onto : null
  const swapWith = drag?.moved ? drag.swapWith : null
  const swapHint = drag && swapWith ? swapHintOf(drag.id, swapWith) : null
  const hint = drag && onto ? hintOf(drag.id, onto) : null
  const pushKey = drag?.moved && pushPreview && !drag.past && !drag.onto && !drag.swapWith && !drag.group && !drag.rest ? `${drag.id}|${drag.edge ?? ''}|${drag.start}|${drag.end}|${drag.from}|${drag.fromEnd}|${drag.copy}` : null
  const pushedByMove = useMemo(
    () => (pushKey && drag ? (previewOf.current?.(drag.id, { startMin: drag.start, endMin: drag.end }, drag.edge, { startMin: drag.from, endMin: drag.fromEnd }, drag.copy) ?? null) : null),
    // The drag's place is in the key; a new count of the day brings new items.
    [pushKey, items]
  )
  // D531: a group – every selected block at its new place and what they push apart, counted once for each place of the drag; once let go it
  // stays as it was (the day counted again after the save would move it a second time) until the day shows the drop.
  const groupOf = useRef(groupDrag)
  groupOf.current = groupDrag
  const groupLast = useRef<{ key: string; preview: DragPreview | RestDragPreview | null } | null>(null)
  // D1117: the rest of the day held with Shift goes the way of a group – its own preview and its own drop.
  const restOf = useRef(restDrag)
  restOf.current = restDrag
  const groupKeyOf = (d: Pick<Drag, 'id' | 'start' | 'from' | 'rest'>, copy: boolean) => `${d.id}|${d.start - d.from}|${copy}|${d.rest}`
  /** The preview of the group (D1117: of the rest of the day) at the drag's place `d` (counted once for each place – the last one kept). */
  const groupPreviewAt = (d: Pick<Drag, 'id' | 'start' | 'from' | 'rest'>, copy: boolean): DragPreview | RestDragPreview | null => {
    const key = groupKeyOf(d, copy)
    const by = d.start - d.from
    if (groupLast.current?.key !== key) groupLast.current = { key, preview: (d.rest ? restOf.current?.preview(d.id, by) : groupOf.current?.preview(d.id, by, copy)) ?? null }
    return groupLast.current.preview
  }
  const groupKey = drag?.moved && (drag.group || drag.rest) ? groupKeyOf(drag, drag.copy) : null
  const groupShown = useMemo(
    () => {
      if (!groupKey || !drag) return (groupLast.current = null)
      if (drag.dropped) return groupLast.current?.preview ?? null
      return groupPreviewAt(drag, drag.copy)
    },
    // The drag's place is in the key; a new count of the day brings new items – not once it is let go.
    [groupKey, drag?.dropped ? null : items]
  )
  // D1117: how many blocks go with the one held with Shift, and how far.
  const restShown = drag?.rest && groupShown ? (groupShown as RestDragPreview) : null
  const groupPushed = useMemo(() => (groupShown ? new Map([...groupShown.pushed, ...groupShown.moved]) : null), [groupShown])
  const pushed = onto ? (hint?.pushed ?? null) : drag?.group || drag?.rest ? groupPushed : pushedByMove
  // Where the dragged block is drawn: under the pointer, where it will stand (`pushPreview` with its own id), or beside the
  // block it is dropped onto (D492).
  const dragShown: BlockSpan | null = drag ? shownSpan(drag, hint, pushed) : null
  // N19: the lowest energy of the day before the change the drag (or the edge) would write and with it – counted off the pointer's path (`useTrialLowest`);
  // once it is let go (or Esc) there is no trial: the caption goes at once.
  const trying = drag?.moved && !drag.dropped && !drag.past && energyTrial ? drag : null
  // A drop that writes nothing (back at its own place, a group moved by no minutes, a drop onto a block of its own group) has no trial: no caption. A drop
  // onto a block writes its place beside it (`alongside`) even where the block stands now – only the block's own group (`hint.same`) is nothing.
  // D720: a swap always writes both blocks.
  const stays = trying != null && dragShown != null && !trying.swapWith && (trying.group || trying.rest ? trying.start === trying.from : trying.onto ? hint?.same === true : staysPut(dragShown, trying))
  const tried = useTrialLowest(
    energyTrial?.day ?? null,
    trying && energyTrial && !stays
      ? energyTrial.drag({ id: trying.id, edge: trying.edge, span: { startMin: trying.start, endMin: trying.end }, shown: { startMin: trying.from, endMin: trying.fromEnd }, copy: trying.copy, onto: trying.onto, swap: trying.swapWith, group: trying.group, rest: trying.rest, minutes: trying.start - trying.from })
      : null
  )

  // D513: a copy being dragged – the block stays at its place among the others (a copy never changes it: never drawn pushed), a
  // dashed tile of the copy goes with the pointer (D531: of every copy of the group, where it will stand).
  const copying = drag != null && drag.moved && drag.copy
  const groupCopies = copying && drag.group ? (groupShown?.copies ?? null) : null
  /** Where a tile is drawn now: dragged, pushed apart by the drag, waiting for a confirmation of its end, or at its place. */
  const spanOf = (i: TimelineItem) => {
    const dragged = drag?.id === i.id && drag.moved && !drag.copy
    const pushedTo = dragged || (copying && drag.id === i.id) ? undefined : pushed?.get(i.id)
    // Waiting for a confirmation (and not being dragged again): at the end it asks for.
    const waiting = !dragged && attached?.id === i.id
    const start = dragged ? dragShown!.startMin : pushedTo ? pushedTo.startMin : i.startMin
    const end = dragged ? dragShown!.endMin : waiting ? attached.endMin : pushedTo ? pushedTo.endMin : i.endMin
    return { dragged, pushedTo, waiting, start, end }
  }
  // D476: tiles that overlap where they are drawn stand side by side (a tile at least `MIN_H` high).
  // The dragged one is not among them: the tiles under it keep their places while it is held (the one it would be dropped onto
  // stays under the pointer); it is drawn over the whole column, or – dropped onto a block (D492) – in the right half of it.
  const laid = items
    .filter((i) => !(drag?.moved && !drag.copy && drag.id === i.id))
    .map((i) => {
      const s = spanOf(i)
      return { id: i.id, startMin: s.start, endMin: s.end, background: i.background }
    })
  // D1020, D1023: the phone's „Dziś” – blocks that run at once (`mostAtOnce` ≥ 2) and overlap where they are drawn are one group: its tile with a row for each, or –
  // the rows do not fit – the front block's tile and the strip of the others. T5644: once a held block moves (its body – alone, a selection – D531 –, a copy –
  // or an edge) there are no groups till it is let go or Esc: every tile stands in its lane (`tileLanes` with the phone's least
  // height, as on a computer) at the place the drag shows – pushed apart, the selection at its new place, a drop onto a tile (D492) as on a computer. T5641: out of
  // such a drag the tiles in no group stand side by side only where they overlap as drawn.
  const groups: PhoneGroups | null = phone && !drag?.moved ? phoneGroups(laid, { ppm, minMin: minH / ppm }) : null
  const lanes: ReadonlyMap<string, TileLane> = groups ? tileLanes(laid.filter((s) => !groups.byId.has(s.id)), minH / ppm) : tileLanes(laid, minH / ppm)
  // D1020: the group whose sheet is open (by its front block). Its group gone – the sheet is closed for good (T5645): it never opens again by itself.
  const [sheetOf, setSheetOf] = useState<string | null>(null)
  const sheetGroup = sheetOf != null ? (groups?.byId.get(sheetOf) ?? null) : null
  const sheetGone = sheetOf != null && sheetGroup == null
  useEffect(() => {
    if (sheetGone) setSheetOf(null)
  }, [sheetGone])
  // T5648: the field of a group row's rename over its name – one line or two, read off the row once it is drawn (before the paint).
  const renamingRow = rename?.active != null && groups?.byId.get(rename.active)?.fits ? rename.active : null
  const renamingTitle = renamingRow != null ? items.find((x) => x.id === renamingRow)?.title : undefined
  const [rowName, setRowName] = useState<{ id: string; top: number; left: number; width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const el = renamingRow != null ? hoursEl.current?.parentElement?.querySelector<HTMLElement>(`[data-group-row][data-tile-id="${CSS.escape(renamingRow)}"] [data-tile-name]`) : null
    // From the row's outer edge: its border (the left one of the block's colour) and the name's place inside it.
    const box = el?.offsetParent instanceof HTMLElement ? el.offsetParent : null
    const next = el && renamingRow != null ? { id: renamingRow, top: (box?.clientTop ?? 0) + el.offsetTop, left: (box?.clientLeft ?? 0) + el.offsetLeft, width: el.offsetWidth, height: el.offsetHeight } : null
    setRowName((was) => (was?.id === next?.id && was?.top === next?.top && was?.left === next?.left && was?.width === next?.width && was?.height === next?.height ? was : next))
  }, [renamingRow, renamingTitle, ppm])
  const draggedLane = (id: string) => (onto && drag?.id === id ? { lane: 1, lanes: 2 } : drag?.moved && !drag.copy && drag.id === id ? { lane: 0, lanes: 1 } : null)

  /** The tile under the pointer at (`x`, `y`) whose right part takes the dragged block `id` (D492), or null. */
  const ontoAt = (id: string, x: number, py: number): string | null => {
    const tile = parallelPreview ? tileAt(x, py, id) : null
    return tile && inParallelZone(x, py, tile.rect) && hintOf(id, tile.id) ? tile.id : null
  }

  /** D720: the tile under the pointer at (`x`, `y`) that takes a swap with the dragged block `id` (any part of it), or null. */
  const swapAt = (id: string, x: number, py: number): string | null => {
    const tile = swapsOn ? tileAt(x, py, id) : null
    return tile && swapHintOf(id, tile.id) ? tile.id : null
  }
  // The handlers of a hold are set up once for it: they read this render's `swapAt` and `ontoAt` (its day, its previews).
  const swapAtRef = useRef(swapAt)
  swapAtRef.current = swapAt
  const ontoAtRef = useRef(ontoAt)
  ontoAtRef.current = ontoAt

  /** D513: the drag `d` makes a copy – Ctrl held (`e`: the last event of the pointer or of the key; a grab of the phone – its „Kopiuj”), the body dragged, a copy taken here. */
  const copyOn = (d: Drag, e: { ctrlKey: boolean }): boolean => (!!onCopy || d.group) && d.edge == null && (e.ctrlKey || (d.touch === true && touchCopy.current))
  /** D1117: the drag `d` takes the rest of the day – Shift held (`e`), the body dragged, no copy (Ctrl wins), a block that may take it. */
  const restOn = (d: Drag, e: { ctrlKey: boolean; shiftKey: boolean }): boolean => e.shiftKey && restDrag != null && d.edge == null && !d.touch && !copyOn(d, e) && restDrag.has(d.id)
  const restOnRef = useRef(restOn)
  restOnRef.current = restOn
  /**
   * The drag `d` with its pointer at (`x`, `py`), Ctrl and Shift held or not: the place it would take on the 5-min grid (the body, or an edge – D365), the block it is
   * over (D492; D720 – grabbed by the right half), the copy (D513). TEL6: a grab of the phone counts in what the view scrolled at its edge since the grab.
   */
  const dragMove = (d: Drag, x: number, py: number, keys: { ctrlKey: boolean; shiftKey: boolean }) => {
    lastAt.current = { x, y: py }
    const dy = py - d.y0 + (d.touch ? press.scrolled().y : 0)
    if (!d.moved && Math.abs(dy) < DRAG_FROM_PX) return
    // T5718: a held block that moves is no longer where its end was – the bands go back to now.
    if (d.touch && !d.moved) cursorRef.current?.onMove(null)
    const span: BlockSpan =
      d.edge === 'end'
        ? { startMin: d.from, endMin: draggedEnd(d.from, d.fromEnd, dy, d.limits, ppm) }
        : d.edge === 'top'
          ? { startMin: draggedTopStart(d.from, d.fromEnd, dy, ppm, d.limits), endMin: d.fromEnd }
          : (() => {
              const s = draggedStart(d.from, dy, ppm)
              return { startMin: s, endMin: d.fromEnd + s - d.from }
            })()
    // D492: the body over the right part of another tile – a drop onto it; with Ctrl held (D513) – a copy to the hour, never beside. D720: grabbed by
    // the right half – over any part of a tile that takes a swap the swap wins (D492 only where none is taken).
    const copy = copyOn(d, keys)
    const rest = restOn(d, keys)
    const swap = d.edge == null && !copy && !rest && !d.group && d.grabRight ? swapAt(d.id, x, py) : null
    // T3460: D492 only when grabbed by the left half – the right one over a block that takes no swap (one of its own group too) is a move to the hour.
    const over = !d.grabRight && d.edge == null && !copy && !rest && !d.group ? ontoAt(d.id, x, py) : null
    if (!d.moved || span.startMin !== d.start || span.endMin !== d.end || over !== d.onto || swap !== d.swapWith || copy !== d.copy || rest !== d.rest) setDrag({ ...d, moved: true, start: span.startMin, end: span.endMin, onto: over, swapWith: swap, copy, rest })
  }
  // The gesture's scroll at an edge comes from a frame, not an event of this render: it reads the current `dragMove`.
  const dragMoveRef = useRef(dragMove)
  dragMoveRef.current = dragMove
  /** TEL6: „Kopiuj” of a grab switched – the drop copies (or moves again); the ghost of the copy stands or goes at once (the finger need not move). */
  const switchCopy = (on: boolean) => {
    touchCopy.current = on
    setCopySwitch(on)
    const d = dragRef.current
    if (!d?.touch || d.dropped) return
    const copy = copyOn(d, { ctrlKey: false })
    const at = lastAt.current
    // As Ctrl let go (T3469): back to a move, the drop onto a block (D492) is counted again where the finger stands.
    const onto = copy ? null : d.moved && d.edge == null && !d.group && at != null ? ontoAt(d.id, at.x, at.y) : d.onto
    if (copy !== d.copy) setDrag({ ...d, copy, onto, swapWith: null })
  }
  /** D513: the copy where it would stand while it is held – a dashed tile with its name and hours (the block stays at its place); refused (`copyDenied`) – rose, said. */
  const copyGhost = (i: TimelineItem | undefined, at: BlockSpan) => {
    const denied = i ? (copyDenied?.(i.id, at.startMin) ?? null) : null
    return (
      i && (
      <div
        key={`copy-${i.id}`}
        data-of={i.id}
        className={cx('pointer-events-none absolute right-0 left-0 z-20 overflow-hidden rounded-lg border border-dashed px-1.5 text-left leading-tight', !denied && 'bg-panel')}
        style={{ top: y(at.startMin), height: Math.max(minH, (at.endMin - at.startMin) * ppm - 1), ...(denied ? { background: 'color-mix(in srgb, var(--color-rose) 12%, var(--color-panel))' } : {}), borderColor: denied ? 'var(--color-rose)' : categoryStrong(i.color, theme), borderLeftWidth: 4, borderLeftStyle: 'solid' }}
        data-testid="copy-ghost"
        data-start={at.startMin}
        data-end={at.endMin}
        data-denied={denied ? 'true' : undefined}
      >
        <div className="flex min-w-0 items-baseline gap-1.5 pt-0.5 text-[12px]">
          <span className="shrink-0 text-muted" aria-hidden="true">
            +
          </span>
          <span className="truncate text-fg">{i.title}</span>
        </div>
        <div className="num truncate text-[11px] text-muted">
          {logicalClock(at.startMin)}–{logicalClock(at.endMin)}
          {denied ? ` · ${denied}` : ''}
        </div>
      </div>
      )
    )
  }

  /** D706: a block gone by drags too (to now or later – `onMove` refuses the rest). */
  const draggableOf = (i: TimelineItem): boolean => !!onMove && (i.movable === true || i.ahead === true)

  /** D1114: the hours an edge of a block gone by gives – the other edge where the block has it (never as drawn). */
  const pastHoursOf = (i: TimelineItem, edge: DragEdge, at: BlockSpan): PastHours => (edge === 'top' ? { startMin: at.startMin, endMin: i.past!.endMin } : { startMin: i.past!.startMin, endMin: at.endMin })
  /** What bounds the edge `edge` of `i` when it is grabbed: of a block gone by – its past (D1114), else what the screen says of a running one (D365). */
  const limitsOf = (i: TimelineItem, edge: DragEdge | null): EdgeLimits =>
    edge == null
      ? {}
      : past && i.past
        ? { minStartMin: i.past.earliestStart, maxStartMin: i.past.latestStart, minEndMin: i.past.earliestEnd, maxEndMin: i.past.latestEnd }
        : ((edge === 'end' && i.resize === 'end' ? edgeLimits?.(i.id) : null) ?? {})

  /**
   * The handlers of a block's tile – and of its row in a group tile of the phone (D1022: a row is its block's tile: a tap opens it, a finger held grabs it –
   * then drags it, or let go opens its menu –, the right button its menu, a block dropped onto it stands beside it, D492). `edges` – the handles it has (a row
   * none: its length is in the panel, T5612); `picks` – D1114: on the phone its first tap picks a block gone by (its handles), the next one opens it.
   */
  const tileEvents = (i: TimelineItem, edges: { top: boolean; end: boolean }, picks = false) => {
    const draggable = draggableOf(i)
    // Two quick taps of it are „pick” and „open”, never the name in place.
    const tapped = picks && i.past != null && past?.onPick != null
    const topEdge = edges.top
    const endEdge = edges.end
    const menu = onContext ? menuBind((at) => onContext(i.id, at)) : undefined
    return {
      onClick: (e: ReactMouseEvent<HTMLElement>) => {
        e.stopPropagation()
        if (dropped.current) {
          dropped.current = false
          return
        }
        // A click of the keyboard (no pointer) is never muted.
        if (escaped.current && e.detail > 0) {
          escaped.current()
          return
        }
        // D527: a press that moved this far is a drag, not a click – also on a tile that cannot be dragged (it has no drag to say so); a click of the
        // keyboard (no pointer) is always one.
        const from = pressed.current
        pressed.current = null
        if (from && e.detail > 0 && Math.hypot(e.clientX - from.x, e.clientY - from.y) >= DRAG_FROM_PX) return
        // N9: the second click of a double click on the name only renames (its first click opened the block already).
        if (!tapped && e.detail >= 2 && !e.ctrlKey && !e.shiftKey && rename?.info(i.id) && onTileName(e, e.currentTarget)) return
        if (tapped && past!.picked !== i.id) return past!.onPick!(i.id)
        onSelect(i.id, { ctrl: e.ctrlKey, shift: e.shiftKey })
      },
      // N9: a double click on the name – the name in place (`rename`); anywhere else on the tile nothing.
      onDoubleClick: (e: ReactMouseEvent<HTMLElement>) => {
        if (tapped || e.ctrlKey || e.shiftKey || !rename?.info(i.id) || !onTileName(e, e.currentTarget)) return
        e.stopPropagation()
        rename.start(i.id)
      },
      // D528: the right button and the menu key open the menu of the selection (the screen puts this block into it first).
      ...(menu ? { onContextMenu: menu.onContextMenu } : {}),
      // N20: the hint of a tile that is a cause (its pointer, focus and Tab) – the key handler of the menu goes on through it.
      ...reserveTileProps(reserveHint, i.id, i.reserve, () => !!dragRef.current, arrowKeys ? (e) => (menu?.onKeyDown(e), arrowTo(e, i.id)) : menu?.onKeyDown),
      // D1011: the axis is one stop of Tab – the tile that is not the stop is reached by the arrows.
      tabIndex: arrowKeys && stopId !== i.id ? -1 : undefined,
      // D305: the left button drags a movable block from where it is shown; its start goes on the 5-min grid. D365: from
      // an edge's handle the edge goes (never both at once), a block with no handle under the pointer is moved as before.
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (e.button !== 0) return
        // TEL6: a finger on the phone – the press gesture: held still it grabs the block (the body, or an edge's zone of 24 px), let go then – the
        // menu of the right button; moved before that – the browser scrolls (nothing moves). The mouse, and every computer, below as before.
        if (compact && e.pointerType === 'touch') {
          pressed.current = { x: e.clientX, y: e.clientY }
          if (i.reserve) reserveHint.hide(true)
          const el = e.currentTarget
          const rect = el.getBoundingClientRect()
          const edge = touchEdgeAt(e.clientY - rect.top, rect.height, { top: topEdge, end: endEdge }, dense ? TOUCH_EDGE_DENSE_PX : undefined)
          const grabs = edge != null || draggable
          if (!grabs && !onContext) return
          const pointer = e.pointerId
          press.start(e, {
            el,
            axes: 'y',
            onHold: (at) => {
              // D1031 (T5718): the bands B+ show the state at the end of the held block for as long as it is held – only told, the hold goes on below as ever.
              cursorRef.current?.onMove({ minute: i.endMin, blockId: i.id, held: true })
              // Nothing to grab (a block that does not move, a zone of no edge): the hold stays a hold – its release is the menu.
              if (!grabs) return false
              try {
                el.setPointerCapture(pointer)
              } catch {
                // A pointer the browser no longer has: its moves still come to the tile (a touch is captured by its target).
              }
              dropped.current = false
              touchCopy.current = false
              setCopySwitch(false)
              const limits = limitsOf(i, edge)
              const group = edge == null && !!groupDrag?.has(i.id)
              setDrag({ id: i.id, pointer, y0: at.y, edge, from: i.startMin, fromEnd: i.endMin, start: i.startMin, end: i.endMin, limits, exact: edge === 'end' && i.movable !== true, moved: false, dropped: false, onto: null, copy: false, group, rest: false, grabRight: false, swapWith: null, touch: true })
              return true
            },
            ...(onContext
              ? {
                  onMenu: (at: { x: number; y: number }) => {
                    const d = dragRef.current
                    if (d?.touch && d.id === i.id && !d.moved) setDrag(null)
                    onContext(i.id, at)
                  }
                }
              : {}),
            onScroll: () => {
              const d = dragRef.current
              const at = lastAt.current
              if (d?.touch && !d.dropped && at) dragMoveRef.current(d, at.x, at.y, { ctrlKey: false, shiftKey: false })
            },
            // The press cancelled (the browser took the touch, the tile gone from the page – its release never comes here): the grab with it.
            onEnd: (how) => {
              // T5718: the hold is over however it ended (the menu, a drop, a scroll, a cancel) – the bands go back to now.
              cursorRef.current?.onMove(null)
              const d = dragRef.current
              if (how === 'cancel' && d?.touch && d.pointer === pointer && !d.dropped) setDrag(null)
            }
          })
          return
        }
        pressed.current = { x: e.clientX, y: e.clientY }
        if (swapOver != null) setSwapOver(null)
        if (i.reserve) reserveHint.hide(true)
        const at = (e.target as HTMLElement).dataset.edge
        const edge: DragEdge | null = at === 'top' && topEdge ? 'top' : at === 'end' && endEdge ? 'end' : null
        if (edge == null && !draggable) return
        dropped.current = false
        e.currentTarget.setPointerCapture(e.pointerId)
        const limits = limitsOf(i, edge)
        const ofPast = edge != null && past != null && i.past != null
        const group = edge == null && !!groupDrag?.has(i.id)
        // D720: the body grabbed by the right half of the tile (never a group's – D531) – a swap when dropped onto a block that takes it.
        const grabRight = swapsOn && edge == null && !group && grabHalf(e.clientX, e.currentTarget.getBoundingClientRect()) === 'right'
        setDrag({ id: i.id, pointer: e.pointerId, y0: e.clientY, edge, from: i.startMin, fromEnd: i.endMin, start: i.startMin, end: i.endMin, limits, exact: edge === 'end' && i.movable !== true && !ofPast, ...(ofPast ? { past: true as const } : {}), moved: false, dropped: false, onto: null, copy: (!!onCopy || group) && edge == null && e.ctrlKey, group, rest: false, grabRight, swapWith: null })
      },
      onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
        const d = dragRef.current
        // D720 p. 5: no block held – the cursor „⇄” over the right half of a tile that may be dragged (on the phone a finger has no cursor; a computer's
        // touch screen as before).
        if (!d && swapsOn && !(compact && e.pointerType === 'touch')) {
          // T3462: never over a block of a selection of two and more (its drag is the group's, D531).
          const right = draggable && !groupDrag?.has(i.id) && grabHalf(e.clientX, e.currentTarget.getBoundingClientRect()) === 'right'
          if (right ? swapOver !== i.id : swapOver === i.id) setSwapOver(right ? i.id : null)
        }
        if (!d || d.id !== i.id || d.pointer !== e.pointerId || d.dropped) return
        // TEL6: a grab moves only once the finger dragged past the slop (still, the release is the menu).
        if (d.touch && press.phase() !== 'dragging') return
        dragMove(d, e.clientX, e.clientY, e)
      },
      onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
        const d = dragRef.current
        if (!d || d.id !== i.id || d.pointer !== e.pointerId || d.dropped) return
        // D531: a group let go – every selected block by the difference (with Ctrl – copied); the group stays drawn where it goes until the
        // day shows the grabbed one moved (or the hold runs out). The same place – nothing. D1117: let go with Shift held – the rest of the day the same way.
        const rest = restOn(d, e)
        if (d.group || rest) {
          const minutes = d.start - d.from
          const copy = copyOn(d, e)
          if (!d.moved || minutes === 0) setDrag(null)
          else {
            // T1776: the preview of the very place it is let go at (a release in the frame of the last move has no render of it yet) – what it holds.
            const shown = groupPreviewAt({ ...d, rest }, copy)
            const refused = rest ? restDrag?.drop(i.id, minutes) === false : (groupDrag?.drop(i.id, minutes, copy), false)
            // The grabbed block stays where it is (its rule leaves it, T1767), or a copy: nothing to hold – back at once.
            if (refused || copy || !shown?.moved.has(d.id)) setDrag(null)
            else {
              const held = { ...d, copy, rest, dropped: true }
              setDrag(held)
              setTimeout(() => dragRef.current === held && setDrag(null), DROP_HOLD_MS)
            }
          }
          if (!d.moved) return
          dropped.current = true
          setTimeout(() => (dropped.current = false), 0)
          return
        }
        // Where it will stand: as drawn now (`dragShown`), under the pointer otherwise.
        const at = drag?.id === d.id && dragShown ? dragShown : { startMin: d.start, endMin: d.end }
        // D513: let go with Ctrl held – a copy at that hour (the block stays: nothing to hold); at its own place – nothing.
        if (d.moved && copyOn(d, e)) {
          setDrag(null)
          if (!staysPut(at, d)) onCopy!(i.id, d.start)
          dropped.current = true
          setTimeout(() => (dropped.current = false), 0)
          return
        }
        // D720: dropped onto a block it swaps places with – the two swap; held at its new place until the day shows it (nothing asked – back at once).
        const swapped = d.moved && d.swapWith && onSwap && swapHintOf(d.id, d.swapWith) ? d.swapWith : null
        // D492: dropped onto another block – beside it (onto a block of its own group: nothing changes). What it does is read now,
        // for the drag as the last move left it (`dragRef`), not from the last render.
        const over = d.moved && d.onto && onParallel ? hintOf(d.id, d.onto) : null
        if (swapped) {
          const asked = onSwap!(i.id, swapped)
          if (!asked) setDrag(null)
          else {
            const held = { ...d, start: asked.startMin, end: asked.endMin, dropped: true }
            setDrag(held)
            setTimeout(() => dragRef.current === held && setDrag(null), DROP_HOLD_MS)
          }
        } else if (d.moved && d.onto && over && onParallel) {
          const asked = over.same ? false : onParallel(i.id, d.onto)
          // Nothing saved (its own group, or the day changed since the preview): the block goes back at once.
          if (!asked) setDrag(null)
          else {
            const held = { ...d, start: asked.startMin, end: asked.endMin, dropped: true }
            setDrag(held)
            setTimeout(() => dragRef.current === held && setDrag(null), DROP_HOLD_MS)
          }
        } else if (!d.moved || staysPut(at, d)) {
          setDrag(null)
          if (!d.moved) return
        } else {
          // The block stays where it was dropped until the day shows it there – at the end the edit asked for.
          if (d.past) past?.onHours(i.id, d.edge === 'top' ? { startMin: d.start } : { endMin: d.end })
          const asked: BlockSpan | false = d.past ? { startMin: d.start, endMin: d.end } : d.edge ? onResize!(i.id, { startMin: d.start, endMin: d.end }, d.edge, { startMin: d.from, endMin: d.fromEnd }) : (onMove!(i.id, d.start) ?? { startMin: d.start, endMin: d.end })
          if (asked === false) setDrag(null)
          else {
            const held = { ...d, start: asked.startMin, end: asked.endMin, dropped: true }
            setDrag(held)
            setTimeout(() => dragRef.current === held && setDrag(null), DROP_HOLD_MS)
          }
        }
        // The click comes right after this event, if at all: it alone is swallowed, never a later one.
        dropped.current = true
        setTimeout(() => (dropped.current = false), 0)
      },
      onPointerLeave: () => swapOver === i.id && setSwapOver(null),
      ...(onAttachDrop && i.attach !== undefined ? tileDrop(i.id, onAttachDrop, dropOver, setDropOver) : {})
    }
  }

  /** D1020: the words of a block's row („z przodu” – the group's front block when the group has a block in the background, „w tle”), with „trwa” while it runs. */
  const rowState = (i: TimelineItem, g: PhoneGroup): 'front' | 'background' | null => (i.id === g.front && g.frontLabel ? 'front' : i.background ? 'background' : null)

  /**
   * D1020, D1022, D1023: a block's row in its group tile – its name, its hours, „z przodu” / „w tle”, „trwa”, the bar of the mini-axis (when it runs in the group's
   * time), the cost's bars; the same handlers as its tile (`tileEvents`, no edges). It keeps the tile's key and element: once dragged it leaves the group and is drawn
   * as its tile – the finger's capture stays on it (T5612).
   */
  const groupRow = (i: TimelineItem, g: PhoneGroup) => {
    const k = g.ids.indexOf(i.id)
    const { pushedTo, waiting, start, end } = spanOf(i)
    const held = drag?.touch === true && drag.id === i.id && !drag.moved && !drag.dropped
    const draggable = draggableOf(i)
    const ringed = marked ? marked(i.id) : selected === i.id
    const running = runs?.running(i.id) === true
    const front = runs?.toFront(i.id) === true
    const state = rowState(i, g)
    const said = [state ? PARALLEL_STATE_TEXT[state] : null, running ? 'trwa' : null].filter(Boolean).join(' · ')
    const bar = barOf({ startMin: start, endMin: end }, g)
    const changed = i.cost ? costChanged?.(i.id) : undefined
    // T5614: the cost's bars at the row's bottom right – not in a row with „Na pierwszy plan” (the button stands there).
    const bars = i.cost != null && !front
    const dimmed = i.dim && !i.supposed
    return (
      <button
        key={i.id}
        type="button"
        data-testid={`block-${i.id}`}
        data-tile-id={i.id}
        data-group-row={k}
        data-group-of={g.front}
        {...NO_GRID}
        data-dense=""
        data-block-title={i.title}
        data-reserve-cause={i.reserve?.drops[0]?.pool}
        data-movable={draggable ? 'true' : undefined}
        data-selected={selected === i.id ? 'true' : undefined}
        data-marked={marked?.(i.id) ? 'true' : undefined}
        data-del={`block:${i.id}`}
        data-state={state ?? undefined}
        data-running={running ? 'true' : undefined}
        data-held={held ? 'true' : undefined}
        data-pushed={pushedTo ? 'true' : undefined}
        data-waiting={waiting ? 'true' : undefined}
        data-dim={dimmed ? 'on' : undefined}
        data-swap-target={swapWith === i.id ? 'true' : undefined}
        {...tileEvents(i, { top: false, end: false })}
        className={cx(
          'group absolute flex flex-col justify-center overflow-hidden rounded-lg border border-l-4 px-2 text-left leading-tight transition-colors',
          tileLook(i.id === current, dimmed),
          ringed && 'ring-1 ring-lamp',
          i.waits && 'border-dashed',
          draggable && 'cursor-grab',
          held && 'z-20 ring-2 ring-lamp',
          (onto === i.id || swapWith === i.id || dropOver === i.id) && 'ring-2 ring-lamp'
        )}
        style={{
          top: y(g.startMin) + groupRowTopPx(k),
          height: GROUP_ROW_PX,
          left: GROUP_ROW_INSET_PX,
          width: `calc(100% - ${2 * GROUP_ROW_INSET_PX}px)`,
          ...(front ? { paddingRight: FRONT_ROOM_PX } : {}),
          borderLeftColor: dimmed ? blockEdgeDim(i.color, theme) : categoryStrong(i.color, theme),
          ...(i.supposed ? { borderTop: `1px dashed ${categoryStrong(i.color, theme)}`, borderRight: `1px dashed ${categoryStrong(i.color, theme)}`, borderBottom: `1px dashed ${categoryStrong(i.color, theme)}` } : {}),
          ...(pushedTo ? { outline: `1px dashed ${categoryStrong(i.color, theme)}`, outlineOffset: -1 } : {}),
          // An end waiting for „Potwierdź · Anuluj” (D365) – the dashed bottom of its tile.
          ...(waiting ? { borderBottom: `2px dashed ${categoryStrong(i.color, theme)}` } : {}),
          ...(compact ? { touchAction: drag?.touch && drag.id === i.id && !drag.dropped ? 'none' : 'pan-y', WebkitTouchCallout: 'none' } : {})
        }}
        title={i.supposed ? `${i.title} · ${SUPPOSED_TILE_TEXT}` : i.title}
        aria-description={i.supposed ? SUPPOSED_TILE_TEXT : undefined}
      >
        {i.priority && <PriorityMark priority={i.priority} testId="block-priority" apart />}
        <ReserveRing cause={i.reserve} />
        {/* D1020: the whole name – up to two lines (T5643); the hours, „z przodu” / „w tle” and the mini-axis on a smaller line under it. */}
        <div className="line-clamp-2 min-w-0 text-[12px] leading-[14px] break-words text-fg" data-testid={`block-${i.id}-row`} data-tile-name="">
          {i.finished && (
            <span className="text-muted" aria-label="ukończony" data-testid="block-finished">
              ✓{' '}
            </span>
          )}
          {i.title}
        </div>
        <div className="mt-[2px] flex min-w-0 items-center gap-1.5 text-[10px] leading-[12px] text-muted" style={bars ? { paddingRight: barsRoom(changed != null, noEnergyMarked(i.cost!)) } : undefined} data-testid={`block-${i.id}-sub`}>
          <span className="num shrink-0" data-tile-hours="">
            {logicalClock(start)}–{logicalClock(end)}
          </span>
          {said && (
            <span className="shrink-0" data-testid={`block-${i.id}-state`}>
              {said}
            </span>
          )}
          {/* D1020: the mini-axis – the group's time, the block's part of it in its colour. */}
          <span className="relative h-1 min-w-0 flex-1 rounded-full bg-fg/15" data-testid={`block-${i.id}-bar`}>
            <span className="absolute inset-y-0 rounded-full" style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%`, background: categoryStrong(i.color, theme) }} data-bar-of={i.id} />
          </span>
        </div>
        {bars && <TileCostBars cost={i.cost!} testId={`block-${i.id}-cost`} changed={changed} className="absolute right-1.5 bottom-[5px] z-20" />}
      </button>
    )
  }

  /**
   * D1020: what a group draws besides its blocks – the tile of the group under its rows with the head „N naraz · od–do” (its rows fit), or the strip beside the front
   * block's tile with the count of the others and their segments by time (they do not fit) – a tap of it opens their sheet; D1025: „Na pierwszy plan” over the right
   * of the row of a block running in the background of the group in front.
   */
  const groupDecor = (g: PhoneGroup): ReactNode[] => {
    const top = y(g.startMin)
    const h = Math.max(minH, (g.endMin - g.startMin) * ppm - 1)
    if (g.fits) {
      const frame = (
        <div key={`group-${g.front}`} className="absolute right-0 left-0 overflow-hidden rounded-[3px] border border-line bg-panel" style={{ top, height: h }} {...NO_GRID} data-testid={`group-${g.front}`} data-group={g.ids.join(' ')}>
          <div className="num truncate px-2 pt-[2px] text-[11px] leading-[14px] text-muted" data-testid={`group-${g.front}-head`}>
            {groupHeadText(g)}
          </div>
        </div>
      )
      const fronts = runs
        ? g.ids
            .filter((id) => runs.toFront(id) && !(drag?.moved && !drag.copy && drag.id === id))
            .map((id) => (
              <button
                key={`front-${id}`}
                type="button"
                className="btn absolute z-20 px-2 text-[12px]"
                style={{ top: top + groupRowTopPx(g.ids.indexOf(id)) + (GROUP_ROW_PX - FRONT_BUTTON_PX) / 2, right: GROUP_ROW_INSET_PX + 4, height: FRONT_BUTTON_PX }}
                {...NO_GRID}
                aria-label={FRONT_TEXT}
                title={FRONT_TEXT}
                onClick={(e) => {
                  e.stopPropagation()
                  runs.onFront(id)
                }}
                data-testid={`block-${id}-front`}
              >
                {FRONT_SHORT_TEXT}
              </button>
            ))
        : []
      return [frame, ...fronts]
    }
    const others = g.ids.slice(1).map((id) => items.find((x) => x.id === id)).filter((x): x is TimelineItem => x != null)
    const laidOthers = laneLayout(
      others.map((o) => {
        const at = spanOf(o)
        return { o, startMin: at.start, endMin: at.end }
      })
    )
    const ringed = others.some((o) => (marked ? marked(o.id) : selected === o.id))
    const words = groupStripLabel(others.length, others.filter((o) => o.background).length)
    return [
      <button
        key={`group-strip-${g.front}`}
        type="button"
        {...NO_GRID}
        data-dense=""
        aria-label={words}
        title={words}
        data-testid={`group-strip-${g.front}`}
        data-group={g.ids.join(' ')}
        onPointerDown={(e) => void (pressed.current = { x: e.clientX, y: e.clientY })}
        onClick={(e) => {
          e.stopPropagation()
          // The guards of a tile's click: the one that ends a drag, the one after Esc, a press that moved (a scroll of the finger) – no tap.
          if (dropped.current) {
            dropped.current = false
            return
          }
          if (escaped.current && e.detail > 0) {
            escaped.current()
            return
          }
          const from = pressed.current
          pressed.current = null
          if (from && e.detail > 0 && Math.hypot(e.clientX - from.x, e.clientY - from.y) >= DRAG_FROM_PX) return
          setSheetOf(g.front)
        }}
        className={cx('absolute right-0 overflow-hidden rounded-[3px] border border-line bg-panel p-0', ringed && 'ring-1 ring-lamp')}
        style={{ top, height: h, width: GROUP_STRIP_PX, touchAction: 'pan-y', WebkitTouchCallout: 'none' }}
      >
        <span className="num absolute top-0.5 left-1 text-[11px] leading-[13px] font-medium text-fg" aria-hidden="true">
          +{others.length}
        </span>
        {/* The others by time: a segment in each one's colour, over its share of the group's time (side by side where they overlap). */}
        {laidOthers.map((l) => {
          const b = barOf(l.item, g)
          return (
            <span
              key={l.item.o.id}
              className="absolute w-[4px] rounded-full"
              style={{ top: `${b.leftPct}%`, height: `${b.widthPct}%`, right: 3 + Math.min(l.lane, STRIP_SEGMENT_LANES - 1) * 6, background: l.item.o.color }}
              data-segment-of={l.item.o.id}
            />
          )
        })}
      </button>
    ]
  }

  const box = (i: TimelineItem) => {
    const g = groups?.byId.get(i.id)
    // D1020: a group whose rows do not fit – its other blocks are in the sheet (the strip opens it); only the front block's tile stands.
    if (g && !g.fits && g.front !== i.id) return null
    if (g?.fits) return groupRow(i, g)
    // The front block's tile beside the strip of its group (D1020).
    const besideStrip = g != null
    const { dragged, pushedTo, waiting, start, end } = spanOf(i)
    const held = drag?.touch === true && drag.id === i.id && !drag.moved && !drag.dropped
    const lane = draggedLane(i.id) ?? lanes.get(i.id) ?? { lane: 0, lanes: 1 }
    // Three tiles side by side and more: no hours on them (narrow), as the old column of the background had it.
    const narrow = lane.lanes >= 3
    const top = y(start)
    const h = Math.max(minH, (end - start) * ppm - 1)
    // D898: „Gęsta” – a tile lower than 35 px is one line (the hour and the name; two lines need 35 px with the padding).
    // D973: the phone's „Dziś” – under 32 px one line of the name (45 min and more: two lines), no hour on the tile.
    const tiny = phone ? h < PHONE_TWO_LINES_PX : h < (dense ? 35 : 34)
    const showHours = phone ? h >= PHONE_HOURS_PX : !tiny && !narrow
    const bars = phone && i.cost != null && !tiny
    const draggable = draggableOf(i)
    // D527: the ring of the selection of many – or, without one, of the open block.
    const ringed = past?.picked === i.id || (marked ? marked(i.id) : selected === i.id)
    // D365: a movable block has both edges; one that only runs on – the bottom one.
    // D1114: a block gone by has its own two (a session's start never moves, D192) – they come under the pointer only; the phone's are the handles of
    // the block picked (`pastHandles`).
    const pastEdge = past != null && i.past != null
    const topEdge = pastEdge ? !compact && i.past!.start : !!onResize && i.movable === true
    const endEdge = pastEdge ? !compact : !!onResize && (i.movable === true || i.resize === 'end')
    // D501: the cost stands in the tile's bottom right corner; a low tile has it at the end of the name's row, a low one beside another (or a
    // narrow one) shows it only while the pointer is over the tile.
    // D973: on the phone's „Dziś” the cost is the bars of a tall tile (`TileCostBars`), never the numbers.
    const costAt = !i.cost || phone ? null : !tiny && !narrow ? 'corner' : tiny && lane.lanes === 1 ? 'row' : 'hover'
    const changed = i.cost ? costChanged?.(i.id) : undefined
    // D973, D996: the bars' room beside the text – with the marks drawn before the bars („zmieniony”, „nie liczy się”).
    const barsPad = bars && i.cost ? barsRoom(changed != null, noEnergyMarked(i.cost)) : undefined
    const costLabel = (className: string) =>
      i.cost && costAt && (
        <TileCost cost={i.cost} id={`tile:${i.id}`} testId={`block-${i.id}-cost`} className={className} place={costAt} changed={changed} trial={energyTrial?.cost ? { day: () => energyTrial.day, change: (day, costs) => energyTrial.cost!(day, i.id, costs) } : undefined} source={onCosts && costSource ? () => costSource(i.id) : undefined} scale={onCosts && costScale ? () => costScale(i.id) : undefined} onNoEnergy={onCosts && onNoEnergy ? (on, ask) => onNoEnergy(i.id, on, ask) : undefined} onChange={onCosts ? (costs, ask) => onCosts(i.id, costs, ask) : undefined} tabStop={!arrowKeys || stopId === i.id} />
      )
    return (
      <button
        key={i.id}
        type="button"
        data-testid={`block-${i.id}`}
        data-tile-id={i.id}
        data-lane={lane.lanes > 1 ? `${lane.lane}/${lane.lanes}` : undefined}
        data-beside-strip={besideStrip ? 'true' : undefined}
        {...NO_GRID}
        data-dense=""
        data-block-title={i.title}
        data-reserve-cause={i.reserve?.drops[0]?.pool}
        data-movable={draggable ? 'true' : undefined}
        data-selected={selected === i.id ? 'true' : undefined}
        data-marked={marked?.(i.id) ? 'true' : undefined}
        // D462: Del on the focused tile removes the block (the screen says what – `useDeleteResolver('block')`).
        data-del={`block:${i.id}`}
        // The click, the menu, the drag by the body and by the edges (D305, D365), the gesture of a finger (TEL6) – one set with a group's row (D1022).
        {...tileEvents(i, { top: topEdge, end: endEdge }, compact)}
        className={cx(
          'group absolute overflow-hidden rounded-lg border border-l-4 text-left leading-tight transition-colors',
          // T5850: the focus of a tile (D1011 ↑ / ↓, Tab) scrolls it under a computer's sticky bands B+, not under them (`--sticky-head`; none elsewhere – 0).
          STICKY_HEAD_MARGIN,
          // D898: „Gęsta” – the padding 3 px 8 px (a one-line tile 2 px: it is 20 px at least).
          // D973: the phone's tile – 1 px over and under up to 56 px (two lines of 14 px fit 32), a one-line one centred in its height.
          phone ? (tiny ? 'flex flex-col justify-center px-2 py-px' : h < PHONE_HOURS_PX ? 'px-2 py-px' : 'px-2 pt-[3px] pb-0.5') : dense ? (tiny ? 'px-2 py-0.5' : 'px-2 py-[3px]') : 'px-1.5',
          // D1030: the panel with its line, the block running now on the accent's soft ground, one gone by on the window's ground.
          tileLook(i.id === current, i.dim && !i.supposed),
          ringed && 'ring-1 ring-lamp',
          i.waits && 'border-dashed',
          draggable && !dragged && 'cursor-grab',
          dropOver === i.id && 'ring-2 ring-lamp',
          dragged && 'z-20',
          // TEL6: grabbed by a finger, not moved yet – lifted (a move drags it, the release opens its menu).
          held && 'z-20 ring-2 ring-lamp',
          dragged && (drag?.edge ? 'cursor-ns-resize' : 'cursor-grabbing'),
          copying && drag.id === i.id && 'cursor-copy',
          // D492: the tile the dragged one is dropped onto is lit; D720 – the one it swaps places with.
          (onto === i.id || swapWith === i.id) && 'ring-2 ring-lamp'
        )}
        // Dimmed by its fill and edge, never its text (A8-05).
        style={{
          top,
          height: h,
          // D720 p. 5: over the right half of a tile that may be dragged – „⇄” (no block held).
          ...(swapOver === i.id && draggable && !drag && !groupDrag?.has(i.id) ? { cursor: SWAP_CURSOR } : {}),
          // Its lane across the column (D476): side by side with the tiles it overlaps, 2 px apart. D1020: the front block's tile leaves the strip of its group its room.
          left: `calc(${(lane.lane / lane.lanes) * 100}% + ${lane.lane ? 1 : 0}px)`,
          width: besideStrip && lane.lanes === 1 ? `calc(100% - ${GROUP_STRIP_PX + GROUP_STRIP_GAP_PX}px)` : `calc(${100 / lane.lanes}% - ${lane.lanes > 1 ? 2 : 0}px)`,
          borderLeftColor: i.dim && !i.supposed ? blockEdgeDim(i.color, theme) : categoryStrong(i.color, theme),
          // D644: assumed by its plan – a dashed frame in its own colour, as the dashed line of the energy (its left edge stays as it is).
          ...(i.supposed ? { borderTop: `1px dashed ${categoryStrong(i.color, theme)}`, borderRight: `1px dashed ${categoryStrong(i.color, theme)}`, borderBottom: `1px dashed ${categoryStrong(i.color, theme)}` } : {}),
          ...(waiting ? { borderBottom: `2px dashed ${categoryStrong(i.color, theme)}` } : {}),
          // Pushed apart by the drag (D367): at its new place, dashed round – not written until the drop (its text never
          // dimmed, A8-05).
          ...(pushedTo ? { outline: `1px dashed ${categoryStrong(i.color, theme)}`, outlineOffset: -1 } : {}),
          // TEL6: the browser pans the axis under a finger until the block is grabbed; then the finger is the block's alone. No callout of a held finger (iOS).
          ...(compact ? { touchAction: drag?.touch && drag.id === i.id && !drag.dropped ? 'none' : 'pan-y', WebkitTouchCallout: 'none' } : {})
        }}
        title={i.hiddenIn ? `${i.title} · z ukrytego kalendarza ${i.hiddenIn}` : i.supposed ? `${i.title} · ${SUPPOSED_TILE_TEXT}` : undefined}
        aria-description={i.supposed ? SUPPOSED_TILE_TEXT : undefined}
        data-supposed={i.supposed ? 'true' : undefined}
        data-current={i.id === current ? 'true' : undefined}
        data-hidden-calendar={i.hiddenIn}
        data-waiting={waiting ? 'true' : undefined}
        data-pushed={pushedTo ? 'true' : undefined}
        data-held={held ? 'true' : undefined}
        // D531: a block of the group dragged with the grabbed one, at its new place.
        data-group-moved={drag?.group && !drag.rest && !drag.copy && drag.id !== i.id && groupShown?.moved.has(i.id) ? 'true' : undefined}
        // D1117: a block of the rest of the day going with the one held with Shift.
        data-rest-moved={drag?.rest && drag.id !== i.id && groupShown?.moved.has(i.id) ? 'true' : undefined}
        data-dim={i.dim && !i.supposed ? 'on' : undefined}
        data-drop={dropOver === i.id ? 'on' : undefined}
        data-swap-target={swapWith === i.id ? 'true' : undefined}
      >
        {i.priority && <PriorityMark priority={i.priority} testId="block-priority" apart />}
        {/* N20: the pool that first goes below the reserve in this block's time – a ring in its colour. */}
        <ReserveRing cause={i.reserve} />
        {/* The edges over everything in the tile (z-30 – the cost's label in the corner or shown on hover is z-20): the whole width resizes (D365, D501). */}
        {topEdge && (
          <span data-edge="top" data-testid={`block-${i.id}-edge-top`} className={cx('absolute inset-x-0 top-0 z-30 cursor-ns-resize hover:bg-fg/25', tiny ? 'h-[5px]' : 'h-[6px]')}>
            {pastEdge && <EdgeGrip edge="top" held={dragged && drag?.edge === 'top'} />}
          </span>
        )}
        {endEdge && (
          <span data-edge="end" data-testid={`block-${i.id}-edge-end`} className={cx('absolute inset-x-0 bottom-0 z-30 cursor-ns-resize hover:bg-fg/25', tiny ? 'h-[5px]' : 'h-[6px]')}>
            {pastEdge && <EdgeGrip edge="end" held={dragged && drag?.edge === 'end'} />}
          </span>
        )}
        <div
          className={cx('flex min-w-0 items-baseline gap-1.5', phone ? 'text-[12px] leading-[14px]' : dense ? 'text-[12px]' : tiny ? 'text-[11px]' : 'pt-0.5 text-[12px]')}
          // D973: the bars of a tile of two lines of the name stand in its corner – the name leaves them their room.
          style={bars && h < PHONE_HOURS_PX ? { paddingRight: barsPad } : undefined}
          data-testid={`block-${i.id}-row`}
        >
          {!narrow && !phone && <span className="num shrink-0 text-[11px] text-muted">{logicalClock(start)}</span>}
          <span className={cx('text-fg', phone && !tiny ? 'line-clamp-2 min-w-0 flex-1 break-words' : 'truncate')} data-tile-name="">
            {i.finished && (
              <span className="text-muted" aria-label="ukończony" data-testid="block-finished">
                ✓{' '}
              </span>
            )}
            {i.title}
          </span>
          {i.badge && !narrow && <DueMark badge={i.badge} compact testId="block-due" />}
          {i.hiddenIn && (
            <span className={cx('truncate text-muted', tiny ? 'text-[10px]' : 'text-[11px]')} data-testid="hidden-calendar">
              z ukrytego kalendarza {i.hiddenIn}
            </span>
          )}
          {i.series && (
            <span className="shrink-0 text-muted" title="Z serii" aria-label="z serii" data-testid="series-mark">
              {SERIES_MARK}
            </span>
          )}
          {i.steps && (
            <span className="num shrink-0 text-[11px] text-muted" title="Kroki" data-testid="steps-counter">
              {i.steps}
            </span>
          )}
          {i.attach ? (
            <span className="num shrink-0 text-[11px] text-muted" title={attachBadgeTitle(i.attach)} aria-label={attachBadgeTitle(i.attach)} data-testid="attach-badge">
              {attachBadge(i.attach)}
            </span>
          ) : null}
          {costAt === 'row' && costLabel('ml-auto shrink-0')}
        </div>
        {showHours && (
          <div className={cx('truncate text-[11px] text-muted', phone && 'leading-[13px]')} data-tile-hours="" style={phone ? { paddingRight: barsPad } : costAt === 'corner' && i.cost ? { paddingRight: costRoom(false, i.cost.costs, changed != null, noEnergyMarked(i.cost)) } : undefined}>
            {logicalClock(start)}–{logicalClock(end)}
            {i.kind ? ` · ${i.kind}` : ''}
            {i.marks.length ? ` · ${i.marks.join(' · ')}` : ''}
            {i.selfStart && (
              <>
                {' · '}
                <SelfStartNote id={i.id} note={i.selfStart} onAct={onSelfStart} />
              </>
            )}
          </div>
        )}
        {bars && <TileCostBars cost={i.cost!} testId={`block-${i.id}-cost`} changed={changed} className="absolute right-1.5 bottom-[5px] z-20" />}
        {/* D1005: at a „Rozmiar tekstu” of 115 / 130 % the name comes first – the hours line only when it fits whole, the bars only when the name fits beside them. */}
        {phone && (bars || showHours) && <TileFit lines={tiny ? 1 : 2} />}
        {costAt === 'corner' && costLabel('absolute right-1 bottom-px z-20')}
        {costAt === 'hover' && costLabel('pointer-events-none absolute top-px right-1 z-20 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100')}
      </button>
    )
  }

  /** D1114: what an edge of a block gone by says while it is held – its name and the hours it would have, the plan's under them, what they lie on. */
  const pastHint = (d: Drag, at: BlockSpan): ReactNode => {
    const i = items.find((x) => x.id === d.id)
    if (!i?.past || !past) return null
    const hours = pastHoursOf(i, d.edge!, at)
    return (
      <>
        <span className="block font-medium">{pastText(i.title, hours)}</span>
        {past.notes(i.id, hours).map((n) => (
          <span key={n} className="block text-muted">
            {n}
          </span>
        ))}
      </>
    )
  }

  /** D1114: a gap gone by – its hours and „co tu było?”, dashed and quiet; a press on it still starts a new block's range (D366), a click asks. */
  const gapTile = (g: PastHours): ReactNode => {
    const h = (g.endMin - g.startMin) * ppm - 1
    return (
      <button
        key={`gap-${g.startMin}`}
        type="button"
        data-dense=""
        data-gap={g.startMin}
        data-gap-end={g.endMin}
        data-testid={`gap-${g.startMin}`}
        className={cx('num absolute right-0 left-0 truncate rounded-lg border border-dashed border-line-strong px-1.5 text-left text-[11px] text-muted hover:bg-hover hover:text-fg', h < 24 ? 'flex items-center leading-none' : 'flex items-start pt-0.5')}
        style={{ top: y(g.startMin), height: h }}
        // A click of the keyboard; the pointer's is told from the end of a range by the axis itself (`grid`).
        onClick={(e) => {
          if (e.detail > 0 && onCreate) return
          e.stopPropagation()
          past?.onGap(g, e.currentTarget)
        }}
      >
        {/* Over the lines of the axis (the boundary, a session – z-10) that may run through the gap. */}
        <span className="relative z-[11] rounded-sm bg-bg pr-1">
          {hoursText(g)} · {GAP_QUESTION}
        </span>
      </button>
    )
  }

  /**
   * D1114 (the phone): the handles of the block picked – bars over its top and bottom edge, each in a place of a finger (44 px, outside the tile so that the two
   * of a low one never meet); they follow the finger at once, the axis does not scroll under them. A block in a group's row has none (its hours are in the panel).
   */
  const pastHandles = (): ReactNode => {
    const i = compact && past?.picked != null ? items.find((x) => x.id === past.picked) : undefined
    const g = i ? groups?.byId.get(i.id) : undefined
    if (!i?.past || (g && (g.fits || g.front !== i.id))) return null
    const { start, end } = spanOf(i)
    const lane = draggedLane(i.id) ?? lanes.get(i.id) ?? { lane: 0, lanes: 1 }
    const on = tileEvents(i, { top: false, end: false })
    const at = (edge: DragEdge) => (
      <div
        key={`handle-${edge}`}
        aria-hidden="true"
        {...NO_GRID}
        data-testid={`block-${i.id}-handle-${edge}`}
        className="absolute z-40 flex w-[88px] -translate-x-1/2 justify-center"
        style={{
          left: `${((lane.lane + 0.5) / lane.lanes) * 100}%`,
          height: HANDLE_REACH_PX,
          top: edge === 'top' ? y(start) - HANDLE_REACH_PX + HANDLE_IN_PX : y(start) + Math.max(minH, (end - start) * ppm - 1) - HANDLE_IN_PX,
          touchAction: 'none',
          WebkitTouchCallout: 'none'
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          dropped.current = false
          setDrag({ id: i.id, pointer: e.pointerId, y0: e.clientY, edge, from: i.startMin, fromEnd: i.endMin, start: i.startMin, end: i.endMin, limits: limitsOf(i, edge), exact: false, past: true, moved: false, dropped: false, onto: null, copy: false, group: false, rest: false, grabRight: false, swapWith: null })
        }}
        onPointerMove={on.onPointerMove}
        onPointerUp={on.onPointerUp}
        onClick={(e) => e.stopPropagation()}
      >
        <span className={cx('absolute h-[7px] w-12 rounded-full border border-bg bg-accent', edge === 'top' ? 'bottom-[5px]' : 'top-[5px]')} />
      </div>
    )
    return (
      <>
        {i.past.start && at('top')}
        {at('end')}
      </>
    )
  }

  /** D1020, D1022, D1025: the lines of a group's sheet – every block of it in the order of its rows (D1023). */
  const sheetRows = (g: PhoneGroup): ParallelRow[] =>
    g.ids.flatMap((id) => {
      const i = items.find((x) => x.id === id)
      if (!i) return []
      const { start, end } = spanOf(i)
      const front = runs?.toFront(id) === true
      return [
        {
          id,
          name: i.title,
          hours: `${logicalClock(start)}–${logicalClock(end)}`,
          state: rowState(i, g),
          color: i.color,
          running: runs?.running(id) === true,
          onOpen: () => {
            setSheetOf(null)
            onSelect(id, { ctrl: false, shift: false })
          },
          onMenu: (at: { x: number; y: number }) => onContext?.(id, at),
          ...(front && runs ? { onFront: () => runs.onFront(id) } : {})
        }
      ]
    })

  /** N9: the field of the name in place over the name row of the tile being renamed (where the tile is drawn now; the tile under it is never reached by its mouse). */
  const nameField = (): ReactNode => {
    const i = rename?.active != null ? items.find((x) => x.id === rename.active) : undefined
    const info = i && rename ? rename.info(i.id) : null
    if (!i || !info) return null
    const { start, end } = spanOf(i)
    const lane = draggedLane(i.id) ?? lanes.get(i.id) ?? { lane: 0, lanes: 1 }
    // D1020: the row of a group – the field over its name (T5648: its top and height as drawn – one line or two; not read yet – the row's top part).
    const g = groups?.byId.get(i.id)
    const rowTop = g?.fits ? y(g.startMin) + groupRowTopPx(g.ids.indexOf(i.id)) : null
    const at = rowName?.id === i.id ? rowName : null
    const row =
      rowTop == null
        ? null
        : at
          ? { top: rowTop + at.top, left: `${GROUP_ROW_INSET_PX + at.left}px`, width: `${at.width}px`, height: Math.max(at.height, PHONE_MIN_H) }
          : { top: rowTop, left: `${GROUP_ROW_INSET_PX}px`, width: `calc(100% - ${2 * GROUP_ROW_INSET_PX}px)`, height: 24 }
    return (
      <TileNameField
        key={`name-${i.id}`}
        text={info.text}
        hint={info.hint}
        style={
          row
            ? row
            : {
                top: y(start),
                height: Math.min(Math.max(minH, (end - start) * ppm - 1), 24),
                left: `calc(${(lane.lane / lane.lanes) * 100}% + ${lane.lane ? 1 : 0}px)`,
                width: `calc(${100 / lane.lanes}% - ${lane.lanes > 1 ? 2 : 0}px)`
              }
        }
        onDone={(text) => rename!.finish(i.id, text)}
      />
    )
  }

  return (
    // T5852: `isolate` – the axis is one layer: what a tile lifts within it (the cost's label z-20, the edges z-30, a dragged tile) stays under the sticky bands B+ and their hint over it.
    <div ref={press.area} className={cx('flex select-none isolate', copying && '[&_*]:cursor-copy!')} data-testid={rest['data-testid'] ?? 'timeline'} data-axis="true" data-copying={copying ? 'true' : undefined} {...focusStop}>
      {/* Hours. */}
      <div ref={hoursEl} className="relative w-[46px] shrink-0" style={{ height }} data-testid="timeline-hours" {...gridBind}>
        {hours.map((h) => (
          // D978: the line „teraz” says its hour here, over the hour's number that stands within 13 px of it; D1030 (T5714): a computer's „teraz” too, as a chip.
          <div key={h} className="num absolute right-2 -translate-y-1/2 text-[11px] text-muted" style={{ top: y(h), ...(nowMarker && Math.abs(y(h) - y(nowMarker.at)) < (phone ? NOW_LABEL_CLEAR_PX : NOW_CHIP_CLEAR_PX) ? { opacity: 0 } : {}) }}>
            {logicalClock(h)}
          </div>
        ))}
      </div>
      {/* The axis: the main column with the lines across it. */}
      <div
        ref={axisEl}
        className="relative min-w-0 flex-1 border-l border-line"
        style={{ height }}
        {...gridBind}
        {...(cursor
          ? {
              onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
                gridBind.onPointerMove?.(e)
                pointerOver(e)
              },
              onPointerLeave: (e: ReactPointerEvent<HTMLDivElement>) => {
                if (e.pointerType === 'touch') return
                lastPointer.current = null
                cursor.onMove(null)
              }
            }
          : {})}
        data-testid="timeline-axis"
        // The scale a drop from outside reads (`axisDrop.ts`): the minute at the top and at the bottom, pixels a minute.
        data-lo={lo}
        data-hi={hi}
        data-ppm={ppm}
      >
        {hours.map((h) => (
          <div key={h} className="pointer-events-none absolute right-0 left-0 border-t border-line/60" style={{ top: y(h) }} />
        ))}
        <div className="absolute inset-y-0 right-1.5 left-1.5">
          {/* D1020: the tiles of the groups under their rows, the strips beside the front blocks' tiles, „Na pierwszy plan” over the rows (D1025). */}
          {groups?.groups.flatMap(groupDecor)}
          {past?.gaps.map(gapTile)}
          {items.map((i) => box(i))}
          {pastHandles()}
          {nameField()}
          {copying && !drag.group && dragShown && copyGhost(items.find((x) => x.id === drag.id), dragShown)}
          {groupCopies && [...groupCopies].map(([of, at]) => copyGhost(items.find((x) => x.id === of), at))}
          {draft && (
            <div
              className="absolute right-0 left-0 z-10 cursor-default overflow-hidden rounded-lg border border-dashed bg-panel px-1.5 text-left leading-tight"
              style={{ top: y(draft.startMin), height: Math.max(minH, (draft.endMin - draft.startMin) * ppm - 1), borderColor: categoryStrong(draft.color, theme), borderLeftWidth: 4, borderLeftStyle: 'solid' }}
              onClick={(e) => e.stopPropagation()}
              {...NO_GRID}
              data-draft-tile="true"
              data-testid="draft-tile"
              data-start={draft.startMin}
              data-end={draft.endMin}
            >
              <div className="flex min-w-0 items-baseline gap-1.5 pt-0.5 text-[12px]">
                <span className="truncate text-fg">{draft.title}</span>
              </div>
              <div className="num truncate text-[11px] text-muted" data-testid="draft-tile-hours">
                {logicalClock(draft.startMin)}–{logicalClock(draft.endMin)}
                {draft.kind ? ` · ${draft.kind}` : ''}
              </div>
            </div>
          )}
        </div>
        {attached && (
          <div className="absolute right-3 z-30" style={{ top: y(attached.endMin) }} onClick={(e) => e.stopPropagation()} {...NO_GRID}>
            {attached.node}
          </div>
        )}
        {/* D366: the range of a new block being dragged over an empty place. */}
        {grid.range && <RangeBand range={grid.range} lo={lo} ppm={ppm} withLength testId="create-range" />}
        {/* D952, D953 b: „+ Blok 9:15” at the quarter tapped – over a tile too (the column of hours over a block: the new one goes beside it, D963). */}
        {offered && (
          <button
            type="button"
            className={cx('num absolute left-1.5 z-30 -translate-y-1/2 rounded-sm border border-lamp bg-panel font-medium text-fg', compact ? 'h-[32px] px-3 text-[14px]' : 'px-2 py-0.5 text-[12px]')}
            style={{ top: y(offerAt.min) }}
            onClick={(e) => {
              e.stopPropagation()
              setOfferAt(null)
              offer.pick(offerAt.min, offerAt.hours)
            }}
            {...NO_GRID}
            data-axis-offer=""
            data-testid="axis-offer"
            data-min={offerAt.min}
          >
            + Blok {logicalClock(offerAt.min)}
          </button>
        )}
        {/* D384: where a sprawa dragged from the panel beside the axis would stand. */}
        {ghost && <RangeBand range={ghost} lo={lo} ppm={ppm} withLength testId="case-ghost" />}
        {/* D492: what the drop onto another block does – „Równolegle z …”, or the note of a full group. */}
        {hint && dragShown && !drag?.dropped && (
          <div
            className="num pointer-events-none absolute right-3 z-30 -translate-y-full rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px] text-fg"
            style={{ top: y(dragShown.startMin) }}
            data-testid="parallel-hint"
          >
            {hint.text}
          </div>
        )}
        {/* D720: the swap with the block it is held over – „⇄ Zamień z „…””. */}
        {swapHint && dragShown && !drag?.dropped && (
          <div
            className="num pointer-events-none absolute right-3 z-30 -translate-y-full rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px] text-fg"
            style={{ top: y(dragShown.startMin) }}
            data-testid="swap-hint"
          >
            {swapHint.text}
          </div>
        )}
        {/* D1117: Shift held – how far the rest of the day goes with the block and how many blocks go. */}
        {drag?.rest && drag.moved && !drag.dropped && dragShown && restShown && (
          <div className="num pointer-events-none absolute right-3 z-30 -translate-y-full rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px] text-fg" style={{ top: y(dragShown.startMin) }} data-testid="rest-hint">
            {restHintText(restShown.by, restShown.count)}
          </div>
        )}
        {/* D973 (the phone): a tile carries no hours, so the one being moved says where it stands – over its top, at the right (edges – the hint below). */}
        {phone && drag?.moved && !drag.dropped && !drag.edge && dragShown && !drag.group && (
          <div
            className="num pointer-events-none absolute right-3 z-30 -translate-y-full rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px] text-fg"
            style={{ top: y(dragShown.startMin) }}
            data-testid="drag-hours"
          >
            {logicalClock(dragShown.startMin)}–{logicalClock(dragShown.endMin)}
          </div>
        )}
        {/* D365: the hours of an edge being dragged, and what the end costs. */}
        {drag?.moved && !drag.dropped && drag.edge && (
          <div
            className={cx('num pointer-events-none absolute right-3 z-30 rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px] text-fg', drag.edge === 'top' && '-translate-y-full')}
            style={{ top: y(drag.edge === 'top' ? dragShown!.startMin : dragShown!.endMin) }}
            data-testid="edge-hint"
          >
            {drag.past ? (
              pastHint(drag, dragShown!)
            ) : (
              <>
                {logicalClock(dragShown!.startMin)}–{logicalClock(dragShown!.endMin)} ·{' '}
                {staysPut(dragShown!, drag)
                  ? 'bez zmian'
                  : (resizeNote?.(drag.id, { startMin: drag.start, endMin: drag.end }, drag.edge, { startMin: drag.from, endMin: drag.fromEnd }) ?? durationLabel(dragShown!.endMin - dragShown!.startMin))}
                {/* N19: the lowest energy with the new length – a line of the hint itself (it already stands at the edge). */}
                <TrialCaption shown={tried} className="block" />
              </>
            )}
          </div>
        )}
        {/* N19: the lowest energy of the day before and with the drag of a block or a group – under the place it would stand at. */}
        {trying && !trying.edge && dragShown && trialText(tried) && (
          <div className="pointer-events-none absolute right-3 z-30 rounded-sm border border-line bg-bg/90 px-1.5 py-0.5 text-[11px]" style={{ top: y(dragShown.endMin) }} data-testid="energy-trial-box">
            <TrialCaption shown={tried} />
          </div>
        )}
        {/* D710: „Odcinam się” – grey, hatched across the whole axis, its caption at the top; the tiles stay clickable through it. */}
        {cutoffs?.map((c) => (
          <div
            key={c.from}
            className="pointer-events-none absolute right-0 left-0 z-[5]"
            style={{ top: y(c.from), height: Math.max(2, (c.to - c.from) * ppm), background: CUTOFF_FILL }}
            data-testid="cutoff-band"
            data-from={c.from}
            data-to={c.to}
          >
            <span className="num absolute top-0 left-1 rounded-sm bg-bg/80 px-1 text-[10.5px]" style={{ color: 'var(--color-cutoff-text)' }} data-testid="cutoff-caption">
              {cutoffText(c)}
            </span>
          </div>
        ))}
        {markers.map((m) => (
          <div key={`${m.label}-${m.at}`} className="pointer-events-none absolute right-0 left-0 z-10" style={{ top: y(m.at) }} data-testid={`marker-${m.label.split(' ')[0]}`}>
            <div className={cx(m.now ? 'border-t-2' : 'border-t', m.dashed && 'border-dashed')} style={{ borderColor: toneOf(m.tone, theme) }} />
            {m.also && <span className="absolute top-0 right-0 left-0 h-0" data-testid={`marker-${m.also}`} />}
            {phone && m.now ? (
              // D978: „teraz” over „10:30” in the column of hours, centred on the line – not on a tile, where it hid the block's name.
              <span className="num absolute top-0 right-full mr-0.5 w-[40px] -translate-y-1/2 text-right text-[10px] leading-[11px]" style={{ color: toneOf(m.tone, theme) }} data-testid="marker-now-label">
                {m.label.split(' ').map((w, k) => (
                  <span key={k} className="block">
                    {w}
                  </span>
                ))}
              </span>
            ) : m.now ? (
              // D1030 (T5714): a computer's „teraz” – the hour as a chip in the accent in the column of hours (the mock-up), the line's name for a reader.
              // T5853: „teraz” for a reader as hidden words (an `aria-label` on a bare span is not read – ARIA 1.2).
              <span className="num absolute top-0 right-full mr-1 -translate-y-1/2 rounded bg-accent px-1 text-[10.5px] leading-[15px] font-medium text-on-accent" title={m.label} data-testid="marker-now-chip">
                {m.label.startsWith('teraz ') && <span className="sr-only">teraz </span>}
                {m.label.replace(/^teraz /, '')}
              </span>
            ) : (
              <span className="num absolute right-1 -translate-y-full rounded-sm bg-bg/80 px-1 text-[10.5px]" style={{ color: toneOf(m.tone, theme) }}>
                <MarkerText label={m.label} />
              </span>
            )}
          </div>
        ))}
        {/* D1031 (T5716): the moment the bands B+ show – a dashed line across the axis with its hour (the screen draws it, over the tiles, never taking the pointer). */}
        {cursor?.line?.(y)}
      </div>
      {/* D1020: the sheet of a group's blocks – a tap of a line closes it and opens the block (T5607), a hold its menu, „Na pierwszy plan” (D1025). */}
      {sheetGroup && <ParallelSheet title={groupSheetTitle(sheetGroup, items.find((x) => x.id === sheetGroup.front)?.title ?? '')} rows={sheetRows(sheetGroup)} onClose={() => setSheetOf(null)} />}
      {/* TEL6: „Kopiuj” while a finger holds a block's body (the phone's Ctrl, D513). */}
      {drag?.touch && !drag.dropped && drag.edge == null && (!!onCopy || drag.group) && <CopyToggle on={copySwitch} onChange={switchCopy} />}
      {/* N20: the hint of the tile that is a cause. */}
      {reserveHint.open && (() => {
        const at = items.find((x) => x.id === reserveHint.open!.key)
        return at?.reserve && <ReserveCauseHint id={at.id} cause={at.reserve} anchor={reserveHint.open!.anchor} hint={reserveHint}>{reserveAction?.(at.id, at.reserve)}</ReserveCauseHint>
      })()}
      {/* D500: the energy beside the axis – four lanes G · E · B · C (`EnergyLanes`). */}
      {lanesDrawn && hasEnergy(energy) && (energyPanel ?? ((n: ReactNode) => n))(<EnergyLanes track={energy} lo={lo} ppm={ppm} height={height} nowAt={nowMarker?.at ?? null} nowColor={toneOf(nowMarker?.tone ?? 'fg', theme)} legend={phone} />)}
    </div>
  )
}
