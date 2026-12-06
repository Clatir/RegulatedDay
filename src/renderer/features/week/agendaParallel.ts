/**
 * „Agenda”: the note of a block that runs in parallel with others (D1026) – „równolegle z „<name>”” and „ +N” for the rest.
 * Pure. A block names only the blocks it really overlaps (T5620): the same overlap as `laneLayout` (weekLayout.ts) draws side by
 * side – a block with `alongside`, one in the background, a plain collision; blocks that only touch (end == start) are none.
 */

/** A block as the Agenda row shows it: `name` is the row's name, `endMin` = start + length. */
export interface ParallelBlock {
  id: string
  name: string
  startMin: number
  endMin: number
}

/** „równolegle z „<name>”” – `others` is how many more overlap (0 – no „ +N”). */
export const parallelText = (name: string, others: number): string => `równolegle z „${name}”${others > 0 ? ` +${others}` : ''}`

/**
 * The note of every block that overlaps another one of the day (the rest has no entry). A block names the first of the blocks it
 * overlaps (the earliest start; ties: the earlier end, then the id) and counts the rest of them with „ +N”. In a chain A–B, B–C
 * A and C name only B. Blocks that never ran (`missed`) are the caller's to leave out (T5622).
 */
export function parallelNote(blocks: readonly ParallelBlock[]): Map<string, string> {
  const sorted = [...blocks].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const out = new Map<string, string>()
  for (const b of sorted) {
    const others = sorted.filter((o) => o !== b && o.startMin < b.endMin && b.startMin < o.endMin)
    if (others.length > 0) out.set(b.id, parallelText(others[0]!.name, others.length - 1))
  }
  return out
}
