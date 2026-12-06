/**
 * The phone's parallel blocks (D1020, D1023; T5600–T5605): blocks that overlap where the axis draws them – the clusters of `laneLayout`, with the shortest a tile is
 * drawn counted as `tileLanes` counts it – are one group tile „N naraz · od–do” over their joint time, a row for each block inside it. Its rows: the block in front
 * first, then the rest by their starts. When the head and the rows do not fit the group's height on the axis, the screen draws the front block's tile and a strip
 * beside it (`GROUP_STRIP_PX`) that opens the sheet of the others. Pure, without a DOM; the computer draws lanes as before (`tileLanes`).
 */
import { logicalClock, plural } from '@shared/format'
import { laneLayout } from '../week/weekLayout'

/** A block as the axis draws it (its place now – dragged, pushed – as `Timeline` feeds `tileLanes`), and whether it is in the background of a group. */
export interface GroupSpan {
  id: string
  startMin: number
  endMin: number
  background: boolean
}

/** A group of overlapping blocks (a cluster of two and more). */
export interface PhoneGroup {
  /** D1023: the block in front first, then the rest by their starts (a tie – by their ends, then by id). */
  ids: string[]
  /** The block in front: the earliest not in the background; all in the background – the earliest of them. */
  front: string
  /** The front block's row says „z przodu” – only when it is not in the background and the group has a block in the background (a collision of two blocks in front – none, T5611). */
  frontLabel: boolean
  /** The most blocks at once by their real hours (`mostAtOnce`, T5641): the head's „N naraz” (T5611); the rows are every block (`ids`). */
  most: number
  /** Every other block overlaps the front block (their real hours): the sheet is „Równolegle z „…””; else its title is the head (`groupSheetTitle`, T5611). */
  aroundFront: boolean
  /** The group's time: the earliest start and the latest end of its blocks (their real hours, not the least drawn height). */
  startMin: number
  endMin: number
  /** The head and every row fit the group's height on the axis (`groupFits`); false – the front block's tile and the strip. */
  fits: boolean
}

/** The groups of an axis in time order, and the group of each block in one (a block in none is not in the map). */
export interface PhoneGroups {
  groups: PhoneGroup[]
  byId: Map<string, PhoneGroup>
}

/** The pixels a group tile needs: its head, each row, the gap between two rows, its padding (with the axis' 1 px between tiles). */
export interface GroupSizes {
  headPx: number
  rowPx: number
  gapPx: number
  padPx: number
}

/** T5600: the head „N naraz · od–do” – one line of 12 px text (14 px) and 2 px under it. */
export const GROUP_HEAD_PX = 16
/** T5601: a row – the touch target of a finger (44 pt): two lines (the name with the hours and „z przodu” / „w tle”, the mini-axis bar). The same in „Gęsta”. */
export const GROUP_ROW_PX = 44
/** T5602: the gap between two rows (no touch area of a row reaches into the next). */
export const GROUP_GAP_PX = 2
/** T5603: the tile's padding top and bottom (3 + 2 px, as a phone's tile) and the axis' 1 px between two tiles. */
export const GROUP_PAD_PX = 6
/** T5604 (D1020): the strip beside the front block's tile when the rows do not fit – the count of the others and their segments. */
export const GROUP_STRIP_PX = 36

export const GROUP_SIZES: GroupSizes = { headPx: GROUP_HEAD_PX, rowPx: GROUP_ROW_PX, gapPx: GROUP_GAP_PX, padPx: GROUP_PAD_PX }
/** T5603: the part of `GROUP_PAD_PX` over the head (the rest – under the last row and the axis' 1 px). */
export const GROUP_PAD_TOP_PX = 3

/** T5608: where the row `k` (0 – the first, D1023) of a group tile stands, in pixels from the tile's top: the padding, the head, the rows and gaps before it. */
export function groupRowTopPx(k: number): number {
  return GROUP_PAD_TOP_PX + GROUP_HEAD_PX + k * (GROUP_ROW_PX + GROUP_GAP_PX)
}

/** What fits needs: the axis' scale (`usePpm` – „Gęsta” has fewer pixels a minute) and, left out, the sizes of `GROUP_SIZES`. */
export type GroupFit = { ppm: number } & Partial<GroupSizes>

/** The height in pixels a group tile of `n` rows needs. */
export function groupHeightPx(n: number, sizes: GroupSizes = GROUP_SIZES): number {
  return sizes.padPx + sizes.headPx + n * sizes.rowPx + Math.max(0, n - 1) * sizes.gapPx
}

/** A rounding error of the scale (44/60 px a minute) is no missing pixel. */
const EPS = 1e-6

/** D1020: the head and the rows of group `g` fit its height on the axis (`(endMin − startMin) × ppm`). */
export function groupFits(g: Pick<PhoneGroup, 'ids' | 'startMin' | 'endMin'>, o: GroupFit): boolean {
  const sizes = { ...GROUP_SIZES, ...definedOf(o) }
  return (g.endMin - g.startMin) * o.ppm + EPS >= groupHeightPx(g.ids.length, sizes)
}

/** The sizes given (an `undefined` field keeps the constant). */
function definedOf(o: Partial<GroupSizes>): Partial<GroupSizes> {
  const out: Partial<GroupSizes> = {}
  for (const k of ['headPx', 'rowPx', 'gapPx', 'padPx'] as const) if (o[k] != null) out[k] = o[k]
  return out
}

