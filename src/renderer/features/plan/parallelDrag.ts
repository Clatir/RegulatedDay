/**
 * The drop of a block onto another one (D492, T1164): the pointer over the right part of a tile (40 %) – where the dragged block
 * will stand beside it – sets it beside that block; anywhere else (the rest of the tile, as a block is dragged up or down by its
 * name or its middle, and its top and bottom 4 px) the drag stays a move to that hour, which pushes the blocks there apart (D367). Overlapping
 * tiles of an axis stand side by side (D476: parallel blocks, blocks in the background, collisions – `laneLayout`). D720: the half of the tile
 * a block is grabbed by decides the gesture (`grabHalf` – the right one swaps it with the block it is dropped onto, its cursor `SWAP_CURSOR`). Pure,
 * without a DOM.
 */
import { laneLayout } from '../week/weekLayout'

/** Where the part that takes a drop begins across the tile: its right 40 % (a drag by the middle of a column stays a move). */
const RIGHT_FROM = 0.6
/** The tile's top and bottom that are no drop onto it, pixels (a move to the hour of its edge). */
const EDGE_PX = 4
/** A tile lower than this takes no drop onto it. */
const TARGET_MIN_PX = 12

/** A tile's rectangle on the screen (pixels, the pointer's frame). */
export interface TileRect {
  left: number
  right: number
  top: number
  bottom: number
}

/** Whether the pointer at (`x`, `y`) is over the part of tile `r` that takes a block dropped onto it: its right 40 %, within its edges. */
export function inParallelZone(x: number, y: number, r: TileRect): boolean {
  if (r.bottom - r.top < TARGET_MIN_PX) return false
  return x >= r.left + (r.right - r.left) * RIGHT_FROM && x <= r.right && y >= r.top + EDGE_PX && y <= r.bottom - EDGE_PX
}

/** Where a tile stands across its column: its lane and how many lanes its cluster of overlapping tiles has. */
export interface TileLane {
  lane: number
  lanes: number
}

/**
 * The lanes of an axis' tiles by id (D476): tiles that overlap where they are drawn – `minMin`, the shortest a tile is drawn in
 * minutes, counts – stand side by side; the rest keep the whole width.
 */
export function tileLanes(spans: ReadonlyArray<{ id: string; startMin: number; endMin: number }>, minMin = 0): Map<string, TileLane> {
  const laid = laneLayout(spans.map((s) => ({ ...s, endMin: Math.max(s.endMin, s.startMin + minMin) })))
  return new Map(laid.map((l) => [l.item.id, { lane: l.lane, lanes: l.lanes }]))
}

/**
 * The tile under the pointer at (`x`, `y`) – the topmost element with `data-tile-id` other than `skip` (the dragged one), of
 * the column of `date` when given (`data-tile-date`, „Tydzień”) – with its rectangle; null – none, or no `elementsFromPoint`.
 */
export function tileAt(x: number, y: number, skip: string, date?: string): { id: string; rect: TileRect } | null {
  if (typeof document === 'undefined' || typeof document.elementsFromPoint !== 'function') return null
  for (const el of document.elementsFromPoint(x, y)) {
    const tile = el instanceof HTMLElement ? (el.closest('[data-tile-id]') as HTMLElement | null) : null
    const id = tile?.dataset.tileId
    if (!tile || !id || id === skip || (date != null && tile.dataset.tileDate !== date)) continue
    return { id, rect: tile.getBoundingClientRect() }
  }
  return null
}

/**
 * D720: which half of tile `r` the pointer at `x` grabbed it by – the left one drags as before (a move, D492 onto the right part of another block, Ctrl
 * – a copy, a group), the right one swaps it with the block it is dropped onto. The middle is the right one's; a tile without a width (not laid out) – the left one (T3451).
 */
export function grabHalf(x: number, r: Pick<TileRect, 'left' | 'right'>): 'left' | 'right' {
  const width = r.right - r.left
  return width > 0 && x >= r.left + width / 2 ? 'right' : 'left'
}

/** D720 p. 5: the cursor over the right half of a tile that may be dragged – „⇄” (its own image), `grab` where it is not shown (T3459). */
export const SWAP_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" stroke="#000" stroke-width="4"/><path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" stroke="#fff" stroke-width="2"/></g></svg>'
)}") 12 12, grab`
