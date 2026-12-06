/**
 * The phone's „Dziś” (D973, D977): blocks in the background of a parallel group take no width. In a cluster of tiles that overlap (`laneLayout`) the blocks in the
 * background that overlap a block in front become strips – narrow, coloured, at the axis' left edge over their own time, side by side in the order of their starts
 * (one lane for strips that do not overlap) – and the blocks in front keep the whole width (side by side among themselves only where they collide). A cluster with no
 * block in front (all in the background) has nothing to stand in front of: it stays as the computer draws it, side by side. A block in the background that no block
 * in front overlaps stays a tile. Pure, without a DOM.
 */
import { plural } from '@shared/format'
import { laneLayout } from '../week/weekLayout'
import { tileLanes, type TileLane } from './parallelDrag'

export interface StripSpan {
  id: string
  startMin: number
  endMin: number
  background: boolean
}

/** Where a strip stands: its lane among the strips of its cluster and how many lanes the cluster's strips take at most. */
export interface StripLane {
  lane: number
  lanes: number
}

export interface PhoneLayout {
  /** The tiles (not strips) by id – the lanes among them. */
  tiles: Map<string, TileLane>
  /** The strips by id. */
  strips: Map<string, StripLane>
  /** A tile in front → the strips behind it (ids in the order of their starts). */
  behind: Map<string, string[]>
  /** The tiles (in front or in the background) that overlap a strip – they leave the strips' zone at their left edge free. */
  nearStrip: Set<string>
}

/**
 * The layout of the day's tiles: `minMin` – the shortest a tile is drawn, in minutes (a short block still covers that much of the axis).
 */
export function phoneLayout(spans: readonly StripSpan[], minMin = 0): PhoneLayout {
  const wide = spans.map((s) => ({ ...s, endMin: Math.max(s.endMin, s.startMin + minMin) }))
  // The clusters of overlapping tiles (as `laneLayout` closes them).
  const sorted = [...wide].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const clusters: StripSpan[][] = []
  let end = Number.NEGATIVE_INFINITY
  for (const s of sorted) {
    if (s.startMin >= end) clusters.push([])
    clusters[clusters.length - 1]!.push(s)
    end = Math.max(end, s.endMin)
  }
  const tiles = new Map<string, TileLane>()
  const strips = new Map<string, StripLane>()
  const behind = new Map<string, string[]>()
  const nearStrip = new Set<string>()
  const overlaps = (a: StripSpan, b: StripSpan) => a.startMin < b.endMin && b.startMin < a.endMin
  for (const cluster of clusters) {
    const fronts = cluster.filter((s) => !s.background)
    const backs = cluster.filter((s) => s.background && fronts.some((f) => overlaps(f, s)))
    if (!backs.length) {
      for (const [id, lane] of tileLanes(cluster)) tiles.set(id, lane)
      continue
    }
    const backIds = new Set(backs.map((s) => s.id))
    for (const [id, lane] of tileLanes(cluster.filter((s) => !backIds.has(s.id)))) tiles.set(id, lane)
    // The strips: in the order of their starts, each in the first lane free at its start; the cluster's strips share the lanes count.
    const laid = laneLayout(backs)
    const lanes = Math.max(...laid.map((l) => l.lane + 1))
    for (const l of laid) strips.set(l.item.id, { lane: l.lane, lanes })
    for (const f of cluster.filter((s) => tiles.has(s.id))) {
      const own = backs.filter((b) => overlaps(f, b)).map((b) => b.id)
      if (!own.length) continue
      nearStrip.add(f.id)
      if (!f.background) behind.set(f.id, own)
    }
  }
  return { tiles, strips, behind, nearStrip }
}

/** „w tle: Pranie · do 09:45” (one strip behind) or „w tle: 2 bloki · do 09:45” (two and more – the latest end); `names` and `ends` of the strips behind, `clock` – the end said. */
export function behindText(names: readonly string[], endMin: number, clock: (min: number) => string): string {
  const n = names.length
  const what = n === 1 ? names[0]! : `${n} ${plural(n, 'blok', 'bloki', 'bloków')}`
  return `w tle: ${what} · do ${clock(endMin)}`
}