/** The order of D1023 after the front block: by start, a tie by end, then by id (one order on every render). */
const byStart = (a: GroupSpan, b: GroupSpan): number => a.startMin - b.startMin || a.endMin - b.endMin || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * T5641: the most of `spans` at once by their real hours – a sweep of their starts and ends (one ending when another starts – not at once). A block of no length
 * (begun and ended in the same minute, T5646) runs at once only with a block it stands strictly inside (after its start, before its end) – not with another of no
 * length in the same minute, not at another's start.
 */
export function mostAtOnce(spans: ReadonlyArray<{ startMin: number; endMin: number }>): number {
  const long = spans.filter((s) => s.endMin > s.startMin)
  const edges = long.flatMap((s) => [
    { at: s.startMin, d: 1 },
    { at: s.endMin, d: -1 }
  ])
  edges.sort((a, b) => a.at - b.at || a.d - b.d)
  let now = 0
  let most = 0
  for (const e of edges) {
    now += e.d
    most = Math.max(most, now)
  }
  for (const z of spans) if (z.endMin <= z.startMin) most = Math.max(most, 1 + long.filter((s) => z.startMin > s.startMin && z.startMin < s.endMin).length)
  return most
}

/**
 * The groups of an axis' blocks: `minMin` – the shortest a tile is drawn, in minutes (a short block covers that much of the axis, as in `tileLanes`: it decides
 * which blocks are one cluster); a cluster of blocks of which no two run at once by their real hours (`mostAtOnce` 1 – two short blocks one after another) is no
 * group (T5641). `ppm` and the sizes – for `fits`.
 */
export function phoneGroups(spans: readonly GroupSpan[], o: GroupFit & { minMin?: number }): PhoneGroups {
  const minMin = o.minMin ?? 0
  const laid = laneLayout(spans.map((span) => ({ span, startMin: span.startMin, endMin: Math.max(span.endMin, span.startMin + minMin) })))
  const clusters = new Map<number, GroupSpan[]>()
  for (const l of laid) {
    if (l.lanes < 2) continue
    const c = clusters.get(l.cluster)
    if (c) c.push(l.item.span)
    else clusters.set(l.cluster, [l.item.span])
  }
  const groups: PhoneGroup[] = []
  const byId = new Map<string, PhoneGroup>()
  const overlaps = (a: GroupSpan, b: GroupSpan) => a.startMin < b.endMin && b.startMin < a.endMin
  for (const members of clusters.values()) {
    const most = mostAtOnce(members)
    if (most < 2) continue
    const sorted = [...members].sort(byStart)
    const front = sorted.find((s) => !s.background) ?? sorted[0]!
    const ids = [front.id, ...sorted.filter((s) => s !== front).map((s) => s.id)]
    const startMin = Math.min(...members.map((s) => s.startMin))
    const endMin = Math.max(...members.map((s) => s.endMin))
    const frontLabel = !front.background && members.some((s) => s.background)
    const aroundFront = members.every((s) => s === front || overlaps(s, front))
    const group: PhoneGroup = { ids, front: front.id, frontLabel, most, aroundFront, startMin, endMin, fits: false }
    group.fits = groupFits(group, o)
    groups.push(group)
    for (const id of ids) byId.set(id, group)
  }
  return { groups, byId }
}

/** D1020: where a block's bar stands on its row's mini-axis – the share of the group's time before it and of its own time (per cent, cut to the group). */
export function barOf(member: { startMin: number; endMin: number }, group: { startMin: number; endMin: number }): { leftPct: number; widthPct: number } {
  const span = group.endMin - group.startMin
  if (span <= 0) return { leftPct: 0, widthPct: 100 }
  const from = Math.min(Math.max(member.startMin, group.startMin), group.endMin)
  const to = Math.min(Math.max(member.endMin, from), group.endMin)
  return { leftPct: ((from - group.startMin) / span) * 100, widthPct: ((to - from) / span) * 100 }
}

/** D1020: the head of a group tile – „3 naraz · 09:00–10:30” (the most blocks at once, T5611). */
export function groupHeadText(g: Pick<PhoneGroup, 'most' | 'startMin' | 'endMin'>, clock: (min: number) => string = logicalClock): string {
  return `${g.most} naraz · ${clock(g.startMin)}–${clock(g.endMin)}`
}

/** D1020: the title of the sheet of a group's blocks – „Równolegle z „Praca”” (the front block's name). */
export function parallelSheetTitle(frontName: string): string {
  return `Równolegle z „${frontName}”`
}

/** D1020 (T5611): the title of a group's sheet – „Równolegle z „<front>”” when every block overlaps the front one, else the group's head („2 naraz · 09:00–11:30”). */
export function groupSheetTitle(g: Pick<PhoneGroup, 'most' | 'startMin' | 'endMin' | 'aroundFront'>, frontName: string, clock: (min: number) => string = logicalClock): string {
  return g.aroundFront ? parallelSheetTitle(frontName) : groupHeadText(g, clock)
}

/**
 * D1020 (T5609, T5642): the name of the strip beside the front block's tile – `n` the other blocks of the group, `behind` how many of them are in the background:
 * all – „2 bloki w tle – pokaż”; none – „+2 równolegle – pokaż”; some – „+2 równolegle, 1 w tle – pokaż”.
 */
export function groupStripLabel(n: number, behind: number = n): string {
  if (behind >= n) return `${n} ${plural(n, 'blok', 'bloki', 'bloków')} w tle – pokaż`
  return behind > 0 ? `+${n} równolegle, ${behind} w tle – pokaż` : `+${n} równolegle – pokaż`
}
