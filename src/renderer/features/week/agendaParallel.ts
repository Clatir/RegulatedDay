/**
 * „Agenda”: the note of a block that runs in parallel with others (D1026) – „równolegle z „<name>”” and „ +N” for the rest.
 * Pure. „In parallel” is what `laneLayout` (weekLayout.ts) calls a cluster: blocks chained by overlaps (a block with `alongside`,
 * one in the background, a plain collision); blocks that only touch (end == start) are not in one.
 */

/** A block as the Agenda row shows it: `name` is the row's name (T5620), `endMin` = start + length. */
export interface ParallelBlock {
  id: string
  name: string
  startMin: number
  endMin: number
}

/** „równolegle z „<name>”” – `others` is how many more share the cluster (0 – no „ +N”). */
export const parallelText = (name: string, others: number): string => `równolegle z „${name}”${others > 0 ? ` +${others}` : ''}`

/**
 * The note of every block that shares time with another one of the day (the rest has no entry). A block names the other member
 * of its cluster that starts first (ties: the earlier end, then the id) and counts the rest of the cluster with „ +N”.
 */
export function parallelNote(blocks: readonly ParallelBlock[]): Map<string, string> {
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const out = new Map<string, string>()
  let cluster: ParallelBlock[] = []
  let clusterEnd = Number.NEGATIVE_INFINITY
  const close = () => {
    if (cluster.length > 1) {
      for (const b of cluster) {
        const others = cluster.filter((o) => o.id !== b.id)
        out.set(b.id, parallelText(others[0]!.name, others.length - 1))
      }
    }
    cluster = []
  }
  for (const b of sorted) {
    // The same cut as `laneLayout`: a block that starts where the cluster ends begins a new one.
    if (b.startMin >= clusterEnd) close()
    cluster.push(b)
    clusterEnd = Math.max(clusterEnd, b.endMin)
  }
  close()
  return out
}
